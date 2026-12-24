import React, { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { thumbHashToDataURL } from '../../../utils/thumbhash';
import { registerCoverVideoCandidate } from '../utils/coverVideoCoordinator';

const VIDEO_EXT_RE = /\.(mp4|webm|mov)(?:$|[?#])/i;

function isSafeMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

export function isVideoCoverUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed, 'https://nl.local');
    const pathParam = parsed.searchParams.get('path');
    if (pathParam && VIDEO_EXT_RE.test(pathParam)) {
      return true;
    }
    if (VIDEO_EXT_RE.test(parsed.pathname)) {
      return true;
    }
  } catch {
    // Fallback to raw pattern check below
  }
  return VIDEO_EXT_RE.test(trimmed);
}

interface ProfileCoverMediaProps {
  url?: string | null;
  mediaType?: 'image' | 'gif' | 'video';
  className?: string;
  /** Enables global max-2 active video coordination and poster-first rendering (for directory grids). */
  coordinated?: boolean;
  /** Optional stable ID for coordinator registration and desktop hover promotion. */
  coordinatorId?: string;
  /** Optional static poster URL rendered immediately before video playback activates. */
  posterUrl?: string | null;
  /** Optional Base64 ThumbHash rendered instantaneously as a zero-network placeholder. */
  thumbhash?: string | null;
  /** Controls `loading` priority for cover images (defaults to lazy when coordinated). */
  eager?: boolean;
}

export const ProfileCoverMedia: React.FC<ProfileCoverMediaProps> = memo(function ProfileCoverMedia({
  url,
  mediaType,
  className = 'absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none',
  coordinated = false,
  coordinatorId,
  posterUrl,
  thumbhash,
  eager,
}) {
  const autoId = useId();
  const slotId = coordinatorId || autoId;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const coverImgRef = useRef<HTMLImageElement | null>(null);
  const isSafe = Boolean(url && isSafeMediaUrl(url));
  const isVideo = isSafe && (mediaType ? mediaType === 'video' : isVideoCoverUrl(url));

  const [slotActive, setSlotActive] = useState<boolean>(() => !coordinated);

  const thumbhashDataUrl = useMemo(() => {
    if (!thumbhash) return null;
    return thumbHashToDataURL(thumbhash);
  }, [thumbhash]);

  const isInstantImage =
    !thumbhashDataUrl || !url || url.startsWith('blob:') || url.startsWith('data:');
  const [imgLoaded, setImgLoaded] = useState<boolean>(() => isInstantImage);

  useEffect(() => {
    if (isVideo || isInstantImage) {
      setImgLoaded(true);
      return;
    }
    const el = coverImgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [url, isVideo, isInstantImage]);

  const resolvedPoster = useMemo(() => {
    if (posterUrl && isSafeMediaUrl(posterUrl)) return posterUrl;
    return thumbhashDataUrl;
  }, [posterUrl, thumbhashDataUrl]);

  // Register with the global max-2 active video coordinator when in directory grid mode
  useEffect(() => {
    if (!isVideo) return undefined;
    if (!coordinated) {
      setSlotActive(true);
      return undefined;
    }
    const hostEl = hostRef.current;
    if (!hostEl) return undefined;

    setSlotActive(false);
    return registerCoverVideoCandidate(slotId, hostEl, setSlotActive);
  }, [coordinated, isVideo, slotId, url]);

  const shouldMountVideo = isVideo && (!coordinated || slotActive);

  // Actively play when slot is granted, and fully unload decoder buffers when slot is revoked or unmounted
  useEffect(() => {
    if (!shouldMountVideo) return undefined;
    const el = videoRef.current;
    if (el) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore autoplay restriction errors
        });
      }
    }
    return () => {
      if (!el) return;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // Ignore cleanup errors in non-DOM/jsdom environments
      }
    };
  }, [url, shouldMountVideo]);

  if (!isSafe || !url) return null;
  const mergedClassName = `${className} nl-cover-swap-enter`.trim();

  if (isVideo) {
    if (coordinated) {
      return (
        <div
          ref={hostRef}
          aria-hidden="true"
          className={mergedClassName}
          style={
            resolvedPoster
              ? {
                  backgroundImage: `url(${resolvedPoster})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
        >
          {resolvedPoster && !shouldMountVideo && (
            <img
              src={resolvedPoster}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              className={mergedClassName}
            />
          )}
          {shouldMountVideo && (
            <video
              ref={videoRef}
              key={url}
              src={url}
              poster={resolvedPoster ?? undefined}
              autoPlay
              loop
              muted
              playsInline
              preload="none"
              aria-hidden="true"
              className={mergedClassName}
            />
          )}
        </div>
      );
    }

    return (
      <video
        ref={videoRef}
        key={url}
        src={url}
        poster={resolvedPoster ?? undefined}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        className={mergedClassName}
      />
    );
  }

  const imageLoading: 'eager' | 'lazy' =
    eager !== undefined ? (eager ? 'eager' : 'lazy') : coordinated ? 'lazy' : 'eager';

  if (thumbhashDataUrl && !url.startsWith('blob:') && !url.startsWith('data:')) {
    return (
      <div
        aria-hidden="true"
        className={mergedClassName}
        style={{
          backgroundImage: `url("${thumbhashDataUrl}")`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          overflow: 'hidden',
        }}
      >
        <img
          ref={coverImgRef}
          key={url}
          src={url}
          alt=""
          aria-hidden="true"
          loading={imageLoading}
          decoding="async"
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgLoaded(true)}
          className="w-full h-full object-cover object-center block pointer-events-none select-none"
          style={{
            opacity: imgLoaded ? 1 : 0,
            transition: 'opacity 150ms ease-out',
          }}
        />
      </div>
    );
  }

  return (
    <img
      ref={coverImgRef}
      key={url}
      src={url}
      alt=""
      aria-hidden="true"
      loading={imageLoading}
      decoding="async"
      className={mergedClassName}
    />
  );
});
