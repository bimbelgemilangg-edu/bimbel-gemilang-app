// src/pages/student/LeaderboardPage.jsx
// ============================================================
// PAPAN PERINGKAT SISWA — Perbaikan Menyeluruh:
//   1. Gabungkan XP dari `siswa_progress` (Latihan Harian & Kuis)
//      DAN `progres_belajar_reguler` (E-Learning Reguler SMP/SMA).
//   2. Dukung tab interaktif `Total XP` & `Mingguan` (otomatis pindah
//      ke Total XP bila minggu baru masih 0 agar tidak tampil kosong).
//   3. Perbaiki pencocokan kelas (`kelasSekolah` || `kelas`) & lookup
//      profil siswa (`studentDocId` || `studentId`).
//   4. Kelas kecil (<=18 siswa) tampil utuh sekelas tanpa terpecah liga
//      kosong; tampilan mobile & desktop rapi dengan jarak bottom nav.
// ============================================================

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../firebase';
import { collection, getDocs, query, where, doc, getDoc, setDoc } from 'firebase/firestore';
import { ArrowLeft, Trophy, Flame, Sparkles } from 'lucide-react';
import { kunciMingguIni } from '../../utils/mingguIni';
import { filterSiswaLeaderboard } from '../../utils/statusAkunSiswa';

const PALET_AVATAR = [
  { bg: '#fce7f3', text: '#9d174d' }, { bg: '#dbeafe', text: '#1e40af' },
  { bg: '#dcfce7', text: '#166534' }, { bg: '#fef3c7', text: '#92400e' },
  { bg: '#ede9fe', text: '#5b21b6' }, { bg: '#ffedd5', text: '#9a3412' },
  { bg: '#cffafe', text: '#155e75' }, { bg: '#fee2e2', text: '#991b1b' },
];

function warnaAvatar(nama) {
  let hash = 0;
  for (let i = 0; i < (nama || '').length; i++) hash = (hash * 31 + nama.charCodeAt(i)) | 0;
  return PALET_AVATAR[Math.abs(hash) % PALET_AVATAR.length];
}

function inisial(nama) {
  const kata = (nama || '?').trim().split(/\s+/);
  return ((kata[0]?.[0] || '') + (kata[1]?.[0] || '')).toUpperCase() || '?';
}

function normKelas(str) {
  return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function apakahDalamMingguIni(tsVal, kunciMinggu) {
  if (!tsVal || !kunciMinggu) return false;
  let ms = null;
  if (typeof tsVal?.toDate === 'function') ms = tsVal.toDate().getTime();
  else if (typeof tsVal === 'number') ms = tsVal;
  else ms = Date.parse(String(tsVal));
  if (!Number.isFinite(ms)) return false;
  const awalMingguMs = Date.parse(`${kunciMinggu}T00:00:00`);
  if (!Number.isFinite(awalMingguMs)) return false;
  return ms >= awalMingguMs;
}

function Avatar({ nama, size = 44, cincin, fotoUrl }) {
  const w = warnaAvatar(nama);
  const gayaBungkus = {
    width: size, height: size, borderRadius: '50%', flexShrink: 0, overflow: 'hidden',
    boxShadow: cincin ? `0 0 0 3px white, 0 0 0 5px ${cincin}` : 'none',
  };
  if (fotoUrl) {
    return (
      <div style={gayaBungkus}>
        <img src={fotoUrl} alt={nama} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </div>
    );
  }
  return (
    <div style={{
      ...gayaBungkus, background: w.bg, color: w.text,
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800,
      fontSize: size * 0.36,
    }}>
      {inisial(nama)}
    </div>
  );
}

export default function LeaderboardPage() {
  const navigate = useNavigate();
  const studentId = localStorage.getItem('studentId') || localStorage.getItem('studentNim') || '';
  const studentDocId = localStorage.getItem('studentDocId') || '';

  const [loading, setLoading] = useState(true);
  const [daftarMentah, setDaftarMentah] = useState([]);
  const [modeTab, setModeTab] = useState('total'); // 'mingguan' | 'total'
  const [kelasSiswa, setKelasSiswa] = useState(null);
  const [ligaSekarang, setLigaSekarang] = useState(null);
  const [pakaiLiga, setPakaiLiga] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        // 1. Cari dokumen profil siswa (docId dulu, lalu studentId)
        let dataSaya = null;
        if (studentDocId) {
          const snapDoc = await getDoc(doc(db, 'students', studentDocId)).catch(() => null);
          if (snapDoc?.exists()) dataSaya = { id: snapDoc.id, ...snapDoc.data() };
        }
        if (!dataSaya && studentId) {
          const snapSaya = await getDocs(query(collection(db, 'students'), where('studentId', '==', studentId)));
          if (!snapSaya.empty) dataSaya = { id: snapSaya.docs[0].id, ...snapSaya.docs[0].data() };
        }

        const kelas = String(dataSaya?.kelasSekolah || dataSaya?.kelas || localStorage.getItem('studentKelas') || '').trim();
        const sidAktif = dataSaya?.studentId || studentId;
        setKelasSiswa(kelas || null);
        if (!kelas) {
          setLoading(false);
          return;
        }

        // 2. Muat siswa sekelas (cocokkan `kelasSekolah` maupun `kelas`) + progres XP dari DUA sumber
        const [snapSekelas1, snapSekelas2, snapProgres, snapReguler] = await Promise.all([
          getDocs(query(collection(db, 'students'), where('kelasSekolah', '==', kelas))).catch(() => ({ docs: [] })),
          getDocs(query(collection(db, 'students'), where('kelas', '==', kelas))).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'siswa_progress')).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'progres_belajar_reguler')).catch(() => ({ docs: [] })),
        ]);

        const unikSiswa = new Map();
        [...(snapSekelas1.docs || []), ...(snapSekelas2.docs || [])].forEach((d) => {
          if (!unikSiswa.has(d.id)) unikSiswa.set(d.id, { id: d.id, ...d.data() });
        });
        if (dataSaya?.id && !unikSiswa.has(dataSaya.id)) {
          unikSiswa.set(dataSaya.id, dataSaya);
        }

        const targetKelasNorm = normKelas(kelas);
        const siswaSekelasRaw = [...unikSiswa.values()].filter((s) => {
          const k1 = normKelas(s.kelasSekolah);
          const k2 = normKelas(s.kelas);
          return k1 === targetKelasNorm || k2 === targetKelasNorm || s.studentId === sidAktif;
        });

        const siswaSekelas = filterSiswaLeaderboard(siswaSekelasRaw);

        const progresMap = {};
        (snapProgres.docs || []).forEach((d) => { progresMap[d.id] = d.data() || {}; });

        const regulerMap = {};
        (snapReguler.docs || []).forEach((d) => { regulerMap[d.id] = d.data() || {}; });

        const kunciMinggu = kunciMingguIni();

        // Sistem liga hanya diaktifkan untuk kelas besar (>18 siswa) agar kelas kecil tidak terpecah kosong
        const aktifkanLiga = siswaSekelas.length > 18;
        let ligaSaya = 1;
        let peserta = siswaSekelas;

        if (aktifkanLiga) {
          const progresSaya = progresMap[sidAktif] || {};
          ligaSaya = progresSaya.liga || 1;
          const sudahMingguBaruBuatLiga = progresSaya.ligaMingguKunci !== kunciMinggu;
          if (sudahMingguBaruBuatLiga && progresSaya.posisiLeaderboardSebelumnya != null && progresSaya.ukuranLigaSebelumnya) {
            const posisi = progresSaya.posisiLeaderboardSebelumnya;
            const ukuran = progresSaya.ukuranLigaSebelumnya;
            if (posisi <= 2) ligaSaya = Math.max(1, ligaSaya - 1);
            else if (posisi >= ukuran - 3) ligaSaya = ligaSaya + 1;
          }
          const seliga = siswaSekelas.filter((s) => {
            if (s.studentId === sidAktif || s.id === dataSaya?.id) return true;
            return (progresMap[s.studentId]?.liga || 1) === ligaSaya;
          });
          if (seliga.length >= 3) {
            peserta = seliga;
            setPakaiLiga(true);
            setLigaSekarang(ligaSaya);
          }
        }

        const hasil = peserta.map((s) => {
          const sid = s.studentId || s.id;
          const prog = progresMap[sid] || progresMap[s.id] || {};
          const reg = regulerMap[s.id] || regulerMap[sid] || {};

          const xpHarianTotal = Number(prog.xp || 0);
          const xpRegulerTotal = Number(reg.xp || 0);
          const totalXp = xpHarianTotal + xpRegulerTotal;

          const xpMingguProg = prog.xpMingguIniKunci === kunciMinggu ? Number(prog.xpMingguIni || 0) : 0;
          const xpMingguReg = apakahDalamMingguIni(reg.updatedAt, kunciMinggu) ? xpRegulerTotal : 0;
          const xpMingguIni = xpMingguProg + xpMingguReg;

          const streakReg = Array.isArray(reg.activeDays) && reg.activeDays.length > 0 ? reg.activeDays.length : 0;
          const streak = Math.max(Number(prog.streak || 0), streakReg);

          return {
            nama: s.nama || s.name || 'Siswa',
            studentId: sid,
            docId: s.id,
            xpMingguIni,
            totalXp,
            streak,
            fotoUrl: s.fotoUrl || s.photoUrl || s.foto || null,
            posisiSebelumnya: prog.posisiLeaderboardSebelumnya ?? null,
          };
        });

        setDaftarMentah(hasil);

        // Otomatis tampilkan tab Mingguan jika minggu ini ada aktivitas; jika masih 0 semua, langsung tampilkan Total XP!
        const adaXpMingguan = hasil.some((d) => d.xpMingguIni > 0);
        setModeTab(adaXpMingguan ? 'mingguan' : 'total');

        // Simpan posisi terakhir siswa sendiri untuk delta panah kunjungan berikutnya
        const urutSimpan = [...hasil].sort((a, b) => (adaXpMingguan ? b.xpMingguIni - a.xpMingguIni : b.totalXp - a.totalXp) || b.totalXp - a.totalXp);
        const posisiSayaSekarang = urutSimpan.findIndex((d) => d.studentId === sidAktif || d.docId === dataSaya?.id);
        if (sidAktif && posisiSayaSekarang >= 0) {
          setDoc(doc(db, 'siswa_progress', sidAktif), {
            posisiLeaderboardSebelumnya: posisiSayaSekarang,
            ukuranLigaSebelumnya: urutSimpan.length,
            liga: ligaSaya,
            ligaMingguKunci: kunciMinggu,
          }, { merge: true }).catch(() => {});
        }
      } catch (e) {
        console.error('Gagal muat leaderboard:', e);
      }
      setLoading(false);
    })();
  }, [studentId, studentDocId]);

  const daftar = useMemo(() => {
    const arr = [...daftarMentah];
    if (modeTab === 'mingguan') {
      arr.sort((a, b) => (b.xpMingguIni - a.xpMingguIni) || (b.totalXp - a.totalXp) || a.nama.localeCompare(b.nama));
    } else {
      arr.sort((a, b) => (b.totalXp - a.totalXp) || (b.xpMingguIni - a.xpMingguIni) || a.nama.localeCompare(b.nama));
    }
    return arr;
  }, [daftarMentah, modeTab]);

  const ambilXp = (d) => (modeTab === 'mingguan' ? d.xpMingguIni : d.totalXp);
  const isSaya = (d) => d.studentId === studentId || (studentDocId && d.docId === studentDocId);

  const posisiSaya = daftar.findIndex(isSaya);
  const top3 = daftar.slice(0, 3);
  const sisanya = daftar.slice(3);
  const WARNA_PODIUM = ['#f59e0b', '#94a3b8', '#d97706'];
  const semuaNol = daftar.length === 0 || daftar.every((d) => ambilXp(d) === 0);

  return (
    <div style={{ maxWidth: 620, margin: '0 auto', minHeight: '100vh', background: '#f8fafc', paddingBottom: 96 }}>
      {/* ---------------- HEADER GRADIENT ---------------- */}
      <div style={{
        background: 'linear-gradient(155deg, #0f766e 0%, #115e59 55%, #134e4a 100%)',
        borderRadius: '0 0 28px 28px', padding: '18px 20px 28px', color: 'white', position: 'relative', overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', top: -24, right: -24, width: 130, height: 130, borderRadius: '50%', background: 'rgba(255,255,255,0.06)' }} />
        <div style={{ position: 'absolute', bottom: -32, left: -30, width: 140, height: 140, borderRadius: '50%', background: 'rgba(255,255,255,0.05)' }} />

        <button
          type="button"
          onClick={() => navigate('/siswa/dashboard')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.16)', border: 'none', borderRadius: 999, padding: '6px 13px', color: 'white', cursor: 'pointer', fontSize: 12.5, fontWeight: 700, marginBottom: 14 }}
        >
          <ArrowLeft size={14} /> Kembali
        </button>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, position: 'relative' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Trophy size={22} color="#fde047" /> Papan Peringkat
            </h1>
            <p style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.82)', margin: '4px 0 0' }}>
              Kelas {kelasSiswa || '-'} · {daftar.length} siswa aktif
              {pakaiLiga && ligaSekarang && (
                <span style={{ background: 'rgba(255,255,255,0.2)', padding: '2px 8px', borderRadius: 999, marginLeft: 6, fontSize: 11, fontWeight: 700 }}>
                  Liga {ligaSekarang}
                </span>
              )}
            </p>
          </div>

          {/* Toggle Mingguan vs Total XP */}
          <div style={{ display: 'inline-flex', background: 'rgba(255,255,255,0.16)', borderRadius: 999, padding: 3, gap: 2 }}>
            <button
              type="button"
              onClick={() => setModeTab('total')}
              style={{
                border: 'none', borderRadius: 999, padding: '6px 13px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer',
                background: modeTab === 'total' ? '#ffffff' : 'transparent',
                color: modeTab === 'total' ? '#0f766e' : 'rgba(255,255,255,0.9)',
              }}
            >
              Total XP
            </button>
            <button
              type="button"
              onClick={() => setModeTab('mingguan')}
              style={{
                border: 'none', borderRadius: 999, padding: '6px 13px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer',
                background: modeTab === 'mingguan' ? '#ffffff' : 'transparent',
                color: modeTab === 'mingguan' ? '#0f766e' : 'rgba(255,255,255,0.9)',
              }}
            >
              Mingguan
            </button>
          </div>
        </div>

        <p style={{ fontSize: 11.2, color: 'rgba(255,255,255,0.72)', margin: '10px 0 0' }}>
          {modeTab === 'mingguan'
            ? 'XP mingguan dihitung dari latihan harian & E-Learning minggu ini (reset tiap Senin).'
            : 'Akumulasi seluruh XP belajar dari Latihan Harian, Kuis, dan E-Learning Reguler.'}
        </p>
      </div>

      <div style={{ padding: '0 14px', marginTop: -14 }}>
        {loading ? (
          <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13, padding: 44, background: 'white', borderRadius: 18, boxShadow: '0 4px 16px rgba(0,0,0,0.05)' }}>
            Memuat papan peringkat...
          </div>
        ) : !kelasSiswa ? (
          <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13, padding: 32, background: 'white', border: '1px dashed #cbd5e1', borderRadius: 18 }}>
            Data kelasmu belum lengkap. Silakan hubungi admin Gemilang.
          </div>
        ) : semuaNol ? (
          <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13, padding: 32, background: 'white', border: '1px dashed #cbd5e1', borderRadius: 18 }}>
            <Sparkles size={28} color="#0d9488" style={{ marginBottom: 8 }} />
            <div style={{ fontWeight: 800, color: '#1e293b', marginBottom: 4 }}>
              {modeTab === 'mingguan' ? 'Belum ada XP minggu ini' : 'Belum ada XP tercatat di kelasmu'}
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 14 }}>
              {modeTab === 'mingguan'
                ? 'Mulai latihan harian atau E-Learning untuk jadi #1 minggu ini, atau lihat peringkat Total XP!'
                : 'Yuk kerjakan Latihan Harian atau E-Learning Reguler untuk mengumpulkan XP pertamamu!'}
            </div>
            {modeTab === 'mingguan' && daftarMentah.some((d) => d.totalXp > 0) && (
              <button
                type="button"
                onClick={() => setModeTab('total')}
                style={{ background: '#0f766e', color: 'white', border: 'none', borderRadius: 10, padding: '8px 16px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
              >
                Lihat Peringkat Total XP
              </button>
            )}
          </div>
        ) : (
          <>
            {/* ---------------- PODIUM 3 BESAR ---------------- */}
            {top3.length > 0 && (
              <div style={{ background: 'white', borderRadius: 20, padding: '20px 14px 14px', boxShadow: '0 4px 20px rgba(15,23,42,0.06)', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 10 }}>
                  {[top3[1], top3[0], top3[2]].map((d, urutanTampil) => {
                    if (!d) return <div key={urutanTampil} style={{ flex: 1 }} />;
                    const posisiAsli = top3.indexOf(d);
                    const tinggi = posisiAsli === 0 ? 94 : posisiAsli === 1 ? 68 : 52;
                    const sayaSendiri = isSaya(d);
                    return (
                      <div key={d.studentId || d.docId} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0 }}>
                        <Avatar
                          nama={d.nama}
                          fotoUrl={d.fotoUrl}
                          size={posisiAsli === 0 ? 58 : 46}
                          cincin={sayaSendiri ? '#4f46e5' : WARNA_PODIUM[posisiAsli]}
                        />
                        <div style={{ fontSize: posisiAsli === 0 ? 12.5 : 11.5, fontWeight: 800, color: '#1e293b', marginTop: 7, textAlign: 'center', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {d.nama.split(' ')[0]}{sayaSendiri ? ' (Kamu)' : ''}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 800, color: '#0f766e', marginTop: 1 }}>
                          {ambilXp(d).toLocaleString('id-ID')} XP
                        </div>
                        <div style={{
                          width: '100%', height: tinggi, marginTop: 8, borderRadius: '14px 14px 0 0',
                          background: `linear-gradient(180deg, ${WARNA_PODIUM[posisiAsli]}33, ${WARNA_PODIUM[posisiAsli]}12)`,
                          border: `1px solid ${WARNA_PODIUM[posisiAsli]}55`, borderBottom: 'none',
                          display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 8,
                        }}>
                          <span style={{ fontSize: 20, fontWeight: 900, color: WARNA_PODIUM[posisiAsli] }}>#{posisiAsli + 1}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ---------------- SISANYA (peringkat 4+) ---------------- */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sisanya.map((d, i) => {
                const peringkat = i + 4;
                const sayaSendiri = isSaya(d);
                const posisiSekarang = peringkat - 1;
                const delta = d.posisiSebelumnya !== null ? d.posisiSebelumnya - posisiSekarang : null;
                return (
                  <div
                    key={d.studentId || d.docId}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 11, padding: '10px 14px', borderRadius: 16,
                      background: sayaSendiri ? '#f0fdfa' : 'white',
                      border: sayaSendiri ? '2px solid #0d9488' : '1px solid #e2e8f0',
                      boxShadow: '0 1px 4px rgba(15,23,42,0.03)',
                    }}
                  >
                    <div style={{ width: 24, textAlign: 'center', fontSize: 13, fontWeight: 800, color: '#64748b' }}>{peringkat}</div>
                    <Avatar nama={d.nama} fotoUrl={d.fotoUrl} size={40} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {d.nama} {sayaSendiri && <span style={{ color: '#0f766e', fontWeight: 800 }}>(Kamu)</span>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                        {d.streak > 0 && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10.5, color: '#d97706', fontWeight: 600 }}>
                            <Flame size={11} /> {d.streak} hari aktif
                          </span>
                        )}
                        {modeTab === 'mingguan' && d.totalXp > 0 && (
                          <span style={{ fontSize: 10.5, color: '#94a3b8' }}>Total {d.totalXp.toLocaleString('id-ID')} XP</span>
                        )}
                      </div>
                    </div>
                    {delta !== null && delta !== 0 && (
                      <span style={{ fontSize: 11, fontWeight: 800, color: delta > 0 ? '#16a34a' : '#dc2626' }}>
                        {delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`}
                      </span>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 800, color: '#0f766e', fontSize: 12.5, background: '#f0fdfa', border: '1px solid #ccfbf1', padding: '5px 10px', borderRadius: 999, flexShrink: 0 }}>
                      <Trophy size={12} /> {ambilXp(d).toLocaleString('id-ID')}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* ---------------- BAR POSISI SAYA (kalau di luar top 3) ---------------- */}
      {!loading && !semuaNol && posisiSaya >= 3 && (
        <div style={{
          position: 'sticky', bottom: 76, marginTop: 16, marginLeft: 14, marginRight: 14,
          background: '#134e4a', borderRadius: 16, padding: '11px 16px', color: 'white',
          display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 6px 20px rgba(0,0,0,0.2)',
        }}>
          <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.9 }}>Posisimu sekarang:</span>
          <span style={{ fontSize: 16, fontWeight: 900, color: '#fde047' }}>#{posisiSaya + 1}</span>
          <span style={{ fontSize: 11.5, opacity: 0.75 }}>dari {daftar.length}</span>
          <span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 800 }}>
            {ambilXp(daftar[posisiSaya]).toLocaleString('id-ID')} XP
          </span>
        </div>
      )}
    </div>
  );
}
