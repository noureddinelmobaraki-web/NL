/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * True 0ms Sample-Accurate Web Audio API Gapless Quran Recitation Engine.
 * - Primary Engine: Web Audio API (`AudioContext` + `AudioBufferSourceNode`)
 *   - Sample-accurate trailing silence trimming (`trimSilenceEnd`)
 *   - Bounded 3-entry RAM `AudioBuffer` cache (`bufferCacheRef`) with immediate eviction on completion
 *   - Parallel look-ahead buffer prefetching for Ayah `i + 1` and `i + 2`
 *   - Hardware-clock sample-accurate scheduling (`nextSource.start(exactEndTime)`) for zero-gap recitation
 * - Automatic Fallback: Dual-buffer `HTMLAudioElement` (`activeAudioRef` + `preloadAudioRef`) when CORS/decode fails
 * - Strict monotonic `PlayTokenLock` + `AbortController` so zero overlapping audio can ever occur
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { audioManager } from '../../../audio/audioManager';
import {
  DEFAULT_RECITER_ID,
  resolveAyahAudioUrls,
} from '../services/quranApiClient';
import type {
  QuranAyahItem,
  QuranRepeatMode,
  ReciterOption,
} from '../types/quran.types';

const MAX_BUFFER_CACHE_ENTRIES = 3;

/**
 * Pure concurrency guard used by the audio engine (and unit tests) to guarantee
 * zero overlapping playback when users rapidly click multiple ayahs or switch reciters.
 */
export class PlayTokenLock {
  private token = 0;
  private controller: AbortController | null = null;

  public acquire(): { token: number; signal: AbortSignal } {
    this.token += 1;
    if (this.controller) {
      this.controller.abort();
    }
    this.controller = new AbortController();
    return { token: this.token, signal: this.controller.signal };
  }

  public isCurrent(token: number, signal?: AbortSignal): boolean {
    return token === this.token && !(signal?.aborted ?? false);
  }

  public invalidateAll(): number {
    this.token += 1;
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
    }
    return this.token;
  }

  public getCurrentToken(): number {
    return this.token;
  }
}

/**
 * Scans backwards from the end of channel 0 to locate the last sample above `threshold`
 * and adds a subtle 25ms natural breath tail, eliminating MP3 encoder trailing silence padding.
 */
export function trimSilenceEnd(buffer: AudioBuffer, threshold = 0.004): number {
  const { length, sampleRate, duration } = buffer;
  if (!Number.isFinite(duration) || duration <= 0 || length <= 0) {
    return 0;
  }

  let data: Float32Array;
  try {
    data = buffer.getChannelData(0);
  } catch {
    return duration;
  }

  let lastAudibleIdx = -1;
  for (let i = data.length - 1; i >= 0; i -= 1) {
    if (Math.abs(data[i]) >= threshold) {
      lastAudibleIdx = i;
      break;
    }
  }

  if (lastAudibleIdx < 0) {
    return duration;
  }

  const breathTailSamples = Math.round(0.025 * sampleRate);
  const trimmedSamples = Math.min(length, lastAudibleIdx + 1 + breathTailSamples);
  const trimmedDuration = trimmedSamples / sampleRate;

  if (!Number.isFinite(trimmedDuration) || trimmedDuration <= 0.05) {
    return Math.min(duration, 0.05);
  }
  return Math.min(duration, trimmedDuration);
}

interface ScheduledNextNodeState {
  source: AudioBufferSourceNode;
  key: string;
  ayah: QuranAyahItem;
  index: number;
  resetRepeat: boolean;
  buffer: AudioBuffer;
  trimmedDuration: number;
  startAt: number;
}

interface ActiveWebAudioMeta {
  ayah: QuranAyahItem;
  queue: QuranAyahItem[];
  index: number;
  resetRepeat: boolean;
  key: string;
  buffer: AudioBuffer;
  trimmedDuration: number;
  startAtCtxTime: number;
  startOffsetSec: number;
  playbackRate: number;
}

export interface UseQuranAudioEngineOptions {
  reciters: ReciterOption[];
  selectedReciterId: string;
  onSelectReciter?: (id: string) => void;
  onRequestPageTurn?: (nextPage: number, autoPlayFirstAyah: boolean) => void;
}

export function useQuranAudioEngine(options: UseQuranAudioEngineOptions) {
  const { reciters, selectedReciterId, onRequestPageTurn } = options;

  const lockRef = useRef<PlayTokenLock>(new PlayTokenLock());

  // Web Audio API refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const bufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const inFlightBufferRef = useRef<
    Map<string, { promise: Promise<AudioBuffer | null>; controller: AbortController }>
  >(new Map());
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeWebMetaRef = useRef<ActiveWebAudioMeta | null>(null);
  const scheduledNextRef = useRef<ScheduledNextNodeState | null>(null);
  const pausedWebRef = useRef<{
    ayah: QuranAyahItem;
    queue: QuranAyahItem[];
    index: number;
    resetRepeat: boolean;
    offsetSec: number;
  } | null>(null);

  // Dual HTMLAudioElement fallback refs
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const preloadedKeyRef = useRef<string | null>(null);
  const preloadFailedRef = useRef<boolean>(false);

  const queueRef = useRef<QuranAyahItem[]>([]);
  const currentIndexRef = useRef<number>(-1);
  const repeatCounterRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [activeGlobalAyah, setActiveGlobalAyah] = useState<number | null>(null);
  const [activeSurahAyahKey, setActiveSurahAyahKey] = useState<string | null>(null);
  const [repeatMode, setRepeatMode] = useState<QuranRepeatMode>('continuous_surah');
  const [rangeStartAyah, setRangeStartAyah] = useState<number | null>(1);
  const [rangeEndAyah, setRangeEndAyah] = useState<number | null>(7);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [audioError, setAudioError] = useState<string | null>(null);

  const repeatModeRef = useRef(repeatMode);
  const rangeStartRef = useRef(rangeStartAyah);
  const rangeEndRef = useRef(rangeEndAyah);
  const playbackRateRef = useRef(playbackRate);
  const reciterIdRef = useRef(selectedReciterId || DEFAULT_RECITER_ID);
  const recitersRef = useRef(reciters);
  const onRequestPageTurnRef = useRef(onRequestPageTurn);
  const isPlayingRef = useRef(isPlaying);

  const stopScheduledNextNode = useCallback(() => {
    const nextNode = scheduledNextRef.current;
    if (!nextNode) return;
    scheduledNextRef.current = null;
    try {
      nextNode.source.onended = null;
      nextNode.source.stop();
      nextNode.source.disconnect();
    } catch {
      // Ignore already-stopped node errors
    }
  }, []);

  const stopActiveWebNode = useCallback(() => {
    const activeNode = activeSourceRef.current;
    activeSourceRef.current = null;
    activeWebMetaRef.current = null;
    if (!activeNode) return;
    try {
      activeNode.onended = null;
      activeNode.stop();
      activeNode.disconnect();
    } catch {
      // Ignore already-stopped node errors
    }
  }, []);

  const abortAllPrefetches = useCallback(() => {
    for (const entry of inFlightBufferRef.current.values()) {
      try {
        entry.controller.abort();
      } catch {
        // Ignore abort errors
      }
    }
    inFlightBufferRef.current.clear();
  }, []);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
    // Cancel pre-scheduled next source if repeat policy changed mid-ayah so onended resolves dynamically
    stopScheduledNextNode();
  }, [repeatMode, stopScheduledNextNode]);

  useEffect(() => {
    rangeStartRef.current = rangeStartAyah;
    stopScheduledNextNode();
  }, [rangeStartAyah, stopScheduledNextNode]);

  useEffect(() => {
    rangeEndRef.current = rangeEndAyah;
    stopScheduledNextNode();
  }, [rangeEndAyah, stopScheduledNextNode]);

  useEffect(() => {
    const prevRate = playbackRateRef.current;
    playbackRateRef.current = playbackRate;

    const webNode = activeSourceRef.current;
    const webMeta = activeWebMetaRef.current;
    const ctx = audioCtxRef.current;
    if (webNode && webMeta && ctx) {
      const elapsedBuf = Math.max(0, ctx.currentTime - webMeta.startAtCtxTime) * prevRate;
      webMeta.startOffsetSec = Math.min(
        webMeta.trimmedDuration,
        webMeta.startOffsetSec + elapsedBuf,
      );
      webMeta.startAtCtxTime = ctx.currentTime;
      webMeta.playbackRate = playbackRate;
      webNode.playbackRate.setValueAtTime(playbackRate, ctx.currentTime);
      // Cancel scheduled next node built under old rate; onended/reschedule handles exact boundary
      stopScheduledNextNode();
    }

    if (activeAudioRef.current) {
      activeAudioRef.current.playbackRate = playbackRate;
    }
    if (preloadAudioRef.current) {
      preloadAudioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, stopScheduledNextNode]);

  useEffect(() => {
    reciterIdRef.current = selectedReciterId || DEFAULT_RECITER_ID;
    preloadedKeyRef.current = null;
    bufferCacheRef.current.clear();
    abortAllPrefetches();
    stopScheduledNextNode();
  }, [selectedReciterId, abortAllPrefetches, stopScheduledNextNode]);

  useEffect(() => {
    recitersRef.current = reciters;
  }, [reciters]);

  useEffect(() => {
    onRequestPageTurnRef.current = onRequestPageTurn;
  }, [onRequestPageTurn]);

  const resetAudioElement = (el: HTMLAudioElement | null) => {
    if (!el) return;
    el.onended = null;
    el.ontimeupdate = null;
    el.onerror = null;
    el.oncanplay = null;
    try {
      el.pause();
      el.removeAttribute('src');
      el.load();
    } catch {
      // Ignore teardown errors
    }
  };

  const stopInternal = useCallback(
    (clearActive = true) => {
      lockRef.current.invalidateAll();
      stopScheduledNextNode();
      stopActiveWebNode();
      pausedWebRef.current = null;
      resetAudioElement(activeAudioRef.current);
      resetAudioElement(preloadAudioRef.current);
      preloadedKeyRef.current = null;
      preloadFailedRef.current = false;
      setIsPlaying(false);
      setIsLoadingAudio(false);
      if (clearActive) {
        abortAllPrefetches();
        bufferCacheRef.current.clear();
        setActiveGlobalAyah(null);
        setActiveSurahAyahKey(null);
        repeatCounterRef.current = 0;
      }
    },
    [abortAllPrefetches, stopActiveWebNode, stopScheduledNextNode],
  );

  useEffect(() => {
    return audioManager.registerExternal('quran', {
      pause: () => stopInternal(true),
      isPlaying: () => isPlayingRef.current,
    });
  }, [stopInternal]);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (audioCtxRef.current) return audioCtxRef.current;

    const AudioCtxCtor =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtxCtor) return null;
    try {
      const ctx = new AudioCtxCtor();
      audioCtxRef.current = ctx;
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const ensureHtmlAudioBuffers = useCallback((): {
    active: HTMLAudioElement;
    preload: HTMLAudioElement;
  } => {
    if (!activeAudioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      activeAudioRef.current = el;
    }
    if (!preloadAudioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      preloadAudioRef.current = el;
    }
    return {
      active: activeAudioRef.current,
      preload: preloadAudioRef.current,
    };
  }, []);

  const getCandidateUrlsForAyah = useCallback((ayah: QuranAyahItem): string[] => {
    const reciterId = reciterIdRef.current || DEFAULT_RECITER_ID;
    const reciterObj = recitersRef.current.find((r) => r.id === reciterId);
    return resolveAyahAudioUrls({
      reciterId,
      globalAyahNumber: ayah.globalNumber,
      surahNumber: ayah.surahNumber,
      ayahInSurah: ayah.ayahInSurah,
      everyAyahFolder: reciterObj?.everyAyahFolder,
    });
  }, []);

  const putBufferInBoundedCache = useCallback(
    (key: string, buffer: AudioBuffer, protectedKeys: Set<string>) => {
      const cache = bufferCacheRef.current;
      if (cache.has(key)) {
        cache.delete(key);
      }
      cache.set(key, buffer);

      if (cache.size <= MAX_BUFFER_CACHE_ENTRIES) return;

      for (const existingKey of cache.keys()) {
        if (cache.size <= MAX_BUFFER_CACHE_ENTRIES) break;
        if (existingKey !== key && !protectedKeys.has(existingKey)) {
          cache.delete(existingKey);
        }
      }
      // Hard cap fallback in case protectedKeys exceeds limit
      while (cache.size > MAX_BUFFER_CACHE_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (!oldestKey || oldestKey === key) break;
        cache.delete(oldestKey);
      }
    },
    [],
  );

  const prefetchAyahBuffer = useCallback(
    async (
      ayah: QuranAyahItem | null,
      reciterId: string,
      protectedKeys?: Set<string>,
    ): Promise<AudioBuffer | null> => {
      if (!ayah) return null;
      const ctx = ensureAudioContext();
      if (!ctx) return null;

      const key = `${reciterId}:${ayah.globalNumber}`;
      const cached = bufferCacheRef.current.get(key);
      if (cached) return cached;

      const existingFlight = inFlightBufferRef.current.get(key);
      if (existingFlight) {
        return existingFlight.promise;
      }

      const controller = new AbortController();
      const candidateUrls = getCandidateUrlsForAyah(ayah);

      const loadPromise = (async (): Promise<AudioBuffer | null> => {
        for (const url of candidateUrls) {
          if (controller.signal.aborted) return null;
          try {
            const response = await fetch(url, {
              mode: 'cors',
              signal: controller.signal,
            });
            if (!response.ok) continue;
            const arrayBuffer = await response.arrayBuffer();
            if (controller.signal.aborted) return null;
            const decoded = await ctx.decodeAudioData(arrayBuffer);
            if (controller.signal.aborted) return null;
            putBufferInBoundedCache(key, decoded, protectedKeys ?? new Set([key]));
            return decoded;
          } catch {
            // Try next CDN URL or fall back cleanly to HTMLAudioElement if CORS/decode fails
          }
        }
        return null;
      })();

      inFlightBufferRef.current.set(key, { promise: loadPromise, controller });
      try {
        return await loadPromise;
      } finally {
        const currentFlight = inFlightBufferRef.current.get(key);
        if (currentFlight?.controller === controller) {
          inFlightBufferRef.current.delete(key);
        }
      }
    },
    [ensureAudioContext, getCandidateUrlsForAyah, putBufferInBoundedCache],
  );

  const preloadNextHtmlAyah = useCallback(
    (nextAyah: QuranAyahItem | null) => {
      if (!nextAyah) return;
      const { preload } = ensureHtmlAudioBuffers();
      const reciterId = reciterIdRef.current || DEFAULT_RECITER_ID;
      const key = `${reciterId}:${nextAyah.globalNumber}`;
      if (preloadedKeyRef.current === key && !preloadFailedRef.current) {
        return;
      }

      const urls = getCandidateUrlsForAyah(nextAyah);
      if (urls.length === 0) return;

      preloadedKeyRef.current = key;
      preloadFailedRef.current = false;

      let fallbackIdx = 0;
      const loadCandidate = (idx: number) => {
        if (idx >= urls.length) {
          preloadFailedRef.current = true;
          return;
        }
        preload.onerror = () => {
          fallbackIdx += 1;
          loadCandidate(fallbackIdx);
        };
        preload.preload = 'auto';
        preload.src = urls[idx];
        preload.playbackRate = playbackRateRef.current;
        try {
          preload.load();
        } catch {
          preloadFailedRef.current = true;
        }
      };

      loadCandidate(0);
    },
    [ensureHtmlAudioBuffers, getCandidateUrlsForAyah],
  );

  const resolveNextTarget = useCallback(
    (
      currentAyah: QuranAyahItem,
      queue: QuranAyahItem[],
      indexInQueue: number,
    ): {
      nextAyah: QuranAyahItem | null;
      nextIndex: number;
      resetRepeat: boolean;
      requestNextPage: number | null;
    } => {
      const mode = repeatModeRef.current;

      if (mode === 'repeat_ayah_inf') {
        return {
          nextAyah: currentAyah,
          nextIndex: indexInQueue,
          resetRepeat: false,
          requestNextPage: null,
        };
      }

      const targetRepeats =
        mode === 'repeat_ayah_1'
          ? 1
          : mode === 'repeat_ayah_3'
            ? 2
            : mode === 'repeat_ayah_5'
              ? 4
              : 0;

      if (targetRepeats > 0 && repeatCounterRef.current < targetRepeats) {
        return {
          nextAyah: currentAyah,
          nextIndex: indexInQueue,
          resetRepeat: false,
          requestNextPage: null,
        };
      }

      if (mode === 'repeat_range') {
        const startAyahNo = Math.max(1, rangeStartRef.current ?? 1);
        const endAyahNo = Math.max(startAyahNo, rangeEndRef.current ?? startAyahNo);
        const nextIdx = indexInQueue + 1;
        if (
          nextIdx < queue.length &&
          queue[nextIdx].surahNumber === currentAyah.surahNumber &&
          queue[nextIdx].ayahInSurah <= endAyahNo
        ) {
          return {
            nextAyah: queue[nextIdx],
            nextIndex: nextIdx,
            resetRepeat: true,
            requestNextPage: null,
          };
        }
        const startIdx = queue.findIndex(
          (a) =>
            a.surahNumber === currentAyah.surahNumber && a.ayahInSurah >= startAyahNo,
        );
        const loopIdx = startIdx >= 0 ? startIdx : 0;
        return {
          nextAyah: queue[loopIdx] ?? currentAyah,
          nextIndex: loopIdx,
          resetRepeat: true,
          requestNextPage: null,
        };
      }

      const nextIdx = indexInQueue + 1;
      if (nextIdx < queue.length) {
        return {
          nextAyah: queue[nextIdx],
          nextIndex: nextIdx,
          resetRepeat: true,
          requestNextPage: null,
        };
      }

      if (mode === 'continuous_surah' || mode === 'continuous_page_turn') {
        const nextPage = currentAyah.page + 1;
        if (nextPage <= 604) {
          return {
            nextAyah: null,
            nextIndex: -1,
            resetRepeat: true,
            requestNextPage: nextPage,
          };
        }
      }

      return {
        nextAyah: null,
        nextIndex: -1,
        resetRepeat: true,
        requestNextPage: null,
      };
    },
    [],
  );

  const playAyahWithHtmlAudioFallback = useCallback(
    async (
      ayah: QuranAyahItem,
      queue: QuranAyahItem[],
      indexInQueue: number,
      token: number,
      signal: AbortSignal,
      onAdvancePlay: (
        nextAyah: QuranAyahItem,
        nextQueue: QuranAyahItem[],
        nextIdx: number,
        nextReset: boolean,
      ) => void,
    ) => {
      const buffers = ensureHtmlAudioBuffers();
      const reciterId = reciterIdRef.current || DEFAULT_RECITER_ID;
      const targetKey = `${reciterId}:${ayah.globalNumber}`;

      let activeAudio = buffers.active;
      let started = false;

      if (
        preloadedKeyRef.current === targetKey &&
        !preloadFailedRef.current &&
        buffers.preload.src
      ) {
        try {
          buffers.active.onended = null;
          buffers.active.ontimeupdate = null;
          buffers.active.pause();
        } catch {
          // ignore
        }

        activeAudioRef.current = buffers.preload;
        preloadAudioRef.current = buffers.active;
        activeAudio = activeAudioRef.current;
        preloadedKeyRef.current = null;

        activeAudio.playbackRate = playbackRateRef.current;
        try {
          activeAudio.currentTime = 0;
          await activeAudio.play();
          if (lockRef.current.isCurrent(token, signal)) {
            started = true;
          } else {
            activeAudio.pause();
            return;
          }
        } catch {
          started = false;
        }
      }

      if (!started) {
        setIsLoadingAudio(true);
        try {
          activeAudio.onended = null;
          activeAudio.ontimeupdate = null;
          activeAudio.pause();
        } catch {
          // ignore
        }

        const candidateUrls = getCandidateUrlsForAyah(ayah);

        const tryUrl = async (urlIdx: number): Promise<boolean> => {
          if (!lockRef.current.isCurrent(token, signal)) return false;
          if (urlIdx >= candidateUrls.length) return false;

          return new Promise<boolean>((resolve) => {
            if (!lockRef.current.isCurrent(token, signal)) {
              resolve(false);
              return;
            }
            const url = candidateUrls[urlIdx];
            let settled = false;

            const cleanup = () => {
              activeAudio.oncanplay = null;
              activeAudio.onerror = null;
              signal.removeEventListener('abort', onAbort);
            };

            const onAbort = () => {
              if (settled) return;
              settled = true;
              cleanup();
              resolve(false);
            };

            signal.addEventListener('abort', onAbort, { once: true });

            activeAudio.src = url;
            activeAudio.playbackRate = playbackRateRef.current;

            activeAudio.onerror = () => {
              if (settled) return;
              settled = true;
              cleanup();
              resolve(false);
            };

            const startPlay = () => {
              if (settled || !lockRef.current.isCurrent(token, signal)) {
                cleanup();
                resolve(false);
                return;
              }
              settled = true;
              cleanup();
              activeAudio
                .play()
                .then(() => {
                  if (!lockRef.current.isCurrent(token, signal)) {
                    activeAudio.pause();
                    resolve(false);
                    return;
                  }
                  resolve(true);
                })
                .catch(() => resolve(false));
            };

            activeAudio.oncanplay = startPlay;
            try {
              activeAudio.load();
            } catch {
              startPlay();
            }
          });
        };

        for (let i = 0; i < candidateUrls.length; i += 1) {
          if (!lockRef.current.isCurrent(token, signal)) return;
          started = await tryUrl(i);
          if (started) break;
        }
      }

      if (!lockRef.current.isCurrent(token, signal)) return;

      setIsLoadingAudio(false);
      if (!started) {
        setIsPlaying(false);
        setAudioError('تعذّر تحميل التلاوة الصوتية لهذه الآية حالياً.');
        return;
      }

      setIsPlaying(true);

      const upcoming = queue[indexInQueue + 1] ?? null;
      preloadNextHtmlAyah(upcoming);

      let hasAdvanced = false;
      const handleAdvance = () => {
        if (hasAdvanced || !lockRef.current.isCurrent(token, signal)) return;
        hasAdvanced = true;
        activeAudio.ontimeupdate = null;
        activeAudio.onended = null;

        const nextTarget = resolveNextTarget(
          ayah,
          queueRef.current,
          currentIndexRef.current,
        );

        if (!nextTarget.resetRepeat) {
          repeatCounterRef.current += 1;
        } else {
          repeatCounterRef.current = 0;
        }

        if (nextTarget.nextAyah) {
          onAdvancePlay(
            nextTarget.nextAyah,
            queueRef.current,
            nextTarget.nextIndex,
            nextTarget.resetRepeat,
          );
          return;
        }

        if (nextTarget.requestNextPage && onRequestPageTurnRef.current) {
          onRequestPageTurnRef.current(nextTarget.requestNextPage, true);
          return;
        }

        setIsPlaying(false);
      };

      activeAudio.ontimeupdate = () => {
        if (hasAdvanced || !lockRef.current.isCurrent(token, signal)) return;
        const dur = activeAudio.duration;
        if (Number.isFinite(dur) && dur > 0.35 && activeAudio.currentTime >= dur - 0.045) {
          handleAdvance();
        }
      };

      activeAudio.onended = handleAdvance;
    },
    [ensureHtmlAudioBuffers, getCandidateUrlsForAyah, preloadNextHtmlAyah, resolveNextTarget],
  );

  const playAyahAtIndex = useCallback(
    async (
      ayah: QuranAyahItem,
      queue: QuranAyahItem[],
      indexInQueue: number,
      resetRepeat = true,
      startOffsetSec = 0,
    ) => {
      const { token, signal } = lockRef.current.acquire();
      stopScheduledNextNode();
      stopActiveWebNode();
      pausedWebRef.current = null;
      resetAudioElement(activeAudioRef.current);

      queueRef.current = queue;
      currentIndexRef.current = indexInQueue;
      if (resetRepeat) {
        repeatCounterRef.current = 0;
      }

      setAudioError(null);
      setActiveGlobalAyah(ayah.globalNumber);
      setActiveSurahAyahKey(`${ayah.surahNumber}:${ayah.ayahInSurah}`);

      // Silence all other platform audio without publishing to nowPlayingBus
      audioManager.stopAllExcept('quran');

      const reciterId = reciterIdRef.current || DEFAULT_RECITER_ID;
      const currentKey = `${reciterId}:${ayah.globalNumber}`;
      const ctx = ensureAudioContext();

      if (ctx) {
        if (ctx.state === 'suspended') {
          try {
            await ctx.resume();
          } catch {
            // Fall through cleanly if resume fails
          }
        }

        if (!bufferCacheRef.current.has(currentKey)) {
          setIsLoadingAudio(true);
        }

        const nextOne = queue[indexInQueue + 1] ?? null;
        const nextTwo = queue[indexInQueue + 2] ?? null;
        const protectedKeys = new Set<string>([currentKey]);
        if (nextOne) protectedKeys.add(`${reciterId}:${nextOne.globalNumber}`);
        if (nextTwo) protectedKeys.add(`${reciterId}:${nextTwo.globalNumber}`);

        const currentBuffer = await prefetchAyahBuffer(ayah, reciterId, protectedKeys);
        if (!lockRef.current.isCurrent(token, signal)) return;

        if (currentBuffer) {
          setIsLoadingAudio(false);
          setIsPlaying(true);

          const bindWebAudioSourceLifecycle = (
            src: AudioBufferSourceNode,
            nodeAyah: QuranAyahItem,
            nodeQueue: QuranAyahItem[],
            nodeIdx: number,
            nodeResetRepeat: boolean,
            nodeBuffer: AudioBuffer,
            nodeStartAt: number,
            nodeOffsetSec: number,
            nodeTrimmedDur: number,
          ) => {
            const nodeKey = `${reciterId}:${nodeAyah.globalNumber}`;
            const rate = playbackRateRef.current;

            activeSourceRef.current = src;
            activeWebMetaRef.current = {
              ayah: nodeAyah,
              queue: nodeQueue,
              index: nodeIdx,
              resetRepeat: nodeResetRepeat,
              key: nodeKey,
              buffer: nodeBuffer,
              trimmedDuration: nodeTrimmedDur,
              startAtCtxTime: nodeStartAt,
              startOffsetSec: nodeOffsetSec,
              playbackRate: rate,
            };

            // Parallel prefetch for Ayah i + 1 and i + 2
            const lookAhead1 = nodeQueue[nodeIdx + 1] ?? null;
            const lookAhead2 = nodeQueue[nodeIdx + 2] ?? null;
            const keepKeys = new Set<string>([nodeKey]);
            if (lookAhead1) keepKeys.add(`${reciterId}:${lookAhead1.globalNumber}`);
            if (lookAhead2) keepKeys.add(`${reciterId}:${lookAhead2.globalNumber}`);

            const nextTarget = resolveNextTarget(nodeAyah, nodeQueue, nodeIdx);
            if (nextTarget.nextAyah) {
              keepKeys.add(`${reciterId}:${nextTarget.nextAyah.globalNumber}`);
            }

            const p1 = lookAhead1 ? prefetchAyahBuffer(lookAhead1, reciterId, keepKeys) : null;
            if (lookAhead2) {
              void prefetchAyahBuffer(lookAhead2, reciterId, keepKeys);
            }

            let srcEnded = false;
            const exactEndTime =
              nodeStartAt + Math.max(0.05, nodeTrimmedDur - nodeOffsetSec) / rate;

            if (nextTarget.nextAyah) {
              const targetNextAyah = nextTarget.nextAyah;
              const targetNextKey = `${reciterId}:${targetNextAyah.globalNumber}`;
              const nextBufPromise =
                targetNextAyah.globalNumber === lookAhead1?.globalNumber && p1
                  ? p1
                  : prefetchAyahBuffer(targetNextAyah, reciterId, keepKeys);

              void nextBufPromise.then((nextBuf) => {
                if (
                  !nextBuf ||
                  srcEnded ||
                  !lockRef.current.isCurrent(token, signal) ||
                  activeSourceRef.current !== src
                ) {
                  return;
                }
                // Recompute exactEndTime in case playbackRate changed while decoding
                const curMeta = activeWebMetaRef.current;
                const liveEndTime = curMeta
                  ? curMeta.startAtCtxTime +
                    Math.max(0.05, curMeta.trimmedDuration - curMeta.startOffsetSec) /
                      playbackRateRef.current
                  : exactEndTime;

                if (ctx.currentTime >= liveEndTime - 0.015) {
                  return;
                }

                try {
                  const nextTrimmed = trimSilenceEnd(nextBuf);
                  const nextSrc = ctx.createBufferSource();
                  nextSrc.buffer = nextBuf;
                  nextSrc.playbackRate.value = playbackRateRef.current;
                  nextSrc.connect(ctx.destination);
                  nextSrc.start(liveEndTime, 0, nextTrimmed);

                  scheduledNextRef.current = {
                    source: nextSrc,
                    key: targetNextKey,
                    ayah: targetNextAyah,
                    index: nextTarget.nextIndex,
                    resetRepeat: nextTarget.resetRepeat,
                    buffer: nextBuf,
                    trimmedDuration: nextTrimmed,
                    startAt: liveEndTime,
                  };
                } catch {
                  scheduledNextRef.current = null;
                }
              });
            }

            src.onended = () => {
              srcEnded = true;
              try {
                src.disconnect();
              } catch {
                // ignore
              }

              if (
                !lockRef.current.isCurrent(token, signal) ||
                activeSourceRef.current !== src
              ) {
                return;
              }

              const resolvedTarget = resolveNextTarget(
                nodeAyah,
                queueRef.current,
                currentIndexRef.current,
              );

              // Immediately evict completed ayah from RAM unless repeated immediately
              if (resolvedTarget.nextAyah) {
                const upcomingKey = `${reciterId}:${resolvedTarget.nextAyah.globalNumber}`;
                if (upcomingKey !== nodeKey) {
                  bufferCacheRef.current.delete(nodeKey);
                }
              } else {
                bufferCacheRef.current.delete(nodeKey);
              }

              const preScheduled = scheduledNextRef.current;
              scheduledNextRef.current = null;

              if (preScheduled && resolvedTarget.nextAyah) {
                if (!preScheduled.resetRepeat) {
                  repeatCounterRef.current += 1;
                } else {
                  repeatCounterRef.current = 0;
                }

                currentIndexRef.current = preScheduled.index;
                setActiveGlobalAyah(preScheduled.ayah.globalNumber);
                setActiveSurahAyahKey(
                  `${preScheduled.ayah.surahNumber}:${preScheduled.ayah.ayahInSurah}`,
                );

                bindWebAudioSourceLifecycle(
                  preScheduled.source,
                  preScheduled.ayah,
                  queueRef.current,
                  preScheduled.index,
                  preScheduled.resetRepeat,
                  preScheduled.buffer,
                  preScheduled.startAt,
                  0,
                  preScheduled.trimmedDuration,
                );
                return;
              }

              // Clean up any orphaned pre-scheduled node if target changed
              if (preScheduled) {
                try {
                  preScheduled.source.stop();
                  preScheduled.source.disconnect();
                } catch {
                  // ignore
                }
              }

              if (!resolvedTarget.resetRepeat) {
                repeatCounterRef.current += 1;
              } else {
                repeatCounterRef.current = 0;
              }

              if (resolvedTarget.nextAyah) {
                void playAyahAtIndex(
                  resolvedTarget.nextAyah,
                  queueRef.current,
                  resolvedTarget.nextIndex,
                  resolvedTarget.resetRepeat,
                  0,
                );
                return;
              }

              if (resolvedTarget.requestNextPage && onRequestPageTurnRef.current) {
                activeSourceRef.current = null;
                activeWebMetaRef.current = null;
                onRequestPageTurnRef.current(resolvedTarget.requestNextPage, true);
                return;
              }

              activeSourceRef.current = null;
              activeWebMetaRef.current = null;
              setIsPlaying(false);
            };
          };

          const trimmed = trimSilenceEnd(currentBuffer);
          const safeOffset = Math.max(0, Math.min(trimmed - 0.05, startOffsetSec));
          const remaining = Math.max(0.05, trimmed - safeOffset);
          const startAt = ctx.currentTime + 0.004;

          const source = ctx.createBufferSource();
          source.buffer = currentBuffer;
          source.playbackRate.value = playbackRateRef.current;
          source.connect(ctx.destination);
          source.start(startAt, safeOffset, remaining);

          bindWebAudioSourceLifecycle(
            source,
            ayah,
            queue,
            indexInQueue,
            resetRepeat,
            currentBuffer,
            startAt,
            safeOffset,
            trimmed,
          );
          return;
        }
      }

      // Automatic Fallback to Dual HTMLAudioElement when Web Audio CORS/decode is unavailable
      await playAyahWithHtmlAudioFallback(
        ayah,
        queue,
        indexInQueue,
        token,
        signal,
        (nextAyah, nextQueue, nextIdx, nextReset) => {
          void playAyahAtIndex(nextAyah, nextQueue, nextIdx, nextReset, 0);
        },
      );
    },
    [
      ensureAudioContext,
      playAyahWithHtmlAudioFallback,
      prefetchAyahBuffer,
      resolveNextTarget,
      stopActiveWebNode,
      stopScheduledNextNode,
    ],
  );

  const playAyah = useCallback(
    (ayah: QuranAyahItem, pageQueue: QuranAyahItem[]) => {
      const idx = pageQueue.findIndex(
        (item) => item.surahNumber === ayah.surahNumber && item.ayahInSurah === ayah.ayahInSurah,
      );
      const resolvedQueue = idx >= 0 ? pageQueue : [ayah];
      const resolvedIdx = idx >= 0 ? idx : 0;
      void playAyahAtIndex(ayah, resolvedQueue, resolvedIdx, true, 0);
    },
    [playAyahAtIndex],
  );

  const playAyahRange = useCallback(
    (startAyahNo: number, endAyahNo: number, pageQueue: QuranAyahItem[]) => {
      const cleanStart = Math.max(1, startAyahNo);
      const cleanEnd = Math.max(cleanStart, endAyahNo);
      setRangeStartAyah(cleanStart);
      setRangeEndAyah(cleanEnd);
      rangeStartRef.current = cleanStart;
      rangeEndRef.current = cleanEnd;
      setRepeatMode('repeat_range');
      repeatModeRef.current = 'repeat_range';

      if (pageQueue.length === 0) return;
      const startIdx = pageQueue.findIndex((a) => a.ayahInSurah >= cleanStart);
      const targetIdx = startIdx >= 0 ? startIdx : 0;
      void playAyahAtIndex(pageQueue[targetIdx], pageQueue, targetIdx, true, 0);
    },
    [playAyahAtIndex],
  );

  const togglePlayPause = useCallback(
    (fallbackPageAyahs?: QuranAyahItem[]) => {
      const webMeta = activeWebMetaRef.current;
      const ctx = audioCtxRef.current;

      // Pause active Web Audio playback while preserving resume offset
      if (isPlaying && webMeta && activeSourceRef.current && ctx) {
        const elapsedBuf =
          Math.max(0, ctx.currentTime - webMeta.startAtCtxTime) * webMeta.playbackRate;
        const resumeOffset = Math.max(
          0,
          Math.min(webMeta.trimmedDuration - 0.05, webMeta.startOffsetSec + elapsedBuf),
        );
        pausedWebRef.current = {
          ayah: webMeta.ayah,
          queue: webMeta.queue,
          index: webMeta.index,
          resetRepeat: webMeta.resetRepeat,
          offsetSec: resumeOffset,
        };
        lockRef.current.invalidateAll();
        stopScheduledNextNode();
        stopActiveWebNode();
        setIsPlaying(false);
        return;
      }

      // Resume paused Web Audio playback seamlessly
      if (!isPlaying && pausedWebRef.current && activeGlobalAyah !== null) {
        const paused = pausedWebRef.current;
        pausedWebRef.current = null;
        void playAyahAtIndex(
          paused.ayah,
          paused.queue,
          paused.index,
          paused.resetRepeat,
          paused.offsetSec,
        );
        return;
      }

      // HTMLAudio fallback pause/resume
      const audio = activeAudioRef.current;
      if (isPlaying && audio && !audio.paused) {
        audio.pause();
        setIsPlaying(false);
        return;
      }

      if (audio && audio.src && activeGlobalAyah !== null) {
        audioManager.stopAllExcept('quran');
        audio.playbackRate = playbackRateRef.current;
        void audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
        return;
      }

      if (fallbackPageAyahs && fallbackPageAyahs.length > 0) {
        playAyah(fallbackPageAyahs[0], fallbackPageAyahs);
      }
    },
    [
      activeGlobalAyah,
      isPlaying,
      playAyah,
      playAyahAtIndex,
      stopActiveWebNode,
      stopScheduledNextNode,
    ],
  );

  // Cleanly stop audio & close AudioContext on unmount
  useEffect(() => {
    return () => {
      stopInternal(true);
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => undefined);
      }
    };
  }, [stopInternal]);

  return {
    isPlaying,
    isLoadingAudio,
    activeGlobalAyah,
    activeSurahAyahKey,
    repeatMode,
    setRepeatMode,
    rangeStartAyah,
    setRangeStartAyah,
    rangeEndAyah,
    setRangeEndAyah,
    playAyahRange,
    playbackRate,
    setPlaybackRate,
    audioError,
    playAyah,
    togglePlayPause,
    stopAudio: () => stopInternal(true),
  };
}
