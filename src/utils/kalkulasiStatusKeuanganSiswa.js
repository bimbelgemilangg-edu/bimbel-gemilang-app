// src/utils/kalkulasiStatusKeuanganSiswa.js
// Fungsi murni (tanpa dependensi Firebase) untuk menghitung ulang status keuangan
// dan status akses akun siswa setelah transaksi di finance_logs dihapus (salah input).

import { tambahBulanKeTanggal } from './durasiPaket.js';

function getTodayWibStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Menghitung state baru dokumen `students` setelah satu dokumen `finance_logs` dihapus.
 *
 * Aturan bisnis:
 * - Jika `deletedLog` bukan pemasukan siswa (`type !== 'Pemasukan'` atau tanpa `studentId`),
 *   dokumen siswa tidak berubah (`shouldUpdateStudent: false`).
 * - Jika `Perpanjangan Paket` / `Upgrade Paket` dihapus:
 *   kembalikan `tanggalSelesai`, `tanggalMulai`, `durasiBulan`, `totalTagihan`, dan `totalBayar`.
 * - Jika pembayaran reguler (`SPP / Cicilan`, dll) dihapus:
 *   kurangi `totalBayar` sesuai nominal transaksi yang dihapus (dan sinkronkan dengan sisa log).
 * - Jika setelah penghapusan masa aktif sudah habis (`tanggalSelesai < todayStr`) ATAU
 *   tidak ada lagi pembayaran tunai/transfer valid yang tersisa (`newTotalBayar <= 0` atau
 *   tidak ada sisa log pemasukan valid), maka akun siswa otomatis diblokir:
 *   `isBlocked: true`, `status: 'Nonaktif'`, `keringananAktif: false`.
 */
export function hitungStatusPascaHapusLog({
  student,
  remainingLogs = [],
  deletedLog,
  todayStr = getTodayWibStr(),
}) {
  if (!student || !deletedLog || !deletedLog.studentId || deletedLog.type !== 'Pemasukan') {
    return {
      shouldUpdateStudent: false,
      studentPatch: {},
      autoBlocked: false,
      alasan: 'Bukan transaksi pemasukan siswa',
    };
  }

  const amount = Math.max(0, parseInt(deletedLog.amount || 0, 10) || 0);
  const isTunaiTransfer = deletedLog.method !== 'Cicilan';
  const isPerpanjangan =
    deletedLog.category === 'Perpanjangan Paket' ||
    deletedLog.category === 'Upgrade Paket';

  const remainingValidCashLogs = (remainingLogs || []).filter(
    (l) =>
      l &&
      l.id !== deletedLog.id &&
      l.type === 'Pemasukan' &&
      l.method !== 'Cicilan'
  );
  const sumRemainingCash = remainingValidCashLogs.reduce(
    (acc, l) => acc + Math.max(0, parseInt(l.amount || 0, 10) || 0),
    0
  );

  let newTanggalSelesai = student.tanggalSelesai || null;
  let newTanggalMulai = student.tanggalMulai || null;
  let newDurasiBulan = Math.max(0, parseInt(student.durasiBulan || 0, 10) || 0);
  let newTotalTagihan = Math.max(0, parseInt(student.totalTagihan || 0, 10) || 0);

  if (isPerpanjangan) {
    const durasi = Math.max(0, parseInt(deletedLog.durasiTambah || 0, 10) || 0);
    if (deletedLog.tanggalSelesaiSebelum !== undefined) {
      newTanggalSelesai = deletedLog.tanggalSelesaiSebelum || null;
      if (deletedLog.tanggalMulaiSebelum !== undefined) {
        newTanggalMulai = deletedLog.tanggalMulaiSebelum || null;
      }
      if (deletedLog.durasiBulanSebelum !== undefined) {
        newDurasiBulan = Math.max(0, parseInt(deletedLog.durasiBulanSebelum || 0, 10) || 0);
      } else if (durasi > 0) {
        newDurasiBulan = Math.max(0, newDurasiBulan - durasi);
      }
      newTotalTagihan = Math.max(0, newTotalTagihan - amount);
    } else if (durasi > 0) {
      if (student.tanggalSelesai) {
        newTanggalSelesai =
          tambahBulanKeTanggal(String(student.tanggalSelesai).slice(0, 10), -durasi) ||
          student.tanggalSelesai;
      }
      newDurasiBulan = Math.max(0, newDurasiBulan - durasi);
      newTotalTagihan = Math.max(0, newTotalTagihan - amount);
    }
  }

  let newTotalBayar = Math.max(0, parseInt(student.totalBayar || 0, 10) || 0);
  if (isTunaiTransfer) {
    newTotalBayar = Math.max(0, newTotalBayar - amount);
  }
  if (sumRemainingCash === 0) {
    newTotalBayar = 0;
  } else if (newTotalBayar > sumRemainingCash) {
    newTotalBayar = sumRemainingCash;
  }
  if (newTotalTagihan > 0 && newTotalBayar > newTotalTagihan) {
    newTotalBayar = newTotalTagihan;
  }

  const tanggalSelesaiIso = newTanggalSelesai ? String(newTanggalSelesai).slice(0, 10) : '';
  const masaAktifMasihBerlaku = Boolean(tanggalSelesaiIso && tanggalSelesaiIso >= todayStr);
  const masihAdaPembayaranValid = newTotalBayar > 0 && remainingValidCashLogs.length > 0;

  const autoBlocked = !masaAktifMasihBerlaku || !masihAdaPembayaranValid;

  const studentPatch = {
    totalTagihan: newTotalTagihan,
    totalBayar: newTotalBayar,
    durasiBulan: newDurasiBulan,
    ...(newTanggalMulai !== null ? { tanggalMulai: newTanggalMulai } : {}),
    ...(newTanggalSelesai !== null ? { tanggalSelesai: newTanggalSelesai } : {}),
    ...(autoBlocked
      ? {
          isBlocked: true,
          status: 'Nonaktif',
          keringananAktif: false,
        }
      : {
          isBlocked: false,
          status: 'Aktif',
        }),
  };

  return {
    shouldUpdateStudent: true,
    studentPatch,
    autoBlocked,
    alasan: autoBlocked
      ? !masaAktifMasihBerlaku
        ? 'Masa aktif paket habis setelah transaksi dihapus'
        : 'Tidak ada pembayaran valid yang tersisa'
      : 'Masih ada pembayaran & masa aktif valid',
  };
}
