// src/components/guru/DashboardGuruTkaView.jsx
// ============================================================
// Tampilan Menu Khusus Guru TKA & Pendampingan bergaya dashboard modern,
// rapi, tenang, dan terisolasi per tentor/bidang studi (mis. Tentor
// Matematika hanya melihat paket & ruang kerja miliknya sendiri).
// ============================================================

import React, { useState, useEffect } from 'react';
import { labelKelasUjianAkhir } from '../../utils/analitikPendampinganUtils';

function sapaanWaktu() {
  const jam = new Date().getHours();
  if (jam < 11) return 'Selamat Pagi';
  if (jam < 15) return 'Selamat Siang';
  if (jam < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

function inisialNama(nama = '') {
  const parts = String(nama || 'G').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(parts[0] || 'G').slice(0, 2).toUpperCase();
}

function RingProgresMini({ persen = 0, warna = '#0d9488', ukuran = 24 }) {
  const r = (ukuran - 4) / 2;
  const keliling = 2 * Math.PI * r;
  const offset = keliling - (Math.min(100, Math.max(0, persen)) / 100) * keliling;
  return (
    <svg width={ukuran} height={ukuran} viewBox={`0 0 ${ukuran} ${ukuran}`} style={{ flexShrink: 0 }}>
      <circle cx={ukuran / 2} cy={ukuran / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth="3" />
      <circle
        cx={ukuran / 2}
        cy={ukuran / 2}
        r={r}
        fill="none"
        stroke={warna}
        strokeWidth="3"
        strokeDasharray={keliling}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${ukuran / 2} ${ukuran / 2})`}
      />
    </svg>
  );
}

function DonutKetuntasanSvg({ ringkasan }) {
  const segmenMentah = [
    { label: 'Sangat Paham (≥85)', nilai: ringkasan?.sangatPahamCount || 0, warna: '#86efac', teks: '#15803d' },
    { label: 'Tuntas (75–84)', nilai: ringkasan?.tuntasCukupCount || 0, warna: '#60a5fa', teks: '#1d4ed8' },
    { label: 'Hampir (60–74)', nilai: ringkasan?.hampirTuntasCount || 0, warna: '#fbbf24', teks: '#b45309' },
    { label: 'Perlu Latihan (<60)', nilai: ringkasan?.perluRemedialBeratCount || 0, warna: '#f97316', teks: '#c2410c' },
    { label: 'Belum Kumpul', nilai: ringkasan?.belumMengerjakanCount || 0, warna: '#e2e8f0', teks: '#475569' },
  ];

  const total = segmenMentah.reduce((acc, s) => acc + s.nilai, 0);
  const ukuran = 168;
  const r = 60;
  const strokeWidth = 22;
  const keliling = 2 * Math.PI * r;
  const gap = total > 0 ? 4 : 0;

  let akumulasi = 0;
  const arcs = total > 0
    ? segmenMentah
        .filter((s) => s.nilai > 0)
        .map((s) => {
          const fraksi = s.nilai / total;
          const panjang = Math.max(4, fraksi * keliling - gap);
          const offset = -(akumulasi * keliling);
          akumulasi += fraksi;
          return { ...s, panjang, offset };
        })
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ position: 'relative', width: ukuran, height: ukuran }}>
        <svg width={ukuran} height={ukuran} viewBox={`0 0 ${ukuran} ${ukuran}`}>
          <circle
            cx={ukuran / 2}
            cy={ukuran / 2}
            r={r}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={strokeWidth}
          />
          {arcs.map((a) => (
            <circle
              key={a.label}
              cx={ukuran / 2}
              cy={ukuran / 2}
              r={r}
              fill="none"
              stroke={a.warna}
              strokeWidth={strokeWidth}
              strokeDasharray={`${a.panjang} ${keliling}`}
              strokeDashoffset={a.offset}
              strokeLinecap="butt"
              transform={`rotate(-90 ${ukuran / 2} ${ukuran / 2})`}
            />
          ))}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
          }}
        >
          <span style={{ fontSize: 11, fontWeight: 700, color: '#6b6a65' }}>Ketuntasan</span>
          <span style={{ fontSize: 28, fontWeight: 900, color: '#141413', lineHeight: 1.1 }}>
            {ringkasan?.sudahMengerjakanCount > 0 ? `${ringkasan.persenKetuntasan}%` : '0%'}
          </span>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', marginTop: 2 }}>
            {ringkasan?.totalTuntas || 0}/{ringkasan?.sudahMengerjakanCount || 0} tuntas
          </span>
        </div>
      </div>

      <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 10px', marginTop: 10 }}>
        {segmenMentah.map((s) => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10.5, color: '#334155' }}>
            <span style={{ width: 9, height: 9, borderRadius: 3, background: s.warna, flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{s.label}</span>
            <b style={{ color: '#0f172a' }}>{s.nilai}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Header & 4 Menu Navigasi Kartu Bergaya Modern untuk Portal Guru TKA (`/guru/pendampingan`)
 */
export function HeaderMenuGuruTka({
  namaGuru = 'Tentor Gemilang',
  fotoGuru = '',
  mapelAktif = 'Matematika',
  opsiMapelTka = [],
  onUbahMapel,
  jenjangAktif = 'SMP',
  tabAktif = 'beranda',
  onPilihTab,
  jumlahPaketSaya = 0,
  jumlahSiswaBelumTuntas = 0,
  kelasTuntas = false,
  sedangSinkron = false,
  onSinkron,
  onBukaAstro,
}) {
  const labelKelas = labelKelasUjianAkhir(jenjangAktif);
  const opsiMapelBersih = (Array.isArray(opsiMapelTka) ? opsiMapelTka : [])
    .map((m) => (typeof m === 'string' ? m.trim() : String(m?.nama || m?.label || '').trim()))
    .filter(Boolean);
  const daftarOpsiMapel = [...new Set(
    opsiMapelBersih.length > 0
      ? opsiMapelBersih
      : ['Matematika', 'Bahasa Indonesia', 'IPA', 'Bahasa Inggris']
  )];

  const menuTabs = [
    {
      id: 'beranda',
      judul: 'Ringkasan Kelas',
      sub: 'Beranda Tentor',
      ikon: '🏠',
      ikonBg: '#ede9fe',
      ikonColor: '#6d28d9',
      badge: null,
    },
    {
      id: 'analitik',
      judul: 'Analitik & Bagan',
      sub: kelasTuntas ? 'Kelas Tuntas' : (jumlahSiswaBelumTuntas > 0 ? `${jumlahSiswaBelumTuntas} Belum Tuntas` : 'Pantau Nilai'),
      ikon: '📊',
      ikonBg: '#dcfce7',
      ikonColor: '#15803d',
      badge: jumlahSiswaBelumTuntas > 0 && !kelasTuntas ? `${jumlahSiswaBelumTuntas}` : null,
      badgeBg: '#fff7ed',
      badgeColor: '#c2410c',
    },
    {
      id: 'bank',
      judul: 'Racik & Terbitkan',
      sub: 'Bank Soal + AI',
      ikon: '✨',
      ikonBg: '#ffedd5',
      ikonColor: '#ea580c',
      badge: null,
    },
    {
      id: 'paket_saya',
      judul: 'Paket Saya',
      sub: `${mapelAktif} · Terisolasi`,
      ikon: '📦',
      ikonBg: '#e0f2fe',
      ikonColor: '#0369a1',
      badge: `${jumlahPaketSaya}`,
      badgeBg: '#e0f2fe',
      badgeColor: '#0369a1',
    },
  ];

  return (
    <div style={{ marginBottom: 18 }}>
      {/* BARIS SAPAAN ATAS */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 16,
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 900,
              color: '#141413',
              letterSpacing: '-0.02em',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span>{sapaanWaktu()}, {namaGuru} 👋</span>
          </h2>
          <div style={{ fontSize: 12.5, color: '#6b6a65', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span>Portal Kelas Pendampingan TKA</span>
            <span>•</span>
            {typeof onUbahMapel === 'function' ? (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 800, color: '#0f766e' }}>
                <span>Mapel:</span>
                <select
                  value={mapelAktif}
                  onChange={(e) => onUbahMapel(e.target.value)}
                  style={{
                    background: '#ffffff',
                    border: '1.5px solid #2dd4bf',
                    borderRadius: 99,
                    padding: '2px 10px',
                    fontSize: 12,
                    fontWeight: 800,
                    color: '#0f766e',
                    cursor: 'pointer',
                  }}
                >
                  {!daftarOpsiMapel.includes(mapelAktif) && (
                    <option value={mapelAktif}>{mapelAktif}</option>
                  )}
                  {daftarOpsiMapel.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </label>
            ) : (
              <span style={{ fontWeight: 800, color: '#0f766e' }}>Bidang Studi: {mapelAktif}</span>
            )}
            <span>•</span>
            <span>{labelKelas}</span>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                color: '#4338ca',
                background: '#eef2ff',
                border: '1px solid #c7d2fe',
                padding: '2px 8px',
                borderRadius: 99,
              }}
            >
              🔒 Hanya Paket Anda
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onSinkron}
            disabled={sedangSinkron}
            style={{
              background: '#ffffff',
              border: '1.5px solid #e5e4dc',
              borderRadius: 99,
              padding: '8px 14px',
              fontSize: 12,
              fontWeight: 800,
              color: '#334155',
              cursor: sedangSinkron ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span>{sedangSinkron ? '⏳' : '🔄'}</span>
            <span>{sedangSinkron ? 'Menyinkronkan...' : 'Sinkronkan'}</span>
          </button>
          <button
            type="button"
            onClick={onBukaAstro}
            style={{
              background: '#ffffff',
              border: '1.5px solid #fb923c',
              borderRadius: 99,
              padding: '8px 16px',
              fontSize: 12.5,
              fontWeight: 900,
              color: '#ea580c',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 2px 10px rgba(249, 115, 22, 0.14)',
            }}
          >
            <span>✦</span>
            <span>Tanya Astro AI</span>
          </button>
        </div>
      </div>

      {/* 4 MENU KARTU HORIZONTAL BERGAYA MODERN */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 10,
        }}
      >
        {menuTabs.map((t) => {
          const aktif = tabAktif === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onPilihTab(t.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                padding: '11px 14px',
                borderRadius: 16,
                background: aktif ? '#141413' : '#ffffff',
                color: aktif ? '#ffffff' : '#141413',
                border: aktif ? '1.5px solid #141413' : '1px solid #eae8df',
                boxShadow: aktif
                  ? '0 8px 20px rgba(20, 20, 19, 0.16)'
                  : '0 2px 8px rgba(15, 23, 42, 0.03)',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.15s ease',
              }}
            >
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 11,
                  background: aktif ? 'rgba(255,255,255,0.16)' : t.ikonBg,
                  color: aktif ? '#ffffff' : t.ikonColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 18,
                  flexShrink: 0,
                }}
              >
                {t.ikon}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {t.judul}
                  </span>
                  {t.badge && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 900,
                        padding: '1px 7px',
                        borderRadius: 99,
                        background: aktif ? '#f97316' : (t.badgeBg || '#f1f5f9'),
                        color: aktif ? '#ffffff' : (t.badgeColor || '#334155'),
                      }}
                    >
                      {t.badge}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: aktif ? '#cbd5e1' : '#6b6a65', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {t.sub}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Halaman Beranda / Ringkasan Kelas Guru TKA bergaya dashboard modern 2 kolom:
 * - Kiri: Paket Aktif Anda (hanya paket milik tentor ini) + Alur Silabus Berjenjang
 * - Kanan: Kartu Profil Tentor + 3 Mini Stat + Donut Chart Ketuntasan Live + 2 Tombol Cepat
 */
export default function DashboardGuruTkaView({
  namaGuru = 'Tentor Gemilang',
  fotoGuru = '',
  mapelAktif = 'Matematika',
  jenjangAktif = 'SMP',
  daftarTerbitanSaya = [],
  daftarBabResmi = [],
  ringkasan,
  totalBankSoalMapel = 0,
  sisiCetakTerbitan = 2,
  onUbahSisiCetak,
  onBukaTab,
  onBukaAnalitikPaket,
  onCetakSiswa,
  onCetakKunci,
  onBukaUlangPutaran,
  onRacikBab,
  onRacikPaketBaruSoalBeda,
  onTelaahPaket,
}) {
  const [isSemput, setIsSempit] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 980 : false));
  const [fotoGagal, setFotoGagal] = useState(false);

  useEffect(() => {
    setFotoGagal(false);
  }, [fotoGuru]);

  useEffect(() => {
    const onResize = () => setIsSempit(window.innerWidth <= 980);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const labelKelas = labelKelasUjianAkhir(jenjangAktif);
  const paketAktifList = daftarTerbitanSaya.filter((p) => Boolean(p) && !p.dihapus && p.status !== 'dihapus' && p.status !== 'nonaktif' && p.terbuka !== false);
  const paketTampil = (paketAktifList.length > 0 ? paketAktifList : daftarTerbitanSaya).slice(0, 4);

  const warnaBanner = [
    { bg: 'linear-gradient(135deg, #ecf8c8 0%, #d9f2b4 100%)', tagBg: '#ffffff', tagColor: '#365314', ikon: '📐' },
    { bg: 'linear-gradient(135deg, #daf6f0 0%, #c2efe6 100%)', tagBg: '#ffffff', tagColor: '#115e59', ikon: '🧮' },
    { bg: 'linear-gradient(135deg, #ede9fe 0%, #ddd6fe 100%)', tagBg: '#ffffff', tagColor: '#5b21b6', ikon: '📘' },
    { bg: 'linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%)', tagBg: '#ffffff', tagColor: '#9a3412', ikon: '🎯' },
  ];

  const babRoadmap = (daftarBabResmi && daftarBabResmi.length > 0 ? daftarBabResmi.slice(0, 4) : [
    { babNomor: 1, ringkas: 'Bab 1 · Materi Inti 1', namaBab: 'Bab 1' },
    { babNomor: 2, ringkas: 'Bab 2 · Materi Inti 2', namaBab: 'Bab 2' },
    { babNomor: 3, ringkas: 'Bab 3 · Materi Inti 3', namaBab: 'Bab 3' },
    { babNomor: 4, ringkas: 'Bab 4 · Pengayaan', namaBab: 'Bab 4' },
  ]);

  const kelasTuntas = Boolean(ringkasan?.kelasTuntasMemenuhi);
  const adaData = (ringkasan?.sudahMengerjakanCount || 0) > 0;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: isSemput ? '1fr' : 'minmax(0, 1fr) 310px',
        gap: 18,
        alignItems: 'start',
      }}
    >
      {/* ==================== KOLOM KIRI: PAKET AKTIF & PROGRES SILABUS ==================== */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
        {/* SEKSI 1: PAKET AKTIF KELAS ANDA */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: 20,
            padding: '18px 20px',
            border: '1px solid #eae8df',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 900, color: '#141413' }}>
                Paket Latihan Aktif Anda ({mapelAktif})
              </h3>
              <div style={{ fontSize: 11.5, color: '#6b6a65', marginTop: 2 }}>
                Menampilkan khusus paket yang Anda terbitkan — tidak bercampur dengan tentor mapel lain.
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'inline-flex', background: '#f5f4ee', borderRadius: 99, padding: 2, border: '1px solid #e5e4dc' }}>
                <button
                  type="button"
                  onClick={() => onUbahSisiCetak(2)}
                  style={{
                    border: 'none',
                    borderRadius: 99,
                    padding: '4px 10px',
                    fontSize: 10.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                    background: sisiCetakTerbitan === 2 ? '#141413' : 'transparent',
                    color: sisiCetakTerbitan === 2 ? '#ffffff' : '#6b6a65',
                  }}
                >
                  ✂️ 2 Sisi
                </button>
                <button
                  type="button"
                  onClick={() => onUbahSisiCetak(1)}
                  style={{
                    border: 'none',
                    borderRadius: 99,
                    padding: '4px 10px',
                    fontSize: 10.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                    background: sisiCetakTerbitan === 1 ? '#141413' : 'transparent',
                    color: sisiCetakTerbitan === 1 ? '#ffffff' : '#6b6a65',
                  }}
                >
                  📄 1 Sisi
                </button>
              </div>
              <button
                type="button"
                onClick={() => onBukaTab('paket_saya')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ea580c',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Lihat Semua ({daftarTerbitanSaya.length}) →
              </button>
            </div>
          </div>

          {paketTampil.length === 0 ? (
            <div
              style={{
                background: '#f8f7f3',
                border: '1.5px dashed #d6d3c9',
                borderRadius: 16,
                padding: '28px 18px',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 8 }}>📦</div>
              <div style={{ fontSize: 14, fontWeight: 900, color: '#141413' }}>
                Belum Ada Paket {mapelAktif} yang Anda Terbitkan
              </div>
              <p style={{ fontSize: 12, color: '#6b6a65', maxWidth: 430, margin: '6px auto 14px', lineHeight: 1.5 }}>
                Mulai racik paket latihan Bab 1 dengan Asisten Astro AI atau pilih manual dari Bank Soal, lalu terbitkan langsung ke akun siswa {labelKelas}.
              </p>
              <button
                type="button"
                onClick={() => onBukaTab('bank')}
                style={{
                  background: '#141413',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 99,
                  padding: '10px 18px',
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                ✨ Racik & Terbitkan Paket Pertama →
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }}>
              {paketTampil.map((pkt, idx) => {
                const palet = warnaBanner[idx % warnaBanner.length];
                const isAktif = Boolean(pkt) && !pkt.dihapus && pkt.status !== 'dihapus' && pkt.status !== 'nonaktif' && pkt.terbuka !== false;
                const jmlSoal = pkt.totalSoal || pkt.jumlahSoal || pkt.daftarSoal?.length || 0;
                const putaran = Number(pkt.putaranKe || 1);
                return (
                  <div
                    key={pkt.id || pkt.docId || idx}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #eae8df',
                      borderRadius: 18,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      boxShadow: '0 2px 10px rgba(15, 23, 42, 0.03)',
                    }}
                  >
                    <div>
                      {/* Banner Pastel atas seperti referensi */}
                      <div
                        style={{
                          background: palet.bg,
                          borderRadius: 13,
                          padding: '12px 14px',
                          marginBottom: 10,
                          minHeight: 74,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          <span
                            style={{
                              display: 'inline-block',
                              background: palet.tagBg,
                              color: palet.tagColor,
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '3px 9px',
                              borderRadius: 99,
                              width: 'fit-content',
                            }}
                          >
                            {isAktif ? '🔓 Aktif di Siswa' : '🔒 Ditutup'} · {jmlSoal} Soal
                          </span>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            {pkt.kodePaketPendampingan && (
                              <span style={{ fontSize: 10, fontWeight: 900, fontFamily: 'monospace', color: '#1e293b', background: 'rgba(255,255,255,0.75)', padding: '2px 7px', borderRadius: 6 }}>
                                🏷️ {pkt.kodePaketPendampingan}
                              </span>
                            )}
                            {putaran > 1 && (
                              <span style={{ fontSize: 10, fontWeight: 900, color: '#0369a1', background: '#ffffff', padding: '2px 7px', borderRadius: 6 }}>
                                🔄 Putaran {putaran}
                              </span>
                            )}
                          </div>
                        </div>
                        <div style={{ fontSize: 30, opacity: 0.85, lineHeight: 1 }}>{palet.ikon}</div>
                      </div>

                      <div style={{ padding: '0 4px' }}>
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            color: '#6b6a65',
                            background: '#f5f4ee',
                            padding: '2px 8px',
                            borderRadius: 6,
                          }}
                        >
                          {pkt.jenjang || jenjangAktif} · {pkt.mapel || mapelAktif}
                        </span>
                        <h4
                          style={{
                            margin: '7px 0 6px',
                            fontSize: 14,
                            fontWeight: 900,
                            color: '#141413',
                            lineHeight: 1.35,
                          }}
                        >
                          {pkt.judulPaket || pkt.judul}
                        </h4>
                        <div style={{ fontSize: 11, color: '#6b6a65', marginBottom: 12 }}>
                          Terbit {pkt.tanggalTerbit ? new Date(pkt.tanggalTerbit).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Baru saja'}
                        </div>
                      </div>
                    </div>

                    {/* Baris Tombol Aksi Rapi */}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid #f1f0ea' }}>
                      <button
                        type="button"
                        onClick={() => onBukaAnalitikPaket(pkt)}
                        style={{
                          flex: '1 1 92px',
                          background: '#141413',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: 99,
                          padding: '7px 10px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        📊 Analitik
                      </button>
                      <button
                        type="button"
                        onClick={() => onCetakSiswa(pkt)}
                        style={{
                          background: '#f5f4ee',
                          color: '#141413',
                          border: '1px solid #e5e4dc',
                          borderRadius: 99,
                          padding: '7px 10px',
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                        title={`Cetak lembar gunting-tempel (${sisiCetakTerbitan} sisi)`}
                      >
                        ✂️ Cetak
                      </button>
                      <button
                        type="button"
                        onClick={() => onCetakKunci(pkt)}
                        style={{
                          background: '#fff1f2',
                          color: '#b91c1c',
                          border: '1px solid #fecdd3',
                          borderRadius: 99,
                          padding: '7px 10px',
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                        title="Cetak kunci & pembahasan tentor"
                      >
                        🔑
                      </button>
                      <button
                        type="button"
                        onClick={() => onBukaUlangPutaran(pkt)}
                        style={{
                          background: '#e0f2fe',
                          color: '#0369a1',
                          border: '1px solid #bae6fd',
                          borderRadius: 99,
                          padding: '7px 10px',
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                        title={`Buka Putaran ${putaran + 1} (soal sama untuk seluruh kelas)`}
                      >
                        🔁 P{putaran + 1}
                      </button>
                      <button
                        type="button"
                        onClick={() => onTelaahPaket(pkt)}
                        style={{
                          background: '#eef2ff',
                          color: '#4338ca',
                          border: '1px solid #c7d2fe',
                          borderRadius: 99,
                          padding: '7px 10px',
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                        title="Telaah isi soal & kunci"
                      >
                        👁️
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SEKSI 2: ALUR SILABUS & KETUNTASAN MATERI (seperti "In progress learning content") */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: 20,
            padding: '18px 20px',
            border: '1px solid #eae8df',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 900, color: '#141413' }}>
                Alur Materi & Ketuntasan Kelas ({mapelAktif})
              </h3>
              <div style={{ fontSize: 11.5, color: '#6b6a65', marginTop: 2 }}>
                Prinsip Belajar Tuntas: Bab berikutnya baru dibuka setelah mayoritas kelas mencapai KKM ≥ 75.
              </div>
            </div>
            <button
              type="button"
              onClick={() => onBukaTab('analitik')}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#ea580c',
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Buka Bagan Lengkap →
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {babRoadmap.map((bab, idx) => {
              const isBab1 = idx === 0;
              const isBab2 = idx === 1;
              const persen = isBab1 ? (adaData ? ringkasan.persenKetuntasan : 0) : 0;
              const terbuka = isBab1 || (isBab2 && kelasTuntas);
              const ikonList = [
                { ic: '📘', bg: '#dcfce7' },
                { ic: '📐', bg: '#ede9fe' },
                { ic: '📊', bg: '#ffedd5' },
                { ic: '🧪', bg: '#e0f2fe' },
              ];
              const ikonCfg = ikonList[idx % ikonList.length];
              const statusTeks = isBab1
                ? (kelasTuntas ? 'Tuntas · Siap Lanjut' : (adaData ? 'Tahan & Bedah' : 'Belum Ada Nilai'))
                : (terbuka ? 'Terbuka' : 'Terkunci');

              return (
                <div
                  key={bab.namaBab || idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                    padding: '12px 14px',
                    borderRadius: 15,
                    border: isBab1 ? '1.5px solid #fed7aa' : '1px solid #eeece4',
                    background: isBab1 && !kelasTuntas && adaData ? '#fffbf5' : '#ffffff',
                    opacity: terbuka ? 1 : 0.7,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 220px', minWidth: 0 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        background: ikonCfg.bg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 18,
                        flexShrink: 0,
                      }}
                    >
                      {terbuka ? ikonCfg.ic : '🔒'}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span style={{ fontSize: 10, fontWeight: 800, color: '#6b6a65', background: '#f5f4ee', padding: '2px 7px', borderRadius: 99 }}>
                        Pekan {idx + 1} · {mapelAktif}
                      </span>
                      <div style={{ fontSize: 13.5, fontWeight: 900, color: '#141413', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {bab.ringkas || bab.namaBab}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 86 }}>
                      <RingProgresMini
                        persen={persen}
                        warna={persen >= 75 ? '#16a34a' : (persen > 0 ? '#f97316' : '#cbd5e1')}
                      />
                      <div>
                        <div style={{ fontSize: 10, color: '#6b6a65' }}>Tuntas</div>
                        <div style={{ fontSize: 12.5, fontWeight: 900, color: '#141413' }}>{persen}%</div>
                      </div>
                    </div>

                    <div style={{ minWidth: 96 }}>
                      <div style={{ fontSize: 10, color: '#6b6a65' }}>Status Kelas</div>
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: isBab1 && !kelasTuntas && adaData ? '#c2410c' : (terbuka ? '#0f766e' : '#64748b') }}>
                        {statusTeks}
                      </div>
                    </div>

                    {isBab1 && !kelasTuntas && adaData ? (
                      <button
                        type="button"
                        onClick={() => onRacikPaketBaruSoalBeda(1, 'semua', bab.namaBab)}
                        style={{
                          background: '#ea580c',
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: 99,
                          padding: '7px 14px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        ✨ Soal Baru
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!terbuka}
                        onClick={() => onRacikBab(bab.namaBab || bab.ringkas)}
                        style={{
                          background: terbuka ? '#ffffff' : '#f1f5f9',
                          color: terbuka ? '#141413' : '#94a3b8',
                          border: terbuka ? '1.5px solid #d6d3c9' : '1px solid #e2e8f0',
                          borderRadius: 99,
                          padding: '7px 14px',
                          fontSize: 11.5,
                          fontWeight: 800,
                          cursor: terbuka ? 'pointer' : 'not-allowed',
                        }}
                      >
                        {terbuka ? 'Racik Soal' : 'Terkunci'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ==================== KOLOM KANAN: PROFIL TENTOR & DONUT KETUNTASAN LIVE ==================== */}
      <div
        style={{
          background: '#efeee8',
          borderRadius: 22,
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          border: '1px solid #e5e3da',
        }}
      >
        {/* Kartu Profil Tentor */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: 18,
            padding: '16px 14px',
            textAlign: 'center',
            border: '1px solid #eae8df',
          }}
        >
          {fotoGuru && !fotoGagal ? (
            <img
              src={fotoGuru}
              alt={namaGuru}
              onError={() => setFotoGagal(true)}
              style={{
                width: 68,
                height: 68,
                borderRadius: '50%',
                objectFit: 'cover',
                display: 'block',
                margin: '0 auto 10px',
                border: '3px solid #ffffff',
                boxShadow: '0 6px 16px rgba(15, 23, 42, 0.16)',
              }}
            />
          ) : (
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #0d9488 0%, #6366f1 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 21,
                fontWeight: 900,
                margin: '0 auto 10px',
                boxShadow: '0 6px 16px rgba(13, 148, 136, 0.25)',
              }}
            >
              {inisialNama(namaGuru)}
            </div>
          )}
          <div style={{ fontSize: 15, fontWeight: 900, color: '#141413' }}>{namaGuru}</div>
          <div style={{ fontSize: 11.5, color: '#6b6a65', marginTop: 2 }}>
            Tentor {mapelAktif} · {jenjangAktif}
          </div>
          <div
            style={{
              marginTop: 8,
              display: 'inline-block',
              fontSize: 10,
              fontWeight: 800,
              color: '#0f766e',
              background: '#f0fdfa',
              border: '1px solid #99f6e4',
              padding: '3px 9px',
              borderRadius: 99,
            }}
          >
            🛡️ Ruang Kerja Khusus {mapelAktif}
          </div>
        </div>

        {/* 3 Mini Stat Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {[
            { ic: '📦', val: daftarTerbitanSaya.length, label: 'Paket Anda' },
            { ic: '👥', val: ringkasan?.totalSiswa || 0, label: 'Siswa 9' },
            { ic: '✅', val: ringkasan?.sudahMengerjakanCount || 0, label: 'Selesai' },
          ].map((st) => (
            <div
              key={st.label}
              style={{
                background: '#ffffff',
                borderRadius: 14,
                padding: '10px 6px',
                textAlign: 'center',
                border: '1px solid #eae8df',
              }}
            >
              <div style={{ fontSize: 14 }}>{st.ic}</div>
              <div style={{ fontSize: 17, fontWeight: 900, color: '#141413', marginTop: 2 }}>{st.val}</div>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#6b6a65' }}>{st.label}</div>
            </div>
          ))}
        </div>

        {/* Kartu Donut Chart Ketuntasan Live */}
        <div
          style={{
            background: '#ffffff',
            borderRadius: 18,
            padding: '14px 14px 16px',
            border: '1px solid #eae8df',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#6b6a65' }}>Rata-rata Kelas</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                <span style={{ fontSize: 22, fontWeight: 900, color: '#141413' }}>
                  {adaData ? `${ringkasan.rataRataSkor}` : '-'}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 99,
                    background: kelasTuntas ? '#dcfce7' : (adaData ? '#ffedd5' : '#f1f5f9'),
                    color: kelasTuntas ? '#15803d' : (adaData ? '#c2410c' : '#475569'),
                  }}
                >
                  {kelasTuntas ? '👍 Siap Bab 2' : (adaData ? '⚠️ Tahan Bab 1' : '⏳ Menunggu')}
                </span>
              </div>
            </div>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: '#475569', background: '#f5f4ee', padding: '3px 8px', borderRadius: 99 }}>
              KKM 75
            </span>
          </div>

          <DonutKetuntasanSvg ringkasan={ringkasan} />
        </div>

        {/* 2 Kartu Aksi Cepat Bawah */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div
            style={{
              background: '#ffffff',
              borderRadius: 16,
              padding: 12,
              border: '1px solid #eae8df',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div>
              <div style={{ fontSize: 16 }}>⚠️</div>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#141413', marginTop: 2 }}>
                {ringkasan?.butuhRemedialCount || 0}
              </div>
              <div style={{ fontSize: 10.5, color: '#6b6a65' }}>Belum Tuntas</div>
            </div>
            <button
              type="button"
              onClick={() => onBukaTab('analitik')}
              style={{
                width: '100%',
                background: '#f5f4ee',
                border: '1px solid #e5e4dc',
                borderRadius: 99,
                padding: '6px 8px',
                fontSize: 11,
                fontWeight: 800,
                color: '#141413',
                cursor: 'pointer',
              }}
            >
              Lihat Analitik
            </button>
          </div>

          <div
            style={{
              background: '#ffffff',
              borderRadius: 16,
              padding: 12,
              border: '1px solid #eae8df',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div>
              <div style={{ fontSize: 16 }}>🗂️</div>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#141413', marginTop: 2 }}>
                {totalBankSoalMapel}
              </div>
              <div style={{ fontSize: 10.5, color: '#6b6a65' }}>Soal {mapelAktif}</div>
            </div>
            <button
              type="button"
              onClick={() => onBukaTab('bank')}
              style={{
                width: '100%',
                background: '#f5f4ee',
                border: '1px solid #e5e4dc',
                borderRadius: 99,
                padding: '6px 8px',
                fontSize: 11,
                fontWeight: 800,
                color: '#141413',
                cursor: 'pointer',
              }}
            >
              Racik Soal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
