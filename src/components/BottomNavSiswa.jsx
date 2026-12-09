// src/components/BottomNavSiswa.jsx
// ============================================================
// NAVIGASI BAWAH ala app bank (20 Okt 2026, permintaan owner): empat
// slot datar + SATU tombol melayang di tengah = "AKSES BELAJAR
// MUDAH" (hub e-learning + buku digital). Hanya tampil di layar
// sempit (<=820px) supaya ponsel terasa seperti aplikasi asli;
// desktop tetap memakai sidebar. Slot aktif dihitung util murni
// menuBawahSiswa (teruji).
// 21 Okt 2026 (foto owner: nav menutupi opsi + tombol Kirim saat try
// out): komponen ini MENGHILANG TOTAL (termasuk spacer 84px) di rute
// "sedang mengerjakan" -- sesi try out, kuis, latihan harian -- lewat
// util murni navBawahSembunyiDiRute. Soal harus tampil penuh.
// ============================================================
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, Rocket, GraduationCap, Calendar, UserCheck, Camera } from 'lucide-react';
import { DAFTAR_MENU_BAWAH, menuAktifBawah, navBawahSembunyiDiRute } from '../utils/menuBawahSiswa';
import { isSiswaSmpKelas7 } from '../data/elearningRegulerSmp7Data';

const IKON = { Home, Rocket, GraduationCap, Calendar, UserCheck, Camera };

export default function BottomNavSiswa() {
  const [mobile, setMobile] = useState(() => (typeof window === 'undefined' ? false : window.innerWidth <= 820));
  const [hiddenByQuiz, setHiddenByQuiz] = useState(() => (typeof window === 'undefined' ? false : Boolean(window.__gemilangHideBottomNav)));
  useEffect(() => {
    const h = () => setMobile(window.innerWidth <= 820);
    const onToggle = (e) => setHiddenByQuiz(Boolean(e?.detail ?? window.__gemilangHideBottomNav));
    window.addEventListener('resize', h);
    window.addEventListener('gemilang-toggle-bottom-nav', onToggle);
    return () => {
      window.removeEventListener('resize', h);
      window.removeEventListener('gemilang-toggle-bottom-nav', onToggle);
    };
  }, []);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const aktif = menuAktifBawah(pathname);
  if (!mobile) return null;
  // 📵 Saat siswa sedang mengerjakan (try out/kuis/latihan harian — termasuk
  // kuis yang dibuka inline di dalam /siswa/modul) bar ini disembunyikan total
  // agar TIDAK PERNAH menutupi tombol "Soal Selanjutnya" & "Kirim Jawaban".
  if (hiddenByQuiz || navBawahSembunyiDiRute(pathname)) return null;
  return (
    <>
      {/* spacer agar konten tidak tertutup bar */}
      <div style={{ height: 84 }} aria-hidden="true" />
      <nav
        aria-label="Navigasi bawah siswa"
        style={{
          position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 1200,
          background: '#ffffff', borderTop: '1px solid #e2e8f0',
          boxShadow: '0 -4px 16px rgba(15,23,42,0.10)',
          display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around',
          padding: '6px 6px calc(10px + env(safe-area-inset-bottom))',
        }}
      >
        {DAFTAR_MENU_BAWAH.map((m) => {
          const Ikon = IKON[m.icon] || Home;
          if (m.tengah) {
            const on = aktif === m.id;
            const isSmp7 = typeof window !== 'undefined' && isSiswaSmpKelas7(localStorage.getItem('studentKelas') || '');
            const targetRute = isSmp7 ? '/siswa/elearning' : m.rute;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => navigate(targetRute)}
                title={isSmp7 ? 'E-Learning Reguler SMP Kelas 7' : 'Modul Belajar UTBK 2027 — 7 Subtes AmbisPTN'}
                style={{
                  width: 64, height: 64, borderRadius: '50%', marginTop: -36,
                  background: isSmp7
                    ? 'linear-gradient(135deg,#2563eb,#0284c7)'
                    : 'linear-gradient(135deg,#0d9488,#0f766e)',
                  color: '#fff', border: '4px solid #fff',
                  boxShadow: on
                    ? (isSmp7 ? '0 8px 22px rgba(37,99,235,0.55)' : '0 8px 22px rgba(13,148,136,0.55)')
                    : (isSmp7 ? '0 6px 16px rgba(37,99,235,0.38)' : '0 6px 16px rgba(13,148,136,0.38)'),
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', flexShrink: 0,
                }}
              >
                <GraduationCap size={22} />
                <span style={{ fontSize: 7.5, fontWeight: 800, marginTop: 1, letterSpacing: 0.2 }}>
                  {isSmp7 ? 'BELAJAR' : 'MODUL'}
                </span>
              </button>
            );
          }
          const on = aktif === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => navigate(m.rute)}
              style={{
                border: 'none', background: 'none', cursor: 'pointer',
                color: on ? '#5B2ECC' : '#94a3b8',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                fontSize: 10, fontWeight: 700, padding: '4px 10px',
              }}
            >
              <Ikon size={20} strokeWidth={on ? 2.6 : 2} />
              {m.label}
            </button>
          );
        })}
      </nav>
    </>
  );
}
