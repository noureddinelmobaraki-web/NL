/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Aviation live layer service (Phase 9):
 * - Zoom < 6: fetches `/earth/flights?mode=global` (up to 3,500 real global aircraft)
 * - Zoom >= 6: merges cached global snapshot with `/earth/flights?mode=point` for full local density
 * - Zoom-adaptive client-side spatial density + smooth Dead Reckoning interpolation
 * - Enriches clicked aircraft with ADSBDB details + Planespotters real aircraft photo
 */

import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import type { EarthAircraftEnrichment, EarthFlightRecord } from '../types/earth.types';
import { isSafeHttpUrl } from '../services/earthApiService';

const KNOTS_TO_KM_PER_SEC = 1.852 / 3600;
const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export const GLOBAL_FLIGHTS_ZOOM_THRESHOLD = 6;

let cachedGlobalFlights: { fetchedAt: number; aircraft: EarthFlightRecord[] } = {
  fetchedAt: 0,
  aircraft: [],
};

function parseFlightList(raw: unknown, nowMs: number): EarthFlightRecord[] {
  const list = Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : [];
  return list
    .filter((a) => typeof a?.lat === 'number' && typeof a?.lon === 'number')
    .map((a) => ({
      hex: String(a.hex || '').toLowerCase(),
      flight: String(a.flight || a.registration || a.hex || 'N/A').trim(),
      registration: String(a.registration || '').trim(),
      type: String(a.type || '').trim(),
      desc: String(a.desc || '').trim(),
      lat: Number(a.lat),
      lon: Number(a.lon),
      altBaro: Number(a.altBaro || 0),
      gs: Number(a.gs || 0),
      track: Number(a.track || 0),
      squawk: String(a.squawk || '').trim(),
      category: String(a.category || '').trim(),
      mil: Boolean(a.mil),
      updatedAtMs: nowMs,
    }));
}

async function fetchFlightsQuery(
  qs: URLSearchParams,
  signal?: AbortSignal,
  timeoutMs = 11000,
): Promise<EarthFlightRecord[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(`${WORKER_STUDIO_BASE}/earth/flights?${qs.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`flights_${res.status}`);
    const data = (await res.json()) as { aircraft?: Array<Record<string, unknown>> };
    return parseFlightList(data?.aircraft, Date.now());
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function fetchFlightsNearPoint(
  lat: number,
  lon: number,
  mode: 'all' | 'mil' = 'all',
  distNm = 250,
  signal?: AbortSignal,
  zoom = 6,
): Promise<EarthFlightRecord[]> {
  if (mode === 'mil') {
    const qs = new URLSearchParams({ mode: 'mil', zoom: Number(zoom).toFixed(1) });
    return fetchFlightsQuery(qs, signal, 10000);
  }

  if (zoom < GLOBAL_FLIGHTS_ZOOM_THRESHOLD) {
    const qs = new URLSearchParams({ mode: 'global' });
    const list = await fetchFlightsQuery(qs, signal, 12000);
    if (list.length > 0) {
      cachedGlobalFlights = { fetchedAt: Date.now(), aircraft: list };
    }
    return list.length > 0 ? list : cachedGlobalFlights.aircraft;
  }

  // Zoom >= 6: fetch local point density and merge with global snapshot so surrounding skies remain populated
  const pointQs = new URLSearchParams({
    mode: 'point',
    lat: lat.toFixed(4),
    lon: lon.toFixed(4),
    dist: String(Math.round(distNm)),
    zoom: Number(zoom).toFixed(1),
  });

  const needGlobalRefresh =
    cachedGlobalFlights.aircraft.length === 0 || Date.now() - cachedGlobalFlights.fetchedAt > 75_000;

  const [pointList, globalList] = await Promise.all([
    fetchFlightsQuery(pointQs, signal, 9500),
    needGlobalRefresh
      ? fetchFlightsQuery(new URLSearchParams({ mode: 'global' }), signal, 12000)
      : Promise.resolve(cachedGlobalFlights.aircraft),
  ]);

  if (needGlobalRefresh && globalList.length > 0) {
    cachedGlobalFlights = { fetchedAt: Date.now(), aircraft: globalList };
  }

  // Merge: local point records override global snapshot records on matching ICAO hex
  const merged = new Map<string, EarthFlightRecord>();
  for (const g of globalList) {
    const key = g.hex || `${g.lat.toFixed(3)},${g.lon.toFixed(3)}`;
    merged.set(key, g);
  }
  for (const p of pointList) {
    const key = p.hex || `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
    merged.set(key, p);
  }
  return Array.from(merged.values());
}

/**
 * Computes cos(angularDistance) between two geographic coordinates on the unit sphere.
 * Used for horizon culling and spherical curvature foreshortening.
 */
export function computeSphericalCosAngle(
  lat1Deg: number,
  lon1Deg: number,
  lat2Deg: number,
  lon2Deg: number,
): number {
  const lat1 = lat1Deg * DEG_TO_RAD;
  const lat2 = lat2Deg * DEG_TO_RAD;
  const dLon = (lon2Deg - lon1Deg) * DEG_TO_RAD;
  return Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(dLon);
}

/**
 * Phase 9 — Smart Zoom-Adaptive Client-Side Density for real aircraft:
 * - zoom < 4: spatial 3° x 3° grid (max 3 planes per cell -> ~450-700 real planes evenly surrounding Earth)
 * - 4 <= zoom < 7: up to ~1,400 real planes in the visible hemisphere
 * - zoom >= 7: 100% of ALL real planes in the visible area
 */
export function selectZoomAdaptiveFlights(
  flights: readonly EarthFlightRecord[],
  zoom: number,
  viewLat: number,
  viewLon: number,
): EarthFlightRecord[] {
  if (flights.length === 0) return [];
  if (zoom >= 7) {
    return flights as EarthFlightRecord[];
  }

  if (zoom < 4) {
    const cellCounts = new Map<string, number>();
    const out: EarthFlightRecord[] = [];
    for (let i = 0; i < flights.length; i += 1) {
      const f = flights[i];
      const cellKey = `${Math.floor(f.lat / 3)},${Math.floor(f.lon / 3)}`;
      const count = cellCounts.get(cellKey) || 0;
      if (count >= 3) continue;
      cellCounts.set(cellKey, count + 1);
      out.push(f);
      if (out.length >= 700) break;
    }
    return out;
  }

  // 4 <= zoom < 7: visible hemisphere up to ~1,400 real planes
  const out: EarthFlightRecord[] = [];
  for (let i = 0; i < flights.length; i += 1) {
    const f = flights[i];
    const cosAngle = computeSphericalCosAngle(viewLat, viewLon, f.lat, f.lon);
    if (cosAngle < -0.1) continue;
    out.push(f);
    if (out.length >= 1400) break;
  }
  return out;
}

/**
 * Pure client-side Dead Reckoning extrapolation for smooth 1-2s aircraft motion
 * between 20s ADS-B network refreshes.
 */
export function extrapolateFlightsDeadReckoning(
  flights: readonly EarthFlightRecord[],
  nowMs: number = Date.now(),
): EarthFlightRecord[] {
  return flights.map((f) => {
    const dtSec = Math.max(0, Math.min(25, (nowMs - f.updatedAtMs) / 1000));
    if (dtSec < 0.25 || f.gs < 20) return f;

    const distKm = f.gs * KNOTS_TO_KM_PER_SEC * dtSec;
    const angularDist = distKm / EARTH_RADIUS_KM;
    const bearingRad = f.track * DEG_TO_RAD;
    const lat1 = f.lat * DEG_TO_RAD;
    const lon1 = f.lon * DEG_TO_RAD;

    const sinLat2 =
      Math.sin(lat1) * Math.cos(angularDist) +
      Math.cos(lat1) * Math.sin(angularDist) * Math.cos(bearingRad);
    const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(bearingRad) * Math.sin(angularDist) * Math.cos(lat1),
        Math.cos(angularDist) - Math.sin(lat1) * Math.sin(lat2),
      );

    let nextLon = lon2 * RAD_TO_DEG;
    if (nextLon > 180) nextLon -= 360;
    if (nextLon < -180) nextLon += 360;

    return {
      ...f,
      lat: Number((lat2 * RAD_TO_DEG).toFixed(5)),
      lon: Number(nextLon.toFixed(5)),
    };
  });
}

const enrichmentCache = new Map<string, EarthAircraftEnrichment>();

/**
 * Fetches rich aircraft metadata from ADSBDB and a real photo from Planespotters.net on click.
 */
export async function fetchAircraftEnrichment(
  hex: string,
  signal?: AbortSignal,
): Promise<EarthAircraftEnrichment> {
  const cleanHex = hex.trim().toLowerCase();
  if (!cleanHex || !/^[0-9a-f]{4,8}$/.test(cleanHex)) {
    return { hex: cleanHex };
  }
  const cached = enrichmentCache.get(cleanHex);
  if (cached) return cached;

  const [adsbDbRes, photoRes] = await Promise.allSettled([
    fetch(`https://api.adsbdb.com/v0/aircraft/${cleanHex}`, { signal }).then((r) =>
      r.ok ? r.json() : null,
    ),
    fetch(`https://api.planespotters.net/pub/photos/hex/${cleanHex}`, { signal }).then((r) =>
      r.ok ? r.json() : null,
    ),
  ]);

  const out: EarthAircraftEnrichment = { hex: cleanHex };

  if (adsbDbRes.status === 'fulfilled' && adsbDbRes.value?.response?.aircraft) {
    const ac = adsbDbRes.value.response.aircraft;
    out.manufacturer = typeof ac.manufacturer === 'string' ? ac.manufacturer : undefined;
    out.model = typeof ac.type === 'string' ? ac.type : undefined;
    out.owner = typeof ac.registered_owner === 'string' ? ac.registered_owner : undefined;
    out.country =
      typeof ac.registered_owner_country_name === 'string'
        ? ac.registered_owner_country_name
        : undefined;
    out.registration = typeof ac.registration === 'string' ? ac.registration : undefined;
  }

  if (photoRes.status === 'fulfilled' && Array.isArray(photoRes.value?.photos)) {
    const first = photoRes.value.photos[0];
    const src = first?.thumbnail_large?.src || first?.thumbnail?.src;
    if (typeof src === 'string' && isSafeHttpUrl(src)) {
      out.photoUrl = src;
      out.photographer = typeof first?.photographer === 'string' ? first.photographer : undefined;
      out.photoLink =
        typeof first?.link === 'string' && isSafeHttpUrl(first.link) ? first.link : undefined;
    }
  }

  enrichmentCache.set(cleanHex, out);
  return out;
}
