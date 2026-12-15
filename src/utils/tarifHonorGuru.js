// src/utils/tarifHonorGuru.js
// ============================================================
// STANDAR TARIF HONOR TENTOR BIMBEL GEMILANG (PER SESI)
// Satu sumber kebenaran untuk ClassSession.jsx, TeacherSalaries.jsx,
// SesiGuruPage.jsx, dan PanelSimulasiKelas.jsx:
//   - SD Reguler (Kelas 3-5, 60 menit) : Rp 25.000 / sesi
//   - Kelas 6 SD (90 menit)            : Rp 27.000 / sesi
//   - SMP Reguler (Kelas 7-9, 90 mnt)  : Rp 30.000 / sesi
//   - SMA Reguler (90 menit)           : Rp 30.000 / sesi (bisa naik 35-45rb bila murid bertambah)
//   - Kelas TKA Khusus (60 menit)      : Rp 25.000 / sesi
//   - TSP (Pendampingan luar jam, 60m) : Rp 20.000 / sesi
//   - Siswa 0 Hadir (tentor datang, kelas kosong/izin semua):
//     50% dibulatkan ke bawah ke ribuan terdekat:
//       25.000 -> 12.000, 27.000 -> 13.000, 30.000 -> 15.000, 20.000 -> 10.000
// ============================================================

export const TARIF_STANDAR_GEMILANG = [
  { id: 'sd', label: 'SD', pricePerHour: 25000, durasiMenit: 60 },
  { id: 'kelas6sd', label: 'Kelas 6 SD', pricePerHour: 27000, durasiMenit: 90 },
  { id: 'smp', label: 'SMP', pricePerHour: 30000, durasiMenit: 90 },
  { id: 'sma', label: 'SMA', pricePerHour: 30000, durasiMenit: 90 },
  { id: 'tka', label: 'TKA', pricePerHour: 25000, durasiMenit: 60 },
  { id: 'tsp', label: 'TSP', pricePerHour: 20000, durasiMenit: 60 },
];

export const NOMINAL_CEPAT_HONOR = [
  10000, 12000, 13000, 15000, 20000, 25000, 27000, 30000, 35000, 40000, 45000, 50000,
];

/**
 * Hitung honor setengah harga (50%) saat tentor hadir tetapi 0 siswa hadir,
 * dibulatkan ke bawah ke kelipatan Rp 1.000 (contoh: 25.000 -> 12.000, 27.000 -> 13.000).
 */
export function hitungHonorKosong50Persen(tarifPenuh) {
  const n = Number(tarifPenuh) || 0;
  if (n <= 0) return 0;
  return Math.floor((n * 0.5) / 1000) * 1000;
}

/**
 * Deteksi apakah jadwal merupakan sesi Clinic Service / TSP (bimbingan di luar reguler).
 */
export function isSesiClinicTsp(schedule = {}) {
  if (!schedule || typeof schedule !== 'object') return false;
  if (schedule.isClinicTsp === true) return true;
  const prog = String(schedule.program || '').toLowerCase();
  const mapel = String(schedule.mapelId || '').toLowerCase();
  const title = String(schedule.title || '').toLowerCase();
  if (/\btsp\b/.test(prog) || prog.includes('clinic') || prog.includes('klinik')) return true;
  if (mapel === 'tsp' || mapel === 'clinic_tsp') return true;
  if (/\btsp\b/.test(title) || title.includes('clinic service') || title.includes('klinik pr')) return true;
  return false;
}

/**
 * Tentukan tarif per sesi & nominal honor mengajar dari jadwal + daftar tarif aktif + jumlah siswa hadir.
 */
export function hitungHonorSesiMengajar({
  schedule = {},
  rates = TARIF_STANDAR_GEMILANG,
  siswaHadirList = [],
  materiAktual = '',
  adaSiswaHadirClinic = undefined,
}) {
  const daftarTarif = Array.isArray(rates) && rates.length > 0 ? rates : TARIF_STANDAR_GEMILANG;
  const level = String(schedule.level || 'SD').trim();
  const levelLc = level.toLowerCase();
  const teksJadwal = `${schedule.title || ''} ${schedule.program || ''} ${schedule.namaKelas || ''} ${materiAktual || ''}`.toLowerCase();
  const clinicTsp = isSesiClinicTsp(schedule);

  const cariTarif = (predikat) => daftarTarif.find(predikat) || null;
  let match = null;

  // 1. Prioritas 1: TSP / Clinic Service (Pendampingan luar jam reguler -> Rp 20.000)
  if (clinicTsp || /\btsp\b/.test(teksJadwal) || teksJadwal.includes('pendampingan')) {
    match = cariTarif((r) => (r.id || '').toLowerCase() === 'tsp' || (r.label || '').toLowerCase().includes('tsp'));
    if (!match) match = { id: 'tsp', label: 'TSP', pricePerHour: 20000 };
  }

  // 2. Prioritas 2: Kelas Khusus TKA (60 menit -> Rp 25.000)
  if (!match && /\btka\b/.test(teksJadwal)) {
    match = cariTarif((r) => (r.id || '').toLowerCase() === 'tka' || (r.label || '').toLowerCase().includes('tka'));
    if (!match) match = { id: 'tka', label: 'TKA', pricePerHour: 25000 };
  }

  // 3. Prioritas 3: Tarif spesifik per kelas (mis. "Kelas 6 SD" -> Rp 27.000)
  // Jika 0 siswa hadir, tetap baca kelas dari roster jadwal agar tarif dasar tidak meleset!
  const sumberSiswa = siswaHadirList.length > 0 ? siswaHadirList : (schedule.students || []);
  const kelasUnik = [...new Set(sumberSiswa.map((s) => s.kelas || s.kelasSekolah).filter(Boolean))];
  if (!match) {
    for (const kv of kelasUnik) {
      const label = `kelas ${kv} ${level}`.toLowerCase().trim();
      const f = cariTarif((r) => (r.label || '').toLowerCase().trim() === label);
      if (f) { match = f; break; }
    }
    // Fallback deteksi Kelas 6 SD dari teks jadwal atau angka kelas "6"
    if (!match && levelLc === 'sd' && (kelasUnik.some((k) => String(k).includes('6')) || teksJadwal.includes('kelas 6') || teksJadwal.includes('6 sd'))) {
      match = cariTarif((r) => (r.id || '').toLowerCase() === 'kelas6sd' || (r.label || '').toLowerCase().includes('kelas 6'));
      if (!match) match = { id: 'kelas6sd', label: 'Kelas 6 SD', pricePerHour: 27000 };
    }
  }

  // 4. Prioritas 4: Tarif jenjang reguler (SD 25rb, SMP 30rb, SMA 30rb)
  if (!match) {
    match = cariTarif((r) => (r.id || '').toLowerCase() === levelLc || (r.label || '').toLowerCase() === levelLc);
  }

  const tarifDefault = levelLc === 'smp' || levelLc === 'sma' ? 30000 : 25000;
  const tarifPenuh = Number(match?.pricePerHour) || tarifDefault;

  // 5. Aturan Kelas Kosong (0 siswa hadir, tentor sudah datang) -> 50% dibulatkan ke bawah ke ribuan
  // Khusus Clinic Service / TSP tanpa roster tetap, bila tentor menandai ada siswa datang walk-in (adaSiswaHadirClinic === true), honor penuh.
  const isKelasKosong = typeof adaSiswaHadirClinic === 'boolean'
    ? (siswaHadirList.length === 0 && !adaSiswaHadirClinic)
    : siswaHadirList.length === 0;
  const nominal = isKelasKosong ? hitungHonorKosong50Persen(tarifPenuh) : Math.round(tarifPenuh);

  const labelTarif = match?.label || level;
  const infoKosong = isKelasKosong ? ' [Siswa Kosong/Izin - 50%]' : '';
  const detailTxt = `${schedule.program || 'Reguler'} - ${labelTarif}${infoKosong} - ${materiAktual}`;

  return {
    nominal,
    tarifPenuh,
    isKelasKosong,
    labelTarif,
    detailTxt,
    statusGaji: 'Menunggu Validasi',
  };
}

export default {
  TARIF_STANDAR_GEMILANG,
  NOMINAL_CEPAT_HONOR,
  isSesiClinicTsp,
  hitungHonorKosong50Persen,
  hitungHonorSesiMengajar,
};
