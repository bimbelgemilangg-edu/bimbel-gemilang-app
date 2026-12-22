// src/pages/student/elearning/DashboardElearningSmp7.jsx
// Beranda / Dashboard Siswa SMP Kelas 7 yang terhubung penuh dengan E-Learning Reguler SMP 7:
//  - Sinkron live dengan progres_belajar_reguler (Firestore + localStorage)
//  - Hero Banner Astronot Gemini (WebP 17.5 KB) + Level & XP Pejuang Belajar (WebP 9.9 KB)
//  - Kartu Ringkasan Belajarmu (Bab Dipelajari, Rata-rata Latihan, Total XP, Hari Aktif)
//  - Kartu "Lanjutkan Belajar" + Preview Jalur Pendakian (WebP 8.3 KB)
//  - Misi Harian E-Learning terhubung langsung ke /siswa/elearning?mapel=...&bab=...&mode=...
//  - Grid 5 Mata Pelajaran SMP Kelas 7 dengan ikon vektor ringan & progres bab live
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../../firebase';
import {
  ArrowRight, BookOpen, CheckCircle2, Flame, Trophy, Sparkles,
  Zap, Compass, Calendar, ClipboardCheck, Award, Target, Play, GraduationCap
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
import { hitungStatistikBankSoalSmp7 } from '../../../data/bankSoalSmp7Data';
import { hitungStatistikBankSoalSmp8 } from '../../../data/bankSoalSmp8Data';
import { hitungStatistikBankSoalSmp9 } from '../../../data/bankSoalSmp9Data';
import { hitungStatistikBankSoalSma10 } from '../../../data/bankSoalSma10Data';

const GEMINI_ASSETS = {
  heroBanner: 'https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/assets/elearning-smp7/hero-astronaut-gemilang.webp',
  mountainPath: 'https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/assets/elearning-smp7/mountain-path-bg.webp',
  mascotTrophy: 'https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/assets/elearning-smp7/mascot-trophy-badge.webp',
};

const DEFAULT_PROGRESS = {
  xp: 0,
  babs: {},
  riwayatSkor: [],
  soalSudahDikerjakan: [],
  activeDays: [],
  lastBabId: null,
};

function loadLocalProgress(studentId) {
  try {
    const raw = localStorage.getItem(`gemilang_elearning_smp7_${studentId || 'guest'}`);
    return raw ? JSON.parse(raw) : null;
  } catch (_e) {
    return null;
  }
}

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

function MapelMiniIcon({ kode, size = 40 }) {
  if (kode === 'mtk') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="13" fill="#eff6ff" />
        <path d="M12 36L24 11L36 36H12Z" fill="#3b82f6" fillOpacity="0.18" stroke="#2563eb" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M19 32L24 21L29 32H19Z" fill="#ffffff" stroke="#2563eb" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="36" cy="14" r="3" fill="#facc15" />
      </svg>
    );
  }
  if (kode === 'ipa') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="13" fill="#ecfdf5" />
        <ellipse cx="24" cy="24" rx="14" ry="6" transform="rotate(30 24 24)" stroke="#059669" strokeWidth="2.2" />
        <ellipse cx="24" cy="24" rx="14" ry="6" transform="rotate(-30 24 24)" stroke="#10b981" strokeWidth="2.2" />
        <ellipse cx="24" cy="24" rx="14" ry="6" transform="rotate(90 24 24)" stroke="#34d399" strokeWidth="2.2" />
        <circle cx="24" cy="24" r="4.2" fill="#059669" />
      </svg>
    );
  }
  if (kode === 'bind') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="13" fill="#fff7ed" />
        <path d="M10 15.5C10 14.1 11.1 13 12.5 13H21C22.7 13 24 14.3 24 16V35C24 33.8 22.8 33 21.5 33H12.5C11.1 33 10 31.9 10 30.5V15.5Z" fill="#fdba74" fillOpacity="0.45" stroke="#ea580c" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M38 15.5C38 14.1 36.9 13 35.5 13H27C25.3 13 24 14.3 24 16V35C24 33.8 25.2 33 26.5 33H35.5C36.9 33 38 31.9 38 30.5V15.5Z" fill="#fed7aa" fillOpacity="0.65" stroke="#ea580c" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kode === 'ips') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="13" fill="#f5f3ff" />
        <circle cx="24" cy="22" r="11" fill="#c4b5fd" fillOpacity="0.4" stroke="#7c3aed" strokeWidth="2.3" />
        <ellipse cx="24" cy="22" rx="5.2" ry="11" stroke="#7c3aed" strokeWidth="1.8" />
        <path d="M13.5 22H34.5M24 33V38M18 38H30" stroke="#6d28d9" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect width="48" height="48" rx="13" fill="#ecfeff" />
      <rect x="9" y="12" width="21" height="15" rx="6" fill="#67e8f9" fillOpacity="0.45" stroke="#0891b2" strokeWidth="2.2" />
      <rect x="21" y="21" width="18" height="13" rx="5.5" fill="#ffffff" stroke="#0e7490" strokeWidth="2.1" />
      <circle cx="26.5" cy="27.5" r="1.5" fill="#0891b2" />
      <circle cx="30" cy="27.5" r="1.5" fill="#0891b2" />
      <circle cx="33.5" cy="27.5" r="1.5" fill="#0891b2" />
    </svg>
  );
}

export default function DashboardElearningSmp7({
  kelas = 7,
  studentId = '',
  studentName = 'Sobat Gemilang',
  studentProfile = {},
  isMobile = false,
  todaySchedulesCount = 0,
  tasksCount = 0,
  extraXp = 0,
}) {
  const kelasNum = Number(kelas) === 10 ? 10 : (Number(kelas) === 9 ? 9 : (Number(kelas) === 8 ? 8 : 7));
  const jenjangLabel = kelasNum >= 10 ? 'SMA' : 'SMP';
  const MAPEL_LIST = kelasNum === 10 ? ELEARNING_SMA10_MAPEL : (kelasNum === 9 ? ELEARNING_SMP9_MAPEL : (kelasNum === 8 ? ELEARNING_SMP8_MAPEL : ELEARNING_SMP7_MAPEL));
  const ALL_BABS = kelasNum === 10 ? ELEARNING_SMA10_ALL_BABS : (kelasNum === 9 ? ELEARNING_SMP9_ALL_BABS : (kelasNum === 8 ? ELEARNING_SMP8_ALL_BABS : ELEARNING_SMP7_ALL_BABS));
  const cocokMapelFn = kelasNum === 10 ? cocokMapelSma10 : (kelasNum === 9 ? cocokMapelSmp9 : (kelasNum === 8 ? cocokMapelSmp8 : cocokMapelSmp7));
  const hitungStatFn = kelasNum === 10 ? hitungStatistikBankSoalSma10 : (kelasNum === 9 ? hitungStatistikBankSoalSmp9 : (kelasNum === 8 ? hitungStatistikBankSoalSmp8 : hitungStatistikBankSoalSmp7));
  const navigate = useNavigate();
  const [progress, setProgress] = useState(() => loadLocalProgress(studentId) || DEFAULT_PROGRESS);

  // Sinkronkan progres E-Learning SMP 7 dari Firestore
  useEffect(() => {
    if (!studentId) return;
    let alive = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'progres_belajar_reguler', studentId));
        if (!alive) return;
        const local = loadLocalProgress(studentId) || DEFAULT_PROGRESS;
        const remote = snap.exists() ? snap.data() : DEFAULT_PROGRESS;
        setProgress({
          xp: Math.max(remote.xp || 0, local.xp || 0),
          babs: { ...(remote.babs || {}), ...(local.babs || {}) },
          riwayatSkor: (local.riwayatSkor?.length || 0) >= (remote.riwayatSkor?.length || 0)
            ? (local.riwayatSkor || [])
            : (remote.riwayatSkor || []),
          soalSudahDikerjakan: Array.from(new Set([
            ...(remote.soalSudahDikerjakan || []),
            ...(local.soalSudahDikerjakan || []),
          ])),
          activeDays: Array.from(new Set([
            ...(remote.activeDays || []),
            ...(local.activeDays || []),
          ])),
          lastBabId: local.lastBabId || remote.lastBabId || null,
        });
      } catch (_e) { /* fallback localStorage */ }
    })();
    return () => { alive = false; };
  }, [studentId]);

  const visibleMapels = useMemo(() => {
    const enrolled = studentProfile?.enrolledSubjects || [];
    const filtered = MAPEL_LIST.filter((m) => cocokMapelFn(m, enrolled));
    return filtered.length > 0 ? filtered : MAPEL_LIST;
  }, [studentProfile?.enrolledSubjects, MAPEL_LIST, cocokMapelFn]);

  const stats = useMemo(() => {
    const allBabs = visibleMapels.flatMap((m) => m.babs);
    const completedBabs = allBabs.filter((b) => progress.babs?.[b.babId]?.completed).length;
    const touchedBabs = allBabs.filter((b) => {
      const bp = progress.babs?.[b.babId];
      return bp && (bp.completed || (bp.maxPage || 0) > 0 || (bp.latihanSelesai || 0) > 0);
    }).length;
    const scores = (progress.riwayatSkor || [])
      .map((r) => (typeof r?.skor === 'number' ? r.skor : null))
      .filter((v) => v !== null);
    const avgScore = scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : null;
    const totalXp = (progress.xp || 0) + (extraXp || 0);
    const levelInfo = getLevelInfo(totalXp);
    const bankStats = hitungStatFn();
    const todayIso = new Date().toISOString().slice(0, 10);
    const latihanHariIni = (progress.riwayatSkor || []).filter((r) => {
      if (!r?.ts) return false;
      try { return new Date(r.ts).toISOString().slice(0, 10) === todayIso; } catch (_e) { return false; }
    }).length;
    return {
      totalBabs: allBabs.length,
      completedBabs,
      touchedBabs,
      avgScore,
      totalXp,
      levelInfo,
      activeDays: Math.max(1, (progress.activeDays || []).length),
      bankStats,
      latihanHariIni,
    };
  }, [visibleMapels, progress, extraXp, hitungStatFn]);

  // Bab terakhir yang sedang dipelajari (atau Bab 1 Mapel pertama)
  const continueBab = useMemo(() => {
    if (progress.lastBabId) {
      const found = ALL_BABS.find((b) => b.babId === progress.lastBabId);
      if (found) {
        const m = visibleMapels.find((x) => x.kode === found.mapelKode);
        if (m) return { mapel: m, bab: found };
      }
    }
    const firstMapel = visibleMapels[0];
    return firstMapel ? { mapel: firstMapel, bab: firstMapel.babs[0] } : null;
  }, [progress.lastBabId, visibleMapels, ALL_BABS]);

  const continuePct = useMemo(() => {
    if (!continueBab?.bab) return 0;
    const bp = progress.babs?.[continueBab.bab.babId] || {};
    if (bp.completed) return 100;
    return Math.min(95, Math.round(
      (((bp.maxPage || 0) / Math.max(1, continueBab.bab.jumlahHalaman)) * 60)
      + (Math.min(2, bp.latihanSelesai || 0) * 20)
    ));
  }, [continueBab, progress.babs]);

  const firstName = String(studentName || 'Sobat').trim().split(/\s+/)[0];
  const goToElearning = (params = {}) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v) sp.set(k, v); });
    const qs = sp.toString();
    navigate(qs ? `/siswa/elearning?${qs}` : '/siswa/elearning');
  };

  // Misi harian terkoneksi nyata ke E-Learning
  const hasBankSoal = (stats.bankStats?.total || 0) > 0;
  const missions = [
    {
      id: 'baca',
      title: continueBab?.bab?.pdfUrl ? 'Pelajari Modul PDF HD' : 'Jelajahi Subbab & Materi',
      desc: continueBab ? `${continueBab.mapel.nama} · Bab ${continueBab.bab.babNomor}` : 'Buka materi resmi Gemilang',
      done: stats.touchedBabs > 0,
      btnLabel: continueBab?.bab?.pdfUrl ? 'Buka Modul' : 'Buka Bab',
      onClick: () => goToElearning({ mapel: continueBab?.mapel?.kode, bab: continueBab?.bab?.babId, tab: continueBab?.bab?.pdfUrl ? 'pdf' : 'subbab' }),
    },
    hasBankSoal ? {
      id: 'pemahaman',
      title: 'Latihan Pemahaman (5 Soal)',
      desc: 'Pembahasan langsung + Trik Cepat Gemilang',
      done: stats.latihanHariIni >= 1,
      btnLabel: 'Mulai ⚡',
      onClick: () => goToElearning({ mapel: continueBab?.mapel?.kode, bab: continueBab?.bab?.babId, mode: 'pemahaman' }),
    } : {
      id: 'peminatan',
      title: 'Tes Peminatan Universitas (RIASEC)',
      desc: 'Temukan jurusan kuliah & rumpun prodi paling cocok',
      done: false,
      btnLabel: 'Mulai 🧭',
      onClick: () => navigate('/siswa/minat-bakat'),
    },
    hasBankSoal ? {
      id: 'berkala',
      title: 'Latihan Berkala Lintas Bab',
      desc: 'Perkuat ingatan & raih bonus +15 XP',
      done: stats.latihanHariIni >= 2,
      btnLabel: 'Latihan 🎯',
      onClick: () => goToElearning({ mapel: continueBab?.mapel?.kode, bab: continueBab?.bab?.babId, mode: 'berkala' }),
    } : {
      id: 'katalog-ptn',
      title: 'Jelajahi Daftar 173 Universitas & Target PTN',
      desc: 'Simpan kampus & jurusan impianmu sejak Kelas 10',
      done: false,
      btnLabel: 'Buka 🎓',
      onClick: () => navigate('/siswa/katalog-ptn'),
    },
  ];
  const missionDoneCount = missions.filter((m) => m.done).length;

  return (
    <div style={{ marginBottom: 20, width: '100%', maxWidth: '100%', boxSizing: 'border-box', overflowX: 'clip', fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" }}>
      {/* 1. HERO BANNER ASTRONOT GEMINI + KARTU LEVEL PEJUANG BELAJAR */}
      <div style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: isMobile ? 20 : 24,
        background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 52%, #38bdf8 100%)',
        padding: isMobile ? '18px 16px' : '26px 28px',
        color: '#ffffff',
        marginBottom: 16,
        boxShadow: '0 14px 32px rgba(37, 99, 235, 0.24)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
        minHeight: isMobile ? 185 : 205,
      }}>
        <img
          src={GEMINI_ASSETS.heroBanner}
          alt=""
          aria-hidden="true"
          decoding="async"
          style={{
            position: 'absolute', inset: 0, width: '100%', height: '100%',
            objectFit: 'cover', objectPosition: isMobile ? '82% center' : 'right center',
            pointerEvents: 'none', opacity: isMobile ? 0.42 : 0.94,
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute', inset: 0, pointerEvents: 'none',
            background: isMobile
              ? 'linear-gradient(135deg, rgba(29,78,216,0.92) 0%, rgba(37,99,235,0.72) 60%, rgba(56,189,248,0.45) 100%)'
              : 'linear-gradient(90deg, rgba(29,78,216,0.94) 0%, rgba(37,99,235,0.82) 38%, rgba(37,99,235,0.18) 64%, rgba(56,189,248,0.02) 100%)',
          }}
        />

        <div style={{ position: 'relative', zIndex: 1, flex: '1 1 300px', maxWidth: 490 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '4px 12px', borderRadius: 999,
            background: 'rgba(255,255,255,0.2)', backdropFilter: 'blur(6px)',
            fontSize: 11.5, fontWeight: 700, marginBottom: 8,
          }}>
            <Sparkles size={13} /> Halo, {firstName}! · E-Learning {jenjangLabel} Kelas {kelasNum}
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: isMobile ? 20 : 26, fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
            E-Learning Bimbel Gemilang
          </h2>
          <p style={{ margin: '0 0 15px', fontSize: isMobile ? 12.5 : 13.5, color: 'rgba(255,255,255,0.95)', lineHeight: 1.5, maxWidth: 440 }}>
            {hasBankSoal
              ? `Belajar lebih terarah dengan ${stats.totalBabs} bab kurikulum & ${stats.bankStats.total} bank soal interaktif!`
              : `Belajar lebih terarah dengan ${stats.totalBabs} bab Modul PDF HD Kurikulum Merdeka Fase E, Peminatan & Daftar 173 PTN!`}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => goToElearning({ mapel: continueBab?.mapel?.kode, bab: continueBab?.bab?.babId })}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                padding: '10px 18px', borderRadius: 999, border: 'none',
                background: '#ffffff', color: '#1d4ed8',
                fontSize: 13, fontWeight: 800, cursor: 'pointer',
                boxShadow: '0 6px 16px rgba(15,23,42,0.18)',
              }}
            >
              Mulai Belajar <ArrowRight size={15} />
            </button>
            {hasBankSoal && (
              <button
                type="button"
                onClick={() => goToElearning({ mapel: continueBab?.mapel?.kode, bab: continueBab?.bab?.babId, mode: 'pemahaman' })}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '10px 15px', borderRadius: 999,
                  border: '1.5px solid rgba(255,255,255,0.55)',
                  background: 'rgba(15,23,42,0.22)', color: '#ffffff',
                  backdropFilter: 'blur(4px)',
                  fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
                }}
              >
                <Zap size={14} /> Latihan Cepat
              </button>
            )}
            {kelasNum === 9 && (
              <button
                type="button"
                onClick={() => navigate('/siswa/modul-belajar')}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '10px 15px', borderRadius: 999,
                  border: '1.5px solid rgba(255,255,255,0.55)',
                  background: 'rgba(13,148,136,0.35)', color: '#ffffff',
                  backdropFilter: 'blur(4px)',
                  fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
                }}
              >
                <BookOpen size={14} /> Modul TKA SMP
              </button>
            )}
            {kelasNum >= 10 && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/siswa/minat-bakat')}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    padding: '10px 15px', borderRadius: 999,
                    border: '1.5px solid rgba(255,255,255,0.55)',
                    background: 'rgba(124,58,237,0.38)', color: '#ffffff',
                    backdropFilter: 'blur(4px)',
                    fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
                  }}
                >
                  <Compass size={14} /> Peminatan Universitas
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/siswa/katalog-ptn')}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    padding: '10px 15px', borderRadius: 999,
                    border: '1.5px solid rgba(255,255,255,0.55)',
                    background: 'rgba(13,148,136,0.38)', color: '#ffffff',
                    backdropFilter: 'blur(4px)',
                    fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
                  }}
                >
                  <GraduationCap size={14} /> Daftar 173 PTN
                </button>
              </>
            )}
          </div>
        </div>

        {/* KARTU LEVEL + MASKOT PIALA GEMINI */}
        <div style={{
          position: 'relative', zIndex: 1,
          background: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(8px)',
          color: '#0f172a', borderRadius: 18, padding: '12px 15px',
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
              style={{ width: 46, height: 46, borderRadius: 13, objectFit: 'cover', border: '2px solid #bfdbfe', flexShrink: 0 }}
            />
            <div>
              <div style={{ fontSize: 15, fontWeight: 900, lineHeight: 1.15 }}>Level {stats.levelInfo.level}</div>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: '#2563eb' }}>{stats.levelInfo.gelar}</div>
            </div>
          </div>
          <div style={{ height: 7, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden', marginBottom: 5 }}>
            <div style={{ width: `${Math.max(stats.levelInfo.pct, 8)}%`, height: '100%', background: 'linear-gradient(90deg, #2563eb, #0ea5e9)', borderRadius: 999 }} />
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textAlign: 'right' }}>
            {stats.levelInfo.xp} / {stats.levelInfo.nextXp} XP
          </div>
        </div>
      </div>

      {/* 2. RINGKASAN BELAJARMU (4 KARTU KPI LIVE) */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
        gap: isMobile ? 10 : 12,
        marginBottom: 16,
      }}>
        {[
          { label: 'Bab Dipelajari', val: `${stats.touchedBabs}/${stats.totalBabs}`, icon: <BookOpen size={18} />, bg: '#eff6ff', color: '#2563eb' },
          { label: 'Rata-rata Latihan', val: stats.avgScore !== null ? `${stats.avgScore}%` : '—', icon: <CheckCircle2 size={18} />, bg: '#ecfdf5', color: '#059669' },
          { label: 'Total XP', val: `${stats.totalXp} XP`, icon: <Trophy size={18} />, bg: '#fffbeb', color: '#d97706' },
          { label: 'Hari Aktif', val: `${stats.activeDays} Hari`, icon: <Flame size={18} />, bg: '#fff7ed', color: '#ea580c' },
        ].map((k, idx) => (
          <div key={idx} style={{
            background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0',
            padding: isMobile ? '12px' : '13px 15px',
            display: 'flex', alignItems: 'center', gap: 11,
            boxShadow: '0 2px 10px rgba(15,23,42,0.03)',
          }}>
            <div style={{ width: 38, height: 38, borderRadius: 11, background: k.bg, color: k.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {k.icon}
            </div>
            <div>
              <div style={{ fontSize: isMobile ? 16 : 18, fontWeight: 900, color: '#0f172a', lineHeight: 1.1 }}>{k.val}</div>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', marginTop: 2 }}>{k.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* 3. GRID 2 KOLOM: LANJUTKAN BELAJAR (JALUR GUNUNG) + MISI HARIAN E-LEARNING */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : '1.05fr 1fr',
        gap: 14,
        marginBottom: 16,
      }}>
        {/* KARTU LANJUTKAN BELAJAR + PREVIEW JALUR PENDAKIAN */}
        {continueBab && (
          <div style={{
            background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0',
            overflow: 'hidden', display: 'flex', flexDirection: 'column',
            boxShadow: '0 4px 16px rgba(15,23,42,0.04)',
          }}>
            <div style={{
              position: 'relative', padding: '16px 18px', minHeight: 108,
              background: 'linear-gradient(180deg, #e0f2fe 0%, #dcfce7 100%)',
              display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
            }}>
              <img
                src={GEMINI_ASSETS.mountainPath}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center bottom', opacity: 0.85, pointerEvents: 'none' }}
              />
              <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, background: 'rgba(255,255,255,0.92)', color: continueBab.mapel.warna, fontSize: 11, fontWeight: 800 }}>
                  <Compass size={13} /> Jalur Belajarmu · {continueBab.mapel.nama}
                </span>
                <span style={{ padding: '3px 9px', borderRadius: 999, background: 'rgba(15,23,42,0.72)', color: '#fff', fontSize: 11, fontWeight: 800 }}>
                  {continuePct}%
                </span>
              </div>
              <div style={{ position: 'relative', zIndex: 1, marginTop: 18, background: 'rgba(255,255,255,0.94)', borderRadius: 13, padding: '10px 13px', border: '1px solid rgba(255,255,255,0.9)' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: continueBab.mapel.warna }}>
                  Bab {continueBab.bab.babNomor} · Semester {continueBab.bab.semester}
                </div>
                <div style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', marginTop: 2 }}>
                  {continueBab.bab.judulBab}
                </div>
                <div style={{ height: 6, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden', marginTop: 8 }}>
                  <div style={{ width: `${Math.max(continuePct, 8)}%`, height: '100%', background: `linear-gradient(90deg, ${continueBab.mapel.warna}, #0ea5e9)`, borderRadius: 999 }} />
                </div>
              </div>
            </div>
            <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                {continueBab.bab.subbab?.length || 5} subbab{continueBab.bab.jumlahHalaman > 0 ? ` · ${continueBab.bab.jumlahHalaman} hal PDF HD` : ' · Bank Soal Master TKA'}
              </span>
              <button
                type="button"
                onClick={() => goToElearning({ mapel: continueBab.mapel.kode, bab: continueBab.bab.babId })}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '8px 14px', borderRadius: 11, border: 'none',
                  background: '#2563eb', color: '#ffffff',
                  fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
                }}
              >
                Lanjutkan <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}

        {/* MISI HARIAN E-LEARNING (TERKONEKSI LANGSUNG KE MODUL & BANK SOAL) */}
        <div style={{
          background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0',
          padding: 16, boxShadow: '0 4px 16px rgba(15,23,42,0.04)',
          display: 'flex', flexDirection: 'column', gap: 10,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#2563eb', letterSpacing: '0.04em' }}>MISI HARIAN E-LEARNING</div>
              <div style={{ fontSize: 15, fontWeight: 900, color: '#0f172a' }}>{missionDoneCount}/3 Target Hari Ini</div>
            </div>
            <span style={{ fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 999, background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>
              Bonus +45 XP ⚡
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {missions.map((m) => (
              <div key={m.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                padding: '9px 11px', borderRadius: 13,
                background: m.done ? '#f0fdf4' : '#f8fafc',
                border: m.done ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <div style={{
                    width: 24, height: 24, borderRadius: '50%', flexShrink: 0,
                    background: m.done ? '#10b981' : '#ffffff',
                    border: m.done ? 'none' : '2px solid #cbd5e1',
                    color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {m.done && <CheckCircle2 size={14} />}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {m.title}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>{m.desc}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={m.onClick}
                  style={{
                    flexShrink: 0, padding: '6px 11px', borderRadius: 9, border: 'none',
                    background: m.done ? '#dcfce7' : '#2563eb',
                    color: m.done ? '#166534' : '#ffffff',
                    fontSize: 11.5, fontWeight: 800, cursor: 'pointer',
                  }}
                >
                  {m.done ? 'Ulangi' : m.btnLabel}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 4. MATERI PEMBELAJARAN — 5 MAPEL SMP KELAS 7 (KLIK LANGSUNG KE E-LEARNING) */}
      <div style={{
        background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0',
        padding: isMobile ? 14 : 18, marginBottom: 16,
        boxShadow: '0 4px 16px rgba(15,23,42,0.04)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#0f172a' }}>Materi Pembelajaran {jenjangLabel} Kelas {kelasNum}</h3>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>Pilih mata pelajaran untuk membuka jalur bab, subbab &amp; latihan soal terstruktur</div>
          </div>
          <button
            type="button"
            onClick={() => goToElearning()}
            style={{
              border: 'none', background: '#eff6ff', color: '#2563eb',
              padding: '7px 12px', borderRadius: 10, fontSize: 12, fontWeight: 800, cursor: 'pointer', flexShrink: 0,
            }}
          >
            Buka Semua →
          </button>
        </div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
          gap: 11,
        }}>
          {visibleMapels.map((m) => {
            const doneCount = m.babs.filter((b) => progress.babs?.[b.babId]?.completed).length;
            const pct = Math.round((doneCount / Math.max(1, m.babs.length)) * 100);
            const mBank = hitungStatFn(m.kode);
            return (
              <button
                key={m.kode}
                type="button"
                onClick={() => goToElearning({ mapel: m.kode })}
                style={{
                  textAlign: 'left', background: '#ffffff', borderRadius: 16,
                  border: `1.5px solid ${m.border}`, overflow: 'hidden',
                  cursor: 'pointer', padding: 0, display: 'flex', flexDirection: 'column',
                  boxShadow: '0 3px 10px rgba(15,23,42,0.04)',
                }}
              >
                <div style={{ background: m.gradHeader, padding: '11px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ borderRadius: 11, overflow: 'hidden', lineHeight: 0, boxShadow: '0 3px 8px rgba(15,23,42,0.08)' }}>
                    <MapelMiniIcon kode={m.kode} size={38} />
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 800, padding: '3px 7px', borderRadius: 999, background: '#fff', color: m.warna }}>
                    {m.jumlahBab} Bab
                  </span>
                </div>
                <div style={{ padding: '10px 12px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>{m.nama}</div>
                  <div style={{ fontSize: 10.5, fontWeight: 600, color: '#64748b' }}>
                    {mBank.total} soal · {pct}% tuntas
                  </div>
                  <div style={{ height: 5, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden', marginTop: 2 }}>
                    <div style={{ width: `${Math.max(pct, doneCount > 0 ? 12 : 0)}%`, height: '100%', background: m.warna }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. AKSES CEPAT BIMBEL (JADWAL, TUGAS, KEHADIRAN, LEADERBOARD) */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
        gap: 10,
      }}>
        {[
          { label: 'Jadwal Kelas', sub: `${todaySchedulesCount} hari ini`, icon: <Calendar size={17} />, bg: '#eff6ff', color: '#2563eb', to: '/siswa/jadwal' },
          { label: 'Tugas & Kuis', sub: `${tasksCount} aktif`, icon: <ClipboardCheck size={17} />, bg: '#f5f3ff', color: '#7c3aed', to: '/siswa/elearning' },
          { label: 'Leaderboard', sub: 'Peringkat XP', icon: <Award size={17} />, bg: '#fffbeb', color: '#d97706', to: '/siswa/leaderboard' },
          { label: 'Kehadiran', sub: 'Rekap absensi', icon: <Target size={17} />, bg: '#ecfdf5', color: '#059669', to: '/siswa/kehadiran' },
        ].map((item, i) => (
          <button
            key={i}
            type="button"
            onClick={() => navigate(item.to)}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '11px 13px', borderRadius: 14,
              background: '#ffffff', border: '1px solid #e2e8f0',
              cursor: 'pointer', textAlign: 'left',
            }}
          >
            <div style={{ width: 34, height: 34, borderRadius: 10, background: item.bg, color: item.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {item.icon}
            </div>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>{item.label}</div>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>{item.sub}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
