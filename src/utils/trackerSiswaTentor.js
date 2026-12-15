// src/utils/trackerSiswaTentor.js
// ==============================================================================
// UTILITAS MURNI: TRACKER & ANALISIS PER SISWA KHUSUS MAPEL TENTOR
// Menggabungkan seluruh jejak pengerjaan siswa pada satu mapel (Kuis AI,
// Paket Pendampingan, Tugas, Try Out, Nilai Manual Tentor, & Kehadiran Mapel)
// untuk ditampilkan pada Profil Siswa di halaman Tentor.
// ==============================================================================

import { normalisasiMapelKuis, waktuMs } from './raportOtomatis.js';
import { predikatDariAngka, isMapelEnglishCourse } from './laporanBelajar.js';

export const TARGET_NILAI_RAPOR = 3;

function normStr(v) {
  return String(v || '').trim().toLowerCase();
}

export function cocokMapelAktif(dokObj = {}, kodeMapelAktif = '', namaMapelAktif = '') {
  const nTarget = normStr(namaMapelAktif);
  const targetIsEc = isMapelEnglishCourse(kodeMapelAktif, namaMapelAktif);
  const judulDok = normStr(dokObj.modulTitle || dokObj.judul || dokObj.topik || '');
  const metaDok = `${normStr(dokObj.kodeMapel)} ${normStr(dokObj.subject)} ${normStr(dokObj.mapel)} ${normStr(dokObj.program)} ${judulDok}`;
  const dokIsEc = /\bec\s*lv\b|\bec\b|english\s*course|prog_engc|english\s*kids|english\s*teens/.test(metaDok) || Boolean(dokObj.isEnglishCourse);

  // Khusus English Course: cocokkan dokumen bertanda EC / English Course / prog_engc
  if (targetIsEc) {
    if (dokIsEc) return true;
    const nDok = normStr(dokObj.subject || dokObj.mapel || dokObj.mapelName || '');
    if (nDok.includes('english') || nDok === 'ec') return true;
    return false;
  }

  // Cegah kuis English Course ("EC LV ...") ikut nyasar ke mapel non-Inggris
  if (!nTarget.includes('inggris') && !nTarget.includes('english') && dokIsEc) {
    return false;
  }

  const kodeTarget = normalisasiMapelKuis({ kodeMapel: kodeMapelAktif, subject: namaMapelAktif });
  const kodeDok = normalisasiMapelKuis({
    kodeMapel: dokObj.kodeMapel || dokObj.subtesKode || '',
    subject: dokObj.subject || dokObj.mapel || dokObj.subtes || dokObj.mapelName || '',
  });
  if (kodeTarget && kodeTarget !== 'umum' && kodeDok === kodeTarget) return true;

  const nDok = normStr(dokObj.subject || dokObj.mapel || dokObj.subtes || dokObj.title || '');
  if (nTarget && nDok && (nDok.includes(nTarget) || nTarget.includes(nDok))) return true;
  return false;
}

/**
 * Memilih maksimal 3 nilai rekomendasi otomatis untuk standar Rapor Digital Gemilang:
 * - mode 'terbaik' (default): prioritaskan nilai input subjektif tentor + skor tertinggi/terbaru.
 * - mode 'terbaru': 3 nilai paling baru secara kronologis.
 */
export function pilihRekomendasiTigaNilai(aktivitas = [], mode = 'terbaik') {
  const valid = (aktivitas || []).filter((a) => a && a.uid && Number.isFinite(a.skor));
  if (valid.length <= TARGET_NILAI_RAPOR) {
    return valid.map((a) => a.uid);
  }
  const salinan = [...valid];
  if (mode === 'terbaru') {
    salinan.sort((a, b) => (b.ms || 0) - (a.ms || 0) || b.skor - a.skor);
  } else {
    // Rekomendasi terbaik: nilai tertinggi, bila seri pilih yang lebih baru
    salinan.sort((a, b) => b.skor - a.skor || (b.ms || 0) - (a.ms || 0));
  }
  return salinan.slice(0, TARGET_NILAI_RAPOR).map((a) => a.uid);
}

/**
 * Validasi keras standar 3 nilai resmi rapor per mapel.
 */
export function validasiTigaNilaiRapor(aktivitasTerpilih = []) {
  const valid = (aktivitasTerpilih || []).filter((a) => a && Number.isFinite(a.skor));
  const jumlah = valid.length;
  const kurang = Math.max(0, TARGET_NILAI_RAPOR - jumlah);
  const lebih = Math.max(0, jumlah - TARGET_NILAI_RAPOR);
  return {
    sah: jumlah === TARGET_NILAI_RAPOR,
    jumlah,
    target: TARGET_NILAI_RAPOR,
    kurang,
    lebih,
    pesan: jumlah === TARGET_NILAI_RAPOR
      ? '3/3 nilai resmi lengkap — Langkah 2 siap diisi.'
      : jumlah < TARGET_NILAI_RAPOR
        ? `Baru ${jumlah}/${TARGET_NILAI_RAPOR} nilai. Kurang ${kurang} nilai lagi — wajib tambah Penilaian Subjektif Tentor atau centang nilai dari tracker.`
        : `Terpilih ${jumlah}/${TARGET_NILAI_RAPOR} nilai (kelebihan ${lebih}). Lepas ${lebih} centang agar tepat ${TARGET_NILAI_RAPOR} nilai resmi.`,
  };
}

function formatTglRingkas(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  try {
    return new Date(ms).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

/**
 * Membangun peta tracker lengkap per siswa (key = student.id) khusus mapel tentor.
 */
export function bangunTrackerSiswaMapel({
  daftarSiswa = [],
  kodeMapelAktif = '',
  namaMapelAktif = '',
  kuisList = [],
  terbitanList = [],
  tugasList = [],
  tryoutList = [],
  paketList = [],
  gradesList = [],
  absensiList = [],
} = {}) {
  const kunciKeDocId = new Map();
  daftarSiswa.forEach((s) => {
    [s.id, s.studentId, s.nim].filter(Boolean).forEach((k) => {
      kunciKeDocId.set(normStr(k), s.id);
    });
  });

  const paketById = new Map((paketList || []).map((p) => [String(p.id), p]));
  const hasil = {};
  daftarSiswa.forEach((s) => {
    hasil[s.id] = {
      aktivitas: [],
      kehadiran: { hadir: 0, izin: 0, sakit: 0, alpha: 0, total: 0 },
    };
  });

  const cariDocId = (...kandidat) => {
    for (const k of kandidat) {
      if (!k) continue;
      const found = kunciKeDocId.get(normStr(k));
      if (found) return found;
    }
    return null;
  };

  // 1. Kuis AI Reguler (`jawaban_kuis`)
  (kuisList || []).forEach((x) => {
    const docId = cariDocId(x.studentNim, x.studentId, x.userId);
    if (!docId || !cocokMapelAktif(x, kodeMapelAktif, namaMapelAktif)) return;
    const skor = Number(x.score ?? x.nilai);
    if (!Number.isFinite(skor)) return;
    const ms = waktuMs(x.submittedAt) || waktuMs(x.createdAt) || 0;
    const benar = Number(x.correctAnswers);
    const total = Number(x.totalQuestions);
    hasil[docId].aktivitas.push({
      uid: `kuis_${x.id || ms}`,
      docId: x.id || '',
      kategori: 'kuis_ai',
      labelKategori: 'Kuis Kelas',
      judul: x.modulTitle || x.judul || 'Kuis Kelas',
      skor: Math.round(skor),
      rincian: Number.isFinite(benar) && Number.isFinite(total) && total > 0
        ? `${benar}/${total} benar`
        : 'Kuis evaluasi',
      ms,
      tanggal: formatTglRingkas(ms),
      bisaHapus: false,
    });
  });

  // 2. Paket Pendampingan Tentor (`gemilang_hasil_terbitan_siswa`)
  const seenClientIds = new Set();
  (terbitanList || []).forEach((x) => {
    const docId = cariDocId(x.studentId, x.studentNim);
    if (!docId || !cocokMapelAktif({ kodeMapel: x.subtesKode || x.kodeMapel, mapel: x.mapel || x.subtes }, kodeMapelAktif, namaMapelAktif)) return;
    const skor = Number(x.skor ?? x.score ?? x.totalSkorPersen);
    if (!Number.isFinite(skor)) return;
    if (x.clientSubmitId) seenClientIds.add(x.clientSubmitId);
    const ms = Number(x.waktu || 0) || waktuMs(x.createdAt) || 0;
    const benar = Number(x.benar ?? x.benarCount);
    const total = Number(x.total ?? x.totalSoal);
    hasil[docId].aktivitas.push({
      uid: `terbitan_${x.id || ms}`,
      docId: x.id || '',
      kategori: 'pendampingan',
      labelKategori: 'Pendampingan',
      judul: x.judulPaket || x.bab || 'Paket Pendampingan',
      skor: Math.round(skor),
      rincian: Number.isFinite(benar) && Number.isFinite(total) && total > 0
        ? `${benar}/${total} benar${x.putaranKe > 1 ? ` · Putaran ${x.putaranKe}` : ''}`
        : (x.putaranKe > 1 ? `Putaran ${x.putaranKe}` : 'Paket kelas'),
      ms,
      tanggal: formatTglRingkas(ms),
      bisaHapus: false,
    });
  });

  // 3. Tugas (`jawaban_tugas`)
  (tugasList || []).forEach((x) => {
    const docId = cariDocId(x.studentNim, x.studentId);
    if (!docId || !cocokMapelAktif(x, kodeMapelAktif, namaMapelAktif)) return;
    const skor = Number(x.score ?? x.nilai);
    if (!Number.isFinite(skor)) return;
    const ms = waktuMs(x.submittedAt) || waktuMs(x.createdAt) || 0;
    hasil[docId].aktivitas.push({
      uid: `tugas_${x.id || ms}`,
      docId: x.id || '',
      kategori: 'tugas',
      labelKategori: 'Tugas',
      judul: x.modulTitle || x.judul || 'Tugas Kelas',
      skor: Math.round(skor),
      rincian: x.feedback ? String(x.feedback).slice(0, 60) : 'Tugas dinilai',
      ms,
      tanggal: formatTglRingkas(ms),
      bisaHapus: false,
    });
  });

  // 4. Try Out (`tryout_sesi`)
  (tryoutList || []).forEach((x) => {
    if (x.status && x.status !== 'selesai') return;
    if (x.clientSubmitId && seenClientIds.has(x.clientSubmitId)) return;
    const docId = cariDocId(x.studentId, x.studentNim);
    if (!docId) return;
    const pkt = paketById.get(String(x.paketId || ''));
    const mapelObj = {
      kodeMapel: x.subtesKode || pkt?.kodeMapel || '',
      mapel: x.mapel || pkt?.mapel || x.paketJudul || pkt?.judul || '',
    };
    if (!cocokMapelAktif(mapelObj, kodeMapelAktif, namaMapelAktif)) return;
    const skor = Number(x.totalSkorPersen ?? x.skor);
    if (!Number.isFinite(skor)) return;
    const ms = Number(x.waktuSelesaiMs || 0) || waktuMs(x.waktuSelesai) || waktuMs(x.createdAt) || 0;
    hasil[docId].aktivitas.push({
      uid: `to_${x.id || ms}`,
      docId: x.id || '',
      kategori: 'tryout',
      labelKategori: 'Try Out',
      judul: x.paketJudul || pkt?.judul || 'Try Out',
      skor: Math.round(skor),
      rincian: x.totalSoal ? `${x.totalSoal} soal` : 'Sesi try out',
      ms,
      tanggal: formatTglRingkas(ms),
      bisaHapus: false,
    });
  });

  // 5. Nilai Manual Input Tentor (`grades`)
  (gradesList || []).forEach((x) => {
    if (x.sumber === 'laporan_belajar') return;
    const docId = cariDocId(x.studentDocId, x.studentId, x.studentNim);
    if (!docId || !cocokMapelAktif(x, kodeMapelAktif, namaMapelAktif)) return;
    const skor = Number(x.nilai ?? x.score);
    if (!Number.isFinite(skor)) return;
    const ms = waktuMs(x.tanggal) || waktuMs(x.createdAt) || 0;
    hasil[docId].aktivitas.push({
      uid: `grade_${x.id || ms}`,
      docId: x.id || '',
      kategori: 'manual',
      labelKategori: x.jenis || 'Input Tentor',
      judul: x.topik || x.judul || x.jenis || 'Nilai Tambahan',
      skor: Math.round(skor),
      rincian: x.catatan ? String(x.catatan).slice(0, 60) : (x.teacherName ? `Input: ${x.teacherName}` : 'Nilai manual'),
      ms,
      tanggal: formatTglRingkas(ms),
      bisaHapus: true,
    });
  });

  // 6. Kehadiran khusus mapel ini (`attendance`)
  (absensiList || []).forEach((x) => {
    const docId = cariDocId(x.studentDocId, x.studentId, x.nim);
    if (!docId) return;
    if (!cocokMapelAktif({ mapel: x.mapel || x.materiHariIni || '' }, kodeMapelAktif, namaMapelAktif)) return;
    const st = normStr(x.status);
    const kh = hasil[docId].kehadiran;
    kh.total += 1;
    if (st === 'hadir') kh.hadir += 1;
    else if (st === 'izin') kh.izin += 1;
    else if (st === 'sakit') kh.sakit += 1;
    else kh.alpha += 1;
  });

  // Hitung ringkasan & analisis tiap siswa
  Object.keys(hasil).forEach((docId) => {
    const entry = hasil[docId];
    // Urut terbaru dulu untuk tabel
    entry.aktivitas.sort((a, b) => (b.ms || 0) - (a.ms || 0));
    entry.ringkasan = hitungAnalisisAktivitas(entry.aktivitas, entry.kehadiran);
  });

  return hasil;
}

/**
 * Menghitung statistik, tren, kekuatan, & area penguatan dari sekumpulan aktivitas
 * (dipakai untuk keseluruhan tracker MAUPUN subset nilai yang dicentang tentor!).
 */
export function hitungAnalisisAktivitas(aktivitas = [], kehadiran = null) {
  const valid = (aktivitas || []).filter((a) => Number.isFinite(a?.skor));
  if (valid.length === 0) {
    return {
      jumlah: 0,
      rataRata: null,
      tertinggi: null,
      terendah: null,
      predikat: '',
      tren: 'belum', // 'naik' | 'turun' | 'stabil' | 'belum'
      deltaTren: 0,
      kekuatan: [],
      perluPenguatan: [],
      persenHadir: kehadiran && kehadiran.total > 0 ? Math.round((kehadiran.hadir / kehadiran.total) * 100) : null,
    };
  }

  const skorArr = valid.map((a) => a.skor);
  const rataRata = Math.round(skorArr.reduce((acc, n) => acc + n, 0) / skorArr.length);
  const tertinggi = Math.max(...skorArr);
  const terendah = Math.min(...skorArr);
  const predikat = predikatDariAngka(rataRata);

  // Tren: bandingkan kronologis (terlama -> terbaru)
  const krono = [...valid].sort((a, b) => (a.ms || 0) - (b.ms || 0));
  let tren = 'stabil';
  let deltaTren = 0;
  if (krono.length >= 2) {
    const tengah = Math.floor(krono.length / 2);
    const awal = krono.slice(0, tengah);
    const akhir = krono.slice(tengah);
    const rAwal = awal.reduce((s, x) => s + x.skor, 0) / awal.length;
    const rAkhir = akhir.reduce((s, x) => s + x.skor, 0) / akhir.length;
    deltaTren = Math.round(rAkhir - rAwal);
    if (deltaTren >= 4) tren = 'naik';
    else if (deltaTren <= -4) tren = 'turun';
  }

  const kekuatan = valid.filter((a) => a.skor >= 80).slice(0, 5);
  const perluPenguatan = valid.filter((a) => a.skor < 75).slice(0, 5);
  const persenHadir = kehadiran && kehadiran.total > 0
    ? Math.round((kehadiran.hadir / kehadiran.total) * 100)
    : null;

  return {
    jumlah: valid.length,
    rataRata,
    tertinggi,
    terendah,
    predikat,
    tren,
    deltaTren,
    kekuatan,
    perluPenguatan,
    persenHadir,
  };
}

/**
 * Menyusun draf catatan orang tua + saran pengayaan otomatis dari nilai yang dipilih tentor
 * (tentor tetap bebas mengedit sebelum menyimpan!).
 */
export function susunDrafCatatanDariTracker({ namaSiswa = '', namaMapel = '', aktivitasTerpilih = [], kehadiran = null } = {}) {
  const an = hitungAnalisisAktivitas(aktivitasTerpilih, kehadiran);
  if (an.jumlah === 0) {
    return {
      predikatPemahaman: '',
      predikatPerkembangan: '',
      catatanGuru: '',
      pengayaan: '',
    };
  }

  const panggilan = String(namaSiswa || 'Ananda').split(' ')[0];
  const bagian = [];
  bagian.push(
    `Pada mata pelajaran ${namaMapel || 'ini'}, ${panggilan} telah menyelesaikan ${an.jumlah} asesmen/latihan dengan rata-rata nilai ${an.rataRata} (tertinggi ${an.tertinggi}).`
  );
  if (an.kekuatan.length > 0) {
    const topikBaik = [...new Set(an.kekuatan.map((x) => x.judul))].slice(0, 3).join(', ');
    bagian.push(`Penguasaan sangat baik terlihat pada materi: ${topikBaik}.`);
  }
  if (an.tren === 'naik') {
    bagian.push(`Perkembangan nilai menunjukkan tren meningkat (+${an.deltaTren} poin).`);
  } else if (an.tren === 'stabil' && an.rataRata >= 80) {
    bagian.push('Capaian nilai terjaga konsisten dengan baik.');
  }
  if (an.persenHadir !== null) {
    bagian.push(`Kehadiran di kelas ${namaMapel || ''} tercatat ${kehadiran.hadir}/${kehadiran.total} pertemuan (${an.persenHadir}%).`);
  }

  let pengayaan = '';
  if (an.perluPenguatan.length > 0) {
    const topikLemah = [...new Set(an.perluPenguatan.map((x) => x.judul))].slice(0, 3).join(', ');
    pengayaan = `Fokus penguatan konsep dan latihan terarah pada materi: ${topikLemah}.`;
  } else if (an.rataRata >= 85) {
    pengayaan = `Siap melanjutkan ke variasi soal HOTS & pendalaman materi ${namaMapel || ''} tingkat lanjut.`;
  } else {
    pengayaan = `Pertahankan ritme latihan rutin dan perbanyak variasi soal terapan ${namaMapel || ''}.`;
  }

  const predikatPerkembangan = an.tren === 'naik'
    ? 'A'
    : (an.rataRata >= 80 ? 'B' : (an.tren === 'turun' ? 'C' : 'B'));

  return {
    predikatPemahaman: an.predikat,
    predikatPerkembangan,
    catatanGuru: bagian.join(' '),
    pengayaan,
  };
}
