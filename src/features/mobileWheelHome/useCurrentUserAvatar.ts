/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lightweight live avatar selector for the signed-in user.
 * Reuses AuthContext state (synced via nlBroadcastSync PROFILE_UPDATED)
 * with zero extra Supabase queries, zero polling, and zero GPU layers.
 */

import { useCallback, useMemo, useState } from 'react';
import { useAuthSessionOptional } from '../../context/AuthContext';

export interface CurrentUserAvatarState {
  isSignedIn: boolean;
  avatarUrl: string | null;
  avatarThumbhash: string | null;
  frame: string;
  displayName: string | null;
  hasAvatar: boolean;
  onImageError: () => void;
}

export function useCurrentUserAvatar(): CurrentUserAvatarState {
  const auth = useAuthSessionOptional();
  const user = auth?.user ?? null;
  const profileAvatarUrl = auth?.profileAvatarUrl ?? null;
  const profileAvatarThumbhash = auth?.profileAvatarThumbhash ?? null;
  const profileFrame = auth?.profileFrame ?? null;
  const profileDisplayName = auth?.profileDisplayName ?? null;

  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const resolvedUrl = useMemo(() => {
    if (!user) return null;
    if (profileAvatarUrl && profileAvatarUrl.trim().length > 0) {
      return profileAvatarUrl.trim();
    }
    const meta = user.user_metadata as Record<string, unknown> | undefined;
    const metaAvatar =
      (typeof meta?.avatar_url === 'string' && meta.avatar_url.trim()) ||
      (typeof meta?.picture === 'string' && meta.picture.trim()) ||
      null;
    return metaAvatar;
  }, [user, profileAvatarUrl]);

  const activeAvatarUrl = resolvedUrl && resolvedUrl !== failedUrl ? resolvedUrl : null;
  const activeThumbhash =
    activeAvatarUrl && activeAvatarUrl === profileAvatarUrl ? profileAvatarThumbhash : null;

  const onImageError = useCallback(() => {
    if (resolvedUrl) {
      setFailedUrl(resolvedUrl);
    }
  }, [resolvedUrl]);

  return {
    isSignedIn: Boolean(user),
    avatarUrl: activeAvatarUrl,
    avatarThumbhash: activeThumbhash,
    frame: profileFrame && profileFrame.trim().length > 0 ? profileFrame : 'none',
    displayName: profileDisplayName,
    hasAvatar: Boolean(user && activeAvatarUrl),
    onImageError,
  };
}
