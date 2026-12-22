// src/data/elearningRegulerSmp8Data.js
// Katalog Resmi E-Learning Reguler SMP Kelas 8 (5 Mapel · 27 Bab · 122 Subbab · 247 Hal PDF HD · 1.025 Soal Master)
// Seluruh PDF per bab disimpan di Supabase Storage (bucket materi-bimbel).

export const ELEARNING_SMP8_MAPEL = [
  {
    "kode": "mtk",
    "nama": "Matematika",
    "judulKartu": "Matematika Kelas 8",
    "deskripsi": "Bilangan berpangkat, Pythagoras, PLSV/PtLSV, relasi & fungsi, PGL & statistika.",
    "emoji": "📐",
    "ikon": "Triangle",
    "warna": "#2563eb",
    "warnaTua": "#1d4ed8",
    "gradHeader": "linear-gradient(135deg, #dbeafe 0%, #eff6ff 100%)",
    "badgeBg": "#eff6ff",
    "border": "#bfdbfe",
    "matchKeys": [
      "matematika",
      "mtk",
      "numerasi"
    ],
    "jumlahBab": 6,
    "babs": [
      {
        "babId": "smp8-mtk-bab-01",
        "mapelKode": "mtk",
        "kelas": 8,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Bilangan Berpangkat & Bentuk Akar",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Bilangan Berpangkat Bulat (Positif, Nol & Negatif)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "5 Sifat Operasi Bilangan Berpangkat",
            "halaman": 2
          },
          {
            "huruf": "C-D",
            "judul": "Bentuk Akar, Operasi & Merasionalkan Penyebut",
            "halaman": 3
          },
          {
            "huruf": "E",
            "judul": "Notasi Ilmiah (Bentuk Baku)",
            "halaman": 4
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-8/bab-01/pdf/smp8-mtk-bab01-bilangan-berpangkat-bentuk-akar.pdf?v=20261222",
        "halamanLatihan": 6,
        "halamanKunci": 8,
        "storagePath": "materi/matematika/kelas-8/bab-01/pdf/smp8-mtk-bab01-bilangan-berpangkat-bentuk-akar.pdf",
        "fileSizeMB": 1.97
      },
      {
        "babId": "smp8-mtk-bab-02",
        "mapelKode": "mtk",
        "kelas": 8,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Teorema Pythagoras",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Konsep & Rumus Dasar Teorema Pythagoras",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Tripel Pythagoras & Menentukan Jenis Segitiga",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Segitiga Siku-Siku Istimewa (45° dan 30°–60°)",
            "halaman": 3
          },
          {
            "huruf": "D-E",
            "judul": "Penerapan Pythagoras (2D/3D) & Rumus Jarak Dua Titik",
            "halaman": 4
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-8/bab-02/pdf/smp8-mtk-bab02-teorema-pythagoras.pdf?v=20261222",
        "halamanLatihan": 6,
        "halamanKunci": 8,
        "storagePath": "materi/matematika/kelas-8/bab-02/pdf/smp8-mtk-bab02-teorema-pythagoras.pdf",
        "fileSizeMB": 1.68
      },
      {
        "babId": "smp8-mtk-bab-03",
        "mapelKode": "mtk",
        "kelas": 8,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Persamaan & Pertidaksamaan Linier Satu Variabel",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A-B",
            "judul": "Konsep & Penyelesaian PLSV (Termasuk Pecahan!)",
            "halaman": 2
          },
          {
            "huruf": "C-D",
            "judul": "Konsep PtLSV, Garis Bilangan & Aturan Balik Tanda",
            "halaman": 3
          },
          {
            "huruf": "E",
            "judul": "Aplikasi Soal Cerita PLSV & PtLSV",
            "halaman": 3
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-8/bab-03/pdf/smp8-mtk-bab03-persamaan-pertidaksamaan-linier-satu-variabel.pdf?v=20261222",
        "halamanLatihan": 5,
        "halamanKunci": 7,
        "storagePath": "materi/matematika/kelas-8/bab-03/pdf/smp8-mtk-bab03-persamaan-pertidaksamaan-linier-satu-variabel.pdf",
        "fileSizeMB": 2.08
      },
      {
        "babId": "smp8-mtk-bab-04",
        "mapelKode": "mtk",
        "kelas": 8,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Relasi Dan Fungsi",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A-B",
            "judul": "Relasi, Syarat Fungsi, Domain, Kodomain & Range",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Menghitung Nilai & Rumus Fungsi Linear f(x) = ax + b",
            "halaman": 2
          },
          {
            "huruf": "D-E",
            "judul": "Banyak Pemetaan, Korespondensi Satu-Satu & Aplikasi Tarif",
            "halaman": 3
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-8/bab-04/pdf/smp8-mtk-bab04-relasi-dan-fungsi.pdf?v=20261222",
        "halamanLatihan": 5,
        "halamanKunci": 7,
        "storagePath": "materi/matematika/kelas-8/bab-04/pdf/smp8-mtk-bab04-relasi-dan-fungsi.pdf",
        "fileSizeMB": 1.85
      },
      {
        "babId": "smp8-mtk-bab-05",
        "mapelKode": "mtk",
        "kelas": 8,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "Persamaan Garis Lurus (PGL)",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Grafik PGL & Trik Mengubah Grafik Menjadi Persamaan",
            "halaman": 2
          },
          {
            "huruf": "B-C",
            "judul": "Gradien (m) & Hubungan Dua Garis (Sejajar vs Tegak Lurus)",
            "halaman": 2
          },
          {
            "huruf": "D-E",
            "judul": "Menyusun PGL & Trik Kilat Sejajar / Tegak Lurus",
            "halaman": 3
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-8/bab-05/pdf/smp8-mtk-bab05-persamaan-garis-lurus-pgl.pdf?v=20261222",
        "halamanLatihan": 5,
        "halamanKunci": 7,
        "storagePath": "materi/matematika/kelas-8/bab-05/pdf/smp8-mtk-bab05-persamaan-garis-lurus-pgl.pdf",
        "fileSizeMB": 1.62
      },
      {
        "babId": "smp8-mtk-bab-06",
        "mapelKode": "mtk",
        "kelas": 8,
        "semester": 2,
        "babNomor": 6,
        "judulBab": "Statistika",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Mean (Rata-Rata), Nilai Susulan & Mean Gabungan",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Median (Nilai Tengah) & Modus",
            "halaman": 2
          },
          {
            "huruf": "C-E",
            "judul": "Kuartil, Jangkauan, Simpangan Kuartil & Analisis Data",
            "halaman": 3
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-8/bab-06/pdf/smp8-mtk-bab06-statistika.pdf?v=20261222",
        "halamanLatihan": 5,
        "halamanKunci": 7,
        "storagePath": "materi/matematika/kelas-8/bab-06/pdf/smp8-mtk-bab06-statistika.pdf",
        "fileSizeMB": 1.83
      }
    ]
  },
  {
    "kode": "ipa",
    "nama": "IPA",
    "judulKartu": "IPA Kelas 8",
    "deskripsi": "Sel, struktur tubuh, usaha-energi-pesawat sederhana, getaran-cahaya, zat & struktur bumi.",
    "emoji": "🔬",
    "ikon": "Atom",
    "warna": "#059669",
    "warnaTua": "#047857",
    "gradHeader": "linear-gradient(135deg, #d1fae5 0%, #ecfdf5 100%)",
    "badgeBg": "#ecfdf5",
    "border": "#a7f3d0",
    "matchKeys": [
      "ipa",
      "sains",
      "ilmu pengetahuan alam"
    ],
    "jumlahBab": 6,
    "babs": [
      {
        "babId": "smp8-ipa-bab-01",
        "mapelKode": "ipa",
        "kelas": 8,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Pengenalan Sel",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Sejarah Penemuan & Teori Sel",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Mikroskop & Perhitungan Perbesaran Total",
            "halaman": 2
          },
          {
            "huruf": "C-D",
            "judul": "Organel Sel, Fungsi & Perbedaan Sel Hewan vs Sel Tumbuhan",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Spesialisasi Sel, Organisasi Kehidupan & Sel Punca (Stem Cell)",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-8/bab-01/pdf/smp8-ipa-bab01-pengenalan-sel.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 9,
        "storagePath": "materi/ipa/kelas-8/bab-01/pdf/smp8-ipa-bab01-pengenalan-sel.pdf",
        "fileSizeMB": 2.05
      },
      {
        "babId": "smp8-ipa-bab-02",
        "mapelKode": "ipa",
        "kelas": 8,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Struktur Dan Fungsi Tubuh Makhluk Hidup",
        "jumlahHalaman": 10,
        "estimasiMenit": 20,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Nutrisi Makanan, Uji Bahan & Membaca Label Gizi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Sistem Pencernaan Manusia",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Sistem Peredaran Darah Manusia",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Sistem Pernapasan Manusia",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Sistem Ekskresi & Pola Hidup Sehat",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-8/bab-02/pdf/smp8-ipa-bab02-struktur-dan-fungsi-tubuh-makhluk-hidup.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 10,
        "storagePath": "materi/ipa/kelas-8/bab-02/pdf/smp8-ipa-bab02-struktur-dan-fungsi-tubuh-makhluk-hidup.pdf",
        "fileSizeMB": 1.97
      },
      {
        "babId": "smp8-ipa-bab-03",
        "mapelKode": "ipa",
        "kelas": 8,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Usaha, Energi, Dan Pesawat Sederhana",
        "jumlahHalaman": 5,
        "estimasiMenit": 10,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Usaha (Work) & Daya (Power)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Energi Kinetik, Potensial & Hukum Kekekalan Energi Mekanik",
            "halaman": 1
          },
          {
            "huruf": "C",
            "judul": "Tuas / Pengungkit (Jenis I, II, dan III)",
            "halaman": 1
          },
          {
            "huruf": "D",
            "judul": "Katrol, Bidang Miring & Roda Berporos",
            "halaman": 1
          },
          {
            "huruf": "E",
            "judul": "Pesawat Sederhana pada Tubuh Manusia",
            "halaman": 1
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-8/bab-03/pdf/smp8-ipa-bab03-usaha-energi-dan-pesawat-sederhana.pdf",
        "halamanLatihan": 3,
        "halamanKunci": 5,
        "storagePath": "materi/ipa/kelas-8/bab-03/pdf/smp8-ipa-bab03-usaha-energi-dan-pesawat-sederhana.pdf",
        "fileSizeMB": 1.27
      },
      {
        "babId": "smp8-ipa-bab-04",
        "mapelKode": "ipa",
        "kelas": 8,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Getaran, Gelombang, Dan Cahaya",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Getaran, Periode (T) & Frekuensi (f)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Gelombang Transversal & Longitudinal",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Bunyi, Resonansi, Sonar & Pendengaran",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Sifat Cahaya, Cermin & Lensa",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Mata Manusia, Cacat Mata & Alat Optik",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-8/bab-04/pdf/smp8-ipa-bab04-getaran-gelombang-dan-cahaya.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 9,
        "storagePath": "materi/ipa/kelas-8/bab-04/pdf/smp8-ipa-bab04-getaran-gelombang-dan-cahaya.pdf",
        "fileSizeMB": 1.78
      },
      {
        "babId": "smp8-ipa-bab-05",
        "mapelKode": "ipa",
        "kelas": 8,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "Unsur, Senyawa, Dan Campuran",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Unsur, Aturan Berzelius & Jenis-Jenis Unsur",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Senyawa & Menghitung Atom dalam Rumus Kimia",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Campuran — Larutan, Koloid & Suspensi",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Larutan Asam, Basa & Garam",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "6 Metode Pemisahan Campuran (Prinsip Kerja & Aplikasi)",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-8/bab-05/pdf/smp8-ipa-bab05-unsur-senyawa-dan-campuran.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 9,
        "storagePath": "materi/ipa/kelas-8/bab-05/pdf/smp8-ipa-bab05-unsur-senyawa-dan-campuran.pdf",
        "fileSizeMB": 1.95
      },
      {
        "babId": "smp8-ipa-bab-06",
        "mapelKode": "ipa",
        "kelas": 8,
        "semester": 2,
        "babNomor": 6,
        "judulBab": "Struktur Bumi Dan Perkembangannya",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Lapisan Struktur Bumi (Kerak, Mantel & Inti)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Teori Lempeng Tektonik & Pergerakannya",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Gempa Bumi & Tsunami",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Gunung Berapi & Cincin Api Pasifik (Ring of Fire)",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Mitigasi Bencana Geologi & Status Gunung Api",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-8/bab-06/pdf/smp8-ipa-bab06-struktur-bumi-dan-perkembangannya.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 9,
        "storagePath": "materi/ipa/kelas-8/bab-06/pdf/smp8-ipa-bab06-struktur-bumi-dan-perkembangannya.pdf",
        "fileSizeMB": 2.63
      }
    ]
  },
  {
    "kode": "bind",
    "nama": "Bahasa Indonesia",
    "judulKartu": "Bahasa Indonesia Kelas 8",
    "deskripsi": "Teks LHO, iklan-slogan-poster, artikel ilmiah populer, resensi fiksi, puisi & pidato.",
    "emoji": "📖",
    "ikon": "BookOpen",
    "warna": "#ea580c",
    "warnaTua": "#c2410c",
    "gradHeader": "linear-gradient(135deg, #ffedd5 0%, #fff7ed 100%)",
    "badgeBg": "#fff7ed",
    "border": "#fed7aa",
    "matchKeys": [
      "bind",
      "bahasa indonesia",
      "b. indonesia",
      "b.indonesia",
      "b. indo",
      "b.indo",
      "b_indo",
      "bindo",
      "indonesia",
      "indo",
      "literasi",
      "lit"
    ],
    "jumlahBab": 6,
    "babs": [
      {
        "babId": "smp8-bind-bab-01",
        "mapelKode": "bind",
        "kelas": 8,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Menulis Teks Laporan Hasil Observasi (LHO)",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat LHO, Topik, Dan Gagasan Utama",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Data, Fakta, Dan Objektivitas Dalam LHO",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Struktur Baku Teks Laporan Hasil Observasi",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Paragraf Deskripsi VS Eksposisi & Kaidah EYD Edisi V",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Wacana Literasi Utuh & Bedah LHO",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-8/bab-01/pdf/smp8-bind-bab01-menulis-teks-laporan-hasil-observasi-lho.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/bahasa-indonesia/kelas-8/bab-01/pdf/smp8-bind-bab01-menulis-teks-laporan-hasil-observasi-lho.pdf",
        "fileSizeMB": 3.68
      },
      {
        "babId": "smp8-bind-bab-02",
        "mapelKode": "bind",
        "kelas": 8,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Membuat Iklan, Slogan, Dan Poster",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat Iklan Komersial VS Nonkomersial",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Anatomi Iklan Efektif & Menyimpulkan Pesan",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Slogan Dan Poster (perbedaan Tegas)",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Kaidah Kebahasaan — Kalimat Persuasif VS Imperatif",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Wacana Literasi Multimodal & Bedah Kampanye",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-8/bab-02/pdf/smp8-bind-bab02-membuat-iklan-slogan-dan-poster.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/bahasa-indonesia/kelas-8/bab-02/pdf/smp8-bind-bab02-membuat-iklan-slogan-dan-poster.pdf",
        "fileSizeMB": 3.46
      },
      {
        "babId": "smp8-bind-bab-03",
        "mapelKode": "bind",
        "kelas": 8,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Menulis Artikel Ilmiah Populer",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat Dan 4 Ciri Khas Artikel Ilmiah Populer",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Fakta, Opini, Dan 3 Cara Mengumpulkan Data",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kalimat Perbandingan Dan Kalimat Analogi",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Sinonim, Antonim, Dan Kata Baku EYD Edisi V",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Wacana Literasi Utuh & Bedah Artikel Ilmiah Populer",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-8/bab-03/pdf/smp8-bind-bab03-menulis-artikel-ilmiah-populer.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 9,
        "storagePath": "materi/bahasa-indonesia/kelas-8/bab-03/pdf/smp8-bind-bab03-menulis-artikel-ilmiah-populer.pdf",
        "fileSizeMB": 3.35
      },
      {
        "babId": "smp8-bind-bab-04",
        "mapelKode": "bind",
        "kelas": 8,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Mengulas Karya Fiksi (resensi)",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Mengenal Karya Fiksi & Perbedaannya Dengan Nonfiksi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Enam Unsur Intrinsik Karya Fiksi Lengkap",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Penilaian Karya Fiksi & Struktur Resensi",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Makna Denotasi VS Konotasi Dalam Karya Fiksi",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Wacana Literasi Utuh — Cerpen Mini & Resensi Lengkap",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-8/bab-04/pdf/smp8-bind-bab04-mengulas-karya-fiksi-resensi.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/bahasa-indonesia/kelas-8/bab-04/pdf/smp8-bind-bab04-mengulas-karya-fiksi-resensi.pdf",
        "fileSizeMB": 3.46
      },
      {
        "babId": "smp8-bind-bab-05",
        "mapelKode": "bind",
        "kelas": 8,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "Menciptakan Puisi",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Unsur Fisik Dan Unsur Batin Puisi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Membandingkan Puisi Diafan VS Puisi Prismatis",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Majas Metafora, Simile, Dan Repetisi Dalam Puisi",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Menciptakan Puisi & Teknik Deklamasi (tanda Jeda)",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Wacana Literasi Sastra Utuh — Bedah Puisi Diafan VS Prismatis",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-8/bab-05/pdf/smp8-bind-bab05-menciptakan-puisi.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/bahasa-indonesia/kelas-8/bab-05/pdf/smp8-bind-bab05-menciptakan-puisi.pdf",
        "fileSizeMB": 3.14
      },
      {
        "babId": "smp8-bind-bab-06",
        "mapelKode": "bind",
        "kelas": 8,
        "semester": 2,
        "babNomor": 6,
        "judulBab": "Menulis Teks Pidato",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat Dan 3 Struktur Baku Teks Pidato",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Fakta, Data, Dan Kata-kata Ilmiah Dalam Teks Pidato",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kalimat Persuasif Dan Ungkapan Rasa Peduli / Simpati",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Empat Metode Berpidato",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Wacana Literasi Utuh & Bedah Naskah Pidato",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-8/bab-06/pdf/smp8-bind-bab06-menulis-teks-pidato.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 9,
        "storagePath": "materi/bahasa-indonesia/kelas-8/bab-06/pdf/smp8-bind-bab06-menulis-teks-pidato.pdf",
        "fileSizeMB": 3.29
      }
    ]
  },
  {
    "kode": "bing",
    "nama": "Bahasa Inggris",
    "judulKartu": "Bahasa Inggris Kelas 8",
    "deskripsi": "Recount text, narrative text, procedure & eco-posters, past continuous & modals.",
    "emoji": "💬",
    "ikon": "Languages",
    "warna": "#0891b2",
    "warnaTua": "#0e7490",
    "gradHeader": "linear-gradient(135deg, #cffafe 0%, #ecfeff 100%)",
    "badgeBg": "#ecfeff",
    "border": "#a5f3fc",
    "matchKeys": [
      "bing",
      "bahasa inggris",
      "inggris",
      "b. inggris",
      "b.inggris",
      "b_inggris",
      "binggris",
      "big",
      "english"
    ],
    "jumlahBab": 5,
    "babs": [
      {
        "babId": "smp8-bing-bab-01",
        "mapelKode": "bing",
        "kelas": 8,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "CELEBRATING INDEPENDENCE DAY (Recount Text & Simple Past Tense)",
        "jumlahHalaman": 10,
        "estimasiMenit": 20,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Simple Past Tense (verbal) — Regular & Irregular Verbs",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Nominal Past Tense (was / Were) & Time Expressions",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Time Connectives & Sequence Words",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Congratulating, Complimenting & Functional Expressions",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Mastering Recount Text (structure & Full Passage Dissection)",
            "halaman": 7
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-8/bab-01/pdf/smp8-bing-bab01-celebrating-independence-day-recount-text-simple.pdf",
        "halamanLatihan": 9,
        "halamanKunci": 10,
        "storagePath": "materi/bahasa-inggris/kelas-8/bab-01/pdf/smp8-bing-bab01-celebrating-independence-day-recount-text-simple.pdf",
        "fileSizeMB": 3.48
      },
      {
        "babId": "smp8-bing-bab-02",
        "mapelKode": "bing",
        "kelas": 8,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "KINDNESS BEGINS WITH ME (Narrative Text, Character Traits & Direct Speech)",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Narrative Text Anatomy & Story Elements",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Action Verbs, Saying Verbs & Thinking Verbs In Stories",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Adjectives Of Character Traits, Feelings & Comparison",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Direct Speech (quotation Marks) & Punctuation Rules",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Full Narrative Passage & Moral Inference",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-8/bab-02/pdf/smp8-bing-bab02-kindness-begins-with-me-narrative-text-character.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 9,
        "storagePath": "materi/bahasa-inggris/kelas-8/bab-02/pdf/smp8-bing-bab02-kindness-begins-with-me-narrative-text-character.pdf",
        "fileSizeMB": 3.14
      },
      {
        "babId": "smp8-bing-bab-03",
        "mapelKode": "bing",
        "kelas": 8,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "LOVE OUR WORLD (Imperatives, Procedure Text, Posters & Asking/Giving Opinions)",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Imperative Sentences (commands, Prohibitions & Polite Requests)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Procedure Text (tips & Eco-friendly Steps)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Environmental Posters & Multimodal Texts",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Asking & Giving Opinions, Agreement & Question Tags",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Full Procedure & Campaign Text Dissection",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-8/bab-03/pdf/smp8-bing-bab03-love-our-world-imperatives-procedure-text-poster.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 9,
        "storagePath": "materi/bahasa-inggris/kelas-8/bab-03/pdf/smp8-bing-bab03-love-our-world-imperatives-procedure-text-poster.pdf",
        "fileSizeMB": 2.94
      },
      {
        "babId": "smp8-bing-bab-04",
        "mapelKode": "bing",
        "kelas": 8,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "NO LITTERING (Past Questions, Past Continuous & Factual Recount)",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Simple Past Yes/no Questions & Short Answers",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Past Wh-questions For Interviews & Investigations",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Past Continuous Tense & Conjunctions When / While",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Cause-and-effect & Phrasal Verbs For Environmental Action",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Factual Recount Text Dissection (environmental Incident)",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-8/bab-04/pdf/smp8-bing-bab04-no-littering-past-questions-past-continuous-fact.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/bahasa-inggris/kelas-8/bab-04/pdf/smp8-bing-bab04-no-littering-past-questions-past-continuous-fact.pdf",
        "fileSizeMB": 3.45
      },
      {
        "babId": "smp8-bing-bab-05",
        "mapelKode": "bing",
        "kelas": 8,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "EMBRACE YOURSELF (Self-Confidence, Adverbs of Manner, Sympathy/Wishes & Modals)",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Expressing Opinions On Self-acceptance & Personality Adjectives",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Adverbs Of Manner & Adverbs Of Degree",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Expressing Sympathy, Disappointment & Wishes",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Modal Verbs For Advice, Ability & Obligation",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Inspirational Story Dissection (embracing Uniqueness)",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-8/bab-05/pdf/smp8-bing-bab05-embrace-yourself-self-confidence-adverbs-of-mann.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 9,
        "storagePath": "materi/bahasa-inggris/kelas-8/bab-05/pdf/smp8-bing-bab05-embrace-yourself-self-confidence-adverbs-of-mann.pdf",
        "fileSizeMB": 3.27
      }
    ]
  },
  {
    "kode": "ips",
    "nama": "IPS",
    "judulKartu": "IPS Kelas 8",
    "deskripsi": "Keragaman alam & SDA, kemajemukan & mobilitas sosial, nasionalisme & ekonomi Indonesia.",
    "emoji": "🌏",
    "ikon": "Globe",
    "warna": "#7c3aed",
    "warnaTua": "#6d28d9",
    "gradHeader": "linear-gradient(135deg, #ede9fe 0%, #f5f3ff 100%)",
    "badgeBg": "#f5f3ff",
    "border": "#ddd6fe",
    "matchKeys": [
      "ips",
      "ilmu pengetahuan sosial"
    ],
    "jumlahBab": 4,
    "babs": [
      {
        "babId": "smp8-ips-bab-01",
        "mapelKode": "ips",
        "kelas": 8,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Kondisi Geografis Dan Pelestarian Sumber Daya Alam",
        "jumlahHalaman": 14,
        "estimasiMenit": 28,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Keragaman Alam Dan Sosial Budaya Indonesia",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Potensi Dan Pemanfaatan Sumber Daya Alam Indonesia",
            "halaman": 4
          },
          {
            "huruf": "C",
            "judul": "Sumber Daya Manusia (SDM) Indonesia",
            "halaman": 6
          },
          {
            "huruf": "D",
            "judul": "Peran Lembaga Sosial Dalam Pemanfaatan SDA Dan SDM",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Kondisi Geografis Dan Interaksi Dengan Bangsa Asing (masa Hindu-buddha)",
            "halaman": 9
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ips/kelas-8/bab-01/pdf/smp8-ips-bab01-kondisi-geografis-dan-pelestarian-sumber-daya-al.pdf",
        "halamanLatihan": 12,
        "halamanKunci": 14,
        "storagePath": "materi/ips/kelas-8/bab-01/pdf/smp8-ips-bab01-kondisi-geografis-dan-pelestarian-sumber-daya-al.pdf",
        "fileSizeMB": 3.61
      },
      {
        "babId": "smp8-ips-bab-02",
        "mapelKode": "ips",
        "kelas": 8,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Kemajemukan Masyarakat Indonesia",
        "jumlahHalaman": 14,
        "estimasiMenit": 28,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Keragaman Aktivitas Ekonomi Dan Pelaku Ekonomi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Perdagangan Antarpulau / Antardaerah",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Bentuk Kemajemukan Masyarakat Indonesia",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Mobilitas Sosial Dalam Masyarakat Majemuk",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Interaksi Budaya Pada Masa Kerajaan Islam Di Indonesia",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ips/kelas-8/bab-02/pdf/smp8-ips-bab02-kemajemukan-masyarakat-indonesia.pdf",
        "halamanLatihan": 12,
        "halamanKunci": 14,
        "storagePath": "materi/ips/kelas-8/bab-02/pdf/smp8-ips-bab02-kemajemukan-masyarakat-indonesia.pdf",
        "fileSizeMB": 3.09
      },
      {
        "babId": "smp8-ips-bab-03",
        "mapelKode": "ips",
        "kelas": 8,
        "semester": 2,
        "babNomor": 3,
        "judulBab": "Nasionalisme Dan Jati Diri Bangsa",
        "jumlahHalaman": 15,
        "estimasiMenit": 30,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Penjelajahan Samudra, Kolonialisme, Dan Imperialisme Barat",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Pendudukan Jepang Dan Perubahan Masyarakat Indonesia",
            "halaman": 4
          },
          {
            "huruf": "C",
            "judul": "Pergerakan Kebangsaan Menuju Proklamasi Kemerdekaan",
            "halaman": 6
          },
          {
            "huruf": "D",
            "judul": "Pemerataan Pembangunan Dan Lembaga Keuangan",
            "halaman": 8
          },
          {
            "huruf": "E",
            "judul": "Konflik Sosial Dan Integrasi Sosial",
            "halaman": 10
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ips/kelas-8/bab-03/pdf/smp8-ips-bab03-nasionalisme-dan-jati-diri-bangsa.pdf",
        "halamanLatihan": 13,
        "halamanKunci": 15,
        "storagePath": "materi/ips/kelas-8/bab-03/pdf/smp8-ips-bab03-nasionalisme-dan-jati-diri-bangsa.pdf",
        "fileSizeMB": 3.78
      },
      {
        "babId": "smp8-ips-bab-04",
        "mapelKode": "ips",
        "kelas": 8,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Pembangunan Perekonomian Indonesia",
        "jumlahHalaman": 14,
        "estimasiMenit": 28,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Perekonomian Indonesia Pada Awal Kemerdekaan Dan Demokrasi Terpimpin",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Perekonomian Masa Orde Baru Dan Masa Reformasi",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Perdagangan Internasional",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Kerja Sama Ekonomi Antarnegara Dan Peran IPTEK",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Dinamika Penduduk Dan Perhitungan Demografi Indonesia",
            "halaman": 9
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ips/kelas-8/bab-04/pdf/smp8-ips-bab04-pembangunan-perekonomian-indonesia.pdf",
        "halamanLatihan": 12,
        "halamanKunci": 14,
        "storagePath": "materi/ips/kelas-8/bab-04/pdf/smp8-ips-bab04-pembangunan-perekonomian-indonesia.pdf",
        "fileSizeMB": 3.03
      }
    ]
  }
];

export const ELEARNING_SMP8_ALL_BABS = ELEARNING_SMP8_MAPEL.flatMap((m) =>
  m.babs.map((b) => ({ ...b, mapelNama: m.nama, mapelWarna: m.warna, mapelEmoji: m.emoji }))
);

export function isSiswaSmpKelas8(kelasRaw = '') {
  const s = String(kelasRaw || '').toLowerCase().trim();
  if (!s) return false;
  if (s.includes('sd') || s.includes('sma') || s.includes('smk') || s.includes('utbk') || s.includes('snbt')) return false;
  if (/(?:^|[^0-9])8[a-z]?(?:$|[^a-z0-9])/.test(s)) return true;
  if (s.includes('viii') && (s.includes('smp') || s.includes('mts') || s.includes('kelas'))) return true;
  return false;
}

export function cocokMapelSmp8(mapelObj, enrolledSubjects = []) {
  if (!Array.isArray(enrolledSubjects) || enrolledSubjects.length === 0) return true;
  const tokens = enrolledSubjects.map((x) => {
    if (typeof x === 'string') return x.toLowerCase().trim();
    return [x?.kode, x?.code, x?.id, x?.nama, x?.name, x?.mapel]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .trim();
  }).filter(Boolean);
  if (tokens.length === 0) return true;
  const joined = tokens.join(' | ');
  if (joined.includes('paket lengkap') || joined.includes('semua') || joined.includes('reguler smp')) return true;
  const kode = String(mapelObj?.kode || '').toLowerCase();
  return tokens.some((tok) =>
    (kode && tok === kode) || (mapelObj.matchKeys || []).some((k) => tok === k || tok.includes(k))
  );
}
