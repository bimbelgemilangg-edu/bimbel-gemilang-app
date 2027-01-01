// src/pages/teacher/modul/ModulPeganganGuru.jsx
// ==============================================================================
// MODUL PDF & BANK SOAL PEGANGAN TENTOR — TERKUNCI PER KELAS -> MAPEL -> BAB
// ==============================================================================
// 1 pintu kerja untuk tentor:
//   1. Memilih Folder Kelas spesifik (Kelas 7 SMP / 8 SMP / 9 SMP / 10 SMA / dst.)
//      sehingga TIDAK MUNGKIN soal Kelas 9 tercampur ke siswa Kelas 7.
//   2. Membaca Modul PDF HD resmi yang sama persis dengan siswa (dengan halaman
//      Kunci & Pembahasan otomatis terbuka untuk panduan mengajar di kelas).
//   3. Memilih soal dari 3.525 Bank Soal Master yang 100% selaras per Bab & Subbab,
//      lalu 1 klik "Terbitkan Jadi Kuis Kelas" (langsung masuk editor ManageQuiz
//      dengan judul, target kelas, dan soal lengkap sudah terisi otomatis).
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../../firebase';
import {
  BookOpen, FileQuestion, Check, Search, Lock,
  ChevronDown, ChevronUp, Send, Info, FolderOpen,
} from 'lucide-react';
import PdfModulBabReader from '../../student/elearning/PdfModulBabReader';
import {
  SEMUA_FOLDER_KELAS,
  ambilKatalogModulKelas,
  ambilBankSoalResmiPerKelas,
  normalisasiKodeMapelStandar,
  labelKelasResmi,
  pilihSoalAcakTerarah,
} from '../../../data/bankSoalPerKelasRegistry';
import { konversiBankSoalKeItemKuis } from '../../../utils/pencocokKisiKisiBankSoal';

const FOLDER_SIAP = SEMUA_FOLDER_KELAS.filter((f) => f.status === 'siap');
const FOLDER_MENYUSUL = SEMUA_FOLDER_KELAS.filter((f) => f.status !== 'siap');

function ekstrakHakMapelTentor(guruData = null) {
  if (!guruData) return new Set();
  const rawList = [];
  if (guruData.kodeMapel) rawList.push(...String(guruData.kodeMapel).split(','));
  if (guruData.mapel) rawList.push(...String(guruData.mapel).split(','));
  if (Array.isArray(guruData.mapelList)) rawList.push(...guruData.mapelList);
  const set = new Set();
  rawList.forEach((item) => {
    const k = normalisasiKodeMapelStandar(item);
    if (k) set.add(k);
  });
  return set;
}

export default function ModulPeganganGuru() {
  const navigate = useNavigate();
  const isAdminUser =
    localStorage.getItem('isLoggedIn') === 'true' ||
    localStorage.getItem('isOwnerLoggedIn') === 'true';

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [guruData, setGuruData] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('teacherData') || localStorage.getItem('guruInfo') || '{}');
    } catch {
      return {};
    }
  });

  // Folder Kelas aktif (default Kelas 7 SMP)
  const [selectedKelas, setSelectedKelas] = useState(7);
  const [activeMapelKode, setActiveMapelKode] = useState('');
  const [activeBabId, setActiveBabId] = useState('');
  const [workspaceTab, setWorkspaceTab] = useState('pdf'); // 'pdf' | 'soal'
  const [pdfJumpPage, setPdfJumpPage] = useState(1);

  // Filter Bank Soal pada Bab aktif
  const [filterSubbab, setFilterSubbab] = useState('SEMUA');
  const [filterKesulitan, setFilterKesulitan] = useState('SEMUA');
  const [searchSoal, setSearchSoal] = useState('');
  const [selectedSoalIds, setSelectedSoalIds] = useState(() => new Set());
  const [expandedSoalId, setExpandedSoalId] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Segarkan profil guru agar hak mapel selalu akurat
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const saved = JSON.parse(localStorage.getItem('teacherData') || localStorage.getItem('guruInfo') || '{}');
        const guruId = saved?.guruId || '';
        const nama = saved?.nama || '';
        if (guruId) {
          const snap = await getDocs(query(collection(db, 'teachers'), where('guruId', '==', guruId)));
          if (alive && !snap.empty) setGuruData({ id: snap.docs[0].id, ...snap.docs[0].data() });
        } else if (nama) {
          const snap = await getDocs(query(collection(db, 'teachers'), where('nama', '==', nama)));
          if (alive && !snap.empty) setGuruData({ id: snap.docs[0].id, ...snap.docs[0].data() });
        }
      } catch {
        /* pakai data localStorage */
      }
    })();
    return () => { alive = false; };
  }, []);

  const hakMapelSet = useMemo(() => ekstrakHakMapelTentor(guruData), [guruData]);

  // Katalog mapel + bab untuk kelas aktif (tersaring sesuai hak mapel tentor)
  const semuaMapelKelas = useMemo(() => ambilKatalogModulKelas(selectedKelas), [selectedKelas]);

  const mapelTerlihat = useMemo(() => {
    if (isAdminUser || hakMapelSet.size === 0) return semuaMapelKelas;
    const cocok = semuaMapelKelas.filter((m) => hakMapelSet.has(m.kodeBaku));
    return cocok;
  }, [semuaMapelKelas, isAdminUser, hakMapelSet]);

  // Pastikan mapel & bab aktif selalu sinkron saat ganti kelas/mapel
  const activeMapel = useMemo(() => {
    return mapelTerlihat.find((m) => m.kode === activeMapelKode) || mapelTerlihat[0] || null;
  }, [mapelTerlihat, activeMapelKode]);

  const activeBab = useMemo(() => {
    if (!activeMapel?.babs?.length) return null;
    return activeMapel.babs.find((b) => b.babId === activeBabId) || activeMapel.babs[0] || null;
  }, [activeMapel, activeBabId]);

  // Soal resmi yang TERKUNCI 100% pada selectedKelas + activeMapel + activeBab
  const soalBabAktif = useMemo(() => {
    if (!activeMapel || !activeBab) return [];
    return ambilBankSoalResmiPerKelas({
      kelas: selectedKelas,
      mapelKode: activeMapel.kodeBaku,
      babId: activeBab.babId,
      format: 'bank',
    });
  }, [selectedKelas, activeMapel, activeBab]);

  const soalTersaring = useMemo(() => {
    const q = searchSoal.trim().toLowerCase();
    return soalBabAktif.filter((s) => {
      if (filterSubbab !== 'SEMUA' && String(s.subbabHuruf || '').toUpperCase() !== filterSubbab) return false;
      if (filterKesulitan !== 'SEMUA') {
        const k = String(s.kesulitan || 'sedang').toLowerCase();
        if (filterKesulitan === 'sulit') {
          if (k !== 'sulit' && k !== 'sangat-sulit') return false;
        } else if (k !== filterKesulitan) return false;
      }
      if (q) {
        const hay = `${s.teksSoal || ''} ${s.bacaan || ''} ${s.labelSubbab || ''} ${s.kompetensi || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [soalBabAktif, filterSubbab, filterKesulitan, searchSoal]);

  const handleGantiKelas = (k) => {
    setSelectedKelas(k);
    setActiveMapelKode('');
    setActiveBabId('');
    setFilterSubbab('SEMUA');
    setFilterKesulitan('SEMUA');
    setSearchSoal('');
    setSelectedSoalIds(new Set());
    setPdfJumpPage(1);
  };

  const handlePilihBab = (bab) => {
    setActiveBabId(bab.babId);
    setFilterSubbab('SEMUA');
    setFilterKesulitan('SEMUA');
    setSearchSoal('');
    setSelectedSoalIds(new Set());
    setPdfJumpPage(1);
  };

  const togglePilihSoal = (id) => {
    setSelectedSoalIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePilihAcak = (jumlah) => {
    const hasil = pilihSoalAcakTerarah(soalTersaring, jumlah);
    if (hasil.length === 0) return;
    setSelectedSoalIds(new Set(hasil.map((s) => s.id)));
    setToast(`🎲 ${hasil.length} soal acak dipilih dari ${filterSubbab === 'SEMUA' ? activeBab?.judulBab : `Subbab ${filterSubbab}`}.`);
    setTimeout(() => setToast(''), 3000);
  };

  const handleTerbitkanKeKuis = () => {
    const dipilih = soalBabAktif.filter((s) => selectedSoalIds.has(s.id));
    if (dipilih.length === 0 || !activeMapel || !activeBab) return;

    const converted = dipilih.map((s, idx) =>
      konversiBankSoalKeItemKuis(
        s,
        idx,
        `Kelas ${selectedKelas} · Bab ${activeBab.babNomor}: ${activeBab.judulBab}`
      )
    );

    const subLabel = filterSubbab !== 'SEMUA' ? ` (Subbab ${filterSubbab})` : '';
    const judulOtomatis = `Latihan Bab ${activeBab.babNomor}: ${activeBab.judulBab}${subLabel} — Kelas ${selectedKelas}`;
    const payload = {
      quizTitle: judulOtomatis,
      targetKelas: labelKelasResmi(selectedKelas),
      kelasAngka: selectedKelas,
      mapelKodeBaku: activeMapel.kodeBaku,
      mapelNama: activeMapel.nama,
      babId: activeBab.babId,
      questions: converted,
      createdAt: Date.now(),
    };

    try {
      sessionStorage.setItem('gemilang_prefill_quiz_bab', JSON.stringify(payload));
    } catch (e) {
      alert('Gagal menyiapkan data kuis: ' + e.message);
      return;
    }

    navigate('/guru/modul/quiz');
  };

  const totalSoalSemuaFolder = FOLDER_SIAP.reduce((acc, f) => acc + f.bankSoal.length, 0);
  const totalBabSemuaFolder = FOLDER_SIAP.reduce(
    (acc, f) => acc + f.modulMapels.reduce((mAcc, m) => mAcc + (m.babs?.length || 0), 0),
    0
  );

  return (
    <div style={{ maxWidth: 1220, margin: '0 auto', padding: isMobile ? '12px 10px 90px' : '20px 20px 90px' }}>
      {toast && (
        <div style={{
          position: 'fixed', top: 18, right: 18, zIndex: 1300, maxWidth: 380,
          background: '#0f172a', color: '#fff', padding: '11px 16px', borderRadius: 12,
          fontSize: 12.5, fontWeight: 700, boxShadow: '0 10px 28px rgba(0,0,0,0.22)',
        }}>
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{
        background: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 60%, #0284c7 100%)',
        color: '#ffffff', borderRadius: 18, padding: isMobile ? '16px 15px' : '20px 24px',
        marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        flexWrap: 'wrap', gap: 12,
      }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.1, textTransform: 'uppercase', color: '#bfdbfe' }}>
            Folder Resmi Per Kelas · 100% Selaras Modul Siswa
          </div>
          <h1 style={{ margin: '4px 0 4px', fontSize: isMobile ? 19 : 22, fontWeight: 900 }}>
            📚 Modul PDF &amp; Bank Soal Pegangan Tentor
          </h1>
          <p style={{ margin: 0, fontSize: 12.5, color: '#dbeafe', maxWidth: 700, lineHeight: 1.5 }}>
            Baca modul PDF panduan mengajar (kunci &amp; pembahasan terbuka otomatis), lalu pilih soal latihan sesuai <strong>Kelas → Mapel → Bab → Subbab</strong> untuk langsung diterbitkan ke siswa.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div style={{
            background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.28)',
            borderRadius: 12, padding: '8px 13px', textAlign: 'center',
          }}>
            <div style={{ fontSize: 17, fontWeight: 900 }}>{totalBabSemuaFolder}</div>
            <div style={{ fontSize: 10.5, color: '#dbeafe' }}>Modul PDF</div>
          </div>
          <div style={{
            background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.28)',
            borderRadius: 12, padding: '8px 13px', textAlign: 'center',
          }}>
            <div style={{ fontSize: 17, fontWeight: 900 }}>{totalSoalSemuaFolder.toLocaleString('id-ID')}</div>
            <div style={{ fontSize: 10.5, color: '#dbeafe' }}>Soal Terpetakan</div>
          </div>
        </div>
      </div>

      {/* Baris 1: Pemilih Folder Kelas Spesifik */}
      <div style={{
        background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14,
        padding: '12px 14px', marginBottom: 14,
      }}>
        <div style={{
          fontSize: 11.5, fontWeight: 800, color: '#475569', marginBottom: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6,
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FolderOpen size={14} color="#2563eb" /> 1. PILIH FOLDER KELAS (TERKUNCI KETAT — ANTI SALAH KELAS)
          </span>
          <span style={{ fontSize: 11, fontWeight: 600, color: '#0f766e' }}>
            Untuk TKA/UTBK Lintas Bab → gunakan menu <strong>Kelas Pendampingan</strong>
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {FOLDER_SIAP.map((f) => {
            const aktif = selectedKelas === f.kelas;
            const jmlBab = f.modulMapels.reduce((a, m) => a + (m.babs?.length || 0), 0);
            return (
              <button
                key={f.kelas}
                type="button"
                onClick={() => handleGantiKelas(f.kelas)}
                style={{
                  padding: '9px 14px', borderRadius: 11, cursor: 'pointer', textAlign: 'left',
                  border: aktif ? '2px solid #2563eb' : '1px solid #cbd5e1',
                  background: aktif ? '#eff6ff' : '#f8fafc',
                  color: aktif ? '#1d4ed8' : '#334155',
                  transition: 'all 0.15s',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 800 }}>📁 {f.label}</div>
                <div style={{ fontSize: 11, color: aktif ? '#2563eb' : '#64748b', marginTop: 2 }}>
                  {jmlBab} Bab PDF · {f.bankSoal.length.toLocaleString('id-ID')} soal
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 10, fontSize: 11.5, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Info size={13} color="#94a3b8" />
          <span>
            Folder <strong>SD Kelas 1–6</strong> ({FOLDER_MENYUSUL.filter((x) => x.jenjang === 'SD').length} kelas) &amp; <strong>SMA Kelas 11–12</strong> (serta mapel peminatan SMA 10) akan menyusul otomatis ke struktur folder ini. Sementara itu, untuk kelas tersebut tentor tetap bisa membuat kuis terkunci kelas lewat <strong>Latihan &amp; Kuis Kelas → Cari Soal AI</strong>.
          </span>
        </div>
      </div>

      {/* Baris 2: Pemilih Mapel (Terkunci Hak Mapel Tentor) */}
      <div style={{
        background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14,
        padding: '12px 14px', marginBottom: 14,
      }}>
        <div style={{ fontSize: 11.5, fontWeight: 800, color: '#475569', marginBottom: 8 }}>
          2. PILIH MATA PELAJARAN DI {labelKelasResmi(selectedKelas).toUpperCase()}
          {!isAdminUser && hakMapelSet.size > 0 && (
            <span style={{ fontWeight: 600, color: '#64748b', marginLeft: 8 }}>
              (Disaring sesuai mapel ajar Anda)
            </span>
          )}
        </div>

        {mapelTerlihat.length === 0 ? (
          <div style={{
            padding: '16px 14px', borderRadius: 11, background: '#fffbeb', border: '1px solid #fde68a',
            color: '#92400e', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 10,
          }}>
            <Lock size={16} style={{ flexShrink: 0 }} />
            <div>
              Mapel yang terdaftar pada akun Anda belum memiliki folder modul di <strong>{labelKelasResmi(selectedKelas)}</strong> (mis. mapel peminatan SMA 10 sedang menyusul). Pilih folder kelas lain di atas atau gunakan pembuat kuis AI di <strong>Latihan &amp; Kuis Kelas</strong>.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {mapelTerlihat.map((m) => {
              const aktif = activeMapel?.kode === m.kode;
              return (
                <button
                  key={m.kode}
                  type="button"
                  onClick={() => {
                    setActiveMapelKode(m.kode);
                    setActiveBabId(m.babs?.[0]?.babId || '');
                    setFilterSubbab('SEMUA');
                    setFilterKesulitan('SEMUA');
                    setSelectedSoalIds(new Set());
                    setPdfJumpPage(1);
                  }}
                  style={{
                    padding: '8px 14px', borderRadius: 10, cursor: 'pointer',
                    border: aktif ? `2px solid ${m.warna || '#2563eb'}` : '1px solid #e2e8f0',
                    background: aktif ? (m.badgeBg || '#eff6ff') : '#ffffff',
                    color: aktif ? (m.warnaTua || '#1e40af') : '#334155',
                    fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 7,
                  }}
                >
                  <span>{m.emoji}</span>
                  <span>{m.nama}</span>
                  <span style={{
                    fontSize: 10.5, fontWeight: 700, padding: '1px 7px', borderRadius: 999,
                    background: aktif ? '#ffffff' : '#f1f5f9', color: '#475569',
                  }}>
                    {m.babs.length} bab · {m.totalSoalMapel} soal
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Baris 3: Daftar Bab + Ruang Kerja (PDF Pegangan & Bank Soal Bab) */}
      {activeMapel && activeBab && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '290px minmax(0, 1fr)',
          gap: 14,
          alignItems: 'start',
        }}>
          {/* Panel Kiri: Daftar Bab sesuai Modul PDF */}
          <div style={{
            background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14,
            padding: 12, position: isMobile ? 'static' : 'sticky', top: 14,
          }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#475569', marginBottom: 8 }}>
              3. DAFTAR BAB ({activeMapel.nama.toUpperCase()} KELAS {selectedKelas})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {activeMapel.babs.map((b) => {
                const aktif = activeBab.babId === b.babId;
                return (
                  <button
                    key={b.babId}
                    type="button"
                    onClick={() => handlePilihBab(b)}
                    style={{
                      textAlign: 'left', padding: '10px 11px', borderRadius: 10, cursor: 'pointer',
                      border: aktif ? `1.5px solid ${activeMapel.warna || '#2563eb'}` : '1px solid #e2e8f0',
                      background: aktif ? (activeMapel.badgeBg || '#eff6ff') : '#ffffff',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{
                        fontSize: 10.5, fontWeight: 800, padding: '2px 7px', borderRadius: 999,
                        background: aktif ? (activeMapel.warna || '#2563eb') : '#f1f5f9',
                        color: aktif ? '#ffffff' : '#475569',
                      }}>
                        Bab {b.babNomor} · Sem {b.semester || 1}
                      </span>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: '#059669' }}>
                        {b.jumlahSoal} soal
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a', marginTop: 5, lineHeight: 1.35 }}>
                      {b.judulBab}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 3 }}>
                      {b.jumlahHalaman || '-'} hal PDF · {(b.subbab || []).length} subbab
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Panel Kanan: 2 Tab (Baca Modul PDF Pegangan & Pilih Soal Bab) */}
          <div style={{
            background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14,
            overflow: 'hidden', minWidth: 0,
          }}>
            {/* Header Bab & Switch Tab */}
            <div style={{
              padding: '14px 16px', borderBottom: '1px solid #e2e8f0',
              background: '#f8fafc', display: 'flex', justifyContent: 'space-between',
              alignItems: 'center', flexWrap: 'wrap', gap: 10,
            }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, color: activeMapel.warna || '#2563eb' }}>
                  {labelKelasResmi(selectedKelas)} · {activeMapel.nama} · Bab {activeBab.babNomor} (Semester {activeBab.semester || 1})
                </div>
                <h2 style={{ margin: '2px 0 0', fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
                  {activeBab.judulBab}
                </h2>
              </div>

              <div style={{ display: 'flex', gap: 6, background: '#e2e8f0', padding: 3, borderRadius: 10 }}>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('pdf')}
                  style={{
                    padding: '7px 13px', borderRadius: 8, border: 'none', cursor: 'pointer',
                    fontSize: 12.5, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6,
                    background: workspaceTab === 'pdf' ? '#ffffff' : 'transparent',
                    color: workspaceTab === 'pdf' ? '#1d4ed8' : '#475569',
                  }}
                >
                  <BookOpen size={14} /> Modul PDF Tentor
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab('soal')}
                  style={{
                    padding: '7px 13px', borderRadius: 8, border: 'none', cursor: 'pointer',
                    fontSize: 12.5, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6,
                    background: workspaceTab === 'soal' ? '#ffffff' : 'transparent',
                    color: workspaceTab === 'soal' ? '#047857' : '#475569',
                  }}
                >
                  <FileQuestion size={14} /> Bank Soal Bab ({soalBabAktif.length})
                </button>
              </div>
            </div>

            {/* Isi Tab */}
            <div style={{ padding: isMobile ? 12 : 16 }}>
              {workspaceTab === 'pdf' ? (
                <div>
                  <div style={{
                    background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 11,
                    padding: '9px 12px', marginBottom: 12, fontSize: 12, color: '#065f46',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8,
                  }}>
                    <span>
                      🔓 <strong>Mode Pegangan Tentor:</strong> Kunci jawaban &amp; pembahasan pada halaman akhir modul otomatis terbuka.
                    </span>
                    <button
                      type="button"
                      onClick={() => setWorkspaceTab('soal')}
                      style={{
                        padding: '6px 12px', borderRadius: 8, border: 'none',
                        background: '#059669', color: '#fff', fontSize: 12, fontWeight: 800,
                        cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                      }}
                    >
                      <Send size={13} /> Pilih &amp; Terbitkan Soal Bab Ini →
                    </button>
                  </div>

                  {/* Lompat Cepat Subbab + Latihan + Kunci */}
                  {Array.isArray(activeBab.subbab) && activeBab.subbab.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                      {activeBab.subbab.map((sb) => (
                        <button
                          key={sb.huruf}
                          type="button"
                          onClick={() => setPdfJumpPage(sb.halaman || 1)}
                          style={{
                            padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                            border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', cursor: 'pointer',
                          }}
                        >
                          {sb.huruf}. {sb.judul} (Hal {sb.halaman || 1})
                        </button>
                      ))}
                      {activeBab.halamanLatihan && (
                        <button
                          type="button"
                          onClick={() => setPdfJumpPage(activeBab.halamanLatihan)}
                          style={{
                            padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                            border: '1px solid #fde68a', background: '#fffbeb', color: '#b45309', cursor: 'pointer',
                          }}
                        >
                          ✍️ Latihan HOTS (Hal {activeBab.halamanLatihan})
                        </button>
                      )}
                      {activeBab.halamanKunci && (
                        <button
                          type="button"
                          onClick={() => setPdfJumpPage(activeBab.halamanKunci)}
                          style={{
                            padding: '5px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                            border: '1px solid #a7f3d0', background: '#ecfdf5', color: '#047857', cursor: 'pointer',
                          }}
                        >
                          🔑 Kunci &amp; Pembahasan (Hal {activeBab.halamanKunci})
                        </button>
                      )}
                    </div>
                  )}

                  <PdfModulBabReader
                    bab={activeBab}
                    accentColor={activeMapel.warna || '#2563eb'}
                    targetPage={pdfJumpPage}
                    unlockKunciDefault={true}
                    isMobile={isMobile}
                  />
                </div>
              ) : (
                <div>
                  {/* Filter Subbab & Kesulitan + Tombol Pilih Acak */}
                  <div style={{
                    background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12,
                    padding: 12, marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 10,
                  }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <div style={{ position: 'relative', flex: '1 1 200px' }}>
                        <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                        <input
                          type="text"
                          value={searchSoal}
                          onChange={(e) => setSearchSoal(e.target.value)}
                          placeholder="Cari kata kunci di soal bab ini..."
                          style={{
                            width: '100%', boxSizing: 'border-box', padding: '7px 10px 7px 32px',
                            borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5,
                          }}
                        />
                      </div>

                      <select
                        value={filterSubbab}
                        onChange={(e) => setFilterSubbab(e.target.value)}
                        style={{
                          padding: '7px 10px', borderRadius: 9, border: '1px solid #c4b5fd',
                          background: '#f5f3ff', color: '#5b21b6', fontSize: 12.5, fontWeight: 700, maxWidth: 280,
                        }}
                      >
                        <option value="SEMUA">Semua Subbab ({soalBabAktif.length} soal)</option>
                        {(activeBab.subbab || []).map((sb) => (
                          <option key={sb.huruf} value={sb.huruf}>
                            {sb.huruf}. {sb.judul} ({sb.jumlahSoal || 0} soal)
                          </option>
                        ))}
                      </select>

                      <select
                        value={filterKesulitan}
                        onChange={(e) => setFilterKesulitan(e.target.value)}
                        style={{
                          padding: '7px 10px', borderRadius: 9, border: '1px solid #cbd5e1',
                          background: '#fff', fontSize: 12.5, fontWeight: 600,
                        }}
                      >
                        <option value="SEMUA">Semua Level</option>
                        <option value="mudah">Mudah</option>
                        <option value="sedang">Sedang</option>
                        <option value="sulit">Sulit / HOTS</option>
                      </select>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontSize: 12, color: '#475569' }}>
                        Menampilkan <strong>{soalTersaring.length}</strong> soal terkunci di <strong>{labelKelasResmi(selectedKelas)} · Bab {activeBab.babNomor}</strong> ({selectedSoalIds.size} dipilih)
                      </span>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => handlePilihAcak(5)}
                          style={{
                            padding: '6px 11px', borderRadius: 8, border: '1px solid #c7d2fe',
                            background: '#eef2ff', color: '#4338ca', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                          }}
                        >
                          🎲 Pilih 5 Acak
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePilihAcak(10)}
                          style={{
                            padding: '6px 11px', borderRadius: 8, border: '1px solid #c7d2fe',
                            background: '#eef2ff', color: '#4338ca', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                          }}
                        >
                          🎲 Pilih 10 Acak
                        </button>
                        {selectedSoalIds.size > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedSoalIds(new Set())}
                            style={{
                              padding: '6px 10px', borderRadius: 8, border: '1px solid #fecaca',
                              background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                            }}
                          >
                            Reset Pilihan
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Daftar Soal Bab */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {soalTersaring.map((soal, idx) => {
                      const checked = selectedSoalIds.has(soal.id);
                      const expanded = expandedSoalId === soal.id;
                      return (
                        <div
                          key={soal.id}
                          style={{
                            border: checked ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                            background: checked ? '#f8faff' : '#ffffff',
                            borderRadius: 12, padding: 13,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                            <button
                              type="button"
                              onClick={() => togglePilihSoal(soal.id)}
                              style={{
                                width: 22, height: 22, borderRadius: 6, flexShrink: 0, marginTop: 2,
                                border: checked ? 'none' : '1.5px solid #cbd5e1',
                                background: checked ? '#2563eb' : '#ffffff',
                                color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                cursor: 'pointer',
                              }}
                              aria-label="Pilih soal"
                            >
                              {checked && <Check size={14} strokeWidth={3} />}
                            </button>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 6 }}>
                                <span style={{ fontSize: 11, fontWeight: 800, color: '#475569' }}>#{idx + 1}</span>
                                <span style={{
                                  fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                                  background: '#dbeafe', color: '#1d4ed8',
                                }}>
                                  Kelas {soal.kelas}
                                </span>
                                {soal.subbabHuruf && (
                                  <span style={{
                                    fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                                    background: '#f5f3ff', color: '#6d28d9',
                                  }}>
                                    Subbab {soal.subbabHuruf}
                                  </span>
                                )}
                                <span style={{
                                  fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                                  background: soal.kesulitan === 'mudah' ? '#dcfce7' : (soal.kesulitan === 'sedang' ? '#fef3c7' : '#fee2e2'),
                                  color: soal.kesulitan === 'mudah' ? '#15803d' : (soal.kesulitan === 'sedang' ? '#b45309' : '#b91c1c'),
                                  textTransform: 'capitalize',
                                }}>
                                  {soal.kesulitan}
                                </span>
                                {soal.levelKognitif && (
                                  <span style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>
                                    {soal.levelKognitif}
                                  </span>
                                )}
                              </div>

                              <div style={{ fontSize: 13.5, color: '#0f172a', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                                {soal.teksSoal}
                              </div>

                              {soal.gambarUrls?.[0] && (
                                <img
                                  src={soal.gambarUrls[0]}
                                  alt="Gambar soal"
                                  style={{
                                    marginTop: 8, maxWidth: '100%', maxHeight: 200,
                                    borderRadius: 8, border: '1px solid #e2e8f0',
                                  }}
                                />
                              )}

                              <div style={{
                                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                                gap: 6, marginTop: 8,
                              }}>
                                {(soal.opsiJawaban || []).map((o) => {
                                  const isKunci = String(soal.kunci || '').toUpperCase() === o.key;
                                  return (
                                    <div
                                      key={o.key}
                                      style={{
                                        padding: '6px 9px', borderRadius: 8, fontSize: 12.5,
                                        background: isKunci ? '#ecfdf5' : '#f8fafc',
                                        border: isKunci ? '1px solid #86efac' : '1px solid #e2e8f0',
                                        color: isKunci ? '#065f46' : '#334155',
                                        fontWeight: isKunci ? 700 : 400,
                                      }}
                                    >
                                      <strong>{o.key}.</strong> {o.teks} {isKunci && '✓'}
                                    </div>
                                  );
                                })}
                              </div>

                              <div style={{ marginTop: 8 }}>
                                <button
                                  type="button"
                                  onClick={() => setExpandedSoalId(expanded ? null : soal.id)}
                                  style={{
                                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                                    fontSize: 12, fontWeight: 700, color: '#2563eb',
                                    display: 'inline-flex', alignItems: 'center', gap: 4,
                                  }}
                                >
                                  {expanded ? <>Sembunyikan pembahasan <ChevronUp size={13} /></> : <>Lihat kunci &amp; pembahasan <ChevronDown size={13} /></>}
                                </button>
                                {expanded && soal.pembahasan && (
                                  <div style={{
                                    marginTop: 6, padding: '9px 11px', borderRadius: 9,
                                    background: '#fffbeb', border: '1px solid #fde68a',
                                    fontSize: 12.5, color: '#78350f', lineHeight: 1.55, whiteSpace: 'pre-line',
                                  }}>
                                    <strong>Kunci: {soal.kunci}</strong>
                                    <div style={{ marginTop: 4 }}>{soal.pembahasan}</div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Bar saat ada soal terpilih */}
      {selectedSoalIds.size > 0 && activeMapel && activeBab && (
        <div style={{
          position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)',
          zIndex: 1200, width: 'min(94vw, 760px)',
          background: '#0f172a', color: '#ffffff', borderRadius: 16,
          padding: '12px 18px', boxShadow: '0 16px 40px rgba(15,23,42,0.35)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
        }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 800 }}>
              ✅ {selectedSoalIds.size} soal terpilih ({labelKelasResmi(selectedKelas)})
            </div>
            <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
              {activeMapel.nama} · Bab {activeBab.babNomor}: {activeBab.judulBab}
            </div>
          </div>
          <button
            type="button"
            onClick={handleTerbitkanKeKuis}
            style={{
              padding: '10px 18px', borderRadius: 11, border: 'none',
              background: 'linear-gradient(135deg, #10b981, #059669)', color: '#ffffff',
              fontSize: 13, fontWeight: 800, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: 7,
            }}
          >
            <Send size={15} /> Terbitkan Jadi Kuis Kelas →
          </button>
        </div>
      )}
    </div>
  );
}
