// src/utils/kartuCicilanTemplate.js
// ============================================================
// TEMPLATE CETAK KARTU CICILAN 1/2 A4 RANGKAP 2 (TAHAP 2 — 2027)
// Sistem "Segitiga Verifikasi" Bimbel Gemilang:
//   • 1 lembar A4 POTRET dibagi tepat 2 bagian (hemat kertas, nol sisa):
//       - 50% Atas  : LEMBAR ORANG TUA / WALI (wajib dibawa saat bayar)
//       - Garis potong putus-putus di tengah (✂ POTONG DI SINI)
//       - 50% Bawah : LEMBAR ARSIP KLIPING ADMIN (disimpan di map 3-sekat)
//   • Bernomor seri urut resmi: KCL-YYYYMM-NNN (standar pengendalian internal).
//   • Tabel pembayaran riil (min. 6 baris) dengan kolom wajib `No. Kwitansi Sistem`
//     untuk mengunci alur: INPUT SISTEM DULU -> TERBIT NO. KWITANSI -> PARAF KEDUA KARTU.
// Modul MURNI (tanpa Firebase) sehingga bisa diuji langsung di Node / JSC.
// ============================================================

import { rp, tanggalPanjang } from './uangTeks.js';

export const prefixKartuCicilanBulan = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `KCL-${y}${m}-`;
};

const escHtml = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const tglPendek = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '').trim());
  if (!m) return iso || '-';
  const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][parseInt(m[2], 10) - 1] || m[2];
  return `${parseInt(m[3], 10)} ${bln} ${m[1].slice(2)}`;
};

/**
 * Normalisasi baris riwayat pembayaran yang sudah lunas agar terisi otomatis
 * saat Cetak Ulang / Salinan (menghitung saldo sisa berjalan secara eksak).
 */
export function bangunBarisTabelKartu({
  totalTagihanPaket = 0,
  riwayatBayar = [],
  minimalBaris = 6,
} = {}) {
  const total = Math.max(0, Math.round(Number(totalTagihanPaket) || 0));
  const bayarList = (Array.isArray(riwayatBayar) ? riwayatBayar : [])
    .filter((b) => b && (Number(b.nominal || b.amount || 0) > 0))
    .sort((a, b) => String(a.tanggal || a.tanggalBayar || a.date || '').localeCompare(String(b.tanggal || b.tanggalBayar || b.date || '')));

  let sisaBerjalan = total;
  const terisi = bayarList.map((b, idx) => {
    const nom = Math.round(Number(b.nominal || b.amount || 0));
    sisaBerjalan = Math.max(0, sisaBerjalan - nom);
    return {
      no: idx + 1,
      terisi: true,
      tanggal: tglPendek(b.tanggal || b.tanggalBayar || b.date || ''),
      nominal: nom,
      metode: String(b.metode || b.method || '-').slice(0, 10),
      noKwitansi: String(b.noKwitansi || '-'),
      sisa: sisaBerjalan,
    };
  });

  const targetBaris = Math.max(minimalBaris, terisi.length + 1);
  const hasil = [...terisi];
  while (hasil.length < targetBaris) {
    hasil.push({
      no: hasil.length + 1,
      terisi: false,
      tanggal: '',
      nominal: null,
      metode: '',
      noKwitansi: '',
      sisa: null,
    });
  }
  return hasil;
}

const renderSatuSalinanKartu = (data, peran) => {
  const isOrtu = peran === 'ortu';
  const badgeBg = isOrtu ? '#e0f2fe' : '#fef3c7';
  const badgeColor = isOrtu ? '#0369a1' : '#92400e';
  const badgeTeks = isOrtu
    ? 'LEMBAR 1 • PEGANGAN ORANG TUA'
    : 'LEMBAR 2 • ARSIP KLIPING ADMIN';

  const totalPaket = Math.max(0, Math.round(Number(data.totalTagihanPaket ?? data.totalTagihan ?? 0)));
  const biayaDaftarLunas = Math.max(0, Math.round(Number(data.biayaPendaftaranLunas || 0)));
  const detailCicilan = Array.isArray(data.detailCicilan) ? data.detailCicilan : [];
  const tenor = Number(data.tenor || detailCicilan.length || 0);
  const isSalinan = Boolean(data.isSalinan);

  const jadwalRingkas = detailCicilan.length > 0
    ? detailCicilan
        .map((c, i) => `#${c.bulanKe || i + 1}: ${tglPendek(c.jatuhTempo)} (${rp(c.nominal)})`)
        .join(' &nbsp;•&nbsp; ')
    : `${tenor || 1}x angsuran`;

  const barisTabel = bangunBarisTabelKartu({
    totalTagihanPaket: totalPaket,
    riwayatBayar: data.riwayatBayar || [],
    minimalBaris: 6,
  });

  const rowsHtml = barisTabel.map((r) => `
    <tr>
      <td style="text-align:center; padding: 3.5px 3px; border: 1px solid #cbd5e1; font-weight:700; color:#475569;">${r.no}</td>
      <td style="padding: 3.5px 4px; border: 1px solid #cbd5e1; text-align:center;">${r.terisi ? escHtml(r.tanggal) : '&nbsp;'}</td>
      <td style="padding: 3.5px 5px; border: 1px solid #cbd5e1; text-align:right; font-weight:700;">${r.terisi ? rp(r.nominal) : '&nbsp;'}</td>
      <td style="padding: 3.5px 4px; border: 1px solid #cbd5e1; text-align:center; font-size:8.5px;">${r.terisi ? escHtml(r.metode) : '&nbsp;'}</td>
      <td style="padding: 3.5px 4px; border: 1px solid #cbd5e1; text-align:center; font-family:monospace; font-size:8.5px; font-weight:700; color:#5b21b6; background:#faf5ff;">${r.terisi ? escHtml(r.noKwitansi) : '&nbsp;'}</td>
      <td style="padding: 3.5px 5px; border: 1px solid #cbd5e1; text-align:right; font-weight:700; color:${r.terisi && r.sisa === 0 ? '#15803d' : '#0f172a'};">${r.terisi ? (r.sisa === 0 ? 'LUNAS' : rp(r.sisa)) : '&nbsp;'}</td>
      <td style="padding: 3.5px 3px; border: 1px solid #cbd5e1; text-align:center; font-size:8px; color:#64748b;">${r.terisi ? '✓' : '&nbsp;'}</td>
      <td style="padding: 3.5px 3px; border: 1px solid #cbd5e1; text-align:center;">&nbsp;</td>
    </tr>`).join('');

  const aturanKaki = isOrtu
    ? '<b>ATURAN SAH PEMBAYARAN:</b> Mohon bawa kartu ini setiap kali membayar cicilan. Pembayaran cicilan <b>HANYA SAH</b> jika sudah diinput ke sistem dan tertera <b>No. Kwitansi Sistem (KWT-...) + Paraf Admin</b>. Pastikan nominal di kartu cocok dengan uang yang diserahkan.'
    : '<b>SOP KLIPING ADMIN (SEGITIGA VERIFIKASI):</b> (1) Wajib <b>INPUT KE SISTEM DULU</b> → (2) Tulis <b>No. Kwitansi Sistem</b> yang sama di Lembar Ortu &amp; Arsip ini → (3) Paraf bersama. Simpan di Map 3-Sekat (Merah: Jatuh Tempo / Kuning: Bulan Depan / Hijau: Lunas).';

  return `
<div style="width: 210mm; height: 146.5mm; padding: 5.5mm 9.5mm 4mm; box-sizing: border-box; overflow: hidden; position: relative; font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a;">
  <!-- Header -->
  <table style="width:100%; border-collapse:collapse;">
    <tr>
      <td style="width:40px; vertical-align:middle;">
        <img src="/pwa-192x192.png" alt="Logo" style="width:36px; height:36px; border-radius:50%;" />
      </td>
      <td style="vertical-align:middle; padding-left:7px;">
        <div style="font-size:14px; font-weight:900; letter-spacing:0.4px; line-height:1.1;">BIMBEL GEMILANG</div>
        <div style="font-size:9px; color:#475569; font-weight:600;">KARTU KENDALI CICILAN SPP — SISTEM SEGITIGA VERIFIKASI</div>
      </td>
      <td style="text-align:right; vertical-align:top;">
        <div style="display:inline-block; background:${badgeBg}; color:${badgeColor}; font-size:8.5px; font-weight:800; padding:2.5px 8px; border-radius:4px; letter-spacing:0.3px;">
          ${badgeTeks}
        </div>
        ${isSalinan ? '<div style="display:inline-block; margin-left:4px; background:#fee2e2; color:#b91c1c; font-size:8px; font-weight:900; padding:2px 6px; border-radius:4px;">SALINAN</div>' : ''}
        <div style="font-size:9.5px; font-weight:800; font-family:monospace; color:#1e293b; margin-top:3px;">
          No. Kartu: ${escHtml(data.noKartu || 'KCL-DRAFT')}
        </div>
      </td>
    </tr>
  </table>

  <!-- Identitas Siswa & Ringkasan Akad -->
  <table style="width:100%; border-collapse:collapse; margin-top:5px; background:#f8fafc; border-radius:6px; font-size:9.2px;">
    <tr>
      <td style="width:52%; padding:5px 8px; vertical-align:top; line-height:1.45;">
        <div><span style="color:#64748b;">Nama Siswa:</span> <b>${escHtml(data.namaSiswa || '-')}</b> <span style="color:#475569; font-family:monospace;">(${escHtml(data.studentId || '-')})</span></div>
        <div><span style="color:#64748b;">Program:</span> <b>${escHtml(data.program || '-')}</b> ${data.kelas ? `• ${escHtml(data.kelas)}` : ''}</div>
        <div><span style="color:#64748b;">Masa Aktif:</span> <b>${escHtml(tglPendek(data.tanggalMulai))} s.d. ${escHtml(tglPendek(data.tanggalSelesai))}</b> ${data.durasiBulan ? `(${data.durasiBulan} bln)` : ''}</div>
      </td>
      <td style="width:48%; padding:5px 8px; vertical-align:top; line-height:1.45; border-left:1px solid #e2e8f0;">
        <div><span style="color:#64748b;">Total Cicilan SPP:</span> <b style="font-size:10.5px; color:#0f172a;">${rp(totalPaket)}</b> <span style="color:#475569;">(${tenor || 1}× angsuran)</span></div>
        ${biayaDaftarLunas > 0 ? `<div style="color:#15803d; font-size:8.5px;">✓ Biaya Pendaftaran 1× (${rp(biayaDaftarLunas)}) lunas terpisah di awal</div>` : ''}
        <div style="font-size:8.5px; color:#334155; margin-top:1px;"><span style="color:#64748b;">Jadwal Tenggat:</span> ${jadwalRingkas}</div>
      </td>
    </tr>
  </table>

  <!-- Tabel Catatan Pembayaran Riil -->
  <table style="width:100%; border-collapse:collapse; margin-top:5px; font-size:9px;">
    <thead>
      <tr style="background:#1e293b; color:#ffffff;">
        <th style="width:24px; padding:4px 2px; border:1px solid #1e293b;">No</th>
        <th style="width:68px; padding:4px 3px; border:1px solid #1e293b;">Tgl Bayar</th>
        <th style="width:82px; padding:4px 4px; border:1px solid #1e293b; text-align:right;">Nominal Bayar</th>
        <th style="width:52px; padding:4px 3px; border:1px solid #1e293b;">Metode</th>
        <th style="width:106px; padding:4px 3px; border:1px solid #1e293b; background:#4c1d95;">No. Kwitansi Sistem*</th>
        <th style="width:82px; padding:4px 4px; border:1px solid #1e293b; text-align:right;">Sisa Tagihan</th>
        <th style="width:52px; padding:4px 2px; border:1px solid #1e293b;">Paraf Adm</th>
        <th style="width:52px; padding:4px 2px; border:1px solid #1e293b;">Paraf Ortu</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <!-- Pengesahan Akad Awal & Aturan Emas -->
  <table style="width:100%; border-collapse:collapse; margin-top:6px; font-size:8.5px;">
    <tr>
      <td style="width:36%; vertical-align:bottom; color:#475569;">
        Dicetak: <b>${tanggalPanjang(data.tanggalCetak || new Date().toISOString().slice(0, 10))}</b><br />
        Rek. Resmi: <b>BSI 7373265521</b><br />
        a.n. Wildan Bima Prakusya
      </td>
      <td style="width:32%; text-align:center; vertical-align:bottom;">
        Menyetujui Akad (Orang Tua),<br /><br /><br />
        ( _____________________ )
      </td>
      <td style="width:32%; text-align:center; vertical-align:bottom;">
        Admin Keuangan Gemilang,<br /><br /><br />
        ( _____________________ )
      </td>
    </tr>
  </table>

  <div style="margin-top:5px; padding:4px 7px; border-radius:4px; background:${isOrtu ? '#f0f9ff' : '#fffbeb'}; border:1px solid ${isOrtu ? '#bae6fd' : '#fde68a'}; font-size:7.6px; line-height:1.38; color:${isOrtu ? '#0c4a6e' : '#78350f'};">
    ${aturanKaki}
  </div>
</div>`;
};

/**
 * Bangun dokumen HTML 1 lembar A4 POTRET penuh berisi 2 salinan kartu cicilan:
 *   - 50% atas : Lembar Orang Tua
 *   - Garis potong tengah
 *   - 50% bawah: Lembar Arsip Kliping Admin
 */
export function htmlKartuCicilanRangkapDua(data = {}) {
  return `
<div style="width: 210mm; height: 296mm; overflow: hidden; margin: 0; padding: 0; page-break-after: auto;">
  ${renderSatuSalinanKartu(data, 'ortu')}
  <div style="width: 210mm; height: 3mm; display: flex; align-items: center; justify-content: center; position: relative;">
    <div style="position: absolute; left: 8mm; right: 8mm; top: 50%; border-top: 1px dashed #94a3b8;"></div>
    <span style="position: relative; background: #ffffff; padding: 0 8px; font-size: 7.5px; font-weight: 700; color: #64748b; letter-spacing: 0.4px;">
      ✂ POTONG DI GARIS INI — ATAS: LEMBAR ORANG TUA &nbsp;|&nbsp; BAWAH: ARSIP KLIPING ADMIN
    </span>
  </div>
  ${renderSatuSalinanKartu(data, 'admin')}
</div>`;
}

export default {
  prefixKartuCicilanBulan,
  bangunBarisTabelKartu,
  htmlKartuCicilanRangkapDua,
};
