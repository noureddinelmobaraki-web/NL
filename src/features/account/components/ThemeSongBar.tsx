import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Play, Pause, Volume2, VolumeX, X } from 'lucide-react';
import { useMusicStore } from '../../music/store/musicStore';
import { getInitials } from '../../music/utils/cover';
import { audioManager } from '../../../audio/audioManager';
import { nowPlayingBus, type NowPlayingControls } from '../../../audio/nowPlayingBus';
import {
  attachUniversalAudioSource,
  normalizeThemeSongAssetUrl,
  normalizeThemeSongMeta,
  type ThemeSongMeta,
} from '../themeSongTypes';

const FULL_VOL = 0.85;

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

  const audioARef = useRef<HTMLAudioElement | null>(null);
  const audioBRef = useRef<HTMLAudioElement | null>(null);
  const destroyHlsARef = useRef<(() => void) | null>(null);
  const destroyHlsBRef = useRef<(() => void) | null>(null);
  const activeDeckRef = useRef<'A' | 'B'>('A');
  const crossfadeInProgressRef = useRef(false);
  const crossfadeRafRef = useRef<number | null>(null);
  const monitorRafRef = useRef<number | null>(null);
  const isPlayingRef = useRef(false);
  const mutedRef = useRef(audioManager.isMuted());

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(() => audioManager.isMuted());
  const [playError, setPlayError] = useState(false);
  const trackRef = useRef(resolvedTrack);
  trackRef.current = resolvedTrack;

  const getDecks = useCallback(() => {
    const active = activeDeckRef.current === 'A' ? audioARef.current : audioBRef.current;
    const standby = activeDeckRef.current === 'A' ? audioBRef.current : audioARef.current;
    return { active, standby };
  }, []);

  const cancelAllRafs = useCallback(() => {
    if (crossfadeRafRef.current !== null) {
      cancelAnimationFrame(crossfadeRafRef.current);
      crossfadeRafRef.current = null;
    }
    if (monitorRafRef.current !== null) {
      cancelAnimationFrame(monitorRafRef.current);
      monitorRafRef.current = null;
    }
  }, []);

  const pauseBothDecks = useCallback(() => {
    cancelAllRafs();
    crossfadeInProgressRef.current = false;
    isPlayingRef.current = false;
    try {
      audioARef.current?.pause();
    } catch {
      /* noop */
    }
    try {
      audioBRef.current?.pause();
    } catch {
      /* noop */
    }
  }, [cancelAllRafs]);

  useEffect(() => {
    return audioManager.subscribeMuted(() => {
      const next = audioManager.isMuted();
      mutedRef.current = next;
      setMuted(next);
      if (audioARef.current) audioARef.current.muted = next;
      if (audioBRef.current) audioBRef.current.muted = next;
      if (!crossfadeInProgressRef.current) {
        const { active } = getDecks();
        if (active) active.volume = next ? 0 : FULL_VOL;
      }
    });
  }, [getDecks]);

  const toggleRef = useRef<() => void>(() => {});
  const controlsRef = useRef<NowPlayingControls>({
    toggle: () => toggleRef.current(),
    stop: () => toggleRef.current(),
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

  const startMonitorLoopRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!src) return;

    let disposed = false;
    setPlayError(false);
    activeDeckRef.current = 'A';
    crossfadeInProgressRef.current = false;
    isPlayingRef.current = false;

    const deckA = new Audio();
    const deckB = new Audio();
    deckA.preload = 'auto';
    deckB.preload = 'auto';
    deckA.loop = false;
    deckB.loop = false;
    audioARef.current = deckA;
    audioBRef.current = deckB;

    audioManager.register('profile', deckA, FULL_VOL);
    audioManager.requestExclusive('profile', 'profile_song');

    const getEffectiveBounds = (el: HTMLAudioElement) => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      const effectiveEnd =
        customClipEnd !== null
          ? dur > 0
            ? Math.min(customClipEnd, dur)
            : customClipEnd
          : dur;
      const clipDuration = effectiveEnd > clipStart ? effectiveEnd - clipStart : 0;
      const crossfadeSec =
        clipDuration > 0 ? Math.min(3.0, Math.max(0.8, clipDuration * 0.25)) : 3.0;
      return { effectiveEnd, clipDuration, crossfadeSec };
    };

    const beginCrossfade = (
      outgoing: HTMLAudioElement,
      incoming: HTMLAudioElement,
      outgoingName: 'A' | 'B',
      crossfadeSec: number,
      remainingSec: number,
    ) => {
      if (disposed || crossfadeInProgressRef.current || !isPlayingRef.current) return;
      crossfadeInProgressRef.current = true;

      try {
        incoming.currentTime = clipStart;
      } catch {
        /* noop */
      }
      incoming.muted = mutedRef.current;
      incoming.volume = 0;

      const fadeDurationMs = Math.max(600, Math.min(crossfadeSec, Math.max(0.6, remainingSec)) * 1000);
      const nextDeckName: 'A' | 'B' = outgoingName === 'A' ? 'B' : 'A';

      const playPromise = incoming.play();
      const startRamp = () => {
        if (disposed || !isPlayingRef.current) {
          try {
            incoming.pause();
          } catch {
            /* noop */
          }
          crossfadeInProgressRef.current = false;
          return;
        }
        const startedAt = performance.now();

        const stepFade = (now: number) => {
          if (disposed || !isPlayingRef.current) {
            crossfadeRafRef.current = null;
            crossfadeInProgressRef.current = false;
            return;
          }
          const t = Math.min(1, Math.max(0, (now - startedAt) / fadeDurationMs));
          const isMutedNow = mutedRef.current;
          // Equal-power cosine/sine crossfade curve so perceived loudness stays smooth
          outgoing.volume = isMutedNow ? 0 : Math.max(0, Math.min(1, FULL_VOL * Math.cos(t * Math.PI * 0.5)));
          incoming.volume = isMutedNow ? 0 : Math.max(0, Math.min(1, FULL_VOL * Math.sin(t * Math.PI * 0.5)));
          outgoing.muted = isMutedNow;
          incoming.muted = isMutedNow;

          if (t >= 1 || outgoing.ended) {
            crossfadeRafRef.current = null;
            try {
              outgoing.pause();
              outgoing.currentTime = clipStart;
            } catch {
              /* noop */
            }
            outgoing.volume = 0;
            incoming.volume = mutedRef.current ? 0 : FULL_VOL;
            incoming.muted = mutedRef.current;
            activeDeckRef.current = nextDeckName;
            audioManager.register('profile', incoming, FULL_VOL);
            crossfadeInProgressRef.current = false;
            return;
          }
          crossfadeRafRef.current = requestAnimationFrame(stepFade);
        };

        crossfadeRafRef.current = requestAnimationFrame(stepFade);
      };

      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(startRamp).catch(() => {
          crossfadeInProgressRef.current = false;
        });
      } else {
        startRamp();
      }
    };

    const monitorTick = () => {
      if (disposed || !isPlayingRef.current) {
        monitorRafRef.current = null;
        return;
      }
      const activeName = activeDeckRef.current;
      const activeEl = activeName === 'A' ? deckA : deckB;
      const standbyEl = activeName === 'A' ? deckB : deckA;

      if (!activeEl.paused && !crossfadeInProgressRef.current) {
        const { effectiveEnd, crossfadeSec } = getEffectiveBounds(activeEl);
        if (effectiveEnd > clipStart + 3) {
          const remaining = effectiveEnd - activeEl.currentTime;
          if (remaining <= crossfadeSec && remaining > 0.05) {
            beginCrossfade(activeEl, standbyEl, activeName, crossfadeSec, remaining);
          } else if (remaining <= 0.05) {
            try {
              activeEl.currentTime = clipStart;
            } catch {
              /* noop */
            }
          }
        }
      }
      monitorRafRef.current = requestAnimationFrame(monitorTick);
    };

    const startMonitorLoop = () => {
      if (monitorRafRef.current !== null) cancelAnimationFrame(monitorRafRef.current);
      if (!disposed && isPlayingRef.current) {
        monitorRafRef.current = requestAnimationFrame(monitorTick);
      }
    };
    startMonitorLoopRef.current = startMonitorLoop;

    let started = false;

    const startOnce = () => {
      if (started || disposed) return;
      const el = activeDeckRef.current === 'A' ? deckA : deckB;
      started = true;
      try {
        if (clipStart) el.currentTime = clipStart;
      } catch {
        /* noop */
      }
      audioManager.stopAllExcept('profile');
      const isMutedNow = audioManager.isMuted();
      mutedRef.current = isMutedNow;
      el.muted = isMutedNow;
      el.volume = isMutedNow ? 0 : FULL_VOL;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (disposed) return;
          isPlayingRef.current = true;
          setPlayError(false);
          setPlaying(true);
          publishNowPlaying();
          startMonitorLoop();
          audioManager.play('profile', { force: true }).catch(() => {});
        }).catch(() => {
          started = false;
        });
      } else {
        isPlayingRef.current = true;
        setPlayError(false);
        setPlaying(true);
        publishNowPlaying();
        startMonitorLoop();
      }
    };

    const handleDeckEnded = (deckName: 'A' | 'B') => () => {
      if (disposed) return;
      const deckEl = deckName === 'A' ? deckA : deckB;
      // Only act if this is the active deck and not currently finishing a crossfade
      if (activeDeckRef.current !== deckName || crossfadeInProgressRef.current) return;
      if (!isPlayingRef.current) return;

      // Background-tab fallback: restart seamlessly from clipStart so loop never dies
      try {
        deckEl.currentTime = clipStart;
      } catch {
        /* noop */
      }
      deckEl.muted = mutedRef.current;
      deckEl.volume = mutedRef.current ? 0 : FULL_VOL;
      deckEl.play().catch(() => {
        if (!disposed) {
          isPlayingRef.current = false;
          setPlaying(false);
          nowPlayingBus.clear('profile');
        }
      });
    };

    const handleDeckPause = (deckName: 'A' | 'B') => () => {
      if (disposed) return;
      // Ignore outgoing deck pause during/after crossfade handoff
      if (activeDeckRef.current !== deckName || crossfadeInProgressRef.current) return;
      if (isPlayingRef.current) {
        pauseBothDecks();
        setPlaying(false);
        nowPlayingBus.clear('profile');
      }
    };

    const handleDeckPlay = (deckName: 'A' | 'B') => () => {
      if (disposed) return;
      if (activeDeckRef.current === deckName) {
        isPlayingRef.current = true;
        setPlayError(false);
        setPlaying(true);
        startMonitorLoop();
      }
    };

    const onCanPlayA = () => startOnce();
    const onEndedA = handleDeckEnded('A');
    const onEndedB = handleDeckEnded('B');
    const onPauseA = handleDeckPause('A');
    const onPauseB = handleDeckPause('B');
    const onPlayA = handleDeckPlay('A');
    const onPlayB = handleDeckPlay('B');

    deckA.addEventListener('canplay', onCanPlayA, { once: true });
    deckA.addEventListener('ended', onEndedA);
    deckB.addEventListener('ended', onEndedB);
    deckA.addEventListener('pause', onPauseA);
    deckB.addEventListener('pause', onPauseB);
    deckA.addEventListener('play', onPlayA);
    deckB.addEventListener('play', onPlayB);

    void Promise.all([
      attachUniversalAudioSource(deckA, src),
      attachUniversalAudioSource(deckB, src),
    ]).then(([cleanupA, cleanupB]) => {
      if (disposed) {
        cleanupA();
        cleanupB();
        return;
      }
      destroyHlsARef.current = cleanupA;
      destroyHlsBRef.current = cleanupB;
      startOnce();
    });

    const kick = () => startOnce();
    window.addEventListener('pointerdown', kick, { once: true });
    window.addEventListener('touchend', kick, { once: true });
    window.addEventListener('keydown', kick, { once: true });

    return () => {
      disposed = true;
      startMonitorLoopRef.current = () => {};
      pauseBothDecks();
      deckA.removeEventListener('canplay', onCanPlayA);
      deckA.removeEventListener('ended', onEndedA);
      deckB.removeEventListener('ended', onEndedB);
      deckA.removeEventListener('pause', onPauseA);
      deckB.removeEventListener('pause', onPauseB);
      deckA.removeEventListener('play', onPlayA);
      deckB.removeEventListener('play', onPlayB);
      window.removeEventListener('pointerdown', kick);
      window.removeEventListener('touchend', kick);
      window.removeEventListener('keydown', kick);
      audioManager.stop('profile');
      audioManager.unregister('profile');
      audioManager.releaseExclusive('profile_song');
      nowPlayingBus.clear('profile');
      try {
        destroyHlsARef.current?.();
      } catch {
        /* noop */
      }
      try {
        destroyHlsBRef.current?.();
      } catch {
        /* noop */
      }
      destroyHlsARef.current = null;
      destroyHlsBRef.current = null;
      for (const deck of [deckA, deckB]) {
        try {
          deck.pause();
        } catch {
          /* noop */
        }
        deck.src = '';
        deck.load();
      }
      audioARef.current = null;
      audioBRef.current = null;
      setPlaying(false);
    };
  }, [src, clipStart, customClipEnd, publishNowPlaying, pauseBothDecks]);

  const togglePlay = useCallback(() => {
    const { active } = getDecks();
    if (!active || !src) return;
    if (!isPlayingRef.current || active.paused) {
      setPlayError(false);
      audioManager.stopAllExcept('profile');
      audioManager.requestExclusive('profile', 'profile_song');
      const isMutedNow = audioManager.isMuted();
      mutedRef.current = isMutedNow;
      active.muted = isMutedNow;
      active.volume = isMutedNow ? 0 : FULL_VOL;
      const attemptPlay = async () => {
        try {
          if (active.readyState === 0 && !active.src) {
            const isA = activeDeckRef.current === 'A';
            if (isA) {
              destroyHlsARef.current?.();
              destroyHlsARef.current = await attachUniversalAudioSource(active, src);
            } else {
              destroyHlsBRef.current?.();
              destroyHlsBRef.current = await attachUniversalAudioSource(active, src);
            }
          }
          await active.play();
          isPlayingRef.current = true;
          setPlaying(true);
          publishNowPlaying();
          startMonitorLoopRef.current();
          audioManager.play('profile', { force: true }).catch(() => {});
        } catch (err) {
          console.warn('[ThemeSongBar] playback failed, retrying source attach:', err);
          try {
            const isA = activeDeckRef.current === 'A';
            if (isA) {
              destroyHlsARef.current?.();
              destroyHlsARef.current = await attachUniversalAudioSource(active, src);
            } else {
              destroyHlsBRef.current?.();
              destroyHlsBRef.current = await attachUniversalAudioSource(active, src);
            }
            active.muted = mutedRef.current;
            active.volume = mutedRef.current ? 0 : FULL_VOL;
            await active.play();
            isPlayingRef.current = true;
            setPlaying(true);
            publishNowPlaying();
            startMonitorLoopRef.current();
            audioManager.play('profile', { force: true }).catch(() => {});
          } catch (retryErr) {
            console.warn('[ThemeSongBar] retry playback failed:', retryErr);
            isPlayingRef.current = false;
            setPlaying(false);
            setPlayError(true);
            nowPlayingBus.clear('profile');
          }
        }
      };
      void attemptPlay();
    } else {
      pauseBothDecks();
      audioManager.stop('profile');
      setPlaying(false);
      nowPlayingBus.clear('profile');
    }
  }, [src, getDecks, publishNowPlaying, pauseBothDecks]);
  toggleRef.current = togglePlay;

  const toggleMute = useCallback(() => {
    const nextMuted = !muted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    audioManager.setMuted(nextMuted);
    if (audioARef.current) audioARef.current.muted = nextMuted;
    if (audioBRef.current) audioBRef.current.muted = nextMuted;
    if (!crossfadeInProgressRef.current) {
      const { active } = getDecks();
      if (active) active.volume = nextMuted ? 0 : FULL_VOL;
    }
  }, [muted, getDecks]);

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
          <div className="nl-song-dock__title" title={resolvedTrack.title}>
            {resolvedTrack.title}
          </div>
          {resolvedTrack.artist && (
            <div className="nl-song-dock__artist" title={resolvedTrack.artist}>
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
