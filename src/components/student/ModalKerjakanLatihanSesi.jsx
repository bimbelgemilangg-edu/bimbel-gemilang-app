// src/components/student/ModalKerjakanLatihanSesi.jsx
// ============================================================
// Modal Pengerjaan Latihan Pemahaman Sesi Tatap Muka di Siswa
// Fitur Anti-Cheating:
//   1. Blind Submission: TIDAK membocorkan kunci jawaban/tanda benar-salah
//      secara instan agar teman sebangku tidak bisa menyalin jawaban.
//   2. Pengacakan Nomor & Opsi: Urutan butir soal dan opsi A/B/C/D/E
//      diacak unik per studentId.
//   3. Render Matematika & Gambar: Menampilkan KaTeX presisi
//      dan gambar soal secara utuh di tempatnya.
// ============================================================

import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Send,
  Award,
} from 'lucide-react';
import { db } from '../../firebase';
import { doc, updateDoc, setDoc, increment } from 'firebase/firestore';
import RenderMath from '../RenderMath';
import TeksSoalBergambar from '../TeksSoalBergambar';
import { normalisasiButirSoal } from '../../utils/normalisasiSoalLatihan';
import { ekstrakGambarOpsi } from '../../utils/normalisasiSrcGambar';
import { pastikanIdSoalUnik } from '../../utils/jaminIdSoalUnik';

function bersihkanUndefinedDeep(val) {
  if (val === undefined) return null;
  if (Array.isArray(val)) {
    const out = [];
    for (let i = 0; i < val.length; i++) {
      out.push(val[i] === undefined ? null : bersihkanUndefinedDeep(val[i]));
    }
    return out;
  }
  if (val && typeof val === 'object') {
    const obj = {};
    Object.keys(val).forEach((k) => {
      if (val[k] !== undefined) obj[k] = bersihkanUndefinedDeep(val[k]);
    });
    return obj;
  }
  return val;
}

/**
 * Hash string sederhana untuk seeding pseudo-random deterministic
 */
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Fisher-Yates shuffle dengan seed tertentu
 */
function shuffleWithSeed(array, seed) {
  const arr = [...array];
  let m = arr.length;
  let s = seed;
  while (m) {
    s = (s * 9301 + 49297) % 233280;
    const rnd = s / 233280;
    const i = Math.floor(rnd * m--);
    const t = arr[m];
    arr[m] = arr[i];
    arr[i] = t;
  }
  return arr;
}

export default function ModalKerjakanLatihanSesi({
  schedule,
  studentId,
  studentName,
  studentDocId,
  isSusulan = false,
  isKelasMandiri = false,
  onClose,
  onSuccess,
}) {
  const latihan = schedule?.latihanSesi;
  const cleanStudentId = String(studentId || 'siswa-anon').replace(/[^a-zA-Z0-9_-]/g, '_');

  // Siapkan daftar soal teracak deterministik berdasarkan studentId
  // + jamin 100% ID soal & label opsi unik SEBELUM shuffle agar jawaban tidak
  // pernah saling menimpa antar nomor saat siswa berpindah soal.
  const soalListAcak = useMemo(() => {
    const raw = Array.isArray(latihan?.soalList) ? latihan.soalList : [];
    const normalizedList = pastikanIdSoalUnik(
      raw.map((q, idx) => normalisasiButirSoal(q, idx)).filter(Boolean),
      { mode: 'deterministik', prefix: 'ls' }
    ).map((q) => {
      const opsiAsli = Array.isArray(q.opsiJawaban) ? q.opsiJawaban : [];
      const seenLabel = new Set();
      const opsiUnik = opsiAsli.map((op, oi) => {
        const fallbackLbl = ['A', 'B', 'C', 'D', 'E', 'F'][oi] || String(oi + 1);
        const rawLbl = typeof op === 'object' ? String(op.label || fallbackLbl).toUpperCase().trim() : fallbackLbl;
        const finalLbl = !rawLbl || seenLabel.has(rawLbl) ? fallbackLbl : rawLbl;
        seenLabel.add(finalLbl);
        return typeof op === 'object' ? { ...op, label: finalLbl } : { label: finalLbl, teks: String(op), gambar: [] };
      });
      return { ...q, opsiJawaban: opsiUnik };
    });

    if (!latihan?.acakSoal || !studentId) return normalizedList;

    const seedUtama = hashString(cleanStudentId + (schedule?.id || 'sch'));
    const shuffledQuestions = shuffleWithSeed(normalizedList, seedUtama);

    // Acak pula urutan opsi jawaban per soal
    return shuffledQuestions.map((q, idx) => {
      const qSeed = hashString(cleanStudentId + String(q.id));
      const opsiAsli = Array.isArray(q.opsiJawaban) ? q.opsiJawaban : [];
      const shuffledOpsi = shuffleWithSeed(opsiAsli, qSeed);
      return {
        ...q,
        nomorTampil: idx + 1,
        opsiTampil: shuffledOpsi,
      };
    });
  }, [latihan, cleanStudentId, studentId, schedule]);

  const draftKey = `gemilang_latihan_sesi_${schedule?.id || 'umum'}_${cleanStudentId}`;
  const [nomorAktif, setNomorAktif] = useState(0);
  const [jawabanUser, setJawabanUser] = useState(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch { /* ignore */ }
    return {};
  }); // { [soalId]: labelOpsi | array }
  const [submitting, setSubmitting] = useState(false);
  const [selesaiTerkirim, setSelesaiTerkirim] = useState(false);
  const [errorKirim, setErrorKirim] = useState('');

  useEffect(() => {
    if (selesaiTerkirim) return;
    try {
      if (Object.keys(jawabanUser).length > 0) {
        localStorage.setItem(draftKey, JSON.stringify(bersihkanUndefinedDeep(jawabanUser)));
      }
    } catch { /* ignore */ }
  }, [jawabanUser, draftKey, selesaiTerkirim]);

  const getTipeSoal = (s) => {
    if (!s) return 'pg';
    if (/benar|salah|bs/i.test(s.tipe || '') || (Array.isArray(s.pernyataan) && s.pernyataan.length > 0)) return 'bs';
    if (/kompleks|multi/i.test(s.tipe || '')) return 'multi';
    return 'pg';
  };

  const isSoalTerjawab = (s, id) => {
    const j = jawabanUser[id];
    if (j == null) return false;
    const t = getTipeSoal(s);
    if (t === 'multi') return Array.isArray(j) && j.length > 0;
    if (t === 'bs') {
      const baris = Array.isArray(s?.pernyataan) ? s.pernyataan : [];
      return Array.isArray(j) && (baris.length === 0 || j.length === baris.length) && j.length > 0 && j.every((x) => x !== undefined);
    }
    return j !== '';
  };

  const soalSekarang = soalListAcak[nomorAktif] || null;
  const totalSoal = soalListAcak.length;
  const jumlahTerjawab = soalListAcak.filter((s, idx) => isSoalTerjawab(s, s.id || idx)).length;

  const handlePilihOpsi = (label) => {
    if (!soalSekarang) return;
    setJawabanUser((prev) => ({
      ...prev,
      [soalSekarang.id || nomorAktif]: label,
    }));
  };

  const handlePilihMulti = (label) => {
    if (!soalSekarang) return;
    const id = soalSekarang.id;
    setJawabanUser((prev) => {
      const cur = Array.isArray(prev[id]) ? [...prev[id]] : [];
      const idx = cur.indexOf(label);
      if (idx >= 0) cur.splice(idx, 1);
      else cur.push(label);
      return { ...prev, [id]: cur };
    });
  };

  const handlePilihBs = (r, val) => {
    if (!soalSekarang) return;
    const id = soalSekarang.id;
    setJawabanUser((prev) => {
      const cur = Array.isArray(prev[id]) ? [...prev[id]] : [];
      cur[r] = val;
      return { ...prev, [id]: cur };
    });
  };

  const handleKirimJawaban = async () => {
    if (jumlahTerjawab < totalSoal) {
      const sisa = totalSoal - jumlahTerjawab;
      const ok = window.confirm(
        `Masih ada ${sisa} nomor yang belum Anda jawab.\n\nApakah Anda yakin ingin menyelesaikan dan mengirim jawaban sekarang?`
      );
      if (!ok) return;
    } else {
      const ok = window.confirm('Yakin ingin mengirim seluruh jawaban latihan pemahaman hari ini?');
      if (!ok) return;
    }

    setSubmitting(true);
    try {
      // 1. Hitung performa di background
      let benar = 0;
      soalListAcak.forEach((soal, idx) => {
        const idSoal = soal.id || idx;
        const pilihan = jawabanUser[idSoal];
        if (pilihan == null) return;
        const t = getTipeSoal(soal);
        if (t === 'bs') {
          const kunciArr = Array.isArray(soal.kunciJawaban)
            ? soal.kunciJawaban
            : (Array.isArray(soal.pernyataan) ? soal.pernyataan.map((_, i) => (soal.kunciJawaban?.[i])) : []);
          if (Array.isArray(pilihan) && kunciArr.length > 0) {
            let match = 0;
            kunciArr.forEach((kVal, r) => {
              const pVal = pilihan[r];
              if (pVal == null) return;
              const kBool = kVal === true || kVal === 0 || String(kVal).toLowerCase() === 'b' || String(kVal).toLowerCase() === 'benar';
              const pBool = pVal === true || pVal === 0 || String(pVal).toLowerCase() === 'b' || String(pVal).toLowerCase() === 'benar';
              if (pBool === kBool) match++;
            });
            if (match === kunciArr.length) benar++;
            else benar += (match / kunciArr.length);
          }
        } else if (t === 'multi') {
          const kunciArr = Array.isArray(soal.kunciJawaban)
            ? soal.kunciJawaban
            : String(soal.kunciJawaban || '').split(',').map((x) => x.trim().toUpperCase());
          if (Array.isArray(pilihan) && kunciArr.length > 0 && pilihan.length === kunciArr.length) {
            const pUpper = pilihan.map((x) => String(x).toUpperCase());
            if (kunciArr.every((k) => pUpper.includes(String(k).toUpperCase()))) benar++;
          }
        } else {
          if (pilihan && String(pilihan).toUpperCase() === String(soal.kunciJawaban || 'A').toUpperCase()) {
            benar++;
          }
        }
      });

      const skor = totalSoal > 0 ? Math.round((benar / totalSoal) * 100) : 100;
      const waktuSelesai = new Date().toISOString();

      const jawabanBersih = bersihkanUndefinedDeep(jawabanUser) || {};
      const recordHasil = {
        studentId: cleanStudentId,
        studentName: studentName || 'Siswa',
        skor,
        benar,
        total: totalSoal,
        selesaiPada: waktuSelesai,
        jawaban: jawabanBersih,
      };

      // 2. Simpan ke Firestore jadwal_bimbel per studentId (updateDoc, fallback setDoc merge bila map hasil belum ada)
      setErrorKirim('');
      const updateObj = {};
      updateObj[`latihanSesi.hasil.${cleanStudentId}`] = recordHasil;
      try {
        await updateDoc(doc(db, 'jadwal_bimbel', schedule.id), updateObj);
      } catch (errUpdate) {
        await setDoc(
          doc(db, 'jadwal_bimbel', schedule.id),
          { latihanSesi: { hasil: { [cleanStudentId]: recordHasil } } },
          { merge: true }
        );
        void errUpdate;
      }

      try {
        localStorage.removeItem(draftKey);
      } catch { /* ignore */ }

      // 3. Tambahkan bonus XP belajar ke profile siswa jika ada dokumen
      try {
        if (studentDocId) {
          await updateDoc(doc(db, 'students', studentDocId), {
            xp: increment(30),
            totalLatihanSesi: increment(1),
          });
        }
      } catch (errXp) {
        void errXp;
      }

      setSelesaiTerkirim(true);
      if (onSuccess) onSuccess(recordHasil);
    } catch (err) {
      console.error('Gagal mengirim jawaban latihan sesi:', err);
      const msg = err?.message || 'Koneksi bermasalah';
      setErrorKirim(`Jawabanmu AMAN tersimpan di perangkat, tetapi gagal terkirim ke server (${msg}). Tekan tombol Kirim ulang begitu koneksi stabil.`);
      alert('Gagal mengirim jawaban: ' + msg + '\n\nTenang, jawabanmu tetap tersimpan aman — silakan coba kirim lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(5px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: 20,
          width: '100%',
          maxWidth: 680,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)',
          overflow: 'hidden',
        }}
      >
        {/* Header Modal */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  background: '#16a34a',
                  color: '#ffffff',
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: 6,
                  textTransform: 'uppercase',
                }}
              >
                Latihan Pemahaman Formatif
              </span>
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>
                {latihan?.judul || 'Latihan Sesi Kelas'}
              </h3>
            </div>
            <p style={{ margin: '3px 0 0 0', fontSize: 11, color: '#64748b' }}>
              {schedule?.title || 'MTK'} · Bab: <b>{latihan?.babJudul || 'Kurikulum Merdeka'}</b>
            </p>
          </div>
          {!selesaiTerkirim && (
            <button
              type="button"
              onClick={() => {
                if (jumlahTerjawab > 0 && !window.confirm('Keluar dari latihan? Jawaban yang belum dikirim akan hilang.')) {
                  return;
                }
                onClose();
              }}
              style={{
                background: '#f1f5f9',
                border: 'none',
                borderRadius: '50%',
                width: 32,
                height: 32,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#64748b',
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* BODY 1: LAYAR SUKSES BLIND SUBMISSION */}
        {selesaiTerkirim ? (
          <div
            style={{
              padding: '36px 24px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                background: '#dcfce7',
                color: '#16a34a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 16,
              }}
            >
              <CheckCircle2 size={44} />
            </div>

            <h3 style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', margin: '0 0 8px 0' }}>
              {isSusulan
                ? '🌟 Latihan Mandiri Berhasil Dikirim!'
                : isKelasMandiri
                ? '🌟 Sesi Belajar Mandiri Selesai!'
                : '🎉 Jawaban Berhasil Dikirim!'}
            </h3>

            <p style={{ fontSize: 13.5, color: '#334155', maxWidth: 460, margin: '0 0 16px 0', lineHeight: 1.5 }}>
              {isSusulan
                ? 'Luar biasa! Semangat belajar mandiri Anda dari rumah patut diapresiasi. Pemahaman materi Anda berhasil terekam ke sistem Gemilang Edu.'
                : isKelasMandiri
                ? 'Hebat! Meskipun tentor berhalangan hadir, Anda tetap aktif belajar mandiri dan rekam jejak pemahaman Anda berhasil terekam ke sistem Gemilang Edu.'
                : 'Terima kasih! Pemahaman materi Anda pada sesi tatap muka hari ini sudah berhasil terekam ke sistem Gemilang Edu.'}
            </p>

            <div
              style={{
                background: 'linear-gradient(135deg, #fef3c7 0%, #fef9c3 100%)',
                border: '1px solid #fde047',
                borderRadius: 14,
                padding: '12px 20px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                marginBottom: 20,
              }}
            >
              <Award size={28} color="#b45309" />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#78350f' }}>
                  {isSusulan
                    ? '+30 Recovery XP Ditambahkan!'
                    : isKelasMandiri
                    ? '+30 XP Belajar Mandiri Ditambahkan!'
                    : '+30 XP Belajar Ditambahkan!'}
                </div>
                <div style={{ fontSize: 11, color: '#92400e' }}>
                  {isSusulan
                    ? 'Aktivitas belajar mandiri tercatat sebagai pemulihan materi di profil Anda.'
                    : isKelasMandiri
                    ? 'Aktivitas sesi belajar mandiri kelas aktif dan tercatat pada profil Anda.'
                    : 'Aktivitas sesi kelas aktif dan tercatat pada profil Anda.'}
                </div>
              </div>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 12,
                fontSize: 11.5,
                color: '#64748b',
                maxWidth: 480,
                marginBottom: 24,
                lineHeight: 1.5,
              }}
            >
              🔒 <b>Catatan Formatif:</b> Kunci jawaban tidak ditampilkan di layar kelas agar Anda dan teman-teman dapat mendiskusikan konsep materi secara murni bersama Tentor.
            </div>

            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#4f46e5',
                color: '#ffffff',
                border: 'none',
                borderRadius: 10,
                padding: '10px 24px',
                fontSize: 13,
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 4px 6px -1px rgba(79, 70, 229, 0.25)',
              }}
            >
              Kembali ke Beranda Belajar
            </button>
          </div>
        ) : (
          /* BODY 2: PLAYER SOAL INTERAKTIF (DENGAN RENDERMATH & GAMBAR UTUH) */
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
            {/* Progress Bar Soal */}
            <div style={{ background: '#f8fafc', padding: '10px 18px', borderBottom: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#334155' }}>
                  Soal {nomorAktif + 1} dari {totalSoal}
                </span>
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  Terjawab: <b>{jumlahTerjawab}</b> / {totalSoal}
                </span>
              </div>
              <div style={{ width: '100%', height: 6, background: '#e2e8f0', borderRadius: 3, overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    background: '#16a34a',
                    width: `${totalSoal > 0 ? (jumlahTerjawab / totalSoal) * 100 : 0}%`,
                    transition: 'width 0.2s',
                  }}
                />
              </div>

              {/* Navigasi nomor kecil */}
              <div style={{ display: 'flex', gap: 6, marginTop: 8, overflowX: 'auto', paddingBottom: 2 }}>
                {soalListAcak.map((s, idx) => {
                  const idS = s.id || idx;
                  const isAnswered = isSoalTerjawab(s, idS);
                  const isActive = idx === nomorAktif;
                  return (
                    <button
                      key={idS}
                      type="button"
                      onClick={() => setNomorAktif(idx)}
                      style={{
                        minWidth: 28,
                        height: 28,
                        borderRadius: 6,
                        border: isActive ? '2px solid #4f46e5' : '1px solid #cbd5e1',
                        background: isActive ? '#eef2ff' : isAnswered ? '#dcfce7' : '#ffffff',
                        color: isActive ? '#4338ca' : isAnswered ? '#15803d' : '#64748b',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Isi Butir Soal */}
            <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
              {soalSekarang ? (
                <div key={soalSekarang.id}>
                  {/* Teks Soal & Gambar melalui TeksSoalBergambar */}
                  <div style={{ marginBottom: 18 }}>
                    <TeksSoalBergambar
                      teks={soalSekarang.teksSoal}
                      gambarUrls={soalSekarang.gambarUrls || []}
                      tabelSoal={soalSekarang.tabelSoal || soalSekarang.tabel_soal || soalSekarang.tabel}
                      gayaTeks={{ fontSize: 14.5, lineHeight: 1.65, color: '#0f172a' }}
                      gayaGambar={{ maxHeight: 260, margin: '12px auto', borderRadius: 8, border: '1px solid #e2e8f0', display: 'block' }}
                    />
                  </div>

                  {/* Render Jawaban sesuai Tipe Soal (PG / PG Kompleks / Benar-Salah) */}
                  {(() => {
                    const tSoal = getTipeSoal(soalSekarang);
                    const curJawaban = jawabanUser[soalSekarang.id || nomorAktif];

                    if (tSoal === 'bs') {
                      const baris = Array.isArray(soalSekarang.pernyataan) ? soalSekarang.pernyataan : [];
                      return (
                        <div style={{ marginTop: 12, border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', background: '#fff' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 76px 76px', background: '#4f46e5', color: '#fff', fontSize: 11.5, fontWeight: 800 }}>
                            <span style={{ padding: '10px 14px' }}>Pernyataan</span>
                            <span style={{ padding: '10px 4px', textAlign: 'center', borderLeft: '1px solid rgba(255,255,255,.25)' }}>Benar</span>
                            <span style={{ padding: '10px 4px', textAlign: 'center', borderLeft: '1px solid rgba(255,255,255,.25)' }}>Salah</span>
                          </div>
                          {baris.map((b, rIdx) => {
                            const bVal = Array.isArray(curJawaban) ? curJawaban[rIdx] : undefined;
                            const teksB = typeof b === 'string' ? b : (b?.teks || b?.pernyataan || String(b));
                            return (
                              <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: '1fr 76px 76px', borderTop: '1px solid #eef1f6', background: rIdx % 2 === 0 ? '#fafafa' : '#fff' }}>
                                <div style={{ padding: '12px 14px', fontSize: 13.5, lineHeight: 1.55 }}>
                                  <span style={{ fontWeight: 700, marginRight: 6 }}>{rIdx + 1}.</span>
                                  <RenderMath text={teksB} />
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', borderLeft: '1px solid #eef1f6', padding: '6px 0' }}>
                                  <button
                                    type="button"
                                    onClick={() => handlePilihBs(rIdx, true)}
                                    style={{
                                      width: 40,
                                      height: 40,
                                      borderRadius: '50%',
                                      border: bVal === true ? '2px solid #16a34a' : '1px solid #cbd5e1',
                                      background: bVal === true ? '#16a34a' : '#ffffff',
                                      color: bVal === true ? '#ffffff' : '#64748b',
                                      fontWeight: 800,
                                      fontSize: 12.5,
                                      cursor: 'pointer',
                                      transition: '0.15s',
                                    }}
                                  >
                                    B
                                  </button>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', borderLeft: '1px solid #eef1f6', padding: '6px 0' }}>
                                  <button
                                    type="button"
                                    onClick={() => handlePilihBs(rIdx, false)}
                                    style={{
                                      width: 40,
                                      height: 40,
                                      borderRadius: '50%',
                                      border: bVal === false ? '2px solid #dc2626' : '1px solid #cbd5e1',
                                      background: bVal === false ? '#dc2626' : '#ffffff',
                                      color: bVal === false ? '#ffffff' : '#64748b',
                                      fontWeight: 800,
                                      fontSize: 12.5,
                                      cursor: 'pointer',
                                      transition: '0.15s',
                                    }}
                                  >
                                    S
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    }

                    if (tSoal === 'multi') {
                      const arr = Array.isArray(curJawaban) ? curJawaban : [];
                      return (
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#4338ca', background: '#eef2ff', padding: '6px 12px', borderRadius: 8, marginBottom: 10 }}>
                            ☑️ Centang semua pernyataan yang benar (jawaban benar bisa lebih dari satu).
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {(soalSekarang.opsiTampil || soalSekarang.opsiJawaban || []).map((op, oIdx) => {
                              const label = typeof op === 'object' ? op.label : ['A', 'B', 'C', 'D', 'E'][oIdx];
                              const teks = typeof op === 'object' ? op.teks : String(op);
                              const isSelected = arr.includes(label);
                              return (
                                <div
                                  key={`${soalSekarang.id}-multi-${label}-${oIdx}`}
                                  onClick={() => handlePilihMulti(label)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 12,
                                    padding: '12px 14px',
                                    borderRadius: 12,
                                    background: isSelected ? '#f0fdf4' : '#ffffff',
                                    border: isSelected ? '2px solid #16a34a' : '1px solid #e2e8f0',
                                    cursor: 'pointer',
                                    transition: '0.15s',
                                  }}
                                >
                                  <div
                                    style={{
                                      width: 28,
                                      height: 28,
                                      borderRadius: 6,
                                      border: isSelected ? '2px solid #16a34a' : '2px solid #cbd5e1',
                                      background: isSelected ? '#16a34a' : '#ffffff',
                                      color: '#ffffff',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: 13,
                                      fontWeight: 800,
                                      flexShrink: 0,
                                    }}
                                  >
                                    {isSelected ? '✓' : ''}
                                  </div>
                                  <div style={{ fontSize: 13.5, color: isSelected ? '#15803d' : '#1e293b', fontWeight: isSelected ? 600 : 400, flex: 1, minWidth: 0 }}>
                                    <RenderMath text={teks} />
                                    {(() => {
                                      const gbrList = ekstrakGambarOpsi(op, soalSekarang?.gambarUrls);
                                      return gbrList.length > 0 && (
                                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                                          {gbrList.map((src, gi) => (
                                            <img
                                              key={gi}
                                              src={src}
                                              alt={`Gambar opsi ${label}`}
                                              style={{ maxHeight: 120, maxWidth: '100%', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff' }}
                                            />
                                          ))}
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    // Default PG biasa
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {(soalSekarang.opsiTampil || soalSekarang.opsiJawaban || []).map((op, oIdx) => {
                          const label = typeof op === 'object' ? op.label : ['A', 'B', 'C', 'D', 'E'][oIdx];
                          const teks = typeof op === 'object' ? op.teks : String(op);
                          const isSelected = curJawaban === label;

                          return (
                            <div
                              key={`${soalSekarang.id}-pg-${label}-${oIdx}`}
                              onClick={() => handlePilihOpsi(label)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 12,
                                padding: '12px 14px',
                                borderRadius: 12,
                                background: isSelected ? '#f0fdf4' : '#ffffff',
                                border: isSelected ? '2px solid #16a34a' : '1px solid #e2e8f0',
                                cursor: 'pointer',
                                transition: '0.15s',
                              }}
                            >
                              <div
                                style={{
                                  width: 30,
                                  height: 30,
                                  borderRadius: '50%',
                                  background: isSelected ? '#16a34a' : '#f1f5f9',
                                  color: isSelected ? '#ffffff' : '#475569',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 12.5,
                                  fontWeight: 800,
                                  flexShrink: 0,
                                }}
                              >
                                {label}
                              </div>
                              <div style={{ fontSize: 13.5, color: isSelected ? '#15803d' : '#1e293b', fontWeight: isSelected ? 600 : 400, flex: 1, minWidth: 0 }}>
                                <RenderMath text={teks} />
                                {(() => {
                                  const gbrList = ekstrakGambarOpsi(op, soalSekarang?.gambarUrls);
                                  return gbrList.length > 0 && (
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                                      {gbrList.map((src, gi) => (
                                        <img
                                          key={gi}
                                          src={src}
                                          alt={`Gambar opsi ${label}`}
                                          style={{ maxHeight: 120, maxWidth: '100%', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff' }}
                                        />
                                      ))}
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8' }}>
                  Tidak ada soal yang tersedia.
                </div>
              )}
            </div>

            {/* Footer Navigasi Soal */}
            <div
              style={{
                padding: '12px 18px',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#ffffff',
              }}
            >
              <button
                type="button"
                onClick={() => setNomorAktif((prev) => Math.max(0, prev - 1))}
                disabled={nomorAktif === 0}
                style={{
                  background: '#f1f5f9',
                  color: nomorAktif === 0 ? '#cbd5e1' : '#475569',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 14px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: nomorAktif === 0 ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <ArrowLeft size={14} /> Sebelumnya
              </button>

              {nomorAktif < totalSoal - 1 ? (
                <button
                  type="button"
                  onClick={() => setNomorAktif((prev) => Math.min(totalSoal - 1, prev + 1))}
                  style={{
                    background: '#4f46e5',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 8,
                    padding: '8px 16px',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  Selanjutnya <ArrowRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleKirimJawaban}
                  disabled={submitting}
                  style={{
                    background: '#16a34a',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 8,
                    padding: '8px 18px',
                    fontSize: 12.5,
                    fontWeight: 800,
                    cursor: submitting ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    boxShadow: '0 2px 4px rgba(22, 163, 74, 0.2)',
                  }}
                >
                  <Send size={14} /> {submitting ? 'Mengirim...' : 'Selesai & Kirim'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
