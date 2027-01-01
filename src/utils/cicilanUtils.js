// src/utils/cicilanUtils.js
// ============================================================
// MESIN PERHITUNGAN & SINKRONISASI CICILAN ANTI-CELAH (TAHAP 1 — 2027)
// Menjamin 3 invarian mutlak pada setiap jadwal cicilan siswa:
//   1. sum(detailCicilan belum lunas) === sisaTagihan (selalu 100% klop,
//      tidak pernah meleset meski orang tua bayar parsial / beda nominal).
//   2. Tidak pernah memakai Math.ceil() meluber atau setMonth() meluber
//      (tanggal jatuh tempo selalu pakai clamp akhir bulan murni).
//   3. Geser tenggat waktu (reschedule) tercatat resmi beserta tanggal awal,
//      riwayat pergeseran, dan alasan wajib untuk jejak audit Owner.
// Semua fungsi MURNI & teruji di Node (tests/cicilanUtils.test.mjs).
// ============================================================

import { tambahBulanKeTanggal } from './durasiPaket.js';

export const isBarisLunas = (c = {}) => {
  const st = String(c?.status || '').trim();
  return /lunas/i.test(st) && !/belum/i.test(st);
};

const isTanggalISO = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '').slice(0, 10));

/**
 * Bagi totalNominal ke N bagian bilangan bulat yang jumlahnya PERSIS totalNominal
 * (tanpa Math.ceil meluber). Sisa pembagian (modulus) ditaruh pada cicilan terakhir.
 */
export function bagiNominalEksak(totalNominal = 0, jumlahBagian = 1) {
  const total = Math.max(0, Math.round(Number(totalNominal) || 0));
  const n = Math.max(1, Math.floor(Number(jumlahBagian) || 1));
  const dasar = Math.floor(total / n);
  const sisaMod = total - dasar * n;
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? dasar + sisaMod : dasar));
}

/**
 * Hitung daftar tanggal jatuh tempo bulanan murni dengan clamp akhir bulan
 * (31 Jan + 1 bln = 28 Feb, bukan 3 Mar) dan bebas bug zona waktu UTC.
 */
export function buatDaftarJatuhTempo(tanggalCicilan1 = '', tenor = 1) {
  const n = Math.max(1, Math.floor(Number(tenor) || 1));
  const base = String(tanggalCicilan1 || '').slice(0, 10);
  if (!isTanggalISO(base)) return Array.from({ length: n }, () => '');
  return Array.from({ length: n }, (_, i) => tambahBulanKeTanggal(base, i));
}

/**
 * Bangun array `detailCicilan` awal saat akad cicilan (pendaftaran / perpanjangan).
 * Menjamin sum(nominal) === totalTagihan dan seluruh tanggal jatuh tempo valid.
 */
export function buatJadwalCicilan({
  totalTagihan = 0,
  tenor = 1,
  tanggalCicilan1 = '',
  customDueDates = [],
} = {}) {
  const n = Math.max(1, Math.floor(Number(tenor) || 1));
  const nominals = bagiNominalEksak(totalTagihan, n);
  const defaultDates = buatDaftarJatuhTempo(tanggalCicilan1, n);

  return nominals.map((nominal, idx) => {
    const custom = Array.isArray(customDueDates) ? String(customDueDates[idx] || '').slice(0, 10) : '';
    const jatuhTempo = isTanggalISO(custom) ? custom : (defaultDates[idx] || '');
    return {
      bulanKe: idx + 1,
      nominal,
      status: 'Belum Lunas',
      jatuhTempo,
      jatuhTempoAwal: jatuhTempo,
      tanggalBayar: null,
      noKwitansi: null,
      metode: null,
    };
  });
}

/**
 * Redistribusi nominal sisaTagihan ke baris-baris yang belum lunas secara eksak
 * agar sum(belumLunas) === sisaTagihan. Baris yang sudah Lunas tidak disentuh.
 */
export function sinkronkanNominalBelumLunas(detailCicilan = [], sisaTagihan = 0) {
  const list = (Array.isArray(detailCicilan) ? detailCicilan : []).map((c) => ({ ...c }));
  const idxBelum = list.map((c, i) => (isBarisLunas(c) ? -1 : i)).filter((i) => i >= 0);
  const sisa = Math.max(0, Math.round(Number(sisaTagihan) || 0));
  if (idxBelum.length === 0) return list;

  const bagian = bagiNominalEksak(sisa, idxBelum.length);
  idxBelum.forEach((rowIdx, k) => {
    list[rowIdx].nominal = bagian[k];
  });
  return list;
}

/**
 * Terapkan satu pembayaran cicilan RIIL (mendukung nominal pas, bayar lebih,
 * bayar parsial/kurang, maupun pelunasan penuh sekaligus).
 *
 * Mengembalikan:
 *   { ok: true, totalBayarBaru, sisaBaru, detailCicilanBaru, cicilanKeTercatat, lunasPenuh }
 *   atau { ok: false, error }
 */
export function terapkanPembayaranCicilan({
  detailCicilan = [],
  totalTagihan = 0,
  totalBayarSebelum = 0,
  nominalBayar = 0,
  payingIndex = null,
  tanggalBayar = '',
  noKwitansi = '',
  metode = 'Tunai',
} = {}) {
  const tagihanTotal = Math.max(0, Math.round(Number(totalTagihan) || 0));
  const bayarSebelum = Math.max(0, Math.round(Number(totalBayarSebelum) || 0));
  const nominal = Math.round(Number(nominalBayar) || 0);
  const sisaSebelum = Math.max(0, tagihanTotal - bayarSebelum);

  if (nominal <= 0) {
    return { ok: false, error: 'Nominal pembayaran harus lebih dari Rp 0.' };
  }
  if (sisaSebelum <= 0) {
    return { ok: false, error: 'Tagihan siswa ini sudah lunas (sisa Rp 0).' };
  }
  if (nominal > sisaSebelum) {
    return {
      ok: false,
      error: `Nominal bayar (Rp ${nominal.toLocaleString('id-ID')}) melebihi sisa tagihan (Rp ${sisaSebelum.toLocaleString('id-ID')}). Cek kembali angkanya.`,
    };
  }

  const totalBayarBaru = bayarSebelum + nominal;
  const sisaBaru = Math.max(0, tagihanTotal - totalBayarBaru);
  const lunasPenuh = sisaBaru === 0;
  const tgl = isTanggalISO(tanggalBayar) ? String(tanggalBayar).slice(0, 10) : '';

  const list = (Array.isArray(detailCicilan) ? detailCicilan : []).map((c) => ({ ...c }));

  // Tentukan baris target pembayaran: gunakan payingIndex bila sah & belum lunas,
  // selain itu pilih baris pertama yang belum lunas.
  let targetIdx = -1;
  if (payingIndex !== null && payingIndex !== undefined && list[payingIndex] && !isBarisLunas(list[payingIndex])) {
    targetIdx = payingIndex;
  } else {
    targetIdx = list.findIndex((c) => !isBarisLunas(c));
  }

  let cicilanKeTercatat = null;

  if (targetIdx === -1) {
    // Belum ada baris belum lunas (mis. tagihan lama belum punya rincian): tambahkan baris pembayaran riil
    const nextNo = list.length + 1;
    list.push({
      bulanKe: nextNo,
      nominal,
      status: 'Lunas',
      jatuhTempo: tgl,
      jatuhTempoAwal: tgl,
      tanggalBayar: tgl,
      noKwitansi: noKwitansi || null,
      metode: metode || 'Tunai',
    });
    cicilanKeTercatat = nextNo;
    if (sisaBaru > 0) {
      const jtBerikut = tgl ? tambahBulanKeTanggal(tgl, 1) : '';
      list.push({
        bulanKe: nextNo + 1,
        nominal: sisaBaru,
        status: 'Belum Lunas',
        jatuhTempo: jtBerikut,
        jatuhTempoAwal: jtBerikut,
        tanggalBayar: null,
        noKwitansi: null,
        metode: null,
        keterangan: 'Sisa tagihan berikutnya',
      });
    }
  } else {
    const lama = list[targetIdx];
    const nominalRencana = Math.round(Number(lama.nominal) || 0);
    cicilanKeTercatat = Number(lama.bulanKe || (targetIdx + 1));

    const catatanBeda = nominal !== nominalRencana
      ? (nominal < nominalRencana
          ? `Bayar sebagian (rencana Rp ${nominalRencana.toLocaleString('id-ID')})`
          : `Bayar lebih dari jadwal (rencana Rp ${nominalRencana.toLocaleString('id-ID')})`)
      : (lama.keterangan || '');

    list[targetIdx] = {
      ...lama,
      nominal,
      nominalRencana: lama.nominalRencana || nominalRencana,
      status: 'Lunas',
      tanggalBayar: tgl,
      noKwitansi: noKwitansi || null,
      metode: metode || 'Tunai',
      ...(catatanBeda ? { keterangan: catatanBeda } : {}),
    };

    if (lunasPenuh) {
      // Hapus baris belum lunas yang sudah tercover pelunasan penuh ini agar tidak menyisakan baris Rp 0
      const dibersihkan = list
        .filter((c) => isBarisLunas(c))
        .map((c, i) => ({ ...c, bulanKe: i + 1 }));
      return {
        ok: true,
        totalBayarBaru,
        sisaBaru: 0,
        detailCicilanBaru: dibersihkan,
        cicilanKeTercatat,
        lunasPenuh: true,
      };
    }

    // Masih ada sisaBaru > 0: cek apakah masih ada baris belum lunas
    const sisaBarisBelum = list.filter((c) => !isBarisLunas(c));
    if (sisaBarisBelum.length > 0) {
      const tersinkron = sinkronkanNominalBelumLunas(list, sisaBaru);
      return {
        ok: true,
        totalBayarBaru,
        sisaBaru,
        detailCicilanBaru: tersinkron,
        cicilanKeTercatat,
        lunasPenuh: false,
      };
    }

    // Tidak ada lagi baris belum lunas (baris terakhir dibayar kurang/parsial!)
    // -> WAJIB tambahkan 1 baris lanjutan agar sisa tagihan tidak pernah "menghilang" (cegah bug Wahyu!)
    const acuanTgl = isTanggalISO(lama.jatuhTempo) ? lama.jatuhTempo : tgl;
    const jtLanjutan = acuanTgl ? tambahBulanKeTanggal(acuanTgl, 1) : '';
    list.push({
      bulanKe: list.length + 1,
      nominal: sisaBaru,
      status: 'Belum Lunas',
      jatuhTempo: jtLanjutan,
      jatuhTempoAwal: jtLanjutan,
      tanggalBayar: null,
      noKwitansi: null,
      metode: null,
      keterangan: 'Sisa pelunasan dari cicilan sebelumnya',
    });
  }

  return {
    ok: true,
    totalBayarBaru,
    sisaBaru,
    detailCicilanBaru: list,
    cicilanKeTercatat,
    lunasPenuh,
  };
}

/**
 * Geser tanggal jatuh tempo satu baris cicilan belum lunas secara resmi
 * dengan jejak audit (tanggal awal tetap tersimpan + riwayat pergeseran).
 */
export function geserTenggatCicilan({
  detailCicilan = [],
  index = -1,
  tanggalBaru = '',
  alasan = '',
  tanggalHariIni = '',
} = {}) {
  const list = (Array.isArray(detailCicilan) ? detailCicilan : []).map((c) => ({ ...c }));
  if (index < 0 || index >= list.length) {
    return { ok: false, error: 'Baris cicilan tidak ditemukan.' };
  }
  const target = list[index];
  if (isBarisLunas(target)) {
    return { ok: false, error: 'Cicilan yang sudah Lunas tidak bisa digeser tenggatnya.' };
  }
  const tglBaru = String(tanggalBaru || '').slice(0, 10);
  if (!isTanggalISO(tglBaru)) {
    return { ok: false, error: 'Pilih tanggal tenggat baru yang valid (YYYY-MM-DD).' };
  }
  const alasanBersih = String(alasan || '').trim();
  if (alasanBersih.length < 5) {
    return { ok: false, error: 'Alasan geser tenggat wajib diisi minimal 5 karakter (jejak audit Owner).' };
  }
  const tglLama = String(target.jatuhTempo || '').slice(0, 10);
  if (tglBaru === tglLama) {
    return { ok: false, error: 'Tanggal baru sama dengan tanggal tenggat sebelumnya.' };
  }

  const riwayatLama = Array.isArray(target.riwayatGeserTenggat) ? target.riwayatGeserTenggat : [];
  list[index] = {
    ...target,
    jatuhTempoAwal: target.jatuhTempoAwal || tglLama,
    jatuhTempo: tglBaru,
    riwayatGeserTenggat: [
      ...riwayatLama,
      {
        dari: tglLama,
        ke: tglBaru,
        alasan: alasanBersih,
        pada: isTanggalISO(tanggalHariIni) ? String(tanggalHariIni).slice(0, 10) : '',
      },
    ],
  };

  return {
    ok: true,
    detailCicilanBaru: list,
    bulanKe: Number(target.bulanKe || (index + 1)),
    dari: tglLama,
    ke: tglBaru,
    alasan: alasanBersih,
  };
}

export default {
  isBarisLunas,
  bagiNominalEksak,
  buatDaftarJatuhTempo,
  buatJadwalCicilan,
  sinkronkanNominalBelumLunas,
  terapkanPembayaranCicilan,
  geserTenggatCicilan,
};
