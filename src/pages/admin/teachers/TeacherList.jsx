// src/pages/admin/teachers/TeacherList.jsx
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import SidebarAdmin from '../../../components/SidebarAdmin';
// 🔥 BARU (pembagian kewenangan): tombol uang hanya untuk Owner. Admin
// diarahkan ke halaman operasionalnya sendiri (Sesi & Validasi Guru),
// bukan dibiarkan menabrak rute yang menolak mereka.
import { isOwnerSession } from '../../../utils/roleAkses';
import { daftarMapelUntuk } from '../../../utils/kurikulumMerdeka';
import { kodeKurikulumDariNama, namaKurikulum, grupVarian } from '../../../utils/identitasMapel';
import { katalogMapelGemilang, kodeKanonikDariNamaLama, rencanaMigrasiMapel, transformGuruKeKodeKanonik, transformSiswaKeKodeKanonik, transformModulKeKodeKanonik, transformJadwalKeKodeKanonik, transformLaporanKeKodeKanonik, bangunPetaReferensi, petakanKodeYatim } from '../../../utils/katalogMapelGemilang';
import { catatAudit, KATEGORI } from '../../../utils/auditLog';
import { db, auth } from '../../../firebase';
import { collection, getDocs, deleteDoc, doc, updateDoc, addDoc, query, where, runTransaction, setDoc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { 
  createUserWithEmailAndPassword, 
  sendPasswordResetEmail 
} from "firebase/auth";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { storage } from '../../../firebase';
import { 
  Search, Plus, Edit3, Trash2, Users, Home, ChevronRight, 
  RefreshCw, BookOpen, DollarSign, Calendar, Briefcase, GraduationCap,
  X, Save, Upload, Phone, MapPin, Camera, Mail, Lock, Eye, EyeOff,
  Key, AlertCircle, CheckCircle, Copy, Hash, Tag, Link as LinkIcon,
  UserPlus, Shield, BadgeCheck, Sparkles, Database, Layers
, ClipboardCheck } from 'lucide-react';

// ============================================================
// 🔥 BARU: SATU GURU BISA NGAMPU LEBIH DARI 1 MATA PELAJARAN
// ============================================================
// Sebelumnya skema data guru cuma punya field TUNGGAL (mapel, mapelId,
// kodeMapel) -- artinya 1 guru = 1 mapel. Kalau kenyataannya guru itu
// ngajar 2-3 mapel, admin dulu terpaksa: (a) cuma pilih satu mapel dan
// mapel lainnya "hilang" dari data guru, atau (b) bikin akun guru
// duplikat buat tiap mapel -- dua-duanya bikin berantakan: siswa lihat
// badge mapel yang salah/kurang di halaman E-Learning "Per Guru", dan
// admin harus kelola beberapa akun buat 1 orang yang sama.
//
// Sekarang guru bisa pilih SEKALIGUS beberapa mapel lewat komponen
// MapelMultiSelect di bawah. Field baru yang jadi SUMBER UTAMA data:
//   - mapelIds: array id dokumen mapel, mis. ["mapelDocId1","mapelDocId2"]
//   - mapelDetails: array {id, namaMapel, kodeMapel} -- disimpan langsung
//     (didenormalisasi) di dokumen guru supaya halaman lain yang nampilin
//     daftar guru TIDAK perlu query tambahan per guru buat tau mapelnya.
// Field LAMA (mapel, kodeMapel, mapelId -- semuanya tunggal) TETAP diisi
// otomatis sebagai GABUNGAN semua mapel yang diampu (dipisah koma untuk
// mapel/kodeMapel, dan mapelId = mapel pertama). Ini supaya bagian lain
// sistem yang MASIH baca field tunggal itu (mis. halaman pembuatan modul
// materi yang belum di-update) tidak langsung error/rusak -- tinggal
// nanti dipindah bertahap ke mapelIds/mapelDetails.
const getTeacherMapelList = (t) => {
  if (t?.mapelDetails && t.mapelDetails.length > 0) return t.mapelDetails;
  // Fallback data lama: guru yang dibuat sebelum fitur ini ada cuma punya
  // field tunggal.
  if (t?.mapel) return [{ id: t.mapelId || '', namaMapel: t.mapel, kodeMapel: t.kodeMapel || '' }];
  return [];
};

const MapelMultiSelect = ({ mapelList, selectedIds, onChange }) => {
  const [open, setOpen] = useState(false);
  const toggle = (id) => {
    if (selectedIds.includes(id)) onChange(selectedIds.filter(x => x !== id));
    else onChange([...selectedIds, id]);
  };
  const selectedMapels = mapelList.filter(m => selectedIds.includes(m.id));

  return (
    <div style={{ position: 'relative' }}>
      <div
        onClick={() => setOpen(v => !v)}
        style={{
          minHeight: 42, padding: '8px 12px', borderRadius: 10, border: '1px solid #e2e8f0',
          background: 'white', cursor: 'pointer', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center'
        }}
      >
        {selectedMapels.length === 0 ? (
          <span style={{ color: '#94a3b8', fontSize: 13 }}>Pilih 1 atau lebih mata pelajaran...</span>
        ) : selectedMapels.map(m => (
          <span key={m.id} style={{ background: '#e0e7ff', color: '#3730a3', padding: '3px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
            {m.namaMapel}
            <X size={10} onClick={(e) => { e.stopPropagation(); toggle(m.id); }} style={{ cursor: 'pointer' }} />
          </span>
        ))}
      </div>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 10 }} />
          <div style={{
            position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4,
            background: 'white', border: '1px solid #e2e8f0', borderRadius: 10, maxHeight: 220,
            overflowY: 'auto', zIndex: 20, boxShadow: '0 10px 25px rgba(0,0,0,0.12)'
          }}>
            {mapelList.length === 0 ? (
              <p style={{ padding: 12, fontSize: 12, color: '#94a3b8', textAlign: 'center', margin: 0 }}>Belum ada mapel. Tambah dulu lewat tombol "Mapel".</p>
            ) : mapelList.map(m => {
              const checked = selectedIds.includes(m.id);
              return (
                <div
                  key={m.id}
                  onClick={() => toggle(m.id)}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                    padding: '8px 12px', cursor: 'pointer', fontSize: 13,
                    background: checked ? '#eff6ff' : 'white', borderBottom: '1px solid #f1f5f9'
                  }}
                >
                  <span>{m.namaMapel} <span style={{ fontSize: 10, color: '#94a3b8' }}>({m.kodeMapel})</span></span>
                  <input type="checkbox" checked={checked} onChange={() => {}} style={{ accentColor: '#3b82f6', width: 16, height: 16 }} />
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

const TeacherList = () => {
  const navigate = useNavigate();
  const [teachers, setTeachers] = useState([]);
  const [mapelList, setMapelList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [alertMsg, setAlertMsg] = useState(null);
  const [deleting, setDeleting] = useState(null);

  // State untuk lihat password
  const [showPasswordId, setShowPasswordId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // ADD MODAL
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    nama: '', 
    mapelIds: [], // 🔥 array, bukan string tunggal lagi
    nohp: '', 
    alamat: '',
    email: '', 
    password: '', 
    status: 'Aktif',
    pengajarEnglishCourse: false,
  });
  const [adding, setAdding] = useState(false);

  // ADD/EDIT MAPEL MODAL
  const [showMapelModal, setShowMapelModal] = useState(false);
  const [editingMapelId, setEditingMapelId] = useState(null); // null = mode tambah, terisi = mode edit
  const [mapelForm, setMapelForm] = useState({
    namaMapel: '',
    deskripsi: '',
    kodeMapel: '',
    sumberKurikulum: '', // v1.5.3: kode kurikulum pilihan, '__lokal', atau ''
    sadarLokal: false,   // v1.5.3: konfirmasi sadar membuat mapel di luar peta
  });
  const [addingMapel, setAddingMapel] = useState(false);
  const [deletingMapel, setDeletingMapel] = useState(null);
  // v1.5.4: migrasi pondasi mapel v2 (dry-run → konfirmasi → batch)
  const [rencanaMigrasi, setRencanaMigrasi] = useState(null);
  const [sedangMigrasi, setSedangMigrasi] = useState(''); // '' | 'rencana' | 'jalan'
  const [konfirmasiMigrasi, setKonfirmasiMigrasi] = useState('');
  // v1.5.3: peta varian registry (dua nama resolve ke kode kurikulum sama) —
  // ditampilkan sebagai badge peringatan di daftar mapel.
  const varianGrup = grupVarian(mapelList.map((x) => x.namaMapel));

  // EDIT MODAL
  const [editModal, setEditModal] = useState(null);
  const [editForm, setEditForm] = useState({ 
    nama: '', 
    mapelIds: [], // 🔥 array, bukan mapelId string tunggal lagi
    nohp: '', 
    alamat: '', 
    status: 'Aktif',
    email: '', 
    password: '', 
    fotoUrl: '', 
    authUid: '',
    guruId: ''
  });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  // ===== EFFECTS =====
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    fetchAllData();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dimuat sekali saat mount; fetchAllData sengaja tidak jadi dependensi agar tidak loop
  }, []);

  // ===== FUNGSI AMBIL DATA =====
  const fetchAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchTeachers(),
        fetchMapel()
      ]);
    } catch {
      showAlert("❌ Gagal memuat data", true);
    }
    setLoading(false);
  };

  const fetchTeachers = async () => {
    try {
      const snap = await getDocs(collection(db, "teachers"));
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      data.sort((a, b) => (a.nama || '').localeCompare(b.nama || ''));
      setTeachers(data);
    } catch (error) {
      console.error("Error fetching teachers:", error);
    }
  };

  const fetchMapel = async () => {
    try {
      const snap = await getDocs(collection(db, "mapel"));
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      // v1.5.4: entri yang sudah dilebur migrasi v2 disembunyikan (dinonaktifkan)
      const aktif = data.filter(d => !d.dinonaktifkan);
      aktif.sort((a, b) => (a.namaMapel || '').localeCompare(b.namaMapel || ''));
      setMapelList(aktif);
    } catch (error) {
      console.error("Error fetching mapel:", error);
    }
  };

  // ===== GENERATE KODE UNIK — ATOMIK PAKAI TRANSACTION =====
  // 🔥 FIX BUG: sebelumnya cara generate ID itu "baca semua data, cari
  // angka terbesar, +1" — TAPI antara baca dan nulis itu ada jeda waktu.
  // Kalau ada 2 admin nambah guru/mapel PERSIS berbarengan, keduanya bisa
  // baca angka terbesar yang SAMA dan menghasilkan ID yang SAMA juga
  // (baru ketahuan pas pengecekan duplikat, itupun gak selalu kejamin
  // nyambung baik). `runTransaction` sebenarnya SUDAH di-import dari awal
  // tapi TIDAK PERNAH benar-benar dipakai di manapun — kelihatannya
  // memang niatnya dipakai buat ini tapi belum sempat diselesaikan.
  // Sekarang pakai counter tersimpan yang diperbarui secara ATOMIK: kalau
  // 2 permintaan datang bersamaan, Firestore sendiri yang menjamin
  // urutannya benar, gak mungkin bentrok.
  const generateSequentialId = async (counterField, prefix, existingCollectionName, existingIdField) => {
    try {
      const counterRef = doc(db, "settings", "id_counters");

      // Bootstrap sekali doang: kalau counter ini belum pernah dipakai,
      // hitung dulu dari data yang SUDAH ADA supaya gak mulai dari 0 dan
      // bikin ID yang udah kepake sebelumnya.
      const counterSnap = await getDoc(counterRef);
      if (!counterSnap.exists() || counterSnap.data()[counterField] === undefined) {
        const snap = await getDocs(collection(db, existingCollectionName));
        let maxNumber = 0;
        snap.forEach(d => {
          const val = d.data()[existingIdField];
          if (val) {
            const num = parseInt(String(val).replace(prefix + '-', ''));
            if (!isNaN(num) && num > maxNumber) maxNumber = num;
          }
        });
        await setDoc(counterRef, { [counterField]: maxNumber }, { merge: true });
      }

      // Ambil nomor berikutnya secara ATOMIK
      const newNumber = await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(counterRef);
        const current = (snap.data()[counterField] || 0) + 1;
        transaction.set(counterRef, { [counterField]: current }, { merge: true });
        return current;
      });

      return `${prefix}-${String(newNumber).padStart(3, '0')}`;
    } catch {
      // Fallback tetap dipertahankan: kalau transaction gagal (misal offline),
      // tetap bisa lanjut kerja pakai ID berbasis timestamp.
      const timestamp = Date.now().toString().slice(-6);
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      return `${prefix}-${timestamp}${random}`;
    }
  };

  const generateGuruId = () => generateSequentialId('guruIdCounter', 'GURU', 'teachers', 'guruId');
  const generateMapelId = () => generateSequentialId('mapelIdCounter', 'MAPEL', 'mapel', 'kodeMapel');

  // ===== TOAST =====
  const showAlert = (msg, isError = false) => {
    setAlertMsg({ text: msg, isError });
    setTimeout(() => setAlertMsg(null), 3000);
  };

  // ===== COPY KE CLIPBOARD =====
  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      showAlert("📋 Disalin ke clipboard!");
    });
  };

  // ===== TAMBAH / UPDATE MAPEL =====
  // 🔥 FIX FITUR YANG HILANG: sebelumnya modal ini CUMA bisa nambah mapel
  // baru -- gak ada cara SAMA SEKALI buat edit/hapus mapel yang udah ada.
  // Sekarang 1 fungsi ini menangani dua-duanya, tergantung `editingMapelId`.
  const handleAddMapel = async (e) => {
    e.preventDefault();
    if (!mapelForm.namaMapel.trim()) return showAlert("⚠️ Nama mapel wajib diisi!", true);
    
    setAddingMapel(true);
    try {
      const namaTrim = mapelForm.namaMapel.trim();

      // 🔥 FIX: pengecekan duplikat sebelumnya case-sensitive persis --
      // "matematika" dan "Matematika" dianggap 2 mapel berbeda. Sekarang
      // dibandingkan tanpa peduli besar-kecil huruf, sambil tetap
      // menyimpan penulisan aslinya.
      const dupe = mapelList.find(m =>
        m.namaMapel.trim().toLowerCase() === namaTrim.toLowerCase() &&
        m.id !== editingMapelId
      );
      if (dupe) {
        setAddingMapel(false);
        return showAlert(`❌ Mapel "${namaTrim}" sudah ada!`, true);
      }

      if (editingMapelId) {
        // MODE EDIT — update mapel yang sudah ada
        await updateDoc(doc(db, "mapel", editingMapelId), {
          namaMapel: namaTrim,
          deskripsi: mapelForm.deskripsi || '',
          updatedAt: serverTimestamp(),
        });

        // 🔥 Sinkronkan juga ke semua guru yang pakai mapel ini, biar nama
        // mapel di data guru gak basi/beda sama nama mapel yang baru.
        // Sekarang ikut mengecek `mapelIds` (array, guru multi-mapel) --
        // bukan cuma `mapelId` tunggal (data lama) seperti sebelumnya.
        const affectedTeachers = teachers.filter(t =>
          t.mapelId === editingMapelId || (t.mapelIds && t.mapelIds.includes(editingMapelId))
        );
        await Promise.all(affectedTeachers.map(t => {
          const hasDetails = t.mapelDetails && t.mapelDetails.length > 0;
          const updatedDetails = hasDetails
            ? t.mapelDetails.map(md => md.id === editingMapelId ? { ...md, namaMapel: namaTrim } : md)
            : [{ id: editingMapelId, namaMapel: namaTrim, kodeMapel: t.kodeMapel || '' }];
          return updateDoc(doc(db, "teachers", t.id), {
            mapelDetails: updatedDetails,
            mapel: updatedDetails.map(m => m.namaMapel).join(', '),
            updatedAt: serverTimestamp(),
          });
        }));

        showAlert(`✅ Mapel "${namaTrim}" berhasil diperbarui!${affectedTeachers.length > 0 ? ` (${affectedTeachers.length} guru ikut disinkronkan)` : ''}`);
      } else {
        // MODE TAMBAH — mapel baru
        // v1.5.3 GUARDRAIL ANAK-PINAK + v1.5.4 KATALOG KANONIK: mapel yang
        // dikenal katalog (kurikulum Merdeka, subtes UTBK/SNBT, program lokal
        // sah) hanya boleh masuk SATU kali dengan kode & nama kanonik; nama di
        // luar katalog wajib konfirmasi sadar (ditandai 'lokal').
        const sumber = mapelForm.sumberKurikulum || '';
        const kodeKurikulum = sumber && sumber !== '__lokal'
          ? sumber
          : kodeKurikulumDariNama(namaTrim);
        const kodeKanonik = kodeKurikulum || kodeKanonikDariNamaLama(namaTrim);
        const entriKatalog = kodeKanonik
          ? katalogMapelGemilang().find((k) => k.kode === kodeKanonik)
          : null;
        if (kodeKanonik) {
          const duplikat = mapelList.find((m) =>
            m.kodeMapel === kodeKanonik ||
            kodeKanonikDariNamaLama(m.namaMapel) === kodeKanonik
          );
          if (duplikat) {
            const namaKanonik = entriKatalog?.nama || namaKurikulum(kodeKurikulum) || kodeKanonik;
            showAlert(`❌ "${namaKanonik}" SUDAH terdaftar sebagai "${duplikat.namaMapel}" (${duplikat.kodeMapel}). Pakai yang sudah ada — entri ganda ditolak agar pondasi mapel tidak beranak pinak.`, true);
            setAddingMapel(false);
            return;
          }
        } else if (!mapelForm.sadarLokal) {
          showAlert('❌ Nama ini tidak ada di katalog kanonik (Kurikulum Merdeka / subtes UTBK-SNBT / program sah). Bila memang program/lokal (mis. kelas bilingual khusus), centang kotak konfirmasi di bawah pilihan sumber.', true);
          setAddingMapel(false);
          return;
        }
        const namaEfektif = entriKatalog?.nama || (kodeKurikulum ? (namaKurikulum(kodeKurikulum) || namaTrim) : namaTrim);
        // v1.5.4: entri katalog memakai kode kanonik sebagai kodeMapel (bukan
        // MAPEL-XXX acak) supaya mesin raport/taksonomi langsung mengenalnya.
        const kodeMapel = kodeKanonik || await generateMapelId();
        await addDoc(collection(db, "mapel"), {
          namaMapel: namaEfektif,
          deskripsi: mapelForm.deskripsi || '',
          kodeMapel: kodeMapel,
          kodeKurikulum: kodeKurikulum || '',
          kategoriMapel: entriKatalog?.kelompok || (kodeKurikulum ? 'kurikulum' : 'lokal'),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        showAlert(`✅ Mapel "${namaEfektif}" berhasil ditambahkan! (${kodeMapel}${kodeKurikulum ? ` · kurikulum ${kodeKurikulum}` : (entriKatalog ? ' · katalog kanonik' : ' · lokal/program')})`);
      }

      setShowMapelModal(false);
      setEditingMapelId(null);
      setMapelForm({ namaMapel: '', deskripsi: '', kodeMapel: '', sumberKurikulum: '', sadarLokal: false });
      fetchMapel();
      fetchTeachers();
    } catch (error) {
      showAlert("❌ Gagal menyimpan mapel: " + error.message, true);
    }
    setAddingMapel(false);
  };

  // 🔥 BARU: buka form dalam mode edit, prefill data mapel yang dipilih
  const handleOpenEditMapel = (mapel) => {
    setEditingMapelId(mapel.id);
    setMapelForm({
      namaMapel: mapel.namaMapel || '',
      deskripsi: mapel.deskripsi || '',
      kodeMapel: mapel.kodeMapel || '',
    });
  };

  const handleCancelEditMapel = () => {
    setEditingMapelId(null);
    setMapelForm({ namaMapel: '', deskripsi: '', kodeMapel: '', sumberKurikulum: '', sadarLokal: false });
  };

  // ===== v1.5.4 MIGRASI PONDASI MAPEL v2 (dry-run → konfirmasi → batch) =====
  // Owner: "ganti semua dan daftarin ulang guru lagi semua yang lebih rapi".
  // Rencana dihitung fungsi MURNI katalogMapelGemilang; eksekusi di sini:
  //  1) pastikan dokumen kanonik (reuse induk bila nama sudah kanonik),
  //  2) tulis ulang referensi guru (mapelDetails/mapelIds/mapel/kodeMapel),
  //  3) tulis ulang enrolledSubjects siswa (dedupe kode kanonik),
  //  3b/3c/3d) v1.5.5: bimbel_modul + jadwal_bimbel + laporan_belajar,
  //  4) nonaktifkan varian yang dilebur + audit lengkap.
  // v1.5.6: + penyelamatan KODE YATIM (dokumen registry sudah dihapus tapi
  // kodenya masih menempel di guru/modul/laporan — nama pendampingnya
  // di-resolve strict ke katalog; kasus nyata: 'IPS (Pengganti)'/MAPEL-012).

  /** Kumpulkan pasangan (kodeLama, nama) dari semua koleksi untuk deteksi
   *  kode yatim — nama pendamping adalah satu-satunya bukti yang tersisa
   *  bila dokumen registry-nya sudah dihapus. */
  const kumpulkanEntriBernama = (snapGuru, snapModul, snapLaporan) => {
    const entri = [];
    for (const dg of snapGuru.docs) {
      const t = dg.data();
      for (const m of (t.mapelDetails || [])) entri.push({ kodeLama: m?.kodeMapel, nama: m?.namaMapel });
      const kodeList = String(t.kodeMapel || '').split(',').map((x) => x.trim()).filter(Boolean);
      const namaList = String(t.mapel || '').split(',').map((x) => x.trim()).filter(Boolean);
      kodeList.forEach((k, i) => entri.push({ kodeLama: k, nama: namaList[i] || '' }));
    }
    for (const dm of snapModul.docs) {
      const m = dm.data();
      for (const k of String(m.kodeMapel || '').split(',').map((x) => x.trim()).filter(Boolean)) {
        entri.push({ kodeLama: k, nama: m.subject || '' });
      }
    }
    for (const dl of snapLaporan.docs) {
      const l = dl.data();
      entri.push({ kodeLama: l.kodeMapel, nama: l.namaMapel });
    }
    return entri;
  };

  /** Gabungkan peta kode yatim ke petaKode/petaNama (mutasi terkontrol). */
  const gabungKodeYatim = (petaKode, petaNama, entriBernama) => {
    const yatim = petakanKodeYatim(entriBernama, petaKode);
    const namaKanonik = Object.fromEntries(katalogMapelGemilang().map((k) => [k.kode, k.nama]));
    for (const [kodeLama, tujuan] of Object.entries(yatim)) {
      petaKode[kodeLama] = tujuan;
      petaNama[kodeLama] = namaKanonik[tujuan] || tujuan;
    }
    return yatim;
  };

  const hitungRencanaMigrasi = async () => {
    setSedangMigrasi('rencana');
    try {
      const [snapGuru, snapSiswa, snapModul, snapJadwal, snapLaporan] = await Promise.all([
        getDocs(collection(db, 'teachers')),
        getDocs(collection(db, 'students')),
        getDocs(collection(db, 'bimbel_modul')),
        getDocs(collection(db, 'jadwal_bimbel')),
        getDocs(collection(db, 'laporan_belajar')),
      ]);
      const guruPerKode = {};
      for (const dg of snapGuru.docs) {
        const t = dg.data();
        const details = t.mapelDetails || [];
        const kode = new Set([
          ...details.map((m) => m.kodeMapel || ''),
          ...(String(t.kodeMapel || '').split(',').map((x) => x.trim())),
        ]);
        for (const k of kode) if (k) guruPerKode[k] = (guruPerKode[k] || 0) + 1;
      }
      const siswaPerKode = {};
      for (const ds of snapSiswa.docs) {
        for (const k of (ds.data().enrolledSubjects || [])) {
          if (k) siswaPerKode[k] = (siswaPerKode[k] || 0) + 1;
        }
      }
      const rencana = rencanaMigrasiMapel(mapelList, { guruPerKode, siswaPerKode });
      rencana.jumlahGuru = snapGuru.size;
      rencana.jumlahSiswa = snapSiswa.size;
      // v1.5.4: owner minta katalog kanonik LENGKAP terdaftar ("masukkan
      // semua") — entri katalog yang belum ada di registry ikut dibuat.
      const kodeTarget = new Set(rencana.target.map((t) => t.kode));
      rencana.entriBaru = katalogMapelGemilang().filter((k) => !kodeTarget.has(k.kode));
      // v1.5.6: selamatkan kode yatim SEBELUM menghitung dampak, supaya
      // dry-run menampilkan angka yang benar-benar akan terjadi.
      rencana.kodeYatim = gabungKodeYatim(
        rencana.petaKode, rencana.petaNama,
        kumpulkanEntriBernama(snapGuru, snapModul, snapLaporan),
      );
      // v1.5.5 (audit pra-migrasi): kode mapel lama juga menempel di
      // bimbel_modul (pagar akses siswa!), jadwal_bimbel, laporan_belajar
      // (capaian guru). Dry-run menghitung berapa yang akan ikut dirapikan.
      const refPeta = bangunPetaReferensi(rencana);
      let modulDiubah = 0;
      for (const d of snapModul.docs) {
        const m = d.data();
        const t = transformModulKeKodeKanonik(m, rencana.petaKode);
        if (String(t.kodeMapel ?? '') !== String(m.kodeMapel ?? '')) modulDiubah += 1;
      }
      let jadwalDiubah = 0;
      for (const d of snapJadwal.docs) {
        const t = transformJadwalKeKodeKanonik(d.data(), refPeta.petaDocId, refPeta.petaNamaDariDocId, refPeta.petaNamaDariNamaLama);
        if (Object.keys(t).length > 0) jadwalDiubah += 1;
      }
      let laporanDiubah = 0;
      for (const d of snapLaporan.docs) {
        const t = transformLaporanKeKodeKanonik(d.data(), rencana.petaKode, rencana.petaNama);
        if (Object.keys(t).length > 0) laporanDiubah += 1;
      }
      rencana.jumlahModul = snapModul.size;
      rencana.jumlahJadwal = snapJadwal.size;
      rencana.jumlahLaporan = snapLaporan.size;
      rencana.modulDiubah = modulDiubah;
      rencana.jadwalDiubah = jadwalDiubah;
      rencana.laporanDiubah = laporanDiubah;
      setRencanaMigrasi(rencana);
    } catch (e) {
      showAlert(`❌ Gagal menghitung rencana migrasi: ${e?.message || e}`, true);
    }
    setSedangMigrasi('');
  };

  const jalankanMigrasiMapel = async () => {
    if (!rencanaMigrasi || konfirmasiMigrasi.trim().toUpperCase() !== 'MIGRASI') {
      showAlert('❌ Ketik MIGRASI pada kotak konfirmasi untuk menjalankan.', true);
      return;
    }
    setSedangMigrasi('jalan');
    try {
      const rencana = rencanaMigrasi;
      // v1.5.6: salinan peta — kode yatim hasil deteksi live di-merge ke
      // sini supaya eksekusi memakai peta yang sama persis dengan dry-run.
      const petaKode = { ...rencana.petaKode };
      const petaNama = { ...rencana.petaNama };
      // Fase 1: dokumen kanonik.
      const petaDocId = {}; // id dokumen lama -> id dokumen kanonik
      let dibuat = 0;
      const kurOf = (kelompok, kode) => (String(kelompok).startsWith('sekolah') ? kode : '');
      // Fase 0: seed entri katalog yang belum pernah terdaftar (mis. subtes
      // UTBK/SNBT atau mapel jenjang yang bimbel belum buka) — owner: daftar
      // ulang pondasi LENGKAP, bukan cuma melebur yang lama.
      for (const k of (rencana.entriBaru || [])) {
        await addDoc(collection(db, 'mapel'), {
          namaMapel: k.nama, deskripsi: `Katalog kanonik v2 (${k.kelompok})`, kodeMapel: k.kode,
          kodeKurikulum: kurOf(k.kelompok, k.kode), kategoriMapel: k.kelompok,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        dibuat += 1;
      }
      for (const t of rencana.target) {
        const induk = mapelList.find((m) => m.id === t.indukId);
        let idKanonik = t.indukId;
        if (t.butuhUbahNama || !induk) {
          if (induk) {
            await updateDoc(doc(db, 'mapel', induk.id), {
              namaMapel: t.nama, kodeMapel: t.kode, kodeKurikulum: kurOf(t.kelompok, t.kode),
              kategoriMapel: t.kelompok, updatedAt: serverTimestamp(),
            });
          } else {
            const ref = await addDoc(collection(db, 'mapel'), {
              namaMapel: t.nama, deskripsi: `Kanonik v2 (${t.kelompok})`, kodeMapel: t.kode,
              kodeKurikulum: kurOf(t.kelompok, t.kode), kategoriMapel: t.kelompok,
              createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
            });
            idKanonik = ref.id;
            dibuat += 1;
          }
        } else {
          await updateDoc(doc(db, 'mapel', induk.id), {
            kodeMapel: t.kode, kodeKurikulum: kurOf(t.kelompok, t.kode), kategoriMapel: t.kelompok,
            dinonaktifkan: false, updatedAt: serverTimestamp(),
          });
        }
        if (t.indukId) petaDocId[t.indukId] = idKanonik;
        for (const v of t.varianDinonaktifkan) if (v.id) petaDocId[v.id] = idKanonik;
      }
      // Fase 2+3: tulis ulang referensi guru & siswa & koleksi ikutan (batch 300).
      const [snapGuru, snapSiswa, snapModul, snapJadwal, snapLaporan] = await Promise.all([
        getDocs(collection(db, 'teachers')),
        getDocs(collection(db, 'students')),
        getDocs(collection(db, 'bimbel_modul')),
        getDocs(collection(db, 'jadwal_bimbel')),
        getDocs(collection(db, 'laporan_belajar')),
      ]);
      // v1.5.6: selamatkan KODE YATIM dari snapshot live (dokumen registry
      // sudah terhapus tapi kodenya masih menempel — kasus nyata MAPEL-012
      // 'IPS (Pengganti)': tanpa ini kode tak dikenal bertahan selamanya di
      // data siswa/modul/laporan). Nama pendamping di-resolve strict.
      const yatimJalan = gabungKodeYatim(
        petaKode, petaNama,
        kumpulkanEntriBernama(snapGuru, snapModul, snapLaporan),
      );
      let batch = writeBatch(db);
      let nBatch = 0;
      let guruDiubah = 0;
      let siswaDiubah = 0;
      const commitIfNeeded = async () => {
        if (nBatch >= 300) { await batch.commit(); batch = writeBatch(db); nBatch = 0; }
      };
      for (const dg of snapGuru.docs) {
        const t = { id: dg.id, ...dg.data() };
        const baru = transformGuruKeKodeKanonik(t, petaKode, petaNama);
        const details = baru.mapelDetails.map((m) => ({ ...m, id: petaDocId[m.id] || m.id }));
        const payload = {
          ...baru,
          mapelDetails: details,
          mapelIds: details.map((m) => m.id).filter(Boolean),
          mapelId: details[0]?.id || '',
          updatedAt: serverTimestamp(),
        };
        const sama = JSON.stringify((t.mapelDetails || []).map((m) => [m.id, m.kodeMapel, m.namaMapel]))
          === JSON.stringify(details.map((m) => [m.id, m.kodeMapel, m.namaMapel]));
        if (!sama) {
          batch.update(doc(db, 'teachers', t.id), payload);
          nBatch += 1;
          guruDiubah += 1;
          await commitIfNeeded();
        }
      }
      for (const ds of snapSiswa.docs) {
        const s = { id: ds.id, ...ds.data() };
        if (!Array.isArray(s.enrolledSubjects) || s.enrolledSubjects.length === 0) continue;
        const baru = transformSiswaKeKodeKanonik(s, petaKode);
        if (JSON.stringify(baru.enrolledSubjects) !== JSON.stringify(s.enrolledSubjects)) {
          batch.update(doc(db, 'students', s.id), {
            enrolledSubjects: baru.enrolledSubjects, updatedAt: serverTimestamp(),
          });
          nBatch += 1;
          siswaDiubah += 1;
          await commitIfNeeded();
        }
      }
      // Fase 3b (v1.5.5): bimbel_modul — materi/kuis/tugas. WAJIB ikut,
      // kalau tidak pagar akses siswa (hasSubjectAccess) membandingkan
      // enrolledSubjects kanonik vs kodeMapel modul lama → siswa terkunci.
      let modulDiubah = 0;
      for (const dm of snapModul.docs) {
        const m = dm.data();
        const t = transformModulKeKodeKanonik(m, petaKode);
        if (String(t.kodeMapel ?? '') !== String(m.kodeMapel ?? '')) {
          batch.update(doc(db, 'bimbel_modul', dm.id), { kodeMapel: t.kodeMapel, updatedAt: serverTimestamp() });
          nBatch += 1;
          modulDiubah += 1;
          await commitIfNeeded();
        }
      }
      // Fase 3c (v1.5.5): jadwal_bimbel — mapelId varian → dokumen induk
      // kanonik (jangan biarkan referensi menggantung ke dokumen nonaktif).
      const refPeta = bangunPetaReferensi({ ...rencana, petaKode, petaNama });
      let jadwalDiubah = 0;
      for (const dj of snapJadwal.docs) {
        const t = transformJadwalKeKodeKanonik(dj.data(), petaDocId, refPeta.petaNamaDariDocId, refPeta.petaNamaDariNamaLama);
        if (Object.keys(t).length > 0) {
          batch.update(doc(db, 'jadwal_bimbel', dj.id), { ...t, updatedAt: serverTimestamp() });
          nBatch += 1;
          jadwalDiubah += 1;
          await commitIfNeeded();
        }
      }
      // Fase 3d (v1.5.5): laporan_belajar — capaian yang SUDAH diisi guru
      // harus tetap terlihat di menu guru & menempel di PDF (pencocokan
      // halaman guru eksak per kodeMapel). Id dokumen tidak disentuh.
      let laporanDiubah = 0;
      for (const dl of snapLaporan.docs) {
        const t = transformLaporanKeKodeKanonik(dl.data(), petaKode, petaNama);
        if (Object.keys(t).length > 0) {
          batch.update(doc(db, 'laporan_belajar', dl.id), { ...t, diperbaruiAt: serverTimestamp() });
          nBatch += 1;
          laporanDiubah += 1;
          await commitIfNeeded();
        }
      }
      // Fase 4: nonaktifkan varian yang dilebur.
      for (const v of rencana.nonaktif) {
        if (!v.id) continue;
        batch.update(doc(db, 'mapel', v.id), {
          dinonaktifkan: true, digantikanKode: v.keKode, updatedAt: serverTimestamp(),
        });
        nBatch += 1;
      }
      if (nBatch > 0) await batch.commit();
      catatAuditMapelMigrasi({
        disemai: (rencana.entriBaru || []).length, dibuat, guruDiubah, siswaDiubah,
        modulDiubah, jadwalDiubah, laporanDiubah,
        kodeYatimDiselamatkan: Object.keys(yatimJalan || {}),
        varian: rencana.nonaktif.length,
      });
      showAlert(`✅ Migrasi pondasi mapel v2 selesai: ${dibuat} dokumen kanonik dibuat; ${guruDiubah} guru, ${siswaDiubah} siswa, ${modulDiubah} modul/kuis, ${jadwalDiubah} jadwal, ${laporanDiubah} laporan guru dipetakan ulang; ${rencana.nonaktif.length} varian dinonaktifkan.`);
      setRencanaMigrasi(null);
      setKonfirmasiMigrasi('');
      await Promise.all([fetchMapel(), fetchTeachers()]);
    } catch (e) {
      showAlert(`❌ Migrasi gagal di tengah jalan (aman: batch yang sudah commit tetap konsisten): ${e?.message || e}`, true);
    }
    setSedangMigrasi('');
  };

  const catatAuditMapelMigrasi = (detail) => {
    try {
      catatAudit('mapel.migrasi-v2', {
        kategori: KATEGORI.KONTEN,
        target: 'Migrasi pondasi mapel v2 (katalog kanonik)',
        detail,
      });
    } catch { /* audit gagal tidak boleh membatalkan migrasi */ }
  };

  // 🔥 BARU: hapus mapel, dengan pengaman -- kalau masih ada guru yang
  // pakai mapel ini, admin diperingatkan dulu (biar gak ada guru yang
  // tiba-tiba "kehilangan" mapelnya tanpa sadar).
  const handleDeleteMapel = async (mapel) => {
    // 🔥 Ikut mengecek mapelIds (array) selain mapelId/kodeMapel tunggal.
    const usedBy = teachers.filter(t =>
      t.mapelId === mapel.id ||
      t.kodeMapel === mapel.kodeMapel ||
      (t.mapelIds && t.mapelIds.includes(mapel.id))
    );
    const warningExtra = usedBy.length > 0
      ? `\n\n⚠️ Mapel ini masih dipakai oleh ${usedBy.length} guru (${usedBy.map(t => t.nama).join(', ')}). Data guru TIDAK akan ikut terhapus, tapi kode mapelnya akan jadi tidak valid.`
      : '';
    if (!window.confirm(`Hapus mapel "${mapel.namaMapel}"?${warningExtra}`)) return;

    setDeletingMapel(mapel.id);
    try {
      await deleteDoc(doc(db, "mapel", mapel.id));
      showAlert(`🗑️ Mapel "${mapel.namaMapel}" dihapus!`);
      fetchMapel();
    } catch (error) {
      showAlert("❌ Gagal menghapus mapel: " + error.message, true);
    }
    setDeletingMapel(null);
  };

  // ===== TAMBAH GURU BARU (FIXED: ANTI DUPLIKAT + MULTI MAPEL) =====
  const handleAddTeacher = async (e) => {
    e.preventDefault();
    if (!addForm.nama) return showAlert("⚠️ Nama guru wajib diisi!", true);
    if (!addForm.email) return showAlert("⚠️ Email wajib diisi!", true);
    if (!addForm.password) return showAlert("⚠️ Password wajib diisi!", true);
    if (addForm.mapelIds.length === 0) return showAlert("⚠️ Pilih minimal 1 mata pelajaran!", true);
    
    setAdding(true);
    try {
      // 1. CEK DUPLIKAT EMAIL DI FIRESTORE
      const emailQuery = query(
        collection(db, "teachers"), 
        where("email", "==", addForm.email)
      );
      const emailSnap = await getDocs(emailQuery);
      if (!emailSnap.empty) {
        setAdding(false);
        return showAlert("❌ Email sudah terdaftar untuk guru lain!", true);
      }
      
      // 2. Buat akun Auth
      const userCredential = await createUserWithEmailAndPassword(auth, addForm.email, addForm.password);
      const authUid = userCredential.user.uid;
      
      // 3. Generate kode unik guru (AMAN)
      const guruId = await generateGuruId();
      
      // 4. Kumpulkan detail SEMUA mapel yang dipilih (bisa lebih dari 1)
      const selectedMapels = mapelList.filter(m => addForm.mapelIds.includes(m.id));
      
      // 5. Simpan ke Firestore
      const teacherData = {
        guruId: guruId,
        nama: addForm.nama,
        // 🔥 Sumber data utama sekarang array:
        mapelIds: addForm.mapelIds,
        mapelDetails: selectedMapels.map(m => ({ id: m.id, namaMapel: m.namaMapel, kodeMapel: m.kodeMapel })),
        // 🔥 Field lama dipertahankan (gabungan semua mapel yang diampu),
        // supaya bagian sistem lain yang belum diperbarui buat baca
        // mapelDetails/mapelIds tetap dapat data yang masuk akal.
        mapel: selectedMapels.map(m => m.namaMapel).join(', '),
        kodeMapel: selectedMapels.map(m => m.kodeMapel).join(', '),
        mapelId: selectedMapels[0]?.id || '',
        nohp: addForm.nohp,
        alamat: addForm.alamat,
        email: addForm.email,
        passwordHint: addForm.password,
        status: addForm.status,
        pengajarEnglishCourse: Boolean(addForm.pengajarEnglishCourse),
        authUid: authUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      
      await addDoc(collection(db, "teachers"), teacherData);
      
      showAlert(`✅ Guru ${addForm.nama} berhasil ditambahkan! (${guruId})`);
      setShowAddModal(false);
      setAddForm({ nama: '', mapelIds: [], nohp: '', alamat: '', email: '', password: '', status: 'Aktif', pengajarEnglishCourse: false });
      fetchTeachers();
    } catch (error) {
      if (error.code === 'auth/email-already-in-use') {
        showAlert("❌ Email sudah terdaftar di sistem!", true);
      } else {
        showAlert("❌ Gagal menambah: " + error.message, true);
      }
    }
    setAdding(false);
  };

  // ===== RESET PASSWORD =====
  const handleResetPassword = async (email, nama) => {
    if (!window.confirm(`Kirim email reset password untuk "${nama}"?\n\nEmail: ${email}`)) return;
    setResettingPassword(true);
    try {
      await sendPasswordResetEmail(auth, email);
      showAlert(`📧 Email reset password telah dikirim ke ${email}`);
    } catch (error) {
      showAlert("❌ Gagal kirim reset password: " + error.message, true);
    }
    setResettingPassword(false);
  };

  // ===== HAPUS GURU =====
  const handleDelete = async (id, nama) => {
    if (!window.confirm(`Yakin ingin menghapus guru "${nama}"?`)) return;
    setDeleting(id);
    try {
      const teacher = teachers.find(t => t.id === id);
      if (teacher?.fotoUrl) {
        try { const fotoRef = ref(storage, `teachers/${id}`); await deleteObject(fotoRef); } catch { /* foto di Storage mungkin sudah tidak ada; penghapusan dokumen tetap harus lanjut */ }
      }
      await deleteDoc(doc(db, "teachers", id));
      showAlert(`🗑️ "${nama}" berhasil dihapus!`);
      fetchTeachers();
    } catch (error) { showAlert("❌ Gagal menghapus: " + error.message, true); }
    setDeleting(null);
  };

  // ===== UPLOAD FOTO =====
  const handleUploadPhoto = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return showAlert("❌ Harap upload file gambar!", true);
    if (file.size > 2 * 1024 * 1024) return showAlert("❌ Ukuran foto maksimal 2MB!", true);
    setUploading(true);
    try {
      if (editForm.fotoUrl) {
        try { const oldFotoRef = ref(storage, `teachers/${editModal}`); await deleteObject(oldFotoRef); } catch { /* foto lama mungkin sudah tidak ada; upload pengganti tetap jalan */ }
      }
      const fotoRef = ref(storage, `teachers/${editModal}`);
      await uploadBytes(fotoRef, file);
      const fotoUrl = await getDownloadURL(fotoRef);
      setEditForm(prev => ({ ...prev, fotoUrl }));
      showAlert("✅ Foto berhasil diupload!");
    } catch (error) { showAlert("❌ Gagal upload foto: " + error.message, true); }
    finally { setUploading(false); }
  };

  const handleRemovePhoto = async () => {
    if (!window.confirm("Hapus foto guru ini?")) return;
    try {
      const fotoRef = ref(storage, `teachers/${editModal}`);
      await deleteObject(fotoRef);
      setEditForm(prev => ({ ...prev, fotoUrl: '' }));
      // 🔥 Langsung simpan ke Firestore juga, bukan cuma state lokal --
      // "Hapus" itu tindakan final, harusnya gak nunggu tombol "Simpan"
      // lagi. Kalau enggak, dan admin klik "Batal" setelah ini, file di
      // storage udah kehapus tapi Firestore masih nyimpen link yang udah
      // gak valid (foto jadi pecah di tempat lain yang nampilin data ini).
      await updateDoc(doc(db, "teachers", editModal), { fotoUrl: '', updatedAt: serverTimestamp() });
      showAlert("✅ Foto berhasil dihapus!");
    } catch (error) { showAlert("❌ Gagal hapus foto: " + error.message, true); }
  };

  // ===== BUKA EDIT =====
  const handleOpenEdit = (teacher) => {
    setEditModal(teacher.id);
    setEditForm({
      nama: teacher.nama || '',
      // 🔥 Fallback data lama: guru yang dibuat sebelum fitur multi-mapel
      // ada cuma punya `mapelId` tunggal -- dijadikan array berisi 1 item
      // supaya tetap kepilih dengan benar di MapelMultiSelect.
      mapelIds: (teacher.mapelIds && teacher.mapelIds.length > 0)
        ? teacher.mapelIds
        : (teacher.mapelId ? [teacher.mapelId] : []),
      nohp: teacher.nohp || '',
      alamat: teacher.alamat || '',
      status: teacher.status || 'Aktif',
      email: teacher.email || '',
      password: '',
      fotoUrl: teacher.fotoUrl || '',
      authUid: teacher.authUid || '',
      guruId: teacher.guruId || '',
      pengajarEnglishCourse: Boolean(teacher.pengajarEnglishCourse),
    });
  };

  // ===== TOGGLE 1-KLIK PENGAJAR ENGLISH COURSE (AKSES MENU TRACKER EC) =====
  const [togglingEcId, setTogglingEcId] = useState(null);
  const handleTogglePengajarEC = async (teacher) => {
    const nilaiBaru = !Boolean(teacher.pengajarEnglishCourse);
    setTogglingEcId(teacher.id);
    try {
      await updateDoc(doc(db, "teachers", teacher.id), {
        pengajarEnglishCourse: nilaiBaru,
        updatedAt: serverTimestamp(),
      });
      setTeachers((prev) => prev.map((x) => (x.id === teacher.id ? { ...x, pengajarEnglishCourse: nilaiBaru } : x)));
      showAlert(nilaiBaru
        ? `🇬🇧 ${teacher.nama} didaftarkan sebagai Pengajar English Course — menu Tracker Pertemuan EC kini aktif di akunnya.`
        : `🔒 Akses Tracker Pertemuan EC untuk ${teacher.nama} dinonaktifkan.`);
    } catch (err) {
      showAlert("❌ Gagal mengubah akses English Course: " + err.message, true);
    }
    setTogglingEcId(null);
  };

  // ===== SIMPAN EDIT =====
  const handleSaveEdit = async () => {
    if (!editForm.nama) return showAlert("⚠️ Nama guru wajib diisi!", true);
    if (editForm.mapelIds.length === 0) return showAlert("⚠️ Pilih minimal 1 mata pelajaran!", true);
    setSaving(true);
    try {
      const selectedMapels = mapelList.filter(m => editForm.mapelIds.includes(m.id));
      const updateData = {
        nama: editForm.nama,
        mapelIds: editForm.mapelIds,
        mapelDetails: selectedMapels.map(m => ({ id: m.id, namaMapel: m.namaMapel, kodeMapel: m.kodeMapel })),
        mapel: selectedMapels.map(m => m.namaMapel).join(', '),
        kodeMapel: selectedMapels.map(m => m.kodeMapel).join(', '),
        mapelId: selectedMapels[0]?.id || '',
        nohp: editForm.nohp,
        alamat: editForm.alamat,
        status: editForm.status,
        email: editForm.email,
        fotoUrl: editForm.fotoUrl,
        guruId: editForm.guruId,
        pengajarEnglishCourse: Boolean(editForm.pengajarEnglishCourse),
        updatedAt: serverTimestamp()
      };
      
      if (editForm.password && editForm.password.trim() !== '') {
        updateData.passwordHint = editForm.password;
      }
      
      Object.keys(updateData).forEach(key => updateData[key] === undefined && delete updateData[key]);
      
      await updateDoc(doc(db, "teachers", editModal), updateData);
      
      if (editForm.password && editForm.password.trim() !== '') {
        try {
          await sendPasswordResetEmail(auth, editForm.email);
          showAlert(`📧 Email reset password telah dikirim ke ${editForm.email}`);
        } catch (e) {
          showAlert("⚠️ Data tersimpan, tapi gagal kirim reset password: " + e.message, true);
        }
      }
      
      showAlert("✅ Data guru berhasil diperbarui!");
      setEditModal(null);
      fetchTeachers();
    } catch (error) { showAlert("❌ Gagal update: " + error.message, true); }
    setSaving(false);
  };

  // ===== FILTER DATA =====
  // 🔥 Pencarian sekarang ikut mencakup SEMUA mapel yang diampu guru
  // (bukan cuma field tunggal `mapel`), pakai helper getTeacherMapelList.
  const filtered = teachers.filter(t => {
    const mapels = getTeacherMapelList(t);
    const mapelNames = mapels.map(m => m.namaMapel).join(' ').toLowerCase();
    const mapelKodes = mapels.map(m => m.kodeMapel).join(' ').toLowerCase();
    const term = searchTerm.toLowerCase();
    return (
      (t.nama || '').toLowerCase().includes(term) ||
      mapelNames.includes(term) ||
      (t.email || '').toLowerCase().includes(term) ||
      (t.guruId || '').toLowerCase().includes(term) ||
      mapelKodes.includes(term)
    );
  });

  // ===== SKELETON LOADING =====
  if (loading) return (
    <div style={styles.wrapper}>
      <SidebarAdmin />
      <div style={styles.mainContent(isMobile)}>
        <div style={styles.loadingState}>
          <div style={styles.spinner}></div>
          <p>Memuat data guru & mapel...</p>
        </div>
      </div>
    </div>
  );

  // ===== RENDER =====
  return (
    <div style={styles.wrapper}>
      <SidebarAdmin />
      <div style={styles.mainContent(isMobile)}>
        
        {/* TOAST */}
        {alertMsg && (
          <div style={{...styles.toast, background: alertMsg.isError ? '#ef4444' : '#1e293b'}}>
            {alertMsg.text}
          </div>
        )}

        {/* BREADCRUMB */}
        <div style={styles.breadcrumb(isMobile)}>
          <div style={styles.breadcrumbTrail}>
            <Home size={12} color="#94a3b8" />
            <ChevronRight size={12} color="#94a3b8" />
            <span style={{color: '#3b82f6', fontWeight: 'bold'}}>Kelola Guru</span>
          </div>
          <div style={styles.breadcrumbActions(isMobile)}>
            <button onClick={() => navigate('/admin/schedule')} style={styles.btnSchedule(isMobile)}>
              <Calendar size={14} /> Jadwal
            </button>
            {/* 🔥 DIPERBAIKI: dulu tombol ini selalu ke /admin/teachers/salaries
                yang terkunci Owner -- admin yang klik TERPELANTING ke
                /login-owner dan bisa kehilangan sesi adminnya. Sekarang
                tombolnya sadar peran: Owner ke halaman gaji, admin ke
                halaman sesi & validasi yang memang wilayahnya. */}
            {isOwnerSession() ? (
              <button onClick={() => navigate('/admin/teachers/salaries')} style={styles.btnSalary(isMobile)}>
                <DollarSign size={14} /> Gaji
              </button>
            ) : (
              <button onClick={() => navigate('/admin/teachers/sesi')} style={styles.btnSalary(isMobile)}>
                <ClipboardCheck size={14} /> Sesi & Validasi
              </button>
            )}
            <button onClick={() => { handleCancelEditMapel(); setShowMapelModal(true); }} style={styles.btnMapel(isMobile)}>
              <Layers size={14} /> Mapel
            </button>
            <button onClick={() => navigate('/admin/teachers/galeri')} style={styles.btnGaleri(isMobile)} title="Galeri Dokumentasi Mengajar Tentor">
              <Camera size={14} /> Galeri Foto
            </button>
            <button onClick={() => setShowAddModal(true)} style={styles.btnAdd(isMobile)}>
              <Plus size={14} /> Tambah Guru
            </button>
          </div>
        </div>

        {/* HEADER */}
        <div style={styles.header(isMobile)}>
          <div>
            <h2 style={styles.pageTitle(isMobile)}><Users size={22} /> Daftar Guru</h2>
            <p style={styles.subtitle}>
              {teachers.length} guru terdaftar • {mapelList.length} mapel • 
              <span style={{color: '#10b981', fontWeight: 600}}> {teachers.filter(t => t.status === 'Aktif').length} aktif</span>
            </p>
          </div>
        </div>

        {/* STATS */}
        <div style={styles.statsRow(isMobile)}>
          <div style={styles.statMini}>
            <Users size={16} color="#3b82f6" />
            <div><h3>{teachers.length}</h3><span>Total Guru</span></div>
          </div>
          <div style={styles.statMini}>
            <BookOpen size={16} color="#8b5cf6" />
            <div><h3>{mapelList.length}</h3><span>Mapel</span></div>
          </div>
          <div style={styles.statMini}>
            <Briefcase size={16} color="#10b981" />
            <div><h3>{teachers.filter(t => t.status === 'Aktif').length}</h3><span>Aktif</span></div>
          </div>
          <div style={styles.statMini}>
            <BadgeCheck size={16} color="#f59e0b" />
            <div><h3>{teachers.filter(t => t.guruId).length}</h3><span>Memiliki ID</span></div>
          </div>
        </div>

        {/* FILTER */}
        <div style={styles.filterBar(isMobile)}>
          <div style={styles.searchBox}>
            <Search size={16} color="#94a3b8" />
            <input 
              placeholder="Cari nama, mapel, email, atau kode..." 
              value={searchTerm} 
              onChange={e => setSearchTerm(e.target.value)} 
              style={styles.searchInput} 
            />
            {searchTerm && <button onClick={() => setSearchTerm('')} style={styles.clearBtn}>✕</button>}
          </div>
          <button onClick={fetchAllData} style={styles.btnRefresh(isMobile)}>
            <RefreshCw size={14} /> {!isMobile && 'Refresh'}
          </button>
        </div>

        {/* TABLE */}
        <div style={styles.card}>
          {filtered.length === 0 ? (
            <div style={styles.emptyState}>
              <GraduationCap size={48} color="#94a3b8" />
              <p style={{fontWeight: 'bold', marginTop: 10}}>
                {searchTerm ? 'Tidak ada guru yang cocok.' : 'Belum ada guru terdaftar.'}
              </p>
            </div>
          ) : (
            <div style={{overflowX: 'auto'}}>
              <table style={styles.table}>
                <thead>
                  <tr style={styles.thr}>
                    <th style={styles.th}>#</th>
                    <th style={styles.th}>Foto</th>
                    <th style={styles.th}>Nama / ID</th>
                    <th style={styles.th}>Mapel / Kode</th>
                    <th style={styles.th}>Email</th>
                    <th style={styles.th}>Password</th>
                    <th style={styles.th}>Status</th>
                    <th style={styles.th}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((t, idx) => {
                    const mapels = getTeacherMapelList(t);
                    return (
                    <tr key={t.id} style={styles.tr}>
                      <td style={styles.td}>
                        <span style={styles.indexBadge}>{idx + 1}</span>
                      </td>
                      <td style={styles.td}>
                        {t.fotoUrl ? (
                          <img src={t.fotoUrl} alt={t.nama} style={styles.avatarImg} />
                        ) : (
                          <div style={styles.avatarPlaceholder}>{t.nama?.charAt(0) || 'G'}</div>
                        )}
                      </td>
                      <td style={styles.td}>
                        <div style={styles.nameCell}>
                          <div style={{fontWeight: 'bold', fontSize: 14}}>{t.nama}</div>
                          <div style={styles.idBadge}>
                            <Hash size={10} /> {t.guruId || 'Belum ada ID'}
                          </div>
                          <button
                            type="button"
                            disabled={togglingEcId === t.id}
                            onClick={() => handleTogglePengajarEC(t)}
                            style={{
                              marginTop: 4,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '3px 8px',
                              borderRadius: 999,
                              fontSize: 10,
                              fontWeight: 800,
                              cursor: 'pointer',
                              border: t.pengajarEnglishCourse ? '1px solid #10b981' : '1px dashed #cbd5e1',
                              background: t.pengajarEnglishCourse ? '#ecfdf5' : '#f8fafc',
                              color: t.pengajarEnglishCourse ? '#047857' : '#64748b',
                            }}
                            title={t.pengajarEnglishCourse
                              ? 'Klik untuk mencabut akses menu Tracker Pertemuan EC di akun tentor ini'
                              : 'Klik untuk mendaftarkan tentor ini sebagai pengajar English Course (membuka menu Tracker EC)'}
                          >
                            {t.pengajarEnglishCourse ? '🇬🇧 Pengajar EC ✓' : '+ Daftarkan EC'}
                          </button>
                        </div>
                      </td>
                      <td style={styles.td}>
                        {/* 🔥 Sekarang bisa nampilin LEBIH DARI 1 mapel per guru */}
                        <div style={styles.mapelCell}>
                          {mapels.length === 0 ? (
                            <span style={{ fontSize: 11, color: '#94a3b8' }}>Belum ada mapel</span>
                          ) : mapels.map((m, mi) => (
                            <div key={mi} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <span style={styles.mapelBadge}>{m.namaMapel}</span>
                              {m.kodeMapel && (
                                <span style={styles.kodeBadge}>
                                  <Tag size={10} /> {m.kodeMapel}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td style={styles.td}>
                        <div style={{fontSize: 11, color: '#475569', display:'flex', alignItems:'center', gap:4}}>
                          {t.email || '-'}
                          {t.email && (
                            <button 
                              onClick={() => copyToClipboard(t.email, `email-${t.id}`)}
                              style={styles.copyBtn}
                              title="Copy email"
                            >
                              <Copy size={10} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td style={styles.td}>
                        {showPasswordId === t.id ? (
                          <div style={styles.passwordVisible}>
                            <span style={{fontSize: 11, fontWeight: 600, color: '#ef4444'}}>
                              {t.passwordHint || t.password || 'Tidak ada'}
                            </span>
                            <button 
                              onClick={() => copyToClipboard(t.passwordHint || t.password || '', `pw-${t.id}`)}
                              style={styles.copyBtn}
                            >
                              <Copy size={10} />
                            </button>
                            <button 
                              onClick={() => setShowPasswordId(null)}
                              style={styles.copyBtn}
                            >
                              <EyeOff size={10} />
                            </button>
                          </div>
                        ) : (
                          <button 
                            onClick={() => setShowPasswordId(t.id)}
                            style={styles.btnShowPassword}
                          >
                            <Eye size={10} /> Lihat
                          </button>
                        )}
                        {copiedId === `pw-${t.id}` && (
                          <span style={styles.copiedBadge}>Disalin!</span>
                        )}
                      </td>
                      <td style={styles.td}>
                        <span style={styles.statusBadge(t.status)}>
                          {t.status || 'Aktif'}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <div style={styles.actionGroup}>
                          <button onClick={() => handleOpenEdit(t)} style={{...styles.btnAction, background: '#fef3c7', color: '#b45309'}}>
                            <Edit3 size={14} />
                          </button>
                          {t.email && (
                            <button 
                              onClick={() => handleResetPassword(t.email, t.nama)} 
                              disabled={resettingPassword} 
                              style={{...styles.btnAction, background: '#e0e7ff', color: '#3730a3'}}
                            >
                              <Key size={14} />
                            </button>
                          )}
                          {/* 🔥 DIPERBAIKI (sama seperti tombol di atas):
                              admin melihat riwayat sesi guru ini, bukan
                              menabrak halaman gaji yang terkunci. */}
                          {isOwnerSession() ? (
                            <button
                              onClick={() => navigate('/admin/teachers/salaries', { state: { teacher: t } })}
                              style={{...styles.btnAction, background: '#f0fdf4', color: '#166534'}}
                              title="Gaji & honor (Owner)"
                            >
                              <DollarSign size={14} />
                            </button>
                          ) : (
                            <button
                              onClick={() => navigate(`/admin/teachers/sesi?guru=${t.id}`)}
                              style={{...styles.btnAction, background: '#f0fdf4', color: '#166534'}}
                              title="Riwayat sesi & validasi guru ini"
                            >
                              <ClipboardCheck size={14} />
                            </button>
                          )}
                          <button
                            onClick={() => navigate(`/admin/teachers/galeri?guru=${t.id}`)}
                            style={{...styles.btnAction, background: '#f5f3ff', color: '#7c3aed'}}
                            title={`Lihat galeri foto mengajar ${t.nama}`}
                          >
                            <Camera size={14} />
                          </button>
                          <button 
                            onClick={() => handleDelete(t.id, t.nama)} 
                            disabled={deleting === t.id} 
                            style={{...styles.btnAction, background: '#fee2e2', color: '#ef4444', opacity: deleting === t.id ? 0.5 : 1}}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ============================================ */}
        {/* MODAL TAMBAH MAPEL */}
        {/* ============================================ */}
        {showMapelModal && (
          <div style={styles.overlay} onClick={() => { setShowMapelModal(false); handleCancelEditMapel(); }}>
            <div style={styles.modal(isMobile)} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={{margin:0}}><Layers size={18} /> {editingMapelId ? 'Edit Mapel' : 'Tambah Mapel Baru'}</h3>
                <button onClick={() => { setShowMapelModal(false); handleCancelEditMapel(); }} style={styles.btnClose}><X size={20} /></button>
              </div>
              <form onSubmit={handleAddMapel} style={styles.modalBody}>
                <div style={styles.formGroup}>
                  {!editingMapelId && (
                    <>
                      <label style={styles.formLabel}>Sumber mapel *</label>
                      <select
                        value={mapelForm.sumberKurikulum}
                        onChange={(e) => {
                          const v = e.target.value;
                          setMapelForm({
                            ...mapelForm,
                            sumberKurikulum: v,
                            namaMapel: v && v !== '__lokal' ? (namaKurikulum(v) || '') : '',
                            sadarLokal: false,
                          });
                        }}
                        style={styles.formInput}
                        required
                      >
                        <option value="">— pilih sumber mapel —</option>
                        {daftarMapelUntuk({}).filter((m) => !mapelList.some((x) => kodeKurikulumDariNama(x.namaMapel) === m.kode)).map((m) => (
                          <option key={m.kode} value={m.kode}>{m.nama} · Kurikulum Merdeka</option>
                        ))}
                        <option value="__lokal">🏷️ Program/lokal di luar peta (TKA, English Course, …)</option>
                      </select>
                      {mapelForm.sumberKurikulum === '__lokal' && (
                        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 11.5, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 10px', marginTop: 8 }}>
                          <input type="checkbox" checked={mapelForm.sadarLokal} onChange={(e) => setMapelForm({ ...mapelForm, sadarLokal: e.target.checked })} style={{ marginTop: 2 }} />
                          <span>Saya sadar mapel ini DI LUAR peta Kurikulum Merdeka: dipakai untuk program bimbel yang sah (TKA, English Course, dll.) dan akan ditandai "lokal" di daftar mapel.</span>
                        </label>
                      )}
                    </>
                  )}
                  <label style={{ ...styles.formLabel, marginTop: 8 }}>Nama Mapel *</label>
                  <input 
                    type="text" 
                    value={mapelForm.namaMapel} 
                    onChange={e => setMapelForm({...mapelForm, namaMapel: e.target.value})} 
                    style={styles.formInput} 
                    placeholder={mapelForm.sumberKurikulum === '__lokal' ? 'Contoh: TKA Penalaran Matematika, English Conversation' : 'Terisi otomatis dari sumber kurikulum yang dipilih'}
                    readOnly={!editingMapelId && !!mapelForm.sumberKurikulum && mapelForm.sumberKurikulum !== '__lokal'}
                    required 
                  />
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Deskripsi (Opsional)</label>
                  <input 
                    type="text" 
                    value={mapelForm.deskripsi} 
                    onChange={e => setMapelForm({...mapelForm, deskripsi: e.target.value})} 
                    style={styles.formInput} 
                    placeholder="Deskripsi singkat mapel"
                  />
                </div>
                <div style={styles.infoBox}>
                  <Sparkles size={14} color="#3b82f6" />
                  <span style={{fontSize: 12, color: '#64748b'}}>
                    {editingMapelId
                      ? <>Kode <strong>{mapelForm.kodeMapel}</strong> tetap sama, cuma nama & deskripsi yang berubah.</>
                      : 'Kode unik akan dibuat otomatis oleh sistem (MAPEL-XXX)'}
                  </span>
                </div>
                <div style={styles.modalFooter}>
                  {editingMapelId ? (
                    <button type="button" onClick={handleCancelEditMapel} style={styles.btnCancel}>Batal Edit</button>
                  ) : (
                    <button type="button" onClick={() => setShowMapelModal(false)} style={styles.btnCancel}>Tutup</button>
                  )}
                  <button type="submit" disabled={addingMapel} style={styles.btnSave}>
                    <Save size={16} /> {addingMapel ? 'Menyimpan...' : (editingMapelId ? 'Update Mapel' : 'Simpan Mapel')}
                  </button>
                </div>
              </form>

              {/* 🔥 BARU: daftar mapel yang sudah ada, sebelumnya sama sekali
                  tidak bisa dilihat/diedit/dihapus dari mana pun. */}
              <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #f1f5f9' }}>
                <h4 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: '#334155' }}>
                  📚 Mapel Terdaftar ({mapelList.length})
                </h4>
                <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {mapelList.length === 0 ? (
                    <p style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', padding: 12 }}>Belum ada mapel.</p>
                  ) : mapelList.map(m => {
                    const jumlahGuru = teachers.filter(t => t.mapelId === m.id || t.kodeMapel === m.kodeMapel || (t.mapelIds && t.mapelIds.includes(m.id))).length;
                    return (
                      <div key={m.id} style={{
                        display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px',
                        borderRadius: 8, border: editingMapelId === m.id ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                        background: editingMapelId === m.id ? '#eff6ff' : '#f8fafc',
                      }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#1e293b' }}>{m.namaMapel}</div>
                          <div style={{ fontSize: 9, color: '#94a3b8' }}>
                            {m.kodeMapel} {jumlahGuru > 0 && `• dipakai ${jumlahGuru} guru`}
                          </div>
                          <div style={{ fontSize: 9, marginTop: 2 }}>
                            {(() => {
                              const kodeKur = kodeKurikulumDariNama(m.namaMapel);
                              if (!kodeKur) {
                                return <span style={{ color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 99, padding: '0 6px' }}>LOKAL/PROGRAM — di luar peta kurikulum</span>;
                              }
                              const jumlahVarian = (varianGrup[kodeKur] || []).length;
                              return jumlahVarian > 1
                                ? <span style={{ color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 99, padding: '0 6px' }}>VARIAN ({jumlahVarian} entri) dari kurikulum {kodeKur} — gunakan satu saja</span>
                                : <span style={{ color: '#166534', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 99, padding: '0 6px' }}>kurikulum {kodeKur}</span>;
                            })()}
                          </div>
                        </div>
                        <button onClick={() => handleOpenEditMapel(m)} title="Edit mapel" style={{ background: '#fef3c7', color: '#b45309', border: 'none', padding: 6, borderRadius: 6, cursor: 'pointer', display: 'flex' }}>
                          <Edit3 size={12} />
                        </button>
                        <button
                          onClick={() => handleDeleteMapel(m)}
                          disabled={deletingMapel === m.id}
                          title="Hapus mapel"
                          style={{ background: '#fee2e2', color: '#ef4444', border: 'none', padding: 6, borderRadius: 6, cursor: 'pointer', display: 'flex', opacity: deletingMapel === m.id ? 0.5 : 1 }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 🔥 v1.5.4: PONDASI MAPEL v2 — panel migrasi katalog kanonik.
                  Owner: "ganti semua dan daftarin ulang … ini akar/pondasi".
                  Alur: Hitung Rencana (dry-run murni) → tinjau → ketik MIGRASI
                  → eksekusi batch (dokumen kanonik, guru, siswa, nonaktifkan
                  varian) → audit mapel.migrasi-v2. */}
              <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #f1f5f9' }}>
                <h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Database size={14} color="#7c3aed" /> Pondasi Mapel v2 — Migrasi ke Katalog Kanonik
                </h4>
                <p style={{ margin: '0 0 10px', fontSize: 11, color: '#64748b', lineHeight: 1.6 }}>
                  Merapikan SEMUA entri ke katalog kanonik (mapel sekolah Kurikulum Merdeka + subtes UTBK/SNBT
                  termasuk Penalaran Umum/PU + program lokal), memetakan ulang guru &amp; siswa ke kode baru, lalu
                  menonaktifkan varian lama. Klik <strong>Hitung Rencana</strong> dulu — <strong>tidak ada data yang
                  berubah</strong> sebelum Anda mengetik <strong>MIGRASI</strong>.
                </p>
                {!rencanaMigrasi ? (
                  <button
                    type="button"
                    onClick={hitungRencanaMigrasi}
                    disabled={sedangMigrasi === 'rencana'}
                    style={{ background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 14px', fontSize: 12, fontWeight: 700, cursor: sedangMigrasi === 'rencana' ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, opacity: sedangMigrasi === 'rencana' ? 0.6 : 1 }}
                  >
                    <ClipboardCheck size={14} /> {sedangMigrasi === 'rencana' ? 'Menghitung rencana…' : 'Hitung Rencana Migrasi (dry-run)'}
                  </button>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {[
                        { l: 'Entri kanonik hasil lebur', v: rencanaMigrasi.target.length, c: '#7c3aed' },
                        { l: 'Entri katalog baru (disemai)', v: rencanaMigrasi.entriBaru?.length ?? 0, c: '#166534' },
                        { l: 'Varian dinonaktifkan', v: rencanaMigrasi.nonaktif.length, c: '#b91c1c' },
                        { l: 'Dibiarkan (tak terpeta)', v: rencanaMigrasi.takTerpeta.length, c: '#b45309' },
                        { l: 'Guru diperiksa', v: rencanaMigrasi.jumlahGuru ?? '—', c: '#0369a1' },
                        { l: 'Siswa diperiksa', v: rencanaMigrasi.jumlahSiswa ?? '—', c: '#0369a1' },
                        { l: 'Modul/kuis dirapikan', v: rencanaMigrasi.modulDiubah ?? 0, c: '#0369a1' },
                        { l: 'Jadwal dirapikan', v: rencanaMigrasi.jadwalDiubah ?? 0, c: '#0369a1' },
                        { l: 'Laporan guru dirapikan', v: rencanaMigrasi.laporanDiubah ?? 0, c: '#0369a1' },
                        { l: 'Kode yatim diselamatkan', v: Object.keys(rencanaMigrasi.kodeYatim || {}).length, c: '#b45309' },
                      ].map((s) => (
                        <div key={s.l} style={{ border: `1px solid ${s.c}33`, background: `${s.c}0d`, borderRadius: 8, padding: '6px 10px', fontSize: 11 }}>
                          <span style={{ fontWeight: 800, color: s.c, fontSize: 14, marginRight: 4 }}>{s.v}</span>
                          <span style={{ color: '#475569' }}>{s.l}</span>
                        </div>
                      ))}
                    </div>
                    {Object.keys(rencanaMigrasi.kodeYatim || {}).length > 0 && (
                      <details style={{ fontSize: 11, color: '#475569' }}>
                        <summary style={{ cursor: 'pointer', fontWeight: 700, color: '#b45309' }}>
                          🧭 Kode yatim (dokumen registry sudah terhapus) akan dipetakan otomatis
                        </summary>
                        <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {Object.entries(rencanaMigrasi.kodeYatim).map(([lama, tujuan]) => (
                            <span key={lama} style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 99, padding: '1px 8px' }}>
                              <code style={{ fontSize: 9 }}>{lama}</code> → <code style={{ fontSize: 9, fontWeight: 700 }}>{tujuan}</code>
                              <span style={{ color: '#78716c' }}> ({rencanaMigrasi.petaNama?.[lama] || tujuan})</span>
                            </span>
                          ))}
                        </div>
                      </details>
                    )}
                    {(rencanaMigrasi.entriBaru?.length ?? 0) > 0 && (
                      <details style={{ fontSize: 11, color: '#475569' }}>
                        <summary style={{ cursor: 'pointer', fontWeight: 700, color: '#166534' }}>
                          🌱 {rencanaMigrasi.entriBaru.length} entri katalog akan DIBUAT baru (belum pernah terdaftar)
                        </summary>
                        <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {rencanaMigrasi.entriBaru.map((k) => (
                            <span key={k.kode} style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 99, padding: '1px 8px' }}>
                              {k.nama} <code style={{ fontSize: 9 }}>{k.kode}</code>
                            </span>
                          ))}
                        </div>
                      </details>
                    )}
                    <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                        <thead>
                          <tr style={{ background: '#f8fafc', position: 'sticky', top: 0 }}>
                            {['Kode kanonik', 'Nama baru', 'Dari entri lama', 'Varian dilebur'].map((h) => (
                              <th key={h} style={{ textAlign: 'left', padding: '6px 8px', color: '#64748b', fontWeight: 700, borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rencanaMigrasi.target.map((t) => (
                            <tr key={t.kode} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '5px 8px', fontFamily: 'monospace', color: '#7c3aed', fontWeight: 700 }}>{t.kode}</td>
                              <td style={{ padding: '5px 8px', color: '#1e293b' }}>{t.nama}{t.butuhUbahNama && <span style={{ marginLeft: 4, color: '#b45309' }}>(ganti nama)</span>}</td>
                              <td style={{ padding: '5px 8px', color: '#64748b' }}>{t.namaIndukLama || '—'} <span style={{ fontFamily: 'monospace', fontSize: 9 }}>{t.indukKodeLama}</span></td>
                              <td style={{ padding: '5px 8px', color: '#b91c1c' }}>{t.varianDinonaktifkan.length > 0 ? t.varianDinonaktifkan.map((v) => v.nama).join(', ') : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {rencanaMigrasi.takTerpeta.length > 0 && (
                      <div style={{ fontSize: 11, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 10px' }}>
                        ⚠️ {rencanaMigrasi.takTerpeta.length} entri tak dikenali katalog dan <strong>dibiarkan aktif apa adanya</strong> (tidak dihapus, tidak ditebak):{' '}
                        {rencanaMigrasi.takTerpeta.map((x) => x.nama || x.kodeLama).join(', ')}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        value={konfirmasiMigrasi}
                        onChange={(e) => setKonfirmasiMigrasi(e.target.value)}
                        placeholder='Ketik "MIGRASI" untuk konfirmasi'
                        style={{ ...styles.formInput, maxWidth: 240, fontFamily: 'monospace', letterSpacing: 2 }}
                      />
                      <button
                        type="button"
                        onClick={jalankanMigrasiMapel}
                        disabled={sedangMigrasi === 'jalan' || konfirmasiMigrasi.trim().toUpperCase() !== 'MIGRASI'}
                        style={{ background: '#b91c1c', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 14px', fontSize: 12, fontWeight: 800, cursor: sedangMigrasi === 'jalan' ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, opacity: (sedangMigrasi === 'jalan' || konfirmasiMigrasi.trim().toUpperCase() !== 'MIGRASI') ? 0.5 : 1 }}
                      >
                        <Database size={14} /> {sedangMigrasi === 'jalan' ? 'Migrasi berjalan…' : 'Jalankan Migrasi Sekarang'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setRencanaMigrasi(null); setKonfirmasiMigrasi(''); }}
                        disabled={sedangMigrasi === 'jalan'}
                        style={styles.btnCancel}
                      >
                        Tutup Rencana
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/* MODAL TAMBAH GURU */}
        {/* ============================================ */}
        {showAddModal && (
          <div style={styles.overlay} onClick={() => setShowAddModal(false)}>
            <div style={styles.modal(isMobile)} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={{margin:0}}><UserPlus size={18} /> Tambah Guru Baru</h3>
                <button onClick={() => setShowAddModal(false)} style={styles.btnClose}><X size={20} /></button>
              </div>
              <form onSubmit={handleAddTeacher} style={styles.modalBody}>
                
                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Nama Lengkap *</label>
                  <input 
                    type="text" 
                    value={addForm.nama} 
                    onChange={e => setAddForm({...addForm, nama: e.target.value})} 
                    style={styles.formInput} 
                    placeholder="Nama lengkap guru"
                    required 
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Mata Pelajaran * <span style={{ fontWeight: 400, color: '#94a3b8' }}>(bisa pilih lebih dari satu, mis. guru yang ngampu 2-3 mapel)</span></label>
                  <div style={styles.selectWithButton}>
                    <div style={{ flex: 1 }}>
                      <MapelMultiSelect
                        mapelList={mapelList}
                        selectedIds={addForm.mapelIds}
                        onChange={(ids) => setAddForm({ ...addForm, mapelIds: ids })}
                      />
                    </div>
                    <button 
                      type="button" 
                      onClick={() => setShowMapelModal(true)}
                      style={styles.btnAddMapel}
                      title="Tambah mapel baru"
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  {addForm.mapelIds.length > 0 && (
                    <div style={styles.infoBox}>
                      <Tag size={14} color="#3b82f6" />
                      <span style={{fontSize: 11, color: '#475569'}}>
                        Kode: <strong>{mapelList.filter(m => addForm.mapelIds.includes(m.id)).map(m => m.kodeMapel).join(', ')}</strong>
                      </span>
                    </div>
                  )}
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Email (Login) *</label>
                  <div style={styles.inputWithIcon}>
                    <Mail size={16} color="#94a3b8" />
                    <input 
                      type="email" 
                      value={addForm.email} 
                      onChange={e => setAddForm({...addForm, email: e.target.value})} 
                      style={styles.formInput} 
                      placeholder="guru@email.com" 
                      required 
                    />
                  </div>
                  <p style={styles.hintText}>Email akan digunakan untuk login. Pastikan email valid dan unik.</p>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Password *</label>
                  <div style={styles.inputWithIcon}>
                    <Lock size={16} color="#94a3b8" />
                    <input 
                      type="text" 
                      value={addForm.password} 
                      onChange={e => setAddForm({...addForm, password: e.target.value})} 
                      style={styles.formInput} 
                      placeholder="Minimal 6 karakter" 
                      required 
                    />
                  </div>
                  <p style={styles.hintText}>Password disimpan dan bisa dilihat admin.</p>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Nomor HP</label>
                  <div style={styles.inputWithIcon}>
                    <Phone size={16} color="#94a3b8" />
                    <input 
                      type="text" 
                      value={addForm.nohp} 
                      onChange={e => setAddForm({...addForm, nohp: e.target.value})} 
                      style={styles.formInput} 
                      placeholder="08xxx" 
                    />
                  </div>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Alamat</label>
                  <div style={styles.inputWithIcon}>
                    <MapPin size={16} color="#94a3b8" />
                    <input 
                      type="text" 
                      value={addForm.alamat} 
                      onChange={e => setAddForm({...addForm, alamat: e.target.value})} 
                      style={styles.formInput} 
                      placeholder="Alamat lengkap" 
                    />
                  </div>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Status</label>
                  <select 
                    value={addForm.status} 
                    onChange={e => setAddForm({...addForm, status: e.target.value})} 
                    style={styles.formSelect}
                  >
                    <option value="Aktif">✅ Aktif</option>
                    <option value="Cuti">🔕 Cuti</option>
                    <option value="Nonaktif">❌ Nonaktif</option>
                  </select>
                </div>

                <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 10, padding: '10px 12px', marginBottom: 14 }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: '#115e59', fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(addForm.pengajarEnglishCourse)}
                      onChange={e => setAddForm({ ...addForm, pengajarEnglishCourse: e.target.checked })}
                      style={{ marginTop: 2, accentColor: '#059669' }}
                    />
                    <span>
                      🇬🇧 Daftarkan sebagai Pengajar English Course (EC)
                      <div style={{ fontSize: 10.5, fontWeight: 400, color: '#0f766e', marginTop: 2 }}>
                        Hanya tentor yang dicentang yang melihat menu <b>Tracker Pertemuan EC (8x Sesi)</b> di portal guru.
                      </div>
                    </span>
                  </label>
                </div>

                <div style={styles.infoBox}>
                  <Shield size={14} color="#10b981" />
                  <span style={{fontSize: 12, color: '#166534'}}>
                    Guru akan mendapatkan kode unik otomatis: <strong>GURU-XXX</strong> (dijamin unik)
                  </span>
                </div>

                <div style={styles.modalFooter}>
                  <button type="button" onClick={() => setShowAddModal(false)} style={styles.btnCancel}>Batal</button>
                  <button type="submit" disabled={adding} style={styles.btnSave}>
                    <Save size={16} /> {adding ? 'Menyimpan...' : 'Simpan & Buat Akun'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================ */}
        {/* MODAL EDIT GURU */}
        {/* ============================================ */}
        {editModal && (
          <div style={styles.overlay} onClick={() => setEditModal(null)}>
            <div style={styles.modal(isMobile)} onClick={e => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <h3 style={{margin:0}}><Edit3 size={18} /> Edit Data Guru</h3>
                <button onClick={() => setEditModal(null)} style={styles.btnClose}><X size={20} /></button>
              </div>
              <div style={styles.modalBody}>
                
                {/* Foto */}
                <div style={styles.photoSection}>
                  <label style={styles.formLabel}>Foto Profil</label>
                  <div style={styles.photoContainer}>
                    {editForm.fotoUrl ? 
                      <img src={editForm.fotoUrl} alt="Foto" style={styles.photoPreview} /> :
                      <div style={styles.photoPlaceholder}><Camera size={32} color="#94a3b8" /></div>
                    }
                    <div style={styles.photoButtons}>
                      <label style={styles.btnPhotoUpload}>
                        <Upload size={14} /> {uploading ? '...' : 'Upload'}
                        <input type="file" accept="image/*" onChange={handleUploadPhoto} disabled={uploading} style={{display:'none'}} />
                      </label>
                      {editForm.fotoUrl && (
                        <button onClick={handleRemovePhoto} style={styles.btnPhotoRemove}>
                          <Trash2 size={14} /> Hapus
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* ID Guru (Readonly) */}
                <div style={{...styles.formGroup, background: '#f8fafc', padding: 10, borderRadius: 8}}>
                  <label style={styles.formLabel}>ID Guru (Unik)</label>
                  <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                    <Hash size={14} color="#3b82f6" />
                    <span style={{fontWeight: 'bold', fontSize: 14, color: '#1e293b'}}>
                      {editForm.guruId || 'Belum ada ID'}
                    </span>
                    {editForm.guruId && (
                      <button 
                        onClick={() => copyToClipboard(editForm.guruId, `guru-${editModal}`)}
                        style={styles.copyBtn}
                      >
                        <Copy size={12} />
                      </button>
                    )}
                  </div>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Nama Lengkap *</label>
                  <input 
                    type="text" 
                    value={editForm.nama} 
                    onChange={e => setEditForm({...editForm, nama: e.target.value})} 
                    style={styles.formInput} 
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Mata Pelajaran <span style={{ fontWeight: 400, color: '#94a3b8' }}>(bisa pilih lebih dari satu)</span></label>
                  <div style={styles.selectWithButton}>
                    <div style={{ flex: 1 }}>
                      <MapelMultiSelect
                        mapelList={mapelList}
                        selectedIds={editForm.mapelIds}
                        onChange={(ids) => setEditForm({ ...editForm, mapelIds: ids })}
                      />
                    </div>
                  </div>
                  {editForm.mapelIds.length > 0 && (
                    <div style={styles.infoBox}>
                      <Tag size={14} color="#3b82f6" />
                      <span style={{fontSize: 11, color: '#475569'}}>
                        Kode: <strong>{mapelList.filter(m => editForm.mapelIds.includes(m.id)).map(m => m.kodeMapel).join(', ')}</strong>
                      </span>
                    </div>
                  )}
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Email</label>
                  <input 
                    type="email" 
                    value={editForm.email} 
                    onChange={e => setEditForm({...editForm, email: e.target.value})} 
                    style={styles.formInput} 
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Password Baru (Opsional)</label>
                  <input 
                    type="text" 
                    value={editForm.password} 
                    onChange={e => setEditForm({...editForm, password: e.target.value})} 
                    style={styles.formInput} 
                    placeholder="Isi untuk reset password" 
                  />
                  <p style={styles.hintText}>Password baru akan disimpan & email reset dikirim.</p>
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Nomor HP</label>
                  <input 
                    type="text" 
                    value={editForm.nohp} 
                    onChange={e => setEditForm({...editForm, nohp: e.target.value})} 
                    style={styles.formInput} 
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Alamat</label>
                  <input 
                    type="text" 
                    value={editForm.alamat} 
                    onChange={e => setEditForm({...editForm, alamat: e.target.value})} 
                    style={styles.formInput} 
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.formLabel}>Status</label>
                  <select 
                    value={editForm.status} 
                    onChange={e => setEditForm({...editForm, status: e.target.value})} 
                    style={styles.formSelect}
                  >
                    <option value="Aktif">✅ Aktif</option>
                    <option value="Cuti">🔕 Cuti</option>
                    <option value="Nonaktif">❌ Nonaktif</option>
                  </select>
                </div>

                <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: 10, padding: '10px 12px', marginBottom: 14 }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: '#115e59', fontWeight: 700 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(editForm.pengajarEnglishCourse)}
                      onChange={e => setEditForm({ ...editForm, pengajarEnglishCourse: e.target.checked })}
                      style={{ marginTop: 2, accentColor: '#059669' }}
                    />
                    <span>
                      🇬🇧 Pengajar English Course (Aktifkan Menu Tracker EC)
                      <div style={{ fontSize: 10.5, fontWeight: 400, color: '#0f766e', marginTop: 2 }}>
                        Menu <b>Tracker Pertemuan EC (8x Sesi)</b> hanya muncul jika dicentang Admin di sini.
                      </div>
                    </span>
                  </label>
                </div>

                <div style={styles.modalFooter}>
                  <button onClick={() => setEditModal(null)} style={styles.btnCancel}>Batal</button>
                  <button onClick={handleSaveEdit} disabled={saving || uploading} style={styles.btnSave}>
                    <Save size={16} /> {saving ? '...' : 'Simpan'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
      <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
    </div>
  );
};

// ============================================
// STYLES
// ============================================
const styles = {
  wrapper: { display: 'flex', background: '#f8fafc', minHeight: '100vh' },
  mainContent: (m) => ({ 
    marginLeft: m ? '0' : '250px', 
    padding: m ? '15px' : '30px', 
    width: '100%', 
    boxSizing: 'border-box', 
    transition: '0.3s' 
  }),
  toast: { 
    position: 'fixed', top: 20, right: 20, zIndex: 9999, 
    padding: '12px 20px', borderRadius: 12, 
    fontWeight: 'bold', fontSize: 14, 
    boxShadow: '0 10px 30px rgba(0,0,0,0.2)', 
    color: 'white' 
  },
  loadingState: { textAlign: 'center', padding: 80 },
  spinner: { 
    width: 40, height: 40, 
    border: '4px solid #f3e8ff', borderTop: '4px solid #673ab7', 
    borderRadius: '50%', animation: 'spin 1s linear infinite', 
    margin: '0 auto 15px' 
  },
  
  // Breadcrumb
  breadcrumb: (m) => ({ 
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
    marginBottom: 20, flexDirection: m ? 'column' : 'row', gap: m ? 8 : 0 
  }),
  breadcrumbTrail: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 },
  breadcrumbActions: (_m) => ({ display: 'flex', gap: 8, flexWrap: 'wrap' }),
  
  // Buttons
  btnSchedule: (m) => ({ 
    background: '#e0e7ff', color: '#3730a3', border: '1px solid #c7d2fe', 
    padding: m ? '6px 10px' : '8px 12px', borderRadius: 8, cursor: 'pointer', 
    fontWeight: 600, fontSize: m ? 11 : 12, display: 'flex', alignItems: 'center', gap: 4 
  }),
  btnSalary: (m) => ({ 
    background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', 
    padding: m ? '6px 10px' : '8px 12px', borderRadius: 8, cursor: 'pointer', 
    fontWeight: 600, fontSize: m ? 11 : 12, display: 'flex', alignItems: 'center', gap: 4 
  }),
  btnMapel: (m) => ({ 
    background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', 
    padding: m ? '6px 10px' : '8px 12px', borderRadius: 8, cursor: 'pointer', 
    fontWeight: 600, fontSize: m ? 11 : 12, display: 'flex', alignItems: 'center', gap: 4 
  }),
  btnGaleri: (m) => ({ 
    background: '#f5f3ff', color: '#7c3aed', border: '1px solid #ddd6fe', 
    padding: m ? '6px 10px' : '8px 12px', borderRadius: 8, cursor: 'pointer', 
    fontWeight: 600, fontSize: m ? 11 : 12, display: 'flex', alignItems: 'center', gap: 4 
  }),
  btnAdd: (m) => ({ 
    background: '#3b82f6', color: 'white', border: 'none', 
    padding: m ? '6px 10px' : '8px 12px', borderRadius: 8, cursor: 'pointer', 
    fontWeight: 600, fontSize: m ? 11 : 12, display: 'flex', alignItems: 'center', gap: 4 
  }),
  btnAddMapel: {
    padding: '8px 12px', background: '#10b981', color: 'white', 
    border: 'none', borderRadius: 8, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center'
  },
  selectWithButton: {
    display: 'flex', gap: 8, alignItems: 'flex-start'
  },
  
  // Header
  header: (m) => ({ 
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
    marginBottom: 20, flexDirection: m ? 'column' : 'row', gap: m ? 10 : 0 
  }),
  pageTitle: (m) => ({ 
    margin: 0, color: '#1e293b', fontSize: m ? 18 : 22, 
    display: 'flex', alignItems: 'center', gap: 8 
  }),
  subtitle: { color: '#64748b', marginTop: 4, fontSize: 13 },
  
  // Stats
  statsRow: (m) => ({ display: 'flex', gap: m ? 8 : 15, marginBottom: 20, flexWrap: 'wrap' }),
  statMini: { 
    flex: 1, minWidth: 80, background: 'white', padding: 12, borderRadius: 12, 
    display: 'flex', alignItems: 'center', gap: 10, 
    boxShadow: '0 2px 4px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9' 
  },
  
  // Filter
  filterBar: (m) => ({ display: 'flex', gap: 10, marginBottom: 20, flexDirection: m ? 'column' : 'row' }),
  searchBox: { 
    flex: 2, display: 'flex', alignItems: 'center', gap: 8, 
    background: 'white', padding: '10px 15px', borderRadius: 10, 
    border: '1px solid #e2e8f0' 
  },
  searchInput: { border: 'none', outline: 'none', width: '100%', fontSize: 14, background: 'transparent' },
  clearBtn: { background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 16 },
  btnRefresh: (_m) => ({ 
    background: 'white', border: '1px solid #e2e8f0', padding: '10px 15px', 
    borderRadius: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, 
    fontSize: 13, color: '#64748b' 
  }),
  
  // Table
  card: { 
    background: 'white', borderRadius: 14, 
    boxShadow: '0 2px 8px rgba(0,0,0,0.04)', border: '1px solid #f1f5f9', 
    overflow: 'hidden' 
  },
  emptyState: { textAlign: 'center', padding: 60, color: '#94a3b8' },
  table: { width: '100%', borderCollapse: 'collapse', minWidth: 900 },
  thr: { background: '#f8fafc', textAlign: 'left' },
  th: { 
    padding: '10px 12px', fontSize: 10, color: '#64748b', 
    fontWeight: 800, textTransform: 'uppercase', borderBottom: '2px solid #f1f5f9' 
  },
  tr: { borderBottom: '1px solid #f1f5f9', transition: '0.2s' },
  td: { padding: '10px 12px', fontSize: 12, verticalAlign: 'middle' },
  
  // Cells
  indexBadge: { 
    display: 'inline-block', width: 24, height: 24, 
    background: '#f1f5f9', borderRadius: '50%', 
    textAlign: 'center', lineHeight: '24px', fontSize: 11, 
    fontWeight: 600, color: '#64748b' 
  },
  avatarImg: { width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' },
  avatarPlaceholder: { 
    width: 36, height: 36, borderRadius: '50%', background: '#673ab7', 
    color: 'white', display: 'flex', alignItems: 'center', 
    justifyContent: 'center', fontWeight: 'bold', fontSize: 14 
  },
  nameCell: { display: 'flex', flexDirection: 'column', gap: 2 },
  idBadge: { 
    display: 'inline-flex', alignItems: 'center', gap: 3, 
    fontSize: 9, color: '#3b82f6', background: '#eef2ff', 
    padding: '1px 6px', borderRadius: 10, fontWeight: 600,
    width: 'fit-content'
  },
  mapelCell: { display: 'flex', flexDirection: 'column', gap: 4 },
  mapelBadge: { 
    padding: '3px 8px', borderRadius: 10, fontSize: 11, 
    fontWeight: 'bold', background: '#e0e7ff', color: '#3730a3',
    width: 'fit-content'
  },
  kodeBadge: { 
    display: 'inline-flex', alignItems: 'center', gap: 3, 
    fontSize: 9, color: '#8b5cf6', background: '#ede9fe', 
    padding: '1px 6px', borderRadius: 10, fontWeight: 600,
    width: 'fit-content'
  },
  statusBadge: (s) => ({ 
    padding: '3px 8px', borderRadius: 10, fontSize: 10, 
    fontWeight: 'bold', 
    background: s === 'Aktif' ? '#dcfce7' : s === 'Cuti' ? '#fef3c7' : '#fee2e2', 
    color: s === 'Aktif' ? '#166534' : s === 'Cuti' ? '#b45309' : '#ef4444' 
  }),
  actionGroup: { display: 'flex', gap: 4, flexWrap: 'wrap' },
  btnAction: { 
    background: '#f1f5f9', color: '#475569', border: 'none', 
    padding: '6px', borderRadius: 8, cursor: 'pointer', 
    display: 'flex', alignItems: 'center', justifyContent: 'center' 
  },
  btnShowPassword: {
    background: '#f1f5f9', border: '1px solid #e2e8f0',
    padding: '4px 8px', borderRadius: 6, cursor: 'pointer',
    fontSize: 10, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4
  },
  passwordVisible: {
    display: 'flex', alignItems: 'center', gap: 4
  },
  copyBtn: {
    background: 'none', border: 'none', cursor: 'pointer',
    color: '#94a3b8', padding: 0, display: 'flex', alignItems: 'center'
  },
  copiedBadge: {
    fontSize: 8, color: '#10b981', marginLeft: 4
  },
  
  // Modal
  overlay: { 
    position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', 
    background: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', 
    alignItems: 'center', zIndex: 2000, backdropFilter: 'blur(2px)' 
  },
  modal: (m) => ({ 
    background: 'white', padding: m ? 20 : 30, borderRadius: 20, 
    width: m ? '95%' : '550px', maxHeight: '90vh', overflowY: 'auto' 
  }),
  modalHeader: { 
    display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
    marginBottom: 20, borderBottom: '1px solid #f1f5f9', paddingBottom: 15 
  },
  btnClose: { background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: '#e74c3c' },
  modalBody: { display: 'flex', flexDirection: 'column', gap: 15 },
  
  // Form
  formGroup: { display: 'flex', flexDirection: 'column', gap: 6 },
  formLabel: { fontSize: 12, fontWeight: 'bold', color: '#64748b' },
  inputWithIcon: { 
    display: 'flex', alignItems: 'center', gap: 8, 
    background: '#f8fafc', padding: '10px 12px', borderRadius: 10, 
    border: '1px solid #e2e8f0' 
  },
  formInput: { 
    border: 'none', outline: 'none', background: 'transparent', 
    width: '100%', fontSize: 14, padding: 0 
  },
  formSelect: { 
    padding: '10px', borderRadius: 10, border: '1px solid #e2e8f0', 
    fontSize: 14, background: 'white', width: '100%'
  },
  hintText: { fontSize: 9, color: '#94a3b8', marginTop: 2 },
  infoBox: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '8px 12px', borderRadius: 8,
    background: '#f8fafc', border: '1px solid #e2e8f0'
  },
  modalFooter: { 
    display: 'flex', gap: 10, marginTop: 12 
  },
  btnCancel: { 
    flex: 1, padding: 10, background: '#f1f5f9', 
    border: 'none', borderRadius: 8, cursor: 'pointer', 
    fontWeight: 600, color: '#64748b' 
  },
  btnSave: { 
    flex: 2, padding: 10, background: '#3b82f6', color: 'white', 
    border: 'none', borderRadius: 8, cursor: 'pointer', 
    fontWeight: 600, display: 'flex', alignItems: 'center', 
    justifyContent: 'center', gap: 6 
  },
  
  // Photo
  photoSection: { textAlign: 'center', marginBottom: 10 },
  photoContainer: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 },
  photoPreview: { 
    width: 80, height: 80, borderRadius: '50%', objectFit: 'cover', 
    border: '3px solid #3b82f6' 
  },
  photoPlaceholder: { 
    width: 80, height: 80, borderRadius: '50%', background: '#f1f5f9', 
    display: 'flex', alignItems: 'center', justifyContent: 'center' 
  },
  photoButtons: { display: 'flex', gap: 8 },
  btnPhotoUpload: { 
    background: '#3b82f6', color: 'white', padding: '5px 12px', 
    borderRadius: 6, fontSize: 11, cursor: 'pointer', 
    display: 'flex', alignItems: 'center', gap: 4 
  },
  btnPhotoRemove: { 
    background: '#ef4444', color: 'white', padding: '5px 12px', 
    borderRadius: 6, fontSize: 11, cursor: 'pointer', 
    display: 'flex', alignItems: 'center', gap: 4 
  },
};

export default TeacherList;