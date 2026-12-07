/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useEffect, useState } from 'react';
import { resolveSafeMangaImageFallback } from '../services/mangaCatalogService';

export interface MangaCoverArtworkProps {
  src?: string;
  alt: string;
  title: string;
  className?: string;
  priority?: boolean;
}

const COVER_GRADIENTS = [
  'linear-gradient(155deg, #0f172a 0%, #1e293b 52%, #0c4a6e 100%)',
  'linear-gradient(155deg, #18181b 0%, #312e81 55%, #1e1b4b 100%)',
  'linear-gradient(155deg, #090d16 0%, #164e63 58%, #0f172a 100%)',
  'linear-gradient(155deg, #1c1917 0%, #7c2d12 58%, #0c0a09 100%)',
] as const;

function pickGradient(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) | 0;
  }
  return COVER_GRADIENTS[Math.abs(h) % COVER_GRADIENTS.length];
}

export const MangaCoverArtwork: React.FC<MangaCoverArtworkProps> = ({
  src,
  alt,
  title,
  className = '',
  priority = false,
}) => {
  const [activeSrc, setActiveSrc] = useState<string>(src || '');
  const [triedProxy, setTriedProxy] = useState(false);
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setActiveSrc(src || '');
    setTriedProxy(false);
    setFailed(!src);
  }, [src]);

  const handleError = () => {
    if (!triedProxy && activeSrc) {
      const proxied = resolveSafeMangaImageFallback(activeSrc);
      if (proxied && proxied !== activeSrc) {
        setTriedProxy(true);
        setActiveSrc(proxied);
        return;
      }
    }
    setFailed(true);
  };

  if (failed || !activeSrc) {
    return (
      <div
        className={`w-full h-full flex flex-col justify-end p-3 text-right select-none ${className}`}
        style={{ background: pickGradient(title || 'NL Manga') }}
      >
        <span className="text-[10px] tracking-widest uppercase text-sky-200/75 font-semibold mb-1">
          NL MANGA
        </span>
        <span className="text-xs font-bold text-white/95 line-clamp-3 leading-snug">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={handleError}
      draggable={false}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};
