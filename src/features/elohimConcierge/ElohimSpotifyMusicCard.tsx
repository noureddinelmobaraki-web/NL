/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Spotify-style compact audio player card for Elohim's direct in-Sanctum stage.
 * Supports direct audio URLs and Cloudflare R2 HLS (`.m3u8`) streams via lazy `hls.js`.
 */

import { memo, type MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import type Hls from 'hls.js';
import type { CallOrbAudioPayload } from '../call/callTypes';

export interface ElohimSpotifyMusicCardProps {
  payload: CallOrbAudioPayload;
  onRequestNextTrack?: () => void;
  onRequestPrevTrack?: () => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem < 10 ? `0${rem}` : rem}`;
}

const VOLUME_SVG = (
  <svg className="elohim-sp-volume-btn" width={22} height={19} fill="currentColor" viewBox="0 0 24 24">
    <path fillRule="evenodd" d="M11.26 3.691A1.2 1.2 0 0 1 12 4.8v14.4a1.199 1.199 0 0 1-2.048.848L5.503 15.6H2.4a1.2 1.2 0 0 1-1.2-1.2V9.6a1.2 1.2 0 0 1 1.2-1.2h3.103l4.449-4.448a1.2 1.2 0 0 1 1.308-.26Zm6.328-.176a1.2 1.2 0 0 1 1.697 0A11.967 11.967 0 0 1 22.8 12a11.966 11.966 0 0 1-3.515 8.485 1.2 1.2 0 0 1-1.697-1.697A9.563 9.563 0 0 0 20.4 12a9.565 9.565 0 0 0-2.812-6.788 1.2 1.2 0 0 1 0-1.697Zm-3.394 3.393a1.2 1.2 0 0 1 1.698 0A7.178 7.178 0 0 1 18 12a7.18 7.18 0 0 1-2.108 5.092 1.2 1.2 0 1 1-1.698-1.698A4.782 4.782 0 0 0 15.6 12a4.78 4.78 0 0 0-1.406-3.394 1.2 1.2 0 0 1 0-1.698Z" clipRule="evenodd" />
  </svg>
);

const PREV_SVG = (
  <svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <path fillRule="evenodd" clipRule="evenodd" d="M17.8906 4.20444C19.2197 3.31836 21 4.27115 21 5.86854V18.1315C21 19.7289 19.2197 20.6817 17.8906 19.7956L8.69337 13.6641C7.50591 12.8725 7.50591 11.1276 8.69337 10.3359L17.8906 4.20444ZM19 5.86854L9.80277 12L19 18.1315V5.86854Z" fill="currentColor" />
    <path d="M5 5C5 4.44772 4.55228 4 4 4C3.44772 4 3 4.44772 3 5V19C3 19.5523 3.44772 20 4 20C4.55228 20 5 19.5523 5 19V5Z" fill="currentColor" />
  </svg>
);

const NEXT_SVG = (
  <svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <path fillRule="evenodd" clipRule="evenodd" d="M6.1094 4.20444C4.78029 3.31836 3 4.27115 3 5.86854V18.1315C3 19.7289 4.78029 20.6817 6.1094 19.7956L15.3066 13.6641C16.4941 12.8725 16.4941 11.1276 15.3066 10.3359L6.1094 4.20444ZM5 5.86854L14.1972 12L5 18.1315V5.86854Z" fill="currentColor" />
    <path d="M21 5C21 4.44772 20.5523 4 20 4C19.4477 4 19 4.44772 19 5V19C19 19.5523 19.4477 20 20 20C20.5523 20 21 19.5523 21 19V5Z" fill="currentColor" />
  </svg>
);

const HEART_SVG = (
  <svg width={22} height={19} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
    <path d="M3.343 7.778a4.5 4.5 0 0 1 7.339-1.46L12 7.636l1.318-1.318a4.5 4.5 0 1 1 6.364 6.364L12 20.364l-7.682-7.682a4.501 4.501 0 0 1-.975-4.904Z" />
  </svg>
);

export const ElohimSpotifyMusicCard = memo(function ElohimSpotifyMusicCard({
  payload,
  onRequestNextTrack,
  onRequestPrevTrack,
}: ElohimSpotifyMusicCardProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const volumeRef = useRef(0.82);
  const [isPlaying, setIsPlaying] = useState<boolean>(payload.autoplay !== false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.82);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [liked, setLiked] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    let cancelled = false;
    const cleanupHls = () => { hlsRef.current?.destroy(); hlsRef.current = null; };
    cleanupHls();
    setCurrentTime(0);
    setDuration(0);
    audio.volume = volumeRef.current;

    const startPlayback = () => {
      if (cancelled || payload.autoplay === false) { setIsPlaying(false); return; }
      void audio.play().then(() => { if (!cancelled) setIsPlaying(true); }).catch(() => { if (!cancelled) setIsPlaying(false); });
    };

    const isHlsUrl = /\.m3u8(?:$|\?)/i.test(payload.url);
    if (isHlsUrl && !audio.canPlayType('application/vnd.apple.mpegurl')) {
      void import('hls.js').then(({ default: HlsCtor }) => {
        if (cancelled || !audioRef.current) return;
        if (HlsCtor.isSupported()) {
          const hls = new HlsCtor({ enableWorker: true });
          hlsRef.current = hls;
          hls.loadSource(payload.url);
          hls.attachMedia(audioRef.current);
          hls.on(HlsCtor.Events.MANIFEST_PARSED, startPlayback);
        } else {
          audioRef.current.src = payload.url;
          startPlayback();
        }
      });
    } else {
      audio.src = payload.url;
      startPlayback();
    }

    return () => {
      cancelled = true;
      cleanupHls();
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
  }, [payload.url, payload.autoplay]);

  useEffect(() => {
    volumeRef.current = volume;
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, []);

  const handleSeek = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    audio.currentTime = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * audio.duration;
    setCurrentTime(audio.currentTime);
  }, []);

  const handleVolumeClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setVolume(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
  }, []);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const volPct = Math.round(volume * 100);

  return (
    <div className="elohim-spotify-card" data-playing={isPlaying ? 'true' : 'false'} onClick={(e) => e.stopPropagation()}>
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => { setIsPlaying(false); onRequestNextTrack?.(); }}
      />
      <div className="elohim-sp-top">
        <div className="elohim-sp-pfp" aria-hidden="true">
          <div className="elohim-sp-playing">
            <div className="elohim-sp-greenline elohim-sp-line-1" />
            <div className="elohim-sp-greenline elohim-sp-line-2" />
            <div className="elohim-sp-greenline elohim-sp-line-3" />
            <div className="elohim-sp-greenline elohim-sp-line-4" />
            <div className="elohim-sp-greenline elohim-sp-line-5" />
          </div>
        </div>
        <div className="elohim-sp-texts">
          <p className="elohim-sp-title-1" dir="auto">{payload.title}</p>
          <p className="elohim-sp-title-2" dir="auto">{payload.artist || 'NL Music'}</p>
        </div>
      </div>

      <div className="elohim-sp-controls">
        <div className="elohim-sp-volume-wrap" data-open={volumeOpen ? 'true' : 'false'}>
          <button type="button" data-compact-touch="true" className="elohim-sp-ctrl-btn" aria-label="Volume" onClick={() => setVolumeOpen((v) => !v)}>
            {VOLUME_SVG}
          </button>
          <div className="elohim-sp-volume" onClick={handleVolumeClick} role="presentation">
            <div className="elohim-sp-slider">
              <div className="elohim-sp-green" style={{ width: `${volPct}%` }} />
            </div>
            <div className="elohim-sp-circle" style={{ left: `${volPct}%` }} />
          </div>
        </div>
        <button type="button" data-compact-touch="true" className="elohim-sp-ctrl-btn" aria-label="Previous" onClick={() => onRequestPrevTrack?.()}>{PREV_SVG}</button>
        <button type="button" data-compact-touch="true" className="elohim-sp-ctrl-btn" aria-label={isPlaying ? 'Pause' : 'Play'} onClick={togglePlay}>
          <svg width={32} height={32} fill="currentColor" viewBox="0 0 24 24">
            {isPlaying ? (
              <path fillRule="evenodd" d="M21.6 12a9.6 9.6 0 1 1-19.2 0 9.6 9.6 0 0 1 19.2 0ZM8.4 9.6a1.2 1.2 0 1 1 2.4 0v4.8a1.2 1.2 0 1 1-2.4 0V9.6Zm6-1.2a1.2 1.2 0 0 0-1.2 1.2v4.8a1.2 1.2 0 1 0 2.4 0V9.6a1.2 1.2 0 0 0-1.2-1.2Z" clipRule="evenodd" />
            ) : (
              <path fillRule="evenodd" d="M21.6 12a9.6 9.6 0 1 1-19.2 0 9.6 9.6 0 0 1 19.2 0ZM9.8 8.75a.9.9 0 0 1 1.37-.76l5.2 3.25a.9.9 0 0 1 0 1.52l-5.2 3.25a.9.9 0 0 1-1.37-.76v-6.5Z" clipRule="evenodd" />
            )}
          </svg>
        </button>
        <button type="button" data-compact-touch="true" className="elohim-sp-ctrl-btn" aria-label="Next" onClick={() => onRequestNextTrack?.()}>{NEXT_SVG}</button>
        <div className="elohim-sp-air" />
        <button type="button" data-compact-touch="true" className="elohim-sp-ctrl-btn" data-liked={liked ? 'true' : 'false'} aria-label="Favorite" onClick={() => setLiked((v) => !v)}>
          {HEART_SVG}
        </button>
      </div>

      <div className="elohim-sp-time" onClick={handleSeek} role="presentation">
        <div className="elohim-sp-elapsed" style={{ width: `${progressPct.toFixed(1)}%` }} />
      </div>
      <p className="elohim-sp-timetext elohim-sp-time-now">{formatClock(currentTime)}</p>
      <p className="elohim-sp-timetext elohim-sp-time-full">{formatClock(duration)}</p>
    </div>
  );
});
