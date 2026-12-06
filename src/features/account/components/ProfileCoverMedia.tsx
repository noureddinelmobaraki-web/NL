import React, { memo } from 'react';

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
  className?: string;
}

export const ProfileCoverMedia: React.FC<ProfileCoverMediaProps> = memo(function ProfileCoverMedia({
  url,
  className = 'absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none',
}) {
  if (!url || !isSafeMediaUrl(url)) return null;
  const isVideo = isVideoCoverUrl(url);

  if (isVideo) {
    return (
      <video
        src={url}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        className={className}
      />
    );
  }

  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      decoding="async"
      className={className}
    />
  );
});
