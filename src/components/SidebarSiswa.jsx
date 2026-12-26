// src/components/SidebarSiswa.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LogOut, X, Home, BarChart2, BookOpen, Wallet, Trophy, TrendingUp, GraduationCap, Calendar, ClipboardCheck, Hash, Library, Target, Rocket, Flame, Camera, Compass,
} from 'lucide-react';
import { useProfilSiswa } from '../utils/profilSiswa';
import { useDataTargetKampus } from '../services/dataTargetKampus';
import { deteksiJenjangUjianAkhir } from '../utils/jalurUjianAiConfig';
import { deteksiTingkatSiswa } from '../utils/tingkatSiswa';
import TombolInstallPwa from './TombolInstallPwa';

// Logo dari folder public
const LogoBimbel = "/logo-gemilang.png";

const SidebarSiswa = ({ activeMenu, setActiveMenu, isOpen, setIsOpen }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);
  // 🔥 BARU (2026-10-05): nama & kelas diambil dari profil yang MENYEGARKAN
  // diri dari Firestore (src/utils/profilSiswa.js), bukan salinan
  // localStorage saat login -- sebelumnya nama yang dibenarkan admin tidak
  // pernah berubah di sidebar sampai siswa logout-login.
  const profil = useProfilSiswa();
  const studentData = {
    name: profil.nama || 'Siswa',
    nim: localStorage.getItem('studentNim') || localStorage.getItem('studentId') || '',
    kelas: profil.kelas || localStorage.getItem('studentGrade') || '',
    fotoUrl: profil.fotoUrl || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentFotoUrl') : '') || '',
  };

  // ===== EFFECTS =====
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // ===== MENU — DIKELOMPOKKAN & DIURUTKAN ULANG =====
  // 🔥 Sebelumnya menu ditumpuk berurutan tanpa pengelompokan (Dashboard,
  // E-Learning, Smart Raport, Leaderboard, Nilai, Keuangan, Jadwal — urutan
  // acak, gak ada logika jelas). Sekarang dikelompokkan berdasarkan
  // kegunaan sehari-hari, dari yang paling sering dipakai ke yang paling
  // jarang: BELAJAR (aktivitas harian) -> PERFORMA (pantau hasil) ->
  // LAINNYA (administratif, jarang dibuka).
  // 🔥 BARU (2026-10-10): menu Target Kampusku hanya muncul bila siswa
  // benar-benar didaftarkan admin (kelas 12 + fitur aktif + dokumen target
  // ada). SD/SMP/kelas lain: hook mengembalikan null dan grup ini tidak
  // pernah ada -- mereka tidak "tersentuh" sama sekali.
  const keadaanTarget = useDataTargetKampus(
    localStorage.getItem('studentId') || localStorage.getItem('studentNim') || '',
    { jenjang: profil.jenjang, kelasSekolah: profil.kelasSekolah || profil.kelas },
  );

  // 🚀 Jalur Ujian AI & Deteksi Jenjang Paten
  const kelasCek = profil.kelas || profil.kelasSekolah || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') || localStorage.getItem('studentKelas') : '');
  const jenjangCek = profil.jenjang || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') : '');
  const targetUjianAi = deteksiJenjangUjianAkhir({ ...profil, kelas: kelasCek, jenjang: jenjangCek });
  const infoTingkat = deteksiTingkatSiswa({ ...profil, kelas: kelasCek, kelasSekolah: kelasCek, jenjang: jenjangCek });

  const menuGroups = [
    {
      label: null,
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: <Home size={18} />, path: '/siswa/dashboard', color: '#3b82f6' },
      ],
    },
    // 🎯 TARGET PTN & PEMINATAN: Terbuka untuk seluruh jenjang SMA (Kelas 10, 11, 12). Pendampingan TKA/SNBT tetap khusus Kelas 12.
    ...(infoTingkat.bisaAksesTargetKampus ? [{
      label: 'PEMINATAN & UNIVERSITAS',
      items: [
        { id: 'target-kampus', label: 'Target Kampusku', icon: <Target size={18} />, path: '/siswa/target-kampus', color: '#0d9488', badge: 'PTN' },
        { id: 'katalog-ptn', label: 'Daftar Universitas', icon: <GraduationCap size={18} />, path: '/siswa/katalog-ptn', color: '#0f766e', badge: '173 PTN' },
        { id: 'minat-bakat', label: 'Peminatan Universitas', icon: <Compass size={18} />, path: '/siswa/minat-bakat', color: '#7c3aed', badge: 'RIASEC' },
      ],
    }] : []),
    {
      label: 'BELAJAR',
      items: [
        // 🚀 Kelas Pendampingan: Jalur khusus pendampingan TKA SD, TKA SMP, dan UTBK SNBT
        ...(targetUjianAi ? [{
          id: 'pendampingan',
          label: 'Kelas Pendampingan',
          icon: <Rocket size={18} />,
          path: '/siswa/pendampingan',
          color: '#0d9488',
          badge: targetUjianAi.labelBadge,
        }] : []),
        // 📅 Try Out Terjadwal: Try out resmi dari tentor / admin (konten disaring sesuai jenjang)
        { id: 'tryout', label: 'Try Out Terjadwal', icon: <Calendar size={18} />, path: '/siswa/tryout', color: '#f59e0b', badge: 'Jadwal' },
        { id: 'latihan-harian', label: 'Latihan Harian', icon: <Flame size={18} />, path: '/siswa/latihan-harian', color: '#dc2626' },
        // 📖 E-Learning Reguler: Ruang belajar per mata pelajaran (Materi Belajar + Latihan & Kuis)
        { id: 'elearning', label: 'E-Learning Reguler', icon: <BookOpen size={18} />, path: '/siswa/elearning', color: '#4f46e5', badge: 'Mapel' },
        // 📚 Modul Belajar: UTBK untuk Kelas 12 SMA, TKA SMP untuk Kelas 9, TKA SD untuk Kelas 6
        ...((infoTingkat.isKelas12 || infoTingkat.isKelas9 || infoTingkat.isKelas6) ? [{
          id: 'modul',
          label: infoTingkat.isKelas12 ? 'Modul Belajar UTBK' : (infoTingkat.isKelas9 ? 'Modul Belajar TKA SMP' : 'Modul Belajar TKA SD'),
          icon: <BookOpen size={18} />,
          path: '/siswa/modul',
          color: '#0d9488',
          badge: infoTingkat.isKelas12 ? '7 Subtes' : (infoTingkat.isKelas9 ? 'TKA SMP' : 'TKA SD'),
        }] : []),
        { id: 'jadwal', label: 'Jadwal', icon: <Calendar size={18} />, path: '/siswa/jadwal', color: '#ec4899' },
        // 📷 Scan Absensi: Pemindaian QR absensi tatap muka & foto kehadiran
        { id: 'scan-absensi', label: 'Scan Absensi', icon: <Camera size={18} />, path: '/siswa/scan-absensi', color: '#059669', badge: 'Kamera' },
        { id: 'absensi', label: 'Kehadiran', icon: <ClipboardCheck size={18} />, path: '/siswa/absensi', color: '#14b8a6' },
      ],
    },
    {
      label: 'PERFORMA',
      items: [
        { id: 'smart-rapor', label: 'Rapor & Nilai', icon: <TrendingUp size={18} />, path: '/siswa/smart-rapor', color: '#4f46e5', badge: 'PDF' },
        { id: 'leaderboard', label: 'Papan Peringkat', icon: <Trophy size={18} />, path: '/siswa/leaderboard', color: '#f59e0b' },
      ],
    },
    {
      label: 'LAINNYA',
      items: [
        { id: 'keuangan', label: 'Administrasi', icon: <Wallet size={18} />, path: '/siswa/keuangan', color: '#06b6d4' },
      ],
    },
  ];

  // ===== HANDLERS =====
  const handleMenuClick = (item) => {
    if (typeof setActiveMenu === 'function') {
      setActiveMenu(item.id);
    }
    if (item.path) {
      navigate(item.path);
    }
    if (isMobile && typeof setIsOpen === 'function') {
      setIsOpen(false);
    }
  };

  const handleLogout = () => {
    if (window.confirm("Apakah kamu yakin ingin keluar dari portal siswa?")) {
      localStorage.removeItem("isSiswaLoggedIn");
      localStorage.removeItem("role");
      localStorage.removeItem("studentId");
      localStorage.removeItem("studentDocId");
      localStorage.removeItem("studentName");
      localStorage.removeItem("studentNim");
      localStorage.removeItem("studentKelas");
      localStorage.removeItem("studentGrade");
      localStorage.removeItem("studentFotoUrl");
      navigate('/login-siswa');
    }
  };

  // ===== GET INITIALS =====
  const getInitials = (name) => {
    if (!name) return 'S';
    return name.split(' ').map(w => w[0]?.toUpperCase()).slice(0, 2).join('');
  };

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <>
      {isMobile && isOpen && (
        <div onClick={() => setIsOpen(false)} style={styles.overlay} />
      )}

      {/* 🔥 Hover dipindah ke CSS class (bukan inline onMouseEnter/onMouseLeave
          yang bikin ulang objek style tiap event) — lebih ringan & rapi. */}
      <style>{`
        .sidebar-siswa-menu-item:not(.active):hover { background: rgba(255,255,255,0.06) !important; }
        .sidebar-siswa-logout-btn:hover { background: #dc2626 !important; }
        .sidebar-siswa-scroll::-webkit-scrollbar { width: 4px; }
        .sidebar-siswa-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }
      `}</style>

      <div className="sidebar-siswa-scroll" style={{
        ...styles.sidebar,
        transform: isOpen || !isMobile ? 'translateX(0)' : 'translateX(-100%)',
      }}>
        
        {/* HEADER */}
        <div style={styles.header}>
          <div style={styles.brandWrapper}>
            <img 
              src={LogoBimbel} 
              alt="Bimbel Gemilang" 
              style={styles.logoSidebar} 
              onError={(e) => { 
                e.target.style.display = 'none'; 
              }} 
            />
            <span style={styles.brandText}>Bimbel Gemilang</span>
          </div>
          
          {isMobile && (
            <button onClick={() => setIsOpen(false)} style={styles.closeMobileBtn}>
              <X size={20} />
            </button>
          )}
        </div>

        {/* PROFILE CARD — sekadar identitas (nama, ID, kelas), TANPA fitur
            upload foto profil (memang tidak diperlukan). */}
        <div style={styles.profileCard}>
          <div style={{ ...styles.profileAvatar, overflow: 'hidden' }}>
            {studentData.fotoUrl ? (
              <img
                src={studentData.fotoUrl}
                alt={studentData.name}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              getInitials(studentData.name)
            )}
          </div>
          <div style={styles.profileInfo}>
            <div style={styles.profileName}>{studentData.name}</div>
            <div style={styles.profileMeta}>
              <span style={styles.profileNim}>
                <Hash size={10} /> {studentData.nim || 'Belum ada ID'}
              </span>
              {studentData.kelas && (
                <span style={styles.profileKelas}>
                  <GraduationCap size={10} /> {studentData.kelas}
                </span>
              )}
            </div>
          </div>
        </div>

        <hr style={styles.divider} />
        
        {/* MENU — dikelompokkan dengan label section */}
        <div style={styles.menuList}>
          {menuGroups.map((group, gi) => (
            <div key={gi} style={{ marginBottom: 4 }}>
              {group.label && (
                <div style={styles.sectionLabel}>{group.label}</div>
              )}
              {group.items.map((item) => {
                const isActive = activeMenu === item.id ||
                  location.pathname === item.path ||
                  (item.id === 'smart-rapor' && (location.pathname === '/siswa/smart-rapor' || location.pathname === '/siswa/rapor')) ||
                  (item.id === 'elearning' && (location.pathname === '/siswa/elearning' || location.pathname.startsWith('/siswa/materi'))) ||
                  ((item.id === 'pendampingan' || item.id === 'roadmap') && (location.pathname === '/siswa/pendampingan' || location.pathname === '/siswa/roadmap' || location.pathname === '/siswa/jalur-ai'));
                return (
                  <div
                    key={item.id}
                    className={`sidebar-siswa-menu-item${isActive ? ' active' : ''}`}
                    onClick={() => handleMenuClick(item)}
                    style={{
                      ...styles.menuItem,
                      background: isActive ? `${item.color}20` : 'transparent',
                      borderLeft: isActive ? `3px solid ${item.color}` : '3px solid transparent',
                      color: isActive ? item.color : '#94a3b8',
                    }}
                  >
                    <span style={{ ...styles.menuIcon, color: isActive ? item.color : '#64748b' }}>
                      {item.icon}
                    </span>
                    <span style={styles.menuLabel}>{item.label}</span>
                    {item.badge && <span style={styles.menuBadge}>{item.badge}</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* TOMBOL PASANG APLIKASI DI HP/LAPTOP (OTOMATIS SEMBUNYI JIKA SUDAH TERPASANG) */}
        <TombolInstallPwa variant="sidebar" />

        {/* FOOTER — cuma tombol Keluar. Tombol "Profil" (upload foto)
            dihapus: fiturnya memang tidak diperlukan, dan sebelumnya
            mengarah ke alamat /siswa/profile yang tidak pernah terdaftar
            di App.jsx (kalau diklik pasti "kepental" ke halaman login). */}
        <div style={styles.footer}>
          <button
            onClick={handleLogout}
            className="sidebar-siswa-logout-btn"
            style={styles.logoutBtn}
          >
            <LogOut size={16} /> Keluar
          </button>
        </div>

        {/* VERSION */}
        <div style={styles.version}>
          <span>v2.0.0</span>
          <span>•</span>
          <span>Bimbel Gemilang</span>
        </div>
      </div>
    </>
  );
};

// ============================================================
// STYLES
// ============================================================
const styles = {
  sidebar: {
    width: '216px',
    height: '100vh',
    maxHeight: '100dvh',
    background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
    color: 'white', 
    padding: '16px 14px',
    paddingTop: 'max(16px, env(safe-area-inset-top))',
    paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
    position: 'fixed',
    left: 0, 
    top: 0, 
    zIndex: 1000,
    transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    display: 'flex', 
    flexDirection: 'column',
    overflowY: 'auto',
    boxShadow: '4px 0 20px rgba(0,0,0,0.3)',
    boxSizing: 'border-box',
  },
  
  header: { 
    display: 'flex', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: '14px',
    paddingBottom: '12px',
    borderBottom: '1px solid #334155',
    flexShrink: 0,
  },
  brandWrapper: { 
    display: 'flex', 
    alignItems: 'center', 
    gap: '10px' 
  },
  logoSidebar: { 
    maxHeight: '32px', 
    objectFit: 'contain',
    filter: 'brightness(0) invert(1)'
  },
  brandText: { 
    fontWeight: 800, 
    fontSize: '15px',
    background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    letterSpacing: '-0.5px'
  },
  closeMobileBtn: { 
    background: 'none', 
    border: 'none', 
    color: 'white', 
    cursor: 'pointer',
    padding: '4px',
    borderRadius: '8px'
  },
  
  profileCard: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 14px',
    background: 'rgba(255,255,255,0.05)',
    borderRadius: '12px',
    marginBottom: '14px',
    border: '1px solid rgba(255,255,255,0.06)',
    flexShrink: 0,
  },
  profileAvatar: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 700,
    fontSize: '14px',
    color: 'white',
    flexShrink: 0
  },
  profileInfo: { flex: 1, minWidth: 0 },
  profileName: { 
    fontSize: '13px', 
    fontWeight: 700,
    color: 'white',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  },
  profileMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    marginTop: '2px',
    flexWrap: 'wrap'
  },
  profileNim: {
    fontSize: '9px',
    color: '#94a3b8',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '2px',
    background: 'rgba(59,130,246,0.2)',
    padding: '1px 6px',
    borderRadius: '4px'
  },
  profileKelas: {
    fontSize: '9px',
    color: '#94a3b8',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '2px',
    background: 'rgba(16,185,129,0.2)',
    padding: '1px 6px',
    borderRadius: '4px'
  },
  
  divider: { 
    border: '0', 
    borderTop: '1px solid #334155', 
    marginBottom: '10px',
    flexShrink: 0,
  },

  sectionLabel: {
    fontSize: '9px',
    fontWeight: 800,
    color: '#475569',
    letterSpacing: '0.8px',
    padding: '10px 14px 6px',
  },
  
  menuList: { 
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
  },
  menuItem: { 
    padding: '10px 14px', 
    cursor: 'pointer', 
    borderRadius: '10px', 
    display: 'flex', 
    alignItems: 'center', 
    fontSize: '13px', 
    fontWeight: 500,
    transition: 'background 0.2s ease',
    position: 'relative',
    marginBottom: '2px',
  },
  menuIcon: {
    marginRight: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '20px',
    flexShrink: 0
  },
  menuLabel: { flex: 1 },
    menuBadge: {
      marginLeft: 'auto', background: '#1E9BF0', color: '#fff',
      borderRadius: 999, padding: '1px 7px', fontSize: 8.5,
      fontWeight: 800, letterSpacing: 0.4,
    },
  
  footer: {
    display: 'flex',
    gap: '8px',
    paddingTop: '12px',
    borderTop: '1px solid #334155',
    marginTop: '4px',
    flexShrink: 0,
  },
  logoutBtn: {
    flex: 1,
    padding: '10px 12px',
    background: '#ef4444',
    border: 'none',
    borderRadius: '10px',
    color: 'white',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    transition: '0.2s'
  },
  
  version: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    paddingTop: '10px',
    marginTop: '8px',
    borderTop: '1px solid #334155',
    fontSize: '9px',
    color: '#475569',
    flexShrink: 0,
  },
  
  overlay: { 
    position: 'fixed', 
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0, 
    background: 'rgba(0,0,0,0.6)', 
    zIndex: 999, 
    backdropFilter: 'blur(4px)'
  }
};

export default SidebarSiswa;