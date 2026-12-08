/**
 * Kompresi media di sisi browser menggunakan Canvas API (JPEG quality 70%)
 * dan pembuatan thumbnail prioritas rendah-bandwidth.
 */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas compression failed'));
      },
      type,
      quality
    );
  });
}

/**
 * Mengompres gambar dengan Canvas JPEG quality 70% + membuat thumbnail 320px.
 */
export async function compressImageBrowser(sourceBlob, quality = 0.7) {
  const url = URL.createObjectURL(sourceBlob);
  try {
    const img = await loadImage(url);

    // Canvas utama JPEG 70%
    const mainCanvas = document.createElement('canvas');
    mainCanvas.width = img.width;
    mainCanvas.height = img.height;
    const mainCtx = mainCanvas.getContext('2d');
    mainCtx.drawImage(img, 0, 0);

    const compressedBlob = await canvasToBlob(mainCanvas, 'image/jpeg', quality);

    // Thumbnail prioritas 2 untuk jaringan lambat (maks 320px)
    const thumbScale = Math.min(1, 320 / Math.max(img.width, img.height));
    const thumbW = Math.max(120, Math.round(img.width * thumbScale));
    const thumbH = Math.max(90, Math.round(img.height * thumbScale));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const thumbCtx = thumbCanvas.getContext('2d');
    thumbCtx.drawImage(img, 0, 0, thumbW, thumbH);

    const thumbnailBlob = await canvasToBlob(thumbCanvas, 'image/jpeg', 0.6);

    const originalSize = sourceBlob.size;
    const compressedSize = compressedBlob.size;
    const savedBytes = Math.max(0, originalSize - compressedSize);
    const savedPercent = originalSize > 0 ? (savedBytes / originalSize) * 100 : 0;

    return {
      compressedBlob,
      thumbnailBlob,
      originalSize,
      compressedSize,
      thumbnailSize: thumbnailBlob.size,
      savedBytes,
      savedPercent,
      qualityPercent: Math.round(quality * 100),
      width: img.width,
      height: img.height,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Untuk video: mengekstrak frame pertama dan mengompres thumbnail JPEG 70%
 * serta menghitung efisiensi paket chunk video.
 */
export async function compressVideoThumbnail(videoBlob, quality = 0.7) {
  const url = URL.createObjectURL(videoBlob);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;

    await new Promise((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('Gagal memuat pratinjau video'));
    });

    const w = video.videoWidth || 720;
    const h = video.videoHeight || 480;

    // Frame penuh JPEG 70% untuk perbandingan kompresi frame
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = w;
    rawCanvas.height = h;
    const rawCtx = rawCanvas.getContext('2d');
    rawCtx.drawImage(video, 0, 0, w, h);

    const rawFrameBlob = await canvasToBlob(rawCanvas, 'image/png');
    const compressedFrameBlob = await canvasToBlob(rawCanvas, 'image/jpeg', quality);

    // Thumbnail ringan 320px untuk Antrean Prioritas 2
    const thumbScale = Math.min(1, 320 / Math.max(w, h));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = Math.round(w * thumbScale);
    thumbCanvas.height = Math.round(h * thumbScale);
    thumbCanvas.getContext('2d').drawImage(video, 0, 0, thumbCanvas.width, thumbCanvas.height);
    const thumbnailBlob = await canvasToBlob(thumbCanvas, 'image/jpeg', 0.65);

    const savedBytes = Math.max(0, rawFrameBlob.size - compressedFrameBlob.size);
    const savedPercent = rawFrameBlob.size > 0 ? (savedBytes / rawFrameBlob.size) * 100 : 0;

    return {
      compressedBlob: videoBlob,
      thumbnailBlob,
      originalSize: rawFrameBlob.size,
      compressedSize: compressedFrameBlob.size,
      videoTotalSize: videoBlob.size,
      thumbnailSize: thumbnailBlob.size,
      savedBytes,
      savedPercent,
      qualityPercent: Math.round(quality * 100),
      width: w,
      height: h,
      isVideo: true,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
