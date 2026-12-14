// src/utils/absensiCadanganStore.js
// ==============================================================================
// CADANGAN CLOUD (SUPABASE STORAGE) + ANTREAN SINKRONISASI ABSENSI GURU
//
// KENAPA ADA:
// Saat kuota harian Firebase Firestore Spark (50.000 read / 20.000 write) habis
// (429 RESOURCE_EXHAUSTED), tentor tidak boleh terblokir dari absensi kelas dan
// laporan mengajar. Modul ini:
//   1. Mencerminkan kode absensi harian (`daily_code_YYYY-MM-DD`) ke Supabase
//      Storage sehingga guru tetap dapat memverifikasi kode meski Firestore 429.
//   2. Menyimpan paket absensi + log mengajar + URL foto bukti kehadiran ke
//      Supabase Storage (`materi-bimbel/absensi-cadangan/log/<tgl>/<id>.json`)
//      serta antrean localStorage saat Firestore gagal/429.
//   3. Menguras antrean secara otomatis & idempoten (`setDoc`) ke Firestore
//      begitu kuota Firebase kembali pulih (0 duplikat).
// ==============================================================================

import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { supabase } from '../services/uploadService';

const BUCKET_STORAGE = 'materi-bimbel';
const FOLDER_CADANGAN = 'absensi-cadangan';
export const KEY_ANTREAN_ABSENSI = 'gemilang_antrean_absensi_cadangan_v1';
const PREFIX_CACHE_JADWAL = 'gemilang_jadwal_sesi_aktif_';

function denganTimeout(promise, ms = 6000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout (${ms}ms)`)), ms)),
  ]);
}

function idAman(s) {
  return String(s || `abs_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 90);
}

/** Simpan snapshot jadwal sementara di sessionStorage agar ClassSession bisa dibuka meski Firestore 429. */
export function simpanCacheJadwalSesi(schedule) {
  if (!schedule?.id) return;
  try {
    sessionStorage.setItem(PREFIX_CACHE_JADWAL + schedule.id, JSON.stringify(schedule));
  } catch {}
}

export function bacaCacheJadwalSesi(scheduleId) {
  if (!scheduleId) return null;
  try {
    const raw = sessionStorage.getItem(PREFIX_CACHE_JADWAL + scheduleId);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Cerminkan kode absensi harian ke Supabase Storage saat Admin menyimpannya. */
export async function simpanKodeHarianCadangan(tanggalStr, code) {
  if (!tanggalStr || !code) return { ok: false };
  try {
    const path = `${FOLDER_CADANGAN}/daily_code_${idAman(tanggalStr)}.json`;
    const body = new Blob(
      [JSON.stringify({ code: String(code).trim().toUpperCase(), date: tanggalStr, updatedAtMs: Date.now() })],
      { type: 'application/json' }
    );
    const { error } = await denganTimeout(
      supabase.storage.from(BUCKET_STORAGE).upload(path, body, {
        upsert: true,
        contentType: 'application/json',
        cacheControl: '0',
      }),
      6000
    );
    return { ok: !error, error: error?.message || '' };
  } catch (err) {
    return { ok: false, error: err?.message || '' };
  }
}

/** Baca kode absensi harian dari Supabase Storage jika Firestore gagal dibaca (429). */
export async function bacaKodeHarianCadangan(tanggalStr) {
  if (!tanggalStr) return null;
  try {
    const path = `${FOLDER_CADANGAN}/daily_code_${idAman(tanggalStr)}.json`;
    const { data: urlData } = supabase.storage.from(BUCKET_STORAGE).getPublicUrl(path);
    const res = await denganTimeout(fetch(`${urlData.publicUrl}?v=${Date.now()}`, { cache: 'no-store' }), 5000);
    if (!res.ok) return null;
    const json = await res.json();
    const code = String(json?.code || '').trim().toUpperCase();
    return code || null;
  } catch {
    return null;
  }
}

function bacaAntrean() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_ANTREAN_ABSENSI) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function tulisAntrean(list) {
  try {
    localStorage.setItem(KEY_ANTREAN_ABSENSI, JSON.stringify((list || []).slice(0, 60)));
  } catch {}
}

/**
 * Simpan paket absensi + log mengajar ke Supabase Storage DAN antrean localStorage
 * ketika Firestore menolak penulisan (mis. 429 RESOURCE_EXHAUSTED).
 *
 * Struktur `item`:
 * {
 *   syncId: string,                 // ID deterministik untuk teacher_logs & file Supabase
 *   tanggal: 'YYYY-MM-DD',
 *   scheduleId: string,
 *   attendanceDocs: [{ id: string, data: object }],
 *   teacherLog: object | null,
 *   jadwalPatch: object | null,
 *   sumber: 'class_session' | 'teacher_attendance',
 *   createdAtIso: string,
 * }
 */
export async function simpanAbsensiCadangan(item) {
  const syncId = idAman(item?.syncId || `sesi_${item?.scheduleId || 'x'}_${item?.tanggal || Date.now()}`);
  const tanggal = String(item?.tanggal || new Date().toISOString().slice(0, 10));
  const payload = {
    ...item,
    syncId,
    tanggal,
    createdAtIso: item?.createdAtIso || new Date().toISOString(),
    updatedAtMs: Date.now(),
  };

  // 1. Masukkan ke antrean lokal agar otomatis disinkronkan ke Firestore saat kuota pulih
  const antrean = bacaAntrean().filter((x) => x?.syncId !== syncId);
  tulisAntrean([payload, ...antrean]);

  // 2. Unggah ke Supabase Storage agar aman di cloud & bisa dicek Admin kapan saja
  let okSupabase = false;
  let errorSupabase = '';
  try {
    const path = `${FOLDER_CADANGAN}/log/${idAman(tanggal)}/${syncId}.json`;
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
      errorSupabase = error.message || 'Gagal upload cadangan Supabase';
    } else {
      okSupabase = true;
    }
  } catch (err) {
    errorSupabase = err?.message || 'Error jaringan Supabase';
  }

  return { ok: okSupabase, okSupabase, errorSupabase, syncId };
}

/**
 * Menguras antrean absensi cadangan ke Firestore secara idempoten begitu Firestore
 * kembali menerima penulisan (mis. setelah kuota harian Firebase reset).
 * Biaya 0 read/write Firestore bila antrean kosong!
 */
export async function kurasAntreanAbsensiCadangan(db) {
  if (!db) return { terkirim: 0, tersisa: 0 };
  const antrean = bacaAntrean();
  if (antrean.length === 0) return { terkirim: 0, tersisa: 0 };

  let terkirim = 0;
  const tersisa = [];

  for (const item of antrean) {
    try {
      const tugas = [];
      for (const att of (item.attendanceDocs || [])) {
        if (!att?.id || !att?.data) continue;
        tugas.push(
          setDoc(doc(db, 'attendance', att.id), { ...att.data, timestamp: serverTimestamp() }, { merge: true })
        );
      }
      if (item.teacherLog) {
        tugas.push(
          setDoc(
            doc(db, 'teacher_logs', `cad_${idAman(item.syncId)}`),
            { ...item.teacherLog, createdAt: serverTimestamp(), disinkronDariCadangan: true },
            { merge: true }
          )
        );
      }
      if (item.scheduleId && item.jadwalPatch) {
        tugas.push(
          updateDoc(doc(db, 'jadwal_bimbel', item.scheduleId), {
            ...item.jadwalPatch,
            completedAt: serverTimestamp(),
          }).catch(() => null)
        );
      }
      await denganTimeout(Promise.all(tugas), 8000);
      terkirim += 1;
    } catch (err) {
      console.warn('[AbsensiCadangan] Sinkronisasi ke Firestore masih tertunda:', err?.message);
      tersisa.push(item);
      // Hentikan loop bila Firestore masih kena quota agar tidak buang percobaan
      const idx = antrean.indexOf(item);
      if (idx >= 0 && idx + 1 < antrean.length) {
        tersisa.push(...antrean.slice(idx + 1));
      }
      break;
    }
  }

  tulisAntrean(tersisa);
  return { terkirim, tersisa: tersisa.length };
}
