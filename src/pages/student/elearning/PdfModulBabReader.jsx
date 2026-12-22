// src/pages/student/elearning/PdfModulBabReader.jsx
// Pembaca PDF HD berbasis pdfjs-dist untuk Modul E-Learning Reguler SMP
// - Crisp retina canvas rendering (berjalan mulus di iOS Safari, Android Chrome & Desktop)
// - Lompat cepat ke Mind Map, Subbab A-E, Latihan HOTS, dan Kunci & Pembahasan
// - Anti-spoiler overlay untuk halaman Kunci Jawaban
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw,
  ExternalLink, CheckCircle2, Eye, Lock, Loader2, Maximize2, Minimize2
} from 'lucide-react';

let pdfjsLoaderPromise = null;
async function loadPdfJs() {
  if (!pdfjsLoaderPromise) {
    pdfjsLoaderPromise = (async () => {
      const lib = await import('pdfjs-dist/build/pdf');
      try {
        const worker = await import('pdfjs-dist/build/pdf.worker.min.js?url');
        lib.GlobalWorkerOptions.workerSrc = worker.default;
      } catch (_e) {
        try { lib.GlobalWorkerOptions.workerSrc = ''; } catch (__e) { /* noop */ }
      }
      return lib;
    })();
  }
  return pdfjsLoaderPromise;
}

export default function PdfModulBabReader({
  bab,
  accentColor = '#2563eb',
  initialPage = 1,
  targetPage = null,
  isCompleted = false,
  isMobile = false,
  onPageChange,
  onMarkComplete,
}) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(bab?.jumlahHalaman || 1);
  const [currentPage, setCurrentPage] = useState(initialPage || 1);
  const [zoom, setZoom] = useState(1);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [kunciTerbuka, setKunciTerbuka] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const renderTaskRef = useRef(null);
  const containerRef = useRef(null);
  const touchStartRef = useRef(null);

  // Reset saat ganti bab
  useEffect(() => {
    setCurrentPage(initialPage || 1);
    setZoom(1);
    setKunciTerbuka(false);
    setErrorMsg('');
  }, [bab?.babId, initialPage]);

  // Sinkronisasi lompat halaman dari daftar subbab di luar
  useEffect(() => {
    if (targetPage && targetPage >= 1 && targetPage <= numPages) {
      setCurrentPage(targetPage);
    }
  }, [targetPage, numPages]);

  // Load dokumen PDF dari Supabase Storage
  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;

    if (!bab?.pdfUrl) {
      setLoadingPdf(false);
      setErrorMsg('URL modul PDF belum tersedia.');
      return undefined;
    }

    setLoadingPdf(true);
    setErrorMsg('');
    setPdfDoc(null);

    (async () => {
      try {
        const pdfjsLib = await loadPdfJs();
        if (cancelled) return;
        loadingTask = pdfjsLib.getDocument({
          url: bab.pdfUrl,
          withCredentials: false,
          cMapPacked: true,
        });
        const doc = await loadingTask.promise;
        if (cancelled) {
          doc.destroy?.();
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoadingPdf(false);
      } catch (err) {
        if (cancelled) return;
        console.error('Gagal memuat PDF modul:', err);
        setErrorMsg('Gagal memuat modul PDF. Periksa koneksi internet atau buka langsung di tab baru.');
        setLoadingPdf(false);
      }
    })();

    return () => {
      cancelled = true;
      try { loadingTask?.destroy?.(); } catch (_e) { /* noop */ }
    };
  }, [bab?.pdfUrl]);

  // Render halaman aktif ke canvas HD
  const renderCurrentPage = useCallback(async () => {
    if (!pdfDoc || !canvasRef.current || !stageRef.current) return;

    try {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    } catch (_e) { /* noop */ }

    setRenderingPage(true);
    try {
      const page = await pdfDoc.getPage(Math.min(Math.max(1, currentPage), pdfDoc.numPages));
      const baseViewport = page.getViewport({ scale: 1 });
      const availableWidth = Math.max(240, stageRef.current.clientWidth - (isMobile ? 8 : 32));
      const fitScale = availableWidth / baseViewport.width;
      const finalScale = Math.min(2.6, Math.max(0.45, fitScale * zoom));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const viewport = page.getViewport({ scale: finalScale });
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, viewport.width, viewport.height);

      const task = page.render({ canvasContext: ctx, viewport });
      renderTaskRef.current = task;
      await task.promise;
      setRenderingPage(false);
      onPageChange?.(currentPage, pdfDoc.numPages);
    } catch (err) {
      if (err?.name !== 'RenderingCancelledException') {
        console.error('Gagal render halaman PDF:', err);
      }
      setRenderingPage(false);
    }
  }, [pdfDoc, currentPage, zoom, isMobile, onPageChange]);

  useEffect(() => {
    renderCurrentPage();
  }, [renderCurrentPage]);

  // Re-render saat resize window
  useEffect(() => {
    let t = null;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(() => renderCurrentPage(), 180);
    };
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', onResize);
    };
  }, [renderCurrentPage]);

  // Keyboard arrow navigation
  useEffect(() => {
    const onKey = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowRight') setCurrentPage((p) => Math.min(numPages, p + 1));
      if (e.key === 'ArrowLeft') setCurrentPage((p) => Math.max(1, p - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [numPages]);

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const isKunciPage = bab?.halamanKunci && currentPage >= bab.halamanKunci;
  const pct = Math.round((currentPage / Math.max(1, numPages)) * 100);

  return (
    <div
      ref={containerRef}
      style={{
        background: '#ffffff',
        borderRadius: isFullscreen ? 0 : 18,
        border: isFullscreen ? 'none' : '1px solid #e2e8f0',
        boxShadow: '0 6px 24px rgba(15, 23, 42, 0.06)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* TOOLBAR ATAS */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        padding: isMobile ? '10px 12px' : '12px 18px',
        background: '#f8fafc',
        borderBottom: '1px solid #e2e8f0',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            fontSize: 12, fontWeight: 800, color: '#ffffff',
            background: accentColor, padding: '4px 10px', borderRadius: 999,
          }}>
            Hal {currentPage} / {numPages}
          </span>
          <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
            {currentPage === 1
              ? '🗺️ Mind Map & Peta Konsep'
              : isKunciPage
                ? '🔑 Kunci & Pembahasan Ganda'
                : currentPage >= (bab?.halamanLatihan || 999)
                  ? '📝 Latihan Soal HOTS'
                  : '📖 Uraian Materi Gemilang'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
            title="Perkecil"
            style={toolBtnStyle}
          >
            <ZoomOut size={15} />
          </button>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#334155', minWidth: 42, textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.0, +(z + 0.15).toFixed(2)))}
            title="Perbesar"
            style={toolBtnStyle}
          >
            <ZoomIn size={15} />
          </button>
          {zoom !== 1 && (
            <button type="button" onClick={() => setZoom(1)} title="Reset Zoom" style={toolBtnStyle}>
              <RotateCcw size={14} />
            </button>
          )}
          {!isMobile && (
            <button type="button" onClick={toggleFullscreen} title="Layar Penuh" style={toolBtnStyle}>
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          )}
          <a
            href={bab?.pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              ...toolBtnStyle,
              textDecoration: 'none',
              padding: '6px 10px',
              gap: 5,
              fontSize: 12,
              fontWeight: 700,
              color: accentColor,
            }}
          >
            <ExternalLink size={14} /> {!isMobile && 'Buka PDF'}
          </a>
        </div>
      </div>

      {/* PILL LOMPAT CEPAT BAGIAN MODUL */}
      <div className="gem-scroll-x" style={{
        display: 'flex',
        gap: 6,
        overflowX: 'auto',
        padding: isMobile ? '8px 10px' : '8px 14px',
        background: '#ffffff',
        borderBottom: '1px solid #f1f5f9',
      }}>
        <button
          type="button"
          onClick={() => setCurrentPage(1)}
          style={pillJumpStyle(currentPage === 1, accentColor)}
        >
          🗺️ Mind Map
        </button>
        {(bab?.subbab || []).map((sb) => (
          <button
            key={sb.huruf}
            type="button"
            onClick={() => setCurrentPage(sb.halaman)}
            style={pillJumpStyle(currentPage === sb.halaman, accentColor)}
            title={sb.judul}
          >
            Subbab {sb.huruf}
          </button>
        ))}
        {bab?.halamanLatihan && (
          <button
            type="button"
            onClick={() => setCurrentPage(bab.halamanLatihan)}
            style={pillJumpStyle(
              currentPage >= bab.halamanLatihan && (!bab.halamanKunci || currentPage < bab.halamanKunci),
              '#d97706'
            )}
          >
            📝 5 Soal HOTS
          </button>
        )}
        {bab?.halamanKunci && (
          <button
            type="button"
            onClick={() => setCurrentPage(bab.halamanKunci)}
            style={pillJumpStyle(currentPage >= bab.halamanKunci, '#059669')}
          >
            🔑 Kunci & Pembahasan
          </button>
        )}
      </div>

      {/* AREA RENDER CANVAS PDF */}
      <div
        ref={stageRef}
        onTouchStart={(e) => {
          if (zoom > 1.05 || e.touches.length !== 1) return;
          touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current || zoom > 1.05 || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
          const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            if (dx < 0) setCurrentPage((p) => Math.min(numPages, p + 1));
            else setCurrentPage((p) => Math.max(1, p - 1));
          }
        }}
        style={{
          position: 'relative',
          background: '#e2e8f0',
          minHeight: isMobile ? 260 : 460,
          maxHeight: isFullscreen ? 'calc(100vh - 155px)' : 'none',
          overflow: 'auto',
          WebkitOverflowScrolling: 'touch',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: zoom > 1 ? 'flex-start' : 'center',
          padding: isMobile ? 4 : 16,
        }}
      >
        {loadingPdf ? (
          <div style={{ textAlign: 'center', padding: 48, color: '#475569' }}>
            <Loader2 size={32} color={accentColor} style={{ animation: 'spin 1s linear infinite', marginBottom: 10 }} />
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>Memuat Modul HD Gemilang...</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              {bab?.fileSizeMB ? `Ukuran ringan ${bab.fileSizeMB} MB` : 'Mohon tunggu sebentar'}
            </div>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        ) : errorMsg ? (
          <div style={{ textAlign: 'center', padding: 36, maxWidth: 420 }}>
            <p style={{ fontSize: 13.5, color: '#dc2626', fontWeight: 700, marginBottom: 14 }}>{errorMsg}</p>
            <a
              href={bab?.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '10px 18px', borderRadius: 10,
                background: accentColor, color: '#ffffff',
                fontWeight: 700, fontSize: 13, textDecoration: 'none',
              }}
            >
              <ExternalLink size={15} /> Buka Modul PDF di Tab Baru
            </a>
          </div>
        ) : (
          <div style={{ position: 'relative', display: 'inline-block', boxShadow: '0 8px 28px rgba(15,23,42,0.16)', borderRadius: 8, overflow: 'hidden', background: '#ffffff' }}>
            <canvas ref={canvasRef} style={{ display: 'block' }} />

            {renderingPage && (
              <div style={{
                position: 'absolute', top: 10, right: 10,
                background: 'rgba(15,23,42,0.75)', color: '#fff',
                padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700,
              }}>
                Merender halaman...
              </div>
            )}

            {/* ANTI-SPOILER OVERLAY KHUSUS HALAMAN KUNCI JAWABAN */}
            {isKunciPage && !kunciTerbuka && (
              <div style={{
                position: 'absolute', inset: 0,
                background: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center',
                padding: 24, textAlign: 'center', color: '#ffffff',
              }}>
                <div style={{
                  width: 56, height: 56, borderRadius: '50%',
                  background: 'rgba(255,255,255,0.16)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginBottom: 14,
                }}>
                  <Lock size={26} color="#fde047" />
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800 }}>
                  Kunci Jawaban & Pembahasan Ganda
                </h3>
                <p style={{ margin: '0 0 18px', fontSize: 13, color: '#e2e8f0', maxWidth: 380, lineHeight: 1.5 }}>
                  Sudah mencoba mengerjakan 5 Soal HOTS di halaman sebelumnya? Klik tombol di bawah untuk mencocokkan jawabanmu dengan Cara Gemilang!
                </p>
                <button
                  type="button"
                  onClick={() => setKunciTerbuka(true)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 8,
                    padding: '11px 22px', borderRadius: 12, border: 'none',
                    background: '#10b981', color: '#ffffff',
                    fontSize: 13.5, fontWeight: 800, cursor: 'pointer',
                    boxShadow: '0 6px 18px rgba(16,185,129,0.4)',
                  }}
                >
                  <Eye size={16} /> Buka Kunci & Pembahasan
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* BAR NAVIGASI BAWAH + PROGRES */}
      <div style={{
        padding: isMobile ? '10px 12px' : '12px 18px',
        background: '#ffffff',
        borderTop: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}>
        <div style={{ height: 5, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: accentColor, transition: 'width 0.25s ease' }} />
        </div>

        <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, width: isMobile ? '100%' : 'auto' }}>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              style={{ ...navBtnStyle(currentPage <= 1, '#f1f5f9', '#334155'), flex: isMobile ? 1 : 'none', justifyContent: 'center', minHeight: 42 }}
            >
              <ChevronLeft size={16} /> Sebelumnya
            </button>
            {isMobile && (
              <button
                type="button"
                disabled={currentPage >= numPages}
                onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                style={{ ...navBtnStyle(currentPage >= numPages, accentColor, '#ffffff'), flex: 1, justifyContent: 'center', minHeight: 42 }}
              >
                Selanjutnya <ChevronRight size={16} />
              </button>
            )}
          </div>

          {!isCompleted ? (
            <button
              type="button"
              onClick={onMarkComplete}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                padding: '10px 16px', minHeight: 42, borderRadius: 11, border: 'none',
                width: isMobile ? '100%' : 'auto',
                background: currentPage >= numPages ? '#10b981' : '#ecfdf5',
                color: currentPage >= numPages ? '#ffffff' : '#047857',
                fontSize: 12.5, fontWeight: 800, cursor: 'pointer',
                boxShadow: currentPage >= numPages ? '0 4px 12px rgba(16,185,129,0.35)' : 'none',
              }}
            >
              <CheckCircle2 size={15} /> Tandai Bab Tuntas (+20 XP)
            </button>
          ) : (
            <span style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              padding: '8px 14px', borderRadius: 999,
              background: '#ecfdf5', color: '#059669',
              fontSize: 12, fontWeight: 800, border: '1px solid #a7f3d0',
            }}>
              <CheckCircle2 size={14} /> Bab Sudah Tuntas (+20 XP)
            </span>
          )}

          {!isMobile && (
            <button
              type="button"
              disabled={currentPage >= numPages}
              onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
              style={navBtnStyle(currentPage >= numPages, accentColor, '#ffffff')}
            >
              Selanjutnya <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const toolBtnStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '6px 8px',
  borderRadius: 8,
  border: '1px solid #e2e8f0',
  background: '#ffffff',
  color: '#334155',
  cursor: 'pointer',
};

const pillJumpStyle = (active, color) => ({
  flexShrink: 0,
  padding: '5px 11px',
  borderRadius: 999,
  border: active ? `1.5px solid ${color}` : '1px solid #e2e8f0',
  background: active ? color : '#f8fafc',
  color: active ? '#ffffff' : '#475569',
  fontSize: 11.5,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

const navBtnStyle = (disabled, bg, color) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '9px 14px',
  borderRadius: 11,
  border: 'none',
  background: disabled ? '#f1f5f9' : bg,
  color: disabled ? '#94a3b8' : color,
  fontSize: 12.5,
  fontWeight: 700,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.65 : 1,
});
