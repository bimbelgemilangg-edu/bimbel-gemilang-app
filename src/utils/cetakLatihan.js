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

function labelNomorDaftar(daftarNomor = []) {
  const unik = Array.from(new Set(daftarNomor)).sort((a, b) => a - b);
  if (unik.length === 0) return '';
  if (unik.length === 1) return `${unik[0]}`;
  // Cek apakah berurutan penuh (mis. 12, 13, 14 -> "12–14")
  const berurutan = unik.every((n, idx) => idx === 0 || n === unik[idx - 1] + 1);
  if (berurutan) return `${unik[0]}–${unik[unik.length - 1]}`;
  return unik.join(', ');
}

function hurufKodeBacaan(idx) {
  const abjad = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (idx < abjad.length) return abjad[idx];
  return `B${idx + 1}`;
}

/**
 * Mengelompokkan daftar soal untuk cetak hemat kertas:
 * 1. Soal berurutan dengan bacaan panjang yang sama digabung di bawah SATU blok bacaan.
 * 2. Jika bacaan panjang yang SAMA muncul lagi di nomor soal lain yang tidak berurutan,
 *    bacaan TIDAK dicetak ulang dua kali — soal berikutnya cukup diberi rujukan ringkas
 *    ("↑ Merujuk Bacaan A · Soal No. X") sehingga hemat kertas & muat 2 kolom rapat.
 * 3. Dalam mode 2 kolom, bacaan pendek–sedang (<= 520 karakter, tanpa gambar/tabel) yang
 *    hanya dipakai 1 soal tetap ditaruh ringkas di dalam kartu soalnya agar bisa berpasangan
 *    kiri–kanan tanpa menyisakan setengah halaman kosong.
 */
export function kelompokkanButirCetak(soalList = [], opsi = {}) {
  const batas = Number.isFinite(opsi.batasBacaanPanjang) && opsi.batasBacaanPanjang > 0
    ? opsi.batasBacaanPanjang
    : BATAS_BACAAN_PANJANG_DEFAULT;
  const isDuaKolom = Number(opsi.kolom) === 2;
  const hasil = [];
  const bacaanTerlihat = new Map(); // key -> grup pertama
  let urutanBacaan = 0;

  for (let i = 0; i < soalList.length; i += 1) {
    const soal = rapikanFormatTipeSoal(perbaikiSoalGambarOpsi(soalList[i]));
    const nomor = i + 1;
    const { bacaanPanjang, teksSoalSisa, dariInline } = ekstrakBacaanPanjangButir(soal, batas);

    if (bacaanPanjang) {
      const key = sidikBacaan(bacaanPanjang.teks);
      const prev = hasil[hasil.length - 1];

      // 1) Sama dengan bacaan tepat sebelumnya -> gabung ke grup yang sama
      if (prev && prev.jenis === 'grup_bacaan_panjang' && prev.key === key) {
        prev.nomorAkhir = nomor;
        prev.semuaNomor.push(nomor);
        prev.soalItems.push({ soal, nomor, teksSoalSisa, dariInline });
        continue;
      }

      // 2) Sama dengan bacaan yang SUDAH pernah dicetak sebelumnya (non-berurutan) -> jangan cetak ulang!
      if (key && bacaanTerlihat.has(key)) {
        const grupAsal = bacaanTerlihat.get(key);
        grupAsal.semuaNomor.push(nomor);
        grupAsal.dipakaiUlang = true;
        if (!grupAsal.kodeBacaan) {
          grupAsal.kodeBacaan = hurufKodeBacaan(urutanBacaan);
          urutanBacaan += 1;
        }
        const gambarSudahDiBacaan = new Set(
          (Array.isArray(grupAsal.bacaan?.gambar) ? grupAsal.bacaan.gambar : [])
            .map((g) => String(typeof g === 'string' ? g : g?.url || g?.src || '').trim())
            .filter(Boolean)
        );
        hasil.push({
          jenis: 'butir_rujuk',
          soal,
          nomor,
          teksSoalSisa,
          grupAsal,
          gambarSudahDiBacaan,
        });
        continue;
      }

      // 3) Bacaan baru
      const grupBaru = {
        jenis: 'grup_bacaan_panjang',
        key,
        bacaan: bacaanPanjang,
        nomorAwal: nomor,
        nomorAkhir: nomor,
        semuaNomor: [nomor],
        kodeBacaan: '',
        dipakaiUlang: false,
        soalItems: [{ soal, nomor, teksSoalSisa, dariInline }],
      };
      hasil.push(grupBaru);
      if (key) bacaanTerlihat.set(key, grupBaru);
    } else {
      hasil.push({
        jenis: 'butir',
        soal,
        nomor,
        teksSoalSisa,
      });
    }
  }

  // Pass 2 (khusus mode 2 kolom): jika grup bacaan hanya dipakai 1 soal, tidak dipakai ulang,
  // bacaannya ringkas (<= 520 karakter) dan tanpa gambar/tabel, masukkan langsung ke kartu soal
  // tunggal agar bisa berjejer 2 kolom kiri–kanan tanpa celah kosong!
  if (isDuaKolom) {
    return hasil.map((item) => {
      if (
        item.jenis === 'grup_bacaan_panjang' &&
        item.soalItems.length === 1 &&
        !item.dipakaiUlang
      ) {
        const pjg = panjangTeksBersih(item.bacaan?.teks);
        const adaGambar = Array.isArray(item.bacaan?.gambar) && item.bacaan.gambar.length > 0;
        const adaTabel = Boolean(item.bacaan?.tabel);
        if (pjg <= 520 && !adaGambar && !adaTabel) {
          const si = item.soalItems[0];
          return {
            jenis: 'butir',
            soal: si.soal,
            nomor: si.nomor,
            teksSoalSisa: si.dariInline ? teksSoalDari(si.soal) : si.teksSoalSisa,
          };
        }
      }
      return item;
    });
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
  @page { size: ${k.lebarMm}mm ${k.tinggiMm}mm; margin: ${isDuaKolom ? '6.5mm' : '10mm'}; }
  * { box-sizing: border-box; }
  html, body { width: 100%; max-width: 100%; margin: 0; padding: 0; }
  body { font-family: 'Times New Roman', Times, Georgia, serif; color: #000; background: #fff; font-size: ${isDuaKolom ? '9.8px' : '12.5px'}; overflow-wrap: break-word; word-wrap: break-word; }
  .katex { font-size: ${isDuaKolom ? '0.96em' : '1.02em'}; }
  .katex-mathml { display: none !important; }
  .kepala { border-bottom: 1.8px solid #000; padding-bottom: ${isDuaKolom ? '3px' : '5px'}; margin-bottom: ${isDuaKolom ? '5px' : '8px'}; }
  .kepala h1 { font-size: ${isDuaKolom ? '13px' : '15px'}; margin: 0 0 1px; }
  .kepala .meta { font-size: ${isDuaKolom ? '9.2px' : '10px'}; }
  .identitas { display: flex; flex-wrap: wrap; gap: ${isDuaKolom ? '10px' : '14px'}; font-size: ${isDuaKolom ? '9.8px' : '10.5px'}; margin: ${isDuaKolom ? '4px 0 5px' : '6px 0 10px'}; }
  .identitas span { border-bottom: 1px solid #000; min-width: 110px; padding-bottom: ${isDuaKolom ? '3px' : '6px'}; }
  .petunjuk-cetak { font-size: ${isDuaKolom ? '9px' : '10px'}; margin-bottom: ${isDuaKolom ? '5px' : '8px'}; color: #475569; }
  .grid-soal { display: grid; gap: ${isDuaKolom ? '2.4mm' : '4mm'}; align-items: start; width: 100%; }
  .grid-soal.grid-1 { grid-template-columns: 1fr; }
  .grid-soal.grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-flow: dense; }
  /* Garis potong putus-putus di LUAR setiap butir sehingga kotak soal aman di DALAMNYA */
  .potong-wrap {
    border: 1pt dashed #475569;
    border-radius: 5px;
    padding: ${isDuaKolom ? '2.5px' : '4.5px'};
    position: relative;
    break-inside: avoid;
    page-break-inside: avoid;
    max-width: 100%;
    background: #fff;
  }
  .gunting-tag {
    position: absolute;
    top: -7px;
    right: 6px;
    background: #fff;
    padding: 0 3px;
    font-size: ${isDuaKolom ? '8.5px' : '9px'};
    line-height: 1.2;
    color: #000;
    letter-spacing: 0.2px;
    z-index: 2;
  }
  .kotak {
    border: 1.2pt solid #000;
    border-radius: 3px;
    padding: ${isDuaKolom ? '4.5px 6px' : '8px 10px'};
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
    width: ${isDuaKolom ? '30mm' : '48mm'};
    height: ${isDuaKolom ? '30mm' : '48mm'};
    object-fit: contain;
    opacity: 0.17;
    margin-bottom: 1mm;
  }
  .wm-butir span {
    font-family: Arial, Helvetica, sans-serif;
    font-size: ${isDuaKolom ? '10.5pt' : '15pt'};
    font-weight: 900;
    letter-spacing: ${isDuaKolom ? '1.4px' : '2.2px'};
    color: #000000;
    opacity: 0.16;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .wm-butir small {
    font-family: Arial, Helvetica, sans-serif;
    font-size: ${isDuaKolom ? '6.5pt' : '9pt'};
    font-weight: 800;
    letter-spacing: 1px;
    color: #000000;
    opacity: 0.14;
    text-transform: uppercase;
    margin-top: 0.8mm;
    white-space: nowrap;
  }
  .kotak-isi { position: relative; z-index: 1; }
  /* Bacaan panjang penuh (untuk 2+ soal berurutan): rapat, 2 kolom koran bila teks panjang */
  .bacaan-penuh {
    grid-column: 1 / -1;
    width: 100%;
    margin: 0 auto;
  }
  /* Pasangan bacaan + 1 soal berdampingan kiri-kanan (menghilangkan 50% ruang kosong kanan!) */
  .bacaan-samping {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: 1.55fr 1fr;
    gap: 2.4mm;
    align-items: start;
    width: 100%;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .bacaan-kepala {
    text-align: center;
    font-size: ${isDuaKolom ? '9.5px' : '10.5px'};
    font-weight: 800;
    letter-spacing: 0.35px;
    text-transform: uppercase;
    border-bottom: 0.9pt dashed #000;
    padding-bottom: 2px;
    margin-bottom: 4px;
  }
  .bacaan-isi {
    max-width: 100%;
    margin: 0 auto;
    font-size: ${isDuaKolom ? '9.5px' : '10.8px'};
    line-height: ${isDuaKolom ? '1.36' : '1.52'};
    text-align: justify;
  }
  .bacaan-isi.bacaan-koran {
    column-count: 2;
    column-gap: 4.5mm;
    column-rule: 0.5pt dashed #94a3b8;
  }
  .bacaan-isi img {
    max-width: ${isDuaKolom ? 'min(78mm, 100%)' : 'min(100mm, 100%)'};
    max-height: ${isDuaKolom ? '36mm' : '52mm'};
    width: auto;
    height: auto;
    object-fit: contain;
    margin: 3.5px auto;
    display: block;
    border: 0.8pt solid #000;
  }
  .rujuk-bacaan { font-size: 8.6px; font-style: italic; color: #334155; margin: 1.5px 0 3px; }
  .bacaan { border-left: 2pt solid #000; border-top: 0.6pt dashed #64748b;
            border-bottom: 0.6pt dashed #64748b; padding: ${isDuaKolom ? '3.5px 5.5px' : '5px 7px'};
            margin: ${isDuaKolom ? '3px 0 4px' : '4px 0 6px'}; font-size: ${isDuaKolom ? '9.3px' : '11px'}; line-height: ${isDuaKolom ? '1.35' : '1.5'}; text-align: justify; max-width: 100%; }
  .bacaan-rentang { font-size: 8.5px; font-style: italic; margin-bottom: 2px; }
  .bacaan img { max-width: 100%; max-height: ${isDuaKolom ? '32mm' : '48mm'}; width: auto; height: auto; object-fit: contain; display: block; margin: 3px auto; }
  .nsk-tabel { margin: 4px 0 5px; width: 100%; overflow: hidden; break-inside: avoid; }
  .nsk-tabel table { width: 100%; border-collapse: collapse; font-size: ${isDuaKolom ? '8.8px' : '10.5px'}; line-height: 1.28; border: 0.8pt solid #000; }
  .nsk-tabel th { background: #fff; font-weight: 700; border: 0.8pt solid #000; padding: 2.5px 4px; text-align: left; }
  .nsk-tabel td { border: 0.8pt solid #000; padding: 2.5px 4px; vertical-align: top; }
  table.bs { width: 100%; border-collapse: collapse; margin: 4px 0 0; font-size: ${isDuaKolom ? '9.2px' : '11px'}; }
  table.bs th { font-size: ${isDuaKolom ? '8.6px' : '10px'}; border-bottom: 1px solid #000; padding: 2px 3px; }
  table.bs th:nth-child(2), table.bs th:nth-child(3), td.bs-kotak { text-align: center; width: ${isDuaKolom ? '30px' : '46px'}; }
  td.bs-teks { padding: 2.5px; border-bottom: 1px dotted #94a3b8; text-align: left; }
  td.bs-kotak { padding: 2.5px; border-bottom: 1px dotted #94a3b8; }
  td.bs-kotak::after { content: ""; display: inline-block; width: ${isDuaKolom ? '10.5px' : '14px'}; height: ${isDuaKolom ? '10.5px' : '14px'}; border: 1px solid #000; border-radius: 2px; vertical-align: middle; }
  .plx { margin: 4px 0 0 2px; font-size: ${isDuaKolom ? '9.4px' : '11.5px'}; }
  .plx-petunjuk { font-size: ${isDuaKolom ? '8.6px' : '10px'}; font-style: italic; color: #334155; margin-bottom: 3px; }
  .plx-item { display: flex; align-items: flex-start; gap: 5px; padding: 1.8px 0; line-height: 1.32; }
  .kotak-centang {
    display: inline-block;
    width: ${isDuaKolom ? '10.5px' : '13.5px'};
    height: ${isDuaKolom ? '10.5px' : '13.5px'};
    min-width: ${isDuaKolom ? '10.5px' : '13.5px'};
    border: 1.1pt solid #000;
    border-radius: 2px;
    margin-top: 1.5px;
    background: #fff;
  }
  .plx-teks { flex: 1; min-width: 0; }
  .jodoh { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 4px 0 0 2px; font-size: ${isDuaKolom ? '9.4px' : '11.5px'}; }
  .jodoh div div { padding: 2px 0; border-bottom: 1px dotted #94a3b8; }
  .isian { margin: 5px 0 0 2px; font-size: ${isDuaKolom ? '9.4px' : '11.5px'}; }
  .esai { margin: 5px 0 0 2px; }
  .esai > div { border-bottom: 1px solid #64748b; height: ${isDuaKolom ? '16px' : '22px'}; }
  .nomor { display: inline-block; font-size: ${isDuaKolom ? '11px' : '15px'}; font-weight: 800; border: 1.2pt solid #000;
           border-radius: 50%; width: ${isDuaKolom ? '19px' : '26px'}; height: ${isDuaKolom ? '19px' : '26px'}; line-height: ${isDuaKolom ? '16px' : '23px'}; text-align: center;
           margin-right: 5px; }
  .soal { margin: ${isDuaKolom ? '3px 0' : '5px 0'}; line-height: ${isDuaKolom ? '1.35' : '1.55'}; text-align: justify; max-width: 100%; overflow-wrap: break-word; }
  .opsi { margin: ${isDuaKolom ? '1.5px 0 1.5px 14px' : '3px 0 3px 28px'}; line-height: ${isDuaKolom ? '1.32' : '1.4'}; max-width: calc(100% - ${isDuaKolom ? '14px' : '28px'}); overflow-wrap: break-word; }
  img.gbr { max-width: ${isDuaKolom ? '100%' : 'min(70mm, 100%)'}; max-height: ${isDuaKolom ? '32mm' : '55mm'}; width: auto; height: auto; object-fit: contain; border: 0.9pt solid #000; margin: ${isDuaKolom ? '3px auto' : '6px 0 6px 28px'}; display: block; }
  .opsi img.gbr { max-width: ${isDuaKolom ? '100%' : 'min(65mm, 100%)'}; max-height: ${isDuaKolom ? '22mm' : '36mm'}; margin: 2px 0 2px 6px; }
  .kunci-teks { font-size: ${isDuaKolom ? '9.4px' : '11px'}; margin: 3px 0 2px ${isDuaKolom ? '14px' : '28px'}; max-width: calc(100% - ${isDuaKolom ? '14px' : '28px'}); overflow-wrap: break-word; }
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

function bacaanPanjangPenuhHtml(grup, opsi = {}, { modeSamping = false } = {}) {
  const nomorDaftar = Array.isArray(grup.semuaNomor) && grup.semuaNomor.length > 0
    ? grup.semuaNomor
    : [grup.nomorAwal, ...(grup.nomorAkhir !== grup.nomorAwal ? [grup.nomorAkhir] : [])];
  const labelNomor = labelNomorDaftar(nomorDaftar);
  const kodePrefix = grup.kodeBacaan ? `BACAAN ${grup.kodeBacaan}` : 'BACAAN';
  const rentangLabel = nomorDaftar.length === 1
    ? `${kodePrefix} · SOAL NO. ${labelNomor}`
    : `${kodePrefix} · UNTUK SOAL NO. ${labelNomor}`;

  const isiBacaan = pisahTeksDanGambar(grup.bacaan.teks, grup.bacaan.gambar)
    .map((sg) => (sg.jenis === 'teks'
      ? `<div>${teksKeHtml(sg.isi)}</div>`
      : `<img src="${escapeHtml(sg.url)}" alt="Gambar bacaan" />`))
    .join('');
  const tabelBacaan = isTabelKunciAtauBenarSalah(grup.bacaan?.tabel)
    ? ''
    : tabelNaskahHtml(grup.bacaan?.tabel);

  // Gunakan tata letak 2 kolom koran di dalam kotak bacaan penuh jika teks panjang (>620 char) tanpa tabel
  const isDuaKolom = Number(opsi.kolom) === 2;
  const pakaiKoran = isDuaKolom && !modeSamping && !tabelBacaan && panjangTeksBersih(grup.bacaan?.teks) >= 620;
  const kelasWrap = modeSamping ? 'potong-wrap' : 'potong-wrap bacaan-penuh';
  const kelasIsi = pakaiKoran ? 'bacaan-isi bacaan-koran' : 'bacaan-isi';

  return `<div class="${kelasWrap}">
    <span class="gunting-tag">✂ garis potong bacaan</span>
    <div class="kotak">
      ${watermarkButirHtml(opsi)}
      <div class="kotak-isi">
        <div class="bacaan-kepala">${rentangLabel}</div>
        <div class="${kelasIsi}">${isiBacaan}${tabelBacaan}</div>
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

/** DOKUMEN 1 — paket siswa: kotak soal siap gunting (1 atau 2 kolom hemat kertas), TANPA kunci. */
export function htmlPaketSiswa(paket = {}, soalList = [], opsi = {}) {
  const jumlahKolom = Number(opsi.kolom) === 2 ? 2 : 1;
  const blokKelompok = kelompokkanButirCetak(soalList, { ...opsi, kolom: jumlahKolom });

  const isiGrid = blokKelompok
    .map((item) => {
      if (item.jenis === 'grup_bacaan_panjang') {
        const gambarSudahDiBacaan = new Set(
          (Array.isArray(item.bacaan?.gambar) ? item.bacaan.gambar : [])
            .map((g) => String(typeof g === 'string' ? g : g?.url || g?.src || '').trim())
            .filter(Boolean)
        );
        const nomorDaftar = Array.isArray(item.semuaNomor) && item.semuaNomor.length > 0
          ? item.semuaNomor
          : [item.nomorAwal];
        const labelNomor = labelNomorDaftar(nomorDaftar);
        const namaBacaan = item.kodeBacaan ? `Bacaan ${item.kodeBacaan}` : 'bacaan';

        // Mode 2 kolom & hanya 1 soal langsung di grup ini -> taruh BACAAN di KIRI & SOAL tepat di KANAN
        // agar TIDAK PERNAH ada setengah halaman kosong di sebelah kanan!
        if (jumlahKolom === 2 && item.soalItems.length === 1) {
          const si = item.soalItems[0];
          const bacaanKiri = bacaanPanjangPenuhHtml(item, opsi, { modeSamping: true });
          const labelSamping = item.kodeBacaan
            ? `← Merujuk ${namaBacaan} di samping`
            : '← Merujuk bacaan di samping';
          const soalKanan = kartuButirSiswaHtml(si.soal, si.nomor, {
            lewatiBacaan: true,
            teksSoalOverride: si.teksSoalSisa,
            labelRujuk: labelSamping,
            gambarSudahDiBacaan,
          }, opsi);
          return `<div class="bacaan-samping">\n${bacaanKiri}\n${soalKanan}\n</div>`;
        }

        const bacaanBlok = bacaanPanjangPenuhHtml(item, opsi, { modeSamping: false });
        const labelRujuk = nomorDaftar.length === 1
          ? `↑ Merujuk ${namaBacaan} di atas`
          : `↑ Merujuk ${namaBacaan} (Soal No. ${labelNomor}) di atas`;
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

      if (item.jenis === 'butir_rujuk') {
        const g = item.grupAsal;
        const labelRujuk = `↑ Merujuk Bacaan ${g.kodeBacaan} (pada Soal No. ${g.nomorAwal})`;
        return kartuButirSiswaHtml(item.soal, item.nomor, {
          lewatiBacaan: true,
          teksSoalOverride: item.teksSoalSisa,
          labelRujuk,
          gambarSudahDiBacaan: item.gambarSudahDiBacaan,
        }, opsi);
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
    <div class="petunjuk-cetak">Petunjuk: Gunting tiap kotak tepat pada garis putus-putus (✂), tempel di Buku Besar, lalu tuliskan langkah penyelesaian di sampingnya.</div>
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
