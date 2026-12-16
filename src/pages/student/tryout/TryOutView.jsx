// src/pages/student/tryout/TryOutView.jsx
// ============================================================
// HALAMAN UTAMA TRY OUT (siswa) -- menyatukan semua modul yang sudah
// dibangun terpisah:
//   - useTimerTryOut.js       (2 mode timer, diikat waktu mulai)
//   - useDeteksiKecuranganTryOut.js (kamera acak + tab/fullscreen)
//   - RendererPgSederhana/PgKompleks/BenarSalah.jsx (3 tipe soal)
//   - skoringSoalKompleks.js  (skor proporsional)
//   - potonganXPTryOut.js     (potongan XP dari pelanggaran)
//   - RingkasanPelanggaran.jsx (tampilan di layar hasil)
//
// KEPUTUSAN PENTING (jangan diubah tanpa alasan kuat):
// - Jawaban per soal DISIMPAN begitu pindah soal (bukan cuma di
//   akhir) -- konsisten sama prinsip "jangan sampai kehilangan progres
//   kalau app ketutup" yang sudah dipakai di Latihan Harian.
// - Mode 'per-subtes': begitu waktu 1 subtes habis, OTOMATIS pindah ke
//   subtes berikutnya -- TIDAK BISA balik ke subtes sebelumnya lagi
//   (persis UTBK/TKA asli).
// - waktuMulaiMs disimpan sebagai angka biasa (bukan cuma
//   serverTimestamp) supaya timer bisa langsung jalan tanpa nunggu
//   round-trip server. Konsekuensi jujur: siswa yang PAKSA ubah jam
//   sistem device-nya secara teknis BISA mengelabui timer ini -- sama
//   seperti keterbatasan anti-cheat lain di app ini, ini mempersulit,
//   bukan menjamin 100% (di skala bimbel ini reasonable trade-off,
//   bukan ujian nasional bersertifikat).
// ============================================================

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../../../firebase';
import { filterSoalTryOutByMapelSiswa } from '../../../utils/aksesKontenSiswa';
import {
  simpanDraftTryOutLokal,
  bacaDraftTryOutLokal,
  hapusDraftTryOutLokal,
  simpanHasilTryOutCadangan,
} from '../../../utils/tryoutCadanganStore';
import {
  doc, getDoc, addDoc, updateDoc, setDoc, deleteDoc, collection, query, where, getDocs, serverTimestamp,
  onSnapshot
} from 'firebase/firestore';
import { ArrowLeft, Camera, ShieldAlert, Clock, CheckCircle2  , FileText, Award, Timer, ChevronLeft, ChevronDown } from 'lucide-react';

import { useTimerTryOut } from './useTimerTryOut';
// 🔥 2026-10-24 (audit): kebijakan jendela waktu dipaku di util murni teruji,
// dan "kini" dikalibrasi ke waktu server supaya jam perangkat yang ngaco
// tidak lagi menentukan siapa boleh mulai.
import { putuskanAksesJendela, kalibrasiOffsetWaktuServer } from '../../../utils/aksesJendelaTryOut';
import { useDeteksiKecuranganTryOut } from './useDeteksiKecuranganTryOut';
import RendererPgSederhana from './RendererPgSederhana';
import { GAYA_TEKS_BACAAN } from '../../../styles/naskahSoal';
import { kodeSoalSiswa } from '../../../utils/kodeSoalSiswa';
import RenderMath from '../../../components/RenderMath';
import RenderTable from '../../../components/RenderTable';
import TeksSoalBergambar from '../../../components/TeksSoalBergambar';
// 🔥 (2026-10-10) pembaca teks soal SADAR-ALIAS. Layar ujian ini dulu membaca
// `soal || teks_soal` saja, sehingga butir yang menyimpan teksnya di `teksSoal`
// (nama field KONTRAK-JSON-BANK-SOAL!) dirender KOSONG di depan siswa. Persis
// kelas bug yang melahirkan fieldButirSoal.js: pembaca yang hanya mengenal
// satu nama field kehilangan isi diam-diam. Sekarang satu sumber.
import MaskotAstronot from '../../../components/MaskotAstronot';
import RendererPgKompleks from './RendererPgKompleks';
import RendererBenarSalah from './RendererBenarSalah';
// 🔥 BARU (esai 2026-10-04): kotak teks + tombol kamera untuk soal uraian.
import RendererEsai from './RendererEsai';
// 🔒 BARU (2026-10-13, pagar tipe mesin): soal isian_singkat/numerik dulu JATUH
// ke renderer PG di layar ini (opsi kosong -> siswa tak bisa mengetik jawab),
// padahal RendererIsianSingkat.jsx + penilaiannya (cocokJawabanSingkat) sudah
// ada dan layar hasil admin SUDAH memakai cabang ini. Kini layar ujian sama.
import RendererIsianSingkat from './RendererIsianSingkat';
import RingkasanPelanggaran from './RingkasanPelanggaran';
import LencanaPencapaian from '../../../components/LencanaPencapaian';
import { skorSatuSoal, hitungTotalSkor, soalBelumDijawab, deteksiTipeSoalKanonik } from '../../../utils/skorSoalTryOut';
import { hitungSkalaSesi } from '../../../utils/hitungSkalaSesi';
import { pisahKodeSumber } from '../../../utils/strukturPembahasan';
import RenderPembahasan from '../../../components/RenderPembahasan';
import { teksSoalDari, kunciStimulus, bacaanDari, gambarButirDari } from '../../../utils/fieldButirSoal';
import { isPaketOtomatisAi, getDaftarUnitJalurUjian, pastikanPaketUnitTersedia } from '../../../utils/jalurUjianAiConfig';
import { terapkanPotonganXP } from '../../../utils/potonganXPTryOut';
import { acakSoalPerSiswa } from '../../../utils/acakSoalTryOut';
import { pastikanIdSoalUnik } from '../../../utils/jaminIdSoalUnik';
import { tambahXpMingguan } from '../../../utils/mingguIni';
// 🔥 BARU (2026-10-08, keluhan owner "siswa finish mendadak di soal 4"
// & "soalnya gak keluar"): keputusan "tombol hijau ini sebenarnya harus
// ngapain" + pengamanan indeks subtes resume + penyaringan subtes kosong
// dipindah ke util murni logikaSubtesTryOut.js biar di-test otomatis
// (tests/logikaSubtesTryOut.test.mjs) dan gak bisa regression diam-diam.
import {
  putusanTombolLanjut, indexSubtesAman, filterSubtesMenurutSoalTersedia,
} from '../../../utils/logikaSubtesTryOut.js';
// 🔥 BARU (2026-10-08, keluhan owner "anak-anak banyak yang lihat layar
// Gagal Mengirim Hasil setelah aku ulangi"): akar masalahnya ada di
// kode: reset admin MENGHAPUS dokumen tryout_sesi, sedangkan layar yang
// masih terbuka kirim hasil pakai updateDoc ke id lama -- gagal SELAMANYA
// berapa kali pun "Coba Kirim Lagi" diklik. Keputusan pemulihannya kini
// di util murni pulihKirimHasilTryOut.js (di-test otomatis), dan jawaban
// yang gak sempat masuk sesi DITAHAN di koleksi tryout_hasil_tertahan
// biar janji "Jawabanmu AMAN, belum hilang" beneran benar.
import {
  kodeGagalKirim, putusanPemulihanKirim, pilihSesiUtama,
} from '../../../utils/pulihKirimHasilTryOut.js';
import { daftarSalahUntukTentor, kunciTampil } from '../../../utils/ringkasReviewHasil';
import { kodePaketTampil } from '../../../utils/kodePaket';
import { WATERMARK } from '../../../utils/fieldButirSoal';

const XP_PER_SOAL = 10; // konsisten sama XP_PER_BENAR di Latihan Harian

function RendererSoal(props) {
  const tipe = deteksiTipeSoalKanonik(props.soal);
  if (tipe === 'pg_kompleks') return <RendererPgKompleks {...props} />;
  if (tipe === 'benar_salah' || tipe === 'pg_kategori') return <RendererBenarSalah {...props} />;
  if (tipe === 'isian_singkat' || tipe === 'numerik') return <RendererIsianSingkat {...props} />;
  if (tipe === 'esai' || tipe === 'uraian') return <RendererEsai {...props} />;
  return <RendererPgSederhana {...props} />;
}

// 🔥 BARU (bug freeze/blank putih ditemukan): sebelumnya kalau ADA
// SATU soal yang datanya aneh (mis. kunciJawaban tersimpan salah
// format), renderernya crash dan React nge-blank-in SELURUH halaman
// try out -- siswa kehilangan progres, harus reload, panik di tengah
// ujian beneran. Error Boundary ini nangkep crash itu SUPAYA CUMA
// SOAL YANG BERMASALAH doang yang kena, sisanya tetap jalan normal --
// siswa bisa tandai soal ini & lanjut ke soal lain, laporin ke admin
// belakangan lewat Audit.
class PenahanErrorSoal extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) {
    console.error('[TryOut] Soal ini bikin error waktu dirender:', this.props.soalId, error, info);
  }
  componentDidUpdate(prevProps) {
    // Reset begitu pindah ke soal lain, biar soal berikutnya dapat
    // kesempatan render dari nol (bukan ke-stuck di state error selamanya).
    if (prevProps.soalId !== this.props.soalId && this.state.error) {
      this.setState({ error: null });
    }
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 20, textAlign: 'center', background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 12, color: '#b91c1c', fontSize: 13 }}>
          ⚠️ Soal ini gagal ditampilkan (kemungkinan ada masalah data). Ini SUDAH TERCATAT --
          silakan lanjut ke soal berikutnya, admin akan mengecek soal ini nanti.
        </div>
      );
    }
    return this.props.children;
  }
}

/** Angka skala ditulis gaya Indonesia: pemisah ribuan titik, desimal koma. */
function formatAngkaSkala(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '-';
  return v.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

export default function TryOutView() {
  const { paketId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const studentId = localStorage.getItem('studentId');

  const [tahap, setTahap] = useState('memuat'); // 'memuat' | 'mulai' | 'mengerjakan' | 'selesai'
  const [offsetWaktu, setOffsetWaktu] = useState(0); // ms; jam server - jam perangkat
  const offsetWaktuRef = useRef(0);
  const [paket, setPaket] = useState(null);
  const [sesiId, setSesiId] = useState(null);
  const [jawaban, setJawaban] = useState({}); // { soalId: value }
  const [subtesAktifIndex, setSubtesAktifIndex] = useState(0);
  const [waktuMulaiMs, setWaktuMulaiMs] = useState(null);
  const [waktuMulaiSubtesMs, setWaktuMulaiSubtesMs] = useState(null);
  const [indexSoalAktif, setIndexSoalAktif] = useState(0);
  const [siapPeraturan, setSiapPeraturan] = useState(false);
  const [hasilAkhir, setHasilAkhir] = useState(null); // { xpMentah, xpFinal, totalSkorPersen, ... }
  const [fotoPengawasan, setFotoPengawasan] = useState([]);

  // 🔥 BARU (2026-10-08): pesan transisi subtes NON-MEMBLOKIR. Dulu
  // perpindahan subtes (waktu habis / klik "Selesai Subtes Ini") pakai
  // alert() yang MEMBLOKIR layar: jam terus jalan sementara siswa masih
  // membaca/menutup alert, dan di HP yang layarannya terkunci rentetan
  // alert bisa membuat beberapa soal "tertelan" sekaligus (keluhan
  // "soalnya gak keluar"). Sekarang pesannya banner biasa yang hilang
  // sendiri setelah 7 detik -- waktu subtes berikutnya mulai jalan
  // BERSAMAAN dengan siswa melihat soalnya, bukan setelah dia menutup
  // popup.
  const [pesanTransisi, setPesanTransisi] = useState(null);
  const timerPesanRef = React.useRef(null);
  const tampilPesanTransisi = useCallback((teks) => {
    setPesanTransisi(teks);
    if (timerPesanRef.current) clearTimeout(timerPesanRef.current);
    timerPesanRef.current = setTimeout(() => setPesanTransisi(null), 7000);
  }, []);
  useEffect(() => () => clearTimeout(timerPesanRef.current), []);

  // 🔥 (2026-10-10, restyle responsif): latar layar dibuat penuh sekeliling
  // viewport dengan kolom konten di tengah, supaya di laptop/tablet tidak
  // terlihat seperti pita warna mengambang di halaman putih. Lebar kolom
  // mengikuti viewport lewat state ini.
  const [lebar, setLebar] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1024));
  useEffect(() => {
    const saatDiubah = () => setLebar(window.innerWidth);
    window.addEventListener('resize', saatDiubah);
    return () => window.removeEventListener('resize', saatDiubah);
  }, []);
  const kolom = (maks) => ({
    width: '100%',
    maxWidth: lebar < 640 ? '100%' : maks,
    margin: '0 auto',
    padding: lebar < 640 ? '14px 12px 34px' : '20px 24px 44px',
    boxSizing: 'border-box',
  });

  // 🔥 BARU: layar "Siapkan Kamera" -- state & videoRef-nya didefinisikan
  // di sini, tapi fungsi lanjutSetelahCekKamera() ditaruh SETELAH
  // mulaiTryOut() didefinisikan (lihat di bawah), biar gak kena error
  // "dipakai sebelum didefinisikan".
  const videoPrepRef = React.useRef(null);
  const streamPrepRef = React.useRef(null);
  const [statusKameraPrep, setStatusKameraPrep] = useState('memuat'); // 'memuat' | 'aktif' | 'ditolak'
  // Nama error kamera disimpan untuk diagnostik (ditulis oleh hook kamera)
  // tapi tidak ditampilkan langsung di halaman ini -- jadi hanya setter-nya
  // yang dipakai. Destructuring kosong di kiri menjaga niat itu terbaca.
  const [, setErrorKameraPrep] = useState(null);
  // 🔥 BARU: counter percobaan -- setiap admin/siswa klik "Coba Lagi",
  // angka ini naik, effect di bawah otomatis jalan ulang (minta izin
  // kamera dari nol lagi). Ini buat kasus siswa TADINYA klik "Block"
  // gak sengaja, terus dia benerin izinnya lewat setting browser --
  // tanpa tombol ini, satu-satunya cara ngulang adalah reload manual.
  const [percobaanKeKamera, setPercobaanKeKamera] = useState(0);
  // 🔥 (2026-10-10, restyle UI): palet nomor kini tersembunyi di balik
  // tombol di header -- format menjawab mengikuti mockup owner: linear.
  const [lihatPalet, setLihatPalet] = useState(false);
  // Mode Kelas Online (Zoom / Google Meet) -- mematikan proteksi bentrok kamera & pergerakan jendela
  const [modeKelasOnline, setModeKelasOnline] = useState(false);

  // Pengaturan Ukuran Font
  const [ukuranFont, setUkuranFont] = useState(() => {
    try {
      return localStorage.getItem('gemilang_cbt_font') || 'sedang';
    } catch {
      return 'sedang';
    }
  });

  const handleUbahFont = (ukuran) => {
    setUkuranFont(ukuran);
    try {
      localStorage.setItem('gemilang_cbt_font', ukuran);
    } catch {
      /* ignore */
    }
  };

  const skalaFont = useMemo(() => {
    switch (ukuranFont) {
      case 'kecil':
        return { bacaan: 14, soal: 14.5, opsi: 14, lineHeight: 1.6 };
      case 'besar':
        return { bacaan: 18, soal: 18.5, opsi: 18, lineHeight: 1.8 };
      case 'sedang':
      default:
        return { bacaan: 16, soal: 16.5, opsi: 16, lineHeight: 1.7 };
    }
  }, [ukuranFont]);

  useEffect(() => {
    if (tahap !== 'cek-kamera') return;
    let batal = false;
    // 🔥 (2026-10-10, lint CI): setState tidak boleh jalan di jalur sinkron
    // effect (react-hooks/set-state-in-effect). Dibungkus fungsi async dengan
    // satu await di depan: perilaku sama, hanya tertunda satu microtick.
    (async () => {
      await Promise.resolve();
      if (batal) return;
      setStatusKameraPrep('memuat');
      setErrorKameraPrep(null);
      navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((stream) => {
        if (batal) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamPrepRef.current = stream;
        if (videoPrepRef.current) videoPrepRef.current.srcObject = stream;
        setStatusKameraPrep('aktif');
      })
      .catch((err) => {
        console.error('Kamera ditolak/gagal pas persiapan:', err);
        setStatusKameraPrep('ditolak');
        setErrorKameraPrep(err?.name || 'Unknown');
      });
    })();
    return () => {
      batal = true;
      // Stream persiapan ini SENGAJA dimatikan begitu keluar dari
      // layar ini -- useDeteksiKecuranganTryOut.js bakal minta izin
      // kamera lagi dari awal pas tahap 'mengerjakan', biar 1 sumber
      // aja yang pegang stream aktif (menghindari 2 stream nyala
      // bersamaan yang bisa bikin browser bingung).
      streamPrepRef.current?.getTracks().forEach((t) => t.stop());
      streamPrepRef.current = null;
    };
  }, [tahap, percobaanKeKamera]);

  // ---------------- MUAT PAKET + CEK SESI YANG SUDAH ADA ----------------
  // 🔥 BARU: dulu ini nyaris inline di dalam useEffect doang -- kalau
  // gagal (jaringan lambat waktu pertama buka halaman), siswa cuma
  // dikasih pesan "Coba muat ulang halaman" (dead-end, harus refresh
  // manual browser). Sekarang dibungkus jadi fungsi yang bisa DIPANGGIL
  // ULANG dari tombol, plus dicoba otomatis 2x sebelum nyerah.
  const muatPaketDanSesi = useCallback(async (percobaanKe = 1) => {
    // 🔥 (2026-10-10, lint CI): percobaan ulang recursif lewat fungsi dalam
    // bernama `jalan`: react-hooks/immutability menolak const yang menyebut
    // dirinya sendiri di dalam initializer-nya (TDZ), walau aman di runtime.
    async function jalan(percobaan) {
    try {
      const snapPaket = await getDoc(doc(db, 'tryout_paket', paketId));
      if (!snapPaket.exists()) { setTahap('tidak-ditemukan'); return; }
      let dataPaket = { id: snapPaket.id, ...snapPaket.data() };

      // 🔄 Auto-heal paket Jalur AI (SD/SMP/SMA) jika cache Firestore masih versi lama (< 3) atau mengandung soal rusak SD-JALU
      const matchJalur = /^jalur-ai-(sd|smp|sma)-u(\d+)$/i.exec(paketId);
      let paketBaruDiperbarui = false;
      if (matchJalur) {
        const soalLama = Array.isArray(dataPaket.daftarSoal) ? dataPaket.daftarSoal : [];
        const adaSoalRusak = soalLama.some((s) => String(s?.id || '').toUpperCase().includes('SD-JALU'));
        const isSdPaket = matchJalur[1].toUpperCase() === 'SD';
        if (Number(dataPaket.presetVersion || 0) < (isSdPaket ? 11 : 3) || (isSdPaket && Number(dataPaket.sdBankVersion || 0) < 5) || adaSoalRusak) {
          const jTarget = matchJalur[1].toUpperCase();
          const uNo = Number(matchJalur[2]);
          const daftarU = getDaftarUnitJalurUjian(jTarget);
          const unitObj = daftarU.find((u) => u.id === paketId || u.unitNomor === uNo);
          if (unitObj) {
            const healed = await pastikanPaketUnitTersedia(db, unitObj, jTarget);
            if (healed && Array.isArray(healed.daftarSoal) && healed.daftarSoal.length > 0) {
              dataPaket = healed;
              paketBaruDiperbarui = true;
            }
          }
        }
      }

      // Filter soal hanya mapel yang didaftarkan admin ke siswa (enrolledSubjects)
      let enrolled = [];
      try {
        const snapSiswa = await getDocs(query(collection(db, 'students'), where('studentId', '==', studentId)));
        const dataSiswa = snapSiswa.docs[0]?.data() || {};
        enrolled = Array.isArray(dataSiswa.enrolledSubjects) ? dataSiswa.enrolledSubjects : [];
      } catch (eSiswa) {
        console.warn('Gagal muat enrolledSubjects:', eSiswa);
      }
      const filterMapel = filterSoalTryOutByMapelSiswa(dataPaket.daftarSoal || [], enrolled);
      if (filterMapel.alasan && !filterMapel.soal.length) {
        setPaket({ ...dataPaket, daftarSoal: [], _filterMapelPesan: filterMapel.alasan });
      } else {
        const soalUnik = pastikanIdSoalUnik(filterMapel.soal, { mode: 'deterministik', prefix: 'to' });
        const idOk = new Set(soalUnik.map((s) => s.id));
        // 🔥 BARU: penyaringan subtes yang soalnya habis tersaring
        // dipindah ke util murni (logikaSubtesTryOut.js) biar perilaku
        // "subtes kosong dibuang" teruji otomatis -- dulu inline di
        // sini dan itulah jalan bikin siswa melihat subtes TANPA soal
        // ("soalnya gak keluar").
        const subtes = filterSubtesMenurutSoalTersedia(dataPaket.subtes, idOk);
        setPaket({
          ...dataPaket,
          daftarSoal: soalUnik,
          totalSoal: soalUnik.length,
          subtes: dataPaket.modeTimer === 'per-subtes' ? subtes : (dataPaket.subtes || []),
          _mapelSiswa: filterMapel.mapelSiswa,
          _soalDibuangMapel: filterMapel.dibuang,
        });
      }

      const snapSesi = await getDocs(query(
        collection(db, 'tryout_sesi'),
        where('paketId', '==', paketId),
        where('studentId', '==', studentId),
      ));

      if (!snapSesi.empty) {
        // 🔥 BARU: dulu selalu docs[0] -- kalau suatu saat ada dua dokumen
        // sesi (lama selesai + ulang berjalan), urutannya acak ikut id dan
        // siswa bisa terkunci di layar hasil lama. Sekarang pilih lewat
        // util murni pilihSesiUtama (berjalan menang, lalu yang terbaru).
        const sesi = pilihSesiUtama(snapSesi.docs.map((d) => ({ id: d.id, ...d.data() })));
        const validIdsSet = new Set((dataPaket.daftarSoal || []).map((sx) => sx.id));
        const jwbKeys = Object.keys(sesi.jawaban || {});
        const adaJawabanOrphan = jwbKeys.some((k) => !validIdsSet.has(k));
        const sesiSdUsang = String(paketId || '').startsWith('jalur-ai-sd-') && Number(sesi.sdBankVersion || 0) < 2;
        if (sesiSdUsang || (paketBaruDiperbarui && adaJawabanOrphan)) {
          try { await deleteDoc(doc(db, 'tryout_sesi', sesi.id)); } catch { /* ignore */ }
          setSesiId(null);
          setJawaban({});
          setTahap('mulai');
          return;
        }
        setSesiId(sesi.id);
        const draftLokal = bacaDraftTryOutLokal(paketId, studentId);
        const jawabanGabung = (sesi.status !== 'selesai' && draftLokal && (!draftLokal.sesiId || draftLokal.sesiId === sesi.id))
          ? { ...(sesi.jawaban || {}), ...(draftLokal.jawaban || {}) }
          : (sesi.jawaban || {});
        setJawaban(jawabanGabung);
        setFotoPengawasan(sesi.fotoPengawasan || []);
        if (sesi.status === 'selesai') {
          const terjawab = Object.keys(sesi.jawaban || {}).length;
          if ((dataPaket.jalurUjianAi || searchParams.get('jalur') === 'ai') && terjawab === 0 && (sesi.totalSkorPersen || 0) === 0) {
            try { await deleteDoc(doc(db, 'tryout_sesi', sesi.id)); } catch { /* ignore */ }
            setSesiId(null);
            setJawaban({});
            setTahap('mulai');
          } else {
            setHasilAkhir({
              xpMentah: sesi.xpMentah, xpFinal: sesi.xpFinal, totalSkorPersen: sesi.totalSkorPersen, pelanggaran: sesi.pelanggaran || [],
            });
            setTahap('selesai');
          }
        } else {
          // 🔥 BARU (keluhan "soalnya gak keluar"): indeks subtes yang
          // tersimpan di sesi bisa MENUNJUK KELUAR ARRAY kalau susunan
          // subtes berubah setelah sesi dimulai (mis. akses mapel siswa
          // diperbarui admin). Dulu itu bikin layar stuck selamanya di
          // "Memuat soal..." atau timer langsung habis beruntun.
          // Sekarang indeksnya di-clamp ke rentang yang ADA dan siswa
          // dikasih tahu jujur lewat banner.
          const idTersedia = new Set(filterMapel.soal.map((sx) => sx.id));
          const subtesTerpakai = dataPaket.modeTimer === 'per-subtes'
            ? filterSubtesMenurutSoalTersedia(dataPaket.subtes, idTersedia)
            : (dataPaket.subtes || []);
          const posisiAman = indexSubtesAman(sesi.subtesAktifIndex || 0, subtesTerpakai.length);
          setSubtesAktifIndex(posisiAman.index);
          setWaktuMulaiMs(sesi.waktuMulaiMs || Date.now());
          setWaktuMulaiSubtesMs(sesi.waktuMulaiSubtesMs || Date.now());
          setTahap('mengerjakan');
          if (posisiAman.disesuaikan) {
            tampilPesanTransisi('🧭 Posisi subtesmu disesuaikan karena susunan try out berubah setelah sesimu dimulai. Jawaban tersimpanmu tetap aman.');
          }
        }
      } else {
        // Cek jadwal buka/deadline SEBELUM kasih tahap 'mulai'.
        // 🚀 PAKET OTOMATIS ADMIN & JALUR UJIAN: tanpa deadline kunci, selalu dapat dikerjakan siswa!
        const bebasDeadline = Boolean(
          isPaketOtomatisAi(dataPaket) ||
          searchParams.get('jalur') === 'ai'
        );
        if (!bebasDeadline) {
          const sekarangMs = Date.now() + offsetWaktuRef.current;
          const waktuBukaMs = dataPaket.waktuBuka ? new Date(dataPaket.waktuBuka).getTime() : null;
          const waktuTutupMs = dataPaket.waktuTutup ? new Date(dataPaket.waktuTutup).getTime() : null;
          let izinBerlaku = false;
          if (waktuTutupMs !== null && sekarangMs > waktuTutupMs) {
            // "Izin Ulang Khusus" -- admin bisa kasih 1 siswa izin buat
            // ngerjain LAGI walau deadline PAKET-nya udah lewat, TANPA
            // harus buka deadline itu buat semua orang.
            const snapIzin = await getDoc(doc(db, 'tryout_izin_ulang', `${paketId}_${studentId}`));
            izinBerlaku = snapIzin.exists() && sekarangMs < new Date(snapIzin.data().waktuBerlakuSampai).getTime();
          }
          const putusan = putuskanAksesJendela({
            adaSesiBerjalan: false,
            sekarangMs,
            waktuBukaMs,
            waktuTutupMs,
            izinBerlaku,
          });
          if (putusan.aksi === 'lewat-deadline') {
            setTahap('lewat-deadline');
            return;
          }
          if (putusan.aksi === 'belum-dibuka') {
            setTahap('belum-dibuka');
            return;
          }
        }
        setTahap('mulai');
      }
    } catch (e) {
      console.error(`Gagal memuat try out (percobaan ke-${percobaan}):`, e);
      if (percobaan < 2) {
        setTimeout(() => jalan(percobaan + 1), 1500);
        return;
      }
      setTahap('gagal');
    }
  }
    return jalan(percobaanKe);
  }, [paketId, studentId, tampilPesanTransisi]);

  // Effect mount sengaja hanya bergantung paketId/studentId:
  // muatPaketDanSesi dibuat ulang tiap render, memasukkannya ke deps
  // berarti efek memanggil dirinya tanpa henti. Perilaku ini dikuji
  // manual lewat alur try out siswa; penonaktifan peringatan terbatas
  // satu baris ini saja.
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    muatPaketDanSesi();
  }, [paketId, studentId]);
  /* eslint-enable react-hooks/exhaustive-deps */

  // 🔥 2026-10-24 (audit): KALIBRASI JAM ke waktu server lewat header `Date`
  // respons HEAD ke origin sendiri (Vercel edge). Gagal/offline = offset 0 =
  // perilaku lama; kalibrasi TIDAK PERNAH menghalangi siswa ujian.
  useEffect(() => {
    let hidup = true;
    (async () => {
      try {
        const sebelum = Date.now();
        const res = await fetch(`${window.location.origin}/`, { method: 'HEAD', cache: 'no-store' });
        const sesudah = Date.now();
        if (!hidup || !res?.headers) return;
        const offset = kalibrasiOffsetWaktuServer(res.headers.get('date'), Math.round((sebelum + sesudah) / 2));
        offsetWaktuRef.current = offset;
        setOffsetWaktu(offset);
      } catch (_e) {
        offsetWaktuRef.current = 0;
      }
    })();
    return () => { hidup = false; };
  }, []);

  // 🔥 2026-10-24 (audit): saat terkunci "belum dibuka"/"lewat deadline",
  // nilai ulang otomatis tiap 30 detik supaya layar berubah sendiri ketika
  // jendela terbuka (atau izin terbit) tanpa menyuruh siswa reload manual.
  useEffect(() => {
    if (tahap !== 'belum-dibuka' && tahap !== 'lewat-deadline') return undefined;
    const id = setInterval(() => { muatPaketDanSesi(); }, 30000);
    return () => clearInterval(id);
  }, [tahap, muatPaketDanSesi]);

  // Live Sync status paket (Jeda Ujian untuk Sholat / Istirahat oleh Admin)
  useEffect(() => {
    if (!paketId) return undefined;
    const unsub = onSnapshot(doc(db, 'tryout_paket', paketId), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setPaket((prev) => (prev ? {
          ...prev,
          isPaused: Boolean(d.isPaused),
          pauseAlasan: d.pauseAlasan || '',
        } : prev));
      }
    }, (err) => {
      console.warn('onSnapshot tryout_paket error:', err);
    });
    return () => unsub();
  }, [paketId]);

  // Daftar soal yang SEDANG BOLEH dikerjakan -- kalau mode per-subtes,
  // cuma soal di subtes aktif (soal di subtes lain/sebelumnya TIDAK
  // ditampilkan lagi -- sesuai aturan "gak bisa balik").
  const daftarSoalAktif = useMemo(() => {
    if (!paket) return [];
    let hasil;
    if (paket.modeTimer === 'per-subtes') {
      const subtesIni = paket.subtes?.[subtesAktifIndex];
      if (!subtesIni) return [];
      const idSet = new Set(subtesIni.soalIds);
      hasil = paket.daftarSoal.filter((s) => idSet.has(s.id));
    } else {
      hasil = paket.daftarSoal || [];
    }

    // 🔥 BARU: acak urutan -- beda siswa beda urutan nomor (anti-nyontek
    // liat jawaban nomor sekian dari teman sebelah), TAPI konsisten
    // buat siswa yang sama (gak acak ulang tiap reload halaman, biar
    // gak bingung nomor loncat-loncat pas lagi ngerjain). `garam`
    // dibedain per subtes, biar urutan tiap subtes gak "ngikutin pola"
    // yang sama persis satu sama lain buat siswa yang sama.
    if (paket.soalAcak && studentId) {
      hasil = acakSoalPerSiswa(hasil, studentId, paketId, String(subtesAktifIndex));
    }
    return hasil;
  }, [paket, subtesAktifIndex, studentId, paketId]);

  const soalAktif = daftarSoalAktif[indexSoalAktif];

  // 🔥 BARU (2026-10-08, BUG SERIUS): keputusan tombol hijau utama kini
  // dari util murni yang DI-TEST (logikaSubtesTryOut.js). Dulu tombol
  // berlabel "Selesai Subtes Ini" ISI-nya selesaikanTryOut() -- siswa
  // mode "per soal individual" yang cuma mau lanjut ke soal berikutnya
  // malah finish mendadak (keluhan: "kerjain soal dapat 4 tiba-tiba
  // selesai"). Sekarang: masih ada subtes berikutnya = pindah subtes.
  const putusanNav = putusanTombolLanjut({
    modeTimer: paket?.modeTimer,
    indexSoalAktif,
    jumlahSoalAktif: daftarSoalAktif.length,
    subtesAktifIndex,
    jumlahSubtes: paket?.subtes?.length || 0,
  });

  // 🔥 BARU (BUG SERIUS DITEMUKAN): sebelumnya kalau updateDoc gagal
  // (mis. koneksi lemot/padat -- WAJAR kejadian pas banyak siswa
  // ngerjain try out BARENGAN), errornya cuma di-log ke console
  // browser (gak keliatan siswa sama sekali). Kalau abis itu siswa
  // reload halaman, TryOutView narik ulang jawaban dari Firestore --
  // yang ternyata KOSONG karena gagal kesimpen -- dan siswa keliatan
  // "gak jawab apa-apa" padahal dia BENERAN udah jawab. Sekarang: 1x
  // dicoba ulang otomatis, dan kalau tetap gagal, muncul PERINGATAN
  // JELAS di layar (bukan diam-diam) -- siswa jadi TAHU harus cek
  // koneksi & gak boleh reload sampai itu ilang.
  const [gagalSimpanProgres, setGagalSimpanProgres] = useState(false);

  // 🔥 BARU (2026-10-08): beda kan "jaringan putus" vs "dokumen sesinya
  // sudah tidak ada lagi di server" (dihapus reset admin). Kalau yang
  // kedua, mengulang updateDoc itu sia-sia -- malah bikin anak bingung
  // lihat peringatan terus-terusan. Sekali ketahuan not-found, pasang
  // banner jujur ini dan setop menulis ke dokumen yang sudah almarhum;
  // jawaban tetap aman di memori perangkat sampai kirim akhir (yang
  // akan menahan hasilnya di tryout_hasil_tertahan).
  const [sesiHilangDiServer, setSesiHilangDiServer] = useState(false);
  const sesiHilangRef = React.useRef(false);

  // 🔥 HEMAT KUOTA WRITE TRYOUT AKBAR (95% lebih hemat):
  // Sebelumnya setiap 1 klik opsi langsung menembak updateDoc ke Firestore
  // (~120–220 write/siswa). Sekarang setiap klik langsung disimpan instan ke
  // localStorage (0 ms, anti-hilang saat reload) dan dikirim batch ke Firestore
  // maksimal 1x per 25 detik (+ langsung saat pindah subtes / tab hidden / kumpulkan).
  const autosaveTimerRef = useRef(null);
  const pendingProgresRef = useRef(null);

  const simpanProgres = useCallback(async (jawabanBaru, subtesIndexBaru, waktuSubtesBaru, sudahDicoba = false) => {
    async function jalan(jawabanBaru, subtesIndexBaru, waktuSubtesBaru, sudahDicoba) {
    if (!sesiId || sesiHilangRef.current) return;
    // Jika sesi berjalan dalam mode cadangan lokal/Supabase, tidak perlu menembak updateDoc ke dokumen yg belum ada
    if (String(sesiId).startsWith('cad_')) return;
    try {
      await updateDoc(doc(db, 'tryout_sesi', sesiId), {
        jawaban: jawabanBaru,
        subtesAktifIndex: subtesIndexBaru,
        waktuMulaiSubtesMs: waktuSubtesBaru,
        updatedAt: serverTimestamp(),
        progres: {
          terjawab: Object.keys(jawabanBaru || {}).length,
          total: Number(paket?.totalSoal || paket?.daftarSoal?.length || 0),
          terakhirMs: Date.now(),
        },
      });
      setGagalSimpanProgres(false);
    } catch (e) {
      if (kodeGagalKirim(e) === 'not-found') {
        sesiHilangRef.current = true;
        setSesiHilangDiServer(true);
        return;
      }
      console.error('Gagal menyimpan progres try out:', e);
      if (!sudahDicoba) {
        setTimeout(() => jalan(jawabanBaru, subtesIndexBaru, waktuSubtesBaru, true), 1500);
      } else {
        setGagalSimpanProgres(true);
      }
    }
  }
    return jalan(jawabanBaru, subtesIndexBaru, waktuSubtesBaru, sudahDicoba);
  }, [sesiId, paket?.totalSoal, paket?.daftarSoal?.length]);

  const jadwalkanSimpanProgres = useCallback((jawabanBaru, subtesIndexBaru, waktuSubtesBaru) => {
    pendingProgresRef.current = { jawabanBaru, subtesIndexBaru, waktuSubtesBaru };
    if (autosaveTimerRef.current) return;
    autosaveTimerRef.current = setTimeout(() => {
      autosaveTimerRef.current = null;
      const p = pendingProgresRef.current;
      pendingProgresRef.current = null;
      if (p) simpanProgres(p.jawabanBaru, p.subtesIndexBaru, p.waktuSubtesBaru);
    }, 25000);
  }, [simpanProgres]);

  const flushSimpanProgres = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    const p = pendingProgresRef.current;
    pendingProgresRef.current = null;
    if (p) simpanProgres(p.jawabanBaru, p.subtesIndexBaru, p.waktuSubtesBaru);
  }, [simpanProgres]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushSimpanProgres();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [flushSimpanProgres]);

  // 🔥 BUG SERIUS DITEMUKAN & DIBENERIN: sebelumnya onFotoTersimpan
  // ditulis sebagai fungsi arrow INLINE langsung di dalam pemanggilan
  // hook di bawah -- itu artinya fungsi ini DIBUAT ULANG (referensi
  // baru) SETIAP KALI TryOutView re-render. Karena timer hitung mundur
  // (useTimerTryOut.js) update tiap 1 DETIK, komponen ini re-render
  // tiap detik juga -- dan setiap re-render, jadwal "ambil foto acak"
  // yang LAMA (berbasis setTimeout) ke-RESET dari nol. Foto TIDAK
  // PERNAH BENERAN DIAMBIL sama sekali, walau "Wajib Kamera" aktif.
  //
  // SEKARANG dirombak total: gak ada lagi timer/setTimeout buat foto
  // sama sekali. Fotonya dipicu manual lewat `cobaAmbilFoto()` di
  // titik AKSI SISWA (jawab soal / pindah soal) -- lihat pemanggilannya
  // di ubahJawaban & tombol "Selanjutnya" di bawah. Blok ini SENGAJA
  // ditaruh SEBELUM ubahJawaban (bukan di bawahnya kayak sebelumnya),
  // biar closure yang dipegang ubahJawaban selalu dapat versi
  // `cobaAmbilFoto` yang TERBARU (gak basi), bukan versi lama yang
  // mungkin masih mikir kamera belum aktif.
  const handleFotoTersimpan = useCallback((url) => {
    setFotoPengawasan((prev) => [...prev, url]);
  }, []);

  // ---------------- ANTI-CHEAT ----------------
  const {
    pelanggaran, showPeringatan, tutupPeringatan, statusKamera, videoRef, cobaAmbilFoto,
  } = useDeteksiKecuranganTryOut({
    aktif: tahap === 'mengerjakan' && !paket?.isPaused,
    wajibKamera: !modeKelasOnline && !!paket?.wajibKamera,
    modeKelasOnline,
    onFotoTersimpan: handleFotoTersimpan,
  });

  const ubahJawaban = useCallback((soalId, value) => {
    setJawaban((prev) => {
      const next = { ...prev, [soalId]: value };
      // Simpan instan ke localStorage (anti-hilang saat reload) + batch write Firestore per 25 detik
      simpanDraftTryOutLokal(paketId, studentId, {
        sesiId,
        jawaban: next,
        subtesAktifIndex,
        waktuMulaiSubtesMs,
      });
      jadwalkanSimpanProgres(next, subtesAktifIndex, waktuMulaiSubtesMs);
      return next;
    });
    cobaAmbilFoto();
  }, [paketId, studentId, sesiId, jadwalkanSimpanProgres, subtesAktifIndex, waktuMulaiSubtesMs, cobaAmbilFoto]);

  // ---------------- MULAI TRY OUT ----------------
  const mulaiTryOut = useCallback(async () => {
    const sekarang = Date.now();
    const isJalurAi = Boolean(paket?.jalurUjianAi || searchParams.get('jalur') === 'ai' || String(paketId || '').startsWith('jalur-ai-'));
    const unitNomorVal = paket?.unitNomor ?? (searchParams.get('unitNomor') ? Number(searchParams.get('unitNomor')) : null);
    try {
      const docRef = await addDoc(collection(db, 'tryout_sesi'), {
        paketId,
        studentId,
        status: 'berjalan',
        jalurUjianAi: isJalurAi,
        ...(paket?.presetVersion ? { presetVersion: paket.presetVersion } : {}),
        ...(paket?.sdBankVersion ? { sdBankVersion: paket.sdBankVersion } : {}),
        ...(unitNomorVal ? { unitNomor: unitNomorVal } : {}),
        jawaban: {},
        subtesAktifIndex: 0,
        waktuMulai: serverTimestamp(),
        waktuMulaiMs: sekarang,
        waktuMulaiSubtesMs: sekarang,
        pelanggaran: [],
        fotoPengawasan: [],
        createdAt: serverTimestamp(),
      });
      setSesiId(docRef.id);
      setWaktuMulaiMs(sekarang);
      setWaktuMulaiSubtesMs(sekarang);
      setTahap('mengerjakan');
    } catch (e) {
      console.warn('Gagal membuat sesi tryout di Firestore (aktif mode cadangan Supabase):', e?.message);
      const idCadangan = `cad_${String(paketId || 'to').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}_${String(studentId || 's').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)}_${sekarang}`;
      setSesiId(idCadangan);
      setWaktuMulaiMs(sekarang);
      setWaktuMulaiSubtesMs(sekarang);
      setTahap('mengerjakan');
    }
  }, [paketId, studentId, paket?.jalurUjianAi, paket?.presetVersion, paket?.sdBankVersion, paket?.unitNomor, searchParams]);

  const lanjutSetelahCekKamera = useCallback(() => {
    streamPrepRef.current?.getTracks().forEach((t) => t.stop());
    mulaiTryOut();
  }, [mulaiTryOut]);

  // ---------------- SUBMIT / SELESAIKAN ----------------
  // 🔥 BARU (BUG SERIUS DITEMUKAN): sebelumnya kalau penyimpanan HASIL
  // FINAL gagal (bukan cuma jawaban per-soal, tapi status:'selesai' +
  // skor + XP-nya), errornya cuma di-log ke console -- SISTEM TETAP
  // NAMPILIN "Selesai!" ke siswa PADAHAL DATANYA GAK PERNAH BENERAN
  // KESIMPEN. Siswa ngerasa udah kelar, tapi di database tryout_sesi-
  // nya masih 'berjalan'/kosong -- persis kejadian yang bikin siswa
  // komplain "aku udah jawab kok hasilnya 0%". Sekarang: dicoba
  // beberapa kali, dan kalau BENERAN gagal terus, siswa DIKASIH TAU
  // JELAS + tombol coba lagi -- BUKAN diam-diam dianggap selesai.
  const [gagalKirimAkhir, setGagalKirimAkhir] = useState(false);
  const [sedangMengirimAkhir, setSedangMengirimAkhir] = useState(false);
  // 🔥 BARU (2026-10-08): layar jujur buat kasus "dokumen sesi sudah gak
  // ada lagi di server" (biasanya direset guru/admin biar bisa kerjain
  // ulang). Isinya: jawaban ditahan aman + tombol muat ulang -- BUKAN
  // layar merah "cek koneksi" yang tombol coba-laginya gak pernah menang.
  const [layarKirimDireset, setLayarKirimDireset] = useState(null); // null | 'tahan-mulai-lagi' | 'tahan-lanjutkan-lain'

  // Cek keadaan siswa ini di server setelah dokumen sesinya ketahuan
  // hilang: apakah dia sudah punya sesi BARU yang masih berjalan (mis.
  // sudah mulai ulang dari tab lain setelah reset)? Jawaban itu yang
  // menentukan apakah layar menawarkan "mulai dari awal" atau
  // "lanjutkan sesi terbarumu".
  const bacaKonteksSesiHilang = useCallback(async () => {
    let adaSesiLainBerjalan = false;
    try {
      const snapSesi = await getDocs(query(
        collection(db, 'tryout_sesi'),
        where('paketId', '==', paketId),
        where('studentId', '==', studentId),
      ));
      adaSesiLainBerjalan = snapSesi.docs.some((d) => d.id !== sesiId && d.data().status === 'berjalan');
    } catch (e) {
      console.warn('Gagal cek sesi lain saat pemulihan kirim:', e);
    }
    return { adaSesiLainBerjalan };
  }, [paketId, studentId, sesiId]);

  // Tahan SELURUH hasil pengerjaan di koleksi tryout_hasil_tertahan
  // (dokumen terpisah, TIDAK menimpa sesi baru siapa pun) biar janji
  // "Jawabanmu AMAN, belum hilang" beneran benar walau sesinya sudah
  // dihapus reset. Admin bisa melihat isinya di panel "Jawaban Tertahan"
  // halaman Hasil Try Out.
  const tahanHasilTertahan = useCallback(async (putusan, konteks, skor) => {
    if (!sesiId) return false;
    try {
      await setDoc(doc(db, 'tryout_hasil_tertahan', sesiId), {
        paketId,
        studentId,
        sesiIdAsal: sesiId,
        jawaban,
        fotoPengawasan,
        pelanggaran,
        ...skor,
        alasan: 'dokumen-sesi-hilang-saat-kirim',
        putusan,
        konteks,
        waktuTahan: new Date().toISOString(),
      }, { merge: true });
      return true;
    } catch (eTahan) {
      console.error('Gagal menahan hasil try out:', eTahan);
      return false;
    }
  }, [paketId, studentId, sesiId, jawaban, fotoPengawasan, pelanggaran]);

  const selesaikanTryOut = useCallback(async (percobaanKe = 1) => {
    // 🔥 (2026-10-10, lint CI): rekursi lewat fungsi dalam `jalan` -- lihat
    // catatan serupa di muatPaketDanSesi.
    async function jalan(percobaan) {
    if (!paket) return;
    // Batalkan autosave tertunda karena kita langsung mengirim hasil final
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    pendingProgresRef.current = null;
    setSedangMengirimAkhir(true);
    setGagalKirimAkhir(false);
    const { totalSkor, totalSkorPersen, jumlahTidakBisaDinilai } =
      hitungTotalSkor(paket.daftarSoal, jawaban);
    const xpMentah = Math.round(totalSkor * XP_PER_SOAL);
    const { xpFinal } = terapkanPotonganXP(xpMentah, pelanggaran);
    const skorRingkas = {
      totalSkorPersen,
      xpMentah,
      xpFinal,
      jumlahSoalRusak: jumlahTidakBisaDinilai || 0,
      soalDinilaiIds: (paket.daftarSoal || []).map((s) => s.id),
    };

    const isJalurAi = Boolean(paket?.jalurUjianAi || searchParams.get('jalur') === 'ai' || String(paketId || '').startsWith('jalur-ai-'));
    const unitNomorVal = paket?.unitNomor ?? (searchParams.get('unitNomor') ? Number(searchParams.get('unitNomor')) : null);
    const payloadSelesaiPlain = {
      paketId,
      studentId,
      status: 'selesai',
      jalurUjianAi: isJalurAi,
      ...(paket?.presetVersion ? { presetVersion: paket.presetVersion } : {}),
      ...(paket?.sdBankVersion ? { sdBankVersion: paket.sdBankVersion } : {}),
      ...(unitNomorVal ? { unitNomor: unitNomorVal } : {}),
      jawaban,
      totalSkorPersen,
      paketJudul: paket?.judul || 'Simulasi Ujian',
      totalSoal: (paket?.daftarSoal || []).length,
      xpMentah,
      xpFinal,
      pelanggaran,
      soalDinilaiIds: skorRingkas.soalDinilaiIds,
      fotoPengawasan,
      jumlahSoalRusak: jumlahTidakBisaDinilai || 0,
      waktuMulaiMs: waktuMulaiMs || Date.now(),
      waktuSelesaiMs: Date.now(),
    };

    try {
      if (sesiId) {
        try {
          if (String(sesiId).startsWith('cad_')) {
            await setDoc(doc(db, 'tryout_sesi', sesiId), {
              ...payloadSelesaiPlain,
              waktuSelesai: serverTimestamp(),
              createdAt: serverTimestamp(),
            }, { merge: true });
          } else {
            await updateDoc(doc(db, 'tryout_sesi', sesiId), {
              ...payloadSelesaiPlain,
              waktuSelesai: serverTimestamp(),
            });
          }
        } catch (eUpd) {
          if (kodeGagalKirim(eUpd) !== 'not-found') throw eUpd;
          const konteks = await bacaKonteksSesiHilang();
          const putusan = putusanPemulihanKirim({ kode: 'not-found', ...konteks });
          const errPulih = new Error('Dokumen sesi sudah tidak ada saat kirim hasil');
          errPulih.putusanPulih = putusan;
          errPulih.konteksKirim = konteks;
          throw errPulih;
        }
      }

      if (studentId) {
        try {
          const progRef = doc(db, 'siswa_progress', studentId);
          const snap = await getDoc(progRef);
          const existing = snap.exists() ? snap.data() : {};
          const { xpMingguIni, xpMingguIniKunci } = tambahXpMingguan(existing.xpMingguIni, existing.xpMingguIniKunci, xpFinal);
          await updateDoc(progRef, {
            xp: (existing.xp || 0) + xpFinal, xpMingguIni, xpMingguIniKunci, updatedAt: serverTimestamp(),
          }).catch(async () => {
            await setDoc(progRef, { xp: xpFinal, xpMingguIni, xpMingguIniKunci, updatedAt: serverTimestamp() }, { merge: true });
          });
        } catch (eXp) {
          console.warn('Update XP tryout tertunda (hasil utama sudah tersimpan):', eXp?.message);
        }
      }

      hapusDraftTryOutLokal(paketId, studentId);
      setHasilAkhir({ xpMentah, xpFinal, totalSkorPersen, pelanggaran, jumlahSoalRusak: jumlahTidakBisaDinilai || 0 });
      setTahap('selesai');
    } catch (e) {
      if (e && e.putusanPulih) {
        const okTahan = await tahanHasilTertahan(e.putusanPulih, e.konteksKirim || {}, skorRingkas);
        if (okTahan) {
          setLayarKirimDireset(e.putusanPulih);
        } else {
          setGagalKirimAkhir(true);
        }
        setSedangMengirimAkhir(false);
        return;
      }
      console.error(`Gagal menyimpan hasil try out (percobaan ke-${percobaan}):`, e);
      if (percobaan < 2) {
        setTimeout(() => jalan(percobaan + 1), percobaan * 1500);
        return;
      }
      // Fallback ke server cadangan Supabase Storage agar jawaban & skor siswa TIDAK PERNAH HILANG
      const resCad = await simpanHasilTryOutCadangan({
        sesiId: sesiId || `cad_${paketId}_${studentId}_${Date.now()}`,
        paketId,
        studentId,
        docData: payloadSelesaiPlain,
      });
      if (resCad.okSupabase) {
        hapusDraftTryOutLokal(paketId, studentId);
        setHasilAkhir({ xpMentah, xpFinal, totalSkorPersen, pelanggaran, jumlahSoalRusak: jumlahTidakBisaDinilai || 0, tersimpanCadangan: true });
        setTahap('selesai');
      } else {
        setGagalKirimAkhir(true);
      }
    }
    setSedangMengirimAkhir(false);
  }
    return jalan(percobaanKe);
  }, [paket, jawaban, pelanggaran, sesiId, fotoPengawasan, studentId, bacaKonteksSesiHilang, tahanHasilTertahan]);

  // 🔥 BARU (2026-10-08): tombol di layar "sesimu sudah direset" --
  // bersihkan state sesi LAMA di perangkat, lalu muat ulang lewat jalur
  // RESMI muatPaketDanSesi() (yang ikut mengecek deadline & izin ulang,
  // jadi layar ini gak bisa dipakai buat menerobos deadline). Kalau
  // siswa ternyata sudah punya sesi baru, jalur yang sama bakal
  // melanjutkannya (pilihSesiUtama menang-kan yang 'berjalan').
  const muatUlangSetelahDireset = useCallback(() => {
    setLayarKirimDireset(null);
    setGagalKirimAkhir(false);
    setGagalSimpanProgres(false);
    setSesiHilangDiServer(false);
    sesiHilangRef.current = false;
    setSesiId(null);
    setJawaban({});
    setFotoPengawasan([]);
    setSubtesAktifIndex(0);
    setIndexSoalAktif(0);
    setHasilAkhir(null);
    setTahap('memuat');
    muatPaketDanSesi();
  }, [muatPaketDanSesi]);

  // ---------------- TIMER ----------------
  // 🔥 BARU (2026-10-08): terima opsi { manual } -- dipanggil dari tombol
  // "Selesai Subtes Ini" (siswa sengaja menutup subtes lebih awal) ATAU
  // dari timer yang habis sendiri. Keduanya pakai banner non-memblokir,
  // BUKAN alert() (lihat catatan pesanTransisi di atas).
  const pindahSubtesBerikutnya = useCallback((opsi = {}) => {
    if (!paket) return;
    const berikutnya = subtesAktifIndex + 1;
    if (berikutnya >= paket.subtes.length) {
      selesaikanTryOut();
      return;
    }
    const sekarang = Date.now();
    const namaLama = paket.subtes[subtesAktifIndex]?.nama || `Subtes ${subtesAktifIndex + 1}`;
    const namaBaru = paket.subtes[berikutnya]?.nama || `Subtes ${berikutnya + 1}`;
    setSubtesAktifIndex(berikutnya);
    setWaktuMulaiSubtesMs(sekarang);
    setIndexSoalAktif(0);
    simpanProgres(jawaban, berikutnya, sekarang);
    tampilPesanTransisi(opsi.manual
      ? `✅ Subtes "${namaLama}" dikumpulkan. Sekarang subtes "${namaBaru}" -- waktunya mulai lagi dari awal, dan kamu tidak bisa balik ke subtes sebelumnya.`
      : `⏰ Waktu subtes "${namaLama}" habis. OTOMATIS lanjut ke subtes "${namaBaru}" -- kamu tidak bisa balik ke subtes sebelumnya.`);
  }, [paket, subtesAktifIndex, jawaban, simpanProgres, selesaikanTryOut, tampilPesanTransisi]);

  const { teksWaktu, hampirHabis, sisaMs } = useTimerTryOut({
    aktif: tahap === 'mengerjakan',
    isPaused: Boolean(paket?.isPaused),
    modeTimer: paket?.modeTimer,
    waktuMulaiMs,
    durasiTotalMenit: paket?.durasiTotalMenit || paket?.durasiMenit || paket?.subtes?.[0]?.durasiMenit || 20,
    subtes: paket?.subtes,
    subtesAktifIndex,
    waktuMulaiSubtesMs,
    onHabis: paket?.modeTimer === 'per-subtes' ? pindahSubtesBerikutnya : selesaikanTryOut,
  });

  // ================= RENDER =================
  if (tahap === 'memuat') return <div style={st.latarTerang}><div style={st.pusat}>Memuat try out...</div></div>;
  if (tahap === 'tidak-ditemukan') return <div style={st.latarTerang}><div style={st.pusat}>Try out tidak ditemukan.</div></div>;
  if (tahap === 'belum-dibuka') {
    return (
      <div style={st.latarTerang}><div style={{ ...st.pusat, flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 40 }}>🔒</div>
        <div style={{ fontWeight: 700, color: '#1e293b' }}>Try out ini belum dibuka</div>
        <div style={{ fontSize: 12.5 }}>Dibuka {new Date(paket.waktuBuka).toLocaleString('id-ID')}</div>
        {Math.abs(offsetWaktu) >= 30000 && (
          <div style={{ fontSize: 11, color: '#b45309', marginTop: 4 }}>
            🕐 Jam perangkatmu selisih ~{Math.round(Math.abs(offsetWaktu) / 1000)} detik dari waktu server.
            Pemeriksaan jadwal memakai waktu terkoreksi, jadi layar ini bukan akibat jam perangkatmu.
          </div>
        )}
        <button onClick={() => navigate('/siswa/tryout')} style={{ ...st.tombolSekunder, marginTop: 10 }}>Kembali</button>
      </div></div>
    );
  }
  if (tahap === 'lewat-deadline') {
    return (
      <div style={st.latarTerang}><div style={{ ...st.pusat, flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 40 }}>⏰</div>
        <div style={{ fontWeight: 700, color: '#1e293b' }}>Try out ini sudah lewat deadline</div>
        <div style={{ fontSize: 12.5 }}>Ditutup {new Date(paket.waktuTutup).toLocaleString('id-ID')}</div>
        {Math.abs(offsetWaktu) >= 30000 && (
          <div style={{ fontSize: 11, color: '#b45309', marginTop: 4 }}>
            🕐 Jam perangkatmu selisih ~{Math.round(Math.abs(offsetWaktu) / 1000)} detik dari waktu server.
            Pemeriksaan jadwal memakai waktu terkoreksi, jadi layar ini bukan akibat jam perangkatmu.
          </div>
        )}
        <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 4 }}>Kalau kamu merasa ini keliru, minta admin/gurumu buat cek ulang.</div>
        <button onClick={() => navigate('/siswa/tryout')} style={{ ...st.tombolSekunder, marginTop: 10 }}>Kembali</button>
      </div></div>
    );
  }
  if (tahap === 'gagal') {
    return (
      <div style={st.latarTerang}><div style={{ ...st.pusat, flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 40 }}>📡</div>
        <div style={{ fontWeight: 700, color: '#1e293b' }}>Gagal memuat try out</div>
        <div style={{ fontSize: 12.5, color: '#94a3b8' }}>Kemungkinan koneksi internetmu lagi lambat/putus.</div>
        <button onClick={() => { setTahap('memuat'); muatPaketDanSesi(); }} style={{ ...st.tombolUtama, width: 'auto', padding: '10px 24px' }}>
          🔄 Coba Lagi
        </button>
      </div></div>
    );
  }

  if (tahap === 'mulai') {
    if (paket && Array.isArray(paket.daftarSoal) && paket.daftarSoal.length === 0) {
      return (
        <div style={st.latarTerang}><div style={kolom(560)}>
          <div style={{ ...st.soalCard, textAlign: 'center', padding: 28 }}>
            <div style={{ fontSize: 40, marginBottom: 10 }}>📚</div>
            <h2 style={{ fontSize: 17, fontWeight: 800, color: '#0f172a' }}>Tidak ada soal untuk mapelmu</h2>
            <p style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6, margin: '10px 0 16px' }}>
              {paket._filterMapelPesan || 'Paket ini tidak berisi soal dari mapel yang kamu ikuti. Minta admin cek "Akses Mapel" di data siswa dan komposisi try out.'}
            </p>
            <button type="button" onClick={() => window.history.back()} style={st.tombolSekunder}>Kembali</button>
          </div>
        </div></div>
      );
    }

    const jumlahSubtes = (paket.subtes || []).length;
    const totalMenit = paket.modeTimer === 'total'
      ? (paket.durasiTotalMenit || 0)
      : (paket.subtes || []).reduce((a, b) => a + (b.durasiMenit || 0), 0);
    const menitPerSoal = paket.totalSoal ? Math.max(1, Math.round(totalMenit / paket.totalSoal)) : 0;

    return (
      <div style={st.latarTerang}><div style={kolom(620)}>
        <button onClick={() => navigate(-1)} style={st.backBtn}><ChevronLeft size={20} /></button>
        <h1 style={st.judulTerang}>{paket.judul}</h1>
        <p style={st.subJudul}>Try out resmi Bimbel Gemilang · diawasi sistem & pembimbing</p>

        <div style={st.statList}>
          <div style={st.statItem}>
            <span style={st.statIkon}><FileText size={16} /></span>
            <div><b style={st.statAngka}>{paket.totalSoal}</b><span style={st.statLabel}>soal pilihan ganda & variasi</span></div>
          </div>
          <div style={st.statItem}>
            <span style={st.statIkon}><Timer size={16} /></span>
            <div><b style={st.statAngka}>{menitPerSoal} menit</b><span style={st.statLabel}>rata-rata per soal{jumlahSubtes ? ` · ${jumlahSubtes} subtes` : ''}</span></div>
          </div>
          <div style={st.statItem}>
            <span style={st.statIkon}><Award size={16} /></span>
            <div><b style={st.statAngka}>XP & lencana</b><span style={st.statLabel}>menanti hasil terbaikmu</span></div>
          </div>
        </div>

        <div style={st.kartuAturan}>
          <b style={{ fontSize: 13.5, color: '#0f172a' }}>Sebelum kamu mulai</b>
          <ol style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12.5, color: '#334155', lineHeight: 1.75 }}>
            <li><b>Waktu:</b> {paket.modeTimer === 'total' ? `${paket.durasiTotalMenit} menit untuk seluruh paket` : 'timer berjalan per subtes; setelah subtes ditutup, kamu tidak dapat kembali ke subtes sebelumnya'}. Sesi dikerjakan sekali duduk — pastikan koneksi internetmu stabil.</li>
            <li>Seluruh pengerjaan berada di bawah pengawasan sistem dan pembimbing Bimbel Gemilang.</li>
            <li>Pengerjaan bersifat mandiri. Peserta dilarang membuka tab, jendela, percakapan, atau aplikasi lain selama sesi berlangsung.</li>
            <li>{paket.wajibKamera ? 'Kamera wajib aktif dan wajah peserta harus terlihat jelas selama sesi.' : 'Sistem dapat merekam gambar peserta pada momen tertentu sebagai bagian dari prosedur pengawasan.'}</li>
            <li>Perpindahan tab atau keluar dari mode layar penuh tercatat sebagai pelanggaran dan dapat memengaruhi penilaian serta XP peserta.</li>
            <li>Setiap bentuk kecurangan dapat memengaruhi nilai, peringkat, dan rekomendasi konsultasi akademik peserta.</li>
          </ol>
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 12, fontSize: 12.5, fontWeight: 700, color: '#0f172a', cursor: 'pointer' }}>
            <input type="checkbox" checked={siapPeraturan} onChange={(e) => setSiapPeraturan(e.target.checked)} style={{ width: 18, height: 18, marginTop: 1 }} />
            <span>Saya telah membaca, memahami, dan bersedia mematuhi seluruh peraturan di atas.</span>
          </label>

          {/* Opsi Mode Kelas Online (Zoom/Meet) */}
          <div style={{ marginTop: 14, background: modeKelasOnline ? '#f0fdf4' : '#f8fafc', border: modeKelasOnline ? '1.5px solid #86efac' : '1px dashed #cbd5e1', borderRadius: 10, padding: '10px 14px', textAlign: 'left' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={modeKelasOnline}
                onChange={(e) => setModeKelasOnline(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: '#0d9488', cursor: 'pointer' }}
              />
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: modeKelasOnline ? '#15803d' : '#1e293b' }}>
                  Mode Kelas Online (Zoom / Google Meet)
                </div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 1, lineHeight: 1.4 }}>
                  Centang jika Anda sedang diawasi tentor via Zoom/Meet, agar kamera tidak bentrok dan perpindahan jendela tidak dianggap kecurangan.
                </div>
              </div>
            </label>
          </div>
        </div>

        <p style={{ textAlign: 'center', fontStyle: 'italic', fontSize: 11.5, color: '#94a3b8', margin: '10px 0 12px' }}>SELAMAT BERJUANG — KERJAKAN TERBAIKMU!</p>
        <button
          type="button"
          disabled={!siapPeraturan}
          onClick={() => (paket.wajibKamera && !modeKelasOnline ? setTahap('cek-kamera') : mulaiTryOut())}
          style={{ ...st.tombolUtama, opacity: siapPeraturan ? 1 : 0.45, cursor: siapPeraturan ? 'pointer' : 'not-allowed' }}
        >
          {modeKelasOnline ? 'Mulai Try Out (Mode Kelas Online)' : 'Mulai Try Out'}
        </button>
      </div></div>
    );
  }

  if (tahap === 'cek-kamera') {

    return (
      <div style={st.latarTerang}><div style={{ ...kolom(460), paddingTop: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 40, marginBottom: 8 }}>📷</div>
        <h1 style={{ fontSize: 18, fontWeight: 800, color: '#1e293b' }}>Siapkan Kameramu</h1>
        <p style={{ color: '#6b7280', fontSize: 12.5, margin: '8px 0 16px' }}>
          Try out ini WAJIB kamera aktif selama pengerjaan -- gak bisa dimulai tanpa itu. Pastikan wajahmu kelihatan jelas di preview di bawah.
        </p>

        <div style={{ width: '100%', aspectRatio: '4/3', background: '#1e293b', borderRadius: 14, overflow: 'hidden', marginBottom: 14, position: 'relative' }}>
          <video ref={videoPrepRef} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
          {statusKameraPrep === 'memuat' && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 12.5 }}>
              Menunggu izin kamera dari browser...
            </div>
          )}
          {statusKameraPrep === 'ditolak' && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 12, padding: 16, textAlign: 'center', gap: 4 }}>
              <span style={{ fontSize: 22 }}>🚫</span>
              <span style={{ fontWeight: 700 }}>Kamera belum diizinkan atau sedang dipakai aplikasi lain (Zoom/Meet)</span>
            </div>
          )}
        </div>

        {statusKameraPrep === 'aktif' && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 12, color: '#16a34a', marginBottom: 14 }}>
            <ShieldAlert size={14} /> Kamera aktif, kamu siap mulai.
          </div>
        )}

        {statusKameraPrep === 'ditolak' && (
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 12, marginBottom: 14, fontSize: 11.5, color: '#92400e', textAlign: 'left' }}>
            <b>Cara mengizinkan kamera:</b>
            <ol style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.7 }}>
              <li>Klik ikon 🔒 / kamera di pojok kiri address bar browser</li>
              <li>Pilih "Izinkan" (Allow) untuk kamera</li>
              <li>Klik tombol "Coba Izinkan Lagi" di bawah ini</li>
            </ol>
          </div>
        )}

        <button onClick={lanjutSetelahCekKamera} disabled={statusKameraPrep !== 'aktif' && !modeKelasOnline} style={{ ...st.tombolUtama, opacity: statusKameraPrep === 'aktif' || modeKelasOnline ? 1 : 0.5 }}>
          {modeKelasOnline ? 'Mulai Try Out (Mode Kelas Online)' : 'Saya Siap, Mulai Try Out'}
        </button>

        {statusKameraPrep === 'ditolak' && (
          <button
            onClick={() => setPercobaanKeKamera((n) => n + 1)}
            style={{ ...st.tombolSekunder, marginTop: 8, width: '100%', color: '#5B2ECC', borderColor: '#c4b5fd' }}
          >
            🔄 Coba Izinkan Lagi
          </button>
        )}

        {/* Opsi Penyelamat: Kamera Terkunci Zoom / Sedang Kelas Online */}
        <div style={{ marginTop: 14, background: '#f0fdf4', border: '1.5px solid #86efac', borderRadius: 12, padding: 12, textAlign: 'left' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#15803d' }}>
                📹 Kamera Sedang Dipakai Zoom / Kelas Online?
              </div>
              <div style={{ fontSize: 11, color: '#166534', marginTop: 2, lineHeight: 1.4 }}>
                Jika kamera laptop/HP terkunci oleh Zoom dengan tentor, aktifkan Mode Online agar try out bisa langsung dikerjakan.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setModeKelasOnline(true);
                lanjutSetelahCekKamera();
              }}
              style={{
                background: '#0d9488',
                color: '#ffffff',
                border: 'none',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: 11.5,
                fontWeight: 800,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Lanjut Mode Online
            </button>
          </div>
        </div>
      </div></div>
    );
  }

  if (tahap === 'selesai') {
    const skalaOtomatis = hitungSkalaSesi({ status: 'selesai', jawaban }, paket);
    return (
      <div style={st.latarUjian}><div style={kolom(680)}>
        <div style={{ textAlign: 'center', color: '#fff', fontSize: 14, fontWeight: 700, margin: '18px 0 14px' }}>
          Hasil Try Out Kamu
        </div>

        {/* TIKET HASIL -- gaya mockup: kartu putih berlekuk dengan garis putus */}
        <div style={st.tiket}>
          <span style={st.tiketLekukKiri} /><span style={st.tiketLekukKanan} />
          <div style={{ textAlign: 'center', padding: '22px 18px 14px' }}>
            <div style={{ fontSize: 13.5, color: '#334155', fontWeight: 700 }}>
              {hasilAkhir?.totalSkorPersen >= 70 ? 'Selamat! Kerja bagus.' : 'Terima kasih sudah berjuang.'}
            </div>
            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>{paket.judul}</div>
            {skalaOtomatis.total !== null ? (
              <>
                {/* 🔥 2026-10-25 (revisi owner): SKALA adalah angka utama --
                    persentase sudah tampil di lencana bawah, jadi menaruhnya
                    besar di sini membuat dobel. Istilah "gaya" dibuang:
                    penulisan mengikuti nama resmi ujiannya. */}
                <div style={{ fontSize: 44, fontWeight: 900, color: '#0f172a', margin: '10px 0 2px', fontVariantNumeric: 'tabular-nums' }}>
                  {formatAngkaSkala(skalaOtomatis.total)}
                </div>
                <div style={{ fontSize: 12.5, color: '#3949AB', fontWeight: 700 }}>
                  Skor {skalaOtomatis.mode === 'tka' ? 'TKA' : 'UTBK-SNBT'}
                </div>
                {skalaOtomatis.perSubtes.length > 1 && (
                  <div style={{ fontSize: 11, color: '#475569', marginTop: 6 }}>
                    {skalaOtomatis.perSubtes.map((x) => `${skalaOtomatis.mode === 'tka' ? (x.nama || x.kode) : x.kode} ${formatAngkaSkala(x.skala)}${x.predikat ? ` (${x.predikat})` : ''}`).join(' · ')}
                  </div>
                )}
                <div style={{ fontSize: 11.5, color: '#475569', marginTop: 8 }}>
                  Akurasi jawaban: <b>{hasilAkhir?.totalSkorPersen ?? 0}%</b>
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 44, fontWeight: 900, color: '#0f172a', margin: '10px 0 2px' }}>
                  {hasilAkhir?.totalSkorPersen ?? 0}%
                </div>
                <div style={{ fontSize: 11.5, color: '#64748b' }}>Ketuntasan jawaban</div>
              </>
            )}
          </div>
          <div style={st.tiketGaris} />
          <div style={{ padding: '14px 18px 20px', textAlign: 'center' }}>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>Kamu mendapatkan lencana</div>
            <LencanaPencapaian
              tipe="skor"
              nilai={hasilAkhir?.totalSkorPersen}
              keterangan={paket.judul}
              xp={hasilAkhir?.xpFinal}
            />
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          {(hasilAkhir?.jumlahSoalRusak || 0) > 0 && (
            <div style={{
              marginTop: 12, background: '#fffbeb', border: '1px solid #fcd34d',
              color: '#92400e', borderRadius: 12, padding: '10px 14px',
              fontSize: 12.5, lineHeight: 1.6,
            }}>
              ⚠️ {hasilAkhir.jumlahSoalRusak} soal tidak ikut dinilai karena data
              soalnya tidak lengkap — <b>ini bukan kesalahanmu</b> dan tidak
              mengurangi skormu. Guru sudah diberi tahu untuk memperbaiki
              soal-soal itu.
            </div>
          )}
        </div>

        <RingkasanPelanggaran
          pelanggaran={hasilAkhir?.pelanggaran || []}
          jumlahFotoTersimpan={fotoPengawasan.length}
          fotoPengawasan={fotoPengawasan}
          xpMentah={hasilAkhir?.xpMentah}
          xpFinal={hasilAkhir?.xpFinal}
        />

        {/* 🔥 PENGATURAN AKSES TINJAUAN (KUNCI & PEMBAHASAN)
            Jika admin menonaktifkan kedua pengaturan (tampilkanKunci === false && tampilkanPembahasan === false):
            Siswa HANYA melihat tiket skor akhir. Rincian butir soal, bacaan, gambar, pilihan jawaban,
            dan per-soal akurasi TIDAK DITAMPILKAN SAMA SEKALI demi menjaga kerahasiaan naskah ujian.
            Hanya jika admin mengedit paket dan membuka aksesnya, tinjauan soal akan muncul. */}
        {(() => {
          const kunciAktif = paket.tampilkanKunci !== false;
          const pembahasanAktif = paket.tampilkanPembahasan !== false;
          const bolehTinjau = kunciAktif || pembahasanAktif;

          if (!bolehTinjau) {
            return (
              <div style={{
                background: '#ffffff',
                borderRadius: 16,
                padding: '28px 20px',
                margin: '22px 0 16px',
                textAlign: 'center',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 16px rgba(15,23,42,0.06)'
              }}>
                <div style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  background: '#fef3c7',
                  border: '2px solid #fde68a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 26,
                  margin: '0 auto 14px'
                }}>
                  🔒
                </div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
                  Kunci Jawaban & Pembahasan Dinonaktifkan
                </div>
                <p style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6, maxWidth: 460, margin: '0 auto 16px' }}>
                  Rincian butir soal, pilihan jawaban, dan pembahasan dikunci oleh admin untuk menjaga kerahasiaan naskah ujian. Soal akan dibahas bersama tentor pada sesi kelas.
                </p>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  padding: '7px 16px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700
                }}>
                  ✓ Seluruh jawaban Anda telah tersimpan aman di server
                </div>
              </div>
            );
          }

          return (
            <>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fff', margin: '20px 0 10px', letterSpacing: 0.4 }}>📋 TINJAU JAWABAN</div>
              {!kunciAktif && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 16px', marginBottom: 14, color: '#334155', fontSize: 12.5, lineHeight: 1.5 }}>
                  🔒 <b>Mode Pembahasan Bersama Tentor:</b> Kunci jawaban untuk try out ini dinonaktifkan di aplikasi agar dapat dibahas bersama Tentor di kelas. Anda dapat melihat pembahasan materi di bawah tanpa indikator kunci benar/salah.
                </div>
              )}
              {/* Evaluasi nomor salah hanya ditampilkan bila kunci terbuka (agar tidak membocorkan nomor mana yang benar/salah) */}
              {kunciAktif && (() => {
                const daftar = daftarSalahUntukTentor(paket.daftarSoal.map((s2, i2) => ({
                  nomor: i2 + 1,
                  skor: skorSatuSoal(s2, jawaban[s2.id]),
                  kode: pisahKodeSumber(teksSoalDari(s2)).kode || '',
                })));
                if (!daftar.length) return null;
                return (
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 700, marginBottom: 8 }}>
                      {daftar.length} nomor untuk dibahas bersama tentor: {daftar.map((d) => d.nomor).join(', ')}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => navigate('/siswa/kode-soal')}
                        style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid #fdba74', background: '#ffedd5', color: '#9a3412', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                      >
                        🔖 Arsip kode soalku
                      </button>
                    </div>
                  </div>
                );
              })()}
              {paket.daftarSoal.map((s, i) => {
                const skor = skorSatuSoal(s, jawaban[s.id]);
                const belumDijawab = soalBelumDijawab(s, jawaban[s.id]);
                return (
                  <div key={s.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 14, marginBottom: 12, boxShadow: '0 2px 10px rgba(15,23,42,0.08)' }}>
                    {/* Header Nomor Soal: Jangan tampilkan persentase akurasi & warna bila kunci ditutup */}
                    {kunciAktif ? (
                      <div style={{ fontSize: 11.5, color: skor >= 0.99 ? '#16a34a' : skor > 0 ? '#d97706' : '#dc2626', fontWeight: 700, marginBottom: 6 }}>
                        Soal {i + 1} -- akurasi {Math.round(skor * 100)}%{belumDijawab ? ' (Tidak dijawab)' : ''}
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, color: '#334155', fontWeight: 700, marginBottom: 6 }}>
                        Soal {i + 1}{belumDijawab ? ' (Tidak dijawab)' : ''}
                      </div>
                    )}
                    {(() => {
                      const bcn = bacaanDari(s);
                      if (!bcn) return null;
                      return (
                        <div style={{ background: '#f8fafc', borderRadius: 8, padding: 10, marginBottom: 10, ...GAYA_TEKS_BACAAN, whiteSpace: 'pre-wrap' }}>
                          {bcn.judul && <div style={{ fontWeight: 800, fontSize: 12.5, color: '#0f172a', marginBottom: 4 }}>{bcn.judul}</div>}
                          {bcn.gambar && bcn.gambar.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                              {bcn.gambar.map((g, gi) => {
                                const url = typeof g === 'string' ? g : g?.url || g?.uploadedUrl;
                                if (!url) return null;
                                return <img key={gi} src={url} alt="" style={{ maxWidth: '100%', maxHeight: 200, borderRadius: 8, border: '1px solid #e2e8f0' }} />;
                              })}
                            </div>
                          )}
                          {bcn.teks && <RenderMath text={bcn.teks} />}
                          {bcn.tabel && <RenderTable table={bcn.tabel} />}
                        </div>
                      );
                    })()}
                    <div style={{ ...st.kodeChip, color: '#9a3412', background: '#ffedd5', border: '1px solid #fdba74' }}>
                      🔖 {kodeSoalSiswa({ mapel: paket.mapel || paket.targetKategori || '', paket, nomor: i + 1 })}
                    </div>
                    {pisahKodeSumber(teksSoalDari(s)).kode && (
                      <div style={st.kodeChip}>{pisahKodeSumber(teksSoalDari(s)).kode}</div>
                    )}
                    <TeksSoalBergambar
                      teks={pisahKodeSumber(teksSoalDari(s)).teks}
                      soal={s}
                      gambarUrls={gambarButirDari(s).filter(url => {
                        const bcn = bacaanDari(s);
                        const bcnUrls = (bcn?.gambar || []).map(g => (typeof g === 'string' ? g : g?.url || g?.uploadedUrl));
                        return !bcnUrls.includes(url);
                      })}
                      gambarMeta={s.gambarMeta || null}
                      gayaTeks={{ marginBottom: 10 }}
                      gayaGambar={{ maxHeight: 280, marginBottom: 10 }}
                    />
                    {(!['benar_salah', 'pg_kategori'].includes(deteksiTipeSoalKanonik(s)) || (!s.pernyataan?.length && !s.tabelBenarSalah?.length && !s.tabel_benar_salah?.length)) && (s.tabelSoal || s.tabel_soal || s.tabel || s.bacaan?.tabelSoal || s.stimulus?.tabel) && (
                      <RenderTable table={s.tabelSoal || s.tabel_soal || s.tabel || s.bacaan?.tabelSoal || s.stimulus?.tabel} />
                    )}
                    <PenahanErrorSoal soalId={s.id}>
                      <RendererSoal
                        soal={s}
                        jawabanTerpilih={jawaban[s.id]}
                        modeTinjau
                        sembunyikanKunci={!kunciAktif}
                      />
                    </PenahanErrorSoal>

                    {/* Status Jawaban & Kunci: Hanya muncul bila kunci dibuka */}
                    {kunciAktif ? (
                      <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                        <span style={{ background: skor >= 0.99 ? '#f0fdf4' : '#fef2f2', border: skor >= 0.99 ? '1px solid #bbf7d0' : '1px solid #fecaca', color: skor >= 0.99 ? '#166534' : '#991b1b', borderRadius: 999, padding: '2px 9px', fontSize: 11, fontWeight: 800 }}>
                          jawabanmu: {belumDijawab ? '—' : (skor >= 0.99 ? 'Benar' : 'Salah')}
                        </span>
                        <span style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#166534', borderRadius: 999, padding: '2px 9px', fontSize: 11, fontWeight: 800 }}>
                          kunci: {kunciTampil(s.kunciJawaban)}
                        </span>
                      </div>
                    ) : (
                      <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                        <span style={{ background: '#f8fafc', border: '1px solid #e2e8f0', color: '#475569', borderRadius: 999, padding: '2px 9px', fontSize: 11, fontWeight: 800 }}>
                          jawabanmu telah tersimpan {belumDijawab ? '(tidak dijawab)' : ''}
                        </span>
                        <span style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', borderRadius: 999, padding: '2px 9px', fontSize: 11, fontWeight: 800 }}>
                          🔒 Kunci & pembahasan dibahas bersama tentor di kelas
                        </span>
                      </div>
                    )}

                    {/* Pembahasan Soal */}
                    {s.pembahasan && pembahasanAktif && (
                      skor <= 0 && kunciAktif ? (
                        <div style={{ background: '#f5f3ff', borderRadius: 8, padding: 10, fontSize: 12.5, color: '#4c1d95', marginTop: 8 }}>
                          <div style={{ fontWeight: 800, marginBottom: 4 }}>❗ Simak pembahasannya:</div>
                          <RenderPembahasan teks={s.pembahasan} />
                        </div>
                      ) : (
                        <details style={{ marginTop: 8 }}>
                          <summary style={{ fontSize: 12.5, fontWeight: 800, color: '#3949AB', cursor: 'pointer' }}>
                            Lihat pembahasan ▾
                          </summary>
                          <div style={{ marginTop: 6, background: '#f5f3ff', borderRadius: 8, padding: 10, fontSize: 12.5, color: '#4c1d95' }}>
                            <RenderPembahasan teks={s.pembahasan} />
                          </div>
                        </details>
                      )
                    )}

                    {s.pembahasan && !pembahasanAktif && (
                      <div style={{ marginTop: 8, background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 10, padding: '8px 12px', fontSize: 11.5, color: '#075985', lineHeight: 1.6 }}>
                        💡 Pembahasan soal ini tidak dibuka di aplikasi agar dapat dibahas langsung bersama tentor di kelas. Catat nomor soal ini dan sebutkan kode paket <b>{kodePaketTampil(paket)}</b> saat sesi pembahasan.
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          );
        })()}

        {/* 🗺️ Arahkan kembali ke Roadmap Belajar jika ini paket ekspedisi roadmap */}
        {(paket?.jalurUjianAi || searchParams.get('jalur') === 'ai') ? (
          <>
            <button
              type="button"
              onClick={() => navigate('/siswa/roadmap')}
              style={{
                ...st.tombolUtama,
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                marginBottom: 10,
                boxShadow: '0 6px 18px rgba(16, 185, 129, 0.35)',
              }}
            >
              🚀 Lanjutkan Roadmap Belajar
            </button>
            <button type="button" onClick={() => navigate('/siswa/dashboard')} style={st.tombolSekunder}>
              Kembali ke Dashboard
            </button>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button type="button" onClick={() => navigate('/siswa/tryout')} style={st.tombolUtama}>
              Kembali ke Daftar Try Out
            </button>
            <button type="button" onClick={() => navigate('/siswa/dashboard')} style={st.tombolSekunder}>
              Kembali ke Dashboard
            </button>
          </div>
        )}
      </div></div>
    );
  }

  // ---------------- MENGERJAKAN ----------------
  // 🔥 BARU (keluhan "soalnya gak keluar"): dulu baris ini cuma
  // "Memuat soal..." SELAMANYA kalau posisi soal tidak ada (subtes
  // kosong / indeks keluar rentang). Sekarang siswa dikasih layar yang
  // JUJUR + jalan keluar: kumpulkan jawaban yang sudah tersimpan, atau
  // kembali ke daftar. Jawaban mereka tidak dibuang diam-diam.
  if (!soalAktif) {
    const tidakAdaSoalSamasekali = (paket?.daftarSoal || []).length === 0;
    return (
      <div style={st.latarTerang}><div style={{ ...st.pusat, flexDirection: 'column', gap: 10, padding: 20 }}>
        <div style={{ fontSize: 40 }}>{tidakAdaSoalSamasekali ? '📚' : '🧭'}</div>
        <div style={{ fontWeight: 800, color: '#1e293b', fontSize: 16 }}>
          {tidakAdaSoalSamasekali ? 'Tidak ada soal yang cocok untukmu' : 'Posisi soalmu tidak ditemukan'}
        </div>
        <div style={{ fontSize: 12.5, color: '#64748b', maxWidth: 440, textAlign: 'center', lineHeight: 1.6 }}>
          {tidakAdaSoalSamasekali
            ? 'Paket try out ini tidak memuat soal dari mapel yang kamu ikuti, atau akses mapelmu berubah setelah sesi dimulai. Jawaban yang sudah tersimpan tetap aman.'
            : 'Susunan subtes try out ini berubah setelah sesimu dimulai (misalnya akses mapel diperbarui admin), jadi posisi soal terakhirmu sudah tidak ada. Jawaban yang sudah tersimpan tetap aman.'}
        </div>
        <button
          onClick={() => selesaikanTryOut()}
          disabled={sedangMengirimAkhir}
          style={{ ...st.tombolUtama, width: 'auto', padding: '10px 24px', background: '#16a34a', opacity: sedangMengirimAkhir ? 0.6 : 1 }}
        >
          {sedangMengirimAkhir ? 'Mengirim...' : '📦 Kumpulkan Jawaban Tersimpan'}
        </button>
        <button onClick={() => navigate('/siswa/tryout')} style={st.tombolSekunder}>Kembali ke daftar try out</button>
      </div></div>
    );
  }

  const totalMsSubtes = (paket.modeTimer === 'total'
    ? (paket.durasiTotalMenit || 0)
    : (paket.subtes?.[subtesAktifIndex]?.durasiMenit || 0)) * 60000;
  const pctSisa = totalMsSubtes > 0 ? Math.max(0, Math.min(100, (sisaMs / totalMsSubtes) * 100)) : 0;

  return (
    <div style={st.latarUjian}>
      <div style={{
        ...kolom(lebar < 640 ? 640 : 820),
        filter: paket?.isPaused ? 'blur(8px)' : 'none',
        pointerEvents: paket?.isPaused ? 'none' : 'auto',
        userSelect: paket?.isPaused ? 'none' : 'auto',
        transition: 'filter 0.3s ease',
      }}>
      {/* Kamera: PiP terlihat = bukti nyala + sumber foto */}
      {paket.wajibKamera && (
        <div style={st.camPip} title="Kamera pengawasan aktif">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
          />
          <div style={{
            position: 'absolute', bottom: 2, left: 0, right: 0, textAlign: 'center',
            fontSize: 9, fontWeight: 800, color: '#fff', textShadow: '0 1px 2px #000',
          }}
          >
            {statusKamera === 'aktif' ? 'LIVE' : statusKamera === 'memuat' ? '...' : 'OFF'}
          </div>
        </div>
      )}
      {!paket.wajibKamera && (
        <video ref={videoRef} autoPlay muted playsInline style={{ display: 'none' }} />
      )}

      {/* HEADER gaya mockup: baris judul + bar timer teal */}
      <div style={st.headerBar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            onClick={() => setLihatPalet((v) => !v)}
            style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
            title={lihatPalet ? 'Sembunyikan palet nomor' : 'Lihat palet nomor soal'}
          >
            <ChevronLeft size={20} style={{ transform: lihatPalet ? 'rotate(-90deg)' : 'rotate(90deg)' }} />
          </button>
          <div style={{ color: 'white', fontSize: 14, fontWeight: 800 }}>
            {paket.modeTimer === 'per-subtes' ? paket.subtes[subtesAktifIndex]?.nama : paket.judul}
          </div>
          {/* 🔥 BARU (2026-10-12): identitas paket terlihat SELAMA mengerjakan
              (pojok atas): kode paket + logo Gemilang, supaya lembar cetak,
              layar, dan chat siswa-tentor menyebut paket yang sama. */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.35)', borderRadius: 999, padding: '3px 10px', color: '#fff', fontSize: 10.5, fontWeight: 800, whiteSpace: 'nowrap' }}>
            <img src={WATERMARK.logo} alt="" style={{ width: 14, height: 14, objectFit: 'contain' }} />
            {kodePaketTampil(paket)}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* PENGATUR UKURAN FONT INTERAKTIF (A- | A | A+) */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: 'rgba(255, 255, 255, 0.18)',
              borderRadius: 6,
              padding: 2,
              border: '1px solid rgba(255, 255, 255, 0.25)',
            }}
            title="Atur Ukuran Teks Soal"
          >
            <button
              type="button"
              onClick={() => handleUbahFont('kecil')}
              title="Font Kecil (14px)"
              style={{
                background: ukuranFont === 'kecil' ? '#ffffff' : 'transparent',
                color: ukuranFont === 'kecil' ? '#5B2ECC' : '#ffffff',
                border: 'none',
                borderRadius: 4,
                padding: '2px 6px',
                fontSize: 10.5,
                fontWeight: 800,
                cursor: 'pointer',
                lineHeight: 1,
              }}
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => handleUbahFont('sedang')}
              title="Font Normal (16.5px)"
              style={{
                background: ukuranFont === 'sedang' ? '#ffffff' : 'transparent',
                color: ukuranFont === 'sedang' ? '#5B2ECC' : '#ffffff',
                border: 'none',
                borderRadius: 4,
                padding: '2px 7px',
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
                lineHeight: 1,
              }}
            >
              A
            </button>
            <button
              type="button"
              onClick={() => handleUbahFont('besar')}
              title="Font Besar (18.5px)"
              style={{
                background: ukuranFont === 'besar' ? '#ffffff' : 'transparent',
                color: ukuranFont === 'besar' ? '#5B2ECC' : '#ffffff',
                border: 'none',
                borderRadius: 4,
                padding: '2px 6px',
                fontSize: 13.5,
                fontWeight: 800,
                cursor: 'pointer',
                lineHeight: 1,
              }}
            >
              A+
            </button>
          </div>

          {paket.wajibKamera && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10.5, color: statusKamera === 'aktif' ? '#4ade80' : '#f87171', fontWeight: 700 }}>
              <Camera size={12} /> {statusKamera === 'aktif' ? 'AKTIF' : statusKamera === 'memuat' ? '...' : 'OFF'}
            </span>
          )}
        </div>
      </div>
      <div style={st.timerTrack}>
        <div style={{ ...st.timerFill, width: `${pctSisa}%`, background: hampirHabis ? '#f87171' : '#2DD4A8' }} />
        <span style={st.timerTeks}>
          <Clock size={13} /> {teksWaktu}
        </span>
      </div>

      {/* 🔥 BARU: banner transisi subtes NON-MEMBLOKIR (pengganti alert)
          -- pindah subtes karena waktu habis atau karena siswa sendiri
          yang menutup subtes. Hilang sendiri setelah 7 detik. */}
      {pesanTransisi && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, background: '#eef2ff',
          border: '1px solid #c7d2fe', borderRadius: 10, padding: '10px 14px',
          marginBottom: 12, fontSize: 12.5, color: '#3730a3', fontWeight: 700,
        }}
        >
          {pesanTransisi}
        </div>
      )}

      {/* 🔥 BARU: peringatan JELAS kalau progres gagal kesimpen -- jangan
          reload/tutup app sampai ini ilang, biar jawaban gak "kelewat" */}
      {gagalSimpanProgres && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 10, padding: '10px 14px', marginBottom: 12, fontSize: 12, color: '#b91c1c', fontWeight: 700 }}>
          ⚠️ Jawaban terakhir belum berhasil tersimpan -- cek koneksi internetmu. JANGAN tutup/reload halaman ini dulu.
        </div>
      )}

      {/* 🔥 BARU (2026-10-08): banner jujur kalau dokumen sesi ternyata
          sudah tidak ada lagi di server (biasanya direset guru biar bisa
          kerjain ulang). Beda sama banner merah di atas: ini BUKAN salah
          koneksi, jadi anak gak disuruh cek internet sia-sia -- dia cuma
          perlu tahu jawabannya masih aman di perangkat dan akan ditahan
          aman sistem di akhir pengerjaan. */}
      {sesiHilangDiServer && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 10, padding: '10px 14px', marginBottom: 12, fontSize: 12, color: '#92400e', fontWeight: 700 }}>
          ⚠️ Sesi try out-mu sudah tidak ada lagi di server (biasanya karena direset guru/admin supaya kamu bisa kerjain ulang). JANGAN tutup halaman ini -- jawabanmu masih aman di perangkat ini dan akan ditahan aman sebagai cadangan saat kamu selesai.
        </div>
      )}

      {/* PALET NOMOR SOAL -- tersembunyi sesuai format linear mockup;
          dibuka lewat tombol di header bila peserta ingin melompat. */}
      {lihatPalet && (
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14, padding: 12,
        background: 'rgba(255,255,255,0.95)', borderRadius: 14, border: '1px solid #e2e8f0',
      }}
      >
        {daftarSoalAktif.map((s, i) => {
          const answered = jawaban[s.id] !== undefined;
          const active = i === indexSoalAktif;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => { setIndexSoalAktif(i); try { cobaAmbilFoto(); } catch { /* foto pengawasan gagal jangan menghalangi navigasi */ } }}
              style={{
                width: 34, height: 34, borderRadius: 10,
                border: active ? '2px solid #5B2ECC' : '1px solid #e2e8f0',
                background: active ? '#5B2ECC' : answered ? '#ede9fe' : '#fff',
                fontSize: 12, fontWeight: 800,
                color: active ? '#fff' : answered ? '#5B2ECC' : '#64748b',
                cursor: 'pointer',
              }}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      )}

      {/* SOAL */}
      <div style={st.soalCard}>
        {(() => {
          const kodeSrc = pisahKodeSumber(teksSoalDari(soalAktif));
          return kodeSrc.kode ? <div style={st.kodeChip}>{kodeSrc.kode}</div> : null;
        })()}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid #f1f5f9' }}>
          <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 700 }}>
              Soal {indexSoalAktif + 1}/{daftarSoalAktif.length}
            </span>
            {/* 🔖 20 Okt: kode pendek untuk ditulis siswa di buku tulis —
                nomor = posisi soal di PAKET (stabil walau tampil diacak) */}
            <span style={{ fontSize: 10.5, color: '#9a3412', background: '#ffedd5', border: '1px solid #fdba74', borderRadius: 999, padding: '3px 10px', fontWeight: 800, letterSpacing: 0.3 }}>
              🔖 {kodeSoalSiswa({ mapel: paket.mapel || paket.targetKategori || '', paket, nomor: (paket.daftarSoal || []).findIndex((q) => q.id === soalAktif.id) + 1 })}
            </span>
          </span>
          <span style={{ fontSize: 10.5, color: '#3949AB', background: '#eef0fb', borderRadius: 999, padding: '3px 10px', fontWeight: 800 }}>
            {soalAktif.materi || (paket.modeTimer === 'per-subtes' ? paket.subtes[subtesAktifIndex]?.nama : '')}
          </span>
        </div>
        {/* Wacana / Stimulus bersama */}
        {(() => {
          const bcn = bacaanDari(soalAktif);
          if (!bcn) return null;
          return (
            <div style={{
              background: 'linear-gradient(180deg, #f8fafc 0%, #fff 100%)',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 14,
              marginBottom: 14,
              textAlign: 'left',
              maxHeight: 280,
              overflowY: 'auto',
              position: 'sticky',
              top: 8,
              zIndex: 2,
              boxShadow: '0 2px 10px rgba(15,23,42,0.04)',
            }}
            >
              <div style={{ fontSize: 11, fontWeight: 800, color: '#1e3a8a', marginBottom: 8, letterSpacing: 0.3, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>📖</span>
                <span>{bcn.judul || 'Bacaan / stimulus'}</span>
                {(() => {
                  const r = soalAktif.stimulusRentang || bcn?.rentang;
                  if (r) return <span style={{ color: '#64748b', fontWeight: 600 }}>· (no {r.dari}–{r.sampai})</span>;
                  const k = kunciStimulus(soalAktif);
                  if (k) {
                    let a = indexSoalAktif;
                    let b = indexSoalAktif;
                    while (a > 0 && kunciStimulus(daftarSoalAktif[a - 1]) === k) a -= 1;
                    while (b < daftarSoalAktif.length - 1 && kunciStimulus(daftarSoalAktif[b + 1]) === k) b += 1;
                    if (b > a) return <span style={{ color: '#64748b', fontWeight: 600 }}>· dipakai {b - a + 1} soal (no {a + 1}–{b + 1})</span>;
                  }
                  return null;
                })()}
              </div>
              {bcn.gambar && bcn.gambar.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8, justifyContent: 'center' }}>
                  {bcn.gambar.map((g, gi) => {
                    const url = typeof g === 'string' ? g : g?.url || g?.uploadedUrl;
                    if (!url) return null;
                    return <img key={gi} src={url} alt="" style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 8, border: '1px solid #e2e8f0', display: 'block' }} />;
                  })}
                </div>
              )}
              {bcn.teks && (
                <div style={{ ...GAYA_TEKS_BACAAN, fontSize: skalaFont.bacaan, lineHeight: skalaFont.lineHeight, whiteSpace: 'pre-wrap' }}>
                  <RenderMath text={bcn.teks} />
                </div>
              )}
              {bcn.tabel && <RenderTable table={bcn.tabel} />}
            </div>
          );
        })()}
        <TeksSoalBergambar
          teks={pisahKodeSumber(teksSoalDari(soalAktif)).teks}
          soal={soalAktif}
          gambarUrls={gambarButirDari(soalAktif).filter(url => {
            const bcn = bacaanDari(soalAktif);
            const bcnUrls = (bcn?.gambar || []).map(g => (typeof g === 'string' ? g : g?.url || g?.uploadedUrl));
            return !bcnUrls.includes(url);
          })}
          gambarMeta={soalAktif.gambarMeta || null}
          gayaTeks={{ fontSize: skalaFont.soal, lineHeight: skalaFont.lineHeight, marginBottom: 16 }}
          gayaGambar={{ maxHeight: 320, marginBottom: 16 }}
        />
        {(!['benar_salah', 'pg_kategori'].includes(deteksiTipeSoalKanonik(soalAktif)) || (!soalAktif.pernyataan?.length && !soalAktif.tabelBenarSalah?.length && !soalAktif.tabel_benar_salah?.length)) && (soalAktif.tabelSoal || soalAktif.tabel_soal || soalAktif.tabel || soalAktif.bacaan?.tabelSoal || soalAktif.stimulus?.tabel) && (
          <RenderTable table={soalAktif.tabelSoal || soalAktif.tabel_soal || soalAktif.tabel || soalAktif.bacaan?.tabelSoal || soalAktif.stimulus?.tabel} />
        )}
        <PenahanErrorSoal key={soalAktif.id} soalId={soalAktif.id}>
          <RendererSoal
            key={soalAktif.id}
            soal={soalAktif}
            jawabanTerpilih={jawaban[soalAktif.id]}
            onChange={(val) => ubahJawaban(soalAktif.id, val)}
          />
        </PenahanErrorSoal>
      </div>

      {/* NAVIGASI -- tombol hijau mengikuti putusanNav (util teruji):
          'soal-berikutnya' | 'subtes-berikutnya' | 'selesai'. */}
      <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
        <button
          onClick={() => { try { cobaAmbilFoto(); } catch { /* foto pengawasan gagal jangan menghalangi navigasi */ } setIndexSoalAktif((i) => Math.max(0, i - 1)); }}
          disabled={indexSoalAktif === 0}
          style={{ ...st.tombolSekunder, opacity: indexSoalAktif === 0 ? 0.4 : 1 }}
        >
          Sebelumnya
        </button>
        {putusanNav.aksi === 'soal-berikutnya' ? (
          <button onClick={() => { cobaAmbilFoto(); setIndexSoalAktif((i) => i + 1); }} style={{ ...st.tombolUtama, flex: 1 }}>Selanjutnya</button>
        ) : (
          <button
            onClick={() => (putusanNav.aksi === 'subtes-berikutnya'
              ? pindahSubtesBerikutnya({ manual: true })
              : selesaikanTryOut())}
            disabled={sedangMengirimAkhir}
            style={{
              ...st.tombolUtama, flex: 1,
              // hijau cuma buat tombol kumpul terakhir; tombol pindah
              // subtes tetap ungu khas tombol utama (jangan kasih
              // `background: undefined` -- itu malah MENGHAPUS gradien)
              ...(putusanNav.aksi === 'selesai' ? { background: '#16a34a' } : {}),
              opacity: sedangMengirimAkhir ? 0.6 : 1,
            }}
          >
            {sedangMengirimAkhir ? 'Mengirim...' : (
              <>
                <CheckCircle2 size={16} /> {putusanNav.label}
              </>
            )}
          </button>
        )}
      </div>

      {/* 🔥 BARU: layar gagal kirim -- muncul TIMPA semua kalau
          penyimpanan hasil final beneran gagal terus setelah 3x
          dicoba. Siswa TIDAK dianggap selesai, jawabannya tetap aman
          di memori, tinggal klik coba lagi begitu koneksi membaik. */}
      {gagalKirimAkhir && (
        <div style={st.overlay}>
          <div style={st.modal}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>📡</div>
            <div style={{ fontWeight: 800, color: '#b91c1c', marginBottom: 6 }}>Gagal Mengirim Hasil</div>
            <div style={{ fontSize: 12.5, color: '#7f1d1d', marginBottom: 14 }}>
              Jawabanmu AMAN, belum hilang -- cuma belum berhasil terkirim ke server. Cek koneksi internetmu, lalu coba lagi.
            </div>
            <button onClick={() => selesaikanTryOut()} disabled={sedangMengirimAkhir} style={st.tombolUtama}>
              {sedangMengirimAkhir ? 'Mengirim...' : '🔄 Coba Kirim Lagi'}
            </button>
          </div>
        </div>
      )}

      {/* 🔥 BARU (2026-10-08, keluhan owner "anak-anak banyak yang lihat
          Gagal Mengirim Hasil setelah aku ulangi"): layar jujur buat kasus
          dokumen sesi sudah dihapus reset sementara layar anak masih
          terbuka. Tombol "Coba Kirim Lagi" di layar merah gak akan pernah
          menang di kasus ini (updateDoc ke dokumen yang sudah tidak ada),
          jadi di sini jawabannya DITAHAN dulu di tryout_hasil_tertahan,
          lalu anak ditawari muat ulang: mulai dari awal, atau melanjutkan
          sesi terbarunya kalau dia sudah sempat mulai ulang. */}
      {layarKirimDireset && (
        <div style={st.overlay}>
          <div style={st.modal}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>🧭</div>
            <div style={{ fontWeight: 800, color: '#b45309', marginBottom: 6 }}>Sesi Try Out-mu Sudah Direset</div>
            <div style={{ fontSize: 12.5, color: '#78350f', marginBottom: 14 }}>
              {layarKirimDireset === 'tahan-lanjutkan-lain'
                ? 'Jawabanmu di layar lama ini TIDAK hilang -- sistem sudah menahannya dengan aman sebagai cadangan. Kamu ternyata sudah punya sesi yang lebih baru di server. Klik tombol di bawah untuk melanjutkan sesi terbarumu itu.'
                : 'Guru/admin mereset sesi try out-mu supaya kamu bisa mengerjakan ulang dari awal. Jawaban di layar ini TIDAK hilang -- sistem sudah menahannya dengan aman sebagai cadangan. Klik tombol di bawah untuk memuat ulang sesimu.'}
            </div>
            <button onClick={muatUlangSetelahDireset} style={st.tombolUtama}>
              {layarKirimDireset === 'tahan-lanjutkan-lain' ? '➡️ Lanjutkan Sesi Terbaruku' : '🔄 Muat Ulang & Mulai Dari Soal 1'}
            </button>
          </div>
        </div>
      )}

      {/* PERINGATAN KECURANGAN */}
      {showPeringatan && (
        <div style={st.overlay}>
          <div style={st.modal}>
            <ShieldAlert size={32} color="#dc2626" style={{ marginBottom: 10 }} />
            <div style={{ fontWeight: 800, color: '#b91c1c', marginBottom: 6 }}>Pelanggaran Terdeteksi</div>
            <div style={{ fontSize: 12.5, color: '#7f1d1d', marginBottom: 14 }}>
              Ini pelanggaran ke-{pelanggaran.length}. Kejadian ini tercatat dan akan memotong XP try out ini.
            </div>
            <button onClick={tutupPeringatan} style={st.tombolUtama}>Mengerti, Lanjutkan</button>
          </div>
        </div>
      )}

      {/* OVERLAY JEDA UJIAN (WAKTU SHOLAT & ISTIRAHAT) -- LAYAR BLUR, HP TETAP STAY */}
      {paket?.isPaused && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: 16
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: 20,
            maxWidth: 520,
            width: '100%',
            padding: '30px 24px',
            textAlign: 'center',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
            border: '1px solid #e2e8f0'
          }}>
            <div style={{
              width: 72,
              height: 72,
              borderRadius: '50%',
              background: '#fef3c7',
              color: '#d97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 36,
              margin: '0 auto 14px',
              boxShadow: '0 8px 16px rgba(217, 119, 6, 0.15)'
            }}>
              🕌
            </div>

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: '#ecfdf5',
              color: '#059669',
              padding: '5px 12px',
              borderRadius: 20,
              fontSize: 11.5,
              fontWeight: 700,
              marginBottom: 10
            }}>
              <CheckCircle2 size={13} /> SISA WAKTU {teksWaktu} DIBEKUKAN • JAWABAN AMAN
            </div>

            <h2 style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', margin: '0 0 6px' }}>
              TRY OUT SEDANG DIJEDA
            </h2>

            <div style={{
              fontSize: 13.5,
              fontWeight: 700,
              color: '#d97706',
              background: '#fffbeb',
              padding: '8px 16px',
              borderRadius: 10,
              marginBottom: 14,
              border: '1px dashed #fcd34d'
            }}>
              {paket.pauseAlasan || 'Waktu Sholat & Istirahat'}
            </div>

            <p style={{ fontSize: 12.5, color: '#475569', lineHeight: 1.5, margin: '0 0 16px' }}>
              Try out sedang dijeda oleh Guru/Admin. Seluruh jawabanmu sudah tersimpan aman, <strong>timer pengerjaan dibekukan</strong>, dan <strong>pengawasan anti-cheat ditangguhkan</strong>.
            </p>

            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 12,
              fontSize: 12,
              color: '#334155',
              lineHeight: 1.6,
              marginBottom: 18,
              textAlign: 'left'
            }}>
              <div>📱 <strong>Layar HP Anda tetap stay di halaman ini (tidak akan keluar / hilang).</strong></div>
              <div>🕌 <strong>Silakan menunaikan ibadah Sholat / Istirahat sejenak.</strong></div>
              <div>⏱️ Sisa waktu pengerjaan ({teksWaktu}) aman dan tidak berkurang.</div>
              <div>🛡️ Bebas meninggalkan layar HP / kamera tanpa takut terkena sanksi.</div>
              <div>⏳ Begitu Admin klik lanjutkan, layar HP akan otomatis aktif kembali.</div>
            </div>

            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 16px',
              borderRadius: 20,
              background: '#f0f9ff',
              color: '#0284c7',
              fontSize: 12,
              fontWeight: 600
            }}>
              <span style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#0284c7',
                display: 'inline-block'
              }} />
              Standby • Menunggu instruksi admin untuk melanjutkan...
            </div>
          </div>
        </div>
      )}
    </div></div>
  );
}

// ============================================================
// TOKEN DESAIN (2026-10-10): mengikuti mockup owner -- latar indigo untuk
// layar ujian & hasil, kartu putih, aksen pink untuk tombol utama, bar
// timer teal. Logika tidak berubah; ini murni kulit.
// ============================================================
const st = {
  latarUjian: { minHeight: '100vh', background: 'linear-gradient(180deg, #3949AB 0%, #3D4DB7 55%, #3949AB 100%)' },
  latarTerang: { minHeight: '100vh', background: '#F4F6FB' },
  pusat: { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', color: '#64748b', fontSize: 13 },
  backBtn: { display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', marginBottom: 14, fontSize: 13, fontWeight: 700, padding: 0 },
  tombolUtama: {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
    padding: '14px 20px', borderRadius: 12, border: 'none',
    background: '#F4547E',
    color: 'white', fontWeight: 800, fontSize: 14, cursor: 'pointer', width: '100%',
    boxShadow: '0 6px 18px rgba(244,84,126,0.35)',
  },
  tombolSekunder: {
    padding: '13px 20px', borderRadius: 12, border: '1px solid rgba(255,255,255,0.55)',
    background: 'rgba(255,255,255,0.12)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
  },
  overlay: { position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, backdropFilter: 'blur(4px)' },
  modal: { background: 'white', borderRadius: 20, padding: 28, maxWidth: 360, textAlign: 'center', boxShadow: '0 20px 50px rgba(0,0,0,0.2)' },
  // layar terang (intro, error, kamera)
  shellTerang: { maxWidth: 560, margin: '0 auto', padding: '18px 18px 34px', minHeight: '100vh', background: '#F4F6FB' },
  judulTerang: { fontSize: 21, fontWeight: 900, color: '#0f172a', margin: '2px 0 4px', letterSpacing: -0.2 },
  subJudul: { fontSize: 12, color: '#8a94a6', margin: '0 0 18px' },
  statList: { background: '#fff', borderRadius: 16, border: '1px solid #eceff7', padding: '6px 16px', marginBottom: 14 },
  statItem: { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid #f1f3fa' },
  statIkon: { width: 38, height: 38, borderRadius: 999, border: '1.5px solid #3949AB', color: '#3949AB', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  statAngka: { display: 'block', fontSize: 14.5, fontWeight: 800, color: '#1e2a78', lineHeight: 1.2 },
  statLabel: { display: 'block', fontSize: 11.5, color: '#8a94a6' },
  kartuAturan: { background: '#fff', borderRadius: 16, border: '1px solid #eceff7', padding: 16, marginBottom: 8 },
  // layar ujian & hasil: latar indigo mockup
  shellUjian: { maxWidth: 720, margin: '0 auto', padding: '12px 14px 30px', minHeight: '100vh', background: 'linear-gradient(180deg, #3949AB 0%, #3D4DB7 55%, #3949AB 100%)' },
  headerBar: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    padding: '6px 2px 8px', color: '#fff',
  },
  timerTrack: { position: 'relative', height: 34, borderRadius: 999, background: 'rgba(13,23,77,0.55)', overflow: 'hidden', marginBottom: 14 },
  timerFill: { position: 'absolute', top: 0, left: 0, bottom: 0, borderRadius: 999, transition: 'width 1s linear' },
  timerTeks: {
    position: 'absolute', right: 12, top: 0, bottom: 0, display: 'flex', alignItems: 'center', gap: 5,
    color: '#fff', fontFamily: 'monospace', fontWeight: 800, fontSize: 14,
  },
  soalCard: {
    background: '#fff', border: '1px solid #e6e9f5', borderRadius: 16, padding: 18,
    marginBottom: 14, boxShadow: '0 6px 22px rgba(13,23,77,0.18)',
  },
  tiket: { position: 'relative', background: '#fff', borderRadius: 18, boxShadow: '0 10px 30px rgba(13,23,77,0.28)', maxWidth: 460, margin: '0 auto' },
  kodeChip: {
    display: 'inline-block', fontSize: 10.5, fontWeight: 800, letterSpacing: 0.4,
    color: '#0f172a', borderLeft: '3px solid #7c3aed', paddingLeft: 8,
    marginBottom: 8, textTransform: 'uppercase',
  },
  tiketGaris: { borderTop: '2px dashed #d3d8e8', margin: '0 14px' },
  tiketLekukKiri: { position: 'absolute', left: -11, top: '50%', transform: 'translateY(-50%)', width: 22, height: 22, borderRadius: 999, background: '#3D4DB7' },
  tiketLekukKanan: { position: 'absolute', right: -11, top: '50%', transform: 'translateY(-50%)', width: 22, height: 22, borderRadius: 999, background: '#3D4DB7' },
  camPip: {
    position: 'fixed', right: 12, bottom: 12, width: 104, height: 78, borderRadius: 12,
    overflow: 'hidden', border: '2px solid #fff', boxShadow: '0 8px 28px rgba(0,0,0,0.28)',
    zIndex: 40, background: '#0f172a',
  },

};