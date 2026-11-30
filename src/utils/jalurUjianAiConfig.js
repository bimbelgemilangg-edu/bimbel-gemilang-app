// src/utils/jalurUjianAiConfig.js
// ============================================================
// KONFIGURASI JALUR UJIAN AI (STAGE MAP EKSPEDISI KOSMIK GEMILANG)
//
// 1. Menu ini HANYA TAMPIL untuk siswa jenjang akhir:
//    - Kelas 6 SD (TKA SD / Asesmen Daerah)
//    - Kelas 9 SMP (TKA SMP / Standarisasi Kelulusan)
//    - Kelas 12 SMA / SMK / Alumni (UTBK-SNBT & TKA SMA)
//    Kelas selain itu (1-5 SD, 7-8 SMP, 10-11 SMA) TIDAK MELIHAT MENU INI.
//
// 2. MEKANISME PROGRESI TANPA DEADLINE:
//    - Tidak ada deadline yang membuat kuis hangus!
//    - Unit 1 (Start) selalu terbuka.
//    - Unit N+1 otomatis terbuka jika Unit N telah diselesaikan (status: 'selesai').
//    - Analisis kemampuan AI langsung terbuka per unit.
//
// 3. UJIAN RESMI & PENGAWASAN ONLINE:
//    - Timer resmi per unit.
//    - Anti-cheat online terintegrasi.
//    - Bank soal selalu terjaga, tidak boleh ada unit terbuka dengan soal kosong.
// ============================================================

import { layakUntukTryOut } from './layakTryOut.js';
import {
  SOAL_TKA_2026_SMP_MTK_PAKET_B,
  SOAL_TKA_2026_SMP_MTK_PAKET_A,
  SOAL_TKA_2026_SMP_BINDO_PAKET_A,
  SOAL_TKA_2026_SMP_BINDO_PAKET_B,
} from '../data/tka2026DiyData.js';
import { SOAL_PRESET_UTBK } from '../data/utbk2026KatkielData.js';
import { SOAL_TKA_2026_SD_MTK, SOAL_TKA_2026_SD_BINDO } from '../data/tka2026SdData.js';

/**
 * Deteksi apakah siswa berada di jenjang akhir yang wajib ujian seleksi:
 * 1. Kelas 9 SMP -> TKA SMP KELAS 9
 * 2. Kelas 12 SMA / Alumni / Gap Year -> UTBK SMA KELAS 12
 * 3. TKA SD & TKA SMA -> BELUM DI BUAT (return null)
 * 4. Kelas lain (SD 1-6, SMP 7-8, SMA 10-11) -> return null (TIDAK BISA MENAMPILKAN MENU TERKAIT UTBK / TKA)
 *
 * @param {object|string} siswaAtauKelas objek profil siswa atau string kelas
 * @returns {null|{jenjang:string, kelas:string, kodeTarget:string, namaUjian:string, labelBadge:string, subJudul:string, deskripsi:string}}
 */
export function deteksiJenjangUjianAkhir(siswaAtauKelas) {
  let kSekolah = '';
  let kKelas = '';
  let jenjangStr = '';
  let programStr = '';
  if (typeof siswaAtauKelas === 'object' && siswaAtauKelas !== null) {
    kSekolah = String(siswaAtauKelas.kelasSekolah || '');
    kKelas = String(siswaAtauKelas.kelas || siswaAtauKelas.studentKelas || siswaAtauKelas.grade || '');
    jenjangStr = String(siswaAtauKelas.jenjang || '');
    programStr = String(siswaAtauKelas.program || siswaAtauKelas.kategori || '');
  } else {
    kKelas = String(siswaAtauKelas || '');
  }
  const raw = `${kSekolah} ${kKelas} ${jenjangStr} ${programStr}`.trim().toLowerCase();

  // 1. Cek Alumni / UTBK / Gap Year / Kedinasan (Langsung ke UTBK SMA Kelas 12)
  const isAlumniUtbk = /\b(alumni|gap\s*year|gapyear|utbk|snbt)\b/i.test(raw);
  if (isAlumniUtbk) {
    return {
      jenjang: 'SMA',
      kelas: '12',
      kodeTarget: '12-SMA',
      namaUjian: 'UTBK-SNBT SMA Kelas 12',
      labelBadge: 'UTBK SNBT',
      subJudul: 'Ekspedisi Kosmik SNBT & UTBK SMA Kelas 12',
      deskripsi: 'Simulasi bertingkat tanpa deadline persiapan lolos PTN & kedinasan impian.',
    };
  }

  // 2. Deteksi Jenjang dengan Word Boundary ketat (Mencegah 'SMPN 6' masuk ke SD)
  const hasSmp = /\b(smp|smpn|mts|mtsn)\b/i.test(raw);
  const hasSma = /\b(sma|sman|smk|smkn|ma|man)\b/i.test(raw);
  const hasSd = /\b(sd|sdn|mi|min)\b/i.test(raw);

  // 3. Deteksi Kelas 6 SD Spesifik
  const is6 = /(kelas\s*6|\b6\s*(sd|mi)|\b(sd|mi)\s*6\b|\b6\b|\bvi\b)/i.test(raw);

  // 4. Deteksi Kelas 9 SMP Spesifik
  const is9 = /(kelas\s*9|\b9\s*(smp|mts)|\b(smp|mts)\s*9\b|\b9\b|\bix\b)/i.test(raw);

  // 5. Deteksi Kelas 12 SMA Spesifik
  const is12 = /(kelas\s*12|\b12\s*(sma|smk|ma)|\b(sma|smk|ma)\s*12\b|\b12\b|\bxii\b)/i.test(raw);

  // === PENCOCOKAN KETAT ===

  // KELAS 9 SMP -> TKA SMP KELAS 9
  if (hasSmp && !hasSma && !hasSd) {
    if (is9) {
      return {
        jenjang: 'SMP',
        kelas: '9',
        kodeTarget: '9-SMP',
        namaUjian: 'TKA SMP Kelas 9',
        labelBadge: 'TKA SMP',
        subJudul: 'Ekspedisi Orbit TKA SMP Kelas 9',
        deskripsi: 'Simulasi bertahap penguasaan TKA Matematika & Bahasa Indonesia menuju SMA favorit.',
      };
    }
    // SMP Kelas 7 atau 8 -> Belum jenjang akhir, return null
    return null;
  }

  // KELAS 12 SMA -> UTBK SMA KELAS 12
  if (hasSma && !hasSmp && !hasSd) {
    if (is12) {
      return {
        jenjang: 'SMA',
        kelas: '12',
        kodeTarget: '12-SMA',
        namaUjian: 'UTBK-SNBT SMA Kelas 12',
        labelBadge: 'UTBK SNBT',
        subJudul: 'Ekspedisi Kosmik SNBT & UTBK SMA Kelas 12',
        deskripsi: 'Simulasi bertingkat tanpa deadline persiapan lolos PTN & kedinasan impian.',
      };
    }
    // SMA Kelas 10 atau 11 -> Belum jenjang akhir UTBK, return null
    return null;
  }

  // SD (HANYA KELAS 6 SD -> TKA SD; Kelas 1-5 SD return null)
  if (hasSd && !hasSmp && !hasSma) {
    if (is6) {
      return {
        jenjang: 'SD',
        kelas: '6',
        kodeTarget: '6-SD',
        namaUjian: 'TKA SD Kelas 6',
        labelBadge: 'TKA SD',
        subJudul: 'Ekspedisi Juara TKA SD Kelas 6',
        deskripsi: 'Simulasi bertahap penguasaan Numerasi Matematika & Literasi Bahasa Indonesia menuju SMP favorit.',
      };
    }
    return null;
  }

  // Fallback toleran jika siswa hanya menginput angka murni tanpa nama sekolah/jenjang:
  if (is6 && !is9 && !is12 && !hasSmp && !hasSma) {
    return {
      jenjang: 'SD',
      kelas: '6',
      kodeTarget: '6-SD',
      namaUjian: 'TKA SD Kelas 6',
      labelBadge: 'TKA SD',
      subJudul: 'Ekspedisi Juara TKA SD Kelas 6',
      deskripsi: 'Simulasi bertahap penguasaan Numerasi Matematika & Literasi Bahasa Indonesia menuju SMP favorit.',
    };
  }

  if (is9 && !is12 && !hasSd) {
    return {
      jenjang: 'SMP',
      kelas: '9',
      kodeTarget: '9-SMP',
      namaUjian: 'TKA SMP Kelas 9',
      labelBadge: 'TKA SMP',
      subJudul: 'Ekspedisi Orbit TKA SMP Kelas 9',
      deskripsi: 'Simulasi bertahap penguasaan TKA Matematika & Bahasa Indonesia menuju SMA favorit.',
    };
  }

  if (is12 && !is9 && !hasSmp && !hasSd) {
    return {
      jenjang: 'SMA',
      kelas: '12',
      kodeTarget: '12-SMA',
      namaUjian: 'UTBK-SNBT SMA Kelas 12',
      labelBadge: 'UTBK SNBT',
      subJudul: 'Ekspedisi Kosmik SNBT & UTBK SMA Kelas 12',
      deskripsi: 'Simulasi bertingkat tanpa deadline persiapan lolos PTN & kedinasan impian.',
    };
  }

  // Selain itu (SD, SMP 7-8, SMA 10-11, English, Umum): return null
  return null;
}

/**
 * Memeriksa apakah sebuah paket merupakan paket try out otomatis yang diterbitkan AI/sistem.
 * Paket otomatis AI dialihkan ke menu "Jalur Ujian AI" (peta langkah kemampuan tanpa deadline).
 * Paket manual (ujian besar dari admin/guru) tetap di menu "Try Out Terjadwal" (dengan tanggal).
 */
export function isPaketOtomatisAi(paket) {
  if (!paket) return false;
  // 🔒 Jika paket berlabel ujian terjadwal, tryout akbar, atau naskah besar (>20 soal atau >35 menit),
  // maka paket tersebut BUKAN modul micro-learning roadmap, melainkan Try Out Terjadwal / Akbar.
  const nSoal = paket.daftarSoal?.length || paket.totalSoal || 0;
  const durasi = Number(paket.durasiMenit) || 0;
  if (nSoal > 20 || durasi > 35) return false;
  if (paket.isAkbar === true || paket.terjadwal === true || paket.eventAkbar === true) return false;

  if (paket.jalurUjianAi === true) return true;
  if (paket.microLearning === true) return true;
  if (paket.sumber === 'mesin-otomatis') return true;
  if (paket.otomatis === true) return true;
  if (Boolean(paket.templateId)) return true;
  return false;
}

/**
 * Memeriksa apakah sebuah paket merupakan paket manual terjadwal.
 */
export function isPaketManual(paket) {
  return !isPaketOtomatisAi(paket);
}

/**
 * Daftar Unit Misi bertingkat berdasarkan jenjang siswa.
 * Format jalur: dari bawah (Start / Unit 1) ke atas (Unit 4 / Review).
 */
export function getDaftarUnitJalurUjian(jenjang = 'SMP') {
  const j = String(jenjang).toUpperCase();

  // ------------------------------------------------------------
  // 🎒 1. JALUR UJIAN TKA SD (KELAS 6 / FASE C) — SUBTES MURNI 12-14 SOAL (20 MNT)
  // Dipisah tegas: Matematika dan Bahasa Indonesia TIDAK DICAMPUR kecuali Pos 8
  // ------------------------------------------------------------
  if (j === 'SD') {
    return [
      {
        id: 'jalur-ai-sd-u1',
        unitNomor: 1,
        judul: 'Pos 1: Try Out TKA Matematika — Paket 1',
        subjudul: '15 Soal Subtes Matematika SD Standar TKA (Numerasi, Pecahan, Geometri & Data)',
        tipe: 'start',
        mapel: 'TKA Matematika SD',
        subtesKode: 'MTK',
        kategoriSubtes: 'Matematika',
        polaFokus: 'Subtes Murni TKA Matematika SD — Paket 1',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 60,
        xpReward: 120,
        icon: 'Rocket',
        posisiAlign: 'center',
        deskripsi: 'Latihan real TKA Matematika SD (15 soal murni Matematika, 25 menit) sesuai kisi-kisi resmi.',
      },
      {
        id: 'jalur-ai-sd-u2',
        unitNomor: 2,
        judul: 'Pos 2: Try Out TKA Bahasa Indonesia — Paket 1',
        subjudul: '15 Soal Subtes Bahasa Indonesia SD Standar TKA (Literasi, Wacana & Sastra)',
        tipe: 'unit',
        mapel: 'TKA Bahasa Indonesia SD',
        subtesKode: 'BINDO',
        kategoriSubtes: 'Bahasa Indonesia',
        polaFokus: 'Subtes Murni TKA Bahasa Indonesia SD — Paket 1',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 65,
        xpReward: 130,
        icon: 'BookOpen',
        posisiAlign: 'left',
        deskripsi: 'Latihan real TKA Bahasa Indonesia SD (15 soal murni Literasi, 25 menit) sesuai kisi-kisi resmi.',
      },
      {
        id: 'jalur-ai-sd-u3',
        unitNomor: 3,
        judul: 'Pos 3: Try Out TKA Matematika — Paket 2',
        subjudul: '15 Soal Subtes Matematika SD Standar TKA (Operasi Hitung, Pengukuran & Bangun)',
        tipe: 'unit',
        mapel: 'TKA Matematika SD',
        subtesKode: 'MTK',
        kategoriSubtes: 'Matematika',
        polaFokus: 'Subtes Murni TKA Matematika SD — Paket 2',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 65,
        xpReward: 150,
        icon: 'Sparkles',
        posisiAlign: 'right',
        deskripsi: 'Latihan real TKA Matematika SD (15 soal murni Matematika, 25 menit) untuk mengasah ketelitian hitung.',
      },
      {
        id: 'jalur-ai-sd-u4',
        unitNomor: 4,
        judul: 'Pos 4: Try Out TKA Bahasa Indonesia — Paket 2',
        subjudul: '15 Soal Subtes Bahasa Indonesia SD Standar TKA (Ide Pokok, Simpulan & EYD)',
        tipe: 'unit',
        mapel: 'TKA Bahasa Indonesia SD',
        subtesKode: 'BINDO',
        kategoriSubtes: 'Bahasa Indonesia',
        polaFokus: 'Subtes Murni TKA Bahasa Indonesia SD — Paket 2',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 70,
        xpReward: 160,
        icon: 'Award',
        posisiAlign: 'left',
        deskripsi: 'Latihan real TKA Bahasa Indonesia SD (15 soal murni Literasi, 25 menit) dengan wacana bervariasi.',
      },
      {
        id: 'jalur-ai-sd-u5',
        unitNomor: 5,
        judul: 'Pos 5: Try Out TKA Matematika — Paket 3',
        subjudul: '15 Soal Subtes Matematika SD Standar TKA (Penalaran Numerik & Masalah Sehari-hari)',
        tipe: 'unit',
        mapel: 'TKA Matematika SD',
        subtesKode: 'MTK',
        kategoriSubtes: 'Matematika',
        polaFokus: 'Subtes Murni TKA Matematika SD — Paket 3',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 70,
        xpReward: 180,
        icon: 'Sparkles',
        posisiAlign: 'right',
        deskripsi: 'Latihan real TKA Matematika SD (15 soal murni Matematika, 25 menit) berbasis soal autentik Pusmendik.',
      },
      {
        id: 'jalur-ai-sd-u6',
        unitNomor: 6,
        judul: 'Pos 6: Try Out TKA Bahasa Indonesia — Paket 3',
        subjudul: '15 Soal Subtes Bahasa Indonesia SD Standar TKA (Fakta-Opini, Fabel & Kosakata)',
        tipe: 'unit',
        mapel: 'TKA Bahasa Indonesia SD',
        subtesKode: 'BINDO',
        kategoriSubtes: 'Bahasa Indonesia',
        polaFokus: 'Subtes Murni TKA Bahasa Indonesia SD — Paket 3',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 75,
        xpReward: 200,
        icon: 'BookOpen',
        posisiAlign: 'left',
        deskripsi: 'Latihan real TKA Bahasa Indonesia SD (15 soal murni Literasi, 25 menit) berbasis soal autentik.',
      },
      {
        id: 'jalur-ai-sd-u7',
        unitNomor: 7,
        judul: 'Pos 7: Try Out TKA Matematika — Paket 4 (HOTS)',
        subjudul: '15 Soal Subtes Matematika SD Tingkat Lanjut (PG Kompleks & Benar/Salah)',
        tipe: 'unit',
        mapel: 'TKA Matematika SD',
        subtesKode: 'MTK',
        kategoriSubtes: 'Matematika',
        polaFokus: 'Subtes Murni TKA Matematika SD — Paket 4 (HOTS)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 75,
        xpReward: 220,
        icon: 'Award',
        posisiAlign: 'right',
        deskripsi: 'Tantangan real TKA Matematika SD (15 soal murni Matematika HOTS, 25 menit) menuju nilai maksimal!',
      },
      {
        id: 'jalur-ai-sd-u8',
        unitNomor: 8,
        judul: 'Pos 8: Try Out TKA Bahasa Indonesia — Paket 4 (HOTS)',
        subjudul: '15 Soal Subtes Bahasa Indonesia SD Tingkat Lanjut (Evaluasi Teks & Inferensi)',
        tipe: 'unit',
        mapel: 'TKA Bahasa Indonesia SD',
        subtesKode: 'BINDO',
        kategoriSubtes: 'Bahasa Indonesia',
        polaFokus: 'Subtes Murni TKA Bahasa Indonesia SD — Paket 4 (HOTS)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 75,
        xpReward: 240,
        icon: 'BookOpen',
        posisiAlign: 'left',
        deskripsi: 'Latihan real TKA Bahasa Indonesia SD (15 soal murni Literasi HOTS, 25 menit) menuju SMP favorit!',
      },
      {
        id: 'jalur-ai-sd-u9',
        unitNomor: 9,
        judul: 'Pos 9: Try Out TKA Matematika — Paket 5 (Pemantapan)',
        subjudul: '15 Soal Subtes Matematika SD Campuran Data, Pengukuran & Bilangan',
        tipe: 'unit',
        mapel: 'TKA Matematika SD',
        subtesKode: 'MTK',
        kategoriSubtes: 'Matematika',
        polaFokus: 'Subtes Murni TKA Matematika SD — Paket 5 (Pemantapan)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 80,
        xpReward: 260,
        icon: 'Sparkles',
        posisiAlign: 'right',
        deskripsi: 'Tantangan real TKA Matematika SD Paket 5 (15 soal murni Matematika, 25 menit) dengan diagram & tabel resmi!',
      },
      {
        id: 'jalur-ai-sd-u10',
        unitNomor: 10,
        judul: 'Pos 10: Try Out TKA Bahasa Indonesia — Paket 5 (Pemantapan)',
        subjudul: '15 Soal Subtes Bahasa Indonesia SD Pemantapan Akhir Wacana & Apresiasi',
        tipe: 'unit',
        mapel: 'TKA Bahasa Indonesia SD',
        subtesKode: 'BINDO',
        kategoriSubtes: 'Bahasa Indonesia',
        polaFokus: 'Subtes Murni TKA Bahasa Indonesia SD — Paket 5 (Pemantapan)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 75,
        xpReward: 260,
        icon: 'BookOpen',
        posisiAlign: 'left',
        deskripsi: 'Latihan real TKA Bahasa Indonesia SD Paket 5 (15 soal murni Literasi, 25 menit) menuju nilai terbaik!',
      },
      {
        id: 'jalur-ai-sd-u11',
        unitNomor: 11,
        judul: 'Pos 11: Try Out TKA Matematika — Paket 6 (TPM Provinsi)',
        subjudul: '15 Soal Subtes Matematika SD Standar TPM Provinsi (Pecahan, Himpunan & Ruang)',
        tipe: 'unit',
        mapel: 'TKA Matematika SD',
        subtesKode: 'MTK',
        kategoriSubtes: 'Matematika',
        polaFokus: 'Subtes Murni TKA Matematika SD — Paket 6 (TPM Provinsi)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 80,
        xpReward: 280,
        icon: 'Sparkles',
        posisiAlign: 'right',
        deskripsi: 'Latihan real TKA Matematika SD Paket 6 dari bank soal TPM Provinsi terpilih (15 soal murni Matematika)!',
      },
      {
        id: 'jalur-ai-sd-u12',
        unitNomor: 12,
        judul: 'Pos 12: Try Out TKA Bahasa Indonesia — Paket 6 (Drilling HOTS)',
        subjudul: '15 Soal Subtes Bahasa Indonesia SD Drilling Pemantapan (Sastra, Pidato & EYD)',
        tipe: 'unit',
        mapel: 'TKA Bahasa Indonesia SD',
        subtesKode: 'BINDO',
        kategoriSubtes: 'Bahasa Indonesia',
        polaFokus: 'Subtes Murni TKA Bahasa Indonesia SD — Paket 6 (Drilling)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 80,
        xpReward: 300,
        icon: 'Award',
        posisiAlign: 'left',
        deskripsi: 'Latihan real TKA Bahasa Indonesia SD Paket 6 berstandar Drilling Nasional (15 soal murni Literasi)!',
      },
      {
        id: 'jalur-ai-sd-u13',
        unitNomor: 13,
        judul: 'Pos 13: Try Out TKA Matematika — Paket 7 (Gladi Akhir)',
        subjudul: '15 Soal Subtes Matematika SD Gladi Bersih Akhir Lintas Elemen',
        tipe: 'unit',
        mapel: 'TKA Matematika SD',
        subtesKode: 'MTK',
        kategoriSubtes: 'Matematika',
        polaFokus: 'Subtes Murni TKA Matematika SD — Paket 7 (Gladi Akhir)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 80,
        xpReward: 320,
        icon: 'Award',
        posisiAlign: 'right',
        deskripsi: 'Gladi akhir TKA Matematika SD Paket 7 (15 soal murni Numerasi tingkat lanjut) sebelum tryout akbar!',
      },
      {
        id: 'jalur-ai-sd-u14',
        unitNomor: 14,
        judul: 'Pos 14: Try Out TKA Bahasa Indonesia — Paket 7 (Gladi Akhir)',
        subjudul: '15 Soal Subtes Bahasa Indonesia SD Gladi Bersih Evaluasi Kritis & Kaidah',
        tipe: 'unit',
        mapel: 'TKA Bahasa Indonesia SD',
        subtesKode: 'BINDO',
        kategoriSubtes: 'Bahasa Indonesia',
        polaFokus: 'Subtes Murni TKA Bahasa Indonesia SD — Paket 7 (Gladi Akhir)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 85,
        xpReward: 350,
        icon: 'Trophy',
        posisiAlign: 'left',
        deskripsi: 'Puncak pendakian TKA Bahasa Indonesia SD Paket 7 (15 soal murni Literasi) menuju SMP Favorit!',
      },
      {
        id: 'jalur-ai-sd-u15',
        unitNomor: 15,
        judul: 'Pos 15: Try Out TKA Matematika — Paket 8 (Mantap Terverifikasi)',
        subjudul: '15 Soal Subtes Matematika SD Terkurasi (Tulungagung & DIY)',
        tipe: 'unit',
        mapel: 'TKA Matematika SD',
        subtesKode: 'MTK',
        kategoriSubtes: 'Matematika',
        polaFokus: 'Subtes Murni TKA Matematika SD — Paket 8 (Mantap)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 85,
        xpReward: 360,
        icon: 'Sparkles',
        posisiAlign: 'right',
        deskripsi: 'Latihan ekstra TKA Matematika SD Paket 8 dengan kunci & pembahasan terverifikasi penuh!',
      },
      {
        id: 'jalur-ai-sd-u16',
        unitNomor: 16,
        judul: 'Pos 16: Try Out TKA Bahasa Indonesia — Paket 8 (Mantap Terverifikasi)',
        subjudul: '15 Soal Subtes Bahasa Indonesia SD Terkurasi (Wacana, Prosedur & Sastra)',
        tipe: 'unit',
        mapel: 'TKA Bahasa Indonesia SD',
        subtesKode: 'BINDO',
        kategoriSubtes: 'Bahasa Indonesia',
        polaFokus: 'Subtes Murni TKA Bahasa Indonesia SD — Paket 8 (Mantap)',
        durasiMenit: 25,
        jumlahSoal: 15,
        passingGrade: 85,
        xpReward: 380,
        icon: 'Trophy',
        posisiAlign: 'left',
        deskripsi: 'Tantangan pamungkas TKA Bahasa Indonesia SD Paket 8 dengan kunci & pembahasan terverifikasi penuh!',
      },
      {
        id: 'jalur-ai-sd-review',
        unitNomor: 17,
        judul: 'Radar Diagnosa TKA SD & Evaluasi Kesiapan',
        subjudul: 'Breakdown Penguasaan Numerasi vs Literasi Kelas 6',
        tipe: 'review',
        posisiAlign: 'center',
        deskripsi: 'Analisis komprehensif kemampuan belajar dan panduan fokus materi menuju kelulusan terbaik Kelas 6 SD.',
      },
    ];
  }

  // ------------------------------------------------------------
  // 🎓 2. JALUR UJIAN UTBK-SNBT SMA (KELAS 12 / FASE F) — 7 SUBTES RESMI SNPMB
  // 100% PURE SUBTES: PU, PK, PBM, PPU, LBI, LBE, PM + SIMULASI TERPADU
  // ------------------------------------------------------------
  if (j === 'SMA' || j === 'SMK') {
    return [
      {
        id: 'jalur-ai-sma-u1',
        unitNomor: 1,
        judul: 'Unit 1: Penalaran Umum (PU)',
        subjudul: 'Penalaran Induktif, Deduktif & Logika Silogisme',
        tipe: 'start',
        mapel: 'Penalaran Umum (PU)',
        subtesKode: 'PU',
        kategoriSubtes: 'TPS',
        polaFokus: 'Logika Silogisme & Penalaran Analitis',
        durasiMenit: 20,
        jumlahSoal: 12,
        passingGrade: 60,
        xpReward: 120,
        icon: 'Rocket',
        posisiAlign: 'center',
        deskripsi: 'Misi kilat 20 menit: taklukkan logika deduktif, modus tollens, silogisme, dan pola deret analitis khas UTBK.',
      },
      {
        id: 'jalur-ai-sma-u2',
        unitNomor: 2,
        judul: 'Unit 2: Pengetahuan Kuantitatif (PK)',
        subjudul: 'Aljabar, Kuantitas P vs Q & Kecukupan Data (1) (2)',
        tipe: 'unit',
        mapel: 'Pengetahuan Kuantitatif (PK)',
        subtesKode: 'PK',
        kategoriSubtes: 'TPS',
        polaFokus: 'Aljabar & Kecukupan Data (1) (2)',
        durasiMenit: 20,
        jumlahSoal: 12,
        passingGrade: 65,
        xpReward: 140,
        icon: 'BookOpen',
        posisiAlign: 'left',
        deskripsi: 'Misi kilat 20 menit: kuasai format khas UTBK "apakah pernyataan cukup?" dan relasi nilai P vs Q.',
      },
      {
        id: 'jalur-ai-sma-u3',
        unitNomor: 3,
        judul: 'Unit 3: Pemahaman Bacaan & Menulis (PBM)',
        subjudul: 'Kaidah Ejaan Baku, Kalimat Efektif & Bentuk Rancu',
        tipe: 'unit',
        mapel: 'Pemahaman Bacaan & Menulis (PBM)',
        subtesKode: 'PBM',
        kategoriSubtes: 'TPS',
        polaFokus: 'Ejaan PUEBI & Kalimat Efektif',
        durasiMenit: 20,
        jumlahSoal: 12,
        passingGrade: 70,
        xpReward: 160,
        icon: 'Sparkles',
        posisiAlign: 'right',
        deskripsi: 'Misi kilat 20 menit: deteksi kesalahan penulisan kata, tanda baca, konjungsi intrakalimat, dan kalimat mubazir.',
      },
      {
        id: 'jalur-ai-sma-u4',
        unitNomor: 4,
        judul: 'Unit 4: Pengetahuan & Pemahaman Umum (PPU)',
        subjudul: 'Makna Kontekstual Kata, Sinonim, Antonim & Logika Kalimat',
        tipe: 'unit',
        mapel: 'Pengetahuan & Pemahaman Umum (PPU)',
        subtesKode: 'PPU',
        kategoriSubtes: 'TPS',
        polaFokus: 'Kosakata Kontekstual & Hubungan Paragraf',
        durasiMenit: 20,
        jumlahSoal: 12,
        passingGrade: 70,
        xpReward: 180,
        icon: 'Award',
        posisiAlign: 'left',
        deskripsi: 'Misi kilat 20 menit: bongkar makna tersirat kata khusus, perumpamaan bahasa, dan koherensi antarparagraf.',
      },
      {
        id: 'jalur-ai-sma-u5',
        unitNomor: 5,
        judul: 'Unit 5: Literasi Bahasa Indonesia (LBI)',
        subjudul: 'Wacana Naratif, Argumentatif & Rekonstruksi Gagasan',
        tipe: 'unit',
        mapel: 'Literasi Bahasa Indonesia',
        subtesKode: 'LBI',
        kategoriSubtes: 'Literasi',
        polaFokus: 'Wacana Kritis & Rekonstruksi Gagasan',
        durasiMenit: 20,
        jumlahSoal: 12,
        passingGrade: 75,
        xpReward: 200,
        icon: 'Sparkles',
        posisiAlign: 'right',
        deskripsi: 'Misi kilat 20 menit: asah reading stamina pada teks panjang saintifik dan tarik inferensi akurat.',
      },
      {
        id: 'jalur-ai-sma-u6',
        unitNomor: 6,
        judul: 'Unit 6: Literasi Bahasa Inggris (LBE)',
        subjudul: 'Main Idea, Author Tone & Inferred Meaning',
        tipe: 'unit',
        mapel: 'Literasi Bahasa Inggris',
        subtesKode: 'LBE',
        kategoriSubtes: 'Literasi',
        polaFokus: 'Skimming Teks Akademis & Inferensi Bahasa Inggris',
        durasiMenit: 20,
        jumlahSoal: 12,
        passingGrade: 75,
        xpReward: 220,
        icon: 'Award',
        posisiAlign: 'left',
        deskripsi: 'Misi kilat 20 menit: temukan ide pokok teks akademis berbahasa Inggris dan tebak maksud penulis secara cepat.',
      },
      {
        id: 'jalur-ai-sma-u7',
        unitNomor: 7,
        judul: 'Unit 7: Penalaran Matematika (PM)',
        subjudul: 'Pemodelan Kasus Cerita, Aritmetika Sosial & Data Realistis',
        tipe: 'unit',
        mapel: 'Penalaran Matematika (PM)',
        subtesKode: 'PM',
        kategoriSubtes: 'Literasi',
        polaFokus: 'Pemodelan Matematika Realistis & Soal Cerita',
        durasiMenit: 20,
        jumlahSoal: 12,
        passingGrade: 80,
        xpReward: 240,
        icon: 'Sparkles',
        posisiAlign: 'right',
        deskripsi: 'Misi kilat 20 menit: konversikan studi kasus kehidupan nyata menjadi model persamaan matematika solutif.',
      },
      {
        id: 'jalur-ai-sma-u8',
        unitNomor: 8,
        judul: 'Unit 8: Simulasi Terpadu 7 Subtes UTBK-SNBT',
        subjudul: 'Simulasi Mini Komprehensif Lengkap TPS & Tes Literasi',
        tipe: 'unit',
        mapel: 'Simulasi Terpadu 7 Subtes',
        subtesKode: 'TERPADU',
        kategoriSubtes: 'Simulasi',
        polaFokus: 'Simulasi Terpadu 7 Subtes Resmi SNPMB',
        durasiMenit: 25,
        jumlahSoal: 14,
        passingGrade: 80,
        xpReward: 300,
        icon: 'Trophy',
        posisiAlign: 'left',
        deskripsi: 'Tantangan puncak 25 menit: rangkum seluruh 7 subtes resmi SNPMB (2 soal per subtes) menuju kampus impian!',
      },
      {
        id: 'jalur-ai-sma-review',
        unitNomor: 9,
        judul: 'Radar Diagnosa 7 Subtes & Peluang Kampus',
        subjudul: 'Breakdown Skor PU, PK, PBM, PPU, LBI, LBE, PM',
        tipe: 'review',
        posisiAlign: 'center',
        deskripsi: 'Analisis komprehensif penguasaan 7 subtes UTBK-SNBT untuk mengukur peluang lolos PTN impian.',
      },
    ];
  }

  // ------------------------------------------------------------
  // 🏫 3. JALUR UJIAN TKA SMP (KELAS 9 / FASE D) — SUBTES MURNI 15 SOAL (25 MNT)
  // Dipisah tegas: Matematika dan Bahasa Indonesia TIDAK DICAMPUR
  // ------------------------------------------------------------
  return [
    {
      id: 'jalur-ai-smp-u1',
      unitNomor: 1,
      judul: 'Pos 1: Try Out TKA Matematika — Paket 1',
      subjudul: '15 Soal Subtes Matematika SMP Standar TKA (Bilangan, Aljabar & Geometri)',
      tipe: 'start',
      mapel: 'TKA Matematika',
      subtesKode: 'MTK',
      kategoriSubtes: 'Matematika',
      polaFokus: 'Subtes Murni TKA Matematika SMP — Paket 1',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 60,
      xpReward: 120,
      icon: 'Rocket',
      posisiAlign: 'center',
      deskripsi: 'Latihan real TKA Matematika SMP (15 soal murni Matematika, 25 menit) sesuai standar asesmen daerah.',
    },
    {
      id: 'jalur-ai-smp-u2',
      unitNomor: 2,
      judul: 'Pos 2: Try Out TKA Bahasa Indonesia — Paket 1',
      subjudul: '15 Soal Subtes Bahasa Indonesia SMP Standar TKA (Wacana, Sastra & Kebahasaan)',
      tipe: 'unit',
      mapel: 'TKA Bahasa Indonesia',
      subtesKode: 'BINDO',
      kategoriSubtes: 'Bahasa Indonesia',
      polaFokus: 'Subtes Murni TKA Bahasa Indonesia SMP — Paket 1',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 65,
      xpReward: 130,
      icon: 'BookOpen',
      posisiAlign: 'left',
      deskripsi: 'Latihan real TKA Bahasa Indonesia SMP (15 soal murni Literasi, 25 menit) sesuai standar asesmen daerah.',
    },
    {
      id: 'jalur-ai-smp-u3',
      unitNomor: 3,
      judul: 'Pos 3: Try Out TKA Matematika — Paket 2',
      subjudul: '15 Soal Subtes Matematika SMP Standar TKA (Fungsi, Pythagoras & Statistika)',
      tipe: 'unit',
      mapel: 'TKA Matematika',
      subtesKode: 'MTK',
      kategoriSubtes: 'Matematika',
      polaFokus: 'Subtes Murni TKA Matematika SMP — Paket 2',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 65,
      xpReward: 150,
      icon: 'Sparkles',
      posisiAlign: 'right',
      deskripsi: 'Latihan real TKA Matematika SMP (15 soal murni Matematika, 25 menit) untuk mempertajam ketepatan konsep.',
    },
    {
      id: 'jalur-ai-smp-u4',
      unitNomor: 4,
      judul: 'Pos 4: Try Out TKA Bahasa Indonesia — Paket 2',
      subjudul: '15 Soal Subtes Bahasa Indonesia SMP Standar TKA (Fakta-Opini, Resensi & Simpulan)',
      tipe: 'unit',
      mapel: 'TKA Bahasa Indonesia',
      subtesKode: 'BINDO',
      kategoriSubtes: 'Bahasa Indonesia',
      polaFokus: 'Subtes Murni TKA Bahasa Indonesia SMP — Paket 2',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 70,
      xpReward: 160,
      icon: 'Award',
      posisiAlign: 'left',
      deskripsi: 'Latihan real TKA Bahasa Indonesia SMP (15 soal murni Literasi, 25 menit) dengan teks analitis & fiksi.',
    },
    {
      id: 'jalur-ai-smp-u5',
      unitNomor: 5,
      judul: 'Pos 5: Try Out TKA Matematika — Paket 3',
      subjudul: '15 Soal Subtes Matematika SMP Standar TKA (Bangun Ruang, Peluang & Penalaran)',
      tipe: 'unit',
      mapel: 'TKA Matematika',
      subtesKode: 'MTK',
      kategoriSubtes: 'Matematika',
      polaFokus: 'Subtes Murni TKA Matematika SMP — Paket 3',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 70,
      xpReward: 180,
      icon: 'Sparkles',
      posisiAlign: 'right',
      deskripsi: 'Latihan real TKA Matematika SMP (15 soal murni Matematika, 25 menit) berbasis paket soal TKA resmi.',
    },
    {
      id: 'jalur-ai-smp-u6',
      unitNomor: 6,
      judul: 'Pos 6: Try Out TKA Bahasa Indonesia — Paket 3',
      subjudul: '15 Soal Subtes Bahasa Indonesia SMP Standar TKA (Makna Tersirat & Kalimat Efektif)',
      tipe: 'unit',
      mapel: 'TKA Bahasa Indonesia',
      subtesKode: 'BINDO',
      kategoriSubtes: 'Bahasa Indonesia',
      polaFokus: 'Subtes Murni TKA Bahasa Indonesia SMP — Paket 3',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 75,
      xpReward: 200,
      icon: 'BookOpen',
      posisiAlign: 'left',
      deskripsi: 'Latihan real TKA Bahasa Indonesia SMP (15 soal murni Literasi, 25 menit) berbasis paket soal TKA resmi.',
    },
    {
      id: 'jalur-ai-smp-u7',
      unitNomor: 7,
      judul: 'Pos 7: Try Out TKA Matematika — Paket 4 (HOTS)',
      subjudul: '15 Soal Subtes Matematika SMP Tingkat Lanjut (PG Kompleks & Pemodelan)',
      tipe: 'unit',
      mapel: 'TKA Matematika',
      subtesKode: 'MTK',
      kategoriSubtes: 'Matematika',
      polaFokus: 'Subtes Murni TKA Matematika SMP — Paket 4 (HOTS)',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 75,
      xpReward: 220,
      icon: 'Award',
      posisiAlign: 'right',
      deskripsi: 'Tantangan real TKA Matematika SMP (15 soal murni Matematika HOTS, 25 menit) menuju SMA unggulan!',
    },
    {
      id: 'jalur-ai-smp-u8',
      unitNomor: 8,
      judul: 'Pos 8: Try Out TKA Bahasa Indonesia — Paket 4 (HOTS)',
      subjudul: '15 Soal Subtes Bahasa Indonesia SMP Tingkat Lanjut (Evaluasi Kritis Teks)',
      tipe: 'unit',
      mapel: 'TKA Bahasa Indonesia',
      subtesKode: 'BINDO',
      kategoriSubtes: 'Bahasa Indonesia',
      polaFokus: 'Subtes Murni TKA Bahasa Indonesia SMP — Paket 4 (HOTS)',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 75,
      xpReward: 240,
      icon: 'BookOpen',
      posisiAlign: 'left',
      deskripsi: 'Latihan real TKA Bahasa Indonesia SMP Paket 4 (15 soal murni Literasi HOTS, 25 menit).',
    },
    {
      id: 'jalur-ai-smp-u9',
      unitNomor: 9,
      judul: 'Pos 9: Try Out TKA Matematika — Paket 5 (Pemantapan)',
      subjudul: '15 Soal Subtes Matematika SMP Pemantapan Akhir Lintas Materi',
      tipe: 'unit',
      mapel: 'TKA Matematika',
      subtesKode: 'MTK',
      kategoriSubtes: 'Matematika',
      polaFokus: 'Subtes Murni TKA Matematika SMP — Paket 5 (Pemantapan)',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 80,
      xpReward: 260,
      icon: 'Sparkles',
      posisiAlign: 'right',
      deskripsi: 'Tantangan real TKA Matematika SMP Paket 5 (15 soal murni Matematika, 25 menit) menuju SMA unggulan!',
    },
    {
      id: 'jalur-ai-smp-u10',
      unitNomor: 10,
      judul: 'Pos 10: Try Out TKA Bahasa Indonesia — Paket 5 (Pemantapan)',
      subjudul: '15 Soal Subtes Bahasa Indonesia SMP Pemantapan Akhir Literasi TKA',
      tipe: 'unit',
      mapel: 'TKA Bahasa Indonesia',
      subtesKode: 'BINDO',
      kategoriSubtes: 'Bahasa Indonesia',
      polaFokus: 'Subtes Murni TKA Bahasa Indonesia SMP — Paket 5 (Pemantapan)',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 80,
      xpReward: 280,
      icon: 'BookOpen',
      posisiAlign: 'left',
      deskripsi: 'Latihan real TKA Bahasa Indonesia SMP Paket 5 (15 soal murni Literasi HOTS, 25 menit).',
    },
    {
      id: 'jalur-ai-smp-u11',
      unitNomor: 11,
      judul: 'Pos 11: Try Out TKA Matematika — Paket 6 (Gladi Akhir)',
      subjudul: '15 Soal Subtes Matematika SMP Gladi Bersih Akhir Lintas Elemen',
      tipe: 'unit',
      mapel: 'TKA Matematika',
      subtesKode: 'MTK',
      kategoriSubtes: 'Matematika',
      polaFokus: 'Subtes Murni TKA Matematika SMP — Paket 6 (Gladi Akhir)',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 80,
      xpReward: 300,
      icon: 'Award',
      posisiAlign: 'right',
      deskripsi: 'Gladi puncak TKA Matematika SMP Paket 6 (15 soal murni Numerasi tingkat lanjut) menuju SMA unggulan!',
    },
    {
      id: 'jalur-ai-smp-u12',
      unitNomor: 12,
      judul: 'Pos 12: Try Out TKA Bahasa Indonesia — Paket 6 (Gladi Akhir)',
      subjudul: '15 Soal Subtes Bahasa Indonesia SMP Gladi Evaluasi Kritis & Kebahasaan',
      tipe: 'unit',
      mapel: 'TKA Bahasa Indonesia',
      subtesKode: 'BINDO',
      kategoriSubtes: 'Bahasa Indonesia',
      polaFokus: 'Subtes Murni TKA Bahasa Indonesia SMP — Paket 6 (Gladi Akhir)',
      durasiMenit: 25,
      jumlahSoal: 15,
      passingGrade: 85,
      xpReward: 340,
      icon: 'Trophy',
      posisiAlign: 'left',
      deskripsi: 'Puncak pendakian TKA Bahasa Indonesia SMP Paket 6 (15 soal murni Literasi HOTS) menuju SMA unggulan!',
    },
    {
      id: 'jalur-ai-smp-review',
      unitNomor: 13,
      judul: 'Radar Diagnosa TKA SMP & Evaluasi Kelulusan',
      subjudul: 'Breakdown Penguasaan Matematika vs Bahasa Indonesia',
      tipe: 'review',
      posisiAlign: 'center',
      deskripsi: 'Analisis komprehensif kemampuan belajar dan panduan fokus materi menuju kelulusan cemerlang.',
    },
  ];
}

/**
 * Menghitung status progresi siswa di Jalur Ujian AI:
 * - Unit 1 selalu terbuka ('current' jika belum selesai, 'completed' jika sudah).
 * - Unit N terbuka jika Unit N-1 sudah berstatus 'selesai'.
 * - Siswa tidak akan pernah terhalang deadline tanggal; progres tersimpan permanen.
 */
export function hitungProgresiJalur(daftarUnit = [], sesiList = []) {
  // Map dari id paket atau unitId atau unitNomor ke sesi yang selesai
  const sesiSelesaiMap = new Map();
  sesiList.forEach((s) => {
    if (s.status === 'selesai') {
      if (s.paketId) sesiSelesaiMap.set(s.paketId, s);
      if (s.tryoutId) sesiSelesaiMap.set(s.tryoutId, s);
      if (s.unitId) sesiSelesaiMap.set(s.unitId, s);
      if (s.id) sesiSelesaiMap.set(s.id, s);
      // Hanya petakan unitNomor jika sesi memang eksplisit berasal dari Jalur Ujian AI / Roadmap
      if (s.jalurUjianAi && s.unitNomor != null) {
        sesiSelesaiMap.set(`unitNomor_${s.unitNomor}`, s);
      }
    }
  });

  let ditemukanAktif = false;
  let unitSelesaiCount = 0;

  const unitWithStatus = daftarUnit.map((unit) => {
    // Cek apakah unit ini sudah selesai
    const sesi = sesiSelesaiMap.get(unit.id)
      || (unit.paketIdAsli ? sesiSelesaiMap.get(unit.paketIdAsli) : null)
      || (unit.unitNomor ? sesiSelesaiMap.get(`unitNomor_${unit.unitNomor}`) : null);
    const sudahSelesai = Boolean(sesi);

    if (sudahSelesai) {
      unitSelesaiCount += 1;
      return {
        ...unit,
        status: 'completed',
        skor: sesi.totalSkorPersen ?? 0,
        xpDapat: sesi.xpFinal ?? 0,
        waktuSelesai: sesi.waktuSelesai || null,
        sesiId: sesi.id || null,
      };
    }

    // Jika belum ada yang aktif dan ini unit pertama yang belum selesai
    if (!ditemukanAktif) {
      ditemukanAktif = true;
      return {
        ...unit,
        status: 'current',
        skor: null,
      };
    }

    // Sisanya terkunci
    return {
      ...unit,
      status: 'locked',
      skor: null,
    };
  });

  return {
    unitList: unitWithStatus,
    totalUnit: daftarUnit.filter((u) => u.tipe !== 'review').length,
    selesaiCount: unitSelesaiCount,
    persentaseSelesai: Math.round((unitSelesaiCount / Math.max(1, daftarUnit.filter((u) => u.tipe !== 'review').length)) * 100),
  };
}

/**
 * Mengambil paket soal preset master terverifikasi per unit jika stok di Firestore belum mencukupi.
 * Perlindungan Anti-Zonk: Menjamin siswa tidak pernah mengalami try out kosong/error.
 */
export function getSoalPresetUnitRoadmap(jenjang = 'SMP', unitNomor = 1, targetJumlah = 15) {
  const j = String(jenjang).toUpperCase();

  // 1. TKA SD (Kelas 6) — Real Latihan TKA: 15 Soal Subtes Matematika & 15 Soal Subtes Bahasa Indonesia
  if (j === 'SD') {
    const mtk = Array.isArray(SOAL_TKA_2026_SD_MTK) ? SOAL_TKA_2026_SD_MTK : [];
    const indo = Array.isArray(SOAL_TKA_2026_SD_BINDO) ? SOAL_TKA_2026_SD_BINDO : [];

    if (unitNomor === 1) return mtk.slice(0, targetJumlah);        // Pos 1: MTK Paket 1
    if (unitNomor === 2) return indo.slice(0, targetJumlah);       // Pos 2: BINDO Paket 1
    if (unitNomor === 3) return mtk.slice(15, 15 + targetJumlah);  // Pos 3: MTK Paket 2
    if (unitNomor === 4) return indo.slice(15, 15 + targetJumlah); // Pos 4: BINDO Paket 2
    if (unitNomor === 5) return mtk.slice(30, 30 + targetJumlah);  // Pos 5: MTK Paket 3
    if (unitNomor === 6) return indo.slice(30, 30 + targetJumlah); // Pos 6: BINDO Paket 3
    if (unitNomor === 7) return mtk.slice(45, 45 + targetJumlah);  // Pos 7: MTK Paket 4 HOTS
    if (unitNomor === 8) return indo.slice(45, 45 + targetJumlah); // Pos 8: BINDO Paket 4 HOTS
    if (unitNomor === 9) return mtk.slice(110, 110 + targetJumlah);   // Pos 9: MTK Pusmendik & Mandiri/Muh6
    if (unitNomor === 10) return indo.slice(134, 134 + targetJumlah); // Pos 10: BINDO Prediksi & Mandiri
    if (unitNomor === 11) return mtk.slice(84, 84 + targetJumlah);    // Pos 11: MTK TPM Provinsi
    if (unitNomor === 12) return indo.slice(90, 90 + targetJumlah);   // Pos 12: BINDO Drilling TKA
    if (unitNomor === 13) return mtk.slice(150, 150 + targetJumlah);  // Pos 13: MTK Gladi Akhir (Prediksi & Godean)
    if (unitNomor === 14) return indo.slice(180, 180 + targetJumlah); // Pos 14: BINDO Gladi Akhir
    if (unitNomor === 15) return mtk.slice(274, 274 + targetJumlah);  // Pos 15: MTK Paket 8 (Kunci Terverifikasi)
    if (unitNomor === 16) return indo.slice(361, 361 + targetJumlah); // Pos 16: BINDO Paket 8 (Kunci Terverifikasi)
    return mtk.slice(0, targetJumlah);
  }

  // 2. UTBK-SNBT SMA (Kelas 12) — 7 Subtes Resmi SNPMB Murni
  if (j === 'SMA' || j === 'SMK') {
    const allUtbk = Array.isArray(SOAL_PRESET_UTBK) ? SOAL_PRESET_UTBK : [];
    // Pemetaan indeks 7 subtes UTBK Katkiel (160 butir):
    // PU (0..29), PPU (30..49), PBM (50..69), PK (70..89), LBI (90..119), LBE (120..139), PM (140..159)
    if (unitNomor === 1) return allUtbk.slice(0, targetJumlah); // PU: Penalaran Umum
    if (unitNomor === 2) return allUtbk.slice(70, 70 + targetJumlah); // PK: Pengetahuan Kuantitatif
    if (unitNomor === 3) return allUtbk.slice(50, 50 + targetJumlah); // PBM: Pemahaman Bacaan & Menulis
    if (unitNomor === 4) return allUtbk.slice(30, 30 + targetJumlah); // PPU: Pengetahuan & Pemahaman Umum
    if (unitNomor === 5) return allUtbk.slice(90, 90 + targetJumlah); // LBI: Literasi Bahasa Indonesia
    if (unitNomor === 6) return allUtbk.slice(120, 120 + targetJumlah); // LBE: Literasi Bahasa Inggris
    if (unitNomor === 7) return allUtbk.slice(140, 140 + targetJumlah); // PM: Penalaran Matematika
    if (unitNomor === 8) {
      // 14 Soal Simulasi Terpadu 7 Subtes (2 PU, 2 PK, 2 PBM, 2 PPU, 2 LBI, 2 LBE, 2 PM)
      return [
        ...allUtbk.slice(12, 14), // 2 PU
        ...allUtbk.slice(82, 84), // 2 PK
        ...allUtbk.slice(62, 64), // 2 PBM
        ...allUtbk.slice(42, 44), // 2 PPU
        ...allUtbk.slice(102, 104), // 2 LBI
        ...allUtbk.slice(132, 134), // 2 LBE
        ...allUtbk.slice(152, 154), // 2 PM
      ].slice(0, targetJumlah);
    }
    return allUtbk.slice(0, targetJumlah);
  }

  // 3. TKA SMP (Kelas 9) — Real Latihan TKA: 15 Soal Subtes Matematika & 15 Soal Subtes Bahasa Indonesia
  const mtkSmpB = Array.isArray(SOAL_TKA_2026_SMP_MTK_PAKET_B) ? SOAL_TKA_2026_SMP_MTK_PAKET_B : [];
  const mtkSmpA = Array.isArray(SOAL_TKA_2026_SMP_MTK_PAKET_A) ? SOAL_TKA_2026_SMP_MTK_PAKET_A : [];
  const indoSmpA = Array.isArray(SOAL_TKA_2026_SMP_BINDO_PAKET_A) ? SOAL_TKA_2026_SMP_BINDO_PAKET_A : [];
  const indoSmpB = Array.isArray(SOAL_TKA_2026_SMP_BINDO_PAKET_B) ? SOAL_TKA_2026_SMP_BINDO_PAKET_B : [];

  if (unitNomor === 1) return mtkSmpB.slice(0, targetJumlah);            // Pos 1: MTK Paket 1 (15 Soal)
  if (unitNomor === 2) return indoSmpA.slice(0, targetJumlah);           // Pos 2: BINDO Paket 1 (15 Soal)
  if (unitNomor === 3) return mtkSmpB.slice(15, 15 + targetJumlah);      // Pos 3: MTK Paket 2 (15 Soal)
  if (unitNomor === 4) return indoSmpA.slice(15, 15 + targetJumlah);     // Pos 4: BINDO Paket 2 (15 Soal)
  if (unitNomor === 5) return mtkSmpB.slice(30, 30 + targetJumlah);      // Pos 5: MTK Paket 3 (15 Soal)
  if (unitNomor === 6) return indoSmpB.slice(0, targetJumlah);           // Pos 6: BINDO Paket 3 (15 Soal)
  if (unitNomor === 7) return mtkSmpA.slice(0, targetJumlah);            // Pos 7: MTK Paket 4 HOTS (15 Soal)
  if (unitNomor === 8) return indoSmpB.slice(15, 15 + targetJumlah);     // Pos 8: BINDO Paket 4 HOTS (15 Soal)
  if (unitNomor === 9) return mtkSmpA.slice(15, 15 + targetJumlah);      // Pos 9: MTK Paket 5 Pemantapan (15 Soal)
  if (unitNomor === 10) return indoSmpB.slice(30, 30 + targetJumlah);    // Pos 10: BINDO Paket 5 Pemantapan (15 Soal)
  if (unitNomor === 11) return mtkSmpA.slice(30, 30 + targetJumlah);     // Pos 11: MTK Paket 6 Gladi Akhir (15 Soal)
  if (unitNomor === 12) return indoSmpB.slice(45, 45 + targetJumlah);    // Pos 12: BINDO Paket 6 Gladi Akhir (15 Soal)

  return mtkSmpB.slice(0, targetJumlah);
}

/**
 * Memastikan dokumen paket di tryout_paket ada dan valid sebelum siswa mulai mengerjakan.
 * Mencegah problem "bank soal kosong saat kuis dibuka".
 * Perlindungan Berlapis: Firestore Bank Soal -> Master Preset -> Normalisasi Urut.
 */
export async function pastikanPaketUnitTersedia(db, unit, jenjang = 'SMP') {
  if (!db || !unit || unit.tipe === 'review') return null;

  try {
    const { doc, getDoc, setDoc, serverTimestamp } = await import('firebase/firestore');
    const paketRef = doc(db, 'tryout_paket', unit.id);
    const snap = await getDoc(paketRef);

    const isSdMode = jenjang.toUpperCase() === 'SD';

    const isSoalValid = (s) => {
      if (!s || typeof s !== 'object') return false;
      const idStr = String(s.id || '').toUpperCase();
      if (idStr.includes('SD-JALU')) return false;
      if (isSdMode && !idStr.startsWith('DE_TKA_SD_')) return false;

      // Isolasi mata pelajaran agar Matematika & Bahasa Indonesia tidak tercampur di Pos subtes murni
      const subtesKat = String(unit.kategoriSubtes || '').toLowerCase();
      const mapelSoal = String(s.mataPelajaran || s.mapel || '').toLowerCase();
      const materiSoal = String(s.materi || '').toLowerCase();
      if (subtesKat === 'matematika') {
        if (mapelSoal.includes('indonesia') || mapelSoal.includes('inggris') || mapelSoal.includes('ipa') || materiSoal.includes('teks laporan') || materiSoal.includes('fabel')) {
          return false;
        }
      } else if (subtesKat === 'bahasa indonesia') {
        if (mapelSoal.includes('matematika') || mapelSoal.includes('inggris') || mapelSoal.includes('ipa')) {
          return false;
        }
      }

      const tipe = String(s.tipe || 'pg_sederhana').toLowerCase();
      const kunciStr = String(s.kunciJawaban || s.kunci || s.kunci_jawaban || '').trim();
      if (tipe === 'benar_salah' || tipe === 'pg_kategori') {
        const list = s.pernyataan || s.tabelBenarSalah || [];
        const kunciTunggalHuruf = /^[A-E]$/i.test(kunciStr);
        return Array.isArray(list) && list.length >= 1 && !kunciTunggalHuruf;
      }
      const ops = s.opsiJawaban || s.opsi || [];
      if (tipe === 'pg_kompleks' || tipe === 'mcma') {
        return Array.isArray(ops) && ops.length >= 2 && kunciStr.includes(',');
      }
      return Array.isArray(ops) && ops.length >= 4 && Boolean(kunciStr);
    };

    // Gunakan cache Firestore HANYA jika presetVersion >= 11 (dan sdBankVersion >= 5 untuk SD), durasi valid, dan seluruh soal lulus validasi
    if (snap.exists()) {
      const dataAda = snap.data();
      const daftarAda = Array.isArray(dataAda.daftarSoal) ? dataAda.daftarSoal : [];
      const versiValid = Number(dataAda.presetVersion || 0) >= 11;
      const sdVersionValid = !isSdMode || Number(dataAda.sdBankVersion || 0) >= 5;
      const durasiValid = Number(dataAda.durasiTotalMenit || dataAda.durasiMenit || 0) > 0;
      const semuaSoalValid = daftarAda.length === unit.jumlahSoal && daftarAda.length > 0 && daftarAda.every(isSoalValid);
      if (versiValid && sdVersionValid && durasiValid && semuaSoalValid) {
        return { id: snap.id, ...dataAda };
      }
    }

    // Ambil langsung dari Master Preset terverifikasi (Anti-Zonk & terisolasi per subtes)
    const targetCount = unit.jumlahSoal || 15;
    const presetFallback = getSoalPresetUnitRoadmap(jenjang, unit.unitNomor, targetCount);
    const soalTerpilih = presetFallback.filter(isSoalValid).slice(0, targetCount);

    // Normalisasi nomor soal urut 1..N
    const soalFinal = soalTerpilih.map((s, idx) => ({
      ...s,
      nomor: idx + 1,
    }));

    const durasiFinal = Number(unit.durasiMenit) > 0 ? Number(unit.durasiMenit) : 25;
    const dataPaket = {
      nama: unit.judul,
      deskripsi: unit.deskripsi,
      jenjang: jenjang.toUpperCase(),
      targetKelas: jenjang.toUpperCase() === 'SD' ? '6 SD' : jenjang.toUpperCase() === 'SMP' ? '9 SMP' : '12 SMA',
      targetKategori: 'Semua',
      modeTimer: 'total',
      durasiMenit: durasiFinal,
      durasiTotalMenit: durasiFinal,
      presetVersion: 11,
      ...(isSdMode ? { sdBankVersion: 5 } : {}),
      status: 'aktif',
      otomatis: false,
      jalurUjianAi: true,
      unitId: unit.id,
      unitNomor: unit.unitNomor,
      polaFokus: unit.polaFokus || '',
      soalAcak: false, // Pertahankan urutan pedagogis pola soal
      tampilkanPembahasan: true,
      antiCheatAktif: true,
      wajibKamera: false,
      daftarSoal: soalFinal,
      totalSoal: soalFinal.length,
      subtes: [
        {
          nama: unit.mapel || 'Subtes Utama',
          durasiMenit: durasiFinal,
          jumlahSoal: soalFinal.length,
        },
      ],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(paketRef, dataPaket, { merge: true });
    return { id: unit.id, ...dataPaket };
  } catch (e) {
    console.error('Gagal memastikan paket unit tersedia:', e);
    return null;
  }
}
