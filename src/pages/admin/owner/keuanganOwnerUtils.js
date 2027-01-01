// src/pages/admin/owner/keuanganOwnerUtils.js
// 🔥 MODUL BARU: semua perhitungan keuangan Portal Owner dikumpulkan di
// sini sebagai fungsi murni (pure functions) -- biar angka di tab
// "Posisi Real-time", "Semua Transaksi", "Analisis", dan "Neraca"
// DIJAMIN konsisten satu sama lain (satu sumber kebenaran), dan biar
// gampang dipakai ulang oleh pembuat laporan PDF/Excel.
//
// Aturan main yang DIPERTAHANKAN dari perbaikan bug saldo kembar (PR #89):
// - Pemasukan method 'Cicilan' = KOMITMEN perpanjangan yang uangnya
//   BELUM diterima -> TIDAK pernah dihitung sebagai kas. Tiap cicilan
//   yang beneran dibayar nanti dicatat lagi sebagai Pemasukan
//   Tunai/Transfer, dan itulah yang masuk kas.
// - Method kosong/aneh (data lama) masuk ember "tanpaMetode" -- tetap
//   dihitung ke total kas tapi ditampilkan TERPISAH.
// - Semua tanggal memakai waktu LOKAL perangkat (WIB), bukan UTC.

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { rekeningBankDariLog } from '../../../utils/kanalUang';
import { bangunLaporanPSAK } from './laporanStandarPSAK';

// ==================== HELPERS TANGGAL & FORMAT ====================

export const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const NAMA_BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// 🔥 BARU (pembagian kewenangan admin vs owner, 2026-10-01):
// status validasi sesi mengajar. Dipakai bersama oleh halaman kerja admin
// (Sesi & Validasi Guru) dan panel bayar owner, supaya kedua sisi tidak
// menulis string yang berbeda dan diam-diam tidak cocok.
export const STATUS_SESI_VALID = 'Valid / Sudah Terekap';
export const STATUS_SESI_MENUNGGU = 'Menunggu Validasi';

// 🔥 BARU: jendela bayar honor -- 7 hari terakhir bulan berjalan.
// Keputusan owner: admin memvalidasi sesi sepanjang bulan, lalu di minggu
// terakhir bulan menu "Bayar Tentor" muncul untuk owner. Fungsi ini murni
// (input tanggal string) supaya bisa diuji -- lihat tests/keuangan.test.mjs.
export const jumlahHariPadaBulan = (tahun, bulan1Based) =>
  new Date(tahun, bulan1Based, 0).getDate();

export const isJendelaBayar = (tanggalStr) => {
  const [y, m, d] = String(tanggalStr || '').split('-').map((v) => parseInt(v, 10));
  if (!y || !m || !d) return false;
  const akhir = jumlahHariPadaBulan(y, m);
  // 🔥 Tanggal yang TIDAK ADA di kalender (mis. 2026-02-30) ditolak, bukan
  // ditebak. Tanpa penjaga ini, string rusak justru lolos sebagai "jendela
  // bayar" karena nilainya besar -- ditemukan oleh tests/keuangan.test.mjs.
  if (m < 1 || m > 12 || d < 1 || d > akhir) return false;
  return d >= akhir - 6; // 7 hari terakhir, termasuk tanggal akhir bulan
};

export const tanggalLokalHariIni = () => keyTanggalDariDate(new Date());

export const keyTanggalDariDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const keyBulanDariDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const keyBulanIni = () => keyBulanDariDate(new Date());

export const namaBulanDariKey = (key) => {
  const [y, m] = String(key || '').split('-');
  const idx = parseInt(m, 10) - 1;
  // 🔥 FIX BUG (ditemukan tests/keuangan.test.mjs): penjaga lama hanya
  // menguji `idx < 0 || idx > 11`. Untuk key kosong/null, parseInt
  // menghasilkan NaN, dan NaN < 0 maupun NaN > 11 dua-duanya FALSE, jadi
  // penjaganya lolos dan fungsi mengembalikan `${NAMA_BULAN[NaN]} ${y}`
  // = "undefined " -- teks itu yang muncul di label grafik/laporan owner.
  if (!Number.isInteger(idx) || idx < 0 || idx > 11) return key || '-';
  return `${NAMA_BULAN[idx]} ${y}`;
};

export const tambahHari = (tanggalStr, n) => {
  const d = new Date(`${tanggalStr}T00:00:00`);
  d.setDate(d.getDate() + n);
  return keyTanggalDariDate(d);
};

// 🔥 DISATUKAN (2026-10-05) ke src/utils/uangTeks.js. Sebelumnya berkas
// ini dan src/utils/kwitansi.js masing-masing punya formatter rupiah
// sendiri yang TIDAK SEPAKAT: di sini Math.round (membulatkan), di sana
// parseInt (memotong). Nominal pecahan -- yang nyata muncul dari
// amortisasi paket dan perhitungan laba -- tercetak beda antara layar
// owner dan kwitansi resmi: rp(250000.6) = "Rp 250.000" sementara
// rpFmt(250000.6) = "Rp 250.001". Sekarang satu sumber.
//
// Perilaku yang diandalkan test TIDAK BERUBAH: rpFmt(null) = "Rp 0",
// rpFmt(1500.6) = "Rp 1.501", angkaFmt(undefined) = "0"
// (tests/keuangan.test.mjs:579). Yang berubah hanya nominal tak-hingga:
// dulu "Rp ∞" (bisa ikut tercetak ke PDF owner), sekarang ditolak.
export { rpFmt, angkaFmt };
// Diimpor sebagai binding lokal juga, BUKAN `export ... from`: berkas ini
// masih memanggil angkaFmt/rpFmt di dalamnya (mis. `const fmt = (n) =>
// angkaFmt(n)` di pembangun PDF), dan `export ... from` tidak membuat nama
// yang bisa dipakai di berkas ini sendiri.
import { rpFmt, angkaFmt } from '../../../utils/uangTeks.js';

export const formatWaktu = (ms) => {
  if (!ms) return '-';
  const d = new Date(ms);
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

// Daftar bulan 'YYYY-MM' untuk satu tahun. Kalau tahunnya tahun berjalan,
// berhenti di bulan sekarang -- bulan depan belum terjadi, gak boleh
// ikut dihitung (apalagi pendapatan akrual yang memproyeksikan jasa).
export const daftarBulanTahun = (tahun, batasKey = null) => {
  const keys = [];
  for (let m = 1; m <= 12; m++) {
    const k = `${tahun}-${String(m).padStart(2, '0')}`;
    if (batasKey && k > batasKey) break;
    keys.push(k);
  }
  return keys;
};

// 12 bulan terakhir berurutan (termasuk bulan berjalan).
export const daftar12BulanTerakhir = (sampaiKey) => {
  const [y, m] = String(sampaiKey).split('-').map(v => parseInt(v, 10));
  const keys = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    keys.push(keyBulanDariDate(d));
  }
  return keys;
};

// ==================== NORMALISASI DATA FIRESTORE ====================

// Buka data dari berbagai bentuk: doc Firestore (data = fungsi),
// objek {id, data}, atau objek data polos -- biar aman dipakai di mana saja.
const bukaData = (d) => {
  if (typeof d?.data === 'function') return d.data();
  if (d?.data && typeof d.data === 'object') return d.data;
  return d || {};
};

// 🔥 UPGRADE (modul kanal & rekonsiliasi): type sekarang punya TIGA
// nilai sah: 'Pemasukan', 'Pengeluaran', dan 'Transfer' (setor kas
// antar kanal -- BUKAN pemasukan/pengeluaran, tidak boleh masuk total
// omzet/belanja). Field baru ikut dinormalisasi: kanal (pintu uang),
// kanalDari/kanalKe (buat setoran), noKwitansi, refTransfer, buktiUrl,
// statusRekonsiliasi, setoranId, teacherId, periodeHonor.
export const normalisasiLog = (d) => {
  const data = bukaData(d);
  const methodAsli = data.method || '';
  const type = data.type === 'Pemasukan' ? 'Pemasukan'
    : data.type === 'Transfer' ? 'Transfer' : 'Pengeluaran';
  return {
    id: d.id || '',
    type,
    date: typeof data.date === 'string' ? data.date : '',
    category: data.category || 'Lainnya',
    amount: parseInt(data.amount || 0) || 0,
    methodAsli,
    // Ember tampilan: cuma 3 metode resmi + 'Lainnya' buat data lama.
    method: ['Tunai', 'Transfer', 'Cicilan'].includes(methodAsli) ? methodAsli : 'Lainnya',
    note: data.note || '',
    namaSiswa: data.namaSiswa || '',
    studentId: data.studentId || '',
    createdAtMs: data.createdAt?.toMillis?.() || (typeof data.createdAt === 'number' ? data.createdAt : 0),
    // Kanal uang: eksplisit kalau ada, kalau tidak diturunkan dari method.
    kanal: data.kanal || (methodAsli === 'Tunai' ? 'kasAdmin'
      : methodAsli === 'Transfer' ? 'bankBimbel'
      : methodAsli === 'Cicilan' ? '' : 'tanpaMetode'),
    kanalDari: data.kanalDari || '',
    kanalKe: data.kanalKe || '',
    rekeningBank: data.rekeningBank || '',
    rekeningBankDari: data.rekeningBankDari || '',
    rekeningBankKe: data.rekeningBankKe || '',
    rekonsiliasiBatchId: data.rekonsiliasiBatchId || '',
    noKwitansi: data.noKwitansi || '',
    refTransfer: data.refTransfer || '',
    buktiUrl: data.buktiUrl || '',
    statusRekonsiliasi: data.statusRekonsiliasi || '',
    statusAudit: data.statusAudit || (data.statusRekonsiliasi === 'cocok' ? 'cocok' : ''),
    setoranId: data.setoranId || '',
    durasiTambah: data.durasiTambah || 0,
    teacherId: data.teacherId || '',
    periodeHonor: data.periodeHonor || '',
    rincianGaji: Array.isArray(data.rincianGaji) ? data.rincianGaji : [],
    perantaraBank: data.perantaraBank || '',
    includesGajiAdmin: data.includesGajiAdmin === true,
    totalHonorTentor: parseInt(data.totalHonorTentor || 0, 10) || 0,
    nominalGajiAdmin: parseInt(data.nominalGajiAdmin || 0, 10) || 0,
    biayaAdminTransfer: parseInt(data.biayaAdminTransfer || 0, 10) || 0,
  };
};

export const normalisasiStudent = (d) => ({ id: d.id, ...bukaData(d) });

export const normalisasiTagihan = (d) => ({ id: d.id, ...bukaData(d) });

// 🔥 UPGRADE (modul honor tentor otomatis): dulu cuma tanggal+nominal
// yang dipertahankan -- panel honor owner butuh identitas guru & status
// pembayaran per sesi. Field lama tetap ada, jadi konsumen lama
// (hppBulan, labaRugiAkrual) tidak berubah perilakunya.
export const normalisasiTeacherLog = (d) => {
  const data = bukaData(d);
  return {
    id: d.id || '',
    tanggal: String(data.tanggal || '').split(' ')[0],
    nominal: parseInt(data.nominal || 0) || 0,
    teacherId: data.teacherId || '',
    namaGuru: data.namaGuru || 'Tanpa Nama',
    program: data.program || '',
    kegiatan: data.kegiatan || '',
    status: data.status || '',
    statusDibayar: data.statusDibayar || '',
    tanggalDibayar: data.tanggalDibayar || '',
    idPembayaran: data.idPembayaran || '',
    // 🔥 BARU (pengawal kecurangan 2026-10-01): field forensik untuk
    // deteksi kejanggalan & penelusuran persekongkolan. Semuanya opsional
    // (data lama tidak mempunyainya) dan konsumen lama mengabaikannya.
    waktu: String(data.waktu || ''),
    jadwalId: data.jadwalId || '',
    siswaHadir: Number.isFinite(data.siswaHadir) ? data.siswaHadir : null,
    durasiJam: Number.isFinite(data.durasiJam) ? data.durasiJam : null,
    createdAtMs: data.createdAt?.toMillis?.()
      || (typeof data.createdAt === 'number' ? data.createdAt : 0),
    nominalDisesuaikan: data.nominalDisesuaikan === true,
    nominalDisesuaikanOleh: data.nominalDisesuaikanOleh || '',
    nominalSebelumnya: Number.isFinite(data.nominalSebelumnya) ? data.nominalSebelumnya : null,
    divalidasiOleh: data.divalidasiOleh || '',
    divalidasiOlehNama: data.divalidasiOlehNama || '',
    divalidasiPada: data.divalidasiPada || '',
  };
};

// ============================================================
// 🔥 PENGAWAL KECURANGAN (2026-10-01)
// ============================================================
// Pembagian kewenangan memberi admin kendali validasi sesi & nominal.
// Pertanyaan owner: "menimbulkan kecurangan tidak? contoh admin
// bersekongkol dengan tentor?" Jawabannya: risikonya ADA, jadi sistem
// harus membuat kecurangan SULIT DISEMBUNYIKAN, bukan berharap tidak
// terjadi. Detektor ini menandai sesi yang polanya janggal supaya:
//   - admin melihatnya SEBELUM menyetujui (tidak bisa pura-pura tidak
//     tahu ada bendera),
//   - owner melihatnya SEBELUM membayar (bendera ikut ke panel bayar),
//   - keduanya terekam, jadi keputusan menyetujui/membayar sesi
//     berbendera adalah keputusan yang bisa dimintai pertanggungjawaban.
// Ini deteksi, bukan vonis: sesi sah bisa saja berbendera (mis. kelas
// benar-benar nol hadir karena siswa sakit serentak). Karena itu bendera
// tidak memblokir -- ia menerangi.
// ============================================================

export const LABEL_KEJANGGALAN = {
  DUPLIKAT_ABSEN: 'terindikasi absen ganda (2x absen)',
  NOL_HADIR: '0 siswa hadir',
  TANPA_JADWAL: 'tanpa rujukan jadwal',
  TANGGAL_DEPAN: 'tanggal di masa depan',
  JAM_TAK_WAJAR: 'jam tidak wajar',
  TUMPANG_TINDIH: 'tumpang tindih sesi lain',
  NOMINAL_MANUAL: 'nominal disesuaikan manual',
  VALIDASI_INSTAN: 'divalidasi <10 menit setelah dibuat',
};

// Waktu tersimpan sebagai hasil toLocaleTimeString() -- di id-ID bentuknya
// "12.34.56" (titik), di lingkungan lain bisa "12:34:56" atau format AM/PM ("2:58:51 PM"). Terima semuanya.
export const parseJamMenit = (waktuStr) => {
  if (!waktuStr) return null;
  const s = String(waktuStr).trim();
  const isPM = /pm/i.test(s);
  const isAM = /am/i.test(s);
  const m = s.match(/(\d{1,2})[.:](\d{2})/);
  if (!m) return null;
  let jam = parseInt(m[1], 10);
  const menit = parseInt(m[2], 10);
  if (isPM && jam < 12) jam += 12;
  else if (isAM && jam === 12) jam = 0;
  if (jam > 23 || menit > 59) return null;
  return { jam, menit, totalMenit: jam * 60 + menit };
};

/**
 * Kejanggalan satu sesi (tanpa membandingkan antar sesi).
 * @param {object} log  teacher_logs ternormalisasi
 * @param {string} hariIniStr  'YYYY-MM-DD' -- disuntik supaya bisa diuji
 * @returns {string[]} kode kejanggalan
 */
export const deteksiKejanggalanSesi = (log, hariIniStr) => {
  const b = [];
  if (!log) return b;
  if (log.siswaHadir === 0) b.push('NOL_HADIR');
  if (!log.jadwalId) b.push('TANPA_JADWAL');
  if (log.tanggal && hariIniStr && log.tanggal > hariIniStr) b.push('TANGGAL_DEPAN');
  const jm = parseJamMenit(log.waktu);
  if (jm && (jm.jam < 5 || jm.jam >= 23)) b.push('JAM_TAK_WAJAR');
  if (log.nominalDisesuaikan) b.push('NOMINAL_MANUAL');
  // Validasi yang terjadi hampir seketika setelah sesi dicatat patut
  // dilihat: validasi seharusnya memeriksa bukti, bukan ikut-ikutan.
  if (log.divalidasiPada && log.createdAtMs) {
    const msValidasi = new Date(log.divalidasiPada).getTime();
    if (!Number.isNaN(msValidasi) && msValidasi - log.createdAtMs >= 0
      && msValidasi - log.createdAtMs < 10 * 60 * 1000) {
      b.push('VALIDASI_INSTAN');
    }
  }
  return b;
};

/**
 * Tumpang tindih: guru yang sama, tanggal yang sama, rentang waktu
 * bersinggungan. Satu orang tidak bisa mengajar dua kelas sekaligus --
 * ini bendera terkuat untuk sesi titipan.
 * @returns {Set<string>} id log yang bertumpang tindih
 */
export const deteksiTumpangTindih = (logs) => {
  const kena = new Set();
  const perGuru = new Map();
  for (const l of logs || []) {
    if (!l || !l.tanggal) continue;
    const jm = parseJamMenit(l.waktu);
    if (!jm) continue;
    const durasiMenit = Math.round((Number(l.durasiJam) || 0) * 60) || 60;
    const kunci = `${l.teacherId || l.namaGuru}|${l.tanggal}`;
    const rentang = { id: l.id, mulai: jm.totalMenit, selesai: jm.totalMenit + durasiMenit };
    const daftar = perGuru.get(kunci) || [];
    for (const r of daftar) {
      if (rentang.mulai < r.selesai && r.mulai < rentang.selesai) {
        kena.add(rentang.id);
        kena.add(r.id);
      }
    }
    daftar.push(rentang);
    perGuru.set(kunci, daftar);
  }
  return kena;
};

/**
 * Deteksi Sesi Ganda / Duplikat (misal tentor salah absen 2 kali):
 * - Rujukan jadwal yang sama (jadwalId sama) untuk guru & tanggal yang sama
 * - Kelas & program yang sama untuk guru & tanggal yang sama dalam selang waktu <= 90 menit
 * @returns {Map<string, string>} map id log -> alasan kejanggalan duplikat
 */
export const deteksiDuplikatSesi = (logs) => {
  const duplikatMap = new Map();
  const perJadwal = new Map();
  const perGuruTgl = new Map();

  for (const l of logs || []) {
    if (!l || !l.id || !l.tanggal) continue;
    // Sesi yang sudah divalidasi admin sebagai sah (mis. sesi 1 jam berurutan) tidak lagi ditandai absen ganda
    if (l.duplikatTervalidasi === true) continue;
    const tgl = String(l.tanggal).split(' ')[0];
    const guru = String(l.teacherId || l.namaGuru || '').trim().toLowerCase();

    // 1. Cek jadwalId yang sama
    if (l.jadwalId) {
      const kJadwal = `${guru}|${tgl}|${l.jadwalId}`;
      if (!perJadwal.has(kJadwal)) perJadwal.set(kJadwal, []);
      perJadwal.get(kJadwal).push(l);
    }

    // 2. Cek kelas & guru & tanggal
    const kls = String(l.kelasNama || l.tipeKelas || l.program || '').trim().toLowerCase();
    const kGuru = `${guru}|${tgl}|${kls}`;
    if (!perGuruTgl.has(kGuru)) perGuruTgl.set(kGuru, []);
    perGuruTgl.get(kGuru).push(l);
  }

  // 1. Jadwal sama persis lebih dari 1 kali
  for (const [, grup] of perJadwal.entries()) {
    if (grup.length > 1) {
      for (const log of grup) {
        duplikatMap.set(log.id, `Absen Ganda: ${grup.length} sesi tercatat pada jadwal yang sama`);
      }
    }
  }

  // 2. Kelas yang sama dalam selang waktu <= 90 menit
  for (const [, grup] of perGuruTgl.entries()) {
    if (grup.length > 1) {
      for (let i = 0; i < grup.length; i++) {
        for (let j = i + 1; j < grup.length; j++) {
          const l1 = grup[i];
          const l2 = grup[j];
          const jm1 = parseJamMenit(l1.waktu);
          const jm2 = parseJamMenit(l2.waktu);
          if (jm1 && jm2) {
            const selisih = Math.abs(jm1.totalMenit - jm2.totalMenit);
            if (selisih <= 90) {
              duplikatMap.set(l1.id, `Absen Ganda: 2 sesi tercatat selang ${selisih} menit`);
              duplikatMap.set(l2.id, `Absen Ganda: 2 sesi tercatat selang ${selisih} menit`);
            }
          }
        }
      }
    }
  }

  return duplikatMap;
};

export const urutTanggalTerbaru = (a, b) =>
  String(b.date).localeCompare(String(a.date)) || (b.createdAtMs - a.createdAtMs);

// ==================== SALDO KAS (aturan PR #89) ====================

// Ember kas: Tunai -> kas tunai, Transfer -> bank, Cicilan -> BUKAN kas
// (cuma komitmen), lainnya -> 'tanpaMetode' (data lama, tetap dihitung
// ke total tapi ditampilkan terpisah).
// 🔥 UPGRADE v2 (modul setor kas & kanal uang):
// - Kas tunai dipecah jadi DUA kantong: kasAdmin (brankas kasir) dan
//   kasOwner (kas hasil setoran/uang owner sendiri). Field `tunai`
//   tetap = kasAdmin + kasOwner supaya semua tampilan lama tetap cocok.
// - Log type 'Transfer' (setor kas) memindahkan uang antar kanal --
//   TIDAK menambah/mengurangi total, hanya pindah kantong.
// - Log dengan field `kanal` eksplisit (input owner) masuk kantong
//   sesuai kanal, bukan sekadar dari method.
export const hitungSaldo = (logs) => {
  let kasAdmin = 0, kasOwner = 0, bank = 0, bankBSI = 0, bankBCA = 0, tanpaMetode = 0;
  let komitmenCicilan = 0, setorKas = 0;
  for (const l of logs) {
    if (l.type === 'Transfer') {
      setorKas += l.amount;
      const dari = l.kanalDari || 'kasAdmin';
      const ke = l.kanalKe || 'kasOwner';
      if (dari === 'kasAdmin') kasAdmin -= l.amount;
      else if (dari === 'kasOwner') kasOwner -= l.amount;
      else if (dari === 'bankBimbel') {
        bank -= l.amount;
        const bDari = l.rekeningBankDari || rekeningBankDariLog(l) || 'BSI';
        if (bDari === 'BCA') bankBCA -= l.amount;
        else bankBSI -= l.amount;
      } else tanpaMetode -= l.amount;

      if (ke === 'kasOwner') kasOwner += l.amount;
      else if (ke === 'bankBimbel') {
        bank += l.amount;
        const bKe = l.rekeningBankKe || rekeningBankDariLog(l) || 'BSI';
        if (bKe === 'BCA') bankBCA += l.amount;
        else bankBSI += l.amount;
      } else if (ke === 'kasAdmin') kasAdmin += l.amount;
      else tanpaMetode += l.amount;
      continue;
    }
    const signed = l.type === 'Pemasukan' ? l.amount : -l.amount;
    if (l.methodAsli === 'Cicilan') {
      if (l.type === 'Pemasukan') komitmenCicilan += l.amount;
      continue;
    }
    const kanal = l.kanal || '';
    if (kanal === 'kasAdmin') kasAdmin += signed;
    else if (kanal === 'kasOwner') kasOwner += signed;
    else if (kanal === 'bankBimbel') {
      bank += signed;
      const b = rekeningBankDariLog(l) || 'BSI';
      if (b === 'BCA') bankBCA += signed;
      else bankBSI += signed;
    } else tanpaMetode += signed;
  }
  const tunai = kasAdmin + kasOwner;
  return {
    tunai, kasAdmin, kasOwner, bank, bankBSI, bankBCA, tanpaMetode,
    komitmenCicilan, setorKas,
    total: tunai + bank + tanpaMetode,
  };
};

// Saldo kas per tanggal acuan (buat neraca "per 31 Desember" dsb).
// Log tanpa tanggal dianggap data lama -> selalu ikut.
export const hitungSaldoPerTanggal = (logs, tanggalAcuan) => {
  // 🔥 FIX BUG (ditemukan tests/keuangan.test.mjs): kalau `tanggalAcuan`
  // kosong/undefined, perbandingan `l.date <= undefined` selalu FALSE, jadi
  // SEMUA log bertanggal tersaring keluar dan saldo jadi Rp 0. Angka nol itu
  // tampak sah di layar, tidak melempar error apa pun -- neraca owner bisa
  // menampilkan "kas Rp 0" padahal uangnya ada. Sangat sulit dilacak.
  //
  // Sekarang: acuan yang tidak berbentuk YYYY-MM-DD dianggap "tanpa batas"
  // (hitung semua), dan diperingatkan ke console supaya pemanggil yang lupa
  // mengisi tetap ketahuan.
  const acuan = String(tanggalAcuan || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(acuan)) {
    console.warn(
      '[keuangan] hitungSaldoPerTanggal dipanggil dengan tanggalAcuan tidak sah:',
      JSON.stringify(tanggalAcuan), '-- memakai seluruh log tanpa penyaringan.',
    );
    return hitungSaldo(logs);
  }
  return hitungSaldo(logs.filter(l => !l.date || l.date <= acuan));
};

// ==================== AGREGASI PER BULAN & PERIODE ====================

export const agregatBulanan = (logs) => {
  const map = new Map();
  for (const l of logs) {
    const key = (l.date || '').slice(0, 7) || 'tanpa-tanggal';
    if (!map.has(key)) {
      map.set(key, {
        bulan: key, masuk: 0, keluar: 0, netto: 0, komitmen: 0, jumlah: 0,
        masukTunai: 0, masukTransfer: 0, masukLain: 0,
        perKategoriMasuk: {}, perKategoriKeluar: {},
      });
    }
    const a = map.get(key);
    a.jumlah += 1;
    if (l.type === 'Transfer') {
      // 🔥 Setor kas antar kanal -- bukan omzet, bukan belanja.
      a.setorKas = (a.setorKas || 0) + l.amount;
    } else if (l.type === 'Pemasukan') {
      if (l.methodAsli === 'Cicilan') {
        a.komitmen += l.amount;
      } else {
        a.masuk += l.amount;
        if (l.methodAsli === 'Tunai') a.masukTunai += l.amount;
        else if (l.methodAsli === 'Transfer') a.masukTransfer += l.amount;
        else a.masukLain += l.amount;
        a.perKategoriMasuk[l.category] = (a.perKategoriMasuk[l.category] || 0) + l.amount;
      }
    } else {
      a.keluar += l.amount;
      a.perKategoriKeluar[l.category] = (a.perKategoriKeluar[l.category] || 0) + l.amount;
    }
    a.netto = a.masuk - a.keluar;
  }
  return map;
};

// Ringkasan basis KAS untuk periode (daftar bulan 'YYYY-MM').
// null = seluruh waktu.
export const ringkasKas = (logs, bulanKeys) => {
  const set = bulanKeys ? new Set(bulanKeys) : null;
  const hasil = {
    masuk: 0, keluar: 0, netto: 0, komitmen: 0, jumlah: 0, setorKas: 0,
    masukTunai: 0, masukTransfer: 0, masukLain: 0,
    keluarTunai: 0, keluarTransfer: 0, keluarLain: 0,
    perKategoriMasuk: {}, perKategoriKeluar: {},
  };
  for (const l of logs) {
    if (set && !set.has((l.date || '').slice(0, 7))) continue;
    hasil.jumlah += 1;
    if (l.type === 'Transfer') {
      // 🔥 Setor kas antar kanal -- dicatat terpisah, tidak masuk
      // omzet maupun belanja (uangnya tidak bertambah/berkurang).
      hasil.setorKas += l.amount;
      continue;
    }
    if (l.type === 'Pemasukan') {
      if (l.methodAsli === 'Cicilan') { hasil.komitmen += l.amount; continue; }
      hasil.masuk += l.amount;
      if (l.methodAsli === 'Tunai') hasil.masukTunai += l.amount;
      else if (l.methodAsli === 'Transfer') hasil.masukTransfer += l.amount;
      else hasil.masukLain += l.amount;
      hasil.perKategoriMasuk[l.category] = (hasil.perKategoriMasuk[l.category] || 0) + l.amount;
    } else {
      hasil.keluar += l.amount;
      if (l.methodAsli === 'Tunai') hasil.keluarTunai += l.amount;
      else if (l.methodAsli === 'Transfer') hasil.keluarTransfer += l.amount;
      else hasil.keluarLain += l.amount;
      hasil.perKategoriKeluar[l.category] = (hasil.perKategoriKeluar[l.category] || 0) + l.amount;
    }
  }
  hasil.netto = hasil.masuk - hasil.keluar;
  return hasil;
};

export const kategoriJadiArray = (obj) =>
  Object.entries(obj || {})
    .map(([nama, nilai]) => ({ nama, nilai }))
    .sort((a, b) => b.nilai - a.nilai);

// ==================== AKRUAL: "PROFIT SESUNGGUHNYA" ====================
// Konsep yang sama persis dengan halaman owner sebelumnya: pendapatan
// yang "kepake" (jasa sudah/sedang diajarkan) dikurangi honor guru,
// biaya tetap, dan penyusutan -- bukan sekadar kas masuk.

export const biayaBulananDariSettings = (settings) => {
  const fixedCosts = settings?.fixedCosts || [];
  const assets = settings?.assets || [];
  const totalFixed = fixedCosts.reduce((s, f) => s + (parseInt(f.amountPerMonth) || 0), 0);
  const totalPenyusutan = assets.reduce((s, a) => {
    const bulan = parseInt(a.usefulLifeMonths) || 0;
    return s + (bulan > 0 ? Math.round((parseInt(a.purchasePrice) || 0) / bulan) : 0);
  }, 0);
  return { totalFixed, totalPenyusutan, fixedCosts, assets };
};

export const pendapatanKepakeBulan = (students, bulanKey) => {
  let total = 0, jumlah = 0;
  for (const s of students) {
    const mulai = s.tanggalMulai ? new Date(s.tanggalMulai) : null;
    const selesai = s.tanggalSelesai ? new Date(s.tanggalSelesai) : null;
    const nilai = parseInt(s.paketHargaBulanan || 0) || 0;
    if (!mulai || !selesai || !nilai) continue;
    const mulaiBulan = mulai.toISOString().slice(0, 7);
    const selesaiBulan = selesai.toISOString().slice(0, 7);
    if (mulaiBulan <= bulanKey && selesaiBulan >= bulanKey) {
      total += nilai;
      jumlah += 1;
    }
  }
  return { total, jumlah };
};

export const hppBulan = (teacherLogs, bulanKey) => {
  let total = 0;
  for (const t of teacherLogs) {
    if (t.tanggal && t.tanggal.startsWith(bulanKey)) total += t.nominal;
  }
  return total;
};

// Laba rugi akrual untuk satu daftar bulan.
// FIX BUG PSAK: biaya tetap & penyusutan estimasi dari Pengaturan HANYA
// dibebankan pada bulan yang benar-benar ada aktivitas operasional
// (pendapatan > 0 atau sesi guru > 0) — bulan kosong sebelum bimbel buka
// (mis. Jan-Mei) TIDAK lagi dikalikan biaya tetap fiktif!
export const labaRugiAkrual = (ctx, bulanKeys) => {
  const { students, teacherLogs, settings } = ctx;
  const { totalFixed, totalPenyusutan } = biayaBulananDariSettings(settings);
  let pendapatan = 0, hpp = 0, siswaAktifTerbanyak = 0, jumlahBulanAktif = 0;
  const perBulan = bulanKeys.map(k => {
    const p = pendapatanKepakeBulan(students, k);
    const h = hppBulan(teacherLogs, k);
    const aktif = p.total > 0 || h > 0;
    const fixedBln = aktif ? totalFixed : 0;
    const penyBln = aktif ? totalPenyusutan : 0;
    if (aktif) jumlahBulanAktif += 1;
    pendapatan += p.total;
    hpp += h;
    if (p.jumlah > siswaAktifTerbanyak) siswaAktifTerbanyak = p.jumlah;
    return {
      bulan: k, pendapatan: p.total, siswaAktif: p.jumlah, hpp: h,
      fixed: fixedBln, penyusutan: penyBln,
      profit: p.total - h - fixedBln - penyBln,
    };
  });
  const n = bulanKeys.length || 1;
  const fixedTotal = totalFixed * jumlahBulanAktif;
  const penyusutanTotal = totalPenyusutan * jumlahBulanAktif;
  return {
    pendapatan, hpp, fixedTotal, penyusutanTotal,
    profit: pendapatan - hpp - fixedTotal - penyusutanTotal,
    perBulan, siswaAktifTerbanyak, totalFixed, totalPenyusutan,
    jumlahBulan: n, jumlahBulanAktif,
  };
};

// ==================== ANALISIS SISWA (piutang, titipan, kewajiban) ====================
// FIX BUG PSAK EMKM (Pendapatan Diterima di Muka / Unearned Revenue):
// - Titipan siswa (totalKewajiban & totalMasihTitipan) HANYA dihitung dari
//   uang yang BENAR-BENAR SUDAH DIBAYAR (totalBayar > 0) oleh siswa Aktif
//   untuk bulan belajar yang belum dijalani:
//     titipan = max(0, totalBayar - nilaiJasaTerpakai).
// - Siswa yang masih nunggak / belum bayar TIDAK lagi dihitung sebagai
//   "uang titipan", dan titipan TIDAK PERNAH bisa melebihi totalBayar!

export const analisisSiswa = (students, now) => {
  const bulanIni = keyBulanDariDate(now);
  let totalPiutang = 0;
  let totalPiutangArsip = 0;
  let totalPendapatanKepake = 0;
  let totalKewajiban = 0;
  let aktifCount = 0;
  let totalSudahJadiHak = 0;
  let totalMasihTitipan = 0;
  const siswaDetail = [];
  const rinciPiutang = [];
  const rinciPiutangArsip = [];

  for (const d of students) {
    const s = d;
    const statusLc = String(s.status || '').toLowerCase();
    const isArsip = statusLc === 'keluar' || statusLc === 'lulus';
    const totalTagihan = parseInt(s.totalTagihan || 0, 10) || 0;
    const totalBayar = parseInt(s.totalBayar || 0, 10) || 0;
    const sisa = totalTagihan - totalBayar;
    if (sisa > 0) {
      const itemPiutang = {
        id: s.id, nama: s.nama || 'Siswa', sisa,
        status: s.status || '-', noHp: s.ortu?.hp || '',
      };
      if (isArsip) {
        totalPiutangArsip += sisa;
        rinciPiutangArsip.push(itemPiutang);
      } else {
        totalPiutang += sisa;
        rinciPiutang.push(itemPiutang);
      }
    }

    const mulai = s.tanggalMulai ? new Date(s.tanggalMulai) : null;
    const selesai = s.tanggalSelesai ? new Date(s.tanggalSelesai) : null;
    const mulaiValid = Boolean(mulai && !Number.isNaN(mulai.getTime()));
    const selesaiValid = Boolean(selesai && !Number.isNaN(selesai.getTime()));

    // Hitung Pendapatan Diakui vs Pendapatan Diterima di Muka (Titipan Riil)
    // HANYA untuk siswa Aktif yang sudah membayar (totalBayar > 0).
    if (s.status === 'Aktif' && mulaiValid && totalBayar > 0) {
      let durasiBulan = parseInt(s.durasiBulan, 10) || 0;
      if (durasiBulan <= 0 && selesaiValid) {
        durasiBulan = Math.max(1, (selesai.getFullYear() - mulai.getFullYear()) * 12 + (selesai.getMonth() - mulai.getMonth()));
      }
      if (durasiBulan <= 0) durasiBulan = 1;

      let bulanBerjalan = 0;
      if (selesaiValid && now >= selesai) {
        bulanBerjalan = durasiBulan;
      } else if (now >= mulai) {
        let b = (now.getFullYear() - mulai.getFullYear()) * 12 + (now.getMonth() - mulai.getMonth());
        if (now.getDate() < mulai.getDate()) b -= 1;
        bulanBerjalan = Math.min(durasiBulan, Math.max(1, b + 1));
      }

      // Basis harga paket riil (bukan tarif bruto bila siswa dapat harga promo/diskon)
      const basisTagihan = totalTagihan > 0 ? totalTagihan : totalBayar;
      const nilaiJasaTerpakai = bulanBerjalan >= durasiBulan
        ? basisTagihan
        : Math.round((basisTagihan / durasiBulan) * bulanBerjalan);

      // Titipan = kelebihan uang yang SUDAH dibayar di atas nilai jasa yang sudah berjalan.
      // Jika siswa baru bayar sebagian (cicilan/piutang), nilaiJasaTerpakai >= totalBayar -> titipan = 0!
      const masihTitipan = Math.max(0, totalBayar - nilaiJasaTerpakai);
      const sudahJadiHak = totalBayar - masihTitipan;

      totalSudahJadiHak += sudahJadiHak;
      totalMasihTitipan += masihTitipan;
      totalKewajiban += masihTitipan;
      siswaDetail.push({
        id: s.id, nama: s.nama || 'Siswa', totalBayar, totalTagihan: basisTagihan, durasiBulan,
        bulanBerjalan, sudahJadiHak, masihTitipan, metodeBayar: s.metodeBayar || '-',
        tanggalMulai: s.tanggalMulai || '', tanggalSelesai: s.tanggalSelesai || '',
      });
    }

    const nilaiBulanan = parseInt(s.paketHargaBulanan || 0, 10) || 0;
    if (!mulaiValid || !selesaiValid || !nilaiBulanan) continue;

    const mulaiBulan = mulai.toISOString().slice(0, 7);
    const selesaiBulan = selesai.toISOString().slice(0, 7);
    if (mulaiBulan <= bulanIni && selesaiBulan >= bulanIni) {
      totalPendapatanKepake += nilaiBulanan;
      aktifCount += 1;
    }
  }

  rinciPiutang.sort((a, b) => b.sisa - a.sisa);
  rinciPiutangArsip.sort((a, b) => b.sisa - a.sisa);
  siswaDetail.sort((a, b) => b.masihTitipan - a.masihTitipan);

  return {
    totalPiutang, rinciPiutang,
    totalPiutangArsip, rinciPiutangArsip,
    totalKewajiban,
    totalPendapatanKepake, jumlahSiswaAktif: aktifCount,
    totalSudahJadiHak, totalMasihTitipan, siswaDetail,
  };
};

// ==================== JADWAL CICILAN (finance_tagihan) ====================

export const analisisTagihan = (tagihanList, hariIniStr, students = []) => {
  let belumDiterima = 0;
  let belumDiterimaArsip = 0;
  let jumlahJadwal = 0;
  const rinci = [];
  const tagihanYatimIds = []; // Dokumen finance_tagihan milik siswa yang sudah DIHAPUS (mis. akun tes CONTOH IPIN)
  const tagihanYatimNama = [];
  const tagihanTutupIds = []; // Dokumen finance_tagihan siswa yang sudah LUNAS atau Keluar tapi jadwal cicilannya masih terbuka
  const tagihanDuplikatIds = []; // Dokumen finance_tagihan lama/ganda milik siswa aktif yang punya >1 dokumen tagihan

  const punyaDaftarSiswa = Array.isArray(students) && students.length > 0;
  const mapSiswaById = new Map();
  const mapSiswaByNama = new Map();
  for (const s of (students || [])) {
    if (s?.id) mapSiswaById.set(s.id, s);
    // FIX BUG: finance_tagihan.studentId menyimpan kode STD-... (s.studentId), bukan cuma Firestore doc ID!
    if (s?.studentId) mapSiswaById.set(String(s.studentId).trim(), s);
    if (s?.nama) mapSiswaByNama.set(String(s.nama).trim().toLowerCase(), s);
  }

  const sisaTagihanPerSiswa = new Map();
  const cariSiswa = (t) => {
    const sid = String(t.studentId || '').trim();
    if (sid && mapSiswaById.has(sid)) return mapSiswaById.get(sid);
    const nm = String(t.namaSiswa || '').trim().toLowerCase();
    return nm && mapSiswaByNama.has(nm) ? mapSiswaByNama.get(nm) : null;
  };

  // Urutkan tagihan terbaru dulu agar bila 1 siswa punya >1 dokumen finance_tagihan (lama Feb 2026 + baru),
  // yang dipertahankan adalah dokumen terbaru dan dokumen ganda lama ditandai untuk dibersihkan.
  const skorWaktuTagihan = (t) => {
    const ms = t.createdAt?.toMillis?.() || (typeof t.createdAt === 'number' ? t.createdAt : 0);
    if (ms > 0) return ms;
    const details = Array.isArray(t.detailCicilan) ? t.detailCicilan : [];
    const maxJatuh = details.reduce((mx, c) => (String(c.jatuhTempo || '') > mx ? String(c.jatuhTempo || '') : mx), '');
    return maxJatuh ? new Date(maxJatuh).getTime() || 0 : 0;
  };
  const tagihanUrut = [...tagihanList].sort((a, b) => skorWaktuTagihan(b) - skorWaktuTagihan(a));
  const siswaSudahPunyaTagihanAktif = new Set();

  for (const t of tagihanUrut) {
    const siswaTerkait = cariSiswa(t);
    const details = Array.isArray(t.detailCicilan) ? t.detailCicilan : [];
    const adaBelumLunas = details.some((c) => c.status !== 'Lunas');

    // 1. Jika daftar siswa tersedia dan siswa TIDAK DITEMUKAN -> Tagihan Hantu (siswa sudah dihapus)
    if (punyaDaftarSiswa && !siswaTerkait) {
      if (t.id) {
        tagihanYatimIds.push(t.id);
        tagihanYatimNama.push(t.namaSiswa || 'Tanpa Nama');
      }
      continue;
    }

    const statusLc = String(siswaTerkait?.status || '').toLowerCase();
    const isArsip = statusLc === 'keluar' || statusLc === 'lulus';
    const sisaSiswaIni = siswaTerkait
      ? Math.max(0, (parseInt(siswaTerkait.totalTagihan || 0) || 0) - (parseInt(siswaTerkait.totalBayar || 0) || 0))
      : 1;
    const sudahLunasDiSiswa = Boolean(siswaTerkait) && !isArsip && sisaSiswaIni <= 0;

    // 2. Jika siswa sudah Keluar/Lulus ATAU sudah LUNAS di data siswa, jangan tampilkan di Cicilan Jatuh Tempo aktif!
    if (isArsip || sudahLunasDiSiswa) {
      if (adaBelumLunas && t.id) {
        tagihanTutupIds.push({ id: t.id, nama: t.namaSiswa || siswaTerkait?.nama || 'Siswa', detailCicilan: details });
      }
      for (const c of details) {
        if (c.status !== 'Lunas') belumDiterimaArsip += (parseInt(c.nominal || 0) || 0);
      }
      continue;
    }

    // 3. Jika siswa aktif ini SUDAH punya dokumen tagihan yang lebih baru -> ini dokumen ganda lama (mis. sisa Feb 2026)
    if (siswaTerkait?.id && siswaSudahPunyaTagihanAktif.has(siswaTerkait.id)) {
      if (t.id) tagihanDuplikatIds.push(t.id);
      continue;
    }
    if (siswaTerkait?.id) siswaSudahPunyaTagihanAktif.add(siswaTerkait.id);

    for (const c of details) {
      if (c.status === 'Lunas') continue;
      const nominal = parseInt(c.nominal || 0) || 0;
      belumDiterima += nominal;
      jumlahJadwal += 1;
      if (siswaTerkait?.id) {
        sisaTagihanPerSiswa.set(siswaTerkait.id, (sisaTagihanPerSiswa.get(siswaTerkait.id) || 0) + nominal);
      }
      rinci.push({
        namaSiswa: t.namaSiswa || 'Siswa',
        bulanKe: c.bulanKe || '-',
        nominal,
        jatuhTempo: c.jatuhTempo || '',
        telat: Boolean(c.jatuhTempo) && c.jatuhTempo < hariIniStr,
      });
    }
  }

  // Detektor otomatis Piutang Tidak Sinkron antara data `students` vs jadwal `finance_tagihan` (khusus siswa aktif)
  const piutangTidakSinkron = [];
  for (const s of (students || [])) {
    const statusLc = String(s.status || '').toLowerCase();
    if (statusLc === 'keluar' || statusLc === 'lulus') continue;
    const sisaDiSiswa = Math.max(0, (parseInt(s.totalTagihan || 0) || 0) - (parseInt(s.totalBayar || 0) || 0));
    const sisaDiTagihan = sisaTagihanPerSiswa.get(s.id) || 0;
    if (sisaDiTagihan > 0 && Math.abs(sisaDiSiswa - sisaDiTagihan) >= 1000) {
      piutangTidakSinkron.push({
        studentId: s.id,
        nama: s.nama || 'Siswa',
        sisaDiSiswa,
        sisaDiTagihan,
        selisih: sisaDiSiswa - sisaDiTagihan,
        alasan: 'Nominal sisa tagihan di data siswa berbeda dengan jadwal cicilan',
      });
    } else if (sisaDiSiswa > 0 && sisaDiTagihan === 0 && s.metodeBayar === 'Cicilan') {
      piutangTidakSinkron.push({
        studentId: s.id,
        nama: s.nama || 'Siswa',
        sisaDiSiswa,
        sisaDiTagihan: 0,
        selisih: sisaDiSiswa,
        alasan: 'Punya sisa piutang Cicilan di data siswa, tapi belum ada jadwal cicilan aktif',
      });
    }
  }

  rinci.sort((a, b) => String(a.jatuhTempo).localeCompare(String(b.jatuhTempo)));
  const batas30 = tambahHari(hariIniStr, 30);
  const jatuhTempo30 = rinci.filter(r => r.jatuhTempo && r.jatuhTempo <= batas30);
  return {
    belumDiterima,
    belumDiterimaArsip,
    jumlahJadwal,
    rinci,
    jatuhTempo30,
    piutangTidakSinkron,
    tagihanYatimIds,
    tagihanYatimNama,
    tagihanTutupIds,
    tagihanDuplikatIds,
  };
};

// ==================== ALARM DANA KERAMAT (TITIPAN) ====================
// 🔥 BARU (permintaan owner): "Sisa Titipan Paket Siswa Aktif" adalah
// alarm keras -- saldo kas+bank TIDAK BOLEH turun di bawah angka ini,
// karena uang itu "milik" sesi belajar yang belum diberikan. Kalau
// kas tersedia < titipan, artinya uang paket masa depan sudah terpakai
// buat belanja hari ini -- bahaya gali lubang tutup lubang.
export const alarmDanaKeramat = (saldo, siswaInfo) => {
  const titipan = Math.round(siswaInfo?.totalKewajiban || 0);
  const kasTersedia = Math.round(saldo?.total || 0);
  const selisih = kasTersedia - titipan;
  return {
    titipan,
    kasTersedia,
    selisih,
    aman: selisih >= 0,
    kurang: selisih < 0 ? -selisih : 0,
  };
};

// Amortisasi paket (deferred revenue) buat satu siswa: memecah uang
// paket yang diterima di muka jadi "hak omzet bulan ini" vs "dana
// titipan bulan-bulan depan". Dipakai di layar sukses pendaftaran &
// perpanjangan biar admin paham alurnya sejak awal.
export const rincianAmortisasi = (totalUang, durasiBulan, tanggalMulaiStr) => {
  const total = parseInt(totalUang) || 0;

  // 🔥 FIX BUG (ditemukan tests/keuangan.test.mjs): penjaga lama memakai
  // `parseInt(durasiBulan) || 1`. Itu hanya menangkap 0 dan NaN -- untuk
  // durasi NEGATIF, `-1` itu truthy jadi lolos apa adanya, lalu
  // hakPerBulan = total / -1 menghasilkan angka negatif. Omzet minus per
  // bulan lalu masuk ke laporan laba rugi.
  let durasi = parseInt(durasiBulan, 10);
  if (!Number.isFinite(durasi) || durasi < 1) durasi = 1;

  const hakPerBulan = Math.round(total / durasi);
  const mulai = tanggalMulaiStr ? new Date(tanggalMulaiStr) : new Date();
  const now = new Date();

  // 🔥 FIX BUG: paket yang BELUM mulai dulu tetap dipaksa mengaku 1 bulan.
  // `bulanTerpakai` negatif di-clamp ke minimal 1, jadi siswa yang
  // tanggalMulai-nya bulan depan langsung menyumbang satu bulan omzet
  // padahal jasanya belum diberikan sama sekali. Sekarang: belum mulai = 0.
  //
  // Catatan: tanggalMulai selalu 'YYYY-MM-DD' (dari <input type="date"> di
  // AddStudent/EditStudent), jadi `new Date()` di sini mem-parse tengah
  // malam UTC. Untuk zona waktu Indonesia (UTC+7) hasilnya tetap tanggal
  // yang sama, jadi perbandingan di bawah aman.
  const mulaiValid = !Number.isNaN(mulai.getTime());
  const acuanMulai = mulaiValid ? mulai : now;

  let bulanTerpakai = 0;
  if (now >= acuanMulai) {
    bulanTerpakai = (now.getFullYear() - acuanMulai.getFullYear()) * 12
      + (now.getMonth() - acuanMulai.getMonth());
    // Bulan berjalan belum penuh kalau hari ini belum melewati tanggal
    // mulai bulanan -- aturan lama ini dipertahankan apa adanya.
    if (now.getDate() < acuanMulai.getDate()) bulanTerpakai -= 1;
    // Paket yang sudah mulai bulan ini: bulan berjalan dihitung jadi hak.
    bulanTerpakai = Math.max(bulanTerpakai, 1);
  }
  bulanTerpakai = Math.min(bulanTerpakai, durasi);

  // 🔥 FIX BUG: `hakPerBulan` dibulatkan, jadi total yang tidak habis dibagi
  // durasi menyisakan receh yang TIDAK PERNAH diakui sebagai hak. Contoh
  // nyata Rp 1.000.000 / 3 = 333.333 per bulan; 3 x 333.333 = 999.999,
  // sehingga setelah paket selesai masih ada "dana titipan Rp 1" menggantung
  // selamanya di neraca. Sekarang bulan terakhir mengakui SELURUH sisa.
  let sudahJadiHak;
  if (bulanTerpakai <= 0) sudahJadiHak = 0;
  else if (bulanTerpakai >= durasi) sudahJadiHak = total;
  else sudahJadiHak = Math.round(hakPerBulan * bulanTerpakai);
  sudahJadiHak = Math.min(Math.max(sudahJadiHak, 0), total);

  return {
    total, durasi, hakPerBulan, bulanTerpakai,
    sudahJadiHak,
    masihTitipan: total - sudahJadiHak,
  };
};

// ==================== NERACA (BALANCE SHEET) ====================
// Aset = kas (tunai + bank + data lama) + piutang siswa.
// Kewajiban = titipan siswa (uang jasa sesi yang BELUM diajarkan).
// Ekuitas = Aset - Kewajiban (angka penyeimbang; modal awal pemilik
// tidak pernah dicatat terpisah di sistem -- dijelaskan di catatan).

export const bangunNeraca = ({ saldoPerAcuan, siswaInfo, tagihanInfo, logs, tanggalAcuan }) => {
  const asetKas = saldoPerAcuan.total;
  const piutang = siswaInfo.totalPiutang;
  const totalAset = asetKas + piutang;
  const titipan = siswaInfo.totalKewajiban;
  const ekuitas = totalAset - titipan;

  const kasSemua = ringkasKas(logs, null);
  return {
    tanggalAcuan,
    aset: {
      tunai: saldoPerAcuan.tunai,
      bank: saldoPerAcuan.bank,
      tanpaMetode: saldoPerAcuan.tanpaMetode,
      // 🔥 BARU: pecahan kas tunai (brankas admin vs kas owner hasil
      // setor kas) -- total tidak berubah, cuma lebih transparan.
      kasAdmin: saldoPerAcuan.kasAdmin ?? 0,
      kasOwner: saldoPerAcuan.kasOwner ?? 0,
      piutang,
      total: totalAset,
    },
    kewajiban: { titipan, total: titipan },
    ekuitas,
    memo: {
      komitmenCicilanBelumDiterima: tagihanInfo.belumDiterima,
      jumlahJadwalCicilan: tagihanInfo.jumlahJadwal,
      surplusKasSejakAwal: kasSemua.netto,
      totalMasukSejakAwal: kasSemua.masuk,
      totalKeluarSejakAwal: kasSemua.keluar,
    },
  };
};

// ==================== ARUS KAS TAHUNAN ====================

export const arusKasTahun = (logs, tahun) => {
  const awalTahun = `${tahun}-01-01`;
  const saldoAwal = hitungSaldo(logs.filter(l => !l.date || l.date < awalTahun));
  const agregat = agregatBulanan(logs);
  const perBulan = [];
  let berjalan = saldoAwal.total;
  let totalMasuk = 0, totalKeluar = 0, totalKomitmen = 0;
  for (let m = 1; m <= 12; m++) {
    const key = `${tahun}-${String(m).padStart(2, '0')}`;
    const a = agregat.get(key) || { masuk: 0, keluar: 0, komitmen: 0, jumlah: 0 };
    berjalan += a.masuk - a.keluar;
    totalMasuk += a.masuk;
    totalKeluar += a.keluar;
    totalKomitmen += a.komitmen;
    perBulan.push({
      bulan: key, masuk: a.masuk, keluar: a.keluar,
      netto: a.masuk - a.keluar, komitmen: a.komitmen, saldoAkhirBulan: berjalan,
    });
  }
  return {
    tahun,
    saldoAwal: saldoAwal.total,
    saldoAwalRinci: saldoAwal,
    totalMasuk, totalKeluar, totalKomitmen,
    netto: totalMasuk - totalKeluar,
    saldoAkhir: berjalan,
    perBulan,
  };
};

// ==================== PEMBANGUN LAPORAN LENGKAP ====================
// Satu objek laporan dipakai bersama oleh tampilan layar, PDF, Excel.

export const bangunLaporan = ({ logs, students, teacherLogs, settings, tagihanList, tanggalAcuan, periodeLabel, bulanKeys }) => {
  const now = new Date();
  const siswaInfo = analisisSiswa(students, now);
  // FIX BUG: kirim `students` agar jadwal cicilan siswa lulus/keluar/lunas/ganda tersaring bersih!
  const tagihanInfo = analisisTagihan(tagihanList, tanggalLokalHariIni(), students);
  const saldoPerAcuan = hitungSaldoPerTanggal(logs, tanggalAcuan);
  const neraca = bangunNeraca({ saldoPerAcuan, siswaInfo, tagihanInfo, logs, tanggalAcuan });
  const kas = ringkasKas(logs, bulanKeys);
  const akrual = labaRugiAkrual({ students, teacherLogs, settings }, bulanKeys);
  const tahun = String(tanggalAcuan).slice(0, 4);
  const arusKas = arusKasTahun(logs, tahun);
  const psak = bangunLaporanPSAK({
    logs, teacherLogs, settings, saldoPerAcuan, siswaInfo, tagihanInfo, bulanKeys, tanggalAcuan,
  });

  return {
    info: {
      dibuatPada: new Date().toLocaleString('id-ID'),
      periodeLabel,
      tanggalAcuan,
      tahun,
      bulanKeys,
    },
    saldoPerAcuan,
    neraca,
    kas,
    akrual,
    arusKas,
    siswaInfo,
    tagihanInfo,
    psak,
  };
};

// ==================== EKSPOR: CSV / EXCEL / PDF ====================

const unduhBlob = (blob, namaFile) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

const escCsv = (v) => {
  const s = String(v ?? '');
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// CSV dipisah titik-koma -- format yang langsung kebaca rapi oleh Excel
// locale Indonesia tanpa perlu import wizard. BOM biar huruf tidak aneh.
export const unduhCSVTransaksi = (rows, namaFile) => {
  const header = ['Tanggal', 'Jenis', 'Kategori', 'Metode', 'No Kwitansi', 'Siswa', 'Nominal', 'Catatan'];
  const lines = [header.join(';')];
  for (const l of rows) {
    lines.push([
      l.date, l.type, l.category, l.methodAsli || '-', l.noKwitansi || '-',
      l.namaSiswa || '-',
      l.type === 'Pemasukan' ? l.amount : (l.type === 'Transfer' ? 0 : -l.amount),
      (l.note || '').replace(/\n/g, ' '),
    ].map(escCsv).join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  unduhBlob(blob, namaFile);
};

export const barisTransaksiExcel = (logs) => logs.map(l => ({
  Tanggal: l.date || '-',
  Jenis: l.type,
  Kategori: l.category,
  Metode: l.methodAsli || '(kosong)',
  Kanal: l.type === 'Transfer'
    ? `${l.kanalDari || 'kasAdmin'} -> ${l.kanalKe || 'kasOwner'}`
    : (l.kanal || '-'),
  'No Kwitansi': l.noKwitansi || '-',
  'Ref Transfer': l.refTransfer || '-',
  Siswa: l.namaSiswa || '-',
  Nominal: l.type === 'Pemasukan' ? l.amount : (l.type === 'Transfer' ? 0 : -l.amount),
  Catatan: l.note || '',
}));

export const unduhExcelTransaksi = (logs, namaFile) => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(barisTransaksiExcel(logs));
  ws['!cols'] = [{ wch: 12 }, { wch: 12 }, { wch: 22 }, { wch: 10 }, { wch: 22 }, { wch: 14 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Transaksi');
  XLSX.writeFile(wb, namaFile);
};

const setLebarKolom = (ws, lebar) => { ws['!cols'] = lebar.map(w => ({ wch: w })); };

export const unduhExcelLaporan = (lap, transaksiLogs, namaFile) => {
  const wb = XLSX.utils.book_new();
  const { arusKas, info, siswaInfo, tagihanInfo, psak } = lap;
  const lr = psak.labaRugi;
  const nr = psak.neraca;
  const ak = psak.arusKas;
  const pm = psak.perubahanModal;

  // Sheet 1: Laporan Laba Rugi (100% dari Buku Besar Riil)
  const sLr = [
    ['BIMBEL GEMILANG — LAPORAN LABA RUGI'],
    ['Periode', info.periodeLabel],
    ['Dibuat pada', info.dibuatPada],
    [],
    ['Kode', 'Nama Akun', 'Jumlah (Rp)'],
    ['', 'PENDAPATAN USAHA', ''],
    ...lr.pendapatanUsaha.map((x) => [x.kode, x.nama, x.jumlah]),
    ['', 'TOTAL PENDAPATAN USAHA', lr.totalPendapatanUsaha],
    [],
    ['', 'BEBAN POKOK JASA (HPP)', ''],
    ...lr.hpp.map((x) => [x.kode, x.nama, x.jumlah]),
    ['', 'TOTAL BEBAN POKOK JASA', lr.totalHpp],
    ['', 'LABA / (RUGI) KOTOR', lr.labaKotor],
    [],
    ['', 'BEBAN OPERASIONAL (RIIL BUKU BESAR)', ''],
    ...lr.bebanOperasional.map((x) => [x.kode, x.nama, x.jumlah]),
    ['', 'TOTAL BEBAN OPERASIONAL', lr.totalBebanOperasional],
    ['', 'LABA / (RUGI) OPERASIONAL', lr.labaOperasional],
    [],
    ['', 'PENDAPATAN / BEBAN LAIN-LAIN', ''],
    ...lr.pendapatanLain.map((x) => [x.kode, x.nama, x.jumlah]),
    ['', 'TOTAL PENDAPATAN LAIN-LAIN', lr.totalPendapatanLain],
    [],
    ['', 'LABA / (RUGI) BERSIH PERIODE BERJALAN', lr.labaBersih],
  ];
  const wsLr = XLSX.utils.aoa_to_sheet(sLr);
  setLebarKolom(wsLr, [10, 48, 22]);
  XLSX.utils.book_append_sheet(wb, wsLr, '1. Laba Rugi');

  // Sheet 2: Laporan Neraca (Posisi Keuangan)
  const sNr = [
    ['BIMBEL GEMILANG — LAPORAN NERACA (POSISI KEUANGAN)'],
    ['Per Tanggal', info.tanggalAcuan],
    [],
    ['Kode', 'Pos Neraca', 'Jumlah (Rp)'],
    ['', 'ASET LANCAR', ''],
    ['1110', 'Kas Brankas Admin', nr.asetLancar.kasAdmin],
    ['1115', 'Kas Tunai Owner', nr.asetLancar.kasOwner],
    ['1120', 'Rekening Bank BSI (7373265521)', nr.asetLancar.bankBSI],
    ['1125', 'Rekening Bank BCA (8620553205)', nr.asetLancar.bankBCA],
    ...(nr.asetLancar.tanpaMetode !== 0 ? [['1199', 'Kas Historis Tanpa Metode', nr.asetLancar.tanpaMetode]] : []),
    ['1210', 'Piutang SPP Siswa Aktif', nr.asetLancar.piutangSiswa],
    ['1220', 'Piutang Pinjaman Pihak Lain (Netto)', nr.asetLancar.piutangPinjaman],
    ['', 'TOTAL ASET LANCAR', nr.totalAsetLancar],
    [],
    ['', 'ASET TETAP', ''],
    ['1500', 'Inventaris, Peralatan, & Pembangunan Bimbel', nr.asetTetap.inventaris],
    ['', 'TOTAL ASET TETAP', nr.asetTetap.total],
    ['', 'TOTAL ASET', nr.totalAset],
    [],
    ['', 'LIABILITAS LANCAR', ''],
    ['2110', 'Pendapatan Diterima di Muka (Titipan Paket Siswa)', nr.liabilitasLancar.titipanSiswa],
    ['2120', 'Utang Honor Mengajar Tentor (Belum Dibayar)', nr.liabilitasLancar.utangHonorTentor],
    ['', 'TOTAL LIABILITAS', nr.totalLiabilitas],
    [],
    ['', 'EKUITAS', ''],
    ['3100', 'Modal Pemilik Awal Periode', nr.ekuitas.modalAwal ?? 0],
    ['3110', 'Penambahan Modal Periode Berjalan', nr.ekuitas.suntikanModalPeriode],
    ['3300', 'Laba / (Rugi) Periode Berjalan', nr.ekuitas.labaTahunBerjalan],
    ['3400', 'Prive / Pengambilan Pemilik', -nr.ekuitas.privePeriode],
    ['3500', 'Penyesuaian Akrual (Piutang - Titipan - Utang) & Rekonsiliasi', nr.ekuitas.penyesuaianAkrualDanHistoris ?? 0],
    ['', 'TOTAL EKUITAS', nr.ekuitas.totalEkuitas],
    ['', 'TOTAL LIABILITAS & EKUITAS', nr.totalLiabilitasDanEkuitas],
  ];
  const wsNr = XLSX.utils.aoa_to_sheet(sNr);
  setLebarKolom(wsNr, [10, 50, 22]);
  XLSX.utils.book_append_sheet(wb, wsNr, '2. Neraca');

  // Sheet 3: Laporan Arus Kas
  const sAk = [
    ['BIMBEL GEMILANG — LAPORAN ARUS KAS'],
    ['Periode', info.periodeLabel],
    [],
    ['Aktivitas / Pos', 'Jumlah (Rp)'],
    ['AKTIVITAS OPERASI', ''],
    ...ak.operasi.rincianMasuk.map((x) => [`  Kas Masuk: ${x.kode} - ${x.nama}`, x.jumlah]),
    ['  Total Arus Kas Masuk Operasi', ak.operasi.masuk],
    ...ak.operasi.rincianKeluar.map((x) => [`  Kas Keluar: ${x.kode} - ${x.nama}`, -x.jumlah]),
    ['  Total Arus Kas Keluar Operasi', -ak.operasi.keluar],
    ['ARUS KAS BERSIH DARI AKTIVITAS OPERASI', ak.operasi.netto],
    [],
    ['AKTIVITAS INVESTASI', ''],
    ['  Pengembalian Pinjaman Pihak Lain', ak.investasi.pinjamanMasuk],
    ['  Pemberian Pinjaman Pihak Lain', -ak.investasi.pinjamanKeluar],
    ['  Pembelian Aset & Inventaris', -ak.investasi.pembelianAset],
    ['ARUS KAS BERSIH DARI AKTIVITAS INVESTASI', ak.investasi.netto],
    [],
    ['AKTIVITAS PENDANAAN', ''],
    ['  Suntikan Modal Pemilik', ak.pendanaan.suntikanModal],
    ['  Prive / Pengambilan Pemilik', -ak.pendanaan.privePemilik],
    ['ARUS KAS BERSIH DARI AKTIVITAS PENDANAAN', ak.pendanaan.netto],
    ...(ak.penyesuaianHistoris.netto !== 0 ? [
      [],
      ['CATATAN REKONSILIASI HISTORIS (NON-MUTASI RIIL)', ak.penyesuaianHistoris.netto],
    ] : []),
    [],
    ['KENAIKAN / (PENURUNAN) KAS PERIODE', ak.kenaikanKas],
    ['SALDO AWAL KAS', ak.saldoAwalKas],
    ['SALDO AKHIR KAS', ak.saldoAkhirKas],
  ];
  const wsAk = XLSX.utils.aoa_to_sheet(sAk);
  setLebarKolom(wsAk, [52, 22]);
  XLSX.utils.book_append_sheet(wb, wsAk, '3. Arus Kas');

  // Sheet 4: Laporan Perubahan Modal
  const sPm = [
    ['BIMBEL GEMILANG — LAPORAN PERUBAHAN MODAL'],
    ['Periode', info.periodeLabel],
    [],
    ['Keterangan', 'Jumlah (Rp)'],
    ['Modal Pemilik Awal Periode', pm.modalAwal ?? 0],
    ['Penambahan Modal Pemilik', pm.suntikanModal],
    ['Laba / (Rugi) Bersih Periode Berjalan', pm.labaBersih],
    ['Pengurangan: Prive / Pengambilan Pemilik', -pm.privePemilik],
    ['Penyesuaian Akrual (Piutang - Titipan - Utang) & Rekonsiliasi', pm.penyesuaianAkrualDanHistoris ?? 0],
    ['Kenaikan / (Penurunan) Modal Bersih', pm.perubahanBersih],
    ['MODAL AKHIR PERIODE', pm.modalAkhir],
  ];
  const wsPm = XLSX.utils.aoa_to_sheet(sPm);
  setLebarKolom(wsPm, [46, 22]);
  XLSX.utils.book_append_sheet(wb, wsPm, '4. Perubahan Modal');

  // Sheet 5: Rekap Arus Kas Bulanan
  const akBlnRows = [['REKAP ARUS KAS BULANAN ' + arusKas.tahun, '', '', '', '']];
  akBlnRows.push(['Bulan', 'Kas Masuk', 'Kas Keluar', 'Netto', 'Saldo Akhir Bulan']);
  for (const b of arusKas.perBulan) {
    akBlnRows.push([namaBulanDariKey(b.bulan), b.masuk, b.keluar, b.netto, b.saldoAkhirBulan]);
  }
  akBlnRows.push(['TOTAL', arusKas.totalMasuk, arusKas.totalKeluar, arusKas.netto, arusKas.saldoAkhir]);
  const wsAkBln = XLSX.utils.aoa_to_sheet(akBlnRows);
  setLebarKolom(wsAkBln, [22, 18, 18, 18, 20]);
  XLSX.utils.book_append_sheet(wb, wsAkBln, '5. Arus Kas Bulanan');

  // Sheet 6: Piutang Siswa Aktif
  const pRows = [['LAMPIRAN A — PIUTANG SPP SISWA AKTIF'], ['Nama Siswa', 'Sisa Tagihan (Rp)', 'Status']];
  for (const p of siswaInfo.rinciPiutang) pRows.push([p.nama, p.sisa, p.status]);
  pRows.push(['TOTAL PIUTANG SISWA AKTIF', siswaInfo.totalPiutang, '']);
  const wsP = XLSX.utils.aoa_to_sheet(pRows);
  setLebarKolom(wsP, [32, 20, 14]);
  XLSX.utils.book_append_sheet(wb, wsP, '6. Piutang Siswa');

  // Sheet 7: Rincian Titipan Siswa (Pendapatan Diterima di Muka — Rumus PSAK)
  const titipanAktif = (siswaInfo.siswaDetail || []).filter((s) => s.masihTitipan > 0);
  const tRows = [
    ['LAMPIRAN B — PENDAPATAN DITERIMA DI MUKA (TITIPAN PAKET SISWA)'],
    ['Nama Siswa', 'Total Dibayar', 'Durasi (Bln)', 'Bulan Berjalan', 'Sudah Jadi Hak', 'Masih Titipan'],
  ];
  for (const s of titipanAktif) {
    tRows.push([s.nama, s.totalBayar, s.durasiBulan, s.bulanBerjalan, s.sudahJadiHak, s.masihTitipan]);
  }
  tRows.push(['TOTAL TITIPAN SISWA', '', '', '', '', siswaInfo.totalMasihTitipan]);
  const wsTitip = XLSX.utils.aoa_to_sheet(tRows);
  setLebarKolom(wsTitip, [30, 16, 12, 14, 16, 16]);
  XLSX.utils.book_append_sheet(wb, wsTitip, '7. Titipan Siswa');

  // Sheet 8: Jadwal Cicilan Aktif
  const cRows = [['LAMPIRAN C — JADWAL CICILAN AKTIF BELUM DITERIMA'], ['Nama Siswa', 'Cicilan Ke', 'Nominal (Rp)', 'Jatuh Tempo', 'Kondisi']];
  for (const c of tagihanInfo.rinci) {
    cRows.push([c.namaSiswa, c.bulanKe, c.nominal, c.jatuhTempo || '-', c.telat ? 'TERLAMBAT' : 'Menunggu']);
  }
  cRows.push(['TOTAL JADWAL CICILAN', '', tagihanInfo.belumDiterima, '', '']);
  const wsC = XLSX.utils.aoa_to_sheet(cRows);
  setLebarKolom(wsC, [30, 12, 16, 14, 16]);
  XLSX.utils.book_append_sheet(wb, wsC, '8. Jadwal Cicilan');

  // Sheet 9: Buku Besar Transaksi
  const wsT = XLSX.utils.json_to_sheet(barisTransaksiExcel(transaksiLogs));
  setLebarKolom(wsT, [12, 12, 24, 10, 22, 14, 22, 22, 16, 42]);
  XLSX.utils.book_append_sheet(wb, wsT, '9. Buku Besar');

  XLSX.writeFile(wb, namaFile);
};

// Format angka akuntansi resmi: negatif memakai tanda kurung (10.000.000), nol tampil "-"
const fmtAkuntansi = (n, showZeroAsDash = false) => {
  const num = Math.round(Number(n) || 0);
  if (num === 0) return showZeroAsDash ? '-' : '0';
  if (num < 0) return `(${angkaFmt(Math.abs(num))})`;
  return angkaFmt(num);
};

export const unduhPDFLaporan = (lap, namaFile) => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const { info, siswaInfo, tagihanInfo, arusKas, psak } = lap;
  const lr = psak.labaRugi;
  const nr = psak.neraca;
  const ak = psak.arusKas;
  const pm = psak.perubahanModal;
  const KIRI = 14;
  const LEBAR = 182;

  // Kop Resmi Standar Laporan Keuangan (ala PT Akoontan — bersih, formal, berwibawa)
  const gambarKop = (judulLaporan, subPeriode) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text('BIMBEL GEMILANG', 105, 16, { align: 'center' });
    doc.setFontSize(11);
    doc.text(judulLaporan, 105, 22.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(subPeriode, 105, 28, { align: 'center' });
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.6);
    doc.line(KIRI, 31.5, KIRI + LEBAR, 31.5);
    doc.setLineWidth(0.2);
    doc.line(KIRI, 32.5, KIRI + LEBAR, 32.5);
    return 37;
  };

  // Helper tabel standar formal (opsi padat=true untuk Arus Kas agar pas 1 halaman utuh tanpa sisa baris menggantung!)
  const gambarTabelPSAK = (startY, rows, headers = ['Kode & Nama Akun', 'Jumlah (Rp)'], padat = false) => {
    const padV = padat ? 1.15 : 1.85;
    const fSize = padat ? 7.9 : 8.5;
    autoTable(doc, {
      startY,
      head: [headers],
      body: rows.map((r) => [r.label, r.nilai ?? '']),
      theme: 'plain',
      showFoot: 'lastPage',
      margin: { left: KIRI, right: 210 - KIRI - LEBAR, top: 18, bottom: 16 },
      styles: { fontSize: fSize, cellPadding: { top: padV, bottom: padV, left: 2.5, right: 2.5 }, textColor: [30, 41, 59] },
      headStyles: { fillColor: [239, 236, 230], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: fSize },
      columnStyles: {
        0: { cellWidth: LEBAR - 44 },
        1: { cellWidth: 44, halign: 'right' },
      },
      didParseCell: (d) => {
        if (d.section !== 'body') return;
        const meta = rows[d.row.index] || {};
        if (meta.jenis === 'seksi') {
          d.cell.styles.fontStyle = 'bold';
          d.cell.styles.fontSize = padat ? 8.4 : 9.2;
          d.cell.styles.textColor = [15, 23, 42];
          d.cell.styles.cellPadding = { top: padat ? 2.4 : 4, bottom: padat ? 1.1 : 1.8, left: 2.5, right: 2.5 };
        } else if (meta.jenis === 'subseksi') {
          d.cell.styles.fontStyle = 'bold';
          d.cell.styles.fontSize = fSize;
          d.cell.styles.textColor = [51, 65, 85];
          d.cell.styles.cellPadding = { top: padat ? 1.6 : 2.6, bottom: padat ? 0.9 : 1.4, left: 4, right: 2.5 };
        } else if (meta.jenis === 'item') {
          if (d.column.index === 0) d.cell.styles.cellPadding = { top: padat ? 0.95 : 1.5, bottom: padat ? 0.95 : 1.5, left: 7, right: 2.5 };
        } else if (meta.jenis === 'subtotal') {
          d.cell.styles.fontStyle = 'bold';
          d.cell.styles.fillColor = [239, 236, 230];
        } else if (meta.jenis === 'total') {
          d.cell.styles.fontStyle = 'bold';
          d.cell.styles.fontSize = padat ? 8.6 : 9.2;
          d.cell.styles.fillColor = [226, 232, 240];
          d.cell.styles.textColor = [15, 23, 42];
        }
        if (d.column.index === 1 && String(d.cell.text?.[0] || '').startsWith('(')) {
          d.cell.styles.textColor = [185, 28, 28];
        }
      },
      didDrawCell: (d) => {
        if (d.section !== 'body') return;
        const meta = rows[d.row.index] || {};
        if (meta.jenis === 'total') {
          doc.setDrawColor(15, 23, 42);
          doc.setLineWidth(0.45);
          doc.line(d.cell.x, d.cell.y, d.cell.x + d.cell.width, d.cell.y);
          doc.line(d.cell.x, d.cell.y + d.cell.height, d.cell.x + d.cell.width, d.cell.y + d.cell.height);
        }
      },
    });
    return doc.lastAutoTable?.finalY ?? startY;
  };

  // ==================== HALAMAN 1: LAPORAN LABA RUGI ====================
  let y = gambarKop('LAPORAN LABA RUGI', `PERIODE: ${String(info.periodeLabel || '').toUpperCase()}   (Disajikan dalam Rupiah)`);
  const rowsLR = [
    { jenis: 'seksi', label: 'PENDAPATAN USAHA', nilai: '' },
    ...(lr.pendapatanUsaha.length > 0
      ? lr.pendapatanUsaha.map((x) => ({ jenis: 'item', label: `${x.kode} - ${x.nama}`, nilai: fmtAkuntansi(x.jumlah) }))
      : [{ jenis: 'item', label: 'Belum ada pendapatan usaha pada periode ini', nilai: '-' }]),
    { jenis: 'subtotal', label: 'TOTAL PENDAPATAN USAHA', nilai: fmtAkuntansi(lr.totalPendapatanUsaha) },

    { jenis: 'seksi', label: 'BEBAN POKOK JASA (HPP)', nilai: '' },
    ...(lr.hpp.length > 0
      ? lr.hpp.map((x) => ({ jenis: 'item', label: `${x.kode} - ${x.nama}`, nilai: fmtAkuntansi(x.jumlah) }))
      : [{ jenis: 'item', label: '5101 - Beban Honor Mengajar Tentor (HPP Jasa)', nilai: '-' }]),
    { jenis: 'subtotal', label: 'TOTAL BEBAN POKOK JASA', nilai: fmtAkuntansi(lr.totalHpp) },
    { jenis: 'subtotal', label: `LABA / (RUGI) KOTOR   (Margin ${lr.marginKotorPersen}%)`, nilai: fmtAkuntansi(lr.labaKotor) },

    { jenis: 'seksi', label: 'BEBAN OPERASIONAL', nilai: '' },
    ...(lr.bebanOperasional.length > 0
      ? lr.bebanOperasional.map((x) => ({ jenis: 'item', label: `${x.kode} - ${x.nama}`, nilai: fmtAkuntansi(x.jumlah) }))
      : [{ jenis: 'item', label: 'Belum ada beban operasional pada periode ini', nilai: '-' }]),
    { jenis: 'subtotal', label: 'TOTAL BEBAN OPERASIONAL', nilai: fmtAkuntansi(lr.totalBebanOperasional) },
    { jenis: 'subtotal', label: 'LABA / (RUGI) OPERASIONAL', nilai: fmtAkuntansi(lr.labaOperasional) },

    ...(lr.pendapatanLain.length > 0 ? [
      { jenis: 'seksi', label: 'PENDAPATAN LAIN-LAIN (NON-OPERASIONAL)', nilai: '' },
      ...lr.pendapatanLain.map((x) => ({ jenis: 'item', label: `${x.kode} - ${x.nama}`, nilai: fmtAkuntansi(x.jumlah) })),
      { jenis: 'subtotal', label: 'TOTAL PENDAPATAN LAIN-LAIN', nilai: fmtAkuntansi(lr.totalPendapatanLain) },
    ] : []),

    { jenis: 'total', label: `LABA / (RUGI) BERSIH PERIODE BERJALAN`, nilai: fmtAkuntansi(lr.labaBersih) },
  ];
  y = gambarTabelPSAK(y, rowsLR);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const catatanLR = doc.splitTextToSize(
    'Catatan: Laporan Laba Rugi ini disusun 100% dari transaksi aktual buku besar (bukan biaya estimasi). ' +
    'Prive pemilik, transaksi pinjam-meminjam, setor pindah kas antar rekening, dan penyesuaian saldo historis tidak masuk Laba Rugi dan disajikan terpisah di Neraca, Arus Kas, & Perubahan Modal.',
    LEBAR
  );
  doc.text(catatanLR, KIRI, y + 5);

  // ==================== HALAMAN 2: LAPORAN NERACA ====================
  doc.addPage();
  y = gambarKop('LAPORAN NERACA (POSISI KEUANGAN)', `PER TANGGAL ${info.tanggalAcuan}   (Disajikan dalam Rupiah)`);
  const rowsNeraca = [
    { jenis: 'seksi', label: 'ASET', nilai: '' },
    { jenis: 'subseksi', label: 'ASET LANCAR', nilai: '' },
    { jenis: 'item', label: '1110 - Kas Brankas Admin (Tunai)', nilai: fmtAkuntansi(nr.asetLancar.kasAdmin, true) },
    { jenis: 'item', label: '1115 - Kas Tunai Owner', nilai: fmtAkuntansi(nr.asetLancar.kasOwner, true) },
    { jenis: 'item', label: '1120 - Rekening Bank BSI (7373265521)', nilai: fmtAkuntansi(nr.asetLancar.bankBSI, true) },
    { jenis: 'item', label: '1125 - Rekening Bank BCA (8620553205)', nilai: fmtAkuntansi(nr.asetLancar.bankBCA, true) },
    ...(nr.asetLancar.tanpaMetode !== 0 ? [{ jenis: 'item', label: '1199 - Saldo Kas Historis Tanpa Metode', nilai: fmtAkuntansi(nr.asetLancar.tanpaMetode) }] : []),
    { jenis: 'item', label: '1210 - Piutang SPP Siswa Aktif', nilai: fmtAkuntansi(nr.asetLancar.piutangSiswa, true) },
    ...(nr.asetLancar.piutangPinjaman > 0 ? [{ jenis: 'item', label: '1220 - Piutang Pinjaman Pihak Lain (Netto)', nilai: fmtAkuntansi(nr.asetLancar.piutangPinjaman) }] : []),
    { jenis: 'subtotal', label: 'TOTAL ASET LANCAR', nilai: fmtAkuntansi(nr.totalAsetLancar) },

    { jenis: 'subseksi', label: 'ASET TETAP', nilai: '' },
    { jenis: 'item', label: '1500 - Inventaris, Peralatan, & Pembangunan Bimbel', nilai: fmtAkuntansi(nr.asetTetap.inventaris, true) },
    { jenis: 'subtotal', label: 'TOTAL ASET TETAP', nilai: fmtAkuntansi(nr.asetTetap.total) },
    { jenis: 'total', label: 'TOTAL ASET', nilai: fmtAkuntansi(nr.totalAset) },

    { jenis: 'seksi', label: 'LIABILITAS & EKUITAS', nilai: '' },
    { jenis: 'subseksi', label: 'LIABILITAS LANCAR', nilai: '' },
    { jenis: 'item', label: '2110 - Pendapatan Diterima di Muka (Titipan Paket Siswa)', nilai: fmtAkuntansi(nr.liabilitasLancar.titipanSiswa, true) },
    { jenis: 'item', label: '2120 - Utang Honor Mengajar Tentor (Belum Dibayar)', nilai: fmtAkuntansi(nr.liabilitasLancar.utangHonorTentor, true) },
    { jenis: 'subtotal', label: 'TOTAL LIABILITAS LANCAR', nilai: fmtAkuntansi(nr.totalLiabilitas) },

    { jenis: 'subseksi', label: 'EKUITAS', nilai: '' },
    { jenis: 'item', label: '3100 - Modal Pemilik Awal Periode', nilai: fmtAkuntansi(nr.ekuitas.modalAwal ?? 0, true) },
    ...(nr.ekuitas.suntikanModalPeriode > 0 ? [{ jenis: 'item', label: '3110 - Penambahan Modal Pemilik', nilai: fmtAkuntansi(nr.ekuitas.suntikanModalPeriode) }] : []),
    { jenis: 'item', label: '3300 - Laba / (Rugi) Periode Berjalan', nilai: fmtAkuntansi(nr.ekuitas.labaTahunBerjalan) },
    { jenis: 'item', label: '3400 - Prive / Pengambilan Pribadi Pemilik', nilai: fmtAkuntansi(-nr.ekuitas.privePeriode, true) },
    ...(nr.ekuitas.penyesuaianAkrualDanHistoris ? [{ jenis: 'item', label: '3500 - Penyesuaian Akrual (Piutang - Titipan - Utang) & Rekonsiliasi', nilai: fmtAkuntansi(nr.ekuitas.penyesuaianAkrualDanHistoris) }] : []),
    { jenis: 'subtotal', label: 'TOTAL EKUITAS', nilai: fmtAkuntansi(nr.ekuitas.totalEkuitas) },
    { jenis: 'total', label: 'TOTAL LIABILITAS & EKUITAS', nilai: fmtAkuntansi(nr.totalLiabilitasDanEkuitas) },
  ];
  y = gambarTabelPSAK(y, rowsNeraca, ['Kode & Pos Neraca', `Per ${info.tanggalAcuan} (Rp)`]);

  // ==================== HALAMAN 3: LAPORAN ARUS KAS ====================
  doc.addPage();
  y = gambarKop('LAPORAN ARUS KAS', `PERIODE: ${String(info.periodeLabel || '').toUpperCase()}   (Disajikan dalam Rupiah)`);
  const rowsAK = [
    { jenis: 'seksi', label: 'AKTIVITAS OPERASI', nilai: '' },
    { jenis: 'subseksi', label: 'Arus Kas Masuk Operasi', nilai: '' },
    ...ak.operasi.rincianMasuk.map((x) => ({ jenis: 'item', label: `${x.kode} - ${x.nama}`, nilai: fmtAkuntansi(x.jumlah) })),
    { jenis: 'subtotal', label: 'Total Arus Kas Masuk Operasi', nilai: fmtAkuntansi(ak.operasi.masuk) },
    { jenis: 'subseksi', label: 'Arus Kas Keluar Operasi', nilai: '' },
    ...ak.operasi.rincianKeluar.map((x) => ({ jenis: 'item', label: `${x.kode} - ${x.nama}`, nilai: fmtAkuntansi(-x.jumlah) })),
    { jenis: 'subtotal', label: 'Total Arus Kas Keluar Operasi', nilai: fmtAkuntansi(-ak.operasi.keluar) },
    { jenis: 'subtotal', label: 'ARUS KAS BERSIH DARI AKTIVITAS OPERASI', nilai: fmtAkuntansi(ak.operasi.netto) },

    { jenis: 'seksi', label: 'AKTIVITAS INVESTASI', nilai: '' },
    { jenis: 'item', label: 'Pengembalian Pinjaman Pihak Lain', nilai: fmtAkuntansi(ak.investasi.pinjamanMasuk, true) },
    { jenis: 'item', label: 'Pemberian Pinjaman Pihak Lain', nilai: fmtAkuntansi(-ak.investasi.pinjamanKeluar, true) },
    { jenis: 'item', label: 'Pembelian Aset & Inventaris Bimbel', nilai: fmtAkuntansi(-ak.investasi.pembelianAset, true) },
    { jenis: 'subtotal', label: 'ARUS KAS BERSIH DARI AKTIVITAS INVESTASI', nilai: fmtAkuntansi(ak.investasi.netto) },

    { jenis: 'seksi', label: 'AKTIVITAS PENDANAAN', nilai: '' },
    { jenis: 'item', label: 'Suntikan Modal Pemilik', nilai: fmtAkuntansi(ak.pendanaan.suntikanModal, true) },
    { jenis: 'item', label: 'Prive / Pengambilan Pribadi Pemilik', nilai: fmtAkuntansi(-ak.pendanaan.privePemilik, true) },
    { jenis: 'subtotal', label: 'ARUS KAS BERSIH DARI AKTIVITAS PENDANAAN', nilai: fmtAkuntansi(ak.pendanaan.netto) },

    ...(ak.penyesuaianHistoris.netto !== 0 ? [
      { jenis: 'seksi', label: 'REKONSILIASI HISTORIS (NON-MUTASI RIIL — TRANSPARANSI AUDIT)', nilai: '' },
      { jenis: 'item', label: 'Catatan Penyesuaian Saldo Bank Historis (Netto)', nilai: fmtAkuntansi(ak.penyesuaianHistoris.netto) },
    ] : []),

    { jenis: 'subtotal', label: 'KENAIKAN / (PENURUNAN) KAS PERIODE', nilai: fmtAkuntansi(ak.kenaikanKas) },
    { jenis: 'item', label: 'Saldo Awal Kas', nilai: fmtAkuntansi(ak.saldoAwalKas) },
    { jenis: 'total', label: 'SALDO AKHIR KAS (Kas Tunai + Bank BSI + Bank BCA)', nilai: fmtAkuntansi(ak.saldoAkhirKas) },
  ];
  y = gambarTabelPSAK(y, rowsAK, ['Aktivitas Arus Kas', 'Jumlah (Rp)'], true);

  // ==================== HALAMAN 4: LAPORAN PERUBAHAN MODAL & REKAP BULANAN ====================
  doc.addPage();
  y = gambarKop('LAPORAN PERUBAHAN MODAL', `PERIODE: ${String(info.periodeLabel || '').toUpperCase()}   (Disajikan dalam Rupiah)`);
  const rowsPM = [
    { jenis: 'seksi', label: 'MODAL PEMILIK AWAL PERIODE', nilai: '' },
    { jenis: 'item', label: '3100 - Modal Pemilik Awal Periode', nilai: fmtAkuntansi(pm.modalAwal ?? 0, true) },
    { jenis: 'seksi', label: 'PENAMBAHAN MODAL', nilai: '' },
    { jenis: 'item', label: '3110 - Suntikan Modal Pemilik', nilai: fmtAkuntansi(pm.suntikanModal, true) },
    { jenis: 'item', label: '3300 - Laba / (Rugi) Bersih Periode Berjalan', nilai: fmtAkuntansi(pm.labaBersih) },
    { jenis: 'seksi', label: 'PENGURANGAN & PENYESUAIAN MODAL', nilai: '' },
    { jenis: 'item', label: '3400 - Prive / Pengambilan Pribadi Pemilik', nilai: fmtAkuntansi(-pm.privePemilik, true) },
    ...(pm.penyesuaianAkrualDanHistoris ? [{ jenis: 'item', label: '3500 - Penyesuaian Akrual (Piutang - Titipan - Utang) & Rekonsiliasi', nilai: fmtAkuntansi(pm.penyesuaianAkrualDanHistoris) }] : []),
    { jenis: 'subtotal', label: 'PENAMBAHAN / (PENGURANGAN) MODAL BERSIH', nilai: fmtAkuntansi(pm.perubahanBersih) },
    { jenis: 'total', label: `MODAL PEMILIK DI AKHIR PERIODE (${info.tanggalAcuan})`, nilai: fmtAkuntansi(pm.modalAkhir) },
  ];
  y = gambarTabelPSAK(y, rowsPM, ['Komponen Perubahan Modal', 'Jumlah (Rp)']);

  // Ringkasan Arus Kas Bulanan (hanya bulan yg punya aktivitas atau seluruh 12 bulan dengan showFoot: 'lastPage'!)
  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`RINGKASAN MUTASI KAS BULANAN TAHUN ${arusKas.tahun}`, KIRI, y);
  const bulanAktifArus = arusKas.perBulan.filter((b) => b.masuk !== 0 || b.keluar !== 0);
  const dataBulanan = bulanAktifArus.length > 0 ? bulanAktifArus : arusKas.perBulan;
  autoTable(doc, {
    startY: y + 3,
    theme: 'grid',
    showFoot: 'lastPage',
    styles: { fontSize: 8.2, cellPadding: 1.9 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [239, 236, 230], textColor: [15, 23, 42], fontStyle: 'bold' },
    margin: { left: KIRI, right: 210 - KIRI - LEBAR, top: 18, bottom: 18 },
    head: [['Bulan', 'Kas Masuk (Rp)', 'Kas Keluar (Rp)', 'Netto (Rp)', 'Saldo Akhir (Rp)']],
    body: dataBulanan.map((b) => [
      namaBulanDariKey(b.bulan),
      fmtAkuntansi(b.masuk),
      fmtAkuntansi(b.keluar),
      fmtAkuntansi(b.netto),
      fmtAkuntansi(b.saldoAkhirBulan),
    ]),
    foot: [['TOTAL', fmtAkuntansi(arusKas.totalMasuk), fmtAkuntansi(arusKas.totalKeluar), fmtAkuntansi(arusKas.netto), fmtAkuntansi(arusKas.saldoAkhir)]],
    didParseCell: (d) => {
      if ((d.section === 'body' || d.section === 'foot') && d.column.index >= 1) {
        d.cell.styles.halign = 'right';
        if (String(d.cell.text?.[0] || '').startsWith('(')) d.cell.styles.textColor = [185, 28, 28];
      }
    },
  });

  // ==================== HALAMAN 5: LAMPIRAN PIUTANG, TITIPAN, & JADWAL CICILAN ====================
  doc.addPage();
  y = gambarKop('LAMPIRAN & CATATAN ATAS LAPORAN KEUANGAN', `POSISI PER ${info.tanggalAcuan}`);

  // Lampiran A: Piutang Siswa Aktif
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`LAMPIRAN A — DAFTAR PIUTANG SPP SISWA AKTIF (${siswaInfo.rinciPiutang.length} Siswa)`, KIRI, y);
  if (siswaInfo.rinciPiutang.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('Tidak ada piutang SPP — seluruh tagihan siswa aktif sudah lunas.', KIRI, y + 5);
    y += 11;
  } else {
    autoTable(doc, {
      startY: y + 3,
      theme: 'grid',
      showFoot: 'lastPage',
      styles: { fontSize: 7.7, cellPadding: 1.25 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      footStyles: { fillColor: [239, 236, 230], textColor: [15, 23, 42], fontStyle: 'bold' },
      margin: { left: KIRI, right: 210 - KIRI - LEBAR, top: 18, bottom: 16 },
      head: [['Nama Siswa', 'Sisa Tagihan (Rp)', 'Status']],
      body: siswaInfo.rinciPiutang.map((p) => [p.nama, fmtAkuntansi(p.sisa), p.status]),
      foot: [[`TOTAL PIUTANG (${siswaInfo.rinciPiutang.length} siswa)`, fmtAkuntansi(siswaInfo.totalPiutang), '']],
      didParseCell: (d) => {
        if ((d.section === 'body' || d.section === 'foot') && d.column.index === 1) d.cell.styles.halign = 'right';
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 7;
  }

  // Lampiran B: Jadwal Cicilan Aktif Belum Diterima (showFoot: 'lastPage' -> TIDAK PERNAH MUNCUL TENGAH HALAMAN!)
  if (tagihanInfo.rinci.length > 0) {
    if (y > 240) { doc.addPage(); y = 18; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`LAMPIRAN B — JADWAL CICILAN AKTIF BELUM DITERIMA (${tagihanInfo.rinci.length} Jadwal)`, KIRI, y);
    autoTable(doc, {
      startY: y + 3,
      theme: 'grid',
      showFoot: 'lastPage',
      styles: { fontSize: 7.7, cellPadding: 1.25 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      footStyles: { fillColor: [239, 236, 230], textColor: [15, 23, 42], fontStyle: 'bold' },
      margin: { left: KIRI, right: 210 - KIRI - LEBAR, top: 18, bottom: 16 },
      head: [['Nama Siswa', 'Cicilan Ke', 'Nominal (Rp)', 'Jatuh Tempo', 'Status']],
      body: tagihanInfo.rinci.map((c) => [c.namaSiswa, String(c.bulanKe), fmtAkuntansi(c.nominal), c.jatuhTempo || '-', c.telat ? 'TERLAMBAT' : 'Menunggu']),
      foot: [['TOTAL JADWAL CICILAN AKTIF', '', fmtAkuntansi(tagihanInfo.belumDiterima), '', '']],
      didParseCell: (d) => {
        if ((d.section === 'body' || d.section === 'foot') && d.column.index === 2) d.cell.styles.halign = 'right';
        if (d.section === 'body' && d.column.index === 4 && d.cell.text?.[0] === 'TERLAMBAT') d.cell.styles.textColor = [185, 28, 28];
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y) + 9;
  }

  // Catatan Atas Laporan Keuangan (CALK)
  if (y > 235) { doc.addPage(); y = 18; }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('CATATAN ATAS LAPORAN KEUANGAN (CALK)', KIRI, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  const calkLines = doc.splitTextToSize([
    '1. Basis Penyusunan: Laporan Laba Rugi, Neraca, Arus Kas, dan Perubahan Modal disusun 100% berdasarkan transaksi aktual buku besar (finance_logs), tanpa menggunakan biaya tetap estimasi/tebakan.',
    '2. Pemisahan Non-Operasional: Prive Pemilik, Suntikan Modal, Pinjam-Meminjam Pihak Lain, Transfer Pindah Kas antar kantong, dan Penyesuaian Saldo Historis dipisahkan dari Laba Rugi agar kinerja operasional bimbel terlihat objektif.',
    '3. Pendapatan Diterima di Muka (Titipan Siswa - Akun 2110): Dihitung ketat hanya dari uang yang BENAR-BENAR SUDAH DIBAYAR di muka oleh siswa aktif untuk sisa bulan belajar yang belum berjalan (maksimal sebesar uang yang telah dibayarkan).',
    '4. Utang Honor Tentor (Akun 2120): Mencerminkan sesi mengajar tentor yang telah divalidasi namun belum dibayarkan per tanggal neraca (mulai periode pelacakan pelunasan November 2026).',
    '5. Piutang & Jadwal Cicilan: Dihitung dari data siswa aktif terbaru. Angka dalam tanda kurung (xxx) menunjukkan nilai pengurang atau arus keluar.',
  ].join('\n'), LEBAR);
  doc.text(calkLines, KIRI, y + 4.5);

  // Footer Nomor Halaman di Setiap Halaman
  const totalHal = doc.getNumberOfPages();
  for (let i = 1; i <= totalHal; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(KIRI, 286, KIRI + LEBAR, 286);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Bimbel Gemilang — Laporan Keuangan Resmi', KIRI, 291);
    doc.text(`Halaman ${i} dari ${totalHal}  |  Dicetak ${info.dibuatPada}`, KIRI + LEBAR, 291, { align: 'right' });
  }

  doc.save(namaFile);
};
