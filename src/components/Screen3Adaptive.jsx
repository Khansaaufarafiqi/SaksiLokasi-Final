import React, { useEffect, useRef, useState } from 'react';
import {
  WifiLow,
  WifiOff,
  Pause,
  Play,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  RefreshCw,
  History,
} from 'lucide-react';
import { CHUNK_SIZE_BYTES, runAdaptiveUpload } from '../utils/localBackend';
import { blobToDataUrl, saveReportToHistory } from '../utils/reportHistory';
import { saveReportToServerStore } from '../utils/serverStorage';
import { insertReportToSupabase } from '../utils/supabaseReports';
import { computeBlobSha256 } from '../utils/cryptoSecurity';
import { clearReporterDraftMetadata } from '../utils/draftStorage';
import { formatBytes, formatTimestampWIB } from '../utils/format';

export default function Screen3Adaptive({
  reportDraft,
  onResetNewReport,
  onOpenHistory,
  onUploadCompleted,
}) {
  const [paused, setPaused] = useState(false);
  const [signalDropped, setSignalDropped] = useState(!navigator.onLine);
  const [bandwidthKbps, setBandwidthKbps] = useState(88);
  const [uploadStatus, setUploadStatus] = useState('uploading'); // uploading | paused | waiting_signal | completed | error
  const [errorMsg, setErrorMsg] = useState('');
  const [historySavedInfo, setHistorySavedInfo] = useState(null);
  const [supabaseSavedInfo, setSupabaseSavedInfo] = useState(null);

  const pausedRef = useRef(paused);
  const droppedRef = useRef(signalDropped);
  const bandwidthRef = useRef(bandwidthKbps);
  const uploadStateRef = useRef(null);
  const isRunningRef = useRef(false);
  const savedToHistoryRef = useRef(false);

  const totalMediaBytes = reportDraft.securityBundle?.aes?.ciphertextBytes || 0;
  const totalChunks = Math.max(1, Math.ceil(totalMediaBytes / CHUNK_SIZE_BYTES));

  const [progress, setProgress] = useState({
    stage1Done: false,
    stage2Done: false,
    sentChunks: 0,
    totalChunks,
    bytesSent: 0,
    totalBytes: totalMediaBytes,
    activeStage: 1,
    detailText: 'Menyiapkan antrean prioritas adaptif...',
    percent: 0,
    etaSeconds: 0,
    effectiveKbps: bandwidthKbps,
    receiptToken: null,
    mode: 'http',
  });

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    droppedRef.current = signalDropped;
  }, [signalDropped]);

  useEffect(() => {
    bandwidthRef.current = bandwidthKbps;
  }, [bandwidthKbps]);

  const persistCompletedReport = async (receiptToken) => {
    if (savedToHistoryRef.current) return;
    savedToHistoryRef.current = true;

    try {
      const photoSourceBlob =
        reportDraft.mediaType === 'video'
          ? reportDraft.compressionResult?.thumbnailBlob
          : reportDraft.compressionResult?.compressedBlob || reportDraft.watermarkedBlob;

      const [photoDataUrl, audioDataUrl, thumbnailSha256Hex] = await Promise.all([
        blobToDataUrl(photoSourceBlob),
        blobToDataUrl(reportDraft.audioBlob),
        reportDraft.mediaType === 'video' && photoSourceBlob
          ? computeBlobSha256(photoSourceBlob)
          : Promise.resolve(null),
      ]);

      const nowDate = new Date();
      const finalizedAtIso = nowDate.toISOString();
      const receivedAtDisplay = formatTimestampWIB(nowDate);
      const meta = reportDraft.capturedMetadata || {};
      const savedBytes =
        reportDraft.compressionResult?.savedBytes ??
        Math.max(
          0,
          (reportDraft.compressionResult?.originalSize || 0) -
            (reportDraft.compressionResult?.compressedSize || 0)
        );

      const baseEntry = {
        reportId: reportDraft.reportId,
        reporterId: meta.reporterId || reportDraft.reporterId,
        notes: reportDraft.notes || '',
        gps: {
          lat: meta.lat ?? reportDraft.gps.lat,
          lng: meta.lng ?? reportDraft.gps.lng,
          accuracy: meta.accuracy ?? reportDraft.gps.accuracy,
          source: reportDraft.gps.source,
        },
        timestampIso: meta.timestampIso || finalizedAtIso,
        timestampDisplay: meta.timestampDisplay || receivedAtDisplay,
        finalizedAt: finalizedAtIso,
        receivedAt: finalizedAtIso,
        receivedAtDisplay,
        receiptToken: receiptToken || 'ACK-LOCAL-OK',
        mediaType: reportDraft.mediaType || 'image',
        mediaFileName: reportDraft.mediaFileName || 'laporan.jpg',
        photoDataUrl,
        audioDataUrl,
        audioDuration: reportDraft.audioDuration || 0,
        compression: reportDraft.compressionResult
          ? {
              originalSize: reportDraft.compressionResult.originalSize,
              compressedSize: reportDraft.compressionResult.compressedSize,
              savedBytes,
              savedPercent: reportDraft.compressionResult.savedPercent,
              width: reportDraft.compressionResult.width,
              height: reportDraft.compressionResult.height,
            }
          : null,
      };

      const historyEntry = {
        ...baseEntry,
        security: reportDraft.securityBundle
          ? {
              sha256Hex: reportDraft.securityBundle.sha256Hex,
              aesAlgorithm: reportDraft.securityBundle.aes?.algorithm,
              ivHex: reportDraft.securityBundle.aes?.ivHex,
              publicKeyFingerprint: reportDraft.securityBundle.ecdsa?.publicKeyFingerprint,
              ecdsaVerified: Boolean(reportDraft.securityBundle.ecdsa?.verified),
            }
          : null,
      };

      const serverEntry = {
        ...baseEntry,
        serverStatus: 'Terkirim/Diterima Server',
        integrityCheck: null,
        security: reportDraft.securityBundle
          ? {
              sha256Hex: reportDraft.securityBundle.sha256Hex,
              thumbnailSha256Hex,
              aesAlgorithm: reportDraft.securityBundle.aes?.algorithm,
              ivHex: reportDraft.securityBundle.aes?.ivHex,
              keyFingerprint: reportDraft.securityBundle.aes?.keyFingerprint,
              ciphertextBytes: reportDraft.securityBundle.aes?.ciphertextBytes,
              publicKeyFingerprint: reportDraft.securityBundle.ecdsa?.publicKeyFingerprint,
              ecdsaVerified: Boolean(reportDraft.securityBundle.ecdsa?.verified),
              ecdsa: {
                algorithm: reportDraft.securityBundle.ecdsa?.algorithm,
                signatureHex: reportDraft.securityBundle.ecdsa?.signatureHex,
                signatureBase64: reportDraft.securityBundle.ecdsa?.signatureBase64,
                publicKeyFingerprint: reportDraft.securityBundle.ecdsa?.publicKeyFingerprint,
                publicKeyJwk: reportDraft.securityBundle.ecdsa?.publicKeyJwk,
                signedPayload: reportDraft.securityBundle.ecdsa?.signedPayload,
                verified: Boolean(reportDraft.securityBundle.ecdsa?.verified),
              },
            }
          : null,
      };

      const saved = saveReportToHistory(historyEntry);
      saveReportToServerStore(serverEntry);
      clearReporterDraftMetadata();
      setHistorySavedInfo(saved);

      // Kirim langsung ke tabel `laporan_saksi` di Supabase saat mencapai 100%
      const hasValidCoords =
        baseEntry.gps?.lat != null &&
        baseEntry.gps?.lng != null &&
        Number.isFinite(Number(baseEntry.gps.lat)) &&
        Number.isFinite(Number(baseEntry.gps.lng));
      const lat = (hasValidCoords ? Number(baseEntry.gps.lat) : 0).toFixed(6);
      const lng = (hasValidCoords ? Number(baseEntry.gps.lng) : 0).toFixed(6);
      const supabaseResult = await insertReportToSupabase({
        id_laporan: baseEntry.reportId,
        id_pelapor: baseEntry.reporterId,
        waktu_lokal: `${baseEntry.timestampDisplay} WIB`,
        koordinat_gps: `${lat}, ${lng}`,
        foto_base64: photoDataUrl || '',
        audio_base64: audioDataUrl || null,
        hash_sha256: reportDraft.securityBundle?.sha256Hex || '',
        status_integritas: 'Menunggu Verifikasi',
      });
      setSupabaseSavedInfo(supabaseResult);
    } catch (err) {
      setHistorySavedInfo({ ok: false, error: err?.message || 'Gagal menyimpan ke Riwayat Laporan.' });
    }
  };

  const startOrResumeTransfer = async () => {
    if (isRunningRef.current) return;
    if (!reportDraft.securityBundle || !reportDraft.compressionResult) return;

    isRunningRef.current = true;
    setErrorMsg('');
    setUploadStatus('uploading');

    const manifest = {
      reportId: reportDraft.reportId,
      reporterId: reportDraft.reporterId,
      notes: reportDraft.notes,
      gps: reportDraft.gps,
      timestampIso: reportDraft.capturedMetadata?.timestampIso || new Date().toISOString(),
      invisibleWatermarkActive: reportDraft.invisibleWatermarkActive,
      mediaType: reportDraft.mediaType,
      compression: {
        originalSize: reportDraft.compressionResult.originalSize,
        compressedSize: reportDraft.compressionResult.compressedSize,
        savedPercent: reportDraft.compressionResult.savedPercent,
      },
      security: {
        sha256Hex: reportDraft.securityBundle.sha256Hex,
        aes: {
          algorithm: reportDraft.securityBundle.aes.algorithm,
          ivHex: reportDraft.securityBundle.aes.ivHex,
          keyFingerprint: reportDraft.securityBundle.aes.keyFingerprint,
        },
        ecdsa: reportDraft.securityBundle.ecdsa,
      },
    };

    let result = null;
    try {
      result = await runAdaptiveUpload({
        reportId: reportDraft.reportId,
        manifest,
        audioBlob: reportDraft.audioBlob,
        thumbnailBlob: reportDraft.compressionResult.thumbnailBlob,
        encryptedMediaBlob: reportDraft.securityBundle.aes.encryptedBlob,
        startFromState: uploadStateRef.current,
        shouldPause: () => pausedRef.current,
        isSignalDropped: () => droppedRef.current,
        bandwidthKbps: bandwidthRef.current,
        getBandwidthKbps: () => bandwidthRef.current,
        onProgress: (p) => {
          setProgress(p);
        },
      });

      uploadStateRef.current = result.state;

      if (result.status === 'completed') {
        setUploadStatus('completed');
        await persistCompletedReport(result.state?.receiptToken);
        if (onUploadCompleted) onUploadCompleted();
      } else if (result.status === 'paused') {
        if (!pausedRef.current && !droppedRef.current) {
          // User tapped Resume before the 120ms tick exited
          setUploadStatus('uploading');
        } else {
          setUploadStatus('paused');
        }
      } else if (result.status === 'offline') {
        setUploadStatus('waiting_signal');
      }
    } catch (err) {
      setUploadStatus('error');
      setErrorMsg(err?.message || 'Terjadi kesalahan saat mengirim laporan.');
    } finally {
      isRunningRef.current = false;
      if (result?.status === 'paused' && !pausedRef.current && !droppedRef.current) {
        startOrResumeTransfer();
      }
    }
  };

  // Start upload immediately on entering Screen 3
  useEffect(() => {
    startOrResumeTransfer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen to browser online/offline for genuine auto-resume
  useEffect(() => {
    const handleOffline = () => {
      setSignalDropped(true);
      droppedRef.current = true;
    };
    const handleOnline = () => {
      setSignalDropped(false);
      droppedRef.current = false;
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Auto-resume effect when signal recovers and not manually paused
  useEffect(() => {
    if (!signalDropped && !paused && uploadStatus === 'waiting_signal') {
      startOrResumeTransfer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signalDropped, paused, uploadStatus]);

  const handleTogglePause = () => {
    if (uploadStatus === 'completed') return;
    if (paused) {
      setPaused(false);
      pausedRef.current = false;
      if (!signalDropped) {
        startOrResumeTransfer();
      } else {
        setUploadStatus('waiting_signal');
      }
    } else {
      setPaused(true);
      pausedRef.current = true;
      setUploadStatus('paused');
    }
  };

  const handleToggleSignalDrop = () => {
    if (uploadStatus === 'completed') return;
    setSignalDropped((prev) => {
      const next = !prev;
      droppedRef.current = next;
      return next;
    });
  };

  const stage1Status = progress.stage1Done
    ? 'Selesai'
    : progress.activeStage === 1 && uploadStatus === 'uploading'
    ? 'Mengirim...'
    : 'Menunggu';

  const stage2Status = progress.stage2Done
    ? 'Selesai'
    : progress.activeStage === 2 && uploadStatus === 'uploading'
    ? 'Mengirim...'
    : 'Menunggu';

  const stage3Status =
    uploadStatus === 'completed'
      ? 'Selesai'
      : progress.activeStage === 3 && uploadStatus === 'uploading'
      ? `Chunk ${Math.min(progress.sentChunks + 1, progress.totalChunks)}/${progress.totalChunks}`
      : progress.sentChunks > 0
      ? `Tertunda (${progress.sentChunks}/${progress.totalChunks})`
      : 'Menunggu';

  return (
    <div className="space-y-4 pb-8">
      {/* Banner Peringatan Koneksi Sinyal Lemah */}
      <div
        className={`rounded-2xl border px-4 py-3 shadow-sm transition ${
          signalDropped
            ? 'bg-red-50 border-red-300 text-red-900'
            : 'bg-amber-50 border-amber-300 text-amber-900'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {signalDropped ? (
            <WifiOff className="h-5 w-5 text-[#C8102E] shrink-0 mt-0.5" />
          ) : (
            <WifiLow className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold leading-snug">
              {signalDropped
                ? 'Koneksi Terputus — Auto-Resume Siaga'
                : 'Koneksi: Sinyal Lemah (Mode bandwidth rendah aktif)'}
            </p>
            <p className="text-[11px] opacity-85 mt-0.5">
              {signalDropped
                ? 'Pengiriman dijeda otomatis. Akan dilanjutkan otomatis dari chunk terakhir saat sinyal pulih.'
                : `Kecepatan efektif ~${progress.effectiveKbps} KB/s • Prioritas teks, audio & thumbnail didahulukan.`}
            </p>
          </div>
        </div>

        {/* Simulasi Uji Jaringan untuk Demo */}
        {uploadStatus !== 'completed' && (
          <div className="mt-2.5 pt-2.5 border-t border-black/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="font-medium">Simulasi:</span>
              <button
                type="button"
                onClick={() => setBandwidthKbps((k) => (k === 88 ? 36 : 88))}
                className="min-h-[38px] rounded-lg bg-white/90 px-3 py-1.5 font-semibold border border-black/10 hover:bg-white active:scale-95 transition"
              >
                {bandwidthKbps === 88 ? '2G/3G (~88 KB/s)' : 'Ekstrem (~36 KB/s)'}
              </button>
            </div>
            <button
              type="button"
              onClick={handleToggleSignalDrop}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-[11px] font-semibold active:scale-95 transition ${
                signalDropped
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-white text-[#C8102E] border border-[#C8102E]/30 hover:bg-red-50'
              }`}
            >
              {signalDropped ? 'Pulihkan Sinyal (Auto-Resume)' : 'Simulasi Sinyal Putus'}
            </button>
          </div>
        )}
      </div>

      {/* Kartu Progres Pengiriman */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-gray-900">Progres Pengiriman</h2>
            <p className="text-[11px] text-gray-500 font-mono">{reportDraft.reportId}</p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
              uploadStatus === 'completed'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : uploadStatus === 'paused' || uploadStatus === 'waiting_signal'
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : 'bg-[#FDF2F4] text-[#C8102E]'
            }`}
          >
            {uploadStatus === 'uploading' && <RefreshCw className="h-3 w-3 animate-spin" />}
            {uploadStatus === 'completed' && <CheckCircle2 className="h-3 w-3" />}
            {uploadStatus === 'completed'
              ? 'Terkirim 100%'
              : uploadStatus === 'paused'
              ? 'Dijeda'
              : uploadStatus === 'waiting_signal'
              ? 'Menunggu Sinyal'
              : `${progress.percent}%`}
          </span>
        </div>

        {/* Real-time Master Progress Bar */}
        <div className="space-y-1.5">
          <div className="h-3.5 w-full overflow-hidden rounded-full bg-gray-200">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                uploadStatus === 'completed' ? 'bg-emerald-600' : 'bg-[#C8102E]'
              }`}
              style={{ width: `${uploadStatus === 'completed' ? 100 : progress.percent}%` }}
            />
          </div>
          <div className="flex flex-col min-[380px]:flex-row min-[380px]:items-center min-[380px]:justify-between gap-1 text-[11px] text-gray-600">
            <span className="leading-snug break-words">{progress.detailText}</span>
            <span className="inline-flex items-center gap-1 font-semibold text-gray-800 shrink-0">
              <Clock className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
              {uploadStatus === 'completed'
                ? 'Selesai'
                : uploadStatus === 'paused'
                ? 'Dijeda'
                : uploadStatus === 'waiting_signal'
                ? 'Menunggu sinyal'
                : `Estimasi: ~${progress.etaSeconds} dtk`}
            </span>
          </div>
        </div>

        {/* Antrean Prioritas Bertahap (1, 2, 3) */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
            Antrean Prioritas Bertahap
          </p>

          {/* Prioritas 1 */}
          <QueueItem
            number={1}
            icon={<FileText className="h-4 w-4" />}
            title="Teks & Audio"
            subtitle={`Metadata GPS, Crypto Manifest${
              reportDraft.audioBlob ? ` & Voice Note (${formatBytes(reportDraft.audioBlob.size)})` : ''
            }`}
            status={stage1Status}
            done={progress.stage1Done}
            active={progress.activeStage === 1 && uploadStatus === 'uploading'}
          />

          {/* Prioritas 2 */}
          <QueueItem
            number={2}
            icon={<ImageIcon className="h-4 w-4" />}
            title="Thumbnail Foto"
            subtitle={`Pratinjau cepat (${formatBytes(
              reportDraft.compressionResult?.thumbnailSize || 0
            )})`}
            status={stage2Status}
            done={progress.stage2Done}
            active={progress.activeStage === 2 && uploadStatus === 'uploading'}
          />

          {/* Prioritas 3 */}
          <QueueItem
            number={3}
            icon={<Layers className="h-4 w-4" />}
            title="Video/Media Chunk (256 KB/chunk)"
            subtitle={`${formatBytes(totalMediaBytes)} terenkripsi • ${progress.sentChunks}/${
              progress.totalChunks
            } chunk`}
            status={stage3Status}
            done={uploadStatus === 'completed'}
            active={progress.activeStage === 3 && uploadStatus === 'uploading'}
            chunkProgress={{
              sent: progress.sentChunks,
              total: progress.totalChunks,
            }}
          />
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        {/* Controls: Jeda Pengiriman / Lanjutkan */}
        {uploadStatus !== 'completed' ? (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleTogglePause}
              className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold shadow-md active:scale-[0.99] transition ${
                paused
                  ? 'bg-[#C8102E] text-white hover:bg-[#A00D25]'
                  : 'bg-gray-900 text-white hover:bg-gray-800'
              }`}
            >
              {paused ? (
                <>
                  <Play className="h-4 w-4 fill-current shrink-0" />
                  <span>Lanjutkan Pengiriman</span>
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4 fill-current shrink-0" />
                  <span>Jeda Pengiriman</span>
                </>
              )}
            </button>
            <p className="text-center text-[11px] text-gray-500">
              Progres chunk tersimpan lokal di IndexedDB & mendukung lanjutkan otomatis.
            </p>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Laporan Terkirim & Tersimpan di Riwayat</span>
              </div>
              <p className="font-mono text-[11px] break-all">
                Resi Server: <strong>{progress.receiptToken || 'ACK-LOCAL-OK'}</strong>
              </p>
              <p className="text-[11px] text-emerald-700">
                Cloud Database:{' '}
                {supabaseSavedInfo?.ok
                  ? 'Tersimpan ke Supabase (laporan_saksi)'
                  : supabaseSavedInfo?.ok === false
                  ? 'Gagal sinkronisasi Supabase (tersimpan lokal)'
                  : 'Menyimpan ke Supabase...'}
                {historySavedInfo?.ok ? ' • Riwayat HP tersimpan' : ''}
              </p>
              {supabaseSavedInfo?.ok === false && (
                <p className="text-[11px] text-amber-800 bg-amber-50 rounded-lg px-2 py-1 border border-amber-200">
                  Info Supabase: {supabaseSavedInfo.error}
                </p>
              )}
              {historySavedInfo?.ok === false && (
                <p className="text-[11px] text-amber-800 bg-amber-50 rounded-lg px-2 py-1 border border-amber-200">
                  Catatan penyimpanan: {historySavedInfo.error}
                </p>
              )}
            </div>

            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C8102E] px-4 py-3 text-xs font-bold text-white shadow-md hover:bg-[#A00D25] active:scale-[0.99] transition"
              >
                <History className="h-4 w-4 shrink-0" />
                <span>Lihat di Riwayat Laporan</span>
              </button>
            )}

            <button
              type="button"
              onClick={onResetNewReport}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gray-900 px-3.5 py-3 text-xs font-bold text-white shadow hover:bg-gray-800 active:scale-[0.98] transition"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>Laporan Baru</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function QueueItem({ number, icon, title, subtitle, status, done, active, chunkProgress }) {
  return (
    <div
      className={`rounded-xl border p-3 transition ${
        done
          ? 'bg-emerald-50/70 border-emerald-200'
          : active
          ? 'bg-[#FDF2F4] border-[#C8102E]/40'
          : 'bg-[#F3F4F6] border-gray-200/80'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold mt-0.5 ${
              done
                ? 'bg-emerald-600 text-white'
                : active
                ? 'bg-[#C8102E] text-white'
                : 'bg-white text-gray-600 border border-gray-200'
            }`}
          >
            {done ? <CheckCircle2 className="h-4 w-4" /> : number}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-gray-900">
              <span className={`shrink-0 ${done ? 'text-emerald-700' : 'text-[#C8102E]'}`}>{icon}</span>
              <span className="leading-snug">{title}</span>
            </div>
            <p className="text-[11px] text-gray-600 leading-snug mt-0.5 break-words">{subtitle}</p>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
            done
              ? 'bg-emerald-100 text-emerald-800'
              : active
              ? 'bg-[#C8102E] text-white'
              : 'bg-white text-gray-600 border border-gray-200'
          }`}
        >
          {status}
        </span>
      </div>

      {chunkProgress && chunkProgress.total > 0 && (
        <div className="mt-2.5 flex gap-1">
          {Array.from({ length: chunkProgress.total }).map((_, i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                i < chunkProgress.sent
                  ? done
                    ? 'bg-emerald-500'
                    : 'bg-[#C8102E]'
                  : active && i === chunkProgress.sent
                  ? 'bg-[#C8102E]/40 animate-pulse'
                  : 'bg-gray-300'
              }`}
              title={`Chunk ${i + 1} (maks 256 KB)`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
