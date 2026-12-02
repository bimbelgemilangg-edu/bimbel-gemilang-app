// src/pages/teacher/TeacherLayout.jsx
import React, { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import SidebarGuru from '../../components/SidebarGuru';

const TeacherLayout = ({ children }) => { // ← PAKAI children, BUKAN Outlet
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Ambil data guru dari localStorage
  // Lazy initializer, bukan effect: membaca localStorage tidak butuh siklus
  // render tambahan, dan setState sinkron di dalam effect ditolak aturan
  // react-hooks/set-state-in-effect.
  const [guru, setGuru] = useState(() => {
    const stored = localStorage.getItem('teacherData');
    if (!stored) return null;
    try {
      return JSON.parse(stored);
    } catch (e) {
      console.error("Error parsing teacher data:", e);
      return null;
    }
  });
  const [fotoGagal, setFotoGagal] = useState(false);

  // Tarik foto asli guru dari Firestore `teachers/{id}` bila belum tersimpan di cache login lokal
  useEffect(() => {
    if (!guru?.id || guru?.fotoUrl) return;
    let aktif = true;
    getDoc(doc(db, 'teachers', guru.id))
      .then((snap) => {
        if (!aktif || !snap.exists()) return;
        const f = snap.data()?.fotoUrl || snap.data()?.photoUrl || '';
        if (f) {
          setGuru((prev) => {
            const updated = prev ? { ...prev, fotoUrl: f } : prev;
            try {
              if (updated) localStorage.setItem('teacherData', JSON.stringify(updated));
            } catch {}
            return updated;
          });
        }
      })
      .catch(() => {});
    return () => { aktif = false; };
  }, [guru?.id, guru?.fotoUrl]);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100%', background: '#f8fafc' }}>
      <SidebarGuru />
      <main style={{
        flex: 1,
        minWidth: 0,
        marginLeft: isMobile ? 0 : '216px',
        transition: 'margin-left 0.3s ease',
        width: isMobile ? '100%' : 'calc(100% - 216px)',
        maxWidth: '100%',
        overflowX: 'clip'
      }}>
        <header style={{
          background: 'white',
          padding: isMobile ? '10px 12px 10px 64px' : '12px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          borderBottom: '1px solid #eee',
          position: 'sticky',
          top: 0,
          zIndex: 99,
          boxSizing: 'border-box',
          width: '100%'
        }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h4 style={{ margin: 0, fontSize: isMobile ? 14 : 13, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Halo, {guru?.nama || 'Pengajar'} ✨
            </h4>
            <small style={{ color: '#7f8c8d', fontSize: isMobile ? 11 : 10, display: 'block' }}>
              Bimbel Gemilang - Portal Akademik
            </small>
          </div>
          {guru?.fotoUrl && !fotoGagal ? (
            <img
              src={guru.fotoUrl}
              alt={guru?.nama || 'Pengajar'}
              onError={() => setFotoGagal(true)}
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                objectFit: 'cover',
                flexShrink: 0,
                border: '2px solid #e2e8f0',
              }}
            />
          ) : (
            <div style={{
              width: 34,
              height: 34,
              background: '#3498db',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 'bold',
              color: 'white',
              fontSize: 13,
              flexShrink: 0
            }}>
              {guru?.nama?.charAt(0) || 'G'}
            </div>
          )}
        </header>
        <div style={{
          padding: isMobile ? '8px 8px 28px' : 20,
          width: '100%',
          boxSizing: 'border-box',
          minHeight: 'calc(100vh - 60px)'
        }}>
          {children} {/* ← PAKAI children, BUKAN Outlet */}
        </div>
      </main>
    </div>
  );
};

export default TeacherLayout;