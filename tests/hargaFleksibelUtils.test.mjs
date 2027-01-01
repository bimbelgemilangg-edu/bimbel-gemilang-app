// tests/hargaFleksibelUtils.test.mjs
// Regresi Patokan Resmi Gemilang Pro + Prorata Sesi English Course (Arjuna)
// + Wajib Kode Alasan Diskon Ekstra + Radar Konfirmasi Owner.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bulatkanKelipatan5000,
  tenorDefaultGemilangPro,
  hitungPaketGemilangPro,
  hitungProrataSesiEnglish,
  validasiPengecualianHarga,
  saringRadarHargaKhusus,
} from '../src/utils/hargaFleksibelUtils.js';

test('bulatkanKelipatan5000: pembulatan rapi untuk tunai desa', () => {
  assert.equal(bulatkanKelipatan5000(93750), 95000);
  assert.equal(bulatkanKelipatan5000(112500), 115000);
  assert.equal(bulatkanKelipatan5000(75000), 75000);
});

test('tenorDefaultGemilangPro: aturan tenor resmi (1, 2, 3, 4, 6)', () => {
  assert.equal(tenorDefaultGemilangPro(1), 1);
  assert.equal(tenorDefaultGemilangPro(2), 2);
  assert.equal(tenorDefaultGemilangPro(4), 2);
  assert.equal(tenorDefaultGemilangPro(5), 2);
  assert.equal(tenorDefaultGemilangPro(6), 3);
  assert.equal(tenorDefaultGemilangPro(8), 3);
  assert.equal(tenorDefaultGemilangPro(9), 4);
  assert.equal(tenorDefaultGemilangPro(12), 4);
  assert.equal(tenorDefaultGemilangPro(18), 6);
});

test('hitungPaketGemilangPro: 1-3 bln diskon 0%, 4-5 bln 5%, >=6 bln 10%, cicilan TANPA diskon lunas & total eksak', () => {
  // 2 bulan jelang TKA: diskon lunas 0% + peringatan lembut
  const p2 = hitungPaketGemilangPro({ hargaBulanan: 300000, durasiBulan: 2, tanggalMulai: '2027-02-01' });
  assert.equal(p2.persenDiskonLunas, 0);
  assert.equal(p2.diskonLunasResmi, 0);
  assert.equal(p2.hargaLunas, 600000);
  assert.equal(p2.tenorDefault, 2);
  assert.equal(p2.totalCicilan, 600000);
  assert.equal(p2.peringatanDurasiPendek, true);

  // 4 bulan SMP 7-8 (kasus Viona & Nathaniel): Lunas diskon 5% = 1.140.000; Cicilan utuh 1.200.000 (2x 600rb)
  const p4 = hitungPaketGemilangPro({ hargaBulanan: 300000, durasiBulan: 4, tanggalMulai: '2027-01-31' });
  assert.equal(p4.persenDiskonLunas, 5);
  assert.equal(p4.diskonLunasResmi, 60000);
  assert.equal(p4.hargaLunas, 1140000);
  assert.equal(p4.totalCicilan, 1200000);
  assert.equal(p4.nominalCicilan, 600000);
  assert.equal(p4.tanggalSelesai, '2027-05-31');
  assert.equal(p4.peringatanDurasiPendek, false);

  // 6 bulan SMP 9 + TKA (350rb x 6 = 2.100.000): Lunas diskon 10% = 1.890.000; Cicilan 3x @700.000
  const p6 = hitungPaketGemilangPro({ hargaBulanan: 350000, durasiBulan: 6, tanggalMulai: '2027-01-01' });
  assert.equal(p6.persenDiskonLunas, 10);
  assert.equal(p6.diskonLunasResmi, 210000);
  assert.equal(p6.hargaLunas, 1890000);
  assert.equal(p6.tenorDefault, 3);
  assert.equal(p6.totalCicilan, 2100000);
  assert.equal(p6.rincianCicilan.reduce((a, b) => a + b, 0), 2100000);
});

test('hitungProrataSesiEnglish: kasus Arjuna (5 sesi dari 8 sesi/bln @Rp 150.000)', () => {
  const r = hitungProrataSesiEnglish({
    hargaBulanan: 150000,
    jumlahSesi: 5,
    sesiPerBulan: 8,
    tanggalMulai: '2027-01-12',
  });
  assert.equal(r.totalSesiCustom, 5);
  assert.equal(r.nominalProrata, 95000);
  assert.equal(r.tanggalSelesai, '2027-01-31');
});

test('validasiPengecualianHarga: harga patokan = bebas; diskon ekstra wajib kode alasan + catatan', () => {
  assert.equal(validasiPengecualianHarga({ hargaKatalog: 1140000, hargaDeal: 1140000 }).perluKonfirmasiOwner, false);
  assert.equal(validasiPengecualianHarga({ hargaKatalog: 1200000, hargaDeal: 1140000, kodeAlasan: '', catatan: 'promo' }).ok, false);
  const ok = validasiPengecualianHarga({
    hargaKatalog: 1200000,
    hargaDeal: 1100000,
    kodeAlasan: 'ARAHAN_OWNER',
    catatan: 'Arahan Owner via WA untuk potongan kakak adik',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.selisih, 100000);
});

test('saringRadarHargaKhusus: memisahkan menunggu, cek_ulang, dan sah', () => {
  const res = saringRadarHargaKhusus([
    { id: '1', jenis: 'harga_khusus_pendaftaran', selisihPenawaran: 100000, createdAtMs: 300 },
    { id: '2', jenis: 'bebas_biaya_pendaftaran', nominalDibebaskan: 25000, statusKonfirmasiOwner: 'sah', createdAtMs: 200 },
    { id: '3', jenis: 'override_telat_bayar', statusKonfirmasiOwner: 'menunggu', createdAtMs: 400 },
  ]);
  assert.equal(res.semua.length, 3);
  assert.equal(res.menunggu.length, 2);
  assert.equal(res.sah.length, 1);
});
