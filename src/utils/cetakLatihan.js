// src/utils/cetakLatihan.js
// ============================================================
// MESIN CETAK PAKET LATIHAN (Fase 3 skema buku-kliping, lihat
// docs/KERANGKA-KONTEN-BUKU.md). MURNI: masukan daftar soal + identitas
// paket, keluaran string HTML siap masuk cetakLewatIframe().
//
// Menghasilkan TIGA dokumen yang WAJIB terpisah:
//   1. htmlPaketSiswa     : kotak soal siap gunting (1 atau 2 sisi/kolom),
//                           setiap soal punya garis potong putus-putus + watermark
//                           sendiri, bacaan panjang otomatis 1 lembar penuh di tengah
//                           dengan soal-soal di bawahnya 2 kolom. TANPA kunci.
//   2. htmlKunciTentor    : kunci + pembahasan, berkepala peringatan keras
//   3. htmlLembarCatatan  : lembar tempel + kolom catatan pengerjaan
//
// ATURAN CETAK RAMAH KERTAS BEKAS:
//   - tanpa background berwarna/abu (hanya #fff / transparan, hemat toner)
//   - tiap butir dibungkus garis potong putus-putus (✂) di luar + kotak soal
//     berborder tegas di dalam + watermark Gemilang per butir
//   - margin luar >= 10mm supaya gunting tidak memakan nomor
//   - kunci TIDAK PERNAH muncul di dokumen siswa (dikunci oleh test)
// ============================================================

import { teksKunciSoal } from './teksKunciSoal.js';
import { pisahTeksDanGambar } from './penempatanGambar.js';
import {
  escapeHtml,
  teksKeHtml,
  kertasDariKode,
  gayaWatermark,
  watermarkHtml,
  barisBenarSalah,
  kunciPerBaris,
  tabelNaskahHtml,
} from './naskahSoal.js';
import { teksSoalDari, bacaanDari } from './fieldButirSoal.js';
import { ekstrakGambarOpsi } from './normalisasiSrcGambar.js';
import {
  perbaikiSoalGambarOpsi,
  deteksiTipeSoalKanonik,
  ekstrakItemPgKompleks,
  rapikanFormatTipeSoal,
} from './perbaikiSoalTerbitan.js';

export { escapeHtml, teksKeHtml };

const LOGO_WM_DEFAULT = '/pwa-192x192.png';
export const BATAS_BACAAN_PANJANG_DEFAULT = 260;

/**
 * Pilih butir yang ikut cetak.
 * @param {Array} daftar   daftar soal paket
 * @param {object} [opsi]  { maks: number, tanpaEsai: boolean }
 */
export function pilihSoalUntukCetak(daftar = [], opsi = {}) {
  let hasil = Array.isArray(daftar) ? [...daftar] : [];
  if (opsi.tanpaEsai) hasil = hasil.filter((s) => !['esai', 'uraian'].includes(s?.tipe));
  if (Number.isFinite(opsi.maks) && opsi.maks > 0) hasil = hasil.slice(0, Math.floor(opsi.maks));
  return hasil;
}

function panjangTeksBersih(teks) {
  return String(teks || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{\{GAMBAR(?:_\d+)?\}\}/gi, '')
    .replace(/\s+/g, ' ')
    .trim().length;
}

function sidikBacaan(teks) {
  return String(teks || '')
    .replace(/<[^>]+>/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

/**
 * Mendeteksi apakah teks bacaan tergolong BACAAN PANJANG (mis. wacana Bahasa Indonesia / literasi)
 * sehingga wajib ditampilkan 1 lebar kertas penuh di tengah, lalu soal-soal di bawahnya 2 kolom.
 */
export function isBacaanPanjang(teks, batasKarakter = BATAS_BACAAN_PANJANG_DEFAULT) {
  const bersih = String(teks || '').trim();
  if (!bersih) return false;
  const panjang = panjangTeksBersih(bersih);
  if (panjang >= batasKarakter) return true;
  const paragraf = bersih.split(/\n{2,}/).filter((p) => p.trim().length > 20);
  if (paragraf.length >= 2 && panjang >= Math.max(180, Math.round(batasKarakter * 0.7))) return true;
  return false;
}

/**
 * Mengekstrak bacaan panjang dari satu butir soal:
 * 1) Dari field `bacaan`/`wacana` resmi (via bacaanDari) bila memenuhi batas bacaan panjang.
 * 2) Bila tidak ada field bacaan terpisah, cek apakah teks soal sendiri memuat wacana panjang
 *    multi-paragraf (>= batasKarakter) di atas paragraf pertanyaan terakhir (umum pada soal Bahasa Indonesia).
 */
export function ekstrakBacaanPanjangButir(soal, batasKarakter = BATAS_BACAAN_PANJANG_DEFAULT) {
  const bacaan = bacaanDari(soal);
  if (bacaan && isBacaanPanjang(bacaan.teks, batasKarakter)) {
    return {
      bacaanPanjang: bacaan,
      teksSoalSisa: teksSoalDari(soal),
      dariInline: false,
    };
  }

  // Fallback untuk soal literasi/Bahasa Indonesia yang bacaannya menyatu di teks soal (dipisah baris kosong)
  if (!bacaan) {
    const teksUtuh = String(teksSoalDari(soal) || '').trim();
    const bagian = teksUtuh.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    if (bagian.length >= 2) {
      const paragrafPertanyaan = bagian[bagian.length - 1];
      const teksStimulus = bagian.slice(0, -1).join('\n\n');
      if (isBacaanPanjang(teksStimulus, batasKarakter) && panjangTeksBersih(paragrafPertanyaan) >= 12) {
        return {
          bacaanPanjang: { teks: teksStimulus, gambar: [], rentang: null },
          teksSoalSisa: paragrafPertanyaan,
          dariInline: true,
        };
      }
    }
  }

  return {
    bacaanPanjang: null,
    teksSoalSisa: teksSoalDari(soal),
    dariInline: false,
  };
}

/**
 * Mengelompokkan daftar soal untuk cetak:
 * - Soal dengan bacaan panjang yang sama secara berurutan digabung di bawah SATU blok
 *   bacaan lebar penuh di tengah (1 kertas utuh) dengan label rentang nomor soal, lalu
 *   butir-butir soalnya di bawah tersusun 2 kolom (bila mode 2 sisi aktif).
 */
export function kelompokkanButirCetak(soalList = [], opsi = {}) {
  const batas = Number.isFinite(opsi.batasBacaanPanjang) && opsi.batasBacaanPanjang > 0
    ? opsi.batasBacaanPanjang
    : BATAS_BACAAN_PANJANG_DEFAULT;
  const hasil = [];

  for (let i = 0; i < soalList.length; i += 1) {
    const soal = rapikanFormatTipeSoal(perbaikiSoalGambarOpsi(soalList[i]));
    const nomor = i + 1;
    const { bacaanPanjang, teksSoalSisa, dariInline } = ekstrakBacaanPanjangButir(soal, batas);

    if (bacaanPanjang) {
      const key = sidikBacaan(bacaanPanjang.teks);
      const prev = hasil[hasil.length - 1];
      if (prev && prev.jenis === 'grup_bacaan_panjang' && prev.key === key) {
        prev.nomorAkhir = nomor;
        prev.soalItems.push({ soal, nomor, teksSoalSisa, dariInline });
      } else {
        hasil.push({
          jenis: 'grup_bacaan_panjang',
          key,
          bacaan: bacaanPanjang,
          nomorAwal: nomor,
          nomorAkhir: nomor,
          soalItems: [{ soal, nomor, teksSoalSisa, dariInline }],
        });
      }
    } else {
      hasil.push({
        jenis: 'butir',
        soal,
        nomor,
        teksSoalSisa,
      });
    }
  }

  return hasil;
}

function gayaDasar(kodeKertas, opsi = {}) {
  const k = kertasDariKode(kodeKertas);
  const jumlahKolom = Number(opsi.kolom) === 2 ? 2 : 1;
  const isDuaKolom = jumlahKolom === 2;
  // Di mode kotak gunting: watermark sudah hadir di SETIAP kotak soal (agar tidak hilang saat digunting).
  // Watermark latar halaman tetap optional jika opsi.watermarkHalaman === true.
  const wmHalaman = opsi.watermark === false || opsi.watermarkHalaman === false
    ? ''
    : gayaWatermark({ ...opsi, mode: 'tetap', opacity: 0.05 });
  const cssTambahan = typeof opsi.cssTambahan === 'string' ? opsi.cssTambahan : '';

  return `${cssTambahan}
  ${wmHalaman}
  @page { size: ${k.lebarMm}mm ${k.tinggiMm}mm; margin: ${isDuaKolom ? '8mm' : '10mm'}; }
  * { box-sizing: border-box; }
  html, body { width: 100%; max-width: 100%; margin: 0; padding: 0; }
  body { font-family: 'Times New Roman', Times, Georgia, serif; color: #000; background: #fff; font-size: ${isDuaKolom ? '10.5px' : '12.5px'}; overflow-wrap: break-word; word-wrap: break-word; }
  .katex { font-size: ${isDuaKolom ? '0.98em' : '1.02em'}; }
  .katex-mathml { display: none !important; }
  .kepala { border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 8px; }
  .kepala h1 { font-size: ${isDuaKolom ? '14px' : '15px'}; margin: 0 0 2px; }
  .kepala .meta { font-size: 10px; }
  .identitas { display: flex; flex-wrap: wrap; gap: 14px; font-size: 10.5px; margin: 6px 0 10px; }
  .identitas span { border-bottom: 1px solid #000; min-width: 115px; padding-bottom: 6px; }
  .grid-soal { display: grid; gap: ${isDuaKolom ? '3.5mm' : '4mm'}; align-items: start; width: 100%; }
  .grid-soal.grid-1 { grid-template-columns: 1fr; }
  .grid-soal.grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  /* Garis potong putus-putus di LUAR setiap butir sehingga kotak soal aman di DALAMNYA */
  .potong-wrap {
    border: 1pt dashed #475569;
    border-radius: 5px;
    padding: ${isDuaKolom ? '3.5px' : '4.5px'};
    position: relative;
    break-inside: avoid;
    page-break-inside: avoid;
    max-width: 100%;
    background: #fff;
  }
  .gunting-tag {
    position: absolute;
    top: -7.5px;
    right: 7px;
    background: #fff;
    padding: 0 4px;
    font-size: 9px;
    line-height: 1.2;
    color: #000;
    letter-spacing: 0.2px;
    z-index: 2;
  }
  .kotak {
    border: 1.3pt solid #000;
    border-radius: 3px;
    padding: ${isDuaKolom ? '6px 7.5px' : '8px 10px'};
    margin: 0;
    page-break-inside: avoid;
    position: relative;
    overflow: hidden;
    max-width: 100%;
    overflow-wrap: break-word;
    background: #fff;
  }
  /* Watermark mandiri di DALAM setiap kotak soal & kotak bacaan panjang (besar & tegas, tetap terbaca) */
  .wm-butir {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    z-index: 0;
    transform: rotate(-16deg);
    user-select: none;
    text-align: center;
  }
  .wm-butir img {
    width: ${isDuaKolom ? '36mm' : '48mm'};
    height: ${isDuaKolom ? '36mm' : '48mm'};
    object-fit: contain;
    opacity: 0.19;
    margin-bottom: 1.5mm;
  }
  .wm-butir span {
    font-family: Arial, Helvetica, sans-serif;
    font-size: ${isDuaKolom ? '11.5pt' : '15pt'};
    font-weight: 900;
    letter-spacing: ${isDuaKolom ? '1.6px' : '2.2px'};
    color: #000000;
    opacity: 0.18;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .wm-butir small {
    font-family: Arial, Helvetica, sans-serif;
    font-size: ${isDuaKolom ? '7pt' : '9pt'};
    font-weight: 800;
    letter-spacing: 1.2px;
    color: #000000;
    opacity: 0.16;
    text-transform: uppercase;
    margin-top: 1mm;
    white-space: nowrap;
  }
  .kotak-isi { position: relative; z-index: 1; }
  /* Bacaan panjang: tetap 1 lebar kertas penuh di TENGAH, soal di bawahnya 2 kolom */
  .bacaan-penuh {
    grid-column: 1 / -1;
    width: 100%;
    margin: 0 auto;
  }
  .bacaan-penuh .bacaan-kepala {
    text-align: center;
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    border-bottom: 1pt dashed #000;
    padding-bottom: 3px;
    margin-bottom: 6px;
  }
  .bacaan-penuh .bacaan-isi {
    max-width: 94%;
    margin: 0 auto;
    font-size: 10.8px;
    line-height: 1.55;
    text-align: justify;
  }
  .bacaan-penuh .bacaan-isi img { max-width: min(110mm, 100%); height: auto; margin: 5px auto; display: block; border: 0.8pt solid #000; }
  .rujuk-bacaan { font-size: 9px; font-style: italic; color: #334155; margin: 2px 0 4px; }
  .bacaan { border-left: 2.5pt solid #000; border-top: 0.6pt dashed #64748b;
            border-bottom: 0.6pt dashed #64748b; padding: 5px 7px;
            margin: 4px 0 6px; font-size: ${isDuaKolom ? '10px' : '11px'}; line-height: 1.5; text-align: justify; max-width: 100%; }
  .bacaan-rentang { font-size: 8.5px; font-style: italic; margin-bottom: 3px; }
  .bacaan img { max-width: 100%; height: auto; }
  .nsk-tabel { margin: 5px 0 6px; width: 100%; overflow: hidden; break-inside: avoid; }
  .nsk-tabel table { width: 100%; border-collapse: collapse; font-size: ${isDuaKolom ? '9.2px' : '10.5px'}; line-height: 1.3; border: 0.8pt solid #000; }
  .nsk-tabel th { background: #f8fafc; font-weight: 700; border: 0.8pt solid #000; padding: 3px 5px; text-align: left; }
  .nsk-tabel td { border: 0.8pt solid #000; padding: 3px 5px; vertical-align: top; }
  table.bs { width: 100%; border-collapse: collapse; margin: 5px 0 0; font-size: ${isDuaKolom ? '9.8px' : '11px'}; }
  table.bs th { font-size: ${isDuaKolom ? '9px' : '10px'}; border-bottom: 1px solid #000; padding: 2px 3px; }
  table.bs th:nth-child(2), table.bs th:nth-child(3), td.bs-kotak { text-align: center; width: ${isDuaKolom ? '32px' : '46px'}; }
  td.bs-teks { padding: 3px; border-bottom: 1px dotted #94a3b8; text-align: left; }
  td.bs-kotak { padding: 3px; border-bottom: 1px dotted #94a3b8; }
  td.bs-kotak::after { content: ""; display: inline-block; width: ${isDuaKolom ? '11px' : '14px'}; height: ${isDuaKolom ? '11px' : '14px'}; border: 1px solid #000; border-radius: 2px; vertical-align: middle; }
  .plx { margin: 5px 0 0 2px; font-size: ${isDuaKolom ? '10px' : '11.5px'}; }
  .plx-petunjuk { font-size: ${isDuaKolom ? '9px' : '10px'}; font-style: italic; color: #334155; margin-bottom: 4px; }
  .plx-item { display: flex; align-items: flex-start; gap: 6px; padding: 2.5px 0; line-height: 1.4; }
  .kotak-centang {
    display: inline-block;
    width: ${isDuaKolom ? '11.5px' : '13.5px'};
    height: ${isDuaKolom ? '11.5px' : '13.5px'};
    min-width: ${isDuaKolom ? '11.5px' : '13.5px'};
    border: 1.1pt solid #000;
    border-radius: 2px;
    margin-top: 2px;
    background: #fff;
  }
  .plx-teks { flex: 1; min-width: 0; }
  .jodoh { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 5px 0 0 2px; font-size: ${isDuaKolom ? '10px' : '11.5px'}; }
  .jodoh div div { padding: 2px 0; border-bottom: 1px dotted #94a3b8; }
  .isian { margin: 6px 0 0 2px; font-size: ${isDuaKolom ? '10px' : '11.5px'}; }
  .esai { margin: 6px 0 0 2px; }
  .esai > div { border-bottom: 1px solid #64748b; height: ${isDuaKolom ? '18px' : '22px'}; }
  .nomor { display: inline-block; font-size: ${isDuaKolom ? '12px' : '15px'}; font-weight: 800; border: 1.3pt solid #000;
           border-radius: 50%; width: ${isDuaKolom ? '21px' : '26px'}; height: ${isDuaKolom ? '21px' : '26px'}; line-height: ${isDuaKolom ? '18px' : '23px'}; text-align: center;
           margin-right: 6px; }
  .soal { margin: 5px 0; line-height: ${isDuaKolom ? '1.42' : '1.55'}; text-align: justify; max-width: 100%; overflow-wrap: break-word; }
  .opsi { margin: ${isDuaKolom ? '2px 0 2px 18px' : '3px 0 3px 28px'}; line-height: 1.4; max-width: calc(100% - ${isDuaKolom ? '18px' : '28px'}); overflow-wrap: break-word; }
  img.gbr { max-width: ${isDuaKolom ? '100%' : 'min(70mm, 100%)'}; max-height: ${isDuaKolom ? '36mm' : '55mm'}; height: auto; border: 0.9pt solid #000; margin: ${isDuaKolom ? '4px auto' : '6px 0 6px 28px'}; display: block; }
  .opsi img.gbr { max-width: ${isDuaKolom ? '100%' : 'min(65mm, 100%)'}; max-height: ${isDuaKolom ? '26mm' : '36mm'}; margin: 3px 0 3px 6px; }
  .kunci-teks { font-size: ${isDuaKolom ? '10px' : '11px'}; margin: 4px 0 2px ${isDuaKolom ? '18px' : '28px'}; max-width: calc(100% - ${isDuaKolom ? '18px' : '28px'}); overflow-wrap: break-word; }
  .peringatan { border: 2pt solid #000; padding: 6px 10px; font-size: 12px; font-weight: 800;
                margin-bottom: 10px; text-align: center; letter-spacing: 0.5px; }
  table.catat { width: 100%; border-collapse: collapse; margin-top: 6px; }
  table.catat td, table.catat th { border: 1pt solid #000; padding: 6px; font-size: 10.5px; vertical-align: top; }
  .tempel { border: 1.5pt dashed #000; height: 42mm; margin: 4px 0; font-size: 10px; color: #000;
            display: flex; align-items: center; justify-content: center; }
`;
}

function kepalaHtml(paket, judulDok, jumlahKolom) {
  const labelKolom = jumlahKolom === 2 ? ' · Tata Letak 2 Kolom (Siap Gunting)' : '';
  return `<div class="kepala">
    <h1>${escapeHtml(judulDok)}</h1>
    <div class="meta">${escapeHtml(paket.judul || 'Paket Latihan')} · ${escapeHtml(paket.mapel || paket.targetKategori || '')} · ${escapeHtml(paket.targetKelas || '')}${paket.bab ? ` · ${escapeHtml(paket.bab)}` : ''}${labelKolom}</div>
  </div>`;
}

function watermarkButirHtml(opsi = {}) {
  if (opsi.watermark === false) return '';
  const logo = opsi.logo || LOGO_WM_DEFAULT;
  return `<div class="wm-butir" aria-hidden="true"><img src="${escapeHtml(logo)}" alt="" /><span>ASET BIMBEL GEMILANG</span><small>DOKUMEN RESMI KELAS</small></div>`;
}

function isiJawabanKotak(soal) {
  const tipe = deteksiTipeSoalKanonik(soal);
  if (tipe === 'benar_salah' || tipe === 'pg_kategori') {
    const baris = barisBenarSalah(soal);
    if (!baris.length) return '';
    const rows = baris.map((b, i) => `<tr><td class="bs-teks">${i + 1}. ${teksKeHtml(b.teks)}</td><td class="bs-kotak"></td><td class="bs-kotak"></td></tr>`).join('');
    return `<table class="bs"><thead><tr><th style="text-align:left;">Pernyataan</th><th>Benar</th><th>Salah</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  if (tipe === 'pg_kompleks') {
    const items = ekstrakItemPgKompleks(soal);
    if (!items.length) return '';
    const rows = items.map((it) => {
      const gbr = ekstrakGambarOpsi(it.raw, soal?.gambarUrls)
        .map((src) => `<img class="gbr" src="${escapeHtml(src)}" alt="Gambar pernyataan" />`)
        .join('');
      return `<div class="plx-item"><span class="kotak-centang" aria-hidden="true"></span><div class="plx-teks">${teksKeHtml(it.teks)}${gbr}</div></div>`;
    }).join('');
    return `<div class="plx"><div class="plx-petunjuk">Beri tanda centang (✓) pada kotak pernyataan yang benar:</div>${rows}</div>`;
  }
  if (tipe === 'menjodohkan') {
    const pas = Array.isArray(soal?.pasangan) ? soal.pasangan : [];
    if (!pas.length) return '';
    const kiri = pas.map((q, i) => `<div>${i + 1}. ${teksKeHtml(String(q?.kiri || ''))}</div>`).join('');
    const kanan = pas.map((q, i) => `<div>${String.fromCharCode(65 + i)}. ${teksKeHtml(String(q?.kanan || ''))}</div>`).join('');
    return `<div class="jodoh"><div>${kiri}</div><div>${kanan}</div></div>`;
  }
  if (tipe === 'isian_singkat' || tipe === 'numerik') return '<div class="isian">Jawaban: ............................................</div>';
  if (tipe === 'esai' || tipe === 'uraian') return '<div class="esai"><div></div><div></div><div></div><div></div></div>';
  return '';
}

function isTabelKunciAtauBenarSalah(tabel) {
  if (!tabel || typeof tabel !== 'object') return false;
  const header = Array.isArray(tabel?.header || tabel?.headers || tabel?.kolom)
    ? (tabel.header || tabel.headers || tabel.kolom)
    : [];
  const rows = Array.isArray(tabel?.baris || tabel?.rows || tabel?.data)
    ? (tabel.baris || tabel.rows || tabel.data)
    : [];
  const hJoin = header.map((h) => String(h || '').toLowerCase()).join(' | ');
  if (/(benar\s*\|\s*salah|sesuai\s*\|\s*tidak\s*sesuai|tepat\s*\|\s*tidak\s*tepat)/i.test(hJoin)) {
    return true;
  }
  for (const r of rows) {
    const cells = Array.isArray(r) ? r : [r];
    if (cells.some((c) => /[✓✔☑]/.test(String(c || '')))) {
      return true;
    }
  }
  return false;
}

function stemHtml(soal, { lewatiBacaan = false, teksSoalOverride = null, gambarSudahDiBacaan = null } = {}) {
  const tipe = deteksiTipeSoalKanonik(soal);
  const bacaan = lewatiBacaan ? null : bacaanDari(soal);
  const bacaanHtml = bacaan
    ? `<div class="bacaan">${
      bacaan.rentang ? `<div class="bacaan-rentang">untuk soal ${bacaan.rentang.dari}–${bacaan.rentang.sampai}</div>` : ''
    }${
      pisahTeksDanGambar(bacaan.teks, bacaan.gambar)
        .map((sg) => (sg.jenis === 'teks'
          ? `<div>${teksKeHtml(sg.isi)}</div>`
          : `<img src="${escapeHtml(sg.url)}" alt="Gambar bacaan" />`))
        .join('')
    }</div>`
    : '';
  const teksSoal = teksSoalOverride != null ? teksSoalOverride : teksSoalDari(soal);
  const gambarTersaring = Array.isArray(soal?.gambarUrls)
    ? soal.gambarUrls.filter((u) => {
        const url = String(typeof u === 'string' ? u : u?.url || u?.src || '').trim();
        if (!url) return false;
        if (gambarSudahDiBacaan && gambarSudahDiBacaan.has(url)) return false;
        return true;
      })
    : soal?.gambarUrls;
  const badanHtml = pisahTeksDanGambar(teksSoal, gambarTersaring)
    .map((sg) => (sg.jenis === 'teks'
      ? `<div class="soal">${teksKeHtml(sg.isi)}</div>`
      : `<img class="gbr" src="${escapeHtml(sg.url)}" alt="Gambar soal ${sg.indeks + 1}" />`))
    .join('\n      ');
  const tabelMentah = soal?.tabel || soal?.tabelSoal || soal?.tabel_soal;
  const tabelHtml = (tipe === 'benar_salah' || tipe === 'pg_kategori' || isTabelKunciAtauBenarSalah(tabelMentah))
    ? ''
    : tabelNaskahHtml(tabelMentah);
  return bacaanHtml + badanHtml + tabelHtml;
}

function bacaanPanjangPenuhHtml(grup, opsi = {}) {
  const rentangLabel = grup.nomorAwal === grup.nomorAkhir
    ? `BACAAN · SOAL NO. ${grup.nomorAwal}`
    : `BACAAN · UNTUK SOAL NO. ${grup.nomorAwal} – ${grup.nomorAkhir}`;
  const isiBacaan = pisahTeksDanGambar(grup.bacaan.teks, grup.bacaan.gambar)
    .map((sg) => (sg.jenis === 'teks'
      ? `<div>${teksKeHtml(sg.isi)}</div>`
      : `<img src="${escapeHtml(sg.url)}" alt="Gambar bacaan" />`))
    .join('');
  const tabelBacaan = isTabelKunciAtauBenarSalah(grup.bacaan?.tabel)
    ? ''
    : tabelNaskahHtml(grup.bacaan?.tabel);

  return `<div class="potong-wrap bacaan-penuh">
    <span class="gunting-tag">✂ garis potong bacaan</span>
    <div class="kotak">
      ${watermarkButirHtml(opsi)}
      <div class="kotak-isi">
        <div class="bacaan-kepala">${rentangLabel}</div>
        <div class="bacaan-isi">${isiBacaan}${tabelBacaan}</div>
      </div>
    </div>
  </div>`;
}

function opsiHtml(soal) {
  const tipe = deteksiTipeSoalKanonik(soal);
  // Soal Benar/Salah, Kategori, dan PG Kompleks TIDAK memakai format A/B/C/D:
  // mereka dirender sebagai tabel centang atau daftar kotak centang di isiJawabanKotak().
  if (tipe === 'benar_salah' || tipe === 'pg_kategori' || tipe === 'pg_kompleks') {
    return '';
  }
  let opsi = [];
  if (Array.isArray(soal?.opsiJawaban) && soal.opsiJawaban.length > 0) {
    opsi = soal.opsiJawaban;
  } else if (Array.isArray(soal?.opsi) && soal.opsi.length > 0) {
    opsi = soal.opsi;
  }
  return opsi
    .map((o, i) => {
      const huruf = o?.label || String.fromCharCode(65 + i);
      const teks = typeof o === 'string' ? o : o?.text || o?.teks || '';
      const gambar = ekstrakGambarOpsi(o, soal?.gambarUrls);
      const gambarHtml = gambar
        .map((src) => `<img class="gbr" src="${escapeHtml(src)}" alt="Gambar opsi ${huruf}" />`)
        .join('');
      return `<div class="opsi"><b>${huruf}.</b> ${teksKeHtml(teks)}${gambarHtml}</div>`;
    })
    .join('');
}

function kartuButirSiswaHtml(soal, nomor, { lewatiBacaan = false, teksSoalOverride = null, labelRujuk = '', gambarSudahDiBacaan = null } = {}, opsi = {}) {
  const kodeTag = soal?.kodeSoal || soal?.kodeUnik
    ? ` <span style="font-size:10px;color:#475569;margin-left:4px;font-family:monospace;font-weight:700;">[${escapeHtml(soal.kodeSoal || soal.kodeUnik)}]</span>`
    : '';
  const rujukTag = labelRujuk ? `<div class="rujuk-bacaan">${escapeHtml(labelRujuk)}</div>` : '';
  return `<div class="potong-wrap">
    <span class="gunting-tag">✂</span>
    <div class="kotak">
      ${watermarkButirHtml(opsi)}
      <div class="kotak-isi">
        <span class="nomor">${nomor}</span>${kodeTag}
        ${rujukTag}
        ${stemHtml(soal, { lewatiBacaan, teksSoalOverride, gambarSudahDiBacaan })}
        ${opsiHtml(soal)}
        ${isiJawabanKotak(soal)}
      </div>
    </div>
  </div>`;
}

function pembahasanHtml(soal) {
  if (!soal?.pembahasan) return '';
  const isi = pisahTeksDanGambar(soal.pembahasan, soal?.gambarUrls, {
    meta: Array.isArray(soal?.gambarMeta) ? soal.gambarMeta : null,
    region: 'pembahasan',
  })
    .map((sg) => (sg.jenis === 'teks'
      ? teksKeHtml(sg.isi)
      : `<img class="gbr" src="${escapeHtml(sg.url)}" alt="Gambar pembahasan ${sg.indeks + 1}" />`))
    .join(' ');
  return `<div class="kunci-teks"><b>Pembahasan:</b> ${isi}</div>`;
}

/** DOKUMEN 1 — paket siswa: kotak soal siap gunting (1 atau 2 kolom), TANPA kunci. */
export function htmlPaketSiswa(paket = {}, soalList = [], opsi = {}) {
  const jumlahKolom = Number(opsi.kolom) === 2 ? 2 : 1;
  const blokKelompok = kelompokkanButirCetak(soalList, opsi);

  const isiGrid = blokKelompok
    .map((item) => {
      if (item.jenis === 'grup_bacaan_panjang') {
        const bacaanBlok = bacaanPanjangPenuhHtml(item, opsi);
        const gambarSudahDiBacaan = new Set(
          (Array.isArray(item.bacaan?.gambar) ? item.bacaan.gambar : [])
            .map((g) => String(typeof g === 'string' ? g : g?.url || g?.src || '').trim())
            .filter(Boolean)
        );
        const labelRujuk = item.nomorAwal === item.nomorAkhir
          ? '↑ Merujuk bacaan di atas'
          : `↑ Merujuk bacaan (Soal No. ${item.nomorAwal}–${item.nomorAkhir}) di atas`;
        const kartuSoal = item.soalItems
          .map((si) => kartuButirSiswaHtml(si.soal, si.nomor, {
            lewatiBacaan: true,
            teksSoalOverride: si.teksSoalSisa,
            labelRujuk,
            gambarSudahDiBacaan,
          }, opsi))
          .join('\n');
        return `${bacaanBlok}\n${kartuSoal}`;
      }
      return kartuButirSiswaHtml(item.soal, item.nomor, {
        lewatiBacaan: false,
        teksSoalOverride: item.teksSoalSisa,
      }, opsi);
    })
    .join('\n');

  return `<html><head><meta charset="utf-8" /><style>${gayaDasar(opsi.kertas, opsi)}</style></head><body>
    ${opsi.watermark === false || opsi.watermarkHalaman === false ? '' : watermarkHtml({ ...opsi, mode: 'tetap' })}
    ${kepalaHtml(paket, 'LEMBAR LATIHAN SISWA', jumlahKolom)}
    <div class="identitas"><span>Nama: </span><span>Kelas: </span><span>Tanggal: </span></div>
    <div style="font-size:10px;margin-bottom:8px;color:#475569;">Petunjuk: Gunting tiap kotak tepat pada garis putus-putus (✂), tempel di Buku Besar, lalu tuliskan langkah penyelesaian di sampingnya.</div>
    <div class="grid-soal grid-${jumlahKolom}">
      ${isiGrid}
    </div>
  </body></html>`;
}

/** DOKUMEN 2 — kunci tentor: TIDAK untuk dicetak sebagai berkas siswa. */
export function htmlKunciTentor(paket = {}, soalList = [], opsi = {}) {
  const jumlahKolom = Number(opsi.kolom) === 2 ? 2 : 1;
  const baris = soalList
    .map((mentah, i) => {
      const s = rapikanFormatTipeSoal(perbaikiSoalGambarOpsi(mentah));
      const kunci = escapeHtml(teksKunciSoal(s));
      const pembahasan = pembahasanHtml(s);
      const perBaris = kunciPerBaris(s);
      const kodeTag = s?.kodeSoal || s?.kodeUnik
        ? ` <span style="font-size:10px;color:#475569;margin-right:4px;font-family:monospace;font-weight:700;">[${escapeHtml(s.kodeSoal || s.kodeUnik)}]</span>`
        : '';
      return `<div class="potong-wrap">
        <span class="gunting-tag">✂</span>
        <div class="kotak">
          ${watermarkButirHtml(opsi)}
          <div class="kotak-isi">
            <span class="nomor">${i + 1}</span>${kodeTag}<b>Kunci:</b> ${kunci || '-'}${perBaris ? ` · ${perBaris}` : ''}${pembahasan}
          </div>
        </div>
      </div>`;
    })
    .join('\n');
  return `<html><head><meta charset="utf-8" /><style>${gayaDasar(opsi.kertas, opsi)}</style></head><body>
    ${opsi.watermark === false || opsi.watermarkHalaman === false ? '' : watermarkHtml({ ...opsi, mode: 'tetap' })}
    <div class="peringatan">PEGANGAN TENTOR — JANGAN DICETAK UNTUK SISWA</div>
    ${kepalaHtml(paket, 'KUNCI & PEMBAHASAN', jumlahKolom)}
    <div class="grid-soal grid-${jumlahKolom}">
      ${baris}
    </div>
  </body></html>`;
}

/** DOKUMEN 3 — lembar catatan: area tempel + kolom pengerjaan per butir. */
export function htmlLembarCatatan(paket = {}, soalList = [], opsi = {}) {
  const baris = soalList
    .map((s, i) => `<tr>
      <td style="width:10mm;text-align:center;font-weight:800;">${i + 1}</td>
      <td><div class="tempel">tempel potongan soal di sini</div></td>
      <td style="width:22mm;">&nbsp;</td>
      <td style="width:34mm;">&nbsp;</td>
    </tr>`)
    .join('\n');
  return `<html><head><meta charset="utf-8" /><style>${gayaDasar(opsi.kertas, opsi)}</style></head><body>
    ${opsi.watermark === false ? '' : watermarkHtml({ ...opsi, mode: 'tetap' })}
    ${kepalaHtml(paket, 'LEMBAR CATATAN PENGERJAAN', 1)}
    <div class="identitas"><span>Nama: </span><span>Kelas: </span><span>Tanggal: </span></div>
    <table class="catat">
      <tr><th>No</th><th>Area tempel soal</th><th>Langkah pikir</th><th>Kesimpulan / hasil</th></tr>
      ${baris}
    </table>
  </body></html>`;
}

export default {
  escapeHtml,
  teksKeHtml,
  pilihSoalUntukCetak,
  isBacaanPanjang,
  ekstrakBacaanPanjangButir,
  kelompokkanButirCetak,
  htmlPaketSiswa,
  htmlKunciTentor,
  htmlLembarCatatan,
};
