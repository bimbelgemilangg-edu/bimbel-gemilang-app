// src/components/TombolInstallPwa.jsx
// Tombol 1-klik "Pasang Aplikasi Bimbel Gemilang (Gratis)" untuk Android, iPhone & Laptop.
// Otomatis tersembunyi bila aplikasi sudah dibuka dalam mode terpasang (standalone).
import React, { useEffect, useState } from 'react';
import { Download, Smartphone, X, CheckCircle2, Share } from 'lucide-react';

// Tangkap event beforeinstallprompt sejak awal halaman dimuat agar tidak pernah terlewat
let deferredInstallPromptGlobal = null;
const promptListeners = new Set();

if (typeof window !== 'undefined' && !window.__gemilangPwaListenerBound) {
  window.__gemilangPwaListenerBound = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPromptGlobal = e;
    promptListeners.forEach((fn) => fn(e));
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPromptGlobal = null;
    promptListeners.forEach((fn) => fn(null));
  });
}

function cekSudahStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

function deteksiIos() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
}

export default function TombolInstallPwa({ variant = 'card' }) {
  const [promptEvt, setPromptEvt] = useState(() => deferredInstallPromptGlobal);
  const [sudahTerpasang, setSudahTerpasang] = useState(() => cekSudahStandalone());
  const [bukaPanduan, setBukaPanduan] = useState(false);
  const [baruTerpasang, setBaruTerpasang] = useState(false);
  const isIos = deteksiIos();

  useEffect(() => {
    const onPrompt = (ev) => setPromptEvt(ev);
    promptListeners.add(onPrompt);

    const onInstalled = () => {
      setSudahTerpasang(true);
      setBaruTerpasang(true);
      setPromptEvt(null);
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      promptListeners.delete(onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (sudahTerpasang && !baruTerpasang) return null;

  const handleKlikPasang = async () => {
    if (promptEvt && typeof promptEvt.prompt === 'function') {
      try {
        promptEvt.prompt();
        const choice = await promptEvt.userChoice;
        if (choice?.outcome === 'accepted') {
          deferredInstallPromptGlobal = null;
          setPromptEvt(null);
          setBaruTerpasang(true);
          setSudahTerpasang(true);
        }
        return;
      } catch (_e) {
        // Fallback ke panduan manual
      }
    }
    setBukaPanduan(true);
  };

  if (baruTerpasang) {
    return (
      <div style={{
        marginTop: variant === 'card' ? 12 : 0,
        marginBottom: variant === 'sidebar' ? 8 : 0,
        padding: '10px 12px',
        borderRadius: 12,
        background: 'rgba(16, 185, 129, 0.14)',
        border: '1px solid rgba(16, 185, 129, 0.4)',
        color: variant === 'sidebar' ? '#6ee7b7' : '#047857',
        fontSize: 12,
        fontWeight: 700,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}>
        <CheckCircle2 size={16} />
        <span>Aplikasi Bimbel Gemilang berhasil dipasang di perangkatmu!</span>
      </div>
    );
  }

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleKlikPasang}
          style={{
            width: '100%',
            padding: '9px 12px',
            marginBottom: 8,
            borderRadius: 10,
            border: '1px solid rgba(56, 189, 248, 0.38)',
            background: 'linear-gradient(135deg, rgba(37,99,235,0.28) 0%, rgba(14,165,233,0.22) 100%)',
            color: '#e0f2fe',
            fontSize: 11.5,
            fontWeight: 800,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
            flexShrink: 0,
          }}
        >
          <Download size={14} />
          <span>Pasang Aplikasi (Gratis)</span>
        </button>
      ) : (
        <div style={{
          marginTop: 14,
          padding: '12px 14px',
          borderRadius: 14,
          background: 'linear-gradient(135deg, rgba(37,99,235,0.16) 0%, rgba(124,58,237,0.14) 100%)',
          border: '1px solid rgba(96, 165, 250, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 180px', minWidth: 0 }}>
            <img
              src="/pwa-192x192.png"
              alt="Logo Bimbel Gemilang"
              style={{
                width: 38, height: 38, borderRadius: 10, background: '#ffffff',
                padding: 3, objectFit: 'contain', flexShrink: 0,
                boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#f8fafc', lineHeight: 1.25 }}>
                Unduh Aplikasi Bimbel Gemilang
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2, lineHeight: 1.3 }}>
                100% Gratis · Layar penuh seperti aplikasi HP
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleKlikPasang}
            style={{
              padding: '8px 14px',
              borderRadius: 10,
              border: 'none',
              background: 'linear-gradient(135deg, #2563eb 0%, #0ea5e9 100%)',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(37, 99, 235, 0.32)',
            }}
          >
            <Download size={14} />
            <span>Pasang di HP</span>
          </button>
        </div>
      )}

      {/* MODAL PANDUAN RINGKAS UNTUK IPHONE (SAFARI) / BROWSER MANUAL */}
      {bukaPanduan && (
        <div
          onClick={() => setBukaPanduan(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 10000,
            background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff', color: '#0f172a', borderRadius: 18,
              maxWidth: 420, width: '100%', padding: 20,
              boxShadow: '0 24px 48px rgba(15,23,42,0.3)',
              fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src="/pwa-192x192.png"
                  alt="Logo Bimbel Gemilang"
                  style={{ width: 38, height: 38, borderRadius: 10, border: '1px solid #e2e8f0', padding: 2 }}
                />
                <div>
                  <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 900, color: '#0f172a' }}>
                    Pasang Aplikasi Bimbel Gemilang
                  </h3>
                  <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                    100% Gratis · Tanpa Play Store / App Store
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBukaPanduan(false)}
                style={{ border: 'none', background: '#f1f5f9', borderRadius: 8, padding: 6, cursor: 'pointer', color: '#475569' }}
              >
                <X size={16} />
              </button>
            </div>

            {isIos ? (
              <div style={{ background: '#f8fafc', borderRadius: 12, padding: 14, border: '1px solid #e2e8f0', fontSize: 13, lineHeight: 1.65 }}>
                <div style={{ fontWeight: 800, color: '#1d4ed8', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Share size={15} /> Cara Pasang di iPhone / iPad (Safari):
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, color: '#334155', fontWeight: 600 }}>
                  <li>Ketuk tombol <strong>Bagikan (⬆️)</strong> di bagian bawah layar Safari.</li>
                  <li>Geser ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</li>
                  <li>Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas — ikon logo Bimbel Gemilang langsung muncul di HP-mu!</li>
                </ol>
              </div>
            ) : (
              <div style={{ background: '#f8fafc', borderRadius: 12, padding: 14, border: '1px solid #e2e8f0', fontSize: 13, lineHeight: 1.65 }}>
                <div style={{ fontWeight: 800, color: '#1d4ed8', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Smartphone size={15} /> Cara Pasang di Android / Laptop (Chrome):
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, color: '#334155', fontWeight: 600 }}>
                  <li>Buka halaman ini lewat <strong>Google Chrome</strong>.</li>
                  <li>Ketuk ikon menu titik tiga <strong>(⋮)</strong> di pojok kanan atas (atau ikon <strong>Pasang</strong> di kotak alamat browser).</li>
                  <li>Pilih <strong>Pasang aplikasi / Tambahkan ke layar utama</strong> → ketuk <strong>Pasang</strong>.</li>
                </ol>
              </div>
            )}

            <p style={{ margin: '12px 0 14px', fontSize: 11.5, color: '#64748b', lineHeight: 1.5 }}>
              Setelah dipasang, buka Bimbel Gemilang langsung dari ikon layar utama — tampil layar penuh tanpa alamat browser dan otomatis mendapat update materi terbaru.
            </p>

            <button
              type="button"
              onClick={() => setBukaPanduan(false)}
              style={{
                width: '100%', padding: '10px 14px', borderRadius: 10, border: 'none',
                background: '#2563eb', color: '#ffffff', fontSize: 13, fontWeight: 800, cursor: 'pointer',
              }}
            >
              Siap, Mengerti!
            </button>
          </div>
        </div>
      )}
    </>
  );
}
