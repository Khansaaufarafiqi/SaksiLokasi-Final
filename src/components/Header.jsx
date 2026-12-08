import React from 'react';
import { MapPin, ShieldCheck } from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Akuisisi & Watermark' },
  { id: 2, label: 'Kompresi & Keamanan' },
  { id: 3, label: 'Distribusi Adaptif' },
];

export default function Header({
  activeTab,
  currentStep,
  onNavigateStep,
  canAccessStep2,
  canAccessStep3,
}) {
  return (
    <header className="sticky top-0 z-30 bg-[#C8102E] text-white shadow-md">
      <div className="mx-auto max-w-md px-4 pt-3 pb-3">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#C8102E] shadow-sm">
              <MapPin className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-lg font-bold tracking-tight leading-none">SaksiLokasi</h1>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                  <ShieldCheck className="h-3 w-3" />
                  PWA
                </span>
              </div>
              <p className="text-[11px] text-white/90 mt-0.5 leading-snug">
                Pelaporan Lapangan Terverifikasi
              </p>
            </div>
          </div>
        </div>

        {/* 3-Screen Stepper (hanya tampil saat tab Buat Laporan aktif) */}
        {activeTab === 'create' && (
          <nav aria-label="Tahapan Pelaporan" className="mt-3 grid grid-cols-3 gap-1.5">
            {STEPS.map((step) => {
              const active = currentStep === step.id;
              const completed = currentStep > step.id;
              const clickable =
                step.id === 1 ||
                (step.id === 2 && canAccessStep2) ||
                (step.id === 3 && canAccessStep3);

              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && onNavigateStep(step.id)}
                  className={`min-h-[44px] group flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-left transition ${
                    active
                      ? 'bg-white text-[#C8102E] shadow-sm'
                      : completed
                      ? 'bg-white/20 text-white hover:bg-white/25'
                      : 'bg-black/15 text-white/75'
                  } ${!clickable ? 'cursor-not-allowed opacity-75' : 'cursor-pointer active:scale-[0.98]'}`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                      active
                        ? 'bg-[#C8102E] text-white'
                        : completed
                        ? 'bg-white text-[#C8102E]'
                        : 'bg-white/20 text-white'
                    }`}
                  >
                    {step.id}
                  </span>
                  <span className="text-[11px] font-semibold leading-tight break-words">
                    {step.label}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
