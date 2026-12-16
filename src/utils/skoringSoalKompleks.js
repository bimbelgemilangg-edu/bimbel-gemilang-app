// src/utils/skoringSoalKompleks.js
// ============================================================
// Skoring PROPORSIONAL buat 2 tipe soal TKA yang bukan pilihan ganda
// biasa. Kenapa proporsional (bukan semua-atau-tidak):
// - Kemendikdasmen sendiri BELUM publikasi rubrik resmi buat 2 tipe
//   ini (per riset saat fitur ini dibangun) -- jadi ini pilihan
//   desain, bukan aturan baku yang tinggal dicontek.
// - Proporsional kasih data evaluasi belajar yang lebih tajam ("siswa
//   ini paham 3 dari 4 konsep", bukan cuma "gagal total") -- sesuai
//   prinsip bimbel: fokus ke data buat evaluasi belajar.
// - Konsisten sama prinsip "jangan bikin siswa kapok" yang sudah
//   dipakai di Latihan Harian (XP gak pernah minus).
// ============================================================

// 🔥 BARU (bug freeze/blank putih ditemukan): sebelumnya kode ini
// nganggep `kunciJawaban` PASTI array (`kunciJawaban || []` cuma
// nangkep kalau nilainya falsy/kosong, BUKAN kalau nilainya string
// biasa). Kalau ada 1 soal pg_kompleks yang kunciJawaban-nya
// ke-simpen sebagai teks polos (mis. "AC" bukan ["A","C"]), .map()
// dipanggil ke string dan React CRASH TOTAL (blank putih, harus
// reload) -- bukan cuma soal itu doang yang gagal, SELURUH try out
// ikut mati. safeArray() mastiin kita SELALU dapat array beneran,
// apapun bentuk data aslinya.
// 🛡️ AUDIT 2026-10-13 (paket Sabtu): split per-huruf saja TIDAK cukup --
// data produksi banyak menyimpan kunci "B,C" / "A,D" (pakai pemisah
// koma). Split per-huruf melahirkan ',' sebagai "kunci" yang tak bisa
// dicentang siswa -> skor maksimal 2/3 walau centangan sempurna, dan
// layar tinjauan tak pernah menunjuk kunci lengkap. Sekarang: ada
// pemisah (,;/| atau spasi) -> split per pemisah; "AC" polos tanpa
// pemisah -> tetap split per-huruf (perilaku lama terjaga).
export function safeArray(v) {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const t = v.trim();
    const bagian = /[,;/|]/.test(t)
      ? t.split(/[,;/|\s]+/)
      : /\s/.test(t)
        ? t.split(/\s+/)
        : t.split('');
    return bagian.map((c) => c.trim()).filter(Boolean);
  }
  return [];
}

/**
 * Skor buat tipe "pg_kompleks" (checkbox, jawaban benar > 1).
 * Centang yang BENAR nambah skor, centang yang SALAH mengurangi --
 * jadi asal centang semua opsi TIDAK bisa dapat skor penuh.
 *
 * @param {string[]} kunciJawaban - huruf yang benar, mis. ['A','C','D']
 * @param {string[]} jawabanSiswa - huruf yang dicentang siswa, mis. ['A','C']
 * @returns {number} skor 0..1
 */
export function hitungSkorPgKompleks(kunciJawaban, jawabanSiswa) {
  const kunci = new Set(safeArray(kunciJawaban).map((h) => String(h).toUpperCase().trim()));
  const dipilih = new Set(safeArray(jawabanSiswa).map((h) => String(h).toUpperCase().trim()));
  if (kunci.size === 0) return 0;

  let benarDicentang = 0;
  let salahDicentang = 0;
  dipilih.forEach((huruf) => {
    if (kunci.has(huruf)) benarDicentang += 1;
    else salahDicentang += 1;
  });

  const skor = (benarDicentang - salahDicentang) / kunci.size;
  return Math.max(0, Math.min(1, skor));
}

/**
 * 🔥 BARU (paket keluhan siswa 2026-11-03): daftar OPSI soal pg_kompleks
 * dari SATU sumber. Kontrak sanitizer menyebut pg_kompleks menyimpan
 * pernyataannya di field `pernyataan`, sementara importer lain menulis
 * `opsiJawaban` -- renderer siswa dulu hanya membaca `opsiJawaban`, jadi
 * soal ber-pernyataan tampil dengan NOL kotak centang (siswa tak bisa
 * menjawab sama sekali). Fallback ini dipakai renderer, skoring, dan
 * kelayakan supaya permukaan centang selalu ada.
 */
export function opsiPgKompleks(soal) {
  const opsi = safeArray(soal?.opsiJawaban);
  if (opsi.length) return opsi;
  const opsiAlt = safeArray(soal?.opsi);
  if (opsiAlt.length) return opsiAlt;
  const pilihan = safeArray(soal?.pilihan);
  if (pilihan.length) return pilihan;
  return safeArray(soal?.pernyataan);
}

/**
 * Deteksi tipe soal kanonik lintas seluruh sistem TryOut (Event TOBK,
 * TryOut Pendampingan/Bank Soal, Preview Admin, dan Skoring).
 * Tahan terhadap semua variasi dialek (huruf besar, alias pgk/mcma/multi,
 * kunci array/koma, teks perintah "pilihlah lebih dari satu", maupun
 * tabel_benar_salah/tabelBenarSalah/pernyataan).
 */
export function deteksiTipeSoalKanonik(soal) {
  if (!soal) return 'pg_sederhana';
  const raw = String(soal.tipe || soal.jenisSoal || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

  if (raw === 'esai' || raw === 'uraian' || raw === 'essay') return 'esai';
  if (raw === 'numerik' || raw === 'angka') return 'numerik';
  if (raw === 'isian_singkat' || raw === 'isian' || raw === 'short_answer') return 'isian_singkat';

  const punyaTabelBs =
    (Array.isArray(soal.tabel_benar_salah) && soal.tabel_benar_salah.length > 0) ||
    (Array.isArray(soal.tabelBenarSalah) && soal.tabelBenarSalah.length > 0);
  const punyaPernyataan = Array.isArray(soal.pernyataan) && soal.pernyataan.length > 0;
  const punyaOpsi =
    (Array.isArray(soal.opsiJawaban) && soal.opsiJawaban.length > 0) ||
    (Array.isArray(soal.opsi) && soal.opsi.length > 0) ||
    (Array.isArray(soal.pilihan) && soal.pilihan.length > 0);

  const isBsAlias =
    raw === 'benar_salah' ||
    raw === 'pg_kategori' ||
    raw === 'pilihan_ganda_kompleks_kategori' ||
    raw === 'kategori' ||
    raw === 'true_false' ||
    raw === 'truefalse' ||
    raw === 'tabel_bs' ||
    raw === 'bs';

  if (isBsAlias || punyaTabelBs) return raw === 'pg_kategori' ? 'pg_kategori' : 'benar_salah';

  const isPgkAlias =
    raw === 'pg_kompleks' ||
    raw === 'pgk' ||
    raw === 'mcma' ||
    raw === 'multiple_select' ||
    raw === 'multiple_answers' ||
    raw === 'multiple_response' ||
    raw === 'multiple_choice_multiple_response' ||
    raw === 'multi_choice' ||
    raw === 'multiple_answer' ||
    raw.includes('kompleks') ||
    raw.includes('multi');

  if (isPgkAlias) return 'pg_kompleks';

  // Jika punya pernyataan tanpa opsi dan tanpa tipe PG Kompleks, cek apakah itu Benar/Salah
  if (punyaPernyataan && !punyaOpsi) {
    const kunci = soal.kunciJawaban ?? soal.kunci ?? soal.kunci_jawaban;
    const teks = String(soal.teksSoal || soal.soal || soal.teks_soal || '');
    const kunciPgk =
      (Array.isArray(kunci) && kunci.length > 0 && kunci.every((x) => /^[A-E1-5]$/i.test(String(x || '').trim()))) ||
      (typeof kunci === 'string' && /^[A-E](\s*[,;/]\s*[A-E])+$/i.test(kunci.trim()));
    if (!kunciPgk || /benar\s*(atau|\/)\s*salah|sesuai\s*(atau|\/)\s*tidak\s*sesuai|tepat\s*(atau|\/)\s*tidak\s*tepat/i.test(teks)) {
      return 'benar_salah';
    }
    return 'pg_kompleks';
  }

  // Fallback proteksi PG Kompleks (jika tipe salah impor jadi pg_sederhana/kosong
  // padahal kunci ganda atau teks soal jelas meminta pilih lebih dari satu)
  const kunci = soal.kunciJawaban ?? soal.kunci ?? soal.kunci_jawaban;
  if (Array.isArray(kunci) && kunci.length > 1) return 'pg_kompleks';
  if (typeof kunci === 'string' && /^[A-E](\s*[,;/]\s*[A-E])+$/i.test(kunci.trim())) return 'pg_kompleks';
  const teks = String(soal.teksSoal || soal.soal || soal.teks_soal || '');
  if (/pilihlah lebih dari satu|lebih dari satu pernyataan yang benar|lebih dari satu jawaban yang benar|beri tanda centang.*pernyataan yang benar|pilih semua jawaban yang benar/i.test(teks)) {
    return 'pg_kompleks';
  }

  return 'pg_sederhana';
}

/**
 * 🔥 BARU (paket keluhan siswa 2026-11-03): kunci pg_kompleks dibakukan ke
 * HURUF sesuai permukaan centang renderer. Data produksi menyimpan kunci
 * angka ("1,3" / "2 4") padahal renderer & siswa bekerja dengan huruf
 * A/B/C -- akibatnya centang siswa tak pernah cocok (semua ditandai salah,
 * skor 0). Angka dipetakan 1-based dulu lalu 0-based (dua-duanya muncul di
 * data lama); kunci yang sudah huruf lolos apa adanya.
 */
export function kunciHurufPgKompleks(soal) {
  const mentah = safeArray(soal?.kunciJawaban ?? soal?.kunci)
    .map((h) => String(h).trim())
    .filter(Boolean);
  if (!mentah.length) return [];
  const huruf = mentah
    .map((t) => (/^[a-z]$/i.test(t) ? t.toUpperCase() : null))
    .filter(Boolean);
  if (huruf.length === mentah.length) return huruf;
  const jumlahOpsi = opsiPgKompleks(soal).length;
  const angka = mentah.map((t) => (/^\d+$/.test(t) ? Number(t) : null));
  if (angka.every((n) => n !== null) && jumlahOpsi > 0) {
    return angka
      .map((n) => {
        if (n >= 1 && n <= jumlahOpsi) return String.fromCharCode(64 + n);
        if (n >= 0 && n < jumlahOpsi) return String.fromCharCode(65 + n);
        return null;
      })
      .filter(Boolean);
  }
  return huruf;
}

/**
 * Skor buat tipe "benar_salah" / "pg_kategori" (tabel per-baris).
 * Tiap baris/pernyataan dinilai SENDIRI-SENDIRI dan berbobot sama.
 *
 * @param {Array<{jawaban:string}>} baris - baris asli dari Bank Soal (field `jawaban` = kunci)
 * @param {string[]} jawabanSiswaPerBaris - jawaban siswa per baris, indeks sejajar dengan `baris`
 * @returns {number} skor 0..1
 */
// 🔥 BARU (audit keluhan siswa 2026-10-05): ambil kunci satu baris
// benar/salah dengan TOLERAN terhadap dialek penyimpanan: importer lama
// menulis field `jawaban`, sanitizer JSON menulis `kunci`, dan ada data
// produksi yang keduanya kosong (itulah bug yang membuat 194 soal selalu
// bernilai 0 apapun jawaban siswa).
// 🔥 BARU (paket keluhan siswa 2026-11-03): pembakuan DIALEK kategori
// benar/salah. Data produksi menyimpan kunci baris dalam beberapa dialek:
// 'benar'/'salah' (sanitizer), 'Benar'/'Salah' (impor lama), bahkan huruf
// tunggal 'B'/'S' atau 'true'/'false'. Renderer menyusun KOLOM dari nilai
// ini dan skoring membandingkannya dengan jawaban siswa (label kolom yang
// diklik), jadi dua dialek berbeda = kolom tak pernah cocok = soal selalu
// 0. Dibakukan DI SINI (satu sumber) supaya renderer, skoring, pemantau
// guru, dan teks kunci semuanya menyebut kategori dengan kata yang sama.
// Kategori custom (mis. 'Proses'/'Manfaat') lolos apa adanya.
export function bakuKategoriBenarSalah(kunci) {
  const t = String(kunci ?? '').trim().toLowerCase();
  if (t === 'b' || t === 'benar' || t === 'true') return 'benar';
  if (t === 's' || t === 'salah' || t === 'false') return 'salah';
  if (t === 'sesuai') return 'sesuai';
  if (t === 'tidak sesuai' || t === 'tidak_sesuai' || t === 'tdk sesuai') return 'tidak sesuai';
  if (t === 'tepat') return 'tepat';
  if (t === 'tidak tepat' || t === 'tidak_tepat' || t === 'tdk tepat') return 'tidak tepat';
  return String(kunci ?? '').trim();
}

export function kunciBarisBenarSalah(baris, idx = -1, soal = null) {
  const langsung = bakuKategoriBenarSalah(baris?.jawaban ?? baris?.kunci ?? baris?.value ?? '');
  if (langsung) return langsung;
  if (soal && idx >= 0) {
    const rawKunci = soal.kunciJawaban ?? soal.kunci ?? soal.kunci_jawaban;
    if (Array.isArray(rawKunci) && rawKunci[idx] !== undefined) {
      return bakuKategoriBenarSalah(rawKunci[idx]);
    }
    if (typeof rawKunci === 'string' && rawKunci.includes(',')) {
      const parts = rawKunci.split(/[,;]+/).map((x) => x.trim());
      if (parts[idx] !== undefined) return bakuKategoriBenarSalah(parts[idx]);
    }
    if (rawKunci && typeof rawKunci === 'object' && !Array.isArray(rawKunci)) {
      const huruf = String.fromCharCode(65 + idx);
      const val = rawKunci[huruf] ?? rawKunci[String(idx)] ?? rawKunci[String(idx + 1)];
      if (val !== undefined) return bakuKategoriBenarSalah(val);
    }
  }
  return '';
}

export function barisBenarSalahBisaDinilai(baris, soal = null) {
  return safeArray(baris).some((b, i) => kunciBarisBenarSalah(b, i, soal) !== '');
}

export function hitungSkorBenarSalah(baris, jawabanSiswaPerBaris, soal = null) {
  const daftar = safeArray(baris);
  if (daftar.length === 0) return 0;

  // 🔥 FIX ADIL: baris yang KUNCINYA HILANG (kesalahan sistem/impor, bukan
  // kesalahan siswa) TIDAK BOLEH menghukum siswa -- dikeluarkan dari
  // penyebut. Sebelumnya penyebut = semua baris, jadi soal dengan kunci
  // hilang bernilai 0 sekalipun siswa menjawab sempurna baris lain.
  const berKunci = daftar
    .map((b, i) => [b, i])
    .filter(([b, i]) => kunciBarisBenarSalah(b, i, soal) !== '');
  if (berKunci.length === 0) return 0;

  const isObjJawab = jawabanSiswaPerBaris && typeof jawabanSiswaPerBaris === 'object' && !Array.isArray(jawabanSiswaPerBaris);
  const arrJawab = isObjJawab ? [] : safeArray(jawabanSiswaPerBaris);

  let jumlahBenar = 0;
  for (const [b, i] of berKunci) {
    const kunci = kunciBarisBenarSalah(b, i, soal).toLowerCase();
    const rawSiswa = isObjJawab
      ? (jawabanSiswaPerBaris[String.fromCharCode(65 + i)] ?? jawabanSiswaPerBaris[String(i)] ?? jawabanSiswaPerBaris[String(i + 1)] ?? '')
      : (arrJawab[i] ?? '');
    const jawabanSiswa = bakuKategoriBenarSalah(rawSiswa).toLowerCase();
    if (kunci && jawabanSiswa && kunci === jawabanSiswa) jumlahBenar += 1;
  }

  return jumlahBenar / berKunci.length;
}

// 🔥 BARU (BUG SERIUS DITEMUKAN): sebelumnya kode di 2 tempat beda
// (TryOutView.jsx & RendererPgSederhana.jsx) masing-masing nganggep
// kunciJawaban PASTI 1 huruf tunggal (mis. "B") -- kalau ternyata
// ke-simpen dalam format lain (angka index, atau teks jawaban
// langsung), hasil `charCodeAt(0) - 65` jadi angka aneh yang GAK AKAN
// PERNAH cocok index opsi manapun. Akibatnya siswa yang jawabannya
// BENAR tetap disalahkan sistem terus-terusan -- kalau kejadian di
// banyak soal, skor try out bisa 0% walau siswa jawab benar semua.
// SEKARANG dipindah jadi 1 fungsi bersama (dipakai TryOutView.jsx
// buat menghitung skor & RendererPgSederhana.jsx buat highlight
// hijau/merah), toleran ke 3 kemungkinan format kunci jawaban.
export function cariIndexBenar(soal) {
  const kunci = String(soal.kunciJawaban ?? '').trim();
  if (!kunci) return -1;
  const opsi = soal.opsiJawaban || [];
  // Format 1: huruf tunggal A-Z (paling umum & yang seharusnya dipakai)
  if (/^[A-Za-z]$/.test(kunci)) return kunci.toUpperCase().charCodeAt(0) - 65;
  // Format 2: angka index -- coba 0-based dulu, fallback ke 1-based
  if (/^\d+$/.test(kunci)) {
    const n = parseInt(kunci, 10);
    if (n >= 0 && n < opsi.length) return n;
    if (n - 1 >= 0 && n - 1 < opsi.length) return n - 1;
  }
  // Format 3: kunci berisi TEKS JAWABAN langsung (bukan huruf/angka) --
  // cocokkan ke isi opsi jawabannya.
  const idxTeks = opsi.findIndex((o) => {
    const teks = typeof o === 'string' ? o : (o?.teks || '');
    return teks.trim().toLowerCase() === kunci.toLowerCase();
  });
  return idxTeks >= 0 ? idxTeks : -1;
}