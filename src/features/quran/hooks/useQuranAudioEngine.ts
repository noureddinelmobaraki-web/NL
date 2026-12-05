/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zero-Overlap Verse-by-Verse Quran Audio Engine.
 * - Strict monotonic playTokenRef lock + AbortController + single HTMLAudioElement reuse
 * - Halts all platform audio via audioManager.stopAllExcept('quran')
 * - NEVER publishes to nowPlayingBus so Dynamic Island stays completely distraction-free
 * - Supports 128k -> 64k -> EveryAyah automatic CDN fallback, repeat modes, speed 0.75x-1.5x,
 *   and seamless continuous auto page-turn recitation.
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
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<QuranAyahItem[]>([]);
  const currentIndexRef = useRef<number>(-1);
  const repeatCounterRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [activeGlobalAyah, setActiveGlobalAyah] = useState<number | null>(null);
  const [activeSurahAyahKey, setActiveSurahAyahKey] = useState<string | null>(null);
  const [repeatMode, setRepeatMode] = useState<QuranRepeatMode>('continuous_page_turn');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [audioError, setAudioError] = useState<string | null>(null);

  const repeatModeRef = useRef(repeatMode);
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
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    reciterIdRef.current = selectedReciterId || DEFAULT_RECITER_ID;
  }, [selectedReciterId]);

  useEffect(() => {
    recitersRef.current = reciters;
  }, [reciters]);

  useEffect(() => {
    onRequestPageTurnRef.current = onRequestPageTurn;
  }, [onRequestPageTurn]);

  const stopInternal = useCallback((clearActive = true) => {
    lockRef.current.invalidateAll();
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // Ignore teardown errors
      }
    }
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

  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = 'auto';
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const playAyahAtIndex = useCallback(
    async (ayah: QuranAyahItem, queue: QuranAyahItem[], indexInQueue: number, resetRepeat = true) => {
      const { token, signal } = lockRef.current.acquire();
      queueRef.current = queue;
      currentIndexRef.current = indexInQueue;
      if (resetRepeat) {
        repeatCounterRef.current = 0;
      }

      setAudioError(null);
      setIsLoadingAudio(true);
      setActiveGlobalAyah(ayah.globalNumber);
      setActiveSurahAyahKey(`${ayah.surahNumber}:${ayah.ayahInSurah}`);

      // Silence all other platform audio without publishing to nowPlayingBus
      audioManager.stopAllExcept('quran');

      const audio = ensureAudioElement();
      try {
        audio.pause();
      } catch {
        // ignore
      }

      const reciterId = reciterIdRef.current || DEFAULT_RECITER_ID;
      const reciterObj = recitersRef.current.find((r) => r.id === reciterId);
      const candidateUrls = resolveAyahAudioUrls({
        reciterId,
        globalAyahNumber: ayah.globalNumber,
        surahNumber: ayah.surahNumber,
        ayahInSurah: ayah.ayahInSurah,
        everyAyahFolder: reciterObj?.everyAyahFolder,
      });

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
            audio.oncanplay = null;
            audio.onerror = null;
            signal.removeEventListener('abort', onAbort);
          };

          const onAbort = () => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve(false);
          };

          signal.addEventListener('abort', onAbort, { once: true });

          audio.src = url;
          audio.playbackRate = playbackRateRef.current;

          audio.onerror = () => {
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
            audio
              .play()
              .then(() => {
                if (!lockRef.current.isCurrent(token, signal)) {
                  audio.pause();
                  resolve(false);
                  return;
                }
                resolve(true);
              })
              .catch(() => resolve(false));
          };

          audio.oncanplay = startPlay;
          try {
            audio.load();
          } catch {
            // fallback directly to play attempt
            startPlay();
          }
        });
      };

      let started = false;
      for (let i = 0; i < candidateUrls.length; i++) {
        if (!lockRef.current.isCurrent(token, signal)) return;
        started = await tryUrl(i);
        if (started) break;
      }

      if (!lockRef.current.isCurrent(token, signal)) return;

      setIsLoadingAudio(false);
      if (!started) {
        setIsPlaying(false);
        setAudioError('تعذّر تحميل التلاوة الصوتية لهذه الآية حالياً.');
        return;
      }

      setIsPlaying(true);

      audio.onended = () => {
        if (!lockRef.current.isCurrent(token, signal)) return;

        const mode = repeatModeRef.current;
        if (mode === 'repeat_ayah_inf') {
          void playAyahAtIndex(ayah, queueRef.current, currentIndexRef.current, false);
          return;
        }
        if (mode === 'repeat_ayah_3' && repeatCounterRef.current < 2) {
          repeatCounterRef.current += 1;
          void playAyahAtIndex(ayah, queueRef.current, currentIndexRef.current, false);
          return;
        }

        repeatCounterRef.current = 0;

        if (mode === 'none') {
          // Single-ayah or stop after current page finishes? Advance within page unless repeat none ends page
          const nextIdx = currentIndexRef.current + 1;
          if (nextIdx < queueRef.current.length) {
            void playAyahAtIndex(queueRef.current[nextIdx], queueRef.current, nextIdx, true);
          } else {
            setIsPlaying(false);
          }
          return;
        }

        // continuous_page_turn
        const nextIdx = currentIndexRef.current + 1;
        if (nextIdx < queueRef.current.length) {
          void playAyahAtIndex(queueRef.current[nextIdx], queueRef.current, nextIdx, true);
        } else {
          const nextPage = ayah.page + 1;
          if (nextPage <= 604 && onRequestPageTurnRef.current) {
            onRequestPageTurnRef.current(nextPage, true);
          } else {
            setIsPlaying(false);
          }
        }
      };
    },
    [ensureAudioElement, stopInternal],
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

  const togglePlayPause = useCallback(
    (fallbackPageAyahs?: QuranAyahItem[]) => {
      const audio = audioRef.current;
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
    playbackRate,
    setPlaybackRate,
    audioError,
    playAyah,
    togglePlayPause,
    stopAudio: () => stopInternal(true),
  };
}
