// src/utils/penagihanCicilan.js
// ============================================================
// PEMANTAU TENGGAT CICILAN & TEMPLATE WHATSAPP PROFESIONAL-HANGAT
// Dipakai bersama oleh Dashboard Admin (Dashboard.jsx) dan
// Dashboard Keuangan Admin (FinanceDashboard.jsx) agar keduanya
// menampilkan tanggal jatuh tempo, urutan cicilan, status urgensi,
// serta pesan WA yang 100% seragam, hangat, dan profesional.
// ============================================================

const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const BULAN_PENDEK = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function formatTanggalIndo(tglStr, pendek = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(tglStr || '').trim());
  if (!m) return tglStr || '—';
  const thn = m[1];
  const blnIdx = parseInt(m[2], 10) - 1;
  const tgl = parseInt(m[3], 10);
  const namaBulan = (pendek ? BULAN_PENDEK : BULAN_ID)[blnIdx];
  if (!namaBulan) return tglStr;
  return `${tgl} ${namaBulan} ${thn}`;
}

export function hitungSelisihHari(targetStr, hariIniStr) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(targetStr || '')) || !/^\d{4}-\d{2}-\d{2}/.test(String(hariIniStr || ''))) {
    return null;
  }
  const t1 = new Date(`${String(targetStr).slice(0, 10)}T00:00:00`).getTime();
  const t0 = new Date(`${String(hariIniStr).slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(t1) || Number.isNaN(t0)) return null;
  return Math.round((t1 - t0) / 86400000);
}

export function normalisasiNomorWa(hp) {
  const digits = String(hp || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return `62${digits}`;
}

function skorWaktuTagihan(t) {
  const ms = t?.createdAt?.toMillis?.() || (typeof t?.createdAt === 'number' ? t.createdAt : 0);
  if (ms > 0) return ms;
  const det = Array.isArray(t?.detailCicilan) ? t.detailCicilan : [];
  const maks = det.reduce((mx, c) => (String(c?.jatuhTempo || '') > mx ? String(c.jatuhTempo) : mx), '');
  return maks ? (Date.parse(maks) || 0) : 0;
}

/**
 * Gabungkan daftar `students` + `finance_tagihan` menjadi daftar siswa dengan
 * sisa tagihan / jadwal cicilan lengkap (tanggal jatuh tempo, urutan cicilan,
 * selisih hari, tingkat urgensi, dan rincian jadwal belum lunas).
 */
export function petakanCicilanSiswa(students = [], tagihanList = [], hariIniStr = '') {
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(hariIniStr || ''))
    ? hariIniStr
    : (() => {
        const n = new Date();
        return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
      })();

  // Peta dokumen finance_tagihan TERBARU per siswa (cocokkan studentId, doc.id, maupun nama)
  const tagihanUrut = [...(tagihanList || [])].sort((a, b) => skorWaktuTagihan(b) - skorWaktuTagihan(a));
  const tagihanByKey = new Map();
  for (const t of tagihanUrut) {
    const sid = String(t?.studentId || '').trim();
    const nm = String(t?.namaSiswa || '').trim().toLowerCase();
    if (sid && !tagihanByKey.has(`id:${sid}`)) tagihanByKey.set(`id:${sid}`, t);
    if (nm && !tagihanByKey.has(`nm:${nm}`)) tagihanByKey.set(`nm:${nm}`, t);
  }

  const hasil = [];

  for (const s of (students || [])) {
    if (!s) continue;
    const stLc = String(s.status || '').trim().toLowerCase();
    if (stLc === 'keluar' || stLc === 'lulus' || stLc === 'alumni') continue;

    const totalTagihan = parseInt(s.totalTagihan || 0, 10) || 0;
    const totalBayar = parseInt(s.totalBayar || 0, 10) || 0;
    const sisa = Math.max(0, totalTagihan - totalBayar);
    if (sisa <= 0) continue;

    const sid = String(s.studentId || '').trim();
    const nmKey = String(s.nama || '').trim().toLowerCase();
    const docTagihan = tagihanByKey.get(`id:${sid}`)
      || tagihanByKey.get(`id:${s.id}`)
      || tagihanByKey.get(`nm:${nmKey}`)
      || null;

    const rawDetails = Array.isArray(docTagihan?.detailCicilan) ? docTagihan.detailCicilan : [];
    const detailNorm = rawDetails.map((c, idx) => ({
      bulanKe: Number(c?.bulanKe || idx + 1),
      nominal: parseInt(c?.nominal || 0, 10) || 0,
      jatuhTempo: String(c?.jatuhTempo || '').slice(0, 10),
      status: String(c?.status || 'Belum Lunas'),
      tanggalBayar: c?.tanggalBayar || '',
    }));

    const totalCicilan = detailNorm.length || parseInt(s.tenor || docTagihan?.tenor || 0, 10) || 0;
    const sudahLunasCount = detailNorm.filter((c) => c.status === 'Lunas').length;
    const belumLunasList = detailNorm
      .filter((c) => c.status !== 'Lunas')
      .sort((a, b) => String(a.jatuhTempo || '9999-99-99').localeCompare(String(b.jatuhTempo || '9999-99-99')))
      .map((c) => {
        const diff = hitungSelisihHari(c.jatuhTempo, today);
        return {
          ...c,
          jatuhTempoLabel: formatTanggalIndo(c.jatuhTempo, false),
          jatuhTempoPendek: formatTanggalIndo(c.jatuhTempo, true),
          selisihHari: diff,
          isTelat: diff !== null && diff < 0,
        };
      });

    const cicilanBerikutnya = belumLunasList[0] || null;
    const jumlahTelat = belumLunasList.filter((c) => c.isTelat).length;
    const selisihHari = cicilanBerikutnya?.selisihHari ?? null;

    let urgensi = 'tanpa_jadwal';
    let prioritas = 4;
    let labelTenggat = 'Jadwal cicilan belum diatur';

    if (cicilanBerikutnya && selisihHari !== null) {
      if (selisihHari < 0) {
        urgensi = 'telat';
        prioritas = 0;
        labelTenggat = `Lewat ${Math.abs(selisihHari)} hari`;
      } else if (selisihHari === 0) {
        urgensi = 'hari_ini';
        prioritas = 1;
        labelTenggat = 'Jatuh tempo hari ini';
      } else if (selisihHari <= 7) {
        urgensi = 'segera';
        prioritas = 2;
        labelTenggat = `${selisihHari} hari lagi`;
      } else {
        urgensi = 'terjadwal';
        prioritas = 3;
        labelTenggat = `${selisihHari} hari lagi`;
      }
    }

    const durasiBulan = parseInt(s.durasiBulan || docTagihan?.durasiBulan || 0, 10) || 0;

    hasil.push({
      id: s.id,
      nama: s.nama || 'Siswa',
      studentId: sid || s.id,
      jenjang: s.jenjang || 'Reguler',
      kelas: s.kelasSekolah || s.kelas || 'Umum',
      hp: s.ortu?.hp || s.noHp || '',
      fotoUrl: s.fotoUrl || s.photoURL || s.foto || null,
      isBlocked: Boolean(s.isBlocked),
      paketNama: s.paketNama || s.detailProgram || '',
      durasiBulan,
      totalTagihan,
      totalBayar,
      sisa,
      totalCicilan,
      sudahLunasCount,
      belumLunasList,
      cicilanBerikutnya,
      jumlahTelat,
      selisihHari,
      urgensi,
      prioritas,
      labelTenggat,
      tanggalMulai: s.tanggalMulai || '',
      tanggalSelesai: s.tanggalSelesai || '',
    });
  }

  // Urutkan paling mendesak dulu: telat (paling dekat/lama) -> hari ini -> <=7 hari -> terjadwal -> tanpa jadwal
  hasil.sort((a, b) => {
    if (a.prioritas !== b.prioritas) return a.prioritas - b.prioritas;
    if (a.selisihHari !== null && b.selisihHari !== null && a.selisihHari !== b.selisihHari) {
      return a.selisihHari - b.selisihHari;
    }
    return b.sisa - a.sisa;
  });

  return hasil;
}

/**
 * Susun pesan WhatsApp penagihan cicilan yang hangat, santun, dan profesional
 * lengkap dengan nama siswa, rincian paket/cicilan ke-berapa, tanggal tenggat,
 * nominal cicilan, dan nomor rekening resmi Bimbel Gemilang.
 */
export function buatPesanWaPenagihan(item) {
  const nama = String(item?.nama || 'Ananda').trim();
  const sisa = parseInt(item?.sisa || 0, 10) || 0;
  const cb = item?.cicilanBerikutnya || null;
  const totalCicilan = item?.totalCicilan || 0;
  const durasi = item?.durasiBulan || 0;

  const nominalTagih = cb?.nominal > 0 ? cb.nominal : sisa;
  const infoPaket = durasi > 0
    ? `Paket Belajar ${durasi} Bulan${totalCicilan > 1 ? ` (Skema Cicilan ${totalCicilan}x)` : ''}`
    : (item?.paketNama || 'Program Bimbingan Belajar Gemilang');

  const barisRincian = [];
  barisRincian.push(`• Nama Siswa : *${nama}*`);
  barisRincian.push(`• Program : ${infoPaket}`);
  if (cb && totalCicilan > 0) {
    barisRincian.push(`• Pembayaran : *Cicilan ke-${cb.bulanKe} dari ${totalCicilan}*`);
  }
  barisRincian.push(`• Nominal : *Rp ${nominalTagih.toLocaleString('id-ID')}*`);
  if (cb?.jatuhTempoLabel && cb.jatuhTempoLabel !== '—') {
    barisRincian.push(`• Tenggat Waktu : *${cb.jatuhTempoLabel}*`);
  }
  if (sisa > nominalTagih) {
    barisRincian.push(`• Total Sisa Keseluruhan : Rp ${sisa.toLocaleString('id-ID')}`);
  }

  let paragrafPembuka = '';
  if (item?.urgensi === 'telat') {
    paragrafPembuka =
      `Izin menyampaikan pengingat ramah terkait administrasi belajar Ananda *${nama}* yang telah melewati tenggat pembayaran pada *${cb?.jatuhTempoLabel || 'periode berjalan'}*. Berikut rinciannya:`;
  } else if (item?.urgensi === 'hari_ini') {
    paragrafPembuka =
      `Izin mengingatkan secara ramah bahwa hari ini (*${cb?.jatuhTempoLabel || 'hari ini'}*) merupakan tenggat pembayaran cicilan belajar Ananda *${nama}*. Berikut rinciannya:`;
  } else if (cb?.jatuhTempoLabel && cb.jatuhTempoLabel !== '—') {
    paragrafPembuka =
      `Izin mengirimkan pengingat ramah menjelang tenggat pembayaran cicilan belajar Ananda *${nama}* agar proses belajar tetap berjalan nyaman dan lancar. Berikut rinciannya:`;
  } else {
    paragrafPembuka =
      `Izin mengonfirmasi terkait administrasi sisa pembayaran bimbingan belajar Ananda *${nama}*. Berikut rinciannya:`;
  }

  const paragrafKonfirmasi = item?.urgensi === 'telat'
    ? 'Apabila Ayah/Bunda sudah melakukan pembayaran atau transfer sebelumnya, mohon maaf dan mohon kesediaannya mengirimkan bukti transfer agar dapat segera kami catat di sistem.'
    : 'Apabila sudah melakukan pembayaran, Ayah/Bunda dapat mengirimkan bukti transfernya ke nomor ini agar segera kami catat & terbitkan kwitansi resminya.';

  return [
    `Assalamu'alaikum / Selamat pagi-siang Ayah/Bunda dari *${nama}* 🙏`,
    '',
    `Semoga Ananda *${nama}* dan keluarga senantiasa dalam keadaan sehat serta semakin bersemangat belajar bersama *Bimbingan Belajar Gemilang*.`,
    '',
    paragrafPembuka,
    ...barisRincian,
    '',
    'Pembayaran dapat dilakukan secara tunai di kantor Bimbel Gemilang atau melalui transfer ke rekening resmi:',
    '🏦 *Bank BSI — 7373265521*',
    'a.n. *Wildan Bima Prakusya*',
    '',
    paragrafKonfirmasi,
    '',
    'Terima kasih banyak atas perhatian, kepercayaan, dan kerja sama Ayah/Bunda dalam mendukung prestasi Ananda. 🙏',
    '',
    'Salam hangat,',
    '*Admin Bimbingan Belajar Gemilang*',
  ].join('\n');
}

/** Gunakan api.whatsapp.com/send agar stabil di WA Web Desktop maupun HP. */
export function buatLinkWaPenagihan(item) {
  const no = normalisasiNomorWa(item?.hp || item?.noHp || '');
  if (!no) return null;
  return `https://api.whatsapp.com/send?phone=${no}&text=${encodeURIComponent(buatPesanWaPenagihan(item))}`;
}

/** Pesan WA hangat & profesional untuk pengingat perpanjangan masa aktif paket belajar. */
export function buatLinkWaPerpanjangan(s) {
  const no = normalisasiNomorWa(s?.noHp || s?.hp || '');
  if (!no) return null;
  const nama = String(s?.nama || 'Ananda').trim();
  const tgl = formatTanggalIndo(s?.tanggalSelesai, false);
  const pembuka = s?.sudahHabis
    ? `Izin menginformasikan secara ramah bahwa masa aktif paket belajar Ananda *${nama}* telah berakhir pada *${tgl}*.`
    : `Izin mengirimkan pengingat ramah bahwa masa aktif paket belajar Ananda *${nama}* akan berakhir pada *${tgl}* (${s?.diffDays} hari lagi).`;

  const pesan = [
    `Assalamu'alaikum / Selamat pagi-siang Ayah/Bunda dari *${nama}* 🙏`,
    '',
    `Semoga Ananda *${nama}* dan keluarga selalu sehat dan semakin semangat meraih prestasi bersama *Bimbingan Belajar Gemilang*.`,
    '',
    pembuka,
    'Agar jadwal pendampingan belajar dan akses e-learning Ananda tetap berjalan lancar tanpa terputus, Ayah/Bunda dapat melakukan perpanjangan paket di kantor Bimbel Gemilang atau melalui transfer ke:',
    '🏦 *Bank BSI — 7373265521*',
    'a.n. *Wildan Bima Prakusya*',
    '',
    'Apabila Ayah/Bunda ingin berkonsultasi mengenai pilihan paket belajar atau sudah melakukan transfer, silakan balas pesan ini ya Ayah/Bunda. Terima kasih banyak atas kepercayaannya. 🙏',
    '',
    'Salam hangat,',
    '*Admin Bimbingan Belajar Gemilang*',
  ].join('\n');

  return `https://api.whatsapp.com/send?phone=${no}&text=${encodeURIComponent(pesan)}`;
}

/**
 * Pesan WA Struk Bukti Pembayaran Cicilan (TAHAP 2 — Pengaman Segitiga Verifikasi):
 * Dikirim ke orang tua dalam 1 klik setelah pembayaran diinput ke sistem,
 * berguna terutama saat orang tua lupa membawa Kartu Cicilan fisik atau bayar via transfer.
 */
export function buatPesanWaStrukBayar({
  nama = 'Ananda',
  noKwitansi = '',
  noKartu = '',
  tanggalBayar = '',
  nominal = 0,
  metode = 'Tunai',
  cicilanKe = null,
  sisaTagihan = 0,
  jatuhTempoBerikut = '',
} = {}) {
  const nom = Math.max(0, Math.round(Number(nominal) || 0));
  const sisa = Math.max(0, Math.round(Number(sisaTagihan) || 0));
  const tglLabel = formatTanggalIndo(tanggalBayar, false);
  const jtBerikutLabel = jatuhTempoBerikut ? formatTanggalIndo(jatuhTempoBerikut, false) : '';

  const baris = [
    `• Nama Siswa : *${String(nama || 'Ananda').trim()}*`,
    `• Tanggal Bayar : ${tglLabel}`,
    `• Nominal Diterima : *Rp ${nom.toLocaleString('id-ID')}* (${metode})`,
  ];
  if (cicilanKe) baris.push(`• Keterangan : Pembayaran Cicilan ke-${cicilanKe}`);
  if (noKwitansi) baris.push(`• No. Kwitansi Sistem : *${noKwitansi}*`);
  if (noKartu) baris.push(`• No. Kartu Cicilan : ${noKartu}`);

  if (sisa <= 0) {
    baris.push(`• Status Tagihan : *LUNAS PENUH* 🎉`);
  } else {
    baris.push(`• Sisa Tagihan Cicilan : *Rp ${sisa.toLocaleString('id-ID')}*`);
    if (jtBerikutLabel && jtBerikutLabel !== '—') {
      baris.push(`• Tenggat Berikutnya : *${jtBerikutLabel}*`);
    }
  }

  return [
    `Assalamu'alaikum / Selamat pagi-siang Ayah/Bunda dari *${String(nama || 'Ananda').trim()}* 🙏`,
    '',
    `Terima kasih banyak, pembayaran cicilan belajar Ananda telah kami terima dan tercatat resmi di sistem *Bimbingan Belajar Gemilang*. Berikut bukti sah pembayarannya:`,
    ...baris,
    '',
    `📌 *Catatan:* Apabila hari ini Kartu Cicilan fisik belum dibawa, Ayah/Bunda dapat membawanya pada kunjungan berikutnya agar Admin menyalin No. Kwitansi *${noKwitansi || 'sistem'}* & membubuhkan paraf pada kartu.`,
    '',
    'Terima kasih atas kepercayaan Ayah/Bunda. 🙏',
    '',
    'Salam hangat,',
    '*Admin Bimbingan Belajar Gemilang*',
  ].join('\n');
}

export function buatLinkWaStrukBayar(data = {}) {
  const no = normalisasiNomorWa(data?.hp || data?.noHp || '');
  if (!no) return null;
  return `https://api.whatsapp.com/send?phone=${no}&text=${encodeURIComponent(buatPesanWaStrukBayar(data))}`;
}

export default {
  formatTanggalIndo,
  hitungSelisihHari,
  normalisasiNomorWa,
  petakanCicilanSiswa,
  buatPesanWaPenagihan,
  buatLinkWaPenagihan,
  buatLinkWaPerpanjangan,
  buatPesanWaStrukBayar,
  buatLinkWaStrukBayar,
};
