// src/pages/student/elearning/PdfModulBabReader.jsx
// Pembaca PDF HD berbasis pdfjs-dist untuk Modul E-Learning Reguler & TKA Gemilang
// - Mode gulir vertikal (scroll ke bawah) dengan lazy-render hemat RAM
// - Skala responsif otomatis mengikuti lebar layar (anti-terpotong untuk PDF portrait maupun landscape)
// - Lompat cepat ke Mind Map, Subbab A-E, Latihan HOTS, dan Kunci & Pembahasan
// - Anti-spoiler overlay untuk halaman Kunci Jawaban
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ZoomIn, ZoomOut, RotateCcw, ExternalLink, CheckCircle2,
  Eye, Lock, Loader2, Maximize2, Minimize2, ArrowUp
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

// ============================================================================
// KOMPONEN PER HALAMAN PDF (LAZY-RENDER + ANTI-TERPOTONG + ANTI-SPOILER)
// ============================================================================
function PdfScrollPageCard({
  pdfDoc,
  pageNum,
  numPages,
  availableWidth,
  zoom,
  defaultAspectRatio,
  isMobile,
  isKunciPage,
  kunciTerbuka,
  onUnlockKunci,
  onRegisterEl,
  accentColor,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const [shouldRender, setShouldRender] = useState(pageNum <= 2);
  const [rendered, setRendered] = useState(false);
  const [pageRatio, setPageRatio] = useState(defaultAspectRatio || 1.414);

  useEffect(() => {
    if (defaultAspectRatio && !rendered) {
      setPageRatio(defaultAspectRatio);
    }
  }, [defaultAspectRatio, rendered]);

  // Daftarkan elemen halaman ke parent untuk jump-to-page & tracking halaman aktif
  useEffect(() => {
    onRegisterEl?.(pageNum, wrapRef.current);
    return () => onRegisterEl?.(pageNum, null);
  }, [pageNum, onRegisterEl]);

  // Lazy-render: mulai render begitu mendekati viewport (margin 650px atas/bawah)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || shouldRender) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setShouldRender(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldRender(true);
          io.disconnect();
        }
      },
      { rootMargin: '650px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shouldRender]);

  // Render halaman ke canvas HD dengan skala pas kontainer (tidak pernah terpotong!)
  useEffect(() => {
    if (!pdfDoc || !shouldRender || !canvasRef.current || availableWidth < 120) return undefined;
    let cancelled = false;

    const doRender = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
      } catch (_e) { /* noop */ }

      try {
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const ratio = baseViewport.height / Math.max(1, baseViewport.width);
        setPageRatio(ratio);

        // Hitung skala pas lebar layar tanpa batas minimum tinggi yang membuat PDF landscape terpotong
        const targetCssWidth = Math.max(180, Math.floor(availableWidth * zoom));
        const fitScale = targetCssWidth / Math.max(1, baseViewport.width);
        const clampedScale = Math.min(3.0, Math.max(0.15, fitScale));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const viewport = page.getViewport({ scale: clampedScale });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const ctx = canvas.getContext('2d');
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));

        if (zoom <= 1.01) {
          canvas.style.width = '100%';
          canvas.style.maxWidth = `${Math.floor(availableWidth)}px`;
          canvas.style.height = 'auto';
        } else {
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.maxWidth = 'none';
          canvas.style.height = `${Math.floor(viewport.height)}px`;
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewport.width, viewport.height);

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) setRendered(true);
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error(`Gagal render halaman PDF #${pageNum}:`, err);
        }
      }
    };

    doRender();
    return () => {
      cancelled = true;
      try { renderTaskRef.current?.cancel?.(); } catch (_e) { /* noop */ }
    };
  }, [pdfDoc, pageNum, shouldRender, availableWidth, zoom]);

  const estHeight = Math.max(160, Math.round(availableWidth * zoom * pageRatio));

  return (
    <div
      ref={wrapRef}
      data-pdf-page={pageNum}
      style={{
        width: '100%',
        scrollMarginTop: isMobile ? 104 : 112,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      {/* Badge nomor halaman kecil di atas kertas */}
      <div style={{
        width: '100%',
        maxWidth: zoom <= 1.01 ? availableWidth : '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 4,
        padding: '0 2px',
      }}>
        <span style={{
          fontSize: 10.5,
          fontWeight: 700,
          color: '#64748b',
        }}>
          Halaman {pageNum} dari {numPages}
        </span>
        {isKunciPage && (
          <span style={{
            fontSize: 10,
            fontWeight: 800,
            color: '#047857',
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            padding: '1px 7px',
            borderRadius: 999,
          }}>
            🔑 Kunci &amp; Pembahasan
          </span>
        )}
      </div>

      {/* Wadah halaman: jika zoom > 100%, bisa geser horizontal mulus tanpa memotong sisi kiri */}
      <div style={{
        width: '100%',
        overflowX: zoom > 1.01 ? 'auto' : 'hidden',
        WebkitOverflowScrolling: 'touch',
        display: 'flex',
        justifyContent: zoom > 1.01 ? 'flex-start' : 'center',
      }}>
        <div style={{
          position: 'relative',
          width: zoom <= 1.01 ? '100%' : 'auto',
          maxWidth: zoom <= 1.01 ? availableWidth : 'none',
          minHeight: rendered ? 'auto' : estHeight,
          background: '#ffffff',
          borderRadius: isMobile ? 8 : 10,
          overflow: 'hidden',
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.12)',
          border: '1px solid #cbd5e1',
          flexShrink: 0,
        }}>
          <canvas
            ref={canvasRef}
            style={{
              display: 'block',
              width: zoom <= 1.01 ? '100%' : undefined,
              height: 'auto',
            }}
          />

          {!rendered && (
            <div style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background: '#f8fafc',
              color: '#64748b',
            }}>
              <Loader2 size={22} color={accentColor} style={{ animation: 'gemPdfSpin 1s linear infinite' }} />
              <span style={{ fontSize: 11.5, fontWeight: 700 }}>Memuat halaman {pageNum}...</span>
            </div>
          )}

          {/* ANTI-SPOILER OVERLAY KHUSUS HALAMAN KUNCI JAWABAN */}
          {isKunciPage && !kunciTerbuka && (
            <div style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.78)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: isMobile ? 16 : 24,
              textAlign: 'center',
              color: '#ffffff',
            }}>
              <div style={{
                width: isMobile ? 44 : 54,
                height: isMobile ? 44 : 54,
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 10,
              }}>
                <Lock size={isMobile ? 20 : 24} color="#fde047" />
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: isMobile ? 15 : 18, fontWeight: 800 }}>
                Kunci Jawaban &amp; Pembahasan Ganda
              </h3>
              <p style={{ margin: '0 0 14px', fontSize: isMobile ? 12 : 13, color: '#e2e8f0', maxWidth: 360, lineHeight: 1.5 }}>
                Sudah mencoba mengerjakan 5 Soal HOTS di atas? Tap tombol ini untuk mencocokkan jawabanmu dengan Cara Gemilang!
              </p>
              <button
                type="button"
                onClick={onUnlockKunci}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: isMobile ? '9px 18px' : '11px 22px',
                  borderRadius: 12,
                  border: 'none',
                  background: '#10b981',
                  color: '#ffffff',
                  fontSize: isMobile ? 12.5 : 13.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 6px 18px rgba(16,185,129,0.4)',
                }}
              >
                <Eye size={15} /> Buka Kunci &amp; Pembahasan
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// KOMPONEN UTAMA: PDF READER SCROLL VERTIKAL HD
// ============================================================================
export default function PdfModulBabReader({
  bab,
  accentColor = '#2563eb',
  initialPage = 1,
  targetPage = null,
  isCompleted = false,
  isMobile = false,
  unlockKunciDefault = false,
  onPageChange,
  onMarkComplete,
}) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(bab?.jumlahHalaman || 1);
  const [currentPage, setCurrentPage] = useState(initialPage || 1);
  const [zoom, setZoom] = useState(1);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [kunciTerbuka, setKunciTerbuka] = useState(Boolean(unlockKunciDefault));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stageWidth, setStageWidth] = useState(isMobile ? 340 : 780);
  const [defaultAspectRatio, setDefaultAspectRatio] = useState(0.707);

  const stageRef = useRef(null);
  const containerRef = useRef(null);
  const pageElsRef = useRef({});
  const pendingScrollPageRef = useRef(null);

  const registerPageEl = useCallback((pageNum, el) => {
    if (el) pageElsRef.current[pageNum] = el;
    else delete pageElsRef.current[pageNum];
  }, []);

  const scrollToPage = useCallback((pageNum) => {
    const clamped = Math.min(Math.max(1, Number(pageNum) || 1), numPages);
    setCurrentPage(clamped);
    const el = pageElsRef.current[clamped];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      pendingScrollPageRef.current = clamped;
    }
  }, [numPages]);

  // Reset saat ganti bab
  useEffect(() => {
    setCurrentPage(initialPage || 1);
    setZoom(1);
    setKunciTerbuka(Boolean(unlockKunciDefault));
    setErrorMsg('');
    pageElsRef.current = {};
    pendingScrollPageRef.current = initialPage > 1 ? initialPage : null;
  }, [bab?.babId, initialPage, unlockKunciDefault]);

  // Sinkronisasi lompat halaman dari daftar subbab di luar
  useEffect(() => {
    if (targetPage && targetPage >= 1 && targetPage <= numPages) {
      if (pdfDoc) {
        setTimeout(() => scrollToPage(targetPage), 80);
      } else {
        pendingScrollPageRef.current = targetPage;
        setCurrentPage(targetPage);
      }
    }
  }, [targetPage, numPages, pdfDoc, scrollToPage]);

  // Ukur lebar kontainer secara akurat dengan ResizeObserver (anti-terpotong)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;

    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 100) setStageWidth(w);
    };
    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateWidth());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [loadingPdf, isFullscreen]);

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
        // Ukur rasio halaman 1 agar placeholder halaman lain akurat
        try {
          const p1 = await doc.getPage(1);
          const vp = p1.getViewport({ scale: 1 });
          if (!cancelled && vp.width > 0) {
            setDefaultAspectRatio(vp.height / vp.width);
          }
        } catch (_e) { /* noop */ }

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

  // Eksekusi lompat halaman tertunda setelah PDF selesai dimuat
  useEffect(() => {
    if (!loadingPdf && pdfDoc && pendingScrollPageRef.current) {
      const target = pendingScrollPageRef.current;
      pendingScrollPageRef.current = null;
      setTimeout(() => {
        const el = pageElsRef.current[target];
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  }, [loadingPdf, pdfDoc]);

  // Lacak halaman aktif secara otomatis saat siswa menggulir ke bawah
  useEffect(() => {
    if (loadingPdf || !pdfDoc || typeof IntersectionObserver === 'undefined') return undefined;
    const els = Object.values(pageElsRef.current).filter(Boolean);
    if (els.length === 0) return undefined;

    const ratios = new Map();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const p = Number(entry.target.getAttribute('data-pdf-page'));
          if (!Number.isNaN(p)) ratios.set(p, entry.intersectionRatio);
        });
        let bestPage = null;
        let bestRatio = 0;
        ratios.forEach((r, p) => {
          if (r > bestRatio) {
            bestRatio = r;
            bestPage = p;
          }
        });
        if (bestPage && bestRatio > 0.15) {
          setCurrentPage((prev) => (prev === bestPage ? prev : bestPage));
        }
      },
      { threshold: [0.15, 0.35, 0.6, 0.85] }
    );

    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [loadingPdf, pdfDoc, numPages]);

  // Laporkan progres baca ke parent saat currentPage berubah
  useEffect(() => {
    if (pdfDoc && currentPage >= 1) {
      onPageChange?.(currentPage, numPages);
    }
  }, [pdfDoc, currentPage, numPages, onPageChange]);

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

  const availableWidth = Math.max(200, stageWidth - (isMobile ? 14 : 38));
  const isKunciCurrent = bab?.halamanKunci && currentPage >= bab.halamanKunci;
  const pct = Math.round((currentPage / Math.max(1, numPages)) * 100);
  const pageNumbers = Array.from({ length: numPages }, (_, i) => i + 1);

  return (
    <div
      ref={containerRef}
      style={{
        background: '#ffffff',
        borderRadius: isFullscreen ? 0 : (isMobile ? 14 : 18),
        border: isFullscreen ? 'none' : '1px solid #e2e8f0',
        boxShadow: isMobile ? '0 3px 12px rgba(15, 23, 42, 0.05)' : '0 6px 24px rgba(15, 23, 42, 0.06)',
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        boxSizing: 'border-box',
      }}
    >
      <style>{`@keyframes gemPdfSpin { to { transform: rotate(360deg); } }`}</style>

      {/* STICKY HEADER: TOOLBAR + LOMPAT CEPAT SUBBAB */}
      <div style={{
        position: 'sticky',
        top: 0,
        zIndex: 15,
        background: '#ffffff',
        borderTopLeftRadius: isFullscreen ? 0 : (isMobile ? 14 : 18),
        borderTopRightRadius: isFullscreen ? 0 : (isMobile ? 14 : 18),
        borderBottom: '1px solid #e2e8f0',
        boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
      }}>
        {/* BARIS 1: HALAMAN AKTIF + KONTROL ZOOM */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: isMobile ? '8px 10px' : '10px 16px',
          background: '#f8fafc',
          borderTopLeftRadius: isFullscreen ? 0 : (isMobile ? 14 : 18),
          borderTopRightRadius: isFullscreen ? 0 : (isMobile ? 14 : 18),
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
            <span style={{
              fontSize: 11.5,
              fontWeight: 800,
              color: '#ffffff',
              background: accentColor,
              padding: '3px 9px',
              borderRadius: 999,
              flexShrink: 0,
            }}>
              Hal {currentPage}/{numPages}
            </span>
            <span style={{
              fontSize: isMobile ? 11.5 : 12,
              color: '#475569',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {currentPage === 1
                ? '🗺️ Mind Map'
                : isKunciCurrent
                  ? '🔑 Kunci & Pembahasan'
                  : currentPage >= (bab?.halamanLatihan || 999)
                    ? '📝 Latihan HOTS'
                    : '📖 Materi Gemilang'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.2).toFixed(2)))}
              disabled={zoom <= 1}
              title="Perkecil"
              style={{ ...toolBtnStyle, opacity: zoom <= 1 ? 0.45 : 1, padding: isMobile ? '5px 6px' : '6px 8px' }}
            >
              <ZoomOut size={14} />
            </button>
            <span style={{ fontSize: 11, fontWeight: 800, color: '#334155', minWidth: 36, textAlign: 'center' }}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(2)))}
              title="Perbesar untuk baca lebih dekat"
              style={{ ...toolBtnStyle, padding: isMobile ? '5px 6px' : '6px 8px' }}
            >
              <ZoomIn size={14} />
            </button>
            {zoom > 1 && (
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Pas Lebar Layar"
                style={{ ...toolBtnStyle, padding: isMobile ? '5px 6px' : '6px 8px' }}
              >
                <RotateCcw size={13} />
              </button>
            )}
            {!isMobile && (
              <button type="button" onClick={toggleFullscreen} title="Layar Penuh" style={toolBtnStyle}>
                {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            )}
            <a
              href={bab?.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Buka PDF di tab baru"
              style={{
                ...toolBtnStyle,
                textDecoration: 'none',
                padding: isMobile ? '5px 7px' : '6px 10px',
                gap: 4,
                fontSize: 11.5,
                fontWeight: 700,
                color: accentColor,
              }}
            >
              <ExternalLink size={13} /> {!isMobile && 'Tab Baru'}
            </a>
          </div>
        </div>

        {/* BARIS 2: PILL LOMPAT CEPAT BAGIAN MODUL */}
        <div className="gem-scroll-x" style={{
          display: 'flex',
          gap: 6,
          overflowX: 'auto',
          padding: isMobile ? '6px 10px' : '7px 14px',
          background: '#ffffff',
        }}>
          <button
            type="button"
            onClick={() => scrollToPage(1)}
            style={pillJumpStyle(currentPage === 1, accentColor)}
          >
            🗺️ Mind Map
          </button>
          {(bab?.subbab || []).map((sb, idx) => {
            const nextSbPage = bab.subbab?.[idx + 1]?.halaman || bab.halamanLatihan || (numPages + 1);
            const isActiveSb = currentPage >= sb.halaman && currentPage < nextSbPage;
            return (
              <button
                key={sb.huruf}
                type="button"
                onClick={() => scrollToPage(sb.halaman)}
                style={pillJumpStyle(isActiveSb, accentColor)}
                title={sb.judul}
              >
                Subbab {sb.huruf}
              </button>
            );
          })}
          {bab?.halamanLatihan && (
            <button
              type="button"
              onClick={() => scrollToPage(bab.halamanLatihan)}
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
              onClick={() => scrollToPage(bab.halamanKunci)}
              style={pillJumpStyle(currentPage >= bab.halamanKunci, '#059669')}
            >
              🔑 Kunci &amp; Pembahasan
            </button>
          )}
        </div>

        {/* GARIS PROGRES TIPIS */}
        <div style={{ height: 3, background: '#f1f5f9', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: accentColor, transition: 'width 0.2s ease' }} />
        </div>
      </div>

      {/* AREA GULIR VERTIKAL SEMUA HALAMAN PDF */}
      <div
        ref={stageRef}
        style={{
          position: 'relative',
          background: '#e2e8f0',
          minHeight: isMobile ? 260 : 440,
          maxHeight: isFullscreen ? 'calc(100vh - 108px)' : 'none',
          overflowY: isFullscreen ? 'auto' : 'visible',
          padding: isMobile ? '10px 6px 14px' : '16px 18px 20px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: isMobile ? 12 : 16,
          boxSizing: 'border-box',
          width: '100%',
        }}
      >
        {loadingPdf ? (
          <div style={{ textAlign: 'center', padding: 48, color: '#475569' }}>
            <Loader2 size={32} color={accentColor} style={{ animation: 'gemPdfSpin 1s linear infinite', marginBottom: 10 }} />
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>Memuat Modul HD Gemilang...</div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
              {bab?.fileSizeMB ? `Ukuran ringan ${bab.fileSizeMB} MB · Gulir ke bawah untuk membaca` : 'Mohon tunggu sebentar'}
            </div>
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
          pageNumbers.map((pageNum) => (
            <PdfScrollPageCard
              key={`${bab?.babId || bab?.pdfUrl}-p-${pageNum}`}
              pdfDoc={pdfDoc}
              pageNum={pageNum}
              numPages={numPages}
              availableWidth={availableWidth}
              zoom={zoom}
              defaultAspectRatio={defaultAspectRatio}
              isMobile={isMobile}
              isKunciPage={Boolean(bab?.halamanKunci && pageNum >= bab.halamanKunci)}
              kunciTerbuka={kunciTerbuka}
              onUnlockKunci={() => setKunciTerbuka(true)}
              onRegisterEl={registerPageEl}
              accentColor={accentColor}
            />
          ))
        )}
      </div>

      {/* FOOTER SELESAI MEMBACA + TOMBOL KE ATAS */}
      <div style={{
        padding: isMobile ? '10px 10px' : '12px 18px',
        background: '#ffffff',
        borderTop: '1px solid #e2e8f0',
        borderBottomLeftRadius: isFullscreen ? 0 : (isMobile ? 14 : 18),
        borderBottomRightRadius: isFullscreen ? 0 : (isMobile ? 14 : 18),
        display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: isMobile ? 'stretch' : 'center',
        justifyContent: 'space-between',
        gap: 8,
      }}>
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

        <button
          type="button"
          onClick={() => scrollToPage(1)}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5,
            padding: '9px 14px', minHeight: 40, borderRadius: 11,
            border: '1px solid #e2e8f0', background: '#f8fafc', color: '#334155',
            fontSize: 12, fontWeight: 700, cursor: 'pointer',
          }}
        >
          <ArrowUp size={14} /> Kembali ke Halaman 1
        </button>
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
  padding: '5px 10px',
  borderRadius: 999,
  border: active ? `1.5px solid ${color}` : '1px solid #e2e8f0',
  background: active ? color : '#f8fafc',
  color: active ? '#ffffff' : '#475569',
  fontSize: 11.5,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});
