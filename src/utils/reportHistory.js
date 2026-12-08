/**
 * Penyimpanan Riwayat Laporan di localStorage (foto ber-watermark, audio, koordinat, waktu).
 */

const HISTORY_STORAGE_KEY = 'saksilokasi_riwayat_v1';

export function blobToDataUrl(blob) {
  if (!blob) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => reject(reader.error || new Error('Gagal membaca blob ke Data URL'));
    reader.readAsDataURL(blob);
  });
}

export function loadReportHistory() {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeHistoryArray(items) {
  window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items));
}

/**
 * Menyimpan laporan terkirim ke localStorage secara aman (upsert berdasarkan reportId).
 * Jika kuota penuh, mencoba memangkas audio lama atau laporan paling lama agar laporan terbaru tetap tersimpan.
 */
export function saveReportToHistory(entry) {
  const existing = loadReportHistory().filter((item) => item.reportId !== entry.reportId);
  const nextList = [entry, ...existing];

  try {
    writeHistoryArray(nextList);
    return { ok: true, count: nextList.length };
  } catch (err) {
    // Jika QuotaExceededError, coba hapus laporan terlama hingga muat
    const trimmed = [...nextList];
    while (trimmed.length > 1) {
      trimmed.pop();
      try {
        writeHistoryArray(trimmed);
        return { ok: true, count: trimmed.length, trimmedOldest: true };
      } catch {
        // continue trimming
      }
    }

    // Jika laporan tunggal masih terlalu besar (mis. audio sangat panjang), coba simpan tanpa audio
    if (entry.audioDataUrl) {
      try {
        const withoutAudio = { ...entry, audioDataUrl: null, audioOmittedDueToQuota: true };
        writeHistoryArray([withoutAudio]);
        return { ok: true, count: 1, audioOmitted: true };
      } catch {
        // fall through
      }
    }

    return { ok: false, error: err?.message || 'Penyimpanan localStorage penuh.' };
  }
}

export function deleteReportFromHistory(reportId) {
  const next = loadReportHistory().filter((item) => item.reportId !== reportId);
  try {
    writeHistoryArray(next);
  } catch {
    // ignore
  }
  return next;
}

export function clearReportHistory() {
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
  return [];
}
