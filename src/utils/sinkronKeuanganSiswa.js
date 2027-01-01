// src/utils/sinkronKeuanganSiswa.js
// Utilitas atomik untuk menghapus entri finance_logs yang salah input
// sekaligus menghitung ulang totalBayar, tagihan cicilan, dan status aktif/blokir siswa.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { hitungStatusPascaHapusLog } from './kalkulasiStatusKeuanganSiswa';
import { sinkronkanNominalBelumLunas } from './cicilanUtils';

/**
 * Menghapus satu dokumen `finance_logs` dan otomatis menyinkronkan:
 * - `students` (totalTagihan, totalBayar, tanggalSelesai, durasiBulan, isBlocked, status)
 * - `finance_tagihan` (sisaTagihan & status cicilan jika terkait cicilan)
 * - `koreksi_data_log` (jejak audit penghapusan)
 */
export async function hapusLogDanSinkronkanSiswa(db, logId, keteranganAktor = 'Admin/Owner') {
  if (!logId) return { deleted: false, autoBlocked: false, studentUpdated: false };

  const logRef = doc(db, 'finance_logs', logId);
  const logSnap = await getDoc(logRef);
  if (!logSnap.exists()) {
    return { deleted: false, autoBlocked: false, studentUpdated: false };
  }

  const deletedLog = { id: logSnap.id, ...logSnap.data() };
  const batch = writeBatch(db);
  batch.delete(logRef);

  let studentUpdated = false;
  let autoBlocked = false;
  let studentName = deletedLog.namaSiswa || '';
  let alasan = '';

  if (deletedLog.studentId && deletedLog.type === 'Pemasukan') {
    const qStudent = query(
      collection(db, 'students'),
      where('studentId', '==', deletedLog.studentId)
    );
    const snapStudent = await getDocs(qStudent);

    if (!snapStudent.empty) {
      const studentDoc = snapStudent.docs[0];
      const studentData = { id: studentDoc.id, ...studentDoc.data() };
      studentName = studentData.nama || studentName;

      const qLogs = query(
        collection(db, 'finance_logs'),
        where('studentId', '==', deletedLog.studentId)
      );
      const snapLogs = await getDocs(qLogs);
      const remainingLogs = snapLogs.docs
        .filter((d) => d.id !== logId)
        .map((d) => ({ id: d.id, ...d.data() }));

      const hasil = hitungStatusPascaHapusLog({
        student: studentData,
        remainingLogs,
        deletedLog,
      });

      if (hasil.shouldUpdateStudent) {
        batch.update(doc(db, 'students', studentDoc.id), {
          ...hasil.studentPatch,
          updatedAt: serverTimestamp(),
        });
        studentUpdated = true;
        autoBlocked = hasil.autoBlocked;
        alasan = hasil.alasan;

        // Sinkronkan finance_tagihan jika ada
        const qTagihan = query(
          collection(db, 'finance_tagihan'),
          where('studentId', '==', deletedLog.studentId)
        );
        const snapTagihan = await getDocs(qTagihan);
        if (!snapTagihan.empty) {
          const tagihanDoc = snapTagihan.docs[0];
          const tagihanData = tagihanDoc.data();
          const newTotalTagihan = hasil.studentPatch.totalTagihan ?? parseInt(studentData.totalTagihan || 0, 10);
          const newTotalBayar = hasil.studentPatch.totalBayar ?? parseInt(studentData.totalBayar || 0, 10);
          const newSisaTagihan = Math.max(0, newTotalTagihan - newTotalBayar);

          let updatedDetails = Array.isArray(tagihanData.detailCicilan)
            ? [...tagihanData.detailCicilan]
            : [];
          if (deletedLog.isCicilan && deletedLog.cicilanKe) {
            const idx = Number(deletedLog.cicilanKe) - 1;
            if (updatedDetails[idx]) {
              updatedDetails[idx] = {
                ...updatedDetails[idx],
                status: 'Belum Lunas',
                tanggalBayar: null,
                noKwitansi: null,
                metode: null,
              };
            }
          }
          if (updatedDetails.length > 0) {
            updatedDetails = sinkronkanNominalBelumLunas(updatedDetails, newSisaTagihan);
          }

          batch.update(doc(db, 'finance_tagihan', tagihanDoc.id), {
            sisaTagihan: newSisaTagihan,
            ...(updatedDetails.length > 0 ? { detailCicilan: updatedDetails } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
  }

  // Catat log audit
  const auditRef = doc(collection(db, 'koreksi_data_log'));
  batch.set(auditRef, {
    jenis: 'hapus_transaksi_keuangan',
    logId,
    studentId: deletedLog.studentId || '',
    namaSiswa: studentName,
    category: deletedLog.category || '',
    amount: parseInt(deletedLog.amount || 0, 10) || 0,
    method: deletedLog.method || '',
    autoBlocked,
    alasan,
    oleh: keteranganAktor,
    createdAt: serverTimestamp(),
  });

  await batch.commit();

  return {
    deleted: true,
    studentUpdated,
    autoBlocked,
    studentName,
    alasan,
    deletedLog,
  };
}
