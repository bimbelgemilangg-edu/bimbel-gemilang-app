// src/pages/teacher/modul/BankSoalKisiKisiModal.jsx
// ==============================================================================
// MODAL MINIMALIS & PROFESIONAL: SUSUN KUIS DARI KISI-KISI & BANK SOAL GEMILANG
// Menggantikan tombol-tombol lama yang membingungkan (PDF/Word/AI karangan)
// dengan 1 pintu terpadu ke Bank Soal terverifikasi (HOTS + Gambar + Kunci).
// ==============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import {
  Sparkles,
  BookOpen,
  Search,
  X,
  Check,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Plus,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { db } from '../../../firebase';
import {
  DAFTAR_SUBTES_LATIHAN,
  DAFTAR_SUBTES_LATIHAN_SMP,
  DAFTAR_SUBTES_LATIHAN_SD,
  susunBankSoalLatihanSmp,
  susunBankSoalLatihanSd,
  susunBankSoalLatihanUtbk,
} from '../../../data/ambisLatihanBankSoal';
import {
  susunSoalDariKisiKisi,
  pilihKandidatUntukAI,
  konversiBankSoalKeItemKuis,
  tebakSubtesDariMapel,
} from '../../../utils/pencocokKisiKisiBankSoal';

// Cache Firestore bank_soal per sesi browser agar hemat kuota & cepat dibuka ulang
let _cacheFirestoreBankSoal = null;

const CONTOH_KISI_KISI = {
  MTK: '1. Operasi bilangan bulat, pecahan & perbandingan\n2. Sistem persamaan linear dua variabel (SPLDV)\n3. Teorema Pythagoras & bangun ruang\n4. Statistika & peluang',
  IPA: '1. Sel, mikroskop & klasifikasi makhluk hidup\n2. Pengukuran, suhu & kalor\n3. Sistem pencernaan & pernapasan manusia\n4. Rangkaian listrik & hukum Ohm',
  BIN: '1. Ide pokok & simpulan paragraf\n2. Struktur teks berita & prosedur\n3. Unsur intrinsik cerpen & puisi\n4. Ejaan EYD & kalimat efektif',
  BIG: '1. Notice, announcement & greeting card\n2. Procedure text & descriptive text\n3. Recount & narrative text (moral value)\n4. Report text & vocabulary',
};

const LABEL_TIPE = {
  pg_sederhana: 'Pilihan Ganda',
  pg_kompleks: 'Pilih >1',
  benar_salah: 'Benar/Salah',
  isian_singkat: 'Isian Singkat',
  uraian: 'Uraian',
};

function tebakJenjangAwal(subject = '', targetJenjang = '') {
  const gabung = `${subject} ${targetJenjang}`.toUpperCase();
  if (gabung.includes('SD') || gabung.includes('MI')) return 'SD';
  if (gabung.includes('SMA') || gabung.includes('SMK') || gabung.includes('UTBK')) return 'SMA';
  return 'SMP';
}

const BankSoalKisiKisiModal = ({
  subject = '',
  targetJenjang = '',
  existingBankSoalIds = [],
  onSelectQuestions,
  onClose,
}) => {
  const jenjangAwal = useMemo(() => tebakJenjangAwal(subject, targetJenjang), [subject, targetJenjang]);
  const [activeTab, setActiveTab] = useState('kisi'); // 'kisi' | 'jelajah'
  const [jenjang, setJenjang] = useState(jenjangAwal);
  const [subtesKode, setSubtesKode] = useState(() => tebakSubtesDariMapel(subject, jenjangAwal));

  // Data Firestore tambahan (opsional, digabung dengan bank master lokal)
  const [firestoreSoal, setFirestoreSoal] = useState(_cacheFirestoreBankSoal || []);
  const [loadingFs, setLoadingFs] = useState(!_cacheFirestoreBankSoal);

  // State Tab 1: Susun dari Kisi-Kisi (dengan AI Kurator)
  const [kisiKisiTeks, setKisiKisiTeks] = useState('');
  const [jumlahTarget, setJumlahTarget] = useState(10);
  const [prioritasVisual, setPrioritasVisual] = useState(true);
  const [hasilSusun, setHasilSusun] = useState(null);
  const [selectedKisiIds, setSelectedKisiIds] = useState(() => new Set());
  const [curatingAI, setCuratingAI] = useState(false);
  const [aiStatusInfo, setAiStatusInfo] = useState(null); // { mode: 'ai'|'fallback', model?: string, catatan?: [] }

  // State Tab 2: Jelajah Manual Bank Soal
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBab, setFilterBab] = useState('SEMUA');
  const [hanyaBergambar, setHanyaBergambar] = useState(false);
  const [limitTampil, setLimitTampil] = useState(30);
  const [selectedJelajahIds, setSelectedJelajahIds] = useState(() => new Set());

  // Preview pembahasan per kartu
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    if (_cacheFirestoreBankSoal !== null) {
      setLoadingFs(false);
      return;
    }
    let aktif = true;
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'bank_soal'));
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        _cacheFirestoreBankSoal = rows;
        if (aktif) setFirestoreSoal(rows);
      } catch (err) {
        console.warn('Bank soal Firestore tidak termuat (pakai bank master lokal):', err?.message);
        _cacheFirestoreBankSoal = [];
      } finally {
        if (aktif) setLoadingFs(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  // Daftar mapel/subtes sesuai jenjang aktif
  const daftarSubtes = useMemo(() => {
    if (jenjang === 'SD') return DAFTAR_SUBTES_LATIHAN_SD;
    if (jenjang === 'SMA') return DAFTAR_SUBTES_LATIHAN;
    return DAFTAR_SUBTES_LATIHAN_SMP;
  }, [jenjang]);

  // Pastikan subtesKode valid ketika jenjang berubah
  const handleGantiJenjang = (jBaru) => {
    setJenjang(jBaru);
    setFilterBab('SEMUA');
    setHasilSusun(null);
    setSelectedKisiIds(new Set());
    const valid = jBaru === 'SD'
      ? DAFTAR_SUBTES_LATIHAN_SD
      : jBaru === 'SMA'
        ? DAFTAR_SUBTES_LATIHAN
        : DAFTAR_SUBTES_LATIHAN_SMP;
    if (subtesKode !== 'SEMUA' && !valid.some((s) => s.kode === subtesKode)) {
      setSubtesKode(valid[0]?.kode || 'SEMUA');
    }
  };

  // Bank soal lengkap untuk jenjang aktif
  const bankSoalJenjang = useMemo(() => {
    if (jenjang === 'SD') return susunBankSoalLatihanSd(firestoreSoal);
    if (jenjang === 'SMA') return susunBankSoalLatihanUtbk(firestoreSoal);
    return susunBankSoalLatihanSmp(firestoreSoal);
  }, [jenjang, firestoreSoal]);

  const existingIdSet = useMemo(() => new Set(existingBankSoalIds.map(String)), [existingBankSoalIds]);

  // Daftar Bab unik untuk Tab Jelajah
  const daftarBab = useMemo(() => {
    const setBab = new Set();
    bankSoalJenjang.forEach((s) => {
      if (subtesKode !== 'SEMUA' && s.subtesKode !== subtesKode) return;
      if (s.namaBab) setBab.add(s.namaBab);
    });
    return [...setBab];
  }, [bankSoalJenjang, subtesKode]);

  // Filter daftar soal untuk Tab Jelajah
  const daftarJelajah = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bankSoalJenjang.filter((s) => {
      if (subtesKode !== 'SEMUA' && s.subtesKode !== subtesKode) return false;
      if (filterBab !== 'SEMUA' && s.namaBab !== filterBab) return false;
      if (hanyaBergambar && (!Array.isArray(s.gambarUrls) || s.gambarUrls.length === 0)) return false;
      if (q) {
        const hay = `${s.namaBab || ''} ${s.materi || ''} ${s.teksSoal || ''} ${s.bacaan || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bankSoalJenjang, subtesKode, filterBab, hanyaBergambar, searchQuery]);

  // Jalankan kurasi Kisi-Kisi oleh AI Gemini (membaca isi soal & bacaan secara akurat)
  const handleSusunKisiKisi = async () => {
    if (!kisiKisiTeks.trim() || curatingAI) return;
    setCuratingAI(true);
    setAiStatusInfo(null);

    const { poinList, kandidatMap, kandidatPayload } = pilihKandidatUntukAI({
      kisiKisiTeks,
      bankSoal: bankSoalJenjang,
      subtesKode,
      maxKandidat: 160,
      idSudahAda: existingBankSoalIds,
    });

    if (poinList.length === 0 || kandidatPayload.length === 0) {
      setHasilSusun({
        poinKisi: poinList,
        hasilSoal: [],
        ringkasanPerKisi: poinList.map((p) => ({ nomor: p.nomor, teks: p.teks, jumlahDitemukan: 0, jumlahDipilih: 0 })),
        totalKandidat: 0,
      });
      setSelectedKisiIds(new Set());
      setCuratingAI(false);
      return;
    }

    const namaMapelAktif =
      daftarSubtes.find((s) => s.kode === subtesKode)?.nama ||
      (subtesKode === 'SEMUA' ? 'Semua Mapel' : subtesKode);

    try {
      const resp = await fetch('/api/kurasiKisiKisiBankSoal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jenjang,
          mapel: namaMapelAktif,
          kisiKisi: poinList.map((p) => ({ nomor: p.nomor, teks: p.teks })),
          jumlahTarget,
          prioritasVisual,
          kandidatSoal: kandidatPayload,
        }),
      });

      const data = await resp.json();
      if (!resp.ok || !data?.success) {
        throw new Error(data?.error || `HTTP_${resp.status}`);
      }

      const poinByNomor = new Map(poinList.map((p) => [p.nomor, p]));
      const hasilSoalAI = (data.pilihan || [])
        .map((item) => {
          const soalAsli = kandidatMap.get(String(item.id));
          if (!soalAsli) return null;
          const poin = poinByNomor.get(item.kisiNomor) || poinList[0];
          return {
            soal: soalAsli,
            kisiNomor: poin.nomor,
            kisiTeks: poin.teks,
            alasanAI: item.alasan || '',
            kataCocok: [],
            sumberCocok: 'ai',
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.kisiNomor - b.kisiNomor);

      const ringkasanPerKisi = poinList.map((p) => ({
        nomor: p.nomor,
        teks: p.teks,
        jumlahDipilih: hasilSoalAI.filter((h) => h.kisiNomor === p.nomor).length,
      }));

      setHasilSusun({
        poinKisi: poinList,
        hasilSoal: hasilSoalAI,
        ringkasanPerKisi,
        totalKandidat: kandidatPayload.length,
      });
      setSelectedKisiIds(new Set(hasilSoalAI.map((h) => h.soal.id)));
      setAiStatusInfo({
        mode: 'ai',
        model: data.modelUsed,
        totalDibaca: kandidatPayload.length,
        catatan: data.catatanPerKisi || [],
      });
    } catch (err) {
      console.warn('AI kurator kisi-kisi fallback ke pencocok lokal:', err?.message);
      const res = susunSoalDariKisiKisi({
        kisiKisiTeks,
        bankSoal: bankSoalJenjang,
        subtesKode,
        jumlahTarget,
        prioritasVisual,
        idSudahAda: existingBankSoalIds,
      });
      setHasilSusun(res);
      setSelectedKisiIds(new Set(res.hasilSoal.map((h) => h.soal.id)));
      setAiStatusInfo({ mode: 'fallback' });
    } finally {
      setCuratingAI(false);
    }
  };

  const togglePilihKisi = (id) => {
    setSelectedKisiIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePilihJelajah = (id) => {
    setSelectedJelajahIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const jumlahTerpilihAktif = activeTab === 'kisi' ? selectedKisiIds.size : selectedJelajahIds.size;

  const handleMasukkanKeKuis = () => {
    let itemsKonversi = [];
    if (activeTab === 'kisi' && hasilSusun) {
      const dipilih = hasilSusun.hasilSoal.filter((h) => selectedKisiIds.has(h.soal.id));
      itemsKonversi = dipilih.map((h, idx) =>
        konversiBankSoalKeItemKuis(h.soal, idx, `Kisi #${h.kisiNomor}: ${h.kisiTeks}`)
      );
    } else {
      const dipilih = bankSoalJenjang.filter((s) => selectedJelajahIds.has(s.id));
      itemsKonversi = dipilih.map((s, idx) => konversiBankSoalKeItemKuis(s, idx));
    }
    if (itemsKonversi.length === 0) return;
    onSelectQuestions(itemsKonversi);
  };

  const renderKartuSoal = (soal, { checked, onToggle, badgeKisi = null, kataCocok = [], alasanAI = '' }) => {
    const sudahDiKuis = existingIdSet.has(String(soal.id));
    const punyaGambar = Array.isArray(soal.gambarUrls) && soal.gambarUrls.length > 0;
    const isExpanded = expandedId === soal.id;

    return (
      <div
        key={soal.id}
        style={{
          border: checked ? '1.5px solid #4f46e5' : '1px solid #e2e8f0',
          background: checked ? '#fafaff' : '#ffffff',
          borderRadius: 12,
          padding: 14,
          transition: 'border-color 0.15s ease, background 0.15s ease',
        }}
      >
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <button
            type="button"
            onClick={onToggle}
            aria-label="Pilih soal"
            style={{
              width: 22,
              height: 22,
              minWidth: 22,
              marginTop: 2,
              borderRadius: 6,
              border: checked ? 'none' : '1.5px solid #cbd5e1',
              background: checked ? '#4f46e5' : '#fff',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {checked && <Check size={14} strokeWidth={3} />}
          </button>

          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Baris badge ringkas */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginBottom: 6 }}>
              {badgeKisi && (
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                  background: '#eef2ff', color: '#4338ca', border: '1px solid #c7d2fe',
                }}>
                  {badgeKisi}
                </span>
              )}
              <span style={{
                fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                background: '#f1f5f9', color: '#334155',
              }}>
                {soal.subtesKode} · {LABEL_TIPE[soal.tipeSoal] || 'PG'}
              </span>
              {punyaGambar && (
                <span style={{
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: '#ecfdf5', color: '#047857', display: 'inline-flex', alignItems: 'center', gap: 4,
                }}>
                  <ImageIcon size={11} /> Bergambar
                </span>
              )}
              {sudahDiKuis && (
                <span style={{
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: '#fef3c7', color: '#92400e',
                }}>
                  Sudah ada di kuis
                </span>
              )}
              <span style={{ fontSize: 11, color: '#64748b', marginLeft: 'auto' }}>
                {soal.namaBab || soal.materi}
              </span>
            </div>

            {/* Teks soal + thumbnail gambar */}
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.55, color: '#1e293b', whiteSpace: 'pre-line' }}>
                {(soal.teksSoal || '').length > 260 && !isExpanded
                  ? `${soal.teksSoal.slice(0, 260)}...`
                  : soal.teksSoal}
              </div>
              {punyaGambar && (
                <img
                  src={soal.gambarUrls[0]}
                  alt="Ilustrasi soal"
                  style={{
                    width: 84, height: 64, objectFit: 'contain', borderRadius: 8,
                    border: '1px solid #e2e8f0', background: '#f8fafc', flexShrink: 0,
                  }}
                />
              )}
            </div>

            {/* Alasan AI (jika dikurasi oleh AI Gemini) */}
            {alasanAI && (
              <div style={{
                marginTop: 8, padding: '6px 10px', borderRadius: 8,
                background: '#eef2ff', border: '1px solid #e0e7ff',
                fontSize: 11.5, color: '#3730a3', lineHeight: 1.45,
              }}>
                <strong>✨ Alasan AI:</strong> {alasanAI}
              </div>
            )}

            {/* Footer kecil: kata cocok + toggle preview */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {kataCocok.map((kw) => (
                  <span key={kw} style={{ fontSize: 10.5, color: '#64748b', background: '#f8fafc', border: '1px solid #e2e8f0', padding: '1px 6px', borderRadius: 6 }}>
                    #{kw}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : soal.id)}
                style={{
                  background: 'none', border: 'none', color: '#4f46e5', fontSize: 12,
                  fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, padding: 0,
                }}
              >
                {isExpanded ? <>Tutup detail <ChevronUp size={13} /></> : <>Lihat opsi & kunci <ChevronDown size={13} /></>}
              </button>
            </div>

            {/* Detail opsi, kunci & pembahasan */}
            {isExpanded && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #e2e8f0', fontSize: 12.5, color: '#334155' }}>
                {soal.bacaan && (
                  <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, marginBottom: 8, fontSize: 12, color: '#475569', whiteSpace: 'pre-line' }}>
                    <strong>Bacaan:</strong> {soal.bacaan}
                  </div>
                )}
                {soal.tipeSoal === 'benar_salah' && Array.isArray(soal.pernyataan) ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
                    {soal.pernyataan.map((p, pi) => (
                      <div key={pi} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, background: '#f8fafc', padding: '6px 10px', borderRadius: 6 }}>
                        <span>{pi + 1}. {p.teks}</span>
                        <strong style={{ color: p.kunci === 'benar' ? '#059669' : '#dc2626', flexShrink: 0 }}>
                          {p.kunci === 'benar' ? 'Benar' : 'Salah'}
                        </strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6, marginBottom: 8 }}>
                    {(soal.opsiJawaban || []).map((o) => (
                      <div key={o.key} style={{ background: '#f8fafc', padding: '6px 10px', borderRadius: 6 }}>
                        <strong>{o.key}.</strong> {o.teks}
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ background: '#ecfdf5', color: '#065f46', padding: '8px 10px', borderRadius: 8 }}>
                  <strong>Kunci: {soal.kunciTeks}</strong>
                  {soal.pembahasan && (
                    <div style={{ marginTop: 4, color: '#047857', whiteSpace: 'pre-line' }}>
                      {soal.pembahasan}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1000,
        background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          background: '#ffffff', width: '100%', maxWidth: 920, maxHeight: '90vh',
          borderRadius: 18, boxShadow: '0 24px 60px rgba(15, 23, 42, 0.22)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}
      >
        {/* Header Minimalis */}
        <div style={{
          padding: '18px 22px', borderBottom: '1px solid #e2e8f0',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={19} color="#4f46e5" />
              Bank Soal & Susun Kisi-Kisi
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#64748b' }}>
              {loadingFs
                ? 'Menyiapkan Bank Soal Gemilang...'
                : `${bankSoalJenjang.length} soal terverifikasi siap pakai untuk jenjang ${jenjang} (lengkap gambar, kunci & pembahasan).`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 34, height: 34, borderRadius: 10, border: '1px solid #e2e8f0',
              background: '#fff', color: '#475569', display: 'flex', alignItems: 'center',
              justifyContent: 'center', cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Bar Tab + Pemilih Jenjang & Mapel */}
        <div style={{
          padding: '12px 22px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0',
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10,
        }}>
          <div style={{ display: 'flex', gap: 6, background: '#e2e8f0', padding: 3, borderRadius: 10 }}>
            <button
              type="button"
              onClick={() => setActiveTab('kisi')}
              style={{
                padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
                background: activeTab === 'kisi' ? '#ffffff' : 'transparent',
                color: activeTab === 'kisi' ? '#4338ca' : '#475569',
                boxShadow: activeTab === 'kisi' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <Sparkles size={14} /> Susun dari Kisi-Kisi
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('jelajah')}
              style={{
                padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6,
                background: activeTab === 'jelajah' ? '#ffffff' : 'transparent',
                color: activeTab === 'jelajah' ? '#0f172a' : '#475569',
                boxShadow: activeTab === 'jelajah' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <BookOpen size={14} /> Jelajah Bank Soal
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <select
              value={jenjang}
              onChange={(e) => handleGantiJenjang(e.target.value)}
              style={{
                padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                background: '#fff', fontSize: 12.5, fontWeight: 600, color: '#1e293b',
              }}
            >
              <option value="SMP">Jenjang SMP</option>
              <option value="SD">Jenjang SD</option>
              <option value="SMA">Jenjang SMA / UTBK</option>
            </select>

            <select
              value={subtesKode}
              onChange={(e) => {
                setSubtesKode(e.target.value);
                setFilterBab('SEMUA');
              }}
              style={{
                padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1',
                background: '#fff', fontSize: 12.5, fontWeight: 600, color: '#1e293b',
              }}
            >
              <option value="SEMUA">Semua Mapel</option>
              {daftarSubtes.map((st) => (
                <option key={st.kode} value={st.kode}>
                  {st.nama}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px' }}>
          {activeTab === 'kisi' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Input Kisi-Kisi */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <label style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                    Tempel Kisi-Kisi Ujian Siswa (1 baris = 1 materi / indikator)
                  </label>
                  <button
                    type="button"
                    onClick={() => setKisiKisiTeks(CONTOH_KISI_KISI[subtesKode] || CONTOH_KISI_KISI.MTK)}
                    style={{
                      background: 'none', border: 'none', color: '#4f46e5', fontSize: 12,
                      fontWeight: 600, cursor: 'pointer', padding: 0,
                    }}
                  >
                    Isi contoh kisi-kisi
                  </button>
                </div>

                <textarea
                  value={kisiKisiTeks}
                  onChange={(e) => setKisiKisiTeks(e.target.value)}
                  rows={4}
                  placeholder={'Contoh:\n1. Operasi bilangan bulat & pecahan\n2. SPLDV dan perbandingan\n3. Teorema Pythagoras & bangun ruang\n4. Statistika & peluang'}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: 10,
                    border: '1px solid #cbd5e1', fontSize: 13.5, lineHeight: 1.55,
                    fontFamily: 'inherit', resize: 'vertical', background: '#fff', color: '#0f172a',
                  }}
                />

                <div style={{
                  display: 'flex', flexWrap: 'wrap', alignItems: 'center',
                  justifyContent: 'space-between', gap: 12, marginTop: 12,
                }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                      Target soal:
                      <select
                        value={jumlahTarget}
                        onChange={(e) => setJumlahTarget(Number(e.target.value))}
                        style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontSize: 12.5, fontWeight: 700 }}
                      >
                        {[5, 10, 15, 20, 25, 30].map((n) => (
                          <option key={n} value={n}>{n} soal</option>
                        ))}
                      </select>
                    </label>

                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#334155', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={prioritasVisual}
                        onChange={(e) => setPrioritasVisual(e.target.checked)}
                      />
                      Prioritaskan soal bergambar / HOTS
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={handleSusunKisiKisi}
                    disabled={!kisiKisiTeks.trim() || loadingFs || curatingAI}
                    style={{
                      padding: '9px 18px', borderRadius: 10, border: 'none',
                      background: (!kisiKisiTeks.trim() || curatingAI) ? '#94a3b8' : '#4f46e5',
                      color: '#fff', fontSize: 13.5, fontWeight: 700,
                      cursor: (kisiKisiTeks.trim() && !curatingAI) ? 'pointer' : 'not-allowed',
                      display: 'inline-flex', alignItems: 'center', gap: 7,
                    }}
                  >
                    {(loadingFs || curatingAI) ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                    {curatingAI ? 'AI Membaca & Mencocokkan Soal...' : 'Cari & Susun dengan AI'}
                  </button>
                </div>
              </div>

              {/* Status AI sedang bekerja */}
              {curatingAI && (
                <div style={{
                  padding: 20, borderRadius: 12, background: '#eef2ff', border: '1px solid #c7d2fe',
                  display: 'flex', alignItems: 'center', gap: 12, color: '#3730a3', fontSize: 13, fontWeight: 600,
                }}>
                  <Loader2 size={20} className="spin" />
                  <div>
                    <div>AI sedang membaca bacaan, pertanyaan, dan pembahasan di Bank Soal...</div>
                    <div style={{ fontSize: 11.5, fontWeight: 500, color: '#4f46e5', marginTop: 2 }}>
                      Memastikan setiap soal benar-benar sesuai materi & capaian kisi-kisi (biasanya 2–5 detik).
                    </div>
                  </div>
                </div>
              )}

              {/* Hasil Pencocokan Kisi-Kisi */}
              {!curatingAI && hasilSusun && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {/* Info mode AI vs fallback */}
                  {aiStatusInfo && (
                    <div style={{
                      fontSize: 12, fontWeight: 600, padding: '7px 12px', borderRadius: 10,
                      background: aiStatusInfo.mode === 'ai' ? '#ecfdf5' : '#fffbeb',
                      color: aiStatusInfo.mode === 'ai' ? '#065f46' : '#92400e',
                      border: `1px solid ${aiStatusInfo.mode === 'ai' ? '#a7f3d0' : '#fde68a'}`,
                    }}>
                      {aiStatusInfo.mode === 'ai'
                        ? `✨ Dikurasi akurat oleh AI (membaca ${aiStatusInfo.totalDibaca} soal di Bank Soal sesuai materi & capaian kisi-kisi).`
                        : '⚡ Mode pencocokan cepat (server AI sedang sibuk). Silakan cek kesesuaian soal sebelum memasukkan ke kuis.'}
                    </div>
                  )}

                  {/* Ringkasan per poin kisi-kisi */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {hasilSusun.ringkasanPerKisi.map((rk) => {
                      const kosong = rk.jumlahDipilih === 0;
                      return (
                        <span
                          key={rk.nomor}
                          style={{
                            fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999,
                            background: kosong ? '#fef3c7' : '#ecfdf5',
                            color: kosong ? '#92400e' : '#065f46',
                            border: `1px solid ${kosong ? '#fde68a' : '#a7f3d0'}`,
                          }}
                        >
                          #{rk.nomor} {rk.teks.length > 28 ? `${rk.teks.slice(0, 28)}…` : rk.teks}: {rk.jumlahDipilih} soal
                        </span>
                      );
                    })}
                  </div>

                  {hasilSusun.hasilSoal.length === 0 ? (
                    <div style={{
                      padding: 24, textAlign: 'center', borderRadius: 12,
                      border: '1px dashed #cbd5e1', color: '#64748b', fontSize: 13.5,
                    }}>
                      <AlertCircle size={22} style={{ marginBottom: 6, color: '#f59e0b' }} />
                      <div>Belum ada soal yang cocok persis untuk kisi-kisi ini pada mapel yang dipilih.</div>
                      <div style={{ fontSize: 12, marginTop: 4 }}>
                        Coba pilih <strong>Semua Mapel</strong> atau pakai tab <strong>Jelajah Bank Soal</strong> untuk memilih manual.
                      </div>
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                          Ditemukan {hasilSusun.hasilSoal.length} soal paling sesuai ({selectedKisiIds.size} dicentang)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedKisiIds.size === hasilSusun.hasilSoal.length) {
                              setSelectedKisiIds(new Set());
                            } else {
                              setSelectedKisiIds(new Set(hasilSusun.hasilSoal.map((h) => h.soal.id)));
                            }
                          }}
                          style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
                        >
                          {selectedKisiIds.size === hasilSusun.hasilSoal.length ? 'Batal pilih semua' : 'Pilih semua'}
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {hasilSusun.hasilSoal.map((h) =>
                          renderKartuSoal(h.soal, {
                            checked: selectedKisiIds.has(h.soal.id),
                            onToggle: () => togglePilihKisi(h.soal.id),
                            badgeKisi: `Kisi #${h.kisiNomor}`,
                            kataCocok: h.kataCocok,
                            alasanAI: h.alasanAI || '',
                          })
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* TAB 2: JELAJAH BANK SOAL */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 220px' }}>
                  <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setLimitTampil(30); }}
                    placeholder="Cari topik atau kata kunci (mis. sel, pythagoras, ekosistem)..."
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '8px 12px 8px 34px',
                      borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 13,
                    }}
                  />
                </div>

                {daftarBab.length > 0 && (
                  <select
                    value={filterBab}
                    onChange={(e) => { setFilterBab(e.target.value); setLimitTampil(30); }}
                    style={{
                      padding: '8px 10px', borderRadius: 9, border: '1px solid #cbd5e1',
                      background: '#fff', fontSize: 12.5, maxWidth: 240,
                    }}
                  >
                    <option value="SEMUA">Semua Bab</option>
                    {daftarBab.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                )}

                <label style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600,
                  color: hanyaBergambar ? '#047857' : '#475569',
                  background: hanyaBergambar ? '#ecfdf5' : '#f8fafc',
                  border: `1px solid ${hanyaBergambar ? '#a7f3d0' : '#e2e8f0'}`,
                  padding: '7px 11px', borderRadius: 9, cursor: 'pointer',
                }}>
                  <input
                    type="checkbox"
                    checked={hanyaBergambar}
                    onChange={(e) => setHanyaBergambar(e.target.checked)}
                  />
                  Bergambar saja
                </label>
              </div>

              <div style={{ fontSize: 12.5, color: '#64748b' }}>
                Menampilkan {Math.min(limitTampil, daftarJelajah.length)} dari {daftarJelajah.length} soal
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {daftarJelajah.slice(0, limitTampil).map((soal) =>
                  renderKartuSoal(soal, {
                    checked: selectedJelajahIds.has(soal.id),
                    onToggle: () => togglePilihJelajah(soal.id),
                  })
                )}
              </div>

              {daftarJelajah.length > limitTampil && (
                <button
                  type="button"
                  onClick={() => setLimitTampil((prev) => prev + 30)}
                  style={{
                    alignSelf: 'center', padding: '8px 18px', borderRadius: 9,
                    border: '1px solid #cbd5e1', background: '#fff', color: '#334155',
                    fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  Tampilkan lebih banyak ({daftarJelajah.length - limitTampil} tersisa)
                </button>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div style={{
          padding: '14px 22px', borderTop: '1px solid #e2e8f0', background: '#f8fafc',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#475569' }}>
            {jumlahTerpilihAktif > 0
              ? `${jumlahTerpilihAktif} soal siap dimasukkan ke kuis (tetap bisa diedit manual)`
              : 'Centang soal yang ingin dimasukkan ke kuis'}
          </span>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '9px 16px', borderRadius: 10, border: '1px solid #cbd5e1',
                background: '#fff', color: '#334155', fontSize: 13, fontWeight: 600, cursor: 'pointer',
              }}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleMasukkanKeKuis}
              disabled={jumlahTerpilihAktif === 0}
              style={{
                padding: '9px 18px', borderRadius: 10, border: 'none',
                background: jumlahTerpilihAktif === 0 ? '#cbd5e1' : '#4f46e5',
                color: '#fff', fontSize: 13.5, fontWeight: 700,
                cursor: jumlahTerpilihAktif === 0 ? 'not-allowed' : 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 6,
              }}
            >
              <Plus size={16} /> Masukkan {jumlahTerpilihAktif} Soal ke Kuis
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BankSoalKisiKisiModal;
