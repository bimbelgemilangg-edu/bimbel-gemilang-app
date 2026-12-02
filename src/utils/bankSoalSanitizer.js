// Perbaikan otomatis kurung himpunan LaTeX (lihat src/utils/kurungLatex.js).
import { perbaikiKurungHimpunanLatex } from './kurungLatex.js';
// 🔥 2026-10-09: lepas glif penanda kunci (☑/☐) dari teks opsi hasil scan.
import { bersihkanTeksOpsi } from './bersihkanGlifKunci.js';
// 🔥 2026-11-03 (paket keluhan siswa, perluasan sisi impor): pembakuan
// dialek kunci benar/salah dipakai JUGA di pintu masuk supaya impor tak
// lagi membuang kunci yang ditulis di field `jawaban`/`value` atau dalam
// dialek huruf 'B'/'S' (dulu semuanya jadi '' -> soal lahir tanpa kunci).
import { bakuKategoriBenarSalah } from './skoringSoalKompleks.js';
import { deteksiTipeSoalKanonik } from './perbaikiSoalTerbitan.js';

// ============================================================
// bankSoalSanitizer.js
// ============================================================
// Lapisan pembersih + validator untuk hasil scan AI (Gemini/
// ChatGPT/Claude) sebelum masuk ke Firestore "bank_soal".
//
// MASALAH YANG DISELESAIKAN FILE INI:
//
// 1. AI vision (Gemini dkk) hampir selalu menulis LaTeX dengan
//    backslash TUNGGAL di dalam JSON string, contoh:
//        "teksSoal": "$\vec{b}$"
//    Backslash tunggal itu TIDAK VALID untuk JSON (JSON cuma
//    kenal \", \\, \/, \b, \f, \n, \r, \t, \uXXXX). Begitu
//    JSON.parse() ketemu \v, \b(egin), \a(lpha), dst yang bukan
//    escape resmi -> GAGAL TOTAL, seluruh file tidak terbaca.
//
// 2. AI kadang menulis tanda kutip ganda ("...") di DALAM isi
//    soal (misal soal logika: Ingkaran pernyataan "Jika...")
//    tanpa di-escape -> JSON juga pecah di titik itu.
//
// 3. Bentuk field per soal suka berubah-ubah tiap kali di-scan
//    (opsiJawaban kadang array of string, kadang array of
//    object) -> perlu dinormalisasi ke satu bentuk baku
//    (lihat KONTRAK-JSON-BANK-SOAL.md).
//
// STRATEGI:
//   Tahap 1 (sanitizeRawJsonText)  : perbaiki teks mentah supaya
//                                    valid sebagai JSON.
//   Tahap 2 (tryParseJson)         : parse, dengan fallback
//                                    "salvage" kalau masih gagal.
//   Tahap 3 (validateAndNormalize) : cocokkan tiap soal ke
//                                    kontrak 12 field, perbaiki
//                                    bentuk yang menyimpang.
// ============================================================


/* ============================================================
   KONSTANTA KONTRAK
   (harus SAMA PERSIS dengan KONTRAK-JSON-BANK-SOAL.md)
============================================================ */

const TIPE_ENUM = [
    'pg_sederhana',
    'pg_kompleks',
    'benar_salah',
    // 🔥 2026-11-03 (verifikasi impor TKA gel. 2): pg_kategori dulu TIDAK
    // ada di enum sehingga impor sah ber-tipe pg_kategori (tabel kategori
    // custom: Cukup/Tidak Cukup, Sejajar/Berpotongan) di-default paksa ke
    // pg_sederhana dan tabelnya lenyap. Renderer & skoring sudah lama
    // mendukung tipe ini (TryOutView, skorSoalTryOut, keranjangTryOut).
    'pg_kategori',
    'isian_singkat',
    'menjodohkan',
    // 🔥 BARU (2026-10-04): esai/uraian -- siswa mengetik atau memotret
    // jawaban; penilaian manual oleh admin (skala 0-100 per soal).
    'esai',
  ];
  
  const FIELD_WAJIB = [
    'nomor', 'tipe', 'teksSoal', 'opsiJawaban', 'pernyataan',
    'tabelBenarSalah', 'pasangan', 'kunciJawaban', 'gambar',
    'topik', 'subtopik', 'topikBaru',
  ];
  
  // Karakter escape yang SAH menurut spesifikasi JSON (RFC 8259)
  const VALID_JSON_ESCAPES = new Set(['"', '\\', '/', 'b', 'f', 'n', 'r', 't', 'u']);
  
  // ── Masalah tersembunyi ──
  // Huruf b, f, n, r, t KEBETULAN valid sebagai escape kontrol JSON
  // (\b=backspace, \f=form-feed, \n=newline, \r=carriage-return,
  // \t=tab) -- TAPI huruf-huruf itu juga awalan banyak perintah
  // LaTeX: \begin, \bar, \big, \binom, \frac, \forall, \nabla, \ne,
  // \neq, \rightarrow, \rho, \tan, \tau, \theta, \times, \text, dst.
  //
  // Kalau dibiarkan "valid" begitu saja, JSON.parse TIDAK error --
  // tapi diam-diam memakan \b/\f/\n/\r/\t jadi karakter kontrol asli
  // lalu membuang huruf-huruf LaTeX sesudahnya. Hasilnya: LaTeX rusak
  // TANPA ada error yang kelihatan sama sekali (lebih bahaya dari
  // error, karena tidak ketahuan sampai dirender).
  //
  // Solusi: kalau ketemu \b \f \n \r \t, intip huruf-huruf sesudahnya.
  // Kalau cocok awalan salah satu perintah LaTeX umum di bawah -> ini
  // LaTeX yang harus diperbaiki (gandakan backslash), BUKAN kontrol
  // karakter asli.
  const LATEX_HINTS_PER_HURUF = {
    b: ['begin', 'bar', 'big', 'bigl', 'bigr', 'bigcap', 'bigcup', 'binom', 'boldsymbol', 'bullet', 'backslash', 'beta'],
    f: ['frac', 'forall', 'flat', 'phi'],
    n: ['nabla', 'ne', 'neq', 'notin', 'nonumber', 'nolimits', 'nu'],
    r: ['rightarrow', 'rho', 'rangle', 'right'],
    t: ['tan', 'tau', 'theta', 'times', 'text', 'tfrac', 'to', 'tilde', 'top', 'triangle', 'tbinom'],
  };
  
  function lihatKataSetelah(text, pos) {
    // Ambil rentetan huruf kecil setelah posisi tertentu (buat dicocokkan
    // ke daftar perintah LaTeX di atas)
    let j = pos;
    let word = '';
    while (j < text.length && /[a-zA-Z]/.test(text[j]) && word.length < 15) {
      word += text[j];
      j++;
    }
    return word.toLowerCase();
  }
  
  function isEscapeBenarBenarKontrolKarakter(huruf, text, posSetelahHuruf) {
    const daftarLatex = LATEX_HINTS_PER_HURUF[huruf];
    if (!daftarLatex) return true; // huruf lain (", \\, /) selalu sah, tidak ambigu
  
    // PENTING: huruf ambigu (b/f/n/r/t) itu sendiri adalah huruf PERTAMA
    // dari perintah LaTeX yang mau dicocokkan (\begin, \frac, dst) --
    // harus digabung ke depan kata, bukan cuma huruf sesudahnya saja.
    // Contoh: escape "\b" + sisa "egin" -> kata yang dicocokkan "begin".
    const kataSesudah = huruf + lihatKataSetelah(text, posSetelahHuruf);
    const kemungkinanLatex = daftarLatex.some((cmd) => kataSesudah.startsWith(cmd));
  
    // Kalau cocok pola perintah LaTeX -> ANGGAP INI BUKAN kontrol karakter asli
    return !kemungkinanLatex;
  }
  
  
  /* ============================================================
     TAHAP 1 — SANITIZE TEKS MENTAH
  ============================================================ */
  
  /**
   * Membersihkan teks mentah hasil AI supaya valid sebagai JSON,
   * TANPA merusak konten LaTeX di dalamnya.
   *
   * Cara kerja: jalan karakter demi karakter, HANYA mengoreksi
   * saat posisi kita sedang "di dalam string literal" JSON.
   * Di luar string (tanda kurung, koma, dsb) tidak disentuh sama
   * sekali supaya struktur JSON asli tetap utuh.
   */
  function sanitizeRawJsonText(raw) {
    if (typeof raw !== 'string') return '';
  
    // (a) buang code fence markdown kalau AI masih nyelipin
    let text = raw
      .replace(/^\uFEFF/, '')                 // BOM kalau ada
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();
  
    let out = '';
    let inStr = false;     // sedang di dalam string literal JSON?
    const n = text.length;
  
    for (let i = 0; i < n; i++) {
      const ch = text[i];
  
      if (!inStr) {
        // Belum masuk string. Tanda kutip pembuka?
        if (ch === '"') {
          inStr = true;
        }
        out += ch;
        continue;
      }
  
      // ── Sedang di dalam string literal ──
  
      if (ch === '\\') {
        const next = text[i + 1];
  
        if (next === undefined) {
          // backslash di ujung teks (kasus aneh) -> escape jadi ganda
          out += '\\\\';
          continue;
        }
  
        if (next === 'u') {
          // \uXXXX cuma sah kalau 4 digit hex PERSIS mengikutinya.
          // Kalau bukan (misal "\upsilon") -> ini LaTeX, bukan unicode escape.
          const empatKarakter = text.slice(i + 2, i + 6);
          const unicodeValid = /^[0-9a-fA-F]{4}$/.test(empatKarakter);
          if (unicodeValid) {
            out += ch + next; // biarkan, nanti \uXXXX ikut disalin apa adanya
            i += 1;
            continue;
          }
          // bukan unicode escape asli -> gandakan backslash
          out += '\\\\' + next;
          i += 1;
          continue;
        }
  
        if (VALID_JSON_ESCAPES.has(next)) {
          // Huruf b/f/n/r/t ambigu -- cek dulu apa beneran kontrol
          // karakter, atau sebenarnya awalan perintah LaTeX (\begin,
          // \frac, \neq, \rightarrow, \tan, dst).
          const beneranKontrolKarakter = isEscapeBenarBenarKontrolKarakter(next, text, i + 2);
  
          if (beneranKontrolKarakter) {
            // \n \t dst asli (misal newline pemisah baris tabel) -> biarkan
            out += ch + next;
            i += 1;
            continue;
          }
          // Ternyata LaTeX (\begin, \frac, dst) -> gandakan backslash
          out += '\\\\' + next;
          i += 1;
          continue;
        }
  
        // Escape TIDAK sah untuk JSON (\v, \a, \e, dst dari LaTeX)
        // -> gandakan backslash-nya, biarkan huruf sesudahnya normal.
        // Contoh: \vec  ->  \\vec   (jadi literal backslash + "vec")
        out += '\\\\' + next;
        i += 1;
        continue;
      }
  
      if (ch === '"') {
        // Ketemu tanda kutip saat masih dianggap "di dalam string".
        // Perlu tebak: ini PENUTUP string, atau kutip isi soal yang
        // lupa di-escape AI (misal: Ingkaran pernyataan "Jika...")?
        //
        // Heuristik: intip karakter berikutnya (lewati spasi/enter).
        // Kalau berikutnya salah satu dari  : , } ]  atau akhir teks
        // -> ini penutup string yang sah.
        // Selain itu -> anggap kutip isi konten, escape otomatis.
        let j = i + 1;
        while (j < n && /\s/.test(text[j])) j++;
        const after = text[j];
  
        const isClosingQuote =
          after === undefined ||
          after === ',' || after === '}' || after === ']' || after === ':';
  
        if (isClosingQuote) {
          inStr = false;
          out += ch;
        } else {
          out += '\\"';   // kutip isi konten -> escape
        }
        continue;
      }
  
      // Karakter biasa di dalam string
      out += ch;
    }
  
    return out;
  }
  
  
  /* ============================================================
     TAHAP 2 — PARSE DENGAN FALLBACK SALVAGE
  ============================================================ */
  
  /**
   * Coba selamatkan array JSON yang terpotong di tengah jalan
   * (misal AI kehabisan token). Ambil objek-objek yang SUDAH utuh
   * saja, buang sisa yang setengah jadi.
   */
  function salvagePartialJsonArray(text) {
    const start = text.indexOf('[');
    if (start === -1) return [];
  
    let depth = 0, inStr = false, esc = false, lastGoodEnd = -1;
  
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inStr) {
        if (esc) { esc = false; }
        else if (ch === '\\') { esc = true; }
        else if (ch === '"') { inStr = false; }
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') {
        depth--;
        if (depth === 1 && ch === '}') lastGoodEnd = i;
      }
    }
  
    if (lastGoodEnd === -1) return [];
    try {
      const parsed = JSON.parse(text.slice(start, lastGoodEnd + 1) + ']');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  
  /**
   * Parse teks mentah AI jadi array soal, dengan 3 lapis usaha:
   *   1. Coba parse langsung (siapa tahu sudah valid)
   *   2. Sanitize dulu (perbaiki backslash & kutip), lalu parse
   *   3. Kalau masih gagal, coba salvage sebagian yang utuh
   *
   * Return: { success, questions, repaired, salvaged, error }
   */
  function tryParseJson(rawText) {
    // 🔥 FIX BUG URUTAN (2026-10-01, ketahuan saat mengonversi file owner):
    // dulu percobaan pertama parse TEKS MENTAH langsung. Masalahnya backslash
    // tunggal LaTeX (\frac, \begin, \neq) adalah escape JSON yang SAH
    // (\f=form-feed, \b=backspace, \n=newline), jadi parse mentah
    // "BERHASIL" sambil diam-diam mengubah \frac jadi form-feed + "rac".
    // Logika perbaikan LaTeX di sanitizeRawJsonText tidak pernah tercapai
    // karena hanya dijalankan saat percobaan pertama MELEMPAR -- persis
    // bahaya "tanpa error yang kelihatan" yang ditulis di kepala berkas ini.
    //
    // Sekarang sanitize jalan DULU. Ini aman untuk JSON yang sudah bersih:
    // backslash ganda dan escape sah lolos tanpa perubahan (idempoten),
    // sehingga hanya teks yang memang bermasalah yang berubah.
    const cleaned = sanitizeRawJsonText(rawText);
    const repaired = cleaned !== String(rawText || '').trim();

    // Percobaan 1: parse hasil sanitize
    try {
      const parsed = JSON.parse(cleaned);
      return {
        success: true,
        questions: Array.isArray(parsed) ? parsed : [parsed],
        repaired,
        salvaged: false,
        error: null,
      };
    } catch {
      // lanjut ke percobaan salvage
    }

    // Percobaan 2: salvage sebagian soal yang utuh
    const salvaged = salvagePartialJsonArray(cleaned);
    if (salvaged.length > 0) {
      return {
        success: true,
        questions: salvaged,
        repaired: true,
        salvaged: true,
        error: `Sebagian soal terselamatkan (${salvaged.length} soal).`,
      };
    }
    return {
      success: false,
      questions: [],
      repaired: true,
      salvaged: false,
      error: 'JSON tidak valid bahkan setelah sanitize; tidak ada soal yang bisa diselamatkan.',
    };
  }
  
  
  /* ============================================================
     TAHAP 3 — VALIDASI & NORMALISASI KE KONTRAK
  ============================================================ */
  
  /**
   * Pastikan opsiJawaban SELALU array of string, apapun bentuk
   * asal dari AI (kadang array of object {key,text}, kadang
   * string bernomor "A. Jakarta", dsb).
   */
  function normalizeOpsiJawaban(val) {
    if (!Array.isArray(val)) return [];
    return val.map((item) => {
      // 🔥 2026-10-09: glif penanda kunci (☑/☐) di awal teks dilepas di
      // PINTU MASUK -- sumber dokumen suka menandai kunci dengan kotak
      // tercentang dan dulu itu lolos sampai lembar siswa (kebocoran
      // kunci). Lihat bersihkanGlifKunci.js.
      if (typeof item === 'string') return bersihkanTeksOpsi(item);
      if (item && typeof item === 'object') {
        return bersihkanTeksOpsi(String(item.text ?? item.opsi ?? item.value ?? JSON.stringify(item)));
      }
      return bersihkanTeksOpsi(String(item ?? ''));
    });
  }
  
  function normalizeTabelBenarSalah(val) {
    if (!Array.isArray(val)) return [];
    return val.map((item) => {
      // Semua dialek kunci dibaca (kunci/jawaban/value, boolean, 'benar',
      // 'B', 'true', ...) lewat SATU fungsi pembaku yang sama dengan
      // skoring & renderer. Kategori custom (mis. 'Proses'/'Manfaat')
      // dipertahankan apa adanya -- dulu dipaksa '' dan lenyap.
      const mentah = item?.kunci ?? item?.jawaban ?? item?.value ?? '';
      const baku = typeof mentah === 'boolean'
        ? (mentah ? 'benar' : 'salah')
        : bakuKategoriBenarSalah(mentah);
      return {
        pernyataan: String(item?.pernyataan ?? item?.text ?? ''),
        kunci: baku,
      };
    });
  }
  
  function normalizePasangan(val) {
    if (!Array.isArray(val)) return [];
    return val.map((item) => ({
      kiri: String(item?.kiri ?? ''),
      kanan: String(item?.kanan ?? ''),
    }));
  }
  
  function normalizeGambar(val) {
    if (!Array.isArray(val)) return [];
    return val.map((item) => {
      // 🔥 FIX BUG (2026-10-01): field `url` DIBUANG oleh normalizer ini,
      // padahal MesinBankSoalPage membangun `gambarUrls` persis dari
      // `gambar[].url` dan TryOutView merender soal BERDASARKAN gambarUrls.
      // Akibatnya gambar yang disertakan JSON impor lenyap di tengah jalan
      // dan siswa melihat soal tanpa gambarnya. url kini dipertahankan;
      // entri berupa string polos dianggap url langsung.
      if (typeof item === 'string') {
        return { id: '', deskripsi: '', url: item };
      }
      return {
        id: String(item?.id ?? ''),
        deskripsi: String(item?.deskripsi ?? item?.description ?? ''),
        url: String(item?.url ?? ''),
      };
    });
  }
  
  /**
   * Validasi + normalisasi SATU objek soal ke bentuk kontrak baku.
   * Tidak pernah menolak soal secara diam-diam -- kalau ada yang
   * janggal, dicatat di `warnings` supaya admin bisa cek manual,
   * tapi soal tetap dikembalikan (mengoreksi otomatis kalau bisa).
   */
  function validateQuestion(raw, index) {
    const warnings = [];
    const q = raw && typeof raw === 'object' ? raw : {};
  
    // --- nomor ---
    let nomor = Number(q.nomor);
    if (!Number.isFinite(nomor)) {
      warnings.push(`nomor tidak valid/hilang, diisi urutan ke-${index + 1}`);
      nomor = index + 1;
    }
  
    // --- tipe ---
    let tipe = String(q.tipe || '').trim();
    // 🔥 JEMBATAN (2026-10-05): pipeline HTML Master memakai kata 'uraian'
    // (lihat prompt di ImportHasilScanPage), sedangkan kontrak JSON &
    // fitur penilaian manual memakai 'esai'. Keduanya SATU tipe yang sama:
    // jawaban bebas yang dinilai manusia. Disamakan di pintu masuk supaya
    // tidak ada lagi soal yang jatuh ke pg_sederhana tanpa opsi.
    if (tipe === 'uraian') tipe = 'esai';
    if (!TIPE_ENUM.includes(tipe)) {
      warnings.push(`tipe "${q.tipe}" tidak dikenal, di-default ke "pg_sederhana"`);
      tipe = 'pg_sederhana';
    }
    // Deteksi otomatis soal Benar/Salah & PG Kompleks (pilih lebih dari satu) yang salah diberi tipe pg_sederhana saat impor
    if (tipe === 'pg_sederhana') {
      const tipeDeteksi = deteksiTipeSoalKanonik({ ...q, tipe });
      if (tipeDeteksi === 'benar_salah' || tipeDeteksi === 'pg_kategori' || tipeDeteksi === 'pg_kompleks') {
        tipe = tipeDeteksi;
      }
    }
  
    // --- teksSoal (kurung himpunan polos diperbaiki otomatis) ---
    const teksSoal = perbaikiKurungHimpunanLatex(String(q.teksSoal ?? q.teks_soal ?? '').trim());
    if (!teksSoal) warnings.push('teksSoal kosong');
  
    // --- field per tipe (dinormalisasi semua, dikosongkan sesuai tipe) ---
    const opsiJawaban = normalizeOpsiJawaban(q.opsiJawaban ?? q.opsi_jawaban)
      .map(perbaikiKurungHimpunanLatex);
    const pernyataan = Array.isArray(q.pernyataan)
      ? q.pernyataan.map((x) => perbaikiKurungHimpunanLatex(String(x))) : [];
    const tabelBenarSalah = normalizeTabelBenarSalah(q.tabelBenarSalah ?? q.tabel_benar_salah)
      .map((r) => ({ ...r, pernyataan: perbaikiKurungHimpunanLatex(r.pernyataan) }));
    const pasangan = normalizePasangan(q.pasangan)
      .map((r) => ({ ...r, kiri: perbaikiKurungHimpunanLatex(r.kiri), kanan: perbaikiKurungHimpunanLatex(r.kanan) }));
    const gambar = normalizeGambar(q.gambar);
  
    // --- validasi silang: field wajib per tipe harus terisi ---
    // 🔥 2026-11-04 (lanjutan v1.6.8): syarat opsiJawaban kosong hanya milik
    // pg_sederhana. pg_kompleks SAH berbekal pernyataan SAJA (checkbox
    // pernyataan) sehingga kondisi lama ini jadi derau yang menutupi warning
    // asli pada impor Fisika/Kimia Gelombang 2.
    if (tipe === 'pg_sederhana' && opsiJawaban.length === 0) {
      warnings.push(`tipe "${tipe}" seharusnya punya opsiJawaban, tapi kosong`);
    }
    // 🔥 2026-11-03: permukaan centang pg_kompleks sah dari `opsiJawaban`
    // ATAU `pernyataan` (renderer & cetak membaca keduanya lewat
    // opsiPgKompleks). Warning lama menuntut pernyataan saja sehingga soal
    // ber-opsi (bentuk mayoritas data produksi) lahir "tidak valid".
    if (tipe === 'pg_kompleks' && pernyataan.length === 0 && opsiJawaban.length === 0) {
      warnings.push('tipe "pg_kompleks" seharusnya punya pernyataan atau opsiJawaban, tapi keduanya kosong');
    }
    if ((tipe === 'benar_salah' || tipe === 'pg_kategori') && tabelBenarSalah.length === 0) {
      warnings.push(`tipe "${tipe}" seharusnya punya tabelBenarSalah, tapi kosong`);
    }
    // 🔥 BARU (audit keluhan siswa 2026-10-05): baris benar/salah TANPA kunci
    // adalah cacat impor yang dulu lolos diam-diam dan membuat soal selalu
    // bernilai 0 apapun jawaban siswa (194 soal produksi terkena). Sekarang
    // diperingatkan keras di preview impor supaya admin memperbaikinya
    // SEBELUM masuk bank soal.
    if ((tipe === 'benar_salah' || tipe === 'pg_kategori') && tabelBenarSalah.length > 0) {
      const barisTanpaKunci = tabelBenarSalah.filter((r) => !String(r.kunci || '').trim()).length;
      if (barisTanpaKunci > 0) {
        warnings.push(
          `benar_salah: ${barisTanpaKunci} baris TANPA kunci jawaban -- `
          + 'baris itu tidak akan dinilai, dan kalau semua baris tanpa kunci '
          + 'soal dikeluarkan dari penilaian total. Lengkapi kunci per baris '
          + 'sebelum disimpan.',
        );
      }
    }
    if (tipe === 'menjodohkan' && pasangan.length === 0) {
      warnings.push('tipe "menjodohkan" seharusnya punya pasangan, tapi kosong');
    }
  
    // --- placeholder gambar {{GAMBAR_n}} harus punya pasangan ---
    // 🔥 FIX (2026-10-11): pemeriksaan ini BUTA terhadap jalur impor HTML
    // Gemini. dokumenDariButir() menulis `gambar: []` (kosong) dan menyimpan
    // URL di `gambarUrls` + `gambarMeta`, sehingga `gambarIds` selalu [] dan
    // SETIAP placeholder memicu warning palsu -- pagarnya berubah jadi derau
    // yang menutupi warning asli. Yang diperiksa juga hanya `teksSoal`:
    // placeholder di PEMBAHASAN dan `gambarRefs` di OPSI tidak pernah
    // divalidasi, padahal justru di sana cacat senyap bersembunyi (gambar
    // pembahasan hilang, gambar nyasar satu posisi).
    const urlsGambar = Array.isArray(q.gambarUrls) ? q.gambarUrls.filter(Boolean) : [];
    const jumlahGambar = Math.max(gambar.length, urlsGambar.length);
    const pakaiId = gambar.some((g) => g.id);

    const periksaPlaceholder = (teks, asal) => {
      for (const m of String(teks ?? '').matchAll(/\{\{GAMBAR_(\d+)\}\}/g)) {
        const n = Number(m[1]);
        // Berkas lama menamai gambarnya (id 'GAMBAR_1'); jalur baru menyimpan
        // URL berurutan sehingga acuannya JUMLAH gambar, bukan id.
        const sah = pakaiId ? gambar.some((g) => g.id === m[1]) : (n >= 1 && n <= jumlahGambar);
        if (!sah) {
          warnings.push(`placeholder {{GAMBAR_${n}}} ada di ${asal} tapi tidak ada di field gambar (tersedia ${jumlahGambar})`);
        }
      }
    };
    periksaPlaceholder(teksSoal, 'teksSoal');
    periksaPlaceholder(q.pembahasan, 'pembahasan');

    // gambarRefs milik opsi menunjuk gambarUrls secara 1-based; referensi
    // keluar rentang = opsi tampil tanpa gambar (grafik pilihan lenyap).
    (Array.isArray(q.opsiJawaban) ? q.opsiJawaban : []).forEach((o, i) => {
      if (!o || typeof o !== 'object' || !Array.isArray(o.gambarRefs)) return;
      for (const r of o.gambarRefs) {
        const n = Number(r);
        if (!(n >= 1 && n <= jumlahGambar)) {
          warnings.push(`opsi ke-${i + 1} menunjuk gambarRefs ${r} tapi hanya ada ${jumlahGambar} gambar`);
        }
      }
    });
  
    // 🔥 PAGAR TIPOGRAFI & KEBERSIHAN TEKS (insiden lapangan 2026-11-03):
    // siswa pernah membaca soal berantakan karena tiga kelas cacat lolos
    // impor: (1) markdown mentah `**tebal**` tercetak apa adanya, (2) pecahan
    // garis miring di dalam pangkat (naskah cetak memakai pecahan bertumpuk
    // \frac, versi miring terbaca aneh di layar), (3) simbol operasi seperti
    // bintang yang lupa dibungkus $...$ sehingga tercetak sebagai teks
    // mentah. Ketiganya kini diperingatkan di pintu masuk supaya admin/
    // pipeline menolak SEBELUM soal menyentuh bank maupun paket tryout.
    const semuaTeksButir = [
      teksSoal,
      String(q.pembahasan ?? ''),
      ...opsiJawaban,
      ...pernyataan,
      ...tabelBenarSalah.map((r) => r.pernyataan),
      ...pasangan.map((r) => `${r.kiri} ${r.kanan}`),
    ];
    for (const t of semuaTeksButir) {
      const s = String(t);
      if (/\*\*/.test(s)) {
        const i = s.indexOf('**');
        warnings.push(`markdown ** mentah tercetak ke siswa: "...${s.slice(Math.max(0, i - 20), i + 25)}..."`);
        break;
      }
    }
    for (const t of semuaTeksButir) {
      const s = String(t);
      const miring = s.match(/\^\{?[^}\s$]*\d+\/\d+/);
      if (miring) {
        warnings.push(`pangkat pecahan garis miring "${miring[0]}" (naskah memakai pecahan bertumpuk \\frac)`);
        break;
      }
      const luarMatematika = s.split(/\$[^$\n]+\$/).join(' ');
      if (luarMatematika.includes('*')) {
        warnings.push('bintang * di luar rumus $...$ (bungkus sebagai matematika atau ganti dengan kata)');
        break;
      }
    }

    // --- kunciJawaban ---
    const kunciJawaban = String(q.kunciJawaban ?? q.kunci_jawaban ?? '').trim();
  
    // --- topik/subtopik ---
    // 🔥 BARU: esai tanpa kunciJawaban berarti admin menilai tanpa
    // rujukan/rubrik dari pembuat soal. Tidak ditolak (esai sah tanpa
    // kunci), tapi diperingatkan supaya kelihatan sebelum diterbitkan.
    if (tipe === 'esai' && !String(q.kunciJawaban ?? q.kunci_jawaban ?? '').trim()) {
      warnings.push('esai tanpa kunciJawaban (jawaban rujukan/rubrik) -- penilaian manual tanpa patokan');
    }

    const topik = String(q.topik ?? '').trim();
    const subtopik = String(q.subtopik ?? '').trim();
    const topikBaru = Boolean(q.topikBaru);
    if (!topik) warnings.push('topik kosong');
  
    // 🔥 BARU (paten 2026-10-06): pembahasan ikut kontrak. Sebelumnya field
    // ini DIBUANG diam-diam di sini, sehingga walau AI mengirim penjelasan,
    // bank soal tetap buta pembahasan -- persis cacat yang owner keluhkan
    // pada keluaran Gemini. Opsional untuk berkas lama (tidak warning agar
    // impor lama tidak berubah status); WAJIB ditegakkan oleh prompt paten
    // di jalur Gemini/scan, bukan oleh sanitizer ini.
    const pembahasan = String(q.pembahasan ?? '').trim();
    const pembahasanAsal =
      (q.pembahasan_asal === 'penalaran' || q.pembahasanAsal === 'penalaran') ? 'penalaran' : 'tercetak';

    // 🔥 TAKSONOMI KURIKULUM MERDEKA (paten 2026-10-07): field klasifikasi
    // yang diakui Gemini ikut kontrak secara ADITIF -- berkas lama tanpa
    // field ini tetap lolos tanpa warning.
    const kurikulum = String(q.kurikulum ?? '').trim();
    const fase = String(q.fase ?? '').trim();
    const elemen = String(q.elemen ?? '').trim();
    const capaian = String(q.capaian ?? '').trim();

    const normalized = {
      nomor, tipe, teksSoal,
      opsiJawaban, pernyataan, tabelBenarSalah, pasangan,
      kunciJawaban, gambar,
      topik, subtopik, topikBaru,
      pembahasan, pembahasanAsal,
      kurikulum, fase, elemen, capaian,
    };
  
    return {
      valid: warnings.length === 0,
      warnings,
      normalized,
    };
  }
  
  /**
   * Validasi + normalisasi SELURUH array soal.
   * Return: { total, bersih, perluDicek, hasil: [...] }
   * `hasil` berisi SEMUA soal (baik bersih maupun yang ada warning)
   * -- tidak ada yang dibuang diam-diam.
   */
  function validateAndNormalizeBatch(rawArray) {
    const arr = Array.isArray(rawArray) ? rawArray : [];
    const hasil = arr.map((item, idx) => {
      const { valid, warnings, normalized } = validateQuestion(item, idx);
      return { ...normalized, __valid: valid, __warnings: warnings };
    });
  
    return {
      total: hasil.length,
      bersih: hasil.filter(h => h.__valid).length,
      perluDicek: hasil.filter(h => !h.__valid).length,
      hasil,
    };
  }
  
  
  /* ============================================================
     ORKESTRATOR — dipanggil dari UI import
  ============================================================ */
  
  /**
   * Titik masuk utama. Dipanggil dengan teks mentah hasil copy-
   * paste dari AI (Gemini/ChatGPT/Claude).
   */
  function parseAndValidateBankSoalJson(rawText) {
    const parseResult = tryParseJson(rawText);
  
    if (!parseResult.success) {
      return {
        success: false,
        stage: 'parse',
        error: parseResult.error,
        report: null,
      };
    }
  
    const report = validateAndNormalizeBatch(parseResult.questions);
  
    return {
      success: true,
      stage: 'validated',
      repaired: parseResult.repaired,
      salvaged: parseResult.salvaged,
      parseWarning: parseResult.error,   // ada isinya kalau salvaged=true
      report,
    };
  }
  
  
  export {
    TIPE_ENUM,
    FIELD_WAJIB,
    sanitizeRawJsonText,
    tryParseJson,
    salvagePartialJsonArray,
    validateQuestion,
    validateAndNormalizeBatch,
    parseAndValidateBankSoalJson,
  };