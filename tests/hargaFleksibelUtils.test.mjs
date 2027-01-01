// tests/hargaFleksibelUtils.test.mjs
// Regresi Tahap 3 (2027): Prorata Mingguan (Reguler/TKA), Prorata per Sesi
// (English Course kasus Arjuna), Wajib Kode Alasan Diskon/Harga Khusus,
// dan saringan Radar Konfirmasi Harga Khusus untuk Portal Owner.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bulatkanKelipatan5000,
  hitungProrataMingguan,
  hitungProrataSesiEnglish,
  validasiPengecualianHarga,
  saringRadarHargaKhusus,
} from '../src/utils/hargaFleksibelUtils.js';

test('bulatkanKelipatan5000: pembulatan rapi untuk tunai desa', () => {
  assert.equal(bulatkanKelipatan5000(93750), 95000);
  assert.equal(bulatkanKelipatan5000(112500), 115000);
  assert.equal(bulatkanKelipatan5000(75000), 75000);
  assert.equal(bulatkanKelipatan5000(0), 0);
});

test('hitungProrataMingguan: 6 minggu jelang TKA dari tarif Rp 300.000/bln', () => {
  const r = hitungProrataMingguan({
    hargaBulanan: 300000,
    jumlahMinggu: 6,
    tanggalMulai: '2027-02-01',
  });
  assert.equal(r.tarifPerMinggu, 75000);
  assert.equal(r.nominalProrata, 450000);
  assert.equal(r.tanggalSelesai, '2027-03-15');
});

test('hitungProrataSesiEnglish: kasus Arjuna (5 sesi dari 8 sesi/bln @Rp 150.000)', () => {
  const r = hitungProrataSesiEnglish({
    hargaBulanan: 150000,
    jumlahSesi: 5,
    sesiPerBulan: 8,
    tanggalMulai: '2027-01-12',
  });
  assert.equal(r.totalSesiCustom, 5);
  assert.equal(r.nominalProrata, 95000); // 150.000 / 8 * 5 = 93.750 -> 95.000
  assert.equal(r.tanggalSelesai, '2027-01-31');
});

test('validasiPengecualianHarga: harga sama = bebas; harga beda wajib kode alasan + catatan', () => {
  const normal = validasiPengecualianHarga({ hargaKatalog: 600000, hargaDeal: 600000 });
  assert.equal(normal.ok, true);
  assert.equal(normal.perluKonfirmasiOwner, false);

  const tanpaKode = validasiPengecualianHarga({ hargaKatalog: 600000, hargaDeal: 500000, kodeAlasan: '', catatan: 'promo' });
  assert.equal(tanpaKode.ok, false);

  const catatanPendek = validasiPengecualianHarga({ hargaKatalog: 600000, hargaDeal: 500000, kodeAlasan: 'ARAHAN_OWNER', catatan: 'ok' });
  assert.equal(catatanPendek.ok, false);

  const sah = validasiPengecualianHarga({
    hargaKatalog: 600000,
    hargaDeal: 500000,
    kodeAlasan: 'MEPET_UJIAN',
    catatan: 'Siswa kelas 6 tinggal 2 bulan menuju TKA',
  });
  assert.equal(sah.ok, true);
  assert.equal(sah.perluKonfirmasiOwner, true);
  assert.equal(sah.selisih, 100000);
});

test('saringRadarHargaKhusus: memisahkan menunggu, cek_ulang, dan sah', () => {
  const res = saringRadarHargaKhusus([
    { id: '1', jenis: 'harga_khusus_pendaftaran', selisihPenawaran: 100000, createdAtMs: 300 },
    { id: '2', jenis: 'bebas_biaya_pendaftaran', nominalDibebaskan: 25000, statusKonfirmasiOwner: 'sah', createdAtMs: 200 },
    { id: '3', jenis: 'geser_tenggat_cicilan', statusKonfirmasiOwner: 'cek_ulang', createdAtMs: 400 },
    { id: '4', jenis: 'hapus_transaksi_keuangan', createdAtMs: 500 }, // bukan radar harga khusus
  ]);
  assert.equal(res.semua.length, 3);
  assert.equal(res.menunggu.length, 1);
  assert.equal(res.cekUlang.length, 1);
  assert.equal(res.sah.length, 1);
  assert.equal(res.totalPerluPerhatian, 2);
  assert.equal(res.totalPotonganMenunggu, 100000);
});
