import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Server,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  CheckCircle2,
  Database,
  HardDriveDownload,
  Download,
  FileJson,
  FileSpreadsheet,
  MapPin,
  ExternalLink,
  Clock,
  UserCheck,
  Mic,
  Fingerprint,
  Copy,
  Check,
  Search,
  Trash2,
  Activity,
  Loader2,
  LayoutGrid,
  Table as TableIcon,
  Smartphone,
  ArrowRight,
  X,
  ChevronDown,
  FileText,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { verifyReportIntegrity } from '../utils/cryptoSecurity';
import {
  exportServerReportsAsCsv,
  exportServerReportsAsJson,
} from '../utils/serverStorage';
import { formatBytes, formatDuration, formatTimestampWIB } from '../utils/format';

export default function ServerDashboard({
  reports,
  loadingReports = false,
  supabaseError = '',
  realtimeConnected = false,
  onVerifyReportUpdate,
  onDeleteServerReport,
  onClearServerReports,
  onBackToReporter,
  onOpenChunkLogs,
  onRefreshData,
  onLogout,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'
  const [verifyingIds, setVerifyingIds] = useState({});
  const [verifyingAll, setVerifyingAll] = useState(false);
  const [copiedHashId, setCopiedHashId] = useState(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [lightboxReport, setLightboxReport] = useState(null);
  const exportMenuRef = useRef(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleClickOutside = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [exportMenuOpen]);

  // Filter hanya laporan berstatus Terkirim/Diterima Server + pencarian
  const serverReports = useMemo(() => {
    const receivedOnly = (reports || []).filter(
      (r) => !r.serverStatus || r.serverStatus === 'Terkirim/Diterima Server'
    );
    const q = searchQuery.trim().toLowerCase();
    if (!q) return receivedOnly;
    return receivedOnly.filter(
      (r) =>
        (r.reportId || '').toLowerCase().includes(q) ||
        (r.reporterId || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q) ||
        (r.security?.sha256Hex || '').toLowerCase().includes(q)
    );
  }, [reports, searchQuery]);

  // Ringkasan statistik server
  const stats = useMemo(() => {
    const all = (reports || []).filter(
      (r) => !r.serverStatus || r.serverStatus === 'Terkirim/Diterima Server'
    );
    const totalReports = all.length;
    const uniqueReporters = new Set(all.map((r) => r.reporterId).filter(Boolean)).size;

    let totalOriginalBytes = 0;
    let totalCompressedBytes = 0;
    let totalSavedBytes = 0;

    let verifiedCount = 0;
    let failedCount = 0;
    let unverifiedCount = 0;

    for (const r of all) {
      const orig = Number(r.compression?.originalSize) || 0;
      const comp = Number(r.compression?.compressedSize) || 0;
      const saved =
        r.compression?.savedBytes !== undefined
          ? Number(r.compression.savedBytes) || 0
          : Math.max(0, orig - comp);

      totalOriginalBytes += orig;
      totalCompressedBytes += comp;
      totalSavedBytes += saved;

      if (r.integrityCheck) {
        if (r.integrityCheck.verified) verifiedCount += 1;
        else failedCount += 1;
      } else {
        unverifiedCount += 1;
      }
    }

    const avgSavedPercent =
      totalOriginalBytes > 0 ? (totalSavedBytes / totalOriginalBytes) * 100 : 0;

    return {
      totalReports,
      uniqueReporters,
      totalOriginalBytes,
      totalCompressedBytes,
      totalSavedBytes,
      avgSavedPercent,
      verifiedCount,
      failedCount,
      unverifiedCount,
    };
  }, [reports]);

  const handleVerifyOne = async (report) => {
    setVerifyingIds((prev) => ({ ...prev, [report.reportId]: true }));
    try {
      const result = await verifyReportIntegrity(report);
      onVerifyReportUpdate(report.reportId, result);
    } catch (err) {
      onVerifyReportUpdate(report.reportId, {
        verified: false,
        hashMatch: false,
        ecdsaValid: false,
        verifiedAt: new Date().toISOString(),
        hashReason: err?.message || 'Gagal menjalankan verifikasi Web Crypto.',
        ecdsaReason: 'Verifikasi dihentikan.',
      });
    } finally {
      setVerifyingIds((prev) => ({ ...prev, [report.reportId]: false }));
    }
  };

  const handleVerifyAll = async () => {
    if (serverReports.length === 0 || verifyingAll) return;
    setVerifyingAll(true);
    try {
      for (const rep of serverReports) {
        await handleVerifyOne(rep);
      }
    } finally {
      setVerifyingAll(false);
    }
  };

  const handleCopyHash = async (reportId, sha256Hex) => {
    if (!sha256Hex) return;
    try {
      await navigator.clipboard.writeText(sha256Hex);
      setCopiedHashId(reportId);
      setTimeout(() => setCopiedHashId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadPhoto = (report) => {
    if (!report?.photoDataUrl) return;
    const isPng = report.photoDataUrl.startsWith('data:image/png');
    const ext = isPng ? 'png' : 'jpg';
    const link = document.createElement('a');
    link.href = report.photoDataUrl;
    link.download = `Server-SaksiLokasi-${report.reportId}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-[#F3F4F6] text-gray-900">
      {/* Top Server / Admin Header */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800">
        <div className="mx-auto max-w-5xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C8102E] text-white shadow">
              <Server className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight leading-none">
                  Dashboard Server Penerima
                </h1>
                <span className="inline-flex items-center rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-mono font-semibold text-emerald-300">
                  Admin Server
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-1">
                Pusat Penerimaan & Verifikasi Forensik Laporan Lapangan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onRefreshData && (
              <button
                type="button"
                disabled={loadingReports}
                onClick={onRefreshData}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition active:scale-95 disabled:opacity-60"
                title="Muat ulang data laporan masuk dari Supabase"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-emerald-400 shrink-0 ${
                    loadingReports ? 'animate-spin' : ''
                  }`}
                />
                <span className="hidden sm:inline">
                  {loadingReports ? 'Memuat...' : 'Muat Ulang'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenChunkLogs}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition active:scale-95"
              title="Lihat Log Transmisi Chunk & Backend Lokal"
            >
              <Activity className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              <span className="hidden sm:inline">Log Transmisi</span>
            </button>

            {onBackToReporter && (
              <button
                type="button"
                onClick={onBackToReporter}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 px-3.5 py-2 text-xs font-bold shadow-sm transition active:scale-95"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
                <span>Layar Pelapor (HP)</span>
              </button>
            )}

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#C8102E] hover:bg-[#A00D25] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition active:scale-95"
                title="Kunci & Keluar dari Dashboard Server"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span>Keluar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 space-y-5">
        {/* Storage Separation & Sender -> Receiver Flow Indicator */}
        <section className="rounded-2xl bg-white border border-gray-200/90 p-3.5 sm:p-4 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-gray-100 border border-gray-200 px-2.5 py-1.5 text-gray-700">
                <Smartphone className="h-3.5 w-3.5 text-gray-500 shrink-0" />
                <span>
                  Pengirim (HP): <code className="font-mono text-[11px] font-semibold">draf_pelapor</code> &{' '}
                  <code className="font-mono text-[11px] font-semibold">riwayat</code>
                </span>
              </div>
              <ArrowRight className="h-4 w-4 text-[#C8102E] shrink-0 hidden sm:inline" />
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-emerald-900 font-semibold">
                <Database className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>
                  Supabase Cloud: <code className="font-mono text-[11px]">laporan_saksi</code>
                </span>
                {realtimeConnected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                    Realtime
                  </span>
                )}
              </div>
            </div>
            {supabaseError ? (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 leading-snug">
                Catatan Supabase: {supabaseError} (menampilkan cache lokal sementara)
              </p>
            ) : (
              <p className="text-[11px] text-gray-500 leading-snug">
                Data diambil langsung secara real-time dari tabel <strong className="text-gray-800">laporan_saksi</strong> di Supabase.
              </p>
            )}
          </div>
        </section>

        {/* 1. Ringkasan Statistik */}
        <section aria-label="Ringkasan Statistik Server" className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* Total Laporan Masuk */}
          <div className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-500">Total Laporan Masuk</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C8102E]">
                <Database className="h-4 w-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-gray-900">{stats.totalReports}</span>
              <span className="text-xs font-medium text-gray-500">laporan diterima</span>
            </div>
            <p className="text-[11px] text-gray-500">
              Dari <strong className="text-gray-800">{stats.uniqueReporters}</strong> ID pelapor • Payload{' '}
              <strong className="text-gray-800">{formatBytes(stats.totalCompressedBytes)}</strong>
            </p>
          </div>

          {/* Total Ukuran Data Terhemat */}
          <div className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-500">Total Ukuran Data Terhemat</span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <HardDriveDownload className="h-4 w-4" />
              </div>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-emerald-700">
                {formatBytes(stats.totalSavedBytes)}
              </span>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                -{stats.avgSavedPercent.toFixed(1)}%
              </span>
            </div>
            <p className="text-[11px] text-gray-500">
              Asli {formatBytes(stats.totalOriginalBytes)} → Terkompresi{' '}
              <strong className="text-gray-800">{formatBytes(stats.totalCompressedBytes)}</strong>
            </p>
          </div>

          {/* Status Integritas */}
          <div className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-500">Status Integritas</span>
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                  stats.failedCount > 0
                    ? 'bg-red-50 text-[#C8102E]'
                    : stats.totalReports > 0 && stats.verifiedCount === stats.totalReports
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {stats.failedCount > 0 ? (
                  <ShieldAlert className="h-4 w-4" />
                ) : stats.totalReports > 0 && stats.verifiedCount === stats.totalReports ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <ShieldQuestion className="h-4 w-4" />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xl font-extrabold text-gray-900">
                {stats.verifiedCount}/{stats.totalReports}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${
                  stats.totalReports === 0
                    ? 'bg-gray-100 text-gray-600 border-gray-200'
                    : stats.failedCount > 0
                    ? 'bg-red-50 text-[#C8102E] border-red-200'
                    : stats.verifiedCount === stats.totalReports
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {stats.totalReports === 0
                  ? 'Belum Ada Data'
                  : stats.failedCount > 0
                  ? `${stats.failedCount} Gagal Integritas`
                  : stats.verifiedCount === stats.totalReports
                  ? 'Asli & Terverifikasi'
                  : `${stats.unverifiedCount} Menunggu Verifikasi`}
              </span>
            </div>
            <p className="text-[11px] text-gray-500">
              Audit ulang SHA-256 & tanda tangan ECDSA P-256
            </p>
          </div>
        </section>

        {/* Action Toolbar: Search, View Toggle, Verify All, Export JSON/CSV, Clear Server */}
        <section className="rounded-2xl bg-white p-3.5 sm:p-4 shadow-sm border border-gray-200/80 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search & View Mode */}
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari ID Laporan, ID Pelapor, atau Hash SHA-256..."
                  className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-[#F3F4F6] pl-9 pr-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 focus:bg-white focus:border-[#C8102E] focus:outline-none transition"
                />
              </div>

              <div className="inline-flex rounded-xl bg-[#F3F4F6] p-1 border border-gray-200">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    viewMode === 'cards'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Kartu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    viewMode === 'table'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <TableIcon className="h-3.5 w-3.5" />
                  <span>Tabel</span>
                </button>
              </div>
            </div>

            {/* Bulk Actions: Verify All + Export JSON/CSV + Clear */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={serverReports.length === 0 || verifyingAll}
                onClick={handleVerifyAll}
                className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold shadow-sm active:scale-95 transition disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {verifyingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>Verifikasi Semua</span>
              </button>

              {/* Tombol Ekspor Semua Data (JSON/CSV) */}
              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  disabled={serverReports.length === 0}
                  onClick={() => setExportMenuOpen((o) => !o)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#C8102E] hover:bg-[#A00D25] text-white px-3.5 py-2 text-xs font-bold shadow-sm active:scale-95 transition disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" />
                  <span>Ekspor Semua Data (JSON/CSV)</span>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                </button>

                {exportMenuOpen && serverReports.length > 0 && (
                  <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white border border-gray-200 shadow-xl py-1.5 z-20">
                    <button
                      type="button"
                      onClick={() => {
                        exportServerReportsAsJson(serverReports);
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-gray-800 hover:bg-gray-50 transition"
                    >
                      <FileJson className="h-4 w-4 text-[#C8102E] shrink-0" />
                      <div>
                        <span className="block">Unduh Format JSON</span>
                        <span className="text-[10px] font-normal text-gray-500">
                          Data lengkap + metadata bukti
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportServerReportsAsCsv(serverReports);
                        setExportMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-gray-800 hover:bg-gray-50 transition border-t border-gray-100"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="block">Unduh Format CSV</span>
                        <span className="text-[10px] font-normal text-gray-500">
                          Siap buka di Excel / Sheets
                        </span>
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {reports.length > 0 && (
                <div>
                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#C8102E] border border-red-200 px-3 py-2 text-xs font-semibold active:scale-95 transition"
                      title="Hapus hanya data di Server Penerima"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Kosongkan</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmClear(false);
                          onClearServerReports();
                        }}
                        className="min-h-[42px] rounded-xl bg-[#C8102E] px-3 py-2 text-xs font-bold text-white hover:bg-[#A00D25]"
                      >
                        Ya, Hapus Server
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[42px] rounded-xl bg-gray-100 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 2. Daftar Laporan Diterima Server */}
        {serverReports.length === 0 ? (
          <section className="rounded-2xl bg-white p-8 shadow-sm border border-gray-200/80 text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Server className="h-7 w-7" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-sm font-bold text-gray-900">
                {searchQuery
                  ? 'Tidak Ada Laporan yang Cocok dengan Pencarian'
                  : 'Belum Ada Laporan Diterima Server'}
              </h2>
              <p className="text-xs text-gray-500 leading-relaxed">
                {searchQuery
                  ? 'Coba kata kunci ID Laporan, ID Pelapor, atau Hash SHA-256 yang berbeda.'
                  : 'Laporan dari pelapor yang masih berupa draf lokal tidak ditampilkan di sini. Kirim laporan melalui layar pelapor hingga 100% selesai untuk masuk ke Server Penerima.'}
              </p>
            </div>
            {!searchQuery && onBackToReporter ? (
              <button
                type="button"
                onClick={onBackToReporter}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#C8102E] px-5 py-2.5 text-xs font-bold text-white shadow hover:bg-[#A00D25] active:scale-95 transition"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Ke Layar Pelapor (Buat & Kirim Laporan)</span>
              </button>
            ) : !searchQuery && onRefreshData ? (
              <button
                type="button"
                onClick={onRefreshData}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow hover:bg-slate-800 active:scale-95 transition"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Muat Ulang Data Server</span>
              </button>
            ) : null}
          </section>
        ) : viewMode === 'cards' ? (
          <section aria-label="Daftar Laporan Diterima Server" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {serverReports.map((rep) => {
              const lat = Number(rep.gps?.lat ?? 0);
              const lng = Number(rep.gps?.lng ?? 0);
              const mapsUrl = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
              const isVerifying = Boolean(verifyingIds[rep.reportId]);
              const integrity = rep.integrityCheck;
              const receivedDisplay =
                rep.receivedAtDisplay ||
                (rep.receivedAt ? formatTimestampWIB(new Date(rep.receivedAt)) : rep.timestampDisplay);
              const savedBytes =
                rep.compression?.savedBytes ??
                Math.max(
                  0,
                  (rep.compression?.originalSize || 0) - (rep.compression?.compressedSize || 0)
                );

              return (
                <article
                  key={rep.reportId}
                  className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/90 flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-3">
                    {/* Card Header: ID Laporan, Status Server, ID Pelapor */}
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-gray-100">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-extrabold font-mono text-gray-900">
                            {rep.reportId}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            <span>{rep.serverStatus || 'Terkirim/Diterima Server'}</span>
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-gray-500 break-all">
                          Resi: {rep.receiptToken || 'ACK-LOCAL-OK'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-mono font-bold text-slate-800 shrink-0">
                        <UserCheck className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
                        <span>{rep.reporterId}</span>
                      </div>
                    </div>

                    {/* Watermarked Photo Preview */}
                    {rep.photoDataUrl ? (
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setLightboxReport(rep)}
                          className="w-full overflow-hidden rounded-xl border border-gray-200 bg-slate-950 block focus:outline-none focus:ring-2 focus:ring-[#C8102E]"
                          title="Klik untuk perbesar foto ber-watermark"
                        >
                          <img
                            src={rep.photoDataUrl}
                            alt={`Bukti foto ber-watermark ${rep.reportId}`}
                            className="w-full h-52 object-contain"
                          />
                        </button>
                        {rep.mediaType === 'video' && (
                          <p className="text-[11px] text-gray-500">
                            *Thumbnail ber-watermark dari kiriman video ({rep.mediaFileName}).
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-gray-100 border border-gray-200 p-4 text-center text-xs text-gray-500">
                        Pratinjau foto tidak tersedia.
                      </div>
                    )}

                    {/* Waktu Diterima & Koordinat GPS (+ Google Maps) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-[#F3F4F6] p-2.5 border border-gray-200/70 flex items-start gap-2">
                        <Clock className="h-4 w-4 text-[#C8102E] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                            Waktu Diterima
                          </span>
                          <span className="font-mono font-bold text-gray-900 break-words">
                            {receivedDisplay} WIB
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#F3F4F6] p-2.5 border border-gray-200/70 flex items-center justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <MapPin className="h-4 w-4 text-[#C8102E] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                              Koordinat GPS (±{Math.round(rep.gps?.accuracy || 10)}m)
                            </span>
                            <span className="font-mono font-bold text-gray-900 text-[11px] break-all">
                              {lat.toFixed(6)}, {lng.toFixed(6)}
                            </span>
                          </div>
                        </div>
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] shrink-0 inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-gray-800 border border-gray-200 hover:bg-gray-50 shadow-sm"
                          title="Buka koordinat di Google Maps"
                        >
                          <span>Maps</span>
                          <ExternalLink className="h-3 w-3 text-[#C8102E]" />
                        </a>
                      </div>
                    </div>

                    {/* Notes */}
                    {rep.notes && (
                      <div className="rounded-xl bg-[#F3F4F6] p-2.5 border border-gray-200/70 flex items-start gap-2">
                        <FileText className="h-4 w-4 text-[#C8102E] shrink-0 mt-0.5" />
                        <p className="text-xs text-gray-800 leading-relaxed break-words">{rep.notes}</p>
                      </div>
                    )}

                    {/* Pemutar Rekaman Suara */}
                    <div className="rounded-xl bg-[#FDF2F4] p-2.5 border border-[#C8102E]/20 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-gray-900">
                        <span className="inline-flex items-center gap-1.5">
                          <Mic className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
                          <span>Rekaman Suara Pelapor</span>
                        </span>
                        {rep.audioDataUrl && (
                          <span className="font-mono text-[11px] text-gray-600">
                            {formatDuration(rep.audioDuration)}
                          </span>
                        )}
                      </div>
                      {rep.audioDataUrl ? (
                        <audio
                          controls
                          preload="metadata"
                          src={rep.audioDataUrl}
                          className="w-full h-9"
                        />
                      ) : (
                        <p className="text-[11px] text-gray-500">
                          Laporan ini tidak menyertakan rekaman suara.
                        </p>
                      )}
                    </div>

                    {/* Hash SHA-256 + Compression stats */}
                    <div className="rounded-xl bg-slate-50 p-2.5 border border-gray-200/80 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-gray-700">
                          <Fingerprint className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
                          <span>Kode Hash SHA-256</span>
                        </span>
                        <div className="flex items-center gap-2">
                          {rep.compression && (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              Hemat {formatBytes(savedBytes)} ({Number(rep.compression.savedPercent || 0).toFixed(1)}%)
                            </span>
                          )}
                          {rep.security?.sha256Hex && (
                            <button
                              type="button"
                              onClick={() => handleCopyHash(rep.reportId, rep.security.sha256Hex)}
                              className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[10px] font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50"
                            >
                              {copiedHashId === rep.reportId ? (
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
                          )}
                        </div>
                      </div>
                      <p className="font-mono text-[10px] text-gray-700 bg-white rounded-lg px-2.5 py-1.5 border border-gray-200/70 break-all leading-relaxed">
                        {rep.security?.sha256Hex || 'Hash SHA-256 tidak tersedia'}
                      </p>
                    </div>

                    {/* Integrity Verification Status Badge & Details */}
                    {integrity && (
                      <div
                        className={`rounded-xl p-3 border space-y-1.5 ${
                          integrity.verified
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-red-50 border-red-300 text-red-900'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                              integrity.verified
                                ? 'bg-emerald-600 text-white'
                                : 'bg-[#C8102E] text-white'
                            }`}
                          >
                            {integrity.verified ? (
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>
                              {integrity.verified
                                ? 'Asli & Terverifikasi'
                                : 'Integritas Gagal / Data Berubah'}
                            </span>
                          </span>
                          <span className="text-[10px] font-mono opacity-80">
                            Dicek: {formatTimestampWIB(new Date(integrity.verifiedAt))} WIB
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span
                            className={`rounded-md px-2 py-0.5 font-semibold border ${
                              integrity.hashMatch
                                ? 'bg-white/80 text-emerald-800 border-emerald-200'
                                : 'bg-white/80 text-red-800 border-red-200'
                            }`}
                          >
                            SHA-256: {integrity.hashMatch ? 'Cocok' : 'Tidak Cocok'}
                          </span>
                          {integrity.ecdsaValid !== null && integrity.ecdsaValid !== undefined && (
                            <span
                              className={`rounded-md px-2 py-0.5 font-semibold border ${
                                integrity.ecdsaValid
                                  ? 'bg-white/80 text-emerald-800 border-emerald-200'
                                  : 'bg-white/80 text-red-800 border-red-200'
                              }`}
                            >
                              ECDSA P-256: {integrity.ecdsaValid ? 'Valid' : 'Tidak Valid'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] opacity-90 leading-snug">
                          {integrity.hashReason} {integrity.ecdsaReason}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* 3. Tombol Verifikasi Integritas Bukti & Aksi Kartu */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-gray-100">
                    <button
                      type="button"
                      disabled={isVerifying}
                      onClick={() => handleVerifyOne(rep)}
                      className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm active:scale-[0.98] transition disabled:opacity-60 ${
                        integrity?.verified
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                          <span>Memeriksa SHA-256 & ECDSA...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4 shrink-0" />
                          <span>
                            {integrity ? 'Verifikasi Ulang Integritas Bukti' : 'Verifikasi Integritas Bukti'}
                          </span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!rep.photoDataUrl}
                      onClick={() => handleDownloadPhoto(rep)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-xs font-semibold text-gray-800 border border-gray-300 hover:bg-gray-50 active:scale-[0.98] transition disabled:opacity-45"
                      title="Unduh Foto Ber-Watermark"
                    >
                      <Download className="h-4 w-4 text-[#C8102E] shrink-0" />
                      <span>Foto</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteServerReport(rep.reportId)}
                      className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-red-50 px-3 py-2.5 text-xs font-semibold text-[#C8102E] border border-red-200 hover:bg-red-100 active:scale-[0.98] transition"
                      title="Hapus laporan dari Server Penerima"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          /* Table View */
          <section
            aria-label="Tabel Laporan Diterima Server"
            className="rounded-2xl bg-white shadow-sm border border-gray-200/90 overflow-hidden"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                    <th className="px-3.5 py-3 font-bold">Laporan & Pelapor</th>
                    <th className="px-3.5 py-3 font-bold">Waktu & GPS</th>
                    <th className="px-3.5 py-3 font-bold">Media & Audio</th>
                    <th className="px-3.5 py-3 font-bold">Hash SHA-256</th>
                    <th className="px-3.5 py-3 font-bold text-right">Integritas Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {serverReports.map((rep) => {
                    const lat = Number(rep.gps?.lat ?? 0);
                    const lng = Number(rep.gps?.lng ?? 0);
                    const mapsUrl = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
                    const isVerifying = Boolean(verifyingIds[rep.reportId]);
                    const integrity = rep.integrityCheck;
                    const receivedDisplay =
                      rep.receivedAtDisplay ||
                      (rep.receivedAt
                        ? formatTimestampWIB(new Date(rep.receivedAt))
                        : rep.timestampDisplay);

                    return (
                      <tr key={rep.reportId} className="hover:bg-gray-50/70 align-top">
                        <td className="px-3.5 py-3 space-y-1 min-w-[160px]">
                          <p className="font-mono font-bold text-gray-900">{rep.reportId}</p>
                          <p className="font-mono text-[11px] text-gray-600">Pelapor: {rep.reporterId}</p>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Diterima Server</span>
                          </span>
                        </td>

                        <td className="px-3.5 py-3 space-y-1.5 min-w-[175px]">
                          <p className="font-mono text-[11px] font-semibold text-gray-900">
                            {receivedDisplay} WIB
                          </p>
                          <p className="font-mono text-[11px] text-gray-600">
                            {lat.toFixed(6)}, {lng.toFixed(6)}
                          </p>
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50"
                          >
                            <span>Google Maps</span>
                            <ExternalLink className="h-3 w-3 text-[#C8102E]" />
                          </a>
                        </td>

                        <td className="px-3.5 py-3 space-y-2 min-w-[200px]">
                          {rep.photoDataUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxReport(rep)}
                              className="block w-28 h-16 overflow-hidden rounded-lg border border-gray-200 bg-slate-950"
                            >
                              <img
                                src={rep.photoDataUrl}
                                alt={`Foto ${rep.reportId}`}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          )}
                          {rep.audioDataUrl ? (
                            <audio controls src={rep.audioDataUrl} className="w-48 h-8" />
                          ) : (
                            <span className="text-[11px] text-gray-400 block">Tanpa audio</span>
                          )}
                        </td>

                        <td className="px-3.5 py-3 max-w-[210px]">
                          <p className="font-mono text-[10px] text-gray-700 break-all bg-[#F3F4F6] p-2 rounded-lg border border-gray-200/70">
                            {rep.security?.sha256Hex || '-'}
                          </p>
                        </td>

                        <td className="px-3.5 py-3 text-right space-y-2 min-w-[190px]">
                          {integrity && (
                            <div>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                  integrity.verified
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-[#C8102E] text-white'
                                }`}
                              >
                                {integrity.verified ? (
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                ) : (
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {integrity.verified ? 'Asli & Terverifikasi' : 'Integritas Gagal'}
                                </span>
                              </span>
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={isVerifying}
                            onClick={() => handleVerifyOne(rep)}
                            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
                          >
                            {isVerifying ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <ShieldCheck className="h-3.5 w-3.5" />
                            )}
                            <span>Verifikasi Integritas Bukti</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* Lightbox Modal untuk Foto Ber-Watermark */}
      {lightboxReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3"
          onClick={() => setLightboxReport(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-slate-950 overflow-hidden border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 text-white border-b border-white/10">
              <div>
                <span className="text-xs font-mono font-bold block">{lightboxReport.reportId}</span>
                <span className="text-[11px] text-slate-400">
                  Pelapor: {lightboxReport.reporterId}
                </span>
              </div>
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
              className="w-full max-h-[72vh] object-contain bg-black"
            />
            <div className="p-3 bg-slate-900 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-slate-300 truncate">
                SHA-256: {lightboxReport.security?.sha256Hex?.slice(0, 20)}...
              </span>
              <button
                type="button"
                onClick={() => handleDownloadPhoto(lightboxReport)}
                className="min-h-[42px] shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8102E] px-4 py-2 text-xs font-bold text-white hover:bg-[#A00D25]"
              >
                <Download className="h-4 w-4" />
                <span>Unduh Bukti Foto</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
