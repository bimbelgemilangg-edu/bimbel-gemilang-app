// src/pages/admin/students/StudentFinance.jsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import SidebarAdmin from '../../../components/SidebarAdmin';
import { db } from '../../../firebase';
import { 
  doc, getDoc, collection, query, where, getDocs, 
  updateDoc, addDoc, serverTimestamp, writeBatch, limit
} from "firebase/firestore";
import { 
  ArrowLeft, CreditCard, CheckCircle, Clock, AlertCircle,
  Calendar, Home, ChevronRight, Wallet,
  DollarSign, Receipt, TrendingUp, X, Save,
  RefreshCw, PlusCircle, Edit3, ShieldAlert, Printer, Eye,
  Trash2, ShieldCheck, Lock, MessageCircle
} from 'lucide-react';
import { isKeringananAktif } from '../../../utils/statusAkunSiswa';
import { hapusLogDanSinkronkanSiswa } from '../../../utils/sinkronKeuanganSiswa';
// 🔥 BARU (modul rekonsiliasi & kwitansi): bukti transfer + kwitansi
// bernomor resmi untuk pembayaran & perpanjangan siswa.
import { uploadElearningFile } from '../../../services/uploadService';
import { KANAL } from '../../../utils/kanalUang';
import { ambilNomorKwitansiBerikutnya, cetakKwitansi, cetakLewatIframe, KERTAS_KWITANSI } from '../../../utils/kwitansi';
import { ambilNomorKartuCicilanBerikutnya, pastikanDanCetakKartuCicilan, htmlKartuCicilanRangkapDua } from '../../../utils/kartuCicilan';
import { buatLinkWaStrukBayar } from '../../../utils/penagihanCicilan';
import { bangunPenyesuaianTagihan } from '../../../utils/penyesuaianTagihan';
// 🔥 BARU (21 Okt 2026, keluhan owner: "paket bisa 2 bulan, 4, dll sesuai
// kadang promonya"): durasi perpanjangan bebas (preset 1/2/3/4/6/12/24 +
// custom 1–60) + PROMO BONUS BULAN ("bayar 2 dapat 3") + penyesuaian
// kesepakatan yang bisa membawa durasi paket baru. Logika murni di utils.
import PilihDurasiBulan from '../../../components/admin/PilihDurasiBulan';
import { rencanaPaketPromo, normalisasiDurasi, normalisasiBonus, tambahBulanKeTanggal, deteksiAbsensiMasaTelat } from '../../../utils/durasiPaket';
import {
  KODE_ALASAN_HARGA,
  LABEL_KODE_ALASAN,
  hitungPaketGemilangPro,
  tenorDefaultGemilangPro,
} from '../../../utils/hargaFleksibelUtils';
import {
  buatDaftarJatuhTempo,
  buatJadwalCicilan,
  bagiNominalEksak,
  terapkanPembayaranCicilan,
  geserTenggatCicilan,
  sinkronkanNominalBelumLunas,
  isBarisLunas,
} from '../../../utils/cicilanUtils';
// 🔥 BARU (hotfix 2026-10-13): pintu koreksi SATU baris buku besar (diskon /
// salah nominal / salah metode) + detektor "dua buku tidak cocok".
import DialogKoreksiTransaksi from '../../../components/DialogKoreksiTransaksi';
import { selisihRingkasanVsLedger, validasiAlasanKoreksi } from '../../../utils/koreksiNominalTransaksi';
// 🔥 BARU (2026-11-16): Pelacakan kuota sesi pertemuan English Course (8x sesi/bulan)
// dicocokkan otomatis dengan absensi guru & siswa (bukan habis tanggal kalender).
import { hitungKuotaEnglishCourse, isProgramEnglish, SESI_PER_BULAN_ENGLISH } from '../../../utils/kuotaEnglishCourse';
import InputRupiah from '../../../components/InputRupiah';

// 🔥 FIX BUG NYATA (zona waktu): "tanggal hari ini" untuk transaksi harus
// dihitung dari waktu LOKAL perangkat, bukan toISOString() (UTC) -- selama
// jam 00.00-06.59 WIB, UTC masih menunjukkan "kemarin", jadi pembayaran/
// perpanjangan yang dicatat dini hari akan bertanggal mundur sehari, dan
// tepat di tanggal 1 awal bulan malah jatuh ke BULAN LALU (transaksinya
// gak kelihatan di halaman admin yang dikunci ke bulan berjalan, tapi
// tetap kehitung di kas Owner -- angka antar halaman jadi gak cocok).
const tanggalLokalHariIni = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

const StudentFinance = () => {
  const navigate = useNavigate();
  const { id } = useParams();

  const [student, setStudent] = useState(null);
  const [tagihan, setTagihan] = useState(null);
  const [financeLogs, setFinanceLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [alertMsg, setAlertMsg] = useState(null);

  // Modal bayar cicilan/lunas
  const [showPayModal, setShowPayModal] = useState(false);
  const [payingIndex, setPayingIndex] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Tunai');
  const [isProcessing, setIsProcessing] = useState(false);
  // 🔥 BARU (modul rekonsiliasi): jejak pembayaran transfer -- nomor
  // referensi struk & foto bukti (wajib salah satu kalau metodenya
  // Transfer, supaya owner bisa mencocokkan dengan mutasi rekening).
  const [payRef, setPayRef] = useState('');
  const [payBukti, setPayBukti] = useState(null);
  // 🔥 BARU: jejak yang sama buat perpanjangan via transfer.
  const [perpanjangRef, setPerpanjangRef] = useState('');
  const [perpanjangBukti, setPerpanjangBukti] = useState(null);

  // Modal perpanjangan
  const [showPerpanjangModal, setShowPerpanjangModal] = useState(false);
  // 🔥 BARU: panel "Koreksi Data Paket" -- buat admin betulin LANGSUNG
  // kalau ada kesalahan input yang mengakibatkan salah satu field paket
  // (tagihan/dibayar/tanggal mulai/tanggal selesai/durasi/METODE BAYAR)
  // jadi keliru. BEDA dari "Perpanjang Paket" (yang selalu MENAMBAH ke
  // posisi sekarang) -- ini buat MENIMPA LANGSUNG ke nilai yang benar,
  // gak ngotak-ngatik riwayat transaksi sama sekali (lebih aman daripada
  // hapus-tambah transaksi lama yang bisa bikin runtut sejarah
  // pembayaran jadi kacau -- lihat penjelasan lengkap di tombol buka
  // panel ini).
  const [showKoreksiModal, setShowKoreksiModal] = useState(false);
  //  20 Okt: PENYESUAIAN HARGA BERBASIS KESEPAKATAN — penawaran/diskon/
  // paket pecah sah dicatat; cicilan dihitung ulang otomatis & kwitansi
  // tetap tercetak dari nominal riil yang diterima.
  const [showPenyesuaianModal, setShowPenyesuaianModal] = useState(false);
  // 🔥 21 Okt (durasi bebas + promo): `durasi` = durasi paket kesepakatan
  // (bulan, opsional) — paket promo 2/4/x bulan bisa menyesuaikan nominal
  // DAN lama paket sekaligus; kosong/0 = durasi tidak diubah.
  const [penyesuaianData, setPenyesuaianData] = useState({ kesepakatan: '', kodeAlasan: '', alasan: '', rincian: '', durasi: '' });
  const [isPenyesuaianProcessing, setIsPenyesuaianProcessing] = useState(false);
  const [koreksiData, setKoreksiData] = useState(null);
  const [isKoreksiProcessing, setIsKoreksiProcessing] = useState(false);
  // 🔥 BARU: log buku besar yang sedang dikoreksi nominal/metodenya lewat
  // pintu baru (DialogKoreksiTransaksi) -- null = dialog tertutup.
  const [koreksiTransaksiLog, setKoreksiTransaksiLog] = useState(null);
  const [rekeningBankTransfer, setRekeningBankTransfer] = useState('BSI');
  // Keringanan / Janji Bayar (buka akses belajar sementara tanpa mengubah status keuangan)
  const [showKeringananModal, setShowKeringananModal] = useState(false);
  const [keringananSampai, setKeringananSampai] = useState('');
  const [keringananAlasan, setKeringananAlasan] = useState('');
  const [isKeringananProcessing, setIsKeringananProcessing] = useState(false);
  // 🔥 BARU (Tahap 1 — 2027): Modal resmi Geser Tenggat Cicilan (Reschedule) + wajib alasan audit
  const [rescheduleModal, setRescheduleModal] = useState(null);
  const [isRescheduleProcessing, setIsRescheduleProcessing] = useState(false);
  // 🔥 BARU (Tahap 2 — 2027): Modal Sukses Bayar Cicilan (Segitiga Verifikasi: No. Kwitansi besar + Cetak Kwitansi + Kirim WA Struk + Cetak Ulang Kartu)
  const [suksesBayarModal, setSuksesBayarModal] = useState(null);
  // 🔥 BARU (Tahap 4 — 2027): Deteksi Absensi Masa Telat Bayar (tutup celah 12 hari gratis) + Status Cuti/Off Sementara
  const [absensiMasaTelat, setAbsensiMasaTelat] = useState(null);
  const [alasanOverrideTelat, setAlasanOverrideTelat] = useState('');
  const [showCutiModal, setShowCutiModal] = useState(false);
  const [alasanCuti, setAlasanCuti] = useState('');
  const [isCutiProcessing, setIsCutiProcessing] = useState(false);
  // 🔥 BARU: error alasan koreksi ditampilkan INLINE (merah, nempel di field),
  // bukan cuma toast 3,5 detik yang gampang kelewat (akar keluhan "klik
  // Simpan tapi gak terjadi apa-apa").
  const [alasanError, setAlasanError] = useState('');
  const [perpanjangData, setPerpanjangData] = useState({
    // 🔥 FIX BUG NYATA & BERBAHAYA (laporan langsung: "harusnya perpanjang
    // 1 bulan, kepencet jadi 3 bulan"): sebelumnya default `durasiTambah`
    // di sini adalah `3` -- jadi begitu modal "Perpanjang Paket" dibuka,
    // dropdown-nya SUDAH otomatis kepilih "3 Bulan" duluan, BUKAN "1
    // Bulan". Kalau admin gak sadar/gak sempat ngecek ulang pilihan yang
    // udah ke-pre-select itu (mengira defaultnya pasti opsi paling
    // sederhana/pertama), lalu langsung proses -- jadinya kebayar/
    // ketagih 3 bulan padahal maksudnya cuma 1 bulan. Ini kesalahan
    // finansial nyata yang bisa bikin siswa ketagih lebih dari
    // seharusnya, atau billing yang salah dicatat.
    // Sekarang `durasiTambah` DIKOSONGKAN (0 = "belum pilih") -- dropdown
    // WAJIB tampil "-- Pilih Durasi --" dulu, admin HARUS aktif memilih
    // sendiri sebelum bisa lanjut. Gak ada lagi opsi "keliru gara-gara
    // gak ngecek default".
    durasiTambah: 0,
    // 🔥 BARU (21 Okt, promo): bonus bulan GRATIS di luar bulan yang
    // dibayar ("bayar 2 dapat 3" → durasiTambah 2, bonusBulan 1). Tidak
    // ditagih, tapi MEMANJANGKAN tanggal selesai & durasi paket — dan
    // dicatat terstruktur di finance_logs supaya pembalikan transaksi
    // (TransactionHistory) tetap akurat.
    bonusBulan: 0,
    modeMulai: 'otomatis', // 'otomatis' | 'mulai_baru' | 'sambung_lama'
    tanggalMulaiManual: tanggalLokalHariIni(),
    abaikanSisaLama: false,
    metodeBayar: 'Tunai',
    tenor: 1,
    tanggalCicilan1: tanggalLokalHariIni(),
    customDueDates: []
  });
  // Tab modal terpadu Kelola Paket ('perpanjang' | 'upgrade')
  const [tabKelolaPaket, setTabKelolaPaket] = useState('perpanjang');
  
  // 🔥 Harga paket (di-cache)
  const [hargaPaket, setHargaPaket] = useState(0);
  const [namaPaketAktif, setNamaPaketAktif] = useState('');
  const [allPrices, setAllPrices] = useState(null);

  // 🔥 BARU: Modal Tambah Program Baru (Multi-Program, e.g. English Course, Matematika Khusus)
  const [showTambahProgramModal, setShowTambahProgramModal] = useState(false);
  const [tambahProgramData, setTambahProgramData] = useState({
    programType: 'English Course',
    level: 'Junior',
    durasiBulan: 1,
    nominalBulanan: 200000,
    tanggalMulai: tanggalLokalHariIni(),
    metodeBayar: 'Tunai',
    refTransfer: '',
    catatan: '',
  });
  const [tambahProgramBukti, setTambahProgramBukti] = useState(null);
  const [isTambahProgramProcessing, setIsTambahProgramProcessing] = useState(false);

  // 🔥 BARU: Modal Perpanjang Program Tambahan (Extra Program)
  const [showPerpanjangExtraModal, setShowPerpanjangExtraModal] = useState(false);
  const [selectedExtraProg, setSelectedExtraProg] = useState(null);
  const [extraPerpanjangData, setExtraPerpanjangData] = useState({
    durasiTambah: 1,
    nominal: 0,
    metodeBayar: 'Tunai',
    refTransfer: '',
  });
  const [extraPerpanjangBukti, setExtraPerpanjangBukti] = useState(null);
  const [isPerpanjangExtraProcessing, setIsPerpanjangExtraProcessing] = useState(false);

  // 🔥 BARU (2026-11-16): Data absensi guru & siswa untuk pelacakan kuota sesi English Course (8x/bulan)
  const [englishAttendance, setEnglishAttendance] = useState([]);
  const [englishTeacherLogs, setEnglishTeacherLogs] = useState([]);
  const [showModalRincianSesi, setShowModalRincianSesi] = useState(false);
  const [modalRincianData, setModalRincianData] = useState(null);

  // 🔥 BARU (2026-11-16): Modal Ganti / Upgrade Paket Siswa (Kasus Kanita dll: 1 bln -> 6 bln dengan Cicilan)
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeData, setUpgradeData] = useState({
    paketId: '',
    paketNama: '',
    durasiBulan: 6,
    tanggalMulai: tanggalLokalHariIni(),
    hargaPaketBaru: 1800000,
    metodeBayar: 'Cicilan',
    tenorCicilan: 3,
    bayarHariIni: 0,
    metodeBayarHariIni: 'Tunai',
    refTransfer: '',
    catatan: '',
    customDueDates: []
  });
  const [upgradeBukti, setUpgradeBukti] = useState(null);
  const [isUpgradeProcessing, setIsUpgradeProcessing] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const showAlert = (msg, duration = 3500) => {
    setAlertMsg(msg);
    setTimeout(() => setAlertMsg(null), duration);
  };

  // 🔥 FIX BUG PENTING: sebelumnya kode ini baca `prices[jenjang]?.[paket]`,
  // seolah-olah harga tersimpan sebagai object langsung (prices.sd.paket1).
  // Padahal struktur ASLI di Settings (sama seperti dipakai AddStudent.jsx
  // dan EditStudent.jsx) adalah ARRAY: prices.sd.packages = [{id, name, price}].
  // Akibatnya hargaPaket SELALU kebaca 0, jadi setiap "Perpanjang Paket"
  // menghitung tagihan Rp 0 — siswa dapat tambahan bulan gratis tanpa tertagih.
  // Sekarang dibaca dengan cara yang sama persis seperti AddStudent/EditStudent:
  // cari di dalam array packages/levels berdasarkan id paket siswa.
  const fetchHargaPaket = async () => {
    try {
      const settingsSnap = await getDoc(doc(db, "settings", "global_config"));
      if (settingsSnap.exists() && settingsSnap.data().prices) {
        const prices = settingsSnap.data().prices;
        setAllPrices(prices);

        if (student?.kategori === 'English') {
          const levelId = student?.paket || '';
          const levels = prices.english?.levels || [];
          const found = levels.find(l => l.id === levelId);
          setHargaPaket(found ? parseInt(found.price) || 0 : 0);
          setNamaPaketAktif(found?.name || '');
        } else {
          const jenjang = (student?.jenjang || 'sd').toLowerCase();
          const paketId = student?.paket || '';
          const packages = prices[jenjang]?.packages || [];
          const found = packages.find(p => p.id === paketId);
          setHargaPaket(found ? parseInt(found.price) || 0 : 0);
          setNamaPaketAktif(found?.name || '');
        }
      }
    } catch (e) { console.error("Error fetch harga:", e); }
  };

  // 🔥 FETCH ALL DATA
  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Cari student by doc ID
      const studentSnap = await getDoc(doc(db, "students", id));
      if (!studentSnap.exists()) {
        showAlert('❌ Siswa tidak ditemukan!');
        setTimeout(() => navigate('/admin/students'), 1500);
        return;
      }
      const studentData = { id: studentSnap.id, ...studentSnap.data() };
      setStudent(studentData);

      // 🔥 GUNAKAN studentId (KODE UNIK) UNTUK QUERY
      const kodeUnik = studentData.studentId || id;

      // 2. Fetch tagihan
      const qTagihan = query(
        collection(db, "finance_tagihan"), 
        where("studentId", "==", kodeUnik)
      );
      const tagihanSnap = await getDocs(qTagihan);
      if (!tagihanSnap.empty) {
        // Jika siswa punya >1 dokumen finance_tagihan (sisa data lama), selalu pilih dokumen TERBARU!
        const semuaTagihan = tagihanSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => {
            const msA = a.createdAt?.toMillis?.() || (typeof a.createdAt === 'number' ? a.createdAt : 0);
            const msB = b.createdAt?.toMillis?.() || (typeof b.createdAt === 'number' ? b.createdAt : 0);
            return msB - msA;
          });
        setTagihan(semuaTagihan[0]);
      } else {
        setTagihan(null);
      }

      // 3. Fetch finance logs
      // 🔥 FIX BUG NYATA: sebelumnya query ini gabung DUA filter kesamaan
      // (studentId, type) SEKALIGUS `orderBy("date")` -- kombinasi ini
      // WAJIB punya composite index khusus di Firestore. Kalau index itu
      // belum pernah dibuat di project (yang ternyata belum), query ini
      // SELALU GAGAL dilempar sebagai error -- ketangkep di catch,
      // muncul "Gagal memuat data", dan Riwayat Pembayaran jadi kosong
      // walau siswanya udah lunas (data pembayarannya BENERAN ADA, cuma
      // query buat nampilinnya yang gagal). Sekarang `orderBy` dihapus
      // dari query Firestore (gak butuh index khusus lagi, cuma 2 filter
      // kesamaan biasa) -- pengurutan "terbaru dulu" dipindah ke sisi
      // JavaScript setelah data berhasil diambil.
      const qLogs = query(
        collection(db, "finance_logs"),
        where("studentId", "==", kodeUnik),
        where("type", "==", "Pemasukan")
      );
      const logsSnap = await getDocs(qLogs);
      const logsData = logsSnap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      setFinanceLogs(logsData);

      // 4. Fetch data absensi & jurnal mengajar guru untuk kuota English Course (8x/bulan)
      try {
        const qAtt1 = query(collection(db, "attendance"), where("studentId", "==", kodeUnik));
        const [snapAtt1, snapTLogs] = await Promise.all([
          getDocs(qAtt1).catch(() => ({ docs: [] })),
          getDocs(collection(db, "teacher_logs")).catch(() => ({ docs: [] }))
        ]);
        let allAtt = snapAtt1.docs.map(d => ({ id: d.id, ...d.data() }));

        // Bila doc ID berbeda dengan kodeUnik, ambil juga absensi berbasis doc ID
        if (id && id !== kodeUnik) {
          const qAtt2 = query(collection(db, "attendance"), where("studentId", "==", id));
          const snapAtt2 = await getDocs(qAtt2).catch(() => ({ docs: [] }));
          allAtt = [...allAtt, ...snapAtt2.docs.map(d => ({ id: d.id, ...d.data() }))];
        }

        setEnglishAttendance(allAtt);
        setEnglishTeacherLogs(snapTLogs.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (errAtt) {
        console.warn("Gagal memuat absensi English Course:", errAtt);
      }

    } catch (error) { 
      console.error("Error:", error); 
      showAlert('❌ Gagal memuat data');
    }
    setLoading(false);
  };

  // fetchData sengaja cuma dipicu perubahan route id; memasukkannya ke deps
  // bikin loop (fetchData direcreate tiap render).
  useEffect(() => {
    if (id) fetchData();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  // 🔥 Fetch harga paket setelah student tersedia
  // Harga paket cuma perlu dimuat ulang saat ganti siswa, bukan tiap render.
  useEffect(() => {
    if (student) fetchHargaPaket();
  }, [student]); // eslint-disable-line react-hooks/exhaustive-deps

  // ===== HELPER =====
  const isAlreadyLunas = () => {
    if (!student) return false;
    return ((parseInt(student.totalTagihan || 0)) - (parseInt(student.totalBayar || 0))) <= 0;
  };

  const isPendaftaranLunas = () => {
    return student?.metodeBayar === 'Tunai' || student?.metodeBayar === 'Transfer';
  };

  const getSisaTagihan = () => {
    if (!student) return 0;
    return Math.max(0, (parseInt(student.totalTagihan || 0)) - (parseInt(student.totalBayar || 0)));
  };

  const getProgressPercent = () => {
    if (!student || !student.totalTagihan || student.totalTagihan === 0) return 100;
    return Math.min(100, Math.round((parseInt(student.totalBayar || 0) / parseInt(student.totalTagihan)) * 100));
  };

  const getInitials = (name) => {
    if (!name) return 'S';
    return name.split(' ').map(w => w[0]?.toUpperCase()).slice(0, 2).join('');
  };

  const getMasaStatus = () => {
    if (!student?.tanggalSelesai) return { label: 'Unknown', color: '#94a3b8', bg: '#f1f5f9' };
    const today = new Date(); today.setHours(0,0,0,0);
    const selesai = new Date(student.tanggalSelesai); selesai.setHours(0,0,0,0);
    const diffDays = Math.ceil((selesai - today) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return { label: 'HABIS', color: '#ef4444', bg: '#fee2e2' };
    if (diffDays <= 30) return { label: `${diffDays} hari lagi`, color: '#f59e0b', bg: '#fef3c7' };
    return { label: 'Aktif', color: '#10b981', bg: '#dcfce7' };
  };

  const getMasaStatusExtra = (tanggalSelesai) => {
    if (!tanggalSelesai) return { label: 'Unknown', color: '#94a3b8', bg: '#f1f5f9' };
    const today = new Date(); today.setHours(0,0,0,0);
    const selesai = new Date(tanggalSelesai); selesai.setHours(0,0,0,0);
    const diffDays = Math.ceil((selesai - today) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return { label: 'HABIS', color: '#ef4444', bg: '#fee2e2' };
    if (diffDays <= 30) return { label: `${diffDays} hari lagi`, color: '#f59e0b', bg: '#fef3c7' };
    return { label: 'Aktif', color: '#10b981', bg: '#dcfce7' };
  };

  // 🔥 HITUNG PERPANJANGAN (SYNCHRONOUS - pakai harga dari state)
  // 21 Okt (promo bonus bulan): rencana dihitung lewat util murni
  // rencanaPaketPromo — UANG hanya dari bulan bayar; bulan bonus gratis
  // tapi ikut memanjangkan tanggal selesai (clamp akhir bulan, bukan
  // setMonth meluber). Null = durasi belum/tidak valid dipilih.
  const rencanaPerpanjangSaatIni = () => rencanaPaketPromo({
    hargaPerBulan: hargaPaket,
    bulanBayar: perpanjangData.durasiTambah,
    bulanBonus: perpanjangData.bonusBulan,
    tanggalSelesaiLama: student?.tanggalSelesai || '',
    tanggalAcuan: tanggalLokalHariIni(),
    modeMulai: perpanjangData.modeMulai || 'otomatis',
    tanggalMulaiManual: perpanjangData.tanggalMulaiManual || tanggalLokalHariIni(),
  });

  const hitungDiskonLunasPerpanjangan = () => {
    const dur = parseInt(perpanjangData.durasiTambah || 0, 10) || 0;
    if (dur <= 0 || perpanjangData.metodeBayar === 'Cicilan') return 0;
    return hitungPaketGemilangPro({ hargaBulanan: hargaPaket, durasiBulan: dur }).diskonLunasResmi;
  };

  const hitungTotalPerpanjangan = () => {
    const normal = rencanaPerpanjangSaatIni()?.totalTagihan || 0;
    return Math.max(0, normal - hitungDiskonLunasPerpanjangan());
  };

  const hitungTotalCicilanPerpanjang = () => {
    const totalBaru = hitungTotalPerpanjangan();
    const sisaLama = perpanjangData.abaikanSisaLama ? 0 : getSisaTagihan();
    return totalBaru + sisaLama;
  };

  const hitungCicilanPerpanjang = (tenorOpsional = null) => {
    const t = tenorOpsional || perpanjangData.tenor || 1;
    const bagian = bagiNominalEksak(hitungTotalCicilanPerpanjang(), t);
    return bagian[0] || hitungTotalCicilanPerpanjang();
  };

  // Sinkronkan tenor baku Gemilang Pro saat metode Cicilan / durasi berubah di perpanjangan
  useEffect(() => {
    if (perpanjangData.metodeBayar === 'Cicilan' && perpanjangData.durasiTambah > 0) {
      const tenorBaku = tenorDefaultGemilangPro(perpanjangData.durasiTambah);
      setPerpanjangData(prev => (prev.tenor === tenorBaku ? prev : { ...prev, tenor: tenorBaku }));
    }
  }, [perpanjangData.metodeBayar, perpanjangData.durasiTambah]);

  // Hitung jatuh tempo cicilan perpanjangan (clamp akhir bulan murni, bebas bug setMonth/UTC)
  useEffect(() => {
    if (perpanjangData.metodeBayar === 'Cicilan' && perpanjangData.tenor > 0) {
      setPerpanjangData(prev => ({
        ...prev,
        customDueDates: buatDaftarJatuhTempo(prev.tanggalCicilan1, prev.tenor),
      }));
    }
  }, [perpanjangData.metodeBayar, perpanjangData.tenor, perpanjangData.tanggalCicilan1]);

  // ===== PERPANJANGAN =====
  // 🔥 BARU: buka panel koreksi, diisi otomatis dengan nilai SAAT INI
  // (biar admin cuma perlu ubah yang salah, bukan ngetik ulang semua dari
  // nol). 🔥 DITAMBAH: `metodeBayar` sekarang IKUT dimasukkan ke panel
  // koreksi -- sebelumnya panel ini cuma bisa koreksi nominal/tanggal/
  // durasi, TAPI kalau yang salah input justru METODE BAYAR-nya (misal
  // kepencet "Cicilan" padahal seharusnya "Tunai"/"Transfer", atau
  // sebaliknya), admin gak ada cara buat betulin -- padahal `metodeBayar`
  // ini yang menentukan status "Pendaftaran Lunas" (lihat
  // isPendaftaranLunas()) dan tombol "Bayar Lunas" muncul/tidaknya.
  const openKoreksiModal = () => {
    setKoreksiData({
      totalTagihan: student.totalTagihan || 0,
      totalBayar: student.totalBayar || 0,
      tanggalMulai: student.tanggalMulai || '',
      tanggalSelesai: student.tanggalSelesai || '',
      durasiBulan: student.durasiBulan || 0,
      metodeBayar: student.metodeBayar || 'Tunai',
      alasan: '',
    });
    setShowKoreksiModal(true);
  };

  // 🔥 BARU (2026-10-12): pintu masuk revisi dari DAFTAR SISWA.
  // ?koreksi=1 membuka panel koreksi begitu data siswa termuat, sehingga
  // admin tidak perlu berburu tombol di dalam halaman keuangan.
  useEffect(() => {
    if (!student) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('koreksi') === '1' && !koreksiData) {
      openKoreksiModal();
    }
    if (params.get('english') === '1' || params.get('tambah_program') === '1') {
      setShowTambahProgramModal(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student]);

  // 🔥 BARU: simpan koreksi -- MENIMPA LANGSUNG field-field paket siswa ke
  // nilai yang admin masukkan, TANPA menyentuh riwayat transaksi
  // (finance_logs) sama sekali. Ini SENGAJA beda dari "hapus transaksi di
  // Riwayat lalu berharap semuanya otomatis kebalikin" -- pendekatan itu
  // rapuh buat transaksi PENDAFTARAN (beda dari Perpanjangan Paket yang
  // udah punya mekanisme baliknya sendiri), karena satu transaksi
  // pendaftaran itu ngatur beberapa field sekaligus dan gak selalu jelas
  // "harus dibalikin ke apa" kalau udah ada transaksi LAIN yang numpuk di
  // atasnya. Koreksi langsung itu lebih jujur & transparan: admin lihat
  // sendiri semua field, tentuin nilai yang BENAR, dan sistem cuma
  // nyimpen itu -- gak nebak-nebak.
  const handleSimpanKoreksi = async () => {
    const alasanErr = validasiAlasanKoreksi(koreksiData.alasan);
    if (alasanErr) {
      setAlasanError(alasanErr);
      showAlert('⚠️ ' + alasanErr);
      return;
    }
    setAlasanError('');
    setIsKoreksiProcessing(true);
    try {
      // 🔒 KUNCI KEAMANAN (Tahap 1 — 2027): totalBayar TIDAK BOLEH diubah manual di sini
      // agar mustahil terjadi "Lunas Semu" (totalBayar naik tanpa uang riil di buku kas).
      // Uang masuk hanya boleh lewat tombol Bayar, koreksi baris transaksi, atau Sinkronkan Buku Kas.
      const totalTagihanBaru = parseInt(koreksiData.totalTagihan) || 0;
      const totalBayarTetap = parseInt(student.totalBayar || 0);
      const sisaTagihanBaru = Math.max(0, totalTagihanBaru - totalBayarTetap);

      const payload = {
        totalTagihan: totalTagihanBaru,
        totalBayar: totalBayarTetap,
        tanggalMulai: koreksiData.tanggalMulai,
        tanggalSelesai: koreksiData.tanggalSelesai,
        durasiBulan: parseInt(koreksiData.durasiBulan) || 0,
        metodeBayar: koreksiData.metodeBayar,
      };

      const batch = writeBatch(db);
      batch.update(doc(db, "students", id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });

      // Sinkronkan finance_tagihan otomatis jika ada, agar sum(belumLunas) === sisaTagihanBaru
      if (tagihan?.id) {
        const detLama = Array.isArray(tagihan.detailCicilan) ? tagihan.detailCicilan : [];
        const detSinkron = sinkronkanNominalBelumLunas(detLama, sisaTagihanBaru);
        batch.update(doc(db, "finance_tagihan", tagihan.id), {
          totalTagihan: totalTagihanBaru,
          sisaTagihan: sisaTagihanBaru,
          ...(detSinkron.length > 0 ? { detailCicilan: detSinkron } : {}),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(collection(db, "koreksi_data_log")), {
        studentId: student?.studentId || id,
        namaSiswa: student?.nama || '',
        jenis: 'koreksi_data_paket',
        sebelum: {
          totalTagihan: student.totalTagihan || 0,
          totalBayar: totalBayarTetap,
          tanggalMulai: student.tanggalMulai || '',
          tanggalSelesai: student.tanggalSelesai || '',
          durasiBulan: student.durasiBulan || 0,
          metodeBayar: student.metodeBayar || 'Tunai',
        },
        sesudah: payload,
        alasan: koreksiData.alasan.trim(),
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      showAlert('✅ Data paket berhasil dikoreksi & tagihan cicilan ikut tersinkron!');
      setShowKoreksiModal(false);
      fetchData();
    } catch (error) {
      showAlert('❌ Gagal menyimpan koreksi: ' + error.message);
    }
    setIsKoreksiProcessing(false);
  };

  // 🔥 FITUR REKONSILIASI KEUANGAN (Penyelamat Kebocoran Kas):
  // Mengembalikan totalBayar siswa persis sesuai riwayat uang kas/bank riil di
  // buku besar (finance_logs), memulihkan sisa tagihan, dan merapikan baris cicilan.
  const handleSinkronkanKeBukuBesar = async () => {
    if (!student) return;
    const totalTagihanSiswa = parseInt(student.totalTagihan || 0);

    // Hitung akumulasi uang riil dari buku besar siklus paket ini
    const tMulai = student.tanggalMulai ? String(student.tanggalMulai).slice(0, 10) : '';
    const logsSiklus = tMulai
      ? financeLogs.filter(l => l && l.type !== 'Transfer' && l.method !== 'Cicilan' && (l.date || '') >= tMulai)
      : financeLogs.filter(l => l && l.type !== 'Transfer' && l.method !== 'Cicilan');

    const logsValid = logsSiklus.length > 0
      ? logsSiklus
      : financeLogs.filter(l => l && l.type !== 'Transfer' && l.method !== 'Cicilan');

    const uangRiil = logsValid.reduce((s, l) => s + (Math.round(Number(l.amount) || 0)), 0);
    const sisaRiil = Math.max(0, totalTagihanSiswa - uangRiil);

    const konfirmasi = window.confirm(
      `⚠️ REKONSILIASI BUKU KAS DENGAN DATA SISWA:\n\n` +
      `Siswa: ${student.nama} (${student.studentId || '-'})\n` +
      `• Total Tagihan Paket: Rp ${totalTagihanSiswa.toLocaleString()}\n` +
      `• Uang Riil Diterima di Kwitansi/Buku Kas: Rp ${uangRiil.toLocaleString()} (${logsValid.length} kwitansi)\n` +
      `• Tercatat Saat Ini di Ringkasan: Rp ${(student.totalBayar || 0).toLocaleString()}\n\n` +
      `Sistem akan mengembalikan Total Dibayar menjadi Rp ${uangRiil.toLocaleString()} dan memulihkan Sisa Tagihan Rp ${sisaRiil.toLocaleString()} agar siswa tidak dianggap Lunas secara keliru.\n\n` +
      `Lanjutkan sinkronisasi?`
    );
    if (!konfirmasi) return;

    setIsProcessing(true);
    try {
      const batch = writeBatch(db);

      // 1. Update students doc
      batch.update(doc(db, "students", id), {
        totalBayar: uangRiil
      });

      // 2. Update finance_tagihan doc jika ada
      if (tagihan) {
        const detailAman = Array.isArray(tagihan.detailCicilan) ? [...tagihan.detailCicilan] : [];
        const nCicilan = detailAman.length || 1;
        const nominalRata = Math.round(totalTagihanSiswa / nCicilan);

        let sisaUang = uangRiil;
        const cicilanBaru = detailAman.map((c, i) => {
          const targetNominal = (i === nCicilan - 1)
            ? totalTagihanSiswa - (nominalRata * (nCicilan - 1))
            : nominalRata;

          if (sisaUang >= targetNominal && targetNominal > 0) {
            sisaUang -= targetNominal;
            return {
              ...c,
              nominal: targetNominal,
              status: 'Lunas',
              tanggalBayar: c.tanggalBayar || logsValid[i]?.date || tanggalLokalHariIni()
            };
          } else {
            sisaUang = 0;
            return {
              ...c,
              nominal: targetNominal,
              status: 'Belum Lunas',
              tanggalBayar: null
            };
          }
        });

        batch.update(doc(db, "finance_tagihan", tagihan.id), {
          totalTagihan: totalTagihanSiswa,
          sisaTagihan: sisaRiil,
          detailCicilan: cicilanBaru
        });
      }

      // 3. Catat audit trail ke koreksi_data_log
      batch.set(doc(collection(db, "koreksi_data_log")), {
        studentId: student?.studentId || id,
        namaSiswa: student?.nama || '',
        sebelum: {
          totalTagihan: student.totalTagihan || 0,
          totalBayar: student.totalBayar || 0,
        },
        sesudah: {
          totalTagihan: totalTagihanSiswa,
          totalBayar: uangRiil,
        },
        alasan: `Sinkronisasi otomatis ringkasan dengan buku kas (selisih semu dipulihkan). Sisa tagihan Rp ${sisaRiil.toLocaleString()} aktif kembali.`,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      showAlert(`✅ Berhasil disinkronkan! Total Dibayar dikembalikan ke Rp ${uangRiil.toLocaleString()}. Sisa tagihan Rp ${sisaRiil.toLocaleString()} aktif kembali.`);
      fetchData();
    } catch (err) {
      console.error(err);
      showAlert(`❌ Gagal sinkronisasi: ${err.message}`);
    }
    setIsProcessing(false);
  };

  // ===== FITUR MULTI-PROGRAM / PAKET TAMBAHAN (ENGLISH COURSE, DLL) =====
  const handleSimpanProgramBaru = async (e) => {
    e.preventDefault();
    const durasi = parseInt(tambahProgramData.durasiBulan) || 0;
    const nominalBln = parseInt(tambahProgramData.nominalBulanan) || 0;
    const totalNominal = durasi * nominalBln;

    if (durasi <= 0) return showAlert('❌ Durasi program minimal 1 bulan!');
    if (totalNominal <= 0) return showAlert('❌ Nominal biaya program harus lebih dari 0!');
    if (tambahProgramData.metodeBayar === 'Transfer' && !tambahProgramData.refTransfer.trim()) {
      return showAlert('⛔ Pembayaran via Transfer WAJIB mengisi Nama Pemilik Rekening Pengirim (sesuai mutasi m-banking)!');
    }

    setIsTambahProgramProcessing(true);
    try {
      const today = tanggalLokalHariIni();
      const tglMulai = tambahProgramData.tanggalMulai || today;
      const tglSelesai = tambahBulanKeTanggal(tglMulai, durasi);
      const kodeUnik = student?.studentId || id;

      let buktiUrl = '';
      if (tambahProgramBukti) {
        const up = await uploadElearningFile(tambahProgramBukti, `bukti_transfer/${today.replace(/-/g, '')}`);
        if (up?.success && up.downloadURL) buktiUrl = up.downloadURL;
      }

      const noKwitansi = await ambilNomorKwitansiBerikutnya(new Date(`${today}T00:00:00`));
      const progId = `prog_${Date.now()}`;
      const namaProgramFinal = tambahProgramData.programType === 'English Course'
        ? `English Course (${tambahProgramData.level})`
        : tambahProgramData.programType;

      const programBaru = {
        id: progId,
        namaProgram: namaProgramFinal,
        programType: tambahProgramData.programType,
        level: tambahProgramData.level || '-',
        durasiBulan: durasi,
        tanggalMulai: tglMulai,
        tanggalSelesai: tglSelesai,
        nominalBulanan: nominalBln,
        totalBiaya: totalNominal,
        metodeBayar: tambahProgramData.metodeBayar,
        refTransfer: tambahProgramData.refTransfer.trim(),
        status: 'Aktif',
        createdAt: new Date().toISOString()
      };

      const existingExtra = Array.isArray(student.extraPrograms) ? student.extraPrograms : [];
      let existingSubjects = Array.isArray(student.enrolledSubjects) ? [...student.enrolledSubjects] : [];
      if (tambahProgramData.programType === 'English Course') {
        if (!existingSubjects.includes('bing')) existingSubjects.push('bing');
        if (!existingSubjects.includes('prog_engc')) existingSubjects.push('prog_engc');
      } else if (tambahProgramData.programType.toLowerCase().includes('matematika')) {
        if (!existingSubjects.includes('mat')) existingSubjects.push('mat');
      }

      const newTagihan = (parseInt(student.totalTagihan) || 0) + totalNominal;
      const newBayar = (parseInt(student.totalBayar) || 0) + totalNominal;

      const batch = writeBatch(db);

      const logRef = doc(collection(db, "finance_logs"));
      batch.set(logRef, {
        studentId: kodeUnik,
        namaSiswa: student?.nama || '',
        date: today,
        type: 'Pemasukan',
        category: 'Perpanjangan Paket',
        amount: totalNominal,
        method: tambahProgramData.metodeBayar,
        note: `Pendaftaran Paket Tambahan: ${namaProgramFinal} (${durasi} Bulan s.d ${tglSelesai})` + (tambahProgramData.refTransfer.trim() ? ` [Rek. Pengirim: ${tambahProgramData.refTransfer.trim()}]` : ''),
        kanal: tambahProgramData.metodeBayar === 'Tunai' ? KANAL.KAS_ADMIN : KANAL.BANK,
        refTransfer: tambahProgramData.refTransfer.trim(),
        buktiUrl,
        noKwitansi,
        statusRekonsiliasi: tambahProgramData.metodeBayar === 'Transfer' ? 'pending' : '',
        extraProgramId: progId,
        createdAt: serverTimestamp()
      });

      batch.update(doc(db, "students", id), {
        extraPrograms: [...existingExtra, programBaru],
        enrolledSubjects: existingSubjects,
        totalTagihan: newTagihan,
        totalBayar: newBayar,
        keringananAktif: false,
        updatedAt: serverTimestamp()
      });

      await batch.commit();

      showAlert(`✅ Program ${namaProgramFinal} berhasil diaktifkan! Kwitansi ${noKwitansi} dibuat.`);
      setShowTambahProgramModal(false);
      setTambahProgramBukti(null);
      fetchData();
    } catch (err) {
      console.error(err);
      showAlert('❌ Gagal mendaftarkan program: ' + err.message);
    }
    setIsTambahProgramProcessing(false);
  };

  const openPerpanjangExtraModal = (prog) => {
    setSelectedExtraProg(prog);
    setExtraPerpanjangData({
      durasiTambah: 1,
      nominal: prog.nominalBulanan || 200000,
      metodeBayar: 'Tunai',
      refTransfer: '',
    });
    setExtraPerpanjangBukti(null);
    setShowPerpanjangExtraModal(true);
  };

  const handleSimpanPerpanjangExtra = async (e) => {
    e.preventDefault();
    if (!selectedExtraProg) return;

    const durasi = parseInt(extraPerpanjangData.durasiTambah) || 0;
    const nominal = parseInt(extraPerpanjangData.nominal) || 0;
    if (durasi <= 0) return showAlert('❌ Durasi perpanjangan minimal 1 bulan!');
    if (nominal <= 0) return showAlert('❌ Nominal harus lebih dari 0!');
    if (extraPerpanjangData.metodeBayar === 'Transfer' && !extraPerpanjangData.refTransfer.trim()) {
      return showAlert('⛔ Perpanjangan via Transfer WAJIB mengisi Nama Pemilik Rekening Pengirim!');
    }

    setIsPerpanjangExtraProcessing(true);
    try {
      const today = tanggalLokalHariIni();
      const tglAcuan = (selectedExtraProg.tanggalSelesai && selectedExtraProg.tanggalSelesai > today)
        ? selectedExtraProg.tanggalSelesai
        : today;
      const newTglSelesai = tambahBulanKeTanggal(tglAcuan, durasi);
      const kodeUnik = student?.studentId || id;

      let buktiUrl = '';
      if (extraPerpanjangBukti) {
        const up = await uploadElearningFile(extraPerpanjangBukti, `bukti_transfer/${today.replace(/-/g, '')}`);
        if (up?.success && up.downloadURL) buktiUrl = up.downloadURL;
      }

      const noKwitansi = await ambilNomorKwitansiBerikutnya(new Date(`${today}T00:00:00`));

      const updatedExtra = (student.extraPrograms || []).map(p => {
        if (p.id === selectedExtraProg.id) {
          return {
            ...p,
            durasiBulan: (p.durasiBulan || 0) + durasi,
            tanggalSelesai: newTglSelesai,
            totalBiaya: (p.totalBiaya || 0) + nominal,
            metodeBayar: extraPerpanjangData.metodeBayar,
            refTransfer: extraPerpanjangData.refTransfer.trim(),
            status: 'Aktif',
            updatedAt: new Date().toISOString()
          };
        }
        return p;
      });

      const newTagihan = (parseInt(student.totalTagihan) || 0) + nominal;
      const newBayar = (parseInt(student.totalBayar) || 0) + nominal;

      const batch = writeBatch(db);

      const logRef = doc(collection(db, "finance_logs"));
      batch.set(logRef, {
        studentId: kodeUnik,
        namaSiswa: student?.nama || '',
        date: today,
        type: 'Pemasukan',
        category: 'Perpanjangan Paket',
        amount: nominal,
        method: extraPerpanjangData.metodeBayar,
        note: `Perpanjangan Paket Tambahan: ${selectedExtraProg.namaProgram} (+${durasi} Bulan s.d ${newTglSelesai})` + (extraPerpanjangData.refTransfer.trim() ? ` [Rek. Pengirim: ${extraPerpanjangData.refTransfer.trim()}]` : ''),
        kanal: extraPerpanjangData.metodeBayar === 'Tunai' ? KANAL.KAS_ADMIN : KANAL.BANK,
        refTransfer: extraPerpanjangData.refTransfer.trim(),
        buktiUrl,
        noKwitansi,
        statusRekonsiliasi: extraPerpanjangData.metodeBayar === 'Transfer' ? 'pending' : '',
        extraProgramId: selectedExtraProg.id,
        createdAt: serverTimestamp()
      });

      batch.update(doc(db, "students", id), {
        extraPrograms: updatedExtra,
        totalTagihan: newTagihan,
        totalBayar: newBayar,
        keringananAktif: false,
        updatedAt: serverTimestamp()
      });

      await batch.commit();

      showAlert(`✅ Paket ${selectedExtraProg.namaProgram} diperpanjang s.d ${newTglSelesai}! Kwitansi ${noKwitansi} dibuat.`);
      setShowPerpanjangExtraModal(false);
      setSelectedExtraProg(null);
      setExtraPerpanjangBukti(null);
      fetchData();
    } catch (err) {
      console.error(err);
      showAlert('❌ Gagal memperpanjang program: ' + err.message);
    }
    setIsPerpanjangExtraProcessing(false);
  };

  // === KERINGANAN / JANJI BAYAR (AKSES BELAJAR SEMENTARA TANPA UBAH KEUANGAN) ===
  const hitungTanggalPlusHari = (jumlahHari) => {
    const dt = new Date();
    dt.setDate(dt.getDate() + jumlahHari);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const openKeringananModal = () => {
    setKeringananSampai(student?.keringananSampai || hitungTanggalPlusHari(5));
    setKeringananAlasan(student?.keringananAlasan || '');
    setShowKeringananModal(true);
  };

  const handleSimpanKeringanan = async (e) => {
    e.preventDefault();
    if (!keringananSampai) {
      showAlert('⚠️ Pilih tanggal batas keringanan terlebih dahulu.');
      return;
    }
    setIsKeringananProcessing(true);
    try {
      const today = tanggalLokalHariIni();
      const batch = writeBatch(db);
      batch.update(doc(db, 'students', id), {
        keringananAktif: true,
        keringananSampai,
        keringananAlasan: keringananAlasan.trim() || 'Janji bayar orang tua',
        keringananDiberikanPada: today,
        updatedAt: serverTimestamp(),
      });
      const auditRef = doc(collection(db, 'koreksi_data_log'));
      batch.set(auditRef, {
        jenis: 'keringanan_akses',
        studentId: student?.studentId || id,
        namaSiswa: student?.nama || '',
        keringananSampai,
        alasan: keringananAlasan.trim() || 'Janji bayar orang tua',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      showAlert(`✅ Keringanan akses aktif s.d. ${keringananSampai}! Status tagihan/keuangan tetap aman.`);
      setShowKeringananModal(false);
      fetchData();
    } catch (err) {
      showAlert('❌ Gagal menyimpan keringanan: ' + err.message);
    }
    setIsKeringananProcessing(false);
  };

  const handleBatalkanKeringanan = async () => {
    if (!window.confirm('Cabut keringanan akses sementara siswa ini? Jika masa aktif habis/terblokir, akses belajar akan langsung terkunci kembali.')) return;
    try {
      await updateDoc(doc(db, 'students', id), {
        keringananAktif: false,
        updatedAt: serverTimestamp(),
      });
      showAlert('🔒 Keringanan akses dicabut.');
      fetchData();
    } catch (err) {
      showAlert('❌ Gagal mencabut keringanan: ' + err.message);
    }
  };

  // ===== TAHAP 4 (2027): STATUS RESMI CUTI / OFF SEMENTARA =====
  // Menjaga riwayat rapor/nilai & piutang lama tetap utuh tanpa membanjiri daftar "Masa Aktif Habis".
  const handleSimpanCuti = async (e) => {
    e.preventDefault();
    if (alasanCuti.trim().length < 4) {
      return showAlert('⚠️ Isi alasan cuti / off sementara (min. 4 karakter) untuk catatan riwayat.');
    }
    setIsCutiProcessing(true);
    try {
      const today = tanggalLokalHariIni();
      const batch = writeBatch(db);
      batch.update(doc(db, 'students', id), {
        status: 'Cuti',
        isBlocked: true,
        keringananAktif: false,
        cutiSejak: today,
        alasanCuti: alasanCuti.trim(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(collection(db, 'koreksi_data_log')), {
        jenis: 'cuti_siswa',
        studentId: student?.studentId || id,
        namaSiswa: student?.nama || '',
        cutiSejak: today,
        alasan: alasanCuti.trim(),
        sisaTagihanSaatCuti: getSisaTagihan(),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      showAlert(`⏸️ ${student.nama} resmi ditandai Cuti / Off Sementara (riwayat rapor & piutang tetap terjaga).`);
      setShowCutiModal(false);
      setAlasanCuti('');
      fetchData();
    } catch (err) {
      showAlert('❌ Gagal menyimpan status cuti: ' + err.message);
    }
    setIsCutiProcessing(false);
  };

  const handleAktifkanDariCuti = async () => {
    if (!window.confirm(`Aktifkan kembali ${student?.nama} dari status Cuti? Setelah ini silakan lanjutkan lewat tombol Perpanjang Paket jika periode belajar baru dimulai.`)) return;
    try {
      await updateDoc(doc(db, 'students', id), {
        status: 'Aktif',
        isBlocked: false,
        updatedAt: serverTimestamp(),
      });
      showAlert('✅ Status siswa diaktifkan kembali.');
      fetchData();
    } catch (err) {
      showAlert('❌ Gagal mengaktifkan siswa: ' + err.message);
    }
  };

  const handleHapusTransaksiSiswa = async (log) => {
    const label = `${log.note || log.category} (Rp ${(log.amount || 0).toLocaleString()})`;
    if (!window.confirm(`Hapus transaksi salah input ini?\n\n${label}\n\nSaldo dibayar siswa akan dihitung ulang, dan jika tidak ada pembayaran valid yang menutupi masa aktif, akun siswa otomatis terblokir kembali.`)) {
      return;
    }
    try {
      const res = await hapusLogDanSinkronkanSiswa(db, log.id, 'Admin Keuangan Siswa');
      if (res.autoBlocked) {
        showAlert('🗑️ Transaksi dihapus & akun siswa OTOMATIS TERBLOKIR karena tidak ada pembayaran aktif yang tersisa.');
      } else {
        showAlert('🗑️ Transaksi berhasil dihapus & data keuangan siswa disinkronkan.');
      }
      fetchData();
    } catch (err) {
      showAlert('❌ Gagal menghapus transaksi: ' + err.message);
    }
  };

  const handleHapusExtraProgram = async (progId, namaProg) => {
    if (!window.confirm(`Yakin ingin menonaktifkan program ${namaProg}? Riwayat pembayaran tidak akan dihapus.`)) return;
    try {
      const updatedExtra = (student.extraPrograms || []).map(p => {
        if (p.id === progId) return { ...p, status: 'Nonaktif' };
        return p;
      });
      await updateDoc(doc(db, "students", id), {
        extraPrograms: updatedExtra,
        updatedAt: serverTimestamp()
      });
      showAlert(`✅ Program ${namaProg} dinonaktifkan.`);
      fetchData();
    } catch (e) {
      showAlert('❌ Gagal: ' + e.message);
    }
  };

  const handlePerpanjang = async (e) => {
    e.preventDefault();

    // 🔥 GUARD BARU (langsung terkait fix default durasi di atas): kalau
    // admin belum sempat pilih durasi sama sekali (masih di "-- Pilih
    // Durasi --" / nilai 0), TOLAK proses -- daripada nebak "berarti
    // maksudnya 0 bulan" atau kejadian bug lama lagi (durasi kepencet gak
    // sengaja). Admin WAJIB pilih durasi secara sadar dulu.
    if (!perpanjangData.durasiTambah || perpanjangData.durasiTambah <= 0) {
      return showAlert('❌ Pilih durasi perpanjangan dulu!');
    }

    // 🔥 GUARD BARU: kalau harga paket ternyata 0 (misal karena paket sudah
    // dihapus dari Settings), JANGAN lanjutkan transaksi senilai Rp 0 —
    // ini mencegah bug lama (perpanjangan gratis) terulang lewat jalur lain.
    if (hargaPaket <= 0) {
      return showAlert('❌ Harga paket tidak ditemukan/Rp 0. Cek pengaturan harga paket di menu Settings sebelum memperpanjang.');
    }

    // 🔥 BARU (modul rekonsiliasi): perpanjangan via TRANSFER BANK wajib
    // punya jejak (nomor struk atau foto bukti) -- sama seperti pembayaran.
    if (perpanjangData.metodeBayar === 'Transfer' && !perpanjangRef.trim()) {
      return showAlert('⛔ Perpanjangan via Transfer WAJIB mengisi Nama Pemilik Rekening Pengirim (sesuai mutasi m-banking)!');
    }
    if (perpanjangData.metodeBayar === 'Transfer' && !perpanjangRef.trim() && !perpanjangBukti) {
      return showAlert('⛔ Perpanjangan transfer WAJIB diisi No. Referensi struk ATAU upload foto bukti transfer -- buat dicocokkan owner dengan mutasi rekening.');
    }

    // 🔒 TAHAP 4: Guard anti "12 hari gratis" — jika terdeteksi hadir saat masa telat bayar
    // namun admin tetap memilih Mulai Baru (menggeser tanggal siklus), WAJIB isi alasan audit Owner!
    const isOverrideTelat = Boolean(absensiMasaTelat?.wajibSambungLama && perpanjangData.modeMulai !== 'sambung_lama');
    if (isOverrideTelat && alasanOverrideTelat.trim().length < 5) {
      return showAlert('⛔ Terdeteksi kehadiran selama masa telat bayar! Jika tetap ingin Mulai Baru (menggeser tanggal siklus), WAJIB isi alasan pengecualian minimal 5 karakter untuk Radar Owner.');
    }

    setIsProcessing(true);
    try {
      const rencana = rencanaPerpanjangSaatIni();
      if (!rencana) {
        setIsProcessing(false);
        return showAlert('❌ Durasi perpanjangan tidak valid!');
      }
      const diskonLunasResmi = hitungDiskonLunasPerpanjangan();
      const totalPerpanjangan = Math.max(0, rencana.totalTagihan - diskonLunasResmi);
      const bulanTotal = rencana.bulanTotal;
      const today = tanggalLokalHariIni();
      const kodeUnik = student?.studentId || id;

      // 🔥 Upload bukti transfer dulu (kalau ada) -- gagal upload = gagal
      // semua (writeBatch di bawah belum dijalankan).
      let buktiUrlPerpanjang = '';
      if (perpanjangBukti) {
        const hasil = await uploadElearningFile(perpanjangBukti, `bukti_transfer/${today.replace(/-/g, '')}`);
        if (hasil?.success && hasil.downloadURL) buktiUrlPerpanjang = hasil.downloadURL;
        else throw new Error('Upload bukti gagal: ' + (hasil?.error || 'tidak ada URL'));
      }

      // 🔥 BARU (modul kwitansi & amortisasi): perpanjangan LUNAS (Tunai/
      // Transfer) = uang riil diterima -> langsung terbit kwitansi bernomor.
      // Jalur CICILAN = baru komitmen, belum ada uang -> TIDAK ada kwitansi
      // (kwitansi terbit nanti tiap kali cicilannya beneran dibayar).
      const noKwitansiPerpanjang = perpanjangData.metodeBayar !== 'Cicilan'
        ? await ambilNomorKwitansiBerikutnya(new Date(`${today}T00:00:00`))
        : '';

      // 1. Tanggal mulai & selesai baru — SELALU SINKRON 100% dari rencanaPaketPromo
      // (mode 'mulai_baru' untuk siswa lanjut setelah off/cuti, 'sambung_lama' jika sambung periode).
      const newMulaiStr = rencana.tanggalMulaiBaru || today;
      const newSelesaiStr = rencana.tanggalSelesaiBaru || today;

      // 2. Hitung nilai baru buat students
      // 🔥 FIX SIKLUS PAKET BERJALAN (2026-11-16):
      // Kartu tagihan siswa mencerminkan PAKET BERJALAN, bukan akumulasi investasi seumur hidup.
      // Sisa tagihan lama yang belum lunas (bila ada) tetap dibawa kecuali admin mencentang tutup/putihkan masa off.
      const sisaTagihanLama = perpanjangData.abaikanSisaLama
        ? 0
        : Math.max(0, (parseInt(student.totalTagihan || 0)) - (parseInt(student.totalBayar || 0)));
      const newTotalTagihan = totalPerpanjangan + sisaTagihanLama;
      const newTotalBayar = (perpanjangData.metodeBayar === 'Tunai' || perpanjangData.metodeBayar === 'Transfer')
        ? totalPerpanjangan
        : 0;

      const batch = writeBatch(db);

      batch.update(doc(db, "students", id), {
        totalTagihan: newTotalTagihan,
        totalBayar: newTotalBayar,
        tanggalMulai: newMulaiStr,
        tanggalSelesai: newSelesaiStr,
        durasiBulan: bulanTotal,
        totalSesiCustom: null,
        metodeBayar: perpanjangData.metodeBayar,
        status: 'Aktif',
        isBlocked: false,
        keringananAktif: false
      });

      if (isOverrideTelat) {
        batch.set(doc(collection(db, "koreksi_data_log")), {
          jenis: 'override_telat_bayar',
          studentId: kodeUnik,
          namaSiswa: student?.nama || '',
          tanggalHabisLama: student?.tanggalSelesai || '',
          tanggalMulaiBaru: newMulaiStr,
          jumlahHadirMasaTelat: absensiMasaTelat?.jumlahHadir || 0,
          daftarTanggalHadir: absensiMasaTelat?.daftarTanggalHadir || [],
          alasan: alasanOverrideTelat.trim(),
          statusKonfirmasiOwner: 'menunggu',
          createdAt: serverTimestamp(),
        });
      }

      // 🔥 TAHAP 1 (2027): Buku kas (finance_logs) HANYA berisi uang RIIL (Tunai/Transfer).
      // Jalur Cicilan adalah komitmen (belum ada uang masuk) -> dicatat bersih di finance_tagihan saja,
      // TIDAK lagi mengotori finance_logs dengan baris palsu method: 'Cicilan'!
      if (perpanjangData.metodeBayar !== 'Cicilan') {
        const logRef = doc(collection(db, "finance_logs"));
        batch.set(logRef, {
          studentId: kodeUnik,
          namaSiswa: student?.nama || '',
          date: today,
          type: 'Pemasukan',
          category: 'Perpanjangan Paket',
          amount: totalPerpanjangan,
          method: perpanjangData.metodeBayar,
          note: (rencana.bulanBonus > 0
            ? `Perpanjangan ${rencana.bulanBayar} bulan + ${rencana.bulanBonus} bulan PROMO (gratis): ${student?.nama} (s.d ${newSelesaiStr})`
            : `Perpanjangan ${rencana.bulanBayar} bulan: ${student?.nama} (s.d ${newSelesaiStr})`)
            + (perpanjangRef.trim() ? ` [Rek. Pengirim: ${perpanjangRef.trim()}]` : ''),
          kanal: perpanjangData.metodeBayar === 'Tunai' ? KANAL.KAS_ADMIN
            : perpanjangData.metodeBayar === 'Transfer' ? KANAL.BANK : '',
          rekeningBank: perpanjangData.metodeBayar === 'Transfer' ? rekeningBankTransfer : '',
          refTransfer: perpanjangRef.trim(),
          buktiUrl: buktiUrlPerpanjang,
          noKwitansi: noKwitansiPerpanjang,
          statusRekonsiliasi: perpanjangData.metodeBayar === 'Transfer' ? 'pending' : '',
          durasiTambah: bulanTotal,
          bulanBayar: rencana.bulanBayar,
          bulanBonus: rencana.bulanBonus,
          tanggalMulaiSebelum: student.tanggalMulai || null,
          tanggalSelesaiSebelum: student.tanggalSelesai || null,
          durasiBulanSebelum: parseInt(student.durasiBulan || 0, 10) || 0,
          isBlockedSebelum: Boolean(student.isBlocked),
          createdAt: serverTimestamp()
        });
      }

      // 4. Jika cicilan, buat/update finance_tagihan dengan pembagian nominal eksak + No. Kartu Cicilan baru (KCL-YYYYMM-NNN)
      let noKartuBaru = '';
      let installmentsPerpanjang = [];
      if (perpanjangData.metodeBayar === 'Cicilan') {
        noKartuBaru = await ambilNomorKartuCicilanBerikutnya(new Date(`${today}T00:00:00`));
        const existingCicilanAman = Array.isArray(tagihan?.detailCicilan) ? tagihan.detailCicilan : [];
        const pastInstallments = [
          ...(Array.isArray(tagihan?.riwayatCicilanLalu) ? tagihan.riwayatCicilanLalu : []),
          ...existingCicilanAman
        ];
        installmentsPerpanjang = buatJadwalCicilan({
          totalTagihan: newTotalTagihan,
          tenor: perpanjangData.tenor,
          tanggalCicilan1: perpanjangData.tanggalCicilan1,
          customDueDates: perpanjangData.customDueDates,
        });
        const installments = installmentsPerpanjang;

        if (tagihan) {
          batch.update(doc(db, "finance_tagihan", tagihan.id), {
            noKartuCicilan: noKartuBaru,
            durasiBulan: bulanTotal,
            tenor: parseInt(perpanjangData.tenor) || installments.length,
            totalTagihan: newTotalTagihan,
            totalTagihanPaket: newTotalTagihan,
            biayaPendaftaran: 0,
            sisaTagihan: newTotalTagihan,
            detailCicilan: installments,
            riwayatCicilanLalu: pastInstallments,
            updatedAt: serverTimestamp(),
          });
        } else {
          const newTagihanRef = doc(collection(db, "finance_tagihan"));
          batch.set(newTagihanRef, {
            studentId: kodeUnik,
            namaSiswa: student?.nama || '',
            noHp: student?.ortu?.hp || '',
            noKartuCicilan: noKartuBaru,
            durasiBulan: bulanTotal,
            tenor: parseInt(perpanjangData.tenor) || installments.length,
            totalTagihan: newTotalTagihan,
            totalTagihanPaket: newTotalTagihan,
            biayaPendaftaran: 0,
            sisaTagihan: newTotalTagihan,
            detailCicilan: installments,
            riwayatCicilanLalu: [],
            createdAt: serverTimestamp()
          });
        }
      } else {
        // Jika lunas via tunai/transfer, bersihkan tagihan cicilan aktif & arsipkan ke riwayatCicilanLalu
        if (tagihan && Array.isArray(tagihan.detailCicilan) && tagihan.detailCicilan.length > 0) {
          const pastInstallments = [
            ...(Array.isArray(tagihan?.riwayatCicilanLalu) ? tagihan.riwayatCicilanLalu : []),
            ...tagihan.detailCicilan
          ];
          batch.update(doc(db, "finance_tagihan", tagihan.id), {
            totalTagihan: 0,
            sisaTagihan: 0,
            detailCicilan: [],
            riwayatCicilanLalu: pastInstallments
          });
        }
      }

      await batch.commit();

      // v1.5.8-hotfix (kasus Wafiyy, 2 Nov 2026): uang & kwitansi tercatat tapi
      // tanggal selesai di dokumen siswa pernah TIDAK ikut berubah (ketimpa
      // simpanan halaman lain afterwards). Satu bacaan "kuitansi verifikasi"
      // jauh lebih murah daripada siswa diam-diam jadi "HABIS" padahal bayar.
      try {
        const cekSnap = await getDoc(doc(db, 'students', id));
        const cekSelesai = String(cekSnap.data()?.tanggalSelesai || '').slice(0, 10);
        if (cekSelesai !== String(newSelesaiStr).slice(0, 10)) {
          showAlert(`⚠️ Pembayaran tercatat, TAPI tanggal selesai di data siswa terbaca ${cekSelesai || '(kosong)'} — seharusnya ${newSelesaiStr}. Segera cek Koreksi Data siswa ini; jangan dibiarkan.`);
        }
      } catch { /* verifikasi gagal tidak boleh membatalkan transaksi sukses */ }

      const teksBulan = rencana.bulanBonus > 0
        ? `${rencana.bulanBayar} bulan + ${rencana.bulanBonus} bulan promo`
        : `${rencana.bulanBayar} bulan`;
      showAlert(`✅ Perpanjangan ${teksBulan} berhasil! Selesai: ${newSelesaiStr}`);
      setShowPerpanjangModal(false);
      // 🔥 BARU (modul kwitansi): tawarkan cetak kwitansi buat perpanjangan
      // LUNAS (uang riil diterima). Jalur cicilan tidak ada kwitansi di
      // titik ini -- uangnya belum diterima (baru komitmen), kwitansi terbit
      // tiap kali cicilannya dibayar.
      const dataCetakPerpanjang = noKwitansiPerpanjang ? {
        nomor: noKwitansiPerpanjang,
        tanggal: today,
        diterimaDari: student?.nama || 'Siswa',
        studentId: kodeUnik,
        jumlah: totalPerpanjangan,
        keperluan: `Perpanjangan paket ${teksBulan} (s.d. ${newSelesaiStr})`,
        metode: perpanjangData.metodeBayar,
        refTransfer: perpanjangRef.trim(),
      } : null;
      setPerpanjangRef('');
      setPerpanjangBukti(null);
      // 🔥 21 Okt: kosongkan pilihan durasi & bonus setelah sukses — modal
      // berikutnya mulai dari "-- Pilih Durasi --" lagi (semangat guard
      // anti-salah-default Okt 2026: tidak ada pilihan lama yang nyangkut).
      setPerpanjangData(prev => ({ ...prev, durasiTambah: 0, bonusBulan: 0 }));
      fetchData();
      if (dataCetakPerpanjang && window.confirm(
        `✅ Perpanjangan ${teksBulan} tercatat!\n\n` +
        `Uang diterima: Rp ${totalPerpanjangan.toLocaleString()} (kas masuk hari ini).\n` +
        `Omzet diakui bulan ini: Rp ${rencana.omzetPerBulan.toLocaleString()}/bulan x masa berjalan (dibagi ${bulanTotal} bulan${rencana.bulanBonus > 0 ? ' termasuk bonus promo' : ''}) -- sisanya DANA TITIPAN yang cair bertahap ke laporan (bukan hak hari ini).\n\n` +
        `Kwitansi ${noKwitansiPerpanjang} sudah dibuat. Cetak sekarang?`
      )) {
        cetakKwitansi(dataCetakPerpanjang);
      } else if (noKartuBaru && window.confirm(
        `✅ Perpanjangan cicilan ${teksBulan} tercatat!\n\n` +
        `Total cicilan: Rp ${newTotalTagihan.toLocaleString()} (${perpanjangData.tenor}x angsuran).\n` +
        `No. Kartu Cicilan Resmi: ${noKartuBaru}.\n\n` +
        `Cetak Kartu Cicilan ½ A4 Rangkap 2 (Atas: Orang Tua | Bawah: Arsip Kliping Admin) sekarang?`
      )) {
        const htmlKartu = htmlKartuCicilanRangkapDua({
          noKartu: noKartuBaru,
          namaSiswa: student?.nama || 'Siswa',
          studentId: kodeUnik,
          program: student?.detailProgram || namaPaketAktif || '-',
          kelas: student?.kelasSekolah || student?.kelas || '',
          durasiBulan: bulanTotal,
          tanggalMulai: newMulaiStr,
          tanggalSelesai: newSelesaiStr,
          totalTagihanPaket: newTotalTagihan,
          biayaPendaftaranLunas: 0,
          tenor: perpanjangData.tenor,
          detailCicilan: installmentsPerpanjang,
          riwayatBayar: [],
          tanggalCetak: today,
          isSalinan: false,
        });
        cetakLewatIframe(htmlKartu, `Kartu Cicilan ${noKartuBaru} - ${student?.nama || ''}`, { kertas: KERTAS_KWITANSI });
      }
    } catch (error) {
      console.error("Error:", error);
      showAlert('❌ Gagal: ' + error.message);
    }
    setIsProcessing(false);
  };

  // ===== 🔥 CETAK ULANG KWITANSI DARI RIWAYAT PEMBAYARAN =====
  // Kwitansi yang nomornya sudah tersimpan bisa dicetak ulang kapan saja
  // (hilang/rusak diminta orang tua). Log lama yang belum bernomor
  // ditawari dibuatkan nomor dulu -- nomor ikut bulan transaksi aslinya.
  const cetakUlangKwitansi = async (log) => {
    let nomor = log.noKwitansi;
    if (!nomor) {
      if (!window.confirm('Pembayaran ini belum punya nomor kwitansi (transaksi lama). Buatkan nomor sekarang lalu cetak?')) return;
      try {
        const tanggalTransaksi = log.date ? new Date(`${log.date}T00:00:00`) : new Date();
        nomor = await ambilNomorKwitansiBerikutnya(tanggalTransaksi);
        await updateDoc(doc(db, "finance_logs", log.id), { noKwitansi: nomor });
      } catch (e) {
        return alert('❌ Gagal membuat nomor: ' + e.message);
      }
    }
    const noteLower = String(log.note || log.category || '').toLowerCase();
    const isCic = log.category === 'SPP / Cicilan' ||
                  log.method === 'Cicilan' ||
                  log.isCicilan === true ||
                  noteLower.includes('cicilan') ||
                  noteLower.includes('angsuran');
    let cicilanKe = log.cicilanKe || null;
    if (!cicilanKe) {
      const match = noteLower.match(/cicilan\s+(?:ke-?|bulan\s+ke-?)(\d+)/i);
      if (match) cicilanKe = parseInt(match[1]);
    }
    cetakKwitansi({
      nomor,
      tanggal: log.date || '',
      diterimaDari: log.namaSiswa || student?.nama || 'Siswa',
      studentId: log.studentId || student?.studentId || '',
      jumlah: parseInt(log.amount) || 0,
      keperluan: log.note || log.category || (isCic ? 'Pembayaran Cicilan' : 'Pembayaran'),
      metode: log.method || '-',
      refTransfer: log.refTransfer || '',
      isCicilan: isCic,
      cicilanKe,
      sisaTagihan: log.sisaTagihan != null ? parseInt(log.sisaTagihan) : Math.max(0, tagihan?.sisaTagihan || 0),
    });
  };

  // ===== 🔥 CETAK KWITANSI LANGSUNG DARI BARIS JADWAL CICILAN =====
  const cetakKwitansiCicilanItem = async (item, idx) => {
    let nomor = item.noKwitansi;
    const bulanKe = item.bulanKe || (idx + 1);

    // Cari di financeLogs apakah ada log pembayaran untuk cicilan ini
    const logCocok = (financeLogs || []).find(l =>
      l.type === 'Pemasukan' &&
      (l.cicilanKe === bulanKe || String(l.note || '').toLowerCase().includes(`cicilan ke-${bulanKe}`))
    );

    if (!nomor && logCocok?.noKwitansi) {
      nomor = logCocok.noKwitansi;
    }

    if (!nomor) {
      if (!window.confirm(`Cicilan ke-${bulanKe} belum memiliki nomor kwitansi. Buatkan nomor resmi sekarang lalu cetak?`)) return;
      try {
        const tglStr = item.tanggalBayar || logCocok?.date || tanggalLokalHariIni();
        const tglObj = new Date(`${tglStr}T00:00:00`);
        nomor = await ambilNomorKwitansiBerikutnya(tglObj);

        // Simpan nomor kwitansi ke dokumen tagihan agar permanen
        if (tagihan?.id) {
          const detailAman = Array.isArray(tagihan.detailCicilan) ? [...tagihan.detailCicilan] : [];
          if (detailAman[idx]) {
            detailAman[idx] = { ...detailAman[idx], noKwitansi: nomor };
            await updateDoc(doc(db, "finance_tagihan", tagihan.id), { detailCicilan: detailAman });
          }
        }
        if (logCocok?.id) {
          await updateDoc(doc(db, "finance_logs", logCocok.id), { noKwitansi: nomor });
        }
      } catch (e) {
        return showAlert('❌ Gagal membuat nomor kwitansi: ' + e.message);
      }
    }

    cetakKwitansi({
      nomor,
      tanggal: item.tanggalBayar || logCocok?.date || tanggalLokalHariIni(),
      diterimaDari: student?.nama || 'Siswa',
      studentId: student?.studentId || id,
      jumlah: parseInt(item.nominal) || 0,
      keperluan: `Pembayaran Cicilan ke-${bulanKe} SPP ${student?.nama || ''}`,
      metode: item.metode || logCocok?.method || 'Tunai',
      refTransfer: logCocok?.refTransfer || '',
      isCicilan: true,
      cicilanKe: bulanKe,
      totalCicilan: tagihan?.detailCicilan?.length || 0,
      sisaTagihan: Math.max(0, tagihan?.sisaTagihan || 0),
    });
  };

  // ===== 🔥 BARU (2026-11-16): GANTI / UPGRADE PAKET SISWA =====
  // Menangani kasus seperti Kanita: beralih dari 1 bulan ke 6 bulan dengan Cicilan.
  // Uang yang sudah masuk sebelumnya otomatis diakui sebagai pembayaran paket baru,
  // sisa tagihan disusun ke jadwal cicilan baru tanpa merusak pembukuan!
  const getDaftarPaketUpgrade = () => {
    if (!allPrices) return [];
    const jenjang = (student?.jenjang || 'smp').toLowerCase();
    if (student?.kategori === 'English' || jenjang === 'english') {
      return (allPrices.english?.levels || []).map(l => ({
        id: l.id,
        name: l.name,
        price: parseInt(l.price) || 200000
      }));
    }
    return (allPrices[jenjang]?.packages || []).map(p => ({
      id: p.id,
      name: p.name,
      price: parseInt(p.price) || 0
    }));
  };

  const getHargaBulananPaket = (paketId) => {
    if (!allPrices) return hargaPaket || 300000;
    const pkgs = getDaftarPaketUpgrade();
    const found = pkgs.find(p => p.id === paketId);
    return found ? found.price : (hargaPaket || 300000);
  };

  const openKelolaPaketModal = (tabAwal = 'perpanjang') => {
    const today = tanggalLokalHariIni();
    const selesaiLama = String(student?.tanggalSelesai || '').slice(0, 10);
    const sudahHabis = Boolean(selesaiLama && selesaiLama < today);

    // 🔥 TAHAP 4 (Auto-Deteksi Absensi Masa Telat Bayar):
    // Habis tgl 12, bayar tgl 24 -> jika ada kehadiran tgl 13-24, otomatis pilih 'sambung_lama' (tgl 12)!
    const cekTelat = sudahHabis
      ? deteksiAbsensiMasaTelat({
          tanggalSelesaiLama: selesaiLama,
          tanggalBayar: today,
          attendanceList: englishAttendance,
          teacherLogs: englishTeacherLogs,
          student,
        })
      : { sudahLewat: false, jumlahHadir: 0, daftarTanggalHadir: [], wajibSambungLama: false, modeDisarankan: 'sambung_lama' };
    setAbsensiMasaTelat(cekTelat);
    setAlasanOverrideTelat('');

    // Siapkan state Tab 1: Perpanjang / Lanjut Setelah Off
    setPerpanjangData({
      durasiTambah: 0,
      bonusBulan: 0,
      modeMulai: sudahHabis ? cekTelat.modeDisarankan : 'sambung_lama',
      tanggalMulaiManual: today,
      abaikanSisaLama: false,
      metodeBayar: 'Tunai',
      tenor: 1,
      tanggalCicilan1: today,
      customDueDates: []
    });
    setPerpanjangRef('');
    setPerpanjangBukti(null);

    // Siapkan state Tab 2: Ganti / Upgrade Paket (Kredit Uang Lama)
    const pkgs = getDaftarPaketUpgrade();
    const currentPkg = pkgs.find(p => p.id === student?.paket) || pkgs[0] || null;
    const durasiAwal = 6;
    const hargaBulanan = currentPkg?.price || hargaPaket || 300000;
    const totalHargaDefault = hargaBulanan * durasiAwal;
    const defaultTenor = 3;
    const dates = [];
    for (let i = 1; i <= defaultTenor; i++) {
      dates.push(tambahBulanKeTanggal(today, i));
    }

    setUpgradeData({
      paketId: currentPkg?.id || student?.paket || '',
      paketNama: currentPkg?.name || student?.paketNama || '',
      durasiBulan: durasiAwal,
      tanggalMulai: sudahHabis ? today : (student?.tanggalMulai || today),
      hargaPaketBaru: totalHargaDefault,
      metodeBayar: 'Cicilan',
      tenorCicilan: defaultTenor,
      bayarHariIni: 0,
      metodeBayarHariIni: 'Tunai',
      refTransfer: '',
      catatan: `Upgrade/Ganti Paket ke ${durasiAwal} bulan (${student?.nama})`,
      customDueDates: dates
    });
    setUpgradeBukti(null);
    setTabKelolaPaket(tabAwal);
    setShowPerpanjangModal(true);
  };

  const openUpgradeModal = () => openKelolaPaketModal('upgrade');

  const handleSimpanUpgrade = async (e) => {
    e.preventDefault();
    const durasi = parseInt(upgradeData.durasiBulan) || 0;
    const hargaBaru = parseInt(upgradeData.hargaPaketBaru) || 0;
    const bayarHariIni = parseInt(upgradeData.bayarHariIni) || 0;
    const sudahBayarLama = parseInt(student?.totalBayar || 0);

    if (durasi <= 0) return showAlert('❌ Durasi paket minimal 1 bulan!');
    if (hargaBaru <= 0) return showAlert('❌ Total biaya paket baru harus diisi!');
    if (hargaBaru < sudahBayarLama) {
      return showAlert(`⚠️ Total biaya baru (Rp ${hargaBaru.toLocaleString()}) lebih kecil dari uang yang sudah dibayar siswa (Rp ${sudahBayarLama.toLocaleString()})! Cek kembali.`);
    }

    if (bayarHariIni > 0 && upgradeData.metodeBayarHariIni === 'Transfer' && !upgradeData.refTransfer.trim()) {
      return showAlert('⛔ Pembayaran via Transfer WAJIB mengisi Nama Pemilik Rekening Pengirim!');
    }

    setIsUpgradeProcessing(true);
    try {
      const today = tanggalLokalHariIni();
      const kodeUnik = student?.studentId || id;
      const tglMulai = upgradeData.tanggalMulai || student?.tanggalMulai || today;
      const tglSelesaiBaru = tambahBulanKeTanggal(tglMulai, durasi);

      let buktiUrl = '';
      if (upgradeBukti) {
        const up = await uploadElearningFile(upgradeBukti, `bukti_transfer/${today.replace(/-/g, '')}`);
        if (up?.success && up.downloadURL) buktiUrl = up.downloadURL;
      }

      let noKwitansi = '';
      if (bayarHariIni > 0) {
        noKwitansi = await ambilNomorKwitansiBerikutnya(new Date(`${today}T00:00:00`));
      }

      const totalBayarBaru = sudahBayarLama + bayarHariIni;
      const sisaTagihanBaru = Math.max(0, hargaBaru - totalBayarBaru);
      const isLunasBaru = sisaTagihanBaru === 0;

      const batch = writeBatch(db);

      // 1. Update Dokumen Siswa
      const studentUpdate = {
        paket: upgradeData.paketId,
        paketNama: upgradeData.paketNama || student?.paketNama || '',
        durasiBulan: durasi,
        tanggalMulai: tglMulai,
        tanggalSelesai: tglSelesaiBaru,
        totalTagihan: hargaBaru,
        totalBayar: totalBayarBaru,
        metodeBayar: isLunasBaru ? (bayarHariIni > 0 ? upgradeData.metodeBayarHariIni : (student.metodeBayar || 'Tunai')) : 'Cicilan',
        status: 'Aktif',
        isBlocked: false,
        keringananAktif: false,
        updatedAt: serverTimestamp()
      };
      batch.update(doc(db, "students", id), studentUpdate);

      // 2. Jika ada uang masuk hari ini, catat ke finance_logs
      if (bayarHariIni > 0) {
        const logRef = doc(collection(db, "finance_logs"));
        batch.set(logRef, {
          studentId: kodeUnik,
          namaSiswa: student?.nama || '',
          date: today,
          type: 'Pemasukan',
          category: 'Perpanjangan Paket',
          amount: bayarHariIni,
          method: upgradeData.metodeBayarHariIni,
          note: `Upgrade Paket ${durasi} Bulan: ${student?.nama} (Bayar Selisih/Angsuran)` + (upgradeData.refTransfer.trim() ? ` [Rek. Pengirim: ${upgradeData.refTransfer.trim()}]` : ''),
          kanal: upgradeData.metodeBayarHariIni === 'Tunai' ? KANAL.KAS_ADMIN : KANAL.BANK,
          rekeningBank: upgradeData.metodeBayarHariIni === 'Transfer' ? rekeningBankTransfer : '',
          refTransfer: upgradeData.refTransfer.trim(),
          buktiUrl,
          noKwitansi,
          statusRekonsiliasi: upgradeData.metodeBayarHariIni === 'Transfer' ? 'pending' : '',
          tanggalMulaiSebelum: student.tanggalMulai || null,
          tanggalSelesaiSebelum: student.tanggalSelesai || null,
          durasiBulanSebelum: parseInt(student.durasiBulan || 0, 10) || 0,
          isBlockedSebelum: Boolean(student.isBlocked),
          createdAt: serverTimestamp()
        });
      }

      // 3. Susun Tagihan & Cicilan (finance_tagihan)
      if (!isLunasBaru) {
        const noKartuUpgrade = await ambilNomorKartuCicilanBerikutnya(new Date(`${today}T00:00:00`));
        const detailCicilanBaru = [];
        let counter = 1;

        // Cicilan #1: Uang lama yang sudah masuk
        if (sudahBayarLama > 0) {
          detailCicilanBaru.push({
            bulanKe: counter++,
            nominal: sudahBayarLama,
            status: 'Lunas',
            jatuhTempo: tglMulai,
            tanggalBayar: tglMulai,
            keterangan: 'Pembayaran Awal / Paket Sebelumnya'
          });
        }

        // Cicilan #2: Uang tambahan hari ini (jika ada)
        if (bayarHariIni > 0) {
          detailCicilanBaru.push({
            bulanKe: counter++,
            nominal: bayarHariIni,
            status: 'Lunas',
            jatuhTempo: today,
            jatuhTempoAwal: today,
            tanggalBayar: today,
            noKwitansi: noKwitansi || null,
            metode: upgradeData.metodeBayarHariIni,
            keterangan: 'Pembayaran Saat Upgrade Paket'
          });
        }

        // Cicilan #Sisa: Dibagi eksak sesuai tenor yang dipilih (sum === sisaTagihanBaru)
        const tenorSisa = Math.max(1, parseInt(upgradeData.tenorCicilan) || 1);
        const bagianSisa = bagiNominalEksak(sisaTagihanBaru, tenorSisa);

        for (let i = 0; i < tenorSisa; i++) {
          const nom = bagianSisa[i];
          const tglJatuhTempo = upgradeData.customDueDates[i] || tambahBulanKeTanggal(today, i + 1);

          detailCicilanBaru.push({
            bulanKe: counter++,
            nominal: nom,
            status: 'Belum Lunas',
            jatuhTempo: tglJatuhTempo,
            jatuhTempoAwal: tglJatuhTempo,
            tanggalBayar: null
          });
        }

        const existingCicilanLalu = [
          ...(Array.isArray(tagihan?.riwayatCicilanLalu) ? tagihan.riwayatCicilanLalu : [])
        ];

        if (tagihan) {
          batch.update(doc(db, "finance_tagihan", tagihan.id), {
            noKartuCicilan: noKartuUpgrade,
            totalTagihan: hargaBaru,
            totalTagihanPaket: hargaBaru,
            sisaTagihan: sisaTagihanBaru,
            detailCicilan: detailCicilanBaru,
            riwayatCicilanLalu: existingCicilanLalu,
            updatedAt: serverTimestamp()
          });
        } else {
          const newTagihanRef = doc(collection(db, "finance_tagihan"));
          batch.set(newTagihanRef, {
            studentId: kodeUnik,
            namaSiswa: student?.nama || '',
            noHp: student?.ortu?.hp || '',
            noKartuCicilan: noKartuUpgrade,
            totalTagihan: hargaBaru,
            totalTagihanPaket: hargaBaru,
            sisaTagihan: sisaTagihanBaru,
            detailCicilan: detailCicilanBaru,
            riwayatCicilanLalu: [],
            createdAt: serverTimestamp()
          });
        }
      } else {
        // Jika lunas penuh
        if (tagihan) {
          const pastInstallments = [
            ...(Array.isArray(tagihan?.riwayatCicilanLalu) ? tagihan.riwayatCicilanLalu : []),
            ...(Array.isArray(tagihan?.detailCicilan) ? tagihan.detailCicilan : [])
          ];
          batch.update(doc(db, "finance_tagihan", tagihan.id), {
            totalTagihan: hargaBaru,
            sisaTagihan: 0,
            detailCicilan: [],
            riwayatCicilanLalu: pastInstallments,
            updatedAt: serverTimestamp()
          });
        }
      }

      await batch.commit();

      showAlert(`🎉 Paket berhasil di-upgrade ke ${durasi} Bulan! Data siswa & cicilan telah sinkron.`);
      setShowUpgradeModal(false);
      setShowPerpanjangModal(false);
      setUpgradeBukti(null);
      fetchData();
    } catch (err) {
      console.error(err);
      showAlert('❌ Gagal upgrade paket: ' + err.message);
    } finally {
      setIsUpgradeProcessing(false);
    }
  };

  // ===== BAYAR CICILAN =====
  const openBayarModal = (index = null) => {
    if (isPendaftaranLunas() && index === null) {
      return showAlert('⚠️ Pembayaran pendaftaran sudah LUNAS!');
    }
    setPayingIndex(index);
    if (index !== null && tagihan?.detailCicilan) {
      if (tagihan.detailCicilan[index].status === 'Lunas') return showAlert('⚠️ Cicilan ini sudah dibayar!');
      setPayAmount(tagihan.detailCicilan[index].nominal.toString());
    } else {
      setPayAmount(getSisaTagihan().toString());
    }
    setPayMethod('Tunai');
    setPayRef('');
    setPayBukti(null);
    setShowPayModal(true);
  };

  const handlePenyesuaian = async (e) => {
    e.preventDefault();
    const kesepakatan = parseInt(penyesuaianData.kesepakatan, 10);
    if (!Number.isFinite(kesepakatan) || kesepakatan <= 0) return showAlert('⚠️ Nominal kesepakatan tidak valid!');
    if (!String(penyesuaianData.kodeAlasan || '').trim()) return showAlert('⚠️ Pilih Kategori Alasan baku terlebih dahulu (masuk Radar Konfirmasi Owner)!');
    if (!String(penyesuaianData.alasan || '').trim()) return showAlert('⚠️ Alasan penawaran wajib diisi (jejak audit untuk owner).');
    // 🔥 BARU (21 Okt, durasi kesepakatan): field durasi OPSIONAL — tapi
    // kalau admin MENGISI sesuatu yang tidak valid (0, 99, teks), tolak
    // eksplisit; jangan diam-diam dianggap "durasi tidak berubah".
    const durasiDiisi = String(penyesuaianData.durasi ?? '').trim() !== '';
    const durasiKesepakatan = normalisasiDurasi(penyesuaianData.durasi);
    if (durasiDiisi && !durasiKesepakatan) {
      return showAlert('⚠️ Durasi kesepakatan tidak valid — isi 1–60 bulan, atau KOSONGKAN kalau lama paket tidak berubah.');
    }
    setIsPenyesuaianProcessing(true);
    try {
      const kodeUnik = student?.studentId || id;
      const hasil = bangunPenyesuaianTagihan({
        student: student || {},
        tagihan: tagihan || null,
        kesepakatan,
        alasan: penyesuaianData.alasan,
        rincian: penyesuaianData.rincian,
        durasiKesepakatan,
      });
      const batch = writeBatch(db);
      batch.set(doc(db, 'students', id), hasil.siswa, { merge: true });
      if (tagihan && hasil.tagihan) batch.set(doc(db, 'finance_tagihan', tagihan.id), hasil.tagihan, { merge: true });
      batch.set(doc(collection(db, 'koreksi_data_log')), {
        studentId: kodeUnik,
        namaSiswa: student?.nama || '',
        jenis: 'penyesuaian_harga',
        totalKatalog: hasil.totalKatalog,
        kesepakatan,
        selisihPenawaran: hasil.selisih,
        sisaSetelahPenyesuaian: hasil.sisa,
        durasiKesepakatan: durasiKesepakatan || 0,
        tanggalSelesaiBaru: hasil.durasi?.tanggalSelesai || '',
        kodeAlasanHarga: penyesuaianData.kodeAlasan,
        labelAlasanHarga: LABEL_KODE_ALASAN[penyesuaianData.kodeAlasan] || penyesuaianData.kodeAlasan,
        alasan: penyesuaianData.alasan,
        rincian: penyesuaianData.rincian || '',
        statusKonfirmasiOwner: 'menunggu',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setShowPenyesuaianModal(false);
      setPenyesuaianData({ kesepakatan: '', kodeAlasan: '', alasan: '', rincian: '', durasi: '' });
      const infoDurasi = hasil.durasi
        ? (hasil.durasi.tanggalSelesai
          ? ` Lama paket jadi ${hasil.durasi.durasiBulan} bulan (s.d. ${hasil.durasi.tanggalSelesai}).`
          : ` ⚠️ ${hasil.durasi.peringatan}`)
        : '';
      showAlert(`✅ Harga kesepakatan Rp ${kesepakatan.toLocaleString()} berlaku. Cicilan belum lunas dihitung ulang otomatis (sisa Rp ${hasil.sisa.toLocaleString()}); kwitansi tetap tercetak dari nominal riil yang diterima.${infoDurasi}`);
      fetchData();
    } catch (err) {
      showAlert(`❌ Gagal menyimpan penyesuaian: ${err?.message || err}`);
    }
    setIsPenyesuaianProcessing(false);
  };

  // ===== CETAK KARTU CICILAN 1/2 A4 RANGKAP 2 (ORANG TUA + ARSIP KLIPING ADMIN) =====
  const handleCetakKartuCicilan = async (opsi = {}) => {
    if (!student || !tagihan) return showAlert('⚠️ Data cicilan belum tersedia.');
    try {
      const today = tanggalLokalHariIni();
      const det = Array.isArray(tagihan.detailCicilan) ? tagihan.detailCicilan : [];
      const riwayatBayar = det
        .filter((c) => isBarisLunas(c))
        .map((c) => ({
          tanggal: c.tanggalBayar || c.jatuhTempo || '',
          nominal: parseInt(c.nominal || 0, 10) || 0,
          metode: c.metode || 'Tunai',
          noKwitansi: c.noKwitansi || '-',
        }));

      const totalPaketKartu = Number(tagihan.totalTagihanPaket || 0) > 0
        ? Number(tagihan.totalTagihanPaket)
        : (parseInt(tagihan.totalTagihan || student.totalTagihan || 0, 10) || 0);
      const biayaDaftarLunas = Number(tagihan.totalTagihanPaket || 0) > 0
        ? (Number(tagihan.biayaPendaftaran || 0) || 0)
        : 0;
      const isSalinan = opsi.isSalinan !== undefined
        ? Boolean(opsi.isSalinan)
        : Boolean(tagihan.noKartuCicilan && riwayatBayar.length > 0);

      const noKartu = await pastikanDanCetakKartuCicilan({
        tagihanId: tagihan.id,
        noKartuExisting: tagihan.noKartuCicilan || '',
        tanggalAcuan: new Date(`${today}T00:00:00`),
        dataKartu: {
          namaSiswa: student.nama || 'Siswa',
          studentId: student.studentId || id,
          program: student.detailProgram || student.paketNama || student.jenjang || '-',
          kelas: student.kelasSekolah || student.kelas || '',
          durasiBulan: parseInt(student.durasiBulan || tagihan.durasiBulan || 0, 10) || 0,
          tanggalMulai: student.tanggalMulai || '',
          tanggalSelesai: student.tanggalSelesai || '',
          totalTagihanPaket: totalPaketKartu,
          biayaPendaftaranLunas: biayaDaftarLunas,
          tenor: tagihan.tenor || det.length || 1,
          detailCicilan: det,
          riwayatBayar,
          tanggalCetak: today,
          isSalinan,
        },
      });
      if (!tagihan.noKartuCicilan && noKartu) {
        fetchData();
      }
    } catch (err) {
      showAlert('❌ Gagal mencetak Kartu Cicilan: ' + err.message);
    }
  };

  // ===== KIRIM STRUK BAYAR CICILAN VIA WHATSAPP ORANG TUA (1 KLIK) =====
  const bukaWaStrukBayar = ({ nominal, metode, tanggalBayar, noKwitansi, cicilanKe, sisaTagihan, jatuhTempoBerikut = '' }) => {
    const hp = student?.ortu?.hp || student?.noHp || tagihan?.noHp || '';
    const link = buatLinkWaStrukBayar({
      hp,
      nama: student?.nama || 'Ananda',
      noKwitansi: noKwitansi || '',
      noKartu: tagihan?.noKartuCicilan || '',
      tanggalBayar: tanggalBayar || tanggalLokalHariIni(),
      nominal,
      metode: metode || 'Tunai',
      cicilanKe,
      sisaTagihan: sisaTagihan != null ? sisaTagihan : getSisaTagihan(),
      jatuhTempoBerikut,
    });
    if (!link) return showAlert('⚠️ Nomor HP/WhatsApp orang tua belum terisi di profil siswa.');
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  // ===== GESER TENGGAT CICILAN (RESCHEDULE RESMI + JEJAK AUDIT OWNER) =====
  const openRescheduleModal = (item, idx) => {
    setRescheduleModal({
      idx,
      item,
      tanggalBaru: item.jatuhTempo || tanggalLokalHariIni(),
      alasan: '',
    });
  };

  const handleSimpanReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleModal || !tagihan?.id) return;
    const today = tanggalLokalHariIni();
    const res = geserTenggatCicilan({
      detailCicilan: tagihan.detailCicilan || [],
      index: rescheduleModal.idx,
      tanggalBaru: rescheduleModal.tanggalBaru,
      alasan: rescheduleModal.alasan,
      tanggalHariIni: today,
    });
    if (!res.ok) {
      showAlert('⚠️ ' + res.error);
      return;
    }

    setIsRescheduleProcessing(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'finance_tagihan', tagihan.id), {
        detailCicilan: res.detailCicilanBaru,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(collection(db, 'koreksi_data_log')), {
        jenis: 'geser_tenggat_cicilan',
        studentId: student?.studentId || id,
        namaSiswa: student?.nama || '',
        bulanKe: res.bulanKe,
        dari: res.dari,
        ke: res.ke,
        alasan: res.alasan,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      showAlert(`✅ Tenggat cicilan #${res.bulanKe} resmi digeser: ${res.dari} → ${res.ke} (tercatat di log audit Owner).`);
      setRescheduleModal(null);
      fetchData();
    } catch (err) {
      showAlert('❌ Gagal menggeser tenggat: ' + err.message);
    }
    setIsRescheduleProcessing(false);
  };

  const handleBayar = async (e) => {
    e.preventDefault();
    const nominal = parseInt(payAmount);
    if (!nominal || nominal <= 0) return showAlert('⚠️ Nominal tidak valid!');
    const detailCicilanAman = Array.isArray(tagihan?.detailCicilan) ? tagihan.detailCicilan : [];
    const totalTagihanSiswa = parseInt(student.totalTagihan || 0);
    const totalBayarSebelum = parseInt(student.totalBayar || 0);
    const today = tanggalLokalHariIni();

    // Validasi penuh SEBELUM upload bukti atau ambil nomor kwitansi (anti nomor kwitansi terbuang & anti bayar berlebih)
    const cekAwal = terapkanPembayaranCicilan({
      detailCicilan: detailCicilanAman,
      totalTagihan: totalTagihanSiswa,
      totalBayarSebelum,
      nominalBayar: nominal,
      payingIndex,
      tanggalBayar: today,
      noKwitansi: '',
      metode: payMethod,
    });
    if (!cekAwal.ok) {
      return showAlert('⚠️ ' + cekAwal.error);
    }

    if (payMethod === 'Transfer' && !payRef.trim()) {
      return showAlert('⛔ Pembayaran via Transfer WAJIB mengisi Nama Pemilik Rekening Pengirim (sesuai mutasi m-banking)!');
    }
    if (payMethod === 'Transfer' && !payRef.trim() && !payBukti) {
      return showAlert('⛔ Pembayaran transfer WAJIB diisi No. Referensi struk ATAU upload foto bukti transfer -- buat dicocokkan owner dengan mutasi rekening.');
    }

    setIsProcessing(true);
    try {
      const kodeUnik = student?.studentId || id;

      let buktiUrl = '';
      if (payBukti) {
        const hasil = await uploadElearningFile(payBukti, `bukti_transfer/${today.replace(/-/g, '')}`);
        if (hasil?.success && hasil.downloadURL) buktiUrl = hasil.downloadURL;
        else throw new Error('Upload bukti gagal: ' + (hasil?.error || 'tidak ada URL'));
      }

      const noKwitansi = await ambilNomorKwitansiBerikutnya(new Date(`${today}T00:00:00`));

      // Hitung ulang final dengan noKwitansi resmi -> menjamin sum(belumLunas) === sisaBaru 100%!
      const hasilBayar = terapkanPembayaranCicilan({
        detailCicilan: detailCicilanAman,
        totalTagihan: totalTagihanSiswa,
        totalBayarSebelum,
        nominalBayar: nominal,
        payingIndex,
        tanggalBayar: today,
        noKwitansi,
        metode: payMethod,
      });
      if (!hasilBayar.ok) {
        throw new Error(hasilBayar.error);
      }

      const batch = writeBatch(db);

      const logRef = doc(collection(db, "finance_logs"));
      batch.set(logRef, {
        studentId: kodeUnik,
        namaSiswa: student?.nama || '',
        date: today,
        type: 'Pemasukan',
        category: 'SPP / Cicilan',
        amount: nominal,
        method: payMethod,
        note: (hasilBayar.cicilanKeTercatat != null && !hasilBayar.lunasPenuh
          ? `Cicilan ke-${hasilBayar.cicilanKeTercatat}: ${student?.nama}`
          : (payingIndex !== null ? `Cicilan ke-${payingIndex + 1} (Lunas): ${student?.nama}` : `Pelunasan: ${student?.nama}`))
          + (payRef.trim() ? ` [Rek. Pengirim: ${payRef.trim()}]` : ''),
        kanal: payMethod === 'Tunai' ? KANAL.KAS_ADMIN : payMethod === 'Transfer' ? KANAL.BANK : '',
        rekeningBank: payMethod === 'Transfer' ? rekeningBankTransfer : '',
        refTransfer: payRef.trim(),
        buktiUrl,
        noKwitansi,
        isCicilan: true,
        cicilanKe: hasilBayar.cicilanKeTercatat,
        sisaTagihan: hasilBayar.sisaBaru,
        statusRekonsiliasi: payMethod === 'Transfer' ? 'pending' : '',
        createdAt: serverTimestamp()
      });

      batch.update(doc(db, "students", id), {
        totalBayar: hasilBayar.totalBayarBaru,
        status: 'Aktif',
        isBlocked: false,
        keringananAktif: false,
        updatedAt: serverTimestamp(),
      });

      if (tagihan?.id) {
        batch.update(doc(db, "finance_tagihan", tagihan.id), {
          totalTagihan: totalTagihanSiswa,
          detailCicilan: hasilBayar.detailCicilanBaru,
          sisaTagihan: hasilBayar.sisaBaru,
          updatedAt: serverTimestamp(),
        });
      } else if (hasilBayar.sisaBaru > 0) {
        // Jika siswa dulu belum punya dokumen finance_tagihan tapi masih menyisakan tagihan, buatkan otomatis agar terpantau!
        const newTagihanRef = doc(collection(db, "finance_tagihan"));
        batch.set(newTagihanRef, {
          studentId: kodeUnik,
          namaSiswa: student?.nama || '',
          noHp: student?.ortu?.hp || '',
          durasiBulan: parseInt(student?.durasiBulan || 1, 10) || 1,
          tenor: hasilBayar.detailCicilanBaru.length,
          totalTagihan: totalTagihanSiswa,
          sisaTagihan: hasilBayar.sisaBaru,
          detailCicilan: hasilBayar.detailCicilanBaru,
          riwayatCicilanLalu: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      showAlert(`✅ Pembayaran Rp ${nominal.toLocaleString()} berhasil! Kwitansi ${noKwitansi} dibuat.`);
      setShowPayModal(false);
      const sisaSetelahBayar = hasilBayar.sisaBaru;
      const dataCetak = {
        nomor: noKwitansi,
        tanggal: today,
        diterimaDari: student?.nama || 'Siswa',
        studentId: kodeUnik,
        jumlah: nominal,
        keperluan: payingIndex !== null
          ? `Pembayaran Cicilan ke-${payingIndex + 1} SPP ${student?.nama || ''}`
          : `Pelunasan tagihan SPP ${student?.nama || ''}`,
        metode: payMethod,
        refTransfer: payRef.trim(),
        isCicilan: true,
        cicilanKe: hasilBayar.cicilanKeTercatat,
        totalCicilan: hasilBayar.detailCicilanBaru.length,
        sisaTagihan: sisaSetelahBayar,
      };
      setPayRef('');
      setPayBukti(null);
      const barisBelumBerikut = (hasilBayar.detailCicilanBaru || []).find((c) => !isBarisLunas(c));
      setSuksesBayarModal({
        noKwitansi,
        noKartu: tagihan?.noKartuCicilan || '',
        tanggalBayar: today,
        nominal,
        metode: payMethod,
        cicilanKe: hasilBayar.cicilanKeTercatat,
        sisaSetelahBayar,
        jatuhTempoBerikut: barisBelumBerikut?.jatuhTempo || '',
        dataCetak,
      });
      fetchData();
    } catch (error) { 
      console.error(error); 
      showAlert('❌ Gagal: ' + error.message); 
    }
    setIsProcessing(false);
  };

  // ===== LOADING =====
  if (loading) {
    return (
      <div style={styles.wrapper}>
        <SidebarAdmin />
        <div style={styles.mainContent(isMobile)}>
          <div style={styles.loadingState}>
            <div style={styles.spinner}></div>
            <p>Memuat data keuangan...</p>
          </div>
        </div>
        <style>{`@keyframes spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  if (!student) return null;

  const sisa = getSisaTagihan();
  const isLunas = isAlreadyLunas();
  const masa = getMasaStatus();
  // 🔥 BARU: detektor "dua buku tidak cocok" -- ringkasan (field siswa) vs
  // buku besar (finance_logs). Mendukung filter siklus paket berjalan via student.tanggalMulai.
  const selisihBuku = selisihRingkasanVsLedger({ logs: financeLogs, totalBayar: student.totalBayar, tanggalMulai: student.tanggalMulai });
  const totalSemuaUangMasuk = financeLogs
    .filter((l) => l && l.type === 'Pemasukan' && l.method !== 'Cicilan')
    .reduce((s, l) => s + (Math.round(Number(l.amount) || 0)), 0);

  // 🔥 BARU (2026-11-16): Pelacakan kuota sesi pertemuan English Course (8x/bulan)
  const isEnglishUtama = student?.kategori === 'English' || isProgramEnglish(student?.studentId);
  const kuotaEnglishUtama = isEnglishUtama
    ? hitungKuotaEnglishCourse({
        durasiBulan: student.durasiBulan || 1,
        tanggalMulai: student.tanggalMulai,
        attendanceList: englishAttendance,
        teacherLogs: englishTeacherLogs,
        student,
        totalSesiCustom: student.totalSesiCustom || null,
      })
    : null;

  return (
    <div style={styles.wrapper}>
      <SidebarAdmin />
      <div style={styles.mainContent(isMobile)}>
        
        {alertMsg && <div style={styles.toast}>{alertMsg}</div>}

        {/* BREADCRUMB */}
        <div style={styles.breadcrumb(isMobile)}>
          <button onClick={() => navigate('/admin/students')} style={styles.backBtn}>
            <ArrowLeft size={16} /> Kembali
          </button>
          <div style={styles.breadcrumbTrail}>
            <Home size={12} color="#94a3b8" />
            <ChevronRight size={12} color="#94a3b8" />
            <span style={{color: '#94a3b8'}}>Siswa</span>
            <ChevronRight size={12} color="#94a3b8" />
            <span style={{color: '#8b5cf6', fontWeight: 'bold'}}>Keuangan</span>
          </div>
        </div>

        {/* STUDENT CARD */}
        <div style={styles.studentCard(isMobile)}>
          <div style={{ ...styles.studentAvatar, overflow: 'hidden' }}>
            {student.fotoUrl ? (
              <img src={student.fotoUrl} alt={student.nama} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              getInitials(student.nama)
            )}
          </div>
          <div style={styles.studentInfo}>
            <h3 style={styles.studentName}>{student.nama}</h3>
            <div style={styles.studentMeta}>
              <span style={styles.idBadge}>📋 {student.studentId || '-'}</span>
              <span style={styles.programBadge}>
                {student.kategori === 'English' ? '🇬🇧 English' : '📚 Reguler'}
              </span>
              {Array.isArray(student.extraPrograms) && student.extraPrograms.filter(p => p.status === 'Aktif').map(ep => (
                <span key={ep.id} style={{ ...styles.programBadge, background: '#ede9fe', color: '#6d28d9', border: '1px solid #ddd6fe' }}>
                  🇬🇧 {ep.namaProgram}
                </span>
              ))}
              {kuotaEnglishUtama ? (
                <button
                  type="button"
                  onClick={() => {
                    setModalRincianData({
                      ...kuotaEnglishUtama,
                      namaSiswa: student.nama,
                      namaProgram: 'English Course'
                    });
                    setShowModalRincianSesi(true);
                  }}
                  style={{
                    ...styles.masaBadge,
                    background: kuotaEnglishUtama.badgeWarna.bg,
                    color: kuotaEnglishUtama.badgeWarna.color,
                    border: `1px solid ${kuotaEnglishUtama.badgeWarna.border}`,
                    cursor: 'pointer'
                  }}
                  title="Klik untuk melihat rincian sesi pertemuan English Course"
                >
                  <Clock size={10} /> {kuotaEnglishUtama.labelStatus}
                </button>
              ) : (
                <span style={{...styles.masaBadge, background: masa.bg, color: masa.color}}>
                  <Clock size={10} /> {masa.label}
                </span>
              )}
            </div>
          </div>
          <div style={{display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap', alignItems: 'center'}}>
            {isKeringananAktif(student) ? (
              <button
                type="button"
                onClick={handleBatalkanKeringanan}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '8px 12px', borderRadius: 10, border: '1px solid #f59e0b',
                  background: '#fffbeb', color: '#b45309', fontSize: 12, fontWeight: 700, cursor: 'pointer'
                }}
                title={`Alasan: ${student.keringananAlasan || 'Janji bayar'}. Klik untuk mencabut keringanan.`}
              >
                <ShieldCheck size={14} /> Keringanan s.d. {student.keringananSampai} (Cabut)
              </button>
            ) : (
              <button
                type="button"
                onClick={openKeringananModal}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '8px 12px', borderRadius: 10, border: '1px solid #cbd5e1',
                  background: '#ffffff', color: '#475569', fontSize: 12, fontWeight: 700, cursor: 'pointer'
                }}
                title="Aktifkan akses belajar sementara (Janji Bayar) tanpa mengubah tagihan keuangan"
              >
                <ShieldCheck size={14} /> Beri Keringanan
              </button>
            )}
            <div style={styles.lunasBadge(isLunas)}>
              {isLunas ? <><CheckCircle size={14} /> LUNAS</> : <><Clock size={14} /> BELUM</>}
            </div>
          </div>
        </div>

        {selisihBuku !== 0 && (
          <div style={styles.bannerSelisih}>
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2, color: '#d97706' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: '#92400e', marginBottom: 4 }}>
                ⚠️ Ringkasan Siswa & Buku Kas Tidak Cocok (Selisih Rp {Math.abs(selisihBuku).toLocaleString()})
              </div>
              <div style={{ fontSize: 12, color: '#78350f', lineHeight: 1.5 }}>
                {selisihBuku < 0 ? (
                  <>
                    Field <b>Total Dibayar</b> di profil siswa saat ini tercatat <b>Rp {(student.totalBayar || 0).toLocaleString()}</b>,
                    padahal uang riil di kwitansi/buku kas baru <b>Rp {totalSemuaUangMasuk.toLocaleString()}</b>.
                    Status "Lunas" saat ini adalah <b>Lunas Semu</b> (tanpa kwitansi/mutasi uang riil untuk selisih Rp {Math.abs(selisihBuku).toLocaleString()}).
                  </>
                ) : (
                  <>
                    Uang riil yang masuk di kwitansi/buku kas (<b>Rp {totalSemuaUangMasuk.toLocaleString()}</b>) lebih besar daripada yang tercatat di profil siswa.
                  </>
                )}
              </div>
              <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={handleSinkronkanKeBukuBesar}
                  disabled={isProcessing}
                  style={styles.btnSinkronBuku}
                  title="Klik untuk menyinkronkan data siswa persis dengan riwayat kwitansi buku besar"
                >
                  ⚡ Sinkronkan Ringkasan ke Buku Kas (Pulihkan Tagihan Rp {Math.max(0, (student.totalTagihan || 0) - totalSemuaUangMasuk).toLocaleString()})
                </button>
              </div>
            </div>
          </div>
        )}

        <div style={styles.gridContainer(isMobile)}>
          {/* KIRI - Ringkasan & Paket Tambahan */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
            <div style={styles.card}>
              <h3 style={styles.cardTitle}><Wallet size={18} /> Ringkasan Tagihan (Paket Berjalan)</h3>
            
            <div style={styles.progressSection}>
              <div style={styles.progressBar}>
                <div style={styles.progressFill(getProgressPercent())}></div>
              </div>
              <div style={styles.progressLabel}>
                <span>{getProgressPercent()}% Terbayar (Paket Berjalan)</span>
                <span>Rp {(student.totalBayar || 0).toLocaleString()} / Rp {(student.totalTagihan || 0).toLocaleString()}</span>
              </div>
            </div>

            <div style={styles.financeGrid}>
              <div style={styles.financeItem}>
                <TrendingUp size={16} color="#3b82f6" />
                <div>
                  <span style={styles.financeLabel}>Total Tagihan Paket</span>
                  <strong style={styles.financeValue}>Rp {(student.totalTagihan || 0).toLocaleString()}</strong>
                </div>
              </div>
              <div style={styles.financeItem}>
                <DollarSign size={16} color="#10b981" />
                <div>
                  <span style={styles.financeLabel}>Dibayar</span>
                  <strong style={{...styles.financeValue, color: '#10b981'}}>Rp {(student.totalBayar || 0).toLocaleString()}</strong>
                </div>
              </div>
              <div style={styles.financeItem}>
                <Receipt size={16} color={sisa > 0 ? '#ef4444' : '#10b981'} />
                <div>
                  <span style={styles.financeLabel}>Sisa Tagihan</span>
                  <strong style={{...styles.financeValue, color: sisa > 0 ? '#ef4444' : '#10b981'}}>Rp {sisa.toLocaleString()}</strong>
                </div>
              </div>
              <div style={styles.financeItem}>
                <Calendar size={16} color="#8b5cf6" />
                <div>
                  <span style={styles.financeLabel}>Masa Paket Aktif</span>
                  <strong style={{...styles.financeValue, fontSize: 11}}>
                    {student.tanggalMulai || '-'} → {student.tanggalSelesai || '-'} ({student.durasiBulan || 1} Bulan)
                  </strong>
                </div>
              </div>
              <div style={styles.financeItem}>
                <CreditCard size={16} color="#f59e0b" />
                <div>
                  <span style={styles.financeLabel}>Metode Bayar</span>
                  <strong style={{...styles.financeValue, fontSize: 11}}>
                    {student.metodeBayar || '-'}
                  </strong>
                </div>
              </div>
            </div>

            {/* 🔥 BARU (2026-11-16): Pelacakan Kuota Sesi Pertemuan English Course (8x/bulan) */}
            {kuotaEnglishUtama && (
              <div style={{
                marginTop: 14,
                padding: '12px 14px',
                background: kuotaEnglishUtama.isHabis ? '#fef2f2' : '#f0fdf4',
                border: `1px solid ${kuotaEnglishUtama.isHabis ? '#fecaca' : '#bbf7d0'}`,
                borderRadius: 10
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <strong style={{ fontSize: 12, color: kuotaEnglishUtama.isHabis ? '#991b1b' : '#166534', display: 'flex', alignItems: 'center', gap: 6 }}>
                    🇬🇧 Kuota Pertemuan ({kuotaEnglishUtama.sesiTerpakai} / {kuotaEnglishUtama.totalKuota} Sesi)
                  </strong>
                  <button
                    type="button"
                    onClick={() => {
                      setModalRincianData({
                        ...kuotaEnglishUtama,
                        namaSiswa: student.nama,
                        namaProgram: 'English Course'
                      });
                      setShowModalRincianSesi(true);
                    }}
                    style={{
                      background: 'white',
                      border: '1px solid #cbd5e1',
                      padding: '3px 8px',
                      borderRadius: 6,
                      fontSize: 10.5,
                      fontWeight: 700,
                      color: '#475569',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <Eye size={11} /> Rincian Sesi ({kuotaEnglishUtama.sesiTerpakai})
                  </button>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: '#e2e8f0', overflow: 'hidden', margin: '6px 0' }}>
                  <div style={{
                    height: '100%',
                    width: `${kuotaEnglishUtama.persentase}%`,
                    background: kuotaEnglishUtama.isHabis ? '#ef4444' : '#10b981',
                    transition: 'width 0.3s'
                  }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: '#64748b' }}>
                  <span>{kuotaEnglishUtama.isHabis ? '🔴 Paket Habis (8/8 Sesi Selesai)' : `🟢 Sisa ${kuotaEnglishUtama.sisaSesi}x pertemuan lagi`}</span>
                  <span>Standar: 8 Sesi / Bulan</span>
                </div>
              </div>
            )}

            {/* Total Akumulasi Riwayat Uang Diterima Sepanjang Waktu */}
            <div style={{
              marginTop: 12,
              padding: '9px 12px',
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: 8,
              fontSize: 11,
              color: '#64748b',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <span>📊 Akumulasi Penerimaan Sejak Masuk:</span>
              <strong style={{ color: '#0f766e', fontSize: 12 }}>
                Rp {totalSemuaUangMasuk.toLocaleString()} ({financeLogs.filter(l => l.type === 'Pemasukan' && l.method !== 'Cicilan').length} transaksi)
              </strong>
            </div>

            {/* === PUSAT AKSI KEUANGAN SISWA TERINTEGRASI === */}
            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 9 }}>
              {/* 1. Tombol Bayar Tagihan (jika belum lunas) */}
              {!isLunas && !isPendaftaranLunas() && (
                <button onClick={() => openBayarModal(null)} style={styles.btnLunasin}>
                  <CheckCircle size={16} /> Bayar Sisa Tagihan (Rp {sisa.toLocaleString()})
                </button>
              )}

              {/* 2. Tombol Terpadu: Perpanjang, Lanjut Setelah Off, atau Ganti/Upgrade Paket */}
              <button
                type="button"
                onClick={() => openKelolaPaketModal('perpanjang')}
                style={{
                  width: '100%',
                  padding: '13px 14px',
                  background: 'linear-gradient(135deg, #2563eb, #6d28d9)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 10,
                  fontWeight: 'bold',
                  fontSize: 13.5,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  boxShadow: '0 4px 12px rgba(79,70,229,0.28)'
                }}
              >
                <Calendar size={16} /> 🎓 Perpanjang / Lanjut Belajar / Ganti Paket
              </button>

              {/* 4. Tombol Tambah Program English Course / Lainnya */}
              <button
                type="button"
                onClick={() => {
                  const defaultNominal = (allPrices?.english?.levels?.find(l => l.id === 'junior')?.price) || 200000;
                  setTambahProgramData({
                    programType: 'English Course',
                    level: 'Junior',
                    durasiBulan: 1,
                    nominalBulanan: defaultNominal,
                    tanggalMulai: tanggalLokalHariIni(),
                    metodeBayar: 'Tunai',
                    refTransfer: '',
                    catatan: '',
                  });
                  setTambahProgramBukti(null);
                  setShowTambahProgramModal(true);
                }}
                style={{
                  width: '100%',
                  padding: '11px 14px',
                  background: 'linear-gradient(135deg, #059669, #10b981)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 10,
                  fontWeight: 'bold',
                  fontSize: 12.5,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  boxShadow: '0 3px 10px rgba(16,185,129,0.2)'
                }}
              >
                <PlusCircle size={15} /> 🇬🇧 Tambah Paket English Course / Lainnya
              </button>

              {/* 5. Menu Penyesuaian & Koreksi Darurat (Dikelompokkan rapi agar tidak salah pencet) */}
              <div style={{ marginTop: 6, borderTop: '1px dashed #cbd5e1', paddingTop: 8 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => { setPenyesuaianData({ kesepakatan: String(student?.totalTagihan || ''), alasan: '', rincian: '', durasi: '' }); setShowPenyesuaianModal(true); }}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      background: '#f0fdfa',
                      color: '#0f766e',
                      border: '1px solid #99f6e4',
                      borderRadius: 8,
                      fontWeight: 600,
                      fontSize: 11,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4
                    }}
                    title="Penawaran / diskon keluarga / promo"
                  >
                    <Edit3 size={12} /> Diskon / Penawaran
                  </button>
                  <button
                    type="button"
                    onClick={openKoreksiModal}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      background: '#fffbeb',
                      color: '#b45309',
                      border: '1px solid #fde68a',
                      borderRadius: 8,
                      fontWeight: 600,
                      fontSize: 11,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4
                    }}
                    title="Hanya jika admin salah ketik tanggal/nama"
                  >
                    <ShieldAlert size={12} /> Koreksi Data (Salah Input)
                  </button>
                </div>
                <div style={{ marginTop: 8 }}>
                  {String(student?.status || '').toLowerCase() === 'cuti' ? (
                    <button
                      type="button"
                      onClick={handleAktifkanDariCuti}
                      style={{
                        width: '100%', padding: '8px 10px', borderRadius: 8,
                        background: '#ecfdf5', color: '#047857', border: '1px solid #6ee7b7',
                        fontWeight: 700, fontSize: 11.5, cursor: 'pointer',
                      }}
                    >
                      ▶️ Siswa Sedang Cuti/Off ({student.cutiSejak || '-'}) — Klik untuk Aktifkan Kembali
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setAlasanCuti(''); setShowCutiModal(true); }}
                      style={{
                        width: '100%', padding: '8px 10px', borderRadius: 8,
                        background: '#f8fafc', color: '#475569', border: '1px solid #cbd5e1',
                        fontWeight: 700, fontSize: 11, cursor: 'pointer',
                      }}
                      title="Tandai cuti/off sementara (mis. Februari tidak masuk, lanjut lagi Maret). Rapor & piutang tetap tersimpan."
                    >
                      ⏸️ Tandai Cuti / Off Sementara (Berhenti Sementara)
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* CARD PROGRAM & PAKET TAMBAHAN (MULTI-PROGRAM) */}
          <div style={styles.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 8, borderBottom: '2px solid #f1f5f9' }}>
              <h3 style={{ margin: 0, fontSize: 14, color: '#1e293b', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 8 }}>
                📦 Paket &amp; Program Tambahan ({(student.extraPrograms || []).filter(p => p.status === 'Aktif').length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  const defaultNominal = (allPrices?.english?.levels?.find(l => l.id === 'junior')?.price) || 200000;
                  setTambahProgramData({
                    programType: 'English Course',
                    level: 'Junior',
                    durasiBulan: 1,
                    nominalBulanan: defaultNominal,
                    tanggalMulai: tanggalLokalHariIni(),
                    metodeBayar: 'Tunai',
                    refTransfer: '',
                    catatan: '',
                  });
                  setTambahProgramBukti(null);
                  setShowTambahProgramModal(true);
                }}
                style={{ background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', padding: '4px 10px', borderRadius: 8, fontSize: 11, fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <PlusCircle size={12} /> Tambah
              </button>
            </div>

            {(!student.extraPrograms || student.extraPrograms.length === 0) ? (
              <div style={{ textAlign: 'center', padding: '16px 8px', color: '#94a3b8', fontSize: 12, lineHeight: 1.5 }}>
                Belum ada paket tambahan (seperti English Course atau Kelas Khusus). Klik tombol <strong>Tambah Paket English Course</strong> di atas untuk mendaftarkan.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {student.extraPrograms.map((prog) => {
                  const masaProg = getMasaStatusExtra(prog.tanggalSelesai);
                  const isAktif = prog.status !== 'Nonaktif';
                  const isProgEng = isProgramEnglish(prog.programType || prog.namaProgram);
                  const kuotaProg = isProgEng ? hitungKuotaEnglishCourse({
                    durasiBulan: prog.durasiBulan || 1,
                    tanggalMulai: prog.tanggalMulai,
                    attendanceList: englishAttendance,
                    teacherLogs: englishTeacherLogs,
                    student
                  }) : null;

                  return (
                    <div key={prog.id} style={{ background: isAktif ? '#f8fafc' : '#f1f5f9', border: `1px solid ${isAktif ? '#e2e8f0' : '#cbd5e1'}`, borderRadius: 10, padding: 12, opacity: isAktif ? 1 : 0.65 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                        <div>
                          <strong style={{ fontSize: 13, color: '#1e293b', display: 'block' }}>
                            {prog.namaProgram}
                          </strong>
                          <span style={{ fontSize: 10, color: '#64748b' }}>
                            📅 Mulai: {prog.tanggalMulai} • Durasi: {prog.durasiBulan} Bulan {kuotaProg ? `(${kuotaProg.totalKuota} Sesi)` : `(s.d ${prog.tanggalSelesai})`}
                          </span>
                        </div>
                        {kuotaProg ? (
                          <span style={{ ...styles.masaBadge, background: kuotaProg.badgeWarna.bg, color: kuotaProg.badgeWarna.color, border: `1px solid ${kuotaProg.badgeWarna.border}`, fontSize: 10 }}>
                            {kuotaProg.labelStatus}
                          </span>
                        ) : (
                          <span style={{ ...styles.masaBadge, background: isAktif ? masaProg.bg : '#e2e8f0', color: isAktif ? masaProg.color : '#64748b', fontSize: 10 }}>
                            {isAktif ? masaProg.label : 'Nonaktif'}
                          </span>
                        )}
                      </div>

                      {/* Bar kuota khusus English Course */}
                      {kuotaProg && (
                        <div style={{ margin: '6px 0 8px 0', background: '#f1f5f9', padding: '6px 8px', borderRadius: 6 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#475569', marginBottom: 3 }}>
                            <span>Sesi Pertemuan: <strong>{kuotaProg.sesiTerpakai} / {kuotaProg.totalKuota} Sesi</strong></span>
                            <span>{kuotaProg.isHabis ? '🔴 Habis' : `🟢 Sisa ${kuotaProg.sisaSesi} sesi`}</span>
                          </div>
                          <div style={{ height: 6, borderRadius: 3, background: '#e2e8f0', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${kuotaProg.persentase}%`, background: kuotaProg.isHabis ? '#ef4444' : '#10b981' }} />
                          </div>
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#475569', marginTop: 6, flexWrap: 'wrap', gap: 6 }}>
                        <span>
                          Total: <strong>Rp {prog.totalBiaya?.toLocaleString()}</strong> • {prog.metodeBayar} {prog.refTransfer ? `(${prog.refTransfer})` : ''}
                        </span>
                        {isAktif && (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            {kuotaProg && (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalRincianData({
                                    ...kuotaProg,
                                    namaSiswa: student.nama,
                                    namaProgram: prog.namaProgram
                                  });
                                  setShowModalRincianSesi(true);
                                }}
                                style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '4px 8px', borderRadius: 6, fontSize: 11, fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                              >
                                <Eye size={11} /> Sesi ({kuotaProg.sesiTerpakai})
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openPerpanjangExtraModal(prog)}
                              style={{ background: '#7c3aed', color: 'white', border: 'none', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                            >
                              <RefreshCw size={11} /> Perpanjang
                            </button>
                            <button
                              type="button"
                              onClick={() => handleHapusExtraProgram(prog.id, prog.namaProgram)}
                              style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', padding: '4px 8px', borderRadius: 6, fontSize: 10, fontWeight: 'bold', cursor: 'pointer' }}
                              title="Nonaktifkan paket ini"
                            >
                              Nonaktifkan
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

          {/* KANAN - Cicilan & Riwayat */}
          <div style={{display: 'flex', flexDirection: 'column', gap: 15}}>
            {tagihan && tagihan.detailCicilan && tagihan.detailCicilan.length > 0 && (
              <div style={styles.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12, paddingBottom: 8, borderBottom: '2px solid #f1f5f9' }}>
                  <div>
                    <h3 style={{ ...styles.cardTitle, margin: 0, paddingBottom: 0, borderBottom: 'none' }}>
                      <CreditCard size={18} /> Cicilan Paket Berjalan
                    </h3>
                    {tagihan.noKartuCicilan && (
                      <div style={{ fontSize: 10.5, fontFamily: 'monospace', fontWeight: 700, color: '#6d28d9', marginTop: 2 }}>
                        🪪 No. Kartu: {tagihan.noKartuCicilan}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCetakKartuCicilan()}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 10px',
                      borderRadius: 8,
                      border: '1px solid #6d28d9',
                      background: 'linear-gradient(135deg, #6d28d9, #7c3aed)',
                      color: '#ffffff',
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                    title="Cetak 1 lembar A4 berisi 2 rangkap: 50% Atas (Orang Tua) + 50% Bawah (Arsip Kliping Admin)"
                  >
                    <Printer size={12} /> Cetak Kartu Cicilan (2 Rangkap A4)
                  </button>
                </div>
                <div style={styles.cicilanList}>
                  {tagihan.detailCicilan.map((item, idx) => (
                    <div key={idx} style={styles.cicilanItem(item.status)}>
                      <div style={styles.cicilanLeft}>
                        <span style={styles.cicilanNum}>#{item.bulanKe || (idx + 1)}</span>
                        <div>
                          <span style={styles.cicilanDate}>📅 {item.jatuhTempo}</span>
                          {Array.isArray(item.riwayatGeserTenggat) && item.riwayatGeserTenggat.length > 0 && (
                            <div style={{ fontSize: 10, color: '#b45309', marginTop: 2 }}>
                              ↳ digeser {item.riwayatGeserTenggat.length}× (awal: {item.jatuhTempoAwal || item.riwayatGeserTenggat[0].dari})
                            </div>
                          )}
                          {item.keterangan && (
                            <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>{item.keterangan}</div>
                          )}
                        </div>
                      </div>
                      <div style={styles.cicilanRight}>
                        <strong style={styles.cicilanAmount}>Rp {item.nominal?.toLocaleString()}</strong>
                        {isBarisLunas(item) ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={styles.badgeLunas}>✅ Lunas</span>
                            <button
                              onClick={() => cetakKwitansiCicilanItem(item, idx)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '4px 8px',
                                borderRadius: 6,
                                border: '1px solid #7c3aed',
                                background: '#f5f3ff',
                                color: '#6d28d9',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                              title="Cetak Kwitansi Cicilan Ini"
                            >
                              <Printer size={11} /> Kwitansi
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const barisBelum = (tagihan?.detailCicilan || []).find((c) => !isBarisLunas(c));
                                bukaWaStrukBayar({
                                  nominal: item.nominal,
                                  metode: item.metode || 'Tunai',
                                  tanggalBayar: item.tanggalBayar,
                                  noKwitansi: item.noKwitansi || '',
                                  cicilanKe: item.bulanKe || (idx + 1),
                                  sisaTagihan: getSisaTagihan(),
                                  jatuhTempoBerikut: barisBelum?.jatuhTempo || '',
                                });
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                padding: '4px 7px',
                                borderRadius: 6,
                                border: '1px solid #16a34a',
                                background: '#f0fdf4',
                                color: '#15803d',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                              title="Kirim bukti bayar & No. Kwitansi ke WhatsApp Orang Tua"
                            >
                              <MessageCircle size={11} /> WA
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => openRescheduleModal(item, idx)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                padding: '5px 8px',
                                borderRadius: 6,
                                border: '1px solid #fbbf24',
                                background: '#fffbeb',
                                color: '#b45309',
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                              title="Geser tanggal tenggat waktu (resmi dengan alasan audit)"
                            >
                              <Calendar size={11} /> Geser
                            </button>
                            <button onClick={() => openBayarModal(idx)} style={styles.btnBayarCicilan}>Bayar</button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {Array.isArray(tagihan.riwayatCicilanLalu) && tagihan.riwayatCicilanLalu.length > 0 && (
                  <details style={{ marginTop: 14, padding: '8px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 11 }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 'bold', color: '#64748b' }}>
                      📁 Riwayat Cicilan Periode Lalu ({tagihan.riwayatCicilanLalu.length} cicilan)
                    </summary>
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {tagihan.riwayatCicilanLalu.map((p, pIdx) => (
                        <div key={pIdx} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px dashed #e2e8f0', color: '#64748b' }}>
                          <span>#{p.bulanKe || pIdx + 1} ({p.jatuhTempo})</span>
                          <strong>Rp {Number(p.nominal || 0).toLocaleString()} {p.status === 'Lunas' ? '✅ Lunas' : p.status}</strong>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )}

            <div style={styles.card}>
              <h3 style={styles.cardTitle}><Receipt size={18} /> Riwayat Pembayaran</h3>
              {financeLogs.length === 0 ? (
                <div style={styles.emptyHistory}>
                  <AlertCircle size={32} color="#94a3b8" />
                  <p>Belum ada riwayat pembayaran</p>
                </div>
              ) : (
                <div style={styles.historyList}>
                  {financeLogs.slice(0, 10).map((log) => (
                    <div key={log.id} style={styles.historyItem}>
                      <div style={styles.historyLeft}>
                        <div style={styles.historyDot(log.category)}></div>
                        <div>
                          <div style={styles.historyDate}>{log.date}</div>
                          <div style={styles.historyNote}>{log.note || log.category}</div>
                        </div>
                      </div>
                      <div style={styles.historyRight}>
                        {/* 🔥 FIX BUG NYATA: log perpanjangan jalur cicilan
                            (method 'Cicilan') itu KOMITMEN yang uangnya BELUM
                            diterima -- sebelumnya tampil persis seperti
                            pembayaran sah ("+ Rp ..." hijau), jadi riwayat
                            ini menyesatkan (siswa dikira sudah bayar, dan
                            nominalnya kembar dengan cicilan yang nanti
                            beneran dibayar). Sekarang dibedakan jelas. */}
                        {log.method === 'Cicilan' ? (
                          <>
                            <strong style={{color: '#0f766e', fontSize: 11}}>📋 Komitmen Cicilan</strong>
                            <div style={{fontSize: 9, color: '#94a3b8'}}>Rp {log.amount?.toLocaleString()} -- belum diterima</div>
                            <button onClick={() => setKoreksiTransaksiLog(log)} style={styles.btnKwitansiKecil} title="Koreksi nominal/metode transaksi ini">
                              <Edit3 size={10} /> Koreksi
                            </button>
                            <button
                              onClick={() => handleHapusTransaksiSiswa(log)}
                              style={{ ...styles.btnKwitansiKecil, background: '#fef2f2', color: '#dc2626', borderColor: '#fecaca' }}
                              title="Hapus transaksi salah input & hitung ulang status siswa"
                            >
                              <Trash2 size={10} /> Hapus
                            </button>
                          </>
                        ) : (
                          <>
                            <strong style={{color: '#10b981'}}>+ Rp {log.amount?.toLocaleString()}</strong>
                            <div style={{fontSize: 9, color: '#94a3b8'}}>
                              {log.method}
                              {log.noKwitansi && <span style={{color: '#7c3aed', fontWeight: 800}}> • 🧾 {log.noKwitansi}</span>}
                            </div>
                            {/* 🔥 BARU (modul kwitansi): cetak/cetak ulang
                                kwitansi langsung dari riwayat siswa. */}
                            <button onClick={() => cetakUlangKwitansi(log)} style={styles.btnKwitansiKecil} title="Cetak kwitansi">
                              <Printer size={10} /> {log.noKwitansi ? 'Cetak Ulang' : 'Buat Kwitansi'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const barisBelum = (tagihan?.detailCicilan || []).find((c) => !isBarisLunas(c));
                                bukaWaStrukBayar({
                                  nominal: log.amount,
                                  metode: log.method || 'Tunai',
                                  tanggalBayar: log.date,
                                  noKwitansi: log.noKwitansi || '',
                                  cicilanKe: log.cicilanKe || null,
                                  sisaTagihan: log.sisaTagihan != null ? log.sisaTagihan : getSisaTagihan(),
                                  jatuhTempoBerikut: barisBelum?.jatuhTempo || '',
                                });
                              }}
                              style={{ ...styles.btnKwitansiKecil, background: '#f0fdf4', color: '#15803d', borderColor: '#86efac' }}
                              title="Kirim bukti pembayaran ke WhatsApp Orang Tua"
                            >
                              <MessageCircle size={10} /> WA Struk
                            </button>
                            {/* 🔥 BARU: pintu koreksi nominal/metode per baris
                                buku besar (diskon, salah input, salah metode) --
                                termasuk baris bulan lama yang tidak muncul di
                                halaman Riwayat Transaksi (terkunci bulan berjalan). */}
                            <button onClick={() => setKoreksiTransaksiLog(log)} style={styles.btnKwitansiKecil} title="Koreksi nominal/metode transaksi ini">
                              <Edit3 size={10} /> Koreksi
                            </button>
                            <button
                              onClick={() => handleHapusTransaksiSiswa(log)}
                              style={{ ...styles.btnKwitansiKecil, background: '#fef2f2', color: '#dc2626', borderColor: '#fecaca' }}
                              title="Hapus transaksi salah input & hitung ulang status siswa"
                            >
                              <Trash2 size={10} /> Hapus
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ===== MODAL BAYAR ===== */}
        {showPayModal && (
          <div style={styles.modalOverlay} onClick={() => setShowPayModal(false)}>
            <div style={styles.modalContent(isMobile)} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  <CreditCard size={20} /> {payingIndex !== null ? `Bayar Cicilan #${payingIndex + 1}` : 'Pembayaran'}
                </h3>
                <button onClick={() => setShowPayModal(false)} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                <div style={styles.payInfo}>
                  <span>Sisa Tagihan</span>
                  <strong style={{color: '#ef4444'}}>Rp {sisa.toLocaleString()}</strong>
                </div>
                <form onSubmit={handleBayar}>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Jumlah (Rp)</label>
                    <InputRupiah style={styles.input} value={payAmount} onChange={e => setPayAmount(e.target.value)} placeholder="Contoh: 500.000" required autoFocus />
                    {(() => {
                      const nom = parseInt(payAmount || 0, 10) || 0;
                      const jadwalNom = (payingIndex !== null && tagihan?.detailCicilan?.[payingIndex])
                        ? (parseInt(tagihan.detailCicilan[payingIndex].nominal || 0, 10) || 0)
                        : null;
                      if (nom > sisa) {
                        return (
                          <div style={{ fontSize: 11, color: '#dc2626', fontWeight: 700, marginTop: 4 }}>
                            ⛔ Nominal melebihi sisa tagihan (maks. Rp {sisa.toLocaleString()}).
                          </div>
                        );
                      }
                      if (jadwalNom !== null && nom > 0 && nom !== jadwalNom) {
                        return (
                          <div style={{ fontSize: 11, color: '#0369a1', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8, padding: '6px 8px', marginTop: 6 }}>
                            💡 <b>Bayar fleksibel ({nom < jadwalNom ? 'sebagian' : 'lebih dari jadwal'}):</b> sisa tagihan baru <b>Rp {Math.max(0, sisa - nom).toLocaleString()}</b> otomatis disinkronkan ke cicilan berikutnya.
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Metode</label>
                    <select style={styles.input} value={payMethod} onChange={e => setPayMethod(e.target.value)}>
                      <option value="Tunai">💵 Tunai — uang masuk brankas admin</option>
                      <option value="Transfer">💳 Transfer — masuk rekening bimbel</option>
                    </select>
                  </div>
                  {/* 🔥 BARU (modul rekonsiliasi): bukti transfer wajib
                      (nomor struk atau foto) -- pembayaran langsung masuk
                      antrean rekonsiliasi owner dengan status Pending. */}
                  {payMethod === 'Transfer' && (
                    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '12px 12px 2px', marginBottom: 12 }}>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>🏦 Masuk ke Rekening Bimbel</label>
                        <select style={styles.input} value={rekeningBankTransfer} onChange={e => setRekeningBankTransfer(e.target.value)}>
                          <option value="BSI">🟢 BSI — Rekening Utama Bimbel (7373265521)</option>
                          <option value="BCA">🔵 BCA — Rekening BCA (8620553205)</option>
                        </select>
                      </div>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>
                          🏦 Atas Nama Rekening Pengirim (di Mutasi Bank) <span style={{ color: '#ef4444' }}>*sangat penting</span>
                        </label>
                        <input
                          type="text"
                          style={styles.input}
                          value={payRef}
                          onChange={e => setPayRef(e.target.value)}
                          placeholder="Contoh: BCA a.n. Ibu Astatik / Utji Istanti / Bobby Lazuardi"
                        />
                        <div style={{ fontSize: 10, color: '#1e40af', marginTop: 4 }}>
                          💡 Tuliskan nama pemilik rekening bank pengirim persis seperti di bukti transfer, agar Owner langsung cocok saat audit mutasi BCA.
                        </div>
                      </div>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Foto Bukti Transfer</label>
                        <input type="file" accept="image/*" style={{ ...styles.input, padding: 8, background: 'white' }} onChange={e => setPayBukti(e.target.files?.[0] || null)} />
                      </div>
                      <p style={{ margin: '0 0 10px', fontSize: 10, color: '#1e40af' }}>
                        💡 Owner akan mencocokkan dengan mutasi rekening di tab Rekonsiliasi (Pending → Verified).
                      </p>
                    </div>
                  )}
                  <div style={styles.modalFooter}>
                    <button type="button" onClick={() => setShowPayModal(false)} style={styles.btnCancel}>Batal</button>
                    <button type="submit" style={styles.btnSave} disabled={isProcessing}>
                      {isProcessing ? '⏳' : <><Save size={16} /> Bayar</>}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ===== MODAL TERPADU: PERPANJANG / LANJUT SETELAH OFF / GANTI PAKET ===== */}
        {(showPerpanjangModal || showUpgradeModal) && (
          <div style={styles.modalOverlay} onClick={() => { if (!isProcessing && !isUpgradeProcessing) { setShowPerpanjangModal(false); setShowUpgradeModal(false); } }}>
            <div style={{...styles.modalContent(isMobile), maxWidth: '560px'}} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  <RefreshCw size={20} color="#4f46e5" /> Kelola Paket &amp; Masa Aktif Siswa
                </h3>
                <button onClick={() => { setShowPerpanjangModal(false); setShowUpgradeModal(false); }} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                {/* 2 TAB TERPADU */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14, background: '#f1f5f9', padding: 5, borderRadius: 12 }}>
                  <button
                    type="button"
                    onClick={() => setTabKelolaPaket('perpanjang')}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 9,
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 800,
                      fontSize: 12,
                      background: tabKelolaPaket === 'perpanjang' ? '#4f46e5' : 'transparent',
                      color: tabKelolaPaket === 'perpanjang' ? '#ffffff' : '#475569',
                      boxShadow: tabKelolaPaket === 'perpanjang' ? '0 2px 6px rgba(79,70,229,0.25)' : 'none',
                    }}
                  >
                    📅 Perpanjang / Lanjut Setelah Off
                  </button>
                  <button
                    type="button"
                    onClick={() => setTabKelolaPaket('upgrade')}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 9,
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 800,
                      fontSize: 12,
                      background: tabKelolaPaket === 'upgrade' ? '#2563eb' : 'transparent',
                      color: tabKelolaPaket === 'upgrade' ? '#ffffff' : '#475569',
                      boxShadow: tabKelolaPaket === 'upgrade' ? '0 2px 6px rgba(37,99,235,0.25)' : 'none',
                    }}
                  >
                    🔄 Ganti / Upgrade Paket
                  </button>
                </div>

                {tabKelolaPaket === 'perpanjang' ? (
                  <>
                    <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 10, padding: '9px 12px', marginBottom: 12, fontSize: 11.5, color: '#4c1d95', lineHeight: 1.5 }}>
                      📌 <b>Pakai tab ini</b> untuk memperpanjang periode baru ATAU mengaktifkan lagi siswa yang sempat berhenti/off (mis. off Agustus → lanjut lagi Desember).
                    </div>

                    <div style={styles.payInfo}>
                      <span>Paket Saat Ini</span>
                      <strong>{namaPaketAktif || student.detailProgram || '-'}</strong>
                    </div>
                    <div style={styles.payInfo}>
                      <span>Harga per Bulan</span>
                      <strong style={{color: hargaPaket <= 0 ? '#ef4444' : '#1e293b'}}>
                        Rp {hargaPaket.toLocaleString()}
                        {hargaPaket <= 0 && ' ⚠️ Cek Settings'}
                      </strong>
                    </div>
                    <div style={styles.payInfo}>
                      <span>Berakhir Sebelumnya</span>
                      <strong style={{color: (student.tanggalSelesai && student.tanggalSelesai < tanggalLokalHariIni()) ? '#ef4444' : '#0f766e'}}>
                        {student.tanggalSelesai || '-'}
                        {student.tanggalSelesai && student.tanggalSelesai < tanggalLokalHariIni() && ' (Sudah Habis / Off)'}
                      </strong>
                    </div>

                    <form onSubmit={handlePerpanjang}>
                      {/* 🔥 PILIHAN MODE TANGGAL MULAI + AUTO-DETEKSI ABSENSI MASA TELAT (TAHAP 4) */}
                      {student.tanggalSelesai && student.tanggalSelesai < tanggalLokalHariIni() && (
                        <div style={{
                          background: absensiMasaTelat?.wajibSambungLama ? '#fef2f2' : '#ecfdf5',
                          border: `1.5px solid ${absensiMasaTelat?.wajibSambungLama ? '#fca5a5' : '#6ee7b7'}`,
                          borderRadius: 10, padding: 12, marginBottom: 12,
                        }}>
                          {absensiMasaTelat?.wajibSambungLama ? (
                            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#991b1b', background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 8, padding: '8px 10px', marginBottom: 10, lineHeight: 1.5 }}>
                              🚨 <b>Terdeteksi {absensiMasaTelat.jumlahHadir}× kehadiran selama masa telat bayar</b> ({absensiMasaTelat.daftarTanggalHadir.slice(0, 5).join(', ')}). Sesuai aturan anti hari gratis, siklus otomatis dipilih <b>Sambung dari {student.tanggalSelesai}</b>!
                            </div>
                          ) : (
                            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#065f46', background: '#dcfce7', border: '1px solid #86efac', borderRadius: 8, padding: '7px 10px', marginBottom: 10, lineHeight: 1.45 }}>
                              ✅ <b>Terdeteksi 0 kehadiran sejak {student.tanggalSelesai}</b> (benar-benar off/cuti) — aman menggunakan <b>Mulai Baru</b>.
                            </div>
                          )}
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>
                            📅 Cara Hitung Mulai Masa Paket Baru:
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <label style={{
                              display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 10px', borderRadius: 8, cursor: 'pointer',
                              background: perpanjangData.modeMulai === 'sambung_lama' ? '#ffffff' : 'transparent',
                              border: perpanjangData.modeMulai === 'sambung_lama' ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                            }}>
                              <input
                                type="radio"
                                name="modeMulaiPerpanjang"
                                checked={perpanjangData.modeMulai === 'sambung_lama'}
                                onChange={() => setPerpanjangData(prev => ({ ...prev, modeMulai: 'sambung_lama' }))}
                                style={{ marginTop: 2 }}
                              />
                              <div>
                                <div style={{ fontSize: 12, fontWeight: 800, color: '#1e3a8a' }}>
                                  🔗 Sambung dari Tanggal Habis Lama ({student.tanggalSelesai}) {absensiMasaTelat?.wajibSambungLama ? '— WAJIB (Tetap Masuk)' : ''}
                                </div>
                                <div style={{ fontSize: 10.5, color: '#475569', marginTop: 2 }}>
                                  Jika siswa <b>tetap masuk les selama telat bayar</b> (mis. habis tgl 12, bayar tgl 24), siklus tetap sambung dari tgl 12 agar tidak ada hari gratis.
                                </div>
                              </div>
                            </label>

                            <label style={{
                              display: 'flex', alignItems: 'flex-start', gap: 8, padding: '8px 10px', borderRadius: 8, cursor: 'pointer',
                              background: perpanjangData.modeMulai !== 'sambung_lama' ? '#ffffff' : 'transparent',
                              border: perpanjangData.modeMulai !== 'sambung_lama' ? '1.5px solid #10b981' : '1px solid #cbd5e1',
                            }}>
                              <input
                                type="radio"
                                name="modeMulaiPerpanjang"
                                checked={perpanjangData.modeMulai !== 'sambung_lama'}
                                onChange={() => setPerpanjangData(prev => ({ ...prev, modeMulai: 'mulai_baru' }))}
                                style={{ marginTop: 2 }}
                              />
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: 12, fontWeight: 800, color: '#065f46' }}>
                                  🚀 Mulai Baru dari Tanggal Aktif (Untuk Siswa Benar-Benar Off / Cuti)
                                </div>
                                <div style={{ fontSize: 10.5, color: '#047857', marginTop: 2 }}>
                                  Contoh: off penuh bulan Februari (0 masuk), baru aktif lagi Maret → dihitung penuh mulai tanggal masuk baru.
                                </div>
                                {perpanjangData.modeMulai !== 'sambung_lama' && (
                                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                    <div>
                                      <label style={{ display: 'block', fontSize: 10.5, fontWeight: 700, color: '#065f46', marginBottom: 3 }}>
                                        Tanggal Mulai Periode Baru:
                                      </label>
                                      <input
                                        type="date"
                                        value={perpanjangData.tanggalMulaiManual || tanggalLokalHariIni()}
                                        onChange={e => setPerpanjangData(prev => ({ ...prev, modeMulai: 'mulai_baru', tanggalMulaiManual: e.target.value }))}
                                        style={{ ...styles.input, padding: '6px 10px', fontSize: 12, background: 'white' }}
                                      />
                                    </div>
                                    {absensiMasaTelat?.wajibSambungLama && (
                                      <div>
                                        <label style={{ display: 'block', fontSize: 10.5, fontWeight: 800, color: '#b91c1c', marginBottom: 3 }}>
                                          ⚠️ Alasan Override Mulai Baru (Wajib — Masuk Radar Owner):
                                        </label>
                                        <input
                                          type="text"
                                          value={alasanOverrideTelat}
                                          onChange={e => setAlasanOverrideTelat(e.target.value)}
                                          placeholder="Contoh: Arahan khusus Owner / salah absen di tanggal tersebut"
                                          style={{ ...styles.input, padding: '6px 10px', fontSize: 11.5, background: '#fff5f5', borderColor: '#f87171' }}
                                        />
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </label>
                          </div>

                          {sisa > 0 && (
                            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 10, padding: '8px 10px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 11, color: '#92400e', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(perpanjangData.abaikanSisaLama)}
                                onChange={e => setPerpanjangData(prev => ({ ...prev, abaikanSisaLama: e.target.checked }))}
                                style={{ marginTop: 2 }}
                              />
                              <span>
                                <b>Tutup sisa tagihan periode lama (Rp {sisa.toLocaleString()})</b> — centang hanya jika sudah ada arahan khusus Owner (aturan baku: tagihan lama selalu tetap menjadi tagihan).
                              </span>
                            </label>
                          )}
                        </div>
                      )}

                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Pilih Durasi (bisa 1–60 bulan termasuk 5 bulan)</label>
                        <PilihDurasiBulan
                          value={perpanjangData.durasiTambah}
                          onChange={(n) => setPerpanjangData(prev => ({ ...prev, durasiTambah: n }))}
                          hargaPerBulan={hargaPaket}
                          bolehKosong
                          style={styles.input}
                        />
                      </div>

                      {perpanjangData.durasiTambah > 0 && (
                        <div style={{ background: '#fdf4ff', border: '1px solid #f5d0fe', borderRadius: 10, padding: '12px 12px 6px', marginBottom: 12 }}>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>🎁 Bonus Bulan Promo (opsional — tidak ditagih)</label>
                            <input
                              type="number"
                              min={0}
                              max={24}
                              value={normalisasiBonus(perpanjangData.bonusBulan)}
                              onChange={e => setPerpanjangData(prev => ({ ...prev, bonusBulan: e.target.value === '' ? 0 : parseInt(e.target.value, 10) }))}
                              style={styles.input}
                            />
                            <p style={{ fontSize: 10.5, color: '#86198f', margin: '4px 0 0', lineHeight: 1.5 }}>
                              Promo seperti "bayar 2 dapat 3": pilih durasi 2 bulan, isi bonus 1. Bonus tidak ditagih, tapi masa aktif tetap bertambah.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* PREVIEW PERIODE BARU YANG SELALU SINKRON */}
                      {rencanaPerpanjangSaatIni()?.tanggalSelesaiBaru && (
                        <div style={{ background: '#eff6ff', border: '1.5px solid #93c5fd', borderRadius: 10, padding: '10px 12px', marginBottom: 12, fontSize: 12, color: '#1e3a8a' }}>
                          📅 <b>Masa Paket Baru (Sinkron):</b>{' '}
                          <b>{rencanaPerpanjangSaatIni().tanggalMulaiBaru}</b> → <b>{rencanaPerpanjangSaatIni().tanggalSelesaiBaru}</b>{' '}
                          ({rencanaPerpanjangSaatIni().bulanTotal} Bulan Penuh)
                        </div>
                      )}

                      <div style={styles.inputGroup}>
                        <label style={styles.label}>
                          Total: <strong style={{color: '#10b981'}}>Rp {hitungTotalPerpanjangan().toLocaleString()}</strong>
                          {hitungDiskonLunasPerpanjangan() > 0 && (
                            <span style={{ marginLeft: 6, color: '#15803d', fontSize: 11 }}>
                              (Sudah termasuk Diskon Lunas Gemilang Pro -Rp {hitungDiskonLunasPerpanjangan().toLocaleString()})
                            </span>
                          )}
                          {normalisasiBonus(perpanjangData.bonusBulan) > 0 && ` (+ ${normalisasiBonus(perpanjangData.bonusBulan)} bln bonus GRATIS)`}
                        </label>
                      </div>

                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Metode Pembayaran</label>
                        <div style={styles.tabRow3}>
                          <button type="button" onClick={() => setPerpanjangData(prev => ({...prev, metodeBayar: 'Tunai'}))} style={styles.methodBtn(perpanjangData.metodeBayar === 'Tunai')}>💵 Tunai</button>
                          <button type="button" onClick={() => setPerpanjangData(prev => ({...prev, metodeBayar: 'Transfer'}))} style={styles.methodBtn(perpanjangData.metodeBayar === 'Transfer')}>💳 Transfer</button>
                          <button type="button" onClick={() => setPerpanjangData(prev => ({...prev, metodeBayar: 'Cicilan'}))} style={styles.methodBtn(perpanjangData.metodeBayar === 'Cicilan')}>📋 Cicilan</button>
                        </div>
                      </div>

                      {perpanjangData.metodeBayar === 'Transfer' && (
                        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '12px 12px 2px', marginBottom: 12 }}>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>🏦 Masuk ke Rekening Bimbel</label>
                            <select style={styles.input} value={rekeningBankTransfer} onChange={e => setRekeningBankTransfer(e.target.value)}>
                              <option value="BSI">🟢 BSI — Rekening Utama Bimbel (7373265521)</option>
                              <option value="BCA">🔵 BCA — Rekening BCA (8620553205)</option>
                            </select>
                          </div>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>
                              🏦 Atas Nama Rekening Pengirim (di Mutasi Bank) <span style={{ color: '#ef4444' }}>*sangat penting</span>
                            </label>
                            <input
                              type="text"
                              style={styles.input}
                              value={perpanjangRef}
                              onChange={e => setPerpanjangRef(e.target.value)}
                              placeholder="Contoh: BCA a.n. Ibu Astatik / Utji Istanti / Bobby Lazuardi"
                            />
                            <div style={{ fontSize: 10, color: '#1e40af', marginTop: 4 }}>
                              💡 Tuliskan nama pemilik rekening bank pengirim persis seperti di bukti transfer, agar Owner langsung cocok saat audit mutasi.
                            </div>
                          </div>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>Foto Bukti Transfer</label>
                            <input type="file" accept="image/*" style={{ ...styles.input, padding: 8, background: 'white' }} onChange={e => setPerpanjangBukti(e.target.files?.[0] || null)} />
                          </div>
                        </div>
                      )}

                      {perpanjangData.durasiTambah > 0 && perpanjangData.metodeBayar !== 'Cicilan' && (
                        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 12px', marginBottom: 12, fontSize: 10.5, color: '#166534', lineHeight: 1.6 }}>
                          💡 <b>Alur uang paket (lunas):</b> Kas diterima hari ini <b>Rp {hitungTotalPerpanjangan().toLocaleString()}</b> —
                          omzet diakui bertahap <b>Rp {Math.round(hitungTotalPerpanjangan() / Math.max(1, (rencanaPerpanjangSaatIni()?.bulanTotal || perpanjangData.durasiTambah))).toLocaleString()}/bulan</b> selama {rencanaPerpanjangSaatIni()?.bulanTotal || perpanjangData.durasiTambah} bulan;
                          sisanya tercatat sebagai <b>DANA TITIPAN</b>. Kwitansi terbit otomatis.
                        </div>
                      )}
                      {perpanjangData.durasiTambah > 0 && perpanjangData.metodeBayar === 'Cicilan' && (
                        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 12px', marginBottom: 12, fontSize: 10.5, color: '#92400e', lineHeight: 1.6 }}>
                          📋 <b>Alur cicilan:</b> hari ini baru tercatat KOMITMEN — belum ada uang masuk &amp; belum ada kwitansi.
                          Kwitansi + kas bertambah tiap kali cicilannya beneran dibayar.
                        </div>
                      )}

                      {perpanjangData.metodeBayar === 'Cicilan' && (
                        <>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>Tenor</label>
                            <div style={{display: 'flex', gap: 6, flexWrap: 'wrap'}}>
                              {[1,2,3,4,5,6].map(t => (
                                <button key={t} type="button" onClick={() => setPerpanjangData(prev => ({...prev, tenor: t}))} style={styles.tenorBtn(perpanjangData.tenor === t)}>
                                  {t}x @ Rp {hitungCicilanPerpanjang(t).toLocaleString()}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>Cicilan Pertama</label>
                            <input type="date" style={styles.input} value={perpanjangData.tanggalCicilan1} onChange={e => setPerpanjangData(prev => ({...prev, tanggalCicilan1: e.target.value}))} />
                          </div>
                        </>
                      )}

                      <div style={styles.modalFooter}>
                        <button type="button" onClick={() => { setShowPerpanjangModal(false); setShowUpgradeModal(false); }} style={styles.btnCancel}>Batal</button>
                        <button type="submit" style={styles.btnSave} disabled={isProcessing || hargaPaket <= 0}>
                          {isProcessing ? '⏳' : <><PlusCircle size={16} /> Simpan &amp; Aktifkan Paket</>}
                        </button>
                      </div>
                    </form>
                  </>
                ) : (
                  <>
                    {/* TAB 2: GANTI / UPGRADE PAKET (KREDIT UANG LAMA) */}
                    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
                      <div style={{ fontSize: 12, fontWeight: 'bold', color: '#1e40af', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        💡 Pakai Tab Ini Untuk Ganti / Naik Paket di Tengah Periode
                      </div>
                      <div style={{ fontSize: 11, color: '#1e3a8a', lineHeight: 1.5 }}>
                        Uang yang sudah dibayar siswa di paket berjalan sebesar <b>Rp {parseInt(student.totalBayar || 0).toLocaleString()}</b> otomatis menjadi kredit pengurang paket baru. Orang tua cukup bayar selisihnya!
                      </div>
                    </div>

                    <form onSubmit={handleSimpanUpgrade}>
                      {/* PILIH DURASI PAKET BARU (BEBAS 1–60 BULAN TERMASUK 5 BULAN) */}
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Pilih Durasi Paket Baru (1–60 bulan termasuk 5 bulan)</label>
                        <PilihDurasiBulan
                          value={upgradeData.durasiBulan}
                          onChange={(dur) => {
                            const hargaBln = getHargaBulananPaket(upgradeData.paketId);
                            const totalBaru = dur > 0 ? hargaBln * dur : upgradeData.hargaPaketBaru;
                            setUpgradeData(prev => ({
                              ...prev,
                              durasiBulan: dur,
                              hargaPaketBaru: totalBaru
                            }));
                          }}
                          hargaPerBulan={getHargaBulananPaket(upgradeData.paketId)}
                          style={styles.input}
                        />
                      </div>

                      {/* PILIH JENIS PAKET */}
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Jenis Paket</label>
                        <select
                          value={upgradeData.paketId}
                          onChange={e => {
                            const pkgId = e.target.value;
                            const pkgs = getDaftarPaketUpgrade();
                            const found = pkgs.find(p => p.id === pkgId);
                            const hargaBln = found ? found.price : hargaPaket;
                            const totalBaru = hargaBln * (parseInt(upgradeData.durasiBulan) || 1);
                            setUpgradeData(prev => ({
                              ...prev,
                              paketId: pkgId,
                              paketNama: found?.name || prev.paketNama,
                              hargaPaketBaru: totalBaru
                            }));
                          }}
                          style={styles.input}
                        >
                          {getDaftarPaketUpgrade().map(p => (
                            <option key={p.id} value={p.id}>
                              {p.name} (Rp {p.price.toLocaleString()} / bln)
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* TANGGAL MULAI PAKET BARU */}
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Tanggal Mulai Periode Paket</label>
                        <input
                          type="date"
                          value={upgradeData.tanggalMulai || student.tanggalMulai || tanggalLokalHariIni()}
                          onChange={e => setUpgradeData(prev => ({ ...prev, tanggalMulai: e.target.value }))}
                          style={styles.input}
                        />
                      </div>

                      {/* TOTAL BIAYA PAKET BARU */}
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>
                          Total Biaya Paket Baru (Rp)
                          <small style={{ color: '#64748b', fontWeight: 'normal', marginLeft: 6 }}>(Bisa disesuaikan jika ada diskon khusus)</small>
                        </label>
                        <InputRupiah
                          placeholder="Contoh: 1.750.000"
                          value={upgradeData.hargaPaketBaru}
                          onChange={e => setUpgradeData(prev => ({ ...prev, hargaPaketBaru: e.target.value }))}
                          style={{ ...styles.input, fontWeight: 'bold', fontSize: 16, color: '#1e40af' }}
                          required
                        />
                      </div>

                      {/* KARTU KALKULATOR REKONSILIASI */}
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, marginBottom: 14 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                          <span style={{ color: '#64748b' }}>Total Tagihan Paket Baru:</span>
                          <strong>Rp {(parseInt(upgradeData.hargaPaketBaru) || 0).toLocaleString()}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                          <span style={{ color: '#16a34a' }}>Sudah Dibayar Sebelumnya:</span>
                          <strong style={{ color: '#16a34a' }}>- Rp {parseInt(student.totalBayar || 0).toLocaleString()}</strong>
                        </div>
                        <div style={{ height: 1, background: '#cbd5e1', margin: '6px 0' }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 'bold' }}>
                          <span style={{ color: '#b45309' }}>Sisa Kewajiban yang Harus Diselesaikan:</span>
                          <strong style={{ color: '#b45309' }}>
                            Rp {Math.max(0, (parseInt(upgradeData.hargaPaketBaru) || 0) - parseInt(student.totalBayar || 0)).toLocaleString()}
                          </strong>
                        </div>
                      </div>

                      {/* SKEMA PENYELESAIAN SISA TAGIHAN */}
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Cara Penyelesaian Sisa Tagihan</label>
                        <div style={styles.tabRow3}>
                          <button
                            type="button"
                            onClick={() => setUpgradeData(prev => ({ ...prev, metodeBayar: 'Cicilan' }))}
                            style={styles.methodBtn(upgradeData.metodeBayar === 'Cicilan')}
                          >
                            📋 Cicilan Bertahap
                          </button>
                          <button
                            type="button"
                            onClick={() => setUpgradeData(prev => ({ ...prev, metodeBayar: 'Tunai', bayarHariIni: Math.max(0, (parseInt(upgradeData.hargaPaketBaru) || 0) - parseInt(student.totalBayar || 0)), metodeBayarHariIni: 'Tunai' }))}
                            style={styles.methodBtn(upgradeData.metodeBayar === 'Tunai')}
                          >
                            💵 Lunas Tunai
                          </button>
                          <button
                            type="button"
                            onClick={() => setUpgradeData(prev => ({ ...prev, metodeBayar: 'Transfer', bayarHariIni: Math.max(0, (parseInt(upgradeData.hargaPaketBaru) || 0) - parseInt(student.totalBayar || 0)), metodeBayarHariIni: 'Transfer' }))}
                            style={styles.methodBtn(upgradeData.metodeBayar === 'Transfer')}
                          >
                            💳 Lunas Transfer
                          </button>
                        </div>
                      </div>

                      {upgradeData.metodeBayar === 'Cicilan' && (
                        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '12px 12px 6px', marginBottom: 14 }}>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>Jumlah Angsuran Sisa Tagihan (Tenor)</label>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {[2, 3, 4, 5, 6].map(t => {
                                const sisaUp = Math.max(0, (parseInt(upgradeData.hargaPaketBaru) || 0) - parseInt(student.totalBayar || 0) - (parseInt(upgradeData.bayarHariIni) || 0));
                                const angsuran = Math.round(sisaUp / t);
                                return (
                                  <button
                                    key={t}
                                    type="button"
                                    onClick={() => {
                                      const today = tanggalLokalHariIni();
                                      const dates = [];
                                      for (let i = 1; i <= t; i++) {
                                        dates.push(tambahBulanKeTanggal(today, i));
                                      }
                                      setUpgradeData(prev => ({ ...prev, tenorCicilan: t, customDueDates: dates }));
                                    }}
                                    style={styles.tenorBtn(upgradeData.tenorCicilan === t)}
                                  >
                                    {t}x @ Rp {angsuran.toLocaleString()}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div style={styles.inputGroup}>
                            <label style={styles.label}>Bayar Tambahan Hari Ini? (Opsional)</label>
                            <InputRupiah
                              placeholder="0 jika belum bayar lagi hari ini"
                              value={upgradeData.bayarHariIni}
                              onChange={e => setUpgradeData(prev => ({ ...prev, bayarHariIni: e.target.value }))}
                              style={styles.input}
                            />
                            <div style={{ fontSize: 10.5, color: '#92400e', marginTop: 4 }}>
                              💡 Jika saat upgrade orang tua langsung titip bayar, masukkan nominalnya di sini. Kwitansi otomatis terbit.
                            </div>
                          </div>

                          {parseInt(upgradeData.bayarHariIni) > 0 && (
                            <div style={styles.inputGroup}>
                              <label style={styles.label}>Metode Pembayaran Hari Ini</label>
                              <select
                                value={upgradeData.metodeBayarHariIni}
                                onChange={e => setUpgradeData(prev => ({ ...prev, metodeBayarHariIni: e.target.value }))}
                                style={styles.input}
                              >
                                <option value="Tunai">💵 Tunai (Kasir Brankas)</option>
                                <option value="Transfer">💳 Transfer Bank</option>
                              </select>
                            </div>
                          )}
                        </div>
                      )}

                      {(upgradeData.metodeBayar === 'Transfer' || (upgradeData.metodeBayar === 'Cicilan' && parseInt(upgradeData.bayarHariIni) > 0 && upgradeData.metodeBayarHariIni === 'Transfer')) && (
                        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: 12, marginBottom: 14 }}>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>🏦 Masuk ke Rekening Bimbel</label>
                            <select style={styles.input} value={rekeningBankTransfer} onChange={e => setRekeningBankTransfer(e.target.value)}>
                              <option value="BSI">🟢 BSI — Rekening Utama Bimbel (7373265521)</option>
                              <option value="BCA">🔵 BCA — Rekening BCA (8620553205)</option>
                            </select>
                          </div>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>
                              🏦 Atas Nama Rekening Pengirim (di Mutasi Bank) <span style={{ color: '#ef4444' }}>*Wajib</span>
                            </label>
                            <input
                              type="text"
                              value={upgradeData.refTransfer}
                              onChange={e => setUpgradeData(prev => ({ ...prev, refTransfer: e.target.value }))}
                              placeholder="Contoh: BCA a.n. Orang Tua Siswa"
                              style={styles.input}
                              required
                            />
                          </div>
                          <div style={styles.inputGroup}>
                            <label style={styles.label}>Foto Bukti Transfer (Opsional)</label>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={e => setUpgradeBukti(e.target.files?.[0] || null)}
                              style={{ ...styles.input, padding: 8, background: 'white' }}
                            />
                          </div>
                        </div>
                      )}

                      {/* PREVIEW PERIODE MASA AKTIF BARU */}
                      <div style={{ padding: '8px 12px', background: '#f1f5f9', borderRadius: 8, marginBottom: 14, fontSize: 11.5, color: '#334155' }}>
                        📅 <b>Masa Aktif Paket Baru:</b> {upgradeData.tanggalMulai || student.tanggalMulai || tanggalLokalHariIni()} s.d.{' '}
                        <b>{tambahBulanKeTanggal(upgradeData.tanggalMulai || student.tanggalMulai || tanggalLokalHariIni(), parseInt(upgradeData.durasiBulan) || 1)}</b> ({upgradeData.durasiBulan || 1} Bulan)
                      </div>

                      <div style={styles.modalFooter}>
                        <button type="button" onClick={() => { setShowPerpanjangModal(false); setShowUpgradeModal(false); }} style={styles.btnCancel}>Batal</button>
                        <button type="submit" style={styles.btnSave} disabled={isUpgradeProcessing}>
                          {isUpgradeProcessing ? '⏳ Menyimpan...' : <><Save size={16} /> Simpan &amp; Terapkan Upgrade</>}
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 🔥 BARU: MODAL KOREKSI DATA PAKET */}
        {showPenyesuaianModal && (
          <div style={styles.modalOverlay}>
            <div style={styles.modal}>
              <h3 style={styles.modalTitle}>🤝 Penyesuaian Harga / Penawaran</h3>
              <p style={{ fontSize: 12, color: '#64748b', lineHeight: 1.6 }}>
                Harga katalog: <b>Rp {(student?.totalKatalog || student?.totalTagihan || 0).toLocaleString()}</b>.
                Kesepakatan baru (penawaran, diskon, paket pecah) akan menjadi dasar tagihan,
                cicilan belum lunas dihitung ulang otomatis, dan selisihnya tercatat untuk laporan owner.
                Kwitansi tetap tercetak dari uang riil yang diterima.
              </p>
              <form onSubmit={handlePenyesuaian}>
                <label style={styles.formLabel}>Nominal kesepakatan (Rp)</label>
                <InputRupiah value={penyesuaianData.kesepakatan} onChange={(e) => setPenyesuaianData({ ...penyesuaianData, kesepakatan: e.target.value })} style={styles.formInput} placeholder="Contoh: 1.500.000" required />
                <label style={styles.formLabel}>Kategori Alasan Baku (wajib — masuk Radar Owner)</label>
                <select value={penyesuaianData.kodeAlasan || ''} onChange={(e) => setPenyesuaianData({ ...penyesuaianData, kodeAlasan: e.target.value })} style={styles.formInput} required>
                  <option value="">-- Pilih Kategori Alasan --</option>
                  {KODE_ALASAN_HARGA.map((k) => (
                    <option key={k.kode} value={k.kode}>{k.label}</option>
                  ))}
                </select>
                <label style={styles.formLabel}>Alasan penawaran (wajib — jejak audit)</label>
                <input type="text" value={penyesuaianData.alasan} onChange={(e) => setPenyesuaianData({ ...penyesuaianData, alasan: e.target.value })} style={styles.formInput} placeholder="mis. penawaran keluarga, paket pecah 2 modul, diskon saudara" required />
                <label style={styles.formLabel}>Rincian paket pecah (opsional)</label>
                <textarea value={penyesuaianData.rincian} onChange={(e) => setPenyesuaianData({ ...penyesuaianData, rincian: e.target.value })} style={styles.formInput} rows={2} placeholder="mis. modul eksponen 1.200.000; modul akar 1.200.000" />
                {/* 🔥 BARU (21 Okt, paket promo 2/4/x bulan): kesepakatan
                    boleh membawa durasi paket — tanggal selesai dihitung
                    ulang dari tanggal mulai, tercatat di jejak audit. */}
                <label style={styles.formLabel}>Durasi paket sesuai kesepakatan (bulan — opsional)</label>
                <input type="number" min={1} max={60} value={penyesuaianData.durasi} onChange={(e) => setPenyesuaianData({ ...penyesuaianData, durasi: e.target.value })} style={styles.formInput} placeholder="Kosongkan bila lama paket tidak berubah; isi 2 / 4 / … untuk paket promo" />
                <p style={{ fontSize: 11, color: '#64748b', lineHeight: 1.6, margin: '4px 0 0' }}>
                  📅 Tanggal selesai dihitung ulang = tanggal mulai ({student?.tanggalMulai || 'tidak ditemukan'}) + durasi.
                  Promo seperti "bayar 3 dapat 4": nominal = harga 3 bulan, durasi = 4 bulan.
                </p>
                {normalisasiDurasi(penyesuaianData.durasi) > 0 && student?.tanggalMulai && (
                  <p style={{ fontSize: 11, color: '#0f767e', fontWeight: 700, margin: '4px 0 0' }}>
                    → Tanggal selesai baru: {tambahBulanKeTanggal(student.tanggalMulai, normalisasiDurasi(penyesuaianData.durasi))}
                  </p>
                )}
                {!student?.tanggalMulai && normalisasiDurasi(penyesuaianData.durasi) > 0 && (
                  <p style={{ fontSize: 11, color: '#b45309', fontWeight: 700, margin: '4px 0 0' }}>
                    ⚠️ Siswa ini tidak punya tanggal mulai — durasi akan disimpan, tapi tanggal selesai harus dibetulkan lewat Koreksi Data Paket.
                  </p>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <button type="submit" disabled={isPenyesuaianProcessing} style={{ ...styles.btnKoreksi, background: '#0f767e', borderColor: '#0f767e' }}>
                    {isPenyesuaianProcessing ? 'Menyimpan…' : 'Simpan kesepakatan'}
                  </button>
                  <button type="button" onClick={() => setShowPenyesuaianModal(false)} style={styles.btnKoreksi}>Batal</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {showKoreksiModal && koreksiData && (
          <div style={styles.modalOverlay} onClick={() => !isKoreksiProcessing && setShowKoreksiModal(false)}>
            <div style={{...styles.modalContent(isMobile), maxWidth: '480px'}} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}><Edit3 size={20} /> Koreksi Data Paket</h3>
                <button onClick={() => setShowKoreksiModal(false)} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 12, marginBottom: 16, display: 'flex', gap: 8 }}>
                  <ShieldAlert size={16} color="#f59e0b" style={{ flexShrink: 0, marginTop: 1 }} />
                  <span style={{ fontSize: 11, color: '#92400e', lineHeight: 1.6 }}>
                    Ini buat MEMBETULKAN data yang salah input (bukan buat perpanjangan beneran).
                    Nilai di bawah ini akan LANGSUNG MENIMPA data siswa, tanpa nambah/kurang riwayat transaksi.
                    Wajib isi alasan di bawah -- ini bakal dicatat sebagai jejak audit.
                    ⚠️ Baris Riwayat Pembayaran & kwitansi TIDAK ikut berubah dari sini -- kalau yang salah
                    adalah NOMINAL/METODE satu transaksi (mis. diskon perpanjangan), pakai tombol
                    ✏️ Koreksi pada baris riwayat tersebut di kartu sebelah kanan.
                  </span>
                </div>

                <div style={styles.inputGroup}>
                  <label style={styles.label}>Total Tagihan (Rp)</label>
                  <InputRupiah value={koreksiData.totalTagihan} onChange={e => setKoreksiData(p => ({ ...p, totalTagihan: e.target.value }))} style={styles.input} placeholder="Total Tagihan" />
                </div>
                <div style={styles.inputGroup}>
                  <label style={{ ...styles.label, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Lock size={12} color="#b45309" /> Total Dibayar (Rp) — Terkunci (Anti Lunas Semu)
                  </label>
                  <div style={{ ...styles.input, background: '#f1f5f9', color: '#475569', fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Rp {parseInt(student?.totalBayar || 0).toLocaleString()}</span>
                    <span style={{ fontSize: 10, color: '#b45309', fontWeight: 700 }}>🔒 Hanya dari Buku Kas</span>
                  </div>
                  <p style={{ fontSize: 10, color: '#64748b', margin: '4px 0 0', lineHeight: 1.5 }}>
                    Demi keamanan keuangan, <b>Total Dibayar</b> tidak bisa diketik manual. Untuk menambah pembayaran pakai tombol <b>Bayar</b>; untuk meralat nominal kwitansi pakai tombol <b>✏️ Koreksi</b> di baris Riwayat Pembayaran.
                  </p>
                </div>

                {/* 🔥 BARU: koreksi Metode Pembayaran. Field ini sebelumnya
                    TIDAK BISA dikoreksi sama sekali dari panel ini -- padahal
                    `metodeBayar` menentukan apakah pendaftaran dianggap lunas
                    otomatis (Tunai/Transfer) atau masih berjalan (Cicilan),
                    lihat isPendaftaranLunas(). Kalau ini salah input dari
                    awal (misal admin pencet "Cicilan" padahal siswa bayar
                    "Tunai" penuh, atau sebaliknya), status "Bayar Lunas" /
                    tombol yang muncul di ringkasan bisa ikut salah sampai
                    dibetulkan di sini. */}
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Metode Pembayaran</label>
                  <div style={styles.tabRow3}>
                    <button type="button" onClick={() => setKoreksiData(p => ({ ...p, metodeBayar: 'Tunai' }))} style={styles.methodBtn(koreksiData.metodeBayar === 'Tunai')}>💵 Tunai</button>
                    <button type="button" onClick={() => setKoreksiData(p => ({ ...p, metodeBayar: 'Transfer' }))} style={styles.methodBtn(koreksiData.metodeBayar === 'Transfer')}>💳 Transfer</button>
                    <button type="button" onClick={() => setKoreksiData(p => ({ ...p, metodeBayar: 'Cicilan' }))} style={styles.methodBtn(koreksiData.metodeBayar === 'Cicilan')}>📋 Cicilan</button>
                  </div>
                  {koreksiData.metodeBayar === 'Cicilan' && parseInt(koreksiData.totalBayar || 0) >= parseInt(koreksiData.totalTagihan || 0) && parseInt(koreksiData.totalTagihan || 0) > 0 && (
                    <p style={{ fontSize: 10, color: '#b45309', marginTop: 6, marginBottom: 0 }}>
                      ⚠️ Total Dibayar sudah sama/lebih dari Total Tagihan, tapi metode diset "Cicilan" -- cek lagi apakah ini memang benar.
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 10 }}>
                  <div style={{ ...styles.inputGroup, flex: 1 }}>
                    <label style={styles.label}>Tanggal Mulai</label>
                    <input type="date" value={koreksiData.tanggalMulai} onChange={e => setKoreksiData(p => ({ ...p, tanggalMulai: e.target.value }))} style={styles.input} />
                  </div>
                  <div style={{ ...styles.inputGroup, flex: 1 }}>
                    <label style={styles.label}>Tanggal Selesai</label>
                    <input type="date" value={koreksiData.tanggalSelesai} onChange={e => setKoreksiData(p => ({ ...p, tanggalSelesai: e.target.value }))} style={styles.input} />
                  </div>
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Durasi (bulan)</label>
                  <input type="number" value={koreksiData.durasiBulan} onChange={e => setKoreksiData(p => ({ ...p, durasiBulan: e.target.value }))} style={styles.input} />
                </div>
                <div style={styles.inputGroup}>
                  <label style={styles.label}>Alasan Koreksi <span style={{ color: '#ef4444' }}>*wajib</span></label>
                  <textarea
                    value={koreksiData.alasan}
                    onChange={e => { setKoreksiData(p => ({ ...p, alasan: e.target.value })); if (alasanError) setAlasanError(''); }}
                    placeholder="Contoh: salah pilih metode bayar pas pendaftaran, seharusnya Tunai bukan Cicilan"
                    style={{ ...styles.input, minHeight: 60, resize: 'vertical', fontFamily: 'inherit', borderColor: alasanError ? '#ef4444' : undefined }}
                  />
                  {alasanError && (
                    <p style={{ fontSize: 10.5, color: '#dc2626', fontWeight: 700, margin: '4px 0 0' }}>⚠️ {alasanError}</p>
                  )}
                </div>

                <div style={styles.modalFooter}>
                  <button type="button" onClick={() => setShowKoreksiModal(false)} style={styles.btnCancel}>Batal</button>
                  <button onClick={handleSimpanKoreksi} disabled={isKoreksiProcessing} style={styles.btnSave}>
                    {isKoreksiProcessing ? '⏳' : <><Save size={16} /> Simpan Koreksi</>}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 🔥 BARU: PINTU KOREKSI TRANSAKSI (diskon / salah nominal / salah
            metode per baris buku besar) -- menulis buku besar + data siswa
            atomik, wajib PIN Owner + alasan, tercatat di koreksi_data_log. */}
        {koreksiTransaksiLog && (
          <DialogKoreksiTransaksi
            log={koreksiTransaksiLog}
            siswa={student}
            siswaId={id}
            namaSiswa={student?.nama}
            onClose={() => setKoreksiTransaksiLog(null)}
            onSukses={() => {
              setKoreksiTransaksiLog(null);
              showAlert('✅ Transaksi dikoreksi -- buku besar & data siswa sudah sinkron.');
              fetchData();
            }}
          />
        )}

        {/* ===== MODAL SUKSES BAYAR CICILAN — CHECKLIST SEGITIGA VERIFIKASI (TAHAP 2) ===== */}
        {suksesBayarModal && (
          <div style={styles.modalOverlay} onClick={() => setSuksesBayarModal(null)}>
            <div style={{ ...styles.modalContent(isMobile), maxWidth: '490px' }} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  <CheckCircle size={20} color="#16a34a" /> Pembayaran Tercatat di Sistem!
                </h3>
                <button onClick={() => setSuksesBayarModal(null)} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                {/* Nomor Kwitansi Besar — wajib disalin ke kedua kartu fisik! */}
                <div style={{ background: '#f5f3ff', border: '2px solid #8b5cf6', borderRadius: 12, padding: '12px 14px', textAlign: 'center', marginBottom: 14 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: '#6d28d9', textTransform: 'uppercase', letterSpacing: 0.6 }}>
                    No. Kwitansi Sistem (Salin ke Kedua Kartu Cicilan!)
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 900, fontFamily: 'monospace', color: '#4c1d95', marginTop: 4 }}>
                    {suksesBayarModal.noKwitansi}
                  </div>
                  <div style={{ fontSize: 12, color: '#334155', marginTop: 4 }}>
                    Diterima: <b>Rp {suksesBayarModal.nominal.toLocaleString()}</b> ({suksesBayarModal.metode}) •{' '}
                    {suksesBayarModal.sisaSetelahBayar > 0
                      ? <>Sisa Tagihan: <b style={{ color: '#b45309' }}>Rp {suksesBayarModal.sisaSetelahBayar.toLocaleString()}</b></>
                      : <b style={{ color: '#15803d' }}>LUNAS PENUH 🎉</b>
                    }
                  </div>
                </div>

                {/* Checklist 3 Langkah Segitiga Verifikasi */}
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 11.5, color: '#78350f', lineHeight: 1.65 }}>
                  <div style={{ fontWeight: 800, marginBottom: 4 }}>🔺 Langkah Wajib Segitiga Verifikasi:</div>
                  <div>1. ✅ <b>Sistem:</b> Sudah tercatat (<b>{suksesBayarModal.noKwitansi}</b>).</div>
                  <div>2. ✍️ <b>Kartu Fisik:</b> Tulis tanggal, nominal, nomor <b>{suksesBayarModal.noKwitansi}</b>, &amp; paraf di <b>Lembar Arsip Admin</b> + <b>Lembar Orang Tua</b>.</div>
                  <div>3. 💬 <b>Jika Ortu Lupa Bawa Kartu / Transfer:</b> Klik tombol <b>Kirim Struk ke WA Ortu</b> di bawah sebagai bukti sah instan!</div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => bukaWaStrukBayar({
                      nominal: suksesBayarModal.nominal,
                      metode: suksesBayarModal.metode,
                      tanggalBayar: suksesBayarModal.tanggalBayar,
                      noKwitansi: suksesBayarModal.noKwitansi,
                      cicilanKe: suksesBayarModal.cicilanKe,
                      sisaTagihan: suksesBayarModal.sisaSetelahBayar,
                      jatuhTempoBerikut: suksesBayarModal.jatuhTempoBerikut,
                    })}
                    style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: 'none', background: '#16a34a', color: '#ffffff', fontWeight: 800, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                  >
                    <MessageCircle size={16} /> Kirim Struk Bukti Bayar ke WA Orang Tua
                  </button>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => cetakKwitansi(suksesBayarModal.dataCetak)}
                      style={{ padding: '10px 10px', borderRadius: 10, border: '1px solid #7c3aed', background: '#f5f3ff', color: '#5b21b6', fontWeight: 800, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                    >
                      <Printer size={14} /> Cetak Kwitansi
                    </button>
                    {tagihan && (
                      <button
                        type="button"
                        onClick={() => handleCetakKartuCicilan({ isSalinan: true })}
                        style={{ padding: '10px 10px', borderRadius: 10, border: '1px solid #0284c7', background: '#f0f9ff', color: '#0369a1', fontWeight: 800, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                      >
                        <Printer size={14} /> Cetak Ulang Kartu
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSuksesBayarModal(null)}
                    style={{ width: '100%', padding: '9px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontWeight: 700, fontSize: 12, cursor: 'pointer', marginTop: 2 }}
                  >
                    Selesai &amp; Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===== MODAL RESCHEDULE / GESER TENGGAT CICILAN (TAHAP 1 — 2027) ===== */}
        {rescheduleModal && (
          <div style={styles.modalOverlay} onClick={() => !isRescheduleProcessing && setRescheduleModal(null)}>
            <div style={{ ...styles.modalContent(isMobile), maxWidth: '460px' }} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  <Calendar size={20} color="#d97706" /> Geser Tenggat Cicilan #{rescheduleModal.item?.bulanKe || (rescheduleModal.idx + 1)}
                </h3>
                <button onClick={() => setRescheduleModal(null)} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 11.5, color: '#92400e', lineHeight: 1.5 }}>
                  📌 Tanggal tenggat lama (<b>{rescheduleModal.item?.jatuhTempo || '-'}</b>) tetap tersimpan di riwayat audit Owner, sehingga fleksibilitas mundur tenggat orang tua tetap terpantau rapi.
                </div>
                <form onSubmit={handleSimpanReschedule}>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Nominal Cicilan</label>
                    <div style={{ ...styles.input, background: '#f8fafc', fontWeight: 800 }}>
                      Rp {(parseInt(rescheduleModal.item?.nominal || 0) || 0).toLocaleString()}
                    </div>
                  </div>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Tanggal Tenggat Baru <span style={{ color: '#ef4444' }}>*wajib</span></label>
                    <input
                      type="date"
                      style={styles.input}
                      value={rescheduleModal.tanggalBaru}
                      onChange={e => setRescheduleModal(prev => ({ ...prev, tanggalBaru: e.target.value }))}
                      required
                    />
                  </div>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Alasan Geser Tenggat <span style={{ color: '#ef4444' }}>*wajib (audit Owner)</span></label>
                    <textarea
                      style={{ ...styles.input, minHeight: 68, resize: 'vertical', fontFamily: 'inherit' }}
                      placeholder="Contoh: Ibu konfirmasi WA minta mundur ke tgl 10 menunggu gajian / panen"
                      value={rescheduleModal.alasan}
                      onChange={e => setRescheduleModal(prev => ({ ...prev, alasan: e.target.value }))}
                      required
                    />
                  </div>
                  <div style={styles.modalFooter}>
                    <button type="button" onClick={() => setRescheduleModal(null)} style={styles.btnCancel}>Batal</button>
                    <button type="submit" style={styles.btnSave} disabled={isRescheduleProcessing}>
                      {isRescheduleProcessing ? '⏳ Menyimpan...' : <><Save size={16} /> Simpan Tenggat Baru</>}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ===== MODAL CUTI / OFF SEMENTARA (TAHAP 4 — 2027) ===== */}
        {showCutiModal && (
          <div style={styles.modalOverlay} onClick={() => !isCutiProcessing && setShowCutiModal(false)}>
            <div style={{ ...styles.modalContent(isMobile), maxWidth: '450px' }} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  ⏸️ Tandai Cuti / Off Sementara
                </h3>
                <button onClick={() => setShowCutiModal(false)} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 11.5, color: '#334155', lineHeight: 1.55 }}>
                  📌 Gunakan status <b>Cuti / Off Sementara</b> jika siswa berhenti sementara (mis. Februari tidak masuk lalu lanjut lagi Maret). Data nilai/rapor &amp; sisa piutang (bila ada) <b>tetap tersimpan aman</b>, dan siswa tidak lagi membanjiri daftar pengingat habis paket.
                </div>
                <form onSubmit={handleSimpanCuti}>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Alasan Cuti / Off <span style={{ color: '#ef4444' }}>*wajib</span></label>
                    <textarea
                      style={{ ...styles.input, minHeight: 68, resize: 'vertical', fontFamily: 'inherit' }}
                      placeholder="Contoh: Ibu konfirmasi Februari cuti dulu karena kegiatan sekolah, lanjut Maret"
                      value={alasanCuti}
                      onChange={e => setAlasanCuti(e.target.value)}
                      required
                    />
                  </div>
                  <div style={styles.modalFooter}>
                    <button type="button" onClick={() => setShowCutiModal(false)} style={styles.btnCancel}>Batal</button>
                    <button type="submit" style={styles.btnSave} disabled={isCutiProcessing}>
                      {isCutiProcessing ? '⏳ Menyimpan...' : <><Save size={16} /> Simpan Status Cuti</>}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ===== MODAL KERINGANAN / JANJI BAYAR ===== */}
        {showKeringananModal && (
          <div style={styles.modalOverlay} onClick={() => setShowKeringananModal(false)}>
            <div style={{ ...styles.modalContent(isMobile), maxWidth: '460px' }} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  <ShieldCheck size={20} color="#d97706" /> Beri Keringanan (Janji Bayar)
                </h3>
                <button onClick={() => setShowKeringananModal(false)} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
                  <span style={{ fontSize: 12, color: '#92400e', lineHeight: 1.5 }}>
                    💡 <strong>Hanya membuka akses belajar sementara</strong> untuk <strong>{student.nama}</strong> sampai tanggal janji bayar. Status keuangan (tagihan, tunggakan, masa paket, dan buku kas) <strong>tidak berubah</strong>. Setelah lewat tanggal tersebut tanpa pembayaran, akses otomatis terblokir kembali.
                  </span>
                </div>
                <form onSubmit={handleSimpanKeringanan}>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Pilih Cepat Durasi Toleransi (Janji Bayar)</label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 8 }}>
                      {[3, 5, 7, 10].map((hari) => {
                        const targetTgl = hitungTanggalPlusHari(hari);
                        const aktif = keringananSampai === targetTgl;
                        return (
                          <button
                            key={hari}
                            type="button"
                            onClick={() => setKeringananSampai(targetTgl)}
                            style={{
                              padding: '8px 6px',
                              borderRadius: 8,
                              border: aktif ? '2px solid #d97706' : '1px solid #cbd5e1',
                              background: aktif ? '#fef3c7' : '#ffffff',
                              color: aktif ? '#92400e' : '#475569',
                              fontWeight: 800,
                              fontSize: 12,
                              cursor: 'pointer',
                            }}
                          >
                            +{hari} Hari
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Aktifkan Akses Sampai Tanggal (s.d. 23:59)</label>
                    <input
                      type="date"
                      style={styles.input}
                      value={keringananSampai}
                      onChange={e => setKeringananSampai(e.target.value)}
                      required
                    />
                  </div>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Catatan / Alasan Keringanan</label>
                    <input
                      type="text"
                      style={styles.input}
                      value={keringananAlasan}
                      onChange={e => setKeringananAlasan(e.target.value)}
                      placeholder="Contoh: Orang tua janji bayar tgl 15 setelah panen/gajian"
                    />
                  </div>
                  <div style={styles.modalFooter}>
                    <button type="button" onClick={() => setShowKeringananModal(false)} style={styles.btnCancel}>Batal</button>
                    <button type="submit" style={{ ...styles.btnSave, background: '#d97706' }} disabled={isKeringananProcessing}>
                      {isKeringananProcessing ? '⏳ Menyimpan...' : <><Save size={16} /> Aktifkan Keringanan</>}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ===== MODAL TAMBAH PROGRAM / ENGLISH COURSE ===== */}
        {showTambahProgramModal && (
          <div style={styles.modalOverlay} onClick={() => setShowTambahProgramModal(false)}>
            <div style={{ ...styles.modalContent(isMobile), maxWidth: '520px' }} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  <PlusCircle size={20} color="#059669" /> Tambah Paket English Course / Lainnya
                </h3>
                <button onClick={() => setShowTambahProgramModal(false)} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
                  <span style={{ fontSize: 12, color: '#065f46', lineHeight: 1.5 }}>
                    💡 Siswa <strong>{student.nama}</strong> akan didaftarkan ke program tambahan baru tanpa mengubah paket regulernya. Masa aktif dan pembayarannya dilacak mandiri!
                  </span>
                </div>

                <form onSubmit={handleSimpanProgramBaru}>
                  {/* Pilihan Program */}
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Pilihan Program</label>
                    <select
                      style={styles.input}
                      value={tambahProgramData.programType}
                      onChange={e => {
                        const val = e.target.value;
                        let defaultNominal = 200000;
                        if (val === 'English Course') {
                          defaultNominal = (allPrices?.english?.levels?.find(l => l.id === tambahProgramData.level.toLowerCase())?.price) || 200000;
                        } else if (val === 'Kelas Khusus Matematika') {
                          defaultNominal = 150000;
                        }
                        setTambahProgramData(p => ({
                          ...p,
                          programType: val,
                          nominalBulanan: defaultNominal
                        }));
                      }}
                    >
                      <option value="English Course">🇬🇧 English Course (Bimbel Bahasa Inggris)</option>
                      <option value="Kelas Khusus Matematika">📐 Kelas Khusus Matematika</option>
                      <option value="Program Tambahan Lainnya">✨ Program Tambahan Lainnya</option>
                    </select>
                  </div>

                  {/* Level English Course jika English */}
                  {tambahProgramData.programType === 'English Course' && (
                    <div style={styles.inputGroup}>
                      <label style={styles.label}>Tingkat / Level English Course</label>
                      <select
                        style={styles.input}
                        value={tambahProgramData.level}
                        onChange={e => {
                          const lvl = e.target.value;
                          const prc = (allPrices?.english?.levels?.find(l => l.id === lvl.toLowerCase())?.price) || (lvl === 'Kids' ? 150000 : lvl === 'Junior' ? 200000 : 300000);
                          setTambahProgramData(p => ({ ...p, level: lvl, nominalBulanan: prc }));
                        }}
                      >
                        <option value="Kids">Kids (Rp 150.000 / bln)</option>
                        <option value="Junior">Junior (Rp 200.000 / bln)</option>
                        <option value="Professional">Professional (Rp 300.000 / bln)</option>
                      </select>
                    </div>
                  )}

                  {/* Nama Program Custom jika lainnya */}
                  {tambahProgramData.programType === 'Program Tambahan Lainnya' && (
                    <div style={styles.inputGroup}>
                      <label style={styles.label}>Nama Program</label>
                      <input
                        type="text"
                        style={styles.input}
                        placeholder="Contoh: Kelas Calistung, Persiapan Olimpiade"
                        value={tambahProgramData.namaProgramCustom}
                        onChange={e => setTambahProgramData(p => ({ ...p, namaProgramCustom: e.target.value }))}
                        required
                      />
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 10 }}>
                    {/* Durasi */}
                    <div style={{ ...styles.inputGroup, flex: 1 }}>
                      <label style={styles.label}>Durasi Paket (Bulan)</label>
                      <select
                        style={styles.input}
                        value={tambahProgramData.durasiBulan}
                        onChange={e => setTambahProgramData(p => ({ ...p, durasiBulan: parseInt(e.target.value) || 1 }))}
                      >
                        <option value="1">1 Bulan</option>
                        <option value="2">2 Bulan</option>
                        <option value="3">3 Bulan</option>
                        <option value="6">6 Bulan</option>
                        <option value="12">12 Bulan (1 Tahun)</option>
                      </select>
                    </div>

                    {/* Tanggal Mulai */}
                    <div style={{ ...styles.inputGroup, flex: 1 }}>
                      <label style={styles.label}>Tanggal Mulai</label>
                      <input
                        type="date"
                        style={styles.input}
                        value={tambahProgramData.tanggalMulai}
                        onChange={e => setTambahProgramData(p => ({ ...p, tanggalMulai: e.target.value }))}
                        required
                      />
                    </div>
                  </div>

                  {/* Tanggal Selesai Preview */}
                  <div style={{ background: '#f8fafc', padding: '10px 12px', borderRadius: 8, marginBottom: 14, fontSize: 12, color: '#475569', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Masa Aktif Paket:</span>
                    <strong>
                      {tambahProgramData.tanggalMulai} s.d {tambahBulanKeTanggal(tambahProgramData.tanggalMulai, parseInt(tambahProgramData.durasiBulan || 1))}
                    </strong>
                  </div>

                  {/* Biaya */}
                  <div style={{ display: 'flex', gap: 10 }}>
                    <div style={{ ...styles.inputGroup, flex: 1 }}>
                      <label style={styles.label}>Biaya per Bulan (Rp)</label>
                      <InputRupiah
                        style={styles.input}
                        value={tambahProgramData.nominalBulanan}
                        onChange={e => setTambahProgramData(p => ({ ...p, nominalBulanan: parseInt(e.target.value) || 0 }))}
                        placeholder="Contoh: 200.000"
                        required
                      />
                    </div>
                    <div style={{ ...styles.inputGroup, flex: 1 }}>
                      <label style={styles.label}>Total Biaya (Rp)</label>
                      <div style={{ ...styles.input, background: '#f1f5f9', fontWeight: 'bold', color: '#059669', display: 'flex', alignItems: 'center' }}>
                        Rp {((parseInt(tambahProgramData.durasiBulan) || 1) * (parseInt(tambahProgramData.nominalBulanan) || 0)).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Metode Bayar */}
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Metode Pembayaran</label>
                    <select
                      style={styles.input}
                      value={tambahProgramData.metodeBayar}
                      onChange={e => setTambahProgramData(p => ({ ...p, metodeBayar: e.target.value }))}
                    >
                      <option value="Tunai">💵 Tunai — uang masuk kas brankas kasir admin</option>
                      <option value="Transfer">💳 Transfer — masuk rekening bimbel</option>
                    </select>
                  </div>

                  {/* Field Rekening Pengirim bila Transfer */}
                  {tambahProgramData.metodeBayar === 'Transfer' && (
                    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '12px 12px 4px', marginBottom: 14 }}>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>
                          🏦 Atas Nama Rekening Pengirim <span style={{ color: '#ef4444' }}>*wajib</span>
                        </label>
                        <input
                          type="text"
                          style={styles.input}
                          value={tambahProgramData.refTransfer}
                          onChange={e => setTambahProgramData(p => ({ ...p, refTransfer: e.target.value }))}
                          placeholder="Contoh: BCA a.n. Yoni Widyawati"
                          required
                        />
                        <div style={{ fontSize: 10.5, color: '#1e40af', marginTop: 4 }}>
                          💡 Tuliskan persis seperti di mutasi rekening agar Owner langsung cocok saat audit mutasi BCA.
                        </div>
                      </div>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Foto Bukti Transfer (Opsional)</label>
                        <input
                          type="file"
                          accept="image/*"
                          style={{ ...styles.input, padding: 8, background: 'white' }}
                          onChange={e => setTambahProgramBukti(e.target.files?.[0] || null)}
                        />
                      </div>
                    </div>
                  )}

                  <div style={styles.modalFooter}>
                    <button type="button" onClick={() => setShowTambahProgramModal(false)} style={styles.btnCancel}>Batal</button>
                    <button type="submit" style={styles.btnSave} disabled={isTambahProgramProcessing}>
                      {isTambahProgramProcessing ? '⏳ Menyimpan...' : <><Save size={16} /> Simpan &amp; Aktifkan</>}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ===== MODAL PERPANJANG EXTRA PROGRAM ===== */}
        {showPerpanjangExtraModal && selectedExtraProg && (
          <div style={styles.modalOverlay} onClick={() => setShowPerpanjangExtraModal(false)}>
            <div style={{ ...styles.modalContent(isMobile), maxWidth: '480px' }} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  <RefreshCw size={20} color="#7c3aed" /> Perpanjang {selectedExtraProg.namaProgram}
                </h3>
                <button onClick={() => setShowPerpanjangExtraModal(false)} style={styles.modalClose}><X size={18} /></button>
              </div>
              <div style={styles.modalBody}>
                <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 10, padding: '10px 14px', marginBottom: 14 }}>
                  <span style={{ fontSize: 12, color: '#5b21b6', lineHeight: 1.5 }}>
                    Masa aktif saat ini: <strong>{selectedExtraProg.tanggalSelesai}</strong>
                  </span>
                </div>

                <form onSubmit={handleSimpanPerpanjangExtra}>
                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Tambah Durasi (Bulan)</label>
                    <select
                      style={styles.input}
                      value={extraPerpanjangData.durasiTambah}
                      onChange={e => {
                        const dur = parseInt(e.target.value) || 1;
                        const nom = (selectedExtraProg.nominalBulanan || 200000) * dur;
                        setExtraPerpanjangData(p => ({ ...p, durasiTambah: dur, nominal: nom }));
                      }}
                    >
                      <option value="1">+1 Bulan</option>
                      <option value="2">+2 Bulan</option>
                      <option value="3">+3 Bulan</option>
                      <option value="6">+6 Bulan</option>
                      <option value="12">+12 Bulan</option>
                    </select>
                  </div>

                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Nominal Pembayaran (Rp)</label>
                    <InputRupiah
                      style={styles.input}
                      value={extraPerpanjangData.nominal}
                      onChange={e => setExtraPerpanjangData(p => ({ ...p, nominal: parseInt(e.target.value) || 0 }))}
                      placeholder="Nominal perpanjangan"
                      required
                    />
                  </div>

                  <div style={styles.inputGroup}>
                    <label style={styles.label}>Metode Pembayaran</label>
                    <select
                      style={styles.input}
                      value={extraPerpanjangData.metodeBayar}
                      onChange={e => setExtraPerpanjangData(p => ({ ...p, metodeBayar: e.target.value }))}
                    >
                      <option value="Tunai">💵 Tunai — masuk brankas kasir</option>
                      <option value="Transfer">💳 Transfer — masuk bank bimbel</option>
                    </select>
                  </div>

                  {extraPerpanjangData.metodeBayar === 'Transfer' && (
                    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '12px 12px 4px', marginBottom: 14 }}>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>
                          🏦 Atas Nama Rekening Pengirim <span style={{ color: '#ef4444' }}>*wajib</span>
                        </label>
                        <input
                          type="text"
                          style={styles.input}
                          value={extraPerpanjangData.refTransfer}
                          onChange={e => setExtraPerpanjangData(p => ({ ...p, refTransfer: e.target.value }))}
                          placeholder="Contoh: BCA a.n. Yoni Widyawati"
                          required
                        />
                      </div>
                      <div style={styles.inputGroup}>
                        <label style={styles.label}>Foto Bukti Transfer (Opsional)</label>
                        <input
                          type="file"
                          accept="image/*"
                          style={{ ...styles.input, padding: 8, background: 'white' }}
                          onChange={e => setExtraPerpanjangBukti(e.target.files?.[0] || null)}
                        />
                      </div>
                    </div>
                  )}

                  <div style={styles.modalFooter}>
                    <button type="button" onClick={() => setShowPerpanjangExtraModal(false)} style={styles.btnCancel}>Batal</button>
                    <button type="submit" style={styles.btnSave} disabled={isPerpanjangExtraProcessing}>
                      {isPerpanjangExtraProcessing ? '⏳ Menyimpan...' : <><Save size={16} /> Simpan Perpanjangan</>}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ===== MODAL RINCIAN SESI ENGLISH COURSE (8x/bulan) ===== */}
        {showModalRincianSesi && modalRincianData && (
          <div style={styles.modalOverlay} onClick={() => setShowModalRincianSesi(false)}>
            <div style={{ ...styles.modalContent(isMobile), maxWidth: '580px' }} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={styles.modalTitle}>
                  🇬🇧 Rincian Sesi Kehadiran {modalRincianData.namaProgram || 'English Course'}
                </h3>
                <button style={styles.modalClose} onClick={() => setShowModalRincianSesi(false)}>
                  <X size={16} />
                </button>
              </div>

              <div style={styles.modalBody}>
                <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, border: '1px solid #e2e8f0', marginBottom: 16 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                    {modalRincianData.namaSiswa || student.nama}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 4, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <span>Kuota: <strong>{modalRincianData.totalKuota} Sesi</strong> ({modalRincianData.durasiBulan} Bulan @ 8x)</span>
                    <span>Terpakai: <strong style={{ color: '#047857' }}>{modalRincianData.sesiTerpakai} Sesi</strong></span>
                    <span>Sisa: <strong style={{ color: modalRincianData.sisaSesi === 0 ? '#b91c1c' : '#2563eb' }}>{modalRincianData.sisaSesi} Sesi</strong></span>
                  </div>
                  <div style={{ marginTop: 8, fontSize: 10.5, color: '#475569', background: '#ecfdf5', padding: '6px 10px', borderRadius: 6, border: '1px solid #a7f3d0', lineHeight: 1.5 }}>
                    💡 <em>Aturan Bimbel Gemilang: English Course dihitung 8x pertemuan per bulan. Paket baru habis jika seluruh kuota sesi telah selesai dijalankan (dicocokkan otomatis dari absensi guru &amp; absensi siswa).</em>
                  </div>
                </div>

                <h4 style={{ fontSize: 12, color: '#334155', margin: '0 0 8px 0', fontWeight: 700 }}>
                  Daftar Sesi yang Telah Diikuti ({modalRincianData.daftarSesi?.length || 0}):
                </h4>

                {(!modalRincianData.daftarSesi || modalRincianData.daftarSesi.length === 0) ? (
                  <div style={{ textAlign: 'center', padding: '24px 12px', background: '#f8fafc', borderRadius: 8, color: '#94a3b8', fontSize: 12 }}>
                    Belum ada data absensi kehadiran yang tercatat untuk sesi English Course ini.
                  </div>
                ) : (
                  <div style={{ maxHeight: 280, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                          <th style={{ padding: '8px 10px', width: 36 }}>#</th>
                          <th style={{ padding: '8px 10px', width: 90 }}>Tanggal</th>
                          <th style={{ padding: '8px 10px' }}>Guru / Materi</th>
                          <th style={{ padding: '8px 10px', width: 75, textAlign: 'center' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {modalRincianData.daftarSesi.map((sesi, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? 'white' : '#fafafa' }}>
                            <td style={{ padding: '8px 10px', fontWeight: 700, color: '#64748b' }}>
                              {idx + 1}
                            </td>
                            <td style={{ padding: '8px 10px', fontWeight: 600, color: '#1e293b', whiteSpace: 'nowrap' }}>
                              📅 {sesi.tanggal}
                            </td>
                            <td style={{ padding: '8px 10px' }}>
                              <div style={{ fontWeight: 600, color: '#334155' }}>{sesi.guru}</div>
                              <div style={{ fontSize: 10, color: '#64748b' }}>{sesi.materi}</div>
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                              <span style={{ background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 6, fontSize: 10, fontWeight: 700 }}>
                                ✓ Hadir
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div style={styles.modalFooter}>
                  <button type="button" onClick={() => setShowModalRincianSesi(false)} style={{ ...styles.btnSave, background: '#3b82f6' }}>
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
      <style>{`@keyframes toastIn{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}@keyframes spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}@keyframes slideUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </div>
  );
};

// ============================================================
// STYLES
// ============================================================
const styles = {
  wrapper: { display: 'flex', background: '#f8fafc', minHeight: '100vh' },
  mainContent: (m) => ({ marginLeft: m ? '0' : '250px', padding: m ? '15px' : '30px', width: '100%', boxSizing: 'border-box', transition: '0.3s' }),
  toast: { position: 'fixed', top: 20, right: 20, zIndex: 9999, background: '#1e293b', color: 'white', padding: '14px 24px', borderRadius: 12, fontWeight: 'bold', fontSize: 14, boxShadow: '0 10px 30px rgba(0,0,0,0.2)', animation: 'toastIn 0.3s ease' },
  loadingState: { textAlign: 'center', padding: 80, color: '#94a3b8' },
  spinner: { width: 40, height: 40, border: '4px solid #e2e8f0', borderTop: '4px solid #8b5cf6', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 15px' },
  
  breadcrumb: (_m) => ({ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 }),
  backBtn: { background: 'white', border: '1px solid #e2e8f0', padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, color: '#64748b' },
  breadcrumbTrail: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 },
  
  studentCard: (m) => ({ display: 'flex', alignItems: 'center', gap: 16, background: 'white', padding: m ? 15 : 20, borderRadius: 14, marginBottom: 20, boxShadow: '0 2px 8px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9', flexWrap: m ? 'wrap' : 'nowrap' }),
  studentAvatar: { width: 50, height: 50, borderRadius: '50%', background: 'linear-gradient(135deg, #8b5cf6, #6366f1)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 'bold', flexShrink: 0 },
  studentInfo: { flex: 1, minWidth: 0 },
  studentName: { margin: 0, fontSize: 16, color: '#1e293b' },
  studentMeta: { display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap', alignItems: 'center' },
  idBadge: { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#f1f5f9', padding: '3px 10px', borderRadius: 10, fontSize: 11, fontWeight: 'bold', color: '#475569' },
  programBadge: { padding: '3px 10px', borderRadius: 10, fontSize: 11, fontWeight: 'bold', background: '#f0fdf4', color: '#166534' },
  masaBadge: { padding: '3px 10px', borderRadius: 10, fontSize: 10, fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 4 },
  lunasBadge: (isLunas) => ({ display: 'flex', alignItems: 'center', gap: 4, padding: '8px 14px', borderRadius: 12, fontSize: 12, fontWeight: 'bold', background: isLunas ? '#dcfce7' : '#fee2e2', color: isLunas ? '#166534' : '#ef4444', flexShrink: 0 }),
  
  gridContainer: (m) => ({ display: 'grid', gridTemplateColumns: m ? '1fr' : '1fr 400px', gap: 20 }),
  card: { background: 'white', padding: 20, borderRadius: 14, boxShadow: '0 2px 8px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9' },
  cardTitle: { display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 16px 0', fontSize: 14, color: '#1e293b', fontWeight: 'bold', paddingBottom: 10, borderBottom: '2px solid #f1f5f9' },
  
  progressSection: { marginBottom: 20 },
  progressBar: { height: 10, borderRadius: 5, background: '#f1f5f9', overflow: 'hidden' },
  progressFill: (pct) => ({ height: '100%', borderRadius: 5, background: pct >= 100 ? '#10b981' : '#3b82f6', width: `${pct}%`, transition: 'width 0.5s ease' }),
  progressLabel: { display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 11, color: '#64748b' },
  
  financeGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 },
  financeItem: { display: 'flex', alignItems: 'center', gap: 10, padding: 12, background: '#f8fafc', borderRadius: 10 },
  financeLabel: { display: 'block', fontSize: 10, color: '#94a3b8' },
  financeValue: { fontSize: 13, color: '#1e293b' },
  
  btnLunasin: { width: '100%', marginTop: 12, padding: '12px', background: '#10b981', color: 'white', border: 'none', borderRadius: 10, fontWeight: 'bold', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnPerpanjang: { width: '100%', marginTop: 8, padding: '12px', background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)', color: 'white', border: 'none', borderRadius: 10, fontWeight: 'bold', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: '0 4px 12px rgba(59,130,246,0.3)' },
  btnKoreksi: { width: '100%', marginTop: 8, padding: '10px', background: 'white', color: '#b45309', border: '1.5px dashed #f59e0b', borderRadius: 10, fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 },
  
  cicilanList: { display: 'flex', flexDirection: 'column', gap: 8 },
  cicilanItem: (status) => ({ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 10, background: status === 'Lunas' ? '#f0fdf4' : '#fefce8', border: `1px solid ${status === 'Lunas' ? '#bbf7d0' : '#fef08a'}`, flexWrap: 'wrap', gap: 8 }),
  cicilanLeft: { display: 'flex', flexDirection: 'column', gap: 2 },
  cicilanNum: { fontSize: 11, fontWeight: 'bold', color: '#1e293b' },
  cicilanDate: { fontSize: 9, color: '#64748b' },
  cicilanRight: { display: 'flex', alignItems: 'center', gap: 10 },
  cicilanAmount: { fontSize: 12, color: '#1e293b' },
  badgeLunas: { padding: '3px 8px', borderRadius: 8, fontSize: 10, fontWeight: 'bold', background: '#dcfce7', color: '#166534' },
  btnBayarCicilan: { padding: '5px 12px', borderRadius: 8, background: '#f59e0b', color: 'white', border: 'none', fontWeight: 'bold', fontSize: 10, cursor: 'pointer' },
  
  emptyHistory: { textAlign: 'center', padding: 30, color: '#94a3b8' },
  historyList: { display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 400, overflowY: 'auto' },
  historyItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 8, background: '#f8fafc' },
  historyLeft: { display: 'flex', alignItems: 'center', gap: 10 },
  historyDot: (cat) => ({ width: 8, height: 8, borderRadius: '50%', background: cat === 'Perpanjangan Paket' ? '#8b5cf6' : cat === 'SPP / Cicilan' ? '#f59e0b' : '#3b82f6' }),
  historyDate: { fontSize: 11, fontWeight: 'bold', color: '#1e293b' },
  historyNote: { fontSize: 9, color: '#94a3b8' },
  historyRight: { textAlign: 'right' },
  // 🔥 BARU: tombol kecil cetak kwitansi di baris riwayat pembayaran.
  bannerSelisih: { display: 'flex', gap: 10, alignItems: 'flex-start', background: '#fff7ed', border: '1.5px solid #f59e0b', borderRadius: 12, padding: '12px 14px', marginBottom: 14, fontSize: 11.5, color: '#7c2d12', lineHeight: 1.55 },
  btnSinkronBuku: { background: '#d97706', color: '#ffffff', border: 'none', borderRadius: 8, padding: '7px 14px', fontSize: 12, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, boxShadow: '0 2px 4px rgba(217, 119, 6, 0.25)' },
  btnKwitansiKecil: { display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4, padding: '3px 8px', background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ddd6fe', borderRadius: 6, cursor: 'pointer', fontWeight: 800, fontSize: 9 },
  
  modalOverlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 },
  // 🔥 FIX (2026-10-12, keluhan owner: "gabisa diskrol, tulisannya
  // ketutupan"): modal ini TIDAK punya batas tinggi & scroll, sehingga di
  // layar pendek form perpanjang + panel koreksi terpotong dan TAK BISA
  // digulir -- bagian revisi pembayaran sama sekali tidak terjangkau.
  modalContent: (m) => ({ background: 'white', borderRadius: 16, padding: 24, width: m ? '95%' : '420px', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.2)', animation: 'slideUp 0.3s ease' }),
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, paddingBottom: 12, borderBottom: '1px solid #f1f5f9' },
  modalTitle: { margin: 0, fontSize: 16, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 },
  modalClose: { background: '#f1f5f9', border: 'none', width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' },
  modalBody: {},
  modalFooter: { display: 'flex', gap: 10, marginTop: 20, paddingTop: 16, borderTop: '1px solid #f1f5f9' },
  
  payInfo: { display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: '#f8fafc', borderRadius: 8, marginBottom: 10, fontSize: 13 },
  inputGroup: { marginBottom: 14 },
  label: { display: 'block', fontSize: 12, fontWeight: 'bold', color: '#64748b', marginBottom: 5 },
  input: { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, boxSizing: 'border-box', background: '#f8fafc' },
  
  tabRow3: { display: 'flex', gap: 6 },
  methodBtn: (active) => ({ flex: 1, padding: '8px', borderRadius: 8, border: active ? '2px solid #10b981' : '1px solid #e2e8f0', background: active ? '#f0fdf4' : 'white', color: active ? '#166534' : '#64748b', fontWeight: active ? 'bold' : '500', fontSize: 11, cursor: 'pointer' }),
  tenorBtn: (active) => ({ padding: '7px 14px', borderRadius: 8, border: active ? '2px solid #f59e0b' : '1px solid #e2e8f0', background: active ? '#fffbeb' : 'white', color: active ? '#b45309' : '#64748b', fontWeight: active ? 'bold' : '500', fontSize: 11, cursor: 'pointer' }),
  
  btnCancel: { flex: 1, padding: '12px', borderRadius: 10, border: '1px solid #e2e8f0', background: 'white', color: '#64748b', fontWeight: 'bold', fontSize: 13, cursor: 'pointer' },
  btnSave: { flex: 2, padding: '12px', borderRadius: 10, border: 'none', background: '#10b981', color: 'white', fontWeight: 'bold', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }
};

export default StudentFinance;