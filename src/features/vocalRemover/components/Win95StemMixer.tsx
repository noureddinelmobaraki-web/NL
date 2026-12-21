/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Win95StemMixer — Instant Streaming Synchronized Multi-Track Stem Mixer
 * - Streams original + processed stems via native `<audio>` elements (HTTP Range 206)
 *   wired into a shared Web Audio `AudioContext` (`createMediaElementSource -> GainNode -> Bus -> Analyser`).
 * - Glitch-free A/B Instant Compare (Original vs Processed Mix) via GainNode crossfade.
 * - Master-clock drift correction (250ms) + multi-element buffering coordinator (`waiting`/`canplay`).
 * - Decoupled one-time waveform extraction on `[originalFile]` with immediate temporary AudioContext cleanup.
 * - Zero-RAM direct `<a download>` per-stem downloads; lazy `fetchStemBlob` ONLY for ZIP & Cross-Studio Handoffs.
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
import {
  buildStemDirectDownloadUrl,
  fetchStemBlob,
  resolveStemDownloadUrl,
} from '../vocalRemoverClient';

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

interface MediaTrackNode {
  key: string;
  isOriginal: boolean;
  audioEl: HTMLAudioElement;
  sourceNode: MediaElementAudioSourceNode;
  gainNode: GainNode;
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
  const base = (baseFileName || 'nl_audio')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]+/g, '_');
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
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [compareMode, setCompareMode] = useState<'output' | 'original'>('output');
  const [zipping, setZipping] = useState(false);
  const [handoffNotice, setHandoffNotice] = useState<string | null>(null);
  const [controls, setControls] = useState<Record<string, TrackControlState>>({});
  const [waveformPeaks, setWaveformPeaks] = useState<Float32Array | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const outputBusGainRef = useRef<GainNode | null>(null);
  const originalBusGainRef = useRef<GainNode | null>(null);

  const tracksRef = useRef<MediaTrackNode[]>([]);
  const masterTrackRef = useRef<MediaTrackNode | null>(null);
  const originalObjectUrlRef = useRef<string | null>(null);
  const stemBlobsRef = useRef<Map<string, Blob>>(new Map());

  const wantPlayingRef = useRef<boolean>(false);
  const waitingTracksRef = useRef<Set<string>>(new Set());
  const playheadSecRef = useRef<number>(0);
  const durationRef = useRef<number>(0);
  const lastUiTimeSyncRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const driftIntervalRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controlsRef = useRef<Record<string, TrackControlState>>({});
  const compareModeRef = useRef<'output' | 'original'>('output');

  const stemKey = useMemo(
    () => stems.map((s) => `${s.id}:${s.objectUrl || s.downloadUrl}`).join('|'),
    [stems],
  );

  useEffect(() => {
    controlsRef.current = controls;
  }, [controls]);

  useEffect(() => {
    compareModeRef.current = compareMode;
  }, [compareMode]);

  // Reset per-stem controls when stem list changes
  useEffect(() => {
    const next: Record<string, TrackControlState> = {};
    for (const s of stems) {
      next[s.id] = { volume: 1, muted: false, solo: false };
    }
    setControls(next);
    controlsRef.current = next;
    setCompareMode('output');
    compareModeRef.current = 'output';
    setHandoffNotice(null);
  }, [stemKey, stems]);

  // Real-time gain update whenever Mute / Solo / Volume / A-B Compare changes
  const applyMixerGains = useCallback(
    (nextControls: Record<string, TrackControlState>, mode: 'output' | 'original') => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const now = ctx.currentTime;
      const anySolo = Object.values(nextControls).some((c) => c.solo);
      const hasStems = stems.length > 0;

      for (const track of tracksRef.current) {
        if (track.isOriginal) continue;
        const ctrl = nextControls[track.key] ?? { volume: 1, muted: false, solo: false };
        const effective = ctrl.muted || (anySolo && !ctrl.solo) ? 0 : ctrl.volume;
        track.gainNode.gain.setTargetAtTime(effective, now, 0.015);
      }

      if (originalBusGainRef.current) {
        const target = !hasStems || mode === 'original' ? 1 : 0;
        originalBusGainRef.current.gain.setTargetAtTime(target, now, 0.018);
      }
      if (outputBusGainRef.current) {
        const target = hasStems && mode === 'output' ? 1 : 0;
        outputBusGainRef.current.gain.setTargetAtTime(target, now, 0.018);
      }
    },
    [stems.length],
  );

  useEffect(() => {
    applyMixerGains(controls, compareMode);
  }, [controls, compareMode, applyMixerGains]);

  const stopDriftTimer = useCallback(() => {
    if (driftIntervalRef.current !== null) {
      window.clearInterval(driftIntervalRef.current);
      driftIntervalRef.current = null;
    }
  }, []);

  const teardownStreamingGraph = useCallback(() => {
    stopDriftTimer();
    wantPlayingRef.current = false;
    waitingTracksRef.current.clear();

    for (const track of tracksRef.current) {
      try {
        track.audioEl.pause();
        track.audioEl.onloadedmetadata = null;
        track.audioEl.onwaiting = null;
        track.audioEl.oncanplay = null;
        track.audioEl.onplaying = null;
        track.audioEl.onended = null;
        track.audioEl.onerror = null;
        track.audioEl.removeAttribute('src');
        track.audioEl.load();
      } catch {
        // ignore element cleanup errors
      }
      try {
        track.sourceNode.disconnect();
        track.gainNode.disconnect();
      } catch {
        // ignore graph disconnect errors
      }
    }
    tracksRef.current = [];
    masterTrackRef.current = null;

    if (originalObjectUrlRef.current) {
      URL.revokeObjectURL(originalObjectUrlRef.current);
      originalObjectUrlRef.current = null;
    }
  }, [stopDriftTimer]);

  // Decoupled one-time waveform extraction on [originalFile] only (with immediate temp AudioContext close)
  useEffect(() => {
    let cancelled = false;
    if (!originalFile) {
      setWaveformPeaks(null);
      return;
    }

    const extractPeaks = async () => {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      let tempCtx: AudioContext | null = null;
      try {
        const bytes = await originalFile.arrayBuffer();
        if (cancelled) return;
        tempCtx = new AudioCtx();
        const decoded = await tempCtx.decodeAudioData(bytes.slice(0));
        if (cancelled) return;

        if (decoded.duration > 0 && durationRef.current <= 0) {
          durationRef.current = decoded.duration;
          setDuration(decoded.duration);
        }

        const channel = decoded.getChannelData(0);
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
        if (!cancelled) {
          setWaveformPeaks(peaks);
        }
      } catch {
        // Waveform preview is purely decorative; streaming playback still works via <audio>
      } finally {
        if (tempCtx && tempCtx.state !== 'closed') {
          void tempCtx.close().catch(() => undefined);
        }
      }
    };

    void extractPeaks();
    return () => {
      cancelled = true;
    };
  }, [originalFile]);

  // Build streaming <audio> graph whenever originalFile or stems change (zero full-blob decoding)
  useEffect(() => {
    teardownStreamingGraph();
    stemBlobsRef.current.clear();
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError(null);
    playheadSecRef.current = 0;
    setCurrentTime(0);

    if (!originalFile && stems.length === 0) {
      durationRef.current = 0;
      setDuration(0);
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setPlaybackError('Web Audio API is not supported in this browser.');
      return;
    }

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;

    if (!analyserRef.current) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;
    }
    const analyser = analyserRef.current;

    if (!outputBusGainRef.current) {
      const outputBus = ctx.createGain();
      outputBus.connect(analyser);
      outputBusGainRef.current = outputBus;
    }
    if (!originalBusGainRef.current) {
      const originalBus = ctx.createGain();
      originalBus.connect(analyser);
      originalBusGainRef.current = originalBus;
    }

    const nextTracks: MediaTrackNode[] = [];

    const registerMediaTrack = (
      key: string,
      srcUrl: string,
      isOriginal: boolean,
      targetBus: GainNode,
    ): MediaTrackNode => {
      const audioEl = document.createElement('audio');
      // CRITICAL: crossOrigin MUST be set strictly BEFORE setting .src
      audioEl.crossOrigin = 'anonymous';
      audioEl.preload = 'auto';
      audioEl.src = srcUrl;

      const sourceNode = ctx.createMediaElementSource(audioEl);
      const gainNode = ctx.createGain();
      gainNode.gain.value = 1;
      sourceNode.connect(gainNode);
      gainNode.connect(targetBus);

      audioEl.onloadedmetadata = () => {
        if (audioCtxRef.current !== ctx) return;
        if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          const nextDur = Math.max(durationRef.current, audioEl.duration);
          durationRef.current = nextDur;
          setDuration(nextDur);
        }
      };

      audioEl.onwaiting = () => {
        if (audioCtxRef.current !== ctx) return;
        if (!wantPlayingRef.current) return;
        waitingTracksRef.current.add(key);
        setIsBuffering(true);
        // Pause sibling tracks so none drift ahead while one stream buffers
        for (const t of tracksRef.current) {
          if (t.key !== key && !t.audioEl.paused) {
            t.audioEl.pause();
          }
        }
      };

      const onTrackReady = () => {
        if (audioCtxRef.current !== ctx) return;
        if (!waitingTracksRef.current.has(key)) return;
        waitingTracksRef.current.delete(key);
        if (waitingTracksRef.current.size === 0) {
          setIsBuffering(false);
          if (wantPlayingRef.current) {
            const masterTime = masterTrackRef.current?.audioEl.currentTime ?? playheadSecRef.current;
            for (const t of tracksRef.current) {
              if (Math.abs(t.audioEl.currentTime - masterTime) > 0.035) {
                try {
                  t.audioEl.currentTime = masterTime;
                } catch {
                  // ignore seek error on unloaded track
                }
              }
              t.audioEl.playbackRate = 1.0;
              void t.audioEl.play().catch(() => undefined);
            }
          }
        }
      };

      audioEl.oncanplay = onTrackReady;
      audioEl.onplaying = onTrackReady;

      audioEl.onerror = () => {
        if (audioCtxRef.current !== ctx) return;
        if (wantPlayingRef.current) {
          setPlaybackError('Could not stream one of the audio tracks. Try downloading directly.');
        }
      };

      return { key, isOriginal, audioEl, sourceNode, gainNode };
    };

    if (originalFile) {
      const objUrl = URL.createObjectURL(originalFile);
      originalObjectUrlRef.current = objUrl;
      nextTracks.push(registerMediaTrack('__original__', objUrl, true, originalBusGainRef.current));
    }

    for (const stem of stems) {
      if (stem.blob) {
        stemBlobsRef.current.set(stem.id, stem.blob);
      }
      const streamUrl = stem.objectUrl || resolveStemDownloadUrl(stem.downloadUrl);
      nextTracks.push(registerMediaTrack(stem.id, streamUrl, false, outputBusGainRef.current));
    }

    tracksRef.current = nextTracks;
    const master =
      nextTracks.find((t) => !t.isOriginal) ?? nextTracks.find((t) => t.isOriginal) ?? null;
    masterTrackRef.current = master;

    if (master) {
      master.audioEl.onended = () => {
        if (audioCtxRef.current !== ctx) return;
        wantPlayingRef.current = false;
        stopDriftTimer();
        for (const t of tracksRef.current) {
          t.audioEl.pause();
          t.audioEl.playbackRate = 1.0;
          try {
            t.audioEl.currentTime = 0;
          } catch {
            // ignore
          }
        }
        playheadSecRef.current = 0;
        setCurrentTime(0);
        setIsPlaying(false);
        setIsBuffering(false);
      };
    }

    applyMixerGains(controlsRef.current, compareModeRef.current);

    return () => {
      teardownStreamingGraph();
    };
  }, [originalFile, stemKey, stems, applyMixerGains, stopDriftTimer, teardownStreamingGraph]);

  // Cleanup AudioContext and bound nodes on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      teardownStreamingGraph();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
      audioCtxRef.current = null;
      analyserRef.current = null;
      outputBusGainRef.current = null;
      originalBusGainRef.current = null;
    };
  }, [teardownStreamingGraph]);

  // 120ms master-clock drift correction while playing
  const startDriftTimer = useCallback(() => {
    stopDriftTimer();
    driftIntervalRef.current = window.setInterval(() => {
      if (!wantPlayingRef.current || waitingTracksRef.current.size > 0) return;
      const master = masterTrackRef.current;
      if (!master || master.audioEl.paused) return;
      const masterTime = master.audioEl.currentTime;

      for (const track of tracksRef.current) {
        if (track === master || track.audioEl.paused) continue;
        if (track.audioEl.readyState < 2) continue;
        const drift = track.audioEl.currentTime - masterTime;
        const absDrift = Math.abs(drift);
        if (absDrift < 0.010) {
          track.audioEl.playbackRate = 1.0;
        } else if (absDrift < 0.035) {
          track.audioEl.playbackRate = drift > 0 ? 0.985 : 1.015;
        } else {
          try {
            track.audioEl.currentTime = masterTime;
          } catch {
            // ignore
          }
          track.audioEl.playbackRate = 1.0;
        }
      }
    }, 120);
  }, [stopDriftTimer]);

  const waitForTrackReady = (audioEl: HTMLAudioElement, timeoutMs = 4000): Promise<void> => {
    if (audioEl.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        audioEl.removeEventListener('canplay', done);
        audioEl.removeEventListener('loadeddata', done);
        audioEl.removeEventListener('error', done);
        resolve();
      };
      const timer = window.setTimeout(done, timeoutMs);
      audioEl.addEventListener('canplay', done, { once: true });
      audioEl.addEventListener('loadeddata', done, { once: true });
      audioEl.addEventListener('error', done, { once: true });
    });
  };

  const startPlaybackAt = useCallback(
    async (seekSec: number) => {
      const ctx = audioCtxRef.current;
      const tracks = tracksRef.current;
      if (!ctx || tracks.length === 0) return;

      setPlaybackError(null);
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const maxTarget = durationRef.current > 0 ? Math.max(0, durationRef.current - 0.05) : seekSec;
      const clampedSeek = Math.max(0, Math.min(seekSec, maxTarget));
      playheadSecRef.current = clampedSeek;
      setCurrentTime(clampedSeek);

      wantPlayingRef.current = true;
      waitingTracksRef.current.clear();
      setIsBuffering(true);

      for (const track of tracks) {
        track.audioEl.preload = 'auto';
        track.audioEl.playbackRate = 1.0;
        if (Math.abs(track.audioEl.currentTime - clampedSeek) > 0.035) {
          try {
            track.audioEl.currentTime = clampedSeek;
          } catch {
            // Some browsers reject seek before metadata is loaded
          }
        }
      }

      // Wait for all tracks to reach HAVE_FUTURE_DATA (with safe 4s fallback for 200-only streams)
      await Promise.all(tracks.map((t) => waitForTrackReady(t.audioEl, 4000)));
      if (!wantPlayingRef.current || audioCtxRef.current !== ctx) {
        setIsBuffering(false);
        return;
      }

      applyMixerGains(controlsRef.current, compareModeRef.current);

      for (const track of tracks) {
        track.audioEl.muted = false;
      }

      try {
        await Promise.all(tracks.map((t) => t.audioEl.play()));
        setIsBuffering(false);
        setIsPlaying(true);
        startDriftTimer();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsBuffering(false);
        setIsPlaying(false);
        wantPlayingRef.current = false;
        setPlaybackError('Could not start synchronized playback. Click Play again to retry.');
      }
    },
    [applyMixerGains, startDriftTimer],
  );

  const handleTogglePlay = useCallback(() => {
    if (tracksRef.current.length === 0) return;
    if (isPlaying || wantPlayingRef.current) {
      wantPlayingRef.current = false;
      stopDriftTimer();
      const master = masterTrackRef.current;
      if (master) {
        playheadSecRef.current = master.audioEl.currentTime;
        setCurrentTime(playheadSecRef.current);
      }
      for (const track of tracksRef.current) {
        track.audioEl.pause();
        track.audioEl.playbackRate = 1.0;
      }
      setIsPlaying(false);
      setIsBuffering(false);
    } else {
      // Synchronously unlock AudioContext and HTMLAudioElements inside the user gesture (iOS Safari)
      const ctx = audioCtxRef.current;
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      for (const track of tracksRef.current) {
        if (track.audioEl.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
          track.audioEl.muted = true;
          const p = track.audioEl.play();
          if (p && typeof p.then === 'function') {
            void p
              .then(() => {
                if (!wantPlayingRef.current) {
                  track.audioEl.pause();
                }
                track.audioEl.muted = false;
              })
              .catch(() => {
                track.audioEl.muted = false;
              });
          } else {
            track.audioEl.muted = false;
          }
        }
      }
      void startPlaybackAt(playheadSecRef.current);
    }
  }, [isPlaying, startPlaybackAt, stopDriftTimer]);

  const handleStop = useCallback(() => {
    wantPlayingRef.current = false;
    stopDriftTimer();
    waitingTracksRef.current.clear();
    for (const track of tracksRef.current) {
      track.audioEl.pause();
      track.audioEl.playbackRate = 1.0;
      try {
        track.audioEl.currentTime = 0;
      } catch {
        // ignore
      }
    }
    playheadSecRef.current = 0;
    setCurrentTime(0);
    setIsPlaying(false);
    setIsBuffering(false);
  }, [stopDriftTimer]);

  const handleScrub = useCallback(
    (nextSec: number) => {
      const clamped = Math.max(0, Math.min(nextSec, durationRef.current || nextSec));
      playheadSecRef.current = clamped;
      setCurrentTime(clamped);
      if (isPlaying || wantPlayingRef.current) {
        for (const track of tracksRef.current) {
          track.audioEl.pause();
        }
        void startPlaybackAt(clamped);
      } else {
        for (const track of tracksRef.current) {
          try {
            track.audioEl.currentTime = clamped;
            track.audioEl.playbackRate = 1.0;
          } catch {
            // ignore
          }
        }
      }
    },
    [isPlaying, startPlaybackAt],
  );

  const canvasMetricsRef = useRef<{ w: number; h: number; dpr: number }>({
    w: 640,
    h: 112,
    dpr: 1,
  });
  const [canvasResizeTick, setCanvasResizeTick] = useState(0);

  // Sync waveform canvas backing buffer with CSS size * Math.min(dpr, 2) via ResizeObserver
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(1, Math.round(rect.width || canvas.clientWidth || 640));
      const cssH = Math.max(1, Math.round(rect.height || canvas.clientHeight || 112));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(cssW * dpr));
      const targetH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      canvasMetricsRef.current = { w: cssW, h: cssH, dpr };
      setCanvasResizeTick((v) => v + 1);
    };

    syncCanvasSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  // Waveform + Retro Win95 VU Meter canvas render loop (ref-driven playhead; NO currentTime in deps)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const freqBins = new Uint8Array(64);
    const drawFrame = () => {
      const { w, h, dpr } = canvasMetricsRef.current;
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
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

      const master = masterTrackRef.current;
      if (isPlaying && master && !master.audioEl.paused) {
        const activeSec = master.audioEl.currentTime;
        playheadSecRef.current = activeSec;
        const nowMs = performance.now();
        if (nowMs - lastUiTimeSyncRef.current >= 100) {
          lastUiTimeSyncRef.current = nowMs;
          setCurrentTime(activeSec);
        }
      }

      const activeSec = playheadSecRef.current;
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
  }, [isPlaying, waveformPeaks, compareMode, duration, canvasResizeTick]);

  // Repaint static canvas immediately on manual scrub while paused
  useEffect(() => {
    if (isPlaying) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const { w, h, dpr } = canvasMetricsRef.current;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.fillStyle = '#0e1418';
    ctx2d.fillRect(0, 0, w, h);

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

    const progressRatio = durationRef.current > 0 ? playheadSecRef.current / durationRef.current : 0;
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
    const cursorX = Math.round(progressRatio * w);
    ctx2d.fillStyle = '#ffffff';
    ctx2d.fillRect(cursorX, 0, 2, h);
  }, [currentTime, isPlaying, waveformPeaks, compareMode, canvasResizeTick]);

  const updateTrack = (stemId: string, patch: Partial<TrackControlState>) => {
    setControls((prev) => ({
      ...prev,
      [stemId]: { ...(prev[stemId] ?? { volume: 1, muted: false, solo: false }), ...patch },
    }));
  };

  // Lazy blob fetch ONLY for ZIP archive creation and Cross-Studio Handoffs
  const getStemAsFile = useCallback(
    async (stem: ReadyStemAsset): Promise<File> => {
      const existing = stemBlobsRef.current.get(stem.id) ?? stem.blob;
      const blob = existing ?? (await fetchStemBlob(stem.downloadUrl));
      stemBlobsRef.current.set(stem.id, blob);
      const name = buildStemFileName(
        originalFile?.name || 'nl_audio',
        stem.id,
        stem.mimeType || blob.type,
      );
      return new File([blob], name, { type: stem.mimeType || blob.type || 'audio/wav' });
    },
    [originalFile?.name],
  );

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
      setPlaybackError('Could not build the ZIP archive for all stems.');
    } finally {
      setZipping(false);
    }
  };

  const triggerHandoffForStem = async (
    target: 'sub' | 'voiceCloning' | 'audioLab',
    stem: ReadyStemAsset,
  ) => {
    try {
      setHandoffNotice(`Preparing "${stem.label || stem.id}" for studio handoff...`);
      const file = await getStemAsFile(stem);
      handleStop();
      if (target === 'sub') {
        onHandoffToSub(file, stem);
      } else if (target === 'voiceCloning') {
        onHandoffToVoiceCloning(file, stem);
      } else {
        onHandoffToAudioLab(file, stem);
      }
    } catch {
      setHandoffNotice('Could not transfer the stem to the target studio.');
    }
  };

  const hasAudio = Boolean(originalFile || stems.length > 0);
  const canCompare = Boolean(originalFile && stems.length > 0);

  return (
    <section className="vr-window flex flex-col" aria-label="Studio Output and Stem Mixer">
      <div className="vr-titlebar">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="vr-display-font text-[10px] sm:text-[11px] truncate">
            STEM_MIXER.EXE — Studio &amp; Multi-Track Mixer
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
            aria-label="Audio waveform and live VU meter"
          />
        </div>

        {/* Transport & A/B Compare Toolbar */}
        <div className="vr-groupbox flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="vr-btn vr-btn-primary"
              disabled={!hasAudio}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play synchronized stems'}
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isBuffering ? 'Buffering...' : isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              className="vr-btn"
              disabled={!hasAudio}
              onClick={handleStop}
              aria-label="Stop"
            >
              <Square className="w-4 h-4" aria-hidden="true" />
              <span>Stop</span>
            </button>

            {/* A/B Instant Compare */}
            <button
              type="button"
              className={`vr-btn ${compareMode === 'original' ? 'vr-btn-pressed' : ''}`}
              disabled={!canCompare}
              aria-pressed={compareMode === 'original'}
              onClick={() =>
                setCompareMode((prev) => (prev === 'output' ? 'original' : 'output'))
              }
            >
              <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
              <span>
                {compareMode === 'original' ? 'A: Original Audio' : 'B: Processed Mix'}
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
              className="vr-slider min-w-0 flex-1"
              aria-label="Timeline scrubber"
            />
          </div>
        )}

        {playbackError && (
          <div className="vr-inset p-2.5 text-sm font-bold text-[#990000]" role="alert">
            {playbackError}
          </div>
        )}

        {/* Stem Tracks List */}
        {stems.length === 0 ? (
          <div className="vr-inset p-5 text-center flex flex-col items-center gap-2">
            <Headphones className="w-8 h-8 text-[#000080]" aria-hidden="true" />
            <p className="font-bold text-[#1A1A1A] m-0">
              {originalFile
                ? 'Audio ready for preview — choose a mode and press Start Processing'
                : 'Drop or select an audio file in the Control Deck to separate, clean, or master tracks.'}
            </p>
            <p className="text-sm text-[#404040] m-0">
              Supports instant streaming playback, A/B compare, lossless WAV/FLAC export, and ZIP bundles.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1A1A1A] m-0">
                Output Stems ({stems.length})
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
                <span>Download All (ZIP)</span>
              </button>
            </div>

            {stems.map((stem) => {
              const ctrl = controls[stem.id] ?? { volume: 1, muted: false, solo: false };
              const pct = Math.round(ctrl.volume * 100);
              const directHref = stem.objectUrl || buildStemDirectDownloadUrl(stem.downloadUrl);
              const downloadName = buildStemFileName(
                originalFile?.name || 'nl_audio',
                stem.id,
                stem.mimeType,
              );

              return (
                <div
                  key={stem.id}
                  className="vr-inset-chrome p-2.5 flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-[#1A1A1A] truncate">
                        {stem.label || stem.id}
                      </span>
                      <span className="vr-mono-font text-sm px-1.5 bg-white border border-[#808080] text-[#404040]">
                        {guessExtension(stem.mimeType).toUpperCase()}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className={`vr-btn min-w-[44px] px-2.5 ${ctrl.muted ? 'vr-btn-pressed' : ''}`}
                        aria-pressed={ctrl.muted}
                        onClick={() => updateTrack(stem.id, { muted: !ctrl.muted })}
                        title="Mute track"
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
                        title="Solo track"
                      >
                        <span>S</span>
                      </button>

                      <a
                        href={directHref}
                        download={downloadName}
                        className="vr-btn px-3 no-underline"
                        title={`Download ${stem.label || stem.id}`}
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>Download</span>
                      </a>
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
                      className="vr-slider min-w-0 flex-1"
                      aria-label={`Volume for ${stem.label || stem.id}`}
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
                      <span>Send to Subtitles (/sub)</span>
                    </button>
                    <button
                      type="button"
                      className="vr-btn text-xs py-1.5"
                      onClick={() => void triggerHandoffForStem('voiceCloning', stem)}
                    >
                      <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Send to Voice Cloning (/voice-cloning)</span>
                    </button>
                    <button
                      type="button"
                      className="vr-btn text-xs py-1.5"
                      onClick={() => void triggerHandoffForStem('audioLab', stem)}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Open in Audio Lab (/audio-lab)</span>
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
