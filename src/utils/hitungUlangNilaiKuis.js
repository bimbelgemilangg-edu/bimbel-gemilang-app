// src/utils/hitungUlangNilaiKuis.js
// ==============================================================================
// MESIN HITUNG ULANG NILAI KUIS (PURE JS)
// Dipakai saat tentor mengubah kunci jawaban / pembahasan pada kuis yang sudah
// terlanjur dikerjakan siswa. Mengoreksi ulang seluruh submission siswa sesuai
// kunci terbaru untuk semua 7 tipe soal (dengan skor parsial proporsional yang
// sama persis dengan StudentQuizView.jsx).
// ==============================================================================

import { pastikanIdSoalUnik } from './jaminIdSoalUnik.js';

export const normalizeShortAnswer = (s) =>
  String(s || '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normQuestionKey = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 90);

/**
 * Menilai ulang 1 butir soal terhadap objek soal terbaru dari dokumen kuis.
 */
export function nilaiUlangSatuButir(latestQ, userAnswer) {
  const type = latestQ?.type || 'multiple';
  let isCorrect = false;
  let partialFraction = 0;
  let partsCorrect = null;
  let partsTotal = null;

  if (type === 'truefalse') {
    const stmts = latestQ.statements || [];
    const total = stmts.length;
    let benar = 0;
    if (typeof userAnswer === 'object' && userAnswer !== null) {
      stmts.forEach((stmt, idx) => {
        if (userAnswer[idx] === stmt.isTrue) benar += 1;
      });
    }
    partsCorrect = benar;
    partsTotal = total;
    partialFraction = total > 0 ? benar / total : 0;
    isCorrect = total > 0 && benar === total;
  } else if (type === 'multiselect') {
    const correctArr = Array.isArray(latestQ.correctAnswers) ? latestQ.correctAnswers : [];
    if (Array.isArray(userAnswer)) {
      const sortedUser = [...userAnswer].sort((a, b) => a - b);
      const sortedCorrect = [...correctArr].sort((a, b) => a - b);
      isCorrect =
        sortedUser.length === sortedCorrect.length &&
        sortedUser.every((val, i) => val === sortedCorrect[i]);
    }
    partialFraction = isCorrect ? 1 : 0;
  } else if (type === 'shortanswer') {
    const expected = normalizeShortAnswer(latestQ.shortAnswer);
    const actual = normalizeShortAnswer(userAnswer);
    isCorrect = expected.length > 0 && actual === expected;
    partialFraction = isCorrect ? 1 : 0;
  } else if (type === 'causeeffect') {
    let benar = 0;
    if (userAnswer?.cause === latestQ.isCauseTrue) benar += 1;
    if (userAnswer?.effect === latestQ.isEffectTrue) benar += 1;
    partsCorrect = benar;
    partsTotal = 2;
    partialFraction = benar / 2;
    isCorrect = benar === 2;
  } else if (type === 'reading') {
    const subs = latestQ.subQuestions || [];
    const total = subs.length;
    let benar = 0;
    if (typeof userAnswer === 'object' && userAnswer !== null) {
      subs.forEach((sq, idx) => {
        if (userAnswer[idx] === sq.correct) benar += 1;
      });
    }
    partsCorrect = benar;
    partsTotal = total;
    partialFraction = total > 0 ? benar / total : 0;
    isCorrect = total > 0 && benar === total;
  } else if (type === 'matching') {
    const pairs = latestQ.matchingPairs || [];
    const total = pairs.length;
    let benar = 0;
    if (typeof userAnswer === 'object' && userAnswer !== null) {
      pairs.forEach((_p, idx) => {
        if (userAnswer[idx] === idx) benar += 1;
      });
    }
    partsCorrect = benar;
    partsTotal = total;
    partialFraction = total > 0 ? benar / total : 0;
    isCorrect = total > 0 && benar === total;
  } else {
    const kunci = latestQ.correctAnswer ?? latestQ.correct ?? 0;
    isCorrect = userAnswer === kunci;
    partialFraction = isCorrect ? 1 : 0;
  }

  return { isCorrect, partialFraction, partsCorrect, partsTotal };
}

/**
 * Menghitung ulang 1 dokumen submission (`jawaban_kuis`) memakai daftar soal
 * terbaru (`quizData`) dari dokumen kuis (`bimbel_modul`).
 */
export function hitungUlangSubmissionSiswa(submission, latestQuizData = []) {
  const detailsLama = Array.isArray(submission?.details) ? submission.details : [];
  const answersMap = submission?.answers && typeof submission.answers === 'object' ? submission.answers : {};
  const daftarTerbaru = Array.isArray(latestQuizData) ? latestQuizData : [];

  if (daftarTerbaru.length === 0 && detailsLama.length === 0) {
    return {
      changed: false,
      oldScore: submission?.score ?? 0,
      newScore: submission?.score ?? 0,
      correctAnswers: submission?.correctAnswers ?? 0,
      totalQuestions: submission?.totalQuestions ?? 0,
      details: detailsLama,
    };
  }

  // Deteksi apakah ada ID duplikat pada daftarTerbaru mentah (kuis lama) agar
  // pencocokan soal tidak pernah tertukar ke kunci jawaban soal lain.
  const rawIdCount = new Map();
  daftarTerbaru.forEach((q) => {
    if (q?.id !== undefined && q?.id !== null && String(q.id).trim() !== '') {
      const k = String(q.id);
      rawIdCount.set(k, (rawIdCount.get(k) || 0) + 1);
    }
  });
  const daftarUnik = pastikanIdSoalUnik(daftarTerbaru, {
    mode: 'deterministik',
    simpanOriginalIndex: true,
    prefix: 'sq',
  });

  // Indeks soal terbaru berdasarkan id unik, originalIndex, dan teks soal
  const latestById = new Map();
  const latestByOriginalIndex = new Map();
  const latestByText = new Map();
  daftarUnik.forEach((q, idx) => {
    const normalizedQ = {
      ...q,
      id: q.id ?? idx,
      originalIndex: q.originalIndex ?? idx,
      type: q.type || 'multiple',
      question: q.question || q.q || '',
      questionImage: q.questionImage || q.qImage || '',
      correctAnswer: q.correctAnswer ?? q.correct ?? 0,
      correctAnswers: Array.isArray(q.correctAnswers) ? q.correctAnswers : [],
      statements: Array.isArray(q.statements) ? q.statements : [],
      subQuestions: Array.isArray(q.subQuestions) ? q.subQuestions : [],
      matchingPairs: Array.isArray(q.matchingPairs) ? q.matchingPairs : [],
      shortAnswer: q.shortAnswer || '',
      cause: q.cause || '',
      effect: q.effect || '',
      isCauseTrue: q.isCauseTrue !== undefined ? Boolean(q.isCauseTrue) : true,
      isEffectTrue: q.isEffectTrue !== undefined ? Boolean(q.isEffectTrue) : true,
      explanation: q.explanation || '',
      options: Array.isArray(q.options) ? q.options : ['', '', '', ''],
      optionImages: Array.isArray(q.optionImages) ? q.optionImages : [],
      optionsAreImages: Boolean(q.optionsAreImages) || (Array.isArray(q.optionImages) && q.optionImages.some(Boolean)),
      readingText: q.readingText || '',
    };
    latestById.set(String(normalizedQ.id), normalizedQ);
    latestByOriginalIndex.set(idx, normalizedQ);
    const tKey = normQuestionKey(normalizedQ.question);
    if (tKey && !latestByText.has(tKey)) latestByText.set(tKey, normalizedQ);
  });

  // Gunakan urutan details lama jika ada (melestarikan soal yang benar-benar dikerjakan siswa)
  const sumberButir = detailsLama.length > 0 ? detailsLama : daftarUnik;
  let correctCount = 0;
  let pointsEarned = 0;

  const updatedDetails = sumberButir.map((oldItem, idx) => {
    const idKey = String(oldItem?.id ?? '');
    const tKey = normQuestionKey(oldItem?.question || oldItem?.q || '');
    const isAmbiguousRawId = (rawIdCount.get(idKey) || 0) > 1;
    const origIdx = oldItem?.originalIndex;
    const matchedLatest =
      (origIdx !== undefined && origIdx !== null ? latestByOriginalIndex.get(Number(origIdx)) : null) ||
      (!isAmbiguousRawId ? latestById.get(idKey) : null) ||
      (tKey ? latestByText.get(tKey) : null) ||
      latestById.get(idKey) ||
      (detailsLama.length === daftarUnik.length ? latestByOriginalIndex.get(idx) : null) ||
      null;

    const effectiveQ = matchedLatest || {
      ...oldItem,
      correctAnswer: oldItem?.correctAnswer ?? oldItem?.correct ?? 0,
    };

    const userAnswer =
      oldItem?.userAnswer !== undefined
        ? oldItem.userAnswer
        : answersMap[oldItem?.id] !== undefined
          ? answersMap[oldItem.id]
          : answersMap[effectiveQ.id];

    const hasil = nilaiUlangSatuButir(effectiveQ, userAnswer);
    if (hasil.isCorrect) correctCount += 1;
    pointsEarned += hasil.partialFraction;

    return {
      ...oldItem,
      id: effectiveQ.id ?? oldItem?.id ?? idx,
      type: effectiveQ.type || oldItem?.type || 'multiple',
      question: effectiveQ.question || oldItem?.question || '',
      questionImage: effectiveQ.questionImage ?? oldItem?.questionImage ?? '',
      options: effectiveQ.options || oldItem?.options || [],
      optionImages: effectiveQ.optionImages || oldItem?.optionImages || [],
      optionsAreImages: Boolean(effectiveQ.optionsAreImages ?? oldItem?.optionsAreImages),
      correctAnswer: effectiveQ.correctAnswer ?? null,
      correctAnswers: effectiveQ.correctAnswers || [],
      statements: effectiveQ.statements || [],
      shortAnswer: effectiveQ.shortAnswer || '',
      cause: effectiveQ.cause || '',
      effect: effectiveQ.effect || '',
      isCauseTrue: effectiveQ.isCauseTrue !== undefined ? effectiveQ.isCauseTrue : true,
      isEffectTrue: effectiveQ.isEffectTrue !== undefined ? effectiveQ.isEffectTrue : true,
      subQuestions: effectiveQ.subQuestions || [],
      readingText: effectiveQ.readingText || '',
      matchingPairs: effectiveQ.matchingPairs || [],
      explanation: effectiveQ.explanation || oldItem?.explanation || '',
      userAnswer: userAnswer !== undefined ? userAnswer : null,
      isCorrect: hasil.isCorrect,
      partialFraction: hasil.partialFraction,
      partsCorrect: hasil.partsCorrect,
      partsTotal: hasil.partsTotal,
      manualOverride: false,
    };
  });

  const totalQuestions = updatedDetails.length;
  const newScore = totalQuestions > 0 ? Math.round((pointsEarned / totalQuestions) * 100) : 0;
  const oldScore = Number(submission?.score ?? 0);
  const oldCorrect = Number(submission?.correctAnswers ?? 0);

  return {
    changed: newScore !== oldScore || correctCount !== oldCorrect,
    oldScore,
    newScore,
    correctAnswers: correctCount,
    totalQuestions,
    details: updatedDetails,
  };
}
