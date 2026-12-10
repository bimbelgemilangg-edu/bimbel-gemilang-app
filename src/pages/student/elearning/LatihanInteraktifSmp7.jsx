// src/pages/student/elearning/LatihanInteraktifSmp7.jsx
// Mesin Latihan & Evaluasi 4 Mode untuk E-Learning Reguler SMP Kelas 7:
//  1. Latihan Pemahaman (5 soal, pembahasan langsung / instant feedback, +10 XP)
//  2. Tantangan Subbab  (10 soal, nilai + XP + pembahasan di akhir, +20 XP)
//  3. Evaluasi Bab      (15 soal, timer + ragu-ragu + navigasi soal + analisis penguasaan per subbab, +30 XP)
//  4. Latihan Berkala   (10 soal campuran adaptif lintas bab, +15 XP)
// Mendukung: Pilihan Ganda, Pilihan Ganda Kompleks, Benar/Salah, Isian Singkat, serta Gambar Stimulus HD.
import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft, ArrowRight, CheckCircle2, XCircle, Clock, Flag,
  Trophy, RotateCcw, BookOpen, Sparkles, AlertCircle, ZoomIn
} from 'lucide-react';

const MODE_CONFIG = {
  pemahaman: {
    judul: 'Latihan Pemahaman',
    subtitle: 'Pembahasan langsung muncul setelah menjawab',
    instantFeedback: true,
    timerMenit: 0,
    xp: 10,
    warna: '#2563eb',
  },
  tantangan: {
    judul: 'Tantangan Subbab',
    subtitle: 'Uji ketangguhanmu dengan soal bervariasi',
    instantFeedback: false,
    timerMenit: 15,
    xp: 20,
    warna: '#7c3aed',
  },
  evaluasi: {
    judul: 'Evaluasi Bab',
    subtitle: 'Gabungan seluruh subbab dengan analisis penguasaan',
    instantFeedback: false,
    timerMenit: 25,
    xp: 30,
    warna: '#059669',
  },
  berkala: {
    judul: 'Latihan Berkala',
    subtitle: 'Pengulangan cerdas lintas bab agar makin hafal',
    instantFeedback: false,
    timerMenit: 15,
    xp: 15,
    warna: '#ea580c',
  },
};

const HURUF = ['A', 'B', 'C', 'D', 'E'];

function cekJawabanBenar(soal, jawabanSiswa) {
  if (jawabanSiswa === undefined || jawabanSiswa === null || jawabanSiswa === '') return false;
  if (soal.jenisSoal === 'tabel_bs') {
    const kunciArr = Array.isArray(soal.kunci) ? soal.kunci : [];
    const ansArr = Array.isArray(jawabanSiswa) ? jawabanSiswa : [];
    return (
      kunciArr.length > 0 &&
      ansArr.length === kunciArr.length &&
      kunciArr.every((v, i) => String(ansArr[i] || '').toUpperCase() === String(v).toUpperCase())
    );
  }
  if (soal.jenisSoal === 'pg_kompleks') {
    const kunciArr = Array.isArray(soal.kunci) ? [...soal.kunci].sort() : [String(soal.kunci)];
    const ansArr = Array.isArray(jawabanSiswa) ? [...jawabanSiswa].sort() : [];
    return kunciArr.length === ansArr.length && kunciArr.every((v, i) => v === ansArr[i]);
  }
  if (soal.jenisSoal === 'isian') {
    const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '').replace(',', '.');
    return norm(jawabanSiswa) === norm(soal.kunci);
  }
  return String(jawabanSiswa).trim().toUpperCase() === String(soal.kunci).trim().toUpperCase();
}

function isSoalTerjawab(soal, ans) {
  if (soal.jenisSoal === 'tabel_bs') {
    const totalRows = Array.isArray(soal.pernyataanBs) ? soal.pernyataanBs.length : 3;
    return Array.isArray(ans) && ans.filter((v) => v === 'B' || v === 'S').length >= totalRows;
  }
  return Array.isArray(ans) ? ans.length > 0 : (ans !== undefined && ans !== null && String(ans).trim() !== '');
}

function formatJawabanLabel(soal, val) {
  if (val === undefined || val === null || val === '') return 'Belum dijawab';
  if (soal.jenisSoal === 'tabel_bs') {
    if (!Array.isArray(val) || val.filter(Boolean).length === 0) return 'Belum dijawab';
    return val.map((v) => v || '–').join('–');
  }
  if (soal.jenisSoal === 'pg_kompleks') {
    if (!Array.isArray(val) || val.length === 0) return 'Belum dijawab';
    const sorted = [...val].sort();
    return sorted.map((h) => {
      const i = HURUF.indexOf(h);
      return i >= 0 ? `(${i + 1})` : h;
    }).join(', ');
  }
  return Array.isArray(val) ? val.join(', ') : String(val);
}

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function LatihanInteraktifSmp7({
  mode = 'pemahaman',
  mapelNama = '',
  babJudul = '',
  subbabLabel = '',
  soalList = [],
  isMobile = false,
  onClose,
  onComplete,
  onRetry,
}) {
  const cfg = MODE_CONFIG[mode] || MODE_CONFIG.pemahaman;
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [checkedMap, setCheckedMap] = useState({}); // khusus instantFeedback
  const [raguMap, setRaguMap] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(cfg.timerMenit > 0 ? cfg.timerMenit * 60 : 0);
  const [zoomImg, setZoomImg] = useState(null);

  // Reset saat paket soal baru masuk
  useEffect(() => {
    setIdx(0);
    setAnswers({});
    setCheckedMap({});
    setRaguMap({});
    setSubmitted(false);
    setSecondsLeft(cfg.timerMenit > 0 ? cfg.timerMenit * 60 : 0);
  }, [soalList, cfg.timerMenit]);

  // Countdown timer untuk mode evaluasi/tantangan/berkala
  useEffect(() => {
    if (submitted || cfg.timerMenit <= 0) return undefined;
    const t = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t);
          setSubmitted(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [submitted, cfg.timerMenit]);

  const currentSoal = soalList[idx];

  const hasilRingkas = useMemo(() => {
    let benar = 0;
    const perSubbab = {};
    soalList.forEach((s) => {
      const ok = cekJawabanBenar(s, answers[s.id]);
      if (ok) benar += 1;
      const key = `${s.babId}::${s.subbabHuruf}`;
      if (!perSubbab[key]) {
        perSubbab[key] = {
          babNomor: s.babNomor,
          subbabHuruf: s.subbabHuruf,
          subbabJudul: s.subbabJudul || s.judulBab,
          benar: 0,
          total: 0,
        };
      }
      perSubbab[key].total += 1;
      if (ok) perSubbab[key].benar += 1;
    });
    const skor = soalList.length > 0 ? Math.round((benar / soalList.length) * 100) : 0;
    return { benar, total: soalList.length, skor, perSubbab: Object.values(perSubbab) };
  }, [soalList, answers]);

  // Lapor hasil saat selesai (sekali saja)
  const [reported, setReported] = useState(false);
  useEffect(() => {
    if (submitted && !reported && soalList.length > 0) {
      setReported(true);
      onComplete?.({
        mode,
        skor: hasilRingkas.skor,
        benar: hasilRingkas.benar,
        total: hasilRingkas.total,
        xpEarned: hasilRingkas.skor >= 60 ? cfg.xp : Math.max(5, Math.round(cfg.xp / 2)),
        soalIds: soalList.map((s) => s.id),
      });
    }
  }, [submitted, reported, soalList, mode, hasilRingkas, cfg.xp, onComplete]);

  if (!soalList || soalList.length === 0) {
    return (
      <div style={{ maxWidth: 640, margin: '24px auto', background: '#fff', borderRadius: 20, padding: 36, textAlign: 'center', border: '1px solid #e2e8f0', boxShadow: '0 6px 20px rgba(15,23,42,0.05)' }}>
        <AlertCircle size={42} color="#3b82f6" style={{ marginBottom: 10 }} />
        <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: '#0f172a' }}>Bank Soal Master {mapelNama} Sedang Disiapkan</h3>
        <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#64748b', lineHeight: 1.55 }}>
          Tim kurikulum Bimbel Gemilang sedang mengunggah Bank Soal Master untuk mata pelajaran ini. Sementara itu, kamu sudah bisa mempelajari <strong>Modul PDF HD</strong> lengkap di tab Modul PDF!
        </p>
        <button type="button" onClick={onClose} style={primaryBtnStyle('#2563eb')}>
          <ArrowLeft size={15} /> Kembali ke Ruang Belajar
        </button>
      </div>
    );
  }

  const handleSelectOption = (huruf) => {
    if (submitted) return;
    if (cfg.instantFeedback && checkedMap[currentSoal.id]) return;

    if (currentSoal.jenisSoal === 'pg_kompleks') {
      setAnswers((prev) => {
        const cur = Array.isArray(prev[currentSoal.id]) ? prev[currentSoal.id] : [];
        const next = cur.includes(huruf) ? cur.filter((x) => x !== huruf) : [...cur, huruf];
        return { ...prev, [currentSoal.id]: next };
      });
    } else {
      setAnswers((prev) => ({ ...prev, [currentSoal.id]: huruf }));
      if (cfg.instantFeedback) {
        setCheckedMap((prev) => ({ ...prev, [currentSoal.id]: true }));
      }
    }
  };

  const handleSelectBsRow = (rowIdx, val) => {
    if (submitted) return;
    if (cfg.instantFeedback && checkedMap[currentSoal.id]) return;
    const totalRows = Array.isArray(currentSoal.pernyataanBs) ? currentSoal.pernyataanBs.length : 3;
    setAnswers((prev) => {
      const cur = Array.isArray(prev[currentSoal.id])
        ? [...prev[currentSoal.id]]
        : Array(totalRows).fill('');
      while (cur.length < totalRows) cur.push('');
      cur[rowIdx] = val;
      return { ...prev, [currentSoal.id]: cur };
    });
  };

  const handleCheckInstant = () => {
    setCheckedMap((prev) => ({ ...prev, [currentSoal.id]: true }));
  };

  const answeredCount = soalList.filter((s) => isSoalTerjawab(s, answers[s.id])).length;

  // =====================================================================
  // TAMPILAN HASIL & ANALISIS PENGUASAAN SUBBAB
  // =====================================================================
  if (submitted) {
    const xpDidapat = hasilRingkas.skor >= 60 ? cfg.xp : Math.max(5, Math.round(cfg.xp / 2));
    return (
      <div style={{ maxWidth: 920, margin: '0 auto', padding: isMobile ? '10px 8px 32px' : '16px 0 40px' }}>
        <div style={{
          background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 55%, #0ea5e9 100%)',
          borderRadius: 22, padding: isMobile ? 20 : 28, color: '#ffffff',
          textAlign: 'center', marginBottom: 18, boxShadow: '0 10px 28px rgba(37,99,235,0.25)',
        }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.18)', padding: '5px 14px', borderRadius: 999, fontSize: 12, fontWeight: 800, marginBottom: 12 }}>
            <Trophy size={14} /> {cfg.judul} Selesai!
          </div>
          <div style={{ fontSize: isMobile ? 44 : 56, fontWeight: 900, lineHeight: 1.05 }}>{hasilRingkas.skor}</div>
          <div style={{ fontSize: 14, opacity: 0.92, marginTop: 6, fontWeight: 600 }}>
            Benar {hasilRingkas.benar} dari {hasilRingkas.total} soal · +{xpDidapat} XP diraih!
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
            <button type="button" onClick={onClose} style={{ ...primaryBtnStyle('#ffffff'), color: '#1d4ed8' }}>
              <ArrowLeft size={15} /> Kembali ke Jalur Belajar
            </button>
            {onRetry && (
              <button
                type="button"
                onClick={() => { setReported(false); onRetry(); }}
                style={{ ...primaryBtnStyle('rgba(255,255,255,0.2)'), border: '1px solid rgba(255,255,255,0.4)' }}
              >
                <RotateCcw size={15} /> Latihan Lagi (Soal Acak)
              </button>
            )}
          </div>
        </div>

        {/* ANALISIS PENGUASAAN PER SUBBAB */}
        <div style={{ background: '#fff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 18, marginBottom: 18 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 15.5, fontWeight: 800, color: '#0f172a' }}>
            📊 Analisis Penguasaan Subbab
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {hasilRingkas.perSubbab.map((sb, i) => {
              const p = Math.round((sb.benar / Math.max(1, sb.total)) * 100);
              const color = p >= 80 ? '#10b981' : p >= 60 ? '#f59e0b' : '#ef4444';
              return (
                <div key={i} style={{ padding: '10px 12px', borderRadius: 12, background: '#f8fafc', border: '1px solid #f1f5f9' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                    <span style={{ color: '#0f172a' }}>Bab {sb.babNomor} · Subbab {sb.subbabHuruf}: {sb.subbabJudul}</span>
                    <span style={{ color }}>{sb.benar}/{sb.total} ({p}%)</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
                    <div style={{ width: `${p}%`, height: '100%', background: color, borderRadius: 999 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* PEMBAHASAN LENGKAP SEMUA SOAL */}
        <div style={{ background: '#fff', borderRadius: 18, border: '1px solid #e2e8f0', padding: 18 }}>
          <h3 style={{ margin: '0 0 14px', fontSize: 15.5, fontWeight: 800, color: '#0f172a' }}>
            📖 Kunci Jawaban &amp; Pembahasan Lengkap
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {soalList.map((s, i) => {
              const ok = cekJawabanBenar(s, answers[s.id]);
              const ansDisp = formatJawabanLabel(s, answers[s.id]);
              const keyDisp = formatJawabanLabel(s, s.kunci);
              return (
                <div
                  key={s.id}
                  style={{
                    borderRadius: 14,
                    border: ok ? '1.5px solid #86efac' : '1.5px solid #fecaca',
                    background: ok ? '#f0fdf4' : '#fef2f2',
                    padding: 14,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: ok ? '#047857' : '#b91c1c', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      {ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />} Soal {i + 1} · {ok ? 'Benar' : 'Perlu Dipelajari'}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>
                      Jawabanmu: <strong>{ansDisp}</strong> · Kunci: <strong>{keyDisp}</strong>
                    </span>
                  </div>
                  {s.gambarUrl && (
                    <img
                      src={s.gambarUrl}
                      alt={`Ilustrasi soal ${i + 1}`}
                      style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 10, marginBottom: 8, background: '#fff', border: '1px solid #e2e8f0' }}
                    />
                  )}
                  {s.pertanyaanHtml ? (
                    <div
                      className="smp7-rich-html"
                      style={{ fontSize: 13.5, color: '#0f172a', fontWeight: 600, marginBottom: 8, lineHeight: 1.55 }}
                      dangerouslySetInnerHTML={{ __html: s.pertanyaanHtml }}
                    />
                  ) : (
                    <div style={{ fontSize: 13.5, color: '#0f172a', fontWeight: 600, marginBottom: 8, whiteSpace: 'pre-line' }}>
                      {s.pertanyaan}
                    </div>
                  )}
                  <div style={{ fontSize: 12.5, color: '#334155', background: '#ffffff', padding: '10px 12px', borderRadius: 10, border: '1px solid #e2e8f0', lineHeight: 1.55 }}>
                    {s.pembahasanHtml ? (
                      <div className="smp7-rich-html" dangerouslySetInnerHTML={{ __html: s.pembahasanHtml }} />
                    ) : (
                      <><strong>💡 Pembahasan:</strong> {s.pembahasan}</>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =====================================================================
  // TAMPILAN PENGERJAAN SOAL (SESUAI MOCKUP: KIRI SOAL, KANAN NAVIGASI)
  // =====================================================================
  const isInstantRevealed = cfg.instantFeedback && Boolean(checkedMap[currentSoal.id]);
  const isCurrentCorrect = isInstantRevealed ? cekJawabanBenar(currentSoal, answers[currentSoal.id]) : null;
  const currentAns = answers[currentSoal.id];

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: isMobile ? '10px 8px 32px' : '16px 20px 44px' }}>
      <style>{`
        .smp7-rich-html p { margin: 0 0 8px; }
        .smp7-rich-html p:last-child { margin-bottom: 0; }
        .smp7-rich-html .table-wrap { overflow-x: auto; margin: 10px 0; }
        .smp7-rich-html table.data-table, .smp7-rich-html table.md-table { width: 100%; border-collapse: collapse; font-size: 13px; background: #fff; }
        .smp7-rich-html table.data-table th, .smp7-rich-html table.data-table td,
        .smp7-rich-html table.md-table th, .smp7-rich-html table.md-table td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
        .smp7-rich-html table.data-table th, .smp7-rich-html table.md-table th { background: #eff6ff; color: #1e3a8a; font-weight: 800; }
        .smp7-rich-html table.data-table tbody tr:nth-child(even), .smp7-rich-html table.md-table tbody tr:nth-child(even) { background: #f8fafc; }
        .smp7-rich-html ul, .smp7-rich-html ol { margin: 6px 0 8px 18px; padding: 0; }
        .smp7-rich-html li { margin-bottom: 4px; }
        .smp7-rich-html .proving-only, .smp7-rich-html .visual-blueprint, .smp7-rich-html .meta-proving { display: none !important; }
        .smp7-rich-html .math { font-family: "Cambria Math", "STIX Two Math", Georgia, serif; font-size: 1.04em; white-space: nowrap; }
        .smp7-rich-html .frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; margin: 0 2px; font-size: 0.88em; line-height: 1.15; }
        .smp7-rich-html .frac .num { border-bottom: 1.2px solid currentColor; padding: 0 4px 1px; }
        .smp7-rich-html .frac .den { padding: 1px 4px 0; }
        .smp7-rich-html .sqrt { display: inline-flex; align-items: baseline; }
        .smp7-rich-html .rad-body { border-top: 1.2px solid currentColor; padding: 0 3px; margin-left: 1px; }
        .smp7-rich-html .vec { position: relative; display: inline-block; }
        .smp7-rich-html .vec::before { content: "\\2192"; position: absolute; top: -0.62em; left: 50%; transform: translateX(-50%); font-size: 0.72em; line-height: 1; }
      `}</style>
      {/* HEADER BAR LATIHAN */}
      <div style={{
        background: '#ffffff', borderRadius: 16, border: '1px solid #e2e8f0',
        padding: isMobile ? '12px 14px' : '14px 20px', marginBottom: 16,
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '7px 11px', borderRadius: 10, border: '1px solid #e2e8f0',
              background: '#f8fafc', color: '#334155', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            <ArrowLeft size={15} /> Keluar
          </button>
          <div>
            <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>{cfg.judul} · {mapelNama}</div>
            <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
              {babJudul}{subbabLabel ? ` · ${subbabLabel}` : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {cfg.timerMenit > 0 && (
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '6px 12px', borderRadius: 999,
              background: secondsLeft < 120 ? '#fef2f2' : '#eff6ff',
              color: secondsLeft < 120 ? '#dc2626' : '#1d4ed8',
              fontSize: 13, fontWeight: 800,
            }}>
              <Clock size={14} /> {formatTimer(secondsLeft)}
            </span>
          )}
          <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
            Terjawab {answeredCount}/{soalList.length}
          </span>
        </div>
      </div>

      {/* GRID KIRI (SOAL) + KANAN (NAVIGASI NOMOR SOAL) */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 1fr) 260px',
        gap: 16,
        alignItems: 'start',
      }}>
        {/* KARTU SOAL AKTIF */}
        <div style={{
          background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0',
          padding: isMobile ? 16 : 24, boxShadow: '0 4px 18px rgba(15,23,42,0.04)',
        }}>
          {/* META SOAL */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{
                padding: '4px 11px', borderRadius: 999, fontSize: 12, fontWeight: 800,
                background: `${cfg.warna}15`, color: cfg.warna,
              }}>
                Soal {idx + 1} dari {soalList.length}
              </span>
              <span style={{
                padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                background: currentSoal.kesulitan === 'sangat-sulit' ? '#fae8ff' : currentSoal.kesulitan === 'sulit' ? '#fef2f2' : currentSoal.kesulitan === 'sedang' ? '#fef3c7' : '#ecfdf5',
                color: currentSoal.kesulitan === 'sangat-sulit' ? '#86198f' : currentSoal.kesulitan === 'sulit' ? '#b91c1c' : currentSoal.kesulitan === 'sedang' ? '#b45309' : '#047857',
                textTransform: 'capitalize',
              }}>
                {currentSoal.kesulitan.replace('-', ' ')} · {currentSoal.levelKognitif}
              </span>
              {currentSoal.subbabHuruf && (
                <span style={{
                  padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                  background: '#f1f5f9', color: '#334155', maxWidth: isMobile ? 210 : 340,
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>
                  Subbab {currentSoal.subbabHuruf}: {currentSoal.subbabJudul}
                </span>
              )}
            </div>
            <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
              {currentSoal.jenisSoal === 'pg_kompleks'
                ? '☑️ Pilih Lebih dari Satu (PGK–MCMA)'
                : currentSoal.jenisSoal === 'tabel_bs'
                  ? '⚖️ Tabel Benar / Salah (PGK–BS)'
                  : currentSoal.jenisSoal === 'pg_gambar'
                    ? '🖼️ Pilihan Ganda Opsi Gambar'
                    : currentSoal.jenisSoal === 'benar_salah'
                      ? '⚖️ Benar / Salah'
                      : currentSoal.jenisSoal === 'isian'
                        ? '✏️ Isian Singkat'
                        : '🔘 Pilihan Ganda'}
            </span>
          </div>

          {/* PROGRESS BAR SOAL */}
          <div style={{ height: 5, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden', marginBottom: 18 }}>
            <div style={{ width: `${Math.round(((idx + 1) / soalList.length) * 100)}%`, height: '100%', background: cfg.warna, transition: 'width 0.25s ease' }} />
          </div>

          {/* GAMBAR STIMULUS (SELALU DI ATAS PERTANYAAN!) */}
          {currentSoal.gambarUrl && (
            <div style={{
              position: 'relative', marginBottom: 16, padding: 10,
              borderRadius: 14, background: '#f8fafc', border: '1px solid #e2e8f0', textAlign: 'center',
            }}>
              <img
                src={currentSoal.gambarUrl}
                alt={`Stimulus soal ${idx + 1}`}
                onClick={() => setZoomImg(currentSoal.gambarUrl)}
                style={{
                  maxWidth: '100%', maxHeight: isMobile ? 230 : 310,
                  objectFit: 'contain', borderRadius: 8, cursor: 'zoom-in',
                }}
              />
              <button
                type="button"
                onClick={() => setZoomImg(currentSoal.gambarUrl)}
                style={{
                  position: 'absolute', bottom: 10, right: 10,
                  display: 'inline-flex', alignItems: 'center', gap: 4,
                  padding: '4px 9px', borderRadius: 8, border: 'none',
                  background: 'rgba(15,23,42,0.72)', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer',
                }}
              >
                <ZoomIn size={12} /> Perbesar
              </button>
            </div>
          )}

          {/* WACANA / TEKS BACAAN STIMULUS (KHUSUS LITERASI B.INDO & B.INGGRIS) */}
          {currentSoal.wacanaHtml && (
            <div style={{
              marginBottom: 16,
              borderRadius: 14,
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              overflow: 'hidden',
            }}>
              <div style={{
                padding: '9px 14px',
                background: 'linear-gradient(90deg, #eff6ff 0%, #f8fafc 100%)',
                borderBottom: '1px solid #e2e8f0',
                fontSize: 12,
                fontWeight: 800,
                color: '#1e40af',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}>
                <BookOpen size={14} />
                <span>{currentSoal.wacanaHeader || 'Bacaan / Stimulus Soal'}</span>
              </div>
              <div
                className="smp7-rich-html"
                style={{
                  padding: isMobile ? '12px 13px' : '14px 16px',
                  maxHeight: isMobile ? 280 : 340,
                  overflowY: 'auto',
                  fontSize: isMobile ? 13.5 : 14,
                  color: '#1e293b',
                  lineHeight: 1.65,
                }}
                dangerouslySetInnerHTML={{ __html: currentSoal.wacanaHtml }}
              />
            </div>
          )}

          {/* TEKS PERTANYAAN */}
          {currentSoal.pertanyaanHtml ? (
            <div
              className="smp7-rich-html"
              style={{
                fontSize: isMobile ? 14.5 : 15.5, fontWeight: 600, color: '#0f172a',
                lineHeight: 1.65, marginBottom: 18,
              }}
              dangerouslySetInnerHTML={{ __html: currentSoal.pertanyaanHtml }}
            />
          ) : (
            <div style={{
              fontSize: isMobile ? 14.5 : 15.5, fontWeight: 700, color: '#0f172a',
              lineHeight: 1.6, marginBottom: 18, whiteSpace: 'pre-line',
            }}>
              {currentSoal.pertanyaan}
            </div>
          )}

          {/* INPUT JAWABAN SESUAI JENIS SOAL */}
          {currentSoal.jenisSoal === 'isian' ? (
            <div style={{ marginBottom: 16 }}>
              <input
                type="text"
                value={currentAns || ''}
                disabled={isInstantRevealed}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [currentSoal.id]: e.target.value }))}
                placeholder="Ketik jawaban singkatmu di sini..."
                style={{
                  width: '100%', boxSizing: 'border-box',
                  padding: '13px 15px', borderRadius: 12,
                  border: '1.5px solid #cbd5e1', fontSize: 15, fontWeight: 700, color: '#0f172a',
                }}
              />
              {cfg.instantFeedback && !isInstantRevealed && (
                <button
                  type="button"
                  disabled={!currentAns || !String(currentAns).trim()}
                  onClick={handleCheckInstant}
                  style={{ ...primaryBtnStyle(cfg.warna), marginTop: 10 }}
                >
                  Cek Jawaban
                </button>
              )}
            </div>
          ) : currentSoal.jenisSoal === 'tabel_bs' ? (
            <div style={{ marginBottom: 16 }}>
              <div style={{
                borderRadius: 14,
                border: '1.5px solid #e2e8f0',
                overflow: 'hidden',
                background: '#ffffff',
              }}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr 122px' : '1fr 164px',
                  background: '#eff6ff',
                  borderBottom: '1px solid #cbd5e1',
                  padding: '9px 12px',
                  fontSize: 12,
                  fontWeight: 800,
                  color: '#1e3a8a',
                }}>
                  <span>Pernyataan</span>
                  <span style={{ textAlign: 'center' }}>Benar / Salah</span>
                </div>
                {(currentSoal.pernyataanBs || []).map((row, ri) => {
                  const ansArr = Array.isArray(currentAns) ? currentAns : [];
                  const chosen = ansArr[ri] || '';
                  const keyVal = Array.isArray(currentSoal.kunci) ? currentSoal.kunci[ri] : '';
                  const rowOk = isInstantRevealed && chosen === keyVal;
                  const rowWrong = isInstantRevealed && chosen !== keyVal;
                  return (
                    <div
                      key={row.no || ri}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? '1fr 122px' : '1fr 164px',
                        alignItems: 'center',
                        gap: 10,
                        padding: '11px 12px',
                        borderBottom: ri < (currentSoal.pernyataanBs?.length || 0) - 1 ? '1px solid #f1f5f9' : 'none',
                        background: rowOk ? '#f0fdf4' : rowWrong ? '#fef2f2' : (ri % 2 === 1 ? '#f8fafc' : '#ffffff'),
                      }}
                    >
                      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                        <span style={{
                          fontSize: 12, fontWeight: 800, color: '#2563eb',
                          background: '#eff6ff', borderRadius: 6, padding: '2px 7px', flexShrink: 0,
                        }}>
                          ({row.no || ri + 1})
                        </span>
                        <span
                          className="smp7-rich-html"
                          style={{ fontSize: 13.5, fontWeight: 600, color: '#0f172a', lineHeight: 1.5 }}
                          dangerouslySetInnerHTML={{ __html: row.html || row.teks }}
                        />
                      </div>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                        {['B', 'S'].map((code) => {
                          const isSel = chosen === code;
                          const isKeyCode = isInstantRevealed && keyVal === code;
                          let btnBg = isSel ? (code === 'B' ? '#2563eb' : '#ea580c') : '#f1f5f9';
                          let btnColor = isSel ? '#ffffff' : '#334155';
                          let btnBorder = isSel ? btnBg : '#cbd5e1';
                          if (isInstantRevealed) {
                            if (isKeyCode) { btnBg = '#10b981'; btnColor = '#fff'; btnBorder = '#10b981'; }
                            else if (isSel && !isKeyCode) { btnBg = '#ef4444'; btnColor = '#fff'; btnBorder = '#ef4444'; }
                          }
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={() => handleSelectBsRow(ri, code)}
                              style={{
                                flex: 1,
                                padding: isMobile ? '7px 4px' : '7px 10px',
                                borderRadius: 9,
                                border: `1.5px solid ${btnBorder}`,
                                background: btnBg,
                                color: btnColor,
                                fontSize: isMobile ? 11.5 : 12.5,
                                fontWeight: 800,
                                cursor: isInstantRevealed ? 'default' : 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              {code === 'B' ? 'Benar' : 'Salah'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              {cfg.instantFeedback && !isInstantRevealed && (
                <button
                  type="button"
                  disabled={!isSoalTerjawab(currentSoal, currentAns)}
                  onClick={handleCheckInstant}
                  style={{ ...primaryBtnStyle(cfg.warna), marginTop: 10 }}
                >
                  Cek Jawaban Tabel
                </button>
              )}
            </div>
          ) : currentSoal.jenisSoal === 'pg_gambar' && Array.isArray(currentSoal.opsiGambar) ? (
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(2, 1fr)',
              gap: 12,
              marginBottom: 16,
            }}>
              {currentSoal.opsiGambar.map((imgUrl, oi) => {
                const h = HURUF[oi];
                const isSelected = currentAns === h;
                const isKey = currentSoal.kunci === h;
                let borderCol = isSelected ? cfg.warna : '#e2e8f0';
                let bgCol = isSelected ? `${cfg.warna}10` : '#ffffff';
                if (isInstantRevealed) {
                  if (isKey) { borderCol = '#10b981'; bgCol = '#ecfdf5'; }
                  else if (isSelected && !isKey) { borderCol = '#ef4444'; bgCol = '#fef2f2'; }
                }
                return (
                  <div
                    key={h}
                    onClick={() => handleSelectOption(h)}
                    style={{
                      position: 'relative',
                      borderRadius: 14,
                      border: `2px solid ${borderCol}`,
                      background: bgCol,
                      padding: 10,
                      cursor: isInstantRevealed ? 'default' : 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <span style={{
                        width: 28, height: 28, borderRadius: '50%',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 13, fontWeight: 800,
                        background: isSelected ? cfg.warna : '#f1f5f9',
                        color: isSelected ? '#ffffff' : '#334155',
                      }}>
                        {h}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setZoomImg(imgUrl); }}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 3,
                          padding: '3px 7px', borderRadius: 7, border: '1px solid #cbd5e1',
                          background: '#ffffff', color: '#334155', fontSize: 10.5, fontWeight: 700, cursor: 'pointer',
                        }}
                      >
                        <ZoomIn size={11} /> Zoom
                      </button>
                    </div>
                    <img
                      src={imgUrl}
                      alt={`Pilihan ${h}`}
                      style={{
                        width: '100%',
                        height: isMobile ? 125 : 165,
                        objectFit: 'contain',
                        borderRadius: 10,
                        background: '#f8fafc',
                      }}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              {(currentSoal.opsi || []).map((optText, oi) => {
                const h = HURUF[oi];
                const isSelected = currentSoal.jenisSoal === 'pg_kompleks'
                  ? Array.isArray(currentAns) && currentAns.includes(h)
                  : currentAns === h;
                const isKey = currentSoal.jenisSoal === 'pg_kompleks'
                  ? Array.isArray(currentSoal.kunci) && currentSoal.kunci.includes(h)
                  : currentSoal.kunci === h;

                let borderCol = isSelected ? cfg.warna : '#e2e8f0';
                let bgCol = isSelected ? `${cfg.warna}12` : '#ffffff';
                if (isInstantRevealed) {
                  if (isKey) { borderCol = '#10b981'; bgCol = '#ecfdf5'; }
                  else if (isSelected && !isKey) { borderCol = '#ef4444'; bgCol = '#fef2f2'; }
                }

                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => handleSelectOption(h)}
                    style={{
                      width: '100%', textAlign: 'left',
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '12px 14px', borderRadius: 14,
                      border: `1.5px solid ${borderCol}`,
                      background: bgCol, cursor: isInstantRevealed ? 'default' : 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <span style={{
                      width: 30, height: 30, borderRadius: currentSoal.jenisSoal === 'pg_kompleks' ? 8 : '50%',
                      flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 13, fontWeight: 800,
                      background: isSelected ? cfg.warna : '#f1f5f9',
                      color: isSelected ? '#ffffff' : '#334155',
                    }}>
                      {h}
                    </span>
                    {currentSoal.opsiHtml?.[oi] ? (
                      <span
                        className="smp7-rich-html"
                        style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', lineHeight: 1.45, flex: 1 }}
                        dangerouslySetInnerHTML={{ __html: currentSoal.opsiHtml[oi] }}
                      />
                    ) : (
                      <span style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', lineHeight: 1.45, flex: 1 }}>
                        {optText}
                      </span>
                    )}
                  </button>
                );
              })}

              {currentSoal.jenisSoal === 'pg_kompleks' && cfg.instantFeedback && !isInstantRevealed && (
                <button
                  type="button"
                  disabled={!Array.isArray(currentAns) || currentAns.length === 0}
                  onClick={handleCheckInstant}
                  style={{ ...primaryBtnStyle(cfg.warna), alignSelf: 'flex-start', marginTop: 4 }}
                >
                  Cek Pilihan Saya
                </button>
              )}
            </div>
          )}

          {/* FEEDBACK INSTAN (MODE LATIHAN PEMAHAMAN) */}
          {isInstantRevealed && (
            <div style={{
              borderRadius: 14,
              padding: 14,
              marginBottom: 16,
              background: isCurrentCorrect ? '#ecfdf5' : '#fef2f2',
              border: `1.5px solid ${isCurrentCorrect ? '#86efac' : '#fecaca'}`,
            }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 800,
                color: isCurrentCorrect ? '#047857' : '#b91c1c', marginBottom: 6,
              }}>
                {isCurrentCorrect ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
                {isCurrentCorrect
                  ? 'Benar! Mantap sekali!'
                  : `Kurang tepat. Kunci jawaban: ${formatJawabanLabel(currentSoal, currentSoal.kunci)}`}
              </div>
              <div style={{ fontSize: 13, color: '#1e293b', lineHeight: 1.55 }}>
                {currentSoal.pembahasanHtml ? (
                  <div className="smp7-rich-html" dangerouslySetInnerHTML={{ __html: currentSoal.pembahasanHtml }} />
                ) : (
                  <><strong>💡 Pembahasan:</strong> {currentSoal.pembahasan}</>
                )}
              </div>
            </div>
          )}

          {/* BAR AKSI BAWAH */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexWrap: 'wrap', gap: 10, paddingTop: 14, borderTop: '1px solid #f1f5f9',
          }}>
            <button
              type="button"
              onClick={() => setRaguMap((prev) => ({ ...prev, [currentSoal.id]: !prev[currentSoal.id] }))}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '8px 12px', borderRadius: 10,
                border: raguMap[currentSoal.id] ? '1.5px solid #f59e0b' : '1px solid #e2e8f0',
                background: raguMap[currentSoal.id] ? '#fef3c7' : '#ffffff',
                color: raguMap[currentSoal.id] ? '#b45309' : '#64748b',
                fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              }}
            >
              <Flag size={14} /> {raguMap[currentSoal.id] ? 'Ditandai Ragu' : 'Ragu-ragu'}
            </button>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => setIdx((i) => Math.max(0, i - 1))}
                style={{
                  padding: '9px 14px', borderRadius: 11, border: '1px solid #e2e8f0',
                  background: '#f8fafc', color: idx === 0 ? '#cbd5e1' : '#334155',
                  fontSize: 13, fontWeight: 700, cursor: idx === 0 ? 'not-allowed' : 'pointer',
                }}
              >
                ← Sebelumnya
              </button>

              {idx < soalList.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setIdx((i) => Math.min(soalList.length - 1, i + 1))}
                  style={primaryBtnStyle(cfg.warna)}
                >
                  Selanjutnya <ArrowRight size={15} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSubmitted(true)}
                  style={primaryBtnStyle('#10b981')}
                >
                  Selesai &amp; Lihat Hasil ✓
                </button>
              )}
            </div>
          </div>
        </div>

        {/* PANEL KANAN: NAVIGASI NOMOR SOAL */}
        <div style={{
          background: '#ffffff', borderRadius: 20, border: '1px solid #e2e8f0',
          padding: 16, boxShadow: '0 4px 14px rgba(15,23,42,0.04)',
        }}>
          <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>
            Navigasi Soal
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 14 }}>
            {soalList.map((s, i) => {
              const a = answers[s.id];
              const isAnswered = isSoalTerjawab(s, a);
              const isRagu = Boolean(raguMap[s.id]);
              const isActive = i === idx;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setIdx(i)}
                  style={{
                    height: 36, borderRadius: 10,
                    border: isActive ? `2px solid ${cfg.warna}` : '1px solid #e2e8f0',
                    background: isRagu
                      ? '#fef3c7'
                      : isActive
                        ? cfg.warna
                        : isAnswered
                          ? '#dbeafe'
                          : '#f8fafc',
                    color: isActive ? '#ffffff' : isRagu ? '#b45309' : isAnswered ? '#1d4ed8' : '#475569',
                    fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
                  }}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSubmitted(true)}
            style={{
              width: '100%', padding: '10px 14px', borderRadius: 12, border: 'none',
              background: '#10b981', color: '#ffffff', fontSize: 13, fontWeight: 800, cursor: 'pointer',
            }}
          >
            Kumpulkan Jawaban ({answeredCount}/{soalList.length})
          </button>
        </div>
      </div>

      {/* LIGHTBOX PERBESAR GAMBAR */}
      {zoomImg && (
        <div
          onClick={() => setZoomImg(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 10000,
            background: 'rgba(15,23,42,0.85)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, cursor: 'zoom-out',
          }}
        >
          <img
            src={zoomImg}
            alt="Perbesaran gambar soal"
            style={{ maxWidth: '94vw', maxHeight: '90vh', borderRadius: 14, background: '#fff', padding: 8 }}
          />
        </div>
      )}
    </div>
  );
}

const primaryBtnStyle = (bg) => ({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '9px 16px',
  borderRadius: 11,
  border: 'none',
  background: bg,
  color: '#ffffff',
  fontSize: 13,
  fontWeight: 800,
  cursor: 'pointer',
});
