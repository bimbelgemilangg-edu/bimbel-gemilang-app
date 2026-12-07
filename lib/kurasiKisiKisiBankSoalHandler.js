// api/kurasiKisiKisiBankSoal.js
// ==============================================================================
// KURATOR KISI-KISI BERBASIS GEMINI AI
// Membaca isi bacaan, pertanyaan, opsi, dan pembahasan setiap soal kandidat di
// Bank Soal Gemilang, lalu memilih butir soal yang BENAR-BENAR sesuai dengan
// materi, genre teks, tata bahasa, atau capaian pembelajaran yang diminta guru.
// ==============================================================================

import { kunciGeminiUntuk } from './kunciGemini.js';

const GEMINI_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
];

async function callGemini(systemPrompt, userPrompt, modelName) {
  const apiKey = kunciGeminiUntuk(process.env, 'soal');
  if (!apiKey) {
    throw new Error('GEMINI_SOAL / GEMINI_API_KEY belum dikonfigurasi di Vercel.');
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 22000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.05,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
        },
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`GEMINI_HTTP_${response.status}: ${errText.slice(0, 300)}`);
    }
    return response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

const SYSTEM_PROMPT = `Kamu adalah Kurator Soal & Guru Ahli Kurikulum Merdeka (SD/SMP/SMA) di Bimbel Gemilang.
Tugasmu adalah MEMBACA secara cermat setiap kandidat soal (bab, materi, bacaan/stimulus, teks pertanyaan, dan pembahasan), memahami INDIKATOR / KONSEP SPESIFIK yang benar-benar diuji oleh soal tersebut, lalu memilih HANYA soal yang AKURAT sesuai indikator/kisi-kisi tentor.

ATURAN KETAT AKURASI (WAJIB DIPATUHI):
1. COCOKKAN DENGAN INDIKATOR SPESIFIK, BUKAN SEKADAR BAB UMUM ATAU KATA KEBETULAN!
   - DILARANG memilih soal hanya karena sama-sama mengandung kata umum seperti "teks", "bacaan", "kalimat", "gambar", "menentukan", atau satu bab besar yang berbeda topik.
   - Contoh Matematika:
     * Diminta "volume tabung/bola" -> HANYA pilih soal bangun ruang sisi lengkung (tabung/kerucut/bola), JANGAN pilih kubus/balok/luas segitiga.
     * Diminta "SPLDV / sistem persamaan linear dua variabel" -> HANYA pilih soal 2 variabel (eliminasi/substitusi), JANGAN pilih aritmetika sosial biasa atau Pythagoras.
     * Diminta "peluang" -> HANYA pilih soal peluang/dadu/koin/kejadian, JANGAN pilih statistika mean/median.
   - Contoh Bahasa Indonesia:
     * Diminta "teks prosedur / pantun / fabel / teks diskusi / ide pokok / simpulan" -> HANYA pilih soal yang benar-benar menguji jenis teks atau indikator spesifik tersebut.
   - Contoh Bahasa Inggris:
     * Diminta "narrative / imajinatif" -> HANYA cerita fiksi/dongeng/fabel/legenda. JANGAN Report Text, Procedure, atau Notice!
     * Diminta "recount" -> HANYA pengalaman masa lampau.
     * Diminta "simple past tense" -> HANYA soal yang menguji grammar Simple Past Tense.
   - Contoh IPA:
     * Pastikan konsep fisika/biologi/kimia pada soal BENAR-BENAR cocok dengan indikator (mis. sel tumbuhan != hukum Newton; kalor != tekanan).
2. ANTI DUPLIKAT MUTLAK:
   - Setiap ID soal hanya boleh dipilih MAKSIMAL 1 KALI.
   - DILARANG memilih dua soal yang memiliki isi cerita, angka, atau pertanyaan yang sama/kembar meskipun ID-nya berbeda!
   - Gunakan HANYA ID yang benar-benar ada di daftar kandidat.
3. JANGAN MEMAKSAKAN SOAL MELENCENG (LEBIH BAIK SEDIKIT TAPI 100% TEPAT):
   - Beri nilai "skorRelevansi" 1–10 pada setiap soal yang kamu pertimbangkan.
   - HANYA masukkan ke "pilihan" jika skorRelevansi >= 8 (benar-benar menguji indikator tersebut).
   - Jika untuk suatu baris kisi-kisi stok soal yang cocok di Bank Soal hanya 1 (atau 0), JANGAN memaksa mengisi sisanya dengan soal tidak relevan! Tulis jujur di "catatanPerKisi" bahwa stok soal untuk indikator tersebut terbatas/belum tersedia.
4. PATUHI KUOTA & PRIORITAS KUALITAS:
   - Jangan melebihi [Target: X soal] pada masing-masing baris kisi-kisi.
   - Jika ada beberapa soal yang sama-sama 100% cocok (skorRelevansi >= 8), prioritaskan soal HOTS / penalaran / bergambar (jika prioritasVisual = true).

Balas HANYA dalam format JSON valid (tanpa markdown fence) dengan struktur persis:
{
  "pilihan": [
    {
      "id": "ID_SOAL_PERSIS_DARI_KANDIDAT",
      "kisiNomor": 1,
      "skorRelevansi": 9,
      "alasan": "Penjelasan 1 kalimat spesifik mengapa soal ini benar-benar menguji indikator tersebut"
    }
  ],
  "catatanPerKisi": [
    {
      "nomor": 1,
      "catatan": "Ringkasan ketersediaan & kecocokan soal untuk indikator ini"
    }
  ]
}`;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const {
    jenjang = 'SMP',
    mapel = 'Umum',
    mode = 'harian',
    kisiKisi = [],
    jumlahTarget = 10,
    prioritasVisual = true,
    kandidatSoal = [],
  } = req.body || {};

  if (!Array.isArray(kisiKisi) || kisiKisi.length === 0) {
    return res.status(400).json({ error: 'Daftar kisi-kisi kosong' });
  }
  if (!Array.isArray(kandidatSoal) || kandidatSoal.length === 0) {
    return res.status(400).json({ error: 'Daftar kandidat soal kosong' });
  }

  // Batasi maksimal 110 kandidat unik per request agar respons cepat (<8 detik) & tetap akurat
  const kandidatTerbatas = kandidatSoal.slice(0, 110);
  const kandidatById = new Map(kandidatTerbatas.map((s) => [String(s.id), s]));
  const kuotaPerKisi = new Map(
    kisiKisi.map((k) => [Number(k.nomor) || 1, Number(k.jumlah) > 0 ? Number(k.jumlah) : Number(jumlahTarget) || 10])
  );

  const kisiLines = kisiKisi
    .map((k) => {
      const kuota = Number(k.jumlah) > 0 ? ` [Target: ${Number(k.jumlah)} soal]` : '';
      return `${k.nomor}. ${String(k.teks || '').trim()}${kuota}`;
    })
    .join('\n');

  const soalLines = kandidatTerbatas
    .map((s) => {
      const parts = [
        `[${s.id}]`,
        `(${[s.bab, s.materi].filter(Boolean).join(' / ') || '-'} | ${s.tipe || 'PG'}${s.punyaGambar ? ' | Bergambar' : ''})`,
      ];
      if (s.bacaan) parts.push(`Bacaan: ${String(s.bacaan).replace(/\s+/g, ' ').trim().slice(0, 220)}`);
      if (s.soal) parts.push(`Soal: ${String(s.soal).replace(/\s+/g, ' ').trim().slice(0, 220)}`);
      if (s.pembahasan) parts.push(`Bahas: ${String(s.pembahasan).replace(/\s+/g, ' ').trim().slice(0, 120)}`);
      return parts.join(' ');
    })
    .join('\n');

  const userPrompt = `Jenjang: ${jenjang}
Mata Pelajaran: ${mapel}
Mode Permintaan: ${mode === 'kisi_tabel' ? 'Kisi-Kisi Ujian (Tabel Multi-Materi)' : 'Latihan Materi Harian (1 Topik)'}
Target Total Soal: ${jumlahTarget} soal
Prioritaskan Soal Bergambar / HOTS: ${prioritasVisual ? 'Ya' : 'Tidak'}

PERMINTAAN MATERI / KISI-KISI DARI TENTOR:
${kisiLines}

DAFTAR KANDIDAT BANK SOAL (${kandidatTerbatas.length} soal):
${soalLines}

Bacalah setiap kandidat dengan teliti, lalu pilih maksimal ${jumlahTarget} soal yang BENAR-BENAR sesuai dengan materi/capaian di atas (patuhi target jumlah per baris jika dicantumkan).`;

  let geminiData = null;
  let modelUsed = null;
  let lastErr = null;

  for (const modelName of GEMINI_MODELS) {
    try {
      geminiData = await callGemini(SYSTEM_PROMPT, userPrompt, modelName);
      modelUsed = modelName;
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      console.error(`kurasiKisiKisiBankSoal gagal di model ${modelName}:`, err.message);
    }
  }

  if (lastErr || !geminiData) {
    return res.status(502).json({
      success: false,
      error: 'Layanan AI sedang sibuk, silakan coba lagi.',
      detail: lastErr?.message || 'Unknown error',
    });
  }

  try {
    const rawText =
      geminiData?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '';

    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned);
    const seenIds = new Set();
    const seenFps = new Set();
    const countPerKisi = new Map();
    const pilihanValid = [];

    const makeFp = (cand) =>
      String(cand?.soal || cand?.bacaan || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 95);

    if (Array.isArray(parsed?.pilihan)) {
      for (const item of parsed.pilihan) {
        const idStr = String(item?.id || '').trim();
        const kisiNomor = Number(item?.kisiNomor) || 1;
        const skorRel = item?.skorRelevansi !== undefined ? Number(item.skorRelevansi) : 8;
        const cand = kandidatById.get(idStr);
        if (!idStr || !cand || seenIds.has(idStr)) continue;
        // Tolak soal dengan relevansi rendah (<7) agar soal melenceng tidak pernah lolos
        if (!Number.isNaN(skorRel) && skorRel < 7) continue;
        // Tolak duplikat isi soal walaupun ID berbeda
        const fp = makeFp(cand);
        if (fp.length >= 25 && seenFps.has(fp)) continue;
        // Patuhi kuota per baris kisi-kisi
        const kuotaBaris = kuotaPerKisi.get(kisiNomor) || Number(jumlahTarget) || 10;
        const sudahBaris = countPerKisi.get(kisiNomor) || 0;
        if (sudahBaris >= kuotaBaris) continue;

        seenIds.add(idStr);
        if (fp.length >= 25) seenFps.add(fp);
        countPerKisi.set(kisiNomor, sudahBaris + 1);
        pilihanValid.push({
          id: idStr,
          kisiNomor,
          skorRelevansi: Number.isNaN(skorRel) ? 8 : skorRel,
          alasan: String(item?.alasan || '').trim(),
        });
        if (pilihanValid.length >= Number(jumlahTarget) || pilihanValid.length >= 40) break;
      }
    }

    const catatanPerKisi = Array.isArray(parsed?.catatanPerKisi)
      ? parsed.catatanPerKisi.map((c) => ({
          nomor: Number(c?.nomor) || 1,
          catatan: String(c?.catatan || '').trim(),
        }))
      : [];

    return res.status(200).json({
      success: true,
      modelUsed,
      pilihan: pilihanValid,
      catatanPerKisi,
    });
  } catch (parseErr) {
    console.error('kurasiKisiKisiBankSoal gagal parse JSON:', parseErr.message);
    return res.status(500).json({
      success: false,
      error: 'Respons AI tidak dapat dibaca.',
    });
  }
}

const SYSTEM_PROMPT_GENERATOR = `Kamu adalah Penulis Soal Profesional & Guru Ahli Kurikulum Merdeka (SD/SMP/SMA) di Bimbel Gemilang.
Tugasmu adalah MEMBUAT soal baru berkualitas tinggi (HOTS / kontekstual / sesuai level kognitif siswa) untuk melengkapi indikator/kisi-kisi yang stok soalnya belum tersedia atau masih kurang di Bank Soal.

ATURAN WAJIB KUALITAS SOAL:
1. TEPAT SASARAN 100% PADA INDIKATOR:
   - Setiap soal yang dibuat WAJIB secara eksplisit menguji indikator yang diminta pada baris kisi-kisi tersebut.
   - Sesuaikan bahasa, kompleksitas angka, dan konteks dengan jenjang (SD / SMP / SMA) dan mata pelajaran.
2. MANDIRI TANPA GAMBAR EKSTERNAL:
   - JANGAN PERNAH menulis "Perhatikan gambar berikut!" atau merujuk gambar/grafik yang tidak ada, karena soal ini murni teks/cerita/data numerik/tabel teks yang lengkap dan bisa langsung dikerjakan siswa tanpa gambar tambahan.
3. VERIFIKASI MATEMATIKA & KUNCI JAWABAN 100% AKURAT:
   - Hitung ulang langkah demi langkah sebelum menentukan kunci jawaban!
   - Pastikan kunci jawaban BENAR-BENAR ada pada salah satu opsi (A/B/C/D) dan hanya ada 1 jawaban benar untuk pg_sederhana.
   - Gunakan format LaTeX $...$ untuk rumus/pecahan/pangkat/akar (contoh: $\\frac{3}{4}$, $x^2 + 5x = 14$, $616\\text{ cm}^2$). Jangan gunakan tag HTML seperti <img> atau <br>.
4. VARIASI TIPE SOAL YANG RAPI:
   - Utama: "pg_sederhana" (4 opsi A, B, C, D, kunci 1 huruf mis. "B").
   - Boleh menyertakan 1-2 soal "benar_salah" (3 pernyataan jelas, masing-masing kunci "Benar" atau "Salah") atau "pg_kompleks" (4 opsi A-D, kunci array 2-3 huruf mis. ["A", "C"]) bila sesuai indikator.
5. ANTI DUPLIKAT:
   - Setiap soal harus memiliki cerita, angka, dan sudut pandang berbeda.
   - Jangan mengulang contoh soal yang sudah ada (jika daftar ringkasan soal existing diberikan).

Balas HANYA dalam format JSON valid (tanpa markdown fence) dengan struktur persis:
{
  "soalBaru": [
    {
      "kisiNomor": 1,
      "tipeSoal": "pg_sederhana",
      "namaBab": "Nama Bab / Materi Singkat",
      "bacaan": "",
      "teksSoal": "Teks pertanyaan lengkap dan jelas...",
      "opsi": [
        { "label": "A", "text": "Opsi A" },
        { "label": "B", "text": "Opsi B" },
        { "label": "C", "text": "Opsi C" },
        { "label": "D", "text": "Opsi D" }
      ],
      "pernyataan": [],
      "kunci": "B",
      "pembahasan": "Pembahasan langkah demi langkah yang jelas dan akurat."
    }
  ]
}
Catatan khusus jika tipeSoal = "benar_salah": isi "opsi": [], isi "pernyataan": [{ "teks": "...", "kunci": "Benar" }, { "teks": "...", "kunci": "Salah" }, { "teks": "...", "kunci": "Benar" }], dan "kunci": ["Benar", "Salah", "Benar"].`;

export async function handleBuatSoalKekuranganKisi(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const {
    jenjang = 'SMP',
    mapel = 'Umum',
    kekurangan = [],
    ringkasanSudahAda = [],
  } = req.body || {};

  if (!Array.isArray(kekurangan) || kekurangan.length === 0) {
    return res.status(400).json({ error: 'Daftar indikator yang kurang kosong' });
  }

  // Batasi total maksimal 20 soal per generasi agar cepat dan cukup untuk 1 kuis penuh (termasuk mapel tanpa stok Bank Soal)
  let sisaKuota = 20;
  const rencana = [];
  for (const item of kekurangan) {
    if (sisaKuota <= 0) break;
    const butuh = Math.min(Math.max(1, Number(item?.kurang) || 1), sisaKuota, 10);
    rencana.push({
      nomor: Number(item?.nomor) || 1,
      teks: String(item?.teks || '').trim(),
      kurang: butuh,
    });
    sisaKuota -= butuh;
  }

  const totalDiminta = rencana.reduce((acc, r) => acc + r.kurang, 0);
  if (totalDiminta <= 0) {
    return res.status(200).json({ success: true, modelUsed: null, soalBaru: [] });
  }

  const daftarRencana = rencana
    .map((r) => `- Indikator #${r.nomor}: "${r.teks}" -> BUAT TEPAT ${r.kurang} soal baru`)
    .join('\n');

  const hindariTeks = Array.isArray(ringkasanSudahAda) && ringkasanSudahAda.length > 0
    ? `\n\nSOAL YANG SUDAH TERPILIH (JANGAN buat soal dengan cerita/angka serupa ini):\n${ringkasanSudahAda
        .slice(0, 15)
        .map((t, i) => `${i + 1}. ${String(t).slice(0, 120)}`)
        .join('\n')}`
    : '';

  const userPrompt = `Jenjang: ${jenjang}
Mata Pelajaran: ${mapel}
Total Soal Baru yang Harus Dibuat: ${totalDiminta} soal

RINCIAN INDIKATOR YANG BELUM TERPENUHI DI BANK SOAL:
${daftarRencana}${hindariTeks}

Buatlah TEPAT ${totalDiminta} soal baru berkualitas tinggi (lengkap dengan kunci jawaban terverifikasi & pembahasan langkah demi langkah) sesuai indikator masing-masing di atas.`;

  let geminiData = null;
  let modelUsed = null;
  let lastErr = null;

  for (const modelName of GEMINI_MODELS) {
    try {
      geminiData = await callGemini(SYSTEM_PROMPT_GENERATOR, userPrompt, modelName);
      modelUsed = modelName;
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      console.error(`buatSoalKekuranganKisi gagal di model ${modelName}:`, err.message);
    }
  }

  if (lastErr || !geminiData) {
    return res.status(502).json({
      success: false,
      error: 'Layanan AI gagal membuat soal baru, silakan coba lagi.',
      detail: lastErr?.message || 'Unknown error',
    });
  }

  try {
    const rawText =
      geminiData?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '';
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    const rawList = Array.isArray(parsed?.soalBaru) ? parsed.soalBaru : [];

    const nowTs = Date.now();
    const validNomorSet = new Set(rencana.map((r) => r.nomor));
    const soalBaru = rawList
      .slice(0, totalDiminta)
      .map((s, idx) => {
        const kisiNomor = validNomorSet.has(Number(s?.kisiNomor))
          ? Number(s.kisiNomor)
          : rencana[0].nomor;
        const tipeRaw = String(s?.tipeSoal || 'pg_sederhana').toLowerCase();
        const tipeSoal = ['pg_sederhana', 'benar_salah', 'pg_kompleks', 'isian_singkat'].includes(tipeRaw)
          ? tipeRaw
          : 'pg_sederhana';
        const teksSoal = String(s?.teksSoal || s?.soal || '').trim();
        if (!teksSoal) return null;

        const opsi = Array.isArray(s?.opsi)
          ? s.opsi.map((o, oi) => ({
              label: String(o?.label || ['A', 'B', 'C', 'D', 'E'][oi] || 'A').toUpperCase(),
              text: String(o?.text || o?.teks || (typeof o === 'string' ? o : '')).trim(),
            }))
          : [];
        const pernyataan = Array.isArray(s?.pernyataan)
          ? s.pernyataan
              .map((p, pi) => ({
                id: pi + 1,
                teks: String(p?.teks || p?.pernyataan || p?.text || '').trim(),
                kunci: String(p?.kunci || 'Benar').toLowerCase().includes('salah') ? 'Salah' : 'Benar',
              }))
              .filter((p) => p.teks)
          : [];

        if (tipeSoal === 'pg_sederhana' && opsi.length < 2) return null;
        if (tipeSoal === 'benar_salah' && pernyataan.length === 0) return null;

        const kunciFix = s?.kunci ?? (tipeSoal === 'benar_salah' ? pernyataan.map((p) => p.kunci) : 'A');
        const kunciTeks = Array.isArray(kunciFix) ? kunciFix.join(', ') : String(kunciFix || '');

        return {
          id: `ai_kisi_${nowTs}_${idx + 1}`,
          kisiNomor,
          tipeSoal,
          namaBab: String(s?.namaBab || mapel).trim(),
          materi: String(s?.namaBab || '').trim(),
          bacaan: String(s?.bacaan || '').trim(),
          teksSoal,
          soal: teksSoal,
          gambarUrls: [],
          opsi,
          opsiJawaban: opsi.map((o) => ({ key: o.label, label: o.label, teks: o.text })),
          pernyataan,
          kunci: kunciFix,
          kunciTeks,
          pembahasan: String(s?.pembahasan || '').trim(),
          dibuatOlehAI: true,
          alasanAI: `Dibuat otomatis oleh AI sesuai indikator #${kisiNomor} untuk melengkapi stok Bank Soal.`,
        };
      })
      .filter(Boolean);

    return res.status(200).json({
      success: true,
      modelUsed,
      soalBaru,
    });
  } catch (parseErr) {
    console.error('buatSoalKekuranganKisi gagal parse JSON:', parseErr.message);
    return res.status(500).json({
      success: false,
      error: 'Format soal baru dari AI tidak dapat dibaca.',
    });
  }
}
