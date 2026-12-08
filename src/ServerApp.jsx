import React, { useCallback, useEffect, useState } from 'react';
import ServerLogin from './components/ServerLogin';
import ServerDashboard from './components/ServerDashboard';
import BackendDrawer from './components/BackendDrawer';
import { clearLocalBackendStore } from './utils/localBackend';
import {
  clearServerReceivedReports,
  deleteServerReceivedReport,
  loadServerReceivedReports,
  updateServerReportIntegrity,
} from './utils/serverStorage';
import {
  deleteSupabaseReport,
  fetchReportsFromSupabase,
  subscribeSupabaseReports,
  updateSupabaseReportIntegrity,
} from './utils/supabaseReports';

const SERVER_AUTH_SESSION_KEY = 'saksilokasi_server_auth_v1';

function isAuthenticatedSession() {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SERVER_AUTH_SESSION_KEY) === 'authenticated';
  } catch {
    return false;
  }
}

export default function ServerApp() {
  const [authenticated, setAuthenticated] = useState(() => isAuthenticatedSession());
  const [serverReports, setServerReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [supabaseError, setSupabaseError] = useState('');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [backendDrawerOpen, setBackendDrawerOpen] = useState(false);

  const refreshServerReports = useCallback(async () => {
    setLoadingReports(true);
    setSupabaseError('');
    try {
      const res = await fetchReportsFromSupabase();
      if (res.ok) {
        setServerReports(res.reports);
      } else {
        // Fallback ke localStorage jika Supabase gagal dihubungi
        setSupabaseError(res.error || 'Gagal memuat data dari Supabase.');
        setServerReports(loadServerReceivedReports());
      }
    } catch (err) {
      setSupabaseError(err?.message || 'Gagal menghubungi Supabase.');
      setServerReports(loadServerReceivedReports());
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    if (!authenticated) return;

    refreshServerReports();

    // Berlangganan pembaruan real-time dari tabel `laporan_saksi` di Supabase
    setRealtimeConnected(true);
    const unsubscribe = subscribeSupabaseReports(() => {
      refreshServerReports();
    });

    return () => {
      setRealtimeConnected(false);
      unsubscribe();
    };
  }, [authenticated, refreshServerReports]);

  const handleLoginSuccess = () => {
    try {
      window.sessionStorage.setItem(SERVER_AUTH_SESSION_KEY, 'authenticated');
    } catch {
      // ignore
    }
    setAuthenticated(true);
  };

  const handleLogout = () => {
    try {
      window.sessionStorage.removeItem(SERVER_AUTH_SESSION_KEY);
    } catch {
      // ignore
    }
    setBackendDrawerOpen(false);
    setAuthenticated(false);
  };

  const handleVerifyServerReport = async (reportId, integrityResult) => {
    const statusText = integrityResult.verified
      ? 'Asli & Terverifikasi'
      : 'Integritas Gagal / Data Berubah';

    setServerReports((prev) =>
      prev.map((item) =>
        item.reportId === reportId
          ? { ...item, statusIntegritas: statusText, integrityCheck: integrityResult }
          : item
      )
    );

    updateServerReportIntegrity(reportId, integrityResult);
    await updateSupabaseReportIntegrity(reportId, statusText);
  };

  const handleDeleteServerReport = async (reportId) => {
    setServerReports((prev) => prev.filter((item) => item.reportId !== reportId));
    deleteServerReceivedReport(reportId);
    await deleteSupabaseReport(reportId);
  };

  const handleClearServerReports = async () => {
    setServerReports(clearServerReceivedReports());
    try {
      await clearLocalBackendStore();
    } catch {
      // ignore
    }
  };

  if (!authenticated) {
    return <ServerLogin onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <>
      <ServerDashboard
        reports={serverReports}
        loadingReports={loadingReports}
        supabaseError={supabaseError}
        realtimeConnected={realtimeConnected}
        onVerifyReportUpdate={handleVerifyServerReport}
        onDeleteServerReport={handleDeleteServerReport}
        onClearServerReports={handleClearServerReports}
        onOpenChunkLogs={() => setBackendDrawerOpen(true)}
        onRefreshData={refreshServerReports}
        onLogout={handleLogout}
      />
      <BackendDrawer
        isOpen={backendDrawerOpen}
        onClose={() => setBackendDrawerOpen(false)}
        onStoreUpdated={refreshServerReports}
      />
    </>
  );
}
