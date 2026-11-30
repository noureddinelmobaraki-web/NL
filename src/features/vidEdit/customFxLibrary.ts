/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Browser-local custom AI FX library for NL Vid Edit (`localStorage` only, zero server sync).
 */

import type { CaptionStyleSpec, FilterRecipe, MotionKeyframe } from './vidEdit.types';

export interface SavedAiFilter {
  id: string;
  name: string;
  summary: string;
  filter: FilterRecipe;
  createdAt: number;
}

export interface SavedAiAnimation {
  id: string;
  name: string;
  summary: string;
  keyframes: MotionKeyframe[];
  createdAt: number;
}

export interface SavedAiCaptionStyle {
  id: string;
  name: string;
  style: CaptionStyleSpec;
  createdAt: number;
}

const FILTERS_KEY = 'nl_videdit_custom_filters_v1';
const ANIMS_KEY = 'nl_videdit_custom_anims_v1';
const CAPTION_STYLES_KEY = 'nl_videdit_custom_caption_styles_v1';

function readArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeArray<T>(key: string, items: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items.slice(0, 40)));
  } catch {
    /* ignore storage quota errors */
  }
}

export function loadSavedAiFilters(): SavedAiFilter[] {
  return readArray<SavedAiFilter>(FILTERS_KEY);
}

export function saveAiFilterToLibrary(entry: Omit<SavedAiFilter, 'id' | 'createdAt'>): SavedAiFilter[] {
  const existing = loadSavedAiFilters();
  const next: SavedAiFilter[] = [
    {
      ...entry,
      id: `cf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
    },
    ...existing,
  ].slice(0, 40);
  writeArray(FILTERS_KEY, next);
  return next;
}

export function removeSavedAiFilter(id: string): SavedAiFilter[] {
  const next = loadSavedAiFilters().filter((f) => f.id !== id);
  writeArray(FILTERS_KEY, next);
  return next;
}

export function loadSavedAiAnimations(): SavedAiAnimation[] {
  return readArray<SavedAiAnimation>(ANIMS_KEY);
}

export function saveAiAnimationToLibrary(
  entry: Omit<SavedAiAnimation, 'id' | 'createdAt'>,
): SavedAiAnimation[] {
  const existing = loadSavedAiAnimations();
  const next: SavedAiAnimation[] = [
    {
      ...entry,
      id: `ca_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
    },
    ...existing,
  ].slice(0, 40);
  writeArray(ANIMS_KEY, next);
  return next;
}

export function loadSavedAiCaptionStyles(): SavedAiCaptionStyle[] {
  return readArray<SavedAiCaptionStyle>(CAPTION_STYLES_KEY);
}

export function saveAiCaptionStyleToLibrary(
  entry: Omit<SavedAiCaptionStyle, 'id' | 'createdAt'>,
): SavedAiCaptionStyle[] {
  const existing = loadSavedAiCaptionStyles();
  const next: SavedAiCaptionStyle[] = [
    {
      ...entry,
      id: `cs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
    },
    ...existing,
  ].slice(0, 40);
  writeArray(CAPTION_STYLES_KEY, next);
  return next;
}
