// src/pages/student/tryout/RendererBenarSalah.jsx
// ============================================================
// Render soal tipe "benar_salah" / "pg_kategori" -- tabel pernyataan,
// tiap baris dijawab Benar/Salah sendiri-sendiri. Bank Soal simpan
// datanya di `tabel_benar_salah` ATAU `pernyataan` (bentuknya SAMA
// PERSIS, cuma nama field beda tergantung tipe -- lihat catatan yang
// sama di ImportHasilScanPage.jsx), jadi komponen ini nerima dua-duanya.
//
// Sama seperti RendererPgKompleks.jsx: `modeTinjau` ngatur apa lagi
// ngerjakan (netral, gak ada reveal) atau lagi lihat hasil (reveal
// penuh, gaya CBT resmi -- centang di kolom yang benar, silang merah
// kalau siswa milih yang salah).
// ============================================================

import React from 'react';
// 🔥 2026-11-03 (paket keluhan siswa "tabel benar-salah cuma muncul
// Benar"): baris & kategori kini diambil dari SUMBER KANONIK yang sama
// dengan skoring (skorSoalTryOut.js & skoringSoalKompleks.js). Dulu komponen
// ini punya logika sendiri yang hanya mengenal field `tabel_benar_salah`
// dan `pernyataan`, padahal penulis data produksi menulis `tabelBenarSalah`
// dengan kunci di field `kunci` -- akibatnya tabel tampil tanpa baris atau
// tanpa kolom jawaban sama sekali (siswa tak bisa klik apa pun).
import { soalBelumDijawab, pilihBarisBenarSalah } from '../../../utils/skorSoalTryOut';
import { kunciBarisBenarSalah } from '../../../utils/skoringSoalKompleks';
import RenderMath from '../../../components/RenderMath';
import { FONT_NASKAH, UKURAN_BACAAN, WARNA_NASKAH } from '../../../styles/naskahSoal';

// 🔥 BARU (bug freeze/blank putih ditemukan): lihat penjelasan lengkap
// di skoringSoalKompleks.js -- jangan percaya tabel_benar_salah/
// pernyataan PASTI array.
function safeArray(v) {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v.trim()) return [v.trim()];
  if (v && typeof v === 'object' && (v.url || v.dataUrl || v.uploadedUrl)) return [v];
  return [];
}

export default function RendererBenarSalah({ soal, jawabanTerpilih = [], onChange, modeTinjau = false, disabled = false, sembunyikanKunci = false }) {
  const baris = safeArray(pilihBarisBenarSalah(soal));
  // 🔥 BARU (bug ditemukan): dulu kolomnya HARDCODE cuma "Benar"/"Salah"
  // -- soal yang beneran kategorinya lebih dari 2 (mis. "Proses/
  // Manfaat/Dampak", atau "Penglihatan/Pendengaran/Perabaan/Gerak")
  // gak bisa ditampilin dengan benar walau LOGIKA SKORNYA sendiri
  // udah general (baca kategori apa aja, gak peduli nama labelnya).
  // Sekarang kolomnya diambil dari KATEGORI UNIK yang beneran dipakai
  // di jawaban baris-baris ini -- kalau cuma ada "benar"/"salah",
  // otomatis balik ke tampilan 2 kolom kayak biasa; kalau ada 3-4
  // kategori beda, otomatis nambah kolomnya.
  const kategoriUnik = [...new Set(
    baris.map((item, idx) => kunciBarisBenarSalah(item, idx, soal)).filter(Boolean)
  )];
  // Urutan tampil: kalau kategorinya PERSIS "benar"/"salah" (case-
  // insensitive), taruh "Benar" duluan -- biar konsisten kayak sebelum-
  // nya. Kategori custom lain dipertahankan urutan kemunculan aslinya.
  // 🔥 2026-11-03: kalau data tidak memberi kategori apa-apa (kunci baris
  // hilang semua) ATAU kategorinya memang dialek benar/salah, tampilkan
  // DUA kolom baku "Benar | Salah" -- tabel benar-salah tanpa kolom Salah
  // adalah tampilan yang mustahil dijawab dengan benar. Kategori custom
  // (3-4 kolom) tetap dihormati urutan kemunculannya.
  const hanyaDialekBenarSalah = kategoriUnik.every(
    (k) => k.toLowerCase() === 'benar' || k.toLowerCase() === 'salah',
  );
  const hanyaDialekSesuai = kategoriUnik.length > 0 && kategoriUnik.every(
    (k) => k.toLowerCase() === 'sesuai' || k.toLowerCase() === 'tidak sesuai',
  );
  const hanyaDialekTepat = kategoriUnik.length > 0 && kategoriUnik.every(
    (k) => k.toLowerCase() === 'tepat' || k.toLowerCase() === 'tidak tepat',
  );
  const kategoriAda = kategoriUnik.length > 0 && !hanyaDialekBenarSalah && !hanyaDialekSesuai && !hanyaDialekTepat;
  const kolomDasar = kategoriAda
    ? kategoriUnik
    : hanyaDialekSesuai
      ? ['Sesuai', 'Tidak Sesuai']
      : hanyaDialekTepat
        ? ['Tepat', 'Tidak Tepat']
        : ['Benar', 'Salah'];
  const kolom = kolomDasar.some((k) => k.toLowerCase() === 'benar')
    ? [...kolomDasar].sort((a, b) => (a.toLowerCase() === 'benar' ? -1 : b.toLowerCase() === 'benar' ? 1 : 0))
    : kolomDasar.some((k) => k.toLowerCase() === 'sesuai')
    ? [...kolomDasar].sort((a, b) => (a.toLowerCase() === 'sesuai' ? -1 : b.toLowerCase() === 'sesuai' ? 1 : 0))
    : kolomDasar.some((k) => k.toLowerCase() === 'tepat')
    ? [...kolomDasar].sort((a, b) => (a.toLowerCase() === 'tepat' ? -1 : b.toLowerCase() === 'tepat' ? 1 : 0))
    : kolomDasar;

  const tidakDijawab = modeTinjau && soalBelumDijawab(soal, jawabanTerpilih);

  const bacaJawabanBaris = (idx) => {
    if (Array.isArray(jawabanTerpilih)) return jawabanTerpilih[idx] || '';
    if (jawabanTerpilih && typeof jawabanTerpilih === 'object') {
      return jawabanTerpilih[String.fromCharCode(65 + idx)] ?? jawabanTerpilih[String(idx)] ?? jawabanTerpilih[String(idx + 1)] ?? '';
    }
    return '';
  };

  const pilihBaris = (index, nilai) => {
    if (disabled || modeTinjau) return;
    const baru = Array.isArray(jawabanTerpilih)
      ? [...jawabanTerpilih]
      : baris.map((_, idx) => bacaJawabanBaris(idx));
    baru[index] = nilai;
    onChange?.(baru);
  };

  return (
    <>
      {tidakDijawab && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 12px', marginBottom: 10, fontSize: 12, color: '#92400e', fontWeight: 700 }}>
          ⚠️ Soal ini tidak dijawab
        </div>
      )}
      <div style={{ borderRadius: 10, border: '1px solid #cbd5e1', overflow: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: FONT_NASKAH, fontSize: UKURAN_BACAAN, color: WARNA_NASKAH }}>
        <thead>
          <tr style={{ background: '#1e293b' }}>
            <th style={{ width: 36, padding: '10px 8px', textAlign: 'center', color: '#e2e8f0', fontWeight: 600, fontSize: 12, borderRight: '1px solid #334155' }}>No</th>
            <th style={{ padding: '10px 14px', textAlign: 'left', color: '#e2e8f0', fontWeight: 600, fontSize: 12 }}>Pernyataan</th>
            {kolom.map((k) => (
              <th key={k} style={{ width: 76, padding: '10px 6px', textAlign: 'center', color: '#e2e8f0', fontWeight: 600, fontSize: 12, borderLeft: '1px solid #334155' }}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {baris.map((item, i) => {
            const teks = typeof item === 'object' ? (item.pernyataan || item.teks || '') : String(item);
            const kunci = kunciBarisBenarSalah(item, i, soal).toLowerCase();
            const jawabanSiswa = String(bacaJawabanBaris(i) || '').toLowerCase().trim();

            const renderSel = (labelSel) => {
              const isDipilihSiswa = jawabanSiswa === labelSel.toLowerCase();
              const isKunci = kunci === labelSel.toLowerCase();

              let bg = 'transparent';
              let border = '#cbd5e1';
              let tanda = '';

              if (modeTinjau) {
                if (sembunyikanKunci) {
                  if (isDipilihSiswa) { border = '#7c3aed'; bg = '#7c3aed'; tanda = '✓'; }
                } else {
                  if (isKunci) { border = '#15803d'; bg = isDipilihSiswa ? '#15803d' : 'white'; tanda = isDipilihSiswa ? '✓' : (isKunci ? '•' : ''); }
                  if (isDipilihSiswa && !isKunci) { border = '#dc2626'; bg = '#dc2626'; tanda = '✕'; }
                }
              } else if (isDipilihSiswa) {
                border = '#7c3aed'; bg = '#7c3aed'; tanda = '✓';
              }

              return (
                <td
                  key={labelSel}
                  onClick={() => pilihBaris(i, labelSel)}
                  style={{
                    padding: '10px 6px', textAlign: 'center', borderLeft: '1px solid #e2e8f0', verticalAlign: 'middle',
                    cursor: modeTinjau || disabled ? 'default' : 'pointer',
                  }}
                >
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    width: 22, height: 22, borderRadius: 4, border: `2px solid ${border}`,
                    background: bg, color: 'white', fontSize: 12, fontWeight: 700,
                  }}>
                    {tanda}
                  </span>
                </td>
              );
            };

            return (
              <tr key={i} style={{ borderTop: i > 0 ? '1px solid #e2e8f0' : 'none', background: i % 2 === 0 ? 'white' : '#f8fafc' }}>
                <td style={{ padding: '10px 8px', textAlign: 'center', color: '#64748b', fontWeight: 600, borderRight: '1px solid #e2e8f0', verticalAlign: 'top' }}>
                  {i + 1}
                </td>
                <td style={{ padding: '10px 14px', color: '#1e293b', verticalAlign: 'top' }}>
                  {teks && <RenderMath text={teks} />}
                  {safeArray(item?.gambar).map((g, gIdx) => {
                    const src = typeof g === 'string' ? g : (g?.url || g?.dataUrl || g?.uploadedUrl);
                    if (!src) return null;
                    return (
                      <img
                        key={gIdx}
                        src={src}
                        alt={g?.deskripsi || `Gambar Pernyataan ${i + 1}`}
                        style={{ maxWidth: '100%', maxHeight: 150, display: 'block', margin: teks ? '6px 0 2px 0' : '2px 0', borderRadius: 6, border: '1px solid #e2e8f0', objectFit: 'contain' }}
                      />
                    );
                  })}
                </td>
                {kolom.map((k) => renderSel(k))}
              </tr>
            );
          })}
        </tbody>
        </table>
      </div>
    </>
  );
}