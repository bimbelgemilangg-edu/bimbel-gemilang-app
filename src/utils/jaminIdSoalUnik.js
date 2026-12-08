// src/utils/jaminIdSoalUnik.js
// ==============================================================================
// PENGAMAN ID SOAL UNIK & PENGACAKAN DETERMINISTIK (PURE JS)
//
// Akar masalah bug "jawaban siswa berpindah-pindah / berubah sendiri saat
// diselesaikan":
// 1. Beberapa generator soal lama (terutama konversiBankSoalKeItemKuis yang
//    memakai Date.now() + idx * 13 + Math.random() * 100) menghasilkan ID
//    SOAL KEMBAR pada ~45% kuis 20 soal.
// 2. Karena jawaban disimpan di map `answers[q.id]`, dua soal dengan `id`
//    yang sama akan saling menimpa jawaban saat siswa berpindah nomor dan
//    menghasilkan jawaban yang berbeda dari pilihan siswa saat submit.
// 3. Pengacakan non-deterministik (Math.random()) membuat urutan nomor soal
//    berubah jika halaman memuat ulang di tengah pengerjaan.
//
// Modul ini menjamin:
// - Setiap butir soal BARU memiliki ID unik yang mustahil bentrok.
// - Setiap kuis LAMA yang sudah terlanjur tersimpan dengan ID kembar di
//   Firestore otomatis dideduplikasi secara DETERMINISTIK berdasarkan posisi
//   aslinya (sebelum diacak), sehingga aman seketika tanpa perlu terbit ulang.
// - Pengacakan urutan soal bersifat deterministik per (modulId + studentNim +
//   attempt): beda antar siswa, tetapi 100% stabil bila siswa yang sama reload.
// ==============================================================================

let _idSeqCounter = 0;

/**
 * Menghasilkan ID soal baru yang dijamin unik secara global di sesi browser
 * (kebal terhadap pemanggilan .map() cepat dalam 1 milidetik yang sama).
 */
export function buatIdSoalUnik(prefix = 'q', index = 0) {
  _idSeqCounter += 1;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${ts}_${_idSeqCounter}_${index}_${rand}`;
}

/**
 * Menjamin seluruh soal dalam array memiliki `id` yang 100% UNIK.
 * WAJIB dipanggil pada urutan kanonik (SEBELUM pengacakan soal).
 *
 * - mode 'deterministik' (default, untuk StudentQuizView / ModalKerjakanLatihanSesi /
 *   TryOutView / hitungUlangNilaiKuis): mempertahankan `q.id` pertama yang valid
 *   dan memberi sufiks deterministik `__pos_${idx}` jika ada duplikat atau kosong,
 *   sehingga draft localStorage tetap cocok 100% jika halaman dimuat ulang.
 * - mode 'editor' (untuk ManageQuiz saat menambah/mengimpor soal baru):
 *   mengganti ID duplikat/kosong dengan `buatIdSoalUnik`.
 */
export function pastikanIdSoalUnik(
  daftarSoal = [],
  { mode = 'deterministik', simpanOriginalIndex = false, prefix = 'q' } = {}
) {
  if (!Array.isArray(daftarSoal)) return [];
  const seen = new Set();

  return daftarSoal.map((q, idx) => {
    if (!q || typeof q !== 'object') return q;
    const hasValidId =
      q.id !== undefined &&
      q.id !== null &&
      String(q.id).trim() !== '';

    let finalId = hasValidId ? q.id : null;
    const keyStr = finalId !== null ? String(finalId) : '';

    if (!hasValidId || seen.has(keyStr)) {
      if (mode === 'editor') {
        let candidate = buatIdSoalUnik(prefix, idx);
        while (seen.has(String(candidate))) {
          candidate = buatIdSoalUnik(prefix, idx);
        }
        finalId = candidate;
      } else {
        const base = hasValidId ? String(q.id) : `${prefix}_idx`;
        let candidate = `${base}__pos_${idx}`;
        let extra = 1;
        while (seen.has(candidate)) {
          candidate = `${base}__pos_${idx}_${extra++}`;
        }
        finalId = candidate;
      }
    }

    seen.add(String(finalId));

    if (simpanOriginalIndex) {
      return {
        ...q,
        id: finalId,
        originalIndex: q.originalIndex !== undefined ? q.originalIndex : idx,
      };
    }

    if (finalId === q.id) return q;
    return { ...q, id: finalId };
  });
}

function hashSeedString(str = '') {
  let hash = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Fisher-Yates shuffle deterministik berbasis seed string.
 * Seed sama -> urutan selalu sama; seed beda (beda siswa/modul) -> urutan acak berbeda.
 */
export function acakSoalDeterministik(array = [], seedStr = '') {
  const arr = [...(Array.isArray(array) ? array : [])];
  if (arr.length <= 1) return arr;
  let state = hashSeedString(seedStr) || 1;
  const nextRand = () => {
    // xorshift32 (distribusi seragam & cepat)
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 1000000) / 1000000;
  };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
