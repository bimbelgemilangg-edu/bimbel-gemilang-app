// src/utils/sinkronisasiHasilPendampingan.js
// ==============================================================================
// PENYIMPANAN NILAI ANTI-HILANG (GUARANTEED DELIVERY + IDEMPOTENT SETDOC)
// Mencegah kasus siswa sudah mengerjakan soal sampai selesai, tetapi nilai
// gagal masuk ke Firestore karena jaringan lemot/tab keburu ditutup sehingga
// siswa muncul sebagai "Belum Mengumpulkan" dan panik harus mengulang 2x.
// ==============================================================================

import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

export const STORAGE_KEY_ANTREAN_HASIL = 'gemilang_antrean_sinkron_hasil_v1';

function bacaAntrean() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_ANTREAN_HASIL) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function tulisAntrean(list) {
  try {
    localStorage.setItem(STORAGE_KEY_ANTREAN_HASIL, JSON.stringify((list || []).slice(0, 50)));
  } catch {
    // abaikan jika kuota localStorage penuh
  }
}

export function buatClientSubmitId(studentId, paketId, waktuMs) {
  const sClean = String(studentId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const pClean = String(paketId || 'pkt').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 7);
  return `hs_${sClean}_${pClean}_${waktuMs}_${rand}`;
}

export function tambahKeAntreanLokal(item) {
  if (!item?.clientSubmitId) return;
  const antrean = bacaAntrean();
  const tanpaDup = antrean.filter((x) => x.clientSubmitId !== item.clientSubmitId);
  tulisAntrean([item, ...tanpaDup]);
}

export function hapusDariAntreanLokal(clientSubmitId) {
  if (!clientSubmitId) return;
  const antrean = bacaAntrean();
  tulisAntrean(antrean.filter((x) => x.clientSubmitId !== clientSubmitId));
}

function tunggu(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Mengirim 1 paket hasil pengerjaan ke Firestore (`gemilang_hasil_terbitan_siswa` & `tryout_sesi`)
 * menggunakan `setDoc` ber-ID deterministik (`clientSubmitId`) + auto-retry 3x.
 * Tidak akan pernah membuat data duplikat meskipun dicoba ulang berkali-kali.
 */
export async function kirimHasilKeFirestorePasti(db, item, maxPercobaan = 3) {
  if (!db || !item?.clientSubmitId) {
    return { ok: false, error: 'Data pengiriman tidak lengkap' };
  }

  // Simpan dulu ke antrean lokal anti-hilang SEBELUM menyentuh jaringan
  tambahKeAntreanLokal(item);

  const delays = [0, 900, 2200];
  let lastErr = null;

  for (let i = 0; i < maxPercobaan; i++) {
    if (delays[i] > 0) await tunggu(delays[i]);
    try {
      const writes = [];
      if (item.recordTerbitan) {
        writes.push(
          setDoc(
            doc(db, 'gemilang_hasil_terbitan_siswa', item.clientSubmitId),
            {
              ...item.recordTerbitan,
              clientSubmitId: item.clientSubmitId,
              createdAt: serverTimestamp(),
            },
            { merge: true }
          )
        );
      }
      if (item.recordTryoutSesi) {
        writes.push(
          setDoc(
            doc(db, 'tryout_sesi', `ts_${item.clientSubmitId}`),
            {
              ...item.recordTryoutSesi,
              clientSubmitId: item.clientSubmitId,
              waktuSelesai: serverTimestamp(),
              createdAt: serverTimestamp(),
            },
            { merge: true }
          )
        );
      }
      await Promise.all(writes);
      hapusDariAntreanLokal(item.clientSubmitId);
      return { ok: true, percobaan: i + 1 };
    } catch (err) {
      lastErr = err;
      console.warn(`[SinkronHasil] Percobaan ${i + 1}/${maxPercobaan} gagal:`, err?.message);
    }
  }

  return { ok: false, error: lastErr?.message || 'Koneksi terganggu' };
}

/**
 * Menguras semua antrean nilai yang sempat tertunda karena jaringan putus.
 * Dipanggil otomatis saat siswa membuka halaman Kelas Pendampingan atau saat sinyal kembali online.
 */
export async function kurasAntreanHasilPendampingan(db) {
  if (!db) return { terkirim: 0, tersisa: 0 };
  const antrean = bacaAntrean();
  if (antrean.length === 0) return { terkirim: 0, tersisa: 0 };

  let terkirim = 0;
  for (const item of antrean) {
    const res = await kirimHasilKeFirestorePasti(db, item, 2);
    if (res.ok) terkirim += 1;
  }
  return { terkirim, tersisa: bacaAntrean().length };
}
