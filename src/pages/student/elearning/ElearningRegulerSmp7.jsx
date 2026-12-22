// src/pages/student/elearning/ElearningRegulerSmp7.jsx
// Tampilan E-Learning Reguler SMP Kelas 7 (Sisi Siswa) — Edisi Jalur Pendakian & 4 Mode Latihan
// Sesuai mockup terbaru:
//  - Hero Banner biru + Maskot Astronot + Kartu Level & XP ("Pejuang Belajar")
//  - Jalur Pendakian Belajar (Gunung Interaktif Horizontal dengan pemilih mapel & node Bab 1..N)
//  - Ruang Kerja Bab: Progress Ring + 4 Tab (Subbab & Latihan, Modul PDF HD, Evaluasi Bab, Latihan Berkala) + Tugas Kelas
//  - Mesin 4 Mode Latihan (Latihan Pemahaman 5 soal, Tantangan Subbab 10 soal, Evaluasi Bab 15 soal, Latihan Berkala 10 soal)
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../firebase';
import {
  BookOpen, Search, ArrowRight, CheckCircle2,
  FileQuestion, ChevronRight, ChevronDown, Sparkles, Compass, Triangle, Atom,
  Languages, Globe, Play, Zap, Award, RefreshCw, ClipboardCheck
} from 'lucide-react';
import {
  ELEARNING_SMP7_MAPEL,
  ELEARNING_SMP7_ALL_BABS,
  cocokMapelSmp7,
} from '../../../data/elearningRegulerSmp7Data';
import {
  ELEARNING_SMP8_MAPEL,
  ELEARNING_SMP8_ALL_BABS,
  cocokMapelSmp8,
} from '../../../data/elearningRegulerSmp8Data';
import {
  ELEARNING_SMP9_MAPEL,
  ELEARNING_SMP9_ALL_BABS,
  cocokMapelSmp9,
} from '../../../data/elearningRegulerSmp9Data';
import {
  ELEARNING_SMA10_MAPEL,
  ELEARNING_SMA10_ALL_BABS,
  cocokMapelSma10,
} from '../../../data/elearningRegulerSma10Data';
import {
  rakitPaketLatihanSmp7,
  hitungStatistikBankSoalSmp7,
  hitungSoalPerSubbabSmp7,
} from '../../../data/bankSoalSmp7Data';
import {
  rakitPaketLatihanSmp8,
  hitungStatistikBankSoalSmp8,
  hitungSoalPerSubbabSmp8,
} from '../../../data/bankSoalSmp8Data';
import {
  rakitPaketLatihanSmp9,
  hitungStatistikBankSoalSmp9,
  hitungSoalPerSubbabSmp9,
} from '../../../data/bankSoalSmp9Data';
import {
  rakitPaketLatihanSma10,
  hitungStatistikBankSoalSma10,
  hitungSoalPerSubbabSma10,
} from '../../../data/bankSoalSma10Data';
import PdfModulBabReader from './PdfModulBabReader';
import LatihanInteraktifSmp7 from './LatihanInteraktifSmp7';

// Aset visual WebP ultra-ringan hasil generate Gemini (total 35.7 KB, di-host di Supabase Storage)
const GEMINI_ASSETS = {
  heroBanner: 'https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/assets/elearning-smp7/hero-astronaut-gemilang.webp',
  mountainPath: 'https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/assets/elearning-smp7/mountain-path-bg.webp',
  mascotTrophy: 'https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/assets/elearning-smp7/mascot-trophy-badge.webp',
};

// Ikon ilustrasi mapel vektor ringan (0 KB jaringan, tajam di layar retina)
function MapelCustomIcon({ kode, size = 44 }) {
  if (kode === 'mtk') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="14" fill="#eff6ff" />
        <path d="M12 36L24 11L36 36H12Z" fill="#3b82f6" fillOpacity="0.18" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M19 32L24 21L29 32H19Z" fill="#ffffff" stroke="#2563eb" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="36" cy="14" r="3" fill="#facc15" />
        <path d="M15 36V33M20 36V34M25 36V33M30 36V34" stroke="#1d4ed8" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kode === 'ipa') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="14" fill="#ecfdf5" />
        <ellipse cx="24" cy="24" rx="14" ry="6" transform="rotate(30 24 24)" stroke="#059669" strokeWidth="2.2" />
        <ellipse cx="24" cy="24" rx="14" ry="6" transform="rotate(-30 24 24)" stroke="#10b981" strokeWidth="2.2" />
        <ellipse cx="24" cy="24" rx="14" ry="6" transform="rotate(90 24 24)" stroke="#34d399" strokeWidth="2.2" />
        <circle cx="24" cy="24" r="4.2" fill="#059669" />
        <circle cx="35" cy="15" r="2.3" fill="#f59e0b" />
      </svg>
    );
  }
  if (kode === 'bind') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="14" fill="#fff7ed" />
        <path d="M10 15.5C10 14.1 11.1 13 12.5 13H21C22.7 13 24 14.3 24 16V35C24 33.8 22.8 33 21.5 33H12.5C11.1 33 10 31.9 10 30.5V15.5Z" fill="#fdba74" fillOpacity="0.45" stroke="#ea580c" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M38 15.5C38 14.1 36.9 13 35.5 13H27C25.3 13 24 14.3 24 16V35C24 33.8 25.2 33 26.5 33H35.5C36.9 33 38 31.9 38 30.5V15.5Z" fill="#fed7aa" fillOpacity="0.65" stroke="#ea580c" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M14 19H20M14 23.5H20M28 19H34M28 23.5H34" stroke="#c2410c" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="36" cy="11" r="2.6" fill="#facc15" />
      </svg>
    );
  }
  if (kode === 'ips') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="14" fill="#f5f3ff" />
        <circle cx="24" cy="22" r="11" fill="#c4b5fd" fillOpacity="0.4" stroke="#7c3aed" strokeWidth="2.3" />
        <ellipse cx="24" cy="22" rx="5.2" ry="11" stroke="#7c3aed" strokeWidth="1.8" />
        <path d="M13.5 22H34.5M15.5 16.5H32.5M15.5 27.5H32.5" stroke="#7c3aed" strokeWidth="1.6" />
        <path d="M24 33V38M18 38H30" stroke="#6d28d9" strokeWidth="2.3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect width="48" height="48" rx="14" fill="#ecfeff" />
      <rect x="9" y="12" width="21" height="15" rx="6" fill="#67e8f9" fillOpacity="0.45" stroke="#0891b2" strokeWidth="2.2" />
      <path d="M14 27L12 32L18 27" fill="#67e8f9" stroke="#0891b2" strokeWidth="2" strokeLinejoin="round" />
      <rect x="21" y="21" width="18" height="13" rx="5.5" fill="#ffffff" stroke="#0e7490" strokeWidth="2.1" />
      <circle cx="26.5" cy="27.5" r="1.5" fill="#0891b2" />
      <circle cx="30" cy="27.5" r="1.5" fill="#0891b2" />
      <circle cx="33.5" cy="27.5" r="1.5" fill="#0891b2" />
      <path d="M15 19.5H24" stroke="#0e7490" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const MAPEL_ICONS = { Triangle, Atom, BookOpen, Languages, Globe };
const TODAY_KEY = () => new Date().toISOString().slice(0, 10);

function getLocalProgressKey(studentId) {
  return `gemilang_elearning_smp7_${studentId || 'guest'}`;
}
function loadLocalProgress(studentId) {
  try {
    const raw = localStorage.getItem(getLocalProgressKey(studentId));
    return raw ? JSON.parse(raw) : null;
  } catch (_e) {
    return null;
  }
}
function saveLocalProgress(studentId, data) {
  try {
    localStorage.setItem(getLocalProgressKey(studentId), JSON.stringify(data));
  } catch (_e) { /* noop */ }
}

const DEFAULT_PROGRESS = {
  xp: 0,
  babs: {},             // { [babId]: { completed, maxPage, totalPages, skorTerakhir, latihanSelesai } }
  riwayatSkor: [],      // [{ mode, babId, skor, ts }]
  soalSudahDikerjakan: [],
  activeDays: [],
  lastBabId: null,
};

function getLevelInfo(xp = 0) {
  const level = Math.floor(xp / 200) + 1;
  const minXp = (level - 1) * 200;
  const nextXp = level * 200;
  const pct = Math.min(100, Math.round(((xp - minXp) / 200) * 100));
  const gelar =
    level >= 5 ? 'Master Gemilang' :
    level >= 3 ? 'Pejuang Belajar' :
    level >= 2 ? 'Penjelajah Ilmu' : 'Bintang Pemula';
  return { level, xp, nextXp, pct, gelar };
}

export default function ElearningRegulerSmp7({
  kelas = 7,
  studentData = {},
  modules = [],
  quizSubmissions = {},
  onOpenTeacherItem,
  isMobile = false,
}) {
  const kelasNum = Number(kelas) === 10 ? 10 : (Number(kelas) === 9 ? 9 : (Number(kelas) === 8 ? 8 : 7));
  const jenjangLabel = kelasNum >= 10 ? 'SMA' : 'SMP';
  const MAPEL_LIST = kelasNum === 10 ? ELEARNING_SMA10_MAPEL : (kelasNum === 9 ? ELEARNING_SMP9_MAPEL : (kelasNum === 8 ? ELEARNING_SMP8_MAPEL : ELEARNING_SMP7_MAPEL));
  const ALL_BABS = kelasNum === 10 ? ELEARNING_SMA10_ALL_BABS : (kelasNum === 9 ? ELEARNING_SMP9_ALL_BABS : (kelasNum === 8 ? ELEARNING_SMP8_ALL_BABS : ELEARNING_SMP7_ALL_BABS));
  const cocokMapelFn = kelasNum === 10 ? cocokMapelSma10 : (kelasNum === 9 ? cocokMapelSmp9 : (kelasNum === 8 ? cocokMapelSmp8 : cocokMapelSmp7));
  const rakitPaketFn = kelasNum === 10 ? rakitPaketLatihanSma10 : (kelasNum === 9 ? rakitPaketLatihanSmp9 : (kelasNum === 8 ? rakitPaketLatihanSmp8 : rakitPaketLatihanSmp7));
  const hitungStatFn = kelasNum === 10 ? hitungStatistikBankSoalSma10 : (kelasNum === 9 ? hitungStatistikBankSoalSmp9 : (kelasNum === 8 ? hitungStatistikBankSoalSmp8 : hitungStatistikBankSoalSmp7));
  const hitungPerSubbabFn = kelasNum === 10 ? hitungSoalPerSubbabSma10 : (kelasNum === 9 ? hitungSoalPerSubbabSmp9 : (kelasNum === 8 ? hitungSoalPerSubbabSmp8 : hitungSoalPerSubbabSmp7));

  const studentId = studentData?.id || studentData?.nim || localStorage.getItem('studentId') || '';
  const location = useLocation();
  const deepLinkAppliedRef = useRef('');

  const [progress, setProgress] = useState(() => loadLocalProgress(studentId) || DEFAULT_PROGRESS);
  const [searchTerm, setSearchTerm] = useState('');
  const [showMapelDropdown, setShowMapelDropdown] = useState(false);
  const [activeMapelKode, setActiveMapelKode] = useState(MAPEL_LIST[0]?.kode || 'mtk');
  const [activeBabId, setActiveBabId] = useState(MAPEL_LIST[0]?.babs?.[0]?.babId || null);
  const [babTab, setBabTab] = useState('subbab'); // 'subbab' | 'pdf' | 'evaluasi' | 'berkala' | 'kelas'
  const [pdfJumpPage, setPdfJumpPage] = useState(1);
  const [activeSession, setActiveSession] = useState(null); // { mode, mapelKode, mapelNama, babId, babJudul, subbabHuruf, subbabLabel, soalList }
  const [toastMsg, setToastMsg] = useState('');

  // Daftar mapel sesuai enrolledSubjects siswa
  const visibleMapels = useMemo(() => {
    const enrolled = studentData?.enrolledSubjects || [];
    const filtered = MAPEL_LIST.filter((m) => cocokMapelFn(m, enrolled));
    return filtered.length > 0 ? filtered : MAPEL_LIST;
  }, [studentData?.enrolledSubjects, MAPEL_LIST, cocokMapelFn]);

  // Pastikan activeMapelKode & activeBabId valid terhadap visibleMapels
  useEffect(() => {
    if (!visibleMapels.some((m) => m.kode === activeMapelKode)) {
      const first = visibleMapels[0];
      if (first) {
        setActiveMapelKode(first.kode);
        setActiveBabId(first.babs[0]?.babId || null);
      }
    }
  }, [visibleMapels, activeMapelKode]);

  // Muat & gabungkan progres dari Firestore
  useEffect(() => {
    if (!studentId) return;
    let alive = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'progres_belajar_reguler', studentId));
        if (!alive) return;
        const local = loadLocalProgress(studentId) || DEFAULT_PROGRESS;
        const remote = snap.exists() ? snap.data() : DEFAULT_PROGRESS;
        const mergedDays = Array.from(new Set([
          ...(remote.activeDays || []),
          ...(local.activeDays || []),
          TODAY_KEY(),
        ])).slice(-60);
        const mergedBabs = { ...(remote.babs || {}), ...(local.babs || {}) };
        Object.keys(remote.babs || {}).forEach((k) => {
          if (remote.babs[k]?.completed) {
            mergedBabs[k] = {
              ...(mergedBabs[k] || {}),
              ...remote.babs[k],
              completed: true,
              maxPage: Math.max(remote.babs[k]?.maxPage || 0, local.babs?.[k]?.maxPage || 0),
            };
          }
        });
        const merged = {
          xp: Math.max(remote.xp || 0, local.xp || 0),
          babs: mergedBabs,
          riwayatSkor: (local.riwayatSkor?.length || 0) >= (remote.riwayatSkor?.length || 0)
            ? (local.riwayatSkor || [])
            : (remote.riwayatSkor || []),
          soalSudahDikerjakan: Array.from(new Set([
            ...(remote.soalSudahDikerjakan || []),
            ...(local.soalSudahDikerjakan || []),
          ])).slice(-300),
          activeDays: mergedDays,
          lastBabId: local.lastBabId || remote.lastBabId || null,
        };
        setProgress(merged);
        saveLocalProgress(studentId, merged);
        if (merged.lastBabId) {
          const found = ALL_BABS.find((b) => b.babId === merged.lastBabId);
          if (found && visibleMapels.some((m) => m.kode === found.mapelKode)) {
            setActiveMapelKode(found.mapelKode);
            setActiveBabId(found.babId);
          }
        }
      } catch (_e) { /* fallback localStorage */ }
    })();
    return () => { alive = false; };
  }, [studentId, visibleMapels, ALL_BABS]);

  const persistProgress = useCallback((updater) => {
    setProgress((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const activeDays = Array.from(new Set([...(next.activeDays || []), TODAY_KEY()])).slice(-60);
      const finalData = { ...next, activeDays };
      saveLocalProgress(studentId, finalData);
      if (studentId) {
        setDoc(
          doc(db, 'progres_belajar_reguler', studentId),
          { ...finalData, updatedAt: serverTimestamp(), kelas: studentData?.kelas || '7 SMP' },
          { merge: true }
        ).catch(() => {});
      }
      return finalData;
    });
  }, [studentId, studentData?.kelas]);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  }, []);

  const teacherItemsByMapel = useMemo(() => {
    const map = {};
    MAPEL_LIST.forEach((m) => { map[m.kode] = []; });
    (modules || []).forEach((item) => {
      const subj = String(item.subject || item.mapel || '').toLowerCase();
      const match = MAPEL_LIST.find((m) => m.matchKeys.some((k) => subj.includes(k)));
      if (match) map[match.kode].push(item);
    });
    return map;
  }, [modules, MAPEL_LIST]);

  const activeMapel = useMemo(
    () => visibleMapels.find((m) => m.kode === activeMapelKode) || visibleMapels[0],
    [visibleMapels, activeMapelKode]
  );

  const activeBab = useMemo(
    () => activeMapel?.babs?.find((b) => b.babId === activeBabId) || activeMapel?.babs?.[0] || null,
    [activeMapel, activeBabId]
  );

  const selectMapel = useCallback((kode, targetBabId = null) => {
    const m = visibleMapels.find((x) => x.kode === kode) || visibleMapels[0];
    if (!m) return;
    setActiveMapelKode(m.kode);
    setActiveBabId(targetBabId || m.babs[0]?.babId || null);
    setBabTab('subbab');
    setPdfJumpPage(1);
  }, [visibleMapels]);

  // Mulai sesi latihan interaktif (4 Mode)
  const startLatihan = useCallback(({ mode, mapel, bab, subbab = null }) => {
    const soalList = rakitPaketFn({
      mode,
      mapelKode: mapel.kode,
      babId: mode === 'berkala' ? null : bab?.babId,
      subbabHuruf: subbab?.huruf || null,
      riwayatPenguasaan: progress.babs,
      soalSudahDikerjakan: progress.soalSudahDikerjakan,
    });
    if (!soalList || soalList.length === 0) {
      setToastMsg('Bank soal interaktif untuk bab ini segera hadir. Yuk pelajari Modul PDF HD-nya dulu!');
      setTimeout(() => setToastMsg(''), 3500);
      if (bab?.pdfUrl) setBabTab('pdf');
      return;
    }
    setActiveSession({
      mode,
      mapelKode: mapel.kode,
      mapelNama: mapel.nama,
      babId: bab?.babId || null,
      babJudul: mode === 'berkala' ? 'Campuran Lintas Bab' : `Bab ${bab?.babNomor}: ${bab?.judulBab}`,
      subbabHuruf: subbab?.huruf || null,
      subbabLabel: subbab ? `Subbab ${subbab.huruf} · ${subbab.judul}` : '',
      soalList,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [progress.babs, progress.soalSudahDikerjakan, rakitPaketFn]);

  // Terapkan deep-link dari Dashboard (?mapel=...&bab=...&tab=...&mode=...)
  useEffect(() => {
    const qs = location.search || '';
    if (!qs || deepLinkAppliedRef.current === qs) return;
    const sp = new URLSearchParams(qs);
    const qMapel = sp.get('mapel');
    const qBab = sp.get('bab');
    const qTab = sp.get('tab');
    const qMode = sp.get('mode');
    if (!qMapel && !qBab && !qTab && !qMode) return;

    const targetMapel = visibleMapels.find((m) => m.kode === qMapel) || visibleMapels[0];
    if (!targetMapel) return;
    const targetBab = (qBab && targetMapel.babs.find((b) => b.babId === qBab)) || targetMapel.babs[0] || null;

    deepLinkAppliedRef.current = qs;
    setActiveMapelKode(targetMapel.kode);
    if (targetBab) setActiveBabId(targetBab.babId);
    if (qTab && ['subbab', 'pdf', 'evaluasi', 'berkala', 'kelas'].includes(qTab)) {
      setBabTab(qTab);
    }
    if (qMode && ['pemahaman', 'tantangan', 'evaluasi', 'berkala'].includes(qMode) && targetBab) {
      startLatihan({ mode: qMode, mapel: targetMapel, bab: targetBab });
    }
  }, [location.search, visibleMapels, startLatihan]);

  const handleCompleteSession = useCallback(({ mode, skor, xpEarned, soalIds }) => {
    const babId = activeSession?.babId;
    persistProgress((prev) => {
      const prevBab = babId ? (prev.babs?.[babId] || {}) : null;
      const nextBabs = babId ? {
        ...(prev.babs || {}),
        [babId]: {
          ...prevBab,
          skorTerakhir: skor,
          latihanSelesai: (prevBab.latihanSelesai || 0) + 1,
          completed: prevBab.completed || (mode === 'evaluasi' && skor >= 70),
          updatedAt: Date.now(),
        },
      } : (prev.babs || {});

      return {
        ...prev,
        xp: (prev.xp || 0) + xpEarned,
        babs: nextBabs,
        riwayatSkor: [...(prev.riwayatSkor || []), { mode, babId, skor, ts: Date.now() }].slice(-50),
        soalSudahDikerjakan: Array.from(new Set([...(prev.soalSudahDikerjakan || []), ...(soalIds || [])])).slice(-300),
        lastBabId: babId || prev.lastBabId,
      };
    });
    showToast(`🎉 +${xpEarned} XP diraih! Nilai: ${skor}`);
  }, [activeSession?.babId, persistProgress, showToast]);

  const handleMarkBabComplete = useCallback((bab) => {
    if (!bab || progress.babs?.[bab.babId]?.completed) return;
    persistProgress((prev) => ({
      ...prev,
      xp: (prev.xp || 0) + 20,
      lastBabId: bab.babId,
      babs: {
        ...(prev.babs || {}),
        [bab.babId]: {
          ...(prev.babs?.[bab.babId] || {}),
          completed: true,
          maxPage: bab.jumlahHalaman,
          totalPages: bab.jumlahHalaman,
          completedAt: Date.now(),
        },
      },
    }));
    showToast(`🎉 Bab ${bab.babNomor} tuntas (+20 XP)!`);
  }, [progress.babs, persistProgress, showToast]);

  const handlePdfPageChange = useCallback((page, total) => {
    if (!activeBab?.babId) return;
    persistProgress((prev) => {
      const prevBab = prev.babs?.[activeBab.babId] || {};
      const nextMax = Math.max(prevBab.maxPage || 0, page);
      if (nextMax === prevBab.maxPage && total === prevBab.totalPages) return prev;
      return {
        ...prev,
        lastBabId: activeBab.babId,
        babs: {
          ...(prev.babs || {}),
          [activeBab.babId]: { ...prevBab, maxPage: nextMax, totalPages: total, updatedAt: Date.now() },
        },
      };
    });
  }, [activeBab?.babId, persistProgress]);

  // Statistik KPI
  const summaryStats = useMemo(() => {
    const allBabs = visibleMapels.flatMap((m) => m.babs);
    const completedBabs = allBabs.filter((b) => progress.babs?.[b.babId]?.completed).length;
    const quizScores = [
      ...Object.values(quizSubmissions || {}).map((s) => (typeof s?.score === 'number' ? s.score : null)),
      ...(progress.riwayatSkor || []).map((r) => (typeof r?.skor === 'number' ? r.skor : null)),
    ].filter((v) => v !== null);
    const avgScore = quizScores.length > 0
      ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
      : null;
    const totalXp = (progress.xp || 0) + Object.keys(quizSubmissions || {}).length * 15;
    const levelInfo = getLevelInfo(totalXp);
    const bankStats = hitungStatFn();
    return {
      totalBabs: allBabs.length,
      completedBabs,
      avgScore,
      activeDays: Math.max(1, (progress.activeDays || []).length),
      levelInfo,
      bankStats,
    };
  }, [visibleMapels, progress, quizSubmissions, hitungStatFn]);

  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return visibleMapels.flatMap((m) =>
      m.babs
        .filter((b) =>
          b.judulBab.toLowerCase().includes(q)
          || m.nama.toLowerCase().includes(q)
          || (b.subbab || []).some((s) => s.judul.toLowerCase().includes(q))
        )
        .map((b) => ({ ...b, mapelNama: m.nama, mapelWarna: m.warna, mapelEmoji: m.emoji }))
    );
  }, [searchTerm, visibleMapels]);

  // =========================================================================
  // JIKA SEDANG MENGERJAKAN SESI LATIHAN / EVALUASI INTERAKTIF
  // =========================================================================
  if (activeSession) {
    return (
      <LatihanInteraktifSmp7
        mode={activeSession.mode}
        mapelNama={activeSession.mapelNama}
        babJudul={activeSession.babJudul}
        subbabLabel={activeSession.subbabLabel}
        soalList={activeSession.soalList}
        isMobile={isMobile}
        onClose={() => setActiveSession(null)}
        onComplete={handleCompleteSession}
        onRetry={() => {
          const m = visibleMapels.find((x) => x.kode === activeSession.mapelKode) || activeMapel;
          const b = m.babs.find((x) => x.babId === activeSession.babId) || activeBab;
          const sb = b?.subbab?.find((x) => x.huruf === activeSession.subbabHuruf) || null;
          startLatihan({ mode: activeSession.mode, mapel: m, bab: b, subbab: sb });
        }}
      />
    );
  }

  const firstName = String(studentData?.name || 'Sobat Gemilang').trim().split(/\s+/)[0];
  const activeBabProg = activeBab ? (progress.babs?.[activeBab.babId] || {}) : {};
  const activeBabPct = activeBab
    ? (activeBabProg.completed
      ? 100
      : Math.min(95, Math.round(
          (((activeBabProg.maxPage || 0) / Math.max(1, activeBab.jumlahHalaman)) * 60)
          + (Math.min(2, activeBabProg.latihanSelesai || 0) * 20)
        )))
    : 0;
  const activeMapelTeacherItems = activeMapel ? (teacherItemsByMapel[activeMapel.kode] || []) : [];
  const activeMapelBankStats = activeMapel ? hitungStatFn(activeMapel.kode) : { total: 0, bergambar: 0 };
  const soalPerSubbabMap = activeBab ? hitungPerSubbabFn(activeBab.babId) : {};

  return (
    <div style={{
      maxWidth: 1180,
      width: '100%',
      boxSizing: 'border-box',
      margin: '0 auto',
      padding: isMobile ? '4px 2px 24px' : '18px 24px 52px',
      fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
      overflowX: 'clip',
    }}>
      {toastMsg && <div style={toastStyle}>{toastMsg}</div>}

      {/* =============================================================== */}
      {/* 1. HERO BANNER ASTRONOT GEMINI + KARTU LEVEL PEJUANG BELAJAR    */}
      {/* =============================================================== */}
      <div style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: isMobile ? 20 : 24,
        background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 52%, #38bdf8 100%)',
        padding: isMobile ? '18px 16px' : '28px 30px',
        color: '#ffffff',
        marginBottom: 18,
        boxShadow: '0 14px 34px rgba(37, 99, 235, 0.26)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        minHeight: isMobile ? 190 : 215,
      }}>
        {/* Ilustrasi Astronot Pensil Terbang (WebP 17.5 KB ultra-ringan) */}
        <img
          src={GEMINI_ASSETS.heroBanner}
          alt=""
          aria-hidden="true"
          decoding="async"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: isMobile ? '80% center' : 'right center',
            pointerEvents: 'none',
            opacity: isMobile ? 0.42 : 0.94,
          }}
        />
        {/* Scrim lembut di sisi kiri agar teks tetap tajam & mudah dibaca */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            background: isMobile
              ? 'linear-gradient(135deg, rgba(29,78,216,0.92) 0%, rgba(37,99,235,0.72) 60%, rgba(56,189,248,0.45) 100%)'
              : 'linear-gradient(90deg, rgba(29,78,216,0.94) 0%, rgba(37,99,235,0.82) 38%, rgba(37,99,235,0.18) 64%, rgba(56,189,248,0.02) 100%)',
            pointerEvents: 'none',
          }}
        />

        <div style={{ position: 'relative', zIndex: 1, flex: isMobile ? '1 1 100%' : '1 1 320px', minWidth: 0, maxWidth: 500 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '4px 12px', borderRadius: 999,
            background: 'rgba(255,255,255,0.2)',
            backdropFilter: 'blur(6px)',
            fontSize: 11.5, fontWeight: 700, marginBottom: 8,
          }}>
            <Sparkles size={13} /> Halo, {firstName}! · Khusus {jenjangLabel} Kelas {kelasNum}
          </div>
          <h1 style={{ margin: '0 0 6px', fontSize: isMobile ? 21 : 28, fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.18, textShadow: '0 2px 10px rgba(15,23,42,0.18)' }}>
            E-Learning Bimbel Gemilang
          </h1>
          <p style={{ margin: '0 0 16px', fontSize: isMobile ? 12.5 : 14, color: 'rgba(255,255,255,0.95)', lineHeight: 1.5, maxWidth: 440 }}>
            Jelajahi {summaryStats.totalBabs} bab kurikulum &amp; {summaryStats.bankStats.total} bank soal interaktif ({summaryStats.bankStats.bergambar} soal bergambar), taklukkan setiap tantangan!
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setBabTab(activeBab?.pdfUrl ? 'pdf' : 'subbab');
                document.getElementById('ruang-bab-smp7')?.scrollIntoView({ behavior: 'smooth' });
              }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                padding: '10px 20px', borderRadius: 999, border: 'none',
                background: '#ffffff', color: '#1d4ed8',
                fontSize: 13, fontWeight: 800, cursor: 'pointer',
                boxShadow: '0 6px 16px rgba(15,23,42,0.18)',
              }}
            >
              Mulai Belajar <ArrowRight size={15} />
            </button>
            <button
              type="button"
              onClick={() => activeMapel && activeBab && startLatihan({ mode: 'pemahaman', mapel: activeMapel, bab: activeBab })}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '10px 16px', borderRadius: 999,
                border: '1.5px solid rgba(255,255,255,0.55)',
                background: 'rgba(15,23,42,0.22)', color: '#ffffff',
                backdropFilter: 'blur(4px)',
                fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
              }}
            >
              <Zap size={14} /> Latihan Cepat (5 Soal)
            </button>
          </div>
        </div>

        {/* KARTU LEVEL PEJUANG BELAJAR + AVATAR ASTRONOT PIALA (WebP 9.9 KB) */}
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 12, width: isMobile ? '100%' : 'auto' }}>
          <div style={{
            background: 'rgba(255,255,255,0.96)',
            backdropFilter: 'blur(8px)',
            color: '#0f172a',
            borderRadius: 18,
            padding: '12px 15px',
            width: isMobile ? '100%' : 'auto',
            minWidth: isMobile ? 0 : 210,
            boxSizing: 'border-box',
            boxShadow: '0 10px 26px rgba(15,23,42,0.18)',
            border: '1px solid rgba(255,255,255,0.85)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <img
                src={GEMINI_ASSETS.mascotTrophy}
                alt="Maskot Gemilang"
                loading="lazy"
                decoding="async"
                style={{
                  width: 48, height: 48, borderRadius: 14,
                  objectFit: 'cover', flexShrink: 0,
                  border: '2px solid #bfdbfe',
                  boxShadow: '0 4px 10px rgba(37,99,235,0.18)',
                }}
              />
              <div>
                <div style={{ fontSize: 15, fontWeight: 900, lineHeight: 1.15 }}>
                  Level {summaryStats.levelInfo.level}
                </div>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#2563eb' }}>
                  {summaryStats.levelInfo.gelar}
                </div>
              </div>
            </div>
            <div style={{ height: 7, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden', marginBottom: 5 }}>
              <div style={{ width: `${Math.max(summaryStats.levelInfo.pct, 8)}%`, height: '100%', background: 'linear-gradient(90deg, #2563eb, #0ea5e9)', borderRadius: 999 }} />
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textAlign: 'right' }}>
              {summaryStats.levelInfo.xp} / {summaryStats.levelInfo.nextXp} XP
            </div>
          </div>
        </div>
      </div>

      {/* =============================================================== */}
      {/* 2. JALUR PENDAKIAN BELAJAR (GUNUNG HORIZONTAL INTERAKTIF!)       */}
      {/* =============================================================== */}
      {activeMapel && (
        <div style={{
          background: '#ffffff',
          borderRadius: 22,
          border: '1px solid #e2e8f0',
          padding: isMobile ? 14 : 20,
          marginBottom: 18,
          boxShadow: '0 6px 22px rgba(15,23,42,0.05)',
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 32, height: 32, borderRadius: 10, background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Compass size={18} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: isMobile ? 15.5 : 17.5, fontWeight: 800, color: '#0f172a' }}>
                  Jalur Pendakian Belajar
                </h2>
                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                  Klik pos bab pada jalur gunung untuk membuka materi &amp; latihan subbab
                </div>
              </div>
            </div>

            {/* DROPDOWN PILIH MAPEL */}
            <select
              value={activeMapel.kode}
              onChange={(e) => selectMapel(e.target.value)}
              style={{
                padding: '8px 14px', borderRadius: 12,
                border: `1.5px solid ${activeMapel.border}`,
                background: activeMapel.badgeBg, color: activeMapel.warna,
                fontSize: 13, fontWeight: 800, cursor: 'pointer', outline: 'none',
              }}
            >
              {visibleMapels.map((m) => (
                <option key={m.kode} value={m.kode}>
                  {m.emoji} {m.nama} Kelas {kelasNum} ({m.jumlahBab} Bab)
                </option>
              ))}
            </select>
          </div>

          {/* SCENIC MOUNTAIN PATH CONTAINER (WebP 8.3 KB ultra-ringan) */}
          <div style={{
            position: 'relative',
            borderRadius: 18,
            overflow: 'hidden',
            background: 'linear-gradient(180deg, #e0f2fe 0%, #f0f9ff 46%, #dcfce7 100%)',
            border: '1px solid #bae6fd',
            padding: isMobile ? '20px 12px 16px' : '28px 20px 20px',
          }}>
            <img
              src={GEMINI_ASSETS.mountainPath}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center bottom',
                pointerEvents: 'none',
                opacity: 0.92,
              }}
            />
            {/* Jalur emas bergelombang di atas pegunungan */}
            <svg viewBox="0 0 1000 180" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
              <path d="M40,122 Q240,78 480,104 T960,82" fill="none" stroke="#fef08a" strokeWidth="10" strokeLinecap="round" opacity="0.55" />
              <path d="M40,122 Q240,78 480,104 T960,82" fill="none" stroke="#facc15" strokeWidth="5.5" strokeLinecap="round" strokeDasharray="10 8" opacity="0.92" />
            </svg>

            {/* NODE POS BAB 1..N (SCROLLABLE HORIZONTAL DI MOBILE) */}
            <div className="gem-scroll-x" style={{
              position: 'relative',
              zIndex: 1,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: isMobile ? 'flex-start' : 'space-between',
              gap: isMobile ? 12 : 12,
              overflowX: 'auto',
              paddingBottom: 4,
            }}>
              {activeMapel.babs.map((bab) => {
                const bp = progress.babs?.[bab.babId] || {};
                const isDone = Boolean(bp.completed);
                const isSelected = activeBab?.babId === bab.babId;
                return (
                  <button
                    key={bab.babId}
                    type="button"
                    onClick={() => { setActiveBabId(bab.babId); setBabTab('subbab'); setPdfJumpPage(1); }}
                    style={{
                      flex: isMobile ? '0 0 112px' : '1 1 0',
                      minWidth: 100,
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 7,
                      padding: 4,
                    }}
                  >
                    <div style={{
                      width: isSelected ? 54 : 46,
                      height: isSelected ? 54 : 46,
                      borderRadius: '50%',
                      background: isDone
                        ? 'linear-gradient(135deg, #22c55e, #16a34a)'
                        : isSelected
                          ? `linear-gradient(135deg, ${activeMapel.warna}, #0ea5e9)`
                          : '#ffffff',
                      color: isDone || isSelected ? '#ffffff' : '#475569',
                      border: isSelected ? '4px solid #ffffff' : '3px solid rgba(255,255,255,0.9)',
                      boxShadow: isSelected
                        ? `0 0 0 4px ${activeMapel.warna}40, 0 8px 18px rgba(15,23,42,0.18)`
                        : '0 4px 12px rgba(15,23,42,0.12)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 900,
                      fontSize: 16,
                      transition: 'all 0.2s ease',
                    }}>
                      {isDone ? <CheckCircle2 size={24} /> : isSelected ? <BookOpen size={22} /> : bab.babNomor}
                    </div>

                    <div style={{
                      background: isSelected ? '#ffffff' : 'rgba(255,255,255,0.88)',
                      border: isSelected ? `1.5px solid ${activeMapel.warna}` : '1px solid rgba(255,255,255,0.9)',
                      borderRadius: 12,
                      padding: '6px 8px',
                      width: '100%',
                      boxSizing: 'border-box',
                      textAlign: 'center',
                      boxShadow: '0 2px 8px rgba(15,23,42,0.06)',
                    }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: isSelected ? activeMapel.warna : '#64748b' }}>
                        Bab {bab.babNomor} · Sem {bab.semester}
                      </div>
                      <div style={{
                        fontSize: 11.5, fontWeight: 800, color: '#0f172a',
                        lineHeight: 1.25, marginTop: 2,
                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                      }}>
                        {bab.judulBab}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =============================================================== */}
      {/* 3. RUANG KERJA BAB AKTIF (PROGRESS RING + 4 TAB AKTIVITAS!)      */}
      {/* =============================================================== */}
      {activeMapel && activeBab && (
        <div
          id="ruang-bab-smp7"
          style={{
            background: '#ffffff',
            borderRadius: isMobile ? 16 : 22,
            border: `1.5px solid ${activeMapel.border}`,
            padding: isMobile ? (babTab === 'pdf' ? '12px 6px' : '12px 10px') : 22,
            marginBottom: 14,
            boxShadow: '0 6px 24px rgba(15,23,42,0.05)',
          }}
        >
          {/* HEADER BAB + PROGRESS RING */}
          <div style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
            gap: isMobile ? 10 : 14,
            marginBottom: isMobile ? 12 : 16,
            paddingBottom: isMobile ? 10 : 14,
            paddingLeft: isMobile && babTab === 'pdf' ? 6 : 0,
            paddingRight: isMobile && babTab === 'pdf' ? 6 : 0,
            borderBottom: '1px solid #f1f5f9',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 10 : 12, flex: isMobile ? '1 1 100%' : 1, minWidth: 0 }}>
              <div style={{
                width: isMobile ? 44 : 54, height: isMobile ? 44 : 54, borderRadius: isMobile ? 13 : 16,
                background: activeMapel.gradHeader, border: `1px solid ${activeMapel.border}`,
                color: activeMapel.warna, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <BookOpen size={isMobile ? 21 : 26} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: activeMapel.warna }}>
                  {activeMapel.nama} · {jenjangLabel} Kelas {kelasNum} · Semester {activeBab.semester}
                </div>
                <h2 style={{ margin: '2px 0 4px', fontSize: isMobile ? 16.5 : 21, fontWeight: 900, color: '#0f172a', lineHeight: 1.25 }}>
                  Bab {activeBab.babNomor}: {activeBab.judulBab}
                </h2>
                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                  {activeBab.subbab?.length || 5} Subbab{activeBab.jumlahHalaman > 0 ? ` · ${activeBab.jumlahHalaman} halaman HD` : ''} · {activeMapelBankStats.total} soal tersedia ({activeMapelBankStats.bergambar} bergambar)
                </div>
              </div>
            </div>

            {/* CIRCULAR PROGRESS RING */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ position: 'relative', width: isMobile ? 52 : 64, height: isMobile ? 52 : 64 }}>
                <svg width={isMobile ? 52 : 64} height={isMobile ? 52 : 64} viewBox="0 0 64 64" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="32" cy="32" r="26" fill="none" stroke="#e2e8f0" strokeWidth="6" />
                  <circle
                    cx="32" cy="32" r="26" fill="none"
                    stroke={activeBabPct >= 100 ? '#10b981' : activeMapel.warna}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 26}`}
                    strokeDashoffset={`${2 * Math.PI * 26 * (1 - activeBabPct / 100)}`}
                  />
                </svg>
                <div style={{
                  position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: isMobile ? 12 : 13.5, fontWeight: 900, color: '#0f172a',
                }}>
                  {activeBabPct}%
                </div>
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>Progress Bab</div>
                <div style={{ fontSize: 11, color: activeBabProg.completed ? '#059669' : '#64748b', fontWeight: 600 }}>
                  {activeBabProg.completed ? '✓ Bab Tuntas' : 'Sedang Berjalan'}
                </div>
              </div>
            </div>
          </div>

          {/* TAB BAR: SUBBAB | MODUL PDF HD | EVALUASI BAB | LATIHAN BERKALA | TUGAS KELAS */}
          <div className="gem-scroll-x" style={{
            display: 'flex',
            gap: isMobile ? 6 : 8,
            overflowX: 'auto',
            paddingBottom: 6,
            paddingLeft: isMobile && babTab === 'pdf' ? 4 : 0,
            paddingRight: isMobile && babTab === 'pdf' ? 4 : 0,
            marginBottom: isMobile ? 10 : 14,
          }}>
            <button type="button" onClick={() => setBabTab('subbab')} style={babTabBtnStyle(babTab === 'subbab', activeMapel.warna, isMobile)}>
              📑 Subbab ({activeBab.subbab?.length || 5})
            </button>
            {activeBab.pdfUrl && (
              <button type="button" onClick={() => setBabTab('pdf')} style={babTabBtnStyle(babTab === 'pdf', activeMapel.warna, isMobile)}>
                📖 Modul PDF ({activeBab.jumlahHalaman} hal)
              </button>
            )}
            <button type="button" onClick={() => setBabTab('evaluasi')} style={babTabBtnStyle(babTab === 'evaluasi', '#059669', isMobile)}>
              🎯 Evaluasi Bab
            </button>
            <button type="button" onClick={() => setBabTab('berkala')} style={babTabBtnStyle(babTab === 'berkala', '#ea580c', isMobile)}>
              🔄 Latihan Berkala
            </button>
            <button type="button" onClick={() => setBabTab('kelas')} style={babTabBtnStyle(babTab === 'kelas', '#4f46e5', isMobile)}>
              📎 Tugas Kelas ({activeMapelTeacherItems.length})
            </button>
          </div>

          {/* ISI TAB 1: DAFTAR SUBBAB (MATERI + LATIHAN PEMAHAMAN + TANTANGAN SUBBAB) */}
          {babTab === 'subbab' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(activeBab.subbab || []).map((sb) => {
                const jmlSoalSb = soalPerSubbabMap[sb.huruf] || 0;
                const jmlLatihan = Math.min(5, jmlSoalSb || 5);
                const jmlTantangan = Math.min(10, jmlSoalSb >= 5 ? jmlSoalSb : 10);
                return (
                <div
                  key={sb.huruf}
                  style={{
                    borderRadius: 16,
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    padding: isMobile ? 12 : '14px 16px',
                    display: 'flex',
                    flexDirection: isMobile ? 'column' : 'row',
                    alignItems: isMobile ? 'stretch' : 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                    <div style={{
                      minWidth: 42, height: 36, padding: '0 6px', borderRadius: 11, flexShrink: 0,
                      background: activeMapel.badgeBg, color: activeMapel.warna,
                      border: `1px solid ${activeMapel.border}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 12.5, fontWeight: 900,
                    }}>
                      {activeBab.babNomor}.{sb.huruf}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}>
                        {sb.judul}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600, marginTop: 3, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        {jmlSoalSb > 0 ? (
                          <>
                            <span style={{ padding: '2px 8px', borderRadius: 999, background: activeMapel.badgeBg, color: activeMapel.warna, fontWeight: 800, fontSize: 10.5 }}>
                              {jmlSoalSb} soal subbab
                            </span>
                            {sb.halaman && <span>Modul Hal. {sb.halaman} ·</span>}
                            <span>Pemahaman (+10 XP) · Tantangan (+20 XP)</span>
                          </>
                        ) : (
                          <>
                            <span style={{ padding: '2px 8px', borderRadius: 999, background: activeMapel.badgeBg, color: activeMapel.warna, fontWeight: 800, fontSize: 10.5 }}>
                              Modul PDF HD · Hal. {sb.halaman || 1}
                            </span>
                            <span>Baca materi (+20 XP saat tuntas bab)</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {activeBab.pdfUrl && (
                      <button
                        type="button"
                        onClick={() => { setPdfJumpPage(sb.halaman || 1); setBabTab('pdf'); }}
                        style={{
                          padding: '8px 13px', borderRadius: 10,
                          border: jmlSoalSb > 0 ? '1px solid #cbd5e1' : 'none',
                          background: jmlSoalSb > 0 ? '#ffffff' : '#2563eb',
                          color: jmlSoalSb > 0 ? '#334155' : '#ffffff',
                          fontSize: 12, fontWeight: 800, cursor: 'pointer',
                        }}
                      >
                        📖 {jmlSoalSb > 0 ? 'Materi' : `Baca Materi (Hal. ${sb.halaman || 1})`}
                      </button>
                    )}
                    {jmlSoalSb > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => startLatihan({ mode: 'pemahaman', mapel: activeMapel, bab: activeBab, subbab: sb })}
                          style={{
                            padding: '8px 13px', borderRadius: 10, border: 'none',
                            background: '#2563eb', color: '#ffffff', fontSize: 12, fontWeight: 800, cursor: 'pointer',
                          }}
                        >
                          ⚡ Latihan ({jmlLatihan})
                        </button>
                        <button
                          type="button"
                          onClick={() => startLatihan({ mode: 'tantangan', mapel: activeMapel, bab: activeBab, subbab: sb })}
                          style={{
                            padding: '8px 13px', borderRadius: 10, border: 'none',
                            background: '#7c3aed', color: '#ffffff', fontSize: 12, fontWeight: 800, cursor: 'pointer',
                          }}
                        >
                          🏆 Tantangan ({jmlTantangan})
                        </button>
                      </>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}

          {/* ISI TAB 2: PEMBACA MODUL PDF HD */}
          {babTab === 'pdf' && activeBab.pdfUrl && (
            <PdfModulBabReader
              bab={activeBab}
              accentColor={activeMapel.warna}
              initialPage={pdfJumpPage}
              targetPage={pdfJumpPage}
              isCompleted={Boolean(activeBabProg.completed)}
              isMobile={isMobile}
              onPageChange={handlePdfPageChange}
              onMarkComplete={() => handleMarkBabComplete(activeBab)}
            />
          )}

          {/* ISI TAB 3: EVALUASI BAB (15 SOAL + TIMER + ANALISIS SUBBAB) */}
          {babTab === 'evaluasi' && (
            <div style={{
              borderRadius: 18, padding: isMobile ? 18 : 26,
              background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)',
              border: '1.5px solid #a7f3d0',
              display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16,
            }}>
              <div style={{ maxWidth: 580 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#047857', marginBottom: 4 }}>
                  🎯 EVALUASI BAB {activeBab.babNomor} · {activeMapel.nama.toUpperCase()}
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 19, fontWeight: 900, color: '#0f172a' }}>
                  Uji Penguasaan Menyeluruh: {activeBab.judulBab}
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: '#334155', lineHeight: 1.55 }}>
                  20 soal gabungan dari seluruh subbab lengkap stimulus visual &amp; tabel, dilengkapi timer 25 menit, tombol ragu-ragu, dan laporan penguasaan per subbab (+30 XP).
                </p>
              </div>
              <button
                type="button"
                onClick={() => startLatihan({ mode: 'evaluasi', mapel: activeMapel, bab: activeBab })}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '12px 22px', borderRadius: 14, border: 'none',
                  background: '#059669', color: '#ffffff', fontSize: 14, fontWeight: 800, cursor: 'pointer',
                  boxShadow: '0 6px 18px rgba(5,150,105,0.32)',
                }}
              >
                <ClipboardCheck size={18} /> Mulai Evaluasi Bab
              </button>
            </div>
          )}

          {/* ISI TAB 4: LATIHAN BERKALA (SPACED REPETITION LINTAS BAB) */}
          {babTab === 'berkala' && (
            <div style={{
              borderRadius: 18, padding: isMobile ? 18 : 26,
              background: 'linear-gradient(135deg, #fff7ed 0%, #ffedd5 100%)',
              border: '1.5px solid #fed7aa',
              display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16,
            }}>
              <div style={{ maxWidth: 580 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#c2410c', marginBottom: 4 }}>
                  🔄 LATIHAN BERKALA ADAPTIF · {activeMapel.nama.toUpperCase()} KELAS {kelasNum}
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 19, fontWeight: 900, color: '#0f172a' }}>
                  Jaga Daya Ingat dengan Pengulangan Cerdas
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: '#334155', lineHeight: 1.55 }}>
                  Sistem otomatis meracik 10 soal campuran lintas bab {activeMapel.nama} Kelas {kelasNum} dengan memprioritaskan bab yang nilaimu masih di bawah 80% (+15 XP).
                </p>
              </div>
              <button
                type="button"
                onClick={() => startLatihan({ mode: 'berkala', mapel: activeMapel, bab: activeBab })}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '12px 22px', borderRadius: 14, border: 'none',
                  background: '#ea580c', color: '#ffffff', fontSize: 14, fontWeight: 800, cursor: 'pointer',
                  boxShadow: '0 6px 18px rgba(234,88,12,0.32)',
                }}
              >
                <RefreshCw size={17} /> Mulai Latihan Berkala
              </button>
            </div>
          )}

          {/* ISI TAB 5: TUGAS & KUIS KELAS DARI TENTOR */}
          {babTab === 'kelas' && (
            activeMapelTeacherItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 30, color: '#64748b', background: '#f8fafc', borderRadius: 16 }}>
                <FileQuestion size={36} color="#cbd5e1" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 14.5, fontWeight: 800, color: '#1e293b' }}>Belum Ada Tugas/Kuis Tambahan dari Tentor</div>
                <div style={{ fontSize: 12.5, marginTop: 4 }}>Bahan tambahan &amp; kuis kelas dari tentor {activeMapel.nama} akan muncul otomatis di sini.</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
                {activeMapelTeacherItems.map((item) => {
                  const isKuis = item.type === 'kuis_mandiri' || (item.quizData?.length > 0 && !(item.blocks?.length > 0));
                  const doneSub = quizSubmissions?.[item.id];
                  return (
                    <div
                      key={item.id}
                      onClick={() => onOpenTeacherItem?.(item.id)}
                      style={{
                        background: '#f8fafc', borderRadius: 14, border: '1px solid #e2e8f0',
                        padding: 14, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#4338ca' }}>
                          {isKuis ? '📝 Kuis Kelas' : '📎 Bahan Tentor'}
                        </span>
                        {isKuis && (
                          <span style={{ fontSize: 11, fontWeight: 700, color: doneSub ? '#059669' : '#b45309' }}>
                            {doneSub ? `✓ Nilai ${doneSub.score ?? '-'}` : '⏳ Belum'}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>{item.title}</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#2563eb', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {isKuis ? (doneSub ? 'Lihat Hasil' : 'Kerjakan') : 'Buka Materi'} <ChevronRight size={14} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      )}

      {/* =============================================================== */}
      {/* 4. DROPDOWN RINGKAS: INGIN BELAJAR MAPEL LAIN? (MODE FOKUS)      */}
      {/* =============================================================== */}
      <div style={{
        background: '#ffffff',
        borderRadius: isMobile ? 16 : 18,
        border: '1px solid #e2e8f0',
        boxShadow: '0 4px 16px rgba(15,23,42,0.04)',
        overflow: 'hidden',
      }}>
        <button
          type="button"
          onClick={() => setShowMapelDropdown((prev) => !prev)}
          aria-expanded={showMapelDropdown}
          style={{
            width: '100%',
            border: 'none',
            background: showMapelDropdown ? '#f8fafc' : '#ffffff',
            padding: isMobile ? '13px 14px' : '15px 18px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 11, flexShrink: 0,
              background: activeMapel?.badgeBg || '#eff6ff',
              color: activeMapel?.warna || '#2563eb',
              border: `1px solid ${activeMapel?.border || '#bfdbfe'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <BookOpen size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: isMobile ? 13.5 : 14.5, fontWeight: 800, color: '#0f172a' }}>
                Ingin belajar mapel lain?
              </div>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>
                Sedang membuka {activeMapel?.nama} · {visibleMapels.length} mapel {jenjangLabel} Kelas {kelasNum} tersedia
              </div>
            </div>
          </div>

          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0,
            padding: '6px 11px', borderRadius: 999,
            background: '#eff6ff', color: '#2563eb',
            fontSize: 12, fontWeight: 800,
          }}>
            {showMapelDropdown ? 'Tutup' : 'Pilih Mapel'}
            <ChevronDown
              size={15}
              style={{
                transform: showMapelDropdown ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease',
              }}
            />
          </span>
        </button>

        {showMapelDropdown && (
          <div style={{
            borderTop: '1px solid #e2e8f0',
            padding: isMobile ? '12px 12px 14px' : '14px 18px 18px',
            background: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}>
            {/* Pencarian cepat bab/subbab */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              background: '#ffffff', border: '1px solid #cbd5e1',
              borderRadius: 12, padding: '8px 12px',
            }}>
              <Search size={15} color="#94a3b8" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari bab atau subbab di semua mapel..."
                style={{ border: 'none', outline: 'none', flex: 1, fontSize: 13, color: '#0f172a', background: 'transparent' }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  style={{ border: 'none', background: 'none', color: '#94a3b8', cursor: 'pointer', fontWeight: 700 }}
                >
                  ✕
                </button>
              )}
            </div>

            {searchTerm.trim() ? (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                {searchResults.length === 0 ? (
                  <div style={{ gridColumn: '1/-1', background: '#fff', borderRadius: 12, padding: 20, textAlign: 'center', color: '#64748b', border: '1px solid #e2e8f0', fontSize: 13 }}>
                    Tidak ditemukan materi untuk "{searchTerm}".
                  </div>
                ) : searchResults.map((b) => (
                  <button
                    key={b.babId}
                    type="button"
                    onClick={() => {
                      selectMapel(b.mapelKode, b.babId);
                      setSearchTerm('');
                      setShowMapelDropdown(false);
                      document.getElementById('ruang-bab-smp7')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    style={{
                      background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0',
                      padding: '11px 13px', cursor: 'pointer', textAlign: 'left',
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 800, color: b.mapelWarna }}>{b.mapelEmoji} {b.mapelNama} · Sem {b.semester}</div>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>Bab {b.babNomor}: {b.judulBab}</div>
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                {visibleMapels.map((m) => {
                  const doneCount = m.babs.filter((b) => progress.babs?.[b.babId]?.completed).length;
                  const pct = Math.round((doneCount / Math.max(1, m.babs.length)) * 100);
                  const isSelected = activeMapel?.kode === m.kode;
                  return (
                    <button
                      key={m.kode}
                      type="button"
                      onClick={() => {
                        selectMapel(m.kode);
                        setShowMapelDropdown(false);
                        document.getElementById('ruang-bab-smp7')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      style={{
                        background: '#ffffff',
                        borderRadius: 14,
                        border: isSelected ? `2px solid ${m.warna}` : `1px solid ${m.border}`,
                        padding: '11px 12px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 11,
                        textAlign: 'left',
                        boxShadow: isSelected ? `0 4px 14px ${m.warna}20` : 'none',
                      }}
                    >
                      <div style={{ borderRadius: 12, overflow: 'hidden', lineHeight: 0, flexShrink: 0 }}>
                        <MapelCustomIcon kode={m.kode} size={40} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {m.nama}
                          </span>
                          <span style={{ fontSize: 10.5, fontWeight: 800, color: m.warna, background: m.badgeBg, padding: '2px 7px', borderRadius: 999, flexShrink: 0 }}>
                            {m.jumlahBab} Bab
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600, marginTop: 2 }}>
                          {isSelected ? '✓ Sedang dibuka' : `${pct}% selesai (${doneCount}/${m.jumlahBab} Bab)`}
                        </div>
                        <div style={{ height: 4, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden', marginTop: 5 }}>
                          <div style={{ width: `${Math.max(pct, doneCount > 0 ? 12 : 0)}%`, height: '100%', background: m.warna }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const babTabBtnStyle = (active, color, isMobile = false) => ({
  flexShrink: 0,
  padding: isMobile ? '7px 11px' : '8px 14px',
  borderRadius: 11,
  border: active ? `1.5px solid ${color}` : '1px solid #e2e8f0',
  background: active ? color : '#f8fafc',
  color: active ? '#ffffff' : '#475569',
  fontSize: isMobile ? 12 : 12.5,
  fontWeight: 800,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

const toastStyle = {
  position: 'fixed', top: 20, right: 20, zIndex: 9999,
  background: '#0f172a', color: '#ffffff', padding: '12px 18px',
  borderRadius: 14, fontSize: 13, fontWeight: 700,
  boxShadow: '0 10px 28px rgba(15,23,42,0.28)',
};
