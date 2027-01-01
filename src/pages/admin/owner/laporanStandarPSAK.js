// src/pages/admin/owner/laporanStandarPSAK.js
// ============================================================
// MESIN LAPORAN KEUANGAN STANDAR PSAK EMKM — BIMBEL GEMILANG
// Menyusun 4 Laporan Keuangan Resmi (100% dari transaksi aktual buku besar,
// TANPA biaya estimasi/tebakan dan TANPA penyesuaian fiktif di Laba Rugi):
//   1. Laporan Laba Rugi (Income Statement) dengan Kode Akun (COA) 4xxx–7xxx
//   2. Laporan Neraca (Balance Sheet): Aset = Liabilitas + Ekuitas
//   3. Laporan Arus Kas (Cash Flow): Aktivitas Operasi, Investasi, & Pendanaan
//   4. Laporan Perubahan Modal (Statement of Changes in Equity)
// ============================================================

import { isPenyesuaianSaldo } from '../../../utils/keuanganAudit.js';

const STATUS_SESI_VALID = 'Valid / Sudah Terekap';

// ==================== DAFTAR KODE AKUN (COA) BIMBEL GEMILANG ====================
export const COA = {
  // 4xxx — Pendapatan Usaha
  PENDAFTARAN: { kode: '4101', nama: 'Pendapatan Pendaftaran Siswa Baru', grup: 'PENDAPATAN_USAHA' },
  PERPANJANGAN: { kode: '4102', nama: 'Pendapatan Perpanjangan Paket Belajar', grup: 'PENDAPATAN_USAHA' },
  SPP_CICILAN: { kode: '4103', nama: 'Pendapatan SPP & Cicilan Belajar', grup: 'PENDAPATAN_USAHA' },
  PROGRAM_KHUSUS: { kode: '4104', nama: 'Pendapatan Program Khusus (EC / TSP / Lomba)', grup: 'PENDAPATAN_USAHA' },
  MODUL_KANTIN: { kode: '4105', nama: 'Pendapatan Modul, Seragam, & Kantin', grup: 'PENDAPATAN_USAHA' },

  // 5xxx — Beban Pokok Jasa (HPP)
  HONOR_TENTOR: { kode: '5101', nama: 'Beban Honor Mengajar Tentor (HPP Jasa)', grup: 'HPP' },

  // 6xxx — Beban Operasional
  GAJI_ADMIN: { kode: '6101', nama: 'Beban Gaji Admin & Staf', grup: 'BEBAN_OPS' },
  SEWA_TEMPAT: { kode: '6102', nama: 'Beban Sewa Tempat', grup: 'BEBAN_OPS' },
  LISTRIK_AIR: { kode: '6103', nama: 'Beban Listrik & Air', grup: 'BEBAN_OPS' },
  INTERNET_WIFI: { kode: '6104', nama: 'Beban Internet & WiFi', grup: 'BEBAN_OPS' },
  ATK_MODUL: { kode: '6105', nama: 'Beban Perlengkapan, Modul, & ATK', grup: 'BEBAN_OPS' },
  MARKETING: { kode: '6106', nama: 'Beban Marketing & Promosi', grup: 'BEBAN_OPS' },
  KONSUMSI: { kode: '6107', nama: 'Beban Konsumsi & Operasional Kelas', grup: 'BEBAN_OPS' },
  MAINTENANCE: { kode: '6108', nama: 'Beban Maintenance & Perawatan', grup: 'BEBAN_OPS' },
  ADMIN_BANK: { kode: '6109', nama: 'Beban Administrasi Bank & BI-FAST', grup: 'BEBAN_OPS' },
  OPS_LAINNYA: { kode: '6110', nama: 'Beban Operasional Lainnya', grup: 'BEBAN_OPS' },

  // 7xxx — Pendapatan & Beban Lain-lain (Non-Operasional)
  HIBAH_DONASI: { kode: '7101', nama: 'Pendapatan Hibah / Donasi', grup: 'LAIN_LAIN_MASUK' },
  PENDAPATAN_LAIN: { kode: '7102', nama: 'Pendapatan Denda & Lain-lain Non-Usaha', grup: 'LAIN_LAIN_MASUK' },

  // Non-Laba Rugi (Investasi / Pendanaan / Penyesuaian Historis)
  BELI_ASET: { kode: '1500', nama: 'Pembelian Aset & Inventaris Bimbel', grup: 'INVESTASI_KELUAR' },
  PINJAMAN_KELUAR: { kode: '1220', nama: 'Pemberian Pinjaman / Piutang Pihak Lain', grup: 'INVESTASI_KELUAR' },
  PINJAMAN_MASUK: { kode: '1220', nama: 'Pengembalian Pinjaman / Piutang Pihak Lain', grup: 'INVESTASI_MASUK' },
  MODAL_PEMILIK: { kode: '3100', nama: 'Suntikan Modal Pemilik', grup: 'PENDANAAN_MASUK' },
  PRIVE_PEMILIK: { kode: '3400', nama: 'Prive / Pengambilan Pribadi Pemilik', grup: 'PENDANAAN_KELUAR' },
  PENYESUAIAN_HIST: { kode: '9999', nama: 'Penyesuaian Saldo Historis (Non-Mutasi Riil)', grup: 'PENYESUAIAN' },
};

// Deteksi pola pinjaman/piutang pihak lain (Ibu, Septa, dll.) agar tidak mencemari Laba Rugi
const isTransaksiPinjaman = (l) => {
  const kat = String(l.category || '').toLowerCase();
  const note = String(l.note || '').toLowerCase();
  if (kat.includes('pinjam') || kat.includes('piutang pihak')) return true;
  if (/\b(pinjam|pinjamkan|cicil hutang|bayar pinjaman)\b/.test(note)) return true;
  if (note.includes('septa bayar setngah') || note.includes('septa bayar setengah')) return true;
  return false;
};

// Deteksi pola Prive / Pengambilan Pribadi Pemilik (dikeluarkan dari Laba Rugi -> masuk Perubahan Modal & Pendanaan)
// Catatan: jika kategori sudah eksplisit operasional resmi (Listrik & Air, Operasional Lainnya, dll.),
// kategori resmi diprioritaskan dan TIDAK ditimpa oleh regex catatan lama.
const KATEGORI_OPS_EKSPLISIT = [
  'listrik', 'air', 'internet', 'wifi', 'sewa', 'atk', 'perlengkapan', 'modul',
  'marketing', 'iklan', 'konsumsi', 'snack', 'maintenance', 'service',
  'biaya admin', 'gaji guru', 'gaji admin', 'kolektif', 'kegiatan sosial', 'csr',
  'operasional lainnya', 'pembelian aset', 'inventaris',
];

const isTransaksiPrivePemilik = (l) => {
  const kat = String(l.category || '').toLowerCase();
  const note = String(l.note || '').toLowerCase();
  if (kat.includes('prive') || kat.includes('gaji owner') || kat.includes('ambil profit')) return true;
  if (KATEGORI_OPS_EKSPLISIT.some((k) => kat.includes(k))) return false;
  if (note.includes('(pribadi)') || note.includes('prive')) return true;
  if (/^(uang ke wildan|tf ke wildan|tf wildan|pengeluaran wildan)/.test(note.trim())) return true;
  return false;
};

/**
 * Klasifikasikan 1 baris finance_logs (non-Transfer, non-Cicilan) ke 1 atau 2 pos COA.
 * Mengembalikan array [{ coa, nominal, tipe: 'masuk'|'keluar' }].
 * Khusus Gaji Kolektif yang memuat rincian Honor Tentor + Gaji Admin,
 * otomatis dipecah ke 5101 (HPP) dan 6101 (Beban Gaji Admin) secara akurat.
 */
export const klasifikasikanLogPSAK = (l) => {
  if (!l || l.type === 'Transfer' || l.methodAsli === 'Cicilan') return [];
  const amt = Math.round(Number(l.amount) || 0);
  if (amt <= 0) return [];

  const isMasuk = l.type === 'Pemasukan';
  const kat = String(l.category || '').toLowerCase();
  const note = String(l.note || '').toLowerCase();

  // 1. Penyesuaian saldo historis (bukan mutasi riil) -> tidak pernah masuk Laba Rugi
  if (isPenyesuaianSaldo(l)) {
    return [{ coa: COA.PENYESUAIAN_HIST, nominal: amt, tipe: isMasuk ? 'masuk' : 'keluar' }];
  }

  // 2. Transaksi Pinjaman / Pengembalian Pinjaman -> Aktivitas Investasi / Piutang Pihak Lain
  if (isTransaksiPinjaman(l)) {
    return [{ coa: isMasuk ? COA.PINJAMAN_MASUK : COA.PINJAMAN_KELUAR, nominal: amt, tipe: isMasuk ? 'masuk' : 'keluar' }];
  }

  if (isMasuk) {
    // 3. Suntikan Modal Owner -> Aktivitas Pendanaan / Perubahan Modal
    if (kat.includes('modal owner') || kat.includes('suntikan modal')) {
      return [{ coa: COA.MODAL_PEMILIK, nominal: amt, tipe: 'masuk' }];
    }
    // 4. Hibah / Donasi -> Pendapatan Lain-lain (7101)
    if (kat.includes('hibah') || kat.includes('donasi')) {
      return [{ coa: COA.HIBAH_DONASI, nominal: amt, tipe: 'masuk' }];
    }
    // 5. Pendapatan Usaha Bimbel (4xxx)
    if (kat.includes('perpanjangan')) return [{ coa: COA.PERPANJANGAN, nominal: amt, tipe: 'masuk' }];
    if (kat.includes('pendaftaran')) return [{ coa: COA.PENDAFTARAN, nominal: amt, tipe: 'masuk' }];
    if (kat.includes('spp') || kat.includes('cicilan')) return [{ coa: COA.SPP_CICILAN, nominal: amt, tipe: 'masuk' }];
    if (kat.includes('program khusus') || kat.includes('ec/tsp')) return [{ coa: COA.PROGRAM_KHUSUS, nominal: amt, tipe: 'masuk' }];
    if (kat.includes('modul') || kat.includes('buku') || kat.includes('seragam') || kat.includes('kantin') || kat.includes('snack')) {
      return [{ coa: COA.MODUL_KANTIN, nominal: amt, tipe: 'masuk' }];
    }
    // Bedah kategori "Lainnya" berdasarkan catatan agar lebih transparan
    if (note.includes('biaya pendaftaran') || note.includes('uang pendaftaran') || note.includes('pendaftaran ')) {
      if (note.includes('competition') || note.includes('story telling')) {
        return [{ coa: COA.PROGRAM_KHUSUS, nominal: amt, tipe: 'masuk' }];
      }
      return [{ coa: COA.PENDAFTARAN, nominal: amt, tipe: 'masuk' }];
    }
    if (note.includes('english course') || note.includes('ec ') || note.includes('tsp ') || note.includes('story telling') || note.includes('competition')) {
      return [{ coa: COA.PROGRAM_KHUSUS, nominal: amt, tipe: 'masuk' }];
    }
    if (note.includes('penjualan tinta') || note.includes('jajan') || note.includes('modul')) {
      return [{ coa: COA.MODUL_KANTIN, nominal: amt, tipe: 'masuk' }];
    }
    return [{ coa: COA.PENDAPATAN_LAIN, nominal: amt, tipe: 'masuk' }];
  }

  // ===== PENGELUARAN =====
  // 6. Prive / Pengambilan Pribadi Owner -> Aktivitas Pendanaan & Perubahan Modal (BUKAN beban usaha!)
  if (isTransaksiPrivePemilik(l)) {
    return [{ coa: COA.PRIVE_PEMILIK, nominal: amt, tipe: 'keluar' }];
  }

  // 7. Pembelian Aset Tetap -> Aktivitas Investasi
  if (kat.includes('pembelian aset') || kat.includes('inventaris')) {
    return [{ coa: COA.BELI_ASET, nominal: amt, tipe: 'keluar' }];
  }

  // 8. Gaji Kolektif (pecah otomatis HPP Tentor 5101 vs Beban Gaji Admin 6101!)
  if (kat.includes('kolektif') || (l.includesGajiAdmin && Number(l.totalHonorTentor || 0) > 0 && Number(l.nominalGajiAdmin || 0) > 0)) {
    const porsiTentor = Math.round(Number(l.totalHonorTentor) || 0);
    const porsiAdmin = Math.round(Number(l.nominalGajiAdmin) || 0);
    if (porsiTentor > 0 && porsiAdmin > 0 && porsiTentor + porsiAdmin === amt) {
      return [
        { coa: COA.HONOR_TENTOR, nominal: porsiTentor, tipe: 'keluar' },
        { coa: COA.GAJI_ADMIN, nominal: porsiAdmin, tipe: 'keluar' },
      ];
    }
    return [{ coa: COA.HONOR_TENTOR, nominal: amt, tipe: 'keluar' }];
  }

  // 9. HPP — Honor Tentor (5101)
  if (kat.includes('gaji guru') || kat.includes('tentor') || kat.includes('honor')) {
    return [{ coa: COA.HONOR_TENTOR, nominal: amt, tipe: 'keluar' }];
  }

  // 10. Beban Operasional (6xxx) — seragamkan kategori yg dulu terpecah-pecah
  if (kat.includes('gaji admin')) return [{ coa: COA.GAJI_ADMIN, nominal: amt, tipe: 'keluar' }];
  if (kat.includes('sewa')) return [{ coa: COA.SEWA_TEMPAT, nominal: amt, tipe: 'keluar' }];
  if (kat.includes('listrik') || kat.includes('air')) return [{ coa: COA.LISTRIK_AIR, nominal: amt, tipe: 'keluar' }];
  if (kat.includes('internet') || kat.includes('wifi')) return [{ coa: COA.INTERNET_WIFI, nominal: amt, tipe: 'keluar' }];
  if (kat.includes('atk') || kat.includes('perlengkapan') || kat.includes('modul')) return [{ coa: COA.ATK_MODUL, nominal: amt, tipe: 'keluar' }];
  if (kat.includes('marketing') || kat.includes('iklan')) return [{ coa: COA.MARKETING, nominal: amt, tipe: 'keluar' }];
  if (kat.includes('konsumsi') || kat.includes('snack') || note.includes('kulakan jajan')) return [{ coa: COA.KONSUMSI, nominal: amt, tipe: 'keluar' }];
  if (kat.includes('maintenance') || kat.includes('service') || note.includes('service ac')) return [{ coa: COA.MAINTENANCE, nominal: amt, tipe: 'keluar' }];
  if (kat.includes('biaya admin')) return [{ coa: COA.ADMIN_BANK, nominal: amt, tipe: 'keluar' }];

  return [{ coa: COA.OPS_LAINNYA, nominal: amt, tipe: 'keluar' }];
};

const tambahKeMap = (map, coa, nilai) => {
  const key = `${coa.kode}|${coa.nama}`;
  const prev = map.get(key) || { kode: coa.kode, nama: coa.nama, jumlah: 0 };
  prev.jumlah += nilai;
  map.set(key, prev);
};

const urutMap = (map) => [...map.values()].filter((x) => x.jumlah !== 0).sort((a, b) => a.kode.localeCompare(b.kode));

/**
 * Bangun 4 Laporan Keuangan Standar PSAK EMKM dari data aktual:
 *   1. labaRugi (Periode terpilih)
 *   2. neraca (Per tanggalAcuan)
 *   3. arusKas (3 Aktivitas: Operasi, Investasi, Pendanaan + Penyesuaian Historis)
 *   4. perubahanModal (Modal Awal + Suntikan Modal + Laba Bersih - Prive = Modal Akhir)
 */
export const bangunLaporanPSAK = ({
  logs = [],
  teacherLogs = [],
  settings = {},
  saldoPerAcuan,
  siswaInfo,
  tagihanInfo,
  bulanKeys = null,
  tanggalAcuan = '',
}) => {
  const setBulan = bulanKeys ? new Set(bulanKeys) : null;
  const tahun = String(tanggalAcuan || '').slice(0, 4);
  const awalPeriode = (bulanKeys && bulanKeys.length > 0) ? `${bulanKeys[0]}-01` : `${tahun}-01-01`;

  // Filter log dalam periode (untuk Laba Rugi, Arus Kas 3 Aktivitas, Perubahan Modal)
  const logsPeriode = logs.filter((l) => {
    if (!setBulan) return true;
    return setBulan.has(String(l.date || '').slice(0, 7));
  });

  // Filter log sampai tanggalAcuan (untuk Neraca kumulatif: Piutang Pinjaman, Pembelian Aset, Prive kumulatif)
  const logsSampaiAcuan = logs.filter((l) => !tanggalAcuan || !l.date || l.date <= tanggalAcuan);
  const logsSebelumPeriode = logs.filter((l) => l.date && l.date < awalPeriode);

  // ==================== 1. LAPORAN LABA RUGI & ARUS KAS 3 AKTIVITAS (PERIODE) ====================
  const mapPendapatanUsaha = new Map();
  const mapHpp = new Map();
  const mapBebanOps = new Map();
  const mapPendapatanLain = new Map();

  let invBeliAset = 0;
  let invPinjamanKeluar = 0;
  let invPinjamanMasuk = 0;
  let pendModalMasuk = 0;
  let pendPriveKeluar = 0;
  let penyesuaianMasuk = 0;
  let penyesuaianKeluar = 0;

  for (const l of logsPeriode) {
    const posList = klasifikasikanLogPSAK(l);
    for (const { coa, nominal, tipe } of posList) {
      if (coa.grup === 'PENDAPATAN_USAHA') tambahKeMap(mapPendapatanUsaha, coa, nominal);
      else if (coa.grup === 'HPP') tambahKeMap(mapHpp, coa, nominal);
      else if (coa.grup === 'BEBAN_OPS') tambahKeMap(mapBebanOps, coa, nominal);
      else if (coa.grup === 'LAIN_LAIN_MASUK') tambahKeMap(mapPendapatanLain, coa, nominal);
      else if (coa.kode === COA.BELI_ASET.kode) invBeliAset += nominal;
      else if (coa.grup === 'INVESTASI_KELUAR') invPinjamanKeluar += nominal;
      else if (coa.grup === 'INVESTASI_MASUK') invPinjamanMasuk += nominal;
      else if (coa.grup === 'PENDANAAN_MASUK') pendModalMasuk += nominal;
      else if (coa.grup === 'PENDANAAN_KELUAR') pendPriveKeluar += nominal;
      else if (coa.grup === 'PENYESUAIAN') {
        if (tipe === 'masuk') penyesuaianMasuk += nominal;
        else penyesuaianKeluar += nominal;
      }
    }
  }

  const pendapatanUsaha = urutMap(mapPendapatanUsaha);
  const totalPendapatanUsaha = pendapatanUsaha.reduce((s, x) => s + x.jumlah, 0);

  const hpp = urutMap(mapHpp);
  const totalHpp = hpp.reduce((s, x) => s + x.jumlah, 0);
  const labaKotor = totalPendapatanUsaha - totalHpp;

  const bebanOperasional = urutMap(mapBebanOps);
  const totalBebanOperasional = bebanOperasional.reduce((s, x) => s + x.jumlah, 0);
  const labaOperasional = labaKotor - totalBebanOperasional;

  const pendapatanLain = urutMap(mapPendapatanLain);
  const totalPendapatanLain = pendapatanLain.reduce((s, x) => s + x.jumlah, 0);

  const labaBersih = labaOperasional + totalPendapatanLain;

  // ==================== 2. ARUS KAS 3 AKTIVITAS (PSAK EMKM) ====================
  // Hitung saldo awal periode dari log sebelum awalPeriode (menggunakan rumus saldo eksak)
  const hitungNettoKas = (arr) => arr.reduce((s, l) => {
    if (l.type === 'Transfer' || l.methodAsli === 'Cicilan') return s;
    const a = Math.round(Number(l.amount) || 0);
    return s + (l.type === 'Pemasukan' ? a : -a);
  }, 0);

  const saldoAwalKas = hitungNettoKas(logsSebelumPeriode);
  const arusKasOperasiMasuk = totalPendapatanUsaha + totalPendapatanLain;
  const arusKasOperasiKeluar = totalHpp + totalBebanOperasional;
  const arusKasOperasiNetto = arusKasOperasiMasuk - arusKasOperasiKeluar;

  const arusKasInvestasiNetto = invPinjamanMasuk - invPinjamanKeluar - invBeliAset;
  const arusKasPendanaanNetto = pendModalMasuk - pendPriveKeluar;
  const penyesuaianHistorisNetto = penyesuaianMasuk - penyesuaianKeluar;

  const kenaikanKasPeriode = arusKasOperasiNetto + arusKasInvestasiNetto + arusKasPendanaanNetto + penyesuaianHistorisNetto;
  const saldoAkhirKasPeriode = saldoAwalKas + kenaikanKasPeriode;

  // ==================== 3. NERACA (POSISI KEUANGAN PER TANGGAL ACUAN) ====================
  // Piutang pinjaman pihak lain kumulatif s.d. tanggalAcuan (pinjaman keluar - pengembalian pinjaman)
  let kumulatifPinjamanKeluar = 0;
  let kumulatifPinjamanMasuk = 0;
  let kumulatifBeliAset = 0;
  let kumulatifModal = 0;
  let kumulatifPrive = 0;

  for (const l of logsSampaiAcuan) {
    for (const { coa, nominal } of klasifikasikanLogPSAK(l)) {
      if (coa.kode === COA.BELI_ASET.kode) kumulatifBeliAset += nominal;
      else if (coa.grup === 'INVESTASI_KELUAR') kumulatifPinjamanKeluar += nominal;
      else if (coa.grup === 'INVESTASI_MASUK') kumulatifPinjamanMasuk += nominal;
      else if (coa.grup === 'PENDANAAN_MASUK') kumulatifModal += nominal;
      else if (coa.grup === 'PENDANAAN_KELUAR') kumulatifPrive += nominal;
    }
  }

  const piutangPinjamanPihakLain = Math.max(0, kumulatifPinjamanKeluar - kumulatifPinjamanMasuk);
  const asetTetapDariSettings = (settings?.assets || []).reduce((s, a) => s + (parseInt(a.purchasePrice, 10) || 0), 0);
  const asetTetapBruto = asetTetapDariSettings > 0 ? asetTetapDariSettings : kumulatifBeliAset;

  // Utang honor tentor yang sudah disetujui admin tapi belum dibayar (sampai tanggalAcuan).
  // Fitur statusDibayar='Lunas' baru mulai berjalan November 2026 (sesi Jan–Okt 2026
  // sudah dibayarkan secara manual & tercatat di finance_logs, sehingga tidak boleh
  // dihitung ulang sebagai utang honor aktif).
  const MULAI_PELACAKAN_LUNAS = '2026-11-01';
  const utangHonorTentor = (teacherLogs || []).reduce((s, t) => {
    if (t.statusDibayar === 'Lunas') return s;
    if (t.status !== STATUS_SESI_VALID) return s;
    if (!t.tanggal || t.tanggal < MULAI_PELACAKAN_LUNAS) return s;
    if (tanggalAcuan && t.tanggal > tanggalAcuan) return s;
    return s + (Number(t.nominal) || 0);
  }, 0);

  const asetLancar = {
    kasAdmin: saldoPerAcuan?.kasAdmin ?? 0,
    kasOwner: saldoPerAcuan?.kasOwner ?? 0,
    bankBSI: saldoPerAcuan?.bankBSI ?? 0,
    bankBCA: saldoPerAcuan?.bankBCA ?? 0,
    tanpaMetode: saldoPerAcuan?.tanpaMetode ?? 0,
    totalKasBank: saldoPerAcuan?.total ?? 0,
    piutangSiswa: siswaInfo?.totalPiutang ?? 0,
    piutangPinjaman: piutangPinjamanPihakLain,
  };
  const totalAsetLancar = asetLancar.totalKasBank + asetLancar.piutangSiswa + asetLancar.piutangPinjaman;
  const totalAsetTetap = asetTetapBruto;
  const totalAset = totalAsetLancar + totalAsetTetap;

  const liabilitasLancar = {
    titipanSiswa: siswaInfo?.totalKewajiban ?? 0, // Pendapatan Diterima di Muka (rumus PSAK yg sudah benar!)
    utangHonorTentor,
  };
  const totalLiabilitas = liabilitasLancar.titipanSiswa + liabilitasLancar.utangHonorTentor;

  const totalEkuitas = totalAset - totalLiabilitas;

  // ==================== 4. LAPORAN PERUBAHAN MODAL ====================
  // Identitas akuntansi:
  //   Modal Akhir (totalEkuitas) = Modal Awal (0 jika belum dicatat) + Suntikan Modal
  //   + Laba Bersih - Prive + Penyesuaian Akrual & Rekonsiliasi Historis
  //   (Piutang Siswa + Piutang/Kewajiban non-kas: +PiutangSiswa - Titipan - UtangHonor + PenyesuaianHistorisNetto)
  const modalAwalTercatat = saldoAwalKas;
  const penyesuaianAkrualDanHistoris = totalEkuitas - (modalAwalTercatat + pendModalMasuk + labaBersih - pendPriveKeluar);
  const perubahanBersihModal = pendModalMasuk + labaBersih - pendPriveKeluar + penyesuaianAkrualDanHistoris;

  return {
    labaRugi: {
      pendapatanUsaha,
      totalPendapatanUsaha,
      hpp,
      totalHpp,
      labaKotor,
      bebanOperasional,
      totalBebanOperasional,
      labaOperasional,
      pendapatanLain,
      totalPendapatanLain,
      labaBersih,
      marginKotorPersen: totalPendapatanUsaha > 0 ? Math.round((labaKotor / totalPendapatanUsaha) * 100) : 0,
      marginBersihPersen: totalPendapatanUsaha > 0 ? Math.round((labaBersih / totalPendapatanUsaha) * 100) : 0,
    },
    neraca: {
      tanggalAcuan,
      asetLancar,
      totalAsetLancar,
      asetTetap: { inventaris: asetTetapBruto, akumulasiPenyusutan: 0, total: totalAsetTetap },
      totalAsetTetap,
      totalAset,
      liabilitasLancar,
      totalLiabilitas,
      ekuitas: {
        modalAwal: modalAwalTercatat,
        penyesuaianAkrualDanHistoris,
        modalDanLabaDitahanAwal: modalAwalTercatat + penyesuaianAkrualDanHistoris,
        suntikanModalPeriode: pendModalMasuk,
        labaTahunBerjalan: labaBersih,
        privePeriode: pendPriveKeluar,
        totalEkuitas,
      },
      totalLiabilitasDanEkuitas: totalLiabilitas + totalEkuitas,
      kumulatifModal,
      kumulatifPrive,
      memoKomitmenCicilan: tagihanInfo?.belumDiterima ?? 0,
      memoJumlahJadwalCicilan: tagihanInfo?.jumlahJadwal ?? 0,
    },
    arusKas: {
      saldoAwalKas,
      operasi: {
        masuk: arusKasOperasiMasuk,
        keluar: arusKasOperasiKeluar,
        netto: arusKasOperasiNetto,
        rincianMasuk: [...pendapatanUsaha, ...pendapatanLain],
        rincianKeluar: [...hpp, ...bebanOperasional],
      },
      investasi: {
        pembelianAset: invBeliAset,
        pinjamanKeluar: invPinjamanKeluar,
        pinjamanMasuk: invPinjamanMasuk,
        netto: arusKasInvestasiNetto,
      },
      pendanaan: {
        suntikanModal: pendModalMasuk,
        privePemilik: pendPriveKeluar,
        netto: arusKasPendanaanNetto,
      },
      penyesuaianHistoris: {
        masuk: penyesuaianMasuk,
        keluar: penyesuaianKeluar,
        netto: penyesuaianHistorisNetto,
      },
      kenaikanKas: kenaikanKasPeriode,
      saldoAkhirKas: saldoAkhirKasPeriode,
    },
    perubahanModal: {
      modalAwal: modalAwalTercatat,
      penyesuaianAkrualDanHistoris,
      modalDanLabaDitahanAwal: modalAwalTercatat + penyesuaianAkrualDanHistoris,
      suntikanModal: pendModalMasuk,
      labaBersih,
      privePemilik: pendPriveKeluar,
      perubahanBersih: perubahanBersihModal,
      modalAkhir: totalEkuitas,
    },
  };
};
