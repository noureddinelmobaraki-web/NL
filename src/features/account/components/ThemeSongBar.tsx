import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Play, Pause, Volume2, VolumeX, X } from 'lucide-react';
import { useMusicStore } from '../../music/store/musicStore';
import { getInitials } from '../../music/utils/cover';
import { audioManager } from '../../../audio/audioManager';
import { nowPlayingBus, type NowPlayingControls } from '../../../audio/nowPlayingBus';
import {
  attachUniversalAudioSource,
  isHlsStreamUrl,
  normalizeThemeSongAssetUrl,
  normalizeThemeSongMeta,
  type ThemeSongMeta,
} from '../themeSongTypes';

const FULL_VOL = 0.85;

function getMaxDecodedBufferCache(): number {
  if (typeof window === 'undefined') return 3;
  const isMobile =
    window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)').matches;
  return isMobile ? 1 : 3;
}

const decodedBufferCache = new Map<string, AudioBuffer>();
const inflightFetchCache = new Map<string, Promise<AudioBuffer>>();
let sharedProfileAudioCtx: AudioContext | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    decodedBufferCache.clear();
  });
}

function getSharedProfileAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedProfileAudioCtx && sharedProfileAudioCtx.state !== 'closed') {
    return sharedProfileAudioCtx;
  }
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  sharedProfileAudioCtx = new Ctor();
  return sharedProfileAudioCtx;
}

function rememberDecodedBuffer(src: string, buffer: AudioBuffer): void {
  const maxEntries = getMaxDecodedBufferCache();
  if (decodedBufferCache.has(src)) {
    decodedBufferCache.delete(src);
  }
  while (decodedBufferCache.size >= maxEntries) {
    const oldestKey = decodedBufferCache.keys().next().value;
    if (oldestKey === undefined) break;
    decodedBufferCache.delete(oldestKey);
  }
  decodedBufferCache.set(src, buffer);
}

async function loadCachedAudioBuffer(ctx: AudioContext, src: string): Promise<AudioBuffer> {
  const cached = decodedBufferCache.get(src);
  if (cached) {
    decodedBufferCache.delete(src);
    decodedBufferCache.set(src, cached);
    return cached;
  }

  const inflight = inflightFetchCache.get(src);
  if (inflight) {
    return inflight;
  }

  const pending = (async () => {
    const res = await fetch(src, { mode: 'cors' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching profile song`);
    }
    const arrayBuffer = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    rememberDecodedBuffer(src, decoded);
    return decoded;
  })().finally(() => {
    inflightFetchCache.delete(src);
  });

  inflightFetchCache.set(src, pending);
  return pending;
}

function stripTrackIdPrefix(id: string): string {
  return id.trim().toLowerCase().replace(/^(mysong-|nl-|song-|track-|album-)/i, '');
}

export function ThemeSongBar({
  songId,
  themeSongMeta,
  start,
  end,
  canRemove = false,
  onRemove,
  variant = 'dock',
}: {
  songId: string | null | undefined;
  themeSongMeta?: ThemeSongMeta | Record<string, unknown> | null;
  start?: number | null;
  end?: number | null;
  canRemove?: boolean;
  onRemove?: () => void;
  variant?: 'dock' | 'bar';
}) {
  const normalizedMeta = useMemo(
    () => normalizeThemeSongMeta(themeSongMeta),
    [themeSongMeta],
  );

  const rawMetaObj = useMemo(() => {
    if (!themeSongMeta || typeof themeSongMeta !== 'object') return null;
    return themeSongMeta as Record<string, unknown>;
  }, [themeSongMeta]);

  const rawMetaId = typeof rawMetaObj?.id === 'string' ? rawMetaObj.id.trim() : '';
  const rawMetaTitle = typeof rawMetaObj?.title === 'string' ? rawMetaObj.title.trim() : '';

  const tracks = useMusicStore((s) => s.tracks);

  // Always hydrate NL Music tracks whenever songId is set and store is not yet hydrated
  useEffect(() => {
    if ((songId || rawMetaId || rawMetaTitle) && tracks.length === 0) {
      const store = useMusicStore.getState();
      if (store.tracks.length === 0 && typeof store.hydrateTracks === 'function') {
        void store.hydrateTracks();
      }
    }
  }, [songId, rawMetaId, rawMetaTitle, tracks.length]);

  const fallbackTrack = useMemo(() => {
    if (normalizedMeta?.url) return null;
    if (!tracks.length) return null;

    const lookupIds = [songId, rawMetaId]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());

    for (const id of lookupIds) {
      const exact = tracks.find((t) => t.id === id);
      if (exact) return exact;
    }

    for (const id of lookupIds) {
      const stripped = stripTrackIdPrefix(id);
      if (!stripped) continue;
      const prefixMatch = tracks.find(
        (t) => t.id.toLowerCase() === stripped || stripTrackIdPrefix(t.id) === stripped,
      );
      if (prefixMatch) return prefixMatch;
    }

    const titleCandidate = (normalizedMeta?.title || rawMetaTitle).trim().toLowerCase();
    if (titleCandidate) {
      const byTitle = tracks.find((t) => t.title.trim().toLowerCase() === titleCandidate);
      if (byTitle) return byTitle;
    }

    return null;
  }, [normalizedMeta, rawMetaId, rawMetaTitle, songId, tracks]);

  const resolvedTrack = useMemo(() => {
    if (normalizedMeta) {
      return {
        id: normalizedMeta.id,
        title: normalizedMeta.title,
        artist: normalizedMeta.artist ?? '',
        coverUrl: normalizedMeta.coverUrl,
        coverColor: 'linear-gradient(135deg, #ff7a1a, #3cdc82)',
        src: normalizedMeta.url,
      };
    }
    if (fallbackTrack) {
      const resolvedSrc = normalizeThemeSongAssetUrl(fallbackTrack.src) ?? fallbackTrack.src;
      const resolvedCover =
        normalizeThemeSongAssetUrl(fallbackTrack.coverUrl) ?? fallbackTrack.coverUrl;
      return {
        id: fallbackTrack.id,
        title: fallbackTrack.title,
        artist: fallbackTrack.artist ?? '',
        coverUrl: resolvedCover,
        coverColor: fallbackTrack.coverColor,
        src: resolvedSrc,
      };
    }
    return null;
  }, [normalizedMeta, fallbackTrack]);

  const modeRef = useRef<'webaudio' | 'fallback' | null>(null);
  const bufferRef = useRef<AudioBuffer | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const activeNodesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const schedulerTimerRef = useRef<number | null>(null);
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const destroyFallbackHlsRef = useRef<(() => void) | null>(null);
  const sessionGenRef = useRef(0);
  const isPlayingRef = useRef(false);
  const userPausedRef = useRef(false);
  const mutedRef = useRef(audioManager.isMuted());

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(() => audioManager.isMuted());
  const [playError, setPlayError] = useState(false);
  const trackRef = useRef(resolvedTrack);
  trackRef.current = resolvedTrack;

  const clearSchedulerTimer = useCallback(() => {
    if (schedulerTimerRef.current !== null) {
      window.clearTimeout(schedulerTimerRef.current);
      schedulerTimerRef.current = null;
    }
  }, []);

  const stopAllWebAudioNodes = useCallback(() => {
    clearSchedulerTimer();
    const nodes = activeNodesRef.current;
    nodes.forEach((node) => {
      try {
        node.onended = null;
        node.stop();
      } catch {
        /* noop */
      }
      try {
        node.disconnect();
      } catch {
        /* noop */
      }
    });
    nodes.clear();
  }, [clearSchedulerTimer]);

  const pausePlayback = useCallback(
    (markUserPaused: boolean) => {
      sessionGenRef.current += 1;
      isPlayingRef.current = false;
      if (markUserPaused) {
        userPausedRef.current = true;
      }
      stopAllWebAudioNodes();
      if (fallbackAudioRef.current) {
        try {
          fallbackAudioRef.current.pause();
        } catch {
          /* noop */
        }
        audioManager.stop('profile');
      }
      audioManager.releaseExclusive('profile_song');
      setPlaying(false);
      nowPlayingBus.clear('profile');
    },
    [stopAllWebAudioNodes],
  );

  const syncMasterGain = useCallback((isMutedNow: boolean) => {
    const gain = masterGainRef.current;
    const ctx = sharedProfileAudioCtx;
    const targetGain = isMutedNow ? 0 : FULL_VOL;
    if (gain) {
      gain.gain.value = targetGain;
      if (ctx && ctx.state !== 'closed') {
        try {
          gain.gain.setValueAtTime(targetGain, ctx.currentTime);
        } catch {
          /* noop */
        }
      }
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.muted = isMutedNow;
      fallbackAudioRef.current.volume = targetGain;
    }
  }, []);

  useEffect(() => {
    return audioManager.subscribeMuted(() => {
      const next = audioManager.isMuted();
      mutedRef.current = next;
      setMuted(next);
      syncMasterGain(next);
    });
  }, [syncMasterGain]);

  const toggleRef = useRef<() => void>(() => {});
  const pauseExplicitRef = useRef<() => void>(() => {});
  pauseExplicitRef.current = () => pausePlayback(true);

  const controlsRef = useRef<NowPlayingControls>({
    toggle: () => toggleRef.current(),
    stop: () => pauseExplicitRef.current(),
  });

  const clipStart = Math.max(0, start ?? 0);
  const customClipEnd = end && end > clipStart + 2 ? end : null;
  const src = resolvedTrack?.src ?? null;

  const publishNowPlaying = useCallback(() => {
    nowPlayingBus.publish({
      source: 'profile',
      title: trackRef.current?.title ?? 'Profile Song',
      subtitle: trackRef.current?.artist,
      artworkUrl: trackRef.current?.coverUrl,
      isPlaying: true,
      controls: controlsRef.current,
    });
  }, []);

  const startWebAudioLoop = useCallback(
    async (ctx: AudioContext, buffer: AudioBuffer): Promise<boolean> => {
      const expectedGen = sessionGenRef.current;
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          return false;
        }
      }
      if (sessionGenRef.current !== expectedGen || ctx.state !== 'running') {
        return false;
      }

      stopAllWebAudioNodes();
      const runGen = ++sessionGenRef.current;

      let masterGain = masterGainRef.current;
      if (!masterGain) {
        masterGain = ctx.createGain();
        masterGain.connect(ctx.destination);
        masterGainRef.current = masterGain;
      }
      const isMutedNow = audioManager.isMuted();
      mutedRef.current = isMutedNow;
      masterGain.gain.value = isMutedNow ? 0 : FULL_VOL;
      masterGain.gain.setValueAtTime(isMutedNow ? 0 : FULL_VOL, ctx.currentTime);

      audioManager.stopAllExcept('profile');
      audioManager.requestExclusive('profile', 'profile_song');

      const clipStartSec = Math.max(0, Math.min(start ?? 0, Math.max(0, buffer.duration - 2)));
      const clipEndSec =
        end && end > clipStartSec + 2 ? Math.min(end, buffer.duration) : buffer.duration;
      const clipDur = Math.max(1.5, clipEndSec - clipStartSec);
      const fadeSec = Math.min(3.0, Math.max(0.6, clipDur * 0.25));
      const stepSec = Math.max(0.8, clipDur - fadeSec);

      isPlayingRef.current = true;
      setPlayError(false);
      setPlaying(true);
      publishNowPlaying();

      const scheduleIteration = (startAtCtxTime: number, isFirstIteration: boolean) => {
        if (!isPlayingRef.current || sessionGenRef.current !== runGen) return;

        const srcNode = ctx.createBufferSource();
        srcNode.buffer = buffer;
        const iterGain = ctx.createGain();
        srcNode.connect(iterGain);
        iterGain.connect(masterGain);

        if (isFirstIteration) {
          iterGain.gain.setValueAtTime(1, startAtCtxTime);
        } else {
          iterGain.gain.setValueAtTime(0.0001, startAtCtxTime);
          iterGain.gain.linearRampToValueAtTime(1, startAtCtxTime + fadeSec);
        }
        iterGain.gain.setValueAtTime(1, startAtCtxTime + clipDur - fadeSec);
        iterGain.gain.linearRampToValueAtTime(0.0001, startAtCtxTime + clipDur);

        activeNodesRef.current.add(srcNode);
        srcNode.onended = () => {
          activeNodesRef.current.delete(srcNode);
          try {
            srcNode.disconnect();
          } catch {
            /* noop */
          }
          try {
            iterGain.disconnect();
          } catch {
            /* noop */
          }
        };

        srcNode.start(startAtCtxTime, clipStartSec, clipDur);

        const nextStartAt = startAtCtxTime + stepSec;
        const delayMs = Math.max(100, (nextStartAt - ctx.currentTime - 0.35) * 1000);
        clearSchedulerTimer();
        schedulerTimerRef.current = window.setTimeout(() => {
          schedulerTimerRef.current = null;
          if (!isPlayingRef.current || sessionGenRef.current !== runGen) return;
          const scheduledTime = Math.max(ctx.currentTime + 0.02, nextStartAt);
          scheduleIteration(scheduledTime, false);
        }, delayMs);
      };

      scheduleIteration(ctx.currentTime + 0.03, true);
      return true;
    },
    [start, end, clearSchedulerTimer, publishNowPlaying, stopAllWebAudioNodes],
  );

  useEffect(() => {
    if (!src) return;

    let disposed = false;
    modeRef.current = null;
    bufferRef.current = null;
    userPausedRef.current = false;
    isPlayingRef.current = false;
    setPlayError(false);

    const unregisterExternal = audioManager.registerExternal('profile', {
      isPlaying: () => isPlayingRef.current,
      pause: () => {
        if (isPlayingRef.current) {
          pausePlayback(false);
        }
      },
    });

    const unsubAudioActive = audioManager.subscribeActive(() => {
      if (disposed || !isPlayingRef.current) return;
      const active = audioManager.getCurrentActive();
      if (active && active !== 'profile' && active !== 'bg') {
        pausePlayback(false);
      }
    });

    const unsubNowPlaying = nowPlayingBus.subscribe(() => {
      if (disposed || !isPlayingRef.current) return;
      const np = nowPlayingBus.get();
      if (np && np.isPlaying && np.source !== 'profile') {
        pausePlayback(false);
      }
    });

    let gestureListenersAttached = false;
    let removeGestureListeners = () => {};

    const attachFallbackMode = () => {
      if (disposed) return;
      modeRef.current = 'fallback';
      const audio = new Audio();
      audio.preload = 'auto';
      audio.loop = true;
      fallbackAudioRef.current = audio;

      audioManager.register('profile', audio, FULL_VOL);
      audioManager.requestExclusive('profile', 'profile_song');

      let started = false;
      const tryStartFallback = () => {
        if (disposed || started || userPausedRef.current) return;
        started = true;
        try {
          if (clipStart > 0) audio.currentTime = clipStart;
        } catch {
          /* noop */
        }
        audioManager.stopAllExcept('profile');
        const isMutedNow = audioManager.isMuted();
        mutedRef.current = isMutedNow;
        audio.muted = isMutedNow;
        audio.volume = isMutedNow ? 0 : FULL_VOL;
        audio
          .play()
          .then(() => {
            if (disposed) return;
            isPlayingRef.current = true;
            setPlayError(false);
            setPlaying(true);
            publishNowPlaying();
            audioManager.play('profile', { force: true }).catch(() => {});
          })
          .catch(() => {
            started = false;
          });
      };

      const onTimeUpdate = () => {
        if (disposed || customClipEnd === null || !isPlayingRef.current) return;
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : customClipEnd;
        const capEnd = Math.min(customClipEnd, dur);
        if (audio.currentTime >= capEnd) {
          try {
            audio.currentTime = clipStart;
          } catch {
            /* noop */
          }
        }
      };

      const onEnded = () => {
        if (disposed || !isPlayingRef.current) return;
        try {
          audio.currentTime = clipStart;
        } catch {
          /* noop */
        }
        audio.play().catch(() => {
          if (!disposed) {
            isPlayingRef.current = false;
            setPlaying(false);
            nowPlayingBus.clear('profile');
          }
        });
      };

      const onPause = () => {
        if (disposed) return;
        if (isPlayingRef.current) {
          isPlayingRef.current = false;
          setPlaying(false);
          nowPlayingBus.clear('profile');
        }
      };

      const onPlay = () => {
        if (disposed) return;
        isPlayingRef.current = true;
        setPlayError(false);
        setPlaying(true);
        publishNowPlaying();
      };

      audio.addEventListener('canplay', tryStartFallback, { once: true });
      audio.addEventListener('timeupdate', onTimeUpdate);
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('pause', onPause);
      audio.addEventListener('play', onPlay);

      void attachUniversalAudioSource(audio, src).then((cleanup) => {
        if (disposed) {
          cleanup();
          return;
        }
        destroyFallbackHlsRef.current = cleanup;
        tryStartFallback();
      });

      const kickFallback = () => tryStartFallback();
      window.addEventListener('pointerdown', kickFallback, { once: true });
      window.addEventListener('touchend', kickFallback, { once: true });
      window.addEventListener('keydown', kickFallback, { once: true });

      const prevRemove = removeGestureListeners;
      removeGestureListeners = () => {
        prevRemove();
        audio.removeEventListener('canplay', tryStartFallback);
        audio.removeEventListener('timeupdate', onTimeUpdate);
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('pause', onPause);
        audio.removeEventListener('play', onPlay);
        window.removeEventListener('pointerdown', kickFallback);
        window.removeEventListener('touchend', kickFallback);
        window.removeEventListener('keydown', kickFallback);
      };
    };

    const boot = async () => {
      if (isHlsStreamUrl(src)) {
        attachFallbackMode();
        return;
      }
      const ctx = getSharedProfileAudioContext();
      if (!ctx) {
        attachFallbackMode();
        return;
      }

      try {
        const buffer = await loadCachedAudioBuffer(ctx, src);
        if (disposed) return;
        modeRef.current = 'webaudio';
        bufferRef.current = buffer;
        if (userPausedRef.current) return;

        const startedNow = await startWebAudioLoop(ctx, buffer);
        if (disposed || startedNow || userPausedRef.current) return;

        // Browser autoplay blocked AudioContext: start cleanly on first user gesture
        const kickWebAudio = () => {
          removeGestureListeners();
          if (disposed || userPausedRef.current || isPlayingRef.current) return;
          void startWebAudioLoop(ctx, buffer);
        };
        gestureListenersAttached = true;
        window.addEventListener('pointerdown', kickWebAudio, { once: true });
        window.addEventListener('touchend', kickWebAudio, { once: true });
        window.addEventListener('keydown', kickWebAudio, { once: true });
        removeGestureListeners = () => {
          if (!gestureListenersAttached) return;
          gestureListenersAttached = false;
          window.removeEventListener('pointerdown', kickWebAudio);
          window.removeEventListener('touchend', kickWebAudio);
          window.removeEventListener('keydown', kickWebAudio);
        };
      } catch (err) {
        if (disposed) return;
        console.warn('[ThemeSongBar] Web Audio fetch/decode failed, falling back to <audio>:', err);
        attachFallbackMode();
      }
    };

    void boot();

    return () => {
      disposed = true;
      sessionGenRef.current += 1;
      isPlayingRef.current = false;
      removeGestureListeners();
      unregisterExternal();
      unsubAudioActive();
      unsubNowPlaying();
      stopAllWebAudioNodes();
      if (masterGainRef.current) {
        try {
          masterGainRef.current.disconnect();
        } catch {
          /* noop */
        }
        masterGainRef.current = null;
      }
      bufferRef.current = null;
      modeRef.current = null;

      audioManager.stop('profile');
      audioManager.unregister('profile');
      audioManager.releaseExclusive('profile_song');
      nowPlayingBus.clear('profile');

      try {
        destroyFallbackHlsRef.current?.();
      } catch {
        /* noop */
      }
      destroyFallbackHlsRef.current = null;

      if (fallbackAudioRef.current) {
        try {
          fallbackAudioRef.current.pause();
        } catch {
          /* noop */
        }
        fallbackAudioRef.current.src = '';
        fallbackAudioRef.current.load();
        fallbackAudioRef.current = null;
      }
      setPlaying(false);
    };
  }, [src, clipStart, customClipEnd, pausePlayback, publishNowPlaying, startWebAudioLoop, stopAllWebAudioNodes]);

  const togglePlay = useCallback(() => {
    if (!src) return;

    if (isPlayingRef.current) {
      pausePlayback(true);
      return;
    }

    userPausedRef.current = false;
    setPlayError(false);

    if (modeRef.current === 'webaudio' && bufferRef.current) {
      const ctx = getSharedProfileAudioContext();
      if (ctx) {
        void startWebAudioLoop(ctx, bufferRef.current).then((ok) => {
          if (!ok) setPlayError(true);
        });
      }
      return;
    }

    if (modeRef.current === 'fallback' && fallbackAudioRef.current) {
      const audio = fallbackAudioRef.current;
      audioManager.stopAllExcept('profile');
      audioManager.requestExclusive('profile', 'profile_song');
      const isMutedNow = audioManager.isMuted();
      mutedRef.current = isMutedNow;
      audio.muted = isMutedNow;
      audio.volume = isMutedNow ? 0 : FULL_VOL;
      void audio
        .play()
        .then(() => {
          isPlayingRef.current = true;
          setPlaying(true);
          publishNowPlaying();
          audioManager.play('profile', { force: true }).catch(() => {});
        })
        .catch(() => {
          isPlayingRef.current = false;
          setPlaying(false);
          setPlayError(true);
          nowPlayingBus.clear('profile');
        });
      return;
    }

    if (!isHlsStreamUrl(src)) {
      const ctx = getSharedProfileAudioContext();
      if (ctx) {
        void loadCachedAudioBuffer(ctx, src)
          .then((buffer) => {
            modeRef.current = 'webaudio';
            bufferRef.current = buffer;
            return startWebAudioLoop(ctx, buffer);
          })
          .then((ok) => {
            if (!ok) setPlayError(true);
          })
          .catch(() => {
            setPlayError(true);
          });
      }
    }
  }, [src, pausePlayback, publishNowPlaying, startWebAudioLoop]);
  toggleRef.current = togglePlay;

  const toggleMute = useCallback(() => {
    const nextMuted = !muted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    audioManager.setMuted(nextMuted);
    syncMasterGain(nextMuted);
  }, [muted, syncMasterGain]);

  if (!resolvedTrack) return null;

  if (variant === 'dock') {
    return (
      <div className="nl-song-dock" dir="ltr">
        {resolvedTrack.coverUrl ? (
          <img
            src={resolvedTrack.coverUrl}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="nl-song-dock__art"
          />
        ) : (
          <div
            aria-hidden="true"
            className="nl-song-dock__art"
            style={{ background: resolvedTrack.coverColor }}
          />
        )}
        <div aria-hidden="true" className="nl-song-dock__scrim" />
        <div className="nl-song-dock__overlay">
          <div className="nl-song-dock__title" dir="auto" title={resolvedTrack.title}>
            {resolvedTrack.title}
          </div>
          {resolvedTrack.artist && (
            <div className="nl-song-dock__artist" dir="auto" title={resolvedTrack.artist}>
              {resolvedTrack.artist}
            </div>
          )}
          <div className="nl-song-dock__controls">
            <button
              type="button"
              className="nl-song-dock__icon-btn"
              onClick={togglePlay}
              aria-label={playing ? 'Pause Song' : playError ? 'Retry Song' : 'Play Song'}
              title={playing ? 'Pause' : playError ? 'Retry' : 'Play'}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              type="button"
              className="nl-song-dock__icon-btn"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute Song' : 'Mute Song'}
              title={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            {canRemove && onRemove && (
              <button
                type="button"
                className="nl-song-dock__icon-btn"
                onClick={onRemove}
                aria-label="Remove Song"
                title="Remove"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="nl-theme-song" dir="rtl">
      <span className="nl-theme-song__cover" style={{ background: resolvedTrack.coverColor }}>
        {resolvedTrack.coverUrl ? (
          <img src={resolvedTrack.coverUrl} alt="" loading="lazy" decoding="async" />
        ) : (
          <span>{getInitials(resolvedTrack.title)}</span>
        )}
      </span>
      <span className="nl-theme-song__tube">
        <span className="nl-theme-song__eq" data-on={playing ? 'true' : 'false'}>
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="nl-theme-song__name">{resolvedTrack.title}</span>
        {resolvedTrack.artist && (
          <span className="nl-theme-song__artist">{resolvedTrack.artist}</span>
        )}
      </span>
      <button
        type="button"
        className="nl-theme-song__vol"
        onClick={togglePlay}
        aria-label={playing ? 'Stop Song' : playError ? 'Retry Song' : 'Play Song'}
        title={playing ? 'Stop' : playError ? 'Retry' : 'Play'}
      >
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </button>
      {canRemove && onRemove && (
        <button
          type="button"
          className="nl-theme-song__remove"
          onClick={onRemove}
          aria-label="Remove Song"
          title="Remove"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
