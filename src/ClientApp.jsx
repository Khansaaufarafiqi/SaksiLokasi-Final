import React, { useEffect, useState } from 'react';
import { Camera, History } from 'lucide-react';
import Header from './components/Header';
import Screen1Acquire from './components/Screen1Acquire';
import Screen2Security from './components/Screen2Security';
import Screen3Adaptive from './components/Screen3Adaptive';
import ReportHistory from './components/ReportHistory';
import { generateReportId } from './utils/format';
import {
  clearReportHistory,
  deleteReportFromHistory,
  loadReportHistory,
} from './utils/reportHistory';
import {
  clearReporterDraftMetadata,
  saveReporterDraftMetadata,
} from './utils/draftStorage';

function createInitialDraft() {
  return {
    reportId: generateReportId(),
    reporterId: 'USR-8842',
    notes: '',
    gps: {
      lat: null,
      lng: null,
      accuracy: null,
      source: 'Mengunci lokasi GPS...',
    },
    mediaType: null, // 'image' | 'video'
    mediaFileName: '',
    originalMediaBlob: null,
    originalBytes: 0,
    watermarkedBlob: null,
    mediaPreviewUrl: '',
    mediaDimensions: null,
    invisibleWatermarkActive: false,
    invisibleWatermarkPayload: '',
    capturedMetadata: null,
    audioBlob: null,
    audioPreviewUrl: null,
    audioDuration: 0,
    compressionResult: null,
    securityBundle: null,
  };
}

function redirectDisallowedServerRoute() {
  if (typeof window === 'undefined') return;
  const path = window.location.pathname || '/';
  if (path === '/server' || path.startsWith('/server/') || window.location.hash === '#/server') {
    window.history.replaceState({}, '', '/');
  }
}

export default function ClientApp() {
  const [activeTab, setActiveTab] = useState('create'); // 'create' | 'history'
  const [currentStep, setCurrentStep] = useState(1);
  const [reportDraft, setReportDraft] = useState(() => createInitialDraft());
  const [historyReports, setHistoryReports] = useState(() => loadReportHistory());

  const refreshHistory = () => {
    setHistoryReports(loadReportHistory());
  };

  // Mode client (APK Android): pastikan akses ke /server selalu dialihkan ke halaman utama /
  useEffect(() => {
    redirectDisallowedServerRoute();
    refreshHistory();

    const handlePopState = () => {
      redirectDisallowedServerRoute();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Simpan metadata draf pelapor secara terpisah di localStorage (sisi pengirim/HP)
  useEffect(() => {
    saveReporterDraftMetadata(reportDraft);
  }, [
    reportDraft.reportId,
    reportDraft.reporterId,
    reportDraft.notes,
    reportDraft.gps,
    reportDraft.mediaType,
    reportDraft.mediaFileName,
    reportDraft.watermarkedBlob,
    reportDraft.audioBlob,
    reportDraft.audioDuration,
    reportDraft.invisibleWatermarkActive,
    reportDraft.securityBundle,
  ]);

  const handleUploadCompleted = () => {
    refreshHistory();
  };

  const handleResetNewReport = () => {
    if (reportDraft.mediaPreviewUrl) URL.revokeObjectURL(reportDraft.mediaPreviewUrl);
    if (reportDraft.audioPreviewUrl) URL.revokeObjectURL(reportDraft.audioPreviewUrl);
    clearReporterDraftMetadata();
    setReportDraft(createInitialDraft());
    setCurrentStep(1);
    setActiveTab('create');
  };

  const handleDeleteHistoryItem = (reportId) => {
    const next = deleteReportFromHistory(reportId);
    setHistoryReports(next);
  };

  const handleClearHistory = () => {
    setHistoryReports(clearReportHistory());
  };

  const canAccessStep2 = Boolean(reportDraft.watermarkedBlob);
  const canAccessStep3 = Boolean(reportDraft.compressionResult && reportDraft.securityBundle);

  return (
    <div className="min-h-screen bg-[#F3F4F6] text-gray-900">
      <Header
        activeTab={activeTab}
        currentStep={currentStep}
        onNavigateStep={setCurrentStep}
        canAccessStep2={canAccessStep2}
        canAccessStep3={canAccessStep3}
      />

      <main className="mx-auto max-w-md px-4 pt-4 pb-24">
        <div className={activeTab === 'create' ? 'block' : 'hidden'}>
          {currentStep === 1 && (
            <Screen1Acquire
              reportDraft={reportDraft}
              setReportDraft={setReportDraft}
              onNext={() => setCurrentStep(2)}
              isActive={activeTab === 'create'}
            />
          )}

          {currentStep === 2 && (
            <Screen2Security
              reportDraft={reportDraft}
              setReportDraft={setReportDraft}
              onBack={() => setCurrentStep(1)}
              onSendReport={() => setCurrentStep(3)}
            />
          )}

          {currentStep === 3 && (
            <Screen3Adaptive
              reportDraft={reportDraft}
              onResetNewReport={handleResetNewReport}
              onOpenHistory={() => {
                refreshHistory();
                setActiveTab('history');
              }}
              onUploadCompleted={handleUploadCompleted}
            />
          )}
        </div>

        {activeTab === 'history' && (
          <ReportHistory
            reports={historyReports}
            onDeleteReport={handleDeleteHistoryItem}
            onClearAll={handleClearHistory}
            onCreateNewReport={() => {
              if (currentStep === 3 && historyReports.some((r) => r.reportId === reportDraft.reportId)) {
                handleResetNewReport();
              } else {
                setActiveTab('create');
              }
            }}
          />
        )}
      </main>

      {/* Mobile-first Bottom Tab Navigation */}
      <nav
        aria-label="Navigasi Utama"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-gray-200 bg-white/95 backdrop-blur-md shadow-[0_-2px_12px_rgba(0,0,0,0.06)]"
      >
        <div className="mx-auto max-w-md grid grid-cols-2 gap-2 px-4 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition active:scale-[0.98] ${
              activeTab === 'create'
                ? 'bg-[#C8102E] text-white shadow-sm'
                : 'bg-[#F3F4F6] text-gray-700 hover:bg-gray-200/80'
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" />
            <span>Buat Laporan</span>
          </button>

          <button
            type="button"
            onClick={() => {
              refreshHistory();
              setActiveTab('history');
            }}
            className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition active:scale-[0.98] ${
              activeTab === 'history'
                ? 'bg-[#C8102E] text-white shadow-sm'
                : 'bg-[#F3F4F6] text-gray-700 hover:bg-gray-200/80'
            }`}
          >
            <History className="h-4 w-4 shrink-0" />
            <span>Riwayat Laporan</span>
            {historyReports.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                  activeTab === 'history'
                    ? 'bg-white text-[#C8102E]'
                    : 'bg-[#C8102E] text-white'
                }`}
              >
                {historyReports.length}
              </span>
            )}
          </button>
        </div>
      </nav>
    </div>
  );
}
