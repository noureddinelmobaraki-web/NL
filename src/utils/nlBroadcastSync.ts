/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zero-network cross-tab state synchronization via BroadcastChannel (`nl-platform-sync`)
 * plus immediate R2 Media Service Worker cache eviction helper (`EVICT_MEDIA_URL`).
 */

import type { ProfileCoverPlaylist } from '../features/account/utils/coverPlaylistTypes';
import type { RoomItem } from '../features/room/types/roomTypes';

export const NL_SYNC_CHANNEL_NAME = 'nl-platform-sync';
const HOT_MEDIA_CACHE_NAME = 'nl-hot-media-v1';
const HOT_MEDIA_URL_PREFIX = 'https://cdn.nlmedia.dpdns.org/blobs/';

export interface ProfileBroadcastPatch {
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  avatar_thumbhash?: string | null;
  cover_url?: string | null;
  cover_thumbhash?: string | null;
  cover_playlist?: ProfileCoverPlaylist | null;
  frame?: string | null;
  role?: string | null;
  badge?: string | null;
  star_count?: number;
  starred_by_me?: boolean;
}

export type NlSyncEvent =
  | { type: 'ROOM_ITEM_ADDED'; item: RoomItem }
  | { type: 'ROOM_ITEM_DELETED'; itemId: string; mediaUrls?: string[] }
  | { type: 'PROFILE_UPDATED'; userId: string; patch: ProfileBroadcastPatch }
  | { type: 'SITE_BACKGROUNDS_UPDATED'; evictedUrls?: string[] };

export type NlSyncEventHandler = (event: NlSyncEvent) => void;

let sharedChannel: BroadcastChannel | null = null;
const subscribers = new Set<NlSyncEventHandler>();

function isValidSyncEvent(raw: unknown): raw is NlSyncEvent {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  switch (obj.type) {
    case 'ROOM_ITEM_ADDED':
      return Boolean(obj.item && typeof obj.item === 'object');
    case 'ROOM_ITEM_DELETED':
      return typeof obj.itemId === 'string' && obj.itemId.length > 0;
    case 'PROFILE_UPDATED':
      return (
        typeof obj.userId === 'string' &&
        obj.userId.length > 0 &&
        Boolean(obj.patch && typeof obj.patch === 'object')
      );
    case 'SITE_BACKGROUNDS_UPDATED':
      return true;
    default:
      return false;
  }
}

function getOrCreateChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (sharedChannel) return sharedChannel;
  try {
    const channel = new BroadcastChannel(NL_SYNC_CHANNEL_NAME);
    channel.onmessage = (msgEvent: MessageEvent<unknown>) => {
      if (!isValidSyncEvent(msgEvent.data)) return;
      const payload = msgEvent.data;
      subscribers.forEach((fn) => {
        try {
          fn(payload);
        } catch {
          // Isolate individual subscriber errors
        }
      });
    };
    sharedChannel = channel;
    return sharedChannel;
  } catch {
    return null;
  }
}

function maybeCloseUnusedChannel(): void {
  if (subscribers.size === 0 && sharedChannel) {
    try {
      sharedChannel.close();
    } catch {
      // Ignore close errors
    }
    sharedChannel = null;
  }
}

/**
 * Broadcasts a typed platform sync event to same-tab subscribers immediately and
 * to all other open tabs on the same origin via BroadcastChannel.
 * Gracefully no-ops BroadcastChannel delivery when unavailable.
 */
export function broadcastNlEvent(event: NlSyncEvent): void {
  // Notify same-tab subscribers immediately (BroadcastChannel only delivers to other tabs)
  subscribers.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // Isolate individual subscriber errors
    }
  });

  if (typeof BroadcastChannel === 'undefined') return;
  try {
    if (sharedChannel) {
      sharedChannel.postMessage(event);
      return;
    }
    const transient = new BroadcastChannel(NL_SYNC_CHANNEL_NAME);
    transient.postMessage(event);
    transient.close();
  } catch {
    // Graceful no-op if BroadcastChannel is unavailable or cloning fails
  }
}

/**
 * Subscribes to same-tab and cross-tab NL sync events.
 * Always call the returned unsubscribe function on unmount to prevent memory leaks.
 */
export function subscribeNlEvents(handler: NlSyncEventHandler): () => void {
  subscribers.add(handler);
  if (typeof BroadcastChannel !== 'undefined') {
    getOrCreateChannel();
  }
  return () => {
    subscribers.delete(handler);
    maybeCloseUnusedChannel();
  };
}

/**
 * Evicts a deleted immutable R2 blob URL from the browser's `nl-hot-media-v1` Cache Storage
 * and notifies any active Service Worker (`nl-media-sw.js` / `sw.js`) via `EVICT_MEDIA_URL`.
 */
export function evictMediaUrlFromSw(url: string | null | undefined): void {
  const cleanUrl = typeof url === 'string' ? url.trim() : '';
  if (!cleanUrl || !cleanUrl.startsWith(HOT_MEDIA_URL_PREFIX)) return;

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const message = { type: 'EVICT_MEDIA_URL', url: cleanUrl };
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage(message);
      }
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          for (const reg of regs) {
            const worker = reg.active || reg.waiting;
            if (worker && worker !== navigator.serviceWorker.controller) {
              try {
                worker.postMessage(message);
              } catch {
                // Ignore cross-state worker postMessage errors
              }
            }
          }
        })
        .catch(() => {});
    }
  } catch {
    // Ignore SW messaging failures
  }

  try {
    if (typeof caches !== 'undefined') {
      void caches
        .open(HOT_MEDIA_CACHE_NAME)
        .then((cache) => cache.delete(cleanUrl, { ignoreVary: true }))
        .catch(() => {});
    }
  } catch {
    // Ignore Cache Storage errors in private/restricted contexts
  }
}

/**
 * Convenience helper to evict multiple R2 media URLs from Service Worker Cache Storage.
 */
export function evictMediaUrlsFromSw(urls: ReadonlyArray<string | null | undefined>): void {
  if (!Array.isArray(urls) || urls.length === 0) return;
  const seen = new Set<string>();
  for (let i = 0; i < urls.length; i += 1) {
    const u = typeof urls[i] === 'string' ? urls[i]!.trim() : '';
    if (!u || seen.has(u) || !u.startsWith(HOT_MEDIA_URL_PREFIX)) continue;
    seen.add(u);
    evictMediaUrlFromSw(u);
  }
}
