// src/data/bankSoalSmp9Data.js
// Bank Soal Master Resmi E-Learning Reguler SMP Kelas 9 — 5 Mapel Lengkap (1.035 soal · 100% Eksak per Bab & Subbab)
import { BANK_SOAL_SMP9_MTK } from './bankSoalSmp9/mtk.js';
import { BANK_SOAL_SMP9_IPA } from './bankSoalSmp9/ipa.js';
import { BANK_SOAL_SMP9_IPS } from './bankSoalSmp9/ips.js';
import { BANK_SOAL_SMP9_BIND } from './bankSoalSmp9/bind.js';
import { BANK_SOAL_SMP9_BING } from './bankSoalSmp9/bing.js';

export const BANK_SOAL_SMP9 = [
  ...BANK_SOAL_SMP9_MTK,
  ...BANK_SOAL_SMP9_IPA,
  ...BANK_SOAL_SMP9_IPS,
  ...BANK_SOAL_SMP9_BIND,
  ...BANK_SOAL_SMP9_BING,
];

function acakArray(arr = []) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function rakitPaketStrict(poolAll, {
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
  const semuaMapel = poolAll.filter((q) => !mapelKode || q.mapelKode === mapelKode);
  if (semuaMapel.length === 0) return [];

  const urutkanSegar = (list) => [
    ...acakArray(list.filter((q) => !sudahSet.has(q.id))),
    ...acakArray(list.filter((q) => sudahSet.has(q.id))),
  ];

  // Mode Berkala: sengaja campur lintas bab, utamakan bab yang skornya < 80
  if (mode === 'berkala') {
    const lemah = semuaMapel.filter((q) => (riwayatPenguasaan?.[q.babId]?.skorTerakhir ?? 0) < 80);
    const terpakai = new Set();
    const hasil = [];
    for (const q of [...urutkanSegar(lemah), ...urutkanSegar(semuaMapel)]) {
      if (hasil.length >= targetJumlah) break;
      if (terpakai.has(q.id)) continue;
      terpakai.add(q.id);
      hasil.push(q);
    }
    return hasil;
  }

  // Mode Subbab (Latihan Pemahaman / Tantangan Subbab): STRICTLY jaga kemurnian subbab!
  if (babId && subbabHuruf) {
    const exactSubbab = urutkanSegar(
      semuaMapel.filter((q) => q.babId === babId && q.subbabHuruf === subbabHuruf)
    );
    if (exactSubbab.length > 0) {
      // Latihan Pemahaman: 100% murni dari subbab ini (tidak pernah campur subbab lain!)
      if (mode === 'pemahaman') {
        return exactSubbab.slice(0, targetJumlah);
      }
      // Tantangan Subbab: jika subbab punya >= 5 soal, tetap 100% murni subbab tersebut!
      if (exactSubbab.length >= 5) {
        return exactSubbab.slice(0, targetJumlah);
      }
      // Jika subbab < 5 soal (kasus langka), lengkapi secukupnya hanya dari BAB YANG SAMA (tidak lintas bab)
      const sameBabOther = urutkanSegar(
        semuaMapel.filter((q) => q.babId === babId && q.subbabHuruf !== subbabHuruf)
      );
      return [...exactSubbab, ...sameBabOther].slice(0, Math.min(targetJumlah, exactSubbab.length + sameBabOther.length));
    }
  }

  // Mode Evaluasi Bab (atau latihan tingkat Bab): STRICTLY dari BAB YANG SAMA, seimbang per subbab (round-robin)!
  if (babId) {
    const sameBab = semuaMapel.filter((q) => q.babId === babId);
    if (sameBab.length > 0) {
      const bySub = {};
      sameBab.forEach((q) => {
        const k = q.subbabHuruf || 'A';
        if (!bySub[k]) bySub[k] = [];
        bySub[k].push(q);
      });
      const subKeys = Object.keys(bySub).sort();
      const queues = subKeys.map((k) => urutkanSegar(bySub[k]));
      const hasil = [];
      let round = 0;
      while (hasil.length < targetJumlah) {
        let addedAny = false;
        for (const qList of queues) {
          if (round < qList.length && hasil.length < targetJumlah) {
            hasil.push(qList[round]);
            addedAny = true;
          }
        }
        if (!addedAny) break;
        round += 1;
      }
      return hasil;
    }
  }

  return urutkanSegar(semuaMapel).slice(0, targetJumlah);
}

function hitungStatistikPool(poolAll, mapelKode = null) {
  const list = mapelKode ? poolAll.filter((q) => q.mapelKode === mapelKode) : poolAll;
  return {
    total: list.length,
    bergambar: list.filter((q) => Boolean(q.gambarUrl) || (Array.isArray(q.opsiGambar) && q.opsiGambar.length > 0)).length,
    mudah: list.filter((q) => q.kesulitan === 'mudah').length,
    sedang: list.filter((q) => q.kesulitan === 'sedang').length,
    sulit: list.filter((q) => q.kesulitan === 'sulit' || q.kesulitan === 'sangat-sulit').length,
  };
}

export function rakitPaketLatihanSmp9(opts = {}) {
  return rakitPaketStrict(BANK_SOAL_SMP9, opts);
}

export function hitungStatistikBankSoalSmp9(mapelKode = null) {
  return hitungStatistikPool(BANK_SOAL_SMP9, mapelKode);
}

export function hitungSoalPerSubbabSmp9(babId) {
  const map = {};
  BANK_SOAL_SMP9.forEach((q) => {
    if (q.babId === babId) {
      const k = q.subbabHuruf || 'A';
      map[k] = (map[k] || 0) + 1;
    }
  });
  return map;
}

export default BANK_SOAL_SMP9;
