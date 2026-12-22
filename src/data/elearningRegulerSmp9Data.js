// src/data/elearningRegulerSmp9Data.js
// Katalog Resmi E-Learning Reguler SMP Kelas 9 (5 Mapel · 26 Bab · 125 Subbab · 212 Hal PDF HD · 1.035 Soal Master)
// Seluruh PDF per bab disimpan di Supabase Storage (bucket materi-bimbel).

export const ELEARNING_SMP9_MAPEL = [
  {
    "kode": "mtk",
    "nama": "Matematika",
    "judulKartu": "Matematika Kelas 9",
    "deskripsi": "SPLDV, bangun ruang sisi lengkung, transformasi geometri, peluang & pemodelan TKA.",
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
    "jumlahBab": 4,
    "babs": [
      {
        "babId": "smp9-mtk-bab-01",
        "mapelKode": "mtk",
        "kelas": 9,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Sistem Persamaan Linear Dua Variabel (SPLDV)",
        "jumlahHalaman": 10,
        "estimasiMenit": 20,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Konsep PLDV, SPLDV, Dan Tiga Kedudukan Garis",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Metode Grafik Dan Metode Substitusi",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Metode Eliminasi, Campuran, Dan SPLDV Pecahan",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Trik Cepat Gemilang (Determinan Silang & Kombinasi Langsung)",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Pemodelan Masalah Kontekstual (Soal Cerita SPLDV)",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-9/bab-01/pdf/smp9-mtk-bab01-sistem-persamaan-linear-dua-variabel-spldv.pdf?v=20261222",
        "halamanLatihan": 8,
        "halamanKunci": 10,
        "storagePath": "materi/matematika/kelas-9/bab-01/pdf/smp9-mtk-bab01-sistem-persamaan-linear-dua-variabel-spldv.pdf",
        "fileSizeMB": 2.0
      },
      {
        "babId": "smp9-mtk-bab-02",
        "mapelKode": "mtk",
        "kelas": 9,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Bangun Ruang (Sisi Datar, Sisi Lengkung, Dan Skala)",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Bangun Ruang Sisi Datar (Prisma Dan Limas)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Lingkaran Dan Jaring-Jaring Bangun Ruang Sisi Lengkung",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Tabung (Silinder)",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Kerucut Dan Bola",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Bangun Ruang Gabungan Dan Pengaruh Skala",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-9/bab-02/pdf/smp9-mtk-bab02-bangun-ruang-sisi-datar-sisi-lengkung-dan-skala.pdf?v=20261222",
        "halamanLatihan": 7,
        "halamanKunci": 9,
        "storagePath": "materi/matematika/kelas-9/bab-02/pdf/smp9-mtk-bab02-bangun-ruang-sisi-datar-sisi-lengkung-dan-skala.pdf",
        "fileSizeMB": 1.6
      },
      {
        "babId": "smp9-mtk-bab-03",
        "mapelKode": "mtk",
        "kelas": 9,
        "semester": 2,
        "babNomor": 3,
        "judulBab": "Transformasi Geometri Dan Kekongruenan",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Translasi (Pergeseran)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Refleksi (Pencerminan)",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Rotasi (Perputaran)",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Dilatasi (Perkalian / Perbesaran)",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Kekongruenan Segitiga Dan Komposisi Transformasi",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-9/bab-03/pdf/smp9-mtk-bab03-transformasi-geometri-dan-kekongruenan.pdf?v=20261222",
        "halamanLatihan": 7,
        "halamanKunci": 9,
        "storagePath": "materi/matematika/kelas-9/bab-03/pdf/smp9-mtk-bab03-transformasi-geometri-dan-kekongruenan.pdf",
        "fileSizeMB": 1.69
      },
      {
        "babId": "smp9-mtk-bab-04",
        "mapelKode": "mtk",
        "kelas": 9,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Peluang Dan Pemilihan Sampel",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Ruang Sampel Dan Titik Sampel",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Peluang Teoretis Dan Peluang Komplemen",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Peluang Empiris Dan Frekuensi Harapan",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Peluang Kejadian Majemuk (Dua Dadu, \"Atau\", Dan \"Dan\")",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Pemilihan Sampel Dan Bias Survei (Materi Khas Kurikulum Merdeka)",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/matematika/kelas-9/bab-04/pdf/smp9-mtk-bab04-peluang-dan-pemilihan-sampel.pdf?v=20261222",
        "halamanLatihan": 6,
        "halamanKunci": 8,
        "storagePath": "materi/matematika/kelas-9/bab-04/pdf/smp9-mtk-bab04-peluang-dan-pemilihan-sampel.pdf",
        "fileSizeMB": 1.9
      }
    ]
  },
  {
    "kode": "ipa",
    "nama": "IPA",
    "judulKartu": "IPA Kelas 9",
    "deskripsi": "Pertumbuhan-perkembangan, sistem koordinasi, tekanan, listrik-magnet, reaksi kimia & pewarisan sifat.",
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
    "jumlahBab": 7,
    "babs": [
      {
        "babId": "smp9-ipa-bab-01",
        "mapelKode": "ipa",
        "kelas": 9,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Pertumbuhan Dan Perkembangan",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat Pertumbuhan Dan Perkembangan",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Pertumbuhan Dan Perkembangan Manusia",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Pertumbuhan Dan Perkembangan Hewan (metamorfosis)",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Perkecambahan, Pertumbuhan Primer, Dan Sekunder Tumbuhan",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Fitohormon (hormon Tumbuhan) Dan Fenomena Etiolasi",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-9/bab-01/pdf/smp9-ipa-bab01-pertumbuhan-dan-perkembangan.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 9,
        "storagePath": "materi/ipa/kelas-9/bab-01/pdf/smp9-ipa-bab01-pertumbuhan-dan-perkembangan.pdf",
        "fileSizeMB": 2.83
      },
      {
        "babId": "smp9-ipa-bab-02",
        "mapelKode": "ipa",
        "kelas": 9,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Sistem Koordinasi, Reproduksi, Dan Homeostasis Manusia",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Sistem Saraf Dan Alat Indra Manusia",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Sistem Hormon (endokrin) Dan Bahaya Zat Adiktif",
            "halaman": 3
          },
          {
            "huruf": "C-D",
            "judul": "Sistem Reproduksi Manusia, Siklus Menstruasi, Dan Kehamilan",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Homeostasis Tubuh Manusia",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-9/bab-02/pdf/smp9-ipa-bab02-sistem-koordinasi-reproduksi-dan-homeostasis-man.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/ipa/kelas-9/bab-02/pdf/smp9-ipa-bab02-sistem-koordinasi-reproduksi-dan-homeostasis-man.pdf",
        "fileSizeMB": 2.19
      },
      {
        "babId": "smp9-ipa-bab-03",
        "mapelKode": "ipa",
        "kelas": 9,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Tekanan",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Tekanan Zat Padat",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Tekanan Hidrostatis Dan Hukum Pascal",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Hukum Archimedes (gaya Apung)",
            "halaman": 4
          },
          {
            "huruf": "D-E",
            "judul": "Tekanan Gas Dan Tekanan Pada Makhluk Hidup",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-9/bab-03/pdf/smp9-ipa-bab03-tekanan.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/ipa/kelas-9/bab-03/pdf/smp9-ipa-bab03-tekanan.pdf",
        "fileSizeMB": 2.0
      },
      {
        "babId": "smp9-ipa-bab-04",
        "mapelKode": "ipa",
        "kelas": 9,
        "semester": 1,
        "babNomor": 4,
        "judulBab": "Listrik, Magnet, Dan Sumber Energi Alternatif",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Listrik Statis Dan Hukum Coulomb",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Listrik Dinamis, Hukum Ohm, Dan Rangkaian Seri–paralel",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Energi, Daya, Dan Hitungan Biaya Rekening Listrik Pln",
            "halaman": 4
          },
          {
            "huruf": "D-E",
            "judul": "Kemagnetan, Transformator, Dan Energi Alternatif",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-9/bab-04/pdf/smp9-ipa-bab04-listrik-magnet-dan-sumber-energi-alternatif.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/ipa/kelas-9/bab-04/pdf/smp9-ipa-bab04-listrik-magnet-dan-sumber-energi-alternatif.pdf",
        "fileSizeMB": 2.04
      },
      {
        "babId": "smp9-ipa-bab-05",
        "mapelKode": "ipa",
        "kelas": 9,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "Reaksi-reaksi Kimia Dan Dinamikanya",
        "jumlahHalaman": 11,
        "estimasiMenit": 22,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Persamaan Reaksi Kimia Dan Penyetaraan Sederhana",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Jenis-jenis Reaksi Kimia",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "ASAM, BASA, GARAM, SKALA pH, DAN NETRALISASI",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Reaksi Eksoterm Dan Endoterm",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Faktor-faktor Yang Memengaruhi Laju Reaksi",
            "halaman": 7
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-9/bab-05/pdf/smp9-ipa-bab05-reaksi-reaksi-kimia-dan-dinamikanya.pdf",
        "halamanLatihan": 9,
        "halamanKunci": 11,
        "storagePath": "materi/ipa/kelas-9/bab-05/pdf/smp9-ipa-bab05-reaksi-reaksi-kimia-dan-dinamikanya.pdf",
        "fileSizeMB": 2.25
      },
      {
        "babId": "smp9-ipa-bab-06",
        "mapelKode": "ipa",
        "kelas": 9,
        "semester": 2,
        "babNomor": 6,
        "judulBab": "Pewarisan Sifat Dan Bioteknologi",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Materi Genetik (kromosom, DNA, RNA, Dan Gen)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Hukum Mendel I (persilangan Monohibrid & Intermediet)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Hukum Mendel II (dihibrid) Dan Pewarisan Sifat Manusia",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Bioteknologi Konvensional (fermentasi Mikroba)",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Bioteknologi Modern Dan Dampaknya",
            "halaman": 7
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-9/bab-06/pdf/smp9-ipa-bab06-pewarisan-sifat-dan-bioteknologi.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 9,
        "storagePath": "materi/ipa/kelas-9/bab-06/pdf/smp9-ipa-bab06-pewarisan-sifat-dan-bioteknologi.pdf",
        "fileSizeMB": 2.45
      },
      {
        "babId": "smp9-ipa-bab-07",
        "mapelKode": "ipa",
        "kelas": 9,
        "semester": 2,
        "babNomor": 7,
        "judulBab": "Isu-isu Lingkungan",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Kesehatan Lingkungan Dan Pencemaran (air, Udara, Tanah)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Efek Rumah Kaca, Pemanasan Global, Dan Perubahan Iklim",
            "halaman": 3
          },
          {
            "huruf": "C-D",
            "judul": "Krisis Energi, Krisis Air Bersih, Ketersediaan Pangan, Dan Biodiversitas",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "AKSI MITIGASI, ADAPTASI, PRINSIP 5R, DAN SDGs",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ipa/kelas-9/bab-07/pdf/smp9-ipa-bab07-isu-isu-lingkungan.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/ipa/kelas-9/bab-07/pdf/smp9-ipa-bab07-isu-isu-lingkungan.pdf",
        "fileSizeMB": 3.09
      }
    ]
  },
  {
    "kode": "bind",
    "nama": "Bahasa Indonesia",
    "judulKartu": "Bahasa Indonesia Kelas 9",
    "deskripsi": "Teks deskripsi, prosedur, rekon, eksplanasi, laporan & teks argumentasi-diskusi.",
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
        "babId": "smp9-bind-bab-01",
        "mapelKode": "bind",
        "kelas": 9,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Demi Keluarga",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Teks Deskripsi Sudut Pandang Orang Pertama Dan Penguatan Emosi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Ide Pokok, Ide Pendukung, Dan 4 Jenis Paragraf",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kohesi, Koherensi, Dan Konjungsi Antarparagraf",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Kata Serapan (daerah & Asing) Serta Membaca Infografik",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Teks Deskripsi Keluarga",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-9/bab-01/pdf/smp9-bind-bab01-demi-keluarga.pdf",
        "halamanLatihan": 6,
        "halamanKunci": 7,
        "storagePath": "materi/bahasa-indonesia/kelas-9/bab-01/pdf/smp9-bind-bab01-demi-keluarga.pdf",
        "fileSizeMB": 2.12
      },
      {
        "babId": "smp9-bind-bab-02",
        "mapelKode": "bind",
        "kelas": 9,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Buku-buku Berbicara",
        "jumlahHalaman": 6,
        "estimasiMenit": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Mengubah Kutipan Cerpen Menjadi Teks Prosedur (alih Wahana)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Poster Dan Infografik Kampanye Literasi",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Resensi Dan Menanggapi Buku Fiksi VS. Nonfiksi",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Kaidah EYD V — Peluluhan K–t–s–p, Di- VS Di, Dan Daftar Pustaka",
            "halaman": 3
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Teks Prosedur Literasi",
            "halaman": 4
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-9/bab-02/pdf/smp9-bind-bab02-buku-buku-berbicara.pdf",
        "halamanLatihan": 5,
        "halamanKunci": 6,
        "storagePath": "materi/bahasa-indonesia/kelas-9/bab-02/pdf/smp9-bind-bab02-buku-buku-berbicara.pdf",
        "fileSizeMB": 1.7
      },
      {
        "babId": "smp9-bind-bab-03",
        "mapelKode": "bind",
        "kelas": 9,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Komunikasi Ujung Jari",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Teks Rekon (pribadi, Faktual, Dan Imajinatif)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Membedakan Fakta, Opini, Dan Asumsi Secara Tajam",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kosakata Media Digital Baku (kbbi) Dan Etika Berbahasa Daring",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Membaca Kritis Teks Digital Dan Etika Komunikasi Santun",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Teks Rekon Faktual Digital",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-9/bab-03/pdf/smp9-bind-bab03-komunikasi-ujung-jari.pdf",
        "halamanLatihan": 6,
        "halamanKunci": 7,
        "storagePath": "materi/bahasa-indonesia/kelas-9/bab-03/pdf/smp9-bind-bab03-komunikasi-ujung-jari.pdf",
        "fileSizeMB": 1.82
      },
      {
        "babId": "smp9-bind-bab-04",
        "mapelKode": "bind",
        "kelas": 9,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Dari Hobi Menjadi Pundi-pundi",
        "jumlahHalaman": 6,
        "estimasiMenit": 12,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Teks Eksplanasi — Menjawab \"mengapa\" Dan \"bagaimana\"",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Kaidah Kebahasaan Teks Eksplanasi (kausalitas & Kronologis)",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Teks Pidato Dan 4 Metode Berpidato Di Depan Umum",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Iklan, Slogan, Poster Usaha, Dan Menilai Informasi",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Teks Eksplanasi Kewirausahaan",
            "halaman": 4
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-9/bab-04/pdf/smp9-bind-bab04-dari-hobi-menjadi-pundi-pundi.pdf",
        "halamanLatihan": 5,
        "halamanKunci": 6,
        "storagePath": "materi/bahasa-indonesia/kelas-9/bab-04/pdf/smp9-bind-bab04-dari-hobi-menjadi-pundi-pundi.pdf",
        "fileSizeMB": 1.77
      },
      {
        "babId": "smp9-bind-bab-05",
        "mapelKode": "bind",
        "kelas": 9,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "Menuju Laut",
        "jumlahHalaman": 10,
        "estimasiMenit": 20,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Teks Laporan Hasil Pengamatan (observasi) VS. Teks Deskripsi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Kaidah Kebahasaan Laporan Ilmiah Dan Istilah Maritim Baku",
            "halaman": 4
          },
          {
            "huruf": "C",
            "judul": "Mengapresiasi Puisi Dan Cerpen Bertema Bahari",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Menyajikan Laporan Lisan/visual Dan Sumber Referensi Sahih",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Teks Laporan Pengamatan Bahari",
            "halaman": 7
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-9/bab-05/pdf/smp9-bind-bab05-menuju-laut.pdf",
        "halamanLatihan": 9,
        "halamanKunci": 10,
        "storagePath": "materi/bahasa-indonesia/kelas-9/bab-05/pdf/smp9-bind-bab05-menuju-laut.pdf",
        "fileSizeMB": 2.38
      },
      {
        "babId": "smp9-bind-bab-06",
        "mapelKode": "bind",
        "kelas": 9,
        "semester": 2,
        "babNomor": 6,
        "judulBab": "Merencanakan Masa Depan",
        "jumlahHalaman": 10,
        "estimasiMenit": 20,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Teks Argumentasi Dan Teks Diskusi (pro–kontra)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Menggali Argumen Logis, Bukti Data, Dan Menghindari Sesat Pikir (logical Fallacy)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Kalimat Efektif Dan Penyuntingan EYD V Lengkap",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Menulis Esai Rencana Masa Depan, Surat Resmi, Dan Peta Cita-cita",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Bedah Wacana Literasi Utuh — Teks Diskusi Masa Depan",
            "halaman": 6
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-indonesia/kelas-9/bab-06/pdf/smp9-bind-bab06-merencanakan-masa-depan.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 10,
        "storagePath": "materi/bahasa-indonesia/kelas-9/bab-06/pdf/smp9-bind-bab06-merencanakan-masa-depan.pdf",
        "fileSizeMB": 1.97
      }
    ]
  },
  {
    "kode": "bing",
    "nama": "Bahasa Inggris",
    "judulKartu": "Bahasa Inggris Kelas 9",
    "deskripsi": "Report text (fauna), recount trips, narrative stories, digital life & eco-campaigns.",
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
        "babId": "smp9-bing-bab-01",
        "mapelKode": "bing",
        "kelas": 9,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Exploring Fauna Of Indonesia",
        "jumlahHalaman": 10,
        "estimasiMenit": 20,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Report Text Anatomy — Bedah Struktur Teks Laporan Faktual",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Noun Groups (kelompok Kata Benda Penggambar Satwa)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Has / Have Dan Possessive Adjectives Untuk Deskripsi Satwa",
            "halaman": 5
          },
          {
            "huruf": "D",
            "judul": "Passive Voice (simple Present) Dalam Teks Laporan Ilmiah",
            "halaman": 6
          },
          {
            "huruf": "E",
            "judul": "Kosakata Fauna, Dialog Dwibahasa, Dan Bedah Teks Report Utuh",
            "halaman": 7
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-9/bab-01/pdf/smp9-bing-bab01-exploring-fauna-of-indonesia.pdf",
        "halamanLatihan": 9,
        "halamanKunci": 10,
        "storagePath": "materi/bahasa-inggris/kelas-9/bab-01/pdf/smp9-bing-bab01-exploring-fauna-of-indonesia.pdf",
        "fileSizeMB": 3.33
      },
      {
        "babId": "smp9-bing-bab-02",
        "mapelKode": "bing",
        "kelas": 9,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Taking Trips",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Recount Text Anatomy — Menceritakan Pengalaman Perjalanan Nyata",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Simple Past Tense (verbal V2/did Dan Nominal Was/were)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Past Continuous Tense Dan Konjungsi When VS. While",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Time Connectives Dan Pertanyaan Wh-questions Perjalanan",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Kosakata Wisata, Dialog Dwibahasa, Dan Bedah Teks Recount Utuh",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-9/bab-02/pdf/smp9-bing-bab02-taking-trips.pdf",
        "halamanLatihan": 6,
        "halamanKunci": 7,
        "storagePath": "materi/bahasa-inggris/kelas-9/bab-02/pdf/smp9-bing-bab02-taking-trips.pdf",
        "fileSizeMB": 2.58
      },
      {
        "babId": "smp9-bing-bab-03",
        "mapelKode": "bing",
        "kelas": 9,
        "semester": 1,
        "babNomor": 3,
        "judulBab": "Journeys To The Fantasy Worlds",
        "jumlahHalaman": 8,
        "estimasiMenit": 16,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Narrative Text Anatomy — Struktur Dongeng Dan Dunia Fantasi",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Direct Speech VS. Indirect (reported) Speech",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Narrative Verbs (action, Saying, Dan Thinking/feeling Verbs)",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Story Elements, Character Traits, And Extracting Moral Value",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Kosakata Fantasi, Dialog, Dan Bedah Teks Narrative Utuh",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-9/bab-03/pdf/smp9-bing-bab03-journeys-to-the-fantasy-worlds.pdf",
        "halamanLatihan": 7,
        "halamanKunci": 8,
        "storagePath": "materi/bahasa-inggris/kelas-9/bab-03/pdf/smp9-bing-bab03-journeys-to-the-fantasy-worlds.pdf",
        "fileSizeMB": 2.9
      },
      {
        "babId": "smp9-bing-bab-04",
        "mapelKode": "bing",
        "kelas": 9,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Upcycling Used Materials",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Upcycling, Describing Materials (made Of), And Functions (used For)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Order Of Adjectives (urutan Kata Sifat Beruntun — Osascomp)",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Passive Voice (simple Past: Was / Were + V3)",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Shopping, Price Tags, And Bargaining Expressions (they're On Sale!)",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Dialog Bazar Dwibahasa Dan Bedah Poster Charity Sale Utuh",
            "halaman": 4
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-9/bab-04/pdf/smp9-bing-bab04-upcycling-used-materials.pdf",
        "halamanLatihan": 6,
        "halamanKunci": 7,
        "storagePath": "materi/bahasa-inggris/kelas-9/bab-04/pdf/smp9-bing-bab04-upcycling-used-materials.pdf",
        "fileSizeMB": 2.57
      },
      {
        "babId": "smp9-bing-bab-05",
        "mapelKode": "bing",
        "kelas": 9,
        "semester": 2,
        "babNomor": 5,
        "judulBab": "Digital Life",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Procedure Text Anatomy — Panduan Langkah Di Era Digital",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Imperative Sentences (perintah, Larangan, Dan Ajakan Sopan)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Sequence Connectors & Logical Ordering In Digital Guides",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Modal Verbs (should / Must / Can) Untuk Keamanan Digital (staying Safe Online)",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Kosakata Literasi Digital, Dialog, Dan Bedah Teks Procedure Utuh (turn Back Hoax!)",
            "halaman": 4
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/bahasa-inggris/kelas-9/bab-05/pdf/smp9-bing-bab05-digital-life.pdf",
        "halamanLatihan": 6,
        "halamanKunci": 7,
        "storagePath": "materi/bahasa-inggris/kelas-9/bab-05/pdf/smp9-bing-bab05-digital-life.pdf",
        "fileSizeMB": 1.89
      }
    ]
  },
  {
    "kode": "ips",
    "nama": "IPS",
    "judulKartu": "IPS Kelas 9",
    "deskripsi": "Perubahan sosial-globalisasi, perkembangan ekonomi digital, tantangan pembangunan & kerja sama dunia.",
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
        "babId": "smp9-ips-bab-01",
        "mapelKode": "ips",
        "kelas": 9,
        "semester": 1,
        "babNomor": 1,
        "judulBab": "Manusia Dan Perubahan",
        "jumlahHalaman": 9,
        "estimasiMenit": 18,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Hakikat Dan Bentuk-bentuk Perubahan Sosial",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Faktor Penyebab, Pendorong, Penghambat, Dan Dampak Perubahan Sosial",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Modernisasi Masyarakat Indonesia",
            "halaman": 4
          },
          {
            "huruf": "D",
            "judul": "Globalisasi Dan Dampaknya",
            "halaman": 5
          },
          {
            "huruf": "E",
            "judul": "Kearifan Lokal Di Tengah Arus Globalisasi",
            "halaman": 7
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ips/kelas-9/bab-01/pdf/smp9-ips-bab01-manusia-dan-perubahan.pdf",
        "halamanLatihan": 8,
        "halamanKunci": 9,
        "storagePath": "materi/ips/kelas-9/bab-01/pdf/smp9-ips-bab01-manusia-dan-perubahan.pdf",
        "fileSizeMB": 4.07
      },
      {
        "babId": "smp9-ips-bab-02",
        "mapelKode": "ips",
        "kelas": 9,
        "semester": 1,
        "babNomor": 2,
        "judulBab": "Perkembangan Ekonomi Digital",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Sejarah, Syarat, Fungsi, Dan Jenis-jenis Uang",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Lembaga Keuangan Bank Dan Bukan Bank (lkbb)",
            "halaman": 3
          },
          {
            "huruf": "C-D",
            "judul": "Masyarakat Jaringan Dan Ekosistem Ekonomi Digital",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Literasi Finansial Dan Keamanan Transaksi Digital",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ips/kelas-9/bab-02/pdf/smp9-ips-bab02-perkembangan-ekonomi-digital.pdf",
        "halamanLatihan": 6,
        "halamanKunci": 7,
        "storagePath": "materi/ips/kelas-9/bab-02/pdf/smp9-ips-bab02-perkembangan-ekonomi-digital.pdf",
        "fileSizeMB": 2.74
      },
      {
        "babId": "smp9-ips-bab-03",
        "mapelKode": "ips",
        "kelas": 9,
        "semester": 2,
        "babNomor": 3,
        "judulBab": "Tantangan Pembangunan Indonesia",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Pembangunan Indonesia Masa Orde Lama (1945–1966)",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Pembangunan Indonesia Masa Orde Baru (1966–1998)",
            "halaman": 3
          },
          {
            "huruf": "C",
            "judul": "Pembangunan Indonesia Masa Reformasi Hingga Indonesia Emas 2045",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Tolok Ukur Kemajuan Pembangunan & Negara Maju VS Berkembang",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "Potensi Kekayaan Alam Indonesia Dan Strategi Hilirisasi",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ips/kelas-9/bab-03/pdf/smp9-ips-bab03-tantangan-pembangunan-indonesia.pdf",
        "halamanLatihan": 6,
        "halamanKunci": 7,
        "storagePath": "materi/ips/kelas-9/bab-03/pdf/smp9-ips-bab03-tantangan-pembangunan-indonesia.pdf",
        "fileSizeMB": 2.74
      },
      {
        "babId": "smp9-ips-bab-04",
        "mapelKode": "ips",
        "kelas": 9,
        "semester": 2,
        "babNomor": 4,
        "judulBab": "Kerja Sama Dunia",
        "jumlahHalaman": 7,
        "estimasiMenit": 14,
        "subbab": [
          {
            "huruf": "A",
            "judul": "Keragaman Lingkungan Alam Dan Persebaran Masyarakat Dunia",
            "halaman": 2
          },
          {
            "huruf": "B",
            "judul": "Konsep Dan Bentuk Kerja Sama Internasional",
            "halaman": 2
          },
          {
            "huruf": "C",
            "judul": "Profil Organisasi Kerja Sama Regional Dan Global",
            "halaman": 3
          },
          {
            "huruf": "D",
            "judul": "Politik Luar Negeri Bebas Aktif Dan Peran Indonesia Di Dunia",
            "halaman": 4
          },
          {
            "huruf": "E",
            "judul": "TUJUAN PEMBANGUNAN BERKELANJUTAN (SDGs / TPB) 2030",
            "halaman": 5
          }
        ],
        "pdfUrl": "https://hqoasblnrsijbflupoir.supabase.co/storage/v1/object/public/materi-bimbel/materi/ips/kelas-9/bab-04/pdf/smp9-ips-bab04-kerja-sama-dunia.pdf",
        "halamanLatihan": 6,
        "halamanKunci": 7,
        "storagePath": "materi/ips/kelas-9/bab-04/pdf/smp9-ips-bab04-kerja-sama-dunia.pdf",
        "fileSizeMB": 3.0
      }
    ]
  }
];

export const ELEARNING_SMP9_ALL_BABS = ELEARNING_SMP9_MAPEL.flatMap((m) =>
  m.babs.map((b) => ({ ...b, mapelNama: m.nama, mapelWarna: m.warna, mapelEmoji: m.emoji }))
);

export function isSiswaSmpKelas9(kelasRaw = '') {
  const s = String(kelasRaw || '').toLowerCase().trim();
  if (!s) return false;
  if (s.includes('sd') || s.includes('sma') || s.includes('smk') || s.includes('utbk') || s.includes('snbt')) return false;
  if (/(?:^|[^0-9])9[a-z]?(?:$|[^a-z0-9])/.test(s)) return true;
  if (/\bix\b/.test(s) && (s.includes('smp') || s.includes('mts') || s.includes('kelas'))) return true;
  return false;
}

export function cocokMapelSmp9(mapelObj, enrolledSubjects = []) {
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
