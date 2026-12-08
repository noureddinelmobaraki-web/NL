/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Aviation live layer service:
 * - Polls `/earth/flights` every 20s around viewport center (with military toggle)
 * - Runs smooth client-side Dead Reckoning interpolation along ground track & speed
 * - Enriches clicked aircraft with ADSBDB details + Planespotters real aircraft photo
 */

import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import type { EarthAircraftEnrichment, EarthFlightRecord } from '../types/earth.types';
import { isSafeHttpUrl } from '../services/earthApiService';

const KNOTS_TO_KM_PER_SEC = 1.852 / 3600;
const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export const GLOBAL_FLIGHTS_ZOOM_THRESHOLD = 5.5;

export async function fetchFlightsNearPoint(
  lat: number,
  lon: number,
  mode: 'all' | 'mil' = 'all',
  distNm = 250,
  signal?: AbortSignal,
  zoom = 6,
): Promise<EarthFlightRecord[]> {
  const qs = new URLSearchParams();
  if (mode === 'mil') {
    qs.set('mode', 'mil');
    qs.set('zoom', Number(zoom).toFixed(1));
  } else if (zoom < GLOBAL_FLIGHTS_ZOOM_THRESHOLD) {
    qs.set('mode', 'global');
  } else {
    qs.set('mode', 'point');
    qs.set('lat', lat.toFixed(4));
    qs.set('lon', lon.toFixed(4));
    qs.set('dist', String(Math.round(distNm)));
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9500);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(`${WORKER_STUDIO_BASE}/earth/flights?${qs.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`flights_${res.status}`);
    const data = (await res.json()) as { aircraft?: Array<Record<string, unknown>> };
    const list = Array.isArray(data?.aircraft) ? data.aircraft : [];
    const nowMs = Date.now();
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
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Pure client-side Dead Reckoning extrapolation for smooth 1–2s aircraft motion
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
