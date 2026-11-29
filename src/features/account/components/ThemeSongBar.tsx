import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Play, Pause, X } from 'lucide-react';
import { useMusicStore } from '../../music/store/musicStore';
import { getInitials } from '../../music/utils/cover';
import { audioManager } from '../../../audio/audioManager';
import { nowPlayingBus, type NowPlayingControls } from '../../../audio/nowPlayingBus';
import {
  attachUniversalAudioSource,
  normalizeThemeSongMeta,
  type ThemeSongMeta,
} from '../themeSongTypes';

const FULL_VOL = 0.85;

export function ThemeSongBar({
  songId,
  themeSongMeta,
  start,
  end,
  canRemove = false,
  onRemove,
}: {
  songId: string | null | undefined;
  themeSongMeta?: ThemeSongMeta | Record<string, unknown> | null;
  start?: number | null;
  end?: number | null;
  canRemove?: boolean;
  onRemove?: () => void;
}) {
  const normalizedMeta = useMemo(
    () => normalizeThemeSongMeta(themeSongMeta),
    [themeSongMeta],
  );

  // Hydrate NL Music tracks on-demand if a legacy songId is referenced before visiting Music page
  useEffect(() => {
    if (!normalizedMeta && songId && useMusicStore.getState().tracks.length === 0) {
      void useMusicStore.getState().hydrateTracks();
    }
  }, [normalizedMeta, songId]);

  const legacyTrack =
    useMusicStore(
      useCallback(
        (s) =>
          !normalizedMeta && songId
            ? s.tracks.find((t) => t.id === songId) ?? null
            : null,
        [normalizedMeta, songId],
      ),
    ) ??
    (!normalizedMeta && songId
      ? useMusicStore.getState().tracks.find((t) => t.id === songId) ?? null
      : null);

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
    if (legacyTrack) {
      return {
        id: legacyTrack.id,
        title: legacyTrack.title,
        artist: legacyTrack.artist ?? '',
        coverUrl: legacyTrack.coverUrl,
        coverColor: legacyTrack.coverColor,
        src: legacyTrack.src,
      };
    }
    return null;
  }, [normalizedMeta, legacyTrack]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const trackRef = useRef(resolvedTrack);
  trackRef.current = resolvedTrack;

  const toggleRef = useRef<() => void>(() => {});
  const controlsRef = useRef<NowPlayingControls>({
    toggle: () => toggleRef.current(),
    stop: () => toggleRef.current(),
  });

  const clipStart = Math.max(0, start ?? 0);
  const clipEnd = end && end > clipStart ? end : null;
  const src = resolvedTrack?.src ?? null;

  useEffect(() => {
    if (!src) return;

    let disposed = false;
    let destroyHls: (() => void) | null = null;
    const a = new Audio();
    a.preload = 'metadata';
    a.crossOrigin = 'anonymous';
    audioRef.current = a;

    audioManager.register('profile', a, FULL_VOL);
    audioManager.requestExclusive('profile', 'profile_song');

    let started = false;

    const startOnce = () => {
      if (started || disposed) return;
      const el = audioRef.current;
      if (!el) return;
      started = true;
      try {
        if (clipStart) el.currentTime = clipStart;
      } catch {
        /* noop */
      }
      el.volume = FULL_VOL;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (disposed) return;
          setPlaying(true);
          nowPlayingBus.publish({
            source: 'profile',
            title: trackRef.current?.title ?? 'Profile Song',
            subtitle: trackRef.current?.artist,
            artworkUrl: trackRef.current?.coverUrl,
            isPlaying: true,
            controls: controlsRef.current,
          });
          audioManager.play('profile').catch(() => {});
        }).catch(() => {
          started = false;
        });
      } else {
        setPlaying(true);
        nowPlayingBus.publish({
          source: 'profile',
          title: trackRef.current?.title ?? 'Profile Song',
          subtitle: trackRef.current?.artist,
          artworkUrl: trackRef.current?.coverUrl,
          isPlaying: true,
          controls: controlsRef.current,
        });
      }
    };

    const onTime =
      clipEnd == null
        ? null
        : () => {
            const el = audioRef.current;
            if (el && el.currentTime >= clipEnd) {
              try {
                el.currentTime = clipStart;
              } catch {
                /* noop */
              }
            }
          };

    const onCanPlay = () => {
      startOnce();
    };
    const onEnded = () => {
      setPlaying(false);
    };

    a.addEventListener('canplay', onCanPlay, { once: true });
    a.addEventListener('ended', onEnded);
    if (onTime) a.addEventListener('timeupdate', onTime);

    void attachUniversalAudioSource(a, src).then((cleanup) => {
      if (disposed) {
        cleanup();
        return;
      }
      destroyHls = cleanup;
      startOnce();
    });

    const kick = () => startOnce();
    window.addEventListener('pointerdown', kick, { once: true });
    window.addEventListener('touchend', kick, { once: true });
    window.addEventListener('keydown', kick, { once: true });

    return () => {
      disposed = true;
      a.removeEventListener('canplay', onCanPlay);
      a.removeEventListener('ended', onEnded);
      if (onTime) a.removeEventListener('timeupdate', onTime);
      window.removeEventListener('pointerdown', kick);
      window.removeEventListener('touchend', kick);
      window.removeEventListener('keydown', kick);
      audioManager.stop('profile');
      audioManager.unregister('profile');
      audioManager.releaseExclusive('profile_song');
      nowPlayingBus.clear('profile');
      try {
        destroyHls?.();
      } catch {
        /* noop */
      }
      try {
        a.pause();
      } catch {
        /* noop */
      }
      a.src = '';
      a.load();
      audioRef.current = null;
      setPlaying(false);
    };
  }, [src, clipStart, clipEnd]);

  const togglePlay = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      a.volume = FULL_VOL;
      a.play()
        .then(() => {
          setPlaying(true);
          nowPlayingBus.publish({
            source: 'profile',
            title: trackRef.current?.title ?? 'Profile Song',
            subtitle: trackRef.current?.artist,
            artworkUrl: trackRef.current?.coverUrl,
            isPlaying: true,
            controls: controlsRef.current,
          });
          audioManager.play('profile').catch(() => {});
        })
        .catch(() => {});
    } else {
      audioManager.stop('profile');
      setPlaying(false);
      nowPlayingBus.clear('profile');
    }
  }, []);
  toggleRef.current = togglePlay;

  if (!resolvedTrack) return null;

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
        aria-label={playing ? 'Stop Song' : 'Play Song'}
        title={playing ? 'Stop' : 'Play'}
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
