// src/utils/bersihkanAkunTrial.js
// Pembersih otomatis permanen untuk akun Trial Class (TRL-...) yang masa berlakunya sudah habis.
// Menghapus dokumen di koleksi `students` sekaligus seluruh jejak data uji coba
// (tryout_sesi, hasil latihan, absensi, notifikasi, progres, tagihan) agar database bersih
// dan tidak pernah membingungkan admin/keuangan.
//
// CATATAN KESELAMATAN:
// - Tidak pernah menyentuh `finance_logs` (buku kas resmi).
// - Tidak pernah menyentuh siswa resmi (STD-..., ENG-..., atau yang punya totalBayar/totalTagihan > 0).

import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { isAkunTrial, isAkunTrialKadaluarsa } from './akunTrialUtils';

const COOLDOWN_MS = 3 * 60 * 1000; // Cegah spam Firestore: maksimal 1x per 3 menit per sesi browser
const KEY_BADGE_ADMIN = 'gemilang:admin-badges';

let terakhirJalanMs = 0;
let prosesBerjalanPromise = null;

// Koleksi turunan yang mungkin menyimpan jejak aktivitas siswa trial berdasarkan field `studentId`
const KOLEKSI_BERDASARKAN_STUDENT_ID = [
  'finance_tagihan',
  'tryout_sesi',
  'gemilang_hasil_terbitan_siswa',
  'jawaban_kuis',
  'attendance',
  'siswa_soal_progress',
  'tryout_hasil_tertahan',
  'survey_responses',
];

// Koleksi yang memakai docId langsung = studentId / docId siswa
const KOLEKSI_DOC_ID_LANGSUNG = [
  'siswa_progress',
  'siswa_buku_progress',
];

async function commitHapusRefs(db, refs) {
  const CHUNK = 400;
  for (let i = 0; i < refs.length; i += CHUNK) {
    const batch = writeBatch(db);
    refs.slice(i, i + CHUNK).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

/**
 * Menghapus permanen SATU akun Trial Class beserta seluruh jejak aktivitasnya di Firestore.
 * Secara default menolak menghapus jika akun belum kadaluarsa (kecuali `paksaHapusTrialAktif: true`,
 * yang tetap mewajibkan `isAkunTrial(student) === true` & tanpa pembayaran/tagihan).
 */
export async function hapusSatuAkunTrialPermanen(db, student, { paksaHapusTrialAktif = false } = {}) {
  if (!db || !student || !student.id) return false;

  const bolehHapus = paksaHapusTrialAktif
    ? isAkunTrial(student) && !(parseInt(student.totalBayar || 0, 10) > 0) && !(parseInt(student.totalTagihan || 0, 10) > 0)
    : isAkunTrialKadaluarsa(student);

  if (!bolehHapus) return false;

  const docId = String(student.id);
  const kodeUnik = String(student.studentId || '').trim();
  const kunciDicari = [...new Set([kodeUnik, docId].filter(Boolean))];
  const refsUnik = new Map();

  // 1. Kumpulkan semua jejak dokumen berdasarkan field `studentId`
  for (const namaKoleksi of KOLEKSI_BERDASARKAN_STUDENT_ID) {
    for (const k of kunciDicari) {
      try {
        const snap = await getDocs(query(collection(db, namaKoleksi), where('studentId', '==', k)));
        snap.forEach((d) => {
          refsUnik.set(`${namaKoleksi}/${d.id}`, d.ref);
        });
      } catch {
        // Jangan biarkan error izin/koleksi turunan menghalangi penghapusan profil trial
      }
    }
  }

  // 2. Kumpulkan notifikasi milik akun trial (`recipientId`)
  for (const k of kunciDicari) {
    try {
      const snap = await getDocs(query(collection(db, 'notifications'), where('recipientId', '==', k)));
      snap.forEach((d) => {
        refsUnik.set(`notifications/${d.id}`, d.ref);
      });
    } catch {
      // Abaikan jika gagal query notifikasi
    }
  }

  // 3. Hapus dokumen progres ber-docId langsung (jika ada)
  for (const namaKoleksi of KOLEKSI_DOC_ID_LANGSUNG) {
    for (const k of kunciDicari) {
      try {
        await deleteDoc(doc(db, namaKoleksi, k));
      } catch {
        // Abaikan jika dokumen tidak ada / tidak diizinkan
      }
    }
  }

  // 4. Commit penghapusan jejak turunan (jika ada)
  const daftarRef = Array.from(refsUnik.values());
  if (daftarRef.length > 0) {
    try {
      await commitHapusRefs(db, daftarRef);
    } catch (err) {
      console.warn('Peringatan hapus jejak turunan trial:', student.studentId || docId, err);
    }
  }

  // 5. Hapus dokumen utama di `students/{docId}` secara permanen
  await deleteDoc(doc(db, 'students', docId));
  return true;
}

/**
 * Memindai dan menghapus permanen semua akun Trial Class yang sudah kadaluarsa.
 *
 * @param {import('firebase/firestore').Firestore} db
 * @param {Array<object>|null} studentsInput - Opsional: daftar siswa yang sudah dimuat pemanggil
 *   (menghemat kuota baca Firestore karena tidak perlu `getDocs('students')` ulang).
 * @param {{ paksa?: boolean }} options
 * @returns {Promise<{ jumlahDihapus: number, daftarDihapus: Array<object>, idDihapusSet: Set<string> }>}
 */
export async function bersihkanAkunTrialKadaluarsa(db, studentsInput = null, options = {}) {
  const { paksa = false } = options;
  const hasilKosong = { jumlahDihapus: 0, daftarDihapus: [], idDihapusSet: new Set() };
  if (!db) return hasilKosong;

  // Jika pemanggil sudah mengirim array siswa dan tidak ada satupun trial kadaluarsa,
  // langsung selesai seketika (0 write, 0 read tambahan).
  if (Array.isArray(studentsInput)) {
    const kandidatCepat = studentsInput.filter((s) => isAkunTrialKadaluarsa(s));
    if (kandidatCepat.length === 0) {
      terakhirJalanMs = Date.now();
      return hasilKosong;
    }
  } else if (!paksa && Date.now() - terakhirJalanMs < COOLDOWN_MS) {
    return hasilKosong;
  }

  // Single-flight lock agar tidak ada 2 proses bersih-bersih berjalan bersamaan di tab yang sama
  if (prosesBerjalanPromise) {
    return prosesBerjalanPromise;
  }

  prosesBerjalanPromise = (async () => {
    try {
      let daftarSiswa = Array.isArray(studentsInput) ? studentsInput : null;
      if (!daftarSiswa) {
        const snap = await getDocs(collection(db, 'students'));
        daftarSiswa = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }

      const kadaluarsa = daftarSiswa.filter((s) => isAkunTrialKadaluarsa(s));
      if (kadaluarsa.length === 0) {
        terakhirJalanMs = Date.now();
        return hasilKosong;
      }

      const daftarDihapus = [];
      const idDihapusSet = new Set();

      for (const s of kadaluarsa) {
        try {
          const ok = await hapusSatuAkunTrialPermanen(db, s);
          if (ok) {
            daftarDihapus.push({
              id: s.id,
              studentId: s.studentId || s.id,
              nama: s.nama || 'Siswa Trial',
            });
            idDihapusSet.add(String(s.id));
            if (s.studentId) idDihapusSet.add(String(s.studentId));
          }
        } catch (err) {
          console.warn('Gagal hapus permanen akun trial kadaluarsa:', s.studentId || s.id, err);
        }
      }

      if (daftarDihapus.length > 0) {
        try {
          sessionStorage.removeItem(KEY_BADGE_ADMIN);
        } catch { /* ignore */ }
      }

      terakhirJalanMs = Date.now();
      return {
        jumlahDihapus: daftarDihapus.length,
        daftarDihapus,
        idDihapusSet,
      };
    } catch (err) {
      console.warn('Gagal menjalankan pembersihan akun trial otomatis:', err);
      return hasilKosong;
    } finally {
      prosesBerjalanPromise = null;
    }
  })();

  return prosesBerjalanPromise;
}
