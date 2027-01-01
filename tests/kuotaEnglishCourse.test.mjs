// tests/kuotaEnglishCourse.test.mjs
// Regresi Tahap 4 (2027): Credit Burn Rule English Course
// (Hadir = -1, Alfa/Izin Kelas Jalan = -1, Libur/Diganti Tentor = 0,
// batas awal siklus persis tanggalMulai tanpa bug -14 hari, plus deteksi absensi masa telat).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  klasifikasiStatusKuotaEnglish,
  hitungKuotaEnglishCourse,
} from '../src/utils/kuotaEnglishCourse.js';
import { deteksiAbsensiMasaTelat } from '../src/utils/durasiPaket.js';

test('klasifikasiStatusKuotaEnglish: Hadir & Alfa/Izin potong kuota (-1); Libur/Diganti = 0', () => {
  assert.equal(klasifikasiStatusKuotaEnglish('Hadir').potongKuota, true);
  assert.equal(klasifikasiStatusKuotaEnglish('Alfa').potongKuota, true);
  assert.equal(klasifikasiStatusKuotaEnglish('Izin').potongKuota, true);
  assert.equal(klasifikasiStatusKuotaEnglish('Sakit').potongKuota, true);
  assert.equal(klasifikasiStatusKuotaEnglish('Alfa (Kelas Jalan)').potongKuota, true);
  assert.equal(klasifikasiStatusKuotaEnglish('Libur / Diganti Tentor').potongKuota, false);
  assert.equal(klasifikasiStatusKuotaEnglish('Tentor Berhalangan').potongKuota, false);
});

test('hitungKuotaEnglishCourse: Alfa/Izin memotong kuota, Libur Tentor tidak, dan sesi sebelum tanggalMulai diabaikan', () => {
  const res = hitungKuotaEnglishCourse({
    durasiBulan: 1,
    tanggalMulai: '2027-01-10',
    student: { studentId: 'STD-EN27010001', nama: 'Arjuna', totalSesiCustom: 5 },
    attendanceList: [
      // Sesi bulan lalu (3 hari sebelum mulai) -> WAJIB diabaikan (tutup bug -14 hari!)
      { studentId: 'STD-EN27010001', date: '2027-01-07', isEnglishCourse: true, status: 'Hadir' },
      // Sesi valid siklus ini
      { studentId: 'STD-EN27010001', date: '2027-01-10', isEnglishCourse: true, status: 'Hadir' },
      { studentId: 'STD-EN27010001', date: '2027-01-13', isEnglishCourse: true, status: 'Alfa (Kelas Jalan)' },
      { studentId: 'STD-EN27010001', date: '2027-01-17', isEnglishCourse: true, status: 'Izin' },
      // Tentor berhalangan -> 0 sesi
      { studentId: 'STD-EN27010001', date: '2027-01-20', isEnglishCourse: true, status: 'Libur / Diganti Tentor' },
    ],
  });
  assert.equal(res.totalKuota, 5, 'pakai totalSesiCustom prorata 5 sesi');
  assert.equal(res.sesiTerpakai, 3, '1 hadir + 2 tidak hadir kelas jalan = 3 sesi terpakai');
  assert.equal(res.hadirCount, 1);
  assert.equal(res.tidakHadirTerpakaiCount, 2);
  assert.equal(res.sisaSesi, 2);
  assert.equal(res.isHampirHabis, true);
});

test('deteksiAbsensiMasaTelat: habis tgl 12, bayar tgl 24 -> ada hadir = wajib sambung tgl 12; 0 hadir = boleh mulai baru', () => {
  const tetapMasuk = deteksiAbsensiMasaTelat({
    tanggalSelesaiLama: '2027-01-12',
    tanggalBayar: '2027-01-24',
    student: { studentId: 'STD-0727010001', nama: 'Budi' },
    attendanceList: [
      { studentId: 'STD-0727010001', date: '2027-01-15', status: 'Hadir' },
      { studentId: 'STD-0727010001', date: '2027-01-19', status: 'Hadir' },
    ],
  });
  assert.equal(tetapMasuk.wajibSambungLama, true);
  assert.equal(tetapMasuk.modeDisarankan, 'sambung_lama');
  assert.equal(tetapMasuk.jumlahHadir, 2);

  const benarOff = deteksiAbsensiMasaTelat({
    tanggalSelesaiLama: '2027-01-12',
    tanggalBayar: '2027-01-24',
    student: { studentId: 'STD-0727010001', nama: 'Budi' },
    attendanceList: [
      { studentId: 'STD-0727010001', date: '2027-01-10', status: 'Hadir' }, // sebelum habis
    ],
  });
  assert.equal(benarOff.wajibSambungLama, false);
  assert.equal(benarOff.modeDisarankan, 'mulai_baru');
  assert.equal(benarOff.jumlahHadir, 0);
});
