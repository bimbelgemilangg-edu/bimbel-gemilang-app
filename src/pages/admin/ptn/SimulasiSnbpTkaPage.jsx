// src/pages/admin/ptn/SimulasiSnbpTkaPage.jsx
// ============================================================
// KONSULTASI & SIMULASI SNBP + TKA (PENDAMPINGAN SMA — PORTAL ADMIN)
// Terhubung langsung dengan 173 PTN & 4.594 Program Studi Nasional.
// Admin cukup menginput Rapor Sem 1-5 + Nilai TKA Wajib/Pilihan +
// (opsional) Target Kampus/Jurusan siswa -> hasil peluang, validasi
// rapor vs TKA, cek aturan provinsi SNPMB, rekomendasi otomatis 3 tier,
// analisis strategi Astro Gemilang, simpan riwayat, dan cetak PDF.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  collection, getDocs, addDoc, query, orderBy, limit, serverTimestamp,
} from 'firebase/firestore';
import {
  GraduationCap, Sparkles, Printer, Save, RotateCcw, Search,
  CheckCircle2, AlertTriangle, ShieldAlert, Compass, Building2,
  BookOpen, Award, Target, Filter, History, X, ChevronDown, ChevronUp,
} from 'lucide-react';
import { db } from '../../../firebase';
import SidebarAdmin from '../../../components/SidebarAdmin';
import { bolehMasukAreaAdmin } from '../../../utils/roleAkses';
import { ambilSesiAdmin } from '../../../utils/adminAuth';
import { getDaftarPtnAmbis, getDaftarProdiAmbis } from '../../../utils/ambisPtnDataHelper';
import {
  JADWAL_RESMI_SNBP_2027,
  DAFTAR_MAPEL_PENDUKUNG,
  TINGKAT_PRESTASI,
  AKREDITASI_SEKOLAH,
  REKAM_JEJAK_ALUMNI,
  jalankanSimulasiSnbpNasional,
  buatNarasiStrategiFallback,
} from '../../../utils/simulasiSnbpEngine';
import { cetakHasilSimulasiSnbp } from '../../../utils/cetakSimulasiSnbp';

const CACHE_SISWA_SMA_KEY = 'gemilang_admin_siswa_sma_snbp_v1';
const LOCAL_RIWAYAT_KEY = 'gemilang_riwayat_simulasi_snbp_v1';

const DEFAULT_FORM = {
  studentDocId: '',
  namaSiswa: '',
  kelas: '12 SMA',
  asalSekolah: '',
  provinsiSekolah: 'DI Yogyakarta',
  akreditasiSekolah: 'A',
  rekamJejakAlumni: 'beberapa',
  prestasi: 'tidak_ada',
  sem1: '',
  sem2: '',
  sem3: '',
  sem4: '',
  sem5: '',
  rataRaporLangsung: '',
  mapelRapor: {},
  tkaBindo: '',
  tkaMtkWajib: '',
  tkaBing: '',
  tkaPilihan1Mapel: '',
  tkaPilihan1Nilai: '',
  tkaPilihan2Mapel: '',
  tkaPilihan2Nilai: '',
  targetPilihan1: '',
  targetPilihan2: '',
};

const DEFAULT_FILTER = {
  provinsi: 'semua',
  rumpun: 'otomatis',
  jenjang: 'semua',
  kataKunciMinat: '',
  hanyaLinearTka: false,
};

function PickerProdiModal({ judul, semuaUni, semuaProdi, selectedSlug, onSelect, onClose }) {
  const [cari, setCari] = useState('');
  const [prov, setProv] = useState('semua');
  const [uniSlug, setUniSlug] = useState('semua');
  const [rumpun, setRumpun] = useState('semua');

  const provinces = useMemo(
    () => [...new Set(semuaUni.map((u) => u.province).filter(Boolean))].sort(),
    [semuaUni]
  );

  const uniFiltered = useMemo(() => {
    return semuaUni
      .filter((u) => prov === 'semua' || u.province === prov)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [semuaUni, prov]);

  const uniBySlug = useMemo(() => new Map(semuaUni.map((u) => [u.slug, u])), [semuaUni]);

  const prodiFiltered = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const hasil = [];
    for (let i = 0; i < semuaProdi.length; i++) {
      const m = semuaProdi[i];
      const u = uniBySlug.get(m.uni_slug);
      if (prov !== 'semua' && u?.province !== prov) continue;
      if (uniSlug !== 'semua' && m.uni_slug !== uniSlug) continue;
      if (rumpun !== 'semua' && m.rumpun !== rumpun) continue;
      if (q) {
        const hay = `${m.name || ''} ${u?.name || ''} ${u?.short_name || ''} ${u?.city || ''} ${u?.province || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      hasil.push({ ...m, _uni: u });
      if (hasil.length >= 80) break;
    }
    return hasil;
  }, [semuaProdi, uniBySlug, prov, uniSlug, rumpun, cari]);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 4000, background: 'rgba(15, 23, 42, 0.65)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 14,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff', borderRadius: 16, width: '100%', maxWidth: 740,
          maxHeight: '88vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(0,0,0,0.28)',
        }}
      >
        <div style={{
          padding: '14px 18px', borderBottom: '1px solid #e2e8f0',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#f8fafc',
        }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{judul}</div>
            <div style={{ fontSize: 11.5, color: '#64748b' }}>
              Pilih dari {semuaUni.length} PTN &amp; {semuaProdi.length.toLocaleString('id-ID')} Program Studi Nasional
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: '#e2e8f0', border: 'none', borderRadius: 8, padding: 6, cursor: 'pointer', display: 'flex' }}
          >
            <X size={18} color="#334155" />
          </button>
        </div>

        <div style={{ padding: 14, borderBottom: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          <div style={{ gridColumn: '1 / -1', position: 'relative' }}>
            <Search size={15} color="#64748b" style={{ position: 'absolute', left: 10, top: 10 }} />
            <input
              type="text"
              autoFocus
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Ketik nama prodi atau PTN (mis. Kedokteran UGM, Akuntansi UNDIP, Informatika ITS)..."
              style={{
                width: '100%', boxSizing: 'border-box', padding: '8px 10px 8px 34px',
                borderRadius: 9, border: '1.5px solid #cbd5e1', fontSize: 13, outline: 'none',
              }}
            />
          </div>
          <select
            value={prov}
            onChange={(e) => { setProv(e.target.value); setUniSlug('semua'); }}
            style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
          >
            <option value="semua">Semua Provinsi (36)</option>
            {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select
            value={uniSlug}
            onChange={(e) => setUniSlug(e.target.value)}
            style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
          >
            <option value="semua">Semua PTN ({uniFiltered.length})</option>
            {uniFiltered.map((u) => (
              <option key={u.slug} value={u.slug}>{u.short_name ? `${u.short_name} — ${u.name}` : u.name}</option>
            ))}
          </select>
          <select
            value={rumpun}
            onChange={(e) => setRumpun(e.target.value)}
            style={{ padding: '7px 9px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12 }}
          >
            <option value="semua">Semua Rumpun</option>
            <option value="saintek">Saintek</option>
            <option value="soshum">Soshum</option>
          </select>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {prodiFiltered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 32, color: '#94a3b8', fontSize: 13 }}>
              Tidak ditemukan prodi yang cocok. Coba kata kunci lebih singkat.
            </div>
          ) : (
            prodiFiltered.map((m) => {
              const aktif = m.slug === selectedSlug;
              return (
                <div
                  key={m.slug}
                  onClick={() => { onSelect(m.slug); onClose(); }}
                  style={{
                    padding: '10px 12px', borderRadius: 10, cursor: 'pointer',
                    border: aktif ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                    background: aktif ? '#eef2ff' : '#ffffff',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>
                      {m.name} <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>({m.degree_type})</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                      🏛️ <b>{m._uni?.short_name || m._uni?.name}</b> — {m._uni?.name} · {m._uni?.province}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, padding: '2px 7px', borderRadius: 6,
                      background: m.rumpun === 'saintek' ? '#dbeafe' : '#fef3c7',
                      color: m.rumpun === 'saintek' ? '#1d4ed8' : '#b45309',
                    }}>
                      {m.rumpun_label || m.rumpun}
                    </span>
                    <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 3 }}>
                      Kuota {m.capacity || '-'} · {Math.round((m.selectivity || 0) * 1000) / 10}%
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default function SimulasiSnbpTkaPage() {
  const boleh = bolehMasukAreaAdmin();
  const sesiAdmin = ambilSesiAdmin();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 960);

  const semuaUni = useMemo(() => getDaftarPtnAmbis(), []);
  const semuaProdi = useMemo(() => getDaftarProdiAmbis(), []);
  const daftarProvinsi = useMemo(
    () => [...new Set(semuaUni.map((u) => u.province).filter(Boolean))].sort(),
    [semuaUni]
  );

  const [daftarSiswaSma, setDaftarSiswaSma] = useState([]);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [filter, setFilter] = useState(DEFAULT_FILTER);
  const [showMapelRapor, setShowMapelRapor] = useState(true);
  const [pickerSlot, setPickerSlot] = useState(null); // null | 'p1' | 'p2'
  const [tabRekomendasi, setTabRekomendasi] = useState('kompetitif'); // 'kompetitif' | 'aman' | 'vokasi'

  const [narasiStrategi, setNarasiStrategi] = useState('');
  const [sumberNarasi, setSumberNarasi] = useState(''); // '' | 'ai' | 'lokal'
  const [loadingNarasi, setLoadingNarasi] = useState(false);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [riwayatList, setRiwayatList] = useState([]);
  const [showRiwayat, setShowRiwayat] = useState(false);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 960);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Muat daftar siswa SMA (cached 15 menit agar hemat kuota Firestore)
  useEffect(() => {
    if (!boleh) return;
    let aktif = true;
    (async () => {
      try {
        const raw = sessionStorage.getItem(CACHE_SISWA_SMA_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (p && Array.isArray(p.list) && Date.now() - (p.ts || 0) < 15 * 60 * 1000) {
            if (aktif) setDaftarSiswaSma(p.list);
            return;
          }
        }
        const snap = await getDocs(collection(db, 'students'));
        const list = snap.docs
          .map((d) => {
            const x = d.data() || {};
            return {
              id: d.id,
              studentId: x.studentId || d.id,
              nama: x.nama || 'Siswa',
              kelasSekolah: x.kelasSekolah || x.kelas || '',
              jenjang: x.jenjang || '',
              asalSekolah: x.asalSekolah || x.sekolah || '',
              status: x.status || 'aktif',
            };
          })
          .filter((s) => {
            const st = String(s.status || 'aktif').toLowerCase();
            if (st === 'nonaktif' || st === 'diblokir') return false;
            const hay = `${s.jenjang} ${s.kelasSekolah}`.toUpperCase();
            return hay.includes('SMA') || hay.includes('SMK') || hay.includes('MA') || /\b(10|11|12)\b/.test(hay);
          })
          .sort((a, b) => a.nama.localeCompare(b.nama));
        if (aktif) setDaftarSiswaSma(list);
        try {
          sessionStorage.setItem(CACHE_SISWA_SMA_KEY, JSON.stringify({ ts: Date.now(), list }));
        } catch { /* ignore */ }
      } catch { /* silent — tetap bisa input manual siswa walk-in */ }
    })();

    // Muat riwayat simulasi tersimpan (lokal + Firestore)
    try {
      const lokal = JSON.parse(localStorage.getItem(LOCAL_RIWAYAT_KEY) || '[]');
      if (Array.isArray(lokal)) setRiwayatList(lokal);
    } catch { /* ignore */ }
    getDocs(query(collection(db, 'snbp_simulasi_siswa'), orderBy('createdAt', 'desc'), limit(20)))
      .then((snap) => {
        if (!aktif) return;
        const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (remote.length > 0) setRiwayatList(remote);
      })
      .catch(() => { /* fallback lokal sudah termuat */ });

    return () => { aktif = false; };
  }, [boleh]);

  // Jalankan mesin simulasi SNBP + TKA secara real-time (65ms untuk 4.594 prodi)
  const hasil = useMemo(() => {
    return jalankanSimulasiSnbpNasional(form, filter);
  }, [form, filter]);

  const profil = hasil.profil;
  const sudahAdaRapor = profil.rataRapor > 0;

  // Auto-isi narasi fallback bila belum pernah diedit / digenerate
  const narasiAktif = narasiStrategi || (sudahAdaRapor ? buatNarasiStrategiFallback(hasil, form.namaSiswa || 'Siswa') : '');

  const handlePilihSiswaTerdaftar = (docId) => {
    const s = daftarSiswaSma.find((x) => x.id === docId);
    if (!s) {
      setForm((prev) => ({ ...prev, studentDocId: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      studentDocId: s.id,
      namaSiswa: s.nama || prev.namaSiswa,
      kelas: s.kelasSekolah || '12 SMA',
      asalSekolah: s.asalSekolah || prev.asalSekolah,
    }));
  };

  const handleGenerateAnalisisAi = async () => {
    if (!sudahAdaRapor) {
      showToast('⚠️ Masukkan nilai rapor semester 1–5 terlebih dahulu.');
      return;
    }
    setLoadingNarasi(true);
    try {
      const payload = {
        mode: 'snbp_konsultasi',
        snbpPayload: {
          namaSiswa: form.namaSiswa || 'Siswa SMA',
          asalSekolah: form.asalSekolah,
          provinsiSekolah: form.provinsiSekolah,
          akreditasiSekolah: profil.akreditasiObj.label,
          rataRapor: profil.rataRapor,
          trenRapor: profil.trenRapor.label,
          rataTka: profil.rataTkaGabungan,
          kategoriTka: profil.kategoriTkaUtama.label,
          statusValidasiTka: profil.validitasTka.label,
          prestasi: profil.prestasiObj.label,
          pilihan1: hasil.evalP1 ? {
            ptn: hasil.evalP1.uniShort || hasil.evalP1.uniName,
            prodi: hasil.evalP1.major.name,
            peluang: hasil.evalP1.peluang,
            zona: hasil.evalP1.zona.label,
            linearTka: hasil.evalP1.statusLinearTka.label,
            provinsi: hasil.evalP1.uniProvince,
            butuhPortofolio: hasil.evalP1.butuhPortofolio,
          } : null,
          pilihan2: hasil.evalP2 ? {
            ptn: hasil.evalP2.uniShort || hasil.evalP2.uniName,
            prodi: hasil.evalP2.major.name,
            peluang: hasil.evalP2.peluang,
            zona: hasil.evalP2.zona.label,
            linearTka: hasil.evalP2.statusLinearTka.label,
            provinsi: hasil.evalP2.uniProvince,
            butuhPortofolio: hasil.evalP2.butuhPortofolio,
          } : null,
          cekProvinsi: hasil.cekProvinsi?.peringatan || '',
          rekomendasiKompetitif: hasil.rekomendasi.zonaKompetitif.slice(0, 3).map((e) => ({
            ptn: e.uniShort || e.uniName, prodi: e.major.name, peluang: e.peluang, zona: e.zona.label,
            linearTka: e.statusLinearTka.label, provinsi: e.uniProvince,
          })),
          rekomendasiAman: hasil.rekomendasi.zonaAman.slice(0, 3).map((e) => ({
            ptn: e.uniShort || e.uniName, prodi: e.major.name, peluang: e.peluang, zona: e.zona.label,
            linearTka: e.statusLinearTka.label, provinsi: e.uniProvince,
          })),
        },
      };

      const resp = await fetch('/api/generateStudentNarrative', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.success && data.narrative) {
        setNarasiStrategi(data.narrative);
        setSumberNarasi('ai');
        showToast('✨ Analisis Strategi Astro Gemilang berhasil disusun!');
      } else {
        setNarasiStrategi(buatNarasiStrategiFallback(hasil, form.namaSiswa || 'Siswa'));
        setSumberNarasi('lokal');
        showToast('ℹ️ Menggunakan ringkasan strategi otomatis lokal.');
      }
    } catch {
      setNarasiStrategi(buatNarasiStrategiFallback(hasil, form.namaSiswa || 'Siswa'));
      setSumberNarasi('lokal');
      showToast('ℹ️ Koneksi AI sibuk — ringkasan strategi lokal diterapkan.');
    } finally {
      setLoadingNarasi(false);
    }
  };

  const handleSimpanRiwayat = async () => {
    if (!sudahAdaRapor) {
      showToast('⚠️ Isi nilai rapor terlebih dahulu sebelum menyimpan.');
      return;
    }
    setSaving(true);
    const rekaman = {
      studentDocId: form.studentDocId || null,
      namaSiswa: form.namaSiswa.trim() || 'Siswa Konsultasi SMA',
      kelas: form.kelas || '12 SMA',
      asalSekolah: form.asalSekolah || '',
      provinsiSekolah: form.provinsiSekolah || '',
      rataRapor: profil.rataRapor,
      rataTka: profil.rataTkaGabungan,
      validitasTka: profil.validitasTka.label,
      pilihan1Label: hasil.evalP1 ? `${hasil.evalP1.major.name} — ${hasil.evalP1.uniShort || hasil.evalP1.uniName} (${hasil.evalP1.peluang}%)` : '-',
      pilihan2Label: hasil.evalP2 ? `${hasil.evalP2.major.name} — ${hasil.evalP2.uniShort || hasil.evalP2.uniName} (${hasil.evalP2.peluang}%)` : '-',
      formSnapshot: form,
      narasiStrategi: narasiAktif,
      konselor: sesiAdmin?.nama || 'Admin Gemilang',
      tanggalSimpan: new Date().toISOString(),
    };

    try {
      const docRef = await addDoc(collection(db, 'snbp_simulasi_siswa'), {
        ...rekaman,
        createdAt: serverTimestamp(),
      });
      const itemBaru = { id: docRef.id, ...rekaman };
      const nextList = [itemBaru, ...riwayatList].slice(0, 25);
      setRiwayatList(nextList);
      try { localStorage.setItem(LOCAL_RIWAYAT_KEY, JSON.stringify(nextList)); } catch { /* ignore */ }
      showToast('✅ Hasil simulasi SNBP + TKA tersimpan!');
    } catch {
      const itemBaru = { id: `lokal_${Date.now()}`, ...rekaman };
      const nextList = [itemBaru, ...riwayatList].slice(0, 25);
      setRiwayatList(nextList);
      try { localStorage.setItem(LOCAL_RIWAYAT_KEY, JSON.stringify(nextList)); } catch { /* ignore */ }
      showToast('✅ Disimpan di perangkat (riwayat lokal) — siap cetak PDF.');
    } finally {
      setSaving(false);
    }
  };

  const handleMuatRiwayat = (item) => {
    if (item?.formSnapshot) {
      setForm({ ...DEFAULT_FORM, ...item.formSnapshot });
      setNarasiStrategi(item.narasiStrategi || '');
      setShowRiwayat(false);
      showToast(`📂 Memuat simulasi ${item.namaSiswa}`);
    }
  };

  const handleCetakPdf = () => {
    if (!sudahAdaRapor) {
      showToast('⚠️ Isi nilai rapor terlebih dahulu untuk mencetak PDF.');
      return;
    }
    cetakHasilSimulasiSnbp({
      namaSiswa: form.namaSiswa.trim() || 'Siswa SMA',
      asalSekolah: form.asalSekolah || '-',
      kelas: form.kelas || '12 SMA',
      hasil,
      narasiStrategi: narasiAktif,
      namaKonselor: sesiAdmin?.nama || 'Admin Konsultasi Bimbel Gemilang',
    });
  };

  if (!boleh) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <ShieldAlert size={36} color="#dc2626" />
        <h3>Sesi Admin Tidak Terbaca</h3>
        <p style={{ color: '#64748b' }}>Silakan login ulang di portal admin.</p>
      </div>
    );
  }

  const listRekomAktif =
    tabRekomendasi === 'kompetitif' ? hasil.rekomendasi.zonaKompetitif :
    tabRekomendasi === 'aman' ? hasil.rekomendasi.zonaAman :
    hasil.rekomendasi.zonaVokasi;

  const renderKartuEvaluasiTarget = (label, ev, slotKey) => {
    if (!ev) return null;
    return (
      <div style={{
        background: '#ffffff', borderRadius: 14, padding: 14,
        border: `1.5px solid ${ev.zona.border}`, borderLeft: `5px solid ${ev.zona.warna}`,
        marginBottom: 10, boxShadow: '0 2px 10px rgba(15,23,42,0.04)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 210 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10.5, fontWeight: 800, color: '#4f46e5', textTransform: 'uppercase' }}>{label}</span>
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 6,
                background: ev.major.rumpun === 'saintek' ? '#dbeafe' : '#fef3c7',
                color: ev.major.rumpun === 'saintek' ? '#1d4ed8' : '#b45309',
              }}>
                {ev.major.rumpun_label || ev.major.rumpun}
              </span>
              {ev.butuhPortofolio && (
                <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 7px', borderRadius: 6, background: '#fce7f3', color: '#be185d' }}>
                  🎨 Wajib Portofolio
                </span>
              )}
              {ev.satuProvinsi && (
                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 6, background: '#ecfdf5', color: '#047857' }}>
                  📍 1 Provinsi Sekolah
                </span>
              )}
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
              {ev.major.name} <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>({ev.major.degree_type})</span>
            </div>
            <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
              🏛️ <b>{ev.uniName}</b> ({ev.uniShort}) · {ev.uniProvince} · Akreditasi Prodi: <b>{ev.major.accreditation || '-'}</b>
            </div>
          </div>

          <div style={{
            textAlign: 'center', padding: '8px 14px', borderRadius: 12, minWidth: 135,
            background: ev.zona.bg, color: ev.zona.warna, border: `1px solid ${ev.zona.border}`,
          }}>
            <div style={{ fontSize: 24, fontWeight: 900, lineHeight: 1.05 }}>{ev.peluang}%</div>
            <div style={{ fontSize: 10.5, fontWeight: 800, marginTop: 3 }}>{ev.zona.label}</div>
          </div>
        </div>

        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8,
          marginTop: 10, paddingTop: 10, borderTop: '1px dashed #e2e8f0', fontSize: 11.5, color: '#334155',
        }}>
          <div>
            <span style={{ color: '#64748b' }}>Mapel Pendukung (102/M/2025):</span><br />
            <b>{ev.mapelPendukungLabels.join(' & ')}</b>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Linearitas TKA Pilihan:</span><br />
            <b style={{ color: ev.statusLinearTka.warna }}>{ev.statusLinearTka.label}</b>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Daya Tampung &amp; Keketatan:</span><br />
            <b>{ev.major.capacity || '-'} kursi · {ev.keketatanPersen}%</b> ({ev.levelKetat})
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Indeks Siswa vs Ambang Prodi:</span><br />
            <b>{ev.indeksSiswa}</b> vs <b>{ev.ambangSnbp}</b> ({ev.gapIndeks >= 0 ? `+${ev.gapIndeks}` : ev.gapIndeks})
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
          <button
            type="button"
            onClick={() => setPickerSlot(slotKey)}
            style={S.btnGhostSm}
          >
            🔄 Ganti {label}
          </button>
          <button
            type="button"
            onClick={() => setForm((prev) => ({ ...prev, [slotKey === 'p1' ? 'targetPilihan1' : 'targetPilihan2']: '' }))}
            style={{ ...S.btnGhostSm, color: '#dc2626', borderColor: '#fecaca' }}
          >
            ✕ Hapus
          </button>
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc' }}>
      <SidebarAdmin />
      <div style={{
        marginLeft: isMobile ? 0 : 236,
        width: isMobile ? '100%' : 'calc(100% - 236px)',
        padding: isMobile ? '14px 12px 40px' : '22px 26px 48px',
        boxSizing: 'border-box',
        minWidth: 0,
      }}>
        {toast && (
          <div style={{
            position: 'fixed', top: 18, right: 18, zIndex: 5000,
            background: '#0f172a', color: '#fff', padding: '11px 18px', borderRadius: 12,
            fontSize: 13, fontWeight: 700, boxShadow: '0 10px 28px rgba(0,0,0,0.22)',
          }}>
            {toast}
          </div>
        )}

        {/* HEADER */}
        <div style={{
          background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #0f766e 100%)',
          borderRadius: 18, padding: isMobile ? 16 : '20px 24px', color: '#fff', marginBottom: 18,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14,
          boxShadow: '0 10px 28px rgba(30, 27, 75, 0.18)',
        }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.16)', padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
              <GraduationCap size={14} /> PENDAMPINGAN SMA · SNBP 2027 + TKA (RILIS RESMI SNPMB 15 DES 2026)
            </div>
            <h1 style={{ margin: 0, fontSize: isMobile ? 19 : 23, fontWeight: 900 }}>
              Simulasi &amp; Konsultasi SNBP 2027 + TKA Otomatis
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#e0e7ff', maxWidth: 720 }}>
              Terhubung ke <b>{semuaUni.length} PTN &amp; {semuaProdi.length.toLocaleString('id-ID')} Program Studi Nasional</b>. Diperbarui sesuai <b>Konferensi Pers SNPMB 2027 (15 Des 2026)</b>: kuota akreditasi A 40% · B 30% · C 20% (+5% e-Rapor), wajib nilai lengkap TKA Kemendikdasmen, &amp; aturan larangan lintas jalur bila lulus SNBP.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setShowRiwayat((v) => !v)} style={S.btnHeaderGlass}>
              <History size={15} /> Riwayat ({riwayatList.length})
            </button>
            <button type="button" onClick={handleSimpanRiwayat} disabled={saving || !sudahAdaRapor} style={S.btnHeaderGlass}>
              <Save size={15} /> {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
            <button type="button" onClick={handleCetakPdf} disabled={!sudahAdaRapor} style={{ ...S.btnHeaderGlass, background: '#10b981', borderColor: '#34d399' }}>
              <Printer size={15} /> Cetak PDF
            </button>
            <button
              type="button"
              onClick={() => {
                setForm(DEFAULT_FORM);
                setFilter(DEFAULT_FILTER);
                setNarasiStrategi('');
                setSumberNarasi('');
              }}
              style={S.btnHeaderGlass}
              title="Kosongkan formulir untuk konsultasi siswa berikutnya"
            >
              <RotateCcw size={15} /> Reset
            </button>
          </div>
        </div>

        {/* DRAWER RIWAYAT SIMULASI */}
        {showRiwayat && (
          <div style={{ ...S.card, marginBottom: 16, border: '1.5px solid #c7d2fe', background: '#f5f3ff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontSize: 13.5, color: '#3730a3' }}>📂 Riwayat Konsultasi SNBP Tersimpan ({riwayatList.length})</strong>
              <button type="button" onClick={() => setShowRiwayat(false)} style={S.btnGhostSm}>Tutup</button>
            </div>
            {riwayatList.length === 0 ? (
              <div style={{ fontSize: 12, color: '#64748b' }}>Belum ada riwayat simulasi tersimpan.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8 }}>
                {riwayatList.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => handleMuatRiwayat(r)}
                    style={{
                      background: '#fff', border: '1px solid #ddd6fe', borderRadius: 10,
                      padding: '10px 12px', cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{r.namaSiswa}</div>
                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      Rapor <b>{r.rataRapor}</b> · TKA <b>{r.rataTka ?? '-'}</b> · {r.provinsiSekolah || '-'}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#4f46e5', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      P1: {r.pilihan1Label || '-'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* MAIN 2-COLUMN WORKSPACE */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'minmax(380px, 440px) minmax(0, 1fr)',
          gap: 18,
          alignItems: 'start',
        }}>
          {/* ======================================================
              KOLOM KIRI: FORM INPUT KONSULTASI ADMIN
              ====================================================== */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* 1. IDENTITAS SISWA & SEKOLAH */}
            <div style={S.card}>
              <div style={S.cardTitle}><Building2 size={16} color="#4f46e5" /> 1. Profil Siswa &amp; Sekolah Asal</div>

              {daftarSiswaSma.length > 0 && (
                <div style={{ marginBottom: 10 }}>
                  <label style={S.label}>Ambil dari Siswa SMA Bimbel (Opsional)</label>
                  <select
                    value={form.studentDocId}
                    onChange={(e) => handlePilihSiswaTerdaftar(e.target.value)}
                    style={S.select}
                  >
                    <option value="">-- Siswa Tamu / Ketik Manual di Bawah --</option>
                    {daftarSiswaSma.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama} ({s.kelasSekolah || s.jenjang})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8, marginBottom: 8 }}>
                <div>
                  <label style={S.label}>Nama Siswa</label>
                  <input
                    type="text"
                    value={form.namaSiswa}
                    onChange={(e) => setForm({ ...form, namaSiswa: e.target.value })}
                    placeholder="Contoh: Alya Putri"
                    style={S.input}
                  />
                </div>
                <div>
                  <label style={S.label}>Kelas</label>
                  <select value={form.kelas} onChange={(e) => setForm({ ...form, kelas: e.target.value })} style={S.select}>
                    <option value="12 SMA">12 SMA</option>
                    <option value="11 SMA">11 SMA</option>
                    <option value="10 SMA">10 SMA</option>
                    <option value="12 SMK">12 SMK</option>
                    <option value="12 MA">12 MA</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                <div>
                  <label style={S.label}>Asal Sekolah</label>
                  <input
                    type="text"
                    value={form.asalSekolah}
                    onChange={(e) => setForm({ ...form, asalSekolah: e.target.value })}
                    placeholder="Mis. SMAN 1 Yogyakarta"
                    style={S.input}
                  />
                </div>
                <div>
                  <label style={S.label}>Provinsi Sekolah (Aturan SNPMB)</label>
                  <select
                    value={form.provinsiSekolah}
                    onChange={(e) => setForm({ ...form, provinsiSekolah: e.target.value })}
                    style={S.select}
                  >
                    {daftarProvinsi.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={S.label}>Akreditasi Sekolah</label>
                  <select
                    value={form.akreditasiSekolah}
                    onChange={(e) => setForm({ ...form, akreditasiSekolah: e.target.value })}
                    style={S.select}
                  >
                    {AKREDITASI_SEKOLAH.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                  </select>
                </div>
                <div>
                  <label style={S.label}>Rekam Jejak Alumni PTN</label>
                  <select
                    value={form.rekamJejakAlumni}
                    onChange={(e) => setForm({ ...form, rekamJejakAlumni: e.target.value })}
                    style={S.select}
                  >
                    {REKAM_JEJAK_ALUMNI.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* 2. NILAI RAPOR SEMESTER 1-5 */}
            <div style={S.card}>
              <div style={S.cardTitle}><BookOpen size={16} color="#0284c7" /> 2. Nilai Rapor Sem 1–5 (Bobot ≥ 50%)</div>
              <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 8 }}>
                Masukkan rata-rata seluruh mapel per semester untuk menghitung tren kenaikan, atau isi langsung rata-rata totalnya.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginBottom: 10 }}>
                {['sem1', 'sem2', 'sem3', 'sem4', 'sem5'].map((k, idx) => (
                  <div key={k}>
                    <label style={{ ...S.label, textAlign: 'center', display: 'block' }}>Sem {idx + 1}</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={form[k]}
                      onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                      placeholder="88.5"
                      style={{ ...S.input, textAlign: 'center', padding: '7px 4px', fontWeight: 700 }}
                    />
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#f8fafc', padding: '8px 10px', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ ...S.label, marginBottom: 2 }}>Atau Rata-rata Rapor Langsung (bila rekap saja)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    disabled={profil.semValid.length > 0}
                    value={profil.semValid.length > 0 ? profil.rataRapor : form.rataRaporLangsung}
                    onChange={(e) => setForm({ ...form, rataRaporLangsung: e.target.value })}
                    placeholder="Contoh: 89.4"
                    style={{ ...S.input, fontWeight: 800, background: profil.semValid.length > 0 ? '#eef2ff' : '#fff' }}
                  />
                </div>
                <div style={{ textAlign: 'right', minWidth: 110 }}>
                  <div style={{ fontSize: 10, color: '#64748b', fontWeight: 700 }}>TREN RAPOR</div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: profil.trenRapor.bonus >= 0.5 ? '#047857' : profil.trenRapor.bonus < 0 ? '#dc2626' : '#334155' }}>
                    {profil.trenRapor.label}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. NILAI TKA (VALIDATOR RESMI SNBP 2027) */}
            <div style={{ ...S.card, borderColor: '#99f6e4', background: '#f0fdfa' }}>
              <div style={S.cardTitle}><Sparkles size={16} color="#0d9488" /> 3. Nilai TKA Wajib &amp; Pilihan (Syarat Mutlak SNBP 2027)</div>
              <div style={{ fontSize: 11.5, color: '#115e59', marginBottom: 10, lineHeight: 1.45 }}>
                Sesuai rilis resmi SNPMB 2027 (15 Des 2026), peserta <b>wajib memiliki nilai lengkap TKA Kemendikdasmen</b>. Bisa input <b>skala 0–100</b> maupun <b>200–800</b> (Istimewa ≥ 725).
              </div>

              <div style={{ fontSize: 11, fontWeight: 800, color: '#0f766e', marginBottom: 6 }}>TKA WAJIB (3 MAPEL)</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
                <div>
                  <label style={S.label}>B. Indonesia</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.tkaBindo}
                    onChange={(e) => setForm({ ...form, tkaBindo: e.target.value })}
                    placeholder="82 / 710"
                    style={{ ...S.input, fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={S.label}>MTK Wajib</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.tkaMtkWajib}
                    onChange={(e) => setForm({ ...form, tkaMtkWajib: e.target.value })}
                    placeholder="78 / 680"
                    style={{ ...S.input, fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={S.label}>B. Inggris</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.tkaBing}
                    onChange={(e) => setForm({ ...form, tkaBing: e.target.value })}
                    placeholder="85 / 740"
                    style={{ ...S.input, fontWeight: 700 }}
                  />
                </div>
              </div>

              <div style={{ fontSize: 11, fontWeight: 800, color: '#0f766e', marginBottom: 6 }}>TKA PILIHAN (2 MAPEL PEMINATAN PRODI)</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 95px', gap: 8, marginBottom: 8 }}>
                <select
                  value={form.tkaPilihan1Mapel}
                  onChange={(e) => setForm({ ...form, tkaPilihan1Mapel: e.target.value })}
                  style={S.select}
                >
                  <option value="">-- Pilih Mapel TKA Pilihan 1 --</option>
                  {DAFTAR_MAPEL_PENDUKUNG.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
                <input
                  type="number"
                  step="0.1"
                  value={form.tkaPilihan1Nilai}
                  onChange={(e) => setForm({ ...form, tkaPilihan1Nilai: e.target.value })}
                  placeholder="Nilai"
                  style={{ ...S.input, fontWeight: 700 }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 95px', gap: 8 }}>
                <select
                  value={form.tkaPilihan2Mapel}
                  onChange={(e) => setForm({ ...form, tkaPilihan2Mapel: e.target.value })}
                  style={S.select}
                >
                  <option value="">-- Pilih Mapel TKA Pilihan 2 --</option>
                  {DAFTAR_MAPEL_PENDUKUNG.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
                <input
                  type="number"
                  step="0.1"
                  value={form.tkaPilihan2Nilai}
                  onChange={(e) => setForm({ ...form, tkaPilihan2Nilai: e.target.value })}
                  placeholder="Nilai"
                  style={{ ...S.input, fontWeight: 700 }}
                />
              </div>
            </div>

            {/* 4. MAPEL PENDUKUNG RAPOR & PRESTASI */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div style={{ ...S.cardTitle, marginBottom: 0 }}>
                  <Award size={16} color="#d97706" /> 4. Mapel Pendukung Rapor &amp; Prestasi
                </div>
                <button type="button" onClick={() => setShowMapelRapor((v) => !v)} style={S.btnGhostSm}>
                  {showMapelRapor ? <><ChevronUp size={13} /> Sembunyikan</> : <><ChevronDown size={13} /> Isi Mapel</>}
                </button>
              </div>

              <div style={{ marginBottom: 10 }}>
                <label style={S.label}>Sertifikat Prestasi Terbaik (Opsional)</label>
                <select
                  value={form.prestasi}
                  onChange={(e) => setForm({ ...form, prestasi: e.target.value })}
                  style={S.select}
                >
                  {TINGKAT_PRESTASI.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </div>

              {showMapelRapor && (
                <div>
                  <div style={{ fontSize: 11, color: '#64748b', marginBottom: 8 }}>
                    Isi rata-rata rapor (Sem 1–5) pada mapel pendukung yang kuat/diambil siswa (boleh kosongkan yang tidak diambil):
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {DAFTAR_MAPEL_PENDUKUNG.slice(0, 12).map((m) => (
                      <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 11, color: '#334155', flex: 1, fontWeight: 600 }}>
                          {m.label.replace(' Tingkat Lanjut', ' Lanjut').replace(' (Tingkat Lanjut)', '')}
                        </span>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={form.mapelRapor[m.id] ?? ''}
                          onChange={(e) => setForm({
                            ...form,
                            mapelRapor: { ...form.mapelRapor, [m.id]: e.target.value },
                          })}
                          placeholder="-"
                          style={{ width: 64, padding: '5px 6px', borderRadius: 7, border: '1px solid #cbd5e1', fontSize: 12, textAlign: 'center', fontWeight: 700 }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 5. TARGET PTN & JURUSAN SISWA (OPSIONAL) */}
            <div style={S.card}>
              <div style={S.cardTitle}><Target size={16} color="#e11d48" /> 5. Target Kampus &amp; Jurusan Siswa (Opsional)</div>
              <div style={{ fontSize: 11.5, color: '#64748b', marginBottom: 10 }}>
                Jika siswa sudah membawa incaran kampus/prodi tertentu, pilih di sini untuk langsung menguji peluangnya.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setPickerSlot('p1')}
                  style={{
                    width: '100%', padding: '10px 12px', borderRadius: 10, textAlign: 'left', cursor: 'pointer',
                    border: hasil.evalP1 ? '1.5px solid #4f46e5' : '1.5px dashed #94a3b8',
                    background: hasil.evalP1 ? '#eef2ff' : '#f8fafc',
                  }}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: '#4f46e5' }}>PILIHAN 1 (TARGET UTAMA)</div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                    {hasil.evalP1 ? `${hasil.evalP1.major.name} — ${hasil.evalP1.uniShort || hasil.evalP1.uniName}` : '🔍 Klik untuk cari dari 173 PTN & 4.594 Prodi...'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPickerSlot('p2')}
                  style={{
                    width: '100%', padding: '10px 12px', borderRadius: 10, textAlign: 'left', cursor: 'pointer',
                    border: hasil.evalP2 ? '1.5px solid #0d9488' : '1.5px dashed #94a3b8',
                    background: hasil.evalP2 ? '#f0fdfa' : '#f8fafc',
                  }}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: '#0f766e' }}>PILIHAN 2 (TARGET PENDAMPING)</div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                    {hasil.evalP2 ? `${hasil.evalP2.major.name} — ${hasil.evalP2.uniShort || hasil.evalP2.uniName}` : '🔍 Klik untuk pilih target Pilihan 2 (opsional)...'}
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* ======================================================
              KOLOM KANAN: HASIL SIMULASI, VALIDASI TKA & REKOMENDASI
              ====================================================== */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            {/* KPI SUMMARY CARDS */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <div style={S.kpiCard}>
                <div style={S.kpiLabel}>RATA-RATA RAPOR</div>
                <div style={S.kpiVal}>{sudahAdaRapor ? profil.rataRapor : '—'}</div>
                <div style={{ fontSize: 11, color: '#475569' }}>Tren: {profil.trenRapor.label}</div>
              </div>
              <div style={S.kpiCard}>
                <div style={S.kpiLabel}>SKOR TKA (VALIDATOR)</div>
                <div style={{ ...S.kpiVal, color: profil.kategoriTkaUtama.warna }}>
                  {profil.rataTkaGabungan !== null ? `${profil.rataTkaGabungan}` : '—'}
                </div>
                <span style={{
                  display: 'inline-block', fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 20,
                  background: profil.kategoriTkaUtama.bg, color: profil.kategoriTkaUtama.warna,
                }}>
                  {profil.kategoriTkaUtama.label}
                </span>
              </div>
              <div style={S.kpiCard}>
                <div style={S.kpiLabel}>RUMPUN &amp; KUOTA</div>
                <div style={{ ...S.kpiVal, fontSize: 16, textTransform: 'capitalize' }}>
                  {profil.rumpunDominan} · Akred. {profil.akreditasiObj.id}
                </div>
                <div style={{ fontSize: 11, color: '#475569' }}>Kuota sekolah {profil.akreditasiObj.kuota} (+5% e-Rapor)</div>
              </div>
              <div style={S.kpiCard}>
                <div style={S.kpiLabel}>CAKUPAN DATABASE</div>
                <div style={{ ...S.kpiVal, fontSize: 16, color: '#4f46e5' }}>
                  {hasil.totalProdiDipindai.toLocaleString('id-ID')} Prodi
                </div>
                <div style={{ fontSize: 11, color: '#475569' }}>dari {hasil.totalPtnNasional} PTN Nasional</div>
              </div>
            </div>

            {/* BANNER VALIDASI RAPOR <-> TKA */}
            <div style={{
              background: profil.validitasTka.bg,
              color: profil.validitasTka.warna,
              border: `1.5px solid ${profil.validitasTka.warna}44`,
              borderRadius: 14, padding: '12px 16px',
              display: 'flex', alignItems: 'flex-start', gap: 10,
            }}>
              {profil.validitasTka.status === 'waspada_inflasi'
                ? <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                : <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: 2 }} />}
              <div>
                <div style={{ fontSize: 13, fontWeight: 800 }}>
                  Validasi Rapor &harr; TKA: {profil.validitasTka.label}
                </div>
                <div style={{ fontSize: 12, marginTop: 2, lineHeight: 1.5 }}>
                  {profil.validitasTka.catatan}
                </div>
              </div>
            </div>

            {/* EVALUASI TARGET PILIHAN 1 & 2 */}
            {(hasil.evalP1 || hasil.evalP2) && (
              <div style={S.card}>
                <div style={S.cardTitle}><Target size={16} color="#e11d48" /> Analisis Target PTN &amp; Jurusan Siswa</div>
                {renderKartuEvaluasiTarget('Pilihan 1', hasil.evalP1, 'p1')}
                {renderKartuEvaluasiTarget('Pilihan 2', hasil.evalP2, 'p2')}

                {hasil.cekProvinsi?.peringatan && (
                  <div style={{
                    padding: '10px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700,
                    background: hasil.cekProvinsi.valid ? '#ecfdf5' : '#fef2f2',
                    color: hasil.cekProvinsi.valid ? '#047857' : '#b91c1c',
                    border: `1px solid ${hasil.cekProvinsi.valid ? '#6ee7b7' : '#fca5a5'}`,
                    marginTop: 6,
                  }}>
                    {hasil.cekProvinsi.valid ? '✅ ' : '⛔ '}
                    {hasil.cekProvinsi.peringatan}
                  </div>
                )}

                <div style={{
                  padding: '9px 12px', borderRadius: 10, fontSize: 11.5, fontWeight: 600,
                  background: '#fffbeb', color: '#92400e', border: '1px solid #fde68a', marginTop: 8, lineHeight: 1.5,
                }}>
                  ⚠️ <b>Aturan Komitmen SNBP 2027:</b> Siswa yang dinyatakan <b>LULUS SNBP 2027 tidak dapat mendaftar UTBK-SNBT 2027 maupun Seleksi Mandiri di PTN mana pun</b>. Pastikan Pilihan 1 &amp; Pilihan 2 benar-benar jurusan yang siap diambil!
                </div>

                {hasil.rekomendasi.alternatifTarget1.length > 0 && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#b45309', marginBottom: 8 }}>
                      💡 Pilihan 1 tergolong ketat — Alternatif Prodi Sejenis dengan Peluang Lebih Tinggi:
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
                      {hasil.rekomendasi.alternatifTarget1.map((alt) => (
                        <div key={alt.major.slug} style={{
                          border: '1px solid #fde68a', background: '#fffbeb', borderRadius: 10, padding: '9px 11px',
                          display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6,
                        }}>
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#0f172a' }}>{alt.major.name}</div>
                            <div style={{ fontSize: 11, color: '#475569' }}>
                              {alt.uniShort || alt.uniName} · {alt.uniProvince}
                            </div>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 12.5, fontWeight: 900, color: alt.zona.warna }}>{alt.peluang}%</span>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button type="button" onClick={() => setForm((p) => ({ ...p, targetPilihan1: alt.major.slug }))} style={S.btnMini}>Set P1</button>
                              <button type="button" onClick={() => setForm((p) => ({ ...p, targetPilihan2: alt.major.slug }))} style={S.btnMini}>Set P2</button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ANALISIS STRATEGI OTOMATIS ASTRO GEMILANG */}
            <div style={{ ...S.card, border: '1.5px solid #c7d2fe', background: 'linear-gradient(180deg, #ffffff 0%, #f5f3ff 100%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div>
                  <div style={{ ...S.cardTitle, marginBottom: 2 }}>
                    <Sparkles size={16} color="#4f46e5" /> Analisis Strategi Otomatis Astro Gemilang
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {sumberNarasi === 'ai'
                      ? 'Disusun oleh Astro Gemilang dari angka simulasi terverifikasi (dapat diedit sebelum dicetak PDF).'
                      : 'Ringkasan strategi otomatis (klik tombol di samping untuk analisis mendalam Astro Gemilang).'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateAnalisisAi}
                  disabled={loadingNarasi || !sudahAdaRapor}
                  style={{
                    background: sudahAdaRapor ? 'linear-gradient(135deg, #4f46e5, #0d9488)' : '#cbd5e1',
                    color: '#fff', border: 'none', borderRadius: 10, padding: '8px 14px',
                    fontSize: 12, fontWeight: 800, cursor: sudahAdaRapor ? 'pointer' : 'not-allowed',
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                  }}
                >
                  <Sparkles size={14} /> {loadingNarasi ? 'Menganalisis...' : 'Susun Strategi Astro Gemilang'}
                </button>
              </div>

              {sudahAdaRapor ? (
                <textarea
                  rows={6}
                  value={narasiAktif}
                  onChange={(e) => setNarasiStrategi(e.target.value)}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: 10,
                    border: '1px solid #c7d2fe', background: '#ffffff', fontSize: 12.5,
                    lineHeight: 1.6, color: '#1e293b', fontFamily: 'inherit', resize: 'vertical',
                  }}
                />
              ) : (
                <div style={{ padding: 18, textAlign: 'center', color: '#64748b', fontSize: 12.5, background: '#fff', borderRadius: 10, border: '1px dashed #cbd5e1' }}>
                  Masukkan <b>Nilai Rapor Semester 1–5</b> dan <b>Nilai TKA</b> di panel kiri — hasil simulasi &amp; rekomendasi dari 4.594 prodi nasional akan langsung keluar otomatis.
                </div>
              )}
            </div>

            {/* REKOMENDASI OTOMATIS 173 PTN & 4.594 PRODI */}
            <div style={S.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div style={{ ...S.cardTitle, marginBottom: 0 }}>
                  <Compass size={16} color="#0d9488" /> Rekomendasi Otomatis PTN &amp; Jurusan Nasional
                </div>
                <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
                  <Filter size={12} style={{ verticalAlign: 'middle' }} /> Saring dari 4.594 prodi
                </span>
              </div>

              {/* BAR FILTER */}
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8,
                background: '#f8fafc', padding: 10, borderRadius: 10, border: '1px solid #e2e8f0', marginBottom: 12,
              }}>
                <input
                  type="text"
                  value={filter.kataKunciMinat}
                  onChange={(e) => setFilter({ ...filter, kataKunciMinat: e.target.value })}
                  placeholder="🔍 Minat (mis. Kedokteran, Teknik, Hukum)..."
                  style={{ ...S.input, gridColumn: isMobile ? '1 / -1' : 'span 2' }}
                />
                <select
                  value={filter.provinsi}
                  onChange={(e) => setFilter({ ...filter, provinsi: e.target.value })}
                  style={S.select}
                >
                  <option value="semua">Semua Provinsi (36)</option>
                  {form.provinsiSekolah && (
                    <option value={form.provinsiSekolah}>📍 Provinsi Sekolah ({form.provinsiSekolah})</option>
                  )}
                  {daftarProvinsi.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <select
                  value={filter.rumpun}
                  onChange={(e) => setFilter({ ...filter, rumpun: e.target.value })}
                  style={S.select}
                >
                  <option value="otomatis">Rumpun Otomatis ({profil.rumpunDominan})</option>
                  <option value="semua">Semua Rumpun</option>
                  <option value="saintek">Saintek</option>
                  <option value="soshum">Soshum</option>
                </select>
                <select
                  value={filter.jenjang}
                  onChange={(e) => setFilter({ ...filter, jenjang: e.target.value })}
                  style={S.select}
                >
                  <option value="semua">Semua Jenjang</option>
                  <option value="s1">Sarjana (S1)</option>
                  <option value="vokasi">Vokasi (D3 / D4)</option>
                </select>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={filter.hanyaLinearTka}
                    onChange={(e) => setFilter({ ...filter, hanyaLinearTka: e.target.checked })}
                  />
                  Hanya Linear TKA
                </label>
              </div>

              {/* TAB 3 TIER REKOMENDASI */}
              <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                {[
                  { id: 'kompetitif', label: `🎯 Impian Kompetitif (${hasil.rekomendasi.zonaKompetitif.length})`, desc: 'Cocok Pilihan 1' },
                  { id: 'aman', label: `✅ Zona Kuat / Aman (${hasil.rekomendasi.zonaAman.length})`, desc: 'Cocok Pilihan 2' },
                  { id: 'vokasi', label: `🛠️ Vokasi D4/D3 (${hasil.rekomendasi.zonaVokasi.length})`, desc: 'Alternatif Terapan' },
                ].map((t) => {
                  const aktif = tabRekomendasi === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTabRekomendasi(t.id)}
                      style={{
                        flex: 1, minWidth: 150, padding: '9px 12px', borderRadius: 10, cursor: 'pointer',
                        border: aktif ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                        background: aktif ? '#eef2ff' : '#ffffff',
                        color: aktif ? '#3730a3' : '#475569',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 800 }}>{t.label}</div>
                      <div style={{ fontSize: 10.5, opacity: 0.8 }}>{t.desc}</div>
                    </button>
                  );
                })}
              </div>

              {!sudahAdaRapor ? (
                <div style={{ textAlign: 'center', padding: 28, color: '#94a3b8', fontSize: 12.5 }}>
                  Belum ada nilai rapor — masukkan nilai rapor siswa untuk memunculkan daftar rekomendasi prodi.
                </div>
              ) : listRekomAktif.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 28, color: '#94a3b8', fontSize: 12.5 }}>
                  Tidak ada prodi pada zona ini dengan filter saat ini. Coba ubah filter Provinsi, Rumpun, atau kata kunci minat.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {listRekomAktif.map((ev, idx) => (
                    <div
                      key={ev.major.slug}
                      style={{
                        border: '1px solid #e2e8f0', borderRadius: 12, padding: '11px 13px',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                        background: '#ffffff',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b' }}>#{idx + 1}</span>
                          <span style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>{ev.major.name}</span>
                          <span style={{ fontSize: 10.5, color: '#64748b', fontWeight: 600 }}>({ev.major.degree_type})</span>
                          {ev.satuProvinsi && (
                            <span style={{ fontSize: 9.5, fontWeight: 800, background: '#ecfdf5', color: '#047857', padding: '1px 6px', borderRadius: 5 }}>
                              1 Provinsi
                            </span>
                          )}
                          {ev.butuhPortofolio && (
                            <span style={{ fontSize: 9.5, fontWeight: 800, background: '#fce7f3', color: '#be185d', padding: '1px 6px', borderRadius: 5 }}>
                              Portofolio
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                          🏛️ <b>{ev.uniShort || ev.uniName}</b> — {ev.uniName} · {ev.uniProvince} · Akred. {ev.major.accreditation || '-'}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 3, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <span>📘 Mapel: <b>{ev.mapelPendukungLabels.join(' & ')}</b></span>
                          <span style={{ color: ev.statusLinearTka.warna, fontWeight: 700 }}>• {ev.statusLinearTka.label}</span>
                          <span>• Kursi {ev.major.capacity || '-'} ({ev.keketatanPersen}%)</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                        <div style={{
                          textAlign: 'center', padding: '5px 10px', borderRadius: 10, minWidth: 74,
                          background: ev.zona.bg, color: ev.zona.warna, border: `1px solid ${ev.zona.border}`,
                        }}>
                          <div style={{ fontSize: 16, fontWeight: 900, lineHeight: 1.1 }}>{ev.peluang}%</div>
                          <div style={{ fontSize: 9.5, fontWeight: 800 }}>{ev.zona.label.split(' ')[0]}</div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, targetPilihan1: ev.major.slug }))}
                            style={{
                              ...S.btnMini,
                              background: form.targetPilihan1 === ev.major.slug ? '#4f46e5' : '#eef2ff',
                              color: form.targetPilihan1 === ev.major.slug ? '#fff' : '#3730a3',
                            }}
                          >
                            {form.targetPilihan1 === ev.major.slug ? '✓ P1' : '+ P1'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, targetPilihan2: ev.major.slug }))}
                            style={{
                              ...S.btnMini,
                              background: form.targetPilihan2 === ev.major.slug ? '#0d9488' : '#f0fdfa',
                              color: form.targetPilihan2 === ev.major.slug ? '#fff' : '#0f766e',
                            }}
                          >
                            {form.targetPilihan2 === ev.major.slug ? '✓ P2' : '+ P2'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* JADWAL RESMI SNBP 2027 (RILIS 15 DESEMBER 2026) */}
            <div style={{ ...S.card, background: '#f8fafc', borderColor: '#cbd5e1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                <div style={{ ...S.cardTitle, marginBottom: 0 }}>
                  🗓️ Jadwal &amp; Aturan Resmi SNBP 2027 (Rilis SNPMB 15 Des 2026)
                </div>
                <span style={{ fontSize: 10.5, fontWeight: 700, color: '#4f46e5', background: '#eef2ff', padding: '2px 8px', borderRadius: 99 }}>
                  portal.snpmb.id · Pukul 15.00 WIB · Gratis
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 6 }}>
                {JADWAL_RESMI_SNBP_2027.map((j) => (
                  <div
                    key={j.tahap}
                    style={{
                      background: j.penting ? '#eef2ff' : '#ffffff',
                      border: j.penting ? '1.5px solid #818cf8' : '1px solid #e2e8f0',
                      borderRadius: 9, padding: '7px 10px',
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: j.penting ? '#3730a3' : '#64748b' }}>{j.tahap}</div>
                    <div style={{ fontSize: 12, fontWeight: 800, color: j.penting ? '#1e1b4b' : '#0f172a', marginTop: 1 }}>{j.tanggal}</div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 11, color: '#475569', marginTop: 8, lineHeight: 1.5 }}>
                <b>Catatan SNPMB 2027:</b> Kuota sekolah Akreditasi <b>A 40%</b> · <b>B 30%</b> (naik) · <b>C/lainnya 20%</b> (naik) + bonus <b>5% e-Rapor</b> (tersedia juga metode PDSS <i>Hybrid</i>). Pada jalur <b>UTBK-SNBT 2027</b>, subtes <i>Literasi dalam Bahasa Indonesia</i> kini disesuaikan menjadi <b>Literasi Ilmu Pengetahuan</b>.
              </div>
            </div>
          </div>
        </div>

        {pickerSlot && (
          <PickerProdiModal
            judul={pickerSlot === 'p1' ? 'Pilih Target Pilihan 1 (Utama)' : 'Pilih Target Pilihan 2 (Pendamping)'}
            semuaUni={semuaUni}
            semuaProdi={semuaProdi}
            selectedSlug={pickerSlot === 'p1' ? form.targetPilihan1 : form.targetPilihan2}
            onSelect={(slug) => setForm((prev) => ({
              ...prev,
              [pickerSlot === 'p1' ? 'targetPilihan1' : 'targetPilihan2']: slug,
            }))}
            onClose={() => setPickerSlot(null)}
          />
        )}
      </div>
    </div>
  );
}

const S = {
  card: {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: 16,
    padding: 16,
    boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
  },
  cardTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    fontSize: 13.5,
    fontWeight: 800,
    color: '#0f172a',
    marginBottom: 10,
  },
  label: {
    display: 'block',
    fontSize: 11,
    fontWeight: 700,
    color: '#475569',
    marginBottom: 4,
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '8px 10px',
    borderRadius: 8,
    border: '1px solid #cbd5e1',
    fontSize: 12.5,
    background: '#ffffff',
    color: '#0f172a',
    outline: 'none',
  },
  select: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '8px 9px',
    borderRadius: 8,
    border: '1px solid #cbd5e1',
    fontSize: 12,
    background: '#ffffff',
    color: '#0f172a',
    outline: 'none',
  },
  btnHeaderGlass: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 13px',
    borderRadius: 10,
    border: '1px solid rgba(255,255,255,0.28)',
    background: 'rgba(255,255,255,0.14)',
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  btnGhostSm: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '5px 9px',
    borderRadius: 7,
    border: '1px solid #cbd5e1',
    background: '#ffffff',
    color: '#334155',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
  },
  btnMini: {
    padding: '4px 9px',
    borderRadius: 6,
    border: 'none',
    background: '#eef2ff',
    color: '#3730a3',
    fontSize: 10.5,
    fontWeight: 800,
    cursor: 'pointer',
  },
  kpiCard: {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: 14,
    padding: '12px 14px',
    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)',
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: 800,
    color: '#64748b',
    letterSpacing: 0.4,
  },
  kpiVal: {
    fontSize: 22,
    fontWeight: 900,
    color: '#0f172a',
    margin: '3px 0 2px',
  },
};
