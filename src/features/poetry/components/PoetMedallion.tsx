/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoetMedallion
 * - Museum-grade Islamic ornamental calligraphy medallion for Arabic poets.
 * - Era-color-coded metallic radial gradient, double hairline geometric ring,
 *   subtle inner sheen, and crisp Arabic serif monogram (`Amiri`).
 * - When a verified portrait URL is available (accepting both 1:1 and 3:4 portraits),
 *   cross-fades smoothly into a circular metallic ring with `object-cover object-top`.
 * - While an on-demand AI portrait is generating (`isGenerating`), shows a subtle
 *   rotating golden hairline ring on the medallion with zero blank boxes.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

const ARABIC_SERIF = "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

export interface PoetMedallionProps {
  name: string;
  eraName?: string;
  portraitUrl?: string | null;
  isGenerating?: boolean;
  size: 'card' | 'detail';
  className?: string;
}

interface EraPalette {
  accent: string;
  ring: string;
  innerRing: string;
  bgGradient: string;
  monogramColor: string;
  glow: string;
}

function getEraPalette(eraName?: string): EraPalette {
  const era = (eraName || '').toLowerCase();

  if (era.includes('عباس') || era.includes('abbas')) {
    return {
      accent: '#10b981',
      ring: 'rgba(16, 185, 129, 0.52)',
      innerRing: 'rgba(110, 231, 183, 0.28)',
      bgGradient:
        'radial-gradient(circle at 32% 24%, rgba(16, 185, 129, 0.34) 0%, rgba(12, 38, 32, 0.88) 54%, #091311 100%)',
      monogramColor: '#a7f3d0',
      glow: '0 6px 20px rgba(16, 185, 129, 0.18)',
    };
  }

  if (era.includes('أندلس') || era.includes('اندلس') || era.includes('andalus')) {
    return {
      accent: '#6366f1',
      ring: 'rgba(99, 102, 241, 0.54)',
      innerRing: 'rgba(165, 180, 252, 0.28)',
      bgGradient:
        'radial-gradient(circle at 32% 24%, rgba(99, 102, 241, 0.36) 0%, rgba(23, 25, 58, 0.9) 54%, #0c0d1f 100%)',
      monogramColor: '#c7d2fe',
      glow: '0 6px 20px rgba(99, 102, 241, 0.2)',
    };
  }

  if (era.includes('أموي') || era.includes('اموي') || era.includes('umayyad')) {
    return {
      accent: '#f59e0b',
      ring: 'rgba(245, 158, 11, 0.54)',
      innerRing: 'rgba(253, 230, 138, 0.28)',
      bgGradient:
        'radial-gradient(circle at 32% 24%, rgba(245, 158, 11, 0.34) 0%, rgba(56, 26, 12, 0.9) 54%, #180c08 100%)',
      monogramColor: '#fde68a',
      glow: '0 6px 20px rgba(245, 158, 11, 0.18)',
    };
  }

  if (
    era.includes('حديث') ||
    era.includes('معاصر') ||
    era.includes('مهجر') ||
    era.includes('modern')
  ) {
    return {
      accent: '#38bdf8',
      ring: 'rgba(56, 189, 248, 0.5)',
      innerRing: 'rgba(186, 230, 253, 0.28)',
      bgGradient:
        'radial-gradient(circle at 32% 24%, rgba(56, 189, 248, 0.3) 0%, rgba(15, 36, 52, 0.9) 54%, #09121a 100%)',
      monogramColor: '#bae6fd',
      glow: '0 6px 20px rgba(56, 189, 248, 0.18)',
    };
  }

  // Pre-Islamic (جاهلي) and default classical antique gold
  return {
    accent: '#d4af37',
    ring: 'rgba(212, 175, 55, 0.56)',
    innerRing: 'rgba(245, 208, 97, 0.3)',
    bgGradient:
      'radial-gradient(circle at 32% 24%, rgba(212, 175, 55, 0.34) 0%, rgba(44, 32, 14, 0.9) 54%, #140f08 100%)',
    monogramColor: '#f5d061',
    glow: '0 6px 20px rgba(212, 175, 55, 0.2)',
  };
}

function getArabicMonogram(name: string): string {
  const cleaned = name
    .replace(/^(أبو|ابو|ابن|بنت|أم|ام|ال)\s+/u, '')
    .replace(/^ال/u, '')
    .trim();
  const first = Array.from(cleaned || name.trim())[0];
  return first || 'ش';
}

export function PoetMedallion({
  name,
  eraName,
  portraitUrl,
  isGenerating = false,
  size,
  className = '',
}: PoetMedallionProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const validateAndMarkLoaded = useCallback((img: HTMLImageElement) => {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (w > 0 && h > 0) {
      const ratio = w / h;
      // Cleanly accepts both square 1:1 (Flux-1-Schnell 1024x1024) and 3:4 (0.75) portraits
      if (w < 80 || h < 80 || ratio < 0.55 || ratio > 1.35) {
        setImgFailed(true);
        setImgLoaded(false);
        return;
      }
    }
    setImgFailed(false);
    setImgLoaded(true);
  }, []);

  useEffect(() => {
    setImgFailed(false);
    const el = imgRef.current;
    if (portraitUrl && el && el.complete && el.naturalWidth > 0) {
      validateAndMarkLoaded(el);
    } else {
      setImgLoaded(false);
    }
  }, [portraitUrl, validateAndMarkLoaded]);

  const palette = getEraPalette(eraName);
  const showPortrait = Boolean(portraitUrl) && !imgFailed;
  const monogram = getArabicMonogram(name);

  const dimensionCls = size === 'detail' ? 'h-[88px] w-[88px]' : 'h-12 w-12';
  const textCls = size === 'detail' ? 'text-[38px]' : 'text-[21px]';
  const insetRingCls = size === 'detail' ? 'inset-[5px]' : 'inset-[3px]';

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    validateAndMarkLoaded(e.currentTarget);
  };

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden flex items-center justify-center select-none ${dimensionCls} ${className}`}
      style={{
        background: palette.bgGradient,
        border: `1.5px solid ${palette.ring}`,
        boxShadow: `${palette.glow}, inset 0 1px 1px rgba(255,255,255,0.22)`,
      }}
    >
      {/* Medallion calligraphy base (always present beneath image for seamless cross-fade & zero blank boxes) */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute ${insetRingCls} rounded-full`}
        style={{
          border: `1px solid ${palette.innerRing}`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 rounded-t-full bg-gradient-to-b from-white/[0.16] to-transparent"
      />
      {size === 'detail' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[13px] rotate-45 rounded-[6px]"
          style={{
            border: `1px solid ${palette.innerRing}`,
            opacity: 0.45,
          }}
        />
      )}
      <span
        className={`relative z-10 font-bold leading-none transition-opacity duration-300 ${textCls} ${
          showPortrait && imgLoaded ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          fontFamily: ARABIC_SERIF,
          color: palette.monogramColor,
          textShadow: '0 2px 8px rgba(0, 0, 0, 0.65)',
        }}
        aria-hidden="true"
      >
        {monogram}
      </span>

      {/* Subtle rotating golden hairline ring while an on-demand AI portrait is generating */}
      {isGenerating && (!showPortrait || !imgLoaded) && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[2px] z-20 rounded-full animate-spin"
          style={{
            border: '1.5px solid transparent',
            borderTopColor: 'rgba(253, 230, 138, 0.9)',
            borderRightColor: 'rgba(245, 208, 97, 0.35)',
            animationDuration: '1.8s',
          }}
        />
      )}

      {/* Verified / AI / Museum Portrait Layer with smooth cross-fade */}
      {showPortrait && (
        <>
          <img
            ref={imgRef}
            src={portraitUrl!}
            alt={name}
            width={size === 'detail' ? 88 : 48}
            height={size === 'detail' ? 88 : 48}
            loading={size === 'detail' ? 'eager' : 'lazy'}
            fetchPriority={size === 'detail' ? 'high' : 'auto'}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={handleImageLoad}
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 z-10 h-full w-full object-cover object-top transition-[opacity,transform] duration-500 group-hover:scale-105 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 rounded-full"
            style={{
              boxShadow: `inset 0 0 0 1px ${palette.innerRing}, inset 0 1px 2px rgba(255,255,255,0.25)`,
            }}
          />
        </>
      )}
    </div>
  );
}
