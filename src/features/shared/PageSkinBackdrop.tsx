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

import React, { useEffect, useState } from 'react';
import {
  clampVeilOpacity,
  usePageSkinBackground,
  type PageBackgroundEntry,
} from './pageBackgroundsClient';

export type PageSkinBackdropVariant =
  | 'prism-crystal-light'
  | 'neobrutal-paper'
  | 'minimal-retro-paper'
  | 'cassette-putty';

export interface PageSkinBackdropProps {
  pageId: string;
  variant?: PageSkinBackdropVariant;
  /** Optional preview override used in Admin Panel live preview (disables fixed positioning when previewMode is true). */
  overrideEntry?: PageBackgroundEntry | null;
  previewMode?: boolean;
}

export const PageSkinBackdrop: React.FC<PageSkinBackdropProps> = ({
  pageId,
  variant = 'prism-crystal-light',
  overrideEntry,
  previewMode = false,
}) => {
  const { background: fetchedEntry } = usePageSkinBackground(pageId);
  const entry = overrideEntry !== undefined ? overrideEntry : fetchedEntry;
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    setMediaError(false);
  }, [entry?.url, entry?.mediaType]);

  const positionClass = previewMode
    ? 'absolute inset-0 z-0 pointer-events-none overflow-hidden select-none'
    : 'fixed inset-0 z-0 pointer-events-none overflow-hidden select-none';

  // Cassette Futurism Warm ABS Putty Hardware variant (/converter)
  if (variant === 'cassette-putty') {
    const hardwareGridImage =
      'linear-gradient(to right, rgba(28, 27, 24, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(28, 27, 24, 0.045) 1px, transparent 1px)';

    if (!entry || !entry.url || mediaError) {
      return (
        <div
          aria-hidden="true"
          data-nl-backdrop="cassette-putty"
          className={positionClass}
          style={{
            backgroundColor: '#E6E2D8',
            backgroundImage: hardwareGridImage,
            backgroundSize: '24px 24px',
          }}
        />
      );
    }

    const veilOpacity = clampVeilOpacity(entry.veilOpacity ?? 0.84);

    return (
      <div
        aria-hidden="true"
        data-nl-backdrop="cassette-putty"
        className={positionClass}
      >
        {entry.mediaType === 'video' ? (
          <video
            key={entry.url}
            src={entry.url}
            autoPlay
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

        {/* Warm ABS Putty Hardware Veil + Machined 24px Calibration Grid */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(230, 226, 216, ${veilOpacity})`,
            backgroundImage: hardwareGridImage,
            backgroundSize: '24px 24px',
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
      >
        {entry.mediaType === 'video' ? (
          <video
            key={entry.url}
            src={entry.url}
            autoPlay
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
      >
        {entry.mediaType === 'video' ? (
          <video
            key={entry.url}
            src={entry.url}
            autoPlay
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
    return <div className="nl-prism-backdrop" aria-hidden="true" />;
  }

  const veilOpacity = clampVeilOpacity(entry.veilOpacity);
  const causticsOpacity = Math.min(0.68, Math.max(0.22, veilOpacity * 0.85));

  return (
    <div aria-hidden="true" className={positionClass}>
      {/* Layer 1: Custom Admin Image or Video Media */}
      {entry.mediaType === 'video' ? (
        <video
          key={entry.url}
          src={entry.url}
          autoPlay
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
        className="absolute inset-0"
        style={{
          background: `linear-gradient(155deg, rgba(247, 250, 255, ${veilOpacity}) 0%, rgba(238, 243, 251, ${Math.min(0.92, veilOpacity + 0.08)}) 55%, rgba(232, 239, 249, ${Math.min(0.94, veilOpacity + 0.06)}) 100%)`,
          backdropFilter: 'blur(2px) saturate(118%)',
          WebkitBackdropFilter: 'blur(2px) saturate(118%)',
        }}
      />

      {/* Layer 3: Prism Daylight Caustics Overlay */}
      <div
        className="absolute inset-0"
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

      {/* Layer 4: Subtle 28px Optical Calibration Hairline Grid + Micro Quartz Grain */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(15, 23, 42, 0.032) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.032) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: "url('/assets/skins/prism-crystal/crystal-grain.webp')",
          backgroundSize: '256px 256px',
          backgroundRepeat: 'repeat',
          opacity: 0.28,
          mixBlendMode: 'soft-light',
        }}
      />
    </div>
  );
};

export default PageSkinBackdrop;
