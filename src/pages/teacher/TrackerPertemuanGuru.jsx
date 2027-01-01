// src/pages/teacher/TrackerPertemuanGuru.jsx
// ============================================================
// RENCANA KERJA & TRACKER PERTEMUAN KELAS (AKUN TENTOR — TAHAP 4, 2027)
// Penanggung Jawab Kedua Operasional Akademik (100% TANPA DATA KEUANGAN):
//   • Tentor TIDAK PERNAH melihat nominal rupiah, tagihan, diskon, atau profit.
//   • Fokus murni pada ketercapaian kuota pertemuan English Course (8x/bln
//     atau custom prorata) & disiplin pencatatan setiap sesi kelas:
//       - Hadir                          -> -1 sesi (terpakai)
//       - Alfa / Izin (Kelas Tetap Jalan)-> -1 sesi (hak bimbel selesai hari itu)
//       - Libur / Diganti Tentor         ->  0 sesi (kuota utuh, wajib diganti)
//   • Begitu kuota siswa mencapai 7/8 atau 8/8, status otomatis tampil di Admin
//     untuk ditindaklanjuti perpanjangannya (pemisahan tugas bersih!).
// ============================================================

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../firebase';
import {
  collection, getDocs, getDoc, doc, writeBatch, serverTimestamp,
} from 'firebase/firestore';
import {
  Calendar, CheckCircle2, AlertTriangle, Clock, BookOpen,
  Users, Save, RefreshCw, Search, Info, Lock,
} from 'lucide-react';
import {
  hitungKuotaEnglishCourse,
  isProgramEnglish,
} from '../../utils/kuotaEnglishCourse';
import { isAkunTrial } from '../../utils/akunTrialUtils';

const tanggalLokalHariIni = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

const OPSI_STATUS_SESI = [
  { val: 'skip', label: 'Bukan Jadwalnya', bg: '#f1f5f9', color: '#64748b', border: '#cbd5e1' },
  { val: 'Hadir', label: '✅ Hadir (-1)', bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  { val: 'Alfa (Kelas Jalan)', label: '🟠 Alfa/Izin — Kelas Jalan (-1)', bg: '#ffedd5', color: '#c2410c', border: '#fdba74' },
  { val: 'Libur / Diganti Tentor', label: '🔄 Libur/Diganti Tentor (0)', bg: '#e0f2fe', color: '#0369a1', border: '#7dd3fc' },
];

export default function TrackerPertemuanGuru() {
  const navigate = useNavigate();
  const [cekAksesSelesai, setCekAksesSelesai] = useState(false);
  const [bolehAksesEC, setBolehAksesEC] = useState(false);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState([]);
  const [attendanceList, setAttendanceList] = useState([]);
  const [teacherLogs, setTeacherLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');

  // Form Catat Sesi Kelas English Course (wajib isi status tiap siswa yg terjadwal)
  const [tglSesi, setTglSesi] = useState(tanggalLokalHariIni);
  const [materiSesi, setMateriSesi] = useState('');
  const [statusMap, setStatusMap] = useState({});
  const [saving, setSaving] = useState(false);

  const namaGuru = useMemo(() => {
    try {
      const raw = JSON.parse(
        localStorage.getItem('teacherData')
        || localStorage.getItem('guruInfo')
        || localStorage.getItem('user')
        || '{}'
      );
      return raw?.nama || raw?.name || localStorage.getItem('teacherName') || 'Tentor English';
    } catch {
      return 'Tentor English';
    }
  }, []);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [sSnap, aSnap, tSnap] = await Promise.all([
        getDocs(collection(db, 'students')),
        getDocs(collection(db, 'attendance')),
        getDocs(collection(db, 'teacher_logs')),
      ]);

      const semuaSiswa = sSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((s) => {
          if (isAkunTrial(s)) return false;
          const st = String(s.status || 'Aktif').trim().toLowerCase();
          if (st === 'keluar' || st === 'alumni' || st === 'lulus' || st === 'cuti') return false;
          const isUtamaEng = s.kategori === 'English' || isProgramEnglish(s.studentId || s.detailProgram || s.paketNama);
          const hasExtraEng = Array.isArray(s.extraPrograms) && s.extraPrograms.some(
            (p) => p && p.status !== 'Nonaktif' && isProgramEnglish(p.programType || p.namaProgram)
          );
          return isUtamaEng || hasExtraEng;
        })
        .sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));

      setStudents(semuaSiswa);
      setAttendanceList(aSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setTeacherLogs(tSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      setToast('❌ Gagal memuat data pertemuan: ' + err.message);
    }
    setLoading(false);
  };

  useEffect(() => {
    let aktif = true;
    const cekAksesDanMuat = async () => {
      try {
        const td = JSON.parse(localStorage.getItem('teacherData') || localStorage.getItem('guruInfo') || '{}');
        const teacherId = td?.id || '';
        let punyaAkses = td?.pengajarEnglishCourse === true;

        if (teacherId) {
          const snap = await getDoc(doc(db, 'teachers', teacherId));
          if (snap.exists()) {
            punyaAkses = snap.data()?.pengajarEnglishCourse === true;
            try {
              const terbaru = { ...td, pengajarEnglishCourse: punyaAkses };
              localStorage.setItem('teacherData', JSON.stringify(terbaru));
              localStorage.setItem('guruInfo', JSON.stringify(terbaru));
            } catch { /* ignore */ }
          } else {
            punyaAkses = false;
          }
        } else {
          punyaAkses = false;
        }

        if (!aktif) return;
        setBolehAksesEC(punyaAkses);
        setCekAksesSelesai(true);
        if (punyaAkses) {
          await fetchAll();
        } else {
          setLoading(false);
        }
      } catch {
        if (!aktif) return;
        setBolehAksesEC(false);
        setCekAksesSelesai(true);
        setLoading(false);
      }
    };
    cekAksesDanMuat();
    return () => { aktif = false; };
  }, []);

  const trackerRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .map((s) => {
        const isUtamaEng = s.kategori === 'English' || isProgramEnglish(s.studentId || s.detailProgram || s.paketNama);
        const extraEng = !isUtamaEng && Array.isArray(s.extraPrograms)
          ? s.extraPrograms.find((p) => p && p.status !== 'Nonaktif' && isProgramEnglish(p.programType || p.namaProgram))
          : null;

        const durasi = isUtamaEng ? (s.durasiBulan || 1) : (extraEng?.durasiBulan || 1);
        const tglMulai = isUtamaEng ? (s.tanggalMulai || '') : (extraEng?.tanggalMulai || s.tanggalMulai || '');
        const programLabel = isUtamaEng
          ? (s.detailProgram || s.paketNama || 'English Course')
          : (extraEng?.namaProgram || 'English Course');

        const kuota = hitungKuotaEnglishCourse({
          durasiBulan: durasi,
          tanggalMulai: tglMulai,
          attendanceList,
          teacherLogs,
          student: s,
          totalSesiCustom: isUtamaEng ? (s.totalSesiCustom || null) : null,
        });

        return {
          id: s.id,
          studentId: s.studentId || s.id,
          nama: s.nama || 'Siswa',
          kelas: s.kelasSekolah || s.kelas || '-',
          programLabel,
          tanggalMulai: tglMulai,
          kuota,
        };
      })
      .filter((r) => !q || r.nama.toLowerCase().includes(q) || r.programLabel.toLowerCase().includes(q))
      .sort((a, b) => a.kuota.sisaSesi - b.kuota.sisaSesi);
  }, [students, attendanceList, teacherLogs, search]);

  const ringkasan = useMemo(() => ({
    total: trackerRows.length,
    habis: trackerRows.filter((r) => r.kuota.isHabis).length,
    hampirHabis: trackerRows.filter((r) => r.kuota.isHampirHabis).length,
    aman: trackerRows.filter((r) => !r.kuota.isHabis && !r.kuota.isHampirHabis).length,
  }), [trackerRows]);

  const handleSimpanSesiKelas = async (e) => {
    e.preventDefault();
    const terpilih = trackerRows.filter((r) => {
      const st = statusMap[r.id];
      return st && st !== 'skip';
    });
    if (terpilih.length === 0) {
      setToast('⚠️ Pilih status minimal 1 siswa yang terjadwal hari ini (Hadir / Alfa Kelas Jalan / Libur Tentor).');
      setTimeout(() => setToast(''), 4000);
      return;
    }
    if (!materiSesi.trim()) {
      setToast('⚠️ Isi topik/materi pembelajaran hari ini terlebih dahulu.');
      setTimeout(() => setToast(''), 4000);
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      terpilih.forEach((r) => {
        const status = statusMap[r.id];
        const docId = `ec_${r.studentId}_${tglSesi}`.replace(/[^a-zA-Z0-9_-]/g, '_');
        batch.set(doc(db, 'attendance', docId), {
          studentId: r.studentId,
          studentName: r.nama,
          date: tglSesi,
          isEnglishCourse: true,
          mapel: 'English Course',
          program: r.programLabel,
          status,
          materiHariIni: materiSesi.trim(),
          teacherName: namaGuru,
          sumber: 'Tracker Pertemuan Tentor',
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        }, { merge: true });
      });

      await batch.commit();
      setToast(`✅ Sesi tanggal ${tglSesi} tersimpan untuk ${terpilih.length} siswa! Kuota pertemuan otomatis terbarui di Tentor & Admin.`);
      setMateriSesi('');
      setStatusMap({});
      await fetchAll();
      setTimeout(() => setToast(''), 5000);
    } catch (err) {
      setToast('❌ Gagal menyimpan sesi: ' + err.message);
    }
    setSaving(false);
  };

  if (cekAksesSelesai && !bolehAksesEC) {
    return (
      <div style={{ padding: '48px 18px', maxWidth: 520, margin: '0 auto', textAlign: 'center' }}>
        <div style={{
          background: '#ffffff', border: '1.5px solid #e2e8f0', borderRadius: 20,
          padding: '32px 24px', boxShadow: '0 8px 24px rgba(15,23,42,0.06)',
        }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16, margin: '0 auto 14px',
            background: '#fef2f2', color: '#dc2626',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Lock size={26} />
          </div>
          <h2 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
            Menu Khusus Pengajar English Course
          </h2>
          <p style={{ margin: '0 0 20px', fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
            Halaman <b>Tracker Pertemuan EC (8× Sesi)</b> hanya dapat diakses oleh tentor yang didaftarkan sebagai pengajar English Course oleh Admin di menu <b>Kelola Guru</b>.
          </p>
          <button
            type="button"
            onClick={() => navigate('/guru/dashboard')}
            style={{
              padding: '10px 20px', borderRadius: 10, border: 'none',
              background: '#0f766e', color: '#ffffff', fontWeight: 800,
              fontSize: 13, cursor: 'pointer',
            }}
          >
            Kembali ke Dashboard Guru
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px 18px 40px', maxWidth: 1120, margin: '0 auto' }}>
      {toast && (
        <div style={{
          position: 'fixed', top: 18, right: 18, zIndex: 1200, maxWidth: 420,
          background: '#0f172a', color: '#ffffff', padding: '12px 16px', borderRadius: 12,
          fontSize: 12.5, fontWeight: 700, boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
        }}>
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{
        background: 'linear-gradient(135deg,#0f766e,#0d9488)', color: '#ffffff',
        borderRadius: 18, padding: '20px 22px', marginBottom: 18,
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12,
      }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.2, textTransform: 'uppercase', color: '#99f6e4' }}>
            Rencana Kerja Akademik · Khusus Tentor (Tanpa Data Keuangan)
          </div>
          <h1 style={{ margin: '4px 0 4px', fontSize: 21, fontWeight: 900 }}>
            📋 Tracker Kuota Pertemuan English Course
          </h1>
          <p style={{ margin: 0, fontSize: 12.5, color: '#ccfbf1', maxWidth: 680 }}>
            Pantau ketercapaian kuota 8× pertemuan per bulan setiap siswa dan catat kehadiran kelas dengan lengkap. Status kuota habis otomatis terkirim ke Admin.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchAll}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 10,
            border: '1px solid rgba(255,255,255,0.35)', background: 'rgba(255,255,255,0.14)',
            color: '#ffffff', fontWeight: 700, fontSize: 12.5, cursor: 'pointer',
          }}
        >
          <RefreshCw size={14} /> Muat Ulang
        </button>
      </div>

      {/* Aturan Pemotongan Kuota */}
      <div style={{
        background: '#f0fdfa', border: '1.5px solid #99f6e4', borderRadius: 12,
        padding: '11px 14px', marginBottom: 16, fontSize: 12, color: '#115e59',
        display: 'flex', gap: 10, alignItems: 'flex-start', lineHeight: 1.55,
      }}>
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <b>Aturan Hitung Pertemuan 2027:</b>{' '}
          <b>✅ Hadir = -1 sesi</b> &nbsp;•&nbsp;
          <b>🟠 Alfa/Izin (kelas tetap berjalan) = -1 sesi</b> *(tanggung jawab kelas sudah terlaksana)* &nbsp;•&nbsp;
          <b>🔄 Libur / Diganti Tentor = 0 sesi</b> *(kuota utuh, dijadwalkan pengganti)*.
        </div>
      </div>

      {/* Kartu Ringkasan */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
        <div style={{ background: '#ffffff', borderRadius: 14, padding: 14, border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>Total Siswa English Aktif</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>{ringkasan.total}</div>
        </div>
        <div style={{ background: '#fef2f2', borderRadius: 14, padding: 14, border: '1.5px solid #fca5a5' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c' }}>🔴 Kuota Selesai (Siap Perpanjang)</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#dc2626', marginTop: 4 }}>{ringkasan.habis}</div>
        </div>
        <div style={{ background: '#fffbeb', borderRadius: 14, padding: 14, border: '1.5px solid #fcd34d' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#b45309' }}>🟡 Sisa 1–2× Pertemuan</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#d97706', marginTop: 4 }}>{ringkasan.hampirHabis}</div>
        </div>
        <div style={{ background: '#f0fdf4', borderRadius: 14, padding: 14, border: '1.5px solid #86efac' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#15803d' }}>🟢 Kuota Masih Aman</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#16a34a', marginTop: 4 }}>{ringkasan.aman}</div>
        </div>
      </div>

      {/* Form Catat Sesi Harian + Daftar Tracker */}
      <form onSubmit={handleSimpanSesiKelas} style={{ background: '#ffffff', borderRadius: 16, padding: 18, border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} color="#0d9488" /> Daftar Siswa &amp; Catat Sesi Hari Ini
          </h3>
          <div style={{ position: 'relative', minWidth: 220 }}>
            <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: 10, top: 10 }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa / level..."
              style={{ width: '100%', padding: '8px 10px 8px 30px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5 }}
            />
          </div>
        </div>

        {/* Input Tanggal & Materi Sesi */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, background: '#f8fafc', padding: 12, borderRadius: 12, border: '1px solid #e2e8f0', marginBottom: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
              <Calendar size={12} style={{ display: 'inline', marginRight: 4 }} /> Tanggal Kelas
            </label>
            <input
              type="date"
              value={tglSesi}
              onChange={(e) => setTglSesi(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', fontSize: 12.5 }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
              <BookOpen size={12} style={{ display: 'inline', marginRight: 4 }} /> Topik / Materi Hari Ini (Wajib untuk Simpan Sesi)
            </label>
            <input
              type="text"
              value={materiSesi}
              onChange={(e) => setMateriSesi(e.target.value)}
              placeholder="Contoh: Simple Past Tense & Speaking Practice"
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', fontSize: 12.5 }}
            />
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 36, color: '#64748b', fontSize: 13 }}>
            <Clock size={22} style={{ marginBottom: 6 }} />
            <div>Memuat daftar siswa English Course...</div>
          </div>
        ) : trackerRows.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 36, color: '#94a3b8', fontSize: 13 }}>
            Tidak ada siswa English Course aktif yang cocok.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {trackerRows.map((r) => {
              const stTerpilih = statusMap[r.id] || 'skip';
              return (
                <div key={r.id} style={{
                  padding: '12px 14px', borderRadius: 12,
                  border: `1.5px solid ${r.kuota.isHabis ? '#fca5a5' : r.kuota.isHampirHabis ? '#fcd34d' : '#e2e8f0'}`,
                  background: r.kuota.isHabis ? '#fff5f5' : '#ffffff',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                        {r.nama} <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>({r.programLabel})</span>
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                        Mulai siklus: <b>{r.tanggalMulai || '-'}</b> • Hadir: <b>{r.kuota.hadirCount}×</b> • Alfa/Izin (Kelas Jalan): <b>{r.kuota.tidakHadirTerpakaiCount}×</b>
                      </div>
                    </div>
                    <span style={{
                      padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800,
                      background: r.kuota.badgeWarna.bg, color: r.kuota.badgeWarna.color, border: `1px solid ${r.kuota.badgeWarna.border}`,
                    }}>
                      {r.kuota.labelStatus}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div style={{ marginTop: 8, marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                      <span>Ketercapaian Kuota: {r.kuota.sesiTerpakai} / {r.kuota.totalKuota} Sesi</span>
                      <span>{r.kuota.persentase}%</span>
                    </div>
                    <div style={{ height: 7, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', width: `${r.kuota.persentase}%`,
                        background: r.kuota.isHabis ? '#dc2626' : r.kuota.isHampirHabis ? '#f59e0b' : '#10b981',
                      }} />
                    </div>
                  </div>

                  {/* Pilihan Status Sesi Hari Ini */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {OPSI_STATUS_SESI.map((op) => {
                      const aktif = stTerpilih === op.val;
                      return (
                        <button
                          key={op.val}
                          type="button"
                          onClick={() => setStatusMap((prev) => ({ ...prev, [r.id]: op.val }))}
                          style={{
                            padding: '6px 10px', borderRadius: 8, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                            background: aktif ? op.bg : '#ffffff',
                            color: aktif ? op.color : '#64748b',
                            border: aktif ? `2px solid ${op.border}` : '1px solid #e2e8f0',
                          }}
                        >
                          {op.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ fontSize: 11.5, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={14} color="#0d9488" />
            Terpilih hari ini: <b>{Object.values(statusMap).filter((v) => v && v !== 'skip').length} siswa</b>
          </div>
          <button
            type="submit"
            disabled={saving}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, padding: '11px 20px', borderRadius: 10,
              border: 'none', background: '#0d9488', color: '#ffffff', fontWeight: 800, fontSize: 13, cursor: 'pointer',
            }}
          >
            <Save size={15} /> {saving ? 'Menyimpan Sesi...' : 'Simpan Catatan Sesi Kelas'}
          </button>
        </div>
      </form>
    </div>
  );
}
