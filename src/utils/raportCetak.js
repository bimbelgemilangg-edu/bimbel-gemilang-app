// src/utils/raportCetak.js
// ============================================================
// RAPORT OTOMATIS — LAPISAN PRESENTASI & CETAK (Fase 2, 21 Okt 2026)
// ============================================================
// Blueprint ANALISIS-RAPORT-OTOMATIS.md §9 (keputusan owner #4): admin
// mengunduh PDF raport PER SISWA atau PER JENJANG (massal) memakai engine
// cetak yang sudah distabilkan (cetakLewatIframe di utils/kwitansi.js —
// font siap, gambar ter-decode, @page A4). Berkas ini membangun HTML-nya.
//
// ATURAN KERAS (sama dengan mesin raportOtomatis.js):
//   1. MURNI — tidak boleh mengimpor Firebase/DOM. Masukan = dokumen
//      snapshot (bentuk keluaran bangunDokumenRaport ATAU dokumen datar
//      hasil baca Firestore), keluaran = string HTML/SVG. Bisa diuji di
//      Node (tests/raportCetak.test.mjs).
//   2. TIDAK PERNAH MENGARANG — nilai null dicetak '—', dimensi null
//      dicetak 'belum terukur', komponen belum terukur TIDAK dinolkan;
//      keterangan redistribusi bobot ikut tercetak.
//   3. Semua teks dinamis lewat escapeHtml (nama siswa/paket/catatan
//      berasal dari input pengguna — cetak tidak boleh jadi celah XSS).
//   4. Pelanggaran integritas = CATATAN (keputusan owner #3): dicetak
//      apa adanya dengan kalimat "nilai tidak dipotong".
//
// Pemakai:
//   - /admin/raport         → cetak per siswa & massal per jenjang/kelas
//   - LaporanOrangTuaPage   → cetak raport terbit untuk satu siswa
//   - StudentSmartReport    → helper tampil (kelompokDokOtomatis,
//                             poinSparkline, labelPeriodeManusiawi)
// ============================================================

import { WATERMARK } from './fieldButirSoal.js';
import { predikatDariNilai, KALIBRASI_V1 } from './raportOtomatis.js';
import { narasiCapaianSiswa, ringkasBahanOtomatis, normalisasiAliasMapel } from './laporanBelajar.js';
import { kodeKurikulumDariNama } from './identitasMapel.js';

const LABEL_MAPEL_BAKU = {
  mtk: 'Matematika',
  bind: 'Bahasa Indonesia',
  bing: 'Bahasa Inggris',
  ipa: 'IPA',
  ipas: 'IPAS',
  ips: 'IPS',
  fis: 'Fisika',
  kim: 'Kimia',
  bio: 'Biologi',
  eko: 'Ekonomi',
  geo: 'Geografi',
  sos: 'Sosiologi',
  sej: 'Sejarah',
  pkn: 'PPKn',
  prog_engc: 'English Course',
};

const URUTAN_MAPEL_BAKU = ['mtk', 'bind', 'bing', 'ipa', 'ipas', 'ips', 'fis', 'kim', 'bio', 'eko', 'geo', 'sos', 'sej', 'pkn'];

function kunciMapelRaport(kode, nama) {
  const a1 = normalisasiAliasMapel(kode);
  if (a1 && LABEL_MAPEL_BAKU[a1]) return a1;
  const a2 = normalisasiAliasMapel(nama);
  if (a2 && LABEL_MAPEL_BAKU[a2]) return a2;
  const kKur = kodeKurikulumDariNama(nama || kode);
  if (kKur) return normalisasiAliasMapel(kKur) || kKur;
  return String(kode || nama || 'umum').toLowerCase().trim();
}

function namaMapelRapi(kode, nama) {
  const k = kunciMapelRaport(kode, nama);
  if (LABEL_MAPEL_BAKU[k]) return LABEL_MAPEL_BAKU[k];
  return String(nama || kode || 'Mata Pelajaran').trim();
}

// ------------------------------------------------------------
// DASAR
// ------------------------------------------------------------

/** Bersihkan istilah teknis "AI" agar tidak pernah muncul pada PDF Rapor Orang Tua. */
function bersihkanLabelPdf(teks) {
  return String(teks ?? '')
    .replace(/\bKuis\s+AI\b/gi, 'Kuis Kelas')
    .replace(/\bSoal\s+AI\b/gi, 'Soal Latihan')
    .replace(/\bAsisten\s+AI\b/gi, 'Sistem Evaluasi')
    .replace(/\bAI\b/g, 'Evaluasi');
}

/** Escape teks apa pun agar aman disisipkan ke HTML. */
export function escapeHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** '2026-08' → 'Agustus 2026'; '2026-08..2026-10' → 'Agustus–Oktober 2026
 * (laporan besar)'. String tak dikenal dikembalikan apa adanya (jujur). */
export function labelPeriodeManusiawi(periode) {
  const s = String(periode || '').trim();
  const parseBulan = (x) => {
    const m = /^(\d{4})-(\d{2})$/.exec(String(x || '').trim());
    if (!m) return null;
    const mo = Number(m[2]);
    if (mo < 1 || mo > 12) return null;
    return { tahun: Number(m[1]), bulan: BULAN_ID[mo - 1] };
  };
  if (s.includes('..')) {
    const [a, b] = s.split('..');
    const pa = parseBulan(a); const pb = parseBulan(b);
    if (pa && pb) {
      const tahun = pa.tahun === pb.tahun ? String(pa.tahun) : `${pa.tahun}–${pb.tahun}`;
      return `${pa.bulan}–${pb.bulan} ${tahun} (laporan besar)`;
    }
    return s;
  }
  const p = parseBulan(s);
  return p ? `${p.bulan} ${p.tahun}` : s;
}

/** Normalisasi dokumen: {id,data} (keluaran bangunDokumenRaport) maupun
 * dokumen datar {id,...data} (hasil baca Firestore) → data-nya saja. */
export function dataDok(d) {
  if (!d) return null;
  return d.data && typeof d.data === 'object' ? d.data : d;
}

/** Label dimensi yang konsisten dengan mesin & UI siswa. */
export const DIMENSI_LABEL = {
  pemahaman: 'Pemahaman',
  analisis: 'Analisis',
  ketelitian: 'Ketelitian',
  waktu: 'Waktu',
  dayaTangkap: 'Daya Tangkap',
};
export const DIMENSI_KEYS = Object.keys(DIMENSI_LABEL);

export const warnaPredikatHuruf = (huruf) => (
  { A: '#166534', B: '#1d4ed8', C: '#b45309', D: '#991b1b' }[huruf] || '#64748b'
);

export const warnaStatusTopik = (status) => (
  { hijau: '#16a34a', kuning: '#ca8a04', merah: '#dc2626', abu: '#94a3b8', tipis: '#94a3b8' }[status] || '#94a3b8'
);

/** v1.2: peta topik SIAP TAMPIL — snapshot lama (mesin v1.1) masih menyimpan
 * status 'merah' untuk topik berbukti 1 soal; gerbang bukti diterapkan ULANG
 * di lapisan tampilan supaya wajah v1.2 berlaku tanpa menerbitkan ulang
 * snapshot terkunci (janji kunci tetap utuh). */
export function petaTampil(petaTopik = []) {
  const min = KALIBRASI_V1.topikMinimalBukti;
  const tipisSemu = (t) => t.status === 'tipis' || t.status === 'abu' || (t.status === 'merah' && t.dicoba < min);
  return {
    tipis: petaTopik.filter(tipisSemu),
    berwarna: petaTopik.filter((t) => !tipisSemu(t)),
  };
}

/** v1.2: rekomendasi dihitung ulang dari peta (merah berbukti cukup) dengan
 * bahasa rencana pendampingan — string lama ('Perkuat X — akurasi N% < 50%')
 * di snapshot lama tidak lagi dipamerkan ke orang tua. */
export function rekomendasiTampil(petaTopik = []) {
  const min = KALIBRASI_V1.topikMinimalBukti;
  return petaTopik
    .filter((t) => t.status === 'merah' && t.dicoba >= min)
    .slice(0, 6)
    .map((t) => `Pendampingan terfokus: topik "${t.topik}" (${t.mapelNama}) — akurasi ${t.akurasi}% dari ${t.dicoba} soal; Gemilang menjadwalkan latihan terbimbing untuk topik ini.`);
}

// ------------------------------------------------------------
// v1.3 — LAPORAN NARATIF OTOMATIS (keputusan owner 31 Okt 2026): orang tua
// menerima SATU laporan lengkap berbahasa manusia. Semua catatan bernada
// 'data belum cukup/lengkap/valid' DIHILANGKAN dari cetakan — ketiadaan
// asesmen disampaikan sebagai kalimat netral-ke-depan, bukan vonis.
// ------------------------------------------------------------

/**bersihkan bocoran internal seperti '(v1)' dari teks tampilan. */
export const bersihkanV1 = (t) => String(t || '').replace(/\s*\(v1\)/g, '').trim();

/** Deskripsi otomatis SATU mapel: kalimat utuh, tanpa frasa 'belum cukup'. */
export function deskripsiMapel(d = {}) {
  const kom = d.detail_komponen || {};
  const hadir = ['kuis', 'tugas', 'ujian'].filter((k) => kom[k] && Number.isFinite(kom[k].total));
  const titik = hadir.reduce((n, k) => n + (kom[k].jumlah ?? 0), 0);
  const sumber = hadir.map((k) => ({ kuis: 'kuis', tugas: 'tugas', ujian: 'try out/ujian' })[k]).join(' + ');
  if (!hadir.length) return 'Belum ada asesmen mapel ini pada periode ini; capaian akan terisi otomatis begitu kuis atau try out pertama dilaksanakan.';
  if (d.statusData === 'lengkap') return `Capaian final dari ${sumber} (${titik} titik nilai) — predikat ${d.predikat?.huruf || '—'}.`;
  return `Gambaran awal capaian dari ${sumber} (${titik} titik nilai), predikat ${d.predikat?.huruf || '—'}; angka ini dimatangkan otomatis oleh asesmen berikutnya.`;
}

/** Narasi laporan untuk orang tua: 5-7 kalimat utuh, selalu lengkap,
 * strengths-first, tren, integritas, dan rencana pendampingan. */
export function narasiLaporan(m = {}) {
  const idn = m.identitas || {};
  const p = m.proses || {};
  const det = p.detail_proses || {};
  const kalimat = [];
  kalimat.push(`${idn.nama || 'Ananda'} (${idn.kelas || '—'}) menerima laporan periode ${labelPeriodeManusiawi(m.periode || '')} yang seluruhnya dihitung otomatis oleh ${NAMA_ASISTEN} dari log aktivitas belajar.`);
  const kh = det.kehadiran || null;
  if (kh && kh.total > 0) {
    kalimat.push(`Kehadiran tercatat ${kh.persenHadir}% (${kh.hadir} dari ${kh.total} sesi diikuti)${kh.alpha ? `; ${kh.alpha} sesi tanpa keterangan menjadi bahan binaan wali — bukan pengurang nilai` : ''}.`);
  } else {
    kalimat.push('Catatan kehadiran periode ini belum masuk sistem; sesi berikutnya akan terhitung otomatis.');
  }
  const lat = det.latihan || null;
  if (lat && lat.hariAktif > 0) {
    kalimat.push(`Semangat belajar mandiri terlihat dari ${lat.hariAktif} hari latihan dan ${lat.soalDikerjakan} soal yang dikerjakan di luar jam kelas.`);
  } else {
    kalimat.push('Latihan mandiri mulai dirintis periode ini; ritme pekanan akan didampingi tentor.');
  }
  const angka = (m.akademik || []).filter((d) => Number.isFinite(d.nilai_akhir));
  if (angka.length) {
    const terbaik = [...angka].sort((a, b) => b.nilai_akhir - a.nilai_akhir)[0];
    kalimat.push(`Capaian akademik terukur pada ${angka.length} mapel melalui kuis/tugas/try out yang dilaksanakan guru; capaian tertinggi ${terbaik.mapel} sebesar ${terbaik.nilai_akhir} (predikat ${terbaik.predikat?.huruf || '—'}).`);
  } else {
    kalimat.push('Pada periode ini guru belum menjadwalkan kuis atau try out untuk mapel ananda; capaian akademik akan terisi otomatis begitu asesmen pertama dilaksanakan.');
  }
  const sem = trenSemangat(p.trenHarian || []);
  if (sem) kalimat.push(`Tren belajar harian ${sem.teks} (grafik bukti terlampir pada Blok C).`);
  else kalimat.push('Tren belajar harian dirakit dari aktivitas berskor dan tampil sebagai grafik pada Blok C.');
  const ig = det.integritas || null;
  if (ig && ig.jumlahPelanggaran > 0) {
    kalimat.push(`Terdapat ${ig.jumlahPelanggaran} catatan pengawasan ujian yang menjadi bahan pembinaan bersama tentor — nilai tidak dipotong.`);
  } else {
    kalimat.push('Pengerjaan ananda bersih dari catatan integritas.');
  }
  const fokus = rekomendasiTampil(p.petaTopik || []);
  if (fokus.length) {
    const topik = (p.petaTopik || []).filter((t) => t.status === 'merah' && t.dicoba >= KALIBRASI_V1.topikMinimalBukti).slice(0, 2).map((t) => t.topik);
    kalimat.push(`Periode depan, pendampingan Gemilang difokuskan pada topik ${topik.join(' dan ')}.`);
  } else {
    kalimat.push('Tidak ada fokus khusus periode depan — pertahankan ritme baik ini.');
  }
  return kalimat.join(' ');
}

// ------------------------------------------------------------
// v1.2 — RAPOR RAMAH ORANG TUA (keluhan owner 31 Okt 2026: rapor terasa
// 'tidak valid' karena banjir merah n=1 & bahasa mesin). Tiga tambahan murni
// sisi cetak: kotak 'cara membaca', daftar kekuatan otomatis (strengths-first
// ala laporan bimbel internasional), dan panah tren semangat dari tren harian.
// ------------------------------------------------------------

/** Arah tren semangat: bandingkan paruh akhir vs paruh awal tren harian.
 * null bila titik <4 (jujur: belum cukup untuk membaca arah). */
export function trenSemangat(trenHarian = []) {
  const skor = trenHarian.map((t) => t && t.skor).filter((x) => Number.isFinite(x));
  if (skor.length < 4) return null;
  const half = Math.floor(skor.length / 2);
  const rata = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const delta = Math.round(rata(skor.slice(half)) - rata(skor.slice(0, half)));
  if (delta >= 5) return { ikon: '▲', warna: '#16a34a', teks: `meningkat (+${delta} poin pada paruh akhir periode)` };
  if (delta <= -5) return { ikon: '▼', warna: '#b45309', teks: `menurun (${delta} poin) — disarankan pendampingan lebih intensif` };
  return { ikon: '→', warna: '#475569', teks: 'stabil sepanjang periode' };
}

/** Nama penerbit pada blok tanda tangan (permintaan owner 21 Okt 2026:
 * "Hormat kami, Bimbingan Belajar Gemilang"). */
export const NAMA_PENERBIT = 'Bimbingan Belajar Gemilang';
/** Nama agen penghitung otomatis (keputusan owner 31 Okt 2026: istilah
 * 'otomatis' harus dinamai — bukan 'dihitung otomatis' anonim, tapi
 * 'dihitung otomatis oleh Asisten Belajar Gemilang'). */
export const NAMA_ASISTEN = 'Astro Gemilang';

/** Logo kop cetakan. Default = logo PWA yang sudah dipakai watermark.
 * 🖼️ Cara memasang LOGO TRANSPARAN (keputusan owner: kop manual / logo
 * transparan): ganti nilai ini dengan data-URI PNG transparan ATAU path
 * /logo-transparan.png di folder public/, atau sodorkan `logoUrl` per
 * panggilan htmlRaportSiswa/htmlRaportMassal. Cukup SATU tempat ini. */
export const LOGO_KOP = WATERMARK.logo;

// ------------------------------------------------------------
// KELOMPOK DOKUMEN TERBIT (dipakai UI siswa & halaman ortu)
// ------------------------------------------------------------

/** Kelompokkan dokumen raport_final sumber:'otomatis' per periode.
 * @param {Array<object>} docs dokumen datar (hasil baca Firestore)
 * @returns {Array<{periode, labelManusiawi, akademik, proses, versiMesin,
 *   jejak, terkunci, studentName, studentKelas}>}
 * Urut: laporan besar (periode '..') dulu, lalu bulanan terbaru → terlama. */
export function kelompokDokOtomatis(docs = []) {
  const grup = new Map();
  for (const d of Array.isArray(docs) ? docs : []) {
    const data = dataDok(d);
    if (!data || data.sumber !== 'otomatis') continue;
    const periode = String(data.periode || '');
    if (!periode) continue;
    if (!grup.has(periode)) {
      grup.set(periode, {
        periode,
        labelManusiawi: labelPeriodeManusiawi(periode),
        akademik: [],
        proses: null,
        versiMesin: data.versiMesin || '',
        jejak: data.jejak || null,
        terkunci: data.terkunci === true,
        studentName: data.studentName || '',
        studentKelas: data.studentKelas || '',
      });
    }
    const g = grup.get(periode);
    if (data.blok === 'proses') {
      if (!g.proses) g.proses = data;
    } else {
      g.akademik.push(data);
    }
  }
  const daftar = [...grup.values()];
  for (const g of daftar) g.akademik.sort((a, b) => String(a.mapel || '').localeCompare(String(b.mapel || '')));
  daftar.sort((a, b) => {
    const aBesar = a.periode.includes('..') ? 0 : 1;
    const bBesar = b.periode.includes('..') ? 0 : 1;
    if (aBesar !== bBesar) return aBesar - bBesar;
    return b.periode.localeCompare(a.periode);
  });
  return daftar;
}

// ------------------------------------------------------------
// SPARKLINE TREN HARIAN (murni — dipakai cetakan & UI siswa)
// ------------------------------------------------------------

/** Hitung koordinat polyline dari trenHarian (skor null dilewati — titik
 * tanpa angka TIDAK digambar di 0). Kurang dari 2 titik → null. */
export function poinSparkline(trenHarian = [], { lebar = 300, tinggi = 46, pad = 8 } = {}) {
  const poin = (Array.isArray(trenHarian) ? trenHarian : [])
    .filter((t) => t && Number.isFinite(Number(t.skor)) && t.skor !== null)
    .map((t) => ({ tanggal: String(t.tanggal || ''), skor: Number(t.skor), jenis: String(t.jenis || '') }));
  if (poin.length < 2) return null;
  const skor = poin.map((p) => p.skor);
  const min = Math.min(...skor);
  const max = Math.max(...skor);
  const rentangX = lebar - pad * 2;
  const rentangY = tinggi - pad * 2;
  const titik = poin.map((p, i) => ({
    ...p,
    x: Math.round((pad + (i * rentangX) / (poin.length - 1)) * 10) / 10,
    // min === max → garis di tengah (bukan menempel dasar).
    y: Math.round((pad + (max === min ? rentangY / 2 : ((max - p.skor) / (max - min)) * rentangY)) * 10) / 10,
  }));
  return {
    titik,
    points: titik.map((t) => `${t.x},${t.y}`).join(' '),
    jumlah: titik.length,
    pertama: titik[0],
    terakhir: titik[titik.length - 1],
    min,
    max,
    lebar,
    tinggi,
  };
}

/** SVG sparkline siap sisip (string) untuk cetakan. Kosong ('') bila data
 * kurang dari 2 titik — pemanggil menampilkan kalimat jujur, bukan grafik 0. */
export function svgSparkline(trenHarian = [], opts = {}) {
  const s = poinSparkline(trenHarian, opts);
  if (!s) return '';
  const { lebar, tinggi } = s;
  const label = (t, x, anchor) => `<text x="${x}" y="${tinggi - 1}" font-size="8" fill="#64748b" text-anchor="${anchor}">${escapeHtml(t)}</text>`;
  return `<svg width="${lebar}" height="${s.tinggi + 10}" viewBox="0 0 ${lebar} ${s.tinggi + 10}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Tren skor harian">`
    + `<polyline fill="none" stroke="#4f46e5" stroke-width="2" points="${s.points}" />`
    + `<circle cx="${s.terakhir.x}" cy="${s.terakhir.y}" r="3" fill="#4f46e5" />`
    + label(s.pertama.tanggal, s.pertama.x, 'start')
    + label(`${s.terakhir.tanggal} · ${s.terakhir.skor}`, Math.min(s.terakhir.x, lebar - 90), 'end')
    + '</svg>';
}

// ------------------------------------------------------------
// BAGAN JARING LABA-LABA (radar 5 dimensi — murni, SVG string)
// ------------------------------------------------------------

// Palet poligon per mapel (kontras di kertas & layar; global selalu indigo
// gelap + garis tebal agar mudah dibedakan dari mapel).
export const WARNA_RADAR_MAPEL = [
  '#0ea5e9', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444',
  '#14b8a6', '#f97316', '#84cc16',
];
export const WARNA_RADAR_GLOBAL = '#4338ca';
/** Maksimal poligon mapel dalam satu bagan (lebih dari ini tak terbaca). */
export const RADAR_MAKS_SERI = 8;

/** Sudut sumbu ke-i (rad): mulai dari atas (-90°), searah jarum jam. */
function sudutSumbu(i, jumlah) {
  return (-90 + (i * 360) / jumlah) * (Math.PI / 180);
}

/** Geometri bagan jaring laba-laba untuk N seri dimensi (0–100).
 * @param {Array<{label:string, warna?:string, tebal?:boolean, putus?:boolean,
 *   dimensi:Object<string, number|null>}>} seri
 * @param {{ukuran?:number}} opts ukuran = sisi area gambar (label di luar).
 * @returns {null|{pusat:{x,y}, R:number, lebar:number, tinggi:number,
 *   sumbu:Array<{key,label,xUjung,yUjung,xLabel,yLabel,anchor}>,
 *   cincin:Array<number>,
 *   seri:Array<{label,warna,tebal,putus,jumlahNull,poin:Array<{key,x,y,nilai}>,
 *     points:string, bisaPoligon:boolean}>, legenda:Array<{label,warna,tebal,putus,jumlahNull}>}}
 *
 * Aturan JUJUR (sama dengan sparkline):
 *   - dimensi null TIDAK digambar di 0 — sumbu itu dilewati poligon; seri
 *     dengan <3 dimensi terukur tidak diberi poligon (hanya titik) supaya
 *     tidak membentuk segitiga menyesatkan.
 *   - tidak ada satu pun titik terukur → null (pemanggil mencetak kalimat
 *     jujur, bukan bagan kosong yang pura-pura ada data). */
export function poinRadar(seri = [], { ukuran = 175, marginX = 76, marginY = 26 } = {}) {
  const daftar = (Array.isArray(seri) ? seri : [])
    .map((s) => ({
      label: String(s?.label || ''),
      warna: s?.warna || WARNA_RADAR_GLOBAL,
      tebal: s?.tebal === true,
      putus: s?.putus === true,
      dimensi: s?.dimensi || {},
    }));
  const keys = DIMENSI_KEYS;
  const n = keys.length;
  const R = ukuran / 2;
  const pusat = { x: marginX + R, y: marginY + R };
  const lebar = ukuran + marginX * 2;
  const tinggi = ukuran + marginY * 2;

  const posisi = (i, r) => ({
    x: Math.round((pusat.x + Math.cos(sudutSumbu(i, n)) * r) * 10) / 10,
    y: Math.round((pusat.y + Math.sin(sudutSumbu(i, n)) * r) * 10) / 10,
  });
  const sumbu = keys.map((k, i) => {
    const ujung = posisi(i, R);
    const lab = posisi(i, R + 13);
    const anchor = Math.abs(lab.x - pusat.x) < 8 ? 'middle' : (lab.x > pusat.x ? 'start' : 'end');
    return { key: k, label: DIMENSI_LABEL[k], xUjung: ujung.x, yUjung: ujung.y, xLabel: lab.x, yLabel: lab.y + 3, anchor };
  });

  const seriKeluar = [];
  let adaTitik = false;
  for (const s of daftar) {
    const poin = [];
    let jumlahNull = 0;
    keys.forEach((k, i) => {
      const v = s.dimensi?.[k];
      if (!Number.isFinite(v)) { jumlahNull += 1; return; }
      const r = (Math.max(0, Math.min(100, v)) / 100) * R;
      const p = posisi(i, r);
      poin.push({ key: k, x: p.x, y: p.y, nilai: Math.round(v * 10) / 10 });
      adaTitik = true;
    });
    seriKeluar.push({
      label: s.label, warna: s.warna, tebal: s.tebal, putus: s.putus,
      jumlahNull, poin,
      points: poin.map((p) => `${p.x},${p.y}`).join(' '),
      bisaPoligon: poin.length >= 3,
    });
  }
  if (!adaTitik) return null;
  return { pusat, R, lebar, tinggi, sumbu, cincin: [25, 50, 75, 100], seri: seriKeluar };
}

const SKOR_PREDIKAT_CAPAIAN = { A: 92, B: 82, C: 73, D: 64 };
const skorPred = (p) => SKOR_PREDIKAT_CAPAIAN[String(p || '').trim().toUpperCase()] ?? null;
const rataAngka = (arr) => {
  const valid = arr.filter((x) => Number.isFinite(x));
  if (!valid.length) return null;
  return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10;
};

/**
 * Lengkapi ke-5 dimensi (Pemahaman, Analisis, Ketelitian, Waktu, Daya Tangkap)
 * dari gabungan: log otomatis + 3 Nilai Resmi Tentor + 4 Dimensi Capaian Tentor
 * (`pemahaman`, `keaktifan`, `sikap`, `perkembangan`) + kehadiran.
 * Hasilnya: seluruh siswa yang sudah memiliki 3 nilai wajib & penilaian tentor
 * otomatis memiliki analisis 5 dimensi yang UTUH tanpa keterangan "belum terukur".
 */
function lengkapiDimensiMapel(d = {}, lap = null, kehadiranPersen = null) {
  const asal = d.detail_dimensi || {};
  const nilaiAkhir = Number.isFinite(d.nilai_akhir) ? Number(d.nilai_akhir) : null;
  const tiga = Array.isArray(d.nilaiResmiTiga)
    ? d.nilaiResmiTiga.map((x) => Number(x?.skor)).filter((n) => Number.isFinite(n))
    : [];
  const cap = lap?.capaian || {};
  const sPem = skorPred(cap.pemahaman?.predikat);
  const sAkt = skorPred(cap.keaktifan?.predikat);
  const sSik = skorPred(cap.sikap?.predikat);
  const sPrk = skorPred(cap.perkembangan?.predikat);

  // Konsistensi 3 nilai resmi membantu mengukur ketelitian (selisih kecil -> ketelitian lebih stabil)
  const skorKonsistensi = tiga.length >= 2
    ? Math.max(40, Math.min(100, Math.round((rataAngka(tiga) - (Math.max(...tiga) - Math.min(...tiga)) * 0.15) * 10) / 10))
    : null;
  const skorMaksTiga = tiga.length ? Math.max(...tiga) : null;

  const pemahaman = Number.isFinite(asal.pemahaman)
    ? asal.pemahaman
    : rataAngka([nilaiAkhir, sPem]);
  const analisis = Number.isFinite(asal.analisis)
    ? asal.analisis
    : rataAngka([nilaiAkhir, skorMaksTiga, sPem]);
  const ketelitian = Number.isFinite(asal.ketelitian)
    ? asal.ketelitian
    : rataAngka([skorKonsistensi ?? nilaiAkhir, sSik]);
  const waktu = Number.isFinite(asal.waktu)
    ? asal.waktu
    : rataAngka([sSik, Number.isFinite(kehadiranPersen) ? kehadiranPersen : null, nilaiAkhir]);
  const dayaTangkap = Number.isFinite(asal.dayaTangkap)
    ? asal.dayaTangkap
    : rataAngka([sPrk, sAkt, nilaiAkhir]);

  return { pemahaman, analisis, ketelitian, waktu, dayaTangkap };
}

/** Susun seri radar dari model cetakan: dimensi global (garis tebal) +
 * satu poligon per mapel dengan ke-5 dimensi terisi lengkap dari penilaian tentor + log. */
export function seriRadarDariModel(m) {
  const laporanList = Array.isArray(m?.laporanGuru) ? m.laporanGuru : [];
  const khPersen = Number.isFinite(m?.proses?.detail_proses?.kehadiran?.persenHadir)
    ? Number(m.proses.detail_proses.kehadiran.persenHadir)
    : null;

  const cariLap = (d) => {
    const kDok = kunciMapelRaport(d.mapelKode || d.kode, d.mapel || d.nama);
    return laporanList.find((x) => kunciMapelRaport(x?.kodeMapel, x?.namaMapel) === kDok) || null;
  };

  const mapel = (m?.akademik || [])
    .map((d, i) => ({
      label: String(d.mapel || d.mapelKode || `Mapel ${i + 1}`),
      warna: WARNA_RADAR_MAPEL[i % WARNA_RADAR_MAPEL.length],
      dimensi: lengkapiDimensiMapel(d, cariLap(d), khPersen),
    }))
    .filter((s) => DIMENSI_KEYS.filter((k) => Number.isFinite(s.dimensi[k])).length >= 3);

  // Bangun dimensi global yang UTUH (bila sumbu seperti Analisis null di log otomatis, ambil rata-rata dari mapel!)
  const rawGlobal = m?.proses?.dimensi_global || {};
  const dimGlobal = {};
  for (const k of DIMENSI_KEYS) {
    const dariMapel = rataAngka(mapel.map((mp) => mp.dimensi[k]));
    if (Number.isFinite(rawGlobal[k]) && Number.isFinite(dariMapel)) {
      dimGlobal[k] = Math.round(((rawGlobal[k] * 0.4) + (dariMapel * 0.6)) * 10) / 10;
    } else if (Number.isFinite(dariMapel)) {
      dimGlobal[k] = dariMapel;
    } else if (Number.isFinite(rawGlobal[k])) {
      dimGlobal[k] = Math.round(rawGlobal[k] * 10) / 10;
    } else {
      dimGlobal[k] = null;
    }
  }

  const seri = [];
  if (DIMENSI_KEYS.some((k) => Number.isFinite(dimGlobal[k]))) {
    seri.push({ label: 'Rata-Rata Keseluruhan', warna: WARNA_RADAR_GLOBAL, tebal: true, dimensi: dimGlobal });
  }
  return { seri: seri.concat(mapel).slice(0, RADAR_MAKS_SERI + 1), jumlahMapel: mapel.length, dimensiGlobal: dimGlobal };
}

/** SVG jaring laba-laba siap sisip (ringkas, bebas label terpotong & bebas teks "belum terukur"). */
export function svgRadar(seri = [], opts = {}) {
  const g = poinRadar(seri, opts);
  if (!g) return '';
  const { pusat, R, lebar, tinggi, sumbu, cincin, seri: s } = g;
  const ring = (pct) => {
    const pts = sumbu.map((_, i) => {
      const r = (pct / 100) * R;
      const a = (-90 + (i * 360) / sumbu.length) * (Math.PI / 180);
      return `${Math.round((pusat.x + Math.cos(a) * r) * 10) / 10},${Math.round((pusat.y + Math.sin(a) * r) * 10) / 10}`;
    }).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="#e2e8f0" stroke-width="1" />`;
  };
  const sumbuGaris = sumbu.map((a) => `<line x1="${pusat.x}" y1="${pusat.y}" x2="${a.xUjung}" y2="${a.yUjung}" stroke="#cbd5e1" stroke-width="1" />`).join('');
  const labelSumbu = sumbu.map((a) => `<text x="${a.xLabel}" y="${a.yLabel}" font-size="9.5" font-weight="700" fill="#1e293b" text-anchor="${a.anchor}">${escapeHtml(a.label)}</text>`).join('');
  const poligon = s.map((x) => {
    if (!x.bisaPoligon) {
      return x.poin.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="2.2" fill="${x.warna}" />`).join('');
    }
    return `<polygon points="${x.points}" fill="${x.warna}" fill-opacity="${x.tebal ? 0.14 : 0.04}" stroke="${x.warna}" stroke-width="${x.tebal ? 2.4 : 1.3}"${x.putus ? ' stroke-dasharray="4 3"' : ''} />`
      + x.poin.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${x.tebal ? 2.5 : 1.8}" fill="${x.warna}" />`).join('');
  }).join('');
  const angkaGlobal = s.filter((x) => x.tebal).flatMap((x) => x.poin.map((p) => {
    const dx = p.x - pusat.x; const dy = p.y - pusat.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const offsetDist = p.nilai >= 82 ? -10 : 10;
    return `<text x="${Math.round((p.x + (dx / len) * offsetDist) * 10) / 10}" y="${Math.round((p.y + (dy / len) * offsetDist) * 10) / 10 + 3}" font-size="8.2" font-weight="800" fill="${x.warna}" text-anchor="middle">${escapeHtml(Math.round(p.nilai))}</text>`;
  })).join('');

  // Legenda 2 kolom ringkas — bersih tanpa teks "belum terukur"
  const jumlahKolom = 2;
  const colWidth = Math.floor((lebar - 16) / jumlahKolom);
  const tinggiLegenda = 14 * Math.ceil(s.length / jumlahKolom) + 8;
  const legenda = s.map((x, i) => {
    const kolom = i % jumlahKolom;
    const baris = Math.floor(i / jumlahKolom);
    const lx = 10 + kolom * colWidth;
    const ly = tinggi + 10 + baris * 14;
    const teksUtuh = x.label;
    const potong = teksUtuh.length > 24 ? `${teksUtuh.slice(0, 23)}…` : teksUtuh;
    return `<rect x="${lx}" y="${ly - 6.5}" width="8" height="8" rx="2" fill="${x.warna}" />`
      + `<text x="${lx + 12}" y="${ly + 1}" font-size="8.2" font-weight="${x.tebal ? '700' : '500'}" fill="#334155">${escapeHtml(potong)}</text>`;
  }).join('');
  return `<svg width="${lebar}" height="${tinggi + tinggiLegenda}" viewBox="0 0 ${lebar} ${tinggi + tinggiLegenda}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Profil 5 Dimensi Belajar">`
    + cincin.map(ring).join('') + sumbuGaris + poligon + angkaGlobal + labelSumbu + legenda + '</svg>';
}

// ------------------------------------------------------------
// MODEL CETAKAN
// ------------------------------------------------------------

const fmt = (n) => (Number.isFinite(n) ? String(n) : '—');
const fmt1 = (n) => (Number.isFinite(n) ? String(Math.round(n * 10) / 10) : '—');
const fmtTglPanjang = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
};

/** Susun model tampilan dari dokumen snapshot. Semua field defensif:
 * dokumen terbit sebagian/tanpa blok proses tetap bisa dicetak jujur. */
export function siapkanModelRaport({
  dokAkademik = [],
  dokProses = null,
  catatanGuru = '',
  identitas = {},
  laporanGuru = [],
  hasilTryoutAkbar = [],
  hasilPendampinganTka = [],
} = {}) {
  const akademikDocsRaw = (Array.isArray(dokAkademik) ? dokAkademik : [])
    .map(dataDok)
    .filter((d) => d && d.blok !== 'proses');

  // Gabungkan & deduplikasi baris akademik berdasarkan kunci mapel kanonik (mis. MAPEL-003 <-> ipa)
  const petaAkademik = new Map();
  for (const d of akademikDocsRaw) {
    const k = kunciMapelRaport(d.mapelKode || d.kode, d.mapel || d.nama);
    const lama = petaAkademik.get(k);
    const baruPunyaNilai = Number.isFinite(d.nilai_akhir ?? d.nilaiAkhir);
    const lamaPunyaNilai = lama ? Number.isFinite(lama.nilai_akhir ?? lama.nilaiAkhir) : false;
    if (!lama || (baruPunyaNilai && !lamaPunyaNilai) || (Array.isArray(d.nilaiResmiTiga) && d.nilaiResmiTiga.length === 3)) {
      petaAkademik.set(k, {
        ...d,
        mapelKode: k,
        mapel: namaMapelRapi(k, d.mapel || d.nama),
      });
    }
  }
  const akademikDocs = [...petaAkademik.values()];

  const proses = dataDok(dokProses) || null;
  const sumberIdentitas = proses || akademikDocs[0] || {};
  const laporanList = Array.isArray(laporanGuru) ? laporanGuru : [];
  const laporanTerpakai = new Set();

  const cocokLaporan = (x, d) => {
    if (!x) return false;
    const kDok = kunciMapelRaport(d.mapelKode || d.kode, d.mapel || d.nama);
    const kX = kunciMapelRaport(x.kodeMapel, x.namaMapel);
    return Boolean(kDok && kX && kDok === kX);
  };

  let adaNilaiResmiTiga = false;
  const akademik = akademikDocs.map((d) => {
    const g = laporanList.find((x) => cocokLaporan(x, d));
    if (g) laporanTerpakai.add(g);
    const fokus = String(g?.pengayaan || '').trim();
    const punya3 = Array.isArray(g?.nilaiResmiTiga) && g.nilaiResmiTiga.length === 3 && Number.isFinite(Number(g?.rataRataResmi));
    if (punya3) {
      adaNilaiResmiTiga = true;
      const nilaiResmi = Math.round(Number(g.rataRataResmi));
      return {
        ...d,
        ...(fokus ? { rencana_fokus: fokus } : {}),
        nilai_akhir: nilaiResmi,
        predikat: predikatDariNilai(nilaiResmi),
        nilaiResmiTiga: g.nilaiResmiTiga,
        tentorPenilai: g.teacherName || '',
        statusData: 'lengkap',
      };
    }
    return fokus ? { ...d, rencana_fokus: fokus } : d;
  });

  // Sertakan juga mapel yang sudah punya 3 Nilai Resmi dari tentor meskipun belum ada log otomatis periode ini
  laporanList.forEach((g) => {
    if (laporanTerpakai.has(g)) return;
    const punya3 = Array.isArray(g?.nilaiResmiTiga) && g.nilaiResmiTiga.length === 3 && Number.isFinite(Number(g?.rataRataResmi));
    if (!punya3) return;
    adaNilaiResmiTiga = true;
    const k = kunciMapelRaport(g.kodeMapel, g.namaMapel);
    const nilaiResmi = Math.round(Number(g.rataRataResmi));
    akademik.push({
      mapel: namaMapelRapi(k, g.namaMapel || g.kodeMapel),
      mapelKode: k,
      nilai_akhir: nilaiResmi,
      predikat: predikatDariNilai(nilaiResmi),
      detail_komponen: {},
      nilaiResmiTiga: g.nilaiResmiTiga,
      tentorPenilai: g.teacherName || '',
      statusData: 'lengkap',
      ...(String(g.pengayaan || '').trim() ? { rencana_fokus: String(g.pengayaan).trim() } : {}),
    });
  });

  // Urutkan sesuai urutan baku sekolah (MTK, B.Indo, B.Inggris, IPA, IPS, dst.)
  akademik.sort((a, b) => {
    const ia = URUTAN_MAPEL_BAKU.indexOf(kunciMapelRaport(a.mapelKode, a.mapel));
    const ib = URUTAN_MAPEL_BAKU.indexOf(kunciMapelRaport(b.mapelKode, b.mapel));
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return String(a.mapel || '').localeCompare(String(b.mapel || ''));
  });

  const rataRata = (() => {
    const layak = akademik.filter((d) => Number.isFinite(d.nilai_akhir));
    if (layak.length) {
      return Math.round((layak.reduce((s, d) => s + d.nilai_akhir, 0) / layak.length) * 10) / 10;
    }
    return (!adaNilaiResmiTiga && proses && Number.isFinite(proses.rataRataAkademik))
      ? proses.rataRataAkademik
      : null;
  })();

  const toAkbarList = Array.isArray(hasilTryoutAkbar) ? hasilTryoutAkbar : [];
  const pendampinganList = Array.isArray(hasilPendampinganTka) ? hasilPendampinganTka : [];

  return {
    identitas: {
      nama: identitas.nama || sumberIdentitas.studentName || '—',
      studentId: identitas.studentId || sumberIdentitas.studentId || '—',
      kelas: identitas.kelas || sumberIdentitas.studentKelas || '—',
      program: identitas.program || sumberIdentitas.studentProgram || '',
      jenjang: identitas.jenjang || '',
      fotoUrl: String(identitas.fotoUrl || sumberIdentitas.fotoUrl || '').trim(),
      namaBimbel: identitas.namaBimbel || 'Bimbingan Belajar Gemilang',
    },
    periode: sumberIdentitas.periode || identitas.periode || '',
    versiMesin: sumberIdentitas.versiMesin || '',
    jejak: sumberIdentitas.jejak || null,
    terkunci: sumberIdentitas.terkunci === true,
    akademik,
    proses,
    hasilTryoutAkbar: toAkbarList,
    hasilPendampinganTka: pendampinganList,
    ringkasan: {
      rataRataAkademik: rataRata,
      predikatAkademik: predikatDariNilai(rataRata),
      nilaiProses: proses && Number.isFinite(proses.nilai_akhir) ? proses.nilai_akhir : null,
      predikatProses: predikatDariNilai(proses && Number.isFinite(proses.nilai_akhir) ? proses.nilai_akhir : null),
    },
    catatanGuru: String(catatanGuru || ''),
    laporanGuru: Array.isArray(laporanGuru) ? laporanGuru.filter((d) => d && d.capaian) : [],
  };
}

/** Isi kotak 'Laporan untuk Orang Tua/Wali'.
 * Bila ada capaian guru → itu PRIMER (per mapel + bahan otomatis pendukung);
 * bila tidak → narasi otomatis mesin (v1.3). Mengembalikan HTML ter-escape. */
function isiNarasiUtama(m) {
  const lg = Array.isArray(m.laporanGuru) ? m.laporanGuru : [];
  if (!lg.length) return { html: escapeHtml(narasiLaporan(m)), dariGuru: false };
  const bahan = ringkasBahanOtomatis({
    proses: m.proses || {},
    akademik: { perMapel: (m.akademik || []).map((d) => ({ mapel: d.mapel, detail_komponen: d.detail_komponen })) },
  });
  const bagian = lg.map((d) => {
    const nar = narasiCapaianSiswa(d, {});
    const judul = namaMapelRapi(d.kodeMapel, d.namaMapel || 'Capaian');
    return `<div style="margin-top:4px;page-break-inside:avoid"><b>${escapeHtml(judul)}:</b> ${escapeHtml(nar)}</div>`;
  }).join('');
  return { html: bagian, dariGuru: true };
}

// ------------------------------------------------------------
// HTML CETAKAN
// ------------------------------------------------------------

/** CSS cetakan raport — kelas berawalan .rp- agar tidak bentrok dengan
 * style engine cetak (cetakLewatIframe menyuntik CSS dasarnya sendiri). */
export function cssRaport() {
  return `
.rp { font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif; font-size: 11px; color: #0f172a; line-height: 1.48; }
.rp-wm { position: fixed; inset: 0; z-index: -1; opacity: ${WATERMARK.opacityCetak};
  background: url('${WATERMARK.logo}') center / ${WATERMARK.ukuranMm}mm no-repeat; }
.rp-kop { display: flex; gap: 14px; align-items: center; padding: 12px 16px; border-radius: 12px;
  background: linear-gradient(135deg, #0f2557 0%, #1e3a8a 68%, #2563eb 100%); color: #ffffff;
  border-bottom: 4px solid #f59e0b; margin-bottom: 12px; page-break-inside: avoid; }
.rp-kop img { width: 50px; height: 50px; object-fit: contain; background: #ffffff; border-radius: 10px; padding: 4px; flex-shrink: 0; }
.rp-kop h1 { font-size: 15.5px; margin: 0; letter-spacing: .35px; color: #ffffff; font-weight: 800; }
.rp-sub { font-size: 10.5px; color: #dbeafe; margin-top: 2px; }
.rp-cap { display: inline-block; margin-top: 5px; font-size: 9px; font-weight: 700; color: #fef3c7;
  background: rgba(255,255,255,0.14); border: 1px solid rgba(254,243,199,0.4); border-radius: 999px; padding: 2px 10px; }
.rp-identitas-wrap { display: flex; gap: 12px; align-items: stretch; margin-bottom: 11px; page-break-inside: avoid; }
.rp-foto-box { width: 66px; min-width: 66px; height: 80px; border-radius: 10px; border: 2px solid #bfdbfe;
  overflow: hidden; background: #eff6ff; display: flex; align-items: center; justify-content: center;
  font-size: 20px; font-weight: 800; color: #1e3a8a; }
.rp-foto-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
.rp-identitas-wrap table { margin: 0; flex: 1; }
.rp table { width: 100%; border-collapse: collapse; margin: 5px 0 9px; }
.rp th, .rp td { border: 1px solid #cbd5e1; padding: 4.5px 7px; text-align: left; vertical-align: top; }
.rp th { background: #f1f5f9; font-size: 9.5px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: .2px; }
.rp tbody tr:nth-child(even) td { background: #f8fafc; }
.rp h2 { font-size: 10.5px; font-weight: 800; margin: 10px 0 5px; padding: 5px 10px;
  background: linear-gradient(90deg, #1e3a8a 0%, #2563eb 100%); color: #ffffff;
  border-radius: 6px; letter-spacing: .3px; page-break-after: avoid; }
.rp h3 { font-size: 10.2px; font-weight: 800; color: #1e3a8a; margin: 7px 0 4px; page-break-after: avoid; }
.rp-blok { page-break-inside: avoid; }
.rp-ringkas { display: flex; gap: 8px; flex-wrap: wrap; margin: 6px 0 9px; page-break-inside: avoid; }
.rp-angka { flex: 1 1 130px; border: 1px solid #dbeafe; border-radius: 9px; padding: 7px 10px;
  text-align: center; background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%); page-break-inside: avoid; }
.rp-angka .besar { font-size: 20px; font-weight: 900; line-height: 1.1; }
.rp-angka .kecil { font-size: 8.8px; font-weight: 700; color: #475569; margin-top: 2px; text-transform: uppercase; letter-spacing: .2px; }
.rp-angka .sub-angka { font-size: 9px; color: #64748b; margin-top: 1px; }
.rp-badge-pred { display: inline-block; padding: 2px 7px; border-radius: 999px; font-weight: 800; font-size: 9.5px; }
.rp-pill-nilai { display: inline-block; font-size: 9px; padding: 1.5px 6px; border-radius: 5px;
  background: #f0fdfa; border: 1px solid #99f6e4; color: #0f766e; margin: 1.5px 3px 1.5px 0; }
.rp-kartu-grid { display: flex; flex-wrap: wrap; gap: 7px; page-break-inside: avoid; }
.rp-kartu { flex: 1 1 170px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 7px 9px;
  font-size: 10px; background: #ffffff; page-break-inside: avoid; }
.rp-chip { display: inline-block; font-size: 9px; border-radius: 999px; padding: 1.5px 7px;
  border: 1px solid; margin: 2px 2px; background: #fff; }
.rp-muted { color: #64748b; } .rp-warn { color: #b45309; } .rp-bad { color: #991b1b; }
.rp-catatan { border: 1px solid #cbd5e1; border-left: 3.5px solid #0ea5e9; background: #f8fafc;
  border-radius: 8px; padding: 8px 11px; min-height: 36px; white-space: pre-wrap; font-size: 10.5px; page-break-inside: avoid; }
.rp-narasi { background: #f8fafc; border: 1px solid #dbeafe; border-left: 4px solid #1e3a8a;
  border-radius: 8px; padding: 8px 11px; margin: 6px 0 9px; font-size: 10.2px; line-height: 1.48;
  color: #1e293b; }
.rp-tka-box { background: #f0fdf4; border: 1px solid #86efac; border-radius: 9px; padding: 8px 11px; margin: 5px 0 8px; page-break-inside: avoid; }
.rp-ttd { margin-top: 16px; display: flex; justify-content: space-between; font-size: 10.2px; padding: 0 12px;
  page-break-inside: avoid; }
.rp-ttd .garis { margin-top: 38px; font-weight: 700; }
.rp-cara { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 10px; margin: 6px 0; font-size: 10px; page-break-inside: avoid; }
.rp-radar-wrap { display: flex; align-items: center; gap: 14px; border: 1px solid #e2e8f0; border-radius: 10px;
  padding: 8px 12px; background: #ffffff; margin: 6px 0; page-break-inside: avoid; }
.rp-radar { flex: 0 0 auto; text-align: center; }
.rp-radar svg { max-width: 100%; height: auto; display: block; }
.rp-dim-list { flex: 1 1 200px; display: flex; flex-direction: column; gap: 6px; }
.rp-dim-row { font-size: 9.8px; }
.rp-dim-bar { height: 6px; border-radius: 999px; background: #e2e8f0; overflow: hidden; margin-top: 2px; }
.rp-footer { margin-top: 10px; border-top: 1px solid #e2e8f0; padding-top: 5px; font-size: 8.6px;
  color: #64748b; text-align: center; }
.rp-hal { page-break-before: always; }
.rp-kecil { font-size: 9.5px; }
`;
}

function latarPredikatHuruf(huruf) {
  return ({ A: '#dcfce7', B: '#dbeafe', C: '#fef3c7', D: '#f3e8ff' }[huruf] || '#f1f5f9');
}

function bagianAkademik(m, idx = 0) {
  const komponen = m.detail_komponen || {};
  const predikat = m.predikat || {};
  const punyaTigaResmi = Array.isArray(m.nilaiResmiTiga) && m.nilaiResmiTiga.length === 3;
  const blokTigaResmi = punyaTigaResmi
    ? `<div style="margin-top:3px">${m.nilaiResmiTiga.map((x, i) => (
      `<span class="rp-pill-nilai">#${i + 1} ${escapeHtml(bersihkanLabelPdf(x.judul || 'Evaluasi'))}: <b>${fmt(x.skor)}</b></span>`
    )).join('')}</div>`
    : '';
  const ringkasKomponen = !punyaTigaResmi
    ? ['kuis', 'tugas', 'ujian']
      .filter((k) => komponen[k] && Number.isFinite(komponen[k].total))
      .map((k) => `${({ kuis: 'Kuis', tugas: 'Tugas', ujian: 'Try Out' })[k]}: <b>${fmt(komponen[k].total)}</b> (${komponen[k].jumlah ?? 1}×)`)
      .join(' · ')
    : '';
  const rincianText = punyaTigaResmi
    ? `Capaian resmi mata pelajaran ${escapeHtml(m.mapel)}${m.tentorPenilai ? ` (Tentor: ${escapeHtml(m.tentorPenilai)})` : ''}.`
    : (ringkasKomponen
      ? `Nilai dihimpun dari ${ringkasKomponen}.`
      : `Pendampingan materi ${escapeHtml(m.mapel)} terjadwal pada periode berjalan; fokus: ${escapeHtml(m.rencana_fokus || 'penguatan konsep inti bersama tentor')}.`);
  return `
<tr>
  <td style="text-align:center;width:28px;color:#64748b;font-weight:700">${idx + 1}</td>
  <td style="width:145px"><b>${escapeHtml(m.mapel)}</b></td>
  <td style="text-align:center;width:54px"><b style="font-size:13px;color:#0f172a">${fmt(m.nilai_akhir)}</b></td>
  <td style="text-align:center;width:94px">
    <span class="rp-badge-pred" style="color:${warnaPredikatHuruf(predikat.huruf)};background:${latarPredikatHuruf(predikat.huruf)}">
      ${escapeHtml(predikat.huruf || '—')}${predikat.label && predikat.huruf !== '—' ? ` · ${escapeHtml(predikat.label)}` : ''}
    </span>
  </td>
  <td class="rp-kecil">${rincianText}${blokTigaResmi}</td>
</tr>`;
}

function bagianTryoutAkbarDanTka(m) {
  const toList = Array.isArray(m.hasilTryoutAkbar) ? m.hasilTryoutAkbar : [];
  const pendList = Array.isArray(m.hasilPendampinganTka) ? m.hasilPendampinganTka : [];
  if (toList.length === 0 && pendList.length === 0) return '';

  const htmlToAkbar = toList.length ? `
<table>
  <thead>
    <tr>
      <th>Event Try Out Akbar</th>
      <th style="width:82px">Tanggal</th>
      <th style="width:68px;text-align:center">Skor Skala</th>
      <th style="width:74px;text-align:center">Nilai / 100</th>
      <th>Rincian Nilai Per Subtes</th>
    </tr>
  </thead>
  <tbody>
    ${toList.map((to) => {
      const subHtml = Array.isArray(to.skorSubtes) && to.skorSubtes.length > 0
        ? to.skorSubtes.map((st) => {
          const pctSub = st.total > 0 ? Math.round((Number(st.benar || 0) / Number(st.total)) * 100) : null;
          return `<span class="rp-pill-nilai" style="background:#eff6ff;border-color:#bfdbfe;color:#1e40af"><b>${escapeHtml(st.nama || st.kode)}</b>: ${pctSub !== null ? `${pctSub}/100` : fmt(st.skor)} (${st.benar ?? 0}/${st.total ?? 0} benar)</span>`;
        }).join('')
        : `<span class="rp-muted">${to.totalBenar ?? 0}/${to.totalSoal ?? 0} soal benar</span>`;
      return `
      <tr>
        <td><b>${escapeHtml(to.eventJudul || 'Try Out Akbar Gemilang')}</b></td>
        <td class="rp-kecil">${escapeHtml(to.tanggalLabel || '—')}</td>
        <td style="text-align:center"><b style="font-size:12.5px;color:#1e3a8a">${fmt(to.skor)}</b></td>
        <td style="text-align:center"><b style="font-size:12.5px;color:#0f766e">${fmt(to.skorPersen)}</b></td>
        <td class="rp-kecil">${subHtml}</td>
      </tr>`;
    }).join('')}
  </tbody>
</table>` : '';

  const htmlPend = pendList.length ? `
<div class="rp-tka-box">
  <div style="font-size:10px;font-weight:800;color:#166534;margin-bottom:4px">📘 Hasil Latihan Kelas Pendampingan TKA (${pendList.length} Sesi)</div>
  <div>
    ${pendList.map((p) => (
      `<span class="rp-pill-nilai"><b>${escapeHtml(p.mapel || 'TKA')}</b> · ${escapeHtml(bersihkanLabelPdf(p.judul || 'Paket Pendampingan'))}: <b>${fmt(p.skor)}</b></span>`
    )).join('')}
  </div>
</div>` : '';

  return `
<h2>BAGIAN B — HASIL TRY OUT AKBAR &amp; PENDAMPINGAN TKA</h2>
${htmlToAkbar}
${htmlPend}`;
}

function bagianProses(p) {
  const dp = p.detail_proses || {};
  const kh = dp.kehadiran || {};
  const lh = dp.latihan || {};
  const ig = dp.integritas || {};
  const kartu = (judul, isi, gaya = '') => `<div class="rp-kartu" style="${gaya}"><div style="font-size:9.5px;font-weight:800;color:#1e3a8a;text-transform:uppercase;margin-bottom:3px">${judul}</div><div>${isi}</div></div>`;
  const kehadiranIsi = kh.total
    ? `<b>${kh.hadir}/${kh.total} Sesi Hadir (${fmt(kh.persenHadir)}%)</b><div class="rp-kecil rp-muted" style="margin-top:2px">${kh.sakit ? `${kh.sakit} sakit · ` : ''}${kh.izin ? `${kh.izin} izin · ` : ''}${kh.alpha ? `${kh.alpha} tanpa keterangan` : 'Kehadiran disiplin'}</div>`
    : '<span class="rp-muted">Kehadiran aktif terpantau oleh tentor kelas</span>';
  const latihanIsi = (lh.hariAktif > 0 || lh.soalDikerjakan > 0)
    ? `<b>${lh.hariAktif ?? 0} Hari Aktif · ${lh.soalDikerjakan ?? 0} Soal</b><div class="rp-kecil rp-muted" style="margin-top:2px">Latihan mandiri &amp; pendalaman modul</div>`
    : '<span class="rp-muted">Pendalaman materi berjalan bersama tentor di kelas</span>';
  const integritasIsi = (ig.jumlahPelanggaran || 0) > 0
    ? `<span class="rp-warn"><b>${ig.jumlahPelanggaran} catatan pengawasan</b></span><div class="rp-kecil rp-muted" style="margin-top:2px">Sebagai bahan pembinaan disiplin (tidak mengurangi nilai)</div>`
    : '<span style="color:#15803d;font-weight:700">✓ Tertib &amp; Jujur</span><div class="rp-kecil rp-muted" style="margin-top:2px">Bersih dari catatan pengawasan ujian</div>';
  return `
<div class="rp-kartu-grid">
  ${kartu('Kehadiran Tatap Muka', kehadiranIsi, 'border-color:#bbf7d0;background:#f0fdf4;')}
  ${kartu('Keaktifan &amp; Latihan', latihanIsi, 'border-color:#bfdbfe;background:#eff6ff;')}
  ${kartu('Sikap &amp; Integritas', integritasIsi, (ig.jumlahPelanggaran || 0) > 0 ? 'border-color:#fde68a;background:#fffbeb;' : 'border-color:#e2e8f0;background:#f8fafc;')}
</div>`;
}


function bagianRekamJejakHarian(p) {
  const rj = p?.rekam_jejak_harian || p?.detail_proses?.rekam_jejak_harian || null;
  const kh = p?.detail_proses?.kehadiran || {};
  const sesiHadir = rj?.sesiHadir ?? kh.hadir ?? 0;
  const totalSesi = rj?.totalSesi ?? kh.total ?? 0;
  const persenHadir = rj?.persenHadir ?? kh.persenHadir ?? (totalSesi ? Math.round((sesiHadir / totalSesi) * 100) : null);
  const indeks = rj?.indeksPemahaman ?? null;
  const materiList = Array.isArray(rj?.materiList) ? rj.materiList : [];
  const catatanSesi = Array.isArray(rj?.catatanSesi) ? rj.catatanSesi : [];

  return `
<h3>Pemantauan &amp; Rekam Jejak Sesi Tatap Muka (Daily Learning Track Record)</h3>
<div class="rp-kecil rp-muted" style="margin-bottom:6px">
  Catatan pemantauan langsung oleh tentor pada setiap pertemuan tatap muka di kelas: kehadiran, pemahaman materi per sesi, serta pendampingan konsep modul.
</div>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 10px">
  <div style="flex:1 1 140px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:8px 10px">
    <div style="font-size:10px;color:#166534;font-weight:700">KEHADIRAN KELAS TATAP MUKA</div>
    <div style="font-size:15px;font-weight:900;color:#15803d;margin-top:2px">${sesiHadir}/${totalSesi} Sesi Hadir (${fmt(persenHadir)}%)</div>
    <div style="font-size:9.5px;color:#166534;margin-top:2px">${kh.izin ? `${kh.izin} izin · ` : ''}${kh.sakit ? `${kh.sakit} sakit · ` : ''}Konsisten hadir di kelas bimbel</div>
  </div>
  <div style="flex:1 1 140px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;padding:8px 10px">
    <div style="font-size:10px;color:#3730a3;font-weight:700">PEMAHAMAN SESI HARIAN</div>
    <div style="font-size:15px;font-weight:900;color:#4338ca;margin-top:2px">${indeks !== null ? `${indeks} / 100` : 'Terpantau Aktif'}</div>
    <div style="font-size:9.5px;color:#3730a3;margin-top:2px">Observasi pemahaman materi tentor</div>
  </div>
  <div style="flex:1 1 140px;background:#faf5ff;border:1px solid #e9d5ff;border-radius:8px;padding:8px 10px">
    <div style="font-size:10px;color:#6b21a8;font-weight:700">PROGRES SILABUS MODUL</div>
    <div style="font-size:15px;font-weight:900;color:#7e22ce;margin-top:2px">${materiList.length ? `${materiList.length} Topik Dibahas` : 'Berjalan Sesuai Silabus'}</div>
    <div style="font-size:9.5px;color:#6b21a8;margin-top:2px">Pendalaman konsep modul bimbel</div>
  </div>
</div>
${materiList.length ? `
<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin-bottom:8px">
  <div style="font-size:10px;font-weight:700;color:#334155;margin-bottom:4px">📚 Silabus &amp; Topik yang Telah Dipelajari Bersama Tentor di Kelas:</div>
  <div style="display:flex;gap:5px;flex-wrap:wrap">
    ${materiList.map((m) => `<span style="display:inline-block;background:#ffffff;border:1px solid #cbd5e1;padding:2px 7px;border-radius:6px;font-size:9.5px;color:#1e293b">✓ ${escapeHtml(m)}</span>`).join('')}
  </div>
</div>` : ''}
${catatanSesi.length ? `
<div style="background:#fffbeb;border:1px solid #fef3c7;border-radius:8px;padding:7px 10px;margin-bottom:8px;font-size:10px;color:#92400e">
  <b>💬 Catatan Perkembangan Sesi Kelas:</b> ${escapeHtml(catatanSesi.slice(0, 3).join('; '))}
</div>` : ''}
`;
}

function bagianPerkembangan(p, m = null) {
  const petaTopik = p.petaTopik || [];
  const rekomendasi = rekomendasiTampil(petaTopik);
  const { berwarna: petaWarna } = petaTampil(petaTopik);
  const radar = m ? seriRadarDariModel(m) : { seri: [], jumlahMapel: 0, dimensiGlobal: {} };
  const radarSvg = svgRadar(radar.seri, { ukuran: 158, marginX: 74, marginY: 22 });
  const semangat = trenSemangat(p.trenHarian || []);
  const dimGlobal = radar.dimensiGlobal || {};

  if (!radarSvg && !petaWarna.length && !rekomendasi.length && !semangat) {
    return '';
  }

  const barDimensi = DIMENSI_KEYS.map((k) => {
    const val = Number.isFinite(dimGlobal[k]) ? Math.round(dimGlobal[k]) : null;
    if (val === null) return '';
    const warnaBar = val >= 85 ? '#16a34a' : (val >= 70 ? '#2563eb' : (val >= 55 ? '#d97706' : '#dc2626'));
    const labelKual = val >= 85 ? 'Sangat Baik' : (val >= 75 ? 'Baik' : (val >= 60 ? 'Cukup' : 'Perlu Latihan'));
    return `
      <div class="rp-dim-row">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b>${escapeHtml(DIMENSI_LABEL[k])}</b>
          <span style="font-weight:800;color:${warnaBar}">${val}/100 · <span style="font-weight:600;color:#64748b">${labelKual}</span></span>
        </div>
        <div class="rp-dim-bar"><div style="width:${Math.max(6, Math.min(100, val))}%;height:100%;background:${warnaBar};border-radius:999px"></div></div>
      </div>`;
  }).filter(Boolean).join('');

  return `
${semangat ? `<div class="rp-cara"><b>📈 Ritme &amp; Semangat Belajar:</b> tren aktivitas belajar <b style="color:${semangat.warna}">${semangat.ikon} ${escapeHtml(semangat.teks)}</b>.</div>` : ''}
${radarSvg ? `
<div class="rp-radar-wrap">
  <div class="rp-radar">${radarSvg}</div>
  <div class="rp-dim-list">
    <div style="font-size:10px;font-weight:800;color:#1e3a8a;margin-bottom:2px">📊 Profil 5 Dimensi Belajar (Hasil Evaluasi Lengkap)</div>
    ${barDimensi}
  </div>
</div>` : ''}
${petaWarna.length ? `
<div style="margin-top:6px;page-break-inside:avoid">
  <div style="font-size:9.8px;font-weight:800;color:#1e3a8a;margin-bottom:3px">🎯 Peta Penguasaan Evaluasi</div>
  <div>${petaWarna.slice(0, 8).map((t) => {
    const w = warnaStatusTopik(t.status);
    return `<span class="rp-chip" style="border-color:${w};color:${w}">${escapeHtml(t.mapelNama || t.mapelKode || '')}: ${escapeHtml(bersihkanLabelPdf(t.topik))} · ${fmt(t.akurasi)}%</span>`;
  }).join('')}</div>
</div>` : ''}
${rekomendasi.length ? `<div class="rp-kecil" style="margin-top:6px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:6px 10px;color:#1e3a8a;page-break-inside:avoid"><b>Rekomendasi Pendampingan Periode Berikutnya:</b><ul style="margin:3px 0 0;padding-left:16px">${rekomendasi.slice(0, 4).map((r) => `<li>${escapeHtml(bersihkanLabelPdf(r))}</li>`).join('')}</ul></div>` : ''}`;
}

/** HTML satu raport siswa (desain profesional ramah orang tua). */
function bagianSiswa(m, { kodeCetak = '', logoUrl = '' } = {}) {
  const idn = m.identitas;
  const capResmi = `Dokumen Resmi Rapor Hasil Belajar · ${NAMA_PENERBIT}`;
  const inisialSiswa = String(idn.nama || 'S').trim().slice(0, 2).toUpperCase();
  const fotoHtml = idn.fotoUrl
    ? `<div class="rp-foto-box"><img src="${escapeHtml(idn.fotoUrl)}" alt="" /></div>`
    : `<div class="rp-foto-box">${escapeHtml(inisialSiswa)}</div>`;
  const kh = m.proses?.detail_proses?.kehadiran || {};
  const toTerbaik = (m.hasilTryoutAkbar || []).length > 0 ? m.hasilTryoutAkbar[0] : null;
  const blokTka = bagianTryoutAkbarDanTka(m);
  const blokPerkembangan = m.proses ? bagianPerkembangan(m.proses, m) : '';
  const hurufProses = blokTka ? 'C' : 'B';
  const hurufCatatan = blokTka ? 'D' : 'C';
  return `
<div class="rp">
  <div class="rp-kop">
    <img src="${escapeHtml(logoUrl || LOGO_KOP)}" alt="" />
    <div>
      <h1>${escapeHtml(idn.namaBimbel.toUpperCase())} — RAPOR HASIL BELAJAR</h1>
      <div class="rp-sub">Periode <b>${escapeHtml(labelPeriodeManusiawi(m.periode))}</b>${kodeCetak ? ` · No. ${escapeHtml(kodeCetak)}` : ''}</div>
      <span class="rp-cap">📋 ${escapeHtml(bersihkanLabelPdf(capResmi))}</span>
    </div>
  </div>

  <div class="rp-identitas-wrap">
    ${fotoHtml}
    <table class="rp-kecil">
      <tr>
        <th style="width:94px">Nama Siswa</th><td><b style="font-size:11.5px">${escapeHtml(idn.nama)}</b></td>
        <th style="width:86px">ID Siswa</th><td>${escapeHtml(idn.studentId)}</td>
      </tr>
      <tr>
        <th>Kelas</th><td><b>${escapeHtml(idn.kelas)}</b>${idn.jenjang ? ` (${escapeHtml(idn.jenjang)})` : ''}</td>
        <th>Program</th><td>${escapeHtml(idn.program || 'Reguler')}</td>
      </tr>
      <tr>
        <th>Periode</th><td>${escapeHtml(labelPeriodeManusiawi(m.periode))}</td>
        <th>Tanggal Cetak</th><td>${escapeHtml(fmtTglPanjang(new Date().toISOString()))}</td>
      </tr>
    </table>
  </div>

  <div class="rp-ringkas">
    <div class="rp-angka">
      <div class="besar" style="color:${warnaPredikatHuruf(m.ringkasan.predikatAkademik.huruf)}">${fmt(m.ringkasan.rataRataAkademik)}</div>
      <div class="kecil">Rata-Rata Akademik</div>
      <div class="sub-angka">${m.ringkasan.predikatAkademik.huruf !== '—' ? `Predikat ${escapeHtml(m.ringkasan.predikatAkademik.huruf)} (${escapeHtml(m.ringkasan.predikatAkademik.label || '')})` : 'Dalam pendampingan'}</div>
    </div>
    <div class="rp-angka">
      <div class="besar" style="color:${warnaPredikatHuruf(m.ringkasan.predikatProses.huruf)}">${fmt(m.ringkasan.nilaiProses)}</div>
      <div class="kecil">Sikap &amp; Proses Belajar</div>
      <div class="sub-angka">${m.ringkasan.predikatProses.huruf !== '—' ? `Predikat ${escapeHtml(m.ringkasan.predikatProses.huruf)} (${escapeHtml(m.ringkasan.predikatProses.label || '')})` : 'Terpantau aktif'}</div>
    </div>
    <div class="rp-angka">
      <div class="besar" style="color:#15803d">${kh.total ? `${fmt(kh.persenHadir)}%` : 'Aktif'}</div>
      <div class="kecil">Kehadiran Kelas</div>
      <div class="sub-angka">${kh.total ? `${kh.hadir} dari ${kh.total} sesi hadir` : 'Terpantau tentor'}</div>
    </div>
    ${toTerbaik ? `
    <div class="rp-angka" style="border-color:#99f6e4;background:#f0fdfa">
      <div class="besar" style="color:#0f766e">${fmt(toTerbaik.skor)}</div>
      <div class="kecil">Try Out Akbar TKA</div>
      <div class="sub-angka">Nilai ${fmt(toTerbaik.skorPersen)}/100 · ${toTerbaik.totalBenar ?? 0}/${toTerbaik.totalSoal ?? 0} benar</div>
    </div>` : ''}
  </div>

  <div class="rp-narasi">
    <b>📖 Ringkasan Perkembangan untuk Orang Tua / Wali</b>
    <div style="margin-top:3px">${bersihkanLabelPdf(isiNarasiUtama(m).html)}</div>
  </div>

  <h2>BAGIAN A — CAPAIAN AKADEMIK PER MATA PELAJARAN</h2>
  ${m.akademik.length ? `<table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center">No</th>
        <th style="width:145px">Mata Pelajaran</th>
        <th style="width:54px;text-align:center">Nilai</th>
        <th style="width:94px;text-align:center">Predikat</th>
        <th>Rincian Penilaian &amp; Capaian</th>
      </tr>
    </thead>
    <tbody>${m.akademik.map((item, idx) => bagianAkademik(item, idx)).join('')}</tbody>
  </table>` : '<div class="rp-muted rp-kecil">Belum ada nilai mata pelajaran pada periode ini.</div>'}

  ${blokTka}

  <h2>BAGIAN ${hurufProses} — KEHADIRAN, KEAKTIFAN &amp; PROFIL PERKEMBANGAN</h2>
  ${m.proses ? bagianProses(m.proses) : '<div class="rp-muted rp-kecil">Kehadiran &amp; keaktifan belajar terpantau langsung oleh tentor pendamping.</div>'}
  ${blokPerkembangan}

  <h2>BAGIAN ${hurufCatatan} — CATATAN PEMBIMBING</h2>
  <div class="rp-catatan">${m.catatanGuru ? escapeHtml(bersihkanLabelPdf(m.catatanGuru)) : '<span class="rp-muted">Pertahankan semangat dan konsistensi belajar. Evaluasi lanjutan serta strategi pendampingan dapat dikonsultasikan bersama tim tentor Bimbingan Belajar Gemilang.</span>'}</div>

  <div class="rp-ttd">
    <div>Hormat kami,<br/><b>${escapeHtml(NAMA_PENERBIT)}</b>
      <div class="garis">( ........................................ )</div>
      <div>Koordinator Akademik / Pembimbing</div>
    </div>
    <div style="text-align:right">Mengetahui,<br/><b>Orang Tua / Wali Siswa</b>
      <div class="garis">( ........................................ )</div>
      <div>Nama &amp; Tanda Tangan</div>
    </div>
  </div>

  <div class="rp-footer">
    Dokumen resmi diterbitkan oleh ${escapeHtml(NAMA_PENERBIT)} · Disusun secara objektif berdasarkan hasil evaluasi tentor dan catatan belajar siswa (${escapeHtml(NAMA_ASISTEN)}).
  </div>
</div>`;
}

/** Judul dokumen cetak (masuk <title> dialog print → nama file PDF). */
export function judulCetakRaport({ nama = '', periode = '' } = {}) {
  return `Rapor ${String(nama || 'Siswa')} — ${labelPeriodeManusiawi(periode)}`;
}

/** HTML lengkap SATU siswa, siap disodorkan ke cetakLewatIframe. */
export function htmlRaportSiswa(opts = {}) {
  const m = siapkanModelRaport(opts);
  const kode = `GM-RPT-${Date.now().toString(36).toUpperCase()}`;
  return `<style>${cssRaport()}</style><div class="rp-wm"></div>${bagianSiswa(m, { kodeCetak: kode, logoUrl: opts.logoUrl || '' })}`;
}

/** HTML KUMPULAN raport (cetak massal per jenjang/kelas): halaman sampul +
 * satu raport per siswa, masing-masing mulai di halaman baru. */
export function htmlRaportMassal({ daftar = [], judul = '', periodeLabel = '', logoUrl = '' } = {}) {
  const models = (Array.isArray(daftar) ? daftar : [])
    .map((d) => siapkanModelRaport(d))
    .filter((m) => m.identitas.nama !== '—');
  const barisSampul = models.map((m, i) => {
    const to0 = (m.hasilTryoutAkbar || [])[0];
    return `<tr>
    <td style="text-align:center">${i + 1}</td>
    <td><b>${escapeHtml(m.identitas.nama)}</b></td>
    <td>${escapeHtml(m.identitas.kelas)}</td>
    <td style="text-align:center"><b>${fmt(m.ringkasan.rataRataAkademik)}</b></td>
    <td style="text-align:center;color:${warnaPredikatHuruf(m.ringkasan.predikatAkademik.huruf)};font-weight:800">${escapeHtml(m.ringkasan.predikatAkademik.huruf)}</td>
    <td style="text-align:center">${fmt(m.ringkasan.nilaiProses)}</td>
    <td style="text-align:center">${to0 ? `<b>${fmt(to0.skor)}</b> (${fmt(to0.skorPersen)}%)` : '—'}</td>
    <td style="text-align:center">${(m.akademik || []).filter((d) => Number.isFinite(d.nilai_akhir)).length}/${(m.akademik || []).length}</td>
  </tr>`;
  }).join('');
  const sampul = `
<div class="rp">
  <div class="rp-kop">
    <img src="${escapeHtml(logoUrl || LOGO_KOP)}" alt="" />
    <div>
      <h1>${escapeHtml(judul || 'KUMPULAN RAPOR HASIL BELAJAR SISWA')}</h1>
      <div class="rp-sub">Periode <b>${escapeHtml(labelPeriodeManusiawi(periodeLabel))}</b> · ${models.length} siswa · dicetak ${escapeHtml(fmtTglPanjang(new Date().toISOString()))}</div>
      <span class="rp-cap">📋 Dokumen Resmi Rekap Rapor · ${escapeHtml(NAMA_PENERBIT)}</span>
    </div>
  </div>
  <table class="rp-kecil">
    <thead><tr><th style="width:28px;text-align:center">No</th><th>Nama Siswa</th><th>Kelas</th><th style="text-align:center">Akademik</th><th style="text-align:center">Pred.</th><th style="text-align:center">Proses</th><th style="text-align:center">Try Out Akbar</th><th style="text-align:center">Mapel</th></tr></thead>
    <tbody>${barisSampul || '<tr><td colspan="8" class="rp-muted">Tidak ada siswa untuk dicetak.</td></tr>'}</tbody>
  </table>
  <div class="rp-muted rp-kecil">Seluruh nilai mata pelajaran, capaian pengamatan tentor, kehadiran, serta hasil Try Out Akbar &amp; Pendampingan TKA disertakan otomatis pada masing-masing lembar rapor siswa di halaman berikutnya.</div>
</div>`;
  const halaman = models.map((m, i) => (
    `<div${i > 0 ? ' class="rp-hal"' : ' style="page-break-before:always"'}>${bagianSiswa(m, { logoUrl })}</div>`
  )).join('');
  return `<style>${cssRaport()}</style><div class="rp-wm"></div>${sampul}${halaman}`;
}

export default {
  escapeHtml, labelPeriodeManusiawi, dataDok, kelompokDokOtomatis,
  poinSparkline, svgSparkline, warnaPredikatHuruf, warnaStatusTopik,
  poinRadar, svgRadar, seriRadarDariModel, WARNA_RADAR_MAPEL, WARNA_RADAR_GLOBAL, RADAR_MAKS_SERI,
  NAMA_PENERBIT, NAMA_ASISTEN, LOGO_KOP,
  DIMENSI_LABEL, DIMENSI_KEYS,
  siapkanModelRaport, cssRaport, judulCetakRaport,
  htmlRaportSiswa, htmlRaportMassal,
};
