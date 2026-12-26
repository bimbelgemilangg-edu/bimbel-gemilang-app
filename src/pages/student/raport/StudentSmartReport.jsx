// src/pages/student/raport/StudentSmartReport.jsx
// ============================================================
// RAPOR DIGITAL & NILAI SISWA — Terpadu 100% dengan:
//   1. Snapshot Rapor Terbit (`raport_final`)
//   2. 3 Nilai Resmi & Capaian Tentor (`laporan_belajar` — live merge!)
//   3. Hasil Try Out Akbar TKA (`tobk_event_leads` + `tobk_events`)
//   4. Hasil Paket Pendampingan TKA (`gemilang_hasil_terbitan_siswa`)
//   5. Profil & Foto Siswa (`students`)
// Sehingga tampilan layar siswa & PDF unduhan 100% selaras dengan Rapor Admin.
// ============================================================
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../../firebase';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { RAPORT_COLLECTIONS, DIMENSI_CONFIG, DIMENSI_KEYS } from '../../../firebase/raportCollection';
import { getRelativeLeaderboard, getRankingGabungan } from '../../../services/raportService';
import RelativeLeaderboard from '../../../components/raport/RelativeLeaderboard';
import RapotOtomatisSiswa from '../../../components/raport/RapotOtomatisSiswa';
import { kelompokDokOtomatis, labelPeriodeManusiawi } from '../../../utils/raportCetak';
import { predikatDariNilai } from '../../../utils/raportOtomatis';
import { normalisasiAliasMapel } from '../../../utils/laporanBelajar';
import { kodeKurikulumDariNama } from '../../../utils/identitasMapel';
import {
  FileText, Award, Calendar, Target, ChevronDown, ChevronUp,
  Brain, Lightbulb, Clock, Zap, Trophy, ArrowLeft, MessageSquare
} from 'lucide-react';

const LABEL_MAPEL_BAKU = {
  mtk: 'Matematika',
  bind: 'Bahasa Indonesia',
  bing: 'Bahasa Inggris',
  ipa: 'IPA',
  ipas: 'IPAS',
  ips: 'IPS',
  fis: 'Fisika',
  kim: 'Kimia',
  bio: 'Biologi',
  eko: 'Ekonomi',
  geo: 'Geografi',
  sos: 'Sosiologi',
  sej: 'Sejarah',
  pkn: 'PPKn',
  prog_engc: 'English Course',
};

const URUTAN_MAPEL_BAKU = ['mtk', 'bind', 'bing', 'ipa', 'ipas', 'ips', 'fis', 'kim', 'bio', 'eko', 'geo', 'sos', 'sej', 'pkn'];

function kanonikMapelSiswa(rawKode, rawNama, isSd = false) {
  const a1 = normalisasiAliasMapel(rawKode);
  if (a1 && LABEL_MAPEL_BAKU[a1]) return isSd && a1 === 'ipas' ? 'ipa' : a1;
  const a2 = normalisasiAliasMapel(rawNama);
  if (a2 && LABEL_MAPEL_BAKU[a2]) return isSd && a2 === 'ipas' ? 'ipa' : a2;
  const kKur = kodeKurikulumDariNama(rawNama || rawKode);
  if (kKur) {
    const norm = normalisasiAliasMapel(kKur) || kKur;
    return isSd && norm === 'ipas' ? 'ipa' : norm;
  }
  return String(rawKode || rawNama || 'umum').toLowerCase().trim();
}

function deteksiInfoKelas(kelasStr = '', jenjangStr = '') {
  const gabung = `${kelasStr} ${jenjangStr}`.toUpperCase();
  const m = gabung.match(/\b(1[0-2]|[1-9])\b/);
  const angka = m ? Number(m[1]) : null;
  let jenjang = String(jenjangStr || '').toUpperCase();
  if (!jenjang || !['SD', 'SMP', 'SMA'].includes(jenjang)) {
    if (gabung.includes('SMA') || gabung.includes('SMK') || (angka >= 10 && angka <= 12)) jenjang = 'SMA';
    else if (gabung.includes('SMP') || (angka >= 7 && angka <= 9)) jenjang = 'SMP';
    else if (gabung.includes('SD') || (angka >= 1 && angka <= 6)) jenjang = 'SD';
  }
  return {
    angka,
    jenjang,
    isSd: jenjang === 'SD' || (angka >= 1 && angka <= 6),
    isSmp9: (jenjang === 'SMP' && angka === 9) || angka === 9,
  };
}

function fmtTglPendek(isoOrMs) {
  if (!isoOrMs) return '—';
  const d = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(String(isoOrMs));
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function bulanSekarang() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Selaraskan grup snapshot raport_final dengan data terbaru `laporan_belajar`
 * (3 Nilai Resmi + Capaian Tentor), deduplikasi mapel kanonik, dan buat periode
 * live bila Admin belum menerbitkan snapshot namun nilai tentor / TKA sudah ada.
 */
function bangunGrupTerpadu({
  grupAwal = [],
  semuaCap = [],
  toAkbarList = [],
  pendampinganList = [],
  profil = {},
}) {
  const infoKelas = deteksiInfoKelas(profil.kelas || profil.kelasSekolah || '', profil.jenjang || '');
  const predToScore = { A: 92, B: 82, C: 72, D: 65 };

  // Peta capaian per periode (termasuk pemetaan bulanan ke periode rentang)
  const capaianPerPeriode = {};
  const daftarGrup = [...grupAwal];

  // Jika belum ada snapshot `raport_final`, tapi sudah ada `laporan_belajar`, Try Out Akbar,
  // atau Paket Pendampingan TKA → buat 1 grup live agar siswa langsung bisa lihat & cetak rapor!
  if (daftarGrup.length === 0 && (semuaCap.length > 0 || toAkbarList.length > 0 || pendampinganList.length > 0)) {
    const periodesCap = [...new Set(semuaCap.map((c) => String(c.periode || '').trim()).filter(Boolean))].sort().reverse();
    const periodeUtama = periodesCap[0] || bulanSekarang();
    daftarGrup.push({
      periode: periodeUtama,
      labelManusiawi: labelPeriodeManusiawi(periodeUtama),
      akademik: [],
      proses: null,
      terkunci: false,
      studentId: profil.studentId || '',
      studentName: profil.nama || '',
      jejak: { dihitungPada: new Date().toISOString() },
    });
  }

  const grupTerselaras = daftarGrup.map((g) => {
    const pGrup = String(g.periode || '');
    const isRentang = pGrup.includes('..');
    const [pA, pB] = isRentang ? pGrup.split('..') : [pGrup, pGrup];

    // Ambil capaian tentor yang cocok dengan periode ini (terbaru per mapel kanonik)
    const capMap = new Map();
    semuaCap.forEach((x) => {
      const px = String(x.periode || '').trim();
      const cocok = !px
        || px === pGrup
        || (isRentang && /^\d{4}-\d{2}$/.test(px) && px >= pA && px <= pB)
        || (daftarGrup.length === 1); // jika hanya 1 periode, tampilkan seluruh capaian terbaru siswa
      if (!cocok) return;
      const k = kanonikMapelSiswa(x.kodeMapel, x.namaMapel, infoKelas.isSd);
      if (!k || k === 'prog_engc') return;
      const lama = capMap.get(k);
      const xPunya3 = Array.isArray(x.nilaiResmiTiga) && x.nilaiResmiTiga.length === 3;
      const lamaPunya3 = lama && Array.isArray(lama.nilaiResmiTiga) && lama.nilaiResmiTiga.length === 3;
      if (!lama || (xPunya3 && !lamaPunya3) || px >= String(lama.periode || '')) {
        capMap.set(k, x);
      }
    });

    const lapList = [...capMap.values()];
    capaianPerPeriode[pGrup] = lapList;

    // Deduplikasi & gabungkan nilai snapshot akademik + 3 Nilai Resmi Tentor
    const petaMapel = new Map();
    (g.akademik || []).forEach((d) => {
      const k = kanonikMapelSiswa(d.mapelKode || d.kode, d.mapel || d.nama, infoKelas.isSd);
      if (!k || k === 'prog_engc') return;
      const lama = petaMapel.get(k);
      const nilaiBaru = Number.isFinite(Number(d.nilai_akhir)) ? Number(d.nilai_akhir) : null;
      const nilaiLama = lama && Number.isFinite(Number(lama.nilai_akhir)) ? Number(lama.nilai_akhir) : null;
      if (!lama || (nilaiBaru !== null && (nilaiLama === null || nilaiBaru > nilaiLama))) {
        petaMapel.set(k, {
          ...d,
          mapelKode: k,
          mapel: LABEL_MAPEL_BAKU[k] || d.mapel || d.mapelKode,
        });
      }
    });

    // Terapkan 3 Nilai Resmi & Capaian Tentor ke setiap mapel (selalu up-to-date!)
    capMap.forEach((lap, k) => {
      const punya3 = Array.isArray(lap.nilaiResmiTiga) && lap.nilaiResmiTiga.length === 3 && Number.isFinite(Number(lap.rataRataResmi));
      const pemPred = String(lap.capaian?.pemahaman?.predikat || '').toUpperCase();
      const skorCap = predToScore[pemPred] ?? null;
      const existing = petaMapel.get(k);

      if (punya3) {
        const nilaiResmi = Math.round(Number(lap.rataRataResmi) * 10) / 10;
        petaMapel.set(k, {
          ...(existing || {}),
          periode: pGrup,
          mapelKode: k,
          mapel: LABEL_MAPEL_BAKU[k] || lap.namaMapel || existing?.mapel || k,
          nilai_akhir: nilaiResmi,
          predikat: predikatDariNilai(nilaiResmi),
          nilaiResmiTiga: lap.nilaiResmiTiga,
          statusData: 'cukup',
          mode_perhitungan: 'Rata-rata 3 Nilai Resmi Tentor',
          namaTentor: lap.namaGuru || existing?.namaTentor || '',
        });
      } else if (!existing && skorCap !== null) {
        petaMapel.set(k, {
          periode: pGrup,
          mapelKode: k,
          mapel: LABEL_MAPEL_BAKU[k] || lap.namaMapel || k,
          nilai_akhir: skorCap,
          predikat: predikatDariNilai(skorCap),
          statusData: 'cukup',
          mode_perhitungan: 'Evaluasi Capaian Tentor',
          namaTentor: lap.namaGuru || '',
        });
      } else if (existing && !Number.isFinite(Number(existing.nilai_akhir)) && skorCap !== null) {
        petaMapel.set(k, {
          ...existing,
          nilai_akhir: skorCap,
          predikat: predikatDariNilai(skorCap),
          statusData: 'cukup',
        });
      }
    });

    // Untuk SMP Kelas 9: sembunyikan baris IPS kosong (diganti pendampingan TKA)
    if (infoKelas.isSmp9 && petaMapel.has('ips')) {
      const ipsDoc = petaMapel.get('ips');
      const has3 = Array.isArray(ipsDoc?.nilaiResmiTiga) && ipsDoc.nilaiResmiTiga.length === 3;
      if (!has3 && !Number.isFinite(Number(ipsDoc?.nilai_akhir))) {
        petaMapel.delete('ips');
      }
    }

    const akademikRapih = [...petaMapel.values()].sort((a, b) => {
      const ia = URUTAN_MAPEL_BAKU.indexOf(a.mapelKode);
      const ib = URUTAN_MAPEL_BAKU.indexOf(b.mapelKode);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return String(a.mapel || '').localeCompare(String(b.mapel || ''));
    });

    const nilaiValid = akademikRapih.map((d) => Number(d.nilai_akhir)).filter((n) => Number.isFinite(n));
    const rataBaru = nilaiValid.length
      ? Math.round((nilaiValid.reduce((s, n) => s + n, 0) / nilaiValid.length) * 10) / 10
      : null;

    // Hitung skor proses/sikap dari capaian tentor jika blok proses belum ada
    const skorSikapCap = lapList
      .flatMap((x) => [x?.capaian?.sikap?.predikat, x?.capaian?.keaktifan?.predikat, x?.capaian?.perkembangan?.predikat])
      .map((p) => predToScore[String(p || '').toUpperCase()])
      .filter((n) => Number.isFinite(n));
    const fallbackProses = skorSikapCap.length
      ? Math.round((skorSikapCap.reduce((a, b) => a + b, 0) / skorSikapCap.length) * 10) / 10
      : null;

    const prosesRapih = g.proses
      ? {
          ...g.proses,
          rataRataAkademik: rataBaru ?? g.proses.rataRataAkademik,
        }
      : {
          periode: pGrup,
          rataRataAkademik: rataBaru,
          nilai_akhir: fallbackProses,
          predikat: predikatDariNilai(fallbackProses),
          detail_proses: {},
          dimensi_global: {},
          trenSkala: [],
          trenHarian: [],
          petaTopik: [],
        };

    return {
      ...g,
      akademik: akademikRapih,
      proses: prosesRapih,
    };
  });

  return { grupTerselaras, capaianPerPeriode };
}

const StudentSmartReport = () => {
  const navigate = useNavigate();
  const [reports, setReports] = useState([]);
  const [grupOtomatis, setGrupOtomatis] = useState([]);
  const [capaianPerPeriode, setCapaianPerPeriode] = useState({});
  const [hasilTryoutAkbar, setHasilTryoutAkbar] = useState([]);
  const [hasilPendampinganTka, setHasilPendampinganTka] = useState([]);
  const [profilSiswa, setProfilSiswa] = useState({
    nama: localStorage.getItem('studentName') || 'Siswa',
    studentId: localStorage.getItem('studentId') || localStorage.getItem('studentNim') || '',
    kelas: localStorage.getItem('studentKelas') || localStorage.getItem('studentGrade') || '',
    jenjang: '',
    program: 'Reguler',
    fotoUrl: localStorage.getItem('studentFotoUrl') || '',
  });
  const [loading, setLoading] = useState(true);
  const [selectedPeriode, setSelectedPeriode] = useState(null);
  const [selectedMapel, setSelectedMapel] = useState('Semua');
  const [availableMapel, setAvailableMapel] = useState([]);
  const [currentReport, setCurrentReport] = useState(null);
  const [allMapelReports, setAllMapelReports] = useState([]);
  const [leaderboard, setLeaderboard] = useState(null);
  const [rankingGabungan, setRankingGabungan] = useState(null);
  const [showDimensiDetail, setShowDimensiDetail] = useState(false);
  const [showAllMapel, setShowAllMapel] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  const studentId = localStorage.getItem('studentId') || localStorage.getItem('studentNim') || '';
  const studentDocId = localStorage.getItem('studentDocId') || '';
  const studentName = localStorage.getItem('studentName') || '';

  const dimensiIcons = {
    pemahaman: <Brain size={16} />,
    analisis: <Lightbulb size={16} />,
    ketelitian: <Target size={16} />,
    waktu: <Clock size={16} />,
    dayaTangkap: <Zap size={16} />,
  };

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    fetchReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchReports = async () => {
    setLoading(true);
    try {
      // 1. Muat profil lengkap siswa (foto, kelas, jenjang, program)
      let profilAktual = {
        nama: studentName || 'Siswa',
        studentId,
        studentDocId,
        kelas: localStorage.getItem('studentKelas') || localStorage.getItem('studentGrade') || '',
        jenjang: '',
        program: 'Reguler',
        fotoUrl: localStorage.getItem('studentFotoUrl') || '',
      };

      try {
        let dataSiswa = null;
        let docIdKetemu = studentDocId;
        if (studentDocId) {
          const snapDoc = await getDoc(doc(db, 'students', studentDocId));
          if (snapDoc.exists()) dataSiswa = { id: snapDoc.id, ...snapDoc.data() };
        }
        if (!dataSiswa && studentId) {
          const snapQ = await getDocs(query(collection(db, 'students'), where('studentId', '==', studentId)));
          if (!snapQ.empty) {
            dataSiswa = { id: snapQ.docs[0].id, ...snapQ.docs[0].data() };
            docIdKetemu = dataSiswa.id;
          }
        }
        if (dataSiswa) {
          profilAktual = {
            nama: dataSiswa.nama || dataSiswa.name || profilAktual.nama,
            studentId: dataSiswa.studentId || dataSiswa.nim || profilAktual.studentId,
            studentDocId: docIdKetemu || dataSiswa.id || '',
            kelas: dataSiswa.kelasSekolah || dataSiswa.kelas || profilAktual.kelas,
            jenjang: dataSiswa.jenjang || '',
            program: dataSiswa.paketNama || dataSiswa.detailProgram || dataSiswa.program || 'Reguler',
            fotoUrl: dataSiswa.fotoUrl || dataSiswa.photoUrl || dataSiswa.foto || profilAktual.fotoUrl || '',
          };
        }
      } catch { /* fallback ke localStorage */ }
      setProfilSiswa(profilAktual);

      const sidAktif = profilAktual.studentId || studentId;
      const docIdAktif = profilAktual.studentDocId || studentDocId;

      // 2. Muat paralel: raport_final, laporan_belajar, tobk_event_leads, tobk_events, gemilang_hasil_terbitan_siswa
      const [
        snapFinal,
        snapCapSid,
        snapCapNim,
        snapCapDoc,
        snapTobk,
        snapEvents,
        snapPendSid,
        snapPendDoc,
      ] = await Promise.all([
        sidAktif
          ? getDocs(query(collection(db, RAPORT_COLLECTIONS.FINAL), where('studentId', '==', sidAktif))).catch(() => ({ docs: [] }))
          : Promise.resolve({ docs: [] }),
        sidAktif
          ? getDocs(query(collection(db, 'laporan_belajar'), where('studentId', '==', sidAktif))).catch(() => ({ docs: [] }))
          : Promise.resolve({ docs: [] }),
        sidAktif
          ? getDocs(query(collection(db, 'laporan_belajar'), where('studentNim', '==', sidAktif))).catch(() => ({ docs: [] }))
          : Promise.resolve({ docs: [] }),
        docIdAktif && docIdAktif !== sidAktif
          ? getDocs(query(collection(db, 'laporan_belajar'), where('studentId', '==', docIdAktif))).catch(() => ({ docs: [] }))
          : Promise.resolve({ docs: [] }),
        sidAktif
          ? getDocs(query(collection(db, 'tobk_event_leads'), where('studentId', '==', sidAktif))).catch(() => ({ docs: [] }))
          : Promise.resolve({ docs: [] }),
        getDocs(collection(db, 'tobk_events')).catch(() => ({ docs: [] })),
        sidAktif
          ? getDocs(query(collection(db, 'gemilang_hasil_terbitan_siswa'), where('studentId', '==', sidAktif))).catch(() => ({ docs: [] }))
          : Promise.resolve({ docs: [] }),
        docIdAktif && docIdAktif !== sidAktif
          ? getDocs(query(collection(db, 'gemilang_hasil_terbitan_siswa'), where('studentDocId', '==', docIdAktif))).catch(() => ({ docs: [] }))
          : Promise.resolve({ docs: [] }),
      ]);

      // Peta judul event Try Out Akbar
      const eventJudulMap = new Map();
      (snapEvents.docs || []).forEach((dc) => {
        const ed = dc.data() || {};
        eventJudulMap.set(dc.id, ed.judul || ed.namaEvent || ed.nama || 'Try Out Akbar Gemilang');
      });

      // Normalisasi Try Out Akbar TKA (fallback nama exact bila peserta mendaftar tanpa field studentId)
      let rawTobkDocs = snapTobk.docs || [];
      if (rawTobkDocs.length === 0 && profilAktual.nama) {
        const snapTobkNama = await getDocs(
          query(collection(db, 'tobk_event_leads'), where('nama', '==', profilAktual.nama))
        ).catch(() => ({ docs: [] }));
        rawTobkDocs = snapTobkNama.docs || [];
      }
      const toAkbarList = rawTobkDocs
        .map((dc) => ({ id: dc.id, ...dc.data() }))
        .filter((lead) => (
          lead.statusUjian === 'selesai'
          || (Array.isArray(lead.skorSubtes) && lead.skorSubtes.length > 0 && (Number(lead.totalBenar) > 0 || Number(lead.skorPersen) > 0))
          || Number.isFinite(Number(lead.skor))
        ))
        .map((lead) => {
          const tglRef = lead.waktuSelesai || lead.waktuMulai || lead.waktuDaftar || '';
          const skorSubtes = Array.isArray(lead.skorSubtes) ? lead.skorSubtes : [];
          const totalSoalHitung = Number(lead.totalSoal)
            || (Number(lead.totalBenar || 0) + Number(lead.totalSalah || 0) + Number(lead.totalKosong || 0))
            || skorSubtes.reduce((s, st) => s + Number(st?.total || 0), 0);
          return {
            id: lead.id || lead.pesertaId,
            eventId: lead.eventId || '',
            eventJudul: eventJudulMap.get(lead.eventId) || lead.eventJudul || 'Try Out Akbar Gemilang',
            kategori: lead.kategori || 'TKA',
            skor: Number.isFinite(Number(lead.skor)) ? Math.round(Number(lead.skor)) : null,
            skorPersen: Number.isFinite(Number(lead.skorPersen)) ? Math.round(Number(lead.skorPersen)) : null,
            totalBenar: Number(lead.totalBenar || 0),
            totalSoal: totalSoalHitung,
            skorSubtes,
            waktuSelesai: tglRef,
            tanggalLabel: fmtTglPendek(tglRef),
          };
        })
        .sort((a, b) => String(b.waktuSelesai || '').localeCompare(String(a.waktuSelesai || '')));
      setHasilTryoutAkbar(toAkbarList);

      // Normalisasi Paket Pendampingan TKA (dedup by doc.id)
      const pendMap = new Map();
      [...(snapPendSid.docs || []), ...(snapPendDoc.docs || [])].forEach((dc) => {
        if (!pendMap.has(dc.id)) pendMap.set(dc.id, { id: dc.id, ...dc.data() });
      });
      const pendampinganList = [...pendMap.values()]
        .map((x) => {
          const skorNum = Number(x.skor ?? x.score ?? x.totalSkorPersen);
          const tgl = x.createdAt || (Number(x.waktu) ? new Date(Number(x.waktu)).toISOString() : '');
          return {
            id: x.id,
            mapel: x.mapel || x.subtes || 'TKA',
            judul: x.paketJudul || x.judulPaket || x.namaBab || 'Paket Pendampingan TKA',
            skor: Number.isFinite(skorNum) ? Math.round(skorNum) : null,
            benar: x.benar ?? null,
            total: x.total ?? null,
            waktu: tgl,
            tanggalLabel: fmtTglPendek(tgl),
          };
        })
        .filter((x) => x.skor !== null)
        .sort((a, b) => String(b.waktu || '').localeCompare(String(a.waktu || '')));
      setHasilPendampinganTka(pendampinganList);

      // Gabungkan & deduplikasi laporan_belajar
      const unikCap = new Map();
      [...(snapCapSid.docs || []), ...(snapCapNim.docs || []), ...(snapCapDoc.docs || [])].forEach((dc) => {
        if (!unikCap.has(dc.id)) unikCap.set(dc.id, { id: dc.id, ...dc.data() });
      });
      const semuaCap = [...unikCap.values()];

      // Pisahkan raport_final otomatis vs manual lama
      const semuaFinal = (snapFinal.docs || [])
        .map((dc) => ({ id: dc.id, ...dc.data() }))
        .sort((a, b) => String(b.periode || '').localeCompare(String(a.periode || '')));
      const dataManual = semuaFinal.filter((r) => r.sumber !== 'otomatis' && r.blok !== 'proses');
      setReports(dataManual);

      const grupAwal = kelompokDokOtomatis(semuaFinal);
      const { grupTerselaras, capaianPerPeriode: capMap } = bangunGrupTerpadu({
        grupAwal,
        semuaCap,
        toAkbarList,
        pendampinganList,
        profil: profilAktual,
      });
      setGrupOtomatis(grupTerselaras);
      setCapaianPerPeriode(capMap);

      // Fallback lama: hanya bila tidak ada raport digital terpadu sama sekali
      const mapelList = [...new Set(dataManual.map((r) => r.mapel).filter(Boolean))];
      setAvailableMapel(mapelList);
      if (grupTerselaras.length === 0 && dataManual.length > 0) {
        const latestPeriode = dataManual[0].periode;
        setSelectedPeriode(latestPeriode);
        setSelectedMapel('Semua');
        const latestReports = dataManual.filter((r) => r.periode === latestPeriode);
        setAllMapelReports(latestReports);
        if (latestReports.length > 0) {
          const avgNilai = Math.round(
            (latestReports.reduce((sum, r) => sum + (r.nilai_akhir || 0), 0) / latestReports.length) * 10
          ) / 10;
          setCurrentReport({
            periode: latestPeriode,
            nilai_akhir: avgNilai,
            mode_perhitungan: `Gabungan ${latestReports.length} Mapel`,
            mapelCount: latestReports.length,
            allReports: latestReports,
          });
        }
        const ranking = await getRankingGabungan(latestPeriode);
        setRankingGabungan(ranking);
        const lb = await getRelativeLeaderboard(latestPeriode, sidAktif);
        setLeaderboard(lb);
      }
    } catch (error) {
      console.error('Error fetch reports:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePeriodeChange = async (periode) => {
    setSelectedPeriode(periode);
    const periodeReports = reports.filter((r) => r.periode === periode);
    setAllMapelReports(periodeReports);
    if (periodeReports.length > 0) {
      const avgNilai = Math.round(
        (periodeReports.reduce((sum, r) => sum + (r.nilai_akhir || 0), 0) / periodeReports.length) * 10
      ) / 10;
      setCurrentReport({
        periode,
        nilai_akhir: avgNilai,
        mode_perhitungan: `Gabungan ${periodeReports.length} Mapel`,
        mapelCount: periodeReports.length,
        allReports: periodeReports,
      });
    }
    const ranking = await getRankingGabungan(periode);
    setRankingGabungan(ranking);
    const lb = await getRelativeLeaderboard(periode, studentId);
    setLeaderboard(lb);
  };

  const handleMapelChange = async (mapel) => {
    setSelectedMapel(mapel);
    if (mapel === 'Semua') {
      const periodeReports = reports.filter((r) => r.periode === selectedPeriode);
      const avgNilai = periodeReports.length > 0
        ? Math.round((periodeReports.reduce((sum, r) => sum + (r.nilai_akhir || 0), 0) / periodeReports.length) * 10) / 10
        : 0;
      setCurrentReport({
        periode: selectedPeriode,
        nilai_akhir: avgNilai,
        mode_perhitungan: `Gabungan ${periodeReports.length} Mapel`,
        mapelCount: periodeReports.length,
        allReports: periodeReports,
      });
      const ranking = await getRankingGabungan(selectedPeriode);
      setRankingGabungan(ranking);
    } else {
      const mapelReport = reports.find((r) => r.periode === selectedPeriode && r.mapel === mapel);
      setCurrentReport(mapelReport || null);
      const lb = await getRelativeLeaderboard(selectedPeriode, studentId, mapel);
      setLeaderboard(lb);
    }
  };

  const getScoreColor = (score) => {
    if (score >= 85) return '#10b981';
    if (score >= 70) return '#3b82f6';
    if (score >= 50) return '#f59e0b';
    return '#ef4444';
  };

  const getDimensiColor = (nilai) => {
    if (nilai >= 85) return '#10b981';
    if (nilai >= 70) return '#3b82f6';
    if (nilai >= 50) return '#f59e0b';
    return '#ef4444';
  };

  const studentRank = rankingGabungan?.find((r) => r.studentId === studentId);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '65vh' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: 42, height: 42, border: '4px solid #e2e8f0', borderTop: '4px solid #2563eb', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 12px' }} />
          <p style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>Menyiapkan rapor digitalmu...</p>
        </div>
        <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (reports.length === 0 && grupOtomatis.length === 0) {
    return (
      <div style={{ maxWidth: 820, margin: '0 auto', padding: isMobile ? '12px 12px 92px' : '8px 4px 40px' }}>
        <button
          onClick={() => navigate('/siswa/dashboard')}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, background: 'white',
            border: '1px solid #e2e8f0', padding: '8px 14px', borderRadius: 10,
            cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: '#475569', marginBottom: 16,
          }}
        >
          <ArrowLeft size={14} /> Kembali ke Beranda
        </button>

        <div style={{ textAlign: 'center', padding: '52px 24px', background: 'white', borderRadius: 20, border: '1px solid #e2e8f0' }}>
          <div style={{ width: 64, height: 64, borderRadius: 18, background: '#eef2ff', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
            <FileText size={30} color="#4f46e5" />
          </div>
          <h3 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 800, color: '#1e293b' }}>Rapor Digital Belum Tersedia</h3>
          <p style={{ fontSize: 13, color: '#64748b', maxWidth: 420, margin: '0 auto', lineHeight: 1.55 }}>
            Rapor akan tampil otomatis begitu tentor menginput nilai resmi atau setelah kamu menyelesaikan Try Out &amp; evaluasi kelas.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 860, margin: '0 auto', padding: isMobile ? '10px 10px 92px' : '4px 4px 40px' }}>
      {/* Tombol Kembali */}
      <button
        onClick={() => navigate('/siswa/dashboard')}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, background: 'white',
          border: '1px solid #e2e8f0', padding: '7px 13px', borderRadius: 10,
          cursor: 'pointer', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 14,
          boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
        }}
      >
        <ArrowLeft size={14} /> Kembali ke Beranda
      </button>

      {/* RAPOR DIGITAL TERPADU (Nilai Resmi Tentor + Try Out Akbar TKA + Pendampingan TKA + 5 Dimensi + PDF) */}
      {grupOtomatis.length > 0 && (
        <RapotOtomatisSiswa
          grup={grupOtomatis}
          isMobile={isMobile}
          capaianPerPeriode={capaianPerPeriode}
          hasilTryoutAkbar={hasilTryoutAkbar}
          hasilPendampinganTka={hasilPendampinganTka}
          profilSiswa={profilSiswa}
        />
      )}

      {/* Fallback rapor manual lama — HANYA tampil bila belum ada rapor digital terpadu */}
      {grupOtomatis.length === 0 && reports.length > 0 && (
        <>
          <div style={{ background: 'white', borderRadius: 14, padding: 16, marginBottom: 16, border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', marginBottom: 10, letterSpacing: '.4px' }}>
              RIWAYAT RAPOR PERIODIK
            </div>
            <div style={{ display: 'flex', gap: 12, flexDirection: isMobile ? 'column' : 'row' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Calendar size={12} /> Periode
                </label>
                <select
                  value={selectedPeriode || ''}
                  onChange={(e) => handlePeriodeChange(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0', marginTop: 6, fontSize: 13 }}
                >
                  {[...new Set(reports.map((r) => r.periode))].map((p) => (
                    <option key={p} value={p}>{labelPeriodeManusiawi(p)}</option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                  Mata Pelajaran
                </label>
                <select
                  value={selectedMapel}
                  onChange={(e) => handleMapelChange(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0', marginTop: 6, fontSize: 13 }}
                >
                  <option value="Semua">Semua Mata Pelajaran</option>
                  {availableMapel.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {currentReport && (
            <>
              <div style={{ background: 'white', borderRadius: 20, padding: isMobile ? 16 : 24, marginBottom: 16, border: '1px solid #e2e8f0', textAlign: 'center' }}>
                <Award size={isMobile ? 28 : 32} color={getScoreColor(currentReport.nilai_akhir)} />
                <div style={{ fontSize: isMobile ? 40 : 48, fontWeight: 800, color: getScoreColor(currentReport.nilai_akhir), marginTop: 8 }}>
                  {currentReport.nilai_akhir}
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  Nilai {selectedMapel === 'Semua' ? `Gabungan (${currentReport.mapelCount || allMapelReports.length} Mapel)` : selectedMapel}
                </div>
                {currentReport.narasi && (
                  <div style={{ background: '#f8fafc', padding: 12, borderRadius: 12, marginTop: 14 }}>
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{currentReport.narasi}</p>
                  </div>
                )}
              </div>

              {studentRank && (
                <div style={{ background: 'white', borderRadius: 16, padding: 16, marginBottom: 16, border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Trophy size={24} color="#f59e0b" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14, color: '#1e293b' }}>
                        Peringkat #{studentRank.rank} dari {rankingGabungan.length} Siswa
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        Rata-rata {studentRank.mapelCount} mapel: {studentRank.totalNilai}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {selectedMapel === 'Semua' && allMapelReports.length > 0 && (
                <div style={{ background: 'white', borderRadius: 16, padding: isMobile ? 14 : 20, border: '1px solid #e2e8f0', marginBottom: 16 }}>
                  <div onClick={() => setShowAllMapel(!showAllMapel)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                    <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Nilai Per Mapel ({allMapelReports.length})</h3>
                    {showAllMapel ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </div>
                  {showAllMapel && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                      {allMapelReports.map((r) => (
                        <div key={r.id || r.mapel} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{r.mapel}</div>
                          <div style={{ fontSize: 20, fontWeight: 800, color: getScoreColor(r.nilai_akhir) }}>{r.nilai_akhir}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {selectedMapel !== 'Semua' && currentReport?.detail_dimensi && (
                <div style={{ background: 'white', borderRadius: 16, padding: isMobile ? 14 : 20, border: '1px solid #e2e8f0', marginBottom: 16 }}>
                  <div onClick={() => setShowDimensiDetail(!showDimensiDetail)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                    <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>5 Dimensi Penilaian</h3>
                    {showDimensiDetail ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </div>
                  {showDimensiDetail && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                      {DIMENSI_KEYS.map((key) => {
                        const nilaiRaw = currentReport.detail_dimensi?.[key];
                        const nilai = Number.isFinite(nilaiRaw) ? nilaiRaw : null;
                        const config = DIMENSI_CONFIG[key];
                        return (
                          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                            <div style={{ width: 40, height: 40, borderRadius: 10, background: '#eef2ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: nilai === null ? '#94a3b8' : getDimensiColor(nilai) }}>
                              {dimensiIcons[key]}
                            </div>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#1e293b' }}>{config.label}</div>
                              <div style={{ height: 6, borderRadius: 3, background: '#e2e8f0', marginTop: 6, overflow: 'hidden' }}>
                                <div style={{ height: '100%', width: `${nilai ?? 0}%`, borderRadius: 3, background: nilai === null ? '#e2e8f0' : getDimensiColor(nilai) }} />
                              </div>
                            </div>
                            <span style={{ fontWeight: 800, fontSize: 15, color: nilai === null ? '#94a3b8' : getDimensiColor(nilai), minWidth: 35, textAlign: 'center' }}>
                              {nilai === null ? '—' : nilai}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {selectedMapel !== 'Semua' && currentReport?.catatan_guru && (
                <div style={{ background: '#fffbeb', borderRadius: 16, padding: 16, border: '1px solid #fde68a', marginBottom: 16 }}>
                  <h3 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <MessageSquare size={16} /> Catatan Pembimbing
                  </h3>
                  <p style={{ margin: 0, fontSize: 12, color: '#92400e', lineHeight: 1.5, fontStyle: 'italic' }}>
                    &ldquo;{currentReport.catatan_guru}&rdquo;
                  </p>
                </div>
              )}

              {leaderboard && selectedMapel !== 'Semua' && (
                <div style={{ marginBottom: 16 }}>
                  <RelativeLeaderboard leaderboardData={leaderboard} studentId={studentId} studentName={studentName} />
                </div>
              )}
            </>
          )}
        </>
      )}

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default StudentSmartReport;
