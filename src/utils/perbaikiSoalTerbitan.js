// src/utils/perbaikiSoalTerbitan.js
// ============================================================
// Deteksi & pemulihan otomatis soal pilihan ganda bergambar yang rusak
// akibat impor lama di Firestore `bank_soal` (misal: opsi bertuliskan
// "Gambar A (lihat pilihan A pada gambar)" tanpa file gambar opsi, dan
// hanya 1 gambar yang tersangkut di badan soal).
//
// Bila cocok dengan butir master resmi yang memiliki ke-4 gambar opsi
// utuh di `public/soal/`, butir otomatis dipulihkan (tanpa guru harus
// menarik/menerbitkan ulang paket yang sudah terbit).
// ============================================================

import { ekstrakGambarOpsi } from './normalisasiSrcGambar.js';

const RE_OPSI_GAMBAR_PLACEHOLDER = /lihat pilihan\s+[a-e]\s+pada gambar/i;

const MASTER_PULIH_OPSI_GAMBAR = [
  {
    // tka26_mtk_b_02 (Matematika SMP Paket B No. 2 — Garis Bilangan 4/5; 1,25; 1 1/5; 90%)
    cocok: (teksGabungan) =>
      /diketahui\s+bilangan[-\s]*bilangan/i.test(teksGabungan) &&
      /4\/5|4\\\/5|\frac\{4\}\{5\}/i.test(teksGabungan) &&
      /90\s*%/i.test(teksGabungan) &&
      /garis\s+bilangan/i.test(teksGabungan),
    soal: 'Diketahui bilangan-bilangan 4/5; 1,25; 1 1/5; 90%. Letak bilangan-bilangan tersebut pada garis bilangan yang tepat adalah ….',
    kunciJawaban: 'B',
    pembahasan: 'Konversi ke desimal: 4/5 = 0,80; 90% = 0,90; 1 1/5 = 1,20; 1,25 = 1,25. Urutan dari kiri ke kanan: 4/5, 90%, 1 1/5, 1,25. Tepat pada opsi B.',
    opsi: [
      { key: 'A', label: 'A', teks: 'Garis Bilangan A', gambar: '/soal/tryout_tka_matematika_paket_b/q2_garis_bilangan_opsi_a.png' },
      { key: 'B', label: 'B', teks: 'Garis Bilangan B', gambar: '/soal/tryout_tka_matematika_paket_b/q2_garis_bilangan_opsi_b.png' },
      { key: 'C', label: 'C', teks: 'Garis Bilangan C', gambar: '/soal/tryout_tka_matematika_paket_b/q2_garis_bilangan_opsi_c.png' },
      { key: 'D', label: 'D', teks: 'Garis Bilangan D', gambar: '/soal/tryout_tka_matematika_paket_b/q2_garis_bilangan_opsi_d.png' },
    ],
  },
  {
    // Bahasa Indonesia SMP Paket A No. 19 — Bagan Opsi A-D
    cocok: (teksGabungan) =>
      /bagan/i.test(teksGabungan) &&
      /q19_bagan_opsi|isi\s+teks\s+tersebut\s+yang\s+tepat/i.test(teksGabungan),
    opsi: [
      { key: 'A', label: 'A', teks: 'Bagan A', gambar: '/soal/tryout_tpm_bindo_paket_a/q19_bagan_opsi_a.png' },
      { key: 'B', label: 'B', teks: 'Bagan B', gambar: '/soal/tryout_tpm_bindo_paket_a/q19_bagan_opsi_b.png' },
      { key: 'C', label: 'C', teks: 'Bagan C', gambar: '/soal/tryout_tpm_bindo_paket_a/q19_bagan_opsi_c.png' },
      { key: 'D', label: 'D', teks: 'Bagan D', gambar: '/soal/tryout_tpm_bindo_paket_a/q19_bagan_opsi_d.png' },
    ],
  },
];

/**
 * Mengembalikan true bila soal memiliki opsi placeholder "lihat pilihan A pada gambar"
 * tetapi opsi-opsinya tidak punya gambar opsi yang terlampir.
 */
export function adaOpsiGambarHilang(soal) {
  if (!soal || typeof soal !== 'object') return false;
  const opsiList = Array.isArray(soal.opsiJawaban) && soal.opsiJawaban.length > 0
    ? soal.opsiJawaban
    : (Array.isArray(soal.opsi) ? soal.opsi : (Array.isArray(soal.opsi_jawaban) ? soal.opsi_jawaban : []));
  if (!opsiList.length) return false;
  return opsiList.some((o) => {
    const teks = String(typeof o === 'string' ? o : (o?.teks || o?.text || ''));
    if (!RE_OPSI_GAMBAR_PLACEHOLDER.test(teks)) return false;
    return ekstrakGambarOpsi(o, soal?.gambarUrls).length === 0;
  });
}

/**
 * Memulihkan satu butir soal yang opsi gambarnya rusak apabila cocok dengan
 * master resmi Bimbel Gemilang. Bila soal sudah sehat, dikembalikan apa adanya.
 */
export function perbaikiSoalGambarOpsi(soal) {
  if (!soal || typeof soal !== 'object') return soal;
  if (!adaOpsiGambarHilang(soal)) return soal;

  const teksGabungan = [
    soal.soal,
    soal.teksSoal,
    soal.teks_soal,
    soal.wacana,
    typeof soal.bacaan === 'string' ? soal.bacaan : soal.bacaan?.teks,
    ...(Array.isArray(soal.gambarUrls) ? soal.gambarUrls : []),
  ]
    .filter(Boolean)
    .join(' ');

  const cocokMaster = MASTER_PULIH_OPSI_GAMBAR.find((m) => m.cocok(teksGabungan));
  if (!cocokMaster) return soal;

  const opsiBaru = cocokMaster.opsi.map((o) => ({ ...o }));
  return {
    ...soal,
    ...(cocokMaster.soal ? {
      soal: cocokMaster.soal,
      teksSoal: cocokMaster.soal,
      teks_soal: cocokMaster.soal,
      wacana: '',
      bacaan: null,
      gambar: [],
      gambarUrls: [],
      gambarUrl: null,
    } : {}),
    ...(cocokMaster.kunciJawaban ? {
      kunciJawaban: cocokMaster.kunciJawaban,
      kunci_jawaban: cocokMaster.kunciJawaban,
      kunci: cocokMaster.kunciJawaban,
    } : {}),
    ...(cocokMaster.pembahasan ? { pembahasan: cocokMaster.pembahasan } : {}),
    opsiJawaban: opsiBaru,
    opsi: opsiBaru,
    opsi_jawaban: opsiBaru,
  };
}

export function perbaikiDaftarSoalTerbitan(daftarSoal = []) {
  if (!Array.isArray(daftarSoal)) return [];
  return daftarSoal.map(perbaikiSoalGambarOpsi);
}
