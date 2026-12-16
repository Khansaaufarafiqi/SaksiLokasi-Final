/**
 * Penyimpanan Data Diterima Server di localStorage (sisi Penerima / Server Pusat).
 * Terpisah dari draf lokal pelapor (saksilokasi_draft_pelapor_v1) dan riwayat HP pelapor (saksilokasi_riwayat_v1).
 */

export const SERVER_RECEIVED_STORAGE_KEY = 'saksilokasi_server_received_v1';

export function loadServerReceivedReports() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SERVER_RECEIVED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeServerReportsArray(items) {
  window.localStorage.setItem(SERVER_RECEIVED_STORAGE_KEY, JSON.stringify(items));
}

/**
 * Menyimpan laporan berstatus "Terkirim/Diterima Server" ke penyimpanan khusus Server Penerima.
 */
export function saveReportToServerStore(entry) {
  const existing = loadServerReceivedReports().filter((item) => item.reportId !== entry.reportId);
  const normalized = {
    ...entry,
    serverStatus: 'Terkirim/Diterima Server',
  };
  const nextList = [normalized, ...existing];

  try {
    writeServerReportsArray(nextList);
    return { ok: true, count: nextList.length };
  } catch (err) {
    const trimmed = [...nextList];
    while (trimmed.length > 1) {
      trimmed.pop();
      try {
        writeServerReportsArray(trimmed);
        return { ok: true, count: trimmed.length, trimmedOldest: true };
      } catch {
        // continue trimming oldest server items if storage quota exceeded
      }
    }

    if (normalized.audioDataUrl) {
      try {
        const withoutAudio = { ...normalized, audioDataUrl: null, audioOmittedDueToQuota: true };
        writeServerReportsArray([withoutAudio]);
        return { ok: true, count: 1, audioOmitted: true };
      } catch {
        // fall through
      }
    }

    return { ok: false, error: err?.message || 'Penyimpanan server localStorage penuh.' };
  }
}

export function updateServerReportIntegrity(reportId, integrityCheck) {
  const current = loadServerReceivedReports();
  const updated = current.map((item) =>
    item.reportId === reportId ? { ...item, integrityCheck } : item
  );
  try {
    writeServerReportsArray(updated);
  } catch {
    // ignore
  }
  return updated;
}

export function deleteServerReceivedReport(reportId) {
  const next = loadServerReceivedReports().filter((item) => item.reportId !== reportId);
  try {
    writeServerReportsArray(next);
  } catch {
    // ignore
  }
  return next;
}

export function clearServerReceivedReports() {
  try {
    window.localStorage.removeItem(SERVER_RECEIVED_STORAGE_KEY);
  } catch {
    // ignore
  }
  return [];
}

function triggerFileDownload(content, mimeType, filename) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatExportTimestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(
    d.getMinutes()
  )}${pad(d.getSeconds())}`;
}

export function exportServerReportsAsJson(reports) {
  const totalSavedBytes = reports.reduce(
    (sum, r) => sum + (Number(r.compression?.savedBytes) || 0),
    0
  );
  const payload = {
    exportedAt: new Date().toISOString(),
    source: 'SaksiLokasi — Dashboard Server Penerima',
    storageKey: SERVER_RECEIVED_STORAGE_KEY,
    totalReports: reports.length,
    totalSavedBytes,
    reports,
  };
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8',
    `saksilokasi-server-data-${formatExportTimestamp()}.json`
  );
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportServerReportsAsCsv(reports) {
  const headers = [
    'ID Laporan',
    'ID Pelapor',
    'Status Server',
    'Resi Server',
    'Waktu Diterima (WIB)',
    'Waktu Pengambilan (WIB)',
    'Latitude',
    'Longitude',
    'Akurasi GPS (m)',
    'Sumber GPS',
    'Google Maps URL',
    'Catatan',
    'Tipe Media',
    'Ukuran Asli (Bytes)',
    'Ukuran Terkompresi (Bytes)',
    'Ukuran Terhemat (Bytes)',
    'Hemat (%)',
    'Ada Foto Watermark',
    'Ada Rekaman Suara',
    'Durasi Audio (detik)',
    'Hash SHA-256',
    'ECDSA Signed',
    'Status Integritas',
    'Waktu Verifikasi',
  ];

  const rows = reports.map((r) => {
    const lat = Number(r.gps?.lat ?? 0);
    const lng = Number(r.gps?.lng ?? 0);
    const mapsUrl = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
    const integrityLabel = r.integrityCheck
      ? r.integrityCheck.verified
        ? 'Asli & Terverifikasi'
        : 'Integritas Gagal'
      : 'Belum Diverifikasi Ulang';

    return [
      r.reportId,
      r.reporterId,
      r.serverStatus || 'Terkirim/Diterima Server',
      r.receiptToken || '',
      r.receivedAtDisplay || r.timestampDisplay || '',
      r.timestampDisplay || '',
      lat.toFixed(6),
      lng.toFixed(6),
      Math.round(r.gps?.accuracy ?? 0),
      r.gps?.source || '',
      mapsUrl,
      r.notes || '',
      r.mediaType || 'image',
      r.compression?.originalSize ?? 0,
      r.compression?.compressedSize ?? 0,
      r.compression?.savedBytes ?? 0,
      Number(r.compression?.savedPercent ?? 0).toFixed(1),
      r.photoDataUrl ? 'Ya' : 'Tidak',
      r.audioDataUrl ? 'Ya' : 'Tidak',
      r.audioDuration ?? 0,
      r.security?.sha256Hex || '',
      r.security?.ecdsa?.verified ? 'Valid' : r.security?.ecdsaVerified ? 'Valid' : 'Tidak',
      integrityLabel,
      r.integrityCheck?.verifiedAt || '',
    ].map(escapeCsvCell);
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((row) => row.join(','))].join('\r\n');
  triggerFileDownload(
    csvContent,
    'text/csv;charset=utf-8',
    `saksilokasi-server-data-${formatExportTimestamp()}.csv`
  );
}
