import React, { Suspense } from 'react';

const APP_MODE = import.meta.env.VITE_APP_MODE === 'server' ? 'server' : 'client';

const ActiveApp =
  APP_MODE === 'server'
    ? React.lazy(() => import('./ServerApp.jsx'))
    : React.lazy(() => import('./ClientApp.jsx'));

export default function App() {
  return (
    <Suspense
      fallback={
        <div
          className={`min-h-screen flex items-center justify-center text-xs font-semibold ${
            APP_MODE === 'server'
              ? 'bg-slate-950 text-slate-300'
              : 'bg-[#F3F4F6] text-gray-600'
          }`}
        >
          Memuat SaksiLokasi ({APP_MODE === 'server' ? 'Server Admin' : 'Pelapor'})...
        </div>
      }
    >
      <ActiveApp />
    </Suspense>
  );
}
