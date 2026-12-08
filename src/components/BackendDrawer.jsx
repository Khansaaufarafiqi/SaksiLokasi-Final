import React, { useEffect, useState } from 'react';
import { X, Server, Trash2, RefreshCw, CheckCircle2, Shield, Database } from 'lucide-react';
import { clearLocalBackendStore, fetchLocalBackendSnapshot } from '../utils/localBackend';
import { formatBytes } from '../utils/format';

export default function BackendDrawer({ isOpen, onClose, onStoreUpdated }) {
  const [snapshot, setSnapshot] = useState({ mode: 'indexeddb', reports: [], logs: [] });
  const [loading, setLoading] = useState(false);

  const loadSnapshot = async () => {
    setLoading(true);
    try {
      const data = await fetchLocalBackendSnapshot();
      setSnapshot(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadSnapshot();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleClear = async () => {
    await clearLocalBackendStore();
    await loadSnapshot();
    if (onStoreUpdated) onStoreUpdated(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#C8102E] px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Server className="h-5 w-5" />
            <div>
              <h2 className="text-sm font-bold">Simulasi Backend Lokal</h2>
              <p className="text-[11px] text-white/85">
                Mode: {snapshot.mode === 'http' ? 'Local HTTP API (/api/*)' : 'Browser IndexedDB Simulator'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={loadSnapshot}
              className="rounded-lg p-1.5 hover:bg-white/20 transition"
              title="Muat ulang"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="rounded-lg p-1.5 hover:bg-white/20 transition"
              title="Hapus semua log simulasi"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 hover:bg-white/20 transition"
              title="Tutup"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F3F4F6]">
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-[#C8102E]" />
                Laporan Diterima ({snapshot.reports.length})
              </h3>
            </div>

            {snapshot.reports.length === 0 ? (
              <div className="rounded-xl bg-white p-4 text-center text-xs text-gray-500 border border-gray-200">
                Belum ada paket laporan yang masuk ke backend lokal.
              </div>
            ) : (
              <div className="space-y-2">
                {snapshot.reports.map((rep) => (
                  <div
                    key={rep.reportId}
                    className="rounded-xl bg-white p-3 border border-gray-200 shadow-sm space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-gray-900 font-mono">{rep.reportId}</p>
                        <p className="text-[11px] text-gray-500">Pelapor: {rep.reporterId}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          rep.status === 'verified_complete'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {rep.status === 'verified_complete' ? 'Terverifikasi' : 'Parsial / Resumable'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <div className="rounded-lg bg-gray-50 p-1.5 border border-gray-100">
                        <span className="text-gray-400 block text-[10px]">P1 Teks/Audio</span>
                        <span className="font-semibold text-gray-800">
                          {rep.stage1Received ? `OK (${formatBytes(rep.audioBytes)})` : 'Belum'}
                        </span>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-1.5 border border-gray-100">
                        <span className="text-gray-400 block text-[10px]">P2 Thumbnail</span>
                        <span className="font-semibold text-gray-800">
                          {rep.stage2Received ? formatBytes(rep.thumbnailBytes) : 'Belum'}
                        </span>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-1.5 border border-gray-100">
                        <span className="text-gray-400 block text-[10px]">P3 Chunk 256KB</span>
                        <span className="font-semibold text-gray-800">
                          {rep.receivedChunks}/{rep.totalChunks}
                        </span>
                      </div>
                    </div>

                    {rep.sha256Hex && (
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-gray-500 pt-1 border-t border-gray-100">
                        <span className="font-mono break-all">
                          SHA256: {rep.sha256Hex.slice(0, 14)}...{rep.sha256Hex.slice(-8)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold shrink-0">
                          <Shield className="h-3 w-3" />
                          {rep.ecdsaVerified ? 'ECDSA Valid' : 'ECDSA Pending'}
                        </span>
                      </div>
                    )}
                    {rep.receiptToken && (
                      <div className="text-[11px] font-mono bg-emerald-50 text-emerald-800 px-2 py-1 rounded-md">
                        Resi Server: {rep.receiptToken}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600">
              Log Aktivitas Server Lokal
            </h3>
            {snapshot.logs.length === 0 ? (
              <div className="rounded-xl bg-white p-3 text-center text-xs text-gray-500 border border-gray-200">
                Log masih kosong.
              </div>
            ) : (
              <div className="rounded-xl bg-slate-900 text-slate-100 p-3 font-mono text-[11px] space-y-1.5 max-h-56 overflow-y-auto">
                {snapshot.logs.map((log) => (
                  <div key={log.id} className="leading-relaxed border-b border-slate-800 pb-1 last:border-none">
                    <span className="text-slate-400">
                      [{new Date(log.timestamp).toLocaleTimeString('id-ID')}]
                    </span>{' '}
                    <span className="text-rose-400 font-semibold">{log.stage}</span>{' '}
                    <span className="text-slate-200">{log.message}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
