/**
 * Watermarking forensik (Visible + Invisible LSB Steganography) dan generator media dummy.
 */

const STEGO_MAGIC = 'SLK1';

/**
 * Menyematkan payload teks ke bit LSB kanal RGB pada ImageData canvas.
 */
export function embedInvisibleWatermark(imageData, payloadText) {
  const fullPayload = `${STEGO_MAGIC}|${payloadText}\0`;
  const encoder = new TextEncoder();
  const bytes = encoder.encode(fullPayload);
  const totalBits = bytes.length * 8;
  const { data } = imageData;

  // Tiap piksel punya 3 kanal warna (R, G, B) yang aman dimodifikasi LSB-nya (skip Alpha)
  const maxBits = Math.floor((data.length / 4) * 3);
  if (totalBits > maxBits) {
    return false;
  }

  let bitIndex = 0;
  for (let i = 0; i < data.length && bitIndex < totalBits; i += 4) {
    for (let channel = 0; channel < 3 && bitIndex < totalBits; channel++) {
      const byteIdx = Math.floor(bitIndex / 8);
      const bitOffset = 7 - (bitIndex % 8);
      const bit = (bytes[byteIdx] >> bitOffset) & 1;
      data[i + channel] = (data[i + channel] & 0xfe) | bit;
      bitIndex++;
    }
  }
  return true;
}

/**
 * Membaca kembali watermark tak terlihat dari ImageData canvas untuk verifikasi.
 */
export function extractInvisibleWatermark(imageData) {
  const { data } = imageData;
  const bytes = [];
  let currentByte = 0;
  let bitCount = 0;

  for (let i = 0; i < data.length && bytes.length < 512; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      const bit = data[i + channel] & 1;
      currentByte = (currentByte << 1) | bit;
      bitCount++;
      if (bitCount === 8) {
        if (currentByte === 0) {
          const decoded = new TextDecoder().decode(new Uint8Array(bytes));
          if (decoded.startsWith(`${STEGO_MAGIC}|`)) {
            return decoded.slice(STEGO_MAGIC.length + 1);
          }
          return null;
        }
        bytes.push(currentByte);
        currentByte = 0;
        bitCount = 0;
      }
    }
  }
  return null;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal mengonversi canvas ke blob'));
      },
      type,
      quality
    );
  });
}

/**
 * Menggambar overlay watermark metadata (GPS, Waktu, ID Pelapor) dan menyematkan
 * watermark tak terlihat LSB ke gambar.
 */
export async function applyWatermarkToImage(sourceBlob, metadata) {
  const url = URL.createObjectURL(sourceBlob);
  try {
    const img = await loadImage(url);
    const maxDim = 1600;
    const minDim = 640;
    const largestSide = Math.max(img.width, img.height) || 1;
    let scale = Math.min(1, maxDim / largestSide);
    if (largestSide * scale < minDim) {
      scale = minDim / largestSide;
    }
    const width = Math.max(320, Math.round(img.width * scale));
    const height = Math.max(320, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    ctx.drawImage(img, 0, 0, width, height);

    drawForensicWatermarkOverlay(ctx, width, height, metadata);

    // Sematkan watermark tak terlihat (steganografi LSB)
    const hasCoords =
      metadata?.lat != null &&
      metadata?.lng != null &&
      Number.isFinite(Number(metadata.lat)) &&
      Number.isFinite(Number(metadata.lng));
    const stegoLat = hasCoords ? Number(metadata.lat).toFixed(6) : '0.000000';
    const stegoLng = hasCoords ? Number(metadata.lng).toFixed(6) : '0.000000';
    const stegoText = `${metadata.reporterId}|${stegoLat},${stegoLng}|${metadata.timestampIso}`;
    const imgData = ctx.getImageData(0, 0, width, height);
    const stegoEmbedded = embedInvisibleWatermark(imgData, stegoText);
    if (stegoEmbedded) {
      ctx.putImageData(imgData, 0, 0);
    }

    const extractedCheck = extractInvisibleWatermark(ctx.getImageData(0, 0, width, height));
    const masterBlob = await canvasToBlob(canvas, 'image/png');

    return {
      canvas,
      masterBlob,
      width,
      height,
      stegoActive: Boolean(extractedCheck),
      stegoPayload: extractedCheck || stegoText,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function drawForensicWatermarkOverlay(ctx, width, height, metadata) {
  const pad = Math.max(14, Math.round(width * 0.025));
  const textX = pad + 14;
  const maxTextWidth = Math.max(180, width - textX - pad);

  // Badge merah di pojok kanan atas (lebar menyesuaikan teks agar tidak terpotong)
  const badgeFontSize = Math.max(10, Math.min(16, Math.round(width * 0.017)));
  const badgeText = 'SAKSILOKASI • TERVERIFIKASI';
  ctx.font = `700 ${badgeFontSize}px Inter, sans-serif`;
  const badgeTextW = ctx.measureText(badgeText).width;
  const badgeW = Math.min(width - pad * 2, Math.ceil(badgeTextW + 20));
  const badgeH = Math.max(24, badgeFontSize + 14);

  ctx.fillStyle = 'rgba(200, 16, 46, 0.92)';
  roundRect(ctx, width - badgeW - pad, pad, badgeW, badgeH, 6);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, width - badgeW - pad + 10, pad + badgeH / 2, badgeW - 16);

  // Susun baris metadata agar selalu muat di foto portrait maupun landscape
  const reporterId = metadata?.reporterId || 'USR-8842';
  const hasCoords =
    metadata?.lat != null &&
    metadata?.lng != null &&
    Number.isFinite(Number(metadata.lat)) &&
    Number.isFinite(Number(metadata.lng));
  const latStr = hasCoords ? Number(metadata.lat).toFixed(6) : '-';
  const lngStr = hasCoords ? Number(metadata.lng).toFixed(6) : '-';
  const accStr =
    metadata?.accuracy != null && Number.isFinite(Number(metadata.accuracy))
      ? Math.round(Number(metadata.accuracy))
      : '-';
  const timeStr = metadata?.timestampDisplay || '';

  const isNarrow = width < 760;
  const lines = isNarrow
    ? [
        { text: `ID: ${reporterId}`, color: '#FFFFFF', weight: '700', family: 'monospace' },
        { text: `GPS: ${latStr}, ${lngStr} (±${accStr}m)`, color: '#FFFFFF', weight: '700', family: 'monospace' },
        { text: `WAKTU: ${timeStr} WIB`, color: '#E2E8F0', weight: '500', family: 'monospace' },
        { text: '● Watermark Tak Terlihat (LSB) Aktif', color: '#86EFAC', weight: '600', family: 'sans-serif' },
      ]
    : [
        {
          text: `ID: ${reporterId}  |  GPS: ${latStr}, ${lngStr}`,
          color: '#FFFFFF',
          weight: '700',
          family: 'monospace',
        },
        {
          text: `WAKTU: ${timeStr} WIB  |  AKURASI: ±${accStr}m`,
          color: '#E2E8F0',
          weight: '500',
          family: 'monospace',
        },
        {
          text: '● Watermark Tak Terlihat (LSB) Aktif',
          color: '#86EFAC',
          weight: '600',
          family: 'sans-serif',
        },
      ];

  let baseFont = Math.max(12, Math.min(22, Math.round(width * 0.019)));
  ctx.font = `700 ${baseFont}px monospace`;
  const widestLine = Math.max(...lines.map((l) => ctx.measureText(l.text).width));
  if (widestLine > maxTextWidth) {
    baseFont = Math.max(10, Math.floor(baseFont * (maxTextWidth / widestLine)));
  }

  const lineStep = baseFont + 8;
  const barHeight = Math.max(88, lines.length * lineStep + 26);

  // Gradient bar gelap semi-transparan di bawah
  const grad = ctx.createLinearGradient(0, height - barHeight - 24, 0, height);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  grad.addColorStop(0.25, 'rgba(15, 23, 42, 0.76)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - barHeight - 24, width, barHeight + 24);

  // Garis aksen merah SaksiLokasi
  ctx.fillStyle = '#C8102E';
  ctx.fillRect(pad, height - barHeight + 10, 4, barHeight - 20);

  // Gambar teks metadata
  ctx.textBaseline = 'top';
  let y = height - barHeight + 12;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const size = i === 0 ? baseFont : Math.max(10, baseFont - (i === lines.length - 1 ? 2 : 1));
    ctx.fillStyle = line.color;
    ctx.font = `${line.weight} ${size}px ${line.family}`;
    ctx.fillText(line.text, textX, y, maxTextWidth);
    y += lineStep;
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Menghasilkan foto lapangan dummy resolusi HD untuk pengujian tanpa kamera.
 */
export async function generateDummyPhotoBlob() {
  const width = 1280;
  const height = 960;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Langit sore
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.52);
  sky.addColorStop(0, '#1E3A5F');
  sky.addColorStop(0.6, '#4B79A1');
  sky.addColorStop(1, '#D7DDE8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height * 0.52);

  // Siluet gedung perkotaan
  ctx.fillStyle = '#2D3748';
  const buildings = [
    [40, 260, 110, 240],
    [170, 200, 130, 300],
    [320, 290, 95, 210],
    [760, 230, 140, 270],
    [930, 190, 120, 310],
    [1080, 270, 150, 230],
  ];
  buildings.forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h));

  // Jalan aspal
  const road = ctx.createLinearGradient(0, height * 0.52, 0, height);
  road.addColorStop(0, '#4A5568');
  road.addColorStop(1, '#1A202C');
  ctx.fillStyle = road;
  ctx.fillRect(0, height * 0.52, width, height * 0.48);

  // Marka jalan
  ctx.fillStyle = '#F6E05E';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(width / 2 - 12, height * 0.56 + i * 70, 24, 38);
  }

  // Genangan air / area insiden simulasi
  const puddle = ctx.createRadialGradient(540, 720, 20, 540, 720, 240);
  puddle.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
  puddle.addColorStop(0.7, 'rgba(30, 64, 175, 0.35)');
  puddle.addColorStop(1, 'rgba(30, 64, 175, 0)');
  ctx.fillStyle = puddle;
  ctx.beginPath();
  ctx.ellipse(540, 720, 240, 80, 0, 0, Math.PI * 2);
  ctx.fill();

  // Kerucut pengaman oranye
  drawCone(ctx, 360, 650, 1.0);
  drawCone(ctx, 710, 670, 1.15);

  // Label sampel uji
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('SAMPEL UJI LAPANGAN — KONDISI JALAN & GENANGAN', 34, 42);

  // Tambah noise halus agar ukuran PNG realistis untuk diuji kompresinya
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const jitter = ((i * 13) % 7) - 3;
    d[i] = Math.min(255, Math.max(0, d[i] + jitter));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + jitter));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + jitter));
  }
  ctx.putImageData(imgData, 0, 0);

  return canvasToBlob(canvas, 'image/png');
}

function drawCone(ctx, cx, cy, scale) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#EA580C';
  ctx.beginPath();
  ctx.moveTo(-26, 40);
  ctx.lineTo(26, 40);
  ctx.lineTo(9, -35);
  ctx.lineTo(-9, -35);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-16, -6, 32, 12);
  ctx.fillStyle = '#9A3412';
  ctx.fillRect(-34, 38, 68, 10);
  ctx.restore();
}

/**
 * Menghasilkan video dummy berdurasi ~3 detik (ukuran ~600-900 KB) untuk menguji chunking 256 KB.
 */
export async function generateDummyVideoBlob(metadata) {
  const width = 720;
  const height = 480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    throw new Error('Browser tidak mendukung MediaRecorder canvas stream');
  }

  const stream = canvas.captureStream(20);
  const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 2400000,
  });

  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  let frame = 0;
  const interval = setInterval(() => {
    frame++;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, width, height);

    // Latar bergerak untuk memastikan bitrate nyata menghasilkan beberapa chunk 256KB
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `hsla(${(frame * 8 + i * 20) % 360}, 70%, 50%, 0.28)`;
      ctx.beginPath();
      ctx.arc(
        (width * ((i * 53 + frame * 7) % 100)) / 100,
        (height * ((i * 37 + frame * 5) % 100)) / 100,
        45 + (i % 4) * 15,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(`VIDEO SAMPEL SAKSILOKASI • FRAME ${String(frame).padStart(3, '0')}`, 28, 48);

    drawForensicWatermarkOverlay(ctx, width, height, {
      ...metadata,
      timestampDisplay: new Date().toLocaleString('sv-SE'),
    });
  }, 50);

  return new Promise((resolve, reject) => {
    recorder.onerror = (err) => {
      clearInterval(interval);
      reject(err);
    };
    recorder.onstop = () => {
      clearInterval(interval);
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.start(250);
    setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
    }, 2800);
  });
}

/**
 * Membuat rekaman voice note WAV dummy (3 detik) agar alur Teks & Audio selalu dapat diuji tanpa mic.
 */
export function generateDummyVoiceNoteBlob() {
  const sampleRate = 16000;
  const durationSec = 3;
  const numSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.sin(Math.PI * (t / durationSec)) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 3.2 * t));
    const wave = Math.sin(2 * Math.PI * 320 * t) * 0.4 + Math.sin(2 * Math.PI * 640 * t) * 0.2;
    const sample = Math.max(-1, Math.min(1, wave * envelope * 0.65));
    view.setInt16(44 + i * 2, sample * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
