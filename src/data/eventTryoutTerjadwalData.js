// src/data/eventTryoutTerjadwalData.js
// ==============================================================================
// JADWAL EVENT TRYOUT TERJADWAL SMA (2 KALI SEMINGGU) — AMBISPTN BENCHMARK
//
// Karakteristik:
// 1. Jadwal rutin 2x sebulan khusus siswa SMA / UTBK.
// 2. Bahasa marketing profesional:
//    - Tryout Fundamental UTBK 1 & 2 (Awal bulan)
//    - Ambis UTBK (Seri akselerasi tengah bulan)
//    - Siap UTBK (Seri uji ketahanan wacana & waktu)
//    - Berjuang UTBK (Seri akbar penentuan passing grade)
// 3. Terkunci dengan token resmi panitia & terhubung langsung ke Portal CBT
//    Profesional (/tobk/ruang-tunggu).
// ==============================================================================

import { SUBTES_RESMI_UTBK_2026, SOAL_PRESET_UTBK } from './utbk2026KatkielData.js';
import {
  SESI_RESMI_TKA_2026,
  SOAL_TKA_2026_SMP_MTK_PAKET_A,
  SOAL_TKA_2026_SMP_MTK_PAKET_B,
  SOAL_TKA_2026_SMP_BINDO_PAKET_A,
  SOAL_TKA_2026_SMP_BINDO_PAKET_B,
} from './tka2026DiyData.js';
import {
  SOAL_JOGJA_TPM1_MTK_A,
  SOAL_JOGJA_TPM1_MTK_B,
  SOAL_SLEMAN_WU_MTK,
  SOAL_BANTUL_TO1_MTK_A,
  SOAL_JOGJA_TPM1_BINDO_A,
  SOAL_JOGJA_TPM1_BINDO_B,
  SOAL_SLEMAN_WU_BINDO,
  SOAL_BANTUL_TO1_BINDO_A,
} from './tkaSmpDriveBankData.js';
import { SOAL_TKA_2026_SD_MTK, SOAL_TKA_2026_SD_BINDO } from './tka2026SdData.js';

// Daftar Nama Bulan Bahasa Indonesia
const BULAN_IND = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI_IND = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function formatTanggalInd(tglStr) {
  if (!tglStr) return '';
  const mIso = String(tglStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  const d = mIso
    ? new Date(Number(mIso[1]), Number(mIso[2]) - 1, Number(mIso[3]))
    : new Date(tglStr);
  if (isNaN(d.getTime())) return String(tglStr);
  const hari = HARI_IND[d.getDay()];
  const tgl = d.getDate();
  const bln = BULAN_IND[d.getMonth()];
  const thn = d.getFullYear();
  return `${hari}, ${tgl} ${bln} ${thn}`;
}

// ------------------------------------------------------------------------------
// GENERATOR JADWAL EVENT RESMI UTBK SMA (TEPAT 2 KALI SEBULAN)
// Seri berganti setiap bulan:
// - November 2026 : Fondasi UTBK 1 & 2
// - Desember 2026 : Ambis UTBK 1 & 2
// - Januari 2027  : Siap UTBK 1 & 2
// - Februari 2027 : Berjuang UTBK 1 & 2
// - Maret 2027    : Puncak UTBK 1 & 2 (Gladi Bersih)
// ------------------------------------------------------------------------------
function susunEventRutinSma() {
  const masterJadwalPerBulan = [
    // NOVEMBER 2026: Fondasi UTBK
    {
      tglIso: '2026-11-21', // HARI INI: Siap digunakan uji coba kapan saja
      judul: 'Tryout Fondasi UTBK 1 — Seri Gladi 21 November 2026',
      subjudul: 'Pemetaan fondasi awal TPS & penguasaan logika penalaran analitis (Simulasi CBT Resmi)',
      badgeKategori: 'Fondasi UTBK',
      token: 'FONDASI-1',
    },
    {
      tglIso: '2026-11-18',
      judul: 'Tryout Fondasi UTBK 1 — Seri November 2026',
      subjudul: 'Pemetaan fondasi awal TPS & penguasaan logika penalaran analitis',
      badgeKategori: 'Fondasi UTBK',
      token: 'FONDASI-1',
    },
    {
      tglIso: '2026-11-28',
      judul: 'Tryout Fondasi UTBK 2 — Seri November 2026',
      subjudul: 'Pemantapan literasi bahasa, pemahaman wacana kritis & penalaran matematika',
      badgeKategori: 'Fondasi UTBK',
      token: 'FONDASI-2',
    },

    // DESEMBER 2026: Ambis UTBK
    {
      tglIso: '2026-12-09',
      judul: 'Ambis UTBK 1 — Seri Desember 2026',
      subjudul: 'Akselerasi kecepatan berhitung aljabar kuantitatif & penalaran deduktif',
      badgeKategori: 'Ambis UTBK',
      token: 'AMBIS-1',
    },
    {
      tglIso: '2026-12-19',
      judul: 'Ambis UTBK 2 — Seri Desember 2026',
      subjudul: 'Simulasi akbar tengah tahun dan evaluasi ketahanan pengerjaan 195 menit',
      badgeKategori: 'Ambis UTBK',
      token: 'AMBIS-2',
    },

    // JANUARI 2027: Siap UTBK
    {
      tglIso: '2027-01-13',
      judul: 'Siap UTBK 1 — Seri Januari 2027',
      subjudul: 'Uji ketahanan wacana analitis, problem solving & kekebalan distraktor',
      badgeKategori: 'Siap UTBK',
      token: 'SIAP-1',
    },
    {
      tglIso: '2027-01-23',
      judul: 'Siap UTBK 2 — Seri Januari 2027',
      subjudul: 'Peringkat nasional antarcabang dan kalibrasi passing grade prodi impian',
      badgeKategori: 'Siap UTBK',
      token: 'SIAP-2',
    },

    // FEBRUARI 2027: Berjuang UTBK
    {
      tglIso: '2027-02-10',
      judul: 'Berjuang UTBK 1 — Seri Februari 2027',
      subjudul: 'Simulasi akbar penentuan passing grade dan pemetaan skor per subtes',
      badgeKategori: 'Berjuang UTBK',
      token: 'BERJUANG-1',
    },
    {
      tglIso: '2027-02-27',
      judul: 'Berjuang UTBK 2 — Seri Februari 2027',
      subjudul: 'Uji kesiapan penuh 7 subtes dengan standar pembobotan IRT resmi SNPMB',
      badgeKategori: 'Berjuang UTBK',
      token: 'BERJUANG-2',
    },

    // MARET 2027: Puncak UTBK (Gladi Bersih)
    {
      tglIso: '2027-03-10',
      judul: 'Puncak UTBK 1 — Seri Maret 2027',
      subjudul: 'Gladi bersih pra-UTBK real CBT dan simulasi kondisi ujian sesungguhnya',
      badgeKategori: 'Puncak UTBK',
      token: 'PUNCAK-1',
    },
    {
      tglIso: '2027-03-27',
      judul: 'Puncak UTBK 2 — Seri Maret 2027',
      subjudul: 'Final battle & evaluasi menyeluruh sebelum pelaksanaan resmi UTBK-SNBT',
      badgeKategori: 'Puncak UTBK',
      token: 'PUNCAK-2',
    },
  ];

  return masterJadwalPerBulan.map((item) => {
    const id = `event_utbk_${item.tglIso.replace(/-/g, '_')}`;
    return {
      id,
      judul: item.judul,
      subjudul: item.subjudul,
      kategori: 'SMA',
      jenjang: 'SMA',
      badgeKategori: item.badgeKategori,
      tanggalIso: item.tglIso,
      hariFormatted: formatTanggalInd(item.tglIso),
      jamMulai: '08:00',
      jamSelesai: '23:59 WIB',
      durasiMenit: 195,
      totalSoal: 160,
      sistemSkor: 'Item Response Theory (IRT Skala 1000)',
      token: item.token,
      tokenAktif: true,
      maksimalPelanggaran: 3,
      wajibKamera: false, // Bebas hambatan uji coba
      formatUjian: 'UTBK_2026',
      daftarSubtes: [
        { nama: 'Penalaran Umum (PU)', jumlahSoal: 30, durasiMenit: 30 },
        { nama: 'Pengetahuan & Pemahaman Umum (PPU)', jumlahSoal: 20, durasiMenit: 15 },
        { nama: 'Pemahaman Bacaan & Menulis (PBM)', jumlahSoal: 20, durasiMenit: 25 },
        { nama: 'Pengetahuan Kuantitatif (PK)', jumlahSoal: 20, durasiMenit: 20 },
        { nama: 'Literasi Bahasa Indonesia (LBIN)', jumlahSoal: 30, durasiMenit: 42.5 },
        { nama: 'Literasi Bahasa Inggris (LBING)', jumlahSoal: 20, durasiMenit: 20 },
        { nama: 'Penalaran Matematika (PM)', jumlahSoal: 20, durasiMenit: 42.5 },
      ],
      tentorPendamping: 'Tim Akademik Bimbel Gemilang & Tentor Master UTBK',
      liveReviewJadwal: `${formatTanggalInd(item.tglIso)} • 19:30 - 21:00 WIB via Google Meet`,
    };
  });
}

export const DAFTAR_EVENT_TRYOUT_SMA = susunEventRutinSma();

// ------------------------------------------------------------------------------
// GENERATOR JADWAL EVENT RESMI TKA SMP 2026 (STANDAR ASESMEN DAERAH)
// Terhubung ke Bank Soal Resmi TKA DIY 2026 (Literasi Numerasi & Bahasa Indonesia)
// ------------------------------------------------------------------------------
function susunEventRutinSmp() {
  const masterJadwalPerBulan = [
    // NOVEMBER 2026: TKA SMP
    {
      tglIso: '2026-11-21',
      judul: 'Simulasi Akbar TKA SMP 2026 — Seri Gladi 21 November',
      subjudul: 'Simulasi resmi Tes Kemampuan Akademik SMP & Asesmen Standar Daerah (Paket 1: TKA DIY 2026)',
      badgeKategori: 'TKA SMP',
      token: 'TKASMP-1',
      soalMtk: SOAL_TKA_2026_SMP_MTK_PAKET_B || SESI_RESMI_TKA_2026?.matematika?.soal || [],
      soalIndo: SOAL_TKA_2026_SMP_BINDO_PAKET_A || SESI_RESMI_TKA_2026?.literasi_indo?.soal || [],
    },
    {
      tglIso: '2026-11-28',
      judul: 'Simulasi Akbar TKA SMP 2026 — Seri Pemantapan Akhir',
      subjudul: 'Uji kesiapan pemetaan kemampuan akademik menuju SMA Unggulan (Paket 2: TKA DIY Paket A/B)',
      badgeKategori: 'TKA SMP',
      token: 'TKASMP-2',
      soalMtk: SOAL_TKA_2026_SMP_MTK_PAKET_A || [],
      soalIndo: SOAL_TKA_2026_SMP_BINDO_PAKET_B || [],
    },
    // DESEMBER 2026: TKA SMP
    {
      tglIso: '2026-12-12',
      judul: 'Tryout Akbar TKA SMP — Seri Desember 2026',
      subjudul: 'Evaluasi semester ganjil standar kelulusan & seleksi SMA unggulan (Paket 3: TPM 1 Kota Yogyakarta Paket A)',
      badgeKategori: 'TKA SMP',
      token: 'TKASMP-3',
      soalMtk: SOAL_JOGJA_TPM1_MTK_A || [],
      soalIndo: SOAL_JOGJA_TPM1_BINDO_A || [],
    },
    {
      tglIso: '2026-12-23',
      judul: 'Tryout Akbar TKA SMP — Seri Liburan Produktif',
      subjudul: 'Simulasi akbar lintas sekolah mengukur skor persentil nasional (Paket 4: TPM 1 Kota Yogyakarta Paket B)',
      badgeKategori: 'TKA SMP',
      token: 'TKASMP-4',
      soalMtk: SOAL_JOGJA_TPM1_MTK_B || [],
      soalIndo: SOAL_JOGJA_TPM1_BINDO_B || [],
    },
    // JANUARI 2027: TKA SMP
    {
      tglIso: '2027-01-16',
      judul: 'Simulasi Intensif TKA SMP 2027 — Seri Januari',
      subjudul: 'Pemantapan materi esensial Kelas 7-9 & bedah tipe soal HOTS (Paket 5: PPTKA Sleman 2026/2027)',
      badgeKategori: 'TKA SMP',
      token: 'TKASMP-5',
      soalMtk: (SOAL_SLEMAN_WU_MTK || []).slice(0, 30),
      soalIndo: (SOAL_SLEMAN_WU_BINDO || []).slice(0, 30),
    },
    // FEBRUARI 2027: TKA SMP
    {
      tglIso: '2027-02-13',
      judul: 'Simulasi Akbar TKA SMP 2027 — Seri Februari',
      subjudul: 'Gladi akbar pemantapan Numerasi & Literasi Membaca menjelang ujian sekolah (Paket 6: TO Dikpora Bantul)',
      badgeKategori: 'TKA SMP',
      token: 'TKASMP-6',
      soalMtk: (SOAL_BANTUL_TO1_MTK_A || []).slice(0, 30),
      soalIndo: (SOAL_BANTUL_TO1_BINDO_A || []).slice(0, 30),
    },
  ];

  return masterJadwalPerBulan.map((item) => {
    const id = `event_tka_smp_${item.tglIso.replace(/-/g, '_')}`;
    const mtkList = (item.soalMtk || []).map((q, idx) => ({ ...q, id: q.id || `${id}_mtk_${idx + 1}` }));
    const indoList = (item.soalIndo || []).map((q, idx) => ({ ...q, id: q.id || `${id}_indo_${idx + 1}` }));
    const subtesSmp = [
      {
        id: 'subtes_tka_mtk',
        nama: 'Matematika & Literasi Numerasi',
        durasiMenit: 75,
        jumlahSoal: mtkList.length,
        soal: mtkList,
      },
      {
        id: 'subtes_tka_indo',
        nama: 'Bahasa Indonesia & Literasi Membaca',
        durasiMenit: 75,
        jumlahSoal: indoList.length,
        soal: indoList,
      },
    ];
    const gabungan = subtesSmp.flatMap((s) => s.soal);

    return {
      id,
      judul: item.judul,
      subjudul: item.subjudul,
      kategori: 'TKA',
      jenjang: 'SMP',
      formatUjian: 'TKA_SMP_2026',
      badgeKategori: item.badgeKategori,
      tanggalIso: item.tglIso,
      hariFormatted: formatTanggalInd(item.tglIso),
      jamMulai: '08:00',
      jamSelesai: '23:59 WIB',
      durasiMenit: 150,
      totalSoal: gabungan.length,
      sistemSkor: 'Standar Asesmen Akademik Daerah (Skala 100)',
      token: item.token,
      tokenAktif: true,
      maksimalPelanggaran: 3,
      wajibKamera: false,
      subtes: subtesSmp,
      daftarSoal: gabungan,
      daftarSubtes: [
        { nama: 'Matematika & Literasi Numerasi', jumlahSoal: mtkList.length, durasiMenit: 75 },
        { nama: 'Bahasa Indonesia & Literasi Membaca', jumlahSoal: indoList.length, durasiMenit: 75 },
      ],
      tentorPendamping: 'Tim Akademik Bimbel Gemilang & Tentor Master TKA SMP',
      liveReviewJadwal: `${formatTanggalInd(item.tglIso)} • 19:30 - 20:30 WIB via Google Meet`,
    };
  });
}

export const DAFTAR_EVENT_TRYOUT_SMP = susunEventRutinSmp();

// ------------------------------------------------------------------------------
// GENERATOR JADWAL EVENT RESMI TKA SD 2026
// Terhubung ke Bank Soal Resmi TKA SD 2026 (Literasi & Numerasi)
// ------------------------------------------------------------------------------
function susunEventRutinSd() {
  const masterJadwalPerBulan = [
    {
      tglIso: '2026-11-21', // HARI INI
      judul: 'Simulasi Akbar TKA SD 2026 — Seri Gladi 21 November',
      subjudul: 'Simulasi resmi Tes Kemampuan Akademik SD menuju SMP Favorit (Literasi & Numerasi)',
      badgeKategori: 'TKA SD',
      token: 'TKASD-1',
      offsetMtk: 0,
      offsetBind: 0,
    },
    {
      tglIso: '2026-11-28',
      judul: 'Simulasi Akbar TKA SD 2026 — Seri Pemantapan',
      subjudul: 'Latihan penguasaan konsep pecahan, bilangan cacah, dan pemahaman bacaan',
      badgeKategori: 'TKA SD',
      token: 'TKASD-2',
      offsetMtk: 30,
      offsetBind: 30,
    },
    {
      tglIso: '2026-12-12',
      judul: 'Tryout Akbar TKA SD — Seri Desember 2026',
      subjudul: 'Simulasi evaluasi akhir semester menuju SMP Unggulan impian (60 Soal Resmi)',
      badgeKategori: 'TKA SD',
      token: 'TKASD-3',
      offsetMtk: 60,
      offsetBind: 60,
    },
    {
      tglIso: '2027-01-16',
      judul: 'Tryout Bulanan TKA SD — Seri Januari 2027',
      subjudul: 'Pemantapan numerasi geometri/data dan literasi inferensial kelas 6 SD',
      badgeKategori: 'TKA SD',
      token: 'TKASD-4',
      offsetMtk: 110,
      offsetBind: 135,
    },
    {
      tglIso: '2027-02-13',
      judul: 'Tryout Bulanan TKA SD — Seri Februari 2027',
      subjudul: 'Gladi bersih akbar TKA SD: 30 Soal Numerasi + 30 Soal Literasi Bahasa Indonesia',
      badgeKategori: 'TKA SD',
      token: 'TKASD-5',
      offsetMtk: 274,
      offsetBind: 361,
    },
    {
      tglIso: '2027-03-13',
      judul: 'Tryout Akbar Nasional TKA SD — Seri Maret 2027',
      subjudul: 'Simulasi final standar provinsi TPM, Pusmendik & DIY (30 Numerasi + 30 Literasi)',
      badgeKategori: 'TKA SD',
      token: 'TKASD-6',
      offsetMtk: 304,
      offsetBind: 391,
    },
  ];

  const mtkPool = Array.isArray(SOAL_TKA_2026_SD_MTK) ? SOAL_TKA_2026_SD_MTK : [];
  const bindoPool = Array.isArray(SOAL_TKA_2026_SD_BINDO) ? SOAL_TKA_2026_SD_BINDO : [];

  const ambilRotasi = (arr, start, jumlah) => {
    if (arr.length === 0) return [];
    const out = [];
    for (let i = 0; i < Math.min(jumlah, arr.length); i++) {
      out.push(arr[(start + i) % arr.length]);
    }
    return out;
  };

  return masterJadwalPerBulan.map((item) => {
    const id = `event_tka_sd_${item.tglIso.replace(/-/g, '_')}`;
    const soalMtk = ambilRotasi(mtkPool, item.offsetMtk || 0, 30);
    const soalBind = ambilRotasi(bindoPool, item.offsetBind || 0, 30);
    const gabungan = [...soalMtk, ...soalBind];

    const subtesSd = [
      {
        id: 'subtes_tka_sd_numerasi',
        nama: 'Matematika & Numerasi SD',
        durasiMenit: 75,
        jumlahSoal: soalMtk.length,
        soal: soalMtk,
      },
      {
        id: 'subtes_tka_sd_literasi',
        nama: 'Bahasa Indonesia & Literasi SD',
        durasiMenit: 75,
        jumlahSoal: soalBind.length,
        soal: soalBind,
      },
    ];

    return {
      id,
      judul: item.judul,
      subjudul: item.subjudul,
      kategori: 'TKA',
      jenjang: 'SD',
      formatUjian: 'TKA_SD_2026',
      badgeKategori: item.badgeKategori,
      tanggalIso: item.tglIso,
      hariFormatted: formatTanggalInd(item.tglIso),
      jamMulai: '08:00',
      jamSelesai: '23:59 WIB',
      durasiMenit: 150,
      totalSoal: gabungan.length,
      sistemSkor: 'Standar Nilai Akademik SD (Skala 100)',
      token: item.token,
      tokenAktif: true,
      maksimalPelanggaran: 3,
      wajibKamera: false,
      subtes: subtesSd,
      daftarSoal: gabungan,
      daftarSubtes: [
        { nama: 'Matematika & Numerasi SD', jumlahSoal: soalMtk.length, durasiMenit: 75 },
        { nama: 'Bahasa Indonesia & Literasi SD', jumlahSoal: soalBind.length, durasiMenit: 75 },
      ],
      tentorPendamping: 'Tim Akademik Bimbel Gemilang & Tentor Pengajar SD',
      liveReviewJadwal: `${formatTanggalInd(item.tglIso)} • 16:00 - 17:00 WIB via Google Meet`,
    };
  });
}

export const DAFTAR_EVENT_TRYOUT_SD = susunEventRutinSd();

export const KUNCI_OVERRIDE_EVENT_TRYOUT = 'gemilang_event_tryout_overrides';

/**
 * Mengambil map override event tryout yang telah diatur oleh admin (token kustom, status aktif, paket soal terhubung)
 */
export function ambilOverrideEventMap() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(KUNCI_OVERRIDE_EVENT_TRYOUT);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Menggabungkan override dari Firestore ke cache localStorage lokal
 */
export function setOverrideEventMapCache(remoteMap = {}) {
  if (!remoteMap || typeof remoteMap !== 'object') return ambilOverrideEventMap();
  const merged = { ...ambilOverrideEventMap(), ...remoteMap };
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(KUNCI_OVERRIDE_EVENT_TRYOUT, JSON.stringify(merged));
    } catch { /* ignore */ }
  }
  return merged;
}

/**
 * Menyimpan konfigurasi override event dari admin (localStorage + return object baru untuk disinkronkan ke Firestore)
 */
export function simpanOverrideEvent(eventId, partialData) {
  if (!eventId) return null;
  try {
    const current = ambilOverrideEventMap();
    const updatedEntry = { ...(current[eventId] || {}), ...partialData, updatedAt: new Date().toISOString() };
    // Hapus key yang secara eksplisit di-set undefined/null saat reset jadwal
    Object.keys(updatedEntry).forEach((k) => {
      if (updatedEntry[k] === undefined) delete updatedEntry[k];
    });
    current[eventId] = updatedEntry;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(KUNCI_OVERRIDE_EVENT_TRYOUT, JSON.stringify(current));

      // Sinkronkan juga ke gemilang_tobk_events_backup
      const rawBackup = localStorage.getItem('gemilang_tobk_events_backup');
      let eventsList = rawBackup ? JSON.parse(rawBackup) : [];
      const idx = eventsList.findIndex((e) => e.id === eventId);
      if (idx >= 0) {
        eventsList[idx] = { ...eventsList[idx], ...updatedEntry };
        localStorage.setItem('gemilang_tobk_events_backup', JSON.stringify(eventsList));
      }
    }
    return updatedEntry;
  } catch (err) {
    console.warn('Gagal simpan override event:', err);
    return null;
  }
}

/**
 * Terapkan data override admin pada suatu objek event (termasuk jadwal yang digeser/diubah)
 */
export function terapkanOverrideEvent(event, overrideMapOpt = null) {
  if (!event || !event.id) return event;
  const overrides = overrideMapOpt || ambilOverrideEventMap();
  const ov = overrides[event.id];
  if (!ov) return event;
  const merged = { ...event, ...ov };
  if (ov.tanggalIso) {
    merged.hariFormatted = formatTanggalInd(ov.tanggalIso);
    if (event.liveReviewJadwal) {
      merged.liveReviewJadwal = `${merged.hariFormatted} • 19:30 - 21:00 WIB via Google Meet`;
    }
  }
  // Terapkan penyesuaian durasi per-subtes oleh Admin (SMP, SD, maupun SMA)
  if (Array.isArray(ov.durasiSubtes) && ov.durasiSubtes.length > 0) {
    const durArr = ov.durasiSubtes.map((d) => Number(d)).filter((n) => Number.isFinite(n) && n > 0);
    if (Array.isArray(merged.subtes) && merged.subtes.length > 0) {
      merged.subtes = merged.subtes.map((sub, idx) => ({
        ...sub,
        durasiMenit: Number(ov.durasiSubtes[idx]) > 0 ? Number(ov.durasiSubtes[idx]) : sub.durasiMenit,
      }));
    }
    if (Array.isArray(merged.daftarSubtes) && merged.daftarSubtes.length > 0) {
      merged.daftarSubtes = merged.daftarSubtes.map((sub, idx) => ({
        ...sub,
        durasiMenit: Number(ov.durasiSubtes[idx]) > 0 ? Number(ov.durasiSubtes[idx]) : sub.durasiMenit,
      }));
    }
    if (durArr.length > 0) {
      const total = Math.round(durArr.reduce((a, b) => a + b, 0) * 10) / 10;
      merged.durasiMenit = total;
    }
  }
  return merged;
}

/**
 * Mengambil seluruh event yang dijadwalkan pada tanggal tertentu (YYYY-MM-DD) sesuai jenjang siswa
 */
export function getEventByTanggal(tanggalIso, jenjang = 'SMA', overrideMapOpt = null) {
  if (!tanggalIso) return [];
  const j = String(jenjang || 'SMA').toUpperCase();
  let masterList = DAFTAR_EVENT_TRYOUT_SMA;
  if (j === 'SMP' || j.includes('SMP')) {
    masterList = DAFTAR_EVENT_TRYOUT_SMP;
  } else if (j === 'SD' || j.includes('SD')) {
    masterList = DAFTAR_EVENT_TRYOUT_SD;
  }
  return masterList
    .map((ev) => terapkanOverrideEvent(ev, overrideMapOpt))
    .filter((ev) => ev.tanggalIso === tanggalIso);
}

/**
 * Mengambil seluruh event dalam satu bulan (tahun YYYY, bulan 0-11) sesuai jenjang siswa
 */
export function getEventByBulan(tahun, bulanIndex, jenjang = 'SMA', overrideMapOpt = null) {
  const prefix = `${tahun}-${String(bulanIndex + 1).padStart(2, '0')}`;
  const j = String(jenjang || 'SMA').toUpperCase();
  let masterList = DAFTAR_EVENT_TRYOUT_SMA;
  if (j === 'SMP' || j.includes('SMP')) {
    masterList = DAFTAR_EVENT_TRYOUT_SMP;
  } else if (j === 'SD' || j.includes('SD')) {
    masterList = DAFTAR_EVENT_TRYOUT_SD;
  }
  return masterList
    .map((ev) => terapkanOverrideEvent(ev, overrideMapOpt))
    .filter((ev) => ev.tanggalIso.startsWith(prefix));
}

/**
 * Memeriksa status ketersediaan event terhadap waktu sekarang
 */
export function getStatusEventTerhadapWaktu(event, waktuKiniMs = Date.now()) {
  if (!event || !event.tanggalIso) return 'belum_terbuka';

  const dNow = new Date(waktuKiniMs);
  const hariIniIso = `${dNow.getFullYear()}-${String(dNow.getMonth() + 1).padStart(2, '0')}-${String(dNow.getDate()).padStart(2, '0')}`;
  if (event.tanggalIso === hariIniIso) {
    return 'sedang_berlangsung';
  } else if (event.tanggalIso > hariIniIso) {
    return 'terjadwal_mendatang';
  } else {
    return 'arsip_selesai';
  }
}

// Fallback memori in-memory jika di luar browser (Node test runner)
const memoriTobkFallback = new Map();

/**
 * Menghubungkan akun siswa yang sedang login ke sesi portal CBT profesional (/tobk)
 * Siswa tidak perlu lagi mengisi formulir pendaftaran umum dari awal.
 */
export function hubungkanSiswaKeTobkSession({ event, profil = {}, targetKampus = null }) {
  if (!event) return null;

  try {
    const studentId = (typeof localStorage !== 'undefined' ? localStorage.getItem('studentId') || localStorage.getItem('studentNim') : '') || profil.studentId || profil.id || 'STD-GEMILANG';
    const nama = profil.nama || profil.name || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentName') : '') || 'Sahabat Gemilang';
    const kelas = profil.kelas || profil.kelasSekolah || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentKelas') : '') || (event.jenjang === 'SMP' ? '9 SMP' : event.jenjang === 'SD' ? '6 SD' : '12 SMA');
    const asalSekolah = profil.asalSekolah || 'Bimbel Gemilang';
    const noHp = profil.telepon || profil.noHp || profil.wa || '081234567890';

    const targetPtn = targetKampus?.namaPtn || (event.jenjang === 'SMP' ? 'SMA Unggulan Impian' : event.jenjang === 'SD' ? 'SMP Favorit Impian' : 'Universitas Impian');
    const targetJurusan = targetKampus?.namaProdi || (event.jenjang === 'SMP' ? 'Jalur Prestasi / Reguler' : event.jenjang === 'SD' ? 'Jalur Zonasi / Prestasi' : 'Jurusan Pilihan');

    const pesertaId = `tobk_${studentId}_${event.id}`;
    const sesiPeserta = {
      pesertaId,
      studentId,
      nama,
      whatsapp: noHp,
      asalSekolah,
      kota: 'Indonesia',
      targetPtn,
      targetJurusan,
      eventId: event.id,
      eventJudul: event.judul,
      kategori: event.kategori || (event.jenjang === 'SMP' ? 'TKA' : 'UTBK'),
      tokenResmi: event.token,
      waktuDaftar: new Date().toISOString(),
      isSiswaGemilang: true,
    };

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('gemilang_tobk_peserta_session', JSON.stringify(sesiPeserta));
      localStorage.setItem('tobk_peserta_sesi', JSON.stringify(sesiPeserta));

      const backupKey = 'gemilang_tobk_events_backup';
      const rawBackup = localStorage.getItem(backupKey);
      let eventsList = rawBackup ? JSON.parse(rawBackup) : [];
      const idx = eventsList.findIndex((e) => e.id === event.id);

      const soalDefault = event.daftarSoal && event.daftarSoal.length > 0
        ? event.daftarSoal
        : (Array.isArray(SOAL_PRESET_UTBK) ? SOAL_PRESET_UTBK : []);

      const eventFull = {
        ...event,
        tokenAktif: true,
        wajibKamera: false,
        daftarSoal: soalDefault,
      };

      if (idx >= 0) {
        eventsList[idx] = { ...eventsList[idx], ...eventFull };
      } else {
        eventsList.unshift(eventFull);
      }
      localStorage.setItem(backupKey, JSON.stringify(eventsList));
    } else {
      memoriTobkFallback.set('gemilang_tobk_peserta_session', JSON.stringify(sesiPeserta));
      memoriTobkFallback.set(event.id, event);
    }

    return sesiPeserta;
  } catch (err) {
    console.error('Gagal menghubungkan siswa ke sesi TOBK:', err);
    return null;
  }
}
