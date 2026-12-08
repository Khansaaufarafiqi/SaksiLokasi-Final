import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Send,
  FileDown,
  ShieldCheck,
  Lock,
  KeyRound,
  Fingerprint,
  CheckCircle2,
  Loader2,
  Image as ImageIcon,
  Mic,
  AlertCircle,
  Copy,
  Check,
} from 'lucide-react';
import { compressImageBrowser, compressVideoThumbnail } from '../utils/compression';
import { processSecurityBundle } from '../utils/cryptoSecurity';
import { formatBytes, formatDuration } from '../utils/format';

export default function Screen2Security({ reportDraft, setReportDraft, onBack, onSendReport }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [compressedPreviewUrl, setCompressedPreviewUrl] = useState('');
  const [copiedHash, setCopiedHash] = useState(false);
  const [showFullSig, setShowFullSig] = useState(false);

  useEffect(() => {
    let active = true;

    async function runOptimizationAndCrypto() {
      if (!reportDraft.watermarkedBlob) return;

      // Jika sudah pernah diproses untuk media saat ini, pakai hasil yang ada
      if (reportDraft.compressionResult && reportDraft.securityBundle) {
        const url = URL.createObjectURL(reportDraft.compressionResult.compressedBlob);
        if (active) setCompressedPreviewUrl(url);
        return;
      }

      setBusy(true);
      setError('');
      try {
        // 1. Kompresi nyata di browser (Canvas JPEG quality 70%)
        const comp =
          reportDraft.mediaType === 'video'
            ? await compressVideoThumbnail(reportDraft.watermarkedBlob, 0.7)
            : await compressImageBrowser(reportDraft.watermarkedBlob, 0.7);

        // 2. Web Crypto API: SHA-256, AES-256-GCM, ECDSA P-256
        const meta = reportDraft.capturedMetadata || {
          reporterId: reportDraft.reporterId,
          lat: reportDraft.gps.lat,
          lng: reportDraft.gps.lng,
          timestampIso: new Date().toISOString(),
        };

        const security = await processSecurityBundle(comp.compressedBlob, {
          reportId: reportDraft.reportId,
          reporterId: meta.reporterId,
          lat: meta.lat,
          lng: meta.lng,
          timestampIso: meta.timestampIso,
        });

        if (!active) return;

        const url = URL.createObjectURL(comp.compressedBlob);
        setCompressedPreviewUrl(url);

        setReportDraft((prev) => ({
          ...prev,
          compressionResult: comp,
          securityBundle: security,
        }));
      } catch (err) {
        if (active) {
          setError(err?.message || 'Gagal memproses kompresi dan enkripsi Web Crypto.');
        }
      } finally {
        if (active) setBusy(false);
      }
    }

    runOptimizationAndCrypto();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportDraft.watermarkedBlob]);

  useEffect(() => {
    return () => {
      if (compressedPreviewUrl) URL.revokeObjectURL(compressedPreviewUrl);
    };
  }, [compressedPreviewUrl]);

  const comp = reportDraft.compressionResult;
  const sec = reportDraft.securityBundle;
  const readyToSend = Boolean(comp && sec && !busy && !error);

  const handleCopySha256 = async () => {
    if (!sec?.sha256Hex) return;
    try {
      await navigator.clipboard.writeText(sec.sha256Hex);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Clipboard API might be unavailable in restricted contexts
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Pratinjau Media */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
            <ImageIcon className="h-4 w-4 text-[#C8102E] shrink-0" />
            <span>Pratinjau Media Ter-Watermark</span>
          </h2>
          <span className="text-[11px] font-mono font-semibold text-gray-500">
            {reportDraft.reportId}
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-gray-200 bg-slate-950">
          {reportDraft.mediaType === 'video' ? (
            <video
              src={reportDraft.mediaPreviewUrl}
              controls
              playsInline
              className="w-full max-h-60 object-contain bg-black"
            />
          ) : (
            <img
              src={compressedPreviewUrl || reportDraft.mediaPreviewUrl}
              alt="Pratinjau media terkompresi"
              className="w-full max-h-64 object-contain"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600 bg-[#F3F4F6] rounded-xl px-3 py-2">
          <span>
            Pelapor: <strong className="font-mono text-gray-900">{reportDraft.reporterId}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <Mic className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
            <span>
              {reportDraft.audioBlob
                ? `Voice Note (${formatDuration(reportDraft.audioDuration)})`
                : 'Tanpa Voice Note'}
            </span>
          </span>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-800 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#C8102E]" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      {/* Kartu Optimasi & Kompresi */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
            <FileDown className="h-4 w-4 text-[#C8102E] shrink-0" />
            <span>Optimasi & Kompresi</span>
          </h2>
          <span className="rounded-full bg-[#FDF2F4] px-2.5 py-0.5 text-[11px] font-bold text-[#C8102E]">
            Canvas JPEG 70%
          </span>
        </div>

        {busy || !comp ? (
          <div className="flex items-center gap-2.5 py-4 text-xs text-gray-600">
            <Loader2 className="h-4 w-4 animate-spin text-[#C8102E] shrink-0" />
            <span>Mengompres media di browser (Canvas quality 70%)...</span>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#F3F4F6] p-2.5 border border-gray-200/70 min-w-0">
                <span className="block text-[11px] font-medium text-gray-500">
                  {comp.isVideo ? 'Frame Asli' : 'Ukuran Asli'}
                </span>
                <span className="mt-0.5 block text-xs sm:text-sm font-bold text-gray-900 break-words">
                  {formatBytes(comp.originalSize)}
                </span>
              </div>

              <div className="rounded-xl bg-[#F3F4F6] p-2.5 border border-gray-200/70 min-w-0">
                <span className="block text-[11px] font-medium text-gray-500">
                  Sesudah (70%)
                </span>
                <span className="mt-0.5 block text-xs sm:text-sm font-bold text-[#C8102E] break-words">
                  {formatBytes(comp.compressedSize)}
                </span>
              </div>

              <div className="rounded-xl bg-emerald-50 p-2.5 border border-emerald-200 min-w-0">
                <span className="block text-[11px] font-medium text-emerald-700">Hemat Data</span>
                <span className="mt-0.5 block text-xs sm:text-sm font-extrabold text-emerald-700 break-words">
                  {comp.savedPercent.toFixed(1)}%
                </span>
              </div>
            </div>

            {/* Visual comparison bar */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap justify-between gap-1 text-[11px] text-gray-600">
                <span>Perbandingan ukuran sebelum vs sesudah</span>
                <span className="font-mono font-semibold text-gray-800">
                  Hemat {formatBytes(comp.savedBytes)}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-200">
                <div
                  className="h-full rounded-full bg-[#C8102E] transition-all duration-500"
                  style={{
                    width: `${Math.max(
                      6,
                      Math.min(100, Math.round((comp.compressedSize / Math.max(1, comp.originalSize)) * 100))
                    )}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-1 text-[11px] text-gray-500">
                <span>
                  Resolusi: {comp.width}×{comp.height}px
                </span>
                <span>
                  Thumbnail Prioritas-2: {formatBytes(comp.thumbnailSize)}
                  {comp.isVideo ? ` • Video Payload: ${formatBytes(comp.videoTotalSize)}` : ''}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Bagian Keamanan (Web Crypto API) */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#C8102E] shrink-0" />
            <span>Keamanan (Web Crypto API)</span>
          </h2>
          {sec && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>Siap Kirim</span>
            </span>
          )}
        </div>

        {busy || !sec ? (
          <div className="flex items-center gap-2.5 py-4 text-xs text-gray-600">
            <Loader2 className="h-4 w-4 animate-spin text-[#C8102E] shrink-0" />
            <span>Menghitung SHA-256, mengenkripsi AES-256-GCM & menandatangani ECDSA...</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* SHA-256 */}
            <div className="rounded-xl bg-[#F3F4F6] p-3 border border-gray-200/70 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                  <Fingerprint className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
                  <span>Hash SHA-256 File</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    Terhitung
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySha256}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50 active:scale-95 transition"
                  >
                    {copiedHash ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 text-[#C8102E]" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <p className="text-[11px] font-mono font-semibold text-gray-700">
                Ringkasan: {sec.sha256Hex.slice(0, 12)}•••{sec.sha256Hex.slice(-12)}
              </p>
              <p className="font-mono text-[10px] text-gray-700 break-all bg-white rounded-lg px-2.5 py-1.5 border border-gray-200/70 leading-relaxed">
                {sec.sha256Hex}
              </p>
            </div>

            {/* AES-256-GCM */}
            <div className="rounded-xl bg-[#F3F4F6] p-3 border border-gray-200/70">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
                  <span>Enkripsi AES-256-GCM</span>
                </span>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Aktif (256-bit)
                </span>
              </div>
              <div className="mt-2 grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 text-[10px] font-mono text-gray-700">
                <div className="bg-white rounded-lg px-2.5 py-1.5 border border-gray-200/70 break-all">
                  IV: {sec.aes.ivHex}
                </div>
                <div className="bg-white rounded-lg px-2.5 py-1.5 border border-gray-200/70 break-words">
                  Cipher: {formatBytes(sec.aes.ciphertextBytes)}
                </div>
              </div>
            </div>

            {/* ECDSA Digital Signature */}
            <div className="rounded-xl bg-[#F3F4F6] p-3 border border-gray-200/70">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
                  <span>Tanda Tangan Digital ECDSA</span>
                </span>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  {sec.ecdsa.verified ? 'Terverifikasi (P-256)' : 'Gagal'}
                </span>
              </div>
              <div className="mt-2 bg-white rounded-lg px-2.5 py-1.5 border border-gray-200/70 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-gray-600">
                  <span>Key #{sec.ecdsa.publicKeyFingerprint}</span>
                  <button
                    type="button"
                    onClick={() => setShowFullSig((v) => !v)}
                    className="font-sans font-semibold text-[#C8102E] underline"
                  >
                    {showFullSig ? 'Ringkas' : 'Lihat Penuh'}
                  </button>
                </div>
                <p className="font-mono text-[10px] text-gray-700 break-all leading-relaxed">
                  {showFullSig
                    ? sec.ecdsa.signatureHex
                    : `${sec.ecdsa.signatureHex.slice(0, 24)}...${sec.ecdsa.signatureHex.slice(-16)}`}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Navigation & Primary Send CTA */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white px-4 py-3 text-xs font-bold text-gray-700 border border-gray-300 hover:bg-gray-50 active:scale-[0.98] transition"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Kembali</span>
        </button>

        <button
          type="button"
          disabled={!readyToSend}
          onClick={onSendReport}
          className="min-h-[48px] flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C8102E] px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-[#A00D25] active:scale-[0.99] transition disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Send className="h-4 w-4 shrink-0" />
          <span>Kirim Laporan</span>
        </button>
      </div>
    </div>
  );
}
