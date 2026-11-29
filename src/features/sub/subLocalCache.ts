/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Browser-Only Local Cache for NL Sub Studio
 * - Stores ONLY lightweight text drafts, alignment settings, and recent text-only runs.
 * - NEVER stores audio files, Blob URLs, ArrayBuffers, or base64 audio.
 */

import {
  DEFAULT_KARAOKE_SETTINGS,
  type AlignedResult,
  type KaraokeExportSettings,
  type SubDraftCache,
  type SubEngineTier,
  type SubHistoryEntry,
  type SubInputMode,
  type SubLanguage,
} from './types';

export const SUB_DRAFT_STORAGE_KEY = 'nl_sub_draft_v1';
export const SUB_HISTORY_STORAGE_KEY = 'nl_sub_history_v1';
const MAX_HISTORY_ENTRIES = 10;

export function loadSubDraft(): SubDraftCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SUB_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SubDraftCache>;
    return {
      lyrics: typeof parsed.lyrics === 'string' ? parsed.lyrics : '',
      mode: parsed.mode === 'transcribe' ? 'transcribe' : 'align',
      language:
        parsed.language === 'ar' ||
        parsed.language === 'en' ||
        parsed.language === 'fr' ||
        parsed.language === 'auto'
          ? parsed.language
          : 'auto',
      tier:
        parsed.tier === 'fast' || parsed.tier === 'accurate' || parsed.tier === 'alt'
          ? parsed.tier
          : 'fast',
      bypassCompression:
        typeof parsed.bypassCompression === 'boolean' ? parsed.bypassCompression : false,
      settings: {
        ...DEFAULT_KARAOKE_SETTINGS,
        ...(parsed.settings || {}),
      },
      stem: typeof parsed.stem === 'string' ? parsed.stem : 'subtitles',
      lastResult:
        parsed.lastResult && Array.isArray(parsed.lastResult.lines)
          ? parsed.lastResult
          : null,
      updatedAt:
        typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveSubDraft(draft: {
  lyrics: string;
  mode: SubInputMode;
  language: SubLanguage;
  tier?: SubEngineTier;
  bypassCompression?: boolean;
  settings: KaraokeExportSettings;
  stem: string;
  lastResult: AlignedResult | null;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: SubDraftCache = {
      ...draft,
      bypassCompression: Boolean(draft.bypassCompression),
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(SUB_DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota exceeded errors gracefully
  }
}

export function loadSubHistory(): SubHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SUB_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is SubHistoryEntry =>
          Boolean(entry) &&
          typeof entry.id === 'string' &&
          typeof entry.stem === 'string' &&
          Boolean(entry.result) &&
          Array.isArray(entry.result.lines),
      )
      .slice(0, MAX_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export function pushSubHistoryEntry(entry: Omit<SubHistoryEntry, 'id' | 'createdAt'>): SubHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  const nextEntry: SubHistoryEntry = {
    ...entry,
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const current = loadSubHistory();
  const next = [nextEntry, ...current].slice(0, MAX_HISTORY_ENTRIES);
  try {
    window.localStorage.setItem(SUB_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // If storage is tight, retry keeping only the latest 3 runs
    try {
      window.localStorage.setItem(SUB_HISTORY_STORAGE_KEY, JSON.stringify(next.slice(0, 3)));
    } catch {
      /* ignore */
    }
  }
  return next;
}

export function clearAllSubLocalCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('nl_sub_')) {
        keysToDelete.push(k);
      }
    }
    for (const k of keysToDelete) {
      window.localStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
}
