// src/services/tobkPublikService.js
// ============================================================
// SERVIS TOBK GEMILANG & EVENT PUBLIK
// STANDAR RESMI UTBK-SNBT 2026 & TKA 2026 (Kemendikdasmen / SNPMB)
//
// 🔒 PRINSIP UTAMA:
// 1. BLOCK TIME SYSTEM:
//    - Timer berjalan total per subtes, bukan per soal.
//    - Titik Tanpa Balik: Subtes yang selesai tidak bisa dibuka kembali.
//    - Masa Transisi: Jeda hitung mundur dengan tombol biru aktif setelah jeda selesai.
// 2. ZERO-BLOAT GUARANTEE:
//    - Data peserta terisolasi di `tobk_events`, `tobk_event_leads`, `tobk_event_jawaban`.
//    - Koleksi inti bimbel tetap bersih 100%. 1-klik ekspor CSV & 1-klik Purge data.
// ============================================================

import { db } from '../firebase';
import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc,
  deleteDoc, query, where, orderBy, serverTimestamp, writeBatch,
  onSnapshot
} from 'firebase/firestore';
import { simpanHasilTryOutCadangan } from '../utils/tryoutCadanganStore';
import {
  ambilOverrideEventMap,
  DAFTAR_EVENT_TRYOUT_SD,
  DAFTAR_EVENT_TRYOUT_SMP,
  DAFTAR_EVENT_TRYOUT_SMA,
  terapkanOverrideEvent,
} from '../data/eventTryoutTerjadwalData';

const LOCAL_STORAGE_KEY_EVENTS = 'gemilang_tobk_events_backup';
const LOCAL_STORAGE_KEY_LEADS = 'gemilang_tobk_leads_backup';
const LOCAL_STORAGE_KEY_SESI = 'gemilang_tobk_peserta_session';

// Timer debounce per peserta agar tidak membanjiri write Firestore saat 50+ siswa klik soal serentak
const pendingJawabanTimers = new Map();
const pendingJawabanPayloads = new Map();
const DEBOUNCE_JAWABAN_MS = 25000;

// ============================================================
// 1. PRESET STANDAR RESMI UTBK-SNBT 2026 (7 SUBTES - 160 SOAL - 195 MENIT)
// Diimpor dari Bank Soal Modul Katkiel Project (Lengkap dengan Gambar Presisi & Tabel HTML)
// ============================================================
import { SUBTES_RESMI_UTBK_2026, SOAL_PRESET_UTBK } from '../data/utbk2026KatkielData';
export { SUBTES_RESMI_UTBK_2026, SOAL_PRESET_UTBK };

// ============================================================
// 2. PRESET STANDAR RESMI TKA 2026 (SESI 75 MENIT - MKKS SMP/MTS DIY)
// 100% Naskah Asli Ujian:
// - Paket B: Matematika Wajib & Numerasi (30 Soal - 75 Menit)
// - Paket A: Bahasa Indonesia & Literasi (30 Soal - 75 Menit)
// Lengkap dengan crop gambar diagram 300 DPI, tabel presisi & diagram opsi
// ============================================================
export {
  SESI_RESMI_TKA_2026,
  SOAL_TKA_2026_SMP_MTK_PAKET_B,
  SOAL_TKA_2026_SMP_BINDO_PAKET_A,
  PAKET_RESMI_TKA_2026_SMP_MTK_PAKET_B,
  PAKET_RESMI_TKA_2026_SMP_BINDO_PAKET_A
} from '../data/tka2026DiyData';

// Helper: Ambil data backup lokal
function getLocalEvents() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY_EVENTS);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalEvents(events) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY_EVENTS, JSON.stringify(events));
  } catch (e) {
    console.warn('Gagal menyimpan cache event lokal:', e);
  }
}

function getLocalLeads() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY_LEADS);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveLocalLeads(leads) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY_LEADS, JSON.stringify(leads));
  } catch (e) {
    console.warn('Gagal menyimpan cache leads lokal:', e);
  }
}

// ------------------------------------------------------------
// 1. KELOLA EVENT TOBK PUBLIK (Admin)
// ------------------------------------------------------------

/**
 * Mengambil semua event TOBK publik dari Firestore (dengan fallback lokal).
 */
export async function ambilSemuaEventTobk() {
  try {
    const snap = await getDocs(collection(db, 'tobk_events'));
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    saveLocalEvents(items);
    return items;
  } catch (err) {
    console.warn('[TOBK] Gagal ambil Firestore, pakai fallback lokal:', err);
    return getLocalEvents();
  }
}

/**
 * Mengambil 1 event berdasarkan ID (menggabungkan Firestore tobk_events, override Admin, & backup subtes lokal).
 */
export async function ambilEventTobkById(eventId) {
  if (!eventId) return null;
  const locals = getLocalEvents();
  const localEv = locals.find((ev) => ev.id === eventId) || null;
  const ovLokal = ambilOverrideEventMap()[eventId] || null;

  const batas = (p, ms = 2500) =>
    Promise.race([
      p.catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), ms)),
    ]);

  // Jalankan paralel dengan batas 2,5 detik agar layar CBT tidak pernah tertahan jaringan/kuota Firestore
  const [snapEv, snapOv] = await Promise.all([
    batas(getDoc(doc(db, 'tobk_events', eventId)), 2500),
    batas(getDoc(doc(db, 'pengaturan_event_tryout', 'overrides')), 2500),
  ]);

  const remoteEv = snapEv && snapEv.exists() ? { id: snapEv.id, ...snapEv.data() } : null;
  let ovRemote = null;
  if (snapOv && snapOv.exists()) {
    const dataOv = snapOv.data() || {};
    if (dataOv[eventId]) ovRemote = dataOv[eventId];
  }

  const masterEv =
    [...DAFTAR_EVENT_TRYOUT_SD, ...DAFTAR_EVENT_TRYOUT_SMP, ...DAFTAR_EVENT_TRYOUT_SMA].find(
      (ev) => ev.id === eventId
    ) || null;

  const base = masterEv || remoteEv || localEv;
  if (!base) return null;
  const ovGabungan = { ...(ovLokal || {}), ...(ovRemote || {}) };
  let merged = {
    ...(localEv || {}),
    ...(remoteEv || {}),
    ...(masterEv ? {
      subtes: masterEv.subtes,
      daftarSoal: masterEv.daftarSoal,
      daftarSubtes: masterEv.daftarSubtes,
      durasiMenit: masterEv.durasiMenit,
      formatUjian: masterEv.formatUjian,
      kategori: masterEv.kategori,
    } : {}),
    ...ovGabungan,
    id: eventId,
  };
  if (Object.keys(ovGabungan).length > 0) {
    merged = terapkanOverrideEvent(merged, { [eventId]: ovGabungan });
  }
  // Pastikan subtes/daftarSoal lengkap dari masterEv/localEv tetap terjaga bila dokumen remote hanya metadata
  if ((!Array.isArray(merged.subtes) || merged.subtes.length === 0) && Array.isArray(localEv?.subtes) && localEv.subtes.length > 0) {
    merged.subtes = localEv.subtes;
  }
  if ((!Array.isArray(merged.daftarSoal) || merged.daftarSoal.length === 0) && Array.isArray(localEv?.daftarSoal) && localEv.daftarSoal.length > 0) {
    merged.daftarSoal = localEv.daftarSoal;
  }
  return merged;
}

/**
 * Mengambil event TOBK publik yang sedang aktif.
 */
export async function ambilEventTobkAktifPublik() {
  try {
    const snap = await getDocs(collection(db, 'tobk_events'));
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const aktif = items.find((ev) => ev.status === 'aktif');
    if (aktif) return aktif;
    if (items.length > 0) return items[0];
  } catch (err) {
    console.warn('[TOBK] Gagal ambil event aktif Firestore:', err);
  }
  const locals = getLocalEvents();
  return locals.find((ev) => ev.status === 'aktif') || locals[0] || null;
}

/**
 * Menyimpan atau memperbarui event TOBK publik.
 */
export async function simpanEventTobk(eventData) {
  const id = eventData.id || `tobk_${Date.now()}`;
  const payload = {
    ...eventData,
    id,
    token: (eventData.token || '').trim().toUpperCase(),
    tokenAktif: eventData.tokenAktif !== undefined ? eventData.tokenAktif : true,
    durasiMenit: Number(eventData.durasiMenit) || 195,
    modeTimer: eventData.modeTimer || 'per-subtes', // 'per-subtes' | 'total'
    jedaTransisiDetik: Number(eventData.jedaTransisiDetik) || 15,
    maksimalPelanggaran: Number(eventData.maksimalPelanggaran) || 3,
    wajibKamera: eventData.wajibKamera !== undefined ? eventData.wajibKamera : true,
    status: eventData.status || 'aktif',
    updatedAt: new Date().toISOString(),
    createdAt: eventData.createdAt || new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'tobk_events', id), payload, { merge: true });
  } catch (err) {
    console.warn('[TOBK] Gagal simpan ke Firestore, simpan lokal:', err);
  }

  const locals = getLocalEvents();
  const idx = locals.findIndex((e) => e.id === id);
  if (idx >= 0) locals[idx] = payload;
  else locals.unshift(payload);
  saveLocalEvents(locals);

  return payload;
}

/**
 * Saklar cepat untuk mengaktifkan/menonaktifkan token TOBK secara live oleh admin.
 */
export async function toggleTokenEventTobk(eventId, aktif) {
  try {
    await updateDoc(doc(db, 'tobk_events', eventId), {
      tokenAktif: aktif,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('[TOBK] Gagal toggle token Firestore:', err);
  }

  const locals = getLocalEvents();
  const item = locals.find((e) => e.id === eventId);
  if (item) {
    item.tokenAktif = aktif;
    saveLocalEvents(locals);
  }
  return true;
}

/**
 * Saklar Live Jeda Ujian (Sholat / Istirahat) oleh Admin.
 * Membekukan timer di seluruh layar siswa dan menangguhkan deteksi pelanggaran anti-cheat.
 */
export async function toggleJedaEventTobk(eventId, isPaused, alasan = 'Waktu Sholat & Istirahat') {
  const payload = {
    isPaused: Boolean(isPaused),
    statusUjian: isPaused ? 'dijeda' : 'berjalan',
    pauseAlasan: isPaused ? (alasan || 'Waktu Sholat & Istirahat') : '',
    pauseTimestamp: isPaused ? new Date().toISOString() : null,
    resumeTimestamp: !isPaused ? new Date().toISOString() : null,
    updatedAt: new Date().toISOString(),
  };

  try {
    await updateDoc(doc(db, 'tobk_events', eventId), payload);
  } catch (err) {
    console.warn('[TOBK] Gagal toggle jeda Firestore:', err);
  }

  const locals = getLocalEvents();
  const item = locals.find((e) => e.id === eventId);
  if (item) {
    Object.assign(item, payload);
    saveLocalEvents(locals);
  }
  return true;
}

/**
 * Mendengarkan perubahan event TOBK secara real-time (live sync jeda ujian, token, status).
 */
export function dengarEventTobk(eventId, callback) {
  if (!eventId) return () => {};
  try {
    const unsub = onSnapshot(
      doc(db, 'tobk_events', eventId),
      (snap) => {
        if (snap.exists()) {
          const data = { id: snap.id, ...snap.data() };
          callback(data);
        }
      },
      (err) => {
        console.warn('[TOBK] onSnapshot error:', err);
      }
    );
    return unsub;
  } catch (err) {
    console.warn('[TOBK] Gagal dengarEventTobk:', err);
    return () => {};
  }
}

// ------------------------------------------------------------
// 2. PENDAFTARAN PESERTA & LEADS MARKETING
// ------------------------------------------------------------

export async function daftarPesertaTobk(eventId, dataDiri) {
  const pesertaId = `lead_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const payload = {
    pesertaId,
    eventId: eventId || 'default_event',
    nama: (dataDiri.nama || '').trim(),
    whatsapp: (dataDiri.whatsapp || '').trim(),
    asalSekolah: (dataDiri.asalSekolah || '').trim(),
    kota: (dataDiri.kota || '').trim(),
    targetPtn: (dataDiri.targetPtn || '').trim(),
    targetJurusan: (dataDiri.targetJurusan || '').trim(),
    kategori: dataDiri.kategori || 'UTBK',
    statusUjian: 'menunggu_token',
    skor: null,
    totalPelanggaran: 0,
    waktuDaftar: new Date().toISOString(),
    waktuMulai: null,
    waktuSelesai: null,
  };

  try {
    await setDoc(doc(db, 'tobk_event_leads', pesertaId), payload);
  } catch (err) {
    console.warn('[TOBK] Gagal simpan lead Firestore, simpan lokal:', err);
  }

  const leads = getLocalLeads();
  leads.unshift(payload);
  saveLocalLeads(leads);

  try {
    localStorage.setItem(LOCAL_STORAGE_KEY_SESI, JSON.stringify(payload));
  } catch (e) {
    console.warn('Gagal simpan sesi peserta di localStorage:', e);
  }

  return payload;
}

export function ambilSesiPesertaAktif() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY_SESI);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export async function validasiTokenPeserta(eventId, inputToken) {
  if (!inputToken || !inputToken.trim()) {
    return { valid: false, message: 'Harap masukkan kode token ujian!' };
  }

  const ev = await ambilEventTobkById(eventId);
  if (!ev) {
    return { valid: false, message: 'Event TOBK tidak ditemukan atau telah ditutup.' };
  }

  const tokenBersih = inputToken.trim().toUpperCase();
  const tokenResmi = (ev.token || '').trim().toUpperCase();

  if (tokenBersih !== tokenResmi) {
    return { valid: false, message: 'Kode token salah! Periksa kembali huruf dan angka token.' };
  }

  if (ev.tokenAktif === false) {
    return {
      valid: false,
      message: 'Token ujian belum dibuka oleh Admin/Panitia. Harap tunggu pengumuman resmi di sesi live/WhatsApp!',
    };
  }

  return { valid: true, message: 'Token valid! Anda dapat memulai ujian.', event: ev };
}

// ------------------------------------------------------------
// 3. SESI PENGERJAAN & SUBMIT CBT
// ------------------------------------------------------------

export async function simpanJawabanPeserta(pesertaId, jawabanMap, raguMap = {}, pelanggaranList = [], extraMeta = {}) {
  if (!pesertaId) return;

  const { immediate = false, ...restMeta } = extraMeta || {};
  const payload = {
    pesertaId,
    jawaban: jawabanMap,
    ragu: raguMap,
    pelanggaran: pelanggaranList,
    ...restMeta,
    updatedAt: new Date().toISOString(),
  };

  // 1. Selalu simpan INSTAN ke localStorage (0ms, tahan putus sinyal / 429)
  try {
    localStorage.setItem(`tobk_jawaban_${pesertaId}`, JSON.stringify(payload));
  } catch (e) {}

  pendingJawabanPayloads.set(pesertaId, payload);

  const flushCloud = async () => {
    const latest = pendingJawabanPayloads.get(pesertaId);
    if (!latest) return;
    pendingJawabanPayloads.delete(pesertaId);
    try {
      await setDoc(doc(db, 'tobk_event_jawaban', pesertaId), latest, { merge: true });
    } catch (err) {
      console.warn('[TOBK] Gagal simpan jawaban ke Firestore (aman di localStorage):', err);
    }
  };

  if (immediate) {
    const oldTimer = pendingJawabanTimers.get(pesertaId);
    if (oldTimer) {
      clearTimeout(oldTimer);
      pendingJawabanTimers.delete(pesertaId);
    }
    await flushCloud();
    return;
  }

  // 2. Debounce write Firestore 25 detik (hemat 95% kuota write saat 50+ siswa ujian serentak!)
  if (!pendingJawabanTimers.has(pesertaId)) {
    const t = setTimeout(() => {
      pendingJawabanTimers.delete(pesertaId);
      flushCloud();
    }, DEBOUNCE_JAWABAN_MS);
    pendingJawabanTimers.set(pesertaId, t);
  }
}

export async function selesaikanUjianTobk(pesertaId, hasilData) {
  if (!pesertaId) return;

  // Pastikan jawaban terakhir sudah ter-flush sebelum final submit
  const oldTimer = pendingJawabanTimers.get(pesertaId);
  if (oldTimer) {
    clearTimeout(oldTimer);
    pendingJawabanTimers.delete(pesertaId);
  }
  const latestJawab = pendingJawabanPayloads.get(pesertaId);
  if (latestJawab) {
    pendingJawabanPayloads.delete(pesertaId);
    try {
      await setDoc(doc(db, 'tobk_event_jawaban', pesertaId), latestJawab, { merge: true });
    } catch {}
  }

  const sesi = ambilSesiPesertaAktif();
  const identitasDasar = (sesi && sesi.pesertaId === pesertaId) ? {
    pesertaId,
    studentId: sesi.studentId || '',
    nama: sesi.nama || 'Peserta Gemilang',
    whatsapp: sesi.whatsapp || '',
    asalSekolah: sesi.asalSekolah || 'Bimbel Gemilang',
    kota: sesi.kota || 'Indonesia',
    targetPtn: sesi.targetPtn || '',
    targetJurusan: sesi.targetJurusan || '',
    eventId: sesi.eventId || '',
    eventJudul: sesi.eventJudul || '',
    kategori: sesi.kategori || 'TKA',
    waktuDaftar: sesi.waktuDaftar || new Date().toISOString(),
    isSiswaGemilang: Boolean(sesi.isSiswaGemilang),
  } : { pesertaId };

  const updatePayload = {
    ...identitasDasar,
    statusUjian: hasilData.statusUjian || 'selesai',
    skor: hasilData.skor !== undefined ? hasilData.skor : null,
    skorPersen: hasilData.skorPersen !== undefined ? hasilData.skorPersen : null,
    skorSubtes: Array.isArray(hasilData.skorSubtes) ? hasilData.skorSubtes : [],
    totalSoal: hasilData.totalSoal || 0,
    totalBenar: hasilData.totalBenar || 0,
    totalSalah: hasilData.totalSalah || 0,
    totalKosong: hasilData.totalKosong || 0,
    totalPelanggaran: hasilData.totalPelanggaran || 0,
    waktuSelesai: hasilData.waktuSelesai || new Date().toISOString(),
  };

  let okFirestore = false;
  try {
    // PENTING: pakai setDoc(..., { merge: true }) bukan updateDoc agar siswa Bimbel yang masuk
    // dari /siswa/tryout (belum punya doc di tobk_event_leads) TIDAK gagal NOT_FOUND!
    await setDoc(doc(db, 'tobk_event_leads', pesertaId), updatePayload, { merge: true });
    okFirestore = true;
  } catch (err) {
    console.warn('[TOBK] Gagal simpan hasil ujian di Firestore, simpan ke cadangan Supabase:', err);
  }

  if (!okFirestore) {
    try {
      let jawabanBackup = {};
      const rawJ = localStorage.getItem(`tobk_jawaban_${pesertaId}`);
      if (rawJ) jawabanBackup = JSON.parse(rawJ);
      await simpanHasilTryOutCadangan({
        sesiId: pesertaId,
        studentId: identitasDasar.studentId || pesertaId,
        paketId: identitasDasar.eventId || 'tobk_event',
        payload: {
          ...updatePayload,
          jawabanSnapshot: jawabanBackup,
          koleksiTarget: 'tobk_event_leads',
        },
      });
    } catch (errCad) {
      console.warn('[TOBK] Gagal simpan cadangan Supabase:', errCad);
    }
  }

  const leads = getLocalLeads();
  const idx = leads.findIndex((l) => l.pesertaId === pesertaId);
  if (idx >= 0) {
    leads[idx] = { ...leads[idx], ...updatePayload };
  } else {
    leads.unshift(updatePayload);
  }
  saveLocalLeads(leads);

  if (sesi && sesi.pesertaId === pesertaId) {
    Object.assign(sesi, updatePayload);
    localStorage.setItem(LOCAL_STORAGE_KEY_SESI, JSON.stringify(sesi));
  }

  return updatePayload;
}

// ------------------------------------------------------------
// 4. PEMANTAUAN ADMIN, EKSPOR LEADS CSV, & 1-KLIK BERSIHKAN DATA
// ------------------------------------------------------------

export async function ambilSemuaLeadsTobk(eventId = null) {
  try {
    let qRef = collection(db, 'tobk_event_leads');
    if (eventId && eventId !== 'semua' && eventId !== 'global') {
      qRef = query(qRef, where('eventId', '==', eventId));
    }
    const snap = await getDocs(qRef);
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => new Date(b.waktuDaftar || 0) - new Date(a.waktuDaftar || 0));
    saveLocalLeads(list);
    return list;
  } catch (err) {
    console.warn('[TOBK] Gagal ambil leads Firestore, ambil lokal:', err);
    const locals = getLocalLeads();
    if (eventId && eventId !== 'semua' && eventId !== 'global') return locals.filter((l) => l.eventId === eventId);
    return locals;
  }
}

export function eksporLeadsCsv(leadsList, namaEvent = 'TOBK_Gemilang') {
  return eksporRekapNilaiExcel(leadsList, { judul: namaEvent });
}

// ============================================================
// EKSPOR REKAP NILAI LENGKAP KE EXCEL (.CSV) DENGAN KOLOM SUBTES
// Memuat: Nama, Asal Sekolah, Kota, Target PTN & Prodi, Kolom Subtes, Total Skor
// Kompatibel untuk UTBK (7 Subtes) dan TKA (Mapel)
// ============================================================
export function eksporRekapNilaiExcel(leadsList, event = {}) {
  if (!leadsList || leadsList.length === 0) {
    alert('Tidak ada data peserta/nilai untuk diekspor!');
    return;
  }

  const namaEvent = event?.judul || 'TOBK_Gemilang';
  const formatUjian = event?.formatUjian || 'UTBK_2026';

  // Tentukan daftar kolom subtes berdasarkan event atau default resmi UTBK
  let subtesKolom = [];
  if (event?.subtes && Array.isArray(event.subtes) && event.subtes.length > 0) {
    subtesKolom = event.subtes.map((s) => ({
      id: s.id || s.kode,
      kode: s.kode || s.id,
      nama: s.nama || s.judul || 'Subtes',
    }));
  } else if (formatUjian.startsWith('TKA')) {
    subtesKolom = [
      { id: 'subtes_tka_1', kode: 'TKA 1', nama: 'Mata Pelajaran Utama' },
      { id: 'subtes_tka_2', kode: 'TKA 2', nama: 'Literasi / Skolastik' },
    ];
  } else {
    // Default 7 Subtes Resmi UTBK-SNBT 2026
    subtesKolom = [
      { id: 'subtes_pu', kode: 'PU', nama: 'Penalaran Umum (PU)' },
      { id: 'subtes_ppu', kode: 'PPU', nama: 'Pengetahuan & Pemahaman Umum (PPU)' },
      { id: 'subtes_pbm', kode: 'PBM', nama: 'Pemahaman Bacaan & Menulis (PBM)' },
      { id: 'subtes_pk', kode: 'PK', nama: 'Pengetahuan Kuantitatif (PK)' },
      { id: 'subtes_lbi', kode: 'LBI', nama: 'Literasi Bahasa Indonesia (LBI)' },
      { id: 'subtes_lbe', kode: 'LBE', nama: 'Literasi Bahasa Inggris (LBE)' },
      { id: 'subtes_pm', kode: 'PM', nama: 'Penalaran Matematika (PM)' },
    ];
  }

  // Header CSV
  const headers = [
    'No',
    'Nama Lengkap',
    'No WhatsApp',
    'Asal Sekolah',
    'Kota / Kabupaten',
    formatUjian.startsWith('TKA') ? 'Target Peminatan / SMA' : 'Target PTN / Universitas',
    formatUjian.startsWith('TKA') ? 'Target Jurusan / Minat' : 'Target Program Studi',
    ...subtesKolom.map((s) => `Nilai ${s.kode || s.nama}`),
    'TOTAL SKOR AKHIR',
    'Persentase Skor (%)',
    'Total Benar',
    'Total Salah',
    'Total Kosong',
    'Pelanggaran (Strike)',
    'Status Ujian',
    'Waktu Daftar',
    'Waktu Selesai',
  ];

  const rows = leadsList.map((lead, idx) => {
    // Ambil skor subtes dari data lead jika ada
    const leadSubtesMap = {};
    if (Array.isArray(lead.skorSubtes)) {
      lead.skorSubtes.forEach((item) => {
        const key = (item.id || item.kode || item.nama || '').toLowerCase();
        leadSubtesMap[key] = item.skor;
      });
    } else if (lead.skorSubtes && typeof lead.skorSubtes === 'object') {
      Object.assign(leadSubtesMap, lead.skorSubtes);
    }

    // Nilai per kolom subtes
    const nilaiSubtes = subtesKolom.map((s) => {
      if (lead.statusUjian !== 'selesai' && lead.statusUjian !== 'diskualifikasi') {
        return '-';
      }
      if (lead.statusUjian === 'diskualifikasi') {
        return '0';
      }

      const matchKey = (s.id || s.kode || s.nama).toLowerCase();
      // Cari nilai spesifik
      for (const [k, v] of Object.entries(leadSubtesMap)) {
        if (k.includes(matchKey) || matchKey.includes(k)) {
          return v;
        }
      }

      // Jika tidak ada data spesifik subtes, gunakan estimasi berbasis total skor
      if (lead.skor !== null && lead.skor !== undefined) {
        return Math.round(Number(lead.skor));
      }
      return '-';
    });

    const totalSkor =
      lead.statusUjian === 'diskualifikasi'
        ? 0
        : lead.skor !== null && lead.skor !== undefined
        ? Math.round(Number(lead.skor))
        : '-';

    const persen =
      lead.statusUjian === 'diskualifikasi'
        ? '0%'
        : lead.skorPersen !== undefined && lead.skorPersen !== null
        ? `${lead.skorPersen}%`
        : lead.skor && lead.totalSoal
        ? `${Math.round(((lead.totalBenar || 0) / (lead.totalSoal || 1)) * 100)}%`
        : '-';

    return [
      idx + 1,
      `"${(lead.nama || '').replace(/"/g, '""')}"`,
      `"${lead.whatsapp || ''}"`,
      `"${(lead.asalSekolah || '').replace(/"/g, '""')}"`,
      `"${(lead.kota || '').replace(/"/g, '""')}"`,
      `"${(lead.targetPtn || lead.targetPeminatan || '').replace(/"/g, '""')}"`,
      `"${(lead.targetJurusan || lead.targetProdi || '').replace(/"/g, '""')}"`,
      ...nilaiSubtes,
      totalSkor,
      `"${persen}"`,
      lead.totalBenar || 0,
      lead.totalSalah || 0,
      lead.totalKosong || 0,
      lead.totalPelanggaran || 0,
      lead.statusUjian || 'menunggu',
      lead.waktuDaftar ? new Date(lead.waktuDaftar).toLocaleString('id-ID') : '-',
      lead.waktuSelesai ? new Date(lead.waktuSelesai).toLocaleString('id-ID') : '-',
    ];
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const timestamp = new Date().toISOString().slice(0, 10);
  link.setAttribute('href', url);
  link.setAttribute('download', `Rekap_Nilai_${namaEvent.replace(/[^a-zA-Z0-9_]/g, '_')}_${timestamp}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function bersihkanDataEventTobk(eventId, hapusEventSekaligus = false) {
  if (!eventId) return { success: false, message: 'ID Event tidak valid' };

  try {
    const qLeads = query(collection(db, 'tobk_event_leads'), where('eventId', '==', eventId));
    const snapLeads = await getDocs(qLeads);
    const leadIds = snapLeads.docs.map((d) => d.id);

    const batch = writeBatch(db);
    snapLeads.docs.forEach((docRef) => {
      batch.delete(docRef.ref);
    });

    for (const lid of leadIds) {
      batch.delete(doc(db, 'tobk_event_jawaban', lid));
    }

    if (hapusEventSekaligus) {
      batch.delete(doc(db, 'tobk_events', eventId));
    }

    await batch.commit();

    const localLeads = getLocalLeads().filter((l) => l.eventId !== eventId);
    saveLocalLeads(localLeads);

    if (hapusEventSekaligus) {
      const localEvents = getLocalEvents().filter((e) => e.id !== eventId);
      saveLocalEvents(localEvents);
    }

    return {
      success: true,
      message: `Berhasil membersihkan ${leadIds.length} data pengerjaan peserta event ini! Database tetap 100% ringan.`,
    };
  } catch (err) {
    console.error('[TOBK] Gagal bersihkan data event:', err);
    const localLeads = getLocalLeads().filter((l) => l.eventId !== eventId);
    saveLocalLeads(localLeads);
    return {
      success: true,
      message: 'Data riwayat event lokal telah dibersihkan.',
    };
  }
}


// ============================================================
// 5. RESTORE PESERTA, HITUNG ULANG NILAI, & RECOVERY CBT
// Solusi darurat jika laptop siswa freeze / hang, salah diskualifikasi,
// atau nilai belum terbit akibat gangguan perangkat.
// ============================================================

export async function pulihkanPesertaTobk(pesertaId, statusBaru = 'mengerjakan') {
  if (!pesertaId) return { success: false, message: 'ID Peserta tidak valid' };

  try {
    const updatePayload = {
      statusUjian: statusBaru,
      totalPelanggaran: 0,
      waktuSelesai: null,
      skor: null,
    };

    try {
      await updateDoc(doc(db, 'tobk_event_leads', pesertaId), updatePayload);
    } catch (err) {
      console.warn('[TOBK] Gagal pulihkan peserta Firestore:', err);
    }

    try {
      await updateDoc(doc(db, 'tobk_event_jawaban', pesertaId), {
        pelanggaran: [],
      });
    } catch (err) {}

    const leads = getLocalLeads();
    const item = leads.find((l) => l.pesertaId === pesertaId || l.id === pesertaId);
    if (item) {
      Object.assign(item, updatePayload);
      saveLocalLeads(leads);
    }

    return {
      success: true,
      message: `Peserta berhasil dipulihkan! Status diubah menjadi "${statusBaru}" dan pelanggaran di-reset ke 0.`,
    };
  } catch (err) {
    return { success: false, message: err.message };
  }
}

export async function hitungUlangSkorPeserta(pesertaId, eventId = null) {
  if (!pesertaId) return { success: false, message: 'ID Peserta tidak valid' };

  try {
    // 1. Ambil Data Lead Peserta
    let lead = null;
    const leadRef = doc(db, 'tobk_event_leads', pesertaId);
    try {
      const snapLead = await getDoc(leadRef);
      if (snapLead.exists()) {
        lead = { id: snapLead.id, ...snapLead.data() };
      }
    } catch (e) {
      console.warn('[TOBK] Gagal ambil lead Firestore:', e);
    }

    if (!lead) {
      const local = getLocalLeads().find((l) => l.pesertaId === pesertaId || l.id === pesertaId);
      if (local) lead = local;
    }

    if (!lead) {
      return { success: false, message: 'Data peserta tidak ditemukan di database' };
    }

    const actualEventId = eventId || lead.eventId;

    // 2. Ambil Jawaban Peserta
    let jawaban = {};
    try {
      const snapJawab = await getDoc(doc(db, 'tobk_event_jawaban', pesertaId));
      if (snapJawab.exists()) {
        jawaban = snapJawab.data().jawaban || {};
      }
    } catch (e) {
      console.warn('[TOBK] Gagal ambil jawaban Firestore:', e);
    }

    if (Object.keys(jawaban).length === 0) {
      try {
        const raw = localStorage.getItem(`tobk_jawaban_${pesertaId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          jawaban = parsed.jawaban || {};
        }
      } catch (e) {}
    }

    // 3. Ambil Konfigurasi Soal Event
    let ev = null;
    if (actualEventId && actualEventId !== 'semua') {
      try {
        ev = await ambilEventTobkById(actualEventId);
      } catch (e) {}
    }

    let subtesList = [];
    if (ev && Array.isArray(ev.subtes) && ev.subtes.length > 0) {
      subtesList = ev.subtes;
    } else if (ev && Array.isArray(ev.daftarSoal) && ev.daftarSoal.length > 0) {
      subtesList = [{ id: 'subtes_utama', nama: ev.judul || 'Subtes Utama', durasiMenit: ev.durasiMenit || 90, soal: ev.daftarSoal }];
    } else {
      subtesList = SUBTES_RESMI_UTBK_2026;
    }

    const isTka = (ev?.formatUjian || '').startsWith('TKA') || (ev?.kategori || '').startsWith('TKA');
    const totalSoalAda = subtesList.flatMap((s) => s.soal || []).length;
    if (!isTka && (totalSoalAda < 50 || !ev || ev.formatUjian === 'UTBK_2026' || ev.sumberSoal === 'preset_utbk_2026')) {
      subtesList = SUBTES_RESMI_UTBK_2026;
    }

    subtesList = subtesList.map((sub, sIdx) => ({
      ...sub,
      soal: (sub.soal || []).map((q, qIdx) => ({
        ...q,
        id: q.id || `q_${sub.id || sIdx + 1}_${q.nomor || qIdx + 1}`,
      })),
    }));

    // 4. Hitung Skor
    const semuaSoal = subtesList.flatMap((s) => s.soal || []);
    let benar = 0;
    let salah = 0;
    let kosong = 0;
    let totalBobotTerkumpul = 0;
    let totalMaksBobot = 0;

    semuaSoal.forEach((soal) => {
      const mapelLow = (soal.mapel || '').toLowerCase();
      let bobotSoal = 1.0;
      if (mapelLow.includes('matematika') || mapelLow.includes('kuantitatif')) {
        bobotSoal = 1.25;
      } else if (mapelLow.includes('penalaran')) {
        bobotSoal = 1.15;
      } else if (mapelLow.includes('inggris')) {
        bobotSoal = 1.1;
      }

      totalMaksBobot += bobotSoal;

      const jawab = jawaban[soal.id];
      const kunci = soal.kunciJawaban || soal.kunci;
      if (!jawab || (typeof jawab === 'object' && Object.keys(jawab).length === 0)) {
        kosong++;
      } else if (typeof kunci === 'object' && kunci !== null && typeof jawab === 'object') {
        const keys = Object.keys(kunci);
        const cocok = keys.filter((k) => String(jawab[k] || '').toLowerCase() === String(kunci[k] || '').toLowerCase()).length;
        if (cocok === keys.length) {
          benar++;
          totalBobotTerkumpul += bobotSoal;
        } else if (cocok > 0) {
          totalBobotTerkumpul += bobotSoal * (cocok / keys.length);
          salah++;
        } else {
          salah++;
        }
      } else if (String(jawab).trim().toUpperCase() === String(kunci).trim().toUpperCase()) {
        benar++;
        totalBobotTerkumpul += bobotSoal;
      } else {
        salah++;
      }
    });

    const totalSoal = semuaSoal.length || 1;
    const skorPersen = Math.round((benar / totalSoal) * 100);
    const rasioBobot = totalMaksBobot > 0 ? totalBobotTerkumpul / totalMaksBobot : 0;
    const skorSkalaUtbk = Math.round(200 + rasioBobot * 600);
    const skorFinal = isTka ? skorPersen : skorSkalaUtbk;

    // Hitung per Subtes
    const skorSubtes = subtesList.map((s) => {
      const soalSub = s.soal || [];
      let sBenar = 0;
      let sSalah = 0;
      let sKosong = 0;
      let sBobotTerkumpul = 0;
      let sMaksBobot = 0;

      soalSub.forEach((soal) => {
        const mapelLow = (soal.mapel || s.nama || '').toLowerCase();
        let bobotSoal = 1.0;
        if (mapelLow.includes('matematika') || mapelLow.includes('kuantitatif')) bobotSoal = 1.25;
        else if (mapelLow.includes('penalaran')) bobotSoal = 1.15;
        else if (mapelLow.includes('inggris')) bobotSoal = 1.1;
        sMaksBobot += bobotSoal;

        const ans = jawaban[soal.id];
        const kunci = soal.kunciJawaban || soal.kunci;
        if (!ans || (typeof ans === 'object' && Object.keys(ans).length === 0)) {
          sKosong++;
        } else if (typeof kunci === 'object' && kunci !== null && typeof ans === 'object') {
          const keys = Object.keys(kunci);
          const cocok = keys.filter((k) => String(ans[k] || '').toLowerCase() === String(kunci[k] || '').toLowerCase()).length;
          if (cocok === keys.length) {
            sBenar++;
            sBobotTerkumpul += bobotSoal;
          } else if (cocok > 0) {
            sBobotTerkumpul += bobotSoal * (cocok / keys.length);
            sSalah++;
          } else {
            sSalah++;
          }
        } else if (String(ans).trim().toUpperCase() === String(kunci).trim().toUpperCase()) {
          sBenar++;
          sBobotTerkumpul += bobotSoal;
        } else {
          sSalah++;
        }
      });

      const rasioSub = sMaksBobot > 0 ? sBobotTerkumpul / sMaksBobot : 0;
      const skorSub = isTka ? Math.round((sBenar / (soalSub.length || 1)) * 100) : Math.round(200 + rasioSub * 600);

      return {
        id: s.id,
        kode: s.kode || s.id,
        nama: s.nama,
        skor: skorSub,
        benar: sBenar,
        salah: sSalah,
        kosong: sKosong,
        total: soalSub.length,
      };
    });

    const updatePayload = {
      statusUjian: 'selesai',
      skor: skorFinal,
      skorPersen,
      skorSubtes,
      totalBenar: benar,
      totalSalah: salah,
      totalKosong: kosong,
      totalPelanggaran: 0,
      waktuSelesai: new Date().toISOString(),
    };

    try {
      await updateDoc(leadRef, updatePayload);
    } catch (err) {
      console.warn('[TOBK] Gagal update hasil hitung ulang Firestore:', err);
    }

    const leads = getLocalLeads();
    const item = leads.find((l) => l.pesertaId === pesertaId || l.id === pesertaId);
    if (item) {
      Object.assign(item, updatePayload);
      saveLocalLeads(leads);
    }

    return {
      success: true,
      skor: skorFinal,
      benar,
      salah,
      kosong,
      totalTerjawab: Object.keys(jawaban).length,
      message: `Skor berhasil diterbitkan! Nilai: ${skorFinal} (Benar: ${benar}, Salah: ${salah}, Kosong: ${kosong} dari ${totalSoal} butir soal).`,
    };
  } catch (err) {
    console.error('[TOBK] Gagal hitung ulang:', err);
    return { success: false, message: 'Gagal kalkulasi nilai: ' + err.message };
  }
}

export async function hapusSatuPesertaTobk(pesertaId) {
  if (!pesertaId) return { success: false, message: 'ID Peserta tidak valid' };
  try {
    await deleteDoc(doc(db, 'tobk_event_leads', pesertaId));
  } catch (e) {}
  try {
    await deleteDoc(doc(db, 'tobk_event_jawaban', pesertaId));
  } catch (e) {}
  const leads = getLocalLeads().filter((l) => l.pesertaId !== pesertaId && l.id !== pesertaId);
  saveLocalLeads(leads);
  return { success: true, message: 'Data peserta berhasil dihapus!' };
}
