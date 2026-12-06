import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clampCoverIntervalSec,
  normalizeCoverPlaylist,
  type CoverRotationMode,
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

function pickNextIndex(mode: CoverRotationMode, prevIndex: number, length: number): number {
  if (length <= 1) return 0;
  if (mode === 'sequential') {
    return (prevIndex + 1) % length;
  }
  let next = Math.floor(Math.random() * length);
  if (next === prevIndex) {
    next = (prevIndex + 1 + Math.floor(Math.random() * (length - 1))) % length;
  }
  return next;
}

function buildUpcomingQueue(mode: CoverRotationMode, activeIdx: number, length: number): number[] {
  if (length <= 1) return [];
  const next1 = pickNextIndex(mode, activeIdx, length);
  if (length === 2) return [next1];
  const next2 = pickNextIndex(mode, next1, length);
  return [next1, next2];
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
 * Lightweight, zero-cache-bloat cover rotator with rolling-window lazy loading.
 * Renders only 1 active cover at any instant and preloads strictly the next 1-2
 * upcoming images/GIFs in sequence (never pre-downloading videos).
 */
export function useCoverPlaylistRotator(
  fallbackCoverUrl: string | null | undefined,
  rawPlaylist: ProfileCoverPlaylist | null | undefined,
): CoverRotatorResult {
  const playlistSignature = rawPlaylist ? JSON.stringify(rawPlaylist) : '';
  const playlist = useMemo(() => normalizeCoverPlaylist(rawPlaylist), [playlistSignature]);
  const items = playlist?.items ?? [];

  const [cursor, setCursor] = useState<{ activeIndex: number; upcomingQueue: number[] }>(() => {
    if (!playlist || playlist.items.length === 0) {
      return { activeIndex: 0, upcomingQueue: [] };
    }
    const startIdx = pickInitialIndex(playlist);
    return {
      activeIndex: startIdx,
      upcomingQueue: buildUpcomingQueue(playlist.mode, startIdx, playlist.items.length),
    };
  });

  // Sync index and lookahead queue whenever playlist structure, mode, or pinnedItemId changes
  useEffect(() => {
    if (!playlist || playlist.items.length === 0) {
      setCursor({ activeIndex: 0, upcomingQueue: [] });
      return;
    }
    const startIdx = pickInitialIndex(playlist);
    setCursor({
      activeIndex: startIdx,
      upcomingQueue: buildUpcomingQueue(playlist.mode, startIdx, playlist.items.length),
    });
  }, [playlist?.epochMs, playlist?.mode, playlist?.pinnedItemId, items.length]);

  const isPinned = Boolean(
    playlist && (playlist.mode === 'pinned' || playlist.pinnedItemId !== null),
  );
  const isRotating = Boolean(playlist && playlist.enabled && !isPinned && items.length > 1);

  const advance = useCallback(() => {
    if (!playlist || items.length <= 1) return;
    setCursor((prev) => {
      const candidate = prev.upcomingQueue[0];
      const nextActive =
        typeof candidate === 'number' &&
        candidate >= 0 &&
        candidate < items.length &&
        candidate !== prev.activeIndex
          ? candidate
          : pickNextIndex(playlist.mode, prev.activeIndex, items.length);

      const remaining = prev.upcomingQueue
        .slice(1)
        .filter((idx) => idx >= 0 && idx < items.length);
      const targetQueueLen = Math.min(2, items.length - 1);
      while (remaining.length < targetQueueLen) {
        const tail = remaining.length > 0 ? remaining[remaining.length - 1] : nextActive;
        remaining.push(pickNextIndex(playlist.mode, tail, items.length));
      }

      return { activeIndex: nextActive, upcomingQueue: remaining };
    });
  }, [playlist, items.length]);

  const safeIndex = items.length > 0 ? Math.min(cursor.activeIndex, items.length - 1) : 0;
  const activeItem = items.length > 0 ? items[safeIndex] : null;

  // Rolling-window lookahead: preload strictly the next 1-2 upcoming image/GIF covers
  const preloadedUrlsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!isRotating || items.length <= 1 || typeof Image === 'undefined') return;
    const lookaheadIndices = cursor.upcomingQueue.slice(0, 2);
    for (const idx of lookaheadIndices) {
      const candidate = items[idx];
      if (!candidate || candidate.mediaType === 'video' || !candidate.url) continue;
      if (preloadedUrlsRef.current.has(candidate.url)) continue;
      preloadedUrlsRef.current.add(candidate.url);
      const img = new Image();
      img.decoding = 'async';
      img.src = candidate.url;
    }
  }, [isRotating, items, safeIndex, cursor.upcomingQueue]);

  useEffect(() => {
    if (!isRotating || !playlist || !activeItem) return undefined;

    const durationSec = clampCoverIntervalSec(
      activeItem.durationSec ?? playlist.defaultIntervalSec,
      playlist.defaultIntervalSec,
    );

    const timerId = window.setTimeout(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      advance();
    }, durationSec * 1000);

    return () => window.clearTimeout(timerId);
  }, [isRotating, playlist, activeItem, safeIndex, advance]);

  // When tab becomes visible again during active rotation, advance cleanly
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
