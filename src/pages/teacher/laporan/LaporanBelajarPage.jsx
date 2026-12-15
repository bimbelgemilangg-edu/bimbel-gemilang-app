// src/pages/teacher/laporan/LaporanBelajarPage.jsx
// ============================================================
// PROFIL & TRACKER SISWA PER MAPEL TENTOR + INPUT NILAI & RAPOR
//
// Tentor dapat:
//   1. Membuka profil setiap siswa yang terdaftar di mapelnya (kapan saja,
//      tidak lagi terkunci saat sakelar periode admin belum dibuka).
//   2. Melihat TRACKER LENGKAP aktivitas siswa khusus mapel tersebut:
//      Kuis AI, Paket Pendampingan, Tugas, Try Out, Nilai Manual, & Kehadiran.
//   3. Menganalisis tren nilai, materi dikuasai, & materi perlu penguatan.
//   4. Mencatat Nilai Tambahan (UAS/Ulangan/Buku Besar → koleksi `grades`
//      yang langsung terhubung ke Rapor Digital PDF Admin).
//   5. Memilih nilai mana saja (checklist) untuk langsung dijadikan dasar
//      analisis & input Capaian Rapor (`laporan_belajar`).
// ============================================================
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Brain, Hand, ShieldCheck, TrendingUp, Save, CheckCircle2, Clock3, User,
  ChevronLeft, Loader2, AlertCircle, ClipboardList, Sparkles, Search,
  Plus, RefreshCw, BarChart3, Award, Trash2, CheckSquare, Square,
  ArrowRight, BookOpen, Calendar, X,
} from 'lucide-react';
import SidebarGuru from '../../../components/SidebarGuru';
import { db } from '../../../firebase';
import {
  collection, getDocs, getDoc, query, where, doc, setDoc, addDoc, deleteDoc,
  serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import {
  DIMENSI_LAPORAN, PREDIKAT_CAPAIAN,
  capaianKosong, statusPengisianSiswa, progresPengisian,
  mapelDiampuGuru, filterSiswaUntukGuru, namaMapelGuru, siswaAktif, isMapelEnglishCourse, normalisasiAliasMapel,
  kunciDokLaporan, bentukDokumenLaporan, FIELD_LAPORAN_BELAJAR, pengisianDibuka,
} from '../../../utils/laporanBelajar';
import {
  TARGET_NILAI_RAPOR,
  cocokMapelAktif,
  bangunTrackerSiswaMapel,
  hitungAnalisisAktivitas,
  pilihRekomendasiTigaNilai,
  validasiTigaNilaiRapor,
  susunDrafCatatanDariTracker,
} from '../../../utils/trackerSiswaTentor';
import { labelPeriodeManusiawi } from '../../../utils/raportCetak';

const KOLEKSI_LAPORAN = 'laporan_belajar';
const IKON_DIMENSI = { Brain, Hand, ShieldCheck, TrendingUp };
const KEY_CACHE_TRACKER = 'gemilang_tracker_tentor_cache_v2';
const TTL_CACHE_TRACKER_MS = 15 * 60 * 1000;

const MAPEL_REGULER_STANDAR = [
  { kodeMapel: 'mtk', namaMapel: 'Matematika' },
  { kodeMapel: 'bind', namaMapel: 'Bahasa Indonesia' },
  { kodeMapel: 'bing', namaMapel: 'Bahasa Inggris' },
  { kodeMapel: 'ipa', namaMapel: 'IPA' },
  { kodeMapel: 'ips', namaMapel: 'IPS' },
  { kodeMapel: 'ipas', namaMapel: 'IPAS' },
  { kodeMapel: 'fis', namaMapel: 'Fisika' },
  { kodeMapel: 'kim', namaMapel: 'Kimia' },
  { kodeMapel: 'bio', namaMapel: 'Biologi' },
  { kodeMapel: 'eko', namaMapel: 'Ekonomi' },
  { kodeMapel: 'geo', namaMapel: 'Geografi' },
  { kodeMapel: 'sos', namaMapel: 'Sosiologi' },
  { kodeMapel: 'sej', namaMapel: 'Sejarah' },
  { kodeMapel: 'pkn', namaMapel: 'PPKn' },
  { kodeMapel: 'prog_engc', namaMapel: 'English Course' },
];

const STATUS_META = {
  selesai: { label: 'Rapor Selesai', warna: '#16a34a', bg: '#dcfce7', ikon: CheckCircle2 },
  draft: { label: 'Draft Rapor', warna: '#b45309', bg: '#fef3c7', ikon: Clock3 },
  kosong: { label: 'Belum Diisi', warna: '#64748b', bg: '#f1f5f9', ikon: AlertCircle },
};

const KATEGORI_BADGE = {
  kuis_ai: { bg: '#ede9fe', color: '#5b21b6', border: '#ddd6fe' },
  pendampingan: { bg: '#ccfbf1', color: '#0f766e', border: '#99f6e4' },
  tugas: { bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe' },
  tryout: { bg: '#ffedd5', color: '#c2410c', border: '#fed7aa' },
  manual: { bg: '#fef3c7', color: '#92400e', border: '#fde68a' },
};

function bulanIniStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function hariIniStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function warnaSkor(n) {
  if (!Number.isFinite(n)) return { text: '#64748b', bg: '#f1f5f9', border: '#e2e8f0' };
  if (n >= 85) return { text: '#166534', bg: '#dcfce7', border: '#86efac' };
  if (n >= 75) return { text: '#1d4ed8', bg: '#dbeafe', border: '#93c5fd' };
  if (n >= 65) return { text: '#92400e', bg: '#fef3c7', border: '#fcd34d' };
  return { text: '#991b1b', bg: '#fee2e2', border: '#fca5a5' };
}

function fotoSiswaDari(s) {
  return String(s?.fotoUrl || s?.photoUrl || s?.foto || s?.avatarUrl || '').trim();
}

function AvatarSiswa({ siswa, size = 34, aktif = false, gradasi = false }) {
  const [gagalImg, setGagalImg] = useState(false);
  const url = fotoSiswaDari(siswa);
  const inisial = String(siswa?.nama || 'S').trim().slice(0, 2).toUpperCase();
  if (url && !gagalImg) {
    return (
      <img
        src={url}
        alt={siswa?.nama || 'Foto siswa'}
        onError={() => setGagalImg(true)}
        style={{
          width: size, height: size, borderRadius: 99, flexShrink: 0,
          objectFit: 'cover',
          border: aktif ? '2px solid #4f46e5' : '1.5px solid #cbd5e1',
          background: '#f1f5f9',
        }}
      />
    );
  }
  return (
    <div style={{
      width: size, height: size, borderRadius: 99, flexShrink: 0,
      background: gradasi ? 'linear-gradient(135deg,#4f46e5,#0d9488)' : (aktif ? '#4f46e5' : '#f1f5f9'),
      color: (gradasi || aktif) ? '#fff' : '#334155',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: Math.max(11, Math.round(size * 0.36)), fontWeight: 900,
    }}>
      {inisial}
    </div>
  );
}

/** Grafik SVG mini tren skor kronologis (terlama -> terbaru). */
function GrafikTrenMini({ aktivitas = [] }) {
  const krono = useMemo(
    () => [...(aktivitas || [])].filter((a) => Number.isFinite(a?.skor)).sort((a, b) => (a.ms || 0) - (b.ms || 0)).slice(-12),
    [aktivitas]
  );
  if (krono.length < 2) return null;

  const W = 440;
  const H = 86;
  const padX = 20;
  const padY = 14;
  const minV = Math.max(0, Math.min(...krono.map((k) => k.skor)) - 10);
  const maxV = Math.min(100, Math.max(...krono.map((k) => k.skor)) + 8);
  const span = Math.max(10, maxV - minV);

  const pts = krono.map((k, idx) => {
    const x = padX + (idx / (krono.length - 1)) * (W - padX * 2);
    const y = H - padY - ((k.skor - minV) / span) * (H - padY * 2);
    return { x, y, ...k };
  });
  const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const yKkm = H - padY - ((75 - minV) / span) * (H - padY * 2);

  return (
    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 12px', marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#334155' }}>📈 Tren Nilai ({krono.length} Asesmen Terakhir)</span>
        <span style={{ fontSize: 10.5, color: '#64748b' }}>Garis putus-putus = KKM 75</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 82, display: 'block' }}>
        {yKkm >= padY && yKkm <= H - padY && (
          <line x1={padX} y1={yKkm} x2={W - padX} y2={yKkm} stroke="#94a3b8" strokeDasharray="4 4" strokeWidth="1" />
        )}
        <polyline fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={poly} />
        {pts.map((p, i) => (
          <g key={p.uid || i}>
            <circle cx={p.x} cy={p.y} r="4" fill={p.skor >= 75 ? '#16a34a' : '#d97706'} stroke="#fff" strokeWidth="1.5" />
            <text x={p.x} y={Math.max(10, p.y - 7)} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1e293b">
              {p.skor}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function LaporanBelajarPage() {
  const navigate = useNavigate();
  const [guru, setGuru] = useState(() => {
    try { return JSON.parse(localStorage.getItem('teacherData') || 'null'); } catch { return null; }
  });

  const [cfg, setCfg] = useState(null);
  const [daftarMapel, setDaftarMapel] = useState([]);
  const [kodeMapelAktif, setKodeMapelAktif] = useState('');

  // Data mentah tracker (di-cache 15 menit di sessionStorage agar hemat kuota Firestore)
  const [rawData, setRawData] = useState(null);
  const [petaLaporan, setPetaLaporan] = useState({});
  const [memuat, setMemuat] = useState(true);
  const [pesanError, setPesanError] = useState('');

  // Filter daftar siswa (panel kiri)
  const [cariSiswa, setCariSiswa] = useState('');
  const [filterKelas, setFilterKelas] = useState('Semua');
  const [urutSiswa, setUrutSiswa] = useState('nama'); // 'nama' | 'nilai_tinggi' | 'perlu_perhatian' | 'belum_rapor'

  // Profil siswa terpilih (panel kanan — 1 alur berurutan: Langkah 1 Tracker Nilai -> Langkah 2 Capaian Rapor)
  const [terpilih, setTerpilih] = useState(null);
  const [filterKategori, setFilterKategori] = useState('semua');
  const [selectedUids, setSelectedUids] = useState(() => new Set());
  const bagianCapaianRef = useRef(null);
  const formTouchedRef = useRef(false);

  // Form Input Nilai Tambahan / Subjektif Tentor (grades)
  const [bukaFormNilai, setBukaFormNilai] = useState(false);
  const [nilaiBaru, setNilaiBaru] = useState({
    judul: '',
    jenis: 'Penilaian Subjektif Tentor',
    skor: '',
    tanggal: hariIniStr(),
    catatan: '',
  });
  const [menyimpanNilai, setMenyimpanNilai] = useState(false);
  const [pesanKuotaPilih, setPesanKuotaPilih] = useState('');

  // Form Capaian Rapor (laporan_belajar)
  const [form, setForm] = useState(null);
  const [menyimpan, setMenyimpan] = useState(false);
  const [pesanSimpan, setPesanSimpan] = useState('');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);
  const simpanTimer = useRef(null);

  useEffect(() => {
    if (!guru) navigate('/login-guru');
  }, [guru, navigate]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Sakelar periode laporan dari Admin (bila belum dibuka, tetap fallback ke bulan berjalan agar tentor tidak terblokir!)
  useEffect(() => {
    if (!guru) return undefined;
    const ref = doc(db, 'settings', 'global_config');
    const unsub = onSnapshot(ref, (snap) => {
      setCfg((snap.data() || {})[FIELD_LAPORAN_BELAJAR] || null);
    }, () => setCfg(null));
    return () => unsub();
  }, [guru]);

  const statusSakelar = pengisianDibuka(cfg);
  const periodeAktif = statusSakelar.dibuka && cfg?.periode ? cfg.periode : bulanIniStr();
  const periodeLabel = statusSakelar.dibuka && cfg?.periodeLabel
    ? cfg.periodeLabel
    : labelPeriodeManusiawi(periodeAktif);

  // Sinkronkan profil mapel guru terbaru dari Firestore (agar update mapel dari Admin langsung masuk tanpa logout)
  useEffect(() => {
    if (!guru?.id) return;
    let aktif = true;
    getDoc(doc(db, 'teachers', guru.id))
      .then((snap) => {
        if (!aktif || !snap.exists()) return;
        const fresh = { ...guru, ...snap.data(), id: snap.id };
        const lamaKey = JSON.stringify({ m: guru.mapel, k: guru.kodeMapel, d: guru.mapelDetails });
        const baruKey = JSON.stringify({ m: fresh.mapel, k: fresh.kodeMapel, d: fresh.mapelDetails });
        if (lamaKey !== baruKey) {
          setGuru(fresh);
          try { localStorage.setItem('teacherData', JSON.stringify(fresh)); } catch {}
        }
      })
      .catch(() => {});
    return () => { aktif = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guru?.id]);

  // Mapel yang diampu tentor (prioritaskan mapel reguler sebagai pilihan awal bila tentor punya reguler + English Course)
  useEffect(() => {
    if (!guru) return;
    const dm = mapelDiampuGuru(guru);
    setDaftarMapel(dm);
    setKodeMapelAktif((prev) => {
      if (prev) return prev;
      const regulerPertama = dm.find((m) => !isMapelEnglishCourse(m.kodeMapel, m.namaMapel));
      return regulerPertama?.kodeMapel || dm[0]?.kodeMapel || 'mtk';
    });
  }, [guru]);

  const mapelTambahanStandar = useMemo(() => {
    const sudahAdaKode = new Set(daftarMapel.map((m) => String(m.kodeMapel || '').toLowerCase()));
    const sudahAdaAlias = new Set(daftarMapel.map((m) => normalisasiAliasMapel(m.kodeMapel || m.namaMapel)));
    return MAPEL_REGULER_STANDAR.filter((m) => {
      const k = String(m.kodeMapel || '').toLowerCase();
      return !sudahAdaKode.has(k) && !sudahAdaAlias.has(normalisasiAliasMapel(k));
    });
  }, [daftarMapel]);

  const namaMapelAktif = useMemo(() => {
    const dariProfil = daftarMapel.find((m) => String(m.kodeMapel || '').toLowerCase() === String(kodeMapelAktif || '').toLowerCase());
    if (dariProfil?.namaMapel) return dariProfil.namaMapel;
    const dariStandar = MAPEL_REGULER_STANDAR.find((m) => String(m.kodeMapel || '').toLowerCase() === String(kodeMapelAktif || '').toLowerCase());
    if (dariStandar?.namaMapel) return dariStandar.namaMapel;
    return namaMapelGuru(guru, kodeMapelAktif) || kodeMapelAktif || 'Mapel';
  }, [guru, daftarMapel, kodeMapelAktif]);

  // Muat data mentah tracker + laporan_belajar (pakai cache sessionStorage 15 menit agar hemat kuota)
  const muatSemuaData = useCallback(async (paksaSegar = false) => {
    if (!guru || !kodeMapelAktif) {
      setMemuat(false);
      return;
    }
    setMemuat(true);
    setPesanError('');

    let dataDasar = null;
    if (!paksaSegar) {
      try {
        const cached = JSON.parse(sessionStorage.getItem(KEY_CACHE_TRACKER) || 'null');
        if (cached && Date.now() - Number(cached.t || 0) < TTL_CACHE_TRACKER_MS && Array.isArray(cached.siswa)) {
          dataDasar = cached;
        }
      } catch {}
    }

    try {
      const tugasLaporan = getDocs(query(collection(db, KOLEKSI_LAPORAN), where('periode', '==', periodeAktif)))
        .catch(() => ({ docs: [] }));

      if (!dataDasar) {
        const [
          snapSiswa,
          snapKuis,
          snapTerbitan,
          snapTugas,
          snapSesi,
          snapPaket,
          snapGrades,
          snapAbsen,
          snapLaporan,
        ] = await Promise.all([
          getDocs(collection(db, 'students')),
          getDocs(collection(db, 'jawaban_kuis')).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'gemilang_hasil_terbitan_siswa')).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'jawaban_tugas')).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'tryout_sesi')).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'tryout_paket')).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'grades')).catch(() => ({ docs: [] })),
          getDocs(collection(db, 'attendance')).catch(() => ({ docs: [] })),
          tugasLaporan,
        ]);

        const mapSnap = (s) => (s.docs || []).map((d) => ({ id: d.id, ...d.data() }));
        dataDasar = {
          t: Date.now(),
          siswa: mapSnap(snapSiswa),
          kuis: mapSnap(snapKuis),
          terbitan: mapSnap(snapTerbitan),
          tugas: mapSnap(snapTugas),
          tryout: mapSnap(snapSesi),
          paket: mapSnap(snapPaket),
          grades: mapSnap(snapGrades),
          absensi: mapSnap(snapAbsen),
        };
        try {
          sessionStorage.setItem(KEY_CACHE_TRACKER, JSON.stringify(dataDasar));
        } catch {}

        const peta = {};
        const aliasAktif = normalisasiAliasMapel(kodeMapelAktif);
        for (const d of (snapLaporan.docs || [])) {
          const x = d.data();
          const kDok = String(x.kodeMapel || '').toLowerCase();
          if (kDok === String(kodeMapelAktif).toLowerCase() || (aliasAktif && normalisasiAliasMapel(kDok) === aliasAktif)) {
            const dok = { id: d.id, ...x };
            if (x.studentId) peta[String(x.studentId)] = dok;
            if (x.studentNim) peta[String(x.studentNim)] = dok;
          }
        }
        setPetaLaporan(peta);
      } else {
        const snapLaporan = await tugasLaporan;
        const peta = {};
        const aliasAktif = normalisasiAliasMapel(kodeMapelAktif);
        for (const d of (snapLaporan.docs || [])) {
          const x = d.data();
          const kDok = String(x.kodeMapel || '').toLowerCase();
          if (kDok === String(kodeMapelAktif).toLowerCase() || (aliasAktif && normalisasiAliasMapel(kDok) === aliasAktif)) {
            const dok = { id: d.id, ...x };
            if (x.studentId) peta[String(x.studentId)] = dok;
            if (x.studentNim) peta[String(x.studentNim)] = dok;
          }
        }
        setPetaLaporan(peta);
      }

      setRawData(dataDasar);
    } catch (e) {
      console.error('Gagal memuat data tracker siswa:', e);
      setPesanError('Sebagian data belum termuat dari server. Klik "Segarkan Data" jika koneksi sudah normal.');
    } finally {
      setMemuat(false);
    }
  }, [guru, kodeMapelAktif, periodeAktif]);

  useEffect(() => {
    muatSemuaData(false);
  }, [muatSemuaData]);

  // Daftar siswa yang terdaftar pada mapel aktif tentor + jaring pengaman dari riwayat absensi kelas tentor
  const daftarSiswaMapel = useMemo(() => {
    if (!rawData?.siswa || !guru || !kodeMapelAktif) return [];
    const guruMapel = {
      ...guru,
      kodeMapel: kodeMapelAktif,
      mapelDetails: [{ kodeMapel: kodeMapelAktif, namaMapel: namaMapelAktif }],
    };
    const hasilUtama = filterSiswaUntukGuru(rawData.siswa, guruMapel);
    const petaId = new Map(hasilUtama.map((s) => [s.id, s]));

    // Jaring pengaman: bila ada siswa aktif yang nyata-nyata diajar oleh tentor ini di mapel aktif
    // (tercatat di absensi kelas tentor), ikut tampilkan meski admin lupa mencentang enrolledSubjects.
    const isEc = isMapelEnglishCourse(kodeMapelAktif, namaMapelAktif);
    const idGuruSet = new Set(
      [guru.id, guru.guruId, guru.docId].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)
    );
    const namaGuruNorm = String(guru.nama || '').trim().toLowerCase();
    const siswaByKey = new Map();
    for (const s of rawData.siswa) {
      if (s?.id) siswaByKey.set(String(s.id), s);
      if (s?.studentId) siswaByKey.set(String(s.studentId), s);
    }

    for (const ab of (rawData.absensi || [])) {
      const tId = String(ab.teacherId || '').trim().toLowerCase();
      const tNama = String(ab.teacherName || '').trim().toLowerCase();
      const milikGuruIni = (tId && idGuruSet.has(tId)) || (namaGuruNorm && tNama && tNama === namaGuruNorm);
      if (!milikGuruIni) continue;
      if (!cocokMapelAktif(ab, kodeMapelAktif, namaMapelAktif)) continue;

      const s = siswaByKey.get(String(ab.studentDocId || '')) || siswaByKey.get(String(ab.studentId || '')) || siswaByKey.get(String(ab.nim || ''));
      if (!s || petaId.has(s.id)) continue;
      if (!siswaAktif(s, Date.now(), { isEnglishCourse: isEc })) continue;
      petaId.set(s.id, s);
    }

    return [...petaId.values()].sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''), 'id'));
  }, [rawData, guru, kodeMapelAktif, namaMapelAktif]);

  // Bangun tracker lengkap per siswa khusus mapel aktif
  const petaTracker = useMemo(() => {
    if (!rawData || daftarSiswaMapel.length === 0) return {};
    return bangunTrackerSiswaMapel({
      daftarSiswa: daftarSiswaMapel,
      kodeMapelAktif,
      namaMapelAktif,
      kuisList: rawData.kuis,
      terbitanList: rawData.terbitan,
      tugasList: rawData.tugas,
      tryoutList: rawData.tryout,
      paketList: rawData.paket,
      gradesList: rawData.grades,
      absensiList: rawData.absensi,
    });
  }, [rawData, daftarSiswaMapel, kodeMapelAktif, namaMapelAktif]);

  // Pilihan kelas unik dari siswa mapel aktif
  const opsiKelas = useMemo(() => {
    const set = new Set();
    daftarSiswaMapel.forEach((s) => {
      const k = String(s.kelasSekolah || s.kelas || '').trim();
      if (k) set.add(k);
    });
    return ['Semua', ...[...set].sort()];
  }, [daftarSiswaMapel]);

  const statusSiswa = useCallback((s) => {
    const dok = petaLaporan[s.id] || (s.studentId ? petaLaporan[s.studentId] : null);
    return statusPengisianSiswa(dok);
  }, [petaLaporan]);

  // Daftar siswa tersaring & terurut (panel kiri)
  const siswaTampil = useMemo(() => {
    const q = cariSiswa.trim().toLowerCase();
    const list = daftarSiswaMapel.filter((s) => {
      if (filterKelas !== 'Semua') {
        const k = String(s.kelasSekolah || s.kelas || '').trim();
        if (k !== filterKelas) return false;
      }
      if (!q) return true;
      return (
        String(s.nama || '').toLowerCase().includes(q)
        || String(s.studentId || s.nim || '').toLowerCase().includes(q)
        || String(s.kelasSekolah || s.kelas || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const ra = petaTracker[a.id]?.ringkasan?.rataRata;
      const rb = petaTracker[b.id]?.ringkasan?.rataRata;
      if (urutSiswa === 'nilai_tinggi') {
        return (rb ?? -1) - (ra ?? -1) || String(a.nama || '').localeCompare(String(b.nama || ''));
      }
      if (urutSiswa === 'perlu_perhatian') {
        const sa = ra ?? 999;
        const sb = rb ?? 999;
        return sa - sb || String(a.nama || '').localeCompare(String(b.nama || ''));
      }
      if (urutSiswa === 'belum_rapor') {
        const rank = { kosong: 0, draft: 1, selesai: 2 };
        return (rank[statusSiswa(a)] ?? 0) - (rank[statusSiswa(b)] ?? 0) || String(a.nama || '').localeCompare(String(b.nama || ''));
      }
      return String(a.nama || '').localeCompare(String(b.nama || ''));
    });
  }, [daftarSiswaMapel, cariSiswa, filterKelas, urutSiswa, petaTracker, statusSiswa]);

  const progres = useMemo(() => progresPengisian(daftarSiswaMapel, petaLaporan), [daftarSiswaMapel, petaLaporan]);

  // Buka profil 1 siswa:
  // - Bila rapor siswa sudah punya 3 nilai resmi tersimpan, pakai kembali 3 nilai itu.
  // - Jika belum, otomatis rekomendasikan TEPAT 3 nilai terbaik dari tracker (atau semua bila < 3).
  const bukaSiswa = useCallback((s) => {
    formTouchedRef.current = false;
    setTerpilih(s);
    setFilterKategori('semua');
    setBukaFormNilai(false);
    setPesanKuotaPilih('');
    const tracker = petaTracker[s.id];
    const semuaAkt = tracker?.aktivitas || [];
    const uidTersedia = new Set(semuaAkt.map((a) => a.uid));
    const dok = petaLaporan[s.id] || (s.studentId ? petaLaporan[s.studentId] : null);

    let awalUids = [];
    if (Array.isArray(dok?.nilaiResmiTiga) && dok.nilaiResmiTiga.length === TARGET_NILAI_RAPOR) {
      awalUids = dok.nilaiResmiTiga.map((x) => x.uid).filter((u) => uidTersedia.has(u));
    }
    if (awalUids.length < Math.min(TARGET_NILAI_RAPOR, semuaAkt.length)) {
      awalUids = pilihRekomendasiTigaNilai(semuaAkt, 'terbaik');
    }
    setSelectedUids(new Set(awalUids));

    setForm(dok
      ? { capaian: { ...capaianKosong(), ...(dok.capaian || {}) }, catatanGuru: dok.catatanGuru || '', pengayaan: dok.pengayaan || '' }
      : { capaian: capaianKosong(), catatanGuru: '', pengayaan: '' });
    setPesanSimpan('');
  }, [petaTracker, petaLaporan]);

  const tutupForm = () => {
    setTerpilih(null);
    setForm(null);
    setBukaFormNilai(false);
  };

  // Tracker siswa terpilih + subset yang dicentang tentor
  const trackerTerpilih = terpilih ? (petaTracker[terpilih.id] || { aktivitas: [], kehadiran: { hadir: 0, izin: 0, sakit: 0, alpha: 0, total: 0 }, ringkasan: hitungAnalisisAktivitas([]) }) : null;

  const aktivitasTerfilter = useMemo(() => {
    const arr = trackerTerpilih?.aktivitas || [];
    if (filterKategori === 'semua') return arr;
    return arr.filter((a) => a.kategori === filterKategori);
  }, [trackerTerpilih, filterKategori]);

  const aktivitasTerpilih = useMemo(() => {
    const arr = trackerTerpilih?.aktivitas || [];
    return arr.filter((a) => selectedUids.has(a.uid));
  }, [trackerTerpilih, selectedUids]);

  const analisisTerpilih = useMemo(
    () => hitungAnalisisAktivitas(aktivitasTerpilih, trackerTerpilih?.kehadiran),
    [aktivitasTerpilih, trackerTerpilih]
  );

  const validasi3 = useMemo(
    () => validasiTigaNilaiRapor(aktivitasTerpilih),
    [aktivitasTerpilih]
  );

  const rekomendasiUidSet = useMemo(
    () => new Set(pilihRekomendasiTigaNilai(trackerTerpilih?.aktivitas || [], 'terbaik')),
    [trackerTerpilih]
  );

  // Toggle centang satu nilai di tracker (dibatasi ketat maksimal 3 nilai resmi rapor)
  const toggleUid = (uid) => {
    setPesanKuotaPilih('');
    setSelectedUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
        return next;
      }
      if (next.size >= TARGET_NILAI_RAPOR) {
        setPesanKuotaPilih(`Standar rapor adalah TEPAT ${TARGET_NILAI_RAPOR} nilai resmi. Lepas 1 centang terlebih dahulu jika ingin menukar pilihan.`);
        return prev;
      }
      next.add(uid);
      return next;
    });
  };

  const terapkanRekomendasiCepat = (mode) => {
    setPesanKuotaPilih('');
    const uids = pilihRekomendasiTigaNilai(trackerTerpilih?.aktivitas || [], mode);
    setSelectedUids(new Set(uids));
  };

  // Tambah Nilai Tambahan (UAS / Ulangan / Buku Besar) -> simpan ke koleksi `grades`
  const handleSimpanNilaiTambahan = async (e) => {
    e.preventDefault();
    if (!terpilih || !guru) return;
    const skorAngka = Number(nilaiBaru.skor);
    if (!nilaiBaru.judul.trim()) return alert('Mohon isi judul/topik penilaian (mis. UAS Semester 1 / Ulangan Bab 3).');
    if (!Number.isFinite(skorAngka) || skorAngka < 0 || skorAngka > 100) return alert('Nilai harus berupa angka 0 sampai 100.');

    setMenyimpanNilai(true);
    try {
      const dokBaru = {
        studentId: terpilih.studentId || terpilih.id,
        studentDocId: terpilih.id,
        studentNim: terpilih.studentId || terpilih.nim || '',
        studentName: terpilih.nama || '',
        mapel: namaMapelAktif,
        kodeMapel: kodeMapelAktif,
        topik: nilaiBaru.judul.trim(),
        judul: nilaiBaru.judul.trim(),
        jenis: nilaiBaru.jenis || 'UAS',
        nilai: Math.round(skorAngka),
        score: Math.round(skorAngka),
        catatan: nilaiBaru.catatan.trim(),
        tanggal: nilaiBaru.tanggal || hariIniStr(),
        teacherId: guru.id || '',
        teacherName: guru.nama || '',
        sumber: 'input_tracker_tentor',
      };
      const ref = await addDoc(collection(db, 'grades'), {
        ...dokBaru,
        createdAt: serverTimestamp(),
      });
      const itemLokal = { id: ref.id, ...dokBaru, createdAt: new Date().toISOString() };
      setRawData((prev) => {
        if (!prev) return prev;
        const next = { ...prev, grades: [itemLokal, ...(prev.grades || [])] };
        try { sessionStorage.setItem(KEY_CACHE_TRACKER, JSON.stringify(next)); } catch {}
        return next;
      });
      // Otomatis centang nilai baru ini bila slot 3 nilai resmi belum penuh
      setSelectedUids((prev) => {
        if (prev.size < TARGET_NILAI_RAPOR) return new Set([...prev, `grade_${ref.id}`]);
        return prev;
      });
      setNilaiBaru({ judul: '', jenis: 'Penilaian Subjektif Tentor', skor: '', tanggal: hariIniStr(), catatan: '' });
      setBukaFormNilai(false);
    } catch (err) {
      alert(`Gagal menyimpan nilai tambahan: ${err?.message || err}`);
    } finally {
      setMenyimpanNilai(false);
    }
  };

  // Hapus nilai manual yang diinput tentor
  const handleHapusNilaiManual = async (item) => {
    if (!item?.docId || !item?.bisaHapus) return;
    if (!window.confirm(`Hapus nilai "${item.judul}" (${item.skor}) dari tracker siswa ini?`)) return;
    try {
      await deleteDoc(doc(db, 'grades', item.docId));
      setRawData((prev) => {
        if (!prev) return prev;
        const next = { ...prev, grades: (prev.grades || []).filter((g) => g.id !== item.docId) };
        try { sessionStorage.setItem(KEY_CACHE_TRACKER, JSON.stringify(next)); } catch {}
        return next;
      });
      setSelectedUids((prev) => {
        const next = new Set(prev);
        next.delete(item.uid);
        return next;
      });
    } catch (err) {
      alert(`Gagal menghapus nilai: ${err?.message || err}`);
    }
  };

  // Terapkan analisis nilai terpilih ke Langkah 2 (Form Capaian Rapor) + gulir halus ke bawah
  const terapkanNilaiTerpilihKeRapor = ({ gulirKeCapaian = true, timpaCatatan = false } = {}) => {
    if (!terpilih || !form) return;
    formTouchedRef.current = true;
    const draf = susunDrafCatatanDariTracker({
      namaSiswa: terpilih.nama,
      namaMapel: namaMapelAktif,
      aktivitasTerpilih,
      kehadiran: trackerTerpilih?.kehadiran,
    });
    setForm((f) => ({
      ...f,
      capaian: {
        ...f.capaian,
        pemahaman: {
          ...f.capaian.pemahaman,
          predikat: draf.predikatPemahaman || f.capaian.pemahaman.predikat,
        },
        perkembangan: {
          ...f.capaian.perkembangan,
          predikat: f.capaian.perkembangan.predikat || draf.predikatPerkembangan,
        },
      },
      catatanGuru: (timpaCatatan || !String(f.catatanGuru || '').trim()) ? draf.catatanGuru : f.catatanGuru,
      pengayaan: (timpaCatatan || !String(f.pengayaan || '').trim()) ? draf.pengayaan : f.pengayaan,
    }));
    if (gulirKeCapaian) {
      setTimeout(() => {
        bagianCapaianRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  // Simpan Capaian Rapor (`laporan_belajar`) — WAJIB tepat 3/3 nilai resmi!
  const simpan = useCallback(async (data, { senyap = false } = {}) => {
    if (!guru || !terpilih || !periodeAktif || !kodeMapelAktif) return false;
    if (!validasi3.sah) {
      if (!senyap) {
        setPesanSimpan(`🔒 Gagal simpan: ${validasi3.pesan}`);
        alert(`🔒 Belum bisa menyimpan rapor!\n\n${validasi3.pesan}`);
      }
      return false;
    }
    setMenyimpan(true);
    try {
      const dok = bentukDokumenLaporan({
        periode: periodeAktif,
        periodeLabel,
        studentId: terpilih.id,
        studentName: terpilih.nama || '',
        studentKelas: terpilih.kelasSekolah || terpilih.kelas || '',
        jenjang: terpilih.jenjang || '',
        kodeMapel: kodeMapelAktif,
        namaMapel: namaMapelAktif,
        teacherId: guru.id || '',
        teacherName: guru.nama || '',
        capaian: data.capaian,
        catatanGuru: data.catatanGuru,
        pengayaan: data.pengayaan,
      });

      const nilaiResmiTiga = aktivitasTerpilih.slice(0, TARGET_NILAI_RAPOR).map((a) => ({
        uid: a.uid,
        judul: a.judul,
        skor: a.skor,
        kategori: a.kategori,
        labelKategori: a.labelKategori,
        tanggal: a.tanggal,
        rincian: a.rincian || '',
      }));
      const rataRataResmi = analisisTerpilih.rataRata;
      const predikatResmi = analisisTerpilih.predikat;

      const payloadSimpan = {
        ...dok,
        studentNim: terpilih.studentId || terpilih.nim || '',
        nilaiResmiTiga,
        rataRataResmi,
        predikatResmi,
        ringkasanTracker: {
          jumlahNilaiDipilih: nilaiResmiTiga.length,
          rataRataDipilih: rataRataResmi,
          tertinggi: analisisTerpilih.tertinggi,
          terendah: analisisTerpilih.terendah,
          daftarJudul: nilaiResmiTiga.map((a) => `${a.judul} (${a.skor})`),
        },
        diperbaruiAt: serverTimestamp(),
      };

      await setDoc(doc(db, KOLEKSI_LAPORAN, kunciDokLaporan(periodeAktif, terpilih.id, kodeMapelAktif)), payloadSimpan, { merge: true });

      const dokCache = { ...payloadSimpan, diperbaruiAt: new Date().toISOString() };
      setPetaLaporan((prev) => ({
        ...prev,
        [terpilih.id]: { ...prev[terpilih.id], ...dokCache },
        ...(terpilih.studentId ? { [terpilih.studentId]: { ...prev[terpilih.studentId], ...dokCache } } : {}),
      }));
      if (!senyap) setPesanSimpan(`✅ Tersimpan ${new Date().toLocaleTimeString('id-ID')} · 3/3 Nilai Resmi (Rata-rata ${rataRataResmi}) · status: ${dok.status}`);
      return true;
    } catch (e) {
      setPesanSimpan(`Gagal menyimpan: ${e.message}`);
      return false;
    } finally {
      setMenyimpan(false);
    }
  }, [guru, terpilih, periodeAktif, periodeLabel, kodeMapelAktif, namaMapelAktif, analisisTerpilih, aktivitasTerpilih, validasi3]);

  // Auto-draft simpan hanya bila 3/3 nilai resmi sudah sah & form disentuh tentor
  useEffect(() => {
    if (!form || !terpilih || !formTouchedRef.current || !validasi3.sah) return undefined;
    if (simpanTimer.current) clearTimeout(simpanTimer.current);
    simpanTimer.current = setTimeout(() => { simpan(form, { senyap: true }); }, 1500);
    return () => { if (simpanTimer.current) clearTimeout(simpanTimer.current); };
  }, [form, terpilih, validasi3.sah, simpan]);

  const ubahPredikat = (key, huruf) => {
    if (!validasi3.sah) return;
    formTouchedRef.current = true;
    setForm((f) => ({
      ...f,
      capaian: {
        ...f.capaian,
        [key]: { ...f.capaian[key], predikat: f.capaian[key].predikat === huruf ? '' : huruf },
      },
    }));
  };

  const toggleDeskriptor = (key, id) => {
    if (!validasi3.sah) return;
    formTouchedRef.current = true;
    setForm((f) => {
      const cur = f.capaian[key].deskriptor || [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      return { ...f, capaian: { ...f.capaian, [key]: { ...f.capaian[key], deskriptor: next } } };
    });
  };

  const simpanDanLanjutBerikutnya = async () => {
    if (!form || !terpilih) return;
    const ok = await simpan(form);
    if (!ok) return;
    const idx = siswaTampil.findIndex((s) => s.id === terpilih.id);
    const berikutnya = idx >= 0 && idx + 1 < siswaTampil.length ? siswaTampil[idx + 1] : null;
    if (berikutnya) {
      bukaSiswa(berikutnya);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (!guru) return null;

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc' }}>
      <SidebarGuru />
      <div style={{ flex: 1, marginLeft: isMobile ? 0 : 216, padding: isMobile ? 12 : 22, minWidth: 0 }}>
        {/* Header atas */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div>
            <button type="button" onClick={() => navigate('/guru/dashboard')} style={{ background: 'none', border: 'none', color: '#4338ca', cursor: 'pointer', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 4, marginBottom: 6, padding: 0 }}>
              <ChevronLeft size={14} /> Kembali ke Dashboard
            </button>
            <h1 style={{ margin: '0 0 4px', fontSize: isMobile ? 18 : 21, fontWeight: 900, color: '#0f172a' }}>
              📊 Profil &amp; Tracker Siswa — {namaMapelAktif}
            </h1>
            <div style={{ fontSize: 12.5, color: '#475569' }}>
              Pantau riwayat kuis kelas, latihan pendampingan, tugas, dan kehadiran tiap siswa khusus mapel Anda, analisis nilainya, lalu input ke Rapor Digital.
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>📘 Mapel:</span>
              <select
                value={kodeMapelAktif}
                onChange={(e) => { setKodeMapelAktif(e.target.value); setTerpilih(null); setForm(null); }}
                style={{ padding: '7px 12px', borderRadius: 9, border: '1.5px solid #4f46e5', background: '#fff', fontSize: 12.5, fontWeight: 800, color: '#3730a3', cursor: 'pointer' }}
              >
                {daftarMapel.length > 0 && (
                  <optgroup label="Mapel di Profil Anda">
                    {daftarMapel.map((m) => (
                      <option key={m.kodeMapel} value={m.kodeMapel}>{m.namaMapel || m.kodeMapel}</option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Pilih Mapel Reguler Lainnya">
                  {mapelTambahanStandar.map((m) => (
                    <option key={m.kodeMapel} value={m.kodeMapel}>{m.namaMapel}</option>
                  ))}
                </optgroup>
              </select>
            </div>
            <button
              type="button"
              onClick={() => muatSemuaData(true)}
              disabled={memuat}
              style={{
                padding: '7px 12px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#fff',
                color: '#334155', fontSize: 12, fontWeight: 700, cursor: memuat ? 'wait' : 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 6,
              }}
            >
              <RefreshCw size={13} className={memuat ? 'spin' : ''} /> Segarkan Data
            </button>
          </div>
        </div>

        {/* Bar status periode + progres rapor */}
        <div style={{
          background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 14px',
          marginBottom: 14, display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{
              fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 99,
              background: statusSakelar.dibuka ? '#dcfce7' : '#eef2ff',
              color: statusSakelar.dibuka ? '#166534' : '#3730a3',
              border: `1px solid ${statusSakelar.dibuka ? '#86efac' : '#c7d2fe'}`,
            }}>
              {statusSakelar.dibuka ? `🟢 Periode Rapor Dibuka: ${periodeLabel}` : `📌 Mode Pantau & Siapkan Rapor · ${periodeLabel}`}
            </span>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              <b>{daftarSiswaMapel.length}</b> siswa terdaftar di <b>{namaMapelAktif}</b>
            </span>
          </div>
          <div style={{ minWidth: 200, flex: '0 1 240px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
              <span style={{ color: '#475569' }}>Progres Rapor {periodeLabel}</span>
              <span style={{ color: progres.semuaSelesai ? '#16a34a' : '#4338ca' }}>{progres.selesai}/{progres.total} selesai</span>
            </div>
            <div style={{ height: 7, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${progres.persenSelesai}%`, background: progres.semuaSelesai ? '#16a34a' : '#4f46e5', transition: 'width .3s' }} />
            </div>
          </div>
        </div>

        {pesanError && (
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', borderRadius: 10, padding: '8px 12px', fontSize: 12, marginBottom: 12 }}>
            ⚠️ {pesanError}
          </div>
        )}

        {/* Layout 2 Kolom: Daftar Siswa (Kiri) + Profil & Tracker Siswa (Kanan) */}
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* PANEL KIRI: DAFTAR SISWA MAPEL */}
          <div style={{ flex: '1 1 300px', minWidth: 280, maxWidth: isMobile ? '100%' : 350, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                <ClipboardList size={15} color="#4338ca" /> Daftar Siswa ({siswaTampil.length})
              </div>
            </div>

            {/* Search + Filter Kelas + Urut */}
            <div style={{ position: 'relative', marginBottom: 8 }}>
              <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: 10, top: 9 }} />
              <input
                type="text"
                value={cariSiswa}
                onChange={(e) => setCariSiswa(e.target.value)}
                placeholder="Cari nama atau ID siswa..."
                style={{ width: '100%', padding: '7px 10px 7px 30px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              <select value={filterKelas} onChange={(e) => setFilterKelas(e.target.value)} style={{ flex: 1, padding: '5px 7px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 11.5 }}>
                {opsiKelas.map((k) => <option key={k} value={k}>{k === 'Semua' ? 'Semua Kelas' : k}</option>)}
              </select>
              <select value={urutSiswa} onChange={(e) => setUrutSiswa(e.target.value)} style={{ flex: 1, padding: '5px 7px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 11.5 }}>
                <option value="nama">Urut: Nama A–Z</option>
                <option value="nilai_tinggi">Nilai Tertinggi</option>
                <option value="perlu_perhatian">Perlu Perhatian</option>
                <option value="belum_rapor">Belum Diisi Rapor</option>
              </select>
            </div>

            {memuat ? (
              <div style={{ fontSize: 12, color: '#64748b', padding: 16, textAlign: 'center' }}>
                <Loader2 size={16} className="spin" style={{ verticalAlign: -3, marginRight: 6 }} /> Memuat tracker siswa…
              </div>
            ) : siswaTampil.length === 0 ? (
              <div style={{ fontSize: 12, color: '#64748b', padding: 14, background: '#f8fafc', borderRadius: 8, lineHeight: 1.5 }}>
                Tidak ada siswa yang cocok. Siswa tampil di sini bila terdaftar di mapel <b>{namaMapelAktif}</b> dan berstatus aktif.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '66vh', overflowY: 'auto', paddingRight: 2 }}>
                {siswaTampil.map((s) => {
                  const st = statusSiswa(s);
                  const meta = STATUS_META[st];
                  const Ikon = meta.ikon;
                  const aktif = terpilih?.id === s.id;
                  const ring = petaTracker[s.id]?.ringkasan;
                  const ws = warnaSkor(ring?.rataRata);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => bukaSiswa(s)}
                      style={{
                        textAlign: 'left', padding: '10px 11px', borderRadius: 10, cursor: 'pointer',
                        border: `1.5px solid ${aktif ? '#4f46e5' : '#e2e8f0'}`,
                        background: aktif ? '#eef2ff' : '#fff',
                        display: 'flex', alignItems: 'center', gap: 9, transition: 'all .15s',
                      }}
                    >
                      <AvatarSiswa siswa={s} size={36} aktif={aktif} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {s.nama}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#64748b', display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                          <span>{s.kelasSekolah || s.kelas || '—'}</span>
                          <span>·</span>
                          <span>{ring?.jumlah || 0} nilai</span>
                          <span>·</span>
                          <span style={{ color: meta.warna, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                            <Ikon size={11} /> {st === 'selesai' ? 'Selesai' : (st === 'draft' ? 'Draft' : 'Belum')}
                          </span>
                        </div>
                      </div>
                      <div style={{
                        minWidth: 38, textAlign: 'center', padding: '3px 7px', borderRadius: 8,
                        background: ws.bg, color: ws.text, border: `1px solid ${ws.border}`,
                        fontSize: 12, fontWeight: 900,
                      }}>
                        {ring?.rataRata ?? '—'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* PANEL KANAN: PROFIL LENGKAP & TRACKER SISWA */}
          <div style={{ flex: '2.2 1 520px', minWidth: 320 }}>
            {!terpilih ? (
              <div style={{ background: '#fff', border: '1.5px dashed #cbd5e1', borderRadius: 14, padding: '48px 24px', textAlign: 'center', color: '#64748b' }}>
                <BarChart3 size={34} color="#6366f1" style={{ marginBottom: 10 }} />
                <div style={{ fontSize: 15, fontWeight: 800, color: '#1e293b', marginBottom: 4 }}>
                  Pilih Siswa untuk Membuka Profil &amp; Tracker {namaMapelAktif}
                </div>
                <div style={{ fontSize: 12.5, maxWidth: 440, margin: '0 auto', lineHeight: 1.55 }}>
                  Klik salah satu nama siswa di sebelah kiri untuk melihat seluruh riwayat pengerjaan kuis kelas, latihan pendampingan, tugas, try out, kehadiran, input nilai tambahan, dan pengisian rapor.
                </div>
              </div>
            ) : (
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: isMobile ? 14 : 18 }}>
                {/* HEADER PROFIL SISWA */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingBottom: 14, borderBottom: '1px solid #e2e8f0', marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <AvatarSiswa siswa={terpilih} size={52} gradasi />
                    <div>
                      <div style={{ fontSize: 17, fontWeight: 900, color: '#0f172a' }}>{terpilih.nama}</div>
                      <div style={{ fontSize: 11.5, color: '#64748b', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 2 }}>
                        <span>ID: <b>{terpilih.studentId || terpilih.nim || terpilih.id.slice(0, 8)}</b></span>
                        <span>·</span>
                        <span>{terpilih.kelasSekolah || terpilih.kelas || '—'}{terpilih.jenjang ? ` (${terpilih.jenjang})` : ''}</span>
                        <span>·</span>
                        <span style={{ background: '#eef2ff', color: '#3730a3', padding: '1px 8px', borderRadius: 99, fontWeight: 700 }}>
                          📚 {namaMapelAktif}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBukaFormNilai((v) => !v)}
                    style={{
                      padding: '8px 13px', borderRadius: 9, border: 'none',
                      background: bukaFormNilai ? '#e2e8f0' : '#0d9488',
                      color: bukaFormNilai ? '#334155' : '#fff',
                      fontSize: 12, fontWeight: 800, cursor: 'pointer',
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                    }}
                  >
                    {bukaFormNilai ? <><X size={14} /> Tutup Form Nilai</> : <><Plus size={14} /> Input Nilai Tambahan</>}
                  </button>
                </div>

                {/* FORM INLINE TAMBAH NILAI MANUAL (langsung masuk `grades` & tracker!) */}
                {bukaFormNilai && (
                  <form onSubmit={handleSimpanNilaiTambahan} style={{ background: '#f0fdfa', border: '1.5px solid #5eead4', borderRadius: 12, padding: 14, marginBottom: 14 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#0f766e', marginBottom: 8 }}>
                      ➕ Input Nilai Tambahan — {terpilih.nama} ({namaMapelAktif})
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr 90px 135px', gap: 8, marginBottom: 8 }}>
                      <input
                        type="text"
                        placeholder="Judul / Topik (mis. UAS Semester 1, Ulangan Bab 3)"
                        value={nilaiBaru.judul}
                        onChange={(e) => setNilaiBaru((n) => ({ ...n, judul: e.target.value }))}
                        style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #99f6e4', fontSize: 12.5, background: '#fff' }}
                        required
                      />
                      <select
                        value={nilaiBaru.jenis}
                        onChange={(e) => setNilaiBaru((n) => ({ ...n, jenis: e.target.value }))}
                        style={{ padding: '7px 8px', borderRadius: 8, border: '1px solid #99f6e4', fontSize: 12.5, background: '#fff' }}
                      >
                        <option value="Penilaian Subjektif Tentor">Penilaian Subjektif Tentor</option>
                        <option value="Observasi Kelas">Observasi Kelas</option>
                        <option value="Latihan Buku Besar">Latihan Buku Besar</option>
                        <option value="UAS">UAS / PAS</option>
                        <option value="UTS">UTS / PTS</option>
                        <option value="Ulangan Harian">Ulangan Harian</option>
                        <option value="Kuis Offline">Kuis Offline</option>
                        <option value="Tugas">Tugas</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        placeholder="Nilai"
                        value={nilaiBaru.skor}
                        onChange={(e) => setNilaiBaru((n) => ({ ...n, skor: e.target.value }))}
                        style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #99f6e4', fontSize: 12.5, fontWeight: 800, background: '#fff' }}
                        required
                      />
                      <input
                        type="date"
                        value={nilaiBaru.tanggal}
                        onChange={(e) => setNilaiBaru((n) => ({ ...n, tanggal: e.target.value }))}
                        style={{ padding: '7px 8px', borderRadius: 8, border: '1px solid #99f6e4', fontSize: 12, background: '#fff' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        type="text"
                        placeholder="Catatan singkat (opsional, mis. rapi & cepat menyelesaikan soal cerita)"
                        value={nilaiBaru.catatan}
                        onChange={(e) => setNilaiBaru((n) => ({ ...n, catatan: e.target.value }))}
                        style={{ flex: '1 1 240px', padding: '7px 10px', borderRadius: 8, border: '1px solid #99f6e4', fontSize: 12, background: '#fff' }}
                      />
                      <button
                        type="submit"
                        disabled={menyimpanNilai}
                        style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#0f766e', color: '#fff', fontSize: 12, fontWeight: 800, cursor: menyimpanNilai ? 'wait' : 'pointer' }}
                      >
                        {menyimpanNilai ? 'Menyimpan…' : '💾 Simpan ke Tracker & Rapor'}
                      </button>
                    </div>
                  </form>
                )}

                {/* 4 KARTU KPI KHUSUS MAPEL */}
                {(() => {
                  const r = trackerTerpilih?.ringkasan || {};
                  const kh = trackerTerpilih?.kehadiran || { hadir: 0, total: 0 };
                  const ws = warnaSkor(r.rataRata);
                  const jmlKuis = (trackerTerpilih?.aktivitas || []).filter((a) => a.kategori === 'kuis_ai' || a.kategori === 'pendampingan').length;
                  const jmlLain = (trackerTerpilih?.aktivitas || []).filter((a) => a.kategori === 'tugas' || a.kategori === 'manual' || a.kategori === 'tryout').length;
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 10, marginBottom: 14 }}>
                      <div style={{ background: ws.bg, border: `1px solid ${ws.border}`, borderRadius: 11, padding: '10px 12px' }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#475569' }}>RATA-RATA MAPEL</div>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
                          <span style={{ fontSize: 22, fontWeight: 900, color: ws.text }}>{r.rataRata ?? '—'}</span>
                          {r.predikat && <span style={{ fontSize: 12, fontWeight: 800, color: ws.text }}>({r.predikat})</span>}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#475569', marginTop: 2 }}>
                          {r.tren === 'naik' ? `📈 Naik +${r.deltaTren}` : r.tren === 'turun' ? `📉 Turun ${r.deltaTren}` : r.jumlah >= 2 ? '➡️ Stabil' : 'Belum cukup tren'}
                        </div>
                      </div>

                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 11, padding: '10px 12px' }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#475569' }}>KUIS KELAS &amp; PENDAMPINGAN</div>
                        <div style={{ fontSize: 22, fontWeight: 900, color: '#4338ca', marginTop: 2 }}>{jmlKuis}×</div>
                        <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>
                          {r.tertinggi != null ? `Max ${r.tertinggi} · Min ${r.terendah}` : 'Belum ada skor'}
                        </div>
                      </div>

                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 11, padding: '10px 12px' }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#475569' }}>TUGAS, TO &amp; MANUAL</div>
                        <div style={{ fontSize: 22, fontWeight: 900, color: '#0f766e', marginTop: 2 }}>{jmlLain}×</div>
                        <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>Total {r.jumlah || 0} rekaman nilai</div>
                      </div>

                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 11, padding: '10px 12px' }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#475569' }}>KEHADIRAN MAPEL</div>
                        <div style={{ fontSize: 22, fontWeight: 900, color: '#0284c7', marginTop: 2 }}>
                          {r.persenHadir != null ? `${r.persenHadir}%` : '—'}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>
                          {kh.total > 0 ? `${kh.hadir}/${kh.total} pertemuan` : 'Belum ada log absen'}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* ==================== LANGKAH 1: TRACKER & PILIH TEPAT 3 NILAI RESMI ==================== */}
                <div style={{ marginBottom: 20, paddingBottom: 18, borderBottom: '2px dashed #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 24, height: 24, borderRadius: 99, background: validasi3.sah ? '#16a34a' : '#4338ca', color: '#fff', fontSize: 12, fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>1</span>
                      <span style={{ fontSize: 14.5, fontWeight: 900, color: '#0f172a' }}>
                        Tracker &amp; Pilih Tepat 3 Nilai Resmi Rapor
                      </span>
                    </div>
                    <span style={{
                      fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 99,
                      background: validasi3.sah ? '#dcfce7' : '#fef3c7',
                      color: validasi3.sah ? '#166534' : '#92400e',
                      border: `1px solid ${validasi3.sah ? '#86efac' : '#fcd34d'}`,
                    }}>
                      {validasi3.sah ? `✅ 3/3 Nilai Resmi Terpilih` : `⚠️ ${validasi3.jumlah}/3 Nilai — Wajib Tepat 3 Nilai`}
                    </span>
                  </div>
                  <div>
                    {/* KOTAK WAJIB LENGKAPI BILA TOTAL REKAMAN SISWA < 3 (Input Penilaian Subjektif Tentor) */}
                    {(trackerTerpilih?.aktivitas?.length || 0) < TARGET_NILAI_RAPOR && (
                      <form
                        onSubmit={handleSimpanNilaiTambahan}
                        style={{
                          background: '#fffbeb', border: '1.5px solid #f59e0b', borderRadius: 12,
                          padding: 13, marginBottom: 12,
                        }}
                      >
                        <div style={{ fontSize: 12.5, fontWeight: 900, color: '#92400e', marginBottom: 4 }}>
                          ⚠️ Baru ada {trackerTerpilih?.aktivitas?.length || 0} dari {TARGET_NILAI_RAPOR} nilai — Wajib Tambah {TARGET_NILAI_RAPOR - (trackerTerpilih?.aktivitas?.length || 0)} Nilai Subjektif Tentor!
                        </div>
                        <div style={{ fontSize: 11.5, color: '#78350f', marginBottom: 10, lineHeight: 1.45 }}>
                          Agar Rapor Besar semua siswa seragam (<b>tepat 3 nilai resmi per mapel</b>, tanpa keterangan &quot;nilai belum cukup&quot;), silakan lengkapi kekurangan <b>{TARGET_NILAI_RAPOR - (trackerTerpilih?.aktivitas?.length || 0)} nilai</b> secara objektif/subjektif berdasarkan pengamatan kelas &amp; buku besar siswa.
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1.2fr 88px', gap: 8, marginBottom: 8 }}>
                          <input
                            type="text"
                            placeholder={`Judul Penilaian #${(trackerTerpilih?.aktivitas?.length || 0) + 1} (mis. Pemahaman Konsep Bab 2 / Latihan Buku Besar)`}
                            value={nilaiBaru.judul}
                            onChange={(e) => setNilaiBaru((n) => ({ ...n, judul: e.target.value }))}
                            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #fcd34d', fontSize: 12, background: '#fff' }}
                            required
                          />
                          <select
                            value={nilaiBaru.jenis}
                            onChange={(e) => setNilaiBaru((n) => ({ ...n, jenis: e.target.value }))}
                            style={{ padding: '7px 8px', borderRadius: 8, border: '1px solid #fcd34d', fontSize: 12, background: '#fff' }}
                          >
                            <option value="Penilaian Subjektif Tentor">Penilaian Subjektif Tentor</option>
                            <option value="Observasi Kelas">Observasi Kelas</option>
                            <option value="Latihan Buku Besar">Latihan Buku Besar</option>
                            <option value="UAS">UAS / PAS</option>
                            <option value="Ulangan Harian">Ulangan Harian</option>
                            <option value="Tugas">Tugas</option>
                          </select>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            placeholder="Nilai"
                            value={nilaiBaru.skor}
                            onChange={(e) => setNilaiBaru((n) => ({ ...n, skor: e.target.value }))}
                            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #fcd34d', fontSize: 12.5, fontWeight: 900, background: '#fff' }}
                            required
                          />
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <input
                            type="text"
                            placeholder="Catatan dasar penilaian subjektif (opsional, mis. sudah lancar di papan tulis)"
                            value={nilaiBaru.catatan}
                            onChange={(e) => setNilaiBaru((n) => ({ ...n, catatan: e.target.value }))}
                            style={{ flex: '1 1 220px', padding: '7px 10px', borderRadius: 8, border: '1px solid #fcd34d', fontSize: 11.5, background: '#fff' }}
                          />
                          <button
                            type="submit"
                            disabled={menyimpanNilai}
                            style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#b45309', color: '#fff', fontSize: 12, fontWeight: 800, cursor: menyimpanNilai ? 'wait' : 'pointer' }}
                          >
                            {menyimpanNilai ? 'Menyimpan…' : `➕ Simpan Nilai Ke-${(trackerTerpilih?.aktivitas?.length || 0) + 1} dari 3`}
                          </button>
                        </div>
                      </form>
                    )}
                    <GrafikTrenMini aktivitas={trackerTerpilih?.aktivitas || []} />

                    {/* Analisis Kekuatan vs Area Perlu Penguatan */}
                    {(trackerTerpilih?.ringkasan?.kekuatan?.length > 0 || trackerTerpilih?.ringkasan?.perluPenguatan?.length > 0) && (
                      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10, marginBottom: 12 }}>
                        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '9px 12px' }}>
                          <div style={{ fontSize: 11.5, fontWeight: 800, color: '#166534', marginBottom: 4 }}>💪 Materi Sudah Dikuasai (≥ 80)</div>
                          {trackerTerpilih.ringkasan.kekuatan.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {trackerTerpilih.ringkasan.kekuatan.map((x) => (
                                <span key={x.uid} style={{ fontSize: 10.5, background: '#fff', border: '1px solid #86efac', borderRadius: 99, padding: '2px 8px', color: '#166534' }}>
                                  {x.judul} <b>({x.skor})</b>
                                </span>
                              ))}
                            </div>
                          ) : <div style={{ fontSize: 11, color: '#64748b' }}>Belum ada skor ≥ 80.</div>}
                        </div>
                        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: '9px 12px' }}>
                          <div style={{ fontSize: 11.5, fontWeight: 800, color: '#92400e', marginBottom: 4 }}>🎯 Perlu Penguatan / Remedi (&lt; 75)</div>
                          {trackerTerpilih.ringkasan.perluPenguatan.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {trackerTerpilih.ringkasan.perluPenguatan.map((x) => (
                                <span key={x.uid} style={{ fontSize: 10.5, background: '#fff', border: '1px solid #fcd34d', borderRadius: 99, padding: '2px 8px', color: '#92400e' }}>
                                  {x.judul} <b>({x.skor})</b>
                                </span>
                              ))}
                            </div>
                          ) : <div style={{ fontSize: 11, color: '#15803d' }}>Bagus! Tidak ada materi di bawah KKM 75.</div>}
                        </div>
                      </div>
                    )}

                    {/* Filter jenis aktivitas */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {[
                          { id: 'semua', label: 'Semua' },
                          { id: 'kuis_ai', label: 'Kuis Kelas' },
                          { id: 'pendampingan', label: 'Pendampingan' },
                          { id: 'tugas', label: 'Tugas' },
                          { id: 'tryout', label: 'Try Out' },
                          { id: 'manual', label: 'Input Tentor' },
                        ].map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setFilterKategori(f.id)}
                            style={{
                              padding: '4px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                              border: `1px solid ${filterKategori === f.id ? '#4f46e5' : '#cbd5e1'}`,
                              background: filterKategori === f.id ? '#eef2ff' : '#fff',
                              color: filterKategori === f.id ? '#3730a3' : '#475569',
                            }}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      {(trackerTerpilih?.aktivitas?.length || 0) > TARGET_NILAI_RAPOR && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => terapkanRekomendasiCepat('terbaik')}
                            style={{ padding: '4px 10px', borderRadius: 99, border: '1px solid #86efac', background: '#f0fdf4', color: '#166534', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                          >
                            ⭐ Pilih 3 Rekomendasi Terbaik
                          </button>
                          <button
                            type="button"
                            onClick={() => terapkanRekomendasiCepat('terbaru')}
                            style={{ padding: '4px 10px', borderRadius: 99, border: '1px solid #c7d2fe', background: '#eef2ff', color: '#3730a3', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                          >
                            🕒 Pilih 3 Terbaru
                          </button>
                        </div>
                      )}
                    </div>
                    {pesanKuotaPilih && (
                      <div style={{ fontSize: 11.5, color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '6px 10px', marginBottom: 8 }}>
                        ℹ️ {pesanKuotaPilih}
                      </div>
                    )}

                    {/* Tabel Riwayat Pengerjaan Siswa */}
                    {aktivitasTerfilter.length === 0 ? (
                      <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 10, padding: '24px 16px', textAlign: 'center', color: '#64748b', fontSize: 12.5 }}>
                        <BookOpen size={22} color="#94a3b8" style={{ marginBottom: 6 }} />
                        <div>Belum ada riwayat nilai pada kategori ini di mapel <b>{namaMapelAktif}</b>.</div>
                        <div style={{ fontSize: 11.5, marginTop: 4 }}>
                          Anda bisa klik <b>+ Input Nilai Tambahan</b> di kanan atas untuk memasukkan nilai UAS / ulangan / buku besar siswa ini.
                        </div>
                      </div>
                    ) : (
                      <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', marginBottom: 12 }}>
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                            <thead>
                              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                                <th style={{ padding: '8px 10px', width: 34 }}>Pilih</th>
                                <th style={{ padding: '8px 10px' }}>Tanggal</th>
                                <th style={{ padding: '8px 10px' }}>Sumber</th>
                                <th style={{ padding: '8px 10px' }}>Materi / Judul Asesmen</th>
                                <th style={{ padding: '8px 10px', textAlign: 'center' }}>Nilai</th>
                                <th style={{ padding: '8px 10px' }}>Rincian</th>
                                <th style={{ padding: '8px 6px', width: 32 }}></th>
                              </tr>
                            </thead>
                            <tbody>
                              {aktivitasTerfilter.map((item) => {
                                const checked = selectedUids.has(item.uid);
                                const kb = KATEGORI_BADGE[item.kategori] || KATEGORI_BADGE.manual;
                                const ws = warnaSkor(item.skor);
                                return (
                                  <tr
                                    key={item.uid}
                                    onClick={() => toggleUid(item.uid)}
                                    style={{
                                      borderBottom: '1px solid #f1f5f9',
                                      background: checked ? '#fafaff' : '#fff',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                                      {checked
                                        ? <CheckSquare size={16} color="#4f46e5" />
                                        : <Square size={16} color="#cbd5e1" />}
                                    </td>
                                    <td style={{ padding: '8px 10px', color: '#64748b', whiteSpace: 'nowrap', fontSize: 11.5 }}>
                                      <Calendar size={11} style={{ verticalAlign: -1, marginRight: 4 }} />{item.tanggal}
                                    </td>
                                    <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                                      <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 99, background: kb.bg, color: kb.color, border: `1px solid ${kb.border}` }}>
                                        {item.labelKategori}
                                      </span>
                                    </td>
                                    <td style={{ padding: '8px 10px', fontWeight: 700, color: '#0f172a' }}>
                                      {item.judul}
                                      {rekomendasiUidSet.has(item.uid) && (trackerTerpilih?.aktivitas?.length || 0) > TARGET_NILAI_RAPOR && (
                                        <span style={{ marginLeft: 6, fontSize: 9.5, fontWeight: 800, padding: '1px 6px', borderRadius: 99, background: '#dcfce7', color: '#166534', border: '1px solid #86efac' }}>
                                          ⭐ Rekomendasi
                                        </span>
                                      )}
                                    </td>
                                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                                      <span style={{ display: 'inline-block', minWidth: 36, padding: '2px 8px', borderRadius: 8, background: ws.bg, color: ws.text, border: `1px solid ${ws.border}`, fontWeight: 900 }}>
                                        {item.skor}
                                      </span>
                                    </td>
                                    <td style={{ padding: '8px 10px', color: '#64748b', fontSize: 11.5 }}>{item.rincian}</td>
                                    <td style={{ padding: '8px 6px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                                      {item.bisaHapus && (
                                        <button
                                          type="button"
                                          onClick={() => handleHapusNilaiManual(item)}
                                          title="Hapus nilai manual ini"
                                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 2 }}
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Bar Aksi Bawah Langkah 1 -> Kunci validasi 3/3 */}
                    <div style={{
                      background: validasi3.sah ? 'linear-gradient(135deg,#ecfdf5,#eef2ff)' : '#fffbeb',
                      border: `1.5px solid ${validasi3.sah ? '#86efac' : '#f59e0b'}`,
                      borderRadius: 12, padding: '12px 14px',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10,
                    }}>
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 800, color: validasi3.sah ? '#166534' : '#92400e' }}>
                          {validasi3.sah
                            ? `✅ 3/3 Nilai Resmi Terpilih · Rata-rata Rapor: ${analisisTerpilih.rataRata} (Predikat ${analisisTerpilih.predikat})`
                            : `🔒 ${validasi3.pesan}`}
                        </div>
                        <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                          {validasi3.sah
                            ? 'Ketiga nilai terpilih ini akan menjadi nilai resmi mapel Anda di Rapor Besar Digital (seragam 3 nilai untuk semua siswa).'
                            : 'Lengkapi atau sesuaikan centang hingga tepat 3/3 nilai resmi untuk membuka Langkah 2 (Input Capaian & Simpan Rapor).'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!validasi3.sah}
                        onClick={() => terapkanNilaiTerpilihKeRapor({ gulirKeCapaian: true, timpaCatatan: false })}
                        style={{
                          padding: '9px 16px', borderRadius: 10, border: 'none',
                          background: validasi3.sah ? '#4338ca' : '#cbd5e1',
                          color: validasi3.sah ? '#fff' : '#64748b',
                          fontSize: 12.5, fontWeight: 800,
                          cursor: validasi3.sah ? 'pointer' : 'not-allowed',
                          display: 'inline-flex', alignItems: 'center', gap: 6,
                        }}
                      >
                        <Award size={15} /> {validasi3.sah ? 'Terapkan 3 Nilai ke Langkah 2 ↓' : `Terkunci (${validasi3.jumlah}/3)`}
                      </button>
                    </div>
                  </div>
                </div>

                {/* ==================== LANGKAH 2: INPUT CAPAIAN & RAPOR (TERKUNCI SEBELUM 3/3 NILAI RESMI!) ==================== */}
                {form && (
                  <div ref={bagianCapaianRef} style={{ scrollMarginTop: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{
                          width: 24, height: 24, borderRadius: 99,
                          background: !validasi3.sah ? '#94a3b8' : (statusPengisianSiswa({ capaian: form.capaian, catatanGuru: form.catatanGuru, pengayaan: form.pengayaan }) === 'selesai' ? '#16a34a' : '#7c3aed'),
                          color: '#fff', fontSize: 12, fontWeight: 900,
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        }}>2</span>
                        <span style={{ fontSize: 14.5, fontWeight: 900, color: '#0f172a' }}>
                          Input Capaian &amp; Rapor Siswa
                        </span>
                      </div>
                      <span style={{
                        fontSize: 11, fontWeight: 800, padding: '3px 10px', borderRadius: 99,
                        background: !validasi3.sah ? '#fee2e2' : (statusPengisianSiswa({ capaian: form.capaian, catatanGuru: form.catatanGuru, pengayaan: form.pengayaan }) === 'selesai' ? '#dcfce7' : '#fef3c7'),
                        color: !validasi3.sah ? '#991b1b' : (statusPengisianSiswa({ capaian: form.capaian, catatanGuru: form.catatanGuru, pengayaan: form.pengayaan }) === 'selesai' ? '#166534' : '#92400e'),
                        border: `1px solid ${!validasi3.sah ? '#fca5a5' : (statusPengisianSiswa({ capaian: form.capaian, catatanGuru: form.catatanGuru, pengayaan: form.pengayaan }) === 'selesai' ? '#86efac' : '#fcd34d')}`,
                      }}>
                        {!validasi3.sah
                          ? `🔒 Terkunci — Wajib Tepat 3/3 Nilai di Langkah 1`
                          : (statusPengisianSiswa({ capaian: form.capaian, catatanGuru: form.catatanGuru, pengayaan: form.pengayaan }) === 'selesai'
                            ? '✅ Langkah 2 Selesai · Siap Cetak Rapor'
                            : '⏳ Langkah 2 dari 2 · Lengkapi 4 Dimensi di Bawah')}
                      </span>
                    </div>

                    {!validasi3.sah ? (
                      <div style={{ background: '#fef2f2', border: '1.5px dashed #fca5a5', borderRadius: 12, padding: '18px 16px', textAlign: 'center', color: '#991b1b' }}>
                        <div style={{ fontSize: 13.5, fontWeight: 900, marginBottom: 4 }}>
                          🔒 Form Capaian &amp; Simpan Rapor Terkunci ({validasi3.jumlah}/3 Nilai)
                        </div>
                        <div style={{ fontSize: 12, color: '#7f1d1d', lineHeight: 1.5, maxWidth: 520, margin: '0 auto' }}>
                          {validasi3.pesan} Setelah tepat <b>3 nilai resmi</b> terpilih di Langkah 1 di atas, form 4 dimensi &amp; tombol Simpan Rapor di sini otomatis terbuka.
                        </div>
                      </div>
                    ) : (
                      <>
                    {/* Ringkasan 3 Nilai Resmi + tombol isi otomatis */}
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '10px 12px', marginBottom: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                        <div style={{ fontSize: 12, color: '#166534' }}>
                          📊 <b>3 Nilai Resmi Rapor</b> · Rata-rata <b>{analisisTerpilih.rataRata}</b> (Predikat: <b>{analisisTerpilih.predikat}</b>)
                        </div>
                        <button
                          type="button"
                          onClick={() => terapkanNilaiTerpilihKeRapor({ gulirKeCapaian: false, timpaCatatan: true })}
                          style={{ padding: '5px 11px', borderRadius: 99, border: '1px solid #86efac', background: '#fff', color: '#15803d', fontSize: 11, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Sparkles size={12} /> Isi Otomatis Predikat &amp; Draf Catatan dari 3 Nilai Ini
                        </button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {aktivitasTerpilih.slice(0, TARGET_NILAI_RAPOR).map((a, idx) => (
                          <span key={a.uid} style={{ fontSize: 11, background: '#fff', border: '1px solid #86efac', borderRadius: 8, padding: '3px 9px', color: '#1e293b' }}>
                            <b>#{idx + 1}</b> {a.judul} · <b style={{ color: '#15803d' }}>{a.skor}</b> <span style={{ color: '#64748b' }}>({a.labelKategori})</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* 4 Dimensi Capaian */}
                    {DIMENSI_LAPORAN.map((dim) => {
                      const Ikon = IKON_DIMENSI[dim.ikon] || Brain;
                      const nilai = form.capaian[dim.key] || { predikat: '', deskriptor: [] };
                      return (
                        <div key={dim.key} style={{ marginBottom: 12, padding: 12, border: '1px solid #eef2f7', borderRadius: 10, background: '#fcfdff' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                            <Ikon size={15} color="#4338ca" />
                            <b style={{ fontSize: 13, color: '#1e293b' }}>{dim.label}</b>
                          </div>
                          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 8 }}>{dim.pertanyaan}</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                            {PREDIKAT_CAPAIAN.map((p) => {
                              const on = nilai.predikat === p.huruf;
                              return (
                                <button
                                  key={p.huruf}
                                  type="button"
                                  onClick={() => ubahPredikat(dim.key, p.huruf)}
                                  style={{
                                    padding: '5px 11px', borderRadius: 99, cursor: 'pointer', fontSize: 11.5, fontWeight: 700,
                                    border: `1.5px solid ${on ? p.warna : '#e2e8f0'}`, background: on ? p.warna : 'white', color: on ? 'white' : '#64748b',
                                  }}
                                >
                                  {p.huruf} · {p.label}
                                </button>
                              );
                            })}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#94a3b8', marginBottom: 4 }}>Keterangan (pilih yang sesuai, boleh lebih dari satu):</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                            {dim.deskriptor.map((d) => {
                              const on = (nilai.deskriptor || []).includes(d.id);
                              return (
                                <button
                                  key={d.id}
                                  type="button"
                                  onClick={() => toggleDeskriptor(dim.key, d.id)}
                                  style={{
                                    padding: '4px 9px', borderRadius: 8, cursor: 'pointer', fontSize: 11,
                                    border: `1px solid ${on ? '#a5b4fc' : '#e2e8f0'}`, background: on ? '#eef2ff' : 'white', color: on ? '#3730a3' : '#64748b',
                                  }}
                                >
                                  {on ? '✓ ' : ''}{d.teks}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    <label style={{ display: 'block', marginBottom: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Catatan untuk orang tua (otomatis tercetak di PDF Rapor)</div>
                      <textarea
                        value={form.catatanGuru}
                        onChange={(e) => { formTouchedRef.current = true; setForm((f) => ({ ...f, catatanGuru: e.target.value })); }}
                        rows={3}
                        placeholder="Contoh: Pada mapel Matematika, Ananda menunjukkan perkembangan sangat baik pada materi aljabar dan aktif bertanya di kelas."
                        style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, resize: 'vertical', boxSizing: 'border-box' }}
                      />
                    </label>

                    <label style={{ display: 'block', marginBottom: 14 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 4 }}>Rencana pengayaan periode depan (opsional)</div>
                      <textarea
                        value={form.pengayaan}
                        onChange={(e) => { formTouchedRef.current = true; setForm((f) => ({ ...f, pengayaan: e.target.value })); }}
                        rows={2}
                        placeholder="Contoh: Fokus penguatan pada soal cerita perbandingan & variasi soal HOTS."
                        style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, resize: 'vertical', boxSizing: 'border-box' }}
                      />
                    </label>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => simpan(form)}
                        disabled={menyimpan}
                        style={{ padding: '9px 18px', borderRadius: 9, border: 'none', background: '#4338ca', color: 'white', fontWeight: 800, fontSize: 13, cursor: menyimpan ? 'default' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        {menyimpan ? <Loader2 size={15} className="spin" /> : <Save size={15} />} Simpan Rapor Siswa
                      </button>
                      {siswaTampil.findIndex((s) => s.id === terpilih.id) < siswaTampil.length - 1 && (
                        <button
                          type="button"
                          onClick={simpanDanLanjutBerikutnya}
                          disabled={menyimpan}
                          style={{ padding: '9px 15px', borderRadius: 9, border: '1.5px solid #0d9488', background: '#f0fdfa', color: '#0f766e', fontWeight: 800, fontSize: 12.5, cursor: menyimpan ? 'default' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          Simpan &amp; Lanjut Siswa Berikutnya <ArrowRight size={14} />
                        </button>
                      )}
                      <span style={{ fontSize: 11.5, color: '#64748b' }}>
                        {statusPengisianSiswa({ capaian: form.capaian, catatanGuru: form.catatanGuru, pengayaan: form.pengayaan }) === 'selesai'
                          ? '✅ Semua 4 dimensi terisi — siap dicetak ke PDF Rapor Admin.'
                          : 'Isi 4 predikat agar berstatus Selesai. Draft tersimpan otomatis.'}
                      </span>
                      {pesanSimpan && <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0f766e' }}>{pesanSimpan}</span>}
                    </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <style>{`.spin{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
