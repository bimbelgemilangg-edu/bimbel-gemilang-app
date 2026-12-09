// src/data/bankSoalSmp7Data.js
// Bank Soal Master Resmi E-Learning Reguler SMP Kelas 7 — 5 Mapel Lengkap (837 soal · DOM-parsed & teraudit 100%)
import { BANK_SOAL_SMP7_MTK } from './bankSoalSmp7/mtk.js';
import { BANK_SOAL_SMP7_IPA } from './bankSoalSmp7/ipa.js';
import { BANK_SOAL_SMP7_IPS } from './bankSoalSmp7/ips.js';
import { BANK_SOAL_SMP7_BIND } from './bankSoalSmp7/bind.js';
import { BANK_SOAL_SMP7_BING } from './bankSoalSmp7/bing.js';

export const BANK_SOAL_SMP7 = [
  ...BANK_SOAL_SMP7_MTK,
  ...BANK_SOAL_SMP7_IPA,
  ...BANK_SOAL_SMP7_IPS,
  ...BANK_SOAL_SMP7_BIND,
  ...BANK_SOAL_SMP7_BING,
];

// ============================================================
// MESIN PEMILIH SOAL OTOMATIS — 4 MODE LATIHAN GEMILANG
// ============================================================
function acakArray(arr = []) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function rakitPaketLatihanSmp7({
  mode = 'pemahaman',
  mapelKode,
  babId = null,
  subbabHuruf = null,
  riwayatPenguasaan = {},
  soalSudahDikerjakan = [],
} = {}) {
  const targetJumlah =
    mode === 'pemahaman' ? 5 :
    mode === 'tantangan' ? 10 :
    mode === 'evaluasi' ? 20 :
    10;

  const sudahSet = new Set(soalSudahDikerjakan || []);
  const semuaMapel = BANK_SOAL_SMP7.filter((q) => !mapelKode || q.mapelKode === mapelKode);
  if (semuaMapel.length === 0) return [];

  const urutkanSegar = (list) => [
    ...acakArray(list.filter((q) => !sudahSet.has(q.id))),
    ...acakArray(list.filter((q) => sudahSet.has(q.id))),
  ];

  let hasil = [];
  const terpakai = new Set();
  const tambah = (list) => {
    for (const q of list) {
      if (hasil.length >= targetJumlah) break;
      if (terpakai.has(q.id)) continue;
      terpakai.add(q.id);
      hasil.push(q);
    }
  };

  if (mode === 'berkala') {
    const lemah = semuaMapel.filter((q) => (riwayatPenguasaan?.[q.babId]?.skorTerakhir ?? 0) < 80);
    tambah(urutkanSegar(lemah));
    tambah(urutkanSegar(semuaMapel));
  } else {
    if (babId && subbabHuruf) {
      tambah(urutkanSegar(semuaMapel.filter((q) => q.babId === babId && q.subbabHuruf === subbabHuruf)));
    }
    if (babId) {
      tambah(urutkanSegar(semuaMapel.filter((q) => q.babId === babId)));
    }
    tambah(urutkanSegar(semuaMapel));
  }

  return hasil.slice(0, targetJumlah);
}

export function hitungStatistikBankSoalSmp7(mapelKode = null) {
  const list = mapelKode ? BANK_SOAL_SMP7.filter((q) => q.mapelKode === mapelKode) : BANK_SOAL_SMP7;
  return {
    total: list.length,
    bergambar: list.filter((q) => Boolean(q.gambarUrl) || (Array.isArray(q.opsiGambar) && q.opsiGambar.length > 0)).length,
    mudah: list.filter((q) => q.kesulitan === 'mudah').length,
    sedang: list.filter((q) => q.kesulitan === 'sedang').length,
    sulit: list.filter((q) => q.kesulitan === 'sulit' || q.kesulitan === 'sangat-sulit').length,
  };
}

export default BANK_SOAL_SMP7;
