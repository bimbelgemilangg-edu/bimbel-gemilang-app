// src/pages/admin/OwnerFinance.jsx
// ============================================================
// PUSAT KOMANDO KEUANGAN OWNER — Tampilan Modern & Tenang ala My Wallet
// Semua koleksi dipantau REAL-TIME (onSnapshot) sehingga transaksi apa pun
// dari kasir/admin langsung tersinkron otomatis ke dashboard Owner.
// ============================================================
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../firebase';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import {
  Crown, LogOut, Eye, EyeOff, LayoutDashboard, CreditCard,
  Users, Scale, SlidersHorizontal, ChevronDown, ChevronUp, ArrowLeft, PlusCircle,
} from 'lucide-react';
import {
  normalisasiLog, normalisasiStudent, normalisasiTagihan, normalisasiTeacherLog,
} from './owner/keuanganOwnerUtils';
import { isAkunTrial } from '../../utils/akunTrialUtils';
import { bersihkanAkunTrialKadaluarsa } from '../../utils/bersihkanAkunTrial';
import PanelPosisi from './owner/PanelPosisi';
import PanelTransaksi from './owner/PanelTransaksi';
import PanelAnalisis from './owner/PanelAnalisis';
import PanelNeraca from './owner/PanelNeraca';
import PanelRekonsiliasi from './owner/PanelRekonsiliasi';
import PanelInputHonor from './owner/PanelInputHonor';
import FormTransaksiOwnerSatuPintu from './owner/FormTransaksiOwnerSatuPintu';
import PanelAudit from './owner/PanelAudit';
import PanelManajemenEksekutif from './owner/PanelManajemenEksekutif';
import PanelSimulasiKelas from './owner/PanelSimulasiKelas';
import PanelAuditMutasiOwner from './owner/PanelAuditMutasiOwner';

const TABS_UTAMA = [
  { id: 'posisi', label: 'Dashboard Keuangan', ikon: LayoutDashboard },
  { id: 'catat', label: 'Catat Transaksi', ikon: PlusCircle },
  { id: 'mutasi', label: 'Mutasi BSI & BCA', ikon: CreditCard },
  { id: 'honor', label: 'Honor Tentor', ikon: Users },
  { id: 'simulasi', label: 'Simulasi Kelas', ikon: Scale },
];

const TABS_LANJUTAN = [
  { id: 'analisis', label: '📈 Analisis Laba Rugi' },
  { id: 'transaksi', label: '🧾 Semua Transaksi' },
  { id: 'rekonsiliasi', label: '✅ Verifikasi Transfer' },
  { id: 'neraca', label: '🏦 Neraca & Laporan' },
  { id: 'manajemen', label: '🏛️ Ringkasan Eksekutif' },
  { id: 'audit', label: '🔍 Audit & Unduh' },
];

const OwnerFinance = () => {
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [privacyMode, setPrivacyMode] = useState(false);

  const [tab, setTab] = useState(() => {
    const diminta = new URLSearchParams(window.location.search).get('tab');
    const sah = [...TABS_UTAMA, ...TABS_LANJUTAN].map((t) => t.id);
    return sah.includes(diminta) ? diminta : 'posisi';
  });
  const [bukaMenuLanjutan, setBukaMenuLanjutan] = useState(() => {
    const diminta = new URLSearchParams(window.location.search).get('tab');
    return TABS_LANJUTAN.some((t) => t.id === diminta);
  });
  const [terakhirUpdate, setTerakhirUpdate] = useState(null);

  const [logsRaw, setLogsRaw] = useState([]);
  const [studentsRaw, setStudentsRaw] = useState([]);
  const [tagihanRaw, setTagihanRaw] = useState([]);
  const [teacherRaw, setTeacherRaw] = useState([]);
  const [koreksiRaw, setKoreksiRaw] = useState([]);
  const [settings, setSettings] = useState({});
  const [financeSettings, setFinanceSettings] = useState({});
  const [siap, setSiap] = useState({ logs: false, students: false, tagihan: false, teacher: false, settings: false });

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const tandaiSiap = (kunci) => setSiap((prev) => ({ ...prev, [kunci]: true }));

    const unsubLogs = onSnapshot(collection(db, 'finance_logs'), (snap) => {
      setLogsRaw(snap.docs);
      setTerakhirUpdate(Date.now());
      tandaiSiap('logs');
    }, () => tandaiSiap('logs'));

    const unsubStudents = onSnapshot(collection(db, 'students'), (snap) => {
      const semua = snap.docs.map(normalisasiStudent);
      bersihkanAkunTrialKadaluarsa(db, semua).catch(() => {});
      setStudentsRaw(snap.docs);
      setTerakhirUpdate(Date.now());
      tandaiSiap('students');
    }, () => tandaiSiap('students'));

    const unsubTagihan = onSnapshot(collection(db, 'finance_tagihan'), (snap) => {
      setTagihanRaw(snap.docs);
      setTerakhirUpdate(Date.now());
      tandaiSiap('tagihan');
    }, () => tandaiSiap('tagihan'));

    const unsubTeacher = onSnapshot(collection(db, 'teacher_logs'), (snap) => {
      setTeacherRaw(snap.docs);
      setTerakhirUpdate(Date.now());
      tandaiSiap('teacher');
    }, () => tandaiSiap('teacher'));

    const unsubSettings = onSnapshot(doc(db, 'settings', 'global_config'), (snap) => {
      setSettings(snap.exists() ? snap.data() : {});
      tandaiSiap('settings');
    }, () => tandaiSiap('settings'));

    const unsubFinSett = onSnapshot(doc(db, 'finance_settings', 'umum'), (snap) => {
      setFinanceSettings(snap.exists() ? snap.data() : {});
    }, () => {});

    const unsubKoreksi = onSnapshot(collection(db, 'koreksi_data_log'), (snap) => {
      setKoreksiRaw(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {});

    return () => {
      unsubLogs(); unsubStudents(); unsubTagihan(); unsubTeacher(); unsubSettings(); unsubFinSett(); unsubKoreksi();
    };
  }, []);

  const logs = useMemo(() => logsRaw.map(normalisasiLog), [logsRaw]);
  const students = useMemo(
    () => studentsRaw.map(normalisasiStudent).filter((s) => !isAkunTrial(s)),
    [studentsRaw]
  );
  const tagihanList = useMemo(() => tagihanRaw.map(normalisasiTagihan), [tagihanRaw]);
  const teacherLogs = useMemo(() => teacherRaw.map(normalisasiTeacherLog), [teacherRaw]);

  const handleLogout = useCallback(() => {
    if (window.confirm('Keluar dari Portal Owner?')) {
      localStorage.removeItem('isOwnerLoggedIn');
      localStorage.removeItem('role');
      navigate('/');
    }
  }, [navigate]);

  const rp = useCallback((num) => (
    privacyMode ? 'Rp ••••••••' : 'Rp ' + Math.round(num || 0).toLocaleString('id-ID')
  ), [privacyMode]);

  const semuaSiap = siap.logs && siap.students && siap.tagihan && siap.teacher && siap.settings;

  if (!semuaSiap) {
    return (
      <div style={styles.wrapper}>
        <div style={{ textAlign: 'center', padding: 80, color: '#64748b' }}>
          <div style={styles.spinner} />
          <p style={{ fontWeight: 600, fontSize: 13 }}>Menyambungkan ke buku kas &amp; mutasi bank real-time...</p>
        </div>
        <style>{`@keyframes spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  const panelProps = {
    logs, students, tagihanList, teacherLogs, koreksiLogs: koreksiRaw, settings, financeSettings,
    rp, isMobile, privacyMode, onPindahTab: setTab,
  };

  const tabLanjutanAktif = TABS_LANJUTAN.some((x) => x.id === tab);

  return (
    <div style={styles.wrapper}>
      <div style={styles.mainContent(isMobile)}>
        {/* TOP HEADER ALA MODERN FINANCIAL DASHBOARD */}
        <div style={styles.topHeader(isMobile)}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={styles.brandIcon}>
              <Crown size={20} color="#fde047" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h1 style={styles.pageTitle(isMobile)}>Keuangan Bimbel Gemilang</h1>
                <span style={styles.liveChip}>
                  <span style={styles.liveDot} /> LIVE · Tersambung Admin
                </span>
              </div>
              <p style={styles.subtitle}>
                Pantau saldo BSI, BCA, kasir admin, arus kas bulanan, dan rekonsiliasi secara real-time.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => navigate('/admin/dashboard')} style={styles.btnGhost}>
              <ArrowLeft size={14} /> Dashboard Admin
            </button>
            <button type="button" onClick={() => navigate('/owner/settings')} style={styles.btnGhost}>
              ⚙️ Pengaturan
            </button>
            <button type="button" onClick={() => setPrivacyMode((p) => !p)} style={styles.privacyBtn(privacyMode)}>
              {privacyMode ? <><Eye size={14} /> Tampilkan</> : <><EyeOff size={14} /> Sembunyikan</>}
            </button>
            <button type="button" onClick={handleLogout} style={styles.btnLogout}>
              <LogOut size={14} /> Keluar
            </button>
          </div>
        </div>

        {/* NAVIGASI TAB BERSIH & RINGKAS */}
        <div style={styles.navCard}>
          <div style={styles.subTabBar}>
            {TABS_UTAMA.map((t) => {
              const Icon = t.ikon;
              const aktif = tab === t.id;
              return (
                <button key={t.id} type="button" onClick={() => setTab(t.id)} style={styles.subTab(aktif)}>
                  <Icon size={15} /> {t.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setBukaMenuLanjutan((v) => !v)}
              style={{
                ...styles.subTab(tabLanjutanAktif),
                marginLeft: isMobile ? 0 : 'auto',
                background: tabLanjutanAktif ? '#eff6ff' : '#f8fafc',
                color: tabLanjutanAktif ? '#1d4ed8' : '#475569',
                border: tabLanjutanAktif ? '1.5px solid #3b82f6' : '1px dashed #cbd5e1',
              }}
            >
              <SlidersHorizontal size={14} />
              Menu Lanjutan
              {bukaMenuLanjutan ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>

          {bukaMenuLanjutan && (
            <div style={styles.subTabLanjutan}>
              {TABS_LANJUTAN.map((t) => (
                <button key={t.id} type="button" onClick={() => setTab(t.id)} style={styles.subTabKecil(tab === t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* PANEL AKTIF */}
        {tab === 'posisi' && (
          <PanelPosisi {...panelProps} terakhirUpdate={terakhirUpdate} />
        )}
        {tab === 'catat' && (
          <FormTransaksiOwnerSatuPintu logs={logs} rp={rp} isMobile={isMobile} onPindahTab={setTab} />
        )}
        {tab === 'mutasi' && (
          <PanelAuditMutasiOwner {...panelProps} />
        )}
        {tab === 'honor' && (
          <PanelInputHonor {...panelProps} />
        )}
        {tab === 'simulasi' && (
          <PanelSimulasiKelas {...panelProps} />
        )}
        {tab === 'manajemen' && (
          <PanelManajemenEksekutif {...panelProps} onBukaTabSimulasi={() => setTab('simulasi')} />
        )}
        {tab === 'transaksi' && (
          <PanelTransaksi logs={logs} rp={rp} isMobile={isMobile} />
        )}
        {tab === 'rekonsiliasi' && (
          <PanelRekonsiliasi logs={logs} rp={rp} isMobile={isMobile} />
        )}
        {tab === 'audit' && (
          <PanelAudit logs={logs} rp={rp} isMobile={isMobile} onPindahTab={setTab} />
        )}
        {tab === 'analisis' && (
          <PanelAnalisis {...panelProps} privacyMode={privacyMode} />
        )}
        {tab === 'neraca' && (
          <PanelNeraca {...panelProps} />
        )}
      </div>

      <style>{`
        @keyframes spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}
        @keyframes pulse-dot{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.4;transform:scale(0.8)}}
      `}</style>
    </div>
  );
};

const styles = {
  wrapper: { background: '#f4f7fe', minHeight: '100vh' },
  mainContent: (m) => ({ padding: m ? '14px 12px 40px' : '22px 28px 48px', width: '100%', maxWidth: 1320, margin: '0 auto', boxSizing: 'border-box' }),
  spinner: { width: 38, height: 38, border: '4px solid #e2e8f0', borderTop: '4px solid #2563eb', borderRadius: '50%', animation: 'spin 0.9s linear infinite', margin: '0 auto 14px' },

  topHeader: (m) => ({
    display: 'flex', justifyContent: 'space-between', alignItems: m ? 'flex-start' : 'center',
    flexDirection: m ? 'column' : 'row', gap: 14,
    background: '#ffffff', borderRadius: 20, padding: m ? '16px' : '18px 22px',
    border: '1px solid #e2e8f0', boxShadow: '0 4px 20px rgba(15, 23, 42, 0.04)',
    marginBottom: 16,
  }),
  brandIcon: {
    width: 44, height: 44, borderRadius: 14, flexShrink: 0,
    background: 'linear-gradient(135deg, #0f2557 0%, #2563eb 100%)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
  },
  pageTitle: (m) => ({ margin: 0, color: '#0f172a', fontSize: m ? 17.5 : 20, fontWeight: 900, letterSpacing: '-0.2px' }),
  subtitle: { color: '#64748b', fontSize: 12, margin: '3px 0 0', lineHeight: 1.5 },
  liveChip: {
    display: 'inline-flex', alignItems: 'center', gap: 6,
    fontSize: 10.5, fontWeight: 800, color: '#15803d', background: '#dcfce7',
    padding: '3px 10px', borderRadius: 999,
  },
  liveDot: {
    width: 7, height: 7, borderRadius: '50%', background: '#16a34a',
    display: 'inline-block', animation: 'pulse-dot 1.8s infinite',
  },

  btnGhost: {
    display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 12px',
    borderRadius: 10, border: '1px solid #e2e8f0', background: '#f8fafc',
    color: '#334155', fontSize: 12, fontWeight: 700, cursor: 'pointer',
  },
  privacyBtn: (on) => ({
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 13px',
    borderRadius: 10, border: on ? '1.5px solid #0f172a' : '1px solid #cbd5e1',
    background: on ? '#0f172a' : '#ffffff', color: on ? '#ffffff' : '#0f172a',
    cursor: 'pointer', fontWeight: 700, fontSize: 12,
  }),
  btnLogout: {
    display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 12px',
    background: '#fff1f2', color: '#be123c', border: '1px solid #fecdd3',
    borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 12,
  },

  navCard: {
    background: '#ffffff', borderRadius: 16, padding: '10px 12px',
    border: '1px solid #e2e8f0', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
    marginBottom: 18,
  },
  subTabBar: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  subTab: (aktif) => ({
    display: 'inline-flex', alignItems: 'center', gap: 7,
    padding: '9px 15px', borderRadius: 12, cursor: 'pointer', fontWeight: 800, fontSize: 12.5, whiteSpace: 'nowrap',
    border: aktif ? 'none' : '1px solid transparent',
    background: aktif ? 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)' : 'transparent',
    color: aktif ? '#ffffff' : '#475569',
    boxShadow: aktif ? '0 4px 12px rgba(37, 99, 235, 0.25)' : 'none',
  }),
  subTabLanjutan: {
    display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10, paddingTop: 10,
    borderTop: '1px dashed #e2e8f0',
  },
  subTabKecil: (aktif) => ({
    padding: '7px 12px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 11.5,
    border: aktif ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
    background: aktif ? '#eff6ff' : '#f8fafc',
    color: aktif ? '#1d4ed8' : '#475569',
  }),
};

export default OwnerFinance;
