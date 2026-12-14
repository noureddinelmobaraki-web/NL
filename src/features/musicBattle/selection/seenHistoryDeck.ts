import type { BattleCompetitor, BattleCompetitorScope } from '../types/battleTypes';
import { normalizeArtistName } from './normalizeArtistName';

const STORAGE_KEY = 'nl_battle_seen_deck_v1';
const OPENING_DUEL_STORAGE_KEY = 'nl_battle_opening_duel_v1';
const MAX_DRAW_HISTORY_PER_BUCKET = 8;
const MAX_STORED_BUCKETS = 12;
const MAX_ITEMS_PER_DRAW = 128;
const MAX_OPENING_DUEL_IDS = 6;

interface SeenDrawRecord {
  items: string[];
  artists: string[];
  at: number;
}

type SeenDeckStore = Record<string, SeenDrawRecord[]>;
type OpeningDuelStore = Record<string, string[]>;

export interface SeenRecencyMap {
  /** Maps competitor ID -> 1-based draw distance (1 = last tournament, 2 = two ago, ...). */
  itemRecency: Map<string, number>;
  /** Maps normalized artist name -> 1-based draw distance. */
  artistRecency: Map<string, number>;
  totalRecordedDraws: number;
}

export function makeSeenDeckKey(
  scope: BattleCompetitorScope,
  countryCode: string,
  genreId: string,
): string {
  const cleanCountry = (countryCode || 'ALL').trim().toUpperCase();
  const cleanGenre = (genreId || 'all').trim().toLowerCase();
  return `${scope}:${cleanCountry}:${cleanGenre}`;
}

function readStore(): SeenDeckStore {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as SeenDeckStore;
  } catch {
    return {};
  }
}

function writeStore(store: SeenDeckStore): void {
  if (typeof localStorage === 'undefined') return;
  try {
    // Prune oldest buckets so localStorage footprint stays compact
    const entries = Object.entries(store);
    if (entries.length > MAX_STORED_BUCKETS) {
      entries.sort((a, b) => {
        const latestA = a[1][0]?.at ?? 0;
        const latestB = b[1][0]?.at ?? 0;
        return latestB - latestA;
      });
      const trimmed: SeenDeckStore = {};
      for (const [k, v] of entries.slice(0, MAX_STORED_BUCKETS)) {
        trimmed[k] = v;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

function readOpeningDuelStore(): OpeningDuelStore {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OPENING_DUEL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as OpeningDuelStore;
  } catch {
    return {};
  }
}

function writeOpeningDuelStore(store: OpeningDuelStore): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(OPENING_DUEL_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function recordOpeningDuelIds(
  scope: BattleCompetitorScope,
  countryCode: string,
  genreId: string,
  ids: readonly string[],
): void {
  const cleanIds = ids.map((id) => id.trim()).filter(Boolean);
  if (cleanIds.length === 0) return;
  const key = makeSeenDeckKey(scope, countryCode, genreId);
  const store = readOpeningDuelStore();
  const prev = Array.isArray(store[key]) ? store[key] : [];
  const merged: string[] = [];
  for (const id of [...cleanIds, ...prev]) {
    if (!merged.includes(id)) {
      merged.push(id);
    }
    if (merged.length >= MAX_OPENING_DUEL_IDS) break;
  }
  store[key] = merged;
  writeOpeningDuelStore(store);
}

export function getRecentOpeningDuelIds(
  scope: BattleCompetitorScope,
  countryCode: string,
  genreId: string,
): string[] {
  const key = makeSeenDeckKey(scope, countryCode, genreId);
  const store = readOpeningDuelStore();
  const list = store[key];
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
}

export function recordDrawnTournament(
  scope: BattleCompetitorScope,
  countryCode: string,
  genreId: string,
  competitors: readonly BattleCompetitor[],
): void {
  if (competitors.length === 0) return;
  const key = makeSeenDeckKey(scope, countryCode, genreId);
  const store = readStore();
  const existing = Array.isArray(store[key]) ? store[key] : [];

  const itemIds = Array.from(new Set(competitors.map((c) => c.id))).slice(0, MAX_ITEMS_PER_DRAW);
  const artistKeys = Array.from(
    new Set(
      competitors
        .map((c) => normalizeArtistName(c.artistName))
        .filter(Boolean),
    ),
  ).slice(0, MAX_ITEMS_PER_DRAW);

  const nextHistory: SeenDrawRecord[] = [
    { items: itemIds, artists: artistKeys, at: Date.now() },
    ...existing,
  ].slice(0, MAX_DRAW_HISTORY_PER_BUCKET);

  store[key] = nextHistory;
  writeStore(store);
}

export function getSeenRecency(
  scope: BattleCompetitorScope,
  countryCode: string,
  genreId: string,
): SeenRecencyMap {
  const key = makeSeenDeckKey(scope, countryCode, genreId);
  const store = readStore();
  const records = Array.isArray(store[key]) ? store[key] : [];

  const itemRecency = new Map<string, number>();
  const artistRecency = new Map<string, number>();

  for (let idx = 0; idx < records.length; idx += 1) {
    const distance = idx + 1;
    const rec = records[idx];
    if (!rec || typeof rec !== 'object') continue;
    for (const id of Array.isArray(rec.items) ? rec.items : []) {
      if (typeof id === 'string' && !itemRecency.has(id)) {
        itemRecency.set(id, distance);
      }
    }
    for (const artist of Array.isArray(rec.artists) ? rec.artists : []) {
      if (typeof artist === 'string' && !artistRecency.has(artist)) {
        artistRecency.set(artist, distance);
      }
    }
  }

  return {
    itemRecency,
    artistRecency,
    totalRecordedDraws: records.length,
  };
}

export function clearSeenHistory(deckKey?: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!deckKey) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(OPENING_DUEL_STORAGE_KEY);
      return;
    }
    const store = readStore();
    if (deckKey in store) {
      delete store[deckKey];
      writeStore(store);
    }
    const openingStore = readOpeningDuelStore();
    if (deckKey in openingStore) {
      delete openingStore[deckKey];
      writeOpeningDuelStore(openingStore);
    }
  } catch {
    // Ignore storage errors
  }
}
