// src/utils/segmenMatematika.js
// ============================================================
// SATU SUMBER KEBENARAN pemecahan segmen matematika dalam teks.
//
// 🔥 KENAPA ADA (audit owner 2026-10-23: "pastikan tampilan soal asli dan
// rapi sampai di cetak, try out, dll semuanya"). Sebelumnya ada EMPAT
// pemecah berbeda dengan perilaku berbeda:
//
//   naskahSoal.js (CETAK)     : TIDAK mengenal \(..\) / \[..\] -> mentah di kertas
//   RenderMath.jsx (try out)  : titik tak melewati \n -> $$ multiline mentah di layar
//   MathText.jsx (belajar)    : tanpa guarda "$ " -> dolar biasa bisa tertelan
//   renderLatexHtml.js (buku) : paling lengkap, tapi kebijakan ukuran beda
//
// Akibatnya dokumen yang sama tampil beda di empat permukaan: pecahan
// kecil-gepeng di layar tapi sebesar buku di kertas; delimiter tertentu
// mentah di satu permukaan dan rapi di permukaan lain. Owner meminta
// bentuk yang ASLI & RAPI KONSISTEN sampai cetak/try out -- karenanya
// pemecahan dan kebijakan ukuran dirangkum di sini dan dipakai bersama.
//
// KEBIJAKAN UKURAN (keluhan guru matematika 2026-10-09, dulu hanya berlaku
// di cetak): pecahan/akar/konstruk bertingkat yang ditulis INLINE dirender
// dengan \displaystyle supaya tampil setinggi buku pelajaran, bukan kecil
// gepeng. Kini berlaku di SEMUA permukaan, jadi layar siswa = kertas.
//
// Uji: tests/segmenMatematika.test.mjs
// ============================================================

/**
 * Empat gaya delimiter yang diakui kontrak impor:
 *   $$...$$  dan \[...\]  -> blok (boleh multiline)
 *   $...$    dan \(...\)  -> inline (satu baris; "$" tanpa penutup BUKAN math)
 */
const RE_SEGMEN = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$(?!\s*\$)[^\n$]+?\$|\\\([^\n]*?\\\))/g;

/** Konstruksi yang di buku pelajaran dicetak bertingkat (tinggi). */
const RE_BERTINGKAT = /\\(frac|dfrac|tfrac|cfrac|sqrt|sum|prod|int|oint|iint|lim|binom|begin\{)/;

/**
 * Normalisasi otomatis rumus matematika:
 * 1. Mengonversi pecahan miring (horizontal) seperti 1/2, 3/4 menjadi pecahan vertikal atas-bawah \frac{1}{2}.
 * 2. Membungkus perintah LaTeX kali (\times) dan bagi (\div) yang tercecer di luar delimiter $...$.
 * 3. Menghindari kesalahan render KaTeX pada simbol perkalian, pembagian, dan tanda minus.
 * 4. Menyembuhkan ekspresi aljabar terpecah & tanda minus unari/pecahan terpisah.
 * @param {string} teks
 * @returns {string}
 */
export function normalisasiTeksMatematika(teks) {
  if (!teks || typeof teks !== 'string') return '';
  let hasil = teks;

  // 0. Petakan glif Symbol/Wingdings font (PUA) ke simbol matematika baku sebelum membersihkan PUA lain (mencegah hilangnya -, ≤, ≥, °, dll.)
  hasil = hasil
    .replace(/\ue072\ue094/g, '1. ')
    .replace(/\ue073\ue094/g, '2. ')
    .replace(/\ue074\ue094/g, '3. ')
    .replace(/\ue075\ue094/g, '4. ')
    .replace(/\ue076\ue094/g, '5. ')
    .replace(/\ue077\ue094/g, '6. ')
    .replace(/\uf02b/g, '+')
    .replace(/\uf02d/g, '-')
    .replace(/\uf03c/g, '<')
    .replace(/\uf03d/g, '=')
    .replace(/\uf03e/g, '>')
    .replace(/\uf0a3/g, '≤')
    .replace(/\uf0b0/g, '°')
    .replace(/\uf0b1/g, '±')
    .replace(/\uf0b3/g, '≥')
    .replace(/\uf0b4/g, '×')
    .replace(/\uf0b7/g, '•')
    .replace(/\uf0b8/g, '÷')
    .replace(/\uf0b9/g, '≠')
    .replace(/\uf0d6/g, '√')
    .replace(/[\uf0ae\uf0e0]/g, '→')
    .replace(/\uf0ab/g, '↔')
    .replace(/[\uE000-\uF8FF]/g, '')
    // Auto-heal tipografi LaTeX yang rusak akibat karakter escape tab/string JS
    // PENTING: gunakan negative lookahead (?![a-zA-Z]) agar \ne, \neq, \nu, \not, \times, \text TIDAK terpotong!
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n(?![a-zA-Z])/g, '\n')
    .replace(/\\t(?![a-zA-Z])/g, ' ')
    .replace(/\t+/g, ' ')
    .replace(/\\t\s*ext\{/g, '\\text{')
    .replace(/\\t\s*extRp/g, '\\text{Rp')
    .replace(/extRp\s*([0-9.,]+)/gi, '\\text{Rp$1}')
    .replace(/(\d+)\s*extcm/gi, '$1\\text{ cm}')
    .replace(/(\d+)\s*extm/gi, '$1\\text{ m}')
    .replace(/(\d+)\s*extkg/gi, '$1\\text{ kg}')
    .replace(/(^|[^\\])\bext\{/g, '$1\\text{')
    .replace(/\\t\s+imes/g, '\\times')
    .replace(/([0-9a-zA-Z\)\}\]])\s+imes\s+([0-9a-zA-Z\(\{\\])/g, '$1 \\times $2')
    .replace(/(?<![\\a-zA-Z])imes\b/g, '\\times');

  // Peta pecahan vulgar unicode (miring) ke pecahan bertingkat tegak
  const PETA_PECAHAN_VULGAR = {
    '½': '1/2',
    '⅓': '1/3',
    '⅔': '2/3',
    '¼': '1/4',
    '¾': '3/4',
    '⅕': '1/5',
    '⅖': '2/5',
    '⅗': '3/5',
    '⅘': '4/5',
    '⅙': '1/6',
    '⅚': '5/6',
    '⅛': '1/8',
    '⅜': '3/8',
    '⅝': '5/8',
    '⅞': '7/8',
  };

  // 1. Amankan seluruh formula matematika resmi ($$...$$, \[...\], \(...\), $...$)
  // ke dalam placeholder terlindungi agar tidak tersentuh regex teks biasa.
  const mathPlaceholders = [];
  hasil = hasil.replace(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$(?!\s*\$)[^\n$]+?\$|\\\([^\n]*?\\\))/g, (m) => {
    let inner = m;
    const isDolar = inner.startsWith('$') && inner.endsWith('$');
    const isDuaDolar = inner.startsWith('$$') && inner.endsWith('$$');
    let raw = isDuaDolar ? inner.slice(2, -2).trim() : (isDolar ? inner.slice(1, -1).trim() : inner);

    // Ganti simbol unicode di dalam rumus LaTeX menjadi perintah KaTeX yang valid
    raw = raw
      .replace(/\\t(?![a-zA-Z])/g, ' ')
      .replace(/\t+/g, ' ')
      .replace(/×/g, '\\times ')
      .replace(/÷/g, '\\div ')
      .replace(/±/g, '\\pm ')
      .replace(/≤/g, '\\le ')
      .replace(/≥/g, '\\ge ')
      .replace(/≠/g, '\\ne ')
      .replace(/≈/g, '\\approx ')
      .replace(/[°◦]C\b/g, '^\\circ\\text{C}')
      .replace(/[°◦]/g, '^\\circ')
      .replace(/[−–]/g, '-');

    // Ubah pecahan miring di dalam math mode menjadi pecahan bertingkat tegak \frac
    for (const [vf, biasa] of Object.entries(PETA_PECAHAN_VULGAR)) {
      if (raw.includes(vf)) {
        const [a, b] = biasa.split('/');
        raw = raw.split(vf).join(`\\frac{${a}}{${b}}`);
      }
    }
    raw = raw.replace(/(?<![a-zA-Z\\{])(\d+)\s*\/\s*(\d+)(?![a-zA-Z}])/g, '\\frac{$1}{$2}');

    // Rapikan spasi setelah minus unari dalam math: "$- 18$" -> "$-18$", "$- 4$" -> "$-4$"
    raw = raw
      .replace(/^-\s+(\d+)/, '-$1')
      .replace(/([=+\-–—(])\s*-\s+(\d+)/g, '$1-$2');

    inner = isDuaDolar ? `$$${raw}$$` : (isDolar ? `$${raw}$` : raw);
    const ph = `___GB_SAFE_MATH_${mathPlaceholders.length}___`;
    mathPlaceholders.push(inner);
    return ph;
  });

  // Helper: simpan formula $...$ yang baru dibuat ke placeholder terlindungi
  // agar aturan regex di bawahnya TIDAK pernah menimpa/menyisipkan $ di dalam $!
  const lindungiMath = (latexFormula) => {
    const ph = `___GB_SAFE_MATH_${mathPlaceholders.length}___`;
    mathPlaceholders.push(latexFormula);
    return ph;
  };
  const bersihIsiMath = (s) =>
    String(s || '')
      .replace(/\s*×\s*/g, ' \\times ')
      .replace(/\s*÷\s*/g, ' \\div ')
      .replace(/\s*±\s*/g, ' \\pm ')
      .replace(/\s*≤\s*/g, ' \\le ')
      .replace(/\s*≥\s*/g, ' \\ge ')
      .replace(/\s*≠\s*/g, ' \\ne ')
      .replace(/\s*≈\s*/g, ' \\approx ')
      .replace(/[−–]/g, '-')
      .replace(/\s{2,}/g, ' ')
      .trim();

  // Konversi pecahan unicode miring di luar math mode menjadi pecahan bertingkat tegak KaTeX ($\frac{a}{b}$)
  for (const [vf, biasa] of Object.entries(PETA_PECAHAN_VULGAR)) {
    if (hasil.includes(vf)) {
      const [pem, peny] = biasa.split('/');
      hasil = hasil.split(vf).join(lindungiMath(`$\\frac{${pem}}{${peny}}$`));
    }
  }

  // Bungkus perintah LaTeX mentah yang tercecer di luar $...$ (mis. \times, \div, \cdot, \frac, \sqrt, dll)
  hasil = hasil.replace(/(\\(?:times|div|cdot|pm|mp|le|ge|ne|neq|approx|infty|degree|circ|alpha|beta|gamma|theta|pi|sqrt|frac|dfrac)\b(?:\{[^{}]*\}\{[^{}]*\}|\{[^{}]*\}|\[[^[\]]*\]\{[^{}]*\}|(?![a-zA-Z]))(?:\s*=\s*[^,\s\n]+)?)/g, (match) => {
    return lindungiMath(`$${bersihIsiMath(match.trim())}$`);
  });

  // Normalisasi tanda minus unicode (−/–) pada angka negatif sebelum derajat agar "-15°C" tidak terpisah tanda minusnya
  hasil = hasil.replace(/(^|[\s(=:,;<>≤≥])\s*[−–]\s*(\d+)/g, '$1-$2');

  // Derajat di luar math: -15°C -> $-15^\circ\text{C}$, 30°C -> $30^\circ\text{C}$, 45° -> $45^\circ$
  hasil = hasil.replace(/(-?\d+)\s*[°◦]\s*C\b/g, (m, g1) => lindungiMath(`$${g1}^\\circ\\text{C}$`));
  hasil = hasil.replace(/(-?\d+)\s*[°◦](?!\w)/g, (m, g1) => lindungiMath(`$${g1}^\\circ$`));

  // Akar di luar math: √16 -> $\sqrt{16}$, √(36 × 2) -> $\sqrt{36 \times 2}$
  hasil = hasil.replace(/√\s*\(([^)]+)\)/g, (m, g1) => lindungiMath(`$\\sqrt{${bersihIsiMath(g1)}}$`));
  hasil = hasil.replace(/√\s*\{([^}]+)\}/g, (m, g1) => lindungiMath(`$\\sqrt{${bersihIsiMath(g1)}}$`));
  hasil = hasil.replace(/√\s*(\d+|[a-zA-Z])\b/g, (m, g1) => lindungiMath(`$\\sqrt{${g1}}$`));
  hasil = hasil.replace(/√/g, () => lindungiMath('$\\sqrt{}$'));

  // Konversi unicode superscript (², ³, ⁴, ⁻⁵, dll) ke format caret sebelum normalisasi eksponen
  const mapSup = {'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9','⁺':'+','⁻':'-'};
  hasil = hasil.replace(/([0-9a-zA-Z\)])([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)/g, (m, base, exp) => {
    const normExp = exp.split('').map(c => mapSup[c] || c).join('');
    return `${base}^(${normExp})`;
  });

  // Notasi Ilmiah di luar math: mis. 7,25 × 10^-4 atau 7.25 x 10^-5
  hasil = hasil.replace(/(\d+(?:[.,]\d+)?)\s*[×x]\s*10\^\(?([0-9\-+]+)\)?/g, (m, g1, g2) => {
    const mantissa = g1.replace(',', '{,}');
    return lindungiMath(`$${mantissa} \\times 10^{${g2}}$`);
  });

  // Pangkat bertingkat dengan tanda kurung: mis. (2^(2))^(3), (a^(m))^(n) -> $(2^{2})^{3}$
  hasil = hasil.replace(/\((-?[0-9a-zA-Z]+)\^\(([^)]+)\)\)\^\(([^)]+)\)/g, (m, g1, g2, g3) => lindungiMath(`$(${g1}^{${g2}})^{${g3}}$`));

  // Pangkat dengan tanda kurung: mis. 4^(-2), 2^(-3), (-2)^4, a^(m+n), cm^(2), m^(3)
  hasil = hasil.replace(/\((-?[0-9a-zA-Z]+)\)\^\(?([0-9a-zA-Z\-+]+)\)?/g, (m, g1, g2) => lindungiMath(`$(${g1})^{${g2}}$`));
  hasil = hasil.replace(/(?<![\w$])([a-zA-Z]+|\d+|\([^\)]+\))\^\(([^\)]+)\)(?![\w$])/g, (m, g1, g2) => {
    if (g1.includes('___GB_SAFE_MATH_')) return m;
    const satuan = /^(?:km|hm|dam|dm|cm|mm|m|ha|cc|kg|g|mg|ml|l|liter)$/i.test(g1) ? `\\text{${g1}}` : g1;
    return lindungiMath(`$${satuan}^{${g2}}$`);
  });

  // Pangkat sederhana di luar math: mis. x^2, x^3, 2^10, 10^-3, cm^2
  hasil = hasil.replace(/(?<![\w$])([a-zA-Z]+|\d+)\^([0-9a-zA-Z\-+]+)(?![\w$])/g, (m, g1, g2) => {
    const satuan = /^(?:km|hm|dam|dm|cm|mm|m|ha|cc|kg|g|mg|ml|l|liter)$/i.test(g1) ? `\\text{${g1}}` : g1;
    return lindungiMath(`$${satuan}^{${g2}}$`);
  });

  // Operasi matematika di luar math (dilindungi agar tidak pernah bersarang):
  hasil = hasil.replace(/÷/g, () => lindungiMath('$\\div$'));
  hasil = hasil.replace(/×/g, () => lindungiMath('$\\times$'));
  hasil = hasil.replace(/±/g, () => lindungiMath('$\\pm$'));
  hasil = hasil.replace(/≤/g, () => lindungiMath('$\\le$'));
  hasil = hasil.replace(/≥/g, () => lindungiMath('$\\ge$'));
  hasil = hasil.replace(/≠/g, () => lindungiMath('$\\ne$'));
  hasil = hasil.replace(/≈/g, () => lindungiMath('$\\approx$'));

  // Normalisasi tanda minus unicode di luar math:
  hasil = hasil.replace(/([0-9a-zA-Z\)\]\}]+)\s*[−–]\s*([0-9a-zA-Z\(\[\{]+)/g, '$1 - $2');
  hasil = hasil.replace(/(^|[\s(=:])\s*[−–]\s*(\d+)/g, '$1-$2');

  // Konversi pecahan miring sederhana (1/2, 3/4, -1/2) menjadi pecahan bertingkat atas-bawah (\frac{1}{2})
  // Mencegah konversi pada tanggal (mis. 16/11/2026) atau url atau tahun ajaran (2025/2026)
  hasil = hasil.replace(/(?<![\d/.:\w])(-\s*[1-9]\d*|[1-9]\d*)\s*\/\s*([1-9]\d*)(?![\d/.:\-\w])/g, (match, pembilangRaw, penyebut) => {
    const pembilang = pembilangRaw.replace(/\s+/g, '');
    const negPrefix = pembilang.startsWith('-') ? '-' : '';
    const numAbs = pembilang.replace(/^-/, '');
    // Jangan konversi tahun (4 digit >= 1900 atau >= 2000, misal 2025/2026)
    if (numAbs.length === 4 && penyebut.length === 4 && (numAbs.startsWith('19') || numAbs.startsWith('20'))) {
      return match;
    }
    if (numAbs.length <= 4 && penyebut.length <= 4) {
      return lindungiMath(`$${negPrefix}\\frac{${numAbs}}{${penyebut}}$`);
    }
    return match;
  });

  // Bungkus perbandingan numerik/persentase dengan < atau > di luar math agar tidak terkorupsi parser HTML
  hasil = hasil.replace(/(?<![\w$<\\-])(-?\d+(?:[.,]\d+)?%?)\s*([<>])\s*(-?\d+(?:[.,]\d+)?%?)(?![\w$>-])/g, (m, a, op, b) => lindungiMath(`$${a} ${op} ${b}$`));

  // Fungsi linear & persamaan di luar math:
  // misal: "f(x) = ax + b", "f(-3) = -18", "2x + y = 14", "x + 2y = 16", "(22x+8)"
  hasil = hasil.replace(/(?<![\w$\\])([fgh]\([0-9a-zA-Z\-+\s]+\)\s*=\s*[-0-9a-zA-Z\s+\-–—^]+?)(?=[,;.!\s)]|$)/g, (match, eq) => {
    if (/\b(dan|atau|adalah|jika|maka|untuk|dengan)\b/i.test(eq)) return match;
    return lindungiMath(`$${eq.trim()}$`);
  });
  hasil = hasil.replace(/(?<![\w$\\])([0-9]*[a-zA-Z]\s*[+\-–—]\s*[0-9]*[a-zA-Z]\s*=\s*[-]?\d+)(?=[,;.!\s)]|$)/g, (m, eq) => lindungiMath(`$${eq}$`));
  hasil = hasil.replace(/(?<![\w$\\])\((\d+[a-zA-Z]\s*[+\-–—]\s*\d+)\)/g, (m, eq) => `(${lindungiMath(`$${eq}$`)})`);

  // Kembalikan placeholder rumus asli
  for (let idx = 0; idx < mathPlaceholders.length; idx++) {
    hasil = hasil.split(`___GB_SAFE_MATH_${idx}___`).join(mathPlaceholders[idx]);
  }

  return hasil;
}

/**
 * Pecah teks menjadi runtutan segmen teks biasa & segmen matematika.
 * @param {string} teks
 * @returns {{jenis: 'teks'|'inline'|'blok', isi: string}[]}
 */
export function pecahSegmenMatematika(teks) {
  const sumber = normalisasiTeksMatematika(String(teks ?? ''));
  const keluar = [];
  let terakhir = 0;
  for (const m of sumber.matchAll(RE_SEGMEN)) {
    if (m.index > terakhir) keluar.push({ jenis: 'teks', isi: sumber.slice(terakhir, m.index) });
    const token = m[0];
    const blok = token.startsWith('$$') || token.startsWith('\\[');
    // Delimiter 2 karakter ($$, \[, \() dilucut 2-2; dolar tunggal 1-1.
    const isi = (token[0] === '$' && token[1] !== '$') ? token.slice(1, -1) : token.slice(2, -2);
    keluar.push({ jenis: blok ? 'blok' : 'inline', isi });
    terakhir = m.index + token.length;
  }
  if (terakhir < sumber.length) keluar.push({ jenis: 'teks', isi: sumber.slice(terakhir) });
  return keluar;
}

/** Apakah teks memuat setidaknya satu segmen matematika? */
export function adaMatematika(teks) {
  return pecahSegmenMatematika(teks).some((s) => s.jenis !== 'teks');
}

/**
 * String sumber untuk KaTeX dari satu segmen, dengan kebijakan ukuran
 * seragam: blok selalu displaystyle; inline memakai displaystyle hanya
 * bila memuat konstruksi bertingkat (supaya teks biasa tetap rapat).
 * @param {{jenis: 'inline'|'blok', isi: string}} segmen
 * @returns {string}
 */
export function sumberKaTeX(segmen) {
  let isi = String(segmen?.isi ?? '').trim();
  // Auto-heal perintah KaTeX yang kehilangan backslash akibat karakter escape
  isi = isi
    .replace(/(^|[^\\])\bext\{/g, '$1\\text{')
    .replace(/(^|[^\\])\bimes\b/g, '$1\\times')
    .replace(/(^|[^\\])\bdiv\b/g, '$1\\div')
    .replace(/(^|[^\\])\bfrac\{/g, '$1\\frac{')
    .replace(/(^|[^\\])\bsqrt\{/g, '$1\\sqrt{');
  if (segmen?.jenis === 'blok') return `\\displaystyle ${isi}`;
  return RE_BERTINGKAT.test(isi) ? `\\displaystyle ${isi}` : isi;
}

export default { normalisasiTeksMatematika, pecahSegmenMatematika, adaMatematika, sumberKaTeX };
