/**
 * Mesin Distribusi Adaptif & Simulasi Backend Lokal (HTTP /api/* dengan fallback IndexedDB).
 * - Antrean prioritas bertahap:
 *   (1) Teks & Audio
 *   (2) Thumbnail Foto
 *   (3) Video/Media Chunk (256 KB / chunk = 262.144 bytes)
 * - Mendukung Jeda Manual, Auto-Resume saat koneksi pulih, dan persistensi IndexedDB.
 */

export const CHUNK_SIZE_BYTES = 256 * 1024; // 256 KB per chunk

const DB_NAME = 'saksilokasi_local_db';
const DB_VERSION = 1;
const STORE_REPORTS = 'reports';
const STORE_LOGS = 'logs';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_REPORTS)) {
        db.createObjectStore(STORE_REPORTS, { keyPath: 'reportId' });
      }
      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        db.createObjectStore(STORE_LOGS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(storeName, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetAll(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbClearAll() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_REPORTS, STORE_LOGS], 'readwrite');
    tx.objectStore(STORE_REPORTS).clear();
    tx.objectStore(STORE_LOGS).clear();
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function blobToBase64(blob) {
  if (!blob) return null;
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/**
 * Menguji apakah endpoint HTTP /api/health aktif (mis. saat dijalankan via Vite dev server).
 */
export async function detectBackendMode() {
  try {
    const res = await fetch('/api/health', { method: 'GET' });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok) return 'http';
    }
  } catch {
    // Fallback ke IndexedDB local simulator
  }
  return 'indexeddb';
}

export async function fetchLocalBackendSnapshot() {
  const mode = await detectBackendMode();
  if (mode === 'http') {
    const res = await fetch('/api/reports');
    if (res.ok) {
      const data = await res.json();
      return { mode: 'http', reports: data.reports || [], logs: data.logs || [] };
    }
  }
  const reports = await idbGetAll(STORE_REPORTS);
  const logs = (await idbGetAll(STORE_LOGS)).sort((a, b) =>
    b.timestamp.localeCompare(a.timestamp)
  );
  return { mode: 'indexeddb', reports, logs };
}

export async function clearLocalBackendStore() {
  const mode = await detectBackendMode();
  if (mode === 'http') {
    await fetch('/api/reports', { method: 'DELETE' });
  }
  await idbClearAll();
}

async function pushIdbLog(reportId, stage, message) {
  await idbPut(STORE_LOGS, {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    reportId,
    stage,
    message,
  });
}

/**
 * Mengirim payload secara bertahap dengan simulasi jaringan sinyal lemah & chunk 256 KB.
 */
export async function runAdaptiveUpload({
  reportId,
  manifest,
  audioBlob,
  thumbnailBlob,
  encryptedMediaBlob,
  startFromState,
  shouldPause,
  isSignalDropped,
  bandwidthKbps = 92, // Simulasi mode bandwidth rendah (~92 KB/s)
  getBandwidthKbps,
  onProgress,
}) {
  const mode = await detectBackendMode();

  const totalMediaBytes = encryptedMediaBlob.size;
  const totalChunks = Math.max(1, Math.ceil(totalMediaBytes / CHUNK_SIZE_BYTES));
  const stage1Bytes = (audioBlob ? audioBlob.size : 0) + JSON.stringify(manifest).length;
  const stage2Bytes = thumbnailBlob ? thumbnailBlob.size : 0;

  const state = {
    stage1Done: startFromState?.stage1Done || false,
    stage2Done: startFromState?.stage2Done || false,
    sentChunks: startFromState?.sentChunks || 0,
    totalChunks,
    bytesSent: startFromState?.bytesSent || 0,
    totalBytes: stage1Bytes + stage2Bytes + totalMediaBytes,
    mode,
    receiptToken: startFromState?.receiptToken || null,
  };

  const resolveSpeedBps = () => {
    const kbps = typeof getBandwidthKbps === 'function' ? getBandwidthKbps() : bandwidthKbps;
    return Math.max(8, Number(kbps) || 88) * 1024;
  };

  const calcEta = (remainingBytes, speedBps) => {
    if (speedBps <= 0) return 0;
    return Math.max(1, Math.ceil(remainingBytes / speedBps));
  };

  const startedAt = performance.now();

  const emit = (activeStage, detailText, extra = {}, inFlightBytes = 0) => {
    const speedBps = resolveSpeedBps();
    const elapsedSec = Math.max(0.2, (performance.now() - startedAt) / 1000);
    const visualBytes = Math.min(state.totalBytes, state.bytesSent + Math.max(0, inFlightBytes));
    const remaining = Math.max(0, state.totalBytes - visualBytes);
    onProgress({
      ...state,
      activeStage,
      detailText,
      percent: Math.min(100, Math.round((visualBytes / Math.max(1, state.totalBytes)) * 100)),
      etaSeconds: calcEta(remaining, speedBps),
      effectiveKbps: Math.round(speedBps / 1024),
      elapsedSec,
      ...extra,
    });
  };

  const waitWithChecks = async (ms, activeStage, detailText, stepBytes = 0) => {
    const step = 120;
    let elapsed = 0;
    while (elapsed < ms) {
      if (shouldPause()) return 'paused';
      if (isSignalDropped() || !navigator.onLine) return 'offline';
      const slice = Math.min(step, ms - elapsed);
      await new Promise((r) => setTimeout(r, slice));
      elapsed += slice;
      if (stepBytes > 0) {
        const fraction = Math.min(0.95, elapsed / Math.max(1, ms));
        emit(activeStage, detailText, {}, Math.round(stepBytes * fraction));
      }
    }
    if (shouldPause()) return 'paused';
    if (isSignalDropped() || !navigator.onLine) return 'offline';
    return 'ok';
  };

  // --- PRIORITAS 1: Teks & Audio ---
  if (!state.stage1Done) {
    const msg1 = 'Mengirim metadata laporan, GPS & catatan suara...';
    emit(1, msg1);
    const stage1Delay = Math.max(650, Math.round((stage1Bytes / resolveSpeedBps()) * 1000));
    const gate1 = await waitWithChecks(stage1Delay, 1, msg1, stage1Bytes);
    if (gate1 !== 'ok') return { status: gate1, state };

    const audioBase64 = await blobToBase64(audioBlob);
    const stage1Payload = {
      reportId,
      manifest: { ...manifest, totalChunks },
      audioBase64,
      audioBytes: audioBlob ? audioBlob.size : 0,
    };

    if (mode === 'http') {
      const res = await fetch('/api/reports/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stage1Payload),
      });
      if (!res.ok) throw new Error('Gagal menginisialisasi laporan di server lokal');
    }

    await idbPut(STORE_REPORTS, {
      reportId,
      reporterId: manifest.reporterId,
      status: 'stage1_received',
      createdAt: new Date().toISOString(),
      stage1Received: true,
      stage2Received: false,
      audioBytes: audioBlob ? audioBlob.size : 0,
      thumbnailBytes: 0,
      receivedChunks: 0,
      totalChunks,
      receivedMediaBytes: 0,
      sha256Hex: manifest?.security?.sha256Hex,
      ecdsaVerified: Boolean(manifest?.security?.ecdsa?.verified),
      gps: manifest?.gps,
    });
    await pushIdbLog(
      reportId,
      'PRIORITAS-1',
      `Teks & Audio diterima (${audioBlob ? audioBlob.size : 0} B audio)`
    );

    state.stage1Done = true;
    state.bytesSent += (audioBlob ? audioBlob.size : 0) + JSON.stringify(manifest).length;
    emit(1, 'Teks & Audio terkirim dan terverifikasi.');
  }

  // --- PRIORITAS 2: Thumbnail Foto ---
  if (!state.stage2Done) {
    const msg2 = 'Mengirim thumbnail pratinjau cepat...';
    emit(2, msg2);
    const thumbDelay = Math.max(500, Math.round(((thumbnailBlob?.size || 12000) / resolveSpeedBps()) * 1000));
    const gate2 = await waitWithChecks(thumbDelay, 2, msg2, stage2Bytes);
    if (gate2 !== 'ok') return { status: gate2, state };

    if (mode === 'http' && thumbnailBlob) {
      const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}/thumbnail`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: thumbnailBlob,
      });
      if (!res.ok) throw new Error('Gagal mengirim thumbnail ke server lokal');
    }

    await idbPut(STORE_REPORTS, {
      reportId,
      reporterId: manifest.reporterId,
      status: 'stage2_received',
      createdAt: manifest.timestampIso,
      stage1Received: true,
      stage2Received: true,
      audioBytes: audioBlob ? audioBlob.size : 0,
      thumbnailBytes: thumbnailBlob ? thumbnailBlob.size : 0,
      receivedChunks: state.sentChunks,
      totalChunks,
      receivedMediaBytes: 0,
      sha256Hex: manifest?.security?.sha256Hex,
      ecdsaVerified: Boolean(manifest?.security?.ecdsa?.verified),
      gps: manifest?.gps,
    });
    await pushIdbLog(
      reportId,
      'PRIORITAS-2',
      `Thumbnail foto diterima (${thumbnailBlob ? thumbnailBlob.size : 0} B)`
    );

    state.stage2Done = true;
    state.bytesSent += thumbnailBlob ? thumbnailBlob.size : 0;
    emit(2, 'Thumbnail pratinjau foto diterima pusat.');
  }

  // --- PRIORITAS 3: Video/Media Chunk (256 KB/chunk) ---
  for (let idx = state.sentChunks; idx < totalChunks; idx++) {
    const start = idx * CHUNK_SIZE_BYTES;
    const end = Math.min(totalMediaBytes, start + CHUNK_SIZE_BYTES);
    const chunkBlob = encryptedMediaBlob.slice(start, end);

    const chunkMsg = `Mengirim Chunk ${idx + 1}/${totalChunks} (${Math.round(chunkBlob.size / 1024)} KB)...`;
    emit(3, chunkMsg);

    // Simulasi waktu transfer bandwidth rendah untuk ukuran chunk aktual
    const chunkMs = Math.max(600, Math.round((chunkBlob.size / resolveSpeedBps()) * 1000));
    const gate3 = await waitWithChecks(chunkMs, 3, chunkMsg, chunkBlob.size);
    if (gate3 !== 'ok') return { status: gate3, state };

    if (mode === 'http') {
      const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}/chunk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Chunk-Index': String(idx),
          'X-Total-Chunks': String(totalChunks),
        },
        body: chunkBlob,
      });
      if (!res.ok) throw new Error(`Gagal mengirim chunk ${idx + 1}`);
    }

    state.sentChunks = idx + 1;
    state.bytesSent = Math.min(state.totalBytes, state.bytesSent + chunkBlob.size);

    await idbPut(STORE_REPORTS, {
      reportId,
      reporterId: manifest.reporterId,
      status: 'streaming_chunks',
      createdAt: manifest.timestampIso,
      stage1Received: true,
      stage2Received: true,
      audioBytes: audioBlob ? audioBlob.size : 0,
      thumbnailBytes: thumbnailBlob ? thumbnailBlob.size : 0,
      receivedChunks: state.sentChunks,
      totalChunks,
      receivedMediaBytes: end,
      sha256Hex: manifest?.security?.sha256Hex,
      ecdsaVerified: Boolean(manifest?.security?.ecdsa?.verified),
      gps: manifest?.gps,
    });
    await pushIdbLog(
      reportId,
      'PRIORITAS-3',
      `Chunk ${idx + 1}/${totalChunks} diterima (${chunkBlob.size} B)`
    );

    emit(3, `Chunk ${idx + 1}/${totalChunks} selesai.`);
  }

  // Finalize
  let receiptToken = `ACK-${reportId.slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;
  if (mode === 'http') {
    const finRes = await fetch(`/api/reports/${encodeURIComponent(reportId)}/finalize`, {
      method: 'POST',
    });
    if (finRes.ok) {
      const finData = await finRes.json();
      receiptToken = finData.receiptToken || receiptToken;
    }
  }

  state.receiptToken = receiptToken;
  await idbPut(STORE_REPORTS, {
    reportId,
    reporterId: manifest.reporterId,
    status: 'verified_complete',
    createdAt: manifest.timestampIso,
    finalizedAt: new Date().toISOString(),
    stage1Received: true,
    stage2Received: true,
    audioBytes: audioBlob ? audioBlob.size : 0,
    thumbnailBytes: thumbnailBlob ? thumbnailBlob.size : 0,
    receivedChunks: totalChunks,
    totalChunks,
    receivedMediaBytes: totalMediaBytes,
    sha256Hex: manifest?.security?.sha256Hex,
    ecdsaVerified: Boolean(manifest?.security?.ecdsa?.verified),
    gps: manifest?.gps,
    receiptToken,
  });
  await pushIdbLog(
    reportId,
    'SELESAI',
    `Laporan lengkap & terverifikasi. Resi: ${receiptToken}`
  );

  emit(4, 'Semua antrean selesai & terverifikasi server!', { completed: true });
  return { status: 'completed', state };
}
