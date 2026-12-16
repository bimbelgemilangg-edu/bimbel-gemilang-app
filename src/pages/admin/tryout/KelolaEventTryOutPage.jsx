// src/pages/admin/tryout/KelolaEventTryOutPage.jsx
// ==============================================================================
// PUSAT PENGELOLAAN EVENT TRY OUT TERJADWAL, AUDIT KUALITAS SOAL,
// CETAK NASKAH UJIAN & TOKEN PANITIA (SD, SMP, SMA / UTBK)
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Key, Copy, Check, Edit3, Lock, Unlock,
  Layers, Search, BookOpen, PlusCircle, Eye, Printer, FileCheck2,
  AlertTriangle, CheckCircle2, X, Calendar, RotateCcw, Trophy, Download, RefreshCw, FileText
} from 'lucide-react';
import 'katex/dist/katex.min.css';
import katexCssInline from 'katex/dist/katex.min.css?inline';
import SidebarAdmin from '../../../components/SidebarAdmin';
import {
  DAFTAR_EVENT_TRYOUT_SMA,
  DAFTAR_EVENT_TRYOUT_SMP,
  DAFTAR_EVENT_TRYOUT_SD,
  ambilOverrideEventMap,
  setOverrideEventMapCache,
  simpanOverrideEvent,
  terapkanOverrideEvent,
  formatTanggalInd,
} from '../../../data/eventTryoutTerjadwalData';
import { SOAL_PRESET_UTBK } from '../../../data/utbk2026KatkielData';
import { htmlPaketSiswa, htmlKunciTentor } from '../../../utils/cetakLatihan';
import { cetakLewatIframe } from '../../../utils/kwitansi';
import { renderLatexHtml } from '../../../utils/renderLatexHtml';
import { teksKunciSoal } from '../../../utils/teksKunciSoal';
import { teksSoalDari, bacaanDari } from '../../../utils/fieldButirSoal';
import {
  perbaikiSoalGambarOpsi,
  rapikanFormatTipeSoal,
  deteksiTipeSoalKanonik,
  ekstrakItemPgKompleks,
} from '../../../utils/perbaikiSoalTerbitan';
import { barisBenarSalah } from '../../../utils/naskahSoal';
import { db } from '../../../firebase';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { ambilSemuaLeadsTobk } from '../../../services/tobkPublikService';

const NAMA_BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function geserTanggalIso(isoStr, deltaHari) {
  const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  const base = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
  base.setDate(base.getDate() + deltaHari);
  const y = base.getFullYear();
  const mo = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

function hariIniIsoLokal() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

function ekstrakJamHHMM(str, fallback = '08:00') {
  const m = String(str || '').match(/(\d{2}:\d{2})/);
  return m ? m[1] : fallback;
}

const DAFTAR_BULAN = [
  { id: 'semua', label: 'Semua Bulan', prefix: '' },
  { id: '2026-11', label: 'November 2026', prefix: '2026-11' },
  { id: '2026-12', label: 'Desember 2026', prefix: '2026-12' },
  { id: '2027-01', label: 'Januari 2027', prefix: '2027-01' },
  { id: '2027-02', label: 'Februari 2027', prefix: '2027-02' },
  { id: '2027-03', label: 'Maret 2027', prefix: '2027-03' },
];

const TAB_JENJANG = [
  { id: 'semua', label: 'Semua Jenjang' },
  { id: 'SMP', label: 'TKA SMP' },
  { id: 'SD', label: 'TKA SD' },
  { id: 'SMA', label: 'UTBK SMA' },
];

const SEMUA_EVENT_MASTER = [
  ...DAFTAR_EVENT_TRYOUT_SMP,
  ...DAFTAR_EVENT_TRYOUT_SD,
  ...DAFTAR_EVENT_TRYOUT_SMA,
];

function buatKodeRingkasEvent(ev) {
  const j = String(ev?.jenjang || 'TO').toUpperCase();
  const tgl = String(ev?.tanggalIso || '').replace(/-/g, '').slice(2); // YYMMDD
  return `${j}-${tgl || 'EV'}`;
}

function resolveSoalDanSubtesEvent(ev, paketBankSoal = []) {
  if (!ev) return { daftarSoal: [], subtesList: [] };

  // 1. Jika admin menghubungkan ke paket Firestore (tryout_paket)
  if (ev.sumberSoal === 'paket_bank' && ev.paketBimbelId) {
    const pkt = paketBankSoal.find((p) => p.id === ev.paketBimbelId);
    const soal = Array.isArray(pkt?.daftarSoal) ? pkt.daftarSoal : [];
    return {
      daftarSoal: soal.map((q, idx) => ({ ...q, _subtesNama: pkt?.judul || 'Paket Bank Soal', _nomorGlobal: idx + 1 })),
      subtesList: [
        { id: 'paket_bank', nama: pkt?.judul || 'Paket Bank Soal', durasiMenit: ev.durasiMenit || 90, soal },
      ],
    };
  }

  // 2. Event dengan daftar subtes berisi array soal langsung (TKA SMP & TKA SD)
  if (Array.isArray(ev.subtes) && ev.subtes.length > 0 && ev.subtes.some((s) => Array.isArray(s.soal) && s.soal.length > 0)) {
    let nomorGlobal = 0;
    const subtesList = ev.subtes.map((sub, idx) => {
      const soalSub = (sub.soal || []).map((q) => {
        nomorGlobal += 1;
        return { ...q, _subtesId: sub.id || `sub_${idx}`, _subtesNama: sub.nama || `Subtes ${idx + 1}`, _nomorGlobal: nomorGlobal };
      });
      return {
        id: sub.id || `sub_${idx}`,
        nama: sub.nama || `Subtes ${idx + 1}`,
        durasiMenit: sub.durasiMenit || 0,
        soal: soalSub,
      };
    });
    return {
      daftarSoal: subtesList.flatMap((s) => s.soal),
      subtesList,
    };
  }

  // 3. Event dengan daftarSoal langsung tanpa struktur subtes
  if (Array.isArray(ev.daftarSoal) && ev.daftarSoal.length > 0) {
    const daftar = ev.daftarSoal.map((q, idx) => ({
      ...q,
      _subtesId: 'utama',
      _subtesNama: q.mapel || q.subkategori || ev.badgeKategori || 'Utama',
      _nomorGlobal: idx + 1,
    }));
    return {
      daftarSoal: daftar,
      subtesList: [{ id: 'utama', nama: ev.badgeKategori || 'Semua Soal', durasiMenit: ev.durasiMenit || 0, soal: daftar }],
    };
  }

  // 4. Fallback Preset UTBK SMA (7 Subtes SNPMB — 160 Soal)
  const preset = Array.isArray(SOAL_PRESET_UTBK) ? SOAL_PRESET_UTBK : [];
  const grupMap = new Map();
  let nomorGlobal = 0;
  preset.forEach((q) => {
    nomorGlobal += 1;
    const namaSub = q.subkategori || q.mapel || 'UTBK';
    const subId = namaSub.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const item = { ...q, _subtesId: subId, _subtesNama: namaSub, _nomorGlobal: nomorGlobal };
    if (!grupMap.has(subId)) {
      grupMap.set(subId, { id: subId, nama: namaSub, durasiMenit: 0, soal: [] });
    }
    grupMap.get(subId).soal.push(item);
  });
  const subtesList = Array.from(grupMap.values());
  return {
    daftarSoal: subtesList.flatMap((s) => s.soal),
    subtesList,
  };
}

function auditKualitasDaftarSoal(daftarSoal = []) {
  const peringatan = [];
  let denganGambar = 0;
  let denganTabel = 0;
  let denganBacaan = 0;
  let lengkapKunci = 0;
  let lengkapPembahasan = 0;

  daftarSoal.forEach((mentah, idx) => {
    const nomor = idx + 1;
    const s = rapikanFormatTipeSoal(perbaikiSoalGambarOpsi(mentah));
    const teks = String(teksSoalDari(s) || '').trim();
    const kunci = String(teksKunciSoal(s) || '').trim();
    const pemb = String(s?.pembahasan || '').trim();
    const bacaan = bacaanDari(s);
    const adaGbr = Boolean(s?.gambar || (Array.isArray(s?.gambarUrls) && s.gambarUrls.length > 0));
    const adaTbl = Boolean(s?.tabel || s?.tabelSoal || s?.tabel_soal);

    if (adaGbr) denganGambar += 1;
    if (adaTbl) denganTabel += 1;
    if (bacaan?.teks) denganBacaan += 1;
    if (kunci && kunci !== '-') lengkapKunci += 1;
    if (pemb.length >= 10) lengkapPembahasan += 1;

    if (!teks) {
      peringatan.push({ nomor, alasan: 'Teks soal kosong' });
    } else if (/lihat pilihan [a-d] pada gambar/i.test(JSON.stringify(s?.opsiJawaban || s?.opsi || ''))) {
      peringatan.push({ nomor, alasan: 'Opsi masih berisi teks placeholder "lihat pilihan pada gambar"' });
    }
    if (!kunci || kunci === '-') {
      peringatan.push({ nomor, alasan: 'Kunci jawaban kosong' });
    }
  });

  return {
    total: daftarSoal.length,
    denganGambar,
    denganTabel,
    denganBacaan,
    lengkapKunci,
    lengkapPembahasan,
    peringatan,
  };
}

function renderTabelRingkas(tabel) {
  if (!tabel) return null;
  const header = Array.isArray(tabel?.header || tabel?.headers || tabel?.kolom)
    ? (tabel.header || tabel.headers || tabel.kolom)
    : [];
  const rows = Array.isArray(tabel?.baris || tabel?.rows || tabel?.data)
    ? (tabel.baris || tabel.rows || tabel.data)
    : [];
  if (!header.length && !rows.length) return null;

  return (
    <div style={{ overflowX: 'auto', margin: '8px 0' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, border: '1px solid #cbd5e1' }}>
        {header.length > 0 && (
          <thead>
            <tr style={{ background: '#f1f5f9' }}>
              {header.map((h, i) => (
                <th key={i} style={{ border: '1px solid #cbd5e1', padding: '5px 8px', textAlign: 'left', fontWeight: 700 }}
                  dangerouslySetInnerHTML={{ __html: renderLatexHtml(String(h || '')) }}
                />
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>
              {(Array.isArray(r) ? r : [r]).map((cell, ci) => (
                <td key={ci} style={{ border: '1px solid #cbd5e1', padding: '5px 8px' }}
                  dangerouslySetInnerHTML={{ __html: renderLatexHtml(String(cell ?? '')) }}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function KelolaEventTryOutPage() {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [jenjangFilter, setJenjangFilter] = useState('semua');
  const [bulanTerpilih, setBulanTerpilih] = useState(DAFTAR_BULAN[0]); // Default: Semua Bulan agar langsung lihat semua jadwal mendatang
  const [cariTeks, setCariTeks] = useState('');

  // State Override Events
  const [overrides, setOverrides] = useState(() => ambilOverrideEventMap());

  // Modal Edit Token
  const [modalEditToken, setModalEditToken] = useState(null);
  const [tokenInput, setTokenInput] = useState('');

  // Modal Geser / Ubah Jadwal & Durasi Subtes Event
  const [modalEditJadwal, setModalEditJadwal] = useState(null);
  const [jadwalTglInput, setJadwalTglInput] = useState('');
  const [jadwalJamMulaiInput, setJadwalJamMulaiInput] = useState('08:00');
  const [jadwalJamSelesaiInput, setJadwalJamSelesaiInput] = useState('23:59');
  const [jadwalJudulInput, setJadwalJudulInput] = useState('');
  const [jadwalDurasiSubtesInput, setJadwalDurasiSubtesInput] = useState([]);
  const [sedangSimpanJadwal, setSedangSimpanJadwal] = useState(false);

  // Modal Pengelolaan Soal
  const [modalKelolaSoal, setModalKelolaSoal] = useState(null);
  const [paketBankSoal, setPaketBankSoal] = useState([]);
  const [pilihanSumberSoal, setPilihanSumberSoal] = useState('preset_default');
  const [terpilihPaketId, setTerpilihPaketId] = useState('');

  // Modal Review & Audit Kualitas Soal + Cetak Naskah
  const [modalAudit, setModalAudit] = useState(null); // event object
  const [subtesAuditAktif, setSubtesAuditAktif] = useState('semua');
  const [cariSoalAudit, setCariSoalAudit] = useState('');
  const [tampilKunciAudit, setTampilKunciAudit] = useState(true);
  const [kolomCetak, setKolomCetak] = useState(2);
  const [kertasCetak, setKertasCetak] = useState('A4');

  // Modal Hasil & Ranking Peserta (Single Event atau Gabungan Kelas A + B)
  const [modalRanking, setModalRanking] = useState(null); // { judul, events: [...] }
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingPeserta, setRankingPeserta] = useState([]);
  const [cariRanking, setCariRanking] = useState('');

  // Status feedback salin pengumuman
  const [tersalinEventId, setTersalinEventId] = useState(null);
  const [pesanNotif, setPesanNotif] = useState({ tipe: null, teks: '' });

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Muat daftar paket bank soal & sinkronkan override event dari Firestore
  useEffect(() => {
    async function muatAwal() {
      try {
        const [snapPaket, snapOv] = await Promise.all([
          getDocs(collection(db, 'tryout_paket')),
          getDoc(doc(db, 'pengaturan_event_tryout', 'overrides')),
        ]);
        const list = snapPaket.docs.map((d) => ({ id: d.id, ...d.data() }));
        setPaketBankSoal(list);
        if (snapOv.exists()) {
          const remoteData = snapOv.data() || {};
          const merged = setOverrideEventMapCache(remoteData);
          setOverrides(merged);
        }
      } catch (err) {
        console.warn('Gagal muat data awal event tryout:', err);
      }
    }
    muatAwal();
  }, []);

  // Helper simpan override ke localStorage + Firestore (sinkron ke seluruh siswa)
  const simpanOverrideTerpadu = async (eventId, partialData) => {
    const updatedEntry = simpanOverrideEvent(eventId, partialData);
    const mapTerbaru = ambilOverrideEventMap();
    setOverrides(mapTerbaru);
    try {
      await setDoc(
        doc(db, 'pengaturan_event_tryout', 'overrides'),
        { [eventId]: updatedEntry || mapTerbaru[eventId] },
        { merge: true }
      );
      return true;
    } catch (err) {
      console.warn('Override tersimpan lokal, gagal sinkron Firestore:', err);
      return false;
    }
  };

  // Gabungkan semua event (SMP + SD + SMA) dengan override admin
  const semuaEventDenganOverride = useMemo(() => {
    return SEMUA_EVENT_MASTER.map((ev) => terapkanOverrideEvent(ev, overrides))
      .sort((a, b) => String(a.tanggalIso || '').localeCompare(String(b.tanggalIso || '')));
  }, [overrides]);

  // Daftar bulan dinamis (otomatis mencakup bulan baru jika admin menggeser jadwal ke bulan lain)
  const daftarBulanDinamis = useMemo(() => {
    const map = new Map();
    DAFTAR_BULAN.forEach((b) => map.set(b.id, b));
    semuaEventDenganOverride.forEach((ev) => {
      const ym = String(ev.tanggalIso || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym) && !map.has(ym)) {
        const [thn, bln] = ym.split('-');
        const label = `${NAMA_BULAN_ID[Number(bln) - 1] || bln} ${thn}`;
        map.set(ym, { id: ym, label, prefix: ym });
      }
    });
    const list = Array.from(map.values());
    return [list[0], ...list.slice(1).sort((a, b) => a.id.localeCompare(b.id))];
  }, [semuaEventDenganOverride]);

  // Hitung jumlah event per jenjang (menghormati filter bulan)
  const hitunganJenjang = useMemo(() => {
    const perBulan = bulanTerpilih.prefix
      ? semuaEventDenganOverride.filter((ev) => ev.tanggalIso.startsWith(bulanTerpilih.prefix))
      : semuaEventDenganOverride;
    return {
      semua: perBulan.length,
      SMP: perBulan.filter((ev) => ev.jenjang === 'SMP').length,
      SD: perBulan.filter((ev) => ev.jenjang === 'SD').length,
      SMA: perBulan.filter((ev) => ev.jenjang === 'SMA').length,
    };
  }, [semuaEventDenganOverride, bulanTerpilih]);

  const daftarEventAktif = useMemo(() => {
    return semuaEventDenganOverride
      .filter((ev) => {
        if (bulanTerpilih.prefix && !ev.tanggalIso.startsWith(bulanTerpilih.prefix)) return false;
        if (jenjangFilter !== 'semua' && ev.jenjang !== jenjangFilter) return false;
        if (cariTeks.trim()) {
          const q = cariTeks.toLowerCase();
          return (
            String(ev.judul || '').toLowerCase().includes(q) ||
            String(ev.token || '').toLowerCase().includes(q) ||
            String(ev.badgeKategori || '').toLowerCase().includes(q) ||
            String(ev.tanggalIso || '').includes(q)
          );
        }
        return true;
      });
  }, [semuaEventDenganOverride, bulanTerpilih, jenjangFilter, cariTeks]);

  // Data soal & hasil audit untuk event yang sedang dibuka di Modal Audit
  const dataAuditTerpilih = useMemo(() => {
    if (!modalAudit) return null;
    const { daftarSoal, subtesList } = resolveSoalDanSubtesEvent(modalAudit, paketBankSoal);
    const soalTerfilterSubtes = subtesAuditAktif === 'semua'
      ? daftarSoal
      : (subtesList.find((s) => s.id === subtesAuditAktif)?.soal || daftarSoal);
    const q = cariSoalAudit.trim().toLowerCase();
    const soalTampil = q
      ? soalTerfilterSubtes.filter((s, idx) => {
          const teks = `${idx + 1} ${teksSoalDari(s)} ${s?.materi || ''} ${s?.mapel || ''} ${s?.pembahasan || ''}`.toLowerCase();
          return teks.includes(q);
        })
      : soalTerfilterSubtes;
    const kualitas = auditKualitasDaftarSoal(soalTerfilterSubtes);
    return { daftarSoal, subtesList, soalTerfilterSubtes, soalTampil, kualitas };
  }, [modalAudit, paketBankSoal, subtesAuditAktif, cariSoalAudit]);

  const tampilkanNotif = (teks, tipe = 'ok') => {
    setPesanNotif({ tipe, teks });
    setTimeout(() => setPesanNotif({ tipe: null, teks: '' }), 4500);
  };

  // Handler cetak naskah soal / kunci & pembahasan
  const handleCetakNaskah = (ev, mode = 'siswa', { subtesId = 'semua', kolom = kolomCetak, kertas = kertasCetak } = {}) => {
    const { daftarSoal, subtesList } = resolveSoalDanSubtesEvent(ev, paketBankSoal);
    const subTerpilih = subtesId === 'semua' ? null : subtesList.find((s) => s.id === subtesId);
    const soalMentah = subTerpilih ? subTerpilih.soal : daftarSoal;

    if (!soalMentah || soalMentah.length === 0) {
      tampilkanNotif('⚠️ Tidak ada butir soal yang tersedia untuk dicetak pada event ini.', 'err');
      return;
    }

    const prefixKode = buatKodeRingkasEvent(ev);
    const soalSiap = soalMentah.map((q, idx) => ({
      ...q,
      kodeSoal: q.kodeSoal || q.kodeUnik || `#${prefixKode}-${String(idx + 1).padStart(2, '0')}`,
    }));

    const paketMeta = {
      judul: subTerpilih ? `${ev.judul} — ${subTerpilih.nama}` : ev.judul,
      mapel: subTerpilih ? subTerpilih.nama : (ev.badgeKategori || `TryOut ${ev.jenjang}`),
      targetKelas: ev.jenjang === 'SMP' ? 'Kelas 9 SMP' : ev.jenjang === 'SD' ? 'Kelas 6 SD' : 'Kelas 12 SMA / UTBK',
      bab: `${ev.hariFormatted} · ${soalSiap.length} Soal`,
    };

    const opsiCetak = {
      kertas,
      kolom,
      cssTambahan: katexCssInline,
    };

    if (mode === 'kunci') {
      const html = htmlKunciTentor(paketMeta, soalSiap, opsiCetak);
      cetakLewatIframe(html, `Kunci & Pembahasan — ${paketMeta.judul}`);
    } else {
      const html = htmlPaketSiswa(paketMeta, soalSiap, opsiCetak);
      cetakLewatIframe(html, `Naskah Soal — ${paketMeta.judul}`);
    }
  };

  // Handler simpan token baru
  const handleSimpanTokenBaru = async () => {
    if (!modalEditToken?.event) return;
    const ev = modalEditToken.event;
    const tokenBersih = (tokenInput || '').trim().toUpperCase();
    if (!tokenBersih) {
      alert('Kode token tidak boleh kosong!');
      return;
    }

    await simpanOverrideTerpadu(ev.id, { token: tokenBersih });
    setModalEditToken(null);
    tampilkanNotif(`✅ Token event "${ev.judul}" berhasil diubah menjadi: ${tokenBersih} (tersinkron ke semua siswa)`);
  };

  // Handler buka modal geser/ubah jadwal & durasi per subtes
  const handleBukaModalJadwal = (ev) => {
    setModalEditJadwal(ev);
    setJadwalTglInput(ev.tanggalIso || hariIniIsoLokal());
    setJadwalJamMulaiInput(ekstrakJamHHMM(ev.jamMulai, '08:00'));
    setJadwalJamSelesaiInput(ekstrakJamHHMM(ev.jamSelesai, '23:59'));
    setJadwalJudulInput(ev.judul || '');
    const listSub = (Array.isArray(ev.daftarSubtes) && ev.daftarSubtes.length > 0)
      ? ev.daftarSubtes
      : (Array.isArray(ev.subtes) ? ev.subtes : []);
    setJadwalDurasiSubtesInput(
      listSub.map((s, idx) => ({
        nama: s.nama || `Subtes ${idx + 1}`,
        jumlahSoal: s.jumlahSoal || (Array.isArray(s.soal) ? s.soal.length : 0),
        durasiMenit: Number(s.durasiMenit) || 30,
      }))
    );
  };

  // Handler simpan jadwal & durasi subtes baru (sinkron ke localStorage + Firestore)
  const handleSimpanJadwalBaru = async () => {
    if (!modalEditJadwal) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jadwalTglInput)) {
      alert('Pilih tanggal pelaksanaan yang valid!');
      return;
    }
    setSedangSimpanJadwal(true);
    const jamMulaiBersih = ekstrakJamHHMM(jadwalJamMulaiInput, '08:00');
    const jamSelesaiBersih = `${ekstrakJamHHMM(jadwalJamSelesaiInput, '23:59')} WIB`;
    const judulBersih = (jadwalJudulInput || '').trim() || modalEditJadwal.judul;
    const hariBaru = formatTanggalInd(jadwalTglInput);
    const durasiSubtesBaru = jadwalDurasiSubtesInput.map((s) => Math.max(1, Number(s.durasiMenit) || 1));
    const totalDurasiBaru = durasiSubtesBaru.length > 0
      ? Math.round(durasiSubtesBaru.reduce((a, b) => a + b, 0) * 10) / 10
      : modalEditJadwal.durasiMenit;

    const synced = await simpanOverrideTerpadu(modalEditJadwal.id, {
      tanggalIso: jadwalTglInput,
      hariFormatted: hariBaru,
      jamMulai: jamMulaiBersih,
      jamSelesai: jamSelesaiBersih,
      judul: judulBersih,
      ...(durasiSubtesBaru.length > 0 ? { durasiSubtes: durasiSubtesBaru, durasiMenit: totalDurasiBaru } : {}),
      jadwalDiubah: true,
    });
    setSedangSimpanJadwal(false);
    setModalEditJadwal(null);
    tampilkanNotif(
      synced
        ? `✅ Jadwal & durasi "${judulBersih}" berhasil diperbarui (${hariBaru}, ${totalDurasiBaru} menit) & langsung aktif di seluruh akun siswa!`
        : `✅ Jadwal & durasi "${judulBersih}" diubah (${hariBaru}, ${totalDurasiBaru} menit).`
    );
  };

  // Handler reset jadwal ke bawaan master
  const handleResetJadwalBawaan = async () => {
    if (!modalEditJadwal) return;
    const asli = SEMUA_EVENT_MASTER.find((e) => e.id === modalEditJadwal.id);
    if (!asli) return;
    setSedangSimpanJadwal(true);
    await simpanOverrideTerpadu(asli.id, {
      tanggalIso: asli.tanggalIso,
      hariFormatted: asli.hariFormatted,
      jamMulai: asli.jamMulai,
      jamSelesai: asli.jamSelesai,
      durasiMenit: asli.durasiMenit,
      durasiSubtes: (asli.daftarSubtes || asli.subtes || []).map((s) => Number(s.durasiMenit) || 30),
      judul: asli.judul,
      jadwalDiubah: false,
    });
    setSedangSimpanJadwal(false);
    setModalEditJadwal(null);
    tampilkanNotif(`↩️ Jadwal "${asli.judul}" dikembalikan ke jadwal bawaan (${asli.hariFormatted}).`);
  };

  // Handler toggle aktif/nonaktif token
  const handleToggleAktifToken = async (ev) => {
    const statusBaru = !(ev.tokenAktif !== undefined ? ev.tokenAktif : true);
    await simpanOverrideTerpadu(ev.id, { tokenAktif: statusBaru });
    tampilkanNotif(
      statusBaru
        ? `🔓 Token untuk "${ev.judul}" telah DIAKTIFKAN. Siswa dapat memasukkan token di ruang ujian CBT.`
        : `🔒 Token untuk "${ev.judul}" telah DINONAKTIFKAN / DIKUNCI.`
    );
  };

  // Handler salin pesan pengumuman resmi ke clipboard (dinamis sesuai jenjang SD/SMP/SMA)
  const handleSalinPengumuman = (ev) => {
    const token = ev.token;
    const jmlSubtes = (ev.daftarSubtes || []).length;
    const teks = `📢 *PENGUMUMAN RESMI TOKEN TRY OUT BIMBEL GEMILANG* 🎓\n\n` +
      `📌 *Event*: ${ev.judul}\n` +
      `🗓️ *Jadwal*: ${ev.hariFormatted}\n` +
      `⏱️ *Waktu Ujian*: ${ev.jamMulai} - ${ev.jamSelesai}\n` +
      `📑 *Format Soal*: ${ev.totalSoal} Soal${jmlSubtes ? ` · ${jmlSubtes} Subtes` : ''} (${ev.durasiMenit} Menit)\n\n` +
      `🔑 *KODE TOKEN UJIAN*: \`${token}\`\n\n` +
      `*Langkah Memulai Ujian*:\n` +
      `1. Buka https://bimbel-gemilang-app.vercel.app/siswa/tryout\n` +
      `2. Klik tombol "Buka Ruang Ujian CBT"\n` +
      `3. Masukkan kode token resmi di atas untuk membuka lembar soal.\n\n` +
      `Selamat mengerjakan dan semoga meraih hasil terbaik! 🚀`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(teks).then(() => {
        setTersalinEventId(ev.id);
        setTimeout(() => setTersalinEventId(null), 3000);
      });
    }
  };

  // Handler simpan pengelolaan paket soal event
  const handleSimpanPaketSoal = async () => {
    if (!modalKelolaSoal) return;
    const ev = modalKelolaSoal;

    let payload = {};
    if (pilihanSumberSoal === 'paket_bank') {
      const paketDipilih = paketBankSoal.find((p) => p.id === terpilihPaketId);
      payload = {
        sumberSoal: 'paket_bank',
        paketBimbelId: terpilihPaketId,
        paketBimbelJudul: paketDipilih?.judul || 'Paket Bank Soal',
        totalSoal: paketDipilih?.totalSoal || paketDipilih?.daftarSoal?.length || ev.totalSoal || 60,
      };
    } else {
      const evAsli = SEMUA_EVENT_MASTER.find((e) => e.id === ev.id);
      payload = {
        sumberSoal: 'preset_default',
        paketBimbelId: null,
        paketBimbelJudul: null,
        totalSoal: evAsli?.totalSoal || ev.totalSoal || 60,
      };
    }

    await simpanOverrideTerpadu(ev.id, payload);
    setModalKelolaSoal(null);
    tampilkanNotif(`✅ Konfigurasi paket soal untuk "${ev.judul}" berhasil diperbarui!`);
  };

  const bukaModalRanking = async (judul, listEventsTarget = []) => {
    const targetEvents = Array.isArray(listEventsTarget) ? listEventsTarget.filter(Boolean) : [];
    if (!targetEvents.length) return;
    setModalRanking({ judul, events: targetEvents });
    setCariRanking('');
    setRankingLoading(true);
    try {
      const semuaHasil = await Promise.all(
        targetEvents.map(async (ev) => {
          const rows = await ambilSemuaLeadsTobk(ev.id);
          return rows.map((r) => ({
            ...r,
            _eventJudul: ev.judul || r.eventJudul || ev.id,
            _eventToken: ev.token || '-',
            _eventJenjang: ev.jenjang || (String(ev.formatUjian || '').includes('SMP') ? 'SMP' : String(ev.formatUjian || '').includes('SD') ? 'SD' : 'SMA'),
            _isTka: String(ev.formatUjian || ev.kategori || '').toUpperCase().includes('TKA'),
          }));
        })
      );
      const gabungan = semuaHasil.flat();
      // Deduplikasi berdasarkan pesertaId / (studentId + eventId)
      const unikMap = new Map();
      for (const r of gabungan) {
        const k = r.pesertaId || r.id || `${r.studentId || r.nama}_${r.eventId}`;
        if (!unikMap.has(k)) unikMap.set(k, r);
      }
      const perluPerbaikiStatusIds = [];
      const listUnik = Array.from(unikMap.values()).map((r) => {
        const totalSoal = Number(r.totalSoal) || (Number(r.totalBenar || 0) + Number(r.totalSalah || 0) + Number(r.totalKosong || 0)) || 60;
        const benarNum = Number(r.totalBenar) || 0;
        const salahNum = Number(r.totalSalah) || 0;
        const persen = r.skorPersen != null
          ? Number(r.skorPersen)
          : Math.round((benarNum / Math.max(1, totalSoal)) * 100);
        // Self-healing: bila siswa sebenarnya sudah mengumpulkan (punya skorSubtes + jawaban B/S/nilai)
        // namun statusUjian sempat tertimpa 'mengerjakan' karena tombol Back/reload CBT lama, pulihkan otomatis ke 'selesai'
        const sudahPunyaHasilPenuh =
          r.statusUjian !== 'selesai' &&
          r.statusUjian !== 'diskualifikasi' &&
          Array.isArray(r.skorSubtes) &&
          r.skorSubtes.length > 0 &&
          (benarNum > 0 || (Boolean(r.waktuSelesai) && (benarNum + salahNum) > 0));
        const statusEfektif = sudahPunyaHasilPenuh ? 'selesai' : r.statusUjian;
        if (sudahPunyaHasilPenuh && (r.pesertaId || r.id)) {
          perluPerbaikiStatusIds.push(r.pesertaId || r.id);
        }
        return {
          ...r,
          statusUjian: statusEfektif,
          _totalSoal: totalSoal,
          _nilai100: statusEfektif === 'diskualifikasi' ? 0 : persen,
        };
      });
      // Sinkronkan perbaikan status 'selesai' ke Firestore di latar belakang agar permanen
      if (perluPerbaikiStatusIds.length > 0) {
        Promise.all(
          perluPerbaikiStatusIds.map((docId) =>
            setDoc(doc(db, 'tobk_event_leads', docId), { statusUjian: 'selesai' }, { merge: true }).catch(() => {})
          )
        );
      }
      // Urutkan: selesai dulu (tertinggi -> terendah), lalu mengerjakan, lalu menunggu, lalu diskualifikasi
      const bobotStatus = (st) => (st === 'selesai' ? 0 : st === 'mengerjakan' ? 1 : st === 'diskualifikasi' ? 3 : 2);
      listUnik.sort((a, b) => {
        const sb = bobotStatus(a.statusUjian) - bobotStatus(b.statusUjian);
        if (sb !== 0) return sb;
        if (a._isTka && b._isTka) {
          if (b._nilai100 !== a._nilai100) return b._nilai100 - a._nilai100;
          if ((Number(b.totalBenar) || 0) !== (Number(a.totalBenar) || 0)) return (Number(b.totalBenar) || 0) - (Number(a.totalBenar) || 0);
        }
        return (Number(b.skor) || 0) - (Number(a.skor) || 0);
      });
      setRankingPeserta(listUnik);
    } catch (err) {
      console.error('Gagal muat hasil ranking:', err);
      tampilkanNotif('⚠️ Sebagian data ranking gagal dimuat dari server.', 'err');
    } finally {
      setRankingLoading(false);
    }
  };

  // Helper analitik ranking total + nilai & ranking per-subtes untuk layar, CSV, & PDF
  const bangunAnalitikRankingSubtes = (listPeserta, eventsTarget = [], isTka = true) => {
    const labelRingkasSubtes = (nama = '') => {
      const s = String(nama || '').trim();
      const mKurung = s.match(/\(([A-Z]{2,5})\)/);
      if (mKurung) return mKurung[1];
      if (/matematika/i.test(s)) return 'Matematika';
      if (/bahasa\s*indonesia/i.test(s)) return 'B. Indonesia';
      if (/bahasa\s*inggris/i.test(s)) return 'B. Inggris';
      if (/ipa|ilmu\s*pengetahuan\s*alam/i.test(s)) return 'IPA';
      if (/ips|ilmu\s*pengetahuan\s*sosial/i.test(s)) return 'IPS';
      return s.length > 18 ? `${s.slice(0, 17)}…` : s;
    };

    const predikatNilai = (val, tkaMode) => {
      const n = Number(val) || 0;
      if (tkaMode) {
        if (n >= 85) return { huruf: 'A', label: 'Sangat Baik', color: '#15803d', bg: '#dcfce7' };
        if (n >= 70) return { huruf: 'B', label: 'Baik', color: '#1d4ed8', bg: '#dbeafe' };
        if (n >= 55) return { huruf: 'C', label: 'Cukup', color: '#b45309', bg: '#fef3c7' };
        return { huruf: 'D', label: 'Perlu Penguatan', color: '#b91c1c', bg: '#fee2e2' };
      }
      if (n >= 650) return { huruf: 'A', label: 'Sangat Kompetitif', color: '#15803d', bg: '#dcfce7' };
      if (n >= 550) return { huruf: 'B', label: 'Kompetitif', color: '#1d4ed8', bg: '#dbeafe' };
      if (n >= 450) return { huruf: 'C', label: 'Cukup', color: '#b45309', bg: '#fef3c7' };
      return { huruf: 'D', label: 'Perlu Penguatan', color: '#b91c1c', bg: '#fee2e2' };
    };

    // 1. Kumpulkan daftar kolom subtes berurutan
    const subtesCols = [];
    const colKeySet = new Set();
    const pushSub = (s, idx) => {
      const nama = String(s?.nama || `Subtes ${idx + 1}`).trim();
      const key = String(s?.id || nama).toLowerCase();
      if (!colKeySet.has(key)) {
        colKeySet.add(key);
        subtesCols.push({ key, id: s?.id || key, nama, singkat: labelRingkasSubtes(nama) });
      }
    };
    const samplePeserta = listPeserta.find((r) => Array.isArray(r.skorSubtes) && r.skorSubtes.length > 0);
    if (samplePeserta) {
      samplePeserta.skorSubtes.forEach(pushSub);
    } else {
      const ev0 = eventsTarget[0];
      const baseSub = (Array.isArray(ev0?.subtes) && ev0.subtes.length > 0)
        ? ev0.subtes
        : (Array.isArray(ev0?.daftarSubtes) ? ev0.daftarSubtes : []);
      baseSub.forEach(pushSub);
    }
    // Pastikan subtes tambahan dari peserta lain tetap tercover
    listPeserta.forEach((r) => {
      if (Array.isArray(r.skorSubtes)) r.skorSubtes.forEach(pushSub);
    });

    const ambilItemSubtes = (peserta, col, colIdx) => {
      if (!Array.isArray(peserta?.skorSubtes) || peserta.skorSubtes.length === 0) return null;
      const found = peserta.skorSubtes.find(
        (s) => String(s?.id || '').toLowerCase() === col.key || String(s?.nama || '').trim().toLowerCase() === col.nama.toLowerCase()
      ) || peserta.skorSubtes[colIdx] || null;
      if (!found) return null;
      const benar = Number(found.benar) || 0;
      const total = Number(found.total) || ((Number(found.benar) || 0) + (Number(found.salah) || 0) + (Number(found.kosong) || 0)) || 0;
      const salah = Number(found.salah) || 0;
      const kosong = Number(found.kosong) || Math.max(0, total - benar - salah);
      const nilai100 = total > 0 ? Math.round((benar / total) * 100) : 0;
      const skorIrt = Number(found.skor) || 0;
      const nilaiUtama = isTka ? nilai100 : skorIrt;
      return { nama: found.nama || col.nama, benar, salah, kosong, total, nilai100, skorIrt, nilaiUtama };
    };

    const selesaiList = listPeserta.filter((r) => r.statusUjian === 'selesai');
    const jmlSelesai = selesaiList.length;

    // 2. Hitung ranking global untuk setiap peserta selesai
    const rankGlobalMap = new Map();
    selesaiList.forEach((r, idx) => {
      const pid = r.pesertaId || r.id || `${r.nama}_${idx}`;
      rankGlobalMap.set(pid, idx + 1);
    });

    // 3. Hitung ranking per-subtes & statistik per-subtes
    const rankSubtesMap = new Map(); // `${pid}::${col.key}` -> rank (1..N)
    const statsSubtes = subtesCols.map((col, colIdx) => {
      const entries = [];
      selesaiList.forEach((r, idx) => {
        const pid = r.pesertaId || r.id || `${r.nama}_${idx}`;
        const item = ambilItemSubtes(r, col, colIdx);
        if (item) entries.push({ pid, nilai: item.nilaiUtama, benar: item.benar });
      });
      entries.sort((a, b) => (b.nilai !== a.nilai ? b.nilai - a.nilai : b.benar - a.benar));
      entries.forEach((e, rankIdx) => {
        // Tie-friendly competition rank (nilai & benar sama -> peringkat sama)
        let rPos = rankIdx + 1;
        if (rankIdx > 0 && entries[rankIdx - 1].nilai === e.nilai && entries[rankIdx - 1].benar === e.benar) {
          rPos = rankSubtesMap.get(`${entries[rankIdx - 1].pid}::${col.key}`);
        }
        rankSubtesMap.set(`${e.pid}::${col.key}`, rPos);
      });
      const vals = entries.map((e) => e.nilai);
      const rata = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
      const tertinggi = vals.length ? Math.max(...vals) : 0;
      const terendah = vals.length ? Math.min(...vals) : 0;
      return { ...col, rata, tertinggi, terendah, pesertaTerhitung: vals.length };
    });

    // 4. Statistik keseluruhan
    const nilaiAkhirList = selesaiList.map((r) => (isTka ? Number(r._nilai100) || 0 : Number(r.skor) || 0));
    const rataTotal = nilaiAkhirList.length
      ? Math.round((nilaiAkhirList.reduce((a, b) => a + b, 0) / nilaiAkhirList.length) * 10) / 10
      : 0;
    const tertinggiTotal = nilaiAkhirList.length ? Math.max(...nilaiAkhirList) : 0;
    const terendahTotal = nilaiAkhirList.length ? Math.min(...nilaiAkhirList) : 0;

    // 5. Enrich tiap peserta dengan detail subtes + rank global + rank tiap subtes
    const enriched = listPeserta.map((r, idx) => {
      const pid = r.pesertaId || r.id || `${r.nama}_${idx}`;
      const isSelesai = r.statusUjian === 'selesai';
      const rankGlobal = isSelesai ? (rankGlobalMap.get(pid) || null) : null;
      const nilaiAkhir = isSelesai ? (isTka ? r._nilai100 : (r.skor ?? 0)) : null;
      const detailSubtes = subtesCols.map((col, colIdx) => {
        const item = ambilItemSubtes(r, col, colIdx);
        const rankSub = isSelesai ? (rankSubtesMap.get(`${pid}::${col.key}`) || null) : null;
        return item ? { ...item, colKey: col.key, singkat: col.singkat, rankSub } : null;
      });
      return {
        ...r,
        _pid: pid,
        _rankGlobal: rankGlobal,
        _nilaiAkhir: nilaiAkhir,
        _predikat: isSelesai ? predikatNilai(nilaiAkhir, isTka) : null,
        _detailSubtes: detailSubtes,
      };
    });

    return {
      subtesCols,
      statsSubtes,
      enriched,
      jmlSelesai,
      rataTotal,
      tertinggiTotal,
      terendahTotal,
      predikatNilai,
    };
  };

  const downloadCsvRanking = () => {
    if (!modalRanking || !rankingPeserta.length) return;
    const isTka = modalRanking.events.every((e) => String(e.formatUjian || e.kategori || '').toUpperCase().includes('TKA'));
    const analitik = bangunAnalitikRankingSubtes(rankingPeserta, modalRanking.events, isTka);
    const subtesHeaders = analitik.subtesCols.flatMap((c) => [
      `Nilai ${c.singkat}`,
      `B/Total ${c.singkat}`,
      `Rank ${c.singkat}`,
    ]);
    const headers = [
      'Peringkat Total',
      'Nama Siswa',
      'ID Siswa',
      'Kelas / Event TryOut',
      'Asal Sekolah',
      ...subtesHeaders,
      isTka ? 'Nilai Akhir (100)' : 'Skor UTBK (IRT)',
      'Predikat',
      isTka ? 'Skor Skala 200-800' : 'Akurasi (%)',
      'Benar',
      'Salah',
      'Kosong',
      'Status Ujian',
      'Waktu Selesai',
    ];
    const rows = analitik.enriched.map((r) => {
      const subtesCells = r._detailSubtes.flatMap((d) => [
        d ? d.nilaiUtama : '-',
        d ? `"${d.benar}/${d.total}"` : '-',
        d?.rankSub ? d.rankSub : '-',
      ]);
      return [
        r._rankGlobal ?? '-',
        `"${String(r.nama || '-').replace(/"/g, '""')}"`,
        `"${String(r.studentId || '-').replace(/"/g, '""')}"`,
        `"${String(r._eventJudul || '-').replace(/"/g, '""')}"`,
        `"${String(r.asalSekolah || '-').replace(/"/g, '""')}"`,
        ...subtesCells,
        r._nilaiAkhir ?? '-',
        r._predikat ? `"${r._predikat.huruf} (${r._predikat.label})"` : '-',
        isTka ? (r.skor ?? '-') : `${r._nilai100}%`,
        r.totalBenar ?? 0,
        r.totalSalah ?? 0,
        r.totalKosong ?? 0,
        r.statusUjian || 'menunggu',
        r.waktuSelesai ? `"${new Date(r.waktuSelesai).toLocaleString('id-ID')}"` : '-',
      ].join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = String(modalRanking.judul || 'Ranking_Tryout').replace(/[^a-zA-Z0-9_-]+/g, '_');
    a.href = url;
    a.download = `Ranking_Detail_Subtes_${safeName}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    tampilkanNotif('✅ File Excel/CSV Ranking Detail Per Subtes berhasil diunduh!');
  };

  // Cetak PDF 1 Tabel Master Lengkap: Memuat SEMUA Ranking Siswa + Detail Nilai, B/S/K, & Rank per Subtes
  const cetakPdfRanking = () => {
    if (!modalRanking) return;
    const isTka = modalRanking.events.every((e) => String(e.formatUjian || e.kategori || '').toUpperCase().includes('TKA'));
    const analitik = bangunAnalitikRankingSubtes(rankingPeserta, modalRanking.events, isTka);
    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const multiEvent = modalRanking.events.length > 1;
    // Mode detail 5 sub-kolom (B | S | K | Nilai | Rank) untuk <= 3 subtes (TKA SMP/SD),
    // Mode ringkas 2 sub-kolom (Skor | B/T · Rank) untuk > 3 subtes (UTBK 7 subtes)
    const detailPenuhSubtes = analitik.subtesCols.length > 0 && analitik.subtesCols.length <= 3;
    const subColSpan = detailPenuhSubtes ? 5 : 2;
    const ringkasKelas = (judulEv = '') => {
      const m = String(judulEv).match(/(KELAS\s*[A-Z0-9]+)/i);
      if (m) return m[1].toUpperCase();
      return String(judulEv || '-').replace(/^Tryout\s+Akbar\s+TKA\s+(SMP|SD)\s*[—-]\s*/i, '');
    };

    const subtesTopHeadersHtml = analitik.subtesCols.map((c, idx) => {
      const bgHead = idx % 2 === 0 ? '#1e3a8a' : '#0f766e';
      return `<th colspan="${subColSpan}" style="text-align:center;background:${bgHead};border-color:#0f172a;">${esc(c.nama)}</th>`;
    }).join('');

    const subtesSubHeadersHtml = analitik.subtesCols.map((c, idx) => {
      const bgSub = idx % 2 === 0 ? '#1e40af' : '#115e59';
      if (detailPenuhSubtes) {
        return `
          <th style="text-align:center;width:26px;background:${bgSub};font-size:8.5px;">B</th>
          <th style="text-align:center;width:26px;background:${bgSub};font-size:8.5px;">S</th>
          <th style="text-align:center;width:26px;background:${bgSub};font-size:8.5px;">K</th>
          <th style="text-align:center;width:42px;background:${bgSub};font-size:8.5px;">${isTka ? 'Nilai' : 'Skor'}</th>
          <th style="text-align:center;width:36px;background:${bgSub};font-size:8.5px;">Rank</th>
        `;
      }
      return `
        <th style="text-align:center;width:38px;background:${bgSub};font-size:8px;">${isTka ? 'Nilai' : 'Skor'}</th>
        <th style="text-align:center;width:46px;background:${bgSub};font-size:8px;">B/T · #R</th>
      `;
    }).join('');

    const rowsHtml = analitik.enriched.map((r) => {
      const rankBadge = r._rankGlobal === 1
        ? '<span style="display:inline-block;background:#fef08a;color:#854d0e;padding:2px 6px;border-radius:999px;font-weight:900;font-size:9.5px;">🥇 1</span>'
        : r._rankGlobal === 2
        ? '<span style="display:inline-block;background:#e2e8f0;color:#334155;padding:2px 6px;border-radius:999px;font-weight:900;font-size:9.5px;">🥈 2</span>'
        : r._rankGlobal === 3
        ? '<span style="display:inline-block;background:#fed7aa;color:#9a3412;padding:2px 6px;border-radius:999px;font-weight:900;font-size:9.5px;">🥉 3</span>'
        : r._rankGlobal
        ? `<b style="font-size:10.5px;">#${r._rankGlobal}</b>`
        : '—';

      const subtesCellsHtml = r._detailSubtes.map((d, idx) => {
        const tint = idx % 2 === 0 ? '#f8faff' : '#f0fdfa';
        if (!d) {
          return detailPenuhSubtes
            ? `<td colspan="5" style="text-align:center;color:#94a3b8;background:${tint};">—</td>`
            : `<td colspan="2" style="text-align:center;color:#94a3b8;background:${tint};">—</td>`;
        }
        const warnaNilai = isTka
          ? (d.nilaiUtama >= 80 ? '#15803d' : d.nilaiUtama >= 60 ? '#1d4ed8' : '#b91c1c')
          : (d.nilaiUtama >= 600 ? '#15803d' : d.nilaiUtama >= 500 ? '#1d4ed8' : '#b91c1c');
        if (detailPenuhSubtes) {
          return `
            <td style="text-align:center;color:#15803d;font-weight:700;background:${tint};">${d.benar}</td>
            <td style="text-align:center;color:#dc2626;font-weight:700;background:${tint};">${d.salah}</td>
            <td style="text-align:center;color:#64748b;background:${tint};">${d.kosong}</td>
            <td style="text-align:center;font-size:11.5px;font-weight:900;color:${warnaNilai};background:${tint};">${d.nilaiUtama}</td>
            <td style="text-align:center;font-weight:800;color:#3730a3;background:${tint};">${d.rankSub ? `#${d.rankSub}` : '—'}</td>
          `;
        }
        return `
          <td style="text-align:center;font-weight:900;color:${warnaNilai};background:${tint};">${d.nilaiUtama}</td>
          <td style="text-align:center;font-size:8.5px;color:#334155;background:${tint};">${d.benar}/${d.total}${d.rankSub ? ` · <b style="color:#3730a3;">#${d.rankSub}</b>` : ''}</td>
        `;
      }).join('');

      const statusLabel = r.statusUjian === 'selesai'
        ? '<span style="background:#dcfce7;color:#15803d;padding:1px 6px;border-radius:999px;font-size:8.5px;font-weight:800;">Selesai</span>'
        : r.statusUjian === 'mengerjakan'
        ? '<span style="background:#fef3c7;color:#b45309;padding:1px 6px;border-radius:999px;font-size:8.5px;font-weight:800;">Berjalan</span>'
        : `<span style="background:#f1f5f9;color:#64748b;padding:1px 6px;border-radius:999px;font-size:8.5px;font-weight:700;">${esc(r.statusUjian || 'Menunggu')}</span>`;

      return `<tr style="${r._rankGlobal && r._rankGlobal <= 3 ? 'background:#f0fdfa;' : ''}">
        <td style="text-align:center;">${rankBadge}</td>
        <td>
          <div style="font-weight:800;font-size:10px;color:#0f172a;line-height:1.25;">${esc(r.nama || '-')}</div>
          <div style="font-size:8.5px;color:#64748b;">${r.studentId ? `${esc(r.studentId)} · ` : ''}${esc(r.asalSekolah || '-')}</div>
        </td>
        ${multiEvent ? `<td style="text-align:center;font-size:9px;font-weight:700;color:#334155;white-space:nowrap;">${esc(ringkasKelas(r._eventJudul))}</td>` : ''}
        ${subtesCellsHtml}
        <td style="text-align:center;background:#ecfdf5;">
          <span style="font-size:12.5px;font-weight:900;color:#0f766e;">${r._nilaiAkhir ?? '—'}</span>
          ${r._predikat ? `<span style="margin-left:3px;padding:1px 4px;border-radius:4px;background:${r._predikat.bg};color:${r._predikat.color};font-size:8.5px;font-weight:800;">${r._predikat.huruf}</span>` : ''}
        </td>
        <td style="text-align:center;font-size:9px;white-space:nowrap;">
          <b style="color:#15803d;">${r.totalBenar ?? 0}B</b>·<b style="color:#dc2626;">${r.totalSalah ?? 0}S</b>·<span style="color:#64748b;">${r.totalKosong ?? 0}K</span>
        </td>
        <td style="text-align:center;">${statusLabel}</td>
      </tr>`;
    }).join('');

    const leadSpan = 2 + (multiEvent ? 1 : 0);
    const buildSummaryRow = (label, field, color, bg) => {
      const subCells = analitik.statsSubtes.map((st) => {
        const val = st.pesertaTerhitung ? st[field] : '—';
        if (detailPenuhSubtes) {
          return `<td colspan="3" style="background:${bg};"></td><td style="text-align:center;font-weight:900;color:${color};background:${bg};">${val}</td><td style="background:${bg};"></td>`;
        }
        return `<td style="text-align:center;font-weight:900;color:${color};background:${bg};">${val}</td><td style="background:${bg};"></td>`;
      }).join('');
      const totalVal = analitik.jmlSelesai
        ? (field === 'rata' ? analitik.rataTotal : field === 'tertinggi' ? analitik.tertinggiTotal : analitik.terendahTotal)
        : '—';
      return `<tr>
        <td colspan="${leadSpan}" style="text-align:right;font-weight:800;color:#0f172a;background:${bg};padding-right:8px;">${label}</td>
        ${subCells}
        <td style="text-align:center;font-weight:900;font-size:11px;color:${color};background:${bg};">${totalVal}</td>
        <td colspan="2" style="background:${bg};"></td>
      </tr>`;
    };

    const totalCols = leadSpan + analitik.subtesCols.length * subColSpan + 3;
    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"/><title>Laporan Tabel Ranking Lengkap — ${esc(modalRanking.judul)}</title>
      <style>
        @page { size: A4 landscape; margin: 9mm; }
        * { box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; font-size: 9.5px; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .kop { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2.5px solid #0f172a; padding-bottom: 6px; margin-bottom: 8px; }
        .kop h1 { margin: 0; font-size: 14.5px; color: #0f172a; }
        .kop .brand { font-size: 9px; font-weight: 800; color: #0f766e; letter-spacing: 0.6px; text-transform: uppercase; margin-bottom: 2px; }
        .kop .meta { text-align: right; font-size: 9px; color: #475569; line-height: 1.35; }
        .kpi-strip { display: flex; gap: 14px; flex-wrap: wrap; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; margin-bottom: 8px; font-size: 9.5px; }
        .kpi-strip b { color: #0f172a; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #0f172a; color: #ffffff; padding: 5px 4px; text-align: left; font-size: 9px; border: 1px solid #0f172a; vertical-align: middle; }
        td { border: 1px solid #cbd5e1; padding: 4.5px 4px; vertical-align: middle; }
        tbody tr:nth-child(even) { background: #fafafa; }
        tfoot td { border-top: 1.5px solid #0f172a; padding: 5px 4px; font-size: 9.5px; }
        .footer { margin-top: 8px; font-size: 8.5px; color: #64748b; display: flex; justify-content: space-between; }
      </style></head><body>
      <div class="kop">
        <div>
          <div class="brand">BIMBEL GEMILANG · LAPORAN PERINGKAT &amp; NILAI DETAIL PER SUBTES</div>
          <h1>🏆 ${esc(modalRanking.judul)}</h1>
        </div>
        <div class="meta">
          Dicetak: <b>${esc(new Date().toLocaleString('id-ID'))}</b><br/>
          Skala: <b>${isTka ? 'TKA Skala 0–100 per Subtes (B=Benar, S=Salah, K=Kosong)' : 'UTBK-SNBT IRT (200–800)'}</b>
        </div>
      </div>

      <div class="kpi-strip">
        <span>Total Masuk: <b>${rankingPeserta.length} Siswa</b></span>
        <span>·</span>
        <span>Selesai: <b style="color:#15803d;">${analitik.jmlSelesai} Siswa</b></span>
        <span>·</span>
        <span>Rata-rata Nilai Akhir: <b style="color:#0f766e;">${analitik.jmlSelesai ? analitik.rataTotal : '—'}</b></span>
        <span>·</span>
        <span>Tertinggi: <b style="color:#15803d;">${analitik.jmlSelesai ? analitik.tertinggiTotal : '—'}</b></span>
        <span>·</span>
        <span>Terendah: <b style="color:#b91c1c;">${analitik.jmlSelesai ? analitik.terendahTotal : '—'}</b></span>
      </div>

      <table>
        <thead>
          <tr>
            <th rowspan="2" style="width:44px;text-align:center;">Rank</th>
            <th rowspan="2" style="min-width:140px;">Nama Siswa</th>
            ${multiEvent ? '<th rowspan="2" style="width:62px;text-align:center;">Kelas</th>' : ''}
            ${subtesTopHeadersHtml}
            <th rowspan="2" style="width:66px;text-align:center;background:#065f46;">${isTka ? 'Nilai Akhir' : 'Skor IRT'}</th>
            <th rowspan="2" style="width:72px;text-align:center;">Total B/S/K</th>
            <th rowspan="2" style="width:52px;text-align:center;">Status</th>
          </tr>
          <tr>
            ${subtesSubHeadersHtml}
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || `<tr><td colspan="${totalCols}" style="text-align:center;padding:20px;color:#64748b;">Belum ada peserta yang mengumpulkan.</td></tr>`}
        </tbody>
        ${analitik.jmlSelesai > 0 ? `
          <tfoot>
            ${buildSummaryRow('RATA-RATA ANGKATAN', 'rata', '#0f766e', '#f0fdfa')}
            ${buildSummaryRow('NILAI TERTINGGI', 'tertinggi', '#15803d', '#f0fdf4')}
            ${buildSummaryRow('NILAI TERENDAH', 'terendah', '#b91c1c', '#fef2f2')}
          </tfoot>
        ` : ''}
      </table>
      <div class="footer">
        <span>Keterangan: Rank Subtes (#1, #2, …) menunjukkan peringkat siswa pada masing-masing mata uji. Peringkat utama diurutkan dari Nilai Akhir &amp; Jumlah Benar tertinggi.</span>
        <span>Bimbel Gemilang</span>
      </div>
      </body></html>`;
    cetakLewatIframe(html, `Tabel_Ranking_Subtes_${modalRanking.judul}`);
  };

  // Cetak PDF Kartu Hasil / Laporan Detail Per Siswa (bisa 1 siswa tertentu atau semua siswa selesai — 2 kartu/halaman A4)
  const cetakPdfPerSiswa = (targetPesertaId = null) => {
    if (!modalRanking) return;
    const isTka = modalRanking.events.every((e) => String(e.formatUjian || e.kategori || '').toUpperCase().includes('TKA'));
    const analitik = bangunAnalitikRankingSubtes(rankingPeserta, modalRanking.events, isTka);
    const daftarCetak = targetPesertaId
      ? analitik.enriched.filter((r) => r._pid === targetPesertaId)
      : analitik.enriched.filter((r) => r.statusUjian === 'selesai');

    if (daftarCetak.length === 0) {
      tampilkanNotif('⚠️ Belum ada siswa berstatus Selesai untuk dicetak kartu hasilnya.', 'err');
      return;
    }

    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const cardsHtml = daftarCetak.map((r, cIdx) => {
      const barisSubtesHtml = analitik.statsSubtes.map((st, sIdx) => {
        const d = r._detailSubtes[sIdx];
        const predSub = d ? analitik.predikatNilai(d.nilaiUtama, isTka) : null;
        return `<tr>
          <td style="text-align:center;font-weight:700;">${sIdx + 1}</td>
          <td><b>${esc(st.nama)}</b></td>
          <td style="text-align:center;color:#15803d;font-weight:700;">${d ? d.benar : '—'}</td>
          <td style="text-align:center;color:#dc2626;font-weight:700;">${d ? d.salah : '—'}</td>
          <td style="text-align:center;color:#64748b;">${d ? d.kosong : '—'}</td>
          <td style="text-align:center;font-weight:900;font-size:12px;color:${predSub ? predSub.color : '#0f172a'};">${d ? d.nilaiUtama : '—'}</td>
          <td style="text-align:center;color:#475569;">${st.pesertaTerhitung ? st.rata : '—'}</td>
          <td style="text-align:center;font-weight:800;color:#3730a3;">${d?.rankSub ? `#${d.rankSub} / ${st.pesertaTerhitung}` : '—'}</td>
          <td style="text-align:center;">
            ${predSub ? `<span style="padding:1px 6px;border-radius:999px;background:${predSub.bg};color:${predSub.color};font-size:8.5px;font-weight:800;">${esc(predSub.label)}</span>` : '—'}
          </td>
        </tr>`;
      }).join('');

      const rankTeks = r._rankGlobal ? `#${r._rankGlobal} dari ${analitik.jmlSelesai} Peserta` : 'Belum Selesai';
      const pageBreak = cIdx > 0 && cIdx % 2 === 0 ? 'page-break-before:always;' : '';

      return `<div class="card" style="${pageBreak}">
        <div class="card-head">
          <div>
            <div class="brand">BIMBEL GEMILANG · LAPORAN HASIL INDIVIDU TRYOUT</div>
            <div class="ev-title">${esc(modalRanking.judul)}</div>
          </div>
          <div class="rank-pill">🏆 Peringkat ${esc(rankTeks)}</div>
        </div>

        <div class="bio-grid">
          <div><span class="bl">Nama Siswa:</span> <b>${esc(r.nama || '-')}</b></div>
          <div><span class="bl">ID Siswa:</span> <b>${esc(r.studentId || '-')}</b></div>
          <div><span class="bl">Asal Sekolah:</span> <b>${esc(r.asalSekolah || '-')}</b></div>
          <div><span class="bl">Sesi / Paket:</span> <b>${esc(r._eventJudul || '-')}</b></div>
        </div>

        <div class="score-strip">
          <div class="sbox primary">
            <div class="sl">${isTka ? 'NILAI AKHIR (SKALA 100)' : 'SKOR TOTAL UTBK (IRT)'}</div>
            <div class="sv">${r._nilaiAkhir ?? '—'}</div>
          </div>
          <div class="sbox">
            <div class="sl">PREDIKAT</div>
            <div class="sv" style="font-size:13px;color:${r._predikat?.color || '#0f172a'};">${r._predikat ? `${r._predikat.huruf} — ${esc(r._predikat.label)}` : '—'}</div>
          </div>
          <div class="sbox">
            <div class="sl">RATA-RATA ANGKATAN</div>
            <div class="sv" style="color:#475569;">${analitik.jmlSelesai ? analitik.rataTotal : '—'}</div>
          </div>
          <div class="sbox">
            <div class="sl">BENAR / SALAH / KOSONG</div>
            <div class="sv" style="font-size:12.5px;">
              <span style="color:#15803d;">${r.totalBenar ?? 0}B</span> ·
              <span style="color:#dc2626;">${r.totalSalah ?? 0}S</span> ·
              <span style="color:#64748b;">${r.totalKosong ?? 0}K</span>
            </div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:26px;text-align:center;">No</th>
              <th>Subtes / Mata Uji</th>
              <th style="width:34px;text-align:center;">B</th>
              <th style="width:34px;text-align:center;">S</th>
              <th style="width:34px;text-align:center;">K</th>
              <th style="width:52px;text-align:center;">${isTka ? 'Nilai' : 'Skor'}</th>
              <th style="width:52px;text-align:center;">Rata2</th>
              <th style="width:68px;text-align:center;">Rank Subtes</th>
              <th style="width:94px;text-align:center;">Capaian</th>
            </tr>
          </thead>
          <tbody>${barisSubtesHtml}</tbody>
        </table>

        <div class="card-foot">
          <span>Waktu Selesai: ${r.waktuSelesai ? esc(new Date(r.waktuSelesai).toLocaleString('id-ID')) : '-'}</span>
          <span>Dicetak oleh Bimbel Gemilang · ${esc(new Date().toLocaleDateString('id-ID'))}</span>
        </div>
      </div>`;
    }).join('');

    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"/><title>Kartu Hasil Per Siswa — ${esc(modalRanking.judul)}</title>
      <style>
        @page { size: A4 portrait; margin: 10mm; }
        * { box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; font-size: 10px; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .card { border: 1.5px solid #0f172a; border-radius: 10px; padding: 11px 13px; margin-bottom: 12px; page-break-inside: avoid; }
        .card-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 7px; margin-bottom: 8px; gap: 8px; }
        .brand { font-size: 8.5px; font-weight: 800; color: #0f766e; letter-spacing: 0.5px; text-transform: uppercase; }
        .ev-title { font-size: 12.5px; font-weight: 900; color: #0f172a; margin-top: 1px; }
        .rank-pill { background: #0f172a; color: #fde68a; padding: 5px 10px; border-radius: 999px; font-size: 10.5px; font-weight: 900; white-space: nowrap; }
        .bio-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 14px; font-size: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 9px; margin-bottom: 8px; }
        .bl { color: #64748b; }
        .score-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 8px; }
        .sbox { border: 1px solid #cbd5e1; border-radius: 7px; padding: 6px 8px; text-align: center; background: #ffffff; }
        .sbox.primary { background: #f0fdfa; border-color: #0f766e; }
        .sbox .sl { font-size: 8px; font-weight: 800; color: #64748b; text-transform: uppercase; }
        .sbox .sv { font-size: 16px; font-weight: 900; color: #0f766e; margin-top: 2px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #1e293b; color: #fff; padding: 5px 5px; text-align: left; font-size: 9px; border: 1px solid #1e293b; }
        td { border: 1px solid #cbd5e1; padding: 4.5px 5px; font-size: 9.5px; vertical-align: middle; }
        tbody tr:nth-child(even) { background: #f8fafc; }
        .card-foot { display: flex; justify-content: space-between; font-size: 8.5px; color: #64748b; margin-top: 7px; padding-top: 5px; border-top: 1px dashed #cbd5e1; }
      </style></head><body>
      ${cardsHtml}
      </body></html>`;
    cetakLewatIframe(html, `Kartu_Hasil_Siswa_${modalRanking.judul}`);
  };

  const gayaBadgeJenjang = (jenjang) => {
    if (jenjang === 'SMP') return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
    if (jenjang === 'SD') return { bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
    return { bg: '#eef2ff', color: '#3730a3', border: '#c7d2fe' };
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc' }}>
      <SidebarAdmin />

      <main style={{
        marginLeft: isMobile ? '0' : '236px',
        padding: isMobile ? '12px' : '24px',
        width: isMobile ? '100%' : 'calc(100% - 236px)',
        boxSizing: 'border-box',
        transition: 'all 0.3s ease',
      }}>
        <div style={{ maxWidth: 1120, margin: '0 auto' }}>
          {/* HEADER NAVIGASI ADMIN */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 24 }}>🎯</span>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#0f172a' }}>
                  Jadwal, Audit Kualitas Soal &amp; Cetak Naskah TryOut
                </h1>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                Pantau seluruh TryOut Terjadwal (TKA SD, TKA SMP, UTBK SMA), periksa butir soal satu per satu, cetak naskah soal/kunci PDF, dan atur token pengawas.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => bukaModalRanking(
                  `Ranking Gabungan — ${jenjangFilter === 'semua' ? 'Semua Jenjang' : 'TKA/UTBK ' + jenjangFilter} (${bulanTerpilih.label})`,
                  daftarEventAktif
                )}
                disabled={daftarEventAktif.length === 0}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '8px 14px', borderRadius: 10, background: '#d97706', border: 'none',
                  color: 'white', fontSize: 12, fontWeight: 800, cursor: daftarEventAktif.length ? 'pointer' : 'not-allowed',
                }}
              >
                <Trophy size={15} />
                <span>Ranking Gabungan ({daftarEventAktif.length} Event)</span>
              </button>
              <Link
                to="/admin/bank-soal/terbitkan-tryout"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '8px 14px', borderRadius: 10, background: '#0e7490',
                  color: 'white', textDecoration: 'none', fontSize: 12, fontWeight: 800,
                }}
              >
                <PlusCircle size={15} />
                <span>Terbitkan TryOut Baru</span>
              </Link>
              <Link
                to="/admin/bank-soal/import"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '8px 14px', borderRadius: 10, background: '#4338ca',
                  color: 'white', textDecoration: 'none', fontSize: 12, fontWeight: 800,
                }}
              >
                <Layers size={15} />
                <span>Import Bank Soal (AI)</span>
              </Link>
            </div>
          </div>

          {/* BANNER NOTIFIKASI */}
          {pesanNotif.teks && (
            <div style={{
              margin: '10px 0 14px', padding: '10px 16px', borderRadius: 10, fontSize: 12.5, fontWeight: 700,
              background: pesanNotif.tipe === 'ok' ? '#f0fdf4' : '#fef2f2',
              color: pesanNotif.tipe === 'ok' ? '#15803d' : '#b91c1c',
              border: '1px solid ' + (pesanNotif.tipe === 'ok' ? '#bbf7d0' : '#fecaca'),
            }}>
              {pesanNotif.teks}
            </div>
          )}

          {/* KOTAK PANDUAN ADMIN */}
          <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 12, padding: 14, marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: '#065f46', display: 'flex', alignItems: 'center', gap: 6 }}>
              📋 Pusat Kendali &amp; Audit Mutu Naskah TryOut Terjadwal
            </div>
            <div style={{ fontSize: 12, color: '#047857', marginTop: 4, lineHeight: 1.55 }}>
              Semua jadwal yang tampil di menu <b>Try Out Terjadwal</b> siswa (TKA SD, TKA SMP, dan UTBK SMA) dikelola di sini.
              Klik <b>👁️ Review &amp; Audit Soal</b> untuk memeriksa kualitas tiap butir (rumus, gambar, tabel, bacaan, kunci &amp; pembahasan), atau klik <b>🖨️ Cetak Naskah</b> untuk mencetak langsung dalam format 2 kolom / 1 kolom siap arsip.
            </div>
          </div>

          {/* FILTER JENJANG, BULAN, & CARI */}
          <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16, marginBottom: 16 }}>
            {/* Baris 1: Tab Jenjang */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              {TAB_JENJANG.map((tj) => {
                const aktif = jenjangFilter === tj.id;
                const jml = hitunganJenjang[tj.id] || 0;
                return (
                  <button
                    key={tj.id}
                    type="button"
                    onClick={() => setJenjangFilter(tj.id)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '8px 14px', borderRadius: 10, fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
                      border: aktif ? '2px solid #0f766e' : '1px solid #cbd5e1',
                      background: aktif ? '#0f766e' : '#ffffff',
                      color: aktif ? '#ffffff' : '#334155',
                    }}
                  >
                    <span>{tj.label}</span>
                    <span style={{
                      fontSize: 11, fontWeight: 800, padding: '1px 7px', borderRadius: 999,
                      background: aktif ? 'rgba(255,255,255,0.22)' : '#f1f5f9',
                      color: aktif ? '#ffffff' : '#475569',
                    }}>
                      {jml}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Baris 2: Pilihan Bulan + Pencarian */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                {daftarBulanDinamis.map((bln) => {
                  const isActive = bln.id === bulanTerpilih.id;
                  return (
                    <button
                      key={bln.id}
                      type="button"
                      onClick={() => setBulanTerpilih(bln)}
                      style={{
                        padding: '6px 12px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                        border: isActive ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                        background: isActive ? '#eff6ff' : '#f8fafc',
                        color: isActive ? '#1d4ed8' : '#64748b',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {bln.id === 'semua' ? '📆 Semua Bulan' : `📅 ${bln.label}`}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: '5px 10px' }}>
                <Search size={14} color="#64748b" />
                <input
                  type="text"
                  placeholder="Cari judul, jenjang, atau token..."
                  value={cariTeks}
                  onChange={(e) => setCariTeks(e.target.value)}
                  style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: 12, width: 190 }}
                />
              </div>
            </div>
          </div>

          {/* DAFTAR KARTU EVENT ADMIN */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {daftarEventAktif.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 40, background: 'white', borderRadius: 14, border: '1px solid #e2e8f0', color: '#94a3b8' }}>
                Tidak ada event tryout yang cocok dengan filter jenjang/bulan saat ini.
              </div>
            ) : (
              daftarEventAktif.map((ev) => {
                const isAktif = ev.tokenAktif !== undefined ? ev.tokenAktif : true;
                const isTersalin = tersalinEventId === ev.id;
                const warnaJ = gayaBadgeJenjang(ev.jenjang);
                const { daftarSoal } = resolveSoalDanSubtesEvent(ev, paketBankSoal);
                const jumlahSoalAktual = daftarSoal.length || ev.totalSoal || 0;
                const jumlahSubtes = (ev.daftarSubtes || ev.subtes || []).length;

                return (
                  <div
                    key={ev.id}
                    style={{
                      background: 'white',
                      border: '1px solid #e2e8f0',
                      borderRadius: 14,
                      padding: 18,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
                      <div style={{ flex: 1, minWidth: 280 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                          <span style={{
                            padding: '3px 10px', borderRadius: 999, fontSize: 10.5, fontWeight: 800,
                            background: warnaJ.bg, color: warnaJ.color, border: `1px solid ${warnaJ.border}`,
                          }}>
                            {ev.badgeKategori || `TryOut ${ev.jenjang}`}
                          </span>
                          <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                            🗓️ {ev.hariFormatted} ({ev.jamMulai} - {ev.jamSelesai})
                          </span>
                          {ev.jadwalDiubah && (
                            <span style={{
                              padding: '2px 8px', borderRadius: 999, fontSize: 10, fontWeight: 800,
                              background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a',
                            }}>
                              Jadwal Digeser
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleBukaModalJadwal(ev)}
                            style={{
                              padding: '3px 9px', borderRadius: 8, border: '1px solid #bfdbfe',
                              background: '#eff6ff', color: '#1d4ed8', fontSize: 11, fontWeight: 800,
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                            }}
                          >
                            <Calendar size={12} />
                            <span>Ubah Jadwal</span>
                          </button>
                        </div>

                        <h3 style={{ margin: '4px 0 2px', fontSize: 15.5, fontWeight: 800, color: '#0f172a' }}>
                          {ev.judul}
                        </h3>
                        <p style={{ margin: 0, fontSize: 12, color: '#475569' }}>
                          {ev.subjudul}
                        </p>

                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                          <span style={{ fontSize: 11, background: '#f1f5f9', color: '#475569', padding: '3px 8px', borderRadius: 6, fontWeight: 700 }}>
                            ⏱️ {ev.durasiMenit} Menit
                          </span>
                          <span style={{ fontSize: 11, background: '#f0fdfa', color: '#0f766e', padding: '3px 8px', borderRadius: 6, fontWeight: 800 }}>
                            📑 {jumlahSoalAktual} Soal{jumlahSubtes > 0 ? ` · ${jumlahSubtes} Subtes` : ''}
                          </span>
                          <span style={{ fontSize: 11, background: '#f1f5f9', color: '#475569', padding: '3px 8px', borderRadius: 6, fontWeight: 700 }}>
                            📊 {ev.sistemSkor || 'Skala 100'}
                          </span>
                          {ev.sumberSoal === 'paket_bank' && ev.paketBimbelJudul && (
                            <span style={{ fontSize: 11, background: '#fef3c7', color: '#b45309', padding: '3px 8px', borderRadius: 6, fontWeight: 700 }}>
                              📦 Bank Soal: {ev.paketBimbelJudul}
                            </span>
                          )}
                        </div>

                        {/* TOMBOL AUDIT KUALITAS & CETAK NASKAH SOAL */}
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                          <button
                            type="button"
                            onClick={() => {
                              setModalAudit(ev);
                              setSubtesAuditAktif('semua');
                              setCariSoalAudit('');
                              setTampilKunciAudit(true);
                            }}
                            style={{
                              padding: '7px 12px', borderRadius: 9, border: 'none',
                              background: '#0f766e', color: 'white', fontSize: 11.5, fontWeight: 800,
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                            }}
                          >
                            <Eye size={14} />
                            <span>Review &amp; Audit Soal ({jumlahSoalAktual})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCetakNaskah(ev, 'siswa', { subtesId: 'semua', kolom: 2, kertas: 'A4' })}
                            style={{
                              padding: '7px 12px', borderRadius: 9, border: '1px solid #0284c7',
                              background: '#eff6ff', color: '#0369a1', fontSize: 11.5, fontWeight: 800,
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                            }}
                          >
                            <Printer size={14} />
                            <span>Cetak Naskah Soal</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCetakNaskah(ev, 'kunci', { subtesId: 'semua', kolom: 2, kertas: 'A4' })}
                            style={{
                              padding: '7px 12px', borderRadius: 9, border: '1px solid #d97706',
                              background: '#fffbeb', color: '#b45309', fontSize: 11.5, fontWeight: 800,
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                            }}
                          >
                            <FileCheck2 size={14} />
                            <span>Cetak Kunci &amp; Pembahasan</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => bukaModalRanking(ev.judul, [ev])}
                            style={{
                              padding: '7px 12px', borderRadius: 9, border: 'none',
                              background: '#4f46e5', color: 'white', fontSize: 11.5, fontWeight: 800,
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
                            }}
                          >
                            <Trophy size={14} />
                            <span>Hasil &amp; Ranking</span>
                          </button>
                        </div>
                      </div>

                      {/* KOTAK KONTROL TOKEN & AKSI PANITIA */}
                      <div style={{
                        background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12,
                        padding: 12, minWidth: 265, display: 'flex', flexDirection: 'column', gap: 8,
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>TOKEN PENGAWAS:</span>
                          <button
                            type="button"
                            onClick={() => handleToggleAktifToken(ev)}
                            style={{
                              fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999, cursor: 'pointer',
                              border: isAktif ? '1px solid #86efac' : '1px solid #fca5a5',
                              background: isAktif ? '#dcfce7' : '#fee2e2',
                              color: isAktif ? '#15803d' : '#b91c1c',
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                            }}
                          >
                            {isAktif ? <Unlock size={10} /> : <Lock size={10} />}
                            <span>{isAktif ? 'Token Aktif' : 'Token Dikunci'}</span>
                          </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{
                            fontSize: 16, fontWeight: 900, fontFamily: 'monospace', letterSpacing: 1.5,
                            color: isAktif ? '#0f172a' : '#94a3b8', background: 'white', padding: '6px 12px',
                            borderRadius: 8, border: '1px solid #cbd5e1', flex: 1, textAlign: 'center',
                          }}>
                            {ev.token}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setModalEditToken({ event: ev });
                              setTokenInput(ev.token);
                            }}
                            title="Ganti Kode Token"
                            style={{
                              padding: '6px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                              background: 'white', color: '#0284c7', cursor: 'pointer', fontSize: 11, fontWeight: 700,
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                            }}
                          >
                            <Edit3 size={12} />
                            <span>Ubah</span>
                          </button>
                        </div>

                        <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                          <button
                            type="button"
                            onClick={() => handleSalinPengumuman(ev)}
                            style={{
                              flex: 1, padding: '6px 10px', borderRadius: 8, border: 'none',
                              background: isTersalin ? '#15803d' : '#0284c7', color: 'white',
                              fontSize: 11, fontWeight: 800, cursor: 'pointer',
                              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                            }}
                          >
                            {isTersalin ? <Check size={12} /> : <Copy size={12} />}
                            <span>{isTersalin ? 'Tersalin!' : 'Salin Info WA'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setModalKelolaSoal(ev);
                              setPilihanSumberSoal(ev.sumberSoal === 'paket_bank' ? 'paket_bank' : 'preset_default');
                              setTerpilihPaketId(ev.paketBimbelId || '');
                            }}
                            style={{
                              padding: '6px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                              background: 'white', color: '#475569', fontSize: 11, fontWeight: 700,
                              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4,
                            }}
                          >
                            <Layers size={12} />
                            <span>Sumber Soal</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>

      {/* MODAL REVIEW & AUDIT KUALITAS SOAL + CETAK NASKAH */}
      {modalAudit && dataAuditTerpilih && (
        <div
          onClick={() => setModalAudit(null)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: isMobile ? 8 : 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#f8fafc', borderRadius: 16, maxWidth: 1040, width: '100%',
              maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)',
            }}
          >
            {/* Header Modal Audit */}
            <div style={{ background: 'white', padding: '16px 20px', borderBottom: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <BookOpen size={18} color="#0f766e" />
                    <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 900, color: '#0f172a' }}>
                      Audit Kualitas &amp; Cetak Naskah — {modalAudit.judul}
                    </h3>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                    🗓️ {modalAudit.hariFormatted} · Token: <b style={{ fontFamily: 'monospace', color: '#0f172a' }}>{modalAudit.token}</b> · {dataAuditTerpilih.daftarSoal.length} Butir Soal Total
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalAudit(null)}
                  style={{ border: '1px solid #e2e8f0', background: 'white', borderRadius: 8, padding: 6, cursor: 'pointer', color: '#64748b' }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Ringkasan Kualitas Soal */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, padding: '4px 10px', borderRadius: 8, background: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4' }}>
                  📑 {dataAuditTerpilih.kualitas.total} Soal Ditinjau
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}>
                  🖼️ {dataAuditTerpilih.kualitas.denganGambar} Gambar · 📊 {dataAuditTerpilih.kualitas.denganTabel} Tabel · 📖 {dataAuditTerpilih.kualitas.denganBacaan} Bacaan
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0' }}>
                  <CheckCircle2 size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                  Kunci Lengkap: {dataAuditTerpilih.kualitas.lengkapKunci}/{dataAuditTerpilih.kualitas.total} · Pembahasan: {dataAuditTerpilih.kualitas.lengkapPembahasan}/{dataAuditTerpilih.kualitas.total}
                </span>
                {dataAuditTerpilih.kualitas.peringatan.length > 0 && (
                  <span style={{ fontSize: 11.5, fontWeight: 800, padding: '4px 10px', borderRadius: 8, background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' }}>
                    <AlertTriangle size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                    {dataAuditTerpilih.kualitas.peringatan.length} Catatan Kualitas
                  </span>
                )}
              </div>

              {/* Toolbar Subtes + Pengaturan Cetak */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 12, paddingTop: 12, borderTop: '1px dashed #e2e8f0' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => setSubtesAuditAktif('semua')}
                    style={{
                      padding: '5px 11px', borderRadius: 8, fontSize: 11.5, fontWeight: 800, cursor: 'pointer',
                      border: subtesAuditAktif === 'semua' ? '1.5px solid #0f766e' : '1px solid #cbd5e1',
                      background: subtesAuditAktif === 'semua' ? '#0f766e' : 'white',
                      color: subtesAuditAktif === 'semua' ? 'white' : '#475569',
                    }}
                  >
                    Semua Subtes ({dataAuditTerpilih.daftarSoal.length})
                  </button>
                  {dataAuditTerpilih.subtesList.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSubtesAuditAktif(sub.id)}
                      style={{
                        padding: '5px 11px', borderRadius: 8, fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                        border: subtesAuditAktif === sub.id ? '1.5px solid #0f766e' : '1px solid #cbd5e1',
                        background: subtesAuditAktif === sub.id ? '#0f766e' : 'white',
                        color: subtesAuditAktif === sub.id ? 'white' : '#475569',
                      }}
                    >
                      {sub.nama} ({sub.soal.length})
                    </button>
                  ))}
                </div>

                {/* Panel Cetak */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    value={kolomCetak}
                    onChange={(e) => setKolomCetak(Number(e.target.value))}
                    style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 11.5, fontWeight: 700, background: 'white' }}
                  >
                    <option value={2}>✂️ 2 Kolom</option>
                    <option value={1}>📄 1 Kolom</option>
                  </select>
                  <select
                    value={kertasCetak}
                    onChange={(e) => setKertasCetak(e.target.value)}
                    style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 11.5, fontWeight: 700, background: 'white' }}
                  >
                    <option value="A4">Kertas A4</option>
                    <option value="F4">Kertas F4</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleCetakNaskah(modalAudit, 'siswa', { subtesId: subtesAuditAktif, kolom: kolomCetak, kertas: kertasCetak })}
                    style={{
                      padding: '6px 12px', borderRadius: 8, border: 'none', background: '#0284c7', color: 'white',
                      fontSize: 11.5, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                    }}
                  >
                    <Printer size={13} />
                    <span>Cetak Naskah ({dataAuditTerpilih.soalTerfilterSubtes.length} Soal)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCetakNaskah(modalAudit, 'kunci', { subtesId: subtesAuditAktif, kolom: kolomCetak, kertas: kertasCetak })}
                    style={{
                      padding: '6px 12px', borderRadius: 8, border: 'none', background: '#d97706', color: 'white',
                      fontSize: 11.5, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                    }}
                  >
                    <FileCheck2 size={13} />
                    <span>Cetak Kunci</span>
                  </button>
                </div>
              </div>

              {/* Baris pencarian soal & toggle kunci */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: '4px 10px', flex: 1, minWidth: 220, maxWidth: 380 }}>
                  <Search size={13} color="#64748b" />
                  <input
                    type="text"
                    placeholder="Cari nomor, materi, atau kata di soal..."
                    value={cariSoalAudit}
                    onChange={(e) => setCariSoalAudit(e.target.value)}
                    style={{ border: 'none', background: 'transparent', outline: 'none', fontSize: 12, width: '100%' }}
                  />
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={tampilKunciAudit}
                    onChange={(e) => setTampilKunciAudit(e.target.checked)}
                  />
                  Tampilkan Kunci &amp; Pembahasan di layar
                </label>
              </div>
            </div>

            {/* Daftar Butir Soal Utuh untuk Audit */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {dataAuditTerpilih.kualitas.peringatan.length > 0 && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: 12, fontSize: 12, color: '#991b1b' }}>
                  <b>⚠️ Peringatan Kualitas Terdeteksi:</b>{' '}
                  {dataAuditTerpilih.kualitas.peringatan.slice(0, 8).map((p, i) => (
                    <span key={i}>No. {p.nomor} ({p.alasan}){i < Math.min(7, dataAuditTerpilih.kualitas.peringatan.length - 1) ? ', ' : ''}</span>
                  ))}
                </div>
              )}

              {dataAuditTerpilih.soalTampil.map((mentah, idx) => {
                const s = rapikanFormatTipeSoal(perbaikiSoalGambarOpsi(mentah));
                const nomor = mentah._nomorGlobal || idx + 1;
                const tipe = deteksiTipeSoalKanonik(s);
                const bacaan = bacaanDari(s);
                const teks = teksSoalDari(s);
                const kunci = teksKunciSoal(s);
                const tabelObj = s?.tabel || s?.tabelSoal || s?.tabel_soal;
                const gambarList = [];
                if (s?.gambar) gambarList.push(s.gambar);
                if (Array.isArray(s?.gambarUrls)) {
                  s.gambarUrls.forEach((u) => {
                    const url = typeof u === 'string' ? u : u?.url || u?.src;
                    if (url && !gambarList.includes(url)) gambarList.push(url);
                  });
                }

                return (
                  <div key={s.id || idx} style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 12, padding: 16 }}>
                    {/* Meta Soal */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          width: 26, height: 26, borderRadius: '50%', background: '#0f766e', color: 'white',
                          fontSize: 12, fontWeight: 900,
                        }}>
                          {nomor}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 800, background: '#f1f5f9', color: '#334155', padding: '2px 8px', borderRadius: 6 }}>
                          {mentah._subtesNama || s.mapel || 'Umum'}
                        </span>
                        {s.materi && (
                          <span style={{ fontSize: 11, fontWeight: 600, background: '#eef2ff', color: '#4338ca', padding: '2px 8px', borderRadius: 6 }}>
                            {s.materi}
                          </span>
                        )}
                      </div>
                      <span style={{ fontSize: 10.5, fontWeight: 800, color: '#64748b', textTransform: 'uppercase', fontFamily: 'monospace' }}>
                        Tipe: {tipe}
                      </span>
                    </div>

                    {/* Bacaan / Wacana */}
                    {bacaan?.teks && (
                      <div style={{
                        background: '#f8fafc', border: '1px solid #cbd5e1', borderLeft: '4px solid #0f766e',
                        borderRadius: 8, padding: 12, marginBottom: 10, fontSize: 12.5, lineHeight: 1.6, color: '#1e293b',
                      }}>
                        <div style={{ fontSize: 10.5, fontWeight: 800, color: '#0f766e', marginBottom: 4, textTransform: 'uppercase' }}>
                          📖 Bacaan / Stimulus
                        </div>
                        <div dangerouslySetInnerHTML={{ __html: renderLatexHtml(String(bacaan.teks).replace(/\n/g, '<br/>')) }} />
                      </div>
                    )}

                    {/* Teks Soal */}
                    <div
                      style={{ fontSize: 13.5, lineHeight: 1.6, color: '#0f172a', marginBottom: 8 }}
                      dangerouslySetInnerHTML={{ __html: renderLatexHtml(String(teks || '').replace(/\n/g, '<br/>')) }}
                    />

                    {/* Gambar Soal */}
                    {gambarList.length > 0 && (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '8px 0' }}>
                        {gambarList.map((src, gi) => (
                          <img
                            key={gi}
                            src={src}
                            alt={`Gambar soal ${nomor}`}
                            style={{ maxWidth: 340, maxHeight: 220, borderRadius: 8, border: '1px solid #cbd5e1', objectFit: 'contain' }}
                          />
                        ))}
                      </div>
                    )}

                    {/* Tabel Data (jangan duplikasi tabel Benar/Salah yang berisi kunci ✓) */}
                    {tipe !== 'benar_salah' && tipe !== 'pg_kategori' && renderTabelRingkas(tabelObj)}

                    {/* Opsi / Pernyataan sesuai tipe kanonik */}
                    {(tipe === 'benar_salah' || tipe === 'pg_kategori') ? (
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, marginTop: 8, border: '1px solid #cbd5e1' }}>
                        <thead>
                          <tr style={{ background: '#f8fafc' }}>
                            <th style={{ border: '1px solid #cbd5e1', padding: '6px 8px', textAlign: 'left' }}>Pernyataan</th>
                            <th style={{ border: '1px solid #cbd5e1', padding: '6px 8px', width: 64, textAlign: 'center' }}>Benar</th>
                            <th style={{ border: '1px solid #cbd5e1', padding: '6px 8px', width: 64, textAlign: 'center' }}>Salah</th>
                          </tr>
                        </thead>
                        <tbody>
                          {barisBenarSalah(s).map((b, bi) => (
                            <tr key={bi}>
                              <td style={{ border: '1px solid #cbd5e1', padding: '6px 8px' }}
                                dangerouslySetInnerHTML={{ __html: `${bi + 1}. ${renderLatexHtml(b.teks)}` }}
                              />
                              <td style={{ border: '1px solid #cbd5e1', textAlign: 'center' }}>☐</td>
                              <td style={{ border: '1px solid #cbd5e1', textAlign: 'center' }}>☐</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : tipe === 'pg_kompleks' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 8 }}>
                        {ekstrakItemPgKompleks(s).map((it, pi) => (
                          <div key={pi} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: '#1e293b' }}>
                            <span style={{ fontSize: 15, lineHeight: 1.2 }}>☐</span>
                            <div dangerouslySetInnerHTML={{ __html: renderLatexHtml(it.teks) }} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                        {(s.opsiJawaban || s.opsi || []).map((o, oi) => {
                          const huruf = o?.label || String.fromCharCode(65 + oi);
                          const teksOpsi = typeof o === 'string' ? o : o?.text || o?.teks || '';
                          return (
                            <div key={oi} style={{ fontSize: 13, color: '#1e293b', display: 'flex', gap: 6 }}>
                              <b>{huruf}.</b>
                              <span dangerouslySetInnerHTML={{ __html: renderLatexHtml(String(teksOpsi)) }} />
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Kunci & Pembahasan */}
                    {tampilKunciAudit && (
                      <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 8, background: '#f0fdf4', border: '1px solid #bbf7d0', fontSize: 12.5, color: '#14532d' }}>
                        <div><b>🔑 Kunci Jawaban:</b> {kunci || '-'}</div>
                        {s.pembahasan && (
                          <div style={{ marginTop: 4, lineHeight: 1.55 }}
                            dangerouslySetInnerHTML={{ __html: `<b>💡 Pembahasan:</b> ${renderLatexHtml(String(s.pembahasan).replace(/\n/g, '<br/>'))}` }}
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL GANTI TOKEN */}
      {modalEditToken && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(3px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, padding: 16,
        }}>
          <div style={{ background: 'white', borderRadius: 16, maxWidth: 440, width: '100%', padding: 22, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Key size={18} color="#0284c7" />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                Ubah Kode Token Pengawas
              </h3>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: 12, color: '#64748b' }}>
              Ubah token untuk: <strong>{modalEditToken.event.judul}</strong>
            </p>

            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 4 }}>
              Kode Token Baru (Huruf Kapital &amp; Angka):
            </label>
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
              placeholder="MISAL: TKASMP-3 atau GEMILANG2026"
              style={{
                width: '100%', padding: '10px 12px', borderRadius: 8, border: '2px solid #0284c7',
                fontSize: 16, fontWeight: 800, letterSpacing: 1.5, fontFamily: 'monospace',
                boxSizing: 'border-box', outline: 'none', marginBottom: 14,
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setModalEditToken(null)}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: 'white', color: '#64748b', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSimpanTokenBaru}
                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#0284c7', color: 'white', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
              >
                Simpan Token Baru
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GESER / UBAH JADWAL EVENT */}
      {modalEditJadwal && (
        <div
          onClick={() => setModalEditJadwal(null)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(3px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'white', borderRadius: 16, maxWidth: 480, width: '100%', padding: 22, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Calendar size={18} color="#2563eb" />
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                  Geser / Ubah Jadwal Event TryOut
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalEditJadwal(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', padding: 4 }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: 12, color: '#64748b' }}>
              Perubahan jadwal otomatis tersinkron ke seluruh akun siswa (kalender, agenda, dan info WA).
            </p>

            {/* Judul Event (opsional diubah jika bergeser bulan) */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                Nama / Judul Event
              </label>
              <input
                type="text"
                value={jadwalJudulInput}
                onChange={(e) => setJadwalJudulInput(e.target.value)}
                style={{
                  width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 9,
                  border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 700, color: '#0f172a', outline: 'none',
                }}
              />
            </div>

            {/* Tanggal Pelaksanaan + Tombol Geser Cepat */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                Tanggal Pelaksanaan Baru
              </label>
              <input
                type="date"
                value={jadwalTglInput}
                onChange={(e) => setJadwalTglInput(e.target.value)}
                style={{
                  width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 9,
                  border: '1.5px solid #2563eb', fontSize: 13.5, fontWeight: 800, color: '#0f172a', outline: 'none',
                }}
              />
              {jadwalTglInput && (
                <div style={{ fontSize: 12, color: '#1d4ed8', fontWeight: 800, marginTop: 6 }}>
                  🗓️ Pratinjau: {formatTanggalInd(jadwalTglInput)}
                </div>
              )}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {[
                  { label: '-7 Hari', fn: () => setJadwalTglInput(geserTanggalIso(jadwalTglInput, -7)) },
                  { label: '-1 Hari', fn: () => setJadwalTglInput(geserTanggalIso(jadwalTglInput, -1)) },
                  { label: 'Hari Ini', fn: () => setJadwalTglInput(hariIniIsoLokal()) },
                  { label: '+1 Hari', fn: () => setJadwalTglInput(geserTanggalIso(jadwalTglInput, 1)) },
                  { label: '+7 Hari', fn: () => setJadwalTglInput(geserTanggalIso(jadwalTglInput, 7)) },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={btn.fn}
                    style={{
                      padding: '5px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                      background: '#f8fafc', color: '#334155', fontSize: 11.5, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Jam Buka & Jam Tutup */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                  Jam Buka (WIB)
                </label>
                <input
                  type="time"
                  value={jadwalJamMulaiInput}
                  onChange={(e) => setJadwalJamMulaiInput(e.target.value)}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 9,
                    border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 700, color: '#0f172a', outline: 'none',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 4 }}>
                  Jam Tutup (WIB)
                </label>
                <input
                  type="time"
                  value={jadwalJamSelesaiInput}
                  onChange={(e) => setJadwalJamSelesaiInput(e.target.value)}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 9,
                    border: '1px solid #cbd5e1', fontSize: 13, fontWeight: 700, color: '#0f172a', outline: 'none',
                  }}
                />
              </div>
            </div>

            {/* Pengaturan Durasi Waktu Per Subtes (SMP / SD / SMA) */}
            {jadwalDurasiSubtesInput.length > 0 && (
              <div style={{ marginBottom: 16, padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #cbd5e1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: '#0f172a' }}>
                    ⏱️ Durasi Pengerjaan per Subtes (Menit)
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#1d4ed8', background: '#eff6ff', padding: '2px 8px', borderRadius: 999 }}>
                    Total: {Math.round(jadwalDurasiSubtesInput.reduce((a, b) => a + (Number(b.durasiMenit) || 0), 0) * 10) / 10} menit
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 190, overflowY: 'auto' }}>
                  {jadwalDurasiSubtesInput.map((sub, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: 'white', padding: '6px 10px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', flex: 1 }}>
                        {idx + 1}. {sub.nama}
                        {sub.jumlahSoal > 0 && <span style={{ color: '#64748b', fontWeight: 600 }}> ({sub.jumlahSoal} soal)</span>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <input
                          type="number"
                          min="1"
                          max="240"
                          step="0.5"
                          value={sub.durasiMenit}
                          onChange={(e) => {
                            const val = e.target.value;
                            setJadwalDurasiSubtesInput((prev) => prev.map((it, i) => (i === idx ? { ...it, durasiMenit: val } : it)));
                          }}
                          style={{
                            width: 66, padding: '5px 7px', borderRadius: 7, border: '1px solid #94a3b8',
                            fontSize: 12.5, fontWeight: 800, textAlign: 'center', color: '#0f172a',
                          }}
                        />
                        <span style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>mnt</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                disabled={sedangSimpanJadwal}
                onClick={handleResetJadwalBawaan}
                style={{
                  padding: '8px 12px', borderRadius: 8, border: '1px solid #fecaca',
                  background: '#fef2f2', color: '#b91c1c', fontSize: 11.5, fontWeight: 700,
                  cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5,
                }}
              >
                <RotateCcw size={13} />
                <span>Reset Bawaan</span>
              </button>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setModalEditJadwal(null)}
                  style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: 'white', color: '#64748b', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={sedangSimpanJadwal}
                  onClick={handleSimpanJadwalBaru}
                  style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#2563eb', color: 'white', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                >
                  {sedangSimpanJadwal ? 'Menyimpan...' : 'Simpan Jadwal Baru'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL KELOLA SUMBER PAKET SOAL */}
      {modalKelolaSoal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(3px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, padding: 16,
        }}>
          <div style={{ background: 'white', borderRadius: 16, maxWidth: 520, width: '100%', padding: 22, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Layers size={18} color="#4338ca" />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                Pengaturan Sumber Soal Event
              </h3>
            </div>
            <p style={{ margin: '0 0 14px', fontSize: 12, color: '#64748b' }}>
              Event: <strong>{modalKelolaSoal.judul}</strong>
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              <label style={{
                display: 'flex', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 10,
                border: pilihanSumberSoal === 'preset_default' ? '2px solid #4338ca' : '1px solid #cbd5e1',
                background: pilihanSumberSoal === 'preset_default' ? '#eef2ff' : 'white', cursor: 'pointer',
              }}>
                <input
                  type="radio"
                  name="sumberSoal"
                  value="preset_default"
                  checked={pilihanSumberSoal === 'preset_default'}
                  onChange={() => setPilihanSumberSoal('preset_default')}
                  style={{ marginTop: 2 }}
                />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#1e1b4b' }}>
                    Bank Soal Resmi Bawaan ({modalKelolaSoal.badgeKategori || modalKelolaSoal.jenjang})
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                    {modalKelolaSoal.jenjang === 'SMP'
                      ? '60 Soal Resmi TKA SMP (30 Matematika & Literasi Numerasi + 30 Bahasa Indonesia & Literasi Membaca).'
                      : modalKelolaSoal.jenjang === 'SD'
                        ? '60 Soal Resmi TKA SD (30 Matematika & Numerasi SD + 30 Bahasa Indonesia & Literasi SD).'
                        : '160 Butir Soal Preset Resmi UTBK-SNBT 7 Subtes (195 Menit).'}
                  </div>
                </div>
              </label>

              <label style={{
                display: 'flex', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 10,
                border: pilihanSumberSoal === 'paket_bank' ? '2px solid #4338ca' : '1px solid #cbd5e1',
                background: pilihanSumberSoal === 'paket_bank' ? '#eef2ff' : 'white', cursor: 'pointer',
              }}>
                <input
                  type="radio"
                  name="sumberSoal"
                  value="paket_bank"
                  checked={pilihanSumberSoal === 'paket_bank'}
                  onChange={() => setPilihanSumberSoal('paket_bank')}
                  style={{ marginTop: 2 }}
                />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#1e1b4b' }}>
                    Hubungkan ke Paket Bank Soal Firestore (Custom)
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                    Gunakan paket kustom yang dibuat/diupload Admin di menu Terbitkan TryOut.
                  </div>

                  {pilihanSumberSoal === 'paket_bank' && (
                    <div style={{ marginTop: 10 }}>
                      <select
                        value={terpilihPaketId}
                        onChange={(e) => setTerpilihPaketId(e.target.value)}
                        style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12, outline: 'none' }}
                      >
                        <option value="">-- Pilih Paket Bank Soal --</option>
                        {paketBankSoal.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.judul} ({p.totalSoal || p.daftarSoal?.length || 0} soal • {p.targetKelas || 'Umum'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Link
                to="/admin/bank-soal/terbitkan-tryout"
                style={{ fontSize: 11.5, color: '#4338ca', fontWeight: 700, textDecoration: 'none' }}
              >
                + Buat / Upload Paket Baru →
              </Link>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setModalKelolaSoal(null)}
                  style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: 'white', color: '#64748b', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSimpanPaketSoal}
                  style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#4338ca', color: 'white', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                >
                  Simpan Pengaturan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL HASIL & RANKING PESERTA TRYOUT (PER KELAS ATAU GABUNGAN A+B)   */}
      {/* ==================================================================== */}
      {modalRanking && (() => {
        const isTka = modalRanking.events.every((e) => String(e.formatUjian || e.kategori || '').toUpperCase().includes('TKA'));
        const analitik = bangunAnalitikRankingSubtes(rankingPeserta, modalRanking.events, isTka);
        const q = cariRanking.trim().toLowerCase();
        const filtered = analitik.enriched.filter((r) => !q || `${r.nama || ''} ${r.asalSekolah || ''} ${r._eventJudul || ''} ${r.studentId || ''}`.toLowerCase().includes(q));
        const jmlSelesai = analitik.jmlSelesai;
        const jmlMengerjakan = rankingPeserta.filter((r) => r.statusUjian === 'mengerjakan').length;

        return (
          <div
            onClick={() => setModalRanking(null)}
            style={{
              position: 'fixed', inset: 0, zIndex: 4200, background: 'rgba(15, 23, 42, 0.65)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: 'white', borderRadius: 16, width: '100%', maxWidth: 1080,
                maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
                boxShadow: '0 25px 60px rgba(0,0,0,0.3)',
              }}
            >
              <div style={{
                padding: '16px 20px', background: 'linear-gradient(135deg, #1e1b4b, #0f766e)',
                color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
              }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#fde68a', textTransform: 'uppercase' }}>
                    🏆 HASIL &amp; PERINGKAT TRYOUT AKBAR
                  </div>
                  <h3 style={{ margin: '3px 0 0', fontSize: 16.5, fontWeight: 900 }}>{modalRanking.judul}</h3>
                  <div style={{ fontSize: 11.5, color: '#e2e8f0', marginTop: 2 }}>
                    Total Masuk: <b>{rankingPeserta.length}</b> · Selesai: <b>{jmlSelesai}</b> · Sedang Mengerjakan: <b>{jmlMengerjakan}</b>
                    {jmlSelesai > 0 && <> · Rata-rata: <b>{analitik.rataTotal}</b></>}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => bukaModalRanking(modalRanking.judul, modalRanking.events)}
                    disabled={rankingLoading}
                    style={{ padding: '7px 12px', borderRadius: 9, border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.14)', color: 'white', fontSize: 11.5, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <RefreshCw size={13} /> Segarkan
                  </button>
                  <button
                    type="button"
                    onClick={downloadCsvRanking}
                    disabled={rankingPeserta.length === 0}
                    style={{ padding: '7px 12px', borderRadius: 9, border: 'none', background: '#10b981', color: 'white', fontSize: 11.5, fontWeight: 800, cursor: rankingPeserta.length ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <Download size={13} /> Excel/CSV
                  </button>
                  <button
                    type="button"
                    onClick={cetakPdfRanking}
                    disabled={rankingPeserta.length === 0}
                    style={{ padding: '7px 12px', borderRadius: 9, border: 'none', background: '#f59e0b', color: '#0f172a', fontSize: 11.5, fontWeight: 900, cursor: rankingPeserta.length ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <Printer size={13} /> PDF Tabel Ranking Lengkap
                  </button>
                  <button
                    type="button"
                    onClick={() => cetakPdfPerSiswa(null)}
                    disabled={jmlSelesai === 0}
                    style={{ padding: '7px 11px', borderRadius: 9, border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(255,255,255,0.14)', color: 'white', fontSize: 11, fontWeight: 700, cursor: jmlSelesai ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <FileText size={12} /> Kartu Individu
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalRanking(null)}
                    style={{ padding: 6, borderRadius: 8, border: 'none', background: 'rgba(255,255,255,0.18)', color: 'white', cursor: 'pointer', display: 'flex' }}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div style={{ padding: '12px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', background: '#f8fafc' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                  <Search size={14} color="#64748b" style={{ position: 'absolute', left: 10, top: 9 }} />
                  <input
                    type="text"
                    value={cariRanking}
                    onChange={(e) => setCariRanking(e.target.value)}
                    placeholder="Cari nama siswa, sekolah, atau kelas A/B..."
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px 7px 32px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, outline: 'none' }}
                  />
                </div>
                <span style={{ fontSize: 11.5, color: '#64748b' }}>
                  Urutan otomatis berdasarkan {isTka ? 'Nilai Skala 100 & Jumlah Benar tertinggi' : 'Skor UTBK (IRT) tertinggi'}.
                </span>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
                {rankingLoading ? (
                  <div style={{ textAlign: 'center', padding: 48, color: '#64748b', fontSize: 13 }}>
                    Memuat data peserta &amp; menghitung peringkat...
                  </div>
                ) : filtered.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 48, color: '#94a3b8', fontSize: 13 }}>
                    Belum ada peserta yang masuk atau mengumpulkan ujian untuk sesi ini. Klik <b>Segarkan</b> saat siswa mulai masuk/selesai.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1', color: '#334155', textAlign: 'left' }}>
                          <th style={{ padding: '8px 10px', textAlign: 'center', width: 52 }}>Rank</th>
                          <th style={{ padding: '8px 10px' }}>Nama Peserta</th>
                          {modalRanking.events.length > 1 && <th style={{ padding: '8px 10px' }}>Kelas / Sesi</th>}
                          {analitik.subtesCols.map((col) => (
                            <th key={col.key} style={{ padding: '8px 10px', textAlign: 'center' }}>{col.singkat}</th>
                          ))}
                          <th style={{ padding: '8px 10px', textAlign: 'center' }}>{isTka ? 'Nilai (100)' : 'Skor IRT'}</th>
                          <th style={{ padding: '8px 10px', textAlign: 'center' }}>B / S / K</th>
                          <th style={{ padding: '8px 10px', textAlign: 'center' }}>Status</th>
                          <th style={{ padding: '8px 8px', textAlign: 'center', width: 52 }}>PDF</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((r, idx) => {
                          const rank = r._rankGlobal;
                          const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : (rank ? `#${rank}` : '—');
                          const badgeSt = r.statusUjian === 'selesai'
                            ? { bg: '#dcfce7', color: '#15803d', label: 'Selesai' }
                            : r.statusUjian === 'mengerjakan'
                            ? { bg: '#fef3c7', color: '#b45309', label: 'Mengerjakan' }
                            : r.statusUjian === 'diskualifikasi'
                            ? { bg: '#fee2e2', color: '#b91c1c', label: 'Diskualifikasi' }
                            : { bg: '#f1f5f9', color: '#64748b', label: r.statusUjian || 'Menunggu' };
                          return (
                            <tr key={r.pesertaId || r.id || idx} style={{ borderBottom: '1px solid #e2e8f0', background: rank && rank <= 3 ? '#f0fdfa' : '#ffffff' }}>
                              <td style={{ padding: '9px 10px', textAlign: 'center', fontWeight: 900, fontSize: rank && rank <= 3 ? 16 : 12.5 }}>{medal}</td>
                              <td style={{ padding: '9px 10px' }}>
                                <div style={{ fontWeight: 800, color: '#0f172a' }}>{r.nama || 'Peserta'}</div>
                                <div style={{ fontSize: 10.5, color: '#64748b' }}>
                                  {r.studentId ? `${r.studentId} · ` : ''}{r.asalSekolah || '-'}
                                </div>
                              </td>
                              {modalRanking.events.length > 1 && (
                                <td style={{ padding: '9px 10px', fontSize: 11, color: '#334155', fontWeight: 700 }}>
                                  {r._eventJudul}
                                </td>
                              )}
                              {r._detailSubtes.map((d, si) => (
                                <td key={si} style={{ padding: '8px 10px', textAlign: 'center', fontSize: 11 }}>
                                  {d ? (
                                    <div>
                                      <div style={{ fontWeight: 900, fontSize: 13.5, color: '#0f172a' }}>{d.nilaiUtama}</div>
                                      <div style={{ fontSize: 10, color: '#64748b' }}>{d.benar}/{d.total} B</div>
                                      {d.rankSub && (
                                        <span style={{ display: 'inline-block', marginTop: 2, padding: '1px 5px', borderRadius: 4, background: '#eef2ff', color: '#3730a3', fontSize: 9.5, fontWeight: 800 }}>
                                          Rank #{d.rankSub}
                                        </span>
                                      )}
                                    </div>
                                  ) : '—'}
                                </td>
                              ))}
                              <td style={{ padding: '9px 10px', textAlign: 'center', fontWeight: 900, fontSize: 15, color: '#0f766e' }}>
                                {r._nilaiAkhir ?? '—'}
                              </td>
                              <td style={{ padding: '9px 10px', textAlign: 'center', fontSize: 11.5, whiteSpace: 'nowrap' }}>
                                <span style={{ color: '#15803d', fontWeight: 700 }}>{r.totalBenar ?? 0}B</span> ·{' '}
                                <span style={{ color: '#dc2626', fontWeight: 700 }}>{r.totalSalah ?? 0}S</span> ·{' '}
                                <span style={{ color: '#64748b' }}>{r.totalKosong ?? 0}K</span>
                              </td>
                              <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                                <span style={{ fontSize: 10.5, fontWeight: 800, padding: '3px 8px', borderRadius: 999, background: badgeSt.bg, color: badgeSt.color }}>
                                  {badgeSt.label}
                                </span>
                              </td>
                              <td style={{ padding: '9px 8px', textAlign: 'center' }}>
                                {r.statusUjian === 'selesai' ? (
                                  <button
                                    type="button"
                                    title="Cetak PDF Kartu Hasil Siswa Ini"
                                    onClick={() => cetakPdfPerSiswa(r._pid)}
                                    style={{ padding: '5px 7px', borderRadius: 7, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#0f172a', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                                  >
                                    <Printer size={13} />
                                  </button>
                                ) : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
