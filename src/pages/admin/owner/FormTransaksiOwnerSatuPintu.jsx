// src/pages/admin/owner/FormTransaksiOwnerSatuPintu.jsx
// ============================================================
// PINTU TUNGGAL PENCATATAN TRANSAKSI OWNER (SINGLE ENTRY POINT)
// Sesuai aturan mutlak Sistem Keuangan Bimbel Gemilang:
// - Hanya ada SATU pintu resmi untuk mencatat transaksi Owner non-gaji
//   (Pengeluaran, Pemasukan, dan Pindah Kas / Antar Bank) dengan format
//   lengkap & detail: tanggal, kategori, kanal/bank, pihak terkait,
//   keterangan, memo rahasia owner, no. referensi, foto struk, dan
//   biaya admin transfer terpisah.
// - Pembayaran Gaji Tentor & Gaji Admin tetap 1 pintu khusus di tab
//   "Honor Tentor" agar 100% terhubung ke rincian per orang & status
//   LUNAS pada sesi mengajar tentor.
// ============================================================
import React, { useState, useMemo } from 'react';
import { db } from '../../../firebase';
import {
  collection, addDoc, doc, writeBatch, serverTimestamp,
} from 'firebase/firestore';
import {
  Crown, Save, Loader2, Receipt as ReceiptIcon, ArrowLeftRight,
  Users, ShieldCheck, ExternalLink, FileImage, Lock,
} from 'lucide-react';
import { uploadElearningFile } from '../../../services/uploadService';
import { KANAL, LABEL_KANAL_PENDEK, REKENING_BANK, rekeningBankDariLog } from '../../../utils/kanalUang';
import { ambilNomorKwitansiBerikutnya, cetakKwitansi, rp } from '../../../utils/kwitansi';
import { tanggalLokalHariIni } from './keuanganOwnerUtils';
import InputRupiah from '../../../components/InputRupiah';

const KATEGORI_KELUAR = [
  'Listrik & Air',
  'WiFi & Internet',
  'Sewa Tempat',
  'Marketing/Iklan',
  'ATK & Perlengkapan',
  'Konsumsi & Snack',
  'Biaya Admin Bank / Transfer',
  'Gaji Owner (Prive)',
  'Pembelian Aset',
  'Maintenance/Service',
  'Operasional Lainnya',
];

const KATEGORI_MASUK = [
  'Penjualan Modul/Buku',
  'Penjualan Seragam',
  'Kantin/Snack',
  'SPP Siswa (Transfer)',
  'Suntikan Modal Owner',
  'Hibah/Donasi',
  'Pemasukan Lainnya',
];

const PRESET_PINDAH_KAS = [
  {
    id: 'brankas_ke_bsi',
    label: '💵 Setor Brankas Admin → 🟢 Bank BSI',
    category: 'Setor Kas dari Brankas',
    kanalDari: KANAL.KAS_ADMIN,
    kanalKe: KANAL.BANK,
    bankDari: '',
    bankKe: REKENING_BANK.BSI,
    method: 'Tunai',
    bisaBiayaAdmin: false,
  },
  {
    id: 'bca_ke_bsi',
    label: '🔵 Pindah Saldo Bank BCA → 🟢 Bank BSI',
    category: 'Pindah Saldo Antar Bank (BCA -> BSI)',
    kanalDari: KANAL.BANK,
    kanalKe: KANAL.BANK,
    bankDari: REKENING_BANK.BCA,
    bankKe: REKENING_BANK.BSI,
    method: 'Transfer',
    bisaBiayaAdmin: true,
  },
  {
    id: 'bsi_ke_bca',
    label: '🟢 Pindah Saldo Bank BSI → 🔵 Bank BCA',
    category: 'Pindah Saldo Antar Bank (BSI -> BCA)',
    kanalDari: KANAL.BANK,
    kanalKe: KANAL.BANK,
    bankDari: REKENING_BANK.BSI,
    bankKe: REKENING_BANK.BCA,
    method: 'Transfer',
    bisaBiayaAdmin: true,
  },
  {
    id: 'brankas_ke_owner',
    label: '💵 Serah Tunai Brankas Admin → 🏠 Kas Owner (Tunai)',
    category: 'Serah kas ke owner',
    kanalDari: KANAL.KAS_ADMIN,
    kanalKe: KANAL.KAS_OWNER,
    bankDari: '',
    bankKe: '',
    method: 'Tunai',
    bisaBiayaAdmin: false,
  },
  {
    id: 'owner_ke_brankas',
    label: '🏠 Tambah Modal Tunai Owner → 💵 Brankas Admin',
    category: 'Tambah Kas Operasional Admin',
    kanalDari: KANAL.KAS_OWNER,
    kanalKe: KANAL.KAS_ADMIN,
    bankDari: '',
    bankKe: '',
    method: 'Tunai',
    bisaBiayaAdmin: false,
  },
  {
    id: 'bsi_ke_brankas',
    label: '🟢 Tarik Tunai Bank BSI → 💵 Brankas Admin',
    category: 'Tarik Tunai Bank ke Brankas',
    kanalDari: KANAL.BANK,
    kanalKe: KANAL.KAS_ADMIN,
    bankDari: REKENING_BANK.BSI,
    bankKe: '',
    method: 'Transfer',
    bisaBiayaAdmin: false,
  },
];

const methodDariKanal = (kanal) => (kanal === KANAL.BANK ? 'Transfer' : 'Tunai');

const FormTransaksiOwnerSatuPintu = ({ logs = [], rp: rpProp, isMobile = false, onPindahTab = null }) => {
  const rpFmt = rpProp || rp;
  const [form, setForm] = useState({
    type: 'Pengeluaran', // 'Pengeluaran' | 'Pemasukan' | 'Transfer'
    date: tanggalLokalHariIni(),
    category: '',
    presetPindahId: 'brankas_ke_bsi',
    amount: '',
    kanal: KANAL.BANK,
    rekeningBank: REKENING_BANK.BSI,
    namaPihak: '',
    note: '',
    memoOwner: '',
    refTransfer: '',
    adaBiayaAdmin: false,
    biayaAdmin: '2500',
    mintaKwitansi: false,
  });
  const [buktiFile, setBuktiFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pesan, setPesan] = useState(null);

  const update = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const isTransfer = form.type === 'Transfer';
  const presetPindah = PRESET_PINDAH_KAS.find((p) => p.id === form.presetPindahId) || PRESET_PINDAH_KAS[0];
  const daftarKategori = form.type === 'Pemasukan' ? KATEGORI_MASUK : KATEGORI_KELUAR;
  const pakaiBank = isTransfer
    ? (presetPindah.kanalDari === KANAL.BANK || presetPindah.kanalKe === KANAL.BANK)
    : form.kanal === KANAL.BANK;

  const bolehBiayaAdmin = (
    (form.type === 'Pengeluaran' && form.kanal === KANAL.BANK && form.category !== 'Biaya Admin Bank / Transfer') ||
    (isTransfer && presetPindah.bisaBiayaAdmin)
  );

  const bankBiayaAdmin = isTransfer
    ? (presetPindah.bankDari || REKENING_BANK.BSI)
    : (form.rekeningBank || REKENING_BANK.BSI);

  // Riwayat 8 inputan Owner terbaru agar langsung terlihat bukti pencatatannya
  const riwayatTerbaru = useMemo(() => {
    return logs
      .filter((l) => String(l.dicatatOleh || '').toLowerCase().includes('owner'))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.createdAtMs - a.createdAtMs))
      .slice(0, 8);
  }, [logs]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nominal = parseInt(form.amount, 10) || 0;
    if (nominal <= 0) return setPesan('⚠️ Nominal wajib diisi dengan angka positif!');
    if (!isTransfer && !form.category) return setPesan('⚠️ Pilih kategori transaksi terlebih dahulu!');
    if (!form.date) return setPesan('⚠️ Tanggal transaksi wajib diisi!');
    if (form.type === 'Pemasukan' && form.kanal === KANAL.BANK && !form.refTransfer.trim() && !buktiFile) {
      return setPesan('⛔ Pemasukan transfer bank wajib dilengkapi No. Referensi ATAU Foto Struk untuk jejak audit.');
    }

    // 🛡️ Cek Anti-Duplikat (±3 hari, tipe & nominal sama)
    const targetMs = new Date(`${form.date}T00:00:00`).getTime();
    const mirip = logs.find((l) => {
      if (Number(l.amount || 0) !== nominal) return false;
      if (l.type !== form.type) return false;
      const tMs = l.date ? new Date(`${l.date}T00:00:00`).getTime() : NaN;
      return Number.isFinite(tMs) && Math.abs(tMs - targetMs) <= 3 * 86400000;
    });
    if (mirip) {
      const lanjut = window.confirm(
        `⚠️ POTENSI TRANSAKSI DOBEL TERDETEKSI!\n\n` +
        `Di buku besar sudah ada transaksi ${mirip.type} sebesar ${rpFmt(nominal)} pada tanggal ${mirip.date}:\n` +
        `• Kategori : ${mirip.category || '-'}\n` +
        `• Catatan  : ${mirip.note || '-'}\n` +
        `• Dicatat  : ${mirip.dicatatOleh || 'admin'}\n\n` +
        `Apakah Anda yakin ini transaksi BERBEDA dan bukan dobel?`
      );
      if (!lanjut) return;
    }

    setBusy(true);
    setPesan(null);
    try {
      let buktiUrl = '';
      if (buktiFile) {
        const resUpload = await uploadElearningFile(buktiFile, `bukti_transfer/${form.date.replace(/-/g, '')}`);
        if (resUpload?.success && resUpload.downloadURL) buktiUrl = resUpload.downloadURL;
        else throw new Error('Upload foto bukti gagal: ' + (resUpload?.error || 'tidak ada URL'));
      }

      let noKwitansi = '';
      if (form.type === 'Pemasukan' && form.mintaKwitansi) {
        noKwitansi = await ambilNomorKwitansiBerikutnya(new Date(`${form.date}T00:00:00`));
      }

      const feeAngka = (bolehBiayaAdmin && form.adaBiayaAdmin)
        ? (parseInt(form.biayaAdmin, 10) || 0)
        : 0;

      let payload;
      if (isTransfer) {
        payload = {
          type: 'Transfer',
          date: form.date,
          category: presetPindah.category,
          amount: nominal,
          method: presetPindah.method,
          kanal: presetPindah.kanalDari,
          kanalDari: presetPindah.kanalDari,
          kanalKe: presetPindah.kanalKe,
          rekeningBank: presetPindah.bankKe || presetPindah.bankDari || '',
          ...(presetPindah.bankDari ? { rekeningBankDari: presetPindah.bankDari } : {}),
          ...(presetPindah.bankKe ? { rekeningBankKe: presetPindah.bankKe } : {}),
          namaSiswa: form.namaPihak.trim(),
          note: form.note.trim() || presetPindah.label.replace(/^[^\s]+\s/, ''),
          memoOwner: form.memoOwner.trim(),
          refTransfer: form.refTransfer.trim(),
          buktiUrl,
          statusAudit: 'cocok',
          statusRekonsiliasi: 'verified',
          dicatatOleh: 'owner',
          createdAt: serverTimestamp(),
        };
      } else {
        const method = methodDariKanal(form.kanal);
        payload = {
          type: form.type,
          date: form.date,
          category: form.category,
          amount: nominal,
          method,
          kanal: form.kanal,
          rekeningBank: form.kanal === KANAL.BANK ? (form.rekeningBank || REKENING_BANK.BSI) : '',
          namaSiswa: form.namaPihak.trim(),
          studentId: '',
          note: form.note.trim() || `${form.category} (input owner)`,
          memoOwner: form.memoOwner.trim(),
          refTransfer: form.refTransfer.trim(),
          buktiUrl,
          noKwitansi,
          statusAudit: 'cocok',
          statusRekonsiliasi: 'verified',
          dicatatOleh: 'owner',
          createdAt: serverTimestamp(),
        };
      }

      if (feeAngka > 0) {
        const batch = writeBatch(db);
        const mainRef = doc(collection(db, 'finance_logs'));
        batch.set(mainRef, { ...payload, biayaAdminTransfer: feeAngka });
        const feeRef = doc(collection(db, 'finance_logs'));
        batch.set(feeRef, {
          type: 'Pengeluaran',
          date: form.date,
          category: 'Biaya Admin Bank / Transfer',
          amount: feeAngka,
          method: 'Transfer',
          kanal: KANAL.BANK,
          rekeningBank: bankBiayaAdmin,
          refTransfer: form.refTransfer.trim() || `Admin Transfer ${bankBiayaAdmin}`,
          note: `Biaya Admin Transfer — ${payload.note}`,
          idPembayaranInduk: mainRef.id,
          statusAudit: 'cocok',
          statusRekonsiliasi: 'verified',
          dicatatOleh: 'owner',
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } else {
        await addDoc(collection(db, 'finance_logs'), payload);
      }

      const ringkasTarget = isTransfer
        ? presetPindah.category
        : (form.kanal === KANAL.BANK ? `Bank ${form.rekeningBank || 'BSI'}` : LABEL_KANAL_PENDEK[form.kanal]);

      setPesan(
        `✅ Tersimpan! ${isTransfer ? 'Pindah Kas' : form.type} ${rpFmt(nominal)}` +
        `${feeAngka > 0 ? ` + Biaya Admin Bank ${rpFmt(feeAngka)}` : ''} berhasil dicatat (${ringkasTarget}) dan otomatis tersinkron ke seluruh laporan.`
      );

      const dataCetak = noKwitansi
        ? {
          nomor: noKwitansi,
          tanggal: form.date,
          diterimaDari: form.namaPihak.trim() || 'Pembayaran Umum',
          jumlah: nominal,
          keperluan: form.note.trim() || form.category,
          metode: methodDariKanal(form.kanal),
          refTransfer: form.refTransfer.trim(),
          penandaTangan: 'Owner',
        }
        : null;

      setForm((p) => ({
        ...p,
        amount: '',
        category: '',
        namaPihak: '',
        note: '',
        memoOwner: '',
        refTransfer: '',
        adaBiayaAdmin: false,
        mintaKwitansi: false,
      }));
      setBuktiFile(null);

      if (dataCetak && window.confirm('Kwitansi bernomor resmi sudah dibuat. Cetak sekarang?')) {
        cetakKwitansi(dataCetak);
      }
    } catch (err) {
      setPesan('❌ Gagal menyimpan transaksi: ' + err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* HEADER & PINTASAN SATU PINTU GAJI */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
        borderRadius: 16, padding: isMobile ? '16px' : '18px 22px', color: '#ffffff',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12,
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Crown size={18} color="#fde047" />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900 }}>
              Pintu Tunggal Pencatatan Transaksi Owner
            </h3>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: '#cbd5e1', lineHeight: 1.5 }}>
            Seluruh pengeluaran operasional, pemasukan tambahan, prive, biaya admin bank, hingga pindah kas antar rekening dicatat <b>hanya di satu pintu ini</b> lengkap dengan bukti transfer &amp; jejak audit.
          </p>
        </div>
        {typeof onPindahTab === 'function' && (
          <button
            type="button"
            onClick={() => onPindahTab('honor')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 14px',
              borderRadius: 10, border: '1px solid rgba(255,255,255,0.28)',
              background: 'rgba(255,255,255,0.12)', color: '#ffffff',
              fontSize: 12, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap',
            }}
          >
            <Users size={14} /> Bayar Gaji Tentor &amp; Admin →
          </button>
        )}
      </div>

      {/* FORM UTAMA LENGKAP */}
      <div style={styles.card}>
        {pesan && (
          <div style={{
            padding: '11px 14px', borderRadius: 10, marginBottom: 14, fontSize: 12.5, fontWeight: 700,
            background: pesan.startsWith('✅') ? '#dcfce7' : '#fef2f2',
            color: pesan.startsWith('✅') ? '#166534' : '#991b1b',
            border: `1px solid ${pesan.startsWith('✅') ? '#86efac' : '#fecaca'}`,
          }}>
            {pesan}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 1. PILIH JENIS TRANSAKSI (3 PILIHAN TEGAS) */}
          <div>
            <label style={styles.label}>1. Jenis Transaksi</label>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 8 }}>
              <button
                type="button"
                onClick={() => { update('type', 'Pengeluaran'); update('category', ''); }}
                style={styles.toggle(form.type === 'Pengeluaran', '#dc2626')}
              >
                📤 Pengeluaran (Biaya / Belanja / Prive)
              </button>
              <button
                type="button"
                onClick={() => { update('type', 'Pemasukan'); update('category', ''); }}
                style={styles.toggle(form.type === 'Pemasukan', '#16a34a')}
              >
                💰 Pemasukan (Modul / Modal / SPP Bank)
              </button>
              <button
                type="button"
                onClick={() => { update('type', 'Transfer'); update('category', ''); update('adaBiayaAdmin', false); }}
                style={styles.toggle(form.type === 'Transfer', '#2563eb')}
              >
                🔁 Pindah Kas / Antar Bank (Bukan Omzet)
              </button>
            </div>
          </div>

          {/* 2. TANGGAL, KATEGORI/ARAH PINDAH, & NOMINAL */}
          <div style={styles.grid3(isMobile)}>
            <div>
              <label style={styles.label}>2. Tanggal Transaksi (sesuai mutasi)</label>
              <input
                type="date"
                value={form.date}
                max="2999-12-31"
                onChange={(e) => update('date', e.target.value)}
                style={styles.input}
                required
              />
            </div>

            {isTransfer ? (
              <div>
                <label style={styles.label}>3. Arah Pindah Kas / Rekening</label>
                <select
                  value={form.presetPindahId}
                  onChange={(e) => { update('presetPindahId', e.target.value); update('adaBiayaAdmin', false); }}
                  style={{ ...styles.input, fontWeight: 700 }}
                >
                  {PRESET_PINDAH_KAS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label style={styles.label}>3. Kategori Transaksi</label>
                <select
                  value={form.category}
                  onChange={(e) => update('category', e.target.value)}
                  style={{ ...styles.input, fontWeight: 700 }}
                  required
                >
                  <option value="">-- Pilih Kategori --</option>
                  {daftarKategori.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
            )}

            <div>
              <label style={styles.label}>4. Nominal Pokok (Rp)</label>
              <InputRupiah
                value={form.amount}
                onChange={(e) => update('amount', e.target.value)}
                placeholder="Contoh: 500.000"
                style={{ ...styles.input, fontSize: 16, fontWeight: 900, color: '#0f172a' }}
                required
              />
            </div>
          </div>

          {isTransfer && (
            <div style={{
              background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '9px 12px',
              fontSize: 11.5, color: '#1e40af', display: 'flex', alignItems: 'center', gap: 8,
            }}>
              <ArrowLeftRight size={15} />
              <span>
                <b>Aturan Pindah Kas:</b> Uang hanya berpindah kantong ({presetPindah.label}). <b>Tidak dihitung</b> sebagai Omzet maupun Pengeluaran di Laba Rugi, dan otomatis sinkron ke saldo Admin &amp; Owner.
              </span>
            </div>
          )}

          {/* 3. KANAL UANG & PIHAK TERKAIT */}
          <div style={styles.grid2(isMobile)}>
            {!isTransfer && (
              <div>
                <label style={styles.label}>5. Sumber / Tujuan Kantong Uang</label>
                <select
                  value={form.kanal}
                  onChange={(e) => update('kanal', e.target.value)}
                  style={{ ...styles.input, fontWeight: 700 }}
                >
                  <option value={KANAL.BANK}>🏦 Rekening Bank Bimbel (BSI / BCA)</option>
                  <option value={KANAL.KAS_OWNER}>🏠 Kas Owner (Tunai di Tangan Owner)</option>
                  <option value={KANAL.KAS_ADMIN}>💵 Kas Admin (Brankas Kasir Bimbel)</option>
                </select>
              </div>
            )}
            <div style={{ gridColumn: isTransfer && !isMobile ? 'span 2' : 'auto' }}>
              <label style={styles.label}>
                {isTransfer ? '5.' : '6.'} Nama Pihak Terkait / Atas Nama di Mutasi Bank (opsional)
              </label>
              <input
                type="text"
                value={form.namaPihak}
                onChange={(e) => update('namaPihak', e.target.value)}
                placeholder={form.type === 'Pemasukan' ? 'Contoh: BRI a.n. Ibu Zunaidah / Pembeli Modul' : 'Contoh: PLN / Indihome / Toko Bares / Seabank Wildan'}
                style={styles.input}
              />
            </div>
          </div>

          {/* 4. DETAIL REKENING BANK, BUKTI STRUK, & BIAYA ADMIN TRANSFER */}
          {pakaiBank && (
            <div style={styles.buktiBox}>
              {!isTransfer && (
                <div style={{ marginBottom: 10 }}>
                  <label style={styles.label}>Rekening Bank yang Dipakai</label>
                  <select
                    value={form.rekeningBank || REKENING_BANK.BSI}
                    onChange={(e) => update('rekeningBank', e.target.value)}
                    style={{ ...styles.input, background: '#ffffff', fontWeight: 800, color: '#0f172a' }}
                  >
                    <option value={REKENING_BANK.BSI}>🟢 BSI — Rekening Utama Bimbel (7373265521)</option>
                    <option value={REKENING_BANK.BCA}>🔵 BCA — Rekening Operasional/Pribadi (8620553205)</option>
                  </select>
                </div>
              )}

              <div style={styles.grid2(isMobile)}>
                <div>
                  <label style={styles.label}>
                    No. Referensi / Struk Mutasi Bank {form.type === 'Pemasukan' && <span style={{ color: '#dc2626' }}>*wajib jika tanpa foto</span>}
                  </label>
                  <input
                    type="text"
                    value={form.refTransfer}
                    onChange={(e) => update('refTransfer', e.target.value)}
                    placeholder="Contoh: FT26365... / BIFAST"
                    style={{ ...styles.input, background: '#ffffff' }}
                  />
                </div>
                <div>
                  <label style={styles.label}>Foto Struk / Screenshot Mutasi m-Banking</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setBuktiFile(e.target.files?.[0] || null)}
                    style={{ ...styles.input, padding: 7, background: '#ffffff' }}
                  />
                </div>
              </div>

              {bolehBiayaAdmin && (
                <div style={{
                  borderTop: '1px dashed #93c5fd', marginTop: 10, paddingTop: 10,
                  display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
                }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#1e3a8a' }}>
                    💳 Apakah ada biaya admin transfer ({bankBiayaAdmin})?
                  </span>
                  <div style={{ display: 'inline-flex', background: '#dbeafe', borderRadius: 8, padding: 2, gap: 2 }}>
                    <button
                      type="button"
                      onClick={() => update('adaBiayaAdmin', false)}
                      style={{
                        border: 'none', borderRadius: 6, padding: '5px 10px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer',
                        background: !form.adaBiayaAdmin ? '#ffffff' : 'transparent',
                        color: !form.adaBiayaAdmin ? '#0f172a' : '#475569',
                      }}
                    >
                      Tidak (Rp 0)
                    </button>
                    <button
                      type="button"
                      onClick={() => update('adaBiayaAdmin', true)}
                      style={{
                        border: 'none', borderRadius: 6, padding: '5px 10px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer',
                        background: form.adaBiayaAdmin ? '#d97706' : 'transparent',
                        color: form.adaBiayaAdmin ? '#ffffff' : '#475569',
                      }}
                    >
                      Ya, Ada Biaya Admin
                    </button>
                  </div>
                  {form.adaBiayaAdmin && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {[
                        { v: '2500', l: 'Rp 2.500 (BI-FAST)' },
                        { v: '6500', l: 'Rp 6.500 (Online)' },
                      ].map((o) => (
                        <button
                          key={o.v}
                          type="button"
                          onClick={() => update('biayaAdmin', o.v)}
                          style={{
                            padding: '5px 9px', borderRadius: 6, fontSize: 11, fontWeight: 800, cursor: 'pointer',
                            border: form.biayaAdmin === o.v ? '1.5px solid #d97706' : '1px solid #cbd5e1',
                            background: form.biayaAdmin === o.v ? '#fef3c7' : '#ffffff',
                            color: form.biayaAdmin === o.v ? '#92400e' : '#475569',
                          }}
                        >
                          {o.l}
                        </button>
                      ))}
                      <InputRupiah
                        value={form.biayaAdmin}
                        onChange={(e) => update('biayaAdmin', e.target.value)}
                        style={{
                          width: 115, padding: '5px 8px', borderRadius: 6, border: '1.5px solid #f59e0b',
                          background: '#fffbeb', fontSize: 12, fontWeight: 800, color: '#92400e',
                        }}
                      />
                      <span style={{ fontSize: 10.5, color: '#475569' }}>
                        (dicatat otomatis sebagai baris Biaya Admin Bank terpisah)
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 5. KETERANGAN DETAIL & MEMO RAHASIA OWNER */}
          <div style={styles.grid2(isMobile)}>
            <div>
              <label style={styles.label}>Keterangan Detail (tampil di buku besar &amp; laporan)</label>
              <textarea
                value={form.note}
                onChange={(e) => update('note', e.target.value)}
                placeholder="Contoh: Bayar token listrik Desember 2026 & tagihan WiFi Indihome"
                style={{ ...styles.input, height: 64, resize: 'vertical' }}
              />
            </div>
            <div>
              <label style={{ ...styles.label, color: '#92400e', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Lock size={11} /> Memo Pribadi Owner (opsional — TIDAK tampil di Admin)
              </label>
              <textarea
                value={form.memoOwner}
                onChange={(e) => update('memoOwner', e.target.value)}
                placeholder="Catatan internal khusus Owner (mis: 2jt utk rumah, 1jt prive)"
                style={{ ...styles.input, height: 64, resize: 'vertical', background: '#fffbeb', borderColor: '#fde68a' }}
              />
            </div>
          </div>

          {form.type === 'Pemasukan' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, color: '#475569', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={form.mintaKwitansi}
                onChange={(e) => update('mintaKwitansi', e.target.checked)}
              />
              <ReceiptIcon size={14} color="#7c3aed" /> Buatkan nomor kwitansi resmi (KWT-...) yang siap dicetak
            </label>
          )}

          <button type="submit" disabled={busy} style={styles.btnSubmit(busy, form.type)}>
            {busy ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
            {busy
              ? 'Menyimpan ke Buku Besar...'
              : isTransfer
                ? 'Simpan Pindah Kas / Antar Bank'
                : `Simpan ${form.type} ke Buku Besar`}
          </button>
        </form>
      </div>

      {/* RIWAYAT 8 CATATAN OWNER TERBARU */}
      <div style={styles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={16} color="#0f766e" />
            <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 900, color: '#0f172a' }}>
              8 Transaksi Terbaru yang Dicatat Owner
            </h4>
          </div>
          {typeof onPindahTab === 'function' && (
            <button
              type="button"
              onClick={() => onPindahTab('mutasi')}
              style={{
                border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155',
                borderRadius: 8, padding: '5px 10px', fontSize: 11, fontWeight: 800, cursor: 'pointer',
              }}
            >
              Lihat Buku Mutasi Lengkap →
            </button>
          )}
        </div>
        {riwayatTerbaru.length === 0 ? (
          <div style={{ fontSize: 12, color: '#94a3b8', padding: '12px 0' }}>Belum ada catatan transaksi dari Owner.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {riwayatTerbaru.map((item) => (
              <div key={item.id} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8,
                padding: '9px 12px', borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0',
              }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                    {item.date} · {item.category}
                    <span style={{
                      marginLeft: 6, fontSize: 10, padding: '2px 7px', borderRadius: 999,
                      background: item.kanal === KANAL.BANK ? '#dbeafe' : '#fef3c7',
                      color: item.kanal === KANAL.BANK ? '#1d4ed8' : '#92400e',
                    }}>
                      {item.kanal === KANAL.BANK ? `Bank ${rekeningBankDariLog(item) || 'BSI'}` : (LABEL_KANAL_PENDEK[item.kanal] || item.method)}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    {item.note || '-'}{item.refTransfer ? ` · Ref: ${item.refTransfer}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {item.buktiUrl && (
                    <a
                      href={item.buktiUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, fontWeight: 800,
                        color: '#7c3aed', background: '#f5f3ff', padding: '3px 8px', borderRadius: 999, textDecoration: 'none',
                      }}
                    >
                      <FileImage size={11} /> Bukti <ExternalLink size={10} />
                    </a>
                  )}
                  <b style={{
                    fontSize: 13.5, whiteSpace: 'nowrap',
                    color: item.type === 'Pemasukan' ? '#16a34a' : item.type === 'Transfer' ? '#2563eb' : '#dc2626',
                  }}>
                    {item.type === 'Pemasukan' ? '+' : item.type === 'Transfer' ? '⇄ ' : '-'}{rpFmt(item.amount)}
                  </b>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}} .spin{animation:spin 1s linear infinite}`}</style>
    </div>
  );
};

const styles = {
  card: { background: '#ffffff', padding: 20, borderRadius: 16, border: '1px solid #e2e8f0', boxShadow: '0 2px 10px rgba(15,23,42,0.03)' },
  label: { display: 'block', fontSize: 11, fontWeight: 800, color: '#475569', marginBottom: 5 },
  input: { width: '100%', padding: '9px 11px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5, boxSizing: 'border-box', background: '#f8fafc' },
  grid2: (m) => ({ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 1fr', gap: 12 }),
  grid3: (m) => ({ display: 'grid', gridTemplateColumns: m ? '1fr' : '180px 1fr 220px', gap: 12 }),
  toggle: (aktif, warna) => ({
    padding: '10px 12px', borderRadius: 10, cursor: 'pointer', fontSize: 12, textAlign: 'center',
    border: aktif ? `2px solid ${warna}` : '1px solid #cbd5e1',
    background: aktif ? `${warna}14` : '#ffffff', color: aktif ? warna : '#475569', fontWeight: aktif ? 900 : 700,
  }),
  buktiBox: { background: '#eff6ff', border: '1.5px solid #bfdbfe', borderRadius: 12, padding: 14 },
  btnSubmit: (busy, type) => ({
    width: '100%', padding: '13px 16px', borderRadius: 11, border: 'none', color: '#ffffff',
    background: busy ? '#94a3b8' : (type === 'Pemasukan' ? '#16a34a' : type === 'Transfer' ? '#2563eb' : '#0f172a'),
    fontWeight: 900, fontSize: 13.5, cursor: busy ? 'wait' : 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  }),
};

export default FormTransaksiOwnerSatuPintu;
