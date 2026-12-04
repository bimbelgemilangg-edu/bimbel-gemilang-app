// src/utils/naskahSoal.js
// ============================================================
// MESIN NASKAH CETAK GAYA UJIAN (arahan owner 2026-10-08: "sistem
// menata layout print seperti ini, rapi dengan gambar disesuaikan
// tidak terlalu kecil dan besar, sistem menata secara otomatis,
// tentor tinggal pilih ukuran kertas lalu print" -- sambil mengirim
// tangkapan layar naskah TKA dua kolom yang rapi).
//
// Beda gaya dengan mesin lama (cetakLatihan.js = kotak siap gunting
// satu kolom untuk buku progres): di sini butir soal mengalir ke
// KOLOM-KOLOM setinggi halaman persis naskah ujian asli -- nomor
// menggantung di kiri, gambar mendampingi teks dengan ukuran yang
// DIHITUNG dari piksel aslinya, pilihan ganda pendek tersusun dua
// kolom supaya hemat tempat.
//
// Semua fungsi di sini MURNI dan diuji di Node oleh
// tests/naskahSoal.test.mjs. Tinggi tiap butir TIDAK ditebak di sini:
// halaman guru mengukur butir sungguhan di lapisan ukur tersembunyi
// (lihat CetakPaketLatihan.jsx), lalu menyerahkan tinggi milimeter
// ke susunKeKolom() supaya susunan halaman di layar = susunan di
// kertas. Kenapa tidak pakai CSS multi-column saja? Karena kolom CSS
// menyeimbangkan tinggi sendiri dan membelah butir seenaknya saat
// cetak lintas halaman -- padahal naskah ujian yang benar tidak
// pernah memotong satu butir di tengah kolom.
// ============================================================

import katex from 'katex';
import { pecahSegmenMatematika, sumberKaTeX } from './segmenMatematika.js';
import { pisahTeksDanGambar } from './penempatanGambar.js';
import { bersihkanTeksOpsi } from './bersihkanGlifKunci.js';

// ---- geometri kertas (milimeter) ----
// Ukuran yang ditawarkan dipilih dari kertas yang benar-benar ada di
// percetakan Indonesia: A4 (standar), F4/Folio (kertas sekolah paling
// umum), Letter (sisa stok kantor), A5 (buku progres kecil).
export const DAFTAR_KERTAS = [
  { kode: 'A4', label: 'A4 (210 × 297 mm)', lebarMm: 210, tinggiMm: 297 },
  { kode: 'F4', label: 'F4 / Folio (215 × 330 mm)', lebarMm: 215, tinggiMm: 330 },
  { kode: 'LETTER', label: 'Letter (216 × 279 mm)', lebarMm: 216, tinggiMm: 279 },
  { kode: 'A5', label: 'A5 (148 × 210 mm)', lebarMm: 148, tinggiMm: 210 },
];

export const MARGIN_MM = 10;        // napas tepi; <10mm pemotong kertas memakan nomor
export const GAP_KOLOM_MM = 6;      // jarak antar kolom, cukup untuk jempol menahan lembar
export const FOOTER_MM = 8;         // pita nomor halaman di kaki tiap halaman
export const SLACK_KOLOM_MM = 2;    // cadangan anti-tumpah: pengukuran layar meleset ±1mm

// 🔥 2026-10-09 (owner: "perkecil font bacaan dan rapikan agar muat kanan
// kiri, atau khusus bacaan panjang gausah kanan kiri").
// WACANA PANJANG tidak boleh diremas ke dalam satu kolom: di kertas hasil
// cetak owner, butir berwacana raksasa masuk kolom sendirian, kolom sebelahnya
// kosong, lalu isinya meluber lewat kaki halaman (opsi A/B terpotong).
// Aturan baru:
//   - blok yang lebih tinggi dari satu kolom  -> HALAMAN LEBAR PENUH
//     (satu kolom yang melebar selebar isi kertas, tanpa kanan-kiri);
//   - blok bacaan yang lebih tinggi dari AMBANG_BACAAN_PANJANG bagian kolom
//     juga dicetak lebar penuh, karena lebar penuh memangkas tingginya
//     hampir separuh dan barisnya jauh lebih enak dibaca;
//   - FAKTOR_TINGGI_LEBAR_PENUH dipakai menaksir tinggi blok setelah
//     melebar (teks 2x lebih lebar ~= tinggi 0.55x).
export const AMBANG_BACAAN_PANJANG = 0.62;
export const FAKTOR_TINGGI_LEBAR_PENUH = 0.55;

/** Tinggi ambang (mm): bacaan di atas ini dianggap "panjang". */
export function ambangBacaanPanjangMm(kapasitasMm) {
  return (kapasitasMm > 0 ? kapasitasMm : 240) * AMBANG_BACAAN_PANJANG;
}

/** Taksiran tinggi sebuah blok bila dicetak melebar sepenuh isi kertas. */
export function tinggiLebarPenuhMm(tinggiKolomMm) {
  const h = Number(tinggiKolomMm);
  return Number.isFinite(h) && h > 0 ? h * FAKTOR_TINGGI_LEBAR_PENUH : 0;
}

/** Blok ini tidak mungkin muat di satu kolom -> wajib halaman lebar penuh. */
export function butuhLebarPenuh(tinggiKolomMm, kapasitasMm) {
  const h = Number(tinggiKolomMm);
  return Number.isFinite(h) && h > (kapasitasMm > 0 ? kapasitasMm : 240);
}

// 🔥 2026-10-08: pembaca field sadar-alias + konstanta watermark dipusatkan
// di fieldButirSoal.js supaya mesin cetak dan kartu baca layar tidak punya
// dua pengertian berbeda soal "teks soal" dan "bacaan".
import { teksSoalDari, bacaanDari, kunciStimulus, gambarButirDari, WATERMARK } from './fieldButirSoal.js';
import { kodePaketTampil } from './kodePaket.js';
import { kodeSoalSiswa } from './kodeSoalSiswa.js';
// 🔥 BARU (2026-10-10, permintaan owner): naskah cetak bergaya buku sumber --
// kode sumber jadi kepala butir, pembahasan berstruktur (premis, kesimpulan
// bergaris, jawaban tebal). Parser strukturnya murni & teruji.
import { pisahKodeSumber, strukturPembahasan } from './strukturPembahasan.js';
import { lengkapEkorJawaban } from './bersihkanOcr.js';
// 🔥 2026-11-03 (paket keluhan siswa, perluasan sisi guru): lembar cetak &
// unduhan guru dulu membaca baris benar-salah hanya dari field
// `tabelBenarSalah`+`kunci`, padahal dialek produksi juga punya
// `tabel_benar_salah` dan kunci di `jawaban` -- lembar KUNCI guru bisa
// terbit tanpa kunci sama sekali. Kini pakai sumber kanonik yang sama
// dengan skoring & renderer siswa.
import { pilihBarisBenarSalah } from './skorSoalTryOut.js';
import { kunciBarisBenarSalah, kunciHurufPgKompleks } from './skoringSoalKompleks.js';
import { deteksiTipeSoalKanonik, ekstrakItemPgKompleks, rapikanFormatTipeSoal } from './perbaikiSoalTerbitan.js';

// Di-re-export supaya pemakai mesin cetak cukup mengimpor dari satu berkas,
// dan supaya test bisa memaku bahwa layar & cetak memakai konstanta yang sama.
export { WATERMARK };

export function kertasDariKode(kode) {
  return DAFTAR_KERTAS.find((k) => k.kode === String(kode || '').toUpperCase()) || DAFTAR_KERTAS[0];
}

/**
 * Geometri untuk opsi "1 Kolom + Kolom Catatan (Coretan Siswa)":
 * Soal mengambil ~73% lebar (~135mm), kolom catatan/coretan mengambil ~27% (~50mm).
 */
export function lebarKolomCatatanMm(kertas) {
  const usable = kertas.lebarMm - 2 * MARGIN_MM;
  const lebarCatatan = Math.round(usable * 0.27);
  const lebarSoal = Math.round((usable - lebarCatatan - GAP_KOLOM_MM) * 10) / 10;
  return { lebarSoal, lebarCatatan };
}

/** Lebar satu kolom = lebar isi dibagi kolom, dikurangi sela antar kolom. */
export function lebarKolomMm(kertas, jumlahKolom) {
  if (jumlahKolom === 'catatan') {
    return lebarKolomCatatanMm(kertas).lebarSoal;
  }
  const n = jumlahKolom > 1 ? jumlahKolom : 1;
  const isi = kertas.lebarMm - 2 * MARGIN_MM - (n - 1) * GAP_KOLOM_MM;
  return Math.round((isi / n) * 10) / 10;
}

/**
 * Kolom otomatis: dua kolom hanya kalau tiap kolom masih >= 70mm
// (sekitar 45 huruf sebaris). Di bawah itu teks soal matematika
 * terpotong-potong jelek, jadi satu kolom saja (A5).
 */
export function kolomOtomatis(kertas) {
  return lebarKolomMm(kertas, 2) >= 70 ? 2 : 1;
}

/** Tinggi isi satu kolom yang boleh diisi blok butir. */
export function kapasitasKolomMm(kertas) {
  return Math.round((kertas.tinggiMm - 2 * MARGIN_MM - FOOTER_MM - SLACK_KOLOM_MM) * 10) / 10;
}

/** Aturan @page supaya dialog cetak Chrome langsung menawarkan kertas yang benar. */
export function cssPage(kertas) {
  return `@page { size: ${kertas.lebarMm}mm ${kertas.tinggiMm}mm; margin: 0; }\n`;
}

// ---- ukuran gambar: "tidak terlalu kecil dan tidak terlalu besar" ----
// KENAPA dihitung dari piksel asli: gambar scan 1500px yang dipaksa
// 30mm menjadi buram, diagram 300px yang dilebar 90mm menjadi pecah.
// Wilayah rasio (lebar/tinggi):
//   r >= 2.0  -> diagram melebar (grafik v-t, tabel): sepenuh kolom (blok di tengah).
//   0.5..2.0  -> standar naskah ujian (infografis, diagram, foto, chart):
//                WAJIB mode 'blok' di tengah, mengisi 75-88% lebar kolom
//                (65-82mm pada 2 kolom, hingga 110mm pada 1 kolom) dengan tinggi
//                maksimal 92mm agar teks dan angka terbaca jelas saat dicetak,
//                dan opsi jawaban tidak terhimpit di samping.
//   r <  0.5  -> gambar menjulang tinggi (bagian tumbuhan, skala): blok di
//                tengah, tinggi <= 75mm, lebar minimal 28mm.
export function ukuranGambarNaskah(lebarAsli, tinggiAsli, lebarKolom, preferensi = {}) {
  const l = Number(lebarAsli);
  const t = Number(tinggiAsli);
  if (!Number.isFinite(l) || !Number.isFinite(t) || l <= 0 || t <= 0) return null;
  const r = l / t;
  const bulat = (x) => Math.round(x * 10) / 10;
  const izinkanSamping = preferensi?.izinkanSamping === true;

  // 1. Diagram / grafik / tabel sangat lebar (r >= 2.0)
  if (r >= 2.0) {
    const lebar = Math.min(0.95 * lebarKolom, 165);
    return { mode: 'blok', lebarMm: bulat(lebar), tinggiMm: bulat(lebar / r) };
  }

  // 2. Hanya bila pemanggil EKSPLISIT meminta mode samping (mis. thumbnail kecil khusus)
  if (izinkanSamping && r >= 0.8) {
    let lebar = Math.max(30, Math.min(0.4 * lebarKolom, 55));
    let tinggi = lebar / r;
    if (tinggi > 48) { tinggi = 48; lebar = Math.min(48 * r, 0.45 * lebarKolom); tinggi = lebar / r; }
    return { mode: 'samping', lebarMm: bulat(lebar), tinggiMm: bulat(tinggi) };
  }

  // 3. Gambar sangat tinggi / kurus (r < 0.5)
  if (r < 0.5) {
    let tinggi = 75;
    let lebar = tinggi * r;
    if (lebar < 28) { lebar = 28; tinggi = Math.min(85, 28 / r); }
    if (lebar > lebarKolom * 0.85) { lebar = lebarKolom * 0.85; tinggi = lebar / r; }
    return { mode: 'blok', lebarMm: bulat(lebar), tinggiMm: bulat(tinggi) };
  }

  // 4. Standar naskah cetak ujian (0.5 <= r < 2.0): foto, bagan, infografis, diagram geometri
  // WAJIB mode: 'blok' di tengah, mengisi 75-88% lebar kolom (di 2 kolom: 68-82mm,
  // di 1 kolom: hingga 110mm) dengan tinggi dibatasi maksimal 92mm agar semua teks,
  // angka, dan detail terbaca jelas saat dicetak, dan opsi tidak terhimpit di samping.
  const maxLebar = Math.min(lebarKolom * 0.88, 110);
  let targetLebar = Math.min(lebarKolom * 0.85, 105);
  let tinggi = targetLebar / r;
  let lebar = targetLebar;
  if (tinggi > 92) {
    tinggi = 92;
    lebar = Math.min(92 * r, maxLebar);
  }
  // Pastikan lebar tidak terlalu kecil untuk keterbacaan teks/angka di dalam gambar
  if (lebar < Math.min(58, lebarKolom * 0.7)) {
    lebar = Math.min(Math.max(58, lebarKolom * 0.75), maxLebar);
    tinggi = Math.min(95, lebar / r);
  }
  return { mode: 'blok', lebarMm: bulat(lebar), tinggiMm: bulat(tinggi) };
}

// ---- susunan pilihan ganda ----
// Naskah TKA asli menaruh pilihan pendek "(A) 8(4 − π)." berdampingan
// dua kolom, tapi pilihan berupa persamaan panjang tetap satu kolom
// supaya tidak terpenggal. Ambangnya dihitung dari lebar kolom:
// 11px Arial ≈ 1,55mm per huruf.
export const MM_PER_HURUF = 1.55;
export function kolomPilihanNaskah(daftarTeksOpsi, lebarKolom) {
  const opsi = Array.isArray(daftarTeksOpsi) ? daftarTeksOpsi.map((o) => String(o ?? '')) : [];
  if (opsi.length < 4) return 1;
  const hurufSebaris = (lebarKolom - 4) / MM_PER_HURUF;
  const terpanjang = Math.max(...opsi.map((o) => o.length));
  return terpanjang <= hurufSebaris * 0.46 ? 2 : 1;
}

// ---- penyusun halaman (murni, urutan butir TIDAK diacak) ----
/**
 * Masukan tinggi tiap blok (mm) sesuai urutan, keluaran susunan
 * halaman -> kolom -> indeks blok. Aturan:
 *   - blok tidak pernah dibelah: tidak muat di kolom ini => kolom baru;
 *   - kolom penuh => halaman baru;
 *   - blok WACANA PANJANG (di atas ambangBacaanPanjangMm, atau lebih tinggi
 *     dari satu kolom) naik ke PITA LEBAR PENUH di atas halamannya sendiri,
 *     lalu soal-soal berikutnya tetap dua kolom di bawah pita itu. Bila masih
 *     lebih tinggi dari satu halaman penuh, dicatat di `peringatan`.
 */
export function susunKeKolom(tinggiBlokMm, kapasitasMm, kolomPerHalaman, opsiSusun = {}) {
  const kapasitas = kapasitasMm > 0 ? kapasitasMm : 100;
  const isCatatan = kolomPerHalaman === 'catatan' || opsiSusun.modeKolom === 'catatan';
  const perHal = isCatatan ? 1 : (kolomPerHalaman > 1 ? kolomPerHalaman : 1);
  const penuhDitandai = Array.isArray(opsiSusun.blokPenuh) ? opsiSusun.blokPenuh : [];
  const tinggiLebarTerukur = Array.isArray(opsiSusun.tinggiLebarMm) ? opsiSusun.tinggiLebarMm : null;
  const pakaiPita = perHal > 1 && !isCatatan;
  const daftar = Array.isArray(tinggiBlokMm) ? tinggiBlokMm : [];

  if (!daftar.length) {
    return { halaman: [], peringatan: [], modeHalaman: [], lebarHalaman: [], luapan: [], strukturHalaman: [] };
  }

  const peringatan = [];

  // Tentukan blok mana saja yang menjadi pita lebar penuh
  const isBand = new Array(daftar.length).fill(false);
  if (pakaiPita) {
    for (let i = 1; i < daftar.length; i += 1) {
      const h = Number.isFinite(daftar[i]) && daftar[i] > 0 ? daftar[i] : 10;
      if (!!penuhDitandai[i] || butuhLebarPenuh(h, kapasitas)) {
        isBand[i] = true;
      }
    }
    // Kop (indeks 0) ikut naik ke pita bila blok 1 adalah pita dan muat bersama kop di halaman 1
    if (daftar.length > 1 && isBand[1]) {
      const h0 = Number.isFinite(daftar[0]) && daftar[0] > 0 ? daftar[0] : 26;
      const h1 = Number.isFinite(daftar[1]) && daftar[1] > 0 ? daftar[1] : 40;
      const h1Lebar = (tinggiLebarTerukur && tinggiLebarTerukur[1] > 0) ? tinggiLebarTerukur[1] : tinggiLebarPenuhMm(h1);
      if (h0 + h1Lebar <= kapasitas) {
        isBand[0] = true;
      }
    }
  }

  // Kelompokkan butir menjadi segmen-segmen ('band' atau 'soal')
  const groups = [];
  let currGroup = null;
  for (let i = 0; i < daftar.length; i += 1) {
    const h = Number.isFinite(daftar[i]) && daftar[i] > 0 ? daftar[i] : 10;
    const jenis = isBand[i] ? 'band' : 'soal';
    if (!currGroup || currGroup.jenis !== jenis) {
      currGroup = { jenis, items: [] };
      groups.push(currGroup);
    }
    const terukur = (tinggiLebarTerukur && i < tinggiLebarTerukur.length && tinggiLebarTerukur[i] > 0) ? tinggiLebarTerukur[i] : 0;
    const hLebar = terukur > 0 ? terukur : (i === 0 ? h : tinggiLebarPenuhMm(h));
    if (isBand[i] && hLebar > kapasitas) peringatan.push(i);
    currGroup.items.push({ idx: i, h, hLebar });
  }

  const strukturHalaman = [];
  const bukaHal = () => {
    strukturHalaman.push({ seksi: [], sisa: kapasitas, luapan: false });
  };
  bukaHal();

  const halAktif = () => strukturHalaman[strukturHalaman.length - 1];
  const GAP_SEKSI_MM = 2.5;

  for (let gIdx = 0; gIdx < groups.length; gIdx += 1) {
    const g = groups[gIdx];
    if (g.jenis === 'band') {
      for (const it of g.items) {
        let p = halAktif();
        const hl = it.hLebar;
        const isKop = (it.idx === 0);
        // Cegah wacana yatim di dasar halaman tanpa soal di bawahnya:
        // Wacana baru TIDAK boleh diselipkan di dasar halaman jika tidak ada ruang
        // cukup untuk wacana + butir pertama di bawahnya (mencegah tumpang tindih layout).
        const adaSoal = (gIdx + 1 < groups.length && groups[gIdx + 1].jenis === 'soal' && groups[gIdx + 1].items.length > 0);
        const tinggiSoalPertama = (adaSoal && groups[gIdx + 1].items[0]) ? groups[gIdx + 1].items[0].h : 35;
        const ruangMin = (adaSoal && !isKop) ? Math.max(50, tinggiSoalPertama + GAP_SEKSI_MM) : 0;

        // Aturan tata letak naskah ujian:
        // Bila halaman sudah memiliki blok kolom soal sebelumnya, wacana baru di tengah halaman
        // hanya boleh diselipkan jika ruang sisa sangat lapang (>= 85mm).
        // Jika ruang sisa < 85mm, wacana baru wajib membuka halaman baru agar teks dan butirnya
        // utuh di halaman yang sama, tanpa terhimpit atau tumpang tindih dengan soal di atasnya.
        const sudahAdaKolom = p.seksi.some((s) => s.jenis === 'kolom' || s.jenis === 'catatan');
        const ruangMinBandTengah = Math.max(85, hl + tinggiSoalPertama + 25);
        if (sudahAdaKolom && p.sisa < ruangMinBandTengah && !isKop) {
          bukaHal();
          p = halAktif();
        } else if (p.seksi.length > 0 && (hl + ruangMin > p.sisa)) {
          bukaHal();
          p = halAktif();
        }
        if (hl > p.sisa && p.seksi.length === 0) {
          p.luapan = true;
        }
        p.seksi.push({ jenis: 'band', blok: [it.idx], h: hl });
        p.sisa = Math.max(0, p.sisa - hl - GAP_SEKSI_MM);
      }
    } else {
      let items = [...g.items];
      while (items.length > 0) {
        let p = halAktif();
        if (p.sisa < 15 && p.seksi.length > 0) {
          bukaHal();
          p = halAktif();
        }

        let bestM = 0;
        let bestSplit = null;
        let bestH = 0;

        for (let m = 1; m <= items.length; m += 1) {
          const sub = items.slice(0, m);
          if (perHal === 1) {
            const H = sub.reduce((acc, x) => acc + x.h, 0);
            if (H <= p.sisa || m === 1) {
              if (H <= p.sisa) {
                bestM = m;
                bestSplit = [sub, []];
                bestH = H;
              } else if (p.seksi.length === 0) {
                bestM = 1;
                bestSplit = [sub, []];
                bestH = H;
                break;
              }
            } else {
              break;
            }
          } else {
            const tot = sub.reduce((acc, x) => acc + x.h, 0);
            let H;
            let split;
            if (m === 1) {
              H = sub[0].h;
              split = [sub, []];
            } else {
              let minDiff = Infinity;
              let optK = 1;
              let optH = tot;
              let pref = 0;
              for (let k = 1; k < m; k += 1) {
                pref += sub[k - 1].h;
                const h1 = pref;
                const h2 = tot - pref;
                const diff = Math.abs(h1 - h2);
                const secH = Math.max(h1, h2);
                if (diff < minDiff) {
                  minDiff = diff;
                  optK = k;
                  optH = secH;
                }
              }
              H = optH;
              split = [sub.slice(0, optK), sub.slice(optK)];
            }
            if (H <= p.sisa || m === 1) {
              if (H <= p.sisa) {
                bestM = m;
                bestSplit = split;
                bestH = H;
              } else if (p.seksi.length === 0) {
                bestM = 1;
                bestSplit = split;
                bestH = H;
                break;
              }
            } else {
              break;
            }
          }
        }

        if (bestM === 0) {
          bukaHal();
          continue;
        }

        const col1 = bestSplit[0].map((x) => x.idx);
        const col2 = bestSplit[1].map((x) => x.idx);
        p.seksi.push({ jenis: isCatatan ? 'catatan' : 'kolom', kolom: [col1, col2], h: bestH });
        p.sisa = Math.max(0, p.sisa - bestH - GAP_SEKSI_MM);
        items = items.slice(bestM);
        if (items.length > 0) {
          bukaHal();
        }
      }
    }
  }

  // Bangun struktur backward-compatible untuk halaman & lebarHalaman
  const halaman = [];
  const lebarHalaman = [];
  const modeHalaman = [];
  const luapan = [];

  strukturHalaman.forEach((p) => {
    const bands = [];
    const col1 = [];
    const col2 = [];
    p.seksi.forEach((sec) => {
      if (sec.jenis === 'band') {
        bands.push(...sec.blok);
      } else {
        if (sec.kolom[0]) col1.push(...sec.kolom[0]);
        if (sec.kolom[1]) col2.push(...sec.kolom[1]);
      }
    });
    lebarHalaman.push(bands);
    const kolomHal = [];
    if (col1.length > 0) kolomHal.push(col1);
    if (col2.length > 0) kolomHal.push(col2);
    halaman.push(kolomHal);
    modeHalaman.push(bands.length > 0 ? 'lebar' : (isCatatan ? 'catatan' : 'kolom'));
    luapan.push(p.luapan);
  });

  return {
    halaman,
    peringatan,
    modeHalaman,
    lebarHalaman,
    luapan,
    strukturHalaman,
  };
}

// ---- render teks: escape + KaTeX (dipindah dari cetakLatihan.js supaya
//      mesin naskah dan mesin kotak berbagi satu renderer, tanpa impor
//      berkeliling) ----
export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function teksKeHtml(teks) {
  if (!teks) return '';
  let str = String(teks)
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\{\{GAMBAR(?:_\d+)?\}\}/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  // 1. Amankan tag HTML yang sah & aman (tabel, bold, italic, list, br, img aman, dsb.)
  // agar tidak rusak saat teks biasa di-escape
  const safeTags = [];
  str = str.replace(/(<\/?(?:table|thead|tbody|tfoot|tr|th|td|b|strong|i|em|u|s|p|br|span|div|ul|ol|li|img)\b[^>]*>)/gi, (m) => {
    let tag = m;
    if (/^<img\b/i.test(tag)) {
      const srcMatch = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      const src = srcMatch ? srcMatch[1].trim() : '';
      if (src && /^(\/|https?:\/\/|data:image\/)/i.test(src)) {
        const altMatch = tag.match(/\balt\s*=\s*["']([^"']*)["']/i);
        const alt = altMatch ? escapeHtml(altMatch[1]) : 'Gambar soal';
        tag = `<img class="gbr" src="${escapeHtml(src)}" alt="${alt}" style="max-width:100%;max-height:55mm;height:auto;display:block;margin:6px auto;" />`;
      } else {
        return '';
      }
    } else if (/^<table\b/i.test(tag)) {
      tag = '<div class="nsk-tabel"><table style="width:100%;border-collapse:collapse;border:1px solid #000;margin:6px 0;font-size:10px;">';
    } else if (/^<\/table>/i.test(tag)) {
      tag = '</table></div>';
    } else if (/^<th\b/i.test(tag)) {
      tag = '<th style="border:1px solid #000;padding:4px 6px;background:#f1f5f9;font-weight:700;text-align:center;">';
    } else if (/^<td\b/i.test(tag)) {
      tag = '<td style="border:1px solid #000;padding:4px 6px;vertical-align:top;">';
    } else if (/^<(b|strong)\b/i.test(tag)) {
      tag = '<strong style="font-weight:700;">';
    } else if (/^<\/(b|strong)>/i.test(tag)) {
      tag = '</strong>';
    } else if (/^<(i|em)\b/i.test(tag)) {
      tag = '<em style="font-style:italic;">';
    } else if (/^<\/(i|em)>/i.test(tag)) {
      tag = '</em>';
    } else if (/^<br\s*\/?>/i.test(tag)) {
      tag = '<br>';
    }
    const idx = safeTags.length;
    safeTags.push(tag);
    return `___SAFE_HTML_TAG_${idx}___`;
  });

  // 2. Pecah segmen matematika untuk KaTeX
  const segmen = pecahSegmenMatematika(str);
  let hasil = segmen
    .map((seg) => {
      if (seg.jenis === 'teks') {
        let txt = escapeHtml(seg.isi);
        // Format markdown bold: **teks**
        txt = txt.replace(/\*\*([^*\n]+?)\*\*/g, '<strong style="font-weight:700;">$1</strong>');
        // Format markdown italic: *teks*
        txt = txt.replace(/(^|[^\*])\*([^\*\s\n](?:[^*\n]*?[^\*\s\n])?)\*(?!\*)/g, '$1<em style="font-style:italic;">$2</em>');
        // Konversi baris baru menjadi <br>
        txt = txt.replace(/\n/g, '<br>');
        return txt;
      }
      try {
        return katex.renderToString(sumberKaTeX(seg), { throwOnError: false, output: 'html' });
      } catch {
        return escapeHtml(seg.isi).replace(/\n/g, '<br>');
      }
    })
    .join('');

  // 3. Kembalikan tag HTML aman dari placeholder
  for (let i = 0; i < safeTags.length; i++) {
    hasil = hasil.split(`___SAFE_HTML_TAG_${i}___`).join(safeTags[i]);
  }

  // 4. Rampingkan jeda baris berlebih (<br><br><br> -> <br><br>)
  hasil = hasil.replace(/(?:<br>\s*){3,}/gi, '<br><br>');

  return hasil;
}

// ---- gaya tampilan (selector selalu di bawah .naskah supaya aman
//      disuntikkan ke halaman admin untuk lapisan ukur) ----
export const GAYA_NASKAH = `
.naskah { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; background: #fff; line-height: 1.38; }
.naskah img { image-rendering: -webkit-optimize-contrast; max-width: 100%; }
.naskah .nsk-hal { position: relative; background: #fff; padding: ${MARGIN_MM}mm ${MARGIN_MM}mm ${FOOTER_MM}mm; box-sizing: border-box; overflow: hidden; break-after: page; page-break-after: always; display: flex; flex-direction: column; }
.naskah .nsk-hal-konten { position: relative; z-index: 1; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 2.2mm; box-sizing: border-box; }
.naskah .nsk-kolomwrap { display: flex; gap: ${GAP_KOLOM_MM}mm; align-items: flex-start; flex: 0 0 auto; width: 100%; box-sizing: border-box; }
.naskah .nsk-kolom { flex: 1 1 0; min-width: 0; overflow: hidden; }

/* 🔥 Tata letak 1 Kolom + Kolom Catatan (Coretan Siswa) */
.naskah .nsk-hal--catatan .nsk-hal-konten { height: 100%; }
.naskah .nsk-catatan-wrap { display: flex; gap: 4.5mm; height: 100%; align-items: stretch; }
.naskah .nsk-catatan-soal { flex: 1 1 auto; min-width: 0; overflow: hidden; }
.naskah .nsk-catatan-kolom {
  flex: 0 0 auto;
  border-left: 1.2pt dashed #94a3b8;
  padding-left: 3.5mm;
  display: flex;
  flex-direction: column;
}
.naskah .nsk-catatan-head {
  font-size: 7.5pt;
  font-weight: 800;
  letter-spacing: 0.5px;
  color: #475569;
  text-transform: uppercase;
  border-bottom: 0.6pt solid #cbd5e1;
  padding-bottom: 1.5mm;
  margin-bottom: 2mm;
  text-align: center;
}
.naskah .nsk-catatan-grid {
  flex: 1 1 auto;
  background-image: radial-gradient(#94a3b8 0.75px, transparent 0.75px);
  background-size: 4.5mm 4.5mm;
  border-radius: 1mm;
  opacity: 0.65;
}
.naskah .nsk-kop {
  border-bottom: 0.7mm solid #0f172a;
  padding-bottom: 2mm;
  margin-bottom: 2.5mm;
  break-inside: avoid;
  position: relative;
}
.naskah .nsk-kop-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 0.3mm solid #cbd5e1;
  padding-bottom: 1.5mm;
  margin-bottom: 1.8mm;
}
.naskah .nsk-kop-brand {
  display: flex;
  align-items: center;
  gap: 2mm;
}
.naskah .nsk-kop-brand img {
  width: 6mm;
  height: 6mm;
  object-fit: contain;
}
.naskah .nsk-kop-instansi {
  font-size: 8.5pt;
  font-weight: 800;
  color: #0f172a;
  letter-spacing: 0.3px;
}
.naskah .nsk-kop-sub {
  font-size: 6.8pt;
  color: #64748b;
}
.naskah .nsk-kop-kode-box {
  display: inline-flex;
  align-items: center;
  gap: 1.2mm;
  font-size: 7.5pt;
  font-weight: 800;
  color: #0369a1;
  background: #f0f9ff;
  border: 0.4mm solid #bae6fd;
  border-radius: 1mm;
  padding: 0.8mm 2mm;
  white-space: nowrap;
}
.naskah .nsk-kop-title-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin: 1mm 0 1.5mm;
  gap: 2mm;
}
.naskah .nsk-kop h1 {
  font-size: 13pt;
  font-weight: 900;
  margin: 0;
  letter-spacing: 0.5px;
  color: #0f172a;
}
.naskah .nsk-kop-badge-tipe {
  font-size: 7pt;
  font-weight: 700;
  color: #047857;
  background: #ecfdf5;
  border: 0.4mm solid #a7f3d0;
  border-radius: 1mm;
  padding: 0.6mm 1.8mm;
  white-space: nowrap;
}
.naskah .nsk-kop-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(40mm, 1fr));
  gap: 1mm 3mm;
  font-size: 8pt;
  color: #334155;
  background: #f8fafc;
  border: 0.3mm solid #e2e8f0;
  border-radius: 1mm;
  padding: 1.5mm 2.5mm;
  margin-bottom: 2mm;
}
.naskah .nsk-kop-grid-item strong {
  color: #0f172a;
}
.naskah .nsk-identitas-grid {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr;
  gap: 3mm;
  font-size: 8pt;
  margin-top: 1.5mm;
}
.naskah .nsk-identitas-cell {
  border-bottom: 0.35mm solid #000;
  padding-bottom: 2mm;
  color: #475569;
}
.naskah .nsk-identitas-cell b {
  color: #000;
}
.naskah .nsk-peringatan { border: 0.7mm solid #000; padding: 1.5mm 3mm; font-size: 11.5px; font-weight: 800; text-align: center; margin-bottom: 3mm; letter-spacing: 0.5px; break-inside: avoid; }
.naskah .nsk-seksi { border: 0.4mm solid #000; padding: 1mm 2.5mm; font-size: 11.5px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; margin: 0 0 2.5mm; break-inside: avoid; }
.naskah .nsk-butir { margin: 0 0 2.2mm; break-inside: avoid; display: flex; gap: 2mm; align-items: flex-start; clear: both; }
.naskah .nsk-butir > .nsk-no { flex: 0 0 5.5mm; font-weight: 800; text-align: left; }
.naskah .nsk-butir > .nsk-isi { flex: 1 1 auto; min-width: 0; }

/* 🔥 Mode Kotak Siap Gunting (Buku Progres Kliping) */
.naskah .nsk-kotak-gunting {
  border: 1.4pt dashed #334155;
  border-radius: 4px;
  padding: 2.5mm 3mm 3mm;
  margin: 0 0 3.2mm 0;
  background: #ffffff;
  position: relative;
  page-break-inside: avoid;
  break-inside: avoid;
  box-sizing: border-box;
  clear: both;
}
.naskah .nsk-kotak-gunting::before {
  content: '✂️ Potong di garis putus-putus';
  position: absolute;
  top: -2.7mm;
  right: 3mm;
  background: #ffffff;
  padding: 0 2mm;
  font-size: 6.8pt;
  font-weight: 700;
  color: #475569;
  letter-spacing: 0.2px;
}
.naskah .nsk-kotak-gunting-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 0.4pt solid #cbd5e1;
  padding-bottom: 1.2mm;
  margin-bottom: 1.8mm;
  gap: 2mm;
}
.naskah .nsk-kotak-kiri {
  display: flex;
  align-items: center;
  gap: 1.5mm;
}
.naskah .nsk-kotak-nomor {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 5mm;
  height: 5mm;
  background: #0f172a;
  color: #ffffff;
  font-size: 7.5pt;
  font-weight: 800;
  border-radius: 50%;
}
.naskah .nsk-kotak-materi-tag {
  font-size: 7pt;
  color: #475569;
  font-weight: 700;
}
.naskah .nsk-kotak-badge {
  font-size: 7pt;
  font-weight: 700;
  color: #0369a1;
  background: #f0f9ff;
  border: 0.5pt solid #bae6fd;
  border-radius: 3px;
  padding: 0.5pt 3.5pt;
  white-space: nowrap;
}
.naskah .nsk-kotak-ruang-kerja {
  margin-top: 2.5mm;
  border-top: 0.5pt dashed #cbd5e1;
  padding-top: 1.5mm;
  min-height: 14mm;
  background-image: radial-gradient(#cbd5e1 0.75px, transparent 0.75px);
  background-size: 4mm 4mm;
  border-radius: 2px;
}
.naskah .nsk-kotak-ruang-kerja-label {
  font-size: 6.5pt;
  font-weight: 700;
  color: #94a3b8;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  margin-bottom: 1mm;
}
.naskah .nsk-gbr-samping { float: left; margin: 0 3mm 1.5mm 0; max-width: 45%; }
.naskah .nsk-gbr-blok { display: block; margin: 2mm auto; max-width: 100%; clear: both; }
.naskah .nsk-opsi { display: grid; gap: 0.4mm 4mm; margin: 1mm 0 0 7.5mm; clear: both; }
.naskah .nsk-opsi > span { break-inside: avoid; }
/* 🔥 2026-10-09: kotak centang KOSONG untuk pg_kompleks di lembar siswa.
   Sebelumnya satu-satunya "kotak" di lembar adalah glif ☑/☐ yang terbawa
   dari teks opsi impor -- dan glif itu sudah tercentang sesuai kunci
   (kebocoran kunci). Sekarang mesin cetak menyediakan kotaknya sendiri
   (kotak kosong berbingkai), terlepas dari bersih/kotor datanya. */
.naskah .nsk-kotak-centang { display: inline-block; width: 3.2mm; height: 3.2mm; border: 0.35mm solid #1f2937; border-radius: 0.5mm; margin: 0 1.4mm 0 0; vertical-align: -0.5mm; }
/* 🔥 TABEL SOAL CETAK: render tabel data matematika/ipa/ips di lembar siswa & guru */
.naskah .nsk-tabel { margin: 1.5mm 0 2mm 0; width: 100%; overflow: hidden; break-inside: avoid; clear: both; }
.naskah .nsk-tabel table { width: 100%; border-collapse: collapse; font-size: 8.5pt; line-height: 1.25; border: 0.35mm solid #000; }
.naskah .nsk-tabel th { background: #f1f5f9; font-weight: bold; border: 0.35mm solid #000; padding: 1mm 1.5mm; text-align: left; }
.naskah .nsk-tabel td { border: 0.35mm solid #000; padding: 1mm 1.5mm; vertical-align: top; }
.naskah .nsk-bs { margin: 1.5mm 0 0 7.5mm; clear: both; }
.naskah .nsk-bs-head, .naskah .nsk-bs-row { display: grid; grid-template-columns: 1fr 14mm 14mm; gap: 2mm; align-items: start; }
.naskah .nsk-bs-head { font-size: 8.5pt; font-weight: bold; border-bottom: 0.4pt solid #000; padding-bottom: 1mm; }
.naskah .nsk-bs-head > span:nth-child(2), .naskah .nsk-bs-head > span:nth-child(3),
.naskah .nsk-bs-row > span:nth-child(2), .naskah .nsk-bs-row > span:nth-child(3) { text-align: center; }
.naskah .nsk-bs-row { padding: 1.1mm 0; border-bottom: 0.3pt dotted #94a3b8; break-inside: avoid; }
.naskah .nsk-bs-kotak { width: 6mm; height: 6mm; border: 0.5pt solid #000; border-radius: 1mm; justify-self: center; }
.naskah .nsk-jodoh { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; margin: 1.5mm 0 0 7.5mm; clear: both; }
.naskah .nsk-jodoh-kol { display: grid; gap: 1.2mm; }
.naskah .nsk-jodoh-kol > span { break-inside: avoid; border-bottom: 0.3pt dotted #94a3b8; padding-bottom: 1mm; }
.naskah .nsk-isian { margin: 2mm 0 0 7.5mm; font-size: 10.5pt; clear: both; }
.naskah .nsk-esai { margin: 2mm 0 0 7.5mm; clear: both; }
.naskah .nsk-esai > div { border-bottom: 0.4pt solid #64748b; height: 7mm; }
.naskah .nsk-kunci-baris { font-size: 10.8px; }
/* 2026-10-10: gaya buku untuk kode sumber & pembahasan (permintaan owner). */
.naskah .nsk-kode { font-weight: 800; font-size: 10.5pt; margin: 0 0 1mm 7.5mm; }
.naskah .nsk-bhs { margin: 0.8mm 0 0 7.5mm; font-size: 10.2px; line-height: 1.55; }
.naskah .nsk-bhs-kode { font-weight: 800; margin-top: 1mm; }
.naskah .nsk-bhs-logika { text-align: center; font-family: 'Courier New', monospace; background: #f8fafc; border: 0.4pt solid #cbd5e1; border-radius: 1mm; padding: 1mm 2mm; margin: 1mm 0; }
.naskah .nsk-bhs-kesimpulan { font-weight: 800; border-top: 0.7pt solid #0f172a; display: inline-block; padding-top: 0.6mm; margin-top: 0.8mm; }
.naskah .nsk-bhs-jawaban { font-weight: 800; text-align: right; }
.naskah .nsk-bhs-mark { background: #fef08a; padding: 0 1px; }
/* 2026-10-08: blok BACAAN/wacana. Sebelumnya mesin cetak TIDAK merender
   field bacaan sama sekali, sehingga soal literasi tercetak tanpa teks
   yang harus dibaca -- siswa disuruh menjawab pertanyaan tentang wacana
   yang tidak ada di lembar. (Komentar ini berada di dalam template
   literal GAYA_NASKAH, jadi sengaja tidak memakai backtick.) */
/* 2026-10-09 (owner: "perkecil font bacaan dan rapikan agar muat kanan kiri"):
   bacaan di dalam kolom memakai huruf lebih kecil + baris lebih rapat supaya
   muat rapi dalam kolom tanpa meluber ke kaki halaman. */
.naskah .nsk-bacaan { border-left: 3pt solid #000; border-top: 0.8pt solid #000;
  border-bottom: 0.8pt solid #000; padding: 4pt 5pt; margin: 0 0 4pt;
  font-size: 9.5pt; line-height: 1.45; text-align: left;
  break-inside: avoid; page-break-inside: avoid; }
/* 🔥 PITA LEBAR PENUH — khusus wacana panjang: "khusus bacaan panjang gausah
   kanan kiri". Wacana membentang selebar isi kertas di atas halaman (baris
   panjang, enak dibaca), soal-soalnya tetap dua kolom di bawah pita. Halaman
   jadi kolom flex vertikal supaya pita dan kolom tidak saling menimpa. */
.naskah .nsk-hal--lebar { display: flex; flex-direction: column; }
.naskah .nsk-hal--lebar .nsk-kolomwrap { flex: 0 0 auto; width: 100%; min-height: 0; height: auto; }
.naskah .nsk-band { flex: 0 0 auto; width: 100%; margin-bottom: 2.5mm; box-sizing: border-box; }
.naskah .nsk-band .nsk-butir, .naskah .nsk-band .nsk-bacaan { break-inside: auto; page-break-inside: auto; }
.naskah .nsk-band .nsk-bacaan { font-size: 10pt; line-height: 1.48; padding: 5pt 7pt; }
.naskah .nsk-band .nsk-butir { font-size: 10.8px; line-height: 1.42; }
.naskah .nsk-band .nsk-opsi { grid-template-columns: repeat(2, minmax(0, 1fr)); }
/* Wacana yang bahkan setelah dilebarkan masih lebih panjang dari satu halaman:
   tinggi otomatis + overflow terlihat, jadi teks MENGALIR ke halaman fisik
   berikutnya dan tidak ada satu huruf pun yang terpotong. Nomor halaman di
   kaki bisa bergeser; guru sudah diperingatkan di layar. */
.naskah .nsk-hal--luapan { height: auto !important; overflow: visible !important; }
.naskah .nsk-bacaan-rentang { font-size: 8pt; font-style: italic; color: #475569;
  margin-bottom: 3pt; }
.naskah .nsk-bacaan img { max-width: 100%; }
.naskah .nsk-footer { position: absolute; left: 0; right: 0; bottom: 2.5mm; text-align: center; font-size: 10px; color: #000; }
.naskah .katex { font-size: 1.02em; }
/* Lapisan MathML disembunyikan tegas: bila CSS KaTeX gagal termuat di jendela
   cetak, MathML ikut tergambar dan menumpuk di dasar halaman (matematika
   menggunung jauh dari kalimatnya). */
.naskah .katex-mathml { display: none !important; }
.naskah .nsk-kodesoal { float: right; margin: 0 0 1.2mm 2.5mm; font-size: 7.2pt; font-weight: 700; color: #0369a1; background: #f0f9ff; border: 0.5pt solid #bae6fd; border-radius: 3px; padding: 0.5pt 3.5pt; letter-spacing: 0.2px; white-space: nowrap; }
`;

function imgNaskahHtml(src, alt, ukuran) {
  const gaya = `width:${ukuran.lebarMm}mm;height:${ukuran.tinggiMm}mm;object-fit:contain;`;
  const cls = ukuran.mode === 'samping' ? 'nsk-gbr-samping' : 'nsk-gbr-blok';
  return `<img class="${cls}" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" style="${gaya}" />`;
}

// Rasio bawaan sebelum gambar selesai dimuat: mayoritas gambar soal
// bentuknya melebar sedikit (diagram/foto), jadi 1.3 supaya susunan
// awal tidak lompat jauh saat rasio asli tiba.
export const RASIO_BAWAAN_GAMBAR = 1.3;

/**
 * Mencari rasio aspek gambar (lebar/tinggi) dari peta rasioGambar secara tangguh.
 * Mengenal URL absolut, URL relatif, pathname, dan encoding URI.
 */
export function ambilRasioGambar(url, rasioGambar = {}) {
  if (!url || typeof url !== 'string' || !rasioGambar || typeof rasioGambar !== 'object') {
    return RASIO_BAWAAN_GAMBAR;
  }
  // 1. Direct hit
  if (rasioGambar[url] !== undefined && Number.isFinite(rasioGambar[url]) && rasioGambar[url] > 0) {
    return rasioGambar[url];
  }
  // 2. Decode URI
  try {
    const decoded = decodeURI(url);
    if (rasioGambar[decoded] !== undefined && Number.isFinite(rasioGambar[decoded]) && rasioGambar[decoded] > 0) {
      return rasioGambar[decoded];
    }
  } catch {}
  // 3. Pathname normalized (hilangkan origin, query string, dan hash)
  let pathname = '';
  try {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      pathname = new URL(url).pathname;
    } else {
      pathname = url.split('?')[0].split('#')[0];
    }
  } catch {}
  if (pathname && rasioGambar[pathname] !== undefined && Number.isFinite(rasioGambar[pathname]) && rasioGambar[pathname] > 0) {
    return rasioGambar[pathname];
  }
  // 4. Scan pencocokan sufiks / pathname
  for (const [key, val] of Object.entries(rasioGambar)) {
    if (!key || !Number.isFinite(val) || val <= 0) continue;
    if (key === url || key === pathname) return val;
    if (pathname && pathname.length > 2) {
      if (key.endsWith(pathname) || pathname.endsWith(key)) return val;
    }
  }
  return RASIO_BAWAAN_GAMBAR;
}

/**
 * HTML satu butir naskah siswa. `rasioGambar` adalah peta url -> rasio
// (lebar/tinggi piksel asli) yang diisi halaman saat gambar dimuat;
// tanpa peta ini ukuran gambar jatuh ke rasio bawaan.
 */
/**
 * Blok bacaan/wacana untuk naskah cetak.
 * Kosong bila butir memang tidak punya bacaan.
 */
export function tabelNaskahHtml(tabel) {
  if (!tabel) return '';
  const header = Array.isArray(tabel?.header || tabel?.headers || tabel?.kolom) ? (tabel.header || tabel.headers || tabel.kolom) : [];
  const rows = Array.isArray(tabel?.baris || tabel?.rows || tabel?.data) ? (tabel.baris || tabel.rows || tabel.data) : [];
  if (!header.length && !rows.length) return '';

  const ths = header.length > 0
    ? `<thead><tr>${header.map((h) => `<th>${teksKeHtml(String(h ?? ''))}</th>`).join('')}</tr></thead>`
    : '';

  const trs = rows.map((r) => {
    const cells = Array.isArray(r) ? r : Object.values(r || {});
    return `<tr>${cells.map((c) => `<td>${teksKeHtml(String(c ?? ''))}</td>`).join('')}</tr>`;
  }).join('');

  return `<div class="nsk-tabel"><table>${ths}<tbody>${trs}</tbody></table></div>`;
}

export function bacaanNaskahHtml(soal, nomor, lebarKolom, rasioGambar = {}) {
  const bacaan = bacaanDari(soal);
  if (!bacaan) return '';
  const judulHtml = bacaan.judul
    ? `<div class="nsk-bacaan-judul" style="font-weight: 800; font-size: 13px; margin-bottom: 6px; color: #0f172a;">${teksKeHtml(bacaan.judul)}</div>`
    : '';
  const segmen = pisahTeksDanGambar(bacaan.teks, bacaan.gambar, { posisiSisa: 'awal' });
  const isi = segmen
    .map((sg) => {
      if (sg.jenis === 'teks') return `<div>${teksKeHtml(sg.isi)}</div>`;
      const r = ambilRasioGambar(sg.url, rasioGambar);
      const ukuran = ukuranGambarNaskah(r, 1, lebarKolom) || { mode: 'blok', lebarMm: 45, tinggiMm: 35 };
      return imgNaskahHtml(sg.url, `Gambar bacaan nomor ${nomor}`, ukuran);
    })
    .join('');
  // 🔥 2026-10-09: label "Bacalah teks berikut" DIHAPUS dari lembar cetak atas
  // permintaan owner ("hilangkan identitas soal di atas... membuat space",
  // kertas kedepannya dipotong). Blok bergaris kiri tetap menandai wacana;
  // rentang nomor disisipkan ringkas di akhir bila ada, karena ia informasi
  // yang dibutuhkan siswa, bukan hiasan.
  const rentang = bacaan.rentang
    ? `<div class="nsk-bacaan-rentang">untuk soal ${bacaan.rentang.dari}–${bacaan.rentang.sampai}</div>`
    : '';
  const tabelBacaan = tabelNaskahHtml(bacaan?.tabel || bacaan?.tabelSoal || bacaan?.tabel_soal);
  return `<div class="nsk-bacaan">${judulHtml}${rentang}${isi}${tabelBacaan}</div>`;
}

export function barisBenarSalah(soal) {
  // Satu sumber dengan skoring: pilihBarisBenarSalah mengenal semua dialek
  // penyimpan baris; kunciBarisBenarSalah membakukan dialek kunci
  // ('B'/'benar'/'true' -> 'benar', dst) supaya lembar kunci guru, layar
  // tinjauan siswa, dan perhitungan skor menyebut kata yang sama.
  return pilihBarisBenarSalah(soal).map((r) => (typeof r === 'string'
    ? { teks: r, kunci: '' }
    : { teks: String(r?.pernyataan ?? r?.teks ?? ''), kunci: kunciBarisBenarSalah(r) }));
}

function gambarDalamTeks(teks, gambarUrls, nomor, rasioGambar, lebarKolom) {
  return pisahTeksDanGambar(teks, gambarUrls)
    .map((sg) => {
      if (sg.jenis === 'teks') return teksKeHtml(sg.isi);
      const r = ambilRasioGambar(sg.url, rasioGambar);
      const u = ukuranGambarNaskah(r, 1, lebarKolom * 0.9) || { mode: 'blok', lebarMm: 40, tinggiMm: 30 };
      return imgNaskahHtml(sg.url, `Gambar nomor ${nomor}`, u);
    })
    .join('');
}

/**
 * Isi jawaban per tipe untuk LEMBAR SISWA (tanpa kunci).
 * @returns {string} HTML tambahan setelah badan soal
 */
export function isiJawabanNaskah(soalMentah, nomor, lebarKolom, rasioGambar = {}) {
  const soal = rapikanFormatTipeSoal(soalMentah);
  const tipe = deteksiTipeSoalKanonik(soal);
  const rg = rasioGambar;

  if (tipe === 'benar_salah' || tipe === 'pg_kategori') {
    const baris = barisBenarSalah(soal);
    if (!baris.length) return '';
    const rows = baris.map((b, i) => `<div class="nsk-bs-row"><span class="nsk-bs-teks">${i + 1}. ${gambarDalamTeks(b.teks, [], nomor, rg, lebarKolom)}</span><span class="nsk-bs-kotak"></span><span class="nsk-bs-kotak"></span></div>`).join('');
    return `<div class="nsk-bs"><div class="nsk-bs-head"><span>Pernyataan</span><span>Benar</span><span>Salah</span></div>${rows}</div>`;
  }

  if (tipe === 'pg_kompleks') {
    const items = ekstrakItemPgKompleks(soal);
    if (!items.length) return '';
    // Kotak centang kosong (tanpa huruf A/B/C/D) + teks pernyataan bersih
    const rows = items.map((it) => `<span><i class="nsk-kotak-centang" aria-hidden="true"></i>${gambarDalamTeks(bersihkanTeksOpsi(it.teks), [], nomor, rg, lebarKolom)}</span>`).join('');
    return `<div class="nsk-opsi" style="grid-template-columns:1fr;">${rows}</div>`;
  }

  if (tipe === 'menjodohkan') {
    const pasangan = Array.isArray(soal?.pasangan) ? soal.pasangan : [];
    if (!pasangan.length) return '';
    const kiri = pasangan.map((q, i) => `<span>${i + 1}. ${gambarDalamTeks(String(q?.kiri || ''), [], nomor, rg, lebarKolom)}</span>`).join('');
    const kanan = pasangan.map((q, i) => `<span>${String.fromCharCode(65 + i)}. ${gambarDalamTeks(String(q?.kanan || ''), [], nomor, rg, lebarKolom)}</span>`).join('');
    return `<div class="nsk-jodoh"><div class="nsk-jodoh-kol">${kiri}</div><div class="nsk-jodoh-kol">${kanan}</div></div>`;
  }

  if (tipe === 'isian_singkat' || tipe === 'numerik') {
    return '<div class="nsk-isian">Jawaban: ............................................</div>';
  }

  if (tipe === 'esai' || tipe === 'uraian') {
    return '<div class="nsk-esai"><div></div><div></div><div></div><div></div></div>';
  }

  return '';
}

/** Kunci per baris untuk LEMBAR KUNCI (benar/salah & menjodohkan). */
export function kunciPerBaris(soal) {
  const tipe = String(soal?.tipe || soal?.tipeSoal || 'pg_sederhana');
  if (tipe === 'benar_salah' || tipe === 'pg_kategori') {
    const baris = barisBenarSalah(soal).filter((b) => b.kunci);
    if (!baris.length) return '';
    return baris.map((b, i) => `${i + 1}. ${String(b.kunci).toUpperCase()}`).join(', ');
  }
  if (tipe === 'menjodohkan') {
    const pasangan = Array.isArray(soal?.pasangan) ? soal.pasangan : [];
    if (!pasangan.length) return '';
    return pasangan.map((q, i) => `${i + 1}-${String.fromCharCode(65 + i)}`).join(', ');
  }
  return '';
}

export function butirNaskahHtml(soal, nomor, lebarKolom, rasioGambar = {}, opsiButir = {}) {
  // Bacaan DIDAHULUKAN bila butir ini MEMBAWA bacaannya sendiri. Bila wacana
  // sudah dicetak sebagai blok stimulus terpisah (lihat kelompokkanStimulus),
  // butir menerima opsiButir.tanpaBacaan supaya teks tidak TERULANG per nomor.
  const bacaanHtml = opsiButir.tanpaBacaan ? '' : bacaanNaskahHtml(soal, nomor, lebarKolom, rasioGambar);
  const teksBersih = teksSoalDari(soal)
    .replace(/^(?:Soal\s*\d+\s*[·•\-]\s*Unit\s*[\d.]+\s*(?:\([^)]+\))?|Unit\s*[\d.]+\s*(?:\([^)]+\))?)\s*/i, '')
    .replace(/^\s*\[[^\]]*(?:big book|contoh|latihan|soal|bab\s*\d+|hal\.\s*\d+|no\.\s*\d+|halaman)[^\]]*\]\s*/i, '')
    .replace(/\s*\[[^\]]*(?:big book|contoh|latihan|soal|bab\s*\d+|hal\.\s*\d+|no\.\s*\d+|halaman)[^\]]*\]\s*$/i, '');
  const kodeSrc = pisahKodeSumber(teksBersih);
  const kodeHtml = kodeSrc.kode ? `<div class="nsk-kode">${escapeHtml(kodeSrc.kode)}</div>` : '';
  // 🔥 2026-10-29: gambar yang sudah diangkat ke blok stimulus grup TIDAK boleh
  // tercetak lagi di sini. opts.lewati membuat placeholder-nya tetap terpakai
  // (indeks gambar lain tidak bergeser) tanpa merender gambar yang sama.
  const gambarAngkat = Array.isArray(opsiButir.gambarAngkat) && opsiButir.gambarAngkat.length
    ? opsiButir.gambarAngkat
    : null;
  const listGambar = gambarButirDari(soal);
  const segmen = pisahTeksDanGambar(kodeSrc.teks, listGambar, gambarAngkat ? { lewati: gambarAngkat } : undefined);
  const badan = segmen
    .map((sg) => {
      if (sg.jenis === 'teks') return `<div>${teksKeHtml(sg.isi)}</div>`;
      const r = ambilRasioGambar(sg.url, rasioGambar);
      const ukuran = ukuranGambarNaskah(r, 1, lebarKolom) || { mode: 'blok', lebarMm: 40, tinggiMm: 30 };
      return imgNaskahHtml(sg.url, `Gambar soal nomor ${nomor}`, ukuran);
    })
    .join('');
  const tipeButir = deteksiTipeSoalKanonik(soal);
  // Untuk benar_salah, pg_kategori, dan pg_kompleks: seluruh pilihan dirender sebagai
  // tabel centang / kotak centang kosong di isiJawabanNaskah() — bukan format (A)(B)(C)(D).
  const opsi = (tipeButir === 'benar_salah' || tipeButir === 'pg_kategori' || tipeButir === 'pg_kompleks')
    ? []
    : ((Array.isArray(soal?.opsiJawaban) && soal.opsiJawaban.length > 0)
        ? soal.opsiJawaban
        : (Array.isArray(soal?.opsi) ? soal.opsi : []));
  const teksOpsi = opsi.map((o) => bersihkanTeksOpsi(typeof o === 'string' ? o : o?.teks || o?.text || ''));
  const nKolomOpsi = kolomPilihanNaskah(teksOpsi, lebarKolom);
  const kotakCentang = '';
  const opsiHtml = teksOpsi
    .map((t, i) => {
      const huruf = String.fromCharCode(65 + i);
      let listGambarOpsi = [];
      const itemOpsi = opsi[i];
      if (itemOpsi && typeof itemOpsi === 'object') {
        const rawGbr = itemOpsi.gambar || itemOpsi.gambarUrl || itemOpsi.image;
        if (typeof rawGbr === 'string' && rawGbr.trim()) {
          listGambarOpsi = [rawGbr.trim()];
        } else if (Array.isArray(rawGbr)) {
          listGambarOpsi = rawGbr
            .map((g) => (typeof g === 'string' ? g : (g?.uploadedUrl || g?.url || '')))
            .filter(Boolean);
        }
      }
      const gbr = listGambarOpsi
        .map((src) => {
          const r = ambilRasioGambar(src, rasioGambar);
          const ukuran = ukuranGambarNaskah(r, 1, lebarKolom * 0.5) || { mode: 'blok', lebarMm: 45, tinggiMm: 22 };
          return imgNaskahHtml(src, `Gambar pilihan ${huruf}`, ukuran);
        })
        .join('');
      return `<span>${kotakCentang}(${huruf}) ${teksKeHtml(t)}${gbr}</span>`;
    })
    .join('');
  // 🔥 bagian jawaban per tipe (diport dari main #183): benar/salah mendapat
  // tabelnya, pg_kompleks pernyataannya, menjodohkan pasangannya, isian &
  // esai tempat menjawabnya -- siswa tidak lagi disuruh menjawab di ruang
  // yang tidak tercetak.
  const tabelHtml = tabelNaskahHtml(soal?.tabelSoal || soal?.tabel_soal);
  const isiJawaban = isiJawabanNaskah(soal, nomor, lebarKolom, rasioGambar);
  const isKotak = opsiButir.gayaLembar === 'kotak';

  if (isKotak) {
    const topikTag = soal?.materi || soal?.topik || '';
    return `<div class="nsk-kotak-gunting">
      <div class="nsk-kotak-gunting-head">
        <div class="nsk-kotak-kiri">
          <span class="nsk-kotak-nomor">${nomor}</span>
          ${topikTag ? `<span class="nsk-kotak-materi-tag">${escapeHtml(topikTag)}</span>` : ''}
        </div>
        ${opsiButir.kode ? `<span class="nsk-kotak-badge">[${escapeHtml(opsiButir.kode)}]</span>` : ''}
      </div>
      <div class="nsk-isi">${bacaanHtml}${kodeHtml}${badan}${tabelHtml}${opsiHtml ? `<div class="nsk-opsi" style="grid-template-columns:repeat(${nKolomOpsi},1fr);">${opsiHtml}</div>` : ''}${isiJawaban}</div>
      <div class="nsk-kotak-ruang-kerja">
        <div class="nsk-kotak-ruang-kerja-label">✏️ Ruang Pengerjaan / Coretan Siswa (Buku Progres)</div>
      </div>
    </div>`;
  }

  return `<div class="nsk-butir"><div class="nsk-no">${nomor}.</div><div class="nsk-isi">${opsiButir.kode ? `<span class="nsk-kodesoal">[${escapeHtml(opsiButir.kode)}]</span>` : ''}${bacaanHtml}${kodeHtml}${badan}${tabelHtml}${opsiHtml ? `<div class="nsk-opsi" style="grid-template-columns:repeat(${nKolomOpsi},1fr);">${opsiHtml}</div>` : ''}${isiJawaban}</div></div>`;
}

export function kopNaskahHtml(paket, judulDok, denganIdentitas, gayaLembar = 'naskah') {
  const isKotak = gayaLembar === 'kotak' || paket?.gayaLembar === 'kotak';
  const kodeTampil = kodePaketTampil(paket);
  const jenjang = paket?.targetKelas || 'SMP / MTs';
  const mapel = paket?.mapel || paket?.targetKategori || 'Matematika';
  const bab = paket?.bab || paket?.babJudul || 'Bab 1 · Bilangan';
  const subMateri = paket?.subMateri || paket?.subTopik || '';
  const jumlahSoal = paket?.jumlahSoal ? `${paket.jumlahSoal} Butir` : '';

  const tipeBadge = isKotak
    ? '<span class="nsk-kop-badge-tipe">✂️ LEMBAR KOTAK SIAP GUNTING (BUKU PROGRES)</span>'
    : '<span class="nsk-kop-badge-tipe">📄 FORMAT STANDAR UJIAN RESMI</span>';

  return `<div class="nsk-kop">
    <div class="nsk-kop-top">
      <div class="nsk-kop-brand">
        <img src="${WATERMARK.logo}" alt="Gemilang Edu" />
        <div>
          <div class="nsk-kop-instansi">BIMBEL GEMILANG EDU · PENDAMPINGAN BELAJAR</div>
          <div class="nsk-kop-sub">Sistem Bank Soal &amp; Kurasi Terpadu Asisten Astro Gemilang</div>
        </div>
      </div>
      <div class="nsk-kop-kode-box">
        <span>KODE:</span><strong>${escapeHtml(kodeTampil)}</strong>
      </div>
    </div>
    <div class="nsk-kop-title-row">
      <h1>${escapeHtml(judulDok)}</h1>
      ${tipeBadge}
    </div>
    <div class="nsk-kop-grid">
      <div class="nsk-kop-grid-item"><strong>Jenjang:</strong> ${escapeHtml(jenjang)}</div>
      <div class="nsk-kop-grid-item"><strong>Mapel:</strong> ${escapeHtml(mapel)}</div>
      <div class="nsk-kop-grid-item"><strong>Bab / Materi:</strong> ${escapeHtml(bab)}</div>
      ${subMateri ? `<div class="nsk-kop-grid-item"><strong>Sub-Topik:</strong> ${escapeHtml(subMateri)}</div>` : ''}
      ${jumlahSoal ? `<div class="nsk-kop-grid-item"><strong>Jumlah:</strong> ${escapeHtml(jumlahSoal)}</div>` : ''}
    </div>
    ${denganIdentitas ? `
    <div class="nsk-identitas-grid">
      <div class="nsk-identitas-cell"><b>Nama:</b> </div>
      <div class="nsk-identitas-cell"><b>Kelas / Sesi:</b> </div>
      <div class="nsk-identitas-cell"><b>Tanggal:</b> </div>
      <div class="nsk-identitas-cell"><b>Nilai / Paraf:</b> </div>
    </div>
    ` : ''}
  </div>`;
}

// Pembahasan jadi blok-blok bergaya buku: kode sumber, premis/logika
// berblok tengah, kesimpulan bergaris atas, jawaban tebal rata kanan, dan
// highlight ==teks== / <mark> jadi sorotan seperti stabilo tentor.
function htmlBlokPembahasan(teks, kunciHuruf = '', gambar = null) {
  const sorot = (t) => escapeHtml(t).replace(/==([^=]+)==|&lt;mark&gt;(.*?)&lt;\/mark&gt;/gi,
    (m, a, b) => `<span class="nsk-bhs-mark">${a ?? b}</span>`);
  // 🔥 19 Okt 2026 (kunci guru berantakan): blok pembahasan dulu hanya
  // di-escape sehingga $$...$$ / $...$ tercetak MENTAH di pegangan guru.
  // Kini segmen math dirender KaTeX (displaystyle untuk $$), segmen polos
  // tetap memakai sorot stabilo.
  // 🔥 2026-10-23: pemecah SATU SUMBER (utils/segmenMatematika) -- kunci guru
  // kini mengenal \(..\)/\[..\] dan kebijakan ukuran yang sama dengan
  // layar siswa, supaya bentuk di kertas = bentuk di layar.
  const sorotMatika = (t) => pecahSegmenMatematika(t).map((seg) => {
    if (seg.jenis === 'teks') return sorot(seg.isi).replace(/\n/g, '<br>');
    try { return katex.renderToString(sumberKaTeX(seg), { throwOnError: false, output: 'html' }); } catch { return sorot(seg.isi).replace(/\n/g, '<br>'); }
  }).join('');
  // Ekor pembahasan yang putus di OCR ("Jawaba", "= Jawaban f") dilengkapi
  // dari kunci soal itu sendiri -- aturan yang sama dengan layar siswa &
  // preview impor, supaya naskah kunci guru identik bentuknya dengan buku.
  const lengkap = lengkapEkorJawaban(teks, kunciHuruf);
  const urls = Array.isArray(gambar?.urls) ? gambar.urls : [];
  const meta = Array.isArray(gambar?.meta) ? gambar.meta : [];
  const imgHtml = (i) => `<img class="nsk-gbr-blok" src="${escapeHtml(urls[i])}" alt="Gambar pembahasan ${i + 1}" style="max-width:70mm;max-height:55mm;object-fit:contain;" />`;
  let html = strukturPembahasan(lengkap.teks).map((b) => {
    if (b.jenis === 'kode') return `<div class="nsk-bhs-kode">${escapeHtml(b.teks)}</div>`;
    if (b.jenis === 'logika') return `<div class="nsk-bhs-logika">${b.baris.map(sorotMatika).join('<br/>')}</div>`;
    if (b.jenis === 'kesimpulan') return `<div class="nsk-bhs-kesimpulan">${sorotMatika(b.teks)}</div>`;
    if (b.jenis === 'jawaban') return `<div class="nsk-bhs-jawaban">Jawaban: ${escapeHtml(b.huruf)}</div>`;
    return `<div class="nsk-bhs-teks">${sorotMatika(b.teks)}</div>`;
  }).join('');
  // 🔥 2026-10-11 (integrasi renderer bergaya buku PR #188 dengan perbaikan
  // gambar pembahasan): blok buku ini dulunya memproses pembahasan sebagai
  // teks polos, jadi token {{GAMBAR_n}} ikut ter-escape dan tercetak mentah
  // atau lenyap -- diagram pembahasan tidak pernah sampai ke naskah kunci
  // guru. Token kini DISULAM jadi <img> persis di posisi kalimatnya, dan
  // HANYA untuk gambar yang region-nya memang 'pembahasan' (grafik milik
  // badan soal/opsi tidak boleh nyasar ke sini).
  const terpakai = new Set();
  html = html.replace(/\{\{GAMBAR_(\d+)\}\}/g, (token, n) => {
    const i = Number(n) - 1;
    if (!(i >= 0 && i < urls.length) || !urls[i]) return '';
    if (String(meta[i]?.region || 'badan') !== 'pembahasan') return '';
    terpakai.add(i);
    return imgHtml(i);
  });
  // gambar region pembahasan TANPA token (berkas lama) tetap ditampilkan
  // di akhir blok, sesuai kontrak penempatanGambar.
  for (let i = 0; i < urls.length; i += 1) {
    if (terpakai.has(i) || !urls[i]) continue;
    if (String(meta[i]?.region || 'badan') !== 'pembahasan') continue;
    html += imgHtml(i);
  }
  return html;
}

export function kunciButirNaskahHtml(soal, nomor, opsiButir = {}) {
  // 🔥 2026-11-03: pg_kompleks dibakukan ke huruf lewat sumber kanonik yang
  // sama dengan renderer & skoring (dialek kunci angka "1, 3" ikut) supaya
  // lembar kunci guru tak pernah menyebut kunci yang tak bisa dicentang.
  const tipe = String(soal?.tipe || soal?.tipeSoal || '');
  const kunci = tipe === 'pg_kompleks'
    ? escapeHtml(kunciHurufPgKompleks(soal).join(', ') || '-')
    : Array.isArray(soal?.kunciJawaban)
      ? soal.kunciJawaban.map((k) => (/^\d+$/.test(String(k).trim()) ? String.fromCharCode(65 + Number(k)) : String(k))).join(', ')
      : escapeHtml(String(soal?.kunci ?? soal?.kunciJawaban ?? '-'));
  const pembahasan = soal?.pembahasan
    ? htmlBlokPembahasan(
      soal.pembahasan,
      Array.isArray(soal?.kunciJawaban) ? '' : String(soal?.kunci ?? soal?.kunciJawaban ?? ''),
      { urls: soal?.gambarUrls, meta: soal?.gambarMeta },
    )
    : '';
  const perBaris = kunciPerBaris(soal);
  const kunciTampil = perBaris ? `${kunci}${kunci ? ' · ' : ''}${perBaris}` : kunci;
  const isKotak = opsiButir.gayaLembar === 'kotak';

  if (isKotak) {
    return `<div class="nsk-kotak-gunting">
      <div class="nsk-kotak-gunting-head">
        <div class="nsk-kotak-kiri">
          <span class="nsk-kotak-nomor">${nomor}</span>
          <span class="nsk-kotak-materi-tag">KUNCI &amp; PEMBAHASAN</span>
        </div>
        ${opsiButir.kode ? `<span class="nsk-kotak-badge">[${escapeHtml(opsiButir.kode)}]</span>` : ''}
      </div>
      <div class="nsk-isi nsk-kunci-baris"><b>Kunci:</b> ${kunciTampil || '-'}${pembahasan ? `<div class="nsk-bhs">${pembahasan}</div>` : ''}</div>
    </div>`;
  }

  return `<div class="nsk-butir"><div class="nsk-no">${nomor}.</div><div class="nsk-isi nsk-kunci-baris">${opsiButir.kode ? `<span class="nsk-kodesoal">[${escapeHtml(opsiButir.kode)}]</span>` : ''}<b>Kunci:</b> ${kunciTampil || '-'}${pembahasan ? `<div class="nsk-bhs">${pembahasan}</div>` : ''}</div></div>`;
}

/**
 * Daftar blok HTML sesuai urutan susun: blok 0 = kepala dokumen,
 * sisanya butir. Halaman guru mengukur tinggi tiap blok dari daftar
 * ini, lalu menyerahkannya kembali ke susunNaskahDariBlok.
 */
/**
 * Kelompokkan butir yang berbagi wacana yang sama menjadi SATU unit stimulus
 * diikuti butir-butirnya — persis seperti naskah ujian sesungguhnya:
 * teks dicetak SEKALI, lalu "untuk soal nomor 3-5", lalu soal 3, 4, 5 tanpa
 * mengulang teks.
 *
 * Kesamaan stimulus dilihat dari `stimulusGrup`/`bacaan.grup` bila ada,
 * selain itu dari sidik jari teks+gambar (karena tidak semua jalur impor
 * mengisi grup). Hanya butir BERURUTAN yang digabung; wacana yang muncul lagi
 * jauh di belakang memang layak dicetak ulang (siswa tidak disuruh membuka
 * halaman sebelumnya).
 *
 * 🔥 2026-10-29 (audit owner: PDF TO B.Inggris memuat 6 gambar unik yang
 * tercetak 23 kali — satu foto per butir): unit grup kini membawa
 * `gambarAngkat`, daftar URL gambar yang DIPINDAH dari butir ke blok stimulus
 * (gambar yang dipakai ≥2 butir run teks, atau seluruh gambar run pada grup
 * gambar-murni kunci `gbr:`). Run satu butir tidak mengangkat apa-apa.
 */
/**
 * Ukuran gambar STIMULUS yang diangkat ke blok grup (satu gambar untuk soal
 * N–M). Beda dengan ukuranGambarNaskah: di blok stimulus tidak ada badan teks
 * yang didampingi, jadi gambar selalu blok di tengah, lebar maksimal 70% kolom
 * dan tinggi maksimal 60mm supaya satu foto tidak memakan sepertiga kolom.
 * Render DAN penaksir tinggi WAJIB memakai fungsi ini — dua rumus ukuran yang
 * berbeda berarti taksiran tinggi kertas bohong.
 */
export function ukuranGambarStimulus(rasio, lebarKolom) {
  const r = Number.isFinite(rasio) && rasio > 0 ? rasio : RASIO_BAWAAN_GAMBAR;
  const bulat = (x) => Math.round(x * 10) / 10;
  let lebar = Math.min(0.7 * lebarKolom, 110);
  let tinggi = lebar / r;
  if (tinggi > 60) { tinggi = 60; lebar = Math.min(60 * r, 0.85 * lebarKolom); tinggi = lebar / r; }
  if (lebar < 30) { lebar = 30; tinggi = Math.min(70, 30 / r); }
  return { mode: 'blok', lebarMm: bulat(lebar), tinggiMm: bulat(tinggi) };
}

/**
 * URL gambar yang dipakai BERSAMA oleh ≥2 butir dalam satu daftar (urutan
 * kemunculan pertama). Ini tanda gambar itu stimulus GRUP (foto gunung untuk
 * soal 1–5, foto perpustakaan untuk 6–10 pada audit TO B.Inggris owner
 * 2026-10-29: 6 gambar unik tercetak 23 kali), bukan ilustrasi per butir —
 * mesin cetak mengangkatnya ke blok stimulus supaya tercetak SEKALI.
 * @param {Array} daftarSoal
 * @returns {string[]} url yang berbagi ≥2 butir
 */
export function gambarStimulusBersama(daftarSoal) {
  const daftar = Array.isArray(daftarSoal) ? daftarSoal : [];
  const hitung = new Map();
  for (const s of daftar) {
    for (const url of new Set(gambarButirDari(s))) hitung.set(url, (hitung.get(url) || 0) + 1);
  }
  const bersama = [];
  for (const s of daftar) {
    for (const url of gambarButirDari(s)) {
      if ((hitung.get(url) || 0) >= 2 && !bersama.includes(url)) bersama.push(url);
    }
  }
  return bersama;
}

export function kelompokkanStimulus(daftar, nomorAwal = 1) {
  const kunci = (s) => kunciStimulus(s);
  const units = [];
  const daftarSoal = Array.isArray(daftar) ? daftar : [];
  // Nomor mulai dari `nomorAwal` supaya mesin seksi (blokNaskahDariSeksi)
  // bisa menjaga nomor URUT LANJUT lintas subtes sambil tetap mengelompokkan
  // wacana per seksi.
  const geser = Number.isFinite(nomorAwal) && nomorAwal > 1 ? Math.floor(nomorAwal) - 1 : 0;
  let i = 0;
  while (i < daftarSoal.length) {
    const k = kunci(daftarSoal[i]);
    if (!k) {
      units.push({ jenis: 'butir', soal: daftarSoal[i], nomor: i + 1 + geser, tanpaBacaan: false, gambarAngkat: [] });
      i += 1;
      continue;
    }
    let j = i;
    while (j < daftarSoal.length && kunci(daftarSoal[j]) === k) j += 1;
    const runPanjang = j - i;
    if (runPanjang === 1) {
      const bcn = bacaanDari(daftarSoal[i]);
      const teksBcn = String(bcn?.teks || '');
      // Wacana mandiri untuk SATU soal: bila tidak tergolong raksasa (>1000 huruf),
      // biarkan menyatu di butir soal (tanpaBacaan: false) mengalir rapi di kolom
      // tanpa memecah layout halaman menjadi pita kosong.
      if (teksBcn.length <= 1000) {
        units.push({ jenis: 'butir', soal: daftarSoal[i], nomor: i + 1 + geser, tanpaBacaan: false, gambarAngkat: [] });
        i += 1;
        continue;
      }
    }
    const gambarAngkat = runPanjang >= 2
      ? (k.startsWith('gbr:')
        ? gambarButirDari(daftarSoal[i])
        : gambarStimulusBersama(daftarSoal.slice(i, j)))
      : [];
    units.push({
      jenis: 'bacaan',
      bacaan: bacaanDari(daftarSoal[i]),
      gambarAngkat,
      dari: i + 1 + geser,
      sampai: j + geser,
    });
    for (let q = i; q < j; q += 1) {
      units.push({ jenis: 'butir', soal: daftarSoal[q], nomor: q + 1 + geser, tanpaBacaan: true, gambarAngkat });
    }
    i = j;
  }
  return units;
}

/** Tinggi taksiran sebuah blok bacaan (mm) pada lebar kolom tertentu. */
export function estimasiTinggiBacaan(bacaan, lebarKolom, rasioGambar = {}, gambarTambahan = []) {
  const hurufSebaris = Math.max(20, (lebarKolom - 8) / MM_PER_HURUF);
  const teks = String(bacaan?.teks || '');
  const baris = Math.ceil(Math.max(1, teks.length) / hurufSebaris) * 4.4;
  const gambar = (Array.isArray(bacaan?.gambar) ? bacaan.gambar : []).reduce((acc, g) => {
    const src = typeof g === 'string' ? g : (g?.url || g?.uploadedUrl || '');
    if (!src) return acc;
    const r = ambilRasioGambar(src, rasioGambar);
    const u = ukuranGambarNaskah(r, 1, lebarKolom);
    return acc + (u ? u.tinggiMm + 2 : 30);
  }, 0);
  // 🔥 2026-10-29: gambar yang diangkat dari butir-grup ikut menambah tinggi
  // blok stimulus; ukurannya dari ukuranGambarStimulus, RUMUS YANG SAMA dengan
  // yang dirender blokBacaanNaskah supaya taksiran != kenyataan tidak terjadi.
  const tambahan = (Array.isArray(gambarTambahan) ? gambarTambahan : []).reduce((acc, src) => {
    if (!src) return acc;
    const r = ambilRasioGambar(src, rasioGambar);
    return acc + ukuranGambarStimulus(r, lebarKolom).tinggiMm + 2;
  }, 0);
  return Math.round(baris + gambar + tambahan + 10); // +judul blok & padding
}

/**
 * Blok bacaan untuk naskah.
 *   - bacaan pendek  -> blok kolom biasa, huruf diperkecil (9.5pt) supaya
 *     rapi "muat kanan kiri";
 *   - bacaan PANJANG (lebih tinggi dari ambangBacaanPanjangMm) -> SATU blok
 *     lebar penuh dengan penanda `penuh: true`; penyusun kolom memberinya
 *     halaman sendiri sehingga tidak ada kanan-kiri (owner: "khusus bacaan
 *     panjang gausah kanan kiri"). Tinggi yang dikembalikan adalah tinggi
 *     pada lebar penuh, bukan pada lebar kolom.
 * Pemecahan per paragraf kini hanya cadangan terakhir: bila wacana masih
 * lebih tinggi dari satu halaman penuh. Titik potong tetap di batas paragraf
 * dan tiap potongan diberi penanda "(lanjutan)" — tidak pernah di tengah
 * kalimat.
 */
export function blokBacaanNaskah(unit, lebarKolom, rasioGambar = {}, kapasitasMm = 0, kolomPerHalaman = 2) {
  const bacaan = unit?.bacaan;
  const gambarAngkat = Array.isArray(unit?.gambarAngkat) ? unit.gambarAngkat.filter(Boolean) : [];
  const runGrup = !!(unit?.dari && unit?.sampai && unit.sampai > unit.dari);
  // 🔥 2026-10-29: grup stimulus GAMBAR-MURNI (tanpa teks bacaan; kunci `gbr:`)
  // mendapat blok sendiri: gambar dicetak SEKALI dengan penanda "Perhatikan
  // gambar berikut untuk soal N–M" — meniru naskah ujian besar yang menaruh
  // bagan/foto di kepala grup soal. Run satu butir TIDAK mendapat blok (gambar
  // tetap miliknya sendiri, tidak ada yang berubah untuk soal mandiri).
  if (!bacaan) {
    if (!gambarAngkat.length || !runGrup) return [];
    const rentangG = ` untuk soal ${unit.dari}–${unit.sampai}`;
    const nKol = kolomPerHalaman === 'catatan' ? 1 : (kolomPerHalaman > 1 ? kolomPerHalaman : 1);
    const lebarPenuhImg = nKol > 1;
    const lebarCetakImg = lebarPenuhImg ? (lebarKolom * nKol + (nKol - 1) * GAP_KOLOM_MM) : lebarKolom;
    const isi = gambarAngkat.map((url) => {
      const r = ambilRasioGambar(url, rasioGambar);
      return imgNaskahHtml(url, `Gambar stimulus${rentangG}`, ukuranGambarStimulus(r, lebarCetakImg));
    }).join('');
    const tinggi = gambarAngkat.reduce((acc, url) => {
      const r = ambilRasioGambar(url, rasioGambar);
      return acc + ukuranGambarStimulus(r, lebarKolom).tinggiMm + 2;
    }, 8);
    return [{
      html: `<div class="${lebarPenuhImg ? 'nsk-bacaan nsk-bacaan-panjang' : 'nsk-bacaan'}"><div class="nsk-bacaan-judul">Perhatikan gambar berikut${rentangG}</div>${isi}</div>`,
      tinggi: Math.round(tinggi * 10) / 10,
      penuh: lebarPenuhImg,
    }];
  }
  const isCatatan = kolomPerHalaman === 'catatan';
  const nKolom = isCatatan ? 1 : (kolomPerHalaman > 1 ? kolomPerHalaman : 1);
  const lebarHalaman = lebarKolom * nKolom + (nKolom - 1) * GAP_KOLOM_MM;
  const kapasitas = kapasitasMm > 0 ? kapasitasMm : 100000;
  // 🔥 2026-11-17 (arahan owner): Pada mode 2 kolom, wacana/bacaan tidak boleh
  // diremas setengah kolom (92mm), melainkan membentang selebar halaman (lebar penuh / pita)
  // di atas soal-soalnya, lalu soal di bawahnya dipecah jadi 2 kolom.
  const lebarPenuh = nKolom > 1;
  const lebarCetak = lebarPenuh ? lebarHalaman : lebarKolom;
  const rentang = unit.dari && unit.sampai && unit.sampai > unit.dari
    ? ` untuk soal ${unit.dari}–${unit.sampai}`
    : (unit.dari ? ` untuk soal ${unit.dari}` : '');
  const segmen = pisahTeksDanGambar(bacaan.teks, bacaan.gambar, { posisiSisa: 'awal' });
  const classBlok = lebarPenuh ? 'nsk-bacaan nsk-bacaan-panjang' : 'nsk-bacaan';
  const judul = (lanjutanKe) => `<div class="nsk-bacaan-judul">${teksKeHtml(bacaan.judul || 'Bacalah teks berikut')}${rentang}${lanjutanKe ? ` (lanjutan ${lanjutanKe})` : ''}</div>`;

  const baris = (teks, lebar) => Math.ceil(Math.max(1, teks.length) / Math.max(20, (lebar - 8) / MM_PER_HURUF)) * 4.4;
  const chunks = [];
  let isiSekarang = '';
  // DUA tinggi dihitung sekaligus:
  //   tCetak  = tinggi pada lebar cetaknya (dipakai memutuskan pemecahan);
  //   tLapor  = tinggi pada LEBAR KOLOM (yang dilaporkan ke atas).
  // Kenapa tLapor versi kolom: seluruh mesin — lapisan ukur DOM di halaman
  // Cetak maupun susunKeKolom — memakai tinggi versi kolom sebagai satuan
  // baku, lalu menaksir versi lebar penuh lewat FAKTOR_TINGGI_LEBAR_PENUH.
  // Kalau yang dilaporkan versi lebar, gerbang ambang di susunKeKolom akan
  // menolak blok yang seharusnya naik ke pita.
  let tCetak = 8;
  let tLapor = 8;
  let nomorChunk = 0;
  const tutup = () => {
    if (!isiSekarang) return;
    nomorChunk += 1;
    chunks.push({
      html: `<div class="${classBlok}">${judul(nomorChunk > 1 ? nomorChunk : 0)}${isiSekarang}</div>`,
      tinggi: Math.round(tLapor * 10) / 10,
      penuh: lebarPenuh,
    });
    isiSekarang = '';
    tCetak = 8;
    tLapor = 8;
  };
  for (const sg of segmen) {
    let html;
    let hCetak;
    let hLapor;
    if (sg.jenis === 'teks') {
      // Pecah per baris paragraf / butir daftar / poin bernomor secara utuh.
      // JANGAN memecah kalimat di tengah butir bernomor (mis. "1. Pastikan...")
      const barisTeks = String(sg.isi)
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n\n')
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean);

      for (const b of barisTeks) {
        hCetak = baris(b, lebarCetak);
        hLapor = lebarPenuh ? baris(b, lebarKolom) : hCetak;
        if (tCetak + hCetak > kapasitas && isiSekarang) tutup();
        isiSekarang += `<div style="margin-bottom: 3pt;">${teksKeHtml(b)}</div>`;
        tCetak += hCetak;
        tLapor += hLapor;
      }
      continue;
    } else {
      const r = ambilRasioGambar(sg.url, rasioGambar);
      const u = ukuranGambarNaskah(r, 1, lebarCetak) || { mode: 'blok', lebarMm: 40, tinggiMm: 30 };
      html = imgNaskahHtml(sg.url, 'Gambar bacaan', u);
      hCetak = u.tinggiMm + 2;
      const uKolom = ukuranGambarNaskah(r, 1, lebarKolom) || { mode: 'blok', lebarMm: 40, tinggiMm: 30 };
      hLapor = lebarPenuh ? uKolom.tinggiMm + 2 : hCetak;
    }
    if (tCetak + hCetak > kapasitas && isiSekarang) tutup();
    isiSekarang += html;
    tCetak += hCetak;
    tLapor += hLapor;
  }
  // 🔥 2026-10-29: gambar yang diangkat dari butir-grup ditempel di AKHIR blok
  // bacaan (teks dulu, gambar stimulus menyusul) — dicetak SEKALI di sini dan
  // tidak lagi di tiap butir (lihat opts.lewati di butirNaskahHtml).
  for (const url of gambarAngkat) {
    const r = ambilRasioGambar(url, rasioGambar);
    const u = ukuranGambarStimulus(r, lebarCetak);
    const hCetakG = u.tinggiMm + 2;
    const hLaporG = lebarPenuh ? ukuranGambarStimulus(r, lebarKolom).tinggiMm + 2 : hCetakG;
    if (tCetak + hCetakG > kapasitas && isiSekarang) tutup();
    isiSekarang += imgNaskahHtml(url, 'Gambar stimulus bersama', u);
    tCetak += hCetakG;
    tLapor += hLaporG;
  }
  tutup();
  return chunks;
}

export function daftarBlokNaskah(mode, paket, soalList, lebarKolom, rasioGambar = {}, kapasitasMm = 0, kolomPerHalaman = 2, opsi = {}) {
  const daftar = Array.isArray(soalList) ? soalList : [];
  const gayaLembar = opsi.gayaLembar || paket?.gayaLembar || 'naskah';
  const judul = mode === 'kunci'
    ? 'KUNCI & PEMBAHASAN'
    : (gayaLembar === 'kotak' ? 'LEMBAR LATIHAN SISWA (SIAP GUNTING)' : 'NASKAH SOAL');
  const kop = mode === 'kunci'
    ? `<div class="nsk-peringatan">PEGANGAN GURU — JANGAN DICETAK UNTUK SISWA</div>${kopNaskahHtml(paket, judul, false, gayaLembar)}`
    : kopNaskahHtml(paket, judul, true, gayaLembar);
  if (mode === 'kunci') {
    return [kop, ...daftar.map((s, i) => kunciButirNaskahHtml(s, i + 1, { kode: kodeSoalSiswa({ paket, nomor: i + 1 }), gayaLembar }))];
  }
  const blok = [kop];
  for (const unit of kelompokkanStimulus(daftar)) {
    if (unit.jenis === 'bacaan') {
      for (const chunk of blokBacaanNaskah(unit, lebarKolom, rasioGambar, kapasitasMm, kolomPerHalaman)) blok.push(chunk.html);
    } else {
      blok.push(butirNaskahHtml(unit.soal, unit.nomor, lebarKolom, rasioGambar, {
        tanpaBacaan: unit.tanpaBacaan,
        gambarAngkat: unit.gambarAngkat,
        kode: kodeSoalSiswa({ paket, nomor: unit.nomor }),
        gayaLembar,
      }));
    }
  }
  return blok;
}

/**
 * Tinggi perkiraan (mm) yang SEJAJAR dengan keluaran daftarBlokNaskah —
 * dipakai sebagai cadangan bila lapisan ukur DOM belum siap. Panjangnya
 * selalu sama dengan jumlah blok, supaya penyusun kolom tidak diam-diam
  * jatuh ke taksiran buta.
 */
/**
 * Bendera "blok ini halaman lebar penuh", SEJAJAR (indeks sama, panjang sama)
 * dengan keluaran daftarBlokNaskah. Dipakai dua tempat:
 *   1. lapisan ukur di halaman Cetak — blok lebar penuh harus diukur pada
 *      lebar kertas, bukan lebar kolom, supaya tingginya jujur;
 *   2. susunKeKolom — supaya blok itu tidak diselipkan ke kolom biasa.
 */
export function daftarBlokPenuh(mode, paket, soalList, lebarKolom, rasioGambar = {}, kapasitasMm = 0, kolomPerHalaman = 2) {
  const isCatatan = kolomPerHalaman === 'catatan';
  const perHal = isCatatan ? 1 : (kolomPerHalaman > 1 ? kolomPerHalaman : 1);
  const daftar = Array.isArray(soalList) ? soalList : [];
  if (mode === 'kunci') return [false, ...daftar.map(() => false)];
  const tanda = [false]; // kop
  for (const unit of kelompokkanStimulus(daftar)) {
    if (unit.jenis === 'bacaan') {
      for (const chunk of blokBacaanNaskah(unit, lebarKolom, rasioGambar, kapasitasMm, perHal)) tanda.push(!!chunk.penuh);
    } else {
      const t = estimasiTinggiBlokMm('siswa', unit.soal, lebarKolom, rasioGambar, { tanpaBacaan: unit.tanpaBacaan, gambarAngkat: unit.gambarAngkat });
      // Butir berwacana raksasa (wacana menempel di stem — pola impor HTML
      // Master/Tinitus) ikut lebar penuh: di kolom 92 mm teks semacam itu jadi
      // dinding huruf sempit dan di kertas owner meluber lewat kaki halaman.
      tanda.push(perHal > 1 && butuhLebarPenuh(t, ambangBacaanPanjangMm(kapasitasMm)));
    }
  }
  return tanda;
}

export function daftarTinggiPerkiraan(mode, paket, soalList, lebarKolom, rasioGambar = {}, kapasitasMm = 0, kolomPerHalaman = 2, opsi = {}) {
  const daftar = Array.isArray(soalList) ? soalList : [];
  const gayaLembar = opsi.gayaLembar || paket?.gayaLembar || 'naskah';
  const ekstraKotak = gayaLembar === 'kotak' ? 22 : 0;
  const tinggi = [mode === 'kunci' ? 32 : (gayaLembar === 'kotak' ? 36 : 28)];
  if (mode === 'kunci') {
    for (const s of daftar) tinggi.push(estimasiTinggiBlokMm('kunci', s, lebarKolom, rasioGambar) + ekstraKotak);
    return tinggi;
  }
  for (const unit of kelompokkanStimulus(daftar)) {
    if (unit.jenis === 'bacaan') {
      for (const chunk of blokBacaanNaskah(unit, lebarKolom, rasioGambar, kapasitasMm, kolomPerHalaman)) tinggi.push(chunk.tinggi);
    } else {
      tinggi.push(estimasiTinggiBlokMm('siswa', unit.soal, lebarKolom, rasioGambar, { tanpaBacaan: unit.tanpaBacaan, gambarAngkat: unit.gambarAngkat }) + ekstraKotak);
    }
  }
  return tinggi;
}

/** Tinggi taksiran (mm) sebelum pengukuran layar tersedia. */
export function estimasiTinggiBlokMm(mode, soal, lebarKolom, rasioGambar = {}, opsiEstimasi = {}) {
  const hurufSebaris = Math.max(20, (lebarKolom - 8) / MM_PER_HURUF);
  if (mode === 'kunci') {
    const panjang = String(soal?.pembahasan || '').length + 20;
    return Math.round((Math.ceil(panjang / hurufSebaris) * 4.3) + 4);
  }
  const teks = teksSoalDari(soal);
  const angkatSet = new Set(Array.isArray(opsiEstimasi.gambarAngkat) ? opsiEstimasi.gambarAngkat : []);
  const gambar = gambarButirDari(soal)
    .filter((url) => !angkatSet.has(url));
  // Bacaan panjang menambah tinggi blok secara nyata. Bila tidak dihitung,
  // mesin akan menumpuk terlalu banyak butir per kolom dan naskah meluber
  // ke halaman berikutnya (pratinjau layar != hasil cetak).
  const bacaan = opsiEstimasi.tanpaBacaan ? null : bacaanDari(soal);
  const teksBacaan = bacaan ? String(bacaan.teks || '') : '';
  const gambarBacaan = bacaan && Array.isArray(bacaan.gambar) ? bacaan.gambar.filter(Boolean) : [];
  const tinggiGambar = gambar.reduce((acc, url) => {
    const r = ambilRasioGambar(url, rasioGambar);
    const u = ukuranGambarNaskah(r, 1, lebarKolom);
    return acc + (u ? u.tinggiMm + 2 : 30);
  }, 0);
  const opsi = Array.isArray(soal?.opsiJawaban) ? soal.opsiJawaban.map((o) => (typeof o === 'string' ? o : o?.teks || '')) : [];
  const nKolomOpsi = kolomPilihanNaskah(opsi, lebarKolom);
  const barisOpsi = Math.ceil(opsi.length / nKolomOpsi) * 4.6;
  const barisTeks = Math.ceil(Math.max(1, teks.length) / hurufSebaris) * 4.6;
  const tinggiGambarBacaan = gambarBacaan.reduce((acc, url) => {
    const src = typeof url === 'string' ? url : (url?.uploadedUrl || url?.url || '');
    if (!src) return acc;
    const r = ambilRasioGambar(src, rasioGambar);
    const u = ukuranGambarNaskah(r, 1, lebarKolom);
    return acc + (u ? u.tinggiMm + 2 : 30);
  }, 0);
  const barisBacaan = teksBacaan
    ? Math.ceil(teksBacaan.length / hurufSebaris) * 4.0 + 8 // +8: padding & judul blok
    : 0;
  // 🔥 Isi per tipe ikut dihitung (diport dari main #183): sebelumnya tinggi
  // benar_salah/menjodohkan/esai ditaksir tanpa baris jawabannya, sehingga
  // kolom meluber dan halaman terlihat berantakan di kertas.
  const tipeSoal = String(soal?.tipe || 'pg_sederhana');
  let tinggiIsi = 0;
  if (tipeSoal === 'benar_salah' || tipeSoal === 'pg_kategori') {
    tinggiIsi = barisBenarSalah(soal).reduce((acc, b) => acc + Math.max(8.5, Math.ceil(Math.max(1, String(b.teks || '').length) / hurufSebaris) * 4.6 + 3), 10);
  } else if (tipeSoal === 'pg_kompleks') {
    const per = Array.isArray(soal?.pernyataan) ? soal.pernyataan : [];
    tinggiIsi = per.reduce((acc, q) => acc + Math.max(7, Math.ceil(Math.max(1, String(typeof q === 'string' ? q : q?.teks || '').length) / hurufSebaris) * 4.6 + 2), 4);
  } else if (tipeSoal === 'menjodohkan') {
    const pas = Array.isArray(soal?.pasangan) ? soal.pasangan : [];
    tinggiIsi = Math.ceil(pas.length / 2) * 6 + 4;
  } else if (tipeSoal === 'isian_singkat' || tipeSoal === 'numerik') {
    tinggiIsi = 8;
  } else if (tipeSoal === 'esai' || tipeSoal === 'uraian') {
    tinggiIsi = 30;
  }
  // 🔥 Taksir tinggi tabel soal (mis. tabel nilai, tabel perbandingan harga)
  const tabelData = soal?.tabelSoal || soal?.tabel_soal;
  let tinggiTabel = 0;
  if (tabelData) {
    const baris = Array.isArray(tabelData.baris || tabelData.rows || tabelData.data) ? (tabelData.baris || tabelData.rows || tabelData.data) : [];
    const hasHeader = Boolean(Array.isArray(tabelData?.header || tabelData?.headers || tabelData?.kolom) && (tabelData.header || tabelData.headers || tabelData.kolom).length > 0);
    tinggiTabel = Math.max(12, ((baris.length + (hasHeader ? 1 : 0)) * 7) + 6);
  }
  return Math.round(barisTeks + tinggiGambar + tinggiGambarBacaan + barisBacaan + barisOpsi + tinggiIsi + tinggiTabel + 4);
}

/**
 * Penyusun akhir: blok HTML + tinggi tiap blok -> fragmen siap cetak
 * (halaman-kolom eksplisit, nomor halaman di kaki).
 */
// ============================================================
// WATERMARK LOGO GEMILANG
// ============================================================
// Permintaan owner 2026-10-08: kartu baca tentor dan lembar yang dicetak
// harus membawa logo Gemilang di belakangnya. Ini bukan hiasan -- lembar
// latihan yang beredar di luar kelas harus kelihatan asal-usulnya, dan
// tangkapan layar kartu baca tidak bisa diklaim sebagai buatan sendiri.
//
// Logonya SENGAJA sama dengan yang dipakai kwitansi (`kwitansi.js` baris
// `const logo = '/pwa-192x192.png'`), supaya satu identitas di semua
// dokumen Gemilang dan tidak ada berkas logo keempat yang hilang
// (tiga berkas di repo ini merujuk `/logo-gemilang.png.png` yang
// TIDAK ADA di public/ -- selamat oleh onError, jadi logonya diam-diam
// tidak pernah tampil).
//
// Dua cara pasang, karena dua bentuk dokumen:
//   'halaman' -> satu watermark per .nsk-hal (naskah dua kolom, tiap
//                halaman memang sebuah kotak berukuran kertas)
//   'tetap'   -> position:fixed, otomatis diulang Chrome di setiap
//                halaman cetak (dokumen mengalir ala lembar gunting)
// ============================================================

/** Logo resmi Gemilang — sama dengan yang dipakai kwitansi. */
export const LOGO_WATERMARK = WATERMARK.logo;

/**
 * @param {object} [o]
 * @param {'halaman'|'tetap'} [o.mode]
 * @param {number} [o.opacity] 0..1 — cukup terlihat tanpa mengganggu baca
 * @param {number} [o.ukuranMm]
 * @returns {string} CSS
 */
export function gayaWatermark(o = {}) {
  // Default DICETAK: opacity 0.12 dan 95mm (dulu 0.07 / 62mm).
  // Owner 2026-10-08: "watermark besarkan lagi gapapa, opasitasnya agak
  // dijelaskin". Tetap di bawah 0.2 supaya teks soal tidak kalah.
  const opacity = Number.isFinite(o.opacity) ? o.opacity : WATERMARK.opacityCetak;
  const ukuran = Number.isFinite(o.ukuranMm) ? o.ukuranMm : WATERMARK.ukuranMm;
  const posisi = o.mode === 'tetap'
    ? 'position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);'
    : 'position: absolute; inset: 0;';
  return `
.wm-gemilang { ${posisi} display: flex; align-items: center; justify-content: center;
  pointer-events: none; z-index: 0; overflow: hidden; }
.wm-pola-titik {
  position: absolute; inset: 0;
  background-image: radial-gradient(#64748b 0.9px, transparent 0.9px);
  background-size: 7mm 7mm;
  opacity: 0.16;
  pointer-events: none;
}
.wm-konten {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  transform: rotate(-16deg);
  text-align: center;
  user-select: none;
}
.wm-gemilang img, .wm-konten img { width: ${ukuran}mm; height: ${ukuran}mm; object-fit: contain; opacity: ${opacity}; margin-bottom: 2.5mm; }
.wm-teks-aset {
  font-family: Arial, Helvetica, sans-serif;
  font-size: 20pt;
  font-weight: 900;
  letter-spacing: 2.5px;
  color: #0f172a;
  opacity: ${Math.min(0.14, (opacity || 0.12) * 0.95)};
  text-transform: uppercase;
  white-space: nowrap;
}
.wm-subteks {
  font-family: Arial, Helvetica, sans-serif;
  font-size: 9.5pt;
  font-weight: 700;
  letter-spacing: 1.2px;
  color: #334155;
  opacity: ${Math.min(0.12, (opacity || 0.12) * 0.8)};
  text-transform: uppercase;
  white-space: nowrap;
  margin-top: 1.2mm;
}
/* 🔥 Watermark Grid Anti-Bocor / Anti-Crop di setiap butir soal:
   Kisi 3 kolom x 6 baris merata menutupi seluruh halaman dari atas ke bawah,
   sehingga bila soal mana pun dipotong (crop), stempel watermark ASET BIMBEL GEMILANG
   dan logo resmi dipastikan tetap tertempel di belakangnya. */
.wm-grid-anticrop {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(6, 1fr);
  gap: 4mm;
  padding: 8mm 6mm;
  pointer-events: none;
  z-index: 0;
}
.wm-stamp-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  transform: rotate(-22deg);
  user-select: none;
}
.wm-stamp-item img {
  width: 24mm !important;
  height: 24mm !important;
  object-fit: contain !important;
  opacity: ${Math.min(0.13, (opacity || 0.12) * 0.92)} !important;
  margin-bottom: 1mm !important;
}
.wm-stamp-item .wm-stamp-teks {
  font-family: Arial, Helvetica, sans-serif;
  font-size: 7.5pt;
  font-weight: 900;
  letter-spacing: 1.2px;
  color: #0f172a;
  opacity: ${Math.min(0.13, (opacity || 0.12) * 0.95)};
  text-transform: uppercase;
  white-space: nowrap;
  text-align: center;
}
.wm-stamp-item .wm-stamp-sub {
  font-family: Arial, Helvetica, sans-serif;
  font-size: 5pt;
  font-weight: 800;
  letter-spacing: 0.8px;
  color: #334155;
  opacity: ${Math.min(0.11, (opacity || 0.12) * 0.8)};
  text-transform: uppercase;
  white-space: nowrap;
  margin-top: 0.4mm;
  text-align: center;
}
.nsk-kolomwrap, .nsk-band, .nsk-hal-konten, .nsk-catatan-wrap, .kotak, .kepala, .identitas { position: relative; z-index: 1; }
@media print {
  .wm-gemilang, .wm-pola-titik, .wm-grid-anticrop, .wm-stamp-item {
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
`;
}

/**
 * @param {object} [o] { logo, mode, opacity, ukuranMm, teks }
 * @returns {string} HTML watermark (aria-hidden: hiasan, bukan konten)
 */
export function watermarkHtml(o = {}) {
  const logo = o.logo || LOGO_WATERMARK;
  const mode = o.mode === 'tetap' ? ' tetap' : '';
  const stamps = Array.from({ length: 18 }, () => `
    <div class="wm-stamp-item">
      <img src="${escapeHtml(logo)}" alt="" />
      <div class="wm-stamp-teks">ASET BIMBEL GEMILANG</div>
      <div class="wm-stamp-sub">DOKUMEN RESMI</div>
    </div>
  `).join('');

  return `<div class="wm-gemilang${mode}" aria-hidden="true">
  <div class="wm-pola-titik"></div>
  <div class="wm-grid-anticrop">
    ${stamps}
  </div>
  <div class="wm-konten">
    <img src="${escapeHtml(logo)}" alt="" />
    <div class="wm-teks-aset">ASET BIMBEL GEMILANG</div>
    <div class="wm-subteks">DOKUMEN RESMI UJIAN &amp; OPERASIONAL</div>
  </div>
</div>`;
}

/**
 * Sebarkan blok halaman terakhir ke semua kolom supaya tinggi kolom
 * sedatar mungkin (greedy: blok berikutnya masuk kolom terpendek).
 * Halaman selain terakhir TIDAK disentuh — keduanya sudah penuh oleh
 * kapasitas, dan mengutak-atiknya bisa membelah butir.
 */
export function seimbangkanHalamanTerakhir(halaman, tinggi, kolomPerHalaman) {
  const n = kolomPerHalaman > 1 ? kolomPerHalaman : 1;
  if (!halaman.length || n < 2) return halaman;
  const terakhir = halaman[halaman.length - 1];
  if (terakhir.length < 2) return halaman;
  const urut = terakhir.flat().sort((a, b) => a - b); // jaga urutan nomor
  const kolom = Array.from({ length: n }, () => []);
  const tinggiKolom = new Array(n).fill(0);
  for (const idx of urut) {
    let p = 0;
    for (let k = 1; k < n; k += 1) if (tinggiKolom[k] < tinggiKolom[p]) p = k;
    kolom[p].push(idx);
    tinggiKolom[p] += Number.isFinite(tinggi[idx]) ? tinggi[idx] : 10;
  }
  // jangan sampai ada kolom kosong sementara kolom lain penuh
  if (kolom.some((k) => k.length === 0)) return halaman;
  return [...halaman.slice(0, -1), kolom];
}

// 2026-10-21 (owner: itemnya dikit banget, banyak space kosong, membuang
// kertas): penyeimbang kolom kini dipakai di SEMUA halaman, bukan hanya halaman
// terakhir. Pengepakan rakus menyisakan lubang di dasar kolom tiap kali satu
// butir utuh tak muat di sisa ruang, dan lubang itu menumpuk jadi kertas kosong.
// Di sini butir dibagi ulang ke kolom TERPENDEK (urutan nomor tetap naik, butir
// tetap utuh -- tidak ada yang terpotong), dan hasilnya hanya dipakai bila tidak
// ada kolom kosong dan tidak ada kolom yang melampaui kapasitas.
export function seimbangkanKolomHalaman(halaman, tinggi, kolomPerHalaman, kapasitasMm) {
  const n = kolomPerHalaman > 1 ? kolomPerHalaman : 1;
  if (!Array.isArray(halaman) || !halaman.length || n < 2) return halaman;
  const kapasitas = Number.isFinite(kapasitasMm) && kapasitasMm > 0 ? kapasitasMm : Infinity;
  const tinggiBlok = (i) => (Number.isFinite(tinggi?.[i]) ? tinggi[i] : 10);
  return halaman.map((kolomLista) => {
    if (!Array.isArray(kolomLista) || kolomLista.length < 2) return kolomLista;
    const urut = kolomLista.flat().sort((a, b) => a - b);
    const m = urut.length;
    if (m < n) return kolomLista;
    // 🔥 2026-10-29 (audit owner: PDF naskah B.Inggris menunjukkan nomor
    // tercetak SELANG-SELING antar kolom — 21,23,22,24 / 43,45,44): versi
    // lama menyebar blok dengan greedy "kolom termuat dulu", yang bisa
    // menghasilkan kolom [21,23] dan [22,24]. Di naskah ujian, siswa membaca
    // kolom 1 atas-bawah lalu kolom 2 — nomor WAJIB urut lanjut, jadi satu-
    // satunya penyebaran yang sah adalah POTONGAN BERURUTAN: kolom 1 = blok
    // ke-1..k, kolom 2 = blok ke-(k+1)..m. Semua titik potong diuji (n=2)
    // atau dikombinasikan (n>2, jumlah blok per halaman kecil) dan yang
    // dipilih adalah potongan dengan selisih tinggi terkecil.
    const pref = new Array(m + 1).fill(0);
    for (let i = 0; i < m; i += 1) pref[i + 1] = pref[i] + tinggiBlok(urut[i]);
    const tinggiRentang = (dari, sampai) => pref[sampai] - pref[dari];
    const total = pref[m];
    let terbaik = null;
    const evaluasi = (potongan) => {
      const batas = [0, ...potongan, m];
      const t = [];
      for (let c = 0; c < n; c += 1) t.push(tinggiRentang(batas[c], batas[c + 1]));
      if (t.some((x) => x > kapasitas)) return;
      const selisih = Math.max(...t) - Math.min(...t);
      if (!terbaik || selisih < terbaik.selisih) terbaik = { selisih, batas };
    };
    if (n === 2) {
      for (let k = 1; k < m; k += 1) evaluasi([k]);
    } else {
      const cari = (mulai, sisa, acc) => {
        if (sisa === 0) { evaluasi(acc); return; }
        for (let k = mulai; k <= m - sisa; k += 1) cari(k + 1, sisa - 1, [...acc, k]);
      };
      cari(1, n - 1, []);
    }
    if (!terbaik) return kolomLista;
    const kolom = [];
    for (let c = 0; c < n; c += 1) kolom.push(urut.slice(terbaik.batas[c], terbaik.batas[c + 1]));
    if (kolom.some((k) => k.length === 0)) return kolomLista;
    const lubangLama = kolomLista.reduce((a, k) => a + k.reduce((x, i) => x + tinggiBlok(i), 0), 0);
    const selisihLama = Math.max(...kolomLista.map((k) => k.reduce((x, i) => x + tinggiBlok(i), 0)))
      - Math.min(...kolomLista.map((k) => k.reduce((x, i) => x + tinggiBlok(i), 0)));
    // Total tinggi tidak pernah berubah (himpunan blok sama), jadi syarat
    // "lubangBaru <= lubangLama" otomatis terpenuhi; tetap ditulis jujur.
    return terbaik.selisih < selisihLama && total <= lubangLama ? kolom : kolomLista;
  });
}

export function susunNaskahDariBlok(blokHtml, opsi = {}) {
  const kertas = kertasDariKode(opsi.kertas);
  const isCatatan = opsi.jumlahKolom === 'catatan' || opsi.modeKolom === 'catatan';
  const nKolom = isCatatan ? 'catatan' : (opsi.jumlahKolom > 0 ? opsi.jumlahKolom : kolomOtomatis(kertas));
  const kapasitas = kapasitasKolomMm(kertas);
  const tinggi = Array.isArray(opsi.tinggiBlokMm) && opsi.tinggiBlokMm.length === blokHtml.length
    ? opsi.tinggiBlokMm
    : blokHtml.map((_, i) => (i === 0 ? 26 : (Array.isArray(opsi.tinggiPerkiraanMm) ? opsi.tinggiPerkiraanMm[i - 1] : 40)));
  const hasilKolom = susunKeKolom(tinggi, kapasitas, nKolom, {
    blokPenuh: opsi.blokPenuh,
    tinggiLebarMm: opsi.tinggiLebarMm,
    modeKolom: isCatatan ? 'catatan' : undefined,
  });
  const peringatan = hasilKolom.peringatan;
  const pitaHalaman = Array.isArray(hasilKolom.lebarHalaman) ? hasilKolom.lebarHalaman : [];
  const struktur = Array.isArray(hasilKolom.strukturHalaman) ? hasilKolom.strukturHalaman : [];
  const totalHal = Math.max(1, struktur.length);
  // Watermark default HIDUP. Dimatikan hanya dengan `watermark: false`
  // eksplisit (mis. dokumen internal yang tidak akan beredar).
  const denganWatermark = opsi.watermark !== false;

  const lebarHal = kertas.lebarMm;
  const tinggiHal = kertas.tinggiMm;
  const { lebarSoal, lebarCatatan } = lebarKolomCatatanMm(kertas);

  const isiHalaman = struktur
    .map((p, h) => {
      let kontenHtml = '';
      if (isCatatan) {
        const semuaBlokHal = [];
        p.seksi.forEach((sec) => {
          if (sec.jenis === 'band') semuaBlokHal.push(...sec.blok);
          else {
            if (sec.kolom[0]) semuaBlokHal.push(...sec.kolom[0]);
            if (sec.kolom[1]) semuaBlokHal.push(...sec.kolom[1]);
          }
        });
        kontenHtml = `
          <div class="nsk-catatan-wrap">
            <div class="nsk-catatan-soal" style="width:${lebarSoal}mm;">
              ${semuaBlokHal.map((b) => blokHtml[b]).join('')}
            </div>
            <div class="nsk-catatan-kolom" style="width:${lebarCatatan}mm;">
              <div class="nsk-catatan-head">✏️ CATATAN / CORETAN SISWA</div>
              <div class="nsk-catatan-grid"></div>
            </div>
          </div>
        `;
      } else {
        kontenHtml = p.seksi.map((sec) => {
          if (sec.jenis === 'band') {
            return `<div class="nsk-band">${sec.blok.map((b) => blokHtml[b]).join('')}</div>`;
          }
          const kolom = sec.kolom
            .map((col) => `<div class="nsk-kolom">${col.map((b) => blokHtml[b]).join('')}</div>`)
            .join('');
          return `<div class="nsk-kolomwrap">${kolom}</div>`;
        }).join('');
      }

      const pita = pitaHalaman[h] || [];
      const kelasHal = `nsk-hal${pita.length ? ' nsk-hal--lebar' : ''}${p.luapan ? ' nsk-hal--luapan' : ''}${isCatatan ? ' nsk-hal--catatan' : ''}`;
      return `<div class="${kelasHal}" style="width:${lebarHal}mm;height:${tinggiHal}mm;">
        ${denganWatermark ? watermarkHtml({ ...opsi, mode: 'halaman' }) : ''}
        <div class="nsk-hal-konten">${kontenHtml}</div>
        <div class="nsk-footer">— ${h + 1} / ${totalHal} —</div>
      </div>`;
    })
    .join('');

  const gayaWm = denganWatermark ? gayaWatermark({ ...opsi, mode: 'halaman' }) : '';
  const fragmen = `<style>${cssPage(kertas)}${opsi.cssTambahan || ''}${GAYA_NASKAH}${gayaWm}</style><div class="naskah">${isiHalaman}</div>`;
  return {
    fragmen,
    jumlahHalaman: totalHal,
    jumlahKolom: nKolom,
    peringatan,
    lebarKolomMm: lebarKolomMm(kertas, nKolom),
    // nomor halaman (1-based) yang dicetak lebar penuh karena wacana panjang
    halamanLebarPenuh: pitaHalaman.map((q, i) => (q.length ? i + 1 : 0)).filter(Boolean),
  };
}

export default {
  lebarKolomCatatanMm,
  daftarBlokPenuh,
  ambangBacaanPanjangMm,
  tinggiLebarPenuhMm,
  butuhLebarPenuh,
  AMBANG_BACAAN_PANJANG,
  FAKTOR_TINGGI_LEBAR_PENUH,
  seimbangkanHalamanTerakhir,
  seimbangkanKolomHalaman,
  bacaanNaskahHtml,
  tabelNaskahHtml,
  LOGO_WATERMARK,
  gayaWatermark,
  watermarkHtml,
  DAFTAR_KERTAS,
  kertasDariKode,
  lebarKolomMm,
  kolomOtomatis,
  kapasitasKolomMm,
  cssPage,
  ukuranGambarNaskah,
  ambilRasioGambar,
  kolomPilihanNaskah,
  susunKeKolom,
  escapeHtml,
  teksKeHtml,
  GAYA_NASKAH,
  butirNaskahHtml,
  kopNaskahHtml,
  kunciButirNaskahHtml,
  daftarBlokNaskah,
  estimasiTinggiBlokMm,
  susunNaskahDariBlok,
};
