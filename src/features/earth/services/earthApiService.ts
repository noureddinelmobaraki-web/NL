/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Client API service for NL Earth («عين الإله»).
 * Routes live telemetry through Cloudflare Worker `/earth/*` edge cache first,
 * with clean fallbacks to verified December 2026 free public endpoints.
 */

import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import type {
  EarthAiCommandPayload,
  EarthChokepoint,
  EarthConfig,
  EarthDisasterPoint,
  EarthEarthquakePoint,
  EarthLaunchPoint,
  EarthOmmSatellite,
  EarthPlaceResult,
  EarthWebcamPoint,
  SpaceWeatherInfo,
  WeatherRadarInfo,
} from '../types/earth.types';

export const STATIC_CHOKEPOINTS: readonly EarthChokepoint[] = [
  {
    id: 'gibraltar',
    name: 'مضيق جبل طارق',
    nameEn: 'Strait of Gibraltar',
    lat: 35.9667,
    lon: -5.5833,
    region: 'المغرب / إسبانيا',
    dailyVessels: '~300 سفينة يومياً',
    significance: 'الشريان البحري الرابط بين المحيط الأطلسي والبحر الأبيض المتوسط',
  },
  {
    id: 'suez',
    name: 'قناة السويس',
    nameEn: 'Suez Canal',
    lat: 30.5852,
    lon: 32.2654,
    region: 'مصر',
    dailyVessels: '~12% من التجارة العالمية',
    significance: 'الممر الأقصر بين أوروبا وآسيا عبر البحر الأحمر والمتوسط',
  },
  {
    id: 'hormuz',
    name: 'مضيق هرمز',
    nameEn: 'Strait of Hormuz',
    lat: 26.5667,
    lon: 56.25,
    region: 'الخليج العربي / عُمان',
    dailyVessels: '~21% من نفط العالم البحري',
    significance: 'أهم معبر استراتيجي لطاقة العالم والغاز الطبيعي المسال',
  },
  {
    id: 'bab-el-mandeb',
    name: 'مضيق باب المندب',
    nameEn: 'Bab el-Mandeb',
    lat: 12.5833,
    lon: 43.3333,
    region: 'البحر الأحمر / خليج عدن',
    dailyVessels: '~4.8 مليون برميل/يوم',
    significance: 'البوابة الجنوبية للبحر الأحمر نحو المحيط الهندي',
  },
  {
    id: 'malacca',
    name: 'مضيق ملقا',
    nameEn: 'Strait of Malacca',
    lat: 2.5,
    lon: 101.2,
    region: 'ماليزيا / سنغافورة / إندونيسيا',
    dailyVessels: '~90,000 سفينة سنوياً',
    significance: 'الممر الملاحي الأكثر ازدحاماً بين المحيط الهندي وبحر الصين الجنوبي',
  },
  {
    id: 'panama',
    name: 'قناة بنما',
    nameEn: 'Panama Canal',
    lat: 9.08,
    lon: -79.68,
    region: 'بنما',
    dailyVessels: '~14,000 سفينة سنوياً',
    significance: 'الرابط الحيوي بين المحيط الأطلسي والمحيط الهادئ',
  },
  {
    id: 'bosporus',
    name: 'مضيق البوسفور',
    nameEn: 'Bosporus Strait',
    lat: 41.1194,
    lon: 29.0753,
    region: 'تركيا (إسطنبول)',
    dailyVessels: '~42,000 سفينة سنوياً',
    significance: 'المنفذ البحري الوحيد للبحر الأسود نحو بحر مرمرة والمتوسط',
  },
  {
    id: 'dover',
    name: 'مضيق دوفر',
    nameEn: 'Strait of Dover',
    lat: 51.0333,
    lon: 1.4833,
    region: 'المملكة المتحدة / فرنسا',
    dailyVessels: '~400 سفينة تجارية يومياً',
    significance: 'أضيق نقطة في القنال الإنجليزي وممر رئيسي لشمال أوروبا',
  },
  {
    id: 'taiwan-strait',
    name: 'مضيق تايوان',
    nameEn: 'Taiwan Strait',
    lat: 24.15,
    lon: 119.55,
    region: 'شرق آسيا',
    dailyVessels: '~48% من أسطول الحاويات العالمي',
    significance: 'شريان سلاسل إمداد أشباه الموصلات والتجارة الآسيوية',
  },
  {
    id: 'danish-straits',
    name: 'المضائق الدنماركية',
    nameEn: 'Danish Straits',
    lat: 55.65,
    lon: 12.75,
    region: 'الدنمارك / السويد',
    dailyVessels: '~55,000 سفينة سنوياً',
    significance: 'الممر البحري الرئيسي الرابط بين بحر البلطيق وبحر الشمال',
  },
];

export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 8000,
  signal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchEarthConfig(signal?: AbortSignal): Promise<EarthConfig> {
  try {
    const data = await fetchJsonWithTimeout<EarthConfig>(
      `${WORKER_STUDIO_BASE}/earth/config`,
      6000,
      signal,
    );
    return {
      ok: Boolean(data?.ok),
      hasCesiumIon: Boolean(data?.hasCesiumIon),
      cesiumIonToken: typeof data?.cesiumIonToken === 'string' ? data.cesiumIonToken : null,
      hasWindyWebcams: Boolean(data?.hasWindyWebcams),
    };
  } catch {
    return {
      ok: false,
      hasCesiumIon: false,
      cesiumIonToken: null,
      hasWindyWebcams: false,
    };
  }
}

export async function fetchEarthquakes(signal?: AbortSignal): Promise<EarthEarthquakePoint[]> {
  let raw: { features?: Array<Record<string, unknown>> } | null = null;
  try {
    raw = await fetchJsonWithTimeout(`${WORKER_STUDIO_BASE}/earth/earthquakes`, 7500, signal);
  } catch {
    raw = await fetchJsonWithTimeout(
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
      7500,
      signal,
    );
  }
  const features = Array.isArray(raw?.features) ? raw.features : [];
  const out: EarthEarthquakePoint[] = [];
  for (const f of features) {
    const geom = f?.geometry as { coordinates?: number[] } | undefined;
    const props = f?.properties as Record<string, unknown> | undefined;
    const coords = geom?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    const depthKm = Number(coords[2] ?? 0);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    out.push({
      id: String(f.id || `eq-${out.length}`),
      title: String(props?.title || 'Earthquake'),
      place: String(props?.place || 'Unknown region'),
      mag: Number(props?.mag ?? 0),
      depthKm: Number.isFinite(depthKm) ? Number(depthKm.toFixed(1)) : 0,
      timeMs: Number(props?.time ?? Date.now()),
      lat,
      lon,
      tsunami: Number(props?.tsunami ?? 0) > 0,
      url: typeof props?.url === 'string' && isSafeHttpUrl(props.url) ? props.url : '',
    });
  }
  return out;
}

export async function fetchDisastersAndVolcanoes(
  signal?: AbortSignal,
): Promise<EarthDisasterPoint[]> {
  try {
    const raw = await fetchJsonWithTimeout<{ features?: Array<Record<string, unknown>> }>(
      `${WORKER_STUDIO_BASE}/earth/events`,
      9000,
      signal,
    );
    const features = Array.isArray(raw?.features) ? raw.features : [];
    return features
      .map((f, idx): EarthDisasterPoint | null => {
        const coords = (f?.geometry as { coordinates?: number[] } | undefined)?.coordinates;
        const props = (f?.properties || {}) as Record<string, unknown>;
        if (!Array.isArray(coords) || coords.length < 2) return null;
        const lon = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
        return {
          id: String(props.id || `ev-${idx}`),
          title: String(props.title || 'Natural Event'),
          category: String(props.category || 'Natural Event'),
          categoryId: String(props.categoryId || 'other'),
          alertLevel: typeof props.alertLevel === 'string' ? props.alertLevel : undefined,
          colorCode: typeof props.colorCode === 'string' ? props.colorCode : undefined,
          date: String(props.date || ''),
          source: String(props.source || 'NASA EONET'),
          link: typeof props.link === 'string' && isSafeHttpUrl(props.link) ? props.link : '',
          lat,
          lon,
        };
      })
      .filter((x): x is EarthDisasterPoint => x !== null);
  } catch {
    // Direct NASA EONET fallback
    const raw = await fetchJsonWithTimeout<{ features?: Array<Record<string, unknown>> }>(
      'https://eonet.gsfc.nasa.gov/api/v3/events/geojson?status=open',
      8500,
      signal,
    );
    const features = Array.isArray(raw?.features) ? raw.features : [];
    const out: EarthDisasterPoint[] = [];
    for (const f of features.slice(0, 150)) {
      const geom = f?.geometry as { type?: string; coordinates?: unknown } | undefined;
      const props = (f?.properties || {}) as Record<string, unknown>;
      const coords =
        geom?.type === 'Point' && Array.isArray(geom.coordinates)
          ? (geom.coordinates as number[])
          : null;
      if (!coords || coords.length < 2) continue;
      const cats = Array.isArray(props.categories)
        ? (props.categories as Array<{ id?: string; title?: string }>)
        : [];
      out.push({
        id: String(f.id || `eonet-${out.length}`),
        title: String(props.title || 'Natural Event'),
        category: String(cats[0]?.title || 'Natural Event'),
        categoryId: String(cats[0]?.id || 'other'),
        date: String(props.date || ''),
        source: 'NASA EONET',
        link: typeof props.link === 'string' && isSafeHttpUrl(props.link) ? props.link : '',
        lat: Number(coords[1]),
        lon: Number(coords[0]),
      });
    }
    return out;
  }
}

export async function fetchCablesAndChokepoints(signal?: AbortSignal): Promise<{
  cables: GeoJSON.FeatureCollection;
  chokepoints: EarthChokepoint[];
}> {
  try {
    const raw = await fetchJsonWithTimeout<{
      cables?: GeoJSON.FeatureCollection;
      chokepoints?: EarthChokepoint[];
    }>(`${WORKER_STUDIO_BASE}/earth/cables`, 10000, signal);
    return {
      cables:
        raw?.cables && Array.isArray(raw.cables.features)
          ? raw.cables
          : { type: 'FeatureCollection', features: [] },
      chokepoints:
        Array.isArray(raw?.chokepoints) && raw.chokepoints.length > 0
          ? raw.chokepoints
          : [...STATIC_CHOKEPOINTS],
    };
  } catch {
    return {
      cables: { type: 'FeatureCollection', features: [] },
      chokepoints: [...STATIC_CHOKEPOINTS],
    };
  }
}

export async function fetchWeatherRadarAndSpaceWeather(signal?: AbortSignal): Promise<{
  radar: WeatherRadarInfo | null;
  spaceWeather: SpaceWeatherInfo | null;
}> {
  try {
    const raw = await fetchJsonWithTimeout<{
      radar?: WeatherRadarInfo | null;
      spaceWeather?: SpaceWeatherInfo | null;
    }>(`${WORKER_STUDIO_BASE}/earth/weather-radar`, 8000, signal);
    return {
      radar: raw?.radar ?? null,
      spaceWeather: raw?.spaceWeather ?? null,
    };
  } catch {
    // Direct fallback to RainViewer + NOAA SWPC
    const [rainRes, kpRes] = await Promise.allSettled([
      fetchJsonWithTimeout<{
        host?: string;
        radar?: { past?: Array<{ time?: number; path?: string }> };
      }>('https://api.rainviewer.com/public/weather-maps.json', 7000, signal),
      fetchJsonWithTimeout<Array<{ time_tag?: string; kp_index?: number; estimated_kp?: number }>>(
        'https://services.swpc.noaa.gov/json/planetary_k_index_1m.json',
        7000,
        signal,
      ),
    ]);
    let radar: WeatherRadarInfo | null = null;
    if (rainRes.status === 'fulfilled' && rainRes.value?.radar?.past?.length) {
      const host = String(rainRes.value.host || 'https://tilecache.rainviewer.com').replace(
        /\/+$/,
        '',
      );
      const latest = rainRes.value.radar.past[rainRes.value.radar.past.length - 1];
      if (latest?.path) {
        radar = {
          host,
          time: Number(latest.time) || 0,
          path: latest.path,
          colorScheme: 2,
          maxzoom: 7,
          tileUrlTemplate: `${host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`,
        };
      }
    }
    let spaceWeather: SpaceWeatherInfo | null = null;
    if (kpRes.status === 'fulfilled' && Array.isArray(kpRes.value) && kpRes.value.length > 0) {
      const last = kpRes.value[kpRes.value.length - 1];
      const kp = Number(last?.kp_index ?? last?.estimated_kp ?? 0);
      spaceWeather = {
        timeTag: String(last?.time_tag || ''),
        kpIndex: Number.isFinite(kp) ? Number(kp.toFixed(2)) : 0,
        scale:
          kp >= 9
            ? 'G5 Extreme'
            : kp >= 8
              ? 'G4 Severe'
              : kp >= 7
                ? 'G3 Strong'
                : kp >= 6
                  ? 'G2 Moderate'
                  : kp >= 5
                    ? 'G1 Minor Storm'
                    : 'Quiet',
      };
    }
    return { radar, spaceWeather };
  }
}

export async function fetchUpcomingLaunches(signal?: AbortSignal): Promise<EarthLaunchPoint[]> {
  try {
    const raw = await fetchJsonWithTimeout<{ launches?: EarthLaunchPoint[] }>(
      `${WORKER_STUDIO_BASE}/earth/launches`,
      8500,
      signal,
    );
    if (Array.isArray(raw?.launches)) return raw.launches;
  } catch {
    // Direct Launch Library v2.3.0 fallback
    try {
      const direct = await fetchJsonWithTimeout<{ results?: Array<Record<string, unknown>> }>(
        'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=12',
        8500,
        signal,
      );
      const results = Array.isArray(direct?.results) ? direct.results : [];
      return results
        .map((l): EarthLaunchPoint | null => {
          const pad = l.pad as
            | { latitude?: number; longitude?: number; name?: string; location?: { name?: string } }
            | undefined;
          const lat = Number(pad?.latitude);
          const lon = Number(pad?.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
          const img = l.image as { image_url?: string } | string | undefined;
          return {
            id: String(l.id || ''),
            name: String(l.name || 'Upcoming Launch'),
            net: String(l.net || ''),
            status: String((l.status as { name?: string } | undefined)?.name || 'TBD'),
            provider: String(
              (l.launch_service_provider as { name?: string } | undefined)?.name || '',
            ),
            rocket: String(
              (l.rocket as { configuration?: { full_name?: string } } | undefined)?.configuration
                ?.full_name || '',
            ),
            mission: String((l.mission as { name?: string } | undefined)?.name || ''),
            missionDesc: String(
              (l.mission as { description?: string } | undefined)?.description || '',
            ).slice(0, 260),
            padName: String(pad?.name || ''),
            locationName: String(pad?.location?.name || ''),
            image: typeof img === 'string' ? img : String(img?.image_url || ''),
            lat,
            lon,
          };
        })
        .filter((x): x is EarthLaunchPoint => x !== null);
    } catch {
      return [];
    }
  }
  return [];
}

export async function fetchSatelliteOmmCatalog(
  group: 'stations' | 'active',
  signal?: AbortSignal,
): Promise<EarthOmmSatellite[]> {
  try {
    const raw = await fetchJsonWithTimeout<{ satellites?: EarthOmmSatellite[] }>(
      `${WORKER_STUDIO_BASE}/earth/satellites?group=${encodeURIComponent(group)}`,
      9500,
      signal,
    );
    if (Array.isArray(raw?.satellites) && raw.satellites.length > 0) {
      return raw.satellites;
    }
  } catch {
    // Fallback directly to CelesTrak OMM JSON
  }
  try {
    const direct = await fetchJsonWithTimeout<EarthOmmSatellite[]>(
      `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=JSON`,
      9500,
      signal,
    );
    return Array.isArray(direct) ? direct.slice(0, group === 'active' ? 180 : 100) : [];
  } catch {
    return [];
  }
}

export interface EarthWaybackRelease {
  releaseNum: number;
  date: string;
  title: string;
}

export async function fetchWaybackConfig(signal?: AbortSignal): Promise<EarthWaybackRelease[]> {
  try {
    const raw = await fetchJsonWithTimeout<{ releases?: EarthWaybackRelease[] }>(
      `${WORKER_STUDIO_BASE}/earth/wayback-config`,
      10000,
      signal,
    );
    if (Array.isArray(raw?.releases) && raw.releases.length > 0) {
      return raw.releases;
    }
  } catch {
    // Fallback to Esri Wayback official public config JSON directly
  }
  try {
    const direct = await fetchJsonWithTimeout<Record<string, { itemTitle?: string }>>(
      'https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json',
      10000,
      signal,
    );
    const out: EarthWaybackRelease[] = [];
    if (direct && typeof direct === 'object') {
      for (const [k, entry] of Object.entries(direct)) {
        const releaseNum = Number(k);
        if (!Number.isFinite(releaseNum) || !entry) continue;
        const title = String(entry.itemTitle || `Wayback ${k}`);
        const m = title.match(/(\d{4}-\d{2}-\d{2})/);
        if (!m) continue;
        out.push({ releaseNum, date: m[1], title });
      }
    }
    out.sort((a, b) => a.date.localeCompare(b.date) || a.releaseNum - b.releaseNum);
    return out;
  } catch {
    return [];
  }
}

export async function fetchPublicWebcams(
  lat: number,
  lon: number,
  radius = 120,
  signal?: AbortSignal,
): Promise<EarthWebcamPoint[]> {
  try {
    const raw = await fetchJsonWithTimeout<{ webcams?: EarthWebcamPoint[] }>(
      `${WORKER_STUDIO_BASE}/earth/webcams?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&radius=${Math.round(radius)}`,
      14000,
      signal,
    );
    return Array.isArray(raw?.webcams) ? raw.webcams : [];
  } catch {
    return [];
  }
}

export async function searchEarthPlaces(
  query: string,
  signal?: AbortSignal,
): Promise<EarthPlaceResult[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const encoded = encodeURIComponent(clean);
  const items = await fetchJsonWithTimeout<
    Array<{
      place_id?: number;
      name?: string;
      display_name?: string;
      lat?: string;
      lon?: string;
      type?: string;
    }>
  >(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=ar,en&q=${encoded}`,
    7500,
    signal,
  );
  if (!Array.isArray(items)) return [];
  return items
    .map((item, idx): EarthPlaceResult | null => {
      const lat = Number(item.lat);
      const lon = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      return {
        id: `place-${String(item.place_id || idx)}`,
        name: String(item.name || item.display_name?.split(',')[0] || clean),
        displayName: String(item.display_name || clean),
        lat,
        lon,
        category: item.type,
      };
    })
    .filter((x): x is EarthPlaceResult => x !== null);
}

export async function enrichPlaceWithWikipedia(
  place: EarthPlaceResult,
  signal?: AbortSignal,
): Promise<EarthPlaceResult> {
  const tryWikiLang = async (lang: 'ar' | 'en') => {
    const geoUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${place.lat.toFixed(4)}|${place.lon.toFixed(4)}&gsradius=10000&gslimit=1&format=json&origin=*`;
    const geo = await fetchJsonWithTimeout<{
      query?: { geosearch?: Array<{ pageid?: number; title?: string }> };
    }>(geoUrl, 5500, signal);
    const title = geo?.query?.geosearch?.[0]?.title;
    if (!title) return null;
    const summaryUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const sum = await fetchJsonWithTimeout<{
      extract?: string;
      thumbnail?: { source?: string };
      content_urls?: { desktop?: { page?: string } };
    }>(summaryUrl, 5500, signal);
    if (!sum?.extract) return null;
    return {
      summary: sum.extract,
      thumbnail:
        sum.thumbnail?.source && isSafeHttpUrl(sum.thumbnail.source)
          ? sum.thumbnail.source
          : undefined,
      wikiUrl:
        sum.content_urls?.desktop?.page && isSafeHttpUrl(sum.content_urls.desktop.page)
          ? sum.content_urls.desktop.page
          : undefined,
    };
  };

  try {
    const ar = await tryWikiLang('ar');
    if (ar) return { ...place, ...ar };
  } catch {
    // Fallback to English Wikipedia
  }
  try {
    const en = await tryWikiLang('en');
    if (en) return { ...place, ...en };
  } catch {
    // Return basic place card without Wikipedia summary
  }
  return place;
}

export async function sendEarthAiCommand(
  prompt: string,
  currentView?: { lat: number; lon: number; zoom: number },
  signal?: AbortSignal,
): Promise<{ command: EarthAiCommandPayload; provider?: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 14000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(`${WORKER_STUDIO_BASE}/earth/ai-command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ prompt: prompt.trim(), currentView }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      command?: EarthAiCommandPayload;
      provider?: string;
      message?: string;
      error?: string;
    } | null;

    if (!res.ok || !data?.ok || !data.command) {
      throw new Error(data?.message || data?.error || `HTTP ${res.status}`);
    }
    return { command: data.command, provider: data.provider };
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

