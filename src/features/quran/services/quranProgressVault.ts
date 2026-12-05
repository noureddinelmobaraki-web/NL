/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dual persistence for Khatmah reading pin, bookmarks, and last visited Mushaf page:
 * immediate localStorage persistence + silent Universal Archive (Hugging Face Vault) sync.
 */

import { recordUniversalVaultItem } from '../../universalVault/universalVaultClient';
import { clampMushafPage, getSurahByNumber } from '../constants/quranSurahMeta';
import type { KhatmahState, QuranBookmark } from '../types/quran.types';

const KHATMAH_STORAGE_KEY = 'nl:quran:khatmah:v1';

export interface QuranVaultUser {
  id?: string | null;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

const DEFAULT_KHATMAH_STATE: KhatmahState = {
  pinnedPage: 1,
  pinnedSurah: 1,
  pinnedAyah: 1,
  pinnedAt: 0,
  lastVisitedPage: 1,
  visitedPages: [1],
  bookmarks: [],
};

export function loadKhatmahState(): KhatmahState {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_KHATMAH_STATE };
    const raw = localStorage.getItem(KHATMAH_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KHATMAH_STATE };
    const parsed = JSON.parse(raw) as Partial<KhatmahState>;
    return {
      pinnedPage: clampMushafPage(parsed.pinnedPage ?? 1),
      pinnedSurah: Math.max(1, Math.min(114, parsed.pinnedSurah ?? 1)),
      pinnedAyah: Math.max(1, parsed.pinnedAyah ?? 1),
      pinnedAt: typeof parsed.pinnedAt === 'number' ? parsed.pinnedAt : 0,
      lastVisitedPage: clampMushafPage(parsed.lastVisitedPage ?? 1),
      visitedPages: Array.isArray(parsed.visitedPages)
        ? parsed.visitedPages.filter((p): p is number => typeof p === 'number' && p >= 1 && p <= 604)
        : [1],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks.slice(0, 60) : [],
    };
  } catch {
    return { ...DEFAULT_KHATMAH_STATE };
  }
}

export function saveKhatmahState(state: KhatmahState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(KHATMAH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function syncKhatmahPinToVault(params: {
  user?: QuranVaultUser | null;
  page: number;
  surahNumber: number;
  ayahNumber: number;
  completionPct: number;
}): void {
  const surah = getSurahByNumber(params.surahNumber);
  void recordUniversalVaultItem({
    user: params.user,
    category: 'tools',
    tool: 'quran',
    title: `تثبيت الختمة — سورة ${surah.arabicName} (ص ${params.page})`,
    summary: `الآية ${params.ayahNumber} · الصفحة ${params.page} من ٦٠٤ (${params.completionPct}%)`,
    payload: {
      kind: 'khatmah_pin',
      page: params.page,
      surahNumber: params.surahNumber,
      ayahNumber: params.ayahNumber,
      completionPct: params.completionPct,
    },
  });
}

export function syncBookmarkToVault(params: {
  user?: QuranVaultUser | null;
  bookmark: QuranBookmark;
}): void {
  const { bookmark } = params;
  void recordUniversalVaultItem({
    user: params.user,
    category: 'tools',
    tool: 'quran',
    title: `علامة مرجعية — ${bookmark.surahArabicName} (${bookmark.surahNumber}:${bookmark.ayahNumber})`,
    summary: bookmark.snippet,
    payload: {
      kind: 'ayah_bookmark',
      ...bookmark,
    },
  });
}
