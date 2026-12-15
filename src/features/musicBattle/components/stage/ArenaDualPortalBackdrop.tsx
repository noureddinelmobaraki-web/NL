import React from 'react';
import type { BattleSide } from '../../audio/DualBattleAudioDeck';

export interface ArenaDualPortalBackdropProps {
  leftUrl: string | null;
  rightUrl: string | null;
  ready: boolean;
  isPortraitMode: boolean;
  activeSide: BattleSide | null;
  isPlaying: boolean;
  leftRevealed?: boolean;
  rightRevealed?: boolean;
  backdropKey: string;
}

const LEFT_PORTAL_MASK =
  'linear-gradient(to right, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.90) 28%, rgba(0,0,0,0.42) 48%, rgba(0,0,0,0.10) 70%, rgba(0,0,0,0) 92%)';

const RIGHT_PORTAL_MASK =
  'linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.90) 28%, rgba(0,0,0,0.42) 48%, rgba(0,0,0,0.10) 70%, rgba(0,0,0,0) 92%)';

export const ArenaDualPortalBackdrop: React.FC<ArenaDualPortalBackdropProps> = React.memo(
  ({
    leftUrl,
    rightUrl,
    ready,
    isPortraitMode,
    activeSide,
    isPlaying,
    leftRevealed = true,
    rightRevealed = true,
    backdropKey,
  }) => {
    if (!leftUrl && !rightUrl) return null;

    const imgPositionClass = isPortraitMode ? 'object-top' : 'object-center';
    const leftActive = isPlaying && activeSide === 'A';
    const rightActive = isPlaying && activeSide === 'B';

    return (
      <div
        className="gm-portal-backdrop"
        data-ready={ready ? 'true' : 'false'}
        aria-hidden="true"
      >
        {/* Left Portal (Side A) */}
        {leftUrl ? (
          <div
            key={`left-${backdropKey}`}
            className="gm-portal-wing gm-portal-wing--left"
            data-ready={ready ? 'true' : 'false'}
            data-active-side={leftActive ? 'true' : 'false'}
            data-cloaked={leftRevealed ? 'false' : 'true'}
            style={{
              maskImage: LEFT_PORTAL_MASK,
              WebkitMaskImage: LEFT_PORTAL_MASK,
            }}
          >
            <img
              src={leftUrl}
              alt=""
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className={`gm-portal-img w-full h-full object-cover ${imgPositionClass}`}
            />
            <div className="gm-portal-mystery-veil" aria-hidden="true" />
          </div>
        ) : null}

        {/* Right Portal (Side B) */}
        {rightUrl ? (
          <div
            key={`right-${backdropKey}`}
            className="gm-portal-wing gm-portal-wing--right"
            data-ready={ready ? 'true' : 'false'}
            data-active-side={rightActive ? 'true' : 'false'}
            data-cloaked={rightRevealed ? 'false' : 'true'}
            style={{
              maskImage: RIGHT_PORTAL_MASK,
              WebkitMaskImage: RIGHT_PORTAL_MASK,
            }}
          >
            <img
              src={rightUrl}
              alt=""
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              className={`gm-portal-img w-full h-full object-cover ${imgPositionClass}`}
            />
            <div className="gm-portal-mystery-veil" aria-hidden="true" />
          </div>
        ) : null}

        {/* Subtle vertical top/bottom obsidian scrim so topbar and audio dock remain ultra-crisp */}
        <div className="gm-portal-vertical-scrim" />
      </div>
    );
  },
);

ArenaDualPortalBackdrop.displayName = 'ArenaDualPortalBackdrop';
export default ArenaDualPortalBackdrop;
