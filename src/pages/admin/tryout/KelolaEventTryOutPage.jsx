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
  AlertTriangle, CheckCircle2, X, Calendar, RotateCcw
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

  // Modal Geser / Ubah Jadwal Event
  const [modalEditJadwal, setModalEditJadwal] = useState(null);
  const [jadwalTglInput, setJadwalTglInput] = useState('');
  const [jadwalJamMulaiInput, setJadwalJamMulaiInput] = useState('08:00');
  const [jadwalJamSelesaiInput, setJadwalJamSelesaiInput] = useState('23:59');
  const [jadwalJudulInput, setJadwalJudulInput] = useState('');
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

  // Handler buka modal geser/ubah jadwal
  const handleBukaModalJadwal = (ev) => {
    setModalEditJadwal(ev);
    setJadwalTglInput(ev.tanggalIso || hariIniIsoLokal());
    setJadwalJamMulaiInput(ekstrakJamHHMM(ev.jamMulai, '08:00'));
    setJadwalJamSelesaiInput(ekstrakJamHHMM(ev.jamSelesai, '23:59'));
    setJadwalJudulInput(ev.judul || '');
  };

  // Handler simpan jadwal baru (sinkron ke localStorage + Firestore)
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

    const synced = await simpanOverrideTerpadu(modalEditJadwal.id, {
      tanggalIso: jadwalTglInput,
      hariFormatted: hariBaru,
      jamMulai: jamMulaiBersih,
      jamSelesai: jamSelesaiBersih,
      judul: judulBersih,
      jadwalDiubah: true,
    });
    setSedangSimpanJadwal(false);
    setModalEditJadwal(null);
    tampilkanNotif(
      synced
        ? `✅ Jadwal "${judulBersih}" berhasil digeser ke ${hariBaru} (${jamMulaiBersih} - ${jamSelesaiBersih}) & langsung aktif di seluruh akun siswa!`
        : `✅ Jadwal "${judulBersih}" diubah ke ${hariBaru} (tersimpan di perangkat ini).`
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
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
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
    </div>
  );
}
