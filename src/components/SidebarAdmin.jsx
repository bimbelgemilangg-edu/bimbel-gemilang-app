/* global __BUILD_STAMP__ */
// src/components/SidebarAdmin.jsx
// ============================================================
// Sidebar admin -- termasuk menu BARU "Manajer Buku Digital"
// (/admin/buku) di grup MATERI (BUKU DIGITAL).
// ============================================================

import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu, X, LayoutDashboard, Users, GraduationCap, Calendar, CreditCard, FileText, Settings, LogOut, BookOpen, ClipboardList, Globe, TrendingUp, UserPlus, DollarSign, FileUp, Briefcase, Brain, Rocket, ClipboardCheck, Sparkles, BarChart3, Trophy, UploadCloud, Trash2, FolderTree, BookMarked, GitMerge, Archive, Crown, Lock, Receipt, KeyRound, Key, History, Wallet, Toolbox, Library, Landmark, Target, LineChart, BookUp, Scale, FileSpreadsheet, CheckCircle, FileQuestion, Camera, Calculator,
} from 'lucide-react';
import { db } from '../firebase';
import {
  collection, getDocs, query, where, getCountFromServer,
  doc, setDoc, increment, serverTimestamp,
} from 'firebase/firestore';
import { isOwnerSession } from '../utils/roleAkses';
// 🔥 BARU: jendela bayar honor (7 hari terakhir bulan) untuk menu owner.
import { isJendelaBayar, tanggalLokalHariIni } from '../pages/admin/owner/keuanganOwnerUtils';
// 🔥 BARU (pemisahan akun Admin): sidebar sekarang tahu SIAPA yang
// sedang login (nama + peran), bukan cuma label generik "Admin".
import {
  ambilSesiAdmin, hapusSesiAdmin, isManajerSession, LABEL_PERAN_ADMIN,
} from '../utils/adminAuth';
import { catatAudit, KATEGORI } from '../utils/auditLog';
import { isAkunTrial } from '../utils/akunTrialUtils';
import { bersihkanAkunTrialKadaluarsa } from '../utils/bersihkanAkunTrial';

const SidebarAdmin = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [badgePiutang, setBadgePiutang] = useState(0);
  const [badgeSiswaBaru, setBadgeSiswaBaru] = useState(0);
  const [badgePendaftaran, setBadgePendaftaran] = useState(0);
  const [badgeLamaranTentor, setBadgeLamaranTentor] = useState(0);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (!mobile) setIsOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const KEY_BADGE = 'gemilang:admin-badges';
    const fetchBadges = async () => {
      try {
        // HEMAT KUOTA: badge di-cache 30 menit di sessionStorage agar tab Admin
        // tidak berulang kali menyapu seluruh koleksi `students` setiap beberapa menit.
        const c = sessionStorage.getItem(KEY_BADGE);
        if (c) {
          const b = JSON.parse(c);
          if (Date.now() - (b.t || 0) < 1800000) {
            setBadgePiutang(b.piutang || 0);
            setBadgeSiswaBaru(b.baru || 0);
            setBadgePendaftaran(b.pendaftaran || 0);
            setBadgeLamaranTentor(b.lamaran || 0);
            return;
          }
        }
        const snap = await getDocs(collection(db, "students"));
        const siswaRaw = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        // 🧹 Jalankan pembersihan otomatis akun Trial kadaluarsa di latar belakang
        bersihkanAkunTrialKadaluarsa(db, siswaRaw).catch(() => {});

        let piutang = 0, baru = 0;
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

        siswaRaw.forEach(s => {
          if (isAkunTrial(s)) return; // Akun Trial tidak pernah dihitung ke piutang/siswa baru belum bayar
          const sisa = (parseInt(s.totalTagihan || 0)) - (parseInt(s.totalBayar || 0));
          if (sisa > 0) piutang++;
          const createdAt = s.createdAt?.toDate?.() || new Date();
          if (createdAt >= sevenDaysAgo && parseInt(s.totalBayar || 0) === 0) baru++;
        });

        setBadgePiutang(piutang);
        setBadgeSiswaBaru(baru);

        const pendingQuery = query(collection(db, "online_registrations"), where("paymentStatus", "==", "pending"));
        const countSnap = await getCountFromServer(pendingQuery);
        setBadgePendaftaran(countSnap.data().count);

        const lamaranBaruQuery = query(collection(db, "tutor_applications"), where("status", "==", "baru"));
        const lamaranCountSnap = await getCountFromServer(lamaranBaruQuery);
        setBadgeLamaranTentor(lamaranCountSnap.data().count);

        sessionStorage.setItem(KEY_BADGE, JSON.stringify({
          t: Date.now(),
          piutang,
          baru,
          pendaftaran: countSnap.data().count,
          lamaran: lamaranCountSnap.data().count,
        }));
      } catch { /* silent */ }
    };
    fetchBadges();
    const interval = setInterval(fetchBadges, 1800000);
    return () => clearInterval(interval);
  }, []);

  const handleLogout = () => {
    if (window.confirm("Keluar dari Dashboard Admin?")) {
      // 🔥 BARU: catat siapa yang keluar SEBELUM sesinya dihapus, supaya
      // jejak audit tetap tahu aktor-nya (bukan "tak-diketahui").
      catatAudit('logout', { kategori: KATEGORI.AUTH, target: 'Keluar dari Portal Admin' });
      hapusSesiAdmin();
      localStorage.clear();
      navigate('/');
    }
  };

  const handleLinkClick = () => {
    if (isMobile) setIsOpen(false);
  };

  // 🔥 BARU (beres-beres sidebar 2026-10-01): catat setiap klik menu ke
  // koleksi `statistik_menu`. Tujuannya sederhana: bulan depan keputusan
  // "menu ini masih dipakai atau tidak" diambil dari FAKTA klik, bukan
  // dari rasa bingung. Fire-and-forget: kegagalan mencatat TIDAK boleh
  // mengganggu navigasi.
  const rekamKlikMenu = (path, label) => {
    try {
      const polos = String(path).replace(/[?#].*$/, '');
      const slug = polos.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'root';
      setDoc(doc(db, 'statistik_menu', slug), {
        path: polos,
        label,
        klik: increment(1),
        terakhir: serverTimestamp(),
      }, { merge: true }).catch(() => {});
    } catch { /* navigasi jangan pernah gagal karena statistik */ }
  };

  const isActive = (path) => {
    // 🔥 UPGRADE: link dengan query (mis. /admin/finance?tab=kasir)
    // dianggap aktif hanya kalau pathname + query-nya cocok -- biar
    // "Tutup Kasir" tidak ikut menyala saat admin buka tab Dashboard.
    if (path.includes('?')) {
      return (location.pathname + location.search).startsWith(path);
    }
    if (path === '/admin') return location.pathname === '/admin';
    if (path === '/admin/finance' && location.search) {
      // Tab finance non-default aktif -> menu "Keuangan" biasa tidak menyala.
      return false;
    }
    return location.pathname.startsWith(path);
  };

  // 🔥 UPGRADE (pemisahan hak akses): Owner = super admin (lihat semua +
  // grup OWNER). Admin kasir = menu operasional harian saja; menu yang
  // membocorkan keuangan besar (Gaji Guru, Pengaturan/global, Portal
  // Owner) DISEMBUNYIKAN dari kasir.
  const owner = isOwnerSession();
  // 🔥 BARU (pemisahan akun Admin): identitas staf yang sedang login.
  // Manajer mendapat grup menu KEAMANAN (kelola akun + jejak audit).
  const manajer = isManajerSession();
  const sesiAdmin = ambilSesiAdmin();
  const namaTampil = owner
    ? 'Owner'
    : (sesiAdmin?.nama || (sesiAdmin?.peran === 'legacy' ? 'Admin (akun bersama)' : 'Admin'));
  const peranTampil = owner
    ? 'Owner (Super Admin)'
    : (LABEL_PERAN_ADMIN[sesiAdmin?.peran] || 'Admin Kasir');
  const inisialNama = (namaTampil || 'A')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'A';

  const menuGroups = [
    {
      label: 'UTAMA',
      items: [
        { name: 'Dashboard', path: '/admin', icon: <LayoutDashboard size={18} /> },
        { name: 'Jadwal Harian', path: '/admin/schedule', icon: <Calendar size={18} /> },
        { name: 'Presensi & Log', path: '/admin/daily-log', icon: <ClipboardList size={18} /> },
      ]
    },
    {
      label: 'AKADEMIK',
      items: [
        { name: 'Kelola Siswa', path: '/admin/students', icon: <Users size={18} />, badge: badgeSiswaBaru > 0 ? badgeSiswaBaru : null, badgeColor: '#3b82f6' },
        { name: 'Manajemen Absensi', path: '/admin/attendance', icon: <ClipboardCheck size={18} /> },
        { name: 'Kelola Guru', path: '/admin/teachers', icon: <GraduationCap size={18} /> },
        { name: 'Sesi & Validasi Guru', path: '/admin/teachers/sesi', icon: <CheckCircle size={18} /> },
        { name: 'Galeri Mengajar', path: '/admin/teachers/galeri', icon: <Camera size={18} /> },
        { name: 'E-Learning (Modul & Kuis Guru)', path: '/guru/modul', icon: <BookOpen size={18} /> },
        { name: 'Rapor & Prestasi', path: '/admin/raport', icon: <BarChart3 size={18} /> },
        { name: 'Simulasi SNBP & TKA (SMA)', path: '/admin/snbp-simulasi', icon: <Landmark size={18} /> },
      ]
    },
    {
      label: 'PENDAFTARAN & KASIR',
      items: [
        { name: 'Kalkulator Harga Pro', path: '/admin/kalkulator-harga', icon: <Calculator size={18} /> },
        { name: 'Keuangan Siswa', path: '/admin/finance', icon: <CreditCard size={18} />, badge: badgePiutang > 0 ? badgePiutang : null, badgeColor: '#ef4444' },
        { name: 'Kwitansi Kasir', path: '/admin/finance?tab=kwitansi', icon: <Receipt size={18} /> },
        { name: 'Pendaftaran Online', path: '/admin/pendaftaran', icon: <UserPlus size={18} />, badge: badgePendaftaran > 0 ? badgePendaftaran : null, badgeColor: '#f59e0b' },
      ]
    },
    {
      label: 'PERPUSTAKAAN & PERKAKAS',
      items: [
        { name: 'Jadwal & Token TryOut', path: '/admin/event-tryout', icon: <Key size={18} /> },
        { name: 'Bank Soal & TryOut', path: '/admin/tobk-publik', icon: <Trophy size={18} /> },
        { name: 'Upload Modul & Materi', path: '/guru/modul/materi', icon: <FileUp size={18} /> },
        { name: 'Buat Kuis Interaktif', path: '/guru/modul/quiz', icon: <FileQuestion size={18} /> },
        { name: 'Perpustakaan Digital', path: '/admin/perpustakaan', icon: <Library size={18} /> },
        { name: 'Import Soal (AI & UTBK)', path: '/admin/bank-soal/import', icon: <FileUp size={18} /> },
        { name: 'Perkakas & Modul AI', path: '/admin/perkakas', icon: <Toolbox size={18} /> },
      ]
    },
    ...(owner ? [{
      label: '🏛️ PUSAT KOMANDO OWNER',
      items: [
        { name: 'Mutasi Bank (m-Banking)', path: '/owner/finance?tab=mutasi', icon: <CreditCard size={18} /> },
        { name: 'Simulasi Pecah Kelas', path: '/owner/finance?tab=simulasi', icon: <Scale size={18} /> },
        { name: 'Ringkasan Eksekutif', path: '/owner/finance?tab=manajemen', icon: <Crown size={18} /> },
        { name: 'Posisi Kas & Bank', path: '/owner/finance?tab=posisi', icon: <DollarSign size={18} /> },
        { name: 'Pengaturan Global', path: '/owner/settings', icon: <Settings size={18} /> },
      ],
    }] : [
      {
        label: '👑 KHUSUS OWNER',
        items: [
          { name: 'Portal Owner (PIN)', path: '/login-owner', icon: <Crown size={18} /> },
        ],
      }
    ]),
    ...((owner || manajer) ? [{
      label: '🔐 KEAMANAN',
      items: [
        { name: 'Pengguna Admin', path: '/admin/pengguna', icon: <KeyRound size={18} /> },
        { name: 'Jejak Aktivitas', path: '/admin/audit', icon: <History size={18} /> },
      ]
    }] : []),
    {
      label: 'PENGATURAN',
      items: [
        { name: 'Pengaturan Admin', path: '/admin/settings', icon: <Settings size={18} /> },
      ]
    }
  ];

  return (
    <>
      {isMobile && (
        <button onClick={() => setIsOpen(!isOpen)} style={styles.hamburger(isOpen)}>
          {isOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      )}

      {isOpen && isMobile && (
        <div onClick={() => setIsOpen(false)} style={styles.overlay} />
      )}

      <aside style={styles.sidebar(isOpen, isMobile)}>
        <div style={styles.logoSection}>
          <div style={styles.logoRing}>
            <img src="/pwa-192x192.png" alt="Logo Bimbel Gemilang" style={styles.logoImg} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={styles.logoTitle}>BIMBEL GEMILANG</h3>
            <p style={styles.logoSub}>Pusat Komando Operasional</p>
            <span style={styles.buildBadge}>v2.0 · {typeof __BUILD_STAMP__ !== 'undefined' ? __BUILD_STAMP__ : 'dev'}</span>
          </div>
        </div>

        <nav style={styles.nav}>
          {menuGroups.map((group, gIdx) => (
            <div key={gIdx} style={styles.menuGroup}>
              <span style={styles.groupLabel}>{group.label}</span>
              {group.items.map((item) => {
                const active = isActive(item.path);
                return (
                  <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => { rekamKlikMenu(item.path, item.name); handleLinkClick(); }}
                  style={styles.navLink(active)}
                >
                    <span style={styles.navIcon(active)}>{item.icon}</span>
                    <span style={styles.navText(active)}>{item.name}</span>
                    {item.badge && <span style={styles.badge(item.badgeColor)}>{item.badge}</span>}
                    {active && <div style={styles.activeDot} />}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div style={styles.footer}>
          <div style={styles.userInfo}>
            {/* 🔥 BARU: avatar inisial nama asli, bukan huruf "A" generik.
                Sekarang jelas SIAPA yang sedang memegang sesi ini. */}
            <div style={styles.userAvatar(owner)}>{owner ? '👑' : inisialNama}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={styles.userName} title={namaTampil}>{namaTampil}</div>
              <div style={styles.userRole}>{peranTampil}</div>
              {/* Peringatan halus selama masih ada yang pakai password
                  bersama -- identitasnya tidak jelas di jejak audit. */}
              {!owner && sesiAdmin?.peran === 'legacy' && (
                <div style={styles.warnLegacy} title="Anda masuk tanpa username, jadi aksi Anda tercatat sebagai 'akun bersama'. Minta Owner/Manajer membuatkan akun sendiri.">
                  ⚠ akun bersama
                </div>
              )}
            </div>
          </div>
          <button onClick={handleLogout} style={styles.btnLogout}>
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </aside>
    </>
  );
};

const styles = {
  hamburger: (open) => ({
    position: 'fixed', top: 12, left: open ? 176 : 12, zIndex: 1100,
    background: '#1e293b', color: '#fbbf24', border: '2px solid #fbbf24',
    borderRadius: 10, padding: '8px 10px', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    transition: 'left 0.3s ease', boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
  }),
  overlay: {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(2px)', zIndex: 999
  },
  sidebar: (open, mobile) => ({
    width: 236,
    background: 'linear-gradient(180deg, #1e1145 0%, #151030 50%, #0f172a 100%)',
    height: '100vh',
    position: 'fixed', left: 0, top: 0, zIndex: 1000,
    display: 'flex', flexDirection: 'column',
    transform: mobile ? (open ? 'translateX(0)' : 'translateX(-100%)') : 'translateX(0)',
    transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    boxShadow: '4px 0 24px rgba(0,0,0,0.45)', overflow: 'hidden'
  }),
  logoSection: {
    padding: '20px 16px 16px',
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    borderBottom: '1px solid rgba(255,255,255,0.08)',
    background: 'rgba(255,255,255,0.02)'
  },
  logoRing: {
    padding: 2.5,
    borderRadius: 14,
    background: 'linear-gradient(135deg, #fbbf24, #f59e0b, #7c3aed)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 14px rgba(251,191,36,0.3)',
    flexShrink: 0
  },
  logoImg: {
    width: 48,
    height: 48,
    borderRadius: 12,
    objectFit: 'cover',
    display: 'block'
  },
  logoTitle: {
    margin: 0,
    color: '#fbbf24',
    fontSize: 14,
    fontWeight: 900,
    letterSpacing: 1.1,
    lineHeight: 1.2
  },
  logoSub: {
    margin: '2px 0 0',
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: 500
  },
  buildBadge: {
    display: 'inline-block',
    marginTop: 3,
    fontSize: 8.5,
    fontWeight: 700,
    color: '#cbd5e1',
    background: 'rgba(255,255,255,0.08)',
    padding: '1px 6px',
    borderRadius: 999
  },
  nav: { flex: 1, overflowY: 'auto', padding: '8px 0' },
  menuGroup: { marginBottom: 2 },
  groupLabel: { display: 'block', padding: '14px 18px 5px', fontSize: 9.5, fontWeight: 'bold', color: '#64748b', textTransform: 'uppercase', letterSpacing: 1.5 },
  navLink: (active) => ({
    display: 'flex',
    alignItems: 'center',
    padding: '9px 14px',
    margin: '2px 8px',
    borderRadius: 10,
    textDecoration: 'none',
    background: active ? 'linear-gradient(90deg, rgba(124,58,237,0.35) 0%, rgba(251,191,36,0.12) 100%)' : 'transparent',
    border: active ? '1px solid rgba(251,191,36,0.3)' : '1px solid transparent',
    transition: 'all 0.2s ease',
    position: 'relative',
    cursor: 'pointer'
  }),
  navIcon: (active) => ({ marginRight: 10, color: active ? '#fbbf24' : '#94a3b8', transition: '0.2s', display: 'flex' }),
  navText: (active) => ({ fontSize: 12.5, fontWeight: active ? '700' : '500', color: active ? '#fbbf24' : '#cbd5e1', flex: 1 }),
  activeDot: { width: 6, height: 6, borderRadius: '50%', background: '#fbbf24', position: 'absolute', right: 12, boxShadow: '0 0 8px #fbbf24' },
  badge: (color) => ({ background: color, color: 'white', padding: '2px 7px', borderRadius: 10, fontSize: 9.5, fontWeight: 'bold', minWidth: 18, textAlign: 'center' }),
  footer: { padding: '16px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 12 },
  userInfo: { display: 'flex', alignItems: 'center', gap: 10 },
  // 🔥 BARU: warna avatar membedakan Owner (emas) dari staf admin (biru),
  // jadi sekali lirik langsung kelihatan siapa yang pegang sesi ini.
  userAvatar: (owner) => ({
    width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
    background: owner ? 'linear-gradient(135deg, #fbbf24, #f59e0b)' : 'linear-gradient(135deg, #60a5fa, #2563eb)',
    color: owner ? '#0f172a' : '#ffffff',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontWeight: 'bold', fontSize: owner ? 14 : 12, letterSpacing: 0.3,
  }),
  // Nama asli bisa panjang -> dipotong rapi, jangan mendesak tombol Keluar.
  userName: {
    color: '#e2e8f0', fontSize: 12, fontWeight: '600',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 150,
  },
  userRole: { color: '#64748b', fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 150 },
  warnLegacy: {
    color: '#fbbf24', fontSize: 9, fontWeight: 700, marginTop: 2,
    background: 'rgba(245,158,11,0.13)', border: '1px solid rgba(245,158,11,0.3)',
    borderRadius: 5, padding: '1px 5px', display: 'inline-block', cursor: 'help',
  },
  btnLogout: { width: '100%', padding: '10px', background: 'rgba(239,68,68,0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, cursor: 'pointer', fontWeight: '600', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, transition: '0.2s' }
};

export default SidebarAdmin;