// src/pages/teacher/modul/BankSoalKisiKisiModal.jsx
// ==============================================================================
// MODAL MINIMALIS & PROFESIONAL: CARI SOAL DENGAN AI & BANK SOAL GEMILANG
// - Kerahasiaan terjaga: tentor HANYA bisa mengakses jenjang & mapel yang
//   didaftarkan admin untuk akunnya (tidak bisa mengintip mapel tentor lain).
// - 2 Mode AI yang jelas:
//   1) Latihan Materi Harian (1 Topik cepat)
//   2) Kisi-Kisi Ujian (Tabel terstruktur baris per materi)
// - Plus Tab Jelajah Bank Soal (khusus mapel hak tentor).
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import {
  Sparkles,
  BookOpen,
  Search,
  X,
  Check,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { db } from '../../../firebase';
import {
  susunBankSoalLatihanSmp,
  susunBankSoalLatihanSd,
  susunBankSoalLatihanUtbk,
  normalisasiButir,
  isButirLayakTampil,
} from '../../../data/ambisLatihanBankSoal';
import {
  daftarKelasPerJenjang,
  ekstrakKelasAngka,
  ambilBankSoalResmiPerKelas,
  cekDokumenCocokKelasKetat,
  pilihSoalAcakTerarah,
  ambilInfoFolderKelas,
} from '../../../data/bankSoalPerKelasRegistry';
import {
  susunSoalDariKisiKisi,
  pilihKandidatUntukAI,
  konversiBankSoalKeItemKuis,
  tebakSubtesDariMapel,
  kenaliKodeMapelBaku,
  bangunDaftarMapelModal,
  deduplikasiBankSoal,
  buatSidikJariSoal,
} from '../../../utils/pencocokKisiKisiBankSoal';

// Cache Firestore bank_soal per sesi browser agar hemat kuota & cepat dibuka ulang
let _cacheFirestoreBankSoal = null;

const CONTOH_HARIAN = {
  MTK: 'Teorema Pythagoras dan bangun ruang sisi datar',
  MTK_TL: 'Polinomial, teorema sisa, dan matriks transformasi',
  IPA: 'Sistem pernapasan dan pencernaan manusia',
  IPAS: 'Siklus air, fotosintesis, dan kegiatan ekonomi masyarakat',
  IPS: 'Interaksi sosial, lembaga sosial, dan mobilitas sosial',
  BIN: 'Teks berita, ide pokok paragraf, dan kalimat efektif',
  BIG: 'Narrative text (fable / imaginative story) dan moral value',
  FIS: 'Hukum Newton tentang gerak, usaha, dan energi mekanik',
  KIM: 'Stoikiometri reaksi, konsep mol, dan ikatan kimia',
  BIO: 'Pembelahan sel (mitosis & meiosis) serta pewarisan sifat Mendel',
  EKO: 'Permintaan, penawaran, elastisitas, dan keseimbangan pasar',
  GEO: 'Dinamika litosfer, atmosfer, dan mitigasi bencana alam',
  SOS: 'Struktur sosial, stratifikasi, dan konflik sosial di masyarakat',
  SEJ: 'Pergerakan nasional Indonesia dan proklamasi kemerdekaan',
  PPKN: 'Kedudukan Pancasila, UUD 1945, dan norma dalam kehidupan bermasyarakat',
  TIK: 'Berpikir komputasional, algoritma dasar, dan keamanan digital',
};

const CONTOH_TABEL_KISI = {
  MTK: [
    { teks: 'Operasi bilangan bulat, pecahan & perbandingan', jumlah: 3 },
    { teks: 'Sistem persamaan linear dua variabel (SPLDV)', jumlah: 3 },
    { teks: 'Teorema Pythagoras & bangun ruang', jumlah: 2 },
    { teks: 'Statistika & peluang', jumlah: 2 },
  ],
  IPA: [
    { teks: 'Sel, mikroskop & klasifikasi makhluk hidup', jumlah: 3 },
    { teks: 'Pengukuran, suhu & kalor', jumlah: 2 },
    { teks: 'Sistem pencernaan & pernapasan manusia', jumlah: 3 },
    { teks: 'Rangkaian listrik & hukum Ohm', jumlah: 2 },
  ],
  IPAS: [
    { teks: 'Bagian tubuh tumbuhan, fotosintesis & rantai makanan', jumlah: 3 },
    { teks: 'Perubahan wujud zat, gaya & energi di sekitar kita', jumlah: 3 },
    { teks: 'Keragaman budaya, bentang alam & kegiatan ekonomi Indonesia', jumlah: 4 },
  ],
  IPS: [
    { teks: 'Kondisi geografis Indonesia, peta & keragaman alam', jumlah: 3 },
    { teks: 'Interaksi sosial, sosialisasi & lembaga sosial', jumlah: 3 },
    { teks: 'Kegiatan ekonomi (produksi, distribusi, konsumsi) & permintaan-penawaran', jumlah: 2 },
    { teks: 'Pergerakan nasional & dinamika perubahan sosial budaya', jumlah: 2 },
  ],
  BIN: [
    { teks: 'Ide pokok & simpulan paragraf', jumlah: 3 },
    { teks: 'Struktur teks berita & prosedur', jumlah: 3 },
    { teks: 'Unsur intrinsik cerpen & puisi', jumlah: 2 },
    { teks: 'Ejaan EYD & kalimat efektif', jumlah: 2 },
  ],
  BIG: [
    { teks: 'Simple past tense', jumlah: 3 },
    { teks: 'Teks recount (pengalaman lampau)', jumlah: 3 },
    { teks: 'Teks imajinatif / narrative (fabel / cerita)', jumlah: 4 },
  ],
  FIS: [
    { teks: 'Besaran, satuan & pengukuran (jangka sorong/mikrometer)', jumlah: 3 },
    { teks: 'Kinematika gerak lurus (GLB & GLBB) dan grafik v-t', jumlah: 3 },
    { teks: 'Hukum Newton, gaya gesek, usaha & energi', jumlah: 4 },
  ],
  KIM: [
    { teks: 'Struktur atom, konfigurasi elektron & sistem periodik unsur', jumlah: 3 },
    { teks: 'Ikatan kimia (ion, kovalen) & bentuk molekul', jumlah: 3 },
    { teks: 'Tata nama senyawa & stoikiometri (konsep mol)', jumlah: 4 },
  ],
  BIO: [
    { teks: 'Struktur & fungsi organel sel serta transpor membran', jumlah: 3 },
    { teks: 'Metabolisme (enzim, respirasi seluler & fotosintesis)', jumlah: 3 },
    { teks: 'Genetika, hukum Mendel & pola pewarisan sifat', jumlah: 4 },
  ],
  EKO: [
    { teks: 'Konsep dasar ilmu ekonomi, kelangkaan & biaya peluang', jumlah: 3 },
    { teks: 'Permintaan, penawaran & keseimbangan harga pasar', jumlah: 3 },
    { teks: 'Pendapatan nasional, inflasi & kebijakan moneter/fiskal', jumlah: 4 },
  ],
  GEO: [
    { teks: 'Konsep dasar geografi, peta & penginderaan jauh', jumlah: 3 },
    { teks: 'Dinamika litosfer, atmosfer & hidrosfer', jumlah: 3 },
    { teks: 'Persebaran flora-fauna & mitigasi bencana alam', jumlah: 4 },
  ],
  SOS: [
    { teks: 'Interaksi sosial, nilai, norma & lembaga sosial', jumlah: 3 },
    { teks: 'Stratifikasi, diferensiasi & mobilitas sosial', jumlah: 3 },
    { teks: 'Konflik sosial, integrasi & perubahan sosial', jumlah: 4 },
  ],
  SEJ: [
    { teks: 'Konsep berpikir sejarah & masa praaksara Indonesia', jumlah: 3 },
    { teks: 'Kerajaan Hindu-Buddha, Islam & kolonialisme di Nusantara', jumlah: 3 },
    { teks: 'Pergerakan nasional, proklamasi & demokrasi Indonesia', jumlah: 4 },
  ],
};

const LABEL_TIPE = {
  pg_sederhana: 'Pilihan Ganda',
  pg_kompleks: 'Pilih >1',
  benar_salah: 'Benar/Salah',
  isian_singkat: 'Isian Singkat',
  uraian: 'Uraian',
};

function ekstrakJenjangDariTeks(teks = '') {
  const u = String(teks || '').toUpperCase();
  const res = [];
  if (/\b(SD|MI)\b/.test(u) || /\b[1-6]\s*SD\b/.test(u)) res.push('SD');
  if (/\b(SMP|MTS)\b/.test(u) || /\b[7-9]\s*(SMP|[A-F])\b/.test(u) || /\b(7|8|9)[A-F]\b/.test(u)) res.push('SMP');
  if (/\b(SMA|SMK|MA|UTBK|SNBT)\b/.test(u) || /\b(10|11|12)\s*SMA\b/.test(u)) res.push('SMA');
  return res;
}

function deteksiJenjangDokumenBank(doc = {}) {
  const sj = String(doc.jenjang || '').toUpperCase();
  if (sj.includes('SMA') || sj.includes('SMK') || sj.includes('UTBK') || sj.includes('SNBT')) return 'SMA';
  if (sj.includes('SMP') || sj.includes('MTS')) return 'SMP';
  if (sj.includes('SD') || sj.includes('MI')) return 'SD';
  const sk = String(doc.kelas || doc.kelasSekolah || doc.tingkatKelas || '').trim();
  const num = Number((sk.match(/\d+/) || [])[0]);
  if (num >= 10 && num <= 12) return 'SMA';
  if (num >= 7 && num <= 9) return 'SMP';
  if (num >= 1 && num <= 6) return 'SD';
  return '';
}

function ambilBankSoalFirestoreUntukMapel(
  firestoreSoal = [],
  jenjang = 'SMP',
  kodeHakSet = new Set(),
  isAdminUser = false,
  kelasKetat = null
) {
  if (!Array.isArray(firestoreSoal) || firestoreSoal.length === 0) return [];
  const hasil = [];
  let idx = 1;
  for (const s of firestoreSoal) {
    if (!s || String(s.id || '').toUpperCase().includes('SD-JALU')) continue;
    const jDoc = deteksiJenjangDokumenBank(s);
    if (jDoc && jDoc !== jenjang) continue;
    if (kelasKetat && !cekDokumenCocokKelasKetat(s, kelasKetat)) continue;
    const rawMapel = s.mataPelajaran || s.mapel || s.subtes || s.subtesKode || '';
    const kode = kenaliKodeMapelBaku(rawMapel, jenjang);
    if (!kode) continue;
    if (!isAdminUser && !kodeHakSet.has(kode)) continue;
    const butir = normalisasiButir(
      { ...s, subtesKode: kode, jenjang: jDoc || jenjang },
      kode,
      s.namaBab || s.bab || s.materi || rawMapel || kode,
      idx++
    );
    if (butir && isButirLayakTampil(butir)) {
      butir.subtesKode = kode;
      if (kelasKetat) butir.kelas = Number(kelasKetat);
      hasil.push(butir);
    }
  }
  return hasil;
}

const BankSoalKisiKisiModal = ({
  subject = '',
  targetJenjang = '',
  allowedSubjects = [],
  allowedSchedules = [],
  existingBankSoalIds = [],
  existingQuestions = [],
  onSelectQuestions,
  onClose,
}) => {
  const isAdminUser =
    localStorage.getItem('isLoggedIn') === 'true' ||
    localStorage.getItem('isOwnerLoggedIn') === 'true';

  // Daftar jenjang yang bisa dipilih: semua jenjang tersedia agar tentor SD/SMP/SMA
  // tidak pernah terkunci di jenjang yang salah saat menyusun kisi-kisi dengan AI.
  const allowedJenjangList = ['SD', 'SMP', 'SMA'];

  const jenjangAwal = useMemo(() => {
    // 1. Cek jenjang eksplisit dari target kelas atau nama mapel kuis saat ini
    const dariTarget = ekstrakJenjangDariTeks(`${targetJenjang} ${subject}`)[0];
    if (dariTarget) return dariTarget;

    // 2. Tebak jenjang baku Kurikulum Merdeka dari kode mapel aktif
    const kodeAktif = kenaliKodeMapelBaku(subject || allowedSubjects[0] || '', 'SMP');
    if (kodeAktif === 'IPAS') return 'SD';
    if (['FIS', 'KIM', 'BIO', 'EKO', 'GEO', 'SOS', 'SEJ', 'MTK_TL', 'PU', 'PPU', 'PBM', 'PK', 'LBIN', 'LBING', 'PM'].includes(kodeAktif)) {
      return 'SMA';
    }

    // 3. Cek dari jadwal mengajar guru (kolom level/kelas)
    if (Array.isArray(allowedSchedules)) {
      for (const sc of allowedSchedules) {
        const j = ekstrakJenjangDariTeks(`${sc?.level || ''} ${sc?.kelas || ''}`)[0];
        if (j) return j;
      }
    }
    return 'SMP';
  }, [subject, targetJenjang, allowedSubjects, allowedSchedules]);

  const [activeTab, setActiveTab] = useState('jelajah'); // default 'jelajah' agar folder per kelas & bab langsung terlihat rapi
  const [jenjang, setJenjang] = useState(jenjangAwal);

  // 🔒 PEMILIH KELAS KETAT ANTI-SALAH-KELAS ('7' | '8' | '9' | '10' | '11' | '12' | '1'..'6' | 'TKA')
  const kelasAwal = useMemo(() => {
    const teks = `${targetJenjang || ''} ${subject || ''}`;
    if (/\b(TKA|UTBK|SNBT)\b/i.test(teks)) return 'TKA';
    const kTarget = ekstrakKelasAngka(targetJenjang || '');
    if (kTarget) return String(kTarget);
    if (Array.isArray(allowedSchedules)) {
      for (const sc of allowedSchedules) {
        const kSc = ekstrakKelasAngka(`${sc?.kelas || ''} ${sc?.level || ''} ${sc?.title || ''}`);
        if (kSc) return String(kSc);
      }
    }
    if (jenjangAwal === 'SD') return '6';
    if (jenjangAwal === 'SMA') return '10';
    return '7';
  }, [targetJenjang, subject, allowedSchedules, jenjangAwal]);

  const [kelasPilihan, setKelasPilihan] = useState(kelasAwal);
  const isModeTka = kelasPilihan === 'TKA';
  const kelasAngkaAktif = isModeTka ? null : Number(kelasPilihan);
  const daftarOpsiKelasJenjang = useMemo(() => daftarKelasPerJenjang(jenjang), [jenjang]);
  const infoFolderKelasAktif = useMemo(
    () => (kelasAngkaAktif ? ambilInfoFolderKelas(kelasAngkaAktif) : null),
    [kelasAngkaAktif]
  );
  const labelKelasAktif = isModeTka
    ? (jenjang === 'SMA' ? 'UTBK / TKA SMA (Lintas Bab)' : `TKA ${jenjang} (Lintas Bab)`)
    : `Kelas ${kelasPilihan} ${jenjang}`;

  // Susun pilihan mapel yang akurat:
  // - hakTentor: mapel terdaftar di akun tentor / mapel kuis aktif (akses Bank Soal + AI)
  // - lainAIOnly: mapel Kurikulum Merdeka lain di jenjang ini (Bank Soal terkunci, AI Generator tetap terbuka)
  const {
    hakTentor: daftarMapelHakTentor,
    lainAIOnly: daftarMapelLainAI,
    semuaOpsi: semuaOpsiMapel,
    kodeHakSet,
  } = useMemo(
    () =>
      bangunDaftarMapelModal({
        allowedSubjects,
        subject,
        allowedSchedules,
        jenjang,
        isAdminUser,
      }),
    [allowedSubjects, subject, allowedSchedules, jenjang, isAdminUser]
  );

  const [subtesKode, setSubtesKode] = useState(() => {
    const tebak = tebakSubtesDariMapel(subject, jenjangAwal);
    if (tebak) return tebak;
    const awal = bangunDaftarMapelModal({
      allowedSubjects,
      subject,
      allowedSchedules,
      jenjang: jenjangAwal,
      isAdminUser,
    });
    return awal.hakTentor[0]?.kode || awal.semuaOpsi[0]?.kode || 'MTK';
  });

  // Pastikan subtesKode selalu valid di dalam semuaOpsiMapel saat jenjang berubah
  useEffect(() => {
    if (isAdminUser && subtesKode === 'SEMUA') return;
    if (semuaOpsiMapel.some((o) => o.kode === subtesKode)) return;
    const tebak = tebakSubtesDariMapel(subject, jenjang);
    const cocok = semuaOpsiMapel.find((o) => o.kode === tebak);
    if (cocok) {
      setSubtesKode(cocok.kode);
    } else if (daftarMapelHakTentor.length > 0) {
      setSubtesKode(daftarMapelHakTentor[0].kode);
    } else if (semuaOpsiMapel.length > 0) {
      setSubtesKode(semuaOpsiMapel[0].kode);
    }
  }, [isAdminUser, semuaOpsiMapel, daftarMapelHakTentor, subtesKode, subject, jenjang]);

  const opsiMapelAktif = useMemo(
    () => semuaOpsiMapel.find((o) => o.kode === subtesKode) || null,
    [semuaOpsiMapel, subtesKode]
  );

  const namaMapelAktif =
    opsiMapelAktif?.nama ||
    (subtesKode === 'SEMUA' ? 'Semua Mapel' : subject || subtesKode || 'Mapel Pilihan');

  const punyaAksesBankSoalAktif = isAdminUser || Boolean(opsiMapelAktif?.punyaAksesBankSoal);

  // Data Firestore tambahan (opsional, digabung dengan bank master lokal)
  const [firestoreSoal, setFirestoreSoal] = useState(_cacheFirestoreBankSoal || []);
  const [loadingFs, setLoadingFs] = useState(!_cacheFirestoreBankSoal);

  // ✨ 2 MODE AI: 'harian' (1 topik cepat) vs 'kisi_tabel' (tabel kisi-kisi ujian)
  const [aiMode, setAiMode] = useState('harian');
  const [topikHarian, setTopikHarian] = useState('');
  const [barisKisi, setBarisKisi] = useState([
    { id: 1, teks: '', jumlah: 3 },
    { id: 2, teks: '', jumlah: 3 },
    { id: 3, teks: '', jumlah: 4 },
  ]);
  const [jumlahTarget, setJumlahTarget] = useState(10);
  const [prioritasVisual, setPrioritasVisual] = useState(true);
  const [autoBuatSoalAI, setAutoBuatSoalAI] = useState(true);
  const [hasilSusun, setHasilSusun] = useState(null);
  const [selectedKisiIds, setSelectedKisiIds] = useState(() => new Set());
  const [curatingAI, setCuratingAI] = useState(false);
  const [generatingGapAI, setGeneratingGapAI] = useState(false);
  const [aiStatusInfo, setAiStatusInfo] = useState(null);

  // State Tab 2: Jelajah Manual Bank Soal (Terkunci Kelas -> Mapel -> Bab -> Subbab)
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBab, setFilterBab] = useState('SEMUA');
  const [filterSubbab, setFilterSubbab] = useState('SEMUA');
  const [filterKesulitan, setFilterKesulitan] = useState('SEMUA');
  const [hanyaBergambar, setHanyaBergambar] = useState(false);
  const [limitTampil, setLimitTampil] = useState(30);
  const [selectedJelajahIds, setSelectedJelajahIds] = useState(() => new Set());

  // Preview pembahasan per kartu
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    if (_cacheFirestoreBankSoal !== null) {
      setLoadingFs(false);
      return;
    }
    // HEMAT KUOTA: pakai cache localStorage bersama (60 menit) sebelum menyapu seluruh koleksi bank_soal
    try {
      const ts = Number(localStorage.getItem('gemilang_cached_bank_soal_ts') || 0);
      if (ts > 0 && Date.now() - ts < 60 * 60 * 1000) {
        const cached = JSON.parse(localStorage.getItem('gemilang_cached_bank_soal') || '[]');
        if (Array.isArray(cached) && cached.length > 0) {
          _cacheFirestoreBankSoal = cached;
          setFirestoreSoal(cached);
          setLoadingFs(false);
          return;
        }
      }
    } catch {}
    let aktif = true;
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'bank_soal'));
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        _cacheFirestoreBankSoal = rows;
        try {
          localStorage.setItem('gemilang_cached_bank_soal', JSON.stringify(rows));
          localStorage.setItem('gemilang_cached_bank_soal_ts', String(Date.now()));
        } catch {}
        if (aktif) setFirestoreSoal(rows);
      } catch (err) {
        console.warn('Bank soal Firestore tidak termuat (pakai bank master lokal):', err?.message);
        _cacheFirestoreBankSoal = [];
      } finally {
        if (aktif) setLoadingFs(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  const handleGantiJenjang = (jBaru) => {
    setJenjang(jBaru);
    const defaultKelas = jBaru === 'SD' ? '6' : (jBaru === 'SMA' ? '10' : '7');
    setKelasPilihan(defaultKelas);
    setFilterBab('SEMUA');
    setFilterSubbab('SEMUA');
    setFilterKesulitan('SEMUA');
    setHasilSusun(null);
    setAiStatusInfo(null);
    setSelectedKisiIds(new Set());
  };

  const handleGantiKelas = (kBaru) => {
    setKelasPilihan(kBaru);
    setFilterBab('SEMUA');
    setFilterSubbab('SEMUA');
    setFilterKesulitan('SEMUA');
    setHasilSusun(null);
    setAiStatusInfo(null);
    setSelectedKisiIds(new Set());
  };

  // 🔒 PAGAR KERAS ANTI-SALAH-KELAS + KERAHASIAAN MAPEL:
  // - Mode Kelas Reguler (Kelas 7/8/9/10/11/12/SD 1-6): HANYA mengambil soal dari
  //   folder resmi kelas tersebut + soal Firestore yang eksplisit berlabel kelas sama.
  //   Soal kelas lain & soal TKA/UTBK TIDAK PERNAH tercampur!
  // - Mode Khusus 'TKA': mengambil bank soal TKA SD / TKA SMP / UTBK SMA (lintas bab).
  const bankSoalHakTentor = useMemo(() => {
    if (isModeTka) {
      const semuaJenjangMaster =
        jenjang === 'SD'
          ? susunBankSoalLatihanSd(firestoreSoal)
          : jenjang === 'SMA'
            ? susunBankSoalLatihanUtbk(firestoreSoal)
            : susunBankSoalLatihanSmp(firestoreSoal);

      const tersaringMaster = isAdminUser
        ? semuaJenjangMaster
        : semuaJenjangMaster.filter((s) => kodeHakSet.has(s.subtesKode));

      const tambahanFirestore = ambilBankSoalFirestoreUntukMapel(firestoreSoal, jenjang, kodeHakSet, isAdminUser, null);
      return deduplikasiBankSoal([...tersaringMaster, ...tambahanFirestore]);
    }

    // Mode Kelas Reguler (TERKUNCI 100% PADA kelasAngkaAktif)
    const masterPerKelas = ambilBankSoalResmiPerKelas({
      kelas: kelasAngkaAktif,
      mapelKode: 'SEMUA',
      format: 'bank',
    });
    const tersaringMaster = isAdminUser
      ? masterPerKelas
      : masterPerKelas.filter((s) => kodeHakSet.has(s.subtesKode));

    // Tambahan dari Firestore HANYA jika eksplisit cocok dengan kelasAngkaAktif
    const tambahanFirestore = ambilBankSoalFirestoreUntukMapel(
      firestoreSoal,
      jenjang,
      kodeHakSet,
      isAdminUser,
      kelasAngkaAktif
    );

    return deduplikasiBankSoal([...tersaringMaster, ...tambahanFirestore]);
  }, [isModeTka, kelasAngkaAktif, jenjang, firestoreSoal, isAdminUser, kodeHakSet]);

  // Bank soal yang boleh dipakai untuk mapel yang SEDANG DIPILIH di dropdown:
  // bila tentor memilih mapel di luar hak akunnya (Mode AI-only), array ini WAJIB kosong []
  // agar Bank Soal mapel tentor lain tidak pernah terbaca/bocor!
  const bankSoalMapelAktif = useMemo(() => {
    if (!punyaAksesBankSoalAktif) return [];
    if (subtesKode === 'SEMUA') return bankSoalHakTentor;
    return bankSoalHakTentor.filter((s) => {
      if (s.subtesKode === subtesKode) return true;
      if (jenjang === 'SD' && subtesKode === 'IPAS' && (s.subtesKode === 'IPA' || s.subtesKode === 'IPS')) return true;
      return false;
    });
  }, [punyaAksesBankSoalAktif, bankSoalHakTentor, subtesKode, jenjang]);

  const existingIdSet = useMemo(() => new Set(existingBankSoalIds.map(String)), [existingBankSoalIds]);
  const existingFpList = useMemo(
    () => (existingQuestions || []).map((q) => buatSidikJariSoal(q)).filter(Boolean),
    [existingQuestions]
  );
  const existingFpSet = useMemo(() => new Set(existingFpList), [existingFpList]);

  // Daftar Bab unik + jumlah soal per bab untuk Tab Jelajah (urut rapi sesuai nomor bab modul)
  const daftarBab = useMemo(() => {
    const mapBab = new Map();
    bankSoalMapelAktif.forEach((s) => {
      const nama = s.namaBab || 'Materi Umum';
      const cur = mapBab.get(nama) || { nama, babNomor: s.babNomor || 999, jumlah: 0 };
      cur.jumlah += 1;
      if (s.babNomor && s.babNomor < cur.babNomor) cur.babNomor = s.babNomor;
      mapBab.set(nama, cur);
    });
    return [...mapBab.values()].sort((a, b) => a.babNomor - b.babNomor || a.nama.localeCompare(b.nama));
  }, [bankSoalMapelAktif]);

  // Daftar Subbab unik untuk Bab yang sedang dipilih
  const daftarSubbab = useMemo(() => {
    if (filterBab === 'SEMUA') return [];
    const mapSub = new Map();
    bankSoalMapelAktif.forEach((s) => {
      if (s.namaBab !== filterBab) return;
      if (!s.labelSubbab && !s.subbabHuruf) return;
      const key = s.subbabHuruf || s.labelSubbab;
      const cur = mapSub.get(key) || {
        key,
        label: s.labelSubbab || `Subbab ${s.subbabHuruf}`,
        jumlah: 0,
      };
      cur.jumlah += 1;
      mapSub.set(key, cur);
    });
    return [...mapSub.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [bankSoalMapelAktif, filterBab]);

  // Filter daftar soal untuk Tab Jelajah (Bab -> Subbab -> Kesulitan -> Gambar -> Pencarian)
  const daftarJelajah = useMemo(() => {
    if (!punyaAksesBankSoalAktif) return [];
    const q = searchQuery.trim().toLowerCase();
    return bankSoalMapelAktif.filter((s) => {
      if (filterBab !== 'SEMUA' && (s.namaBab || 'Materi Umum') !== filterBab) return false;
      if (filterSubbab !== 'SEMUA') {
        const subKey = s.subbabHuruf || s.labelSubbab || '';
        if (subKey !== filterSubbab) return false;
      }
      if (filterKesulitan !== 'SEMUA') {
        const k = String(s.kesulitan || 'sedang').toLowerCase();
        if (filterKesulitan === 'sulit') {
          if (k !== 'sulit' && k !== 'sangat-sulit') return false;
        } else if (k !== filterKesulitan) {
          return false;
        }
      }
      if (hanyaBergambar && (!Array.isArray(s.gambarUrls) || s.gambarUrls.length === 0)) return false;
      if (q) {
        const hay = `${s.namaBab || ''} ${s.labelSubbab || ''} ${s.materi || ''} ${s.teksSoal || ''} ${s.bacaan || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bankSoalMapelAktif, punyaAksesBankSoalAktif, filterBab, filterSubbab, filterKesulitan, hanyaBergambar, searchQuery]);

  const handlePilihAcakJelajah = (jumlah = 5) => {
    const dipilih = pilihSoalAcakTerarah(daftarJelajah, jumlah, existingIdSet);
    if (dipilih.length === 0) return;
    setSelectedJelajahIds((prev) => {
      const next = new Set(prev);
      dipilih.forEach((s) => next.add(s.id));
      return next;
    });
  };

  // Helper kelola baris tabel Kisi-Kisi
  const updateBarisKisi = (id, field, val) => {
    setBarisKisi((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: val } : b)));
  };
  const tambahBarisKisi = () => {
    setBarisKisi((prev) => [...prev, { id: Date.now(), teks: '', jumlah: 2 }]);
  };
  const hapusBarisKisi = (id) => {
    setBarisKisi((prev) => (prev.length <= 1 ? prev : prev.filter((b) => b.id !== id)));
  };

  const barisKisiValid = useMemo(
    () => barisKisi.filter((b) => String(b.teks || '').trim().length > 0),
    [barisKisi]
  );

  const totalTargetTabel = useMemo(() => {
    const sum = barisKisiValid.reduce((acc, b) => acc + (Math.max(1, Number(b.jumlah) || 2)), 0);
    return Math.min(35, Math.max(1, sum));
  }, [barisKisiValid]);

  const bisaCariAI =
    Boolean(subtesKode) &&
    !loadingFs &&
    !curatingAI &&
    !generatingGapAI &&
    (aiMode === 'harian' ? topikHarian.trim().length > 0 : barisKisiValid.length > 0);

  // Hitung indikator mana saja yang jumlah soalnya masih kurang dari target tentor
  const hitungKekuranganIndikator = (daftarPoin, hasilList) =>
    (daftarPoin || [])
      .map((p) => {
        const target = Math.max(1, Number(p.jumlah) || 1);
        const ada = (hasilList || []).filter((h) => h.kisiNomor === p.nomor).length;
        return { nomor: p.nomor, teks: p.teks, target, ada, kurang: Math.max(0, target - ada) };
      })
      .filter((x) => x.kurang > 0);

  // Minta AI membuat soal baru khusus untuk indikator yang belum terpenuhi di Bank Soal
  const jalankanBuatSoalKekurangan = async (daftarPoin, hasilSaatIni, namaMapelAktif) => {
    const kekurangan = hitungKekuranganIndikator(daftarPoin, hasilSaatIni);
    if (kekurangan.length === 0) return { tambahan: [], modelGen: null, genError: null };

    setGeneratingGapAI(true);
    try {
      const respGen = await fetch('/api/smartParseQuiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'buatSoalKekuranganKisi',
          jenjang: isModeTka ? `${jenjang} (TKA/UTBK)` : `${jenjang} Kelas ${kelasPilihan}`,
          mapel: namaMapelAktif,
          kekurangan: kekurangan.map((k) => ({ nomor: k.nomor, teks: k.teks, kurang: k.kurang })),
          ringkasanSudahAda: (hasilSaatIni || []).map((h) => h.soal?.teksSoal || h.soal?.soal || '').filter(Boolean),
        }),
      });
      const dataGen = await respGen.json();
      if (!respGen.ok || !dataGen?.success) {
        throw new Error(dataGen?.error || `HTTP_${respGen.status}`);
      }
      const poinByNomor = new Map(daftarPoin.map((p) => [p.nomor, p]));
      const tambahan = (dataGen.soalBaru || []).map((s) => {
        const poin = poinByNomor.get(s.kisiNomor) || daftarPoin[0];
        return {
          soal: { ...s, subtesKode: subtesKode || s.subtesKode || 'UMUM', dibuatOlehAI: true },
          kisiNomor: poin.nomor,
          kisiTeks: poin.teks,
          alasanAI: s.alasanAI || `Dibuat khusus oleh AI sesuai indikator #${poin.nomor}.`,
          kataCocok: [],
          sumberCocok: 'ai_generated',
        };
      });
      return { tambahan, modelGen: dataGen.modelUsed || null, genError: null };
    } catch (genErr) {
      console.warn('Gagal membuat soal kekurangan via AI:', genErr?.message);
      return { tambahan: [], modelGen: null, genError: genErr?.message || 'Gagal membuat soal baru' };
    } finally {
      setGeneratingGapAI(false);
    }
  };

  // Tombol manual untuk melengkapi kekurangan soal indikator menggunakan AI
  const handleLengkapiKekuranganManual = async () => {
    if (!hasilSusun || generatingGapAI || curatingAI) return;
    const daftarPoin = hasilSusun.poinKisi || [];

    const { tambahan, modelGen, genError } = await jalankanBuatSoalKekurangan(
      daftarPoin,
      hasilSusun.hasilSoal || [],
      namaMapelAktif
    );
    if (tambahan.length === 0) {
      if (genError) alert(`⚠️ AI belum berhasil membuat soal tambahan: ${genError}`);
      return;
    }

    const gabungan = [...(hasilSusun.hasilSoal || []), ...tambahan].sort((a, b) => a.kisiNomor - b.kisiNomor);
    const ringkasanBaru = daftarPoin.map((p) => ({
      nomor: p.nomor,
      teks: p.teks,
      target: Math.max(1, Number(p.jumlah) || 1),
      jumlahDipilih: gabungan.filter((h) => h.kisiNomor === p.nomor).length,
    }));
    setHasilSusun((prev) => ({
      ...prev,
      hasilSoal: gabungan,
      ringkasanPerKisi: ringkasanBaru,
    }));
    setSelectedKisiIds((prev) => {
      const next = new Set(prev);
      tambahan.forEach((t) => next.add(t.soal.id));
      return next;
    });
    setAiStatusInfo((prev) => ({
      ...(prev || { mode: 'ai' }),
      jumlahBaruDibuatAI: (prev?.jumlahBaruDibuatAI || 0) + tambahan.length,
      modelGen: modelGen || prev?.modelGen,
    }));
  };

  // Jalankan kurasi soal Bank Soal oleh AI Gemini + otomatis buat soal baru jika stok kurang
  const handleSusunKisiKisi = async () => {
    if (!bisaCariAI) return;
    setCuratingAI(true);
    setAiStatusInfo(null);

    const daftarPoinInput =
      aiMode === 'harian'
        ? [{ nomor: 1, teks: topikHarian.trim(), jumlah: jumlahTarget }]
        : barisKisiValid.map((b, i) => ({
            nomor: i + 1,
            teks: b.teks.trim(),
            jumlah: Math.max(1, Number(b.jumlah) || 2),
          }));

    const teksGabungan = daftarPoinInput.map((p) => `${p.nomor}. ${p.teks}`).join('\n');
    const targetTotalAktif = aiMode === 'harian' ? jumlahTarget : totalTargetTabel;

    const { kandidatMap, kandidatPayload } =
      bankSoalMapelAktif.length > 0
        ? pilihKandidatUntukAI({
            kisiKisiTeks: teksGabungan,
            bankSoal: bankSoalMapelAktif,
            subtesKode: 'SEMUA',
            maxKandidat: 100,
            idSudahAda: existingBankSoalIds,
            existingFingerprints: existingFpList,
          })
        : { kandidatMap: new Map(), kandidatPayload: [] };

    let hasilDariBank = [];
    let statusAwal = {
      mode: kandidatPayload.length === 0 ? 'ai_only' : 'ai',
      model: null,
      totalDibaca: kandidatPayload.length,
      catatan: [],
    };

    if (kandidatPayload.length > 0) {
      try {
        const resp = await fetch('/api/smartParseQuiz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'kurasiKisiKisiBankSoal',
            jenjang: isModeTka ? `${jenjang} (TKA/UTBK)` : `${jenjang} Kelas ${kelasPilihan}`,
            mapel: namaMapelAktif,
            mode: aiMode,
            kisiKisi: daftarPoinInput,
            jumlahTarget: targetTotalAktif,
            prioritasVisual,
            kandidatSoal: kandidatPayload,
          }),
        });

        const data = await resp.json();
        if (!resp.ok || !data?.success) {
          throw new Error(data?.error || `HTTP_${resp.status}`);
        }

        const poinByNomor = new Map(daftarPoinInput.map((p) => [p.nomor, p]));
        const seenResultFp = new Set(existingFpList);
        hasilDariBank = (data.pilihan || [])
          .map((item) => {
            const soalAsli = kandidatMap.get(String(item.id));
            if (!soalAsli) return null;
            const fp = buatSidikJariSoal(soalAsli);
            if (fp && seenResultFp.has(fp)) return null;
            if (fp) seenResultFp.add(fp);
            const poin = poinByNomor.get(item.kisiNomor) || daftarPoinInput[0];
            return {
              soal: soalAsli,
              kisiNomor: poin.nomor,
              kisiTeks: poin.teks,
              alasanAI: item.alasan || '',
              kataCocok: [],
              sumberCocok: 'ai',
            };
          })
          .filter(Boolean)
          .sort((a, b) => a.kisiNomor - b.kisiNomor);

        statusAwal = {
          mode: 'ai',
          model: data.modelUsed,
          totalDibaca: kandidatPayload.length,
          catatan: data.catatanPerKisi || [],
        };
      } catch (err) {
        console.warn('AI kurator kisi-kisi fallback ke pencocok lokal:', err?.message);
        const res = susunSoalDariKisiKisi({
          kisiKisiTeks: teksGabungan,
          poinKisiTerstruktur: daftarPoinInput,
          bankSoal: bankSoalMapelAktif,
          subtesKode: 'SEMUA',
          jumlahTarget: targetTotalAktif,
          prioritasVisual,
          idSudahAda: existingBankSoalIds,
          existingFingerprints: existingFpList,
        });
        hasilDariBank = res.hasilSoal || [];
        statusAwal = { mode: 'fallback', reason: err?.message || 'Timeout / layanan AI sedang sibuk', totalDibaca: kandidatPayload.length };
      }
    }

    setCuratingAI(false);

    // Jika Bank Soal kosong (mis. IPS/IPAS/mapel tanpa stok) ATAU toggle otomatis aktif &
    // ada indikator yang stok Bank Soalnya kurang, langsung minta AI membuatkan soal barunya!
    let tambahanAI = [];
    let modelGen = null;
    let genError = null;
    const kekurangan = hitungKekuranganIndikator(daftarPoinInput, hasilDariBank);
    if ((autoBuatSoalAI || kandidatPayload.length === 0) && kekurangan.length > 0) {
      const resGen = await jalankanBuatSoalKekurangan(daftarPoinInput, hasilDariBank, namaMapelAktif);
      tambahanAI = resGen.tambahan;
      modelGen = resGen.modelGen;
      genError = resGen.genError;
    }

    const hasilFinal = [...hasilDariBank, ...tambahanAI].sort((a, b) => a.kisiNomor - b.kisiNomor);
    const ringkasanPerKisi = daftarPoinInput.map((p) => ({
      nomor: p.nomor,
      teks: p.teks,
      target: Math.max(1, Number(p.jumlah) || 1),
      jumlahDipilih: hasilFinal.filter((h) => h.kisiNomor === p.nomor).length,
    }));

    setHasilSusun({
      poinKisi: daftarPoinInput,
      hasilSoal: hasilFinal,
      ringkasanPerKisi,
      totalKandidat: kandidatPayload.length,
    });
    setSelectedKisiIds(new Set(hasilFinal.map((h) => h.soal.id)));
    setAiStatusInfo({
      ...statusAwal,
      jumlahDariBank: hasilDariBank.length,
      jumlahBaruDibuatAI: tambahanAI.length,
      modelGen,
      genError,
    });
  };

  const togglePilihKisi = (id) => {
    setSelectedKisiIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePilihJelajah = (id) => {
    setSelectedJelajahIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const jumlahTerpilihAktif = activeTab === 'kisi' ? selectedKisiIds.size : selectedJelajahIds.size;

  const handleMasukkanKeKuis = () => {
    let itemsKonversi = [];
    const seenFp = new Set(existingFpList);
    if (activeTab === 'kisi' && hasilSusun) {
      const dipilih = hasilSusun.hasilSoal.filter((h) => {
        if (!selectedKisiIds.has(h.soal.id)) return false;
        const fp = buatSidikJariSoal(h.soal);
        if (fp && seenFp.has(fp)) return false;
        if (fp) seenFp.add(fp);
        return true;
      });
      itemsKonversi = dipilih.map((h, idx) =>
        konversiBankSoalKeItemKuis(h.soal, idx, aiMode === 'kisi_tabel' ? `Kisi #${h.kisiNomor}: ${h.kisiTeks}` : h.kisiTeks)
      );
    } else {
      const dipilih = bankSoalHakTentor.filter((s) => {
        if (!selectedJelajahIds.has(s.id)) return false;
        const fp = buatSidikJariSoal(s);
        if (fp && seenFp.has(fp)) return false;
        if (fp) seenFp.add(fp);
        return true;
      });
      itemsKonversi = dipilih.map((s, idx) => konversiBankSoalKeItemKuis(s, idx));
    }
    if (itemsKonversi.length === 0) return;
    onSelectQuestions(itemsKonversi);
  };

  const renderKartuSoal = (soal, { checked, onToggle, badgeKisi = null, kataCocok = [], alasanAI = '' }) => {
    const soalFp = buatSidikJariSoal(soal);
    const sudahDiKuis = existingIdSet.has(String(soal.id)) || (soalFp && existingFpSet.has(soalFp));
    const punyaGambar = Array.isArray(soal.gambarUrls) && soal.gambarUrls.length > 0;
    const isExpanded = expandedId === soal.id;

    return (
      <div
        key={soal.id}
        style={{
          border: checked ? '1.5px solid #4f46e5' : '1px solid #e2e8f0',
          background: checked ? '#fafaff' : '#ffffff',
          borderRadius: 12,
          padding: 14,
          transition: 'border-color 0.15s ease, background 0.15s ease',
        }}
      >
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <button
            type="button"
            onClick={onToggle}
            aria-label="Pilih soal"
            style={{
              width: 22,
              height: 22,
              minWidth: 22,
              marginTop: 2,
              borderRadius: 6,
              border: checked ? 'none' : '1.5px solid #cbd5e1',
              background: checked ? '#4f46e5' : '#fff',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {checked && <Check size={14} strokeWidth={3} />}
          </button>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 6 }}>
              {badgeKisi && (
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                  background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe',
                }}>
                  {badgeKisi}
                </span>
              )}
              {soal.dibuatOlehAI ? (
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', color: '#fff',
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                }}>
                  <Sparkles size={11} /> Baru Dibuat AI
                </span>
              ) : (
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                  background: isModeTka ? '#ccfbf1' : '#dbeafe',
                  color: isModeTka ? '#0f766e' : '#1d4ed8',
                }}>
                  {isModeTka ? `🎯 ${jenjang === 'SMA' ? 'UTBK/TKA' : 'TKA'}` : `Kelas ${soal.kelas || kelasPilihan}`}
                </span>
                <span style={{
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: '#f1f5f9', color: '#334155',
                }}>
                  {soal.subtesKode} · {LABEL_TIPE[soal.tipeSoal] || 'PG'}
                </span>
                {soal.subbabHuruf && (
                  <span style={{
                    fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                    background: '#f5f3ff', color: '#6d28d9',
                  }}>
                    Subbab {soal.subbabHuruf}
                  </span>
                )}
                {soal.kesulitan && (
                  <span style={{
                    fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 999,
                    background: soal.kesulitan === 'mudah' ? '#dcfce7' : (soal.kesulitan === 'sedang' ? '#fef3c7' : '#fee2e2'),
                    color: soal.kesulitan === 'mudah' ? '#15803d' : (soal.kesulitan === 'sedang' ? '#b45309' : '#b91c1c'),
                    textTransform: 'capitalize',
                  }}>
                    {soal.kesulitan}
                  </span>
                )}
              )}
              {soal.dibuatOlehAI && (
                <span style={{
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: '#f1f5f9', color: '#334155',
                }}>
                  {LABEL_TIPE[soal.tipeSoal] || 'PG'}
                </span>
              )}
              {punyaGambar && (
                <span style={{
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: '#ecfdf5', color: '#047857', display: 'inline-flex', alignItems: 'center', gap: 4,
                }}>
                  <ImageIcon size={11} /> Bergambar
                </span>
              )}
              {sudahDiKuis && (
                <span style={{
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: '#fef3c7', color: '#92400e',
                }}>
                  Sudah ada di kuis
                </span>
              )}
              <span style={{ fontSize: 11, color: '#64748b', marginLeft: 'auto' }}>
                {soal.namaBab || soal.materi}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.55, color: '#1e293b', whiteSpace: 'pre-line' }}>
                {(soal.teksSoal || '').length > 260 && !isExpanded
                  ? `${soal.teksSoal.slice(0, 260)}...`
                  : soal.teksSoal}
              </div>
              {punyaGambar && (
                <img
                  src={soal.gambarUrls[0]}
                  alt="Ilustrasi soal"
                  style={{
                    width: 84, height: 64, objectFit: 'contain', borderRadius: 8,
                    border: '1px solid #e2e8f0', background: '#f8fafc', flexShrink: 0,
                  }}
                />
              )}
            </div>

            {alasanAI && (
              <div style={{
                marginTop: 8, padding: '6px 10px', borderRadius: 8,
                background: '#eef2ff', border: '1px solid #e0e7ff',
                fontSize: 11.5, color: '#3730a3', lineHeight: 1.45,
              }}>
                <strong>✨ Alasan AI:</strong> {alasanAI}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {kataCocok.map((kw) => (
                  <span key={kw} style={{ fontSize: 10.5, color: '#64748b', background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1px 6px', borderRadius: 6 }}>
                    #{kw}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : soal.id)}
                style={{
                  background: 'none', border: 'none', color: '#4f46e5', fontSize: 12,
                  fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, padding: 0,
                }}
              >
                {isExpanded ? <>Tutup detail <ChevronUp size={13} /></> : <>Lihat opsi & kunci <ChevronDown size={13} /></>}
              </button>
            </div>

            {isExpanded && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #e2e8f0', fontSize: 12.5, color: '#334155' }}>
                {soal.bacaan && (
                  <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, marginBottom: 8, fontSize: 12, color: '#475569', whiteSpace: 'pre-line' }}>
                    <strong>Bacaan:</strong> {soal.bacaan}
                  </div>
                )}
                {soal.tipeSoal === 'benar_salah' && Array.isArray(soal.pernyataan) ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
                    {soal.pernyataan.map((p, pi) => (
                      <div key={pi} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, background: '#f8fafc', padding: '6px 10px', borderRadius: 6 }}>
                        <span>{pi + 1}. {p.teks}</span>
                        <strong style={{ color: p.kunci === 'benar' ? '#059669' : '#dc2626', flexShrink: 0 }}>
                          {p.kunci === 'benar' ? 'Benar' : 'Salah'}
                        </strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6, marginBottom: 8 }}>
                    {(
                      Array.isArray(soal.opsiJawaban) && soal.opsiJawaban.length > 0
                        ? soal.opsiJawaban
                        : Array.isArray(soal.opsi)
                          ? soal.opsi.map((o, oi) => ({
                              key: o?.label || o?.key || ['A', 'B', 'C', 'D', 'E'][oi] || 'A',
                              teks: o?.text || o?.teks || (typeof o === 'string' ? o : ''),
                            }))
                          : []
                    ).map((o) => (
                      <div key={o.key} style={{ background: '#f8fafc', padding: '6px 10px', borderRadius: 6 }}>
                        <strong>{o.key}.</strong> {o.teks}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ background: '#ecfdf5', color: '#065f46', padding: '8px 10px', borderRadius: 8 }}>
                  <strong>
                    Kunci: {soal.kunciTeks || (Array.isArray(soal.kunci) ? soal.kunci.join(', ') : String(soal.kunci || '-'))}
                  </strong>
                  {soal.pembahasan && (
                    <div style={{ marginTop: 4, color: '#047857', whiteSpace: 'pre-line' }}>
                      {soal.pembahasan}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          background: '#ffffff', width: '100%', maxWidth: 920, maxHeight: '90vh',
          borderRadius: 18, boxShadow: '0 24px 60px rgba(15, 23, 42, 0.22)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}
      >
        {/* Header Minimalis */}
        <div style={{
          padding: '18px 22px', borderBottom: '1px solid #e2e8f0',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={19} color="#4f46e5" />
              Cari Soal AI & Bank Soal Gemilang
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
              {punyaAksesBankSoalAktif ? <Lock size={12} color="#64748b" /> : <Sparkles size={12} color="#4f46e5" />}
              {loadingFs
                ? 'Menyiapkan Bank Soal sesuai kelas & mapel Anda...'
                : !punyaAksesBankSoalAktif
                  ? `Mode Buat Soal AI untuk ${namaMapelAktif} (${labelKelasAktif}) · Bank Soal mapel lain tetap terkunci.`
                  : bankSoalMapelAktif.length > 0
                    ? `${bankSoalMapelAktif.length} soal resmi tersedia di folder ${labelKelasAktif} · ${namaMapelAktif}.`
                    : `Folder ${labelKelasAktif} · ${namaMapelAktif} sedang menyusul — tetap terkunci aman (tidak mencampur kelas lain), AI siap buatkan soal baru.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 34, height: 34, borderRadius: 10, border: '1px solid #e2e8f0',
              background: '#fff', color: '#475569', display: 'flex', alignItems: 'center',
              justifyContent: 'center', cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Bar Tab + Pemilih Jenjang & Mapel (TERKUNCI HAK TENTOR) */}
        <div style={{
          padding: '12px 22px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0',
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10,
        }}>
          <div style={{ display: 'flex', gap: 6, background: '#e2e8f0', padding: 3, borderRadius: 10 }}>
            <button
              type="button"
              onClick={() => setActiveTab('kisi')}
              style={{
                padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
                background: activeTab === 'kisi' ? '#ffffff' : 'transparent',
                color: activeTab === 'kisi' ? '#4338ca' : '#475569',
                boxShadow: activeTab === 'kisi' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <Sparkles size={14} /> Cari Soal dengan AI
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('jelajah')}
              style={{
                padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
                background: activeTab === 'jelajah' ? '#ffffff' : 'transparent',
                color: activeTab === 'jelajah' ? '#0f172a' : '#475569',
                boxShadow: activeTab === 'jelajah' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <BookOpen size={14} /> Jelajah Bank Soal
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <select
              value={jenjang}
              onChange={(e) => handleGantiJenjang(e.target.value)}
              style={{
                padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                background: '#fff', fontSize: 12.5, fontWeight: 600, color: '#1e293b', cursor: 'pointer',
              }}
            >
              {allowedJenjangList.map((j) => (
                <option key={j} value={j}>
                  {j === 'SMA' ? 'Jenjang SMA / UTBK' : `Jenjang ${j}`}
                </option>
              ))}
            </select>

            <select
              value={kelasPilihan}
              onChange={(e) => handleGantiKelas(e.target.value)}
              style={{
                padding: '7px 10px', borderRadius: 8,
                border: isModeTka ? '1.5px solid #0d9488' : '1.5px solid #2563eb',
                background: isModeTka ? '#f0fdfa' : '#eff6ff',
                fontSize: 12.5, fontWeight: 700,
                color: isModeTka ? '#0f766e' : '#1d4ed8',
                cursor: 'pointer',
              }}
            >
              <optgroup label={`📁 Latihan Harian per Kelas (${jenjang})`}>
                {daftarOpsiKelasJenjang.map((k) => (
                  <option key={k.kelas} value={String(k.kelas)}>
                    {k.label} {k.jumlahSoal > 0 ? `(${k.jumlahSoal} soal)` : '(Menyusul)'}
                  </option>
                ))}
              </optgroup>
              <optgroup label="🎯 Khusus Ujian Lintas Bab">
                <option value="TKA">
                  {jenjang === 'SMA' ? '🎯 UTBK / TKA SMA (Lintas Bab)' : `🎯 Khusus TKA ${jenjang} (Lintas Bab)`}
                </option>
              </optgroup>
            </select>

            <select
              value={subtesKode}
              onChange={(e) => {
                setSubtesKode(e.target.value);
                setFilterBab('SEMUA');
                setFilterSubbab('SEMUA');
                setHasilSusun(null);
                setAiStatusInfo(null);
              }}
              style={{
                padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                background: '#fff', fontSize: 12.5, fontWeight: 600, color: '#1e293b',
                cursor: 'pointer', maxWidth: 290,
              }}
            >
              {isAdminUser ? (
                <>
                  <option value="SEMUA">Semua Mapel (Admin)</option>
                  {semuaOpsiMapel.map((st) => (
                    <option key={st.kode} value={st.kode}>
                      {st.nama}
                    </option>
                  ))}
                </>
              ) : (
                <>
                  {daftarMapelHakTentor.length > 0 && (
                    <optgroup label="Mapel Akun Anda (Bank Soal + AI)">
                      {daftarMapelHakTentor.map((st) => (
                        <option key={st.kode} value={st.kode}>
                          {st.nama}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {daftarMapelLainAI.length > 0 && (
                    <optgroup label="Mapel Lain — Khusus Buat Soal Baru dengan AI">
                      {daftarMapelLainAI.map((st) => (
                        <option key={st.kode} value={st.kode}>
                          {st.nama} (AI)
                        </option>
                      ))}
                    </optgroup>
                  )}
                </>
              )}
            </select>
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px' }}>
          {/* Pagar Visual Anti-Salah-Kelas */}
          <div style={{
            marginBottom: 14, padding: '9px 13px', borderRadius: 10, fontSize: 12, lineHeight: 1.5,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8,
            background: isModeTka ? '#f0fdfa' : '#eff6ff',
            border: `1px solid ${isModeTka ? '#99f6e4' : '#bfdbfe'}`,
            color: isModeTka ? '#115e59' : '#1e40af',
          }}>
            <span>
              {isModeTka ? (
                <>
                  <strong>🎯 Mode Khusus {labelKelasAktif}:</strong> Menampilkan soal kompilasi lintas bab/kelas khusus persiapan ujian akhir. Untuk latihan harian per bab, pilih kelas spesifik di dropdown atas.
                </>
              ) : (
                <>
                  <strong>🔒 Folder Terkunci — {labelKelasAktif}:</strong> Hanya menampilkan soal resmi <strong>{labelKelasAktif}</strong> sesuai urutan Bab Modul PDF. Soal kelas lain &amp; soal TKA tidak akan tercampur.
                </>
              )}
            </span>
            {!isModeTka && infoFolderKelasAktif?.status === 'menyusul' && (
              <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: '#fef3c7', color: '#92400e' }}>
                Folder Lokal Menyusul · AI Tetap Siap
              </span>
            )}
          </div>

          {activeTab === 'kisi' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {bankSoalMapelAktif.length === 0 && !loadingFs && (
                <div style={{
                  padding: '10px 14px', borderRadius: 11,
                  background: '#eef2ff', border: '1px solid #c7d2fe',
                  color: '#3730a3', fontSize: 12.5, lineHeight: 1.5,
                  display: 'flex', alignItems: 'flex-start', gap: 8,
                }}>
                  <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    {!punyaAksesBankSoalAktif ? (
                      <>
                        <strong>Mode Buat Soal Baru dengan AI ({namaMapelAktif} · {jenjang}):</strong>{' '}
                        Mapel ini belum terdaftar pada akun Anda sehingga Bank Soal mapel lain tetap terkunci, namun AI siap langsung membuatkan soal baru HOTS lengkap dengan kunci &amp; pembahasan sesuai kisi-kisi yang Anda ketik.
                      </>
                    ) : (
                      <>
                        <strong>AI Pembuat Soal Langsung Aktif ({namaMapelAktif} · {jenjang}):</strong>{' '}
                        Stok Bank Soal untuk mapel ini belum tersedia di sistem — cukup ketik topik atau isi tabel kisi-kisi di bawah, lalu AI akan langsung membuatkan soal baru lengkap dengan kunci jawaban &amp; pembahasan.
                      </>
                    )}
                  </div>
                </div>
              )}
              {/* Pemilih Mode: Latihan Harian vs Tabel Kisi-Kisi Ujian */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => setAiMode('harian')}
                      style={{
                        padding: '6px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                        border: aiMode === 'harian' ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                        background: aiMode === 'harian' ? '#eef2ff' : '#fff',
                        color: aiMode === 'harian' ? '#4338ca' : '#475569',
                      }}
                    >
                      📝 Latihan Harian (1 Topik)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiMode('kisi_tabel')}
                      style={{
                        padding: '6px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                        border: aiMode === 'kisi_tabel' ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                        background: aiMode === 'kisi_tabel' ? '#eef2ff' : '#fff',
                        color: aiMode === 'kisi_tabel' ? '#4338ca' : '#475569',
                      }}
                    >
                      📋 Kisi-Kisi Ujian (Tabel)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (aiMode === 'harian') {
                        setTopikHarian(CONTOH_HARIAN[subtesKode] || CONTOH_HARIAN.MTK);
                      } else {
                        const preset = CONTOH_TABEL_KISI[subtesKode] || CONTOH_TABEL_KISI.MTK;
                        setBarisKisi(preset.map((p, idx) => ({ id: idx + 1, teks: p.teks, jumlah: p.jumlah })));
                      }
                    }}
                    style={{
                      background: 'none', border: 'none', color: '#4f46e5', fontSize: 12,
                      fontWeight: 600, cursor: 'pointer', padding: 0,
                    }}
                  >
                    Isi contoh
                  </button>
                </div>

                {aiMode === 'harian' ? (
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#1e293b', marginBottom: 6 }}>
                      Mau latihan materi apa hari ini?
                    </label>
                    <input
                      type="text"
                      value={topikHarian}
                      onChange={(e) => setTopikHarian(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && bisaCariAI) handleSusunKisiKisi(); }}
                      placeholder={`Contoh: ${CONTOH_HARIAN[subtesKode] || 'Soal cerita kelas 8 tentang materi hari ini...'}`}
                      style={{
                        width: '100%', boxSizing: 'border-box', padding: '11px 13px', borderRadius: 10,
                        border: '1px solid #cbd5e1', fontSize: 13.5, background: '#fff', color: '#0f172a',
                      }}
                    />
                  </div>
                ) : (
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#1e293b', marginBottom: 8 }}>
                      Isi Tabel Kisi-Kisi Ujian (1 baris = 1 materi / indikator)
                    </label>
                    <div style={{ border: '1px solid #cbd5e1', borderRadius: 10, overflow: 'hidden', background: '#fff' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                        <thead>
                          <tr style={{ background: '#f1f5f9', color: '#334155', textAlign: 'left' }}>
                            <th style={{ padding: '8px 10px', width: 42, textAlign: 'center', borderBottom: '1px solid #e2e8f0' }}>No</th>
                            <th style={{ padding: '8px 10px', borderBottom: '1px solid #e2e8f0' }}>Materi / Indikator Kisi-Kisi</th>
                            <th style={{ padding: '8px 10px', width: 88, textAlign: 'center', borderBottom: '1px solid #e2e8f0' }}>Jml Soal</th>
                            <th style={{ padding: '8px 6px', width: 38, borderBottom: '1px solid #e2e8f0' }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {barisKisi.map((row, idx) => (
                            <tr key={row.id} style={{ borderBottom: idx < barisKisi.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                              <td style={{ padding: '6px 8px', textAlign: 'center', fontWeight: 700, color: '#64748b' }}>
                                {idx + 1}
                              </td>
                              <td style={{ padding: '6px 8px' }}>
                                <input
                                  type="text"
                                  value={row.teks}
                                  onChange={(e) => updateBarisKisi(row.id, 'teks', e.target.value)}
                                  placeholder={`Tulis materi kisi-kisi ke-${idx + 1}...`}
                                  style={{
                                    width: '100%', boxSizing: 'border-box', padding: '7px 10px',
                                    borderRadius: 7, border: '1px solid #e2e8f0', fontSize: 13, color: '#0f172a',
                                  }}
                                />
                              </td>
                              <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                                <input
                                  type="number"
                                  min={1}
                                  max={15}
                                  value={row.jumlah}
                                  onChange={(e) => updateBarisKisi(row.id, 'jumlah', Number(e.target.value))}
                                  style={{
                                    width: 58, padding: '6px 6px', textAlign: 'center',
                                    borderRadius: 7, border: '1px solid #e2e8f0', fontSize: 13, fontWeight: 700,
                                  }}
                                />
                              </td>
                              <td style={{ padding: '6px 6px', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => hapusBarisKisi(row.id)}
                                  disabled={barisKisi.length <= 1}
                                  title="Hapus baris"
                                  style={{
                                    background: 'none', border: 'none', color: barisKisi.length <= 1 ? '#cbd5e1' : '#ef4444',
                                    cursor: barisKisi.length <= 1 ? 'default' : 'pointer', padding: 4,
                                  }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button
                      type="button"
                      onClick={tambahBarisKisi}
                      style={{
                        marginTop: 8, padding: '6px 12px', borderRadius: 8, border: '1px dashed #94a3b8',
                        background: '#fff', color: '#334155', fontSize: 12, fontWeight: 700,
                        cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                      }}
                    >
                      <Plus size={13} /> Tambah Baris Materi
                    </button>
                  </div>
                )}

                <div style={{
                  display: 'flex', flexWrap: 'wrap', alignItems: 'center',
                  justifyContent: 'space-between', gap: 12, marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0',
                }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
                    {aiMode === 'harian' ? (
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                        Jumlah soal:
                        <select
                          value={jumlahTarget}
                          onChange={(e) => setJumlahTarget(Number(e.target.value))}
                          style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontSize: 12.5, fontWeight: 700 }}
                        >
                          {[5, 10, 15, 20, 25].map((n) => (
                            <option key={n} value={n}>{n} soal</option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                        Total target: {barisKisiValid.length > 0 ? totalTargetTabel : 0} soal ({barisKisiValid.length} materi)
                      </span>
                    )}

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#334155', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={prioritasVisual}
                        onChange={(e) => setPrioritasVisual(e.target.checked)}
                      />
                      Prioritaskan soal bergambar / HOTS
                    </label>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#4338ca', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={autoBuatSoalAI}
                        onChange={(e) => setAutoBuatSoalAI(e.target.checked)}
                      />
                      Buat soal baru dengan AI jika stok Bank Soal kurang
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={handleSusunKisiKisi}
                    disabled={!bisaCariAI}
                    style={{
                      padding: '9px 18px', borderRadius: 10, border: 'none',
                      background: !bisaCariAI ? '#94a3b8' : '#4f46e5',
                      color: '#fff', fontSize: 13.5, fontWeight: 700,
                      cursor: bisaCariAI ? 'pointer' : 'not-allowed',
                      display: 'inline-flex', alignItems: 'center', gap: 7,
                    }}
                  >
                    {(loadingFs || curatingAI || generatingGapAI) ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                    {curatingAI
                      ? 'AI Membaca Bank Soal...'
                      : generatingGapAI
                        ? 'AI Membuat Soal Baru...'
                        : bankSoalMapelAktif.length === 0
                          ? 'Buat Soal dengan AI'
                          : 'Cari & Susun dengan AI'}
                  </button>
                </div>
              </div>

              {(curatingAI || generatingGapAI) && (
                <div style={{
                  padding: 20, borderRadius: 12, background: '#eef2ff', border: '1px solid #c7d2fe',
                  display: 'flex', alignItems: 'center', gap: 12, color: '#3730a3', fontSize: 13, fontWeight: 600,
                }}>
                  <Loader2 size={20} className="spin" />
                  <div>
                    <div>
                      {generatingGapAI
                        ? '✨ Stok Bank Soal pada sebagian indikator kurang — AI sedang membuatkan soal baru yang tepat sasaran...'
                        : 'AI sedang membaca bacaan, pertanyaan, dan pembahasan di Bank Soal...'}
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 500, color: '#4f46e5', marginTop: 2 }}>
                      {generatingGapAI
                        ? 'Soal baru dilengkapi kunci jawaban terverifikasi & pembahasan langkah demi langkah.'
                        : 'Memastikan setiap soal benar-benar sesuai indikator & capaian yang diminta (biasanya 2–5 detik).'}
                    </div>
                  </div>
                </div>
              )}

              {!curatingAI && !generatingGapAI && hasilSusun && (() => {
                const sisaKekurangan = hitungKekuranganIndikator(hasilSusun.poinKisi || [], hasilSusun.hasilSoal || []);
                const totalKurang = sisaKekurangan.reduce((acc, k) => acc + k.kurang, 0);
                return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {aiStatusInfo && (
                    <div style={{
                      fontSize: 12, fontWeight: 600, padding: '9px 12px', borderRadius: 10,
                      background: (aiStatusInfo.mode === 'ai' || (aiStatusInfo.jumlahBaruDibuatAI || 0) > 0) ? '#ecfdf5' : '#fef2f2',
                      color: (aiStatusInfo.mode === 'ai' || (aiStatusInfo.jumlahBaruDibuatAI || 0) > 0) ? '#065f46' : '#991b1b',
                      border: `1px solid ${(aiStatusInfo.mode === 'ai' || (aiStatusInfo.jumlahBaruDibuatAI || 0) > 0) ? '#a7f3d0' : '#fecaca'}`,
                      display: 'flex', flexDirection: 'column', gap: 6,
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <span>
                          {aiStatusInfo.mode === 'ai_only'
                            ? `✨ Selesai (${aiStatusInfo.modelGen || 'AI Gemini'}): ${aiStatusInfo.jumlahBaruDibuatAI || hasilSusun.hasilSoal.length} soal baru ${namaMapelAktif} (${jenjang}) berhasil dibuat AI sesuai kisi-kisi.`
                            : aiStatusInfo.mode === 'ai'
                              ? `✨ Selesai (${aiStatusInfo.model || aiStatusInfo.modelGen || 'AI Gemini'}): ${aiStatusInfo.jumlahDariBank ?? hasilSusun.hasilSoal.length} soal dari Bank Soal${(aiStatusInfo.jumlahBaruDibuatAI || 0) > 0 ? ` + ${aiStatusInfo.jumlahBaruDibuatAI} soal baru dibuat AI` : ''} (0 duplikat).`
                              : `⚠️ Layanan kurator Bank Soal sedang sibuk (${aiStatusInfo.reason || 'gagal terhubung'}), memakai pencocokan lokal ketat${(aiStatusInfo.jumlahBaruDibuatAI || 0) > 0 ? ` + ${aiStatusInfo.jumlahBaruDibuatAI} soal baru dibuat AI` : ''}.`}
                        </span>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {totalKurang > 0 && (
                            <button
                              type="button"
                              onClick={handleLengkapiKekuranganManual}
                              style={{
                                padding: '5px 11px', borderRadius: 7, border: 'none',
                                background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                                color: 'white', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                                display: 'inline-flex', alignItems: 'center', gap: 4,
                              }}
                            >
                              <Sparkles size={12} /> Buatkan {totalKurang} Soal Kekurangan dengan AI
                            </button>
                          )}
                          {aiStatusInfo.mode === 'fallback' && (
                            <button
                              type="button"
                              onClick={handleSusunKisiKisi}
                              style={{
                                padding: '4px 10px', borderRadius: 7, border: '1px solid #fca5a5',
                                background: 'white', color: '#b91c1c', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                              }}
                            >
                              Coba Kurasi AI Lagi
                            </button>
                          )}
                        </div>
                      </div>
                      {aiStatusInfo.genError && (
                        <div style={{ fontSize: 11, color: '#b91c1c', fontWeight: 600 }}>
                          ⚠️ Pembuatan soal baru otomatis tertunda ({aiStatusInfo.genError}). Klik "Buatkan {totalKurang} Soal Kekurangan dengan AI" untuk mencoba lagi.
                        </div>
                      )}
                      {aiStatusInfo.mode === 'ai' && Array.isArray(aiStatusInfo.catatan) && aiStatusInfo.catatan.length > 0 && (
                        <div style={{ fontSize: 11, color: '#047857', fontWeight: 500, borderTop: '1px dashed #a7f3d0', paddingTop: 5 }}>
                          {aiStatusInfo.catatan.map((c) => (
                            <div key={c.nomor}>• Indikator #{c.nomor}: {c.catatan}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {hasilSusun.ringkasanPerKisi.length > 1 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {hasilSusun.ringkasanPerKisi.map((rk) => {
                        const kosong = rk.jumlahDipilih === 0;
                        return (
                          <span
                            key={rk.nomor}
                            style={{
                              fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999,
                              background: kosong ? '#fef3c7' : '#ecfdf5',
                              color: kosong ? '#92400e' : '#065f46',
                              border: `1px solid ${kosong ? '#fde68a' : '#a7f3d0'}`,
                            }}
                          >
                            #{rk.nomor} {rk.teks.length > 28 ? `${rk.teks.slice(0, 28)}…` : rk.teks}: {rk.jumlahDipilih} soal
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {hasilSusun.hasilSoal.length === 0 ? (
                    <div style={{
                      padding: 24, textAlign: 'center', borderRadius: 12,
                      border: '1px dashed #cbd5e1', color: '#64748b', fontSize: 13.5,
                    }}>
                      <AlertCircle size={22} style={{ marginBottom: 6, color: '#f59e0b' }} />
                      <div>Belum ada soal yang cocok di Bank Soal untuk indikator tersebut.</div>
                      <div style={{ fontSize: 12, marginTop: 4 }}>
                        Anda dapat meminta AI membuatkan soal baru khusus sesuai indikator ini secara langsung.
                      </div>
                      {totalKurang > 0 && (
                        <button
                          type="button"
                          onClick={handleLengkapiKekuranganManual}
                          style={{
                            marginTop: 12, padding: '8px 16px', borderRadius: 9, border: 'none',
                            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                            color: '#fff', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                          }}
                        >
                          <Sparkles size={14} /> Buatkan {totalKurang} Soal Baru dengan AI
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                          Ditemukan {hasilSusun.hasilSoal.length} soal paling sesuai ({selectedKisiIds.size} dicentang)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedKisiIds.size === hasilSusun.hasilSoal.length) {
                              setSelectedKisiIds(new Set());
                            } else {
                              setSelectedKisiIds(new Set(hasilSusun.hasilSoal.map((h) => h.soal.id)));
                            }
                          }}
                          style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                        >
                          {selectedKisiIds.size === hasilSusun.hasilSoal.length ? 'Batal pilih semua' : 'Pilih semua'}
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {hasilSusun.hasilSoal.map((h) =>
                          renderKartuSoal(h.soal, {
                            checked: selectedKisiIds.has(h.soal.id),
                            onToggle: () => togglePilihKisi(h.soal.id),
                            badgeKisi: aiMode === 'kisi_tabel' ? `Kisi #${h.kisiNomor}` : 'Sesuai Materi',
                            kataCocok: h.kataCocok,
                            alasanAI: h.alasanAI || '',
                          })
                        )}
                      </div>
                    </>
                  )}
                </div>
                );
              })()}
            </div>
          ) : (
            /* TAB 2: JELAJAH BANK SOAL (TERKUNCI MAPEL HAK TENTOR) */
            !punyaAksesBankSoalAktif ? (
              <div style={{
                padding: 28, textAlign: 'center', borderRadius: 14,
                border: '1px dashed #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: 13.5,
              }}>
                <Lock size={24} style={{ marginBottom: 8, color: '#64748b' }} />
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                  Jelajah Bank Soal Khusus Mapel Akun Anda
                </div>
                <div style={{ fontSize: 12.5, maxWidth: 480, margin: '0 auto 14px' }}>
                  Mapel <strong>{namaMapelAktif}</strong> belum terdaftar pada profil akun Anda sehingga isi Bank Soal tetap terjaga kerahasiaannya. Gunakan tab <strong>Cari Soal dengan AI</strong> untuk langsung membuat soal baru sesuai kisi-kisi Anda.
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('kisi')}
                  style={{
                    padding: '8px 16px', borderRadius: 9, border: 'none',
                    background: '#4f46e5', color: '#fff', fontSize: 12.5, fontWeight: 700,
                    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                  }}
                >
                  <Sparkles size={14} /> Buat Soal {namaMapelAktif} dengan AI
                </button>
              </div>
            ) : bankSoalMapelAktif.length === 0 ? (
              <div style={{
                padding: 28, textAlign: 'center', borderRadius: 14,
                border: '1px dashed #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: 13.5,
              }}>
                <AlertCircle size={24} style={{ marginBottom: 8, color: '#f59e0b' }} />
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                  Belum ada stok Bank Soal untuk {namaMapelAktif} ({jenjang})
                </div>
                <div style={{ fontSize: 12.5, maxWidth: 480, margin: '0 auto 14px' }}>
                  Anda tetap bisa langsung menyusun soal menggunakan tab <strong>Cari Soal dengan AI</strong> — ketik topik atau tabel kisi-kisi, lalu AI akan membuatkan soal lengkap beserta kunci &amp; pembahasannya.
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('kisi')}
                  style={{
                    padding: '8px 16px', borderRadius: 9, border: 'none',
                    background: '#4f46e5', color: '#fff', fontSize: 12.5, fontWeight: 700,
                    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                  }}
                >
                  <Sparkles size={14} /> Buat Soal {namaMapelAktif} dengan AI
                </button>
              </div>
            ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 220px' }}>
                  <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setLimitTampil(30); }}
                    placeholder="Cari topik atau kata kunci..."
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '8px 12px 8px 34px',
                      borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 13,
                    }}
                  />
                </div>

                {daftarBab.length > 0 && (
                  <select
                    value={filterBab}
                    onChange={(e) => { setFilterBab(e.target.value); setFilterSubbab('SEMUA'); setLimitTampil(30); }}
                    style={{
                      padding: '8px 10px', borderRadius: 9, border: '1px solid #cbd5e1',
                      background: '#fff', fontSize: 12.5, maxWidth: 260, fontWeight: 600,
                    }}
                  >
                    <option value="SEMUA">Semua Bab ({bankSoalMapelAktif.length} soal)</option>
                    {daftarBab.map((b) => (
                      <option key={b.nama} value={b.nama}>{b.nama} ({b.jumlah} soal)</option>
                    ))}
                  </select>
                )}

                {daftarSubbab.length > 0 && (
                  <select
                    value={filterSubbab}
                    onChange={(e) => { setFilterSubbab(e.target.value); setLimitTampil(30); }}
                    style={{
                      padding: '8px 10px', borderRadius: 9, border: '1px solid #c4b5fd',
                      background: '#f5f3ff', color: '#5b21b6', fontSize: 12.5, maxWidth: 260, fontWeight: 600,
                    }}
                  >
                    <option value="SEMUA">Semua Subbab</option>
                    {daftarSubbab.map((sb) => (
                      <option key={sb.key} value={sb.key}>{sb.label} ({sb.jumlah})</option>
                    ))}
                  </select>
                )}

                <select
                  value={filterKesulitan}
                  onChange={(e) => { setFilterKesulitan(e.target.value); setLimitTampil(30); }}
                  style={{
                    padding: '8px 10px', borderRadius: 9, border: '1px solid #cbd5e1',
                    background: '#fff', fontSize: 12.5,
                  }}
                >
                  <option value="SEMUA">Semua Level</option>
                  <option value="mudah">Mudah</option>
                  <option value="sedang">Sedang</option>
                  <option value="sulit">Sulit / HOTS</option>
                </select>

                <label style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600,
                  color: hanyaBergambar ? '#047857' : '#475569',
                  background: hanyaBergambar ? '#ecfdf5' : '#f8fafc',
                  border: `1px solid ${hanyaBergambar ? '#a7f3d0' : '#e2e8f0'}`,
                  padding: '7px 11px', borderRadius: 9, cursor: 'pointer',
                }}>
                  <input
                    type="checkbox"
                    checked={hanyaBergambar}
                    onChange={(e) => setHanyaBergambar(e.target.checked)}
                  />
                  Bergambar saja
                </label>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 12.5, color: '#64748b' }}>
                  Menampilkan {Math.min(limitTampil, daftarJelajah.length)} dari <strong>{daftarJelajah.length}</strong> soal di folder <strong>{labelKelasAktif}</strong>
                </div>
                {daftarJelajah.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handlePilihAcakJelajah(5)}
                      style={{
                        padding: '5px 10px', borderRadius: 8, border: '1px solid #c7d2fe',
                        background: '#eef2ff', color: '#4338ca', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      🎲 Pilih 5 Acak
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePilihAcakJelajah(10)}
                      style={{
                        padding: '5px 10px', borderRadius: 8, border: '1px solid #c7d2fe',
                        background: '#eef2ff', color: '#4338ca', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      🎲 Pilih 10 Acak
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {daftarJelajah.slice(0, limitTampil).map((soal) =>
                  renderKartuSoal(soal, {
                    checked: selectedJelajahIds.has(soal.id),
                    onToggle: () => togglePilihJelajah(soal.id),
                  })
                )}
              </div>

              {daftarJelajah.length > limitTampil && (
                <button
                  type="button"
                  onClick={() => setLimitTampil((prev) => prev + 30)}
                  style={{
                    alignSelf: 'center', padding: '8px 18px', borderRadius: 9,
                    border: '1px solid #cbd5e1', background: '#fff', color: '#334155',
                    fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  Tampilkan lebih banyak ({daftarJelajah.length - limitTampil} tersisa)
                </button>
              )}
            </div>
            )
          )}
        </div>

        {/* Sticky Footer */}
        <div style={{
          padding: '14px 22px', borderTop: '1px solid #e2e8f0', background: '#f8fafc',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>
            {jumlahTerpilihAktif > 0
              ? `${jumlahTerpilihAktif} soal siap dimasukkan ke kuis (tetap bisa diedit manual)`
              : 'Centang soal yang ingin dimasukkan ke kuis'}
          </span>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '9px 16px', borderRadius: 10, border: '1px solid #cbd5e1',
                background: '#fff', color: '#334155', fontSize: 13, fontWeight: 600, cursor: 'pointer',
              }}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleMasukkanKeKuis}
              disabled={jumlahTerpilihAktif === 0}
              style={{
                padding: '9px 18px', borderRadius: 10, border: 'none',
                background: jumlahTerpilihAktif === 0 ? '#cbd5e1' : '#4f46e5',
                color: '#fff', fontSize: 13.5, fontWeight: 700,
                cursor: jumlahTerpilihAktif === 0 ? 'not-allowed' : 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 6,
              }}
            >
              <Plus size={16} /> Masukkan {jumlahTerpilihAktif} Soal ke Kuis
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BankSoalKisiKisiModal;
