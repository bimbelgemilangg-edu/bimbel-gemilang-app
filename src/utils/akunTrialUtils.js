// src/utils/akunTrialUtils.js
// Utilitas murni (tanpa impor Firebase) untuk mendeteksi akun Trial Class (TRL-...)
// dan menentukan apakah masa berlaku 3 harinya sudah habis.
//
// ATURAN KESELAMATAN KETAT:
// - Siswa reguler/berbayar (STD-..., ENG-..., atau punya totalBayar > 0 / totalTagihan > 0)
//   TIDAK PERNAH dianggap sebagai akun trial yang boleh dihapus otomatis.

const MS_PER_HARI = 24 * 60 * 60 * 1000;
const DURASI_TRIAL_DEFAULT_HARI = 3;

export function parseTanggalTrialMs(val) {
  if (!val) return null;
  if (typeof val?.toDate === 'function') {
    const t = val.toDate().getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof val?.seconds === 'number') {
    return val.seconds * 1000;
  }
  if (val instanceof Date) {
    const t = val.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const str = String(val).trim();
  if (!str || str === '-') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const t = new Date(`${str}T00:00:00`).getTime();
    return Number.isNaN(t) ? null : t;
  }
  const t = new Date(str).getTime();
  return Number.isNaN(t) ? null : t;
}

/**
 * Mengurai tanggal pembuatan dari kode studentId berformat `TRL-YYMMDD-NNN`.
 * Contoh: `TRL-261121-923` -> timestamp lokal 2026-11-21 00:00:00.
 */
export function parseTanggalDariKodeTrialMs(studentId) {
  const m = String(studentId || '').trim().toUpperCase().match(/^TRL-(\d{2})(\d{2})(\d{2})-/);
  if (!m) return null;
  const yy = Number(m[1]);
  const mm = Number(m[2]);
  const dd = Number(m[3]);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const d = new Date(2000 + yy, mm - 1, dd, 0, 0, 0, 0);
  if (d.getMonth() !== mm - 1 || d.getDate() !== dd) return null;
  return d.getTime();
}

/**
 * Menentukan apakah dokumen siswa merupakan akun Trial Class.
 * Guard ketat: jika siswa sudah pernah membayar (totalBayar > 0), TIDAK dianggap trial.
 */
export function isAkunTrial(student) {
  if (!student || typeof student !== 'object') return false;

  const totalBayar = parseInt(student.totalBayar || 0, 10) || 0;
  if (totalBayar > 0) return false;

  const sid = String(student.studentId || '').trim().toUpperCase();
  const status = String(student.status || '').trim().toLowerCase();
  const paket = String(student.paketNama || '').trim().toLowerCase();
  const flagTrial = student.isTrial === true || student.isTrial === 'true';

  if (sid.startsWith('TRL-')) return true;
  if (flagTrial) return true;
  if (status === 'trial') return true;
  if (paket.includes('trial class')) return true;

  return false;
}

/**
 * Menghitung timestamp (ms) berakhirnya masa berlaku akun Trial Class.
 * Prioritas:
 * 1. `trialExpiresAt` (ISO timestamp presisi 3x24 jam dari saat dibuat)
 * 2. `tanggalSelesai` (YYYY-MM-DD -> dianggap aktif s.d. akhir hari tsb, habis keesokan harinya)
 * 3. `createdAt` + 3 hari
 * 4. Tanggal pada kode `TRL-YYMMDD-NNN` + 3 hari (akhir hari)
 */
export function hitungBatasTrialMs(student) {
  if (!student || typeof student !== 'object') return null;

  const expIso = parseTanggalTrialMs(student.trialExpiresAt);
  if (expIso !== null) return expIso;

  const selesaiStr = String(student.tanggalSelesai || '').trim();
  const selesaiMs = parseTanggalTrialMs(selesaiStr);
  if (selesaiMs !== null) {
    // Jika format YYYY-MM-DD, akhir hari (besoknya 00:00:00) baru dianggap habis
    return /^\d{4}-\d{2}-\d{2}$/.test(selesaiStr) ? selesaiMs + MS_PER_HARI : selesaiMs;
  }

  const createdMs = parseTanggalTrialMs(student.createdAt);
  if (createdMs !== null) {
    return createdMs + DURASI_TRIAL_DEFAULT_HARI * MS_PER_HARI;
  }

  const kodeMs = parseTanggalDariKodeTrialMs(student.studentId);
  if (kodeMs !== null) {
    return kodeMs + (DURASI_TRIAL_DEFAULT_HARI + 1) * MS_PER_HARI;
  }

  return null;
}

/**
 * Menentukan apakah akun Trial Class sudah melewati masa berlakunya
 * sehingga WAJIB dihapus permanen dari database.
 *
 * Guard berlapis:
 * - Wajib `isAkunTrial(student) === true`
 * - Wajib `totalBayar === 0` dan `totalTagihan === 0` (tidak pernah menyentuh siswa resmi)
 * - Wajib bukan kode siswa resmi (`STD-` / `ENG-`)
 */
export function isAkunTrialKadaluarsa(student, nowMs = Date.now()) {
  if (!isAkunTrial(student)) return false;

  const totalBayar = parseInt(student.totalBayar || 0, 10) || 0;
  const totalTagihan = parseInt(student.totalTagihan || 0, 10) || 0;
  if (totalBayar > 0 || totalTagihan > 0) return false;

  const sid = String(student.studentId || '').trim().toUpperCase();
  if (sid.startsWith('STD-') || sid.startsWith('ENG-')) return false;

  const batasMs = hitungBatasTrialMs(student);
  if (batasMs === null) return false;

  return nowMs >= batasMs;
}

/**
 * Hitung sisa waktu trial dalam jam (pembulatan ke atas) untuk ditampilkan di UI.
 */
export function sisaJamTrial(student, nowMs = Date.now()) {
  const batasMs = hitungBatasTrialMs(student);
  if (batasMs === null) return null;
  return Math.ceil((batasMs - nowMs) / (60 * 60 * 1000));
}

/**
 * Saring daftar siswa agar hanya menyisakan siswa reguler/resmi (bebas akun Trial).
 */
export function filterSiswaNonTrial(daftarSiswa) {
  return (Array.isArray(daftarSiswa) ? daftarSiswa : []).filter((s) => !isAkunTrial(s));
}
