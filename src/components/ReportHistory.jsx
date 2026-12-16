import React, { useRef, useState } from 'react';
import {
  History,
  Download,
  Trash2,
  MapPin,
  Clock,
  UserCheck,
  Mic,
  Play,
  Pause,
  ShieldCheck,
  FileText,
  PlusCircle,
  ExternalLink,
  CheckCircle2,
  X,
} from 'lucide-react';
import { formatBytes, formatDuration } from '../utils/format';

export default function ReportHistory({
  reports,
  onDeleteReport,
  onClearAll,
  onCreateNewReport,
}) {
  const [playingId, setPlayingId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [lightboxReport, setLightboxReport] = useState(null);
  const audioRefs = useRef({});

  const handleDownloadPhoto = (report) => {
    if (!report?.photoDataUrl) return;
    const isPng = report.photoDataUrl.startsWith('data:image/png');
    const ext = isPng ? 'png' : 'jpg';
    const link = document.createElement('a');
    link.href = report.photoDataUrl;
    link.download = `SaksiLokasi-${report.reportId}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleToggleAudio = async (reportId) => {
    const target = audioRefs.current[reportId];
    if (!target) return;

    // Hentikan audio lain yang sedang diputar
    Object.entries(audioRefs.current).forEach(([id, el]) => {
      if (id !== reportId && el && !el.paused) {
        el.pause();
        el.currentTime = 0;
      }
    });

    if (playingId === reportId && !target.paused) {
      target.pause();
      setPlayingId(null);
    } else {
      try {
        await target.play();
        setPlayingId(reportId);
      } catch {
        setPlayingId(null);
      }
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Summary Header Card */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C8102E]">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900">Riwayat Laporan</h2>
              <p className="text-[11px] text-gray-500">
                Tersimpan di localStorage ({reports.length} laporan)
              </p>
            </div>
          </div>

          {reports.length > 0 && (
            <div>
              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-[#C8102E] border border-red-200 hover:bg-red-100 active:scale-95 transition"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Hapus Semua</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPlayingId(null);
                      setConfirmClearAll(false);
                      onClearAll();
                    }}
                    className="min-h-[40px] rounded-xl bg-[#C8102E] px-3 py-2 text-xs font-bold text-white hover:bg-[#A00D25]"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="min-h-[40px] rounded-xl bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Empty State */}
      {reports.length === 0 ? (
        <section className="rounded-2xl bg-white p-6 shadow-sm border border-gray-200/80 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F4F6] text-gray-400">
            <History className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-gray-900">Belum Ada Riwayat Laporan</h3>
            <p className="text-xs text-gray-500 leading-relaxed">
              Setiap laporan yang berhasil dikirim akan tersimpan otomatis di perangkat ini lengkap dengan foto ber-watermark, audio, koordinat GPS, dan waktu kejadian.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNewReport}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C8102E] px-5 py-3 text-xs font-bold text-white shadow hover:bg-[#A00D25] active:scale-[0.98] transition"
          >
            <PlusCircle className="h-4 w-4 shrink-0" />
            <span>Buat Laporan Pertama</span>
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {reports.map((rep) => {
            const isPlaying = playingId === rep.reportId;
            const lat = Number(rep.gps?.lat ?? 0);
            const lng = Number(rep.gps?.lng ?? 0);
            const mapsUrl = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;

            return (
              <article
                key={rep.reportId}
                className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-3"
              >
                {/* Header Info */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold font-mono text-gray-900">
                        {rep.reportId}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>Terkirim</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 font-mono break-all">
                      Resi: {rep.receiptToken || 'ACK-LOCAL-OK'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 text-[11px] font-mono font-semibold text-gray-700 bg-[#F3F4F6] px-2.5 py-1 rounded-lg">
                    <UserCheck className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
                    <span>{rep.reporterId}</span>
                  </div>
                </div>

                {/* Watermarked Photo */}
                {rep.photoDataUrl && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setLightboxReport(rep)}
                      className="w-full overflow-hidden rounded-xl border border-gray-200 bg-slate-950 block focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                      title="Ketuk untuk memperbesar foto"
                    >
                      <img
                        src={rep.photoDataUrl}
                        alt={`Foto laporan ${rep.reportId}`}
                        className="w-full max-h-64 object-contain"
                      />
                    </button>
                    {rep.mediaType === 'video' && (
                      <p className="text-[11px] text-gray-500">
                        *Menampilkan thumbnail ber-watermark dari laporan video.
                      </p>
                    )}
                  </div>
                )}

                {/* Metadata Grid: Waktu & GPS */}
                <div className="grid grid-cols-1 gap-2 text-xs">
                  <div className="rounded-xl bg-[#F3F4F6] p-2.5 border border-gray-200/70 flex items-start gap-2">
                    <Clock className="h-4 w-4 text-[#C8102E] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[10px] font-medium text-gray-500">
                        Waktu Pengambilan
                      </span>
                      <span className="font-mono font-bold text-gray-900 break-words">
                        {rep.timestampDisplay} WIB
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F3F4F6] p-2.5 border border-gray-200/70 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <MapPin className="h-4 w-4 text-[#C8102E] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="block text-[10px] font-medium text-gray-500">
                          Koordinat GPS ({rep.gps?.source || 'Perangkat'}, ±{Math.round(rep.gps?.accuracy || 10)}m)
                        </span>
                        <span className="font-mono font-bold text-gray-900 break-all">
                          {lat.toFixed(6)}, {lng.toFixed(6)}
                        </span>
                      </div>
                    </div>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50 shrink-0"
                    >
                      <span>Peta</span>
                      <ExternalLink className="h-3 w-3 text-[#C8102E]" />
                    </a>
                  </div>
                </div>

                {/* Notes */}
                {rep.notes && (
                  <div className="rounded-xl bg-[#F3F4F6] p-2.5 border border-gray-200/70 flex items-start gap-2">
                    <FileText className="h-4 w-4 text-[#C8102E] shrink-0 mt-0.5" />
                    <p className="text-xs text-gray-800 leading-relaxed break-words">
                      {rep.notes}
                    </p>
                  </div>
                )}

                {/* Audio Voice Note Playback */}
                {rep.audioDataUrl && (
                  <div className="rounded-xl bg-[#FDF2F4] p-2.5 border border-[#C8102E]/20 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-gray-900">
                      <Mic className="h-4 w-4 text-[#C8102E] shrink-0" />
                      <span>Voice Note ({formatDuration(rep.audioDuration)})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleAudio(rep.reportId)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#C8102E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#A00D25] active:scale-95 transition"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5 shrink-0" />
                          <span>Jeda Audio</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 shrink-0" />
                          <span>Putar Audio</span>
                        </>
                      )}
                    </button>
                    <audio
                      ref={(el) => {
                        audioRefs.current[rep.reportId] = el;
                      }}
                      src={rep.audioDataUrl}
                      onEnded={() => setPlayingId((prev) => (prev === rep.reportId ? null : prev))}
                      onPause={() => setPlayingId((prev) => (prev === rep.reportId ? null : prev))}
                      className="hidden"
                    />
                  </div>
                )}

                {/* Compression & Security Summary */}
                {(rep.compression || rep.security) && (
                  <div className="rounded-xl bg-gray-50 p-2.5 border border-gray-200/70 space-y-1 text-[11px] text-gray-600">
                    {rep.compression && (
                      <div className="flex flex-wrap justify-between gap-1">
                        <span>
                          Kompresi: {formatBytes(rep.compression.originalSize)} →{' '}
                          <strong className="text-gray-900">
                            {formatBytes(rep.compression.compressedSize)}
                          </strong>
                        </span>
                        <span className="font-bold text-emerald-700">
                          Hemat {Number(rep.compression.savedPercent || 0).toFixed(1)}%
                        </span>
                      </div>
                    )}
                    {rep.security?.sha256Hex && (
                      <div className="flex items-start gap-1.5 font-mono text-[10px] text-gray-600 break-all">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>SHA-256: {rep.security.sha256Hex}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!rep.photoDataUrl}
                    onClick={() => handleDownloadPhoto(rep)}
                    className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8102E] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#A00D25] active:scale-[0.98] transition disabled:opacity-45"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    <span>Unduh Foto</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (playingId === rep.reportId) setPlayingId(null);
                      onDeleteReport(rep.reportId);
                    }}
                    className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#C8102E] border border-red-200 hover:bg-red-100 active:scale-[0.98] transition"
                  >
                    <Trash2 className="h-4 w-4 shrink-0" />
                    <span>Hapus</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal untuk melihat foto ber-watermark lebih jelas */}
      {lightboxReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3"
          onClick={() => setLightboxReport(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-950 overflow-hidden border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 text-white border-b border-white/10">
              <span className="text-xs font-mono font-bold">{lightboxReport.reportId}</span>
              <button
                type="button"
                onClick={() => setLightboxReport(null)}
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                aria-label="Tutup pratinjau"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightboxReport.photoDataUrl}
              alt={`Pratinjau ${lightboxReport.reportId}`}
              className="w-full max-h-[70vh] object-contain bg-black"
            />
            <div className="p-3 bg-slate-900">
              <button
                type="button"
                onClick={() => handleDownloadPhoto(lightboxReport)}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8102E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#A00D25]"
              >
                <Download className="h-4 w-4" />
                <span>Unduh Foto Ber-Watermark</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
