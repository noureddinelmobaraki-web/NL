/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Ultra-light, completely transparent 1px hairline media stage for Elohim on `/`.
 * Hugs each video/artwork's exact intrinsic aspect ratio with zero sidebars and
 * supports direct MP4, HLS (.m3u8), Cinema/Archive iframe embeds, art, poetry,
 * and 3-source Spotify-style music cycling.
 */

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type Hls from 'hls.js';
import type { CallOrbVideoPayload } from '../call/callTypes';
import { ElohimSpotifyMusicCard } from './ElohimSpotifyMusicCard';
import { useElohimMediaStageStore } from './elohimMediaStageStore';

const AUDIO_CYCLE_SOURCES = ['music_song', 'my_song', 'itunes_song'] as const;

function clampAspect(ratio: number): number {
  return Math.max(0.42, Math.min(2.5, ratio));
}

const TransparentVideoSurface = memo(function TransparentVideoSurface({
  payload,
  onAspectDetected,
}: {
  payload: CallOrbVideoPayload;
  onAspectDetected: (ratio: number) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const isIframe = payload.streamType === 'iframe';

  useEffect(() => {
    if (isIframe) {
      onAspectDetected(clampAspect(payload.aspectRatio ?? 16 / 9));
      return;
    }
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
  }, [isIframe, onAspectDetected, payload.aspectRatio, payload.streamType, payload.url]);

  const handleToggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  }, []);

  if (isIframe) {
    return (
      <iframe
        data-nl-active-player="true"
        src={payload.url}
        title={payload.title || 'NL Cinema'}
        className="elohim-stage-iframe"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen
        referrerPolicy="no-referrer"
        onClick={(e) => e.stopPropagation()}
      />
    );
  }

  return (
    <video
      ref={videoRef}
      className="elohim-stage-video"
      playsInline
      autoPlay
      loop
      onLoadedMetadata={(e) => {
        const { videoWidth, videoHeight } = e.currentTarget;
        if (videoWidth > 0 && videoHeight > 0) {
          onAspectDetected(clampAspect(videoWidth / videoHeight));
        }
      }}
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
  const [detectedAspect, setDetectedAspect] = useState<number | null>(null);
  const audioCycleIdxRef = useRef(0);

  useEffect(() => {
    setArtZoomed(false);
    if (activeMedia && (activeMedia.kind === 'video' || activeMedia.kind === 'art')) {
      const preset =
        typeof activeMedia.aspectRatio === 'number' && Number.isFinite(activeMedia.aspectRatio)
          ? clampAspect(activeMedia.aspectRatio)
          : activeMedia.kind === 'video' && activeMedia.streamType === 'iframe'
            ? 16 / 9
            : null;
      setDetectedAspect(preset);
    } else {
      setDetectedAspect(null);
    }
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
    const source = AUDIO_CYCLE_SOURCES[audioCycleIdxRef.current % AUDIO_CYCLE_SOURCES.length];
    audioCycleIdxRef.current += 1;
    void import('../call/callMediaCatalog').then(({ resolveCallMediaContent }) =>
      resolveCallMediaContent({ mediaType: source, random: true }).then((res) => {
        if (res.ok && res.payload) {
          presentMedia(res.payload);
          return;
        }
        if (source !== 'music_song') {
          void resolveCallMediaContent({ mediaType: 'music_song', random: true }).then((fb) => {
            if (fb.ok && fb.payload) presentMedia(fb.payload);
          });
        }
      }),
    );
  }, [presentMedia]);

  const isOpen = Boolean(activeMedia);
  const isEmbed = activeMedia?.kind === 'video' && activeMedia.streamType === 'iframe';
  const cardStyle =
    detectedAspect !== null && (activeMedia?.kind === 'video' || activeMedia?.kind === 'art')
      ? { aspectRatio: String(detectedAspect) }
      : undefined;

  return (
    <>
      <div
        className="elohim-stage-backdrop-dismiss"
        data-presenting={isOpen ? 'true' : 'false'}
        onClick={clearMedia}
        aria-hidden="true"
      />
      <div className="elohim-media-stage-wrap" data-presenting={isOpen ? 'true' : 'false'} aria-live="polite">
        {activeMedia && (
          <div
            className="elohim-media-card"
            data-kind={activeMedia.kind}
            data-embed={isEmbed ? 'true' : undefined}
            style={cardStyle}
          >
            <div className="elohim-media-body">
              {activeMedia.kind === 'audio' && (
                <ElohimSpotifyMusicCard
                  payload={activeMedia}
                  onRequestNextTrack={cycleRandomTrack}
                  onRequestPrevTrack={cycleRandomTrack}
                />
              )}
              {activeMedia.kind === 'video' && (
                <TransparentVideoSurface payload={activeMedia} onAspectDetected={setDetectedAspect} />
              )}
              {activeMedia.kind === 'art' && (
                <img
                  src={activeMedia.url}
                  alt={activeMedia.title}
                  className="elohim-stage-art-img"
                  data-zoomed={artZoomed ? 'true' : 'false'}
                  draggable={false}
                  onLoad={(e) => {
                    const { naturalWidth, naturalHeight } = e.currentTarget;
                    if (naturalWidth > 0 && naturalHeight > 0) {
                      setDetectedAspect(clampAspect(naturalWidth / naturalHeight));
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setArtZoomed((z) => !z);
                  }}
                />
              )}
              {activeMedia.kind === 'poetry' && (
                <div className="elohim-stage-poetry" dir="rtl" lang="ar" onClick={(e) => e.stopPropagation()}>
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
