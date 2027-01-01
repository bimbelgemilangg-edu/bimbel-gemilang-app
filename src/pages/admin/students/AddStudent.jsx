// src/pages/admin/students/AddStudent.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import SidebarAdmin from '../../../components/SidebarAdmin';
import { db } from '../../../firebase';
import { collection, getDocs, query, doc, getDoc, serverTimestamp, where, writeBatch, runTransaction, setDoc } from "firebase/firestore";
import { 
  ArrowLeft, Save, User, BookOpen, Calendar, CreditCard, 
  CheckCircle, ChevronRight, ChevronLeft, IdCard, Phone,
  Sparkles, Key, Info, Printer, Receipt, Camera
} from 'lucide-react';
// 🔥 BARU (modul kanal uang, rekonsiliasi & kwitansi + amortisasi paket):
import { uploadElearningFile } from '../../../services/uploadService';
import { KANAL } from '../../../utils/kanalUang';
import { saringMapelUntukSiswa, pangkasKodeMapelTerpilih } from '../../../utils/aksesMapelPerJenjang';
import { jenjangDariKelas, normalisasiKelasDanJenjang, DAFTAR_KELAS_PER_JENJANG } from '../../../utils/normalisasiKelasJenjang';
import { ambilNomorKwitansiBerikutnya, cetakKwitansi, cetakLewatIframe, KERTAS_KWITANSI, rp } from '../../../utils/kwitansi';
import { ambilNomorKartuCicilanBerikutnya, htmlKartuCicilanRangkapDua } from '../../../utils/kartuCicilan';
import { rincianAmortisasi } from '../owner/keuanganOwnerUtils';
// 🔥 BARU (21 Okt 2026, durasi paket bebas + promo): dropdown durasi tak
// lagi terpaku 1/3/6/12 — paket 2, 4, dst. bisa dipilih/diketik custom,
// dan tanggal selesai dihitung dengan clamp akhir bulan (31 Jan + 1 bln
// = 28 Feb, bukan 3 Mar seperti perilaku setMonth lama).
import PilihDurasiBulan from '../../../components/admin/PilihDurasiBulan';
import { tambahBulanKeTanggal, normalisasiDurasi } from '../../../utils/durasiPaket';
import { buatDaftarJatuhTempo, buatJadwalCicilan, bagiNominalEksak } from '../../../utils/cicilanUtils';
import {
  KODE_ALASAN_HARGA,
  LABEL_KODE_ALASAN,
  hitungPaketGemilangPro,
  tenorDefaultGemilangPro,
  hitungProrataSesiEnglish,
  validasiPengecualianHarga,
} from '../../../utils/hargaFleksibelUtils';
import InputRupiah from '../../../components/InputRupiah';

// 🔥 FIX BUG NYATA (zona waktu): sama seperti di StudentFinance.jsx admin --
// "tanggal hari ini" harus dari waktu LOKAL, bukan toISOString() (UTC).
// Selama jam 00.00-06.59 WIB, UTC masih "kemarin": transaksi Pendaftaran
// yang dicatat dini hari bakal bertanggal mundur sehari (di tanggal 1 awal
// bulan malah jatuh ke bulan lalu -- gak kelihatan di riwayat admin yang
// dikunci per bulan), dan default Tanggal Mulai siswa juga ikut salah.
const tanggalLokalHariIni = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

const AddStudent = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const presetKalkulator = location.state?.dariKalkulator ? location.state : null;
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [alertMsg, setAlertMsg] = useState(null);

  // === PRICING FROM SETTINGS ===
  const [pricing, setPricing] = useState({
    sd: { packages: [] },
    smp: { packages: [] },
    sma: { packages: [] },
    english: { levels: [] }
  });
  const [biayaPendaftaran, setBiayaPendaftaran] = useState(25000);

  // 🔥 BARU: AKSES MAPEL — sekarang WAJIB diisi sebagai bagian dari alur
  // pendaftaran, bukan lagi urusan terpisah yang baru diisi belakangan
  // lewat halaman Edit Siswa. Sejak sistem akses mapel dibalik jadi KETAT
  // (kosong = terblokir dari semua materi/kuis, dan gak muncul di daftar
  // Jadwal/target modul), langsung minta admin isi ini SAAT mendaftarkan
  // siswa baru -- biar gak ada siswa yang "lolos" tanpa akses ke apa pun.
  const [mapelList, setMapelList] = useState([]);
  const [selectedMapelCodes, setSelectedMapelCodes] = useState([]);

  // === FORM DATA ===
  const [formData, setFormData] = useState({
    nama: '',
    tempatLahir: '',
    alamat: '',
    noHp: '',
    namaAyah: '',
    namaIbu: '',
    kelasSekolah: presetKalkulator?.jenjang === 'SMP' ? '7 SMP' : (presetKalkulator?.jenjang === 'SMA' ? '10 SMA' : '1 SD'),
    programType: presetKalkulator?.programType || 'Reguler',
    jenjang: presetKalkulator?.jenjang || 'SD',
    paketId: presetKalkulator?.programType !== 'English' ? (presetKalkulator?.paketId || null) : null,
    englishLevelId: presetKalkulator?.programType === 'English' ? (presetKalkulator?.paketId || null) : null,
    tanggalMulai: presetKalkulator?.tanggalMulai || tanggalLokalHariIni(),
    durasiBulan: presetKalkulator?.durasiBulan || 1,
    metodeBayar: presetKalkulator?.metodeBayar || 'Tunai',
    biayaDaftar: true,
    diskon: 0,
    tenor: presetKalkulator?.tenor || 1,
    tanggalCicilan1: presetKalkulator?.tanggalMulai || tanggalLokalHariIni(),
  });

  const [tglLahir, setTglLahir] = useState({ hari: '', bulan: '', tahun: '' });

  // Foto Siswa
  const [fotoFile, setFotoFile] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);

  // 🔥 BARU (modul rekonsiliasi): jejak pembayaran transfer pendaftaran
  // -- nomor referensi struk / foto bukti (wajib salah satu kalau metode
  // Transfer, supaya owner bisa mencocokkan mutasi rekening).
  const [daftarRef, setDaftarRef] = useState('');
  const [daftarBukti, setDaftarBukti] = useState(null);
  // 🔥 TAHAP 2 (Opsi A Biaya Pendaftaran + Audit):
  // Biaya Pendaftaran 1x (Rp 25.000) selalu dibayar lunas di hari mendaftar & dipisah
  // dari paket/cicilan SPP. Jika tidak dicentang, wajib alasan untuk catatan Owner.
  const [metodeBiayaDaftar, setMetodeBiayaDaftar] = useState('Tunai');
  const [alasanBebasDaftar, setAlasanBebasDaftar] = useState('');
  // 🔥 TAHAP 3B (Patokan Resmi Gemilang Pro + Prorata Sesi English Course):
  // modeDurasi: 'bulanan' (patokan resmi Gemilang Pro) | 'prorata_sesi' (khusus English Course kasus Arjuna)
  const [modeDurasi, setModeDurasi] = useState('bulanan');
  const [jumlahSesiProrata, setJumlahSesiProrata] = useState(5);
  const [kodeAlasanHarga, setKodeAlasanHarga] = useState('');
  const [catatanHargaKhusus, setCatatanHargaKhusus] = useState('');

  // 🔥 BARU (anti-bingung alur): setelah pendaftaran lunas tersimpan,
  // JANGAN langsung dilempar ke daftar siswa -- tampilkan panel sukses
  // berisi rincian amortisasi paket (kas diterima vs omzet diakui vs dana
  // titipan) + tombol cetak kwitansi, biar admin (dan orang tua yang
  // melihat layar) paham ke mana perginya uang paket multi-bulan.
  const [suksesDaftar, setSuksesDaftar] = useState(null);

  const [randomSuffix, setRandomSuffix] = useState(() => Math.floor(100 + Math.random() * 900));

  useEffect(() => {
    if (!formData.nama.trim()) return;
    let batal = false;
    const cekDanGantiKalauBentrok = async () => {
      const namaBersih = formData.nama.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!namaBersih) return;
      let coba = randomSuffix;
      for (let i = 0; i < 10 && !batal; i++) {
        const kandidat = `${namaBersih}${coba}@gemilang.com`;
        try {
          const snap = await getDocs(query(collection(db, "students"), where("username", "==", kandidat)));
          if (snap.empty) {
            if (!batal && coba !== randomSuffix) setRandomSuffix(coba);
            return;
          }
        } catch {
          return;
        }
        coba = Math.floor(100 + Math.random() * 900);
      }
    };
    cekDanGantiKalauBentrok();
    return () => { batal = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.nama]);

  useEffect(() => {
    const fetchPricing = async () => {
      try {
        const docRef = doc(db, "settings", "global_config");
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.prices) {
            setPricing({
              sd: data.prices.sd || { packages: [] },
              smp: data.prices.smp || { packages: [] },
              sma: data.prices.sma || { packages: [] },
              english: data.prices.english || { levels: [] }
            });
          }
          if (data.biayaPendaftaran) {
            setBiayaPendaftaran(data.biayaPendaftaran);
          }
        }
      } catch (error) {
        console.error("Error load harga:", error);
      }
    };
    fetchPricing();
  }, []);

  // 🔥 BARU: fetch daftar mapel (koleksi "mapel", sumber yang sama dipakai
  // Kelola Guru & panel Akses Mapel di Edit Siswa) buat checkbox di Step 2.
  useEffect(() => {
    const fetchMapel = async () => {
      try {
        const snap = await getDocs(collection(db, "mapel"));
        setMapelList(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(m => !m.dinonaktifkan).sort((a, b) => (a.namaMapel || '').localeCompare(b.namaMapel || '')));
      } catch (e) {
        console.error("Gagal memuat daftar mapel:", e);
      }
    };
    fetchMapel();
  }, []);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const showAlert = (msg, duration = 4000) => {
    setAlertMsg(msg);
    setTimeout(() => setAlertMsg(null), duration);
  };

  const toggleMapelCode = (kodeMapel) => {
    setSelectedMapelCodes(prev =>
      prev.includes(kodeMapel) ? prev.filter(c => c !== kodeMapel) : [...prev, kodeMapel]
    );
  };

  const getKodeKelas = (kelasSekolah, programType) => {
    if (programType === 'English') {
      return 'EN';
    }
    
    const kelasMap = {
      '1 SD': '01', '2 SD': '02', '3 SD': '03',
      '4 SD': '04', '5 SD': '05', '6 SD': '06',
      '7 SMP': '07', '8 SMP': '08', '9 SMP': '09',
      '10 SMA': '10', '11 SMA': '11', '12 SMA': '12',
      'Alumni': 'AL',
      'Umum': 'UM'
    };
    
    return kelasMap[kelasSekolah] || '00';
  };

  const generateStudentId = async () => {
    const kelas = formData.kelasSekolah || '1 SD';
    const program = formData.programType || 'Reguler';
    const kodeKelas = getKodeKelas(kelas, program);
    const now = new Date();
    const tahun = now.getFullYear().toString().slice(-2);
    const bulan = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = 'STD-' + kodeKelas + tahun + bulan;
    const counterId = `student_id_counter_${prefix}`;

    try {
      const counterRef = doc(db, "settings", counterId);

      const counterSnap = await getDoc(counterRef);
      if (!counterSnap.exists()) {
        const q = query(
          collection(db, "students"),
          where("studentId", ">=", prefix),
          where("studentId", "<=", prefix + "ZZZZ")
        );
        const snap = await getDocs(q);
        let maxUrut = 0;
        snap.docs.forEach(d => {
          const idStr = d.data().studentId;
          if (idStr && idStr.startsWith(prefix)) {
            const num = parseInt(idStr.substring(prefix.length));
            if (!isNaN(num) && num > maxUrut) maxUrut = num;
          }
        });
        await setDoc(counterRef, { value: maxUrut });
      }

      const nextUrut = await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(counterRef);
        const current = (snap.data()?.value || 0) + 1;
        transaction.set(counterRef, { value: current });
        return current;
      });

      return prefix + String(nextUrut).padStart(4, '0');
    } catch (e) {
      console.error("Error generate ID:", e);
      // FIX: Fallback tetap angka murni (bukan base36 huruf+angka) agar format STD- selalu seragam!
      const acakAngka = String((Date.now() % 9000) + 1000);
      return prefix + acakAngka;
    }
  };

  const tahunOptions = [];
  const currentYear = new Date().getFullYear();
  for (let y = currentYear; y >= 1995; y--) {
    tahunOptions.push(y);
  }

  const hariOptions = Array.from({ length: 31 }, (_, i) => i + 1);
  const bulanOptions = [
    { value: '01', label: 'Januari' }, { value: '02', label: 'Februari' },
    { value: '03', label: 'Maret' }, { value: '04', label: 'April' },
    { value: '05', label: 'Mei' }, { value: '06', label: 'Juni' },
    { value: '07', label: 'Juli' }, { value: '08', label: 'Agustus' },
    { value: '09', label: 'September' }, { value: '10', label: 'Oktober' },
    { value: '11', label: 'November' }, { value: '12', label: 'Desember' }
  ];

  const getTanggalLahirStr = () => {
    if (tglLahir.tahun && tglLahir.bulan && tglLahir.hari) {
      const h = String(tglLahir.hari).padStart(2, '0');
      return `${tglLahir.tahun}-${tglLahir.bulan}-${h}`;
    }
    return '';
  };

  useEffect(() => {
    if (!tglLahir.tahun) {
      setTglLahir(prev => ({ ...prev, tahun: (currentYear - 12).toString() }));
    }
  }, [currentYear, tglLahir.tahun]);

  useEffect(() => {
    if (formData.programType === 'Reguler') {
      let jenjang = 'SD';
      if (formData.kelasSekolah.includes('SMP')) jenjang = 'SMP';
      else if (formData.kelasSekolah.includes('SMA')) jenjang = 'SMA';
      setFormData(prev => ({
        ...prev,
        jenjang,
        paketId: prev.jenjang === jenjang ? prev.paketId : null,
      }));
      // Pangkas akses mapel yang jadi tak sah setelah jenjang berubah.
      setSelectedMapelCodes(prev => pangkasKodeMapelTerpilih(prev, mapelList, {
        jenjang, kelas: formData.kelasSekolah, programType: formData.programType,
      }));
    }
  }, [formData.kelasSekolah, formData.programType, mapelList]);

  // Sinkronkan tenor cicilan default resmi Gemilang Pro setiap kali durasi/metode berubah ke Cicilan
  useEffect(() => {
    if (formData.metodeBayar === 'Cicilan') {
      const tenorBaku = tenorDefaultGemilangPro(formData.durasiBulan);
      setFormData(prev => (prev.tenor === tenorBaku ? prev : { ...prev, tenor: tenorBaku }));
    }
  }, [formData.metodeBayar, formData.durasiBulan]);

  const [customDueDates, setCustomDueDates] = useState([]);
  useEffect(() => {
    if (formData.metodeBayar === 'Cicilan' && formData.tenor > 0) {
      setCustomDueDates(buatDaftarJatuhTempo(formData.tanggalCicilan1, formData.tenor));
    }
  }, [formData.metodeBayar, formData.tenor, formData.tanggalCicilan1]);

  const updateField = (field, value) => {
    setFormData(prev => ({...prev, [field]: value}));
  };

  const getSelectedPackage = () => {
    if (formData.programType === 'English') {
      return pricing.english.levels.find(l => l.id === formData.englishLevelId);
    }
    const jenjang = formData.jenjang.toLowerCase();
    return pricing[jenjang]?.packages?.find(p => p.id === formData.paketId);
  };

  const getBasePrice = () => {
    const pkg = getSelectedPackage();
    return pkg ? pkg.price : 0;
  };

  const getInfoProrata = () => {
    if (modeDurasi === 'bulanan' || formData.programType !== 'English') return null;
    return hitungProrataSesiEnglish({
      hargaBulanan: getBasePrice(),
      jumlahSesi: jumlahSesiProrata,
      sesiPerBulan: 8,
      tanggalMulai: formData.tanggalMulai,
    });
  };

  const getInfoGemilangPro = () => hitungPaketGemilangPro({
    hargaBulanan: getBasePrice(),
    durasiBulan: parseInt(formData.durasiBulan || 1, 10) || 1,
    tanggalMulai: formData.tanggalMulai,
  });

  const hitungHargaKatalogPaket = () => {
    const pr = getInfoProrata();
    if (pr) return pr.nominalProrata;
    return getBasePrice() * parseInt(formData.durasiBulan || 1);
  };

  // Patokan Resmi Gemilang Pro:
  // - Lunas (Tunai/Transfer) & mode bulanan: 4-5 bln diskon 5%, >=6 bln diskon 10%, 1-3 bln 0%
  // - Cicilan: SELALU Rp 0 (tanpa potongan harga lunas — tutup permanen celah salah salin!)
  const hitungDiskonLunasResmi = () => {
    if (getInfoProrata()) return 0;
    if (formData.metodeBayar === 'Cicilan') return 0;
    return getInfoGemilangPro().diskonLunasResmi;
  };

  const hitungHargaPatokanPaket = () => Math.max(0, hitungHargaKatalogPaket() - hitungDiskonLunasResmi());

  const hitungTotalPaketMurni = () => {
    const murni = hitungHargaPatokanPaket() - parseInt(formData.diskon || 0);
    return murni > 0 ? murni : 0;
  };

  const hitungBiayaDaftar = () => (formData.biayaDaftar ? biayaPendaftaran : 0);

  const hitungTotal = () => hitungTotalPaketMurni() + hitungBiayaDaftar();

  // Cicilan HANYA membagi nominal paket SPP murni — Biaya Pendaftaran Rp 25.000 tidak pernah ikut terbagi!
  const hitungCicilan = () => {
    const paketMurni = hitungTotalPaketMurni();
    const bagian = bagiNominalEksak(paketMurni, formData.tenor || 1);
    return bagian[0] || paketMurni;
  };

  const getTanggalSelesai = () => {
    if (!formData.tanggalMulai) return '-';
    const pr = getInfoProrata();
    if (pr && pr.tanggalSelesai) return pr.tanggalSelesai;
    return tambahBulanKeTanggal(formData.tanggalMulai, parseInt(formData.durasiBulan || 0)) || '-';
  };

  const getUsername = () => {
    if (!formData.nama) return '';
    const namaBersih = formData.nama.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    return `${namaBersih}${randomSuffix}@gemilang.com`;
  };

  const getPassword = () => {
    if (!formData.nama) return '';
    const namaBersih = formData.nama.split(' ')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
    if (tglLahir.tahun) {
      return `${namaBersih}${tglLahir.tahun}`;
    }
    return `${namaBersih}123`;
  };

  const getPaketOptions = () => {
    if (formData.programType === 'English') {
      return pricing.english.levels.map(l => ({
        id: l.id,
        name: l.name,
        price: l.price
      }));
    }
    const jenjang = formData.jenjang.toLowerCase();
    return pricing[jenjang]?.packages || [];
  };

  const normalisasiNoHp = (raw) => {
    let bersih = (raw || '').replace(/[^0-9]/g, '');
    if (bersih.startsWith('0')) bersih = '62' + bersih.substring(1);
    if (!bersih.startsWith('62')) bersih = '62' + bersih;
    return bersih;
  };

  const handleSubmit = async () => {
    if (!formData.nama.trim() || !formData.noHp.trim()) {
      showAlert('⚠️ Nama dan No HP wajib diisi!');
      return;
    }

    const noHpBersih = normalisasiNoHp(formData.noHp);
    if (noHpBersih.length < 10 || noHpBersih.length > 15) {
      showAlert('⚠️ Nomor HP kelihatannya gak valid. Cek lagi ya (contoh: 628123456789).');
      return;
    }

    const pkg = getSelectedPackage();
    if (!pkg) {
      showAlert('⚠️ Pilih paket terlebih dahulu!');
      return;
    }

    // 🔥 BARU (21 Okt, durasi bebas): dropdown sekarang punya mode custom
    // (input angka) — admin bisa meninggalkannya kosong/0. Tolak EKSPLISIT
    // di sini supaya tidak ada paket tertagih/tertanggal dengan durasi 0.
    if (!normalisasiDurasi(formData.durasiBulan)) {
      showAlert('⚠️ Isi durasi paket dulu (1–60 bulan)! Kalau pakai "Lainnya (custom)", ketik jumlah bulannya.');
      return;
    }

    // 🔥 BARU: gerbang wajib -- gak boleh submit tanpa minimal 1 mapel
    // dicentang. Ini jaring pengaman terakhir (harusnya udah kevalidasi
    // duluan di handleNext Step 2), tetap dicek ulang di sini biar aman.
    if (selectedMapelCodes.length === 0) {
      showAlert('⚠️ Pilih minimal 1 mapel di bagian "Akses Mapel" sebelum menyimpan!');
      return;
    }

    // 🔒 ATURAN HARGA RESMI GEMILANG PRO (Tahap 3B — 2027):
    // Diskon Lunas resmi Gemilang Pro (5% utk 4-5 bln, 10% utk >=6 bln) TIDAK dianggap anomali.
    // Hanya diskon TAMBAHAN di luar patokan resmi atau Prorata Sesi English Course yg wajib alasan & masuk Radar Owner.
    const infoProrata = getInfoProrata();
    const diskonLunasResmi = hitungDiskonLunasResmi();
    const hargaPatokanPaket = hitungHargaPatokanPaket();
    const totalPaketDeal = hitungTotalPaketMurni();
    const adaDiskonEkstraAtauProrata = (parseInt(formData.diskon || 0) > 0) || Boolean(infoProrata);
    if (adaDiskonEkstraAtauProrata) {
      const cekHarga = validasiPengecualianHarga({
        hargaKatalog: hargaPatokanPaket,
        hargaDeal: totalPaketDeal === hargaPatokanPaket ? totalPaketDeal - 1 : totalPaketDeal,
        kodeAlasan: kodeAlasanHarga,
        catatan: catatanHargaKhusus,
      });
      if (!cekHarga.ok) {
        showAlert('⚠️ ' + cekHarga.error);
        return;
      }
    }

    // 🔒 ATURAN BIAYA PENDAFTARAN (Opsi A — 2027):
    // Jika admin melepas centang biaya pendaftaran, wajib isi alasan resmi untuk audit Owner.
    if (!formData.biayaDaftar && alasanBebasDaftar.trim().length < 4) {
      showAlert('⚠️ Biaya Pendaftaran dilepas — WAJIB isi alasan bebas biaya pendaftaran (min. 4 karakter) untuk catatan Owner!');
      return;
    }

    const butuhTransfer = formData.metodeBayar === 'Transfer'
      || (formData.metodeBayar === 'Cicilan' && formData.biayaDaftar && metodeBiayaDaftar === 'Transfer');
    if (butuhTransfer && !daftarRef.trim()) {
      showAlert('⛔ Pembayaran via Transfer WAJIB mengisi Nama Pemilik Rekening Pengirim (di m-banking) agar Owner bisa mencocokkan mutasi!');
      return;
    }

    setLoading(true);
    try {
      const studentId = await generateStudentId();
      const totalPaketMurni = hitungTotalPaketMurni();
      const biayaDaftarRiil = hitungBiayaDaftar();
      const totalTagihan = totalPaketMurni + biayaDaftarRiil;
      const tanggalSelesai = getTanggalSelesai();
      const tanggalLahirStr = getTanggalLahirStr();
      const today = tanggalLokalHariIni();

      // Upload foto siswa jika ada
      let studentFotoUrl = '';
      if (fotoFile) {
        try {
          const resFoto = await uploadElearningFile(fotoFile, 'foto-siswa');
          if (resFoto?.success && resFoto.downloadURL) {
            studentFotoUrl = resFoto.downloadURL;
          }
        } catch (errFoto) {
          console.warn('Upload foto siswa gagal:', errFoto);
        }
      }

      let buktiUrl = '';
      if (daftarBukti) {
        const hasil = await uploadElearningFile(daftarBukti, `bukti_transfer/${today.replace(/-/g, '')}`);
        if (hasil?.success && hasil.downloadURL) buktiUrl = hasil.downloadURL;
        else throw new Error('Upload bukti gagal: ' + (hasil?.error || 'tidak ada URL'));
      }

      // Nomor kwitansi terbit jika ada uang riil diterima hari ini:
      // - Lunas (Tunai/Transfer): kwitansi total (paket + pendaftaran)
      // - Cicilan + Biaya Daftar dicentang (Opsi A): kwitansi khusus Biaya Pendaftaran 1x (Rp 25.000)
      const adaUangHariIni = formData.metodeBayar === 'Tunai'
        || formData.metodeBayar === 'Transfer'
        || (formData.metodeBayar === 'Cicilan' && biayaDaftarRiil > 0);
      const noKwitansi = adaUangHariIni
        ? await ambilNomorKwitansiBerikutnya(new Date(`${today}T00:00:00`))
        : '';

      // Nomor seri Kartu Cicilan (KCL-YYYYMM-NNN) khusus jalur Cicilan
      const noKartuCicilan = formData.metodeBayar === 'Cicilan'
        ? await ambilNomorKartuCicilanBerikutnya(new Date(`${today}T00:00:00`))
        : '';

      const paketName = pkg.name || pkg.id;
      const detailProgram = formData.programType === 'English' 
        ? `English - ${paketName}` 
        : `${formData.jenjang} - ${paketName}`;

      const studentData = {
        studentId: studentId,
        nama: formData.nama,
        username: getUsername().toLowerCase(),
        password: getPassword(),
        role: 'siswa',
        kategori: formData.programType,
        jenjang: formData.programType === 'English' ? 'English' : normalisasiKelasDanJenjang({ kelasSekolah: formData.kelasSekolah, jenjang: formData.jenjang }).jenjang,
        detailProgram: detailProgram,
        paket: formData.programType === 'English' ? formData.englishLevelId : formData.paketId,
        paketNama: paketName,
        paketHargaBulanan: pkg.price,
        fotoUrl: studentFotoUrl,
        kelas: formData.programType === 'English' ? 'Umum' : formData.kelasSekolah,
        kelasSekolah: formData.programType === 'English' ? 'Umum' : formData.kelasSekolah,
        tempatLahir: formData.tempatLahir,
        tanggalLahir: tanggalLahirStr,
        ortu: {
          ayah: formData.namaAyah,
          ibu: formData.namaIbu,
          alamat: formData.alamat,
          hp: noHpBersih
        },
        tanggalMulai: formData.tanggalMulai,
        tanggalSelesai: tanggalSelesai,
        durasiBulan: infoProrata ? infoProrata.durasiBulanSetara : parseInt(formData.durasiBulan),
        modeDurasi: infoProrata ? infoProrata.mode : 'bulanan',
        ...(infoProrata?.totalSesiCustom ? { totalSesiCustom: infoProrata.totalSesiCustom } : {}),
        biayaPendaftaran: biayaDaftarRiil,
        nominalPaketMurni: totalPaketMurni,
        diskonLunasResmi,
        totalKatalog: hitungHargaKatalogPaket() + biayaDaftarRiil,
        kodeAlasanHarga: adaDiskonEkstraAtauProrata ? kodeAlasanHarga : '',
        catatanHargaKhusus: adaDiskonEkstraAtauProrata ? catatanHargaKhusus.trim() : '',
        alasanBebasDaftar: !formData.biayaDaftar ? alasanBebasDaftar.trim() : '',
        diskon: parseInt(formData.diskon || 0) + diskonLunasResmi,
        diskonTambahan: parseInt(formData.diskon || 0),
        totalTagihan: totalTagihan,
        // Jalur Cicilan Opsi A: Biaya Pendaftaran 1x sudah dibayar lunas hari ini, sisa = 100% paket SPP murni!
        totalBayar: (formData.metodeBayar === 'Tunai' || formData.metodeBayar === 'Transfer')
          ? totalTagihan
          : biayaDaftarRiil,
        metodeBayar: formData.metodeBayar,
        status: 'Aktif',
        isBlocked: false,
        enrolledSubjects: selectedMapelCodes,
        createdAt: serverTimestamp()
      };

      const batch = writeBatch(db);

      const studentRef = doc(collection(db, "students"));
      batch.set(studentRef, studentData);

      let installmentsFinal = [];

      if (formData.metodeBayar === 'Tunai' || formData.metodeBayar === 'Transfer') {
        const financeLogRef = doc(collection(db, "finance_logs"));
        batch.set(financeLogRef, {
          studentId: studentId,
          namaSiswa: formData.nama,
          date: today,
          type: 'Pemasukan',
          category: 'Pendaftaran',
          amount: totalTagihan,
          biayaPendaftaran: biayaDaftarRiil,
          nominalPaketMurni: totalPaketMurni,
          method: formData.metodeBayar,
          note: `Pendaftaran Baru: ${formData.nama} (${detailProgram}) - LUNAS (${formData.durasiBulan} bulan${biayaDaftarRiil > 0 ? ` + Biaya Daftar Rp ${biayaDaftarRiil.toLocaleString()}` : ''})`
            + (daftarRef.trim() ? ` [Rek. Pengirim: ${daftarRef.trim()}]` : ''),
          kanal: formData.metodeBayar === 'Tunai' ? KANAL.KAS_ADMIN : KANAL.BANK,
          refTransfer: daftarRef.trim(),
          buktiUrl,
          noKwitansi,
          statusRekonsiliasi: formData.metodeBayar === 'Transfer' ? 'pending' : '',
          createdAt: serverTimestamp()
        });
      } else if (formData.metodeBayar === 'Cicilan') {
        // Opsi A: Biaya Pendaftaran 1x dicatat lunas terpisah di finance_logs (tidak pernah ikut terbagi ke cicilan!)
        if (biayaDaftarRiil > 0) {
          const daftarLogRef = doc(collection(db, "finance_logs"));
          batch.set(daftarLogRef, {
            studentId: studentId,
            namaSiswa: formData.nama,
            date: today,
            type: 'Pemasukan',
            category: 'Pendaftaran',
            amount: biayaDaftarRiil,
            biayaPendaftaran: biayaDaftarRiil,
            nominalPaketMurni: 0,
            method: metodeBiayaDaftar,
            note: `Biaya Pendaftaran 1x: ${formData.nama} (${detailProgram}) — Lunas terpisah dari cicilan SPP`
              + (metodeBiayaDaftar === 'Transfer' && daftarRef.trim() ? ` [Rek. Pengirim: ${daftarRef.trim()}]` : ''),
            kanal: metodeBiayaDaftar === 'Tunai' ? KANAL.KAS_ADMIN : KANAL.BANK,
            refTransfer: metodeBiayaDaftar === 'Transfer' ? daftarRef.trim() : '',
            buktiUrl: metodeBiayaDaftar === 'Transfer' ? buktiUrl : '',
            noKwitansi,
            statusRekonsiliasi: metodeBiayaDaftar === 'Transfer' ? 'pending' : '',
            createdAt: serverTimestamp()
          });
        }

        // Jadwal cicilan HANYA membagi totalPaketMurni (100% angka SPP murni, bebas pecahan biaya daftar!)
        installmentsFinal = buatJadwalCicilan({
          totalTagihan: totalPaketMurni,
          tenor: formData.tenor,
          tanggalCicilan1: formData.tanggalCicilan1,
          customDueDates,
        });

        const tagihanRef = doc(collection(db, "finance_tagihan"));
        batch.set(tagihanRef, {
          studentId: studentId,
          namaSiswa: formData.nama,
          noHp: noHpBersih,
          noKartuCicilan,
          durasiBulan: parseInt(formData.durasiBulan) || 1,
          tenor: parseInt(formData.tenor) || installmentsFinal.length,
          totalTagihan: totalTagihan,
          totalTagihanPaket: totalPaketMurni,
          biayaPendaftaran: biayaDaftarRiil,
          sisaTagihan: totalPaketMurni,
          detailCicilan: installmentsFinal,
          createdAt: serverTimestamp()
        });
      }

      // Jejak audit otomatis jika Biaya Pendaftaran dibebaskan (uncheck)
      if (!formData.biayaDaftar) {
        batch.set(doc(collection(db, "koreksi_data_log")), {
          jenis: 'bebas_biaya_pendaftaran',
          studentId,
          namaSiswa: formData.nama,
          nominalDibebaskan: biayaPendaftaran,
          alasan: alasanBebasDaftar.trim(),
          statusKonfirmasiOwner: 'menunggu',
          createdAt: serverTimestamp(),
        });
      }

      // Jejak audit otomatis untuk Radar Konfirmasi Harga Khusus Owner (HANYA diskon ekstra / prorata EC)
      if (adaDiskonEkstraAtauProrata) {
        batch.set(doc(collection(db, "koreksi_data_log")), {
          jenis: infoProrata ? 'prorata_pendaftaran' : 'harga_khusus_pendaftaran',
          studentId,
          namaSiswa: formData.nama,
          program: detailProgram,
          modeDurasi: infoProrata ? infoProrata.mode : 'bulanan',
          rincianProrata: infoProrata
            ? `Prorata English Course: ${infoProrata.totalSesiCustom} sesi dari 8/bln (tarif ${rp(infoProrata.tarifPerSesi)}/sesi)`
            : '',
          totalKatalog: infoProrata ? (getBasePrice() * infoProrata.durasiBulanSetara) : hargaPatokanPaket,
          kesepakatan: totalPaketMurni,
          nominalDiskon: parseInt(formData.diskon || 0),
          selisihPenawaran: Math.max(0, (infoProrata ? (getBasePrice() * infoProrata.durasiBulanSetara) : hargaPatokanPaket) - totalPaketMurni),
          kodeAlasanHarga,
          labelAlasanHarga: LABEL_KODE_ALASAN[kodeAlasanHarga] || kodeAlasanHarga,
          alasan: catatanHargaKhusus.trim(),
          statusKonfirmasiOwner: 'menunggu',
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();

      setSuksesDaftar({
        studentId,
        studentDocId: studentRef.id,
        nama: formData.nama,
        kelas: formData.programType === 'English' ? 'Umum' : formData.kelasSekolah,
        detailProgram,
        totalTagihan,
        totalPaketMurni,
        biayaDaftarRiil,
        metodeBiayaDaftar,
        metodeBayar: formData.metodeBayar,
        noKwitansi,
        noKartuCicilan,
        installments: installmentsFinal,
        refTransfer: daftarRef.trim(),
        durasiBulan: infoProrata ? infoProrata.durasiBulanSetara : (parseInt(formData.durasiBulan) || 1),
        tanggalMulai: formData.tanggalMulai,
        tanggalSelesai,
        username: studentData.username,
        password: studentData.password,
        // Amortisasi HANYA dari paket SPP murni (Biaya Pendaftaran 1x diakui 100% langsung di bulan daftar!)
        amortisasi: (formData.metodeBayar === 'Tunai' || formData.metodeBayar === 'Transfer')
          ? rincianAmortisasi(totalPaketMurni, infoProrata ? infoProrata.durasiBulanSetara : formData.durasiBulan, formData.tanggalMulai)
          : null,
        cicilanPerBulan: formData.metodeBayar === 'Cicilan' ? hitungCicilan() : 0,
        tenor: formData.tenor,
        tanggal: today,
      });
      setDaftarRef('');
      setDaftarBukti(null);
      setAlasanBebasDaftar('');
      setMetodeBiayaDaftar('Tunai');
      setModeDurasi('bulanan');
      setKodeAlasanHarga('');
      setCatatanHargaKhusus('');

    } catch (error) {
      console.error("Error:", error);
      showAlert('❌ Gagal menyimpan: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const renderStep1 = () => (
    <div style={styles.stepContent}>
      <div style={styles.sectionHeader}>
        <User size={20} color="#3b82f6" />
        <h3 style={styles.sectionTitle}>Data Diri Siswa</h3>
      </div>

      {/* Upload Foto Siswa */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16, padding: '12px 14px', background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
        <div style={{ width: 60, height: 60, borderRadius: '50%', background: '#ede9fe', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #8b5cf6', flexShrink: 0 }}>
          {fotoPreview ? (
            <img src={fotoPreview} alt="Preview Foto Siswa" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <Camera size={24} color="#8b5cf6" />
          )}
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>
            Foto Siswa (Opsional)
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                setFotoFile(file);
                setFotoPreview(URL.createObjectURL(file));
              }
            }}
            style={{ fontSize: 11 }}
          />
        </div>
      </div>

      <div style={styles.inputGroup}>
        <label style={styles.label}>Nama Lengkap *</label>
        <input 
          style={styles.input} 
          placeholder="Nama lengkap siswa" 
          value={formData.nama} 
          onChange={e => updateField('nama', e.target.value)} 
          required 
        />
      </div>

      <div style={styles.inputGroup}>
        <label style={styles.label}>
          <Calendar size={12} style={{marginRight: 4}} /> 
          Tanggal Lahir
        </label>
        <div style={styles.tglLahirRow}>
          <select 
            style={{...styles.select, flex: 1}}
            value={tglLahir.hari}
            onChange={e => setTglLahir(prev => ({...prev, hari: e.target.value}))}
          >
            <option value="">Tgl</option>
            {hariOptions.map(h => (
              <option key={h} value={h}>{h}</option>
            ))}
          </select>
          <select 
            style={{...styles.select, flex: 2}}
            value={tglLahir.bulan}
            onChange={e => setTglLahir(prev => ({...prev, bulan: e.target.value}))}
          >
            <option value="">Bulan</option>
            {bulanOptions.map(b => (
              <option key={b.value} value={b.value}>{b.label}</option>
            ))}
          </select>
          <select 
            style={{...styles.select, flex: 1.5}}
            value={tglLahir.tahun}
            onChange={e => setTglLahir(prev => ({...prev, tahun: e.target.value}))}
          >
            <option value="">Tahun</option>
            {tahunOptions.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
        {getTanggalLahirStr() && (
          <div style={styles.tglPreview}>📅 {getTanggalLahirStr()}</div>
        )}
      </div>

      <div style={styles.row2}>
        <div style={styles.inputGroup}>
          <label style={styles.label}>Tempat Lahir</label>
          <input 
            style={styles.input} 
            placeholder="Kota" 
            value={formData.tempatLahir} 
            onChange={e => updateField('tempatLahir', e.target.value)} 
          />
        </div>
        <div style={styles.inputGroup}>
          <label style={styles.label}>Kelas Sekolah</label>
          <select
            style={styles.input}
            value={formData.kelasSekolah}
            onChange={e => {
              const kBaru = e.target.value;
              const jBaru = jenjangDariKelas(kBaru, formData.programType);
              setFormData(prev => ({
                ...prev,
                kelasSekolah: kBaru,
                jenjang: (jBaru && ['SD', 'SMP', 'SMA'].includes(jBaru)) ? jBaru : prev.jenjang,
              }));
            }}
          >
            <option value="1 SD">1 SD</option><option value="2 SD">2 SD</option>
            <option value="3 SD">3 SD</option><option value="4 SD">4 SD</option>
            <option value="5 SD">5 SD</option><option value="6 SD">6 SD</option>
            <option value="7 SMP">7 SMP</option><option value="8 SMP">8 SMP</option>
            <option value="9 SMP">9 SMP</option>
            <option value="10 SMA">10 SMA</option><option value="11 SMA">11 SMA</option>
            <option value="12 SMA">12 SMA</option>
            <option value="Alumni">Alumni</option>
          </select>
        </div>
      </div>

      <div style={styles.sectionHeader}>
        <Phone size={20} color="#3b82f6" />
        <h3 style={styles.sectionTitle}>Kontak & Orang Tua</h3>
      </div>

      <div style={styles.inputGroup}>
        <label style={styles.label}>No HP / WhatsApp *</label>
        <input type="tel" style={styles.input} placeholder="628xxx" value={formData.noHp} onChange={e => updateField('noHp', e.target.value)} required />
      </div>

      <div style={styles.inputGroup}>
        <label style={styles.label}>Alamat</label>
        <textarea style={styles.textarea} placeholder="Alamat lengkap..." value={formData.alamat} onChange={e => updateField('alamat', e.target.value)} rows={2} />
      </div>

      <div style={styles.row2}>
        <div style={styles.inputGroup}>
          <label style={styles.label}>Nama Ayah</label>
          <input style={styles.input} placeholder="Nama ayah" value={formData.namaAyah} onChange={e => updateField('namaAyah', e.target.value)} />
        </div>
        <div style={styles.inputGroup}>
          <label style={styles.label}>Nama Ibu</label>
          <input style={styles.input} placeholder="Nama ibu" value={formData.namaIbu} onChange={e => updateField('namaIbu', e.target.value)} />
        </div>
      </div>
    </div>
  );

  const renderStep2 = () => {
    const paketOptions = getPaketOptions();
    const selectedPkg = getSelectedPackage();

    return (
      <div style={styles.stepContent}>
        <div style={styles.sectionHeader}>
          <BookOpen size={20} color="#8b5cf6" />
          <h3 style={styles.sectionTitle}>Program & Paket Belajar</h3>
        </div>

        <div style={styles.inputGroup}>
          <label style={styles.label}>Jenis Program</label>
          <div style={styles.tabRow}>
            <button type="button" onClick={() => updateField('programType', 'Reguler')} style={styles.tabBtn(formData.programType === 'Reguler')}>📚 Bimbel Reguler</button>
            <button type="button" onClick={() => updateField('programType', 'English')} style={styles.tabBtn(formData.programType === 'English', '#8b5cf6')}>🇬🇧 English Course</button>
          </div>
        </div>

        {formData.programType === 'Reguler' ? (
          <div style={styles.row2}>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Jenjang</label>
              <select
                style={styles.input}
                value={formData.jenjang}
                onChange={e => {
                  const jBaru = e.target.value;
                  const daftarValid = DAFTAR_KELAS_PER_JENJANG[jBaru] || [];
                  setFormData(prev => ({
                    ...prev,
                    jenjang: jBaru,
                    kelasSekolah: daftarValid.includes(prev.kelasSekolah) ? prev.kelasSekolah : (daftarValid[0] || prev.kelasSekolah),
                  }));
                }}
              >
                <option value="SD">SD (Kelas 1-6)</option>
                <option value="SMP">SMP (Kelas 7-9)</option>
                <option value="SMA">SMA (Kelas 10-12)</option>
              </select>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Pilih Paket</label>
              <select 
                style={styles.input} 
                value={formData.paketId || ''} 
                onChange={e => updateField('paketId', e.target.value)}
              >
                <option value="">-- Pilih Paket --</option>
                {paketOptions.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} - Rp {p.price.toLocaleString()}/bulan
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div style={styles.inputGroup}>
            <label style={styles.label}>Pilih Level</label>
            <select 
              style={styles.input} 
              value={formData.englishLevelId || ''} 
              onChange={e => updateField('englishLevelId', e.target.value)}
            >
              <option value="">-- Pilih Level --</option>
              {paketOptions.map(l => (
                <option key={l.id} value={l.id}>
                  {l.name} - Rp {l.price.toLocaleString()}/bulan
                </option>
              ))}
            </select>
          </div>
        )}

        {selectedPkg && (
          <div style={styles.infoBox}>
            <div style={styles.infoRow}><span>📘 Paket:</span><strong>{selectedPkg.name}</strong></div>
            <div style={styles.infoRow}><span>💰 Harga Bulanan:</span><strong>Rp {selectedPkg.price.toLocaleString()}</strong></div>
          </div>
        )}

        {/* ============================================================ */}
        {/* 🔥 BARU: AKSES MAPEL — WAJIB, diisi langsung pas pendaftaran */}
        {/* ============================================================ */}
        <div style={styles.sectionHeader}>
          <Key size={20} color="#673ab7" />
          <h3 style={styles.sectionTitle}>Akses Mapel <span style={{ color: '#ef4444' }}>*wajib</span></h3>
        </div>
        <div style={styles.overrideHint}>
          <Info size={13} color="#673ab7" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            <b>Wajib dicentang minimal 1 mapel</b> sesuai paket yang diambil siswa ini. Tanpa ini, siswa gak akan
            bisa akses materi/kuis apa pun, dan gak akan muncul di daftar pilihan siswa buat dijadwalkan (Manajemen
            Jadwal) maupun ditargetkan modul oleh guru.
          </span>
        </div>
        <div style={styles.mapelCheckGrid}>
          {mapelList.length === 0 ? (
            <p style={{ fontSize: 11, color: '#94a3b8', gridColumn: '1 / -1' }}>Belum ada data mapel.</p>
          ) : (
            saringMapelUntukSiswa(mapelList, {
              jenjang: formData.jenjang, kelas: formData.kelasSekolah,
              programType: formData.programType, kategori: formData.programType,
            }).tersaring.map(m => (
              <label key={m.id} style={styles.mapelCheckItem(selectedMapelCodes.includes(m.kodeMapel))}>
                <input
                  type="checkbox"
                  checked={selectedMapelCodes.includes(m.kodeMapel)}
                  onChange={() => toggleMapelCode(m.kodeMapel)}
                  style={{ accentColor: '#673ab7' }}
                />
                <span>{m.namaMapel}</span>
              </label>
            ))
          )}
        </div>
        {(() => {
          const { tersembunyi } = saringMapelUntukSiswa(mapelList, {
            jenjang: formData.jenjang, kelas: formData.kelasSekolah,
            programType: formData.programType, kategori: formData.programType,
          });
          return tersembunyi.length ? (
            <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '6px 10px', marginTop: 8 }}>
              🧭 {tersembunyi.length} mapel disembunyikan karena bukan mapel jenjang {formData.jenjang || 'siswa ini'} (mis. {tersembunyi.slice(0, 3).map((m) => m.namaMapel).join(', ')}{tersembunyi.length > 3 ? ', …' : ''}). Ini mencegah kasus seperti Sosiologi tercentang untuk siswa SMP.
            </div>
          ) : null;
        })()}

        <div style={styles.sectionHeader}>
          <Calendar size={20} color="#8b5cf6" />
          <h3 style={styles.sectionTitle}>Masa Aktif &amp; Skema Durasi Paket</h3>
        </div>

        {/* Khusus English Course: tersedia opsi Prorata per Sesi (kasus masuk tengah bulan seperti Arjuna) */}
        {formData.programType === 'English' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
            <button
              type="button"
              onClick={() => setModeDurasi('bulanan')}
              style={{
                padding: '9px 10px', borderRadius: 10, cursor: 'pointer', fontWeight: 800, fontSize: 12,
                border: modeDurasi === 'bulanan' ? '2px solid #7c3aed' : '1px solid #cbd5e1',
                background: modeDurasi === 'bulanan' ? '#f5f3ff' : '#ffffff',
                color: modeDurasi === 'bulanan' ? '#5b21b6' : '#475569',
              }}
            >
              📅 Bulanan Standar (8 sesi/bln)
            </button>
            <button
              type="button"
              onClick={() => setModeDurasi('prorata_sesi')}
              style={{
                padding: '9px 10px', borderRadius: 10, cursor: 'pointer', fontWeight: 800, fontSize: 12,
                border: modeDurasi === 'prorata_sesi' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                background: modeDurasi === 'prorata_sesi' ? '#f0f9ff' : '#ffffff',
                color: modeDurasi === 'prorata_sesi' ? '#0369a1' : '#475569',
              }}
            >
              ⏱️ Prorata per Sesi (Masuk Tengah Bulan)
            </button>
          </div>
        )}

        <div style={styles.row2}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Tanggal Mulai</label>
            <input type="date" style={styles.input} value={formData.tanggalMulai} onChange={e => updateField('tanggalMulai', e.target.value)} />
          </div>
          {modeDurasi === 'prorata_sesi' && formData.programType === 'English' ? (
            <div style={styles.inputGroup}>
              <label style={styles.label}>Jumlah Sesi English (1 bln = 8 sesi)</label>
              <input
                type="number"
                min={1}
                max={48}
                style={styles.input}
                value={jumlahSesiProrata}
                onChange={e => setJumlahSesiProrata(Math.max(1, Math.min(48, parseInt(e.target.value, 10) || 1)))}
              />
              <div style={{ fontSize: 10.5, color: '#0369a1', marginTop: 4 }}>
                Rumus resmi: ({rp(getBasePrice())} ÷ 8) × {jumlahSesiProrata} sesi, dibulatkan ke Rp 5.000. Kuota tracker otomatis terkunci di <b>{jumlahSesiProrata} sesi</b>!
              </div>
            </div>
          ) : (
            <div style={styles.inputGroup}>
              <label style={styles.label}>Durasi (Bulan)</label>
              <PilihDurasiBulan
                value={formData.durasiBulan}
                onChange={(n) => updateField('durasiBulan', n)}
                hargaPerBulan={getBasePrice()}
                style={styles.input}
              />
            </div>
          )}
        </div>

        <div style={styles.infoBox}>
          <div style={styles.infoRow}><span>📅 Mulai:</span><strong>{formData.tanggalMulai}</strong></div>
          <div style={styles.infoRow}><span>🏁 Selesai:</span><strong style={{color: '#ef4444'}}>{getTanggalSelesai()}</strong></div>
          <div style={styles.infoRow}>
            <span>⏳ Durasi:</span>
            <strong>
              {getInfoProrata()
                ? `Prorata ${getInfoProrata().totalSesiCustom} Sesi (English Course)`
                : `${formData.durasiBulan} bulan`}
            </strong>
          </div>
          {selectedPkg && (
            <div style={styles.infoRow}><span>💰 Harga Normal Paket:</span><strong>Rp {hitungHargaKatalogPaket().toLocaleString()}</strong></div>
          )}
        </div>

        <div style={styles.accountPreview}>
          <div style={styles.accountHeader}><IdCard size={16} /><span>Akun Portal (Auto-generated)</span></div>
          <div style={styles.accountRow}><span style={styles.accountLabel}>Username:</span><code style={styles.accountValue}>{getUsername()}</code></div>
          <div style={styles.accountRow}><span style={styles.accountLabel}>Password:</span><code style={styles.accountValue}>{getPassword()}</code></div>
        </div>
      </div>
    );
  };

  const renderStep3 = () => {
    const total = hitungTotal();
    const cicilan = hitungCicilan();
    const selectedPkg = getSelectedPackage();

    return (
      <div style={styles.stepContent}>
        <div style={styles.reviewBox}>
          <div style={styles.reviewTitle}>📋 Cek Sekali Lagi Sebelum Disimpan</div>
          <div style={styles.reviewGrid}>
            <div><span style={styles.reviewLabel}>Nama</span><div style={styles.reviewValue}>{formData.nama || '-'}</div></div>
            <div><span style={styles.reviewLabel}>No HP</span><div style={styles.reviewValue}>{formData.noHp || '-'}</div></div>
            <div><span style={styles.reviewLabel}>Kelas Sekolah</span><div style={styles.reviewValue}>{formData.programType === 'English' ? '(Kursus Inggris)' : formData.kelasSekolah}</div></div>
            <div><span style={styles.reviewLabel}>Program</span><div style={styles.reviewValue}>{formData.programType === 'English' ? (pricing.english.levels.find(l => l.id === formData.englishLevelId)?.name || '-') : `${formData.jenjang} - ${getSelectedPackage()?.name || '-'}`}</div></div>
            <div><span style={styles.reviewLabel}>Nama Ayah</span><div style={styles.reviewValue}>{formData.namaAyah || '-'}</div></div>
            <div><span style={styles.reviewLabel}>Nama Ibu</span><div style={styles.reviewValue}>{formData.namaIbu || '-'}</div></div>
            <div>
              <span style={styles.reviewLabel}>Akses Mapel</span>
              <div style={styles.reviewValue}>
                {selectedMapelCodes.length > 0 ? selectedMapelCodes.join(', ') : <span style={{ color: '#ef4444' }}>⚠️ Belum dipilih!</span>}
              </div>
            </div>
          </div>
          <p style={styles.reviewHint}>Kalau ada yang salah, klik "Sebelumnya" buat balik & benerin dulu.</p>
        </div>

        <div style={styles.sectionHeader}>
          <CreditCard size={20} color="#10b981" />
          <h3 style={styles.sectionTitle}>Pembayaran</h3>
        </div>

        {selectedPkg && (
          <div style={styles.paymentCard}>
            <div style={styles.paymentRow}>
              <span>
                {getInfoProrata()
                  ? `Paket ${selectedPkg.name} • Prorata ${getInfoProrata().totalSesiCustom} Sesi`
                  : `Paket ${selectedPkg.name} × ${formData.durasiBulan} bulan`}
              </span>
              <span>Rp {hitungHargaKatalogPaket().toLocaleString()}</span>
            </div>
            {hitungDiskonLunasResmi() > 0 && (
              <div style={{ ...styles.paymentRow, color: '#15803d', fontWeight: 700, background: '#f0fdf4', padding: '5px 8px', borderRadius: 6 }}>
                <span>🎁 Diskon Lunas Resmi Gemilang Pro ({getInfoGemilangPro().persenDiskonLunas}%)</span>
                <span>- Rp {hitungDiskonLunasResmi().toLocaleString()}</span>
              </div>
            )}
            {formData.metodeBayar === 'Cicilan' && !getInfoProrata() && parseInt(formData.durasiBulan || 1) >= 4 && (
              <div style={{ fontSize: 10.5, color: '#64748b', background: '#f8fafc', padding: '5px 8px', borderRadius: 6, marginBottom: 4 }}>
                ℹ️ <b>Aturan Gemilang Pro:</b> Jalur Cicilan memakai harga normal <b>tanpa potongan harga lunas</b> (diskon lunas 5%/10% khusus bayar lunas di muka).
              </div>
            )}
            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 10px', marginBottom: 8, fontSize: 11, color: '#92400e', lineHeight: 1.55 }}>
              📌 <b>Aturan Biaya Pendaftaran (Mutlak 1× di Awal):</b> Pastikan nominal paket/diskon diinput <b>DI LUAR Biaya Pendaftaran (Rp {biayaPendaftaran.toLocaleString()})</b>. Jika ada biaya pendaftaran silakan centang — sistem otomatis menambahkannya <b>terpisah</b> (tidak ikut terbagi ke cicilan maupun amortisasi bulanan).
            </div>
            <div style={styles.paymentRow}>
              <span>Diskon Tambahan (Khusus di luar patokan Gemilang Pro)</span>
              <InputRupiah style={styles.diskonInput} value={formData.diskon} onChange={e => updateField('diskon', e.target.value)} placeholder="0" />
            </div>
            {(parseInt(formData.diskon || 0) > 0 || Boolean(getInfoProrata())) && (
              <div style={{ background: '#f0f9ff', border: '1.5px solid #7dd3fc', borderRadius: 10, padding: '10px 12px', margin: '8px 0' }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#0369a1', marginBottom: 6 }}>
                  🎯 Wajib Alasan Harga Khusus / Prorata (Masuk Radar Konfirmasi Owner)
                </div>
                <select
                  style={{ ...styles.input, marginBottom: 6, background: '#ffffff', fontSize: 12 }}
                  value={kodeAlasanHarga}
                  onChange={e => setKodeAlasanHarga(e.target.value)}
                >
                  <option value="">-- Pilih Kategori Alasan Baku *wajib --</option>
                  {KODE_ALASAN_HARGA.map((k) => (
                    <option key={k.kode} value={k.kode}>{k.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  style={{ ...styles.input, background: '#ffffff', fontSize: 12 }}
                  value={catatanHargaKhusus}
                  onChange={e => setCatatanHargaKhusus(e.target.value)}
                  placeholder="Catatan singkat (mis. Arahan Owner via WA / Kelas 6 jelang TKA 6 minggu)"
                />
              </div>
            )}
            <div style={{ ...styles.paymentRow, color: '#0f766e', fontWeight: 700 }}>
              <span>Subtotal Paket SPP Murni</span>
              <span>Rp {hitungTotalPaketMurni().toLocaleString()}</span>
            </div>
            <div style={styles.paymentRow}>
              <span><label style={{cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700}}>
                <input type="checkbox" checked={formData.biayaDaftar} onChange={e => updateField('biayaDaftar', e.target.checked)} />
                Biaya Pendaftaran 1× (Terpisah dari SPP)
              </label></span>
              <span style={{ fontWeight: 700, color: formData.biayaDaftar ? '#1e293b' : '#94a3b8' }}>
                {formData.biayaDaftar ? `+ Rp ${biayaPendaftaran.toLocaleString()}` : 'Rp 0 (Dibebaskan)'}
              </span>
            </div>
            {!formData.biayaDaftar && (
              <div style={{ marginTop: 6, marginBottom: 8 }}>
                <input
                  type="text"
                  style={{ ...styles.input, borderColor: '#f59e0b', background: '#fffbeb', fontSize: 11.5 }}
                  value={alasanBebasDaftar}
                  onChange={e => setAlasanBebasDaftar(e.target.value)}
                  placeholder="Wajib isi alasan bebas Biaya Pendaftaran (mis. promo gratis daftar / siswa lama aktif kembali)"
                />
              </div>
            )}
            <div style={styles.paymentTotal}>
              <span>TOTAL KESELURUHAN</span>
              <span>Rp {total.toLocaleString()}</span>
            </div>
          </div>
        )}

        <div style={styles.inputGroup}>
          <label style={styles.label}>Metode Pembayaran</label>
          <div style={styles.tabRow3}>
            <button type="button" onClick={() => updateField('metodeBayar', 'Tunai')} style={styles.methodBtn(formData.metodeBayar === 'Tunai')}>💵 Tunai</button>
            <button type="button" onClick={() => updateField('metodeBayar', 'Transfer')} style={styles.methodBtn(formData.metodeBayar === 'Transfer')}>💳 Transfer</button>
            <button type="button" onClick={() => updateField('metodeBayar', 'Cicilan')} style={styles.methodBtn(formData.metodeBayar === 'Cicilan')}>📋 Cicilan</button>
          </div>
        </div>

        {/* 🔥 BARU (modul rekonsiliasi): pendaftaran transfer wajib
            meninggalkan jejak -- nomor struk / foto bukti transfer. */}
        {(formData.metodeBayar === 'Transfer' || (formData.metodeBayar === 'Cicilan' && formData.biayaDaftar && metodeBiayaDaftar === 'Transfer')) && (
          <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '12px 12px 2px', marginBottom: 14 }}>
            <div style={styles.inputGroup}>
              <label style={styles.label}>
                🏦 Atas Nama Rekening Pengirim (di Mutasi Bank) <span style={{ color: '#ef4444' }}>*sangat penting</span>
              </label>
              <input
                type="text"
                style={styles.input}
                value={daftarRef}
                onChange={e => setDaftarRef(e.target.value)}
                placeholder="Contoh: BCA a.n. Erine Yovi / Ayah Arya / Utji Istanti"
              />
              <div style={{ fontSize: 10, color: '#1e40af', marginTop: 4 }}>
                💡 Tuliskan nama pemilik rekening bank pengirim persis seperti di bukti transfer, agar Owner langsung cocok saat audit mutasi BCA.
              </div>
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Foto Bukti Transfer</label>
              <input type="file" accept="image/*" style={{ ...styles.input, padding: 8, background: 'white' }} onChange={e => setDaftarBukti(e.target.files?.[0] || null)} />
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 10, color: '#1e40af' }}>
              💡 Masuk antrean Rekonsiliasi Owner (Pending → Verified setelah dicocokkan dengan mutasi rekening).
            </p>
          </div>
        )}

        {/* 🔥 BARU (modul amortisasi SPP paket): penjelasan alur uang SEBELUM
            admin menyimpan -- akar kebingungan "pendaftaran/perpanjangan
            paket uangnya ke mana" dijawab di sini, di titik keputusan. */}
        {selectedPkg && formData.metodeBayar !== 'Cicilan' && (
          <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 10.5, color: '#166534', lineHeight: 1.7 }}>
            💡 <b>Alur uang paket LUNAS ({formData.durasiBulan} bulan):</b> Kas diterima hari ini <b>Rp {total.toLocaleString()}</b> + kwitansi otomatis.
            Tapi omzet yang diakui bulan ini cuma <b>Rp {Math.round(total / (parseInt(formData.durasiBulan) || 1)).toLocaleString()}</b> —
            sisanya jadi <b>DANA TITIPAN (Keramat)</b> yang cair bertahap ke laporan tiap bulan sampai masa paket habis. Rincian lengkapnya muncul di panel sukses setelah menyimpan.
          </div>
        )}
        {selectedPkg && formData.metodeBayar === 'Cicilan' && (
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '10px 12px', marginBottom: 14, fontSize: 10.5, color: '#92400e', lineHeight: 1.7 }}>
            📋 <b>Alur CICILAN (Opsi A — Bebas Pecahan):</b>{' '}
            {formData.biayaDaftar
              ? <>Biaya Pendaftaran <b>Rp {biayaPendaftaran.toLocaleString()}</b> dibayar <b>LUNAS 1× hari ini</b> (kwitansi terpisah). Sisa paket SPP murni <b>Rp {hitungTotalPaketMurni().toLocaleString()}</b> dibagi rata ke jadwal cicilan dan langsung bisa dicetak <b>Kartu Cicilan ½ A4 Rangkap 2</b>!</>
              : <>Total paket SPP murni <b>Rp {hitungTotalPaketMurni().toLocaleString()}</b> masuk jadwal cicilan (belum ada uang masuk hari ini) dan langsung bisa dicetak <b>Kartu Cicilan ½ A4 Rangkap 2</b>.</>
            }
          </div>
        )}

        {formData.metodeBayar === 'Cicilan' && (
          <div style={styles.cicilanBox}>
            {formData.biayaDaftar && (
              <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '10px 12px', marginBottom: 12 }}>
                <label style={{ ...styles.label, color: '#166534', marginBottom: 6 }}>
                  🧾 Metode Bayar Biaya Pendaftaran 1× (Rp {biayaPendaftaran.toLocaleString()} — Lunas Hari Ini)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button type="button" onClick={() => setMetodeBiayaDaftar('Tunai')} style={styles.methodBtn(metodeBiayaDaftar === 'Tunai')}>💵 Tunai (Kasir)</button>
                  <button type="button" onClick={() => setMetodeBiayaDaftar('Transfer')} style={styles.methodBtn(metodeBiayaDaftar === 'Transfer')}>💳 Transfer Bank</button>
                </div>
              </div>
            )}
            <label style={styles.label}>Tenor Cicilan (Khusus SPP Murni: Rp {hitungTotalPaketMurni().toLocaleString()})</label>
            <div style={styles.tenorRow}>
              {[1,2,3,4,5,6].map(t => (
                <button key={t} type="button" onClick={() => updateField('tenor', t)} style={styles.tenorBtn(formData.tenor === t)}>{t}x</button>
              ))}
            </div>
            <div style={styles.inputGroup}>
              <label style={styles.label}>Tanggal Cicilan Pertama</label>
              <input type="date" style={styles.input} value={formData.tanggalCicilan1} onChange={e => updateField('tanggalCicilan1', e.target.value)} />
            </div>
            <div style={styles.cicilanPreview}>
              {(() => {
                const paketMurni = hitungTotalPaketMurni();
                const jadwalPreview = buatJadwalCicilan({
                  totalTagihan: paketMurni,
                  tenor: formData.tenor,
                  tanggalCicilan1: formData.tanggalCicilan1,
                  customDueDates,
                });
                return (
                  <>
                    <p style={{fontWeight: 'bold', marginBottom: 8}}>
                      {formData.tenor}x Cicilan SPP Murni (Total pas: Rp {paketMurni.toLocaleString()})
                    </p>
                    {jadwalPreview.map((item, idx) => (
                      <div key={idx} style={styles.cicilanItem}>
                        <span>Cicilan ke-{item.bulanKe} • <b>Rp {item.nominal.toLocaleString()}</b></span>
                        <input
                          type="date"
                          value={customDueDates[idx] || item.jatuhTempo}
                          onChange={(e) => {
                            const next = [...customDueDates];
                            next[idx] = e.target.value;
                            setCustomDueDates(next);
                          }}
                          style={{ padding: '3px 6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11.5 }}
                        />
                      </div>
                    ))}
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    );
  };

  const totalSteps = 3;
  const stepLabels = ['Biodata', 'Program', 'Pembayaran'];

  const handleNext = () => {
    if (step === 1) {
      if (!formData.nama.trim()) return showAlert('⚠️ Nama lengkap wajib diisi dulu!');
      if (!formData.noHp.trim()) return showAlert('⚠️ No HP/WhatsApp wajib diisi dulu!');
    }
    if (step === 2) {
      const pkg = getSelectedPackage();
      if (!pkg) return showAlert('⚠️ Pilih paket/level dulu sebelum lanjut!');
      if (selectedMapelCodes.length === 0) return showAlert('⚠️ Pilih minimal 1 mapel di bagian "Akses Mapel" sebelum lanjut!');
    }
    setStep(step + 1);
  };

  // 🔥 BARU: reset form bersih buat tombol "Daftar Siswa Lagi" di panel
  // sukses (dulu satu-satunya jalan adalah pindah halaman lalu kembali).
  const resetFormBersih = () => {
    setFormData({
      nama: '', tempatLahir: '', alamat: '', noHp: '', namaAyah: '', namaIbu: '',
      kelasSekolah: '1 SD', programType: 'Reguler', jenjang: 'SD',
      paketId: null, englishLevelId: null,
      tanggalMulai: tanggalLokalHariIni(), durasiBulan: 1, metodeBayar: 'Tunai',
      biayaDaftar: true, diskon: 0, tenor: 1, tanggalCicilan1: tanggalLokalHariIni(),
    });
    setTglLahir({ hari: '', bulan: '', tahun: '' });
    setSelectedMapelCodes([]);
    setRandomSuffix(Math.floor(100 + Math.random() * 900));
    setStep(1);
    setSuksesDaftar(null);
  };

  // 🔥 BARU (anti-bingung alur pendaftaran): PANEL SUKSES -- rincian
  // pendaftaran + PEMECAHAN AMORTISASI paket (Kas Diterima vs Omzet Diakui
  // vs Dana Titipan) + cetak kwitansi. Admin yang memutuskan lanjut ke mana.
  const renderSukses = () => {
    const s = suksesDaftar;
    const lunas = Boolean(s.amortisasi);
    return (
      <div style={styles.suksesOverlay}>
        <div style={styles.suksesPanel(isMobile)}>
          <div style={{ textAlign: 'center', marginBottom: 14 }}>
            <div style={styles.suksesIkon}><CheckCircle size={34} color="#16a34a" /></div>
            <h2 style={{ margin: '8px 0 2px', fontSize: 19, color: '#166534' }}>Pendaftaran Berhasil! 🎉</h2>
            <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
              <b>{s.nama}</b> • {s.detailProgram} • ID: <b style={{ fontFamily: 'monospace' }}>{s.studentId}</b>
            </p>
          </div>

          {/* Akun login siswa */}
          <div style={styles.suksesAkunBox}>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              <Key size={11} /> Akun Login Siswa (catat/beritahu orang tua)
            </span>
            <div style={{ fontFamily: 'monospace', fontSize: 12.5, fontWeight: 700, color: '#1e293b' }}>
              {s.username} / {s.password}
            </div>
          </div>

          {lunas ? (
            <>
              {/* 🔥 PECAHAN AMORTISASI (Biaya Daftar 1x diakui langsung, HANYA SPP murni yg diamortisasi) */}
              <div style={styles.amortBox}>
                <div style={{ fontSize: 11, fontWeight: 900, color: '#166534', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  💰 Ke Mana Perginya Uang Paket {s.durasiBulan} Bulan?
                </div>
                {s.biayaDaftarRiil > 0 && (
                  <div style={styles.amortRow('#f0fdf4')}>
                    <span><b>BIAYA PENDAFTARAN 1×</b> (100% pendapatan langsung bulan ini — tidak dibagi)</span>
                    <b>{rp(s.biayaDaftarRiil)}</b>
                  </div>
                )}
                <div style={styles.amortRow('#dcfce7')}>
                  <span><b>PAKET SPP MURNI DITERIMA</b> ({s.metodeBayar})</span>
                  <b>{rp(s.amortisasi.total)}</b>
                </div>
                <div style={styles.amortRow('#eff6ff')}>
                  <span><b>OMZET SPP DIAKUI</b> bulan ini (hak {s.amortisasi.bulanTerpakai} bulan pertama)</span>
                  <b>{rp(s.amortisasi.sudahJadiHak)}</b>
                </div>
                <div style={styles.amortRow('#fffbeb')}>
                  <span><b>DANA TITIPAN / KERAMAT</b> (cair {rp(s.amortisasi.hakPerBulan)}/bln, s.d. {s.tanggalSelesai})</span>
                  <b style={{ color: '#b45309' }}>{rp(s.amortisasi.masihTitipan)}</b>
                </div>
              </div>

              {/* Kwitansi */}
              <div style={styles.kwitansiBox}>
                <Receipt size={18} color="#7c3aed" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#5b21b6' }}>
                    Kwitansi Resmi {s.noKwitansi}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#64748b' }}>
                    {rp(s.totalTagihan)} via {s.metodeBayar}{s.refTransfer ? ` • ref: ${s.refTransfer}` : ''} — berlogo &amp; bernomor, sah sebagai bukti bayar.
                  </div>
                </div>
                <button
                  onClick={() => cetakKwitansi({
                    nomor: s.noKwitansi, tanggal: s.tanggal,
                    diterimaDari: s.nama, studentId: s.studentId,
                    jumlah: s.totalTagihan,
                    keperluan: `Pendaftaran Baru ${s.detailProgram} - PAKET ${s.durasiBulan} BULAN (s.d. ${s.tanggalSelesai})${s.biayaDaftarRiil > 0 ? ` [termasuk Biaya Daftar 1x ${rp(s.biayaDaftarRiil)}]` : ''}`,
                    metode: s.metodeBayar, refTransfer: s.refTransfer,
                  })}
                  style={styles.btnCetakSukses}
                >
                  <Printer size={14} /> Cetak Kwitansi
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={styles.amortBox}>
                <div style={{ fontSize: 11, fontWeight: 900, color: '#92400e', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  📋 Jalur Cicilan — Kartu Segitiga Verifikasi Siap Dicetak!
                </div>
                {s.biayaDaftarRiil > 0 && (
                  <div style={styles.amortRow('#dcfce7')}>
                    <span>✅ <b>Biaya Pendaftaran 1×</b> (Lunas via {s.metodeBiayaDaftar} • {s.noKwitansi})</span>
                    <b>{rp(s.biayaDaftarRiil)}</b>
                  </div>
                )}
                <div style={styles.amortRow('#fffbeb')}>
                  <span>Sisa Paket SPP Murni (dicicil {s.tenor}×)</span><b>{rp(s.totalPaketMurni ?? s.totalTagihan)}</b>
                </div>
                <div style={styles.amortRow('#f8fafc')}>
                  <span>No. Kartu Cicilan Resmi</span><b style={{ fontFamily: 'monospace', color: '#5b21b6' }}>{s.noKartuCicilan || '-'}</b>
                </div>
              </div>

              {/* Cetak Kartu Cicilan 1/2 A4 Rangkap 2 (Orang Tua + Arsip Admin) */}
              <div style={{ ...styles.kwitansiBox, background: '#f5f3ff', borderColor: '#c4b5fd', marginBottom: 10 }}>
                <CreditCard size={18} color="#6d28d9" />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#4c1d95' }}>
                    🪪 Kartu Cicilan ½ A4 Rangkap 2 ({s.noKartuCicilan})
                  </div>
                  <div style={{ fontSize: 10.5, color: '#64748b' }}>
                    1 lembar A4 = 50% Atas (Orang Tua) + 50% Bawah (Arsip Kliping Admin). Potong di garis tengah!
                  </div>
                </div>
                <button
                  onClick={() => {
                    const html = htmlKartuCicilanRangkapDua({
                      noKartu: s.noKartuCicilan,
                      namaSiswa: s.nama,
                      studentId: s.studentId,
                      program: s.detailProgram,
                      kelas: s.kelas,
                      durasiBulan: s.durasiBulan,
                      tanggalMulai: s.tanggalMulai,
                      tanggalSelesai: s.tanggalSelesai,
                      totalTagihanPaket: s.totalPaketMurni ?? s.totalTagihan,
                      biayaPendaftaranLunas: s.biayaDaftarRiil || 0,
                      tenor: s.tenor,
                      detailCicilan: s.installments || [],
                      riwayatBayar: [],
                      tanggalCetak: s.tanggal,
                      isSalinan: false,
                    });
                    cetakLewatIframe(html, `Kartu Cicilan ${s.noKartuCicilan} - ${s.nama}`, { kertas: KERTAS_KWITANSI });
                  }}
                  style={{ ...styles.btnCetakSukses, background: '#6d28d9' }}
                >
                  <Printer size={14} /> Cetak Kartu Cicilan (A4)
                </button>
              </div>

              {s.biayaDaftarRiil > 0 && s.noKwitansi && (
                <div style={styles.kwitansiBox}>
                  <Receipt size={18} color="#059669" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#065f46' }}>
                      Kwitansi Biaya Pendaftaran {s.noKwitansi}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#64748b' }}>
                      {rp(s.biayaDaftarRiil)} via {s.metodeBiayaDaftar} (1× lunas di awal, terpisah dari cicilan SPP).
                    </div>
                  </div>
                  <button
                    onClick={() => cetakKwitansi({
                      nomor: s.noKwitansi, tanggal: s.tanggal,
                      diterimaDari: s.nama, studentId: s.studentId,
                      jumlah: s.biayaDaftarRiil,
                      keperluan: `Biaya Pendaftaran 1x ${s.detailProgram} (Terpisah dari Cicilan SPP)`,
                      metode: s.metodeBiayaDaftar, refTransfer: s.metodeBiayaDaftar === 'Transfer' ? s.refTransfer : '',
                    })}
                    style={styles.btnCetakSukses}
                  >
                    <Printer size={14} /> Kwitansi Daftar
                  </button>
                </div>
              )}
            </>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
            <button onClick={resetFormBersih} style={styles.btnSuksesLagi}>
              <User size={15} /> Daftar Siswa Lagi
            </button>
            {s.studentDocId && (
              <button onClick={() => navigate(`/admin/students/finance/${s.studentDocId}`)} style={styles.btnSuksesKeuangan}>
                <CreditCard size={15} /> Buka Keuangan Siswa
              </button>
            )}
            <button onClick={() => navigate('/admin/students')} style={styles.btnSuksesDaftar}>
              Ke Daftar Siswa <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div style={styles.wrapper}>
      <SidebarAdmin />
      <div style={styles.mainContent(isMobile)}>
        {alertMsg && <div style={styles.toast}>{alertMsg}</div>}
        {/* 🔥 PANEL SUKSES PENDAFTARAN (rincian amortisasi + kwitansi) */}
        {suksesDaftar && renderSukses()}
        <div style={styles.header(isMobile)}>
          <button onClick={() => navigate('/admin/students')} style={styles.backBtn}><ArrowLeft size={16} /> Kembali</button>
          <h2 style={styles.pageTitle(isMobile)}><Sparkles size={20} color="#3b82f6" /> Pendaftaran Siswa Baru</h2>
        </div>
        <div style={styles.stepIndicator(isMobile)}>
          {stepLabels.map((label, idx) => (
            <div key={idx} style={styles.stepItem}>
              <div style={styles.stepCircle(idx + 1 === step, idx + 1 < step)}>
                {idx + 1 < step ? <CheckCircle size={16} /> : idx + 1}
              </div>
              <span style={styles.stepLabel(idx + 1 === step)}>{label}</span>
              {idx < totalSteps - 1 && <div style={styles.stepLine} />}
            </div>
          ))}
        </div>
        <div style={styles.card}>
          {step === 1 && renderStep1()}
          {step === 2 && renderStep2()}
          {step === 3 && renderStep3()}
          <div style={styles.navButtons}>
            {step > 1 && (
              <button onClick={() => setStep(step - 1)} style={styles.btnPrev}><ChevronLeft size={16} /> Sebelumnya</button>
            )}
            {step < totalSteps ? (
              <button onClick={handleNext} style={styles.btnNext}>Selanjutnya <ChevronRight size={16} /></button>
            ) : (
              <button onClick={handleSubmit} style={styles.btnSave} disabled={loading}>
                {loading ? '⏳ Menyimpan...' : <><Save size={16} /> Simpan & Selesai</>}
              </button>
            )}
          </div>
        </div>
      </div>
      <style>{`@keyframes toastIn { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }`}</style>
    </div>
  );
};

const styles = {
  wrapper: { display: 'flex', background: '#f8fafc', minHeight: '100vh' },
  mainContent: (m) => ({ marginLeft: m ? '0' : '250px', padding: m ? '15px' : '30px', width: '100%', boxSizing: 'border-box', transition: '0.3s' }),
  toast: { position: 'fixed', top: 20, right: 20, zIndex: 9999, background: '#1e293b', color: 'white', padding: '14px 24px', borderRadius: 12, fontWeight: 'bold', fontSize: 14, boxShadow: '0 10px 30px rgba(0,0,0,0.2)', animation: 'toastIn 0.3s ease' },
  header: (_m) => ({ display: 'flex', alignItems: 'center', gap: 15, marginBottom: 20, flexWrap: 'wrap' }),
  backBtn: { background: 'white', border: '1px solid #e2e8f0', padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, color: '#64748b' },
  pageTitle: (m) => ({ margin: 0, color: '#1e293b', fontSize: m ? 18 : 22, display: 'flex', alignItems: 'center', gap: 8 }),
  stepIndicator: (_m) => ({ display: 'flex', justifyContent: 'center', marginBottom: 20, gap: 0 }),
  stepItem: { display: 'flex', alignItems: 'center', flex: 1, maxWidth: 200 },
  stepCircle: (active, done) => ({ width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 'bold', background: done ? '#10b981' : active ? '#3b82f6' : '#e2e8f0', color: done || active ? 'white' : '#94a3b8', flexShrink: 0 }),
  stepLabel: (active) => ({ fontSize: 11, fontWeight: active ? 'bold' : '500', color: active ? '#1e293b' : '#94a3b8', marginLeft: 6, marginRight: 6, whiteSpace: 'nowrap' }),
  stepLine: { flex: 1, height: 2, background: '#e2e8f0', minWidth: 20 },
  card: { background: 'white', borderRadius: 16, padding: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9' },
  stepContent: { minHeight: 300 },
  sectionHeader: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, paddingBottom: 10, borderBottom: '2px solid #f1f5f9' },
  sectionTitle: { margin: 0, fontSize: 15, color: '#1e293b', fontWeight: 'bold' },
  inputGroup: { marginBottom: 14, flex: 1 },
  label: { display: 'block', fontSize: 12, fontWeight: 'bold', color: '#64748b', marginBottom: 5 },
  input: { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, boxSizing: 'border-box', background: '#f8fafc', transition: '0.2s' },
  select: { padding: '10px 8px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, boxSizing: 'border-box', background: '#f8fafc', cursor: 'pointer' },
  textarea: { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, boxSizing: 'border-box', background: '#f8fafc', resize: 'vertical', fontFamily: 'inherit' },
  row2: { display: 'flex', gap: 12, flexWrap: 'wrap' },
  tglLahirRow: { display: 'flex', gap: 6, alignItems: 'center' },
  tglPreview: { marginTop: 6, fontSize: 11, color: '#3b82f6', background: '#eff6ff', padding: '4px 10px', borderRadius: 6, display: 'inline-block' },
  tabRow: { display: 'flex', gap: 8 },
  tabBtn: (active, color = '#3b82f6') => ({ flex: 1, padding: '10px 16px', borderRadius: 10, border: active ? `2px solid ${color}` : '1px solid #e2e8f0', background: active ? '#eff6ff' : 'white', color: active ? color : '#64748b', fontWeight: active ? 'bold' : '500', fontSize: 13, cursor: 'pointer', transition: '0.2s' }),
  infoBox: { background: '#f0f9ff', padding: 14, borderRadius: 10, border: '1px solid #bae6fd', marginTop: 10 },
  infoRow: { display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 12 },
  overrideHint: {
    display: 'flex', gap: 6, fontSize: 11, color: '#5b21b6', lineHeight: 1.6,
    background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 8,
    padding: 10, marginBottom: 10,
  },
  mapelCheckGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 6, marginBottom: 16,
  },
  mapelCheckItem: (checked) => ({
    display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderRadius: 8,
    border: checked ? '2px solid #673ab7' : '1px solid #e2e8f0',
    background: checked ? '#f5f3ff' : 'white', cursor: 'pointer', fontSize: 12,
    fontWeight: checked ? 700 : 500, color: checked ? '#5b21b6' : '#475569',
  }),
  accountPreview: { marginTop: 16, background: '#fefce8', padding: 14, borderRadius: 10, border: '1px solid #fef08a' },
  accountHeader: { display: 'flex', alignItems: 'center', gap: 6, fontWeight: 'bold', fontSize: 12, color: '#854d0e', marginBottom: 8 },
  accountRow: { display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 12 },
  accountLabel: { color: '#64748b' },
  accountValue: { background: 'white', padding: '2px 8px', borderRadius: 4, fontSize: 12, fontWeight: 'bold', color: '#0f172a' },
  reviewBox: { background: '#f8fafc', padding: 16, borderRadius: 12, border: '1px solid #e2e8f0', marginBottom: 18 },
  reviewTitle: { fontSize: 13, fontWeight: 800, color: '#1e293b', marginBottom: 12 },
  reviewGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 },
  reviewLabel: { fontSize: 10, color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' },
  reviewValue: { fontSize: 13, color: '#1e293b', fontWeight: 600, marginTop: 2 },
  reviewHint: { fontSize: 10, color: '#94a3b8', marginTop: 12, marginBottom: 0, fontStyle: 'italic' },
  paymentCard: { background: '#f0fdf4', padding: 16, borderRadius: 12, border: '1px solid #bbf7d0', marginBottom: 16 },
  paymentRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', fontSize: 13 },
  paymentTotal: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0 0', marginTop: 8, borderTop: '2px solid #bbf7d0', fontSize: 16, fontWeight: 'bold', color: '#166534' },
  diskonInput: { width: 80, padding: '6px 10px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 13, textAlign: 'right' },
  tabRow3: { display: 'flex', gap: 8 },
  methodBtn: (active) => ({ flex: 1, padding: '10px', borderRadius: 10, border: active ? '2px solid #10b981' : '1px solid #e2e8f0', background: active ? '#f0fdf4' : 'white', color: active ? '#166534' : '#64748b', fontWeight: active ? 'bold' : '500', fontSize: 12, cursor: 'pointer', transition: '0.2s' }),
  cicilanBox: { background: '#f8fafc', padding: 16, borderRadius: 10, border: '1px solid #e2e8f0', marginTop: 10 },
  tenorRow: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 },
  tenorBtn: (active) => ({ padding: '8px 16px', borderRadius: 8, border: active ? '2px solid #f59e0b' : '1px solid #e2e8f0', background: active ? '#fffbeb' : 'white', color: active ? '#b45309' : '#64748b', fontWeight: active ? 'bold' : '500', fontSize: 13, cursor: 'pointer' }),
  cicilanPreview: { background: 'white', padding: 12, borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 11 },
  cicilanItem: { display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid #f1f5f9' },
  navButtons: { display: 'flex', justifyContent: 'space-between', marginTop: 24, paddingTop: 16, borderTop: '1px solid #f1f5f9', gap: 10 },
  btnPrev: { padding: '12px 20px', borderRadius: 10, border: '1px solid #e2e8f0', background: 'white', color: '#64748b', fontWeight: 'bold', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 },
  btnNext: { padding: '12px 24px', borderRadius: 10, border: 'none', background: '#3b82f6', color: 'white', fontWeight: 'bold', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' },
  btnSave: { padding: '12px 24px', borderRadius: 10, border: 'none', background: '#10b981', color: 'white', fontWeight: 'bold', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' },

  // 🔥 BARU: panel sukses pendaftaran (rincian amortisasi + kwitansi).
  suksesOverlay: { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 9000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflowY: 'auto' },
  suksesPanel: (m) => ({ background: 'white', borderRadius: 18, padding: m ? 18 : 28, maxWidth: 560, width: '100%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', maxHeight: '92vh', overflowY: 'auto' }),
  suksesIkon: { width: 62, height: 62, borderRadius: '50%', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' },
  suksesAkunBox: { background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 10, padding: '10px 12px', marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 4 },
  amortBox: { background: '#f0fdf4', border: '1.5px solid #86efac', borderRadius: 12, padding: 14, marginBottom: 12 },
  amortRow: (bg) => ({ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, background: bg, borderRadius: 8, padding: '8px 10px', marginBottom: 6, fontSize: 11.5, color: '#334155' }),
  kwitansiBox: { display: 'flex', alignItems: 'center', gap: 10, background: '#f5f3ff', border: '1.5px solid #ddd6fe', borderRadius: 12, padding: '12px 14px', flexWrap: 'wrap' },
  btnCetakSukses: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 16px', background: '#7c3aed', color: 'white', border: 'none', borderRadius: 10, cursor: 'pointer', fontWeight: 800, fontSize: 12, whiteSpace: 'nowrap' },
  btnSuksesLagi: { flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '12px 16px', background: '#10b981', color: 'white', border: 'none', borderRadius: 10, cursor: 'pointer', fontWeight: 800, fontSize: 12.5, minWidth: 150 },
  btnSuksesKeuangan: { flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '12px 16px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: 10, cursor: 'pointer', fontWeight: 800, fontSize: 12.5, minWidth: 150 },
  btnSuksesDaftar: { flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '12px 16px', background: 'white', color: '#475569', border: '1.5px solid #cbd5e1', borderRadius: 10, cursor: 'pointer', fontWeight: 800, fontSize: 12.5, minWidth: 150 }
};

export default AddStudent;