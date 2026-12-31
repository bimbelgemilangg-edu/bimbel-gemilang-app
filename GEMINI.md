---
description: Aturan mutlak pengembangan & audit sistem keuangan Bimbel Gemilang
---

# Aturan Mutlak Sistem Keuangan Bimbel Gemilang

Setiap kali mengerjakan kode, audit, atau data yang menyentuh keuangan (`src/pages/admin/owner/*`, `src/pages/admin/finance/*`, `src/utils/keuanganAudit.js`, `src/utils/kanalUang.js`, atau koleksi Firestore `finance_logs`, `finance_tagihan`, `teacher_logs`), **WAJIB membaca skill** [financial-management-system](.agents/skills/financial-management-system/SKILL.md) dan mematuhi aturan paten berikut:

1. **DILARANG MEMBUAT TOMBOL BALANCE / PENYESUAIAN SALDO FIKTIF:** Jangan pernah menambahkan fitur yang menulis entri `Penyesuaian Saldo` / plug untuk memaksa saldo buku cocok dengan m-Banking.
2. **MINUS TAMPIL MINUS, SELISIH TAMPIL MERAH:** Jangan pernah membungkus saldo bank/kas dengan `Math.max(0, ...)` untuk menutupi angka minus. Setiap selisih dan transaksi transfer belum terverifikasi wajib tampil jelas/merah agar dilacak sampai ke akar bukti.
3. **TANPA BUKTI PRIMER, DILARANG UBAH DATABASE:** Jangan pernah mengubah atau menghapus dokumen `finance_logs` produksi tanpa verifikasi mutasi bank riil (BYOND BSI / m-Banking BCA / kwitansi) dan persetujuan eksplisit Owner.
4. **ANTI-KECURANGAN TRANSFER ORANG TUA:** Semua pemasukan SPP berstatus `Transfer` yang dicatat admin wajib tetap berstatus `pending` sampai Owner memverifikasinya langsung terhadap mutasi bank asli.
5. **TRANSPARANSI AUDIT PENUH:** Biaya admin bank (`2.500` / `6.500` / `10.000`) selalu dicatat terpisah, pindah kas antar kantong selalu bertipe `Transfer`, dan pembayaran gaji kolektif via perantara (Seabank) selalu dicatat 1 mutasi bank + rincian per penerima (`rincianGaji`).
6. **PRINSIP SATU PINTU PENCATATAN:** Dilarang membuat form input transaksi duplikat di tab lain. Semua transaksi Owner non-gaji dicatat 1 pintu di tab **Catat Transaksi** (`FormTransaksiOwnerSatuPintu.jsx`) dengan data lengkap & foto struk; semua pembayaran gaji dicatat 1 pintu di tab **Honor Tentor** (`PanelInputHonor.jsx`).
