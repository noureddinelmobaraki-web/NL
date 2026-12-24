import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioEnergyFrame } from '../types/editorial.types';
import type { PlaybackBridge } from '../engine/renderEngine';

export interface PlaybackEngineHandle {
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  audioFileName: string | null;
  hasAudio: boolean;
  volume: number;
  setVolume: (v: number) => void;
  loadAudioFile: (file: File) => Promise<void>;
  clearAudio: () => void;
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => Promise<void>;
  seekTo: (sec: number) => void;
  sampleAudioEnergy: () => AudioEnergyFrame;
  getPlaybackBridge: () => PlaybackBridge;
  getAudioFile: () => File | null;
  getCurrentTimeSync: () => number;
  isPlayingSync: () => boolean;
}

export function usePlaybackEngine(fallbackDurationSec: number): PlaybackEngineHandle {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [audioDurationSec, setAudioDurationSec] = useState<number>(0);
  const [audioFileName, setAudioFileName] = useState<string | null>(null);
  const [volume, setVolumeState] = useState<number>(1.0);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioFileRef = useRef<File | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const decodedBufferRef = useRef<AudioBuffer | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const smoothedBeatRef = useRef<number>(0);

  // Virtual clock when no audio file is loaded
  const isPlayingRef = useRef(false);
  const virtualTimeRef = useRef(0);
  const virtualAnchorPerfRef = useRef(0);
  const durationRef = useRef(Math.max(5, fallbackDurationSec));

  const effectiveDuration = audioDurationSec > 0 ? audioDurationSec : Math.max(5, fallbackDurationSec);
  durationRef.current = effectiveDuration;

  const ensureAudioGraph = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!audioElRef.current) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      el.volume = volume;
      audioElRef.current = el;
    }
    if (!audioCtxRef.current) {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtxCtor();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;
      const dest = ctx.createMediaStreamDestination();
      const source = ctx.createMediaElementSource(audioElRef.current);
      source.connect(analyser);
      analyser.connect(ctx.destination);
      analyser.connect(dest);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      mediaDestRef.current = dest;
      sourceNodeRef.current = source;
      freqDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }
  }, [volume]);

  const getCurrentTimeSync = useCallback((): number => {
    const el = audioElRef.current;
    if (el && audioUrlRef.current) {
      return Number.isFinite(el.currentTime) ? el.currentTime : 0;
    }
    if (isPlayingRef.current) {
      const elapsed = (performance.now() - virtualAnchorPerfRef.current) / 1000;
      const t = virtualTimeRef.current + elapsed;
      if (t >= durationRef.current) {
        virtualTimeRef.current = durationRef.current;
        isPlayingRef.current = false;
        setIsPlaying(false);
        return durationRef.current;
      }
      return t;
    }
    return virtualTimeRef.current;
  }, []);

  const isPlayingSync = useCallback((): boolean => {
    const el = audioElRef.current;
    if (el && audioUrlRef.current) {
      return !el.paused && !el.ended;
    }
    return isPlayingRef.current;
  }, []);

  // Sync React currentTime state smoothly for transport UI
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      if (document.hidden) {
        raf = 0;
        return;
      }
      const t = getCurrentTimeSync();
      setCurrentTimeSec((prev) => (Math.abs(prev - t) > 0.03 ? t : prev));
      if (
        (isPlayingRef.current || (audioElRef.current && !audioElRef.current.paused)) &&
        !document.hidden
      ) {
        raf = requestAnimationFrame(loop);
      } else {
        raf = 0;
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      } else if (isPlaying && !raf) {
        raf = requestAnimationFrame(loop);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (isPlaying && !document.hidden) {
      raf = requestAnimationFrame(loop);
    }
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [isPlaying, getCurrentTimeSync]);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    if (audioElRef.current) {
      audioElRef.current.volume = clamped;
    }
  }, []);

  const clearAudio = useCallback(() => {
    const el = audioElRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    decodedBufferRef.current = null;
    audioFileRef.current = null;
    isPlayingRef.current = false;
    virtualTimeRef.current = 0;
    setIsPlaying(false);
    setCurrentTimeSec(0);
    setAudioDurationSec(0);
    setAudioFileName(null);
  }, []);

  const loadAudioFile = useCallback(
    async (file: File) => {
      ensureAudioGraph();
      const el = audioElRef.current;
      if (!el) return;

      el.pause();
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      const url = URL.createObjectURL(file);
      audioUrlRef.current = url;
      audioFileRef.current = file;
      el.src = url;
      el.currentTime = 0;
      setAudioFileName(file.name);
      isPlayingRef.current = false;
      virtualTimeRef.current = 0;
      setIsPlaying(false);
      setCurrentTimeSec(0);

      await new Promise<void>((resolve) => {
        const onMeta = () => {
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setAudioDurationSec(el.duration);
          }
          el.removeEventListener('loadedmetadata', onMeta);
          el.removeEventListener('error', onErr);
          resolve();
        };
        const onErr = () => {
          el.removeEventListener('loadedmetadata', onMeta);
          el.removeEventListener('error', onErr);
          resolve();
        };
        el.addEventListener('loadedmetadata', onMeta);
        el.addEventListener('error', onErr);
        el.load();
      });

      el.onplay = () => {
        isPlayingRef.current = true;
        setIsPlaying(true);
      };
      el.onpause = () => {
        isPlayingRef.current = false;
        setIsPlaying(false);
      };
      el.onended = () => {
        isPlayingRef.current = false;
        setIsPlaying(false);
      };

      // Decode audio buffer in background so WebCodecs + mp4-muxer can mux AAC audio cleanly
      void (async () => {
        try {
          const ab = await file.arrayBuffer();
          const ctx = audioCtxRef.current;
          if (ctx) {
            const decoded = await ctx.decodeAudioData(ab.slice(0));
            decodedBufferRef.current = decoded;
            if (decoded.duration > 0) {
              setAudioDurationSec((prev) => (prev > 0 ? prev : decoded.duration));
            }
          }
        } catch {
          decodedBufferRef.current = null;
        }
      })();
    },
    [ensureAudioGraph]
  );

  const play = useCallback(async () => {
    const el = audioElRef.current;
    if (el && audioUrlRef.current) {
      ensureAudioGraph();
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      if (el.currentTime >= (el.duration || durationRef.current) - 0.05) {
        el.currentTime = 0;
      }
      await el.play();
      isPlayingRef.current = true;
      setIsPlaying(true);
      return;
    }

    // Virtual clock mode (no audio uploaded)
    if (virtualTimeRef.current >= durationRef.current - 0.05) {
      virtualTimeRef.current = 0;
    }
    virtualAnchorPerfRef.current = performance.now();
    isPlayingRef.current = true;
    setIsPlaying(true);
  }, [ensureAudioGraph]);

  const pause = useCallback(() => {
    const el = audioElRef.current;
    if (el && audioUrlRef.current) {
      el.pause();
      isPlayingRef.current = false;
      setIsPlaying(false);
      setCurrentTimeSec(el.currentTime);
      return;
    }
    if (isPlayingRef.current) {
      virtualTimeRef.current = getCurrentTimeSync();
    }
    isPlayingRef.current = false;
    setIsPlaying(false);
    setCurrentTimeSec(virtualTimeRef.current);
  }, [getCurrentTimeSync]);

  const togglePlay = useCallback(async () => {
    if (isPlayingSync()) {
      pause();
    } else {
      await play();
    }
  }, [isPlayingSync, pause, play]);

  const seekTo = useCallback((sec: number) => {
    const clamped = Math.max(0, Math.min(durationRef.current, sec));
    const el = audioElRef.current;
    if (el && audioUrlRef.current) {
      el.currentTime = clamped;
    } else {
      virtualTimeRef.current = clamped;
      virtualAnchorPerfRef.current = performance.now();
    }
    setCurrentTimeSec(clamped);
  }, []);

  const sampleAudioEnergy = useCallback((): AudioEnergyFrame => {
    const analyser = analyserRef.current;
    const data = freqDataRef.current;
    if (analyser && data && audioUrlRef.current && isPlayingSync()) {
      analyser.getByteFrequencyData(data);
      const len = data.length;
      const bassEnd = Math.max(4, Math.floor(len * 0.08));
      const midEnd = Math.max(bassEnd + 4, Math.floor(len * 0.35));

      let bassSum = 0;
      for (let i = 0; i < bassEnd; i++) bassSum += data[i];
      let midSum = 0;
      for (let i = bassEnd; i < midEnd; i++) midSum += data[i];
      let highSum = 0;
      for (let i = midEnd; i < len; i++) highSum += data[i];

      const bass = bassSum / (bassEnd * 255);
      const mid = midSum / ((midEnd - bassEnd) * 255);
      const high = highSum / (Math.max(1, len - midEnd) * 255);
      const rms = Math.min(1, bass * 0.52 + mid * 0.33 + high * 0.15);
      smoothedBeatRef.current = smoothedBeatRef.current * 0.72 + bass * 0.28;
      const beatPulse = Math.max(0, Math.min(1, (bass - smoothedBeatRef.current * 0.62) * 2.2));
      return { bass, mid, high, rms, beatPulse };
    }

    // Gentle deterministic synthetic pulse when playing without audio file
    if (isPlayingSync()) {
      const t = getCurrentTimeSync();
      const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2.0)), 4) * 0.55;
      return {
        bass: beat,
        mid: 0.25 + 0.15 * Math.sin(t * 3.1),
        high: 0.15 + 0.1 * Math.cos(t * 5.2),
        rms: 0.28 + beat * 0.35,
        beatPulse: beat,
      };
    }

    return { bass: 0, mid: 0, high: 0, rms: 0, beatPulse: 0 };
  }, [isPlayingSync, getCurrentTimeSync]);

  const getPlaybackBridge = useCallback(
    (): PlaybackBridge => ({
      isPlaying: isPlayingSync,
      getCurrentTime: getCurrentTimeSync,
      getDuration: () => durationRef.current,
      seekTo: (sec: number) => {
        seekTo(sec);
      },
      play,
      pause,
      getAudioStream: () => (audioUrlRef.current ? (mediaDestRef.current?.stream ?? null) : null),
      getDecodedAudioBuffer: () => decodedBufferRef.current,
    }),
    [isPlayingSync, getCurrentTimeSync, seekTo, play, pause]
  );

  useEffect(() => {
    return () => {
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.removeAttribute('src');
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  return {
    isPlaying,
    currentTimeSec,
    durationSec: effectiveDuration,
    audioFileName,
    hasAudio: Boolean(audioFileName),
    volume,
    setVolume,
    loadAudioFile,
    clearAudio,
    play,
    pause,
    togglePlay,
    seekTo,
    sampleAudioEnergy,
    getPlaybackBridge,
    getAudioFile: () => audioFileRef.current,
    getCurrentTimeSync,
    isPlayingSync,
  };
}
