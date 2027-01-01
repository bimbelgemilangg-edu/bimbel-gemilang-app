// tests/kartuCicilanTemplate.test.mjs
// Regresi Tahap 2 (2027): Kartu Cicilan 1/2 A4 Rangkap 2 (Orang Tua + Arsip Admin)
// + Nomor Seri KCL-YYYYMM-NNN + pengisian otomatis riwayat bayar + Struk WA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  prefixKartuCicilanBulan,
  bangunBarisTabelKartu,
  htmlKartuCicilanRangkapDua,
} from '../src/utils/kartuCicilanTemplate.js';
import { buatPesanWaStrukBayar, buatLinkWaStrukBayar } from '../src/utils/penagihanCicilan.js';

test('prefixKartuCicilanBulan: format KCL-YYYYMM-', () => {
  assert.equal(prefixKartuCicilanBulan(new Date('2027-01-15T00:00:00')), 'KCL-202701-');
  assert.equal(prefixKartuCicilanBulan(new Date('2027-12-01T00:00:00')), 'KCL-202712-');
});

test('bangunBarisTabelKartu: menghitung saldo sisa berjalan eksak dan melengkapi min 6 baris', () => {
  const rows = bangunBarisTabelKartu({
    totalTagihanPaket: 1140000,
    riwayatBayar: [
      { tanggal: '2027-01-15', nominal: 570000, metode: 'Tunai', noKwitansi: 'KWT-202701-007' },
    ],
    minimalBaris: 6,
  });
  assert.equal(rows.length, 6);
  assert.equal(rows[0].terisi, true);
  assert.equal(rows[0].nominal, 570000);
  assert.equal(rows[0].sisa, 570000);
  assert.equal(rows[0].noKwitansi, 'KWT-202701-007');
  assert.equal(rows[1].terisi, false);
});

test('htmlKartuCicilanRangkapDua: memuat 2 lembar (Orang Tua & Arsip Admin), garis potong, no seri, dan aturan kwitansi sistem', () => {
  const html = htmlKartuCicilanRangkapDua({
    noKartu: 'KCL-202701-001',
    namaSiswa: 'Nathaniel Ahmad',
    studentId: 'STD-0726110001',
    program: 'SMP - LENGKAP SMP',
    kelas: '7 SMP',
    durasiBulan: 4,
    tanggalMulai: '2027-01-07',
    tanggalSelesai: '2027-05-07',
    totalTagihanPaket: 1140000,
    biayaPendaftaranLunas: 25000,
    tenor: 2,
    detailCicilan: [
      { bulanKe: 1, nominal: 570000, jatuhTempo: '2027-01-07', status: 'Belum Lunas' },
      { bulanKe: 2, nominal: 570000, jatuhTempo: '2027-02-07', status: 'Belum Lunas' },
    ],
    isSalinan: true,
  });
  assert.match(html, /LEMBAR 1 • PEGANGAN ORANG TUA/);
  assert.match(html, /LEMBAR 2 • ARSIP KLIPING ADMIN/);
  assert.match(html, /POTONG DI GARIS INI/);
  assert.match(html, /KCL-202701-001/);
  assert.match(html, /SALINAN/);
  assert.match(html, /No\. Kwitansi Sistem/);
  assert.match(html, /Biaya Pendaftaran 1×/);
});

test('buatPesanWaStrukBayar & buatLinkWaStrukBayar: memuat nomor kwitansi, nominal, sisa, dan pengingat kartu fisik', () => {
  const pesan = buatPesanWaStrukBayar({
    nama: 'Viona Varenzha',
    noKwitansi: 'KWT-202701-012',
    noKartu: 'KCL-202701-003',
    tanggalBayar: '2027-01-15',
    nominal: 565000,
    metode: 'Transfer',
    cicilanKe: 2,
    sisaTagihan: 0,
  });
  assert.match(pesan, /KWT-202701-012/);
  assert.match(pesan, /KCL-202701-003/);
  assert.match(pesan, /LUNAS PENUH/);
  const link = buatLinkWaStrukBayar({ hp: '081234567890', nama: 'Viona', noKwitansi: 'KWT-202701-012', nominal: 565000 });
  assert.ok(link.startsWith('https://api.whatsapp.com/send?phone=6281234567890'));
});
