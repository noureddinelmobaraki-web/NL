import type {
  BattleChampionshipRunSummary,
  BattleChampionshipSession,
  BattleUserStats,
} from '../types/battleTypes';

const LEGACY_V1_PREFIX = 'nl_music_battle_v1:';
const STATS_KEY = 'nl_mb_stats_v2';
const RUNS_KEY = 'nl_mb_runs_v2';
const COOLDOWNS_KEY = 'nl_mb_pair_cooldowns_v2';
const ACTIVE_SESSION_KEY = 'nl_mb_active_session_v2';

const MAX_LOCAL_RUNS = 20;
const PAIR_COOLDOWN_TTL_MS = 24 * 60 * 60 * 1000;
let legacyV1Purged = false;

function purgeLegacyV1Storage(storage: Storage): void {
  if (legacyV1Purged) return;
  legacyV1Purged = true;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(LEGACY_V1_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage purge errors
  }
}

export function createDefaultBattleStats(): BattleUserStats {
  return {
    battleXp: 0,
    rankTier: 'Rookie',
    totalDuels: 0,
    championshipsCompleted: 0,
    scoutPredictions: 0,
    scoutHits: 0,
    upsetHits: 0,
    currentStreak: 0,
    bestStreak: 0,
    favoriteCountry: 'ALL',
    favoriteGenre: 'all',
    crownedChampion: null,
    dailyDuelsCount: 0,
    lastActiveDate: new Date().toISOString().slice(0, 10),
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      purgeLegacyV1Storage(window.localStorage);
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      purgeLegacyV1Storage(globalThis.localStorage);
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readJson<T>(key: string): T | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

export function loadLocalBattleStats(): BattleUserStats {
  const parsed = readJson<Partial<BattleUserStats>>(STATS_KEY);
  if (!parsed || typeof parsed !== 'object') {
    return createDefaultBattleStats();
  }
  return {
    ...createDefaultBattleStats(),
    ...parsed,
  };
}

export function saveLocalBattleStats(stats: BattleUserStats): void {
  writeJson(STATS_KEY, stats);
}

export function loadLocalBattleRuns(): BattleChampionshipRunSummary[] {
  const parsed = readJson<unknown>(RUNS_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed.slice(0, MAX_LOCAL_RUNS) as BattleChampionshipRunSummary[];
}

export function appendLocalBattleRun(
  run: BattleChampionshipRunSummary,
): BattleChampionshipRunSummary[] {
  const existing = loadLocalBattleRuns().filter((item) => item.id !== run.id);
  const next = [run, ...existing].slice(0, MAX_LOCAL_RUNS);
  writeJson(RUNS_KEY, next);
  return next;
}

interface StoredCooldownMap {
  [pairKey: string]: number;
}

function pruneCooldownMap(
  map: StoredCooldownMap,
  nowMs: number,
): StoredCooldownMap {
  const cutoff = nowMs - PAIR_COOLDOWN_TTL_MS;
  const pruned: StoredCooldownMap = {};
  for (const [key, ts] of Object.entries(map)) {
    if (typeof ts === 'number' && Number.isFinite(ts) && ts > cutoff) {
      pruned[key] = ts;
    }
  }
  return pruned;
}

export function loadRecentPairCooldowns(nowMs = Date.now()): string[] {
  const parsed = readJson<StoredCooldownMap>(COOLDOWNS_KEY);
  if (!parsed || typeof parsed !== 'object') return [];
  const pruned = pruneCooldownMap(parsed, nowMs);
  writeJson(COOLDOWNS_KEY, pruned);
  return Object.keys(pruned);
}

export function recordPairCooldown(
  pairKey: string,
  nowMs = Date.now(),
): string[] {
  const parsed = readJson<StoredCooldownMap>(COOLDOWNS_KEY);
  const base = parsed && typeof parsed === 'object' ? pruneCooldownMap(parsed, nowMs) : {};
  base[pairKey] = nowMs;
  writeJson(COOLDOWNS_KEY, base);
  return Object.keys(base);
}

export function loadActiveBattleSession(): BattleChampionshipSession | null {
  const parsed = readJson<BattleChampionshipSession>(ACTIVE_SESSION_KEY);
  if (!parsed || typeof parsed !== 'object' || !parsed.sessionId) {
    return null;
  }
  return parsed;
}

export function saveActiveBattleSession(
  session: BattleChampionshipSession,
): void {
  writeJson(ACTIVE_SESSION_KEY, session);
}

export function clearActiveBattleSession(): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // Ignore restricted storage errors
  }
}
