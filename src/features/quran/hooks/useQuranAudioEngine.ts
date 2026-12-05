/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Millimeter-Accurate Gapless Verse-by-Verse Quran Audio Engine.
 * - Dual-buffer HTMLAudioElement architecture (`activeAudioRef` + `preloadAudioRef`)
 * - Preloads Ayah (i + 1) the instant Ayah (i) starts playing
 * - Swaps buffers within 45ms of verse completion (or on `ended`) for zero-gap recitation
 * - Strict monotonic PlayTokenLock + AbortController so zero overlapping audio can ever occur
 * - Supports continuous Surah/page-turn recitation, 1x/3x/5x/infinite single-ayah repeat,
 *   and custom memorization Ayah range repeat (`rangeStartAyah` .. `rangeEndAyah`).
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

export interface UseQuranAudioEngineOptions {
  reciters: ReciterOption[];
  selectedReciterId: string;
  onSelectReciter?: (id: string) => void;
  onRequestPageTurn?: (nextPage: number, autoPlayFirstAyah: boolean) => void;
}

export function useQuranAudioEngine(options: UseQuranAudioEngineOptions) {
  const { reciters, selectedReciterId, onRequestPageTurn } = options;

  const lockRef = useRef<PlayTokenLock>(new PlayTokenLock());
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

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  useEffect(() => {
    rangeStartRef.current = rangeStartAyah;
  }, [rangeStartAyah]);

  useEffect(() => {
    rangeEndRef.current = rangeEndAyah;
  }, [rangeEndAyah]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (activeAudioRef.current) {
      activeAudioRef.current.playbackRate = playbackRate;
    }
    if (preloadAudioRef.current) {
      preloadAudioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    reciterIdRef.current = selectedReciterId || DEFAULT_RECITER_ID;
    preloadedKeyRef.current = null;
  }, [selectedReciterId]);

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

  const stopInternal = useCallback((clearActive = true) => {
    lockRef.current.invalidateAll();
    resetAudioElement(activeAudioRef.current);
    resetAudioElement(preloadAudioRef.current);
    preloadedKeyRef.current = null;
    preloadFailedRef.current = false;
    setIsPlaying(false);
    setIsLoadingAudio(false);
    if (clearActive) {
      setActiveGlobalAyah(null);
      setActiveSurahAyahKey(null);
      repeatCounterRef.current = 0;
    }
  }, []);

  useEffect(() => {
    return audioManager.registerExternal('quran', {
      pause: () => stopInternal(true),
      isPlaying: () => isPlayingRef.current,
    });
  }, [stopInternal]);

  const ensureAudioBuffers = useCallback((): {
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

  const preloadNextAyah = useCallback(
    (nextAyah: QuranAyahItem | null) => {
      if (!nextAyah) return;
      const { preload } = ensureAudioBuffers();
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
    [ensureAudioBuffers, getCandidateUrlsForAyah],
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
        // Loop back to rangeStartAyah within the current queue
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

  const playAyahAtIndex = useCallback(
    async (
      ayah: QuranAyahItem,
      queue: QuranAyahItem[],
      indexInQueue: number,
      resetRepeat = true,
    ) => {
      const { token, signal } = lockRef.current.acquire();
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

      const buffers = ensureAudioBuffers();
      const reciterId = reciterIdRef.current || DEFAULT_RECITER_ID;
      const targetKey = `${reciterId}:${ayah.globalNumber}`;

      let activeAudio = buffers.active;
      let started = false;

      // 1. Check if preloadAudioRef already holds this exact Ayah ready for 0ms gapless swap!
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

        // Swap preloadAudioRef <-> activeAudioRef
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

      // 2. Standard multi-CDN candidate loader if not already started from preload buffer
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

        for (let i = 0; i < candidateUrls.length; i++) {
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

      // 3. Immediately preload the upcoming Ayah into preloadAudioRef for millimeter-gapless chaining
      const upcoming = queue[indexInQueue + 1] ?? null;
      preloadNextAyah(upcoming);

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
          void playAyahAtIndex(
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
    [ensureAudioBuffers, getCandidateUrlsForAyah, preloadNextAyah, resolveNextTarget],
  );

  const playAyah = useCallback(
    (ayah: QuranAyahItem, pageQueue: QuranAyahItem[]) => {
      const idx = pageQueue.findIndex(
        (item) => item.surahNumber === ayah.surahNumber && item.ayahInSurah === ayah.ayahInSurah,
      );
      const resolvedQueue = idx >= 0 ? pageQueue : [ayah];
      const resolvedIdx = idx >= 0 ? idx : 0;
      void playAyahAtIndex(ayah, resolvedQueue, resolvedIdx, true);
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
      void playAyahAtIndex(pageQueue[targetIdx], pageQueue, targetIdx, true);
    },
    [playAyahAtIndex],
  );

  const togglePlayPause = useCallback(
    (fallbackPageAyahs?: QuranAyahItem[]) => {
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
    [activeGlobalAyah, isPlaying, playAyah],
  );

  // Cleanly stop audio when component unmounts
  useEffect(() => {
    return () => {
      stopInternal(true);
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
