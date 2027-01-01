// src/pages/admin/finance/KalkulatorGemilangPro.jsx
// ============================================================
// KALKULATOR & PRESENTASI HARGA GEMILANG PRO (TERINTEGRASI DI APLIKASI)
// Menggantikan file HTML terpisah agar 100% terhubung ke Settings Owner,
// bebas salah salin diskon Lunas -> Cicilan, dan bisa langsung 1-klik
// mendaftarkan siswa dengan paket Lunas maupun Cicilan!
// ============================================================

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import SidebarAdmin from '../../../components/SidebarAdmin';
import { db } from '../../../firebase';
import { doc, getDoc } from 'firebase/firestore';
import {
  Calculator, Printer, Maximize2, Minimize2, ArrowRight,
  CheckCircle2, AlertTriangle, Sparkles, CreditCard, Calendar,
} from 'lucide-react';
import {
  PROGRAM_GEMILANG_PRO_DEFAULT,
  hitungPaketGemilangPro,
} from '../../../utils/hargaFleksibelUtils';
import { formatTanggalIndo } from '../../../utils/penagihanCicilan';
import { cetakLewatIframe, KERTAS_A4 } from '../../../utils/kwitansi';

const tanggalLokalHariIni = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

const rp = (n) => Math.round(Number(n) || 0).toLocaleString('id-ID');

export default function KalkulatorGemilangPro() {
  const navigate = useNavigate();
  const presentasiRef = useRef(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [daftarProgram, setDaftarProgram] = useState(PROGRAM_GEMILANG_PRO_DEFAULT);
  const [biayaPendaftaran, setBiayaPendaftaran] = useState(25000);
  const [selectedId, setSelectedId] = useState(PROGRAM_GEMILANG_PRO_DEFAULT[0].id);
  const [durasiBulan, setDurasiBulan] = useState(4);
  const [tanggalMulai, setTanggalMulai] = useState(tanggalLokalHariIni);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 1024);
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  // Tarik daftar paket & biaya pendaftaran live dari settings/global_config
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const snap = await getDoc(doc(db, 'settings', 'global_config'));
        if (!snap.exists()) return;
        const data = snap.data() || {};
        if (data.biayaPendaftaran) setBiayaPendaftaran(parseInt(data.biayaPendaftaran, 10) || 25000);
        const prices = data.prices;
        if (!prices) return;

        const dinamis = [];
        const tambahGrup = (jenjang, arr = [], programType = 'Reguler') => {
          (arr || []).forEach((p) => {
            if (!p || !p.price) return;
            dinamis.push({
              id: `${jenjang.toLowerCase()}:${p.id}`,
              paketId: p.id,
              programType,
              jenjang,
              name: programType === 'English' ? `English Course — ${p.name}` : `${jenjang} — ${p.name}`,
              basePrice: parseInt(p.price, 10) || 0,
            });
          });
        };
        tambahGrup('SD', prices.sd?.packages, 'Reguler');
        tambahGrup('SMP', prices.smp?.packages, 'Reguler');
        tambahGrup('SMA', prices.sma?.packages, 'Reguler');
        tambahGrup('English', prices.english?.levels, 'English');

        if (dinamis.length > 0) {
          setDaftarProgram(dinamis);
          setSelectedId(dinamis[0].id);
        }
      } catch {
        // fallback aman ke PROGRAM_GEMILANG_PRO_DEFAULT
      }
    };
    loadSettings();
  }, []);

  const programAktif = useMemo(
    () => daftarProgram.find((p) => p.id === selectedId) || daftarProgram[0],
    [daftarProgram, selectedId]
  );

  const hasil = useMemo(() => hitungPaketGemilangPro({
    hargaBulanan: programAktif?.basePrice || 0,
    durasiBulan,
    tanggalMulai,
  }), [programAktif, durasiBulan, tanggalMulai]);

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      presentasiRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleCetakPenawaran = () => {
    const html = `
      <div style="max-width:740px; margin:0 auto; font-family:'Segoe UI',Arial,sans-serif; color:#0f172a;">
        <div style="background:#1e3a8a; color:#ffffff; padding:26px 24px; border-radius:16px 16px 0 0; text-align:center;">
          <div style="font-size:11px; letter-spacing:1.6px; text-transform:uppercase; color:#bfdbfe; font-weight:700; margin-bottom:6px;">
            PROGRAM BIMBINGAN BELAJAR GEMILANG
          </div>
          <div style="font-size:28px; font-weight:900; margin-bottom:4px;">${programAktif?.name || '-'}</div>
          <div style="font-size:15px; color:#dbeafe;">Paket Komitmen Belajar ${hasil.durasiBulan} Bulan</div>
        </div>
        <div style="background:#f8fafc; padding:16px 24px; border:1px solid #e2e8f0; border-top:none; display:flex; justify-content:space-around; text-align:center;">
          <div>
            <div style="font-size:11px; color:#64748b;">Mulai Belajar</div>
            <div style="font-size:15px; font-weight:800;">${formatTanggalIndo(hasil.tanggalMulai)}</div>
          </div>
          <div style="font-size:20px; color:#94a3b8; align-self:center;">→</div>
          <div>
            <div style="font-size:11px; color:#64748b;">Estimasi Berakhir</div>
            <div style="font-size:15px; font-weight:800;">${formatTanggalIndo(hasil.tanggalSelesai)}</div>
          </div>
        </div>
        <table style="width:100%; border-collapse:separate; border-spacing:14px; border:1px solid #e2e8f0; border-top:none; background:#ffffff;">
          <tr>
            <td style="width:50%; vertical-align:top; padding:18px; border:2px solid #f59e0b; border-radius:14px; background:#fffbeb;">
              <div style="font-size:11px; font-weight:800; color:#b45309; text-transform:uppercase;">★ Paling Hemat</div>
              <div style="font-size:18px; font-weight:800; margin-top:4px;">Pembayaran Lunas</div>
              <div style="font-size:11.5px; color:#64748b; margin-bottom:14px;">Bayar di muka, dapatkan potongan harga resmi.</div>
              <div style="font-size:30px; font-weight:900; color:#d97706;">Rp ${rp(hasil.hargaLunas)}</div>
              ${hasil.diskonLunasResmi > 0
                ? `<div style="margin-top:8px; display:inline-block; background:#fef3c7; color:#92400e; padding:4px 10px; border-radius:6px; font-size:12px; font-weight:800;">Hemat Rp ${rp(hasil.diskonLunasResmi)} (Diskon Lunas ${hasil.persenDiskonLunas}%)</div>`
                : `<div style="margin-top:8px; font-size:11px; color:#64748b;">Harga normal (diskon lunas 5% mulai 4 bulan, 10% mulai 6 bulan)</div>`}
            </td>
            <td style="width:50%; vertical-align:top; padding:18px; border:1.5px solid #cbd5e1; border-radius:14px; background:#ffffff;">
              <div style="font-size:11px; font-weight:800; color:#475569; text-transform:uppercase;">Pembayaran Bertahap</div>
              <div style="font-size:18px; font-weight:800; margin-top:4px;">Pembayaran Cicilan</div>
              <div style="font-size:11.5px; color:#64748b; margin-bottom:14px;">Lebih ringan dengan angsuran terjadwal (tanpa potongan lunas).</div>
              <div style="font-size:12px; color:#64748b;">Cicilan ${hasil.tenorDefault} Kali</div>
              <div style="font-size:28px; font-weight:900; color:#0f172a;">Rp ${rp(hasil.nominalCicilan)} <span style="font-size:12px; font-weight:600; color:#64748b;">/cicilan</span></div>
              <div style="font-size:12px; color:#475569; margin-top:6px;">Total SPP: <b>Rp ${rp(hasil.totalCicilan)}</b></div>
            </td>
          </tr>
        </table>
        <div style="background:#f8fafc; padding:14px 22px; border:1px solid #e2e8f0; border-top:none; border-radius:0 0 16px 16px; font-size:11px; color:#475569; line-height:1.6;">
          <b>Syarat &amp; Ketentuan:</b>
          <ul style="margin:6px 0 0 18px; padding:0;">
            <li>Khusus siswa baru, dikenakan <b>Biaya Pendaftaran 1× sebesar Rp ${rp(biayaPendaftaran)}</b> (dibayar terpisah di awal, tidak ikut dicicil).</li>
            <li>Harga cicilan ditujukan untuk mempermudah pembayaran <b>tanpa potongan harga lunas</b>, dilengkapi Kartu Cicilan resmi.</li>
            <li>Pembayaran transfer resmi hanya ke <b>Bank BSI 7373265521 a.n. Wildan Bima Prakusya</b>.</li>
          </ul>
        </div>
      </div>`;
    cetakLewatIframe(html, `Penawaran ${programAktif?.name || 'Paket'} - Bimbel Gemilang`, { kertas: KERTAS_A4 });
  };

  const lanjutDaftar = (metodeBayar) => {
    navigate('/admin/students/add', {
      state: {
        dariKalkulator: true,
        programType: programAktif?.programType || 'Reguler',
        jenjang: programAktif?.jenjang || 'SD',
        paketId: programAktif?.paketId || '',
        durasiBulan: hasil.durasiBulan,
        tanggalMulai: hasil.tanggalMulai,
        metodeBayar,
        tenor: hasil.tenorDefault,
      },
    });
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc' }}>
      <SidebarAdmin />
      <div style={{ flex: 1, marginLeft: isMobile ? 0 : 256, padding: isMobile ? '72px 14px 28px' : '24px 30px' }}>
        {/* Header */}
        <div style={{
          background: '#ffffff', borderRadius: 16, padding: '16px 20px', border: '1px solid #e2e8f0',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, background: 'linear-gradient(135deg,#1e3a8a,#2563eb)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Calculator size={20} color="#fde047" />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#1e3a8a', letterSpacing: -0.3 }}>
                GEMILANG <span style={{ color: '#f59e0b' }}>PRO</span> — Kalkulator &amp; Presentasi Harga
              </h1>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                Patokan resmi harga Lunas (diskon 5% / 10%) vs Cicilan (tanpa diskon lunas) — tersambung otomatis ke Pendaftaran Siswa.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" onClick={handleCetakPenawaran} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 10,
              border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 700, fontSize: 12.5, cursor: 'pointer',
            }}>
              <Printer size={15} /> Cetak / PDF Penawaran
            </button>
            <button type="button" onClick={handleFullscreen} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 10,
              border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: 700, fontSize: 12.5, cursor: 'pointer',
            }}>
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />} Layar Penuh (Tunjukkan ke Ortu)
            </button>
          </div>
        </div>

        {/* Grid 2 Kolom: Kiri Kontrol Admin, Kanan Presentasi Ortu */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '340px 1fr', gap: 20, alignItems: 'start' }}>
          {/* KIRI: PENGATURAN ADMIN */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: '#ffffff', borderRadius: 18, padding: 20, border: '1px solid #e2e8f0' }}>
              <h3 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                ⚙️ Pengaturan Paket
              </h3>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Program Bimbingan
                </label>
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 13, fontWeight: 600 }}
                >
                  {daftarProgram.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Rp {rp(p.basePrice)}/bln)
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Durasi Paket (Bulan)
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  {[1, 2, 3, 4, 5, 6, 12].map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setDurasiBulan(b)}
                      style={{
                        padding: '6px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 800,
                        border: durasiBulan === b ? '2px solid #2563eb' : '1px solid #cbd5e1',
                        background: durasiBulan === b ? '#eff6ff' : '#ffffff',
                        color: durasiBulan === b ? '#1d4ed8' : '#475569',
                      }}
                    >
                      {b} bln
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  max={36}
                  value={durasiBulan}
                  onChange={(e) => setDurasiBulan(Math.max(1, Math.min(36, parseInt(e.target.value, 10) || 1)))}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 13, fontWeight: 700 }}
                />
                {hasil.peringatanDurasiPendek && (
                  <div style={{ marginTop: 6, padding: '7px 10px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 11, color: '#92400e', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                    <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>Durasi &lt; 4 bulan (mis. kelas 6/9/12 jelang TKA): berlaku <b>harga normal (diskon lunas 0%)</b>.</span>
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  <Calendar size={12} style={{ display: 'inline', marginRight: 4 }} /> Tanggal Mulai Efektif
                </label>
                <input
                  type="date"
                  value={tanggalMulai}
                  onChange={(e) => setTanggalMulai(e.target.value)}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: 13 }}
                />
              </div>
            </div>

            {/* Info Internal Admin */}
            <div style={{ background: '#eff6ff', borderRadius: 16, padding: 16, border: '1px solid #bfdbfe', fontSize: 12.5, color: '#1e3a8a', lineHeight: 1.7 }}>
              <div style={{ fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: 0.6, color: '#1d4ed8', marginBottom: 6 }}>
                Info Internal Admin
              </div>
              <div>Base Price: <b>Rp {rp(hasil.hargaBulanan)}/bln</b></div>
              <div>Total Normal ({hasil.durasiBulan} bln): <b>Rp {rp(hasil.totalNormal)}</b></div>
              <div>Diskon Lunas Resmi: <b>{hasil.persenDiskonLunas}% (Rp {rp(hasil.diskonLunasResmi)})</b></div>
              <div>Biaya Pendaftaran 1× (Siswa Baru): <b>Rp {rp(biayaPendaftaran)}</b> *(terpisah)*</div>
            </div>
          </div>

          {/* KANAN: KARTU PRESENTASI ORANG TUA */}
          <div
            ref={presentasiRef}
            style={{
              background: isFullscreen ? '#f1f5f9' : 'transparent',
              padding: isFullscreen ? 28 : 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              overflowY: 'auto',
            }}
          >
            {isFullscreen && (
              <button
                type="button"
                onClick={handleFullscreen}
                style={{
                  position: 'fixed', top: 16, right: 16, zIndex: 50, padding: '8px 14px', borderRadius: 999,
                  background: '#ffffff', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: 12.5, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6, boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
                }}
              >
                <Minimize2 size={14} /> Tutup Layar Penuh
              </button>
            )}

            <div style={{
              background: '#ffffff', borderRadius: 24, overflow: 'hidden',
              border: '1px solid #e2e8f0', boxShadow: '0 14px 36px rgba(15,23,42,0.08)',
              maxWidth: isFullscreen ? 980 : '100%', width: '100%', margin: '0 auto',
            }}>
              {/* Banner Biru Gemilang */}
              <div style={{ background: 'linear-gradient(135deg,#1e3a8a,#1d4ed8)', padding: '28px 24px', textAlign: 'center', color: '#ffffff' }}>
                <div style={{
                  display: 'inline-block', padding: '4px 12px', borderRadius: 999,
                  background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.25)',
                  fontSize: 11, fontWeight: 800, letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 10,
                }}>
                  Program Bimbingan Belajar Gemilang
                </div>
                <h2 style={{ margin: '0 0 6px', fontSize: isMobile ? 24 : 32, fontWeight: 900 }}>
                  {programAktif?.name || '-'}
                </h2>
                <p style={{ margin: 0, fontSize: 15, color: '#dbeafe' }}>
                  Paket Komitmen Belajar <b>{hasil.durasiBulan} Bulan</b>
                </p>
              </div>

              {/* Strip Periode */}
              <div style={{
                background: '#f8fafc', padding: '16px 24px', borderBottom: '1px solid #e2e8f0',
                display: 'flex', justifyContent: 'space-around', alignItems: 'center', flexWrap: 'wrap', gap: 12, textAlign: 'center',
              }}>
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>Mulai Belajar</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{formatTanggalIndo(hasil.tanggalMulai)}</div>
                </div>
                <ArrowRight size={22} color="#94a3b8" />
                <div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>Estimasi Berakhir</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{formatTanggalIndo(hasil.tanggalSelesai)}</div>
                </div>
              </div>

              {/* 2 Kartu Harga: Lunas vs Cicilan */}
              <div style={{ padding: 24, display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 18 }}>
                {/* OPSI 1: LUNAS */}
                <div style={{
                  position: 'relative', padding: 22, borderRadius: 18, border: '2px solid #f59e0b',
                  background: 'linear-gradient(180deg,#fffbeb,#ffffff)', display: 'flex', flexDirection: 'column',
                }}>
                  <div style={{
                    position: 'absolute', top: -11, right: 16, background: '#f59e0b', color: '#ffffff',
                    fontSize: 11, fontWeight: 800, padding: '3px 12px', borderRadius: 999,
                  }}>
                    <Sparkles size={11} style={{ display: 'inline', marginRight: 4 }} />
                    {hasil.diskonLunasResmi > 0 ? `Paling Hemat (-${hasil.persenDiskonLunas}%)` : 'Pembayaran Penuh'}
                  </div>
                  <h3 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>Pembayaran Lunas</h3>
                  <p style={{ margin: '0 0 18px', fontSize: 12.5, color: '#64748b' }}>
                    Bayar di muka, langsung tuntas tanpa angsuran.
                  </p>
                  <div style={{ marginTop: 'auto' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>Rp</span>
                      <span style={{ fontSize: 34, fontWeight: 900, color: '#d97706', letterSpacing: -0.5 }}>
                        {rp(hasil.hargaLunas)}
                      </span>
                    </div>
                    {hasil.diskonLunasResmi > 0 ? (
                      <div style={{ display: 'inline-block', marginTop: 8, padding: '4px 10px', borderRadius: 8, background: '#fef3c7', color: '#92400e', fontSize: 12, fontWeight: 800 }}>
                        Hemat Rp {rp(hasil.diskonLunasResmi)} (Diskon Lunas {hasil.persenDiskonLunas}%)
                      </div>
                    ) : (
                      <div style={{ marginTop: 8, fontSize: 11.5, color: '#64748b' }}>
                        Diskon lunas 5% mulai 4 bln • 10% mulai 6 bln
                      </div>
                    )}
                    {!isFullscreen && (
                      <button
                        type="button"
                        onClick={() => lanjutDaftar('Tunai')}
                        style={{
                          marginTop: 16, width: '100%', padding: '10px 12px', borderRadius: 10, border: 'none',
                          background: '#d97706', color: '#ffffff', fontWeight: 800, fontSize: 12.5, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        }}
                      >
                        <CheckCircle2 size={15} /> Daftarkan Siswa (Lunas) <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {/* OPSI 2: CICILAN */}
                <div style={{
                  padding: 22, borderRadius: 18, border: '1.5px solid #cbd5e1',
                  background: '#ffffff', display: 'flex', flexDirection: 'column',
                }}>
                  <h3 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 800, color: '#0f172a' }}>Pembayaran Cicilan</h3>
                  <p style={{ margin: '0 0 18px', fontSize: 12.5, color: '#64748b' }}>
                    Lebih ringan dengan angsuran terjadwal (tanpa potongan lunas).
                  </p>
                  <div style={{ marginTop: 'auto' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#475569', marginBottom: 2 }}>
                      Cicilan {hasil.tenorDefault} Kali
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>Rp</span>
                      <span style={{ fontSize: 34, fontWeight: 900, color: '#0f172a', letterSpacing: -0.5 }}>
                        {rp(hasil.nominalCicilan)}
                      </span>
                      <span style={{ fontSize: 12.5, color: '#64748b' }}>/cicilan</span>
                    </div>
                    <div style={{ marginTop: 8, fontSize: 12.5, color: '#475569' }}>
                      Total SPP: <b>Rp {rp(hasil.totalCicilan)}</b> (tanpa biaya tambahan)
                    </div>
                    {!isFullscreen && (
                      <button
                        type="button"
                        onClick={() => lanjutDaftar('Cicilan')}
                        style={{
                          marginTop: 16, width: '100%', padding: '10px 12px', borderRadius: 10, border: 'none',
                          background: '#1e3a8a', color: '#ffffff', fontWeight: 800, fontSize: 12.5, cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        }}
                      >
                        <CreditCard size={15} /> Daftarkan Siswa (Cicilan) <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Syarat & Ketentuan */}
              <div style={{ background: '#f8fafc', padding: '16px 24px', borderTop: '1px solid #e2e8f0', fontSize: 12, color: '#475569', lineHeight: 1.7 }}>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Khusus <b>siswa baru</b>, dikenakan <b>Biaya Pendaftaran 1× sebesar Rp {rp(biayaPendaftaran)}</b> (dibayar lunas terpisah di awal, tidak ikut dicicil).</li>
                  <li>Harga cicilan mempermudah pembayaran <b>tanpa potongan harga lunas</b>, dilengkapi <b>Kartu Cicilan resmi ½ A4</b>.</li>
                  <li>Program bimbingan &amp; materi disesuaikan dengan kurikulum serta kebutuhan akademik siswa.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
