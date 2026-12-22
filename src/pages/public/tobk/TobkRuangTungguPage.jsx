// src/pages/public/tobk/TobkRuangTungguPage.jsx
// ============================================================
// RUANG TUNGGU TOBK PUBLIK & VERIFIKASI TOKEN
// (Cek Kamera Pengawas Anti-Hitam, Wajib Foto Wajah, Tata Tertib, & Kunci Token)
// ============================================================

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert, Camera, Key, CheckCircle, AlertCircle, Play,
  ArrowLeft, RefreshCw, Lock
} from 'lucide-react';
import {
  ambilSesiPesertaAktif, ambilEventTobkById, ambilEventTobkAktifPublik,
  validasiTokenPeserta
} from '../../../services/tobkPublikService';

// Analisis kecerahan frame video untuk mendeteksi kamera hitam / tertutup / rusak
function ukurKecerahanFrame(videoEl) {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
    return { valid: false, rataLuma: 0, maksLuma: 0, alasan: 'Kamera belum mengirim gambar' };
  }
  try {
    const w = 48;
    const h = 36;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(videoEl, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    let sumLuma = 0;
    let maxLuma = 0;
    const totalPx = w * h;
    for (let i = 0; i < data.length; i += 4) {
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sumLuma += luma;
      if (luma > maxLuma) maxLuma = luma;
    }
    const rataLuma = sumLuma / Math.max(1, totalPx);
    // Kamera hitam/tertutup rata-rata luma sangat rendah (< 10) dan hampir tidak ada piksel terang (< 24)
    const hitamTotal = rataLuma < 10 && maxLuma < 24;
    return {
      valid: !hitamTotal,
      rataLuma: Math.round(rataLuma),
      maksLuma: Math.round(maxLuma),
      alasan: hitamTotal ? 'Layar kamera terdeteksi hitam/gelap total' : '',
    };
  } catch {
    return { valid: true, rataLuma: 50, maksLuma: 120, alasan: '' };
  }
}

export default function TobkRuangTungguPage() {
  const navigate = useNavigate();
  const [peserta, setPeserta] = useState(null);
  const [eventData, setEventData] = useState(null);
  const [tokenInput, setTokenInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [kameraErrorMsg, setKameraErrorMsg] = useState('');

  // Status Kamera: 'meminta' | 'aktif' | 'gelap' | 'ditolak'
  const [statusKamera, setStatusKamera] = useState('meminta');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Wajib jepret foto segar di sesi ruang tunggu ini (tidak otomatis lolos pakai foto hitam lama)
  const [fotoProfil, setFotoProfil] = useState(() => {
    const sesi = ambilSesiPesertaAktif();
    const cached = sesi?.fotoProfil || (sesi?.pesertaId ? localStorage.getItem(`tobk_foto_profil_${sesi.pesertaId}`) : null) || null;
    // Tolak dataURL kosong/rusak
    return (cached && typeof cached === 'string' && cached.startsWith('data:image/') && cached.length > 2500) ? cached : null;
  });

  // Cek token dari URL / session jika siswa masuk lewat Scan QR Code
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenUrl = params.get('token');
    const prefill = tokenUrl || sessionStorage.getItem('tobk_prefill_token');
    if (prefill) {
      setTokenInput(prefill.toUpperCase());
    }
  }, []);

  // Muat Sesi Peserta
  useEffect(() => {
    async function muat() {
      const sesi = ambilSesiPesertaAktif();
      if (!sesi || !sesi.nama) {
        navigate('/tobk');
        return;
      }
      setPeserta(sesi);
      if (sesi.fotoProfil && sesi.fotoProfil.startsWith('data:image/') && sesi.fotoProfil.length > 2500) {
        setFotoProfil(sesi.fotoProfil);
      }

      let ev = null;
      if (sesi.eventId) {
        ev = await ambilEventTobkById(sesi.eventId);
      }
      if (!ev) {
        ev = await ambilEventTobkAktifPublik();
      }
      setEventData(ev);
      setLoading(false);
    }
    muat();
  }, [navigate]);

  // Inisialisasi Kamera Pengawas (dengan fallback lintas HP Android/iOS & Laptop)
  const aktifkanKamera = useCallback(async () => {
    setStatusKamera('meminta');
    setKameraErrorMsg('');
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatusKamera('ditolak');
        setKameraErrorMsg('Browser tidak mendukung akses kamera. Buka lewat Chrome atau Safari terbaru.');
        return;
      }

      const constraintsList = [
        { video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } }, audio: false },
        { video: { facingMode: 'user' }, audio: false },
        { video: true, audio: false },
      ];

      let stream = null;
      for (const c of constraintsList) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(c);
          if (stream) break;
        } catch {
          // Coba constraint berikutnya
        }
      }

      if (!stream) {
        setStatusKamera('ditolak');
        setKameraErrorMsg('Izin kamera ditolak atau kamera sedang dipakai aplikasi lain.');
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch { /* autoplay fallback */ }
      }

      // Tunggu sebentar hingga frame pertama benar-benar keluar lalu cek kecerahan
      setTimeout(() => {
        const cek = ukurKecerahanFrame(videoRef.current);
        if (!cek.valid) {
          setStatusKamera('gelap');
          setKameraErrorMsg('Kamera terdeteksi hitam/gelap. Pastikan lensa depan tidak tertutup, cahaya cukup, lalu klik Muat Ulang Kamera.');
        } else {
          setStatusKamera('aktif');
          setKameraErrorMsg('');
        }
      }, 700);
    } catch (err) {
      console.warn('Gagal akses webcam:', err);
      setStatusKamera('ditolak');
      setKameraErrorMsg('Izin akses kamera belum diberikan. Klik Izinkan Kamera pada browser Anda.');
    }
  }, []);

  useEffect(() => {
    if (!loading) {
      aktifkanKamera();
    }
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [loading, aktifkanKamera]);

  // Pantau berkala agar jika kamera tiba-tiba jadi hitam atau baru menyala terang, status langsung akurat
  useEffect(() => {
    if (loading || statusKamera === 'ditolak' || statusKamera === 'meminta') return undefined;
    const interval = setInterval(() => {
      const stream = streamRef.current;
      const track = stream?.getVideoTracks?.()[0];
      if (!track || track.readyState !== 'live' || track.muted) {
        setStatusKamera('gelap');
        setKameraErrorMsg('Sinyal kamera terputus atau hitam. Klik Muat Ulang Kamera.');
        return;
      }
      const cek = ukurKecerahanFrame(videoRef.current);
      if (!cek.valid) {
        setStatusKamera('gelap');
        setKameraErrorMsg('Kamera terlihat hitam/gelap. Buka penutup lensa atau arahkan ke wajah dengan cahaya cukup.');
      } else {
        setStatusKamera('aktif');
        setKameraErrorMsg('');
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [loading, statusKamera]);

  // Fungsi Jepret Foto Profil dari Webcam (TOLAK frame hitam/kosong!)
  const ambilFotoWajah = () => {
    setErrorMsg('');
    if (!videoRef.current) return;

    const cek = ukurKecerahanFrame(videoRef.current);
    if (!cek.valid) {
      setStatusKamera('gelap');
      setKameraErrorMsg('Tidak bisa menjepret karena gambar kamera hitam/gelap. Pastikan wajah terlihat jelas atau klik Muat Ulang Kamera.');
      return;
    }

    try {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setFotoProfil(dataUrl);
      setKameraErrorMsg('');

      if (peserta?.pesertaId) {
        localStorage.setItem(`tobk_foto_profil_${peserta.pesertaId}`, dataUrl);
        const sesi = ambilSesiPesertaAktif();
        if (sesi) {
          sesi.fotoProfil = dataUrl;
          localStorage.setItem('tobk_peserta_sesi', JSON.stringify(sesi));
        }
      }
    } catch (e) {
      console.warn('Gagal menjepret foto profil:', e);
      setKameraErrorMsg('Gagal memotret wajah. Silakan coba Muat Ulang Kamera.');
    }
  };

  // Default WAJIB kamera + foto wajah (kecuali event secara eksplisit mengatur wajibKamera === false)
  const wajibKameraAktif = eventData?.wajibKamera !== false;
  const syaratKameraOk = !wajibKameraAktif || statusKamera === 'aktif';
  const syaratFotoOk = !wajibKameraAktif || Boolean(fotoProfil);
  const siapMasukkanToken = syaratKameraOk && syaratFotoOk;

  // Submit Token & Masuk CBT
  const handleMulaiUjian = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (wajibKameraAktif) {
      const cekLive = ukurKecerahanFrame(videoRef.current);
      if (statusKamera !== 'aktif' || !cekLive.valid) {
        setStatusKamera(statusKamera === 'ditolak' ? 'ditolak' : 'gelap');
        setErrorMsg('Kamera pengawas wajib menyala dan wajah terlihat jelas (tidak hitam) sebelum memasukkan token ujian!');
        return;
      }
      if (!fotoProfil) {
        setErrorMsg('Silakan klik tombol "Jepret Foto Wajah (Foto Profil CBT)" terlebih dahulu sebelum memulai ujian!');
        return;
      }
    }

    if (!tokenInput.trim()) {
      setErrorMsg('Masukkan kode token ujian yang diumumkan Admin!');
      return;
    }

    setValidating(true);
    try {
      const hasil = await validasiTokenPeserta(eventData?.id, tokenInput);
      if (!hasil.valid) {
        setErrorMsg(hasil.message);
        return;
      }

      // Simpan tanda verifikasi kamera + replace history agar tombol Back HP tidak mudah keluar ke ruang tunggu
      try {
        sessionStorage.setItem('tobk_verifikasi_kamera_ok', '1');
      } catch { /* ignore */ }
      navigate('/tobk/cbt', { replace: true });
    } catch (err) {
      setErrorMsg('Gagal memvalidasi token: ' + err.message);
    } finally {
      setValidating(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#0f172a', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'sans-serif' }}>
        Memuat Ruang Tunggu CBT...
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0f172a', color: '#f8fafc', fontFamily: 'system-ui, -apple-system, sans-serif', padding: '24px 16px' }}>
      <div style={{ maxWidth: '960px', margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '16px', marginBottom: '24px', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <span style={{ fontSize: '11px', background: 'rgba(245,158,11,0.2)', color: '#fbbf24', padding: '4px 10px', borderRadius: '12px', fontWeight: 700, textTransform: 'uppercase' }}>
              Ruang Tunggu CBT Resmi
            </span>
            <h1 style={{ fontSize: '22px', fontWeight: 800, margin: '6px 0 0', color: '#ffffff' }}>
              {eventData?.judul || 'TRY OUT AKBAR GEMILANG'}
            </h1>
          </div>

          <button
            onClick={() => navigate('/tobk')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'transparent', color: '#94a3b8', border: '1px solid #334155', padding: '6px 12px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer' }}
          >
            <ArrowLeft size={14} /> Ganti Data
          </button>
        </div>

        {/* Identitas Peserta */}
        <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '14px', padding: '16px 20px', marginBottom: '24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: '#3b82f6', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '16px', border: fotoProfil ? '2px solid #22c55e' : 'none', flexShrink: 0 }}>
              {fotoProfil ? (
                <img src={fotoProfil} alt="Foto Profil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                peserta?.nama ? peserta.nama.charAt(0).toUpperCase() : 'P'
              )}
            </div>
            <div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Nama Peserta</div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: '#ffffff' }}>{peserta?.nama}</div>
            </div>
          </div>

          <div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>Asal Sekolah &amp; Kota</div>
            <div style={{ fontSize: '13px', fontWeight: 600 }}>{peserta?.asalSekolah} {peserta?.kota ? `(${peserta.kota})` : ''}</div>
          </div>

          <div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>Target Pilihan</div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: '#38bdf8' }}>
              {peserta?.targetPtn || 'PTN Favorit'} {peserta?.targetJurusan ? `· ${peserta.targetJurusan}` : ''}
            </div>
          </div>
        </div>

        {/* Konten Utama: 2 Kolom (Kamera & Tata Tertib) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '24px', marginBottom: '24px' }}>
          {/* Box Kiri: Cek Kesiapan Kamera */}
          <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '16px', padding: '20px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Camera size={18} style={{ color: '#38bdf8' }} />
                <span style={{ fontSize: '14px', fontWeight: 700 }}>Pemeriksaan Kamera Pengawas</span>
              </div>

              {statusKamera === 'aktif' ? (
                <span style={{ background: 'rgba(34,197,94,0.2)', color: '#4ade80', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                  🟢 Kamera Siap
                </span>
              ) : statusKamera === 'gelap' ? (
                <span style={{ background: 'rgba(245,158,11,0.2)', color: '#fbbf24', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                  ⚠️ Kamera Hitam/Gelap
                </span>
              ) : (
                <span style={{ background: 'rgba(239,68,68,0.2)', color: '#f87171', fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '6px' }}>
                  🔴 Belum Terhubung
                </span>
              )}
            </div>

            {/* Video Preview */}
            <div style={{ position: 'relative', width: '100%', height: '220px', background: '#020617', borderRadius: '12px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', border: statusKamera === 'aktif' ? '1.5px solid #22c55e' : '1.5px solid #ef4444' }}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
              />

              {(statusKamera === 'ditolak' || statusKamera === 'meminta') && (
                <div style={{ position: 'absolute', inset: 0, background: 'rgba(15,23,42,0.88)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '16px', textAlign: 'center' }}>
                  <AlertCircle size={32} style={{ color: '#ef4444', marginBottom: '8px' }} />
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#ffffff', marginBottom: '4px' }}>
                    {statusKamera === 'meminta' ? 'Menghubungkan Kamera...' : 'Izin Akses Kamera Wajib Diaktifkan'}
                  </div>
                  <p style={{ fontSize: '11.5px', color: '#cbd5e1', margin: '0 0 12px', maxWidth: '280px', lineHeight: 1.5 }}>
                    {kameraErrorMsg || 'Token ujian terkunci sampai kamera pengawas menyala dan foto wajah Anda berhasil dijepret.'}
                  </p>
                  <button
                    type="button"
                    onClick={aktifkanKamera}
                    style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <RefreshCw size={14} /> Izinkan / Muat Ulang Kamera
                  </button>
                </div>
              )}

              {statusKamera === 'gelap' && (
                <div style={{ position: 'absolute', inset: 0, background: 'rgba(15,23,42,0.78)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '16px', textAlign: 'center' }}>
                  <AlertCircle size={30} style={{ color: '#fbbf24', marginBottom: '8px' }} />
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#fef08a', marginBottom: '4px' }}>
                    Kamera Terdeteksi Hitam / Terhalang
                  </div>
                  <p style={{ fontSize: '11.5px', color: '#e2e8f0', margin: '0 0 12px', maxWidth: '290px', lineHeight: 1.45 }}>
                    Pastikan jari/stiker tidak menutupi kamera depan, nyalakan lampu ruangan, atau tutup aplikasi lain yang memakai kamera.
                  </p>
                  <button
                    type="button"
                    onClick={aktifkanKamera}
                    style={{ background: '#f59e0b', color: '#0f172a', border: 'none', padding: '8px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <RefreshCw size={14} /> Muat Ulang Kamera
                  </button>
                </div>
              )}
            </div>

            {kameraErrorMsg && statusKamera === 'aktif' && (
              <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: 'rgba(239,68,68,0.16)', border: '1px solid rgba(239,68,68,0.4)', color: '#fecaca', fontSize: 11.5, fontWeight: 600 }}>
                {kameraErrorMsg}
              </div>
            )}

            {/* Tombol Ambil Foto Profil Wajah */}
            {statusKamera === 'aktif' && (
              <div style={{ marginTop: '12px' }}>
                {fotoProfil ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.35)', borderRadius: '10px', padding: '8px 12px', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <img src={fotoProfil} alt="Foto Siswa" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #22c55e' }} />
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#4ade80' }}>✓ Foto Wajah Terverifikasi</div>
                        <div style={{ fontSize: '10.5px', color: '#94a3b8' }}>Siap lanjut memasukkan token ujian</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={ambilFotoWajah}
                      style={{ background: '#334155', color: '#e2e8f0', border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                    >
                      Foto Ulang
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={ambilFotoWajah}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      background: '#2563eb',
                      color: '#ffffff',
                      border: 'none',
                      padding: '11px 16px',
                      borderRadius: '8px',
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      boxShadow: '0 2px 10px rgba(37,99,235,0.38)',
                    }}
                  >
                    <Camera size={16} /> Wajib Jepret Foto Wajah Dulu (Foto Profil CBT)
                  </button>
                )}
              </div>
            )}

            <p style={{ fontSize: '11px', color: '#94a3b8', margin: '12px 0 0', lineHeight: 1.5 }}>
              💡 Pastikan wajah Anda terlihat jelas (tidak hitam/gelap). Kotak token otomatis terbuka setelah kamera aktif dan foto wajah dijepret.
            </p>
          </div>

          {/* Box Kanan: Tata Tertib & Ketentuan Ujian */}
          <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '16px', padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <ShieldAlert size={18} style={{ color: '#fbbf24' }} />
              <span style={{ fontSize: '14px', fontWeight: 700 }}>Tata Tertib &amp; Anti-Kecurangan</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px', color: '#cbd5e1', lineHeight: 1.5 }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <span style={{ color: '#38bdf8', fontWeight: 700 }}>1.</span>
                <span><strong>Mode Ujian Terkunci &amp; Layar Tetap Menyala:</strong> Tombol kembali (Back) dikunci selama ujian berlangsung dan sistem menjaga layar HP tetap menyala saat Anda berhitung di kertas.</span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <span style={{ color: '#ef4444', fontWeight: 700 }}>2.</span>
                <span><strong>Sistem 3 Strike (Pelanggaran):</strong> Dilarang berpindah ke tab atau aplikasi lain (Google, WhatsApp, kalkulator, split screen). Pelanggaran 3x akan menghentikan ujian otomatis.</span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <span style={{ color: '#4ade80', fontWeight: 700 }}>3.</span>
                <span><strong>Kamera &amp; Foto Wajah Wajib:</strong> Kamera harus aktif normal (tidak hitam) dan foto wajah wajib dijepret sebelum token bisa dimasukkan.</span>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <span style={{ color: '#fbbf24', fontWeight: 700 }}>4.</span>
                <span><strong>Simpan Jawaban Otomatis:</strong> Jawaban tersimpan otomatis secara real-time. Jika waktu habis, jawaban otomatis diserahkan.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Form Input Token Ujian (TERKUNCI HINGGA KAMERA & FOTO WAJAH VALID!) */}
        <div style={{
          background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
          border: `1.5px solid ${siapMasukkanToken ? '#3b82f6' : '#475569'}`,
          borderRadius: '18px',
          padding: '26px 20px',
          textAlign: 'center',
          boxShadow: siapMasukkanToken ? '0 10px 25px -5px rgba(59,130,246,0.22)' : 'none',
        }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: siapMasukkanToken ? '#60a5fa' : '#fbbf24', fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', marginBottom: '8px' }}>
            {siapMasukkanToken ? <Key size={14} /> : <Lock size={14} />}
            {siapMasukkanToken ? 'Langkah Terakhir: Verifikasi Akses' : 'Token Masih Terkunci — Selesaikan Syarat Kamera'}
          </div>

          <h2 style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 8px', color: '#ffffff' }}>
            Masukkan Token Ujian Resmi
          </h2>

          {/* Checklist Syarat Wajib Sebelum Token Terbuka */}
          {wajibKameraAktif && (
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px', margin: '0 auto 16px', maxWidth: '560px' }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '5px 11px', borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                background: syaratKameraOk ? 'rgba(34,197,94,0.18)' : 'rgba(239,68,68,0.18)',
                color: syaratKameraOk ? '#4ade80' : '#fca5a5',
                border: `1px solid ${syaratKameraOk ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)'}`,
              }}>
                {syaratKameraOk ? <CheckCircle size={13} /> : <AlertCircle size={13} />}
                1. Kamera Aktif (Tidak Hitam)
              </span>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '5px 11px', borderRadius: 999, fontSize: 11.5, fontWeight: 700,
                background: syaratFotoOk ? 'rgba(34,197,94,0.18)' : 'rgba(245,158,11,0.18)',
                color: syaratFotoOk ? '#4ade80' : '#fde047',
                border: `1px solid ${syaratFotoOk ? 'rgba(34,197,94,0.4)' : 'rgba(245,158,11,0.4)'}`,
              }}>
                {syaratFotoOk ? <CheckCircle size={13} /> : <Camera size={13} />}
                2. Foto Wajah Sudah Dijepret
              </span>
            </div>
          )}

          <p style={{ fontSize: '13px', color: '#94a3b8', margin: '0 auto 18px', maxWidth: '500px' }}>
            {siapMasukkanToken
              ? 'Token ujian diumumkan oleh Panitia Bimbel Gemilang pada hari pelaksanaan. Masukkan kode token untuk membuka lembar soal CBT.'
              : 'Aktifkan kamera depan hingga wajah terlihat jelas (tidak hitam) lalu klik tombol "Jepret Foto Wajah" di atas untuk membuka kolom token.'}
          </p>

          {errorMsg && (
            <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '10px', padding: '12px 16px', color: '#991b1b', fontSize: '13px', fontWeight: 600, maxWidth: '480px', margin: '0 auto 16px', textAlign: 'left', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>{errorMsg}</div>
            </div>
          )}

          <form onSubmit={handleMulaiUjian} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px' }}>
            <input
              type="text"
              required
              disabled={!siapMasukkanToken || validating}
              placeholder={siapMasukkanToken ? 'CONTOH: GEMILANG2026' : '🔒 JEPRET FOTO DULU'}
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
              style={{
                width: '100%', maxWidth: '340px', padding: '12px 16px', borderRadius: '10px',
                border: `2px solid ${siapMasukkanToken ? '#3b82f6' : '#334155'}`,
                background: siapMasukkanToken ? '#020617' : '#0f172a',
                color: siapMasukkanToken ? '#ffffff' : '#64748b',
                fontSize: siapMasukkanToken ? '20px' : '15px',
                fontWeight: 800, textAlign: 'center', letterSpacing: siapMasukkanToken ? '3px' : '1px',
                fontFamily: 'monospace', outline: 'none',
                opacity: siapMasukkanToken ? 1 : 0.7,
                cursor: siapMasukkanToken ? 'text' : 'not-allowed',
              }}
            />

            <button
              type="submit"
              disabled={!siapMasukkanToken || validating}
              style={{
                background: siapMasukkanToken ? '#2563eb' : '#334155',
                color: siapMasukkanToken ? '#ffffff' : '#94a3b8',
                border: 'none',
                padding: '12px 32px', borderRadius: '10px', fontSize: '15px', fontWeight: 700,
                display: 'inline-flex', alignItems: 'center', gap: '8px',
                cursor: !siapMasukkanToken ? 'not-allowed' : (validating ? 'wait' : 'pointer'),
                boxShadow: siapMasukkanToken ? '0 4px 14px rgba(37,99,235,0.4)' : 'none',
              }}
            >
              {validating ? (
                <>Memvalidasi Token...</>
              ) : !siapMasukkanToken ? (
                <>
                  <Lock size={16} /> Selesaikan Kamera &amp; Foto Wajah Dulu
                </>
              ) : (
                <>
                  <Play size={16} fill="#fff" /> Masuk Lembar Ujian CBT
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
