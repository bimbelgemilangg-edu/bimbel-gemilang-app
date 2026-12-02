// src/utils/perbaikiSoalTerbitan.js
// ============================================================
// Deteksi & pemulihan otomatis soal pilihan ganda bergambar yang rusak
// akibat impor lama di Firestore `bank_soal` (misal: opsi bertuliskan
// "Gambar A (lihat pilihan A pada gambar)" tanpa file gambar opsi, dan
// hanya 1 gambar yang tersangkut di badan soal).
//
// Bila cocok dengan butir master resmi yang memiliki ke-4 gambar opsi
// utuh di `public/soal/`, butir otomatis dipulihkan (tanpa guru harus
// menarik/menerbitkan ulang paket yang sudah terbit).
// ============================================================

import { ekstrakGambarOpsi } from './normalisasiSrcGambar.js';

const RE_OPSI_GAMBAR_PLACEHOLDER = /lihat pilihan\s+[a-e]\s+pada gambar/i;

const MASTER_PULIH_OPSI_GAMBAR = [
  {
    // tka26_mtk_b_02 (Matematika SMP Paket B No. 2 — Garis Bilangan 4/5; 1,25; 1 1/5; 90%)
    cocok: (teksGabungan) =>
      /diketahui\s+bilangan[-\s]*bilangan/i.test(teksGabungan) &&
      /4\/5|4\\\/5|\frac\{4\}\{5\}/i.test(teksGabungan) &&
      /90\s*%/i.test(teksGabungan) &&
      /garis\s+bilangan/i.test(teksGabungan),
    soal: 'Diketahui bilangan-bilangan 4/5; 1,25; 1 1/5; 90%. Letak bilangan-bilangan tersebut pada garis bilangan yang tepat adalah ….',
    kunciJawaban: 'B',
    pembahasan: 'Konversi ke desimal: 4/5 = 0,80; 90% = 0,90; 1 1/5 = 1,20; 1,25 = 1,25. Urutan dari kiri ke kanan: 4/5, 90%, 1 1/5, 1,25. Tepat pada opsi B.',
    opsi: [
      { key: 'A', label: 'A', teks: 'Garis Bilangan A', gambar: '/soal/tryout_tka_matematika_paket_b/q2_garis_bilangan_opsi_a.png' },
      { key: 'B', label: 'B', teks: 'Garis Bilangan B', gambar: '/soal/tryout_tka_matematika_paket_b/q2_garis_bilangan_opsi_b.png' },
      { key: 'C', label: 'C', teks: 'Garis Bilangan C', gambar: '/soal/tryout_tka_matematika_paket_b/q2_garis_bilangan_opsi_c.png' },
      { key: 'D', label: 'D', teks: 'Garis Bilangan D', gambar: '/soal/tryout_tka_matematika_paket_b/q2_garis_bilangan_opsi_d.png' },
    ],
  },
  {
    // Bahasa Indonesia SMP Paket A No. 19 — Bagan Opsi A-D
    cocok: (teksGabungan) =>
      /bagan/i.test(teksGabungan) &&
      /q19_bagan_opsi|isi\s+teks\s+tersebut\s+yang\s+tepat/i.test(teksGabungan),
    opsi: [
      { key: 'A', label: 'A', teks: 'Bagan A', gambar: '/soal/tryout_tpm_bindo_paket_a/q19_bagan_opsi_a.png' },
      { key: 'B', label: 'B', teks: 'Bagan B', gambar: '/soal/tryout_tpm_bindo_paket_a/q19_bagan_opsi_b.png' },
      { key: 'C', label: 'C', teks: 'Bagan C', gambar: '/soal/tryout_tpm_bindo_paket_a/q19_bagan_opsi_c.png' },
      { key: 'D', label: 'D', teks: 'Bagan D', gambar: '/soal/tryout_tpm_bindo_paket_a/q19_bagan_opsi_d.png' },
    ],
  },
];

/**
 * Mengembalikan true bila soal memiliki opsi placeholder "lihat pilihan A pada gambar"
 * tetapi opsi-opsinya tidak punya gambar opsi yang terlampir.
 */
export function adaOpsiGambarHilang(soal) {
  if (!soal || typeof soal !== 'object') return false;
  const opsiList = Array.isArray(soal.opsiJawaban) && soal.opsiJawaban.length > 0
    ? soal.opsiJawaban
    : (Array.isArray(soal.opsi) ? soal.opsi : (Array.isArray(soal.opsi_jawaban) ? soal.opsi_jawaban : []));
  if (!opsiList.length) return false;
  return opsiList.some((o) => {
    const teks = String(typeof o === 'string' ? o : (o?.teks || o?.text || ''));
    if (!RE_OPSI_GAMBAR_PLACEHOLDER.test(teks)) return false;
    return ekstrakGambarOpsi(o, soal?.gambarUrls).length === 0;
  });
}

/**
 * Memulihkan satu butir soal yang opsi gambarnya rusak apabila cocok dengan
 * master resmi Bimbel Gemilang. Bila soal sudah sehat, dikembalikan apa adanya.
 */
export function perbaikiSoalGambarOpsi(soal) {
  if (!soal || typeof soal !== 'object') return soal;
  if (!adaOpsiGambarHilang(soal)) return soal;

  const teksGabungan = [
    soal.soal,
    soal.teksSoal,
    soal.teks_soal,
    soal.wacana,
    typeof soal.bacaan === 'string' ? soal.bacaan : soal.bacaan?.teks,
    ...(Array.isArray(soal.gambarUrls) ? soal.gambarUrls : []),
  ]
    .filter(Boolean)
    .join(' ');

  const cocokMaster = MASTER_PULIH_OPSI_GAMBAR.find((m) => m.cocok(teksGabungan));
  if (!cocokMaster) return soal;

  const opsiBaru = cocokMaster.opsi.map((o) => ({ ...o }));
  return {
    ...soal,
    ...(cocokMaster.soal ? {
      soal: cocokMaster.soal,
      teksSoal: cocokMaster.soal,
      teks_soal: cocokMaster.soal,
      wacana: '',
      bacaan: null,
      gambar: [],
      gambarUrls: [],
      gambarUrl: null,
    } : {}),
    ...(cocokMaster.kunciJawaban ? {
      kunciJawaban: cocokMaster.kunciJawaban,
      kunci_jawaban: cocokMaster.kunciJawaban,
      kunci: cocokMaster.kunciJawaban,
    } : {}),
    ...(cocokMaster.pembahasan ? { pembahasan: cocokMaster.pembahasan } : {}),
    opsiJawaban: opsiBaru,
    opsi: opsiBaru,
    opsi_jawaban: opsiBaru,
  };
}

export function perbaikiDaftarSoalTerbitan(daftarSoal = []) {
  if (!Array.isArray(daftarSoal)) return [];
  return daftarSoal.map((s) => rapikanFormatTipeSoal(perbaikiSoalGambarOpsi(s)));
}

const RE_INSTRUKSI_BENAR_SALAH = /(?:tentukan|nyatakan|pilih(?:lah)?|beri(?:lah)?\s+tanda\s+centang)[^.\n]{0,60}\b(?:benar\s+(?:atau|\/)\s+salah|sesuai\s+(?:atau|\/)\s+tidak\s+sesuai|tepat\s+(?:atau|\/)\s+tidak\s+tepat|ya\s+(?:atau|\/)\s+tidak)\b/i;
const RE_INSTRUKSI_PG_KOMPLEKS = /(?:pilih(?:lah)?\s+(?:semua\s+)?(?:lebih\s+dari\s+satu|beberapa|dua\s+atau\s+lebih|pernyataan(?:-pernyataan)?\s+(?:berikut\s+)?yang\s+(?:benar|tepat|sesuai))|jawaban\s+(?:benar\s+)?lebih\s+dari\s+satu|boleh\s+lebih\s+dari\s+satu|centang(?:lah)?\s+(?:semua\s+)?(?:pernyataan|jawaban))/i;

function bersihkanAwalanHurufPernyataan(teks) {
  return String(teks || '')
    .replace(/^\s*(?:[☑☐✓✔■□]\s*)+/, '')
    .replace(/^\s*(?:\([A-E]\)|[A-E][.)])\s+/i, '')
    .trim();
}

/**
 * Mendeteksi tipe kanonik sebuah soal dari metadata maupun instruksi teksnya
 * sehingga soal Benar/Salah dan PG Kompleks (pilih lebih dari satu) yang salah
 * tersimpan sebagai `pg_sederhana` di database tetap dirender sebagai kotak centang,
 * BUKAN pilihan A/B/C/D.
 */
export function deteksiTipeSoalKanonik(soal) {
  if (!soal || typeof soal !== 'object') return 'pg_sederhana';
  const rawTipe = String(soal.tipe || soal.tipeSoal || soal.tipe_soal || '').trim().toLowerCase();

  // 1. Benar / Salah & Kategori
  const punyaTabelBs =
    (Array.isArray(soal.tabelBenarSalah) && soal.tabelBenarSalah.length > 0) ||
    (Array.isArray(soal.tabel_benar_salah) && soal.tabel_benar_salah.length > 0);
  if (rawTipe === 'benar_salah' || rawTipe === 'pg_kategori' || rawTipe === 'true_false' || punyaTabelBs) {
    return rawTipe === 'pg_kategori' ? 'pg_kategori' : 'benar_salah';
  }

  // 2. PG Kompleks eksplisit
  if (rawTipe === 'pg_kompleks' || rawTipe === 'kompleks' || rawTipe === 'multiple_choice_complex' || rawTipe === 'checkbox') {
    return 'pg_kompleks';
  }

  // 3. Tipe non-PG eksplisit lainnya
  if (['menjodohkan', 'isian_singkat', 'numerik', 'isian', 'esai', 'uraian', 'essay'].includes(rawTipe)) {
    return rawTipe;
  }

  // 4. Deteksi dari kunci jawaban (array > 1 huruf, atau string "A, C" / "B, S, B")
  const kunciRaw = soal.kunciJawaban ?? soal.kunci_jawaban ?? soal.kunci ?? '';
  if (Array.isArray(kunciRaw) && kunciRaw.length > 1) {
    const semuaBs = kunciRaw.every((k) => /^(?:benar|salah|b|s|true|false)$/i.test(String(k || '').trim()));
    if (semuaBs) return 'benar_salah';
    return 'pg_kompleks';
  }
  if (typeof kunciRaw === 'string') {
    const kTrim = kunciRaw.trim();
    if (/^(?:benar|salah|b|s)(?:\s*[,;\-]\s*(?:benar|salah|b|s)){1,}$/i.test(kTrim)) {
      return 'benar_salah';
    }
    if (/^[A-E](?:\s*(?:,|dan|&)\s*[A-E]){1,}$/i.test(kTrim)) {
      return 'pg_kompleks';
    }
  }

  // 5. Deteksi dari instruksi teks soal
  const teks = [soal.soal, soal.teksSoal, soal.teks_soal, soal.wacana]
    .filter(Boolean)
    .join(' ');
  if (RE_INSTRUKSI_BENAR_SALAH.test(teks)) {
    return 'benar_salah';
  }
  if (RE_INSTRUKSI_PG_KOMPLEKS.test(teks)) {
    return 'pg_kompleks';
  }

  return rawTipe || 'pg_sederhana';
}

/**
 * Mengambil daftar item pernyataan bersih untuk tipe `pg_kompleks`
 * (mendukung baik `pernyataan`, `opsiJawaban`, maupun `opsi`, dan melepas awalan A./B./☑/☐).
 */
export function ekstrakItemPgKompleks(soal) {
  if (!soal || typeof soal !== 'object') return [];
  const sumber = (Array.isArray(soal.pernyataan) && soal.pernyataan.length > 0)
    ? soal.pernyataan
    : (Array.isArray(soal.opsiJawaban) && soal.opsiJawaban.length > 0)
      ? soal.opsiJawaban
      : (Array.isArray(soal.opsi) ? soal.opsi : []);
  return sumber.map((item, idx) => {
    const teksMentah = typeof item === 'string'
      ? item
      : (item?.teks ?? item?.text ?? item?.pernyataan ?? '');
    return {
      index: idx,
      huruf: String.fromCharCode(65 + idx),
      teks: bersihkanAwalanHurufPernyataan(teksMentah),
      raw: item,
    };
  }).filter((x) => x.teks || (x.raw && typeof x.raw === 'object' && (x.raw.gambar || x.raw.gambarUrl || x.raw.gambarRefs)));
}

/**
 * Merapikan format tipe soal dari database secara non-destruktif:
 * - Menyelaraskan `tipe` dan `tipeSoal` ke tipe kanonik (`benar_salah` / `pg_kompleks` / `pg_sederhana`, dll.)
 * - Untuk `benar_salah` yang baris pernyataannya terlanjur masuk di `opsiJawaban`,
 *   otomatis menyalinnya ke `tabelBenarSalah` agar dirender sebagai tabel centang Benar/Salah.
 * - Untuk `pg_kompleks`, membersihkan awalan A./B./☑/☐ pada pernyataan agar tidak tampil seperti ABCD.
 */
export function rapikanFormatTipeSoal(soal) {
  if (!soal || typeof soal !== 'object') return soal;
  const tipeKanonik = deteksiTipeSoalKanonik(soal);

  if (tipeKanonik === 'benar_salah' || tipeKanonik === 'pg_kategori') {
    const punyaTabel =
      (Array.isArray(soal.tabelBenarSalah) && soal.tabelBenarSalah.length > 0) ||
      (Array.isArray(soal.tabel_benar_salah) && soal.tabel_benar_salah.length > 0) ||
      (Array.isArray(soal.pernyataan) && soal.pernyataan.length > 0);
    if (!punyaTabel) {
      const opsiSrc = Array.isArray(soal.opsiJawaban) && soal.opsiJawaban.length > 0
        ? soal.opsiJawaban
        : (Array.isArray(soal.opsi) ? soal.opsi : []);
      if (opsiSrc.length > 0) {
        const tabelBaru = opsiSrc.map((o) => ({
          pernyataan: bersihkanAwalanHurufPernyataan(typeof o === 'string' ? o : (o?.teks || o?.text || '')),
          kunci: '',
        })).filter((r) => r.pernyataan);
        if (tabelBaru.length > 0) {
          return {
            ...soal,
            tipe: tipeKanonik,
            tipeSoal: tipeKanonik,
            tabelBenarSalah: tabelBaru,
          };
        }
      }
    }
    if (soal.tipe !== tipeKanonik || soal.tipeSoal !== tipeKanonik) {
      return { ...soal, tipe: tipeKanonik, tipeSoal: tipeKanonik };
    }
    return soal;
  }

  if (tipeKanonik === 'pg_kompleks') {
    const cleanOpsi = (arr) =>
      Array.isArray(arr)
        ? arr.map((o) => {
            if (typeof o === 'string') return bersihkanAwalanHurufPernyataan(o);
            if (o && typeof o === 'object') {
              return {
                ...o,
                ...(o.teks != null ? { teks: bersihkanAwalanHurufPernyataan(o.teks) } : {}),
                ...(o.text != null ? { text: bersihkanAwalanHurufPernyataan(o.text) } : {}),
              };
            }
            return o;
          })
        : arr;

    return {
      ...soal,
      tipe: 'pg_kompleks',
      tipeSoal: 'pg_kompleks',
      ...(Array.isArray(soal.opsiJawaban) ? { opsiJawaban: cleanOpsi(soal.opsiJawaban) } : {}),
      ...(Array.isArray(soal.opsi) ? { opsi: cleanOpsi(soal.opsi) } : {}),
    };
  }

  return soal;
}

