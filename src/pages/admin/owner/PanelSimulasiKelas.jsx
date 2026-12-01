// src/pages/admin/owner/PanelSimulasiKelas.jsx
// ============================================================
// PANEL DECISION ENGINE: SIMULASI PECAH KELAS CROWDED
// (Khusus Dashboard Owner: Evaluasi Kapasitas Ideal 11 Siswa,
// Perhitungan Beban Gaji Tambahan Guru, Analisis BEP, & Draf Diskusi AI)
// ============================================================

import React, { useState, useMemo, useEffect } from 'react';
import {
  Scale, Users, ArrowRight, CheckCircle2, AlertTriangle, Sparkles,
  Layers, AlertCircle, HelpCircle, DollarSign, Calendar
} from 'lucide-react';

import {
  rp as defaultRp,
  hitungKapasitasSemuaKelas,
  simulasiPecahKelas,
  buatPromptKonsultasiAi,
  hitungFinansialRiil,
} from '../manajemen/manajemenUtils';
import InputRupiah from '../../../components/InputRupiah';

export default function PanelSimulasiKelas({
  students = [],
  logs = [],
  teacherLogs = [],
  rp: rpProp,
  isMobile = false,
}) {
  const formatRp = rpProp || defaultRp;
  const [kelasTerpilihKey, setKelasTerpilihKey] = useState('Kelas 7 SMP');
  const [copySuccess, setCopySuccess] = useState(false);

  // Parameter Interaktif Simulasi
  const [simulasiConfig, setSimulasiConfig] = useState({
    sppPerBulan: 350000,
    honorPerSesi: 30000,
    sesiPerMinggu: 5,
  });

  // Parameter Simulasi Khusus: Kelas 9 TKA Switch + Kelas 7 Pecah + TSP + Stress-Test Desember
  const [sesiKelas7PerMinggu, setSesiKelas7PerMinggu] = useState(4);
  const [tspSesiPerMinggu, setTspSesiPerMinggu] = useState(5);
  const [persenLanjutDesember, setPersenLanjutDesember] = useState(80);
  const [kelas9RegulerPecah, setKelas9RegulerPecah] = useState(true);

  // Deteksi Data Siswa Aktif Riil Kelas 9 & Kelas 7 dari Firestore
  const simulasiTkaDanPecah = useMemo(() => {
    const siswaAktif = students.filter((s) => {
      const st = String(s.status || 'Aktif').toLowerCase();
      return st !== 'keluar' && st !== 'nonaktif' && st !== 'lulus' && !s.isBlocked;
    });

    const isKelas9 = (s) => {
      const txt = `${s.kelas || ''} ${s.grade || ''} ${s.jenjang || ''} ${s.program || ''}`.toLowerCase();
      return /\b(9|ix)\b/.test(txt) || txt.includes('kelas 9') || txt.includes('9 smp') || txt.includes('9 mts');
    };
    const isKelas7 = (s) => {
      const txt = `${s.kelas || ''} ${s.grade || ''} ${s.jenjang || ''} ${s.program || ''}`.toLowerCase();
      return /\b(7|vii)\b/.test(txt) || txt.includes('kelas 7') || txt.includes('7 smp') || txt.includes('7 mts');
    };

    const siswa9 = siswaAktif.filter(isKelas9);
    const siswa7 = siswaAktif.filter(isKelas7);

    const hitungSppBulanan = (list, defaultSpp) => {
      if (list.length === 0) return 0;
      return list.reduce((acc, s) => {
        const durasi = Math.max(1, parseInt(s.durasiBulan || s.durasi || 1, 10) || 1);
        const tagihan = parseInt(s.totalTagihan || s.hargaPaket || s.spp || 0, 10) || 0;
        const perBulan = tagihan > 0 ? Math.round(tagihan / durasi) : defaultSpp;
        return acc + perBulan;
      }, 0);
    };

    const omzet9Normal = hitungSppBulanan(siswa9, 350000);
    const omzet7Normal = hitungSppBulanan(siswa7, 300000);

    // Kelas 9: Senin TKA Switch (2 tentor x 2 kelas x 25rb = 100rb/Senin = 400rb/bln)
    // Selasa-Jumat Reguler SMP (4 hari: MTK, B.Ing, IPA, B.Indo) x (2 kelas atau 1 kelas) x 30rb (90 mnt) x 4 minggu
    const biaya9SeninTka = 100000 * 4; // Rp 400.000/bln
    const biaya9SelJum = (kelas9RegulerPecah ? 2 : 1) * 4 * 30000 * 4; // Rp 960.000/bln (2 kelas) atau Rp 480.000/bln (1 kelas)
    const biaya9Total = biaya9SeninTka + biaya9SelJum;
    const biaya9Lama = 5 * 2 * 30000 * 4; // 5 mapel reguler SMP (termasuk IPS) x 2 kelas x 30rb = Rp 1.200.000/bln
    const selisihTka9 = biaya9Total - biaya9Lama; // +Rp 160.000/bln

    // Kelas 7 Pecah (7A & 7B, SMP Reguler Rp 30.000 / 90 mnt): sesiKelas7PerMinggu x 2 kelas x 30rb x 4 minggu
    const biaya7Pecah = sesiKelas7PerMinggu * 2 * 30000 * 4;
    const biaya7Gabung = sesiKelas7PerMinggu * 1 * 30000 * 4;

    // TSP Musim Ujian: tspSesiPerMinggu x Rp 20.000 x 4 minggu
    const biayaTspBulanan = tspSesiPerMinggu * 20000 * 4;

    const faktorDes = persenLanjutDesember / 100;
    const omzet9Des = Math.round(omzet9Normal * faktorDes);
    const omzet7Des = Math.round(omzet7Normal * faktorDes);
    const totalOmzetGabungan = omzet9Des + omzet7Des;
    const totalBiayaTentorGabungan = biaya9Total + biaya7Pecah + biayaTspBulanan;
    const profitGabungan = totalOmzetGabungan - totalBiayaTentorGabungan;
    const rasioHonor = totalOmzetGabungan > 0 ? Math.round((totalBiayaTentorGabungan / totalOmzetGabungan) * 100) : 0;

    return {
      totalSiswaAktifSemua: siswaAktif.length,
      jml9: siswa9.length,
      jml7: siswa7.length,
      omzet9Normal,
      omzet7Normal,
      omzet9Des,
      omzet7Des,
      biaya9SeninTka,
      biaya9SelJum,
      biaya9Total,
      biaya9Lama,
      selisihTka9,
      biaya7Pecah,
      biaya7Gabung,
      biayaTspBulanan,
      totalOmzetGabungan,
      totalBiayaTentorGabungan,
      profitGabungan,
      rasioHonor,
    };
  }, [students, sesiKelas7PerMinggu, tspSesiPerMinggu, persenLanjutDesember, kelas9RegulerPecah]);

  // Hitung Kapasitas Semua Tingkat Kelas (Standar Ideal: 11 Anak)
  const kapasitasKelasList = useMemo(() => {
    return hitungKapasitasSemuaKelas(students, 11);
  }, [students]);

  // Kelas Target
  const kelasTargetSimulasi = useMemo(() => {
    return (
      kapasitasKelasList.find((k) => k.namaKelas === kelasTerpilihKey) ||
      kapasitasKelasList.find((k) => k.namaKelas.includes('7')) ||
      kapasitasKelasList[0] ||
      null
    );
  }, [kapasitasKelasList, kelasTerpilihKey]);

  // Update SPP default saat kelas berganti
  useEffect(() => {
    if (kelasTargetSimulasi?.rataSpp) {
      setSimulasiConfig((prev) => ({
        ...prev,
        sppPerBulan: kelasTargetSimulasi.rataSpp || 350000,
      }));
    }
  }, [kelasTargetSimulasi]);

  // Hasil Simulasi
  const hasilSimulasi = useMemo(() => {
    if (!kelasTargetSimulasi) return null;
    return simulasiPecahKelas(kelasTargetSimulasi, simulasiConfig);
  }, [kelasTargetSimulasi, simulasiConfig]);

  // Salin Prompt Diskusi AI
  const handleSalinPromptAi = () => {
    const fin = hitungFinansialRiil(logs, teacherLogs);
    const teks = buatPromptKonsultasiAi({
      finansialRiil: fin,
      kapasitasKelas: kapasitasKelasList,
      kelasTargetCrowded: kelasTerpilihKey,
    });
    navigator.clipboard.writeText(teks);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 3000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* SIMULASI KHUSUS LIVE: KELAS 9 TKA SWITCH + KELAS 7 PECAH + TSP UJIAN + STRESS-TEST DESEMBER */}
      <div style={{ background: '#ffffff', borderRadius: 16, padding: '22px 24px', border: '2px solid #bfdbfe' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#dbeafe', color: '#1e40af', padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 800, marginBottom: 6 }}>
              🎯 SIMULASI LIVE DATA SISWA AKTIF ({simulasiTkaDanPecah.totalSiswaAktifSemua} Siswa Aktif di Sistem)
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 900, color: '#0f172a', margin: 0 }}>
              Simulasi Kelas 9 (TKA Switch Senin) + Kelas 7 Pecah + TSP Musim Ujian
            </h3>
            <p style={{ color: '#64748b', fontSize: 12.5, margin: '4px 0 0' }}>
              Menghitung otomatis dari jumlah siswa aktif <b>Kelas 9 ({simulasiTkaDanPecah.jml9} anak)</b> &amp; <b>Kelas 7 ({simulasiTkaDanPecah.jml7} anak)</b> di database Anda saat ini.
            </p>
          </div>
          <div style={{
            padding: '10px 16px', borderRadius: 12, textAlign: 'right',
            background: simulasiTkaDanPecah.rasioHonor <= 45 ? '#f0fdf4' : simulasiTkaDanPecah.rasioHonor <= 60 ? '#fffbeb' : '#fef2f2',
            border: simulasiTkaDanPecah.rasioHonor <= 45 ? '1.5px solid #86efac' : simulasiTkaDanPecah.rasioHonor <= 60 ? '1.5px solid #fcd34d' : '1.5px solid #fca5a5',
          }}>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: '#475569' }}>RASIO HONOR TENTOR / OMZET (KLS 7+9)</div>
            <div style={{
              fontSize: 22, fontWeight: 900,
              color: simulasiTkaDanPecah.rasioHonor <= 45 ? '#16a34a' : simulasiTkaDanPecah.rasioHonor <= 60 ? '#d97706' : '#dc2626',
            }}>
              {simulasiTkaDanPecah.rasioHonor}% {simulasiTkaDanPecah.rasioHonor <= 45 ? '✅ AMAN' : simulasiTkaDanPecah.rasioHonor <= 60 ? '⚠️ WASPADA' : '🚨 BAHAYA'}
            </div>
            <div style={{ fontSize: 10.5, color: '#64748b' }}>Batas sehat bimbel: ≤ 45–50%</div>
          </div>
        </div>

        {/* KONTROL SLIDER INTERAKTIF */}
        <div style={{
          display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', gap: 12,
          padding: '14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0', marginBottom: 16,
        }}>
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
              Kelas 9 Sel–Jum (Reguler):
            </label>
            <select
              value={kelas9RegulerPecah ? '2' : '1'}
              onChange={(e) => setKelas9RegulerPecah(e.target.value === '2')}
              style={{ width: '100%', padding: '7px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, fontWeight: 700 }}
            >
              <option value="2">Dipecah 9A &amp; 9B (Rp 960rb/bln)</option>
              <option value="1">Gabung 1 Kelas (Rp 480rb/bln)</option>
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
              Sesi Kelas 7 / Minggu (7A &amp; 7B): <b>{sesiKelas7PerMinggu}×</b>
            </label>
            <input type="range" min={2} max={5} value={sesiKelas7PerMinggu} onChange={(e) => setSesiKelas7PerMinggu(Number(e.target.value))} style={{ width: '100%' }} />
            <div style={{ fontSize: 10.5, color: '#64748b' }}>Biaya 2 kelas: {formatRp(simulasiTkaDanPecah.biaya7Pecah)}/bln</div>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
              Sesi TSP / Minggu (Rp 20rb): <b>{tspSesiPerMinggu}×</b>
            </label>
            <input type="range" min={0} max={20} value={tspSesiPerMinggu} onChange={(e) => setTspSesiPerMinggu(Number(e.target.value))} style={{ width: '100%' }} />
            <div style={{ fontSize: 10.5, color: '#64748b' }}>Biaya TSP: {formatRp(simulasiTkaDanPecah.biayaTspBulanan)}/bln</div>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
              Siswa Lanjut di Desember: <b>{persenLanjutDesember}%</b>
            </label>
            <input type="range" min={50} max={100} step={5} value={persenLanjutDesember} onChange={(e) => setPersenLanjutDesember(Number(e.target.value))} style={{ width: '100%' }} />
            <div style={{ fontSize: 10.5, color: '#64748b' }}>Stress-test kalau {100 - persenLanjutDesember}% cuti Des</div>
          </div>
        </div>

        {/* 3 KARTU HASIL SIMULASI */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 14 }}>
          {/* KARTU KELAS 9 */}
          <div style={{ border: '1px solid #cbd5e1', borderRadius: 12, padding: '14px 16px', background: '#ffffff' }}>
            <div style={{ fontSize: 13, fontWeight: 900, color: '#1e3a8a', marginBottom: 8 }}>
              🎓 Kelas 9 ({simulasiTkaDanPecah.jml9} Siswa Aktif)
            </div>
            <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Est. Omzet ({persenLanjutDesember}%):</span>
                <b>{formatRp(simulasiTkaDanPecah.omzet9Des)}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Senin TKA Switch (A+B):</span>
                <span style={{ color: '#dc2626', fontWeight: 700 }}>{formatRp(simulasiTkaDanPecah.biaya9SeninTka)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Sel–Jum Reguler:</span>
                <span style={{ color: '#dc2626', fontWeight: 700 }}>{formatRp(simulasiTkaDanPecah.biaya9SelJum)}</span>
              </div>
              <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 800 }}>Sisa Margin Kls 9:</span>
                <b style={{ color: simulasiTkaDanPecah.omzet9Des - simulasiTkaDanPecah.biaya9Total >= 0 ? '#16a34a' : '#dc2626' }}>
                  {formatRp(simulasiTkaDanPecah.omzet9Des - simulasiTkaDanPecah.biaya9Total)}
                </b>
              </div>
              <div style={{ fontSize: 10.5, color: '#0369a1', background: '#f0f9ff', padding: '5px 8px', borderRadius: 6, marginTop: 4 }}>
                💡 Karena IPS diganti TKA, kenaikan biaya riilnya cuma <b>+{formatRp(simulasiTkaDanPecah.selisihTka9)}/bln</b> dibanding jadwal lama ({formatRp(simulasiTkaDanPecah.biaya9Lama)}/bln).
              </div>
            </div>
          </div>

          {/* KARTU KELAS 7 */}
          <div style={{ border: '1px solid #cbd5e1', borderRadius: 12, padding: '14px 16px', background: '#ffffff' }}>
            <div style={{ fontSize: 13, fontWeight: 900, color: '#065f46', marginBottom: 8 }}>
              📘 Kelas 7 Pecah ({simulasiTkaDanPecah.jml7} Siswa Aktif)
            </div>
            <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Est. Omzet ({persenLanjutDesember}%):</span>
                <b>{formatRp(simulasiTkaDanPecah.omzet7Des)}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Honor 7A &amp; 7B ({sesiKelas7PerMinggu}×/mg):</span>
                <span style={{ color: '#dc2626', fontWeight: 700 }}>{formatRp(simulasiTkaDanPecah.biaya7Pecah)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748b' }}>Tambahan krn pecah:</span>
                <span style={{ color: '#d97706', fontWeight: 700 }}>+{formatRp(simulasiTkaDanPecah.biaya7Pecah - simulasiTkaDanPecah.biaya7Gabung)}</span>
              </div>
              <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 800 }}>Sisa Margin Kls 7:</span>
                <b style={{ color: simulasiTkaDanPecah.omzet7Des - simulasiTkaDanPecah.biaya7Pecah >= 0 ? '#16a34a' : '#dc2626' }}>
                  {formatRp(simulasiTkaDanPecah.omzet7Des - simulasiTkaDanPecah.biaya7Pecah)}
                </b>
              </div>
              <div style={{ fontSize: 10.5, color: '#166534', background: '#f0fdf4', padding: '5px 8px', borderRadius: 6, marginTop: 4 }}>
                💡 Saat liburan Desember sepi (&lt;7 anak hadir), gabung sementara 7A+7B langsung hemat <b>{formatRp(simulasiTkaDanPecah.biaya7Gabung)}/bln</b>.
              </div>
            </div>
          </div>

          {/* KARTU TOTAL GABUNGAN + TSP */}
          <div style={{ border: '2px solid #0f172a', borderRadius: 12, padding: '14px 16px', background: '#0f172a', color: '#ffffff' }}>
            <div style={{ fontSize: 13, fontWeight: 900, color: '#fbbf24', marginBottom: 8 }}>
              📊 Total Gabungan (Kls 9 + Kls 7 + TSP)
            </div>
            <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#cbd5e1' }}>Total Omzet Kls 7+9:</span>
                <b style={{ color: '#60a5fa' }}>{formatRp(simulasiTkaDanPecah.totalOmzetGabungan)}</b>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#cbd5e1' }}>Honor Kls 9 + Kls 7:</span>
                <span style={{ color: '#fca5a5' }}>{formatRp(simulasiTkaDanPecah.biaya9Total + simulasiTkaDanPecah.biaya7Pecah)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#cbd5e1' }}>Beban TSP ({tspSesiPerMinggu}×/mg):</span>
                <span style={{ color: '#fca5a5' }}>{formatRp(simulasiTkaDanPecah.biayaTspBulanan)}</span>
              </div>
              <div style={{ borderTop: '1px dashed rgba(255,255,255,0.2)', paddingTop: 6, display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 800 }}>Sisa Kontribusi Laba:</span>
                <b style={{ fontSize: 14.5, color: simulasiTkaDanPecah.profitGabungan >= 0 ? '#34d399' : '#f87171' }}>
                  {formatRp(simulasiTkaDanPecah.profitGabungan)}
                </b>
              </div>
              <div style={{ fontSize: 10.5, color: '#fde68a', marginTop: 4 }}>
                🛡️ Kunci TSP gratis wajib berkelompok (min. 3–4 anak) agar beban TSP tidak pernah meledak saat musim ujian.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* HEADER & FILTER KELAS */}
      <div style={{ background: '#ffffff', borderRadius: 16, padding: '24px', border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#eff6ff', color: '#1d4ed8', padding: '3px 10px', borderRadius: 20, fontSize: 11.5, fontWeight: 700, marginBottom: 6 }}>
              <Scale size={13} /> DECISION ENGINE PEMILIK
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>
              Simulasi Pemecahan Kelas Crowded (Standar Ideal: 11 Anak)
            </h3>
            <p style={{ color: '#64748b', fontSize: 13, margin: 0, maxWidth: 780 }}>
              Membantu Owner mengevaluasi secara kuantitatif: apakah kelas yang padat (seperti Kelas 7) harus segera dipecah menjadi 7A & 7B sekarang atau ditahan hingga terkumpul minimal murid impas (BEP), agar margin laba tidak anjlok.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSalinPromptAi}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              background: copySuccess ? '#16a34a' : '#4f46e5', color: '#ffffff',
              border: 'none', padding: '10px 16px', borderRadius: 10,
              fontSize: 12.5, fontWeight: 700, cursor: 'pointer', transition: '0.2s',
            }}
          >
            {copySuccess ? <CheckCircle2 size={16} /> : <Sparkles size={16} />}
            {copySuccess ? 'Draf AI Tersalin!' : 'Salin Bahan Diskusi AI'}
          </button>
        </div>

        {/* DAFTAR PILIHAN KELAS & STATUS KAPASITAS */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(auto-fill, minmax(170px, 1fr))',
          gap: 12,
        }}>
          {kapasitasKelasList.map((k) => {
            const isSelected = k.namaKelas === (kelasTargetSimulasi?.namaKelas || kelasTerpilihKey);
            const badgeBg = k.isCrowded ? '#fee2e2' : k.isMendekati ? '#fef3c7' : '#ecfdf5';
            const badgeColor = k.isCrowded ? '#dc2626' : k.isMendekati ? '#d97706' : '#059669';
            const badgeText = k.isCrowded ? 'CROWDED' : k.isMendekati ? 'Mendekati' : 'Optimal';

            return (
              <div
                key={k.namaKelas}
                onClick={() => setKelasTerpilihKey(k.namaKelas)}
                style={{
                  padding: '14px', borderRadius: 12, cursor: 'pointer',
                  border: isSelected ? '2px solid #2563eb' : '1px solid #e2e8f0',
                  background: isSelected ? '#eff6ff' : '#ffffff',
                  boxShadow: isSelected ? '0 4px 10px rgba(37,99,235,0.1)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 6, background: badgeBg, color: badgeColor }}>
                    {badgeText}
                  </span>
                  <span style={{ fontSize: 11, color: '#64748b' }}>
                    {k.totalSiswa}/11 anak
                  </span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                  {k.namaKelas}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* HASIL SIMULASI KOMPARASI HEAD-TO-HEAD */}
      {hasilSimulasi && (
        <div style={{ background: '#ffffff', borderRadius: 16, padding: '24px', border: '1px solid #e2e8f0' }}>
          {/* KOTAK KEPUTUSAN & REKOMENDASI STRATEGIS */}
          <div style={{
            background: hasilSimulasi.statusKeputusan === 'prioritas_urgent' ? '#fef2f2' :
                        hasilSimulasi.statusKeputusan === 'tahan' ? '#fffbeb' : '#f0fdf4',
            border: hasilSimulasi.statusKeputusan === 'prioritas_urgent' ? '1px solid #f87171' :
                    hasilSimulasi.statusKeputusan === 'tahan' ? '1px solid #fcd34d' : '1px solid #86efac',
            borderRadius: 14, padding: '16px 20px', marginBottom: 24,
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <div style={{
                width: 32, height: 32, borderRadius: 8,
                background: hasilSimulasi.statusKeputusan === 'prioritas_urgent' ? '#dc2626' :
                            hasilSimulasi.statusKeputusan === 'tahan' ? '#d97706' : '#16a34a',
                color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <Scale size={18} />
              </div>
              <div>
                <h4 style={{
                  margin: '0 0 4px', fontSize: 14.5, fontWeight: 800,
                  color: hasilSimulasi.statusKeputusan === 'prioritas_urgent' ? '#991b1b' :
                         hasilSimulasi.statusKeputusan === 'tahan' ? '#92400e' : '#166534',
                }}>
                  KESIMPULAN & REKOMENDASI MANAJEMEN: {hasilSimulasi.namaKelas}
                </h4>
                <p style={{
                  margin: 0, fontSize: 13, lineHeight: 1.6,
                  color: hasilSimulasi.statusKeputusan === 'prioritas_urgent' ? '#7f1d1d' :
                         hasilSimulasi.statusKeputusan === 'tahan' ? '#78350f' : '#14532d',
                }}>
                  {hasilSimulasi.rekomendasi}
                </p>
              </div>
            </div>
          </div>

          {/* PARAMETER SIMULASI */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
            gap: 16, marginBottom: 24, padding: '16px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0',
          }}>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                Estimasi SPP Siswa / Bulan:
              </label>
              <InputRupiah
                value={simulasiConfig.sppPerBulan}
                onChange={(e) => setSimulasiConfig({ ...simulasiConfig, sppPerBulan: Number(e.target.value) })}
                style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 700 }}
                placeholder="Contoh: 300.000"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                Honor Guru per Sesi:
              </label>
              <InputRupiah
                value={simulasiConfig.honorPerSesi}
                onChange={(e) => setSimulasiConfig({ ...simulasiConfig, honorPerSesi: Number(e.target.value) })}
                style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 700 }}
                placeholder="Contoh: 25.000"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                Sesi Mengajar / Minggu:
              </label>
              <input
                type="number"
                value={simulasiConfig.sesiPerMinggu}
                onChange={(e) => setSimulasiConfig({ ...simulasiConfig, sesiPerMinggu: Number(e.target.value) })}
                style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 700 }}
              />
            </div>
          </div>

          {/* HEAD TO HEAD 1 KELAS VS 2 KELAS */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
            gap: 20,
          }}>
            {/* OPSI 1: TETAP 1 KELAS */}
            <div style={{ border: '1px solid #e2e8f0', borderRadius: 14, padding: '20px', background: '#ffffff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                  SKENARIO 1: Tetap 1 Kelas (Saat Ini)
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#f1f5f9', color: '#334155' }}>
                  {hasilSimulasi.totalSiswa} Siswa
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Pendapatan SPP:</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{formatRp(hasilSimulasi.pendapatanBulanan)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Biaya Honor Guru ({hasilSimulasi.sesiPerBulan} sesi):</span>
                  <span style={{ fontWeight: 700, color: '#dc2626' }}>{formatRp(hasilSimulasi.biayaGuru1Kelas)}</span>
                </div>
                <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>Profit Bersih Kelas:</span>
                  <span style={{ fontWeight: 800, color: '#16a34a', fontSize: 15 }}>{formatRp(hasilSimulasi.profit1Kelas)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Margin Keuntungan:</span>
                  <span style={{ fontWeight: 700, color: '#16a34a' }}>{hasilSimulasi.margin1Kelas}%</span>
                </div>
              </div>
            </div>

            {/* OPSI 2: DIPECAH MENJADI 2 KELAS (A & B) */}
            <div style={{ border: '2px solid #3b82f6', borderRadius: 14, padding: '20px', background: '#f8fafc' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 14, fontWeight: 800, color: '#1d4ed8' }}>
                  SKENARIO 2: Dipecah Jadi 2 Kelas (A & B)
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#dbeafe', color: '#1e40af' }}>
                  {hasilSimulasi.siswaKelasA} & {hasilSimulasi.siswaKelasB} Siswa
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Pendapatan SPP (Sama):</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{formatRp(hasilSimulasi.pendapatanBulanan)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Biaya Honor Guru (2x Lipat):</span>
                  <span style={{ fontWeight: 700, color: '#dc2626' }}>
                    {formatRp(hasilSimulasi.biayaGuru2Kelas)} (+{formatRp(hasilSimulasi.tambahanBiayaGuru)})
                  </span>
                </div>
                <div style={{ borderTop: '1px dashed #cbd5e1', paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>Profit Bersih Kelas:</span>
                  <span style={{ fontWeight: 800, color: hasilSimulasi.profit2Kelas > 0 ? '#1d4ed8' : '#dc2626', fontSize: 15 }}>
                    {formatRp(hasilSimulasi.profit2Kelas)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Margin Keuntungan:</span>
                  <span style={{ fontWeight: 700, color: '#1d4ed8' }}>
                    {hasilSimulasi.margin2Kelas}% (Turun {hasilSimulasi.margin1Kelas - hasilSimulasi.margin2Kelas}%)
                  </span>
                </div>
              </div>

              <div style={{ marginTop: 14, padding: '10px 14px', borderRadius: 8, background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 12 }}>
                <span style={{ fontWeight: 700, color: '#1e40af' }}>🎯 Target Titik Impas (BEP): </span>
                <span style={{ color: '#1e3a8a' }}>
                  Wajib menambah <b>{hasilSimulasi.bepSiswaBaru} siswa baru</b> lagi (total minimal <b>{hasilSimulasi.targetTotalSiswaAman} siswa</b>) agar profit bimbel tidak mengalami penurunan setelah kelas dipecah.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
