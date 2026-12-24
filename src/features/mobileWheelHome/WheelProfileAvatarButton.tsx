/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * World Wheel Profile button:
 * - Guest or signed-in without avatar: keeps the exact default <User /> icon.
 * - Signed-in with avatar: renders the live profile avatar image (auto-updating
 *   via AuthContext + PROFILE_UPDATED sync) with zero canvas/rAF/GPU overhead.
 */

import React, { useMemo } from 'react';
import { User } from 'lucide-react';
import { FRAME_GLOWS, type FrameId } from '../account/components/AvatarFrame';
import { thumbHashToDataURL } from '../../utils/thumbhash';
import { useCurrentUserAvatar } from './useCurrentUserAvatar';

export interface WheelProfileAvatarButtonProps {
  onClick: () => void;
  className?: string;
}

export const WheelProfileAvatarButton: React.FC<WheelProfileAvatarButtonProps> = React.memo(
  ({ onClick, className }) => {
    const {
      isSignedIn,
      avatarUrl,
      avatarThumbhash,
      frame,
      displayName,
      hasAvatar,
      onImageError,
    } = useCurrentUserAvatar();

    const thumbBgUrl = useMemo(() => {
      if (!avatarThumbhash) return null;
      try {
        return thumbHashToDataURL(avatarThumbhash);
      } catch {
        return null;
      }
    }, [avatarThumbhash]);

    const frameBorderColor = useMemo(() => {
      if (!hasAvatar || frame === 'none') return undefined;
      const pair = FRAME_GLOWS[frame as FrameId];
      return pair ? pair[0] : undefined;
    }, [hasAvatar, frame]);

    const ariaLabel = isSignedIn ? 'Open Profile' : 'Sign In';
    const title = isSignedIn
      ? displayName
        ? `${displayName} - Profile`
        : 'Profile'
      : 'Sign In';

    const classes = [
      'mwh-top-btn',
      'mwh-hud-slot--profile',
      hasAvatar ? 'mwh-profile-avatar-btn' : 'mwh-optic-invert',
      className ?? '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <button
        type="button"
        data-compact-touch="true"
        data-has-avatar={hasAvatar ? 'true' : 'false'}
        className={classes}
        aria-label={ariaLabel}
        title={title}
        onClick={onClick}
        style={
          frameBorderColor
            ? ({ '--mwh-profile-ring': frameBorderColor } as React.CSSProperties)
            : undefined
        }
      >
        {hasAvatar && avatarUrl ? (
          <span
            className="mwh-profile-avatar-frame"
            aria-hidden="true"
            style={
              thumbBgUrl
                ? { backgroundImage: `url(${thumbBgUrl})`, backgroundSize: 'cover' }
                : undefined
            }
          >
            <img
              src={avatarUrl}
              alt=""
              width={40}
              height={40}
              decoding="async"
              loading="eager"
              draggable={false}
              referrerPolicy="no-referrer"
              className="mwh-profile-avatar-img"
              onError={onImageError}
            />
          </span>
        ) : (
          <User size={18} strokeWidth={2.2} aria-hidden="true" />
        )}
      </button>
    );
  },
);

WheelProfileAvatarButton.displayName = 'WheelProfileAvatarButton';
