// src/pages/student/StudentDashboard.jsx
import React, { useState, useEffect, useMemo } from 'react';
import { db, auth } from '../../firebase';
import { cocokkanAksesModul, ekstrakAngkaKelas } from '../../utils/aksesKontenSiswa';
import { tanggalLokalStr } from '../../utils/waktuLokal';
import { kunciDokumenAbsensi, daftarQueryAbsensi, gabungkanDokUnik } from '../../utils/identitasAbsensi';
import { cocokTargetKelas } from '../../utils/cocokkanTargetPaket';
import { collection, query, getDocs, orderBy, doc, getDoc, setDoc, deleteDoc, serverTimestamp, where, limit } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { Html5Qrcode } from "html5-qrcode";
import { useNavigate } from 'react-router-dom';
import { RAPORT_COLLECTIONS } from '../../firebase/raportCollection';
import { ChipTargetSiswa, KartuTargetSiswa } from '../../components/BannerTargetSiswa';
import { useTargetKampusSiswa } from '../../services/targetKampusService';
import PusatAmbisGemilang from '../../components/dashboard/PusatAmbisGemilang';
import DashboardElearningSmp7 from './elearning/DashboardElearningSmp7';
import { isSiswaSmpKelas7 } from '../../data/elearningRegulerSmp7Data';
import { isSiswaSmpKelas8 } from '../../data/elearningRegulerSmp8Data';
import { isSiswaSmpKelas9 } from '../../data/elearningRegulerSmp9Data';
import { isSiswaSmaKelas10 } from '../../data/elearningRegulerSma10Data';
import StudentDigitalCard from '../../components/StudentDigitalCard';
import MaskotAstronot from '../../components/MaskotAstronot';
import { deteksiJenjangUjianAkhir } from '../../utils/jalurUjianAiConfig';
import { deteksiTingkatSiswa } from '../../utils/tingkatSiswa';
import { kurasAntreanHasilTryOut } from '../../utils/tryoutCadanganStore';
import {
  BookOpen, Calendar, ClipboardList, X, Camera, User, MapPin,
  Trophy, ArrowRight, AlertCircle, Award, Bell, Download,
  Trash2, FileQuestion, FileText, DollarSign, Sparkles, Inbox,
  Megaphone, RefreshCw, IdCard, Search, CheckCircle2, Bookmark,
  Lightbulb, MessageCircle, XCircle, Rocket, Layers,
} from 'lucide-react';
import {
  daftarBabSilabus,
  deteksiMapelJadwal,
} from '../../utils/silabusKurikulumMerdeka';
import ModalKerjakanLatihanSesi from '../../components/student/ModalKerjakanLatihanSesi';

// ============================================================
// IKON & WARNA PER TIPE NOTIFIKASI
// ============================================================
const NOTIF_META = {
  materi: { icon: <BookOpen size={16} />, color: '#3b82f6', bg: '#eff6ff', label: 'Materi Baru' },
  kuis: { icon: <FileQuestion size={16} />, color: '#8b5cf6', bg: '#f5f3ff', label: 'Kuis Baru' },
  tugas: { icon: <ClipboardList size={16} />, color: '#f59e0b', bg: '#fffbeb', label: 'Tugas Baru' },
  survei: { icon: <Sparkles size={16} />, color: '#06b6d4', bg: '#ecfeff', label: 'Survei' },
  tagihan: { icon: <DollarSign size={16} />, color: '#ef4444', bg: '#fef2f2', label: 'Tagihan' },
  hasil_kuis: { icon: <Award size={16} />, color: '#10b981', bg: '#f0fdf4', label: 'Hasil Keluar' },
  pengumuman: { icon: <Megaphone size={16} />, color: '#64748b', bg: '#f8fafc', label: 'Pengumuman' },
};

const timeAgo = (ts) => {
  if (!ts?.toDate) return '';
  const diffMs = Date.now() - ts.toDate().getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Baru saja';
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return ts.toDate().toLocaleDateString('id-ID');
};

// Sapaan berdasarkan jam
const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 4) return { text: 'Selamat malam', icon: '🌙' };
  if (h < 11) return { text: 'Selamat pagi', icon: '☀️' };
  if (h < 15) return { text: 'Selamat siang', icon: '🌤️' };
  if (h < 18) return { text: 'Selamat sore', icon: '🌇' };
  return { text: 'Selamat malam', icon: '🌙' };
};

// 🔥 formula level dari total XP (level N->N+1 butuh N*100 XP)
const hitungLevelDariXp = (xpTotal) => {
  let level = 1;
  let sisaXp = xpTotal;
  let kebutuhanLevelIni = 100;
  while (sisaXp >= kebutuhanLevelIni) {
    sisaXp -= kebutuhanLevelIni;
    level += 1;
    kebutuhanLevelIni = level * 100;
  }
  return { level, xpProgress: sisaXp, xpKebutuhan: kebutuhanLevelIni };
};

// Skeleton loading sederhana
const SkeletonLines = ({ count = 3 }) => (
  <div>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} style={{
        height: 14, borderRadius: 6, marginBottom: 10,
        width: i === count - 1 ? '60%' : '100%',
        background: 'linear-gradient(90deg,#f1f5f9 25%,#e2e8f0 37%,#f1f5f9 63%)',
        backgroundSize: '400% 100%', animation: 'skeletonShine 1.4s ease infinite',
      }} />
    ))}
  </div>
);

// 🔥 Bagan bundar kehadiran — SVG murni, tanpa library tambahan
const AttendanceDonut = ({ hadir, izin, alpha, total }) => {
  const size = 110, stroke = 14, radius = (size - stroke) / 2, circumference = 2 * Math.PI * radius;
  if (total === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '20px 0', color: '#94a3b8', fontSize: 12 }}>
        📭 Belum ada data kehadiran
      </div>
    );
  }
  const segments = [
    { value: hadir, color: '#10b981' },
    { value: izin, color: '#f59e0b' },
    { value: alpha, color: '#ef4444' },
  ];
  let offsetAcc = 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
          {segments.map((seg, i) => {
            if (seg.value === 0) return null;
            const segLen = (seg.value / total) * circumference;
            const dash = `${segLen} ${circumference - segLen}`;
            const dashoffset = -offsetAcc;
            offsetAcc += segLen;
            return (
              <circle
                key={i} cx={size / 2} cy={size / 2} r={radius} fill="none"
                stroke={seg.color} strokeWidth={stroke} strokeDasharray={dash}
                strokeDashoffset={dashoffset} strokeLinecap="round"
                style={{ transition: 'stroke-dasharray 0.5s ease' }}
              />
            );
          })}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: 22, fontWeight: 900, color: '#1e293b' }}>{total > 0 ? Math.round((hadir / total) * 100) : 0}%</span>
          <span style={{ fontSize: 9, color: '#94a3b8', fontWeight: 700 }}>HADIR</span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} /> Hadir: <b>{hadir}</b>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} /> Izin/Sakit: <b>{izin}</b>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} /> Alpha: <b>{alpha}</b>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// 🔥 CEK AKSES MAPEL (paket 1 mapel / 2 mapel / paket lengkap)
// Satu-satunya sumber akses = field `enrolledSubjects` (isi KODE
// mapel, mis. "MAPEL-004") yang diisi admin lewat Edit Siswa.
// KOSONG = BLOKIR (kecuali konten "Umum"). Pencocokan lewat kode
// (bukan nama) karena kode tidak pernah typo/beda ejaan.
// ============================================================
// v1.5.5: definisi lokal DIPENSIUNKAN — satu sumber di utils/aksesKontenSiswa
// (cocokkanAksesModul). Catatan: versi lokal halaman ini dulu lebih longgar
// (tanpa pencocokan nama); sumber bersama melestarikan kelongsgaran itu HANYA
// untuk modul tanpa kode, dan menambah fallback kanonik strict pasca-migrasi.
const hasSubjectAccess = cocokkanAksesModul;

const StudentDashboard = () => {
  const navigate = useNavigate();
  const [windowWidth, setWindowWidth] = useState(window.innerWidth);
  const [studentName, setStudentName] = useState(() => localStorage.getItem('studentName') || 'Siswa');
  // 🔥 (2026-10-10, lint CI): tiga nilai ini dulu disalin dari localStorage
  // di dalam effect mount -- setState sinkron di effect melanggar rule
  // react-hooks/set-state-in-effect dan membuang satu render. Initializer
  // lazy membaca nilai yang sama pada mount, hasil akhirnya identik.
  const isLoggedInAwal = localStorage.getItem('isSiswaLoggedIn') === 'true';
  const [studentId, setStudentId] = useState(() => (isLoggedInAwal ? localStorage.getItem('studentId') : null));
  const { target: targetKampusAmbis } = useTargetKampusSiswa(studentId);
  const [studentDocId, setStudentDocId] = useState(() => (isLoggedInAwal ? localStorage.getItem('studentDocId') : null)); // docId Firestore asli (beda dari NIS)
  const [studentProfile, setStudentProfile] = useState(null);
  const [studentKelas, setStudentKelas] = useState(() => localStorage.getItem('studentKelas') || '');
  const [studentProgram, setStudentProgram] = useState(() => localStorage.getItem('studentProgram') || 'Reguler');
  const [studentNim, setStudentNim] = useState(() => localStorage.getItem('studentNim') || '');
  const [todaySchedules, setTodaySchedules] = useState([]);
  const [todayAttendanceMap, setTodayAttendanceMap] = useState({});
  const [modalSilabus, setModalSilabus] = useState(null);
  const [jadwalPengerjaanLatihan, setJadwalPengerjaanLatihan] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [raportSummary, setRaportSummary] = useState(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [teksCariMateri, setTeksCariMateri] = useState('');
  const [authReady, setAuthReady] = useState(() => isLoggedInAwal && !!localStorage.getItem('studentId'));
  const [authError, setAuthError] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [progresXp, setProgresXp] = useState(0);
  const [progresStreak, setProgresStreak] = useState(0);
  const attendanceRef = React.useRef(null);
  const [wajibSurveys, setWajibSurveys] = useState([]);
  const [attendanceSummary, setAttendanceSummary] = useState({ hadir: 0, izin: 0, alpha: 0, total: 0 });
  const [optionalSurveys, setOptionalSurveys] = useState([]);
  const [dismissedSurveyIds, setDismissedSurveyIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dismissedSurveys') || '[]'); }
    catch { return []; }
  });

  const getSmartDateString = (dateObj) => {
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  };

  // 🔥 Akses modul: modul target siswa tertentu = keputusan guru menang;
  // selain itu harus LOLOS:
  // 1. Jenjang cocok (SMP tidak boleh kejatuhan modul SMA/SD)
  // 2. Kelas cocok (toleran dan anti-nyasar kelas 7 ke kelas 9)
  // 3. Rombel/Kelompok cocok (jika modul ditargetkan ke rombel tertentu seperti 9B, siswa 9A tidak terkena)
  // 4. Mapel terdaftar (enrolledSubjects)
  const checkStudentAccess = (modul, studentId, studentKelas, studentProgram, studentEnrolledSubjects) => {
    if (modul.sendToSpecificStudents) {
      const studentIds = modul.studentIds || [];
      const selectedStudentIds = (modul.selectedStudents || []).map(s => s.studentId || s.id);
      const allTargetIds = [...studentIds, ...selectedStudentIds];
      return allTargetIds.includes(studentId) || allTargetIds.includes(studentNim) || (studentDocId && allTargetIds.includes(studentDocId));
    }

    const kelasClean = String(studentKelas || studentProfile?.kelasSekolah || '').toUpperCase();
    const jenjangSiswa = kelasClean.includes('SMP') ? 'SMP' : (kelasClean.includes('SMA') || kelasClean.includes('SMK') ? 'SMA' : (kelasClean.includes('SD') ? 'SD' : ''));
    const angkaSiswa = ekstrakAngkaKelas(kelasClean);

    const judulModul = String(modul.title || modul.judul || '').toUpperCase();
    const targetJenjangModul = String(modul.targetJenjang || modul.jenjang || '').toUpperCase();

    // 🔒 Cegah kebocoran jenjang: modul SMA (TKA/UTBK/SNBT) tidak boleh tampil di SMP/SD
    if (jenjangSiswa && jenjangSiswa !== 'SMA') {
      if (targetJenjangModul.includes('SMA') || targetJenjangModul.includes('SMK')) return false;
      if (/\b(TKA SMA|UTBK|SNBT|SMA|SMK)\b/i.test(judulModul)) return false;
    }
    // Cegah modul SD bocor ke SMP/SMA
    if (jenjangSiswa && jenjangSiswa !== 'SD') {
      if (targetJenjangModul.includes('SD')) return false;
      if (/\b(SD|MI|SEKOLAH DASAR)\b/i.test(judulModul) && !judulModul.includes('SMP')) return false;
    }

    // 🔒 Filter kelas: jika modul berlabel "Semua" tapi judulnya spesifik kelas lain (contoh: "Kelas 7" untuk siswa kelas 9)
    const targetKelas = modul.targetKelas || 'Semua';
    if (targetKelas === 'Semua') {
      const matchAngkaJudul = judulModul.match(/\b(?:KELAS|KLS|GRADE)\s*(\d{1,2})\b/i);
      if (matchAngkaJudul && angkaSiswa && matchAngkaJudul[1] !== angkaSiswa) {
        return false;
      }
    } else {
      const cocokKelas = cocokTargetKelas(targetKelas, studentProfile || { kelasSekolah: studentKelas });
      if (!cocokKelas) return false;
    }

    // 🔒 Filter rombel spesifik (misal targetRombel: 9B atau targetJadwalId tidak cocok)
    const targetRombel = String(modul.targetRombel || '').trim().toUpperCase();
    if (targetRombel) {
      const rombelSiswa = todaySchedules.map(s => String(s.title || '').toUpperCase()).join(' ');
      if (!rombelSiswa.includes(targetRombel)) return false;
    }
    if (modul.targetJadwalId && todaySchedules.length > 0) {
      const adaDiJadwal = todaySchedules.some(sch => sch.id === modul.targetJadwalId);
      if (!adaDiJadwal) return false;
    }

    // 🔒 Filter rombel paralel di judul (contoh: kuis memuat "9B" sementara jadwal siswa "9A")
    const rombelDiJudul = judulModul.match(/\b(9[A-Z]|8[A-Z]|7[A-Z]|10[A-Z]|11[A-Z]|12[A-Z])\b/);
    if (rombelDiJudul && todaySchedules.length > 0) {
      const rombelTarget = rombelDiJudul[1];
      const adaDiJadwalSiswa = todaySchedules.some(sch => String(sch.title || '').toUpperCase().includes(rombelTarget));
      if (!adaDiJadwalSiswa) {
        const angkaRombel = rombelTarget.replace(/\D/g, '');
        const jadwalSiswaAngkaSama = todaySchedules.some(sch => {
          const t = String(sch.title || '').toUpperCase();
          return t.includes(angkaRombel) && !t.includes(rombelTarget);
        });
        if (jadwalSiswaAngkaSama) return false;
      }
    }

    return hasSubjectAccess(studentEnrolledSubjects, modul.subject || '', modul.kodeMapel || '');
  };

  useEffect(() => {
    const h = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);

  // 🔥 XP & streak dari `siswa_progress` + status streak ala Duolingo
  const [statusStreak, setStatusStreak] = useState('belum-pernah'); // 'belum-pernah' | 'berakhir' | 'berisiko' | 'aman'
  useEffect(() => {
    if (!studentId) return;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'siswa_progress', studentId));
        if (snap.exists()) {
          const d = snap.data();
          setProgresXp(Number(d.xp) || 0);
          const hariIniStr = new Date().toISOString().slice(0, 10);
          const lastActiveDateStr = d.lastActiveDate || null;
          const rawStreak = Number(d.streak) || 0;
          const target = d.targetHarian || 10;
          const soalHariIni = d.soalHariIniTanggal === hariIniStr ? (d.soalHariIniCount || 0) : 0;
          if (!lastActiveDateStr) {
            setProgresStreak(0);
            setStatusStreak('belum-pernah');
          } else {
            const selisihHari = Math.round((new Date(hariIniStr).getTime() - new Date(lastActiveDateStr).getTime()) / (1000 * 60 * 60 * 24));
            if (selisihHari > 1 || rawStreak <= 0) {
              setProgresStreak(0);
              setStatusStreak(rawStreak === 0 && selisihHari <= 1 ? 'berisiko' : 'berakhir');
            } else {
              setProgresStreak(rawStreak);
              setStatusStreak(soalHariIni < target ? 'berisiko' : 'aman');
            }
          }
        }
      } catch (e) {
        console.error('Gagal ambil progres XP/streak:', e);
      }
    })();
  }, [studentId]);

  const isMobile = windowWidth <= 768;
  const greeting = getGreeting();

  const infoTingkatSiswa = useMemo(() => {
    const kJenjang = studentProfile?.kelas || studentProfile?.kelasSekolah || studentKelas || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') || localStorage.getItem('studentKelas') : '');
    const jJenjang = studentProfile?.jenjang || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') : '');
    return deteksiTingkatSiswa({ ...studentProfile, kelas: kJenjang, kelasSekolah: kJenjang, jenjang: jJenjang });
  }, [studentProfile, studentKelas]);

  useEffect(() => {
    const storedId = localStorage.getItem('studentId');
    const storedName = localStorage.getItem('studentName');
    const isLoggedIn = localStorage.getItem('isSiswaLoggedIn') === 'true';
    if (isLoggedIn && storedId) {
      // State sudah benar dari initializer lazy di atas; effect cukup tidak
      // memasang listener auth (perilaku lama dipertahankan persis).
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setStudentName(storedName || user.email || "Siswa");
        setStudentId(storedId || user.uid);
        localStorage.setItem('isSiswaLoggedIn', 'true');
        localStorage.setItem('studentId', storedId || user.uid);
        setAuthReady(true);
      } else {
        setAuthError(true);
        setDataLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !studentId) return;
    const fetchData = async () => {
      try {
        const todayStr = getSmartDateString(new Date());
        const periode = new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0');

        // Tentukan docId Firestore yang BENAR sebelum fetch
        let resolvedDocId = studentDocId;
        if (!resolvedDocId) {
          const found = await getDocs(
            query(collection(db, "students"), where("studentId", "==", studentId), limit(1))
          ).catch(() => null);
          if (found && !found.empty) {
            resolvedDocId = found.docs[0].id;
            setStudentDocId(resolvedDocId);
            localStorage.setItem('studentDocId', resolvedDocId);
          } else {
            resolvedDocId = studentId;
          }
        }

        const sSnap = await getDoc(doc(db, "students", resolvedDocId)).catch(() => null);
        let kelasVal = studentKelas, programVal = studentProgram, nimVal = studentNim || studentId;
        let enrolledSubjectsVal = null;
        let realName = studentName;
        if (sSnap?.exists()) {
          const data = sSnap.data();
          setStudentProfile(data);
          const fotoVal = data.fotoUrl || data.photoUrl || data.foto || data.avatarUrl || '';
          if (fotoVal) {
            localStorage.setItem('studentFotoUrl', fotoVal);
          }
          kelasVal = data.kelasSekolah || '';
          programVal = data.kategori || 'Reguler';
          nimVal = data.studentId || data.id || studentId;
          realName = data.nama || data.studentName || studentName;
          enrolledSubjectsVal = Array.isArray(data.enrolledSubjects) ? data.enrolledSubjects : [];
          setStudentName(realName);
          localStorage.setItem('studentName', realName);
          setStudentKelas(kelasVal);
          setStudentProgram(programVal);
          setStudentNim(nimVal);
          localStorage.setItem('studentKelas', kelasVal);
          localStorage.setItem('studentProgram', programVal);
          localStorage.setItem('studentNim', nimVal);
          try {
            if (enrolledSubjectsVal) localStorage.setItem('studentEnrolledSubjects', JSON.stringify(enrolledSubjectsVal));
            else localStorage.removeItem('studentEnrolledSubjects');
          } catch { /* localStorage penuh/gak tersedia -- gak fatal */ }
        }

        // Siapkan query absensi komprehensif lintas 4 skema identitas
        const queryDaftar = daftarQueryAbsensi({
          studentId: nimVal || studentId,
          docId: resolvedDocId,
          nama: realName,
        });
        if (studentId && studentId !== nimVal && studentId !== resolvedDocId) {
          queryDaftar.push({ field: 'studentId', nilai: studentId });
        }
        if (studentName && studentName !== realName) {
          queryDaftar.push({ field: 'studentName', nilai: studentName });
          queryDaftar.push({ field: 'namaSiswa', nilai: studentName });
        }

        // Kuras antrean hasil tryout cadangan bila ada (0 read/write Firestore bila kosong)
        kurasAntreanHasilTryOut(db).catch(() => null);

        // HEMAT KUOTA FIRESTORE (TryOut Akbar & harian):
        // Cache jadwal hari ini, 60 modul terbaru (dulu 200!), dan 15 survei aktif selama
        // 15 menit di sessionStorage agar siswa yang bolak-balik Dashboard <-> TryOut
        // tidak memicu ratusan read ulang.
        const KEY_DASH_CACHE = `gemilang_dash_shared_v1_${todayStr}`;
        let cachedShared = null;
        try {
          const rawC = sessionStorage.getItem(KEY_DASH_CACHE);
          if (rawC) {
            const parsedC = JSON.parse(rawC);
            if (Date.now() - Number(parsedC?.t || 0) < 15 * 60 * 1000) {
              cachedShared = parsedC;
            }
          }
        } catch {}

        const [
          schedDocsRaw, modulDocsRaw, raportSnap, notifSnap, surveyDocsRaw,
          ...attSnaps
        ] = await Promise.all([
          cachedShared
            ? Promise.resolve(cachedShared.sched)
            : getDocs(query(collection(db, "jadwal_bimbel"), where("dateStr", "==", todayStr)))
                .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
                .catch(() => []),
          cachedShared
            ? Promise.resolve(cachedShared.modul)
            : getDocs(query(collection(db, "bimbel_modul"), orderBy("updatedAt", "desc"), limit(60)))
                .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
                .catch(() => []),
          getDocs(query(collection(db, RAPORT_COLLECTIONS.FINAL), where("studentId", "==", studentId), where("periode", "==", periode), limit(1))).catch(() => ({ docs: [] })),
          getDocs(query(collection(db, "notifications"), where("recipientId", "==", nimVal), limit(25))).catch(() => ({ docs: [] })),
          cachedShared
            ? Promise.resolve(cachedShared.surveys)
            : getDocs(query(collection(db, "surveys"), where("status", "==", "aktif"), limit(15)))
                .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })))
                .catch(() => []),
          ...queryDaftar.map(q => getDocs(query(collection(db, "attendance"), where(q.field, "==", q.nilai))).catch(() => ({ docs: [] }))),
        ]);

        if (!cachedShared) {
          try {
            sessionStorage.setItem(KEY_DASH_CACHE, JSON.stringify({
              t: Date.now(),
              sched: schedDocsRaw,
              modul: modulDocsRaw,
              surveys: surveyDocsRaw,
            }));
          } catch {}
        }

        // Hanya query survey_responses jika MEMANG ada survei aktif (hemat 4 query per siswa!)
        const activeSurveys = Array.isArray(surveyDocsRaw) ? surveyDocsRaw : [];
        let respSnaps = [];
        if (activeSurveys.length > 0) {
          respSnaps = await Promise.all([
            getDocs(query(collection(db, "survey_responses"), where("userId", "==", nimVal))).catch(() => ({ docs: [] })),
            getDocs(query(collection(db, "survey_responses"), where("studentId", "==", nimVal))).catch(() => ({ docs: [] })),
            getDocs(query(collection(db, "survey_responses"), where("respondentId", "==", nimVal))).catch(() => ({ docs: [] })),
            getDocs(query(collection(db, "survey_responses"), where("nim", "==", nimVal))).catch(() => ({ docs: [] })),
          ]);
        }

        const attList = gabungkanDokUnik(attSnaps.map(s => s.docs));

        const fetchedSchedules = (Array.isArray(schedDocsRaw) ? schedDocsRaw : [])
          .filter(sch => {
            const matchSiswa = (arr) => Array.isArray(arr) && arr.some(s => 
              s === studentId || s?.id === studentId || s?.studentId === studentId ||
              s === resolvedDocId || s?.id === resolvedDocId ||
              s === nimVal || s?.studentId === nimVal ||
              (s?.nama && realName && s.nama.trim().toLowerCase() === realName.trim().toLowerCase())
            );
            if (matchSiswa(sch.students)) return true;
            if (matchSiswa(sch.siswa)) return true;
            if (Array.isArray(sch.studentIds) && (
              sch.studentIds.includes(studentId) ||
              sch.studentIds.includes(nimVal) ||
              (resolvedDocId && sch.studentIds.includes(resolvedDocId))
            )) return true;
            const kls = sch.targetKelas || sch.kelas || sch.grade;
            if (kls && studentKelas && (
              String(kls).trim().toLowerCase() === String(studentKelas).trim().toLowerCase() ||
              String(studentKelas).includes(String(kls)) ||
              String(kls).includes(String(studentKelas))
            )) return true;
            return false;
          })
          .sort((a, b) => (a.start || '').localeCompare(b.start || ''))
          .slice(0, 5);
        setTodaySchedules(fetchedSchedules);

        // Ambil dokumen deterministik absensi hari ini jika belum terambil di query
        const tglHariIni = tanggalLokalStr();
        for (const sch of fetchedSchedules) {
          const kunciCek = [
            resolvedDocId && kunciDokumenAbsensi(resolvedDocId, tglHariIni, sch.id),
            studentId && kunciDokumenAbsensi(studentId, tglHariIni, sch.id),
            nimVal && kunciDokumenAbsensi(nimVal, tglHariIni, sch.id),
          ].filter(Boolean);
          for (const k of kunciCek) {
            if (!attList.some(a => a.id === k)) {
              try {
                const dSnap = await getDoc(doc(db, "attendance", k));
                if (dSnap?.exists()) {
                  attList.push({ id: dSnap.id, ...dSnap.data() });
                }
              } catch { /* abaikan jika dokumen tidak ada */ }
            }
          }
        }

        // Ringkasan kehadiran KHUSUS BULAN BERJALAN (YYYY-MM) & deduplikasi sesi sama
        const bulanIniPrefix = tglHariIni.slice(0, 7);
        const attBulanIniUnik = [];
        const seenAttKeys = new Set();
        attList.forEach((a) => {
          const tglStr = String(a.tanggal || a.date || '').slice(0, 10);
          if (!tglStr.startsWith(bulanIniPrefix)) return;
          const sesiKey = `${tglStr}__${a.scheduleId || a.jadwalId || a.mapel || a.id}`;
          if (seenAttKeys.has(sesiKey)) return;
          seenAttKeys.add(sesiKey);
          attBulanIniUnik.push(a);
        });

        setAttendanceSummary({
          hadir: attBulanIniUnik.filter(a => a.status === 'Hadir').length,
          izin: attBulanIniUnik.filter(a => a.status === 'Izin' || a.status === 'Sakit').length,
          alpha: attBulanIniUnik.filter(a => a.status === 'Alpha').length,
          total: attBulanIniUnik.length,
        });

        // Petakan log absensi & pemantauan sesi hari ini ke jadwal
        const attHariIni = {};
        attList.filter(a => (a.date === tglHariIni || a.tanggal === tglHariIni || a.date === todayStr || a.tanggal === todayStr)).forEach(a => {
          const sId = a.scheduleId || a.jadwalId;
          if (sId) attHariIni[sId] = a;
        });
        fetchedSchedules.forEach(sch => {
          if (!attHariIni[sch.id]) {
            const match = attList.find(a => 
              (a.date === tglHariIni || a.tanggal === tglHariIni || a.date === todayStr || a.tanggal === todayStr) &&
              (a.mapel === sch.title || a.mapel === sch.mapelName || a.scheduleId === sch.id || a.jadwalId === sch.id)
            );
            if (match) attHariIni[sch.id] = match;
          }
        });
        setTodayAttendanceMap(attHariIni);

        const rawModulsData = Array.isArray(modulDocsRaw) ? modulDocsRaw : [];
        const rawModulById = new Map(rawModulsData.map((m) => [m.id, m]));
        const embeddedQuizIds = new Set();
        rawModulsData.forEach(m => {
          (m.blocks || []).forEach(b => {
            if (b.type === 'quiz' && b.quizId) embeddedQuizIds.add(b.quizId);
          });
        });
        const allModulsData = rawModulsData.filter(m => !embeddedQuizIds.has(m.id) && !m.parentModulId);
        const nowTsForFilter = new Date();
        const accessibleModuls = allModulsData.filter(modul => {
          if (modul.status === 'arsip') return false;
          return checkStudentAccess(modul, studentId, kelasVal, programVal, enrolledSubjectsVal);
        }).map(modul => {
          const isUpcoming = modul.status === 'terjadwal' && modul.tanggalMulai && new Date(modul.tanggalMulai) > nowTsForFilter;
          return { ...modul, __isUpcoming: isUpcoming };
        });

        // Kuis model baru (blok 'quiz' + quizId) -- cek di rawModulById dulu sebelum getDoc ke Firestore!
        const quizIdsToCheck = new Set();
        accessibleModuls.forEach(m => {
          (m.blocks || []).forEach(b => {
            if (b.type === 'quiz' && b.quizId) quizIdsToCheck.add(b.quizId);
          });
        });
        const quizDeadlineMap = {};
        const quizIdsPerluFetch = [];
        quizIdsToCheck.forEach((qid) => {
          const lokal = rawModulById.get(qid);
          if (lokal) {
            quizDeadlineMap[qid] = {
              useSchedule: lokal.useSchedule || false,
              quizCloseDate: lokal.quizCloseDate || null,
            };
          } else {
            quizIdsPerluFetch.push(qid);
          }
        });
        if (quizIdsPerluFetch.length > 0) {
          const quizSnaps = await Promise.all(
            quizIdsPerluFetch.slice(0, 15).map(id => getDoc(doc(db, "bimbel_modul", id)).catch(() => null))
          );
          quizSnaps.forEach(snap => {
            if (snap?.exists()) {
              const d = snap.data();
              quizDeadlineMap[snap.id] = {
                useSchedule: d.useSchedule || false,
                quizCloseDate: d.quizCloseDate || null,
              };
            }
          });
        }

        // Deadline paling dekat dari semua blok tugas & kuis dalam modul
        const getEarliestDeadline = (m) => {
          const deadlines = [];
          (m.blocks || []).forEach(b => {
            if (b.type === 'assignment' && b.endTime) {
              const t = new Date(b.endTime);
              if (!isNaN(t)) deadlines.push(t);
            }
            if (b.type === 'quiz' && b.quizId) {
              const qd = quizDeadlineMap[b.quizId];
              if (qd?.useSchedule && qd.quizCloseDate) {
                const t = new Date(qd.quizCloseDate);
                if (!isNaN(t)) deadlines.push(t);
              }
            }
          });
          if ((m.quizData || []).length > 0 && m.useSchedule && m.quizCloseDate) {
            const t = new Date(m.quizCloseDate);
            if (!isNaN(t)) deadlines.push(t);
          }
          return deadlines.length ? deadlines.reduce((a, b) => (a < b ? a : b)) : null;
        };

        const nowTs = new Date();
        // Modul yang sudah dikerjakan -> tidak menumpuk di widget
        const modulSudahDikerjakan = new Set();
        if (studentNim) {
          try {
            const [snapKuis, snapTugas] = await Promise.all([
              getDocs(query(collection(db, 'jawaban_kuis'), where('studentNim', '==', studentNim))),
              getDocs(query(collection(db, 'jawaban_tugas'), where('studentNim', '==', studentNim))),
            ]);
            snapKuis.forEach((d) => { if (d.data().modulId) modulSudahDikerjakan.add(d.data().modulId); });
            snapTugas.forEach((d) => { if (d.data().modulId) modulSudahDikerjakan.add(d.data().modulId); });
          } catch (e) {
            console.error('Gagal cek status pengerjaan tugas/kuis:', e);
          }
        }

        // Masa tenggang 3 hari: deadline baru lewat masih tampil (merah)
        const MASA_TENGGANG_HARI = 3;
        const batasTenggangMs = MASA_TENGGANG_HARI * 24 * 60 * 60 * 1000;
        const fetchedTasks = accessibleModuls
          .filter(m => {
            if (modulSudahDikerjakan.has(m.id)) return false;
            const hasQuiz = (m.quizData || []).length > 0 || (m.blocks || []).some(b => b.type === 'quiz' && b.quizId);
            const hasAssignment = (m.blocks || []).some(b => b.type === 'assignment');
            return hasQuiz || hasAssignment;
          })
          .map(m => ({ ...m, __deadline: m.__isUpcoming ? null : getEarliestDeadline(m) }))
          .map(m => ({ ...m, __terlewat: !!(m.__deadline && m.__deadline < nowTs) }))
          .filter(m => !m.__deadline || (nowTs - m.__deadline) <= batasTenggangMs)
          .sort((a, b) => {
            if (a.__deadline && b.__deadline) return a.__deadline - b.__deadline;
            if (a.__deadline && !b.__isUpcoming) return -1;
            if (b.__deadline && !a.__isUpcoming) return 1;
            if (a.__isUpcoming && b.__isUpcoming) return new Date(a.tanggalMulai) - new Date(b.tanggalMulai);
            if (a.__isUpcoming) return a.__deadline ? -1 : 1;
            if (b.__isUpcoming) return b.__deadline ? 1 : -1;
            return 0;
          })
          .slice(0, 8);
        setTasks(fetchedTasks);

        if (!raportSnap.empty) {
          const data = raportSnap.docs[0].data();
          setRaportSummary({
            nilaiAkhir: data.nilai_akhir,
            komponenDipake: data.komponen_dipakai || [],
            periode: periode
          });
        }

        const notifList = notifSnap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setNotifications(notifList);

        const respondedIds = new Set(
          respSnaps
            .flatMap(snap => snap.docs || [])
            .map(d => d.data().surveyId)
        );
        const relevantSurveys = activeSurveys.filter(sv => {
          if (respondedIds.has(sv.id)) return false;
          if (sv.targetType === 'semua_guru') return false;
          if (sv.deadline && new Date(sv.deadline) < new Date()) return false;
          if (sv.targetType === 'jenjang') {
            return !sv.targetKelas || sv.targetKelas === 'Semua' || sv.targetKelas === kelasVal;
          }
          return true;
        });
        setWajibSurveys(relevantSurveys.filter(sv => sv.isRequired));
        setOptionalSurveys(relevantSurveys.filter(sv => !sv.isRequired));
      } catch (err) { console.error('Error:', err); }
      finally { setDataLoading(false); }
    };
    fetchData();
    // Deps sengaja hanya [authReady, studentId]: fetchData membaca identitas
    // dari localStorage/state awal dan boleh jalan sekali per sesi auth —
    // menambah dep lain memicu fetch ulang berantai tiap render.
  }, [authReady, studentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const markNotifRead = async (notif) => {
    if (!notif.isRead) {
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isRead: true } : n));
      try { await setDoc(doc(db, "notifications", notif.id), { isRead: true }, { merge: true }); } catch { /* gagal menandai baca di jaringan: tampilan lokal sudah benar, tidak layak mengganggu siswa */ }
    }
    if (notif.link) navigate(notif.link);
    setShowNotifPanel(false);
  };

  const deleteNotification = async (e, notifId) => {
    e.stopPropagation();
    setNotifications(prev => prev.filter(n => n.id !== notifId));
    try { await deleteDoc(doc(db, "notifications", notifId)); } catch { /* dokumen notifikasi mungkin sudah hilang di server; anggap penghapusan selesai */ }
  };

  const dismissOptionalSurvey = (surveyId) => {
    const next = [...dismissedSurveyIds, surveyId];
    setDismissedSurveyIds(next);
    localStorage.setItem('dismissedSurveys', JSON.stringify(next));
  };

  const unreadCount = notifications.filter(n => !n.isRead).length;
  const visibleOptionalSurveys = optionalSurveys.filter(sv => !dismissedSurveyIds.includes(sv.id));

  // Scanner QR absensi
  useEffect(() => {
    let qr = null;
    if (!isScanning || !studentId) return;
    const start = async () => {
      try {
        qr = new Html5Qrcode("reader");
        await qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          async (text) => {
            try {
              const d = JSON.parse(text);
              if (d.type !== "ABSENSI_BIMBEL") return;
              const matchedSchedule = todaySchedules.find(sch => sch.id === d.scheduleId);
              if (!matchedSchedule) {
                alert('❌ QR ini bukan untuk jadwal kelasmu hari ini. Absen tidak tercatat.\n\nKalau ini keliru, hubungi tentor/admin.');
                return;
              }
              const today = tanggalLokalStr(); // lokal, satu sumber (A5/v1.6.4)
              await setDoc(doc(db, "attendance", kunciDokumenAbsensi(studentId, today, d.scheduleId || '')), {
                studentId, studentName, teacherName: d.teacher, date: today,
                tanggal: today, timestamp: serverTimestamp(), status: "Hadir",
                mapel: d.mapel, scheduleId: d.scheduleId || '', keterangan: "Scan QR"
              }, { merge: true });
              alert('✅ Absen: ' + d.mapel);
              stop();
            } catch { /* error di dalam callback pemindai ditelan agar loop QR tidak mati */ }
          },
          (_err) => {}
        );
      } catch { /* kegagalan jalur absen QR tidak boleh menghentikan pemindahan layar */ }
    };
    const stop = async () => {
      if (qr && qr.isScanning) { try { await qr.stop(); qr.clear(); } catch { /* penghentian scanner gagal: state tetap dipaksa berhenti di baris berikutnya */ } }
      setIsScanning(false);
    };
    start();
    return () => { if (qr) stop(); };
  }, [isScanning, studentId, todaySchedules, studentName]);

  if (authError) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#f8fafc', flexDirection: 'column', gap: 16 }}>
        <AlertCircle size={48} color="#ef4444" />
        <h3 style={{ color: '#1e293b' }}>Sesi Berakhir</h3>
        <p style={{ color: '#64748b', fontSize: 14 }}>Silakan login kembali</p>
        <button onClick={() => { localStorage.clear(); navigate('/login-siswa'); }} style={{ padding: '10px 20px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
          Login
        </button>
      </div>
    );
  }

  // Catatan: sidebar & page shell diserahkan ke SiswaLayout di App.jsx
  // (komponen ini hanya render kontennya sendiri).
  return (
    <div style={{ paddingBottom: isMobile ? 70 : 0 }}>
      <style>{`@keyframes skeletonShine { 0%{background-position:100% 50%} 100%{background-position:0 50%} } @keyframes fadeSlideIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} } .sd-card { animation: fadeSlideIn 0.25s ease-out; } .sd-task-item:hover, .sd-survey-btn:hover { filter: brightness(0.97); }`}</style>
      <div>
        {/* Baris Atas: Nama Siswa & Bell Notifikasi (selalu sejajar tanpa terputus banner) */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ margin: '2px 0 0', fontSize: isMobile ? 20 : 25, fontWeight: 800, color: '#1e293b', wordBreak: 'break-word' }}>
              <ChipTargetSiswa studentId={studentId} profil={studentProfile} />{studentName}!
            </h1>
            <p style={{ color: '#64748b', marginTop: 4, fontSize: 12 }}>
              {(studentProfile?.kategori || studentProgram || 'Reguler')} • Kelas {studentProfile?.kelasSekolah || studentKelas || '-'}
              {studentNim && <span style={{ marginLeft: 8, fontSize: 10, background: '#eef2ff', color: '#4338ca', padding: '2px 8px', borderRadius: 20, fontWeight: 700 }}>🆔 {studentNim}</span>}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, position: 'relative', flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setShowNotifPanel(v => !v)}
              aria-label="Kotak Masuk Notifikasi"
              style={{
                position: 'relative', width: 42, height: 42, borderRadius: 14,
                background: 'white', border: '1px solid #e2e8f0', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569',
                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
              }}
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute', top: -3, right: -3, background: '#ef4444', color: 'white',
                  fontSize: 9, fontWeight: 800, minWidth: 16, height: 16, borderRadius: 8,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px',
                  border: '2px solid #f4f6fb',
                }}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            {showNotifPanel && (
              <>
                <div onClick={() => setShowNotifPanel(false)} style={{ position: 'fixed', inset: 0, zIndex: 998 }} />
                <div style={{
                  position: isMobile ? 'fixed' : 'absolute',
                  top: isMobile ? 68 : 50,
                  left: isMobile ? 12 : 'auto',
                  right: isMobile ? 12 : 0,
                  width: isMobile ? 'calc(100vw - 24px)' : 360,
                  maxWidth: isMobile ? 'calc(100vw - 24px)' : 380,
                  maxHeight: isMobile ? 'calc(100vh - 160px)' : 440,
                  background: 'white', borderRadius: 16, boxShadow: '0 16px 40px rgba(0,0,0,0.18)',
                  border: '1px solid #e2e8f0', zIndex: 999, overflow: 'hidden', display: 'flex', flexDirection: 'column',
                }}>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}><Inbox size={15} /> Kotak Masuk</span>
                    {unreadCount > 0 && <span style={{ fontSize: 10, color: '#94a3b8' }}>{unreadCount} belum dibaca</span>}
                  </div>
                  <div style={{ overflowY: 'auto', flex: 1 }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: 30, textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
                        <Inbox size={28} style={{ marginBottom: 6, opacity: 0.4 }} /><br />Belum ada notifikasi
                      </div>
                    ) : notifications.map(notif => {
                      const meta = NOTIF_META[notif.type] || NOTIF_META.pengumuman;
                      return (
                        <div
                          key={notif.id}
                          onClick={() => markNotifRead(notif)}
                          style={{
                            display: 'flex', gap: 10, padding: '12px 16px', cursor: 'pointer',
                            borderBottom: '1px solid #f8fafc', background: notif.isRead ? 'white' : '#f8fafc',
                          }}
                        >
                          <div style={{ width: 32, height: 32, borderRadius: 8, background: meta.bg, color: meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            {meta.icon}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                              <span style={{ fontSize: 12, fontWeight: notif.isRead ? 600 : 800, color: '#1e293b' }}>{notif.title}</span>
                              {!notif.isRead && <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#3b82f6', flexShrink: 0, marginTop: 4 }} />}
                            </div>
                            <p style={{ margin: '2px 0 0', fontSize: 11, color: '#64748b', lineHeight: 1.4 }}>{notif.message}</p>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 }}>
                              <span style={{ fontSize: 9, color: '#94a3b8' }}>{timeAgo(notif.createdAt)}</span>
                              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                {notif.fileUrl && (
                                  <a href={notif.fileUrl} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} style={{ fontSize: 9, color: '#3b82f6', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 2 }}>
                                    <Download size={10} /> Unduh
                                  </a>
                                )}
                                <button onClick={(e) => deleteNotification(e, notif.id)} style={{ background: 'none', border: 'none', color: '#cbd5e1', cursor: 'pointer', display: 'flex' }}>
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
            {!isMobile && (
              <button
                type="button"
                onClick={() => navigate('/siswa/scan-absensi')}
                style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#1e293b', color: 'white', border: 'none', padding: '11px 20px', borderRadius: 14, fontWeight: 700, fontSize: 13, cursor: 'pointer', boxShadow: '0 4px 12px rgba(30,41,59,0.2)' }}
              >
                <Camera size={17} /> Scan Absen
              </button>
            )}
          </div>
        </div>

        {/* Target Kampus & Banner Roadmap (di bawah baris nama & notif) */}
        <KartuTargetSiswa studentId={studentId} profil={studentProfile} />

        {/* 🗺️ BANNER ROADMAP BELAJAR — Khusus Kelas 6 SD, 9 SMP, 12 SMA/UTBK (Tanpa Deadline) */}
        {(() => {
          const k = studentProfile?.kelas || studentProfile?.kelasSekolah || studentKelas || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') || localStorage.getItem('studentKelas') : '');
          const j = studentProfile?.jenjang || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') : '');
          const targetUjian = deteksiJenjangUjianAkhir({ ...studentProfile, kelas: k, jenjang: j });
          if (!targetUjian) return null;

          const isUtbk = targetUjian.jenjang === 'SMA';
          const isSdTarget = targetUjian.jenjang === 'SD';
          const judulRoadmap = isUtbk
            ? '🏔️ Peta Pendakian UTBK-SNBT Kelas 12'
            : (isSdTarget ? '🏔️ Peta Pendakian TKA SD Kelas 6' : '🏔️ Peta Pendakian TKA SMP Kelas 9');
          const taglineRoadmap = isUtbk
            ? 'Lihat posisi teman di puncak UTBK & daki maksimal 2x/minggu'
            : (isSdTarget
              ? 'Lihat posisi teman di puncak TKA SD & daki maksimal 2x/minggu'
              : 'Lihat posisi teman di puncak TKA SMP & daki maksimal 2x/minggu');

          return (
            <div
              onClick={() => navigate('/siswa/roadmap')}
              style={{
                marginTop: 10,
                marginBottom: 16,
                background: 'linear-gradient(135deg, #0d9488 0%, #0f172a 100%)',
                borderRadius: 20,
                padding: '16px 20px',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                cursor: 'pointer',
                boxShadow: '0 8px 24px rgba(13, 148, 136, 0.3)',
                position: 'relative',
                overflow: 'hidden',
              }}
              title={`Buka ${judulRoadmap}`}
            >
              <div style={{ position: 'relative', zIndex: 2, maxWidth: '75%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                  <span style={{ background: '#f59e0b', color: '#1e293b', fontSize: 10, fontWeight: 900, padding: '2px 8px', borderRadius: 99 }}>
                    {targetUjian.labelBadge}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#ccfbf1' }}>
                    Peta Gunung &amp; Progres Teman
                  </span>
                </div>
                <div style={{ fontSize: 16.5, fontWeight: 900, color: '#ffffff' }}>
                  {judulRoadmap}
                </div>
                <div style={{ fontSize: 12.5, color: '#e6fffa', marginTop: 3, fontWeight: 500 }}>
                  {taglineRoadmap} 🚀
                </div>
              </div>
              <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                  background: '#ffffff', color: '#0f766e', fontSize: 12, fontWeight: 900,
                  padding: '8px 14px', borderRadius: 99, whiteSpace: 'nowrap',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
                }}>
                  Buka Peta →
                </span>
              </div>
            </div>
          );
        })()}

        {(() => {
          const kCheck7 = studentProfile?.kelas || studentProfile?.kelasSekolah || studentKelas || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') || localStorage.getItem('studentKelas') : '');
          if (isSiswaSmpKelas7(kCheck7) || isSiswaSmpKelas8(kCheck7) || isSiswaSmpKelas9(kCheck7) || isSiswaSmaKelas10(kCheck7)) {
            return (
              <DashboardElearningSmp7
                kelas={isSiswaSmaKelas10(kCheck7) ? 10 : (isSiswaSmpKelas9(kCheck7) ? 9 : (isSiswaSmpKelas8(kCheck7) ? 8 : 7))}
                studentId={studentId}
                studentName={studentName}
                studentProfile={studentProfile || {}}
                isMobile={isMobile}
                todaySchedulesCount={todaySchedules.length}
                tasksCount={tasks.length}
                extraXp={progresXp}
              />
            );
          }

          const { level, xpProgress, xpKebutuhan } = hitungLevelDariXp(progresXp);
          const kJenjang = studentProfile?.kelas || studentProfile?.kelasSekolah || studentKelas || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') || localStorage.getItem('studentKelas') : '');
          const jJenjang = studentProfile?.jenjang || (typeof localStorage !== 'undefined' ? localStorage.getItem('studentGrade') : '');
          const cekAi = deteksiJenjangUjianAkhir({ ...studentProfile, kelas: kJenjang, jenjang: jJenjang });
          const infoTingkat = deteksiTingkatSiswa({ ...studentProfile, kelas: kJenjang, kelasSekolah: kJenjang, jenjang: jJenjang });

          const menuBaru = [
            ...(cekAi ? [{ key: 'roadmap', label: 'Peta Pendakian', emoji: '🏔️', warna: '#ccfbf1', warnaTeks: '#0f766e', segeraHadir: false }] : []),
            { key: 'elearning', label: 'E-Learning', emoji: '📖', warna: '#f3e8ff', warnaTeks: '#652D90', segeraHadir: false },
            { key: 'latihan', label: 'Latihan Harian', emoji: '📝', warna: '#ecfeff', warnaTeks: '#155e75', segeraHadir: false },
            { key: 'tryout', label: 'TryOut Terjadwal', emoji: '📅', warna: '#fef3c7', warnaTeks: '#92400e', segeraHadir: false },
            // 📚 Modul Belajar: UTBK untuk kelas 12 SMA, TKA SMP untuk kelas 9, TKA SD untuk kelas 6
            ...((infoTingkat.isKelas12 || infoTingkat.isKelas9 || infoTingkat.isKelas6) ? [{
              key: 'modul',
              label: infoTingkat.isKelas12 ? 'Modul Belajar UTBK' : (infoTingkat.isKelas9 ? 'Modul Belajar TKA SMP' : 'Modul Belajar TKA SD'),
              emoji: '📚',
              warna: '#ccfbf1',
              warnaTeks: '#0f766e',
              segeraHadir: false
            }] : []),
            { key: 'progres', label: 'Progres Saya', emoji: '📊', warna: '#dcfce7', warnaTeks: '#166534', segeraHadir: true },
            { key: 'leaderboard', label: 'Leaderboard', emoji: '🏆', warna: '#fce7f3', warnaTeks: '#9d174d', segeraHadir: false },
            { key: 'kehadiran', label: 'Kehadiran', emoji: '🗓️', warna: '#dbeafe', warnaTeks: '#1e40af', segeraHadir: false },
          ];
          return (
            <div style={{ marginBottom: 20 }}>
              <div style={{
                background: 'linear-gradient(160deg, #0d9488 0%, #134e4a 100%)', borderRadius: 24,
                padding: isMobile ? 18 : 22, marginBottom: 16, position: 'relative', overflow: 'hidden',
              }}>
                <div style={{ position: 'absolute', top: -24, right: -24, width: 130, height: 130, borderRadius: '50%', background: 'rgba(255,255,255,0.06)' }} />
                <div style={{ position: 'absolute', bottom: -34, left: -20, width: 110, height: 110, borderRadius: '50%', background: 'rgba(255,255,255,0.05)' }} />
                <div style={{ position: 'absolute', top: -6, right: 10, zIndex: 2 }}>
                  <MaskotAstronot size={78} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, position: 'relative' }}>
                  <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden', border: '2px solid rgba(255,255,255,0.3)' }}>
                    {studentProfile?.fotoUrl ? (
                      <img src={studentProfile.fotoUrl} alt={studentName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ color: 'white', fontWeight: 800, fontSize: 20 }}>{(studentName || 'S').charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <div style={{ flex: 1, maxWidth: '55%' }}>
                    <div style={{ fontSize: 14, fontWeight: 800, color: 'white' }}>{greeting.icon} {greeting.text}, {studentName?.split(' ')[0]}</div>
                    <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.7)', marginTop: 2 }}>Semangat belajar hari ini!</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 16, position: 'relative' }}>
                  {progresStreak > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'rgba(255,255,255,0.15)', padding: '6px 11px', borderRadius: 20 }}>
                      <span style={{ fontSize: 13 }}>🔥</span>
                      <span style={{ color: 'white', fontWeight: 700, fontSize: 12 }}>{progresStreak} hari</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'rgba(255,255,255,0.15)', padding: '6px 11px', borderRadius: 20 }}>
                    <span style={{ fontSize: 13 }}>🚀</span>
                    <span style={{ color: 'white', fontWeight: 700, fontSize: 12 }}>{progresXp} XP</span>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, position: 'relative' }}>
                  <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.85)', fontWeight: 600 }}>Level {level}</span>
                  <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.85)', fontWeight: 600 }}>{xpProgress} / {xpKebutuhan} XP</span>
                </div>
                <div style={{ height: 7, background: 'rgba(255,255,255,0.2)', borderRadius: 10, overflow: 'hidden', marginBottom: 16, position: 'relative' }}>
                  <div style={{ height: '100%', width: `${Math.min(100, (xpProgress / xpKebutuhan) * 100)}%`, background: 'linear-gradient(90deg, #fbbf24, #f59e0b)', borderRadius: 10, transition: 'width 0.4s ease' }} />
                </div>
                <div style={{ background: 'white', borderRadius: 14, padding: '4px 6px 4px 16px', display: 'flex', alignItems: 'center', gap: 8, position: 'relative', width: '100%' }}>
                  <input
                    type="text"
                    value={teksCariMateri}
                    onChange={(e) => setTeksCariMateri(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && teksCariMateri.trim()) navigate(`/siswa/materi?cari=${encodeURIComponent(teksCariMateri.trim())}`); }}
                    placeholder="Cari materi, mis. Aljabar, Teks Deskripsi..."
                    style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13, color: '#334155', background: 'transparent' }}
                  />
                  <button
                    onClick={() => teksCariMateri.trim() ? navigate(`/siswa/materi?cari=${encodeURIComponent(teksCariMateri.trim())}`) : navigate('/siswa/materi')}
                    style={{ background: '#5B2ECC', border: 'none', borderRadius: 10, width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                  >
                    <Search size={16} color="white" />
                  </button>
                </div>
              </div>
              <style>{`@keyframes goyangPeringatan { 0%,100%{transform:rotate(0deg);} 25%{transform:rotate(-15deg);} 75%{transform:rotate(15deg);} }`}</style>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: isMobile ? 10 : 16, marginBottom: 16 }}>
                {menuBaru.map((m) => (
                  <button
                    key={m.key}
                    onClick={() => {
                      if (m.key === 'kehadiran') {
                        attendanceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      } else if (m.key === 'roadmap' || m.key === 'jalur-ai') {
                        navigate('/siswa/roadmap');
                      } else if (m.key === 'elearning') {
                        navigate('/siswa/elearning');
                      } else if (m.key === 'latihan') {
                        navigate('/siswa/latihan-harian');
                      } else if (m.key === 'tryout') {
                        navigate('/siswa/tryout');
                      } else if (m.key === 'leaderboard') {
                        navigate('/siswa/leaderboard');
                      } else if (m.key === 'modul') {
                        navigate('/siswa/modul');
                      } else if (m.segeraHadir) {
                        alert(`✨ ${m.label} segera hadir!`);
                      }
                    }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, background: 'none', border: 'none', cursor: 'pointer' }}
                  >
                    <div style={{
                      width: isMobile ? 54 : 62, height: isMobile ? 54 : 62, borderRadius: 18, background: m.warna,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, position: 'relative',
                      boxShadow: `0 4px 12px ${m.warna}88`,
                    }}>
                      {m.emoji}
                      {m.segeraHadir && (
                        <span style={{ position: 'absolute', bottom: -6, fontSize: 8, background: '#f59e0b', color: 'white', padding: '2px 6px', borderRadius: 8, fontWeight: 700, whiteSpace: 'nowrap' }}>Segera</span>
                      )}
                      {m.key === 'latihan' && (
                        <span style={{
                          position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: '50%',
                          background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13,
                          boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                          animation: statusStreak === 'berisiko' ? 'goyangPeringatan 1.8s ease-in-out infinite' : 'none',
                        }}>
                          {statusStreak === 'belum-pernah' && '🙂'}
                          {statusStreak === 'berakhir' && '😢'}
                          {statusStreak === 'berisiko' && '😰'}
                          {statusStreak === 'aman' && '🔥'}
                        </span>
                      )}
                    </div>
                    {m.key === 'latihan' && (
                      <span style={{
                        fontSize: 8.5, fontWeight: 700, textAlign: 'center', lineHeight: 1.2,
                        color: statusStreak === 'berakhir' ? '#dc2626' : statusStreak === 'berisiko' ? '#d97706' : statusStreak === 'aman' ? '#16a34a' : '#3b82f6',
                      }}>
                        {statusStreak === 'belum-pernah' && 'Yuk mulai!'}
                        {statusStreak === 'berakhir' && 'Streak berakhir'}
                        {statusStreak === 'berisiko' && 'Streak beresiko!'}
                        {statusStreak === 'aman' && `${progresStreak} hari aman`}
                      </span>
                    )}
                    <span style={{ fontSize: 10.5, color: m.warnaTeks, fontWeight: 700, textAlign: 'center', lineHeight: 1.3 }}>{m.label}</span>
                  </button>
                ))}
              </div>
              <div style={{ background: 'white', borderRadius: 16, padding: 16, boxShadow: '0 2px 10px rgba(0,0,0,0.05)', borderLeft: '3px solid #0d9488' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0d9488', marginBottom: 6 }}>Ayo {studentName.split(' ')[0]}, Semangat! 🔥</div>
                <p style={{ fontSize: 12, color: '#475569', lineHeight: 1.5, margin: 0, fontStyle: 'italic' }}>
                  &ldquo;Tidak pernah ada hari yang sama dalam kehidupan kita. Hari ini berbeda dengan kemarin. Mari kita jadikan hari ini lebih baik.&rdquo;
                </p>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>- Susilo Bambang Yudhoyono</div>
              </div>
            </div>
          );
        })()}

        {/* 🔥 PUSAT AMBIS GEMILANG (BENCHMARK AMBISPTN 1:1 — disembunyikan untuk SMP 7–9 & SMA 10 karena sudah diganti Dashboard E-Learning Terpadu) */}
        {!isSiswaSmpKelas7(studentProfile?.kelas || studentProfile?.kelasSekolah || studentKelas || '') && !isSiswaSmpKelas8(studentProfile?.kelas || studentProfile?.kelasSekolah || studentKelas || '') && !isSiswaSmpKelas9(studentProfile?.kelas || studentProfile?.kelasSekolah || studentKelas || '') && !isSiswaSmaKelas10(studentProfile?.kelas || studentProfile?.kelasSekolah || studentKelas || '') && (
          <PusatAmbisGemilang
            studentProfile={studentProfile || {}}
            progresStreak={progresStreak}
            progresXp={progresXp}
            targetKampus={targetKampusAmbis?.pilihan1 || null}
            skorTerkini={raportSummary?.nilaiAkhir || null}
          />
        )}

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(3, 1fr)', gap: isMobile ? 8 : 14, marginBottom: 16 }}>
          {[
            { label: 'Jadwal Hari Ini', value: todaySchedules.length, color: '#0d9488', bg: '#f0fdfa' },
            { label: 'Tugas & Kuis', value: tasks.length, color: '#5B2ECC', bg: '#f5f3ff' },
            { label: 'Notifikasi Baru', value: unreadCount, color: '#d97706', bg: '#fffbeb' },
          ].map((stat, i) => (
            <div key={i} className="sd-card" style={{ background: stat.bg, borderRadius: 16, padding: isMobile ? '12px 10px' : '16px 18px' }}>
              <div style={{ fontSize: isMobile ? 22 : 28, fontWeight: 900, color: stat.color, lineHeight: 1 }}>
                {dataLoading ? '–' : stat.value}
              </div>
              <div style={{ fontSize: isMobile ? 9 : 11, color: '#64748b', fontWeight: 700, marginTop: 4 }}>{stat.label}</div>
            </div>
          ))}
        </div>

        {wajibSurveys.map(sv => (
          <div key={sv.id} className="sd-card" style={{
            background: 'linear-gradient(135deg, #f59e0b, #dc2626)', borderRadius: 18, padding: 18, color: 'white',
            marginBottom: 14, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
            boxShadow: '0 10px 24px rgba(220,38,38,0.28)',
          }}>
            {sv.coverImage && (
              <img src={sv.coverImage} alt={sv.title} style={{ width: 68, height: 68, borderRadius: 14, objectFit: 'cover', flexShrink: 0 }} />
            )}
            <div style={{ flex: 1, minWidth: 180 }}>
              <span style={{ fontSize: 9, fontWeight: 800, background: 'rgba(255,255,255,0.25)', padding: '3px 9px', borderRadius: 10 }}>🔴 SURVEI WAJIB</span>
              <h3 style={{ margin: '6px 0 2px', fontSize: 15, fontWeight: 800 }}>{sv.title}</h3>
              <p style={{ margin: 0, fontSize: 11, opacity: 0.9 }}>Wajib diisi{sv.deadline ? ` — batas ${new Date(sv.deadline).toLocaleDateString('id-ID')}` : ''}.</p>
            </div>
            <button className="sd-survey-btn" onClick={() => navigate('/siswa/survei/' + sv.id)} style={{ background: 'white', color: '#dc2626', border: 'none', padding: '10px 18px', borderRadius: 12, fontWeight: 800, fontSize: 12, cursor: 'pointer', flexShrink: 0 }}>
              Isi Sekarang →
            </button>
          </div>
        ))}

        {visibleOptionalSurveys.map(sv => (
          <div key={sv.id} className="sd-card" style={{
            background: 'white', border: '1px solid #bae6fd', borderRadius: 16, padding: 14,
            marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', position: 'relative',
          }}>
            {sv.coverImage && (
              <img src={sv.coverImage} alt={sv.title} style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
            )}
            <div style={{ flex: 1, minWidth: 160 }}>
              <span style={{ fontSize: 9, fontWeight: 700, color: '#0891b2' }}>🔵 SURVEI OPSIONAL</span>
              <h4 style={{ margin: '2px 0', fontSize: 13, fontWeight: 700, color: '#1e293b' }}>{sv.title}</h4>
            </div>
            <button className="sd-survey-btn" onClick={() => navigate('/siswa/survei/' + sv.id)} style={{ background: '#ecfeff', color: '#0891b2', border: 'none', padding: '7px 14px', borderRadius: 10, fontWeight: 700, fontSize: 11, cursor: 'pointer' }}>
              Isi
            </button>
            <button onClick={() => dismissOptionalSurvey(sv.id)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }} title="Tutup">
              <X size={16} />
            </button>
          </div>
        ))}

        {raportSummary && (
          <div className="sd-card" onClick={() => navigate('/siswa/smart-rapor')} style={{ background: 'linear-gradient(135deg, #5B2ECC 0%, #1E3A8A 100%)', borderRadius: 18, padding: 20, color: 'white', cursor: 'pointer', marginBottom: 16, boxShadow: '0 10px 24px rgba(102,126,234,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Trophy size={26} color="#fbbf24" />
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>📊 Ringkasan Raport</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 11, opacity: 0.85 }}>Periode {raportSummary.periode?.replace('-', ' / ')}</p>
                </div>
              </div>
              <ArrowRight size={20} />
            </div>
            <div style={{ display: 'flex', gap: 20, marginTop: 16, flexWrap: 'wrap' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 30, fontWeight: 900 }}>{raportSummary.nilaiAkhir ?? '?'}</div>
                <div style={{ fontSize: 10, opacity: 0.8 }}>Nilai Akhir</div>
              </div>
              {raportSummary.komponenDipake && (
                <div style={{ textAlign: 'center', borderLeft: '1px solid rgba(255,255,255,0.3)', paddingLeft: 20 }}>
                  <div style={{ fontSize: 30, fontWeight: 900 }}>{raportSummary.komponenDipake.length}/4</div>
                  <div style={{ fontSize: 10, opacity: 0.8 }}>Komponen Dinilai</div>
                </div>
              )}
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16 }}>
          <div className="sd-card" style={{ background: 'white', padding: 18, borderRadius: 18, border: '1px solid #eef1f5', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Calendar size={17} color="#0d9488" /> Jadwal Sesi Tatap Muka Hari Ini
              </h3>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#0d9488', background: '#f0fdfa', border: '1px solid #ccfbf1', padding: '3px 8px', borderRadius: 6 }}>
                {todaySchedules.length} Sesi Terjadwal
              </span>
            </div>
            {dataLoading ? (
              <SkeletonLines count={2} />
            ) : todaySchedules.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 24, color: '#94a3b8', fontSize: 12 }}>
                <div style={{ fontSize: 24, marginBottom: 6 }}>🌟</div>
                Tidak ada sesi kelas tatap muka hari ini. Manfaatkan waktu untuk eksplorasi modul &amp; latihan mandiri!
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {todaySchedules.map((sch, i) => {
                  const att = todayAttendanceMap[sch.id] || null;
                  const kelasSiswa = studentProfile?.kelasSekolah || studentKelas || '7';
                  const listBab = daftarBabSilabus({ kelas: kelasSiswa, mapel: deteksiMapelJadwal(sch) });
                  const babRelevan = listBab.find(b => b.id === att?.babId) || listBab[0] || null;
                  const materiTampil = att?.materiHariIni || (babRelevan ? `${babRelevan.judul} — ${babRelevan.subBab?.[0] || 'Pendalaman'}` : (sch.title || 'Materi Kelas'));
                  const statusKehadiran = att?.status || 'Belum Tercatat';
                  const isHadir = statusKehadiran === 'Hadir';
                  const isIzinSakit = statusKehadiran === 'Izin' || statusKehadiran === 'Sakit';
                  const isAlpha = statusKehadiran === 'Alpha';
                  const ketuntasan = att?.statusKetuntasanMateri || 'berjalan';

                  const isCompleted = sch.status === 'completed';
                  const isOngoing = sch.status === 'ongoing';

                  // Cek apakah jam sesi kelas sudah berakhir
                  const sekarang = new Date();
                  let waktuLewat = false;
                  if (sch.end) {
                    const [eh, em] = sch.end.split(':').map(Number);
                    const tAkhir = new Date();
                    tAkhir.setHours(eh || 0, em || 0, 0, 0);
                    if (sekarang > tAkhir) waktuLewat = true;
                  }
                  const sesiSelesai = isCompleted || waktuLewat;

                  return (
                    <div key={sch.id || i} style={{
                      background: '#f8fafc',
                      borderRadius: 14,
                      padding: 12,
                      border: '1px solid #e2e8f0',
                      transition: '0.2s',
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 13, color: '#1e293b' }}>
                            {sch.title || sch.mapelName || 'Sesi Kelas'}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                            <span style={{ fontWeight: 700, color: '#0d9488' }}>{sch.start} - {sch.end || 'Selesai'}</span>
                            <span>•</span>
                            <span><MapPin size={10} style={{ display: 'inline', verticalAlign: -1 }} /> {sch.planet || 'Ruang Kelas'}</span>
                            <span>•</span>
                            <span><User size={10} style={{ display: 'inline', verticalAlign: -1 }} /> {sch.teacherName || sch.booker || 'Tentor Gemilang'}</span>
                          </div>
                        </div>

                        {/* Badge Kehadiran Siswa & Status Sesi */}
                        <div>
                          {isHadir ? (
                            <span style={{ fontSize: 10.5, fontWeight: 700, background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', padding: '3px 8px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <CheckCircle2 size={12} /> {sesiSelesai ? 'Hadir · Sesi Selesai' : 'Hadir di Kelas'}
                            </span>
                          ) : isIzinSakit ? (
                            <span style={{ fontSize: 10.5, fontWeight: 700, background: '#fffbeb', color: '#b45309', border: '1px solid #fef3c7', padding: '3px 8px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <AlertCircle size={12} /> {statusKehadiran} Terpantau
                            </span>
                          ) : isAlpha ? (
                            <span style={{ fontSize: 10.5, fontWeight: 700, background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '3px 8px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <XCircle size={12} /> Tidak Hadir (Alpha)
                            </span>
                          ) : sesiSelesai ? (
                            <span style={{ fontSize: 10.5, fontWeight: 700, background: '#f8fafc', color: '#475569', border: '1px solid #e2e8f0', padding: '3px 8px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <CheckCircle2 size={12} /> Sesi Kelas Selesai
                            </span>
                          ) : isOngoing ? (
                            <span style={{ fontSize: 10.5, fontWeight: 700, background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '3px 8px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              🟢 Sedang Berlangsung
                            </span>
                          ) : (
                            <span style={{ fontSize: 10.5, fontWeight: 600, background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0', padding: '3px 8px', borderRadius: 6 }}>
                              ⏳ Menunggu Sesi
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Topik Materi & Status Ketuntasan */}
                      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 10px', marginTop: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Bookmark size={13} color="#4f46e5" />
                            <span>{materiTampil}</span>
                          </div>
                          <span style={{
                            fontSize: 9.5,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: ketuntasan === 'tuntas' ? '#f0fdf4' : (sesiSelesai ? '#f8fafc' : '#fffbeb'),
                            color: ketuntasan === 'tuntas' ? '#16a34a' : (sesiSelesai ? '#475569' : '#b45309'),
                            border: ketuntasan === 'tuntas' ? '1px solid #bbf7d0' : (sesiSelesai ? '1px solid #e2e8f0' : '1px solid #fef3c7'),
                          }}>
                            {ketuntasan === 'tuntas'
                              ? '✓ Bab Selesai Tuntas'
                              : (sesiSelesai
                                ? '📖 Pembahasan Dilanjutkan di Sesi Berikutnya'
                                : (isOngoing
                                  ? '🟢 Pembahasan Sedang Berlangsung di Kelas'
                                  : '📋 Rencana Materi Sesi Ini'
                                )
                              )
                            }
                          </span>
                        </div>

                        {att?.catatanHarian && (
                          <div style={{ fontSize: 10.5, color: '#475569', marginTop: 6, fontStyle: 'italic', background: '#f8fafc', padding: '4px 8px', borderRadius: 6 }}>
                            💬 <b>Catatan Tentor:</b> {att.catatanHarian}
                          </div>
                        )}
                      </div>

                      {/* Latihan Pemahaman Sesi Tatap Muka (Blind Submission) */}
                      {sch.latihanSesi && sch.latihanSesi.status !== 'ditutup' && (sch.latihanSesi.status === 'aktif' || (Array.isArray(sch.latihanSesi.soalList) && sch.latihanSesi.soalList.length > 0)) && (() => {
                        const cleanId = String(studentId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
                        const hasilSiswa = sch.latihanSesi.hasil?.[cleanId] || (studentNim && sch.latihanSesi.hasil?.[studentNim]) || null;
                        const sudahKirim = Boolean(hasilSiswa);
                        const isAbsenIzinSakit = att?.status === 'Izin' || att?.status === 'Sakit';
                        const isMandiri = Boolean(sch.latihanSesi.isKelasMandiri || sch.isKelasMandiri);

                        return (
                          <div
                            style={{
                              marginTop: 8,
                              background: sudahKirim
                                ? (isMandiri ? '#f5f3ff' : '#f0fdf4')
                                : isAbsenIzinSakit
                                ? '#fffbeb'
                                : isMandiri
                                ? 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)'
                                : 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
                              border: sudahKirim
                                ? (isMandiri ? '1px solid #ddd6fe' : '1px solid #bbf7d0')
                                : isAbsenIzinSakit
                                ? '1px solid #fde68a'
                                : isMandiri
                                ? '1px solid #c4b5fd'
                                : '1px solid #a7f3d0',
                              borderRadius: 10,
                              padding: '10px 12px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 8,
                            }}
                          >
                            <div>
                              <div
                                style={{
                                  fontSize: 12,
                                  fontWeight: 800,
                                  color: sudahKirim
                                    ? (isMandiri ? '#5b21b6' : '#166534')
                                    : isAbsenIzinSakit
                                    ? '#92400e'
                                    : isMandiri
                                    ? '#4338ca'
                                    : '#065f46',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                }}
                              >
                                <span>{isMandiri ? '⚡' : '🎯'} {sch.latihanSesi.judul || (isMandiri ? 'Sesi Mandiri Terpandu' : 'Latihan Pemahaman Sesi')}</span>
                              </div>
                              <div
                                style={{
                                  fontSize: 10.5,
                                  color: sudahKirim
                                    ? (isMandiri ? '#6d28d9' : '#15803d')
                                    : isAbsenIzinSakit
                                    ? '#b45309'
                                    : isMandiri
                                    ? '#4f46e5'
                                    : '#047857',
                                  marginTop: 1,
                                }}
                              >
                                {sudahKirim
                                  ? (isMandiri ? '✅ Sesi belajar mandiri Anda telah terekam di sistem. Kerja bagus!' : '✅ Performa Anda telah terekam oleh tentor. Terima kasih atas partisipasinya!')
                                  : isAbsenIzinSakit
                                  ? 'ℹ️ Anda tercatat Izin/Sakit hari ini · Latihan pemahaman bersifat opsional (tidak memengaruhi performa)'
                                  : isMandiri
                                  ? `📢 Tentor berhalangan hadir · Selesaikan ${sch.latihanSesi.totalSoal || sch.latihanSesi.soalList?.length || 5} soal mandiri terpandu di kelas`
                                  : `📝 ${sch.latihanSesi.totalSoal || sch.latihanSesi.soalList?.length || 5} Soal · Cek pemahaman materi sesi tatap muka hari ini`}
                              </div>
                            </div>

                            {sudahKirim ? (
                              <span
                                style={{
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  color: isMandiri ? '#5b21b6' : '#15803d',
                                  background: isMandiri ? '#ede9fe' : '#dcfce7',
                                  padding: '4px 9px',
                                  borderRadius: 6,
                                  border: isMandiri ? '1px solid #c4b5fd' : '1px solid #86efac',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <CheckCircle2 size={12} /> {isAbsenIzinSakit ? 'Latihan Mandiri Terekam' : isMandiri ? 'Sesi Mandiri Terekam' : 'Jawaban Terekam'}
                              </span>
                            ) : (
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                {(isAbsenIzinSakit || isMandiri) && (
                                  <button
                                    type="button"
                                    onClick={() => navigate('/siswa/buku-pdf')}
                                    style={{
                                      background: isMandiri && !isAbsenIzinSakit ? '#ede9fe' : '#fef3c7',
                                      color: isMandiri && !isAbsenIzinSakit ? '#5b21b6' : '#92400e',
                                      border: isMandiri && !isAbsenIzinSakit ? '1px solid #ddd6fe' : '1px solid #fde68a',
                                      borderRadius: 8,
                                      padding: '6px 11px',
                                      fontSize: 11,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    📖 Baca Buku Digital
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setJadwalPengerjaanLatihan(sch)}
                                  style={{
                                    background: isAbsenIzinSakit ? '#0d9488' : isMandiri ? '#4f46e5' : '#059669',
                                    color: '#ffffff',
                                    border: 'none',
                                    borderRadius: 8,
                                    padding: '6px 12px',
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    boxShadow: isAbsenIzinSakit
                                      ? '0 2px 4px rgba(13, 148, 136, 0.2)'
                                      : isMandiri
                                      ? '0 2px 4px rgba(79, 70, 229, 0.25)'
                                      : '0 2px 4px rgba(5, 150, 105, 0.2)',
                                  }}
                                >
                                  {isAbsenIzinSakit ? '✏️ Kerjakan Mandiri (Opsional)' : isMandiri ? '✏️ Kerjakan Latihan Mandiri' : '✏️ Kerjakan Latihan'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Jalur Belajar Mandiri dari Rumah bila Izin/Sakit tanpa Kuis Sesi Aktif */}
                      {(att?.status === 'Izin' || att?.status === 'Sakit') && (!sch.latihanSesi || sch.latihanSesi.status === 'ditutup' || (!sch.latihanSesi.status && (!sch.latihanSesi.soalList || sch.latihanSesi.soalList.length === 0))) && (
                        <div
                          style={{
                            marginTop: 8,
                            background: '#fffbeb',
                            border: '1px solid #fde68a',
                            borderRadius: 10,
                            padding: '10px 12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: 8,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 800, color: '#92400e', display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>🏠 Jalur Belajar Mandiri Susulan dari Rumah</span>
                            </div>
                            <div style={{ fontSize: 10.5, color: '#b45309', marginTop: 2 }}>
                              Anda tercatat beristirahat hari ini. Materi tatap muka: <b>{materiTampil}</b>. Pelajari buku digital agar tetap mengikuti perkembangan materi kelas.
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate('/siswa/buku-pdf')}
                            style={{
                              background: '#d97706',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: 8,
                              padding: '6px 12px',
                              fontSize: 11.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                              boxShadow: '0 2px 4px rgba(217, 119, 6, 0.2)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            📖 Baca Buku Digital
                          </button>
                        </div>
                      )}

                      {/* Tombol Aksi Langsung Siswa */}
                      <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                        {babRelevan && (
                          <button
                            type="button"
                            onClick={() => setModalSilabus(babRelevan)}
                            style={{
                              padding: '5px 10px',
                              borderRadius: 8,
                              background: '#eef2ff',
                              color: '#4338ca',
                              border: '1px solid #c7d2fe',
                              fontSize: 10.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Lightbulb size={12} /> Ringkasan Bab &amp; CP
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate('/siswa/materi')}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 8,
                            background: '#f0fdfa',
                            color: '#0d9488',
                            border: '1px solid #ccfbf1',
                            fontSize: 10.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <BookOpen size={12} /> Buka Latihan Modul
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="sd-card" style={{ background: 'white', padding: 18, borderRadius: 18, border: '1px solid #eef1f5', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
                <ClipboardList size={17} color="#5B2ECC" /> Tugas & Kuis
              </h3>
              <button onClick={() => navigate('/siswa/materi')} style={{ background: 'none', border: 'none', color: '#5B2ECC', fontWeight: 700, fontSize: 11, cursor: 'pointer' }}>
                Lihat Semua →
              </button>
            </div>
            {dataLoading ? (
              <SkeletonLines count={2} />
            ) : tasks.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 20, color: '#94a3b8', fontSize: 12 }}>
                📭 Belum ada tugas atau kuis untuk Anda
              </div>
            ) : tasks.map((task, i) => {
              const hasQuiz = (task.quizData || []).length > 0 || (task.blocks || []).some(b => b.type === 'quiz' && b.quizId);
              const hasAssignment = (task.blocks || []).some(b => b.type === 'assignment');
              const isTargeted = task.sendToSpecificStudents;
              const targetInfo = isTargeted ? '🔒 Khusus' : `${task.targetKelas || 'Semua'} • ${task.targetKategori || 'Semua'}`;
              let deadlineBadge = null;
              if (task.__terlewat) {
                deadlineBadge = { text: '⚠️ Terlambat', color: '#dc2626' };
              } else if (task.__deadline) {
                const diffH = Math.floor((task.__deadline - new Date()) / 3600000);
                if (diffH < 24) deadlineBadge = { text: `⏰ ${Math.max(diffH, 0)} jam lagi`, color: '#ef4444' };
                else deadlineBadge = { text: `📅 ${Math.floor(diffH / 24)} hari lagi`, color: '#f59e0b' };
              }
              const upcomingBadge = task.__isUpcoming && task.tanggalMulai
                ? { text: `🔜 Dibuka ${new Date(task.tanggalMulai).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`, color: '#0891b2' }
                : null;
              return (
                <div
                  key={i}
                  className="sd-task-item"
                  style={{
                    padding: '10px 12px', background: task.__isUpcoming ? '#f0fdfa' : '#f8fafc', borderRadius: 12, marginBottom: 6,
                    borderLeft: `3px solid ${task.__isUpcoming ? '#0891b2' : (hasQuiz ? '#5B2ECC' : '#f59e0b')}`,
                    cursor: task.__isUpcoming ? 'default' : 'pointer', transition: 'filter 0.15s',
                    opacity: task.__isUpcoming ? 0.85 : 1,
                  }}
                  onClick={() => {
                    if (task.__isUpcoming) return;
                    if (hasQuiz) {
                      const quizBlock = (task.blocks || []).find(b => b.type === 'quiz' && b.quizId);
                      const quizId = quizBlock?.quizId || (task.quizData?.length > 0 ? task.id : null);
                      if (quizId) {
                        navigate(`/siswa/kuis/${quizId}`);
                        return;
                      }
                    }
                    navigate(`/siswa/modul/${task.id}`);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#1e293b' }}>{task.title}</div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {hasQuiz && (
                        <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 10, background: '#5B2ECC', color: 'white', fontWeight: 700 }}>Kuis</span>
                      )}
                      {hasAssignment && !hasQuiz && (
                        <span style={{ fontSize: 9, padding: '2px 8px', borderRadius: 10, background: '#f59e0b', color: 'white', fontWeight: 700 }}>Tugas</span>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: 10, color: '#64748b', display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                    <span>{task.subject || 'Umum'}</span>
                    <span>•</span>
                    <span>{targetInfo}</span>
                    {hasQuiz && (task.quizData?.length > 0) && <span>• 📝 {task.quizData.length} soal</span>}
                  </div>
                  {isTargeted && (
                    <div style={{ fontSize: 8, color: '#f59e0b', background: '#fef3c7', padding: '1px 6px', borderRadius: 4, display: 'inline-block', marginTop: 4 }}>
                      🔒 Dikirim khusus
                    </div>
                  )}
                  {upcomingBadge ? (
                    <div style={{ fontSize: 9, color: upcomingBadge.color, fontWeight: 700, marginTop: 4 }}>
                      {upcomingBadge.text}
                    </div>
                  ) : deadlineBadge && (
                    <div style={{ fontSize: 9, color: deadlineBadge.color, fontWeight: 700, marginTop: 4 }}>
                      {deadlineBadge.text}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div ref={attendanceRef} className="sd-card" style={{ background: 'white', padding: 18, borderRadius: 18, border: '1px solid #eef1f5', marginTop: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ClipboardList size={17} color="#0d9488" />
              <span>Kehadiran</span>
              <span style={{ fontSize: 10.5, fontWeight: 700, background: '#f0fdfa', color: '#0f766e', padding: '2px 8px', borderRadius: 99, border: '1px solid #ccfbf1' }}>
                {new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
              </span>
            </h3>
            <button onClick={() => navigate('/siswa/absensi')} style={{ background: 'none', border: 'none', color: '#5B2ECC', fontWeight: 700, fontSize: 11, cursor: 'pointer' }}>
              Detail Bulan Ini →
            </button>
          </div>
          {dataLoading ? <SkeletonLines count={2} /> : (
            <AttendanceDonut hadir={attendanceSummary.hadir} izin={attendanceSummary.izin} alpha={attendanceSummary.alpha} total={attendanceSummary.total} />
          )}
        </div>

        <div className="sd-card" style={{ background: 'white', padding: 18, borderRadius: 18, border: '1px solid #eef1f5', marginTop: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ width: 44, height: 44, borderRadius: 14, background: 'linear-gradient(135deg,#5B2ECC,#1E3A8A)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 17, flexShrink: 0 }}>
              {studentName?.charAt(0) || 'S'}
            </div>
            <div style={{ flex: 1, minWidth: 120 }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: '#1e293b' }}>{studentName}</div>
              <div style={{ fontSize: 11, color: '#64748b' }}>{studentProfile?.kelasSekolah || studentKelas || '-'} • {studentProfile?.kategori || studentProgram || 'Reguler'}</div>
              {studentNim && <div style={{ fontSize: 9, color: '#94a3b8', fontFamily: 'monospace' }}>ID: {studentNim}</div>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => navigate('/siswa/elearning')} style={{ padding: '9px 16px', background: '#652D90', color: 'white', border: 'none', borderRadius: 12, fontWeight: 700, fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                <BookOpen size={14} /> E-Learning Guru
              </button>
              {(infoTingkatSiswa.isKelas12 || infoTingkatSiswa.isKelas9 || infoTingkatSiswa.isKelas6) && (
                <button onClick={() => navigate('/siswa/modul')} style={{ padding: '9px 16px', background: '#0d9488', color: 'white', border: 'none', borderRadius: 12, fontWeight: 700, fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Layers size={14} /> {infoTingkatSiswa.isKelas12 ? 'Modul Belajar UTBK' : (infoTingkatSiswa.isKelas6 ? 'Modul Belajar TKA SD' : 'Modul Belajar TKA')}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="sd-card" style={{ background: 'white', padding: 18, borderRadius: 18, border: '1px solid #eef1f5', marginTop: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: 14, fontWeight: 800, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
            <IdCard size={17} color="#5B2ECC" /> Kartu Identitas Siswa
          </h3>
          <StudentDigitalCard
            studentId={studentDocId || studentId}
            nama={studentName}
            nim={studentNim}
            student={studentProfile}
            onUpdated={(patch) => {
              setStudentProfile((prev) => ({ ...(prev || {}), ...patch }));
              if (patch?.fotoUrl) {
                localStorage.setItem('studentFotoUrl', patch.fotoUrl);
              }
            }}
          />
        </div>
      </div>

      {/* Modal Ringkasan Silabus Kurikulum Merdeka */}
      {modalSilabus && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 2100, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <div style={{ background: 'white', borderRadius: 20, width: '90%', maxWidth: 500, padding: 20, position: 'relative', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
            <button
              onClick={() => setModalSilabus(null)}
              style={{ position: 'absolute', top: 14, right: 14, background: '#f1f5f9', border: 'none', borderRadius: '50%', width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <X size={16} />
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Bookmark size={20} color="#4f46e5" />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#1e293b' }}>{modalSilabus.judul}</h3>
            </div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
              Kurikulum Merdeka • Alokasi Pendalaman: ~{modalSilabus.alokasiSesi || 2} Pertemuan Tatap Muka
            </div>

            {modalSilabus.cp && (
              <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 12, padding: 12, marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Sparkles size={14} /> Capaian Pembelajaran (CP):
                </div>
                <div style={{ fontSize: 12, color: '#0c4a6e', lineHeight: 1.5 }}>
                  {modalSilabus.cp}
                </div>
              </div>
            )}

            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                Sub-Bab Pembelajaran:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(modalSilabus.subBab || []).map((sb, idx) => (
                  <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '7px 10px', fontSize: 11.5, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 20, height: 20, borderRadius: '50%', background: '#e0e7ff', color: '#4338ca', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      {idx + 1}
                    </span>
                    <span>{sb}</span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ background: '#fefce8', border: '1px solid #fef08a', borderRadius: 10, padding: 10, fontSize: 11, color: '#854d0e', marginBottom: 16 }}>
              💡 <b>Tips Belajar Gemilang:</b> Materi ini didampingi langsung oleh tentor di kelas tatap muka. Jika ada konsep yang membingungkan, segera manfaatkan sesi tanya jawab atau klinik PR!
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => setModalSilabus(null)}
                style={{ flex: 1, padding: '10px 14px', borderRadius: 10, background: '#f1f5f9', border: 'none', color: '#475569', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
              >
                Tutup
              </button>
              <button
                onClick={() => { setModalSilabus(null); navigate('/siswa/materi'); }}
                style={{ flex: 1, padding: '10px 14px', borderRadius: 10, background: '#4f46e5', border: 'none', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              >
                <BookOpen size={14} /> Buka Latihan Soal
              </button>
            </div>
          </div>
        </div>
      )}

      {isScanning && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 2000, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <div style={{ background: 'white', padding: 20, borderRadius: 20, width: '90%', maxWidth: 400, textAlign: 'center', position: 'relative' }}>
            <button onClick={() => setIsScanning(false)} style={{ position: 'absolute', top: 10, right: 10, background: 'rgba(0,0,0,0.5)', color: 'white', border: 'none', borderRadius: '50%', width: 30, height: 30, cursor: 'pointer' }}><X size={16} /></button>
            <h3>Scan QR Code</h3>
            <p style={{ fontSize: 11, color: '#94a3b8', marginTop: -8 }}>Pastikan QR ini untuk jadwal kelasmu hari ini</p>
            <div id="reader" style={{ width: '100%', borderRadius: 12, overflow: 'hidden' }}></div>
          </div>
        </div>
      )}

      {/* Modal Pengerjaan Latihan Sesi Tatap Muka (Blind Submission) */}
      {jadwalPengerjaanLatihan && (
        <ModalKerjakanLatihanSesi
          schedule={jadwalPengerjaanLatihan}
          studentId={studentId}
          studentName={studentName}
          studentDocId={studentDocId}
          isSusulan={Boolean(
            todayAttendanceMap[jadwalPengerjaanLatihan.id]?.status === 'Izin' ||
            todayAttendanceMap[jadwalPengerjaanLatihan.id]?.status === 'Sakit'
          )}
          isKelasMandiri={Boolean(
            jadwalPengerjaanLatihan.latihanSesi?.isKelasMandiri ||
            jadwalPengerjaanLatihan.isKelasMandiri
          )}
          onClose={() => setJadwalPengerjaanLatihan(null)}
          onSuccess={(hasilBaru) => {
            const cleanId = String(studentId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
            setTodaySchedules((prev) =>
              prev.map((s) => {
                if (s.id === jadwalPengerjaanLatihan.id) {
                  const lat = s.latihanSesi || {};
                  return {
                    ...s,
                    latihanSesi: {
                      ...lat,
                      hasil: {
                        ...(lat.hasil || {}),
                        [cleanId]: hasilBaru,
                      },
                    },
                  };
                }
                return s;
              })
            );
            setProgresXp((xp) => xp + 30);
          }}
        />
      )}
    </div>
  );
};

export default StudentDashboard;
