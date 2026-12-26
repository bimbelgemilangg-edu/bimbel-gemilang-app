import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../../firebase';
import { saldoKasAdmin, statusPlafon, PLAFON_DEFAULT, isPenyesuaianSaldo, isCatatanOwner, isTerverifikasiOwner } from '../../../utils/keuanganAudit';
import { isOwnerSession } from '../../../utils/roleAkses';
import { isAkunTrial } from '../../../utils/akunTrialUtils';
import { bersihkanAkunTrialKadaluarsa } from '../../../utils/bersihkanAkunTrial';
import { isKeringananAktif } from '../../../utils/statusAkunSiswa';
import { petakanCicilanSiswa, buatLinkWaPenagihan, buatLinkWaPerpanjangan } from '../../../utils/penagihanCicilan';
import { collection, query, onSnapshot, getDocs, where , doc, getDoc} from "firebase/firestore";
import { 
  Eye, EyeOff, TrendingUp, TrendingDown,
  CreditCard, AlertCircle, AlertTriangle, Users, ArrowRight, DollarSign,
  Calendar, RefreshCw, MessageCircle
, ShieldCheck} from 'lucide-react';

const FinanceDashboard = () => {
  const navigate = useNavigate();
  const [privacyMode, setPrivacyMode] = useState(true);
  const [_loading, setLoading] = useState(true);
  
  // Statistik bulan ini
  // 🔥 FIX BUG NYATA (uang kehitung dua kali): field `pemasukan` di sini
  // sekarang artinya "uang yang BENERAN DITERIMA bulan ini" (Tunai +
  // Transfer + data lama tanpa metode) -- TIDAK lagi mencakup komitmen
  // perpanjangan jalur cicilan yang dicatat full amount saat akad padahal
  // uangnya belum masuk (dan nanti kehitung sekali lagi waktu tiap
  // cicilannya beneran dibayar). Komitmen itu sekarang dipisah ke field
  // `cicilan` dan cuma tampil sebagai keterangan "belum diterima".
  const [monthStats, setMonthStats] = useState({ pemasukan: 0, pengeluaran: 0, cicilan: 0, setorKas: 0, transferMasukKas: 0, transferPending: 0, transferCocok: 0 });
  const isOwner = isOwnerSession();
  // 🛡 18 Okt: plafon & saldo awal kas admin (doc finance_settings/umum)
  const [settKeuangan, setSettKeuangan] = useState(null);
  useEffect(() => {
    getDoc(doc(db, 'finance_settings', 'umum')).then((sn) => setSettKeuangan(sn.exists() ? sn.data() : null)).catch(() => setSettKeuangan(null));
  }, []);

  // 🔥 BARU (RINCIAN TUNAI vs TRANSFER): sebelumnya halaman ini cuma
  // nampilin TOTAL "Pemasukan Bulan Ini" & "Pengeluaran Bulan Ini" --
  // uang tunai dan transfer DICAMPUR jadi satu angka, jadi admin gak
  // pernah bisa lihat jelas "berapa yang masuk lewat tunai, berapa yang
  // lewat transfer bulan ini" tanpa ngitung manual satu-satu dari tab
  // Riwayat. Sekarang setiap transaksi bulan berjalan otomatis
  // dipecah per metode (Tunai / Transfer / Cicilan) dari sumber data
  // yang SAMA (finance_logs, real-time) -- bukan query tambahan.
  // null = masih loading (beda dengan "sudah loaded tapi kosong").
  const [methodStats, setMethodStats] = useState(null);
  
  // Piutang
  const [totalPiutang, setTotalPiutang] = useState(0);
  const [debtors, setDebtors] = useState([]);
  
  // Siswa baru belum bayar
  const [newStudents, setNewStudents] = useState([]);

  // 🔥 BARU: siswa yang masa aktif paketnya sudah habis / akan habis dalam 7 hari
  const [expiringStudents, setExpiringStudents] = useState([]);

  // 🔥 BARU: radar audit siswa dengan selisih buku kas (lunas semu / uang kwitansi kurang)
  const [selisihBukuStudents, setSelisihBukuStudents] = useState([]);

  // 🧹 Info otomatis jika ada akun Trial Class kadaluarsa yang baru saja dihapus permanen
  const [infoBersihTrial, setInfoBersihTrial] = useState(null);

  useEffect(() => {
    // 🔥 BARU (KUNCI AKSES ADMIN): sama seperti TransactionHistory.jsx --
    // query ini sekarang DIBATASI cuma bulan berjalan di sumbernya,
    // bukan cuma disembunyikan di tampilan. "Total Aset" (saldo tunai+bank
    // keseluruhan sejak awal) DIHAPUS dari dashboard ini -- itu cuma
    // boleh dilihat Owner lewat portalnya sendiri.
    const now = new Date();
    const bulanIniAwal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const bulanDepan = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const bulanDepanAwal = `${bulanDepan.getFullYear()}-${String(bulanDepan.getMonth() + 1).padStart(2, '0')}-01`;
    const qLogs = query(
      collection(db, "finance_logs"),
      where('date', '>=', bulanIniAwal),
      where('date', '<', bulanDepanAwal),
    );
    const unsubLogs = onSnapshot(qLogs, (snap) => {
      let pemasukanDiterima = 0, pengeluaranBulanIni = 0, cicilanTercatat = 0;
      // 🔥 BARU (modul setor kas): total uang tunai yang SUDAH DISETOR
      // admin ke owner bulan ini (log type 'Transfer' kanalDari kasAdmin).
      // Ini BUKAN pengeluaran -- uangnya cuma pindah dari brankas admin
      // ke kas owner. Tapi brankas admin jelas berkurang karenanya, jadi
      // kartu "Uang Tunai di Brankas" di bawah harus mengurangkannya.
      let setorKasAdmin = 0;
      let transferMasukKas = 0;
      let transferPending = 0;
      let transferCocok = 0;

      const perMetode = {
        Tunai:    { masuk: 0, keluar: 0, nMasuk: 0, nKeluar: 0 },
        Transfer: { masuk: 0, keluar: 0, nMasuk: 0, nKeluar: 0 },
        Cicilan:  { masuk: 0, keluar: 0, nMasuk: 0, nKeluar: 0 },
        Lainnya:  { masuk: 0, keluar: 0, nMasuk: 0, nKeluar: 0 },
      };

      snap.forEach(doc => {
        const data = doc.data();
        const amt = parseInt(data.amount || 0);
        // Penyesuaian opname saldo bank milik Owner tidak mencemari statistik kasir Admin
        if (isPenyesuaianSaldo(data)) return;
        if (data.type === 'Transfer') {
          if ((data.kanalDari || 'kasAdmin') === 'kasAdmin') setorKasAdmin += amt;
          if ((data.kanalKe || '') === 'kasAdmin') transferMasukKas += amt;
          if (isTerverifikasiOwner(data)) transferCocok += 1;
          else transferPending += 1;
          return;
        }
        // Catatan bank internal milik Owner (biaya admin bank / prive) tidak dihitung ke aktivitas kasir admin
        if (isCatatanOwner(data) && data.method === 'Transfer') return;
        const bucket = perMetode[data.method] ? data.method : 'Lainnya';
        if (data.type === 'Pemasukan') {
          if (data.method === 'Cicilan') cicilanTercatat += amt;
          else pemasukanDiterima += amt;
          perMetode[bucket].masuk += amt;
          perMetode[bucket].nMasuk += 1;
          if (data.method === 'Transfer') {
            if (isTerverifikasiOwner(data)) transferCocok += 1;
            else transferPending += 1;
          }
        } else {
          pengeluaranBulanIni += amt;
          perMetode[bucket].keluar += amt;
          perMetode[bucket].nKeluar += 1;
        }
      });

      setMonthStats({ pemasukan: pemasukanDiterima, pengeluaran: pengeluaranBulanIni, cicilan: cicilanTercatat, setorKas: setorKasAdmin, transferMasukKas, transferPending, transferCocok });
      setMethodStats(perMetode);
    });

    // Fetch piutang & siswa baru & audit radar kebocoran
    const fetchDebtsAndNew = async () => {
      try {
        const [snap, logsSnap, tagihanSnap] = await Promise.all([
          getDocs(collection(db, "students")),
          getDocs(query(collection(db, "finance_logs"), where("type", "==", "Pemasukan"))).catch(() => ({ docs: [] })),
          getDocs(collection(db, "finance_tagihan")).catch(() => ({ docs: [] })),
        ]);
        const tagihanDocs = (tagihanSnap.docs || []).map((d) => ({ id: d.id, ...d.data() }));

        // Map akumulasi uang riil kasir/bank per siswa dari buku besar
        const logsMapById = {};
        const logsMapByName = {};
        logsSnap.docs.forEach(docSnap => {
          const l = docSnap.data();
          if (l.method === 'Cicilan') return; // komitmen, belum uang riil
          const amt = Math.round(Number(l.amount) || 0);
          if (l.studentId) {
            logsMapById[l.studentId] = (logsMapById[l.studentId] || 0) + amt;
          }
          if (l.namaSiswa) {
            const keyNama = l.namaSiswa.trim().toLowerCase();
            logsMapByName[keyNama] = (logsMapByName[keyNama] || 0) + amt;
          }
        });

        let totalHutang = 0;
        let listNunggak = [];
        let listBaru = [];
        let listHabisMasa = [];
        let listSelisihBuku = [];
        const todayForExpiry = new Date();
        todayForExpiry.setHours(0, 0, 0, 0);
        
        const semuaSiswaRaw = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

        // 🧹 Hapus permanen otomatis semua akun Trial Class (TRL-...) yang masa 3 harinya sudah habis
        // agar database bersih total dan tidak pernah rancu di daftar keuangan admin.
        bersihkanAkunTrialKadaluarsa(db, semuaSiswaRaw)
          .then((res) => {
            if (res?.jumlahDihapus > 0) {
              setInfoBersihTrial(res);
            }
          })
          .catch(() => {});

        snap.forEach(doc => {
          const d = doc.data();
          // 🚫 Akun Trial Class (TRL-...) tidak pernah masuk perhitungan keuangan, piutang,
          // pendaftaran belum bayar, maupun daftar perpanjangan paket berbayar.
          if (isAkunTrial(d)) return;

          const total = parseInt(d.totalTagihan || 0);
          const bayar = parseInt(d.totalBayar || 0);
          const sisa = total - bayar;
          const kode = d.studentId || doc.id;
          const keyNama = (d.nama || '').trim().toLowerCase();

          // Hitung uang riil kwitansi
          const uangRiilKwitansi = (logsMapById[kode] !== undefined)
            ? logsMapById[kode]
            : (logsMapById[doc.id] !== undefined
              ? logsMapById[doc.id]
              : (logsMapByName[keyNama] || 0));

          // 🚨 Radar Audit: Deteksi Siswa Lunas Semu / Selisih Buku Kas
          // Bila di profil siswa tercatat bayar > 0 DAN bayar > uangRiilKwitansi
          if (bayar > 0 && bayar > uangRiilKwitansi) {
            listSelisihBuku.push({
              id: doc.id,
              nama: d.nama,
              studentId: d.studentId || doc.id,
              totalTagihan: total,
              totalBayar: bayar,
              uangRiil: uangRiilKwitansi,
              selisih: bayar - uangRiilKwitansi,
              isLunasSemu: sisa <= 0
            });
          }
          
          if (sisa > 0) {
            totalHutang += sisa;
            listNunggak.push({ 
              id: doc.id, 
              nama: d.nama, 
              sisa: sisa, 
              studentId: d.studentId,
              kelas: d.kelasSekolah || '-' 
            });
          }

          // Siswa baru (7 hari terakhir) yang belum bayar
          const createdAt = d.createdAt?.toDate?.();
          if (createdAt) {
            const diffDays = (new Date() - createdAt) / (1000 * 60 * 60 * 24);
            if (diffDays <= 7 && bayar === 0) {
              listBaru.push({
                id: doc.id,
                nama: d.nama,
                studentId: d.studentId,
                totalTagihan: total
              });
            }
          }

          // 🔥 BARU: cek masa aktif paket -- sama seperti perpanjangan,
          // siswa yang di-nonaktifkan (isBlocked) sengaja dilewati (sudah
          // ditangani manual oleh admin, gak perlu diingatkan lagi).
          if (d.tanggalSelesai && !d.isBlocked) {
            const selesai = new Date(d.tanggalSelesai);
            selesai.setHours(0, 0, 0, 0);
            const diffDaysExpiry = Math.ceil((selesai - todayForExpiry) / (1000 * 60 * 60 * 24));
            if (diffDaysExpiry <= 7) {
              listHabisMasa.push({
                id: doc.id,
                nama: d.nama,
                studentId: d.studentId,
                tanggalSelesai: d.tanggalSelesai,
                diffDays: diffDaysExpiry,
                sudahHabis: diffDaysExpiry < 0,
                keringananAktif: isKeringananAktif(d),
                keringananSampai: d.keringananSampai || '',
                // 🔥 BARU: dibawa juga buat tombol "Kirim WA" -- field ini
                // sama yang dipakai di AddStudent.jsx (`noHp`, sudah
                // dinormalisasi ke format 628xxx saat pendaftaran).
                // 🔥 FIX BUG NYATA: sebelumnya cuma baca `d.noHp` (field
                // level-atas). Nomor HP orang tua ternyata bisa tersimpan
                // di DUA jalur beda tergantung KAPAN siswa itu didaftar/
                // diedit -- `noHp` (level atas, dipakai tombol WA ini) ATAU
                // `ortu.hp` (bersarang, dipakai halaman Edit Siswa). Kalau
                // data siswa itu KEBETULAN cuma punya `ortu.hp` terisi
                // (mis. didaftarkan/diedit sebelum field noHp level-atas
                // ikut disinkronkan), tombol WA gak akan pernah muncul
                // padahal nomornya BENERAN ADA di data siswa itu -- cuma
                // dibaca dari jalur yang salah. Sekarang dicek DUA-DUANYA,
                // mana yang keisi dulu itu yang dipakai.
                noHp: d.noHp || d.ortu?.hp || '',
              });
            }
          }
        });
        
        const siswaResmiList = semuaSiswaRaw.filter((s) => !isAkunTrial(s));
        const hariIniLokal = `${todayForExpiry.getFullYear()}-${String(todayForExpiry.getMonth() + 1).padStart(2, '0')}-${String(todayForExpiry.getDate()).padStart(2, '0')}`;
        const daftarCicilanTerpetakan = petakanCicilanSiswa(siswaResmiList, tagihanDocs, hariIniLokal);
        setTotalPiutang(totalHutang);
        setDebtors(daftarCicilanTerpetakan);
        setNewStudents(listBaru);
        // Urutkan yang paling mendesak dulu (sudah lewat paling lama, baru yang mau habis)
        setExpiringStudents(listHabisMasa.sort((a, b) => a.diffDays - b.diffDays));
        setSelisihBukuStudents(listSelisihBuku.sort((a, b) => b.selisih - a.selisih));
        setLoading(false);
      } catch (error) {
        console.error(error);
        setLoading(false);
      }
    };
    
    fetchDebtsAndNew();
    return () => unsubLogs();
  }, []);

  const rp = (num) => privacyMode ? "Rp ••••••••" : "Rp " + (num || 0).toLocaleString('id-ID');

  // 🔥 BARU: nama bulan berjalan buat judul panel rincian (mis. "September 2026"),
  // biar admin selalu tau rincian tunai/transfer yang dilihat itu bulan apa.
  const namaBulanIni = () => new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

  // 🔥 BARU: bikin link WhatsApp (wa.me) buat ngirim pengingat masa aktif
  // habis -- ini BUKAN integrasi WhatsApp API berbayar, cuma "nitip buka"
  // ke WhatsApp yang udah admin pakai sendiri (Web/App, tergantung
  // device), dengan nomor orang tua & draft pesan udah keisi otomatis.
  // Admin TETAP yang review & tekan kirim di WhatsApp-nya sendiri -- bukan
  // sistem yang otomatis ngirim tanpa sepengetahuan admin.
  const buildWaLink = (s) => buatLinkWaPerpanjangan(s);

  const saldoBrankas = saldoKasAdmin({
    saldoAwal: settKeuangan?.saldoAwalKas || 0,
    tunaiMasuk: methodStats?.Tunai?.masuk || 0,
    tunaiKeluar: methodStats?.Tunai?.keluar || 0,
    setorKas: monthStats.setorKas || 0,
    transferMasukKas: monthStats.transferMasukKas || 0,
  });
  const stPlafon = statusPlafon(saldoBrankas, settKeuangan?.plafonKasAdmin || PLAFON_DEFAULT);
  return (
    <div>
      {/* HEADER */}
      <div style={styles.headerRow}>
        <div>
          <h2 style={styles.pageTitle}>📋 Pusat Operasional & Layanan Kasir Admin</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Pantau aktivitas pendaftaran, masa aktif paket siswa, dan administrasi kasir harian.
          </p>
        </div>
      </div>

      {/* 🧹 NOTIFIKASI AUTO-PURGE AKUN TRIAL KADALUARSA */}
      {infoBersihTrial?.jumlahDihapus > 0 && (
        <div style={{ background: '#ecfdf5', border: '1px solid #86efac', color: '#166534', padding: '10px 14px', borderRadius: 12, marginBottom: 16, fontSize: 12.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <span>
            🧹 <b>{infoBersihTrial.jumlahDihapus} akun Trial Class kadaluarsa</b> telah otomatis dihapus permanen dari database ({infoBersihTrial.daftarDihapus.map((x) => `${x.nama} (${x.studentId})`).join(', ')}).
          </span>
          <button
            type="button"
            onClick={() => setInfoBersihTrial(null)}
            style={{ background: 'transparent', border: 'none', color: '#15803d', fontWeight: 800, cursor: 'pointer', fontSize: 12 }}
          >
            Tutup ✕
          </button>
        </div>
      )}

      {/* 🔒 BANNER KONEKSI REAL-TIME ADMIN -> PORTAL OWNER */}
      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', color: '#334155', padding: '12px 16px', borderRadius: 14, marginBottom: 18, fontSize: 12.5, lineHeight: 1.6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ flex: '1 1 320px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, color: '#1e293b', marginBottom: 3, flexWrap: 'wrap' }}>
            <ShieldCheck size={18} color="#2563eb" />
            <span>Tersinkron Real-Time ke Portal Keuangan Owner</span>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: monthStats.transferPending > 0 ? '#b45309' : '#15803d', background: monthStats.transferPending > 0 ? '#fef3c7' : '#dcfce7', padding: '2px 9px', borderRadius: 999 }}>
              {monthStats.transferPending > 0
                ? `⏳ ${monthStats.transferPending} transfer menunggu cek Owner`
                : `✅ ${monthStats.transferCocok} transfer cocok dengan m-Banking`}
            </span>
          </div>
          <div style={{ fontSize: 12, color: '#475569' }}>
            Setiap pembayaran SPP, pemasukan tunai, maupun setor kas brankas yang dicatat di sini otomatis masuk ke buku besar Owner secara langsung tanpa perlu input ulang.
          </div>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => navigate('/owner/finance')}
            style={{
              background: 'linear-gradient(135deg, #1e3a8a, #2563eb)', color: '#fff', border: 'none',
              borderRadius: 10, padding: '9px 15px', fontWeight: 800, fontSize: 12, cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: 6, boxShadow: '0 4px 12px rgba(37,99,235,0.25)',
            }}
          >
            👑 Buka Dashboard Owner (BSI &amp; BCA) <ArrowRight size={14} />
          </button>
        )}
      </div>

      {/* === SMART OPERATIONAL CARDS (TANPA NOMINAL UANG) === */}
      <div style={styles.cardGrid}>
        {/* KARTU 1: AKTIVITAS TRANSAKSI BULAN INI */}
        <div style={styles.mediumCard('#f0fdf4', '#10b981')}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={styles.mediumLabel}>📝 Transaksi Bulan Ini</span>
            <TrendingUp size={20} color="#10b981" />
          </div>
          <h2 style={{ ...styles.mediumValue, color: '#10b981' }}>
            {methodStats ? (methodStats.Tunai.nMasuk + methodStats.Transfer.nMasuk + methodStats.Tunai.nKeluar + methodStats.Transfer.nKeluar) : 0} <span style={{ fontSize: 14, fontWeight: 600 }}>Transaksi</span>
          </h2>
          <div style={styles.cardSplit}>
            <span>Pemasukan: <b>{methodStats ? (methodStats.Tunai.nMasuk + methodStats.Transfer.nMasuk) : 0}x</b></span>
            <span>Pengeluaran: <b>{methodStats ? (methodStats.Tunai.nKeluar + methodStats.Transfer.nKeluar) : 0}x</b></span>
          </div>
          <span style={{ display: 'block', fontSize: 10, color: '#047857', fontWeight: 700, marginTop: 6 }}>
            Aktivitas pencatatan kasir bulan berjalan ({namaBulanIni()}).
          </span>
        </div>

        {/* KARTU 2: SISWA PERLU PERPANJANGAN */}
        <div style={styles.mediumCard('#fff7ed', '#f97316')}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={styles.mediumLabel}>⏰ Paket Segera Berakhir</span>
            <Calendar size={20} color="#f97316" />
          </div>
          <h2 style={{ ...styles.mediumValue, color: '#f97316' }}>
            {expiringStudents.length} <span style={{ fontSize: 14, fontWeight: 600 }}>Siswa</span>
          </h2>
          <div style={styles.cardSplit}>
            <span>Jatuh tempo 7 hari ke depan</span>
          </div>
          <span style={{ display: 'block', fontSize: 10, color: '#c2410c', fontWeight: 700, marginTop: 6 }}>
            {expiringStudents.length > 0 ? 'Segera hubungi wali murid via WhatsApp di daftar bawah.' : 'Semua paket siswa dalam status aman.'}
          </span>
        </div>

        {/* KARTU 3: SISWA BARU MENUNGGU PEMBAYARAN */}
        <div style={styles.mediumCard('#eff6ff', '#3b82f6')}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={styles.mediumLabel}>📋 Pendaftaran Siswa Baru</span>
            <Users size={20} color="#3b82f6" />
          </div>
          <h2 style={{ ...styles.mediumValue, color: '#3b82f6' }}>
            {newStudents.length} <span style={{ fontSize: 14, fontWeight: 600 }}>Siswa</span>
          </h2>
          <div style={styles.cardSplit}>
            <span>Perlu konfirmasi & kelengkapan paket</span>
          </div>
          <span style={{ display: 'block', fontSize: 10, color: '#1d4ed8', fontWeight: 700, marginTop: 6 }}>
            {newStudents.length > 0 ? 'Ada siswa baru yang perlu diproses administrasinya.' : 'Seluruh data pendaftaran baru sudah lengkap.'}
          </span>
        </div>

        {/* KARTU 4: STATUS BRANKAS KASIR */}
        <div style={styles.mediumCard(stPlafon.melebihi ? '#fef2f2' : '#f8fafc', stPlafon.melebihi ? '#dc2626' : '#64748b')}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={styles.mediumLabel}>🛡️ Status Kasir & Brankas</span>
            <ShieldCheck size={20} color={stPlafon.melebihi ? '#dc2626' : '#10b981'} />
          </div>
          <h2 style={{ ...styles.mediumValue, color: stPlafon.melebihi ? '#dc2626' : '#1e293b', fontSize: 18 }}>
            {stPlafon.melebihi ? '⚠️ Wajib Serah Kas' : '✅ Operasional Aman'}
          </h2>
          <div style={styles.cardSplit}>
            <span>Setoran fisik kasir ke Owner: <b>Rutin Berkala</b></span>
          </div>
          <span style={{ display: 'block', fontSize: 10, color: stPlafon.melebihi ? '#991b1b' : '#64748b', fontWeight: 700, marginTop: 6 }}>
            {stPlafon.melebihi ? 'Uang tunai kasir melebihi batas operasional, segera serahkan ke Owner.' : 'Selalu catat setiap uang masuk dan keluar secara disiplin.'}
          </span>
        </div>
      </div>

      {/* 💡 PANDUAN PENTING UNTUK ADMIN */}
      <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '12px 16px', marginBottom: 20 }}>
        <h4 style={{ margin: '0 0 6px 0', fontSize: 13, fontWeight: 800, color: '#166534' }}>
          💡 SOP Standar Kasir & Administrasi Bimbel Gemilang:
        </h4>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#15803d', lineHeight: 1.6 }}>
          <li><b>Pembayaran Transfer:</b> Admin <u>wajib menulis nama pemilik rekening pengirim</u> (sesuai m-banking pengirim) dan meng-upload foto bukti transfer.</li>
          <li><b>Uang Tunai Kasir:</b> Seluruh uang tunai di brankas wajib diserahkan ke Owner secara berkala lewat serah terima fisik kasir.</li>
          <li><b>Kerahasiaan Keuangan:</b> Segala bentuk pencetakan laporan keuangan, rekap total omzet, dan kwitansi resmi berada di bawah wewenang Owner.</li>
        </ul>
      </div>

      {/* === 🚨 RADAR AUDIT KEBOCORAN KEUANGAN SISWA (LUNAS SEMU) === */}
      {selisihBukuStudents.length > 0 && (
        <div style={{
          background: '#fff7ed',
          border: '1.5px solid #f97316',
          borderRadius: 14,
          padding: '16px 18px',
          marginBottom: 20,
          boxShadow: '0 4px 12px rgba(249, 115, 22, 0.08)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#9a3412', fontWeight: 800, fontSize: 14 }}>
              <AlertTriangle size={20} color="#ea580c" />
              <span>🚨 Radar Audit: Ditemukan {selisihBukuStudents.length} Siswa Berstatus "Lunas Semu" / Selisih Buku Kas</span>
            </div>
            <span style={{ background: '#ea580c', color: '#fff', fontSize: 11, fontWeight: 800, padding: '4px 12px', borderRadius: 999 }}>
              Total Selisih: Rp {selisihBukuStudents.reduce((acc, s) => acc + s.selisih, 0).toLocaleString()}
            </span>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: '#7c2d12', lineHeight: 1.5 }}>
            Sistem mendeteksi siswa yang profilnya tercatat sudah membayar lebih banyak daripada kwitansi fisik di buku kas/bank.
            Kondisi ini berpotensi membuat siswa dianggap lunas padahal uang belum disetor wali murid.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {selisihBukuStudents.map(s => (
              <div key={s.id} style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: '#ffffff',
                border: '1px solid #fed7aa',
                borderRadius: 10,
                padding: '10px 14px',
                flexWrap: 'wrap',
                gap: 8
              }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13, color: '#1e293b' }}>
                    {s.nama} <span style={{ fontSize: 11, color: '#64748b', fontWeight: 400 }}>({s.studentId})</span>
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                    Tagihan: <b>Rp {s.totalTagihan.toLocaleString()}</b> • Di Profil: <span style={{ color: '#059669', fontWeight: 700 }}>Rp {s.totalBayar.toLocaleString()}</span> • Uang Riil Kwitansi: <b style={{ color: '#2563eb' }}>Rp {s.uangRiil.toLocaleString()}</b>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 10, color: '#9a3412', fontWeight: 700 }}>Selisih Semu</div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#dc2626' }}>- Rp {s.selisih.toLocaleString()}</div>
                  </div>
                  <button
                    onClick={() => navigate(`/admin/students/finance/${s.id}`)}
                    style={{
                      background: '#ea580c',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 8,
                      padding: '7px 12px',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    Buka & Sinkronkan <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === BARU: ALERT SISWA MASA AKTIF HABIS/AKAN HABIS === */}
      {expiringStudents.length > 0 && (
        <div style={styles.expiryBox}>
          <div style={styles.expiryHeader}>
            <Calendar size={18} />
            <strong>Masa Aktif Paket Habis / Akan Habis</strong>
            <span style={styles.expiryBadge}>{expiringStudents.length}</span>
          </div>
          <div style={styles.alertList}>
            {expiringStudents.map(s => (
              <div key={s.id} style={styles.alertItem}>
                <div>
                  <strong>{s.nama}</strong>
                  <span style={{fontSize: 10, color: '#94a3b8', marginLeft: 8}}>{s.studentId}</span>
                  {s.keringananAktif && s.keringananSampai && (
                    <span style={{
                      marginLeft: 8, fontSize: 10.5, fontWeight: 800,
                      background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d',
                      padding: '2px 7px', borderRadius: 999,
                    }}>
                      🛡️ Janji Bayar s.d. {s.keringananSampai}
                    </span>
                  )}
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
                  <span style={{fontWeight: 'bold', color: s.sudahHabis ? '#ef4444' : '#f59e0b', fontSize: 12}}>
                    {s.sudahHabis ? `⛔ Habis ${Math.abs(s.diffDays)} hari lalu` : `⏰ ${s.diffDays} hari lagi`}
                  </span>
                  {/* 🔥 BARU: tombol kirim pengingat WA -- kalau nomor HP
                      ortu gak ada di data siswa, tombol disembunyikan
                      (daripada nampilin tombol yang gak bisa dipakai). */}
                  {buildWaLink(s) && (
                    <a
                      href={buildWaLink(s)}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={styles.waBtn}
                    >
                      <MessageCircle size={12} /> WA
                    </a>
                  )}
                  <button
                    onClick={() => navigate(`/admin/students/finance/${s.id}`)}
                    style={{...styles.alertBtn, background: s.sudahHabis ? '#ef4444' : '#f59e0b'}}
                  >
                    Perpanjang <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === ALERT SISWA BARU BELUM BAYAR === */}
      {newStudents.length > 0 && (
        <div style={styles.alertBox}>
          <div style={styles.alertHeader}>
            <Users size={18} />
            <strong>Siswa Baru Belum Dicatat Keuangannya</strong>
            <span style={styles.alertBadge}>{newStudents.length}</span>
          </div>
          <div style={styles.alertList}>
            {newStudents.map(s => (
              <div key={s.id} style={styles.alertItem}>
                <div>
                  <strong>{s.nama}</strong>
                  <span style={{fontSize: 10, color: '#94a3b8', marginLeft: 8}}>{s.studentId}</span>
                  {s.keringananAktif && s.keringananSampai && (
                    <span style={{
                      marginLeft: 8, fontSize: 10.5, fontWeight: 800,
                      background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d',
                      padding: '2px 7px', borderRadius: 999,
                    }}>
                      🛡️ Janji Bayar s.d. {s.keringananSampai}
                    </span>
                  )}
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
                  <span style={{fontWeight: 'bold', color: '#ef4444', fontSize: 12}}>Menunggu Pembayaran</span>
                  <button 
                    onClick={() => navigate(`/admin/students/finance/${s.id}`)}
                    style={styles.alertBtn}
                  >
                    Catat Pembayaran <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === PANTAUAN JADWAL & TENGGAT CICILAN SISWA === */}
      {debtors.length > 0 && (
        <div style={styles.debtBox}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <div>
              <h3 style={{ ...styles.debtTitle, margin: 0 }}>📅 Pantauan Tenggat Cicilan Siswa ({debtors.length} Siswa)</h3>
              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                Urut otomatis dari yang melewati tenggat &amp; mendekati jatuh tempo — lengkap jadwal cicilan &amp; tombol WA pengingat ramah.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {debtors.filter((x) => x.urgensi === 'telat').length > 0 && (
                <span style={{ fontSize: 11, fontWeight: 800, color: '#b91c1c', background: '#fee2e2', border: '1px solid #fecaca', padding: '3px 9px', borderRadius: 999 }}>
                  ⛔ {debtors.filter((x) => x.urgensi === 'telat').length} Lewat Tenggat
                </span>
              )}
              {debtors.filter((x) => x.urgensi === 'hari_ini' || x.urgensi === 'segera').length > 0 && (
                <span style={{ fontSize: 11, fontWeight: 800, color: '#b45309', background: '#fef3c7', border: '1px solid #fde68a', padding: '3px 9px', borderRadius: 999 }}>
                  ⏰ {debtors.filter((x) => x.urgensi === 'hari_ini' || x.urgensi === 'segera').length} ≤7 Hari
                </span>
              )}
            </div>
          </div>

          <div style={styles.debtList}>
            {debtors.map((d, i) => {
              const cb = d.cicilanBerikutnya;
              const waLink = buatLinkWaPenagihan(d);
              const isTelat = d.urgensi === 'telat';
              const isSegera = d.urgensi === 'hari_ini' || d.urgensi === 'segera';
              return (
                <div
                  key={d.id || i}
                  style={{
                    ...styles.debtItem,
                    flexWrap: 'wrap',
                    background: isTelat ? '#fef2f2' : isSegera ? '#fffbeb' : '#f8fafc',
                    border: `1px solid ${isTelat ? '#fecaca' : isSegera ? '#fde68a' : '#e2e8f0'}`,
                  }}
                >
                  <div style={{
                    ...styles.debtRank(i),
                    background: isTelat ? '#dc2626' : isSegera ? '#d97706' : '#2563eb',
                  }}>
                    #{i + 1}
                  </div>

                  <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13, color: '#0f172a' }}>{d.nama}</strong>
                      <span style={{ fontSize: 10.5, color: '#64748b' }}>{d.kelas}</span>
                      {(d.durasiBulan > 0 || d.totalCicilan > 0) && (
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#334155', background: '#ffffff', border: '1px solid #cbd5e1', padding: '1px 7px', borderRadius: 999 }}>
                          {d.durasiBulan > 0 ? `Paket ${d.durasiBulan} Bln` : 'Cicilan'}{d.totalCicilan > 0 ? ` · ${d.sudahLunasCount}/${d.totalCicilan} Lunas` : ''}
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: 11.5, color: '#475569', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{
                        fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999,
                        background: isTelat ? '#fee2e2' : isSegera ? '#fef3c7' : '#dbeafe',
                        color: isTelat ? '#b91c1c' : isSegera ? '#b45309' : '#1d4ed8',
                      }}>
                        {isTelat ? '⛔' : isSegera ? '⏰' : '📅'} {d.labelTenggat}
                      </span>
                      {cb ? (
                        <span>
                          Cicilan ke-<b>{cb.bulanKe}{d.totalCicilan > 0 ? `/${d.totalCicilan}` : ''}</b> · Jatuh tempo <b>{cb.jatuhTempoLabel}</b> · <b>Rp {(cb.nominal || d.sisa).toLocaleString('id-ID')}</b>
                        </span>
                      ) : (
                        <span>Sisa tagihan: <b>Rp {d.sisa.toLocaleString('id-ID')}</b> (belum ada tanggal cicilan)</span>
                      )}
                    </div>

                    {d.belumLunasList && d.belumLunasList.length > 1 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
                        {d.belumLunasList.map((c) => (
                          <span
                            key={c.bulanKe}
                            style={{
                              fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 6,
                              background: c.isTelat ? '#fee2e2' : '#ffffff',
                              color: c.isTelat ? '#b91c1c' : '#475569',
                              border: `1px solid ${c.isTelat ? '#fca5a5' : '#cbd5e1'}`,
                            }}
                          >
                            Cicilan #{c.bulanKe}: {c.jatuhTempoPendek} (Rp {c.nominal.toLocaleString('id-ID')})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {waLink && (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={styles.waBtn}
                        title="Kirim pengingat WhatsApp hangat & profesional ke orang tua"
                      >
                        <MessageCircle size={12} /> WA Pengingat
                      </a>
                    )}
                    <button
                      onClick={() => navigate(`/admin/students/finance/${d.id}`)}
                      style={{ ...styles.debtBtn, background: '#1e3a8a', padding: '6px 11px', gap: 5, fontSize: 11, fontWeight: 700 }}
                      title="Buka halaman pembayaran cicilan siswa"
                    >
                      <CreditCard size={12} /> Catat Bayar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const styles = {
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  pageTitle: { margin: 0, color: '#1e293b', fontSize: 20 },
  privacyBtn: (on) => ({ 
    padding: '8px 16px', borderRadius: 20, border: '2px solid #1e293b',
    background: on ? '#1e293b' : 'white', color: on ? 'white' : '#1e293b',
    cursor: 'pointer', fontWeight: 'bold', fontSize: 12,
    display: 'flex', alignItems: 'center', gap: 6
  }),

  // Cards
  cardGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 15, marginBottom: 24 },
  bigCard: (bg) => ({ background: bg, padding: 20, borderRadius: 16, color: 'white', boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }),
  bigLabel: { display: 'block', fontSize: 11, opacity: 0.8, marginTop: 8, textTransform: 'uppercase', letterSpacing: 1 },
  bigValue: { margin: '8px 0', fontSize: 28, fontWeight: 'bold' },
  bigDetail: { display: 'flex', gap: 16, fontSize: 11, opacity: 0.8 },
  mediumCard: (bg, color) => ({ background: bg, padding: 16, borderRadius: 14, border: `1px solid ${color}30` }),
  mediumLabel: { display: 'block', fontSize: 11, color: '#64748b', marginTop: 6 },
  mediumValue: { margin: '6px 0', fontSize: 22, fontWeight: 'bold' },

  // 🔥 BARU: pecahan tunai/transfer kecil di dalam kartu Pemasukan/Pengeluaran
  cardSplit: { display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11, color: '#64748b', borderTop: '1px dashed rgba(0,0,0,0.08)', paddingTop: 8, marginTop: 4 },

  // 🔥 BARU: panel rincian uang tunai vs transfer bulan berjalan
  methodBox: { background: 'white', padding: 16, borderRadius: 14, boxShadow: '0 2px 8px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9', marginBottom: 20 },
  methodHeader: { display: 'flex', alignItems: 'center', gap: 8, color: '#1e293b', fontSize: 14, marginBottom: 12, flexWrap: 'wrap' },
  methodSub: { fontSize: 11, color: '#94a3b8', fontWeight: 600, background: '#f8fafc', padding: '3px 10px', borderRadius: 20, border: '1px solid #f1f5f9' },
  methodGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 },
  methodCard: (bg, color) => ({ background: bg, border: `1px solid ${color}35`, borderRadius: 12, padding: 14 }),
  methodTitle: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: '#1e293b', marginBottom: 10, flexWrap: 'wrap' },
  methodIcon: (bg) => ({ background: bg, width: 30, height: 30, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, flexShrink: 0 }),
  methodRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '4px 0', gap: 8 },
  methodNet: (color) => ({ marginTop: 8, paddingTop: 8, borderTop: `1px dashed ${color}55`, fontSize: 12, color: '#475569', display: 'flex', justifyContent: 'space-between' }),
  methodBadgePending: { fontSize: 9, fontWeight: 'bold', color: '#0f766e', background: '#ccfbf1', padding: '2px 8px', borderRadius: 20 },

  // Alert Siswa Baru
  alertBox: { background: '#fff7ed', border: '2px solid #f97316', padding: 16, borderRadius: 14, marginBottom: 20 },
  alertHeader: { display: 'flex', alignItems: 'center', gap: 8, color: '#c2410c', marginBottom: 12, fontSize: 14 },
  alertBadge: { background: '#f97316', color: 'white', padding: '2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 'bold' },
  alertList: { display: 'flex', flexDirection: 'column', gap: 8 },
  alertItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', background: 'white', borderRadius: 10, flexWrap: 'wrap', gap: 8 },
  alertBtn: { padding: '6px 12px', background: '#f97316', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 'bold', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 },

  // 🔥 BARU: alert masa aktif habis/akan habis -- pakai warna merah (beda
  // dari alertBox oranye "siswa baru") supaya keliatan beda urgensinya
  // sekilas mata, dan ditaruh PALING ATAS (sebelum alert lain) karena ini
  // paling mendesak (siswa yang paketnya udah expired berarti berpotensi
  // masih dianggap aktif belajar padahal harusnya udah diperpanjang/stop).
  expiryBox: { background: '#fef2f2', border: '2px solid #ef4444', padding: 16, borderRadius: 14, marginBottom: 20 },
  expiryHeader: { display: 'flex', alignItems: 'center', gap: 8, color: '#b91c1c', marginBottom: 12, fontSize: 14 },
  expiryBadge: { background: '#ef4444', color: 'white', padding: '2px 10px', borderRadius: 20, fontSize: 12, fontWeight: 'bold' },
  // 🔥 BARU: tombol kirim WA -- hijau khas WhatsApp, dibuat sebagai <a>
  // (bukan <button>) karena tujuannya buka link eksternal, bukan aksi
  // dalam aplikasi.
  waBtn: { padding: '6px 12px', background: '#25D366', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 'bold', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' },

  // Debtors
  debtBox: { background: 'white', padding: 16, borderRadius: 14, boxShadow: '0 2px 8px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9' },
  debtTitle: { margin: '0 0 12px 0', fontSize: 14, color: '#1e293b' },
  debtList: { display: 'flex', flexDirection: 'column', gap: 6 },
  debtItem: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: '#fef2f2', borderRadius: 10, border: '1px solid #fee2e2' },
  debtRank: (i) => ({ width: 28, height: 28, borderRadius: '50%', background: i === 0 ? '#ef4444' : '#f87171', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 'bold', flexShrink: 0 }),
  debtBtn: { padding: '6px 10px', background: '#ef4444', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center' }
};

export default FinanceDashboard;