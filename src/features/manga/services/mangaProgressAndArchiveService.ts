/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Local + Hugging Face Archive Reading Progress, Bookmarks & Reader Settings Sync:
 * - Instant synchronous read/write to localStorage for zero-latency UX
 * - Reactive subscriber bus for Continue Reading shelf & Read/Unread chapter indicators
 * - Debounced silent sync to Hugging Face Archive (`user_vault/{userKey}/tools/manga_progress_snapshot.json`)
 *   via Universal Vault so progress & bookmarks follow the user across devices and appear in Admin HF Archive
 */

import { useSyncExternalStore } from 'react';
import {
  fetchUniversalHistory,
  recordUniversalVaultItem,
} from '../../universalVault/universalVaultClient';
import type {
  MangaPageBookmark,
  MangaReaderSettings,
  MangaReadingProgress,
} from '../types/manga.types';

const PROGRESS_STORAGE_KEY = 'nl_manga_progress_v1';
const BOOKMARKS_STORAGE_KEY = 'nl_manga_bookmarks_v1';
const READ_CHAPTERS_STORAGE_KEY = 'nl_manga_read_chapters_v1';
const READER_SETTINGS_STORAGE_KEY = 'nl_manga_reader_settings_v1';

const MAX_PROGRESS_ENTRIES = 40;
const MAX_BOOKMARK_ENTRIES = 60;
const HF_SNAPSHOT_RECORD_ID = 'manga_progress_snapshot';

export const DEFAULT_MANGA_READER_SETTINGS: MangaReaderSettings = {
  mode: typeof window !== 'undefined' && window.innerWidth < 768 ? 'webtoon' : 'rtl',
  fitMode: 'width',
  brightness: 100,
  zoom: 100,
  preloadAhead: 2,
  showPageNumbers: true,
  dataSaver: false,
};

export interface MangaVaultUser {
  id?: string | null;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

interface MangaStorageSnapshot {
  progressMap: Record<string, MangaReadingProgress>;
  bookmarks: MangaPageBookmark[];
  readChaptersByManga: Record<string, string[]>;
  settings: MangaReaderSettings;
}

const listeners = new Set<() => void>();
let cachedSnapshot: MangaStorageSnapshot | null = null;
let hfSyncTimer: number | null = null;
let lastHfRestoreUserKey = '';

function readJsonFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonToStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function loadSnapshot(): MangaStorageSnapshot {
  if (cachedSnapshot) return cachedSnapshot;
  const rawProgress = readJsonFromStorage<Record<string, MangaReadingProgress>>(
    PROGRESS_STORAGE_KEY,
    {},
  );
  const rawBookmarks = readJsonFromStorage<MangaPageBookmark[]>(BOOKMARKS_STORAGE_KEY, []);
  const rawReadChapters = readJsonFromStorage<Record<string, string[]>>(
    READ_CHAPTERS_STORAGE_KEY,
    {},
  );
  const rawSettings = readJsonFromStorage<Partial<MangaReaderSettings>>(
    READER_SETTINGS_STORAGE_KEY,
    {},
  );

  cachedSnapshot = {
    progressMap:
      rawProgress && typeof rawProgress === 'object' ? rawProgress : {},
    bookmarks: Array.isArray(rawBookmarks) ? rawBookmarks : [],
    readChaptersByManga:
      rawReadChapters && typeof rawReadChapters === 'object' ? rawReadChapters : {},
    settings: {
      ...DEFAULT_MANGA_READER_SETTINGS,
      ...rawSettings,
      brightness: Math.min(100, Math.max(40, Number(rawSettings.brightness) || 100)),
      zoom: Math.min(200, Math.max(75, Number(rawSettings.zoom) || 100)),
      preloadAhead: rawSettings.preloadAhead === 3 ? 3 : 2,
    },
  };
  return cachedSnapshot;
}

function emitChange(): void {
  cachedSnapshot = null;
  loadSnapshot();
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener error
    }
  }
}

export function subscribeMangaStorage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getMangaStorageSnapshot(): MangaStorageSnapshot {
  return loadSnapshot();
}

export function useMangaProgressStore() {
  const snap = useSyncExternalStore(
    subscribeMangaStorage,
    getMangaStorageSnapshot,
    getMangaStorageSnapshot,
  );

  const continueReadingList = Object.values(snap.progressMap).sort(
    (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
  );

  return {
    progressMap: snap.progressMap,
    continueReadingList,
    bookmarks: snap.bookmarks,
    readChaptersByManga: snap.readChaptersByManga,
    readerSettings: snap.settings,
  };
}

export function getMangaReadingProgress(mangaId: string): MangaReadingProgress | null {
  const snap = loadSnapshot();
  return snap.progressMap[mangaId] || null;
}

export function updateMangaReaderSettings(
  patch: Partial<MangaReaderSettings>,
): MangaReaderSettings {
  const snap = loadSnapshot();
  const next: MangaReaderSettings = {
    ...snap.settings,
    ...patch,
    brightness: Math.min(100, Math.max(40, Number(patch.brightness ?? snap.settings.brightness))),
    zoom: Math.min(200, Math.max(75, Number(patch.zoom ?? snap.settings.zoom))),
    preloadAhead: (patch.preloadAhead ?? snap.settings.preloadAhead) === 3 ? 3 : 2,
  };
  writeJsonToStorage(READER_SETTINGS_STORAGE_KEY, next);
  emitChange();
  return next;
}

export function markChapterAsRead(mangaId: string, chapterId: string): void {
  if (!mangaId || !chapterId) return;
  const snap = loadSnapshot();
  const prev = snap.readChaptersByManga[mangaId] || [];
  if (prev.includes(chapterId)) return;
  const nextMap = {
    ...snap.readChaptersByManga,
    [mangaId]: [...prev.slice(-240), chapterId],
  };
  writeJsonToStorage(READ_CHAPTERS_STORAGE_KEY, nextMap);
  emitChange();
}

export function saveMangaReadingProgress(
  progress: MangaReadingProgress,
  user?: MangaVaultUser | null,
): void {
  if (!progress.mangaId || !progress.chapterId) return;
  const snap = loadSnapshot();
  const nextProgressMap: Record<string, MangaReadingProgress> = {
    ...snap.progressMap,
    [progress.mangaId]: {
      ...progress,
      updatedAt: progress.updatedAt || Date.now(),
    },
  };

  // Cap entries ordered by most recent
  const sortedEntries = Object.entries(nextProgressMap)
    .sort(([, a], [, b]) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, MAX_PROGRESS_ENTRIES);
  const capped = Object.fromEntries(sortedEntries);
  writeJsonToStorage(PROGRESS_STORAGE_KEY, capped);

  // Mark chapter read once user reaches >= 75% or finishes chapter
  if (
    progress.totalPages > 0 &&
    (progress.pageIndex + 1 >= progress.totalPages ||
      (progress.pageIndex + 1) / progress.totalPages >= 0.75)
  ) {
    const prevRead = snap.readChaptersByManga[progress.mangaId] || [];
    if (!prevRead.includes(progress.chapterId)) {
      writeJsonToStorage(READ_CHAPTERS_STORAGE_KEY, {
        ...snap.readChaptersByManga,
        [progress.mangaId]: [...prevRead.slice(-240), progress.chapterId],
      });
    }
  }

  emitChange();
  scheduleHfMangaSync(user);
}

export function removeMangaReadingProgress(
  mangaId: string,
  user?: MangaVaultUser | null,
): void {
  const snap = loadSnapshot();
  if (!snap.progressMap[mangaId]) return;
  const next = { ...snap.progressMap };
  delete next[mangaId];
  writeJsonToStorage(PROGRESS_STORAGE_KEY, next);
  emitChange();
  scheduleHfMangaSync(user);
}

export function toggleMangaPageBookmark(
  bookmark: Omit<MangaPageBookmark, 'id' | 'createdAt'>,
  user?: MangaVaultUser | null,
): boolean {
  const snap = loadSnapshot();
  const bookmarkId = `${bookmark.mangaId}::${bookmark.chapterId}::${bookmark.pageIndex}`;
  const exists = snap.bookmarks.some((b) => b.id === bookmarkId);

  const nextBookmarks = exists
    ? snap.bookmarks.filter((b) => b.id !== bookmarkId)
    : [
        {
          ...bookmark,
          id: bookmarkId,
          createdAt: Date.now(),
        },
        ...snap.bookmarks,
      ].slice(0, MAX_BOOKMARK_ENTRIES);

  writeJsonToStorage(BOOKMARKS_STORAGE_KEY, nextBookmarks);
  emitChange();
  scheduleHfMangaSync(user, true);
  return !exists;
}

export function removeMangaBookmarkById(
  bookmarkId: string,
  user?: MangaVaultUser | null,
): void {
  const snap = loadSnapshot();
  const next = snap.bookmarks.filter((b) => b.id !== bookmarkId);
  writeJsonToStorage(BOOKMARKS_STORAGE_KEY, next);
  emitChange();
  scheduleHfMangaSync(user, true);
}

/**
 * Debounced background sync to Hugging Face Archive (`user_vault/{userKey}/tools/manga_progress_snapshot.json`)
 */
export function scheduleHfMangaSync(
  user?: MangaVaultUser | null,
  immediate = false,
): void {
  if (typeof window === 'undefined') return;
  if (hfSyncTimer !== null) {
    window.clearTimeout(hfSyncTimer);
    hfSyncTimer = null;
  }

  const runSync = () => {
    hfSyncTimer = null;
    const snap = loadSnapshot();
    const recentProgress = Object.values(snap.progressMap)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 24);
    const recentBookmarks = snap.bookmarks.slice(0, 30);

    if (recentProgress.length === 0 && recentBookmarks.length === 0) return;

    const latestTitle = recentProgress[0]?.title || recentBookmarks[0]?.title || 'المانجا';
    const filePayload = {
      version: 1,
      updatedAt: Date.now(),
      progress: recentProgress,
      bookmarks: recentBookmarks,
      readChaptersByManga: snap.readChaptersByManga,
    };

    void recordUniversalVaultItem({
      user,
      id: HF_SNAPSHOT_RECORD_ID,
      category: 'tools',
      tool: 'manga',
      title: `سجل قراءة المانجا (${recentProgress.length} سلسلة)`,
      summary: `آخر قراءة: ${latestTitle} · ${recentBookmarks.length} إشارة مرجعية`,
      fileName: 'manga-progress.json',
      fileJson: filePayload,
      payload: {
        updatedAt: filePayload.updatedAt,
        progress: recentProgress.slice(0, 15),
        bookmarks: recentBookmarks.slice(0, 20),
      },
      keepalive: true,
    });
  };

  if (immediate) {
    hfSyncTimer = window.setTimeout(runSync, 250);
  } else {
    hfSyncTimer = window.setTimeout(runSync, 2200);
  }
}

/**
 * Hydrates local reading progress & bookmarks from Hugging Face Archive if newer entries exist on another device.
 */
export async function syncMangaProgressFromHfArchive(
  user?: MangaVaultUser | null,
): Promise<void> {
  const uidKey = user?.id || 'guest';
  if (lastHfRestoreUserKey === uidKey) return;
  lastHfRestoreUserKey = uidKey;

  try {
    const records = await fetchUniversalHistory({
      user,
      category: 'tools',
      tool: 'manga',
      limit: 5,
    });
    const snapshotRecord =
      records.find((r) => r.id === HF_SNAPSHOT_RECORD_ID) || records[0];
    if (!snapshotRecord) return;

    let remoteProgress: MangaReadingProgress[] = [];
    let remoteBookmarks: MangaPageBookmark[] = [];
    let remoteReadChapters: Record<string, string[]> = {};

    const payloadObj = snapshotRecord.payload as
      | {
          progress?: MangaReadingProgress[];
          bookmarks?: MangaPageBookmark[];
          readChaptersByManga?: Record<string, string[]>;
        }
      | undefined;

    if (payloadObj && Array.isArray(payloadObj.progress)) {
      remoteProgress = payloadObj.progress;
    }
    if (payloadObj && Array.isArray(payloadObj.bookmarks)) {
      remoteBookmarks = payloadObj.bookmarks;
    }
    if (payloadObj?.readChaptersByManga) {
      remoteReadChapters = payloadObj.readChaptersByManga;
    }

    if (remoteProgress.length === 0 && remoteBookmarks.length === 0) return;

    const snap = loadSnapshot();
    let changed = false;

    const mergedProgress = { ...snap.progressMap };
    for (const rp of remoteProgress) {
      if (!rp?.mangaId || !rp?.chapterId) continue;
      const local = mergedProgress[rp.mangaId];
      if (!local || (rp.updatedAt || 0) > (local.updatedAt || 0)) {
        mergedProgress[rp.mangaId] = rp;
        changed = true;
      }
    }

    const existingBookmarkIds = new Set(snap.bookmarks.map((b) => b.id));
    const mergedBookmarks = [...snap.bookmarks];
    for (const rb of remoteBookmarks) {
      if (rb?.id && !existingBookmarkIds.has(rb.id)) {
        existingBookmarkIds.add(rb.id);
        mergedBookmarks.push(rb);
        changed = true;
      }
    }

    const mergedRead = { ...snap.readChaptersByManga };
    for (const [mId, chIds] of Object.entries(remoteReadChapters)) {
      if (!Array.isArray(chIds)) continue;
      const combined = Array.from(new Set([...(mergedRead[mId] || []), ...chIds]));
      if (combined.length !== (mergedRead[mId] || []).length) {
        mergedRead[mId] = combined;
        changed = true;
      }
    }

    if (changed) {
      writeJsonToStorage(PROGRESS_STORAGE_KEY, mergedProgress);
      writeJsonToStorage(BOOKMARKS_STORAGE_KEY, mergedBookmarks.slice(0, MAX_BOOKMARK_ENTRIES));
      writeJsonToStorage(READ_CHAPTERS_STORAGE_KEY, mergedRead);
      emitChange();
    }
  } catch {
    // Silent non-blocking sync failure
  }
}
