import React, { useState } from 'react';
import { Lock, Server, Eye, EyeOff, AlertCircle, ShieldCheck, ArrowRight } from 'lucide-react';

export const DEFAULT_ADMIN_PASSWORD = 'AdminSaksi2026';

export default function ServerLogin({ onLoginSuccess }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (password === DEFAULT_ADMIN_PASSWORD) {
      setError('');
      onLoginSuccess();
    } else {
      setError('Password admin salah. Periksa kembali password Anda.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Branding */}
        <div className="text-center space-y-2.5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C8102E] text-white shadow-lg shadow-[#C8102E]/30">
            <Server className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Portal Admin Server</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              SaksiLokasi Server Penerima
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Masukkan password administrator untuk membuka Dashboard Server Penerima dan verifikasi bukti forensik.
            </p>
          </div>
        </div>

        {/* Login Card */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4"
        >
          <div className="space-y-2">
            <label
              htmlFor="admin-password"
              className="block text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              Password Admin
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Masukkan password admin..."
                autoFocus
                autoComplete="current-password"
                className="w-full min-h-[48px] rounded-xl bg-slate-950 border border-slate-700 pl-10 pr-11 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#C8102E] focus:outline-none focus:ring-2 focus:ring-[#C8102E]/30 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/15 border border-red-500/40 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8102E] hover:bg-[#A00D25] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#C8102E]/25 active:scale-[0.99] transition"
          >
            <span>Masuk ke Dashboard Server</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </button>
        </form>

        <p className="text-center text-[11px] text-slate-500">
          Mode Build: <code className="font-mono text-slate-400">VITE_APP_MODE=server</code>
        </p>
      </div>
    </div>
  );
}
