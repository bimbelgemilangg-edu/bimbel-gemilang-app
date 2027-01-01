// src/data/bankSoalPerKelasRegistry.js
// ==============================================================================
// PUSAT FOLDER & REGISTRY MODUL PDF + BANK SOAL RESMI PER KELAS (BIMBEL GEMILANG)
// ==============================================================================
// Satu sumber kebenaran tunggal agar Siswa & Tentor memakai katalog yang 100%
// seragam dan TERKUNCI ketat berdasarkan:
//   Jenjang (SD / SMP / SMA) -> Kelas Spesifik (1..12) -> Mapel -> Bab -> Subbab
//
// Pagar Anti-Salah-Kelas:
//   - Latihan Harian / Per Bab WAJIB terkunci ke angka kelas spesifik (7/8/9/10/dst.)
//     sehingga soal Kelas 9 TIDAK PERNAH bocor ke Kelas 7.
//   - Soal Lintas Bab (TKA SD, TKA SMP, UTBK SMA) dipisahkan di mode khusus 'TKA'.
//   - Slot kelas yang belum memiliki modul/bank soal lokal (SD 1-6, SMA 11-12)
//     sudah disiapkan agar tinggal ditambahkan menyusul tanpa mengubah UI.
// ==============================================================================

import { ELEARNING_SMP7_MAPEL } from './elearningRegulerSmp7Data.js';
import { ELEARNING_SMP8_MAPEL } from './elearningRegulerSmp8Data.js';
import { ELEARNING_SMP9_MAPEL } from './elearningRegulerSmp9Data.js';
import { ELEARNING_SMA10_MAPEL } from './elearningRegulerSma10Data.js';

import { BANK_SOAL_SMP7 } from './bankSoalSmp7Data.js';
import { BANK_SOAL_SMP8 } from './bankSoalSmp8Data.js';
import { BANK_SOAL_SMP9 } from './bankSoalSmp9Data.js';
import { BANK_SOAL_SMA10 } from './bankSoalSma10Data.js';

// Peta kode mapel lokal (mtk/bind/bing/ipa/ips) <-> kode baku sistem (MTK/BIN/BIG/IPA/IPS)
const ALIAS_KE_KODE_BAKU = {
  mtk: 'MTK',
  matematika: 'MTK',
  math: 'MTK',
  numerasi: 'MTK',
  'matematika wajib': 'MTK',
  mtk_tl: 'MTK_TL',
  'matematika tingkat lanjut': 'MTK_TL',
  'matematika peminatan': 'MTK_TL',
  ipa: 'IPA',
  sains: 'IPA',
  'ilmu pengetahuan alam': 'IPA',
  'ilmu pengetahuan alam (ipa)': 'IPA',
  ipas: 'IPAS',
  ips: 'IPS',
  'ilmu pengetahuan sosial': 'IPS',
  'ilmu pengetahuan sosial (ips)': 'IPS',
  bind: 'BIN',
  bin: 'BIN',
  bindo: 'BIN',
  'b. indonesia': 'BIN',
  'bahasa indonesia': 'BIN',
  literasi: 'BIN',
  bing: 'BIG',
  big: 'BIG',
  english: 'BIG',
  'b. inggris': 'BIG',
  'bahasa inggris': 'BIG',
  fis: 'FIS',
  fisika: 'FIS',
  kim: 'KIM',
  kimia: 'KIM',
  bio: 'BIO',
  biologi: 'BIO',
  eko: 'EKO',
  ekonomi: 'EKO',
  geo: 'GEO',
  geografi: 'GEO',
  sos: 'SOS',
  sosiologi: 'SOS',
  sej: 'SEJ',
  sejarah: 'SEJ',
  ppkn: 'PPKN',
  pkn: 'PPKN',
  tik: 'TIK',
  informatika: 'TIK',
};

const KODE_BAKU_KE_LOKAL = {
  MTK: 'mtk',
  IPA: 'ipa',
  IPS: 'ips',
  BIN: 'bind',
  BIG: 'bing',
};

export function normalisasiKodeMapelStandar(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return '';
  const low = s.toLowerCase().replace(/\s+/g, ' ');
  if (ALIAS_KE_KODE_BAKU[low]) return ALIAS_KE_KODE_BAKU[low];
  if (low.includes('matematika tingkat lanjut') || low.includes('mtk lanjut')) return 'MTK_TL';
  if (low.includes('matematika') || low.includes('mtk') || low.includes('numerasi')) return 'MTK';
  if (low.includes('ipas')) return 'IPAS';
  if (low.includes('ipa') || low.includes('sains')) return 'IPA';
  if (low.includes('ips') || low.includes('sosial')) return 'IPS';
  if (low.includes('indonesia') || low.includes('bindo') || low === 'bind' || low === 'bin') return 'BIN';
  if (low.includes('inggris') || low.includes('english') || low === 'bing' || low === 'big') return 'BIG';
  if (low.includes('fisika')) return 'FIS';
  if (low.includes('kimia')) return 'KIM';
  if (low.includes('biologi')) return 'BIO';
  if (low.includes('ekonomi')) return 'EKO';
  if (low.includes('geografi')) return 'GEO';
  if (low.includes('sosiologi')) return 'SOS';
  if (low.includes('sejarah')) return 'SEJ';
  if (low.includes('ppkn') || low.includes('pancasila')) return 'PPKN';
  if (low.includes('informatika') || low.includes('tik')) return 'TIK';
  return s.toUpperCase();
}

export function kodeMapelKeLokal(raw = '') {
  const baku = normalisasiKodeMapelStandar(raw);
  return KODE_BAKU_KE_LOKAL[baku] || String(raw || '').trim().toLowerCase();
}

/**
 * Mengekstrak angka kelas spesifik (1..12) dari teks bebas seperti:
 * "7 SMP", "Kelas 8A", "9B", "10 SMA", "X IPA", "XI IPS", "XII", "6 SD".
 * Mengembalikan null bila tidak ditemukan angka kelas yang jelas.
 */
export function ekstrakKelasAngka(teks = '') {
  const s = String(teks || '').trim();
  if (!s) return null;
  // Cek angka 10, 11, 12 terlebih dahulu agar tidak tertangkap '1'
  const m12 = s.match(/(?:^|\b|kelas\s*)(10|11|12)(?:\b|\s*(?:sma|smk|ma|[a-z]))/i);
  if (m12) return Number(m12[1]);
  const m9 = s.match(/(?:^|\b|kelas\s*)([1-9])(?:\b|\s*(?:sd|mi|smp|mts|[a-f]))/i);
  if (m9) return Number(m9[1]);
  // Cek angka Romawi SMA/SMP (XII, XI, X, IX, VIII, VII)
  const u = s.toUpperCase();
  if (/\bXII\b/.test(u)) return 12;
  if (/\bXI\b/.test(u)) return 11;
  if (/\bX\b/.test(u)) return 10;
  if (/\bIX\b/.test(u)) return 9;
  if (/\bVIII\b/.test(u)) return 8;
  if (/\bVII\b/.test(u)) return 7;
  return null;
}

export function jenjangDariKelasAngka(kelasNum) {
  const n = Number(kelasNum);
  if (n >= 1 && n <= 6) return 'SD';
  if (n >= 7 && n <= 9) return 'SMP';
  if (n >= 10 && n <= 12) return 'SMA';
  return '';
}

export function labelKelasResmi(kelasNum) {
  const n = Number(kelasNum);
  const j = jenjangDariKelasAngka(n);
  return j ? `${n} ${j}` : '';
}

/**
 * Daftar folder kelas resmi per jenjang (urut rapi SD 1-6, SMP 7-9, SMA 10-12).
 */
export const REGISTRY_KELAS_PER_JENJANG = {
  SD: [
    { kelas: 1, label: 'Kelas 1 SD', jenjang: 'SD', modulMapels: [], bankSoal: [], status: 'menyusul' },
    { kelas: 2, label: 'Kelas 2 SD', jenjang: 'SD', modulMapels: [], bankSoal: [], status: 'menyusul' },
    { kelas: 3, label: 'Kelas 3 SD', jenjang: 'SD', modulMapels: [], bankSoal: [], status: 'menyusul' },
    { kelas: 4, label: 'Kelas 4 SD', jenjang: 'SD', modulMapels: [], bankSoal: [], status: 'menyusul' },
    { kelas: 5, label: 'Kelas 5 SD', jenjang: 'SD', modulMapels: [], bankSoal: [], status: 'menyusul' },
    { kelas: 6, label: 'Kelas 6 SD', jenjang: 'SD', modulMapels: [], bankSoal: [], status: 'menyusul' },
  ],
  SMP: [
    { kelas: 7, label: 'Kelas 7 SMP', jenjang: 'SMP', modulMapels: ELEARNING_SMP7_MAPEL, bankSoal: BANK_SOAL_SMP7, status: 'siap' },
    { kelas: 8, label: 'Kelas 8 SMP', jenjang: 'SMP', modulMapels: ELEARNING_SMP8_MAPEL, bankSoal: BANK_SOAL_SMP8, status: 'siap' },
    { kelas: 9, label: 'Kelas 9 SMP', jenjang: 'SMP', modulMapels: ELEARNING_SMP9_MAPEL, bankSoal: BANK_SOAL_SMP9, status: 'siap' },
  ],
  SMA: [
    { kelas: 10, label: 'Kelas 10 SMA', jenjang: 'SMA', modulMapels: ELEARNING_SMA10_MAPEL, bankSoal: BANK_SOAL_SMA10, status: 'siap' },
    { kelas: 11, label: 'Kelas 11 SMA', jenjang: 'SMA', modulMapels: [], bankSoal: [], status: 'menyusul' },
    { kelas: 12, label: 'Kelas 12 SMA', jenjang: 'SMA', modulMapels: [], bankSoal: [], status: 'menyusul' },
  ],
};

export const SEMUA_FOLDER_KELAS = [
  ...REGISTRY_KELAS_PER_JENJANG.SD,
  ...REGISTRY_KELAS_PER_JENJANG.SMP,
  ...REGISTRY_KELAS_PER_JENJANG.SMA,
];

const MAP_BY_KELAS = new Map(SEMUA_FOLDER_KELAS.map((f) => [f.kelas, f]));

export function ambilInfoFolderKelas(kelasNum) {
  return MAP_BY_KELAS.get(Number(kelasNum)) || null;
}

export function daftarKelasPerJenjang(jenjang = 'SMP') {
  const j = String(jenjang || 'SMP').toUpperCase();
  const list = REGISTRY_KELAS_PER_JENJANG[j] || REGISTRY_KELAS_PER_JENJANG.SMP;
  return list.map((f) => {
    const jumlahBabPdf = f.modulMapels.reduce((acc, m) => acc + (m.babs?.length || 0), 0);
    return {
      kelas: f.kelas,
      label: f.label,
      jenjang: f.jenjang,
      status: f.status,
      jumlahMapel: f.modulMapels.length,
      jumlahBabPdf,
      jumlahSoal: f.bankSoal.length,
    };
  });
}

/**
 * Mengembalikan katalog mapel + bab PDF + statistik jumlah soal per bab & subbab
 * khusus untuk 1 kelas tertentu (terkunci ketat pada kelasNum).
 */
export function ambilKatalogModulKelas(kelasNum) {
  const info = ambilInfoFolderKelas(kelasNum);
  if (!info || info.modulMapels.length === 0) return [];

  const soalByBab = new Map();
  const soalByBabSub = new Map();
  for (const s of info.bankSoal) {
    const bId = s.babId || '';
    soalByBab.set(bId, (soalByBab.get(bId) || 0) + 1);
    const subKey = `${bId}::${s.subbabHuruf || 'A'}`;
    soalByBabSub.set(subKey, (soalByBabSub.get(subKey) || 0) + 1);
  }

  return info.modulMapels.map((m) => ({
    ...m,
    kelas: info.kelas,
    jenjang: info.jenjang,
    kodeBaku: normalisasiKodeMapelStandar(m.kode || m.nama),
    totalSoalMapel: info.bankSoal.filter((s) => s.mapelKode === m.kode).length,
    babs: (m.babs || []).map((b) => ({
      ...b,
      kelas: info.kelas,
      jenjang: info.jenjang,
      jumlahSoal: soalByBab.get(b.babId) || 0,
      subbab: (b.subbab || []).map((sb) => ({
        ...sb,
        jumlahSoal: soalByBabSub.get(`${b.babId}::${sb.huruf}`) || 0,
      })),
    })),
  }));
}

/**
 * Mengonversi 1 butir dari Bank Soal Master (bankSoalSmp7/8/9/Sma10) ke format
 * standar BankSoalKisiKisiModal / konversiBankSoalKeItemKuis.
 */
export function konversiSoalMasterKeFormatBank(raw = {}) {
  const kodeBaku = normalisasiKodeMapelStandar(raw.mapelKode || raw.mapelNama);
  const opsiArr = Array.isArray(raw.opsi) ? raw.opsi : [];
  const opsiGambarArr = Array.isArray(raw.opsiGambar) ? raw.opsiGambar : [];
  const hurufList = ['A', 'B', 'C', 'D', 'E'];

  const opsiJawaban = opsiArr.map((teks, idx) => ({
    key: hurufList[idx] || String(idx + 1),
    teks: String(teks || '').trim(),
    gambar: opsiGambarArr[idx] || '',
  }));

  const gambarUrls = [];
  if (raw.gambarUrl) gambarUrls.push(raw.gambarUrl);
  if (Array.isArray(raw.gambarUrls)) {
    raw.gambarUrls.forEach((u) => {
      if (u && !gambarUrls.includes(u)) gambarUrls.push(u);
    });
  }

  const labelBabLengkap = raw.babNomor
    ? `Bab ${raw.babNomor}: ${raw.judulBab || ''}`.trim()
    : (raw.judulBab || 'Materi Inti');

  const labelSubbab = raw.subbabHuruf
    ? `${raw.subbabHuruf}. ${raw.subbabJudul || ''}`.trim()
    : (raw.subbabJudul || '');

  const jenis = String(raw.jenisSoal || 'pg').toLowerCase();
  const tipeSoal =
    jenis === 'pg_kompleks' || jenis === 'multiselect' ? 'pg_kompleks' :
    jenis === 'benar_salah' || jenis === 'truefalse' ? 'benar_salah' :
    jenis === 'isian' || jenis === 'isian_singkat' ? 'isian_singkat' :
    'pg_sederhana';

  return {
    id: raw.id,
    subtesKode: kodeBaku,
    mapelKodeLokal: raw.mapelKode || kodeMapelKeLokal(kodeBaku),
    mapelNama: raw.mapelNama || kodeBaku,
    jenjang: raw.jenjang || jenjangDariKelasAngka(raw.kelas),
    kelas: Number(raw.kelas) || null,
    babId: raw.babId || '',
    babNomor: Number(raw.babNomor) || 0,
    judulBab: raw.judulBab || '',
    namaBab: labelBabLengkap,
    subbabHuruf: raw.subbabHuruf || '',
    subbabJudul: raw.subbabJudul || '',
    labelSubbab,
    materi: labelSubbab ? `${labelBabLengkap} — ${labelSubbab}` : labelBabLengkap,
    kompetensi: raw.kompetensi || '',
    tipeSoal,
    teksSoal: String(raw.pertanyaan || raw.soal || '').trim(),
    pertanyaanHtml: raw.pertanyaanHtml || '',
    bacaan: String(raw.bacaan || raw.wacana || '').trim(),
    gambarUrls,
    opsiJawaban,
    opsi: opsiJawaban,
    opsiHtml: Array.isArray(raw.opsiHtml) ? raw.opsiHtml : [],
    kunci: raw.kunci || 'A',
    kunciTeks: String(raw.kunci || 'A'),
    pembahasan: String(raw.pembahasan || '').trim(),
    pembahasanHtml: raw.pembahasanHtml || '',
    kesulitan: String(raw.kesulitan || 'sedang').toLowerCase(),
    levelKognitif: raw.levelKognitif || '',
    estimasiMenit: Number(raw.estimasiMenit) || 2,
    sumber: raw.sumber || `Bank Soal Resmi Kelas ${raw.kelas || ''}`,
    isMasterPerKelas: true,
  };
}

/**
 * Mengonversi 1 butir Bank Soal Master ke format yang langsung dipakai oleh
 * ModalSiapkanLatihanSesi.jsx (latihan sesi tatap muka pra-kelas).
 */
export function konversiSoalMasterKeFormatSesi(raw = {}, idx = 0) {
  const opsiArr = Array.isArray(raw.opsi) ? raw.opsi : [];
  const hurufList = ['A', 'B', 'C', 'D', 'E'];
  const opsi = opsiArr.map((teks, i) => ({
    label: hurufList[i] || String(i + 1),
    text: String(teks || '').trim(),
    gambar: Array.isArray(raw.opsiGambar) ? (raw.opsiGambar[i] || '') : '',
  }));

  const labelBab = raw.babNomor
    ? `Bab ${raw.babNomor}: ${raw.judulBab || ''}`.trim()
    : (raw.judulBab || '');
  const labelSub = raw.subbabHuruf
    ? `${raw.subbabHuruf}. ${raw.subbabJudul || ''}`.trim()
    : (raw.subbabJudul || '');

  return {
    id: raw.id || `master_sesi_${idx}`,
    teksSoal: String(raw.pertanyaan || raw.soal || '').trim(),
    bacaan: String(raw.bacaan || '').trim(),
    gambar: raw.gambarUrl || '',
    opsi,
    kunci: String(raw.kunci || 'A').trim().toUpperCase(),
    pembahasan: String(raw.pembahasan || '').trim(),
    mapel: raw.mapelKode || kodeMapelKeLokal(raw.mapelNama),
    jenjang: raw.jenjang || jenjangDariKelasAngka(raw.kelas),
    kelas: Number(raw.kelas) || null,
    tingkatKelas: `Kelas ${raw.kelas || ''}`,
    babId: raw.babId || '',
    babNomor: Number(raw.babNomor) || 0,
    judulBab: raw.judulBab || '',
    materi: labelBab,
    subBab: labelSub,
    subbabHuruf: raw.subbabHuruf || '',
    kesulitan: String(raw.kesulitan || 'sedang').toLowerCase(),
    status: 'aktif',
    sumber: raw.sumber || `Bank Soal Master Kelas ${raw.kelas || ''}`,
    isMasterPerKelas: true,
  };
}

/**
 * Mengambil soal dari folder Bank Soal Master yang TERKUNCI KETAT ke 1 kelas.
 * Tidak pernah mencampur soal kelas lain (mis. Kelas 9 tidak akan pernah muncul
 * ketika parameter kelas = 7).
 */
export function ambilBankSoalResmiPerKelas({
  kelas,
  mapelKode = 'SEMUA',
  babId = 'SEMUA',
  subbabHuruf = 'SEMUA',
  kesulitan = 'SEMUA',
  format = 'bank', // 'bank' | 'sesi' | 'raw'
} = {}) {
  const info = ambilInfoFolderKelas(kelas);
  if (!info || info.bankSoal.length === 0) return [];

  const targetMapelBaku = mapelKode && mapelKode !== 'SEMUA'
    ? normalisasiKodeMapelStandar(mapelKode)
    : 'SEMUA';
  const targetKesulitan = String(kesulitan || 'SEMUA').toLowerCase();

  const tersaring = info.bankSoal.filter((s) => {
    // Pagar keras 1: kelas wajib cocok persis
    if (Number(s.kelas) !== Number(info.kelas)) return false;
    // Pagar keras 2: mapel
    if (targetMapelBaku !== 'SEMUA') {
      const mBaku = normalisasiKodeMapelStandar(s.mapelKode || s.mapelNama);
      if (mBaku !== targetMapelBaku) return false;
    }
    // Pagar keras 3: bab
    if (babId && babId !== 'SEMUA' && s.babId !== babId) return false;
    // Pagar keras 4: subbab
    if (subbabHuruf && subbabHuruf !== 'SEMUA' && String(s.subbabHuruf || '').toUpperCase() !== String(subbabHuruf).toUpperCase()) {
      return false;
    }
    // Pagar keras 5: kesulitan
    if (targetKesulitan !== 'semua') {
      const k = String(s.kesulitan || 'sedang').toLowerCase();
      if (targetKesulitan === 'sulit') {
        if (k !== 'sulit' && k !== 'sangat-sulit') return false;
      } else if (k !== targetKesulitan) {
        return false;
      }
    }
    return true;
  });

  if (format === 'raw') return tersaring;
  if (format === 'sesi') return tersaring.map((s, idx) => konversiSoalMasterKeFormatSesi(s, idx));
  return tersaring.map(konversiSoalMasterKeFormatBank);
}

/**
 * Menyaring soal Firestore tambahan (`bank_soal`) agar HANYA dokumen yang
 * secara eksplisit berlabel kelas sama dengan `kelasAngka` yang boleh masuk ke
 * folder kelas reguler. Soal TKA/UTBK atau soal tanpa label kelas tidak akan
 * menyusup ke folder kelas 7/8/9/10/11/12!
 */
export function cekDokumenCocokKelasKetat(doc = {}, kelasAngka) {
  const target = Number(kelasAngka);
  if (!target) return false;

  // Tolak soal berlabel TKA / UTBK / SNBT di mode latihan harian per kelas
  const metaPaket = `${doc.paket || ''} ${doc.judulPaket || ''} ${doc.sumber || ''} ${doc.kategori || ''} ${doc.namaBab || ''}`.toUpperCase();
  if (/\b(TKA|UTBK|SNBT|TRY\s*OUT\s*AKBAR)\b/.test(metaPaket)) return false;

  const rawKelas = doc.kelas ?? doc.kelasSekolah ?? doc.tingkatKelas ?? '';
  const k = ekstrakKelasAngka(String(rawKelas));
  if (!k) return false;
  return k === target;
}

/**
 * Memilih N soal secara acak yang seimbang (tanpa duplikat) dari daftar soal
 * yang sudah terkunci ke bab/subbab tertentu.
 */
export function pilihSoalAcakTerarah(daftarSoal = [], jumlah = 10, excludeIds = new Set()) {
  const kandidat = (daftarSoal || []).filter((s) => s && !excludeIds.has(String(s.id)));
  const copy = [...kandidat];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(1, Math.min(jumlah, copy.length)));
}
