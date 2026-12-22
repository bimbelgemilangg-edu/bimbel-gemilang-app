// src/data/elearningRegulerSma10Data.js
// Katalog Resmi E-Learning Reguler SMA Kelas 10 — Fase E (3 Mapel · 20 Bab · 100 Subbab · 242 Hal PDF HD)
// Seluruh PDF per bab disimpan di Supabase Storage (bucket materi-bimbel).

export const ELEARNING_SMA10_MAPEL = [
  {
    "kode": "mtk",
    "nama": "Matematika",
    "judulKartu": "Matematika Kelas 10",
    "deskripsi": "Eksponen-logaritma, barisan & deret, vektor, trigonometri, SPLTV/SPtLDV, fungsi kuadrat, statistika & peluang.",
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
      "numerasi",
      "math"
    ],
    "jumlahBab": 8,
    "babs": [
      {
        "babId": "sma10-mtk-bab-01",
        "mapelKode": "mtk",
        "kelas": 10,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Eksponen Dan Logaritma",
        "jumlahHalaman": 14,
        "estimasiMenit": 28,
        "halamanLatihan": 12,
        "halamanKunci": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Definisi Dan 8 Sifat Operasi Eksponen",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Fungsi Eksponen — Grafik, Pertumbuhan, Dan Peluruhan",
            "halaman": 4
          },
          {
            "huruf": "C",
            "judul": "Bentuk Akar, Pangkat Pecahan, Dan Merasionalkan Penyebut",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Definisi Logaritma Dan 9 Sifat Operasi Logaritma",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Persamaan & Aplikasi Eksponen–logaritma (bunga Majemuk, pH Skala Richter)",
            "halaman": 9
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-10/bab-01/pdf/sma10-mtk-bab01-eksponen-dan-logaritma.pdf?v=20261222",
        "storagePath": "materi/matematika/kelas-10/bab-01/pdf/sma10-mtk-bab01-eksponen-dan-logaritma.pdf",
        "fileSizeMB": 2.29
      },
      {
        "babId": "sma10-mtk-bab-02",
        "mapelKode": "mtk",
        "kelas": 10,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Barisan Dan Deret",
        "jumlahHalaman": 13,
        "estimasiMenit": 26,
        "halamanLatihan": 11,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Barisan Aritmetika (suku Ke-n, Suku Tengah, Dan Sisipan)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Deret Aritmetika (jumlah N Suku Pertama & Hubungan Sn Dengan Un)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Barisan Geometri (rasio, Suku Ke-n, Dan Suku Tengah)",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Deret Geometri Berhingga Dan Deret Geometri Tak Hingga (konvergen)",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Aplikasi Kontekstual (pertumbuhan Penduduk, Peluruhan, Bunga Majemuk & Bola Memantul)",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-10/bab-02/pdf/sma10-mtk-bab02-barisan-dan-deret.pdf?v=20261222",
        "storagePath": "materi/matematika/kelas-10/bab-02/pdf/sma10-mtk-bab02-barisan-dan-deret.pdf",
        "fileSizeMB": 2.46
      },
      {
        "babId": "sma10-mtk-bab-03",
        "mapelKode": "mtk",
        "kelas": 10,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Vektor Dan Operasinya",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 10,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Terminologi, Notasi, Panjang (modulus), Dan Jenis-jenis Vektor",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Vektor Pada Koordinat Kartesius 2D Dan 3D (vektor Posisi & Vektor Satuan)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Penjumlahan Dan Pengurangan Vektor (metode Segitiga, Jajar Genjang, Poligon & Analitis)",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Perkalian Vektor Dengan Skalar Dan Kesejajaran (kolinear)",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Perkalian Titik (dot Product), Sudut Dua Vektor, Dan Aplikasi Fisika–navigasi",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-10/bab-03/pdf/sma10-mtk-bab03-vektor-dan-operasinya.pdf?v=20261222",
        "storagePath": "materi/matematika/kelas-10/bab-03/pdf/sma10-mtk-bab03-vektor-dan-operasinya.pdf",
        "fileSizeMB": 2.23
      },
      {
        "babId": "sma10-mtk-bab-04",
        "mapelKode": "mtk",
        "kelas": 10,
        "semester": 1,
        "babNomor": 4,
        "judulBab": "Trigonometri Dasar",
        "jumlahHalaman": 13,
        "estimasiMenit": 26,
        "halamanLatihan": 11,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Konsep Segitiga Siku-siku Dan 6 Perbandingan Trigonometri (sin, Cos, Tan, Csc, Sec, Cot)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Nilai Perbandingan Trigonometri Sudut Istimewa (0°, 30°, 45°, 60°, 90°)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Relasi Sudut Di Kuadran I–iv, Sudut Negatif, Dan Identitas Pythagoras Dasar",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Sudut Elevasi, Sudut Depresi, Dan Klinometer",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Pemecahan Masalah Kontekstual Trigonometri (tinggi Menara, Navigasi & Arsitektur)",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-10/bab-04/pdf/sma10-mtk-bab04-trigonometri-dasar.pdf?v=20261222",
        "storagePath": "materi/matematika/kelas-10/bab-04/pdf/sma10-mtk-bab04-trigonometri-dasar.pdf",
        "fileSizeMB": 2.38
      },
      {
        "babId": "sma10-mtk-bab-05",
        "mapelKode": "mtk",
        "kelas": 10,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "SPLTV Dan SPtLDV",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 10,
        "halamanKunci": 11,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Konsep Dan Penyelesaian SPLTV (metode Substitusi, Eliminasi, Dan Campuran)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Trik Determinan Matriks 3×3 (aturan Sarrus) & Pemodelan Soal Cerita SPLTV",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Pertidaksamaan Linear Dua Variabel (ptldv) Dan Penentuan Daerah Himpunan Penyelesaian (DHP)",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Sistem Pertidaksamaan Linear Dua Variabel (sptldv) Dan Titik Pojok DHP",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Aplikasi Optimasi Linear (nilai Maksimum–minimum Keuntungan & Biaya)",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-10/bab-05/pdf/sma10-mtk-bab05-spltv-dan-sptldv.pdf?v=20261222",
        "storagePath": "materi/matematika/kelas-10/bab-05/pdf/sma10-mtk-bab05-spltv-dan-sptldv.pdf",
        "fileSizeMB": 2.39
      },
      {
        "babId": "sma10-mtk-bab-06",
        "mapelKode": "mtk",
        "kelas": 10,
        "semester": 2,
        "babNomor": 6,
        "judulBab": "Fungsi Kuadrat",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 10,
        "halamanKunci": 11,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Bentuk Umum, Karakteristik Parabola, Dan Peran Koefisien A, B, C Serta Diskriminan (d)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Menentukan Titik Potong Sumbu, Sumbu Simetri, Dan Titik Puncak (ekstrem)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Menggambar Sketsa Grafik Fungsi Kuadrat Secara Sistematis",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Mengkonstruksi Persamaan Fungsi Kuadrat (3 Kasus: Titik Puncak, 2 Akar, 3 Titik Sembarang)",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Aplikasi Optimasi Fungsi Kuadrat (gerak Parabola, Luas Maksimum & Profit Maksimum)",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-10/bab-06/pdf/sma10-mtk-bab06-fungsi-kuadrat.pdf?v=20261222",
        "storagePath": "materi/matematika/kelas-10/bab-06/pdf/sma10-mtk-bab06-fungsi-kuadrat.pdf",
        "fileSizeMB": 2.2
      },
      {
        "babId": "sma10-mtk-bab-07",
        "mapelKode": "mtk",
        "kelas": 10,
        "semester": 2,
        "babNomor": 7,
        "judulBab": "Statistika Data",
        "jumlahHalaman": 13,
        "estimasiMenit": 26,
        "halamanLatihan": 11,
        "halamanKunci": 13,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Penyajian Data Berkelompok (tabel Distribusi Frekuensi, Histogram, Poligon, Dan Ogive)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Ukuran Pemusatan Data Berkelompok (mean Dengan Rataan Sementara & Coding, Median, Modus)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Ukuran Letak Data (kuartil Q1–q3, Desil, Dan Persentil Data Tunggal & Berkelompok)",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Ukuran Penyebaran Data (jangkauan, Hamparan/iqr, Simpangan Rata-rata, Varians, Dan Simpangan Baku)",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Analisis Line Plot, Box Plot, Pencilan (outlier), Dan Penarikan Kesimpulan Statistis",
            "halaman": 9
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-10/bab-07/pdf/sma10-mtk-bab07-statistika-data.pdf?v=20261222",
        "storagePath": "materi/matematika/kelas-10/bab-07/pdf/sma10-mtk-bab07-statistika-data.pdf",
        "fileSizeMB": 2.53
      },
      {
        "babId": "sma10-mtk-bab-08",
        "mapelKode": "mtk",
        "kelas": 10,
        "semester": 2,
        "babNomor": 8,
        "judulBab": "Peluang Kejadian",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 10,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Ruang Sampel, Distribusi Peluang, Dan Peluang Komplemen",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Aturan Penjumlahan — Kejadian Saling Lepas VS. Tidak Saling Lepas",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Aturan Perkalian — Kejadian Saling Bebas VS. Tidak Saling Bebas",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Peluang Bersyarat (conditional Probability) Dan Tabel Kontingensi",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Frekuensi Harapan Dan Pemodelan Keputusan Berbasis Peluang",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-10/bab-08/pdf/sma10-mtk-bab08-peluang-kejadian.pdf?v=20261222",
        "storagePath": "materi/matematika/kelas-10/bab-08/pdf/sma10-mtk-bab08-peluang-kejadian.pdf",
        "fileSizeMB": 2.71
      }
    ]
  },
  {
    "kode": "bind",
    "nama": "Bahasa Indonesia",
    "judulKartu": "Bahasa Indonesia Kelas 10",
    "deskripsi": "Teks LHO, anekdot, hikayat, negosiasi, biografi pahlawan & apresiasi puisi.",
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
        "babId": "sma10-bind-bab-01",
        "mapelKode": "bind",
        "kelas": 10,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Mengungkap Fakta Alam Secara Objektif",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 10,
        "halamanKunci": 11,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat, Tujuan, Dan Struktur Baku Teks LHO",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Objektivitas, Fakta, Data, Dan Perbandingan LHO VS. Eksplanasi",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kaidah Kebahasaan LHO (verba, Nomina, Afiksasi, Kalimat Definisi & Deskripsi)",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Kaidah EYD Edisi V — Penulisan Kata Serapan, Imbuhan Di-, Dan Kutipan Ilmiah",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Teks LHO Flora/fauna Nusantara",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-10/bab-01/pdf/sma10-bind-bab01-mengungkap-fakta-alam-secara-objektif.pdf",
        "storagePath": "materi/bahasa-indonesia/kelas-10/bab-01/pdf/sma10-bind-bab01-mengungkap-fakta-alam-secara-objektif.pdf",
        "fileSizeMB": 2.12
      },
      {
        "babId": "sma10-bind-bab-02",
        "mapelKode": "bind",
        "kelas": 10,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Mengungkapkan Kritik Lewat Senyuman",
        "jumlahHalaman": 11,
        "estimasiMenit": 22,
        "halamanLatihan": 10,
        "halamanKunci": 11,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat Teks Anekdot, Kritik Sosial, Dan Perbedaannya Dengan Humor Biasa",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Lima Struktur Baku Teks Anekdot (abstraksi Hingga Koda)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kaidah Kebahasaan Anekdot (pertanyaan Retoris, Majas Sindiran: Ironi–sinisme–sarkasme,",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Teks Eksposisi Pendukung, Komik Potongan (comic Strip), Dan Lawakan Tunggal (stand-up",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Anekdot & Komik Kritik Sosial",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-10/bab-02/pdf/sma10-bind-bab02-mengungkapkan-kritik-lewat-senyuman.pdf",
        "storagePath": "materi/bahasa-indonesia/kelas-10/bab-02/pdf/sma10-bind-bab02-mengungkapkan-kritik-lewat-senyuman.pdf",
        "fileSizeMB": 2.01
      },
      {
        "babId": "sma10-bind-bab-03",
        "mapelKode": "bind",
        "kelas": 10,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Menyusuri Nilai Dalam Cerita Lintas Zaman",
        "jumlahHalaman": 11,
        "estimasiMenit": 22,
        "halamanLatihan": 10,
        "halamanKunci": 11,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat, Karakteristik Klasik (kemustahilan, Kesaktian, Anonim, Istanasentris), Dan Alur",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Enam Nilai Kehidupan Dalam Hikayat (religius, Moral, Sosial, Budaya, Edukasi, Estetika)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Perbandingan Karakterisasi, Plot, Dan Konflik Hikayat VS. Cerpen Modern",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Kaidah Kebahasaan Hikayat (kata Arkaik, Konjungsi Urutan Waktu, Majas Antonomasia–",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Kutipan Hikayat & Alih Wahana Ke Cerpen Modern",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-10/bab-03/pdf/sma10-bind-bab03-menyusuri-nilai-dalam-cerita-lintas-zaman.pdf",
        "storagePath": "materi/bahasa-indonesia/kelas-10/bab-03/pdf/sma10-bind-bab03-menyusuri-nilai-dalam-cerita-lintas-zaman.pdf",
        "fileSizeMB": 1.99
      },
      {
        "babId": "sma10-bind-bab-04",
        "mapelKode": "bind",
        "kelas": 10,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Belajar Menjadi Negosiator Ulung",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 10,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat, Tujuan Win-win Solution, Dan Faktor Keberhasilan Negosiasi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Struktur Baku Teks Negosiasi (orientasi, Pengajuan, Penawaran, Persetujuan, Penutup)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kaidah Kebahasaan Negosiasi (pronomina, Kalimat Langsung, Deklaratif–interogatif,",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Alih Bentuk Teks Negosiasi Dialog, Surat Penawaran Resmi, Dan Negosiasi Naratif",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Negosiasi Bisnis & Surat Penawaran",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-10/bab-04/pdf/sma10-bind-bab04-belajar-menjadi-negosiator-ulung.pdf",
        "storagePath": "materi/bahasa-indonesia/kelas-10/bab-04/pdf/sma10-bind-bab04-belajar-menjadi-negosiator-ulung.pdf",
        "fileSizeMB": 1.86
      },
      {
        "babId": "sma10-bind-bab-05",
        "mapelKode": "bind",
        "kelas": 10,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "Memetik Keteladanan Dari Biografi Pahlawan",
        "jumlahHalaman": 11,
        "estimasiMenit": 22,
        "halamanLatihan": 10,
        "halamanKunci": 11,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat Teks Biografi, Autobiografi, Dan Teks Rekon (pribadi, Faktual, Imajinatif)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Struktur Baku Teks Biografi (orientasi, Peristiwa Penting, Reorientasi) Serta Ide Pokok–",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kaidah Kebahasaan Biografi (pronomina, Verba Material, Verba Pasif, Verba Aktivitas",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Penyuntingan EYD Edisi V — Tanda Baca, Penulisan Gelar, Dan Kata Serapan Dalam Biografi",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Biografi Tokoh Pahlawan & Infografik Keteladanan",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-10/bab-05/pdf/sma10-bind-bab05-memetik-keteladanan-dari-biografi-pahlawan.pdf",
        "storagePath": "materi/bahasa-indonesia/kelas-10/bab-05/pdf/sma10-bind-bab05-memetik-keteladanan-dari-biografi-pahlawan.pdf",
        "fileSizeMB": 2.04
      },
      {
        "babId": "sma10-bind-bab-06",
        "mapelKode": "bind",
        "kelas": 10,
        "semester": 2,
        "babNomor": 6,
        "judulBab": "Berkarya Dan Berekspresi Melalui Puisi",
        "jumlahHalaman": 11,
        "estimasiMenit": 22,
        "halamanLatihan": 10,
        "halamanKunci": 11,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Unsur Fisik (diksi, Imaji, Kata Konkret, Majas, Rima/irama, Tipografi) Dan Unsur Batin Puisi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Menelaah Efektivitas Diksi, Pengimajian, Dan Simbolisme Dalam Puisi Sastrawan Indonesia",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Menulis Tanggapan / Resensi Kritis Terhadap Antologi Puisi",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Teknik Pembacaan Puisi Ekspresif (lafal, Intonasi, Jeda, Mimik) Dan Musikalisasi Puisi",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Sastra Utuh — Analisis Puisi Klasik & Modern",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-10/bab-06/pdf/sma10-bind-bab06-berkarya-dan-berekspresi-melalui-puisi.pdf",
        "storagePath": "materi/bahasa-indonesia/kelas-10/bab-06/pdf/sma10-bind-bab06-berkarya-dan-berekspresi-melalui-puisi.pdf",
        "fileSizeMB": 2.01
      }
    ]
  },
  {
    "kode": "bing",
    "nama": "Bahasa Inggris",
    "judulKartu": "Bahasa Inggris Kelas 10",
    "deskripsi": "Descriptive (Great Athletes), recount, procedure, healthy foods, exposition & fractured stories.",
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
    "jumlahBab": 6,
    "babs": [
      {
        "babId": "sma10-bing-bab-01",
        "mapelKode": "bing",
        "kelas": 10,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Great Athletes",
        "jumlahHalaman": 13,
        "estimasiMenit": 26,
        "halamanLatihan": 12,
        "halamanKunci": 13,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Descriptive Text Anatomy (identification & Description Of Great Athletes)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Simple Present Tense (verbal & Nominal) For Habits And General Truths",
            "halaman": 4
          },
          {
            "huruf": "C",
            "judul": "Adjectives Of Physical Appearance, Personality & Order Of Adjectives",
            "halaman": 6
          },
          {
            "huruf": "D",
            "judul": "Adverbs Of Frequency & Adverbs Of Manner For Describing Performance",
            "halaman": 8
          },
          {
            "huruf": "E",
            "judul": "Bank Kosakata Olahraga + Pronunciation, Dialog Dwibahasa, & Bedah Teks Descriptive Utuh",
            "halaman": 10
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-10/bab-01/pdf/sma10-bing-bab01-great-athletes.pdf",
        "storagePath": "materi/bahasa-inggris/kelas-10/bab-01/pdf/sma10-bing-bab01-great-athletes.pdf",
        "fileSizeMB": 1.8
      },
      {
        "babId": "sma10-bing-bab-02",
        "mapelKode": "bing",
        "kelas": 10,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Sports Events",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 11,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Recount Text Anatomy & Sensory Details (using The 5 Senses In Sports Events)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Simple Past Tense (regular & Irregular Verbs + Was/were)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Past Continuous Tense & Conjunctions When VS. While In Live Action",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Adverbs Of Time, Sequence Connectors & Qualities Of Sportsmanship",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Bank Kosakata Event Olahraga + Pronunciation, Dialog Dwibahasa, & Bedah Teks Recount",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-10/bab-02/pdf/sma10-bing-bab02-sports-events.pdf",
        "storagePath": "materi/bahasa-inggris/kelas-10/bab-02/pdf/sma10-bing-bab02-sports-events.pdf",
        "fileSizeMB": 2.21
      },
      {
        "babId": "sma10-bing-bab-03",
        "mapelKode": "bing",
        "kelas": 10,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Sports And Health",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 11,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Procedure Text (tips For Physical & Mental Health) — Goal, Materials & Steps",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Imperative Sentences (positive Commands, Prohibitions & Polite Suggestions)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Simple Present Tense, Action Verbs & Sequence Markers In Health Guides",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Designing & Reading Multimodal Health Campaign Posters & Infographics",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Bank Kosakata Kesehatan + Pronunciation, Dialog Dwibahasa, & Bedah Teks Procedure Utuh",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-10/bab-03/pdf/sma10-bing-bab03-sports-and-health.pdf",
        "storagePath": "materi/bahasa-inggris/kelas-10/bab-03/pdf/sma10-bing-bab03-sports-and-health.pdf",
        "fileSizeMB": 1.88
      },
      {
        "babId": "sma10-bing-bab-04",
        "mapelKode": "bing",
        "kelas": 10,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Healthy Foods",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 11,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Procedure Text For Healthy Eating, Recipes & Nutrition Labels",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Modal Verbs For Advice, Obligation & Prohibition (should, Must, Have To, Mustn't)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Using Had Better (strong Advice & Warning) VS. Should",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Countable/uncountable Nouns, Quantifiers & Food Nutrition Vocabulary",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Bank Kosakata Nutrisi + Pronunciation, Dialog Dwibahasa, & Bedah Teks Healthy Eating Utuh",
            "halaman": 9
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-10/bab-04/pdf/sma10-bing-bab04-healthy-foods.pdf",
        "storagePath": "materi/bahasa-inggris/kelas-10/bab-04/pdf/sma10-bing-bab04-healthy-foods.pdf",
        "fileSizeMB": 2.15
      },
      {
        "babId": "sma10-bing-bab-05",
        "mapelKode": "bing",
        "kelas": 10,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "Graffiti (exposition)",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 11,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Analytical Exposition Text Anatomy (thesis, Arguments & Reiteration)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Expressions For Asking & Giving Opinions, Agreeing & Disagreeing Politely",
            "halaman": 4
          },
          {
            "huruf": "C",
            "judul": "Internal Conjunctions, Causal Connectors & Evaluative Words (adjectives/verbs/nouns)",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Reading Multimodal Street Art, Survey Data & Identifying Writer's Stance (tone)",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Bank Kosakata Seni Jalanan + Pronunciation, Dialog Debat Dwibahasa, & Bedah Teks",
            "halaman": 8
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-10/bab-05/pdf/sma10-bing-bab05-graffiti-exposition.pdf",
        "storagePath": "materi/bahasa-inggris/kelas-10/bab-05/pdf/sma10-bing-bab05-graffiti-exposition.pdf",
        "fileSizeMB": 2.22
      },
      {
        "babId": "sma10-bing-bab-06",
        "mapelKode": "bing",
        "kelas": 10,
        "semester": 2,
        "babNomor": 6,
        "judulBab": "Fractured Stories",
        "jumlahHalaman": 12,
        "estimasiMenit": 24,
        "halamanLatihan": 11,
        "halamanKunci": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Fractured Narrative Text Anatomy (orientation, Complication, Resolution & Twist)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Techniques Of Fracturing A Classic Fairy Tale (POV, Setting, Character & Ending Twist)",
            "halaman": 4
          },
          {
            "huruf": "C",
            "judul": "Past Tense, Direct–indirect Speech & Storytelling Verbs In Narratives",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Conditional Sentences (type 1 & Type 2) For Hypothetical Story Twists",
            "halaman": 7
          },
          {
            "huruf": "E",
            "judul": "Bank Kosakata Dongeng + Pronunciation, Dialog Dwibahasa, & Bedah Fractured Story Utuh",
            "halaman": 9
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-10/bab-06/pdf/sma10-bing-bab06-fractured-stories.pdf",
        "storagePath": "materi/bahasa-inggris/kelas-10/bab-06/pdf/sma10-bing-bab06-fractured-stories.pdf",
        "fileSizeMB": 2.45
      }
    ]
  }
];

export const ELEARNING_SMA10_ALL_BABS = ELEARNING_SMA10_MAPEL.flatMap((m) =>
  m.babs.map((b) => ({ ...b, mapelNama: m.nama, mapelWarna: m.warna, mapelEmoji: m.emoji }))
);

export function isSiswaSmaKelas10(kelasRaw = '') {
  const s = String(kelasRaw || '').toLowerCase().trim();
  if (!s) return false;
  if (s.includes('sd') || s.includes('smp') || s.includes('mts') || s.includes('utbk') || s.includes('snbt')) return false;
  if (/(?:^|[^0-9])10[a-z]?(?:$|[^a-z0-9])/.test(s)) return true;
  if (/\bx\b/.test(s) && (s.includes('sma') || s.includes('smk') || s.includes('ma') || s.includes('kelas'))) return true;
  return false;
}

export function cocokMapelSma10(mapelObj, enrolledSubjects = []) {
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
  if (joined.includes('paket lengkap') || joined.includes('semua') || joined.includes('reguler sma')) return true;
  const kode = String(mapelObj?.kode || '').toLowerCase();
  return tokens.some((tok) =>
    (kode && tok === kode) || (mapelObj.matchKeys || []).some((k) => tok === k || tok.includes(k))
  );
}

export default ELEARNING_SMA10_MAPEL;
