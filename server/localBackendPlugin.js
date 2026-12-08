import crypto from 'node:crypto';

/**
 * In-memory local backend store for Vite dev server & standalone Node server.
 * Menerima antrean prioritas: (1) Teks & Audio, (2) Thumbnail Foto, (3) Video/Media Chunk (256 KB/chunk).
 */
export function createLocalBackendHandler() {
  const reports = new Map();
  const logs = [];

  const pushLog = (reportId, stage, message) => {
    logs.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      reportId,
      stage,
      message,
    });
    if (logs.length > 80) logs.pop();
  };

  const readBodyBuffer = (req) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });

  const sendJson = (res, status, data) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
    res.end(JSON.stringify(data));
  };

  return async function handleApiRequest(req, res, next) {
    const urlPath = (req.url || '').split('?')[0];
    if (!urlPath.startsWith('/api/')) {
      return next ? next() : false;
    }

    if (req.method === 'OPTIONS') {
      sendJson(res, 204, {});
      return true;
    }

    try {
      if (urlPath === '/api/health' && req.method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          mode: 'vite-node-local-backend',
          reportsCount: reports.size,
        });
        return true;
      }

      if (urlPath === '/api/reports' && req.method === 'GET') {
        const list = Array.from(reports.values()).map((r) => ({
          reportId: r.reportId,
          reporterId: r.reporterId,
          status: r.status,
          createdAt: r.createdAt,
          finalizedAt: r.finalizedAt || null,
          stage1Received: r.stage1Received,
          stage2Received: r.stage2Received,
          audioBytes: r.audioBytes || 0,
          thumbnailBytes: r.thumbnailBytes || 0,
          receivedChunks: r.chunks.size,
          totalChunks: r.totalChunks,
          receivedMediaBytes: r.receivedMediaBytes,
          sha256Hex: r.manifest?.security?.sha256Hex || null,
          ecdsaVerified: Boolean(r.manifest?.security?.ecdsa?.verified),
          gps: r.manifest?.gps || null,
          receiptToken: r.receiptToken || null,
        }));
        sendJson(res, 200, { reports: list, logs });
        return true;
      }

      if (urlPath === '/api/reports' && req.method === 'DELETE') {
        reports.clear();
        logs.length = 0;
        sendJson(res, 200, { cleared: true });
        return true;
      }

      // Stage 1: Teks & Audio
      if (urlPath === '/api/reports/init' && req.method === 'POST') {
        const raw = await readBodyBuffer(req);
        const payload = JSON.parse(raw.toString('utf8'));
        const { reportId, manifest, audioBase64, audioBytes } = payload;

        reports.set(reportId, {
          reportId,
          reporterId: manifest?.reporterId || 'USR-8842',
          manifest,
          audioBase64: audioBase64 || null,
          audioBytes: audioBytes || 0,
          thumbnailBytes: 0,
          totalChunks: manifest?.totalChunks || 0,
          chunks: new Map(),
          receivedMediaBytes: 0,
          stage1Received: true,
          stage2Received: false,
          status: 'stage1_received',
          createdAt: new Date().toISOString(),
        });

        pushLog(
          reportId,
          'PRIORITAS-1',
          `Teks & Audio diterima (${audioBytes || 0} B audio, GPS ${manifest?.gps?.lat?.toFixed?.(
            4
          )}, ${manifest?.gps?.lng?.toFixed?.(4)})`
        );

        sendJson(res, 200, { ok: true, reportId, stage: 1 });
        return true;
      }

      // Stage 2: Thumbnail Foto
      const thumbMatch = urlPath.match(/^\/api\/reports\/([^/]+)\/thumbnail$/);
      if (thumbMatch && req.method === 'POST') {
        const reportId = decodeURIComponent(thumbMatch[1]);
        const buf = await readBodyBuffer(req);
        const rec = reports.get(reportId);
        if (!rec) {
          sendJson(res, 404, { error: 'Report not initialized' });
          return true;
        }
        rec.thumbnailBytes = buf.length;
        rec.stage2Received = true;
        rec.status = 'stage2_received';

        pushLog(reportId, 'PRIORITAS-2', `Thumbnail foto diterima (${buf.length} B)`);
        sendJson(res, 200, { ok: true, reportId, stage: 2, bytes: buf.length });
        return true;
      }

      // Stage 3: Video/Media Chunk (256 KB/chunk)
      const chunkMatch = urlPath.match(/^\/api\/reports\/([^/]+)\/chunk$/);
      if (chunkMatch && req.method === 'POST') {
        const reportId = decodeURIComponent(chunkMatch[1]);
        const rec = reports.get(reportId);
        if (!rec) {
          sendJson(res, 404, { error: 'Report not initialized' });
          return true;
        }
        const chunkIndex = Number(req.headers['x-chunk-index'] || 0);
        const totalChunks = Number(req.headers['x-total-chunks'] || rec.totalChunks || 1);
        const buf = await readBodyBuffer(req);
        const chunkHash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);

        if (!rec.chunks.has(chunkIndex)) {
          rec.receivedMediaBytes += buf.length;
        }
        rec.totalChunks = totalChunks;
        rec.chunks.set(chunkIndex, { size: buf.length, hash: chunkHash });
        rec.status = 'streaming_chunks';

        pushLog(
          reportId,
          'PRIORITAS-3',
          `Chunk ${chunkIndex + 1}/${totalChunks} diterima (${buf.length} B, sha256:${chunkHash}...)`
        );

        sendJson(res, 200, {
          ok: true,
          chunkIndex,
          receivedChunks: rec.chunks.size,
          totalChunks,
          chunkHash,
        });
        return true;
      }

      // Finalize
      const finMatch = urlPath.match(/^\/api\/reports\/([^/]+)\/finalize$/);
      if (finMatch && req.method === 'POST') {
        const reportId = decodeURIComponent(finMatch[1]);
        const rec = reports.get(reportId);
        if (!rec) {
          sendJson(res, 404, { error: 'Report not found' });
          return true;
        }
        rec.status = 'verified_complete';
        rec.finalizedAt = new Date().toISOString();
        rec.receiptToken = `ACK-${crypto
          .createHash('sha256')
          .update(`${reportId}|${rec.finalizedAt}`)
          .digest('hex')
          .slice(0, 12)
          .toUpperCase()}`;

        pushLog(
          reportId,
          'SELESAI',
          `Laporan terverifikasi penuh (${rec.chunks.size}/${rec.totalChunks} chunk). Resi: ${rec.receiptToken}`
        );

        sendJson(res, 200, {
          ok: true,
          reportId,
          receiptToken: rec.receiptToken,
          finalizedAt: rec.finalizedAt,
          receivedChunks: rec.chunks.size,
        });
        return true;
      }

      sendJson(res, 404, { error: 'Endpoint simulasi backend tidak ditemukan' });
      return true;
    } catch (err) {
      sendJson(res, 500, { error: err?.message || 'Internal local backend error' });
      return true;
    }
  };
}

export function localBackendPlugin() {
  const handler = createLocalBackendHandler();
  return {
    name: 'saksilokasi-local-backend',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        handler(req, res, next);
      });
    },
  };
}
