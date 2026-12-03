// src/utils/analitikPendampinganUtils.js
// Utilitas murni untuk menyatukan hasil pengerjaan Kelas Pendampingan
// dari koleksi `gemilang_hasil_terbitan_siswa` dan `tryout_sesi`,
// menyaring khusus siswa kelas ujian akhir (6 SD, 9 SMP, 12 SMA/Alumni),
// serta menyusun rekomendasi pedagogis lanjut materi vs remedial bagi tentor.

export function normalisasiJenjang(raw) {
  const u = String(raw || '').trim().toUpperCase();
  if (!u) return '';
  if (u === 'UTBK' || u === 'SNBT' || u === 'SMA' || u === 'SMK' || u === 'MA' || u === 'ALUMNI') return 'SMA';
  if (u === 'SMP' || u === 'MTS') return 'SMP';
  if (u === 'SD' || u === 'MI') return 'SD';
  return u;
}

export function normalisasiNama(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalisasiId(raw) {
  return String(raw || '').trim();
}

export function ekstrakTimestampMs(doc) {
  if (!doc || typeof doc !== 'object') return 0;
  if (typeof doc.waktu === 'number' && Number.isFinite(doc.waktu)) return doc.waktu;
  if (typeof doc.waktuSelesaiMs === 'number' && Number.isFinite(doc.waktuSelesaiMs)) return doc.waktuSelesaiMs;
  if (doc.waktuSelesai && typeof doc.waktuSelesai.toMillis === 'function') return doc.waktuSelesai.toMillis();
  if (doc.waktuSelesai && typeof doc.waktuSelesai.seconds === 'number') return doc.waktuSelesai.seconds * 1000;
  if (doc.createdAt && typeof doc.createdAt.toMillis === 'function') return doc.createdAt.toMillis();
  if (doc.createdAt && typeof doc.createdAt.seconds === 'number') return doc.createdAt.seconds * 1000;
  if (typeof doc.waktu === 'string') {
    const t = Date.parse(doc.waktu);
    if (!Number.isNaN(t)) return t;
  }
  return 0;
}

/**
 * Menentukan apakah seorang siswa termasuk kelas ujian akhir untuk jenjang Pendampingan:
 * - SMP  -> KHUSUS Kelas 9 SMP / IX / MTs 9 (mengecualikan 7 SMP dan 8 SMP)
 * - SD   -> KHUSUS Kelas 6 SD / VI / MI 6 (mengecualikan 1-5 SD)
 * - SMA  -> KHUSUS Kelas 12 SMA / XII / Alumni / Gap Year / UTBK (mengecualikan 10-11 SMA)
 */
export function isKelasUjianAkhir(siswa, targetJenjang) {
  const tj = normalisasiJenjang(targetJenjang || 'SMP');
  const teksKelas = `${siswa?.kelasSekolah || ''} ${siswa?.kelas || ''} ${siswa?.program || ''}`.trim();
  const upper = teksKelas.toUpperCase();
  const jenjangSiswa = normalisasiJenjang(siswa?.jenjang);

  if (tj === 'SMP') {
    // Pastikan bukan 7 SMP atau 8 SMP
    if (/(?:^|[^0-9])(7|8)(?:[^0-9]|$)/.test(upper) && !/(?:^|[^0-9])9(?:[^0-9]|$)/.test(upper)) {
      return false;
    }
    if (/\b(VII|VIII)\b/.test(upper) && !/\bIX\b/.test(upper)) {
      return false;
    }
    if (/(?:^|[^0-9])9(?:[A-Z]|SMP|MTS|\s|$)/.test(upper) || /\bIX\b/.test(upper) || /KELAS\s*9/.test(upper)) {
      return true;
    }
    return false;
  }

  if (tj === 'SD') {
    if (/(?:^|[^0-9])([1-5])(?:[^0-9]|$)/.test(upper) && !/(?:^|[^0-9])6(?:[^0-9]|$)/.test(upper)) {
      return false;
    }
    if (/\b(VII|VIII|IX|X|XI|XII)\b/.test(upper)) {
      return false;
    }
    if (/(?:^|[^0-9])6(?:[A-Z]|SD|MI|\s|$)/.test(upper) || /\bVI\b/.test(upper) || /KELAS\s*6/.test(upper)) {
      return true;
    }
    return false;
  }

  if (tj === 'SMA') {
    if (/(?:^|[^0-9])(10|11)(?:[^0-9]|$)/.test(upper) && !/(?:^|[^0-9])12(?:[^0-9]|$)/.test(upper)) {
      return false;
    }
    if (/\b(X|XI)\b/.test(upper) && !/\bXII\b/.test(upper)) {
      return false;
    }
    if (
      /(?:^|[^0-9])12(?:[A-Z]|SMA|SMK|MA|\s|$)/.test(upper) ||
      /\bXII\b/.test(upper) ||
      /KELAS\s*12/.test(upper) ||
      /\b(ALUMNI|GAP\s*YEAR|UTBK|SNBT)\b/.test(upper)
    ) {
      return true;
    }
    return jenjangSiswa === 'SMA' && /UTBK|SNBT|ALUMNI/.test(upper);
  }

  return true;
}

export function isJenjangSama(siswa, targetJenjang) {
  const tj = normalisasiJenjang(targetJenjang || 'SMP');
  const js = normalisasiJenjang(siswa?.jenjang);
  const gabungan = `${siswa?.kelasSekolah || ''} ${siswa?.kelas || ''} ${siswa?.jenjang || ''}`;
  if (tj === 'SMP') {
    return Boolean(siswa?.isSmp) || js === 'SMP' || /\b(7|8|9|VII|VIII|IX|SMP|MTS)\b/i.test(gabungan);
  }
  if (tj === 'SMA') {
    return Boolean(siswa?.isSma) || js === 'SMA' || /\b(10|11|12|X|XI|XII|SMA|SMK|MA|UTBK|SNBT|ALUMNI)\b/i.test(gabungan);
  }
  if (tj === 'SD') {
    return Boolean(siswa?.isSd) || js === 'SD' || /\b(1|2|3|4|5|6|SD|MI)\b/i.test(gabungan);
  }
  return true;
}

export function labelKelasUjianAkhir(jenjangAktif) {
  const j = normalisasiJenjang(jenjangAktif || 'SMP');
  if (j === 'SMP') return 'Khusus Kelas 9 SMP (TKA SMP)';
  if (j === 'SD') return 'Khusus Kelas 6 SD (TKA SD)';
  if (j === 'SMA') return 'Khusus Kelas 12 SMA / Alumni (UTBK)';
  return 'Kelas Ujian Akhir';
}

export function deteksiKunciMapel(teks, kode) {
  const k = String(kode || '').trim().toUpperCase();
  const t = String(teks || '').trim().toLowerCase();

  if (k === 'BIN' || k === 'BIN_SMP' || k === 'BIN_SD' || k === 'LBIN' || k === 'LBI_ID') return 'BIN';
  if (k === 'PK') return 'PK';
  if (k === 'PM') return 'PM';
  if (k === 'PU') return 'PU';
  if (k === 'PBM') return 'PBM';
  if (k === 'PPU') return 'PPU';
  if (k === 'BIG' || k === 'LBI' || k === 'ING') return 'BIG';
  if (k === 'IPA' || k === 'IPA_SMP' || k === 'IPA_SD') return 'IPA';
  if (k === 'MTK' || k === 'MTK_SMP' || k === 'MTK_SD' || k === 'MATEMATIKA') return 'MTK';

  if (t.includes('penalaran matematika') || /\bpm\b/.test(t)) return 'PM';
  if (t.includes('pengetahuan kuantitatif') || t.includes('kuantitatif') || /\bpk\b/.test(t)) return 'PK';
  if (t.includes('penalaran umum') || /\bpu\b/.test(t)) return 'PU';
  if (t.includes('bacaan') || t.includes('menulis') || /\bpbm\b/.test(t)) return 'PBM';
  if (t.includes('pemahaman umum') || /\bppu\b/.test(t)) return 'PPU';
  if (t.includes('indonesia') || /\bbin\b/.test(t) || t.includes('literasi bahasa indonesia')) return 'BIN';
  if (t.includes('inggris') || /\bbig\b/.test(t) || /\blbi\b/.test(t)) return 'BIG';
  if (t.includes('ipa') || t.includes('sains') || t.includes('fisika') || t.includes('biologi') || t.includes('kimia')) return 'IPA';
  if (t.includes('matematika') || /\bmtk\b/.test(t) || t.includes('bilangan') || t.includes('aljabar') || t.includes('geometri')) return 'MTK';

  return '';
}

export function cocokMapelDanJenjang(item, mapelAktif, jenjangAktif, paketTerbitanMap) {
  const pktRef = item?.paketId && paketTerbitanMap ? paketTerbitanMap.get(item.paketId) : null;
  const targetJenjang = normalisasiJenjang(jenjangAktif || 'SMP');

  // Saring jenjang bila diketahui secara eksplisit agar hasil SD tidak masuk ke SMP dan sebaliknya
  const itemJenjangRaw = pktRef?.jenjang || item?.jenjang || '';
  let itemJenjang = normalisasiJenjang(itemJenjangRaw);
  if (!itemJenjang) {
    const judulLower = String(item?.paketJudul || '').toLowerCase();
    if (/\bsmp\b|\bmts\b|\b9\s*smp\b/.test(judulLower)) itemJenjang = 'SMP';
    else if (/\bsd\b|\bmi\b|\b6\s*sd\b/.test(judulLower)) itemJenjang = 'SD';
    else if (/\bsma\b|\butbk\b|\bsnbt\b|\b12\s*sma\b/.test(judulLower)) itemJenjang = 'SMA';
  }
  if (itemJenjang && targetJenjang && itemJenjang !== targetJenjang) {
    return false;
  }

  const targetMapel = deteksiKunciMapel(mapelAktif || 'Matematika', '');
  const teksItem = `${pktRef?.mapel || ''} ${pktRef?.subtes || ''} ${item?.mapel || ''} ${item?.subtes || ''} ${item?.paketJudul || ''}`;
  const kodeItem = pktRef?.subtesKode || item?.subtesKode || '';
  const itemMapel = deteksiKunciMapel(teksItem, kodeItem);

  if (targetMapel && itemMapel) {
    return targetMapel === itemMapel;
  }
  // Fallback bila target Matematika dan item tidak bertanda mapel lain
  if (targetMapel === 'MTK' && !itemMapel) {
    return true;
  }
  return false;
}

export function normalisasiSesiTryoutKeAttempt(doc, paketTerbitanMap) {
  if (!doc || typeof doc !== 'object') return null;
  const paketId = String(doc.paketId || '').trim();
  const sumber = String(doc.sumber || '').trim().toLowerCase();
  const isTerbitan = Boolean(
    doc.isPaketTerbitan ||
    paketId.startsWith('pendampingan_') ||
    (paketId && paketTerbitanMap && paketTerbitanMap.has(paketId))
  );

  // Hanya ambil sesi dari Kelas Pendampingan (`menu_jalur`) atau yang cocok dengan paket terbitan
  if (sumber !== 'menu_jalur' && !isTerbitan && !paketId.startsWith('jalur_')) {
    return null;
  }

  // Kecualikan latihan bebas/kilat kecuali memang tidak ada tanda lain?
  // Tandai jenisLatihan agar tentor bisa membedakan Paket Terbitan vs Latihan Mandiri
  const isKilat = paketId.startsWith('kilat_');
  const isBebas = paketId.startsWith('bebas_');
  const jenisLatihan = isTerbitan ? 'paket_terbitan' : (isKilat ? 'latihan_mingguan' : (isBebas ? 'latihan_bebas' : 'latihan_bab'));

  const total = Number(doc.totalSoal ?? doc.total ?? 0);
  const benar = Number(doc.benarCount ?? doc.benar ?? 0);
  const skorRaw = doc.totalSkorPersen ?? doc.skor;
  const skor = skorRaw != null && Number.isFinite(Number(skorRaw))
    ? Math.round(Number(skorRaw))
    : (total > 0 ? Math.round((benar / total) * 100) : 0);

  const durasiDetik = Number(doc.durasiDetik || 0);
  const durasiMenit = doc.durasiMenit != null
    ? Number(doc.durasiMenit)
    : (durasiDetik > 0 ? Math.max(1, Math.round(durasiDetik / 60)) : null);

  const pktRef = paketId && paketTerbitanMap ? paketTerbitanMap.get(paketId) : null;
  const paketJudulBersih = pktRef?.judulPaket || pktRef?.judul || String(doc.paketJudul || '').replace(/^[^•]+•\s*/, '').trim() || doc.paketJudul || 'Latihan Pendampingan';

  return {
    sumberData: 'tryout_sesi',
    docId: doc.docId || doc.id || '',
    clientSubmitId: String(doc.clientSubmitId || '').trim(),
    studentId: normalisasiId(doc.studentId),
    studentDocId: normalisasiId(doc.studentDocId),
    studentNama: String(doc.studentNama || doc.nama || '').trim(),
    kelas: String(doc.kelas || doc.kelasSekolah || '').trim(),
    jenjang: String(doc.jenjang || pktRef?.jenjang || '').trim(),
    paketId,
    paketJudul: paketJudulBersih,
    mapel: doc.mapel || pktRef?.mapel || pktRef?.subtes || '',
    subtes: doc.subtes || pktRef?.subtes || '',
    subtesKode: doc.subtesKode || pktRef?.subtesKode || '',
    babNomor: Number(doc.babNomor || pktRef?.babNomor || 1),
    namaBab: doc.namaBab || pktRef?.bab || '',
    skor,
    benar,
    total,
    durasiDetik,
    durasiMenit,
    butirSalah: Array.isArray(doc.butirSalah) ? doc.butirSalah : [],
    isPaketTerbitan: isTerbitan,
    jenisLatihan,
    waktu: ekstrakTimestampMs(doc),
  };
}

export function normalisasiHasilTerbitanKeAttempt(doc, paketTerbitanMap) {
  if (!doc || typeof doc !== 'object') return null;
  const paketId = String(doc.paketId || '').trim();
  const pktRef = paketId && paketTerbitanMap ? paketTerbitanMap.get(paketId) : null;
  const isTerbitan = Boolean(
    doc.isPaketTerbitan ||
    paketId.startsWith('pendampingan_') ||
    (paketId && paketTerbitanMap && paketTerbitanMap.has(paketId))
  );
  const isKilat = paketId.startsWith('kilat_');
  const isBebas = paketId.startsWith('bebas_');
  const jenisLatihan = isTerbitan ? 'paket_terbitan' : (isKilat ? 'latihan_mingguan' : (isBebas ? 'latihan_bebas' : 'latihan_bab'));

  const total = Number(doc.total ?? doc.totalSoal ?? 0);
  const benar = Number(doc.benar ?? doc.benarCount ?? 0);
  const skor = doc.skor != null && Number.isFinite(Number(doc.skor))
    ? Math.round(Number(doc.skor))
    : (total > 0 ? Math.round((benar / total) * 100) : 0);

  const durasiDetik = Number(doc.durasiDetik || 0);
  const durasiMenit = doc.durasiMenit != null
    ? Number(doc.durasiMenit)
    : (durasiDetik > 0 ? Math.max(1, Math.round(durasiDetik / 60)) : null);

  return {
    sumberData: 'hasil_terbitan',
    docId: doc.docId || doc.id || '',
    clientSubmitId: String(doc.clientSubmitId || '').trim(),
    studentId: normalisasiId(doc.studentId),
    studentDocId: normalisasiId(doc.studentDocId),
    studentNama: String(doc.studentNama || doc.nama || '').trim(),
    kelas: String(doc.kelas || doc.kelasSekolah || '').trim(),
    jenjang: String(doc.jenjang || pktRef?.jenjang || '').trim(),
    paketId,
    paketJudul: pktRef?.judulPaket || pktRef?.judul || doc.paketJudul || 'Paket Latihan',
    mapel: doc.mapel || pktRef?.mapel || pktRef?.subtes || '',
    subtes: doc.subtes || pktRef?.subtes || '',
    subtesKode: doc.subtesKode || pktRef?.subtesKode || '',
    babNomor: Number(doc.babNomor || pktRef?.babNomor || 1),
    namaBab: doc.namaBab || pktRef?.bab || '',
    skor,
    benar,
    total,
    durasiDetik,
    durasiMenit,
    butirSalah: Array.isArray(doc.butirSalah) ? doc.butirSalah : [],
    isPaketTerbitan: isTerbitan,
    jenisLatihan,
    waktu: ekstrakTimestampMs(doc),
  };
}

function cocokFilterPaket(attempt, filterPaketId, paketTerbitanMap) {
  if (!filterPaketId || filterPaketId === 'semua') return true;
  if (filterPaketId === 'terbitan_only') {
    return attempt.isPaketTerbitan;
  }
  if (attempt.paketId && attempt.paketId === filterPaketId) return true;
  const pktTarget = paketTerbitanMap ? paketTerbitanMap.get(filterPaketId) : null;
  if (pktTarget) {
    const jTarget = String(pktTarget.judulPaket || pktTarget.judul || '').trim().toLowerCase();
    const jAttempt = String(attempt.paketJudul || '').trim().toLowerCase();
    if (jTarget && jAttempt && (jAttempt === jTarget || jAttempt.includes(jTarget) || jTarget.includes(jAttempt))) {
      return true;
    }
  }
  return false;
}

/**
 * Menggabungkan hasil pengerjaan dari `gemilang_hasil_terbitan_siswa` dan `tryout_sesi`,
 * melakukan deduplikasi attempt kembar (yang ditulis berbarengan ke 2 koleksi),
 * lalu mencocokkannya dengan roster siswa aktif (berdasarkan docId, studentId, atau nama).
 */
export function gabungHasilPendampinganDenganRoster({
  hasilTerbitanList = [],
  tryoutSesiList = [],
  daftarTerbitan = [],
  rosterDb = [],
  mapelAktif = 'Matematika',
  jenjangAktif = 'SMP',
  filterPaketId = 'semua',
}) {
  const paketTerbitanMap = new Map();
  (daftarTerbitan || []).forEach((p) => {
    if (!p) return;
    if (p.id) paketTerbitanMap.set(String(p.id), p);
    if (p.docId) paketTerbitanMap.set(String(p.docId), p);
  });

  // 1. Kumpulkan semua attempt relevan dari kedua sumber
  const mentah = [];
  (hasilTerbitanList || []).forEach((d) => {
    const a = normalisasiHasilTerbitanKeAttempt(d, paketTerbitanMap);
    if (a) mentah.push(a);
  });
  (tryoutSesiList || []).forEach((d) => {
    const a = normalisasiSesiTryoutKeAttempt(d, paketTerbitanMap);
    if (a) mentah.push(a);
  });

  // 2. Saring berdasarkan mapel, jenjang, dan filter paket
  const tersaring = mentah.filter(
    (a) =>
      cocokMapelDanJenjang(a, mapelAktif, jenjangAktif, paketTerbitanMap) &&
      cocokFilterPaket(a, filterPaketId, paketTerbitanMap)
  );

  // 3. Index lookup roster siswa
  const byDocId = new Map();
  const byStudentId = new Map();
  const byNama = new Map();
  (rosterDb || []).forEach((s) => {
    if (s.id) byDocId.set(normalisasiId(s.id), s);
    if (s.studentId) byStudentId.set(normalisasiId(s.studentId), s);
    const nm = normalisasiNama(s.nama);
    if (nm && !byNama.has(nm)) byNama.set(nm, s);
  });

  const cariSiswaRoster = (attempt) => {
    if (attempt.studentDocId && byDocId.has(attempt.studentDocId)) return byDocId.get(attempt.studentDocId);
    if (attempt.studentId && byDocId.has(attempt.studentId)) return byDocId.get(attempt.studentId);
    if (attempt.studentId && byStudentId.has(attempt.studentId)) return byStudentId.get(attempt.studentId);
    const nm = normalisasiNama(attempt.studentNama);
    if (nm && byNama.has(nm)) return byNama.get(nm);
    return null;
  };

  // 4. Kelompokkan attempt per siswa & deduplikasi write ganda (hasil_terbitan + tryout_sesi dalam 2 menit)
  const attemptsPerKey = new Map();
  const metadataLuarRoster = new Map();

  tersaring.forEach((a) => {
    const matched = cariSiswaRoster(a);
    const key = matched
      ? `roster:${matched.id}`
      : `ext:${a.studentId || a.studentDocId || normalisasiNama(a.studentNama) || a.docId}`;

    if (!matched && !metadataLuarRoster.has(key)) {
      metadataLuarRoster.set(key, {
        id: a.studentDocId || a.studentId || key,
        studentId: a.studentId || a.studentDocId || key,
        nama: a.studentNama || `Siswa (${a.studentId || 'Tanpa Nama'})`,
        kelas: a.kelas || '-',
        kelasSekolah: a.kelas || '',
        jenjang: normalisasiJenjang(a.jenjang || jenjangAktif),
        isSmp: normalisasiJenjang(a.jenjang || jenjangAktif) === 'SMP',
        isSma: normalisasiJenjang(a.jenjang || jenjangAktif) === 'SMA',
        isSd: normalisasiJenjang(a.jenjang || jenjangAktif) === 'SD',
        diLuarRosterAktif: true,
      });
    }

    if (!attemptsPerKey.has(key)) attemptsPerKey.set(key, []);
    const list = attemptsPerKey.get(key);

    // Cek duplikat kembar (clientSubmitId sama ATAU paket sama + skor+benar+total sama dalam rentang 120 detik)
    const idxDup = list.findIndex((existing) => {
      if (existing.clientSubmitId && a.clientSubmitId && existing.clientSubmitId === a.clientSubmitId) {
        return true;
      }
      const selisihMs = Math.abs((existing.waktu || 0) - (a.waktu || 0));
      const samaWaktu = selisihMs <= 120000;
      const samaPaket = existing.paketId && a.paketId ? existing.paketId === a.paketId : true;
      const samaSkor = existing.skor === a.skor && existing.benar === a.benar && existing.total === a.total;
      return samaWaktu && samaPaket && samaSkor;
    });

    if (idxDup >= 0) {
      // Pertahankan record yang lebih kaya (punya butirSalah atau berasal dari hasil_terbitan)
      const ex = list[idxDup];
      const aLebihKaya =
        (a.butirSalah.length > ex.butirSalah.length) ||
        (a.sumberData === 'hasil_terbitan' && ex.sumberData !== 'hasil_terbitan' && a.butirSalah.length >= ex.butirSalah.length);
      if (aLebihKaya) {
        list[idxDup] = {
          ...ex,
          ...a,
          durasiMenit: a.durasiMenit ?? ex.durasiMenit,
          durasiDetik: a.durasiDetik || ex.durasiDetik,
        };
      } else if (!ex.durasiMenit && a.durasiMenit) {
        list[idxDup] = { ...ex, durasiMenit: a.durasiMenit, durasiDetik: a.durasiDetik };
      }
    } else {
      list.push(a);
    }
  });

  // 5. Susun daftar akhir siswa dari roster + siswa luar roster yang punya skor
  const buatBarisSiswa = (s, attempts) => {
    if (!attempts || attempts.length === 0) {
      return {
        ...s,
        bab1: null,
        skorTerakhir: null,
        skorTerbaik: null,
        benar: null,
        total: null,
        durasiMenit: null,
        waktu: null,
        jumlahPercobaan: 0,
        riwayatPercobaan: [],
        riwayatPutaran: [],
        skorAwal: null,
        deltaSkorTerakhir: null,
        paketJudul: '',
        paketId: '',
        isPaketTerbitan: false,
        butirSalah: [],
        tuntasBab1: false,
        sudahMengerjakan: false,
        kategoriStatus: 'belum',
        rekomendasiSiswa: 'Belum Mengerjakan',
        kendala: 'Menunggu pengerjaan siswa di aplikasi',
      };
    }

    // Urutkan terbaru dulu; jika ada paket terbitan & latihan mandiri dalam mode 'semua',
    // prioritaskan paket terbitan sebagai nilai utama Bab 1!
    const urut = [...attempts].sort((a, b) => (b.waktu || 0) - (a.waktu || 0));
    const attemptsTerbitan = urut.filter((a) => a.isPaketTerbitan);
    const sumberUtama = attemptsTerbitan.length > 0 ? attemptsTerbitan : urut;
    const terbaru = sumberUtama[0];
    const kronologis = [...sumberUtama].reverse();
    const riwayatPutaran = kronologis.map((item, idx) => {
      const sk = Number(item.skor || 0);
      const prevSk = idx > 0 ? Number(kronologis[idx - 1].skor || 0) : null;
      return {
        putaranKe: idx + 1,
        skor: sk,
        benar: item.benar ?? null,
        total: item.total ?? null,
        waktu: item.waktu || 0,
        durasiMenit: item.durasiMenit ?? null,
        paketJudul: item.paketJudul || '',
        delta: prevSk != null ? sk - prevSk : null,
      };
    });
    const skorAwal = riwayatPutaran.length > 0 ? riwayatPutaran[0].skor : null;
    const deltaSkorTerakhir = riwayatPutaran.length >= 2
      ? riwayatPutaran[riwayatPutaran.length - 1].delta
      : null;
    const skorTerbaik = Math.max(...sumberUtama.map((a) => Number(a.skor || 0)));
    const skorUtama = Number(terbaru.skor || 0);
    const isTuntas = skorUtama >= 75;

    let kategoriStatus = 'remedial';
    let rekomendasiSiswa = 'Wajib Remedial';
    if (skorUtama >= 85) {
      kategoriStatus = 'sangat_paham';
      rekomendasiSiswa = 'Siap Lanjut (Sangat Paham)';
    } else if (skorUtama >= 75) {
      kategoriStatus = 'tuntas';
      rekomendasiSiswa = 'Siap Lanjut Bab 2';
    } else if (skorUtama >= 60) {
      kategoriStatus = 'hampir_tuntas';
      rekomendasiSiswa = 'Bedah Soal Salah';
    }

    let kendalaText = '-';
    if (terbaru.butirSalah && terbaru.butirSalah.length > 0) {
      const daftarTopik = [...new Set(terbaru.butirSalah.map((b) => b.topik || b.kode).filter(Boolean))].slice(0, 3);
      const daftarKode = terbaru.butirSalah.map((b) => b.kode || (b.nomor ? `No.${b.nomor}` : '')).filter(Boolean).slice(0, 4);
      kendalaText = isTuntas
        ? `Cukup mantap · cek ringan: ${daftarKode.join(', ')}`
        : `${terbaru.butirSalah.length} soal belum tepat (${daftarKode.join(', ')})${daftarTopik.length ? ` · ${daftarTopik.join(', ')}` : ''}`;
    } else if (!isTuntas) {
      const salahCount = terbaru.total > 0 ? Math.max(0, terbaru.total - terbaru.benar) : null;
      kendalaText = salahCount != null
        ? `${salahCount} dari ${terbaru.total} soal belum tepat · butuh bedah konsep & drill remedial (${mapelAktif})`
        : `Skor di bawah KKM 75 · butuh drill remedial konsep dasar (${mapelAktif})`;
    } else {
      kendalaText = terbaru.total > 0
        ? `Tuntas (${terbaru.benar}/${terbaru.total} benar) · siap lanjut materi berikutnya`
        : 'Tuntas memenuhi KKM ≥ 75';
    }

    return {
      ...s,
      bab1: skorUtama,
      skorTerakhir: skorUtama,
      skorTerbaik,
      benar: terbaru.benar,
      total: terbaru.total,
      durasiMenit: terbaru.durasiMenit,
      waktu: terbaru.waktu,
      jumlahPercobaan: sumberUtama.length,
      totalSemuaSesi: urut.length,
      riwayatPercobaan: urut,
      riwayatPutaran,
      skorAwal,
      deltaSkorTerakhir,
      paketJudul: terbaru.paketJudul || '',
      paketId: terbaru.paketId || '',
      isPaketTerbitan: terbaru.isPaketTerbitan,
      jenisLatihan: terbaru.jenisLatihan,
      sumberData: terbaru.sumberData,
      butirSalah: terbaru.butirSalah || [],
      tuntasBab1: isTuntas,
      sudahMengerjakan: true,
      kategoriStatus,
      rekomendasiSiswa,
      kendala: kendalaText,
    };
  };

  const hasilAkhir = [];
  (rosterDb || []).forEach((s) => {
    const key = `roster:${s.id}`;
    hasilAkhir.push(buatBarisSiswa(s, attemptsPerKey.get(key) || []));
  });
  metadataLuarRoster.forEach((s, key) => {
    hasilAkhir.push(buatBarisSiswa(s, attemptsPerKey.get(key) || []));
  });

  return hasilAkhir;
}

/**
 * Menghitung ringkasan analitik lengkap & rekomendasi pedagogis untuk tentor:
 * apakah kelas sudah siap lanjut ke Bab berikutnya atau harus ditahan untuk bedah soal / remedial.
 */
export function hitungRingkasanAnalitikKelas(cohortAktif = [], mapelAktif = 'Matematika', statusRemedialSelesai = false) {
  const totalSiswa = cohortAktif.length;
  const siswaSudah = cohortAktif.filter((s) => s.sudahMengerjakan && s.bab1 != null);
  const siswaBelum = cohortAktif.filter((s) => !s.sudahMengerjakan || s.bab1 == null);

  const sudahMengerjakanCount = siswaSudah.length;
  const belumMengerjakanCount = siswaBelum.length;
  const persenPartisipasi = totalSiswa > 0 ? Math.round((sudahMengerjakanCount / totalSiswa) * 100) : 0;

  const skorList = siswaSudah.map((s) => Number(s.bab1 || 0)).sort((a, b) => a - b);
  const rataRataSkor = sudahMengerjakanCount > 0
    ? Math.round(skorList.reduce((acc, v) => acc + v, 0) / sudahMengerjakanCount)
    : 0;
  const skorTertinggi = sudahMengerjakanCount > 0 ? skorList[skorList.length - 1] : 0;
  const skorTerendah = sudahMengerjakanCount > 0 ? skorList[0] : 0;
  const medianSkor = sudahMengerjakanCount > 0
    ? (skorList.length % 2 === 1
      ? skorList[Math.floor(skorList.length / 2)]
      : Math.round((skorList[skorList.length / 2 - 1] + skorList[skorList.length / 2]) / 2))
    : 0;

  const siswaSangatPaham = siswaSudah.filter((s) => s.bab1 >= 85);
  const siswaTuntasCukup = siswaSudah.filter((s) => s.bab1 >= 75 && s.bab1 < 85);
  const siswaTuntas = siswaSudah.filter((s) => s.bab1 >= 75);
  const siswaHampirTuntas = siswaSudah.filter((s) => s.bab1 >= 60 && s.bab1 < 75);
  const siswaRemedialBerat = siswaSudah.filter((s) => s.bab1 < 60);
  const siswaRemedial = siswaSudah.filter((s) => s.bab1 < 75);

  const totalTuntas = siswaTuntas.length;
  const butuhRemedialCount = siswaRemedial.length;
  const persenKetuntasan = sudahMengerjakanCount > 0
    ? Math.round((totalTuntas / sudahMengerjakanCount) * 100)
    : 0;

  // Agregasi topik / butir paling sering salah dari seluruh siswa yang mengerjakan
  const mapTopikSalah = new Map();
  siswaSudah.forEach((s) => {
    if (!Array.isArray(s.butirSalah)) return;
    s.butirSalah.forEach((b) => {
      const label = String(b?.topik || b?.kode || '').trim();
      if (!label) return;
      const cur = mapTopikSalah.get(label) || { label, jumlahSalah: 0, siswa: [] };
      cur.jumlahSalah += 1;
      if (!cur.siswa.includes(s.nama)) cur.siswa.push(s.nama);
      mapTopikSalah.set(label, cur);
    });
  });
  const topikKendalaTerbanyak = [...mapTopikSalah.values()]
    .sort((a, b) => b.jumlahSalah - a.jumlahSalah)
    .slice(0, 5);

  // Bagan 1: Distribusi Sebaran Nilai Kelas (5 rentang dengan batas KKM 75)
  const distribusiSkor = [
    {
      kode: 'sangat_rendah',
      label: '< 40',
      keterangan: 'Perlu bimbingan intensif',
      diAtasKkm: false,
      warna: '#dc2626',
      bg: '#fee2e2',
      jumlah: siswaSudah.filter((s) => s.bab1 < 40).length,
    },
    {
      kode: 'rendah',
      label: '40 – 59',
      keterangan: 'Belum paham konsep dasar',
      diAtasKkm: false,
      warna: '#ef4444',
      bg: '#fee2e2',
      jumlah: siswaSudah.filter((s) => s.bab1 >= 40 && s.bab1 < 60).length,
    },
    {
      kode: 'hampir',
      label: '60 – 74',
      keterangan: 'Mendekati KKM (bedah salah)',
      diAtasKkm: false,
      warna: '#f97316',
      bg: '#ffedd5',
      jumlah: siswaSudah.filter((s) => s.bab1 >= 60 && s.bab1 < 75).length,
    },
    {
      kode: 'tuntas',
      label: '75 – 84',
      keterangan: 'Tuntas KKM',
      diAtasKkm: true,
      warna: '#2563eb',
      bg: '#dbeafe',
      jumlah: siswaSudah.filter((s) => s.bab1 >= 75 && s.bab1 < 85).length,
    },
    {
      kode: 'sangat_paham',
      label: '85 – 100',
      keterangan: 'Sangat paham',
      diAtasKkm: true,
      warna: '#16a34a',
      bg: '#dcfce7',
      jumlah: siswaSudah.filter((s) => s.bab1 >= 85).length,
    },
  ].map((d) => ({
    ...d,
    persen: sudahMengerjakanCount > 0 ? Math.round((d.jumlah / sudahMengerjakanCount) * 100) : 0,
  }));

  // Bagan 2: Tren Perkembangan Kelas Antar Putaran (Putaran 1, Putaran 2, Putaran 3...)
  const mapPutaran = new Map();
  siswaSudah.forEach((s) => {
    const riw = Array.isArray(s.riwayatPutaran) && s.riwayatPutaran.length > 0
      ? s.riwayatPutaran
      : [{ putaranKe: 1, skor: Number(s.bab1 || 0) }];
    riw.forEach((r) => {
      const pk = Number(r.putaranKe || 1);
      if (!mapPutaran.has(pk)) mapPutaran.set(pk, []);
      mapPutaran.get(pk).push(Number(r.skor || 0));
    });
  });
  const trenPutaran = [...mapPutaran.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([putaranKe, scores]) => {
      const avg = Math.round(scores.reduce((acc, v) => acc + v, 0) / Math.max(1, scores.length));
      const tuntasN = scores.filter((v) => v >= 75).length;
      return {
        putaranKe,
        jumlahSiswa: scores.length,
        rataRata: avg,
        jumlahTuntas: tuntasN,
        persenTuntas: Math.round((tuntasN / Math.max(1, scores.length)) * 100),
      };
    });

  // Bagan 3: Peta Skor Per Siswa (terendah -> tertinggi) untuk tampilan grafik batang
  const petaSiswa = [...siswaSudah]
    .sort((a, b) => (a.bab1 || 0) - (b.bab1 || 0))
    .map((s) => {
      const parts = String(s.nama || 'Siswa').trim().split(/\s+/);
      const namaPendek = parts.length >= 2 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
      return {
        id: s.id,
        nama: s.nama,
        namaPendek,
        skorAwal: s.skorAwal != null ? s.skorAwal : s.bab1,
        skorTerakhir: s.bab1,
        jumlahPercobaan: s.jumlahPercobaan || 1,
        delta: s.deltaSkorTerakhir,
        tuntas: s.bab1 >= 75,
      };
    });

  // Keputusan pedagogis untuk tentor (Berbasis Ketuntasan Kelas Bersama, bukan Try Out)
  let keputusan;
  if (sudahMengerjakanCount === 0) {
    keputusan = {
      kode: 'BELUM_ADA_DATA',
      label: 'BELUM ADA PENGERJAAN',
      badgeBg: '#475569',
      bg: '#f8fafc',
      border: '#cbd5e1',
      textColor: '#334155',
      judul: 'Menunggu Siswa Mengerjakan Paket Latihan',
      penjelasan: `Belum ada pengerjaan ${mapelAktif} yang masuk dari ${totalSiswa} siswa kelas ujian akhir. Pastikan paket terbitan berstatus aktif dan siswa sudah membukanya di menu Kelas Pendampingan.`,
      langkahTentor: 'Arahkan siswa membuka menu Kelas Pendampingan → Latihan Bersama Tentor, lalu klik "Sinkronkan Realtime".',
    };
  } else if (statusRemedialSelesai || (persenKetuntasan >= 75 && (persenPartisipasi >= 50 || totalSiswa <= 3))) {
    const catatanTambahan = [];
    if (butuhRemedialCount > 0) {
      catatanTambahan.push(`${butuhRemedialCount} siswa yang masih di bawah KKM (${siswaRemedial.slice(0, 3).map((s) => s.nama).join(', ')}${butuhRemedialCount > 3 ? ', dll.' : ''}) tetap dibimbing sebentar di awal sesi.`);
    }
    if (belumMengerjakanCount > 0) {
      catatanTambahan.push(`${belumMengerjakanCount} siswa belum mengumpulkan agar menyusul.`);
    }
    keputusan = {
      kode: 'LANJUT',
      label: 'KELAS TUNTAS · SIAP LANJUT BAB 2',
      badgeBg: '#16a34a',
      bg: '#f0fdf4',
      border: '#22c55e',
      textColor: '#166534',
      judul: `✅ Status Kelas: Tuntas (${persenKetuntasan}% Mencapai KKM ≥ 75) — Siap Lanjut Bab Berikutnya`,
      penjelasan: `${totalTuntas} dari ${sudahMengerjakanCount} siswa telah mencapai KKM ≥ 75 (rata-rata kelas ${rataRataSkor}/100, partisipasi ${persenPartisipasi}%). Pemahaman kelas di Bab ini sudah cukup kuat. ${catatanTambahan.join(' ')}`,
      langkahTentor: 'Silakan lanjut membuka & meracik materi Bab 2 bersama seluruh kelas pada pertemuan berikutnya.',
    };
  } else if (persenKetuntasan >= 75 && persenPartisipasi < 50) {
    keputusan = {
      kode: 'LANJUT_BERSYARAT',
      label: 'SKOR TUNTAS · TUNGGU PARTISIPASI',
      badgeBg: '#0284c7',
      bg: '#f0f9ff',
      border: '#38bdf8',
      textColor: '#0c4a6e',
      judul: `🔵 Skor Sudah Tuntas (${persenKetuntasan}%), tetapi Baru ${sudahMengerjakanCount}/${totalSiswa} Siswa (${persenPartisipasi}%) Mengerjakan`,
      penjelasan: `Siswa yang sudah mengumpulkan rata-rata sudah tuntas (${rataRataSkor}/100), namun masih ada ${belumMengerjakanCount} siswa yang belum mengerjakan sehingga belum mewakili satu kelas penuh.`,
      langkahTentor: `Ajak ${belumMengerjakanCount} siswa yang belum mengerjakan agar menyelesaikan paket ini dulu sebelum kelas resmi pindah ke Bab 2.`,
    };
  } else {
    keputusan = {
      kode: 'TAHAN_REMEDIAL',
      label: 'KELAS BELUM TUNTAS · TAHAN BAB INI',
      badgeBg: '#ea580c',
      bg: '#fff7ed',
      border: '#f97316',
      textColor: '#9a3412',
      judul: `🟠 Status Kelas Bab Ini: Belum Tuntas (Baru ${totalTuntas}/${sudahMengerjakanCount} Siswa ≥ KKM 75 · Rata-rata ${rataRataSkor})`,
      penjelasan: `Karena masih banyak nilai merah (${butuhRemedialCount} siswa < 75), sistem menetapkan seluruh kelas BELUM TUNTAS Bab ini dan menahan perpindahan ke Bab 2. Semua siswa belajar pelan-pelan bersama tentor sampai pemahaman kelas benar-benar matang.`,
      langkahTentor: 'Pertemuan berikutnya: bedah soal bersama di papan tulis, lalu pilih (1) Buka Ulang Paket Soal Sama agar semua siswa menaikkan nilainya dengan riwayat tetap tercatat, atau (2) Terbitkan Paket Baru Bab Ini dengan soal berbeda untuk seluruh kelas.',
    };
  }

  return {
    totalSiswa,
    sudahMengerjakanCount,
    belumMengerjakanCount,
    persenPartisipasi,
    rataRataSkor,
    skorTertinggi,
    skorTerendah,
    medianSkor,
    sangatPahamCount: siswaSangatPaham.length,
    tuntasCukupCount: siswaTuntasCukup.length,
    totalTuntas,
    hampirTuntasCount: siswaHampirTuntas.length,
    perluRemedialBeratCount: siswaRemedialBerat.length,
    butuhRemedialCount,
    persenKetuntasan,
    kelasTuntasMemenuhi: sudahMengerjakanCount > 0 && (statusRemedialSelesai || persenKetuntasan >= 75),
    siswaTuntas,
    siswaRemedial,
    siswaBelum,
    topikKendalaTerbanyak,
    bagan: {
      distribusiSkor,
      trenPutaran,
      petaSiswa,
    },
    keputusan,
  };
}

export function urutkanSiswaAnalitik(list = []) {
  // Urutan paling membantu tentor:
  // 1) Sudah mengerjakan & di bawah KKM (terendah dulu -> paling butuh perhatian)
  // 2) Sudah mengerjakan & tuntas (tertinggi dulu)
  // 3) Belum mengerjakan (alfabetis)
  return [...list].sort((a, b) => {
    const aDone = a.sudahMengerjakan && a.bab1 != null;
    const bDone = b.sudahMengerjakan && b.bab1 != null;
    if (aDone !== bDone) return aDone ? -1 : 1;
    if (aDone && bDone) {
      const aTuntas = a.bab1 >= 75;
      const bTuntas = b.bab1 >= 75;
      if (aTuntas !== bTuntas) return aTuntas ? 1 : -1;
      return aTuntas ? (b.bab1 - a.bab1) : (a.bab1 - b.bab1);
    }
    return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
  });
}

export function formatWaktuSingkat(ms) {
  if (!ms) return '-';
  try {
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

/**
 * Mengumpulkan sidik jari (ID & potongan awal teks soal) dari semua soal yang sudah pernah
 * diterbitkan pada jenjang + mapel aktif, agar fitur "Paket Baru Bab Ini (Soal Berbeda)"
 * dapat menyaring soal-soal lama secara otomatis.
 */
export function kumpulkanSidikSoalSudahTerbit(daftarTerbitan = [], jenjangAktif = 'SMP', mapelAktif = 'Matematika') {
  const idSet = new Set();
  const teksSet = new Set();
  const jTarget = normalisasiJenjang(jenjangAktif);
  const mTarget = deteksiKunciMapel(mapelAktif, '');

  const normTeks = (s) =>
    String(s?.soal || s?.teksSoal || s?.teks_soal || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 70);

  (daftarTerbitan || []).forEach((p) => {
    if (!p) return;
    const pj = normalisasiJenjang(p.jenjang);
    if (pj && jTarget && pj !== jTarget) return;
    const pm = deteksiKunciMapel(`${p.mapel || ''} ${p.subtes || ''} ${p.judul || ''}`, p.subtesKode || '');
    if (pm && mTarget && pm !== mTarget) return;

    const listSoal = Array.isArray(p.daftarSoal) ? p.daftarSoal : (Array.isArray(p.soalList) ? p.soalList : []);
    listSoal.forEach((s) => {
      if (!s) return;
      if (s.id) idSet.add(String(s.id));
      const t = normTeks(s);
      if (t.length >= 15) teksSet.add(t);
    });
  });

  return {
    idSet,
    teksSet,
    totalUnik: Math.max(idSet.size, teksSet.size),
    isSudahTerbit: (s) => {
      if (!s) return false;
      if (s.id && idSet.has(String(s.id))) return true;
      const t = normTeks(s);
      return t.length >= 15 && teksSet.has(t);
    },
  };
}

/**
 * Mengekstrak daftar kunci mapel (mis. ['MTK'], ['BIN'], ['MTK', 'IPA']) yang diampu
 * oleh tentor login dari berbagai kemungkinan field profil guru.
 */
export function deteksiMapelDiampuTentor(dataGuru = {}) {
  if (!dataGuru || typeof dataGuru !== 'object') return [];
  const sumber = [];
  if (Array.isArray(dataGuru.subjects)) sumber.push(...dataGuru.subjects);
  if (Array.isArray(dataGuru.mapelAmpu)) sumber.push(...dataGuru.mapelAmpu);
  if (Array.isArray(dataGuru.daftarMapel)) sumber.push(...dataGuru.daftarMapel);
  ['mapel', 'mataPelajaran', 'subject', 'bidangStudi', 'kodeMapel'].forEach((k) => {
    const val = dataGuru[k];
    if (typeof val === 'string' && val.trim()) {
      val.split(/[,;/|&]+/).forEach((part) => {
        if (part.trim()) sumber.push(part.trim());
      });
    }
  });

  const kunci = [];
  sumber.forEach((raw) => {
    const det = deteksiKunciMapel(raw, raw);
    if (det && !kunci.includes(det)) kunci.push(det);
  });
  return kunci;
}

/**
 * Menyaring paket terbitan (`kelas_pendampingan_terbitan`) agar setiap tentor
 * HANYA melihat paket milik dirinya sendiri / bidang studinya (mis. Delfi Matematika
 * tidak melihat paket yang diupload tentor Bahasa Indonesia atau tentor lain).
 *
 * - Owner/Admin (atau jika tidak ada identitas guru login) tetap dapat melihat paket sesuai mapel aktif.
 * - Tentor login:
 *   1) Jika paket memiliki `tentorId`: WAJIB cocok dengan salah satu ID tentor login (`guruId`/`id`/`teacherId`).
 *   2) Jika paket lama tidak punya `tentorId` tetapi punya `tentorNama`: WAJIB cocok nama tentor login.
 *   3) Jika tentor punya bidang studi terdeteksi (mis. MTK): paket dari bidang studi lain (mis. BIN)
 *      tetap disembunyikan agar ruang kerja tidak penuh.
 */
export function saringTerbitanUntukTentor(daftarTerbitan = [], { dataGuru = null, semuaIdGuru = [], mapelAktif = '' } = {}) {
  const list = Array.isArray(daftarTerbitan) ? daftarTerbitan : [];
  if (list.length === 0) return [];

  const g = dataGuru && typeof dataGuru === 'object' ? dataGuru : {};
  const role = String(g.role || g.peran || '').trim().toLowerCase();
  const isAdminAtauOwner = role === 'owner' || role === 'admin' || role === 'superadmin';

  const idSet = new Set(
    [
      ...(Array.isArray(semuaIdGuru) ? semuaIdGuru : []),
      g.guruId,
      g.id,
      g.teacherId,
    ]
      .map((x) => String(x || '').trim())
      .filter(Boolean)
  );
  const namaGuruNorm = normalisasiNama(g.nama || g.name || g.guruNama || g.teacherName || '');
  const mapelAmpu = deteksiMapelDiampuTentor(g);
  const mapelAktifKunci = deteksiKunciMapel(mapelAktif, '');

  // Jika akun Owner/Admin atau tanpa data guru login: saring hanya berdasarkan mapel aktif bila dipilih
  if (isAdminAtauOwner || (idSet.size === 0 && !namaGuruNorm)) {
    if (!mapelAktifKunci) return list;
    return list.filter((p) => {
      const pm = deteksiKunciMapel(`${p?.mapel || ''} ${p?.subtes || ''} ${p?.judul || ''}`, p?.subtesKode || '');
      return !pm || pm === mapelAktifKunci;
    });
  }

  return list.filter((p) => {
    if (!p) return false;

    const pTentorId = String(p.tentorId || '').trim();
    const pTentorNama = normalisasiNama(p.tentorNama || '');
    const mapelPkt = deteksiKunciMapel(`${p.mapel || ''} ${p.subtes || ''} ${p.judul || ''}`, p.subtesKode || '');

    // 1. PRIORITAS UTAMA: Kepemilikan tentor.
    // Paket yang memang diupload tentor login (berdasarkan tentorId atau tentorNama)
    // WAJIB selalu tampil untuk dirinya sendiri — meskipun di data admin lama field
    // `teachers.mapel` miliknya masih tercatat mapel lain (mis. IPA saat kini mengampu MTK TKA).
    const milikSendiriById = Boolean(pTentorId && idSet.has(pTentorId));
    const milikSendiriByNama = Boolean(pTentorNama && namaGuruNorm && pTentorNama === namaGuruNorm);
    if (milikSendiriById || milikSendiriByNama) {
      return true;
    }

    // 2. Paket yang jelas milik tentor lain (punya tentorId atau tentorNama berbeda) WAJIB disembunyikan
    if (pTentorId || pTentorNama) {
      return false;
    }

    // 3. Paket legacy tanpa tentorId & tanpa tentorNama: tampilkan hanya jika cocok bidang studi
    if (mapelAmpu.length > 0) {
      return !mapelPkt || mapelAmpu.includes(mapelPkt);
    }
    return !mapelAktifKunci || !mapelPkt || mapelPkt === mapelAktifKunci;
  });
}


