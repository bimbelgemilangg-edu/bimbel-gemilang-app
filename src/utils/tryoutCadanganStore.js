// src/utils/tryoutCadanganStore.js
// ==============================================================================
// PENGAMAN TRY OUT AKBAR ANTI-HILANG & HEMAT KUOTA FIRESTORE
//
// 1. Draft lokal instan (`localStorage`): setiap klik jawaban langsung diamankan
//    di perangkat siswa (0 ms, 0 write Firestore), sehingga autosave ke Firestore
//    cukup berjalan secara berkala (tiap 25 detik / pindah subtes / kumpulkan) —
//    menghemat ~92% kuota write Firestore saat TryOut Akbar serentak!
// 2. Cadangan submit ke Supabase Storage (`materi-bimbel/tryout-cadangan/`):
//    jika saat siswa klik "Kumpulkan Jawaban" Firestore sedang sibuk atau terkena
//    limit 429, jawaban & skor lengkap siswa tetap diamankan ke cloud Supabase
//    dan masuk antrean sinkronisasi otomatis ke `tryout_sesi`.
// ==============================================================================

import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { supabase } from '../services/uploadService';

const BUCKET_STORAGE = 'materi-bimbel';
const FOLDER_CADANGAN = 'tryout-cadangan';
const PREFIX_DRAFT = 'gemilang_tryout_draft_v1_';
export const KEY_ANTREAN_TRYOUT = 'gemilang_antrean_tryout_cadangan_v1';

function idAman(s) {
  return String(s || 'x').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 72);
}

function kunciDraft(paketId, studentId) {
  return `${PREFIX_DRAFT}${idAman(paketId)}__${idAman(studentId)}`;
}

function denganTimeout(promise, ms = 7000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout (${ms}ms)`)), ms)),
  ]);
}

/** Simpan draft jawaban lokal seketika tiap klik (0 write Firestore). */
export function simpanDraftTryOutLokal(paketId, studentId, payload) {
  if (!paketId || !studentId) return;
  try {
    localStorage.setItem(
      kunciDraft(paketId, studentId),
      JSON.stringify({
        sesiId: payload?.sesiId || '',
        jawaban: payload?.jawaban || {},
        subtesAktifIndex: Number(payload?.subtesAktifIndex || 0),
        waktuMulaiSubtesMs: Number(payload?.waktuMulaiSubtesMs || Date.now()),
        updatedAtMs: Date.now(),
      })
    );
  } catch {
    // abaikan jika kuota localStorage penuh
  }
}

/** Baca draft jawaban lokal bila siswa reload di tengah ujian. */
export function bacaDraftTryOutLokal(paketId, studentId) {
  if (!paketId || !studentId) return null;
  try {
    const raw = localStorage.getItem(kunciDraft(paketId, studentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    // Abaikan draft basi > 24 jam
    if (Date.now() - Number(parsed.updatedAtMs || 0) > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(kunciDraft(paketId, studentId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hapusDraftTryOutLokal(paketId, studentId) {
  if (!paketId || !studentId) return;
  try {
    localStorage.removeItem(kunciDraft(paketId, studentId));
  } catch {}
}

function bacaAntrean() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_ANTREAN_TRYOUT) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function tulisAntrean(list) {
  try {
    localStorage.setItem(KEY_ANTREAN_TRYOUT, JSON.stringify((list || []).slice(0, 30)));
  } catch {}
}

/**
 * Amankan hasil akhir TryOut ke Supabase Storage + antrean localStorage
 * apabila penulisan final ke Firestore gagal (mis. jaringan/429).
 */
export async function simpanHasilTryOutCadangan(item) {
  const sesiId = idAman(item?.sesiId || `to_${item?.paketId}_${item?.studentId}_${Date.now()}`);
  const paketSlug = idAman(item?.paketId || 'paket');
  const siswaSlug = idAman(item?.studentId || 'siswa');
  const payload = {
    ...item,
    sesiId,
    waktuSelesaiIso: item?.waktuSelesaiIso || new Date().toISOString(),
    updatedAtMs: Date.now(),
  };

  // 1. Masukkan antrean lokal agar otomatis tersinkron ke Firestore saat pulih
  const antrean = bacaAntrean().filter((x) => x?.sesiId !== sesiId);
  tulisAntrean([payload, ...antrean]);

  // 2. Unggah ke Supabase Storage agar aman di cloud & bisa dicek Admin
  let okSupabase = false;
  let errorSupabase = '';
  try {
    const path = `${FOLDER_CADANGAN}/${paketSlug}/${siswaSlug}_${sesiId}.json`;
    const body = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const { error } = await denganTimeout(
      supabase.storage.from(BUCKET_STORAGE).upload(path, body, {
        upsert: true,
        contentType: 'application/json',
        cacheControl: '0',
      }),
      8000
    );
    if (error) {
      errorSupabase = error.message || 'Gagal upload hasil ke Supabase';
    } else {
      okSupabase = true;
    }
  } catch (err) {
    errorSupabase = err?.message || 'Error jaringan Supabase';
  }

  return { ok: okSupabase, okSupabase, errorSupabase, sesiId };
}

/**
 * Menguras antrean hasil TryOut cadangan ke koleksi `tryout_sesi` secara idempoten.
 * Biaya 0 read/write Firestore bila antrean kosong!
 */
export async function kurasAntreanHasilTryOut(db) {
  if (!db) return { terkirim: 0, tersisa: 0 };
  const antrean = bacaAntrean();
  if (antrean.length === 0) return { terkirim: 0, tersisa: 0 };

  let terkirim = 0;
  const tersisa = [];

  for (const item of antrean) {
    if (!item?.sesiId || !item?.docData) continue;
    try {
      await denganTimeout(
        setDoc(
          doc(db, 'tryout_sesi', item.sesiId),
          {
            ...item.docData,
            waktuSelesai: serverTimestamp(),
            disinkronDariCadangan: true,
          },
          { merge: true }
        ),
        7000
      );
      terkirim += 1;
    } catch (err) {
      console.warn('[TryOutCadangan] Sinkronisasi ke Firestore masih tertunda:', err?.message);
      const idx = antrean.indexOf(item);
      if (idx >= 0) tersisa.push(...antrean.slice(idx));
      break;
    }
  }

  tulisAntrean(tersisa);
  return { terkirim, tersisa: tersisa.length };
}
