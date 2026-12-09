// src/pages/student/elearning/ElearningRegulerSmp7.jsx
// Tampilan E-Learning Reguler SMP Kelas 7 (Sisi Siswa)
// Menggabungkan:
//  - Level 1: Beranda E-Learning (Hero + Ringkasan Belajarmu + Jalur Belajarmu + Kartu Mapel)
//  - Level 2: Jalur Pendakian Bab per Mapel (Semester 1 & 2 + Tab Tugas & Kuis Kelas Tentor)
//  - Level 3: Ruang Belajar Bab (Daftar Subbab A-E + Pembaca PDF HD + Progres & XP)
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../firebase';
import {
  BookOpen, Search, ArrowRight, ArrowLeft, CheckCircle2, Clock,
  Trophy, Flame, Target, FileQuestion, Layers, ChevronRight,
  Sparkles, Compass, Triangle, Atom, Languages, Globe, Play, Award
} from 'lucide-react';
import MaskotAstronot from '../../../components/MaskotAstronot';
import {
  ELEARNING_SMP7_MAPEL,
  ELEARNING_SMP7_ALL_BABS,
  cocokMapelSmp7,
} from '../../../data/elearningRegulerSmp7Data';
import PdfModulBabReader from './PdfModulBabReader';

const MAPEL_ICONS = {
  Triangle,
  Atom,
  BookOpen,
  Languages,
  Globe,
};

const TODAY_KEY = () => new Date().toISOString().slice(0, 10);

function getLocalProgressKey(studentId) {
  return `gemilang_elearning_smp7_${studentId || 'guest'}`;
}

function loadLocalProgress(studentId) {
  try {
    const raw = localStorage.getItem(getLocalProgressKey(studentId));
    if (!raw) return null;
    return JSON.parse(raw);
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
  babs: {},       // { [babId]: { completed: bool, maxPage: number, totalPages: number, updatedAt: number } }
  activeDays: [], // ['2026-12-09', ...]
  lastBabId: null,
};

export default function ElearningRegulerSmp7({
  studentData = {},
  modules = [],
  quizSubmissions = {},
  onOpenTeacherItem,
  isMobile = false,
}) {
  const studentId = studentData?.id || studentData?.nim || localStorage.getItem('studentId') || '';

  const [progress, setProgress] = useState(() => loadLocalProgress(studentId) || DEFAULT_PROGRESS);
  const [filterMapelKode, setFilterMapelKode] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMapelKode, setSelectedMapelKode] = useState(null);
  const [mapelTab, setMapelTab] = useState('jalur'); // 'jalur' | 'kelas'
  const [semesterFilter, setSemesterFilter] = useState('all'); // 'all' | 1 | 2
  const [activeBabId, setActiveBabId] = useState(null);
  const [jumpPage, setJumpPage] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  // Muat progres dari Firestore + gabungkan dengan localStorage
  useEffect(() => {
    if (!studentId) return;
    let active = true;
    (async () => {
      try {
        const ref = doc(db, 'progres_belajar_reguler', studentId);
        const snap = await getDoc(ref);
        if (!active) return;
        const local = loadLocalProgress(studentId) || DEFAULT_PROGRESS;
        const remote = snap.exists() ? snap.data() : DEFAULT_PROGRESS;
        const mergedDays = Array.from(new Set([
          ...(remote.activeDays || []),
          ...(local.activeDays || []),
          TODAY_KEY(),
        ])).slice(-60);

        const mergedBabs = { ...(remote.babs || {}), ...(local.babs || {}) };
        // Pastikan status completed menang jika salah satu true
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

        const completedCount = Object.values(mergedBabs).filter((b) => b?.completed).length;
        const merged = {
          xp: Math.max(remote.xp || 0, local.xp || 0, completedCount * 20),
          babs: mergedBabs,
          activeDays: mergedDays,
          lastBabId: local.lastBabId || remote.lastBabId || null,
        };
        setProgress(merged);
        saveLocalProgress(studentId, merged);
      } catch (_err) {
        // Fallback ke localStorage tanpa error ke siswa
      }
    })();
    return () => { active = false; };
  }, [studentId]);

  const persistProgress = useCallback((updater) => {
    setProgress((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const today = TODAY_KEY();
      const activeDays = Array.from(new Set([...(next.activeDays || []), today])).slice(-60);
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
    setTimeout(() => setToastMsg(''), 3000);
  }, []);

  // Daftar mapel sesuai enrolledSubjects siswa (jika kosong, tampilkan semua 5 mapel SMP 7)
  const visibleMapels = useMemo(() => {
    const enrolled = studentData?.enrolledSubjects || [];
    const filtered = ELEARNING_SMP7_MAPEL.filter((m) => cocokMapelSmp7(m, enrolled));
    return filtered.length > 0 ? filtered : ELEARNING_SMP7_MAPEL;
  }, [studentData?.enrolledSubjects]);

  // Kelompokkan modul/kuis tentor per kode mapel SMP 7
  const teacherItemsByMapel = useMemo(() => {
    const map = {};
    ELEARNING_SMP7_MAPEL.forEach((m) => { map[m.kode] = []; });
    (modules || []).forEach((item) => {
      const subj = String(item.subject || item.mapel || '').toLowerCase();
      const match = ELEARNING_SMP7_MAPEL.find((m) =>
        m.matchKeys.some((k) => subj.includes(k))
      );
      if (match) {
        map[match.kode].push(item);
      }
    });
    return map;
  }, [modules]);

  // Hitung KPI Ringkasan Belajarmu
  const summaryStats = useMemo(() => {
    const allAllowedBabs = visibleMapels.flatMap((m) => m.babs);
    const totalBabs = allAllowedBabs.length;
    const completedBabs = allAllowedBabs.filter((b) => progress.babs?.[b.babId]?.completed).length;
    const startedBabs = allAllowedBabs.filter((b) => (progress.babs?.[b.babId]?.maxPage || 0) > 0 || progress.babs?.[b.babId]?.completed).length;

    const scores = Object.values(quizSubmissions || {})
      .map((s) => (typeof s?.score === 'number' ? s.score : null))
      .filter((v) => v !== null);
    const avgScore = scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : null;

    const totalXp = (progress.xp || 0) + scores.length * 15;
    const level = Math.floor(totalXp / 100) + 1;
    const activeDaysCount = Math.max(1, (progress.activeDays || []).length);

    return { totalBabs, completedBabs, startedBabs, avgScore, totalXp, level, activeDaysCount };
  }, [visibleMapels, progress, quizSubmissions]);

  // Bab terakhir / rekomendasi berikutnya untuk tombol "Mulai Belajar ->"
  const resumeBab = useMemo(() => {
    if (progress.lastBabId) {
      const found = ELEARNING_SMP7_ALL_BABS.find((b) => b.babId === progress.lastBabId);
      if (found && visibleMapels.some((m) => m.kode === found.mapelKode)) return found;
    }
    const firstUnfinished = visibleMapels
      .flatMap((m) => m.babs.map((b) => ({ ...b, mapelNama: m.nama, mapelWarna: m.warna })))
      .find((b) => !progress.babs?.[b.babId]?.completed);
    return firstUnfinished || ELEARNING_SMP7_ALL_BABS[0];
  }, [progress.lastBabId, progress.babs, visibleMapels]);

  const activeMapel = useMemo(
    () => visibleMapels.find((m) => m.kode === selectedMapelKode) || null,
    [visibleMapels, selectedMapelKode]
  );

  const activeBab = useMemo(
    () => ELEARNING_SMP7_ALL_BABS.find((b) => b.babId === activeBabId) || null,
    [activeBabId]
  );

  const openBab = useCallback((bab) => {
    setSelectedMapelKode(bab.mapelKode);
    setActiveBabId(bab.babId);
    setJumpPage(null);
    persistProgress((prev) => ({ ...prev, lastBabId: bab.babId }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [persistProgress]);

  const handlePageChange = useCallback((page, total) => {
    if (!activeBabId) return;
    persistProgress((prev) => {
      const prevBab = prev.babs?.[activeBabId] || {};
      const nextMax = Math.max(prevBab.maxPage || 0, page);
      if (nextMax === prevBab.maxPage && total === prevBab.totalPages) return prev;
      return {
        ...prev,
        lastBabId: activeBabId,
        babs: {
          ...(prev.babs || {}),
          [activeBabId]: {
            ...prevBab,
            maxPage: nextMax,
            totalPages: total,
            updatedAt: Date.now(),
          },
        },
      };
    });
  }, [activeBabId, persistProgress]);

  const handleMarkBabComplete = useCallback((bab) => {
    const alreadyDone = Boolean(progress.babs?.[bab.babId]?.completed);
    if (alreadyDone) return;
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
    showToast(`🎉 Keren! Bab "${bab.judulBab}" tuntas (+20 XP)!`);
  }, [progress.babs, persistProgress, showToast]);

  // Hasil pencarian lintas semua bab & subbab
  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return visibleMapels.flatMap((m) =>
      m.babs
        .filter((b) => {
          if (filterMapelKode !== 'all' && m.kode !== filterMapelKode) return false;
          const inTitle = b.judulBab.toLowerCase().includes(q) || m.nama.toLowerCase().includes(q);
          const inSub = (b.subbab || []).some((s) => s.judul.toLowerCase().includes(q));
          return inTitle || inSub;
        })
        .map((b) => ({ ...b, mapelNama: m.nama, mapelWarna: m.warna, mapelEmoji: m.emoji }))
    );
  }, [searchTerm, visibleMapels, filterMapelKode]);

  const firstName = String(studentData?.name || 'Sobat Gemilang').trim().split(/\s+/)[0];

  // =========================================================================
  // LEVEL 3: RUANG BELAJAR BAB (PDF HD + DAFTAR SUBBAB + TUNTASKAN BAB)
  // =========================================================================
  if (activeBab) {
    const mapelObj = visibleMapels.find((m) => m.kode === activeBab.mapelKode) || ELEARNING_SMP7_MAPEL[0];
    const babProg = progress.babs?.[activeBab.babId] || {};
    const isCompleted = Boolean(babProg.completed);
    const babIndex = mapelObj.babs.findIndex((b) => b.babId === activeBab.babId);
    const nextBab = babIndex >= 0 && babIndex + 1 < mapelObj.babs.length ? mapelObj.babs[babIndex + 1] : null;

    return (
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: isMobile ? '10px 10px 32px' : '20px 24px 48px', fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" }}>
        {toastMsg && <div style={toastStyle}>{toastMsg}</div>}

        {/* HEADER BAB */}
        <div style={{
          background: '#ffffff',
          borderRadius: 18,
          border: `1.5px solid ${mapelObj.border}`,
          padding: isMobile ? 14 : 20,
          marginBottom: 16,
          boxShadow: '0 4px 16px rgba(15,23,42,0.04)',
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
            <button
              type="button"
              onClick={() => { setActiveBabId(null); setJumpPage(null); }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '7px 12px', borderRadius: 10, border: '1px solid #e2e8f0',
                background: '#f8fafc', color: '#334155', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              }}
            >
              <ArrowLeft size={15} /> Jalur {mapelObj.nama}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{
                fontSize: 11.5, fontWeight: 700, padding: '4px 10px', borderRadius: 999,
                background: mapelObj.badgeBg, color: mapelObj.warna, border: `1px solid ${mapelObj.border}`,
              }}>
                {mapelObj.nama} · Kelas 7 · Semester {activeBab.semester}
              </span>
              <span style={{
                fontSize: 11.5, fontWeight: 800, padding: '4px 10px', borderRadius: 999,
                background: isCompleted ? '#ecfdf5' : '#fef3c7',
                color: isCompleted ? '#059669' : '#b45309',
              }}>
                {isCompleted ? '✓ Tuntas (+20 XP)' : '⭐ +20 XP saat tuntas'}
              </span>
            </div>
          </div>

          <h1 style={{ margin: '0 0 6px', fontSize: isMobile ? 18 : 22, fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>
            Bab {activeBab.babNomor}: {activeBab.judulBab}
          </h1>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>
            <span>📖 {activeBab.jumlahHalaman} Halaman HD</span>
            <span>📑 {activeBab.subbab?.length || 5} Subbab Materi</span>
            <span>📝 5 Soal HOTS + Pembahasan Ganda</span>
            <span>⏱️ ~{activeBab.estimasiMenit} menit</span>
          </div>
        </div>

        {/* LAYOUT UTAMA: PDF READER + SIDEBAR SUBBAB */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 1fr) 300px',
          gap: 16,
          alignItems: 'start',
        }}>
          {/* PDF READER HD */}
          <PdfModulBabReader
            bab={activeBab}
            accentColor={mapelObj.warna}
            initialPage={1}
            targetPage={jumpPage}
            isCompleted={isCompleted}
            isMobile={isMobile}
            onPageChange={handlePageChange}
            onMarkComplete={() => handleMarkBabComplete(activeBab)}
          />

          {/* PETA SUBBAB INTERAKTIF */}
          <div style={{
            background: '#ffffff',
            borderRadius: 18,
            border: '1px solid #e2e8f0',
            padding: 16,
            boxShadow: '0 4px 14px rgba(15,23,42,0.04)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Compass size={18} color={mapelObj.warna} />
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>
                Peta Materi Bab {activeBab.babNomor}
              </h3>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 12, color: '#64748b', lineHeight: 1.45 }}>
              Klik bagian mana saja di bawah untuk langsung melompat ke halamannya:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                onClick={() => setJumpPage(1)}
                style={subbabBtnStyle(mapelObj.warna)}
              >
                <span style={subbabBadgeStyle('#dbeafe', '#1d4ed8')}>🗺️</span>
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>Mind Map & Peta Konsep</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>Halaman 1</div>
                </div>
                <ChevronRight size={14} color="#94a3b8" />
              </button>

              {(activeBab.subbab || []).map((sb) => (
                <button
                  key={sb.huruf}
                  type="button"
                  onClick={() => setJumpPage(sb.halaman)}
                  style={subbabBtnStyle(mapelObj.warna)}
                >
                  <span style={subbabBadgeStyle(mapelObj.badgeBg, mapelObj.warna)}>{sb.huruf}</span>
                  <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a', lineHeight: 1.35 }}>
                      {sb.judul}
                    </div>
                    <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Halaman {sb.halaman}</div>
                  </div>
                  <ChevronRight size={14} color="#94a3b8" />
                </button>
              ))}

              <button
                type="button"
                onClick={() => setJumpPage(activeBab.halamanLatihan)}
                style={subbabBtnStyle('#d97706')}
              >
                <span style={subbabBadgeStyle('#fef3c7', '#b45309')}>📝</span>
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>5 Latihan Soal HOTS</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>Halaman {activeBab.halamanLatihan}</div>
                </div>
                <ChevronRight size={14} color="#94a3b8" />
              </button>

              <button
                type="button"
                onClick={() => setJumpPage(activeBab.halamanKunci)}
                style={subbabBtnStyle('#059669')}
              >
                <span style={subbabBadgeStyle('#ecfdf5', '#047857')}>🔑</span>
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>Kunci & Cara Gemilang</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>Halaman {activeBab.halamanKunci}</div>
                </div>
                <ChevronRight size={14} color="#94a3b8" />
              </button>
            </div>

            {nextBab && (
              <button
                type="button"
                onClick={() => {
                  if (!isCompleted) handleMarkBabComplete(activeBab);
                  openBab({ ...nextBab, mapelNama: mapelObj.nama, mapelWarna: mapelObj.warna });
                }}
                style={{
                  marginTop: 14, width: '100%', padding: '11px 14px',
                  borderRadius: 12, border: 'none',
                  background: `linear-gradient(135deg, ${mapelObj.warna}, ${mapelObj.warnaTua})`,
                  color: '#ffffff', fontSize: 12.5, fontWeight: 800,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                }}
              >
                Lanjut Bab {nextBab.babNomor} <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // LEVEL 2: JALUR PENDAKIAN BAB PER MATA PELAJARAN
  // =========================================================================
  if (activeMapel) {
    const MapelIcon = MAPEL_ICONS[activeMapel.ikon] || BookOpen;
    const completedInMapel = activeMapel.babs.filter((b) => progress.babs?.[b.babId]?.completed).length;
    const mapelPct = Math.round((completedInMapel / Math.max(1, activeMapel.babs.length)) * 100);
    const teacherItems = teacherItemsByMapel[activeMapel.kode] || [];
    const filteredBabs = activeMapel.babs.filter((b) =>
      semesterFilter === 'all' ? true : b.semester === semesterFilter
    );

    return (
      <div style={{ maxWidth: 1120, margin: '0 auto', padding: isMobile ? '12px 12px 32px' : '22px 24px 48px', fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" }}>
        {toastMsg && <div style={toastStyle}>{toastMsg}</div>}

        {/* BANNER HEADER MAPEL */}
        <div style={{
          background: activeMapel.gradHeader,
          borderRadius: 22,
          border: `1.5px solid ${activeMapel.border}`,
          padding: isMobile ? 16 : 24,
          marginBottom: 18,
          boxShadow: '0 6px 20px rgba(15,23,42,0.05)',
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <button
              type="button"
              onClick={() => { setSelectedMapelKode(null); setMapelTab('jalur'); setSemesterFilter('all'); }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '8px 13px', borderRadius: 11, border: '1px solid rgba(15,23,42,0.1)',
                background: 'rgba(255,255,255,0.88)', color: '#1e293b',
                fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              }}
            >
              <ArrowLeft size={15} /> Semua Mapel
            </button>

            <span style={{
              fontSize: 12, fontWeight: 800, padding: '5px 12px', borderRadius: 999,
              background: '#ffffff', color: activeMapel.warna, border: `1px solid ${activeMapel.border}`,
            }}>
              {completedInMapel} / {activeMapel.babs.length} Bab Tuntas ({mapelPct}%)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div style={{
              width: 56, height: 56, borderRadius: 16,
              background: '#ffffff', border: `1.5px solid ${activeMapel.border}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: activeMapel.warna, flexShrink: 0,
            }}>
              <MapelIcon size={28} strokeWidth={2.2} />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <h1 style={{ margin: '0 0 4px', fontSize: isMobile ? 20 : 24, fontWeight: 800, color: '#0f172a' }}>
                Perjalanan {activeMapel.nama} · Kelas 7 SMP
              </h1>
              <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>
                Selesaikan setiap pos bab secara berurutan untuk menaklukkan seluruh materi Kurikulum Merdeka!
              </p>
            </div>
          </div>

          {/* PROGRESS BAR MAPEL */}
          <div style={{ marginTop: 16 }}>
            <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.8)', overflow: 'hidden' }}>
              <div style={{
                width: `${mapelPct}%`, height: '100%',
                background: activeMapel.warna, borderRadius: 999,
                transition: 'width 0.3s ease',
              }} />
            </div>
          </div>
        </div>

        {/* TAB SWITCHER: JALUR MATERI GEMILANG vs TUGAS & KUIS KELAS */}
        <div style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
          gap: 12, marginBottom: 18,
        }}>
          <div style={{ display: 'inline-flex', gap: 6, background: '#f1f5f9', padding: 4, borderRadius: 13 }}>
            <button
              type="button"
              onClick={() => setMapelTab('jalur')}
              style={tabBtnStyle(mapelTab === 'jalur', activeMapel.warna)}
            >
              🏔️ Jalur Materi Gemilang ({activeMapel.babs.length} Bab)
            </button>
            <button
              type="button"
              onClick={() => setMapelTab('kelas')}
              style={tabBtnStyle(mapelTab === 'kelas', '#4f46e5')}
            >
              📝 Tugas & Kuis Kelas ({teacherItems.length})
            </button>
          </div>

          {mapelTab === 'jalur' && (
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                { val: 'all', label: 'Semua Semester' },
                { val: 1, label: 'Semester 1' },
                { val: 2, label: 'Semester 2' },
              ].map((opt) => (
                <button
                  key={String(opt.val)}
                  type="button"
                  onClick={() => setSemesterFilter(opt.val)}
                  style={{
                    padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    border: semesterFilter === opt.val ? `1.5px solid ${activeMapel.warna}` : '1px solid #e2e8f0',
                    background: semesterFilter === opt.val ? activeMapel.warna : '#ffffff',
                    color: semesterFilter === opt.val ? '#ffffff' : '#475569',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {mapelTab === 'jalur' ? (
          /* JALUR PENDAKIAN POS BAB */
          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {filteredBabs.map((bab, idx) => {
              const bp = progress.babs?.[bab.babId] || {};
              const isDone = Boolean(bp.completed);
              const isInProgress = !isDone && (bp.maxPage || 0) > 0;
              const readPct = isDone
                ? 100
                : Math.min(95, Math.round(((bp.maxPage || 0) / Math.max(1, bab.jumlahHalaman)) * 100));

              return (
                <div
                  key={bab.babId}
                  onClick={() => openBab(bab)}
                  style={{
                    position: 'relative',
                    background: '#ffffff',
                    borderRadius: 18,
                    border: isDone
                      ? '1.5px solid #86efac'
                      : isInProgress
                        ? `1.5px solid ${activeMapel.warna}`
                        : '1px solid #e2e8f0',
                    padding: isMobile ? 15 : 20,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: isMobile ? 'column' : 'row',
                    alignItems: isMobile ? 'stretch' : 'center',
                    gap: isMobile ? 12 : 18,
                    boxShadow: isInProgress
                      ? `0 6px 20px ${activeMapel.warna}18`
                      : '0 3px 10px rgba(15,23,42,0.04)',
                    transition: 'transform 0.15s ease',
                  }}
                >
                  {/* POS NODE */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{
                      width: 52, height: 52, borderRadius: '50%', flexShrink: 0,
                      background: isDone
                        ? 'linear-gradient(135deg, #10b981, #059669)'
                        : isInProgress
                          ? `linear-gradient(135deg, ${activeMapel.warna}, ${activeMapel.warnaTua})`
                          : activeMapel.badgeBg,
                      color: isDone || isInProgress ? '#ffffff' : activeMapel.warna,
                      border: isDone || isInProgress ? '3px solid #ffffff' : `2px solid ${activeMapel.border}`,
                      boxShadow: isDone
                        ? '0 4px 12px rgba(16,185,129,0.3)'
                        : isInProgress
                          ? `0 4px 12px ${activeMapel.warna}40`
                          : 'none',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      fontWeight: 800,
                    }}>
                      {isDone ? (
                        <CheckCircle2 size={24} />
                      ) : (
                        <>
                          <span style={{ fontSize: 9, opacity: 0.85, lineHeight: 1 }}>POS</span>
                          <span style={{ fontSize: 18, lineHeight: 1.1 }}>{bab.babNomor}</span>
                        </>
                      )}
                    </div>

                    {isMobile && (
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                          <span style={semBadgeStyle(bab.semester)}>Semester {bab.semester}</span>
                          <span style={statusBadgeStyle(isDone, isInProgress)}>
                            {isDone ? '✓ Tuntas' : isInProgress ? '▶ Berlangsung' : 'Siap Dipelajari'}
                          </span>
                        </div>
                        <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>
                          Bab {bab.babNomor} · {bab.judulBab}
                        </h3>
                      </div>
                    )}
                  </div>

                  {/* ISI KARTU BAB */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {!isMobile && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' }}>
                        <span style={semBadgeStyle(bab.semester)}>Semester {bab.semester}</span>
                        <span style={statusBadgeStyle(isDone, isInProgress)}>
                          {isDone ? '✓ Tuntas (+20 XP)' : isInProgress ? `▶ Sedang Dipelajari (${readPct}%)` : 'Siap Dipelajari'}
                        </span>
                        <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                          · {bab.jumlahHalaman} hal · ~{bab.estimasiMenit} mnt
                        </span>
                      </div>
                    )}

                    {!isMobile && (
                      <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: '#0f172a' }}>
                        Bab {bab.babNomor}: {bab.judulBab}
                      </h3>
                    )}

                    {/* SUBBAB CHIPS */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                      {(bab.subbab || []).slice(0, 5).map((sb) => (
                        <span
                          key={sb.huruf}
                          style={{
                            fontSize: 11, fontWeight: 600,
                            padding: '3px 8px', borderRadius: 8,
                            background: '#f8fafc', color: '#475569',
                            border: '1px solid #e2e8f0',
                            maxWidth: 230, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }}
                          title={`Subbab ${sb.huruf}: ${sb.judul}`}
                        >
                          <strong>{sb.huruf}.</strong> {sb.judul}
                        </span>
                      ))}
                    </div>

                    {/* PROGRESS BAR PER BAB */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ flex: 1, height: 6, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
                        <div style={{
                          width: `${readPct}%`, height: '100%',
                          background: isDone ? '#10b981' : activeMapel.warna,
                          borderRadius: 999,
                        }} />
                      </div>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: isDone ? '#059669' : '#64748b', minWidth: 36 }}>
                        {readPct}%
                      </span>
                    </div>
                  </div>

                  {/* TOMBOL AKSI */}
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); openBab(bab); }}
                    style={{
                      flexShrink: 0,
                      padding: '10px 18px',
                      borderRadius: 12,
                      border: 'none',
                      background: isDone ? '#ecfdf5' : activeMapel.warna,
                      color: isDone ? '#047857' : '#ffffff',
                      fontSize: 13,
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    {isDone ? 'Baca Ulang' : isInProgress ? 'Lanjutkan' : 'Pelajari Bab'} <ArrowRight size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          /* TAB TUGAS & KUIS KELAS DARI TENTOR */
          teacherItems.length === 0 ? (
            <div style={{
              background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0',
              padding: 40, textAlign: 'center', color: '#64748b',
            }}>
              <FileQuestion size={42} color="#cbd5e1" style={{ marginBottom: 10 }} />
              <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 800, color: '#1e293b' }}>
                Belum Ada Tugas atau Kuis Kelas
              </h3>
              <p style={{ margin: 0, fontSize: 13 }}>
                Bahan tambahan dan kuis dari tentor untuk {activeMapel.nama} Kelas 7 akan muncul otomatis di sini.
              </p>
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(290px, 1fr))',
              gap: 14,
            }}>
              {teacherItems.map((item) => {
                const isKuis = item.type === 'kuis_mandiri' || (item.quizData?.length > 0 && !(item.blocks?.length > 0));
                const doneSub = quizSubmissions?.[item.id];
                return (
                  <div
                    key={item.id}
                    onClick={() => onOpenTeacherItem?.(item.id)}
                    style={{
                      background: '#ffffff', borderRadius: 16,
                      border: isKuis && !doneSub ? '1.5px solid #c7d2fe' : '1px solid #e2e8f0',
                      padding: 16, cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                        <span style={{
                          fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999,
                          background: isKuis ? '#eef2ff' : '#eff6ff',
                          color: isKuis ? '#4338ca' : '#1d4ed8',
                        }}>
                          {isKuis ? '📝 Kuis Kelas' : '📎 Bahan Tambahan Tentor'}
                        </span>
                        {isKuis && (
                          <span style={{
                            fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999,
                            background: doneSub ? '#ecfdf5' : '#fef3c7',
                            color: doneSub ? '#059669' : '#92400e',
                          }}>
                            {doneSub ? `✓ Nilai ${doneSub.score ?? '-'}` : '⏳ Belum Dikerjakan'}
                          </span>
                        )}
                      </div>
                      <h3 style={{ margin: '0 0 5px', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                        {item.title}
                      </h3>
                      {item.description && (
                        <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', lineHeight: 1.45 }}>
                          {item.description.slice(0, 100)}
                        </p>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px solid #f1f5f9', fontSize: 12.5, fontWeight: 700, color: '#2563eb' }}>
                      <span>{isKuis ? `${item.quizData?.length || item.totalQuestions || 0} soal` : `${item.blocks?.length || 1} lampiran`}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {isKuis ? (doneSub ? 'Lihat Hasil' : 'Kerjakan') : 'Buka Materi'} <ChevronRight size={14} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>
    );
  }

  // =========================================================================
  // LEVEL 1: BERANDA E-LEARNING SMP KELAS 7 (SESUAI MOCKUP GEMILANG)
  // =========================================================================
  const displayedMapels = filterMapelKode === 'all'
    ? visibleMapels
    : visibleMapels.filter((m) => m.kode === filterMapelKode);

  return (
    <div style={{
      maxWidth: 1180,
      margin: '0 auto',
      padding: isMobile ? '12px 12px 32px' : '20px 24px 48px',
      fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
    }}>
      {toastMsg && <div style={toastStyle}>{toastMsg}</div>}

      {/* HERO BANNER GEMILANG (BIRU GRADIENT + MASKOT ASTRONOT) */}
      <div style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: isMobile ? 20 : 24,
        background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 52%, #0ea5e9 100%)',
        padding: isMobile ? '20px 18px' : '28px 34px',
        color: '#ffffff',
        marginBottom: 20,
        boxShadow: '0 12px 32px rgba(37, 99, 235, 0.25)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 16,
      }}>
        {/* Dekorasi lingkaran lembut */}
        <div style={{ position: 'absolute', top: -40, right: 120, width: 180, height: 180, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -50, left: -30, width: 150, height: 150, borderRadius: '50%', background: 'rgba(255,255,255,0.06)', pointerEvents: 'none' }} />

        <div style={{ position: 'relative', zIndex: 1, maxWidth: 600 }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '4px 12px', borderRadius: 999,
            background: 'rgba(255,255,255,0.18)',
            fontSize: 11.5, fontWeight: 700, marginBottom: 10,
          }}>
            <Sparkles size={13} /> Halo, {firstName}! · SMP Kelas 7
          </div>
          <h1 style={{ margin: '0 0 8px', fontSize: isMobile ? 22 : 30, fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.18 }}>
            E-Learning Bimbel Gemilang
          </h1>
          <p style={{ margin: '0 0 18px', fontSize: isMobile ? 13 : 14.5, color: 'rgba(255,255,255,0.92)', lineHeight: 1.5 }}>
            Belajar lebih terarah dengan {summaryStats.totalBabs} modul bab HD Kurikulum Merdeka &amp; latihan HOTS interaktif!
          </p>

          {resumeBab && (
            <button
              type="button"
              onClick={() => openBab(resumeBab)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: isMobile ? '10px 18px' : '11px 22px',
                borderRadius: 999, border: 'none',
                background: '#ffffff', color: '#1d4ed8',
                fontSize: 13.5, fontWeight: 800, cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(15,23,42,0.16)',
              }}
            >
              {progress.lastBabId ? `Lanjutkan: Bab ${resumeBab.babNomor}` : 'Mulai Belajar'} <ArrowRight size={16} />
            </button>
          )}
        </div>

        <div style={{ position: 'relative', zIndex: 1, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
          <MaskotAstronot size={isMobile ? 88 : 138} mengambang={true} />
        </div>
      </div>

      {/* RINGKASAN BELAJARMU (4 KPI CARDS) */}
      <div style={{ marginBottom: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>Ringkasan Belajarmu</h2>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#2563eb' }}>
            Level {summaryStats.level} · Kurikulum Merdeka
          </span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
          gap: 12,
        }}>
          <div style={kpiCardStyle}>
            <div style={kpiIconBox('#eff6ff', '#2563eb')}><BookOpen size={20} /></div>
            <div>
              <div style={kpiValueStyle}>{summaryStats.completedBabs}<span style={{ fontSize: 13, color: '#94a3b8', fontWeight: 700 }}>/{summaryStats.totalBabs}</span></div>
              <div style={kpiLabelStyle}>Bab Dipelajari</div>
            </div>
          </div>

          <div style={kpiCardStyle}>
            <div style={kpiIconBox('#ecfdf5', '#059669')}><Target size={20} /></div>
            <div>
              <div style={kpiValueStyle}>{summaryStats.avgScore !== null ? `${summaryStats.avgScore}%` : '—'}</div>
              <div style={kpiLabelStyle}>Rata-rata Latihan</div>
            </div>
          </div>

          <div style={kpiCardStyle}>
            <div style={kpiIconBox('#fef3c7', '#d97706')}><Trophy size={20} /></div>
            <div>
              <div style={kpiValueStyle}>{summaryStats.totalXp}</div>
              <div style={kpiLabelStyle}>Total XP</div>
            </div>
          </div>

          <div style={kpiCardStyle}>
            <div style={kpiIconBox('#fff1f2', '#e11d48')}><Flame size={20} /></div>
            <div>
              <div style={kpiValueStyle}>{summaryStats.activeDaysCount}</div>
              <div style={kpiLabelStyle}>Hari Aktif</div>
            </div>
          </div>
        </div>
      </div>

      {/* KARTU JALUR BELAJARMU (LANJUTKAN CEPAT) */}
      {resumeBab && (
        <div
          onClick={() => openBab(resumeBab)}
          style={{
            background: 'linear-gradient(135deg, #f0f9ff 0%, #eff6ff 55%, #ecfdf5 100%)',
            borderRadius: 18,
            border: '1.5px solid #bfdbfe',
            padding: isMobile ? 14 : 18,
            marginBottom: 24,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 220 }}>
            <div style={{
              width: 46, height: 46, borderRadius: 14,
              background: '#2563eb', color: '#ffffff',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <Play size={20} fill="#ffffff" />
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                🏔️ Jalur Belajarmu · {resumeBab.mapelNama}
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                Bab {resumeBab.babNomor}: {resumeBab.judulBab}
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                {resumeBab.jumlahHalaman} halaman HD · 5 Subbab · 5 Soal HOTS
              </div>
            </div>
          </div>

          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '9px 16px', borderRadius: 12,
            background: '#2563eb', color: '#ffffff',
            fontSize: 12.5, fontWeight: 800,
          }}>
            Buka Materi <ArrowRight size={15} />
          </span>
        </div>
      )}

      {/* MATERI PEMBELAJARAN — HEADER + FILTER PILLS + PENCARIAN */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
        gap: 12, marginBottom: 14,
      }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>
          Materi Pembelajaran Kelas 7
        </h2>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: '#ffffff', border: '1px solid #cbd5e1',
          borderRadius: 12, padding: '8px 12px',
          width: isMobile ? '100%' : 280,
        }}>
          <Search size={16} color="#94a3b8" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari materi atau bab..."
            style={{
              border: 'none', outline: 'none', flex: 1,
              fontSize: 13, color: '#0f172a', background: 'transparent',
            }}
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
      </div>

      {/* FILTER PILLS MAPEL */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 6, marginBottom: 18 }}>
        <button
          type="button"
          onClick={() => setFilterMapelKode('all')}
          style={filterPillStyle(filterMapelKode === 'all')}
        >
          Semua ({visibleMapels.length})
        </button>
        {visibleMapels.map((m) => (
          <button
            key={m.kode}
            type="button"
            onClick={() => setFilterMapelKode(m.kode)}
            style={filterPillStyle(filterMapelKode === m.kode)}
          >
            {m.nama}
          </button>
        ))}
      </div>

      {/* HASIL PENCARIAN LANGSUNG ATAU GRID KARTU MAPEL */}
      {searchTerm.trim() ? (
        searchResults.length === 0 ? (
          <div style={{
            background: '#ffffff', borderRadius: 18, border: '1px solid #e2e8f0',
            padding: 40, textAlign: 'center', color: '#64748b',
          }}>
            <Search size={40} color="#cbd5e1" style={{ marginBottom: 8 }} />
            <div style={{ fontSize: 15, fontWeight: 800, color: '#1e293b' }}>Materi tidak ditemukan</div>
            <div style={{ fontSize: 13, marginTop: 4 }}>Coba kata kunci lain seperti "Bilangan", "Kalor", "Deskripsi", atau "About Me".</div>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(300px, 1fr))',
            gap: 14,
          }}>
            {searchResults.map((bab) => (
              <div
                key={bab.babId}
                onClick={() => openBab(bab)}
                style={{
                  background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0',
                  padding: 16, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 8,
                  boxShadow: '0 3px 10px rgba(15,23,42,0.04)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: bab.mapelWarna }}>
                    {bab.mapelEmoji} {bab.mapelNama} · Semester {bab.semester}
                  </span>
                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>{bab.jumlahHalaman} hal</span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                  Bab {bab.babNomor}: {bab.judulBab}
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {(bab.subbab || []).map((s) => s.judul).slice(0, 2).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* GRID KARTU MATA PELAJARAN (SESUAI MOCKUP PASTEL HEADER + PROGRESS + LANJUT BELAJAR) */
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(245px, 1fr))',
          gap: 16,
        }}>
          {displayedMapels.map((m) => {
            const MapelIcon = MAPEL_ICONS[m.ikon] || BookOpen;
            const doneCount = m.babs.filter((b) => progress.babs?.[b.babId]?.completed).length;
            const pct = Math.round((doneCount / Math.max(1, m.babs.length)) * 100);
            const teacherCount = (teacherItemsByMapel[m.kode] || []).length;

            return (
              <div
                key={m.kode}
                onClick={() => {
                  setSelectedMapelKode(m.kode);
                  setMapelTab('jalur');
                  setSemesterFilter('all');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  background: '#ffffff',
                  borderRadius: 20,
                  border: `1.5px solid ${m.border}`,
                  overflow: 'hidden',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  boxShadow: '0 6px 18px rgba(15, 23, 42, 0.05)',
                  transition: 'transform 0.18s ease, box-shadow 0.18s ease',
                }}
              >
                {/* HEADER PASTEL + ICON + BADGE X BAB */}
                <div style={{
                  position: 'relative',
                  background: m.gradHeader,
                  padding: '20px 18px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                  <div style={{
                    width: 54, height: 54, borderRadius: 16,
                    background: 'rgba(255,255,255,0.88)',
                    border: `1px solid ${m.border}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: m.warna,
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                  }}>
                    <MapelIcon size={28} strokeWidth={2.2} />
                  </div>

                  <span style={{
                    fontSize: 11.5, fontWeight: 800,
                    padding: '4px 10px', borderRadius: 999,
                    background: 'rgba(255,255,255,0.92)',
                    color: m.warna,
                    border: `1px solid ${m.border}`,
                  }}>
                    {m.jumlahBab} Bab
                  </span>
                </div>

                {/* BODY KARTU */}
                <div style={{ padding: '16px 18px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <h3 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 800, color: '#0f172a' }}>
                      {m.judulKartu}
                    </h3>
                    <p style={{ margin: 0, fontSize: 12, color: '#64748b', lineHeight: 1.45 }}>
                      {m.deskripsi}
                    </p>
                  </div>

                  <div style={{ marginTop: 'auto', paddingTop: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 6 }}>
                      <span>{pct}% selesai</span>
                      <span style={{ color: m.warna }}>{doneCount}/{m.jumlahBab} Bab</span>
                    </div>
                    <div style={{ height: 7, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden', marginBottom: 12 }}>
                      <div style={{
                        width: `${Math.max(pct, doneCount > 0 ? 12 : 0)}%`,
                        height: '100%',
                        background: m.warna,
                        borderRadius: 999,
                      }} />
                    </div>

                    {teacherCount > 0 && (
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#4f46e5', marginBottom: 10 }}>
                        📝 +{teacherCount} Tugas/Kuis Kelas tersedia
                      </div>
                    )}

                    <button
                      type="button"
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: 12,
                        border: 'none',
                        background: '#2563eb',
                        color: '#ffffff',
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      Lanjut Belajar <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// =========================================================================
// STYLES HELPERS
// =========================================================================
const kpiCardStyle = {
  background: '#ffffff',
  borderRadius: 16,
  border: '1px solid #e2e8f0',
  padding: '14px 16px',
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  boxShadow: '0 2px 10px rgba(15,23,42,0.03)',
};

const kpiIconBox = (bg, color) => ({
  width: 42,
  height: 42,
  borderRadius: 12,
  background: bg,
  color,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
});

const kpiValueStyle = {
  fontSize: 20,
  fontWeight: 900,
  color: '#0f172a',
  lineHeight: 1.15,
};

const kpiLabelStyle = {
  fontSize: 11.5,
  fontWeight: 600,
  color: '#64748b',
  marginTop: 2,
};

const filterPillStyle = (active) => ({
  flexShrink: 0,
  padding: '7px 15px',
  borderRadius: 999,
  border: active ? 'none' : '1px solid #e2e8f0',
  background: active ? '#2563eb' : '#ffffff',
  color: active ? '#ffffff' : '#475569',
  fontSize: 12.5,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
  boxShadow: active ? '0 4px 12px rgba(37,99,235,0.28)' : 'none',
});

const tabBtnStyle = (active, color) => ({
  padding: '9px 15px',
  borderRadius: 10,
  border: 'none',
  cursor: 'pointer',
  fontSize: 12.5,
  fontWeight: 800,
  background: active ? '#ffffff' : 'transparent',
  color: active ? color : '#64748b',
  boxShadow: active ? '0 2px 8px rgba(15,23,42,0.08)' : 'none',
});

const semBadgeStyle = (sem) => ({
  fontSize: 11,
  fontWeight: 700,
  padding: '3px 9px',
  borderRadius: 999,
  background: sem === 1 ? '#eff6ff' : '#f5f3ff',
  color: sem === 1 ? '#1d4ed8' : '#6d28d9',
});

const statusBadgeStyle = (done, inProg) => ({
  fontSize: 11,
  fontWeight: 700,
  padding: '3px 9px',
  borderRadius: 999,
  background: done ? '#ecfdf5' : inProg ? '#fef3c7' : '#f1f5f9',
  color: done ? '#059669' : inProg ? '#b45309' : '#64748b',
});

const subbabBtnStyle = () => ({
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '9px 10px',
  borderRadius: 12,
  border: '1px solid #f1f5f9',
  background: '#f8fafc',
  cursor: 'pointer',
  transition: 'background 0.15s ease',
});

const subbabBadgeStyle = (bg, color) => ({
  width: 28,
  height: 28,
  borderRadius: 8,
  background: bg,
  color,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 12,
  fontWeight: 800,
  flexShrink: 0,
});

const toastStyle = {
  position: 'fixed',
  top: 20,
  right: 20,
  zIndex: 9999,
  background: '#0f172a',
  color: '#ffffff',
  padding: '12px 18px',
  borderRadius: 14,
  fontSize: 13,
  fontWeight: 700,
  boxShadow: '0 10px 28px rgba(15,23,42,0.28)',
};
