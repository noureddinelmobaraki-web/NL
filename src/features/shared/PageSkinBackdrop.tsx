/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PageSkinBackdrop — Universal Reusable Page Backdrop Host.
 * - Renders beneath page content (`fixed inset-0 z-0 pointer-events-none overflow-hidden`).
 * - Falls back seamlessly to the page's default Crystal Light optical backdrop when no
 *   Admin background is configured or if custom media fails to load.
 * - Layers the Prism Glass optical veil (`daylight-caustics` + frosted luminance veil
 *   controlled by `veilOpacity` + 28px calibration grid + quartz grain) over custom
 *   image/video backgrounds so every frosted card and dark text stays WCAG AA legible.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  clampVeilOpacity,
  usePageSkinBackground,
  type PageBackgroundEntry,
} from './pageBackgroundsClient';

export type PageSkinBackdropVariant =
  | 'prism-crystal-light'
  | 'neobrutal-paper'
  | 'minimal-retro-paper'
  | 'swiss-grid-paper'
  | 'cassette-putty'
  | 'y2k-chrome'
  | 'bossa-nova-lounge'
  | 'obsidian-studio'
  | 'welcome-wheel-obsidian'
  | 'sub-synthwave-studio'
  | 'retro-win95-desktop';

export interface PageSkinBackdropProps {
  pageId: string;
  variant?: PageSkinBackdropVariant;
  /** Optional preview override used in Admin Panel live preview (disables fixed positioning when previewMode is true). */
  overrideEntry?: PageBackgroundEntry | null;
  previewMode?: boolean;
  /** When true (or when the tab is hidden), pauses any active background <video> playback. */
  paused?: boolean;
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return isMobile;
}

export const PageSkinBackdrop: React.FC<PageSkinBackdropProps> = ({
  pageId,
  variant = 'prism-crystal-light',
  overrideEntry,
  previewMode = false,
  paused = false,
}) => {
  const { background: fetchedEntry } = usePageSkinBackground(pageId);
  const entry = overrideEntry !== undefined ? overrideEntry : fetchedEntry;
  const [mediaError, setMediaError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isMobile = useIsMobileViewport();

  useEffect(() => {
    setMediaError(false);
  }, [entry?.url, entry?.mediaType]);

  useEffect(() => {
    const syncPlayback = () => {
      const video = videoRef.current;
      if (!video) return;
      const shouldPause = Boolean(paused) || (typeof document !== 'undefined' && document.hidden);
      if (shouldPause) {
        if (!video.paused) {
          video.pause();
        }
      } else if (video.paused) {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            /* ignore autoplay interruption */
          });
        }
      }
    };

    syncPlayback();
    if (typeof document === 'undefined') return undefined;
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [paused, entry?.url, entry?.mediaType, mediaError]);

  const positionClass = previewMode
    ? 'absolute inset-0 z-0 pointer-events-none overflow-hidden select-none'
    : 'fixed inset-0 z-0 pointer-events-none overflow-hidden select-none';

  const mobileGpuLayerStyle: React.CSSProperties | undefined =
    isMobile && !previewMode
      ? { transform: 'translate3d(0, 0, 0)', backfaceVisibility: 'hidden' }
      : undefined;

  // Synthwave 80s — Neon Horizon variant (/sub)
  if (variant === 'sub-synthwave-studio') {
    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="sub-synthwave-studio"
          data-paused={paused ? 'true' : undefined}
          className={positionClass}
          style={{
            backgroundColor: '#0A0A2E',
            ...mobileGpuLayerStyle,
          }}
        >
          <div className="sw-sky" />

          {/* Sliced Synthwave Sunset Disc */}
          <svg
            viewBox="0 0 360 360"
            role="presentation"
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2"
            style={{
              top: '13%',
              width: 'min(360px, 62vw)',
              height: 'auto',
              filter: 'drop-shadow(0 0 36px rgba(255, 20, 147, 0.42))',
            }}
          >
            <defs>
              <linearGradient id="sw-sub-sun-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFB347" />
                <stop offset="34%" stopColor="#FF6B35" />
                <stop offset="70%" stopColor="#FF1493" />
                <stop offset="100%" stopColor="#FF00FF" />
              </linearGradient>
              <mask id="sw-sub-sun-slices">
                <rect x="0" y="0" width="360" height="360" fill="#FFFFFF" />
                <rect x="0" y="194" width="360" height="6" fill="#000000" />
                <rect x="0" y="214" width="360" height="8" fill="#000000" />
                <rect x="0" y="236" width="360" height="10" fill="#000000" />
                <rect x="0" y="260" width="360" height="13" fill="#000000" />
                <rect x="0" y="288" width="360" height="16" fill="#000000" />
                <rect x="0" y="318" width="360" height="20" fill="#000000" />
              </mask>
            </defs>
            <circle
              cx="180"
              cy="180"
              r="160"
              fill="url(#sw-sub-sun-grad)"
              mask="url(#sw-sub-sun-slices)"
            />
          </svg>

          <div className="sw-horizon-seam" />

          <div className="sw-grid-stage">
            <div className="sw-grid-plane" />
          </div>

          {/* Desktop-only Flanking Palm Tree Silhouettes */}
          <svg
            viewBox="0 0 220 380"
            role="presentation"
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute bottom-0 left-0"
            style={{ width: '210px', height: 'auto', opacity: 0.78 }}
          >
            <path
              d="M44 380 C56 300 72 225 96 146 L108 150 C88 228 74 302 68 380 Z"
              fill="#07061F"
              stroke="rgba(255, 0, 255, 0.24)"
              strokeWidth="1.2"
            />
            <path
              d="M101 148 C68 124 34 128 8 148 C38 144 68 146 96 158 Z M102 146 C76 102 42 84 12 88 C44 98 72 114 96 150 Z M104 146 C96 98 118 58 154 44 C132 70 118 104 108 148 Z M105 149 C136 112 178 108 212 126 C178 124 142 132 108 156 Z M104 152 C142 146 180 162 206 190 C172 174 140 164 106 160 Z"
              fill="#07061F"
              stroke="rgba(0, 240, 255, 0.2)"
              strokeWidth="1"
            />
          </svg>

          <svg
            viewBox="0 0 220 380"
            role="presentation"
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute bottom-0 right-0"
            style={{ width: '210px', height: 'auto', opacity: 0.78, transform: 'scaleX(-1)' }}
          >
            <path
              d="M44 380 C56 300 72 225 96 146 L108 150 C88 228 74 302 68 380 Z"
              fill="#07061F"
              stroke="rgba(255, 0, 255, 0.24)"
              strokeWidth="1.2"
            />
            <path
              d="M101 148 C68 124 34 128 8 148 C38 144 68 146 96 158 Z M102 146 C76 102 42 84 12 88 C44 98 72 114 96 150 Z M104 146 C96 98 118 58 154 44 C132 70 118 104 108 148 Z M105 149 C136 112 178 108 212 126 C178 124 142 132 108 156 Z M104 152 C142 146 180 162 206 190 C172 174 140 164 106 160 Z"
              fill="#07061F"
              stroke="rgba(0, 240, 255, 0.2)"
              strokeWidth="1"
            />
          </svg>

          <div className="sw-scanlines" />
        </div>
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.64);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="sub-synthwave-studio"
        data-paused={paused ? 'true' : undefined}
        className={positionClass}
        style={{
          backgroundColor: '#0A0A2E',
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Calibrated Dark Navy Synthwave Veil + CRT Scanlines */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(10, 10, 46, ${veilOpacity})`,
          }}
        />
        <div className="sw-scanlines" />
      </div>
    );
  }

  // Retro Windows 95 Teal Desktop backdrop for /vocal-remover (supports Admin custom image/video + 0.45 default veil)
  if (variant === 'retro-win95-desktop') {
    const win95PixelDither =
      'repeating-conic-gradient(rgba(255, 255, 255, 0.045) 0% 25%, rgba(0, 0, 0, 0.04) 0% 50%)';

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="retro-win95-desktop"
          className={positionClass}
          style={{
            backgroundColor: '#008080',
            backgroundImage: win95PixelDither,
            backgroundSize: '4px 4px',
            ...mobileGpuLayerStyle,
          }}
        />
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.45);
    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="retro-win95-desktop-custom"
        className={positionClass}
        style={{ backgroundColor: '#008080', ...mobileGpuLayerStyle }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            preload="metadata"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Calibrated Win95 Teal Veil + subtle pixel dither so Win95 windows stay crisp */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(0, 128, 128, ${veilOpacity})`,
            backgroundImage: win95PixelDither,
            backgroundSize: '4px 4px',
          }}
        />
      </div>
    );
  }

  // Welcome World Wheel Obsidian Studio Stage variant (/)
  if (variant === 'welcome-wheel-obsidian') {
    const obsidianHairlineGrid =
      'linear-gradient(to right, rgba(255, 255, 255, 0.028) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.028) 1px, transparent 1px)';
    const obsidianStageGradients = [
      'radial-gradient(52% 52% at 34% 48%, rgba(79, 70, 229, 0.19) 0%, rgba(49, 46, 129, 0.08) 42%, transparent 72%)',
      'radial-gradient(46% 48% at 74% 52%, rgba(217, 119, 6, 0.11) 0%, rgba(180, 83, 9, 0.04) 44%, transparent 72%)',
      'radial-gradient(110% 100% at 50% 50%, transparent 48%, rgba(3, 4, 8, 0.78) 100%)',
    ].join(', ');

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="welcome-wheel-obsidian"
          className={positionClass}
          style={{
            backgroundColor: '#07080d',
            backgroundImage: obsidianStageGradients,
            ...mobileGpuLayerStyle,
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: obsidianHairlineGrid,
              backgroundSize: '32px 32px',
            }}
          />
        </div>
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.58);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="welcome-wheel-obsidian"
        className={positionClass}
        style={{
          backgroundColor: '#07080d',
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Dark Obsidian Contrast Veil + Perimeter Vignette + 32px Hairline Grid */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(7, 8, 13, ${veilOpacity})`,
            backgroundImage:
              'radial-gradient(110% 100% at 50% 50%, transparent 44%, rgba(3, 4, 8, 0.72) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: obsidianHairlineGrid,
            backgroundSize: '32px 32px',
          }}
        />
      </div>
    );
  }

  // Y2K Chrome (Signal Mesh) variant (/music-battle)
  if (variant === 'y2k-chrome') {
    const defaultChromeGradient =
      'linear-gradient(150deg, #e1e8ef 0%, #cdd7e2 48%, #b9c5d2 100%)';

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="y2k-chrome"
          className={positionClass}
          style={{
            backgroundColor: '#cfd7e1',
            backgroundImage: defaultChromeGradient,
            ...mobileGpuLayerStyle,
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: "url('/assets/music-battle/brushed-aluminum-tile.webp')",
              backgroundSize: '512px 512px',
              backgroundRepeat: 'repeat',
              opacity: isMobile ? 0.22 : 0.34,
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: "url('/assets/music-battle/signal-mesh-grid.webp')",
              backgroundSize: '256px 256px',
              backgroundRepeat: 'repeat',
              opacity: isMobile ? 0.35 : 0.55,
            }}
          />
          {!isMobile && (
            <div
              className="absolute inset-0"
              style={{
                background:
                  'radial-gradient(64% 52% at 16% 10%, rgba(255, 255, 255, 0.58) 0%, transparent 66%), radial-gradient(50% 42% at 86% 18%, rgba(124, 211, 232, 0.22) 0%, transparent 68%)',
              }}
            />
          )}
        </div>
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.74);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="y2k-chrome"
        className={positionClass}
        style={{
          backgroundColor: '#cfd7e1',
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Brushed Silver Metallic Veil preserving dark-slate & LCD legibility */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(225, 232, 239, ${veilOpacity})`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: "url('/assets/music-battle/signal-mesh-grid.webp')",
            backgroundSize: '256px 256px',
            backgroundRepeat: 'repeat',
            opacity: isMobile ? 0.26 : 0.42,
          }}
        />
      </div>
    );
  }

  // Bossa Nova Lounge (1958 Copacabana Editorial) variant (/anime)
  if (variant === 'bossa-nova-lounge') {
    const defaultLoungeGradient =
      'radial-gradient(68% 54% at 84% 12%, rgba(232, 115, 90, 0.14) 0%, transparent 64%), radial-gradient(62% 52% at 14% 22%, rgba(46, 107, 138, 0.24) 0%, transparent 68%), linear-gradient(160deg, #1B2838 0%, #1F2E40 48%, #26252B 100%)';

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="bossa-nova-lounge"
          className={positionClass}
          style={{
            backgroundColor: '#1B2838',
            backgroundImage: defaultLoungeGradient,
            ...mobileGpuLayerStyle,
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: "url('/assets/anime-bossa/paper-grain.webp')",
              backgroundSize: '256px 256px',
              backgroundRepeat: 'repeat',
              opacity: isMobile ? 0.04 : 0.06,
            }}
          />
          {!isMobile && (
            <div
              className="absolute inset-0"
              style={{
                backgroundImage: "url('/assets/anime-bossa/vinyl-grooves.webp')",
                backgroundSize: '640px 640px',
                backgroundPosition: 'right -140px top -120px',
                backgroundRepeat: 'no-repeat',
                opacity: 0.14,
              }}
            />
          )}
        </div>
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.62);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="bossa-nova-lounge"
        className={positionClass}
        style={{
          backgroundColor: '#1B2838',
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Azul Noturno Calibrated Veil (Zero #000000) */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(27, 40, 56, ${veilOpacity})`,
            backgroundImage:
              'radial-gradient(64% 50% at 86% 12%, rgba(232, 115, 90, 0.12) 0%, transparent 66%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: "url('/assets/anime-bossa/paper-grain.webp')",
            backgroundSize: '256px 256px',
            backgroundRepeat: 'repeat',
            opacity: isMobile ? 0.035 : 0.055,
          }}
        />
      </div>
    );
  }

  // Pure Minimalist White Canvas variant (/converter)
  if (variant === 'cassette-putty') {
    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="cassette-putty"
          className={positionClass}
          style={{
            backgroundColor: '#FFFFFF',
            ...mobileGpuLayerStyle,
          }}
        />
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.86);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="cassette-putty"
        className={positionClass}
        style={{
          backgroundColor: '#FFFFFF',
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Crisp Light Translucent White Veil for WCAG AA contrast */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(255, 255, 255, ${veilOpacity})`,
          }}
        />
      </div>
    );
  }

  // Minimal-Retro Hybrid Archival Newsprint variant (Magazines Archive)
  if (variant === 'minimal-retro-paper') {
    const editorialGridImage =
      'linear-gradient(to right, rgba(29, 35, 42, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(29, 35, 42, 0.045) 1px, transparent 1px)';

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="minimal-retro-paper"
          className={positionClass}
          style={{
            backgroundColor: '#F4F1EA',
            backgroundImage: editorialGridImage,
            backgroundSize: '24px 24px',
            ...mobileGpuLayerStyle,
          }}
        />
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.78);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="minimal-retro-paper"
        className={positionClass}
        style={{
          backgroundColor: '#F4F1EA',
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Archival Warm-Ivory Veil + Editorial Index Hairline Grid */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(244, 241, 234, ${veilOpacity})`,
            backgroundImage: editorialGridImage,
            backgroundSize: '24px 24px',
          }}
        />
      </div>
    );
  }

  // Minimalism & Swiss Style Grid Paper variant (/photo-lab)
  if (variant === 'swiss-grid-paper') {
    const swissGridImage =
      'linear-gradient(to right, rgba(17, 17, 17, 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(17, 17, 17, 0.055) 1px, transparent 1px)';

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="swiss-grid-paper"
          className={positionClass}
          style={{
            backgroundColor: '#F5F1E8',
            backgroundImage: swissGridImage,
            backgroundSize: '24px 24px',
            ...mobileGpuLayerStyle,
          }}
        />
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.82);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="swiss-grid-paper"
        className={positionClass}
        style={{
          backgroundColor: '#F5F1E8',
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Warm Swiss Paper Veil + 24px Basel Architectural Hairline Grid */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(245, 241, 232, ${veilOpacity})`,
            backgroundImage: swissGridImage,
            backgroundSize: '24px 24px',
          }}
        />
      </div>
    );
  }

  // Obsidian Studio architectural dark variant (NL Craft Suite full-screen labs)
  if (variant === 'obsidian-studio') {
    const obsidianGridImage =
      'linear-gradient(to right, rgba(255, 255, 255, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.045) 1px, transparent 1px)';

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="obsidian-studio"
          className={positionClass}
          style={{
            backgroundColor: '#111111',
            backgroundImage: obsidianGridImage,
            backgroundSize: '28px 28px',
            ...mobileGpuLayerStyle,
          }}
        />
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.68);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="obsidian-studio"
        className={positionClass}
        style={{
          backgroundColor: '#111111',
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(17, 17, 17, ${veilOpacity})`,
            backgroundImage: obsidianGridImage,
            backgroundSize: '28px 28px',
          }}
        />
      </div>
    );
  }

  // Neo-Brutalist Paper variant (AI Chat Studio dot-matrix & NL Art Hub archival grid)
  if (variant === 'neobrutal-paper') {
    const isArtGrid = pageId.trim().toLowerCase() === 'art';
    const defaultBgColor = isArtGrid ? '#F5F1E6' : '#FAF9F5';
    const patternImage = isArtGrid
      ? 'linear-gradient(to right, rgba(17, 17, 17, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(17, 17, 17, 0.05) 1px, transparent 1px)'
      : 'radial-gradient(rgba(17, 17, 17, 0.06) 1px, transparent 1px)';
    const patternSize = isArtGrid ? '28px 28px' : '20px 20px';

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop={isArtGrid ? 'neobrutal-art-grid' : 'neobrutal-paper'}
          className={positionClass}
          style={{
            backgroundColor: defaultBgColor,
            backgroundImage: patternImage,
            backgroundSize: patternSize,
            ...mobileGpuLayerStyle,
          }}
        />
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity);
    const veilRgba = isArtGrid
      ? `rgba(245, 241, 230, ${veilOpacity})`
      : `rgba(250, 249, 245, ${veilOpacity})`;

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop={isArtGrid ? 'neobrutal-art-grid' : 'neobrutal-paper'}
        className={positionClass}
        style={{
          backgroundColor: defaultBgColor,
          ...mobileGpuLayerStyle,
        }}
      >
        {entry.mediaType === 'video' ? (
          <video
            ref={videoRef}
            key={entry.url}
            src={entry.url}
            autoPlay={!paused}
            loop
            muted
            playsInline
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            key={entry.url}
            src={entry.url}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setMediaError(true)}
            className="h-full w-full object-cover"
          />
        )}

        {/* Neo-Brutalist Paper Veil */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: veilRgba,
            backgroundImage: patternImage,
            backgroundSize: patternSize,
          }}
        />
      </div>
    );
  }

  // No custom background configured (or media failed to load): render default Crystal Light backdrop
  if (!entry || !entry.url || mediaError) {
    if (previewMode) {
      return (
        <div
          aria-hidden="true"
          data-nl-skin={variant}
          className={positionClass}
          style={{
            backgroundColor: '#f4f7fc',
            backgroundImage: [
              "url('/assets/skins/prism-crystal/daylight-caustics.webp')",
              'radial-gradient(62% 50% at 14% 12%, rgba(125, 211, 252, 0.34) 0%, transparent 68%)',
              'radial-gradient(56% 48% at 54% 16%, rgba(196, 181, 253, 0.28) 0%, transparent 66%)',
              'radial-gradient(52% 46% at 88% 20%, rgba(253, 230, 138, 0.28) 0%, transparent 65%)',
              'linear-gradient(155deg, #f7faff 0%, #eef3fb 52%, #e8eff9 100%)',
            ].join(', '),
            backgroundSize: 'cover, 100% 100%, 100% 100%, 100% 100%, 100% 100%',
            backgroundPosition: 'center',
          }}
        />
      );
    }
    return (
      <div
        className="nl-prism-backdrop"
        data-nl-backdrop="prism-crystal-light"
        aria-hidden="true"
        style={mobileGpuLayerStyle}
      />
    );
  }

  const veilOpacity = clampVeilOpacity(entry.veilOpacity);
  const causticsOpacity = Math.min(0.68, Math.max(0.22, veilOpacity * 0.85));

  return (
    <div
      aria-hidden="true"
      data-nl-backdrop="prism-crystal-light"
      className={positionClass}
      style={{
        backgroundColor: '#f4f7fc',
        ...mobileGpuLayerStyle,
      }}
    >
      {/* Layer 1: Custom Admin Image or Video Media */}
      {entry.mediaType === 'video' ? (
        <video
          ref={videoRef}
          key={entry.url}
          src={entry.url}
          autoPlay={!paused}
          loop
          muted
          playsInline
          onError={() => setMediaError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <img
          key={entry.url}
          src={entry.url}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setMediaError(true)}
          className="h-full w-full object-cover"
        />
      )}

      {/* Layer 2: Frosted Daylight Luminance Veil controlled by Admin veilOpacity (0.15..0.85) */}
      <div
        className="nl-page-skin-scrim absolute inset-0"
        style={
          isMobile
            ? {
                backgroundColor: `rgba(244, 247, 252, ${veilOpacity})`,
              }
            : {
                background: `linear-gradient(155deg, rgba(247, 250, 255, ${veilOpacity}) 0%, rgba(238, 243, 251, ${Math.min(0.92, veilOpacity + 0.08)}) 55%, rgba(232, 239, 249, ${Math.min(0.94, veilOpacity + 0.06)}) 100%)`,
                backdropFilter: 'blur(2px) saturate(118%)',
                WebkitBackdropFilter: 'blur(2px) saturate(118%)',
              }
        }
      />

      {/* Layer 3: Prism Daylight Caustics Overlay (desktop only blend mode; clean RGBA on mobile) */}
      {!isMobile && (
        <div
          className="nl-page-skin-blend absolute inset-0"
          style={{
            opacity: causticsOpacity,
            backgroundImage: [
              "url('/assets/skins/prism-crystal/daylight-caustics.webp')",
              'radial-gradient(62% 50% at 14% 12%, rgba(125, 211, 252, 0.28) 0%, transparent 68%)',
              'radial-gradient(56% 48% at 54% 16%, rgba(196, 181, 253, 0.24) 0%, transparent 66%)',
              'radial-gradient(52% 46% at 88% 20%, rgba(253, 230, 138, 0.22) 0%, transparent 65%)',
            ].join(', '),
            backgroundSize: 'cover, 100% 100%, 100% 100%, 100% 100%',
            backgroundPosition: 'center',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Layer 4: Subtle 28px Optical Calibration Hairline Grid + Micro Quartz Grain */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(15, 23, 42, 0.032) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.032) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      {!isMobile && (
        <div
          className="nl-page-skin-blend absolute inset-0"
          style={{
            backgroundImage: "url('/assets/skins/prism-crystal/crystal-grain.webp')",
            backgroundSize: '256px 256px',
            backgroundRepeat: 'repeat',
            opacity: 0.28,
            mixBlendMode: 'soft-light',
          }}
        />
      )}
    </div>
  );
};

export default PageSkinBackdrop;
