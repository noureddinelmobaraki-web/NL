/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Global Singleton Radio Audio Engine:
 * - Persistent module-level HTMLAudioElement + optional lazy hls.js attachment for .m3u8 streams
 * - Playback continues smoothly across the entire NL platform after closing `/radio`
 * - Enforces audioManager exclusivity ('radio') & publishes live state to `nowPlayingBus` (NotchIsland)
 * - Sleep timer (15m / 30m / 60m / Off) + volume + mute + station queue navigation
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import { audioManager } from '../../../audio/audioManager';
import { SOURCE_ACCENTS, nowPlayingBus } from '../../../audio/nowPlayingBus';
import type {
  RadioCategoryId,
  RadioPlayerState,
  RadioStation,
  SleepTimerMinutes,
} from '../types/radio.types';
import {
  saveLastPlayedStation,
  scheduleHfRadioSync,
  type RadioVaultUser,
} from '../services/radioFavoritesAndArchiveService';

const VOLUME_STORAGE_KEY = 'nl_radio_volume_v1';

function loadInitialVolume(): number {
  try {
    if (typeof window === 'undefined') return 0.78;
    const raw = Number(window.localStorage.getItem(VOLUME_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= 0 && raw <= 1) return raw;
  } catch {
    // ignore
  }
  return 0.78;
}

type HlsInstanceLike = {
  loadSource: (url: string) => void;
  attachMedia: (el: HTMLMediaElement) => void;
  on: (event: string, cb: (...args: unknown[]) => void) => void;
  destroy: () => void;
};

let singletonAudio: HTMLAudioElement | null = null;
let hlsInstance: HlsInstanceLike | null = null;
let audioRegistered = false;
let audioListenersAttached = false;
let sleepTimeoutId: number | null = null;
let activePlaySeq = 0;
let intentionalStop = false;

let playerState: RadioPlayerState = {
  currentStation: null,
  queue: [],
  activeCategory: 'morocco',
  isPlaying: false,
  isBuffering: false,
  error: null,
  volume: loadInitialVolume(),
  isMuted: false,
  sleepTimerMinutes: 0,
  sleepEndsAt: null,
};

const storeListeners = new Set<() => void>();

function emitState(): void {
  storeListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

function setState(patch: Partial<RadioPlayerState>): void {
  playerState = { ...playerState, ...patch };
  emitState();
}

function destroyHls(): void {
  if (hlsInstance) {
    try {
      hlsInstance.destroy();
    } catch {
      // ignore
    }
    hlsInstance = null;
  }
}

function getOrCreateAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;

  if (!singletonAudio) {
    singletonAudio = new Audio();
    singletonAudio.preload = 'none';
    // Do NOT set crossOrigin so non-CORS Icecast/Shoutcast HTTPS streams play cleanly
  }

  if (!audioRegistered) {
    audioRegistered = true;
    audioManager.register('radio', singletonAudio, playerState.volume);
    audioManager.subscribeState('radio', () => {
      if (!audioManager.isSourceActive('radio') && playerState.isPlaying) {
        if (!singletonAudio || singletonAudio.paused) {
          setState({ isPlaying: false, isBuffering: false });
          publishRadioNowPlaying(playerState.currentStation, false);
        }
      }
    });
  }

  if (!audioListenersAttached && singletonAudio) {
    audioListenersAttached = true;

    singletonAudio.addEventListener('playing', () => {
      if (singletonAudio) {
        singletonAudio.volume = playerState.isMuted ? 0 : playerState.volume;
      }
      setState({ isPlaying: true, isBuffering: false, error: null });
      publishRadioNowPlaying(playerState.currentStation, true);
    });

    singletonAudio.addEventListener('waiting', () => {
      if (playerState.currentStation) {
        setState({ isBuffering: true });
      }
    });

    singletonAudio.addEventListener('canplay', () => {
      if (playerState.isBuffering) {
        setState({ isBuffering: false });
      }
    });

    singletonAudio.addEventListener('pause', () => {
      // Ignore transient pause emitted when switching stations inside playRadioStation
      if (playerState.isBuffering) return;
      if (playerState.isPlaying) {
        setState({ isPlaying: false, isBuffering: false });
        publishRadioNowPlaying(playerState.currentStation, false);
      }
    });

    singletonAudio.addEventListener('error', () => {
      if (intentionalStop || !playerState.currentStation || !singletonAudio?.getAttribute('src')) return;
      setState({
        isPlaying: false,
        isBuffering: false,
        error: 'تعذر الاتصال ببث هذه المحطة حالياً. جرّب محطة أخرى.',
      });
      nowPlayingBus.clear('radio');
    });
  }

  return singletonAudio;
}

function publishRadioNowPlaying(station: RadioStation | null, isPlaying: boolean): void {
  if (!station) {
    nowPlayingBus.clear('radio');
    return;
  }

  const metaParts = [station.country || station.countryCode, `${station.codec} ${station.bitrate}kbps`].filter(Boolean);
  nowPlayingBus.publish({
    source: 'radio',
    title: station.name,
    subtitle: metaParts.join(' · ') || 'Live Radio',
    artworkUrl: station.favicon || undefined,
    accent: SOURCE_ACCENTS.radio || '#38BDF8',
    isPlaying,
    canPrev: playerState.queue.length > 1,
    canNext: playerState.queue.length > 1,
    controls: {
      toggle: () => {
        void toggleRadioPlayback();
      },
      next: () => {
        void playNextRadioStation();
      },
      prev: () => {
        void playPrevRadioStation();
      },
      stop: () => {
        stopRadioPlayback();
      },
    },
  });
}

async function attachSourceAndPlay(
  audio: HTMLAudioElement,
  station: RadioStation,
  playSeq: number,
): Promise<void> {
  destroyHls();

  const url = station.urlResolved;
  const shouldTryHls = station.hls || /\.m3u8(\?|$)/i.test(url);

  if (shouldTryHls) {
    const canPlayNative = audio.canPlayType('application/vnd.apple.mpegurl') !== '';
    if (!canPlayNative) {
      try {
        const mod = await import('hls.js');
        if (playSeq !== activePlaySeq) return;
        const HlsCtor = mod.default;
        if (HlsCtor && HlsCtor.isSupported()) {
          const hls = new HlsCtor({
            enableWorker: true,
            lowLatencyMode: true,
          });
          hlsInstance = hls as unknown as HlsInstanceLike;
          hls.loadSource(url);
          hls.attachMedia(audio);
          hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
            if (playSeq !== activePlaySeq) return;
            audio.volume = playerState.isMuted ? 0 : playerState.volume;
            void audioManager.play('radio', { force: true });
          });
          hls.on(HlsCtor.Events.ERROR, (_ev: unknown, data: unknown) => {
            const errData = data as { fatal?: boolean } | undefined;
            if (errData?.fatal && playSeq === activePlaySeq) {
              setState({
                isPlaying: false,
                isBuffering: false,
                error: 'بث HLS غير متاح حالياً لهذه المحطة.',
              });
              nowPlayingBus.clear('radio');
            }
          });
          return;
        }
      } catch {
        // fallback to native src below
      }
    }
  }

  audio.src = url;
  audio.load();
  audio.volume = playerState.isMuted ? 0 : playerState.volume;
  await audioManager.play('radio', { force: true });
  try {
    if (audio.paused && playSeq === activePlaySeq) {
      await audio.play();
    }
  } catch {
    // will settle via buffering/error or user gesture
  }
}

export function setRadioQueue(queue: RadioStation[], category?: RadioCategoryId): void {
  setState({
    queue,
    ...(category ? { activeCategory: category } : {}),
  });
}

export async function playRadioStation(
  station: RadioStation,
  options?: { queue?: RadioStation[]; user?: RadioVaultUser | null },
): Promise<void> {
  const audio = getOrCreateAudio();
  if (!audio) return;

  activePlaySeq += 1;
  intentionalStop = false;
  const mySeq = activePlaySeq;

  if (options?.queue) {
    setState({ queue: options.queue });
  }

  setState({
    currentStation: station,
    isBuffering: true,
    isPlaying: false,
    error: null,
  });

  saveLastPlayedStation(station);
  scheduleHfRadioSync(options?.user, false);

  try {
    audioManager.stopAllExcept('radio');
    audioManager.requestExclusive('radio', 'world_radio');
  } catch {
    // ignore audioManager safeguard
  }

  publishRadioNowPlaying(station, true);
  await attachSourceAndPlay(audio, station, mySeq);
}

export async function toggleRadioPlayback(): Promise<void> {
  const audio = getOrCreateAudio();
  const station = playerState.currentStation;
  if (!audio || !station) return;

  if (playerState.isPlaying || playerState.isBuffering) {
    activePlaySeq += 1;
    intentionalStop = true;
    destroyHls();
    setState({ isPlaying: false, isBuffering: false });
    try {
      audioManager.pause('radio', 120);
      audio.pause();
    } catch {
      // ignore
    }
    publishRadioNowPlaying(station, false);
    return;
  }

  // Resume current station cleanly with fresh live edge
  await playRadioStation(station);
}

export function stopRadioPlayback(): void {
  activePlaySeq += 1;
  intentionalStop = true;
  destroyHls();
  if (singletonAudio) {
    try {
      audioManager.stop('radio');
      singletonAudio.pause();
      singletonAudio.removeAttribute('src');
      singletonAudio.load();
    } catch {
      // ignore
    }
  }
  try {
    audioManager.releaseExclusive('world_radio');
  } catch {
    // ignore
  }
  setRadioSleepTimer(0);
  setState({
    isPlaying: false,
    isBuffering: false,
    error: null,
  });
  nowPlayingBus.clear('radio');
}

export async function playNextRadioStation(): Promise<void> {
  const { queue, currentStation } = playerState;
  if (queue.length === 0) return;
  if (!currentStation) {
    await playRadioStation(queue[0]);
    return;
  }
  const idx = queue.findIndex((s) => s.stationuuid === currentStation.stationuuid);
  const nextIdx = idx >= 0 ? (idx + 1) % queue.length : 0;
  await playRadioStation(queue[nextIdx]);
}

export async function playPrevRadioStation(): Promise<void> {
  const { queue, currentStation } = playerState;
  if (queue.length === 0) return;
  if (!currentStation) {
    await playRadioStation(queue[0]);
    return;
  }
  const idx = queue.findIndex((s) => s.stationuuid === currentStation.stationuuid);
  const prevIdx = idx >= 0 ? (idx - 1 + queue.length) % queue.length : 0;
  await playRadioStation(queue[prevIdx]);
}

export function setRadioVolume(nextVolume: number): void {
  const clamped = Math.max(0, Math.min(1, Number(nextVolume) || 0));
  if (singletonAudio) {
    singletonAudio.volume = clamped;
    singletonAudio.muted = clamped === 0;
  }
  audioManager.setSourceVolume('radio', clamped);
  try {
    window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
  } catch {
    // ignore
  }
  setState({
    volume: clamped,
    isMuted: clamped === 0,
  });
}

export function toggleRadioMute(): void {
  const nextMuted = !playerState.isMuted;
  const effectiveVolume = nextMuted ? 0 : playerState.volume;
  if (singletonAudio) {
    singletonAudio.muted = nextMuted;
    singletonAudio.volume = effectiveVolume;
  }
  audioManager.setSourceVolume('radio', effectiveVolume);
  setState({ isMuted: nextMuted });
}

export function setRadioSleepTimer(minutes: SleepTimerMinutes): void {
  if (sleepTimeoutId !== null && typeof window !== 'undefined') {
    window.clearTimeout(sleepTimeoutId);
    sleepTimeoutId = null;
  }

  if (minutes <= 0 || typeof window === 'undefined') {
    setState({ sleepTimerMinutes: 0, sleepEndsAt: null });
    return;
  }

  const endsAt = Date.now() + minutes * 60_000;
  setState({ sleepTimerMinutes: minutes, sleepEndsAt: endsAt });

  sleepTimeoutId = window.setTimeout(() => {
    sleepTimeoutId = null;
    stopRadioPlayback();
  }, minutes * 60_000);
}

export function getRadioAudioRefSnapshot(): { current: HTMLAudioElement | null } {
  return { current: getOrCreateAudio() };
}

export function getRadioPlayerSnapshot(): RadioPlayerState {
  return playerState;
}

export function subscribeRadioPlayer(cb: () => void): () => void {
  storeListeners.add(cb);
  return () => {
    storeListeners.delete(cb);
  };
}

export function useRadioPlayer() {
  const state = useSyncExternalStore(
    subscribeRadioPlayer,
    getRadioPlayerSnapshot,
    getRadioPlayerSnapshot,
  );

  const [sleepRemainingSec, setSleepRemainingSec] = useState<number>(0);

  useEffect(() => {
    if (!state.sleepEndsAt) {
      setSleepRemainingSec(0);
      return;
    }

    const update = () => {
      const diff = Math.max(0, Math.ceil((state.sleepEndsAt! - Date.now()) / 1000));
      setSleepRemainingSec(diff);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [state.sleepEndsAt]);

  return {
    ...state,
    sleepRemainingSec,
    playStation: playRadioStation,
    togglePlay: toggleRadioPlayback,
    stop: stopRadioPlayback,
    next: playNextRadioStation,
    prev: playPrevRadioStation,
    setVolume: setRadioVolume,
    toggleMute: toggleRadioMute,
    setSleepTimer: setRadioSleepTimer,
    setQueue: setRadioQueue,
  };
}
