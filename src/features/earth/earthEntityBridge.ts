/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Lightweight live snapshot bridge for NL Earth («عين الإله») entities.
 * Synced from `useEarthDataLayers` so the voice agent can list and select
 * flights, satellites, earthquakes, disasters, chokepoints, launches,
 * webcams, live news, country TV hubs, and radio pins without duplicating fetches.
 */

import type {
  EarthEntity,
  EarthLayerDataBundle,
  EarthLayerId,
} from './types/earth.types';

let latestBundle: EarthLayerDataBundle | null = null;

export function syncEarthDataBundle(bundle: EarthLayerDataBundle | null): void {
  latestBundle = bundle;
}

export function getEarthDataBundle(): EarthLayerDataBundle | null {
  return latestBundle;
}

export interface EarthEntitySummary {
  kind: EarthEntity['kind'];
  id: string;
  label: string;
  lat: number;
  lon: number;
  meta?: string;
}

export interface EarthListFilter {
  kind?: string;
  query?: string;
  country?: string;
  mil?: boolean;
  isIss?: boolean;
  minMag?: number;
  limit?: number;
}

function norm(v: unknown): string {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

function matchesText(haystack: string, needle: string): boolean {
  if (!needle) return true;
  return haystack.toLowerCase().includes(needle);
}

export const EARTH_ENTITY_KIND_TO_LAYER: Partial<Record<EarthEntity['kind'], EarthLayerId>> = {
  flight: 'flights',
  satellite: 'satellites',
  earthquake: 'earthquakes',
  disaster: 'disasters',
  cable: 'cables',
  chokepoint: 'chokepoints',
  launch: 'launches',
  webcam: 'webcams',
  live_news: 'live_news',
  country_tv: 'live_news',
  radio_live: 'radio_live',
};

export function collectEarthEntities(filter: EarthListFilter = {}): EarthEntity[] {
  const b = latestBundle;
  if (!b) return [];
  const kind = norm(filter.kind);
  const q = norm(filter.query);
  const country = norm(filter.country);
  const out: EarthEntity[] = [];

  const allow = (k: EarthEntity['kind']) => !kind || kind === k || (kind === 'tv' && (k === 'live_news' || k === 'country_tv')) || (kind === 'radio' && k === 'radio_live');

  if (allow('flight')) {
    for (const f of b.flights) {
      if (filter.mil !== undefined && f.mil !== filter.mil) continue;
      const text = `${f.flight} ${f.hex} ${f.registration} ${f.type} ${f.desc}`;
      if (matchesText(text, q)) out.push({ kind: 'flight', data: f });
    }
  }
  if (allow('satellite')) {
    for (const s of b.satellites) {
      if (filter.isIss !== undefined && s.isIss !== filter.isIss) continue;
      if (matchesText(`${s.name} ${s.noradId}`, q)) out.push({ kind: 'satellite', data: s });
    }
  }
  if (allow('earthquake')) {
    for (const eq of b.earthquakes) {
      if (typeof filter.minMag === 'number' && eq.mag < filter.minMag) continue;
      if (matchesText(`${eq.title} ${eq.place}`, q) && matchesText(eq.place, country)) {
        out.push({ kind: 'earthquake', data: eq });
      }
    }
  }
  if (allow('disaster')) {
    for (const d of b.disasters) {
      if (matchesText(`${d.title} ${d.category} ${d.source}`, q)) {
        out.push({ kind: 'disaster', data: d });
      }
    }
  }
  if (allow('chokepoint')) {
    for (const c of b.chokepoints) {
      if (matchesText(`${c.name} ${c.nameEn} ${c.region}`, q)) {
        out.push({ kind: 'chokepoint', data: c });
      }
    }
  }
  if (allow('launch')) {
    for (const l of b.launches) {
      if (matchesText(`${l.name} ${l.provider} ${l.rocket} ${l.locationName}`, q)) {
        out.push({ kind: 'launch', data: l });
      }
    }
  }
  if (allow('webcam')) {
    for (const w of b.webcams) {
      if (matchesText(`${w.title} ${w.city} ${w.country}`, q) && matchesText(w.country, country)) {
        out.push({ kind: 'webcam', data: w });
      }
    }
  }
  if (allow('live_news')) {
    for (const n of b.liveNews) {
      if (matchesText(`${n.name} ${n.city} ${n.country} ${n.language}`, q) && matchesText(n.country, country)) {
        out.push({ kind: 'live_news', data: n });
      }
    }
  }
  if (allow('country_tv')) {
    for (const tv of b.countryTvHubs) {
      if (matchesText(`${tv.countryNameAr} ${tv.countryNameEn} ${tv.countryCode}`, q) && matchesText(`${tv.countryNameEn} ${tv.countryCode}`, country)) {
        out.push({ kind: 'country_tv', data: tv });
      }
    }
  }
  if (allow('radio_live')) {
    for (const r of b.radioStations) {
      if (matchesText(`${r.name} ${r.country} ${r.tags}`, q) && matchesText(`${r.country} ${r.countryCode}`, country)) {
        out.push({ kind: 'radio_live', data: r });
      }
    }
  }

  return out;
}

export function summarizeEarthEntity(entity: EarthEntity): EarthEntitySummary {
  switch (entity.kind) {
    case 'flight':
      return { kind: 'flight', id: entity.data.hex, label: entity.data.flight || entity.data.hex, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.mil ? 'mil' : entity.data.type };
    case 'satellite':
      return { kind: 'satellite', id: String(entity.data.noradId), label: entity.data.name, lat: entity.data.lat, lon: entity.data.lon, meta: `${Math.round(entity.data.altitudeKm)}km` };
    case 'earthquake':
      return { kind: 'earthquake', id: entity.data.id, label: entity.data.place || entity.data.title, lat: entity.data.lat, lon: entity.data.lon, meta: `M${entity.data.mag}` };
    case 'disaster':
      return { kind: 'disaster', id: entity.data.id, label: entity.data.title, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.category };
    case 'cable':
      return { kind: 'cable', id: entity.data.id, label: entity.data.name, lat: entity.data.lat, lon: entity.data.lon };
    case 'chokepoint':
      return { kind: 'chokepoint', id: entity.data.id, label: entity.data.nameEn || entity.data.name, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.region };
    case 'launch':
      return { kind: 'launch', id: entity.data.id, label: entity.data.name, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.provider };
    case 'webcam':
      return { kind: 'webcam', id: entity.data.id, label: entity.data.title, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.city };
    case 'live_news':
      return { kind: 'live_news', id: entity.data.id, label: entity.data.name, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.country };
    case 'country_tv':
      return { kind: 'country_tv', id: entity.data.id, label: entity.data.countryNameEn || entity.data.countryNameAr, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.countryCode };
    case 'radio_live':
      return { kind: 'radio_live', id: entity.data.id, label: entity.data.name, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.country };
    case 'place':
      return { kind: 'place', id: entity.data.id, label: entity.data.name, lat: entity.data.lat, lon: entity.data.lon, meta: entity.data.category };
  }
}

export function listEarthEntitySummaries(filter: EarthListFilter = {}): EarthEntitySummary[] {
  const limit = Math.max(1, Math.min(25, Number(filter.limit) || 10));
  return collectEarthEntities(filter).slice(0, limit).map(summarizeEarthEntity);
}

export function findEarthEntity(filter: EarthListFilter & { id?: string }): EarthEntity | null {
  const idNorm = norm(filter.id);
  const candidates = collectEarthEntities(filter);
  if (idNorm) {
    const exact = candidates.find((e) => norm(summarizeEarthEntity(e).id) === idNorm);
    if (exact) return exact;
  }
  return candidates[0] ?? null;
}
