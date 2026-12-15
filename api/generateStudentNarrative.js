// ============================================================
// BIMBEL GEMILANG
// api/generateStudentNarrative.js
// ============================================================
//
// TUJUAN: menulis ULANG narasi evaluasi siswa (yang sudah dihitung
// 100% dari data asli oleh CekTugasSiswa.jsx) supaya kalimatnya lebih
// hangat & enak dibaca orang tua -- BUKAN membuat kesimpulan baru.
//
// 🔥 KENAPA INI AMAN (beda dari generateQuizFromTopic.js yang boleh
// "mengarang" soal baru): endpoint ini HANYA menerima ANGKA/FAKTA
// yang SUDAH diverifikasi dan dihitung secara deterministik di
// frontend (skor, akurasi per tipe/bobot/kompetensi, status kirim,
// dll) -- TIDAK PERNAH raw jawaban siswa atau data mentah lain. AI
// diinstruksikan KERAS untuk cuma memoles kalimat dari angka yang
// diberikan, DILARANG menyebut angka/istilah/kesimpulan yang gak ada
// di input. ManageQuiz/CekTugasSiswa TETAP menyimpan narasi rule-based
// sebagai fallback kalau panggilan ini gagal/timeout/limit habis --
// PDF laporan HARUS tetap bisa dibuat walau fitur ini down.
//
// ENV: pakai GROQ_API_KEY yang SAMA dengan generateQuizFromTopic.js
// (gak perlu setup env var baru).
//
// ============================================================

export const maxDuration = 20;

const GROQ_API_URL =
  'https://api.groq.com/openai/v1/chat/completions';

const GROQ_MODEL =
  process.env.GROQ_MODEL ||
  'openai/gpt-oss-120b';

const AI_TIMEOUT_MS = 12_000; // pendek sengaja -- ini fitur pemolesan, bukan inti; gak boleh bikin guru nunggu lama cuma buat kalimat lebih halus

function cleanText(value = '') {
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex -- sengaja: membuang aksara kontrol C0 dari teks mentah AI supaya tidak ikut tercetak/tersimpan
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================
// SYSTEM PROMPT -- pagar ketat anti-halusinasi
// ============================================================
function buildSystemPrompt() {
  return [
    'Kamu adalah penulis narasi evaluasi akademik untuk Bimbel Gemilang.',
    '',
    'ATURAN MUTLAK (PELANGGARAN = LAPORAN GAGAL DIPAKAI):',
    '1. Kamu HANYA boleh memakai angka dan fakta yang ADA di data JSON yang diberikan.',
    '2. DILARANG KERAS menyebutkan angka, persentase, nama soal, atau kesimpulan apa pun yang TIDAK ADA di data.',
    '3. DILARANG menebak/mengarang penyebab di balik suatu nilai (mis. "kemungkinan kurang belajar") -- cukup deskripsikan hasilnya secara netral dan suportif.',
    '4. Tulis dalam Bahasa Indonesia yang hangat, sopan, dan mudah dipahami orang tua awam (hindari istilah teknis seperti "akurasi", "partial fraction").',
    '5. Sebut siswa sebagai "Ananda", bukan nama langsung berulang-ulang.',
    '6. Panjang: 3-5 kalimat saja dalam SATU paragraf. Jangan pakai bullet point atau Markdown.',
    '7. Nada: membangun & suportif, bahkan untuk nilai rendah -- fokus ke area yang perlu didampingi, bukan menghakimi.',
    '8. Jangan ada salam pembuka/penutup ("Kepada Yth", "Hormat kami", dst) -- langsung isi narasinya saja.',
    '9. Output HANYA teks narasi polos. Tidak ada JSON, tidak ada markdown, tidak ada tanda kutip pembungkus.',
  ].join('\n');
}

function buildUserPrompt(stats) {
  return [
    'Tulis narasi evaluasi berdasarkan data berikut (HANYA pakai angka di sini):',
    '',
    JSON.stringify(stats),
  ].join('\n');
}

function buildSnbpSystemPrompt() {
  return [
    'Kamu adalah konselor akademik senior SNBP 2027 & TKA dari Astro Gemilang (Bimbel Gemilang).',
    'Acuan resmi SNPMB 2027 (rilis 15 Desember 2026): wajib nilai lengkap TKA Kemendikdasmen, kuota sekolah Akreditasi A 40% / B 30% / C 20% (+5% e-Rapor), memilih 2 prodi wajib 1 PTN di provinsi sekolah asal, dan siswa lulus SNBP 2027 dilarang mendaftar SNBT maupun Mandiri PTN mana pun.',
    '',
    'ATURAN MUTLAK:',
    '1. HANYA gunakan angka, nama kampus, nama jurusan, status validasi TKA, dan aturan yang ada di JSON input.',
    '2. DILARANG mengarang angka daya tampung, passing grade, atau persentase baru yang tidak ada di input.',
    '3. Jangan pernah menyebut kata "AI", "kecerdasan buatan", atau "model bahasa" — posisikan sebagai analisis akademik Astro Gemilang.',
    '4. Tulis dalam Bahasa Indonesia yang jelas, objektif, strategis, dan menenangkan untuk siswa SMA & orang tua.',
    '5. Susun tepat dalam 3 paragraf bernomor singkat (total 6–9 kalimat):',
    '   1. Evaluasi Rapor & Validasi TKA (keselarasan rapor vs skor TKA dan dampaknya di seleksi SNBP 2027).',
    '   2. Strategi Pilihan 1 & Pilihan 2 PTN (termasuk kepatuhan aturan provinsi, linearitas mapel pendukung, dan komitmen larangan lintas jalur bila lulus SNBP).',
    '   3. Rencana Aksi Pendampingan SMA (penguatan berkas PDSS/prestasi/portofolio + kesiapan jalur cadangan UTBK-SNBT 2027).',
    '6. Output berupa teks polos rapi (tanpa Markdown bold/heading).',
  ].join('\n');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: 'Method not allowed.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};

  // ==========================================================
  // MODE KHUSUS: KONSULTASI & SIMULASI SNBP + TKA (SMA)
  // ==========================================================
  const isSnbpMode = body.mode === 'snbp_konsultasi';
  let systemPrompt = buildSystemPrompt();
  let userPrompt = '';
  let maxTokens = 400;

  if (isSnbpMode) {
    const p = body.snbpPayload && typeof body.snbpPayload === 'object' ? body.snbpPayload : {};
    if (!Number.isFinite(Number(p.rataRapor)) || Number(p.rataRapor) <= 0) {
      return res.status(400).json({ success: false, error: 'Rata-rata rapor wajib diisi untuk analisis SNBP.' });
    }
    const cleanProdi = (x) => x ? ({
      ptn: cleanText(x.ptn).slice(0, 80),
      prodi: cleanText(x.prodi).slice(0, 90),
      peluang: Number.isFinite(Number(x.peluang)) ? Number(x.peluang) : null,
      zona: cleanText(x.zona).slice(0, 40),
      linearTka: cleanText(x.linearTka).slice(0, 60),
      provinsi: cleanText(x.provinsi).slice(0, 40),
      butuhPortofolio: Boolean(x.butuhPortofolio),
    }) : null;

    const snbpStats = {
      namaSiswa: cleanText(p.namaSiswa).slice(0, 60) || 'Siswa',
      asalSekolah: cleanText(p.asalSekolah).slice(0, 80) || '',
      provinsiSekolah: cleanText(p.provinsiSekolah).slice(0, 40) || '',
      akreditasiSekolah: cleanText(p.akreditasiSekolah).slice(0, 40) || '',
      rataRapor: Number(p.rataRapor),
      trenRapor: cleanText(p.trenRapor).slice(0, 50),
      rataTka: Number.isFinite(Number(p.rataTka)) ? Number(p.rataTka) : null,
      kategoriTka: cleanText(p.kategoriTka).slice(0, 30),
      statusValidasiTka: cleanText(p.statusValidasiTka).slice(0, 80),
      prestasi: cleanText(p.prestasi).slice(0, 80),
      pilihan1: cleanProdi(p.pilihan1),
      pilihan2: cleanProdi(p.pilihan2),
      cekProvinsi: cleanText(p.cekProvinsi).slice(0, 180),
      rekomendasiKompetitif: Array.isArray(p.rekomendasiKompetitif) ? p.rekomendasiKompetitif.slice(0, 3).map(cleanProdi) : [],
      rekomendasiAman: Array.isArray(p.rekomendasiAman) ? p.rekomendasiAman.slice(0, 3).map(cleanProdi) : [],
    };
    systemPrompt = buildSnbpSystemPrompt();
    userPrompt = 'Susun analisis strategis konsultasi SNBP + TKA dari data terverifikasi berikut:\n\n' + JSON.stringify(snbpStats);
    maxTokens = 650;
  } else {
    // ==========================================================
    // VALIDASI INPUT -- HANYA terima field statistik yang sudah
    // dihitung, TOLAK kalau ada raw text bebas yang bisa dipakai buat
    // "menyuntik" instruksi lain ke prompt (prompt injection dari data
    // siswa, mis. nama siswa yang sengaja diisi teks aneh-aneh).
    // ==========================================================
    const stats = {
      studentFirstName: cleanText(body.studentFirstName).slice(0, 40) || 'siswa',
      modulTitle: cleanText(body.modulTitle).slice(0, 120) || 'kuis ini',
      score: Number.isFinite(Number(body.score)) ? Number(body.score) : null,
      correctAnswers: Number.isFinite(Number(body.correctAnswers)) ? Number(body.correctAnswers) : null,
      totalQuestions: Number.isFinite(Number(body.totalQuestions)) ? Number(body.totalQuestions) : null,
      isAutoSubmit: Boolean(body.isAutoSubmit),
      unansweredCount: Number.isFinite(Number(body.unansweredCount)) ? Number(body.unansweredCount) : 0,
      byDifficulty: Array.isArray(body.byDifficulty)
        ? body.byDifficulty.slice(0, 5).map(d => ({
            label: cleanText(d?.label).slice(0, 30),
            accuracyPercent: Number.isFinite(Number(d?.accuracyPercent)) ? Number(d.accuracyPercent) : null,
          }))
        : [],
      byCompetency: Array.isArray(body.byCompetency)
        ? body.byCompetency.slice(0, 8).map(c => ({
            label: cleanText(c?.label).slice(0, 80),
            accuracyPercent: Number.isFinite(Number(c?.accuracyPercent)) ? Number(c.accuracyPercent) : null,
          }))
        : [],
    };

    if (stats.score === null) {
      return res.status(400).json({ success: false, error: 'Data skor wajib diisi.' });
    }
    userPrompt = buildUserPrompt(stats);
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ success: false, error: 'GROQ_API_KEY belum dikonfigurasi.' });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.4,
        max_tokens: maxTokens,
        stream: false,
      }),
      signal: controller.signal,
    });

    const responseText = await response.text();
    let data = null;
    try { data = responseText ? JSON.parse(responseText) : null; } catch (_) { data = null; }

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        error: 'Astro Gemilang gagal menyusun narasi.',
        diagnostics: { providerStatus: response.status, providerMessage: data?.error?.message || responseText?.slice(0, 300) || null },
      });
    }

    const rawContent = String(data?.choices?.[0]?.message?.content || '');
    const narrative = isSnbpMode
      ? rawContent.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
      : cleanText(rawContent);

    if (!narrative) {
      return res.status(502).json({ success: false, error: 'Narasi kosong dari Astro Gemilang.' });
    }

    return res.status(200).json({ success: true, narrative });

  } catch (error) {
    const isTimeout = error?.name === 'AbortError';
    return res.status(isTimeout ? 504 : 502).json({
      success: false,
      error: isTimeout ? 'Astro Gemilang terlalu lama merespons.' : 'Gagal terhubung ke Astro Gemilang.',
    });
  } finally {
    clearTimeout(timeoutId);
  }
}