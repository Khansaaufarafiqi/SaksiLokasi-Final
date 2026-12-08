# SaksiLokasi — Aplikasi Pelaporan Lapangan (Mobile-First PWA)

Aplikasi web mobile-first (PWA) bertema merah-putih (`#C8102E`) untuk pelaporan lapangan yang aman, terkompresi di browser, dan tahan terhadap kondisi jaringan sinyal lemah.

## Fitur Utama (Alur 3 Layar)

1. **Layar 1 — Akuisisi & Watermark**
   - Kamera langsung (`getUserMedia` depan/belakang, foto & rekam video), upload file, serta tombol cepat **Foto Sampel Dummy** dan **Video Sampel Dummy**.
   - Perekam catatan suara (**Voice Note**) lengkap dengan visualisasi gelombang audio real-time (`AnalyserNode` Canvas) dan timer durasi, plus opsi **Suara Dummy**.
   - Pengambilan koordinat **GPS otomatis**, jam **real-time**, dan **ID Pelapor** (`USR-8842`).
   - Pemasangan watermark metadata visual ke media serta penyematan steganografi LSB dengan indikator **Watermark tak terlihat: aktif** (dapat diverifikasi langsung payload-nya).

2. **Layar 2 — Kompresi & Keamanan**
   - Pratinjau media ter-watermark.
   - Kartu **Optimasi & Kompresi** yang menjalankan kompresi Canvas **JPEG quality 70%** di browser dan menampilkan perbandingan **Ukuran Asli vs Hasil Kompresi** beserta persentase **Hemat Data**.
   - Bagian **Keamanan** menggunakan **Web Crypto API** asli:
     - Hash **SHA-256**
     - Enkripsi **AES-256-GCM** (256-bit + 96-bit IV + AAD)
     - Tanda tangan digital **ECDSA P-256** dengan verifikasi otomatis sebelum tombol **Kirim Laporan** aktif.

3. **Layar 3 — Distribusi Adaptif**
   - Banner peringatan **Koneksi: Sinyal Lemah (Mode bandwidth rendah aktif)** lengkap dengan kontrol simulasi kecepatan dan putus-sambung sinyal.
   - Kartu **Progres Pengiriman** dengan antrean prioritas bertahap:
     1. **Teks & Audio**
     2. **Thumbnail Foto**
     3. **Video/Media Chunk (256 KB/chunk)**
   - Progress bar real-time, estimasi waktu selesai (ETA), tombol **Jeda Pengiriman / Lanjutkan (auto-resume)**, serta sinkronisasi dengan simulasi backend lokal.

## Cara Menjalankan Lokal

Pastikan **Node.js (v18+)** dan **npm** sudah terpasang di perangkat Anda.

```bash
npm install
npm run dev
```

Vite dev server akan berjalan pada port `5173` dengan `--host` aktif sehingga langsung dapat diakses:
- **Desktop**: `http://localhost:5173`
- **Browser HP (Wi-Fi lokal yang sama)**: lihat alamat `Network: http://<IP-LOKAL>:5173` yang ditampilkan Vite di terminal.

> **Catatan Web Crypto & Kamera di HP:** Browser HP mewajibkan `localhost` atau `HTTPS` untuk akses kamera/mikrofon dan `window.crypto.subtle`. Saat menguji lewat IP LAN dari HP, Anda bisa menggunakan port forwarding `adb reverse tcp:5173 tcp:5173` (Android USB) atau tunnel HTTPS lokal agar `getUserMedia` dan Web Crypto API aktif penuh.

## Simulasi Backend Lokal

- Saat dijalankan dengan `npm run dev`, plugin middleware Vite (`server/localBackendPlugin.js`) menyediakan endpoint HTTP lokal (`/api/health`, `/api/reports/init`, `/api/reports/:id/thumbnail`, `/api/reports/:id/chunk`, `/api/reports/:id/finalize`, `/api/reports`).
- Anda juga dapat menjalankan server Node terpisah lewat `npm run server` (port `3001`), atau membuka build statis—aplikasi otomatis menggunakan **Browser IndexedDB Simulator** sebagai fallback.
- Tekan tombol **Server** di header kanan atas untuk membuka panel inspeksi laporan yang diterima dan log chunk 256 KB secara real-time.
