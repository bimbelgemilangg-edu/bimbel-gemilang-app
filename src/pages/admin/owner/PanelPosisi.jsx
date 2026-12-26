// src/pages/admin/owner/PanelPosisi.jsx
// ============================================================
// DASHBOARD KEUANGAN OWNER — Gaya Modern & Jernih ala My Wallet
//   1. 4 Kartu KPI Utama: Total Saldo Bank (BSI + BCA), Pemasukan,
//      Pengeluaran, & Surplus/Profit Bersih (bisa ganti Bulan Ini / Tahunan).
//   2. 3 Grafik Visual Rapi: Pemasukan vs Pengeluaran (Line), Arus Kas
//      Bulanan (Bar), & Proporsi Pengeluaran (Donut) — bersih dari lonjakan
//      palsu penyesuaian opname saldo.
//   3. 2 Panel Bawah: Transaksi Terbaru (LIVE) + Kesehatan Kas & Kewajiban
//      (Dana Keramat, Piutang Siswa, Status Verifikasi m-Banking).
// ============================================================

import React, { useMemo, useState } from 'react';
import { db } from '../../../firebase';
import { doc, writeBatch } from 'firebase/firestore';
import {
  Wallet, TrendingUp, TrendingDown, PiggyBank, ShieldCheck,
  AlertCircle, ArrowUpRight, ArrowDownRight, ArrowLeftRight,
  ChevronRight, CheckCircle2, Clock, Sparkles, Scale,
} from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie,
} from 'recharts';
import {
  hitungSaldo, analisisSiswa, analisisTagihan, labaRugiAkrual,
  keyBulanIni, namaBulanDariKey, urutTanggalTerbaru, formatWaktu,
  tanggalLokalHariIni, alarmDanaKeramat, daftarBulanTahun, NAMA_BULAN_PENDEK, rpFmt,
} from './keuanganOwnerUtils';
import { rekeningBankDariLog } from '../../../utils/kanalUang';
import { isPenyesuaianSaldo, isTerverifikasiOwner } from '../../../utils/keuanganAudit';

const WARNA_DONUT = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899'];

function formatRingkas(v) {
  const n = Math.abs(Number(v) || 0);
  const s = Number(v) < 0 ? '-' : '';
  if (n >= 1000000) return `${s}${(n / 1000000).toFixed(1).replace('.0', '')}jt`;
  if (n >= 1000) return `${s}${Math.round(n / 1000)}rb`;
  return `${s}${n}`;
}

const PanelPosisi = ({
  logs = [],
  students = [],
  tagihanList = [],
  teacherLogs = [],
  settings = {},
  financeSettings = {},
  rp,
  isMobile = false,
  privacyMode = false,
  terakhirUpdate = null,
  onPindahTab = () => {},
}) => {
  const tahunIni = new Date().getFullYear();
  const bulanIni = keyBulanIni();
  const [periodeMode, setPeriodeMode] = useState('bulan'); // 'bulan' | 'tahun'
  const [cleaningTagihan, setCleaningTagihan] = useState(false);

  const saldoTertahanBSI = Number(financeSettings?.saldoTertahanBSI ?? 50000);

  const data = useMemo(() => {
    const now = new Date();
    const saldo = hitungSaldo(logs);
    const siswaInfo = analisisSiswa(students, now);
    const tagihanInfo = analisisTagihan(tagihanList, tanggalLokalHariIni(), students);
    const bulanKeysTahun = daftarBulanTahun(tahunIni, bulanIni);
    const bulanKeysAktif = periodeMode === 'bulan' ? [bulanIni] : bulanKeysTahun;
    const setBulanAktif = new Set(bulanKeysAktif);

    const akrual = labaRugiAkrual({ students, teacherLogs, settings }, bulanKeysAktif);

    // Hitung pemasukan, pengeluaran, dan kategori OPERASIONAL (tanpa noise opname penyesuaian saldo)
    let masukOps = 0;
    let keluarOps = 0;
    let masukTunai = 0;
    let masukTransfer = 0;
    let kasTunaiBulanIniMasuk = 0;
    let kasTunaiBulanIniKeluar = 0;
    let setorKasBulanIni = 0;
    const perKategoriKeluar = {};

    const perBulanMap = new Map();
    bulanKeysTahun.forEach((k) => perBulanMap.set(k, { key: k, masuk: 0, keluar: 0, net: 0 }));

    let pendingVerifCount = 0;

    logs.forEach((l) => {
      const ym = String(l.date || '').slice(0, 7);
      const amt = Number(l.amount || 0);
      if (amt <= 0) return;

      // Hitung pending verifikasi transfer
      if (!isPenyesuaianSaldo(l) && ((l.type === 'Pemasukan' && l.methodAsli === 'Transfer') || l.type === 'Transfer')) {
        if (!isTerverifikasiOwner(l)) pendingVerifCount += 1;
      }

      // Hitung arus kasir tunai bulan berjalan
      if (ym === bulanIni) {
        if (l.type === 'Transfer') {
          if ((l.kanalDari || 'kasAdmin') === 'kasAdmin') setorKasBulanIni += amt;
        } else if (l.methodAsli === 'Tunai' && (l.kanal === 'kasAdmin' || !l.kanal)) {
          if (l.type === 'Pemasukan') kasTunaiBulanIniMasuk += amt;
          else kasTunaiBulanIniKeluar += amt;
        }
      }

      if (l.type === 'Transfer' || l.methodAsli === 'Cicilan' || isPenyesuaianSaldo(l)) return;

      if (perBulanMap.has(ym)) {
        const b = perBulanMap.get(ym);
        if (l.type === 'Pemasukan') b.masuk += amt;
        else b.keluar += amt;
        b.net = b.masuk - b.keluar;
      }

      if (setBulanAktif.has(ym)) {
        if (l.type === 'Pemasukan') {
          masukOps += amt;
          if (l.methodAsli === 'Tunai') masukTunai += amt;
          else if (l.methodAsli === 'Transfer') masukTransfer += amt;
        } else {
          keluarOps += amt;
          const kat = l.category || 'Lainnya';
          perKategoriKeluar[kat] = (perKategoriKeluar[kat] || 0) + amt;
        }
      }
    });

    const chartBulanan = bulanKeysTahun.map((k) => {
      const b = perBulanMap.get(k) || { masuk: 0, keluar: 0, net: 0 };
      const moIdx = parseInt(k.split('-')[1], 10) - 1;
      return {
        bulanKey: k,
        label: NAMA_BULAN_PENDEK[moIdx] || k,
        masuk: b.masuk,
        keluar: b.keluar,
        net: b.net,
      };
    });

    // Top 5 kategori pengeluaran + "Lainnya" untuk Donut chart
    const katArr = Object.entries(perKategoriKeluar)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    let donutData = katArr.slice(0, 5);
    if (katArr.length > 5) {
      const sisaLain = katArr.slice(5).reduce((s, x) => s + x.value, 0);
      donutData.push({ name: 'Lainnya', value: sisaLain });
    }
    const totalDonut = donutData.reduce((s, x) => s + x.value, 0);
    donutData = donutData.map((x, idx) => ({
      ...x,
      persen: totalDonut > 0 ? Math.round((x.value / totalDonut) * 100) : 0,
      warna: WARNA_DONUT[idx % WARNA_DONUT.length],
    }));

    // 8 transaksi terbaru (tanpa opname internal)
    const feed = [...logs]
      .filter((l) => !isPenyesuaianSaldo(l))
      .sort(urutTanggalTerbaru)
      .slice(0, 8);

    const kasTunaiBerjalan = kasTunaiBulanIniMasuk - kasTunaiBulanIniKeluar - setorKasBulanIni;

    return {
      saldo,
      siswaInfo,
      tagihanInfo,
      akrual,
      masukOps,
      keluarOps,
      surplusOps: masukOps - keluarOps,
      masukTunai,
      masukTransfer,
      kasTunaiBerjalan,
      chartBulanan,
      donutData,
      totalDonut,
      feed,
      pendingVerifCount,
    };
  }, [logs, students, tagihanList, teacherLogs, settings, periodeMode, bulanIni, tahunIni]);

  const {
    saldo, siswaInfo, tagihanInfo, akrual, masukOps, keluarOps, surplusOps,
    masukTunai, masukTransfer, kasTunaiBerjalan, chartBulanan, donutData,
    totalDonut, feed, pendingVerifCount,
  } = data;

  const danaKeramat = alarmDanaKeramat(saldo, siswaInfo);
  const bsiTersedia = Math.max(0, saldo.bankBSI - saldoTertahanBSI);
  const totalBankRiil = saldo.bankBSI + saldo.bankBCA;

  const jmlTagihanHantu = (tagihanInfo.tagihanYatimIds || []).length;
  const jmlTagihanTutup = (tagihanInfo.tagihanTutupIds || []).length;
  const jmlTagihanDuplikat = (tagihanInfo.tagihanDuplikatIds || []).length;
  const totalBisaDibersihkan = jmlTagihanHantu + jmlTagihanTutup + jmlTagihanDuplikat;

  const handleBersihkanTagihanHantu = async () => {
    if (totalBisaDibersihkan === 0) return;
    if (!window.confirm(`Bersihkan ${totalBisaDibersihkan} jadwal cicilan hantu/basi/ganda? Tidak menyentuh siswa aktif maupun saldo bank.`)) return;
    setCleaningTagihan(true);
    try {
      const batch = writeBatch(db);
      (tagihanInfo.tagihanYatimIds || []).forEach((id) => batch.delete(doc(db, 'finance_tagihan', id)));
      (tagihanInfo.tagihanDuplikatIds || []).forEach((id) => batch.delete(doc(db, 'finance_tagihan', id)));
      (tagihanInfo.tagihanTutupIds || []).forEach((item) => {
        const closedDetails = (item.detailCicilan || []).map((c) => ({ ...c, status: 'Lunas' }));
        batch.update(doc(db, 'finance_tagihan', item.id), { detailCicilan: closedDetails, sisaTagihan: 0, status: 'Lunas' });
      });
      await batch.commit();
      alert('✅ Daftar tagihan & cicilan berhasil dibersihkan!');
    } catch (err) {
      alert('❌ Gagal membersihkan tagihan: ' + err.message);
    } finally {
      setCleaningTagihan(false);
    }
  };

  const labelPeriode = periodeMode === 'bulan' ? namaBulanDariKey(bulanIni) : `Tahun ${tahunIni}`;

  // Rasio kesehatan untuk bar ala "Budget Planner"
  const persenDanaKeramat = danaKeramat.titipan > 0
    ? Math.min(100, Math.round((Math.max(0, danaKeramat.kasTersedia) / danaKeramat.titipan) * 100))
    : 100;
  const persenPiutang = siswaInfo.totalPiutang > 0 && masukOps > 0
    ? Math.min(100, Math.round((siswaInfo.totalPiutang / (masukOps + siswaInfo.totalPiutang)) * 100))
    : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* ===== BAR ATAS: SAPAAN + FILTER BULAN/TAHUN + TOMBOL AUDIT BANK ===== */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
            Ringkasan Keuangan · {labelPeriode}
          </div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
            Update terakhir {terakhirUpdate ? formatWaktu(terakhirUpdate) : '—'} · Saldo bank sudah terpisah bersih dari koreksi opname.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 3 }}>
            <button
              type="button"
              onClick={() => setPeriodeMode('bulan')}
              style={styles.togglePeriode(periodeMode === 'bulan')}
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={() => setPeriodeMode('tahun')}
              style={styles.togglePeriode(periodeMode === 'tahun')}
            >
              Tahun {tahunIni}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onPindahTab('mutasi')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '9px 14px', borderRadius: 12, border: 'none',
              background: '#0f766e', color: '#ffffff', fontSize: 12, fontWeight: 800,
              cursor: 'pointer', boxShadow: '0 4px 12px rgba(15, 118, 110, 0.22)',
            }}
          >
            <Scale size={14} /> Cek &amp; Balance BSI / BCA
          </button>
        </div>
      </div>

      {/* ===== 1. EMPAT KARTU KPI ALA MY WALLET ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, minmax(0, 1fr))', gap: 14 }}>
        {/* KPI 1: TOTAL SALDO BANK RIIL (ROYAL BLUE GRADIENT) */}
        <div
          onClick={() => onPindahTab('mutasi')}
          style={{
            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 60%, #1e3a8a 100%)',
            borderRadius: 20, padding: '18px 20px', color: '#ffffff', cursor: 'pointer',
            boxShadow: '0 10px 24px rgba(37, 99, 235, 0.25)', position: 'relative', overflow: 'hidden',
          }}
        >
          <div style={{ position: 'absolute', top: -20, right: -20, width: 96, height: 96, borderRadius: '50%', background: 'rgba(255,255,255,0.08)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={17} color="#ffffff" />
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.9 }}>Total Saldo Bank Riil</span>
          </div>
          <div style={{ fontSize: 24, fontWeight: 900, marginTop: 12, letterSpacing: '-0.4px' }}>
            {rp(totalBankRiil)}
          </div>
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.18)', fontSize: 11, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ opacity: 0.85 }}>🟢 BSI Tersedia (+50rb tahan)</span>
              <b>{rp(bsiTersedia)}</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ opacity: 0.85 }}>🔵 BCA Operasional</span>
              <b>{rp(saldo.bankBCA)}</b>
            </div>
          </div>
        </div>

        {/* KPI 2: PEMASUKAN OPERASIONAL (MINT GREEN) */}
        <div style={{
          background: 'linear-gradient(145deg, #ecfdf5 0%, #d1fae5 100%)',
          border: '1px solid #a7f3d0', borderRadius: 20, padding: '18px 20px',
          boxShadow: '0 4px 16px rgba(16, 185, 129, 0.08)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={17} color="#ffffff" />
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#065f46' }}>Pemasukan ({periodeMode === 'bulan' ? 'Bulan Ini' : tahunIni})</span>
          </div>
          <div style={{ fontSize: 23, fontWeight: 900, color: '#064e3b', marginTop: 12, letterSpacing: '-0.3px' }}>
            {rp(masukOps)}
          </div>
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #6ee7b7', fontSize: 11, color: '#047857', display: 'flex', justifyContent: 'space-between', gap: 6 }}>
            <span>Tunai: <b>{rp(masukTunai)}</b></span>
            <span>Bank: <b>{rp(masukTransfer)}</b></span>
          </div>
        </div>

        {/* KPI 3: PENGELUARAN OPERASIONAL (SOFT CORAL) */}
        <div style={{
          background: 'linear-gradient(145deg, #fff1f2 0%, #ffe4e6 100%)',
          border: '1px solid #fecdd3', borderRadius: 20, padding: '18px 20px',
          boxShadow: '0 4px 16px rgba(244, 63, 94, 0.08)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#f43f5e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingDown size={17} color="#ffffff" />
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#881337' }}>Pengeluaran ({periodeMode === 'bulan' ? 'Bulan Ini' : tahunIni})</span>
          </div>
          <div style={{ fontSize: 23, fontWeight: 900, color: '#881337', marginTop: 12, letterSpacing: '-0.3px' }}>
            {rp(keluarOps)}
          </div>
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #fda4af', fontSize: 11, color: '#9f1239' }}>
            Honor guru, operasional, &amp; prive tercatat (bebas koreksi opname)
          </div>
        </div>

        {/* KPI 4: SURPLUS / PROFIT BERSIH (SOFT VIOLET) */}
        <div style={{
          background: 'linear-gradient(145deg, #f5f3ff 0%, #ede9fe 100%)',
          border: '1px solid #ddd6fe', borderRadius: 20, padding: '18px 20px',
          boxShadow: '0 4px 16px rgba(139, 92, 246, 0.08)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <PiggyBank size={17} color="#ffffff" />
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#4c1d95' }}>Arus Kas Bersih</span>
          </div>
          <div style={{ fontSize: 23, fontWeight: 900, color: surplusOps >= 0 ? '#4c1d95' : '#be123c', marginTop: 12, letterSpacing: '-0.3px' }}>
            {rp(surplusOps)}
          </div>
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #c4b5fd', fontSize: 11, color: '#5b21b6', display: 'flex', justifyContent: 'space-between', gap: 6 }}>
            <span>Profit Akrual:</span>
            <b style={{ color: akrual.profit >= 0 ? '#15803d' : '#be123c' }}>{rp(akrual.profit)}</b>
          </div>
        </div>
      </div>

      {/* ===== 2. TIGA GRAFIK VISUAL ALA MY WALLET (LINE + BAR + DONUT) ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.15fr 1.15fr 0.95fr', gap: 14 }}>
        {/* GRAFIK 1: INCOME VS EXPENSES */}
        <div style={styles.whiteCard}>
          <div style={styles.cardHeader}>
            <div>
              <h3 style={styles.cardTitle}>Pemasukan vs Pengeluaran</h3>
              <div style={styles.cardSub}>Tren bulanan operasional {tahunIni}</div>
            </div>
            <div style={{ display: 'flex', gap: 10, fontSize: 11, fontWeight: 700 }}>
              <span style={{ color: '#10b981' }}>● Masuk</span>
              <span style={{ color: '#f43f5e' }}>● Keluar</span>
            </div>
          </div>
          {privacyMode ? (
            <div style={styles.privacyBox}>🙈 Grafik disembunyikan saat Mode Privasi aktif.</div>
          ) : (
            <ResponsiveContainer width="100%" height={205}>
              <LineChart data={chartBulanan} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={formatRingkas} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => rpFmt(v)} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11.5 }} />
                <Line type="monotone" dataKey="masuk" name="Pemasukan" stroke="#10b981" strokeWidth={2.6} dot={{ r: 3.5, fill: '#10b981' }} activeDot={{ r: 5 }} />
                <Line type="monotone" dataKey="keluar" name="Pengeluaran" stroke="#f43f5e" strokeWidth={2.4} dot={{ r: 3, fill: '#f43f5e' }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* GRAFIK 2: CASH FLOW BULANAN */}
        <div style={styles.whiteCard}>
          <div style={styles.cardHeader}>
            <div>
              <h3 style={styles.cardTitle}>Arus Kas Bulanan</h3>
              <div style={styles.cardSub}>Selisih masuk − keluar · {tahunIni}</div>
            </div>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#1d4ed8', background: '#eff6ff', padding: '4px 10px', borderRadius: 999 }}>
              {namaBulanDariKey(bulanIni)}
            </span>
          </div>
          {privacyMode ? (
            <div style={styles.privacyBox}>🙈 Grafik disembunyikan saat Mode Privasi aktif.</div>
          ) : (
            <ResponsiveContainer width="100%" height={205}>
              <BarChart data={chartBulanan} margin={{ top: 8, right: 6, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={formatRingkas} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => rpFmt(v)} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11.5 }} />
                <Bar dataKey="net" name="Arus Kas Bersih" radius={[6, 6, 0, 0]}>
                  {chartBulanan.map((entry) => (
                    <Cell
                      key={entry.bulanKey}
                      fill={entry.net < 0 ? '#fda4af' : (entry.bulanKey === bulanIni ? '#2563eb' : '#93c5fd')}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* GRAFIK 3: SPENDING BREAKDOWN (DONUT) */}
        <div style={styles.whiteCard}>
          <div style={styles.cardHeader}>
            <div>
              <h3 style={styles.cardTitle}>Proporsi Pengeluaran</h3>
              <div style={styles.cardSub}>{labelPeriode}</div>
            </div>
          </div>
          {privacyMode ? (
            <div style={styles.privacyBox}>🙈 Grafik disembunyikan.</div>
          ) : donutData.length === 0 ? (
            <div style={styles.privacyBox}>Belum ada pengeluaran tercatat pada {labelPeriode}.</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: '1 1 115px', display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0 }}>
                {donutData.map((item) => (
                  <div key={item.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: 11.5 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, color: '#334155', fontWeight: 600 }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: item.warna, flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                    </span>
                    <b style={{ color: '#0f172a', flexShrink: 0 }}>{item.persen}%</b>
                  </div>
                ))}
              </div>
              <div style={{ width: 138, height: 155, position: 'relative', flexShrink: 0 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={donutData} dataKey="value" nameKey="name" innerRadius={40} outerRadius={62} paddingAngle={2} stroke="none">
                      {donutData.map((entry) => <Cell key={entry.name} fill={entry.warna} />)}
                    </Pie>
                    <Tooltip formatter={(v) => rpFmt(v)} contentStyle={{ borderRadius: 10, fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                  <span style={{ fontSize: 12.5, fontWeight: 900, color: '#0f172a' }}>{formatRingkas(totalDonut)}</span>
                  <span style={{ fontSize: 9.5, color: '#64748b', fontWeight: 700 }}>Keluar</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ===== 3. DUA KARTU BAWAH ALA MY WALLET: TRANSAKSI TERBARU + KESEHATAN KAS ===== */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.35fr 1fr', gap: 14 }}>
        {/* TRANSAKSI TERBARU */}
        <div style={styles.whiteCard}>
          <div style={styles.cardHeader}>
            <div>
              <h3 style={styles.cardTitle}>Transaksi Terbaru</h3>
              <div style={styles.cardSub}>Otomatis tersambung dengan input kasir Admin &amp; m-Banking</div>
            </div>
            <button
              type="button"
              onClick={() => onPindahTab('mutasi')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid #e2e8f0',
                background: '#f8fafc', color: '#1e3a8a', borderRadius: 10, padding: '6px 11px',
                fontSize: 11.5, fontWeight: 800, cursor: 'pointer',
              }}
            >
              Lihat semua <ChevronRight size={14} />
            </button>
          </div>

          {feed.length === 0 ? (
            <div style={styles.privacyBox}>Belum ada transaksi tercatat.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {feed.map((l) => {
                const isMasuk = l.type === 'Pemasukan';
                const isTransfer = l.type === 'Transfer';
                const bank = l.kanal === 'bankBimbel' || l.methodAsli === 'Transfer' || (isTransfer && l.kanalKe === 'bankBimbel')
                  ? (rekeningBankDariLog(l) || 'BSI')
                  : null;
                const cocok = isTerverifikasiOwner(l);
                return (
                  <div
                    key={l.id}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 11,
                      padding: '9px 10px', borderRadius: 12, background: '#f8fafc',
                      border: '1px solid #f1f5f9',
                    }}
                  >
                    <div style={{
                      width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: isTransfer ? '#fef3c7' : isMasuk ? '#dcfce7' : '#fee2e2',
                      color: isTransfer ? '#b45309' : isMasuk ? '#15803d' : '#dc2626',
                    }}>
                      {isTransfer ? <ArrowLeftRight size={15} /> : isMasuk ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {l.namaSiswa || l.note || l.category}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                        <span>{l.date || '-'}</span>
                        <span>• {l.category}</span>
                        {bank ? (
                          <span style={{ fontWeight: 700, color: bank === 'BSI' ? '#15803d' : '#1d4ed8' }}>
                            • {bank}
                          </span>
                        ) : (
                          <span>• {l.methodAsli || 'Tunai'}</span>
                        )}
                        {bank && (
                          <span style={{ color: cocok ? '#15803d' : '#d97706', fontWeight: 700 }}>
                            {cocok ? '✓ Cocok' : '⏳ Cek'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{
                      fontSize: 13, fontWeight: 900, whiteSpace: 'nowrap',
                      color: isTransfer ? '#b45309' : isMasuk ? '#15803d' : '#dc2626',
                    }}>
                      {isTransfer ? '⇄ ' : isMasuk ? '+' : '−'}{rp(l.amount)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* KESEHATAN KAS, BRANKAS & KEWAJIBAN (GAYA BUDGET PLANNER) */}
        <div style={styles.whiteCard}>
          <div style={styles.cardHeader}>
            <div>
              <h3 style={styles.cardTitle}>Kesehatan Kas &amp; Kewajiban</h3>
              <div style={styles.cardSub}>Kontrol brankas kasir, dana titipan, &amp; piutang aktif</div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Bar 1: Brankas Tunai Bulan Ini */}
            <div style={styles.healthRow}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ fontWeight: 800, color: '#0f172a' }}>💵 Kas Tunai Kasir ({namaBulanDariKey(bulanIni)})</span>
                <b style={{ color: '#0f766e' }}>{rp(kasTunaiBerjalan)}</b>
              </div>
              <div style={{ fontSize: 10.8, color: '#64748b' }}>
                Masuk tunai bulan ini minus setor ke BSI/Owner. {kasTunaiBerjalan > 2000000 ? '⚠️ Melebihi plafon 2 jt, siap setor.' : '✓ Dalam batas aman brankas.'}
              </div>
            </div>

            {/* Bar 2: Dana Keramat (Titipan Paket Siswa) */}
            <div style={styles.healthRow}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                <span style={{ fontWeight: 800, color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <ShieldCheck size={14} color={danaKeramat.aman ? '#16a34a' : '#dc2626'} /> Dana Keramat (Titipan Sesi)
                </span>
                <b style={{ color: danaKeramat.aman ? '#16a34a' : '#dc2626' }}>{rp(danaKeramat.titipan)}</b>
              </div>
              <div style={styles.progressTrack}>
                <div style={{ height: '100%', width: `${persenDanaKeramat}%`, borderRadius: 999, background: danaKeramat.aman ? '#10b981' : '#ef4444' }} />
              </div>
              <div style={{ fontSize: 10.8, color: danaKeramat.aman ? '#15803d' : '#b91c1c', marginTop: 4 }}>
                {danaKeramat.aman
                  ? `✅ Aman — kas tersedia masih surplus ${rp(danaKeramat.selisih)} di atas dana titipan.`
                  : `⚠️ Kas di bawah titipan sebesar ${rp(danaKeramat.kurang)} — tahan belanja non-wajib.`}
              </div>
            </div>

            {/* Bar 3: Piutang Siswa Aktif */}
            <div style={styles.healthRow}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 5 }}>
                <span style={{ fontWeight: 800, color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <AlertCircle size={14} color="#f59e0b" /> Piutang Siswa Aktif
                </span>
                <b style={{ color: '#d97706' }}>{rp(siswaInfo.totalPiutang)}</b>
              </div>
              <div style={styles.progressTrack}>
                <div style={{ height: '100%', width: `${Math.max(4, persenPiutang)}%`, borderRadius: 999, background: '#f59e0b' }} />
              </div>
              <div style={{ fontSize: 10.8, color: '#64748b', marginTop: 4 }}>
                {siswaInfo.rinciPiutang.length > 0
                  ? `${siswaInfo.rinciPiutang.length} siswa aktif belum lunas · terbesar ${siswaInfo.rinciPiutang[0].nama} (${rp(siswaInfo.rinciPiutang[0].sisa)}).`
                  : 'Semua siswa aktif sudah lunas! 🎉'}
              </div>
            </div>

            {/* Bar 4: Status Verifikasi Transfer */}
            <div
              onClick={() => onPindahTab('rekonsiliasi')}
              style={{
                ...styles.healthRow, cursor: 'pointer',
                background: pendingVerifCount > 0 ? '#fffbeb' : '#f0fdf4',
                border: pendingVerifCount > 0 ? '1px solid #fde68a' : '1px solid #bbf7d0',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span style={{ fontWeight: 800, color: pendingVerifCount > 0 ? '#92400e' : '#166534', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {pendingVerifCount > 0 ? <Clock size={14} /> : <CheckCircle2 size={14} />}
                  Verifikasi Transfer &amp; Setor Kas
                </span>
                <span style={{ fontSize: 11, fontWeight: 800, color: pendingVerifCount > 0 ? '#b45309' : '#15803d' }}>
                  {pendingVerifCount > 0 ? `${pendingVerifCount} perlu dicek →` : 'Semua Cocok ✓'}
                </span>
              </div>
            </div>

            {/* Pembersih Tagihan Hantu bila ditemukan */}
            {totalBisaDibersihkan > 0 && (
              <div style={{ background: '#fef3c7', border: '1px solid #fbbf24', borderRadius: 12, padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, color: '#78350f', fontWeight: 700 }}>
                  🧹 {totalBisaDibersihkan} jadwal cicilan basi/ganda terdeteksi
                </span>
                <button
                  type="button"
                  disabled={cleaningTagihan}
                  onClick={handleBersihkanTagihanHantu}
                  style={{ padding: '6px 11px', borderRadius: 8, border: 'none', background: '#0f172a', color: '#fff', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                >
                  {cleaningTagihan ? 'Membersihkan...' : 'Bersihkan'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* FOOTER BANNER RINGAN */}
      <div style={{
        background: 'linear-gradient(90deg, #eff6ff 0%, #f5f3ff 100%)',
        border: '1px solid #dbeafe', borderRadius: 16, padding: '12px 18px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#1e3a8a', fontWeight: 700 }}>
          <Sparkles size={15} color="#2563eb" />
          Seluruh catatan kasir Admin otomatis terhubung ke grafik &amp; saldo BSI/BCA di atas.
        </div>
        <button
          type="button"
          onClick={() => onPindahTab('analisis')}
          style={{ border: 'none', background: '#1e3a8a', color: '#ffffff', borderRadius: 10, padding: '7px 13px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer' }}
        >
          Unduh Laporan PDF / Excel →
        </button>
      </div>
    </div>
  );
};

const styles = {
  togglePeriode: (aktif) => ({
    border: 'none', borderRadius: 9, padding: '6px 13px', fontSize: 12, fontWeight: 800, cursor: 'pointer',
    background: aktif ? '#1e3a8a' : 'transparent',
    color: aktif ? '#ffffff' : '#64748b',
  }),
  whiteCard: {
    background: '#ffffff', borderRadius: 20, padding: '18px 20px',
    border: '1px solid #e2e8f0', boxShadow: '0 4px 18px rgba(15, 23, 42, 0.04)',
  },
  cardHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
    gap: 8, marginBottom: 14, flexWrap: 'wrap',
  },
  cardTitle: { margin: 0, fontSize: 14.5, fontWeight: 900, color: '#0f172a' },
  cardSub: { fontSize: 11, color: '#64748b', marginTop: 2 },
  privacyBox: {
    textAlign: 'center', padding: '44px 16px', fontSize: 12, color: '#64748b',
    background: '#f8fafc', borderRadius: 14, border: '1px dashed #cbd5e1',
  },
  healthRow: {
    padding: '10px 12px', borderRadius: 12, background: '#f8fafc', border: '1px solid #f1f5f9',
  },
  progressTrack: {
    height: 7, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden',
  },
};

export default PanelPosisi;
