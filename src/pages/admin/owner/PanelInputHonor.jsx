// src/pages/admin/owner/PanelInputHonor.jsx
// ============================================================
// HONOR TENTOR, GAJI KOLEKTIF (1 TRANSFER BANK VIA SEABANK), & INPUT OWNER
// Dirancang sesuai alur nyata Owner Bimbel Gemilang:
//   1. Bayar Gaji Kolektif (1 Transfer BSI/BCA → Perantara Seabank):
//      - Pilih tentor (checkbox) + opsional Gaji Admin (Rp 1.000.000)
//      - Pilih sumber rekening eksplisit (🟢 BSI / 🔵 BCA / Tunai),
//        tanggal transfer riil, bank perantara (Seabank), no. ref mutasi,
//        biaya admin transfer (0 / 2.500 / 6.500), dan foto bukti struk.
//      - Mencatat TEPAT 1 mutasi pengeluaran pokok di `finance_logs`
//        (agar 1-to-1 sama dengan 1 baris e-Statement BSI!), lengkap dengan
//        `rincianGaji` per tentor & admin untuk jejak audit, plus 1 baris
//        biaya admin bank (bila >0), DAN menandai seluruh sesi `teacher_logs`
//        menjadi LUNAS dalam satu writeBatch atomik.
//   2. Bayar Satuan (per tentor) lewat modal konfirmasi lengkap (bank, tanggal,
//      perantara, biaya admin) — tidak lagi asal klik langsung terpotong.
//   3. Audit Trail: Riwayat transfer gaji bulan terpilih dengan rincian per
//      penerima yang bisa dibuka kapan saja.
// ============================================================
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { db } from '../../../firebase';
import {
  collection, addDoc, doc, writeBatch, serverTimestamp,
} from 'firebase/firestore';
import {
  Crown, Save, Users, Wallet, Download, CheckCircle2, Loader2,
  Receipt as ReceiptIcon, Building2, ShieldCheck, Calendar,
  ChevronDown, ChevronUp, ExternalLink, Send, X,
} from 'lucide-react';
import { uploadElearningFile } from '../../../services/uploadService';
import { KANAL, LABEL_KANAL_PENDEK, REKENING_BANK } from '../../../utils/kanalUang';
import {
  ambilNomorKwitansiBerikutnya, cetakKwitansi, rp,
} from '../../../utils/kwitansi';
import {
  tanggalLokalHariIni, namaBulanDariKey, keyBulanIni,
  STATUS_SESI_VALID,
  deteksiKejanggalanSesi, deteksiTumpangTindih, LABEL_KEJANGGALAN,
} from './keuanganOwnerUtils';
import InputRupiah from '../../../components/InputRupiah';

const KATEGORI_MASUK = ['Penjualan Modul/Buku', 'Penjualan Seragam', 'Kantin/Snack', 'Hibah/Donasi', 'Suntikan Modal Owner', 'Lainnya'];
const KATEGORI_KELUAR = ['Gaji Guru/Staf', 'Gaji Admin', 'Gaji Owner (Prive)', 'Listrik & Air', 'Sewa Tempat', 'ATK & Perlengkapan', 'Internet/WiFi', 'Marketing/Iklan', 'Konsumsi', 'Biaya Admin Bank / Transfer', 'Maintenance/Service', 'Pembelian Aset', 'Lainnya'];

const SUMBER_DANA_OPSI = [
  { id: 'BSI', label: '🟢 Bank BSI — Utama Bimbel (7373265521)', kanal: KANAL.BANK, rekeningBank: REKENING_BANK.BSI, method: 'Transfer' },
  { id: 'BCA', label: '🔵 Bank BCA — Operasional/Pribadi (8620553205)', kanal: KANAL.BANK, rekeningBank: REKENING_BANK.BCA, method: 'Transfer' },
  { id: 'KAS_ADMIN', label: '💵 Kas Tunai Brankas Admin', kanal: KANAL.KAS_ADMIN, rekeningBank: '', method: 'Tunai' },
  { id: 'KAS_OWNER', label: '🏠 Kas Tunai Owner', kanal: KANAL.KAS_OWNER, rekeningBank: '', method: 'Tunai' },
];

const infoSumber = (id) => SUMBER_DANA_OPSI.find((x) => x.id === id) || SUMBER_DANA_OPSI[0];

const methodDariKanal = (kanal) => (kanal === KANAL.BANK ? 'Transfer' : 'Tunai');

const PanelInputHonor = ({ logs = [], teacherLogs = [], rp: rpProp, isMobile = false }) => {
  const rpFmt = rpProp || rp;
  const [subTab, setSubTab] = useState('honor'); // 'honor' | 'input'

  return (
    <div>
      <div style={styles.subTabRow}>
        <button type="button" onClick={() => setSubTab('honor')} style={styles.subTab(subTab === 'honor')}>
          <Users size={14} /> Pembayaran Gaji &amp; Honor
        </button>
        <button type="button" onClick={() => setSubTab('input')} style={styles.subTab(subTab === 'input')}>
          <Wallet size={14} /> Input Transaksi Owner
        </button>
      </div>
      {subTab === 'honor' && <BagianHonor logs={logs} teacherLogs={teacherLogs} rpFmt={rpFmt} isMobile={isMobile} />}
      {subTab === 'input' && <BagianInput rpFmt={rpFmt} />}
    </div>
  );
};

// ============================================================
// A. INPUT TRANSAKSI OWNER
// ============================================================
const BagianInput = ({ rpFmt }) => {
  const [form, setForm] = useState({
    type: 'Pengeluaran',
    date: tanggalLokalHariIni(),
    category: '',
    amount: '',
    kanal: KANAL.BANK,
    rekeningBank: REKENING_BANK.BSI,
    namaSiswa: '',
    note: '',
    refTransfer: '',
    adaBiayaAdmin: false,
    biayaAdmin: '2500',
    mintaKwitansi: false,
  });
  const [buktiFile, setBuktiFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState(null);

  const update = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const kategori = form.type === 'Pemasukan' ? KATEGORI_MASUK : KATEGORI_KELUAR;
  const method = methodDariKanal(form.kanal);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nominal = parseInt(form.amount, 10) || 0;
    if (nominal <= 0) return setPesan('⚠️ Nominal harus diisi!');
    if (!form.category) return setPesan('⚠️ Pilih kategori!');
    if (!form.date) return setPesan('⚠️ Tanggal harus diisi!');
    if (form.kanal === KANAL.BANK && form.type === 'Pemasukan' && !form.refTransfer.trim() && !buktiFile) {
      return setPesan('⛔ Pemasukan via bank wajib diisi nomor referensi ATAU upload foto struk (buat rekonsiliasi).');
    }

    setBusy(true);
    setPesan(null);
    try {
      let buktiUrl = '';
      if (buktiFile) {
        const hasil = await uploadElearningFile(buktiFile, `bukti_transfer/${form.date.replace(/-/g, '')}`);
        if (hasil?.success && hasil.downloadURL) buktiUrl = hasil.downloadURL;
        else throw new Error('Upload bukti gagal: ' + (hasil?.error || 'tidak ada URL'));
      }

      let noKwitansi = '';
      if (form.type === 'Pemasukan' && form.mintaKwitansi) {
        noKwitansi = await ambilNomorKwitansiBerikutnya(new Date(`${form.date}T00:00:00`));
      }

      const dataLog = {
        type: form.type,
        date: form.date,
        category: form.category,
        amount: nominal,
        method,
        kanal: form.kanal,
        rekeningBank: form.kanal === KANAL.BANK ? (form.rekeningBank || REKENING_BANK.BSI) : '',
        note: form.note.trim() || `${form.category} (input owner)`,
        namaSiswa: form.namaSiswa.trim(),
        studentId: '',
        refTransfer: form.refTransfer.trim(),
        buktiUrl,
        noKwitansi,
        statusAudit: 'cocok',
        statusRekonsiliasi: 'verified',
        dicatatOleh: 'owner',
        createdAt: serverTimestamp(),
      };
      const feeAngka = (form.kanal === KANAL.BANK && form.type === 'Pengeluaran' && form.adaBiayaAdmin && form.category !== 'Biaya Admin Bank / Transfer')
        ? (parseInt(form.biayaAdmin, 10) || 0)
        : 0;

      if (feeAngka > 0) {
        const batch = writeBatch(db);
        const mainRef = doc(collection(db, 'finance_logs'));
        batch.set(mainRef, { ...dataLog, biayaAdminTransfer: feeAngka });
        const feeRef = doc(collection(db, 'finance_logs'));
        batch.set(feeRef, {
          type: 'Pengeluaran',
          date: form.date,
          category: 'Biaya Admin Bank / Transfer',
          amount: feeAngka,
          method: 'Transfer',
          kanal: KANAL.BANK,
          rekeningBank: form.rekeningBank || REKENING_BANK.BSI,
          refTransfer: form.refTransfer.trim(),
          note: `Biaya Admin Transfer — ${form.note.trim() || form.category}`,
          idPembayaranInduk: mainRef.id,
          statusAudit: 'cocok',
          statusRekonsiliasi: 'verified',
          dicatatOleh: 'owner',
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await addDoc(collection(db, 'finance_logs'), dataLog);
      }

      setPesan(`✅ ${form.type} ${rpFmt(nominal)}${feeAngka > 0 ? ` + Admin Bank ${rpFmt(feeAngka)}` : ''} tercatat di ${form.kanal === KANAL.BANK ? `Bank ${form.rekeningBank || 'BSI'}` : LABEL_KANAL_PENDEK[form.kanal]}.`);
      const dataCetak = noKwitansi
        ? { nomor: noKwitansi, tanggal: form.date, diterimaDari: form.namaSiswa || 'Pembayaran Umum', jumlah: nominal, keperluan: form.note || form.category, metode: method, refTransfer: form.refTransfer, penandaTangan: 'Owner' }
        : null;
      setForm((p) => ({ ...p, amount: '', note: '', category: '', namaSiswa: '', refTransfer: '', adaBiayaAdmin: false, mintaKwitansi: false }));
      setBuktiFile(null);
      if (dataCetak && window.confirm('Kwitansi bernomor sudah dibuat. Cetak sekarang?')) cetakKwitansi(dataCetak);
    } catch (err) {
      setPesan('❌ Gagal menyimpan: ' + err.message);
    }
    setBusy(false);
  };

  return (
    <div style={styles.card}>
      <h3 style={styles.cardTitle}><Crown size={16} color="#b45309" /> Input Transaksi Owner</h3>
      <p style={styles.ket}>
        Catat pengeluaran/pemasukan di luar kas harian admin (sewa, listrik, WiFi, pembelian aset, prive, dll.) lengkap dengan rekening bank dan foto struk bukti transfer.
      </p>

      {pesan && <div style={styles.pesanBox}>{pesan}</div>}

      <form onSubmit={handleSubmit}>
        <div style={styles.grid2}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Jenis</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" onClick={() => update('type', 'Pemasukan')} style={styles.toggle(form.type === 'Pemasukan', '#10b981')}>💰 Pemasukan</button>
              <button type="button" onClick={() => update('type', 'Pengeluaran')} style={styles.toggle(form.type === 'Pengeluaran', '#ef4444')}>📤 Pengeluaran</button>
            </div>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Tanggal Transaksi</label>
            <input type="date" value={form.date} max="2999-12-31" onChange={(e) => update('date', e.target.value)} style={styles.input} required />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Kategori</label>
            <select value={form.category} onChange={(e) => update('category', e.target.value)} style={styles.input}>
              <option value="">-- Pilih Kategori --</option>
              {kategori.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Nominal (Rp)</label>
            <InputRupiah value={form.amount} onChange={(e) => update('amount', e.target.value)} placeholder="Contoh: 500.000" style={{ ...styles.input, fontSize: 16, fontWeight: 800 }} required />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Kanal Uang</label>
            <select value={form.kanal} onChange={(e) => update('kanal', e.target.value)} style={styles.input}>
              <option value={KANAL.BANK}>🏦 Rekening Bank Bimbel (BSI / BCA)</option>
              <option value={KANAL.KAS_OWNER}>🏠 Kas Owner (tunai di tangan owner)</option>
              <option value={KANAL.KAS_ADMIN}>💵 Kas Tunai di Admin (brankas kasir)</option>
            </select>
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Nama Pihak Terkait (opsional)</label>
            <input type="text" value={form.namaSiswa} onChange={(e) => update('namaSiswa', e.target.value)} placeholder="Contoh: PLN / Indihome / Toko ATK" style={styles.input} />
          </div>
        </div>

        <div style={styles.inputGroup}>
          <label style={styles.label}>Keterangan</label>
          <textarea value={form.note} onChange={(e) => update('note', e.target.value)} placeholder="Contoh: Bayar token listrik & WiFi Desember" style={{ ...styles.input, height: 60, resize: 'vertical' }} />
        </div>

        {form.kanal === KANAL.BANK && (
          <div style={styles.buktiBox}>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Rekening Bank</label>
              <select value={form.rekeningBank || REKENING_BANK.BSI} onChange={(e) => update('rekeningBank', e.target.value)} style={styles.input}>
                <option value="BSI">🟢 BSI — Rekening Utama Bimbel (7373265521)</option>
                <option value="BCA">🔵 BCA — Rekening Operasional/Pribadi (8620553205)</option>
              </select>
            </div>
            <div style={styles.grid2}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>No. Referensi / Struk Bank {form.type === 'Pemasukan' && <span style={{ color: '#ef4444' }}>*wajib (jika tanpa foto)</span>}</label>
                <input type="text" value={form.refTransfer} onChange={(e) => update('refTransfer', e.target.value)} placeholder="Contoh: FT26365..." style={styles.input} />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Foto Struk / Bukti Transfer</label>
                <input type="file" accept="image/*" onChange={(e) => setBuktiFile(e.target.files?.[0] || null)} style={{ ...styles.input, padding: 8, background: 'white' }} />
              </div>
            </div>
            {form.type === 'Pengeluaran' && form.category !== 'Biaya Admin Bank / Transfer' && (
              <div style={{ borderTop: '1px dashed #93c5fd', paddingTop: 10, paddingBottom: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#1e3a8a' }}>💳 Apakah ada biaya admin transfer?</span>
                <div style={{ display: 'inline-flex', background: '#dbeafe', borderRadius: 8, padding: 2, gap: 2 }}>
                  <button type="button" onClick={() => update('adaBiayaAdmin', false)} style={{ border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 11, fontWeight: 800, cursor: 'pointer', background: !form.adaBiayaAdmin ? '#fff' : 'transparent', color: !form.adaBiayaAdmin ? '#0f172a' : '#475569' }}>
                    Tidak (Rp 0)
                  </button>
                  <button type="button" onClick={() => update('adaBiayaAdmin', true)} style={{ border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 11, fontWeight: 800, cursor: 'pointer', background: form.adaBiayaAdmin ? '#d97706' : 'transparent', color: form.adaBiayaAdmin ? '#fff' : '#475569' }}>
                    Ya, Ada Biaya Admin
                  </button>
                </div>
                {form.adaBiayaAdmin && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {[{ v: '2500', l: '2.500 (BI-FAST)' }, { v: '6500', l: '6.500 (Online)' }].map((o) => (
                      <button key={o.v} type="button" onClick={() => update('biayaAdmin', o.v)} style={{ padding: '4px 9px', borderRadius: 6, fontSize: 11, fontWeight: 800, cursor: 'pointer', border: form.biayaAdmin === o.v ? '1.5px solid #d97706' : '1px solid #cbd5e1', background: form.biayaAdmin === o.v ? '#fef3c7' : '#fff', color: form.biayaAdmin === o.v ? '#92400e' : '#475569' }}>
                        {o.l}
                      </button>
                    ))}
                    <InputRupiah value={form.biayaAdmin} onChange={(e) => update('biayaAdmin', e.target.value)} style={{ width: 110, padding: '5px 8px', borderRadius: 6, border: '1.5px solid #f59e0b', background: '#fffbeb', fontSize: 12, fontWeight: 800, color: '#92400e' }} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {form.type === 'Pemasukan' && (
          <label style={styles.checkboxRow}>
            <input type="checkbox" checked={form.mintaKwitansi} onChange={(e) => update('mintaKwitansi', e.target.checked)} />
            <ReceiptIcon size={13} color="#7c3aed" /> Buatkan nomor kwitansi resmi (KWT-...) — bisa langsung dicetak
          </label>
        )}

        <button type="submit" disabled={busy} style={styles.btnSubmit(busy)}>
          {busy ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
          {busy ? 'Menyimpan...' : `Simpan ${form.type}`}
        </button>
      </form>
    </div>
  );
};

// ============================================================
// B. REKAP & PEMBAYARAN GAJI KOLEKTIF (1 TRANSFER BANK VIA SEABANK)
// ============================================================
const BagianHonor = ({ logs = [], teacherLogs = [], rpFmt, isMobile = false }) => {
  const [bulan, setBulan] = useState(keyBulanIni());
  const [sumberDana, setSumberDana] = useState('BSI'); // 'BSI' | 'BCA' | 'KAS_ADMIN' | 'KAS_OWNER'
  const [tglTransfer, setTglTransfer] = useState(tanggalLokalHariIni());
  const [perantaraBank, setPerantaraBank] = useState('Seabank — Wildan Bima Prakusya');
  const [refTransfer, setRefTransfer] = useState('');
  const [biayaAdmin, setBiayaAdmin] = useState('2500');
  const [buktiFile, setBuktiFile] = useState(null);

  // Pilihan tentor & opsional Gaji Admin untuk 1 transfer kolektif
  const [terpilihMap, setTerpilihMap] = useState({});
  const [ikutGajiAdmin, setIkutGajiAdmin] = useState(false);
  const [nominalAdmin, setNominalAdmin] = useState('1000000');
  const [namaAdmin, setNamaAdmin] = useState('Admin Bimbel');

  // State eksekusi & modal bayar satuan
  const [busyBatch, setBusyBatch] = useState(false);
  const [modalSatuan, setModalSatuan] = useState(null); // guru obj atau null
  const [riwayatTerbuka, setRiwayatTerbuka] = useState({});

  const hariIni = tanggalLokalHariIni();
  const tumpang = useMemo(() => deteksiTumpangTindih(teacherLogs), [teacherLogs]);
  const benderaOf = useCallback((t) => {
    const b = deteksiKejanggalanSesi(t, hariIni);
    if (tumpang.has(t.id)) b.push('TUMPANG_TINDIH');
    return b;
  }, [hariIni, tumpang]);

  // Cek apakah Gaji Admin bulan terpilih sudah tercatat (untuk cegah bayar admin 2x)
  const gajiAdminBulanIni = useMemo(() => {
    return logs.filter((l) => {
      if (l.type !== 'Pengeluaran') return false;
      const cocokBulan = String(l.periodeHonor || '') === bulan || String(l.date || '').startsWith(bulan);
      if (!cocokBulan) return false;
      const kat = String(l.category || '').toLowerCase();
      return kat.includes('gaji admin') || l.includesGajiAdmin === true;
    });
  }, [logs, bulan]);

  const sudahBayarAdminBulanIni = gajiAdminBulanIni.length > 0;

  // Riwayat pembayaran gaji bulan terpilih (termasuk rincianGaji)
  const riwayatGajiBulanIni = useMemo(() => {
    return logs
      .filter((l) => {
        if (l.type !== 'Pengeluaran') return false;
        const kat = String(l.category || '').toLowerCase();
        const isGaji = kat.includes('gaji guru') || kat.includes('gaji admin') || kat.includes('tentor') || (Array.isArray(l.rincianGaji) && l.rincianGaji.length > 0);
        if (!isGaji) return false;
        return String(l.periodeHonor || '') === bulan || String(l.date || '').startsWith(bulan);
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [logs, bulan]);

  // Rekap per guru untuk bulan terpilih
  const rekap = useMemo(() => {
    const map = new Map();
    for (const t of teacherLogs) {
      if ((t.tanggal || '').slice(0, 7) !== bulan) continue;
      const key = t.teacherId || t.namaGuru;
      if (!map.has(key)) {
        map.set(key, {
          key,
          teacherId: t.teacherId || '',
          namaGuru: t.namaGuru,
          sesi: 0,
          total: 0,
          sesiBelum: 0,
          totalBelum: 0,
          logBelum: [],
          sesiTunggu: 0,
          totalTunggu: 0,
          bendera: [],
        });
      }
      const r = map.get(key);
      r.sesi += 1;
      r.total += t.nominal;
      if (t.statusDibayar !== 'Lunas') {
        if (t.status === STATUS_SESI_VALID) {
          r.sesiBelum += 1;
          r.totalBelum += t.nominal;
          r.logBelum.push(t);
          const b = benderaOf(t);
          if (b.length) r.bendera.push({ id: t.id, tanggal: t.tanggal, flags: b });
        } else {
          r.sesiTunggu += 1;
          r.totalTunggu += t.nominal;
        }
      }
    }
    return [...map.values()].sort((a, b) => b.totalBelum - a.totalBelum || b.total - a.total);
  }, [teacherLogs, bulan, benderaOf]);

  // Otomatis centang semua tentor yang Siap Dibayar saat bulan/rekap berubah
  useEffect(() => {
    const next = {};
    rekap.forEach((r) => {
      if (r.totalBelum > 0) next[r.key] = true;
    });
    setTerpilihMap(next);
    setIkutGajiAdmin(!sudahBayarAdminBulanIni);
  }, [bulan, rekap.length, sudahBayarAdminBulanIni]);

  const guruSiapList = useMemo(() => rekap.filter((r) => r.totalBelum > 0), [rekap]);
  const guruTerpilih = useMemo(() => guruSiapList.filter((r) => terpilihMap[r.key]), [guruSiapList, terpilihMap]);

  const totalSesi = rekap.reduce((s, r) => s + r.sesi, 0);
  const totalHonor = rekap.reduce((s, r) => s + r.total, 0);
  const totalBelum = rekap.reduce((s, r) => s + r.totalBelum, 0);
  const totalTunggu = rekap.reduce((s, r) => s + r.sesiTunggu, 0);

  const subtotalTentorTerpilih = guruTerpilih.reduce((s, r) => s + r.totalBelum, 0);
  const totalSesiTerpilih = guruTerpilih.reduce((s, r) => s + r.sesiBelum, 0);
  const angkaAdmin = ikutGajiAdmin ? (parseInt(nominalAdmin, 10) || 0) : 0;
  const totalTransferPokok = subtotalTentorTerpilih + angkaAdmin;
  const sumberAktif = infoSumber(sumberDana);
  const angkaBiayaAdmin = sumberAktif.kanal === KANAL.BANK ? (parseInt(biayaAdmin, 10) || 0) : 0;
  const totalPotongRekening = totalTransferPokok + angkaBiayaAdmin;

  const analisis = useMemo(() => {
    const sesiBulan = teacherLogs.filter((t) => (t.tanggal || '').slice(0, 7) === bulan);
    const valid = sesiBulan.filter((t) => t.status === STATUS_SESI_VALID);
    return {
      sesi: sesiBulan.length,
      valid: valid.length,
      menunggu: sesiBulan.length - valid.length,
      jam: sesiBulan.reduce((s, t) => s + (Number(t.durasiJam) || 0), 0),
      siswa: sesiBulan.reduce((s, t) => s + (Number(t.siswaHadir) || 0), 0),
      guru: new Set(sesiBulan.map((t) => t.teacherId || t.namaGuru)).size,
      berbendera: sesiBulan.filter((t) => benderaOf(t).length > 0).length,
    };
  }, [teacherLogs, bulan, benderaOf]);

  const [utangSiap, utangTunggu] = useMemo(() => {
    let siap = 0; let tunggu = 0;
    for (const t of teacherLogs) {
      if (t.statusDibayar === 'Lunas') continue;
      if (t.status === STATUS_SESI_VALID) siap += t.nominal || 0;
      else tunggu += t.nominal || 0;
    }
    return [siap, tunggu];
  }, [teacherLogs]);

  const toggleGuru = (key) => setTerpilihMap((prev) => ({ ...prev, [key]: !prev[key] }));
  const pilihSemuaGuru = (val) => {
    const next = {};
    guruSiapList.forEach((r) => { next[r.key] = val; });
    setTerpilihMap(next);
  };

  // EKSEKUSI 1: PEMBAYARAN GAJI KOLEKTIF (1 TRANSFER BANK VIA SEABANK + RINCIAN PER PENERIMA)
  const handleBayarKolektif = async () => {
    if (totalTransferPokok <= 0) {
      alert('⚠️ Pilih minimal 1 tentor atau centang Gaji Admin terlebih dahulu.');
      return;
    }
    if (!tglTransfer) {
      alert('⚠️ Tanggal transfer wajib diisi!');
      return;
    }

    const rincianGaji = [
      ...guruTerpilih.map((r) => ({
        nama: r.namaGuru,
        peran: 'Tentor',
        sesi: r.sesiBelum,
        nominal: r.totalBelum,
        teacherId: r.teacherId || '',
      })),
      ...(ikutGajiAdmin && angkaAdmin > 0 ? [{
        nama: namaAdmin.trim() || 'Admin Bimbel',
        peran: 'Admin',
        sesi: 0,
        nominal: angkaAdmin,
        teacherId: '',
      }] : []),
    ];

    const jmlBendera = guruTerpilih.reduce((s, r) => s + r.bendera.length, 0);
    const teksRincian = rincianGaji
      .map((x, idx) => `  ${idx + 1}. ${x.nama} (${x.peran}${x.sesi ? ` · ${x.sesi} sesi` : ''}): ${rpFmt(x.nominal)}`)
      .join('\n');

    const konfirmasi = window.confirm(
      `KONFIRMASI TRANSFER GAJI KOLEKTIF — ${namaBulanDariKey(bulan)}\n\n` +
      `• Tanggal Transfer : ${tglTransfer}\n` +
      `• Sumber Rekening  : ${sumberAktif.label}\n` +
      `${sumberAktif.kanal === KANAL.BANK && perantaraBank.trim() ? `• Via Perantara    : ${perantaraBank.trim()}\n` : ''}` +
      `${refTransfer.trim() ? `• No. Referensi    : ${refTransfer.trim()}\n` : ''}` +
      `\nRINCIAN PENERIMA (${rincianGaji.length} orang):\n${teksRincian}\n\n` +
      `• Total Transfer Pokok : ${rpFmt(totalTransferPokok)} (dicatat 1 mutasi agar cocok e-Statement)\n` +
      `${angkaBiayaAdmin > 0 ? `• Biaya Admin Bank     : ${rpFmt(angkaBiayaAdmin)} (dicatat terpisah)\n` : ''}` +
      `• Total Potong Saldo   : ${rpFmt(totalPotongRekening)}\n` +
      `${jmlBendera > 0 ? `\n⚠️ Catatan: terdapat ${jmlBendera} sesi berbendera kejanggalan pada tentor terpilih.\n` : ''}` +
      `\nSeluruh ${totalSesiTerpilih} sesi tentor terpilih akan otomatis ditandai LUNAS. Lanjutkan?`
    );
    if (!konfirmasi) return;

    setBusyBatch(true);
    try {
      let buktiUrl = '';
      if (buktiFile) {
        const resUpload = await uploadElearningFile(buktiFile, `bukti_gaji/${tglTransfer.replace(/-/g, '')}`);
        if (resUpload?.success && resUpload.downloadURL) buktiUrl = resUpload.downloadURL;
        else throw new Error('Upload bukti transfer gagal: ' + (resUpload?.error || 'tidak ada URL'));
      }

      const batch = writeBatch(db);
      const logRef = doc(collection(db, 'finance_logs'));

      const bagianTeks = [];
      if (guruTerpilih.length > 0) bagianTeks.push(`${guruTerpilih.length} tentor ${rpFmt(subtotalTentorTerpilih)}`);
      if (ikutGajiAdmin && angkaAdmin > 0) bagianTeks.push(`Admin ${rpFmt(angkaAdmin)}`);

      const kategoriUtama = (guruTerpilih.length > 0 && ikutGajiAdmin && angkaAdmin > 0)
        ? 'Gaji Guru & Admin (Kolektif)'
        : (guruTerpilih.length > 0 ? 'Gaji Guru/Staf' : 'Gaji Admin');

      const viaTeks = sumberAktif.kanal === KANAL.BANK && perantaraBank.trim()
        ? ` via ${perantaraBank.trim()}`
        : '';

      batch.set(logRef, {
        type: 'Pengeluaran',
        date: tglTransfer,
        category: kategoriUtama,
        amount: totalTransferPokok,
        method: sumberAktif.method,
        kanal: sumberAktif.kanal,
        rekeningBank: sumberAktif.rekeningBank,
        perantaraBank: sumberAktif.kanal === KANAL.BANK ? perantaraBank.trim() : '',
        refTransfer: refTransfer.trim() || (perantaraBank.trim() ? `Transfer Gaji via ${perantaraBank.trim()}` : ''),
        buktiUrl,
        note: `Transfer Gaji ${namaBulanDariKey(bulan)}${viaTeks} (${bagianTeks.join(' + ')})`,
        rincianGaji,
        includesGajiAdmin: Boolean(ikutGajiAdmin && angkaAdmin > 0),
        totalHonorTentor: subtotalTentorTerpilih,
        nominalGajiAdmin: angkaAdmin,
        biayaAdminTransfer: angkaBiayaAdmin,
        periodeHonor: bulan,
        statusAudit: 'cocok',
        statusRekonsiliasi: 'verified',
        dicatatOleh: 'owner',
        createdAt: serverTimestamp(),
      });

      // Catat biaya admin transfer bank sebagai baris terpisah (cocok e-Statement BSI/BCA!)
      if (angkaBiayaAdmin > 0 && sumberAktif.kanal === KANAL.BANK) {
        const feeRef = doc(collection(db, 'finance_logs'));
        batch.set(feeRef, {
          type: 'Pengeluaran',
          date: tglTransfer,
          category: 'Biaya Admin Bank / Transfer',
          amount: angkaBiayaAdmin,
          method: 'Transfer',
          kanal: KANAL.BANK,
          rekeningBank: sumberAktif.rekeningBank,
          refTransfer: refTransfer.trim() || `Admin Transfer Gaji ${namaBulanDariKey(bulan)}`,
          note: `Biaya Admin Transfer Gaji ${namaBulanDariKey(bulan)}${viaTeks}`,
          idPembayaranInduk: logRef.id,
          periodeHonor: bulan,
          statusAudit: 'cocok',
          statusRekonsiliasi: 'verified',
          dicatatOleh: 'owner',
          createdAt: serverTimestamp(),
        });
      }

      // Tandai seluruh sesi tentor terpilih menjadi LUNAS + tautkan ke idPembayaran
      for (const r of guruTerpilih) {
        for (const t of r.logBelum) {
          if (!t.id) continue;
          batch.update(doc(db, 'teacher_logs', t.id), {
            statusDibayar: 'Lunas',
            tanggalDibayar: tglTransfer,
            idPembayaran: logRef.id,
          });
        }
      }

      await batch.commit();
      setRefTransfer('');
      setBuktiFile(null);
      alert(
        `✅ Berhasil! 1 mutasi Transfer Gaji Kolektif sebesar ${rpFmt(totalTransferPokok)}` +
        `${angkaBiayaAdmin > 0 ? ` (+ admin bank ${rpFmt(angkaBiayaAdmin)})` : ''} tercatat di ${sumberAktif.rekeningBank || sumberAktif.label}.\n` +
        `Rincian ${rincianGaji.length} penerima tersimpan rapi & ${totalSesiTerpilih} sesi tentor otomatis LUNAS.`
      );
    } catch (e) {
      alert('❌ Gagal menyimpan pembayaran gaji kolektif: ' + e.message);
    } finally {
      setBusyBatch(false);
    }
  };

  // EKSEKUSI 2: BAYAR SATUAN PER 1 TENTOR (LEWAT MODAL KONFIRMASI BANK + TANGGAL + BIAYA ADMIN)
  const handleSimpanBayarSatuan = async () => {
    if (!modalSatuan) return;
    const { guru, sumberId, tanggal, ref, fee, catatan } = modalSatuan;
    const src = infoSumber(sumberId);
    const feeAngka = src.kanal === KANAL.BANK ? (parseInt(fee, 10) || 0) : 0;

    setBusyBatch(true);
    try {
      const batch = writeBatch(db);
      const logRef = doc(collection(db, 'finance_logs'));
      batch.set(logRef, {
        type: 'Pengeluaran',
        date: tanggal,
        category: 'Gaji Guru/Staf',
        amount: guru.totalBelum,
        method: src.method,
        kanal: src.kanal,
        rekeningBank: src.rekeningBank,
        refTransfer: ref.trim(),
        note: catatan.trim() || `Honor ${guru.namaGuru} - ${namaBulanDariKey(bulan)} (${guru.sesiBelum} sesi)`,
        rincianGaji: [{ nama: guru.namaGuru, peran: 'Tentor', sesi: guru.sesiBelum, nominal: guru.totalBelum, teacherId: guru.teacherId || '' }],
        totalHonorTentor: guru.totalBelum,
        nominalGajiAdmin: 0,
        biayaAdminTransfer: feeAngka,
        teacherId: guru.teacherId || '',
        periodeHonor: bulan,
        statusAudit: 'cocok',
        statusRekonsiliasi: 'verified',
        dicatatOleh: 'owner',
        createdAt: serverTimestamp(),
      });

      if (feeAngka > 0 && src.kanal === KANAL.BANK) {
        const feeRef = doc(collection(db, 'finance_logs'));
        batch.set(feeRef, {
          type: 'Pengeluaran',
          date: tanggal,
          category: 'Biaya Admin Bank / Transfer',
          amount: feeAngka,
          method: 'Transfer',
          kanal: KANAL.BANK,
          rekeningBank: src.rekeningBank,
          refTransfer: ref.trim(),
          note: `Biaya Admin Transfer Honor ${guru.namaGuru} (${namaBulanDariKey(bulan)})`,
          idPembayaranInduk: logRef.id,
          periodeHonor: bulan,
          statusAudit: 'cocok',
          statusRekonsiliasi: 'verified',
          dicatatOleh: 'owner',
          createdAt: serverTimestamp(),
        });
      }

      for (const t of guru.logBelum) {
        if (!t.id) continue;
        batch.update(doc(db, 'teacher_logs', t.id), {
          statusDibayar: 'Lunas',
          tanggalDibayar: tanggal,
          idPembayaran: logRef.id,
        });
      }
      await batch.commit();
      setModalSatuan(null);
      alert(`✅ Honor ${guru.namaGuru} (${rpFmt(guru.totalBelum)}) berhasil dicatat dari ${src.rekeningBank || src.label} & ${guru.sesiBelum} sesi ditandai LUNAS.`);
    } catch (e) {
      alert('❌ Gagal mencatat honor: ' + e.message);
    } finally {
      setBusyBatch(false);
    }
  };

  const unduhCSV = () => {
    const baris = [['Nama Guru', 'Jumlah Sesi', 'Total Honor', 'Siap Dibayar (sesi)', 'Nominal Siap (Rp)', 'Menunggu Validasi Admin (sesi)', 'Nominal Menunggu (Rp)']];
    for (const r of rekap) baris.push([r.namaGuru, r.sesi, r.total, r.sesiBelum, r.totalBelum, r.sesiTunggu, r.totalTunggu]);
    baris.push([]);
    baris.push(['TOTAL', totalSesi, totalHonor, '', totalBelum]);
    const csv = baris.map((b) => b.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `rekap-honor-${bulan}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div>
      {/* ===== KARTU RINGKASAN KEWAJIBAN ===== */}
      <div style={styles.heroGrid(isMobile)}>
        <div style={styles.heroCard('#1e3a8a')}>
          <Users size={18} color="rgba(255,255,255,0.75)" />
          <span style={styles.heroLabel}>Total Honor Tentor — {namaBulanDariKey(bulan)}</span>
          <h2 style={styles.heroValue}>{rpFmt(totalHonor)}</h2>
          <p style={styles.heroNote}>
            Dari {totalSesi} sesi mengajar ({analisis.guru} tentor · {analisis.valid} sesi sudah divalidasi admin).
          </p>
        </div>
        <div style={styles.heroCard(totalBelum > 0 ? '#991b1b' : '#065f46')}>
          <Wallet size={18} color="rgba(255,255,255,0.75)" />
          <span style={styles.heroLabel}>Honor {namaBulanDariKey(bulan)} Belum Dibayar</span>
          <h2 style={styles.heroValue}>{rpFmt(totalBelum)}</h2>
          <p style={styles.heroNote}>
            Lintas bulan siap dibayar: <b>{rpFmt(utangSiap)}</b> · menunggu validasi admin: <b>{rpFmt(utangTunggu)}</b>.
          </p>
        </div>
      </div>

      {/* ===== RANGKUMAN OPERASIONAL SESI ===== */}
      <div style={styles.analisisRow}>
        <div style={styles.analisisCard}>
          <div style={styles.analisisAngka}>{analisis.sesi}</div>
          <div style={styles.analisisLabel}>Sesi tercatat</div>
        </div>
        <div style={styles.analisisCard}>
          <div style={{ ...styles.analisisAngka, color: '#16a34a' }}>{analisis.valid}</div>
          <div style={styles.analisisLabel}>Valid admin</div>
        </div>
        <div style={styles.analisisCard}>
          <div style={{ ...styles.analisisAngka, color: analisis.menunggu > 0 ? '#d97706' : '#16a34a' }}>{analisis.menunggu}</div>
          <div style={styles.analisisLabel}>Menunggu admin</div>
        </div>
        <div style={styles.analisisCard}>
          <div style={styles.analisisAngka}>{analisis.guru}</div>
          <div style={styles.analisisLabel}>Tentor aktif</div>
        </div>
        <div style={{ ...styles.analisisCard, borderColor: analisis.berbendera > 0 ? '#fca5a5' : '#e2e8f0' }}>
          <div style={{ ...styles.analisisAngka, color: analisis.berbendera > 0 ? '#dc2626' : '#16a34a' }}>{analisis.berbendera}</div>
          <div style={styles.analisisLabel}>Sesi berbendera</div>
        </div>
      </div>

      {/* ===== KONTROL BULAN & UNDUH CSV ===== */}
      <div style={styles.controlRow}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Calendar size={15} color="#2563eb" />
          <label style={styles.labelInline}>Periode Honor:</label>
          <input type="month" value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} style={styles.inputKecil} />
        </div>
        <button type="button" onClick={unduhCSV} disabled={rekap.length === 0} style={styles.btnCsv(rekap.length === 0)}>
          <Download size={13} /> Unduh Rekap CSV
        </button>
      </div>

      {/* ===== PANEL UTAMA: BAYAR GAJI KOLEKTIF (1 TRANSFER BANK VIA SEABANK) ===== */}
      {(guruSiapList.length > 0 || !sudahBayarAdminBulanIni) && (
        <div style={{
          background: 'linear-gradient(180deg, #f0fdfa 0%, #ffffff 30%)',
          border: '2px solid #5eead4',
          borderRadius: 16,
          padding: isMobile ? 15 : 20,
          marginBottom: 16,
          boxShadow: '0 6px 20px rgba(15, 118, 110, 0.08)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#0f766e', color: '#fff', fontSize: 10.5, fontWeight: 800, padding: '3px 10px', borderRadius: 999, marginBottom: 6 }}>
                <Building2 size={12} /> 1 MUTASI BANK = COCOK e-STATEMENT BSI + RINCIAN PER PENERIMA
              </div>
              <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 900, color: '#0f172a' }}>
                💸 Transfer Gaji Kolektif (via Perantara Seabank / Bank Lain)
              </h3>
              <p style={{ margin: '3px 0 0', fontSize: 11.5, color: '#475569', lineHeight: 1.55 }}>
                Centang tentor di tabel bawah + opsional Gaji Admin, lalu isi detail transfer dari rekening BSI/BCA Anda. Sistem mencatat <b>1 mutasi pokok</b> (cocok persis e-Statement bank), <b>menyimpan rincian per tentor &amp; admin untuk audit</b>, sekaligus menandai semua sesi tentor <b>LUNAS</b>.
              </p>
            </div>
          </div>

          {/* Form Detail Transfer Bank Riil */}
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: 12, marginBottom: 12 }}>
            <div>
              <label style={styles.label}>1. Transfer Dari Rekening Mana?</label>
              <select value={sumberDana} onChange={(e) => setSumberDana(e.target.value)} style={{ ...styles.input, background: '#ffffff', fontWeight: 700, borderColor: '#0d9488' }}>
                {SUMBER_DANA_OPSI.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>

            <div>
              <label style={styles.label}>2. Tanggal Transfer Riil</label>
              <input type="date" value={tglTransfer} onChange={(e) => setTglTransfer(e.target.value)} style={{ ...styles.input, background: '#ffffff', fontWeight: 700 }} />
            </div>

            <div>
              <label style={styles.label}>3. Bank Perantara / Tujuan Transfer</label>
              <input
                type="text"
                value={perantaraBank}
                onChange={(e) => setPerantaraBank(e.target.value)}
                placeholder="Contoh: Seabank — Wildan Bima Prakusya"
                style={{ ...styles.input, background: '#ffffff' }}
              />
            </div>

            <div>
              <label style={styles.label}>4. No. Referensi Mutasi (opsional)</label>
              <input
                type="text"
                value={refTransfer}
                onChange={(e) => setRefTransfer(e.target.value)}
                placeholder="Contoh: FT26365... (dari struk BSI)"
                style={{ ...styles.input, background: '#ffffff' }}
              />
            </div>

            {sumberAktif.kanal === KANAL.BANK && (
              <div>
                <label style={styles.label}>5. Biaya Admin Transfer Bank</label>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {[
                    { val: '0', lbl: 'Rp 0' },
                    { val: '2500', lbl: '2.500' },
                    { val: '6500', lbl: '6.500' },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => setBiayaAdmin(p.val)}
                      style={{
                        padding: '7px 9px', borderRadius: 8, fontSize: 11, fontWeight: 800, cursor: 'pointer',
                        border: biayaAdmin === p.val ? '1.5px solid #0f766e' : '1px solid #cbd5e1',
                        background: biayaAdmin === p.val ? '#ccfbf1' : '#ffffff',
                        color: biayaAdmin === p.val ? '#0f766e' : '#475569',
                      }}
                    >
                      {p.lbl}
                    </button>
                  ))}
                  <InputRupiah
                    value={biayaAdmin}
                    onChange={(e) => setBiayaAdmin(e.target.value)}
                    style={{ ...styles.input, background: '#ffffff', flex: 1, minWidth: 70, padding: '7px 8px', fontSize: 12, fontWeight: 700 }}
                  />
                </div>
              </div>
            )}

            <div>
              <label style={styles.label}>6. Foto Bukti Transfer (opsional)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setBuktiFile(e.target.files?.[0] || null)}
                style={{ ...styles.input, background: '#ffffff', padding: '6px 8px', fontSize: 11.5 }}
              />
            </div>
          </div>

          {/* Opsi Gabungkan Gaji Admin */}
          <div style={{
            background: sudahBayarAdminBulanIni ? '#f0fdf4' : '#fffbeb',
            border: `1px solid ${sudahBayarAdminBulanIni ? '#bbf7d0' : '#fde68a'}`,
            borderRadius: 12, padding: '10px 14px', marginBottom: 14,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 800, color: '#0f172a', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={ikutGajiAdmin}
                onChange={(e) => setIkutGajiAdmin(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: '#0f766e' }}
              />
              <span>💼 Gabungkan Gaji Admin {namaBulanDariKey(bulan)} dalam transfer ini</span>
              {sudahBayarAdminBulanIni && (
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#15803d', background: '#dcfce7', padding: '2px 8px', borderRadius: 999 }}>
                  ✓ Gaji Admin sudah tercatat bulan ini
                </span>
              )}
            </label>
            {ikutGajiAdmin && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={namaAdmin}
                  onChange={(e) => setNamaAdmin(e.target.value)}
                  placeholder="Nama Admin"
                  style={{ ...styles.inputKecil, width: 150, fontWeight: 600 }}
                />
                <InputRupiah
                  value={nominalAdmin}
                  onChange={(e) => setNominalAdmin(e.target.value)}
                  placeholder="1.000.000"
                  style={{ ...styles.inputKecil, width: 135, fontWeight: 800, color: '#0f766e' }}
                />
              </div>
            )}
          </div>

          {/* Ringkasan Total Transfer & Tombol Eksekusi */}
          <div style={{
            background: '#0f172a', color: '#ffffff', borderRadius: 14, padding: '14px 18px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14,
          }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
                  Tentor Terpilih ({guruTerpilih.length} guru · {totalSesiTerpilih} sesi)
                </div>
                <div style={{ fontSize: 16, fontWeight: 900, color: '#38bdf8' }}>{rpFmt(subtotalTentorTerpilih)}</div>
              </div>
              {ikutGajiAdmin && angkaAdmin > 0 && (
                <div>
                  <div style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>+ Gaji Admin</div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#fbbf24' }}>{rpFmt(angkaAdmin)}</div>
                </div>
              )}
              <div style={{ borderLeft: '1px solid rgba(255,255,255,0.2)', paddingLeft: 16 }}>
                <div style={{ fontSize: 10, color: '#5eead4', fontWeight: 800, textTransform: 'uppercase' }}>
                  TOTAL 1× TRANSFER KE {perantaraBank ? perantaraBank.split('—')[0].trim().toUpperCase() : 'PERANTARA'}
                </div>
                <div style={{ fontSize: 22, fontWeight: 900, color: '#34d399', lineHeight: 1.15 }}>
                  {rpFmt(totalTransferPokok)}
                </div>
                {angkaBiayaAdmin > 0 && (
                  <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 2 }}>
                    + Biaya Admin Bank {rpFmt(angkaBiayaAdmin)} → Total potong {sumberAktif.rekeningBank}: <b>{rpFmt(totalPotongRekening)}</b>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={busyBatch || totalTransferPokok <= 0}
              onClick={handleBayarKolektif}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                padding: '12px 18px', borderRadius: 12, border: 'none',
                background: (busyBatch || totalTransferPokok <= 0) ? '#475569' : '#10b981',
                color: '#ffffff', fontSize: 13, fontWeight: 900,
                cursor: (busyBatch || totalTransferPokok <= 0) ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
              }}
            >
              {busyBatch ? <Loader2 size={16} className="spin" /> : <Send size={15} />}
              {busyBatch ? 'Memproses Batch...' : 'Validasi & Catat Transfer Kolektif'}
            </button>
          </div>
        </div>
      )}

      {/* ===== TABEL REKAP PER GURU (DENGAN CHECKBOX PILIH + OPSI BAYAR SATUAN) ===== */}
      <div style={styles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <div>
            <h3 style={styles.cardTitle}>
              <Users size={16} color="#7c3aed" /> Rincian Honor per Tentor — {namaBulanDariKey(bulan)}
            </h3>
            <p style={{ ...styles.ket, marginBottom: 0 }}>
              Centang tentor yang masuk dalam transfer kolektif di atas, atau klik <b>Bayar Satuan</b> jika Anda mentransfer 1 tentor secara terpisah.
            </p>
          </div>
          {guruSiapList.length > 0 && (
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" onClick={() => pilihSemuaGuru(true)} style={{ ...styles.inputKecil, fontSize: 11, cursor: 'pointer' }}>
                ✓ Pilih Semua ({guruSiapList.length})
              </button>
              <button type="button" onClick={() => pilihSemuaGuru(false)} style={{ ...styles.inputKecil, fontSize: 11, cursor: 'pointer', color: '#64748b' }}>
                Kosongkan
              </button>
            </div>
          )}
        </div>

        {rekap.length === 0 ? (
          <p style={{ textAlign: 'center', padding: 30, color: '#94a3b8', fontSize: 12, margin: 0 }}>
            Tidak ada sesi mengajar tercatat di {namaBulanDariKey(bulan)}.
          </p>
        ) : (
          <div style={{ overflowX: 'auto', marginTop: 10 }}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={{ ...styles.th, width: 38, textAlign: 'center' }}>Pilih</th>
                  <th style={styles.th}>Guru</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Sesi</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Total Honor</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Siap Dibayar</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Nominal Siap</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Menunggu</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Bendera</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Bayar Satuan</th>
                </tr>
              </thead>
              <tbody>
                {rekap.map((r) => {
                  const bisaPilih = r.totalBelum > 0;
                  const dipilih = !!terpilihMap[r.key];
                  return (
                    <tr key={r.key} style={{ ...styles.tr, background: dipilih ? '#f0fdfa' : 'white' }}>
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        {bisaPilih ? (
                          <input
                            type="checkbox"
                            checked={dipilih}
                            onChange={() => toggleGuru(r.key)}
                            style={{ width: 16, height: 16, accentColor: '#0f766e', cursor: 'pointer' }}
                          />
                        ) : (
                          <span style={{ color: '#cbd5e1' }}>—</span>
                        )}
                      </td>
                      <td style={{ ...styles.td, fontWeight: 800, color: '#1e293b' }}>{r.namaGuru}</td>
                      <td style={{ ...styles.td, textAlign: 'center' }}>{r.sesi} sesi</td>
                      <td style={{ ...styles.td, textAlign: 'right', fontWeight: 700 }}>{rpFmt(r.total)}</td>
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <span style={styles.badgeSesi(r.sesiBelum)}>{r.sesiBelum} sesi</span>
                      </td>
                      <td style={{ ...styles.td, textAlign: 'right', fontWeight: 800, color: r.totalBelum > 0 ? '#dc2626' : '#16a34a' }}>
                        {rpFmt(r.totalBelum)}
                      </td>
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        {r.sesiTunggu > 0 ? (
                          <span style={styles.badgeTunggu}>{r.sesiTunggu} sesi</span>
                        ) : (
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        {r.bendera.length > 0 ? (
                          <span
                            style={styles.badgeBendera}
                            title={r.bendera.map((x) => `${x.tanggal}: ${x.flags.map((k) => LABEL_KEJANGGALAN[k] || k).join(', ')}`).join('\n')}
                          >
                            ⚑ {r.bendera.length} sesi
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        {r.totalBelum > 0 ? (
                          <button
                            type="button"
                            onClick={() => setModalSatuan({
                              guru: r,
                              sumberId: sumberDana,
                              tanggal: tglTransfer,
                              ref: '',
                              fee: '0',
                              catatan: `Honor ${r.namaGuru} - ${namaBulanDariKey(bulan)} (${r.sesiBelum} sesi)`,
                            })}
                            style={{
                              padding: '5px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                              background: '#ffffff', color: '#334155', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                            }}
                          >
                            Bayar Satuan
                          </button>
                        ) : r.sesiTunggu > 0 ? (
                          <span style={{ fontSize: 10.5, color: '#d97706', fontWeight: 700 }}>⏳ tunggu admin</span>
                        ) : (
                          <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 800 }}>✅ LUNAS</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <td style={{ ...styles.td, fontWeight: 900 }}>TOTAL {rekap.length} GURU</td>
                  <td style={{ ...styles.td, textAlign: 'center', fontWeight: 900 }}>{totalSesi}</td>
                  <td style={{ ...styles.td, textAlign: 'right', fontWeight: 900 }}>{rpFmt(totalHonor)}</td>
                  <td />
                  <td style={{ ...styles.td, textAlign: 'right', fontWeight: 900, color: '#dc2626' }}>{rpFmt(totalBelum)}</td>
                  <td style={{ ...styles.td, textAlign: 'center', fontWeight: 900, color: totalTunggu > 0 ? '#d97706' : '#94a3b8' }}>
                    {totalTunggu > 0 ? `${totalTunggu} sesi` : '—'}
                  </td>
                  <td style={{ ...styles.td, textAlign: 'center', fontWeight: 900, color: '#dc2626' }}>
                    {rekap.reduce((n, r) => n + r.bendera.length, 0) || '—'}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* ===== RIWAYAT & AUDIT TRAIL PEMBAYARAN GAJI BULAN TERPILIH ===== */}
      {riwayatGajiBulanIni.length > 0 && (
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>
            <ShieldCheck size={16} color="#0f766e" /> Jejak Audit Transfer Gaji — {namaBulanDariKey(bulan)} ({riwayatGajiBulanIni.length} Mutasi)
          </h3>
          <p style={styles.ket}>
            Setiap baris mewakili 1 mutasi riil di rekening bank. Klik untuk melihat rincian per tentor &amp; admin saat audit.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {riwayatGajiBulanIni.map((l) => {
              const punyaRincian = Array.isArray(l.rincianGaji) && l.rincianGaji.length > 0;
              const buka = !!riwayatTerbuka[l.id];
              return (
                <div key={l.id} style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: '11px 14px', background: '#f8fafc' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span>{l.date}</span>
                        <span style={{ fontSize: 10.5, padding: '2px 8px', borderRadius: 999, background: l.rekeningBank === 'BCA' ? '#dbeafe' : '#dcfce7', color: l.rekeningBank === 'BCA' ? '#1e40af' : '#166534' }}>
                          {l.rekeningBank ? `Bank ${l.rekeningBank}` : (l.method || 'Transfer')}
                        </span>
                        {l.perantaraBank && (
                          <span style={{ fontSize: 10.5, padding: '2px 8px', borderRadius: 999, background: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4' }}>
                            via {l.perantaraBank}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#475569', marginTop: 3 }}>{l.note}</div>
                      {l.refTransfer && <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>Ref: <b>{l.refTransfer}</b></div>}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 15, fontWeight: 900, color: '#dc2626' }}>−{rpFmt(l.amount)}</div>
                        {l.biayaAdminTransfer > 0 && (
                          <div style={{ fontSize: 10, color: '#64748b' }}>+ admin {rpFmt(l.biayaAdminTransfer)}</div>
                        )}
                      </div>
                      {l.buktiUrl && (
                        <a href={l.buktiUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11, fontWeight: 700, color: '#2563eb', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          Bukti <ExternalLink size={11} />
                        </a>
                      )}
                      {punyaRincian && (
                        <button
                          type="button"
                          onClick={() => setRiwayatTerbuka((p) => ({ ...p, [l.id]: !p[l.id] }))}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 9px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer', color: '#1e3a8a' }}
                        >
                          Rincian ({l.rincianGaji.length}) {buka ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                      )}
                    </div>
                  </div>

                  {punyaRincian && buka && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #cbd5e1', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
                      {l.rincianGaji.map((rc, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 10px', fontSize: 11.5 }}>
                          <span>
                            <b>{rc.nama}</b>{' '}
                            <span style={{ color: '#64748b', fontSize: 10.5 }}>
                              ({rc.peran}{rc.sesi ? ` · ${rc.sesi} sesi` : ''})
                            </span>
                          </span>
                          <b style={{ color: '#0f172a' }}>{rpFmt(rc.nominal)}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===== MODAL BAYAR SATUAN (KONFIRMASI BANK + TANGGAL + BIAYA ADMIN) ===== */}
      {modalSatuan && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ background: '#ffffff', borderRadius: 18, padding: 22, width: '100%', maxWidth: 460, boxShadow: '0 20px 50px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 900, color: '#0f172a' }}>
                Bayar Satuan: {modalSatuan.guru.namaGuru}
              </h3>
              <button type="button" onClick={() => setModalSatuan(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 12px', marginBottom: 12, fontSize: 12.5 }}>
              Nominal Siap Dibayar ({modalSatuan.guru.sesiBelum} sesi): <b style={{ color: '#dc2626', fontSize: 15 }}>{rpFmt(modalSatuan.guru.totalBelum)}</b>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Sumber Rekening / Kas</label>
              <select value={modalSatuan.sumberId} onChange={(e) => setModalSatuan((p) => ({ ...p, sumberId: e.target.value }))} style={styles.input}>
                {SUMBER_DANA_OPSI.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div style={styles.grid2}>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Tanggal Transfer</label>
                <input type="date" value={modalSatuan.tanggal} onChange={(e) => setModalSatuan((p) => ({ ...p, tanggal: e.target.value }))} style={styles.input} />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.label}>Biaya Admin Transfer (Rp)</label>
                <InputRupiah value={modalSatuan.fee} onChange={(e) => setModalSatuan((p) => ({ ...p, fee: e.target.value }))} style={styles.input} />
              </div>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.label}>No. Referensi (opsional)</label>
              <input type="text" value={modalSatuan.ref} onChange={(e) => setModalSatuan((p) => ({ ...p, ref: e.target.value }))} placeholder="Contoh: FT26365..." style={styles.input} />
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Catatan</label>
              <input type="text" value={modalSatuan.catatan} onChange={(e) => setModalSatuan((p) => ({ ...p, catatan: e.target.value }))} style={styles.input} />
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setModalSatuan(null)} style={{ flex: 1, padding: 10, borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                Batal
              </button>
              <button type="button" disabled={busyBatch} onClick={handleSimpanBayarSatuan} style={{ flex: 2, padding: 10, borderRadius: 10, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 800, cursor: busyBatch ? 'wait' : 'pointer' }}>
                {busyBatch ? 'Menyimpan...' : '✅ Konfirmasi & Tandai Lunas'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes spin{to{transform:rotate(360deg)}} .spin{animation:spin 1s linear infinite}`}</style>
    </div>
  );
};

const styles = {
  subTabRow: { display: 'flex', gap: 8, marginBottom: 14 },
  subTab: (aktif) => ({
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 16px', borderRadius: 10,
    border: aktif ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
    background: aktif ? '#eff6ff' : 'white', color: aktif ? '#1d4ed8' : '#64748b',
    fontWeight: 800, fontSize: 12, cursor: 'pointer',
  }),

  card: { background: 'white', padding: 20, borderRadius: 16, boxShadow: '0 2px 10px rgba(0,0,0,0.04)', border: '1px solid #e2e8f0', marginBottom: 14 },
  cardTitle: { margin: '0 0 6px', fontSize: 14.5, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 },
  ket: { fontSize: 11.5, color: '#64748b', margin: '0 0 14px', lineHeight: 1.6, maxWidth: 820 },
  pesanBox: { background: '#1e293b', color: 'white', padding: '10px 14px', borderRadius: 10, fontSize: 12, fontWeight: 700, marginBottom: 12 },
  analisisRow: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 12 },
  analisisCard: { background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, padding: '11px 10px', textAlign: 'center' },
  analisisAngka: { fontSize: 19, fontWeight: 900, color: '#0f172a', lineHeight: 1.1 },
  analisisLabel: { fontSize: 9.5, color: '#64748b', marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 700 },
  badgeBendera: { background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5', borderRadius: 20, padding: '3px 8px', fontSize: 10.5, fontWeight: 800, cursor: 'help' },
  badgeTunggu: { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: 20, padding: '3px 8px', fontSize: 10.5, fontWeight: 800 },

  grid2: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 },
  inputGroup: { marginBottom: 10 },
  label: { display: 'block', fontSize: 11, fontWeight: 800, color: '#475569', marginBottom: 4 },
  labelInline: { fontSize: 11.5, fontWeight: 800, color: '#475569' },
  input: { width: '100%', padding: '9px 11px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, boxSizing: 'border-box', background: '#f8fafc' },
  inputKecil: { padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, background: 'white', fontWeight: 700, color: '#1e293b' },

  toggle: (aktif, warna) => ({
    flex: 1, padding: '9px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5,
    border: aktif ? `2px solid ${warna}` : '1px solid #e2e8f0',
    background: aktif ? `${warna}14` : 'white', color: aktif ? warna : '#64748b', fontWeight: aktif ? 800 : 600,
  }),
  buktiBox: { background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '12px 12px 2px', marginBottom: 10 },
  checkboxRow: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 14, cursor: 'pointer' },
  btnSubmit: (busy) => ({
    width: '100%', padding: 13, background: busy ? '#94a3b8' : '#1e293b', color: 'white', border: 'none',
    borderRadius: 10, fontWeight: 800, fontSize: 13.5, cursor: busy ? 'wait' : 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  }),

  heroGrid: (m) => ({ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: 12, marginBottom: 14 }),
  heroCard: (bg) => ({ background: bg, color: 'white', borderRadius: 16, padding: 18, boxShadow: '0 4px 14px rgba(0,0,0,0.14)' }),
  heroLabel: { display: 'block', fontSize: 10.5, opacity: 0.85, marginTop: 6, textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 800 },
  heroValue: { margin: '6px 0', fontSize: 24, fontWeight: 900 },
  heroNote: { fontSize: 11, opacity: 0.88, margin: 0, lineHeight: 1.55 },

  controlRow: { display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 14px', marginBottom: 14 },
  btnCsv: (disabled) => ({
    marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 13px',
    background: disabled ? '#e2e8f0' : '#065f46', color: disabled ? '#94a3b8' : 'white',
    border: 'none', borderRadius: 8, fontWeight: 800, fontSize: 11.5, cursor: disabled ? 'not-allowed' : 'pointer',
  }),

  table: { width: '100%', borderCollapse: 'collapse', minWidth: 680 },
  th: { padding: '9px 10px', fontSize: 9.5, color: '#64748b', fontWeight: 800, textTransform: 'uppercase', textAlign: 'left', borderBottom: '2px solid #f1f5f9', background: '#f8fafc' },
  tr: { borderBottom: '1px solid #f1f5f9' },
  td: { padding: '9px 10px', fontSize: 12, color: '#334155' },
  badgeSesi: (n) => ({
    fontSize: 10.5, fontWeight: 800, padding: '3px 9px', borderRadius: 20,
    background: n > 0 ? '#fef3c7' : '#dcfce7', color: n > 0 ? '#b45309' : '#15803d',
  }),
};

export default PanelInputHonor;
