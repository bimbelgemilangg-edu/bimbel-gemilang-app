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

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cocokKataUtuh(haystack, needle) {
  const h = String(haystack || '');
  const n = String(needle || '').trim();
  if (!h || !n) return false;
  // Bungkus dengan batas alfanumerik agar "kali" tidak cocok "sekali" dan "akar" tidak cocok "kebakaran"
  const rx = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(n)}(?:$|[^a-z0-9])`, 'i');
  return rx.test(h);
}

/**
 * Membuat sidik jari konten soal (mengabaikan perbedaan ID, spasi, simbol LaTeX, dan tanda baca)
 * agar soal yang isinya kembar dari dua paket berbeda (mis. tka26_mtk_a_01 vs tka_akbar_mtk_01
 * atau lokal vs Firestore) TIDAK PERNAH muncul dobel.
 */
export function buatSidikJariSoal(soal) {
  if (!soal) return '';
  const teksUtama = String(soal.teksSoal || soal.soal || soal.q || soal.question || '')
    .replace(/📖\s*Bacaan\s*:/gi, '')
    .replace(/\\[a-z]+/gi, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const bacaan = String(soal.bacaan || soal.wacana || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  // Jika teks soal terlalu pendek/generik (mis. "Perhatikan pernyataan berikut"), gabung dengan bacaan & pernyataan/opsi pertama
  if (teksUtama.length >= 45) {
    return teksUtama.slice(0, 120);
  }
  const extra = Array.isArray(soal.pernyataan) && soal.pernyataan.length > 0
    ? soal.pernyataan.map((p) => String(p.teks || p.pernyataan || p.text || '')).join('')
    : Array.isArray(soal.opsi) && soal.opsi.length > 0
      ? soal.opsi.slice(0, 2).map((o) => String(o.text || o.teks || o || '')).join('')
      : Array.isArray(soal.options) && soal.options.length > 0
        ? soal.options.slice(0, 2).join('')
        : '';
  const extraClean = extra.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${bacaan.slice(0, 60)}_${teksUtama}_${extraClean.slice(0, 60)}`.slice(0, 140);
}

function skorKualitasButir(s) {
  let score = 0;
  if (Array.isArray(s.gambarUrls) && s.gambarUrls.filter(Boolean).length > 0) score += 4;
  if (s.tipeSoal === 'benar_salah' && Array.isArray(s.pernyataan) && s.pernyataan.length > 0) score += 3;
  if (s.tipeSoal === 'pg_kompleks') score += 2;
  if (String(s.pembahasan || '').length > 80) score += 2;
  if (String(s.namaBab || '').length > 3) score += 1;
  return score;
}

/**
 * Menghapus soal-soal duplikat berdasarkan sidik jari konten (bukan cuma ID)
 * dan mempertahankan versi terbaik (punya gambar/pembahasan lengkap).
 */
export function deduplikasiBankSoal(bankSoal = [], existingFingerprints = []) {
  const excludeFp = new Set((existingFingerprints || []).filter(Boolean));
  const bestByFp = new Map();
  const order = [];

  for (const s of Array.isArray(bankSoal) ? bankSoal : []) {
    if (!s || !s.id) continue;
    const fp = buatSidikJariSoal(s);
    if (!fp) {
      const idKey = `__id_${s.id}`;
      if (!bestByFp.has(idKey)) {
        bestByFp.set(idKey, s);
        order.push(idKey);
      }
      continue;
    }
    if (excludeFp.has(fp)) continue;
    if (!bestByFp.has(fp)) {
      bestByFp.set(fp, s);
      order.push(fp);
    } else {
      const prev = bestByFp.get(fp);
      if (skorKualitasButir(s) > skorKualitasButir(prev)) {
        bestByFp.set(fp, s);
      }
    }
  }
  return order.map((k) => bestByFp.get(k));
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
  let hitUtama = 0;
  const kataCocok = [];

  // 1. Kecocokan frasa utuh
  if (poinKisi.frasaNorm.length >= 4) {
    if (cocokKataUtuh(korpus.meta, poinKisi.frasaNorm)) {
      skor += 24;
      hitUtama += 2;
    } else if (cocokKataUtuh(korpus.isi, poinKisi.frasaNorm)) {
      skor += 16;
      hitUtama += 2;
    } else if (cocokKataUtuh(korpus.bahas, poinKisi.frasaNorm)) {
      skor += 9;
      hitUtama += 1;
    }
  }

  // 2. Kecocokan kata kunci utama (wajib kata utuh, bukan substring kebetulan)
  poinKisi.kataKunci.forEach((kw) => {
    let hit = false;
    if (cocokKataUtuh(korpus.meta, kw)) {
      skor += 11;
      hit = true;
    }
    if (cocokKataUtuh(korpus.isi, kw)) {
      skor += 6.5;
      hit = true;
    }
    if (cocokKataUtuh(korpus.bahas, kw)) {
      skor += 3;
      hit = true;
    }
    if (hit) {
      hitUtama += 1;
      kataCocok.push(kw);
    }
  });

  // 3. Kecocokan kata perluasan konsep (sinonim kurikulum)
  let hitPerluasan = 0;
  poinKisi.kataPerluasan.forEach((syn) => {
    if (hitPerluasan >= 4) return;
    if (cocokKataUtuh(korpus.meta, syn)) {
      skor += 4.5;
      hitPerluasan += 1;
      kataCocok.push(syn);
    } else if (cocokKataUtuh(korpus.isi, syn)) {
      skor += 3;
      hitPerluasan += 1;
      kataCocok.push(syn);
    } else if (cocokKataUtuh(korpus.bahas, syn)) {
      skor += 1.5;
      hitPerluasan += 1;
    }
  });

  // Hanya beri bonus kualitas HOTS/visual jika soal memang relevan dengan kisi-kisi
  if (skor > 0) {
    const punyaGambar = Array.isArray(soal.gambarUrls) && soal.gambarUrls.length > 0;
    const punyaTabel = Boolean(soal.tabelSoal || soal.tabel);
    if (prioritasVisual && punyaGambar) skor += 3;
    if (punyaTabel) skor += 1.5;
    if ((soal.pembahasan || '').length > 50) skor += 1;
    if (soal.tipeSoal === 'benar_salah' || soal.tipeSoal === 'pg_kompleks') skor += 1;
  }

  return { skor, hitUtama, kataCocok: [...new Set(kataCocok)].slice(0, 4) };
}

/**
 * Menyusun paket soal dari Bank Soal secara proporsional mengikuti setiap poin kisi-kisi
 * (fallback lokal jika layanan AI sedang tidak dapat dijangkau).
 */
export function susunSoalDariKisiKisi({
  kisiKisiTeks = '',
  poinKisiTerstruktur = null,
  bankSoal = [],
  subtesKode = 'SEMUA',
  jumlahTarget = 10,
  prioritasVisual = true,
  idSudahAda = [],
  existingFingerprints = [],
}) {
  const poinList = Array.isArray(poinKisiTerstruktur) && poinKisiTerstruktur.length > 0
    ? poinKisiTerstruktur.map((p, idx) => {
        const parsed = parseKisiKisi(String(p.teks || ''))[0];
        return {
          nomor: p.nomor || idx + 1,
          teks: String(p.teks || '').trim(),
          jumlah: Math.max(1, Number(p.jumlah) || 2),
          frasaNorm: parsed?.frasaNorm || normalisasiTeks(p.teks || ''),
          kataKunci: parsed?.kataKunci || [],
          kataPerluasan: parsed?.kataPerluasan || [],
        };
      })
    : parseKisiKisi(kisiKisiTeks);

  const excludeSet = new Set(idSudahAda.map(String));
  const kandidatMentah = (Array.isArray(bankSoal) ? bankSoal : []).filter((s) => {
    if (!s || !s.id) return false;
    if (excludeSet.has(String(s.id))) return false;
    if (subtesKode && subtesKode !== 'SEMUA' && s.subtesKode !== subtesKode) return false;
    return true;
  });
  const kandidat = deduplikasiBankSoal(kandidatMentah, existingFingerprints);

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

  // Hitung ranking soal per poin kisi-kisi (ambang ketat: minimal 1 kata kunci utama cocok atau skor >= 9)
  const rankingPerPoin = poinList.map((poin) => {
    const daftarCocok = [];
    kandidat.forEach((soal) => {
      const { skor, hitUtama, kataCocok } = hitungSkorKecocokan(korpusMap.get(soal.id), soal, poin, prioritasVisual);
      const lolosKetat = (hitUtama >= 1 && skor >= 7.5) || skor >= 11;
      if (lolosKetat) {
        daftarCocok.push({ soal, skor, kataCocok, poin });
      }
    });
    daftarCocok.sort((a, b) => b.skor - a.skor);
    return { poin, daftarCocok };
  });

  // Distribusi merata (round-robin) menghormati kuota per baris kisi-kisi
  const targetFix = Math.max(1, Math.min(Number(jumlahTarget) || 10, kandidat.length));
  const terpilihIds = new Set();
  const terpilihFps = new Set();
  const hasilSoal = [];
  const jumlahDipilihPerPoin = new Map();
  poinList.forEach((p) => jumlahDipilihPerPoin.set(p.nomor, 0));

  let adaProgres = true;
  while (hasilSoal.length < targetFix && adaProgres) {
    adaProgres = false;
    for (const bucket of rankingPerPoin) {
      if (hasilSoal.length >= targetFix) break;
      const sudahUntukPoin = jumlahDipilihPerPoin.get(bucket.poin.nomor) || 0;
      const kuotaPoin = Number(bucket.poin.jumlah) > 0 ? Number(bucket.poin.jumlah) : targetFix;
      if (sudahUntukPoin >= kuotaPoin) continue;

      const next = bucket.daftarCocok.find((item) => {
        const fp = buatSidikJariSoal(item.soal);
        return !terpilihIds.has(item.soal.id) && (!fp || !terpilihFps.has(fp));
      });
      if (next) {
        terpilihIds.add(next.soal.id);
        const fp = buatSidikJariSoal(next.soal);
        if (fp) terpilihFps.add(fp);
        hasilSoal.push({
          soal: next.soal,
          kisiNomor: bucket.poin.nomor,
          kisiTeks: bucket.poin.teks,
          skorCocok: Math.round(next.skor * 10) / 10,
          kataCocok: next.kataCocok,
          sumberCocok: 'kisi',
        });
        jumlahDipilihPerPoin.set(bucket.poin.nomor, sudahUntukPoin + 1);
        adaProgres = true;
      }
    }
  }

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
 * Menyiapkan daftar kandidat ringkas, UNIK (bebas duplikat konten), dan SEIMBANG
 * untuk setiap baris kisi-kisi sebelum dikirim ke AI Kurator Gemini.
 * - Membagi kuota kandidat secara round-robin per baris indikator agar indikator
 *   terakhir tidak pernah kehabisan slot.
 */
export function pilihKandidatUntukAI({
  kisiKisiTeks = '',
  bankSoal = [],
  subtesKode = 'SEMUA',
  maxKandidat = 100,
  idSudahAda = [],
  existingFingerprints = [],
}) {
  const poinList = parseKisiKisi(kisiKisiTeks);
  const excludeSet = new Set(idSudahAda.map(String));

  const kandidatMentah = (Array.isArray(bankSoal) ? bankSoal : []).filter((s) => {
    if (!s || !s.id) return false;
    if (excludeSet.has(String(s.id))) return false;
    if (subtesKode && subtesKode !== 'SEMUA' && s.subtesKode !== subtesKode) return false;
    return true;
  });

  // Deduplikasi konten soal SEBELUM dikirim ke AI agar 0 soal kembar
  const kandidatUnik = deduplikasiBankSoal(kandidatMentah, existingFingerprints);

  let terpilih = kandidatUnik;
  if (kandidatUnik.length > maxKandidat) {
    const korpusMap = new Map();
    kandidatUnik.forEach((s) => korpusMap.set(s.id, bangunKorpusSoal(s)));

    // Urutkan kandidat terbaik PER POIN KISI-KISI, lalu ambil secara round-robin
    // supaya SETIAP indikator mendapat jatah kandidat yang adil di prompt AI!
    const buckets = poinList.map((poin) => {
      const scored = kandidatUnik
        .map((soal) => {
          const { skor, hitUtama } = hitungSkorKecocokan(korpusMap.get(soal.id), soal, poin, true);
          return { soal, skor: skor + (hitUtama > 0 ? 4 : 0) };
        })
        .sort((a, b) => b.skor - a.skor);
      return scored;
    });

    const picked = [];
    const pickedIds = new Set();
    let ptr = 0;
    while (picked.length < maxKandidat && buckets.length > 0) {
      let addedThisRound = false;
      for (const list of buckets) {
        if (picked.length >= maxKandidat) break;
        while (ptr < list.length && pickedIds.has(list[ptr].soal.id)) {
          // cari indeks berikutnya yang belum terpilih untuk bucket ini
          break;
        }
        const cand = list.find((item) => !pickedIds.has(item.soal.id));
        if (cand) {
          pickedIds.add(cand.soal.id);
          picked.push(cand.soal);
          addedThisRound = true;
        }
      }
      ptr += 1;
      if (!addedThisRound) break;
    }
    terpilih = picked;
  }

  return {
    poinList,
    kandidatMap: new Map(terpilih.map((s) => [String(s.id), s])),
    kandidatPayload: terpilih.map((s) => ({
      id: String(s.id),
      bab: s.namaBab || s.bab || '',
      materi: s.materi || s.topik || '',
      tipe: s.tipeSoal || 'pg_sederhana',
      punyaGambar: Array.isArray(s.gambarUrls) && s.gambarUrls.length > 0,
      bacaan: String(s.bacaan || s.wacana || '').replace(/\s+/g, ' ').trim().slice(0, 220),
      soal: String(s.teksSoal || s.soal || '').replace(/\s+/g, ' ').trim().slice(0, 220),
      pembahasan: String(s.pembahasan || '').replace(/\s+/g, ' ').trim().slice(0, 120),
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
