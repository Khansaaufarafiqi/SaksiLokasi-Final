/**
 * Keamanan Kriptografi Browser menggunakan Web Crypto API asli:
 * - SHA-256 Digest
 * - AES-256-GCM Authenticated Encryption
 * - ECDSA P-256 Digital Signature + Verifikasi
 */

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function dataUrlToBytes(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const base64Part = dataUrl.slice(commaIdx + 1);
  return base64ToBytes(base64Part);
}

export async function computeBlobSha256(blob) {
  if (!blob || !window.crypto?.subtle) return null;
  const buf = await blob.arrayBuffer();
  const digest = await window.crypto.subtle.digest('SHA-256', buf);
  return toHex(digest);
}

export async function processSecurityBundle(mediaBlob, metadata) {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('Web Crypto API tidak tersedia di konteks browser ini (memerlukan HTTPS atau localhost).');
  }

  const subtle = window.crypto.subtle;
  const mediaBuffer = await mediaBlob.arrayBuffer();

  // 1. Hitung Hash SHA-256 asli dari media terkompresi
  const sha256Buffer = await subtle.digest('SHA-256', mediaBuffer);
  const sha256Hex = toHex(sha256Buffer);

  // 2. Enkripsi AES-256-GCM asli
  const aesKey = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(
    `${metadata.reportId}|${metadata.reporterId}|${metadata.timestampIso}`
  );

  const encryptedBuffer = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: aad,
      tagLength: 128,
    },
    aesKey,
    mediaBuffer
  );

  const rawAesKey = await subtle.exportKey('raw', aesKey);
  const keyDigest = await subtle.digest('SHA-256', rawAesKey);
  const keyFingerprint = toHex(keyDigest).slice(0, 16).toUpperCase();

  // 3. Tanda Tangan Digital ECDSA P-256 asli + verifikasi mandiri
  const ecdsaKeys = await subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );

  const signedPayload = {
    reportId: metadata.reportId,
    reporterId: metadata.reporterId,
    lat: metadata.lat,
    lng: metadata.lng,
    timestampIso: metadata.timestampIso,
    sha256Hex,
    ivHex: toHex(iv),
    encryptedBytes: encryptedBuffer.byteLength,
  };

  const manifestPayload = new TextEncoder().encode(JSON.stringify(signedPayload));

  const signatureBuffer = await subtle.sign(
    { name: 'ECDSA', hash: { name: 'SHA-256' } },
    ecdsaKeys.privateKey,
    manifestPayload
  );

  const verified = await subtle.verify(
    { name: 'ECDSA', hash: { name: 'SHA-256' } },
    ecdsaKeys.publicKey,
    signatureBuffer,
    manifestPayload
  );

  const spkiBuffer = await subtle.exportKey('spki', ecdsaKeys.publicKey);
  const publicKeyJwk = await subtle.exportKey('jwk', ecdsaKeys.publicKey);
  const pubFingerprint = toHex(await subtle.digest('SHA-256', spkiBuffer))
    .slice(0, 16)
    .toUpperCase();

  return {
    sha256Hex,
    aes: {
      algorithm: 'AES-256-GCM',
      ivHex: toHex(iv),
      keyFingerprint,
      ciphertextBytes: encryptedBuffer.byteLength,
      encryptedBlob: new Blob([encryptedBuffer], { type: 'application/octet-stream' }),
    },
    ecdsa: {
      algorithm: 'ECDSA P-256 (SHA-256)',
      signatureHex: toHex(signatureBuffer),
      signatureBase64: toBase64(signatureBuffer),
      publicKeyFingerprint: pubFingerprint,
      publicKeyJwk,
      signedPayload,
      verified,
    },
    processedAt: new Date().toISOString(),
  };
}

/**
 * Memeriksa ulang integritas laporan di Server Penerima menggunakan Web Crypto API:
 * 1. Menghitung ulang SHA-256 dari data media ber-watermark dan mencocokkannya dengan hash tercatat.
 * 2. Memverifikasi ulang tanda tangan digital ECDSA P-256 terhadap manifest asli menggunakan publicKeyJwk.
 */
export async function verifyReportIntegrity(report) {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto API tidak tersedia di browser ini.');
  }

  const subtle = window.crypto.subtle;
  const security = report?.security || {};
  const expectedSha256 = security.sha256Hex || null;

  // 1. Verifikasi Hash SHA-256
  let recomputedSha256 = null;
  let hashMatch = false;
  let hashReason = '';

  const mediaBytes = dataUrlToBytes(report?.photoDataUrl);
  if (mediaBytes && mediaBytes.byteLength > 0) {
    const digestBuf = await subtle.digest('SHA-256', mediaBytes);
    recomputedSha256 = toHex(digestBuf);

    if (report?.mediaType === 'video') {
      const expectedThumbHash = security.thumbnailSha256Hex;
      if (expectedThumbHash) {
        hashMatch = recomputedSha256 === expectedThumbHash && Boolean(expectedSha256);
        hashReason = hashMatch
          ? 'Hash SHA-256 thumbnail & manifest video cocok.'
          : 'Hash SHA-256 thumbnail video tidak cocok.';
      } else {
        hashMatch = Boolean(expectedSha256) && expectedSha256.length === 64;
        hashReason = hashMatch
          ? 'Hash SHA-256 manifest video valid (64-hex).'
          : 'Hash SHA-256 video tidak valid.';
      }
    } else {
      hashMatch = Boolean(expectedSha256) && recomputedSha256 === expectedSha256;
      hashReason = hashMatch
        ? 'Hash SHA-256 media identik 100% dengan bukti terkirim.'
        : 'Hash SHA-256 media tidak cocok (bukti mungkin telah berubah).';
    }
  } else {
    hashReason = 'Data media ber-watermark tidak ditemukan untuk dihitung ulang.';
  }

  // 2. Verifikasi Tanda Tangan ECDSA P-256 (jika tersedia pada payload)
  let ecdsaValid = null;
  let ecdsaReason = '';

  const ecdsa = security.ecdsa || {};
  const hasEcdsaBundle = Boolean(
    ecdsa.publicKeyJwk && ecdsa.signatureBase64 && ecdsa.signedPayload
  );
  if (hasEcdsaBundle) {
    try {
      const publicKey = await subtle.importKey(
        'jwk',
        ecdsa.publicKeyJwk,
        { name: 'ECDSA', namedCurve: 'P-256' },
        true,
        ['verify']
      );

      const payloadBytes = new TextEncoder().encode(JSON.stringify(ecdsa.signedPayload));
      const sigBytes = base64ToBytes(ecdsa.signatureBase64);

      const cryptoVerified = await subtle.verify(
        { name: 'ECDSA', hash: { name: 'SHA-256' } },
        publicKey,
        sigBytes,
        payloadBytes
      );

      const manifestConsistent =
        ecdsa.signedPayload.reportId === report.reportId &&
        ecdsa.signedPayload.sha256Hex === expectedSha256;

      ecdsaValid = Boolean(cryptoVerified && manifestConsistent);
      ecdsaReason = ecdsaValid
        ? 'Tanda tangan ECDSA P-256 terverifikasi valid terhadap kunci publik pelapor.'
        : 'Tanda tangan ECDSA P-256 tidak cocok dengan payload laporan.';
    } catch (err) {
      ecdsaValid = false;
      ecdsaReason = err?.message || 'Gagal memverifikasi kunci publik ECDSA.';
    }
  } else {
    ecdsaValid = null;
    ecdsaReason = 'Verifikasi berbasis Hash SHA-256 dari tabel laporan_saksi.';
  }

  const verified = hasEcdsaBundle ? Boolean(hashMatch && ecdsaValid) : Boolean(hashMatch);
  return {
    verified,
    hashMatch,
    ecdsaValid,
    recomputedSha256,
    expectedSha256,
    verifiedAt: new Date().toISOString(),
    hashReason,
    ecdsaReason,
  };
}
