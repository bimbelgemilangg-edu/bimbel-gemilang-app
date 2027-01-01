// src/utils/hargaFleksibelUtils.js
// ============================================================
// PATOKAN HARGA RESMI GEMILANG PRO & KONTROL HARGA FLEKSIBEL (2027)
// Menggabungkan patokan resmi Kalkulator Harga Gemilang Pro + kontrol audit Owner:
//   1. Patokan Resmi Gemilang Pro:
//      • Lunas 1–3 bln : 0% diskon (harga normal)
//      • Lunas 4–5 bln : 5% diskon resmi (bulat kelipatan Rp 5.000)
//      • Lunas >= 6 bln: 10% diskon resmi (bulat kelipatan Rp 5.000)
//      • Cicilan       : TANPA diskon lunas (harga normal utuh)
//        Tenor baku: 1 bln -> 1x | 2–5 bln -> 2x | 6–8 bln -> 3x | 9–12 bln -> 4x | >12 bln -> 6x
//   2. Prorata per Sesi khusus English Course (kasus Arjuna masuk tengah bulan, N dari 8 sesi/bln).
//   3. Diskon TAMBAHAN di luar patokan resmi Gemilang Pro, bebas biaya daftar, prorata English,
//      geser tenggat, & override telat bayar wajib alasan + masuk Radar Konfirmasi Owner.
// Semua fungsi MURNI & teruji (tests/hargaFleksibelUtils.test.mjs).
// ============================================================

import { tambahBulanKeTanggal } from './durasiPaket.js';
import { bagiNominalEksak } from './cicilanUtils.js';

export const PROGRAM_GEMILANG_PRO_DEFAULT = [
  { id: 'sd3-5', name: 'SD Kelas 3–5', jenjang: 'SD', basePrice: 250000 },
  { id: 'sd6', name: 'SD Kelas 6 + TKA', jenjang: 'SD', basePrice: 300000 },
  { id: 'smp7-8', name: 'SMP Kelas 7–8', jenjang: 'SMP', basePrice: 300000 },
  { id: 'smp9', name: 'SMP Kelas 9 + TKA', jenjang: 'SMP', basePrice: 350000 },
  { id: 'sma10-11-wajib', name: 'SMA Kelas 10–11 Wajib', jenjang: 'SMA', basePrice: 300000 },
  { id: 'sma10-11-lengkap', name: 'SMA Kelas 10–11 Lengkap', jenjang: 'SMA', basePrice: 450000 },
  { id: 'sma12-wajib', name: 'SMA Kelas 12 Wajib + TKA', jenjang: 'SMA', basePrice: 350000 },
  { id: 'sma12-lengkap', name: 'SMA Kelas 12 Lengkap + TKA', jenjang: 'SMA', basePrice: 500000 },
];

export const KODE_ALASAN_HARGA = [
  { kode: 'MEPET_UJIAN', label: 'Mepet Ujian / TKA (Durasi Efektif Khusus)' },
  { kode: 'PRORATA_LIBUR', label: 'Masuk Tengah Bulan / Kepotong Libur Semester' },
  { kode: 'PROMO_SAUDARA', label: 'Promo / Diskon Kakak-Adik' },
  { kode: 'KERINGANAN_EKONOMI', label: 'Keringanan Ekonomi Keluarga' },
  { kode: 'ARAHAN_OWNER', label: 'Kesepakatan / Arahan Langsung Owner' },
  { kode: 'SISWA_LAMA', label: 'Siswa Lama Aktif Kembali / Tanpa Biaya Daftar' },
];

export const LABEL_KODE_ALASAN = Object.fromEntries(
  KODE_ALASAN_HARGA.map((x) => [x.kode, x.label])
);

export const JENIS_RADAR_HARGA_KHUSUS = [
  'harga_khusus_pendaftaran',
  'prorata_pendaftaran',
  'bebas_biaya_pendaftaran',
  'penyesuaian_harga',
  'perpanjangan_harga_khusus',
  'geser_tenggat_cicilan',
  'override_telat_bayar',
];

const isTanggalISO = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '').slice(0, 10));

export function tambahHariISO(tanggalISO = '', jumlahHari = 0) {
  const iso = String(tanggalISO || '').slice(0, 10);
  if (!isTanggalISO(iso)) return '';
  const n = Math.round(Number(jumlahHari) || 0);
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Bulatkan nominal ke kelipatan Rp 5.000 terdekat (praktis untuk tunai desa). */
export function bulatkanKelipatan5000(nominal = 0) {
  const n = Math.max(0, Number(nominal) || 0);
  if (n === 0) return 0;
  return Math.round(n / 5000) * 5000;
}

/** Tenor cicilan default resmi sesuai patokan Kalkulator Gemilang Pro. */
export function tenorDefaultGemilangPro(durasiBulan = 1) {
  const m = Math.max(1, Math.floor(Number(durasiBulan) || 1));
  if (m <= 1) return 1;
  if (m <= 5) return 2;
  if (m <= 8) return 3;
  if (m <= 12) return 4;
  return 6;
}

/**
 * Hitung harga Lunas & Cicilan berdasarkan patokan resmi Gemilang Pro:
 * - Lunas 1–3 bln : 0% diskon (harga normal)
 * - Lunas 4–5 bln : 5% diskon (bulat kelipatan Rp 5.000)
 * - Lunas >= 6 bln: 10% diskon (bulat kelipatan Rp 5.000)
 * - Cicilan       : TANPA diskon lunas (totalNormal utuh dibagi eksak ke tenor baku)
 */
export function hitungPaketGemilangPro({
  hargaBulanan = 0,
  durasiBulan = 4,
  tanggalMulai = '',
} = {}) {
  const tarif = Math.max(0, Math.round(Number(hargaBulanan) || 0));
  const durasi = Math.max(1, Math.min(60, Math.floor(Number(durasiBulan) || 1)));
  const totalNormal = tarif * durasi;

  const persenDiskonLunas = durasi >= 6 ? 10 : (durasi >= 4 ? 5 : 0);
  const hargaLunas = persenDiskonLunas > 0
    ? bulatkanKelipatan5000(totalNormal * (1 - persenDiskonLunas / 100))
    : totalNormal;
  const diskonLunasResmi = Math.max(0, totalNormal - hargaLunas);

  const tenorDefault = tenorDefaultGemilangPro(durasi);
  const rincianCicilan = bagiNominalEksak(totalNormal, tenorDefault);
  const nominalCicilan = rincianCicilan[0] || totalNormal;

  const tglMulai = isTanggalISO(tanggalMulai) ? String(tanggalMulai).slice(0, 10) : '';
  const tanggalSelesai = tglMulai ? tambahBulanKeTanggal(tglMulai, durasi) : '';

  return {
    hargaBulanan: tarif,
    durasiBulan: durasi,
    totalNormal,
    persenDiskonLunas,
    diskonLunasResmi,
    hargaLunas,
    tenorDefault,
    nominalCicilan,
    rincianCicilan,
    totalCicilan: totalNormal,
    tanggalMulai: tglMulai,
    tanggalSelesai,
    peringatanDurasiPendek: durasi < 4,
  };
}

/**
 * Prorata per Sesi khusus English Course (standar 8 sesi = 1 bulan).
 * Kasus Arjuna: daftar tengah bulan dan hanya mendapat N sesi (mis. 4 atau 5 sesi).
 * Menyimpan `totalSesiCustom` agar tracker kuota menghitung 0/N sesi, bukan 0/8 sesi!
 */
export function hitungProrataSesiEnglish({
  hargaBulanan = 0,
  jumlahSesi = 1,
  sesiPerBulan = 8,
  tanggalMulai = '',
} = {}) {
  const tarif = Math.max(0, Math.round(Number(hargaBulanan) || 0));
  const perBln = Math.max(1, Math.floor(Number(sesiPerBulan) || 8));
  const sesi = Math.max(1, Math.min(48, Math.floor(Number(jumlahSesi) || 0)));
  const mentah = (tarif / perBln) * sesi;
  const nominalProrata = bulatkanKelipatan5000(mentah);
  const estimasiHari = Math.max(7, Math.ceil((sesi / perBln) * 30));
  const tanggalSelesai = tambahHariISO(tanggalMulai, estimasiHari);
  return {
    mode: 'prorata_sesi_english',
    hargaBulanan: tarif,
    jumlahSesi: sesi,
    sesiPerBulan: perBln,
    tarifPerSesi: Math.round(tarif / perBln),
    nominalProrata,
    totalSesiCustom: sesi,
    tanggalMulai: isTanggalISO(tanggalMulai) ? String(tanggalMulai).slice(0, 10) : '',
    tanggalSelesai,
    durasiBulanSetara: Math.max(1, Math.ceil(sesi / perBln)),
  };
}

/**
 * Validasi pengecualian harga: setiap kali harga deal != harga patokan resmi,
 * admin WAJIB memilih kode alasan baku + catatan singkat (>= 4 karakter).
 */
export function validasiPengecualianHarga({
  hargaKatalog = 0,
  hargaDeal = 0,
  kodeAlasan = '',
  catatan = '',
} = {}) {
  const kat = Math.max(0, Math.round(Number(hargaKatalog) || 0));
  const deal = Math.max(0, Math.round(Number(hargaDeal) || 0));
  const selisih = kat - deal;

  if (selisih === 0) {
    return { ok: true, perluKonfirmasiOwner: false, selisih: 0, kodeAlasan: '', catatan: '' };
  }

  const kodeValid = Boolean(LABEL_KODE_ALASAN[String(kodeAlasan || '').trim()]);
  if (!kodeValid) {
    return {
      ok: false,
      error: 'Harga di luar patokan resmi Gemilang Pro — WAJIB pilih Kategori Alasan terlebih dahulu (jejak audit Owner).',
    };
  }
  const catBersih = String(catatan || '').trim();
  if (catBersih.length < 4) {
    return {
      ok: false,
      error: 'WAJIB isi catatan singkat (minimal 4 karakter) untuk menjelaskan alasan diskon khusus kepada Owner.',
    };
  }
  return {
    ok: true,
    perluKonfirmasiOwner: true,
    selisih,
    kodeAlasan: String(kodeAlasan).trim(),
    labelAlasan: LABEL_KODE_ALASAN[String(kodeAlasan).trim()],
    catatan: catBersih,
  };
}

/**
 * Saring & kelompokkan dokumen `koreksi_data_log` untuk panel
 * "Radar Konfirmasi Harga Khusus & Geser Tenggat" di Portal Owner.
 */
export function saringRadarHargaKhusus(koreksiLogs = []) {
  const setJenis = new Set(JENIS_RADAR_HARGA_KHUSUS);
  const relevan = (Array.isArray(koreksiLogs) ? koreksiLogs : [])
    .filter((d) => d && setJenis.has(String(d.jenis || '')))
    .map((d) => {
      const ms = d.createdAt?.toMillis?.()
        || (typeof d.createdAt === 'number' ? d.createdAt : 0)
        || (d.createdAtMs || 0);
      const statusOwner = String(d.statusKonfirmasiOwner || 'menunggu').toLowerCase();
      const selisih = Number(
        d.selisihPenawaran
        ?? d.nominalDiskon
        ?? d.nominalDibebaskan
        ?? ((Number(d.totalKatalog || 0) > 0 && Number(d.kesepakatan || 0) > 0)
          ? (Number(d.totalKatalog) - Number(d.kesepakatan))
          : 0)
      ) || 0;
      return { ...d, _ms: ms, statusOwner, selisih };
    })
    .sort((a, b) => b._ms - a._ms);

  const menunggu = relevan.filter((x) => x.statusOwner !== 'sah' && x.statusOwner !== 'cek_ulang');
  const cekUlang = relevan.filter((x) => x.statusOwner === 'cek_ulang');
  const sah = relevan.filter((x) => x.statusOwner === 'sah');

  return {
    semua: relevan,
    menunggu,
    cekUlang,
    sah,
    totalPerluPerhatian: menunggu.length + cekUlang.length,
    totalPotonganMenunggu: menunggu.reduce((s, x) => s + Math.max(0, x.selisih), 0),
  };
}

export default {
  PROGRAM_GEMILANG_PRO_DEFAULT,
  KODE_ALASAN_HARGA,
  LABEL_KODE_ALASAN,
  JENIS_RADAR_HARGA_KHUSUS,
  tambahHariISO,
  bulatkanKelipatan5000,
  tenorDefaultGemilangPro,
  hitungPaketGemilangPro,
  hitungProrataSesiEnglish,
  validasiPengecualianHarga,
  saringRadarHargaKhusus,
};
