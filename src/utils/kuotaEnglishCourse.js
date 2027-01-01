// src/utils/kuotaEnglishCourse.js
// ============================================================
// KUOTA SESI PERTEMUAN ENGLISH COURSE (TAHAP 4 — ATURAN 2027):
// English Course dihitung BERDASARKAN KUOTA PERTEMUAN (8x sesi/bulan
// atau totalSesiCustom untuk prorata masuk tengah bulan seperti Arjuna).
//
// ATURAN RESMI PEMOTONGAN KUOTA (CREDIT BURN RULE — 2027):
//   1. Kelas Jalan + Siswa HADIR               -> -1 sesi (Terpakai)
//   2. Kelas Jalan + Siswa ALFA / IZIN / SAKIT -> -1 sesi (Terpakai — tanggung jawab
//      bimbel & tentor sudah ditunaikan hari itu, tidak gratis/menggantung!)
//   3. Tentor Berhalangan / Kelas Libur / Diganti -> 0 sesi (Kuota Utuh!)
//   4. Batas awal siklus PERSIS tanggalMulai paket aktif (menutup bug lama
//      -14 hari yang menarik sesi bulan sebelumnya ke siklus paket baru).
// ============================================================

export const SESI_PER_BULAN_ENGLISH = 8;

/** Cek apakah string program merujuk ke English Course. */
export function isProgramEnglish(namaOrType = '') {
  const s = String(namaOrType || '').toLowerCase();
  return s.includes('english') || s.includes('ec ') || s.startsWith('std-en');
}

/**
 * Klasifikasikan status kehadiran terhadap pemotongan kuota English Course:
 * - 'libur_diganti'           : 0 sesi (tentor berhalangan / kelas diliburkan / dijadwalkan ulang)
 * - 'hadir'                   : -1 sesi (siswa hadir)
 * - 'tidak_hadir_kelas_jalan' : -1 sesi (siswa alfa/izin/sakit saat kelas tetap berjalan)
 */
export function klasifikasiStatusKuotaEnglish(rawStatus = 'Hadir') {
  const s = String(rawStatus || 'Hadir').trim().toLowerCase();
  if (
    s.includes('libur') ||
    s.includes('diganti') ||
    s.includes('reschedule') ||
    s.includes('berhalangan') ||
    s.includes('batal') ||
    s.includes('tunda')
  ) {
    return { potongKuota: false, kategori: 'libur_diganti', label: 'Libur / Diganti Tentor (0 sesi)' };
  }
  if (
    s.includes('alfa') ||
    s.includes('alpha') ||
    s.includes('izin') ||
    s.includes('sakit') ||
    s.includes('tidak hadir') ||
    s.includes('absen') ||
    s.includes('bolos')
  ) {
    return { potongKuota: true, kategori: 'tidak_hadir_kelas_jalan', label: 'Tidak Hadir — Kelas Jalan (-1 sesi)' };
  }
  return { potongKuota: true, kategori: 'hadir', label: 'Hadir (-1 sesi)' };
}

/**
 * Ekstrak dan dedup seluruh sesi English Course siswa sejak `tanggalMulai` siklus aktif
 * dari 2 sumber: `attendance` dan `teacher_logs`.
 * Mengembalikan { daftarSesi (memotong kuota), daftarLiburDiganti (0 sesi) }.
 */
export function ekstrakSesiEnglishSiswa({
  studentId = '',
  docId = '',
  studentNama = '',
  tanggalMulai = '',
  attendanceList = [],
  teacherLogs = []
} = {}) {
  const sId = String(studentId || '').trim();
  const dId = String(docId || '').trim();
  const sNama = String(studentNama || '').toLowerCase().replace(/\s+/g, ' ').trim();
  // Tutup bug lama (-14 hari): batas awal siklus PERSIS tanggalMulai paket aktif!
  const batasAwal = /^\d{4}-\d{2}-\d{2}/.test(String(tanggalMulai || ''))
    ? String(tanggalMulai).slice(0, 10)
    : '';

  const cocokSiswa = (candId, candNama) => {
    const cid = String(candId || '').trim();
    const cnm = String(candNama || '').toLowerCase().replace(/\s+/g, ' ').trim();
    return (
      (sId && cid === sId) ||
      (dId && cid === dId) ||
      (sNama && cnm && (cnm === sNama || cnm.includes(sNama) || sNama.includes(cnm)))
    );
  };

  // Map unik per tanggal (1 hari = 1 sesi)
  const sesiTerpakaiMap = new Map();
  const sesiLiburMap = new Map();

  // 1. Dari koleksi attendance (sumber utama, termasuk input Tracker Pertemuan Tentor)
  if (Array.isArray(attendanceList)) {
    for (const att of attendanceList) {
      if (!att) continue;
      const tgl = String(att.date || att.tanggal || '').slice(0, 10);
      if (!tgl) continue;
      if (batasAwal && tgl < batasAwal) continue;

      const isEng = Boolean(att.isEnglishCourse) || isProgramEnglish(att.mapel || att.subject || att.program || att.kategori);
      if (!isEng) continue;

      if (!cocokSiswa(att.studentId || att.nim, att.studentName || att.namaSiswa || att.nama)) continue;

      const klas = klasifikasiStatusKuotaEnglish(att.status || 'Hadir');
      const entri = {
        tanggal: tgl,
        guru: att.teacherName || att.namaGuru || 'Tentor English',
        materi: att.materiHariIni || att.materi || att.englishTopic || att.mapel || 'English Course Session',
        status: String(att.status || 'Hadir').trim(),
        kategoriKuota: klas.kategori,
        potongKuota: klas.potongKuota,
        sumber: 'Absensi / Tracker',
      };

      if (klas.potongKuota) {
        sesiTerpakaiMap.set(tgl, entri);
        sesiLiburMap.delete(tgl);
      } else {
        if (!sesiTerpakaiMap.has(tgl)) sesiLiburMap.set(tgl, entri);
      }
    }
  }

  // 2. Dari koleksi teacher_logs (jurnal mengajar guru — Hadir maupun Tidak Hadir saat kelas jalan)
  if (Array.isArray(teacherLogs)) {
    for (const tlog of teacherLogs) {
      if (!tlog) continue;
      const tgl = String(tlog.tanggal || tlog.date || '').slice(0, 10);
      if (!tgl) continue;
      if (batasAwal && tgl < batasAwal) continue;

      const isEng = Boolean(tlog.isEnglishCourse) || isProgramEnglish(tlog.program || tlog.tipeKelas || tlog.kelasNama || tlog.detail || tlog.sdMapel);
      if (!isEng) continue;

      const daftarHadir = Array.isArray(tlog.daftarSiswaHadir)
        ? tlog.daftarSiswaHadir
        : Array.isArray(tlog.daftarSiswa)
        ? tlog.daftarSiswa
        : Array.isArray(tlog.students)
        ? tlog.students
        : [];
      const daftarTidakHadir = Array.isArray(tlog.daftarSiswaTidakHadir) ? tlog.daftarSiswaTidakHadir : [];

      const cocokHadir = daftarHadir.find((s) => s && cocokSiswa(s.id || s.studentId || s.nim, s.nama || s.namaSiswa || s.studentName));
      const cocokAbsen = !cocokHadir && daftarTidakHadir.find((s) => s && cocokSiswa(s.id || s.studentId || s.nim, s.nama || s.namaSiswa || s.studentName));

      const matched = cocokHadir || cocokAbsen;
      if (!matched) continue;

      const rawSt = matched.status || (cocokAbsen ? 'Alfa (Kelas Jalan)' : 'Hadir');
      const klas = klasifikasiStatusKuotaEnglish(rawSt);

      if (!klas.potongKuota) {
        if (!sesiTerpakaiMap.has(tgl)) {
          sesiLiburMap.set(tgl, {
            tanggal: tgl,
            guru: tlog.namaGuru || 'Tentor English',
            materi: tlog.materiHariIni || tlog.englishTopic || tlog.detail || 'Kelas Diganti',
            status: rawSt,
            kategoriKuota: klas.kategori,
            potongKuota: false,
            sumber: 'Jurnal Guru',
          });
        }
        continue;
      }

      const existing = sesiTerpakaiMap.get(tgl);
      if (existing) {
        existing.guru = existing.guru || tlog.namaGuru || 'Tentor English';
        if (tlog.materiHariIni && (!existing.materi || existing.materi.includes('English Course Session'))) {
          existing.materi = tlog.materiHariIni;
        }
      } else {
        sesiTerpakaiMap.set(tgl, {
          tanggal: tgl,
          guru: tlog.namaGuru || 'Tentor English',
          materi: tlog.materiHariIni || tlog.englishTopic || tlog.detail || tlog.sdTopik || 'English Course Session',
          status: rawSt,
          kategoriKuota: klas.kategori,
          potongKuota: true,
          sumber: 'Jurnal Guru',
        });
      }
    }
  }

  return Array.from(sesiTerpakaiMap.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
}

/**
 * Hitung kuota, sesi terpakai (termasuk Hadir + Alfa/Izin kelas jalan),
 * rincian kategori, sisa sesi, dan status masa aktif English Course.
 */
export function hitungKuotaEnglishCourse({
  durasiBulan = 1,
  tanggalMulai = '',
  attendanceList = [],
  teacherLogs = [],
  student = {},
  totalSesiCustom = null
} = {}) {
  const durasi = Math.max(1, parseInt(durasiBulan || 1, 10) || 1);
  const customSesi = totalSesiCustom || student?.totalSesiCustom || null;
  const totalKuota = customSesi ? Math.max(1, parseInt(customSesi, 10)) : (durasi * SESI_PER_BULAN_ENGLISH);

  const studentId = student.studentId || '';
  const docId = student.id || student.docId || '';
  const studentNama = student.nama || student.namaSiswa || '';

  const daftarSesi = ekstrakSesiEnglishSiswa({
    studentId,
    docId,
    studentNama,
    tanggalMulai,
    attendanceList,
    teacherLogs
  });

  const sesiTerpakai = daftarSesi.length;
  const hadirCount = daftarSesi.filter((s) => s.kategoriKuota === 'hadir').length;
  const tidakHadirTerpakaiCount = daftarSesi.filter((s) => s.kategoriKuota === 'tidak_hadir_kelas_jalan').length;
  const sisaSesi = Math.max(0, totalKuota - sesiTerpakai);
  const isHabis = sesiTerpakai >= totalKuota;
  const isHampirHabis = !isHabis && sisaSesi <= 2;
  const persentase = Math.min(100, Math.round((sesiTerpakai / totalKuota) * 100));

  let labelStatus = `Aktif (${sesiTerpakai}/${totalKuota} Sesi)`;
  let badgeWarna = { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };

  if (isHabis) {
    labelStatus = `🔴 HABIS (${sesiTerpakai}/${totalKuota} Sesi Selesai)`;
    badgeWarna = { bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5' };
  } else if (isHampirHabis) {
    labelStatus = `🟡 Sisa ${sisaSesi}x Pertemuan`;
    badgeWarna = { bg: '#fef3c7', color: '#b45309', border: '#fcd34d' };
  } else {
    labelStatus = `🟢 Aktif (Sisa ${sisaSesi}x)`;
  }

  return {
    durasiBulan: durasi,
    totalKuota,
    sesiTerpakai,
    hadirCount,
    tidakHadirTerpakaiCount,
    sisaSesi,
    isHabis,
    isHampirHabis,
    persentase,
    labelStatus,
    badgeWarna,
    daftarSesi
  };
}

export default {
  SESI_PER_BULAN_ENGLISH,
  isProgramEnglish,
  klasifikasiStatusKuotaEnglish,
  ekstrakSesiEnglishSiswa,
  hitungKuotaEnglishCourse
};
