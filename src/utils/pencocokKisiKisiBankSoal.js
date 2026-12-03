// src/utils/pencocokKisiKisiBankSoal.js
// ==============================================================================
// MESIN PENCOCOK KISI-KISI UJIAN KE BANK SOAL GEMILANG (PURE JS)
// Memudahkan tentor kelas reguler menempelkan kisi-kisi ujian dari siswa,
// lalu secara otomatis menyusun paket soal HOTS & bergambar yang paling relevan
// dari Bank Soal Gemilang (SMP, SD, SMA/UTBK, dan Firestore).
// ==============================================================================

const STOPWORDS_ID = new Set([
  'dan', 'atau', 'yang', 'di', 'ke', 'dari', 'pada', 'dalam', 'untuk', 'dengan',
  'tentang', 'mengenai', 'siswa', 'dapat', 'mampu', 'menentukan', 'menghitung',
  'menjelaskan', 'menganalisis', 'memahami', 'mengidentifikasi', 'menyelesaikan',
  'masalah', 'soal', 'materi', 'bab', 'subbab', 'kelas', 'semester', 'ujian',
  'pts', 'pas', 'pat', 'uts', 'uas', 'tka', 'smp', 'sma', 'sd', 'serta',
  'seperti', 'adalah', 'yaitu', 'antara', 'lain', 'berbagai', 'secara', 'tepat',
  'benar', 'menggunakan', 'berdasarkan', 'disajikan', 'diberikan', 'peserta',
  'didik', 'indikator', 'kompetensi', 'dasar', 'elemen', 'topik', 'bagian',
  // Kata umum yang sering memicu salah cocok (mis. "teks" cocok ke semua soal bacaan)
  'teks', 'text', 'bacaan', 'wacana', 'jenis', 'struktur', 'unsur', 'bahasa',
  'kalimat', 'paragraf', 'pengertian', 'ciri', 'contoh', 'fungsi', 'tujuan',
]);

// Kamus perluasan konsep kurikulum agar kisi-kisi singkat tetap menemukan soal HOTS terkait
const KAMUS_PERLUASAN_TOPIK = {
  bilangan: ['bulat', 'pecahan', 'desimal', 'persen', 'pangkat', 'akar', 'fpb', 'kpk', 'operasi', 'suhu', 'skor'],
  pecahan: ['desimal', 'persen', 'rasional', 'perbandingan', 'operasi'],
  pangkat: ['eksponen', 'akar', 'notasi ilmiah', 'bilangan berpangkat'],
  akar: ['bentuk akar', 'pangkat', 'merasionalkan', 'eksponen'],
  perbandingan: ['senilai', 'berbalik nilai', 'skala', 'rasio', 'peta', 'kecepatan'],
  aritmetika: ['diskon', 'untung', 'rugi', 'bunga', 'pajak', 'bruto', 'netto', 'tara', 'harga'],
  aljabar: ['variabel', 'koefisien', 'suku', 'faktorisasi', 'persamaan', 'pertidaksamaan'],
  spldv: ['persamaan linear', 'dua variabel', 'eliminasi', 'substitusi', 'harga', 'sistem persamaan'],
  persamaan: ['linear', 'kuadrat', 'spldv', 'variabel', 'akar persamaan', 'grafik'],
  fungsi: ['relasi', 'domain', 'kodomain', 'range', 'gradien', 'garis lurus', 'f(x)'],
  gradien: ['garis lurus', 'kemiringan', 'persamaan garis', 'sejajar', 'tegak lurus'],
  pola: ['barisan', 'deret', 'aritmetika', 'geometri', 'suku ke', 'bilangan'],
  pythagoras: ['segitiga siku', 'siku-siku', 'hipotenusa', 'sisi miring', 'triple pythagoras'],
  segitiga: ['pythagoras', 'sudut', 'luas', 'keliling', 'kesebangunan', 'kongruen'],
  sudut: ['sejajar', 'berpelurus', 'berpenyiku', 'bertolak belakang', 'sehadap', 'segitiga'],
  lingkaran: ['jari-jari', 'diameter', 'busur', 'juring', 'keliling', 'luas', 'phi'],
  bangun: ['kubus', 'balok', 'prisma', 'limas', 'tabung', 'kerucut', 'bola', 'volume', 'luas permukaan'],
  ruang: ['kubus', 'balok', 'prisma', 'limas', 'tabung', 'kerucut', 'bola', 'volume', 'luas permukaan'],
  kesebangunan: ['kongruen', 'sebangun', 'perbandingan sisi', 'segitiga', 'tinggi menara', 'bayangan'],
  transformasi: ['translasi', 'refleksi', 'rotasi', 'dilatasi', 'pencerminan', 'pergeseran', 'koordinat'],
  statistika: ['mean', 'rata-rata', 'median', 'modus', 'diagram', 'tabel', 'frekuensi', 'kuartil'],
  peluang: ['dadu', 'koin', 'sampel', 'kejadian', 'probabilitas', 'frekuensi harapan'],

  // IPA (Biologi, Fisika, Kimia)
  sel: ['organel', 'mitokondria', 'kloroplas', 'membran', 'inti sel', 'nukleus', 'vakuola', 'tumbuhan', 'hewan', 'jaringan'],
  mikroskop: ['lensa', 'perbesaran', 'sel', 'preparat', 'objektif', 'okuler'],
  klasifikasi: ['makhluk hidup', 'kingdom', 'monera', 'protista', 'fungi', 'plantae', 'animalia', 'dikotom', 'takson'],
  ekosistem: ['rantai makanan', 'jaring makanan', 'biotik', 'abiotik', 'simbiosis', 'pencemaran', 'lingkungan', 'produsen', 'konsumen'],
  pencernaan: ['enzim', 'lambung', 'usus', 'amilase', 'pepsin', 'tripsin', 'nutrisi', 'karbohidrat', 'protein'],
  pernapasan: ['paru-paru', 'alveolus', 'trakea', 'diafragma', 'inspirasi', 'ekspirasi', 'oksigen', 'respirasi'],
  peredaran: ['jantung', 'darah', 'arteri', 'vena', 'kapiler', 'eritrosit', 'leukosit', 'pembuluh'],
  ekskresi: ['ginjal', 'nefron', 'filtrasi', 'urine', 'hati', 'kulit', 'paru-paru'],
  reproduksi: ['mitosis', 'meiosis', 'ovarium', 'testis', 'fertilisasi', 'menstruasi', 'penyerbukan'],
  pewarisan: ['genetika', 'mendel', 'genotipe', 'fenotipe', 'persilangan', 'monohibrid', 'dihibrid', 'kromosom', 'dna'],
  bioteknologi: ['fermentasi', 'ragi', 'tempe', 'yogurt', 'tapai', 'rekayasa genetika', 'kultur jaringan'],
  fotosintesis: ['klorofil', 'cahaya', 'karbon dioksida', 'oksigen', 'amilum', 'daun', 'stomata', 'sachs', 'ingenhousz'],
  pengukuran: ['besaran', 'satuan', 'jangka sorong', 'mikrometer', 'neraca', 'stopwatch', 'massa jenis'],
  kalor: ['suhu', 'termometer', 'pemuaian', 'konduksi', 'konveksi', 'radiasi', 'asas black', 'kalor jenis'],
  zat: ['padat', 'cair', 'gas', 'perubahan fisika', 'perubahan kimia', 'asam', 'basa', 'ph', 'campuran', 'pemisahan', 'atom', 'molekul', 'ion'],
  gerak: ['kecepatan', 'percepatan', 'glb', 'glbb', 'newton', 'gaya', 'resultan', 'inersia', 'grafik'],
  gaya: ['newton', 'gesek', 'berat', 'resultan', 'usaha', 'energi', 'pesawat sederhana', 'tuas', 'katrol', 'bidang miring'],
  energi: ['kinetik', 'potensial', 'mekanik', 'usaha', 'daya', 'watt', 'joule', 'hukum kekekalan'],
  tekanan: ['hidrostatis', 'pascal', 'archimedes', 'gaya apung', 'massa jenis', 'bejana berhubungan'],
  getaran: ['gelombang', 'frekuensi', 'periode', 'amplitudo', 'panjang gelombang', 'bunyi', 'resonansi', 'sonar'],
  cahaya: ['cermin', 'lensa', 'pembiasan', 'pemantulan', 'fokus', 'bayangan', 'mata', 'miopi', 'hipermetropi', 'optik'],
  listrik: ['arus', 'tegangan', 'hambatan', 'ohm', 'seri', 'paralel', 'rangkaian', 'daya', 'kwh', 'statis', 'coulomb', 'dinamis'],
  magnet: ['elektromagnet', 'induksi', 'trafo', 'transformator', 'kutub', 'lorentz', 'medan magnet'],
  tata: ['surya', 'planet', 'rotasi', 'revolusi', 'gerhana', 'bulan', 'matahari', 'pasang surut'],

  // Bahasa Indonesia
  ide: ['pokok', 'gagasan utama', 'kalimat utama', 'simpulan'],
  prosedur: ['langkah', 'petunjuk', 'imperatif', 'konjungsi temporal'],
  berita: ['adiksimba', '5w+1h', 'teras berita', 'fakta', 'opini'],
  puisi: ['majas', 'rima', 'citraan', 'amanat', 'tema', 'larik', 'bait', 'suasana'],
  cerpen: ['tokoh', 'watak', 'latar', 'alur', 'konflik', 'amanat', 'sudut pandang', 'fabel', 'fantasi'],
  eyd: ['ejaan', 'tanda baca', 'kapital', 'kalimat efektif', 'kata baku', 'imbuhan', 'konjungsi'],

  // Bahasa Inggris
  narrative: ['story', 'fable', 'legend', 'folktale', 'fairy tale', 'once upon a time', 'moral value', 'character', 'orientation', 'complication', 'resolution'],
  naratif: ['narrative', 'story', 'fable', 'legend', 'folktale', 'once upon a time', 'moral value', 'complication'],
  narratif: ['narrative', 'story', 'fable', 'legend', 'folktale', 'once upon a time', 'moral value', 'complication'],
  imajinatif: ['narrative', 'story', 'fable', 'legend', 'folktale', 'fairy tale', 'once upon a time', 'moral value'],
  recount: ['experience', 'holiday', 'vacation', 'trip', 'visited', 'diary', 'events', 'last week', 'yesterday'],
  past: ['simple past', 'past tense', 'verb 2', 'yesterday', 'last week', 'ago', 'was', 'were', 'did', 'went', 'visited'],
  tense: ['past tense', 'present tense', 'verb', 'was', 'were', 'did'],
  procedure: ['steps', 'ingredients', 'how to', 'manual', 'recipe', 'imperative'],
  descriptive: ['describe', 'appearance', 'place', 'animal', 'person', 'adjectives'],
  report: ['general classification', 'scientific', 'habitat', 'species', 'facts'],
  notice: ['announcement', 'caution', 'warning', 'label', 'advertisement', 'invitation', 'greeting card'],
};

function normalisasiTeks(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ekstrakKataKunci(teks = '') {
  const norm = normalisasiTeks(teks);
  if (!norm) return [];
  const tokens = norm
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS_ID.has(w) && !/^\d+$/.test(w));
  return [...new Set(tokens)];
}

function perluasKataKunci(kataKunci = []) {
  const tambahan = new Set();
  kataKunci.forEach((k) => {
    if (KAMUS_PERLUASAN_TOPIK[k]) {
      KAMUS_PERLUASAN_TOPIK[k].forEach((sin) => tambahan.add(sin));
    }
    // Cek juga kecocokan parsial (misal "kelistrikan" -> "listrik")
    Object.keys(KAMUS_PERLUASAN_TOPIK).forEach((root) => {
      if (root.length >= 4 && k.includes(root) && k !== root) {
        tambahan.add(root);
        KAMUS_PERLUASAN_TOPIK[root].forEach((sin) => tambahan.add(sin));
      }
    });
  });
  // Hapus yang sudah ada di kataKunci utama
  const utamaSet = new Set(kataKunci);
  return [...tambahan].filter((x) => !utamaSet.has(x));
}

/**
 * Memecah teks kisi-kisi yang ditempel tentor (baris bernomor, bullet, titik koma, atau koma)
 * menjadi daftar poin kisi-kisi yang bersih.
 */
export function parseKisiKisi(teksKisiKisi = '') {
  const raw = String(teksKisiKisi || '').trim();
  if (!raw) return [];

  // Pecah per baris terlebih dahulu; jika cuma 1 baris panjang, pecah pakai ';' atau ','
  let potongan = raw
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (potongan.length === 1) {
    if (potongan[0].includes(';')) {
      potongan = potongan[0].split(';').map((s) => s.trim()).filter(Boolean);
    } else if (potongan[0].includes(',') && potongan[0].length > 35) {
      potongan = potongan[0].split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  const hasil = [];
  potongan.forEach((item) => {
    const bersih = item
      .replace(/^\s*(?:\d+[.)]\s*|[-•*–—]\s*|[a-z][.)]\s*)/i, '')
      .trim();
    if (!bersih || bersih.length < 2) return;
    const kataKunci = ekstrakKataKunci(bersih);
    const kataPerluasan = perluasKataKunci(kataKunci);
    hasil.push({
      nomor: hasil.length + 1,
      teks: bersih,
      frasaNorm: normalisasiTeks(bersih),
      kataKunci,
      kataPerluasan,
    });
  });

  return hasil;
}

/**
 * Menebak kode subtes Bank Soal dari nama mata pelajaran di kuis guru.
 */
export function tebakSubtesDariMapel(namaMapel = '', jenjang = 'SMP') {
  const m = normalisasiTeks(namaMapel);
  if (!m) return jenjang === 'SMA' ? 'SEMUA' : 'MTK';

  if (jenjang === 'SMA') {
    if (m.includes('matematika') || m.includes('mtk')) return 'PM';
    if (m.includes('kuantitatif')) return 'PK';
    if (m.includes('inggris') || m.includes('english')) return 'LBING';
    if (m.includes('indonesia') || m.includes('literasi')) return 'LBIN';
    if (m.includes('bacaan') || m.includes('menulis')) return 'PBM';
    if (m.includes('penalaran')) return 'PU';
    return 'SEMUA';
  }

  if (m.includes('matematika') || m.includes('mtk') || m.includes('numerasi')) return 'MTK';
  if (
    m.includes('ipa') || m.includes('biologi') || m.includes('fisika') ||
    m.includes('kimia') || m.includes('sains') || m.includes('ipas')
  ) {
    return jenjang === 'SD' ? 'SEMUA' : 'IPA';
  }
  if (m.includes('inggris') || m.includes('english') || m.includes('big')) {
    return jenjang === 'SD' ? 'SEMUA' : 'BIG';
  }
  if (m.includes('indonesia') || m.includes('bindo') || m.includes('literasi')) return 'BIN';

  return 'SEMUA';
}

function bangunKorpusSoal(soal) {
  const meta = normalisasiTeks(
    [soal.namaBab, soal.bab, soal.materi, soal.topik, soal.mataPelajaran].filter(Boolean).join(' ')
  );
  const isi = normalisasiTeks(
    [
      soal.teksSoal || soal.soal,
      soal.bacaan || soal.wacana,
      Array.isArray(soal.pernyataan) ? soal.pernyataan.map((p) => p.teks || p.pernyataan || '').join(' ') : '',
    ]
      .filter(Boolean)
      .join(' ')
  );
  const bahas = normalisasiTeks(soal.pembahasan || '');
  return { meta, isi, bahas };
}

function hitungSkorKecocokan(korpus, soal, poinKisi, prioritasVisual = true) {
  let skor = 0;
  const kataCocok = [];

  // 1. Kecocokan frasa utuh
  if (poinKisi.frasaNorm.length >= 4) {
    if (korpus.meta.includes(poinKisi.frasaNorm)) skor += 22;
    else if (korpus.isi.includes(poinKisi.frasaNorm)) skor += 15;
    else if (korpus.bahas.includes(poinKisi.frasaNorm)) skor += 8;
  }

  // 2. Kecocokan kata kunci utama
  poinKisi.kataKunci.forEach((kw) => {
    let hit = false;
    if (korpus.meta.includes(kw)) {
      skor += 10;
      hit = true;
    }
    if (korpus.isi.includes(kw)) {
      skor += 6;
      hit = true;
    }
    if (korpus.bahas.includes(kw)) {
      skor += 3;
      hit = true;
    }
    if (hit) kataCocok.push(kw);
  });

  // 3. Kecocokan kata perluasan konsep (sinonim kurikulum)
  let hitPerluasan = 0;
  poinKisi.kataPerluasan.forEach((syn) => {
    if (hitPerluasan >= 4) return;
    if (korpus.meta.includes(syn)) {
      skor += 4.5;
      hitPerluasan += 1;
      kataCocok.push(syn);
    } else if (korpus.isi.includes(syn)) {
      skor += 3;
      hitPerluasan += 1;
      kataCocok.push(syn);
    } else if (korpus.bahas.includes(syn)) {
      skor += 1.5;
      hitPerluasan += 1;
    }
  });

  // Hanya beri bonus kualitas HOTS/visual jika soal memang relevan dengan kisi-kisi
  if (skor > 0) {
    const punyaGambar = Array.isArray(soal.gambarUrls) && soal.gambarUrls.length > 0;
    const punyaTabel = Boolean(soal.tabelSoal || soal.tabel);
    if (prioritasVisual && punyaGambar) skor += 3.5;
    if (punyaTabel) skor += 2;
    if ((soal.pembahasan || '').length > 50) skor += 1;
    if (soal.tipeSoal === 'benar_salah' || soal.tipeSoal === 'pg_kompleks') skor += 1;
  }

  return { skor, kataCocok: [...new Set(kataCocok)].slice(0, 4) };
}

/**
 * Menyusun paket soal dari Bank Soal secara proporsional mengikuti setiap poin kisi-kisi.
 */
export function susunSoalDariKisiKisi({
  kisiKisiTeks = '',
  bankSoal = [],
  subtesKode = 'SEMUA',
  jumlahTarget = 10,
  prioritasVisual = true,
  idSudahAda = [],
}) {
  const poinList = parseKisiKisi(kisiKisiTeks);
  const excludeSet = new Set(idSudahAda.map(String));

  const kandidat = (Array.isArray(bankSoal) ? bankSoal : []).filter((s) => {
    if (!s || !s.id) return false;
    if (excludeSet.has(String(s.id))) return false;
    if (subtesKode && subtesKode !== 'SEMUA' && s.subtesKode !== subtesKode) return false;
    return true;
  });

  if (kandidat.length === 0 || poinList.length === 0) {
    return {
      poinKisi: poinList,
      hasilSoal: [],
      ringkasanPerKisi: poinList.map((p) => ({
        nomor: p.nomor,
        teks: p.teks,
        jumlahDitemukan: 0,
        jumlahDipilih: 0,
      })),
      totalKandidat: kandidat.length,
    };
  }

  const korpusMap = new Map();
  kandidat.forEach((s) => {
    korpusMap.set(s.id, bangunKorpusSoal(s));
  });

  // Hitung ranking soal per poin kisi-kisi
  const rankingPerPoin = poinList.map((poin) => {
    const daftarCocok = [];
    kandidat.forEach((soal) => {
      const { skor, kataCocok } = hitungSkorKecocokan(korpusMap.get(soal.id), soal, poin, prioritasVisual);
      if (skor >= 4.5) {
        daftarCocok.push({ soal, skor, kataCocok, poin });
      }
    });
    daftarCocok.sort((a, b) => b.skor - a.skor);
    return { poin, daftarCocok };
  });

  // Distribusi merata (round-robin) agar setiap poin kisi-kisi terwakili
  const targetFix = Math.max(1, Math.min(Number(jumlahTarget) || 10, kandidat.length));
  const terpilihIds = new Set();
  const hasilSoal = [];
  const jumlahDipilihPerPoin = new Map();
  poinList.forEach((p) => jumlahDipilihPerPoin.set(p.nomor, 0));

  let adaProgres = true;
  while (hasilSoal.length < targetFix && adaProgres) {
    adaProgres = false;
    for (const bucket of rankingPerPoin) {
      if (hasilSoal.length >= targetFix) break;
      const next = bucket.daftarCocok.find((item) => !terpilihIds.has(item.soal.id));
      if (next) {
        terpilihIds.add(next.soal.id);
        hasilSoal.push({
          soal: next.soal,
          kisiNomor: bucket.poin.nomor,
          kisiTeks: bucket.poin.teks,
          skorCocok: Math.round(next.skor * 10) / 10,
          kataCocok: next.kataCocok,
          sumberCocok: 'kisi',
        });
        jumlahDipilihPerPoin.set(bucket.poin.nomor, (jumlahDipilihPerPoin.get(bucket.poin.nomor) || 0) + 1);
        adaProgres = true;
      }
    }
  }

  // Urutkan hasil sesuai urutan nomor kisi-kisi agar rapi untuk kuis siswa
  hasilSoal.sort((a, b) => a.kisiNomor - b.kisiNomor || b.skorCocok - a.skorCocok);

  const ringkasanPerKisi = rankingPerPoin.map((bucket) => ({
    nomor: bucket.poin.nomor,
    teks: bucket.poin.teks,
    jumlahDitemukan: bucket.daftarCocok.length,
    jumlahDipilih: jumlahDipilihPerPoin.get(bucket.poin.nomor) || 0,
  }));

  return {
    poinKisi: poinList,
    hasilSoal,
    ringkasanPerKisi,
    totalKandidat: kandidat.length,
  };
}

/**
 * Menyiapkan daftar kandidat ringkas untuk dikirim ke AI Kurator (/api/kurasiKisiKisiBankSoal).
 * - Jika jumlah soal pada mapel <= maxKandidat (mis. BIG 122, IPA 122), SELURUH soal dikirim
 *   agar AI membaca 100% isi bank soal tanpa ada yang terlewat.
 * - Jika > maxKandidat (mis. MTK 249, BIN 250), diurutkan terlebih dahulu dari yang paling relevan
 *   agar AI selalu menerima kandidat terbaik.
 */
export function pilihKandidatUntukAI({
  kisiKisiTeks = '',
  bankSoal = [],
  subtesKode = 'SEMUA',
  maxKandidat = 160,
  idSudahAda = [],
}) {
  const poinList = parseKisiKisi(kisiKisiTeks);
  const excludeSet = new Set(idSudahAda.map(String));

  const kandidat = (Array.isArray(bankSoal) ? bankSoal : []).filter((s) => {
    if (!s || !s.id) return false;
    if (excludeSet.has(String(s.id))) return false;
    if (subtesKode && subtesKode !== 'SEMUA' && s.subtesKode !== subtesKode) return false;
    return true;
  });

  let terpilih = kandidat;
  if (kandidat.length > maxKandidat) {
    const denganSkor = kandidat.map((soal) => {
      const korpus = bangunKorpusSoal(soal);
      let maxSkor = 0;
      poinList.forEach((poin) => {
        const { skor } = hitungSkorKecocokan(korpus, soal, poin, true);
        if (skor > maxSkor) maxSkor = skor;
      });
      return { soal, maxSkor };
    });
    denganSkor.sort((a, b) => b.maxSkor - a.maxSkor);
    terpilih = denganSkor.slice(0, maxKandidat).map((x) => x.soal);
  }

  return {
    poinList,
    kandidatMap: new Map(terpilih.map((s) => [String(s.id), s])),
    kandidatPayload: terpilih.map((s) => ({
      id: String(s.id),
      bab: s.namaBab || s.materi || '',
      tipe: s.tipeSoal || 'pg_sederhana',
      punyaGambar: Array.isArray(s.gambarUrls) && s.gambarUrls.length > 0,
      bacaan: s.bacaan || s.wacana || '',
      soal: s.teksSoal || s.soal || '',
      pembahasan: s.pembahasan || '',
    })),
  };
}

/**
 * Mengonversi 1 butir soal dari Bank Soal Gemilang (ambisLatihanBankSoal / Firestore)
 * ke format internal ManageQuiz.jsx agar langsung siap disimpan & dikerjakan siswa.
 */
export function konversiBankSoalKeItemKuis(soal, indexOffset = 0, labelKisi = '') {
  const baseId = Date.now() + indexOffset * 13 + Math.floor(Math.random() * 100);
  const gambarList = Array.isArray(soal.gambarUrls) && soal.gambarUrls.length > 0
    ? soal.gambarUrls
    : Array.isArray(soal.gambar)
      ? soal.gambar
      : [];
  const qImage = gambarList[0] || '';

  // Gabungkan bacaan/wacana (jika ada) di atas teks soal agar tidak hilang di tampilan siswa
  const bacaan = String(soal.bacaan || soal.wacana || '').trim();
  const teksUtama = String(soal.teksSoal || soal.soal || '').trim();
  const qGabungan = bacaan && !teksUtama.includes(bacaan.slice(0, 40))
    ? `📖 Bacaan:\n${bacaan}\n\n${teksUtama}`
    : teksUtama;

  const opsiList = Array.isArray(soal.opsiJawaban) && soal.opsiJawaban.length > 0
    ? soal.opsiJawaban
    : Array.isArray(soal.opsi)
      ? soal.opsi.map((o, i) => ({
          key: o.label || o.key || ['A', 'B', 'C', 'D', 'E'][i] || 'A',
          teks: o.text || o.teks || (typeof o === 'string' ? o : ''),
          gambar: o.gambar || '',
        }))
      : [];

  const options = opsiList.length > 0
    ? opsiList.map((o) => String(o.teks || o.text || '').trim())
    : ['', '', '', ''];
  const optionImages = opsiList.length > 0
    ? opsiList.map((o) => String(o.gambar || '').trim())
    : ['', '', '', ''];

  // Pad minimal 4 opsi untuk PG
  while (options.length < 4) {
    options.push('');
    optionImages.push('');
  }

  const hurufKeIndex = (h) => {
    const idx = ['A', 'B', 'C', 'D', 'E'].indexOf(String(h || 'A').trim().toUpperCase());
    return idx >= 0 ? idx : 0;
  };

  const template = {
    id: baseId,
    bankSoalId: soal.id || null,
    bankSoalLabel: labelKisi || soal.namaBab || soal.materi || '',
    type: 'multiple',
    q: qGabungan,
    qImage,
    options,
    optionImages,
    correct: 0,
    correctAnswers: [],
    explanation: String(soal.pembahasan || '').trim(),
    statements: [{ text: '', isTrue: true }],
    readingText: '',
    subQuestions: [{ q: '', options: ['', '', '', ''], correct: 0 }],
    shortAnswer: '',
    cause: '',
    effect: '',
    isCauseTrue: true,
    isEffectTrue: true,
    needsManualAnswer: false,
    needsImage: false,
    imageHint: '',
    imageSource: null,
    researchBacked: false,
    researchSources: [],
    visualRequired: Boolean(qImage),
    visualKind: qImage ? 'bank_soal' : 'none',
    optionsAreImages: optionImages.some(Boolean),
    matchingPairs: [{ left: '', right: '' }, { left: '', right: '' }],
  };

  if (soal.tipeSoal === 'benar_salah' && Array.isArray(soal.pernyataan) && soal.pernyataan.length > 0) {
    template.type = 'truefalse';
    template.statements = soal.pernyataan.map((p) => ({
      text: String(p.teks || p.pernyataan || '').trim(),
      isTrue: String(p.kunci || 'benar').toLowerCase() === 'benar',
    }));
  } else if (soal.tipeSoal === 'pg_kompleks') {
    template.type = 'multiselect';
    const kunciArr = Array.isArray(soal.kunci)
      ? soal.kunci
      : String(soal.kunci || 'A').match(/[A-E]/gi) || ['A'];
    template.correctAnswers = [...new Set(kunciArr.map(hurufKeIndex))].sort((a, b) => a - b);
    template.correct = template.correctAnswers[0] ?? 0;
  } else if (soal.tipeSoal === 'isian_singkat') {
    template.type = 'shortanswer';
    template.shortAnswer = String(soal.kunci || soal.kunciTeks || '').trim();
  } else {
    template.type = 'multiple';
    template.correct = hurufKeIndex(Array.isArray(soal.kunci) ? soal.kunci[0] : soal.kunci);
  }

  return template;
}
