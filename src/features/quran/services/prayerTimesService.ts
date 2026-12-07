/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Prayer Times, Hijri Calendar & Qibla Direction Service (`/quran`)
 * - Zero-key AlAdhan API (`timingsByCity`, `timings`, `qibla/{lat}/{lng}`)
 * - Default: Casablanca, Morocco (Method 21 — Morocco Habous)
 * - Dual persistence: localStorage + silent Universal Vault sync for signed-in users
 */

import {
  fetchUniversalHistory,
  recordUniversalVaultItem,
} from '../../universalVault/universalVaultClient';
import type { QuranVaultUser } from './quranProgressVault';

export type PrayerKey = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export interface PrayerCityPreset {
  id: string;
  city: string;
  country: string;
  labelAr: string;
  method: number;
}

export const PRAYER_CITY_PRESETS: PrayerCityPreset[] = [
  { id: 'casablanca', city: 'Casablanca', country: 'Morocco', labelAr: 'الدار البيضاء · المغرب', method: 21 },
  { id: 'rabat', city: 'Rabat', country: 'Morocco', labelAr: 'الرباط · المغرب', method: 21 },
  { id: 'marrakech', city: 'Marrakech', country: 'Morocco', labelAr: 'مراكش · المغرب', method: 21 },
  { id: 'fes', city: 'Fes', country: 'Morocco', labelAr: 'فاس · المغرب', method: 21 },
  { id: 'tangier', city: 'Tangier', country: 'Morocco', labelAr: 'طنجة · المغرب', method: 21 },
  { id: 'agadir', city: 'Agadir', country: 'Morocco', labelAr: 'أكادير · المغرب', method: 21 },
  { id: 'riyadh', city: 'Riyadh', country: 'Saudi Arabia', labelAr: 'الرياض · السعودية', method: 4 },
  { id: 'cairo', city: 'Cairo', country: 'Egypt', labelAr: 'القاهرة · مصر', method: 5 },
  { id: 'dubai', city: 'Dubai', country: 'UAE', labelAr: 'دبي · الإمارات', method: 16 },
  { id: 'paris', city: 'Paris', country: 'France', labelAr: 'باريس · فرنسا', method: 12 },
  { id: 'london', city: 'London', country: 'UK', labelAr: 'لندن · بريطانيا', method: 3 },
];

export interface QuranPrayerPrefs {
  mode: 'city' | 'coords';
  city: string;
  country: string;
  labelAr: string;
  method: number;
  latitude?: number;
  longitude?: number;
  updatedAt: number;
}

export const DEFAULT_QURAN_PRAYER_PREFS: QuranPrayerPrefs = {
  mode: 'city',
  city: 'Casablanca',
  country: 'Morocco',
  labelAr: 'الدار البيضاء · المغرب',
  method: 21,
  updatedAt: 0,
};

export interface PrayerTimesBundle {
  timings: Record<PrayerKey, string>;
  hijriDateAr: string;
  hijriWeekdayAr: string;
  gregorianDate: string;
  timezone: string;
  latitude: number;
  longitude: number;
  qiblaDegrees: number;
  methodName: string;
  fetchedAt: number;
}

export interface NextPrayerInfo {
  key: PrayerKey;
  labelAr: string;
  timeStr: string;
  remainingSeconds: number;
  formattedCountdown: string;
}

export const PRAYER_LABELS_AR: Record<PrayerKey, string> = {
  Fajr: 'الفجر',
  Sunrise: 'الشروق',
  Dhuhr: 'الظهر',
  Asr: 'العصر',
  Maghrib: 'المغرب',
  Isha: 'العشاء',
};

export const ORDERED_PRAYER_KEYS: PrayerKey[] = [
  'Fajr',
  'Sunrise',
  'Dhuhr',
  'Asr',
  'Maghrib',
  'Isha',
];

const PREFS_STORAGE_KEY = 'nl:quran:prayer-prefs:v1';
const BUNDLE_CACHE_PREFIX = 'nl:quran:prayer-bundle:v1:';
const BUNDLE_CACHE_TTL_MS = 2 * 60 * 60 * 1000;

export function inferMethodForCountry(country: string): number {
  const c = country.trim().toLowerCase();
  if (c === 'morocco' || c === 'maroc' || c === 'المغرب') return 21;
  if (c.includes('saudi') || c === 'ksa' || c === 'السعودية') return 4;
  if (c.includes('egypt') || c === 'مصر') return 5;
  if (c === 'uae' || c.includes('emirates') || c === 'الإمارات') return 16;
  if (c.includes('france') || c === 'فرنسا') return 12;
  return 3; // Muslim World League
}

export function loadPrayerPrefs(): QuranPrayerPrefs {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_QURAN_PRAYER_PREFS };
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_QURAN_PRAYER_PREFS };
    const parsed = JSON.parse(raw) as Partial<QuranPrayerPrefs>;
    return {
      mode: parsed.mode === 'coords' ? 'coords' : 'city',
      city: typeof parsed.city === 'string' && parsed.city.trim() ? parsed.city.trim() : 'Casablanca',
      country:
        typeof parsed.country === 'string' && parsed.country.trim()
          ? parsed.country.trim()
          : 'Morocco',
      labelAr:
        typeof parsed.labelAr === 'string' && parsed.labelAr.trim()
          ? parsed.labelAr.trim()
          : 'الدار البيضاء · المغرب',
      method: typeof parsed.method === 'number' && parsed.method >= 0 ? parsed.method : 21,
      latitude: typeof parsed.latitude === 'number' ? parsed.latitude : undefined,
      longitude: typeof parsed.longitude === 'number' ? parsed.longitude : undefined,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return { ...DEFAULT_QURAN_PRAYER_PREFS };
  }
}

export function savePrayerPrefs(prefs: QuranPrayerPrefs): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export async function syncPrayerPrefsToVault(
  prefs: QuranPrayerPrefs,
  user?: QuranVaultUser | null,
): Promise<void> {
  if (!user?.id) return;
  await recordUniversalVaultItem({
    user,
    id: 'quran-prayer-prefs',
    category: 'profiles',
    tool: 'quran',
    title: `إعدادات مواقيت الصلاة — ${prefs.labelAr}`,
    summary:
      prefs.mode === 'coords' && prefs.latitude !== undefined && prefs.longitude !== undefined
        ? `${prefs.latitude.toFixed(2)}, ${prefs.longitude.toFixed(2)}`
        : `${prefs.city}, ${prefs.country}`,
    payload: {
      kind: 'quran_prayer_prefs',
      fileName: 'quran-prefs.json',
      prefs,
    },
  });
}

export async function fetchPrayerPrefsFromVault(
  user?: QuranVaultUser | null,
  signal?: AbortSignal,
): Promise<QuranPrayerPrefs | null> {
  if (!user?.id) return null;
  try {
    const items = await fetchUniversalHistory({
      user,
      category: 'profiles',
      tool: 'quran',
      limit: 5,
      signal,
    });
    const match = items.find(
      (item) =>
        item.id === 'quran-prayer-prefs' ||
        item.payload?.kind === 'quran_prayer_prefs',
    );
    const rawPrefs = match?.payload?.prefs as Partial<QuranPrayerPrefs> | undefined;
    if (!rawPrefs || typeof rawPrefs !== 'object') return null;
    if (!rawPrefs.city && typeof rawPrefs.latitude !== 'number') return null;
    return {
      mode: rawPrefs.mode === 'coords' ? 'coords' : 'city',
      city: String(rawPrefs.city || 'Casablanca'),
      country: String(rawPrefs.country || 'Morocco'),
      labelAr: String(rawPrefs.labelAr || rawPrefs.city || 'الدار البيضاء · المغرب'),
      method: typeof rawPrefs.method === 'number' ? rawPrefs.method : 21,
      latitude: typeof rawPrefs.latitude === 'number' ? rawPrefs.latitude : undefined,
      longitude: typeof rawPrefs.longitude === 'number' ? rawPrefs.longitude : undefined,
      updatedAt: typeof rawPrefs.updatedAt === 'number' ? rawPrefs.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function cleanTimeStr(raw: unknown): string {
  const s = String(raw || '').trim();
  const match = /(\d{1,2}):(\d{2})/.exec(s);
  if (!match) return '00:00';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function computeQiblaFallbackDegrees(lat: number, lng: number): number {
  const kaabaLat = (21.422487 * Math.PI) / 180;
  const kaabaLng = (39.826206 * Math.PI) / 180;
  const userLat = (lat * Math.PI) / 180;
  const userLng = (lng * Math.PI) / 180;
  const dLng = kaabaLng - userLng;
  const y = Math.sin(dLng);
  const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLng);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

function buildBundleCacheKey(prefs: QuranPrayerPrefs): string {
  const day = new Date().toISOString().slice(0, 10);
  if (prefs.mode === 'coords' && prefs.latitude !== undefined && prefs.longitude !== undefined) {
    return `${BUNDLE_CACHE_PREFIX}${day}:coords:${prefs.latitude.toFixed(2)},${prefs.longitude.toFixed(2)}:${prefs.method}`;
  }
  return `${BUNDLE_CACHE_PREFIX}${day}:city:${prefs.city.toLowerCase()}:${prefs.country.toLowerCase()}:${prefs.method}`;
}

export async function fetchPrayerTimesAndQibla(
  prefs: QuranPrayerPrefs,
  signal?: AbortSignal,
): Promise<PrayerTimesBundle> {
  const cacheKey = buildBundleCacheKey(prefs);
  try {
    if (typeof localStorage !== 'undefined') {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as PrayerTimesBundle;
        if (cached && Date.now() - cached.fetchedAt < BUNDLE_CACHE_TTL_MS) {
          return cached;
        }
      }
    }
  } catch {
    // Ignore cache read failures
  }

  let timingsUrl = '';
  if (prefs.mode === 'coords' && prefs.latitude !== undefined && prefs.longitude !== undefined) {
    const ts = Math.floor(Date.now() / 1000);
    timingsUrl = `https://api.aladhan.com/v1/timings/${ts}?latitude=${encodeURIComponent(
      String(prefs.latitude),
    )}&longitude=${encodeURIComponent(String(prefs.longitude))}&method=${encodeURIComponent(
      String(prefs.method),
    )}`;
  } else {
    timingsUrl = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(
      prefs.city,
    )}&country=${encodeURIComponent(prefs.country)}&method=${encodeURIComponent(
      String(prefs.method),
    )}`;
  }

  const res = await fetch(timingsUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) {
    throw new Error(`aladhan_http_${res.status}`);
  }
  const json = (await res.json()) as {
    code?: number;
    data?: {
      timings?: Record<string, string>;
      date?: {
        readable?: string;
        hijri?: {
          day?: string;
          year?: string;
          month?: { ar?: string; en?: string };
          weekday?: { ar?: string };
        };
        gregorian?: {
          date?: string;
          day?: string;
          month?: { en?: string };
          year?: string;
        };
      };
      meta?: {
        latitude?: number;
        longitude?: number;
        timezone?: string;
        method?: { name?: string };
      };
    };
  };

  const data = json?.data;
  if (!data?.timings) {
    throw new Error('aladhan_empty_timings');
  }

  const lat = Number(data.meta?.latitude ?? prefs.latitude ?? 33.5731);
  const lng = Number(data.meta?.longitude ?? prefs.longitude ?? -7.5898);

  let qiblaDegrees = computeQiblaFallbackDegrees(lat, lng);
  try {
    const qiblaRes = await fetch(
      `https://api.aladhan.com/v1/qibla/${encodeURIComponent(String(lat))}/${encodeURIComponent(
        String(lng),
      )}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      },
    );
    if (qiblaRes.ok) {
      const qiblaJson = (await qiblaRes.json()) as { data?: { direction?: number } };
      if (typeof qiblaJson?.data?.direction === 'number' && Number.isFinite(qiblaJson.data.direction)) {
        qiblaDegrees = qiblaJson.data.direction;
      }
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    // Mathematical great-circle fallback already computed cleanly
  }

  const hijri = data.date?.hijri;
  const hijriDateAr = hijri
    ? `${hijri.day || ''} ${hijri.month?.ar || hijri.month?.en || ''} ${hijri.year || ''} هـ`.trim()
    : '';
  const hijriWeekdayAr = hijri?.weekday?.ar || '';
  const gregorianDate = data.date?.readable || data.date?.gregorian?.date || '';

  const bundle: PrayerTimesBundle = {
    timings: {
      Fajr: cleanTimeStr(data.timings.Fajr),
      Sunrise: cleanTimeStr(data.timings.Sunrise),
      Dhuhr: cleanTimeStr(data.timings.Dhuhr),
      Asr: cleanTimeStr(data.timings.Asr),
      Maghrib: cleanTimeStr(data.timings.Maghrib),
      Isha: cleanTimeStr(data.timings.Isha),
    },
    hijriDateAr,
    hijriWeekdayAr,
    gregorianDate,
    timezone: String(data.meta?.timezone || ''),
    latitude: lat,
    longitude: lng,
    qiblaDegrees,
    methodName: String(data.meta?.method?.name || ''),
    fetchedAt: Date.now(),
  };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(cacheKey, JSON.stringify(bundle));
    }
  } catch {
    // Ignore storage quota issues cleanly
  }

  return bundle;
}

export function computeNextPrayer(
  timings: Record<PrayerKey, string>,
  now: Date = new Date(),
): NextPrayerInfo {
  const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  for (const key of ORDERED_PRAYER_KEYS) {
    const [hhStr, mmStr] = timings[key].split(':');
    const targetSeconds = Number(hhStr) * 3600 + Number(mmStr) * 60;
    if (targetSeconds > nowSeconds) {
      const remaining = targetSeconds - nowSeconds;
      return {
        key,
        labelAr: PRAYER_LABELS_AR[key],
        timeStr: timings[key],
        remainingSeconds: remaining,
        formattedCountdown: formatDurationHms(remaining),
      };
    }
  }

  // After Isha -> countdown to tomorrow's Fajr
  const [fHh, fMm] = timings.Fajr.split(':');
  const fajrSeconds = Number(fHh) * 3600 + Number(fMm) * 60;
  const remaining = Math.max(0, 86400 - nowSeconds + fajrSeconds);
  return {
    key: 'Fajr',
    labelAr: PRAYER_LABELS_AR.Fajr,
    timeStr: timings.Fajr,
    remainingSeconds: remaining,
    formattedCountdown: formatDurationHms(remaining),
  };
}

function formatDurationHms(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatCompassCardinalAr(degrees: number): string {
  const norm = ((degrees % 360) + 360) % 360;
  if (norm >= 337.5 || norm < 22.5) return 'شمال';
  if (norm < 67.5) return 'شمال شرق';
  if (norm < 112.5) return 'شرق';
  if (norm < 157.5) return 'جنوب شرق';
  if (norm < 202.5) return 'جنوب';
  if (norm < 247.5) return 'جنوب غرب';
  if (norm < 292.5) return 'غرب';
  return 'شمال غرب';
}
