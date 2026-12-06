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

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const destroyHlsRef = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(() => audioManager.isMuted());
  const [playError, setPlayError] = useState(false);
  const trackRef = useRef(resolvedTrack);
  trackRef.current = resolvedTrack;

  useEffect(() => {
    return audioManager.subscribeMuted(() => {
      const next = audioManager.isMuted();
      setMuted(next);
      if (audioRef.current) {
        audioRef.current.muted = next;
      }
    });
  }, []);

  const toggleRef = useRef<() => void>(() => {});
  const controlsRef = useRef<NowPlayingControls>({
    toggle: () => toggleRef.current(),
    stop: () => toggleRef.current(),
  });

  const clipStart = Math.max(0, start ?? 0);
  const clipEnd = end && end > clipStart ? end : null;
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

  useEffect(() => {
    if (!src) return;

    let disposed = false;
    setPlayError(false);
    const a = new Audio();
    a.preload = 'metadata';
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
      audioManager.stopAllExcept('profile');
      el.muted = audioManager.isMuted();
      el.volume = FULL_VOL;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (disposed) return;
          setPlayError(false);
          setPlaying(true);
          publishNowPlaying();
          audioManager.play('profile', { force: true }).catch(() => {});
        }).catch(() => {
          started = false;
        });
      } else {
        setPlayError(false);
        setPlaying(true);
        publishNowPlaying();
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
      nowPlayingBus.clear('profile');
    };
    const onPause = () => {
      if (!disposed) {
        setPlaying(false);
      }
    };
    const onPlay = () => {
      if (!disposed) {
        setPlayError(false);
        setPlaying(true);
      }
    };

    a.addEventListener('canplay', onCanPlay, { once: true });
    a.addEventListener('ended', onEnded);
    a.addEventListener('pause', onPause);
    a.addEventListener('play', onPlay);
    if (onTime) a.addEventListener('timeupdate', onTime);

    void attachUniversalAudioSource(a, src).then((cleanup) => {
      if (disposed) {
        cleanup();
        return;
      }
      destroyHlsRef.current = cleanup;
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
      a.removeEventListener('pause', onPause);
      a.removeEventListener('play', onPlay);
      if (onTime) a.removeEventListener('timeupdate', onTime);
      window.removeEventListener('pointerdown', kick);
      window.removeEventListener('touchend', kick);
      window.removeEventListener('keydown', kick);
      audioManager.stop('profile');
      audioManager.unregister('profile');
      audioManager.releaseExclusive('profile_song');
      nowPlayingBus.clear('profile');
      try {
        destroyHlsRef.current?.();
      } catch {
        /* noop */
      }
      destroyHlsRef.current = null;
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
  }, [src, clipStart, clipEnd, publishNowPlaying]);

  const togglePlay = useCallback(() => {
    const a = audioRef.current;
    if (!a || !src) return;
    if (a.paused) {
      setPlayError(false);
      audioManager.stopAllExcept('profile');
      audioManager.requestExclusive('profile', 'profile_song');
      a.muted = audioManager.isMuted();
      a.volume = FULL_VOL;
      const attemptPlay = async () => {
        try {
          if (a.readyState === 0 && !a.src) {
            destroyHlsRef.current?.();
            destroyHlsRef.current = await attachUniversalAudioSource(a, src);
          }
          await a.play();
          setPlaying(true);
          publishNowPlaying();
          audioManager.play('profile', { force: true }).catch(() => {});
        } catch (err) {
          console.warn('[ThemeSongBar] playback failed, retrying source attach:', err);
          try {
            destroyHlsRef.current?.();
            destroyHlsRef.current = await attachUniversalAudioSource(a, src);
            a.volume = FULL_VOL;
            await a.play();
            setPlaying(true);
            publishNowPlaying();
            audioManager.play('profile', { force: true }).catch(() => {});
          } catch (retryErr) {
            console.warn('[ThemeSongBar] retry playback failed:', retryErr);
            setPlaying(false);
            setPlayError(true);
            nowPlayingBus.clear('profile');
          }
        }
      };
      void attemptPlay();
    } else {
      audioManager.stop('profile');
      setPlaying(false);
      nowPlayingBus.clear('profile');
    }
  }, [src, publishNowPlaying]);
  toggleRef.current = togglePlay;

  const toggleMute = useCallback(() => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    audioManager.setMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }
  }, [muted]);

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
