// tests/cicilanUtils.test.mjs
// Regresi Tahap 1 (2027): menutup 6 celah cicilan 2026
// (Math.ceil meluber, setMonth meluber, bayar beda nominal/parsial,
// baris terakhir bayar kurang hilang dari jadwal, dan geser tenggat resmi).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bagiNominalEksak,
  buatDaftarJatuhTempo,
  buatJadwalCicilan,
  terapkanPembayaranCicilan,
  geserTenggatCicilan,
  isBarisLunas,
} from '../src/utils/cicilanUtils.js';

const sumBelum = (arr) => arr.filter((c) => !isBarisLunas(c)).reduce((s, c) => s + c.nominal, 0);
const sumLunas = (arr) => arr.filter((c) => isBarisLunas(c)).reduce((s, c) => s + c.nominal, 0);

test('bagiNominalEksak: tidak meluber seperti Math.ceil', () => {
  const b3 = bagiNominalEksak(1000000, 3);
  assert.deepEqual(b3, [333333, 333333, 333334]);
  assert.equal(b3.reduce((a, b) => a + b, 0), 1000000);

  const b2 = bagiNominalEksak(1200000, 2);
  assert.deepEqual(b2, [600000, 600000]);
});

test('buatDaftarJatuhTempo: clamp akhir bulan (31 Jan -> 28 Feb, bukan 3 Mar)', () => {
  assert.deepEqual(
    buatDaftarJatuhTempo('2027-01-31', 3),
    ['2027-01-31', '2027-02-28', '2027-03-31']
  );
});

test('buatJadwalCicilan: sum(nominal) === totalTagihan dan pakai customDueDates jika valid', () => {
  const jadwal = buatJadwalCicilan({
    totalTagihan: 1750000,
    tenor: 3,
    tanggalCicilan1: '2027-01-15',
    customDueDates: ['2027-01-15', '2027-02-20', '2027-03-25'],
  });
  assert.equal(jadwal.length, 3);
  assert.equal(sumBelum(jadwal), 1750000);
  assert.equal(jadwal[1].jatuhTempo, '2027-02-20');
  assert.equal(jadwal[2].jatuhTempoAwal, '2027-03-25');
});

test('terapkanPembayaranCicilan: kasus Dhiajeng/Viona/Nathaniel (bayar lebih dari nominal baris #1)', () => {
  const jadwal = buatJadwalCicilan({ totalTagihan: 1200000, tenor: 2, tanggalCicilan1: '2027-01-15' });
  const res = terapkanPembayaranCicilan({
    detailCicilan: jadwal,
    totalTagihan: 1200000,
    totalBayarSebelum: 0,
    nominalBayar: 625000,
    payingIndex: 0,
    tanggalBayar: '2027-01-15',
    noKwitansi: 'KWT-202701-001',
    metode: 'Tunai',
  });
  assert.equal(res.ok, true);
  assert.equal(res.totalBayarBaru, 625000);
  assert.equal(res.sisaBaru, 575000);
  assert.equal(res.detailCicilanBaru[0].nominal, 625000);
  assert.equal(res.detailCicilanBaru[0].status, 'Lunas');
  // Sisa baris #2 otomatis turun ke 575.000 (bukan tetap 600.000!)
  assert.equal(res.detailCicilanBaru[1].nominal, 575000);
  assert.equal(res.detailCicilanBaru[1].status, 'Belum Lunas');
  assert.equal(sumBelum(res.detailCicilanBaru), res.sisaBaru);
  assert.equal(sumLunas(res.detailCicilanBaru), res.totalBayarBaru);
});

test('terapkanPembayaranCicilan: bayar parsial/kurang pada baris #1 -> selisih otomatis masuk baris berikutnya', () => {
  const jadwal = buatJadwalCicilan({ totalTagihan: 1200000, tenor: 2, tanggalCicilan1: '2027-01-15' });
  const res = terapkanPembayaranCicilan({
    detailCicilan: jadwal,
    totalTagihan: 1200000,
    totalBayarSebelum: 0,
    nominalBayar: 400000,
    payingIndex: 0,
    tanggalBayar: '2027-01-15',
    noKwitansi: 'KWT-202701-002',
    metode: 'Tunai',
  });
  assert.equal(res.ok, true);
  assert.equal(res.sisaBaru, 800000);
  assert.equal(res.detailCicilanBaru[0].nominal, 400000);
  assert.equal(res.detailCicilanBaru[1].nominal, 800000);
  assert.equal(sumBelum(res.detailCicilanBaru), 800000);
});

test('terapkanPembayaranCicilan: kasus Wahyu (bayar kurang pada baris TERAKHIR -> otomatis buat baris sisa baru)', () => {
  const jadwal = [
    { bulanKe: 1, nominal: 600000, status: 'Lunas', jatuhTempo: '2027-01-15', tanggalBayar: '2027-01-15' },
    { bulanKe: 2, nominal: 600000, status: 'Belum Lunas', jatuhTempo: '2027-02-15', tanggalBayar: null },
  ];
  const res = terapkanPembayaranCicilan({
    detailCicilan: jadwal,
    totalTagihan: 1200000,
    totalBayarSebelum: 600000,
    nominalBayar: 350000,
    payingIndex: 1,
    tanggalBayar: '2027-02-15',
    noKwitansi: 'KWT-202702-003',
    metode: 'Transfer',
  });
  assert.equal(res.ok, true);
  assert.equal(res.sisaBaru, 250000);
  assert.equal(res.detailCicilanBaru.length, 3);
  assert.equal(res.detailCicilanBaru[1].nominal, 350000);
  assert.equal(res.detailCicilanBaru[1].status, 'Lunas');
  assert.equal(res.detailCicilanBaru[2].nominal, 250000);
  assert.equal(res.detailCicilanBaru[2].status, 'Belum Lunas');
  assert.equal(res.detailCicilanBaru[2].jatuhTempo, '2027-03-15');
  assert.equal(sumBelum(res.detailCicilanBaru), 250000);
});

test('terapkanPembayaranCicilan: lunasi sekaligus 1x -> tidak menyisakan baris Rp 0', () => {
  const jadwal = buatJadwalCicilan({ totalTagihan: 1200000, tenor: 3, tanggalCicilan1: '2027-01-15' });
  const res = terapkanPembayaranCicilan({
    detailCicilan: jadwal,
    totalTagihan: 1200000,
    totalBayarSebelum: 0,
    nominalBayar: 1200000,
    payingIndex: null,
    tanggalBayar: '2027-01-15',
    noKwitansi: 'KWT-202701-004',
    metode: 'Transfer',
  });
  assert.equal(res.ok, true);
  assert.equal(res.lunasPenuh, true);
  assert.equal(res.sisaBaru, 0);
  assert.equal(res.detailCicilanBaru.length, 1);
  assert.equal(res.detailCicilanBaru[0].nominal, 1200000);
  assert.equal(sumBelum(res.detailCicilanBaru), 0);
});

test('terapkanPembayaranCicilan: menolak bayar melebihi sisa tagihan', () => {
  const jadwal = buatJadwalCicilan({ totalTagihan: 600000, tenor: 2, tanggalCicilan1: '2027-01-15' });
  const res = terapkanPembayaranCicilan({
    detailCicilan: jadwal,
    totalTagihan: 600000,
    totalBayarSebelum: 300000,
    nominalBayar: 400000,
    payingIndex: 1,
    tanggalBayar: '2027-02-15',
  });
  assert.equal(res.ok, false);
  assert.match(res.error, /melebihi sisa tagihan/i);
});

test('geserTenggatCicilan: wajib alasan, simpan jatuhTempoAwal & riwayat pergeseran', () => {
  const jadwal = buatJadwalCicilan({ totalTagihan: 1200000, tenor: 2, tanggalCicilan1: '2027-01-15' });
  const gagalAlasan = geserTenggatCicilan({
    detailCicilan: jadwal,
    index: 1,
    tanggalBaru: '2027-02-25',
    alasan: 'oke',
    tanggalHariIni: '2027-02-14',
  });
  assert.equal(gagalAlasan.ok, false);

  const ok = geserTenggatCicilan({
    detailCicilan: jadwal,
    index: 1,
    tanggalBaru: '2027-02-25',
    alasan: 'Orang tua izin mundur ke tanggal gajian 25 Feb',
    tanggalHariIni: '2027-02-14',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.dari, '2027-02-15');
  assert.equal(ok.ke, '2027-02-25');
  assert.equal(ok.detailCicilanBaru[1].jatuhTempo, '2027-02-25');
  assert.equal(ok.detailCicilanBaru[1].jatuhTempoAwal, '2027-02-15');
  assert.equal(ok.detailCicilanBaru[1].riwayatGeserTenggat.length, 1);
});
