// api/kurasiKisiKisiBankSoal.js
// ==============================================================================
// KURATOR KISI-KISI BERBASIS GEMINI AI
// Membaca isi bacaan, pertanyaan, opsi, dan pembahasan setiap soal kandidat di
// Bank Soal Gemilang, lalu memilih butir soal yang BENAR-BENAR sesuai dengan
// materi, genre teks, tata bahasa, atau capaian pembelajaran yang diminta guru.
// ==============================================================================

import { kunciGeminiUntuk } from '../lib/kunciGemini.js';

const GEMINI_MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-2.5-flash-lite',
];

async function callGemini(systemPrompt, userPrompt, modelName) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': kunciGeminiUntuk(process.env, 'umum'),
    },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 4096,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`GEMINI_HTTP_${response.status}: ${errText}`);
  }
  return response.json();
}

const SYSTEM_PROMPT = `Kamu adalah Kurator Soal & Guru Ahli Kurikulum Merdeka (SD/SMP/SMA) di Bimbel Gemilang.
Tugasmu adalah MEMBACA secara cermat setiap kandidat soal (bacaan/stimulus, teks pertanyaan, dan pembahasan), memahami materi/capaian/genre/tense/konsep yang benar-benar diuji oleh soal tersebut, lalu memilih soal yang AKURAT sesuai setiap poin kisi-kisi yang diberikan tentor.

ATURAN KETAT AKURASI (WAJIB DIPATUHI):
1. BACA ISI SOAL & BACAANNYA, BUKAN SEKADAR KATA UMUM!
   - DILARANG memilih soal hanya karena sama-sama mengandung kata umum seperti "teks", "bacaan", "kalimat", "gambar", atau "soal".
   - Contoh Bahasa Inggris:
     * Jika kisi-kisi meminta "teks imajinatif / naratif / narrative", HANYA pilih soal yang bacaannya benar-benar cerita fiksi/dongeng/fabel/legenda/cerita imajinatif (misal tokoh cerita, alur, complication, moral value). JANGAN PERNAH memilih Report Text ilmiah (misal fakta tumbuhan/hewan), Procedure Text, Notice, atau Descriptive Text!
     * Jika kisi-kisi meminta "teks recount", HANYA pilih soal yang menceritakan pengalaman nyata masa lampau (liburan, kegiatan sekolah, pengalaman pribadi, biografi).
     * Jika kisi-kisi meminta "simple past tense", HANYA pilih soal yang benar-benar menguji grammar Simple Past Tense (Verb 2, did/didn't, was/were, keterangan waktu lampau) atau kalimat lampau.
   - Contoh Matematika/IPA/IPS/B.Indonesia:
     * Pastikan konsep yang dihitung/dianalisis pada soal BENAR-BENAR cocok dengan poin kisi-kisi (misal diminta SPLDV, jangan pilih soal Pythagoras; diminta sel tumbuhan, jangan pilih soal hukum Newton).
2. DISTRIBUSI MERATA:
   - Bagi jumlah soal target secara seimbang ke seluruh poin kisi-kisi.
   - Setiap ID soal hanya boleh dipilih MAKSIMAL 1 KALI (tidak boleh duplikat).
   - Gunakan HANYA ID yang benar-benar ada di daftar kandidat soal yang diberikan.
3. JANGAN MEMAKSAKAN SOAL MELENCENG:
   - Jika untuk suatu poin kisi-kisi memang hanya ada sedikit soal yang benar-benar cocok (atau bahkan 0 soal cocok di bank soal), JANGAN mengisi dengan soal yang tidak relevan! Cukup pilih yang benar-benar relevan, lalu jelaskan singkat di catatanPerKisi.
4. PRIORITAS KUALITAS:
   - Di antara beberapa soal yang sama-sama 100% relevan, prioritaskan soal HOTS / penalaran / bergambar (jika prioritasVisual = true).

Balas HANYA dalam format JSON valid (tanpa markdown fence) dengan struktur persis seperti ini:
{
  "pilihan": [
    {
      "id": "ID_SOAL_PERSIS_DARI_KANDIDAT",
      "kisiNomor": 1,
      "alasan": "Penjelasan 1 kalimat singkat kenapa soal ini benar-benar menguji poin kisi-kisi tersebut"
    }
  ],
  "catatanPerKisi": [
    {
      "nomor": 1,
      "catatan": "Ringkasan singkat ketersediaan soal untuk poin ini"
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

  // Batasi maksimal 160 kandidat per request agar respons cepat & tetap muat konteks
  const kandidatTerbatas = kandidatSoal.slice(0, 160);
  const validIdSet = new Set(kandidatTerbatas.map((s) => String(s.id)));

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
        `(${s.bab || '-'} | ${s.tipe || 'PG'}${s.punyaGambar ? ' | Bergambar' : ''})`,
      ];
      if (s.bacaan) parts.push(`Bacaan: ${String(s.bacaan).replace(/\s+/g, ' ').trim().slice(0, 280)}`);
      if (s.soal) parts.push(`Soal: ${String(s.soal).replace(/\s+/g, ' ').trim().slice(0, 240)}`);
      if (s.pembahasan) parts.push(`Bahas: ${String(s.pembahasan).replace(/\s+/g, ' ').trim().slice(0, 140)}`);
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
    const seen = new Set();
    const pilihanValid = [];

    if (Array.isArray(parsed?.pilihan)) {
      for (const item of parsed.pilihan) {
        const idStr = String(item?.id || '').trim();
        const kisiNomor = Number(item?.kisiNomor) || 1;
        if (!idStr || !validIdSet.has(idStr) || seen.has(idStr)) continue;
        seen.add(idStr);
        pilihanValid.push({
          id: idStr,
          kisiNomor,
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
