import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  clampCoverIntervalSec,
  normalizeCoverPlaylist,
  type ProfileCoverPlaylist,
  type ProfileCoverPlaylistItem,
} from '../utils/coverPlaylistTypes';

function seededIndex(seed: number, length: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return Math.floor(r * length);
}

function pickInitialIndex(playlist: ProfileCoverPlaylist): number {
  const { items, mode, pinnedItemId, defaultIntervalSec, epochMs } = playlist;
  if (items.length <= 1) return 0;
  if (mode === 'pinned' || pinnedItemId) {
    const pinnedIdx = items.findIndex((i) => i.id === pinnedItemId);
    return pinnedIdx >= 0 ? pinnedIdx : 0;
  }
  const slotMs = clampCoverIntervalSec(defaultIntervalSec, 15) * 1000;
  const slot = Math.max(0, Math.floor((Date.now() - epochMs) / slotMs));
  if (mode === 'sequential') {
    return slot % items.length;
  }
  return seededIndex(slot ^ Math.floor(epochMs / 1000), items.length);
}

export interface CoverRotatorResult {
  activeUrl: string | null;
  activeItem: ProfileCoverPlaylistItem | null;
  activeIndex: number;
  totalItems: number;
  isRotating: boolean;
  skipNext: () => void;
}

/**
 * Lightweight, zero-cache-bloat cover rotator.
 * Honors per-item durationSec, non-repeating random shuffle, sequential order,
 * freeze/pin mode, and automatic pause when tab is hidden (document.visibilityState).
 */
export function useCoverPlaylistRotator(
  fallbackCoverUrl: string | null | undefined,
  rawPlaylist: ProfileCoverPlaylist | null | undefined,
): CoverRotatorResult {
  const playlistSignature = rawPlaylist ? JSON.stringify(rawPlaylist) : '';
  const playlist = useMemo(() => normalizeCoverPlaylist(rawPlaylist), [playlistSignature]);
  const items = playlist?.items ?? [];

  const [activeIndex, setActiveIndex] = useState<number>(() =>
    playlist && playlist.items.length > 0 ? pickInitialIndex(playlist) : 0,
  );

  // Sync index whenever playlist structure, mode, or pinnedItemId changes
  useEffect(() => {
    if (!playlist || playlist.items.length === 0) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex(pickInitialIndex(playlist));
  }, [playlist?.epochMs, playlist?.mode, playlist?.pinnedItemId, items.length]);

  const isPinned = Boolean(
    playlist && (playlist.mode === 'pinned' || playlist.pinnedItemId !== null),
  );
  const isRotating = Boolean(playlist && playlist.enabled && !isPinned && items.length > 1);

  const advance = useCallback(() => {
    if (!playlist || items.length <= 1) return;
    setActiveIndex((prev) => {
      if (playlist.mode === 'sequential') {
        return (prev + 1) % items.length;
      }
      // Non-repeating random pick
      let next = Math.floor(Math.random() * items.length);
      if (next === prev) {
        next = (prev + 1 + Math.floor(Math.random() * (items.length - 1))) % items.length;
      }
      return next;
    });
  }, [playlist, items.length]);

  const safeIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;
  const activeItem = items.length > 0 ? items[safeIndex] : null;

  useEffect(() => {
    if (!isRotating || !playlist || !activeItem) return undefined;

    const durationSec = clampCoverIntervalSec(
      activeItem.durationSec ?? playlist.defaultIntervalSec,
      playlist.defaultIntervalSec,
    );

    const timerId = window.setTimeout(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        // Defer advancing until visible or lightly skip churn
        return;
      }
      advance();
    }, durationSec * 1000);

    return () => window.clearTimeout(timerId);
  }, [isRotating, playlist, activeItem, safeIndex, advance]);

  // When tab becomes visible again during active rotation, re-schedule cleanly by re-triggering
  useEffect(() => {
    if (!isRotating || typeof document === 'undefined') return undefined;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        advance();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isRotating, advance]);

  const activeUrl = activeItem?.url ?? (fallbackCoverUrl || null);

  return {
    activeUrl,
    activeItem,
    activeIndex: safeIndex,
    totalItems: items.length,
    isRotating,
    skipNext: advance,
  };
}
