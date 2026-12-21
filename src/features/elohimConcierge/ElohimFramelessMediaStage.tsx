/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Ultra-light, completely transparent 1px hairline media stage for Elohim on `/`.
 * Zero clutter buttons for video, art, and poetry; floats `ElohimSpotifyMusicCard` for audio.
 */

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type Hls from 'hls.js';
import { resolveCallMediaContent } from '../call/callMediaCatalog';
import type { CallOrbVideoPayload } from '../call/callTypes';
import { ElohimSpotifyMusicCard } from './ElohimSpotifyMusicCard';
import { useElohimMediaStageStore } from './elohimMediaStageStore';

const TransparentVideoSurface = memo(function TransparentVideoSurface({
  payload,
}: {
  payload: CallOrbVideoPayload;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;

    const cleanupHls = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };

    cleanupHls();
    const isHls = payload.streamType === 'hls' || /\.m3u8(?:$|\?)/i.test(payload.url);

    if (isHls && !video.canPlayType('application/vnd.apple.mpegurl')) {
      void import('hls.js').then(({ default: HlsCtor }) => {
        if (cancelled || !videoRef.current) return;
        if (HlsCtor.isSupported()) {
          const hls = new HlsCtor({ enableWorker: true });
          hlsRef.current = hls;
          hls.loadSource(payload.url);
          hls.attachMedia(videoRef.current);
          hls.on(HlsCtor.Events.MANIFEST_PARSED, () => {
            if (!cancelled) void videoRef.current?.play().catch(() => {});
          });
        } else {
          videoRef.current.src = payload.url;
          void videoRef.current.play().catch(() => {});
        }
      });
    } else {
      video.src = payload.url;
      void video.play().catch(() => {});
    }

    return () => {
      cancelled = true;
      cleanupHls();
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [payload.url, payload.streamType]);

  const handleToggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  }, []);

  return (
    <video
      ref={videoRef}
      className="elohim-stage-video"
      playsInline
      autoPlay
      loop
      onClick={(e) => {
        e.stopPropagation();
        handleToggle();
      }}
    />
  );
});

export const ElohimFramelessMediaStage = memo(function ElohimFramelessMediaStage() {
  const activeMedia = useElohimMediaStageStore((s) => s.activeMedia);
  const clearMedia = useElohimMediaStageStore((s) => s.clearMedia);
  const presentMedia = useElohimMediaStageStore((s) => s.presentMedia);
  const [artZoomed, setArtZoomed] = useState(false);

  useEffect(() => {
    setArtZoomed(false);
  }, [activeMedia]);

  useEffect(() => {
    if (!activeMedia) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clearMedia();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMedia, clearMedia]);

  const cycleRandomTrack = useCallback(() => {
    void resolveCallMediaContent({ mediaType: 'music_song', random: true }).then((res) => {
      if (res.ok && res.payload) presentMedia(res.payload);
    });
  }, [presentMedia]);

  const isOpen = Boolean(activeMedia);

  return (
    <>
      <div
        className="elohim-stage-backdrop-dismiss"
        data-presenting={isOpen ? 'true' : 'false'}
        onClick={clearMedia}
        aria-hidden="true"
      />

      <div
        className="elohim-media-stage-wrap"
        data-presenting={isOpen ? 'true' : 'false'}
        aria-live="polite"
      >
        {activeMedia && (
          <div className="elohim-media-card" data-kind={activeMedia.kind}>
            <div className="elohim-media-body">
              {activeMedia.kind === 'audio' && (
                <ElohimSpotifyMusicCard
                  payload={activeMedia}
                  onRequestNextTrack={cycleRandomTrack}
                  onRequestPrevTrack={cycleRandomTrack}
                />
              )}

              {activeMedia.kind === 'video' && (
                <TransparentVideoSurface payload={activeMedia} />
              )}

              {activeMedia.kind === 'art' && (
                <img
                  src={activeMedia.url}
                  alt={activeMedia.title}
                  className="elohim-stage-art-img"
                  data-zoomed={artZoomed ? 'true' : 'false'}
                  draggable={false}
                  onClick={(e) => {
                    e.stopPropagation();
                    setArtZoomed((z) => !z);
                  }}
                />
              )}

              {activeMedia.kind === 'poetry' && (
                <div
                  className="elohim-stage-poetry"
                  dir="rtl"
                  lang="ar"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="elohim-stage-poetry-verses">{activeMedia.verses}</p>
                  <div className="elohim-stage-poetry-divider" aria-hidden="true" />
                  <p className="elohim-stage-poetry-poet">{activeMedia.poet}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
});
