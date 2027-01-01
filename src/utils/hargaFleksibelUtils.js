// src/utils/hargaFleksibelUtils.js
// ============================================================
// SISTEM HARGA FLEKSIBEL TERKONTROL (TAHAP 3 — 2027)
// Menjawab realitas operasional Bimbel Gemilang (siswa masuk kapan saja,
// kelas 6/9/12 mepet TKA, kepotong libur semester, English Course masuk
// tengah bulan seperti kasus Arjuna) TANPA mengorbankan kontrol keuangan:
//   1. Prorata Mingguan (Reguler/Privat/TKA): (tarifBulanan / 4) × minggu,
//      dibulatkan rapi ke kelipatan Rp 5.000.
//   2. Prorata per Sesi (English Course 8x/bln): (tarifBulanan / 8) × sesi,
//      menyimpan totalSesiCustom agar kuota tracker klop (mis. 0/5 sesi).
//   3. Kode Alasan Baku Wajib setiap kali harga deal ≠ harga katalog
//      (diskon, prorata, atau bebas biaya daftar) -> otomatis masuk
//      Radar Konfirmasi Harga Khusus di Portal Owner.
// Semua fungsi MURNI & teruji (tests/hargaFleksibelUtils.test.mjs).
// ============================================================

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

/**
 * Prorata Mingguan (Reguler / Privat / Intensif jelang TKA atau kepotong libur).
 * Rumus: (hargaBulanan / 4) × jumlahMinggu, dibulatkan ke kelipatan Rp 5.000.
 */
export function hitungProrataMingguan({
  hargaBulanan = 0,
  jumlahMinggu = 1,
  tanggalMulai = '',
} = {}) {
  const tarif = Math.max(0, Math.round(Number(hargaBulanan) || 0));
  const minggu = Math.max(1, Math.min(52, Math.floor(Number(jumlahMinggu) || 0)));
  const mentah = (tarif / 4) * minggu;
  const nominalProrata = bulatkanKelipatan5000(mentah);
  const tanggalSelesai = tambahHariISO(tanggalMulai, minggu * 7);
  return {
    mode: 'prorata_mingguan',
    hargaBulanan: tarif,
    jumlahMinggu: minggu,
    tarifPerMinggu: Math.round(tarif / 4),
    nominalProrata,
    tanggalMulai: isTanggalISO(tanggalMulai) ? String(tanggalMulai).slice(0, 10) : '',
    tanggalSelesai,
    durasiBulanSetara: Math.max(1, Math.ceil(minggu / 4)),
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
 * Validasi pengecualian harga: setiap kali harga deal != harga katalog,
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
      error: 'Harga berbeda dari katalog standar — WAJIB pilih Kategori Alasan terlebih dahulu (jejak audit Owner).',
    };
  }
  const catBersih = String(catatan || '').trim();
  if (catBersih.length < 4) {
    return {
      ok: false,
      error: 'WAJIB isi catatan singkat (minimal 4 karakter) untuk menjelaskan alasan diskon/harga khusus kepada Owner.',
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
  KODE_ALASAN_HARGA,
  LABEL_KODE_ALASAN,
  JENIS_RADAR_HARGA_KHUSUS,
  tambahHariISO,
  bulatkanKelipatan5000,
  hitungProrataMingguan,
  hitungProrataSesiEnglish,
  validasiPengecualianHarga,
  saringRadarHargaKhusus,
};
