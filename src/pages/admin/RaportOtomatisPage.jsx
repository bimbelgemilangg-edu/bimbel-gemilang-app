// src/pages/admin/RaportOtomatisPage.jsx
// ============================================================
// PUSAT RAPOR SISWA & UNDUH PDF ADMIN — BIMBINGAN BELAJAR GEMILANG
// - Kelengkapan dihitung berdasarkan MAPEL WAJIB JENJANG (bukan tentor lama):
//     * SD (Kelas 1–6)     : 4 Mapel Wajib (MTK, B. Indonesia, B. Inggris, IPA/IPAS)
//     * SMP Kelas 7–8      : 5 Mapel Wajib (MTK, B. Indonesia, B. Inggris, IPA, IPS)
//     * SMP Kelas 9        : 4 Mapel Wajib (MTK, B. Indonesia, B. Inggris, IPA) — IPS diganti Pendampingan TKA
//     * SMA (Kelas 10–12)  : Sesuai mapel aktif / terdaftar
// - Terhubung otomatis dengan:
//     * 3 Nilai Resmi & Capaian Tentor (`laporan_belajar`)
//     * Hasil Try Out Akbar TKA SD / TKA SMP / UTBK SMA (`tobk_event_leads`)
//     * Hasil Latihan Kelas Pendampingan TKA (`gemilang_hasil_terbitan_siswa`)
//     * Kuis Kelas, Absensi & Foto Profil Siswa (`students`)
// - UI/UX ringkas, bebas teks teknis yang membingungkan, tombol Download PDF 1 klik per siswa & massal.
// ============================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SidebarAdmin from '../../components/SidebarAdmin';
import { collection, getDocs, getDoc, setDoc, doc, serverTimestamp, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import {
  hitungRaportSemuaSiswa, rentangPeriode, bangunDokumenRaport, predikatDariNilai,
  bolehTimpaRaportFinal, VERSI_MESIN, MAPEL_PROSES, cocokSasaran, buatRingkasan,
  alasanSiswaNonaktif,
} from '../../utils/raportOtomatis';
import { kodeKurikulumDariNama } from '../../utils/identitasMapel';
import { htmlRaportSiswa, htmlRaportMassal, judulCetakRaport, labelPeriodeManusiawi } from '../../utils/raportCetak';
import { cetakLewatIframe } from '../../utils/kwitansi';
import { RAPORT_COLLECTIONS } from '../../firebase/raportCollection';
import { catatAudit, aktorSaatIni, KATEGORI } from '../../utils/auditLog';
import {
  FIELD_LAPORAN_BELAJAR, bentukSakelarLaporan, pengisianDibuka, tombolSakelarLaporan,
  normalisasiAliasMapel,
} from '../../utils/laporanBelajar';

const LABEL_MAPEL = {
  mtk: { nama: 'Matematika', singkat: 'MTK' },
  bind: { nama: 'Bahasa Indonesia', singkat: 'B.IND' },
  bing: { nama: 'Bahasa Inggris', singkat: 'B.ING' },
  ipa: { nama: 'IPA', singkat: 'IPA' },
  ips: { nama: 'IPS', singkat: 'IPS' },
  fis: { nama: 'Fisika', singkat: 'FIS' },
  kim: { nama: 'Kimia', singkat: 'KIM' },
  bio: { nama: 'Biologi', singkat: 'BIO' },
  eko: { nama: 'Ekonomi', singkat: 'EKO' },
  geo: { nama: 'Geografi', singkat: 'GEO' },
  sos: { nama: 'Sosiologi', singkat: 'SOS' },
  sej: { nama: 'Sejarah', singkat: 'SEJ' },
  pkn: { nama: 'PPKn', singkat: 'PKN' },
};

const URUTAN_MAPEL = ['mtk', 'bind', 'bing', 'ipa', 'ips', 'fis', 'kim', 'bio', 'eko', 'geo', 'sos', 'sej', 'pkn'];

function kanonikMapel(kode, nama, isSd = false) {
  let k = normalisasiAliasMapel(kode) || normalisasiAliasMapel(nama) || kodeKurikulumDariNama(nama || kode) || '';
  k = String(k || kode || nama || 'umum').toLowerCase().trim();
  if (isSd && k === 'ipas') k = 'ipa';
  return k;
}

function deteksiTingkatAngka(kelasStr = '', jenjangStr = '') {
  const gab = `${kelasStr} ${jenjangStr}`.toLowerCase();
  const m = gab.match(/\b(1[0-2]|[1-9])\b/);
  const angka = m ? Number(m[1]) : 0;
  let jenj = String(jenjangStr || '').trim().toUpperCase();
  if (!jenj) {
    if (gab.includes('sma') || gab.includes('smk') || angka >= 10) jenj = 'SMA';
    else if (gab.includes('smp') || gab.includes('mts') || (angka >= 7 && angka <= 9)) jenj = 'SMP';
    else if (gab.includes('sd') || gab.includes('mi') || (angka >= 1 && angka <= 6)) jenj = 'SD';
  }
  return { angka, jenjang: jenj };
}

/**
 * Standar Mapel Wajib per Jenjang & Kelas:
 * - SD (Kelas 1–6)  : 4 mapel wajib (MTK, Bahasa Indonesia, Bahasa Inggris, IPA)
 * - SMP Kelas 7–8   : 5 mapel wajib (MTK, Bahasa Indonesia, Bahasa Inggris, IPA, IPS)
 * - SMP Kelas 9     : 4 mapel wajib (MTK, Bahasa Indonesia, Bahasa Inggris, IPA) — IPS diganti Pendampingan TKA
 * - SMA / lainnya   : Mengikuti mapel yang terisi/terdaftar
 */
function daftarMapelWajibSiswa(r = {}) {
  const { angka, jenjang } = deteksiTingkatAngka(r.studentKelas || '', r.jenjang || '');
  if (jenjang === 'SD' || (angka >= 1 && angka <= 6)) {
    return ['mtk', 'bind', 'bing', 'ipa'];
  }
  if (jenjang === 'SMP' || (angka >= 7 && angka <= 9)) {
    if (angka === 9) return ['mtk', 'bind', 'bing', 'ipa'];
    return ['mtk', 'bind', 'bing', 'ipa', 'ips'];
  }
  return []; // SMA: fleksibel sesuai mapel yang diikuti siswa
}

const gayaKartu = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 14,
  padding: 16,
  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)',
};
const gayaTh = {
  borderBottom: '1.5px solid #e2e8f0',
  padding: '10px 10px',
  textAlign: 'left',
  background: '#f8fafc',
  fontSize: 11.5,
  fontWeight: 800,
  color: '#334155',
  whiteSpace: 'nowrap',
};
const gayaTd = {
  borderBottom: '1px solid #f1f5f9',
  padding: '10px 10px',
  fontSize: 12.5,
  verticalAlign: 'middle',
};

const warnaPredikat = (huruf) => ({ A: '#15803d', B: '#1d4ed8', C: '#b45309', D: '#7e22ce', '—': '#64748b' }[huruf] || '#334155');
const latarPredikat = (huruf) => ({ A: '#dcfce7', B: '#dbeafe', C: '#fef3c7', D: '#f3e8ff', '—': '#f1f5f9' }[huruf] || '#f1f5f9');
const fmtAngka = (n) => (Number.isFinite(n) ? n : '—');
const normNama = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

function bulanIni() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function awalSemesterIni() {
  const d = new Date();
  const blnAwal = d.getMonth() + 1 >= 7 ? '07' : '01';
  return `${d.getFullYear()}-${blnAwal}`;
}
function geserBulan(ym, delta) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!m) return bulanIni();
  const d = new Date(Number(m[1]), Number(m[2]) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function fmtTglPendek(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function BarisReparasi({ kunci, hit, kandidat, sedang, onSimpan }) {
  const [pilih, setPilih] = useState('');
  const total = Object.values(hit).reduce((a, b) => a + b, 0);
  const rincian = Object.entries(hit).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ');
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', border: '1px solid #fde68a', background: '#fffbeb', borderRadius: 8, padding: '6px 10px', marginTop: 6 }}>
      <div style={{ flex: '1 1 240px', fontSize: 11.5, color: '#78350f' }}>
        <b>{kunci}</b> <span style={{ color: '#a16207' }}>· {total} log ({rincian})</span>
      </div>
      <select value={pilih} onChange={(e) => setPilih(e.target.value)} style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 11.5, flex: '1 1 200px' }}>
        <option value="">— pilih siswa tujuan —</option>
        {kandidat.map((s) => (
          <option key={s.id} value={s.studentId || s.id}>
            {s.nama || s.name} · {s.studentId || s.id} · {s.kelas || s.kelasSekolah || ''}
          </option>
        ))}
      </select>
      <button type="button" disabled={!pilih || sedang} onClick={() => onSimpan(kunci, pilih)}
        style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: '#b45309', color: '#fff', fontWeight: 700, fontSize: 11, cursor: pilih && !sedang ? 'pointer' : 'default', opacity: pilih && !sedang ? 1 : 0.6 }}>
        {sedang ? '…' : 'Pasangkan'}
      </button>
    </div>
  );
}

/**
 * Menyelaraskan hasil rapor setiap siswa dengan:
 * 1) Foto profil siswa (`fotoUrl`)
 * 2) 3 Nilai Resmi & Capaian Tentor (`laporan_belajar`) dengan deduplikasi mapel kanonik (MAPEL-003 -> ipa)
 * 3) Standar mapel wajib per jenjang (SD 4 mapel, SMP 7–8 5 mapel, SMP 9 4 mapel tanpa IPS wajib)
 * 4) Hasil Try Out Akbar (`tobk_event_leads`) & Paket Pendampingan TKA (`gemilang_hasil_terbitan_siswa`)
 */
function selaraskanHasilLengkap(
  siswaHasil = [],
  laporanList = [],
  siswaMentah = [],
  tobkLeads = [],
  hasilPendampinganList = [],
  periodeLabel = '',
  jendela = null,
) {
  const fotoByKey = new Map();
  const docKeNim = new Map();
  (siswaMentah || []).forEach((s) => {
    const foto = String(s?.fotoUrl || s?.photoUrl || s?.foto || s?.avatarUrl || '').trim();
    const sid = String(s?.studentId || s?.nim || '').trim();
    const docId = String(s?.id || '').trim();
    if (docId && sid) docKeNim.set(docId, sid);
    if (foto) {
      if (sid) fotoByKey.set(sid, foto);
      if (docId) fotoByKey.set(docId, foto);
    }
  });

  const isRentang = String(periodeLabel || '').includes('..');
  const [pA, pB] = isRentang ? String(periodeLabel).split('..') : [periodeLabel, periodeLabel];
  const cocokPeriode = (p) => {
    const s = String(p || '').trim();
    if (!s) return false;
    if (s === periodeLabel) return true;
    if (isRentang && /^\d{4}-\d{2}$/.test(s)) return s >= pA && s <= pB;
    return false;
  };
  const dalamJendela = (isoOrMs) => {
    if (!jendela || !isoOrMs) return true;
    const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(String(isoOrMs));
    if (!Number.isFinite(ms)) return true;
    return ms >= jendela.mulaiMs && ms < jendela.selesaiMs;
  };

  // 1. Peta laporan_belajar terbaru per (siswa, mapel kanonik)
  const lapPerSiswa = new Map();
  (laporanList || []).forEach((d) => {
    if (!cocokPeriode(d?.periode)) return;
    const punya3 = Array.isArray(d?.nilaiResmiTiga) && d.nilaiResmiTiga.length === 3 && Number.isFinite(Number(d?.rataRataResmi));
    const pem = String(d?.capaian?.pemahaman?.predikat || '').toUpperCase();
    const punyaCapaian = ['A', 'B', 'C', 'D'].includes(pem);
    if (!punya3 && !punyaCapaian) return;

    const docId = String(d.studentId || '').trim();
    const nim = String(d.studentNim || docKeNim.get(docId) || docId).trim();
    if (!nim && !docId) return;
    const mapelKey = kanonikMapel(d.kodeMapel, d.namaMapel, false);
    const keys = new Set([nim, docId].filter(Boolean));
    keys.forEach((k) => {
      if (!lapPerSiswa.has(k)) lapPerSiswa.set(k, new Map());
      const lama = lapPerSiswa.get(k).get(mapelKey);
      if (!lama || String(d.periode || '') >= String(lama.periode || '')) {
        lapPerSiswa.get(k).set(mapelKey, d);
      }
    });
  });

  // 2. Peta Try Out Akbar (`tobk_event_leads`) per studentId & fallback nama
  const toBySid = new Map();
  const toByNama = new Map();
  (tobkLeads || []).forEach((lead) => {
    const selesai = lead.statusUjian === 'selesai'
      || (Array.isArray(lead.skorSubtes) && lead.skorSubtes.length > 0 && (Number(lead.totalBenar) > 0 || Number(lead.skorPersen) > 0));
    if (!selesai) return;
    const tglRef = lead.waktuSelesai || lead.waktuMulai || lead.waktuDaftar || '';
    if (tglRef && !dalamJendela(tglRef)) return;

    const itemTo = {
      id: lead.id || lead.pesertaId,
      eventId: lead.eventId || '',
      eventJudul: lead.eventJudul || 'Try Out Akbar Gemilang',
      kategori: lead.kategori || 'TKA',
      skor: Number.isFinite(Number(lead.skor)) ? Math.round(Number(lead.skor)) : null,
      skorPersen: Number.isFinite(Number(lead.skorPersen)) ? Math.round(Number(lead.skorPersen)) : null,
      totalBenar: Number(lead.totalBenar || 0),
      totalSoal: Number(lead.totalSoal || 0),
      skorSubtes: Array.isArray(lead.skorSubtes) ? lead.skorSubtes : [],
      waktuSelesai: tglRef,
      tanggalLabel: fmtTglPendek(tglRef),
    };
    const sid = String(lead.studentId || '').trim();
    const nm = normNama(lead.nama || '');
    if (sid) {
      if (!toBySid.has(sid)) toBySid.set(sid, []);
      toBySid.get(sid).push(itemTo);
    }
    if (nm) {
      if (!toByNama.has(nm)) toByNama.set(nm, []);
      toByNama.get(nm).push(itemTo);
    }
  });

  // 3. Peta Hasil Paket Pendampingan TKA (`gemilang_hasil_terbitan_siswa`) per siswa
  const pendBySid = new Map();
  (hasilPendampinganList || []).forEach((x) => {
    const stId = String(x.studentId || x.studentNim || '').trim();
    const skor = Number(x.skor ?? x.score ?? x.totalSkorPersen);
    if (!stId || !Number.isFinite(skor)) return;
    const tgl = x.createdAt || (Number(x.waktu) ? new Date(Number(x.waktu)).toISOString() : '');
    if (tgl && !dalamJendela(tgl)) return;
    const item = {
      id: x.id,
      mapel: x.mapel || x.subtes || 'TKA',
      judul: x.paketJudul || x.judulPaket || x.bab || 'Paket Pendampingan TKA',
      skor: Math.round(skor),
      tanggalLabel: fmtTglPendek(tgl),
    };
    if (!pendBySid.has(stId)) pendBySid.set(stId, []);
    pendBySid.get(stId).push(item);
  });

  const predToScore = { A: 92, B: 82, C: 72, D: 65 };

  return (siswaHasil || []).map((r) => {
    const sid = String(r.studentId || '').trim();
    const docId = String(r.studentDocId || '').trim();
    const { angka: tingkatAngka, jenjang: jenjNorm } = deteksiTingkatAngka(r.studentKelas || '', r.jenjang || '');
    const isSd = jenjNorm === 'SD' || (tingkatAngka >= 1 && tingkatAngka <= 6);
    const isSmp9 = (jenjNorm === 'SMP' && tingkatAngka === 9) || tingkatAngka === 9;
    const mapelWajib = daftarMapelWajibSiswa(r);

    const fotoUrl = fotoByKey.get(sid) || fotoByKey.get(docId) || r.fotoUrl || '';
    const mapLap = lapPerSiswa.get(sid) || lapPerSiswa.get(docId) || new Map();

    // Gabungkan semua mapel secara kanonik (tidak ada lagi duplikat MAPEL-003 vs ipa)
    const petaMapel = new Map();
    const pastikanKunci = (rawKode, rawNama) => kanonikMapel(rawKode, rawNama, isSd);

    (r.akademik?.perMapel || []).forEach((mp) => {
      const k = pastikanKunci(mp.kode || mp.mapelKode, mp.nama || mp.mapel);
      if (!k || k === 'prog_engc') return;
      const lama = petaMapel.get(k);
      const baruNilai = Number.isFinite(mp.nilaiAkhir ?? mp.nilai_akhir);
      const lamaNilai = lama ? Number.isFinite(lama.nilaiAkhir ?? lama.nilai_akhir) : false;
      if (!lama || (baruNilai && !lamaNilai)) {
        petaMapel.set(k, {
          ...mp,
          kode: k,
          nama: LABEL_MAPEL[k]?.nama || mp.nama || mp.mapel || k.toUpperCase(),
        });
      }
    });

    // Tempelkan nilai & capaian tentor dari laporan_belajar
    for (const [rawK, g] of mapLap.entries()) {
      const k = isSd && rawK === 'ipas' ? 'ipa' : rawK;
      if (!k || k === 'prog_engc') continue;
      const punya3 = Array.isArray(g.nilaiResmiTiga) && g.nilaiResmiTiga.length === 3 && Number.isFinite(Number(g.rataRataResmi));
      const pem = String(g.capaian?.pemahaman?.predikat || '').toUpperCase();
      const nilaiResmi = punya3 ? Math.round(Number(g.rataRataResmi)) : predToScore[pem];
      if (!Number.isFinite(nilaiResmi)) continue;

      const eksis = petaMapel.get(k) || {
        kode: k,
        nama: LABEL_MAPEL[k]?.nama || g.namaMapel || k.toUpperCase(),
        komponen: { kuis: { ada: false }, tugas: { ada: false }, ujian: { ada: false } },
        bobotEfektif: {},
      };
      petaMapel.set(k, {
        ...eksis,
        kode: k,
        nama: LABEL_MAPEL[k]?.nama || eksis.nama || g.namaMapel || k.toUpperCase(),
        nilaiAkhir: nilaiResmi,
        nilai_akhir: nilaiResmi,
        predikat: predikatDariNilai(nilaiResmi),
        layak: true,
        statusData: 'lengkap',
        nilaiResmiTiga: punya3 ? g.nilaiResmiTiga : eksis.nilaiResmiTiga,
        tentorPenilai: g.teacherName || eksis.tentorPenilai || '',
        diisiTentor: true,
      });
    }

    // Pastikan semua mapel wajib jenjang selalu terdaftar rapi (dan untuk SMP 9, buang IPS kosong yang tidak dipakai)
    if (isSmp9 && petaMapel.has('ips')) {
      const ipsObj = petaMapel.get('ips');
      const adaNilaiIps = Boolean(ipsObj?.diisiTentor) || Number.isFinite(ipsObj?.nilaiAkhir ?? ipsObj?.nilai_akhir);
      if (!adaNilaiIps) {
        petaMapel.delete('ips');
      }
    }

    mapelWajib.forEach((kWajib) => {
      if (!petaMapel.has(kWajib)) {
        petaMapel.set(kWajib, {
          kode: kWajib,
          nama: LABEL_MAPEL[kWajib]?.nama || kWajib.toUpperCase(),
          nilaiAkhir: null,
          nilai_akhir: null,
          predikat: predikatDariNilai(null),
          layak: false,
          statusData: 'kosong',
          komponen: { kuis: { ada: false }, tugas: { ada: false }, ujian: { ada: false } },
          bobotEfektif: {},
        });
      }
    });

    // Untuk SD/SMP, buang mapel asing tanpa nilai yang bukan mapel wajib agar rapor tidak terlihat "kurang" karena data lama
    if (mapelWajib.length > 0) {
      const setWajib = new Set(mapelWajib);
      for (const [k, v] of [...petaMapel.entries()]) {
        const adaNilai = Number.isFinite(v.nilaiAkhir ?? v.nilai_akhir);
        if (!setWajib.has(k) && !adaNilai) {
          petaMapel.delete(k);
        }
      }
    }

    const perMapelBaru = [...petaMapel.values()].sort((a, b) => {
      const ia = URUTAN_MAPEL.indexOf(a.kode);
      const ib = URUTAN_MAPEL.indexOf(b.kode);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return String(a.nama || '').localeCompare(String(b.nama || ''));
    });

    // Hitung kelengkapan berdasarkan mapel wajib (SD 4, SMP 7-8 5, SMP 9 4, SMA berdasarkan mapel terisi)
    const mapelBernilai = perMapelBaru.filter((m) => Number.isFinite(m.nilaiAkhir ?? m.nilai_akhir));
    const wajibKeys = mapelWajib.length > 0 ? mapelWajib : perMapelBaru.map((m) => m.kode);
    const wajibStatus = wajibKeys.map((k) => {
      const item = petaMapel.get(k);
      const terisi = Boolean(item && Number.isFinite(item.nilaiAkhir ?? item.nilai_akhir));
      return {
        kode: k,
        nama: LABEL_MAPEL[k]?.nama || item?.nama || k.toUpperCase(),
        singkat: LABEL_MAPEL[k]?.singkat || k.toUpperCase().slice(0, 5),
        terisi,
        nilai: terisi ? Number(item.nilaiAkhir ?? item.nilai_akhir) : null,
      };
    });
    const wajibTerisi = wajibStatus.filter((x) => x.terisi).length;
    const wajibTotal = wajibStatus.length;
    const isLengkap = wajibTotal > 0 ? wajibTerisi >= wajibTotal : mapelBernilai.length > 0;
    const mapelKurang = wajibStatus.filter((x) => !x.terisi).map((x) => x.nama);

    const rataBaru = mapelBernilai.length > 0
      ? Math.round((mapelBernilai.reduce((acc, m) => acc + Number(m.nilaiAkhir ?? m.nilai_akhir), 0) / mapelBernilai.length) * 10) / 10
      : null;

    // Cocokkan Try Out Akbar & Pendampingan TKA
    const toListRaw = toBySid.get(sid) || toBySid.get(docId) || toByNama.get(normNama(r.studentName)) || [];
    const toUnikMap = new Map();
    toListRaw.forEach((t) => {
      const k = t.eventId || t.id;
      const lama = toUnikMap.get(k);
      if (!lama || (t.skor || 0) >= (lama.skor || 0)) toUnikMap.set(k, t);
    });
    const hasilTryoutAkbar = [...toUnikMap.values()].sort((a, b) => String(b.waktuSelesai || '').localeCompare(String(a.waktuSelesai || '')));
    const hasilPendampinganTka = pendBySid.get(sid) || pendBySid.get(docId) || [];

    return {
      ...r,
      fotoUrl,
      hasilTryoutAkbar,
      hasilPendampinganTka,
      kelengkapanMapel: {
        terisi: wajibTerisi,
        total: wajibTotal,
        isLengkap,
        mapelKurang,
        rincian: wajibStatus,
      },
      akademik: {
        ...r.akademik,
        perMapel: perMapelBaru,
        rataRata: rataBaru,
        predikat: predikatDariNilai(rataBaru),
        statusData: isLengkap ? 'lengkap' : (mapelBernilai.length > 0 ? 'sebagian' : 'kosong'),
      },
      kelayakan: {
        ...r.kelayakan,
        mapelLayak: wajibTerisi,
        mapelTotal: wajibTotal,
        layakTerbit: isLengkap || mapelBernilai.length > 0,
        profilBukti: {
          t1: wajibTerisi,
          t2: 0,
          t3: Math.max(0, wajibTotal - wajibTerisi),
        },
      },
    };
  });
}

export default function RaportOtomatisPage() {
  const [isMobile] = useState(window.innerWidth <= 1024);

  // ---------------- data mentah ----------------
  const [mentah, setMentah] = useState(null);
  const [sedangMuat, setSedangMuat] = useState(true);
  const [errorMuat, setErrorMuat] = useState('');

  // ---------------- pilihan periode & filter ----------------
  const [modePeriode, setModePeriode] = useState('bulan'); // 'bulan' | 'rentang'
  const [bulan, setBulan] = useState(bulanIni());
  const [mulaiBulan, setMulaiBulan] = useState(awalSemesterIni());
  const [selesaiBulan, setSelesaiBulan] = useState(bulanIni());
  const [jenjang, setJenjang] = useState('Semua');
  const [kelas, setKelas] = useState('Semua');
  const [cariSiswa, setCariSiswa] = useState('');
  const [filterKelengkapan, setFilterKelengkapan] = useState('semua'); // 'semua' | 'lengkap' | 'kurang' | 'tka'

  // ---------------- hasil hitung & aksi ----------------
  const [hasil, setHasil] = useState(null);
  const [sedangMenghitung, setSedangMenghitung] = useState(false);
  const urutanHitung = useRef(0);
  const [aliasIdentitas, setAliasIdentitas] = useState({});
  const [sedangAlias, setSedangAlias] = useState('');
  const [dibuka, setDibuka] = useState(null);
  const [paksa, setPaksa] = useState(false);
  const [alasanPaksa, setAlasanPaksa] = useState('');
  const [sedangTerbit, setSedangTerbit] = useState(false);
  const [progresTerbit, setProgresTerbit] = useState('');
  const [hasilTerbit, setHasilTerbit] = useState(null);
  const [sedangBackfill, setSedangBackfill] = useState(false);
  const [progresBackfill, setProgresBackfill] = useState('');
  const [sedangCetakId, setSedangCetakId] = useState('');

  // ---------------- sakelar pengisian laporan belajar (guru) ----------------
  const [sakelarLaporan, setSakelarLaporan] = useState(null);
  const [sedangSakelar, setSedangSakelar] = useState(false);

  const kunciAlias = Object.entries(aliasIdentitas).map(([k, v]) => `${k}>${v}`).sort().join(',');
  const kunciFilterAktif = [jenjang, kelas, modePeriode, bulan, mulaiBulan, selesaiBulan, kunciAlias].join('|');

  // ---------------- MUAT DATA MENTAH ----------------
  const muat = useCallback(async () => {
    setSedangMuat(true);
    setErrorMuat('');
    try {
      const [
        snapSiswa,
        snapKuis,
        snapSesi,
        snapPaket,
        snapAbsen,
        snapTugas,
        snapGrades,
        snapProgSoal,
        snapProgSiswa,
        snapLaporan,
        snapJadwal,
        snapHasilTerbitan,
        snapTobkLeads,
      ] = await Promise.all([
        getDocs(collection(db, 'students')),
        getDocs(collection(db, 'jawaban_kuis')),
        getDocs(collection(db, 'tryout_sesi')),
        getDocs(collection(db, 'tryout_paket')),
        getDocs(collection(db, 'attendance')),
        getDocs(collection(db, 'jawaban_tugas')),
        getDocs(collection(db, 'grades')),
        getDocs(collection(db, 'siswa_soal_progress')),
        getDocs(collection(db, 'siswa_progress')),
        getDocs(collection(db, 'laporan_belajar')),
        getDocs(collection(db, 'jadwal_bimbel')).catch(() => ({ docs: [] })),
        getDocs(collection(db, 'gemilang_hasil_terbitan_siswa')).catch(() => ({ docs: [] })),
        getDocs(collection(db, 'tobk_event_leads')).catch(() => ({ docs: [] })),
      ]);

      const mapSnap = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
      const siswaList = mapSnap(snapSiswa);
      const sesiList = mapSnap(snapSesi);
      const laporanList = mapSnap(snapLaporan);
      const tobkLeads = mapSnap(snapTobkLeads);
      const hasilTerbitanList = mapSnap(snapHasilTerbitan);

      const docIdKeNim = new Map();
      siswaList.forEach((s) => {
        if (s.id && (s.studentId || s.nim)) {
          docIdKeNim.set(String(s.id), String(s.studentId || s.nim));
        }
      });

      // Integrasi 3 Nilai Resmi Tentor & Capaian ke nilaiGuru
      const nilaiLaporan = [];
      const predToScore = { A: 92, B: 82, C: 72, D: 65 };
      for (const d of laporanList) {
        const stDocId = String(d.studentId || '');
        const stNim = String(d.studentNim || docIdKeNim.get(stDocId) || stDocId);
        const pem = String(d.capaian?.pemahaman?.predikat || '').toUpperCase();
        const skorFinal = Number.isFinite(Number(d.rataRataResmi)) && Array.isArray(d.nilaiResmiTiga) && d.nilaiResmiTiga.length === 3
          ? Math.round(Number(d.rataRataResmi))
          : predToScore[pem];
        const tglLaporan = d.diperbaruiAt?.toDate?.()?.toISOString?.()
          || d.updatedAt?.toDate?.()?.toISOString?.()
          || (d.periode && /^\d{4}-\d{2}$/.test(String(d.periode)) ? `${d.periode}-15` : '');
        if (stNim && Number.isFinite(skorFinal)) {
          nilaiLaporan.push({
            id: d.id,
            studentId: stNim,
            studentNim: stNim,
            mapel: d.namaMapel || d.kodeMapel || 'Umum',
            kodeMapel: d.kodeMapel || '',
            score: skorFinal,
            nilai: skorFinal,
            tanggal: tglLaporan,
            sumber: 'laporan_belajar',
          });
        }
      }

      // Integrasi hasil Paket Pendampingan TKA ke kuis
      const sesiClientIds = new Set(sesiList.map((s) => s.clientSubmitId).filter(Boolean));
      const kuisTerbitanPendampingan = [];
      for (const x of hasilTerbitanList) {
        if (x.clientSubmitId && sesiClientIds.has(x.clientSubmitId)) continue;
        const stId = x.studentId || x.studentNim || '';
        const skor = Number(x.skor ?? x.score ?? x.totalSkorPersen);
        if (!stId || !Number.isFinite(skor)) continue;
        const tglSubmit = x.createdAt || (Number(x.waktu) ? new Date(Number(x.waktu)).toISOString() : '');
        kuisTerbitanPendampingan.push({
          id: `terbitan-${x.id}`,
          studentId: stId,
          studentNim: stId,
          studentName: x.studentName || '',
          mapel: x.mapel || x.subtes || 'Umum',
          subject: x.mapel || x.subtes || 'Umum',
          kodeMapel: x.subtesKode || x.kodeMapel || '',
          score: Math.round(skor),
          nilai: Math.round(skor),
          submittedAt: tglSubmit,
          createdAt: tglSubmit,
          sumber: 'paket_terbitan_pendampingan',
          modulTitle: x.judulPaket || x.paketJudul || x.bab || 'Paket Pendampingan Tentor',
        });
      }

      // Integrasi hasil Latihan Pemahaman Sesi Tatap Muka
      const kuisLatihanSesi = [];
      for (const docJ of (snapJadwal.docs || [])) {
        const sch = docJ.data() || {};
        const lat = sch.latihanSesi;
        if (lat && lat.hasil && typeof lat.hasil === 'object') {
          const mapelNama = lat.babJudul ? lat.babJudul : (sch.title || sch.mapelName || 'Umum');
          const kodeMapel = lat.kodeMapel || sch.mapelKode || '';
          const tglTerbit = lat.terbitPada || sch.dateStr || sch.date || new Date().toISOString();
          Object.entries(lat.hasil).forEach(([kunciSiswa, h]) => {
            if (!h) return;
            const stId = h.studentId || h.studentNim || kunciSiswa;
            const skor = typeof h.skor === 'number'
              ? h.skor
              : (h.total > 0 ? Math.round((Number(h.benar || 0) / Number(h.total)) * 100) : null);
            if (stId && skor !== null) {
              kuisLatihanSesi.push({
                id: `latsesi-${docJ.id}-${stId}`,
                studentId: stId,
                studentNim: stId,
                studentName: h.studentName || '',
                mapel: mapelNama,
                subject: mapelNama,
                kodeMapel,
                score: skor,
                nilai: skor,
                submittedAt: h.selesaiPada || tglTerbit,
                createdAt: h.selesaiPada || tglTerbit,
                sumber: 'latihan_pemahaman_sesi',
                judul: lat.judul || 'Latihan Pemahaman Sesi',
              });
            }
          });
        }
      }

      const data = {
        siswa: siswaList,
        kuis: [...mapSnap(snapKuis), ...kuisLatihanSesi, ...kuisTerbitanPendampingan],
        sesi: sesiList,
        paket: mapSnap(snapPaket),
        absensi: mapSnap(snapAbsen),
        tugas: mapSnap(snapTugas),
        nilaiGuru: [...mapSnap(snapGrades), ...nilaiLaporan],
        progresSoal: mapSnap(snapProgSoal),
        progresSiswa: mapSnap(snapProgSiswa),
        laporanBelajar: laporanList,
        tobkLeads,
        hasilPendampinganList: hasilTerbitanList,
        soalMeta: {},
      };

      // Metadata soal secukupnya untuk peta topik
      const idSoal = [...new Set(data.progresSoal.map((p) => p.soalId).filter(Boolean))].slice(0, 600);
      for (let i = 0; i < idSoal.length; i += 30) {
        const potongan = idSoal.slice(i, i + 30);
        const snapSoal = await getDocs(query(collection(db, 'bank_soal'), where('__name__', 'in', potongan))).catch(() => ({ docs: [] }));
        (snapSoal.docs || []).forEach((d) => {
          const x = d.data();
          data.soalMeta[d.id] = {
            mataPelajaran: x.mataPelajaran || x.mapel || '',
            materi: x.materi || '',
            kesulitan: x.kesulitan || '',
          };
        });
      }

      setMentah(data);
    } catch (e) {
      setErrorMuat(`Gagal memuat data rapor: ${e?.message || e}`);
    } finally {
      setSedangMuat(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => muat(), 0);
    return () => clearTimeout(t);
  }, [muat]);

  const daftarJenjang = useMemo(() => {
    if (!mentah) return ['Semua'];
    return ['Semua', ...new Set(mentah.siswa.map((s) => String(s.jenjang || '').trim()).filter(Boolean))].sort((a, b) => (a === 'Semua' ? -1 : b === 'Semua' ? 1 : a.localeCompare(b)));
  }, [mentah]);

  const daftarKelas = useMemo(() => {
    if (!mentah) return ['Semua'];
    const semua = mentah.siswa.filter((s) => jenjang === 'Semua' || String(s.jenjang || '').trim() === jenjang);
    return ['Semua', ...new Set(semua.map((s) => String(s.kelas || s.kelasSekolah || s.tingkatKelas || '').trim()).filter(Boolean))].sort((a, b) => (a === 'Semua' ? -1 : b === 'Semua' ? 1 : a.localeCompare(b, undefined, { numeric: true })));
  }, [mentah, jenjang]);

  const periodeOpts = modePeriode === 'bulan' ? { bulan } : { mulai: mulaiBulan, selesai: selesaiBulan };
  const periodeLaporanKey = useMemo(() => {
    try { return rentangPeriode(periodeOpts).label; } catch { return ''; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modePeriode, bulan, mulaiBulan, selesaiBulan]);
  const periodeLaporanLabel = periodeLaporanKey ? labelPeriodeManusiawi(periodeLaporanKey) : '';

  useEffect(() => {
    let batal = false;
    getDoc(doc(db, 'settings', 'global_config'))
      .then((snap) => {
        if (batal) return;
        const data = snap.data() || {};
        setSakelarLaporan(data[FIELD_LAPORAN_BELAJAR] || null);
        setAliasIdentitas(data.aliasIdentitas && typeof data.aliasIdentitas === 'object' ? data.aliasIdentitas : {});
      })
      .catch(() => { if (!batal) setSakelarLaporan(null); });
    return () => { batal = true; };
  }, []);

  const ubahSakelarLaporan = useCallback(async (buka) => {
    if (!periodeLaporanKey) { alert('Periode belum valid.'); return; }
    setSedangSakelar(true);
    try {
      const patch = bentukSakelarLaporan({
        dibuka: buka,
        periode: periodeLaporanKey,
        periodeLabel: periodeLaporanLabel,
        dibukaOleh: aktorSaatIni().aktorNama || 'admin',
        catatan: buka ? 'Dibuka dari Pusat Rapor Admin' : 'Ditutup dari Pusat Rapor Admin',
      });
      await setDoc(doc(db, 'settings', 'global_config'), { [FIELD_LAPORAN_BELAJAR]: { ...patch, diperbaruiAt: serverTimestamp() } }, { merge: true });
      setSakelarLaporan(patch);
      catatAudit(buka ? 'laporan.buka-pengisian' : 'laporan.tutup-pengisian', {
        kategori: KATEGORI.SISWA,
        target: `Pengisian laporan belajar ${periodeLaporanLabel || periodeLaporanKey}`,
        detail: { periode: periodeLaporanKey, dibuka: buka },
      });
    } catch (e) {
      alert(`Gagal memperbarui sakelar: ${e?.message || e}`);
    } finally {
      setSedangSakelar(false);
    }
  }, [periodeLaporanKey, periodeLaporanLabel]);

  // ---------------- HITUNG PRATINJAU ----------------
  const hitung = useCallback(async () => {
    if (!mentah) return;
    urutanHitung.current += 1;
    const urutanSaya = urutanHitung.current;
    setSedangMenghitung(true);
    await new Promise((res) => setTimeout(res, 20));
    if (urutanSaya !== urutanHitung.current) return;
    setHasilTerbit(null);
    try {
      const sasaran = { jenjang: jenjang === 'Semua' ? '' : jenjang, kelas: kelas === 'Semua' ? '' : kelas };
      const h = hitungRaportSemuaSiswa(mentah, periodeOpts, { sasaran, aliasIdentitas });
      const subsetRaw = h.siswa.filter((r) => cocokSasaran(r, sasaran));
      const subset = selaraskanHasilLengkap(
        subsetRaw,
        mentah?.laporanBelajar || [],
        mentah?.siswa || [],
        mentah?.tobkLeads || [],
        mentah?.hasilPendampinganList || [],
        h.periode?.label || '',
        h.periode || null,
      );
      setHasil({
        ...h,
        siswa: subset,
        kunciFilter: kunciFilterAktif,
        ringkasan: buatRingkasan(subset, {
          logTakDikenal: h.ringkasan.logTakDikenal,
          logLuarSaringan: h.ringkasan.logLuarSaringan,
          logSiswaNonaktif: h.ringkasan.logSiswaNonaktif,
          siswaDikecualikan: h.ringkasan.siswaDikecualikan,
          dataBermasalah: h.ringkasan.dataBermasalah,
        }),
      });
      setDibuka(null);
    } catch (e) {
      setErrorMuat(`Gagal menghitung rapor: ${e?.message || e}`);
    } finally {
      if (urutanSaya === urutanHitung.current) setSedangMenghitung(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mentah, jenjang, kelas, modePeriode, bulan, mulaiBulan, selesaiBulan, kunciFilterAktif]);

  useEffect(() => {
    if (mentah) hitung();
  }, [mentah, hitung]);

  // ---------------- ALIAS REPARASI (OPSI LANJUTAN) ----------------
  const kandidatSiswaUntuk = useCallback((kunci) => {
    const k = String(kunci || '').toLowerCase().trim();
    if (!k) return [];
    const daftar = (mentah?.siswa || []).filter((s) => s && s.id && !alasanSiswaNonaktif(s));
    const skor = (s) => {
      const sid = String(s.studentId || s.nim || '').toLowerCase();
      if (sid && (sid === k || k.includes(sid) || sid.includes(k))) return 100;
      const tokenK = k.split(/[^a-z0-9]+/).filter(Boolean);
      const tokenN = String(s.nama || s.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      return tokenK.filter((t) => tokenN.includes(t)).length;
    };
    return daftar.map((s) => ({ s, sk: skor(s) })).filter((x) => x.sk > 0)
      .sort((a, b) => b.sk - a.sk || String(a.s.nama || '').localeCompare(String(b.s.nama || '')))
      .slice(0, 6).map((x) => x.s);
  }, [mentah]);

  const simpanAlias = useCallback(async (kunci, studentId) => {
    if (!kunci || !studentId) return;
    setSedangAlias(kunci);
    try {
      const berikutnya = { ...aliasIdentitas, [kunci]: studentId };
      await setDoc(doc(db, 'settings', 'global_config'), { aliasIdentitas: berikutnya }, { merge: true });
      setAliasIdentitas(berikutnya);
    } catch (e) {
      alert(`Gagal menyimpan alias: ${e?.message || e}`);
    } finally {
      setSedangAlias('');
    }
  }, [aliasIdentitas]);

  const hapusAlias = useCallback(async (kunci) => {
    setSedangAlias(kunci);
    try {
      const berikutnya = { ...aliasIdentitas };
      delete berikutnya[kunci];
      await setDoc(doc(db, 'settings', 'global_config'), { aliasIdentitas: berikutnya }, { merge: true });
      setAliasIdentitas(berikutnya);
    } catch (e) {
      alert(`Gagal menghapus alias: ${e?.message || e}`);
    } finally {
      setSedangAlias('');
    }
  }, [aliasIdentitas]);

  // ---------------- AMBIL CATATAN & LAPORAN GURU UNTUK CETAK ----------------
  const ambilCatatanGuru = useCallback(async (studentId, periode) => {
    try {
      const snap = await getDocs(query(
        collection(db, RAPORT_COLLECTIONS.CATATAN_GURU),
        where('studentId', '==', studentId),
        where('periode', '==', periode),
      ));
      return snap.docs
        .map((d) => {
          const x = d.data();
          const isi = String(x.catatan || '').trim();
          return isi ? `${x.mapel || 'Umum'}: ${isi}` : '';
        })
        .filter(Boolean)
        .join('\n');
    } catch {
      return '';
    }
  }, []);

  const ambilLaporanGuru = useCallback(async (periode) => {
    if (!periode) return {};
    try {
      let semuaDok = Array.isArray(mentah?.laporanBelajar) ? mentah.laporanBelajar : null;
      if (!semuaDok) {
        const snap = await getDocs(collection(db, 'laporan_belajar'));
        semuaDok = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
      const isRentang = String(periode).includes('..');
      const [pMulai, pSelesai] = isRentang ? String(periode).split('..') : [periode, periode];
      const cocokPeriode = (p) => {
        const s = String(p || '').trim();
        if (!s) return false;
        if (s === periode) return true;
        if (isRentang && /^\d{4}-\d{2}$/.test(s)) return s >= pMulai && s <= pSelesai;
        return false;
      };
      const docKeNim = new Map();
      (mentah?.siswa || []).forEach((s) => {
        if (s?.id && (s.studentId || s.nim)) docKeNim.set(String(s.id), String(s.studentId || s.nim));
      });
      const perKunci = new Map();
      for (const x of semuaDok) {
        if (!cocokPeriode(x.periode)) continue;
        const sidDoc = String(x.studentId || '');
        const sidNim = String(x.studentNim || docKeNim.get(sidDoc) || '');
        const kunciUtama = sidNim || sidDoc;
        if (!kunciUtama) continue;
        const mapelKey = kanonikMapel(x.kodeMapel, x.namaMapel, false);
        const k = `${kunciUtama}__${mapelKey}`;
        const lama = perKunci.get(k);
        if (!lama || String(x.periode || '') >= String(lama.periode || '')) {
          perKunci.set(k, { ...x, _kunciDoc: sidDoc, _kunciNim: sidNim });
        }
      }
      const peta = {};
      for (const x of perKunci.values()) {
        const keys = new Set([x._kunciDoc, x._kunciNim].filter(Boolean));
        keys.forEach((k) => { (peta[k] = peta[k] || []).push(x); });
      }
      return peta;
    } catch {
      return {};
    }
  }, [mentah]);

  // ---------------- CETAK PDF TUNGGAL & MASSAL ----------------
  const cetakSatu = useCallback(async (r) => {
    setSedangCetakId(r.studentId);
    try {
      const { docsAkademik, dokProses } = bangunDokumenRaport(r);
      const [catatan, petaLaporan] = await Promise.all([
        ambilCatatanGuru(r.studentId, r.periode),
        ambilLaporanGuru(r.periode),
      ]);
      const lapSiswa = petaLaporan[r.studentId] || petaLaporan[r.studentDocId] || [];
      cetakLewatIframe(
        htmlRaportSiswa({
          dokAkademik: docsAkademik.map((d) => d.data),
          dokProses: dokProses.data,
          catatanGuru: catatan,
          laporanGuru: lapSiswa,
          hasilTryoutAkbar: r.hasilTryoutAkbar || [],
          hasilPendampinganTka: r.hasilPendampinganTka || [],
          identitas: { jenjang: r.jenjang, fotoUrl: r.fotoUrl || '' },
        }),
        judulCetakRaport({ nama: r.studentName, periode: r.periode }),
      );
      catatAudit('raport.cetak', {
        kategori: KATEGORI.SISWA,
        target: `Cetak raport ${r.studentName} — ${r.periode}`,
        detail: { studentId: r.studentId, periode: r.periode, mode: 'tunggal', versiMesin: VERSI_MESIN },
      });
    } catch (e) {
      alert(`Gagal menyiapkan PDF: ${e?.message || e}`);
    } finally {
      setSedangCetakId('');
    }
  }, [ambilCatatanGuru, ambilLaporanGuru]);

  const cetakDaftar = useCallback(async (daftarTarget, labelJudulTambahan = '') => {
    if (!hasil || !daftarTarget || daftarTarget.length === 0) {
      alert('Tidak ada siswa untuk dicetak pada filter ini.');
      return;
    }
    if (daftarTarget.length > 40 && !window.confirm(`Cetak massal ${daftarTarget.length} siswa menghasilkan satu PDF berisi ${daftarTarget.length + 1} halaman. Lanjutkan?`)) {
      return;
    }
    setSedangCetakId('MASSAL');
    try {
      const [petaLaporan, snapCatatanSemua] = await Promise.all([
        ambilLaporanGuru(hasil.periode.label),
        getDocs(query(collection(db, RAPORT_COLLECTIONS.CATATAN_GURU), where('periode', '==', hasil.periode.label))).catch(() => ({ docs: [] })),
      ]);
      const petaCatatan = {};
      (snapCatatanSemua.docs || []).forEach((d) => {
        const x = d.data() || {};
        const sid = String(x.studentId || '');
        const isi = String(x.catatan || '').trim();
        if (!sid || !isi) return;
        const baris = `${x.mapel || 'Umum'}: ${isi}`;
        petaCatatan[sid] = petaCatatan[sid] ? `${petaCatatan[sid]}\n${baris}` : baris;
      });
      const payload = daftarTarget.map((r) => {
        const { docsAkademik, dokProses } = bangunDokumenRaport(r);
        return {
          dokAkademik: docsAkademik.map((d) => d.data),
          dokProses: dokProses.data,
          catatanGuru: petaCatatan[r.studentId] || '',
          laporanGuru: petaLaporan[r.studentId] || petaLaporan[r.studentDocId] || [],
          hasilTryoutAkbar: r.hasilTryoutAkbar || [],
          hasilPendampinganTka: r.hasilPendampinganTka || [],
          identitas: { jenjang: r.jenjang, fotoUrl: r.fotoUrl || '' },
        };
      });
      cetakLewatIframe(
        htmlRaportMassal({
          daftar: payload,
          judul: `Rapor ${jenjang === 'Semua' ? 'Semua Jenjang' : jenjang}${kelas !== 'Semua' ? ` — Kelas ${kelas}` : ''}${labelJudulTambahan}`,
          periodeLabel: hasil.periode.label,
        }),
        `Rapor Massal ${labelPeriodeManusiawi(hasil.periode.label)}`,
      );
      catatAudit('raport.cetak', {
        kategori: KATEGORI.SISWA,
        target: `Cetak massal raport ${hasil.periode.label} (${daftarTarget.length} siswa)`,
        detail: { periode: hasil.periode.label, mode: 'massal', jumlahSiswa: daftarTarget.length, jenjang, kelas },
      });
    } catch (e) {
      alert(`Gagal menyiapkan PDF massal: ${e?.message || e}`);
    } finally {
      setSedangCetakId('');
    }
  }, [hasil, jenjang, kelas, ambilLaporanGuru]);

  // ---------------- TERBITKAN KE AKUN SISWA (SNAPSHOT) ----------------
  const tulisSatuPeriode = useCallback(async (optsPeriode, labelLangkah) => {
    if (!mentah) return { ditulis: 0, dilewati: 0, gagal: 0 };
    const sasaran = { jenjang: jenjang === 'Semua' ? '' : jenjang, kelas: kelas === 'Semua' ? '' : kelas };
    const hSemua = hitungRaportSemuaSiswa(mentah, optsPeriode, { sasaran, aliasIdentitas });
    const subsetRaw = hSemua.siswa.filter((r) => cocokSasaran(r, sasaran));
    const subset = selaraskanHasilLengkap(
      subsetRaw,
      mentah?.laporanBelajar || [],
      mentah?.siswa || [],
      mentah?.tobkLeads || [],
      mentah?.hasilPendampinganList || [],
      hSemua.periode?.label || '',
      hSemua.periode || null,
    );
    const jendela = rentangPeriode(optsPeriode);
    let ditulis = 0; let dilewati = 0; let gagal = 0;
    const alasan = String(alasanPaksa || '').trim();
    for (let i = 0; i < subset.length; i += 1) {
      const r = subset[i];
      setProgresTerbit(`${labelLangkah} — ${i + 1}/${subset.length}: ${r.studentName}`);
      const { docsAkademik, dokProses } = bangunDokumenRaport(r, {
        jejak: {
          jendela: { mulai: jendela.mulaiMs, selesai: jendela.selesaiMs, label: jendela.label },
        },
      });
      // Sisipkan hasil Try Out Akbar ke dokProses agar tampil pula di akun siswa
      if (dokProses?.data) {
        dokProses.data.hasilTryoutAkbar = r.hasilTryoutAkbar || [];
        dokProses.data.hasilPendampinganTka = r.hasilPendampinganTka || [];
      }
      const semuaDok = [...docsAkademik, dokProses];
      for (const d of semuaDok) {
        try {
          const ref = doc(db, 'raport_final', d.id);
          const snapLama = await getDoc(ref);
          const guard = bolehTimpaRaportFinal(snapLama.exists() ? snapLama.data() : null, { paksa, alasan });
          if (!guard.boleh) { dilewati += 1; continue; }
          const payload = { ...d.data };
          if (snapLama.exists()) {
            payload.koreksiAlasan = guard.alasan || null;
            await setDoc(ref, { ...payload, updatedAt: serverTimestamp() }, { merge: true });
          } else {
            await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          }
          ditulis += 1;
        } catch (e) {
          gagal += 1;
          console.error(`Gagal menulis raport ${d.id}:`, e);
        }
      }
    }
    return { ditulis, dilewati, gagal, periode: jendela.label };
  }, [mentah, jenjang, kelas, paksa, alasanPaksa, aliasIdentitas]);

  const terbitkan = useCallback(async () => {
    if (!hasil) return;
    if (paksa && String(alasanPaksa || '').trim().length < 5) {
      alert('Mode terbit ulang paksa memerlukan alasan minimal 5 karakter.');
      return;
    }
    const label = labelPeriodeManusiawi(hasil.periode.label);
    if (!window.confirm(`Simpan & terbitkan rapor ${label} ke akun ${hasil.siswa.length} siswa?\n\nSetelah diterbitkan, rapor juga bisa dilihat siswa di aplikasinya.`)) return;
    setSedangTerbit(true);
    setHasilTerbit(null);
    try {
      const r = await tulisSatuPeriode(periodeOpts, `Menerbitkan ${label}`);
      catatAudit(paksa ? 'raport.terbitkan-ulang' : 'raport.terbitkan', {
        kategori: KATEGORI.SISWA,
        target: `Terbitkan rapor ${r.periode} (${hasil.siswa.length} siswa)`,
        detail: { periode: r.periode, ditulis: r.ditulis, dilewati: r.dilewati, gagal: r.gagal },
      });
      setHasilTerbit(r);
    } finally {
      setSedangTerbit(false);
      setProgresTerbit('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasil, paksa, alasanPaksa, tulisSatuPeriode]);

  const backfill = useCallback(async () => {
    if (!mentah) return;
    if (!window.confirm('Terbitkan arsip rapor Agu–Okt 2026 untuk sasaran terpilih?')) return;
    setSedangBackfill(true);
    try {
      const langkah = [
        { opts: { bulan: '2026-08' }, label: 'Agu 2026' },
        { opts: { bulan: '2026-09' }, label: 'Sep 2026' },
        { opts: { bulan: '2026-10' }, label: 'Okt 2026' },
        { opts: { mulai: '2026-08', selesai: '2026-10' }, label: 'Rekap Agu–Okt' },
      ];
      const rekap = [];
      for (const l of langkah) {
        setProgresBackfill(`⏳ ${l.label}…`);
        rekap.push({ label: l.label, ...(await tulisSatuPeriode(l.opts, l.label)) });
      }
      setHasilTerbit({ backfill: true, rekap });
    } finally {
      setSedangBackfill(false);
      setProgresBackfill('');
    }
  }, [mentah, tulisSatuPeriode]);

  // ---------------- RINGKASAN BERBASIS MAPEL (BUKAN TENTOR LAMA) ----------------
  const h = hasil;
  const pratinjauBasi = !h || h.kunciFilter !== kunciFilterAktif || sedangMenghitung;

  const statistikAdmin = useMemo(() => {
    const daftar = !pratinjauBasi && h?.siswa ? h.siswa : [];
    const lengkap = daftar.filter((r) => r.kelengkapanMapel?.isLengkap);
    const kurang = daftar.filter((r) => !r.kelengkapanMapel?.isLengkap);
    const ikutTka = daftar.filter((r) => (r.hasilTryoutAkbar || []).length > 0 || (r.hasilPendampinganTka || []).length > 0);

    // Rekap kelengkapan PER MAPEL WAJIB dari siswa yang tampil (bebas tentor lama!)
    const mapMapel = new Map();
    daftar.forEach((r) => {
      (r.kelengkapanMapel?.rincian || []).forEach((m) => {
        const cur = mapMapel.get(m.kode) || { kode: m.kode, nama: m.nama, terisi: 0, total: 0 };
        cur.total += 1;
        if (m.terisi) cur.terisi += 1;
        mapMapel.set(m.kode, cur);
      });
    });
    const perMapel = [...mapMapel.values()].sort((a, b) => {
      const ia = URUTAN_MAPEL.indexOf(a.kode);
      const ib = URUTAN_MAPEL.indexOf(b.kode);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    return { total: daftar.length, lengkap, kurang, ikutTka, perMapel };
  }, [pratinjauBasi, h]);

  const daftarTampil = useMemo(() => {
    if (pratinjauBasi || !h?.siswa) return [];
    const q = cariSiswa.trim().toLowerCase();
    return h.siswa.filter((r) => {
      if (filterKelengkapan === 'lengkap' && !r.kelengkapanMapel?.isLengkap) return false;
      if (filterKelengkapan === 'kurang' && r.kelengkapanMapel?.isLengkap) return false;
      if (filterKelengkapan === 'tka' && (r.hasilTryoutAkbar || []).length === 0 && (r.hasilPendampinganTka || []).length === 0) return false;
      if (q) {
        const cocok = String(r.studentName || '').toLowerCase().includes(q)
          || String(r.studentId || '').toLowerCase().includes(q)
          || String(r.studentKelas || '').toLowerCase().includes(q);
        if (!cocok) return false;
      }
      return true;
    });
  }, [pratinjauBasi, h, cariSiswa, filterKelengkapan]);

  const detail = !pratinjauBasi && dibuka ? h.siswa.find((x) => x.studentId === dibuka) : null;
  const statusSakelar = pengisianDibuka(sakelarLaporan);

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <SidebarAdmin />
      <div style={{ flex: 1, marginLeft: isMobile ? 0 : 216, padding: isMobile ? 14 : 24, minWidth: 0 }}>

        {/* ============ HEADER & AKSI CEPAT ============ */}
        <div style={{
          background: 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 65%, #2563eb 100%)',
          borderRadius: 18,
          padding: isMobile ? '18px 16px' : '22px 26px',
          color: '#ffffff',
          marginBottom: 16,
          boxShadow: '0 10px 28px rgba(30, 58, 138, 0.2)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
        }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#bfdbfe', letterSpacing: 0.4, textTransform: 'uppercase' }}>
              Bimbingan Belajar Gemilang · Rapor Resmi Orang Tua
            </div>
            <h1 style={{ margin: '4px 0 4px', fontSize: isMobile ? 20 : 24, fontWeight: 900, color: '#ffffff' }}>
              📄 Pusat Rapor &amp; Unduh PDF Siswa
            </h1>
            <div style={{ fontSize: 12.5, color: '#dbeafe' }}>
              Terhubung otomatis dengan Nilai Tentor, Try Out Akbar TKA, Pendampingan TKA &amp; Absensi · Periode <b>{periodeLaporanLabel || '—'}</b>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {tombolSakelarLaporan(sakelarLaporan, periodeLaporanKey) === 'buka' ? (
              <button
                type="button"
                disabled={sedangSakelar || !periodeLaporanKey}
                onClick={() => ubahSakelarLaporan(true)}
                style={{
                  padding: '9px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.35)',
                  background: 'rgba(255,255,255,0.14)', color: '#ffffff', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                }}
              >
                {sedangSakelar ? 'Memproses…' : '🔓 Buka Input Guru'}
              </button>
            ) : (
              <button
                type="button"
                disabled={sedangSakelar}
                onClick={() => ubahSakelarLaporan(false)}
                style={{
                  padding: '9px 14px', borderRadius: 10, border: '1px solid #fde68a',
                  background: 'rgba(245,158,11,0.22)', color: '#fef3c7', fontWeight: 700, fontSize: 12, cursor: 'pointer',
                }}
              >
                {sedangSakelar ? 'Memproses…' : '🟢 Input Guru Aktif (Klik Tutup)'}
              </button>
            )}

            <button
              type="button"
              disabled={pratinjauBasi || sedangCetakId === 'MASSAL' || statistikAdmin.lengkap.length === 0}
              onClick={() => cetakDaftar(statistikAdmin.lengkap, ' (Lengkap)')}
              style={{
                padding: '9px 15px', borderRadius: 10, border: 'none',
                background: '#10b981', color: '#ffffff', fontWeight: 800, fontSize: 12.5,
                cursor: statistikAdmin.lengkap.length > 0 ? 'pointer' : 'not-allowed',
                opacity: statistikAdmin.lengkap.length > 0 ? 1 : 0.55,
                boxShadow: '0 4px 12px rgba(16,185,129,0.35)',
              }}
            >
              📥 Download PDF Lengkap ({statistikAdmin.lengkap.length})
            </button>

            <button
              type="button"
              disabled={pratinjauBasi || sedangCetakId === 'MASSAL' || daftarTampil.length === 0}
              onClick={() => cetakDaftar(daftarTampil)}
              style={{
                padding: '9px 15px', borderRadius: 10, border: 'none',
                background: '#ffffff', color: '#1e3a8a', fontWeight: 800, fontSize: 12.5,
                cursor: daftarTampil.length > 0 ? 'pointer' : 'not-allowed',
                opacity: daftarTampil.length > 0 ? 1 : 0.55,
              }}
            >
              {sedangCetakId === 'MASSAL' ? '⏳ Menyiapkan PDF…' : `🖨️ Cetak Semua Tampil (${daftarTampil.length})`}
            </button>
          </div>
        </div>

        {errorMuat && (
          <div style={{ ...gayaKartu, borderColor: '#fecaca', background: '#fef2f2', color: '#991b1b', marginBottom: 14, fontSize: 13, fontWeight: 600 }}>
            ⚠️ {errorMuat}
          </div>
        )}

        {/* ============ 4 KARTU RINGKASAN CEPAT ============ */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
          <div style={{ ...gayaKartu, padding: '14px 16px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>Total Siswa Aktif</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', marginTop: 2 }}>{pratinjauBasi ? '…' : statistikAdmin.total}</div>
            <div style={{ fontSize: 11, color: '#64748b' }}>{jenjang === 'Semua' ? 'Semua jenjang' : jenjang}{kelas !== 'Semua' ? ` · ${kelas}` : ''}</div>
          </div>
          <div style={{ ...gayaKartu, padding: '14px 16px', borderColor: '#bbf7d0', background: '#f0fdf4' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#166534' }}>✅ Rapor Lengkap (Siap Cetak)</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#15803d', marginTop: 2 }}>{pratinjauBasi ? '…' : statistikAdmin.lengkap.length}</div>
            <div style={{ fontSize: 11, color: '#166534' }}>Semua mapel wajib terisi</div>
          </div>
          <div style={{ ...gayaKartu, padding: '14px 16px', borderColor: '#fde68a', background: '#fffbeb' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#92400e' }}>⏳ Belum Lengkap</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#b45309', marginTop: 2 }}>{pratinjauBasi ? '…' : statistikAdmin.kurang.length}</div>
            <div style={{ fontSize: 11, color: '#92400e' }}>Masih ada mapel kosong</div>
          </div>
          <div style={{ ...gayaKartu, padding: '14px 16px', borderColor: '#99f6e4', background: '#f0fdfa' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#0f766e' }}>🏆 Terkoneksi Try Out / TKA</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#0d9488', marginTop: 2 }}>{pratinjauBasi ? '…' : statistikAdmin.ikutTka.length}</div>
            <div style={{ fontSize: 11, color: '#0f766e' }}>Try Out Akbar &amp; Pendampingan</div>
          </div>
        </div>

        {/* ============ FILTER PERIODE, JENJANG & KELENGKAPAN PER MAPEL ============ */}
        <div style={{ ...gayaKartu, marginBottom: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => { setModePeriode('bulan'); setBulan(bulanIni()); }}
                style={{
                  padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                  border: `1.5px solid ${modePeriode === 'bulan' && bulan === bulanIni() ? '#2563eb' : '#cbd5e1'}`,
                  background: modePeriode === 'bulan' && bulan === bulanIni() ? '#eff6ff' : '#fff',
                  color: modePeriode === 'bulan' && bulan === bulanIni() ? '#1d4ed8' : '#475569',
                }}
              >
                📅 Bulan Ini ({labelPeriodeManusiawi(bulanIni())})
              </button>
              <button
                type="button"
                onClick={() => { setModePeriode('rentang'); setMulaiBulan(geserBulan(bulanIni(), -2)); setSelesaiBulan(bulanIni()); }}
                style={{
                  padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                  border: `1.5px solid ${modePeriode === 'rentang' && mulaiBulan === geserBulan(bulanIni(), -2) ? '#2563eb' : '#cbd5e1'}`,
                  background: modePeriode === 'rentang' && mulaiBulan === geserBulan(bulanIni(), -2) ? '#eff6ff' : '#fff',
                  color: modePeriode === 'rentang' && mulaiBulan === geserBulan(bulanIni(), -2) ? '#1d4ed8' : '#475569',
                }}
              >
                📊 3 Bulan Terakhir
              </button>
              <button
                type="button"
                onClick={() => { setModePeriode('rentang'); setMulaiBulan(awalSemesterIni()); setSelesaiBulan(bulanIni()); }}
                style={{
                  padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                  border: `1.5px solid ${modePeriode === 'rentang' && mulaiBulan === awalSemesterIni() ? '#0d9488' : '#cbd5e1'}`,
                  background: modePeriode === 'rentang' && mulaiBulan === awalSemesterIni() ? '#f0fdfa' : '#fff',
                  color: modePeriode === 'rentang' && mulaiBulan === awalSemesterIni() ? '#0f766e' : '#475569',
                }}
              >
                🎓 Rapor Akhir Semester
              </button>
            </div>

            <button
              type="button"
              onClick={muat}
              disabled={sedangMuat}
              style={{
                padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1',
                background: '#f8fafc', color: '#334155', fontSize: 12, fontWeight: 700, cursor: 'pointer',
              }}
            >
              {sedangMuat ? '⏳ Memuat data…' : '🔄 Segarkan Data'}
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            {modePeriode === 'bulan' ? (
              <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
                <div style={{ marginBottom: 4 }}>Bulan</div>
                <input type="month" value={bulan} onChange={(e) => setBulan(e.target.value)} style={{ padding: '7px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }} />
              </label>
            ) : (
              <>
                <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
                  <div style={{ marginBottom: 4 }}>Dari Bulan</div>
                  <input type="month" value={mulaiBulan} onChange={(e) => setMulaiBulan(e.target.value)} style={{ padding: '7px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }} />
                </label>
                <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
                  <div style={{ marginBottom: 4 }}>Sampai Bulan</div>
                  <input type="month" value={selesaiBulan} onChange={(e) => setSelesaiBulan(e.target.value)} style={{ padding: '7px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }} />
                </label>
              </>
            )}

            <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
              <div style={{ marginBottom: 4 }}>Jenjang</div>
              <select value={jenjang} onChange={(e) => { setJenjang(e.target.value); setKelas('Semua'); }} style={{ padding: '7px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }}>
                {daftarJenjang.map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            </label>

            <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
              <div style={{ marginBottom: 4 }}>Kelas</div>
              <select value={kelas} onChange={(e) => setKelas(e.target.value)} style={{ padding: '7px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }}>
                {daftarKelas.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>

            <label style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', flex: '1 1 200px' }}>
              <div style={{ marginBottom: 4 }}>Cari Siswa</div>
              <input
                type="text"
                value={cariSiswa}
                onChange={(e) => setCariSiswa(e.target.value)}
                placeholder="Ketik nama, ID siswa, atau kelas…"
                style={{ width: '100%', boxSizing: 'border-box', padding: '7px 11px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }}
              />
            </label>
          </div>

          {/* Kelengkapan Per Mata Pelajaran (Standar Jenjang — Bebas Tentor Lama) */}
          {!pratinjauBasi && statistikAdmin.perMapel.length > 0 && (
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
              <div style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 8 }}>
                📚 Kelengkapan Nilai per Mata Pelajaran <span style={{ fontWeight: 500, color: '#64748b' }}>(SD: 4 mapel · SMP 7–8: 5 mapel · SMP 9: 4 mapel + Pendampingan TKA)</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {statistikAdmin.perMapel.map((m) => {
                  const pct = m.total ? Math.round((m.terisi / m.total) * 100) : 0;
                  const penuh = m.total > 0 && m.terisi >= m.total;
                  return (
                    <div
                      key={m.kode}
                      style={{
                        padding: '7px 12px',
                        borderRadius: 10,
                        border: `1px solid ${penuh ? '#86efac' : '#e2e8f0'}`,
                        background: penuh ? '#f0fdf4' : '#f8fafc',
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <span style={{ fontWeight: 800, color: '#0f172a' }}>{m.nama}</span>
                      <span style={{
                        fontWeight: 800,
                        fontSize: 11,
                        padding: '2px 7px',
                        borderRadius: 99,
                        background: penuh ? '#dcfce7' : '#e0f2fe',
                        color: penuh ? '#15803d' : '#0369a1',
                      }}>
                        {m.terisi}/{m.total} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ============ TABEL DAFTAR RAPOR SISWA (1-KLIK DOWNLOAD PDF) ============ */}
        <div style={{ ...gayaKartu, marginBottom: 16 }}>
          {/* Tab Filter Cepat Status */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {[
                { key: 'semua', label: `Semua (${statistikAdmin.total})` },
                { key: 'lengkap', label: `✅ Siap Cetak / Lengkap (${statistikAdmin.lengkap.length})` },
                { key: 'kurang', label: `⏳ Belum Lengkap (${statistikAdmin.kurang.length})` },
                { key: 'tka', label: `🏆 Ikut Try Out / TKA (${statistikAdmin.ikutTka.length})` },
              ].map((t) => {
                const aktif = filterKelengkapan === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setFilterKelengkapan(t.key)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 9,
                      border: `1.5px solid ${aktif ? '#1e3a8a' : '#e2e8f0'}`,
                      background: aktif ? '#1e3a8a' : '#f8fafc',
                      color: aktif ? '#ffffff' : '#475569',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {!pratinjauBasi && (
              <button
                type="button"
                onClick={terbitkan}
                disabled={sedangTerbit || statistikAdmin.total === 0}
                style={{
                  padding: '7px 13px',
                  borderRadius: 9,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#334155',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: sedangTerbit ? 'wait' : 'pointer',
                }}
              >
                {sedangTerbit ? (progresTerbit || 'Menyimpan…') : '☁️ Terbitkan ke Akun Siswa'}
              </button>
            )}
          </div>

          {hasilTerbit && !hasilTerbit.backfill && (
            <div style={{ marginBottom: 12, fontSize: 12.5, background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 10, padding: '10px 14px', color: '#166534' }}>
              ✅ Rapor periode <b>{labelPeriodeManusiawi(hasilTerbit.periode)}</b> berhasil disimpan ke akun siswa ({hasilTerbit.ditulis} dokumen baru · {hasilTerbit.dilewati} sudah terkunci sebelumnya).
            </div>
          )}

          {pratinjauBasi ? (
            <div style={{ textAlign: 'center', padding: '36px 16px', color: '#64748b', fontSize: 13 }}>
              ⏳ Menyiapkan data rapor siswa…
            </div>
          ) : daftarTampil.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px 16px', color: '#64748b', fontSize: 13 }}>
              Tidak ada siswa yang cocok dengan filter ini.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={gayaTh}>Siswa</th>
                    <th style={gayaTh}>Kelas</th>
                    <th style={{ ...gayaTh, textAlign: 'center' }}>Rata-Rata</th>
                    <th style={gayaTh}>Kelengkapan Mapel</th>
                    <th style={gayaTh}>Try Out Akbar / TKA</th>
                    <th style={{ ...gayaTh, textAlign: 'right' }}>Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody>
                  {daftarTampil.map((r) => {
                    const km = r.kelengkapanMapel || { terisi: 0, total: 0, isLengkap: false, rincian: [] };
                    const to0 = (r.hasilTryoutAkbar || [])[0];
                    const pendCount = (r.hasilPendampinganTka || []).length;
                    const isOpen = dibuka === r.studentId;
                    return (
                      <React.Fragment key={r.studentId}>
                        <tr style={{ background: isOpen ? '#eff6ff' : undefined }}>
                          <td style={gayaTd}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              {r.fotoUrl ? (
                                <img
                                  src={r.fotoUrl}
                                  alt={r.studentName}
                                  style={{ width: 34, height: 34, borderRadius: 99, objectFit: 'cover', border: '1.5px solid #cbd5e1', flexShrink: 0 }}
                                />
                              ) : (
                                <div style={{ width: 34, height: 34, borderRadius: 99, background: '#e0e7ff', color: '#3730a3', fontSize: 12, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                  {String(r.studentName || 'S').trim().slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div style={{ fontWeight: 800, color: '#0f172a', fontSize: 13 }}>{r.studentName}</div>
                                <div style={{ color: '#64748b', fontSize: 11 }}>{r.studentId}</div>
                              </div>
                            </div>
                          </td>

                          <td style={gayaTd}>
                            <div style={{ fontWeight: 700, color: '#1e293b' }}>{r.studentKelas || '—'}</div>
                            <div style={{ fontSize: 11, color: '#64748b' }}>{r.jenjang || '—'}</div>
                          </td>

                          <td style={{ ...gayaTd, textAlign: 'center' }}>
                            <div style={{ fontSize: 15, fontWeight: 900, color: warnaPredikat(r.akademik.predikat.huruf) }}>
                              {fmtAngka(r.akademik.rataRata)}
                            </div>
                            {r.akademik.predikat.huruf !== '—' && (
                              <span style={{
                                display: 'inline-block', marginTop: 2, fontSize: 10.5, fontWeight: 800,
                                padding: '1px 7px', borderRadius: 99,
                                color: warnaPredikat(r.akademik.predikat.huruf),
                                background: latarPredikat(r.akademik.predikat.huruf),
                              }}>
                                {r.akademik.predikat.huruf} · {r.akademik.predikat.label}
                              </span>
                            )}
                          </td>

                          <td style={gayaTd}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                              <span style={{
                                fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 99,
                                background: km.isLengkap ? '#dcfce7' : (km.terisi > 0 ? '#fef3c7' : '#f1f5f9'),
                                color: km.isLengkap ? '#15803d' : (km.terisi > 0 ? '#b45309' : '#64748b'),
                              }}>
                                {km.isLengkap ? `✅ Lengkap (${km.terisi}/${km.total})` : `⏳ ${km.terisi}/${km.total} Mapel`}
                              </span>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {km.rincian.map((m) => (
                                <span
                                  key={m.kode}
                                  title={m.terisi ? `${m.nama}: ${m.nilai}` : `${m.nama}: Belum diisi`}
                                  style={{
                                    fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 6,
                                    background: m.terisi ? '#ecfdf5' : '#fff1f2',
                                    color: m.terisi ? '#047857' : '#be123c',
                                    border: `1px solid ${m.terisi ? '#a7f3d0' : '#fecdd3'}`,
                                  }}
                                >
                                  {m.singkat} {m.terisi ? m.nilai : '✕'}
                                </span>
                              ))}
                            </div>
                          </td>

                          <td style={gayaTd}>
                            {to0 ? (
                              <div>
                                <span style={{
                                  display: 'inline-block', fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 99,
                                  background: '#ccfbf1', color: '#0f766e',
                                }}>
                                  🏆 Skor {to0.skor} ({to0.skorPersen}%)
                                </span>
                                <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>
                                  {to0.totalBenar}/{to0.totalSoal} benar{pendCount > 0 ? ` · +${pendCount} TKA` : ''}
                                </div>
                              </div>
                            ) : pendCount > 0 ? (
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#0369a1', background: '#e0f2fe', padding: '2px 8px', borderRadius: 99 }}>
                                📘 {pendCount} Latihan TKA
                              </span>
                            ) : (
                              <span style={{ fontSize: 11.5, color: '#94a3b8' }}>—</span>
                            )}
                          </td>

                          <td style={{ ...gayaTd, textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button
                                type="button"
                                onClick={() => setDibuka(isOpen ? null : r.studentId)}
                                style={{
                                  padding: '6px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                                  background: isOpen ? '#1e3a8a' : '#ffffff',
                                  color: isOpen ? '#ffffff' : '#334155',
                                  fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                                }}
                              >
                                {isOpen ? 'Tutup' : '👁️ Rincian'}
                              </button>
                              <button
                                type="button"
                                disabled={sedangCetakId === r.studentId}
                                onClick={() => cetakSatu(r)}
                                style={{
                                  padding: '6px 12px', borderRadius: 8, border: 'none',
                                  background: '#16a34a', color: '#ffffff',
                                  fontSize: 11.5, fontWeight: 800, cursor: 'pointer',
                                  boxShadow: '0 2px 6px rgba(22,163,74,0.28)',
                                }}
                              >
                                {sedangCetakId === r.studentId ? '⏳…' : '📥 PDF'}
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* RINCIAN INLINE LANGSUNG DI BAWAH BARIS SISWA */}
                        {isOpen && (
                          <tr>
                            <td colSpan={6} style={{ background: '#f8fafc', padding: 16, borderBottom: '2px solid #bfdbfe' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                                <div>
                                  <b style={{ fontSize: 14, color: '#0f172a' }}>Rincian Rapor: {r.studentName}</b>
                                  <span style={{ fontSize: 12, color: '#64748b' }}> · {r.studentKelas} ({r.jenjang}) · {labelPeriodeManusiawi(r.periode)}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => cetakSatu(r)}
                                  style={{
                                    padding: '8px 16px', borderRadius: 9, border: 'none',
                                    background: '#1e3a8a', color: '#ffffff', fontWeight: 800, fontSize: 12, cursor: 'pointer',
                                  }}
                                >
                                  🖨️ Download PDF Rapor Siswa Ini
                                </button>
                              </div>

                              {/* Nilai per Mapel */}
                              <table style={{ width: '100%', borderCollapse: 'collapse', background: '#ffffff', borderRadius: 8, overflow: 'hidden', marginBottom: 12 }}>
                                <thead>
                                  <tr>
                                    <th style={gayaTh}>Mata Pelajaran</th>
                                    <th style={{ ...gayaTh, textAlign: 'center' }}>Nilai Akhir</th>
                                    <th style={{ ...gayaTh, textAlign: 'center' }}>Predikat</th>
                                    <th style={gayaTh}>Rincian 3 Nilai Resmi Tentor / Sumber</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {r.akademik.perMapel.map((m) => (
                                    <tr key={m.kode}>
                                      <td style={gayaTd}><b>{m.nama}</b></td>
                                      <td style={{ ...gayaTd, textAlign: 'center', fontWeight: 900, fontSize: 14 }}>{fmtAngka(m.nilaiAkhir)}</td>
                                      <td style={{ ...gayaTd, textAlign: 'center', fontWeight: 800, color: warnaPredikat(m.predikat?.huruf) }}>
                                        {m.predikat?.huruf || '—'}
                                      </td>
                                      <td style={{ ...gayaTd, fontSize: 11.5, color: '#475569' }}>
                                        {Array.isArray(m.nilaiResmiTiga) && m.nilaiResmiTiga.length === 3
                                          ? m.nilaiResmiTiga.map((x, idx) => `#${idx + 1} ${x.judul || 'Evaluasi'} (${x.skor})`).join(' · ')
                                          : (Number.isFinite(m.nilaiAkhir) ? 'Terhitung dari kuis/tugas/ujian' : 'Belum diisi tentor')}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>

                              {/* Hasil Try Out Akbar & Pendampingan TKA */}
                              {((r.hasilTryoutAkbar || []).length > 0 || (r.hasilPendampinganTka || []).length > 0) && (
                                <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 10, padding: 12, marginBottom: 10 }}>
                                  <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f766e', marginBottom: 6 }}>
                                    🏆 Hasil Try Out Akbar &amp; Pendampingan TKA (Otomatis Masuk PDF Rapor)
                                  </div>
                                  {(r.hasilTryoutAkbar || []).map((to, idx) => (
                                    <div key={idx} style={{ fontSize: 12, color: '#134e4a', marginBottom: 6 }}>
                                      <b>{to.eventJudul}</b> ({to.tanggalLabel}) — Skor <b>{to.skor}</b> · Nilai <b>{to.skorPersen}/100</b> ({to.totalBenar}/{to.totalSoal} benar)
                                      {Array.isArray(to.skorSubtes) && to.skorSubtes.length > 0 && (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                                          {to.skorSubtes.map((st, si) => {
                                            const pctS = st.total > 0 ? Math.round((Number(st.benar || 0) / Number(st.total)) * 100) : null;
                                            return (
                                              <span key={si} style={{ fontSize: 11, background: '#ffffff', border: '1px solid #99f6e4', borderRadius: 6, padding: '2px 8px' }}>
                                                {st.nama || st.kode}: <b>{pctS !== null ? `${pctS}/100` : st.skor}</b> ({st.benar}/{st.total})
                                              </span>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                  {(r.hasilPendampinganTka || []).length > 0 && (
                                    <div style={{ fontSize: 11.5, color: '#0f766e', marginTop: 4 }}>
                                      <b>Latihan Pendampingan:</b>{' '}
                                      {r.hasilPendampinganTka.map((p) => `${p.mapel} (${p.skor})`).join(' · ')}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Ringkas Kehadiran */}
                              <div style={{ fontSize: 12, color: '#475569' }}>
                                <b>Kehadiran:</b>{' '}
                                {r.proses?.kehadiran?.total
                                  ? `${r.proses.kehadiran.hadir}/${r.proses.kehadiran.total} sesi hadir (${r.proses.kehadiran.persenHadir}%)`
                                  : 'Belum ada catatan absensi periode ini'}
                                {' · '}
                                <b>Nilai Proses:</b> {fmtAngka(r.proses?.nilaiProses)} ({r.proses?.predikat?.huruf || '—'})
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ============ OPSI LANJUTAN & DIAGNOSTIK TEKNIS (TERLIPAT RAPI) ============ */}
        <details style={{ ...gayaKartu, marginBottom: 20, background: '#f8fafc' }}>
          <summary style={{ cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: '#475569' }}>
            ⚙️ Pengaturan Lanjutan &amp; Diagnostik Teknis (Opsional)
          </summary>
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12, color: '#475569' }}>
            <div>
              <b>Status Pengisian Guru:</b>{' '}
              {statusSakelar.dibuka ? `Terbuka untuk periode ${sakelarLaporan?.periodeLabel || sakelarLaporan?.periode}` : 'Sedang ditutup'}
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <input type="checkbox" checked={paksa} onChange={(e) => setPaksa(e.target.checked)} />
                Paksa timpa rapor terkunci saat terbitkan ulang (wajib alasan)
              </label>
              {paksa && (
                <input
                  value={alasanPaksa}
                  onChange={(e) => setAlasanPaksa(e.target.value)}
                  placeholder="Alasan koreksi (minimal 5 karakter)…"
                  style={{ width: '100%', maxWidth: 460, padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, marginBottom: 8 }}
                />
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={terbitkan} disabled={sedangTerbit || sedangBackfill || pratinjauBasi}
                  style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                  {sedangTerbit ? 'Menerbitkan…' : '☁️ Terbitkan Rapor ke Akun Siswa'}
                </button>
                <button type="button" onClick={backfill} disabled={sedangTerbit || sedangBackfill}
                  style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                  {sedangBackfill ? progresBackfill : '⏪ Arsipkan Agu–Okt 2026'}
                </button>
              </div>
            </div>

            {!pratinjauBasi && h?.ringkasan?.siswaDikecualikan && (
              <div style={{ fontSize: 11.5, color: '#64748b' }}>
                ℹ️ {h.ringkasan.siswaDikecualikan.jumlah} siswa nonaktif/masa aktif habis otomatis dikecualikan dari daftar rapor aktif.
              </div>
            )}

            {!pratinjauBasi && (Object.keys(h?.ringkasan?.identitasTakDikenal || {}).length > 0 || Object.keys(aliasIdentitas).length > 0) && (
              <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10 }}>
                <b>🔧 Pasangkan Identitas Log Lama (Jika Ada)</b>
                {Object.entries(h?.ringkasan?.identitasTakDikenal || {})
                  .slice(0, 10)
                  .map(([kunci, hit]) => (
                    <BarisReparasi key={kunci} kunci={kunci} hit={hit} sedang={sedangAlias === kunci}
                      kandidat={kandidatSiswaUntuk(kunci)} onSimpan={simpanAlias} />
                  ))}
                {Object.keys(aliasIdentitas).length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <b>Alias aktif:</b>{' '}
                    {Object.entries(aliasIdentitas).map(([kunci, tujuan]) => (
                      <span key={kunci} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#ecfdf5', border: '1px solid #bbf7d0', borderRadius: 99, padding: '1px 8px', marginRight: 4 }}>
                        {kunci} → {tujuan}
                        <button type="button" onClick={() => hapusAlias(kunci)} style={{ border: 'none', background: 'none', color: '#b91c1c', cursor: 'pointer' }}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </details>
      </div>
    </div>
  );
}
