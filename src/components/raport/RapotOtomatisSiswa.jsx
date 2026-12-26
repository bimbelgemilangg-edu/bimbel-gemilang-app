// src/components/raport/RapotOtomatisSiswa.jsx
// ============================================================
// RAPOR DIGITAL SISWA — UI/UX Modern & Mobile-First
// Selaras 100% dengan PDF Rapor Orang Tua (raportCetak.js):
//   - Header eksekutif navy-indigo dengan foto, kelas, pemilih periode, & unduh PDF resmi
//   - Ringkasan KPI (Akademik, Sikap & Proses, Kehadiran, Try Out Akbar TKA)
//   - Kartu Nilai per Mata Pelajaran + 3 Nilai Resmi Tentor + Catatan Tentor (rapi & expandable)
//   - Bagian khusus Hasil Try Out Akbar & Paket Pendampingan TKA lengkap rincian subtes
//   - Profil 5 Dimensi Belajar lengkap (tanpa "belum terukur" / label teknis v1)
// ============================================================
import React, { useState } from 'react';
import {
  Brain, Lightbulb, Target, Clock, Zap, ShieldCheck, TrendingUp,
  Printer, ChevronDown, ChevronUp, Trophy, BookOpen, CheckCircle2,
  Award, Sparkles, GraduationCap,
} from 'lucide-react';
import {
  poinSparkline, warnaStatusTopik, warnaPredikatHuruf, DIMENSI_LABEL, DIMENSI_KEYS,
  poinRadar, seriRadarDariModel, WARNA_RADAR_GLOBAL,
  petaTampil, rekomendasiTampil, deskripsiMapel,
  htmlRaportSiswa, judulCetakRaport,
} from '../../utils/raportCetak';
import { predikatDariNilai } from '../../utils/raportOtomatis';
import { narasiCapaianSiswa, normalisasiAliasMapel } from '../../utils/laporanBelajar';
import { kodeKurikulumDariNama } from '../../utils/identitasMapel';
import { cetakLewatIframe } from '../../utils/kwitansi';

const fmt = (n) => (Number.isFinite(Number(n)) ? Number(n) : '—');

const dimensiIkon = (k) => ({
  pemahaman: <Brain size={15} />,
  analisis: <Lightbulb size={15} />,
  ketelitian: <Target size={15} />,
  waktu: <Clock size={15} />,
  dayaTangkap: <Zap size={15} />,
}[k] || null);

const DESKRIPSI_DIMENSI = {
  pemahaman: 'Penguasaan konsep inti & penerapan materi pada soal.',
  analisis: 'Kemampuan memecahkan soal penalaran & studi kasus.',
  ketelitian: 'Konsistensi akurasi pengerjaan evaluasi & latihan.',
  waktu: 'Kedisiplinan belajar, kehadiran, & manajemen waktu.',
  dayaTangkap: 'Kecepatan perkembangan & partisipasi aktif di kelas.',
};

function warnaSkor(v) {
  if (!Number.isFinite(v)) return '#64748b';
  if (v >= 85) return '#15803d';
  if (v >= 75) return '#1d4ed8';
  if (v >= 65) return '#b45309';
  return '#7c3aed';
}

function latarPredikat(huruf) {
  return ({ A: '#dcfce7', B: '#dbeafe', C: '#fef3c7', D: '#f3e8ff' }[huruf] || '#f1f5f9');
}

function kunciMapelSama(kode, nama) {
  const a1 = normalisasiAliasMapel(kode);
  if (a1) return a1;
  const a2 = normalisasiAliasMapel(nama);
  if (a2) return a2;
  const kk = kodeKurikulumDariNama(nama || kode);
  if (kk) return normalisasiAliasMapel(kk) || kk;
  return String(kode || nama || '').toLowerCase().trim();
}

function bersihkanIstilah(teks) {
  return String(teks || '')
    .replace(/\bKuis\s+AI\b/gi, 'Kuis Kelas')
    .replace(/\bSoal\s+AI\b/gi, 'Soal Latihan')
    .replace(/\bAsisten\s+AI\b/gi, 'Sistem Evaluasi')
    .replace(/\bAI\b/g, 'Evaluasi');
}

function inisialNama(nama) {
  const kata = String(nama || 'S').trim().split(/\s+/);
  return ((kata[0]?.[0] || '') + (kata[1]?.[0] || '')).toUpperCase() || 'S';
}

/** Sparkline Tren Skor Harian */
function SparklineTren({ trenHarian, lebar }) {
  const s = poinSparkline(trenHarian, { lebar, tinggi: 52 });
  if (!s) return null;
  return (
    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 12px' }}>
      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Grafik Tren Evaluasi</div>
      <svg width="100%" viewBox={`0 0 ${s.lebar} ${s.tinggi + 14}`} style={{ maxWidth: s.lebar, display: 'block' }} role="img" aria-label="Tren skor harian">
        <polyline fill="none" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" points={s.points} />
        <circle cx={s.terakhir.x} cy={s.terakhir.y} r="3.6" fill="#2563eb" />
        <text x={s.pertama.x} y={s.tinggi + 11} fontSize="8.5" fill="#64748b">{s.pertama.tanggal}</text>
        <text x={Math.min(s.terakhir.x, s.lebar - 8)} y={s.tinggi + 11} fontSize="8.5" fontWeight="700" fill="#1e3a8a" textAnchor="end">{`${s.terakhir.tanggal} · ${s.terakhir.skor}`}</text>
      </svg>
      <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 4 }}>
        {s.jumlah} aktivitas tercatat · terendah <b>{s.min}</b> · tertinggi <b>{s.max}</b>
      </div>
    </div>
  );
}

/** Bagan Jaring Laba-Laba 5 Dimensi Lengkap (bebas label terpotong & bebas "belum terukur") */
function RadarDimensi({ seri, isMobile }) {
  const g = poinRadar(seri, { ukuran: isMobile ? 205 : 230, marginX: 58, marginY: 26 });
  if (!g) return null;
  const sudut = (i) => ((-90 + (i * 360) / g.sumbu.length) * Math.PI) / 180;
  return (
    <div style={{ textAlign: 'center' }}>
      <svg
        width="100%"
        viewBox={`0 0 ${g.lebar} ${g.tinggi}`}
        style={{ maxWidth: isMobile ? 320 : 350, margin: '0 auto', display: 'block' }}
        role="img"
        aria-label="Profil 5 Dimensi Belajar"
      >
        {g.cincin.map((pct) => (
          <polygon
            key={pct}
            points={g.sumbu.map((_, i) => {
              const r = (pct / 100) * g.R;
              return `${Math.round((g.pusat.x + Math.cos(sudut(i)) * r) * 10) / 10},${Math.round((g.pusat.y + Math.sin(sudut(i)) * r) * 10) / 10}`;
            }).join(' ')}
            fill="none"
            stroke="#e2e8f0"
          />
        ))}
        {g.sumbu.map((a) => (
          <line key={a.key} x1={g.pusat.x} y1={g.pusat.y} x2={a.xUjung} y2={a.yUjung} stroke="#cbd5e1" />
        ))}
        {g.seri.map((x) => (
          <g key={x.label}>
            {x.bisaPoligon && (
              <polygon
                points={x.points}
                fill={x.warna}
                fillOpacity={x.tebal ? 0.14 : 0.04}
                stroke={x.warna}
                strokeWidth={x.tebal ? 2.5 : 1.4}
              />
            )}
            {x.poin.map((p) => (
              <circle key={p.key} cx={p.x} cy={p.y} r={x.tebal ? 2.8 : 1.8} fill={x.warna} />
            ))}
            {x.tebal && x.poin.map((p) => {
              const dx = p.x - g.pusat.x;
              const dy = p.y - g.pusat.y;
              const len = Math.hypot(dx, dy) || 1;
              const offsetDist = p.nilai >= 82 ? -11 : 11;
              return (
                <text
                  key={p.key}
                  x={p.x + (dx / len) * offsetDist}
                  y={p.y + (dy / len) * offsetDist + 3}
                  fontSize="8.8"
                  fontWeight="800"
                  fill={WARNA_RADAR_GLOBAL}
                  textAnchor="middle"
                >
                  {Math.round(p.nilai)}
                </text>
              );
            })}
          </g>
        ))}
        {g.sumbu.map((a) => (
          <text key={a.key} x={a.xLabel} y={a.yLabel} fontSize="10" fontWeight="700" fill="#1e293b" textAnchor={a.anchor}>
            {a.label}
          </text>
        ))}
      </svg>

      {/* Legenda ringkas tanpa teks teknis */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: 8 }}>
        {g.seri.map((x) => (
          <span
            key={x.label}
            style={{
              fontSize: 10.5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              color: '#1e293b',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              padding: '3px 8px',
              borderRadius: 999,
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ width: 9, height: 9, borderRadius: 3, background: x.warna, display: 'inline-block', flexShrink: 0 }} />
            <span style={{ fontWeight: x.tebal ? 700 : 500 }}>{x.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

const gayaKartu = {
  background: '#ffffff',
  borderRadius: 18,
  padding: 16,
  border: '1px solid #e2e8f0',
  marginBottom: 14,
  boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
};

export default function RapotOtomatisSiswa({
  grup = [],
  isMobile = false,
  capaianPerPeriode = {},
  hasilTryoutAkbar = [],
  hasilPendampinganTka = [],
  profilSiswa = {},
}) {
  const [periodeSel, setPeriodeSel] = useState(null);
  const [mapelTerbuka, setMapelTerbuka] = useState({});

  const entri = grup.find((g) => g.periode === periodeSel) || grup[0] || null;
  if (!entri) return null;

  const proses = entri.proses || {};
  const akademik = entri.akademik || [];
  const laporanPeriode = capaianPerPeriode[entri.periode] || [];

  const mapelLayak = akademik.filter((d) => Number.isFinite(Number(d.nilai_akhir)));
  const rataFallback = mapelLayak.length
    ? Math.round((mapelLayak.reduce((s, d) => s + Number(d.nilai_akhir), 0) / mapelLayak.length) * 10) / 10
    : null;
  const rataAkademik = Number.isFinite(Number(proses.rataRataAkademik)) ? Number(proses.rataRataAkademik) : rataFallback;
  const predikatAkademik = predikatDariNilai(rataAkademik);

  const nilaiProses = Number.isFinite(Number(proses.nilai_akhir)) ? Number(proses.nilai_akhir) : null;
  const predikatProses = (proses && proses.predikat) || predikatDariNilai(nilaiProses);

  const dp = proses.detail_proses || {};
  const kh = dp.kehadiran || {};
  const ig = dp.integritas || {};
  const rj = proses.rekam_jejak_harian || dp.rekam_jejak_harian || null;
  const petaTopik = proses.petaTopik || [];
  const rekomendasi = rekomendasiTampil(petaTopik);
  const trenHarian = proses.trenHarian || [];

  // Hitung 5 dimensi utuh menggunakan mesin yang sama dengan PDF Orang Tua (zero "belum terukur")
  const { seri: seriRadar, dimensiGlobal } = seriRadarDariModel({
    proses,
    akademik,
    laporanGuru: laporanPeriode,
  });

  // Peta capaian tentor per mapel kanonik agar bisa dipasang rapi di dalam setiap kartu mapel
  const lapByMapel = new Map();
  laporanPeriode.forEach((lap) => {
    const k = kunciMapelSama(lap.kodeMapel, lap.namaMapel);
    if (k && !lapByMapel.has(k)) lapByMapel.set(k, lap);
  });

  const toTerbaik = hasilTryoutAkbar.length
    ? [...hasilTryoutAkbar].sort((a, b) => (b.skor ?? b.skorPersen ?? 0) - (a.skor ?? a.skorPersen ?? 0))[0]
    : null;

  const namaSiswa = profilSiswa.nama || localStorage.getItem('studentName') || entri.studentName || 'Siswa';
  const sidSiswa = profilSiswa.studentId || localStorage.getItem('studentId') || entri.studentId || '';
  const kelasSiswa = profilSiswa.kelas || localStorage.getItem('studentKelas') || '';
  const jenjangSiswa = profilSiswa.jenjang || '';
  const programSiswa = profilSiswa.program || 'Reguler';
  const fotoUrl = profilSiswa.fotoUrl || localStorage.getItem('studentFotoUrl') || '';

  const toggleMapel = (key) => {
    setMapelTerbuka((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleUnduhPdf = () => {
    cetakLewatIframe(
      htmlRaportSiswa({
        dokAkademik: akademik,
        dokProses: proses,
        laporanGuru: laporanPeriode,
        hasilTryoutAkbar,
        hasilPendampinganTka,
        identitas: {
          nama: namaSiswa,
          studentId: sidSiswa,
          kelas: kelasSiswa || '—',
          jenjang: jenjangSiswa,
          program: programSiswa,
          fotoUrl,
        },
      }),
      judulCetakRaport({ nama: namaSiswa, periode: entri.periode })
    );
  };

  const adaTka = hasilTryoutAkbar.length > 0 || hasilPendampinganTka.length > 0;
  const materiKelas = Array.isArray(rj?.materiList) ? rj.materiList : [];
  const catatanSesi = Array.isArray(rj?.catatanSesi) ? rj.catatanSesi : [];

  return (
    <div>
      {/* ===== 1. HERO HEADER EKSEKUTIF ===== */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 62%, #2563eb 100%)',
          borderRadius: 20,
          padding: isMobile ? '18px 16px' : '22px 24px',
          color: '#ffffff',
          marginBottom: 14,
          position: 'relative',
          overflow: 'hidden',
          boxShadow: '0 8px 24px rgba(30, 58, 138, 0.22)',
        }}
      >
        <div style={{ position: 'absolute', top: -28, right: -28, width: 130, height: 130, borderRadius: '50%', background: 'rgba(255,255,255,0.06)' }} />
        <div style={{ position: 'absolute', bottom: -40, left: -24, width: 120, height: 120, borderRadius: '50%', background: 'rgba(245,158,11,0.12)' }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, position: 'relative', flexWrap: 'wrap' }}>
          {/* Foto / Avatar Siswa */}
          <div
            style={{
              width: isMobile ? 52 : 60,
              height: isMobile ? 52 : 60,
              borderRadius: 16,
              overflow: 'hidden',
              border: '2px solid rgba(255,255,255,0.35)',
              background: 'rgba(255,255,255,0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 20,
              fontWeight: 800,
              color: '#fff',
              flexShrink: 0,
            }}
          >
            {fotoUrl ? (
              <img src={fotoUrl} alt={namaSiswa} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              inisialNama(namaSiswa)
            )}
          </div>

          <div style={{ flex: '1 1 180px', minWidth: 0 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', color: '#fde68a', display: 'flex', alignItems: 'center', gap: 5 }}>
              <GraduationCap size={13} /> Rapor Digital · Bimbingan Belajar Gemilang
            </div>
            <h2 style={{ margin: '3px 0 4px', fontSize: isMobile ? 17 : 20, fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
              {namaSiswa}
            </h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 11.5, color: '#dbeafe' }}>
              {kelasSiswa && (
                <span style={{ background: 'rgba(255,255,255,0.15)', padding: '2px 9px', borderRadius: 999, fontWeight: 700 }}>
                  {kelasSiswa}
                </span>
              )}
              {sidSiswa && <span style={{ opacity: 0.85 }}>{sidSiswa}</span>}
              <span style={{ opacity: 0.85 }}>· {entri.labelManusiawi}</span>
            </div>
          </div>

          {/* Tombol Unduh PDF Rapor Resmi */}
          <button
            type="button"
            onClick={handleUnduhPdf}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              padding: isMobile ? '10px 14px' : '10px 16px',
              width: isMobile ? '100%' : 'auto',
              borderRadius: 12,
              background: '#f59e0b',
              color: '#0f172a',
              border: 'none',
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.35)',
            }}
          >
            <Printer size={15} /> Unduh PDF Rapor Resmi
          </button>
        </div>

        {/* Pemilih Periode (bila lebih dari 1) */}
        {grup.length > 1 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 14, position: 'relative' }}>
            {grup.map((g) => {
              const aktif = g.periode === entri.periode;
              return (
                <button
                  key={g.periode}
                  type="button"
                  onClick={() => setPeriodeSel(g.periode)}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 999,
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: aktif ? '1px solid #ffffff' : '1px solid rgba(255,255,255,0.28)',
                    background: aktif ? '#ffffff' : 'rgba(255,255,255,0.1)',
                    color: aktif ? '#1e3a8a' : '#e0e7ff',
                  }}
                >
                  {g.labelManusiawi}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ===== 2. RINGKASAN KPI (2x2 di HP, 4 kolom di Desktop) ===== */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : `repeat(${toTerbaik ? 4 : 3}, minmax(0, 1fr))`,
          gap: 10,
          marginBottom: 14,
        }}
      >
        {/* Rata-rata Akademik */}
        <div style={{ background: '#ffffff', border: '1px solid #dbeafe', borderRadius: 16, padding: '13px 12px', boxShadow: '0 2px 8px rgba(15,23,42,0.03)' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.3px' }}>Rata-Rata Akademik</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
            <span style={{ fontSize: 28, fontWeight: 900, color: warnaPredikatHuruf(predikatAkademik.huruf), lineHeight: 1 }}>
              {fmt(rataAkademik)}
            </span>
            {predikatAkademik.huruf !== '—' && (
              <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: latarPredikat(predikatAkademik.huruf), color: warnaPredikatHuruf(predikatAkademik.huruf) }}>
                {predikatAkademik.huruf}
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
            {predikatAkademik.label && predikatAkademik.huruf !== '—' ? predikatAkademik.label : `${mapelLayak.length} mapel dinilai`}
          </div>
        </div>

        {/* Sikap & Proses */}
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 16, padding: '13px 12px', boxShadow: '0 2px 8px rgba(15,23,42,0.03)' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.3px' }}>Sikap &amp; Proses</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
            <span style={{ fontSize: 28, fontWeight: 900, color: warnaPredikatHuruf(predikatProses.huruf), lineHeight: 1 }}>
              {fmt(nilaiProses)}
            </span>
            {predikatProses.huruf !== '—' && (
              <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: latarPredikat(predikatProses.huruf), color: warnaPredikatHuruf(predikatProses.huruf) }}>
                {predikatProses.huruf}
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
            {predikatProses.label && predikatProses.huruf !== '—' ? predikatProses.label : 'Terpantau aktif'}
          </div>
        </div>

        {/* Kehadiran Kelas */}
        <div style={{ background: '#ffffff', border: '1px solid #dcfce7', borderRadius: 16, padding: '13px 12px', boxShadow: '0 2px 8px rgba(15,23,42,0.03)' }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#166534', textTransform: 'uppercase', letterSpacing: '.3px' }}>Kehadiran Kelas</div>
          <div style={{ fontSize: 26, fontWeight: 900, color: '#15803d', lineHeight: 1, marginTop: 6 }}>
            {kh.total ? `${fmt(kh.persenHadir)}%` : 'Aktif'}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 5 }}>
            {kh.total ? `${kh.hadir} dari ${kh.total} sesi hadir` : 'Terpantau tentor'}
          </div>
        </div>

        {/* Try Out Akbar TKA (bila ada) */}
        {toTerbaik && (
          <div style={{ background: 'linear-gradient(180deg, #f0fdfa 0%, #ffffff 100%)', border: '1px solid #99f6e4', borderRadius: 16, padding: '13px 12px', boxShadow: '0 2px 8px rgba(15,118,110,0.06)' }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0f766e', textTransform: 'uppercase', letterSpacing: '.3px' }}>Try Out Akbar TKA</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
              <span style={{ fontSize: 26, fontWeight: 900, color: '#0f766e', lineHeight: 1 }}>
                {fmt(toTerbaik.skor ?? toTerbaik.skorPersen)}
              </span>
              {toTerbaik.skorPersen != null && toTerbaik.skor != null && (
                <span style={{ fontSize: 11, fontWeight: 700, color: '#0d9488' }}>({toTerbaik.skorPersen}/100)</span>
              )}
            </div>
            <div style={{ fontSize: 11, color: '#0f766e', marginTop: 5, opacity: 0.85 }}>
              {toTerbaik.totalSoal ? `${toTerbaik.totalBenar}/${toTerbaik.totalSoal} benar` : toTerbaik.tanggalLabel}
            </div>
          </div>
        )}
      </div>

      {/* ===== 3. NILAI & EVALUASI PER MATA PELAJARAN ===== */}
      <div style={gayaKartu}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, background: '#eef2ff', color: '#4338ca', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BookOpen size={16} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>Nilai Per Mata Pelajaran</h3>
              <div style={{ fontSize: 11, color: '#64748b' }}>Ketuk mata pelajaran untuk melihat catatan &amp; capaian tentor</div>
            </div>
          </div>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#4338ca', background: '#eef2ff', padding: '4px 10px', borderRadius: 999 }}>
            {akademik.length} Mapel
          </span>
        </div>

        {akademik.length === 0 ? (
          <div style={{ fontSize: 12.5, color: '#64748b', padding: '14px 12px', background: '#f8fafc', borderRadius: 12, textAlign: 'center' }}>
            Nilai mata pelajaran sedang dalam proses rekap oleh tentor pendamping.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {akademik.map((d) => {
              const kMapel = kunciMapelSama(d.mapelKode || d.kode, d.mapel || d.nama);
              const lap = lapByMapel.get(kMapel) || null;
              const nilai = Number.isFinite(Number(d.nilai_akhir)) ? Number(d.nilai_akhir) : null;
              const pred = d.predikat?.huruf ? d.predikat : predikatDariNilai(nilai);
              const punya3 = Array.isArray(d.nilaiResmiTiga) && d.nilaiResmiTiga.length > 0;
              const terbuka = !!mapelTerbuka[kMapel];
              const narasiTentor = lap ? narasiCapaianSiswa(lap, {}) : '';
              const cap = lap?.capaian || {};
              const chipCapaian = [
                { label: 'Pemahaman', p: cap.pemahaman?.predikat },
                { label: 'Keaktifan', p: cap.keaktifan?.predikat },
                { label: 'Sikap', p: cap.sikap?.predikat },
                { label: 'Perkembangan', p: cap.perkembangan?.predikat },
              ].filter((c) => c.p);

              return (
                <div
                  key={`${kMapel}-${d.periode || entri.periode}`}
                  style={{
                    borderRadius: 14,
                    border: terbuka ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                    background: terbuka ? '#f8fbff' : '#ffffff',
                    overflow: 'hidden',
                    transition: 'border-color 0.15s ease',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleMapel(kMapel)}
                    style={{
                      width: '100%',
                      border: 'none',
                      background: 'transparent',
                      padding: '12px 14px',
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'block',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 800, fontSize: 14, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>{d.mapel}</span>
                          {lap && (
                            <span style={{ fontSize: 10, fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '1px 7px', borderRadius: 999 }}>
                              ✓ Evaluasi Tentor
                            </span>
                          )}
                        </div>
                        {/* Progress bar nilai */}
                        <div style={{ height: 6, borderRadius: 999, background: '#e2e8f0', marginTop: 8, overflow: 'hidden' }}>
                          <div
                            style={{
                              height: '100%',
                              width: `${nilai !== null ? Math.max(4, Math.min(100, nilai)) : 0}%`,
                              borderRadius: 999,
                              background: warnaSkor(nilai),
                            }}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 22, fontWeight: 900, color: warnaPredikatHuruf(pred.huruf), lineHeight: 1 }}>
                            {fmt(nilai)}
                          </div>
                          {pred.huruf !== '—' && (
                            <span style={{ fontSize: 10, fontWeight: 800, color: warnaPredikatHuruf(pred.huruf), background: latarPredikat(pred.huruf), padding: '1px 7px', borderRadius: 999, display: 'inline-block', marginTop: 3 }}>
                              Predikat {pred.huruf}
                            </span>
                          )}
                        </div>
                        <div style={{ color: '#94a3b8' }}>
                          {terbuka ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                        </div>
                      </div>
                    </div>

                    {/* 3 Nilai Resmi Tentor pills */}
                    {punya3 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 9 }}>
                        {d.nilaiResmiTiga.map((item, idx) => (
                          <span
                            key={idx}
                            style={{
                              fontSize: 10.5,
                              padding: '3px 8px',
                              borderRadius: 8,
                              background: '#f0fdfa',
                              border: '1px solid #99f6e4',
                              color: '#0f766e',
                              fontWeight: 600,
                            }}
                          >
                            #{idx + 1} {bersihkanIstilah(item.judul || 'Evaluasi')}: <b>{fmt(item.skor)}</b>
                          </span>
                        ))}
                      </div>
                    )}
                  </button>

                  {/* Detail expandable: 4 Capaian Tentor + Narasi Evaluasi */}
                  {terbuka && (
                    <div style={{ padding: '0 14px 14px', borderTop: '1px dashed #dbeafe' }}>
                      {chipCapaian.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                          {chipCapaian.map((c) => (
                            <span
                              key={c.label}
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '3px 9px',
                                borderRadius: 999,
                                background: latarPredikat(c.p),
                                color: warnaPredikatHuruf(c.p),
                              }}
                            >
                              {c.label}: {c.p}
                            </span>
                          ))}
                        </div>
                      )}

                      {narasiTentor ? (
                        <div style={{ marginTop: 10, padding: '10px 12px', background: '#ffffff', border: '1px solid #dbeafe', borderLeft: '3.5px solid #2563eb', borderRadius: 10, fontSize: 12.2, color: '#1e293b', lineHeight: 1.6 }}>
                          <div style={{ fontSize: 11, fontWeight: 800, color: '#1e3a8a', marginBottom: 4 }}>
                            Catatan Evaluasi Tentor{lap?.namaGuru ? ` · ${lap.namaGuru}` : ''}
                          </div>
                          {bersihkanIstilah(narasiTentor)}
                        </div>
                      ) : (
                        <div style={{ marginTop: 10, fontSize: 12, color: '#475569', lineHeight: 1.55 }}>
                          {bersihkanIstilah(deskripsiMapel(d))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ===== 4. HASIL TRY OUT AKBAR & PENDAMPINGAN TKA ===== */}
      {adaTka && (
        <div style={{ ...gayaKartu, borderColor: '#99f6e4', background: 'linear-gradient(180deg, #f0fdfa 0%, #ffffff 32%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#0d9488', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Trophy size={17} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>Try Out Akbar &amp; Pendampingan TKA</h3>
              <div style={{ fontSize: 11, color: '#0f766e' }}>Terkoneksi otomatis dengan hasil ujian CBT &amp; kelas pendampingan</div>
            </div>
          </div>

          {hasilTryoutAkbar.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: hasilPendampinganTka.length > 0 ? 14 : 0 }}>
              {hasilTryoutAkbar.map((t, i) => (
                <div
                  key={t.id || i}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #ccfbf1',
                    borderRadius: 14,
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 180px' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 800, color: '#0f766e', textTransform: 'uppercase' }}>
                        {t.kategori || 'Try Out Akbar'} · {t.tanggalLabel}
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
                        {bersihkanIstilah(t.eventJudul)}
                      </div>
                      {t.totalSoal > 0 && (
                        <div style={{ fontSize: 11.5, color: '#475569', marginTop: 3 }}>
                          Jawaban benar: <b>{t.totalBenar}</b> dari <b>{t.totalSoal}</b> soal
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {t.skor != null && (
                        <div style={{ textAlign: 'center', background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 10, padding: '6px 12px' }}>
                          <div style={{ fontSize: 20, fontWeight: 900, color: '#0f766e', lineHeight: 1 }}>{t.skor}</div>
                          <div style={{ fontSize: 9.5, fontWeight: 700, color: '#0d9488', marginTop: 2 }}>SKOR SKALA</div>
                        </div>
                      )}
                      {t.skorPersen != null && (
                        <div style={{ textAlign: 'center', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '6px 12px' }}>
                          <div style={{ fontSize: 20, fontWeight: 900, color: '#1d4ed8', lineHeight: 1 }}>{t.skorPersen}</div>
                          <div style={{ fontSize: 9.5, fontWeight: 700, color: '#2563eb', marginTop: 2 }}>NILAI / 100</div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Rincian Subtes TKA bila ada */}
                  {Array.isArray(t.skorSubtes) && t.skorSubtes.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10, paddingTop: 9, borderTop: '1px dashed #e2e8f0' }}>
                      {t.skorSubtes.map((st, idx) => {
                        const namaSt = st.nama || st.subtes || st.kode || `Subtes ${idx + 1}`;
                        const nilaiSt = st.nilai ?? st.skorPersen ?? st.skor ?? '—';
                        return (
                          <span
                            key={idx}
                            style={{
                              fontSize: 11,
                              padding: '4px 10px',
                              borderRadius: 999,
                              background: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              color: '#1e293b',
                              fontWeight: 600,
                            }}
                          >
                            {bersihkanIstilah(namaSt)}: <b style={{ color: '#0f766e' }}>{nilaiSt}</b>
                            {st.benar != null && st.total ? ` (${st.benar}/${st.total})` : ''}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {hasilPendampinganTka.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 8 }}>
                Latihan Paket Kelas Pendampingan TKA ({hasilPendampinganTka.length} sesi)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                {hasilPendampinganTka.slice(0, 8).map((p, idx) => (
                  <div
                    key={p.id || idx}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: 12,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: '#0d9488' }}>
                        {p.mapel} · {p.tanggalLabel}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {bersihkanIstilah(p.judul)}
                      </div>
                    </div>
                    <span style={{ fontSize: 16, fontWeight: 900, color: warnaSkor(p.skor), background: '#f8fafc', padding: '4px 10px', borderRadius: 10, border: '1px solid #e2e8f0', flexShrink: 0 }}>
                      {fmt(p.skor)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== 5. PROFIL 5 DIMENSI BELAJAR (UTUH TANPA "BELUM TERUKUR") ===== */}
      {seriRadar.length > 0 && (
        <div style={gayaKartu}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, background: '#eef2ff', color: '#4338ca', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Sparkles size={16} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>Profil 5 Dimensi Belajar</h3>
              <div style={{ fontSize: 11, color: '#64748b' }}>Pemetaan kemampuan belajar dari evaluasi nilai &amp; pengamatan tentor</div>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'minmax(260px, 1fr) minmax(260px, 1.1fr)',
              gap: 16,
              alignItems: 'center',
            }}
          >
            <RadarDimensi seri={seriRadar} isMobile={isMobile} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {DIMENSI_KEYS.map((k) => {
                const v = Number.isFinite(dimensiGlobal?.[k]) ? Math.round(dimensiGlobal[k]) : null;
                return (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '9px 11px',
                      background: '#f8fafc',
                      borderRadius: 12,
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ width: 32, height: 32, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#e0e7ff', color: '#4338ca', flexShrink: 0 }}>
                      {dimensiIkon(k)}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>{DIMENSI_LABEL[k]}</span>
                        <span style={{ fontSize: 14, fontWeight: 900, color: warnaSkor(v) }}>{v !== null ? v : '—'}</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 999, background: '#e2e8f0', marginTop: 4, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${v !== null ? Math.max(4, Math.min(100, v)) : 0}%`, borderRadius: 999, background: '#4f46e5' }} />
                      </div>
                      <div style={{ fontSize: 10.2, color: '#64748b', marginTop: 3 }}>{DESKRIPSI_DIMENSI[k]}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===== 6. REKAM JEJAK TATAP MUKA & KEHADIRAN ===== */}
      {(kh.total > 0 || materiKelas.length > 0 || catatanSesi.length > 0 || (ig.jumlahPelanggaran || 0) > 0) && (
        <div style={gayaKartu}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 32, height: 32, borderRadius: 10, background: '#dcfce7', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CheckCircle2 size={16} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>Kehadiran &amp; Aktivitas Kelas</h3>
                <div style={{ fontSize: 11, color: '#64748b' }}>Rekam jejak pertemuan tatap muka di kelas bimbel</div>
              </div>
            </div>
          </div>

          {kh.total > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 8, marginBottom: materiKelas.length || catatanSesi.length ? 12 : 0 }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#15803d' }}>{kh.hadir ?? 0}</div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#166534' }}>Hadir</div>
              </div>
              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#1d4ed8' }}>{kh.izin ?? 0}</div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#1e40af' }}>Izin</div>
              </div>
              <div style={{ background: '#fefce8', border: '1px solid #fde68a', borderRadius: 10, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#b45309' }}>{kh.sakit ?? 0}</div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#92400e' }}>Sakit</div>
              </div>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#334155' }}>{kh.alpha ?? 0}</div>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b' }}>Tanpa Ket.</div>
              </div>
            </div>
          )}

          {materiKelas.length > 0 && (
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 12px', marginBottom: catatanSesi.length ? 10 : 0 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Materi &amp; Bab yang Telah Dipelajari:</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {materiKelas.map((m, idx) => (
                  <span key={idx} style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 8, padding: '3px 9px', fontSize: 11, color: '#1e293b', fontWeight: 600 }}>
                    ✓ {m}
                  </span>
                ))}
              </div>
            </div>
          )}

          {catatanSesi.length > 0 && (
            <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: '9px 12px', fontSize: 11.5, color: '#92400e', lineHeight: 1.55 }}>
              <b>Catatan Pendampingan:</b> {catatanSesi.slice(0, 3).join('; ')}
            </div>
          )}

          {(ig.jumlahPelanggaran || 0) > 0 && (
            <div style={{ marginTop: 10, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: '9px 12px', fontSize: 11.5, color: '#92400e', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <b>Catatan Fokus Ujian:</b> {ig.catatan || `${ig.jumlahPelanggaran} catatan pengawasan selama ujian (sebagai bahan pembinaan, nilai tidak dipotong).`}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== 7. PERKEMBANGAN, PETA TOPIK & REKOMENDASI ===== */}
      {(petaTampil(petaTopik).berwarna.length > 0 || rekomendasi.length > 0 || trenHarian.filter((t) => Number.isFinite(t.skor)).length >= 2) && (
        <div style={gayaKartu}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, background: '#eff6ff', color: '#1d4ed8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingUp size={16} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>Peta Topik &amp; Rekomendasi Belajar</h3>
              <div style={{ fontSize: 11, color: '#64748b' }}>Fokus latihan untuk peningkatan nilai periode berikutnya</div>
            </div>
          </div>

          <SparklineTren trenHarian={trenHarian} lebar={isMobile ? 290 : 560} />

          {petaTampil(petaTopik).berwarna.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>Penguasaan Topik</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {petaTampil(petaTopik).berwarna.map((t, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: 11,
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: `1px solid ${warnaStatusTopik(t.status)}`,
                      color: warnaStatusTopik(t.status),
                      background: '#ffffff',
                      fontWeight: 600,
                    }}
                  >
                    {t.mapelNama}: {bersihkanIstilah(t.topik)} · <b>{fmt(t.akurasi)}%</b>
                  </span>
                ))}
              </div>
            </div>
          )}

          {rekomendasi.length > 0 && (
            <div style={{ marginTop: 12, fontSize: 12, background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 12, padding: '10px 12px', color: '#1e3a8a', lineHeight: 1.55 }}>
              <div style={{ fontWeight: 800, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Award size={14} /> Saran Fokus Belajar Selanjutnya
              </div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {rekomendasi.map((r, i) => <li key={i}>{bersihkanIstilah(r)}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}

      <div style={{ fontSize: 11, color: '#94a3b8', textAlign: 'center', marginTop: 8 }}>
        Dokumen Rapor Digital resmi Bimbingan Belajar Gemilang · Selaras dengan PDF rapor orang tua/wali.
      </div>
    </div>
  );
}
