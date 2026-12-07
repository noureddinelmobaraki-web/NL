/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Client-side SGP4 satellite propagator powered by `satellite.js` v7 (`json2satrec`).
 * Consumes CelesTrak OMM JSON (never deprecated TLE) and updates live sub-satellite
 * coordinates every 2 seconds locally with zero server traffic.
 */

import {
  degreesLat,
  degreesLong,
  eciToGeodetic,
  gstime,
  json2satrec,
  propagate,
  type OMMJsonObject,
  type SatRec,
} from 'satellite.js';
import type { EarthOmmSatellite, EarthSatellitePoint } from '../types/earth.types';

export const ISS_NORAD_ID = 25544;

export interface CompiledSatellite {
  noradId: number;
  name: string;
  isIss: boolean;
  inclinationDeg: number;
  periodMin: number;
  satrec: SatRec;
}

/**
 * Compiles CelesTrak OMM JSON records into `satellite.js` SGP4 `SatRec` structures once.
 */
export function compileOmmCatalog(records: readonly EarthOmmSatellite[]): CompiledSatellite[] {
  const compiled: CompiledSatellite[] = [];
  for (const rec of records) {
    try {
      const noradId = Number(rec.NORAD_CAT_ID);
      if (!Number.isFinite(noradId) || !rec.EPOCH) continue;
      const ommPayload: OMMJsonObject = {
        OBJECT_NAME: String(rec.OBJECT_NAME || `SAT-${noradId}`),
        OBJECT_ID: String(rec.OBJECT_ID || ''),
        EPOCH: String(rec.EPOCH),
        MEAN_MOTION: Number(rec.MEAN_MOTION),
        ECCENTRICITY: Number(rec.ECCENTRICITY),
        INCLINATION: Number(rec.INCLINATION),
        RA_OF_ASC_NODE: Number(rec.RA_OF_ASC_NODE),
        ARG_OF_PERICENTER: Number(rec.ARG_OF_PERICENTER),
        MEAN_ANOMALY: Number(rec.MEAN_ANOMALY),
        EPHEMERIS_TYPE: 0,
        CLASSIFICATION_TYPE: rec.CLASSIFICATION_TYPE === 'C' ? 'C' : 'U',
        NORAD_CAT_ID: noradId,
        ELEMENT_SET_NO: Number(rec.ELEMENT_SET_NO ?? 999),
        REV_AT_EPOCH: Number(rec.REV_AT_EPOCH ?? 0),
        BSTAR: Number(rec.BSTAR ?? 0),
        MEAN_MOTION_DOT: Number(rec.MEAN_MOTION_DOT ?? 0),
        MEAN_MOTION_DDOT: Number(rec.MEAN_MOTION_DDOT ?? 0),
      };
      const satrec = json2satrec(ommPayload);
      if (!satrec || satrec.error !== 0) continue;
      const meanMotion = Number(rec.MEAN_MOTION);
      const periodMin =
        Number.isFinite(meanMotion) && meanMotion > 0 ? Number((1440 / meanMotion).toFixed(1)) : 92;
      const name = String(rec.OBJECT_NAME || `SAT-${noradId}`).trim();
      const isIss = noradId === ISS_NORAD_ID || /^ISS\s*\(ZARYA\)/i.test(name);
      compiled.push({
        noradId,
        name,
        isIss,
        inclinationDeg: Number.isFinite(Number(rec.INCLINATION))
          ? Number(Number(rec.INCLINATION).toFixed(2))
          : 0,
        periodMin,
        satrec,
      });
    } catch {
      // Skip malformed OMM entry cleanly
    }
  }
  return compiled;
}

/**
 * Propagates all compiled satellites to the specified UTC instant using SGP4.
 */
export function propagateSatellites(
  catalog: readonly CompiledSatellite[],
  date: Date = new Date(),
): EarthSatellitePoint[] {
  if (catalog.length === 0) return [];
  const gmst = gstime(date);
  const points: EarthSatellitePoint[] = [];

  for (const item of catalog) {
    try {
      const pv = propagate(item.satrec, date);
      if (!pv || !pv.position || typeof pv.position === 'boolean') continue;
      const pos = pv.position;
      if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) continue;

      const geo = eciToGeodetic(pos, gmst);
      const lat = degreesLat(geo.latitude);
      const lon = degreesLong(geo.longitude);
      const altitudeKm = geo.height;

      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(altitudeKm)) continue;
      if (altitudeKm < 80 || altitudeKm > 60000) continue;

      let velocityKmS = 7.66;
      if (pv.velocity && typeof pv.velocity !== 'boolean') {
        const vx = pv.velocity.x;
        const vy = pv.velocity.y;
        const vz = pv.velocity.z;
        const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (Number.isFinite(speed) && speed > 0) {
          velocityKmS = Number(speed.toFixed(2));
        }
      }

      points.push({
        noradId: item.noradId,
        name: item.name,
        lat: Number(lat.toFixed(4)),
        lon: Number(lon.toFixed(4)),
        altitudeKm: Number(altitudeKm.toFixed(1)),
        velocityKmS,
        isIss: item.isIss,
        inclinationDeg: item.inclinationDeg,
        periodMin: item.periodMin,
      });
    } catch {
      // Skip decayed or unstable propagation step
    }
  }

  return points;
}
