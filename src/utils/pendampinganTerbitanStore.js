// src/utils/pendampinganTerbitanStore.js
// ==============================================================================
// PENYIMPANAN DUAL-CLOUD UNTUK PAKET TERBITAN TENTOR (kelas_pendampingan_terbitan)
//
// KENAPA ADA:
// 1. Sebelumnya `handleTerbitkanKeKelas` di CetakPaketLatihan.jsx menyimpan
//    `daftarSoal` + `soalList` sekaligus (2x ukuran), tanpa membersihkan `undefined`
//    atau array bersarang (mis. tabel.rows: [[...]]), lalu menelan error Firestore
//    secara diam-diam (`catch { console.warn }`) sambil menampilkan alert palsu
//    "✅ Berhasil Menerbitkan Paket!". Akibatnya paket hanya tersimpan di
//    localStorage laptop tentor dan TIDAK PERNAH muncul di akun siswa.
// 2. Jika kuota harian Firebase Spark (50.000 read / 20.000 write) habis
//    (429 RESOURCE_EXHAUSTED), Firestore menolak baca & tulis sampai reset harian.
//
// SOLUSI:
// - Sanitasi penuh payload sebelum simpan (buang duplikasi soalList, buang
//   `undefined`, bungkus array bersarang agar 100% sah untuk Firestore).
// - Simpan ke DUA cloud sekaligus: Firestore (`kelas_pendampingan_terbitan`) DAN
//   Supabase Storage (`materi-bimbel/pendampingan-terbitan/<id>.json`).
// - Siswa & tentor memuat dari KEDUA sumber lalu menggabungkan versi terbaru
//   berdasarkan `updatedAtMs`, sehingga meskipun Firestore sedang kena limit 429,
//   paket yang diterbitkan tentor TETAP LANGSUNG MUNCUL di akun seluruh siswa!
// ==============================================================================

import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
} from 'firebase/firestore';
import { supabase } from '../services/uploadService';

const BUCKET_STORAGE = 'materi-bimbel';
const FOLDER_TERBITAN = 'pendampingan-terbitan';
export const STORAGE_KEY_LOKAL_TERBITAN = 'gemilang_paket_pendampingan_terbitan';

function denganTimeout(promise, ms = 5500) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout (${ms}ms)`)), ms)),
  ]);
}

function idAmanFile(id) {
  const bersih = String(id || `pendampingan_${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  return bersih || `pendampingan_${Date.now()}`;
}

/**
 * Membersihkan nilai secara rekursif agar 100% aman untuk Firestore & JSON:
 * - Menghapus key bernilai `undefined` atau `function`
 * - Membungkus array bersarang (`[[a,b]]`) menjadi `[{ __r: [a,b] }]` karena
 *   Firestore menolak nested array.
 */
export function sanitasiUntukFirestore(val) {
  if (val === undefined || typeof val === 'function') return null;
  if (val === null || typeof val !== 'object') {
    if (typeof val === 'number' && !Number.isFinite(val)) return 0;
    return val;
  }
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) {
    const adaArrayDalam = val.some((x) => Array.isArray(x));
    return val.map((item) => {
      if (item === undefined || typeof item === 'function') return null;
      if (adaArrayDalam && Array.isArray(item)) {
        return { __r: item.map((sub) => sanitasiUntukFirestore(sub)) };
      }
      return sanitasiUntukFirestore(item);
    });
  }
  const out = {};
  for (const k of Object.keys(val)) {
    const v = val[k];
    if (v === undefined || typeof v === 'function') continue;
    out[k] = sanitasiUntukFirestore(v);
  }
  return out;
}

/**
 * Mengembalikan pembungkus array bersarang `{ __r: [...] }` atau `{ s: [...] }`
 * kembali menjadi array biasa saat dibaca oleh UI / mesin cetak.
 */
export function pulihkanDariFirestore(val) {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((item) => {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const keys = Object.keys(item);
        if (keys.length === 1 && (keys[0] === '__r' || keys[0] === 's') && Array.isArray(item[keys[0]])) {
          return pulihkanDariFirestore(item[keys[0]]);
        }
      }
      return pulihkanDariFirestore(item);
    });
  }
  const out = {};
  for (const k of Object.keys(val)) {
    out[k] = pulihkanDariFirestore(val[k]);
  }
  return out;
}

/**
 * Menyiapkan payload ringkas & aman sebelum dikirim ke Firestore & Supabase:
 * - Hanya menyimpan `daftarSoal` (membuang duplikasi `soalList` agar ukuran hemat 50%)
 * - Memastikan `id`, `status`, `terbuka`, `updatedAtMs` selalu terisi.
 */
export function siapkanPayloadPaketCloud(paket = {}) {
  const soal = Array.isArray(paket.daftarSoal) && paket.daftarSoal.length > 0
    ? paket.daftarSoal
    : (Array.isArray(paket.soalList) ? paket.soalList : []);

  const id = String(paket.id || paket.paketId || `pendampingan_${Date.now()}`);
  const status = paket.dihapus ? 'dihapus' : (paket.status || (paket.terbuka === false ? 'nonaktif' : 'aktif'));
  const terbuka = paket.dihapus ? false : (status === 'aktif' && paket.terbuka !== false);

  const salinan = {
    ...paket,
    id,
    status,
    terbuka,
    daftarSoal: soal,
    jumlahSoal: soal.length || Number(paket.jumlahSoal || paket.totalSoal || 0),
    totalSoal: soal.length || Number(paket.totalSoal || paket.jumlahSoal || 0),
    tanggalTerbit: paket.tanggalTerbit || new Date().toISOString(),
    updatedAtMs: Number(paket.updatedAtMs || Date.now()),
  };
  // Buang field duplikat / internal sementara sebelum disimpan ke cloud
  delete salinan.soalList;
  delete salinan.docId;
  delete salinan.belumTersinkron;
  delete salinan.sumberCloud;

  return sanitasiUntukFirestore(salinan);
}

/**
 * Memulihkan objek paket dari cloud agar kompatibel penuh dengan semua komponen lama
 * (`pkt.daftarSoal` dan `pkt.soalList` keduanya selalu tersedia).
 */
export function normalisasiPaketTerbitan(raw, extra = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const pulih = pulihkanDariFirestore(raw);
  const soal = Array.isArray(pulih.daftarSoal) && pulih.daftarSoal.length > 0
    ? pulih.daftarSoal
    : (Array.isArray(pulih.soalList) ? pulih.soalList : []);
  const id = String(pulih.id || pulih.paketId || extra.docId || '');
  if (!id) return null;
  const updatedAtMs = Number(
    pulih.updatedAtMs
      || (pulih.tanggalPutaranTerakhir ? Date.parse(pulih.tanggalPutaranTerakhir) : 0)
      || (pulih.tanggalTerbit ? Date.parse(pulih.tanggalTerbit) : 0)
      || 0
  );
  return {
    ...pulih,
    ...extra,
    id,
    daftarSoal: soal,
    soalList: soal,
    jumlahSoal: soal.length || Number(pulih.jumlahSoal || pulih.totalSoal || 0),
    totalSoal: soal.length || Number(pulih.totalSoal || pulih.jumlahSoal || 0),
    updatedAtMs,
  };
}

export function bacaTerbitanLokal() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_LOKAL_TERBITAN) || '[]');
    return Array.isArray(raw) ? raw.map((p) => normalisasiPaketTerbitan(p)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function tulisTerbitanLokal(list = []) {
  try {
    // Simpan versi ringkas tanpa duplikasi soalList agar tidak cepat memenuhi quota localStorage
    const ringkas = (list || []).slice(0, 40).map((p) => {
      const c = { ...p };
      if (Array.isArray(c.daftarSoal) && c.daftarSoal.length > 0) delete c.soalList;
      return c;
    });
    localStorage.setItem(STORAGE_KEY_LOKAL_TERBITAN, JSON.stringify(ringkas));
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
}

async function simpanPaketKeSupabase(payload) {
  try {
    const path = `${FOLDER_TERBITAN}/${idAmanFile(payload.id)}.json`;
    const body = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const { error } = await denganTimeout(
      supabase.storage.from(BUCKET_STORAGE).upload(path, body, {
        upsert: true,
        contentType: 'application/json',
        cacheControl: '0',
      }),
      8000
    );
    if (error) return { ok: false, error: error.message || 'Gagal upload ke Supabase Storage' };
    return { ok: true, path };
  } catch (err) {
    return { ok: false, error: err?.message || 'Error koneksi Supabase Storage' };
  }
}

async function hapusPaketDariSupabase(id) {
  try {
    const path = `${FOLDER_TERBITAN}/${idAmanFile(id)}.json`;
    const { error } = await denganTimeout(
      supabase.storage.from(BUCKET_STORAGE).remove([path]),
      6000
    );
    return { ok: !error, error: error?.message || '' };
  } catch (err) {
    return { ok: false, error: err?.message || '' };
  }
}

async function muatDariSupabase() {
  try {
    const { data: files, error } = await denganTimeout(
      supabase.storage.from(BUCKET_STORAGE).list(FOLDER_TERBITAN, {
        limit: 100,
        sortBy: { column: 'updated_at', order: 'desc' },
      }),
      6000
    );
    if (error || !Array.isArray(files) || files.length === 0) return [];

    const jsonFiles = files.filter((f) => f?.name && f.name.endsWith('.json') && !f.name.startsWith('_'));
    if (jsonFiles.length === 0) return [];

    const hasil = await Promise.allSettled(
      jsonFiles.map(async (f) => {
        const path = `${FOLDER_TERBITAN}/${f.name}`;
        const { data: urlData } = supabase.storage.from(BUCKET_STORAGE).getPublicUrl(path);
        const bust = encodeURIComponent(f.updated_at || f.created_at || Date.now());
        const res = await denganTimeout(
          fetch(`${urlData.publicUrl}?v=${bust}`, { cache: 'no-store' }),
          6000
        );
        if (!res.ok) return null;
        const json = await res.json();
        return normalisasiPaketTerbitan(json, { sumberCloud: 'supabase' });
      })
    );

    return hasil
      .filter((r) => r.status === 'fulfilled' && r.value)
      .map((r) => r.value);
  } catch (err) {
    console.warn('[PendampinganStore] Gagal muat dari Supabase:', err?.message);
    return [];
  }
}

async function muatDariFirestore(db) {
  if (!db) return [];
  try {
    const snap = await denganTimeout(getDocs(collection(db, 'kelas_pendampingan_terbitan')), 5500);
    const list = [];
    snap.forEach((d) => {
      const norm = normalisasiPaketTerbitan(d.data(), { docId: d.id, sumberCloud: 'firestore' });
      if (norm) list.push(norm);
    });
    return list;
  } catch (err) {
    console.warn('[PendampinganStore] Gagal muat dari Firestore (fallback Supabase aktif):', err?.message);
    return [];
  }
}

/**
 * Menggabungkan daftar paket dari beberapa sumber (Firestore + Supabase + opsional Lokal),
 * mengambil versi terbaru berdasarkan `updatedAtMs` / `putaranKe`, dan membuang yang `dihapus: true`.
 */
export function gabungDaftarPaketTerbitan(daftarFirestore = [], daftarSupabase = []) {
  const map = new Map();
  const masukkan = (item) => {
    if (!item || !item.id) return;
    const lama = map.get(item.id);
    if (!lama) {
      map.set(item.id, item);
      return;
    }
    const tsBaru = Number(item.updatedAtMs || 0);
    const tsLama = Number(lama.updatedAtMs || 0);
    const putBaru = Number(item.putaranKe || 1);
    const putLama = Number(lama.putaranKe || 1);
    // Pertahankan docId Firestore jika salah satunya punya docId
    const docIdGabung = item.docId || lama.docId;
    if (tsBaru > tsLama || (tsBaru === tsLama && putBaru > putLama)) {
      map.set(item.id, { ...item, ...(docIdGabung ? { docId: docIdGabung } : {}) });
    } else if (docIdGabung && !lama.docId) {
      map.set(item.id, { ...lama, docId: docIdGabung });
    }
  };

  daftarFirestore.forEach(masukkan);
  daftarSupabase.forEach(masukkan);

  return [...map.values()]
    .filter((p) => !p.dihapus && p.status !== 'dihapus')
    .sort((a, b) => {
      const ta = Date.parse(a.tanggalTerbit || '') || Number(a.updatedAtMs || 0);
      const tb = Date.parse(b.tanggalTerbit || '') || Number(b.updatedAtMs || 0);
      return tb - ta;
    });
}

/**
 * Menerbitkan paket baru ke DUA cloud (Firestore + Supabase Storage) sekaligus.
 * Jika Firestore terkena limit 429 atau gagal, Supabase Storage tetap menerbitkan
 * secara live ke seluruh siswa tanpa kehilangan data.
 */
export async function terbitkanPaketPendampingan(db, paketMentah) {
  const payload = siapkanPayloadPaketCloud({
    ...paketMentah,
    updatedAtMs: Date.now(),
  });

  const docIdAman = idAmanFile(payload.id);

  const [resFs, resSb] = await Promise.all([
    (async () => {
      if (!db) return { ok: false, error: 'Firestore tidak aktif' };
      try {
        await denganTimeout(
          setDoc(doc(db, 'kelas_pendampingan_terbitan', docIdAman), payload, { merge: true }),
          7000
        );
        return { ok: true, docId: docIdAman };
      } catch (err) {
        console.warn('[PendampinganStore] Simpan Firestore gagal:', err?.message);
        return { ok: false, error: err?.message || 'Firestore error' };
      }
    })(),
    simpanPaketKeSupabase(payload),
  ]);

  const okCloud = resFs.ok || resSb.ok;
  const paketFinal = normalisasiPaketTerbitan(payload, {
    ...(resFs.ok ? { docId: resFs.docId } : {}),
    belumTersinkron: !okCloud,
    sumberCloud: resFs.ok && resSb.ok ? 'dual' : (resSb.ok ? 'supabase' : (resFs.ok ? 'firestore' : 'lokal')),
  });

  // Update cache lokal
  const lokalLama = bacaTerbitanLokal().filter((p) => p.id !== paketFinal.id);
  tulisTerbitanLokal([paketFinal, ...lokalLama]);

  return {
    okCloud,
    okFirestore: resFs.ok,
    okSupabase: resSb.ok,
    errorFirestore: resFs.error || '',
    errorSupabase: resSb.error || '',
    paket: paketFinal,
  };
}

/**
 * Memuat seluruh paket terbitan dari Firestore + Supabase secara paralel.
 * Pada sisi guru (`autoSinkronLokal: true`), paket lama yang sempat terjebak di
 * localStorage karena Firestore error otomatis didorong ke cloud agar langsung
 * muncul di akun siswa!
 */
export async function muatSemuaPaketTerbitan(db, { autoSinkronLokal = false } = {}) {
  const [listFs, listSb] = await Promise.all([
    muatDariFirestore(db),
    muatDariSupabase(),
  ]);

  let gabungan = gabungDaftarPaketTerbitan(listFs, listSb);
  const semuaCloudIdSet = new Set([...listFs, ...listSb].map((p) => p?.id).filter(Boolean));

  if (autoSinkronLokal) {
    const lokal = bacaTerbitanLokal();
    const terjebak = lokal.filter((p) => p && p.id && !semuaCloudIdSet.has(p.id) && !p.dihapus && p.status !== 'dihapus');
    if (terjebak.length > 0) {
      const hasilPulih = await Promise.all(
        terjebak.map(async (pkt) => {
          const res = await terbitkanPaketPendampingan(db, pkt);
          return res.paket;
        })
      );
      gabungan = gabungDaftarPaketTerbitan(gabungan, hasilPulih);
    }
  } else if (gabungan.length === 0) {
    // Fallback terakhir bila kedua cloud gagal diakses (mis. offline total)
    gabungan = bacaTerbitanLokal().filter((p) => !p.dihapus && p.status !== 'dihapus');
  }

  return gabungan;
}

/**
 * Memperbarui metadata paket (buka/tutup akses, buka Putaran Ke-2, catatan tentor)
 * ke Firestore DAN Supabase Storage agar perubahan langsung terlihat di akun siswa.
 */
export async function perbaruiPaketPendampingan(db, pktAsal, patch = {}) {
  if (!pktAsal) return { okCloud: false };
  const targetId = String(pktAsal.id || pktAsal.paketId || pktAsal.docId || '');
  const updatedAtMs = Date.now();
  const payloadLengkap = siapkanPayloadPaketCloud({
    ...pktAsal,
    ...patch,
    id: targetId,
    updatedAtMs,
  });
  const patchBersih = sanitasiUntukFirestore({ ...patch, updatedAtMs });

  const [resFs, resSb] = await Promise.all([
    (async () => {
      if (!db || !targetId) return { ok: false };
      try {
        let updated = false;
        if (pktAsal.docId) {
          await denganTimeout(
            updateDoc(doc(db, 'kelas_pendampingan_terbitan', pktAsal.docId), patchBersih),
            6000
          );
          updated = true;
        } else {
          const q = query(collection(db, 'kelas_pendampingan_terbitan'), where('id', '==', targetId));
          const snap = await denganTimeout(getDocs(q), 6000);
          if (!snap.empty) {
            await Promise.all(snap.docs.map((d) => updateDoc(d.ref, patchBersih)));
            updated = true;
          }
        }
        if (!updated) {
          await denganTimeout(
            setDoc(doc(db, 'kelas_pendampingan_terbitan', idAmanFile(targetId)), payloadLengkap, { merge: true }),
            6000
          );
        }
        return { ok: true };
      } catch (err) {
        console.warn('[PendampinganStore] Update Firestore gagal:', err?.message);
        return { ok: false, error: err?.message || '' };
      }
    })(),
    simpanPaketKeSupabase(payloadLengkap),
  ]);

  const paketFinal = normalisasiPaketTerbitan(payloadLengkap, {
    ...(pktAsal.docId ? { docId: pktAsal.docId } : {}),
    belumTersinkron: !(resFs.ok || resSb.ok),
  });

  const lokalLama = bacaTerbitanLokal();
  const adaDiLokal = lokalLama.some((l) => l.id === targetId || l.paketId === targetId);
  const lokalBaru = adaDiLokal
    ? lokalLama.map((l) => (l.id === targetId || l.paketId === targetId ? paketFinal : l))
    : [paketFinal, ...lokalLama];
  tulisTerbitanLokal(lokalBaru);

  return { okCloud: resFs.ok || resSb.ok, okFirestore: resFs.ok, okSupabase: resSb.ok, paket: paketFinal };
}

/**
 * Menghapus / menarik paket dari kelas siswa di Firestore DAN Supabase Storage.
 * Bila Firestore sedang kena 429 sehingga dokumen lama di Firestore belum bisa dihapus,
 * Supabase menyimpan penanda `dihapus: true` agar paket langsung hilang dari layar siswa.
 */
export async function hapusPaketPendampingan(db, idAtauPaket) {
  const id = typeof idAtauPaket === 'string'
    ? idAtauPaket
    : String(idAtauPaket?.id || idAtauPaket?.paketId || idAtauPaket?.docId || '');
  const docIdLangsung = typeof idAtauPaket === 'object' ? idAtauPaket?.docId : '';
  if (!id) return { okCloud: false };

  let okFs = false;
  if (db) {
    try {
      if (docIdLangsung) {
        await denganTimeout(deleteDoc(doc(db, 'kelas_pendampingan_terbitan', docIdLangsung)), 6000);
        okFs = true;
      }
      const q = query(collection(db, 'kelas_pendampingan_terbitan'), where('id', '==', id));
      const snap = await denganTimeout(getDocs(q), 6000);
      if (!snap.empty) {
        await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
      }
      // Coba hapus juga doc dengan ID deterministik
      await deleteDoc(doc(db, 'kelas_pendampingan_terbitan', idAmanFile(id))).catch(() => null);
      okFs = true;
    } catch (err) {
      console.warn('[PendampinganStore] Hapus Firestore gagal:', err?.message);
    }
  }

  let okSb = false;
  if (okFs) {
    const r = await hapusPaketDariSupabase(id);
    okSb = r.ok;
  } else {
    // Firestore gagal (mis. 429) -> tulis penanda dihapus di Supabase agar siswa langsung tidak melihat paket ini
    const tombstone = {
      id,
      status: 'dihapus',
      terbuka: false,
      dihapus: true,
      updatedAtMs: Date.now(),
    };
    const r = await simpanPaketKeSupabase(tombstone);
    okSb = r.ok;
  }

  const lokalBaru = bacaTerbitanLokal().filter((p) => p.id !== id && p.paketId !== id);
  tulisTerbitanLokal(lokalBaru);

  return { okCloud: okFs || okSb, okFirestore: okFs, okSupabase: okSb };
}
