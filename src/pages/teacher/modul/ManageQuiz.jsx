// src/pages/teacher/modul/ManageQuiz.jsx
import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase';
import jsPDF from 'jspdf';
import { collection, addDoc, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, serverTimestamp, query, where } from "firebase/firestore";
import { 
  Plus, Trash2, CheckCircle, ArrowLeft, Save, FileText, X, 
  Calculator, Target, BookOpen, Users, Send, Settings, 
  Clock as ClockIcon, HelpCircle, Image, Upload, Calendar, 
  CalendarDays, AlertCircle, Eye, EyeOff, Lock, Unlock,
  Layers, Type, FileUp, Video, Rocket, Sparkles, Loader2,
  List, Table, Grid, Hash, AlignLeft, CheckSquare, Square,
  Edit3, FileQuestion, ArrowLeftRight, Undo2, Redo2,
  Search, UserPlus, Download, Printer, Zap
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { uploadElearningFile } from '../../../services/uploadService';
import BankSoalKisiKisiModal from './BankSoalKisiKisiModal';
import { hitungUlangSubmissionSiswa } from '../../../utils/hitungUlangNilaiKuis';
import { buatIdSoalUnik, pastikanIdSoalUnik } from '../../../utils/jaminIdSoalUnik';
import 'katex/dist/katex.min.css';
import katex from 'katex';
import { InlineMath, BlockMath } from 'react-katex';

// ============================================================
// 🔥 HELPER TANGGAL — FIX BUG TIMEZONE
// ============================================================
// 🔥 FIX BUG PENTING: sebelumnya default tanggal buka/tutup kuis dibuat
// pakai `date.toISOString().slice(0, 16)`. `toISOString()` SELALU
// mengonversi ke UTC, sementara `<input type="datetime-local">` butuh
// string dalam WAKTU LOKAL. Untuk WIB (UTC+7), efeknya: jam 00:00 lokal
// jadi "17:00 hari sebelumnya" pas di-slice, lalu saat dibaca ulang buat
// mengecek status kuis (`new Date(quizOpenDate)`), string itu di-parse
// lagi sebagai waktu LOKAL — jadi geser lagi 7 jam dari yang seharusnya.
// Ini akar dari keluhan "tanggal berantakan" / status kuis salah.
// Fix: helper ini membangun string datetime-local dari KOMPONEN WAKTU
// LOKAL (getFullYear/getHours/dst), bukan dari toISOString().
const toLocalInputValue = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

// ============================================================
// 🔥 TIPE SOAL
// ============================================================
const QUESTION_TYPES = [
  { id: 'multiple', label: 'Pilihan Ganda Biasa', icon: <CheckCircle size={14} />, color: '#3b82f6' },
  { id: 'truefalse', label: 'Tabel Benar/Salah', icon: <Table size={14} />, color: '#10b981' },
  { id: 'multiselect', label: 'Pilih Lebih dari Satu', icon: <CheckSquare size={14} />, color: '#8b5cf6' },
  { id: 'reading', label: 'Membaca Teks', icon: <AlignLeft size={14} />, color: '#f59e0b' },
  { id: 'shortanswer', label: 'Isian Singkat', icon: <Hash size={14} />, color: '#ef4444' },
  { id: 'causeeffect', label: 'Sebab Akibat', icon: <Grid size={14} />, color: '#06b6d4' },
  { id: 'matching', label: 'Menjodohkan', icon: <ArrowLeftRight size={14} />, color: '#ec4899' },
];

// ============================================================
// 🔥 RENDER MATH
// ============================================================
const renderMath = (text) => {
  if (!text) return null;
  const parts = text.split(/(\$\$.*?\$\$|\$.*?\$)/g);
  return parts.map((part, i) => {
    if (part.startsWith('$$') && part.endsWith('$$')) {
      try { return <BlockMath key={i} math={part.substring(2, part.length - 2)} />; }
      catch (_e) { return <span key={i} style={{color:'red'}}>{part}</span>; }
    } else if (part.startsWith('$') && part.endsWith('$')) {
      try { return <InlineMath key={i} math={part.substring(1, part.length - 1)} />; }
      catch (_e) { return <span key={i} style={{color:'red'}}>{part}</span>; }
    }
    // 🔥 FIX: bagian non-math -- prompt AI sekarang udah dilarang pakai
    // markdown, TAPI ini lapis jaga-jaga kedua kalau suatu saat masih
    // kelolos (model AI beda, arahan guru yang aneh-aneh, dll). Tanpa ini,
    // "**Perlakuan A**" nongol mentah dengan bintangnya dan bikin guru
    // bingung baca soal -- sekarang **teks** beneran dirender tebal, dan
    // baris baru (\n) jadi line break asli, bukan simbol mentah.
    const lines = part.split('\n');
    return (
      <React.Fragment key={i}>
        {lines.map((line, li) => {
          const boldParts = line.split(/(\*\*.+?\*\*)/g);
          return (
            <React.Fragment key={li}>
              {boldParts.map((bp, bi) =>
                bp.startsWith('**') && bp.endsWith('**') && bp.length > 4
                  ? <strong key={bi}>{bp.slice(2, -2)}</strong>
                  : bp
              )}
              {li < lines.length - 1 && <br />}
            </React.Fragment>
          );
        })}
      </React.Fragment>
    );
  });
};

// Template soal kosong (dipakai di banyak tempat)
const emptyQuestion = (idx = 0) => ({
  id: buatIdSoalUnik('mq', idx),
  type: 'multiple',
  q: '',
  qImage: '',
  options: ['', '', '', ''],
  optionImages: ['', '', '', ''],
  correct: 0,
  correctAnswers: [],
  explanation: '',
  statements: [{ text: '', isTrue: true }],
  readingText: '',
  subQuestions: [{ q: '', options: ['', '', '', ''], correct: 0 }],
  shortAnswer: '',
  cause: '',
  effect: '',
  isCauseTrue: true,
  isEffectTrue: true,
  needsManualAnswer: false,
  // 🔥 BARU: penanda dari AI Generate ("Generate dari Topik") kalau soal ini
  // sebaiknya dilengkapi gambar/diagram akurat oleh guru. Kosong/false untuk
  // soal yang dibuat manual (gak relevan).
  needsImage: false,
  imageHint: '',
  imageSource: null,
  researchBacked: false,
  researchSources: [],
  visualRequired: false,
  visualKind: 'none',
  optionsAreImages: false,
  matchingPairs: [{ left: '', right: '' }, { left: '', right: '' }]
});

// ============================================================
// 🔥 BARU: DOWNLOAD SOAL & JAWABAN LENGKAP (PDF)
// ============================================================
// KENAPA DITAMBAHKAN: kasus nyata -- Guru A gak bisa hadir buat bahas
// pembahasan try out yang dia bikin sendiri, digantikan Guru C. Daripada
// Guru C harus masuk akun Guru A (risiko gak sengaja ubah/hapus data guru
// lain), Guru A (atau admin) tinggal download PDF ini SEKALI dan kirim
// lewat WhatsApp/email ke Guru C -- isinya semua soal, opsi, KUNCI
// JAWABAN, dan pembahasan, dari SEMUA tipe soal (bukan cuma pilihan
// ganda). Guru C bisa langsung pegang PDF ini pas ngajar tanpa pernah
// nyentuh dashboard Guru A sama sekali.
const TYPE_LABELS_PDF_QUIZ = {
  multiple: 'Pilihan Ganda',
  truefalse: 'Tabel Benar/Salah',
  multiselect: 'Pilih Lebih dari Satu',
  reading: 'Membaca Teks',
  shortanswer: 'Isian Singkat',
  causeeffect: 'Sebab Akibat',
  matching: 'Menjodohkan',
};

// 🔥 BARU: jsPDF TIDAK BISA render rumus LaTeX/KaTeX beneran (beda dari
// tampilan di layar guru/siswa yang pakai KaTeX buat nge-render simbol
// matematika visual) -- kalau teks mentah "$\frac{v \times t}{2}$" langsung
// ditulis ke PDF, hasilnya persis kode aslinya yang berantakan dibaca,
// bukan simbol matematika. Fungsi ini mengonversi notasi LaTeX yang PALING
// SERING dipakai di soal (pecahan, kali, subscript/superscript, \text{},
// implies, dll) jadi teks biasa yang tetap kebaca jelas walau gak
// se-rapi rendering visual asli. Gak lengkap 100% buat LaTeX yang rumit
// banget, tapi jauh lebih baik daripada kode mentah apa adanya.
const latexToPlainTextForPdf = (raw = '') => {
  let s = String(raw || '');
  // \text{...} -> isinya doang
  s = s.replace(/\\text\{([^}]*)\}/g, '$1');
  // \frac{a}{b} -> (a)/(b)
  s = s.replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)');
  // \sqrt{a} -> √(a)
  s = s.replace(/\\sqrt\{([^}]*)\}/g, '√($1)');
  // operator umum
  s = s
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\approx/g, '≈')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\implies/g, '⟹')
    .replace(/\\rightarrow/g, '→')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\eta/g, 'η')
    .replace(/\\pi/g, 'π')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\theta/g, 'θ')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\%/g, '%');
  // subscript/superscript sederhana: X_1 -> X1, X^2 -> X^2 (dibiarkan
  // simple, cukup dihapus kurung kurawalnya kalau ada)
  s = s.replace(/_\{([^}]*)\}/g, '$1').replace(/\^\{([^}]*)\}/g, '^$1');
  s = s.replace(/_([a-zA-Z0-9])/g, '$1');
  // buang delimiter dolar & kurung kurawal sisa yang gak kepakai fungsi di atas
  s = s.replace(/\$\$/g, '').replace(/\$/g, '');
  s = s.replace(/\\left|\\right/g, '');
  s = s.replace(/[{}]/g, '');
  return s;
};

// 🔥 Coba unduh gambar & ubah jadi data URI buat ditempel ke PDF. Gambar
// tersimpan di Firebase Storage, dan environment ini sudah pernah
// kejadian gagal load gambar gara-gara CORS -- jadi ini WAJIB dibungkus
// try/catch. Kalau gagal, PDF tetap lanjut jalan (skip gambar itu, kasih
// catatan link-nya) daripada bikin seluruh proses download gagal total.
const loadImageForPdf = async (url) => {
  if (!url) return null;
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const dims = await new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve({ w: 120, h: 90 });
      img.src = dataUrl;
    });
    return { dataUrl, ...dims };
  } catch (e) {
    console.error('Gagal muat gambar buat PDF:', url, e);
    return null;
  }
};

const generateQuizAnswerKeyPDF = async (quizTitle, quizSubject, questions, quizMode, difficulty, includeAnswerKey = true) => {
  const validQuestions = questions.filter(q => q.q.trim() || q.qImage);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let y = 20;

  const ensureSpace = (needed) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 20;
    }
  };

  // Header
  if (includeAnswerKey) {
    doc.setFillColor(103, 58, 183);
  } else {
    doc.setFillColor(30, 41, 59);
  }
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont(undefined, 'bold');
  doc.text(includeAnswerKey ? 'SOAL & KUNCI JAWABAN LENGKAP' : 'NASKAH SOAL LATIHAN / EVALUASI', marginX, 11);
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.text(
    includeAnswerKey
      ? 'Bimbel Gemilang - Dokumen internal guru (bukan untuk siswa)'
      : 'Bimbel Gemilang - Naskah bersih untuk dikerjakan siswa',
    marginX,
    18
  );
  doc.setTextColor(30, 41, 59);
  y = 32;

  doc.setFontSize(12);
  doc.setFont(undefined, 'bold');
  doc.text(quizTitle || 'Kuis', marginX, y);
  y += 6;
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Mapel: ${quizSubject || '-'}  |  Jumlah soal: ${validQuestions.length}  |  Tingkat: ${difficulty || '-'}  |  Tanggal: ${new Date().toLocaleDateString('id-ID')}`, marginX, y);
  doc.setTextColor(30, 41, 59);
  y += 6;

  if (!includeAnswerKey) {
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, y, contentWidth, 10, 2, 2);
    doc.setFontSize(9);
    doc.text('Nama Siswa: _______________________________    Kelas/Rombel: ____________    Nilai: ______', marginX + 3, y + 6.5);
    y += 14;
  } else {
    y += 2;
  }

  for (let idx = 0; idx < validQuestions.length; idx++) {
    const q = validQuestions[idx];
    ensureSpace(20);

    // Nomor + tipe soal
    doc.setFillColor(243, 232, 255);
    doc.roundedRect(marginX, y - 4, 28, 6, 2, 2, 'F');
    doc.setFontSize(8.5);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(103, 58, 183);
    doc.text(`Soal ${idx + 1}`, marginX + 3, y);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(TYPE_LABELS_PDF_QUIZ[q.type] || q.type, marginX + 32, y);
    doc.setTextColor(30, 41, 59);
    y += 6;

    // Teks soal (rumus LaTeX dikonversi dulu ke teks biasa -- jsPDF gak bisa
    // render LaTeX beneran, lihat penjelasan lengkap di latexToPlainTextForPdf())
    doc.setFontSize(10.5);
    doc.setFont(undefined, 'bold');
    const qLines = doc.splitTextToSize(latexToPlainTextForPdf(q.q) || '(soal bergambar)', contentWidth);
    ensureSpace(qLines.length * 5 + 4);
    doc.text(qLines, marginX, y);
    y += qLines.length * 5 + 2;
    doc.setFont(undefined, 'normal');

    // Gambar soal (kalau ada)
    if (q.qImage) {
      const img = await loadImageForPdf(q.qImage);
      if (img) {
        const maxW = 80, maxH = 60;
        let w = img.w, h = img.h;
        const scale = Math.min(maxW / w, maxH / h, 1);
        w *= scale; h *= scale;
        ensureSpace(h + 4);
        try {
          doc.addImage(img.dataUrl, 'PNG', marginX, y, w, h);
          y += h + 4;
        } catch (_e) {
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text('[Gambar gagal ditempel - buka link di editor kuis]', marginX, y);
          doc.setTextColor(30, 41, 59);
          y += 5;
        }
      } else {
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text('[Gambar tidak dapat dimuat - cek langsung di editor kuis]', marginX, y);
        doc.setTextColor(30, 41, 59);
        y += 5;
      }
    }

    doc.setFontSize(9.5);

    // ===== BODY PER TIPE SOAL =====
    if (q.type === 'multiple') {
      if (q.optionsAreImages) {
        for (let oi = 0; oi < q.options.length; oi++) {
          const letter = String.fromCharCode(65 + oi);
          const isCorrect = includeAnswerKey && q.correct === oi;
          ensureSpace(10);
          doc.setFont(undefined, isCorrect ? 'bold' : 'normal');
          doc.setTextColor(isCorrect ? 16 : 30, isCorrect ? 129 : 41, isCorrect ? 76 : 59);
          doc.text(`${letter}. ${isCorrect ? '(KUNCI JAWABAN)' : '(gambar opsi - lihat di editor kuis)'}`, marginX + 3, y);
          doc.setTextColor(30, 41, 59);
          y += 5;
        }
      } else {
        (q.options || []).forEach((opt, oi) => {
          const letter = String.fromCharCode(65 + oi);
          const isCorrect = includeAnswerKey && q.correct === oi;
          const lines = doc.splitTextToSize(`${letter}. ${latexToPlainTextForPdf(opt) || '-'}${isCorrect ? '   (KUNCI)' : ''}`, contentWidth - 6);
          ensureSpace(lines.length * 5);
          doc.setFont(undefined, isCorrect ? 'bold' : 'normal');
          if (isCorrect) doc.setTextColor(16, 129, 76); else doc.setTextColor(51, 65, 85);
          doc.text(lines, marginX + 3, y);
          doc.setTextColor(30, 41, 59);
          y += lines.length * 5;
        });
      }
    } else if (q.type === 'multiselect') {
      (q.options || []).forEach((opt, oi) => {
        const letter = String.fromCharCode(65 + oi);
        const isCorrect = includeAnswerKey && (q.correctAnswers || []).includes(oi);
        const lines = doc.splitTextToSize(`${letter}. ${latexToPlainTextForPdf(opt) || '-'}${isCorrect ? '   (KUNCI)' : ''}`, contentWidth - 6);
        ensureSpace(lines.length * 5);
        doc.setFont(undefined, isCorrect ? 'bold' : 'normal');
        if (isCorrect) doc.setTextColor(16, 129, 76); else doc.setTextColor(51, 65, 85);
        doc.text(lines, marginX + 3, y);
        doc.setTextColor(30, 41, 59);
        y += lines.length * 5;
      });
    } else if (q.type === 'truefalse') {
      (q.statements || []).forEach((stmt, si) => {
        const suffix = includeAnswerKey
          ? `   [Kunci: ${stmt.isTrue ? 'BENAR' : 'SALAH'}]`
          : '   [  ] Benar   [  ] Salah';
        const lines = doc.splitTextToSize(`${si + 1}. ${latexToPlainTextForPdf(stmt.text) || '-'}${suffix}`, contentWidth - 6);
        ensureSpace(lines.length * 5);
        doc.setFont(undefined, 'normal');
        doc.setTextColor(51, 65, 85);
        doc.text(lines, marginX + 3, y);
        doc.setTextColor(30, 41, 59);
        y += lines.length * 5;
      });
    } else if (q.type === 'shortanswer') {
      ensureSpace(6);
      if (includeAnswerKey) {
        doc.setFont(undefined, 'bold');
        doc.setTextColor(16, 129, 76);
        doc.text(`Kunci Jawaban: ${latexToPlainTextForPdf(q.shortAnswer) || '-'}`, marginX + 3, y);
      } else {
        doc.setFont(undefined, 'normal');
        doc.setTextColor(51, 65, 85);
        doc.text('Jawaban: ____________________________________________', marginX + 3, y);
      }
      doc.setTextColor(30, 41, 59);
      y += 6;
    } else if (q.type === 'causeeffect') {
      ensureSpace(12);
      doc.setFont(undefined, 'normal');
      const causeLines = doc.splitTextToSize(`SEBAB: ${latexToPlainTextForPdf(q.cause) || '-'}${includeAnswerKey ? `   [${q.isCauseTrue ? 'BENAR' : 'SALAH'}]` : ''}`, contentWidth - 6);
      doc.text(causeLines, marginX + 3, y);
      y += causeLines.length * 5;
      const effectLines = doc.splitTextToSize(`AKIBAT: ${latexToPlainTextForPdf(q.effect) || '-'}${includeAnswerKey ? `   [${q.isEffectTrue ? 'BENAR' : 'SALAH'}]` : ''}`, contentWidth - 6);
      ensureSpace(effectLines.length * 5);
      doc.text(effectLines, marginX + 3, y);
      y += effectLines.length * 5;
    } else if (q.type === 'matching') {
      (q.matchingPairs || []).forEach((p, pi) => {
        const lines = doc.splitTextToSize(
          includeAnswerKey
            ? `${pi + 1}. ${latexToPlainTextForPdf(p.left) || '-'}  ->  ${latexToPlainTextForPdf(p.right) || '-'}`
            : `${pi + 1}. ${latexToPlainTextForPdf(p.left) || '-'}  ->  _____________________`,
          contentWidth - 6
        );
        ensureSpace(lines.length * 5);
        doc.text(lines, marginX + 3, y);
        y += lines.length * 5;
      });
    } else if (q.type === 'reading') {
      if (q.readingText) {
        ensureSpace(10);
        doc.setFont(undefined, 'italic');
        doc.setTextColor(100, 116, 139);
        const rLines = doc.splitTextToSize(latexToPlainTextForPdf(q.readingText), contentWidth - 6);
        doc.text(rLines, marginX + 3, y);
        doc.setTextColor(30, 41, 59);
        y += rLines.length * 5 + 2;
      }
      (q.subQuestions || []).forEach((sq, sqi) => {
        doc.setFont(undefined, 'bold');
        const sqLines = doc.splitTextToSize(`${sqi + 1}. ${latexToPlainTextForPdf(sq.q) || '-'}`, contentWidth - 6);
        ensureSpace(sqLines.length * 5);
        doc.text(sqLines, marginX + 3, y);
        y += sqLines.length * 5;
        doc.setFont(undefined, 'normal');
        (sq.options || []).forEach((opt, oi) => {
          const letter = String.fromCharCode(65 + oi);
          const isCorrect = includeAnswerKey && sq.correct === oi;
          const lines = doc.splitTextToSize(`   ${letter}. ${latexToPlainTextForPdf(opt) || '-'}${isCorrect ? '  (KUNCI)' : ''}`, contentWidth - 10);
          ensureSpace(lines.length * 5);
          if (isCorrect) doc.setTextColor(16, 129, 76); else doc.setTextColor(51, 65, 85);
          doc.text(lines, marginX + 6, y);
          doc.setTextColor(30, 41, 59);
          y += lines.length * 5;
        });
      });
    }

    // Pembahasan (hanya untuk dokumen kunci guru)
    if (includeAnswerKey && q.explanation) {
      ensureSpace(10);
      y += 1;
      doc.setFillColor(238, 242, 255);
      const expLines = doc.splitTextToSize(`Pembahasan: ${latexToPlainTextForPdf(q.explanation)}`, contentWidth - 8);
      const boxH = expLines.length * 4.6 + 4;
      ensureSpace(boxH);
      doc.roundedRect(marginX, y - 3, contentWidth, boxH, 2, 2, 'F');
      doc.setFontSize(8.5);
      doc.setTextColor(67, 56, 202);
      doc.text(expLines, marginX + 3, y + 1);
      doc.setTextColor(30, 41, 59);
      doc.setFontSize(9.5);
      y += boxH + 2;
    }

    // Separator antar soal
    y += 3;
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 6;
  }

  // Footer di semua halaman
  const pageCount = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      includeAnswerKey
        ? 'Dokumen internal guru - berisi kunci jawaban lengkap, JANGAN dibagikan ke siswa.'
        : 'Bimbel Gemilang - Kerjakan dengan jujur dan teliti.',
      marginX,
      pageHeight - 8
    );
    doc.text(`Halaman ${p}/${pageCount}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  const safeName = String(quizTitle || 'Kuis').replace(/[^a-z0-9]/gi, '_');
  doc.save(includeAnswerKey ? `Soal_Jawaban_${safeName}.pdf` : `Naskah_Soal_${safeName}.pdf`);
};

// ============================================================
// 🖨️ PRINT LANGSUNG NASKAH SOAL / KUNCI (A4 SIAP CETAK BROWSER)
// ============================================================
const escapeHtmlPrint = (str = '') =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const renderHtmlWithKatexForPrint = (rawText) => {
  if (!rawText) return '';
  const cleaned = String(rawText)
    .replace(/📖\s*Bacaan\s*:/gi, 'Bacaan:')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .trim();
  const parts = cleaned.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+?\$)/g);
  return parts
    .map((part) => {
      if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
        try {
          return katex.renderToString(part.slice(2, -2), { displayMode: true, throwOnError: false });
        } catch (_e) {
          return escapeHtmlPrint(part);
        }
      }
      if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
        try {
          return katex.renderToString(part.slice(1, -1), { displayMode: false, throwOnError: false });
        } catch (_e) {
          return escapeHtmlPrint(part);
        }
      }
      return escapeHtmlPrint(part)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br/>');
    })
    .join('');
};

const splitTextForImagePlacement = (rawText) => {
  const text = String(rawText || '').trim();
  if (!text) return { before: '', after: '' };
  const refRegex = /\n+\s*(?=(?:Berdasarkan|Dari|Perhatikan kembali|Amati kembali|Sesuai)\s+(?:informasi\s+pada\s+)?(?:gambar|grafik|diagram|tabel|ilustrasi)\s+di\s+atas\b)/i;
  const match = refRegex.exec(text);
  if (match && match.index > 0) {
    return {
      before: text.slice(0, match.index).trim(),
      after: text.slice(match.index).trim(),
    };
  }
  const belowRegex = /(?:gambar|grafik|diagram|tabel|ilustrasi)\s+(?:di\s+bawah\s+ini|berikut(?:\s+ini)?)[^.\n]*[.:!]\s*\n+/i;
  const belowMatch = belowRegex.exec(text);
  if (belowMatch) {
    const splitAt = belowMatch.index + belowMatch[0].length;
    const before = text.slice(0, splitAt).trim();
    const after = text.slice(splitAt).trim();
    if (before && after) return { before, after };
  }
  return { before: '', after: text };
};

const printQuizHtmlDocument = ({ quizTitle, quizSubject, targetRombel, questions, includeAnswerKey = false }) => {
  const validQuestions = (questions || []).filter((q) => (q.q || '').trim() || q.qImage);
  if (validQuestions.length === 0) {
    alert('❌ Belum ada soal untuk dicetak.');
    return;
  }
  const win = window.open('', '_blank', 'width=1060,height=820');
  if (!win) {
    alert('⚠️ Izinkan pop-up browser agar jendela Naskah Cetak / PDF Bimbel Gemilang bisa terbuka.');
    return;
  }
  const logoUrl = `${window.location.origin}/pwa-192x192.png`;
  const tanggal = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const katexCssHref = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';

  const soalHtml = validQuestions
    .map((q, idx) => {
      const imgHtml = q.qImage
        ? `<div class="q-img"><img src="${escapeHtmlPrint(q.qImage)}" alt="Gambar soal ${idx + 1}" /></div>`
        : '';
      const { before: qBeforeRaw, after: qAfterRaw } = q.qImage
        ? splitTextForImagePlacement(q.q || '')
        : { before: '', after: q.q || '' };
      const qBeforeHtml = qBeforeRaw ? `<div class="soal-text">${renderHtmlWithKatexForPrint(qBeforeRaw)}</div>` : '';
      const qAfterHtml = qAfterRaw
        ? `<div class="soal-text">${renderHtmlWithKatexForPrint(qAfterRaw)}</div>`
        : (!qBeforeRaw ? `<div class="soal-text">(Perhatikan gambar berikut)</div>` : '');

      let bodyHtml = '';
      if (q.type === 'multiple' || q.type === 'multiselect') {
        const isMulti = q.type === 'multiselect';
        const items = (q.options || [])
          .map((opt, oi) => {
            const letter = String.fromCharCode(65 + oi);
            const isCorrect = includeAnswerKey && (isMulti ? (q.correctAnswers || []).includes(oi) : q.correct === oi);
            const optImg = q.optionImages?.[oi]
              ? `<br/><img src="${escapeHtmlPrint(q.optionImages[oi])}" class="opt-img" />`
              : '';
            const optTextHtml = renderHtmlWithKatexForPrint(opt || '') || (optImg ? '' : '-');
            return `<div class="opt ${isCorrect ? 'opt-correct' : ''}"><span class="opt-key">${letter}.</span><div class="opt-val">${optTextHtml}${optImg}${isCorrect ? ' <span class="badge-kunci">✓ KUNCI</span>' : ''}</div></div>`;
          })
          .join('');
        bodyHtml = `<div class="opts">${items}</div>`;
      } else if (q.type === 'truefalse') {
        const rows = (q.statements || [])
          .map((st, si) => {
            const statusHtml = includeAnswerKey
              ? `<td class="tf-ans ${st.isTrue ? 'k-benar' : 'k-salah'}">${st.isTrue ? 'BENAR' : 'SALAH'}</td>`
              : `<td class="tf-box">☐ B &nbsp; ☐ S</td>`;
            return `<tr><td style="text-align:center;width:24px;">${si + 1}</td><td>${renderHtmlWithKatexForPrint(st.text || '-')}</td>${statusHtml}</tr>`;
          })
          .join('');
        bodyHtml = `<table class="tf-tbl"><thead><tr><th>No</th><th>Pernyataan</th><th style="width:86px;text-align:center;">${includeAnswerKey ? 'Kunci' : 'B / S'}</th></tr></thead><tbody>${rows}</tbody></table>`;
      } else if (q.type === 'shortanswer') {
        bodyHtml = includeAnswerKey
          ? `<div class="short-kunci"><strong>Kunci Jawaban:</strong> ${renderHtmlWithKatexForPrint(q.shortAnswer || '-')}</div>`
          : `<div class="short-line">Jawaban: __________________________________________</div>`;
      } else if (q.type === 'causeeffect') {
        bodyHtml = `
          <div class="ce-box">
            <div><strong>SEBAB:</strong> ${renderHtmlWithKatexForPrint(q.cause || '-')} ${includeAnswerKey ? `<span class="badge-kunci">${q.isCauseTrue ? 'BENAR' : 'SALAH'}</span>` : ''}</div>
            <div style="margin-top:4px;"><strong>AKIBAT:</strong> ${renderHtmlWithKatexForPrint(q.effect || '-')} ${includeAnswerKey ? `<span class="badge-kunci">${q.isEffectTrue ? 'BENAR' : 'SALAH'}</span>` : ''}</div>
          </div>`;
      } else if (q.type === 'matching') {
        const rows = (q.matchingPairs || [])
          .map((p, pi) => `<tr><td style="width:24px;text-align:center;">${pi + 1}</td><td>${renderHtmlWithKatexForPrint(p.left || '-')}</td><td>${includeAnswerKey ? `<strong>${renderHtmlWithKatexForPrint(p.right || '-')}</strong>` : '____________________'}</td></tr>`)
          .join('');
        bodyHtml = `<table class="tf-tbl"><thead><tr><th>No</th><th>Pernyataan</th><th>${includeAnswerKey ? 'Pasangan Benar' : 'Pasangan'}</th></tr></thead><tbody>${rows}</tbody></table>`;
      } else if (q.type === 'reading') {
        const bacaanBox = q.readingText
          ? `<div class="reading-box"><strong>Teks Bacaan:</strong><br/>${renderHtmlWithKatexForPrint(q.readingText)}</div>`
          : '';
        const subs = (q.subQuestions || [])
          .map((sq, si) => {
            const subOpts = (sq.options || [])
              .map((o, oi) => {
                const isC = includeAnswerKey && sq.correct === oi;
                return `<div class="opt ${isC ? 'opt-correct' : ''}"><span class="opt-key">${String.fromCharCode(65 + oi)}.</span><div class="opt-val">${renderHtmlWithKatexForPrint(o || '-')}${isC ? ' <span class="badge-kunci">✓</span>' : ''}</div></div>`;
              })
              .join('');
            return `<div style="margin-top:6px;"><strong>${si + 1}) ${renderHtmlWithKatexForPrint(sq.q || '-')}</strong><div class="opts">${subOpts}</div></div>`;
          })
          .join('');
        bodyHtml = `${bacaanBox}${subs}`;
      }

      const expHtml = includeAnswerKey && q.explanation
        ? `<div class="exp"><strong>Pembahasan:</strong><br/>${renderHtmlWithKatexForPrint(q.explanation)}</div>`
        : '';

      return `
        <article class="soal-item">
          <div class="soal-head">
            <span class="soal-no">${idx + 1}</span>
            <span class="soal-tipe">${escapeHtmlPrint(TYPE_LABELS_PDF_QUIZ[q.type] || q.type)}</span>
          </div>
          ${qBeforeHtml}
          ${imgHtml}
          ${qAfterHtml}
          ${bodyHtml}
          ${expHtml}
        </article>`;
    })
    .join('');

  win.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${includeAnswerKey ? 'Kunci & Pembahasan' : 'Naskah Soal'} - ${escapeHtmlPrint(quizTitle || 'Kuis')} | Bimbel Gemilang</title>
  <link rel="stylesheet" href="${katexCssHref}" />
  <style id="page-size-style">@page { size: A4 portrait; margin: 11mm 12mm; }</style>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
      color: #0f172a;
      margin: 0;
      background: #e2e8f0;
      font-size: 10pt;
      line-height: 1.48;
    }
    .toolbar {
      position: sticky; top: 0; z-index: 999;
      background: #0f172a; color: #fff;
      padding: 10px 18px;
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;
      box-shadow: 0 4px 16px rgba(0,0,0,0.25);
    }
    .tb-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .tb-label { font-size: 11px; color: #94a3b8; font-weight: 700; }
    .tb-btn {
      background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
      padding: 6px 12px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer;
    }
    .tb-btn.active { background: #4f46e5; border-color: #818cf8; color: #fff; }
    .tb-print {
      background: linear-gradient(135deg, #10b981, #059669); color: #fff; border: none;
      padding: 8px 18px; border-radius: 8px; font-size: 12.5px; font-weight: 800; cursor: pointer;
      box-shadow: 0 4px 12px rgba(16,185,129,0.35);
    }
    .sheet {
      max-width: 210mm;
      min-height: 297mm;
      margin: 16px auto;
      background: #fff;
      padding: 12mm 13mm;
      box-shadow: 0 8px 30px rgba(15,23,42,0.16);
      position: relative;
    }
    .kop {
      display: flex; align-items: center; gap: 12px;
      border-bottom: 3px double #1e293b;
      padding-bottom: 9px; margin-bottom: 10px;
    }
    .kop img { width: 48px; height: 48px; border-radius: 50%; object-fit: cover; border: 2px solid #4f46e5; }
    .kop-brand { font-size: 9pt; font-weight: 800; letter-spacing: 1px; color: #4f46e5; text-transform: uppercase; }
    .kop-title { font-size: 13.5pt; font-weight: 900; color: #0f172a; margin: 1px 0 0; }
    .kop-sub { font-size: 8.5pt; color: #475569; margin: 2px 0 0; }
    .badge-doc {
      margin-left: auto; padding: 5px 11px; border-radius: 6px;
      font-size: 8.5pt; font-weight: 800; letter-spacing: 0.4px;
      background: ${includeAnswerKey ? '#ede9fe' : '#f1f5f9'};
      color: ${includeAnswerKey ? '#5b21b6' : '#0f172a'};
      border: 1.5px solid ${includeAnswerKey ? '#c4b5fd' : '#94a3b8'};
      white-space: nowrap;
    }
    .meta {
      display: flex; flex-wrap: wrap; gap: 12px; font-size: 9pt; color: #334155;
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;
      padding: 6px 10px; margin-bottom: 10px;
    }
    .identitas {
      border: 1.5px solid #475569; border-radius: 6px;
      padding: 7px 12px; margin-bottom: 12px;
      font-size: 9.5pt; font-weight: 600;
      display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .soal-grid.cols-1 { column-count: 1; }
    .soal-grid.cols-2 { column-count: 2; column-gap: 7mm; column-rule: 0.75px solid #cbd5e1; }
    .soal-item {
      break-inside: avoid; page-break-inside: avoid;
      margin-bottom: 11px; padding-bottom: 9px;
      border-bottom: 1px dashed #e2e8f0;
    }
    .soal-head { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
    .soal-no {
      background: #1e293b; color: #fff; font-size: 8.5pt; font-weight: 800;
      min-width: 22px; height: 20px; padding: 0 6px; border-radius: 4px;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .soal-tipe { font-size: 8pt; color: #64748b; font-weight: 700; text-transform: uppercase; letter-spacing: 0.3px; }
    .soal-text { font-weight: 500; margin-bottom: 6px; color: #0f172a; overflow-wrap: anywhere; }
    .q-img { margin: 5px 0 7px; text-align: center; }
    .q-img img { max-width: 100%; max-height: 175px; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 6px; }
    .opts { display: flex; flex-direction: column; gap: 3px; padding-left: 2px; }
    .opt { display: flex; align-items: flex-start; gap: 6px; font-size: 9.5pt; padding: 2px 4px; border-radius: 4px; }
    .opt-key { font-weight: 800; color: #334155; flex-shrink: 0; }
    .opt-val { flex: 1; overflow-wrap: anywhere; }
    .opt-correct { color: #065f46; font-weight: 700; background: #ecfdf5; border: 1px solid #a7f3d0; }
    .opt-img { max-height: 80px; max-width: 100%; margin-top: 3px; border-radius: 4px; border: 1px solid #e2e8f0; }
    .badge-kunci { font-size: 7.5pt; background: #10b981; color: #fff; padding: 1px 5px; border-radius: 3px; margin-left: 4px; font-weight: 800; }
    .tf-tbl { width: 100%; border-collapse: collapse; margin-top: 5px; font-size: 9pt; }
    .tf-tbl th, .tf-tbl td { border: 1px solid #94a3b8; padding: 4px 6px; vertical-align: top; }
    .tf-tbl th { background: #f1f5f9; font-weight: 800; }
    .tf-box { text-align: center; white-space: nowrap; font-weight: 600; }
    .tf-ans { text-align: center; font-weight: 800; }
    .k-benar { color: #059669; }
    .k-salah { color: #dc2626; }
    .ce-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; font-size: 9pt; }
    .reading-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; font-size: 9pt; margin-bottom: 6px; }
    .short-line { margin-top: 6px; font-size: 9.5pt; }
    .short-kunci { margin-top: 5px; padding: 5px 8px; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; border-radius: 5px; font-size: 9pt; }
    .exp { margin-top: 6px; padding: 6px 8px; background: #eef2ff; border-left: 3px solid #4f46e5; border-radius: 4px; font-size: 8.8pt; color: #312e81; overflow-wrap: anywhere; }
    .katex { font-size: 1em; }
    .footer-note { margin-top: 12px; padding-top: 6px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 8pt; color: #64748b; }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .sheet { max-width: none; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="tb-group">
      <span class="tb-label">Tata Letak:</span>
      <button id="btn-col-2" class="tb-btn active" onclick="setCols(2)">📰 2 Kolom (Hemat Kertas)</button>
      <button id="btn-col-1" class="tb-btn" onclick="setCols(1)">📄 1 Kolom (Lega)</button>
      <span class="tb-label" style="margin-left:8px;">Kertas:</span>
      <button id="btn-a4" class="tb-btn active" onclick="setPaper('A4')">A4</button>
      <button id="btn-f4" class="tb-btn" onclick="setPaper('F4')">F4 / Folio</button>
    </div>
    <button class="tb-print" onclick="window.print()">🖨️ Cetak / Simpan PDF</button>
  </div>

  <div class="sheet" id="sheet">
    <div class="kop">
      <img src="${logoUrl}" alt="Logo Bimbel Gemilang" onerror="this.style.display='none'" />
      <div>
        <div class="kop-brand">Bimbingan Belajar Gemilang · Dokumen Resmi Kelas</div>
        <div class="kop-title">${escapeHtmlPrint(quizTitle || 'LATIHAN & EVALUASI SOAL')}</div>
        <div class="kop-sub">${includeAnswerKey ? 'Pegangan Tentor — Dilengkapi Kunci Jawaban & Pembahasan' : 'Naskah Soal Latihan / Evaluasi Siswa'}</div>
      </div>
      <div class="badge-doc">${includeAnswerKey ? 'KUNCI TENTOR' : 'NASKAH SISWA'}</div>
    </div>
    <div class="meta">
      <span><strong>Mata Pelajaran:</strong> ${escapeHtmlPrint(quizSubject || '-')}</span>
      ${targetRombel ? `<span><strong>Kelas / Rombel:</strong> ${escapeHtmlPrint(targetRombel)}</span>` : ''}
      <span><strong>Jumlah Soal:</strong> ${validQuestions.length} butir</span>
      <span><strong>Tanggal:</strong> ${tanggal}</span>
    </div>
    ${!includeAnswerKey ? `<div class="identitas"><span>Nama Siswa: _____________________________</span><span>Kelas: ____________</span><span>Nilai: ________</span></div>` : ''}
    <div id="soal-grid" class="soal-grid cols-2">
      ${soalHtml}
    </div>
    <div class="footer-note">Aset Bimbel Gemilang — Dokumen Resmi Pembelajaran Kelas</div>
  </div>

  <script>
    function setCols(n) {
      var grid = document.getElementById('soal-grid');
      grid.className = 'soal-grid cols-' + n;
      document.getElementById('btn-col-1').className = 'tb-btn' + (n === 1 ? ' active' : '');
      document.getElementById('btn-col-2').className = 'tb-btn' + (n === 2 ? ' active' : '');
    }
    function setPaper(code) {
      var st = document.getElementById('page-size-style');
      st.textContent = code === 'F4'
        ? '@page { size: 215mm 330mm; margin: 11mm 12mm; }'
        : '@page { size: A4 portrait; margin: 11mm 12mm; }';
      document.getElementById('btn-a4').className = 'tb-btn' + (code === 'A4' ? ' active' : '');
      document.getElementById('btn-f4').className = 'tb-btn' + (code === 'F4' ? ' active' : '');
    }
  </script>
</body>
</html>`);
  win.document.close();
};

// ============================================================
// MAIN COMPONENT
// ============================================================
const ManageQuiz = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const modulId = searchParams.get('modulId');
  const sectionId = searchParams.get('sectionId');
  // 🔥 BARU: id dokumen KUIS itu sendiri (kalau section ini sudah pernah
  // dibuatkan kuis sebelumnya). Dikirim oleh ManageMateri.jsx dari
  // section.quizId. Ini yang benerin bug "kuis yang sudah ada hilang saat
  // dibuka lagi" — lihat penjelasan di useEffect pemuatan data di bawah.
  const linkedQuizIdParam = searchParams.get('quizId');
  const isFromModul = !!modulId && !!sectionId;

  // 🔥 BARU: "Kelola Percobaan Siswa" — ID dokumen kuis yang SEBENARNYA
  // dipakai buat mencocokkan submission siswa di collection `jawaban_kuis`
  // (field `modulId` di sana selalu diisi ID DOKUMEN KUIS itu sendiri,
  // BUKAN id modul materi induk). Untuk kuis mandiri (Kasus A di
  // fetchQuiz), itu sama dengan `modulId` di URL. Untuk kuis yang
  // ditautkan ke sebuah modul materi (Kasus B), id kuis aslinya beda
  // (`quizIdToLoad`) — jadi WAJIB disimpan terpisah di state ini supaya
  // panel reset attempt di bawah nunjuk ke dokumen yang benar.
  const [actualQuizId, setActualQuizId] = useState(null);

  // 🔥 BARU: state buat panel "Kelola Percobaan Siswa" — daftar siswa yang
  // sudah punya submission buat kuis ini, plus status loading & proses
  // reset per-siswa. Ini yang menggantikan kebutuhan guru buka Firebase
  // Console manual cuma buat ngizinin satu siswa ngulang kuis.
  const [showAttemptsPanel, setShowAttemptsPanel] = useState(false);
  const [attemptsLoading, setAttemptsLoading] = useState(false);
  const [attemptsList, setAttemptsList] = useState([]); // [{ studentNim, studentName, studentClass, count, bestScore, lastSubmittedAt, docIds, rawDocs }]
  const [resettingNim, setResettingNim] = useState(null);
  const [regradingNim, setRegradingNim] = useState(null);
  const [deletedBackups, setDeletedBackups] = useState([]);
  const [restoringBackupId, setRestoringBackupId] = useState(null);
  const [attemptSearch, setAttemptSearch] = useState('');

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [loading, setLoading] = useState(false);
  // 🔥 BARU: status terpisah buat tombol download PDF soal+jawaban --
  // dipisah dari `loading` (yang dipakai buat simpan kuis) karena
  // proses ambil gambar buat PDF makan waktu sendiri & gak boleh ke-mix
  // sama proses simpan.
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [regradingAll, setRegradingAll] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [_uploadProgress, setUploadProgress] = useState(0);
  const [uploadTarget, setUploadTarget] = useState(null);
  
  // 🔥 MODE KUIS
  const [quizMode, setQuizMode] = useState('simple');
  
  // Data Quiz
  const [quizTitle, setQuizTitle] = useState("");
  const [quizSubject, setQuizSubject] = useState("");
  // 🔥 Field "deadline" lama dihapus dari UI (lihat penjelasan di Identitas
  // Kuis) — state-nya juga dihapus di sini karena sudah tidak dipakai.
  
  // Jadwal
  // 🔥 FIX BUG TANGGAL: dulu pakai toISOString() (UTC) — sekarang pakai
  // toLocalInputValue() (waktu lokal perangkat), lihat penjelasan di atas.
  const [quizOpenDate, setQuizOpenDate] = useState(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return toLocalInputValue(now);
  });
  const [quizCloseDate, setQuizCloseDate] = useState(() => {
    const now = new Date();
    now.setDate(now.getDate() + 7);
    now.setHours(23, 59, 0, 0);
    return toLocalInputValue(now);
  });
  const [useSchedule, setUseSchedule] = useState(false);
  
  const [questions, setQuestions] = useState([emptyQuestion(0)]);
  
  // Fitur Lanjutan (satu alur langsung — Acak Soal aktif default sesuai kebutuhan mayoritas tentor)
  const [timeLimit, setTimeLimit] = useState(0);
  const [randomOrder, setRandomOrder] = useState(true);
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [showExplanation, setShowExplanation] = useState(true);
  const [showScoreToStudent, setShowScoreToStudent] = useState(true);
  // 🔥 BARU: fitur "target siswa tertentu" buat kuis STANDALONE (yang
  // gak nempel ke modul). Sebelumnya opsi ini cuma ada buat kuis yang
  // ngikutin target modul induknya -- kuis mandiri gak punya jalan sama
  // sekali buat ditargetin ke siswa spesifik.
  const [allStudentsForQuiz, setAllStudentsForQuiz] = useState([]);
  const [filteredStudentsForQuiz, setFilteredStudentsForQuiz] = useState([]);
  // 🔥 BARU: data siswa MENTAH (belum disaring kodeMapel) -- diisi oleh
  // loadRefs(), disaring reaktif di effect terpisah tiap `kodeMapel`
  // (mapel yang lagi dipilih) berubah. Lihat penjelasan lengkap di loadRefs.
  const [allStudentsForQuizRaw, setAllStudentsForQuizRaw] = useState([]);
  const [studentSearchForQuiz, setStudentSearchForQuiz] = useState('');
  const [showStudentPickerForQuiz, setShowStudentPickerForQuiz] = useState(false);
  const [selectedStudentsForQuiz, setSelectedStudentsForQuiz] = useState([]);
  // 🔥 BARU: kode SATU mapel spesifik yang lagi dipilih guru (beda dari
  // `quizSubject` yang cuma nyimpen NAMA-nya) -- dipakai buat nyaring
  // daftar siswa & disimpan ke dokumen kuis, supaya target kuis "Bahasa
  // Indonesia SD" gak nyasar ke siswa SMP/SMA walau guru yang sama ngajar
  // ketiganya. Lihat penjelasan lengkap di loadRefs().
  const [kodeMapel, setKodeMapel] = useState('');
  // 🔥 BARU: pasangan {nama, kode} tiap mapel yang diampu guru ini secara
  // individual -- dipakai buat nyari kodeMapel yang BENAR begitu guru
  // ganti pilihan mapel di dropdown Identitas Kuis.
  const [teacherMapelOptions, setTeacherMapelOptions] = useState([]);

  useEffect(() => {
    if (!studentSearchForQuiz.trim()) {
      setFilteredStudentsForQuiz(allStudentsForQuiz);
      return;
    }
    const term = studentSearchForQuiz.toLowerCase();
    setFilteredStudentsForQuiz(allStudentsForQuiz.filter(s =>
      (s.nama || '').toLowerCase().includes(term) || (s.studentId || '').toLowerCase().includes(term)
    ));
  }, [studentSearchForQuiz, allStudentsForQuiz]);

  const toggleStudentForQuiz = (student) => {
    setSelectedStudentsForQuiz(prev => {
      const exists = prev.some(s => s.studentId === student.studentId);
      if (exists) return prev.filter(s => s.studentId !== student.studentId);
      return [...prev, { id: student.id, studentId: student.studentId, nama: student.nama, kelasSekolah: student.kelasSekolah }];
    });
  };

  const selectAllFilteredForQuiz = () => {
    const already = selectedStudentsForQuiz.map(s => s.studentId);
    const toAdd = filteredStudentsForQuiz.filter(s => !already.includes(s.studentId));
    setSelectedStudentsForQuiz(prev => [...prev, ...toAdd.map(s => ({ id: s.id, studentId: s.studentId, nama: s.nama, kelasSekolah: s.kelasSekolah }))]);
  };
  const [difficulty, setDifficulty] = useState('Sedang');
  // 🔥 BARU: Deteksi kecurangan dasar khusus Mode Ujian — mendeteksi siswa
  // pindah tab/aplikasi (BUKAN mencegah HP kedua, itu di luar jangkauan web).
  const [antiCheatEnabled, setAntiCheatEnabled] = useState(false);
  
  // Target
  // 🔥 BERUBAH: opsi "Tautkan ke Modul" DIHAPUS -- kalau guru mau kuis
  // nempel ke sebuah modul, satu-satunya jalan resmi sekarang lewat
  // "Tambah Kuis" DARI DALAM ManageMateri.jsx. Default sekarang 'mandiri'.
  const [publishTarget, setPublishTarget] = useState('jadwal');
  // `selectedModul`/`modulList` DIHAPUS -- gak dipakai lagi.
  const [selectedKelas, setSelectedKelas] = useState("Semua");
  const [selectedProgram, setSelectedProgram] = useState("Semua");
  const [mySchedules, setMySchedules] = useState([]);
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [scheduleDateFilter, setScheduleDateFilter] = useState('semua'); // 'hari_ini' | 'mendatang' | 'semua'
  const [selectedScheduleIds, setSelectedScheduleIds] = useState([]);
  const [targetRombel, setTargetRombel] = useState('');
  
  // Data referensi
  const [availableClasses, setAvailableClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  
  // ✨ BANK SOAL & SUSUN DARI KISI-KISI
  const [showBankSoalModal, setShowBankSoalModal] = useState(false);
  
  // Preview
  const [previewMode, setPreviewMode] = useState(false);
  const [previewAnswers, setPreviewAnswers] = useState({});
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(false);
  
  // 🔥 EDITING SECTION
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [toast, setToast] = useState(null);
  
  // 🔥 Flag untuk AI Generate
  const [isAIGenerated, setIsAIGenerated] = useState(false);
  // 🔥 FIX BUG: flag buat bedain 2 skenario yang KEBETULAN sama-sama pakai
  // `modulId` di URL tapi maksudnya beda total:
  // (a) BUKA KUIS YANG SUDAH ADA buat diedit -> modulId = ID kuis itu sendiri
  // (b) BIKIN KUIS BARU lalu ditautkan ke sebuah modul -> modulId dipilih dari
  //     dropdown "Tautkan ke Modul", targetnya modul materi (BUKAN kuis)
  // Tanpa flag ini, skenario (a) kesimpulan salah dianggap skenario (b),
  // sehingga update malah bikin DUPLIKAT kuis baru alih-alih nimpa yang lama.
  const [isEditingExistingQuiz, setIsEditingExistingQuiz] = useState(false);

  // 🔥 UNDO / REDO
  const [history, setHistory] = useState([]);
  const [historyPointer, setHistoryPointer] = useState(-1);
  const isUndoRedoAction = React.useRef(false);
  const hasMountedHistory = React.useRef(false);

  useEffect(() => {
    if (isUndoRedoAction.current) { isUndoRedoAction.current = false; return; }
    if (!hasMountedHistory.current) { hasMountedHistory.current = true; }
    setHistory(prev => {
      const trimmed = prev.slice(0, historyPointer + 1);
      return [...trimmed, questions].slice(-20);
    });
    setHistoryPointer(prev => Math.min(prev + 1, 19));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions]);

  const handleUndo = () => {
    if (historyPointer <= 0) return;
    isUndoRedoAction.current = true;
    const targetIndex = historyPointer - 1;
    setHistoryPointer(targetIndex);
    setQuestions(history[targetIndex]);
  };

  const handleRedo = () => {
    if (historyPointer >= history.length - 1) return;
    isUndoRedoAction.current = true;
    const targetIndex = historyPointer + 1;
    setHistoryPointer(targetIndex);
    setQuestions(history[targetIndex]);
  };

  // 🔥 DRAFT OTOMATIS (localStorage)
  const draftKey = `quizDraft_${modulId || 'new'}`;

  useEffect(() => {
    const timer = setTimeout(() => {
      if (questions.some(q => q.q.trim() || q.qImage)) {
        localStorage.setItem(draftKey, JSON.stringify({
          quizTitle, quizSubject, questions, savedAt: Date.now()
        }));
      }
    }, 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions, quizTitle, quizSubject]);

  useEffect(() => {
    // 🔥 FIX BUG: dulu prompt "kembalikan draft?" muncul untuk SEMUA kuis,
    // termasuk kuis yang datanya sudah tersimpan rapi di database. Dua masalah:
    //  (1) Membingungkan — guru cuma mau mengedit, malah ditanya soal draft
    //      yang mereka nggak ingat pernah buat.
    //  (2) BERBAHAYA — pemulihan draft ini berlomba dengan pengambilan data
    //      dari database (dua-duanya jalan bersamaan). Tergantung siapa yang
    //      selesai duluan, isi kuis bisa tertimpa draft basi, atau draft yang
    //      baru dipulihkan langsung hilang tertimpa data database.
    // Sekarang draft HANYA untuk kuis yang benar-benar baru (belum pernah
    // disimpan). Untuk kuis yang sudah ada, database satu-satunya acuan.
    if (modulId) return;

    // ✨ PREFILL DARI "MODUL PDF & BANK SOAL PEGANGAN TENTOR" (TERKUNCI PER KELAS)
    const rawPrefill = sessionStorage.getItem('gemilang_prefill_quiz_bab');
    if (rawPrefill) {
      sessionStorage.removeItem('gemilang_prefill_quiz_bab');
      localStorage.removeItem(draftKey);
      try {
        const prefill = JSON.parse(rawPrefill);
        if (prefill?.questions?.length > 0) {
          setQuestions(pastikanIdSoalUnik(prefill.questions, { mode: 'editor', prefix: 'bq' }));
          if (prefill.quizTitle) setQuizTitle(prefill.quizTitle);
          if (prefill.targetKelas) {
            setPublishTarget('jenjang');
            setSelectedKelas(prefill.targetKelas);
          }
          showToast(`📚 ${prefill.questions.length} soal resmi ${prefill.targetKelas || ''} siap diterbitkan! Cek target & klik Simpan.`);
          return;
        }
      } catch (_e) { /* abaikan prefill rusak */ }
    }

    const raw = localStorage.getItem(draftKey);
    if (raw) {
      try {
        const draft = JSON.parse(raw);
        if (draft.questions?.length > 0) {
          const waktu = new Date(draft.savedAt).toLocaleString('id-ID');
          if (window.confirm(`📝 Ditemukan draft tersimpan otomatis (${waktu}). Lanjutkan draft ini?`)) {
            setQuestions(pastikanIdSoalUnik(draft.questions, { mode: 'editor', prefix: 'mq' }));
            if (draft.quizTitle) setQuizTitle(draft.quizTitle);
            if (draft.quizSubject) setQuizSubject(draft.quizSubject);
          } else {
            localStorage.removeItem(draftKey);
          }
        }
      } catch (_e) { /* abaikan draft rusak */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============================================================
  // TOAST
  // ============================================================
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // ============================================================
  // EFFECTS
  // ============================================================
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 🔥 FIX BUG "Tautkan ke Modul selalu error" & "Jenjang kadang gak
  // keluar": sebelumnya TIGA query di sini (daftar modul, daftar kelas dari
  // siswa, daftar mapel dari guru) dijalankan BERURUTAN (`await` satu-satu)
  // TANPA try/catch sama sekali. Begitu SATU SAJA dari ketiganya gagal
  // (paling sering karena race condition -- query nembak Firestore sebelum
  // sesi login/Auth sempat pulih penuh begitu halaman baru dibuka), seluruh
  // fungsi berhenti di situ dan SISANYA tidak pernah ke-set: dropdown
  // "Pilih Modul..." tetap kosong (bikin "Tautkan ke Modul" selalu gagal
  // dengan pesan "Pilih modul tujuan!"), dan dropdown kelas buat "Tautkan
  // ke Jenjang" ikut kosong juga -- padahal keduanya sebenarnya gak saling
  // berhubungan. Sekarang ketiganya dijalankan PARALEL & INDEPENDEN lewat
  // Promise.allSettled: kalaupun satu gagal, dua lainnya tetap berhasil
  // dimuat. Kalau ADA yang gagal, otomatis dicoba ulang sekali, dan kalau
  // masih gagal juga, UI kasih tombol "Coba Lagi" yang jelas.
  const [refsStatus, setRefsStatus] = useState('loading'); // loading | error | loaded

  const loadRefs = React.useCallback(async () => {
    setRefsStatus('loading');
    // 🔥 BERUBAH: fetch daftar modul (buat dropdown "Tautkan ke Modul")
    // DIHAPUS -- opsi itu sudah gak ada lagi (lihat penjelasan di bagian
    // handleSaveQuiz & render Target Publish). Fetch guru juga DIUBAH: dulu
    // ambil SEMUA guru se-sekolah lalu gabung SEMUA mapel mereka jadi satu
    // daftar besar (dropdown nampilin mapel guru LAIN juga, aneh dan gak
    // relevan) -- sekarang cuma ambil dokumen guru yang LAGI LOGIN, terus
    // pecah mapel-mapel MILIK GURU ITU SENDIRI jadi opsi individual.
    const savedTeacher = JSON.parse(localStorage.getItem('teacherData') || '{}');
    const teacherName = savedTeacher.nama || '';
    const teacherId = savedTeacher.guruId || savedTeacher.id;

    const [siswaResult, guruResult, schedResult] = await Promise.allSettled([
      getDocs(collection(db, "students")),
      teacherName
        ? getDocs(query(collection(db, "teachers"), where("nama", "==", teacherName)))
        : Promise.resolve({ docs: [] }),
      teacherId
        ? getDocs(query(collection(db, "jadwal_bimbel"), where("teacherId", "==", teacherId)))
        : Promise.resolve({ docs: [] }),
    ]);

    let anyFailed = false;

    if (siswaResult.status === 'fulfilled') {
      const siswaData = siswaResult.value.docs.map(d => {
        const s = d.data();
        return {
          id: d.id,
          studentId: s.studentId || d.id,
          nama: s.nama || 'Siswa',
          kelasSekolah: s.kelasSekolah || '-',
          program: s.kategori || 'Reguler',
          enrolledSubjects: Array.isArray(s.enrolledSubjects) ? s.enrolledSubjects : [],
        };
      }).sort((a, b) => (a.nama || '').localeCompare(b.nama || ''));
      // 🔥 BARU: data siswa MENTAH (belum disaring kodeMapel) buat panel
      // "Siswa Tertentu" -- penyaringan sebenarnya dilakukan di effect
      // terpisah (bereaksi ke `kodeMapel`), lihat penjelasan di sana.
      setAllStudentsForQuizRaw(siswaData);
      // 🔥 `availableClasses` DIHAPUS dari sini -- sekarang dihitung
      // REAKTIF di effect terpisah (bereaksi ke `kodeMapel`) di bawah,
      // supaya ke-scope cuma ke jenjang yang beneran ada siswanya
      // terdaftar di mapel yang lagi diedit.
    } else {
      anyFailed = true;
      console.error("Gagal ambil daftar kelas & siswa:", siswaResult.reason);
    }

    if (guruResult.status === 'fulfilled') {
      const guru = guruResult.value.docs[0]?.data() || savedTeacher;
      // Prioritaskan mapelDetails (sumber kanonik dari TeacherList v2) agar
      // seluruh mapel guru (termasuk IPS, IPA, IPAS, Fisika, dll.) tidak pernah
      // terpotong/hilang, lalu fallback ke string dipisah koma `mapel`/`kodeMapel`.
      let pairedOptions = [];
      if (Array.isArray(guru?.mapelDetails) && guru.mapelDetails.length > 0) {
        pairedOptions = guru.mapelDetails
          .map((m) => ({
            nama: String(m?.namaMapel || m?.nama || '').trim(),
            kode: String(m?.kodeMapel || m?.kode || '').trim(),
          }))
          .filter((o) => o.nama);
      } else {
        const namaList = String(guru?.mapel || '').split(',').map(s => s.trim()).filter(Boolean);
        const kodeList = String(guru?.kodeMapel || '').split(',').map(s => s.trim()).filter(Boolean);
        pairedOptions = namaList.map((nama, idx) => ({ nama, kode: kodeList[idx] || '' }));
      }
      // Deduplikasi nama mapel agar dropdown tetap rapi
      const seenNama = new Set();
      pairedOptions = pairedOptions.filter((o) => {
        const key = o.nama.toLowerCase();
        if (seenNama.has(key)) return false;
        seenNama.add(key);
        return true;
      });

      setTeacherMapelOptions(pairedOptions);
      // 🔥 FIX BUG AKAR MASALAH (laporan langsung: "kuis tertaut Mapel
      // Umum, padahal Mapel Umum gak pernah ditambahin di mana pun"):
      // SEBELUMNYA di sini ada fallback `["Umum"]` kalau guru belum punya
      // mapel/kodeMapel valid di Firestore -- itu OPSI PALSU yang gak
      // terhubung ke kodeMapel manapun. Begitu guru (siapa pun) kepaksa
      // milih itu karena cuma itu opsi yang ada, tersimpan permanen ke
      // database sebagai subject:"Umum", kodeMapel:"" -- lalu (a) target
      // siswanya jadi TIDAK TERSARING SAMA SEKALI (lihat efek kodeMapel di
      // bawah, kodeMapel kosong = "jangan blokir siapa pun" = bocor ke
      // SEMUA siswa lintas mapel), dan (b) kuis itu jadi ORPHAN permanen:
      // begitu data guru DIPERBAIKI admin, opsi "Umum" ini hilang dari
      // dropdown (karena sekarang munculnya cuma dari mapel ASLI guru),
      // sehingga kuis lama itu gak pernah bisa dipilih ulang mapelnya lewat
      // dropdown biasa -- makanya WAJIB ditangani khusus di bawah (lihat
      // blok "opsi tambahan buat nilai lama yang gak valid lagi").
      // SEKARANG: kalau guru beneran belum py mapel valid, `subjects`
      // dibiarkan KOSONG -- form akan menampilkan peringatan jelas & kunci
      // tombol simpan (lihat render-nya di bawah), BUKAN diam-diam kasih
      // opsi palsu yang bisa kepilih dan mencemari database lagi.
      setSubjects(pairedOptions.map(o => o.nama));

      // Default: pilih mapel PERTAMA guru itu, TAPI cuma kalau ini kuis
      // BARU (belum ada quizSubject terisi dari data tersimpan) -- jangan
      // menimpa pilihan yang sudah dipulihkan dari dokumen lewat
      // populateQuizFromDoc().
      if (pairedOptions.length > 0 && !quizSubject) {
        setQuizSubject(pairedOptions[0].nama);
        setKodeMapel(pairedOptions[0].kode);
      }
    } else {
      anyFailed = true;
      console.error("Gagal ambil data mapel guru:", guruResult.reason);
    }

    if (schedResult && schedResult.status === 'fulfilled') {
      const milikGuru = schedResult.value.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => String(b.dateStr || '').localeCompare(String(a.dateStr || '')));
      setMySchedules(milikGuru);
    }

    setRefsStatus(anyFailed ? 'error' : 'loaded');
    return !anyFailed;
  }, [quizSubject]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ok = await loadRefs();
      if (!ok && !cancelled) {
        setTimeout(() => { if (!cancelled) loadRefs(); }, 1200);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // 🔥 sengaja cuma sekali di awal (bukan [loadRefs]) -- loadRefs sekarang punya dependency quizSubject yang berubah-ubah, kalau diikutin bisa refetch berulang terus

  // ============================================================
  // 🔥 BARU: SARING DAFTAR SISWA "SISWA TERTENTU" SESUAI MAPEL TERPILIH
  // ============================================================
  // Bereaksi ke `kodeMapel` (kode SATU mapel spesifik yang lagi dipilih di
  // dropdown Identitas Kuis) -- bukan dihitung sekali doang. Jadi kalau
  // guru ganti pilihan mapel, daftar siswa yang bisa ditarget di panel
  // "Siswa Tertentu" otomatis ikut nyesuaiin diri: cuma siswa yang memang
  // didaftarkan admin ke mapel itu (lewat halaman Edit Siswa) yang muncul.
  useEffect(() => {
    const normKode = (v) => String(v || '').toLowerCase().trim();
    const kodeAktif = normKode(kodeMapel);
    const hasil = !kodeAktif
      ? allStudentsForQuizRaw // belum ada mapel terpilih -> jangan blokir siapa pun
      : allStudentsForQuizRaw.filter(s =>
          s.enrolledSubjects.some(code => normKode(code) === kodeAktif || normKode(code) === 'semua')
        );
    setAllStudentsForQuiz(hasil);
    setFilteredStudentsForQuiz(hasil);

    // 🔥 FIX BUG NYATA (sama persis kelasnya dengan yang ketemu di
    // ManageMateri.jsx): sebelumnya `availableClasses` dihitung dari
    // SEMUA siswa system-wide, gak peduli kodeMapel yang lagi diedit --
    // dropdown "Target Jenjang" jadi nampilin kelas yang gak nyambung
    // sama sekali ke mapel kuis ini, gampang bikin guru salah pencet.
    // Sekarang di-scope PERSIS pakai `hasil` yang sama (siswa yang
    // BENERAN terdaftar admin ke kodeMapel yang lagi aktif).
    const kelasRelevan = [...new Set(hasil.map(s => s.kelasSekolah))].filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    setAvailableClasses(kelasRelevan);
  }, [kodeMapel, allStudentsForQuizRaw]);

  // 🔥 Helper: isi semua state kuis dari SATU dokumen kuis (bukan dokumen
  // modul materi). Dipisah jadi fungsi sendiri supaya bisa dipanggil dari
  // dua jalur pemuatan (kuis mandiri langsung, atau kuis yang nempel di
  // dalam modul materi) tanpa duplikasi kode.
  const populateQuizFromDoc = (data) => {
    setQuizTitle(data.title || "");
    setQuizSubject(data.subject || "");
    // 🔥 FIX BUG NYATA: kodeMapel materi/kuis ini WAJIB disinkronkan ke yang
    // TERSIMPAN di dokumennya sendiri -- sebelumnya cuma `subject` (nama)
    // yang dipulihkan, `kodeMapel` gak disentuh sama sekali, jadi tetap
    // nyangkut ke default mapel PERTAMA guru (dari loadRefs). Kalau kuis
    // ini sebenarnya buat mapel ke-2/ke-3 guru, kodeMapel-nya jadi SALAH
    // begitu dibuka lagi -- daftar siswa "Siswa Tertentu" bisa nampilin
    // siswa mapel yang keliru, dan pengecekan akses siswa jadi salah arah.
    if (data.kodeMapel) setKodeMapel(data.kodeMapel);
    // deadlineQuiz lama tidak lagi dibaca ke state (field sudah dihapus dari UI)
    setTimeLimit(data.timeLimit || 0);
    setRandomOrder(data.randomOrder || false);
    setMaxAttempts(data.maxAttempts || 1);
    setShowExplanation(data.showExplanation !== false);
    setShowScoreToStudent(data.showScoreToStudent !== false);
    setDifficulty(data.difficulty || 'Sedang');
    setAntiCheatEnabled(data.antiCheatEnabled || false);
    setUseSchedule(data.useSchedule || false);
    setQuizOpenDate(data.quizOpenDate || quizOpenDate);
    setQuizCloseDate(data.quizCloseDate || quizCloseDate);
    setIsAIGenerated(data.generatedByAI || false);

    // 🔥 FIX BUG BESAR (pasangan dari fix di handleSaveQuiz): sebelumnya
    // fungsi ini TIDAK PERNAH memulihkan target publish (publishTarget,
    // siswa yang dipilih, kelas/program) dari data yang tersimpan --
    // panel "5. Target Publish" selalu balik ke nilai DEFAULT setiap kali
    // guru membuka lagi kuis yang sudah ada. Ini berbahaya: kalau guru
    // buka kuis buat alasan lain (mis. nambah soal) tanpa sadar panel
    // Target sudah "diam-diam" ke-reset, terus klik Simpan, target yang
    // sebenarnya (misal "Siswa Tertentu" yang sudah benar) bisa KETIMPA
    // balik ke default. Sekarang dipulihkan persis sesuai data tersimpan.
    const loadedJadwalIds = Array.isArray(data.targetJadwalIds) && data.targetJadwalIds.length > 0
      ? data.targetJadwalIds.filter(Boolean)
      : (data.targetJadwalId ? [data.targetJadwalId] : []);

    if (loadedJadwalIds.length > 0) {
      setPublishTarget('jadwal');
      setSelectedScheduleIds(loadedJadwalIds);
      setTargetRombel(data.targetRombel || '');
      setSelectedStudentsForQuiz(data.selectedStudents || []);
    } else if (data.sendToSpecificStudents) {
      setPublishTarget('siswa');
      setSelectedStudentsForQuiz(data.selectedStudents || []);
    } else if ((data.targetKelas && data.targetKelas !== 'Semua') || (data.targetKategori && data.targetKategori !== 'Semua')) {
      setPublishTarget('jenjang');
      setSelectedKelas(data.targetKelas || 'Semua');
      setSelectedProgram(data.targetKategori || 'Semua');
    } else {
      setPublishTarget('mandiri');
    }

    if (data.timeLimit > 0 || data.randomOrder || data.maxAttempts > 1) {
      setQuizMode('advanced');
    }

    if (data.quizData?.length > 0) {
      const normalizedFromDb = pastikanIdSoalUnik(
        data.quizData.map((q, idx) => ({
          id: q.id !== undefined && q.id !== null && String(q.id).trim() !== '' ? q.id : `mq_load_${idx}`,
          type: q.type || 'multiple',
          q: q.question || '',
          qImage: q.questionImage || '',
          options: q.options || ['', '', '', ''],
          optionImages: q.optionImages || ['', '', '', ''],
          optionsAreImages: Boolean(q.optionsAreImages) || (Array.isArray(q.optionImages) && q.optionImages.some(Boolean)),
          correct: q.correctAnswer ?? q.correct ?? 0,
          correctAnswers: q.correctAnswers || [],
          explanation: q.explanation || '',
          statements: q.statements || [{ text: '', isTrue: true }],
          readingText: q.readingText || '',
          subQuestions: q.subQuestions || [{ q: '', options: ['', '', '', ''], correct: 0 }],
          shortAnswer: q.shortAnswer || '',
          cause: q.cause || '',
          effect: q.effect || '',
          isCauseTrue: q.isCauseTrue !== undefined ? q.isCauseTrue : true,
          isEffectTrue: q.isEffectTrue !== undefined ? q.isEffectTrue : true,
          matchingPairs: q.matchingPairs && q.matchingPairs.length ? q.matchingPairs : [{ left: '', right: '' }, { left: '', right: '' }],
          needsImage: q.needsImage || false,
          imageHint: q.imageHint || '',
          researchBacked: q.researchBacked || false,
          researchSources: q.researchSources || [],
          visualRequired: q.visualRequired || false,
          visualKind: q.visualKind || 'none',
          // 🔥 BARU: bobot & capaian per butir soal (dari Blueprint Engine)
          difficulty: q.difficulty || '',
          competency: q.competency || '',
          needsManualAnswer: false
        })),
        { mode: 'deterministik', prefix: 'mq' }
      );
      setQuestions(normalizedFromDb);
    }
  };

  useEffect(() => {
    if (!modulId) return;

    const fetchQuiz = async () => {
      // ── KASUS A: TIDAK ada sectionId → modulId di URL adalah ID DOKUMEN
      // KUIS itu sendiri (kuis mandiri yang dibuka langsung buat diedit).
      if (!sectionId) {
        const snap = await getDoc(doc(db, "bimbel_modul", modulId));
        if (!snap.exists()) return;
        const data = snap.data();

        // 🔥 PENGAMAN: kalau dokumen ini sebenarnya MODUL MATERI (punya
        // blocks, dan bukan kuis mandiri), berarti guru nyasar ke sini.
        // Daripada menampilkan layar kuis kosong, alihkan ke editor materi.
        if (data.type !== 'kuis_mandiri' && (data.blocks?.length > 0)) {
          navigate(`/guru/modul/materi?edit=${modulId}`, { replace: true });
          return;
        }

        setPublishTarget('mandiri'); // nilai sementara, langsung ditimpa populateQuizFromDoc() di bawah kalau datanya sudah punya target lain
        setIsEditingExistingQuiz(true);
        setActualQuizId(modulId); // 🔥 Kasus A: modulId di URL = ID dokumen kuis itu sendiri
        populateQuizFromDoc(data);
        return;
      }

      // ── KASUS B: ADA sectionId → modulId di URL adalah MODUL MATERI
      // INDUK (bukan dokumen kuis). Kuis yang sebenarnya — kalau sudah
      // pernah dibuat — tersimpan di DOKUMEN TERPISAH yang idnya ada di
      // `section.quizId` di dalam modul induk.
      //
      // 🔥 FIX BUG UTAMA ("kuis yang sudah ada hilang saat dibuka lagi"):
      // sebelumnya kode di sini SALAH membaca dokumen MODUL MATERI seolah
      // itu dokumen kuis — jadi soal, timer, dan pengaturan kuis yang SUDAH
      // ADA sebelumnya tidak pernah termuat sama sekali (selalu tampil
      // kosong, seolah kuisnya hilang), karena dokumen modul materi memang
      // tidak punya field `quizData`/`timeLimit`/dst di level atasnya itu.
      // Sekarang kita cari dulu ID dokumen kuis yang benar (dari parameter
      // `quizId` di URL, atau sebagai cadangan dicari dari `section.quizId`
      // di dalam modul induk), baru fetch DOKUMEN KUIS-nya sendiri.
      // 🔥 BERUBAH: `setPublishTarget`/`setSelectedModul` yang dulu ada di
      // sini DIHAPUS -- gak relevan buat kuis isFromModul (panel Target
      // Publish sama sekali gak dirender buat kasus ini, selalu diganti
      // kotak info "Kuis Ini Bagian dari Modul").

      let quizIdToLoad = linkedQuizIdParam || null;
      if (!quizIdToLoad) {
        const parentSnap = await getDoc(doc(db, "bimbel_modul", modulId));
        if (parentSnap.exists()) {
          const parentData = parentSnap.data();
          const block = (parentData.blocks || []).find(b => String(b.id) === String(sectionId));
          quizIdToLoad = block?.quizId || null;
          // 🔥 FIX BUG AKAR "guru terblokir gak bisa simpan kuis dalam modul":
          // sebelumnya cuma `subject` (NAMA mapel) yang disalin dari modul
          // induk ke state kuis baru ini, `kodeMapel` (KODE-nya, yang beneran
          // dipakai buat validasi & penyaringan akses siswa) TIDAK PERNAH
          // ikut disalin. Karena `quizSubject` jadi terisi duluan, default-
          // setter kodeMapel di loadRefs() (yang syaratnya "cuma isi kalau
          // quizSubject masih kosong") ikut ke-skip -- hasilnya kodeMapel
          // nyangkut KOSONG SELAMANYA walau nama mapelnya keliatan benar di
          // dropdown. Begitu guru klik "Simpan ke Modul", validasi
          // `!quizSubject || !kodeMapel` di handleSaveQuiz nge-block dengan
          // pesan seolah guru belum terdaftar ke mapel manapun -- padahal
          // guru udah bener, sistemnya yang lupa nyalin kode mapelnya.
          // Sekarang identitas mapel kuis 100% DISALIN UTUH (nama + kode)
          // dari modul induk, konsisten dengan prinsip "kuis-dalam-modul
          // ikut aturan modul induknya", persis kayak Target Publish.
          if (!quizIdToLoad) {
            setQuizSubject(parentData.subject || '');
            setKodeMapel(parentData.kodeMapel || '');
          }
        }
      }

      if (quizIdToLoad) {
        const quizSnap = await getDoc(doc(db, "bimbel_modul", quizIdToLoad));
        if (quizSnap.exists()) {
          setIsEditingExistingQuiz(true);
          setActualQuizId(quizIdToLoad); // 🔥 Kasus B: id kuis asli, beda dari modulId (modul induk) di URL
          populateQuizFromDoc(quizSnap.data());
        }
      } else {
        // Kuis ini memang belum pernah dibuat -- mulai dari kosong, wajar.
        setIsEditingExistingQuiz(false);
      }
    };

    fetchQuiz();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modulId, sectionId, linkedQuizIdParam]);

  // ============================================================
  // 🔥 HANDLER UPLOAD GAMBAR
  // ============================================================
  const handleImageUpload = async (file, questionId, targetType, optionIndex = null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert("❌ Gambar maksimal 10MB!");
      return;
    }
    
    setUploading(true);
    setUploadProgress(0);
    setUploadTarget(`${questionId}-${targetType}-${optionIndex || ''}`);
    
    try {
      const result = await uploadElearningFile(file, 'kuis');
      
      if (result.success) {
        const url = result.downloadURL;
        setQuestions(prev => prev.map(q => {
          if (q.id === questionId) {
            if (targetType === 'question') {
              return { ...q, qImage: url, imageSource: null };
            } else if (targetType === 'option' && optionIndex !== null) {
              const newOptionImages = [...q.optionImages];
              newOptionImages[optionIndex] = url;
              return { ...q, optionImages: newOptionImages };
            }
          }
          return q;
        }));
        setUploadProgress(100);
        setTimeout(() => setUploadProgress(0), 1000);
      } else {
        alert("❌ Gagal upload: " + result.error);
      }
    } catch (error) {
      console.error("Upload error:", error);
      alert("❌ Gagal upload gambar: " + error.message);
    }
    
    setUploading(false);
    setUploadTarget(null);
  };

  // ============================================================
  // 🔥 DIHAPUS: pencarian gambar manual Openverse/Wikimedia
  // ============================================================
  // Fitur ini SENGAJA DIHAPUS TOTAL (bukan disembunyikan) atas keputusan
  // eksplisit: hasilnya sering ngawur (istilah abstrak seperti "printed
  // table of function values" atau "wooden cube" gak akan pernah ketemu
  // padanan foto yang relevan di Openverse/Wikimedia -- kedua sumber itu
  // isinya arsip foto lama/seni/dokumen, bukan foto objek harian umum),
  // dan rawan mengembalikan URL yang gagal dibuka di luar platform
  // asalnya (lookaside Facebook, dll -- sudah pernah dicoba ditambal
  // dengan filter, tapi akar masalahnya adalah SUMBER DATANYA sendiri
  // yang gak cocok buat kebutuhan ini).
  //
  // Satu-satunya jalur pencarian gambar OTOMATIS sekarang adalah Tavily
  // (lihat enrichQuestionsWithRealImages() di api/generateQuizFromTopic.js)
  // -- berjalan sendiri di backend begitu soal digenerate, hasilnya
  // (kalau ketemu) sudah langsung terisi di field qImage/optionImages
  // SAAT soal ini pertama kali muncul di sini, guru gak perlu klik apa
  // pun. Kalau Tavily gak nemu (jarang, tapi bisa terjadi -- kredit
  // bulanan habis, atau memang gak ada gambar yang cocok), satu-satunya
  // fallback adalah tombol "Upload Gambar" manual di bawah -- guru
  // upload sendiri dari sumber yang dia percaya, bukan tebak-tebakan
  // dari pencarian otomatis yang gak akurat.


  const handleRemoveImage = (questionId, targetType, optionIndex = null) => {
    setQuestions(prev => prev.map(q => {
      if (q.id === questionId) {
        if (targetType === 'question') {
          return { ...q, qImage: '', imageSource: null };
        } else if (targetType === 'option' && optionIndex !== null) {
          const newOptionImages = [...q.optionImages];
          newOptionImages[optionIndex] = '';
          return { ...q, optionImages: newOptionImages };
        }
      }
      return q;
    }));
  };

  // ============================================================
  // 🔥 CRUD SOAL
  // ============================================================
  const addQuestion = (type = 'multiple') => {
    const newQuestion = { ...emptyQuestion(questions.length), type };
    setQuestions([...questions, newQuestion]);
    setEditingQuestion(newQuestion.id);
    setTimeout(() => {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    }, 100);
  };

  const removeQuestion = (id) => {
    if (questions.length <= 1) {
      alert("⚠️ Minimal 1 soal!");
      return;
    }
    if (!window.confirm("Hapus soal ini?")) return;
    setQuestions(questions.filter(q => q.id !== id));
    if (editingQuestion === id) setEditingQuestion(null);
  };

  const updateQuestion = (id, field, value) => {
    setQuestions(questions.map(q => q.id === id ? { ...q, [field]: value } : q));
  };

  // Dipanggil setiap guru menandai jawaban benar secara manual -> hilangkan badge peringatan
  const clearManualFlag = (id) => {
    setQuestions(prev => prev.map(q => q.id === id ? { ...q, needsManualAnswer: false } : q));
  };

  // ============================================================
  // ✨ BANK SOAL & KISI-KISI — MASUKKAN SOAL TERPILIH
  // ============================================================
  const handleBankSoalDipilih = (selectedItems) => {
    if (!selectedItems || selectedItems.length === 0) return;
    setQuestions(prev => {
      const isPrevEmpty = prev.length === 1 && !prev[0].q.trim() && !prev[0].qImage;
      const merged = isPrevEmpty ? selectedItems : [...prev, ...selectedItems];
      return pastikanIdSoalUnik(merged, { mode: 'editor', prefix: 'bq' });
    });
    setShowBankSoalModal(false);
    showToast(`✨ ${selectedItems.length} soal dari Bank Soal berhasil dimasukkan ke kuis!`);
  };

  // ============================================================
  // 🔥 BARU: KELOLA PERCOBAAN SISWA (RESET ATTEMPT)
  // ============================================================
  // KENAPA DITAMBAHKAN: sebelum ini, kalau siswa udah keburu ngerjain kuis
  // (dan menghabiskan batas pengulangan / kuis-nya cuma sekali kesempatan),
  // satu-satunya cara guru bisa ngizinin dia ngulang adalah minta admin
  // internal buka Firebase Console dan hapus dokumen submission-nya
  // manual -- padahal guru itu BUKAN orang internal Bimbel dan gak punya
  // (dan gak seharusnya punya) akses ke Firebase Console sama sekali.
  //
  // Sekarang guru bisa lakuin ini sendiri langsung dari halaman kelola
  // kuis: lihat daftar siswa yang udah submit + berapa kali, lalu klik
  // "Reset" buat siswa tertentu -- yang secara teknis menghapus SEMUA
  // dokumen submission siswa itu untuk kuis ini di collection
  // `jawaban_kuis`, jadi attemptCount dia balik ke 0 dan dia dianggap
  // belum pernah mengerjakan (StudentQuizView.jsx menghitung attemptCount
  // persis dari jumlah dokumen ini, lihat query di sana).
  //
  // Load daftar cuma dipanggil sesuai kebutuhan (saat panel dibuka), BUKAN
  // otomatis tiap render, karena ini butuh baca semua dokumen jawaban_kuis
  // buat kuis ini -- gak perlu dibebankan tiap kali guru buka halaman edit
  // kuis kalau dia gak lagi butuh fitur ini.
  const buildLatestQuizDataFromEditor = () => {
    const valid = pastikanIdSoalUnik(
      questions.filter(q => q.q.trim() || q.qImage),
      { mode: 'deterministik', prefix: 'mq' }
    );
    return valid.map(q => ({
      id: q.id,
      type: q.type || 'multiple',
      question: q.q.trim(),
      questionImage: q.qImage || '',
      options: q.options || ['', '', '', ''],
      optionImages: q.optionImages || ['', '', '', ''],
      optionsAreImages: Boolean(q.optionsAreImages) || (Array.isArray(q.optionImages) && q.optionImages.some(Boolean)),
      correctAnswer: q.type === 'multiselect' ? null : (q.correct ?? 0),
      correctAnswers: q.type === 'multiselect' ? (q.correctAnswers || []) : [],
      explanation: q.explanation || '',
      statements: q.type === 'truefalse' ? (q.statements || []) : [],
      readingText: q.type === 'reading' ? (q.readingText || '') : '',
      subQuestions: q.type === 'reading' ? (q.subQuestions || []) : [],
      shortAnswer: q.type === 'shortanswer' ? (q.shortAnswer || '') : '',
      cause: q.type === 'causeeffect' ? (q.cause || '') : '',
      effect: q.type === 'causeeffect' ? (q.effect || '') : '',
      isCauseTrue: q.type === 'causeeffect' ? !!q.isCauseTrue : true,
      isEffectTrue: q.type === 'causeeffect' ? !!q.isEffectTrue : true,
      matchingPairs: q.type === 'matching' ? (q.matchingPairs || []) : [],
    }));
  };

  const loadStudentAttempts = async () => {
    if (!actualQuizId) return;
    setAttemptsLoading(true);
    try {
      const q = query(
        collection(db, "jawaban_kuis"),
        where("modulId", "==", actualQuizId)
      );
      const snap = await getDocs(q);

      // Kelompokkan per siswa (studentNim) -- satu siswa bisa punya
      // beberapa dokumen kalau maxAttempts kuis ini > 1.
      const byNim = {};
      snap.docs.forEach(d => {
        const data = d.data();
        const nim = data.studentNim || '(tanpa NIM)';
        if (!byNim[nim]) {
          byNim[nim] = {
            studentNim: nim,
            studentName: data.studentName || '(tanpa nama)',
            studentClass: data.studentClass || '-',
            count: 0,
            bestScore: null,
            lastSubmittedAt: null,
            docIds: [],
            rawDocs: [],
          };
        }
        byNim[nim].count += 1;
        byNim[nim].docIds.push(d.id);
        byNim[nim].rawDocs.push({ id: d.id, data });
        if (typeof data.score === 'number') {
          byNim[nim].bestScore = byNim[nim].bestScore === null
            ? data.score
            : Math.max(byNim[nim].bestScore, data.score);
        }
        const submittedMs = data.submittedAt?.toMillis ? data.submittedAt.toMillis() : 0;
        if (!byNim[nim].lastSubmittedAt || submittedMs > byNim[nim].lastSubmittedAt) {
          byNim[nim].lastSubmittedAt = submittedMs;
        }
      });

      const list = Object.values(byNim).sort((a, b) => (b.lastSubmittedAt || 0) - (a.lastSubmittedAt || 0));
      setAttemptsList(list);

      // Muat juga cadangan jawaban yang pernah dihapus agar bisa dipulihkan jika salah klik
      try {
        const qBak = query(
          collection(db, "jawaban_kuis_backup"),
          where("modulId", "==", actualQuizId)
        );
        const snapBak = await getDocs(qBak);
        const bakList = snapBak.docs
          .map(d => ({ backupId: d.id, ...d.data() }))
          .sort((a, b) => (b.deletedAtMs || 0) - (a.deletedAtMs || 0));
        setDeletedBackups(bakList);
      } catch (bakErr) {
        console.warn("Gagal memuat cadangan jawaban terhapus:", bakErr);
      }
    } catch (err) {
      console.error("Gagal memuat daftar percobaan siswa:", err);
      showToast("⚠️ Gagal memuat daftar siswa yang sudah mengerjakan.", 'error');
    } finally {
      setAttemptsLoading(false);
    }
  };

  const handleToggleAttemptsPanel = () => {
    const next = !showAttemptsPanel;
    setShowAttemptsPanel(next);
    if (next) loadStudentAttempts();
  };

  // Hitung ulang nilai SATU siswa terhadap kunci jawaban terbaru di editor
  // TANPA menghapus jawaban siswa sama sekali.
  const handleRegradeSingleStudent = async (student) => {
    if (!actualQuizId || regradingNim) return;
    const latestQuizData = buildLatestQuizDataFromEditor();
    if (latestQuizData.length === 0) {
      alert('❌ Belum ada soal yang valid.');
      return;
    }

    setRegradingNim(student.studentNim);
    try {
      // Pastikan kunci terbaru di editor tersimpan ke dokumen kuis terlebih dahulu
      await updateDoc(doc(db, "bimbel_modul", actualQuizId), {
        quizData: latestQuizData,
        totalQuestions: latestQuizData.length,
        updatedAt: serverTimestamp(),
      });

      const teacherName = localStorage.getItem('teacherName') || localStorage.getItem('userName') || 'Tentor';
      let lastOldScore = student.bestScore;
      let lastNewScore = student.bestScore;
      let anyChanged = false;

      await Promise.all(
        (student.docIds || []).map(async (id) => {
          const docRef = doc(db, "jawaban_kuis", id);
          const snapDoc = await getDoc(docRef);
          if (!snapDoc.exists()) return;
          const subData = snapDoc.data();
          const hasil = hitungUlangSubmissionSiswa(subData, latestQuizData);
          if (hasil.changed) anyChanged = true;
          lastOldScore = hasil.oldScore;
          lastNewScore = hasil.newScore;
          await updateDoc(docRef, {
            details: hasil.details,
            correctAnswers: hasil.correctAnswers,
            totalQuestions: hasil.totalQuestions,
            score: hasil.newScore,
            status: 'Dinilai',
            regradedBy: teacherName,
            regradedAt: serverTimestamp(),
          });
        })
      );

      await loadStudentAttempts();
      if (anyChanged) {
        showToast(`✅ Nilai "${student.studentName}" berhasil dihitung ulang: ${lastOldScore} → ${lastNewScore} (jawaban siswa tetap utuh).`);
      } else {
        showToast(`✅ Jawaban "${student.studentName}" sudah dicocokkan dengan kunci terbaru (nilai tetap ${lastNewScore}).`);
      }
    } catch (err) {
      console.error("Gagal hitung ulang nilai siswa:", err);
      showToast("❌ Gagal menghitung ulang nilai siswa. Coba lagi.", 'error');
    } finally {
      setRegradingNim(null);
    }
  };

  // Hapus SEMUA dokumen submission milik satu siswa untuk kuis ini --
  // jadi dia dianggap belum pernah mengerjakan (bebas dari batas
  // pengulangan yang sudah kepakai) dan bisa mulai ulang dari nol.
  // Sebelum dihapus, cadangan otomatis disimpan ke `jawaban_kuis_backup`
  // agar tetap bisa dipulihkan jika tentor salah klik.
  const handleResetAttempt = async (student) => {
    const confirmMsg =
      `⚠️ HAPUS JAWABAN & IZINKAN ULANGI KUIS?\n\n` +
      `Siswa: ${student.studentName} (NIM ${student.studentNim})\n` +
      `Riwayat tercatat: ${student.count}x mengerjakan (Nilai tertinggi: ${student.bestScore ?? '-'})\n\n` +
      `• Jika Anda HANYA ingin menghitung ulang nilai sesuai kunci jawaban baru, klik BATAL lalu pakai tombol "⚡ Hitung Ulang Nilai" (warna biru).\n` +
      `• Tombol ini akan MENGHAPUS jawaban siswa dari daftar agar ia mengerjakan ulang dari awal.\n` +
      `• Sebagai pengaman, cadangan otomatis disimpan di bawah daftar sehingga masih bisa dipulihkan jika salah klik.\n\n` +
      `Yakin ingin menghapus jawaban "${student.studentName}" agar bisa mengulang?`;
    if (!window.confirm(confirmMsg)) return;

    setResettingNim(student.studentNim);
    try {
      const backupTime = Date.now();
      const teacherName = localStorage.getItem('teacherName') || localStorage.getItem('userName') || 'Tentor';
      for (const id of (student.docIds || [])) {
        try {
          const cachedDoc = (student.rawDocs || []).find(rd => rd.id === id);
          let docData = cachedDoc?.data;
          if (!docData) {
            const snapOrig = await getDoc(doc(db, "jawaban_kuis", id));
            if (snapOrig.exists()) docData = snapOrig.data();
          }
          if (docData) {
            await setDoc(doc(db, "jawaban_kuis_backup", `${id}_${backupTime}`), {
              originalDocId: id,
              modulId: actualQuizId,
              quizTitle: quizTitle || '',
              studentNim: student.studentNim,
              studentName: student.studentName,
              studentClass: student.studentClass || '-',
              score: typeof docData.score === 'number' ? docData.score : null,
              deletedAt: serverTimestamp(),
              deletedAtMs: backupTime,
              deletedBy: teacherName,
              originalData: docData,
            });
          }
        } catch (bakErr) {
          console.warn("Gagal menyimpan cadangan jawaban sebelum hapus:", bakErr);
        }
      }

      await Promise.all(student.docIds.map(id => deleteDoc(doc(db, "jawaban_kuis", id))));
      await loadStudentAttempts();
      showToast(`🗑️ Jawaban "${student.studentName}" dihapus agar bisa mengulang. Jika salah klik, pulihkan dari bagian Cadangan Jawaban Terhapus di bawah.`);
    } catch (err) {
      console.error("Gagal menghapus percobaan siswa:", err);
      showToast("❌ Gagal menghapus percobaan siswa. Coba lagi.", 'error');
    } finally {
      setResettingNim(null);
    }
  };

  // Pulihkan jawaban siswa dari cadangan `jawaban_kuis_backup`
  const handleRestoreBackup = async (bak) => {
    if (!bak?.originalDocId || !bak?.originalData || restoringBackupId) return;
    setRestoringBackupId(bak.backupId);
    try {
      const teacherName = localStorage.getItem('teacherName') || localStorage.getItem('userName') || 'Tentor';
      await setDoc(
        doc(db, "jawaban_kuis", bak.originalDocId),
        {
          ...bak.originalData,
          restoredAt: serverTimestamp(),
          restoredBy: teacherName,
        },
        { merge: true }
      );
      await deleteDoc(doc(db, "jawaban_kuis_backup", bak.backupId));
      await loadStudentAttempts();
      showToast(`♻️ Jawaban "${bak.studentName}" berhasil dipulihkan! Klik "⚡ Hitung Ulang Nilai" jika ingin mencocokkan dengan kunci terbaru.`);
    } catch (err) {
      console.error("Gagal memulihkan cadangan jawaban:", err);
      showToast("❌ Gagal memulihkan jawaban siswa. Coba lagi.", 'error');
    } finally {
      setRestoringBackupId(null);
    }
  };

  const filteredAttemptsList = attemptSearch.trim()
    ? attemptsList.filter(s =>
        s.studentName.toLowerCase().includes(attemptSearch.toLowerCase()) ||
        s.studentNim.toLowerCase().includes(attemptSearch.toLowerCase())
      )
    : attemptsList;

  // ============================================================
  // 🔥 GET QUIZ STATUS
  // ============================================================
  const getQuizStatus = () => {
    if (!useSchedule) return { status: 'aktif', label: '🟢 Aktif (Tanpa Jadwal)', color: '#10b981', icon: <Unlock size={14} /> };
    const now = new Date();
    const open = new Date(quizOpenDate);
    const close = new Date(quizCloseDate);
    
    if (now < open) {
      return { status: 'belum', label: '⏳ Belum Dibuka', color: '#f59e0b', icon: <Lock size={14} /> };
    } else if (now > close) {
      return { status: 'kadaluarsa', label: '⛔ Kadaluarsa', color: '#ef4444', icon: <Lock size={14} /> };
    } else {
      return { status: 'aktif', label: '✅ Aktif', color: '#10b981', icon: <Unlock size={14} /> };
    }
  };

  // ============================================================
  // 🔥 PREVIEW
  // ============================================================
  const handlePreviewQuiz = () => {
    const previewAns = {};
    questions.forEach(q => {
      if (q.type === 'multiselect') {
        previewAns[q.id] = q.correctAnswers;
      } else if (q.type === 'truefalse') {
        previewAns[q.id] = q.statements.map(s => s.isTrue);
      } else if (q.type === 'shortanswer') {
        previewAns[q.id] = q.shortAnswer;
      } else if (q.type === 'causeeffect') {
        previewAns[q.id] = { cause: q.isCauseTrue, effect: q.isEffectTrue };
      } else if (q.type === 'reading') {
        previewAns[q.id] = q.subQuestions.map(sq => sq.correct);
      } else {
        previewAns[q.id] = q.correct;
      }
    });
    setPreviewAnswers(previewAns);
    setShowCorrectAnswers(true);
    setPreviewMode(true);
  };

  const handleClosePreview = () => {
    setPreviewMode(false);
    setPreviewAnswers({});
    setShowCorrectAnswers(false);
  };

  const toggleCorrectAnswers = () => {
    setShowCorrectAnswers(!showCorrectAnswers);
  };

  // ============================================================
  // 🔥 RENDER QUESTION EDITOR - PER TIPE
  // ============================================================
  const renderQuestionEditor = (item, idx) => {
    const isEditing = editingQuestion === item.id;
    const typeInfo = QUESTION_TYPES.find(t => t.id === item.type) || QUESTION_TYPES[0];
    
    return (
      <div 
        key={item.id} 
        style={{
          background: 'white',
          padding: isMobile ? 14 : 18,
          borderRadius: 12,
          border: isEditing ? `2px solid ${typeInfo.color}` : (item.needsManualAnswer ? '2px solid #f59e0b' : '1px solid #e2e8f0'),
          marginBottom: 10,
          transition: 'all 0.2s ease',
          cursor: 'pointer',
          boxShadow: isEditing ? `0 4px 12px ${typeInfo.color}25` : 'none'
        }}
        onClick={() => setEditingQuestion(item.id)}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ 
              fontSize: 11, 
              fontWeight: 700, 
              color: item.q.trim() ? '#10b981' : '#94a3b8',
              background: item.q.trim() ? '#dcfce7' : '#f1f5f9',
              padding: '2px 10px',
              borderRadius: 10
            }}>
              Soal {idx + 1} {item.q.trim() ? '✅' : '⏳'}
            </span>
            <span style={{
              fontSize: 9,
              fontWeight: 700,
              color: typeInfo.color,
              background: typeInfo.color + '15',
              padding: '2px 10px',
              borderRadius: 10
            }}>
              {typeInfo.icon} {typeInfo.label}
            </span>
            {item.needsManualAnswer && (
              <span style={{ fontSize: 9, fontWeight: 700, color: '#f59e0b', background: '#fffbeb', border: '1px solid #f59e0b', padding: '2px 8px', borderRadius: 10 }}>
                ⚠️ Perlu tandai jawaban
              </span>
            )}
            {/* 🔥 BARU: badge BOBOT (difficulty) & CAPAIAN (competency) --
                sebelumnya dua info ini SUDAH dihasilkan Blueprint Engine
                (lihat generateQuizFromTopic.js) tapi HILANG di tengah
                jalan, gak pernah sampai ke tampilan guru sama sekali.
                Sekarang ditampilkan sebagai badge kecil di tiap soal. */}
            {item.difficulty && (
              <span style={{
                fontSize: 9, fontWeight: 700,
                color: item.difficulty === 'Hard' ? '#b91c1c' : item.difficulty === 'Medium' ? '#b45309' : '#166534',
                background: item.difficulty === 'Hard' ? '#fee2e2' : item.difficulty === 'Medium' ? '#fef3c7' : '#dcfce7',
                padding: '2px 8px', borderRadius: 10
              }}>
                ⚖️ {item.difficulty}
              </span>
            )}
            {item.competency && (
              <span style={{ fontSize: 9, fontWeight: 700, color: '#5b21b6', background: '#f5f3ff', padding: '2px 8px', borderRadius: 10, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.competency}>
                🎯 {item.competency}
              </span>
            )}
            {item.needsImage && !item.qImage && (
              <span style={{ fontSize: 9, fontWeight: 700, color: '#92400e', background: '#fef3c7', border: '1px solid #f59e0b', padding: '2px 8px', borderRadius: 10 }}>
                💡 Astro: sebaiknya pakai gambar
              </span>
            )}
            {isEditing && (
              <span style={{ fontSize: 9, color: '#3b82f6', fontWeight: 600, background: '#eef2ff', padding: '2px 8px', borderRadius: 4 }}>
                ✏️ Edit
              </span>
            )}
          </div>
          <button 
            onClick={(e) => { e.stopPropagation(); removeQuestion(item.id); }}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
          >
            <Trash2 size={14} />
          </button>
        </div>
        
        <div style={{ fontSize: 13, color: item.q.trim() ? '#1e293b' : '#94a3b8' }}>
          {item.q.trim() ? renderMath(item.q) : 'Klik untuk edit soal...'}
          {item.qImage && <span style={{ marginLeft: 6, fontSize: 10, color: '#10b981' }}>🖼️</span>}
          {item.researchBacked && <span style={{ marginLeft: 6, fontSize: 9, color: '#2563eb', background: '#eff6ff', padding: '2px 7px', borderRadius: 10, fontWeight: 700 }}>🌐 RISET INTERNET</span>}
        </div>
        
        {isEditing && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
            {item.researchBacked && item.researchSources?.length > 0 && (
              <div style={{ marginBottom: 10, padding: '8px 10px', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8, fontSize: 10, color: '#0c4a6e' }}>
                <div style={{ fontWeight: 800, marginBottom: 4 }}>🌐 Dasar riset internet</div>
                <div style={{ lineHeight: 1.5 }}>Contoh web yang dibaca untuk menyusun pola soal ini:</div>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                  {item.researchSources.slice(0, 5).map((src, i) => (
                    <li key={i}>
                      {src?.url ? <a href={src.url} target="_blank" rel="noreferrer" style={{ color: '#0369a1' }}>{src.title || src.url}</a> : String(src?.title || src)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {/* Pilih Tipe Soal */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>📋 Tipe Soal</label>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {QUESTION_TYPES.map(type => (
                  <button
                    key={type.id}
                    onClick={() => updateQuestion(item.id, 'type', type.id)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: item.type === type.id ? `2px solid ${type.color}` : '1px solid #e2e8f0',
                      background: item.type === type.id ? type.color + '15' : 'white',
                      color: item.type === type.id ? type.color : '#64748b',
                      cursor: 'pointer',
                      fontSize: 9,
                      fontWeight: item.type === type.id ? 700 : 500,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    {type.icon} {type.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 🔥 Hint ini muncul kalau Astro Gemilang (backend, via Tavily)
                SUDAH mencoba mencari gambar otomatis duluan tapi gak
                nemu yang cocok (lihat enrichQuestionsWithRealImages() di
                api/generateQuizFromTopic.js) -- jadi kalau guru lihat
                hint ini, itu artinya pencarian otomatis udah dicoba dan
                gagal, satu-satunya jalan tersisa adalah upload manual. */}
            {item.needsImage && !item.qImage && (
              <div style={{
                marginBottom: 10, padding: '10px 12px', background: '#fffbeb',
                border: '1px solid #fde68a', borderRadius: 8, fontSize: 11, color: '#92400e',
                display: 'flex', gap: 8, alignItems: 'flex-start'
              }}>
                <span style={{ flexShrink: 0 }}>💡</span>
                <span>
                  <b>Astro Gemilang menyarankan soal ini pakai gambar/diagram</b>
                  {item.imageHint ? `: ${item.imageHint}` : '.'} Pencarian otomatis belum menemukan gambar yang cocok -- silakan upload manual dari bank soal/sumber terpercaya.
                </span>
              </div>
            )}

            {/* Upload Gambar Soal */}
            <div style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <label style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 4, 
                padding: '6px 14px', 
                background: '#f3e8ff',
                border: '1px solid #673ab7', 
                borderRadius: 6, 
                cursor: uploading ? 'not-allowed' : 'pointer', 
                fontSize: 10, 
                fontWeight: 600, 
                color: '#673ab7',
                opacity: uploading ? 0.6 : 1
              }}>
                {uploading && uploadTarget === `${item.id}-question-` ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Image size={14} />
                )}
                {uploading && uploadTarget === `${item.id}-question-` ? 'Uploading...' : 'Upload Gambar'}
                <input type="file" accept="image/*" hidden onChange={(e) => { if (e.target.files[0]) handleImageUpload(e.target.files[0], item.id, 'question'); }} disabled={uploading} />
              </label>
              
              {item.qImage && item.imageSource?.url && (
                <div style={{ width: '100%', fontSize: 9, color: '#64748b' }}>
                  Sumber gambar: <a href={item.imageSource.url} target="_blank" rel="noreferrer" style={{ color: '#0369a1' }}>{item.imageSource.title || item.imageSource.source || item.imageSource.url}</a>
                </div>
              )}
              {item.qImage && (
                <div style={{ position: 'relative', display: 'inline-block' }}>
                  <img src={item.qImage} alt="Soal" style={{ maxHeight: 60, borderRadius: 6, border: '1px solid #e2e8f0' }} />
                  <button onClick={() => handleRemoveImage(item.id, 'question')} style={{ position: 'absolute', top: -4, right: -4, background: '#ef4444', color: 'white', border: 'none', borderRadius: '50%', width: 18, height: 18, cursor: 'pointer', fontSize: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={8}/></button>
                </div>
              )}
            </div>

            {/* Pertanyaan */}
            <textarea 
              value={item.q} 
              onChange={e => updateQuestion(item.id, 'q', e.target.value)}
              placeholder="Tulis soal... (Gunakan $...$ untuk rumus matematika)"
              style={{ width: '100%', minHeight: 50, padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, outline: 'none', resize: 'vertical', boxSizing: 'border-box', marginBottom: 6, fontFamily: 'inherit' }} 
            />
            {item.q && <div style={{ padding: 8, background: '#f8fafc', borderRadius: 6, marginBottom: 10, fontSize: 13 }}>{renderMath(item.q)}</div>}

            {/* ========================================================== */}
            {/* 🔥 TIPE 1: PILIHAN GANDA BIASA */}
            {/* ========================================================== */}
            {item.type === 'multiple' && (
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, fontWeight: 600, color: '#64748b', marginBottom: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={item.optionsAreImages}
                    onChange={(e) => updateQuestion(item.id, 'optionsAreImages', e.target.checked)}
                  />
                  🖼️ Opsi jawaban berupa gambar (bukan teks)
                </label>

                {item.optionsAreImages ? (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {[0, 1, 2, 3].map((oIdx) => (
                      <div key={oIdx} style={{ textAlign: 'center' }}>
                        <div
                          onClick={() => { updateQuestion(item.id, 'correct', oIdx); clearManualFlag(item.id); }}
                          style={{
                            padding: 4, borderRadius: 8, cursor: 'pointer', width: 90, height: 90,
                            border: item.correct === oIdx ? '3px solid #10b981' : '2px dashed #cbd5e1',
                            background: item.correct === oIdx ? '#f0fdf4' : '#f8fafc',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden'
                          }}
                        >
                          {item.optionImages[oIdx] ? (
                            <img src={item.optionImages[oIdx]} alt={`Opsi ${String.fromCharCode(65 + oIdx)}`} style={{ maxWidth: '100%', maxHeight: '100%' }} />
                          ) : (
                            <Upload size={16} color="#cbd5e1" />
                          )}
                          {item.correct === oIdx && <CheckCircle size={14} color="#10b981" style={{ position: 'absolute', top: 2, right: 2 }} />}
                        </div>
                        <label style={{ fontSize: 9, fontWeight: 700, color: '#673ab7', cursor: 'pointer', display: 'block', marginTop: 2 }}>
                          {String.fromCharCode(65 + oIdx)} — ganti gambar
                          <input type="file" accept="image/*" hidden onChange={(e) => { if (e.target.files[0]) handleImageUpload(e.target.files[0], item.id, 'option', oIdx); }} />
                        </label>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : '1fr 1fr', gap: 6 }}>
                      {item.options.map((opt, oIdx) => (
                        <div key={oIdx} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <div onClick={() => { updateQuestion(item.id, 'correct', oIdx); clearManualFlag(item.id); }} style={{
                            display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, cursor: 'pointer',
                            border: `2px solid ${item.correct === oIdx ? '#10b981' : '#e2e8f0'}`,
                            background: item.correct === oIdx ? '#f0fdf4' : 'white',
                            transition: '0.2s'
                          }}>
                            <div style={{
                              width: 20, height: 20, borderRadius: '50%',
                              border: `2px solid ${item.correct === oIdx ? '#10b981' : '#cbd5e1'}`,
                              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                            }}>
                              {item.correct === oIdx && <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#10b981' }}></div>}
                            </div>
                            <input
                              value={opt}
                              placeholder={`Opsi ${String.fromCharCode(65 + oIdx)}`}
                              onChange={e => {
                                const newOpts = [...item.options]; newOpts[oIdx] = e.target.value;
                                updateQuestion(item.id, 'options', newOpts);
                              }}
                              onClick={e => e.stopPropagation()}
                              style={{ flex: 1, border: 'none', background: 'transparent', fontSize: 12, outline: 'none' }}
                            />
                            {item.correct === oIdx && <CheckCircle size={14} color="#10b981" />}
                          </div>
                          {/* 🔥 Preview rumus ter-render — biar guru gak cuma liat kode "$...$" mentah */}
                          {opt && opt.includes('$') && (
                            <div style={{ paddingLeft: 30, fontSize: 11, color: '#64748b' }}>
                              👁️ {renderMath(opt)}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ========================================================== */}
            {/* 🔥 TIPE 2: TABEL BENAR/SALAH */}
            {/* ========================================================== */}
            {item.type === 'truefalse' && (
              <div>
                <div style={{ marginBottom: 6 }}>
                  <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b' }}>Pernyataan</label>
                </div>
                {item.statements.map((stmt, sIdx) => (
                  <div key={sIdx} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <input 
                      value={stmt.text} 
                      onChange={e => {
                        const newStatements = [...item.statements];
                        newStatements[sIdx].text = e.target.value;
                        updateQuestion(item.id, 'statements', newStatements);
                      }}
                      placeholder={`Pernyataan ${sIdx + 1}`}
                      style={{ flex: 1, padding: 6, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 11, outline: 'none' }}
                    />
                    <button 
                      onClick={() => {
                        const newStatements = [...item.statements];
                        newStatements[sIdx].isTrue = !newStatements[sIdx].isTrue;
                        updateQuestion(item.id, 'statements', newStatements);
                        clearManualFlag(item.id);
                      }}
                      style={{
                        padding: '4px 12px',
                        borderRadius: 6,
                        background: stmt.isTrue ? '#dcfce7' : '#fee2e2',
                        border: `1px solid ${stmt.isTrue ? '#10b981' : '#ef4444'}`,
                        color: stmt.isTrue ? '#166534' : '#dc2626',
                        cursor: 'pointer',
                        fontSize: 10,
                        fontWeight: 600
                      }}
                    >
                      {stmt.isTrue ? '✅ Benar' : '❌ Salah'}
                    </button>
                    <button 
                      onClick={() => {
                        const newStatements = item.statements.filter((_, i) => i !== sIdx);
                        updateQuestion(item.id, 'statements', newStatements);
                      }}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                <button 
                  onClick={() => {
                    const newStatements = [...item.statements, { text: '', isTrue: true }];
                    updateQuestion(item.id, 'statements', newStatements);
                  }}
                  style={{ padding: '4px 12px', background: '#eef2ff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 10, fontWeight: 600, color: '#3b82f6', marginTop: 4 }}
                >
                  <Plus size={12} /> Tambah Pernyataan
                </button>
              </div>
            )}

            {/* ========================================================== */}
            {/* 🔥 TIPE 3: PILIH LEBIH DARI SATU */}
            {/* ========================================================== */}
            {item.type === 'multiselect' && (
              <div>
                <div style={{ marginBottom: 6 }}>
                  <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b' }}>Pilihan (Klik untuk pilih jawaban benar)</label>
                </div>
                {item.options.map((opt, oIdx) => {
                  const isCorrect = item.correctAnswers.includes(oIdx);
                  return (
                    <div key={oIdx}>
                    <div
                      onClick={() => {
                        const newCorrect = isCorrect 
                          ? item.correctAnswers.filter(i => i !== oIdx)
                          : [...item.correctAnswers, oIdx];
                        updateQuestion(item.id, 'correctAnswers', newCorrect);
                        clearManualFlag(item.id);
                      }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, cursor: 'pointer',
                        border: `2px solid ${isCorrect ? '#8b5cf6' : '#e2e8f0'}`,
                        background: isCorrect ? '#f3e8ff' : 'white',
                        transition: '0.2s',
                        marginBottom: 4
                      }}
                    >
                      <div style={{ 
                        width: 20, height: 20, borderRadius: 4,
                        border: `2px solid ${isCorrect ? '#8b5cf6' : '#cbd5e1'}`, 
                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        background: isCorrect ? '#8b5cf6' : 'white'
                      }}>
                        {isCorrect && <CheckSquare size={14} color="white" />}
                      </div>
                      <input 
                        value={opt} 
                        placeholder={`Opsi ${String.fromCharCode(65+oIdx)}`} 
                        onChange={e => {
                          const newOpts = [...item.options]; newOpts[oIdx] = e.target.value;
                          updateQuestion(item.id, 'options', newOpts);
                        }}
                        onClick={e => e.stopPropagation()}
                        style={{ flex: 1, border: 'none', background: 'transparent', fontSize: 12, outline: 'none' }} 
                      />
                      {isCorrect && <CheckCircle size={14} color="#8b5cf6"/>}
                    </div>
                    {/* 🔥 FIX: preview rumus ter-render -- sebelumnya cuma ada
                        di tipe Pilihan Ganda Biasa, jadi di tipe Pilih Lebih
                        dari Satu guru selalu liat kode LaTeX mentah kayak
                        "$\text{NaHCO}_3$" apa adanya. Sekarang disamakan. */}
                    {opt && opt.includes('$') && (
                      <div style={{ paddingLeft: 30, marginBottom: 4, fontSize: 11, color: '#64748b' }}>
                        👁️ {renderMath(opt)}
                      </div>
                    )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* ========================================================== */}
            {/* 🔥 TIPE 4: MEMBACA TEKS */}
            {/* ========================================================== */}
            {item.type === 'reading' && (
              <div>
                <div style={{ marginBottom: 8 }}>
                  <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b' }}>📖 Teks Bacaan</label>
                  <textarea 
                    value={item.readingText} 
                    onChange={e => updateQuestion(item.id, 'readingText', e.target.value)}
                    placeholder="Tempel teks bacaan di sini..."
                    style={{ width: '100%', minHeight: 120, padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, outline: 'none', resize: 'vertical', fontFamily: 'inherit' }}
                  />
                </div>
                <div style={{ marginBottom: 6 }}>
                  <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b' }}>📝 Pertanyaan</label>
                </div>
                {item.subQuestions.map((sq, sIdx) => (
                  <div key={sIdx} style={{ background: '#f8fafc', padding: 10, borderRadius: 8, marginBottom: 6 }}>
                    <input 
                      value={sq.q} 
                      onChange={e => {
                        const newSub = [...item.subQuestions];
                        newSub[sIdx].q = e.target.value;
                        updateQuestion(item.id, 'subQuestions', newSub);
                      }}
                      placeholder={`Pertanyaan ${sIdx + 1}`}
                      style={{ width: '100%', padding: 6, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 11, outline: 'none', marginBottom: 4 }}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                      {sq.options.map((opt, oIdx) => (
                        <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <button 
                            onClick={() => {
                              const newSub = [...item.subQuestions];
                              newSub[sIdx].correct = oIdx;
                              updateQuestion(item.id, 'subQuestions', newSub);
                              clearManualFlag(item.id);
                            }}
                            style={{ 
                              width: 16, height: 16, borderRadius: '50%', 
                              border: `2px solid ${sq.correct === oIdx ? '#10b981' : '#cbd5e1'}`,
                              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                            }}
                          >
                            {sq.correct === oIdx && <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} />}
                          </button>
                          <input 
                            value={opt} 
                            placeholder={`Opsi ${String.fromCharCode(65+oIdx)}`} 
                            onChange={e => {
                              const newSub = [...item.subQuestions];
                              newSub[sIdx].options[oIdx] = e.target.value;
                              updateQuestion(item.id, 'subQuestions', newSub);
                            }}
                            style={{ flex: 1, padding: '4px 6px', borderRadius: 4, border: '1px solid #e2e8f0', fontSize: 10, outline: 'none' }}
                          />
                        </div>
                      ))}
                    </div>
                    <button 
                      onClick={() => {
                        const newSub = item.subQuestions.filter((_, i) => i !== sIdx);
                        updateQuestion(item.id, 'subQuestions', newSub);
                      }}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 10, marginTop: 4 }}
                    >
                      <X size={12} /> Hapus Pertanyaan
                    </button>
                  </div>
                ))}
                <button 
                  onClick={() => {
                    const newSub = [...item.subQuestions, { q: '', options: ['', '', '', ''], correct: 0 }];
                    updateQuestion(item.id, 'subQuestions', newSub);
                  }}
                  style={{ padding: '4px 12px', background: '#eef2ff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 10, fontWeight: 600, color: '#3b82f6' }}
                >
                  <Plus size={12} /> Tambah Pertanyaan
                </button>
              </div>
            )}

            {/* ========================================================== */}
            {/* 🔥 TIPE 5: ISIAN SINGKAT */}
            {/* ========================================================== */}
            {item.type === 'shortanswer' && (
              <div>
                <div style={{ marginBottom: 6 }}>
                  <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b' }}>🔑 Kunci Jawaban</label>
                  <input 
                    value={item.shortAnswer} 
                    onChange={e => { updateQuestion(item.id, 'shortAnswer', e.target.value); clearManualFlag(item.id); }}
                    placeholder="Masukkan jawaban yang benar..."
                    style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12, outline: 'none' }}
                  />
                  <p style={{ fontSize: 9, color: '#94a3b8', marginTop: 2 }}>
                    💡 Siswa akan mengetik jawaban. Gunakan $...$ untuk rumus matematika.
                  </p>
                </div>
              </div>
            )}

            {/* ========================================================== */}
            {/* 🔥 TIPE 6: SEBAB AKIBAT */}
            {/* ========================================================== */}
            {item.type === 'causeeffect' && (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b' }}>📌 SEBAB</label>
                    <textarea 
                      value={item.cause} 
                      onChange={e => updateQuestion(item.id, 'cause', e.target.value)}
                      placeholder="Tulis pernyataan sebab..."
                      style={{ width: '100%', minHeight: 60, padding: 8, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12, outline: 'none', resize: 'vertical' }}
                    />
                    <button 
                      onClick={() => { updateQuestion(item.id, 'isCauseTrue', !item.isCauseTrue); clearManualFlag(item.id); }}
                      style={{
                        marginTop: 4,
                        padding: '4px 12px',
                        borderRadius: 6,
                        background: item.isCauseTrue ? '#dcfce7' : '#fee2e2',
                        border: `1px solid ${item.isCauseTrue ? '#10b981' : '#ef4444'}`,
                        color: item.isCauseTrue ? '#166534' : '#dc2626',
                        cursor: 'pointer',
                        fontSize: 10,
                        fontWeight: 600
                      }}
                    >
                      {item.isCauseTrue ? '✅ Pernyataan BENAR' : '❌ Pernyataan SALAH'}
                    </button>
                  </div>
                  <div>
                    <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b' }}>🔗 AKIBAT</label>
                    <textarea 
                      value={item.effect} 
                      onChange={e => updateQuestion(item.id, 'effect', e.target.value)}
                      placeholder="Tulis pernyataan akibat..."
                      style={{ width: '100%', minHeight: 60, padding: 8, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12, outline: 'none', resize: 'vertical' }}
                    />
                    <button 
                      onClick={() => { updateQuestion(item.id, 'isEffectTrue', !item.isEffectTrue); clearManualFlag(item.id); }}
                      style={{
                        marginTop: 4,
                        padding: '4px 12px',
                        borderRadius: 6,
                        background: item.isEffectTrue ? '#dcfce7' : '#fee2e2',
                        border: `1px solid ${item.isEffectTrue ? '#10b981' : '#ef4444'}`,
                        color: item.isEffectTrue ? '#166534' : '#dc2626',
                        cursor: 'pointer',
                        fontSize: 10,
                        fontWeight: 600
                      }}
                    >
                      {item.isEffectTrue ? '✅ Pernyataan BENAR' : '❌ Pernyataan SALAH'}
                    </button>
                  </div>
                </div>
                <div style={{ marginTop: 8, padding: 8, background: '#f0fdf4', borderRadius: 6, border: '1px solid #bbf7d0' }}>
                  <p style={{ fontSize: 10, color: '#166534', margin: 0 }}>
                    💡 Siswa akan menilai: 
                    {item.isCauseTrue ? ' Sebab BENAR' : ' Sebab SALAH'} dan 
                    {item.isEffectTrue ? ' Akibat BENAR' : ' Akibat SALAH'}
                  </p>
                </div>
              </div>
            )}

            {/* ========================================================== */}
            {/* 🔥 TIPE 7: MENJODOHKAN */}
            {/* ========================================================== */}
            {item.type === 'matching' && (
              <div>
                <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 6 }}>
                  🔗 Pasangan Kiri ↔ Kanan (siswa menjodohkan)
                </label>
                {item.matchingPairs.map((pair, pIdx) => (
                  <div key={pIdx} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <input
                      value={pair.left}
                      onChange={(e) => {
                        const newPairs = [...item.matchingPairs];
                        newPairs[pIdx] = { ...newPairs[pIdx], left: e.target.value };
                        updateQuestion(item.id, 'matchingPairs', newPairs);
                      }}
                      placeholder={`Kiri ${pIdx + 1}`}
                      style={{ flex: 1, padding: 6, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 11, outline: 'none' }}
                    />
                    <ArrowLeftRight size={12} color="#94a3b8" />
                    <input
                      value={pair.right}
                      onChange={(e) => {
                        const newPairs = [...item.matchingPairs];
                        newPairs[pIdx] = { ...newPairs[pIdx], right: e.target.value };
                        updateQuestion(item.id, 'matchingPairs', newPairs);
                      }}
                      placeholder={`Kanan ${pIdx + 1} (jodoh yang benar)`}
                      style={{ flex: 1, padding: 6, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 11, outline: 'none' }}
                    />
                    <button
                      onClick={() => {
                        const newPairs = item.matchingPairs.filter((_, i) => i !== pIdx);
                        updateQuestion(item.id, 'matchingPairs', newPairs);
                      }}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => {
                    const newPairs = [...item.matchingPairs, { left: '', right: '' }];
                    updateQuestion(item.id, 'matchingPairs', newPairs);
                  }}
                  style={{ padding: '4px 12px', background: '#fdf2f8', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 10, fontWeight: 600, color: '#ec4899', marginTop: 4 }}
                >
                  <Plus size={12} /> Tambah Pasangan
                </button>
                <p style={{ fontSize: 9, color: '#94a3b8', marginTop: 6 }}>
                  💡 Urutan kiri tetap; sistem akan mengacak urutan kolom kanan saat ditampilkan ke siswa.
                </p>
              </div>
            )}

            {/* Pembahasan - Mode Ujian */}
            {quizMode === 'advanced' && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <HelpCircle size={14} color="#673ab7" />
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#673ab7' }}>Pembahasan</span>
                </div>
                <textarea 
                  value={item.explanation || ''} 
                  onChange={e => updateQuestion(item.id, 'explanation', e.target.value)}
                  placeholder="Tulis pembahasan soal ini..."
                  style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 11, outline: 'none', resize: 'vertical', fontFamily: 'inherit' }}
                  rows={2}
                />
                {/* 🔥 Preview rumus ter-render — biar guru bisa BACA pembahasannya, bukan cuma liat kode LaTeX mentah */}
                {item.explanation && (
                  <div style={{ marginTop: 6, padding: 10, background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12, lineHeight: 1.6 }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>👁️ TAMPILAN UNTUK DIBACA</div>
                    {renderMath(item.explanation)}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // ============================================================
  // 🔥 RENDER PREVIEW
  // ============================================================
  if (previewMode) {
    return (
      <div style={{ maxWidth: 900, margin: '0 auto', padding: 20 }}>
        <div style={{ 
          background: 'linear-gradient(135deg, #673ab7, #8b5cf6)', 
          padding: '16px 20px', 
          borderRadius: 12, 
          marginBottom: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10
        }}>
          <div>
            <h2 style={{ margin: 0, color: 'white', fontSize: isMobile ? 16 : 20 }}>👁️ Preview: {quizTitle || 'Kuis'}</h2>
            <p style={{ margin: '4px 0 0', color: 'rgba(255,255,255,0.7)', fontSize: 12 }}>Simulasi tampilan siswa</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={toggleCorrectAnswers} style={{ 
              padding: '6px 14px', 
              background: showCorrectAnswers ? 'rgba(16,185,129,0.3)' : 'rgba(255,255,255,0.15)', 
              color: 'white', 
              border: showCorrectAnswers ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.2)', 
              borderRadius: 8, 
              cursor: 'pointer', 
              fontWeight: 600, 
              fontSize: 11 
            }}>
              {showCorrectAnswers ? '✅ Tampilkan Jawaban' : '👁️ Sembunyikan Jawaban'}
            </button>
            <button onClick={handleClosePreview} style={{ padding: '8px 16px', background: 'rgba(255,255,255,0.15)', color: 'white', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 12 }}>
              <X size={14} /> Tutup
            </button>
          </div>
        </div>

        {questions.filter(q => q.q.trim() || q.qImage).map((item, idx) => {
          const userAnswer = previewAnswers[item.id];
          const isCorrect = (() => {
            if (item.type === 'multiselect') {
              return Array.isArray(userAnswer) && Array.isArray(item.correctAnswers) &&
                userAnswer.length === item.correctAnswers.length &&
                userAnswer.every(v => item.correctAnswers.includes(v));
            }
            if (item.type === 'truefalse') {
              return Array.isArray(userAnswer) && Array.isArray(item.statements) &&
                userAnswer.every((v, i) => v === item.statements[i].isTrue);
            }
            if (item.type === 'reading') {
              return Array.isArray(userAnswer) && Array.isArray(item.subQuestions) &&
                userAnswer.every((v, i) => v === item.subQuestions[i].correct);
            }
            if (item.type === 'shortanswer') {
              return userAnswer?.toLowerCase().trim() === item.shortAnswer?.toLowerCase().trim();
            }
            if (item.type === 'causeeffect') {
              return userAnswer?.cause === item.isCauseTrue && userAnswer?.effect === item.isEffectTrue;
            }
            return userAnswer === item.correct;
          })();
          
          return (
            <div key={item.id} style={{ 
              background: 'white', 
              padding: isMobile ? 15 : 20, 
              borderRadius: 12, 
              border: showCorrectAnswers ? (isCorrect ? '2px solid #10b981' : '2px solid #ef4444') : '2px solid #e2e8f0',
              marginBottom: 12
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <span style={{ fontSize: 10, fontWeight: 800, color: '#673ab7', background: '#f3e8ff', padding: '4px 10px', borderRadius: 6 }}>SOAL {idx + 1}</span>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '4px 10px', borderRadius: 6, background: userAnswer !== undefined ? (isCorrect ? '#dcfce7' : '#fee2e2') : '#f1f5f9', color: userAnswer !== undefined ? (isCorrect ? '#166534' : '#dc2626') : '#94a3b8' }}>
                  {userAnswer !== undefined ? (isCorrect ? '✅ Benar' : '❌ Salah') : '⏳ Belum'}
                </span>
              </div>
              
              {item.qImage && <img src={item.qImage} alt="Soal" style={{ maxHeight: 120, borderRadius: 8, marginBottom: 8 }} />}
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>{renderMath(item.q)}</div>

              {/* 🔥 FIX BUG BESAR: sebelumnya SEMUA tipe soal di preview ini
                  dipaksa render sebagai pilihan ganda A/B/C/D (`item.options.map`),
                  gak peduli tipe aslinya. Buat "Isian Singkat", "Tabel
                  Benar/Salah", "Sebab Akibat", "Menjodohkan", "Membaca Teks" --
                  field `options` itu kosong/gak relevan, jadi hasilnya kacau
                  (kotak kosong dikasih huruf A/B/C/D, "Jawaban benar" nunjuk ke
                  opsi yang gak ada). Sekarang tiap tipe dirender sesuai
                  bentuknya masing-masing. */}
              {item.type === 'multiple' && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 4 }}>
                  {item.options.map((opt, oIdx) => {
                    const isSelected = userAnswer === oIdx;
                    const isCorrectAnswer = oIdx === item.correct;
                    let bgColor = 'white', borderColor = '#e2e8f0';
                    if (showCorrectAnswers) {
                      if (isCorrectAnswer) { bgColor = '#dcfce7'; borderColor = '#10b981'; }
                      if (isSelected && !isCorrectAnswer) { bgColor = '#fee2e2'; borderColor = '#ef4444'; }
                    } else if (isSelected) { bgColor = '#eef2ff'; borderColor = '#3b82f6'; }
                    return (
                      <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', borderRadius: 6, border: `2px solid ${borderColor}`, background: bgColor }}>
                        <span style={{ width: 20, height: 20, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: isSelected ? '#3b82f6' : '#f1f5f9', color: isSelected ? 'white' : '#64748b', fontWeight: 700, fontSize: 10 }}>{String.fromCharCode(65 + oIdx)}</span>
                        <span style={{ fontSize: 12 }}>{renderMath(opt)}</span>
                        {showCorrectAnswers && isCorrectAnswer && <CheckCircle size={12} color="#10b981" style={{ marginLeft: 'auto' }} />}
                        {showCorrectAnswers && isSelected && !isCorrectAnswer && <X size={12} color="#ef4444" style={{ marginLeft: 'auto' }} />}
                      </div>
                    );
                  })}
                </div>
              )}

              {item.type === 'multiselect' && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 4 }}>
                  {item.options.map((opt, oIdx) => {
                    const isSelected = userAnswer?.includes(oIdx) || false;
                    const isCorrectAnswer = item.correctAnswers.includes(oIdx);
                    let bgColor = 'white', borderColor = '#e2e8f0';
                    if (showCorrectAnswers) {
                      if (isCorrectAnswer) { bgColor = '#dcfce7'; borderColor = '#10b981'; }
                      if (isSelected && !isCorrectAnswer) { bgColor = '#fee2e2'; borderColor = '#ef4444'; }
                    } else if (isSelected) { bgColor = '#eef2ff'; borderColor = '#3b82f6'; }
                    return (
                      <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px', borderRadius: 6, border: `2px solid ${borderColor}`, background: bgColor }}>
                        <span style={{ width: 20, height: 20, borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', background: isSelected ? '#3b82f6' : '#f1f5f9', color: isSelected ? 'white' : '#64748b', fontWeight: 700, fontSize: 10 }}>{String.fromCharCode(65 + oIdx)}</span>
                        <span style={{ fontSize: 12 }}>{renderMath(opt)}</span>
                        {showCorrectAnswers && isCorrectAnswer && <CheckCircle size={12} color="#10b981" style={{ marginLeft: 'auto' }} />}
                        {showCorrectAnswers && isSelected && !isCorrectAnswer && <X size={12} color="#ef4444" style={{ marginLeft: 'auto' }} />}
                      </div>
                    );
                  })}
                </div>
              )}

              {item.type === 'truefalse' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(item.statements || []).map((stmt, sIdx) => (
                    <div key={sIdx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                      <span style={{ fontSize: 12, flex: 1 }}>{sIdx + 1}. {renderMath(stmt.text)}</span>
                      {showCorrectAnswers && <span style={{ fontSize: 10, fontWeight: 700, color: stmt.isTrue ? '#10b981' : '#ef4444', whiteSpace: 'nowrap' }}>Kunci: {stmt.isTrue ? 'BENAR' : 'SALAH'}</span>}
                    </div>
                  ))}
                </div>
              )}

              {item.type === 'shortanswer' && (
                <div style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>Jawaban siswa berupa isian teks bebas.</span>
                  {showCorrectAnswers && (
                    <div style={{ marginTop: 6, fontSize: 12 }}>
                      <span style={{ fontWeight: 700, color: '#10b981' }}>Kunci: {renderMath(item.shortAnswer)}</span>
                    </div>
                  )}
                </div>
              )}

              {item.type === 'causeeffect' && (
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 8 }}>
                  <div style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: '#64748b', marginBottom: 4 }}>SEBAB</div>
                    <div style={{ fontSize: 12 }}>{renderMath(item.cause)}</div>
                    {showCorrectAnswers && <div style={{ marginTop: 4, fontSize: 10, fontWeight: 700, color: item.isCauseTrue ? '#10b981' : '#ef4444' }}>Kunci: {item.isCauseTrue ? 'BENAR' : 'SALAH'}</div>}
                  </div>
                  <div style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: '#64748b', marginBottom: 4 }}>AKIBAT</div>
                    <div style={{ fontSize: 12 }}>{renderMath(item.effect)}</div>
                    {showCorrectAnswers && <div style={{ marginTop: 4, fontSize: 10, fontWeight: 700, color: item.isEffectTrue ? '#10b981' : '#ef4444' }}>Kunci: {item.isEffectTrue ? 'BENAR' : 'SALAH'}</div>}
                  </div>
                </div>
              )}

              {item.type === 'matching' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {(item.matchingPairs || []).map((p, pIdx) => (
                    <div key={pIdx} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc', fontSize: 12 }}>
                      <span style={{ flex: 1 }}>{renderMath(p.left)}</span>
                      <span style={{ color: '#94a3b8' }}>→</span>
                      <span style={{ flex: 1, fontWeight: showCorrectAnswers ? 700 : 400, color: showCorrectAnswers ? '#10b981' : '#1e293b' }}>{renderMath(p.right)}</span>
                    </div>
                  ))}
                </div>
              )}

              {item.type === 'reading' && (
                <div>
                  {item.readingText && (
                    <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 10, fontSize: 12, fontStyle: 'italic', color: '#475569' }}>
                      {renderMath(item.readingText)}
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {(item.subQuestions || []).map((sq, sqIdx) => (
                      <div key={sqIdx}>
                        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>{sqIdx + 1}. {renderMath(sq.q)}</div>
                        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 4 }}>
                          {(sq.options || []).map((opt, oIdx) => {
                            const isCorrectAnswer = oIdx === sq.correct;
                            return (
                              <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', borderRadius: 6, border: `1px solid ${showCorrectAnswers && isCorrectAnswer ? '#10b981' : '#e2e8f0'}`, background: showCorrectAnswers && isCorrectAnswer ? '#dcfce7' : 'white' }}>
                                <span style={{ width: 18, height: 18, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f1f5f9', color: '#64748b', fontWeight: 700, fontSize: 9 }}>{String.fromCharCode(65 + oIdx)}</span>
                                <span style={{ fontSize: 11 }}>{renderMath(opt)}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showCorrectAnswers && (item.type === 'multiple' || item.type === 'multiselect') && (
                <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #e2e8f0', fontSize: 11 }}>
                  <span style={{ color: '#64748b' }}>✅ Jawaban benar: </span>
                  <span style={{ fontWeight: 700, color: '#10b981' }}>
                    {item.type === 'multiselect' 
                      ? item.correctAnswers.map(i => item.options[i]).join(', ')
                      : item.options[item.correct] || `Opsi ${String.fromCharCode(65 + item.correct)}`}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        <div style={{ textAlign: 'center', padding: 16, background: '#f8fafc', borderRadius: 12 }}>
          <p style={{ fontSize: 12, color: '#64748b' }}>💡 Preview menampilkan jawaban benar secara otomatis</p>
          <button onClick={handleClosePreview} style={{ padding: '8px 24px', background: '#673ab7', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 12, marginTop: 8 }}>Tutup Preview</button>
        </div>
      </div>
    );
  }

  const jalankanHitungUlangSemuaSiswa = async (targetQuizId, latestQuizData) => {
    if (!targetQuizId || !Array.isArray(latestQuizData) || latestQuizData.length === 0) {
      return { total: 0, updated: 0 };
    }
    const qSub = query(collection(db, "jawaban_kuis"), where("modulId", "==", targetQuizId));
    const snapSub = await getDocs(qSub);
    if (snapSub.empty) return { total: 0, updated: 0 };

    const teacherName = localStorage.getItem('teacherName') || localStorage.getItem('userName') || 'Tentor';
    let updatedCount = 0;
    await Promise.all(
      snapSub.docs.map(async (d) => {
        const subData = d.data();
        const hasil = hitungUlangSubmissionSiswa(subData, latestQuizData);
        if (hasil.changed) updatedCount += 1;
        await updateDoc(doc(db, "jawaban_kuis", d.id), {
          details: hasil.details,
          correctAnswers: hasil.correctAnswers,
          totalQuestions: hasil.totalQuestions,
          score: hasil.newScore,
          status: 'Dinilai',
          regradedBy: teacherName,
          regradedAt: serverTimestamp(),
        });
      })
    );
    return { total: snapSub.docs.length, updated: updatedCount };
  };

  const handleManualRegradeAll = async () => {
    if (!actualQuizId || regradingAll) return;
    const latestQuizData = buildLatestQuizDataFromEditor();
    if (latestQuizData.length === 0) return alert('❌ Belum ada soal yang valid.');
    if (!window.confirm('🔄 Hitung ulang nilai seluruh siswa yang sudah mengerjakan kuis ini sesuai kunci jawaban yang sedang tampil sekarang? (Jawaban siswa tidak dihapus.)')) {
      return;
    }
    setRegradingAll(true);
    try {
      await updateDoc(doc(db, "bimbel_modul", actualQuizId), {
        quizData: latestQuizData,
        totalQuestions: latestQuizData.length,
        updatedAt: serverTimestamp(),
      });
      const statsRegrade = await jalankanHitungUlangSemuaSiswa(actualQuizId, latestQuizData);
      if (statsRegrade.total === 0) {
        showToast('✅ Kunci jawaban tersimpan. Belum ada siswa yang mengumpulkan jawaban.');
      } else {
        showToast(`✅ Selesai! ${statsRegrade.total} jawaban siswa dihitung ulang (${statsRegrade.updated} nilai berubah).`);
        if (showAttemptsPanel) await loadStudentAttempts();
      }
    } catch (err) {
      alert('❌ Gagal menghitung ulang nilai siswa: ' + err.message);
    } finally {
      setRegradingAll(false);
    }
  };

  // ============================================================
  // 🔥 SAVE QUIZ - DENGAN INTEGRASI MODUL
  // ============================================================
  const handleSaveQuiz = async () => {
    const valid = questions.filter(q => q.q.trim() || q.qImage);
    if (valid.length === 0) return alert("❌ Minimal 1 soal!");
    if (!quizTitle) return alert("❌ Judul kuis wajib diisi!");
    // 🔥 BARU: FIX BUG AKAR MASALAH "Mapel Umum" -- validasi ini yang
    // mastiin kuis TIDAK PERNAH bisa tersimpan lagi tanpa mapel & kodeMapel
    // yang beneran valid (lihat penjelasan lengkap di loadRefs soal
    // kenapa ini penting: kodeMapel kosong = target siswa gak tersaring
    // sama sekali = bocor ke semua siswa lintas mapel).
    // 🔥 FIX BUG AKAR "guru terblokir gak bisa simpan kuis dalam modul":
    // validasi mapel di bawah ini SEKARANG DIPISAH jadi dua jalur:
    //  (a) Kuis MANDIRI (isFromModul === false) -- mapelnya milik guru
    //      sendiri, jadi tetap WAJIB dicocokkan persis ke daftar mapel yang
    //      beneran terdaftar buat guru ini (mencegah kasus "Mapel Umum"
    //      lama, lihat penjelasan panjang di loadRefs).
    //  (b) Kuis DALAM MODUL (isFromModul === true) -- mapelnya 100% WARISAN
    //      dari modul induk (lihat panel "1. Identitas Kuis" & fetchQuiz di
    //      atas), BUKAN pilihan bebas guru dari dropdown mapelnya sendiri.
    //      Sebelumnya kuis-dalam-modul ikut kena pengecekan
    //      `teacherMapelOptions.some(...)` yang sama seperti kuis mandiri --
    //      begitu kodeMapel warisan modul gak PERSIS cocok satu-satu dengan
    //      salah satu mapel guru yang lagi login (misal guru kolaborator,
    //      atau sekadar format string beda), simpan ditolak dengan pesan
    //      seolah guru belum terdaftar mapel apa pun, padahal dia jelas
    //      berhak (sudah lolos pengecekan akses edit di ModulManager).
    //      Sekarang kuis-dalam-modul cukup dicek ADA isinya (gak kosong),
    //      gak perlu cocok ke daftar mapel pribadi guru ini.
    if (!quizSubject || !kodeMapel) {
      return alert(
        isFromModul
          ? "❌ Mapel dari modul induk belum termuat. Tunggu sebentar lalu coba simpan lagi -- kalau masih gagal, buka ulang halaman ini."
          : teacherMapelOptions.length === 0
            ? "❌ Kamu belum terdaftar mengajar mapel apa pun. Hubungi admin untuk didaftarkan ke mapel dulu sebelum bisa membuat kuis."
            : "❌ Pilih mapel yang valid dari daftar dulu sebelum menyimpan (mapel kuis ini belum/tidak valid)."
      );
    }
    // 🔥 BARU: jaga-jaga tambahan -- kalau quizSubject somehow gak
    // cocok persis sama salah satu mapel guru yang beneran terdaftar
    // (misal nilai lama/orphan yang belum diganti guru), tetap tolak.
    // Cuma berlaku buat kuis MANDIRI -- kuis dalam modul warisan mapelnya
    // dari modul induk, bukan dari daftar mapel pribadi guru ini (lihat
    // penjelasan di atas).
    if (!isFromModul && !teacherMapelOptions.some(o => o.nama === quizSubject && o.kode === kodeMapel)) {
      return alert("❌ Mapel yang dipilih sudah tidak valid. Silakan pilih ulang mapel dari daftar dropdown sebelum menyimpan.");
    }
    // 🔒 WAJIB TUJUAN JELAS: dilarang menerbitkan kuis tanpa tujuan kelas/rombel atau siswa spesifik
    if (!isFromModul) {
      if (publishTarget !== 'jadwal' && publishTarget !== 'siswa') {
        return alert("❌ Wajib pilih tujuan kuis: pilih Jadwal Kelas / Rombel (mis. 9A / 7B) atau Siswa Tertentu!");
      }
      if (publishTarget === 'jadwal' && (selectedScheduleIds.length === 0 || selectedStudentsForQuiz.length === 0)) {
        return alert("❌ Wajib pilih minimal 1 Jadwal Kelas / Rombel terlebih dahulu sebelum menerbitkan kuis!");
      }
      if (publishTarget === 'siswa' && selectedStudentsForQuiz.length === 0) {
        return alert("❌ Pilih minimal 1 siswa tujuan terlebih dahulu!");
      }
    }

    const stillNeedsReview = valid.filter(q => q.needsManualAnswer).length;
    if (stillNeedsReview > 0) {
      const lanjut = window.confirm(`⚠️ Masih ada ${stillNeedsReview} soal yang belum ditandai jawaban benarnya. Tetap simpan?`);
      if (!lanjut) return;
    }

    // PROFESSIONAL QUALITY GATE: soal yang secara eksplisit membutuhkan
    // stimulus visual tidak boleh diterbitkan tanpa stimulus. Ini mencegah
    // kasus seperti "jam 08:30" yang tampil tanpa jam yang benar.
    const missingVisual = valid.find(q => q.visualRequired && !q.qImage);
    if (missingVisual) {
      return alert(
        `❌ Soal #${valid.indexOf(missingVisual) + 1} membutuhkan gambar/diagram (${missingVisual.visualKind || 'visual'}) tetapi stimulus belum tersedia. ` +
        `Lengkapi gambarnya dulu sebelum kuis diterbitkan.`
      );
    }

    // Soal riset internet harus tetap menyimpan minimal satu sumber untuk
    // audit guru. Soal AI biasa tidak terkena aturan ini.
    const researchWithoutSource = valid.find(q => q.researchBacked && (!Array.isArray(q.researchSources) || q.researchSources.length === 0));
    if (researchWithoutSource) {
      return alert(`❌ Ada soal yang bertanda RISET INTERNET tetapi sumber risetnya hilang. Generate ulang soal tersebut agar jejak sumber tetap ada.`);
    }
    
    if (useSchedule) {
      const open = new Date(quizOpenDate);
      const close = new Date(quizCloseDate);
      if (Number.isNaN(open.getTime()) || Number.isNaN(close.getTime())) {
        return alert("❌ Tanggal buka dan tanggal tutup jadwal kuis tidak valid.");
      }
      if (open >= close) return alert("❌ Tanggal buka harus lebih awal dari tanggal tutup!");
    }
    
    setLoading(true);
    try {
      // 🔥 Dipindah ke atas: dipakai di SEMUA jalur simpan (bukan cuma kuis
      // mandiri), supaya guruId konsisten ada di setiap dokumen kuis —
      // ini yang dipakai CekTugasSiswa.jsx buat nampilin submission ke guru
      // yang benar, jadi harus selalu keisi, gak boleh ketinggalan.
      const savedTeacher = JSON.parse(localStorage.getItem('teacherData') || '{}');

      const quizPayload = {
        // 🔥 FIX BUG PENTING: Firestore MENOLAK field bernilai `undefined` (bikin
        // addDoc/updateDoc gagal total dengan error "Unsupported field value:
        // undefined"). Sebelumnya banyak field di sini pakai `: undefined` kalau
        // tipe soalnya beda — itu penyebab kuis gagal disimpan. Sekarang SEMUA
        // field selalu diisi nilai valid (null/array kosong/string kosong),
        // apapun tipe soalnya.
        quizData: pastikanIdSoalUnik(valid, { mode: 'deterministik', prefix: 'mq' }).map(q => ({ 
          id: q.id, 
          type: q.type || 'multiple',
          question: q.q.trim(), 
          questionImage: q.qImage || '',
          options: q.options || ['', '', '', ''],
          optionImages: q.optionImages || ['', '', '', ''],
          optionsAreImages: Boolean(q.optionsAreImages) || (Array.isArray(q.optionImages) && q.optionImages.some(Boolean)),
          correctAnswer: q.type === 'multiselect' ? null : (q.correct ?? 0),
          correctAnswers: q.type === 'multiselect' ? (q.correctAnswers || []) : [],
          explanation: q.explanation || '',
          statements: q.type === 'truefalse' ? (q.statements || []) : [],
          readingText: q.type === 'reading' ? (q.readingText || '') : '',
          subQuestions: q.type === 'reading' ? (q.subQuestions || []) : [],
          shortAnswer: q.type === 'shortanswer' ? (q.shortAnswer || '') : '',
          cause: q.type === 'causeeffect' ? (q.cause || '') : '',
          effect: q.type === 'causeeffect' ? (q.effect || '') : '',
          isCauseTrue: q.type === 'causeeffect' ? !!q.isCauseTrue : true,
          isEffectTrue: q.type === 'causeeffect' ? !!q.isEffectTrue : true,
          matchingPairs: q.type === 'matching' ? (q.matchingPairs || []) : [],
          // 🔥 BARU: simpan sinyal "AI menyarankan gambar" supaya kalau guru
          // buka lagi kuis ini nanti buat diedit, hint-nya masih ada
          // (bukan cuma muncul sekali pas baru di-generate lalu hilang).
          // Otomatis gak lagi relevan begitu guru sudah upload gambarnya
          // sendiri (dicek via `!item.qImage` di tampilan, bukan di sini).
          needsImage: q.needsImage || false,
          imageHint: q.imageHint || '',
          imageSource: q.imageSource || null,
          researchBacked: q.researchBacked || false,
          researchSources: q.researchSources || [],
          visualRequired: q.visualRequired || false,
          visualKind: q.visualKind || 'none',
          // 🔥 BARU: sebelumnya bobot (difficulty) & capaian (competency)
          // per butir soal -- yang sudah dihitung Blueprint Engine sejak
          // awal -- gak pernah ikut disimpan ke Firestore, jadi hilang
          // begitu kuis ditutup/dibuka lagi. Sekarang disertakan.
          difficulty: q.difficulty || '',
          competency: q.competency || '',
        })),
        totalQuestions: valid.length,
        deadlineQuiz: null, // field lama, sudah tidak dipakai (lihat catatan di Identitas Kuis)
        useSchedule: useSchedule,
        quizOpenDate: useSchedule ? quizOpenDate : null,
        quizCloseDate: useSchedule ? quizCloseDate : null,
        updatedAt: serverTimestamp(),
        generatedByAI: isAIGenerated,
        generatedAt: isAIGenerated ? serverTimestamp() : null,
        // 🔥 Selalu disertakan (gak cuma di Mode Ujian) — guru bisa milih siswa
        // langsung lihat nilai angka setelah submit, atau disembunyikan dulu
        // (misal guru mau cek/bahas manual sebelum siswa tau nilainya).
        showScoreToStudent: showScoreToStudent,
      };

      // Selalu simpan seluruh pengaturan kuis dari satu alur terbuka
      quizPayload.quizMode = (antiCheatEnabled || timeLimit > 0) ? 'advanced' : 'simple';
      quizPayload.timeLimit = Number(timeLimit) > 0 ? Number(timeLimit) : 0;
      quizPayload.randomOrder = Boolean(randomOrder);
      quizPayload.maxAttempts = Number(maxAttempts) >= 0 ? Number(maxAttempts) : 1;
      quizPayload.showExplanation = Boolean(showExplanation);
      quizPayload.difficulty = difficulty || 'Sedang';
      quizPayload.antiCheatEnabled = Boolean(antiCheatEnabled);

      // 🔥 FIX BUG PALING PENTING (baru ditemukan): kalau ini KUIS YANG SUDAH
      // ADA lagi diedit (bukan bikin baru), langsung UPDATE dokumen itu
      // sendiri di tempat. Ini WAJIB dicek PALING DULU, sebelum percabangan
      // lain (isFromModul / Tautkan ke Modul) — soalnya kalau enggak, sistem
      // bisa salah kira ini "mau bikin kuis baru ditautkan ke modul lain"
      // dan malah bikin DUPLIKAT.
      //
      // 🔥 FIX BUG KRUSIAL (kasus nyata): update ini SEBELUMNYA TIDAK
      // MENYERTAKAN field target sama sekali (targetKategori, targetKelas,
      // sendToSpecificStudents, selectedStudents, studentIds) — cuma
      // quizPayload + title + subject. Akibatnya: kalau guru bikin kuis
      // dengan target biasa (jenjang/kelas) dulu, lalu BELAKANGAN buka lagi
      // buat diedit dan ganti ke "Siswa Tertentu" (pilih nama siswa
      // langsung), pilihan itu KELIHATAN tersimpan di UI tapi SEBENARNYA
      // TIDAK PERNAH nyampe ke database sama sekali — field
      // `sendToSpecificStudents` di database tetap `false` (nilai lama),
      // jadi siswa yang dipilih guru tetap kena pengecekan mapel/kelas
      // biasa dan ditolak, walau di layar guru keliatan sudah benar. Ini
      // yang bikin fitur "Siswa Tertentu" kelihatan "gak jalan" padahal
      // sebenarnya cuma gak pernah kesimpen.
      if (isEditingExistingQuiz && !isFromModul) {
        await updateDoc(doc(db, "bimbel_modul", modulId), {
          ...quizPayload,
          title: quizTitle.toUpperCase(),
          subject: quizSubject || "Kuis",
          kodeMapel: kodeMapel || '',
          targetKategori: publishTarget === 'jenjang' ? selectedProgram : "Semua",
          targetKelas: publishTarget === 'jenjang' ? selectedKelas : "Semua",
          sendToSpecificStudents: publishTarget === 'siswa' || publishTarget === 'jadwal',
          selectedStudents: (publishTarget === 'siswa' || publishTarget === 'jadwal') ? selectedStudentsForQuiz : [],
          studentIds: (publishTarget === 'siswa' || publishTarget === 'jadwal') ? selectedStudentsForQuiz.map(s => s.studentId || s.id) : [],
          targetJadwalId: publishTarget === 'jadwal' ? (selectedScheduleIds[0] || '') : '',
          targetJadwalIds: publishTarget === 'jadwal' ? selectedScheduleIds : [],
          targetRombel: publishTarget === 'jadwal' ? targetRombel : '',
        });
        let regradeInfo = '';
        try {
          const statsRegrade = await jalankanHitungUlangSemuaSiswa(modulId, quizPayload.quizData);
          if (statsRegrade.total > 0) {
            regradeInfo = `\n\n🔄 Nilai ${statsRegrade.total} siswa yang sudah mengerjakan otomatis dihitung ulang sesuai kunci terbaru (${statsRegrade.updated} nilai siswa diperbarui).`;
          }
        } catch (reErr) {
          console.warn('Auto-regrade setelah simpan kuis gagal:', reErr?.message);
        }
        alert(`✅ Kuis "${quizTitle}" berhasil diperbarui!${regradeInfo}`);
        localStorage.removeItem(draftKey);
        navigate(-1);
        return;
      }

      // 🔥 JIKA DARI MODUL
      if (isFromModul) {
        const modulSnap = await getDoc(doc(db, "bimbel_modul", modulId));
        if (modulSnap.exists()) {
          const modulData = modulSnap.data();
          const blocks = modulData.blocks || [];
          
          let sectionIndex = blocks.findIndex(b => 
            String(b.id) === String(sectionId) || b.id === sectionId
          );
          
          // 🔥 FIX BUG "Section tidak ditemukan": kalau section belum tercatat
          // di modul (misal auto-save telat / section dibuat sangat baru),
          // JANGAN gagal mati. Bikin section baru bertipe quiz otomatis, biar
          // guru gak pernah kejebak error yang bikin kerjaan hilang.
          if (sectionIndex === -1) {
            blocks.push({
              id: sectionId,
              type: 'quiz',
              title: quizTitle || 'Kuis',
              quizId: null,
            });
            sectionIndex = blocks.length - 1;
          }
          
          const section = blocks[sectionIndex];
          let quizId = section.quizId;

          // 🔥 FIX: dulu guruId gak pernah diisi di jalur ini, jadi kuis yang
          // ditautkan ke modul gak kedeteksi di halaman "Cek Tugas Siswa".
          // Utamakan guruId dari modul induknya (paling akurat, karena kuis
          // ini emang bagian dari modul itu), fallback ke akun guru yang lagi login.
          const ownerGuruId = modulData.guruId || savedTeacher.guruId || savedTeacher.id || '';
          const ownerGuruName = modulData.guruName || savedTeacher.nama || '';
          const ownerKodeMapel = modulData.kodeMapel || savedTeacher.kodeMapel || '';

          // 🔥 FIX BUG URGENT (revisi ke-2): perbaikan sebelumnya (menyalin
          // target modul induk ke kuisnya) ternyata masih bisa basi — kalau
          // guru UBAH target modul induk BELAKANGAN, kuis yang udah lebih
          // dulu dibuat gak ikut ke-update otomatis, jadi tetap bawa target
          // lama yang salah (persis laporan "sudah update tapi masih nyasar").
          //
          // Fix yang benar: kuis ini ditandai `parentModulId` — dengan
          // penanda ini, sisi siswa TIDAK PERNAH mengevaluasi target kuis ini
          // sendiri sama sekali. Aksesnya 100% ngikut modul induk, bukan
          // ngikut field target di kuisnya sendiri (yang gampang basi).
          // Target tetap disalin sebagai CADANGAN kalau ada bagian sistem
          // yang belum diperbarui buat baca parentModulId.
          const inheritedTargeting = {
            parentModulId: modulId,
            targetKategori: modulData.targetKategori || 'Semua',
            targetKelas: modulData.targetKelas || 'Semua',
            sendToSpecificStudents: !!modulData.sendToSpecificStudents,
            selectedStudents: modulData.selectedStudents || [],
            studentIds: modulData.studentIds || [],
          };
          
          if (quizId) {
            // 🔥 FIX BUG: sebelumnya update di sini TIDAK PERNAH menyertakan
            // `subject`/`title` -- jadi kalau guru edit ULANG kuis yang udah
            // nempel di modul (bukan bikin baru), field mapel & judulnya di
            // database TETAP nyangkut ke nilai lama dari kali PERTAMA
            // dibuat, walau guru udah ganti pilihan mapel/judul di form.
            // Ini bisa jadi biang kerok siswa "tidak memiliki akses" -- soal
            // pengecekan akses mapel siswa cocokin ke field `subject` ini,
            // jadi kalau field-nya basi/salah, aksesnya ikut salah walau
            // tampilan form guru udah keliatan benar.
            await updateDoc(doc(db, "bimbel_modul", quizId), {
              ...quizPayload,
              ...inheritedTargeting,
              title: quizTitle.toUpperCase(),
              subject: quizSubject || "Kuis",
              guruId: ownerGuruId,
              guruName: ownerGuruName,
              kodeMapel: ownerKodeMapel,
            });
            try {
              await jalankanHitungUlangSemuaSiswa(quizId, quizPayload.quizData);
            } catch (_reErr) { /* non-fatal */ }
          } else {
            // Buat quiz baru
            const newQuiz = await addDoc(collection(db, "bimbel_modul"), {
              ...quizPayload,
              ...inheritedTargeting,
              title: quizTitle.toUpperCase(),
              subject: quizSubject || "Kuis",
              type: 'kuis_mandiri',
              status: 'aktif',
              guruId: ownerGuruId,
              guruName: ownerGuruName,
              kodeMapel: ownerKodeMapel,
              createdAt: serverTimestamp()
            });
            quizId = newQuiz.id;
          }
          
          // 🔥 UPDATE SECTION DI MODUL
          blocks[sectionIndex] = {
            ...section,
            quizId: quizId,
            quizTitle: quizTitle,
            quizQuestions: valid.length
          };
          
          await updateDoc(doc(db, "bimbel_modul", modulId), {
            blocks: blocks,
            updatedAt: serverTimestamp()
          });
          
          alert(`✅ Kuis berhasil disimpan ke modul!`);
          // 🔥 FIX BUG NYATA: sebelumnya `navigate(-1)` (andalkan "kembali"
          // berdasar riwayat browser) -- ini GAK RELIABLE. Kalau riwayat
          // browser sempat "kacau" (refresh halaman, dibuka lewat cara
          // lain, dll), navigate(-1) bisa nyasar ke halaman MANA PUN yang
          // kebetulan ada di riwayat sebelumnya -- termasuk balik ke
          // halaman "buat modul baru" yang kosong (laporan nyata: "kembali
          // malah ke modul baru kosongan"). Sekarang navigasi eksplisit ke
          // modul yang BENERAN barusan diedit (`modulId` yang sama persis
          // dipakai buat updateDoc di atas) -- gak ngandelin riwayat
          // browser sama sekali, jadi SELALU balik ke modul yang benar.
          navigate(`/guru/modul/materi?edit=${modulId}`, { replace: true });
          return;
        }
      }

      // 🔥 BERUBAH: blok "Tautkan ke Modul" DIHAPUS TOTAL. Alasannya: dua
      // jalur berbeda buat hasil yang sama (nempelin kuis ke sebuah modul)
      // -- (1) lewat sini, pilih modul dari dropdown SETELAH kuis dibuat
      // terpisah, vs (2) lewat "Tambah Kuis" DARI DALAM ManageMateri.jsx --
      // bikin sistem gampang salah kira satu skenario sebagai skenario
      // lainnya. Sekarang cuma ada SATU jalan resmi buat kuis nempel ke
      // modul: dibuat DARI DALAM modul itu sendiri (isFromModul, ditangani
      // di percabangan atas). Kuis yang dibuat dari halaman ini SELALU jadi
      // kuis mandiri.
      //
      // 🔥 FIX BUG NYATA & PERKETAT: `kodeMapel` yang disimpan sekarang
      // pakai state `kodeMapel` (kode SATU mapel spesifik yang dipilih guru
      // di dropdown Identitas Kuis) -- BUKAN LAGI `savedTeacher.kodeMapel`
      // (gabungan SEMUA mapel guru itu). Sebelumnya, guru yang ngajar 3
      // mapel (mis. Bahasa Indonesia SD/SMP/SMA) selalu nyimpen KETIGA kode
      // itu ke SETIAP kuis yang dia buat, gak peduli mapel mana yang
      // sebenernya dipilih -- akibatnya kuis "Bahasa Indonesia SD" bisa
      // "nyasar" ketarget juga ke siswa SMP/SMA. Sekarang targetnya presisi
      // ke SATU mapel yang benar-benar dipilih.
      await addDoc(collection(db, "bimbel_modul"), {
        title: quizTitle.toUpperCase(),
        subject: quizSubject || "Kuis",
        ...quizPayload,
        type: 'kuis_mandiri',
        targetKategori: publishTarget === 'jenjang' ? selectedProgram : "Semua",
        targetKelas: publishTarget === 'jenjang' ? selectedKelas : "Semua",
        // 🔥 BARU: sebelumnya field-field ini TIDAK PERNAH ditulis di
        // jalur kuis standalone -- makanya "target siswa tertentu"
        // buat kuis mandiri gak pernah bisa berfungsi sama sekali.
        sendToSpecificStudents: publishTarget === 'siswa' || publishTarget === 'jadwal',
        selectedStudents: (publishTarget === 'siswa' || publishTarget === 'jadwal') ? selectedStudentsForQuiz : [],
        studentIds: (publishTarget === 'siswa' || publishTarget === 'jadwal') ? selectedStudentsForQuiz.map(s => s.studentId || s.id) : [],
        targetJadwalId: publishTarget === 'jadwal' ? (selectedScheduleIds[0] || '') : '',
        targetJadwalIds: publishTarget === 'jadwal' ? selectedScheduleIds : [],
        targetRombel: publishTarget === 'jadwal' ? targetRombel : '',
        status: 'aktif',
        guruId: savedTeacher.guruId || savedTeacher.id || '',
        kodeMapel: kodeMapel || savedTeacher.kodeMapel || '',
        guruName: savedTeacher.nama || '',
        authorName: localStorage.getItem('teacherName') || localStorage.getItem('userName') || "Guru",
        createdAt: serverTimestamp()
      });
      alert(`✅ Kuis mandiri diterbitkan!`);
      localStorage.removeItem(draftKey);
      navigate(-1);
    } catch (err) { 
      // 🔥 FIX BUG PENTING: sebelumnya `setLoading(false)` ditulis sebagai
      // baris BIASA setelah blok try/catch — bukan di dalam `finally`. Begitu
      // ada `return` di tengah proses (misal validasi "Pilih modul tujuan!"
      // gagal), `return` itu langsung KELUAR DARI SELURUH FUNGSI dan
      // MELOMPATI baris `setLoading(false)` yang ada di bawahnya — akibatnya
      // tombol macet loading terus tanpa pernah balik normal. Sekarang
      // `setLoading(false)` dipindah ke `finally`, yang DIJAMIN selalu
      // jalan apapun yang terjadi (sukses, gagal, atau return di tengah).
      alert("❌ Gagal: " + err.message); 
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // RENDER MAIN
  // ============================================================
  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: isMobile ? 12 : 20, paddingBottom: 100 }}>
      
      {toast && (
        <div style={{
          position: 'fixed', top: 20, right: 20, zIndex: 9999,
          padding: '12px 20px', borderRadius: 12,
          background: toast.type === 'error' ? '#ef4444' : '#10b981',
          color: 'white', fontWeight: 600, fontSize: 13,
          boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
          animation: 'fadeInUp 0.3s ease'
        }}>
          {toast.message}
        </div>
      )}

      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <button onClick={() => navigate(-1)} style={{ background: 'white', border: '1px solid #e2e8f0', padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
          <ArrowLeft size={14}/> Kembali
        </button>
        <h2 style={{ margin: 0, fontSize: isMobile ? 16 : 20, fontWeight: 800, color: '#1e293b' }}>
          ❓ {modulId ? `Kuis untuk Modul` : 'Buat Kuis Baru'}
          {isFromModul && <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 400 }}>#{modulId}</span>}
        </h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            onClick={handleUndo}
            disabled={historyPointer <= 0}
            title="Undo"
            style={{ background: 'white', border: '1px solid #e2e8f0', padding: '8px 10px', borderRadius: 8, cursor: historyPointer <= 0 ? 'not-allowed' : 'pointer', opacity: historyPointer <= 0 ? 0.4 : 1 }}
          >
            <Undo2 size={14} />
          </button>
          <button
            onClick={handleRedo}
            disabled={historyPointer >= history.length - 1}
            title="Redo"
            style={{ background: 'white', border: '1px solid #e2e8f0', padding: '8px 10px', borderRadius: 8, cursor: historyPointer >= history.length - 1 ? 'not-allowed' : 'pointer', opacity: historyPointer >= history.length - 1 ? 0.4 : 1 }}
          >
            <Redo2 size={14} />
          </button>
          <button 
            onClick={() => setShowBankSoalModal(true)} 
            title="Susun kuis otomatis dari kisi-kisi ujian atau pilih langsung dari Bank Soal Gemilang"
            style={{ 
              background: '#4f46e5',
              color: 'white', 
              border: 'none', 
              padding: '8px 14px', 
              borderRadius: 8, 
              fontWeight: 700, 
              fontSize: 12, 
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 2px 8px rgba(79,70,229,0.25)'
            }}
          >
            <Sparkles size={14} /> Kisi-Kisi & Bank Soal
          </button>
          <button
            type="button"
            onClick={() => {
              const hasContent = questions.some(q => q.q.trim() || q.qImage);
              if (!hasContent) return alert("❌ Belum ada soal untuk dicetak.");
              printQuizHtmlDocument({ quizTitle, quizSubject, targetRombel, questions, includeAnswerKey: false });
            }}
            title="Buka Naskah Soal Resmi Bimbel Gemilang (Kop + Pilihan 1/2 Kolom + A4/F4) siap Cetak / Simpan PDF"
            style={{ background: '#334155', color: 'white', border: 'none', padding: '8px 12px', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
          >
            <FileText size={14}/>
            Cetak Naskah (Siswa)
          </button>
          <button
            type="button"
            onClick={() => {
              const hasContent = questions.some(q => q.q.trim() || q.qImage);
              if (!hasContent) return alert("❌ Belum ada soal untuk dicetak.");
              printQuizHtmlDocument({ quizTitle, quizSubject, targetRombel, questions, includeAnswerKey: true });
            }}
            title="Buka Naskah Resmi Bimbel Gemilang lengkap dengan Kunci & Pembahasan (Pilihan 1/2 Kolom + A4/F4)"
            style={{ background: '#0d9488', color: 'white', border: 'none', padding: '8px 12px', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
          >
            <Download size={14}/>
            Soal + Kunci (PDF)
          </button>
          <button onClick={handlePreviewQuiz} style={{ background: '#8b5cf6', color: 'white', border: 'none', padding: '8px 14px', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
            <Eye size={14}/> Preview
          </button>
          <button onClick={handleSaveQuiz} disabled={loading} style={{ background: '#673ab7', color: 'white', border: 'none', padding: '8px 16px', borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
            {loading ? <Loader2 size={14} className="spin" /> : <Send size={14}/>} 
            {loading ? '...' : isFromModul ? 'Simpan ke Modul' : 'Terbitkan'}
          </button>
        </div>
      </div>

      {/* ========================================================== */}
      {/* 1️⃣ IDENTITAS KUIS */}
      {/* ========================================================== */}
      <div style={{ background: 'white', padding: isMobile ? 14 : 20, borderRadius: 14, border: '1px solid #e2e8f0', marginBottom: 16 }}>
        <h4 style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
          <FileText size={18} /> 1. Identitas Kuis
        </h4>
        <input value={quizTitle} onChange={e => setQuizTitle(e.target.value)} placeholder="Judul kuis..." style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, outline: 'none', marginBottom: 8, boxSizing: 'border-box' }} />
        {/* 🔥 FIX: field tanggal "deadline" yang dulu ada di sini dihapus —
            bikin bingung karena mirip "Jadwal Kuis" di bawah, padahal field ini
            TIDAK PERNAH dibaca/dipakai sama sekali di sisi siswa. Pengaturan
            buka/tutup kuis yang beneran berfungsi cuma "2. Jadwal Kuis". */}
        {/* 🔥 FIX KEBINGUNGAN & BLOKIR UTAMA (sama prinsipnya dengan panel
            "5. Target Publish" di bawah): kalau kuis ini BAGIAN DARI MODUL,
            mapel/kodeMapel-nya WAJIB 100% ikut modul induk -- guru gak perlu
            (dan gak boleh) pilih ulang dari dropdown mapel pribadinya
            sendiri. Sebelumnya dropdown editable ini tetap tampil buat kuis
            dalam-modul juga, lalu divalidasi HARUS PERSIS COCOK ke salah
            satu mapel guru yang lagi login (lihat handleSaveQuiz) -- itu
            akar masalah "guru terblokir gak bisa simpan kuis dalam modul"
            (kombinasi dengan kodeMapel yang lupa disalin di fetchQuiz di
            atas). Sekarang buat kuis-dalam-modul cukup tampilkan info
            read-only; validasi ketat itu juga sudah gak dipakai lagi buat
            kasus ini di handleSaveQuiz. */}
        {isFromModul ? (
          <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: '#166534' }}>
              📎 Mapel kuis ini otomatis mengikuti modul induk:
            </span>
            <span style={{ fontWeight: 700, fontSize: 12, color: '#166534' }}>
              {quizSubject || '(memuat...)'}
            </span>
            {kodeMapel && <span style={{ background: '#dcfce7', padding: '2px 10px', borderRadius: 6, fontSize: 10, fontWeight: 600, color: '#166534', whiteSpace: 'nowrap' }}>📌 {kodeMapel}</span>}
          </div>
        ) : (
        <>
        <div style={{ display: 'flex', gap: 8 }}>
          <select
            value={quizSubject}
            onChange={e => {
              const namaTerpilih = e.target.value;
              setQuizSubject(namaTerpilih);
              // 🔥 FIX: begitu guru ganti pilihan mapel, kodeMapel kuis ini
              // ikut disetel ke kode yang SPESIFIK punya mapel itu (bukan
              // tetap nyangkut ke kode gabungan semua mapel guru) -- ini
              // yang mastiin target siswa "Siswa Tertentu" di bawah otomatis
              // ikut nyaring sesuai mapel yang benar-benar dipilih di sini.
              const match = teacherMapelOptions.find(o => o.nama === namaTerpilih);
              setKodeMapel(match?.kode || '');
            }}
            disabled={subjects.length === 0}
            style={{ flex: 1, padding: 10, borderRadius: 8, border: `1px solid ${(!kodeMapel && quizSubject) ? '#f59e0b' : '#e2e8f0'}`, fontSize: 13, outline: 'none', background: subjects.length === 0 ? '#f1f5f9' : 'white', boxSizing: 'border-box' }}
          >
            <option value="">Pilih Mapel</option>
            {subjects.map(s => <option key={s} value={s}>{s}</option>)}
            {/* 🔥 BARU: kalau kuis ini kebetulan lagi bawa nilai mapel LAMA
                yang gak ada lagi di daftar mapel guru sekarang (data
                "orphan" -- lihat contoh kasus "Mapel Umum" yang sebenarnya
                gak pernah beneran terdaftar di mana pun), tampilkan SATU
                opsi tambahan yang jelas ditandai peringatan. Ini supaya
                guru LANGSUNG LIHAT ada yang gak beres (bukan dropdown
                kosong yang membingungkan), dan validasi di handleSaveQuiz
                akan TETAP MENOLAK simpan selama opsi ini yang kepilih --
                guru wajib ganti ke salah satu mapel asli di atas dulu. */}
            {quizSubject && !subjects.includes(quizSubject) && (
              <option value={quizSubject}>⚠️ {quizSubject} (mapel tidak valid — wajib diganti)</option>
            )}
          </select>
          {kodeMapel && <span style={{ background: '#ede9fe', padding: '0 12px', borderRadius: 6, fontSize: 10, fontWeight: 600, color: '#8b5cf6', display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>📌 {kodeMapel}</span>}
        </div>
        {subjects.length === 0 && (
          <p style={{ margin: '8px 0 0', fontSize: 11, color: '#b91c1c', background: '#fef2f2', padding: '8px 10px', borderRadius: 8 }}>
            ⚠️ Akun Anda belum terdaftar pada mata pelajaran mana pun di sistem. Mohon hubungi Admin untuk penetapan mata pelajaran sebelum menyimpan kuis.
          </p>
        )}
        {quizSubject && !subjects.includes(quizSubject) && subjects.length > 0 && (
          <p style={{ margin: '8px 0 0', fontSize: 11, color: '#b45309', background: '#fffbeb', padding: '8px 10px', borderRadius: 8 }}>
            ⚠️ Kuis ini tertaut ke mapel "{quizSubject}" yang sudah tidak valid/tidak terdaftar. Pilih salah satu mapel di atas sebelum menyimpan.
          </p>
        )}
        </>
        )}
      </div>

      {/* ========================================================== */}
      {/* 2️⃣ JADWAL KUIS */}
      {/* ========================================================== */}
      <div style={{ background: 'white', padding: isMobile ? 14 : 20, borderRadius: 14, border: '1px solid #e2e8f0', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={18} /> 2. Jadwal Kuis
          </h4>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
            <input type="checkbox" checked={useSchedule} onChange={() => setUseSchedule(!useSchedule)} />
            Aktifkan Jadwal
          </label>
        </div>
        
        {useSchedule && (
          <div style={{ display: 'flex', gap: 10, flexDirection: isMobile ? 'column' : 'row' }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>📅 Buka</label>
              <input type="datetime-local" value={quizOpenDate} onChange={e => setQuizOpenDate(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, outline: 'none', boxSizing: 'border-box' }} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 10, fontWeight: 600, color: '#64748b', display: 'block', marginBottom: 4 }}>📅 Tutup</label>
              <input type="datetime-local" value={quizCloseDate} onChange={e => setQuizCloseDate(e.target.value)} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, outline: 'none', boxSizing: 'border-box' }} />
            </div>
          </div>
        )}
        
        {useSchedule && (
          <div style={{ marginTop: 8, padding: 8, borderRadius: 6, background: getQuizStatus().color + '15', border: `1px solid ${getQuizStatus().color}`, fontSize: 11, fontWeight: 600, color: getQuizStatus().color, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            {getQuizStatus().icon} {getQuizStatus().label}
          </div>
        )}
      </div>

      {/* ========================================================== */}
      {/* 3️⃣ PENGATURAN KUIS & UJIAN (SATU ALUR TERBUKA) */}
      {/* ========================================================== */}
      <div style={{ background: 'white', padding: isMobile ? 14 : 20, borderRadius: 14, border: '1px solid #e2e8f0', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div>
            <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Settings size={18} /> 3. Pengaturan Kuis & Ujian
            </h4>
            <p style={{ margin: '3px 0 0', fontSize: 11, color: '#64748b' }}>
              Atur langsung kebutuhan kuis Anda di bawah ini — semua pengaturan langsung aktif saat disimpan.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setQuizMode('simple');
                setTimeLimit(0);
                setRandomOrder(true);
                setShowScoreToStudent(true);
                setShowExplanation(true);
                setAntiCheatEnabled(false);
              }}
              style={{
                padding: '6px 11px', borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                border: !antiCheatEnabled && timeLimit === 0 ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                background: !antiCheatEnabled && timeLimit === 0 ? '#eff6ff' : 'white',
                color: !antiCheatEnabled && timeLimit === 0 ? '#1d4ed8' : '#475569'
              }}
            >
              Preset: Latihan Harian
            </button>
            <button
              type="button"
              onClick={() => {
                setQuizMode('advanced');
                if (timeLimit === 0) setTimeLimit(45);
                setRandomOrder(true);
                setMaxAttempts(1);
                setAntiCheatEnabled(true);
              }}
              style={{
                padding: '6px 11px', borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                border: antiCheatEnabled ? '1.5px solid #6d28d9' : '1px solid #cbd5e1',
                background: antiCheatEnabled ? '#f5f3ff' : 'white',
                color: antiCheatEnabled ? '#5b21b6' : '#475569'
              }}
            >
              Preset: Mode Ujian Ketat
            </button>
          </div>
        </div>

        {/* Baris 1: Timer, Batas Percobaan, Tingkat Kesulitan */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 12, padding: '14px', borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 700, color: '#334155' }}>Timer Pengerjaan</label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, color: timeLimit > 0 ? '#4f46e5' : '#64748b', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={timeLimit > 0}
                  onChange={(e) => {
                    const aktif = e.target.checked;
                    setTimeLimit(aktif ? 30 : 0);
                    setQuizMode(aktif || antiCheatEnabled ? 'advanced' : 'simple');
                  }}
                />
                {timeLimit > 0 ? 'Aktif' : 'Nonaktif'}
              </label>
            </div>
            {timeLimit > 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={timeLimit}
                  onChange={e => setTimeLimit(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: '1px solid #818cf8', fontSize: 13, fontWeight: 700, background: 'white', color: '#0f172a' }}
                />
                <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>menit</span>
              </div>
            ) : (
              <div style={{ padding: '8px 10px', borderRadius: 8, border: '1px dashed #cbd5e1', background: '#f1f5f9', fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                Tanpa batas waktu
              </div>
            )}
          </div>

          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>
              Batas Percobaan
            </label>
            <input
              type="number"
              min="0"
              max="10"
              value={maxAttempts}
              onChange={e => setMaxAttempts(Math.max(0, parseInt(e.target.value, 10) || 0))}
              style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 600, background: 'white', color: '#0f172a' }}
            />
            <span style={{ fontSize: 10, color: '#64748b', display: 'block', marginTop: 3 }}>Maksimal pengerjaan (0 = tak terbatas)</span>
          </div>

          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 6 }}>
              Tingkat Kesulitan
            </label>
            <select
              value={difficulty}
              onChange={e => setDifficulty(e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 600, background: 'white', color: '#0f172a' }}
            >
              <option value="Mudah">Mudah</option>
              <option value="Sedang">Sedang</option>
              <option value="Sulit">Sulit</option>
            </select>
            <span style={{ fontSize: 10, color: '#64748b', display: 'block', marginTop: 3 }}>Label klasifikasi paket evaluasi</span>
          </div>
        </div>

        {/* Baris 2: Pilihan Perilaku Kuis (langsung terlihat & bisa dicentang bebas) */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10, marginTop: 12 }}>
          <label style={{
            display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 13px', borderRadius: 10, cursor: 'pointer',
            background: randomOrder ? '#f5f3ff' : '#f8fafc', border: `1px solid ${randomOrder ? '#c4b5fd' : '#e2e8f0'}`
          }}>
            <input type="checkbox" checked={randomOrder} onChange={e => setRandomOrder(e.target.checked)} style={{ marginTop: 2 }} />
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>Acak urutan soal</div>
              <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>Urutan nomor soal diacak otomatis untuk setiap siswa.</div>
            </div>
          </label>

          <label style={{
            display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 13px', borderRadius: 10, cursor: 'pointer',
            background: showScoreToStudent ? '#f0fdf4' : '#f8fafc', border: `1px solid ${showScoreToStudent ? '#bbf7d0' : '#e2e8f0'}`
          }}>
            <input type="checkbox" checked={showScoreToStudent} onChange={e => setShowScoreToStudent(e.target.checked)} style={{ marginTop: 2 }} />
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>Tampilkan nilai akhir ke siswa</div>
              <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>
                {showScoreToStudent ? 'Nilai langsung tampil setelah siswa mengirim jawaban.' : 'Nilai disembunyikan hingga diumumkan oleh tentor.'}
              </div>
            </div>
          </label>

          <label style={{
            display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 13px', borderRadius: 10, cursor: 'pointer',
            background: showExplanation ? '#eff6ff' : '#f8fafc', border: `1px solid ${showExplanation ? '#bfdbfe' : '#e2e8f0'}`
          }}>
            <input type="checkbox" checked={showExplanation} onChange={e => setShowExplanation(e.target.checked)} style={{ marginTop: 2 }} />
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>Tampilkan pembahasan setelah selesai</div>
              <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>Siswa dapat membuka kunci & pembahasan untuk belajar mandiri.</div>
            </div>
          </label>

          <label style={{
            display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 13px', borderRadius: 10, cursor: 'pointer',
            background: antiCheatEnabled ? '#fef2f2' : '#f8fafc', border: `1px solid ${antiCheatEnabled ? '#fecaca' : '#e2e8f0'}`
          }}>
            <input
              type="checkbox"
              checked={antiCheatEnabled}
              onChange={(e) => {
                const aktif = e.target.checked;
                setAntiCheatEnabled(aktif);
                setQuizMode(aktif || timeLimit > 0 ? 'advanced' : 'simple');
              }}
              style={{ marginTop: 2 }}
            />
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: antiCheatEnabled ? '#991b1b' : '#0f172a' }}>
                Mode Ujian Terkunci (Layar Penuh & Anti-Curang)
              </div>
              <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2, lineHeight: 1.45 }}>
                Mengunci layar penuh, memblokir penyalinan & tombol keluar, serta mencatat perpindahan tab/aplikasi pada perangkat siswa.
              </div>
            </div>
          </label>
        </div>

        {/* Monitoring Pengerjaan Siswa */}
        {isEditingExistingQuiz && actualQuizId && (
          <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}>
            <button
              type="button"
              onClick={handleToggleAttemptsPanel}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
                background: showAttemptsPanel ? '#fefce8' : '#f8fafc', border: `1px solid ${showAttemptsPanel ? '#fde047' : '#cbd5e1'}`,
                borderRadius: 10, padding: '11px 14px', cursor: 'pointer', textAlign: 'left',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
                Pemantauan Pengerjaan Siswa (Status Selesai, Hitung Ulang Nilai & Ulangi Kuis)
              </span>
              <span style={{ fontSize: 11, color: '#475569', fontWeight: 700 }}>{showAttemptsPanel ? 'Tutup ▲' : 'Buka ▼'}</span>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              <p style={{ fontSize: 11, color: '#64748b', margin: '0 2px', lineHeight: 1.55, flex: 1, minWidth: 220 }}>
                Pantau status penyelesaian kuis siswa, salin daftar pengingat WhatsApp, atau hitung ulang nilai seluruh siswa apabila Anda mengubah kunci jawaban.
              </p>
              <button
                type="button"
                onClick={handleManualRegradeAll}
                disabled={regradingAll}
                style={{
                  padding: '7px 12px',
                  borderRadius: 8,
                  border: '1px solid #818cf8',
                  background: '#eef2ff',
                  color: '#3730a3',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: regradingAll ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  flexShrink: 0,
                  opacity: regradingAll ? 0.65 : 1,
                }}
                title="Simpan kunci jawaban terbaru dan hitung ulang nilai semua siswa yang sudah mengerjakan"
              >
                {regradingAll ? <Loader2 size={13} className="spin" /> : <Zap size={13} />}
                {regradingAll ? 'Menghitung Ulang...' : 'Koreksi & Hitung Ulang Semua Siswa'}
              </button>
            </div>

            {showAttemptsPanel && (() => {
              const sudahSet = new Set(
                attemptsList.flatMap(a => [
                  String(a.studentNim || '').toLowerCase().trim(),
                  String(a.studentName || '').toLowerCase().trim(),
                ]).filter(Boolean)
              );
              const belumList = (selectedStudentsForQuiz || []).filter(st => {
                const sid = String(st.studentId || st.id || '').toLowerCase().trim();
                const nama = String(st.nama || '').toLowerCase().trim();
                return !sudahSet.has(sid) && !sudahSet.has(nama);
              });

              const salinDaftarBelumWa = () => {
                const baris = belumList.map((s, i) => `${i + 1}. ${s.nama} (${s.kelasSekolah || '-'})`).join('\n');
                const teks = `Halo Bapak/Ibu & Adik-adik,\nBerikut daftar siswa yang *belum mengerjakan* latihan "${quizTitle || 'Kuis'}" (${quizSubject || '-'}${targetRombel ? ` · ${targetRombel}` : ''}):\n\n${baris}\n\nSilakan dikerjakan susulan melalui aplikasi Bimbel Gemilang (menu E-Learning → tab Belum Dikerjakan). Terima kasih 🙏`;
                navigator.clipboard?.writeText(teks);
                showToast(`📋 Daftar ${belumList.length} siswa belum mengerjakan disalin untuk WA!`);
              };

              return (
              <div style={{ marginTop: 10 }}>
                {attemptsLoading ? (
                  <p style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center', padding: 16, margin: 0 }}>
                    <Loader2 size={14} className="spin" style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    Memuat daftar siswa...
                  </p>
                ) : (
                  <>
                    {/* RINGKASAN BELUM MENGERJAKAN (KHUSUS TARGET ROMBEL / SISWA) */}
                    {selectedStudentsForQuiz.length > 0 && (
                      <div style={{
                        marginBottom: 12, padding: 12, borderRadius: 10,
                        background: belumList.length > 0 ? '#fffbeb' : '#ecfdf5',
                        border: `1px solid ${belumList.length > 0 ? '#fde68a' : '#a7f3d0'}`,
                      }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: belumList.length > 0 ? '#92400e' : '#065f46' }}>
                            {belumList.length > 0
                              ? `⏳ Belum Mengerjakan: ${belumList.length} dari ${selectedStudentsForQuiz.length} siswa`
                              : `✅ Seluruh ${selectedStudentsForQuiz.length} siswa target sudah mengerjakan!`}
                          </div>
                          {belumList.length > 0 && (
                            <button
                              type="button"
                              onClick={salinDaftarBelumWa}
                              style={{
                                background: '#16a34a', color: '#fff', border: 'none', borderRadius: 6,
                                padding: '5px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                              }}
                            >
                              📋 Salin Pengingat WA
                            </button>
                          )}
                        </div>
                        {belumList.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                            {belumList.map((s) => (
                              <span
                                key={s.studentId || s.id}
                                style={{
                                  fontSize: 11, fontWeight: 600, color: '#92400e',
                                  background: '#ffffff', border: '1px solid #fcd34d',
                                  padding: '3px 9px', borderRadius: 999,
                                }}
                              >
                                {s.nama}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* DAFTAR SUDAH MENGERJAKAN */}
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
                      ✅ Sudah Mengerjakan ({attemptsList.length} siswa)
                    </div>
                    {attemptsList.length === 0 ? (
                      <p style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center', padding: 14, margin: 0, background: '#f8fafc', borderRadius: 8 }}>
                        Belum ada siswa yang mengumpulkan kuis ini.
                      </p>
                    ) : (
                      <>
                        <div style={{ position: 'relative', marginBottom: 8 }}>
                          <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                          <input
                            value={attemptSearch}
                            onChange={e => setAttemptSearch(e.target.value)}
                            placeholder="Cari nama atau NIM siswa..."
                            style={{ width: '100%', padding: '8px 10px 8px 28px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, outline: 'none', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div style={{ maxHeight: 280, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                          {filteredAttemptsList.length === 0 ? (
                            <p style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center', padding: 14, margin: 0 }}>Siswa tidak ditemukan.</p>
                          ) : (
                            filteredAttemptsList.map(s => (
                              <div
                                key={s.studentNim}
                                style={{
                                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8,
                                  padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontSize: 12,
                                }}
                              >
                                <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                                  <div style={{ fontWeight: 700, color: '#1e293b' }}>{s.studentName}</div>
                                  <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                                    NIM {s.studentNim} · {s.studentClass} · sudah {s.count}x mengerjakan
                                    {s.bestScore !== null && <> · nilai tertinggi <strong style={{ color: '#3730a3' }}>{s.bestScore}</strong></>}
                                  </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    onClick={() => handleRegradeSingleStudent(s)}
                                    disabled={regradingNim === s.studentNim || resettingNim === s.studentNim}
                                    title="Hitung ulang nilai siswa ini sesuai kunci jawaban terbaru TANPA menghapus jawabannya"
                                    style={{
                                      display: 'inline-flex', alignItems: 'center', gap: 5,
                                      background: regradingNim === s.studentNim ? '#f1f5f9' : '#eef2ff',
                                      color: regradingNim === s.studentNim ? '#94a3b8' : '#3730a3',
                                      border: '1px solid #c7d2fe', borderRadius: 6, padding: '6px 10px',
                                      fontSize: 11, fontWeight: 700, cursor: regradingNim === s.studentNim ? 'wait' : 'pointer',
                                    }}
                                  >
                                    {regradingNim === s.studentNim
                                      ? <><Loader2 size={12} className="spin" /> Menghitung...</>
                                      : <><Zap size={12} /> Hitung Ulang Nilai</>}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleResetAttempt(s)}
                                    disabled={resettingNim === s.studentNim || regradingNim === s.studentNim}
                                    title="Hapus jawaban siswa agar bisa mengerjakan ulang kuis dari awal (cadangan otomatis disimpan)"
                                    style={{
                                      display: 'inline-flex', alignItems: 'center', gap: 5,
                                      background: resettingNim === s.studentNim ? '#f1f5f9' : '#fff1f2',
                                      color: resettingNim === s.studentNim ? '#94a3b8' : '#dc2626',
                                      border: '1px solid #fecdd3', borderRadius: 6, padding: '6px 10px',
                                      fontSize: 11, fontWeight: 700, cursor: resettingNim === s.studentNim ? 'wait' : 'pointer',
                                    }}
                                  >
                                    {resettingNim === s.studentNim
                                      ? <><Loader2 size={12} className="spin" /> Menghapus...</>
                                      : <><Trash2 size={12} /> Hapus & Ulangi</>}
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </>
                    )}

                    {/* CADANGAN JAWABAN TERHAPUS (BISA DIPULIHKAN 1 KLIK) */}
                    {deletedBackups.length > 0 && (
                      <div style={{
                        marginTop: 12, padding: 12, borderRadius: 10,
                        background: '#f8fafc', border: '1px dashed #94a3b8',
                      }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
                          ♻️ Cadangan Jawaban Terhapus ({deletedBackups.length})
                        </div>
                        <div style={{ fontSize: 10.5, color: '#64748b', marginBottom: 8 }}>
                          Jika sebelumnya tidak sengaja menekan &ldquo;Hapus &amp; Ulangi&rdquo;, Anda dapat memulihkan jawaban dan nilai siswa di bawah ini.
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {deletedBackups.map((bak) => (
                            <div
                              key={bak.backupId}
                              style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8,
                                background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px',
                              }}
                            >
                              <div style={{ fontSize: 11 }}>
                                <strong style={{ color: '#0f172a' }}>{bak.studentName}</strong>
                                <span style={{ color: '#64748b' }}>
                                  {' '}· NIM {bak.studentNim}
                                  {bak.score !== null && bak.score !== undefined ? ` · Nilai tersimpan: ${bak.score}` : ''}
                                  {bak.deletedAtMs ? ` · Dihapus ${new Date(bak.deletedAtMs).toLocaleString('id-ID')}` : ''}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRestoreBackup(bak)}
                                disabled={restoringBackupId === bak.backupId}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 5,
                                  background: '#ecfdf5', color: '#047857', border: '1px solid #6ee7b7',
                                  borderRadius: 6, padding: '5px 10px', fontSize: 11, fontWeight: 700,
                                  cursor: restoringBackupId === bak.backupId ? 'wait' : 'pointer',
                                }}
                              >
                                {restoringBackupId === bak.backupId
                                  ? <><Loader2 size={12} className="spin" /> Memulihkan...</>
                                  : <><Undo2 size={12} /> Pulihkan Jawaban</>}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* ========================================================== */}
      {/* 4️⃣ SOAL KUIS */}
      {/* ========================================================== */}
      <div style={{ background: 'white', padding: isMobile ? 14 : 20, borderRadius: 14, border: '1px solid #e2e8f0', marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={18} /> 4. Soal Kuis ({questions.filter(q => q.q.trim() || q.qImage).length})
          </h4>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              type="button"
              onClick={() => printQuizHtmlDocument({ quizTitle, quizSubject, targetRombel, questions, includeAnswerKey: false })}
              title="Print langsung naskah soal bersih untuk dibagikan ke siswa (tanpa kunci)"
              style={{
                padding: '6px 11px',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700,
                color: '#1e293b',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Printer size={13} /> Print Soal (Siswa)
            </button>
            <button
              type="button"
              onClick={() => printQuizHtmlDocument({ quizTitle, quizSubject, targetRombel, questions, includeAnswerKey: true })}
              title="Print soal lengkap dengan kunci jawaban & pembahasan untuk pegangan tentor"
              style={{
                padding: '6px 11px',
                background: '#f0fdfa',
                border: '1px solid #99f6e4',
                borderRadius: 8,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700,
                color: '#0f766e',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Printer size={13} /> Print + Kunci
            </button>
            <button
              type="button"
              onClick={() => setShowBankSoalModal(true)}
              style={{
                padding: '6px 12px',
                background: '#eef2ff',
                border: '1px solid #c7d2fe',
                borderRadius: 8,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700,
                color: '#4338ca',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Sparkles size={13} /> Susun dari Kisi-Kisi & Bank Soal
            </button>
          </div>
        </div>

        {questions.map((item, idx) => renderQuestionEditor(item, idx))}

        {/* 🔥 TOMBOL TAMBAH SOAL DENGAN PILIHAN TIPE */}
        <div style={{ marginTop: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(6, 1fr)', gap: 4 }}>
            {QUESTION_TYPES.map(type => (
              <button
                key={type.id}
                onClick={() => addQuestion(type.id)}
                style={{
                  padding: '6px 4px',
                  borderRadius: 6,
                  border: `1px solid ${type.color}30`,
                  background: 'white',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  transition: '0.2s',
                  color: type.color,
                  fontSize: 8,
                  fontWeight: 600,
                  textAlign: 'center'
                }}
              >
                {type.icon}
                <span style={{ fontSize: 7 }}>{type.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================== */}
      {/* 5️⃣ TARGET PUBLISH */}
      {/* ========================================================== */}
      {/* 🔥 FIX KEBINGUNGAN UTAMA: kalau kuis ini bagian DARI MODUL (dibuka
          lewat "Tambah Kuis" di dalam materi), targetnya OTOMATIS IKUT MODUL —
          guru gak perlu (dan gak boleh) milih target lagi. Dulu pilihan
          "Tautkan ke Modul / Kuis Mandiri / Jenjang" tetap muncul walaupun
          kuis udah jelas nempel di modul, bikin sistem "bingung" (kuis udah
          jadi satu kesatuan dgn modul tapi masih ditanya mau dikirim kemana).
          Sekarang untuk kuis-dalam-modul, panel ini cuma nampilin info bahwa
          dia ikut aturan modul induknya. */}
      {isFromModul ? (
        <div style={{ background: '#f0fdf4', padding: isMobile ? 14 : 20, borderRadius: 14, border: '1px solid #bbf7d0', marginBottom: 16 }}>
          <h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700, color: '#166534', display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={18} /> Kuis Ini Bagian dari Modul
          </h4>
          <p style={{ margin: 0, fontSize: 12, color: '#15803d', lineHeight: 1.6 }}>
            Kuis ini otomatis mengikuti target modul induknya — jadi kalau modulnya dikirim ke kelas/siswa tertentu, kuis ini ikut ke sana juga. Kamu tidak perlu memilih target lagi di sini. Cukup klik <b>Simpan ke Modul</b> di atas.
          </p>
        </div>
      ) : (
      <div style={{ background: 'white', padding: isMobile ? 14 : 20, borderRadius: 14, border: '1px solid #e2e8f0', marginBottom: 16 }}>
        <h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Target size={18} /> 5. Tujuan Kuis <span style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', background: '#fef2f2', padding: '2px 8px', borderRadius: 999 }}>Wajib Dipilih</span>
        </h4>
        <p style={{ margin: '0 0 10px', fontSize: 11.5, color: '#64748b' }}>
          Pilih jadwal kelas/rombel tujuan (hari ini atau minggu depan) agar kuis hanya diterima oleh kelas tersebut dan tidak bocor ke semua jenjang.
        </p>
        
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <button type="button" onClick={() => setPublishTarget('jadwal')} style={{ 
            padding: '8px 14px', 
            borderRadius: 8, 
            border: publishTarget === 'jadwal' ? '2px solid #0d9488' : '1px solid #e2e8f0',
            background: publishTarget === 'jadwal' ? '#f0fdfa' : 'white',
            cursor: 'pointer',
            fontSize: 11.5,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            color: publishTarget === 'jadwal' ? '#0f766e' : '#475569'
          }}>
            <Calendar size={14} color={publishTarget === 'jadwal' ? '#0d9488' : '#94a3b8'} /> Jadwal Kelas / Rombel (Utama)
          </button>
          <button type="button" onClick={() => setPublishTarget('siswa')} style={{ 
            padding: '8px 14px', 
            borderRadius: 8, 
            border: publishTarget === 'siswa' ? '2px solid #8b5cf6' : '1px solid #e2e8f0',
            background: publishTarget === 'siswa' ? '#f5f3ff' : 'white',
            cursor: 'pointer',
            fontSize: 11.5,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            color: publishTarget === 'siswa' ? '#6d28d9' : '#475569'
          }}>
            <UserPlus size={14} color={publishTarget === 'siswa' ? '#8b5cf6' : '#94a3b8'} /> Siswa Tertentu (Privat / Remedial)
          </button>
        </div>

        {publishTarget === 'jadwal' && (() => {
          const sourceSchedules = mySchedules;
          const nowLocal = new Date();
          const pad2 = (n) => String(n).padStart(2, '0');
          const todayStr = `${nowLocal.getFullYear()}-${pad2(nowLocal.getMonth() + 1)}-${pad2(nowLocal.getDate())}`;

          const countHariIni = sourceSchedules.filter(s => String(s.dateStr || '') === todayStr).length;
          const countMendatang = sourceSchedules.filter(s => String(s.dateStr || '') > todayStr).length;

          const qSched = scheduleSearch.trim().toLowerCase();
          const displayedSchedules = sourceSchedules.filter((sch) => {
            const dStr = String(sch.dateStr || '');
            if (scheduleDateFilter === 'hari_ini' && dStr !== todayStr) return false;
            if (scheduleDateFilter === 'mendatang' && dStr <= todayStr) return false;
            if (!qSched) return true;
            const hay = `${sch.title || ''} ${sch.mapelName || ''} ${sch.level || ''} ${sch.planet || ''} ${dStr}`.toLowerCase();
            return hay.includes(qSched);
          });
          return (
          <div style={{ marginTop: 10, background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #ccfbf1', marginBottom: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {[
                  { id: 'hari_ini', label: `Hari Ini (${countHariIni})` },
                  { id: 'mendatang', label: `Mendatang / Minggu Depan (${countMendatang})` },
                  { id: 'semua', label: `Semua Jadwal Saya (${sourceSchedules.length})` },
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setScheduleDateFilter(f.id)}
                    style={{
                      padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                      border: scheduleDateFilter === f.id ? '1.5px solid #0d9488' : '1px solid #cbd5e1',
                      background: scheduleDateFilter === f.id ? '#ccfbf1' : '#ffffff',
                      color: scheduleDateFilter === f.id ? '#0f766e' : '#475569',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span style={{ fontSize: 10.5, color: '#64748b' }}>
                🔒 Hanya jadwal yang didaftarkan admin untuk Anda
              </span>
            </div>

            {sourceSchedules.length > 4 && (
              <div style={{ position: 'relative', marginBottom: 8 }}>
                <Search size={12} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  value={scheduleSearch}
                  onChange={(e) => setScheduleSearch(e.target.value)}
                  placeholder="Cari rombel atau mapel Anda (mis. 7A, 9B, IPAS)..."
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px 7px 28px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 11.5, background: '#fff' }}
                />
              </div>
            )}

            <div style={{ fontSize: 11, color: '#0f766e', background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 8, padding: '7px 10px', marginBottom: 8, fontWeight: 600 }}>
              💡 Bisa pilih <b>lebih dari 1 jadwal</b> — klik beberapa jadwal (di hari yang sama atau hari lain) untuk membagikan kuis yang sama ke semua rombel tersebut.
            </div>

            {selectedScheduleIds.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {selectedScheduleIds.map((sid) => {
                  const found = mySchedules.find((s) => s.id === sid);
                  const chipLabel = found
                    ? `${found.title || found.mapelName || 'Jadwal'} • ${found.dateStr || ''}`
                    : `Jadwal tersimpan (${sid.slice(0, 6)})`;
                  return (
                    <span
                      key={sid}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '4px 10px', borderRadius: 999,
                        background: '#ccfbf1', border: '1px solid #0d9488',
                        color: '#0f766e', fontSize: 10.5, fontWeight: 700
                      }}
                    >
                      ✓ {chipLabel}
                      <button
                        type="button"
                        onClick={() => {
                          const nextIds = selectedScheduleIds.filter((id) => id !== sid);
                          setSelectedScheduleIds(nextIds);
                          const nextSchs = mySchedules.filter((s) => nextIds.includes(s.id));
                          const mergedMap = new Map();
                          nextSchs.forEach((s) => {
                            (s.students || []).forEach((st) => {
                              const key = st.studentId || st.id;
                              if (key && !mergedMap.has(key)) {
                                mergedMap.set(key, {
                                  id: st.id || st.studentId,
                                  studentId: st.studentId || st.id,
                                  nama: st.nama || 'Siswa',
                                  kelasSekolah: st.kelasSekolah || s.level || '-'
                                });
                              }
                            });
                          });
                          setSelectedStudentsForQuiz(Array.from(mergedMap.values()));
                          const uniqueTitles = [...new Set(nextSchs.map((s) => s.title || s.mapelName || 'Sesi Kelas').filter(Boolean))];
                          setTargetRombel(uniqueTitles.join(', '));
                        }}
                        style={{ background: 'none', border: 'none', color: '#0f766e', cursor: 'pointer', padding: 0, fontWeight: 900, fontSize: 11 }}
                        title="Lepas jadwal ini"
                      >
                        ✕
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {displayedSchedules.length === 0 ? (
              <p style={{ margin: 0, fontSize: 11, color: '#64748b' }}>
                Belum ada jadwal mengajar pada filter ini. Jika Anda menggantikan tentor lain, pastikan Admin sudah memindahkan jadwal tersebut ke akun Anda di panel Jadwal Admin.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                {displayedSchedules.map((sch) => {
                  const isSel = selectedScheduleIds.includes(sch.id);
                  const jml = sch.students?.length || 0;
                  const toggleSchedule = () => {
                    const nextIds = isSel
                      ? selectedScheduleIds.filter((id) => id !== sch.id)
                      : [...selectedScheduleIds, sch.id];
                    setSelectedScheduleIds(nextIds);

                    const nextSchs = mySchedules.filter((s) => nextIds.includes(s.id));
                    const mergedMap = new Map();

                    // Jika MENAMBAH jadwal baru, pertahankan siswa dari jadwal lama
                    // yang mungkin sudah tersimpan (meski jadwal lama sudah lewat/arsip)
                    if (!isSel) {
                      selectedStudentsForQuiz.forEach((st) => {
                        const key = st.studentId || st.id;
                        if (key && !mergedMap.has(key)) mergedMap.set(key, st);
                      });
                    }

                    nextSchs.forEach((s) => {
                      (s.students || []).forEach((st) => {
                        const key = st.studentId || st.id;
                        if (key && !mergedMap.has(key)) {
                          mergedMap.set(key, {
                            id: st.id || st.studentId,
                            studentId: st.studentId || st.id,
                            nama: st.nama || 'Siswa',
                            kelasSekolah: st.kelasSekolah || s.level || '-'
                          });
                        }
                      });
                    });

                    setSelectedStudentsForQuiz(Array.from(mergedMap.values()));

                    const uniqueTitles = [...new Set(nextSchs.map((s) => s.title || s.mapelName || 'Sesi Kelas').filter(Boolean))];
                    setTargetRombel(uniqueTitles.length > 0 ? uniqueTitles.join(', ') : (sch.title || sch.mapelName || ''));
                    if (nextSchs.length > 0) {
                      setSelectedKelas(nextSchs[0].level || 'Semua');
                      setSelectedProgram(nextSchs[0].program || 'Reguler');
                      if (nextSchs.length === 1 && sch.dateStr && /^\d{4}-\d{2}-\d{2}$/.test(sch.dateStr)) {
                        const jamMulai = /^\d{2}:\d{2}/.test(String(sch.start || '')) ? String(sch.start).slice(0, 5) : '00:00';
                        const nextOpen = `${sch.dateStr}T${jamMulai}`;
                        setQuizOpenDate(nextOpen);
                        if (!quizCloseDate || new Date(nextOpen) >= new Date(quizCloseDate)) {
                          setQuizCloseDate(`${sch.dateStr}T23:59`);
                        }
                      }
                    }
                  };
                  return (
                    <div
                      key={sch.id}
                      onClick={toggleSchedule}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: isSel ? '#ccfbf1' : 'white',
                        border: isSel ? '1.5px solid #0d9488' : '1px solid #e2e8f0',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{
                          width: 18, height: 18, borderRadius: 4, flexShrink: 0,
                          border: `2px solid ${isSel ? '#0d9488' : '#cbd5e1'}`,
                          background: isSel ? '#0d9488' : 'white',
                          color: 'white', fontSize: 11, fontWeight: 900,
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          {isSel ? '✓' : ''}
                        </span>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#1e293b' }}>
                            {sch.title || sch.mapelName || 'Sesi Kelas'}
                            {sch.level ? <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 600, color: '#0f766e', background: '#f0fdfa', padding: '1px 6px', borderRadius: 6 }}>{sch.level}</span> : null}
                          </div>
                          <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
                            {sch.dateStr} • {sch.start}-{sch.end} • {sch.planet || 'Ruang'} • {jml} siswa
                          </div>
                        </div>
                      </div>
                      {isSel && (
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#0d9488', flexShrink: 0 }}>✓ Terpilih</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {selectedStudentsForQuiz.length > 0 && selectedScheduleIds.length > 0 && (
              <div style={{ marginTop: 8, fontSize: 11, color: '#0f766e', fontWeight: 600 }}>
                👥 Total {selectedStudentsForQuiz.length} siswa dari {selectedScheduleIds.length} jadwal terpilih otomatis menerima kuis ini (termasuk siswa yang absen bisa kerjakan susulan). Jadwal lain TIDAK menerima kuis ini.
              </div>
            )}
          </div>
          );
        })()}

        {refsStatus === 'error' && (
          <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#ef4444' }}>
            ⚠️ Gagal memuat sebagian data (daftar siswa/kelas/mapel).
            <button type="button" onClick={loadRefs} style={{ background: '#fee2e2', color: '#ef4444', border: 'none', padding: '3px 10px', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: 10 }}>🔄 Coba Lagi</button>
          </div>
        )}

        {publishTarget === 'jenjang' && (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <select value={selectedProgram} onChange={e => setSelectedProgram(e.target.value)} style={{ flex: 1, padding: 10, borderRadius: 8, border: '1px solid #f59e0b', fontSize: 12, outline: 'none', background: 'white' }}>
                <option value="Semua">Semua Program</option>
                <option value="Reguler">📚 Reguler</option>
                <option value="English">🗣️ English</option>
              </select>
              <select value={selectedKelas} onChange={e => setSelectedKelas(e.target.value)} style={{ flex: 1, padding: 10, borderRadius: 8, border: '1px solid #f59e0b', fontSize: 12, outline: 'none', background: 'white' }}>
                <option value="Semua">{refsStatus === 'loading' ? 'Memuat daftar kelas...' : 'Semua Kelas'}</option>
                {availableClasses.map(k => <option key={k} value={k}>{k}</option>)}
              </select>
            </div>
            {refsStatus === 'error' && (
              <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: '#ef4444' }}>
                ⚠️ Gagal memuat daftar kelas.
                <button type="button" onClick={loadRefs} style={{ background: '#fee2e2', color: '#ef4444', border: 'none', padding: '3px 10px', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: 10 }}>🔄 Coba Lagi</button>
              </div>
            )}
          </div>
        )}

        {/* 🔥 BARU: panel picker siswa buat mode "Siswa Tertentu" */}
        {publishTarget === 'siswa' && (
          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <div style={{ flex: 1, position: 'relative' }}>
                <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  value={studentSearchForQuiz}
                  onChange={e => setStudentSearchForQuiz(e.target.value)}
                  placeholder="Cari siswa..."
                  style={{ width: '100%', padding: '8px 10px 8px 28px', borderRadius: 8, border: '1px solid #8b5cf6', fontSize: 12, outline: 'none', boxSizing: 'border-box' }}
                  onFocus={() => setShowStudentPickerForQuiz(true)}
                />
              </div>
              <button onClick={selectAllFilteredForQuiz} style={{ padding: '4px 12px', background: '#f5f3ff', border: 'none', borderRadius: 6, cursor: 'pointer', fontSize: 10, fontWeight: 600, color: '#6d28d9' }}>Pilih Semua</button>
            </div>

            {showStudentPickerForQuiz && (
              <div style={{ marginTop: 6, maxHeight: 200, overflowY: 'auto', background: 'white', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                {refsStatus === 'loading' ? (
                  <p style={{ padding: 12, fontSize: 11, color: '#94a3b8', textAlign: 'center', margin: 0 }}>⏳ Memuat daftar siswa...</p>
                ) : refsStatus === 'error' ? (
                  <div style={{ padding: 14, textAlign: 'center' }}>
                    <p style={{ fontSize: 11, color: '#ef4444', margin: '0 0 8px' }}>⚠️ Gagal memuat daftar siswa.</p>
                    <button type="button" onClick={loadRefs} style={{ background: '#fee2e2', color: '#ef4444', border: 'none', padding: '5px 14px', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: 11 }}>🔄 Coba Lagi</button>
                  </div>
                ) : filteredStudentsForQuiz.length === 0 ? (
                  <p style={{ padding: 12, fontSize: 11, color: '#94a3b8', textAlign: 'center', margin: 0 }}>
                    {allStudentsForQuiz.length === 0
                      ? (kodeMapel ? `Belum ada siswa yang terdaftar ke mapel ini (${kodeMapel}). Daftarkan dulu lewat halaman Edit Siswa.` : 'Belum ada data siswa.')
                      : 'Siswa tidak ditemukan.'}
                  </p>
                ) : (
                  filteredStudentsForQuiz.map(student => {
                    const checked = selectedStudentsForQuiz.some(s => s.studentId === student.studentId);
                    return (
                      <div
                        key={student.id}
                        onClick={() => toggleStudentForQuiz(student)}
                        style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          padding: '8px 12px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer',
                          background: checked ? '#f5f3ff' : 'white', fontSize: 12,
                        }}
                      >
                        <div>
                          <span style={{ fontWeight: 600, color: '#1e293b' }}>{student.nama}</span>
                          <span style={{ fontSize: 10, color: '#64748b', marginLeft: 6 }}>#{student.studentId}</span>
                          <span style={{ fontSize: 9, background: '#f1f5f9', padding: '1px 6px', borderRadius: 4, marginLeft: 6 }}>
                            {student.kelasSekolah} · {student.program}
                          </span>
                        </div>
                        <input type="checkbox" checked={checked} onChange={() => {}} style={{ accentColor: '#8b5cf6', width: 16, height: 16 }} />
                      </div>
                    );
                  })
                )}
              </div>
            )}
            {selectedStudentsForQuiz.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                {selectedStudentsForQuiz.slice(0, 10).map(s => (
                  <span key={s.studentId} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#f5f3ff', padding: '2px 8px', borderRadius: 12, fontSize: 10, fontWeight: 600, color: '#6d28d9' }}>
                    {s.nama}
                    <button onClick={() => toggleStudentForQuiz(s)} style={{ background: 'none', border: 'none', color: '#6d28d9', cursor: 'pointer', padding: 0 }}><X size={10} /></button>
                  </span>
                ))}
                {selectedStudentsForQuiz.length > 10 && <span style={{ fontSize: 10, color: '#94a3b8' }}>+{selectedStudentsForQuiz.length - 10}</span>}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* ========================================================== */}
      {/* MODAL BANK SOAL & SUSUN KISI-KISI (MINIMALIS)              */}
      {/* ========================================================== */}
      {showBankSoalModal && (
        <BankSoalKisiKisiModal
          subject={quizSubject}
          targetJenjang={selectedKelas}
          allowedSubjects={subjects}
          allowedSchedules={mySchedules}
          existingBankSoalIds={questions.map(q => q.bankSoalId).filter(Boolean)}
          existingQuestions={questions}
          onSelectQuestions={handleBankSoalDipilih}
          onClose={() => setShowBankSoalModal(false)}
        />
      )}

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .spin {
          animation: spin 0.8s linear infinite;
        }
      `}</style>
    </div>
  );
};

export default ManageQuiz;