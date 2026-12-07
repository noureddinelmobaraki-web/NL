/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure astronomical Solar Terminator (Day/Night shadow polygon) calculator.
 * Runs 100% locally in pure math — zero network requests.
 */

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export interface SubsolarPoint {
  lat: number;
  lon: number;
}

/** Computes the subsolar geographic point (declination & Greenwich hour angle) for a UTC Date. */
export function computeSubsolarPoint(date: Date = new Date()): SubsolarPoint {
  const julianDay = date.getTime() / 86_400_000 + 2440587.5;
  const n = julianDay - 2451545.0;

  // Mean longitude & mean anomaly of the Sun (degrees)
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;

  // Ecliptic longitude (degrees)
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  // Obliquity of the ecliptic
  const epsilon = (23.439 - 0.0000004 * n) * RAD;

  // Solar declination
  const decl = Math.asin(Math.sin(epsilon) * Math.sin(lambda)) * DEG;

  // Equation of time approximation via right ascension
  const alpha = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda)) * DEG;
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;

  let subsolarLon = (alpha - gmst) % 360;
  if (subsolarLon > 180) subsolarLon -= 360;
  if (subsolarLon < -180) subsolarLon += 360;

  return {
    lat: decl,
    lon: subsolarLon,
  };
}

/**
 * Generates a GeoJSON FeatureCollection containing the night-side hemisphere polygon
 * and the crisp twilight terminator line for MapLibre GL globe rendering.
 */
export function buildSolarTerminatorGeoJson(
  date: Date = new Date(),
  stepDeg = 3,
): GeoJSON.FeatureCollection {
  const { lat: decDeg, lon: sunLon } = computeSubsolarPoint(date);
  // Avoid division-by-zero singularity exactly at equinox (dec === 0)
  const safeDec = Math.abs(decDeg) < 0.05 ? (decDeg >= 0 ? 0.05 : -0.05) : decDeg;
  const tanDec = Math.tan(safeDec * RAD);

  const terminatorCoords: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += stepDeg) {
    const ha = (lon - sunLon) * RAD;
    const latRad = Math.atan(-Math.cos(ha) / tanDec);
    const lat = Math.max(-85, Math.min(85, latRad * DEG));
    terminatorCoords.push([lon, Number(lat.toFixed(3))]);
  }

  // Night pole: southern pole when Sun is in Northern Hemisphere (dec > 0), else northern pole
  const nightPoleLat = safeDec > 0 ? -85 : 85;
  const ring: [number, number][] = [
    ...terminatorCoords,
    [180, nightPoleLat],
    [-180, nightPoleLat],
    terminatorCoords[0],
  ];

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { kind: 'night_shadow' },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      },
      {
        type: 'Feature',
        properties: { kind: 'terminator_line' },
        geometry: {
          type: 'LineString',
          coordinates: terminatorCoords,
        },
      },
    ],
  };
}
