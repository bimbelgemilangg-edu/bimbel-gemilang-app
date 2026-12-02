// src/utils/kodeSoalSiswa.js
// ============================================================
// KODE SOAL PENDEK UNTUK SISWA (20 Okt 2026, permintaan owner):
// siswa mengerjakan di sistem TETAPI mencoret proses di buku tulis;
// supaya sinkron, tiap soal memakai kode pendek yang MUDAH DITULIS
// di buku dan MUDAH DICARI kembali di aplikasi, mis. "MTK-1017-07".
//
// Sifat kode:
//   • STABIL per butir: nomor = posisi soal di paket (bukan urutan
//     tampil yang diacak anti-nyontek) -> kode teman sebelah tidak
//     pernah sama untuk soal berbeda, dan kode tak berubah saat
//     siswa membuka ulang;
//   • terbaca manusia: token mapel + tanggal terbit paket (MMDD) +
//     nomor urut dua digit;
//   • sidik jari kode sumber buku ([UTBK2024/...]) tetap ditampilkan
//     sebagai pelengkap bila ada, karena itu rujukan cetakannya.
// MURNI & TERUJI.
// ============================================================

import { kodePaketTampil, parseKodePaket } from './kodePaket.js';

const TOKEN_MAPEL = {
  matematika: 'MTK',
  'bahasa indonesia': 'BIND',
  'bahasa inggris': 'BING',
  fisika: 'FIS',
  kimia: 'KIM',
  biologi: 'BIO',
  geografi: 'GEO',
  sosiologi: 'SOS',
  ekonomi: 'EKO',
  'tps/penalaran umum': 'TPU',
  'tps/pengetahuan kuantitatif': 'TKU',
  literasi: 'LIT',
};

/** Token mapel 3-4 huruf; fallback tiga huruf pertama tanpa spasi. */
export function tokenMapel(mapel = '') {
  const m = String(mapel || '').trim().toLowerCase();
  if (TOKEN_MAPEL[m]) return TOKEN_MAPEL[m];
  const bersih = m.replace(/[^a-z]/g, '');
  return (bersih.slice(0, 4) || 'UMUM').toUpperCase();
}

/** Tanggal kunci paket 'YYYYMMDD' dari kodePaket (GM-..-20261017-..) atau createdAt. */
export function tanggalKeyPaket(paket = {}) {
  const kode = String(paket.kodePaket || '');
  const m = kode.match(/(\d{8})/);
  if (m) return m[1];
  const d = typeof paket.createdAt?.toDate === 'function' ? paket.createdAt.toDate() : new Date(paket.createdAt || paket.waktuBuka || 0);
  if (!Number.isNaN(d.getTime()) && d.getFullYear() > 2000) {
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }
  return '00000000';
}

/**
 * Kode pendek satu soal — TERHUBUNG dengan kode paket di kop naskah:
 * diambil dari kodePaketTampil (GM-<JEN>-<JENIS>-<YYYYMMDD>-<SUFFIX>)
 * menjadi `<JEN>-<SUFFIX>-<NN>` mis. SMP-0800-07. Nomor = posisi soal
 * di paket (stabil walau urutan tampil diacak). Paket lama tanpa
 * kodePaket mendapat kode arsip ber-suffix id dokumen (tetap stabil).
 * @param {object} args { paket, nomor }
 */
export function kodeSoalSiswa({ paket = {}, nomor = 0 } = {}) {
  const u = parseKodePaket(kodePaketTampil(paket));
  const jen = u ? u.jenjang : 'SMP';
  const suf = u ? u.suffix : (String(paket.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || '01');
  return `${jen}-${suf}-${String(Number(nomor) || 0).padStart(2, '0')}`;
}

/** Cocokkan kueri pencarian siswa terhadap kode/nomor (toleran spasi/huruf kecil). */
export function cocokCariKode(kode = '', kueri = '') {
  const k = String(kode).toLowerCase().replace(/[\s-]+/g, '');
  const q = String(kueri || '').toLowerCase().replace(/[\s-]+/g, '');
  if (!q) return true;
  return k.includes(q);
}

/**
 * Generator kode soal UNIK & mudah ditulis tangan di Buku Besar untuk Kelas Pendampingan:
 * Format: `#<MAPEL>-B<BAB>P<PAKET>-<NO>` (contoh: `#MTK-B1P1-01`, `#MTK-B1P2-01`, `#MTK-B2P1-06`, `#BIN-B1P1-03`).
 * - Tidak akan pernah bentrok antara Paket 1, Paket 2, Bab 1, Bab 2, maupun antar mapel.
 * - Kode persis sama di layar siswa (walau urutan diacak anti-nyontek) dan di lembar cetak gunting-tempel.
 */
export function buatKodeSoalPendampingan({
  mapel = '',
  subtesKode = '',
  babNomor = 1,
  paketUrut = 1,
  nomor = 1,
} = {}) {
  const kodeSub = String(subtesKode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  let tok = kodeSub;
  if (!tok || tok === 'TKA' || tok === 'UTBK') {
    const m = String(mapel || '').toLowerCase();
    if (m.includes('penalaran matematika')) tok = 'PM';
    else if (m.includes('kuantitatif')) tok = 'PK';
    else if (m.includes('penalaran umum')) tok = 'PU';
    else if (m.includes('bacaan')) tok = 'PBM';
    else if (m.includes('pemahaman umum')) tok = 'PPU';
    else if (m.includes('matematika') || m.includes('numerasi')) tok = 'MTK';
    else if (m.includes('indonesia')) tok = 'BIN';
    else if (m.includes('inggris')) tok = 'BIG';
    else if (m.includes('ipa') || m.includes('sains')) tok = 'IPA';
    else tok = tokenMapel(mapel).slice(0, 3);
  }
  const bab = Math.max(1, Number(babNomor) || 1);
  const pkt = Math.max(1, Number(paketUrut) || 1);
  const no = String(Math.max(1, Number(nomor) || 1)).padStart(2, '0');
  return `#${tok}-B${bab}P${pkt}-${no}`;
}

/**
 * Menghitung nomor urut paket berikutnya (1, 2, 3, ...) untuk kombinasi jenjang + mapel + bab
 * agar Paket 2 di bab yang sama mendapat kode P2, Paket 3 mendapat P3, dst.
 */
export function hitungPaketUrutBerikutnya(daftarTerbitan = [], { jenjang = '', mapel = '', subtesKode = '', babNomor = 1 } = {}) {
  const jNorm = String(jenjang || '').trim().toUpperCase();
  const mNorm = String(mapel || '').trim().toLowerCase();
  const sNorm = String(subtesKode || '').trim().toUpperCase();
  const bab = Math.max(1, Number(babNomor) || 1);

  const cocok = (daftarTerbitan || []).filter((p) => {
    if (!p) return false;
    const pj = String(p.jenjang || '').trim().toUpperCase();
    if (pj && jNorm && pj !== jNorm) return false;
    const pm = String(p.mapel || p.subtes || '').trim().toLowerCase();
    const ps = String(p.subtesKode || '').trim().toUpperCase();
    const samaMapel = (sNorm && ps && sNorm === ps) || (mNorm && pm && (pm.includes(mNorm) || mNorm.includes(pm)));
    if (!samaMapel) return false;
    return Math.max(1, Number(p.babNomor) || 1) === bab;
  });

  const maxUrut = cocok.reduce((mx, p) => Math.max(mx, Number(p.paketUrut || 0)), 0);
  return Math.max(cocok.length + 1, maxUrut + 1);
}

export default {
  tokenMapel,
  tanggalKeyPaket,
  kodeSoalSiswa,
  cocokCariKode,
  buatKodeSoalPendampingan,
  hitungPaketUrutBerikutnya,
};
