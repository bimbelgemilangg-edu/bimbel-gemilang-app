// src/utils/cetakSimulasiSnbp.js
// ============================================================
// Cetak / Simpan PDF Lembar Hasil Konsultasi & Simulasi SNBP + TKA
// Branded Astro Gemilang · Bimbel Gemilang (tanpa kata "AI")
// ============================================================

const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export function cetakHasilSimulasiSnbp({
  namaSiswa = 'Siswa SMA',
  asalSekolah = '-',
  kelas = '12 SMA',
  hasil,
  narasiStrategi = '',
  namaKonselor = 'Admin Konsultasi Bimbel Gemilang',
}) {
  if (!hasil || !hasil.profil) return;
  const p = hasil.profil;
  const tanggal = new Date().toLocaleDateString('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric',
  });

  const renderTargetCard = (label, ev) => {
    if (!ev) return '';
    return `
      <div class="card-target" style="border-left: 4px solid ${esc(ev.zona.warna)};">
        <div class="row-between">
          <div>
            <div class="kecil-bold" style="color:#64748b;">${esc(label)}</div>
            <div class="judul-prodi">${esc(ev.major.name)} (${esc(ev.major.degree_type || 'S1')})</div>
            <div class="sub-prodi">${esc(ev.uniName)} · ${esc(ev.uniProvince || '-')} · Akreditasi ${esc(ev.major.accreditation || '-')}</div>
          </div>
          <div class="skor-box" style="background:${esc(ev.zona.bg)}; color:${esc(ev.zona.warna)}; border:1px solid ${esc(ev.zona.border)};">
            <div class="skor-angka">${ev.peluang}%</div>
            <div class="skor-label">${esc(ev.zona.label)}</div>
          </div>
        </div>
        <div class="meta-grid">
          <div><b>Mapel Pendukung (Kepmendikdasmen 102/M/2025):</b> ${esc(ev.mapelPendukungLabels.join(' & '))}</div>
          <div><b>Keselarasan TKA:</b> ${esc(ev.statusLinearTka.label)}</div>
          <div><b>Daya Tampung / Keketatan:</b> ${esc(ev.major.capacity || '-')} kursi · ${ev.keketatanPersen}% (${esc(ev.levelKetat)})</div>
          <div><b>Indeks Siswa vs Ambang Prodi:</b> ${ev.indeksSiswa} vs ${ev.ambangSnbp}${ev.butuhPortofolio ? ' · <b>Wajib Portofolio</b>' : ''}</div>
        </div>
      </div>
    `;
  };

  const renderRows = (list) => (list || []).slice(0, 6).map((ev, i) => `
    <tr>
      <td style="text-align:center;">${i + 1}</td>
      <td><b>${esc(ev.uniShort || ev.uniName)}</b><br/><span style="font-size:10px;color:#64748b;">${esc(ev.uniProvince)}</span></td>
      <td><b>${esc(ev.major.name)}</b> <span style="font-size:10px;color:#64748b;">(${esc(ev.major.degree_type || 'S1')})</span><br/><span style="font-size:10px;color:#475569;">Mapel: ${esc(ev.mapelPendukungLabels.join(', '))}</span></td>
      <td style="text-align:center;">${esc(ev.major.capacity || '-')}<br/><span style="font-size:10px;color:#64748b;">${ev.keketatanPersen}%</span></td>
      <td style="text-align:center;font-weight:800;color:${esc(ev.zona.warna)};">${ev.peluang}%<br/><span style="font-size:9.5px;font-weight:700;">${esc(ev.zona.label.split(' ')[0])}</span></td>
    </tr>
  `).join('');

  const paragrafHtml = String(narasiStrategi || '')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => `<p>${esc(s)}</p>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Lembar Konsultasi SNBP &amp; TKA — ${esc(namaSiswa)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; font-size: 11.5px; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2.5px solid #1e293b; padding-bottom: 10px; margin-bottom: 12px; }
    .brand { font-size: 17px; font-weight: 900; color: #1e293b; letter-spacing: 0.3px; }
    .brand-sub { font-size: 11px; color: #4f46e5; font-weight: 700; }
    .tgl { text-align: right; font-size: 10.5px; color: #475569; }
    .info-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
    .info-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; }
    .info-label { font-size: 9.5px; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .info-val { font-size: 13px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .section-title { font-size: 12.5px; font-weight: 800; color: #1e293b; margin: 12px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #e2e8f0; }
    .valid-box { padding: 8px 10px; border-radius: 8px; margin-bottom: 10px; font-size: 11px; }
    .card-target { border: 1px solid #e2e8f0; border-radius: 9px; padding: 10px 12px; margin-bottom: 8px; background: #fff; page-break-inside: avoid; }
    .row-between { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .kecil-bold { font-size: 10px; font-weight: 800; text-transform: uppercase; }
    .judul-prodi { font-size: 13.5px; font-weight: 800; color: #0f172a; }
    .sub-prodi { font-size: 11px; color: #475569; }
    .skor-box { text-align: center; padding: 6px 10px; border-radius: 8px; min-width: 115px; }
    .skor-angka { font-size: 18px; font-weight: 900; line-height: 1.1; }
    .skor-label { font-size: 9.5px; font-weight: 700; margin-top: 2px; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; margin-top: 7px; padding-top: 6px; border-top: 1px dashed #e2e8f0; font-size: 10.5px; color: #334155; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10.8px; }
    th { background: #1e293b; color: #fff; padding: 6px 8px; text-align: left; font-size: 10px; }
    td { border-bottom: 1px solid #e2e8f0; padding: 6px 8px; vertical-align: top; }
    .narasi-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 9px; padding: 10px 12px; page-break-inside: avoid; }
    .narasi-box p { margin: 0 0 6px; }
    .narasi-box p:last-child { margin-bottom: 0; }
    .footer { margin-top: 14px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">BIMBEL GEMILANG · ASTRO GEMILANG</div>
      <div class="brand-sub">Lembar Analisis &amp; Simulasi Pemetaan SNBP 2027 + TKA · Rilis Resmi SNPMB 15 Des 2026 (173 PTN · 4.594 Prodi)</div>
    </div>
    <div class="tgl">
      <div><b>Tanggal Konsultasi:</b> ${esc(tanggal)}</div>
      <div><b>Konselor:</b> ${esc(namaKonselor)}</div>
    </div>
  </div>

  <div class="info-grid">
    <div class="info-box">
      <div class="info-label">Nama Siswa</div>
      <div class="info-val">${esc(namaSiswa)}</div>
      <div style="font-size:10px;color:#64748b;">${esc(kelas)} · ${esc(asalSekolah || '-')}</div>
    </div>
    <div class="info-box">
      <div class="info-label">Rata-rata Rapor (Sem 1–5)</div>
      <div class="info-val">${p.rataRapor || '-'}</div>
      <div style="font-size:10px;color:#475569;">Tren: ${esc(p.trenRapor?.label || '-')}</div>
    </div>
    <div class="info-box">
      <div class="info-label">Skor TKA (Validator SNBP)</div>
      <div class="info-val">${p.rataTkaGabungan !== null ? `${p.rataTkaGabungan} / 100` : 'Belum Diisi'}</div>
      <div style="font-size:10px;color:${esc(p.kategoriTkaUtama?.warna || '#64748b')};font-weight:700;">Kategori: ${esc(p.kategoriTkaUtama?.label || '-')}</div>
    </div>
    <div class="info-box">
      <div class="info-label">Profil Sekolah &amp; Prestasi</div>
      <div class="info-val">Akreditasi ${esc(p.akreditasiObj?.id || 'A')}</div>
      <div style="font-size:10px;color:#475569;">${esc(p.provinsiSekolah || '-')} · ${esc(p.prestasiObj?.label?.split('(')[0] || '-')}</div>
    </div>
  </div>

  <div class="valid-box" style="background:${esc(p.validitasTka.bg)}; color:${esc(p.validitasTka.warna)}; border:1px solid ${esc(p.validitasTka.warna)}44;">
    <b>Status Validasi Rapor &harr; TKA:</b> ${esc(p.validitasTka.label)} — ${esc(p.validitasTka.catatan)}
  </div>

  ${(hasil.evalP1 || hasil.evalP2) ? `
    <div class="section-title">A. Evaluasi Target PTN &amp; Jurusan Pilihan Siswa</div>
    ${renderTargetCard('Pilihan 1 (Utama)', hasil.evalP1)}
    ${renderTargetCard('Pilihan 2 (Pendamping)', hasil.evalP2)}
    ${hasil.cekProvinsi?.peringatan ? `<div class="valid-box" style="background:${hasil.cekProvinsi.valid ? '#ecfdf5' : '#fef2f2'}; color:${hasil.cekProvinsi.valid ? '#047857' : '#b91c1c'}; border:1px solid ${hasil.cekProvinsi.valid ? '#6ee7b7' : '#fca5a5'};"><b>Cek Aturan Provinsi SNPMB:</b> ${esc(hasil.cekProvinsi.peringatan)}</div>` : ''}
  ` : ''}

  ${hasil.rekomendasi?.zonaKompetitif?.length ? `
    <div class="section-title">B. Rekomendasi Zona Impian Kompetitif (Cocok untuk Pilihan 1)</div>
    <table>
      <thead><tr><th style="width:28px;text-align:center;">No</th><th>PTN &amp; Provinsi</th><th>Program Studi &amp; Mapel Pendukung</th><th style="width:72px;text-align:center;">Kursi / Ketat</th><th style="width:82px;text-align:center;">Estimasi</th></tr></thead>
      <tbody>${renderRows(hasil.rekomendasi.zonaKompetitif)}</tbody>
    </table>
  ` : ''}

  ${hasil.rekomendasi?.zonaAman?.length ? `
    <div class="section-title">C. Rekomendasi Zona Kuat &amp; Aman (Cocok untuk Jangkar / Pilihan 2)</div>
    <table>
      <thead><tr><th style="width:28px;text-align:center;">No</th><th>PTN &amp; Provinsi</th><th>Program Studi &amp; Mapel Pendukung</th><th style="width:72px;text-align:center;">Kursi / Ketat</th><th style="width:82px;text-align:center;">Estimasi</th></tr></thead>
      <tbody>${renderRows(hasil.rekomendasi.zonaAman)}</tbody>
    </table>
  ` : ''}

  ${paragrafHtml ? `
    <div class="section-title">D. Rekomendasi Strategi Pendampingan Astro Gemilang</div>
    <div class="narasi-box">${paragrafHtml}</div>
  ` : ''}

  <div class="section-title">E. Linimasa Resmi SNBP 2027 &amp; Catatan Penting SNPMB (Rilis 15 Des 2026)</div>
  <div class="valid-box" style="background:#f8fafc; color:#1e293b; border:1px solid #cbd5e1; line-height:1.55;">
    <b>Kuota Sekolah SNBP 2027:</b> Akreditasi A 40% · Akreditasi B 30% · Akreditasi C/Lainnya 20% (+5% e-Rapor penuh). <b>Wajib nilai lengkap TKA Kemendikdasmen.</b><br/>
    <b>Jadwal Penting:</b> Kuota Sekolah <b>29 Des 2026</b> · PDSS <b>4 Jan–1 Feb 2027</b> · Akun Siswa <b>13 Jan–16 Feb 2027</b> · <b>Pendaftaran SNBP 2–16 Feb 2027</b> · <b>Pengumuman 30 Mar 2027</b> (portal.snpmb.id · 15.00 WIB).<br/>
    <b>Komitmen Lulus:</b> Peserta yang dinyatakan <b>lulus SNBP 2027 tidak dapat mendaftar UTBK-SNBT 2027 maupun Seleksi Mandiri di PTN mana pun</b>.
  </div>

  <div class="footer">
    <div>Catatan: Hasil simulasi merupakan proyeksi berbasis data daya tampung nasional, Kepmendikdasmen 102/M/2025, dan validasi TKA — bukan jaminan mutlak kelulusan SNPMB.</div>
    <div>Bimbel Gemilang</div>
  </div>
  <script>window.onload = () => { setTimeout(() => window.print(), 300); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=960,height=780');
  if (!w) {
    alert('Popup diblokir browser. Izinkan popup untuk mencetak PDF hasil simulasi.');
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export default { cetakHasilSimulasiSnbp };
