// src/pages/student/StudentQuizView.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../firebase';
import { cocokkanAksesModul } from '../../utils/aksesKontenSiswa';
import { pastikanIdSoalUnik, acakSoalDeterministik } from '../../utils/jaminIdSoalUnik';
import { doc, getDoc, collection, setDoc, serverTimestamp, query, where, getDocs } from "firebase/firestore";
import { 
  ArrowLeft, Clock, CheckCircle, XCircle, AlertCircle, 
  HelpCircle, Send, User, Hash, Award, Timer, 
  BarChart3, TrendingUp, Shield, AlertTriangle,
  ChevronLeft, ChevronRight, BookOpen, Zap, RefreshCw,
  Eye, EyeOff, Calendar, Lock, Unlock, Flag,
  FileQuestion, Table, CheckSquare, AlignLeft, Grid,
  List, X
} from 'lucide-react';
import 'katex/dist/katex.min.css';
import { InlineMath, BlockMath } from 'react-katex';

// ============================================================
// HELPERS
// ============================================================
const formatTime = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

// ============================================================
// 🔥 FIX BUG PENTING: penilaian "Isian Singkat" sebelumnya HARUS SAMA
// PERSIS (cuma diabaikan besar-kecil huruf & spasi di awal/akhir) --
// bedanya SATU tanda hubung/tanda baca aja ("satu-satunya" vs "satu
// satunya") bikin jawaban yang maknanya IDENTIK dianggap SALAH TOTAL.
// Ini gak adil buat siswa & bikin nilai gak akurat. Sekarang perbandingan
// dibuat lebih longgar: tanda baca (hubung, titik, koma, dll) dan spasi
// berlebih diabaikan dulu sebelum dibandingkan -- jadi "satu-satunya",
// "satu satunya", dan "SATU SATUNYA" semuanya dianggap SAMA. Ini TETAP
// membandingkan KATA-katanya secara utuh (bukan fuzzy matching yang bisa
// salah nerima jawaban beda makna) -- cuma mengabaikan format
// penulisan/tanda baca yang gak substansial.
const normalizeShortAnswer = (s) => 
  String(s || '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ') // buang semua tanda baca (hubung, titik, koma, dst), sisakan huruf/angka/spasi
    .replace(/\s+/g, ' ')
    .trim();

const isAnswerCompatibleWithType = (q, val) => {
  if (!q || val === undefined || val === null) return false;
  if (q.type === 'multiselect') return Array.isArray(val) && val.every((x) => typeof x === 'number' && !Number.isNaN(x));
  if (q.type === 'shortanswer') return typeof val === 'string';
  if (q.type === 'truefalse' || q.type === 'reading' || q.type === 'matching' || q.type === 'causeeffect') {
    return typeof val === 'object' && !Array.isArray(val);
  }
  return typeof val === 'number' && !Number.isNaN(val);
};

const isQuestionAnswered = (q, ans) => {
  if (!q || ans === undefined || ans === null) return false;
  if (q.type === 'multiselect') return Array.isArray(ans) && ans.length > 0;
  if (q.type === 'shortanswer') return typeof ans === 'string' && ans.trim().length > 0;
  if (q.type === 'truefalse' || q.type === 'reading' || q.type === 'matching') {
    return typeof ans === 'object' && Object.keys(ans).length > 0;
  }
  if (q.type === 'causeeffect') {
    return typeof ans === 'object' && (ans.cause !== undefined || ans.effect !== undefined);
  }
  return typeof ans === 'number' && !Number.isNaN(ans);
};

const getSubmittedMillis = (ts) => {
  if (!ts) return 0;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  if (typeof ts?.toDate === 'function') return ts.toDate().getTime();
  if (ts instanceof Date) return ts.getTime();
  const parsed = new Date(ts).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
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

// ============================================================
// 🔥 CEK AKSES MAPEL (paket 1 mapel / 2 mapel / paket lengkap)
// ============================================================
// Pola & alasan sama persis dengan StudentModuleView.jsx (halaman baca
// materi) -- FIX BUG PENTING: sebelumnya halaman kuis ini SAMA SEKALI gak
// ada pengecekan akses apa pun (kelas/kategori/mapel/siswa tertentu)!
// Siapa aja yang tau/nebak link kuisnya bisa langsung buka & kerjain,
// gak peduli target atau paket mapel yang dia bayar -- lubang penting
// buat strategi harga per-mapel yang baru. `enrolledSubjects` diisi lewat
// halaman administrasi siswa: `["Matematika"]` buat siswa 1 mapel, atau
// `["Semua"]` buat paket lengkap. Kalau belum diisi (siswa lama), akses
// TETAP PENUH -- gak ada yang tiba-tiba keblokir.
// 🔥 FIX BUG: sebelumnya kalau kode mapel gak cocok, sistem masih coba
// cocokin lewat NAMA mapel sebagai cadangan -- tapi NAMA itu sendiri
// sumber bug paling sering (guru ketik "IPA 8 SMP" vs "IPA Kelas 8", beda
// dikit aja gagal cocok). Sekarang HANYA kode mapel (mis. "MAPEL-004")
// yang dipakai buat mencocokkan -- kode dipilih dari dropdown baku, jauh
// lebih stabil daripada teks bebas. Cadangan nama SUDAH DIHAPUS SELURUHNYA.
// ⚠️ KONSEKUENSI: kalau field manual `enrolledSubjects` di data siswa
// (yang admin isi lewat halaman siswa) berisi NAMA mapel (bukan kode),
// itu SEKARANG TIDAK AKAN COCOK LAGI. Field itu perlu diisi kode mapel,
// bukan nama -- lihat catatan di StudentDashboard.jsx.
// 🔥 PERUBAHAN BESAR (atas permintaan eksplisit): satu-satunya sumber
// akses sekarang field `enrolledSubjects` yang diisi MANUAL admin lewat
// halaman Edit Siswa -- turunan otomatis dari jadwal DIHAPUS TOTAL (lihat
// penjelasan lengkap di StudentDashboard.jsx). Kosong = BLOKIR, bukan lagi
// izinkan -- keputusan sadar buat nutup celah "siswa kelepasan akses semua
// mapel padahal cuma bayar 1 mapel".
// v1.5.5: definisi lokal DIPENSIUNKAN — satu sumber di utils/aksesKontenSiswa
// (cocokkanAksesModul). Catatan: versi lokal halaman ini dulu lebih longgar
// (tanpa pencocokan nama); sumber bersama melestarikan kelongsgaran itu HANYA
// untuk modul tanpa kode, dan menambah fallback kanonik strict pasca-migrasi.
const hasSubjectAccess = cocokkanAksesModul;

// ============================================================
// 🔥 DIHAPUS: deriveEnrolledSubjectsFromSchedule()
// ============================================================
// Dulu menurunkan akses mapel dari jadwal_bimbel otomatis. Sekarang
// DIHAPUS TOTAL -- satu-satunya sumber akses adalah `enrolledSubjects`
// manual, lihat penjelasan di hasSubjectAccess() di atas dan di
// StudentDashboard.jsx.

// ============================================================
// 🔥 RENDER MATH - SUPPORT KATEX
// ============================================================
// 🔥 FIX BUG FATAL & NYATA: Firestore MENOLAK TOTAL nilai `undefined` di
// mana pun di dalam dokumen (termasuk nested di dalam array/object) --
// addDoc() langsung gagal dengan error "Unsupported field value: undefined"
// dan SELURUH dokumen gagal tersimpan, bukan cuma field yang bermasalah.
// Sumbernya: tiap TIPE soal (pilihan ganda, benar/salah, sebab-akibat,
// menjodohkan, dst) cuma punya field yang RELEVAN buat tipe itu -- field
// yang gak relevan (mis. `options` buat soal "benar/salah", atau `cause`/
// `effect` buat soal "pilihan ganda") otomatis `undefined` di objek soal
// aslinya. Waktu detail jawaban siswa disusun, field-field yang undefined
// itu ikut kebawa APA ADANYA ke payload yang dikirim ke Firestore --
// begitu SATU SAJA soal di kuis itu punya tipe yang bikin field manapun
// undefined, PENGIRIMAN SELURUH JAWABAN GAGAL TOTAL (baik submit manual
// maupun submit otomatis pas waktu habis -- dua-duanya lewat jalur yang
// sama). Ini kemungkinan besar penyebab laporan "gak bisa kirim jawaban
// kuis" & "waktu habis gak bisa submit".
//
// Fungsi ini membersihkan SELURUH struktur data (rekursif, tembus ke
// dalam array & object bersarang) SEBELUM dikirim ke Firestore -- setiap
// `undefined` diganti `null` (Firestore MENERIMA `null`, cuma menolak
// `undefined`). Dipasang sebagai lapis pengaman terakhir sebelum tiap
// panggilan addDoc/setDoc/updateDoc yang bawa data dinamis dari soal,
// jadi gak perlu nambal satu-satu tiap field secara manual (rawan
// kelewatan kalau nanti ada field baru).
const stripUndefinedDeep = (value) => {
  if (value === undefined) return null;
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stripUndefinedDeep);
  // Hindari nyentuh objek non-plain (mis. Firestore Timestamp/serverTimestamp
  // sentinel) -- itu objek khusus yang JANGAN diubah, cuma object literal
  // biasa yang perlu dibersihkan.
  if (value.constructor !== Object) return value;
  const cleaned = {};
  for (const key of Object.keys(value)) {
    cleaned[key] = stripUndefinedDeep(value[key]);
  }
  return cleaned;
};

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
    // 🔥 FIX: sama seperti di ManageQuiz.jsx -- kalau AI kelolos nyelipin
    // markdown (**tebal**, baris baru), siswa yang ngerjain soal TETAP
    // liat tampilan rapi, bukan simbol mentah yang bikin bingung pas ujian.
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

// ============================================================
// MAIN COMPONENT
// ============================================================
const StudentQuizView = ({ modulId, studentData, onBack }) => {
  const navigate = useNavigate();
  
  // ===== STATES =====
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [quizData, setQuizData] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  // 🔥 FIX BUG KRITIS: sebelumnya React.useMemo untuk mengacak urutan kolom
  // "Menjodohkan" dipanggil DI DALAM percabangan if (question.type === 'matching')
  // pada fungsi renderQuestionOptions — artinya hook itu KADANG kepanggil,
  // KADANG enggak, tergantung tipe soal yang lagi ditampilkan. Ini melanggar
  // Rules of Hooks React (jumlah hook yang dipanggil harus selalu SAMA setiap
  // render), dan menyebabkan crash total (layar putih kosong) begitu siswa
  // pindah dari soal Menjodohkan ke tipe soal lain atau sebaliknya.
  // Sekarang hook ini dipindah ke level atas komponen, dipanggil TANPA SYARAT
  // di setiap render — aman sesuai aturan React.
  const currentQuestionForShuffle = questions[currentIndex];
  const shuffledMatchingPairs = React.useMemo(() => {
    if (!currentQuestionForShuffle || currentQuestionForShuffle.type !== 'matching') return [];
    const pairs = currentQuestionForShuffle.matchingPairs || [];
    const arr = pairs.map((p, i) => ({ text: p.right, originalIndex: i }));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestionForShuffle?.id]);
  const [answers, setAnswers] = useState({});
  const [flaggedQuestions, setFlaggedQuestions] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [_results, setResults] = useState(null);
  const [studentInfo, setStudentInfo] = useState({ nim: '', name: '', kelas: '', program: '', enrolledSubjects: null });
  const [_isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  // 🔥 BARU: dipakai buat dropdown "Menjodohkan" versi custom (bukan
  // `<select>` bawaan) -- lihat penjelasan lengkap kenapa ini WAJIB diganti
  // di dekat renderQuestionBody(), tipe 'matching'.
  const [openMatchingDropdown, setOpenMatchingDropdown] = useState(null); // `${questionId}-${lIdx}` atau null
  const [showConfirm, setShowConfirm] = useState(false);
  const [quizStarted, setQuizStarted] = useState(false);
  const [attemptCount, setAttemptCount] = useState(0);
  // 🔥 BARU: panel daftar soal (dibuka lewat tombol "☰ Daftar Soal" di
  // header) -- menggantikan deretan titik nomor soal yang dulu nempel di
  // atas kartu soal (yang bisa overflow/gak semua kelihatan kalau soalnya
  // banyak). Sekarang daftar lengkap soal ada di panel terpisah yang bisa
  // discroll, dan tampilan kartu soal jadi bersih -- cuma soal + penanda
  // ragu-ragu.
  const [showQuestionList, setShowQuestionList] = useState(false);
  
  // 🔥 STATE UNTUK PREVIEW JAWABAN
  const [showAllAnswers, setShowAllAnswers] = useState(false);
  const [hasExistingAnswer, setHasExistingAnswer] = useState(false);
  const [existingResult, setExistingResult] = useState(null);

  // 🔥 BARU: Deteksi kecurangan dasar (Mode Ujian) — mendeteksi siswa
  // pindah tab/aplikasi di PERANGKAT YANG SAMA. Tidak bisa (dan tidak ada
  // sistem web manapun yang bisa) mendeteksi HP kedua yang terpisah.
  const [cheatViolations, setCheatViolations] = useState([]);
  const [showCheatWarning, setShowCheatWarning] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submittingRef = React.useRef(false);
  const sessionSubmitIdRef = React.useRef(null);
  const quizStartTimeRef = React.useRef(null);
  const examScrollRef = React.useRef(null);

  const enterExamFullscreen = () => {
    try {
      const el = document.documentElement;
      if (document.fullscreenElement || document.webkitFullscreenElement) return;
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      else if (el.msRequestFullscreen) el.msRequestFullscreen();
    } catch (_e) { /* abaikan jika browser tidak mendukung */ }
  };

  useEffect(() => {
    // Reset seluruh state pengerjaan ketika berpindah modul kuis agar jawaban
    // dari kuis sebelumnya tidak pernah bocor ke kuis berikutnya.
    sessionSubmitIdRef.current = null;
    submittingRef.current = false;
    setSubmitError('');
    setAnswers({});
    setFlaggedQuestions({});
    setCurrentIndex(0);
    setQuizStarted(false);
    setIsSubmitted(false);
    setHasExistingAnswer(false);
    setExistingResult(null);
    setShowConfirm(false);
    setShowQuestionList(false);
    setOpenMatchingDropdown(null);
  }, [modulId]);

  // 🔥 Sembunyikan BottomNavSiswa (Beranda/TryOut/Modul/Jadwal/Absensi) di HP
  // selama kuis sedang aktif dikerjakan — termasuk saat kuis dibuka inline dari
  // halaman /siswa/modul — supaya tombol "Soal Selanjutnya" & "Kirim Jawaban"
  // TIDAK PERNAH ketutup bar menu bawah HP.
  useEffect(() => {
    const shouldHide = Boolean(quizStarted && !hasExistingAnswer);
    window.__gemilangHideBottomNav = shouldHide;
    window.dispatchEvent(new CustomEvent('gemilang-toggle-bottom-nav', { detail: shouldHide }));
    return () => {
      window.__gemilangHideBottomNav = false;
      window.dispatchEvent(new CustomEvent('gemilang-toggle-bottom-nav', { detail: false }));
    };
  }, [quizStarted, hasExistingAnswer]);

  const quizDraftKey = modulId && studentInfo.nim ? `quiz_draft_${modulId}_${studentInfo.nim}` : null;
  const pendingSubmitKey = modulId && studentInfo.nim ? `quiz_pending_submit_${modulId}_${studentInfo.nim}` : null;

  // 🔥 Draft otomatis jawaban siswa, tersimpan di HP-nya sendiri
  // (localStorage), bukan cuma di memori React. Kalau submit gagal karena
  // APAPUN (bug Chrome Translate, koneksi putus, dll) DAN siswa terlanjur
  // nutup/refresh halaman, jawaban yang udah diisi otomatis "nempel" di HP
  // itu sendiri, dan otomatis dipulihkan kalau siswa buka lagi kuis yang
  // sama sebelum sempat submit final.
  useEffect(() => {
    if (!quizDraftKey || !quizStarted || isSubmitted || hasExistingAnswer) return;
    if (Object.keys(answers).length === 0) return; // jangan timpa draft lama dengan kosongan
    try {
      localStorage.setItem(quizDraftKey, JSON.stringify(answers));
    } catch (_e) { /* localStorage penuh/gak tersedia -- diamkan, gak fatal */ }
  }, [answers, quizDraftKey, quizStarted, isSubmitted, hasExistingAnswer]);

  // ===== RESPONSIVE =====
  useEffect(() => {
    const h = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);

  // ===== AMBIL DATA SISWA =====
  useEffect(() => {
    const nim = studentData?.studentId || studentData?.nim || studentData?.studentNim || 
                localStorage.getItem('studentNim') || localStorage.getItem('studentId') || '';
    const name = studentData?.nama || localStorage.getItem('studentName') || 'Siswa';
    const kelas = studentData?.kelasSekolah || localStorage.getItem('studentKelas') || '';
    const program = studentData?.kategori || localStorage.getItem('studentProgram') || 'Reguler';
    // 🔥 BARU: dipakai buat pengecekan akses paket mapel (1 mapel/2 mapel/
    // paket lengkap) -- lihat penjelasan lengkap di hasSubjectAccess() &
    // pengecekan akses di fetchQuiz() di bawah.
    let enrolledSubjects = studentData?.enrolledSubjects || null;
    if (!enrolledSubjects) {
      try {
        const raw = localStorage.getItem('studentEnrolledSubjects');
        enrolledSubjects = raw ? JSON.parse(raw) : null;
      } catch (_e) { enrolledSubjects = null; }
    }
    setStudentInfo({ nim, name, kelas, program, enrolledSubjects });
  }, [studentData]);

  // ===== FETCH QUIZ =====
  useEffect(() => {
    if (!modulId) {
      setError('Modul tidak ditemukan');
      setLoading(false);
      return;
    }

    // 🔥 FIX BUG RACE CONDITION NYATA: efek ini jalan ULANG tiap kali
    // `studentInfo.nim` berubah -- begitu komponen baru dibuka, dia jalan
    // PERTAMA KALI dengan data siswa yang belum lengkap (enrolledSubjects
    // masih null), lalu jalan LAGI begitu data lengkap kemuat. Kedua
    // eksekusi itu SAMA-SAMA async (banyak `await` ke Firestore) dan
    // JALAN BARENGAN -- gak ada jaminan urutan SELESAINYA sama dengan
    // urutan MULAINYA. Terbukti nyata dari console: percobaan KEDUA
    // (benar, `hasQuizAccess: true`) kadang beres LEBIH DULU, tapi begitu
    // percobaan PERTAMA (basi, `hasQuizAccess: false`) akhirnya "mendarat"
    // belakangan, dia MENIMPA hasil yang sudah benar itu dengan
    // `setError('Anda tidak memiliki akses...')` -- padahal itu hasil dari
    // data yang udah gak relevan lagi. Sekarang dipasang penanda
    // `cancelled`: begitu efek ini jalan ULANG (atau komponen dilepas),
    // hasil dari eksekusi SEBELUMNYA yang masih "nyantol" di-ABAIKAN,
    // gak lagi boleh nimpa state.
    let cancelled = false;

    const fetchQuiz = async () => {
      // 🔥 FIX BUG PENTING (lanjutan dari fix jadwal sebelumnya): efek ini
      // jalan ULANG setiap kali `studentInfo.nim` berubah (lihat dependency
      // array di bawah). Begitu komponen ini baru dibuka, `studentInfo.nim`
      // MASIH KOSONG sesaat (data NIM siswa belum sempat kemuat dari
      // localStorage/props) -- jadi PERCOBAAN PERTAMA fungsi ini jalan
      // dengan nim='' (gak nemu submission lama sama sekali), lanjut ke
      // pengecekan jadwal tutup, dan BISA nge-set `error` kalau kuisnya
      // udah lewat jadwal. Sesaat kemudian, `studentInfo.nim` KEMUAT
      // (dari efek lain), efek ini jalan LAGI dengan nim yang benar, kali
      // ini BENAR nemu submission lama & benar melewati pengecekan jadwal
      // (sesuai fix sebelumnya) -- TAPI `error` dari PERCOBAAN PERTAMA yang
      // keliru itu TIDAK PERNAH DIBERSIHKAN, dan karena tampilan mengecek
      // `error` LEBIH DULU sebelum status "sudah pernah mengerjakan",
      // siswa tetap kejebak layar error basi itu walau percobaan kedua
      // yang benar sudah selesai jalan. Sekarang `error` (dan `loading`)
      // di-reset bersih di AWAL setiap kali fungsi ini dipanggil, supaya
      // tiap percobaan mulai dari kondisi bersih -- gak ada sisa dari
      // percobaan sebelumnya yang "nyangkut".
      setError(null);
      setLoading(true);
      try {
        const snap = await getDoc(doc(db, "bimbel_modul", modulId));
        if (cancelled) return; // 🔥 eksekusi ini sudah basi (efek sudah jalan ulang) -- abaikan, jangan sentuh state lagi
        if (!snap.exists()) {
          setError('Modul tidak ditemukan');
          setLoading(false);
          return;
        }

        const data = snap.data();
        const quizDataRaw = data.quizData || [];
        
        if (quizDataRaw.length === 0) {
          setError('Belum ada kuis di modul ini');
          setLoading(false);
          return;
        }

        // 🔥 BARU: PENGECEKAN AKSES -- sebelumnya TIDAK ADA sama sekali di
        // halaman ini (lihat catatan panjang di hasSubjectAccess() di
        // atas). Kalau kuis ini adalah BLOK yang nempel di sebuah modul
        // materi (`parentModulId` ada), aksesnya HARUS ngikut target modul
        // INDUKnya (bukan field target di kuisnya sendiri, yang bisa basi
        // -- pola yang sama kayak arsitektur modul materi). Kalau kuis
        // mandiri (gak nempel modul), pakai target dia sendiri.
        let targetingSource = data;
        if (data.parentModulId) {
          try {
            const parentSnap = await getDoc(doc(db, "bimbel_modul", data.parentModulId));
            if (parentSnap.exists()) targetingSource = parentSnap.data();
          } catch (_e) { /* gagal ambil induk -> pakai data kuis sendiri sbg fallback di bawah */ }
        }
        if (cancelled) return; // 🔥 eksekusi ini sudah basi -- abaikan sebelum masuk ke keputusan akses final

        const nimForAccess = studentInfo.nim;
        let hasQuizAccess = false;

        if (targetingSource.sendToSpecificStudents) {
          const studentIds = targetingSource.studentIds || [];
          const selectedStudentIds = (targetingSource.selectedStudents || []).map(s => s.studentId || s.id);
          const allTargetIds = [...studentIds, ...selectedStudentIds];
          // Guru MEMILIH LANGSUNG siswa ini -- prioritaskan keputusan guru,
          // gak ditimpa batasan paket mapel otomatis.
          hasQuizAccess = allTargetIds.includes(nimForAccess) || allTargetIds.includes(studentData?.id);
        } else {
          // 🔥 FIX BUG NYATA (laporan langsung: mapel yang sengaja mencakup
          // banyak jenjang di bawah SATU kode mapel yang sama, kayak
          // "Asisten TKA" buat SD-SMP-SMA sekaligus -- diganti target
          // jenjangnya ke "9 SMP" tapi kuisnya TETAP muncul di siswa SD):
          // sesi sebelumnya pengecekan kelas DIHAPUS TOTAL dengan asumsi
          // kode mapel udah cukup spesifik per jenjang -- asumsi itu benar
          // buat mapel BIASA (kode terpisah tiap jenjang), tapi SALAH buat
          // mapel yang sengaja dipakai LINTAS jenjang di bawah satu kode
          // yang sama kayak ini. Target jenjang yang guru pilih jadi
          // satu-satunya pembeda buat kasus itu, dan kemarin gak dicek
          // sama sekali. Sekarang kelas dicek LAGI sebagai syarat TAMBAHAN
          // (AND) -- kuis harus lolos DUA-DUANYA (kode mapel cocok DAN
          // kelas cocok kalau target jenjangnya bukan "Semua"). Buat mapel
          // biasa yang target jenjangnya dibiarkan "Semua", gak ada dampak.
          const targetKelas = targetingSource.targetKelas || 'Semua';
          const matchKelas = targetKelas === 'Semua' || targetKelas === studentInfo.kelas;
          const effectiveEnrolledSubjects = studentInfo.enrolledSubjects;
          const matchSubject = hasSubjectAccess(effectiveEnrolledSubjects, data.subject || '', data.kodeMapel || '');
          hasQuizAccess = matchKelas && matchSubject;

          // 🔥 log detail alasan akses ditolak/diterima -- kalau siswa
          // lapor "tidak memiliki akses" tapi keliatannya seharusnya bisa,
          // buka Console browser (F12) pas kejadian, cari baris ini buat
          // lihat PERSIS mapel/jenjang mana yang gak cocok -- daripada
          // nebak-nebak dari pesan error yang cuma generik.
          console.log('[Cek Akses Kuis]', {
            hasQuizAccess,
            quizSubject: data.subject,
            quizKodeMapel: data.kodeMapel,
            quizTargetKelas: targetKelas,
            studentKelas: studentInfo.kelas,
            studentEnrolledSubjects: effectiveEnrolledSubjects,
            matchKelas, matchSubject,
            parentModulId: data.parentModulId || null,
          });

          if (matchSubject && !matchKelas) {
            setError(`Kuis ini untuk jenjang ${targetKelas}, sedangkan kelasmu ${studentInfo.kelas || '-'}. Hubungi admin Bimbel Gemilang kalau ini keliru.`);
            setLoading(false);
            return;
          }
          if (!matchSubject) {
            setError(`Kuis ini untuk mapel ${data.subject || '-'}, sedangkan paketmu belum termasuk mapel ini. Hubungi admin Bimbel Gemilang untuk info upgrade paket.`);
            setLoading(false);
            return;
          }
        }

        if (!hasQuizAccess) {
          setError('Anda tidak memiliki akses ke kuis ini.');
          setLoading(false);
          return;
        }

        const nim = studentInfo.nim;
        // 🔥 Dideklarasikan di scope luar (bukan di dalam blok `if (nim)`)
        // supaya bisa dibaca lagi nanti oleh pengecekan jadwal buka/tutup
        // kuis di bawah -- lihat penjelasan lengkap di sana.
        let existingAnswerFound = false;
        let existingAttemptNum = 0;
        
        if (nim) {
          const qJawaban = query(
            collection(db, "jawaban_kuis"),
            where("modulId", "==", modulId),
            where("studentNim", "==", nim)
          );
          const snapJawaban = await getDocs(qJawaban);
          const existing = snapJawaban.docs.length;
          existingAttemptNum = existing;
          existingAnswerFound = existing > 0;
          setAttemptCount(existing);
          
          // 🔥 Kalau belum pernah ada submission FINAL yang tersimpan
          // (existing === 0), cek dulu apakah ada PENDING SUBMIT yang sempat
          // tertunda karena internet putus. Jika ada, langsung kirim otomatis!
          if (existing === 0 && pendingSubmitKey) {
            try {
              const rawPending = localStorage.getItem(pendingSubmitKey);
              if (rawPending) {
                const pendingObj = JSON.parse(rawPending);
                if (pendingObj?.docId && pendingObj?.payload) {
                  await setDoc(doc(db, "jawaban_kuis", pendingObj.docId), {
                    ...stripUndefinedDeep(pendingObj.payload),
                    clientSubmitId: pendingObj.docId,
                    submittedAt: serverTimestamp(),
                  }, { merge: true });
                  if (cancelled) return;
                  localStorage.removeItem(pendingSubmitKey);
                  if (quizDraftKey) localStorage.removeItem(quizDraftKey);
                  existingAnswerFound = true;
                  setAttemptCount(1);
                  setExistingResult({
                    score: pendingObj.payload.score || 0,
                    correctAnswers: pendingObj.payload.correctAnswers || 0,
                    totalQuestions: pendingObj.payload.totalQuestions || 0,
                    answers: pendingObj.payload.answers || {},
                    details: pendingObj.payload.details || [],
                    isAutoSubmit: pendingObj.payload.isAutoSubmit || false,
                    timeUsed: pendingObj.payload.timeUsed || 0,
                    submittedAt: new Date(),
                  });
                  setHasExistingAnswer(true);
                }
              }
            } catch (_e) { /* koneksi masih putus — lanjutkan pemulihan draft di bawah */ }
          }

          // Pemulihan draft dipindahkan tepat setelah daftar soal (`questionsData`)
          // selesai dideduplikasi ID-nya di bawah agar setiap kunci draft divalidasi
          // terhadap ID soal yang unik & tipe soalnya (cegah jawaban salah masuk soal lain).
          
          if (existing > 0) {
            // Urutkan berdasarkan submittedAt terbaru (Firestore getDocs tanpa orderBy tidak menjamin urutan)
            const sortedDocs = [...snapJawaban.docs].sort(
              (a, b) => getSubmittedMillis(b.data()?.submittedAt) - getSubmittedMillis(a.data()?.submittedAt)
            );
            const lastDoc = sortedDocs[0];
            const lastData = lastDoc.data();
            setExistingResult({
              score: lastData.score || 0,
              correctAnswers: lastData.correctAnswers || 0,
              totalQuestions: lastData.totalQuestions || 0,
              answers: lastData.answers || {},
              details: lastData.details || [],
              isAutoSubmit: lastData.isAutoSubmit || false,
              timeUsed: lastData.timeUsed || 0,
              submittedAt: lastData.submittedAt,
            });
            setHasExistingAnswer(true);
          }
          
          // 🔥 FIX BUG PENTING: sebelumnya di sini ada pengecekan "batas maksimal
          // percobaan" yang langsung nge-set `error` dan MENGHENTIKAN proses —
          // padahal beberapa baris di atas sudah nyiapin `existingResult` buat
          // nampilin layar review (skor + jawaban + pembahasan). Karena `error`
          // dicek LEBIH DULU daripada `hasExistingAnswer` di render, siswa yang
          // sudah pernah ngerjain SELALU kena layar blokir "Batas maksimal X
          // kali" dan gak pernah bisa lihat pembahasannya lagi — padahal itu
          // justru yang dimaksud guru: siswa gak bisa ngerjain ULANG, tapi
          // TETAP bisa buka lagi buat baca pembahasan kapan aja selama kuisnya
          // belum dihapus. Baris pengecekan itu sengaja dihapus di sini;
          // layar review (existingResult) sudah cukup jadi satu-satunya jalur.
        }

        const now = new Date();
        
        // 🔥 FIX BUG PENTING (pola sama persis dengan fix "batas maksimal
        // percobaan" sebelumnya, tapi di tempat berbeda yang kelewat waktu
        // itu): sebelumnya pengecekan jadwal buka/tutup kuis ini jalan TANPA
        // PEDULI apakah siswa SUDAH PERNAH mengerjakan kuis ini atau belum.
        // Begitu tanggal tutup (`quizCloseDate`) sudah lewat, `error` selalu
        // di-set "Kuis sudah ditutup" -- dan karena render mengecek `error`
        // LEBIH DULU sebelum `hasExistingAnswer`, siswa yang SUDAH SELESAI
        // mengerjakan (dan cuma mau BUKA LAGI buat baca ulang pembahasan)
        // ikut ke-blokir total, gak bisa belajar dari kesalahannya sendiri --
        // padahal itu justru manfaat utama fitur "Tampilkan pembahasan".
        // Jadwal buka/tutup itu SEHARUSNYA cuma membatasi kapan siswa boleh
        // MULAI MENGERJAKAN kuis yang belum pernah dikerjakan -- BUKAN
        // membatasi akses untuk membaca ulang hasil/pembahasan yang sudah
        // ada. Sekarang pengecekan ini dilewati sepenuhnya kalau siswa
        // sudah punya submission tersimpan (`existingAnswerFound`).
        if (data.useSchedule && !existingAnswerFound) {
          if (data.quizOpenDate) {
            const open = new Date(data.quizOpenDate);
            if (now < open) {
              setError(`⏳ Kuis belum dibuka. Akan dibuka pada ${open.toLocaleString('id-ID')}`);
              setLoading(false);
              return;
            }
          }
          if (data.quizCloseDate) {
            const close = new Date(data.quizCloseDate);
            if (now > close) {
              setError(`⛔ Kuis sudah ditutup.`);
              setLoading(false);
              return;
            }
          }
        }

        // 🔥 Siapkan soal dengan semua tipe + JAMIN 100% ID SOAL UNIK SEBELUM DIACAK!
        // Memperbaiki bug kritis: jika kuis lama di Firestore memiliki 2+ soal dengan
        // `q.id` kembar (mis. akibat formula ID lama yang bertabrakan), dulu kedua soal
        // saling menimpa di `answers[q.id]` sehingga jawaban siswa berpindah-pindah dan
        // berubah saat diselesaikan. `pastikanIdSoalUnik` memberi ID deterministik unik
        // pada urutan kanonik sebelum shuffle sehingga kuis lama pun langsung aman total.
        const rawNormalized = quizDataRaw.map((q, idx) => ({
          id: q.id !== undefined && q.id !== null && String(q.id).trim() !== '' ? q.id : `sq_idx_${idx}`,
          originalIndex: idx,
          type: q.type || 'multiple',
          question: q.question || q.q || `Soal ${idx + 1}`,
          questionImage: q.questionImage || q.qImage || '',
          options: q.options || ['', '', '', ''],
          optionImages: q.optionImages || ['', '', '', ''],
          optionsAreImages: Boolean(q.optionsAreImages) || (Array.isArray(q.optionImages) && q.optionImages.some(Boolean)),
          // Pakai ?? (bukan ||) agar kunci jawaban indeks 0 (Opsi A) tidak pernah jatuh ke field basi lain
          correctAnswer: q.correctAnswer ?? q.correct ?? 0,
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
        }));

        let questionsData = pastikanIdSoalUnik(rawNormalized, {
          mode: 'deterministik',
          simpanOriginalIndex: true,
          prefix: 'sq',
        });

        // Pengacakan deterministik per (modulId + studentNim + attempt):
        // beda antar siswa, tetapi 100% stabil jika siswa yang sama reload di tengah kuis.
        if (data.randomOrder && !existingAnswerFound) {
          questionsData = acakSoalDeterministik(
            questionsData,
            `${modulId}_${nim || 'anon'}_att${existingAttemptNum}`
          );
        }

        // Pulihkan draft lokal secara aman: hanya terima entri yang ID soalnya valid
        // dan tipe jawabannya cocok dengan tipe soal tersebut.
        if (!existingAnswerFound && quizDraftKey) {
          try {
            const savedDraft = localStorage.getItem(quizDraftKey);
            if (savedDraft) {
              const parsedDraft = JSON.parse(savedDraft);
              if (parsedDraft && typeof parsedDraft === 'object') {
                const qByKey = new Map(questionsData.map((q) => [String(q.id), q]));
                const validRestored = {};
                for (const [k, v] of Object.entries(parsedDraft)) {
                  const targetQ = qByKey.get(String(k));
                  if (targetQ && isAnswerCompatibleWithType(targetQ, v)) {
                    validRestored[targetQ.id] = v;
                  }
                }
                if (Object.keys(validRestored).length > 0) {
                  setAnswers(validRestored);
                }
              }
            }
          } catch (_e) { /* draft rusak/gak valid -- abaikan, jangan sampai error */ }
        }

        const timeLimit = data.timeLimit || 0;
        setTimeLeft(timeLimit * 60);

        setQuizData({
          title: data.title || 'Kuis',
          subject: data.subject || 'Umum',
          totalQuestions: questionsData.length,
          timeLimit: timeLimit,
          maxAttempts: data.maxAttempts || 1,
          showExplanation: data.showExplanation !== false,
          difficulty: data.difficulty || 'Sedang',
          useSchedule: data.useSchedule || false,
          quizOpenDate: data.quizOpenDate || null,
          quizCloseDate: data.quizCloseDate || null,
          antiCheatEnabled: data.antiCheatEnabled || false,
          // 🔥 Disimpan supaya bisa didenormalisasi ke jawaban_kuis pas submit —
          // dipakai CekTugasSiswa.jsx untuk mencocokkan submission ke guru yang
          // benar berdasarkan ID, bukan cocok-cocokan nama mapel yang rapuh.
          guruId: data.guruId || '',
          kodeMapel: data.kodeMapel || '',
          showScoreToStudent: data.showScoreToStudent !== false,
        });

        setQuestions(questionsData);
        setLoading(false);

      } catch (err) {
        console.error('Error fetching quiz:', err);
        setError('Gagal memuat kuis: ' + err.message);
        setLoading(false);
      }
    };

    fetchQuiz();
    // 🔥 Cleanup: begitu efek ini jalan ULANG (dependency berubah) atau
    // komponen dilepas, tandai eksekusi yang lagi berjalan sebagai basi --
    // ini yang mencegah hasil dari percobaan LAMA "mendarat belakangan" dan
    // menimpa hasil dari percobaan BARU yang lebih benar.
    return () => { cancelled = true; };
    // Deps sengaja kunci [modulId, nim]: hasExistingAnswer TIDAK boleh masuk deps
    // agar saat siswa selesai submit tidak memicu fetch ulang & layar loading berkedip.
  }, [modulId, studentInfo.nim]); // eslint-disable-line react-hooks/exhaustive-deps

  // ===== TIMER =====
  useEffect(() => {
    if (!quizStarted || isSubmitted || timeLeft <= 0 || hasExistingAnswer) return;

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleAutoSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
    // timeLeft & handleAutoSubmit SENGAJA tidak masuk deps: interval harus
    // dibuat sekali per mulai/stop (timeLeft lewat updater fungsi prev), dan
    // handleAutoSubmit sudah diamankan dari stale closure lewat pola ref —
    // lihat penjelasan panjang tepat di bawah effect ini.
  }, [quizStarted, isSubmitted, hasExistingAnswer]); // eslint-disable-line react-hooks/exhaustive-deps

  // 🔥 FIX BUG KRITIS #2 (stale closure pada auto-submit): `handleAutoSubmit`
  // dibungkus `useCallback` dengan deps `[isSubmitted, hasExistingAnswer]`.
  // Kedua state itu cuma berubah SEKALI di awal kuis, jadi fungsi ini
  // langsung "dibekukan" sejak awal dan mengunci referensi `handleSubmitQuiz`
  // versi SAAT ITU JUGA — yang closure-nya masih membawa `answers = {}`
  // (kosong, karena kuis baru dimulai). Akibatnya, begitu waktu habis dan
  // auto-submit terpicu, yang terkirim ke Firestore adalah jawaban KOSONG/
  // BASI, bukan jawaban terbaru yang sudah diisi siswa — kehilangan data
  // secara diam-diam tanpa error apapun yang terlihat.
  // Fix: simpan referensi `handleSubmitQuiz` TERBARU di dalam ref yang
  // di-update setiap render (tanpa dependency array), lalu `handleAutoSubmit`
  // memanggil lewat ref itu -- supaya selalu memakai versi paling baru,
  // lengkap dengan `answers`, `timeLeft`, dan `questions` yang up-to-date.
  const handleSubmitQuizRef = React.useRef(null);
  useEffect(() => {
    handleSubmitQuizRef.current = handleSubmitQuiz;
  }); // sengaja TANPA dependency array — di-refresh di setiap render

  // ===== AUTO SUBMIT =====
  const handleAutoSubmit = useCallback(async () => {
    if (isSubmitted || hasExistingAnswer) return;
    alert('⏰ Waktu habis! Jawaban akan dikirim otomatis.');
    await handleSubmitQuizRef.current?.(true);
  }, [isSubmitted, hasExistingAnswer]);

  // ===== HANDLE ANSWER =====
  const handleSelectAnswer = (questionId, optionIndex) => {
    if (isSubmitted || hasExistingAnswer) return;
    setAnswers(prev => ({ ...prev, [questionId]: optionIndex }));
  };

  // ===== HANDLE FLAG (RAGU-RAGU) =====
  const handleFlagQuestion = (questionId) => {
    if (isSubmitted || hasExistingAnswer) return;
    setFlaggedQuestions(prev => ({
      ...prev,
      [questionId]: !prev[questionId]
    }));
  };

  // ===== NAVIGASI SOAL =====
  const goToQuestion = (index) => {
    if (index >= 0 && index < questions.length) {
      setOpenMatchingDropdown(null);
      setCurrentIndex(index);
      if (examScrollRef.current) {
        examScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const getAnsweredCount = () => {
    return questions.filter((q) => isQuestionAnswered(q, answers[q.id])).length;
  };

  const getFlaggedCount = () => {
    return questions.filter((q) => Boolean(flaggedQuestions[q.id])).length;
  };

  const getProgress = () => {
    return questions.length > 0 ? (getAnsweredCount() / questions.length) * 100 : 0;
  };

  // ===== CEK STATUS SOAL =====
  // Prioritaskan 'flagged' (ragu-ragu) agar soal yang sudah dipilih jawabannya
  // tapi ditandai ragu-ragu tetap tampil kuning di Daftar Soal dan mudah dicek ulang.
  const getQuestionStatus = (questionId) => {
    if (flaggedQuestions[questionId]) return 'flagged';
    const qObj = questions.find((q) => q.id === questionId);
    if (isQuestionAnswered(qObj, answers[questionId])) return 'answered';
    return 'unanswered';
  };

  // ============================================================
  // 🔥 RENDER OPSI BERDASARKAN TIPE SOAL
  // ============================================================
  const renderQuestionOptions = (question) => {
    if (question.type === 'truefalse') {
      // 🔥 Tabel Benar/Salah
      return (
        <div style={{ marginTop: 12 }}>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: '1fr auto auto',
            gap: 8,
            padding: '4px 0',
            fontSize: 11,
            fontWeight: 700,
            color: '#64748b',
            borderBottom: '1px solid #e2e8f0'
          }}>
            <span>Pernyataan</span>
            <span>Benar</span>
            <span>Salah</span>
          </div>
          {question.statements.map((stmt, idx) => {
            const userAnswer = answers[question.id]?.[idx];
            return (
              <div key={idx} style={{ 
                display: 'grid', 
                gridTemplateColumns: '1fr auto auto',
                gap: 8,
                padding: '8px 0',
                borderBottom: '1px solid #f1f5f9',
                alignItems: 'center'
              }}>
                <span style={{ fontSize: 13, color: '#1e293b' }}>
                  {renderMath(stmt.text) || `Pernyataan ${idx + 1}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (isSubmitted || hasExistingAnswer) return;
                    setAnswers(prev => ({
                      ...prev,
                      [question.id]: { ...(prev[question.id] || {}), [idx]: true }
                    }));
                  }}
                  style={{
                    padding: '4px 12px',
                    borderRadius: 6,
                    border: userAnswer === true ? '2px solid #10b981' : '1px solid #e2e8f0',
                    background: userAnswer === true ? '#dcfce7' : 'white',
                    color: userAnswer === true ? '#166534' : '#64748b',
                    cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
                    fontWeight: userAnswer === true ? 700 : 500,
                    fontSize: 11,
                    opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
                  }}
                  disabled={isSubmitted || hasExistingAnswer}
                >
                  ✅
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isSubmitted || hasExistingAnswer) return;
                    setAnswers(prev => ({
                      ...prev,
                      [question.id]: { ...(prev[question.id] || {}), [idx]: false }
                    }));
                  }}
                  style={{
                    padding: '4px 12px',
                    borderRadius: 6,
                    border: userAnswer === false ? '2px solid #ef4444' : '1px solid #e2e8f0',
                    background: userAnswer === false ? '#fee2e2' : 'white',
                    color: userAnswer === false ? '#dc2626' : '#64748b',
                    cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
                    fontWeight: userAnswer === false ? 700 : 500,
                    fontSize: 11,
                    opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
                  }}
                  disabled={isSubmitted || hasExistingAnswer}
                >
                  ❌
                </button>
              </div>
            );
          })}
        </div>
      );
    }

    if (question.type === 'multiselect') {
      // 🔥 Pilih Lebih dari Satu (updater fungsional: bebas race condition saat tap cepat)
      return (
        <div key={`ms-${question.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
          {question.options.map((opt, idx) => {
            const isSelected = Array.isArray(answers[question.id]) && answers[question.id].includes(idx);
            return (
              <button
                key={`${question.id}-${idx}`}
                type="button"
                onClick={() => {
                  if (isSubmitted || hasExistingAnswer) return;
                  setAnswers(prev => {
                    const current = Array.isArray(prev[question.id]) ? prev[question.id] : [];
                    const already = current.includes(idx);
                    const newSelected = already
                      ? current.filter(i => i !== idx)
                      : [...current, idx];
                    return { ...prev, [question.id]: newSelected };
                  });
                }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: isSelected ? '2px solid #8b5cf6' : '1px solid #e2e8f0',
                  background: isSelected ? '#f3e8ff' : 'white',
                  cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
                  opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
                }}
                disabled={isSubmitted || hasExistingAnswer}
              >
                <div style={{
                  width: 20, height: 20, minWidth: 20, borderRadius: 4,
                  border: `2px solid ${isSelected ? '#8b5cf6' : '#cbd5e1'}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: isSelected ? '#8b5cf6' : 'white'
                }}>
                  {isSelected && <CheckCircle size={12} color="white" />}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left', flex: 1 }}>
                  <span style={{ fontSize: 13 }}>{renderMath(opt) || (question.optionImages?.[idx] ? `Gambar ${String.fromCharCode(65 + idx)}` : `Opsi ${String.fromCharCode(65 + idx)}`)}</span>
                  {question.optionImages?.[idx] && (
                    <img
                      src={question.optionImages[idx]}
                      alt={`Opsi ${String.fromCharCode(65 + idx)}`}
                      style={{ maxWidth: '100%', maxHeight: 160, objectFit: 'contain', borderRadius: 6, border: '1px solid #e2e8f0' }}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    if (question.type === 'shortanswer') {
      // 🔥 Isian Singkat
      return (
        <div key={`sa-${question.id}`} style={{ marginTop: 12 }}>
          <input
            key={`sa-input-${question.id}`}
            type="text"
            value={answers[question.id] || ''}
            onChange={(e) => {
              if (isSubmitted || hasExistingAnswer) return;
              setAnswers(prev => ({ ...prev, [question.id]: e.target.value }));
            }}
            placeholder="Ketik jawaban Anda..."
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid #e2e8f0',
              fontSize: 14,
              outline: 'none',
              background: isSubmitted || hasExistingAnswer ? '#f8fafc' : 'white',
              opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
            }}
            disabled={isSubmitted || hasExistingAnswer}
          />
          <p style={{ fontSize: 9, color: '#94a3b8', marginTop: 4 }}>
            💡 Gunakan $...$ untuk rumus matematika
          </p>
        </div>
      );
    }

    if (question.type === 'causeeffect') {
      // 🔥 Sebab Akibat
      return (
        <div style={{ marginTop: 12 }}>
          <div style={{ padding: '8px 12px', background: '#f8fafc', borderRadius: 6, marginBottom: 8 }}>
            <p style={{ fontSize: 13, margin: 0 }}>
              <strong>SEBAB:</strong> {renderMath(question.cause) || 'Tidak ada pernyataan'}
            </p>
            <p style={{ fontSize: 13, margin: '4px 0 0' }}>
              <strong>AKIBAT:</strong> {renderMath(question.effect) || 'Tidak ada pernyataan'}
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {[
              { label: 'Pernyataan SEBAB', field: 'cause' },
              { label: 'Pernyataan AKIBAT', field: 'effect' }
            ].map((item) => {
              const currentVal = answers[question.id]?.[item.field];
              return (
                <div key={item.field} style={{ padding: 10, borderRadius: 8, border: '1px solid #e2e8f0', background: 'white' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 6 }}>{item.label}</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => {
                        if (isSubmitted || hasExistingAnswer) return;
                        setAnswers(prev => ({
                          ...prev,
                          [question.id]: { ...(prev[question.id] || {}), [item.field]: true }
                        }));
                      }}
                      style={{
                        flex: 1,
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: currentVal === true ? '2px solid #10b981' : '1px solid #e2e8f0',
                        background: currentVal === true ? '#dcfce7' : 'white',
                        color: currentVal === true ? '#166534' : '#64748b',
                        cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
                        fontWeight: currentVal === true ? 700 : 500,
                        fontSize: 11,
                        opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
                      }}
                      disabled={isSubmitted || hasExistingAnswer}
                    >
                      ✅ Benar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isSubmitted || hasExistingAnswer) return;
                        setAnswers(prev => ({
                          ...prev,
                          [question.id]: { ...(prev[question.id] || {}), [item.field]: false }
                        }));
                      }}
                      style={{
                        flex: 1,
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: currentVal === false ? '2px solid #ef4444' : '1px solid #e2e8f0',
                        background: currentVal === false ? '#fee2e2' : 'white',
                        color: currentVal === false ? '#dc2626' : '#64748b',
                        cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
                        fontWeight: currentVal === false ? 700 : 500,
                        fontSize: 11,
                        opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
                      }}
                      disabled={isSubmitted || hasExistingAnswer}
                    >
                      ❌ Salah
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (question.type === 'reading') {
      // 🔥 Membaca Teks - tampilkan sub questions
      return (
        <div style={{ marginTop: 12 }}>
          {question.subQuestions.map((sq, sqIdx) => (
            <div key={sqIdx} style={{ 
              background: '#f8fafc', 
              padding: 12, 
              borderRadius: 8, 
              marginBottom: 8,
              border: '1px solid #e2e8f0'
            }}>
              <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                {renderMath(sq.q) || `Pertanyaan ${sqIdx + 1}`}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {sq.options.map((opt, oIdx) => {
                  const isSelected = answers[question.id]?.[sqIdx] === oIdx;
                  return (
                    <button
                      key={oIdx}
                      onClick={() => {
                        if (isSubmitted || hasExistingAnswer) return;
                        setAnswers(prev => ({
                          ...prev,
                          [question.id]: { ...(prev[question.id] || {}), [sqIdx]: oIdx }
                        }));
                      }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '6px 12px',
                        borderRadius: 6,
                        border: isSelected ? '2px solid #673ab7' : '1px solid #e2e8f0',
                        background: isSelected ? '#f3e8ff' : 'white',
                        cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
                        fontSize: 12,
                        opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
                      }}
                      disabled={isSubmitted || hasExistingAnswer}
                    >
                      <span style={{
                        width: 20, height: 20, borderRadius: '50%',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: isSelected ? '#673ab7' : '#f1f5f9',
                        color: isSelected ? 'white' : '#64748b',
                        fontWeight: 700, fontSize: 10
                      }}>
                        {String.fromCharCode(65 + oIdx)}
                      </span>
                      <span>{renderMath(opt) || `Opsi ${String.fromCharCode(65 + oIdx)}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (question.type === 'matching') {
      const pairs = question.matchingPairs || [];
      // 🔥 Dipakai dari hook di level atas komponen (shuffledMatchingPairs),
      // BUKAN dipanggil ulang di sini — lihat penjelasan fix di atas.
      const rightShuffled = shuffledMatchingPairs;

      const currentAnswers = answers[question.id] || {};

      // 🔥 FIX BUG NYATA & SERIUS: sebelumnya opsi jodoh dipilih lewat
      // `<select><option>` BAWAAN HTML. Masalahnya, `<option>` itu SECARA
      // TEKNIS TIDAK BISA nampilin apa pun selain teks polos -- gak ada
      // cara render simbol matematika (KaTeX) di dalamnya, apapun cara
      // kodenya ditulis. Jadi begitu jawabannya ngandung rumus/satuan
      // (mis. "$5.000\\text{ gram}$"), yang keliatan siswa PASTI kode LaTeX
      // mentah -- bukan salah kode, tapi keterbatasan dasar HTML `<option>`.
      // Ini kejadian di banyak mapel (Matematika, Fisika, Kimia, Biologi,
      // IPAS) karena semua itu wajar pakai satuan/rumus, dan siswa kelas
      // rendah (SD) yang paling bingung karena mereka belum pernah lihat
      // notasi kayak gitu. Sekarang diganti dropdown CUSTOM (bukan
      // `<select>` bawaan) yang dibangun dari div/button biasa -- itu BISA
      // nampilin hasil renderMath() dengan benar di setiap pilihannya.
      const activeMatchIdx = openMatchingDropdown?.startsWith(`${question.id}-`)
        ? Number(openMatchingDropdown.slice(`${question.id}-`.length))
        : null;
      const activePair = activeMatchIdx !== null && !Number.isNaN(activeMatchIdx) ? pairs[activeMatchIdx] : null;
      const isDisabled = isSubmitted || hasExistingAnswer;

      return (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {pairs.map((p, lIdx) => {
            const ddKey = `${question.id}-${lIdx}`;
            const isOpen = openMatchingDropdown === ddKey;
            const selectedRight = rightShuffled.find(r => r.originalIndex === currentAnswers[lIdx]);
            return (
              <div key={lIdx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, alignItems: 'stretch' }}>
                <div style={{
                  padding: '10px 12px', background: '#f8fafc', borderRadius: 8,
                  border: '1px solid #e2e8f0', fontSize: 12, lineHeight: 1.45,
                  display: 'flex', alignItems: 'center', color: '#1e293b', fontWeight: 500
                }}>
                  <span><b>{lIdx + 1}.</b> {renderMath(p.left)}</span>
                </div>
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => !isDisabled && setOpenMatchingDropdown(isOpen ? null : ddKey)}
                  style={{
                    width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 8,
                    border: `1.5px solid ${isOpen ? '#7c3aed' : selectedRight ? '#8b5cf6' : '#cbd5e1'}`,
                    fontSize: 12, lineHeight: 1.45,
                    background: isDisabled ? '#f1f5f9' : selectedRight ? '#faf5ff' : 'white',
                    cursor: isDisabled ? 'not-allowed' : 'pointer',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
                  }}
                >
                  <span style={{ color: selectedRight ? '#1e293b' : '#94a3b8', fontWeight: selectedRight ? 600 : 400 }}>
                    {selectedRight ? renderMath(selectedRight.text) : '-- Pilih pasangan --'}
                  </span>
                  <span style={{ color: '#7c3aed', flexShrink: 0, fontSize: 11 }}>{isOpen ? '▲' : '▼'}</span>
                </button>
              </div>
            );
          })}

          {/* 🔥 MODAL PILIH PASANGAN (selalu di atas tombol bawah & tidak pernah terpotong di HP) */}
          {activePair && !isDisabled && (
            <div
              onClick={() => setOpenMatchingDropdown(null)}
              style={{
                position: 'fixed', inset: 0, zIndex: 4500,
                background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(3px)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  background: 'white', borderRadius: 16, width: '100%', maxWidth: 460,
                  maxHeight: '80vh', display: 'flex', flexDirection: 'column',
                  boxShadow: '0 20px 50px rgba(0,0,0,0.25)', overflow: 'hidden',
                }}
              >
                <div style={{
                  padding: '14px 16px', borderBottom: '1px solid #e2e8f0',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10,
                  background: '#f8fafc',
                }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', marginBottom: 2 }}>
                      PILIH PASANGAN UNTUK NO. {activeMatchIdx + 1}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b', lineHeight: 1.4 }}>
                      {renderMath(activePair.left)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenMatchingDropdown(null)}
                    style={{
                      background: '#e2e8f0', border: 'none', borderRadius: 8,
                      padding: 6, cursor: 'pointer', color: '#475569', flexShrink: 0
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div style={{ padding: 12, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {rightShuffled.map((r, rIdx) => {
                    const isPickedHere = currentAnswers[activeMatchIdx] === r.originalIndex;
                    const usedByOther = Object.entries(currentAnswers).find(
                      ([k, v]) => Number(k) !== activeMatchIdx && v === r.originalIndex
                    );
                    return (
                      <button
                        key={rIdx}
                        type="button"
                        onClick={() => {
                          setAnswers(prev => ({
                            ...prev,
                            [question.id]: { ...(prev[question.id] || {}), [activeMatchIdx]: r.originalIndex }
                          }));
                          setOpenMatchingDropdown(null);
                        }}
                        style={{
                          width: '100%', textAlign: 'left', padding: '12px 14px', borderRadius: 10,
                          border: isPickedHere ? '2px solid #7c3aed' : '1px solid #e2e8f0',
                          background: isPickedHere ? '#f3e8ff' : 'white',
                          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                          fontSize: 13, color: '#1e293b', lineHeight: 1.45,
                        }}
                      >
                        <span style={{ flex: 1, fontWeight: isPickedHere ? 700 : 500 }}>
                          {renderMath(r.text)}
                        </span>
                        {isPickedHere && <CheckCircle size={16} color="#7c3aed" style={{ flexShrink: 0 }} />}
                        {!isPickedHere && usedByOther && (
                          <span style={{
                            fontSize: 10, fontWeight: 700, color: '#64748b',
                            background: '#f1f5f9', padding: '2px 7px', borderRadius: 999, flexShrink: 0
                          }}>
                            Dipakai no. {Number(usedByOther[0]) + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {currentAnswers[activeMatchIdx] !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        setAnswers(prev => {
                          const next = { ...(prev[question.id] || {}) };
                          delete next[activeMatchIdx];
                          return { ...prev, [question.id]: next };
                        });
                        setOpenMatchingDropdown(null);
                      }}
                      style={{
                        marginTop: 4, width: '100%', padding: '10px', borderRadius: 8,
                        border: '1px dashed #cbd5e1', background: '#f8fafc',
                        color: '#64748b', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                      }}
                    >
                      Kosongkan pilihan ini
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (question.optionsAreImages) {
      return (
        <div key={`imgopt-${question.id}`} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
          {question.options.map((_, idx) => {
            const isSelected = answers[question.id] === idx;
            const letter = String.fromCharCode(65 + idx);
            const imgUrl = question.optionImages?.[idx];
            if (!imgUrl) return null;
            return (
              <button
                key={`${question.id}-${idx}`}
                type="button"
                onClick={() => handleSelectAnswer(question.id, idx)}
                disabled={isSubmitted || hasExistingAnswer}
                style={{
                  padding: 4, borderRadius: 8, cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
                  border: isSelected ? '3px solid #673ab7' : '2px solid #e2e8f0',
                  background: isSelected ? '#f3e8ff' : 'white',
                  opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
                }}
              >
                <img src={imgUrl} alt={`Opsi ${letter}`} style={{ maxWidth: 130, maxHeight: 130, display: 'block' }} />
                <div style={{ fontSize: 11, fontWeight: 700, textAlign: 'center', marginTop: 4, color: isSelected ? '#673ab7' : '#64748b' }}>
                  {letter} {isSelected && <CheckCircle size={12} style={{ display: 'inline', marginLeft: 2 }} />}
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    // 🔥 DEFAULT: Pilihan Ganda Biasa
    return (
      <div key={`mc-${question.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
        {question.options.map((option, idx) => {
          const isSelected = answers[question.id] === idx;
          const letter = String.fromCharCode(65 + idx);
          return (
            <button
              key={`${question.id}-${idx}`}
              type="button"
              onClick={() => handleSelectAnswer(question.id, idx)}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '10px 14px',
                borderRadius: 8,
                border: isSelected ? '2px solid #673ab7' : '1px solid #e2e8f0',
                background: isSelected ? '#f3e8ff' : 'white',
                cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
                fontSize: 13,
                color: isSelected ? '#673ab7' : '#1e293b',
                fontWeight: isSelected ? 700 : 500,
                opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
              }}
              disabled={isSubmitted || hasExistingAnswer}
            >
              <span style={{
                width: 28, height: 28, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: isSelected ? '#673ab7' : '#f1f5f9',
                color: isSelected ? 'white' : '#64748b',
                fontWeight: 700, fontSize: 12, flexShrink: 0
              }}>
                {letter}
              </span>
              <div style={{ flex: 1, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span>{renderMath(option) || (question.optionImages?.[idx] ? `Gambar ${letter}` : `Opsi ${letter}`)}</span>
                {question.optionImages?.[idx] && (
                  <img
                    src={question.optionImages[idx]}
                    alt={`Opsi ${letter}`}
                    style={{ maxWidth: '100%', maxHeight: 160, objectFit: 'contain', borderRadius: 6, border: '1px solid #e2e8f0' }}
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                )}
              </div>
              {isSelected && <CheckCircle size={16} color="#673ab7" />}
            </button>
          );
        })}
      </div>
    );
  };

  // ============================================================
  // 🔥 SUBMIT QUIZ
  // ============================================================
  const handleSubmitQuiz = async (isAuto = false) => {
    if (submittingRef.current || isSubmitted || hasExistingAnswer) return;
    submittingRef.current = true;
    setSubmitError('');
    setShowConfirm(false);
    setIsSubmitted(true);

    // 🔥 NILAI PROPORSIONAL untuk soal multi-bagian (Benar/Salah, Sebab-Akibat,
    // Menjodohkan, Membaca Teks): sebelumnya SEMUA-ATAU-TIDAK-SAMA-SEKALI —
    // misal soal Menjodohkan 4 pasang, benar cuma 1, itu dihitung SALAH TOTAL
    // (0 poin), sama kayak kalau semua salah. Sekarang dihitung proporsional:
    // benar 1 dari 4 = dapat 1/4 poin untuk soal itu, bukan 0.
    // Pilihan Ganda, Pilih Lebih dari Satu, dan Isian Singkat TETAP semua-atau-
    // tidak-sama-sekali (memang wajar untuk tipe itu, jawabannya cuma satu).
    let correctCount = 0; // jumlah soal yang BENAR SEMPURNA (buat statistik "Benar: X")
    let pointsEarned = 0; // total poin (boleh pecahan) buat hitung skor akhir
    const detailedResults = questions.map(q => {
      const userAnswer = answers[q.id];
      let isCorrect = false;
      let partialFraction = 0;
      let partsCorrect = null;
      let partsTotal = null;

      if (q.type === 'truefalse') {
        const total = q.statements?.length || 0;
        let benar = 0;
        if (typeof userAnswer === 'object' && userAnswer !== null) {
          q.statements.forEach((stmt, idx) => { if (userAnswer[idx] === stmt.isTrue) benar++; });
        }
        partsCorrect = benar; partsTotal = total;
        partialFraction = total > 0 ? benar / total : 0;
        isCorrect = total > 0 && benar === total;
      } else if (q.type === 'multiselect') {
        if (Array.isArray(userAnswer) && Array.isArray(q.correctAnswers)) {
          const sortedUser = [...userAnswer].sort((a, b) => a - b);
          const sortedCorrect = [...q.correctAnswers].sort((a, b) => a - b);
          isCorrect = sortedUser.length === sortedCorrect.length &&
                      sortedUser.every((val, i) => val === sortedCorrect[i]);
        }
        partialFraction = isCorrect ? 1 : 0;
      } else if (q.type === 'shortanswer') {
        isCorrect = normalizeShortAnswer(userAnswer) === normalizeShortAnswer(q.shortAnswer);
        partialFraction = isCorrect ? 1 : 0;
      } else if (q.type === 'causeeffect') {
        let benar = 0;
        if (userAnswer?.cause === q.isCauseTrue) benar++;
        if (userAnswer?.effect === q.isEffectTrue) benar++;
        partsCorrect = benar; partsTotal = 2;
        partialFraction = benar / 2;
        isCorrect = benar === 2;
      } else if (q.type === 'reading') {
        const total = q.subQuestions?.length || 0;
        let benar = 0;
        if (typeof userAnswer === 'object' && userAnswer !== null) {
          q.subQuestions.forEach((sq, idx) => { if (userAnswer[idx] === sq.correct) benar++; });
        }
        partsCorrect = benar; partsTotal = total;
        partialFraction = total > 0 ? benar / total : 0;
        isCorrect = total > 0 && benar === total;
      } else if (q.type === 'matching') {
        const pairs = q.matchingPairs || [];
        const total = pairs.length;
        let benar = 0;
        if (typeof userAnswer === 'object' && userAnswer !== null) {
          pairs.forEach((p, idx) => { if (userAnswer[idx] === idx) benar++; });
        }
        partsCorrect = benar; partsTotal = total;
        partialFraction = total > 0 ? benar / total : 0;
        isCorrect = total > 0 && benar === total;
      } else {
        // Pilihan Ganda (termasuk yang opsinya gambar)
        isCorrect = userAnswer === q.correctAnswer;
        partialFraction = isCorrect ? 1 : 0;
      }

      if (isCorrect) correctCount++;
      pointsEarned += partialFraction;

      return {
        id: q.id,
        originalIndex: q.originalIndex !== undefined ? q.originalIndex : null,
        type: q.type,
        question: q.question,
        // 🔥 FIX BUG NYATA: `questionImage` sebelumnya TIDAK PERNAH ikut
        // disimpan ke catatan jawaban siswa (jawaban_kuis) -- jadi walau
        // soalnya punya gambar (baik upload manual guru maupun hasil
        // generate Astro Gemilang: grafik fungsi/bangun ruang/pola
        // bentuk), begitu siswa submit, GAMBARNYA HILANG dari catatan.
        // Akibatnya halaman "Cek Tugas Siswa" (buat guru koreksi per
        // soal) gak pernah bisa nampilin gambar soalnya sama sekali,
        // walau soal itu sendiri gak lengkap tanpa gambarnya (mis. soal
        // "berapa luas bangun ini?" tapi bangunnya gak kelihatan).
        questionImage: q.questionImage || '',
        options: q.options,
        optionImages: q.optionImages || [],
        optionsAreImages: Boolean(q.optionsAreImages),
        correctAnswer: q.correctAnswer,
        correctAnswers: q.correctAnswers,
        statements: q.statements,
        shortAnswer: q.shortAnswer,
        cause: q.cause,
        effect: q.effect,
        isCauseTrue: q.isCauseTrue,
        isEffectTrue: q.isEffectTrue,
        subQuestions: q.subQuestions,
        readingText: q.readingText,
        matchingPairs: q.matchingPairs,
        explanation: q.explanation || '',
        userAnswer,
        isCorrect,
        // 🔥 info nilai sebagian, dipakai buat nampilin "2 dari 4 benar" di layar hasil
        partialFraction,
        partsCorrect,
        partsTotal,
      };
    });

    const score = questions.length > 0 ? Math.round((pointsEarned / questions.length) * 100) : 0;

    try {
      const nim = studentInfo.nim || studentData?.studentId || studentData?.nim || studentData?.id || localStorage.getItem('studentNim') || localStorage.getItem('studentId') || '';
      const computedTimeUsed = quizData?.timeLimit > 0
        ? Math.max(0, (quizData.timeLimit * 60) - timeLeft)
        : (quizStartTimeRef.current ? Math.max(0, Math.round((Date.now() - quizStartTimeRef.current) / 1000)) : 0);

      // 🔥 Payload dibersihkan dari `undefined` DULU (lihat penjelasan
      // lengkap di stripUndefinedDeep()) SEBELUM dikirim -- ini yang
      // mencegah "Gagal menyimpan jawaban: ... Unsupported field value:
      // undefined" yang bikin submit gagal total.
      // Bangun map answers yang 100% sinkron 1-ke-1 dengan daftar soal final
      const cleanAnswers = {};
      questions.forEach((q) => {
        if (answers[q.id] !== undefined) cleanAnswers[q.id] = answers[q.id];
      });

      const submissionPayload = stripUndefinedDeep({
        modulId,
        modulTitle: quizData?.title || 'Kuis',
        studentNim: nim,
        studentName: studentInfo.name,
        studentClass: studentInfo.kelas,
        subject: quizData?.subject || 'Umum',
        // 🔥 FIX: guruId & kodeMapel didenormalisasi dari dokumen kuis, supaya
        // "Cek Tugas Siswa" bisa cocokin submission ke guru yang benar pakai ID
        // (akurat), bukan cocok-cocokan nama mapel yang rapuh.
        guruId: quizData?.guruId || '',
        kodeMapel: quizData?.kodeMapel || '',
        answers: cleanAnswers,
        correctAnswers: correctCount,
        totalQuestions: questions.length,
        score: score,
        details: detailedResults,
        timeUsed: computedTimeUsed,
        // 🔥 FIX BUG: siswa ini (pakai Chrome dengan fitur terjemahan
        // otomatis ke Bahasa Indonesia aktif) gagal kirim jawaban kuis
        // dengan pesan error "Unsupported field value: a custom w object
        // (found in field isAutoSubmit)". `!!isAuto` memaksa boolean murni.
        isAutoSubmit: !!isAuto,
        cheatViolations: cheatViolations,
        cheatViolationCount: cheatViolations.length,
        status: "Dinilai"
      });
      // 🔒 SIMPAN PASTI (IDEMPOTENT setDoc + AUTO-RETRY 4x + OUTBOX LOKAL):
      // ID dokumen dibuat deterministik per sesi agar retry/double-click tidak
      // pernah menghasilkan dokumen ganda, dan cadangan outbox mengamankan nilai
      // jika sinyal terputus total.
      if (!sessionSubmitIdRef.current) {
        sessionSubmitIdRef.current = `jq_${String(modulId || 'kuis').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28)}_${String(nim || 'siswa').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}_${Date.now()}`;
      }
      const submitDocId = sessionSubmitIdRef.current;

      if (pendingSubmitKey) {
        try {
          localStorage.setItem(pendingSubmitKey, JSON.stringify({
            docId: submitDocId,
            payload: submissionPayload,
            savedAt: Date.now(),
          }));
        } catch (_e) { /* abaikan jika kuota localStorage penuh */ }
      }

      const delays = [0, 800, 1800, 3200];
      let simpanBerhasil = false;
      let lastSaveErr = null;
      for (let attemptIdx = 0; attemptIdx < delays.length; attemptIdx++) {
        if (delays[attemptIdx] > 0) {
          await new Promise((r) => setTimeout(r, delays[attemptIdx]));
        }
        try {
          await setDoc(doc(db, "jawaban_kuis", submitDocId), {
            ...submissionPayload,
            clientSubmitId: submitDocId,
            // 🔥 serverTimestamp() wajib ditambahkan SETELAH stripUndefinedDeep()
            submittedAt: serverTimestamp(),
          }, { merge: true });
          simpanBerhasil = true;
          break;
        } catch (saveErr) {
          lastSaveErr = saveErr;
          console.warn(`[StudentQuizView] Percobaan simpan ${attemptIdx + 1}/${delays.length} gagal:`, saveErr?.message);
        }
      }
      if (!simpanBerhasil) {
        throw lastSaveErr || new Error('Koneksi terganggu saat menyimpan jawaban.');
      }

      // 🔥 Submit sukses -- draft & pending outbox di localStorage udah gak diperlukan lagi
      if (quizDraftKey) {
        try { localStorage.removeItem(quizDraftKey); } catch (_e) { /* abaikan */ }
      }
      if (pendingSubmitKey) {
        try { localStorage.removeItem(pendingSubmitKey); } catch (_e) { /* abaikan */ }
      }

      // Keluar dari fullscreen setelah submit (kalau tadi diaktifkan)
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }

      setExistingResult({
        score,
        correctAnswers: correctCount,
        totalQuestions: questions.length,
        details: detailedResults,
        isAutoSubmit: !!isAuto,
        timeUsed: computedTimeUsed,
        submittedAt: new Date(),
      });
      setHasExistingAnswer(true);

      setResults({
        correctCount,
        totalQuestions: questions.length,
        score,
        details: detailedResults,
        isAuto,
      });

    } catch (err) {
      console.error('Error submitting quiz:', err);
      setSubmitError('Koneksi terganggu saat mengirim jawaban (' + (err?.message || 'offline') + '). Jawaban dan nilaimu AMAN tersimpan di perangkat ini. Cek internet lalu klik "Kirim Ulang Jawaban".');
      setIsSubmitted(false);
    } finally {
      submittingRef.current = false;
    }
  };

  // ===== START QUIZ =====
  const handleStartQuiz = () => {
    if (attemptCount > 0 && quizData?.maxAttempts > 1) {
      if (!window.confirm(`⚠️ Anda sudah mengerjakan ${attemptCount} kali. Batas maksimal ${quizData.maxAttempts} kali. Lanjutkan?`)) {
        return;
      }
    }
    if (quizData?.antiCheatEnabled) {
      enterExamFullscreen();
    }
    quizStartTimeRef.current = Date.now();
    setQuizStarted(true);
  };

  // ============================================================
  // 🔥 PENGAMAN MODE UJIAN PENUH:
  // - Layar penuh terkunci (fullscreen + overlay menutupi seluruh navigasi)
  // - Blokir tombol Back browser (popstate) & tutup/refresh tab (beforeunload)
  // - Blokir klik kanan, copy, cut, & shortcut (Ctrl+C/U/S/P/F12/PrintScreen)
  // - Deteksi & catat pindah tab, pindah aplikasi, atau keluar fullscreen
  // ============================================================
  useEffect(() => {
    if (!quizStarted || isSubmitted || !quizData?.antiCheatEnabled || hasExistingAnswer) return;

    const logViolation = (type) => {
      setCheatViolations(prev => [...prev, { type, at: new Date().toISOString() }]);
      setShowCheatWarning(true);
    };

    const onVisibilityChange = () => {
      if (document.hidden) logViolation('pindah_tab_atau_aplikasi');
    };
    const onBlur = () => logViolation('keluar_dari_jendela');
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        logViolation('keluar_fullscreen');
      }
    };

    // Kunci tombol Back (HP / Browser) agar tidak bisa keluar dari layar ujian
    try {
      window.history.pushState({ examLock: true }, '', window.location.href);
    } catch (_e) { /* abaikan */ }
    const onPopState = () => {
      try {
        window.history.pushState({ examLock: true }, '', window.location.href);
      } catch (_e) { /* abaikan */ }
      logViolation('mencoba_keluar_tombol_kembali');
    };

    // Blokir tutup tab / refresh tidak sengaja
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };

    // Blokir klik kanan, copy, cut, dan shortcut kecurangan (kecuali mengetik di input)
    const isEditableTarget = (target) => {
      const tag = target?.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || target?.isContentEditable;
    };
    const onContextMenu = (e) => {
      if (!isEditableTarget(e.target)) e.preventDefault();
    };
    const onCopyCut = (e) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
        logViolation('mencoba_menyalin_soal');
      }
    };
    const onKeyDown = (e) => {
      const key = String(e.key || '').toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      if (key === 'f12' || key === 'printscreen') {
        e.preventDefault();
        logViolation('mencoba_shortcut_terlarang');
        return;
      }
      if (ctrlOrMeta && ['c', 'x', 'u', 's', 'p'].includes(key) && !isEditableTarget(e.target)) {
        e.preventDefault();
        logViolation('mencoba_shortcut_terlarang');
      }
      if (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key)) {
        e.preventDefault();
        logViolation('mencoba_shortcut_terlarang');
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', onCopyCut);
    document.addEventListener('cut', onCopyCut);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', onCopyCut);
      document.removeEventListener('cut', onCopyCut);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [quizStarted, isSubmitted, quizData?.antiCheatEnabled, hasExistingAnswer]);

  // ============================================================
  // 🔥 ANTI AUTO-TRANSLATE (khusus buat soal Bahasa Inggris)
  // ============================================================
  // Fitur terjemahan otomatis Chrome bikin soal Bahasa Inggris jadi
  // kebaca dalam Bahasa Indonesia -- buat try out/ujian Bahasa Inggris,
  // itu sama aja ngasih kunci jawaban. Ada 2 lapisan di sini:
  //
  //  1. PENCEGAHAN: pasang penanda standar (atribut translate="no",
  //     class "notranslate", dan meta tag) yang bikin Chrome TIDAK
  //     menawarkan/menjalankan terjemahan di halaman ini.
  //  2. DETEKSI: kalau siswa maksa nerjemahin lewat menu manual, Chrome
  //     ninggalin jejak yang bisa dikenali (atribut `class="translated-*"`
  //     di elemen <html>). Kita awasi itu; kalau muncul, dicatat sebagai
  //     pelanggaran dan siswa dikasih peringatan.
  //
  // JUJUR SOAL BATASNYA: ini efektif buat auto-translate bawaan Chrome
  // (penyebab kasus kemarin), tapi TIDAK bisa mencegah siswa nyalin soal
  // ke aplikasi terjemahan lain di HP kedua, atau pakai ekstensi
  // terjemahan pihak ketiga yang bekerja beda. Sama seperti anti-cheat
  // yang sudah ada -- ini mempersulit & mencatat, bukan menjamin 100%.
  useEffect(() => {
    if (!quizStarted || isSubmitted || !quizData?.antiCheatEnabled || hasExistingAnswer) return;

    // --- Lapisan 1: PENCEGAHAN ---
    const htmlEl = document.documentElement;
    const prevTranslateAttr = htmlEl.getAttribute('translate');
    htmlEl.setAttribute('translate', 'no');
    htmlEl.classList.add('notranslate');

    const metaTag = document.createElement('meta');
    metaTag.name = 'google';
    metaTag.content = 'notranslate';
    document.head.appendChild(metaTag);

    // --- Lapisan 2: DETEKSI ---
    const cekSudahDiterjemahkan = () => {
      const cls = htmlEl.className || '';
      // Chrome menandai <html> dengan class seperti "translated-ltr"
      // atau "translated-rtl" begitu halaman selesai diterjemahkan.
      return cls.includes('translated-ltr') || cls.includes('translated-rtl');
    };

    let sudahDilaporkan = false;
    const laporkanKalauDiterjemahkan = () => {
      if (sudahDilaporkan) return; // jangan spam berkali-kali
      if (cekSudahDiterjemahkan()) {
        sudahDilaporkan = true;
        setCheatViolations(prev => [...prev, { type: 'halaman_diterjemahkan_otomatis', at: new Date().toISOString() }]);
        setShowCheatWarning(true);
      }
    };

    // Cek sekali di awal (kalau halaman udah ke-translate sebelum kuis mulai)
    laporkanKalauDiterjemahkan();

    // Terus awasi kalau-kalau baru diterjemahkan di tengah pengerjaan
    const observer = new MutationObserver(laporkanKalauDiterjemahkan);
    observer.observe(htmlEl, { attributes: true, attributeFilter: ['class'] });

    return () => {
      observer.disconnect();
      // Kembalikan seperti semula setelah keluar dari kuis
      if (prevTranslateAttr === null) htmlEl.removeAttribute('translate');
      else htmlEl.setAttribute('translate', prevTranslateAttr);
      htmlEl.classList.remove('notranslate');
      if (metaTag.parentNode) metaTag.parentNode.removeChild(metaTag);
    };
  }, [quizStarted, isSubmitted, quizData?.antiCheatEnabled, hasExistingAnswer]);

  // ===== BACK =====
  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      navigate(-1);
    }
  };

  // ============================================================
  // RENDER - LOADING
  // ============================================================
  if (loading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p>Memuat kuis...</p>
      </div>
    );
  }

  // ============================================================
  // RENDER - ERROR
  // ============================================================
  if (error) {
    return (
      <div style={styles.errorContainer}>
        <AlertCircle size={48} color="#ef4444" />
        <h2 style={styles.errorTitle}>⚠️ {error}</h2>
        <button onClick={handleBack} style={styles.backButton}>
          <ArrowLeft size={16} /> Kembali
        </button>
      </div>
    );
  }

  // ============================================================
  // RENDER - SUDAH PERNAH MENGERJAKAN (PREVIEW MODE)
  // ============================================================
  if (hasExistingAnswer && existingResult) {
    const { score, correctAnswers, totalQuestions, details, isAutoSubmit } = existingResult;
    const isPassed = score >= 70;
    const scoreHidden = quizData?.showScoreToStudent === false;

    return (
      <div className="quiz-math-scope" style={{ ...styles.container, padding: _isMobile ? '10px 8px 110px' : '16px 16px 110px', boxSizing: 'border-box', overflowX: 'hidden' }}>
        <style>{`
          .quiz-math-scope, .quiz-math-scope * { box-sizing: border-box; }
          .quiz-math-scope .katex-display { overflow-x: auto; overflow-y: hidden; max-width: 100%; padding: 4px 0; margin: 6px 0; }
          .quiz-math-scope .katex { font-size: 1em; max-width: 100%; }
          .quiz-math-scope .katex-html { white-space: normal; }
          .quiz-math-scope img { max-width: 100%; height: auto; }
        `}</style>
        <div style={{ ...styles.resultCard, padding: _isMobile ? '18px 14px' : '28px' }}>
          <div style={styles.resultHeader}>
            <div style={scoreHidden ? styles.resultIcon(true) : styles.resultIcon(isPassed)}>
              {scoreHidden ? <CheckCircle size={48} color="white" /> : (isPassed ? <Award size={48} color="white" /> : <AlertCircle size={48} color="white" />)}
            </div>
            <h2 style={scoreHidden ? styles.resultTitle(true) : styles.resultTitle(isPassed)}>
              {scoreHidden ? '✅ Kuis Selesai' : (isPassed ? '🎉 Selamat!' : '💪 Terus Belajar!')}
            </h2>
            <p style={styles.resultSubtitle}>
              Anda telah mengerjakan kuis ini pada{' '}
              {existingResult.submittedAt?.toDate 
                ? existingResult.submittedAt.toDate().toLocaleString('id-ID')
                : existingResult.submittedAt instanceof Date
                  ? existingResult.submittedAt.toLocaleString('id-ID')
                  : 'barusan'}
            </p>
            {isAutoSubmit && (
              <p style={{ color: '#f59e0b', fontSize: 13, marginTop: 4 }}>
                ⏰ Dikirim otomatis karena waktu habis
              </p>
            )}
          </div>

          {quizData?.showScoreToStudent !== false ? (
            <div style={styles.resultScore}>
              <div style={styles.scoreCircle}>
                <span style={styles.scoreValue}>{score}</span>
                <span style={styles.scoreLabel}>Nilai</span>
              </div>
              <div style={styles.scoreDetails}>
                <div style={styles.scoreDetailItem}>
                  <CheckCircle size={16} color="#10b981" />
                  <span>Benar: {correctAnswers}</span>
                </div>
                <div style={styles.scoreDetailItem}>
                  <XCircle size={16} color="#ef4444" />
                  <span>Salah: {totalQuestions - correctAnswers}</span>
                </div>
                <div style={styles.scoreDetailItem}>
                  <HelpCircle size={16} color="#3b82f6" />
                  <span>Total: {totalQuestions}</span>
                </div>
              </div>
            </div>
          ) : (
            // 🔥 Guru matiin "tampilkan nilai" — siswa cuma tau udah kekirim,
            // nilainya sengaja disembunyikan dulu sampai guru infokan manual.
            <div style={{ ...styles.resultScore, justifyContent: 'center', padding: '20px' }}>
              <div style={{ textAlign: 'center' }}>
                <CheckCircle size={40} color="#673ab7" style={{ marginBottom: 8 }} />
                <p style={{ fontSize: 14, fontWeight: 700, color: '#1e293b', margin: 0 }}>
                  Jawabanmu sudah terkirim!
                </p>
                <p style={{ fontSize: 12, color: '#94a3b8', margin: '4px 0 0' }}>
                  Nilai akan diinformasikan oleh guru.
                </p>
              </div>
            </div>
          )}

          <div style={styles.actionButtons}>
            <button 
              onClick={() => setShowAllAnswers(!showAllAnswers)}
              style={styles.btnToggleAnswers}
            >
              {showAllAnswers ? (
                <><EyeOff size={16} /> Sembunyikan Jawaban</>
              ) : (
                <><Eye size={16} /> Lihat Semua Jawaban & Pembahasan</>
              )}
            </button>
          </div>

          {showAllAnswers && details && (
            <div style={styles.allAnswersSection}>
              <h4 style={styles.answersTitle}>📋 Daftar Jawaban & Pembahasan</h4>
              {details.map((q, idx) => {
                const liveQ =
                  questions.find((lq) => lq.id === q.id && lq.question === q.question) ||
                  (q.originalIndex !== undefined && q.originalIndex !== null
                    ? questions.find((lq) => lq.originalIndex === q.originalIndex)
                    : null) ||
                  questions.find((lq) => lq.id === q.id);
                const explanationText = liveQ?.explanation || q.explanation || '';
                const readingTextVal = q.readingText || liveQ?.readingText || '';
                const isCorrect = q.isCorrect;
                const hasPartial = q.partsTotal !== null && q.partsTotal !== undefined && q.partsTotal > 0;
                return (
                  <div key={`${q.id ?? 'q'}-${idx}`} style={styles.answerItem(isCorrect)}>
                    <div style={styles.answerHeader}>
                      <span style={styles.answerNumber}>Soal {idx + 1} dari {details.length}</span>
                      <span style={styles.answerStatus(isCorrect)}>
                        {isCorrect
                          ? '✅ Benar'
                          : hasPartial && q.partsCorrect > 0
                            ? `🟡 ${q.partsCorrect} dari ${q.partsTotal} benar`
                            : '❌ Salah'}
                      </span>
                    </div>
                    
                    {(() => {
                      const { before: revBefore, after: revAfter } = q.questionImage
                        ? splitTextForImagePlacement(q.question)
                        : { before: '', after: q.question };
                      return (
                        <>
                          {q.type === 'reading' && readingTextVal && (
                            <div style={{ ...styles.readingText, marginBottom: 10 }}>
                              <h4 style={styles.readingTitle}>📖 Teks Bacaan</h4>
                              <div style={styles.readingContent}>{renderMath(readingTextVal)}</div>
                            </div>
                          )}
                          {revBefore && <div style={styles.answerQuestion}>{renderMath(revBefore)}</div>}
                          {q.questionImage && (
                            <div style={{ margin: '6px 0 10px', textAlign: 'center', background: '#f8fafc', borderRadius: 8, padding: 6 }}>
                              <img
                                src={q.questionImage}
                                alt={`Gambar soal ${idx + 1}`}
                                style={{ maxWidth: '100%', maxHeight: 240, objectFit: 'contain', borderRadius: 6 }}
                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                              />
                            </div>
                          )}
                          {revAfter && <div style={styles.answerQuestion}>{renderMath(revAfter)}</div>}
                        </>
                      );
                    })()}
                    
                    {(q.type === 'multiple' || q.type === 'multiselect') && (
                      <div style={styles.answerOptions}>
                        {(q.options || []).map((opt, oIdx) => {
                          let isCorrectAnswer = false;
                          let isUserAnswer = false;
                          
                          if (q.type === 'multiselect') {
                            isCorrectAnswer = (q.correctAnswers || []).includes(oIdx);
                            isUserAnswer = Array.isArray(q.userAnswer) && q.userAnswer.includes(oIdx);
                          } else {
                            isCorrectAnswer = oIdx === q.correctAnswer;
                            isUserAnswer = q.userAnswer === oIdx;
                          }
                          
                          let bgColor = '#f8fafc';
                          let borderColor = '#e2e8f0';
                          let textColor = '#1e293b';
                          
                          if (isCorrectAnswer) {
                            bgColor = '#dcfce7';
                            borderColor = '#86efac';
                            textColor = '#166534';
                          }
                          if (isUserAnswer && !isCorrectAnswer) {
                            bgColor = '#fee2e2';
                            borderColor = '#fca5a5';
                            textColor = '#dc2626';
                          }
                          
                          return (
                            <div key={oIdx} style={{ ...styles.optionRow, background: bgColor, border: `1px solid ${borderColor}`, color: textColor }}>
                              <span style={{
                                ...styles.optionLabel,
                                width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                background: isCorrectAnswer ? '#10b981' : (isUserAnswer ? '#ef4444' : '#e2e8f0'),
                                color: (isCorrectAnswer || isUserAnswer) ? 'white' : '#475569',
                                fontSize: 11
                              }}>
                                {String.fromCharCode(65 + oIdx)}
                              </span>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 0, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                                <span>{renderMath(opt) || (q.optionImages?.[oIdx] ? `Gambar ${String.fromCharCode(65 + oIdx)}` : `Opsi ${String.fromCharCode(65 + oIdx)}`)}</span>
                                {q.optionImages?.[oIdx] && (
                                  <img
                                    src={q.optionImages[oIdx]}
                                    alt={`Opsi ${String.fromCharCode(65 + oIdx)}`}
                                    style={{ maxWidth: '100%', maxHeight: 150, objectFit: 'contain', borderRadius: 6, border: '1px solid #e2e8f0', background: 'white' }}
                                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                  />
                                )}
                              </div>
                              {isCorrectAnswer && <CheckCircle size={15} color="#10b981" style={{ marginLeft: 4, flexShrink: 0, marginTop: 2 }} />}
                              {isUserAnswer && !isCorrectAnswer && <XCircle size={15} color="#dc2626" style={{ marginLeft: 4, flexShrink: 0, marginTop: 2 }} />}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'shortanswer' && (
                      <div style={{ marginTop: 6, padding: 10, background: '#f0fdf4', borderRadius: 8, fontSize: 13, border: '1px solid #bbf7d0', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                        🔑 Kunci Jawaban: <b style={{ color: '#166534' }}>{renderMath(q.shortAnswer) || '-'}</b>
                      </div>
                    )}

                    {q.type === 'truefalse' && (
                      <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {(q.statements || []).map((stmt, sIdx) => {
                          const userVal = q.userAnswer?.[sIdx];
                          const correctVal = stmt.isTrue;
                          const answered = userVal !== undefined;
                          const rowCorrect = answered && userVal === correctVal;
                          return (
                            <div key={sIdx} style={{
                              display: 'flex', flexDirection: 'column', gap: 6,
                              padding: '10px 12px', borderRadius: 8,
                              background: rowCorrect ? '#f0fdf4' : (answered ? '#fef2f2' : '#f8fafc'),
                              border: `1px solid ${rowCorrect ? '#bbf7d0' : (answered ? '#fecaca' : '#e2e8f0')}`,
                            }}>
                              <span style={{ fontSize: 13, color: '#1e293b', lineHeight: 1.5, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                                {sIdx + 1}. {renderMath(stmt.text)}
                              </span>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 11, fontWeight: 700 }}>
                                <span style={{ color: rowCorrect ? '#166534' : '#dc2626' }}>
                                  Jawabmu: {answered ? (userVal ? 'Benar' : 'Salah') : 'Tidak dijawab'}
                                </span>
                                <span style={{ color: '#166534' }}>
                                  • Kunci: {correctVal ? 'Benar' : 'Salah'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'causeeffect' && (
                      <div style={{ marginTop: 6, display: 'grid', gridTemplateColumns: _isMobile ? '1fr' : '1fr 1fr', gap: 8 }}>
                        {[
                          { label: 'SEBAB', text: q.cause, userVal: q.userAnswer?.cause, correctVal: q.isCauseTrue },
                          { label: 'AKIBAT', text: q.effect, userVal: q.userAnswer?.effect, correctVal: q.isEffectTrue },
                        ].map((part, pIdx) => {
                          const answered = part.userVal !== undefined;
                          const rowCorrect = answered && part.userVal === part.correctVal;
                          return (
                            <div key={pIdx} style={{ padding: 10, borderRadius: 8, background: rowCorrect ? '#f0fdf4' : '#fef2f2', border: `1px solid ${rowCorrect ? '#bbf7d0' : '#fecaca'}`, minWidth: 0 }}>
                              <div style={{ fontSize: 10, fontWeight: 800, color: '#64748b' }}>{part.label}</div>
                              <div style={{ fontSize: 13, color: '#1e293b', margin: '4px 0 8px', lineHeight: 1.5, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{renderMath(part.text) || '-'}</div>
                              <div style={{ fontSize: 11, fontWeight: 700, color: rowCorrect ? '#166534' : '#dc2626', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                <span>Jawabmu: {answered ? (part.userVal ? 'Benar' : 'Salah') : '-'}</span>
                                <span style={{ color: '#166534' }}>• Kunci: {part.correctVal ? 'Benar' : 'Salah'}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'matching' && (
                      <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {(q.matchingPairs || []).map((p, pIdx) => {
                          const userIdx = q.userAnswer?.[pIdx];
                          const answered = userIdx !== undefined;
                          const rowCorrect = answered && userIdx === pIdx;
                          const userText = answered ? q.matchingPairs?.[userIdx]?.right : null;
                          return (
                            <div key={pIdx} style={{
                              display: 'flex', flexDirection: 'column', gap: 4,
                              padding: '10px 12px', borderRadius: 8, fontSize: 13,
                              background: rowCorrect ? '#f0fdf4' : '#fef2f2',
                              border: `1px solid ${rowCorrect ? '#bbf7d0' : '#fecaca'}`,
                              overflowWrap: 'anywhere', wordBreak: 'break-word',
                            }}>
                              <div style={{ color: '#1e293b', fontWeight: 700, lineHeight: 1.45 }}>
                                {pIdx + 1}. {renderMath(p.left)}
                              </div>
                              <div style={{ fontSize: 12, fontWeight: 600, color: rowCorrect ? '#166534' : '#dc2626', lineHeight: 1.45 }}>
                                Jawabmu: {userText ? renderMath(userText) : 'Tidak dijawab'}
                              </div>
                              {!rowCorrect && (
                                <div style={{ fontSize: 12, fontWeight: 600, color: '#166534', lineHeight: 1.45 }}>
                                  Kunci: {renderMath(p.right)}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'reading' && (
                      <div style={{ marginTop: 6 }}>
                        {(q.subQuestions || []).map((sq, sIdx) => {
                          const userIdx = q.userAnswer?.[sIdx];
                          const answered = userIdx !== undefined;
                          const rowCorrect = answered && userIdx === sq.correct;
                          return (
                            <div key={sIdx} style={{
                              padding: 10, borderRadius: 8, marginBottom: 6,
                              background: rowCorrect ? '#f0fdf4' : '#fef2f2',
                              border: `1px solid ${rowCorrect ? '#bbf7d0' : '#fecaca'}`,
                              overflowWrap: 'anywhere', wordBreak: 'break-word',
                            }}>
                              <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b', marginBottom: 4, lineHeight: 1.5 }}>{sIdx + 1}. {renderMath(sq.q)}</div>
                              <div style={{ fontSize: 12, color: rowCorrect ? '#166534' : '#dc2626', lineHeight: 1.45 }}>
                                Jawabmu: {answered ? renderMath(sq.options?.[userIdx]) || '-' : 'Tidak dijawab'}
                              </div>
                              {!rowCorrect && (
                                <div style={{ fontSize: 12, color: '#166534', marginTop: 3, lineHeight: 1.45 }}>Kunci: {renderMath(sq.options?.[sq.correct])}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    
                    {q.userAnswer !== undefined && (q.type === 'multiple' || q.type === 'multiselect' || q.type === 'shortanswer') && (
                      <div style={styles.answerUser}>
                        <span>📝 Jawaban Anda: </span>
                        <span style={{ fontWeight: 'bold', color: isCorrect ? '#10b981' : '#dc2626' }}>
                          {q.type === 'shortanswer' 
                            ? (q.userAnswer ? renderMath(q.userAnswer) : 'Tidak dijawab')
                            : q.type === 'multiselect' 
                              ? ((q.userAnswer || []).length > 0 
                                  ? (q.userAnswer || []).map((i, idx2) => (
                                      <React.Fragment key={i}>
                                        {idx2 > 0 && ', '}
                                        {renderMath(q.options?.[i]) || `Opsi ${String.fromCharCode(65 + i)}`}
                                      </React.Fragment>
                                    ))
                                  : 'Tidak dijawab')
                              : (typeof q.userAnswer === 'number' && !Number.isNaN(q.userAnswer)
                                  ? (q.options?.[q.userAnswer]
                                      ? renderMath(q.options[q.userAnswer])
                                      : q.optionImages?.[q.userAnswer]
                                        ? `Gambar ${String.fromCharCode(65 + q.userAnswer)}`
                                        : `Opsi ${String.fromCharCode(65 + q.userAnswer)}`)
                                  : 'Tidak dijawab')}
                        </span>
                      </div>
                    )}
                    
                    {explanationText && quizData?.showExplanation !== false && (
                      <div style={styles.answerExplanation}>
                        <div style={{ fontWeight: 700, marginBottom: 4, color: '#3730a3' }}>💡 Pembahasan:</div>
                        <div>{renderMath(explanationText)}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div style={styles.resultFooter}>
            <button onClick={handleBack} style={styles.btnHome}>
              🏠 Kembali ke Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // RENDER - QUIZ NOT STARTED
  // ============================================================
  if (!quizStarted) {
    let statusText = '';
    let statusColor = '#10b981';
    let statusIcon = <Unlock size={16} color="#10b981" />;
    
    if (quizData?.useSchedule) {
      const now = new Date();
      const open = new Date(quizData.quizOpenDate);
      const close = new Date(quizData.quizCloseDate);
      
      if (now < open) {
        statusText = `🔒 Belum Dibuka (${open.toLocaleString('id-ID')})`;
        statusColor = '#f59e0b';
        statusIcon = <Lock size={16} color="#f59e0b" />;
      } else if (now > close) {
        statusText = '⛔ Kuis Ditutup';
        statusColor = '#ef4444';
        statusIcon = <Lock size={16} color="#ef4444" />;
      } else {
        statusText = '✅ Kuis Aktif';
        statusColor = '#10b981';
        statusIcon = <Unlock size={16} color="#10b981" />;
      }
    }

    return (
      <div className="quiz-math-scope" style={{ ...styles.container, padding: _isMobile ? '10px 8px 120px' : '16px 16px 120px', boxSizing: 'border-box', overflowX: 'hidden' }}>
      <style>{`
        .quiz-math-scope, .quiz-math-scope * { box-sizing: border-box; }
        .quiz-math-scope .katex-display { overflow-x: auto; overflow-y: hidden; max-width: 100%; padding: 4px 0; margin: 6px 0; }
        .quiz-math-scope .katex { font-size: 1em; max-width: 100%; }
        .quiz-math-scope .katex-html { white-space: normal; }
        .quiz-math-scope img { max-width: 100%; height: auto; }
      `}</style>
        <div style={styles.startCard}>
          <div style={styles.startHeader}>
            <div style={styles.startIcon}>❓</div>
            <h2 style={styles.startTitle}>{quizData?.title || 'Kuis'}</h2>
            <p style={styles.startSubject}>{quizData?.subject || 'Umum'}</p>
            
            {quizData?.useSchedule && (
              <div style={{...styles.quizStatusBadge, borderColor: statusColor, color: statusColor}}>
                {statusIcon} {statusText}
              </div>
            )}
          </div>

          <div style={styles.startInfo}>
            <div style={styles.startInfoItem}>
              <BookOpen size={18} color="#3b82f6" />
              <span>{quizData?.totalQuestions || 0} Soal</span>
            </div>
            <div style={styles.startInfoItem}>
              <Timer size={18} color="#f59e0b" />
              <span>{quizData?.timeLimit > 0 ? `${quizData.timeLimit} Menit` : 'Tanpa Batas'}</span>
            </div>
            <div style={styles.startInfoItem}>
              <Award size={18} color="#8b5cf6" />
              <span>Tingkat {quizData?.difficulty || 'Sedang'}</span>
            </div>
            <div style={styles.startInfoItem}>
              <Shield size={18} color="#10b981" />
              <span>Maks {quizData?.maxAttempts || 1}x</span>
            </div>
            {attemptCount > 0 && (
              <div style={{...styles.startInfoItem, background: '#fef3c7', borderColor: '#f59e0b'}}>
                <AlertCircle size={18} color="#f59e0b" />
                <span>Sudah {attemptCount} kali dikerjakan</span>
              </div>
            )}
          </div>

          <div style={styles.startRules}>
            <h4 style={styles.rulesTitle}>📋 Aturan Pengerjaan:</h4>
            <ul style={styles.rulesList}>
              <li>Baca soal dengan teliti sebelum menjawab</li>
              <li>Pilih jawaban yang paling benar</li>
              {quizData?.timeLimit > 0 && (
                <li>⏰ Waktu pengerjaan: {quizData.timeLimit} menit</li>
              )}
              {quizData?.maxAttempts > 1 ? (
                <li>🔄 Bisa dikerjakan {quizData.maxAttempts} kali</li>
              ) : (
                <li>🔒 Hanya bisa dikerjakan 1 kali</li>
              )}
              <li>📖 Setelah selesai, Anda bisa melihat jawaban & pembahasan</li>
              <li>🚩 Tandai soal yang ragu-ragu dengan tombol bendera</li>
              {quizData?.randomOrder && <li>🎲 Soal diacak untuk setiap siswa</li>}
            </ul>
          </div>

          {quizData?.antiCheatEnabled && (
            <div style={{
              background: '#fef2f2',
              border: '1.5px solid #fca5a5',
              borderRadius: 12,
              padding: '12px 14px',
              marginBottom: 18,
              fontSize: 12,
              color: '#991b1b',
              lineHeight: 1.6
            }}>
              <div style={{ fontWeight: 800, marginBottom: 4 }}>🛡️ MODE UJIAN TERKUNCI AKTIF</div>
              Layar akan dikunci penuh selama mengerjakan. Kamu <b>tidak dapat keluar, kembali ke menu, menyalin soal, atau pindah aplikasi</b> sebelum menekan <b>Kirim Jawaban</b>. Setiap upaya keluar tercatat otomatis untuk tentor.
            </div>
          )}

          <div style={styles.startFooter}>
            <button onClick={handleBack} style={styles.btnCancel}>Batal</button>
            <button 
              onClick={handleStartQuiz} 
              style={{
                ...styles.btnStart,
                opacity: quizData?.useSchedule && new Date() > new Date(quizData.quizCloseDate) ? 0.5 : 1,
                cursor: quizData?.useSchedule && new Date() > new Date(quizData.quizCloseDate) ? 'not-allowed' : 'pointer'
              }}
              disabled={quizData?.useSchedule && new Date() > new Date(quizData.quizCloseDate)}
            >
              <Zap size={16} /> Mulai Kuis
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // RENDER - QUIZ ACTIVE
  // ============================================================
  const currentQuestion = questions[currentIndex];
  if (!currentQuestion) {
    return (
      <div style={styles.errorContainer}>
        <AlertCircle size={48} color="#ef4444" />
        <h2 style={styles.errorTitle}>⚠️ Soal tidak ditemukan</h2>
        <button onClick={handleBack} style={styles.backButton}>
          <ArrowLeft size={16} /> Kembali
        </button>
      </div>
    );
  }
  const progress = getProgress();
  const isLastQuestion = currentIndex === questions.length - 1;
  const isFirstQuestion = currentIndex === 0;
  const _questionStatus = getQuestionStatus(currentQuestion.id);

  // 🔥 TIPE IKON
  const _typeIcons = {
    multiple: <CheckCircle size={14} />,
    truefalse: <Table size={14} />,
    multiselect: <CheckSquare size={14} />,
    reading: <AlignLeft size={14} />,
    shortanswer: <Hash size={14} />,
    causeeffect: <Grid size={14} />,
    matching: <Grid size={14} />
  };

  const _typeLabels = {
    multiple: 'Pilihan Ganda',
    truefalse: 'Benar/Salah',
    multiselect: 'Pilih > 1',
    reading: 'Membaca Teks',
    shortanswer: 'Isian Singkat',
    causeeffect: 'Sebab Akibat',
    matching: 'Menjodohkan'
  };

  const isExamLocked = Boolean(quizData?.antiCheatEnabled && quizStarted && !hasExistingAnswer);

  return (
    <div
      ref={examScrollRef}
      style={isExamLocked ? {
        position: 'fixed',
        inset: 0,
        zIndex: 2400,
        background: '#f8fafc',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      } : undefined}
    >
    <div className="quiz-math-scope" style={{ ...styles.container, padding: _isMobile ? '10px 8px 120px' : '16px 16px 120px', boxSizing: 'border-box', overflowX: 'hidden' }}>
      <style>{`
        .quiz-math-scope, .quiz-math-scope * { box-sizing: border-box; }
        .quiz-math-scope .katex-display { overflow-x: auto; overflow-y: hidden; max-width: 100%; padding: 4px 0; margin: 6px 0; }
        .quiz-math-scope .katex { font-size: 1em; max-width: 100%; }
        .quiz-math-scope .katex-html { white-space: normal; }
        .quiz-math-scope img { max-width: 100%; height: auto; }
      `}</style>

      {/* 🔥 MODAL PERINGATAN KECURANGAN */}
      {showCheatWarning && (() => {
        const pelanggaranTerakhir = cheatViolations[cheatViolations.length - 1];
        const soalTerjemahan = pelanggaranTerakhir?.type === 'halaman_diterjemahkan_otomatis';
        const labelPelanggaran = {
          pindah_tab_atau_aplikasi: 'Terdeteksi berpindah tab atau aplikasi lain.',
          keluar_dari_jendela: 'Terdeteksi keluar dari jendela ujian.',
          keluar_fullscreen: 'Terdeteksi keluar dari layar penuh Mode Ujian.',
          mencoba_keluar_tombol_kembali: 'Tombol kembali dikunci selama Mode Ujian berlangsung.',
          mencoba_menyalin_soal: 'Menyalin teks soal tidak diperbolehkan saat Mode Ujian.',
          mencoba_shortcut_terlarang: 'Shortcut keyboard tersebut diblokir selama Mode Ujian.',
        }[pelanggaranTerakhir?.type] || 'Terdeteksi aktivitas keluar dari halaman ujian.';

        return (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.85)', zIndex: 5000,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
          backdropFilter: 'blur(6px)',
        }}>
          <div style={{ background: 'white', borderRadius: 16, padding: 24, maxWidth: 380, width: '100%', textAlign: 'center', boxShadow: '0 20px 50px rgba(0,0,0,0.35)' }}>
            <AlertCircle size={42} color="#ef4444" style={{ marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 800, color: '#1e293b' }}>
              {soalTerjemahan ? '🌐 Terjemahan Otomatis Terdeteksi!' : '🛡️ Mode Ujian Terkunci!'}
            </h3>
            {soalTerjemahan ? (
              <div style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6, margin: '0 0 16px', textAlign: 'left' }}>
                <p style={{ margin: '0 0 10px' }}>
                  Halaman ini sedang diterjemahkan otomatis oleh browser. Untuk soal Bahasa Inggris, ini <b>tidak diperbolehkan</b> dan sudah tercatat untuk gurumu.
                </p>
                <p style={{ margin: '0 0 6px', fontWeight: 700, color: '#1e293b' }}>Cara mematikannya:</p>
                <ol style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Cari ikon terjemahan di bagian atas browser (biasanya berbentuk huruf <b>文</b> atau <b>G</b>)</li>
                  <li>Ketuk ikon itu, lalu pilih <b>"Tampilkan halaman asli"</b></li>
                  <li><b>Jangan</b> me-refresh halaman — jawabanmu tetap aman</li>
                </ol>
              </div>
            ) : (
              <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.6, margin: '0 0 16px' }}>
                {labelPelanggaran}
                <br />
                Pelanggaran tercatat ke-<b>{cheatViolations.length}</b> dan akan tampil di laporan tentor. Selesaikan dan kirim jawaban terlebih dahulu sebelum keluar.
              </p>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12 }}>
              <button
                onClick={() => {
                  setShowCheatWarning(false);
                  enterExamFullscreen();
                }}
                style={{
                  width: '100%',
                  background: 'linear-gradient(135deg, #673ab7, #7c3aed)',
                  color: 'white',
                  border: 'none',
                  padding: '12px 20px',
                  borderRadius: 10,
                  fontWeight: 800,
                  fontSize: 13,
                  cursor: 'pointer'
                }}
              >
                🔒 Kembali ke Layar Penuh & Lanjutkan
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* HEADER */}
      <div style={styles.quizHeader}>
        <div style={styles.quizHeaderLeft}>
          {isExamLocked ? (
            <div
              title="Mode Ujian terkunci sampai jawaban dikirim"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '6px 10px',
                borderRadius: 8,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#dc2626',
                fontSize: 11,
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              <Lock size={13} /> UJIAN
            </div>
          ) : (
            <button onClick={() => {
              if (window.confirm('Yakin keluar? Jawaban akan hilang.')) {
                handleBack();
              }
            }} style={styles.quizBackBtn}>
              <ArrowLeft size={16} />
            </button>
          )}
          <div>
            <h3 style={styles.quizTitle}>{quizData?.title}</h3>
            <span style={styles.quizSubject}>{quizData?.subject}</span>
          </div>
        </div>
        <div style={styles.quizHeaderRight}>
          {quizData?.timeLimit > 0 && (
            <div style={styles.timerBox(timeLeft < 60)}>
              <Timer size={16} />
              <span style={styles.timerText}>{formatTime(timeLeft)}</span>
            </div>
          )}
          <div style={styles.progressBox}>
            <span style={styles.progressText}>{getAnsweredCount()}/{questions.length}</span>
          </div>
          {/* 🔥 BARU: tombol daftar soal (menggantikan deretan titik nomor
              soal yang dulu selalu tampil di atas -- bisa overflow/gak
              semua kelihatan kalau soal banyak). Sekarang daftar lengkap
              dibuka lewat panel terpisah yang bisa discroll. */}
          <button onClick={() => setShowQuestionList(true)} style={styles.btnQuestionList} title="Daftar Soal">
            <List size={16} />
          </button>
        </div>
      </div>

      {/* PROGRESS BAR */}
      <div style={styles.progressBarContainer}>
        <div style={{...styles.progressBar, width: `${progress}%`}} />
      </div>

      {/* BANNER JIKA KONEKSI PUTUS SAAT KIRIM */}
      {submitError && (
        <div style={{
          background: '#fef2f2',
          border: '1.5px solid #fca5a5',
          borderRadius: 12,
          padding: '12px 14px',
          marginBottom: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap'
        }}>
          <div style={{ fontSize: 12, color: '#991b1b', fontWeight: 600, flex: 1, minWidth: 200 }}>
            ⚠️ {submitError}
          </div>
          <button
            type="button"
            onClick={() => handleSubmitQuiz(false)}
            disabled={isSubmitted}
            style={{
              background: '#dc2626',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 700,
              cursor: isSubmitted ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            <RefreshCw size={14} /> {isSubmitted ? 'Mengirim...' : 'Kirim Ulang Jawaban'}
          </button>
        </div>
      )}

      {/* 🔥 PANEL DAFTAR SOAL -- dibuka lewat tombol ☰ di header. Isinya
          nomor soal + statusnya (terjawab/ragu-ragu/belum), bisa discroll
          penuh jadi semua soal PASTI kelihatan, gak kayak deretan titik
          lama yang bisa kepotong. */}
      {showQuestionList && (
        <div style={styles.qlOverlay} onClick={() => setShowQuestionList(false)}>
          <div style={styles.qlPanel} onClick={e => e.stopPropagation()}>
            <div style={styles.qlHeader}>
              <h4 style={styles.qlTitle}>📋 Daftar Soal</h4>
              <button onClick={() => setShowQuestionList(false)} style={styles.qlCloseBtn}><X size={18} /></button>
            </div>
            <div style={styles.qlLegend}>
              <span><span style={{...styles.qlDot, background:'#10b981'}}/> Terjawab</span>
              <span><span style={{...styles.qlDot, background:'#f59e0b'}}/> Ragu-ragu</span>
              <span><span style={{...styles.qlDot, background:'#e2e8f0'}}/> Belum</span>
            </div>
            <div style={styles.qlGrid}>
              {questions.map((q, idx) => {
                const status = getQuestionStatus(q.id);
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={`${q.id}-${idx}`}
                    type="button"
                    onClick={() => { goToQuestion(idx); setShowQuestionList(false); }}
                    style={styles.qlItem(status, isActive)}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div style={styles.qlFooterInfo}>
              {getAnsweredCount()} dari {questions.length} soal terjawab
            </div>
            <button
              type="button"
              disabled={isSubmitted}
              onClick={() => { setShowQuestionList(false); setShowConfirm(true); }}
              style={{
                marginTop: 12,
                width: '100%',
                padding: '12px 16px',
                borderRadius: 10,
                border: 'none',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: 'white',
                fontWeight: 800,
                fontSize: 13,
                cursor: isSubmitted ? 'wait' : 'pointer',
                opacity: isSubmitted ? 0.65 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                boxShadow: '0 4px 12px rgba(16,185,129,0.3)'
              }}
            >
              <Send size={15} /> {isSubmitted ? 'Menyimpan...' : 'Kirim Jawaban Sekarang'}
            </button>
          </div>
        </div>
      )}

      {/* QUESTION */}
      <div key={currentQuestion.id} style={styles.questionCard}>
        {/* 🔥 Header kartu soal dibersihkan -- sekarang cuma nomor soal
            + tombol ragu-ragu, sesuai permintaan tampilan yang lebih
            bersih (badge status & tipe soal dipindah ke panel Daftar
            Soal, gak perlu nempel terus di tiap kartu). */}
        <div style={styles.questionNumber}>
          <span style={styles.questionNumText}>Soal {currentIndex + 1} dari {questions.length}</span>
          <button 
            onClick={() => handleFlagQuestion(currentQuestion.id)}
            style={{
              background: flaggedQuestions[currentQuestion.id] ? '#fef3c7' : '#f1f5f9',
              border: flaggedQuestions[currentQuestion.id] ? '1px solid #f59e0b' : '1px solid #e2e8f0',
              borderRadius: 6,
              padding: '4px 10px',
              cursor: isSubmitted || hasExistingAnswer ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 11,
              fontWeight: 600,
              color: flaggedQuestions[currentQuestion.id] ? '#b45309' : '#64748b',
              opacity: isSubmitted || hasExistingAnswer ? 0.6 : 1
            }}
            disabled={isSubmitted || hasExistingAnswer}
          >
            <Flag size={14} /> {flaggedQuestions[currentQuestion.id] ? 'Ragu-ragu ✓' : 'Tandai Ragu-ragu'}
          </button>
        </div>

        {/* Teks Bacaan (untuk tipe reading) */}
        {currentQuestion.type === 'reading' && currentQuestion.readingText && (
          <div style={styles.readingText}>
            <h4 style={styles.readingTitle}>📖 Teks Bacaan</h4>
            <div style={styles.readingContent}>{renderMath(currentQuestion.readingText)}</div>
          </div>
        )}

        {/* Soal & Gambar (posisi gambar otomatis mengikuti konteks: di atas soal atau di antara pengantar & "gambar di atas") */}
        {(() => {
          const { before: qBefore, after: qAfter } = currentQuestion.questionImage
            ? splitTextForImagePlacement(currentQuestion.question)
            : { before: '', after: currentQuestion.question };
          return (
            <>
              {qBefore && <h3 style={styles.questionText}>{renderMath(qBefore)}</h3>}
              {currentQuestion.questionImage && (
                <div style={styles.questionImage}>
                  <img src={currentQuestion.questionImage} alt="Soal" style={{ maxWidth: '100%', maxHeight: 300, objectFit: 'contain' }} />
                </div>
              )}
              {qAfter && <h3 style={styles.questionText}>{renderMath(qAfter)}</h3>}
            </>
          );
        })()}

        {/* Opsi Jawaban */}
        {renderQuestionOptions(currentQuestion)}
      </div>

      {/* 🔥 NAVIGASI BAWAH -- DIBUAT ULANG: sebelumnya tombol "Kirim
          Jawaban" SELALU tampil di bawah SETIAP soal (bukan cuma di soal
          terakhir), duduk persis di posisi yang biasanya dipakai tombol
          "Selanjutnya" di UI kuis pada umumnya -- makanya banyak siswa
          kepencet, ngira itu tombol lanjut ke soal berikutnya, padahal
          langsung mengirim jawaban. Sekarang: tombol utama di bawah
          adalah "Soal Selanjutnya" (biru) untuk semua soal KECUALI soal
          terakhir, dan baru di soal PALING TERAKHIR tombolnya berubah
          jadi "Kirim Jawaban" (hijau, beda warna jelas) -- gak akan
          ketemu di posisi yang sama dengan tombol next sebelumnya. */}
      <div style={styles.bottomNav}>
        <button
          onClick={() => goToQuestion(currentIndex - 1)}
          disabled={isFirstQuestion}
          style={styles.btnPrev(isFirstQuestion)}
        >
          <ChevronLeft size={16} /> Sebelumnya
        </button>
        {isLastQuestion ? (
          <button
            onClick={() => setShowConfirm(true)}
            disabled={isSubmitted}
            style={{
              ...styles.btnSubmitFinal,
              opacity: isSubmitted ? 0.65 : 1,
              cursor: isSubmitted ? 'wait' : 'pointer'
            }}
          >
            <Send size={16} /> {isSubmitted ? 'Menyimpan...' : 'Kirim Jawaban'}
          </button>
        ) : (
          <button onClick={() => goToQuestion(currentIndex + 1)} style={styles.btnNext}>
            Soal Selanjutnya <ChevronRight size={16} />
          </button>
        )}
      </div>

      {/* CONFIRM MODAL */}
      {showConfirm && (() => {
        const answeredCount = getAnsweredCount();
        const unansweredCount = questions.length - answeredCount;
        const flaggedCount = getFlaggedCount();
        return (
          <div style={styles.modalOverlay}>
            <div style={styles.modalCard}>
              <div style={styles.modalIcon}>📤</div>
              <h3 style={styles.modalTitle}>Kirim Jawaban?</h3>
              <p style={styles.modalDesc}>
                Anda telah menjawab <b>{answeredCount}</b> dari <b>{questions.length}</b> soal.
                {unansweredCount > 0 && (
                  <span style={{ color: '#ef4444', display: 'block', marginTop: 6, fontWeight: 600 }}>
                    ⚠️ Masih ada {unansweredCount} soal belum dijawab
                  </span>
                )}
                {flaggedCount > 0 && (
                  <span style={{ color: '#d97706', display: 'block', marginTop: 6, fontWeight: 600 }}>
                    🚩 Masih ada {flaggedCount} soal ditandai ragu-ragu
                  </span>
                )}
              </p>
              {(unansweredCount > 0 || flaggedCount > 0) && (
                <button
                  type="button"
                  onClick={() => { setShowConfirm(false); setShowQuestionList(true); }}
                  style={{
                    marginBottom: 14,
                    padding: '7px 14px',
                    background: '#fffbeb',
                    color: '#b45309',
                    border: '1px solid #fcd34d',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  📋 Cek Daftar Soal Dulu
                </button>
              )}
              <div style={styles.modalActions}>
                <button onClick={() => setShowConfirm(false)} disabled={isSubmitted} style={styles.modalCancel}>Batal</button>
                <button
                  onClick={() => handleSubmitQuiz(false)}
                  disabled={isSubmitted}
                  style={{ ...styles.modalSubmit, opacity: isSubmitted ? 0.65 : 1, cursor: isSubmitted ? 'wait' : 'pointer' }}
                >
                  {isSubmitted ? 'Menyimpan...' : 'Kirim Jawaban'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
    </div>
  );
};

// ============================================================
// STYLES
// ============================================================
const styles = {
  container: {
    maxWidth: 800,
    margin: '0 auto',
    padding: '16px',
    minHeight: '100vh',
    background: '#f8fafc',
    paddingBottom: 120, // 🔥 ruang lega buat bottom nav di HP/laptop (portrait & landscape)
  },

  loadingContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '60vh',
    gap: 16
  },
  spinner: {
    width: 40,
    height: 40,
    border: '4px solid #e2e8f0',
    borderTop: '4px solid #673ab7',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite'
  },

  errorContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '60vh',
    gap: 16,
    textAlign: 'center',
    padding: 20
  },
  errorTitle: { fontSize: 20, color: '#1e293b', fontWeight: 700 },
  backButton: {
    background: '#f1f5f9',
    border: 'none',
    padding: '10px 20px',
    borderRadius: 10,
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: 13,
    display: 'flex',
    alignItems: 'center',
    gap: 6
  },

  // START CARD
  startCard: {
    background: 'white',
    borderRadius: 20,
    padding: '32px',
    boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
    border: '1px solid #f1f5f9'
  },
  startHeader: { textAlign: 'center', marginBottom: 24 },
  startIcon: { fontSize: 48, marginBottom: 8 },
  startTitle: { fontSize: 24, fontWeight: 900, color: '#1e293b', margin: 0 },
  startSubject: { fontSize: 14, color: '#64748b', marginTop: 4 },
  
  quizStatusBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 14px',
    borderRadius: 20,
    border: '2px solid',
    fontSize: 12,
    fontWeight: 700,
    marginTop: 8
  },

  startInfo: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
    gap: 8,
    marginBottom: 20
  },
  startInfoItem: {
    background: '#f8fafc',
    padding: '10px 14px',
    borderRadius: 10,
    border: '1px solid #e2e8f0',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 13,
    fontWeight: 600,
    color: '#1e293b'
  },

  startRules: {
    background: '#f8fafc',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    border: '1px solid #e2e8f0'
  },
  rulesTitle: { fontSize: 14, fontWeight: 700, color: '#1e293b', margin: '0 0 8px' },
  rulesList: { listStyle: 'none', padding: 0, margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.8 },

  startFooter: { display: 'flex', gap: 10, justifyContent: 'flex-end' },
  btnCancel: {
    padding: '10px 24px',
    background: '#f1f5f9',
    border: 'none',
    borderRadius: 10,
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: 13,
    color: '#64748b'
  },
  btnStart: {
    padding: '10px 32px',
    background: 'linear-gradient(135deg, #673ab7, #8b5cf6)',
    color: 'white',
    border: 'none',
    borderRadius: 10,
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 13,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    boxShadow: '0 4px 12px rgba(103,58,183,0.3)'
  },

  // QUIZ ACTIVE
  quizHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 16px',
    background: 'white',
    borderRadius: 12,
    border: '1px solid #e2e8f0',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 8
  },
  quizHeaderLeft: { display: 'flex', alignItems: 'center', gap: 10 },
  quizBackBtn: {
    background: '#f1f5f9',
    border: 'none',
    padding: '6px 10px',
    borderRadius: 8,
    cursor: 'pointer'
  },
  quizTitle: { margin: 0, fontSize: 16, fontWeight: 700, color: '#1e293b' },
  quizSubject: { fontSize: 11, color: '#94a3b8' },

  quizHeaderRight: { display: 'flex', gap: 8, alignItems: 'center' },
  timerBox: (warning) => ({
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '6px 12px',
    borderRadius: 8,
    background: warning ? '#fee2e2' : '#f1f5f9',
    color: warning ? '#ef4444' : '#64748b',
    fontWeight: 700,
    fontSize: 13
  }),
  timerText: { fontFamily: 'monospace', fontWeight: 900 },
  progressBox: {
    padding: '6px 12px',
    borderRadius: 8,
    background: '#eef2ff',
    color: '#3b82f6',
    fontWeight: 700,
    fontSize: 12
  },
  // 🔥 BARU: tombol ☰ pembuka panel daftar soal
  btnQuestionList: {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: '#f1f5f9', border: 'none', borderRadius: 8,
    padding: '8px 10px', cursor: 'pointer', color: '#475569',
  },

  progressBarContainer: {
    width: '100%',
    height: 4,
    background: '#e2e8f0',
    borderRadius: 2,
    marginBottom: 16,
    overflow: 'hidden'
  },
  progressBar: {
    height: '100%',
    background: 'linear-gradient(90deg, #673ab7, #8b5cf6)',
    borderRadius: 2,
    transition: 'width 0.3s ease'
  },

  // 🔥 PANEL DAFTAR SOAL
  qlOverlay: {
    position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 4000,
    display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
  },
  qlPanel: {
    background: 'white', borderRadius: '20px 20px 0 0', width: '100%', maxWidth: 480,
    maxHeight: '75vh', padding: 20, display: 'flex', flexDirection: 'column',
    boxShadow: '0 -10px 40px rgba(0,0,0,0.2)',
  },
  qlHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  qlTitle: { margin: 0, fontSize: 15, fontWeight: 800, color: '#1e293b' },
  qlCloseBtn: { background: '#f1f5f9', border: 'none', borderRadius: 8, padding: 6, cursor: 'pointer' },
  qlLegend: { display: 'flex', gap: 14, fontSize: 11, color: '#64748b', marginBottom: 14, flexWrap: 'wrap' },
  qlDot: { display: 'inline-block', width: 8, height: 8, borderRadius: '50%', marginRight: 4 },
  qlGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(42px, 1fr))', gap: 8,
    overflowY: 'auto', paddingRight: 4,
  },
  qlItem: (status, active) => ({
    aspectRatio: '1', minHeight: 40, borderRadius: 10,
    border: active ? '2px solid #673ab7' : '1px solid #e2e8f0',
    background: status === 'answered' ? '#10b981' : status === 'flagged' ? '#f59e0b' : 'white',
    color: status === 'answered' || status === 'flagged' ? 'white' : active ? '#673ab7' : '#64748b',
    fontWeight: active ? 900 : 600, fontSize: 13, cursor: 'pointer',
  }),
  qlFooterInfo: { marginTop: 14, textAlign: 'center', fontSize: 12, color: '#94a3b8', fontWeight: 600 },

  questionCard: {
    background: 'white',
    borderRadius: 14,
    padding: '20px 24px',
    border: '1px solid #e2e8f0',
    marginBottom: 12
  },
  questionNumber: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8
  },
  questionNumText: { fontSize: 12, fontWeight: 600, color: '#64748b' },

  questionImage: {
    marginBottom: 12,
    borderRadius: 8,
    overflow: 'hidden',
    maxHeight: 300,
    display: 'flex',
    justifyContent: 'center',
    background: '#f8fafc'
  },
  questionText: {
    fontSize: 17,
    fontWeight: 700,
    color: '#1e293b',
    margin: '0 0 16px',
    lineHeight: 1.6,
    overflowWrap: 'anywhere',
    wordBreak: 'break-word',
    maxWidth: '100%'
  },

  // READING TEXT
  readingText: {
    background: '#f8fafc',
    padding: 16,
    borderRadius: 8,
    border: '1px solid #e2e8f0',
    marginBottom: 16,
    maxHeight: 200,
    overflowY: 'auto'
  },
  readingTitle: {
    fontSize: 12,
    fontWeight: 700,
    color: '#64748b',
    margin: '0 0 8px'
  },
  readingContent: {
    fontSize: 13,
    lineHeight: 1.7,
    color: '#1e293b',
    whiteSpace: 'pre-wrap'
  },

  // 🔥 BOTTOM NAV BARU
  bottomNav: {
    position: 'fixed',
    bottom: 0, left: 0, right: 0,
    background: 'white',
    borderTop: '1px solid #e2e8f0',
    padding: '12px 16px calc(12px + env(safe-area-inset-bottom, 0px))',
    display: 'flex',
    gap: 10,
    justifyContent: 'space-between',
    zIndex: 2500, // 🔥 selalu di atas BottomNavSiswa (1200) supaya Kirim Jawaban tidak pernah ketutup
    boxShadow: '0 -4px 16px rgba(0,0,0,0.08)',
  },
  btnPrev: (disabled) => ({
    padding: '12px 18px',
    borderRadius: 10,
    border: '1px solid #e2e8f0',
    background: disabled ? '#f8fafc' : 'white',
    color: disabled ? '#cbd5e1' : '#475569',
    fontWeight: 700,
    fontSize: 13,
    cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'flex', alignItems: 'center', gap: 6,
  }),
  btnNext: {
    flex: 1,
    padding: '12px 18px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #673ab7, #8b5cf6)',
    color: 'white',
    fontWeight: 700,
    fontSize: 13,
    cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  btnSubmitFinal: {
    flex: 1,
    padding: '12px 18px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #10b981, #059669)',
    color: 'white',
    fontWeight: 800,
    fontSize: 14,
    cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    boxShadow: '0 4px 14px rgba(16,185,129,0.35)',
  },

  // MODAL CONFIRM
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    padding: 20,
    backdropFilter: 'blur(4px)'
  },
  modalCard: {
    background: 'white',
    borderRadius: 16,
    padding: '28px 32px',
    maxWidth: 400,
    width: '100%',
    textAlign: 'center'
  },
  modalIcon: { fontSize: 40, marginBottom: 8 },
  modalTitle: { fontSize: 18, fontWeight: 800, color: '#1e293b', margin: '0 0 8px' },
  modalDesc: { fontSize: 13, color: '#64748b', margin: '0 0 16px' },
  modalActions: { display: 'flex', gap: 8, justifyContent: 'center' },
  modalCancel: {
    padding: '8px 20px',
    background: '#f1f5f9',
    border: 'none',
    borderRadius: 8,
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: 12,
    color: '#64748b'
  },
  modalSubmit: {
    padding: '8px 24px',
    background: 'linear-gradient(135deg, #673ab7, #8b5cf6)',
    color: 'white',
    border: 'none',
    borderRadius: 8,
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 12
  },

  // ============================================================
  // RESULT & PREVIEW STYLES
  // ============================================================
  resultCard: {
    background: 'white',
    borderRadius: 20,
    padding: '32px',
    boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
    border: '1px solid #f1f5f9'
  },
  resultHeader: { textAlign: 'center', marginBottom: 24 },
  resultIcon: (passed) => ({
    width: 72,
    height: 72,
    borderRadius: '50%',
    background: passed ? 'linear-gradient(135deg, #10b981, #059669)' : 'linear-gradient(135deg, #f59e0b, #d97706)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    margin: '0 auto 12px'
  }),
  resultTitle: (passed) => ({
    fontSize: 24,
    fontWeight: 900,
    color: passed ? '#065f46' : '#92400e',
    margin: 0
  }),
  resultSubtitle: { fontSize: 14, color: '#64748b', marginTop: 4 },

  resultScore: {
    display: 'flex',
    alignItems: 'center',
    gap: 24,
    justifyContent: 'center',
    padding: '20px',
    background: '#f8fafc',
    borderRadius: 12,
    marginBottom: 20,
    flexWrap: 'wrap'
  },
  scoreCircle: {
    width: 100,
    height: 100,
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #673ab7, #8b5cf6)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'white'
  },
  scoreValue: { fontSize: 32, fontWeight: 900 },
  scoreLabel: { fontSize: 10, fontWeight: 600, opacity: 0.8 },

  scoreDetails: { display: 'flex', flexDirection: 'column', gap: 4 },
  scoreDetailItem: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 13,
    color: '#1e293b'
  },

  // 🔥 TOMBOL LIHAT JAWABAN
  actionButtons: {
    display: 'flex',
    gap: 10,
    justifyContent: 'center',
    marginBottom: 16
  },
  btnToggleAnswers: {
    padding: '10px 24px',
    background: '#eef2ff',
    color: '#4338ca',
    border: '2px solid #4338ca',
    borderRadius: 10,
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 13,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    transition: '0.2s'
  },

  // 🔥 DAFTAR JAWABAN
  allAnswersSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTop: '2px solid #e2e8f0'
  },
  answersTitle: {
    fontSize: 16,
    fontWeight: 800,
    color: '#1e293b',
    margin: '0 0 16px'
  },
  
  answerItem: (isCorrect) => ({
    padding: '16px',
    marginBottom: 14,
    borderRadius: 14,
    border: '1px solid #e2e8f0',
    borderLeft: `4px solid ${isCorrect ? '#10b981' : '#ef4444'}`,
    background: 'white',
    boxShadow: '0 2px 8px rgba(15,23,42,0.04)',
    maxWidth: '100%',
    overflow: 'hidden',
    transition: '0.2s'
  }),
  
  answerHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
    paddingBottom: 8,
    borderBottom: '1px solid #f1f5f9'
  },
  answerNumber: { fontSize: 12, fontWeight: 700, color: '#64748b' },
  answerStatus: (isCorrect) => ({
    fontSize: 12,
    fontWeight: 700,
    color: isCorrect ? '#10b981' : '#ef4444'
  }),
  
  answerQuestion: {
    fontSize: 15,
    fontWeight: 700,
    color: '#1e293b',
    marginBottom: 12,
    lineHeight: 1.6,
    overflowWrap: 'anywhere',
    wordBreak: 'break-word',
    maxWidth: '100%'
  },
  
  answerOptions: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    marginBottom: 10
  },
  
  optionRow: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 10,
    padding: '10px 12px',
    borderRadius: 8,
    fontSize: 13,
    lineHeight: 1.5,
    maxWidth: '100%'
  },
  optionLabel: { fontWeight: 700, color: '#64748b' },
  
  answerUser: {
    fontSize: 12,
    color: '#475569',
    marginTop: 6,
    lineHeight: 1.5,
    overflowWrap: 'anywhere',
    wordBreak: 'break-word'
  },
  
  answerExplanation: {
    marginTop: 10,
    padding: '12px 14px',
    background: '#eef2ff',
    border: '1px solid #c7d2fe',
    borderRadius: 10,
    fontSize: 13,
    color: '#312e81',
    lineHeight: 1.65,
    overflowWrap: 'anywhere',
    wordBreak: 'break-word',
    maxWidth: '100%'
  },

  resultFooter: {
    display: 'flex',
    gap: 10,
    justifyContent: 'center',
    flexWrap: 'wrap',
    marginTop: 16
  },
  btnHome: {
    padding: '10px 24px',
    background: '#f1f5f9',
    border: 'none',
    borderRadius: 10,
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: 13,
    color: '#64748b'
  },
  btnRetry: {
    padding: '10px 24px',
    background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
    color: 'white',
    border: 'none',
    borderRadius: 10,
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 13,
    display: 'flex',
    alignItems: 'center',
    gap: 6
  }
};

export default StudentQuizView;