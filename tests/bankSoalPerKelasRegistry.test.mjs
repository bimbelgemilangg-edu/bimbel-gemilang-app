// tests/bankSoalPerKelasRegistry.test.mjs
import assert from 'node:assert/strict';
import {
  daftarKelasPerJenjang,
  ambilKatalogModulKelas,
  ambilBankSoalResmiPerKelas,
  ekstrakKelasAngka,
  cekDokumenCocokKelasKetat,
  normalisasiKodeMapelStandar,
  pilihSoalAcakTerarah,
} from '../src/data/bankSoalPerKelasRegistry.js';

// 1. Verifikasi ekstrakKelasAngka
assert.equal(ekstrakKelasAngka('7 SMP'), 7);
assert.equal(ekstrakKelasAngka('Kelas 8A'), 8);
assert.equal(ekstrakKelasAngka('9B'), 9);
assert.equal(ekstrakKelasAngka('10 SMA'), 10);
assert.equal(ekstrakKelasAngka('X IPA 1'), 10);
assert.equal(ekstrakKelasAngka('XI MIPA'), 11);
assert.equal(ekstrakKelasAngka('XII'), 12);
assert.equal(ekstrakKelasAngka('6 SD'), 6);
assert.equal(ekstrakKelasAngka('Semua'), null);

// 2. Verifikasi normalisasi kode mapel
assert.equal(normalisasiKodeMapelStandar('mtk'), 'MTK');
assert.equal(normalisasiKodeMapelStandar('Matematika'), 'MTK');
assert.equal(normalisasiKodeMapelStandar('bind'), 'BIN');
assert.equal(normalisasiKodeMapelStandar('Bahasa Indonesia'), 'BIN');
assert.equal(normalisasiKodeMapelStandar('bing'), 'BIG');
assert.equal(normalisasiKodeMapelStandar('Bahasa Inggris'), 'BIG');
assert.equal(normalisasiKodeMapelStandar('ipa'), 'IPA');
assert.equal(normalisasiKodeMapelStandar('ips'), 'IPS');

// 3. Verifikasi jumlah soal & folder per jenjang
const smpList = daftarKelasPerJenjang('SMP');
assert.deepEqual(smpList.map((x) => x.kelas), [7, 8, 9]);
assert.equal(smpList[0].jumlahSoal, 837);
assert.equal(smpList[1].jumlahSoal, 1025);
assert.equal(smpList[2].jumlahSoal, 1035);

const smaList = daftarKelasPerJenjang('SMA');
assert.deepEqual(smaList.map((x) => x.kelas), [10, 11, 12]);
assert.equal(smaList[0].jumlahSoal, 628);
assert.equal(smaList[1].jumlahSoal, 0);
assert.equal(smaList[1].status, 'menyusul');
assert.equal(smaList[2].jumlahSoal, 0);

// 4. PAGAR KERAS ANTI-SALAH-KELAS: Kelas 7 tidak pernah tercampur Kelas 8/9/10
const mtk7 = ambilBankSoalResmiPerKelas({ kelas: 7, mapelKode: 'MTK' });
assert.equal(mtk7.length, 168);
assert.ok(mtk7.every((s) => s.kelas === 7 && s.jenjang === 'SMP' && s.babId.startsWith('smp7-mtk-')));

const mtk9 = ambilBankSoalResmiPerKelas({ kelas: 9, mapelKode: 'MTK' });
assert.equal(mtk9.length, 208);
assert.ok(mtk9.every((s) => s.kelas === 9 && s.jenjang === 'SMP' && s.babId.startsWith('smp9-mtk-')));

const mtk10 = ambilBankSoalResmiPerKelas({ kelas: 10, mapelKode: 'MTK' });
assert.equal(mtk10.length, 208);
assert.ok(mtk10.every((s) => s.kelas === 10 && s.jenjang === 'SMA' && s.babId.startsWith('sma10-mtk-')));

// Kelas menyusul wajib kosong (tidak bocor dari kelas lain)
assert.equal(ambilBankSoalResmiPerKelas({ kelas: 11, mapelKode: 'MTK' }).length, 0);
assert.equal(ambilBankSoalResmiPerKelas({ kelas: 6, mapelKode: 'MTK' }).length, 0);

// 5. Sinkronisasi 100% Katalog Modul PDF <-> Bank Soal untuk seluruh 101 bab
let totalBab = 0;
for (const k of [7, 8, 9, 10]) {
  const mapels = ambilKatalogModulKelas(k);
  assert.ok(mapels.length > 0, `Kelas ${k} wajib punya mapel`);
  for (const m of mapels) {
    for (const b of m.babs) {
      totalBab += 1;
      assert.ok(b.pdfUrl, `Bab ${b.babId} wajib punya pdfUrl`);
      assert.ok(b.jumlahSoal > 0, `Bab ${b.babId} wajib punya soal master`);
    }
  }
}
assert.equal(totalBab, 101);

// 6. Verifikasi cekDokumenCocokKelasKetat (anti bocor TKA & anti salah kelas Firestore)
assert.equal(cekDokumenCocokKelasKetat({ kelas: '7 SMP', materi: 'Bilangan Bulat' }, 7), true);
assert.equal(cekDokumenCocokKelasKetat({ kelas: '9 SMP', materi: 'SPLDV' }, 7), false);
assert.equal(cekDokumenCocokKelasKetat({ kelas: '7 SMP', paket: 'TKA SMP Paket A' }, 7), false);
assert.equal(cekDokumenCocokKelasKetat({ materi: 'Tanpa label kelas' }, 7), false);

// 7. Verifikasi pilihSoalAcakTerarah tanpa duplikat
const acak10 = pilihSoalAcakTerarah(mtk7, 10);
assert.equal(acak10.length, 10);
assert.equal(new Set(acak10.map((s) => s.id)).size, 10);

console.log('✅ SEMUA TEST REGISTRY FOLDER SOAL PER KELAS LULUS (3.525 soal · 101 bab PDF)!');
