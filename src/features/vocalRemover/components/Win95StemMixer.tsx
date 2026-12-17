/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Win95StemMixer — Synchronized Multi-Track Web Audio Stem Mixer
 * - Shared AudioContext + AudioBuffer decoding for Original + all output stems
 * - Glitch-free A/B Instant Compare (Original vs Processed Mix) via GainNode crossfade
 * - Per-stem Mute, Solo, Volume (0% - 150%), Canvas Waveform + Retro VU Meter
 * - Individual & ZIP archive downloads (`buildZipBlob`)
 * - 3 Cross-Studio Handoff buttons (/sub, /voice-cloning, /audio-lab)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  Captions,
  Download,
  Headphones,
  Loader2,
  Mic,
  Pause,
  Play,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { buildZipBlob } from '../../sub/zipBuilder';
import { fetchStemBlob } from '../vocalRemoverClient';

export interface ReadyStemAsset {
  id: string;
  label: string;
  labelAr: string;
  mimeType: string;
  downloadUrl: string;
  blob?: Blob;
  objectUrl?: string;
}

export interface Win95StemMixerProps {
  originalFile: File | null;
  stems: ReadyStemAsset[];
  providerLabel?: string;
  onHandoffToSub: (file: File, stem: ReadyStemAsset) => void;
  onHandoffToVoiceCloning: (file: File, stem: ReadyStemAsset) => void;
  onHandoffToAudioLab: (file: File, stem: ReadyStemAsset) => void;
}

interface TrackControlState {
  volume: number; // 0..1.5
  muted: boolean;
  solo: boolean;
}

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function guessExtension(mimeType: string, fallback = 'wav'): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('flac')) return 'flac';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('wav')) return 'wav';
  return fallback;
}

function buildStemFileName(baseFileName: string, stemId: string, mimeType: string): string {
  const base = (baseFileName || 'nl_audio').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]+/g, '_');
  const ext = guessExtension(mimeType);
  return `${base}_${stemId}.${ext}`;
}

export const Win95StemMixer: React.FC<Win95StemMixerProps> = ({
  originalFile,
  stems,
  providerLabel,
  onHandoffToSub,
  onHandoffToVoiceCloning,
  onHandoffToAudioLab,
}) => {
  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [compareMode, setCompareMode] = useState<'output' | 'original'>('output');
  const [zipping, setZipping] = useState(false);
  const [handoffNotice, setHandoffNotice] = useState<string | null>(null);
  const [controls, setControls] = useState<Record<string, TrackControlState>>({});
  const [waveformPeaks, setWaveformPeaks] = useState<Float32Array | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const originalBufferRef = useRef<AudioBuffer | null>(null);
  const stemBuffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const stemBlobsRef = useRef<Map<string, Blob>>(new Map());
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const stemGainNodesRef = useRef<Map<string, GainNode>>(new Map());
  const originalGainNodeRef = useRef<GainNode | null>(null);
  const outputBusGainRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const startCtxTimeRef = useRef<number>(0);
  const offsetSecRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const durationRef = useRef<number>(0);

  const stemKey = useMemo(() => stems.map((s) => `${s.id}:${s.downloadUrl}`).join('|'), [stems]);

  // Reset per-stem controls when stem list changes
  useEffect(() => {
    const next: Record<string, TrackControlState> = {};
    for (const s of stems) {
      next[s.id] = { volume: 1, muted: false, solo: false };
    }
    setControls(next);
    setCompareMode('output');
    setHandoffNotice(null);
  }, [stemKey, stems]);

  const stopPlaybackNodes = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    stemGainNodesRef.current.clear();
    originalGainNodeRef.current = null;
    outputBusGainRef.current = null;
  }, []);

  // Decode original file and all output stems into a shared AudioContext
  useEffect(() => {
    let cancelled = false;
    const ac = new AbortController();

    stopPlaybackNodes();
    setIsPlaying(false);
    setCurrentTime(0);
    offsetSecRef.current = 0;
    setDecodeError(null);
    stemBuffersRef.current.clear();
    stemBlobsRef.current.clear();
    originalBufferRef.current = null;

    if (!originalFile && stems.length === 0) {
      setDuration(0);
      durationRef.current = 0;
      setWaveformPeaks(null);
      return () => {
        cancelled = true;
        ac.abort();
      };
    }

    const decodeAll = async () => {
      setIsDecoding(true);
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;

        let maxDur = 0;
        let primaryForWaveform: AudioBuffer | null = null;

        if (originalFile) {
          const origBytes = await originalFile.arrayBuffer();
          if (cancelled) return;
          const origBuf = await ctx.decodeAudioData(origBytes.slice(0));
          if (cancelled) return;
          originalBufferRef.current = origBuf;
          maxDur = Math.max(maxDur, origBuf.duration);
          primaryForWaveform = origBuf;
        }

        for (const stem of stems) {
          if (cancelled) return;
          const blob = stem.blob ?? (await fetchStemBlob(stem.downloadUrl, ac.signal));
          if (cancelled) return;
          stemBlobsRef.current.set(stem.id, blob);
          const bytes = await blob.arrayBuffer();
          if (cancelled) return;
          const decoded = await ctx.decodeAudioData(bytes.slice(0));
          if (cancelled) return;
          stemBuffersRef.current.set(stem.id, decoded);
          maxDur = Math.max(maxDur, decoded.duration);
          if (!primaryForWaveform) primaryForWaveform = decoded;
        }

        if (!cancelled) {
          setDuration(maxDur);
          durationRef.current = maxDur;
          if (primaryForWaveform) {
            const channel = primaryForWaveform.getChannelData(0);
            const buckets = 160;
            const step = Math.max(1, Math.floor(channel.length / buckets));
            const peaks = new Float32Array(buckets);
            for (let b = 0; b < buckets; b += 1) {
              let peak = 0;
              const start = b * step;
              const end = Math.min(channel.length, start + step);
              for (let i = start; i < end; i += 1) {
                const abs = Math.abs(channel[i]);
                if (abs > peak) peak = abs;
              }
              peaks[b] = peak;
            }
            setWaveformPeaks(peaks);
          }
        }
      } catch (err) {
        if (!cancelled && !(err instanceof DOMException && err.name === 'AbortError')) {
          setDecodeError(
            err instanceof Error
              ? err.message
              : 'تعذر فك ترميز المسارات الصوتية في المازج.',
          );
        }
      } finally {
        if (!cancelled) setIsDecoding(false);
      }
    };

    void decodeAll();

    return () => {
      cancelled = true;
      ac.abort();
      stopPlaybackNodes();
    };
  }, [originalFile, stemKey, stems, stopPlaybackNodes]);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      stopPlaybackNodes();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, [stopPlaybackNodes]);

  // Real-time gain update whenever Mute / Solo / Volume / A-B Compare changes
  const applyMixerGains = useCallback(
    (nextControls: Record<string, TrackControlState>, mode: 'output' | 'original') => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime;
      const anySolo = Object.values(nextControls).some((c) => c.solo);

      for (const [stemId, gainNode] of stemGainNodesRef.current.entries()) {
        const ctrl = nextControls[stemId] ?? { volume: 1, muted: false, solo: false };
        const effective = ctrl.muted || (anySolo && !ctrl.solo) ? 0 : ctrl.volume;
        gainNode.gain.setTargetAtTime(effective, now, 0.015);
      }

      if (originalGainNodeRef.current) {
        originalGainNodeRef.current.gain.setTargetAtTime(
          mode === 'original' ? 1 : 0,
          now,
          0.018,
        );
      }
      if (outputBusGainRef.current) {
        outputBusGainRef.current.gain.setTargetAtTime(
          mode === 'output' || stems.length === 0 ? (stems.length === 0 ? 0 : 1) : 0,
          now,
          0.018,
        );
      }
    },
    [stems.length],
  );

  useEffect(() => {
    applyMixerGains(controls, compareMode);
  }, [controls, compareMode, applyMixerGains]);

  const startPlaybackAt = useCallback(
    async (seekSec: number) => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      stopPlaybackNodes();

      const analyser = analyserRef.current ?? ctx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      analyser.connect(ctx.destination);

      const outputBus = ctx.createGain();
      outputBus.gain.value = compareMode === 'output' && stems.length > 0 ? 1 : 0;
      outputBus.connect(analyser);
      outputBusGainRef.current = outputBus;

      const origGain = ctx.createGain();
      origGain.gain.value = compareMode === 'original' || stems.length === 0 ? 1 : 0;
      origGain.connect(analyser);
      originalGainNodeRef.current = origGain;

      const clampedOffset = Math.max(0, Math.min(seekSec, Math.max(0, durationRef.current - 0.05)));
      const anySolo = Object.values(controls).some((c) => c.solo);
      const sources: AudioBufferSourceNode[] = [];
      let primarySource: AudioBufferSourceNode | null = null;

      if (originalBufferRef.current) {
        const src = ctx.createBufferSource();
        src.buffer = originalBufferRef.current;
        src.connect(origGain);
        src.start(0, clampedOffset);
        sources.push(src);
        primarySource = src;
      }

      for (const stem of stems) {
        const buf = stemBuffersRef.current.get(stem.id);
        if (!buf) continue;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gainNode = ctx.createGain();
        const ctrl = controls[stem.id] ?? { volume: 1, muted: false, solo: false };
        gainNode.gain.value = ctrl.muted || (anySolo && !ctrl.solo) ? 0 : ctrl.volume;
        src.connect(gainNode);
        gainNode.connect(outputBus);
        src.start(0, clampedOffset);
        stemGainNodesRef.current.set(stem.id, gainNode);
        sources.push(src);
        if (!primarySource) primarySource = src;
      }

      if (sources.length === 0) return;

      activeSourcesRef.current = sources;
      startCtxTimeRef.current = ctx.currentTime - clampedOffset;
      offsetSecRef.current = clampedOffset;
      setIsPlaying(true);

      if (primarySource) {
        primarySource.onended = () => {
          const elapsed = ctx.currentTime - startCtxTimeRef.current;
          if (elapsed >= durationRef.current - 0.15) {
            stopPlaybackNodes();
            offsetSecRef.current = 0;
            setCurrentTime(0);
            setIsPlaying(false);
          }
        };
      }
    },
    [compareMode, controls, stems, stopPlaybackNodes],
  );

  const handleTogglePlay = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (isPlaying) {
      offsetSecRef.current = Math.min(durationRef.current, ctx.currentTime - startCtxTimeRef.current);
      setCurrentTime(offsetSecRef.current);
      stopPlaybackNodes();
      setIsPlaying(false);
    } else {
      void startPlaybackAt(offsetSecRef.current);
    }
  }, [isPlaying, startPlaybackAt, stopPlaybackNodes]);

  const handleStop = useCallback(() => {
    stopPlaybackNodes();
    offsetSecRef.current = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  }, [stopPlaybackNodes]);

  const handleScrub = useCallback(
    (nextSec: number) => {
      offsetSecRef.current = nextSec;
      setCurrentTime(nextSec);
      if (isPlaying) {
        void startPlaybackAt(nextSec);
      }
    },
    [isPlaying, startPlaybackAt],
  );

  // Waveform + Retro Win95 VU Meter canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const freqBins = new Uint8Array(64);
    const drawFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx2d.fillStyle = '#0e1418';
      ctx2d.fillRect(0, 0, w, h);

      // Subtle retro oscilloscope grid
      ctx2d.strokeStyle = 'rgba(0, 210, 120, 0.14)';
      ctx2d.lineWidth = 1;
      for (let x = 0; x < w; x += 24) {
        ctx2d.beginPath();
        ctx2d.moveTo(x, 0);
        ctx2d.lineTo(x, h);
        ctx2d.stroke();
      }
      ctx2d.beginPath();
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();

      let activeSec = offsetSecRef.current;
      if (isPlaying && audioCtxRef.current) {
        activeSec = Math.min(
          durationRef.current,
          Math.max(0, audioCtxRef.current.currentTime - startCtxTimeRef.current),
        );
        setCurrentTime(activeSec);
      }

      const progressRatio = durationRef.current > 0 ? activeSec / durationRef.current : 0;

      // Draw precomputed waveform peaks
      if (waveformPeaks && waveformPeaks.length > 0) {
        const barW = w / waveformPeaks.length;
        for (let i = 0; i < waveformPeaks.length; i += 1) {
          const amp = Math.max(0.04, waveformPeaks[i]);
          const barH = amp * (h * 0.72);
          const x = i * barW;
          const played = i / waveformPeaks.length <= progressRatio;
          ctx2d.fillStyle = played
            ? compareMode === 'original'
              ? '#f59e0b'
              : '#00e676'
            : '#2c5e54';
          ctx2d.fillRect(x, (h - barH) / 2, Math.max(1, barW - 1), barH);
        }
      }

      // Live VU spectrum overlay at bottom when playing
      if (isPlaying && analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqBins);
        const vuCols = 24;
        const colW = w / vuCols;
        for (let i = 0; i < vuCols; i += 1) {
          const level = freqBins[i] / 255;
          const segs = Math.round(level * 8);
          for (let s = 0; s < segs; s += 1) {
            ctx2d.fillStyle = s >= 6 ? '#ef4444' : s >= 4 ? '#facc15' : '#22c55e';
            ctx2d.fillRect(i * colW + 2, h - (s + 1) * 4, Math.max(2, colW - 4), 2.5);
          }
        }
      }

      // Playhead cursor
      const cursorX = Math.round(progressRatio * w);
      ctx2d.fillStyle = '#ffffff';
      ctx2d.fillRect(cursorX, 0, 2, h);

      if (isPlaying) {
        rafRef.current = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, waveformPeaks, compareMode, currentTime]);

  const updateTrack = (stemId: string, patch: Partial<TrackControlState>) => {
    setControls((prev) => ({
      ...prev,
      [stemId]: { ...(prev[stemId] ?? { volume: 1, muted: false, solo: false }), ...patch },
    }));
  };

  const getStemAsFile = useCallback(
    async (stem: ReadyStemAsset): Promise<File> => {
      const existing = stemBlobsRef.current.get(stem.id) ?? stem.blob;
      const blob = existing ?? (await fetchStemBlob(stem.downloadUrl));
      stemBlobsRef.current.set(stem.id, blob);
      const name = buildStemFileName(originalFile?.name || 'nl_audio', stem.id, stem.mimeType || blob.type);
      return new File([blob], name, { type: stem.mimeType || blob.type || 'audio/wav' });
    },
    [originalFile?.name],
  );

  const handleDownloadStem = async (stem: ReadyStemAsset) => {
    try {
      const file = await getStemAsFile(stem);
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setDecodeError('تعذر تنزيل المسار الصوتي.');
    }
  };

  const handleDownloadZip = async () => {
    if (stems.length === 0 || zipping) return;
    setZipping(true);
    try {
      const entries = [];
      for (const stem of stems) {
        const file = await getStemAsFile(stem);
        const bytes = new Uint8Array(await file.arrayBuffer());
        entries.push({ filename: file.name, content: bytes });
      }
      const zipBlob = buildZipBlob(entries);
      const base = (originalFile?.name || 'nl_stems').replace(/\.[^.]+$/, '');
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}_stems.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setDecodeError('تعذر إنشاء ملف ZIP لجميع المسارات.');
    } finally {
      setZipping(false);
    }
  };

  const triggerHandoffForStem = async (
    target: 'sub' | 'voiceCloning' | 'audioLab',
    stem: ReadyStemAsset,
  ) => {
    try {
      setHandoffNotice(`جارٍ تجهيز المسار «${stem.labelAr || stem.label}» للانتقال...`);
      const file = await getStemAsFile(stem);
      stopPlaybackNodes();
      setIsPlaying(false);
      if (target === 'sub') {
        onHandoffToSub(file, stem);
      } else if (target === 'voiceCloning') {
        onHandoffToVoiceCloning(file, stem);
      } else {
        onHandoffToAudioLab(file, stem);
      }
    } catch {
      setHandoffNotice('تعذر نقل المسار إلى الاستوديو المستهدف.');
    }
  };

  const hasAudio = Boolean(originalFile || stems.length > 0);
  const canCompare = Boolean(originalFile && stems.length > 0);

  return (
    <section className="vr-window flex flex-col" aria-label="المازج الصوتي والمخرجات">
      <div className="vr-titlebar">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="vr-display-font text-[10px] sm:text-[11px] truncate">
            STEM_MIXER.EXE — الاستوديو والمازج المتزامن
          </span>
        </div>
        {providerLabel && (
          <span className="vr-mono-font text-sm bg-[#000044] px-2 py-0.5 text-[#aefeff] shrink-0">
            {providerLabel.toUpperCase()}
          </span>
        )}
      </div>

      <div className="p-3 sm:p-4 flex flex-col gap-3">
        {/* Waveform + Retro VU Display */}
        <div className="vr-inset p-1.5 bg-[#0e1418]">
          <canvas
            ref={canvasRef}
            width={640}
            height={118}
            className="w-full h-[112px] block cursor-pointer"
            onClick={(e) => {
              if (duration <= 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              handleScrub(ratio * duration);
            }}
            aria-label="الموجة الصوتية ومقياس الإشارة"
          />
        </div>

        {/* Transport & A/B Compare Toolbar */}
        <div className="vr-groupbox flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="vr-btn vr-btn-primary"
              disabled={!hasAudio || isDecoding}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل متزامن'}
            >
              {isDecoding ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}</span>
            </button>

            <button
              type="button"
              className="vr-btn"
              disabled={!hasAudio || isDecoding}
              onClick={handleStop}
              aria-label="إيقاف"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              <span>إيقاف</span>
            </button>

            {/* A/B Instant Compare */}
            <button
              type="button"
              className={`vr-btn ${compareMode === 'original' ? 'vr-btn-pressed' : ''}`}
              disabled={!canCompare || isDecoding}
              aria-pressed={compareMode === 'original'}
              onClick={() =>
                setCompareMode((prev) => (prev === 'output' ? 'original' : 'output'))
              }
            >
              <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
              <span>
                {compareMode === 'original' ? 'A: الصوت الأصلي' : 'B: النتيجة المعالجة'}
              </span>
            </button>
          </div>

          <div
            className="vr-inset px-3 py-1 vr-mono-font text-lg leading-none"
            dir="ltr"
            aria-live="off"
          >
            {formatTimecode(currentTime)} / {formatTimecode(duration)}
          </div>
        </div>

        {/* Timeline Scrubber */}
        {duration > 0 && (
          <div className="flex items-center gap-2" dir="ltr">
            <input
              type="range"
              min={0}
              max={duration}
              step={0.05}
              value={currentTime}
              onChange={(e) => handleScrub(Number(e.target.value))}
              className="vr-slider"
              aria-label="شريط التمرير الزمني"
            />
          </div>
        )}

        {decodeError && (
          <div className="vr-inset p-2.5 text-sm font-bold text-[#990000]" role="alert">
            {decodeError}
          </div>
        )}

        {/* Stem Tracks List */}
        {stems.length === 0 ? (
          <div className="vr-inset p-5 text-center flex flex-col items-center gap-2">
            <Headphones className="w-8 h-8 text-[#000080]" aria-hidden="true" />
            <p className="font-bold text-[#1A1A1A] m-0">
              {originalFile
                ? 'الملف جاهز للمعاينة — اختر الوضع ثم اضغط «بدء المعالجة»'
                : 'ارفع ملفاً صوتياً في نافذة التحكم لعزل الصوت أو تنقيته ومزج المسارات هنا.'}
            </p>
            <p className="text-sm text-[#404040] m-0">
              يدعم المازج التشغيل المتزامن للمسارات، والمقارنة الفورية A/B، والتصدير بصيغة WAV 16-bit أو ZIP.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1A1A1A] m-0">
                المسارات الناتجة ({stems.length})
              </h3>
              <button
                type="button"
                className="vr-btn"
                disabled={zipping}
                onClick={() => void handleDownloadZip()}
              >
                {zipping ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Archive className="w-4 h-4" aria-hidden="true" />
                )}
                <span>تنزيل الكل (ZIP)</span>
              </button>
            </div>

            {stems.map((stem) => {
              const ctrl = controls[stem.id] ?? { volume: 1, muted: false, solo: false };
              const pct = Math.round(ctrl.volume * 100);
              return (
                <div
                  key={stem.id}
                  className="vr-inset-chrome p-2.5 flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-[#1A1A1A] truncate">
                        {stem.labelAr || stem.label}
                      </span>
                      <span className="vr-mono-font text-sm px-1.5 bg-white border border-[#808080] text-[#404040]">
                        {stem.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className={`vr-btn min-w-[44px] px-2.5 ${ctrl.muted ? 'vr-btn-pressed' : ''}`}
                        aria-pressed={ctrl.muted}
                        onClick={() => updateTrack(stem.id, { muted: !ctrl.muted })}
                        title="كتم المسار (Mute)"
                      >
                        {ctrl.muted ? (
                          <VolumeX className="w-4 h-4 text-[#990000]" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>M</span>
                      </button>

                      <button
                        type="button"
                        className={`vr-btn min-w-[44px] px-2.5 ${ctrl.solo ? 'vr-btn-pressed' : ''}`}
                        aria-pressed={ctrl.solo}
                        onClick={() => updateTrack(stem.id, { solo: !ctrl.solo })}
                        title="تشغيل منفرد (Solo)"
                      >
                        <span>S</span>
                      </button>

                      <button
                        type="button"
                        className="vr-btn px-3"
                        onClick={() => void handleDownloadStem(stem)}
                        title={`تنزيل ${stem.labelAr || stem.label}`}
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>تنزيل</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2" dir="ltr">
                    <span className="vr-mono-font text-base w-12 text-right text-[#1A1A1A]">
                      {pct}%
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.01}
                      value={ctrl.volume}
                      onChange={(e) =>
                        updateTrack(stem.id, { volume: Number(e.target.value) })
                      }
                      className="vr-slider"
                      aria-label={`مستوى صوت ${stem.labelAr || stem.label}`}
                    />
                  </div>

                  {/* 3 Per-Stem Cross-Studio Handoff Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1 border-t border-[#808080]/50">
                    <button
                      type="button"
                      className="vr-btn text-xs py-1.5"
                      onClick={() => void triggerHandoffForStem('sub', stem)}
                    >
                      <Captions className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>أرسل للترجمة /sub</span>
                    </button>
                    <button
                      type="button"
                      className="vr-btn text-xs py-1.5"
                      onClick={() => void triggerHandoffForStem('voiceCloning', stem)}
                    >
                      <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>أرسل لاستنساخ الصوت /voice-cloning</span>
                    </button>
                    <button
                      type="button"
                      className="vr-btn text-xs py-1.5"
                      onClick={() => void triggerHandoffForStem('audioLab', stem)}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>افتح في SoundCraft /audio-lab</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {handoffNotice && (
              <div className="vr-inset px-2.5 py-1.5 text-xs font-bold text-[#000080]">
                {handoffNotice}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default Win95StemMixer;
