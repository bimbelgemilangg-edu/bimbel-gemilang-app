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
  DAFTAR_SUBTES_LATIHAN,
  DAFTAR_SUBTES_LATIHAN_SMP,
  DAFTAR_SUBTES_LATIHAN_SD,
  susunBankSoalLatihanSmp,
  susunBankSoalLatihanSd,
  susunBankSoalLatihanUtbk,
} from '../../../data/ambisLatihanBankSoal';
import {
  susunSoalDariKisiKisi,
  pilihKandidatUntukAI,
  konversiBankSoalKeItemKuis,
  tebakSubtesDariMapel,
  deduplikasiBankSoal,
  buatSidikJariSoal,
} from '../../../utils/pencocokKisiKisiBankSoal';

// Cache Firestore bank_soal per sesi browser agar hemat kuota & cepat dibuka ulang
let _cacheFirestoreBankSoal = null;

const CONTOH_HARIAN = {
  MTK: 'Teorema Pythagoras dan bangun ruang sisi datar',
  IPA: 'Sistem pernapasan dan pencernaan manusia',
  BIN: 'Teks berita, ide pokok paragraf, dan kalimat efektif',
  BIG: 'Narrative text (fable / imaginative story) dan moral value',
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

function ekstrakKodeSubtesDiizinkan(daftarNamaMapel = [], jenjang = 'SMP') {
  const allowed = new Set();
  daftarNamaMapel.forEach((raw) => {
    const u = String(raw || '').toLowerCase();
    if (!u) return;
    if (jenjang === 'SMA') {
      const k = tebakSubtesDariMapel(raw, 'SMA');
      if (k && k !== 'SEMUA') allowed.add(k);
      if (u.includes('matematika') || u.includes('mtk')) {
        allowed.add('PM');
        allowed.add('PK');
      }
      if (u.includes('indonesia')) {
        allowed.add('LBIN');
        allowed.add('PBM');
        allowed.add('PPU');
      }
      if (u.includes('inggris') || u.includes('english')) allowed.add('LBING');
      return;
    }

    if (u.includes('matematika') || u.includes('mtk') || u.includes('numerasi')) allowed.add('MTK');
    if (u.includes('indonesia') || u.includes('bindo') || /\bbin\b/.test(u) || u.includes('literasi')) allowed.add('BIN');
    if (
      jenjang === 'SMP' &&
      (u.includes('ipa') || u.includes('ipas') || u.includes('biologi') || u.includes('fisika') || u.includes('kimia') || u.includes('sains'))
    ) {
      allowed.add('IPA');
    }
    if (jenjang === 'SMP' && (u.includes('inggris') || u.includes('english') || /\bbig\b/.test(u))) {
      allowed.add('BIG');
    }
  });
  return allowed;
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

  // 🔒 HAK JENJANG TENTOR (hanya jenjang yang benar-benar diampu tentor dari mapel & jadwal admin)
  const allowedJenjangList = useMemo(() => {
    if (isAdminUser) return ['SMP', 'SD', 'SMA'];
    const setJ = new Set();
    const sumber = [
      subject,
      targetJenjang,
      ...(Array.isArray(allowedSubjects) ? allowedSubjects : []),
      ...(Array.isArray(allowedSchedules)
        ? allowedSchedules.flatMap((s) => [s.level, s.title, s.mapelName])
        : []),
    ];
    sumber.forEach((t) => {
      ekstrakJenjangDariTeks(t).forEach((j) => setJ.add(j));
    });
    const list = ['SMP', 'SD', 'SMA'].filter((j) => setJ.has(j));
    return list.length > 0 ? list : ['SMP'];
  }, [isAdminUser, subject, targetJenjang, allowedSubjects, allowedSchedules]);

  const jenjangAwal = useMemo(() => {
    const dariTarget = ekstrakJenjangDariTeks(`${subject} ${targetJenjang}`)[0];
    if (dariTarget && allowedJenjangList.includes(dariTarget)) return dariTarget;
    return allowedJenjangList[0] || 'SMP';
  }, [subject, targetJenjang, allowedJenjangList]);

  const [activeTab, setActiveTab] = useState('kisi'); // 'kisi' | 'jelajah'
  const [jenjang, setJenjang] = useState(jenjangAwal);

  // 🔒 HAK MAPEL TENTOR PADA JENJANG AKTIF
  const daftarSubtesDiizinkan = useMemo(() => {
    const masterSubtes =
      jenjang === 'SD'
        ? DAFTAR_SUBTES_LATIHAN_SD
        : jenjang === 'SMA'
          ? DAFTAR_SUBTES_LATIHAN
          : DAFTAR_SUBTES_LATIHAN_SMP;

    if (isAdminUser) return masterSubtes;

    const sumberMapel = [
      ...(Array.isArray(allowedSubjects) ? allowedSubjects : []),
      ...(subject ? [subject] : []),
      ...(Array.isArray(allowedSchedules)
        ? allowedSchedules.flatMap((s) => [s.mapelName, s.title])
        : []),
    ];
    const allowedCodes = ekstrakKodeSubtesDiizinkan(sumberMapel, jenjang);
    return masterSubtes.filter((st) => allowedCodes.has(st.kode));
  }, [isAdminUser, jenjang, allowedSubjects, allowedSchedules, subject]);

  const [subtesKode, setSubtesKode] = useState(() => {
    const tebak = tebakSubtesDariMapel(subject, jenjangAwal);
    return tebak && tebak !== 'SEMUA' ? tebak : '';
  });

  // Pastikan subtesKode selalu valid & terkunci di dalam daftarSubtesDiizinkan
  useEffect(() => {
    if (isAdminUser) {
      if (!subtesKode) setSubtesKode(daftarSubtesDiizinkan[0]?.kode || 'SEMUA');
      return;
    }
    if (daftarSubtesDiizinkan.length === 0) {
      setSubtesKode('');
      return;
    }
    if (!daftarSubtesDiizinkan.some((st) => st.kode === subtesKode)) {
      const tebak = tebakSubtesDariMapel(subject, jenjang);
      const cocok = daftarSubtesDiizinkan.find((st) => st.kode === tebak);
      setSubtesKode(cocok ? cocok.kode : daftarSubtesDiizinkan[0].kode);
    }
  }, [isAdminUser, daftarSubtesDiizinkan, subtesKode, subject, jenjang]);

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

  // State Tab 2: Jelajah Manual Bank Soal
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBab, setFilterBab] = useState('SEMUA');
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
    let aktif = true;
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'bank_soal'));
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        _cacheFirestoreBankSoal = rows;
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
    setFilterBab('SEMUA');
    setHasilSusun(null);
    setAiStatusInfo(null);
    setSelectedKisiIds(new Set());
  };

  // 🔒 Bank soal HANYA untuk jenjang & mapel yang menjadi hak tentor + DEDUPLIKASI KONTEN (0 soal kembar)
  const bankSoalHakTentor = useMemo(() => {
    const semuaJenjang =
      jenjang === 'SD'
        ? susunBankSoalLatihanSd(firestoreSoal)
        : jenjang === 'SMA'
          ? susunBankSoalLatihanUtbk(firestoreSoal)
          : susunBankSoalLatihanSmp(firestoreSoal);

    const tersaring = isAdminUser
      ? semuaJenjang
      : semuaJenjang.filter((s) => new Set(daftarSubtesDiizinkan.map((d) => d.kode)).has(s.subtesKode));

    return deduplikasiBankSoal(tersaring);
  }, [jenjang, firestoreSoal, isAdminUser, daftarSubtesDiizinkan]);

  const existingIdSet = useMemo(() => new Set(existingBankSoalIds.map(String)), [existingBankSoalIds]);
  const existingFpList = useMemo(
    () => (existingQuestions || []).map((q) => buatSidikJariSoal(q)).filter(Boolean),
    [existingQuestions]
  );
  const existingFpSet = useMemo(() => new Set(existingFpList), [existingFpList]);

  // Daftar Bab unik untuk Tab Jelajah (khusus mapel aktif)
  const daftarBab = useMemo(() => {
    const setBab = new Set();
    bankSoalHakTentor.forEach((s) => {
      if (subtesKode && subtesKode !== 'SEMUA' && s.subtesKode !== subtesKode) return;
      if (s.namaBab) setBab.add(s.namaBab);
    });
    return [...setBab];
  }, [bankSoalHakTentor, subtesKode]);

  // Filter daftar soal untuk Tab Jelajah
  const daftarJelajah = useMemo(() => {
    if (!isAdminUser && !subtesKode) return [];
    const q = searchQuery.trim().toLowerCase();
    return bankSoalHakTentor.filter((s) => {
      if (subtesKode && subtesKode !== 'SEMUA' && s.subtesKode !== subtesKode) return false;
      if (filterBab !== 'SEMUA' && s.namaBab !== filterBab) return false;
      if (hanyaBergambar && (!Array.isArray(s.gambarUrls) || s.gambarUrls.length === 0)) return false;
      if (q) {
        const hay = `${s.namaBab || ''} ${s.materi || ''} ${s.teksSoal || ''} ${s.bacaan || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bankSoalHakTentor, isAdminUser, subtesKode, filterBab, hanyaBergambar, searchQuery]);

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
          jenjang,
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
    const namaMapelAktif =
      daftarSubtesDiizinkan.find((s) => s.kode === subtesKode)?.nama ||
      (subtesKode === 'SEMUA' ? 'Semua Mapel' : subtesKode);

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

    const { kandidatMap, kandidatPayload } = pilihKandidatUntukAI({
      kisiKisiTeks: teksGabungan,
      bankSoal: bankSoalHakTentor,
      subtesKode,
      maxKandidat: 100,
      idSudahAda: existingBankSoalIds,
      existingFingerprints: existingFpList,
    });

    const namaMapelAktif =
      daftarSubtesDiizinkan.find((s) => s.kode === subtesKode)?.nama ||
      (subtesKode === 'SEMUA' ? 'Semua Mapel' : subtesKode);

    let hasilDariBank = [];
    let statusAwal = { mode: 'ai', model: null, totalDibaca: kandidatPayload.length, catatan: [] };

    if (kandidatPayload.length > 0) {
      try {
        const resp = await fetch('/api/smartParseQuiz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'kurasiKisiKisiBankSoal',
            jenjang,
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
          bankSoal: bankSoalHakTentor,
          subtesKode,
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

    // Jika toggle otomatis aktif & ada indikator yang stok Bank Soalnya kurang/kosong,
    // langsung minta AI membuatkan soal barunya agar 100% indikator terpenuhi!
    let tambahanAI = [];
    let modelGen = null;
    let genError = null;
    const kekurangan = hitungKekuranganIndikator(daftarPoinInput, hasilDariBank);
    if (autoBuatSoalAI && kekurangan.length > 0) {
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
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: '#f1f5f9', color: '#334155',
                }}>
                  Bank Soal · {soal.subtesKode} · {LABEL_TIPE[soal.tipeSoal] || 'PG'}
                </span>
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
                    {(soal.opsiJawaban || []).map((o) => (
                      <div key={o.key} style={{ background: '#f8fafc', padding: '6px 10px', borderRadius: 6 }}>
                        <strong>{o.key}.</strong> {o.teks}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ background: '#ecfdf5', color: '#065f46', padding: '8px 10px', borderRadius: 8 }}>
                  <strong>Kunci: {soal.kunciTeks}</strong>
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
              <Lock size={12} color="#64748b" />
              {loadingFs
                ? 'Menyiapkan Bank Soal sesuai mapel Anda...'
                : `${bankSoalHakTentor.length} soal tersedia khusus mapel & jenjang Anda (${jenjang}).`}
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
              disabled={allowedJenjangList.length <= 1}
              style={{
                padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                background: allowedJenjangList.length <= 1 ? '#f1f5f9' : '#fff',
                fontSize: 12.5, fontWeight: 600, color: '#1e293b',
              }}
            >
              {allowedJenjangList.map((j) => (
                <option key={j} value={j}>
                  {j === 'SMA' ? 'Jenjang SMA / UTBK' : `Jenjang ${j}`}
                </option>
              ))}
            </select>

            <select
              value={subtesKode}
              onChange={(e) => {
                setSubtesKode(e.target.value);
                setFilterBab('SEMUA');
                setHasilSusun(null);
              }}
              disabled={!isAdminUser && daftarSubtesDiizinkan.length <= 1}
              style={{
                padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                background: (!isAdminUser && daftarSubtesDiizinkan.length <= 1) ? '#f1f5f9' : '#fff',
                fontSize: 12.5, fontWeight: 600, color: '#1e293b',
              }}
            >
              {isAdminUser && <option value="SEMUA">Semua Mapel (Admin)</option>}
              {daftarSubtesDiizinkan.length === 0 ? (
                <option value="">Belum ada bank soal untuk mapel Anda di jenjang {jenjang}</option>
              ) : (
                daftarSubtesDiizinkan.map((st) => (
                  <option key={st.kode} value={st.kode}>
                    {st.nama}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px' }}>
          {!isAdminUser && daftarSubtesDiizinkan.length === 0 ? (
            <div style={{
              padding: 28, textAlign: 'center', borderRadius: 14,
              border: '1px dashed #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: 13.5,
            }}>
              <AlertCircle size={26} style={{ marginBottom: 8, color: '#f59e0b' }} />
              <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                Belum ada Bank Soal untuk mapel Anda pada jenjang {jenjang}
              </div>
              <div style={{ fontSize: 12.5 }}>
                Akses Bank Soal dikunci hanya untuk mapel yang didaftarkan admin pada akun Anda.
                {allowedJenjangList.length > 1 ? ' Coba ganti pilihan Jenjang di kanan atas.' : ''}
              </div>
            </div>
          ) : activeTab === 'kisi' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
                          {aiStatusInfo.mode === 'ai'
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
                    onChange={(e) => { setFilterBab(e.target.value); setLimitTampil(30); }}
                    style={{
                      padding: '8px 10px', borderRadius: 9, border: '1px solid #cbd5e1',
                      background: '#fff', fontSize: 12.5, maxWidth: 240,
                    }}
                  >
                    <option value="SEMUA">Semua Bab</option>
                    {daftarBab.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                )}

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

              <div style={{ fontSize: 12.5, color: '#64748b' }}>
                Menampilkan {Math.min(limitTampil, daftarJelajah.length)} dari {daftarJelajah.length} soal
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
