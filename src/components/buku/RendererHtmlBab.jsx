// src/components/buku/RendererHtmlBab.jsx (v14 — gabungan final)
// Menggabungkan SEMUA fitur terbaik v11 (Grid CBT Benar/Salah rapi dengan
// tombol radio bulat per baris + kelas gb-tepat/gb-meleset/gb-kunci) +
// parser kunci Bahasa Indonesia (dari parseSoal.js) + tipografi matematika
// asli (dari matika.js) + fallback baca pilihan dari tabel untuk soal
// multi Bahasa Indonesia tanpa <ul class="pil">.
import { useEffect, useRef } from 'react';
import katexCss from 'katex/dist/katex.min.css?inline';
import { bersihkanHtml } from '../../utils/htmlBersih';
import { catatJawaban } from '../../services/kelasService';
import { parseKunci } from '../../utils/parseSoal';
import { percantikMatika, CSS_MATIKA } from '../../utils/matika';
import { renderLatexHtml } from '../../utils/renderLatexHtml';

const VERSI = 'v14';

const BASE_STYLE = `
  :host{display:block}
  .gb-wrap{font:16px/1.75 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1e293b;background:#f6f7fb;border-radius:16px;padding:10px;overflow:hidden}
  .gb-wrap *{-webkit-tap-highlight-color:transparent}
  .gb-sticky{position:sticky;top:0;z-index:5;background:rgba(246,247,251,.94);backdrop-filter:blur(6px);border-radius:12px;padding:8px 10px;margin-bottom:10px;display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px;font-weight:700;color:#4338ca}
  .gb-chip{background:#eef2ff;border:1px solid #dbe3ff;border-radius:999px;padding:3px 10px;white-space:nowrap}
  .gb-layout{display:block}
  .gb-kolom-soal{margin-top:4px}
  @media (min-width:900px){
    .gb-layout{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:22px;align-items:start}
    .gb-kolom-soal{position:sticky;top:52px;max-height:calc(100vh - 64px);overflow:auto;padding:4px 6px 40px 4px;border-left:1px dashed #d8dcf0}
  }
  .gb-wrap .kartu{box-shadow:0 2px 10px rgba(30,27,75,.06);background:#fff;border-radius:14px;border-left:6px solid #4C6EF5;padding:16px;margin:10px 0}
  .gb-wrap h2.sec{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:18px}
  .gb-wrap h3.sub{color:#5b4b8a;margin:14px 0 6px;font-size:15px}
  .gb-wrap p{font-size:15.5px;line-height:1.8;margin:8px 0}
  .gb-wrap ul.sifat{padding-left:20px;margin:6px 0}
  .gb-wrap ul.sifat li{margin:6px 0;line-height:1.7}
  .gb-wrap .rumus{font-size:20px;padding:14px;border-radius:14px;background:linear-gradient(180deg,#f5f7ff,#eef2ff);border:1px solid #dbe3ff;text-align:center;font-weight:800;margin:8px 0}
  .gb-wrap .m{background:#eef2ff;border:1px solid #dbe3ff;color:#1e293b;padding:2px 7px;border-radius:7px}
  .gb-wrap .soal{border:1px solid #e3e6ef;box-shadow:0 2px 10px rgba(30,27,75,.05);background:#fff;border-radius:14px;padding:14px;margin:12px 0}
  .gb-wrap .soal>p{font-size:15.5px}
  .gb-wrap .pil{list-style:none;margin:8px 0;padding:0}
  .gb-wrap .pil li{padding:12px 14px;font-size:15px;border-radius:12px;margin:7px 0;border:1.5px solid #e6e9f4;background:#fbfcff;transition:background .15s,border-color .15s;cursor:pointer;user-select:none;-webkit-user-select:none}
  .gb-wrap .pil li:hover{border-color:#a5b4fc;background:#eef2ff}
  .gb-wrap .pil li:active{transform:scale(.995)}
  .gb-wrap .pil li label{cursor:pointer;display:block;width:100%;pointer-events:none}
  .gb-wrap .pil li input[type=radio],.gb-wrap .pil li input[type=checkbox]{margin-right:8px;width:18px;height:18px;accent-color:#4C6EF5;pointer-events:none;vertical-align:middle}
  .gb-wrap table.ring td.cen input[type=radio]{width:20px;height:20px;accent-color:#4C6EF5;cursor:pointer}
  .gb-wrap table.ring td.cen{text-align:center;vertical-align:middle;min-width:56px}
  .gb-wrap .soal .gb-cbt-btn{cursor:pointer;min-width:44px;min-height:44px;font-size:16px;font-weight:800}
  .gb-wrap .soal button.gb-btn{cursor:pointer}
  .gb-wrap .pil li svg,.gb-wrap .pil li img{max-height:min(50vh,360px);width:auto;margin:6px auto;display:block}
  .gb-wrap ul.pil.gb-multi li{display:flex;align-items:flex-start}
  .gb-wrap ul.pil.gb-multi li::before{content:"";width:20px;height:20px;border:2px solid #94a3b8;border-radius:6px;flex:0 0 auto;margin:2px 10px 0 0;background:#fff}
  .gb-wrap ul.pil.gb-multi li.gb-dipilih{border-color:#7C3AED;background:#f5f3ff}
  .gb-wrap ul.pil.gb-multi li.gb-dipilih::before{content:"✓";background:#7C3AED;border-color:#7C3AED;color:#fff;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center}
  /* ===== GRID CBT BENAR/SALAH (standar ujian) ===== */
  .gb-cbt{border:1px solid #e3e6ef;border-radius:12px;overflow:hidden;margin:10px 0;background:#fff}
  .gb-cbt-head{display:grid;grid-template-columns:1fr 88px 88px;background:#4C6EF5;color:#fff;font-size:12px;font-weight:800}
  .gb-cbt-head .gb-cbt-text{padding:9px 12px}
  .gb-cbt-head .gb-cbt-opt{padding:9px 4px;text-align:center;border-left:1px solid rgba(255,255,255,.25)}
  .gb-cbt-row{display:grid;grid-template-columns:1fr 88px 88px;border-top:1px solid #eef1f6;align-items:stretch}
  .gb-cbt-row .gb-cbt-text{padding:11px 12px;font-size:14px;line-height:1.6}
  .gb-cbt-row.gb-tepat .gb-cbt-text{background:#f0fdf4}
  .gb-cbt-row.gb-meleset .gb-cbt-text{background:#fef2f2}
  .gb-cbt-opt{display:flex;align-items:center;justify-content:center;border-left:1px solid #eef1f6;padding:6px 0}
  .gb-cbt-btn{width:46px;height:46px;border-radius:50%;border:2px solid #cbd5e1;background:#fff;cursor:pointer;font-weight:800;font-size:12px;color:#64748b;transition:all .12s}
  .gb-cbt-btn:active{transform:scale(.94)}
  .gb-cbt-btn.gb-aktif{border-color:#7C3AED;background:#7C3AED;color:#fff}
  .gb-cbt-btn.gb-kunci{border-color:#16a34a;color:#16a34a;background:#f0fdf4}
  .gb-cbt-btn.gb-kunci.gb-aktif{background:#16a34a;color:#fff}
  .gb-cbt-btn:disabled{cursor:default}
  @media (max-width:640px){
    .gb-cbt-head,.gb-cbt-row{grid-template-columns:1fr 64px 64px}
    .gb-cbt-btn{width:40px;height:40px;font-size:11px}
  }
  .gb-bsbtns{display:flex;gap:6px;margin-top:8px}
  .gb-guru{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}
  .gb-wrap details.kunci{margin:6px 0}
  .gb-wrap details.kunci summary{display:inline-flex;align-items:center;gap:6px;background:#eef2ff;color:#4338ca;border-radius:999px;padding:7px 14px;font-size:12.5px;font-weight:800;list-style:none;cursor:pointer}
  .gb-wrap details.kunci summary::before{content:"▸";font-size:11px}
  .gb-wrap details.kunci[open] summary::before{content:"▾"}
  .gb-wrap details.kunci summary::-webkit-details-marker{display:none}
  .gb-wrap details.kunci.gb-terkunci summary{opacity:.55;cursor:not-allowed}
  .gb-wrap .langkah{counter-reset:lk;list-style:none;padding-left:0;margin:10px 0}
  .gb-wrap .langkah li{counter-increment:lk;position:relative;padding:9px 12px 9px 42px;margin:7px 0;background:#fbfcff;border:1px solid #eef1f6;border-radius:10px;line-height:1.75}
  .gb-wrap .langkah li::before{content:counter(lk);position:absolute;left:10px;top:10px;width:22px;height:22px;border-radius:50%;background:#5b4b8a;color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center}
  .gb-wrap .langkah li.blm{display:none}
  .gb-btn{margin:8px 0 0;padding:10px 14px;border:none;border-radius:10px;background:#7C3AED;color:#fff;font-weight:700;font-size:12px;cursor:pointer}
  .gb-btn.mini{padding:7px 12px;border-radius:999px;font-size:11px;background:#fff;color:#64748b;border:1px solid #e2e8f0;font-weight:700}
  .gb-btn.mini.gb-aktif{background:#7C3AED;color:#fff;border-color:#7C3AED}
  .gb-paham{margin-top:10px;width:100%;background:#f1f5f9;color:#334155}
  .gb-paham.oke{background:#dcfce7;color:#166534;border:1px solid #a7f3d0}
  .gb-toast{position:sticky;bottom:8px;z-index:9;margin:8px auto 0;max-width:420px;background:#4338ca;color:#fff;border-radius:999px;padding:9px 16px;font-size:12px;font-weight:700;text-align:center;box-shadow:0 6px 16px rgba(67,56,202,.35)}
  .gb-wrap table{width:100%;border-collapse:collapse;margin:8px 0;font-size:13.5px}
  .gb-wrap th{background:#4C6EF5;color:#fff;padding:7px 9px;text-align:left}
  .gb-wrap td{border:1px solid #e3e6ef;padding:6px 9px}
  .gb-wrap tr:nth-child(even) td{background:#f8fafc}
  .gb-wrap table.bs-hide{display:none}
  .gb-wrap img,.gb-wrap svg{max-width:100%;height:auto}
  .gb-wrap img{display:block;margin:12px auto;border-radius:10px;max-height:min(70vh,560px);object-fit:contain}
  .gb-wrap svg{max-height:min(70vh,480px);display:block;margin:10px auto}
  .gb-wrap .rujukan img,.gb-wrap .rujukan svg,.gb-wrap .soal img,.gb-wrap .soal svg{max-height:min(75vh,640px)}
  .gb-wrap .rujukan{overflow:auto;-webkit-overflow-scrolling:touch}
  .gb-wrap .fig{max-width:100%;height:auto}
  .gb-wrap .tanya{font-weight:700;margin:12px 0 8px;font-size:15.5px;line-height:1.55;color:#0f172a}
  .gb-wrap .nbadges{display:flex;gap:6px;align-items:center;margin-bottom:8px;flex-wrap:wrap}
  .gb-wrap .no{min-width:26px;height:26px;padding:0 6px;border-radius:8px;background:#5b4b8a;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800}
  .gb-wrap .lvl,.gb-wrap .tipe{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.4px;border-radius:999px;padding:2px 9px}
  .gb-wrap .lvl.mudah{background:#dcfce7;color:#166534}.gb-wrap .lvl.sedang{background:#fef3c7;color:#92400e}.gb-wrap .lvl.sulit{background:#fee2e2;color:#991b1b}
  .gb-wrap .tipe{background:#eef2ff;color:#4338ca}
  .gb-wrap .rujukan{background:#f8fafc;border:1px solid #e2e8f0;border-left:5px solid #4C6EF5;border-radius:12px;padding:12px 14px;margin:8px 0 12px}
  .gb-wrap .rujukan-lab{font-size:11.5px;font-weight:800;letter-spacing:.3px;text-transform:uppercase;color:#4C6EF5;margin:0 0 8px}
  .gb-wrap .naskah{background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:12px 14px;font-size:14.2px;margin:10px 0;line-height:1.75}
  .gb-wrap .hero{background:linear-gradient(135deg,#5b4b8a,#4C6EF5);color:#fff;border-radius:18px;padding:22px 20px;margin-bottom:12px}
  .gb-wrap .hero h1{margin:4px 0 8px;font-size:24px;line-height:1.2}
  .gb-wrap .chips{display:flex;gap:6px;flex-wrap:wrap}
  .gb-wrap .chips span{background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:3px 10px;font-size:11px;font-weight:700}
  .gb-wrap .figslot{border:2px dashed #cbd5e1;border-radius:10px;padding:18px;text-align:center;color:#64748b;font-size:12px;font-weight:700;margin:10px 0}
  .gb-wrap .caption{text-align:center;font-size:11.5px;color:#64748b}
  .gb-wrap .vinc{border-top:1.5px solid currentColor;padding:0 2px;margin-left:1px}
  .gb-wrap .akar{white-space:nowrap}
  .gb-wrap .pec{display:inline-flex;flex-direction:column;align-items:center;vertical-align:middle;line-height:1.05;margin:0 3px}
  .gb-wrap .pec-pemb{padding:0 4px 1px;border-bottom:1.5px solid currentColor;font-size:.82em}
  .gb-wrap .pec-peny{padding:1px 4px 0;font-size:.82em}
  .gb-wrap .gb-katex{max-width:100%}
  .gb-wrap .gb-katex-inline{display:inline-block;vertical-align:middle;margin:0 2px}
  .gb-wrap .gb-katex-block{display:block;overflow-x:auto;overflow-y:hidden;padding:8px 4px;text-align:center}
  .gb-wrap .gb-katex-block .katex-display{margin:.35em 0}
  .gb-wrap .gb-katex-error{color:#b91c1c;background:#fef2f2;border-radius:6px;padding:2px 5px}
  .gb-wrap .gb-book-shell{position:relative;margin:6px auto 18px;perspective:1800px}
  .gb-wrap .gb-book-stage{position:relative;min-height:680px;border-radius:10px 20px 20px 10px;background:#fffdf8;box-shadow:0 22px 55px rgba(30,27,75,.18),inset 18px 0 28px rgba(102,81,50,.06);overflow:hidden;border:1px solid #eadfca}
  .gb-wrap .gb-book-stage::before{content:"";position:absolute;z-index:3;left:0;top:0;bottom:0;width:18px;background:linear-gradient(90deg,rgba(66,47,28,.15),rgba(255,255,255,.1),rgba(66,47,28,.04));pointer-events:none}
  .gb-wrap .gb-book-page{display:none;position:relative;min-height:680px;padding:42px 44px 78px 54px;background:linear-gradient(90deg,#fbf7ee 0,#fffdf8 4%,#fff 22%,#fffdf9 100%);transform-origin:left center;backface-visibility:hidden}
  .gb-wrap .gb-book-page.is-active{display:block}
  .gb-wrap .gb-book-page.is-turning-next{animation:gbTurnNext .24s cubic-bezier(.77,0,.175,1)}
  .gb-wrap .gb-book-page.is-turning-prev{animation:gbTurnPrev .24s cubic-bezier(.77,0,.175,1)}
  .gb-wrap .gb-book-page>.toc,.gb-wrap .gb-book-page>.card,.gb-wrap .gb-book-page>.question,.gb-wrap .gb-book-page>.soal,.gb-wrap .gb-book-page>.summary{margin:0;background:transparent;border:0;box-shadow:none;padding:0}
  .gb-wrap .gb-book-page>.hero{margin:0;min-height:520px;display:flex;flex-direction:column;justify-content:center}
  .gb-wrap .gb-page-folio{position:absolute;left:0;right:0;bottom:24px;text-align:center;color:#9a8f7d;font:700 11px/1 system-ui,sans-serif;letter-spacing:.08em}
  .gb-wrap .gb-page-nav{display:flex;align-items:center;gap:10px;margin:12px auto 0;padding:8px 10px;border-radius:16px;background:#fff;box-shadow:0 8px 24px rgba(30,27,75,.10);border:1px solid #ede8dd;max-width:520px}
  .gb-wrap .gb-page-nav button{min-height:42px;border:0;border-radius:12px;background:#f3f0ff;color:#5b21b6;font-weight:800;cursor:pointer;padding:9px 14px}
  .gb-wrap .gb-page-nav button:disabled{opacity:.35;cursor:not-allowed}
  .gb-wrap .gb-page-nav button:active{transform:scale(.97)}
  .gb-wrap .gb-page-status{flex:1;text-align:center;font:800 12px/1.25 system-ui,sans-serif;color:#645d52}
  .gb-wrap .gb-page-status small{display:block;margin-top:3px;color:#9a8f7d;font-weight:600}
  .gb-wrap .pil li{display:flex;align-items:flex-start;gap:10px}
  .gb-wrap .pil li::before{content:attr(data-label);width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:0 0 auto;background:#f1f0f9;color:#4c1d95;font:800 12px/1 system-ui,sans-serif;border:2px solid transparent}
  .gb-wrap .pil li.gb-dipilih{border-color:#7c3aed;background:#f5f3ff}
  .gb-wrap .pil li.gb-dipilih::before{background:#7c3aed;color:#fff}
  .gb-wrap .gb-cbt-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px}
  .gb-wrap .gb-question-palette{display:flex;align-items:center;gap:6px;flex-wrap:wrap;width:100%;padding-top:7px;border-top:1px solid #e7e3f5}
  .gb-wrap .gb-question-palette strong{font-size:10px;color:#64748b;margin-right:3px;text-transform:uppercase;letter-spacing:.05em}
  .gb-wrap .gb-qnum{width:32px;height:32px;padding:0;border-radius:9px;border:1px solid #d8d2ed;background:#fff;color:#5b21b6;font-weight:900;cursor:pointer}
  .gb-wrap .gb-qnum.is-answered{background:#22c55e;color:#fff;border-color:#22c55e}
  .gb-wrap .gb-qnum.is-doubt{background:#f97316;color:#fff;border-color:#f97316}
  .gb-wrap .gb-ragu{background:#fff7ed;color:#9a3412;border:1px solid #fed7aa}
  .gb-wrap .gb-ragu.gb-aktif{background:#f97316;color:#fff;border-color:#f97316}
  .gb-wrap .langkah-gemilang{position:relative;margin:16px 0;padding:18px;border-radius:18px;background:linear-gradient(135deg,#fff7cc,#fffdf2);border:1px solid #f4d35e;box-shadow:0 8px 22px rgba(183,121,31,.10);color:#334155}
  .gb-wrap .langkah-gemilang::before{content:"★ LANGKAH GEMILANG";display:inline-block;margin-bottom:9px;color:#7c3aed;font:900 11px/1 system-ui,sans-serif;letter-spacing:.08em}
  .gb-wrap .rumus-gemilang{margin:14px 0;padding:16px 18px;border-radius:18px;background:linear-gradient(135deg,#5b21b6,#7c3aed);color:#fff;box-shadow:0 10px 26px rgba(91,33,182,.22)}
  .gb-wrap .rumus-gemilang p,.gb-wrap .rumus-gemilang li,.gb-wrap .rumus-gemilang strong{color:#fff}
  .gb-wrap .rumus-gemilang .langkah li{background:rgba(255,255,255,.96);border-color:rgba(255,255,255,.7);color:#334155}
  .gb-wrap .rumus-gemilang .langkah li::before{background:#4c1d95;color:#fff}
  .gb-wrap .rumus-gemilang .katex{color:#fff}
  .gb-wrap .rumus-gemilang::before{content:"★ RUMUS GEMILANG";display:block;margin-bottom:8px;color:#fde68a;font:900 11px/1 system-ui,sans-serif;letter-spacing:.08em}
  .gb-wrap .teacher-only{display:none}
  .gb-wrap.gb-mode-teacher .teacher-only{display:block}
  .gb-wrap .panduan-guru{margin:16px 0;padding:16px 18px;border-radius:16px;background:#eef6ff;border:1px solid #bfdbfe;border-left:6px solid #2563eb;color:#1e3a8a}
  .gb-wrap .panduan-guru::before{content:"PANDUAN GURU GEMILANG";display:block;margin-bottom:7px;font:900 11px/1 system-ui,sans-serif;letter-spacing:.07em}
  @keyframes gbTurnNext{0%{opacity:1;transform:rotateY(0)}50%{opacity:.38;transform:rotateY(-8deg) translateX(-6px)}100%{opacity:1;transform:rotateY(0)}}
  @keyframes gbTurnPrev{0%{opacity:1;transform:rotateY(0)}50%{opacity:.38;transform:rotateY(8deg) translateX(6px)}100%{opacity:1;transform:rotateY(0)}}
  @media(max-width:700px){
    .gb-wrap{padding:6px 4px;border-radius:12px}
    .gb-wrap .kartu,.gb-wrap .soal{padding:13px 12px}
    .gb-wrap .hero{padding:16px 14px}
    .gb-wrap .hero h1{font-size:19px}
    .gb-wrap .rumus{font-size:16px;padding:11px 10px;overflow-x:auto;-webkit-overflow-scrolling:touch}
    .gb-wrap table{display:block;width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;font-size:12.5px}
    .gb-wrap .gb-book-stage,.gb-wrap .gb-book-page{min-height:66vh}
    .gb-wrap .gb-book-stage::before{width:8px}
    .gb-wrap .gb-book-page{padding:18px 14px 66px 16px}
    .gb-wrap .gb-book-stage{border-radius:10px}
    .gb-wrap .gb-page-nav{position:sticky;bottom:8px;z-index:8;padding:6px 8px}
    .gb-wrap .gb-page-nav button{padding:8px 10px;font-size:12px}
  }
  @media(prefers-reduced-motion:reduce){.gb-wrap .gb-book-page.is-turning-next,.gb-wrap .gb-book-page.is-turning-prev{animation:none}}
`;

function siapkanCss(html) {
  return String(html)
    .replace(/:root\s*\{/g, '.gb-wrap{')
    .replace(/(^|})\s*body\s*\{/g, '$1.gb-wrap{');
}

const buatBtn = (teks, cls) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'gb-btn' + (cls ? ' ' + cls : '');
  b.textContent = teks;
  return b;
};

const banner = (soalEl, tepat) => {
  const d = document.createElement('div');
  d.textContent = tepat ? '✅ Tepat! Kunci & pembahasan terbuka di bawah.' : '❌ Belum tepat — simak pembahasan bertahap di bawah.';
  d.style.cssText = tepat
    ? 'margin-top:8px;padding:9px 12px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;color:#166534;font-weight:700;font-size:12.5px'
    : 'margin-top:8px;padding:9px 12px;border-radius:10px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-weight:700;font-size:12.5px';
  soalEl.appendChild(d);
};

const hint = (soalEl, teks) => {
  const d = document.createElement('div');
  d.textContent = '✋ ' + teks;
  d.style.cssText = 'margin:6px 0 2px;font-size:11px;color:#7C3AED;font-weight:700';
  const pil = soalEl.querySelector('.pil') || soalEl.querySelector('ul') || soalEl.querySelector('table') || soalEl.querySelector('.gb-cbt');
  if (pil) pil.before(d);
  else soalEl.appendChild(d);
};

function setupLangkah(details) {
  if (details._maju) return details._maju;
  const list = details.querySelector('.langkah') || details.querySelector('ol');
  if (!list) return null;
  const items = [...list.querySelectorAll('li')];
  if (items.length < 2) return null;
  details.dataset.bertahap = '1';
  items.forEach((li, i) => { if (i > 0) li.classList.add('blm'); });
  let idx = 1;
  const maju = () => {
    if (idx < items.length) {
      items[idx].classList.remove('blm');
      idx += 1;
      if (idx >= items.length && btn) btn.textContent = 'Semua langkah terbuka ✓';
      return true;
    }
    return false;
  };
  const btn = buatBtn('Langkah berikutnya ▸', 'mini');
  btn.addEventListener('click', () => { maju(); });
  list.after(btn);
  details._maju = maju;
  return maju;
}

function bukaKunci(details, semuaLangkah) {
  if (!details) return;
  details.classList.remove('gb-terkunci');
  details.open = true;
  if (semuaLangkah) {
    details.querySelectorAll('.langkah li.blm').forEach((li) => li.classList.remove('blm'));
  } else if (!details.dataset.bertahap) {
    setupLangkah(details);
  }
}

function toastShadow(root, teks) {
  const lama = root.querySelector('.gb-toast');
  if (lama) lama.remove();
  const d = document.createElement('div');
  d.className = 'gb-toast';
  d.textContent = teks;
  const wrap = root.querySelector('.gb-wrap');
  if (wrap) wrap.appendChild(d);
  setTimeout(() => d.remove(), 2200);
}

function bersihGlyph(el) {
  el.innerHTML = el.innerHTML.replace(/^\s*[\u2610\u2611\u2612\u25A1\u25EB\u25FC\u2B1C\u2B1D]\s*/, '');
}
const bersihTeksStmt = (s) => String(s || '')
  .replace(/^\s*[\u2610\u2611\u2612\u25A1\u25EB\u25FC\u2B1C\u2B1D]\s*/, '')
  .replace(/\s+/g, ' ').trim();

// cariKunci memakai parseKunci dari parseSoal.js yang sudah mendukung
// kunci Bahasa Indonesia (tanpa prefix "Jawaban:", format "C", "Pernyataan
// 1, 3, dan 4", "A Salah · B Benar · C Benar", "A Setuju · ...", dll).
function cariKunci(soalEl) {
  const j = soalEl.querySelector('.jawab');
  if (j) {
    const langsung = (j.textContent || '').match(/jawaban\s*:\s*([A-E])\b/i);
    if (langsung) return { tipe: 'pg', pg: langsung[1].toUpperCase().charCodeAt(0) - 65 };
    const k = parseKunci(j.textContent); if (k) return k;
  }
  const d = soalEl.querySelector('details');
  if (d) {
    const langsung = (d.textContent || '').match(/jawaban\s*:\s*([A-E])\b/i);
    if (langsung) return { tipe: 'pg', pg: langsung[1].toUpperCase().charCodeAt(0) - 65 };
    const k = parseKunci(d.textContent); if (k) return k;
  }
  return parseKunci(soalEl.textContent);
}

function cariPilihan(soalEl) {
  const ul = soalEl.querySelector('ul.pil') || soalEl.querySelector('ul');
  let lis = ul ? [...ul.querySelectorAll('li')] : [];
  if (!lis.length) lis = [...soalEl.querySelectorAll('.pil > *')];
  if (!lis.length) lis = [...soalEl.querySelectorAll('li')];
  lis.forEach(bersihGlyph);
  return { ul, lis };
}

// ===== BANGUN GRID CBT BENAR/SALAH (dari v11 — tidak dipotong) =====
function bangunCbt(soalEl, pernyataan) {
  const wrapCbt = document.createElement('div');
  wrapCbt.className = 'gb-cbt';
  const head = document.createElement('div');
  head.className = 'gb-cbt-head';
  const headSrc = ((soalEl.querySelector('table thead') || soalEl.querySelector('table tr'))?.textContent || '').toLowerCase();
  const pakaiTF = headSrc.includes('true') || headSrc.includes('false');
  const pakaiYN = headSrc.includes('ya') || headSrc.includes('tidak');
  const labB = pakaiTF ? 'True' : (pakaiYN ? 'Ya' : 'B');
  const labS = pakaiTF ? 'False' : (pakaiYN ? 'Tidak' : 'S');
  const labHB = pakaiTF ? 'True' : (pakaiYN ? 'Ya' : 'Benar');
  const labHS = pakaiTF ? 'False' : (pakaiYN ? 'Tidak' : 'Salah');
  head.innerHTML = '<span class="gb-cbt-text">Pernyataan</span><span class="gb-cbt-opt">' + labHB + '</span><span class="gb-cbt-opt">' + labHS + '</span>';
  wrapCbt.appendChild(head);
  const rows = pernyataan.map((teks, i) => {
    const row = document.createElement('div');
    row.className = 'gb-cbt-row';
    const txt = document.createElement('div');
    txt.className = 'gb-cbt-text';
    txt.textContent = (i + 1) + '. ' + teks;
    const optB = document.createElement('button');
    optB.type = 'button'; optB.className = 'gb-cbt-btn'; optB.textContent = labB;
    const optS = document.createElement('button');
    optS.type = 'button'; optS.className = 'gb-cbt-btn'; optS.textContent = labS;
    const cellB = document.createElement('div'); cellB.className = 'gb-cbt-opt'; cellB.appendChild(optB);
    const cellS = document.createElement('div'); cellS.className = 'gb-cbt-opt'; cellS.appendChild(optS);
    row.appendChild(txt); row.appendChild(cellB); row.appendChild(cellS);
    wrapCbt.appendChild(row);
    return { row, optB, optS };
  });
  // sembunyikan wadah asli (tabel markdown / ul) supaya tidak dobel & rapi
  const asli = soalEl.querySelector('table') || soalEl.querySelector('ul.pil') || soalEl.querySelector('ul');
  if (asli) {
    asli.style.display = 'none';
    asli.classList.add('bs-hide');
  }
  const jangkar = asli || soalEl.querySelector('p');
  if (jangkar) jangkar.after(wrapCbt);
  else soalEl.appendChild(wrapCbt);
  return rows;
}

function interaktif(soalEl, root, soalNo, opts) {
  const details = soalEl.querySelector('details');
  const kunci = cariKunci(soalEl);
  const { ul, lis } = cariPilihan(soalEl);
  if (!kunci) return false;

  const catat = (tepat, ringkas) => {
    if (opts.presentasi || !opts.siswaId) return;
    catatJawaban({
      bukuId: opts.bukuId, babId: opts.babId, soalNo,
      tipe: kunci.tipe, benar: tepat, jawaban: ringkas,
      siswaId: opts.siswaId, nama: opts.nama,
    });
  };

  if (opts.presentasi) {
    const ctrl = document.createElement('div');
    ctrl.className = 'gb-guru';
    const bReveal = buatBtn('🔓 Buka kunci & pembahasan', 'mini');
    bReveal.addEventListener('click', () => bukaKunci(details, true));
    const bStep = buatBtn('▸ Jelaskan bertahap', 'mini');
    bStep.addEventListener('click', () => {
      if (!details) return;
      details.classList.remove('gb-terkunci');
      details.open = true;
      const maju = setupLangkah(details);
      if (maju) maju();
    });
    ctrl.appendChild(bReveal);
    ctrl.appendChild(bStep);
    soalEl.appendChild(ctrl);
    return true;
  }

  // ---------- PG ----------
  if (kunci.tipe === 'pg' && lis.length >= 2) {
    hint(soalEl, 'Pilih satu jawaban, tandai ragu bila perlu, lalu tekan Periksa Jawaban.');
    let dipilih = -1;
    lis.forEach((li, idx) => {
      li.style.cursor = 'pointer';
      const inp = li.querySelector('input[type=radio],input[type=checkbox]');
      if (inp) inp.style.pointerEvents = 'none';
      li.addEventListener('click', (e) => {
        if (soalEl.dataset.done) return;
        e.preventDefault();
        e.stopPropagation();
        dipilih = idx;
        if (inp) inp.checked = true;
        lis.forEach((x, j) => x.classList.toggle('gb-dipilih', j === idx));
      });
    });
    const actions = document.createElement('div');
    actions.className = 'gb-cbt-actions';
    const btn = buatBtn('Periksa Jawaban');
    const formative = soalEl.dataset.questionMode === 'formative';
    const ragu = formative ? null : buatBtn('Tandai Ragu-ragu', 'gb-ragu');
    if (ragu) ragu.addEventListener('click', () => {
      if (soalEl.dataset.done) return;
      const aktif = soalEl.dataset.doubt !== '1';
      soalEl.dataset.doubt = aktif ? '1' : '0';
      ragu.classList.toggle('gb-aktif', aktif);
      ragu.textContent = aktif ? 'Ragu-ragu ✓' : 'Tandai Ragu-ragu';
    });
    btn.addEventListener('click', () => {
      if (soalEl.dataset.done) return;
      if (dipilih < 0) { toastShadow(root, 'Pilih satu jawaban terlebih dahulu.'); return; }
      soalEl.dataset.done = '1';
      soalEl.dataset.doubt = '0';
      lis.forEach((x, j) => {
        x.style.pointerEvents = 'none';
        if (j === kunci.pg) { x.style.background = '#dcfce7'; x.style.borderColor = '#22c55e'; }
        else if (j === dipilih) { x.style.background = '#fef2f2'; x.style.borderColor = '#ef4444'; }
        else { x.style.opacity = '0.72'; }
      });
      btn.disabled = true;
      if (ragu) ragu.disabled = true;
      bukaKunci(details, false);
      banner(soalEl, dipilih === kunci.pg);
      catat(dipilih === kunci.pg, String.fromCharCode(65 + dipilih));
    });
    actions.appendChild(btn); if (ragu) actions.appendChild(ragu);
    const anchor = ul || lis[lis.length - 1];
    if (anchor) anchor.after(actions); else soalEl.appendChild(actions);
    return true;
  }

  // ---------- MULTI (PG Kompleks) ----------
  // Fallback: untuk soal Bahasa Indonesia tanpa <ul class="pil">,
  // baca pilihan dari tabel pernyataan (kolom pertama setiap baris).
  let lisMulti = lis;
  let ulMulti = ul;
  if (!lisMulti.length) {
    const tds = [...soalEl.querySelectorAll('table tbody tr')].map((tr) => tr.querySelector('td'));
    if (tds.length) {
      lisMulti = tds;
      ulMulti = null;
    }
  }
  if (kunci.tipe === 'multi' && lisMulti.length >= 2) {
    if (ulMulti) ulMulti.classList.add('gb-multi');
    hint(soalEl, 'Ketuk satu atau lebih pernyataan, lalu tekan Periksa.');
    const pilih = new Set();
    lisMulti.forEach((li, idx) => {
      li.addEventListener('click', () => {
        if (soalEl.dataset.done) return;
        if (pilih.has(idx)) { pilih.delete(idx); li.classList.remove('gb-dipilih'); }
        else { pilih.add(idx); li.classList.add('gb-dipilih'); }
      });
    });
    const btn = buatBtn('Periksa Jawaban');
    btn.addEventListener('click', () => {
      if (soalEl.dataset.done || !pilih.size) return;
      soalEl.dataset.done = '1';
      const benarSet = new Set(kunci.multi);
      lisMulti.forEach((x, j) => {
        if (benarSet.has(j)) { x.style.background = '#dcfce7'; x.style.borderColor = '#22c55e'; }
        else if (pilih.has(j)) { x.style.background = '#fef2f2'; x.style.borderColor = '#ef4444'; }
      });
      const tepat = pilih.size === benarSet.size && [...pilih].every((j) => benarSet.has(j));
      bukaKunci(details, false);
      banner(soalEl, tepat);
      catat(tepat, [...pilih].sort((a, b) => a - b).map((i) => i + 1).join(','));
    });
    const anchor = ulMulti || soalEl.querySelector('table') || soalEl.querySelector('p');
    if (anchor) anchor.after(btn);
    else soalEl.appendChild(btn);
    return true;
  }

  // ---------- BENAR/SALAH (GRID CBT) ----------
  if (kunci.tipe === 'bs') {
    let pernyataan = lis.length === kunci.bs.length
      ? lis.map((li) => bersihTeksStmt(li.textContent))
      : null;
    if (!pernyataan) {
      const tds = [...soalEl.querySelectorAll('table tbody tr')].map((tr) => bersihTeksStmt(tr.querySelector('td')?.textContent)).filter(Boolean);
      if (tds.length === kunci.bs.length) pernyataan = tds;
    }
    if (!pernyataan) return false;
    hint(soalEl, 'Pilih Benar (B) atau Salah (S) untuk tiap pernyataan, lalu Periksa.');
    const rows = bangunCbt(soalEl, pernyataan);
    const pilih = [];
    rows.forEach((r, idx) => {
      r.optB.addEventListener('click', () => {
        if (soalEl.dataset.done) return;
        pilih[idx] = true;
        r.optB.classList.add('gb-aktif');
        r.optS.classList.remove('gb-aktif');
      });
      r.optS.addEventListener('click', () => {
        if (soalEl.dataset.done) return;
        pilih[idx] = false;
        r.optS.classList.add('gb-aktif');
        r.optB.classList.remove('gb-aktif');
      });
    });
    const btn = buatBtn('Periksa Jawaban');
    btn.addEventListener('click', () => {
      if (soalEl.dataset.done || pilih.length !== kunci.bs.length || pilih.some((x) => typeof x !== 'boolean')) {
        toastShadow(root, 'Lengkapi pilihan Benar/Salah semua pernyataan dulu ya.');
        return;
      }
      soalEl.dataset.done = '1';
      rows.forEach((r, j) => {
        const tepat = pilih[j] === kunci.bs[j];
        r.row.classList.add(tepat ? 'gb-tepat' : 'gb-meleset');
        const btnKunci = kunci.bs[j] ? r.optB : r.optS;
        btnKunci.classList.add('gb-kunci');
        r.optB.disabled = true;
        r.optS.disabled = true;
      });
      btn.disabled = true;
      btn.style.opacity = '.5';
      const tepatAll = pilih.every((v, j) => v === kunci.bs[j]);
      bukaKunci(details, false);
      banner(soalEl, tepatAll);
      catat(tepatAll, pilih.map((v) => (v ? 'B' : 'S')).join(''));
    });
    const anchor = soalEl.querySelector('.gb-cbt');
    if (anchor) anchor.after(btn);
    else soalEl.appendChild(btn);
    return true;
  }

  return false;
}

function normalisasiSchema(wrap) {
  const isiLama = wrap.querySelector(':scope > .wrap');
  if (isiLama) {
    while (isiLama.firstChild) wrap.insertBefore(isiLama.firstChild, isiLama);
    isiLama.remove();
  }

  const alias = [
    ['.question', 'soal'],
    ['.options', 'pil'],
    ['.answer', 'kunci'],
    ['.card', 'kartu'],
    ['.formula', 'rumus'],
    ['.steps', 'langkah'],
  ];
  alias.forEach(([selector, cls]) => {
    wrap.querySelectorAll(selector).forEach((el) => el.classList.add(cls));
  });

  wrap.querySelectorAll('.pil').forEach((ul) => {
    [...ul.querySelectorAll(':scope > li')].forEach((li, idx) => {
      const label = String.fromCharCode(65 + idx);
      li.dataset.label = label;
      const first = [...li.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim());
      if (first) first.nodeValue = first.nodeValue.replace(new RegExp(`^\\s*${label}[.)]\\s*`, 'i'), '');
    });
  });

  wrap.querySelectorAll('details.answer,details.kunci').forEach((d) => d.classList.add('kunci'));
}

function judulLembar(page, index) {
  const title = page.querySelector('h1,h2,h3,.kicker,.tag')?.textContent?.trim();
  return title || `Lembar ${index + 1}`;
}

function bangunBuku(wrap, opts) {
  const kandidat = [...wrap.children].filter((el) => el.tagName !== 'STYLE' && !el.classList.contains('gb-sticky'));
  if (kandidat.length < 2) return null;

  const groups = [];
  let pending = [];
  const push = () => {
    if (pending.length) groups.push(pending);
    pending = [];
  };

  kandidat.forEach((el) => {
    if (el.matches('.pagebreak,hr.pagebreak')) { push(); el.remove(); return; }
    if (el.matches('.kicker')) { push(); pending = [el]; return; }
    if (el.matches('header.hero,section.toc,section.card,section.kartu,section.learning-unit,section.question,section.soal,section.summary,section.refs')) {
      pending.push(el);
      push();
      return;
    }
    pending.push(el);
    if (pending.length >= 2) push();
  });
  push();
  if (groups.length < 2) return null;

  const shell = document.createElement('div');
  shell.className = 'gb-book-shell';
  const stage = document.createElement('div');
  stage.className = 'gb-book-stage';
  shell.appendChild(stage);
  const pages = groups.map((nodes, idx) => {
    const page = document.createElement('section');
    page.className = 'gb-book-page';
    page.dataset.page = String(idx + 1);
    nodes.forEach((node) => page.appendChild(node));
    const folio = document.createElement('div');
    folio.className = 'gb-page-folio';
    folio.textContent = `${idx + 1} · GEMILANG`;
    page.appendChild(folio);
    stage.appendChild(page);
    return page;
  });

  const nav = document.createElement('div');
  nav.className = 'gb-page-nav';
  const prev = buatBtn('← Sebelumnya');
  const status = document.createElement('div');
  status.className = 'gb-page-status';
  const next = buatBtn('Berikutnya →');
  nav.appendChild(prev); nav.appendChild(status); nav.appendChild(next);
  shell.appendChild(nav);
  wrap.appendChild(shell);
  wrap.tabIndex = 0;

  const key = `gemilang:html-page:${opts.babId || '-'}`;
  let active = 0;
  try { active = Math.max(0, Math.min(pages.length - 1, Number(localStorage.getItem(key)) || 0)); } catch { active = 0; }
  let timer = null;
  const show = (index, direction = 1) => {
    const aman = Math.max(0, Math.min(pages.length - 1, index));
    pages.forEach((page, i) => {
      page.classList.toggle('is-active', i === aman);
      page.setAttribute('aria-hidden', i === aman ? 'false' : 'true');
      page.classList.remove('is-turning-next', 'is-turning-prev');
    });
    active = aman;
    const page = pages[active];
    page.classList.add(direction >= 0 ? 'is-turning-next' : 'is-turning-prev');
    clearTimeout(timer);
    timer = setTimeout(() => page.classList.remove('is-turning-next', 'is-turning-prev'), 280);
    prev.disabled = active <= 0;
    next.disabled = active >= pages.length - 1;
    status.innerHTML = `Lembar ${active + 1} dari ${pages.length}<small>${judulLembar(page, active)}</small>`;
    try { localStorage.setItem(key, String(active)); } catch { /* posisi lokal opsional */ }
    shell.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  prev.addEventListener('click', () => show(active - 1, -1));
  next.addEventListener('click', () => show(active + 1, 1));
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(active - 1, -1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(active + 1, 1); }
  });
  let x0 = null;
  stage.addEventListener('touchstart', (e) => { x0 = e.touches[0]?.clientX ?? null; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = (e.changedTouches[0]?.clientX ?? x0) - x0;
    if (Math.abs(dx) > 55) show(active + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    x0 = null;
  }, { passive: true });
  show(active, 1);
  return { pages, show };
}

function bangunPaletSoal(sticky, semuaSoal, bukuUi) {
  if (!semuaSoal.length || !bukuUi) return;
  const palet = document.createElement('div');
  palet.className = 'gb-question-palette';
  const label = document.createElement('strong');
  label.textContent = 'Navigasi soal';
  palet.appendChild(label);
  semuaSoal.forEach((soal, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gb-qnum';
    btn.textContent = String(idx + 1);
    btn.title = `Buka soal ${idx + 1}`;
    const pageIdx = bukuUi.pages.findIndex((page) => page.contains(soal));
    btn.addEventListener('click', () => {
      if (pageIdx >= 0) bukuUi.show(pageIdx, pageIdx >= 0 ? 1 : -1);
    });
    const sync = () => {
      btn.classList.toggle('is-answered', soal.dataset.done === '1');
      btn.classList.toggle('is-doubt', soal.dataset.done !== '1' && soal.dataset.doubt === '1');
    };
    sync();
    new MutationObserver(sync).observe(soal, { attributes: true, attributeFilter: ['data-done', 'data-doubt'] });
    palet.appendChild(btn);
  });
  sticky.appendChild(palet);
}

function enhance(root, opts) {
  const wrap = root.querySelector('.gb-wrap') || root;
  wrap.classList.toggle('gb-mode-teacher', !!opts.presentasi);
  normalisasiSchema(wrap);
  wrap.querySelectorAll('li').forEach(bersihGlyph);
  const bukuUi = bangunBuku(wrap, opts);

  const semuaSoal = [...wrap.querySelectorAll('.soal')];
  const soalCbt = semuaSoal.filter((soal) => soal.dataset.questionMode !== 'formative');
  const soalFormative = semuaSoal.filter((soal) => soal.dataset.questionMode === 'formative');
  const sticky = document.createElement('div');
  sticky.className = 'gb-sticky';
  const chipSoal = document.createElement('span'); chipSoal.className = 'gb-chip';
  chipSoal.textContent = opts.presentasi
    ? `🎓 Mode Bahas · ${semuaSoal.length} soal/latihan`
    : `📖 ${soalFormative.length} latihan · 🧪 ${soalCbt.length} soal CBT`;
  const chipSiap = document.createElement('span'); chipSiap.className = 'gb-chip';
  const chipPaham = document.createElement('span'); chipPaham.className = 'gb-chip';
  const chipVer = document.createElement('span'); chipVer.className = 'gb-chip';
  chipVer.textContent = `⚙️ ${VERSI}`;
  sticky.appendChild(chipSoal); sticky.appendChild(chipSiap); sticky.appendChild(chipPaham); sticky.appendChild(chipVer);
  if (opts.presentasi) {
    const bAll = buatBtn('🔓 Buka semua kunci', 'mini');
    bAll.addEventListener('click', () => root.querySelectorAll('details').forEach((d) => bukaKunci(d, true)));
    const bNone = buatBtn('🙈 Tutup semua', 'mini');
    bNone.addEventListener('click', () => root.querySelectorAll('details').forEach((d) => {
      d.open = false; d.classList.add('gb-terkunci');
      d.querySelectorAll('.langkah li').forEach((li, i) => { if (i > 0) li.classList.add('blm'); });
    }));
    const bExit = buatBtn('⬅ Keluar mode bahas', 'mini');
    bExit.addEventListener('click', () => { if (opts.onKeluar) opts.onKeluar(); });
    sticky.appendChild(bAll); sticky.appendChild(bNone); sticky.appendChild(bExit);
  }
  bangunPaletSoal(sticky, soalCbt, bukuUi);
  wrap.insertBefore(sticky, wrap.firstChild);

  if (!opts.presentasi) {
    const kartuMateri = [...wrap.querySelectorAll('.kartu, .learning-unit')];
    const kunciKey = `gbPaham:${opts.babId || '-'}`;
    let paham = new Set();
    try { paham = new Set(JSON.parse(localStorage.getItem(kunciKey) || '[]')); } catch { paham = new Set(); }
    const segarkanChip = () => { chipPaham.textContent = `💡 ${paham.size}/${kartuMateri.length} paham`; };
    segarkanChip();
    kartuMateri.forEach((kartu, i) => {
      const btn = buatBtn(paham.has(i) ? '✓ Sudah paham' : '✓ Tandai paham bagian ini', 'gb-paham' + (paham.has(i) ? ' oke' : ''));
      btn.addEventListener('click', () => {
        if (paham.has(i)) paham.delete(i); else paham.add(i);
        try { localStorage.setItem(kunciKey, JSON.stringify([...paham])); } catch { /* abaikan */ }
        btn.textContent = paham.has(i) ? '✓ Sudah paham' : '✓ Tandai paham bagian ini';
        btn.classList.toggle('oke', paham.has(i));
        segarkanChip();
      });
      kartu.appendChild(btn);
    });
  }

  root.querySelectorAll('details').forEach((d) => {
    if (/Jawaban:/i.test(d.textContent || '')) { d.open = false; d.classList.add('gb-terkunci'); }
  });
  root.querySelectorAll('details summary').forEach((s) => {
    s.addEventListener('click', (e) => {
      const d = s.closest('details');
      if (d && d.classList.contains('gb-terkunci')) {
        e.preventDefault();
        toastShadow(root, opts.presentasi
          ? 'Gunakan tombol guru di bawah soal untuk membuka kunci.'
          : 'Kerjakan soal ini dulu ya — kunci & pembahasan terbuka setelah kamu menjawab 🙂');
      }
    });
  });

  let siap = 0;
  semuaSoal.forEach((soalEl, i) => {
    let ok = false;
    try { ok = interaktif(soalEl, root, i + 1, opts); } catch { ok = false; }
    if (ok) siap += 1;
    else { const d = soalEl.querySelector('details'); if (d) d.classList.remove('gb-terkunci'); }
  });

  chipSiap.textContent = opts.presentasi ? '🔓 kontrol guru aktif' : `🔓 ${siap}/${semuaSoal.length} siap dicoba`;
}

/**
 * Renderer bab HTML interaktif.
 * - html: string HTML inline (Firestore)
 * - htmlUrl: URL file HTML di Supabase CDN (untuk bab besar, tanpa lemot)
 * Psikologi belajar: gambar lazy, kunci terkunci sampai menjawab,
 * toast ramah, mode presentasi guru untuk sesi live hybrid.
 */
export default function RendererHtmlBab({ html, htmlUrl, babId, bukuId, modePresentasi = false, onKeluar }) {
  const hostRef = useRef(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let batal = false;

    async function muatDanRender() {
      if (!host.shadowRoot) host.attachShadow({ mode: 'open' });
      host.shadowRoot.innerHTML = `<style>${BASE_STYLE}</style><div class="gb-wrap" style="padding:24px;text-align:center;color:#64748b">Memuat materi…</div>`;

      let sumber = html || '';
      if ((!sumber || sumber.length < 40) && htmlUrl) {
        try {
          const res = await fetch(htmlUrl, { cache: 'force-cache' });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          sumber = await res.text();
        } catch (e) {
          if (!batal) {
            host.shadowRoot.innerHTML = `<style>${BASE_STYLE}</style><div class="gb-wrap" style="padding:24px;color:#b91c1c">Gagal memuat materi dari CDN. Coba refresh atau cek koneksi.<br/><small>${String(e.message || e)}</small></div>`;
          }
          return;
        }
      }
      if (batal) return;

      // Pastikan img lazy (jaga-jaga untuk HTML lama)
      sumber = String(sumber).replace(/<img\b([^>]*)>/gi, (full, attrs) => {
        let a = attrs;
        if (!/\bloading\s*=/i.test(a)) a += ' loading="lazy"';
        if (!/\bdecoding\s*=/i.test(a)) a += ' decoding="async"';
        return `<img${a}>`;
      });

      const aman = bersihkanHtml(siapkanCss(sumber));
      const isi = percantikMatika(renderLatexHtml(aman));
      host.shadowRoot.innerHTML = `<style>${katexCss}\n${BASE_STYLE}${CSS_MATIKA}</style><div class="gb-wrap">${isi}</div>`;
      const siswaId = localStorage.getItem('studentId') || '';
      const nama = localStorage.getItem('studentName') || localStorage.getItem('studentNama') || '';
      try {
        enhance(host.shadowRoot, { babId, bukuId, presentasi: modePresentasi, siswaId, nama, onKeluar });
      } catch {
        host.shadowRoot.querySelectorAll('details').forEach((d) => d.classList.remove('gb-terkunci'));
      }
    }

    muatDanRender();
    return () => { batal = true; };
  }, [html, htmlUrl, babId, bukuId, modePresentasi, onKeluar]);
  return <div ref={hostRef} />;
}
