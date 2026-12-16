// src/pages/admin/bank-soal/HasilTryOutAdminPage.jsx
// ============================================================
// HASIL TRY OUT (Admin) -- lihat siapa sudah/belum mengerjakan try
// out yang diterbitkan lewat TerbitkanTryOutPage.jsx, skor, dan
// RANGKING otomatis (diurut dari skor tertinggi). Sumber data:
// koleksi "tryout_sesi" (baru, punya sistem try out sendiri -- BUKAN
// "jawaban_kuis" yang dipakai sistem Kuis guru/StudentQuizView.jsx).
// ============================================================

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '../../../firebase';
import { onSnapshot, collection, getDocs, query, where, doc, getDoc, updateDoc, serverTimestamp, addDoc } from 'firebase/firestore';
import { createPortal } from 'react-dom';
import { saringPaketTerbit } from '../../../utils/statusTryOutPaket';
import { cocokkanTargetPaket } from '../../../utils/cocokkanTargetPaket';
import { hitungSkalaSesi } from '../../../utils/hitungSkalaSesi';
import {
  ArrowLeft, Trophy, Loader2, CheckCircle2, Clock, XCircle, ShieldAlert, RotateCcw, Ticket,
  Download, FileText, FileSpreadsheet, Pause, Play,
} from 'lucide-react';
import { unduhRekapHasilTryOutPdf, unduhRaporIndividuTryOutPdf, unduhRekapHasilTryOutCsv } from '../../../utils/laporanTryOutPdf';
import { hitungTotalSkor, skorSatuSoal, soalBelumDijawab, pilihSoalDinilai } from '../../../utils/skorSoalTryOut';
import { terapkanPotonganXP, LABEL_PELANGGARAN } from '../../../utils/potonganXPTryOut';
import { validasiNilaiSusulan, bangunSesiSusulan, SUMBER_NILAI_SUSULAN } from '../../../utils/catatNilaiSusulan';
import { tambahXpMingguan } from '../../../utils/mingguIni';
// 🔥 BARU (2026-10-08): urutan reset sesi (tarik XP -> hapus sesi ->
// izin nembus deadline) tinggal SATU kali di layanan ini, dipakai juga
// halaman Terbitkan Try Out.
import { resetSesiTryOut } from '../../../services/resetSesiTryOut.js';
// 🔥 BARU (2026-10-08, keluhan owner "anak-anak banyak yang lihat Gagal
// Mengirim Hasil setelah aku ulangi"): reset menghapus dokumen sesi,
// jadi kalau layarnya masih terbuka jawaban akhirnya DITAHAN di koleksi
// tryout_hasil_tertahan. Panel di halaman ini membuatnya TERLIHAT biar
// gak ada data anak yang "hilang tanpa jejak".
import { pilihSesiUtama, peringatanSesiBerjalan } from '../../../utils/pulihKirimHasilTryOut.js';
import RendererPgSederhana from '../../student/tryout/RendererPgSederhana';
import RendererPgKompleks from '../../student/tryout/RendererPgKompleks';
import RendererBenarSalah from '../../student/tryout/RendererBenarSalah';
import RendererIsianSingkat from '../../student/tryout/RendererIsianSingkat';
// 🔥 BARU (esai 2026-10-04): lihat jawaban esai siswa (teks + foto) dan
// beri nilai manual 0-100 per soal; nilai masuk total & XP siswa.
import RendererEsai from '../../student/tryout/RendererEsai';
import { isSoalEsai, poinEsai, SKALA_NILAI_ESAI, deteksiTipeSoalKanonik } from '../../../utils/skorSoalTryOut';
import { catatAudit, KATEGORI, aktorSaatIni } from '../../../utils/auditLog';
import RenderMath from '../../../components/RenderMath';
import RenderTable from '../../../components/RenderTable';
import TeksSoalBergambar from '../../../components/TeksSoalBergambar';

function RendererSoalAdmin(props) {
  const tipe = deteksiTipeSoalKanonik(props.soal);
  if (tipe === 'pg_kompleks') return <RendererPgKompleks {...props} />;
  if (tipe === 'benar_salah' || tipe === 'pg_kategori') return <RendererBenarSalah {...props} />;
  if (tipe === 'isian_singkat' || tipe === 'numerik') return <RendererIsianSingkat {...props} />;
  if (tipe === 'esai' || tipe === 'uraian') return <RendererEsai {...props} />;
  return <RendererPgSederhana {...props} />;
}

export default function HasilTryOutAdminPage() {
  const navigate = useNavigate();

  const [loadingPaket, setLoadingPaket] = useState(true);
  const [daftarPaket, setDaftarPaket] = useState([]);
  const [paketTerpilih, setPaketTerpilih] = useState(null);

  const [loadingHasil, setLoadingHasil] = useState(false);
  const [baris, setBaris] = useState([]); // { student, sesi|null }
  // 🔥 BARU (2026-10-08): jawaban yang DITAHAN sistem karena sesi anak
  // direset saat layarnya masih terbuka (lihat utils/pulihKirimHasilTryOut.js).
  // Dideklarasikan di SINI (sebelum bukaHasil) karena rule React Compiler
  // melarang state dipakai lebih dulu dari deklarasinya.
  const [daftarTertahan, setDaftarTertahan] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'tryout_paket'));
        // 🔥 2026-10-08 (Fase 2): usulan tentor yang belum disetujui tidak
        // punya hasil dan tidak boleh memenuhkan daftar ini. Antreannya ada
        // di halaman Persetujuan Try Out.
        const list = saringPaketTerbit(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setDaftarPaket(list);
      } catch (e) {
        console.error('Gagal ambil daftar try out:', e);
      }
      setLoadingPaket(false);
    })();
  }, []);

  const bukaHasil = useCallback(async (paket) => {
    setPaketTerpilih(paket);
    setLoadingHasil(true);
    setBaris([]);
    setDaftarTertahan([]);
    try {
      // Ambil target siswa (yang MEMANG jadi sasaran paket ini), biar
      // yang "belum mengerjakan" juga ikut kelihatan -- bukan cuma yang
      // udah punya sesi doang.
      const snapSiswa = await getDocs(collection(db, 'students'));
      const semuaSiswa = snapSiswa.docs.map((d) => ({ id: d.id, ...d.data() }));
      // 🔥 2026-10-26 (bug paket AI kosong): SATU pintu pencocokan target
      // yang toleran ('9' == '9 SMP'). Perbandingan persis di sini membuat
      // paket bertarget kelas telanjang TIDAK punya peserta sama sekali di
      // mata admin, walau siswa melihat & mengerjakan paketnya.
      const targetSiswa = semuaSiswa.filter((s) => cocokkanTargetPaket(paket, s).cocok && !s.isBlocked);

      const snapSesi = await getDocs(query(collection(db, 'tryout_sesi'), where('paketId', '==', paket.id)));
      // 🔥 BARU (2026-10-08): dulu baris per anak selalu pakai dokumen
      // pertama yang ketemu -- kalau suatu saat ada dua dokumen sesi
      // (lama 'selesai' + ulang 'berjalan'), yang tampil bisa sesi lama
      // dan anak kelihatan "sudah selesai" padahal sedang mengerjakan
      // ulang. Sekarang pilihan diserahkan ke util murni pilihSesiUtama
      // (status 'berjalan' menang, lalu yang mulai paling baru).
      const kumpulanPerStudent = {};
      snapSesi.forEach((d) => {
        const dataSesi = { id: d.id, ...d.data() };
        if (!kumpulanPerStudent[dataSesi.studentId]) kumpulanPerStudent[dataSesi.studentId] = [];
        kumpulanPerStudent[dataSesi.studentId].push(dataSesi);
      });
      const sesiPerStudent = {};
      Object.keys(kumpulanPerStudent).forEach((kunci) => {
        sesiPerStudent[kunci] = pilihSesiUtama(kumpulanPerStudent[kunci]);
      });

      // 🔥 BARU (2026-10-08): muat jawaban TERTAHAN (sesi direset saat
      // layar anak masih terbuka) biar gak ada data anak yang hilang
      // tanpa jejak -- ditampilkan di panel kuning bawah.
      try {
        const snapTertahan = await getDocs(query(collection(db, 'tryout_hasil_tertahan'), where('paketId', '==', paket.id)));
        const tertahan = snapTertahan.docs.map((d) => ({ id: d.id, ...d.data() }));
        tertahan.sort((a, b) => String(b.waktuTahan || '').localeCompare(String(a.waktuTahan || '')));
        setDaftarTertahan(tertahan);
      } catch (eTertahan) {
        console.warn('Gagal memuat jawaban tertahan:', eTertahan);
      }

      const hasil = targetSiswa.map((s) => ({
        student: s,
        sesi: sesiPerStudent[s.studentId || s.id] || null,
      }));

      // 🔒 RANGKING: yang SELESAI diurutkan dari skor tertinggi. Yang
      // masih "berjalan" atau "belum mulai" ditaruh di bawah (gak ikut
      // rangking sampai beneran selesai -- adil, jangan sampai yang
      // belum kelar malah keitung).
      hasil.sort((a, b) => {
        const skorA = a.sesi?.status === 'selesai' ? (a.sesi.totalSkorPersen ?? -1) : -2;
        const skorB = b.sesi?.status === 'selesai' ? (b.sesi.totalSkorPersen ?? -1) : -2;
        return skorB - skorA;
      });

      setBaris(hasil);
    } catch (e) {
      console.error('Gagal ambil hasil try out:', e);
      alert('Gagal mengambil hasil: ' + e.message);
    }
    setLoadingHasil(false);
  }, []);

  // 🔥 BARU: modal galeri foto pengawasan -- fotonya SUDAH kesimpen
  // sejak awal (lewat useDeteksiKecuranganTryOut.js -> Supabase), tapi
  // sebelumnya belum ada tempat buat admin BENERAN lihat isinya, cuma
  // angka jumlahnya doang. Ini nyambungin ke data yang udah ada.
  const [siswaFotoDibuka, setSiswaFotoDibuka] = useState(null); // { nama, foto: [] }
  // 🔥 BARU: detail jawaban siswa -- biar admin bisa lihat PERSIS apa
  // yang dijawab siswa (termasuk mana yang beneran skip vs salah
  // pilih), TANPA perlu pinjam akun/login sebagai siswa itu.
  const [siswaDetailDibuka, setSiswaDetailDibuka] = useState(null); // item baris (student + sesi)

  const jumlahSelesai = baris.filter((b) => b.sesi?.status === 'selesai').length;
  const jumlahBerjalan = baris.filter((b) => b.sesi?.status === 'berjalan').length;

  // 🔥 BARU: "Hitung Ulang" -- buat siswa yang KETERLANJUR dirugikan
  // bug skoring lama (mis. jawaban benar tapi disalahkan sistem gara-
  // gara format kunci jawaban yang belum toleran), admin bisa hitung
  // ulang skornya PAKAI LOGIKA YANG SUDAH DIBENERIN, tanpa siswa itu
  // harus ngerjain ulang dari nol. Jawaban yang udah tersimpan (di
  // tryout_sesi.jawaban) TETAP DIPAKAI -- cuma cara MENILAINYA yang
  // diulang pakai kode yang sudah benar.
  const [sedangHitungUlang, setSedangHitungUlang] = useState(null); // studentId yang lagi diproses

  // 🔥 BARU: "Izinkan Ulang" -- buat siswa yang KOMPLAIN hasilnya gak
  // masuk akal (mis. semua 0% padahal dia yakin udah jawab -- bisa
  // jadi progresnya gagal tersimpan gara-gara koneksi putus-putus pas
  // ngerjain). Ini: (1) HAPUS sesi lamanya yang bermasalah, (2) kasih
  // "izin ulang khusus" yang nembus deadline paket (walau deadline-nya
  // udah lewat), TAPI cuma buat siswa ini doang -- siswa lain yang
  // udah selesai sesuai jadwal TETAP gak kesenggol, tetap adil.
  // 🔥 BARU: "Izinkan Ulang" -- buat siswa yang KOMPLAIN hasilnya gak
  // masuk akal (mis. semua "Tidak dijawab" padahal dia yakin udah
  // jawab -- kemungkinan besar progresnya gagal kesimpen gara-gara
  // koneksi putus-putus pas ngerjain, apalagi kalau try out dikerjain
  // serentak rame-rame). Fungsi ini melakukan SEMUA yang perlu
  // sekaligus, biar gak ada langkah yang kelewat:
  //   1. Tarik balik XP dari hasil lama (biar gak dobel pas dia
  //      ngerjain ulang nanti dan dapat XP baru lagi)
  //   2. Hapus dokumen sesi lamanya PERMANEN
  //   3. Kasih "izin ulang khusus" yang NEMBUS deadline paket -- PENTING
  //      terutama kalau deadline try out ini UDAH LEWAT, karena tanpa
  //      ini, begitu sesi lamanya dihapus, TryOutView.jsx tetap akan
  //      nolak dia mulai lagi (dianggap "lewat deadline"). Izin ini
  //      CUMA berlaku buat siswa ini -- siswa lain yang udah selesai
  //      sesuai jadwal asli TIDAK ikut kesenggol / TIDAK dibukakan
  //      deadline-nya, tetap adil.
  const [sedangIzinkanUlang, setSedangIzinkanUlang] = useState(null);
  // 🎟️ NILAI SUSULAN OFFLINE (owner 14 Okt 2026): pengganti tombol Susulan
  // di Riwayat Paket yang DIHAPUS karena menggandakan paket. Siswa tertinggal
  // menerima naskah PDF; admin mencatat nilai kertasnya di sini supaya masuk
  // riwayat, analitik, dan XP seperti peserta online — berpenanda jujur.
  const [susulanBuka, setSusulanBuka] = useState(false);
  const [susulanSiswa, setSusulanSiswa] = useState('');
  const [susulanSkor, setSusulanSkor] = useState('');
  const [izinPerSiswa, setIzinPerSiswa] = useState({});

  // 🔥 2026-10-26 (konek admin): baca izin susulan otomatis akibat absensi
  // Izin/Sakit supaya admin melihat dari mana akses siswa datang.
  useEffect(() => {
    if (!paketTerpilih?.id) { setIzinPerSiswa({}); return undefined; }
    const un = onSnapshot(query(collection(db, 'tryout_izin_ulang'), where('paketId', '==', paketTerpilih.id)), (snap) => {
      const map = {};
      snap.docs.forEach((d) => { map[d.data().studentId] = { id: d.id, ...d.data() }; });
      setIzinPerSiswa(map);
    });
    return () => un();
  }, [paketTerpilih]);
  const [susulanCatatan, setSusulanCatatan] = useState('');
  const [busySusulan, setBusySusulan] = useState(false);
  const [pesanSusulan, setPesanSusulan] = useState('');

  const izinkanUlangSatuSiswa = useCallback(async (item) => {
    if (!item.sesi) return;
    const studentId = item.student.studentId || item.student.id;
    const konfirmasi = window.prompt(
      `Ketik ulang nama PERSIS "${item.student.nama}" buat izinkan dia ngerjain ULANG dari NOL:\n\n` +
      `- Hasil lama (akurasi ${item.sesi.totalSkorPersen}%, ${item.sesi.xpFinal || 0} XP) akan DIHAPUS PERMANEN.\n` +
      `- XP yang sempat masuk dari sesi lama akan ditarik balik (biar gak dobel).\n` +
      `- Dia akan bisa mulai lagi dari nol selama 3 jam ke depan, WALAU deadline try out ini udah lewat -- ` +
      `siswa lain TIDAK ikut kesenggol/TIDAK dibukakan deadline-nya.` +
      // 🔥 BARU (2026-10-08): kalau sesinya masih 'berjalan', kemungkinan
      // layar anak masih terbuka -- admin wajib tahu akibatnya sebelum
      // mengetik nama (lihat utils/pulihKirimHasilTryOut.js).
      (item.sesi?.status === 'berjalan' ? `\n\n${peringatanSesiBerjalan(1)}` : '')
    );
    if (konfirmasi !== item.student.nama) {
      if (konfirmasi !== null) alert('Nama yang diketik tidak cocok persis -- dibatalkan.');
      return;
    }

    setSedangIzinkanUlang(studentId);
    try {
      // 🔥 BARU (2026-10-08): urutan kritis (tarik XP secukupnya ->
      // hapus sesi PERMANEN -> kasih izin nembus deadline 3 jam) kini
      // tinggal SATU kali di services/resetSesiTryOut.js -- dipakai
      // juga oleh tombol reset di halaman Terbitkan Try Out, biar gak
      // ada dua versi urutan yang pelan-pelan berbeda.
      const { xpDikembalikan, izinSampai } = await resetSesiTryOut({
        paketId: paketTerpilih.id,
        sesiId: item.sesi.id,
        studentId,
        xpFinal: item.sesi.xpFinal || 0,
      });

      setBaris((prev) => prev.map((b) => (
        b.student.id === item.student.id ? { ...b, sesi: null, izinUlang: { waktuBerlakuSampai: izinSampai } } : b
      )));
      alert(`${item.student.nama} sekarang bisa mulai ulang try out ini dari nol (XP lama ${xpDikembalikan} sudah ditarik balik biar gak dobel), sampai ${new Date(izinSampai).toLocaleString('id-ID')}.`);
    } catch (e) {
      console.error('Gagal izinkan ulang:', e);
      alert('Gagal memproses: ' + e.message);
    }
    setSedangIzinkanUlang(null);
  }, [paketTerpilih]);

  // 🔥 BARU: simpan nilai manual satu soal esai, lalu hitung ulang total
  // skor & XP siswa dengan pola YANG SAMA seperti hitungUlangSatuSiswa
  // (selisih XP saja, supaya XP aktivitas lain tidak tertimpa).
  const simpanNilaiEsai = useCallback(async (item, soal, poinInput) => {
    const poin = Number(poinInput);
    if (!Number.isFinite(poin) || poin < 0 || poin > SKALA_NILAI_ESAI) {
      alert(`Nilai harus angka 0-${SKALA_NILAI_ESAI}.`);
      return;
    }
    const aktor = aktorSaatIni();
    const entri = { poin, penilai: aktor.aktorNama || aktor.aktor, pada: new Date().toISOString() };
    const nilaiEsaiBaru = { ...(item.sesi.nilaiEsai || {}), [soal.id]: entri };
    try {
      const { totalSkor, totalSkorPersen } = hitungTotalSkor(
        pilihSoalDinilai(paketTerpilih.daftarSoal, item.sesi), item.sesi.jawaban || {}, nilaiEsaiBaru,
      );
      const xpMentahBaru = Math.round(totalSkor * 10);
      const { xpFinal: xpFinalBaru } = terapkanPotonganXP(xpMentahBaru, item.sesi.pelanggaran || []);
      const selisihXp = xpFinalBaru - (item.sesi.xpFinal || 0);

      await updateDoc(doc(db, 'tryout_sesi', item.sesi.id), {
        [`nilaiEsai.${soal.id}`]: entri,
        totalSkor, totalSkorPersen,
        xpMentah: xpMentahBaru, xpFinal: xpFinalBaru,
        esaiDinilaiPada: serverTimestamp(),
      });

      if (selisihXp !== 0) {
        const studentId = item.student.studentId || item.student.id;
        const progRef = doc(db, 'siswa_progress', studentId);
        const snapProg = await getDoc(progRef);
        const existing = snapProg.exists() ? snapProg.data() : {};
        const { xpMingguIni, xpMingguIniKunci } = tambahXpMingguan(existing.xpMingguIni, existing.xpMingguIniKunci, selisihXp);
        await updateDoc(progRef, {
          xp: Math.max(0, (existing.xp || 0) + selisihXp),
          xpMingguIni: Math.max(0, xpMingguIni),
          xpMingguIniKunci,
          updatedAt: serverTimestamp(),
        });
      }

      catatAudit('tryout.esai.nilai', {
        kategori: KATEGORI.AKADEMIK ?? KATEGORI.LAINNYA,
        target: `Esai ${soal.id} • ${item.student.nama}`,
        detail: { poin, paket: paketTerpilih.nama || paketTerpilih.id, totalBaru: totalSkorPersen },
      });

      setBaris((prev) => prev.map((b) => (
        b.student.id === item.student.id
          ? { ...b, sesi: { ...b.sesi, nilaiEsai: nilaiEsaiBaru, totalSkor, totalSkorPersen, xpMentah: xpMentahBaru, xpFinal: xpFinalBaru } }
          : b
      )));
      setSiswaDetailDibuka((prev) => (prev && prev.student.id === item.student.id
        ? { ...prev, sesi: { ...prev.sesi, nilaiEsai: nilaiEsaiBaru, totalSkor, totalSkorPersen, xpMentah: xpMentahBaru, xpFinal: xpFinalBaru } }
        : prev));
      alert(`✅ Nilai esai tersimpan: ${poin}/${SKALA_NILAI_ESAI}. Total ${item.student.nama} sekarang ${totalSkorPersen}% (${xpFinalBaru} XP).`);
    } catch (e) {
      console.error('Gagal menyimpan nilai esai:', e);
      alert(`Gagal menyimpan nilai: ${e?.message || e}`);
    }
  }, [paketTerpilih]);

  const hitungUlangSatuSiswa = useCallback(async (item) => {
    if (!paketTerpilih || !item.sesi || item.sesi.status !== 'selesai') return;
    setSedangHitungUlang(item.student.studentId || item.student.id);
    try {
      const { totalSkor, totalSkorPersen } = hitungTotalSkor(
        pilihSoalDinilai(paketTerpilih.daftarSoal, item.sesi), item.sesi.jawaban || {}, item.sesi.nilaiEsai || null,
      );
      const xpMentahBaru = Math.round(totalSkor * 10); // XP_PER_SOAL, konsisten sama TryOutView.jsx
      const { xpFinal: xpFinalBaru } = terapkanPotonganXP(xpMentahBaru, item.sesi.pelanggaran || []);

      const xpFinalLama = item.sesi.xpFinal || 0;
      const selisihXp = xpFinalBaru - xpFinalLama;

      if (totalSkorPersen === item.sesi.totalSkorPersen && selisihXp === 0) {
        alert(`Hasil hitung ulang SAMA PERSIS kayak sebelumnya (${totalSkorPersen}%, ${xpFinalBaru} XP) -- gak ada yang perlu dikoreksi.`);
        setSedangHitungUlang(null);
        return;
      }

      const konfirmasi = window.confirm(
        `Hasil hitung ulang buat ${item.student.nama}:\n\n` +
        `Skor: ${item.sesi.totalSkorPersen}% -> ${totalSkorPersen}%\n` +
        `XP: ${xpFinalLama} -> ${xpFinalBaru} (selisih ${selisihXp >= 0 ? '+' : ''}${selisihXp})\n\n` +
        `Terapkan koreksi ini? XP totalnya bakal disesuaikan otomatis.`
      );
      if (!konfirmasi) { setSedangHitungUlang(null); return; }

      // Update dokumen sesi -- catat skor/XP yang BENAR.
      await updateDoc(doc(db, 'tryout_sesi', item.sesi.id), {
        totalSkorPersen, xpMentah: xpMentahBaru, xpFinal: xpFinalBaru, dikoreksiPada: serverTimestamp(),
      });

      // Sesuaikan XP siswa DENGAN SELISIHNYA SAJA (bukan diganti angka
      // penuh) -- biar XP dari aktivitas LAIN (Latihan Harian, try out
      // lain) yang udah numpuk di antara waktu itu TIDAK ikut ketimpa.
      if (selisihXp !== 0) {
        const studentId = item.student.studentId || item.student.id;
        const progRef = doc(db, 'siswa_progress', studentId);
        const snapProg = await getDoc(progRef);
        const existing = snapProg.exists() ? snapProg.data() : {};
        const { xpMingguIni, xpMingguIniKunci } = tambahXpMingguan(existing.xpMingguIni, existing.xpMingguIniKunci, selisihXp);
        await updateDoc(progRef, {
          xp: Math.max(0, (existing.xp || 0) + selisihXp),
          xpMingguIni: Math.max(0, xpMingguIni),
          xpMingguIniKunci,
          updatedAt: serverTimestamp(),
        });
      }

      // Perbarui tampilan tanpa perlu muat ulang semua data.
      setBaris((prev) => prev.map((b) => (
        b.student.id === item.student.id
          ? { ...b, sesi: { ...b.sesi, totalSkorPersen, xpMentah: xpMentahBaru, xpFinal: xpFinalBaru } }
          : b
      )).sort((a, b) => {
        const skorA = a.sesi?.status === 'selesai' ? (a.sesi.totalSkorPersen ?? -1) : -2;
        const skorB = b.sesi?.status === 'selesai' ? (b.sesi.totalSkorPersen ?? -1) : -2;
        return skorB - skorA;
      }));

      alert(`Berhasil dikoreksi! ${item.student.nama} sekarang ${totalSkorPersen}% (${xpFinalBaru} XP).`);
    } catch (e) {
      console.error('Gagal hitung ulang:', e);
      alert('Gagal menghitung ulang: ' + e.message);
    }
    setSedangHitungUlang(null);
  }, [paketTerpilih]);

  const handleToggleJedaPaket = async () => {
    if (!paketTerpilih) return;
    const statusBaru = !paketTerpilih.isPaused;
    let alasan = 'Waktu Sholat & Istirahat';
    if (statusBaru) {
      const input = window.prompt(
        'Jeda Try Out untuk Waktu Sholat / Istirahat.\n\nTimer siswa akan dibekukan dan anti-cheat ditangguhkan.\nMasukkan alasan jeda:',
        'Waktu Sholat Dzuhur & Istirahat'
      );
      if (input === null) return;
      alasan = input.trim() || 'Waktu Sholat & Istirahat';
    } else {
      const konfirm = window.confirm('Lanjutkan try out sekarang?\n\nTimer seluruh siswa akan kembali berjalan.');
      if (!konfirm) return;
    }

    try {
      await updateDoc(doc(db, 'tryout_paket', paketTerpilih.id), {
        isPaused: statusBaru,
        pauseAlasan: statusBaru ? alasan : '',
        pauseTimestamp: statusBaru ? new Date().toISOString() : null,
        resumeTimestamp: !statusBaru ? new Date().toISOString() : null,
        updatedAt: serverTimestamp(),
      });
      setPaketTerpilih((prev) => ({
        ...prev,
        isPaused: statusBaru,
        pauseAlasan: statusBaru ? alasan : '',
      }));
      setDaftarPaket((prev) =>
        prev.map((p) =>
          p.id === paketTerpilih.id
            ? { ...p, isPaused: statusBaru, pauseAlasan: statusBaru ? alasan : '' }
            : p
        )
      );
      alert(statusBaru ? `⏸️ Try Out berhasil dijeda (${alasan})!` : '▶️ Try Out dilanjutkan kembali!');
    } catch (err) {
      alert('Gagal mengubah status jeda: ' + err.message);
    }
  };

  const simpanSusulan = async () => {
    if (!paketTerpilih || busySusulan) return;
    const sudahAda = baris.some((b) => (b.student.studentId || b.student.id) === susulanSiswa && b.sesi);
    const jumlahSoal = paketTerpilih.totalSoal || (paketTerpilih.daftarSoal || []).length;
    const v = validasiNilaiSusulan({ skorPersen: susulanSkor, sudahAdaSesi: sudahAda, jumlahSoal });
    if (!v.boleh) { setPesanSusulan(v.alasan.join(' ')); return; }
    setBusySusulan(true);
    try {
      await addDoc(collection(db, 'tryout_sesi'), bangunSesiSusulan({
        paketId: paketTerpilih.id,
        studentId: susulanSiswa,
        skorPersen: Number(susulanSkor),
        jumlahSoal,
        catatan: susulanCatatan,
        dicatatOleh: localStorage.getItem('adminName') || 'admin',
        padaMs: Date.now(),
      }));
      setSusulanBuka(false);
      bukaHasil(paketTerpilih);
    } catch (e) {
      setPesanSusulan(`❌ Gagal menyimpan: ${e?.message || e}`);
    } finally {
      setBusySusulan(false);
    }
  };

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '24px 16px', fontFamily: 'sans-serif' }}>
      <button onClick={() => navigate('/admin/bank-soal')} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', marginBottom: 16, fontSize: 13 }}>
        <ArrowLeft size={16} /> Kembali ke Bank Soal
      </button>
      <h1 style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 22, fontWeight: 800, color: '#1e293b', margin: '0 0 16px' }}>
        <Trophy size={24} color="#d97706" /> Hasil & Rangking Try Out
      </h1>

      {paketTerpilih && (
        <div style={{ marginBottom: 12 }}>
          <button
            onClick={() => { setSusulanBuka(true); setSusulanSiswa(''); setSusulanSkor(''); setSusulanCatatan(''); setPesanSusulan(''); }}
            style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid #c4b5fd', background: '#f5f3ff', color: '#5b21b6', fontWeight: 800, fontSize: 12.5, cursor: 'pointer' }}
          >
            🎟️ Catat Nilai Susulan (PDF offline)
          </button>
          <span style={{ fontSize: 11, color: '#6b7280', marginLeft: 8 }}>
            Untuk siswa tertinggal: kirim naskah PDF, lalu catat nilai kertasnya di sini — masuk riwayat, analitik & XP seperti peserta online.
          </span>
        </div>
      )}

      {loadingPaket ? (
        <Loader2 size={18} className="spin" />
      ) : daftarPaket.length === 0 ? (
        <div style={{ color: '#9ca3af', fontSize: 13 }}>Belum ada try out yang diterbitkan.</div>
      ) : (
        <div style={{ display: 'flex', gap: 20 }}>
          {/* DAFTAR PAKET */}
          <div style={{ width: 280, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {daftarPaket.map((p) => (
              <button
                key={p.id}
                onClick={() => bukaHasil(p)}
                style={{
                  textAlign: 'left', padding: '10px 12px', borderRadius: 8, cursor: 'pointer',
                  border: paketTerpilih?.id === p.id ? '2px solid #7c3aed' : '1px solid #e5e7eb',
                  background: paketTerpilih?.id === p.id ? '#f5f3ff' : 'white',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>{p.judul}</div>
                <div style={{ fontSize: 11, color: '#9ca3af' }}>{p.totalSoal} soal · {p.targetKelas}</div>
              </button>
            ))}
          </div>

          {/* HASIL + RANGKING */}
          <div style={{ flex: 1 }}>
            {!paketTerpilih ? (
              <div style={{ color: '#9ca3af', fontSize: 13, padding: 20, textAlign: 'center', border: '1px dashed #e5e7eb', borderRadius: 10 }}>
                Pilih try out di sebelah kiri buat lihat hasilnya.
              </div>
            ) : loadingHasil ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#6b7280' }}>
                    <span>✅ <b>{jumlahSelesai}</b> selesai</span>
                    <span>⏳ <b>{jumlahBerjalan}</b> mengerjakan</span>
                    <span>⬜ <b>{baris.length - jumlahSelesai - jumlahBerjalan}</b> belum mulai</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => unduhRekapHasilTryOutPdf({
                        paket: paketTerpilih,
                        baris,
                        identitas: {
                          namaBimbel: 'BIMBINGAN BELAJAR GEMILANG',
                          cabang: 'Pusat Keunggulan Akademik SNBT & TKA',
                          penandatangan: 'Tim Akademik Bimbel Gemilang',
                        },
                      })}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: 'linear-gradient(135deg, #4f46e5 0%, #4338ca 100%)',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 8,
                        padding: '8px 14px',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        boxShadow: '0 2px 4px rgba(79, 70, 229, 0.25)',
                      }}
                      title="Unduh Laporan Resmi Rangking & Nilai Siswa (PDF Berdasarkan Skor)"
                    >
                      <FileText size={15} />
                      Download Laporan PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => unduhRekapHasilTryOutCsv({ paket: paketTerpilih, baris })}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: '#ffffff',
                        color: '#334155',
                        border: '1px solid #cbd5e1',
                        borderRadius: 8,
                        padding: '8px 12px',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                      title="Unduh Rekap Nilai ke Spreadsheet (Excel / CSV)"
                    >
                      <FileSpreadsheet size={15} color="#16a34a" />
                      Excel / CSV
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleJedaPaket}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: paketTerpilih.isPaused ? '#16a34a' : '#d97706',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 8,
                        padding: '8px 13px',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                      }}
                      title={paketTerpilih.isPaused ? "Lanjutkan tryout siswa" : "Jeda tryout untuk waktu sholat / istirahat"}
                    >
                      {paketTerpilih.isPaused ? <Play size={14} /> : <Pause size={14} />}
                      {paketTerpilih.isPaused ? 'Lanjutkan Tryout' : 'Jeda Tryout (Sholat)'}
                    </button>
                  </div>
                </div>

                {/* Banner Peringatan Ujian Sedang Dijeda */}
                {paketTerpilih.isPaused && (
                  <div style={{
                    background: '#fffbeb',
                    border: '1px solid #fcd34d',
                    borderRadius: 10,
                    padding: '12px 16px',
                    marginBottom: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    color: '#92400e',
                    fontSize: 13,
                    boxShadow: '0 2px 8px rgba(245, 158, 11, 0.15)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 20 }}>🕌</span>
                      <div>
                        <div style={{ fontWeight: 800 }}>TRY OUT SEDANG DIJEDA: {paketTerpilih.pauseAlasan || 'Waktu Sholat & Istirahat'}</div>
                        <div style={{ fontSize: 11.5, color: '#b45309' }}>Timer di layar seluruh siswa dibekukan & pengawasan anti-cheat disuspend. Siswa dapat beribadah tanpa terkena sanksi.</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleJedaPaket}
                      style={{
                        background: '#16a34a',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: 6,
                        padding: '7px 14px',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      ▶️ Lanjutkan Tryout
                    </button>
                  </div>
                )}

                {/* 🔥 BARU (2026-10-08): panel jawaban TERTAHAN -- data anak
                    yang sesinya direset saat layarnya masih terbuka. Sebelum
                    perbaikan ini, jawaban itu cuma jadi error "Gagal Mengirim
                    Hasil" di HP anak dan tidak ada wujudnya di admin. */}
                {daftarTertahan.length > 0 && (
                  <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 10, padding: '12px 14px', marginBottom: 12 }}>
                    <div style={{ fontWeight: 800, fontSize: 13, color: '#92400e', marginBottom: 6 }}>
                      🗃️ Jawaban Tertahan ({daftarTertahan.length})
                    </div>
                    <div style={{ fontSize: 11.5, color: '#78350f', marginBottom: 8 }}>
                      Muncul kalau sesi anak direset saat layarnya masih terbuka -- jawaban akhir anak
                      TIDAK hilang, sistem menahannya di sini dengan aman. Isinya tidak masuk ranking
                      resmi; kalau mau dijadikan resmi, kabari developer supaya dipindahkan ke sesi.
                    </div>
                    {daftarTertahan.map((t) => {
                      const namaTertahan = baris.find((b) => (b.student.studentId || b.student.id) === t.studentId)?.student?.nama || t.studentId;
                      const jumlahTerjawab = Object.keys(t.jawaban || {}).length;
                      return (
                        <div key={t.id} style={{ background: 'white', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 10px', marginBottom: 6, fontSize: 12, color: '#1e293b' }}>
                          <b>{namaTertahan}</b>
                          {' · akurasi '}
                          {t.totalSkorPersen ?? '-'}%
                          {' · '}
                          {t.xpFinal ?? 0}
                          {' XP · '}
                          {jumlahTerjawab}
                          {' jawaban · ditahan '}
                          {t.waktuTahan ? new Date(t.waktuTahan).toLocaleString('id-ID') : '-'}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ background: '#f9fafb' }}>
                        <th style={{ padding: '8px 10px', textAlign: 'left', width: 40 }}>#</th>
                        <th style={{ padding: '8px 10px', textAlign: 'left' }}>Nama</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center' }}>Status</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center' }}>Akurasi</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center' }} title="Skor = angka pada rentang resmi jenis ujian paket ini">Skor</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center' }}>XP</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center' }}>Pelanggaran</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center' }}>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {baris.map((b, i) => {
                        const selesai = b.sesi?.status === 'selesai';
                        const berjalan = b.sesi?.status === 'berjalan';
                        const idSiswa = b.student.studentId || b.student.id;
                        return (
                          <tr key={b.student.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '8px 10px', fontWeight: 700, color: selesai && i < 3 ? '#d97706' : '#9ca3af' }}>
                              {selesai ? i + 1 : '-'}
                            </td>
                            <td style={{ padding: '8px 10px', color: '#1e293b' }}>
                              {b.student.nama}
                              {izinPerSiswa[b.student.studentId || b.student.id] && (
                                <span title={izinPerSiswa[b.student.studentId || b.student.id].alasan || 'izin susulan'} style={{ display: 'block', fontSize: 10, color: '#1d4ed8', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 999, padding: '1px 7px', marginTop: 3, width: 'fit-content' }}>
                                  🔓 izin s.d. {new Date(izinPerSiswa[b.student.studentId || b.student.id].waktuBerlakuSampai).toLocaleDateString('id-ID')} · {izinPerSiswa[b.student.studentId || b.student.id].diberikanOleh}
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                              {selesai ? <CheckCircle2 size={14} color="#16a34a" style={{ display: 'inline' }} />
                                : berjalan ? <Clock size={14} color="#d97706" style={{ display: 'inline' }} />
                                : <XCircle size={14} color="#cbd5e1" style={{ display: 'inline' }} />}
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 700 }}>
                              {selesai ? (
                                <>
                                  {b.sesi.totalSkorPersen}%
                                  {b.sesi.sumberNilai === SUMBER_NILAI_SUSULAN ? (
                                    <span title={`Nilai susulan offline${b.sesi.catatanSusulan ? `: ${b.sesi.catatanSusulan}` : ''} · dicatat ${b.sesi.dicatatOleh || 'admin'}`} style={{ marginLeft: 4, background: '#f5f3ff', border: '1px solid #c4b5fd', color: '#5b21b6', borderRadius: 999, padding: '1px 7px', fontSize: 10, fontWeight: 800 }}>🎟️ susulan</span>
                                  ) : null}
                                </>
                              ) : '-'}
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 700, color: '#3949AB' }}>
                              {selesai ? (hitungSkalaSesi(b.sesi, paketTerpilih).total ?? '-') : '-'}
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                              {selesai ? b.sesi.xpFinal : '-'}
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                              {((b.sesi?.pelanggaran?.length || 0) > 0 || (b.sesi?.fotoPengawasan?.length || 0) > 0) ? (
                                <button
                                  onClick={() => setSiswaFotoDibuka({ nama: b.student.nama, foto: b.sesi.fotoPengawasan || [], pelanggaran: b.sesi.pelanggaran || [] })}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', cursor: 'pointer', color: (b.sesi?.pelanggaran?.length || 0) > 0 ? '#dc2626' : '#9ca3af', fontWeight: 700, fontSize: 12.5, textDecoration: 'underline' }}
                                >
                                  {b.sesi?.pelanggaran?.length > 0 && <ShieldAlert size={12} />}
                                  {b.sesi?.pelanggaran?.length || 0}
                                </button>
                              ) : (
                                <span style={{ color: '#9ca3af' }}>0</span>
                              )}
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                              {selesai && (
                                <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                                  <button
                                    onClick={() => unduhRaporIndividuTryOutPdf({ paket: paketTerpilih, student: b.student, sesi: b.sesi })}
                                    title="Unduh Rapor Hasil Try Out individual untuk siswa ini (PDF)"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, padding: '4px 8px', borderRadius: 6, border: '1px solid #bfdbfe', background: '#eff6ff', cursor: 'pointer', color: '#1d4ed8', fontWeight: 600 }}
                                  >
                                    <FileText size={11} /> PDF
                                  </button>
                                  <button
                                    onClick={() => setSiswaDetailDibuka(b)}
                                    title="Lihat semua jawaban siswa ini, persis kayak yang dia lihat"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, padding: '4px 8px', borderRadius: 6, border: '1px solid #c4b5fd', background: '#f5f3ff', cursor: 'pointer', color: '#6d28d9' }}
                                  >
                                    👁️ Jawaban
                                  </button>
                                  <button
                                    onClick={() => hitungUlangSatuSiswa(b)}
                                    disabled={sedangHitungUlang === idSiswa}
                                    title="Hitung ulang skor & XP pakai logika penilaian terbaru, tanpa siswa perlu ngerjain ulang"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, padding: '4px 8px', borderRadius: 6, border: '1px solid #d1d5db', background: 'white', cursor: 'pointer', color: '#6b7280' }}
                                  >
                                    {sedangHitungUlang === idSiswa ? <Loader2 size={11} className="spin" /> : <RotateCcw size={11} />}
                                    Ulang
                                  </button>
                                  <button
                                    onClick={() => izinkanUlangSatuSiswa(b)}
                                    disabled={sedangIzinkanUlang === idSiswa}
                                    title="Hapus sesi lama, izinkan siswa ini mulai dari NOL lagi (dipakai kalau curiga jawabannya gak beneran kesimpen)"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10.5, padding: '4px 8px', borderRadius: 6, border: '1px solid #fca5a5', background: '#fef2f2', cursor: 'pointer', color: '#b91c1c' }}
                                  >
                                    {sedangIzinkanUlang === idSiswa ? <Loader2 size={11} className="spin" /> : '🔁'}
                                    Ulang dari 0
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 🔥 BARU: modal galeri foto pengawasan -- foto acak yang diambil
          selama try out (lihat useDeteksiKecuranganTryOut.js), buat
          admin/wali kelas tinjau MANUAL kalau ada yang dicurigai --
          BUKAN diverifikasi AI otomatis (lihat catatan lengkap soal
          batasan ini di file hook-nya). */}
      {siswaFotoDibuka && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '24px 16px', overflowY: 'auto' }}>
          <div style={{ background: 'white', borderRadius: 16, maxWidth: 640, width: '100%', padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <div style={{ fontWeight: 800, fontSize: 16, color: '#1e293b' }}>🛡️ Detail Pelanggaran -- {siswaFotoDibuka.nama}</div>
              <button onClick={() => setSiswaFotoDibuka(null)} style={{ border: 'none', background: '#f1f5f9', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>Tutup</button>
            </div>

            {/* Rincian JENIS pelanggaran, dikelompokkan -- ini yang bisa
                selalu ditampilkan walau fotonya kosong (mis. paket try
                out ini gak mewajibkan kamera, pelanggarannya cuma dari
                pindah tab/keluar fullscreen). */}
            {siswaFotoDibuka.pelanggaran.length === 0 ? (
              <div style={{ fontSize: 13, color: '#16a34a', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 10, padding: 12, marginTop: 10 }}>
                ✅ Gak ada pelanggaran tercatat buat siswa ini.
              </div>
            ) : (
              <div style={{ marginTop: 10, marginBottom: 14 }}>
                {(() => {
                  const kelompok = {};
                  siswaFotoDibuka.pelanggaran.forEach((p) => { kelompok[p.type] = (kelompok[p.type] || 0) + 1; });
                  return Object.entries(kelompok).map(([type, jumlah]) => (
                    <div key={type} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '6px 10px', background: '#fef2f2', borderRadius: 8, marginBottom: 4, color: '#7f1d1d' }}>
                      <span>{LABEL_PELANGGARAN[type] || type}</span>
                      <span style={{ fontWeight: 700 }}>{jumlah}x</span>
                    </div>
                  ));
                })()}
              </div>
            )}

            {/* Galeri foto -- CUMA muncul kalau ada fotonya. Kalau
                pelanggarannya dari pindah tab/fullscreen doang (bukan
                kamera), sengaja gak ada foto sama sekali -- itu wajar,
                bukan kesalahan. */}
            {siswaFotoDibuka.foto.length > 0 ? (
              <>
                <p style={{ fontSize: 11.5, color: '#9ca3af', marginBottom: 10 }}>
                  📷 Foto diambil ACAK selama pengerjaan (bukan tiap detik) -- ini bukti visual buat ditinjau MANUAL, bukan hasil verifikasi otomatis.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
                  {siswaFotoDibuka.foto.map((url, i) => (
                    <a key={i} href={url} target="_blank" rel="noreferrer">
                      <img src={url} alt={`Foto pengawasan ${i + 1}`} style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', borderRadius: 8, border: '1px solid #e5e7eb' }} />
                    </a>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ fontSize: 12, color: '#9ca3af', fontStyle: 'italic' }}>
                Gak ada foto pengawasan buat try out ini -- kemungkinan paketnya emang gak mewajibkan kamera saat diterbitkan.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 🔥 BARU: modal "Lihat Jawaban" -- persis tampilan yang dilihat
          siswa sendiri di layar hasilnya (RendererPgSederhana/PgKompleks/
          BenarSalah, mode tinjau), tapi bisa diakses admin TANPA perlu
          pinjam akun siswa. Termasuk tanda "Tidak dijawab" yang sama
          persis, biar gak salah kira soal yang di-skip sebagai bug. */}
      {siswaDetailDibuka && paketTerpilih && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 100, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '24px 16px', overflowY: 'auto' }}>
          <div style={{ background: 'white', borderRadius: 16, maxWidth: 720, width: '100%', padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontWeight: 800, fontSize: 16, color: '#1e293b' }}>👁️ Jawaban {siswaDetailDibuka.student.nama}</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => unduhRaporIndividuTryOutPdf({
                    paket: paketTerpilih,
                    student: siswaDetailDibuka.student,
                    sesi: siswaDetailDibuka.sesi,
                  })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    background: '#4f46e5',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 8,
                    padding: '6px 12px',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                  title="Unduh Rapor PDF Lengkap Hasil Try Out Siswa Ini"
                >
                  <FileText size={14} /> Unduh Rapor PDF
                </button>
                <button
                  onClick={() => setSiswaDetailDibuka(null)}
                  style={{ border: 'none', background: '#f1f5f9', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontSize: 12, fontWeight: 700, color: '#475569' }}
                >
                  Tutup
                </button>
              </div>
            </div>
            <p style={{ fontSize: 11.5, color: '#9ca3af', marginBottom: 16 }}>
              Skor {siswaDetailDibuka.sesi.totalSkorPersen}% · {siswaDetailDibuka.sesi.xpFinal} XP -- ini persis tampilan yang dilihat siswa di layar hasilnya sendiri.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {paketTerpilih.daftarSoal.map((s, i) => {
                const jwb = siswaDetailDibuka.sesi.jawaban?.[s.id];
                const skor = skorSatuSoal(s, jwb);
                const belumDijawab = soalBelumDijawab(s, jwb);
                const esai = isSoalEsai(s);
                const poinEsaiSiswa = esai ? poinEsai(s, siswaDetailDibuka.sesi.nilaiEsai) : null;
                return (
                  <div key={s.id} style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14 }}>
                    <div style={{ fontSize: 11.5, color: esai
                      ? (poinEsaiSiswa !== null ? '#16a34a' : '#d97706')
                      : (skor >= 0.99 ? '#16a34a' : skor > 0 ? '#d97706' : '#dc2626'), fontWeight: 700, marginBottom: 6 }}>
                      {esai
                        ? (poinEsaiSiswa !== null
                          ? `Soal ${i + 1} -- ESAI • nilai ${Math.round(poinEsaiSiswa * SKALA_NILAI_ESAI)}/${SKALA_NILAI_ESAI}`
                          : `Soal ${i + 1} -- ESAI • ${belumDijawab ? 'tidak dijawab' : 'MENUNGGU PENILAIAN ANDA'}`)
                        : `Soal ${i + 1} -- akurasi ${Math.round(skor * 100)}%${belumDijawab ? ' (Tidak dijawab)' : ''}`}
                    </div>
                    {s.bacaan?.teks && (
                      <div style={{ background: '#f8fafc', borderRadius: 8, padding: 10, marginBottom: 10, fontSize: 12.5, color: '#334155' }}><RenderMath text={s.bacaan.teks} /></div>
                    )}
                    <TeksSoalBergambar
                      teks={s.soal || s.teks_soal}
                      gambarUrls={s.gambarUrls} gambarMeta={s.gambarMeta || null}
                      gayaTeks={{ marginBottom: 10 }}
                      gayaGambar={{ maxWidth: 200, maxHeight: 160, borderRadius: 8, margin: '8px 0 10px' }}
                    />
                    {s.tabelSoal && <RenderTable table={s.tabelSoal} />}
                    <RendererSoalAdmin soal={s} jawabanTerpilih={jwb} modeTinjau />
                    {esai && !belumDijawab && (
                      <div style={{ marginTop: 10, background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 10, padding: 12 }}>
                        <div style={{ fontSize: 12, fontWeight: 800, color: '#92400e', marginBottom: 8 }}>
                          ✍️ Penilaian manual esai (skala 0-{SKALA_NILAI_ESAI})
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <input
                            type="number" min="0" max={SKALA_NILAI_ESAI}
                            defaultValue={poinEsaiSiswa !== null ? Math.round(poinEsaiSiswa * SKALA_NILAI_ESAI) : ''}
                            placeholder="nilai"
                            id={`nilai-esai-${s.id}`}
                            style={{ width: 90, padding: '8px 10px', borderRadius: 8, border: '1px solid #d97706', fontSize: 14, fontWeight: 800 }}
                          />
                          <button
                            onClick={() => {
                              const el = document.getElementById(`nilai-esai-${s.id}`);
                              simpanNilaiEsai(siswaDetailDibuka, s, el?.value);
                            }}
                            style={{ background: '#b45309', color: 'white', border: 'none', borderRadius: 8, padding: '9px 14px', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                          >
                            Simpan Nilai
                          </button>
                          {poinEsaiSiswa !== null && (
                            <span style={{ fontSize: 11, color: '#92400e' }}>
                              terakhir: {Math.round(poinEsaiSiswa * SKALA_NILAI_ESAI)} oleh {siswaDetailDibuka.sesi.nilaiEsai?.[s.id]?.penilai || '?'}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                    {s.pembahasan && (
                      <div style={{ marginTop: 10, background: '#f5f3ff', borderRadius: 8, padding: 10, fontSize: 12, color: '#4c1d95' }}>
                        <b>💡 Pembahasan:</b> <TeksSoalBergambar teks={s.pembahasan} gambarUrls={s.gambarUrls || []} gambarMeta={s.gambarMeta || null} region="pembahasan" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {susulanBuka && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 1300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ background: '#fff', borderRadius: 14, width: 'min(480px, 94vw)', maxHeight: '90vh', overflow: 'auto', padding: 18, boxShadow: '0 10px 40px rgba(0,0,0,.3)' }}>
            <div style={{ fontWeight: 800, fontSize: 15, color: '#1e293b' }}>🎟️ Nilai susulan — {paketTerpilih?.judul || ''}</div>
            <div style={{ fontSize: 11.5, color: '#6b7280', margin: '6px 0 12px', lineHeight: 1.55 }}>
              Nilai kertas disimpan sebagai sesi SELESAI berpenanda «susulan PDF offline»:
              masuk riwayat paket, analitik, dan XP siswa — jujur berbeda dari pengerjaan online.
            </div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 10 }}>
              SISWA YANG BELUM MENGERJAKAN
              <select
                value={susulanSiswa}
                onChange={(e) => setSusulanSiswa(e.target.value)}
                style={{ display: 'block', width: '100%', marginTop: 4, padding: '9px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5, background: '#fff' }}
              >
                <option value="">— pilih siswa —</option>
                {baris.filter((b) => !b.sesi).map((b) => (
                  <option key={b.student.id} value={b.student.studentId || b.student.id}>
                    {b.student.nama} ({b.student.kelasSekolah || '-'})
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 10 }}>
              NILAI KERTAS (0-100)
              <input
                type="number" min="0" max="100" value={susulanSkor}
                onChange={(e) => setSusulanSkor(e.target.value)}
                style={{ display: 'block', width: '100%', marginTop: 4, padding: '9px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 13 }}
              />
            </label>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 12 }}>
              CATATAN (opsional)
              <input
                value={susulanCatatan}
                onChange={(e) => setSusulanCatatan(e.target.value)}
                placeholder="mis. dikerjakan susulan di ruang tentor, 20 Okt"
                style={{ display: 'block', width: '100%', marginTop: 4, padding: '9px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }}
              />
            </label>
            {pesanSusulan ? (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: 8, padding: '8px 10px', fontSize: 11.5, marginBottom: 10 }}>{pesanSusulan}</div>
            ) : null}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setSusulanBuka(false)} style={{ border: '1px solid #e2e8f0', background: '#f8fafc', borderRadius: 9, padding: '9px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Batal</button>
              <button onClick={simpanSusulan} disabled={busySusulan} style={{ border: 'none', background: busySusulan ? '#c4b5fd' : '#5b21b6', color: '#fff', borderRadius: 9, padding: '9px 16px', fontSize: 12, fontWeight: 800, cursor: busySusulan ? 'not-allowed' : 'pointer' }}>
                {busySusulan ? 'Menyimpan…' : 'Simpan nilai & XP'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

    </div>
  );
}