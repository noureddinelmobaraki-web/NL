/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Optional Admin-configured background media layer for Elohim's Sanctum (`/`).
 * Renders at z-index: 0 strictly underneath the volumetric fog and portrait layers.
 */

import { useEffect, useRef, useState } from 'react';
import { useElohimBackdropConfig, type ElohimBackdropConfig } from './elohimBackdropConfig';

export interface ElohimBackdropMediaProps {
  overrideConfig?: ElohimBackdropConfig | null;
}

export function ElohimBackdropMedia({ overrideConfig }: ElohimBackdropMediaProps) {
  const { backdrop: fetchedConfig } = useElohimBackdropConfig();
  const config = overrideConfig !== undefined ? overrideConfig : fetchedConfig;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasError = Boolean(config?.url && failedUrl === config.url);

  useEffect(() => {
    if (config?.mediaType !== 'video' || hasError || typeof document === 'undefined') return undefined;
    const syncPlayback = () => {
      const video = videoRef.current;
      if (!video) return;
      if (document.hidden) {
        if (!video.paused) video.pause();
      } else if (video.paused) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => { /* ignore autoplay interruption */ });
        }
      }
    };
    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => document.removeEventListener('visibilitychange', syncPlayback);
  }, [config?.url, config?.mediaType, hasError]);

  if (!config || !config.url || hasError) return null;

  return (
    <div
      aria-hidden="true"
      className="elohim-backdrop-media"
      data-elohim-backdrop-media={config.mediaType}
    >
      {config.mediaType === 'video' ? (
        <video
          ref={videoRef}
          key={config.url}
          src={config.url}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          onError={() => setFailedUrl(config.url)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <img
          key={config.url}
          src={config.url}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(config.url)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      )}
    </div>
  );
}

export default ElohimBackdropMedia;
