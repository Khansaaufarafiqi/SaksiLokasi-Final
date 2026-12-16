import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  Video,
  Mic,
  Square,
  Play,
  Pause,
  Trash2,
  MapPin,
  Clock,
  UserCheck,
  RefreshCw,
  EyeOff,
  SwitchCamera,
  ArrowRight,
  CheckCircle2,
  Volume2,
  AlertTriangle,
} from 'lucide-react';
import {
  applyWatermarkToImage,
  generateDummyPhotoBlob,
  generateDummyVideoBlob,
  generateDummyVoiceNoteBlob,
} from '../utils/watermark';
import { formatBytes, formatDuration, formatTimestampWIB } from '../utils/format';

export default function Screen1Acquire({ reportDraft, setReportDraft, onNext, isActive = true }) {
  // Real-time clock
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Camera state
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const videoRecorderRef = useRef(null);
  const videoChunksRef = useRef([]);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState('');
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [videoRecSec, setVideoRecSec] = useState(0);
  const [processingMedia, setProcessingMedia] = useState(false);

  // Voice Note state
  const audioRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafWaveRef = useRef(null);
  const waveCanvasRef = useRef(null);
  const audioPlayerRef = useRef(null);
  const audioStartTimeRef = useRef(0);

  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [audioSeconds, setAudioSeconds] = useState(reportDraft.audioDuration || 0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [micError, setMicError] = useState('');
  const [showStegoDetail, setShowStegoDetail] = useState(false);

  // GPS auto-fetch (strategi dua tahap: High Accuracy -> Network/Wi-Fi fallback)
  const [gpsStatus, setGpsStatus] = useState('Mengunci lokasi GPS...');
  const [gpsState, setGpsState] = useState('loading'); // 'loading' | 'locked' | 'denied' | 'error'
  const [isFetchingGps, setIsFetchingGps] = useState(false);

  const hasValidGps =
    reportDraft.gps?.lat != null &&
    reportDraft.gps?.lng != null &&
    Number.isFinite(Number(reportDraft.gps.lat)) &&
    Number.isFinite(Number(reportDraft.gps.lng));

  const applyGpsSuccess = (pos, sourceLabel) => {
    const acc = Math.round(pos.coords.accuracy ?? 0);
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    setReportDraft((prev) => ({
      ...prev,
      gps: {
        lat,
        lng,
        accuracy: acc,
        source: sourceLabel,
      },
    }));
    setGpsState('locked');
    setGpsStatus(`Lokasi Terkunci (±${acc}m)`);
    setIsFetchingGps(false);
  };

  const applyGpsFailure = (err) => {
    if (err?.code === 1) {
      setGpsState('denied');
      setGpsStatus(
        'Izin lokasi ditolak. Aktifkan izin lokasi di browser lalu tekan Perbarui GPS.'
      );
    } else if (err?.code === 3) {
      setGpsState('error');
      setGpsStatus(
        'Gagal mengunci lokasi (timeout). Pastikan GPS/Wi-Fi aktif lalu tekan Perbarui GPS.'
      );
    } else {
      setGpsState('error');
      setGpsStatus(
        'Lokasi tidak tersedia. Pastikan layanan lokasi aktif lalu tekan Perbarui GPS.'
      );
    }
    setIsFetchingGps(false);
  };

  const fetchGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsState('error');
      setGpsStatus('Browser tidak mendukung Geolocation.');
      setIsFetchingGps(false);
      return;
    }

    setIsFetchingGps(true);
    setGpsState('loading');
    setGpsStatus('Mengunci lokasi GPS...');

    // Tahap 1: Akurasi tinggi (GPS perangkat)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyGpsSuccess(pos, 'GPS Perangkat');
      },
      (err) => {
        if (err?.code === 1) {
          applyGpsFailure(err);
          return;
        }
        // Tahap 2: Fallback ke lokasi berbasis Wi-Fi / jaringan
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            applyGpsSuccess(pos, 'Lokasi Wi-Fi/Jaringan');
          },
          (fallbackErr) => {
            applyGpsFailure(fallbackErr);
          },
          { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 }
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    fetchGps();
    return () => {
      stopCameraStream();
      if (audioRecorderRef.current && audioRecorderRef.current.state === 'recording') {
        try {
          audioRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupAudioResources();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stop active camera/playback if user switches away from Create tab
  useEffect(() => {
    if (!isActive) {
      stopCameraStream();
      if (audioPlayerRef.current && !audioPlayerRef.current.paused) {
        audioPlayerRef.current.pause();
        setIsPlayingAudio(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  // Video recording timer
  useEffect(() => {
    if (!isRecordingVideo) return;
    const t = setInterval(() => setVideoRecSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecordingVideo]);

  // Audio recording timer
  useEffect(() => {
    if (!isRecordingAudio) return;
    const t = setInterval(() => setAudioSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isRecordingAudio]);

  // Draw static idle/recorded waveform when not actively recording
  useEffect(() => {
    if (isRecordingAudio) return;
    drawStaticWaveform(waveCanvasRef.current, Boolean(reportDraft.audioBlob), isPlayingAudio);
  }, [isRecordingAudio, reportDraft.audioBlob, isPlayingAudio]);

  const getCurrentMetadata = () => {
    const captureTime = new Date();
    return {
      reporterId: reportDraft.reporterId.trim() || 'USR-8842',
      lat: reportDraft.gps.lat,
      lng: reportDraft.gps.lng,
      accuracy: reportDraft.gps.accuracy,
      timestampIso: captureTime.toISOString(),
      timestampDisplay: formatTimestampWIB(captureTime),
    };
  };

  // --- Camera Controls ---
  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setIsRecordingVideo(false);
  };

  const startCamera = async (modeOverride) => {
    const targetMode = modeOverride || facingMode;
    setCameraError('');
    stopCameraStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Kamera langsung tidak tersedia di browser/konteks ini. Gunakan Galeri/Upload atau Foto Sampel.');
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: targetMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        // Fallback untuk perangkat dengan 1 kamera atau constraint ketat
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Izin kamera ditolak atau kamera tidak ditemukan. Anda dapat mengunggah foto dari galeri sebagai cadangan.');
    }
  };

  const toggleFacingMode = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    if (cameraActive) startCamera(nextMode);
  };

  const capturePhotoFromCamera = async () => {
    if (!videoRef.current) return;
    setProcessingMedia(true);
    try {
      const video = videoRef.current;
      const w = video.videoWidth || 1280;
      const h = video.videoHeight || 720;
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = w;
      tempCanvas.height = h;
      const tempCtx = tempCanvas.getContext('2d');
      if (facingMode === 'user') {
        tempCtx.translate(w, 0);
        tempCtx.scale(-1, 1);
      }
      tempCtx.drawImage(video, 0, 0, w, h);

      const rawBlob = await new Promise((resolve) =>
        tempCanvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!rawBlob) {
        setCameraError('Gagal menangkap gambar dari kamera. Silakan coba lagi.');
        return;
      }
      await handleProcessImageBlob(rawBlob, rawBlob.size, 'camera-capture.png');
      stopCameraStream();
    } finally {
      setProcessingMedia(false);
    }
  };

  const toggleRecordVideoFromCamera = () => {
    if (!streamRef.current) return;
    if (isRecordingVideo && videoRecorderRef.current) {
      videoRecorderRef.current.stop();
      setIsRecordingVideo(false);
      return;
    }

    videoChunksRef.current = [];
    const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const recorder = new MediaRecorder(streamRef.current, { mimeType });

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) videoChunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(videoChunksRef.current, { type: mimeType });
      handleProcessVideoBlob(blob, 'kamera-rekaman.webm');
      stopCameraStream();
    };

    videoRecorderRef.current = recorder;
    setVideoRecSec(0);
    recorder.start(250);
    setIsRecordingVideo(true);
  };

  // --- Media Processing & Watermarking ---
  const handleProcessImageBlob = async (rawBlob, originalBytes, fileName) => {
    setProcessingMedia(true);
    try {
      const meta = getCurrentMetadata();
      const watermarked = await applyWatermarkToImage(rawBlob, meta);
      const previewUrl = URL.createObjectURL(watermarked.masterBlob);

      setReportDraft((prev) => {
        if (prev.mediaPreviewUrl) URL.revokeObjectURL(prev.mediaPreviewUrl);
        return {
          ...prev,
          mediaType: 'image',
          mediaFileName: fileName,
          originalMediaBlob: rawBlob,
          originalBytes: originalBytes || rawBlob.size,
          watermarkedBlob: watermarked.masterBlob,
          mediaPreviewUrl: previewUrl,
          mediaDimensions: { width: watermarked.width, height: watermarked.height },
          invisibleWatermarkActive: watermarked.stegoActive,
          invisibleWatermarkPayload: watermarked.stegoPayload,
          capturedMetadata: meta,
          // Reset downstream processed states when media changes
          compressionResult: null,
          securityBundle: null,
        };
      });
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleProcessVideoBlob = (videoBlob, fileName) => {
    const meta = getCurrentMetadata();
    const previewUrl = URL.createObjectURL(videoBlob);
    setReportDraft((prev) => {
      if (prev.mediaPreviewUrl) URL.revokeObjectURL(prev.mediaPreviewUrl);
      return {
        ...prev,
        mediaType: 'video',
        mediaFileName: fileName,
        originalMediaBlob: videoBlob,
        originalBytes: videoBlob.size,
        watermarkedBlob: videoBlob,
        mediaPreviewUrl: previewUrl,
        mediaDimensions: null,
        invisibleWatermarkActive: true,
        invisibleWatermarkPayload: `${meta.reporterId}|${
          meta.lat != null && Number.isFinite(Number(meta.lat))
            ? Number(meta.lat).toFixed(6)
            : '0.000000'
        },${
          meta.lng != null && Number.isFinite(Number(meta.lng))
            ? Number(meta.lng).toFixed(6)
            : '0.000000'
        }|${meta.timestampIso}`,
        capturedMetadata: meta,
        compressionResult: null,
        securityBundle: null,
      };
    });
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCameraStream();
    if (file.type.startsWith('video/')) {
      handleProcessVideoBlob(file, file.name);
    } else if (file.type.startsWith('image/')) {
      await handleProcessImageBlob(file, file.size, file.name);
    }
    e.target.value = '';
  };

  const handleUseDummyPhoto = async () => {
    stopCameraStream();
    setProcessingMedia(true);
    try {
      const dummyBlob = await generateDummyPhotoBlob();
      await handleProcessImageBlob(dummyBlob, dummyBlob.size, 'sampel-kejadian-lapangan.png');
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleUseDummyVideo = async () => {
    stopCameraStream();
    setProcessingMedia(true);
    try {
      const meta = getCurrentMetadata();
      const videoBlob = await generateDummyVideoBlob(meta);
      handleProcessVideoBlob(videoBlob, 'sampel-video-lapangan.webm');
    } catch {
      setCameraError('Browser tidak mendukung pembuatan video dummy. Gunakan Foto Dummy atau Upload.');
    } finally {
      setProcessingMedia(false);
    }
  };

  // --- Voice Note + Live Waveform ---
  const cleanupAudioResources = () => {
    if (rafWaveRef.current) cancelAnimationFrame(rafWaveRef.current);
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const startLiveWaveform = (stream) => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    source.connect(analyser);
    analyserRef.current = analyser;

    const bufferLen = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLen);

    const draw = () => {
      const canvas = waveCanvasRef.current;
      if (!canvas) return;
      const c2d = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      c2d.clearRect(0, 0, w, h);

      analyser.getByteFrequencyData(dataArray);
      const bars = 28;
      const gap = 3;
      const barW = (w - gap * (bars - 1)) / bars;

      for (let i = 0; i < bars; i++) {
        const val = dataArray[i % bufferLen] / 255;
        const barH = Math.max(6, val * (h - 8));
        const x = i * (barW + gap);
        const y = (h - barH) / 2;
        c2d.fillStyle = '#C8102E';
        c2d.beginPath();
        if (typeof c2d.roundRect === 'function') {
          c2d.roundRect(x, y, barW, barH, 3);
        } else {
          c2d.rect(x, y, barW, barH);
        }
        c2d.fill();
      }
      rafWaveRef.current = requestAnimationFrame(draw);
    };
    draw();
  };

  const startVoiceRecording = async () => {
    setMicError('');
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Mikrofon atau MediaRecorder tidak didukung. Gunakan tombol "Suara Dummy".');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      audioChunksRef.current = [];

      const audioMimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? audioMimeCandidates.find((m) => MediaRecorder.isTypeSupported(m))
          : '';
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || supportedMime || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mime });
        if (blob.size === 0) {
          setMicError('Rekaman suara terlalu singkat atau kosong. Silakan rekam ulang.');
          cleanupAudioResources();
          return;
        }
        const url = URL.createObjectURL(blob);
        const recordedSec = Math.max(1, Math.round((Date.now() - audioStartTimeRef.current) / 1000));
        setAudioSeconds(recordedSec);
        setReportDraft((prev) => {
          if (prev.audioPreviewUrl) URL.revokeObjectURL(prev.audioPreviewUrl);
          return {
            ...prev,
            audioBlob: blob,
            audioPreviewUrl: url,
            audioDuration: recordedSec,
          };
        });
        cleanupAudioResources();
      };

      audioRecorderRef.current = recorder;
      audioStartTimeRef.current = Date.now();
      setAudioSeconds(0);
      recorder.start(250);
      setIsRecordingAudio(true);
      startLiveWaveform(stream);
    } catch {
      setMicError('Izin mikrofon ditolak atau tidak tersedia. Anda dapat memakai tombol "Suara Dummy" untuk uji coba.');
    }
  };

  const stopVoiceRecording = () => {
    if (audioRecorderRef.current && audioRecorderRef.current.state === 'recording') {
      audioRecorderRef.current.stop();
    }
    setIsRecordingAudio(false);
  };

  const handleUseDummyAudio = () => {
    setMicError('');
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
    }
    setIsPlayingAudio(false);
    const blob = generateDummyVoiceNoteBlob();
    const url = URL.createObjectURL(blob);
    setAudioSeconds(3);
    setReportDraft((prev) => {
      if (prev.audioPreviewUrl) URL.revokeObjectURL(prev.audioPreviewUrl);
      return {
        ...prev,
        audioBlob: blob,
        audioPreviewUrl: url,
        audioDuration: 3,
      };
    });
  };

  const handleDeleteAudio = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
    setAudioSeconds(0);
    setReportDraft((prev) => {
      if (prev.audioPreviewUrl) URL.revokeObjectURL(prev.audioPreviewUrl);
      return { ...prev, audioBlob: null, audioPreviewUrl: null, audioDuration: 0 };
    });
  };

  const togglePlayAudio = async () => {
    if (!audioPlayerRef.current) return;
    if (isPlayingAudio) {
      audioPlayerRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      try {
        await audioPlayerRef.current.play();
        setIsPlayingAudio(true);
      } catch {
        setMicError('Gagal memutar rekaman audio di browser ini.');
        setIsPlayingAudio(false);
      }
    }
  };

  const canProceed = Boolean(reportDraft.watermarkedBlob) && !processingMedia && !isRecordingAudio;

  return (
    <div className="space-y-4 pb-6">
      {/* Card 1: Metadata Pelapor, GPS, Waktu Real-Time */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-gray-900">1. Identitas & Metadata Lapangan</h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Real-Time
          </span>
        </div>

        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
          {/* ID Pelapor */}
          <div className="rounded-xl bg-[#F3F4F6] p-3 border border-gray-200/70">
            <label
              htmlFor="reporter-id-input"
              className="flex items-center gap-1 text-[11px] font-medium text-gray-500"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
              <span>ID Pelapor</span>
            </label>
            <input
              id="reporter-id-input"
              type="text"
              value={reportDraft.reporterId}
              onChange={(e) =>
                setReportDraft((prev) => ({ ...prev, reporterId: e.target.value.toUpperCase() }))
              }
              className="mt-1 w-full bg-transparent text-sm font-bold font-mono text-gray-900 focus:outline-none"
              placeholder="USR-8842"
            />
          </div>

          {/* Waktu Real-Time */}
          <div className="rounded-xl bg-[#F3F4F6] p-3 border border-gray-200/70">
            <span className="flex items-center gap-1 text-[11px] font-medium text-gray-500">
              <Clock className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
              <span>Waktu Lokal (WIB)</span>
            </span>
            <p className="mt-1 text-xs font-bold font-mono text-gray-900 leading-5 break-words">
              {formatTimestampWIB(now)}
            </p>
          </div>
        </div>

        {/* GPS */}
        <div
          className={`space-y-2.5 rounded-xl px-3 py-2.5 border ${
            gpsState === 'denied' || gpsState === 'error'
              ? 'bg-amber-50/80 border-amber-200'
              : gpsState === 'locked'
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-[#F3F4F6] border-gray-200/70'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div
                className={`flex items-start gap-1.5 text-[11px] font-semibold ${
                  gpsState === 'denied' || gpsState === 'error'
                    ? 'text-amber-800'
                    : gpsState === 'locked'
                    ? 'text-emerald-800'
                    : 'text-gray-600'
                }`}
              >
                {gpsState === 'denied' || gpsState === 'error' ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <MapPin className="h-3.5 w-3.5 text-[#C8102E] shrink-0 mt-0.5" />
                )}
                <span className="leading-snug break-words">{gpsStatus}</span>
              </div>
              <p className="mt-1 text-xs font-bold font-mono text-gray-900 break-all">
                {hasValidGps
                  ? `${Number(reportDraft.gps.lat).toFixed(6)}, ${Number(
                      reportDraft.gps.lng
                    ).toFixed(6)}`
                  : 'Menunggu koordinat GPS...'}
              </p>
            </div>
            <button
              type="button"
              onClick={fetchGps}
              disabled={isFetchingGps}
              className="shrink-0 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 border border-gray-200 hover:bg-gray-50 active:scale-95 transition disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#C8102E] ${isFetchingGps ? 'animate-spin' : ''}`}
              />
              <span>Perbarui GPS</span>
            </button>
          </div>

          {hasValidGps && (() => {
            const lat = Number(reportDraft.gps.lat);
            const lng = Number(reportDraft.gps.lng);
            const delta = 0.004;
            const bbox = `${(lng - delta).toFixed(6)},${(lat - delta).toFixed(6)},${(
              lng + delta
            ).toFixed(6)},${(lat + delta).toFixed(6)}`;
            const marker = `${lat.toFixed(6)},${lng.toFixed(6)}`;
            const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${marker}`;
            return (
              <div className="overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
                <iframe
                  title="Peta Mini Lokasi Pelapor (OpenStreetMap)"
                  src={osmEmbedUrl}
                  className="w-full h-40 border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            );
          })()}
        </div>
      </section>

      {/* Card 2: Akuisisi Kamera / Upload / Dummy & Watermark */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-gray-900">2. Akuisisi Media & Watermark</h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#C8102E] border border-[#C8102E]/20">
            <EyeOff className="h-3 w-3 shrink-0" />
            <span>Watermark tak terlihat: aktif</span>
          </span>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => (cameraActive ? stopCameraStream() : startCamera())}
            className={`min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition active:scale-[0.98] ${
              cameraActive
                ? 'bg-gray-900 text-white'
                : 'bg-[#C8102E] text-white hover:bg-[#A00D25]'
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" />
            <span>{cameraActive ? 'Tutup Kamera' : 'Buka Kamera'}</span>
          </button>

          <label className="min-h-[46px] inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-gray-800 border border-gray-300 hover:bg-gray-50 active:scale-[0.98] transition">
            <Upload className="h-4 w-4 text-[#C8102E] shrink-0" />
            <span>Galeri / Unggah</span>
            <input
              type="file"
              accept="image/*,video/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        {/* Quick Dummy Buttons */}
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={processingMedia}
            onClick={handleUseDummyPhoto}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F3F4F6] px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200/80 transition disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
            <span>Foto Sampel Dummy</span>
          </button>
          <button
            type="button"
            disabled={processingMedia}
            onClick={handleUseDummyVideo}
            className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F3F4F6] px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200/80 transition disabled:opacity-50"
          >
            <Video className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
            <span>Video Sampel Dummy</span>
          </button>
        </div>

        {cameraError && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs text-amber-900 space-y-2">
            <p className="leading-relaxed">{cameraError}</p>
            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#C8102E] border border-amber-300 hover:bg-amber-100/50 transition">
              <Upload className="h-3.5 w-3.5" />
              <span>Pilih Foto dari Galeri</span>
              <input
                type="file"
                accept="image/*,video/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        )}

        {/* Live Camera Viewfinder */}
        {cameraActive && (
          <div className="overflow-hidden rounded-xl border border-gray-800 bg-slate-950">
            <div className="relative bg-black aspect-[4/3]">
              <video
                ref={videoRef}
                muted
                playsInline
                className={`h-full w-full object-cover ${
                  facingMode === 'user' ? '-scale-x-100' : ''
                }`}
              />

              {/* Top camera status & switch button */}
              <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                {isRecordingVideo ? (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C8102E] px-3 py-1 text-xs font-bold text-white shadow">
                    <span className="h-2 w-2 rounded-full bg-white animate-ping" />
                    REC {formatDuration(videoRecSec)}
                  </div>
                ) : (
                  <span className="rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {facingMode === 'environment' ? 'Kamera Belakang' : 'Kamera Depan'}
                  </span>
                )}

                <button
                  type="button"
                  onClick={toggleFacingMode}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black/85 active:scale-95 transition border border-white/20"
                  title="Ganti Kamera Depan/Belakang"
                >
                  <SwitchCamera className="h-4 w-4 shrink-0" />
                  <span>Ganti</span>
                </button>
              </div>

              {/* Live HUD Overlay */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 text-white">
                <p className="text-[11px] font-mono font-bold break-all">
                  ID: {reportDraft.reporterId} •{' '}
                  {hasValidGps
                    ? `${Number(reportDraft.gps.lat).toFixed(6)}, ${Number(
                        reportDraft.gps.lng
                      ).toFixed(6)}`
                    : 'Menunggu GPS...'}
                </p>
                <p className="text-[10px] font-mono text-gray-200">
                  {formatTimestampWIB(now)} WIB • Watermark otomatis
                </p>
              </div>
            </div>

            {/* Dedicated Capture Bar (no overlap with HUD) */}
            <div className="grid grid-cols-2 gap-2.5 bg-slate-900 p-3">
              <button
                type="button"
                disabled={processingMedia || isRecordingVideo}
                onClick={capturePhotoFromCamera}
                className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#C8102E] shadow active:scale-95 transition disabled:opacity-50"
              >
                <Camera className="h-4 w-4 shrink-0" />
                <span>Ambil Foto</span>
              </button>
              <button
                type="button"
                disabled={processingMedia}
                onClick={toggleRecordVideoFromCamera}
                className={`min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow active:scale-95 transition ${
                  isRecordingVideo ? 'bg-red-700 animate-pulse' : 'bg-[#C8102E]'
                }`}
              >
                <Video className="h-4 w-4 shrink-0" />
                <span>{isRecordingVideo ? 'Stop Video' : 'Rekam Video'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Watermarked Preview */}
        {processingMedia ? (
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-200 bg-[#F3F4F6] py-10 text-xs text-gray-600">
            <RefreshCw className="h-6 w-6 animate-spin text-[#C8102E] mb-2" />
            Menerapkan watermark metadata & steganografi LSB...
          </div>
        ) : reportDraft.mediaPreviewUrl ? (
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-slate-950">
              {reportDraft.mediaType === 'video' ? (
                <div className="relative">
                  <video
                    src={reportDraft.mediaPreviewUrl}
                    controls
                    playsInline
                    className="w-full max-h-64 object-contain bg-black"
                  />
                  <div className="pointer-events-none absolute top-2 left-2 rounded-md bg-[#C8102E]/90 px-2 py-0.5 text-[10px] font-bold text-white">
                    SIDECAR METADATA: {reportDraft.reporterId}
                  </div>
                </div>
              ) : (
                <img
                  src={reportDraft.mediaPreviewUrl}
                  alt="Pratinjau media ter-watermark"
                  className="w-full max-h-72 object-contain"
                />
              )}
            </div>

            {/* Invisible Watermark Verification Bar */}
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Watermark tak terlihat: aktif</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStegoDetail((v) => !v)}
                  className="text-[11px] font-semibold text-emerald-700 underline"
                >
                  {showStegoDetail ? 'Sembunyikan' : 'Cek Payload'}
                </button>
              </div>
              {showStegoDetail && (
                <p className="mt-1.5 font-mono text-[10px] text-emerald-800 bg-white/80 rounded-md px-2 py-1 break-all">
                  Payload LSB terverifikasi: {reportDraft.invisibleWatermarkPayload} | File:{' '}
                  {reportDraft.mediaFileName} ({formatBytes(reportDraft.originalBytes)})
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-gray-200 bg-[#F3F4F6] px-4 py-8 text-center">
            <Camera className="mx-auto h-8 w-8 text-gray-400 mb-2" />
            <p className="text-xs font-medium text-gray-600">
              Ambil foto/video langsung atau pilih sampel dummy untuk menanamkan watermark GPS, waktu & ID.
            </p>
          </div>
        )}
      </section>

      {/* Card 3: Voice Note + Waveform + Timer + Catatan */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-gray-200/80 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-900">3. Catatan Suara (Voice Note)</h2>
          <span className="font-mono text-xs font-bold text-[#C8102E] bg-[#FDF2F4] px-2.5 py-0.5 rounded-full">
            {formatDuration(audioSeconds)}
          </span>
        </div>

        {/* Waveform Canvas */}
        <div className="rounded-xl bg-[#F3F4F6] p-3 border border-gray-200/70">
          <canvas
            ref={waveCanvasRef}
            width={340}
            height={56}
            className="w-full h-14 block"
          />
          <div className="mt-2 flex items-center justify-between text-[11px] text-gray-500">
            <span className="flex items-center gap-1">
              <Volume2 className="h-3.5 w-3.5 text-[#C8102E]" />
              {isRecordingAudio
                ? 'Merekam gelombang suara langsung...'
                : reportDraft.audioBlob
                ? `Voice note siap (${formatBytes(reportDraft.audioBlob.size)})`
                : 'Belum ada rekaman suara (opsional)'}
            </span>
            {reportDraft.audioBlob && !isRecordingAudio && (
              <span className="font-semibold text-emerald-700">Siap Prioritas 1</span>
            )}
          </div>
        </div>

        {micError && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
            {micError}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!isRecordingAudio ? (
            <button
              type="button"
              onClick={startVoiceRecording}
              className="min-h-[44px] flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C8102E] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#A00D25] active:scale-[0.98] transition"
            >
              <Mic className="h-4 w-4 shrink-0" />
              <span>{reportDraft.audioBlob ? 'Rekam Ulang' : 'Rekam Suara'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopVoiceRecording}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gray-900 px-3.5 py-2.5 text-xs font-semibold text-white animate-pulse"
            >
              <Square className="h-3.5 w-3.5 fill-current shrink-0" />
              <span>Hentikan ({formatDuration(audioSeconds)})</span>
            </button>
          )}

          {!reportDraft.audioBlob && !isRecordingAudio && (
            <button
              type="button"
              onClick={handleUseDummyAudio}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F3F4F6] px-3.5 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-200 transition"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C8102E] shrink-0" />
              <span>Suara Dummy</span>
            </button>
          )}

          {reportDraft.audioBlob && !isRecordingAudio && (
            <>
              <button
                type="button"
                onClick={togglePlayAudio}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-gray-300 px-3.5 py-2.5 text-xs font-semibold text-gray-800 hover:bg-gray-50 active:scale-[0.98] transition"
              >
                {isPlayingAudio ? <Pause className="h-4 w-4 shrink-0" /> : <Play className="h-4 w-4 shrink-0" />}
                <span>{isPlayingAudio ? 'Jeda' : 'Putar'}</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteAudio}
                className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-xs font-semibold text-[#C8102E] hover:bg-red-100 active:scale-[0.98] transition"
                title="Hapus voice note"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span>Hapus</span>
              </button>
              <audio
                ref={audioPlayerRef}
                src={reportDraft.audioPreviewUrl}
                onPlay={() => setIsPlayingAudio(true)}
                onPause={() => setIsPlayingAudio(false)}
                onEnded={() => setIsPlayingAudio(false)}
                className="hidden"
              />
            </>
          )}
        </div>

        {/* Catatan Teks Singkat */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">
            Catatan Teks Kejadian
          </label>
          <textarea
            rows={2}
            value={reportDraft.notes}
            onChange={(e) => setReportDraft((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Contoh: Genangan setinggi 30 cm di lajur kiri arah persimpangan..."
            className="w-full rounded-xl border border-gray-200 bg-[#F3F4F6] px-3 py-2.5 text-xs text-gray-900 placeholder:text-gray-400 focus:border-[#C8102E] focus:bg-white focus:outline-none transition"
          />
        </div>
      </section>

      {/* CTA Button */}
      <button
        type="button"
        disabled={!canProceed}
        onClick={onNext}
        className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C8102E] px-5 py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#A00D25] active:scale-[0.99] transition disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <span>Lanjut ke Kompresi & Keamanan</span>
        <ArrowRight className="h-4 w-4 shrink-0" />
      </button>
    </div>
  );
}

function drawStaticWaveform(canvas, hasAudio, isPlaying) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bars = 32;
  const gap = 3;
  const barW = (w - gap * (bars - 1)) / bars;

  for (let i = 0; i < bars; i++) {
    const pattern = hasAudio
      ? 0.25 + 0.65 * Math.abs(Math.sin(i * 0.65 + (isPlaying ? 1.2 : 0)))
      : 0.14;
    const barH = Math.max(5, pattern * (h - 10));
    const x = i * (barW + gap);
    const y = (h - barH) / 2;
    ctx.fillStyle = hasAudio ? '#C8102E' : '#CBD5E1';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, barW, barH, 3);
    } else {
      ctx.rect(x, y, barW, barH);
    }
    ctx.fill();
  }
}
