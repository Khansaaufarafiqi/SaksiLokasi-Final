import { supabase } from './supabaseClient';
import { formatTimestampWIB } from './format';

export const SUPABASE_TABLE = 'laporan_saksi';

function parseCoordinates(raw) {
  if (!raw) {
    return { lat: 0, lng: 0, accuracy: 10, source: 'Supabase' };
  }
  if (typeof raw === 'object') {
    return {
      lat: Number(raw.lat ?? 0),
      lng: Number(raw.lng ?? 0),
      accuracy: Number(raw.accuracy ?? 10),
      source: raw.source || 'GPS Pelapor',
    };
  }
  if (typeof raw === 'string') {
    // Support JSON string or "lat, lng"
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          lat: Number(parsed.lat ?? 0),
          lng: Number(parsed.lng ?? 0),
          accuracy: Number(parsed.accuracy ?? 10),
          source: parsed.source || 'GPS Pelapor',
        };
      }
    } catch {
      // fall through to comma split
    }
    const parts = raw.split(',').map((s) => Number(s.trim()));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      return { lat: parts[0], lng: parts[1], accuracy: 10, source: 'GPS Pelapor' };
    }
  }
  return { lat: 0, lng: 0, accuracy: 10, source: 'Supabase' };
}

/**
 * Mengonversi baris tabel `laporan_saksi` dari Supabase ke format report Dashboard Server Penerima.
 */
export function mapSupabaseRowToServerReport(row) {
  const gps = parseCoordinates(row.koordinat_gps);
  const statusText = row.status_integritas || 'Menunggu Verifikasi';
  const isVerified = statusText === 'Asli & Terverifikasi';
  const isFailed = statusText.toLowerCase().includes('gagal');

  return {
    reportId: row.id_laporan,
    reporterId: row.id_pelapor || 'USR-UNKNOWN',
    serverStatus: 'Terkirim/Diterima Server',
    receivedAt: row.created_at || new Date().toISOString(),
    receivedAtDisplay: row.waktu_lokal || (row.created_at ? formatTimestampWIB(new Date(row.created_at)) : '-'),
    timestampDisplay: row.waktu_lokal || '-',
    gps,
    notes: row.catatan || '',
    mediaType: 'image',
    photoDataUrl: row.foto_base64 || null,
    audioDataUrl: row.audio_base64 || null,
    audioDuration: 0,
    receiptToken: `SB-${String(row.id_laporan || '').slice(-6)}`,
    statusIntegritas: statusText,
    source: 'supabase',
    security: {
      sha256Hex: row.hash_sha256 || '',
    },
    integrityCheck:
      isVerified || isFailed
        ? {
            verified: isVerified,
            hashMatch: isVerified,
            ecdsaValid: null,
            verifiedAt: row.updated_at || row.created_at || new Date().toISOString(),
            hashReason: isVerified
              ? 'Status integritas di Supabase: Asli & Terverifikasi.'
              : 'Status integritas di Supabase: Gagal / Data Berubah.',
            ecdsaReason: '',
          }
        : null,
  };
}

/**
 * Menyimpan laporan terkirim 100% ke tabel `laporan_saksi` di Supabase.
 */
export async function insertReportToSupabase({
  id_laporan,
  id_pelapor,
  waktu_lokal,
  koordinat_gps,
  foto_base64,
  audio_base64,
  hash_sha256,
  status_integritas = 'Menunggu Verifikasi',
}) {
  if (!supabase) {
    return { ok: false, error: 'Konfigurasi Supabase belum tersedia di .env.' };
  }

  const payload = {
    id_laporan,
    id_pelapor,
    waktu_lokal,
    koordinat_gps,
    foto_base64,
    audio_base64: audio_base64 || null,
    hash_sha256,
    status_integritas,
  };

  const { data, error } = await supabase
    .from(SUPABASE_TABLE)
    .upsert(payload, { onConflict: 'id_laporan' })
    .select();

  if (error) {
    return { ok: false, error: error.message || 'Gagal menyimpan laporan ke Supabase.' };
  }

  return { ok: true, data };
}

/**
 * Mengambil seluruh laporan masuk dari tabel `laporan_saksi` di Supabase.
 */
export async function fetchReportsFromSupabase() {
  if (!supabase) {
    return { ok: false, reports: [], error: 'Konfigurasi Supabase belum tersedia.' };
  }

  const { data, error } = await supabase
    .from(SUPABASE_TABLE)
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    // Fallback jika kolom created_at belum ada di tabel
    const retry = await supabase.from(SUPABASE_TABLE).select('*');
    if (retry.error) {
      return { ok: false, reports: [], error: retry.error.message };
    }
    return {
      ok: true,
      reports: (retry.data || []).map(mapSupabaseRowToServerReport),
      error: null,
    };
  }

  return {
    ok: true,
    reports: (data || []).map(mapSupabaseRowToServerReport),
    error: null,
  };
}

/**
 * Memperbarui `status_integritas` pada tabel `laporan_saksi` setelah verifikasi SHA-256.
 */
export async function updateSupabaseReportIntegrity(idLaporan, statusIntegritas) {
  if (!supabase) return { ok: false, error: 'Supabase tidak tersedia.' };
  const { error } = await supabase
    .from(SUPABASE_TABLE)
    .update({ status_integritas: statusIntegritas })
    .eq('id_laporan', idLaporan);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/**
 * Menghapus satu laporan dari tabel `laporan_saksi` di Supabase.
 */
export async function deleteSupabaseReport(idLaporan) {
  if (!supabase) return { ok: false, error: 'Supabase tidak tersedia.' };
  const { error } = await supabase
    .from(SUPABASE_TABLE)
    .delete()
    .eq('id_laporan', idLaporan);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * Berlangganan perubahan real-time pada tabel `laporan_saksi` di Supabase.
 */
export function subscribeSupabaseReports(onChange) {
  if (!supabase) return () => {};

  const channel = supabase
    .channel('laporan_saksi_realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: SUPABASE_TABLE },
      (payload) => {
        if (onChange) onChange(payload);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
