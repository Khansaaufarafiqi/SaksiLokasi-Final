/**
 * Penyimpanan Draf Lokal Pelapor di localStorage (sisi Pengirim / HP).
 * Terpisah secara eksplisit dari penyimpanan Data Diterima Server.
 */

export const REPORTER_DRAFT_STORAGE_KEY = 'saksilokasi_draft_pelapor_v1';

export function saveReporterDraftMetadata(draft) {
  if (!draft || typeof window === 'undefined') return;
  try {
    const snapshot = {
      reportId: draft.reportId,
      reporterId: draft.reporterId,
      notes: draft.notes || '',
      gps: draft.gps || null,
      mediaType: draft.mediaType || null,
      mediaFileName: draft.mediaFileName || '',
      hasMedia: Boolean(draft.watermarkedBlob),
      audioDuration: draft.audioDuration || 0,
      hasAudio: Boolean(draft.audioBlob),
      invisibleWatermarkActive: Boolean(draft.invisibleWatermarkActive),
      draftStatus: draft.securityBundle
        ? 'siap_kirim'
        : draft.watermarkedBlob
        ? 'media_siap'
        : 'draf_aktif',
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(REPORTER_DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors for lightweight draft metadata
  }
}

export function loadReporterDraftMetadata() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(REPORTER_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearReporterDraftMetadata() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(REPORTER_DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}
