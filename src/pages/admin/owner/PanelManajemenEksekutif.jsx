// src/pages/admin/owner/PanelManajemenEksekutif.jsx
// ============================================================
// RINGKASAN EKSEKUTIF OWNER (100% SINKRON DENGAN BUKU BESAR & LAPORAN RESMI)
// - Menghapus total tombol berbahaya "1-Klik Bukukan Honor 30jt" yg rawan
//   membukukan dobel sesi-sesi lama Jan–Okt 2026 yg dulu sudah dibayar manual.
// - Seluruh angka Omzet, Beban, Laba Bersih, Saldo Bank, & Utang Honor Aktif
//   (sejak Nov 2026) diambil dari satu sumber kebenaran: `bangunLaporan`.
// ============================================================

import React, { useState, useMemo } from 'react';
import {
  Download, Copy, CheckCircle2, AlertTriangle, Sparkles, ArrowRight,
  ShieldCheck, Wallet, DollarSign, Scale, Users, Landmark,
} from 'lucide-react';
import {
  rp as defaultRp,
  hitungKapasitasSemuaKelas,
  unduhLaporanBesarExcel,
  buatPromptKonsultasiAi,
} from '../manajemen/manajemenUtils';
import {
  tanggalLokalHariIni, keyBulanIni, daftarBulanTahun, namaBulanDariKey,
  bangunLaporan, STATUS_SESI_VALID,
} from './keuanganOwnerUtils';

// Fitur tombol pelunasan otomatis di teacher_logs mulai aktif per 1 Nov 2026.
// Sesi sebelum tanggal ini sudah dibayarkan secara manual & tercatat di finance_logs.
const MULAI_PELACAKAN_LUNAS = '2026-11-01';

export default function PanelManajemenEksekutif({
  logs = [],
  teacherLogs = [],
  students = [],
  tagihanList = [],
  settings = {},
  rp: rpProp,
  isMobile = false,
  onBukaTabSimulasi,
  onPindahTab,
}) {
  const formatRp = rpProp || defaultRp;
  const [copySuccess, setCopySuccess] = useState(false);

  const tahunIni = new Date().getFullYear();
  const hariIni = tanggalLokalHariIni();

  const laporan = useMemo(() => {
    const bulanKeys = daftarBulanTahun(String(tahunIni), keyBulanIni());
    return bangunLaporan({
      logs, students, teacherLogs, settings, tagihanList,
      tanggalAcuan: hariIni,
      periodeLabel: `Tahun ${tahunIni} (s.d. ${namaBulanDariKey(keyBulanIni())})`,
      bulanKeys,
    });
  }, [logs, students, teacherLogs, settings, tagihanList, tahunIni, hariIni]);

  // Honor tentor belum dibayar yang VALID & AKTIF sejak Nov 2026 (bukan 1.156 sesi lama Jan–Okt yg sudah dibayar manual!)
  const honorAktifBelumDibayar = useMemo(() => {
    const perGuru = new Map();
    let totalNominal = 0;
    let totalSesi = 0;
    for (const t of teacherLogs) {
      if (t.statusDibayar === 'Lunas') continue;
      if (t.status !== STATUS_SESI_VALID) continue;
      if (!t.tanggal || t.tanggal < MULAI_PELACAKAN_LUNAS) continue;
      const nom = Number(t.nominal) || 0;
      totalNominal += nom;
      totalSesi += 1;
      const nama = t.namaGuru || 'Tentor';
      const prev = perGuru.get(nama) || { namaGuru: nama, totalNominal: 0, totalSesi: 0 };
      prev.totalNominal += nom;
      prev.totalSesi += 1;
      perGuru.set(nama, prev);
    }
    return {
      totalNominal,
      totalSesi,
      daftarPerGuru: [...perGuru.values()].sort((a, b) => b.totalNominal - a.totalNominal),
    };
  }, [teacherLogs]);

  const kapasitasKelasList = useMemo(() => hitungKapasitasSemuaKelas(students, 11), [students]);

  const lr = laporan.psak.labaRugi;
  const nr = laporan.psak.neraca;
  const pm = laporan.psak.perubahanModal;
  const bsiTersedia = nr.asetLancar.bankBSI - 50000;

  // Ringkasan bersih untuk ekspor Excel & Prompt AI (selaras 100% dengan Laporan Resmi!)
  const ringkasanEkspor = useMemo(() => ({
    kasMasuk: lr.totalPendapatanUsaha + lr.totalPendapatanLain,
    kasKeluarTerbuku: lr.totalHpp + lr.totalBebanOperasional,
    honorBelumDibukukan: honorAktifBelumDibayar.totalNominal,
    sesiHonorBelumDibukukan: honorAktifBelumDibayar.totalSesi,
    pengeluaranRiilKomprehensif: lr.totalHpp + lr.totalBebanOperasional + honorAktifBelumDibayar.totalNominal,
    netProfitRiil: lr.labaBersih - honorAktifBelumDibayar.totalNominal,
    netProfitMargin: lr.marginBersihPersen,
    auditHonor: {
      adaKebocoranPengeluaran: honorAktifBelumDibayar.totalNominal > 0,
      totalHutangHonor: honorAktifBelumDibayar.totalNominal,
      totalSesiBelumDibayar: honorAktifBelumDibayar.totalSesi,
      daftarPerGuru: honorAktifBelumDibayar.daftarPerGuru,
      daftarBelumDibayar: [],
    },
  }), [lr, honorAktifBelumDibayar]);

  const handleUnduhExcel = () => {
    unduhLaporanBesarExcel({
      finansialRiil: ringkasanEkspor,
      kapasitasKelas: kapasitasKelasList,
      guruList: [],
      teacherLogs,
      students,
    });
  };

  const handleSalinPromptAi = () => {
    const teks = buatPromptKonsultasiAi({
      finansialRiil: ringkasanEkspor,
      kapasitasKelas: kapasitasKelasList,
      kelasTargetCrowded: 'Kelas 7 SMP',
    });
    navigator.clipboard.writeText(teks);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 3000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* ACTION BAR: DOWNLOAD EXCEL & PROMPT AI */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        background: '#ffffff', padding: '16px 20px', borderRadius: 16,
        border: '1px solid #e2e8f0', flexWrap: 'wrap', gap: 12,
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
              🏛️ Ringkasan Eksekutif — {laporan.info.periodeLabel}
            </span>
            <span style={{ fontSize: 11, background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 20, fontWeight: 800 }}>
              Tersinkron Laporan Resmi
            </span>
          </div>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
            Posisi per {hariIni}. Ekspor rekap menyeluruh atau salin ringkasan untuk diskusi strategis.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleUnduhExcel}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              background: '#059669', color: '#ffffff', border: 'none',
              padding: '9px 15px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            <Download size={15} /> Unduh Rekap Eksekutif (.xlsx)
          </button>

          <button
            type="button"
            onClick={handleSalinPromptAi}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              background: copySuccess ? '#16a34a' : '#4f46e5', color: '#ffffff', border: 'none',
              padding: '9px 15px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            {copySuccess ? <CheckCircle2 size={15} /> : <Sparkles size={15} />}
            {copySuccess ? 'Tersalin ke Clipboard!' : 'Salin Ringkasan Diskusi'}
          </button>
        </div>
      </div>

      {/* STATUS HONOR TENTOR AKTIF (MULAI NOV 2026 — TANPA TOMBOL BUKUKAN MASSAL BERBAHAYA!) */}
      {honorAktifBelumDibayar.totalNominal > 0 ? (
        <div style={{
          background: '#fffbeb', border: '1.5px solid #f59e0b', borderRadius: 16, padding: '16px 20px',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14,
        }}>
          <div style={{ display: 'flex', gap: 12, flex: 1, minWidth: 240 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 10, background: '#d97706',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', flexShrink: 0,
            }}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <h4 style={{ margin: '0 0 3px', fontSize: 14.5, fontWeight: 800, color: '#92400e' }}>
                Ada {honorAktifBelumDibayar.totalSesi} Sesi Mengajar Belum Bertanda Lunas ({formatRp(honorAktifBelumDibayar.totalNominal)})
              </h4>
              <p style={{ margin: '0 0 8px', fontSize: 12, color: '#78350f', lineHeight: 1.5 }}>
                Tercatat sejak periode pelacakan otomatis (Nov–Des {tahunIni}). Pembayaran dan penandaan lunas dilakukan melalui satu pintu resmi di tab <b>Honor Tentor</b> agar tidak terjadi pencatatan ganda.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {honorAktifBelumDibayar.daftarPerGuru.map((g) => (
                  <span key={g.namaGuru} style={{
                    background: '#ffffff', border: '1px solid #fcd34d', color: '#92400e',
                    padding: '2px 9px', borderRadius: 8, fontSize: 11, fontWeight: 700,
                  }}>
                    {g.namaGuru}: {formatRp(g.totalNominal)} ({g.totalSesi} sesi)
                  </span>
                ))}
              </div>
            </div>
          </div>
          {typeof onPindahTab === 'function' && (
            <button
              type="button"
              onClick={() => onPindahTab('honor')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 16px',
                borderRadius: 10, border: 'none', background: '#d97706', color: '#ffffff',
                fontSize: 12.5, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap',
              }}
            >
              <Users size={15} /> Cek di Honor Tentor →
            </button>
          )}
        </div>
      ) : (
        <div style={{
          background: '#f0fdf4', border: '1.5px solid #86efac', borderRadius: 14, padding: '14px 18px',
          display: 'flex', alignItems: 'center', gap: 10, color: '#166534', fontSize: 12.5, fontWeight: 700,
        }}>
          <CheckCircle2 size={18} color="#16a34a" />
          Seluruh sesi mengajar tentor periode aktif sudah bertanda LUNAS 100%.
        </div>
      )}

      {/* 4 KARTU METRIK UTAMA (SINKRON 100% DENGAN LAPORAN RESMI) */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', gap: 14 }}>
        <div style={{ background: '#ffffff', borderRadius: 16, padding: '18px 20px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Pendapatan Usaha ({tahunIni})</span>
            <DollarSign size={16} color="#16a34a" />
          </div>
          <div style={{ fontSize: 21, fontWeight: 900, color: '#0f172a' }}>{formatRp(lr.totalPendapatanUsaha)}</div>
          <div style={{ fontSize: 11, color: '#16a34a', fontWeight: 600, marginTop: 4 }}>Murni SPP, pendaftaran, &amp; modul</div>
        </div>

        <div style={{ background: '#ffffff', borderRadius: 16, padding: '18px 20px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Total Beban Usaha ({tahunIni})</span>
            <Wallet size={16} color="#dc2626" />
          </div>
          <div style={{ fontSize: 21, fontWeight: 900, color: '#dc2626' }}>{formatRp(lr.totalHpp + lr.totalBebanOperasional)}</div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>Honor tentor {formatRp(lr.totalHpp)} + ops {formatRp(lr.totalBebanOperasional)}</div>
        </div>

        <div style={{ background: '#f0fdf4', borderRadius: 16, padding: '18px 20px', border: '2px solid #22c55e' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#166534', textTransform: 'uppercase' }}>Laba Bersih ({tahunIni})</span>
            <ShieldCheck size={16} color="#16a34a" />
          </div>
          <div style={{ fontSize: 21, fontWeight: 900, color: lr.labaBersih >= 0 ? '#15803d' : '#dc2626' }}>{formatRp(lr.labaBersih)}</div>
          <div style={{ fontSize: 11, color: '#166534', fontWeight: 700, marginTop: 4 }}>Margin Bersih: {lr.marginBersihPersen}% · Prive: {formatRp(pm.privePemilik)}</div>
        </div>

        <div style={{ background: '#eff6ff', borderRadius: 16, padding: '18px 20px', border: '2px solid #3b82f6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#1e40af', textTransform: 'uppercase' }}>Saldo Cair Bank BSI</span>
            <Landmark size={16} color="#2563eb" />
          </div>
          <div style={{ fontSize: 21, fontWeight: 900, color: '#1d4ed8' }}>{formatRp(bsiTersedia)}</div>
          <div style={{ fontSize: 11, color: '#1e40af', marginTop: 4 }}>+ tertahan Rp 50.000 · BCA {formatRp(nr.asetLancar.bankBCA)}</div>
        </div>
      </div>

      {/* PINTASAN SIMULASI KELAS & LAPORAN LENGKAP */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14 }}>
        {typeof onPindahTab === 'function' && (
          <div
            onClick={() => onPindahTab('neraca')}
            style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
              background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 16, padding: '16px 20px', cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#0f172a', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Landmark size={18} />
              </div>
              <div>
                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#0f172a' }}>Buka Laporan Keuangan Lengkap</h4>
                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#64748b' }}>Laba Rugi, Neraca, Arus Kas, Perubahan Modal &amp; PDF resmi.</p>
              </div>
            </div>
            <ArrowRight size={16} color="#0f172a" />
          </div>
        )}

        {onBukaTabSimulasi && (
          <div
            onClick={onBukaTabSimulasi}
            style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
              background: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
              border: '1px solid #93c5fd', borderRadius: 16, padding: '16px 20px', cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: '#2563eb', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Scale size={18} />
              </div>
              <div>
                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#1e3a8a' }}>Simulasi Pecah Kelas &amp; BEP</h4>
                <p style={{ margin: '2px 0 0', fontSize: 11.5, color: '#1d4ed8' }}>Hitung dampak penambahan jam tentor terhadap profit bimbel.</p>
              </div>
            </div>
            <ArrowRight size={16} color="#1d4ed8" />
          </div>
        )}
      </div>
    </div>
  );
}
