import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Minimize2, X } from 'lucide-react';
import { useYouTubeIframeApi } from './useYouTubeIframeApi';
import { formatDuration } from './format';

interface YouTubePlayerProps {
  videoId: string;
  autoplay?: boolean;
  onClose?: () => void;
}

export function YouTubePlayer({ videoId, autoplay = true, onClose }: YouTubePlayerProps) {
  const apiReady = useYouTubeIframeApi();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YT.Player | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastSecRef = useRef<number>(-1);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const isFullscreen = isNativeFullscreen || isPseudoFullscreen;

  const killCaptions = useCallback((p: YT.Player) => {
    try { p.unloadModule('captions'); } catch (err) { void err; }
    try { p.unloadModule('cc'); } catch (err) { void err; }
  }, []);

  useEffect(() => {
    if (!apiReady || !hostRef.current) return;
    lastSecRef.current = -1;
    setCurrent(0);
    if (fillRef.current) {
      fillRef.current.style.width = '100%';
      fillRef.current.style.transformOrigin = 'left center';
      fillRef.current.style.transform = 'scaleX(0)';
    }
    const hostEl = hostRef.current;
    const placeholder = document.createElement('div');
    hostEl.appendChild(placeholder);

    const player = new window.YT.Player(placeholder, {
      width: '100%',
      height: '100%',
      host: 'https://www.youtube-nocookie.com',
      videoId,
      playerVars: {
        controls: 0,
        modestbranding: 1,
        rel: 0,
        iv_load_policy: 3,
        disablekb: 1,
        playsinline: 1,
        fs: 0,
        cc_load_policy: 0,
        hl: 'en',
        autoplay: autoplay ? 1 : 0,
      },
      events: {
        onReady: (e) => {
          playerRef.current = e.target;
          setReady(true);
          setDuration(e.target.getDuration());
          setMuted(e.target.isMuted());
          killCaptions(e.target);
          if (autoplay) { e.target.playVideo(); }
        },
        onStateChange: (e) => {
          const S = window.YT.PlayerState;
          setPlaying(e.data === S.PLAYING);
          const dur = e.target.getDuration();
          if (dur) setDuration(dur);
          if (e.data === S.PLAYING) { killCaptions(e.target); }
        },
      },
    });
    playerRef.current = player;

    return () => {
      try { player.destroy(); } catch { /* noop */ }
      playerRef.current = null;
      if (hostEl) { hostEl.innerHTML = ''; }
    };
  }, [apiReady, videoId, autoplay, killCaptions]);

  // Progress ticker runs ONLY while playing.
  // Fill bar animates imperatively via scaleX; React state updates once per whole second.
  useEffect(() => {
    if (!playing) return;
    const loop = () => {
      const p = playerRef.current;
      if (p && typeof p.getCurrentTime === 'function') {
        const cur = p.getCurrentTime();
        const dur = p.getDuration();
        const wholeSec = Math.floor(cur);
        if (wholeSec !== lastSecRef.current) {
          lastSecRef.current = wholeSec;
          setCurrent(cur);
        }
        if (dur && fillRef.current) {
          const ratio = Math.min(1, Math.max(0, cur / dur));
          fillRef.current.style.width = '100%';
          fillRef.current.style.transformOrigin = 'left center';
          fillRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
        }
      }
      rafRef.current = window.requestAnimationFrame(loop);
    };
    rafRef.current = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafRef.current);
  }, [playing]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && playerRef.current && typeof playerRef.current.pauseVideo === 'function') {
        playerRef.current.pauseVideo();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const togglePlay = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    if (playing) { p.pauseVideo(); } else { p.playVideo(); }
  }, [playing]);

  const toggleMute = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    if (p.isMuted()) { p.unMute(); setMuted(false); } else { p.mute(); setMuted(true); }
  }, []);

  const seek = useCallback((clientX: number, el: HTMLDivElement) => {
    const p = playerRef.current;
    if (!p) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const dur = p.getDuration() || duration;
    const targetSec = ratio * dur;
    p.seekTo(targetSec, true);
    if (fillRef.current) {
      fillRef.current.style.width = '100%';
      fillRef.current.style.transformOrigin = 'left center';
      fillRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
    lastSecRef.current = Math.floor(targetSec);
    setCurrent(targetSec);
  }, [duration]);

  const onTrackClick = useCallback((ev: React.MouseEvent<HTMLDivElement>) => {
    seek(ev.clientX, ev.currentTarget);
  }, [seek]);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsNativeFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  useEffect(() => {
    if (!isPseudoFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsPseudoFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isPseudoFullscreen]);

  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    if (!el) return;

    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };

    if (isPseudoFullscreen) {
      setIsPseudoFullscreen(false);
      return;
    }

    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (typeof doc.exitFullscreen === 'function') {
        doc.exitFullscreen().catch(() => setIsNativeFullscreen(false));
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        try {
          doc.webkitExitFullscreen();
        } catch {
          // ignore
        }
        setIsNativeFullscreen(false);
      }
      return;
    }

    if (typeof el.requestFullscreen === 'function') {
      el.requestFullscreen().catch(() => {
        setIsPseudoFullscreen(true);
      });
      return;
    }

    if (typeof el.webkitRequestFullscreen === 'function') {
      try {
        const res = el.webkitRequestFullscreen();
        if (res && typeof (res as Promise<void>).catch === 'function') {
          (res as Promise<void>).catch(() => setIsPseudoFullscreen(true));
        }
        return;
      } catch {
        // fall through to pseudo-fullscreen
      }
    }

    setIsPseudoFullscreen(true);
  }, [isPseudoFullscreen]);

  return (
    <div
      className={`nl-tube-player${isPseudoFullscreen ? ' nl-tube-player--pseudo-fs' : ''}`}
      ref={wrapRef}
    >
      <div className="nl-tube-stage">
        <div ref={hostRef} className="nl-tube-iframe-host" />
        <button className="nl-tube-surface" onClick={togglePlay} aria-label="Play or pause" />
        {onClose ? (
          <button className="nl-tube-vclose" onClick={onClose} type="button" aria-label="Close video">
            <X size={18} />
          </button>
        ) : null}
        {!ready ? <div className="nl-tube-spinner" aria-hidden="true" /> : null}
      </div>
      <div className="nl-tube-controls">
        <button className="nl-tube-ctl" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <div className="nl-tube-track" onClick={onTrackClick} role="slider" aria-label="Seek" tabIndex={0}>
          <div className="nl-tube-track-fill" ref={fillRef} />
        </div>
        <span className="nl-tube-time">{formatDuration(current)} / {formatDuration(duration)}</span>
        <button className="nl-tube-ctl" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button
          className="nl-tube-ctl"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
          {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
      </div>
    </div>
  );
}
