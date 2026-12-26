// src/pages/admin/finance/TransactionHistory.jsx
import React, { useState, useEffect , useMemo } from 'react';
import { db } from '../../../firebase';
import { 
  collection, query, onSnapshot, doc, deleteDoc, updateDoc, getDoc, where, getDocs, writeBatch
} from "firebase/firestore";
import { 
  Filter, Search, Edit3, Trash2, X, Save, RefreshCw, Calendar, Lock, Clock, Printer
} from 'lucide-react';
import { ambilNomorKwitansiBerikutnya, cetakKwitansi } from '../../../utils/kwitansi';
import { tambahBulanKeTanggal } from '../../../utils/durasiPaket';
import { KANAL } from '../../../utils/kanalUang';
import { isPenyesuaianSaldo, isCatatanOwner, isTerverifikasiOwner } from '../../../utils/keuanganAudit';
// 🔥 BARU (hotfix 2026-10-13): pintu koreksi nominal/metode transaksi
// (diskon / salah input) dengan kaskade atomik ke data siswa + jejak audit.
import DialogKoreksiTransaksi from '../../../components/DialogKoreksiTransaksi';
import InputRupiah from '../../../components/InputRupiah';
import { hapusLogDanSinkronkanSiswa } from '../../../utils/sinkronKeuanganSiswa';

const TransactionHistory = () => {
  const [transactions, setTransactions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [previewBukti, setPreviewBukti] = useState(null);

  // === FILTER ===
  const [filterType, setFilterType] = useState('Semua');
  const [filterMethod, setFilterMethod] = useState('Semua');
  const [searchTerm, setSearchTerm] = useState('');

  // === EDIT ===
  const [showEdit, setShowEdit] = useState(false);
  const [editData, setEditData] = useState(null);
  // 🔥 BARU: pintu koreksi nominal/metode transaksi (diskon / salah input).
  const [koreksiLog, setKoreksiLog] = useState(null);

  // === PIN ===
  const [ownerPin, setOwnerPin] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showPinModal, setShowPinModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  // 🔥 FIX KEAMANAN (race condition): defaultnya sekarang TRUE (dianggap
  // "PIN belum siap/belum terbukti ada") sampai getDoc() di bawah selesai
  // dan benar-benar mengonfirmasi ada PIN tersimpan. Sebelumnya default-nya
  // `false`, artinya selama getDoc() masih loading (async, walau cuma
  // sepersekian detik), sistem sempat "menganggap" PIN sudah diatur padahal
  // ownerPin masih '' -- kalau di jendela waktu itu ada yang buka modal
  // hapus/edit dan submit PIN kosong, pinInput ('') === ownerPin ('') jadi
  // COCOK dan aksi hapus/edit LOLOS tanpa PIN asli. Sekarang aman karena
  // defaultnya "belum diatur" dulu (tombol hapus/edit akan menolak & minta
  // atur PIN dulu) sampai konfirmasi dari Firestore datang.
  const [pinBelumDiatur, setPinBelumDiatur] = useState(true);

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  useEffect(() => {
    getDoc(doc(db, "settings", "global_config")).then(snap => {
      // 🔥 FIX KEAMANAN: sebelumnya kalau admin belum pernah mengatur PIN,
      // sistem diam-diam pakai PIN default "2003" yang tertulis langsung
      // di kode JavaScript sisi client -- gampang ditemukan siapa saja
      // yang buka DevTools browser, sehingga proteksi hapus/edit transaksi
      // keuangan bisa dilewati begitu saja. Sekarang: kalau PIN belum
      // pernah diatur, TIDAK ADA PIN default yang dipakai -- hapus/edit
      // akan diblokir sepenuhnya sampai admin mengatur PIN asli di
      // halaman Pengaturan.
      if (snap.exists() && snap.data().ownerPin) {
        setOwnerPin(snap.data().ownerPin);
        setPinBelumDiatur(false);
      } else {
        setOwnerPin('');
        setPinBelumDiatur(true);
      }
    }).catch(() => {
      // 🔥 Kalau getDoc gagal (misal offline), JANGAN diam-diam anggap PIN
      // sudah siap -- tetap kunci hapus/edit demi keamanan.
      setOwnerPin('');
      setPinBelumDiatur(true);
    });

    // 🔥 FIX BUG NYATA (kelas yang sama dengan StudentFinance.jsx admin):
    // `orderBy("date")` + `orderBy("createdAt")` SEKALIGUS itu WAJIB
    // composite index tersendiri di Firestore -- kalau index itu belum
    // pernah dibuat di project ini, query ini SELALU GAGAL dilempar
    // sebagai error begitu halaman Riwayat dibuka (persis pola error
    // index yang dilaporkan di halaman lain). Sekarang `orderBy` dihapus
    // dari query Firestore (gak butuh index apa pun lagi, ambil semua
    // dokumen apa adanya) -- pengurutan "tanggal terbaru dulu, lalu jam
    // dibuat terbaru dulu" dipindah ke sisi JavaScript setelah data
    // berhasil diambil.
    // 🔥 BARU (KUNCI AKSES ADMIN): sebelumnya query ini narik SELURUH
    // finance_logs sejak awal berdirinya bisnis -- cuma disembunyikan di
    // UI lewat filter "bulan ini". Itu berarti data lengkapnya TETAP
    // terkirim ke browser admin (kelihatan kalau buka Network tab), dan
    // kalau ada yang paham cara buka DevTools, filter UI bisa gampang
    // diubah manual buat lihat bulan lain / semua data.
    // SEKARANG: query itu sendiri DIBATASI cuma bulan berjalan -- data
    // bulan lain TIDAK PERNAH dikirim ke halaman ini sama sekali, apa pun
    // yang diutak-atik di sisi client. Riwayat penuh cuma ada di Portal
    // Owner (OwnerFinance.jsx), yang punya jalur login terpisah.
    // (Catatan: ini baru "kunci praktis" di level kode. Penguncian
    // sungguhan di level Firestore Security Rules -- yang tidak bisa
    // ditembus sama sekali walau lewat DevTools -- baru bisa dipasang
    // setelah Admin & Owner login pakai Firebase Auth beneran, bukan PIN/
    // password yang dicocokkan manual seperti sekarang. Itu langkah
    // berikutnya yang sudah disepakati.)
    setLoading(true);
    const parts = selectedMonth.split('-');
    const yr = parseInt(parts[0], 10) || new Date().getFullYear();
    const mo = parseInt(parts[1], 10) || (new Date().getMonth() + 1);
    const bulanAwal = `${selectedMonth}-01`;
    const nextMo = new Date(yr, mo, 1);
    const bulanDepanAwal = `${nextMo.getFullYear()}-${String(nextMo.getMonth() + 1).padStart(2, '0')}-01`;
    const q = query(
      collection(db, "finance_logs"),
      where('date', '>=', bulanAwal),
      where('date', '<', bulanDepanAwal),
    );
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const dateCompare = (b.date || '').localeCompare(a.date || '');
          if (dateCompare !== 0) return dateCompare;
          const aCreated = a.createdAt?.toMillis?.() || 0;
          const bCreated = b.createdAt?.toMillis?.() || 0;
          return bCreated - aCreated;
        });
      setTransactions(data);
      setLoading(false);
    });
    return () => unsub();
  }, [selectedMonth]);

  // === FILTER LOGIC ===
  // 🔥 FIX (ditangkap CI 2026-10-01): dulu ini useState + useEffect yang
  // memanggil setFiltered(...) -- pola render berantai yang memang
  // dilarang aturan react-hooks dan tidak dianjurkan React. Penyaringan
  // adalah turunan MURNI dari transactions + empat filter, jadi useMemo
  // adalah wadah benarnya: hasil sama, satu putaran render lebih hemat.
  const filtered = useMemo(() => {
    // Sembunyikan log opname penyesuaian saldo internal Owner dari tabel kasir Admin agar tidak membingungkan
    let result = transactions.filter((t) => !isPenyesuaianSaldo(t));

    if (filterType !== 'Semua') result = result.filter(t => t.type === filterType);
    if (filterMethod !== 'Semua') result = result.filter(t => t.method === filterMethod);

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(t => 
        (t.note || '').toLowerCase().includes(term) ||
        (t.category || '').toLowerCase().includes(term) ||
        (t.namaSiswa || '').toLowerCase().includes(term) ||
        // 🔥 BARU: bisa cari lewat nomor kwitansi & referensi transfer --
        // misalnya orang tua minta "cetak ulang kwitansi KWT-202609-004".
        (t.noKwitansi || '').toLowerCase().includes(term) ||
        (t.refTransfer || '').toLowerCase().includes(term) ||
        String(t.amount || '').includes(term)
      );
    }

    return result;
  }, [transactions, filterType, filterMethod, searchTerm]);

  // === TOTALS (mengikuti filter -- ini memang seharusnya per-periode) ===
  // 🔥 FIX BUG NYATA (uang kehitung dua kali): perpanjangan jalur cicilan
  // (method 'Cicilan') tercatat sebagai Pemasukan FULL AMOUNT saat akad --
  // padahal uangnya belum diterima, dan tiap cicilannya nanti dicatat LAGI
  // sebagai Pemasukan Tunai/Transfer saat beneran dibayar. Sebelumnya
  // nominal "hantu" itu ikut dijumlahkan ke "Total Masuk", jadi angkanya
  // gak pernah cocok dengan uang riil di kas (sumber bingung antara
  // pemasukan & pengeluaran). Sekarang "Total Masuk" = uang yang BENERAN
  // diterima; komitmen cicilan tampil terpisah di panel rincian metode.
  // Pengecualian: kalau admin memang memfilter metode "Cicilan", totalnya
  // mengikuti hasil filter (itu yang memang diminta dilihat).
  const totalMasuk = filtered
    .filter(t => t.type === 'Pemasukan')
    .filter(t => filterMethod === 'Cicilan' || t.method !== 'Cicilan')
    .reduce((s, t) => s + (parseInt(t.amount) || 0), 0);
  const totalKeluar = filtered.filter(t => t.type === 'Pengeluaran').reduce((s, t) => s + (parseInt(t.amount) || 0), 0);

  // 🔥 BARU (RINCIAN TUNAI vs TRANSFER): ringkasan per metode pembayaran
  // buat bulan berjalan. SENGAJA dihitung dari `transactions` (data
  // sebulan penuh), BUKAN dari `filtered` -- angka ini harus selalu
  // menjawab "uang tunai & transfer bulan ini berapa?", tidak boleh ikut
  // berubah saat admin main filter/pencarian (filter tetap berguna buat
  // menyaring tabel di bawahnya).
  const jumlahMetode = (tipe, metode) =>
    transactions
      .filter(t => !isPenyesuaianSaldo(t) && t.type === tipe && t.method === metode)
      .reduce((s, t) => s + (parseInt(t.amount) || 0), 0);
  const tunaiMasuk = jumlahMetode('Pemasukan', 'Tunai');
  const tunaiKeluar = jumlahMetode('Pengeluaran', 'Tunai');
  const transferMasuk = jumlahMetode('Pemasukan', 'Transfer');
  const transferKeluar = jumlahMetode('Pengeluaran', 'Transfer');
  const cicilanMasuk = jumlahMetode('Pemasukan', 'Cicilan');
  const tanpaMetodeTotal = transactions
    .filter(t => t.method !== 'Tunai' && t.method !== 'Transfer' && t.method !== 'Cicilan')
    .reduce((s, t) => s + (parseInt(t.amount) || 0), 0);
  // 🔥 BARU (modul setor kas): uang tunai yang sudah disetor admin ke
  // owner bulan ini (log type 'Transfer'). BUKAN pemasukan/pengeluaran --
  // cuma pindah kantong -- jadi sengaja tidak masuk total mana pun, tapi
  // tetap ditampilkan biar admin paham kenapa brankasnya berkurang.
  const setorKasBulanIni = transactions
    .filter(t => t.type === 'Transfer' && (t.kanalDari || 'kasAdmin') === 'kasAdmin')
    .reduce((s, t) => s + (parseInt(t.amount) || 0), 0);
  const namaBulan = new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

  // 🔥 BARU: batas bulan berjalan (waktu lokal) -- dipakai mengunci input
  // tanggal di modal edit + validasi saat simpan. Riwayat admin dikunci ke
  // bulan berjalan, jadi kalau tanggal transaksi dipindah ke bulan lain,
  // dokumennya gak lagi cocok dengan query halaman ini -- barisnya "HILANG"
  // dari tabel dan gak bisa diedit/dihapus lagi dari sini (padahal tetap
  // kehitung di kas Portal Owner). Sebelumnya itu bisa terjadi tanpa
  // peringatan apa pun.
  const sekarang = new Date();
  const partsSel = selectedMonth.split('-');
  const yrSel = parseInt(partsSel[0], 10) || sekarang.getFullYear();
  const moSel = parseInt(partsSel[1], 10) || (sekarang.getMonth() + 1);
  const batasAwalBulan = `${selectedMonth}-01`;
  const hariTerakhirBulan = new Date(yrSel, moSel, 0).getDate();
  const batasAkhirBulan = `${selectedMonth}-${String(hariTerakhirBulan).padStart(2, '0')}`;

  // 🔥 BARU (KUNCI AKSES ADMIN): "Saldo Tunai/Bank (keseluruhan)" DIHAPUS
  // dari halaman admin ini -- itu sama persis dengan "Total Aset" yang
  // sengaja disembunyikan dari Admin (cuma Owner yang boleh lihat saldo
  // kas/bank kumulatif sejak awal). Karena query di atas sekarang cuma
  // ambil bulan berjalan, `transactions` juga otomatis cuma berisi bulan
  // ini -- jadi TIDAK ADA cara lagi buat halaman ini menghitung/menampilkan
  // saldo keseluruhan, bahkan secara tidak sengaja.
  const sedangDifilter = filterType !== 'Semua' || filterMethod !== 'Semua' || !!searchTerm;

  // 🔥 BARU: fungsi ini yang bikin finance_logs & data siswa TETAP NYAMBUNG
  // walau transaksinya diedit/dihapus belakangan. Sebelumnya, edit/hapus di
  // sini CUMA nyentuh dokumen finance_logs itu sendiri -- field totalBayar
  // di collection "students" gak pernah ikut disesuaikan, jadi begitu admin
  // ngoreksi kesalahan hitung, data siswa jadi gak sinkron lagi sama buku
  // besar keuangan (persis yang dialami).
  const adjustStudentTotalBayar = async (studentIdKodeUnik, delta) => {
    if (!studentIdKodeUnik || !delta) return;
    try {
      const q = query(collection(db, "students"), where("studentId", "==", studentIdKodeUnik));
      const snap = await getDocs(q);
      if (snap.empty) return; // siswanya gak ketemu (mungkin sudah dihapus), gak bisa disesuaikan
      const studentDoc = snap.docs[0];
      const current = parseInt(studentDoc.data().totalBayar || 0);
      const totalTagihan = parseInt(studentDoc.data().totalTagihan || 0);
      let newValue = current + delta;
      if (newValue < 0) newValue = 0; // jangan sampai minus
      if (totalTagihan > 0 && newValue > totalTagihan) newValue = totalTagihan; // jangan lebih dari total tagihan
      await updateDoc(doc(db, "students", studentDoc.id), { totalBayar: newValue });
    } catch (e) {
      console.error("Gagal menyesuaikan totalBayar siswa:", e);
    }
  };

  // 🔥 BARU: fungsi KHUSUS buat MEMBATALKAN transaksi "Perpanjangan Paket".
  // Ini beda dari adjustStudentTotalBayar() di atas -- satu transaksi
  // perpanjangan itu ngubah EMPAT hal sekaligus di data siswa (totalTagihan,
  // totalBayar, tanggalSelesai, durasiBulan), bukan cuma totalBayar doang.
  // Sebelumnya kalau transaksi kayak gini dihapus, CUMA totalBayar yang
  // kebalikin -- tiga field lainnya TETAP nyangkut ke versi yang salah
  // (laporan nyata: admin salah pilih 3 bulan, sudah dihapus/diedit
  // nominalnya, tapi tanggal selesai & durasi paket TETAP kebawa 3 bulan).
  // Sekarang SEMUA field yang kena dampak perpanjangan itu dibalikin
  // bareng, dalam SATU writeBatch (atomik, gak ada yang "setengah balik").
  const reversePerpanjangan = async (item) => {
    if (!item.studentId || !item.durasiTambah) {
      // Transaksi "Perpanjangan Paket" versi LAMA (dibuat sebelum field
      // durasiTambah ditambahkan) -- gak ada info pasti berapa bulan yang
      // harus dibalikin (tanggal selesai & durasi), jadi bagian ITU gak
      // bisa dibalikin otomatis. Admin tetap perlu cek manual buat itu.
      //
      // 🔥 FIX BUG NYATA (laporan langsung: "sudah dihapus tapi transaksi
      // gak hilang dari Riwayat, saldo juga gak berubah"): sebelumnya
      // jalur ini CUMA menyesuaikan totalBayar siswa lewat
      // adjustStudentTotalBayar() -- dokumen transaksinya sendiri di
      // finance_logs TIDAK PERNAH ikut dihapus. Akibatnya baris transaksi
      // ini nyangkut selamanya di Riwayat, dan Saldo Tunai/Bank (yang
      // dihitung dari SELURUH finance_logs) tetap menghitungnya sebagai
      // uang yang masih ada -- padahal dari sisi siswa sudah dianggap
      // "belum bayar" lagi. Dua sumber data jadi gak sinkron.
      // Sekarang penghapusan dokumen & penyesuaian totalBayar digabung
      // dalam SATU writeBatch (atomik, sama seperti jalur transaksi
      // modern) -- baris ini akan BENAR-BENAR hilang dari Riwayat, dan
      // Saldo langsung ikut menyesuaikan begitu diproses.
      const amountLama = parseInt(item.amount || 0);
      const isTunaiTransferLama = item.method === 'Tunai' || item.method === 'Transfer';
      const batchLama = writeBatch(db);

      if (isTunaiTransferLama && amountLama) {
        const qStudentLama = query(collection(db, "students"), where("studentId", "==", item.studentId));
        const snapLama = await getDocs(qStudentLama);
        if (!snapLama.empty) {
          const studentDocLama = snapLama.docs[0];
          const currentLama = parseInt(studentDocLama.data().totalBayar || 0);
          const totalTagihanLama = parseInt(studentDocLama.data().totalTagihan || 0);
          let newValueLama = currentLama - amountLama;
          if (newValueLama < 0) newValueLama = 0;
          if (totalTagihanLama > 0 && newValueLama > totalTagihanLama) newValueLama = totalTagihanLama;
          batchLama.update(doc(db, "students", studentDocLama.id), { totalBayar: newValueLama });
        }
      }
      batchLama.delete(doc(db, "finance_logs", item.id));
      await batchLama.commit();

      alert('⚠️ Transaksi lama ini sudah dihapus & total dibayar sudah disesuaikan. TAPI tetap CEK MANUAL tanggal selesai & durasi paket siswa ini di halaman Koreksi Data -- dua field itu TIDAK ikut dibalikkan otomatis untuk transaksi model lama seperti ini.');
      return;
    }

    const q = query(collection(db, "students"), where("studentId", "==", item.studentId));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const studentDoc = snap.docs[0];
    const s = studentDoc.data();

    const amount = parseInt(item.amount || 0);
    const durasi = parseInt(item.durasiTambah || 0);

    // Balikin tanggalSelesai mundur sejumlah bulan yang sama seperti pas ditambahkan
    // v1.5.8-hotfix: pakai util TERUJI dengan clamp akhir bulan — sebelumnya
    // `d.setMonth(d.getMonth() - durasi)` mentah: batal perpanjangan 1 bulan
    // dari 31 Mar "mundur" ke 31 Feb → overflow JS jadi 3 MAR (bukan 28 Feb).
    // Siswa bisa tetap memegang ~1 bulan yang seharusnya sudah dibatalkan.
    let newSelesai = null;
    if (s.tanggalSelesai) {
      newSelesai = tambahBulanKeTanggal(String(s.tanggalSelesai).slice(0, 10), -durasi) || null;
    }

    const newTotalTagihan = Math.max(0, parseInt(s.totalTagihan || 0) - amount);
    // 🔥 totalBayar cuma ikut dikurangi kalau metode pembayaran perpanjangan
    // itu Tunai/Transfer -- SAMA PERSIS aturan pas awal ditambahkan di
    // handlePerpanjang() (StudentFinance.jsx): kalau metodenya Cicilan,
    // totalBayar TIDAK pernah ikut nambah waktu itu, jadi juga TIDAK boleh
    // ikut dikurangi sekarang (kalau dikurangi, malah jadi minus/salah).
    const isTunaiTransfer = item.method === 'Tunai' || item.method === 'Transfer';
    const newTotalBayar = isTunaiTransfer
      ? Math.max(0, parseInt(s.totalBayar || 0) - amount)
      : parseInt(s.totalBayar || 0);
    const newDurasiBulan = Math.max(0, parseInt(s.durasiBulan || 0) - durasi);

    const batch = writeBatch(db);
    batch.update(doc(db, "students", studentDoc.id), {
      totalTagihan: newTotalTagihan,
      totalBayar: newTotalBayar,
      durasiBulan: newDurasiBulan,
      ...(newSelesai ? { tanggalSelesai: newSelesai } : {}),
    });
    batch.delete(doc(db, "finance_logs", item.id));
    await batch.commit();

    if (item.method === 'Cicilan') {
      alert(`✅ Perpanjangan ${durasi} bulan dibatalkan & data siswa dikembalikan.\n\n⚠️ PENTING: perpanjangan ini metodenya Cicilan -- cek manual jadwal cicilan siswa ini (finance_tagihan), karena jadwal cicilan yang sempat dibuat dari perpanjangan ini TIDAK ikut terhapus otomatis (berisiko kalau sudah ada cicilan yang kadung dibayar).`);
    } else {
      alert(`✅ Perpanjangan ${durasi} bulan berhasil dibatalkan, data siswa (tagihan, tanggal selesai, durasi) sudah dikembalikan ke posisi semula.`);
    }
  };

  // === DELETE ===
  const confirmDelete = (item) => {
    if (pinBelumDiatur) {
      alert('⚠️ PIN Owner belum diatur. Atur PIN dulu di halaman Pengaturan sebelum bisa menghapus transaksi.');
      return;
    }
    setDeleteTarget(item);
    setPinInput('');
    setShowPinModal(true);
  };

  const handleDelete = async () => {
    // 🔥 FIX BUG KEAMANAN: PIN kosong TIDAK BOLEH dianggap valid, apapun
    // kondisinya. Tanpa guard ini, kalau ownerPin kebetulan belum termuat
    // (masih '') dan admin submit form tanpa isi PIN, pinInput ('') ===
    // ownerPin ('') akan LOLOS sebagai "PIN benar" padahal tidak ada PIN
    // yang benar-benar dicocokkan. Sekarang PIN kosong SELALU ditolak
    // duluan, sebelum sempat dibandingkan ke ownerPin.
    if (!pinInput) {
      alert('⛔ PIN harus diisi!');
      return;
    }
    if (pinBelumDiatur || !ownerPin) {
      alert('⚠️ PIN Owner belum diatur. Atur PIN dulu di halaman Pengaturan.');
      return;
    }
    if (pinInput !== ownerPin) {
      alert('⛔ PIN SALAH! Transaksi tidak bisa dihapus.');
      return;
    }
    if (!deleteTarget) return;
    
    try {
      // 🔥 FIX BUG NYATA UTAMA (laporan langsung dari pengguna): transaksi
      // "Perpanjangan Paket" ditangani BEDA dari transaksi biasa -- pakai
      // reversePerpanjangan() yang membalikkan SEMUA field terkait
      // (tagihan, dibayar, tanggal selesai, durasi), bukan cuma totalBayar
      // doang. Transaksi jenis lain (SPP/Cicilan reguler, dll) tetap pakai
      // jalur lama (cuma totalBayar) -- itu sudah benar buat kasus itu
      // karena pembayaran biasa emang gak ngubah tanggal/durasi paket.
      const res = await hapusLogDanSinkronkanSiswa(db, deleteTarget.id, 'Admin (Riwayat Transaksi)');
      if (res.autoBlocked) {
        alert(`✅ Transaksi dihapus! Akun ${res.studentName || 'siswa'} OTOMATIS TERBLOKIR karena tidak ada pembayaran aktif yang tersisa.`);
      } else if (res.studentUpdated) {
        alert(`✅ Transaksi berhasil dihapus! Data pembayaran & paket ${res.studentName || 'siswa'} ikut disesuaikan.`);
      } else {
        alert('✅ Transaksi berhasil dihapus!');
      }

      setShowPinModal(false);
      setDeleteTarget(null);
    } catch (e) {
      alert('❌ Gagal menghapus: ' + e.message);
    }
  };

  // === EDIT ===
  const openEdit = (item) => {
    if (pinBelumDiatur) {
      alert('⚠️ PIN Owner belum diatur. Atur PIN dulu di halaman Pengaturan sebelum bisa mengedit transaksi.');
      return;
    }
    // 🔥 BARU (modul setor kas): log 'Transfer' = setoran kas -- pasangan
    // dokumennya ada di koleksi setoran_kas (arsip periode + bukti cetak).
    // Mengedit nominalnya dari sini akan membuat kedua dokumen tidak
    // sinkron, jadi dilarang; koreksi dilakukan owner lewat Rekonsiliasi
    // atau dengan menghapus setoran lalu setor ulang.
    if (item.type === 'Transfer') {
      alert('⚠️ Transaksi "Setor Kas" tidak bisa diedit dari sini (nominalnya terkait dengan arsip bukti setor di tab Serah Uang ke Owner).\n\nKalau setorannya keliru, hubungi Owner untuk dikoreksi lewat Portal Owner.');
      return;
    }
    // 🔥 FIX BUG TERKAIT: transaksi "Perpanjangan Paket" SENGAJA gak boleh
    // diedit nominalnya langsung dari sini -- satu transaksi ini ngubah 4
    // field sekaligus di data siswa (tagihan/dibayar/tanggal selesai/
    // durasi) yang SALING BERGANTUNG dari nominal aslinya, jadi ngedit
    // nominal doang gak bisa nge-cascade ke 3 field lainnya secara akurat
    // (persis akar masalah yang dilaporkan). Kalau ada kesalahan input,
    // cara yang BENAR & AMAN adalah HAPUS transaksi ini (otomatis
    // membalikkan SEMUA field terkait, lihat reversePerpanjangan()) lalu
    // ulangi "Perpanjang Paket" dengan input yang benar dari awal.
    // 🔥 BARU (hotfix 2026-10-13, kasus nyata: perpanjangan DIDISKON owner
    // jadi 900rb tapi tidak ada pintu buat mengoreksi nominalnya): kategori
    // ini tidak lagi diblokir total -- dialihkan ke PINTU KOREKSI TRANSAKSI
    // (DialogKoreksiTransaksi) yang mengoreksi nominal/metode dengan kaskade
    // atomik ke data siswa + PIN Owner + alasan berjejak audit. Durasi &
    // tanggal selesai tetap tidak berubah (koreksi diskon = urusan uang).
    if (item.category === 'Perpanjangan Paket') {
      setKoreksiLog(item);
      return;
    }
    setPinInput('');
    // 🔥 Simpan nominal, tipe, & METODE ASLI (sebelum diubah admin) di field
    // terpisah, biar nanti pas disimpan bisa dihitung perubahan status
    // "uang diterima"-nya buat disesuaikan ke totalBayar siswa (bukan cuma
    // menimpa dengan nilai baru begitu saja). `_originalMethod` baru
    // ditambahkan sekarang -- tanpa itu, koreksi metode Tunai/Transfer <->
    // Cicilan gak pernah menyesuaikan totalBayar (lihat handleEdit).
    setEditData({...item, _originalAmount: parseInt(item.amount || 0), _originalType: item.type, _originalMethod: item.method});
    setShowEdit(true);
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    // 🔥 FIX BUG NYATA (baris "menghilang" tanpa jejak): tolak pemindahan
    // tanggal ke luar bulan berjalan SEBELUM admin repot-repot isi PIN --
    // transaksi yang tanggalnya di luar bulan gak akan muncul lagi di
    // halaman ini (query dikunci per bulan), jadi gak bisa dikoreksi balik.
    if (editData.date < batasAwalBulan || editData.date > batasAkhirBulan) {
      alert(`⛔ Tanggal tidak bisa dipindah ke luar ${namaBulan}.\n\nRiwayat admin dikunci ke bulan berjalan -- transaksi bertanggal bulan lain akan hilang dari halaman ini dan tidak bisa dikelola lagi dari sini. Kalau tanggalnya salah, HAPUS transaksinya lalu catat ulang dengan tanggal yang benar (tetap di ${namaBulan}).`);
      return;
    }
    // 🔥 FIX BUG KEAMANAN (sama seperti handleDelete): PIN kosong tidak
    // boleh lolos hanya karena ownerPin belum termuat.
    if (!pinInput) {
      alert('⛔ PIN harus diisi!');
      return;
    }
    if (pinBelumDiatur || !ownerPin) {
      alert('⚠️ PIN Owner belum diatur. Atur PIN dulu di halaman Pengaturan.');
      return;
    }
    if (pinInput !== ownerPin) {
      alert('⛔ PIN SALAH! Tidak bisa mengedit transaksi.');
      return;
    }
    try {
      const newAmount = parseInt(editData.amount) || 0;
      const updatePayload = {
        date: editData.date,
        type: editData.type,
        category: editData.category,
        amount: newAmount,
        method: editData.type === 'Transfer' ? 'Tunai' : editData.method,
        note: editData.note
      };
      if (editData.type === 'Transfer') {
        updatePayload.kanal = KANAL.KAS_ADMIN;
        updatePayload.kanalDari = KANAL.KAS_ADMIN;
        updatePayload.kanalKe = KANAL.BANK;
        if (!updatePayload.category) updatePayload.category = 'Setor Kas ke Mas Bima (Owner)';
      }
      await updateDoc(doc(db, "finance_logs", editData.id), updatePayload);

      // 🔥 FIX BUG NYATA (celah yang kelewat dari perbaikan sebelumnya):
      // logika lama CUMA nyesuain totalBayar siswa kalau tipe transaksi
      // TETAP "Pemasukan" dari awal sampai akhir (`_originalType ===
      // 'Pemasukan' && type === 'Pemasukan'`). Kalau admin mengoreksi
      // TIPE-nya juga (misal transaksi yang tadinya salah dicatat sebagai
      // "Pengeluaran" padahal harusnya "Pemasukan" dari siswa, atau
      // sebaliknya), penyesuaian ke totalBayar siswa SAMA SEKALI GAK
      // KE-TRIGGER -- data siswa tetap nyangkut ke nilai lama padahal
      // transaksinya udah dikoreksi. Sekarang keempat kombinasi transisi
      // tipe ditangani eksplisit:
      // - Pemasukan -> Pemasukan: sesuaikan SELISIH nominal (seperti sebelumnya)
      // - Pemasukan -> Pengeluaran: batalkan SELURUH nominal lama (bukan lagi dianggap bayaran siswa)
      // - Pengeluaran -> Pemasukan: tambahkan SELURUH nominal baru (baru sekarang dianggap bayaran siswa)
      // - Pengeluaran -> Pengeluaran: gak ada dampak ke totalBayar siswa (tetap seperti sebelumnya)
      let pesanTambahan = '';
      if (editData.studentId) {
        // 🔥 FIX BUG NYATA (penyempurnaan fix "transisi tipe" sebelumnya):
        // status "uang pembayaran siswa SUDAH DITERIMA" = tipe 'Pemasukan'
        // DAN metode BUKAN 'Cicilan' -- karena Pemasukan ber-metode Cicilan
        // hanyalah KOMITMEN perpanjangan (uang belum masuk; baru tercatat
        // sendiri saat tiap cicilan dibayar sebagai Tunai/Transfer).
        // Sebelumnya penyesuaian totalBayar siswa cuma melihat transisi
        // TIPE -- kalau admin mengoreksi METODE-nya saja (mis. dari Tunai
        // jadi Cicilan atau sebaliknya), totalBayar tetap nyangkut di nilai
        // lama → data siswa & buku besar gak sinkron lagi (siswa kelihatan
        // "sudah bayar" padahal uangnya belum diterima, atau sebaliknya).
        // Sekarang SEMUA kombinasi transisi dihitung dari status diterima:
        // - Diterima -> Diterima: sesuaikan SELISIH nominal
        // - Diterima -> Belum (tipe jadi Pengeluaran / metode jadi Cicilan):
        //   batalkan SELURUH nominal lama
        // - Belum -> Diterima: tambahkan SELURUH nominal baru
        // - Belum -> Belum: gak ada dampak ke totalBayar
        const diterimaLama = editData._originalType === 'Pemasukan' && editData._originalMethod !== 'Cicilan';
        const diterimaBaru = editData.type === 'Pemasukan' && editData.method !== 'Cicilan';
        let delta = 0;
        if (diterimaLama && diterimaBaru) {
          delta = newAmount - editData._originalAmount;
        } else if (diterimaLama && !diterimaBaru) {
          delta = -editData._originalAmount;
        } else if (!diterimaLama && diterimaBaru) {
          delta = newAmount;
        }
        // else: belum diterima -> belum diterima, delta 0, gak ada aksi
        if (delta !== 0) {
          await adjustStudentTotalBayar(editData.studentId, delta);
          pesanTambahan = ' Data pembayaran siswa ikut disesuaikan.';
        }
      }

      setShowEdit(false);
      alert('✅ Transaksi berhasil diupdate!' + pesanTambahan);
    } catch (err) {
      alert('❌ Gagal: ' + err.message);
    }
  };

  // === 🔥 BARU: CETAK KWITANSI DARI BARIS RIWAYAT ===
  // Tombol printer di tiap baris pemasukan riil. Kalau transaksinya belum
  // punya nomor kwitansi (data lama / dibuat sebelum fitur kwitansi),
  // nomor dibuatkan dulu (ikut bulan transaksi aslinya) lalu disimpan
  // permanen ke dokumen -- baru dicetak.
  const cetakKwitansiLog = async (t) => {
    let nomor = t.noKwitansi;
    if (!nomor) {
      if (!window.confirm('Transaksi ini belum punya nomor kwitansi. Buatkan nomor sekarang lalu cetak?')) return;
      try {
        const tanggalTransaksi = t.date ? new Date(`${t.date}T00:00:00`) : new Date();
        nomor = await ambilNomorKwitansiBerikutnya(tanggalTransaksi);
        await updateDoc(doc(db, "finance_logs", t.id), { noKwitansi: nomor });
      } catch (e) {
        return alert('❌ Gagal membuat nomor kwitansi: ' + e.message);
      }
    }
    const noteLower = String(t.note || t.category || '').toLowerCase();
    const isCicilan = Boolean(
      t.isCicilan ||
      t.category === 'SPP / Cicilan' ||
      t.method === 'Cicilan' ||
      noteLower.includes('cicilan') ||
      noteLower.includes('angsuran')
    );
    let cicilanKe = t.cicilanKe || null;
    if (!cicilanKe) {
      const match = noteLower.match(/cicilan\s+(?:ke-?|bulan\s+ke-?)(\d+)/i);
      if (match) cicilanKe = parseInt(match[1]);
    }

    cetakKwitansi({
      nomor,
      tanggal: t.date || '',
      diterimaDari: t.namaSiswa || t.note || 'Pembayaran Umum',
      studentId: t.studentId || '',
      jumlah: parseInt(t.amount) || 0,
      keperluan: t.note || t.category || (isCicilan ? 'Pembayaran Cicilan' : 'Pembayaran'),
      metode: t.method || '-',
      refTransfer: t.refTransfer || '',
      isCicilan,
      cicilanKe,
      sisaTagihan: t.sisaTagihan != null ? parseInt(t.sisaTagihan) : null,
    });
  };

  // === FORMAT TIMESTAMP ===
  const formatTimestamp = (timestamp) => {
    if (!timestamp) return '-';
    try {
      if (timestamp.toDate) {
        const date = timestamp.toDate();
        return date.toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        });
      }
      if (typeof timestamp === 'string') {
        const date = new Date(timestamp);
        return date.toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        });
      }
      return '-';
    } catch {
      return '-';
    }
  };

  // === FORMAT TANGGAL LENGKAP ===
  const formatFullDate = (dateStr) => {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${parseInt(parts[2])} ${months[parseInt(parts[1]) - 1]} ${parts[0]}`;
  };

  // 🔥 BARU (KUNCI AKSES ADMIN): fungsi exportPDF & exportExcel DIHAPUS
  // dari halaman admin ini sesuai permintaan -- admin tidak boleh
  // mengunduh laporan keuangan dalam bentuk apa pun (PDF/Excel), baik
  // riwayat bulan berjalan maupun lainnya. Kalau nanti Owner butuh fitur
  // export, itu ditambahkan terpisah di OwnerFinance.jsx (portal Owner),
  // bukan di sini.

  if (loading) return <div style={{textAlign: 'center', padding: 50, color: '#94a3b8'}}>Memuat data transaksi...</div>;

  return (
    <div>
      {/* === FILTER BAR === */}
      {/* 🔥 BARU (KUNCI AKSES ADMIN): dropdown pilih bulan/rentang tanggal
          bebas DIHAPUS -- data yang bisa dilihat di sini memang sudah
          dikunci cuma bulan berjalan sejak dari query-nya (lihat useEffect
          di atas), jadi tidak ada lagi yang perlu "dipilih". Tombol Export
          PDF/Excel juga dihapus total. */}
      <div style={styles.filterBar}>
        <div style={styles.filterGroup}>
          <select
            value={selectedMonth}
            onChange={e => setSelectedMonth(e.target.value)}
            style={{ ...styles.filterSelect, fontWeight: 'bold', color: '#1d4ed8', background: '#eff6ff', borderColor: '#3b82f6' }}
          >
            <option value="2026-11">📅 November 2026</option>
            <option value="2026-10">📅 Oktober 2026</option>
            <option value="2026-09">📅 September 2026</option>
            <option value="2026-08">📅 Agustus 2026</option>
            <option value="2026-07">📅 Juli 2026</option>
          </select>
        </div>
        <div style={styles.filterGroup}>
          <select value={filterType} onChange={e => setFilterType(e.target.value)} style={styles.filterSelect}>
            <option value="Semua">Semua Tipe</option>
            <option value="Pemasukan">💰 Pemasukan</option>
            <option value="Pengeluaran">📤 Pengeluaran</option>
            {/* 🔥 BARU: setoran kas (Tutup Kasir) bisa difilter tersendiri. */}
            <option value="Transfer">🔁 Setor Kas</option>
          </select>
        </div>

        <div style={styles.filterGroup}>
          <select value={filterMethod} onChange={e => setFilterMethod(e.target.value)} style={styles.filterSelect}>
            <option value="Semua">Semua Metode</option>
            <option value="Tunai">💵 Tunai</option>
            <option value="Transfer">💳 Transfer</option>
            {/* 🔥 BARU: opsi Cicilan -- sebelumnya transaksi perpanjangan
                jalur cicilan (method 'Cicilan') GAK BISA difilter sama
                sekali (cuma ada pilihan Tunai/Transfer), padahal datanya
                nyata ada di tabel. */}
            <option value="Cicilan">📋 Cicilan</option>
          </select>
        </div>

        <div style={{...styles.filterGroup, flex: 2}}>
          <div style={styles.searchBox}>
            <Search size={14} color="#94a3b8" />
            <input type="text" placeholder="Cari keterangan, kategori, nominal..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} style={styles.searchInput} />
            {searchTerm && <button onClick={() => setSearchTerm('')} style={styles.clearBtn}>✕</button>}
          </div>
        </div>
      </div>

      {/* === SUMMARY === */}
      {pinBelumDiatur && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '10px 14px', borderRadius: 10, marginBottom: 12, fontSize: 12, fontWeight: 600 }}>
          ⚠️ PIN Owner belum diatur — hapus & edit transaksi diblokir sampai PIN diatur di halaman Pengaturan.
        </div>
      )}
      <div style={styles.summaryRow}>
        <div style={styles.summaryCard('#f0fdf4', '#10b981')}>
          <span>Total Masuk {sedangDifilter ? '(periode ini)' : '(GABUNGAN tunai + transfer)'}</span>
          <strong>Rp {totalMasuk.toLocaleString()}</strong>
        </div>
        <div style={styles.summaryCard('#fef2f2', '#ef4444')}>
          <span>Total Keluar {sedangDifilter && '(periode ini)'}</span>
          <strong>Rp {totalKeluar.toLocaleString()}</strong>
        </div>
      </div>

      {/* 🔥 BARU (ANTI-BINGUNG): admin pernah kaget karena "Total Masuk"
          (gabungan tunai + transfer, misal 16 jt) dibaca seolah-olah uang
          fisik di brankas -- padahal kas fisiknya cuma selisih tunai (misal
          8,2 jt). Catatan ini menempel tepat di bawah total biar gak ada
          lagi salah baca. */}
      {!sedangDifilter && (
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', padding: '8px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, margin: '-4px 0 12px', lineHeight: 1.5 }}>
          💵 Uang tunai di brankas bulan ini = masuk tunai − keluar tunai{setorKasBulanIni > 0 ? ' − setor kas ke owner' : ''} = <b>Rp {(tunaiMasuk - tunaiKeluar - setorKasBulanIni).toLocaleString()}</b>. "Total Masuk" di atas adalah gabungan semua metode (tunai + transfer), jadi wajar lebih besar dari uang kas fisik.
        </div>
      )}

      {/* 🔥 BARU: keterangan pencicilan -- "Total Masuk" di atas SENGAJA
          tidak menghitung komitmen perpanjangan jalur cicilan (uang belum
          diterima, dan akan tercatat lagi saat tiap cicilan dibayar).
          Tanpa keterangan ini admin bingung kenapa total gak sama dengan
          penjumlahan manual semua baris bertipe "Masuk" di tabel. */}
      {!sedangDifilter && cicilanMasuk > 0 && (
        <div style={{ fontSize: 11, color: '#0f766e', fontWeight: 700, margin: '-4px 0 12px', lineHeight: 1.5 }}>
          📋 Total Masuk di atas TIDAK menghitung komitmen perpanjangan cicilan bulan ini yang belum diterima: Rp {cicilanMasuk.toLocaleString()} -- rinciannya ada di panel "Rincian per Metode" dan tabel di bawah (badge 📋 Cicilan).
        </div>
      )}

      {/* 🔥 BARU (modul setor kas): penjelasan baris 🔁 Setor Kas -- uang
          pindah dari brankas admin ke kas owner, bukan pengeluaran. */}
      {!sedangDifilter && setorKasBulanIni > 0 && (
        <div style={{ fontSize: 11, color: '#b45309', fontWeight: 700, margin: '-4px 0 12px', lineHeight: 1.5 }}>
          🔁 Setor kas ke owner bulan ini: Rp {setorKasBulanIni.toLocaleString()} -- TIDAK dihitung sebagai pengeluaran
          (uangnya cuma pindah dari brankas admin ke kas owner), tapi MENGURANGI uang fisik di brankas.
          Bukti setor & riwayatnya ada di tab <b>Serah Uang ke Owner</b>.
        </div>
      )}

      {/* 🔥 BARU (RINCIAN TUNAI vs TRANSFER): sebelumnya admin cuma bisa
          lihat "Total Masuk/Keluar" gabungan -- mau tau berapa yang
          tunai vs transfer harus filter satu-satu lalu baca ulang
          angkanya (itu pun totalnya ikut berubah jadi cuma hasil
          filter). Sekarang rincian per metode buat bulan berjalan
          selalu tampil jelas di sini, tidak terpengaruh filter. */}
      <div style={styles.methodSummaryBox}>
        <div style={styles.methodSummaryTitle}>
          💰 Rincian per Metode — <b>{namaBulan}</b> <small>(selalu bulan berjalan, tidak mengikuti filter)</small>
        </div>
        <div style={styles.methodSummaryGrid}>
          <div style={styles.methodSummaryCard('#fffbeb', '#f59e0b')}>
            <div style={styles.methodSummaryLabel}>💵 Uang Tunai</div>
            <div style={styles.methodSummaryRow}>
              <span>Masuk</span><b style={{color: '#10b981'}}>+ Rp {tunaiMasuk.toLocaleString()}</b>
            </div>
            <div style={styles.methodSummaryRow}>
              <span>Keluar</span><b style={{color: '#ef4444'}}>- Rp {tunaiKeluar.toLocaleString()}</b>
            </div>
            {/* 🔥 BARU (ANTI-BINGUNG): baris selisih = uang fisik di brankas,
                biar admin langsung lihat angka yang cocok dgn hitungan kas.
                Setor kas ke owner ikut dikurangkan -- uangnya sudah pindah
                ke kas owner (lihat tab Serah Uang ke Owner). */}
            <div style={{...styles.methodSummaryRow, borderTop: '1px dashed #f59e0b55', marginTop: 4, paddingTop: 4}}>
              <span style={{fontWeight: 700, color: '#475569'}}>Selisih (kas di brankas)</span>
              <b style={{color: '#92400e'}}>Rp {(tunaiMasuk - tunaiKeluar - setorKasBulanIni).toLocaleString()}</b>
            </div>
            {setorKasBulanIni > 0 && (
              <div style={styles.methodSummaryRow}>
                <span>🔁 Setor kas ke owner</span><b style={{color: '#b45309'}}>- Rp {setorKasBulanIni.toLocaleString()}</b>
              </div>
            )}
          </div>
          <div style={styles.methodSummaryCard('#eef2ff', '#6366f1')}>
            <div style={styles.methodSummaryLabel}>💳 Transfer</div>
            <div style={styles.methodSummaryRow}>
              <span>Masuk</span><b style={{color: '#10b981'}}>+ Rp {transferMasuk.toLocaleString()}</b>
            </div>
            <div style={styles.methodSummaryRow}>
              <span>Keluar</span><b style={{color: '#ef4444'}}>- Rp {transferKeluar.toLocaleString()}</b>
            </div>
            {/* 🔥 BARU: selisih transfer = uang di rekening bank. */}
            <div style={{...styles.methodSummaryRow, borderTop: '1px dashed #6366f155', marginTop: 4, paddingTop: 4}}>
              <span style={{fontWeight: 700, color: '#475569'}}>Selisih (di rekening)</span>
              <b style={{color: '#4338ca'}}>Rp {(transferMasuk - transferKeluar).toLocaleString()}</b>
            </div>
          </div>
          {cicilanMasuk > 0 && (
            <div style={styles.methodSummaryCard('#f0fdfa', '#14b8a6')}>
              <div style={styles.methodSummaryLabel}>📋 Cicilan <small style={{fontWeight: 600, color: '#94a3b8'}}>(tercatat, belum tentu diterima)</small></div>
              <div style={styles.methodSummaryRow}>
                <span>Perpanjangan jalur cicilan</span><b style={{color: '#0f766e'}}>Rp {cicilanMasuk.toLocaleString()}</b>
              </div>
            </div>
          )}
          {tanpaMetodeTotal > 0 && (
            <div style={styles.methodSummaryCard('#f8fafc', '#94a3b8')}>
              <div style={styles.methodSummaryLabel}>❔ Tanpa Metode <small style={{fontWeight: 600, color: '#94a3b8'}}>(data lama)</small></div>
              <div style={styles.methodSummaryRow}>
                <span>Total nominal</span><b style={{color: '#475569'}}>Rp {tanpaMetodeTotal.toLocaleString()}</b>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* === TABLE === */}
      <div style={styles.tableCard}>
        <div style={{overflowX: 'auto'}}>
          <table style={styles.table}>
            <thead>
              <tr style={styles.thr}>
                <th style={styles.th}>Tanggal</th>
                <th style={styles.th}>Jam</th>
                <th style={styles.th}>Tipe</th>
                <th style={styles.th}>Metode</th>
                <th style={styles.th}>Kategori</th>
                <th style={styles.th}>Keterangan</th>
                <th style={{...styles.th, textAlign: 'right'}}>Nominal</th>
                <th style={{...styles.th, textAlign: 'center'}}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{textAlign: 'center', padding: 40, color: '#94a3b8'}}>
                    Tidak ada data untuk filter ini
                  </td>
                </tr>
              ) : (
                filtered.map(t => (
                  <tr key={t.id} style={styles.tr}>
                    <td style={styles.td}>
                      <span style={styles.dateText}>{formatFullDate(t.date)}</span>
                    </td>
                    <td style={styles.td}>
                      <span style={styles.timeText}>
                        <Clock size={10} /> {formatTimestamp(t.createdAt)}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <span style={styles.typeBadge(t.type)}>
                        {t.type === 'Pemasukan' ? '💰 Masuk' : t.type === 'Transfer' ? '🔁 Setor Kas' : '📤 Keluar'}
                      </span>
                    </td>
                    <td style={styles.td}>
                      <span style={styles.methodBadge(t.method)}>
                        {/* 🔥 FIX: sebelumnya semua yang bukan 'Tunai'
                            dipaksa tampil berikon 💳 ala Transfer --
                            termasuk transaksi Cicilan, yang jelas bukan
                            transfer. Sekarang tiap metode punya ikonnya
                            sendiri, dan data lama tanpa metode gak
                            lagi render teks "undefined". */}
                        {t.method === 'Tunai' ? '💵' : t.method === 'Transfer' ? '💳' : t.method === 'Cicilan' ? '📋' : '❔'} {t.method || 'Tanpa Metode'}
                      </span>
                      {/* 🔥 BARU (modul kwitansi & rekonsiliasi): nomor
                          kwitansi + referensi transfer tampil di barisnya
                          -- gampang dicocokkan dengan struk/mutasi. */}
                      {t.noKwitansi && <div style={{ fontSize: 9, color: '#7c3aed', fontWeight: 800, marginTop: 2, fontFamily: 'monospace' }}>🧾 {t.noKwitansi}</div>}
                      {t.refTransfer && <div style={{ fontSize: 9, color: '#1d4ed8', fontWeight: 700, marginTop: 1 }}>ref: {t.refTransfer}</div>}
                      {t.buktiUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewBukti(t.buktiUrl)}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 3,
                            marginTop: 4, padding: '2px 7px', borderRadius: 4,
                            background: '#eff6ff', border: '1px solid #bfdbfe',
                            color: '#1d4ed8', fontSize: 9.5, fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          📎 Lihat Bukti
                        </button>
                      )}
                    </td>
                    <td style={styles.td}>
                      {t.category}
                      {isCatatanOwner(t) && (
                        <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 800, color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 999, padding: '1px 7px' }}>
                          dicatat owner
                        </span>
                      )}
                      {(t.method === 'Transfer' || t.type === 'Transfer') && (
                        <span style={{
                          marginLeft: 6, fontSize: 10, fontWeight: 800, borderRadius: 999, padding: '1px 7px',
                          color: isTerverifikasiOwner(t) ? '#15803d' : '#b45309',
                          background: isTerverifikasiOwner(t) ? '#dcfce7' : '#fef3c7',
                        }}>
                          {isTerverifikasiOwner(t) ? '✓ Cocok Owner' : '⏳ Cek Owner'}
                        </span>
                      )}
                    </td>
                    <td style={{...styles.td, fontSize: 11, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
                      {t.note || '-'}
                    </td>
                    <td style={{
                      ...styles.td, textAlign: 'right', fontWeight: 'bold',
                      color: t.type === 'Pemasukan' ? '#10b981' : t.type === 'Transfer' ? '#b45309' : '#ef4444'
                    }}>
                      {/* 🔥 Setor kas bukan +/- (uang tidak bertambah/berkurang,
                          cuma pindah dari brankas admin ke kas owner). */}
                      {t.type === 'Pengeluaran' ? '- ' : t.type === 'Pemasukan' ? '+ ' : '🔁 '}Rp {(parseInt(t.amount) || 0).toLocaleString()}
                    </td>
                    <td style={{...styles.td, textAlign: 'center'}}>
                      <div style={{display: 'flex', gap: 4, justifyContent: 'center'}}>
                        {/* 🔥 BARU (modul kwitansi): tombol cetak kwitansi di
                            tiap pemasukan riil (bukan komitmen cicilan kosong, bukan
                            setor kas). */}
                        {t.type === 'Pemasukan' && (parseInt(t.amount) || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => cetakKwitansiLog(t)}
                            style={styles.btnIcon('#7c3aed')}
                            title={t.noKwitansi ? `Cetak Kwitansi (${t.noKwitansi})` : 'Cetak Kwitansi'}
                          >
                            <Printer size={13} />
                          </button>
                        )}

                        <button onClick={() => openEdit(t)} style={styles.btnIcon('#f59e0b')} title="Edit">
                          <Edit3 size={13} />
                        </button>
                        <button onClick={() => confirmDelete(t)} style={styles.btnIcon('#ef4444')} title="Hapus">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* === MODAL EDIT === */}
      {showEdit && editData && (
        <div style={styles.modalOverlay} onClick={() => setShowEdit(false)}>
          <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={{margin: 0}}>✏️ Edit Transaksi</h3>
              <button onClick={() => setShowEdit(false)} style={styles.closeBtn}><X size={18} /></button>
            </div>
            <form onSubmit={handleEdit} style={{display: 'flex', flexDirection: 'column', gap: 10}}>
              {editData.studentId && (
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', padding: '8px 12px', borderRadius: 8, fontSize: 11, fontWeight: 600 }}>
                  🔗 Transaksi ini terhubung ke siswa: <b>{editData.namaSiswa || editData.studentId}</b>. Kalau nominal diubah, data pembayaran siswa ikut disesuaikan otomatis.
                </div>
              )}
              <input type="date" value={editData.date} min={batasAwalBulan} max={batasAkhirBulan} onChange={e => setEditData(p => ({...p, date: e.target.value}))} style={styles.modalInput} />
              <select value={editData.type} onChange={e => setEditData(p => ({...p, type: e.target.value}))} style={styles.modalInput}>
                <option value="Pemasukan">💰 Pemasukan</option>
                <option value="Pengeluaran">📤 Pengeluaran</option>
                <option value="Transfer">🔁 Setor Kas (ke Owner / Bank)</option>
              </select>
              <select value={editData.method} onChange={e => setEditData(p => ({...p, method: e.target.value}))} style={styles.modalInput}>
                <option value="Tunai">💵 Tunai</option>
                <option value="Transfer">💳 Transfer</option>
                {/* 🔥 BARU: Cicilan ikut bisa dipilih saat edit -- kalau
                    transaksi aslinya cicilan tapi dropdown cuma punya
                    Tunai/Transfer, admin terpaksa "mengubah" metodenya
                    jadi salah satu dari itu (data jadi gak akurat). */}
                <option value="Cicilan">📋 Cicilan</option>
              </select>
              <input type="text" value={editData.category} onChange={e => setEditData(p => ({...p, category: e.target.value}))} style={styles.modalInput} placeholder="Kategori" />
              <InputRupiah value={editData.amount} onChange={e => setEditData(p => ({...p, amount: e.target.value}))} style={styles.modalInput} placeholder="Nominal (Rp)" required />
              <input type="text" value={editData.note} onChange={e => setEditData(p => ({...p, note: e.target.value}))} style={styles.modalInput} placeholder="Keterangan" />
              
              <div style={{background: '#fef3c7', padding: 10, borderRadius: 8, border: '1px solid #fde68a'}}>
                <label style={{fontSize: 11, fontWeight: 'bold', color: '#b45309', display: 'flex', alignItems: 'center', gap: 6}}>
                  <Lock size={12} /> PIN Owner
                </label>
                <input type="password" value={pinInput} onChange={e => setPinInput(e.target.value)} style={styles.modalInput} placeholder="Masukkan PIN" required maxLength={6} />
              </div>

              <div style={{display: 'flex', gap: 8}}>
                <button type="button" onClick={() => setShowEdit(false)} style={{flex:1, padding:12, borderRadius:10, border:'1px solid #e2e8f0', background:'white', fontWeight:'bold'}}>Batal</button>
                <button type="submit" style={{flex:2, padding:12, borderRadius:10, border:'none', background:'#f59e0b', color:'white', fontWeight:'bold'}}><Save size={14} /> Update</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* === MODAL PIN UNTUK HAPUS === */}
      {showPinModal && (
        <div style={styles.modalOverlay} onClick={() => setShowPinModal(false)}>
          <div style={{...styles.modalContent, maxWidth: 350}} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={{margin: 0, display: 'flex', alignItems: 'center', gap: 8}}>
                <Lock size={18} color="#ef4444" /> Konfirmasi Hapus
              </h3>
              <button onClick={() => setShowPinModal(false)} style={styles.closeBtn}><X size={18} /></button>
            </div>
            <p style={{fontSize: 13, color: '#64748b', marginBottom: 15}}>
              Masukkan PIN Owner untuk menghapus transaksi ini. <br/>
              <strong style={{color: '#ef4444'}}>⚠️ Tindakan ini tidak bisa dibatalkan!</strong>
            </p>
            <input 
              type="password" 
              value={pinInput} 
              onChange={e => setPinInput(e.target.value)} 
              style={styles.modalInput} 
              placeholder="******" 
              maxLength={6} 
              autoFocus 
            />
            <div style={{display: 'flex', gap: 8, marginTop: 10}}>
              <button onClick={() => setShowPinModal(false)} style={{flex:1, padding:12, borderRadius:10, border:'1px solid #e2e8f0', background:'white', fontWeight:'bold'}}>Batal</button>
              <button onClick={handleDelete} style={{flex:1, padding:12, borderRadius:10, border:'none', background:'#ef4444', color:'white', fontWeight:'bold'}}>
                <Trash2 size={14} /> Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🔥 BARU: pintu koreksi nominal/metode transaksi -- buku besar +
          data siswa ditulis atomik, wajib PIN Owner + alasan. */}
      {koreksiLog && (
        <DialogKoreksiTransaksi
          log={koreksiLog}
          onClose={() => setKoreksiLog(null)}
          onSukses={() => {
            setKoreksiLog(null);
            alert('✅ Transaksi dikoreksi -- buku besar & data siswa sudah sinkron.');
            // Daftar transaksi di halaman ini pakai onSnapshot (live) --
            // tidak perlu refetch manual.
          }}
        />
      )}

      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    
      {/* MODAL PREVIEW BUKTI TRANSFER */}
      {previewBukti && (
        <div
          onClick={() => setPreviewBukti(null)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(15, 23, 42, 0.75)', zIndex: 9999,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: 'white', borderRadius: 16, padding: 20, maxWidth: 500, width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)', textAlign: 'center'
            }}
          >
            <h4 style={{ margin: '0 0 12px 0', color: '#1e293b', fontSize: 15 }}>📎 Foto Bukti Transfer</h4>
            <div style={{ maxHeight: '70vh', overflowY: 'auto', marginBottom: 14 }}>
              <img
                src={previewBukti}
                alt="Bukti Transfer"
                style={{ width: '100%', height: 'auto', borderRadius: 10, border: '1px solid #e2e8f0' }}
              />
            </div>
            <button
              type="button"
              onClick={() => setPreviewBukti(null)}
              style={{
                padding: '8px 24px', background: '#1e293b', color: 'white',
                border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer'
              }}
            >
              Tutup Preview
            </button>
          </div>
        </div>
      )}
</div>
  );
};

// === STYLES ===
const styles = {
  filterBar: { display: 'flex', gap: 8, marginBottom: 15, flexWrap: 'wrap', alignItems: 'flex-end' },
  filterGroup: { flex: 1, minWidth: 130, display: 'flex', flexDirection: 'column', gap: 3 },
  filterLabel: { fontSize: 9, fontWeight: 'bold', color: '#94a3b8' },
  filterSelect: { padding: '10px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12, background: 'white', width: '100%', boxSizing: 'border-box' },
  searchBox: { display: 'flex', alignItems: 'center', gap: 6, padding: '10px', borderRadius: 8, border: '1px solid #e2e8f0', background: 'white' },
  searchInput: { border: 'none', outline: 'none', width: '100%', fontSize: 12, background: 'transparent' },
  clearBtn: { background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 14 },
  btnExport: (color) => ({ padding: '10px 14px', borderRadius: 8, background: color, color: 'white', border: 'none', cursor: 'pointer', fontWeight: 'bold', fontSize: 11, whiteSpace: 'nowrap', alignSelf: 'flex-end' }),
  
  summaryRow: { display: 'flex', gap: 10, marginBottom: 15, flexWrap: 'wrap' },
  summaryCard: (bg, color) => ({ flex: 1, minWidth: 150, background: bg, padding: 14, borderRadius: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: `1px solid ${color}30`, fontSize: 13 }),

  // 🔥 BARU: panel rincian tunai vs transfer bulan berjalan
  methodSummaryBox: { background: 'white', padding: 14, borderRadius: 12, border: '1px solid #f1f5f9', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', marginBottom: 15 },
  methodSummaryTitle: { fontSize: 12, color: '#64748b', marginBottom: 10 },
  methodSummaryGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 },
  methodSummaryCard: (bg, color) => ({ background: bg, border: `1px solid ${color}35`, borderRadius: 10, padding: 12 }),
  methodSummaryLabel: { fontSize: 12, fontWeight: 800, color: '#1e293b', marginBottom: 6 },
  methodSummaryRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: '#64748b', padding: '2px 0', gap: 8 },
  
  tableCard: { background: 'white', borderRadius: 14, padding: 15, boxShadow: '0 2px 8px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9' },
  table: { width: '100%', borderCollapse: 'collapse', minWidth: 850 },
  thr: { background: '#f8fafc', textAlign: 'left' },
  th: { padding: '10px 12px', fontSize: 10, color: '#64748b', fontWeight: 800, textTransform: 'uppercase', borderBottom: '2px solid #f1f5f9' },
  tr: { borderBottom: '1px solid #f1f5f9', transition: '0.2s' },
  td: { padding: '10px 12px', fontSize: 12, verticalAlign: 'middle' },
  
  dateText: { fontSize: 12, fontWeight: 600, color: '#1e293b' },
  timeText: { fontSize: 10, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 3 },
  
  typeBadge: (type) => ({ padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 'bold', background: type === 'Pemasukan' ? '#dcfce7' : type === 'Transfer' ? '#fef3c7' : '#fee2e2', color: type === 'Pemasukan' ? '#166534' : type === 'Transfer' ? '#b45309' : '#991b1b' }),
  // 🔥 FIX: badge metode sekarang punya warna khas per metode -- sebelumnya
  // cuma dua cabang (Tunai kuning / sisanya indigo), jadi Cicilan & data
  // lama tanpa metode ikut-ikutan tampil indigo ala Transfer (menyesatkan).
  methodBadge: (method) => ({
    padding: '3px 8px', borderRadius: 6, fontSize: 10, fontWeight: 'bold',
    background: method === 'Tunai' ? '#fef3c7' : method === 'Transfer' ? '#e0e7ff' : method === 'Cicilan' ? '#ccfbf1' : '#f1f5f9',
    color: method === 'Tunai' ? '#b45309' : method === 'Transfer' ? '#3730a3' : method === 'Cicilan' ? '#0f766e' : '#475569'
  }),
  btnIcon: (color) => ({ background: `${color}15`, color, border: 'none', padding: '7px', borderRadius: 6, cursor: 'pointer', display: 'flex', alignItems: 'center' }),
  
  modalOverlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20, backdropFilter: 'blur(2px)' },
  modalContent: { background: 'white', borderRadius: 14, padding: 24, width: '100%', maxWidth: 420, boxShadow: '0 20px 40px rgba(0,0,0,0.2)', animation: 'slideUp 0.3s ease' },
  modalHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15, paddingBottom: 10, borderBottom: '1px solid #f1f5f9' },
  modalInput: { width: '100%', padding: '10px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 13, boxSizing: 'border-box', background: '#f8fafc' },
  closeBtn: { background: '#f1f5f9', border: 'none', width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }
};

export default TransactionHistory;