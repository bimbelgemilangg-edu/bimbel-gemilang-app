// src/utils/kartuCicilan.js
// ============================================================
// CETAK KARTU CICILAN 1/2 A4 RANGKAP 2 & PENOMORAN SERI OTOMATIS (KCL-YYYYMM-NNN)
// Memakai mesin cetak iframe yang sama dengan kwitansi resmi (A4 portrait 0mm margin)
// sehingga tepat 1 lembar A4 berisi 50% atas (Orang Tua) + 50% bawah (Arsip Admin).
// ============================================================

import { db } from '../firebase';
import { collection, query, where, getDocs, doc, updateDoc } from 'firebase/firestore';
import { cetakLewatIframe, KERTAS_KWITANSI } from './kwitansi';
import { prefixKartuCicilanBulan, htmlKartuCicilanRangkapDua } from './kartuCicilanTemplate';

export { prefixKartuCicilanBulan, htmlKartuCicilanRangkapDua };

/**
 * Ambil nomor seri Kartu Cicilan berikutnya di bulan berjalan: KCL-YYYYMM-001, dst.
 * Mengambil nomor tertinggi dari koleksi `finance_tagihan` sehingga anti-duplikat.
 */
export const ambilNomorKartuCicilanBerikutnya = async (date = new Date()) => {
  const prefix = prefixKartuCicilanBulan(date);
  const q = query(
    collection(db, 'finance_tagihan'),
    where('noKartuCicilan', '>=', prefix),
    where('noKartuCicilan', '<', `${prefix}~`)
  );
  const snap = await getDocs(q);
  let maks = 0;
  snap.forEach((d) => {
    const nomor = String(d.data().noKartuCicilan || '');
    const urut = parseInt(nomor.slice(prefix.length), 10);
    if (!Number.isNaN(urut) && urut > maks) maks = urut;
  });
  return `${prefix}${String(maks + 1).padStart(3, '0')}`;
};

/**
 * Pastikan dokumen `finance_tagihan` memiliki `noKartuCicilan` permanen;
 * jika belum punya (tagihan lama), otomatis buatkan & simpan lalu cetak.
 */
export const pastikanDanCetakKartuCicilan = async ({
  tagihanId = null,
  noKartuExisting = '',
  tanggalAcuan = new Date(),
  dataKartu = {},
} = {}) => {
  let noKartu = String(noKartuExisting || '').trim();
  if (!noKartu) {
    noKartu = await ambilNomorKartuCicilanBerikutnya(tanggalAcuan);
    if (tagihanId) {
      await updateDoc(doc(db, 'finance_tagihan', tagihanId), { noKartuCicilan: noKartu });
    }
  }
  const html = htmlKartuCicilanRangkapDua({ ...dataKartu, noKartu });
  cetakLewatIframe(html, `Kartu Cicilan ${noKartu} - ${dataKartu.namaSiswa || ''}`, {
    kertas: KERTAS_KWITANSI,
  });
  return noKartu;
};

export default {
  prefixKartuCicilanBulan,
  ambilNomorKartuCicilanBerikutnya,
  pastikanDanCetakKartuCicilan,
  htmlKartuCicilanRangkapDua,
};
