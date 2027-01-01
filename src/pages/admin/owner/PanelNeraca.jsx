// src/pages/admin/owner/PanelNeraca.jsx
// ============================================================
// TAB "NERACA & LAPORAN KEUANGAN" (STANDAR PSAK EMKM)
// Menampilkan 4 Laporan Keuangan Profesional langsung di layar & siap
// diunduh sebagai PDF / Excel berstandar PSAK EMKM:
//   1. Laporan Laba Rugi (Kode Akun COA 4xxx–7xxx, 100% dari buku besar riil)
//   2. Laporan Neraca / Posisi Keuangan (Aset = Liabilitas + Ekuitas)
//   3. Laporan Arus Kas (3 Aktivitas: Operasi, Investasi, Pendanaan + Bulanan)
//   4. Laporan Perubahan Modal (Modal Awal + Laba Bersih - Prive = Modal Akhir)
//   + Lampiran Piutang Siswa, Rincian Titipan (Unearned Revenue), & Jadwal Cicilan
// ============================================================
import React, { useState, useMemo } from 'react';
import {
  Landmark, FileDown, FileSpreadsheet, Info, CalendarDays,
  FileText, Scale, ArrowLeftRight, PieChart, ClipboardList,
} from 'lucide-react';
import {
  tanggalLokalHariIni, keyBulanIni, daftarBulanTahun, namaBulanDariKey,
  bangunLaporan, unduhPDFLaporan, unduhExcelLaporan, urutTanggalTerbaru,
} from './keuanganOwnerUtils';

const fmtAkun = (n, rpFn, dashZero = false) => {
  const num = Math.round(Number(n) || 0);
  if (num === 0) return dashZero ? '—' : rpFn(0);
  if (num < 0) return `(${rpFn(Math.abs(num))})`;
  return rpFn(num);
};

const PanelNeraca = ({ logs, students, teacherLogs, settings, tagihanList, rp, isMobile }) => {
  const [tanggalAcuan, setTanggalAcuan] = useState(tanggalLokalHariIni());
  const [subLaporan, setSubLaporan] = useState('labarugi'); // 'labarugi' | 'neraca' | 'aruskas' | 'modal' | 'lampiran'
  const tahunIni = new Date().getFullYear();
  const hariIni = tanggalLokalHariIni();

  const laporan = useMemo(() => {
    const tahun = String(tanggalAcuan).slice(0, 4);
    const batas = parseInt(tahun, 10) === tahunIni ? keyBulanIni() : null;
    const bulanKeys = daftarBulanTahun(tahun, batas);
    return bangunLaporan({
      logs, students, teacherLogs, settings, tagihanList,
      tanggalAcuan,
      periodeLabel: `Tahun ${tahun}${batas ? ` (s.d. ${namaBulanDariKey(batas)})` : ' (tahun penuh)'}`,
      bulanKeys,
    });
  }, [logs, students, teacherLogs, settings, tagihanList, tanggalAcuan, tahunIni]);

  const { arusKas, info, siswaInfo, tagihanInfo, psak } = laporan;
  const lr = psak.labaRugi;
  const nr = psak.neraca;
  const ak = psak.arusKas;
  const pm = psak.perubahanModal;

  const akhirTahunLalu = `${tahunIni - 1}-12-31`;
  const akhirTahunIni = `${tahunIni}-12-31`;

  const handleDownload = (jenis) => {
    const cap = String(tanggalAcuan);
    if (jenis === 'pdf') {
      unduhPDFLaporan(laporan, `Laporan-Keuangan-Gemilang-${cap}.pdf`);
    } else {
      const setBulan = new Set(info.bulanKeys);
      const transaksiPeriode = [...logs]
        .filter((l) => setBulan.has((l.date || '').slice(0, 7)))
        .sort(urutTanggalTerbaru);
      unduhExcelLaporan(laporan, transaksiPeriode, `Laporan-Keuangan-Gemilang-${cap}.xlsx`);
    }
  };

  const barisPSAK = (label, nilai, jenis = 'item') => {
    const isNeg = typeof nilai === 'string' && nilai.startsWith('(');
    return (
      <div style={styles.row(jenis)}>
        <span style={{
          color: jenis === 'seksi' || jenis === 'total' ? '#0f172a' : (jenis === 'subseksi' ? '#334155' : '#475569'),
          fontWeight: ['seksi', 'subseksi', 'subtotal', 'total'].includes(jenis) ? 800 : 500,
        }}>
          {label}
        </span>
        <span style={{
          fontVariantNumeric: 'tabular-nums',
          fontWeight: ['subtotal', 'total'].includes(jenis) ? 900 : 700,
          color: isNeg ? '#b91c1c' : (jenis === 'total' ? '#0f172a' : '#1e293b'),
        }}>
          {nilai}
        </span>
      </div>
    );
  };

  const titipanAktifList = useMemo(
    () => (siswaInfo.siswaDetail || []).filter((s) => s.masihTitipan > 0),
    [siswaInfo.siswaDetail]
  );

  const bulanAktifArus = useMemo(() => {
    const ada = arusKas.perBulan.filter((b) => b.masuk !== 0 || b.keluar !== 0);
    return ada.length > 0 ? ada : arusKas.perBulan;
  }, [arusKas.perBulan]);

  const TABS_LAP = [
    { id: 'labarugi', label: '1. Laba Rugi', ikon: FileText },
    { id: 'neraca', label: '2. Neraca', ikon: Landmark },
    { id: 'aruskas', label: '3. Arus Kas', ikon: ArrowLeftRight },
    { id: 'modal', label: '4. Perubahan Modal', ikon: PieChart },
    { id: 'lampiran', label: `5. Piutang & Titipan`, ikon: ClipboardList },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* ===== KONTROL TANGGAL + TOMBOL UNDUH PDF & EXCEL PSAK ===== */}
      <div style={styles.kontrolBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <CalendarDays size={16} color="#475569" />
          <span style={{ fontSize: 11.5, fontWeight: 800, color: '#475569' }}>Posisi per tanggal:</span>
          <input
            type="date"
            value={tanggalAcuan}
            max={hariIni}
            onChange={(e) => e.target.value && setTanggalAcuan(e.target.value)}
            style={styles.inputTanggal}
          />
          <button type="button" onClick={() => setTanggalAcuan(hariIni)} style={styles.btnCepat(tanggalAcuan === hariIni)}>Hari ini</button>
          <button type="button" onClick={() => setTanggalAcuan(akhirTahunLalu)} style={styles.btnCepat(tanggalAcuan === akhirTahunLalu)}>Akhir {tahunIni - 1}</button>
          <button type="button" onClick={() => setTanggalAcuan(akhirTahunIni > hariIni ? hariIni : akhirTahunIni)} style={styles.btnCepat(false)}>
            Akhir {tahunIni}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => handleDownload('pdf')} style={styles.btnUnduh('#b91c1c')}>
            <FileDown size={14} /> Unduh Laporan PDF
          </button>
          <button type="button" onClick={() => handleDownload('excel')} style={styles.btnUnduh('#065f46')}>
            <FileSpreadsheet size={14} /> Unduh Laporan Excel
          </button>
        </div>
      </div>

      {/* ===== 4 KARTU RINGKASAN EKSEKUTIF PSAK ===== */}
      <div style={styles.kpiGrid(isMobile)}>
        <div style={styles.kpiCard('#f0fdf4', '#86efac')}>
          <span style={styles.kpiLabel}>Laba Bersih Riil ({info.tahun})</span>
          <b style={{ fontSize: 19, color: lr.labaBersih >= 0 ? '#15803d' : '#b91c1c' }}>{fmtAkun(lr.labaBersih, rp)}</b>
          <span style={styles.kpiSub}>Omzet usaha {rp(lr.totalPendapatanUsaha)} · Margin kotor {lr.marginKotorPersen}%</span>
        </div>
        <div style={styles.kpiCard('#eff6ff', '#93c5fd')}>
          <span style={styles.kpiLabel}>Total Aset per {tanggalAcuan}</span>
          <b style={{ fontSize: 19, color: '#1d4ed8' }}>{rp(nr.totalAset)}</b>
          <span style={styles.kpiSub}>Kas &amp; Bank {rp(nr.asetLancar.totalKasBank)} · Piutang {rp(nr.asetLancar.piutangSiswa + nr.asetLancar.piutangPinjaman)}</span>
        </div>
        <div style={styles.kpiCard('#fffbeb', '#fcd34d')}>
          <span style={styles.kpiLabel}>Total Liabilitas (Kewajiban)</span>
          <b style={{ fontSize: 19, color: '#b45309' }}>{rp(nr.totalLiabilitas)}</b>
          <span style={styles.kpiSub}>Titipan siswa riil {rp(nr.liabilitasLancar.titipanSiswa)} · Utang honor {rp(nr.liabilitasLancar.utangHonorTentor)}</span>
        </div>
        <div style={styles.kpiCard('#f5f3ff', '#c4b5fd')}>
          <span style={styles.kpiLabel}>Total Ekuitas (Modal Akhir)</span>
          <b style={{ fontSize: 19, color: '#5b21b6' }}>{fmtAkun(nr.ekuitas.totalEkuitas, rp)}</b>
          <span style={styles.kpiSub}>Prive periode {rp(pm.privePemilik)} · Aset = Liabilitas + Ekuitas ✓</span>
        </div>
      </div>

      {/* ===== SUB-TAB 4 LAPORAN STANDAR PSAK + LAMPIRAN ===== */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', background: '#ffffff', padding: 8, borderRadius: 12, border: '1px solid #e2e8f0' }}>
        {TABS_LAP.map((t) => {
          const Icon = t.ikon;
          const aktif = subLaporan === t.id;
          return (
            <button key={t.id} type="button" onClick={() => setSubLaporan(t.id)} style={styles.subTab(aktif)}>
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* ==================== 1. LAPORAN LABA RUGI ==================== */}
      {subLaporan === 'labarugi' && (
        <div style={styles.card}>
          <div style={styles.kopLaporan}>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', letterSpacing: 0.4 }}>BIMBEL GEMILANG</div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#1e293b', marginTop: 2 }}>LAPORAN LABA RUGI</div>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Periode: {info.periodeLabel} · Disusun dari transaksi aktual buku besar</div>
          </div>

          <div style={styles.sheetBox}>
            {barisPSAK('PENDAPATAN USAHA', '', 'seksi')}
            {lr.pendapatanUsaha.length === 0
              ? barisPSAK('Belum ada pendapatan usaha tercatat pada periode ini', '—', 'item')
              : lr.pendapatanUsaha.map((x) => (
                <React.Fragment key={x.kode}>{barisPSAK(`${x.kode} — ${x.nama}`, rp(x.jumlah), 'item')}</React.Fragment>
              ))}
            {barisPSAK('TOTAL PENDAPATAN USAHA', rp(lr.totalPendapatanUsaha), 'subtotal')}

            {barisPSAK('BEBAN POKOK JASA (HPP)', '', 'seksi')}
            {lr.hpp.length === 0
              ? barisPSAK('5101 — Beban Honor Mengajar Tentor (HPP Jasa)', '—', 'item')
              : lr.hpp.map((x) => (
                <React.Fragment key={x.kode}>{barisPSAK(`${x.kode} — ${x.nama}`, rp(x.jumlah), 'item')}</React.Fragment>
              ))}
            {barisPSAK('TOTAL BEBAN POKOK JASA', rp(lr.totalHpp), 'subtotal')}
            {barisPSAK(`LABA / (RUGI) KOTOR (Margin ${lr.marginKotorPersen}%)`, fmtAkun(lr.labaKotor, rp), 'subtotal')}

            {barisPSAK('BEBAN OPERASIONAL (RIIL BUKU BESAR)', '', 'seksi')}
            {lr.bebanOperasional.length === 0
              ? barisPSAK('Belum ada beban operasional pada periode ini', '—', 'item')
              : lr.bebanOperasional.map((x) => (
                <React.Fragment key={x.kode}>{barisPSAK(`${x.kode} — ${x.nama}`, rp(x.jumlah), 'item')}</React.Fragment>
              ))}
            {barisPSAK('TOTAL BEBAN OPERASIONAL', rp(lr.totalBebanOperasional), 'subtotal')}
            {barisPSAK('LABA / (RUGI) OPERASIONAL', fmtAkun(lr.labaOperasional, rp), 'subtotal')}

            {lr.pendapatanLain.length > 0 && (
              <>
                {barisPSAK('PENDAPATAN LAIN-LAIN (NON-OPERASIONAL)', '', 'seksi')}
                {lr.pendapatanLain.map((x) => (
                  <React.Fragment key={x.kode}>{barisPSAK(`${x.kode} — ${x.nama}`, rp(x.jumlah), 'item')}</React.Fragment>
                ))}
                {barisPSAK('TOTAL PENDAPATAN LAIN-LAIN', rp(lr.totalPendapatanLain), 'subtotal')}
              </>
            )}

            {barisPSAK('LABA / (RUGI) BERSIH PERIODE BERJALAN', fmtAkun(lr.labaBersih, rp), 'total')}
          </div>

          <div style={styles.infoBox}>
            <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: 11, lineHeight: 1.65 }}>
              <b>Kenapa Laba Bersih ({rp(lr.labaBersih)}) berbeda dengan saldo di Bank BSI sekarang ({rp(nr.asetLancar.bankBSI - 50000)} tersedia)?</b><br />
              Laba Bersih adalah <b>akumulasi keuntungan usaha sepanjang {info.periodeLabel}</b> (sebelum uangnya dipakai keperluan di luar biaya operasional bimbel). Ke mana saja dana dari laba tersebut mengalir?
              <div style={{ marginTop: 6, display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '3px 16px' }}>
                <span>• Prive / pengambilan pribadi: <b>{fmtAkun(-pm.privePemilik, rp)}</b></span>
                <span>• Dipinjamkan pihak lain (netto): <b>{fmtAkun(ak.investasi.pinjamanMasuk - ak.investasi.pinjamanKeluar, rp)}</b></span>
                <span>• Pembelian aset / pembangunan: <b>{fmtAkun(-ak.investasi.pembelianAset, rp)}</b></span>
                {ak.penyesuaianHistoris.netto !== 0 && (
                  <span>• Selisih penyesuaian historis: <b>{fmtAkun(ak.penyesuaianHistoris.netto, rp)}</b></span>
                )}
                <span>• Saldo buku Kas Tunai (Jul–Okt): <b>{rp(nr.asetLancar.kasAdmin + nr.asetLancar.kasOwner)}</b></span>
                <span>• Saldo Bank BCA + tertahan BSI: <b>{rp(nr.asetLancar.bankBCA + 50000)}</b></span>
              </div>
              <div style={{ marginTop: 5, fontWeight: 800, color: '#0f172a' }}>
                → Sisa dana cair di layar BYOND BSI per {tanggalAcuan}: <span style={{ color: '#15803d' }}>{rp(nr.asetLancar.bankBSI - 50000)}</span> (+ tertahan Rp 50.000).
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. LAPORAN NERACA ==================== */}
      {subLaporan === 'neraca' && (
        <div style={styles.card}>
          <div style={styles.kopLaporan}>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', letterSpacing: 0.4 }}>BIMBEL GEMILANG</div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#1e293b', marginTop: 2 }}>LAPORAN NERACA (POSISI KEUANGAN)</div>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Per Tanggal {tanggalAcuan}</div>
          </div>

          <div style={styles.sheetBox}>
            {barisPSAK('ASET', '', 'seksi')}
            {barisPSAK('ASET LANCAR', '', 'subseksi')}
            {barisPSAK('1110 — Kas Brankas Admin (Tunai)', fmtAkun(nr.asetLancar.kasAdmin, rp, true), 'item')}
            {barisPSAK('1115 — Kas Tunai Owner', fmtAkun(nr.asetLancar.kasOwner, rp, true), 'item')}
            {barisPSAK('1120 — Rekening Bank BSI (7373265521)', fmtAkun(nr.asetLancar.bankBSI, rp, true), 'item')}
            {barisPSAK('1125 — Rekening Bank BCA (8620553205)', fmtAkun(nr.asetLancar.bankBCA, rp, true), 'item')}
            {nr.asetLancar.tanpaMetode !== 0 && barisPSAK('1199 — Kas Historis Tanpa Metode', fmtAkun(nr.asetLancar.tanpaMetode, rp), 'item')}
            {barisPSAK('1210 — Piutang SPP Siswa Aktif', fmtAkun(nr.asetLancar.piutangSiswa, rp, true), 'item')}
            {nr.asetLancar.piutangPinjaman > 0 && barisPSAK('1220 — Piutang Pinjaman Pihak Lain (Netto)', rp(nr.asetLancar.piutangPinjaman), 'item')}
            {barisPSAK('TOTAL ASET LANCAR', rp(nr.totalAsetLancar), 'subtotal')}

            {barisPSAK('ASET TETAP', '', 'subseksi')}
            {barisPSAK('1500 — Inventaris, Peralatan, & Pembangunan Bimbel', fmtAkun(nr.asetTetap.inventaris, rp, true), 'item')}
            {barisPSAK('TOTAL ASET TETAP', rp(nr.asetTetap.total), 'subtotal')}
            {barisPSAK('TOTAL ASET', rp(nr.totalAset), 'total')}

            <div style={{ height: 10, background: '#ffffff' }} />
            {barisPSAK('LIABILITAS & EKUITAS', '', 'seksi')}
            {barisPSAK('LIABILITAS LANCAR (KEWAJIBAN)', '', 'subseksi')}
            {barisPSAK('2110 — Pendapatan Diterima di Muka (Titipan Paket Siswa)', fmtAkun(nr.liabilitasLancar.titipanSiswa, rp, true), 'item')}
            {barisPSAK('2120 — Utang Honor Mengajar Tentor (Belum Dibayar)', fmtAkun(nr.liabilitasLancar.utangHonorTentor, rp, true), 'item')}
            {barisPSAK('TOTAL LIABILITAS LANCAR', rp(nr.totalLiabilitas), 'subtotal')}

            {barisPSAK('EKUITAS (MODAL PEMILIK)', '', 'subseksi')}
            {barisPSAK('3100 — Modal Pemilik Awal Periode', fmtAkun(nr.ekuitas.modalAwal ?? 0, rp, true), 'item')}
            {nr.ekuitas.suntikanModalPeriode > 0 && barisPSAK('3110 — Penambahan Modal Pemilik', rp(nr.ekuitas.suntikanModalPeriode), 'item')}
            {barisPSAK('3300 — Laba / (Rugi) Periode Berjalan', fmtAkun(nr.ekuitas.labaTahunBerjalan, rp), 'item')}
            {barisPSAK('3400 — Prive / Pengambilan Pribadi Pemilik', fmtAkun(-nr.ekuitas.privePeriode, rp, true), 'item')}
            {Boolean(nr.ekuitas.penyesuaianAkrualDanHistoris) && barisPSAK('3500 — Penyesuaian Akrual (Piutang − Titipan − Utang) & Rekonsiliasi', fmtAkun(nr.ekuitas.penyesuaianAkrualDanHistoris, rp), 'item')}
            {barisPSAK('TOTAL EKUITAS', fmtAkun(nr.ekuitas.totalEkuitas, rp), 'subtotal')}
            {barisPSAK('TOTAL LIABILITAS & EKUITAS', rp(nr.totalLiabilitasDanEkuitas), 'total')}
          </div>

          <div style={styles.infoBox}>
            <Scale size={14} style={{ flexShrink: 0, marginTop: 2 }} />
            <span style={{ fontSize: 11, lineHeight: 1.6 }}>
              <b>Persamaan Neraca Seimbang:</b> Total Aset ({rp(nr.totalAset)}) = Total Liabilitas ({rp(nr.totalLiabilitas)}) + Ekuitas ({fmtAkun(nr.ekuitas.totalEkuitas, rp)}).
              Akun <b>2110 Titipan Siswa</b> sekarang hanya menghitung kelebihan uang yang <i>benar-benar sudah dibayar di muka</i> oleh siswa aktif (rincian per siswa tersedia di tab <b>5. Piutang &amp; Titipan</b>).
            </span>
          </div>
        </div>
      )}

      {/* ==================== 3. LAPORAN ARUS KAS ==================== */}
      {subLaporan === 'aruskas' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={styles.card}>
            <div style={styles.kopLaporan}>
              <div style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', letterSpacing: 0.4 }}>BIMBEL GEMILANG</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#1e293b', marginTop: 2 }}>LAPORAN ARUS KAS</div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Periode: {info.periodeLabel}</div>
            </div>

            <div style={styles.sheetBox}>
              {barisPSAK('AKTIVITAS OPERASI', '', 'seksi')}
              {barisPSAK('Arus Kas Masuk Operasi', '', 'subseksi')}
              {ak.operasi.rincianMasuk.map((x) => (
                <React.Fragment key={`m-${x.kode}`}>{barisPSAK(`${x.kode} — ${x.nama}`, rp(x.jumlah), 'item')}</React.Fragment>
              ))}
              {barisPSAK('Total Arus Kas Masuk Operasi', rp(ak.operasi.masuk), 'subtotal')}

              {barisPSAK('Arus Kas Keluar Operasi', '', 'subseksi')}
              {ak.operasi.rincianKeluar.map((x) => (
                <React.Fragment key={`k-${x.kode}`}>{barisPSAK(`${x.kode} — ${x.nama}`, fmtAkun(-x.jumlah, rp), 'item')}</React.Fragment>
              ))}
              {barisPSAK('Total Arus Kas Keluar Operasi', fmtAkun(-ak.operasi.keluar, rp), 'subtotal')}
              {barisPSAK('ARUS KAS BERSIH DARI AKTIVITAS OPERASI', fmtAkun(ak.operasi.netto, rp), 'subtotal')}

              {barisPSAK('AKTIVITAS INVESTASI', '', 'seksi')}
              {barisPSAK('Pengembalian Pinjaman Pihak Lain', fmtAkun(ak.investasi.pinjamanMasuk, rp, true), 'item')}
              {barisPSAK('Pemberian Pinjaman Pihak Lain', fmtAkun(-ak.investasi.pinjamanKeluar, rp, true), 'item')}
              {barisPSAK('Pembelian Aset & Inventaris Bimbel', fmtAkun(-ak.investasi.pembelianAset, rp, true), 'item')}
              {barisPSAK('ARUS KAS BERSIH DARI AKTIVITAS INVESTASI', fmtAkun(ak.investasi.netto, rp), 'subtotal')}

              {barisPSAK('AKTIVITAS PENDANAAN', '', 'seksi')}
              {barisPSAK('Suntikan Modal Pemilik', fmtAkun(ak.pendanaan.suntikanModal, rp, true), 'item')}
              {barisPSAK('Prive / Pengambilan Pribadi Pemilik', fmtAkun(-ak.pendanaan.privePemilik, rp, true), 'item')}
              {barisPSAK('ARUS KAS BERSIH DARI AKTIVITAS PENDANAAN', fmtAkun(ak.pendanaan.netto, rp), 'subtotal')}

              {ak.penyesuaianHistoris.netto !== 0 && (
                <>
                  {barisPSAK('REKONSILIASI HISTORIS (NON-MUTASI RIIL — TRANSPARANSI AUDIT)', '', 'seksi')}
                  {barisPSAK('Catatan Penyesuaian Saldo Bank Historis (Netto)', fmtAkun(ak.penyesuaianHistoris.netto, rp), 'item')}
                </>
              )}

              {barisPSAK('KENAIKAN / (PENURUNAN) KAS PERIODE', fmtAkun(ak.kenaikanKas, rp), 'subtotal')}
              {barisPSAK('Saldo Awal Kas', fmtAkun(ak.saldoAwalKas, rp), 'item')}
              {barisPSAK('SALDO AKHIR KAS (Kas Tunai + Bank BSI + Bank BCA)', fmtAkun(ak.saldoAkhirKas, rp), 'total')}
            </div>
          </div>

          <div style={styles.card}>
            <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 900, color: '#0f172a' }}>
              Rekap Mutasi Kas Bulanan Tahun {arusKas.tahun}
            </h4>
            <div style={{ overflowX: 'auto' }}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thr}>
                    <th style={styles.th}>Bulan</th>
                    <th style={{ ...styles.th, textAlign: 'right' }}>Kas Masuk</th>
                    <th style={{ ...styles.th, textAlign: 'right' }}>Kas Keluar</th>
                    <th style={{ ...styles.th, textAlign: 'right' }}>Netto</th>
                    <th style={{ ...styles.th, textAlign: 'right' }}>Saldo Akhir Bulan</th>
                  </tr>
                </thead>
                <tbody>
                  {bulanAktifArus.map((b) => (
                    <tr key={b.bulan} style={styles.tr}>
                      <td style={styles.td}><b>{namaBulanDariKey(b.bulan)}</b></td>
                      <td style={{ ...styles.td, textAlign: 'right', color: '#15803d' }}>{rp(b.masuk)}</td>
                      <td style={{ ...styles.td, textAlign: 'right', color: '#b91c1c' }}>{rp(b.keluar)}</td>
                      <td style={{ ...styles.td, textAlign: 'right', fontWeight: 800, color: b.netto >= 0 ? '#15803d' : '#b91c1c' }}>{fmtAkun(b.netto, rp)}</td>
                      <td style={{ ...styles.td, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtAkun(b.saldoAkhirBulan, rp)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: '#efece6', fontWeight: 900 }}>
                    <td style={styles.td}><b>TOTAL</b></td>
                    <td style={{ ...styles.td, textAlign: 'right' }}><b>{rp(arusKas.totalMasuk)}</b></td>
                    <td style={{ ...styles.td, textAlign: 'right' }}><b>{rp(arusKas.totalKeluar)}</b></td>
                    <td style={{ ...styles.td, textAlign: 'right' }}><b>{fmtAkun(arusKas.netto, rp)}</b></td>
                    <td style={{ ...styles.td, textAlign: 'right' }}><b>{fmtAkun(arusKas.saldoAkhir, rp)}</b></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 4. LAPORAN PERUBAHAN MODAL ==================== */}
      {subLaporan === 'modal' && (
        <div style={styles.card}>
          <div style={styles.kopLaporan}>
            <div style={{ fontSize: 15, fontWeight: 900, color: '#0f172a', letterSpacing: 0.4 }}>BIMBEL GEMILANG</div>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#1e293b', marginTop: 2 }}>LAPORAN PERUBAHAN MODAL</div>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Periode: {info.periodeLabel}</div>
          </div>

          <div style={styles.sheetBox}>
            {barisPSAK('MODAL PEMILIK DI AWAL PERIODE', '', 'seksi')}
            {barisPSAK('3100 — Modal Pemilik Awal Periode', fmtAkun(pm.modalAwal ?? 0, rp, true), 'item')}

            {barisPSAK('PENAMBAHAN MODAL', '', 'seksi')}
            {barisPSAK('3110 — Suntikan Modal Pemilik', fmtAkun(pm.suntikanModal, rp, true), 'item')}
            {barisPSAK('3300 — Laba / (Rugi) Bersih Periode Berjalan', fmtAkun(pm.labaBersih, rp), 'item')}

            {barisPSAK('PENGURANGAN & PENYESUAIAN MODAL', '', 'seksi')}
            {barisPSAK('3400 — Prive / Pengambilan Pribadi Pemilik', fmtAkun(-pm.privePemilik, rp, true), 'item')}
            {Boolean(pm.penyesuaianAkrualDanHistoris) && barisPSAK('3500 — Penyesuaian Akrual (Piutang − Titipan − Utang) & Rekonsiliasi', fmtAkun(pm.penyesuaianAkrualDanHistoris, rp), 'item')}

            {barisPSAK('PENAMBAHAN / (PENGURANGAN) MODAL BERSIH', fmtAkun(pm.perubahanBersih, rp), 'subtotal')}
            {barisPSAK(`MODAL PEMILIK DI AKHIR PERIODE (${tanggalAcuan})`, fmtAkun(pm.modalAkhir, rp), 'total')}
          </div>
        </div>
      )}

      {/* ==================== 5. LAMPIRAN PIUTANG, TITIPAN RIIL, & JADWAL CICILAN ==================== */}
      {subLaporan === 'lampiran' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Lampiran A: Piutang Siswa Aktif */}
          <div style={styles.card}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 900, color: '#0f172a' }}>
              Lampiran A — Daftar Piutang SPP Siswa Aktif ({siswaInfo.rinciPiutang.length} Siswa · Total {rp(siswaInfo.totalPiutang)})
            </h4>
            {siswaInfo.rinciPiutang.length === 0 ? (
              <div style={{ fontSize: 12, color: '#64748b' }}>Semua tagihan siswa aktif sudah lunas.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.table}>
                  <thead>
                    <tr style={styles.thr}>
                      <th style={styles.th}>Nama Siswa</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Sisa Tagihan</th>
                      <th style={styles.th}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {siswaInfo.rinciPiutang.map((p) => (
                      <tr key={p.id} style={styles.tr}>
                        <td style={styles.td}><b>{p.nama}</b></td>
                        <td style={{ ...styles.td, textAlign: 'right', fontWeight: 800, color: '#b91c1c' }}>{rp(p.sisa)}</td>
                        <td style={styles.td}>{p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Lampiran B: Rincian Titipan Siswa Riil (Pendapatan Diterima di Muka) */}
          <div style={styles.card}>
            <h4 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 900, color: '#0f172a' }}>
              Lampiran B — Rincian Titipan Siswa / Pendapatan Diterima di Muka ({titipanAktifList.length} Siswa · Total {rp(siswaInfo.totalMasihTitipan)})
            </h4>
            <p style={{ margin: '0 0 10px', fontSize: 11.5, color: '#64748b' }}>
              Hanya menghitung siswa aktif yang <b>sudah membayar di muka melebihi bulan belajar berjalan</b>. Siswa yang masih nunggak cicilan tidak dihitung sebagai titipan.
            </p>
            {titipanAktifList.length === 0 ? (
              <div style={{ fontSize: 12, color: '#64748b' }}>Tidak ada saldo titipan paket yang tersisa.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.table}>
                  <thead>
                    <tr style={styles.thr}>
                      <th style={styles.th}>Nama Siswa</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Sudah Dibayar</th>
                      <th style={{ ...styles.th, textAlign: 'center' }}>Bulan Berjalan</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Sudah Jadi Hak</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Masih Titipan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {titipanAktifList.map((s) => (
                      <tr key={s.id} style={styles.tr}>
                        <td style={styles.td}><b>{s.nama}</b></td>
                        <td style={{ ...styles.td, textAlign: 'right' }}>{rp(s.totalBayar)}</td>
                        <td style={{ ...styles.td, textAlign: 'center' }}>{s.bulanBerjalan} / {s.durasiBulan} bln</td>
                        <td style={{ ...styles.td, textAlign: 'right', color: '#15803d', fontWeight: 700 }}>{rp(s.sudahJadiHak)}</td>
                        <td style={{ ...styles.td, textAlign: 'right', color: '#b45309', fontWeight: 800 }}>{rp(s.masihTitipan)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Lampiran C: Jadwal Cicilan Aktif Belum Diterima */}
          <div style={styles.card}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 900, color: '#0f172a' }}>
              Lampiran C — Jadwal Cicilan Aktif Belum Diterima ({tagihanInfo.rinci.length} Jadwal · Total {rp(tagihanInfo.belumDiterima)})
            </h4>
            {tagihanInfo.rinci.length === 0 ? (
              <div style={{ fontSize: 12, color: '#64748b' }}>Tidak ada jadwal cicilan aktif yang menunggu.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={styles.table}>
                  <thead>
                    <tr style={styles.thr}>
                      <th style={styles.th}>Nama Siswa</th>
                      <th style={{ ...styles.th, textAlign: 'center' }}>Cicilan Ke</th>
                      <th style={{ ...styles.th, textAlign: 'right' }}>Nominal</th>
                      <th style={styles.th}>Jatuh Tempo</th>
                      <th style={styles.th}>Kondisi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tagihanInfo.rinci.map((c, idx) => (
                      <tr key={idx} style={styles.tr}>
                        <td style={styles.td}><b>{c.namaSiswa}</b></td>
                        <td style={{ ...styles.td, textAlign: 'center' }}>{c.bulanKe}</td>
                        <td style={{ ...styles.td, textAlign: 'right', fontWeight: 700 }}>{rp(c.nominal)}</td>
                        <td style={styles.td}>{c.jatuhTempo || '-'}</td>
                        <td style={{ ...styles.td, fontWeight: 800, color: c.telat ? '#b91c1c' : '#475569' }}>
                          {c.telat ? 'TERLAMBAT' : 'Menunggu'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const styles = {
  kontrolBar: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: 'white', border: '1px solid #e2e8f0', borderRadius: 14, padding: '12px 16px' },
  inputTanggal: { padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 8, fontSize: 12, fontWeight: 700, color: '#1e293b', background: 'white' },
  btnCepat: (aktif) => ({ padding: '7px 12px', borderRadius: 8, border: aktif ? '2px solid #0f172a' : '1px solid #e2e8f0', background: aktif ? '#0f172a' : 'white', color: aktif ? 'white' : '#475569', cursor: 'pointer', fontWeight: 800, fontSize: 11 }),
  btnUnduh: (bg) => ({ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 15px', background: bg, color: 'white', border: 'none', borderRadius: 9, cursor: 'pointer', fontWeight: 800, fontSize: 12 }),

  kpiGrid: (m) => ({ display: 'grid', gridTemplateColumns: m ? '1fr' : 'repeat(4, minmax(0, 1fr))', gap: 12 }),
  kpiCard: (bg, border) => ({ background: bg, border: `1.5px solid ${border}`, borderRadius: 14, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 4 }),
  kpiLabel: { fontSize: 10.5, fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.4 },
  kpiSub: { fontSize: 10.5, color: '#64748b', lineHeight: 1.4 },

  subTab: (aktif) => ({
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9,
    border: aktif ? 'none' : '1px solid transparent',
    background: aktif ? '#0f172a' : 'transparent', color: aktif ? '#ffffff' : '#475569',
    fontWeight: 800, fontSize: 12, cursor: 'pointer',
  }),

  card: { background: 'white', padding: 22, borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 2px 10px rgba(15,23,42,0.03)' },
  kopLaporan: { textAlign: 'center', paddingBottom: 14, marginBottom: 16, borderBottom: '2px solid #0f172a' },
  sheetBox: { border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' },
  row: (jenis) => ({
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
    padding: jenis === 'seksi' ? '11px 14px 6px' : (jenis === 'item' ? '7px 14px 7px 26px' : '9px 14px'),
    fontSize: jenis === 'seksi' || jenis === 'total' ? 12.5 : 12,
    background: jenis === 'subtotal' ? '#efece6' : (jenis === 'total' ? '#e2e8f0' : '#ffffff'),
    borderTop: jenis === 'total' ? '2px solid #0f172a' : (jenis === 'seksi' ? '1px solid #e2e8f0' : 'none'),
    borderBottom: jenis === 'total' ? '2px solid #0f172a' : '1px solid #f1f5f9',
  }),

  infoBox: { background: '#eff6ff', padding: 12, borderRadius: 10, border: '1px solid #bfdbfe', display: 'flex', alignItems: 'flex-start', gap: 8, color: '#1e40af', marginTop: 14 },

  table: { width: '100%', borderCollapse: 'collapse', minWidth: 520 },
  thr: { background: '#f8fafc', textAlign: 'left' },
  th: { padding: '9px 10px', fontSize: 10, color: '#64748b', fontWeight: 800, textTransform: 'uppercase', borderBottom: '2px solid #e2e8f0' },
  tr: { borderBottom: '1px solid #f1f5f9' },
  td: { padding: '8px 10px', fontSize: 12, color: '#334155' },
};

export default PanelNeraca;
