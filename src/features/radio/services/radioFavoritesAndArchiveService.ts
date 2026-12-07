/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Radio Favorites & Hugging Face Archive Snapshot Persistence:
 * - Local instant snapshot in localStorage (favorite stations + last tuned station + recently played)
 * - Automatic background sync to Hugging Face Universal Vault (`profiles/{userId}/radio-favorites.json` / `tool: 'radio'`)
 * - Hydrates newer remote snapshot seamlessly across browsers/devices
 */

import {
  fetchUniversalHistory,
  recordUniversalVaultItem,
} from '../../universalVault/universalVaultClient';
import type { RadioStation } from '../types/radio.types';

const RADIO_FAV_STORAGE_KEY = 'nl_radio_favorites_v1';
const RADIO_LAST_STATION_KEY = 'nl_radio_last_station_v1';
const RADIO_RECENT_KEY = 'nl_radio_recent_v1';
const HF_RADIO_SNAPSHOT_ID = 'nl-radio-favorites-snapshot-v1';

export interface RadioVaultUser {
  id: string;
  email?: string | null;
}

interface RadioArchivePayload {
  version: number;
  updatedAt: number;
  favorites: RadioStation[];
  lastStation: RadioStation | null;
  recentStations: RadioStation[];
}

interface LocalRadioSnapshot {
  updatedAt: number;
  favorites: RadioStation[];
  lastStation: RadioStation | null;
  recentStations: RadioStation[];
}

const listeners = new Set<() => void>();
let hfSyncTimer: number | null = null;
let lastHfRestoreUserKey: string | null = null;

function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function notifyListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore
    }
  });
}

export function subscribeRadioArchive(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function loadLocalFavoriteStations(): RadioStation[] {
  const parsed = readJson<{ updatedAt?: number; items?: RadioStation[] } | RadioStation[]>(
    RADIO_FAV_STORAGE_KEY,
    [],
  );
  if (Array.isArray(parsed)) return parsed.filter((s) => Boolean(s?.stationuuid && s?.urlResolved));
  if (parsed && Array.isArray(parsed.items)) {
    return parsed.items.filter((s) => Boolean(s?.stationuuid && s?.urlResolved));
  }
  return [];
}

export function saveLocalFavoriteStations(items: RadioStation[], updatedAt = Date.now()): void {
  writeJson(RADIO_FAV_STORAGE_KEY, { updatedAt, items: items.slice(0, 80) });
  notifyListeners();
}

export function loadLastPlayedStation(): RadioStation | null {
  const raw = readJson<RadioStation | null>(RADIO_LAST_STATION_KEY, null);
  return raw && raw.stationuuid && raw.urlResolved ? raw : null;
}

export function saveLastPlayedStation(station: RadioStation): void {
  writeJson(RADIO_LAST_STATION_KEY, station);
  const recent = loadRecentStations().filter((s) => s.stationuuid !== station.stationuuid);
  writeJson(RADIO_RECENT_KEY, [station, ...recent].slice(0, 12));
  notifyListeners();
}

export function loadRecentStations(): RadioStation[] {
  const list = readJson<RadioStation[]>(RADIO_RECENT_KEY, []);
  return Array.isArray(list)
    ? list.filter((s) => Boolean(s?.stationuuid && s?.urlResolved)).slice(0, 12)
    : [];
}

function loadLocalSnapshot(): LocalRadioSnapshot {
  const parsed = readJson<{ updatedAt?: number; items?: RadioStation[] } | RadioStation[]>(
    RADIO_FAV_STORAGE_KEY,
    [],
  );
  const favorites = loadLocalFavoriteStations();
  const updatedAt = !Array.isArray(parsed) && typeof parsed?.updatedAt === 'number'
    ? parsed.updatedAt
    : 0;
  return {
    updatedAt,
    favorites,
    lastStation: loadLastPlayedStation(),
    recentStations: loadRecentStations(),
  };
}

export function toggleLocalFavoriteStation(
  station: RadioStation,
  user?: RadioVaultUser | null,
): boolean {
  const current = loadLocalFavoriteStations();
  const exists = current.some((s) => s.stationuuid === station.stationuuid);
  const next = exists
    ? current.filter((s) => s.stationuuid !== station.stationuuid)
    : [station, ...current.filter((s) => s.stationuuid !== station.stationuuid)];
  saveLocalFavoriteStations(next, Date.now());
  scheduleHfRadioSync(user, true);
  return !exists;
}

export function scheduleHfRadioSync(
  user?: RadioVaultUser | null,
  immediate = false,
): void {
  if (typeof window === 'undefined') return;
  if (hfSyncTimer !== null) {
    window.clearTimeout(hfSyncTimer);
    hfSyncTimer = null;
  }

  const run = () => {
    hfSyncTimer = null;
    const snap = loadLocalSnapshot();
    if (snap.favorites.length === 0 && !snap.lastStation) return;

    const payload: RadioArchivePayload = {
      version: 1,
      updatedAt: Date.now(),
      favorites: snap.favorites.slice(0, 60),
      lastStation: snap.lastStation,
      recentStations: snap.recentStations.slice(0, 12),
    };

    const headline = snap.lastStation?.name || snap.favorites[0]?.name || 'راديو العالم الحي';
    void recordUniversalVaultItem({
      user,
      id: HF_RADIO_SNAPSHOT_ID,
      category: 'tools',
      tool: 'radio',
      title: `محطات الراديو المفضلة (${snap.favorites.length} محطة)`,
      summary: `آخر بث: ${headline}`,
      fileName: 'radio-favorites.json',
      fileJson: payload,
      payload: {
        updatedAt: payload.updatedAt,
        favorites: payload.favorites.slice(0, 30),
        lastStation: payload.lastStation,
      },
      keepalive: true,
    });
  };

  hfSyncTimer = window.setTimeout(run, immediate ? 300 : 2000);
}

export async function syncRadioFavoritesFromHfArchive(
  user?: RadioVaultUser | null,
): Promise<RadioStation[]> {
  const uidKey = user?.id || 'guest';
  if (lastHfRestoreUserKey === uidKey) {
    return loadLocalFavoriteStations();
  }
  lastHfRestoreUserKey = uidKey;

  try {
    const records = await fetchUniversalHistory({
      user,
      category: 'tools',
      tool: 'radio',
      limit: 5,
    });
    const snapshotRecord =
      records.find((r) => r.id === HF_RADIO_SNAPSHOT_ID) || records[0];
    if (!snapshotRecord) return loadLocalFavoriteStations();

    const payloadObj = snapshotRecord.payload as Partial<RadioArchivePayload> | undefined;
    if (!payloadObj) return loadLocalFavoriteStations();

    const localFavs = loadLocalFavoriteStations();
    const mergedMap = new Map<string, RadioStation>();
    for (const st of localFavs) mergedMap.set(st.stationuuid, st);

    if (Array.isArray(payloadObj.favorites)) {
      for (const st of payloadObj.favorites) {
        if (st?.stationuuid && st?.urlResolved && !mergedMap.has(st.stationuuid)) {
          mergedMap.set(st.stationuuid, st);
        }
      }
    }

    const merged = Array.from(mergedMap.values()).slice(0, 80);
    if (merged.length > localFavs.length) {
      saveLocalFavoriteStations(merged, payloadObj.updatedAt || Date.now());
    }

    if (!loadLastPlayedStation() && payloadObj.lastStation?.stationuuid) {
      saveLastPlayedStation(payloadObj.lastStation);
    }

    return merged;
  } catch {
    return loadLocalFavoriteStations();
  }
}
