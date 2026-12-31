---
name: financial-management-system
description: >-
  Iron-clad financial management, forensic bank reconciliation, anti-fraud transfer verification,
  and audit-trail governance for Bimbel Gemilang. Use whenever working on finance pages,
  Owner/Admin financial dashboards, Firestore finance_logs / finance_tagihan / teacher_logs,
  bank balance reconciliation (BSI/BCA), payroll disbursement, or investigating cash/bank discrepancies.
---

# Financial Management System & Forensic Accounting Standard (Bimbel Gemilang)

## Hukum Mutlak Keuangan (NON-NEGOTIABLE)

1. **DILARANG MENGAKALI / MEMAKSA SALDO (ZERO PLUGGING LAW):**
   - **DILARANG KERAS** membuat, mengaktifkan, atau menyarankan fitur/tombol `"Balance Saldo"`, `"Opname Penyesuaian"`, atau transaksi fiktif bertipe `Penyesuaian Saldo Bank` untuk memaksa saldo buku cocok dengan saldo m-Banking.
   - **DILARANG** menyembunyikan saldo minus dengan `Math.max(0, saldo)`. Jika buku sistem minus atau selisih dengan m-Banking, **tampilkan minus dan selisihnya secara terang-terangan (MERAH)** agar akar masalahnya dicari sampai ke transaksi riil.

2. **TIDAK ADA BUKTI PRIMER = TIDAK BOLEH UBAH DATABASE:**
   - Dilarang mengubah, memindahkan kanal, atau menghapus dokumen `finance_logs` di Firestore tanpa:
     1. Bukti primer (mutasi BYOND BSI / m-Banking BCA / e-Statement / kwitansi fisik), **DAN**
     2. Konfirmasi eksplisit dari Owner.
   - Saat menemukan kejanggalan, tugas sistem dan agen adalah **melacak secara forensik, menampilkan bukti doc ID + tanggal + nominal, dan menandainya MERAH**, bukan diam-diam mengubah angka.

3. **VERIFIKASI ANTI-KECURANGAN TRANSFER ORANG TUA (PENDING BY DEFAULT):**
   - Setiap pembayaran SPP berstatus `Transfer` yang diinput Admin **WAJIB** masuk status `pending` (tampil **MERAH** di Radar Kejanggalan Owner) sampai Owner mencocokkan langsung dengan mutasi rekening bank asli (nominal, tanggal, nama pengirim/orang tua, dan foto bukti transfer).
   - Jangan pernah menandai `verified`/`cocok` secara otomatis untuk transaksi transfer siswa yang diinput admin.

4. **INTEGRITAS 3 KANTONG & KANAL BANK:**
   - Setiap dokumen `finance_logs` harus jelas berada di salah satu dari 3 kantong:
     - `kasAdmin` — Brankas tunai di lokasi bimbel.
     - `bankBimbel` — Rekening resmi bank (`rekeningBank: "BSI"` No. `7373265521` dengan saldo tertahan `Rp 50.000`, atau `rekeningBank: "BCA"` No. `8620553205`).
     - `kasOwner` — Uang tunai / talangan pribadi di tangan Owner.
   - Perpindahan uang antar kantong (`Setor Brankas → BSI`, `Setor Brankas → Kas Owner`, `BCA → BSI`) **WAJIB** bertipe `Transfer` (bukan `Pemasukan` dan bukan `Pengeluaran`) agar omzet dan biaya tidak pernah terhitung ganda.
   - Biaya admin bank (`Rp 2.500` BI-FAST, `Rp 6.500` transfer online, `Rp 10.000` admin bulanan BCA) **WAJIB** dicatat sebagai baris `Pengeluaran` terpisah kategori `Biaya Admin Bank / Transfer` pada bank yang terpotong, tertaut via `idPembayaranInduk` jika menyertai transfer.
   - **Dana Salah Transfer / Titipan Lewat (Pass-Through Funds):** Uang pihak lain/pribadi yang salah masuk ke rekening bimbel lalu diteruskan keluar dengan nominal yang sama **TIDAK BOLEH** dicatat sebagai `Pemasukan` (Omzet) maupun `Pengeluaran` (Biaya) bimbel agar Laba Rugi tidak terdistorsi. Cukup dokumentasikan sebagai catatan audit pada transaksi terkait (atau memo), dan **catat hanya biaya admin bank riil** (mis. `Rp 2.500` BI-FAST) yang benar-benar memotong saldo rekening bimbel.

5. **JEJAK AUDIT GAJI KOLEKTIF (VIA BANK PERANTARA / SEABANK):**
   - Jika Owner mentransfer 1 nominal kolektif dari BSI ke rekening perantara (mis. Seabank) untuk dibagi ke beberapa tentor + admin:
     - Catat **1 baris pengeluaran BSI** tepat sebesar mutasi keluar di BSI (agar 1-to-1 cocok dengan mutasi BYOND).
     - Simpan rincian per penerima di array `rincianGaji[]` (nama, peran, jumlah sesi, nominal) untuk transparansi audit.
     - Catat biaya admin transfer secara terpisah (`Biaya Admin Bank / Transfer`) jika ada.
     - Tandai sesi mengajar tentor terkait di `teacher_logs` sebagai `Lunas` secara atomik (`writeBatch`).

6. **PRINSIP SATU PINTU PENCATATAN (SINGLE ENTRY POINT):**
   - **DILARANG** membuat form input transaksi duplikat yang tersebar di banyak tab (yang membuat pengguna bingung & bukti struk tidak seragam).
   - Di Portal Owner, pencatatan transaksi **WAJIB** satu pintu terpusat:
     - **Transaksi Non-Gaji** (Pengeluaran, Pemasukan, Pindah Kas/Antar Bank) → 1 pintu di tab **`Catat Transaksi`** (`FormTransaksiOwnerSatuPintu.jsx`) lengkap dengan foto struk, no. ref, pihak terkait, biaya admin, memo pribadi, dan cek anti-duplikat.
     - **Pembayaran Gaji Tentor & Admin** → 1 pintu khusus di tab **`Honor Tentor`** (`PanelInputHonor.jsx`).
     - Tab **Mutasi BSI & BCA** & **Audit** murni untuk pemantauan, cek selisih, radar kejanggalan merah, dan verifikasi (hanya menyediakan tombol pintas ke pintu utama).

---

## Prosedur Audit Forensik Saat Saldo Aplikasi ≠ Saldo m-Banking

Ikuti urutan ini **SECARA READ-ONLY** sebelum mengusulkan perbaikan apa pun:

1. **Tentukan Titik Cocok Terakhir (Last Reconciled Checkpoint):**
   - Ambil tanggal & saldo terakhir yang sudah terbukti 100% cocok dengan e-Statement / screenshot BYOND BSI atau BCA.
2. **Hitung Selisih Eksak (Exact Delta):**
   - `selisih = saldoLayarMBanking - saldoTersediaSistem` (untuk BSI: `saldoTersediaSistem = saldoBukuBSI - 50000`).
3. **Pindai 6 Sumber Kejanggalan Utama (Forensic Checklist):**
   - **Salah Kanal Honor/Pengeluaran:** Apakah ada honor tentor/pengeluaran yang dibayar lewat transfer bank, tetapi terinput di `kasOwner` (Tunai) atau `kasAdmin`? (Menyebabkan saldo bank sistem terlalu tinggi tepat sebesar nominal tersebut).
   - **Setor Brankas Belum Masuk Bank:** Apakah admin mencatat `Setor Kas → Bank BSI` padahal uang tunai masih di tangan Owner (`kasOwner`)?
   - **Biaya Admin Bank Terlewat:** Cari selisih kelipatan `Rp 2.500`, `Rp 6.500`, `Rp 10.000`, atau infaq `Rp 1.000`.
   - **Transfer Orang Tua Belum Masuk / Fiktif / Beda Nominal:** Cocokkan setiap `Pemasukan Transfer` berstatus `pending` dengan mutasi bank (cek nama rekening pengirim, tanggal, dan nominal eksak).
   - **Transaksi Dobel (±3 Hari):** Cek transaksi dengan tipe & nominal sama yang terinput dua kali (mis. oleh admin dan owner).
   - **Salah Pilih Bank (`BSI` vs `BCA`):** Cek apakah mutasi BCA tidak sengaja masuk ke BSI atau sebaliknya.
4. **Laporkan Secara Transparan ke Owner:**
   - Sajikan tabel selisih eksak dari titik cocok terakhir sampai hari ini, sertakan `docId`, tanggal, kanal saat ini, dan nominal setiap temuan janggal.
   - Pisahkan tegas antara: **(a) Penyebab Pasti Terbukti dari Data**, dan **(b) Sisa Selisih yang Wajib Dicek di Layar Mutasi m-Banking Asli**.
   - **JANGAN** mengubah Firestore sebelum Owner mengonfirmasi bukti mutasi aslinya.
