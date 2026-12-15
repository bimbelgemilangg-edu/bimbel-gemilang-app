// src/utils/simulasiSnbpEngine.js
// ============================================================
// MESIN RISET & SIMULASI SNBP 2027 + TKA (RILIS RESMI SNPMB 15 DESEMBER 2026)
// Terhubung langsung dengan 173 PTN & 4.594 Program Studi Nasional (ambisPtnData)
//
// Landasan regulasi resmi SNPMB 2027 (Konferensi Pers 15 Des 2026) &
// Kepmendikdasmen No. 102/M/2025:
// 1. Komponen 1 SNBP (min. 50%): Rata-rata nilai rapor seluruh mapel Sem 1-5 + tren kenaikan.
// 2. Komponen 2 SNBP (maks. 50%): Maks. 2 mata pelajaran pendukung prodi sesuai
//    Kepmendikdasmen No. 102/M/2025 + prestasi akademik/non-akademik + portofolio.
// 3. Wajib Nilai Lengkap TKA (Tes Kemampuan Akademik Kemendikdasmen):
//    - 3 Mapel Wajib: Bahasa Indonesia, Matematika Wajib, Bahasa Inggris.
//    - 2 Mapel Pilihan: disesuaikan dengan mapel pendukung prodi tujuan.
//    - Fungsi validator nilai rapor (mendeteksi keselarasan vs inflasi nilai rapor).
//    - Auto-deteksi skala TKA: 0-100 maupun skala rubrik 200-800 (Istimewa >= 725).
// 4. Kuota Sekolah SNBP 2027 (diperbarui 15 Des 2026):
//    - Akreditasi A: 40%, Akreditasi B: 30% (naik), Akreditasi C/lainnya: 20% (naik)
//    - Tambahan +5% bagi sekolah pengisi PDSS dengan e-Rapor lengkap (tersedia juga metode Hybrid).
// 5. Aturan pilihan & komitmen SNBP 2027:
//    - Memilih 2 prodi -> minimal 1 PTN wajib di provinsi sekolah asal.
//    - Lulus SNBP 2027 dilarang mendaftar UTBK-SNBT 2027 maupun Seleksi Mandiri di PTN mana pun.
// ============================================================

import { getDaftarPtnAmbis, getDaftarProdiAmbis } from './ambisPtnDataHelper.js';

export const JADWAL_RESMI_SNBP_2027 = [
  { tahap: 'Pengumuman Kuota Sekolah', tanggal: '29 Desember 2026' },
  { tahap: 'Masa Sanggah Kuota Sekolah', tanggal: '29 Des 2026 – 15 Jan 2027' },
  { tahap: 'Registrasi Akun SNPMB Sekolah', tanggal: '4 – 22 Januari 2027' },
  { tahap: 'Pengisian PDSS (e-Rapor / Hybrid)', tanggal: '4 Jan – 1 Feb 2027' },
  { tahap: 'Registrasi Akun SNPMB Siswa', tanggal: '13 Jan – 16 Feb 2027' },
  { tahap: 'Pendaftaran SNBP 2027', tanggal: '2 – 16 Februari 2027', penting: true },
  { tahap: 'Unduh Kartu Peserta SNBP', tanggal: '2 Feb – 30 Apr 2027' },
  { tahap: 'Pengumuman Hasil SNBP 2027', tanggal: '30 Maret 2027', penting: true },
];

export const DAFTAR_MAPEL_PENDUKUNG = [
  { id: 'matematika_lanjut', label: 'Matematika Tingkat Lanjut', rumpun: 'saintek' },
  { id: 'fisika', label: 'Fisika', rumpun: 'saintek' },
  { id: 'kimia', label: 'Kimia', rumpun: 'saintek' },
  { id: 'biologi', label: 'Biologi', rumpun: 'saintek' },
  { id: 'ekonomi', label: 'Ekonomi', rumpun: 'soshum' },
  { id: 'sosiologi', label: 'Sosiologi', rumpun: 'soshum' },
  { id: 'geografi', label: 'Geografi', rumpun: 'soshum' },
  { id: 'sejarah', label: 'Sejarah', rumpun: 'soshum' },
  { id: 'ppkn', label: 'Pendidikan Pancasila / PPKn', rumpun: 'soshum' },
  { id: 'bahasa_indonesia', label: 'Bahasa Indonesia (Tingkat Lanjut)', rumpun: 'umum' },
  { id: 'bahasa_inggris', label: 'Bahasa Inggris (Tingkat Lanjut)', rumpun: 'umum' },
  { id: 'informatika', label: 'Informatika / TIK', rumpun: 'saintek' },
  { id: 'antropologi', label: 'Antropologi / Seni Budaya', rumpun: 'soshum' },
];

export const LABEL_MAPEL_BY_ID = Object.fromEntries(
  DAFTAR_MAPEL_PENDUKUNG.map((m) => [m.id, m.label])
);

export const TINGKAT_PRESTASI = [
  { id: 'tidak_ada', label: 'Belum Ada Sertifikat Prestasi', bonus: 0 },
  { id: 'kabupaten', label: 'Juara Tingkat Kabupaten / Kota', bonus: 0.9 },
  { id: 'provinsi', label: 'Juara Tingkat Provinsi', bonus: 1.8 },
  { id: 'nasional', label: 'Juara Nasional (OSN / O2SN / FLS2N / Puspresnas)', bonus: 2.8 },
  { id: 'internasional', label: 'Juara / Medalis Internasional', bonus: 3.8 },
];

export const AKREDITASI_SEKOLAH = [
  { id: 'A', label: 'Akreditasi A / Unggul (Kuota 40% + 5% e-Rapor)', bonus: 0.8, kuota: '40%' },
  { id: 'B', label: 'Akreditasi B / Baik Sekali (Kuota 30% + 5% e-Rapor)', bonus: 0.2, kuota: '30%' },
  { id: 'C', label: 'Akreditasi C & Lainnya (Kuota 20% + 5% e-Rapor)', bonus: -0.9, kuota: '20%' },
];

export const REKAM_JEJAK_ALUMNI = [
  { id: 'banyak', label: 'Banyak alumni rutin lolos di PTN target', bonus: 1.2 },
  { id: 'beberapa', label: 'Ada beberapa alumni di PTN target', bonus: 0.5 },
  { id: 'belum_ada', label: 'Belum ada / tidak tahu rekam jejak alumni', bonus: 0.0 },
  { id: 'kendala', label: 'Pernah ada alumni mengundurkan diri (risiko indeks)', bonus: -4.0 },
];

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Normalisasi skor TKA ke skala 0-100 & penentuan kategori resmi TKA
 * Mendukung input skala 0-100 MAUPUN skala 200-800 (Istimewa >= 725).
 */
export function normalisasiSkorTka(rawValue) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    return null;
  }
  const n = Number(String(rawValue).replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return null;

  if (n > 100) {
    // Skala 200-800 -> petakan mulus ke 0-100:
    // 725 -> 87.5 (Istimewa), 620 -> 70 (Baik), 500 -> 50 (Memadai), <500 -> Kurang
    const clamped = clamp(n, 200, 800);
    const ekuivalen = clamp(((clamped - 200) / 600) * 100, 0, 100);
    return {
      raw: round1(clamped),
      skala: '200-800',
      skor100: round1(ekuivalen),
      kategori: kategoriTkaDariSkor(clamped, '200-800'),
    };
  }

  const clamped = clamp(n, 0, 100);
  return {
    raw: round1(clamped),
    skala: '0-100',
    skor100: round1(clamped),
    kategori: kategoriTkaDariSkor(clamped, '0-100'),
  };
}

export function kategoriTkaDariSkor(skor, skala = '0-100') {
  if (skala === '200-800') {
    if (skor >= 725) return { id: 'istimewa', label: 'Istimewa', warna: '#047857', bg: '#d1fae5' };
    if (skor >= 620) return { id: 'baik', label: 'Baik', warna: '#1d4ed8', bg: '#dbeafe' };
    if (skor >= 500) return { id: 'memadai', label: 'Memadai', warna: '#b45309', bg: '#fef3c7' };
    return { id: 'kurang', label: 'Kurang', warna: '#b91c1c', bg: '#fee2e2' };
  }
  if (skor >= 85) return { id: 'istimewa', label: 'Istimewa', warna: '#047857', bg: '#d1fae5' };
  if (skor >= 70) return { id: 'baik', label: 'Baik', warna: '#1d4ed8', bg: '#dbeafe' };
  if (skor >= 55) return { id: 'memadai', label: 'Memadai', warna: '#b45309', bg: '#fef3c7' };
  return { id: 'kurang', label: 'Kurang', warna: '#b91c1c', bg: '#fee2e2' };
}

/**
 * Pemetaan otomatis 1-2 Mata Pelajaran Pendukung resmi (Kepmendikdasmen 102/M/2025)
 * untuk seluruh 4.594 prodi di database nasional.
 */
export function deteksiMapelPendukungProdi(major = {}) {
  const nama = String(major.name || '').toLowerCase();
  const rumpun = String(major.rumpun || '').toLowerCase();

  // Deteksi kebutuhan portofolio resmi SNPMB (Seni & Olahraga)
  const butuhPortofolio =
    /\b(seni|desain|dkv|musik|tari|teater|pedalangan|karawitan|film|fotografi|kriya|fsrd|olahraga|keolahragaan|jasmani|penjas|kepelatihan)\b/.test(nama);

  // 1. Rumpun Kesehatan & Kedokteran
  if (/\b(kedokteran|dokter|farmasi|gizi|kebidanan|keperawatan|kesehatan|fisioterapi|radiologi|optometri|analis kesehatan|biomedis|kedokteran hewan)\b/.test(nama)) {
    return { mapelIds: ['biologi', 'kimia'], butuhPortofolio, kelompok: 'Kesehatan & Kedokteran' };
  }

  // 2. Informatika, Komputer, Sains Data, Aktuaria, Statistika, Matematika
  if (/\b(informatika|komputer|sistem informasi|teknologi informasi|rekayasa perangkat|sains data|data science|kecerdasan buatan|statistika|aktuaria|matematika)\b/.test(nama)) {
    return { mapelIds: ['matematika_lanjut', 'informatika'], altMapelIds: ['fisika'], butuhPortofolio, kelompok: 'Komputasi & Matematika' };
  }

  // 3. Teknik Kimia, Metalurgi, Pangan, Kimia Murni
  if (/\b(teknik kimia|kimia|metalurgi|material|bioproses|teknologi pangan|ilmu pangan)\b/.test(nama)) {
    return { mapelIds: ['kimia', 'matematika_lanjut'], altMapelIds: ['fisika', 'biologi'], butuhPortofolio, kelompok: 'Kimia & Pangan' };
  }

  // 4. Teknik Umum, Arsitektur, Fisika, Geofisika, Astronomi, Penerbangan, Perkapalan, Tambang
  if (/\b(teknik|rekayasa|arsitektur|fisika|geofisika|astronomi|meteorologi|oseanografi|geologi|geodesi|pertambangan|perminyakan|mesin|elektro|sipil|industri|dirgantara|pesawat|perkapalan|nautika|otomotif|ftmd|fttm|fti|stei|ftsl|fitb|fmipa)\b/.test(nama)) {
    return { mapelIds: ['fisika', 'matematika_lanjut'], butuhPortofolio, kelompok: 'Teknik & Sains Fisik' };
  }

  // 5. Biologi, Pertanian, Kehutanan, Peternakan, Perikanan, Kelautan, Lingkungan
  if (/\b(biologi|bioteknologi|pertanian|agroteknologi|agronomi|agribisnis|kehutanan|peternakan|perikanan|akuakultur|kelautan|ilmu tanah|proteksi tanaman|silvikultur|konservasi)\b/.test(nama)) {
    return { mapelIds: ['biologi', 'kimia'], butuhPortofolio, kelompok: 'Hayati & Agrokompleks' };
  }

  // 6. Ekonomi, Akuntansi, Manajemen, Bisnis, Keuangan, Perpajakan, Perbankan
  if (/\b(ekonomi|akuntansi|manajemen|bisnis|keuangan|perbankan|perpajakan|kewirausahaan|perdagangan|logistik|administrasi niaga|niaga|asuransi|syariah)\b/.test(nama)) {
    return { mapelIds: ['ekonomi', 'matematika_lanjut'], butuhPortofolio, kelompok: 'Ekonomi & Bisnis' };
  }

  // 7. Psikologi
  if (/\b(psikologi)\b/.test(nama)) {
    return { mapelIds: ['sosiologi', 'matematika_lanjut'], altMapelIds: ['biologi'], butuhPortofolio, kelompok: 'Psikologi' };
  }

  // 8. Hukum, Ilmu Politik, Hubungan Internasional, Administrasi Publik, Kriminologi, Pemerintahan
  if (/\b(hukum|politik|hubungan internasional|pemerintahan|administrasi publik|administrasi negara|kebijakan publik|kriminologi|pertahanan|ppkn|kewarganegaraan)\b/.test(nama)) {
    return { mapelIds: ['sosiologi', 'ppkn'], altMapelIds: ['sejarah'], butuhPortofolio, kelompok: 'Hukum & Politik' };
  }

  // 9. Geografi, PWK, Pariwisata, Kartografi
  if (/\b(geografi|wilayah|kota|pwk|planologi|pariwisata|perhotelan|kartografi|penginderaan jauh)\b/.test(nama)) {
    return { mapelIds: ['geografi', 'ekonomi'], altMapelIds: ['matematika_lanjut'], butuhPortofolio, kelompok: 'Geografi & Wilayah' };
  }

  // 10. Bahasa, Sastra, Komunikasi, Jurnalistik, Perpustakaan
  if (/\b(inggris|english)\b/.test(nama)) {
    return { mapelIds: ['bahasa_inggris', 'bahasa_indonesia'], butuhPortofolio, kelompok: 'Bahasa Inggris' };
  }
  if (/\b(sastra|bahasa|linguistik|komunikasi|jurnalistik|penyiaran|humas|perpustakaan|filologi|indonesia)\b/.test(nama)) {
    return { mapelIds: ['bahasa_indonesia', 'sosiologi'], altMapelIds: ['bahasa_inggris'], butuhPortofolio, kelompok: 'Bahasa & Komunikasi' };
  }

  // 11. Sejarah, Arkeologi, Antropologi, Filsafat, Sosiologi, Kesejahteraan Sosial
  if (/\b(sejarah|arkeologi|antropologi|filsafat|sosiologi|kesejahteraan sosial|pembangunan sosial)\b/.test(nama)) {
    return { mapelIds: ['sosiologi', 'sejarah'], butuhPortofolio, kelompok: 'Sosial & Humaniora' };
  }

  // 12. Seni & Desain
  if (butuhPortofolio) {
    return { mapelIds: ['antropologi', 'bahasa_indonesia'], butuhPortofolio: true, kelompok: 'Seni, Desain & Olahraga' };
  }

  // Fallback berdasarkan rumpun
  if (rumpun === 'saintek') {
    return { mapelIds: ['matematika_lanjut', 'fisika'], altMapelIds: ['biologi', 'kimia'], butuhPortofolio: false, kelompok: 'Saintek Umum' };
  }
  return { mapelIds: ['ekonomi', 'sosiologi'], altMapelIds: ['bahasa_indonesia', 'geografi'], butuhPortofolio: false, kelompok: 'Soshum Umum' };
}

/**
 * Menghitung estimasi ambang batas Indeks SNBP (skala 72 - 95.5) sebuah prodi
 * dari passing_score nasional, selectivity (keketatan), akreditasi, dan jenjang.
 */
export function hitungAmbangSnbpProdi(major = {}) {
  const ps = clamp(Number(major.passing_score) || 560, 325, 870);
  const baseScore = 73 + ((ps - 325) / (870 - 325)) * 20.5;

  const sel = clamp(Number(major.selectivity) || 0.15, 0.005, 1.0);
  const selAdj =
    sel <= 0.02 ? 2.2 :
    sel <= 0.05 ? 1.4 :
    sel <= 0.10 ? 0.6 :
    sel <= 0.25 ? -0.4 :
    -1.6;

  const accLc = String(major.accreditation || '').toLowerCase();
  const accAdj = accLc === 'unggul' || accLc === 'a' ? 0.6 : 0;
  const degLc = String(major.degree_type || '').toLowerCase();
  const degAdj = degLc.includes('diploma') ? -1.0 : degLc.includes('terapan') ? -0.5 : 0;

  const ambang = clamp(round1(baseScore + selAdj + accAdj + degAdj), 72, 95.5);

  const levelKetat =
    sel <= 0.025 || ambang >= 91 ? 'Sangat Ketat' :
    sel <= 0.06 || ambang >= 87 ? 'Ketat' :
    sel <= 0.15 || ambang >= 82.5 ? 'Kompetitif' :
    'Moderat / Terbuka';

  return {
    ambangSnbp: ambang,
    keketatanPersen: round1(sel * 100),
    levelKetat,
  };
}

/**
 * Menganalisis profil akademik mentah siswa (Rapor Sem 1-5 + Tren + TKA Wajib & Pilihan + Validitas)
 */
export function analisisProfilSiswaSnbp(input = {}) {
  // 1. Rapor Semester 1-5
  const semRaw = [
    input.sem1, input.sem2, input.sem3, input.sem4, input.sem5,
  ].map((v) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? clamp(n, 0, 100) : null;
  });
  const semValid = semRaw.filter((v) => v !== null);

  let rataRapor = 0;
  if (semValid.length > 0) {
    rataRapor = round1(semValid.reduce((a, b) => a + b, 0) / semValid.length);
  } else if (input.rataRaporLangsung !== '' && input.rataRaporLangsung != null) {
    const n = Number(String(input.rataRaporLangsung).replace(',', '.'));
    if (Number.isFinite(n) && n > 0) rataRapor = round1(clamp(n, 0, 100));
  }

  // Analisis tren rapor (Sem 1 -> Sem 5)
  let trenRapor = { id: 'stabil', label: 'Stabil', bonus: 0, delta: 0 };
  if (semValid.length >= 2) {
    const awal = semValid[0];
    const akhir = semValid[semValid.length - 1];
    const delta = round1(akhir - awal);
    let naikSemua = true;
    for (let i = 1; i < semValid.length; i++) {
      if (semValid[i] < semValid[i - 1] - 0.3) naikSemua = false;
    }
    if (naikSemua && delta >= 1.5) {
      trenRapor = { id: 'naik_konsisten', label: `Naik Konsisten (+${delta})`, bonus: 1.2, delta };
    } else if (delta >= 1.0) {
      trenRapor = { id: 'cenderung_naik', label: `Cenderung Naik (+${delta})`, bonus: 0.6, delta };
    } else if (delta <= -1.5) {
      trenRapor = { id: 'menurun', label: `Menurun (${delta})`, bonus: -0.9, delta };
    } else {
      trenRapor = { id: 'stabil', label: `Stabil (${delta >= 0 ? '+' : ''}${delta})`, bonus: 0.1, delta };
    }
  }

  // 2. Mapel Pendukung dari Rapor
  const nilaiMapelRapor = {};
  Object.entries(input.mapelRapor || {}).forEach(([k, v]) => {
    if (v === '' || v === null || v === undefined) return;
    const n = Number(String(v).replace(',', '.'));
    if (Number.isFinite(n) && n > 0) nilaiMapelRapor[k] = round1(clamp(n, 0, 100));
  });

  // 3. TKA Wajib (B. Indonesia, Matematika Wajib, B. Inggris)
  const tkaWajibItems = [
    { id: 'tka_bindo', label: 'Bahasa Indonesia (Wajib)', parsed: normalisasiSkorTka(input.tkaBindo) },
    { id: 'tka_mtk', label: 'Matematika Wajib', parsed: normalisasiSkorTka(input.tkaMtkWajib) },
    { id: 'tka_bing', label: 'Bahasa Inggris (Wajib)', parsed: normalisasiSkorTka(input.tkaBing) },
  ];
  const tkaWajibValid = tkaWajibItems.filter((x) => x.parsed !== null);
  const rataTkaWajib = tkaWajibValid.length > 0
    ? round1(tkaWajibValid.reduce((a, b) => a + b.parsed.skor100, 0) / tkaWajibValid.length)
    : null;

  // 4. TKA Pilihan (2 mapel pilihan)
  const tkaPilihanItems = [
    {
      mapelId: input.tkaPilihan1Mapel || '',
      label: LABEL_MAPEL_BY_ID[input.tkaPilihan1Mapel] || 'Mapel Pilihan 1',
      parsed: normalisasiSkorTka(input.tkaPilihan1Nilai),
    },
    {
      mapelId: input.tkaPilihan2Mapel || '',
      label: LABEL_MAPEL_BY_ID[input.tkaPilihan2Mapel] || 'Mapel Pilihan 2',
      parsed: normalisasiSkorTka(input.tkaPilihan2Nilai),
    },
  ].filter((x) => x.mapelId || x.parsed !== null);

  const tkaPilihanValid = tkaPilihanItems.filter((x) => x.parsed !== null);
  const rataTkaPilihan = tkaPilihanValid.length > 0
    ? round1(tkaPilihanValid.reduce((a, b) => a + b.parsed.skor100, 0) / tkaPilihanValid.length)
    : null;

  const semuaTkaValid = [...tkaWajibValid, ...tkaPilihanValid];
  const rataTkaGabungan = semuaTkaValid.length > 0
    ? round1(semuaTkaValid.reduce((a, b) => a + b.parsed.skor100, 0) / semuaTkaValid.length)
    : null;

  const kategoriTkaUtama = rataTkaGabungan !== null
    ? kategoriTkaDariSkor(rataTkaGabungan, '0-100')
    : { id: 'belum_diisi', label: 'Belum Diisi', warna: '#64748b', bg: '#f1f5f9' };

  // 5. Analisis Validator Rapor <-> TKA (Riset Anti-Inflasi Nilai Sekolah)
  let validitasTka = {
    status: 'belum_ada_tka',
    label: 'Nilai TKA Belum Dimasukkan',
    warna: '#64748b',
    bg: '#f1f5f9',
    penyesuaian: -1.5,
    catatan: 'Pada aturan resmi SNBP 2027 (rilis 15 Des 2026), nilai lengkap TKA Kemendikdasmen wajib dimiliki untuk status eligible sekaligus menjadi validator kredibilitas rapor.',
  };

  if (rataTkaGabungan !== null && rataRapor > 0) {
    const selisih = round1(rataRapor - rataTkaGabungan);
    if (rataTkaGabungan >= 82 && selisih <= 13) {
      validitasTka = {
        status: 'sangat_kuat',
        label: 'Tervalidasi Sangat Kuat (Rapor & TKA Selaras Istimewa)',
        warna: '#047857',
        bg: '#d1fae5',
        penyesuaian: 2.0,
        selisih,
        catatan: 'Nilai TKA tinggi dan sangat selaras dengan rapor. Kredibilitas rapor di mata PTN sangat kuat.',
      };
    } else if (rataTkaGabungan >= 70 && selisih <= 20) {
      validitasTka = {
        status: 'kuat',
        label: 'Tervalidasi Baik (Rapor & TKA Selaras)',
        warna: '#1d4ed8',
        bg: '#dbeafe',
        penyesuaian: 0.8,
        selisih,
        catatan: 'Capaian TKA memvalidasi nilai rapor dengan baik. Aman untuk bersaing di jalur SNBP.',
      };
    } else if (rataTkaGabungan >= 58 && selisih <= 27) {
      validitasTka = {
        status: 'cukup',
        label: 'Tervalidasi Cukup (Perlu Strategi Pilihan Aman)',
        warna: '#b45309',
        bg: '#fef3c7',
        penyesuaian: -0.6,
        selisih,
        catatan: 'Terdapat jarak moderat antara rapor sekolah dan skor TKA. Utamakan prodi dengan keketatan realistis.',
      };
    } else {
      validitasTka = {
        status: 'waspada_inflasi',
        label: 'Waspada Jarak Rapor vs TKA (Risiko Diskon Validasi)',
        warna: '#b91c1c',
        bg: '#fee2e2',
        penyesuaian: selisih > 32 ? -4.2 : -2.6,
        selisih,
        catatan: 'Nilai rapor jauh lebih tinggi dibandingkan capaian TKA (terindikasi perbedaan standar penilaian sekolah). Disarankan memilih prodi kompetitif/aman dan menyiapkan cadangan SNBT secara serius.',
      };
    }
  }

  // 6. Prestasi & Sekolah
  const prestasiObj = TINGKAT_PRESTASI.find((p) => p.id === input.prestasi) || TINGKAT_PRESTASI[0];
  const akreditasiObj = AKREDITASI_SEKOLAH.find((a) => a.id === input.akreditasiSekolah) || AKREDITASI_SEKOLAH[0];
  const alumniObj = REKAM_JEJAK_ALUMNI.find((a) => a.id === input.rekamJejakAlumni) || REKAM_JEJAK_ALUMNI[2];

  // Rumpun dominan dari TKA pilihan atau mapel rapor terkuat
  const mapelPilihanIds = tkaPilihanItems.map((x) => x.mapelId).filter(Boolean);
  let skorSaintek = 0;
  let skorSoshum = 0;
  mapelPilihanIds.forEach((id) => {
    const info = DAFTAR_MAPEL_PENDUKUNG.find((m) => m.id === id);
    if (info?.rumpun === 'saintek') skorSaintek += 2;
    if (info?.rumpun === 'soshum') skorSoshum += 2;
  });
  Object.entries(nilaiMapelRapor).forEach(([id, val]) => {
    const info = DAFTAR_MAPEL_PENDUKUNG.find((m) => m.id === id);
    if (info?.rumpun === 'saintek') skorSaintek += val / 100;
    if (info?.rumpun === 'soshum') skorSoshum += val / 100;
  });
  const rumpunDominan =
    skorSaintek > skorSoshum + 0.5 ? 'saintek' :
    skorSoshum > skorSaintek + 0.5 ? 'soshum' :
    'campuran';

  return {
    rataRapor,
    semValid,
    trenRapor,
    nilaiMapelRapor,
    tkaWajibItems,
    tkaPilihanItems,
    mapelPilihanIds,
    rataTkaWajib,
    rataTkaPilihan,
    rataTkaGabungan,
    kategoriTkaUtama,
    validitasTka,
    prestasiObj,
    akreditasiObj,
    alumniObj,
    rumpunDominan,
    provinsiSekolah: String(input.provinsiSekolah || '').trim(),
  };
}

/**
 * Evaluasi kecocokan & peluang SNBP + TKA siswa pada 1 Program Studi tertentu
 */
export function evaluasiProdiSnbp(major, profil, opsi = {}) {
  const { urutanPilihan = 1, uniInfo = null } = opsi;
  const infoMapel = deteksiMapelPendukungProdi(major);
  const { ambangSnbp, keketatanPersen, levelKetat } = hitungAmbangSnbpProdi(major);

  const rataRapor = profil.rataRapor || 0;

  // Hitung nilai komponen 2 (Mapel Pendukung Rapor)
  const semuaKandidatMapel = [...infoMapel.mapelIds, ...(infoMapel.altMapelIds || [])];
  const nilaiPendukungDitemukan = [];
  infoMapel.mapelIds.forEach((mId) => {
    if (profil.nilaiMapelRapor[mId] != null) {
      nilaiPendukungDitemukan.push({ id: mId, label: LABEL_MAPEL_BY_ID[mId] || mId, nilai: profil.nilaiMapelRapor[mId] });
    }
  });
  if (nilaiPendukungDitemukan.length < 2 && infoMapel.altMapelIds) {
    infoMapel.altMapelIds.forEach((mId) => {
      if (nilaiPendukungDitemukan.length < 2 && profil.nilaiMapelRapor[mId] != null) {
        nilaiPendukungDitemukan.push({ id: mId, label: LABEL_MAPEL_BY_ID[mId] || mId, nilai: profil.nilaiMapelRapor[mId] });
      }
    });
  }

  const rataMapelPendukung = nilaiPendukungDitemukan.length > 0
    ? round1(nilaiPendukungDitemukan.reduce((a, b) => a + b.nilai, 0) / nilaiPendukungDitemukan.length)
    : round1(Math.max(0, rataRapor - 1.0)); // konservatif bila mapel spesifik belum diinput

  // Kesesuaian Mapel Pilihan TKA dengan Mapel Pendukung Prodi (Kepmendikdasmen 102/M/2025)
  const tkaPilihanCocok = profil.mapelPilihanIds.filter((id) => semuaKandidatMapel.includes(id));
  let statusLinearTka = { id: 'belum_pilih', label: 'TKA Pilihan Belum Diisi', penyesuaian: 0, warna: '#64748b' };
  if (profil.mapelPilihanIds.length > 0) {
    if (tkaPilihanCocok.length >= 2) {
      statusLinearTka = { id: 'linear_penuh', label: 'Linear Penuh (2/2 Mapel TKA Cocok)', penyesuaian: 1.5, warna: '#047857' };
    } else if (tkaPilihanCocok.length === 1) {
      statusLinearTka = { id: 'linear_sebagian', label: 'Linear Sebagian (1/2 Mapel TKA Cocok)', penyesuaian: 0.3, warna: '#1d4ed8' };
    } else {
      statusLinearTka = { id: 'lintas_mapel', label: 'Lintas Mapel TKA (0/2 Cocok)', penyesuaian: -2.4, warna: '#b91c1c' };
    }
  }

  // Skor TKA khusus mapel yang cocok (bila ada)
  let bonusTkaMapelCocok = 0;
  if (tkaPilihanCocok.length > 0) {
    const itemCocok = profil.tkaPilihanItems.filter((x) => tkaPilihanCocok.includes(x.mapelId) && x.parsed);
    if (itemCocok.length > 0) {
      const avgCocok = itemCocok.reduce((a, b) => a + b.parsed.skor100, 0) / itemCocok.length;
      if (avgCocok >= 85) bonusTkaMapelCocok = 1.0;
      else if (avgCocok >= 75) bonusTkaMapelCocok = 0.4;
      else if (avgCocok < 55) bonusTkaMapelCocok = -1.2;
    }
  }

  // Rumus Indeks Gabungan SNBP + TKA:
  // 52% Komponen 1 (Rapor seluruh mapel) + 48% Komponen 2 (Mapel pendukung prodi)
  // + total penyesuaian faktor kualitatif (dibatasi realistis [-8.0, +4.5] agar tidak menggelembung)
  const basisRapor = (rataRapor * 0.52) + (rataMapelPendukung * 0.48);

  const penyesuaianPilihan = urutanPilihan === 2 ? -1.4 : 0;
  const rawBonus =
    (profil.trenRapor.bonus * 0.7)
    + (profil.prestasiObj.bonus * 0.65)
    + (profil.validitasTka.penyesuaian * 0.85)
    + (statusLinearTka.penyesuaian * 0.85)
    + (bonusTkaMapelCocok * 0.7)
    + (profil.akreditasiObj.bonus * 0.7)
    + (profil.alumniObj.bonus * 0.7)
    + penyesuaianPilihan;

  // Diminishing returns untuk bonus positif agar skor tidak melampaui realitas persaingan SNBP
  const bonusTerkalibrasi = rawBonus > 0
    ? round1(Math.min(4.6, rawBonus * 0.68))
    : round1(Math.max(-8.5, rawBonus));

  const indeksSiswa = round1(clamp(basisRapor + bonusTerkalibrasi, 40, 99.5));

  const gapIndeks = round1(indeksSiswa - ambangSnbp);
  const rawProb = 1 / (1 + Math.exp(-(gapIndeks + 0.5) / 3.5));

  // Batas realistis berdasarkan keketatan nasional (prodi <2% peminat tidak pernah 90% "pasti lolos")
  const sel = Number(major.selectivity) || 0.15;
  const maxPeluangRealistis =
    sel <= 0.02 ? 73 :
    sel <= 0.04 ? 80 :
    sel <= 0.08 ? 86 :
    92;
  const peluang = rataRapor > 0 ? Math.round(clamp(rawProb * 100, 6, maxPeluangRealistis)) : 0;

  let zona;
  if (peluang >= 72) {
    zona = { id: 'kuat', label: 'Peluang Kuat / Aman', warna: '#047857', bg: '#ecfdf5', border: '#6ee7b7' };
  } else if (peluang >= 50) {
    zona = { id: 'kompetitif', label: 'Kompetitif / Realistis', warna: '#b45309', bg: '#fffbeb', border: '#fcd34d' };
  } else if (peluang >= 32) {
    zona = { id: 'menantang', label: 'Menantang / Ambisius', warna: '#c2410c', bg: '#fff7ed', border: '#fdba74' };
  } else {
    zona = { id: 'ketat', label: 'Sangat Ketat / Risiko Tinggi', warna: '#b91c1c', bg: '#fef2f2', border: '#fca5a5' };
  }

  const provinsiPtn = uniInfo?.province || major.uni_province || '';
  const satuProvinsi = Boolean(
    profil.provinsiSekolah &&
    provinsiPtn &&
    profil.provinsiSekolah.toLowerCase() === provinsiPtn.toLowerCase()
  );

  return {
    major,
    uniName: uniInfo?.name || major.uni_name || major.uni_slug,
    uniShort: uniInfo?.short_name || major.uni_short || '',
    uniLogo: uniInfo?.logo_url || major.uni_logo || null,
    uniProvince: provinsiPtn,
    uniCity: uniInfo?.city || '',
    uniAccreditation: uniInfo?.accreditation || '',
    ambangSnbp,
    keketatanPersen,
    levelKetat,
    indeksSiswa,
    gapIndeks,
    peluang,
    zona,
    mapelPendukungLabels: infoMapel.mapelIds.map((id) => LABEL_MAPEL_BY_ID[id] || id),
    mapelPendukungIds: infoMapel.mapelIds,
    kelompokBidang: infoMapel.kelompok,
    butuhPortofolio: infoMapel.butuhPortofolio,
    nilaiPendukungDitemukan,
    rataMapelPendukung,
    statusLinearTka,
    satuProvinsi,
  };
}

/**
 * Validasi aturan domisili provinsi SNPMB untuk 2 pilihan prodi SNBP:
 * "Jika memilih 2 prodi, minimal 1 PTN harus berada di provinsi yang sama dengan sekolah asal."
 */
export function cekAturanProvinsiSnbp(evalP1, evalP2, provinsiSekolah) {
  const prov = String(provinsiSekolah || '').trim();
  if (!evalP1 || !evalP2) {
    return { valid: true, peringatan: null };
  }
  if (!prov) {
    return {
      valid: true,
      peringatan: 'Pilih Provinsi Sekolah Asal agar sistem bisa mengecek syarat domisili 2 pilihan SNBP secara otomatis.',
      tipe: 'info',
    };
  }
  const p1Sama = evalP1.uniProvince.toLowerCase() === prov.toLowerCase();
  const p2Sama = evalP2.uniProvince.toLowerCase() === prov.toLowerCase();
  if (!p1Sama && !p2Sama) {
    return {
      valid: false,
      tipe: 'error',
      peringatan: `Aturan SNPMB: Karena memilih 2 prodi, minimal 1 PTN wajib berada di provinsi sekolah asal (${prov}). Saat ini Pilihan 1 (${evalP1.uniProvince}) dan Pilihan 2 (${evalP2.uniProvince}) keduanya di luar ${prov}.`,
    };
  }
  return {
    valid: true,
    tipe: 'ok',
    peringatan: `Memenuhi aturan provinsi SNPMB (${p1Sama && p2Sama ? 'keduanya' : p1Sama ? 'Pilihan 1' : 'Pilihan 2'} berada di ${prov}).`,
  };
}

/**
 * Menjalankan simulasi & pemindaian seluruh 4.594 prodi di 173 PTN Nasional
 * dan mengembalikan:
 *  - profil siswa
 *  - evaluasi Pilihan 1 & Pilihan 2 (jika diinput target)
 *  - validasi aturan provinsi
 *  - rekomendasi 3 Tier: Zona Ideal (Kompetitif), Zona Aman (Realistis), Alternatif Vokasi / Sejenis
 */
export function jalankanSimulasiSnbpNasional(input = {}, filter = {}) {
  const profil = analisisProfilSiswaSnbp(input);
  const semuaUni = getDaftarPtnAmbis();
  const uniBySlug = new Map(semuaUni.map((u) => [u.slug, u]));
  const semuaProdi = getDaftarProdiAmbis();

  // 1. Evaluasi Target Pilihan 1 & Pilihan 2
  const findMajor = (slugOrId) => {
    if (!slugOrId) return null;
    return semuaProdi.find((m) => m.slug === slugOrId || String(m.id) === String(slugOrId)) || null;
  };

  const m1 = findMajor(input.targetPilihan1);
  const m2 = findMajor(input.targetPilihan2);
  const evalP1 = m1 ? evaluasiProdiSnbp(m1, profil, { urutanPilihan: 1, uniInfo: uniBySlug.get(m1.uni_slug) }) : null;
  const evalP2 = m2 ? evaluasiProdiSnbp(m2, profil, { urutanPilihan: 2, uniInfo: uniBySlug.get(m2.uni_slug) }) : null;
  const cekProvinsi = cekAturanProvinsiSnbp(evalP1, evalP2, profil.provinsiSekolah);

  // 2. Saring kandidat prodi nasional untuk rekomendasi otomatis
  const fProv = String(filter.provinsi || '').trim().toLowerCase();
  const fRumpun = String(filter.rumpun || 'semua').trim().toLowerCase();
  const fJenjang = String(filter.jenjang || 'semua').trim().toLowerCase();
  const fMinat = String(filter.kataKunciMinat || '').trim().toLowerCase();
  const fHanyaLinearTka = Boolean(filter.hanyaLinearTka);

  const hasilEvaluasi = [];
  for (let i = 0; i < semuaProdi.length; i++) {
    const m = semuaProdi[i];
    const uni = uniBySlug.get(m.uni_slug);
    if (fProv && fProv !== 'semua') {
      if (String(uni?.province || '').toLowerCase() !== fProv) continue;
    }
    if (fRumpun !== 'semua' && fRumpun !== 'otomatis') {
      if (String(m.rumpun || '').toLowerCase() !== fRumpun) continue;
    } else if (fRumpun === 'otomatis' && profil.rumpunDominan !== 'campuran') {
      if (String(m.rumpun || '').toLowerCase() !== profil.rumpunDominan) continue;
    }
    if (fJenjang !== 'semua') {
      const deg = String(m.degree_type || '').toLowerCase();
      if (fJenjang === 's1' && deg !== 'sarjana') continue;
      if (fJenjang === 'vokasi' && !deg.includes('diploma') && !deg.includes('terapan')) continue;
    }
    if (fMinat) {
      const hay = `${m.name || ''} ${uni?.name || ''} ${uni?.short_name || ''} ${uni?.city || ''}`.toLowerCase();
      if (!hay.includes(fMinat)) continue;
    }

    const ev = evaluasiProdiSnbp(m, profil, { urutanPilihan: 1, uniInfo: uni });
    if (fHanyaLinearTka && profil.mapelPilihanIds.length > 0 && ev.statusLinearTka.id === 'lintas_mapel') {
      continue;
    }
    hasilEvaluasi.push(ev);
  }

  // Hitung skor ranking relevansi per prodi agar hasil teratas paling bermutu & relevan
  const skorRelevansi = (ev, targetProbIdeal) => {
    const jarakProb = Math.abs(ev.peluang - targetProbIdeal);
    const bonusLinear =
      ev.statusLinearTka.id === 'linear_penuh' ? 28 :
      ev.statusLinearTka.id === 'linear_sebagian' ? 12 :
      ev.statusLinearTka.id === 'lintas_mapel' ? -22 : 0;
    const bonusProv = ev.satuProvinsi ? 6 : 0;
    const bonusAcc = String(ev.major.accreditation || '').toLowerCase() === 'unggul' ? 5 : 0;
    const bonusUniAcc = String(ev.uniAccreditation || '').toLowerCase() === 'unggul' ? 4 : 0;
    const bonusCap = Math.min(5, (Number(ev.major.capacity) || 20) / 25);
    return 100 - jarakProb * 1.4 + bonusLinear + bonusProv + bonusAcc + bonusUniAcc + bonusCap;
  };

  // Tier 1: Zona Impian Kompetitif (50% - 71%) — ideal untuk Pilihan 1 yang menantang tapi realistis
  const zonaKompetitif = hasilEvaluasi
    .filter((e) => e.peluang >= 50 && e.peluang <= 71 && String(e.major.degree_type || '').toLowerCase() === 'sarjana')
    .sort((a, b) => skorRelevansi(b, 62) - skorRelevansi(a, 62))
    .slice(0, 12);

  // Tier 2: Zona Kuat / Aman (72% - 92%) — ideal untuk jangkar Pilihan 1 atau Pilihan 2
  const zonaAman = hasilEvaluasi
    .filter((e) => e.peluang >= 72 && String(e.major.degree_type || '').toLowerCase() === 'sarjana')
    .sort((a, b) => skorRelevansi(b, 80) - skorRelevansi(a, 80))
    .slice(0, 12);

  // Tier 3: Alternatif Vokasi (D4 / D3) dengan peluang kuat
  const zonaVokasi = hasilEvaluasi
    .filter((e) => {
      const deg = String(e.major.degree_type || '').toLowerCase();
      return (deg.includes('diploma') || deg.includes('terapan')) && e.peluang >= 58;
    })
    .sort((a, b) => skorRelevansi(b, 78) - skorRelevansi(a, 78))
    .slice(0, 10);

  // Alternatif sejenis untuk Target Pilihan 1 bila peluang P1 < 55%
  let alternatifTarget1 = [];
  if (evalP1 && evalP1.peluang < 58) {
    const kataKunciP1 = String(evalP1.major.name || '')
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !['ilmu', 'studi', 'teknologi', 'pendidikan', 'fakultas', 'program'].includes(w));

    alternatifTarget1 = semuaProdi
      .filter((m) => m.slug !== evalP1.major.slug)
      .map((m) => {
        const namaLc = String(m.name || '').toLowerCase();
        const cocokKata = kataKunciP1.some((w) => namaLc.includes(w));
        const ev = evaluasiProdiSnbp(m, profil, { urutanPilihan: 1, uniInfo: uniBySlug.get(m.uni_slug) });
        const cocokKelompok = ev.kelompokBidang === evalP1.kelompokBidang;
        if (!cocokKata && !cocokKelompok) return null;
        return { ...ev, _cocokKata: cocokKata ? 1 : 0 };
      })
      .filter((e) => e && e.peluang >= Math.max(55, evalP1.peluang + 10))
      .sort((a, b) => (b._cocokKata - a._cocokKata) || (skorRelevansi(b, 76) - skorRelevansi(a, 76)))
      .slice(0, 6);
  }

  return {
    profil,
    evalP1,
    evalP2,
    cekProvinsi,
    totalProdiDipindai: hasilEvaluasi.length,
    totalPtnNasional: semuaUni.length,
    totalProdiNasional: semuaProdi.length,
    rekomendasi: {
      zonaKompetitif,
      zonaAman,
      zonaVokasi,
      alternatifTarget1,
    },
  };
}

/**
 * Narasi strategi konsultasi deterministik (instan & sebagai fallback bila API AI sibuk)
 */
export function buatNarasiStrategiFallback(hasil, namaSiswa = 'Siswa') {
  const p = hasil?.profil;
  if (!p || !p.rataRapor) {
    return 'Masukkan nilai rapor semester 1–5 dan hasil TKA siswa terlebih dahulu untuk menyusun strategi SNBP.';
  }

  const bagian = [];
  bagian.push(
    `1. Evaluasi Profil Rapor & Validasi TKA: ${namaSiswa} memiliki rata-rata rapor semester 1–5 sebesar ${p.rataRapor} dengan tren ${p.trenRapor.label.toLowerCase()}. ` +
    (p.rataTkaGabungan !== null
      ? `Nilai TKA gabungan berada di skala ekuivalen ${p.rataTkaGabungan}/100 (${p.kategoriTkaUtama.label}) dengan status "${p.validitasTka.label}". ${p.validitasTka.catatan}`
      : `Nilai TKA belum dilengkapi — pada aturan resmi SNBP 2027 (rilis 15 Des 2026), siswa wajib memiliki nilai lengkap TKA Kemendikdasmen sebagai syarat eligible sekaligus validator rapor.`)
  );

  if (hasil.evalP1 || hasil.evalP2) {
    const teksP1 = hasil.evalP1
      ? `Pilihan 1 (${hasil.evalP1.major.name} — ${hasil.evalP1.uniShort || hasil.evalP1.uniName}) memiliki estimasi peluang ${hasil.evalP1.peluang}% (${hasil.evalP1.zona.label}, ${hasil.evalP1.statusLinearTka.label})`
      : '';
    const teksP2 = hasil.evalP2
      ? `Pilihan 2 (${hasil.evalP2.major.name} — ${hasil.evalP2.uniShort || hasil.evalP2.uniName}) memiliki estimasi peluang ${hasil.evalP2.peluang}% (${hasil.evalP2.zona.label})`
      : '';
    const provMsg = hasil.cekProvinsi?.peringatan ? ` ${hasil.cekProvinsi.peringatan}` : '';
    bagian.push(
      `2. Evaluasi Target PTN: ${[teksP1, teksP2].filter(Boolean).join('; sedangkan ')}.${provMsg}`
    );
  } else {
    const topAman = hasil.rekomendasi?.zonaAman?.[0];
    const topKomp = hasil.rekomendasi?.zonaKompetitif?.[0];
    bagian.push(
      `2. Strategi Kombinasi Pilihan SNBP: Disarankan memadukan 1 pilihan kompetitif` +
      (topKomp ? ` seperti ${topKomp.major.name} (${topKomp.uniShort || topKomp.uniName}, ~${topKomp.peluang}%)` : '') +
      ` sebagai Pilihan 1, lalu mengunci peluang dengan pilihan zona aman` +
      (topAman ? ` seperti ${topAman.major.name} (${topAman.uniShort || topAman.uniName}, ~${topAman.peluang}%)` : '') +
      ` di provinsi sekolah asal sebagai Pilihan 2.`
    );
  }

  bagian.push(
    `3. Rencana Aksi & Komitmen SNBP 2027: Ingat aturan ketat SNPMB 2027 bahwa siswa yang lulus SNBP tidak boleh mendaftar UTBK-SNBT maupun Seleksi Mandiri di PTN mana pun — pastikan Pilihan 1 & 2 benar-benar prodi yang siap diambil. Pantau jadwal resmi (Pengisian PDSS 4 Jan–1 Feb 2027, Pendaftaran SNBP 2–16 Feb 2027, Pengumuman 30 Mar 2027) sambil tetap menyiapkan pendampingan UTBK-SNBT 2027 (termasuk subtes terbaru Literasi Ilmu Pengetahuan).`
  );

  return bagian.join('\n\n');
}

export default {
  JADWAL_RESMI_SNBP_2027,
  DAFTAR_MAPEL_PENDUKUNG,
  LABEL_MAPEL_BY_ID,
  TINGKAT_PRESTASI,
  AKREDITASI_SEKOLAH,
  REKAM_JEJAK_ALUMNI,
  normalisasiSkorTka,
  kategoriTkaDariSkor,
  deteksiMapelPendukungProdi,
  hitungAmbangSnbpProdi,
  analisisProfilSiswaSnbp,
  evaluasiProdiSnbp,
  cekAturanProvinsiSnbp,
  jalankanSimulasiSnbpNasional,
  buatNarasiStrategiFallback,
};
