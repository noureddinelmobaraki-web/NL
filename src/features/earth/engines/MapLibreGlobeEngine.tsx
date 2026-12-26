/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Default 60 FPS 3D Globe Engine powered by MapLibre GL JS (`projection: 'globe'`).
 * - Esri World Imagery satellite base + OpenFreeMap labels/boundaries overlay
 * - Pure-math Solar Terminator Day/Night polygon + RainViewer weather radar raster
 * - Synced 60 FPS Projected Canvas Overlay with 3D Globe Back-Face Culling & Hit-Testing
 * - Full Google Earth mouse/touch navigation + Cockpit & Orbit Lock tracking
 * - GPU-accelerated CSS sensor filters (Optical / CRT / NVG / FLIR)
 * - Strictly removes WebGL context on unmount / engine switch
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useIsTimeFrozen } from '../../../hooks/useTimeFreeze';
import { useEarthStore } from '../store/useEarthStore';
import { getEarthSprites } from '../utils/earthSprites';
import { computeSubsolarPoint } from '../utils/solarTerminator';
import {
  computeSphericalCosAngle,
  selectZoomAdaptiveFlights,
} from '../layers/aviationLayer';
import type {
  EarthEntity,
  EarthLayerDataBundle,
  EarthSensorMode,
} from '../types/earth.types';

interface MapLibreGlobeEngineProps {
  data: EarthLayerDataBundle;
}

interface HitTarget {
  x: number;
  y: number;
  r: number;
  entity: EarthEntity;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

type Vec3 = readonly [number, number, number];

function latLonToVec3(latDeg: number, lonDeg: number): Vec3 {
  const lat = latDeg * DEG2RAD;
  const lon = lonDeg * DEG2RAD;
  const cosLat = Math.cos(lat);
  return [cosLat * Math.cos(lon), cosLat * Math.sin(lon), Math.sin(lat)];
}

function vec3ToLatLon(v: Vec3): { lat: number; lon: number } {
  const lat = Math.asin(Math.max(-1, Math.min(1, v[2]))) * RAD2DEG;
  const lon = Math.atan2(v[1], v[0]) * RAD2DEG;
  return { lat, lon };
}

function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function norm3(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function destinationPoint(latDeg: number, lonDeg: number, bearingDeg: number, distDeg: number): { lat: number; lon: number } {
  const lat1 = latDeg * DEG2RAD;
  const lon1 = lonDeg * DEG2RAD;
  const brng = bearingDeg * DEG2RAD;
  const d = distDeg * DEG2RAD;
  const sinD = Math.sin(d);
  const cosD = Math.cos(d);
  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);

  const sinLat2 = sinLat1 * cosD + cosLat1 * sinD * Math.cos(brng);
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
  const lon2 =
    lon1 + Math.atan2(Math.sin(brng) * sinD * cosLat1, cosD - sinLat1 * sinLat2);

  let lonOut = lon2 * RAD2DEG;
  if (lonOut > 180) lonOut -= 360;
  if (lonOut < -180) lonOut += 360;
  return { lat: lat2 * RAD2DEG, lon: lonOut };
}

function drawSolarTerminatorOverlay(
  ctx: CanvasRenderingContext2D,
  map: maplibregl.Map,
  width: number,
  height: number,
  center: maplibregl.LngLat,
  zoom: number,
  isMobile = false,
): void {
  const subsolar = computeSubsolarPoint(new Date());
  const sunVec = latLonToVec3(subsolar.lat, subsolar.lon);
  const centerVec = latLonToVec3(center.lat, center.lng);

  // Build orthonormal basis (U, V) on the terminator plane perpendicular to sunVec
  const refAxis: Vec3 = Math.abs(sunVec[2]) > 0.92 ? [1, 0, 0] : [0, 0, 1];
  const uVec = norm3(cross3(sunVec, refAxis));
  const vVec = norm3(cross3(sunVec, uVec));

  const sampleTerminatorVec = (theta: number): Vec3 => {
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    return [
      ct * uVec[0] + st * vVec[0],
      ct * uVec[1] + st * vVec[1],
      ct * uVec[2] + st * vVec[2],
    ];
  };

  if (zoom < 4.5) {
    // Globe View: find exact visible globe silhouette limb across 48 azimuths
    const centerPx = map.project([center.lng, center.lat]);
    if (!Number.isFinite(centerPx.x) || !Number.isFinite(centerPx.y)) return;

    interface LimbSample {
      x: number;
      y: number;
      vec: Vec3;
      cosAngle: number;
      screenAng: number;
    }

    const limb: LimbSample[] = [];
    let limbCosSum = 0;

    const azStep = isMobile ? 15 : 7.5;
    const alphaStep = isMobile ? 8 : 4;
    const fineDeltas = isMobile ? [-2, 2] : [-2, -1, 1, 2];

    for (let az = 0; az < 360; az += azStep) {
      let bestDistSq = -1;
      let bestAlpha = 70;
      let bestX = centerPx.x;
      let bestY = centerPx.y;
      let bestGeo = { lat: center.lat, lon: center.lng };

      for (let alpha = 40; alpha <= 89; alpha += alphaStep) {
        const g = destinationPoint(center.lat, center.lng, az, alpha);
        const pt = map.project([g.lon, g.lat]);
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
        const dx = pt.x - centerPx.x;
        const dy = pt.y - centerPx.y;
        const dSq = dx * dx + dy * dy;
        if (dSq > bestDistSq) {
          bestDistSq = dSq;
          bestAlpha = alpha;
          bestX = pt.x;
          bestY = pt.y;
          bestGeo = g;
        }
      }

      // Fine-tune ±2° around peak horizon angle
      for (const delta of fineDeltas) {
        const alpha = Math.max(20, Math.min(89.5, bestAlpha + delta));
        const g = destinationPoint(center.lat, center.lng, az, alpha);
        const pt = map.project([g.lon, g.lat]);
        if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
        const dx = pt.x - centerPx.x;
        const dy = pt.y - centerPx.y;
        const dSq = dx * dx + dy * dy;
        if (dSq > bestDistSq) {
          bestDistSq = dSq;
          bestX = pt.x;
          bestY = pt.y;
          bestGeo = g;
        }
      }

      const vec = latLonToVec3(bestGeo.lat, bestGeo.lon);
      const cosAngle = dot3(vec, centerVec);
      limbCosSum += cosAngle;
      limb.push({
        x: bestX,
        y: bestY,
        vec,
        cosAngle,
        screenAng: Math.atan2(bestY - centerPx.y, bestX - centerPx.x),
      });
    }

    if (limb.length < 12) return;
    const avgLimbCos = limbCosSum / limb.length;

    // Solve dot(T(theta), centerVec) >= avgLimbCos
    const a = dot3(uVec, centerVec);
    const b = dot3(vVec, centerVec);
    const R = Math.hypot(a, b);
    const theta0 = Math.atan2(b, a);

    if (R <= avgLimbCos + 1e-4) {
      // Terminator is completely outside visible hemisphere
      if (dot3(centerVec, sunVec) < 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 22, 0.44)';
        ctx.beginPath();
        ctx.moveTo(limb[0].x, limb[0].y);
        for (let i = 1; i < limb.length; i += 1) {
          ctx.lineTo(limb[i].x, limb[i].y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    const delta = Math.acos(Math.max(-1, Math.min(1, avgLimbCos / R)));
    const termPts: Array<{ x: number; y: number }> = [];
    const steps = isMobile ? 32 : 64;
    for (let i = 0; i <= steps; i += 1) {
      const th = theta0 - delta + (2 * delta * i) / steps;
      const geo = vec3ToLatLon(sampleTerminatorVec(th));
      const pt = map.project([geo.lon, geo.lat]);
      if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        termPts.push({ x: pt.x, y: pt.y });
      }
    }

    if (termPts.length >= 2) {
      const pStart = termPts[0];
      const pEnd = termPts[termPts.length - 1];
      const a0 = Math.atan2(pStart.y - centerPx.y, pStart.x - centerPx.x);
      const a1 = Math.atan2(pEnd.y - centerPx.y, pEnd.x - centerPx.x);
      const TAU = Math.PI * 2;
      const cwSpan = (((a0 - a1) % TAU) + TAU) % TAU;
      const midCwAng = a1 + cwSpan * 0.5;

      // Determine whether clockwise or counter-clockwise limb arc is on the night side
      let closestMid = limb[0];
      let bestAngDiff = Infinity;
      for (const l of limb) {
        const diff = Math.abs(Math.atan2(Math.sin(l.screenAng - midCwAng), Math.cos(l.screenAng - midCwAng)));
        if (diff < bestAngDiff) {
          bestAngDiff = diff;
          closestMid = l;
        }
      }
      const goCw = dot3(closestMid.vec, sunVec) < 0;

      const limbArc = limb
        .map((l) => {
          const offset = goCw
            ? (((l.screenAng - a1) % TAU) + TAU) % TAU
            : (((a1 - l.screenAng) % TAU) + TAU) % TAU;
          return { l, offset };
        })
        .filter((item) => item.offset > 0.02 && item.offset < (goCw ? cwSpan : TAU - cwSpan) - 0.02)
        .sort((x, y) => x.offset - y.offset);

      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 22, 0.44)';
      ctx.beginPath();
      ctx.moveTo(termPts[0].x, termPts[0].y);
      for (let i = 1; i < termPts.length; i += 1) {
        ctx.lineTo(termPts[i].x, termPts[i].y);
      }
      for (const item of limbArc) {
        ctx.lineTo(item.l.x, item.l.y);
      }
      ctx.closePath();
      ctx.fill();

      // Golden twilight boundary line with soft amber glow
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (!isMobile) {
        ctx.shadowColor = 'rgba(251, 191, 36, 0.72)';
        ctx.shadowBlur = 8;
      }
      ctx.beginPath();
      ctx.moveTo(termPts[0].x, termPts[0].y);
      for (let i = 1; i < termPts.length; i += 1) {
        ctx.lineTo(termPts[i].x, termPts[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // Zoomed-in view (zoom >= 4.5): project front-hemisphere terminator across [-180..180]
  const safeDec = Math.abs(subsolar.lat) < 0.05 ? (subsolar.lat >= 0 ? 0.05 : -0.05) : subsolar.lat;
  const tanDec = Math.tan(safeDec * DEG2RAD);
  const segPts: Array<{ x: number; y: number; lat: number; lon: number }> = [];

  const lonStep = isMobile ? 4 : 2;
  for (let lon = -180; lon <= 180; lon += lonStep) {
    const ha = (lon - subsolar.lon) * DEG2RAD;
    const lat = Math.max(-85, Math.min(85, Math.atan(-Math.cos(ha) / tanDec) * RAD2DEG));
    if (computeSphericalCosAngle(center.lat, center.lng, lat, lon) < 0.15) continue;
    const pt = map.project([lon, lat]);
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    if (pt.x >= -width && pt.x <= width * 2 && pt.y >= -height && pt.y <= height * 2) {
      segPts.push({ x: pt.x, y: pt.y, lat, lon });
    }
  }

  // Order segment points continuously along screen chord if longitude wrapped
  if (segPts.length < 2) {
    if (dot3(centerVec, sunVec) < 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 22, 0.44)';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    return;
  }

  // Split out discontinuities (antimeridian wraps) and keep the longest visible screen span
  const chains: Array<typeof segPts> = [];
  let cur: typeof segPts = [segPts[0]];
  for (let i = 1; i < segPts.length; i += 1) {
    const prev = segPts[i - 1];
    const next = segPts[i];
    if (Math.hypot(next.x - prev.x, next.y - prev.y) > width * 0.45) {
      chains.push(cur);
      cur = [next];
    } else {
      cur.push(next);
    }
  }
  chains.push(cur);
  const visSeg = chains.sort((a, b) => b.length - a.length)[0];

  if (!visSeg || visSeg.length < 2) {
    if (dot3(centerVec, sunVec) < 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 22, 0.44)';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    return;
  }

  // Determine night-side normal in screen space
  const mid = visSeg[Math.floor(visSeg.length / 2)];
  const midVec = latLonToVec3(mid.lat, mid.lon);
  const nightProbeGeo = vec3ToLatLon(
    norm3([midVec[0] - 0.05 * sunVec[0], midVec[1] - 0.05 * sunVec[1], midVec[2] - 0.05 * sunVec[2]]),
  );
  const nightProbePt = map.project([nightProbeGeo.lon, nightProbeGeo.lat]);
  const ndx = nightProbePt.x - mid.x;
  const ndy = nightProbePt.y - mid.y;
  const nLen = Math.hypot(ndx, ndy) || 1;
  const nx = ndx / nLen;
  const ny = ndy / nLen;

  const p0 = visSeg[0];
  const p1 = visSeg[1];
  const pk = visSeg[visSeg.length - 1];
  const pkPrev = visSeg[visSeg.length - 2];
  const ext = (width + height) * 2.5;

  const startDirLen = Math.hypot(p0.x - p1.x, p0.y - p1.y) || 1;
  const endDirLen = Math.hypot(pk.x - pkPrev.x, pk.y - pkPrev.y) || 1;
  const p0Ext = {
    x: p0.x + ((p0.x - p1.x) / startDirLen) * ext,
    y: p0.y + ((p0.y - p1.y) / startDirLen) * ext,
  };
  const pkExt = {
    x: pk.x + ((pk.x - pkPrev.x) / endDirLen) * ext,
    y: pk.y + ((pk.y - pkPrev.y) / endDirLen) * ext,
  };

  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 22, 0.44)';
  ctx.beginPath();
  ctx.moveTo(p0Ext.x, p0Ext.y);
  for (const pt of visSeg) {
    ctx.lineTo(pt.x, pt.y);
  }
  ctx.lineTo(pkExt.x, pkExt.y);
  ctx.lineTo(pkExt.x + nx * ext, pkExt.y + ny * ext);
  ctx.lineTo(p0Ext.x + nx * ext, p0Ext.y + ny * ext);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (!isMobile) {
    ctx.shadowColor = 'rgba(251, 191, 36, 0.72)';
    ctx.shadowBlur = 8;
  }
  ctx.beginPath();
  ctx.moveTo(visSeg[0].x, visSeg[0].y);
  for (let i = 1; i < visSeg.length; i += 1) {
    ctx.lineTo(visSeg[i].x, visSeg[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

const MAGNETIC_POLES: ReadonlyArray<{ lat: number; lon: number }> = [
  { lat: 80.65, lon: -72.68 },
  { lat: -80.65, lon: 107.32 },
];

function drawAuroraOvalsOverlay(
  ctx: CanvasRenderingContext2D,
  map: maplibregl.Map,
  width: number,
  center: maplibregl.LngLat,
  zoom: number,
  kpIndex: number,
  isMobile = false,
): void {
  const kp = Number.isFinite(kpIndex) ? kpIndex : 2;
  let radiusDeg = 18;
  let outerColor = 'rgba(34, 197, 94, 0.48)';
  let innerColor = 'rgba(110, 231, 183, 0.62)';
  let glowColor = 'rgba(34, 197, 94, 0.72)';

  if (kp >= 6) {
    radiusDeg = 28;
    outerColor = 'rgba(236, 72, 153, 0.72)';
    innerColor = 'rgba(244, 114, 182, 0.82)';
    glowColor = 'rgba(236, 72, 153, 0.88)';
  } else if (kp >= 4) {
    radiusDeg = 23;
    outerColor = 'rgba(245, 158, 11, 0.58)';
    innerColor = 'rgba(163, 230, 53, 0.65)';
    glowColor = 'rgba(245, 158, 11, 0.82)';
  }

  const maxJump = width * 0.36;
  const applyCull = zoom < 5.5;

  const strokeRing = (
    poleLat: number,
    poleLon: number,
    ringDeg: number,
    strokeStyle: string,
    lineWidth: number,
    shadowBlur: number,
  ) => {
    const path = new Path2D();
    let prev: { x: number; y: number } | null = null;
    let hasSeg = false;

    const azStep = isMobile ? 10 : 5;
    for (let az = 0; az <= 360; az += azStep) {
      const geo = destinationPoint(poleLat, poleLon, az, ringDeg);
      if (applyCull && computeSphericalCosAngle(center.lat, center.lng, geo.lat, geo.lon) < 0.14) {
        prev = null;
        continue;
      }
      const pt = map.project([geo.lon, geo.lat]);
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
        prev = null;
        continue;
      }
      if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) <= maxJump) {
        path.lineTo(pt.x, pt.y);
        hasSeg = true;
      } else {
        path.moveTo(pt.x, pt.y);
      }
      prev = { x: pt.x, y: pt.y };
    }

    if (!hasSeg) return;

    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (!isMobile && shadowBlur > 0) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = shadowBlur;
    }
    ctx.stroke(path);
    ctx.restore();
  };

  for (const pole of MAGNETIC_POLES) {
    // 2 soft concentric glowing aurora curtain strokes per magnetic pole
    strokeRing(pole.lat, pole.lon, radiusDeg, outerColor, 6.5, 14);
    strokeRing(pole.lat, pole.lon, radiusDeg - 2.3, innerColor, 2.6, 8);
  }
}

function estimateAltitudeKmFromZoom(zoom: number): number {
  const clamped = Math.max(0, Math.min(20, zoom));
  return Math.round(40075 / Math.pow(2, clamped + 0.8));
}

function getSensorFilterStyle(mode: EarthSensorMode): string {
  switch (mode) {
    case 'nvg':
      return 'grayscale(1) sepia(1) hue-rotate(68deg) saturate(3.2) brightness(0.95) contrast(1.22)';
    case 'flir':
      return 'grayscale(1) contrast(1.65) brightness(1.04) sepia(0.9) hue-rotate(-26deg) saturate(3.8)';
    case 'crt':
      return 'contrast(1.16) saturate(1.12) brightness(0.96)';
    default:
      return 'none';
  }
}

function getSelectedEntityKey(entity: EarthEntity | null): string {
  if (!entity) return '';
  switch (entity.kind) {
    case 'flight':
      return `flight:${entity.data.hex}`;
    case 'satellite':
      return `satellite:${entity.data.noradId}`;
    default:
      return `${entity.kind}:${entity.data.id}`;
  }
}

function drawSelectionReticle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, r + 5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(x, y, r + 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function MapLibreGlobeEngine({ data }: MapLibreGlobeEngineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const hitTargetsRef = useRef<HitTarget[]>([]);
  const cableHitTargetsRef = useRef<HitTarget[]>([]);

  const dataRef = useRef(data);
  dataRef.current = data;

  const [mapLoaded, setMapLoaded] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const sensorMode = useEarthStore((s) => s.sensorMode);
  const activeLayers = useEarthStore((s) => s.activeLayers);
  const selectedEntity = useEarthStore((s) => s.selectedEntity);
  const userLocation = useEarthStore((s) => s.userLocation);
  const cameraTarget = useEarthStore((s) => s.cameraTarget);
  const cameraAction = useEarthStore((s) => s.cameraAction);
  const cameraLock = useEarthStore((s) => s.cameraLock);
  const setViewport = useEarthStore((s) => s.setViewport);
  const setSelectedEntity = useEarthStore((s) => s.setSelectedEntity);
  const clearCameraLock = useEarthStore((s) => s.clearCameraLock);

  const activeLayersRef = useRef(activeLayers);
  activeLayersRef.current = activeLayers;

  const selectedEntityRef = useRef(selectedEntity);
  selectedEntityRef.current = selectedEntity;

  const userLocationRef = useRef(userLocation);
  userLocationRef.current = userLocation;

  const lastCameraSeqRef = useRef<number>(cameraTarget.seq);
  const lastActionSeqRef = useRef<number>(cameraAction?.seq ?? 0);

  // Synced 60 FPS Canvas Overlay renderer with 3D globe back-face culling & instanced offscreen sprites
  const drawOverlay = useCallback(() => {
    const map = mapRef.current;
    const canvas = overlayCanvasRef.current;
    if (!map || !canvas) return;

    const mapCanvas = map.getCanvas();
    const width = mapCanvas.clientWidth || canvas.clientWidth;
    const height = mapCanvas.clientHeight || canvas.clientHeight;
    if (width <= 0 || height <= 0) return;

    const isMobileViewport =
      window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)').matches);
    const dpr = Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.5 : 2);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprites = getEarthSprites();
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const pulseT = (nowMs % 1800) / 1800;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const center = map.getCenter();
    const zoom = map.getZoom();
    const bearing = map.getBearing();
    const applyCableBackFaceCull = zoom < 5.5;
    const isZoomedIn = zoom >= 4.5;

    // Normalize any wrapped longitude cleanly into [-180, 180]
    const normLon = (lng: number): number => ((((lng + 180) % 360) + 360) % 360) - 180;

    // Strict Geographic Bounding-Box Gate computed once per frame when zoomed in (zoom >= 4.5)
    let west = -180;
    let east = 180;
    let south = -90;
    let north = 90;
    let latPad = 0;
    let lonPad = 0;
    let fullLonSpan = true;

    if (isZoomedIn) {
      const bounds = map.getBounds();
      south = bounds.getSouth();
      north = bounds.getNorth();
      const rawWest = bounds.getWest();
      const rawEast = bounds.getEast();
      latPad = (north - south) * 0.03;

      if (rawEast - rawWest >= 359) {
        fullLonSpan = true;
      } else {
        fullLonSpan = false;
        west = normLon(rawWest);
        east = normLon(rawEast);
        const lonSpan = west <= east ? east - west : 360 - west + east;
        lonPad = lonSpan * 0.03;
      }
    }

    // Preserved front-hemisphere check exclusively for continuous submarine cable polylines
    const isFrontFacing = (lat: number, lon: number): boolean => {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
      if (!applyCableBackFaceCull) return true;
      return computeSphericalCosAngle(center.lat, center.lng, lat, lon) >= -0.08;
    };

    interface ProjectedPoint {
      x: number;
      y: number;
      cosAngle: number;
      edgeAlpha: number;
    }

    const projectVisible = (lat: number, lon: number): ProjectedPoint | null => {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

      let cosAngle = 1;
      let edgeAlpha = 1;

      if (isZoomedIn) {
        // 1. Strict Geographic Bounding-Box Gate (zero distant entities leaking onto viewport edges)
        if (lat < south - latPad || lat > north + latPad) return null;
        if (!fullLonSpan) {
          const nLon = normLon(lon);
          if (west <= east) {
            if (nLon < west - lonPad || nLon > east + lonPad) return null;
          } else {
            // Antimeridian wrap
            if (nLon < west - lonPad && nLon > east + lonPad) return null;
          }
        }
        // Extra safety against far-hemisphere globe wrap near polar latitudes
        const dot = computeSphericalCosAngle(center.lat, center.lng, lat, lon);
        if (dot < 0.05) return null;
        cosAngle = 1;
        edgeAlpha = 1;
      } else {
        // 2. Smooth Spherical Limb Culling & Fade when zoomed out (zoom < 4.5)
        cosAngle = computeSphericalCosAngle(center.lat, center.lng, lat, lon);
        if (cosAngle < 0.16) return null;
        edgeAlpha = Math.min(1, Math.max(0, (cosAngle - 0.16) / 0.14));
        if (edgeAlpha <= 0.01) return null;
      }

      const pt = map.project([lon, lat]);
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
      if (pt.x < -20 || pt.x > width + 20 || pt.y < -20 || pt.y > height + 20) return null;
      return { x: pt.x, y: pt.y, cosAngle, edgeAlpha };
    };

    // 3. Balanced Zoom-Proportional Icon Sizing + spherical curvature foreshortening at global zoom
    const baseIconSize = Math.max(15, Math.min(34, 14 + zoom * 1.45));
    const computeSpriteSize = (pt: ProjectedPoint, scaleFactor = 1): number => {
      const curvatureForeshorten = isZoomedIn ? 1 : 0.52 + 0.48 * pt.cosAngle;
      return baseIconSize * scaleFactor * curvatureForeshorten;
    };

    const layers = activeLayersRef.current;
    const curData = dataRef.current;
    const selectedKey = getSelectedEntityKey(selectedEntityRef.current);
    const hitTargets: HitTarget[] = [];
    const cableHitTargets: HitTarget[] = [];

    // 0a. Solar Terminator Day/Night Shadow + Golden Twilight Line (drawn on canvas so globe never occludes it)
    if (layers.solar_terminator) {
      drawSolarTerminatorOverlay(ctx, map, width, height, center, zoom, isMobileViewport);
    }

    // 0b. Live Geomagnetic Space Weather (North & South Aurora Ovals scaled by NOAA Kp)
    if (layers.space_weather) {
      drawAuroraOvalsOverlay(
        ctx,
        map,
        width,
        center,
        zoom,
        curData.spaceWeather?.kpIndex ?? 2,
        isMobileViewport,
      );
    }

    // 1. Submarine Cables (glowing cyan/colored polylines, skipping antimeridian jumps)
    if (layers.cables && curData.cablesGeoJson?.features?.length) {
      const maxJump = width * 0.45;
      const features = curData.cablesGeoJson.features;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 0; i < features.length; i++) {
        const feat = features[i];
        const geom = feat?.geometry;
        if (!geom) continue;
        const props = (feat.properties || {}) as Record<string, unknown>;
        const color =
          typeof props.color === 'string' && props.color.trim() ? props.color.trim() : '#22d3ee';
        const cableId = String(props.id || props.name || `cable-${i}`);
        const cableName = String(props.name || 'كابل ألياف ضوئية بحري');

        const lines: number[][][] =
          geom.type === 'LineString'
            ? [geom.coordinates]
            : geom.type === 'MultiLineString'
              ? geom.coordinates
              : [];

        for (let j = 0; j < lines.length; j++) {
          const coords = lines[j];
          if (!Array.isArray(coords) || coords.length < 2) continue;

          const path = new Path2D();
          let prevPt: { x: number; y: number } | null = null;
          let hasSegment = false;
          const step = coords.length > 90 && zoom < 4 ? 2 : 1;

          for (let k = 0; k < coords.length; k += step) {
            const raw = coords[k];
            const lon = raw?.[0];
            const lat = raw?.[1];
            if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
              prevPt = null;
              continue;
            }
            if (!isFrontFacing(lat, lon)) {
              prevPt = null;
              continue;
            }
            const pt = map.project([lon, lat]);
            if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
              prevPt = null;
              continue;
            }
            if (prevPt && Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y) <= maxJump) {
              path.lineTo(pt.x, pt.y);
              hasSegment = true;
            } else {
              path.moveTo(pt.x, pt.y);
            }
            prevPt = { x: pt.x, y: pt.y };

            if (k % 6 === 0 && pt.x >= 0 && pt.x <= width && pt.y >= 0 && pt.y <= height) {
              cableHitTargets.push({
                x: pt.x,
                y: pt.y,
                r: 8,
                entity: {
                  kind: 'cable',
                  data: {
                    id: cableId,
                    name: cableName,
                    color,
                    lat: Number(lat.toFixed(4)),
                    lon: Number(lon.toFixed(4)),
                  },
                },
              });
            }
          }

          if (!hasSegment) continue;

          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.strokeStyle = color;
          ctx.lineWidth = 4.2;
          ctx.stroke(path);

          ctx.globalAlpha = 0.88;
          ctx.shadowColor = color;
          ctx.shadowBlur = 4;
          ctx.lineWidth = 1.6;
          ctx.stroke(path);
          ctx.restore();
        }
      }
    }

    // 2. Earthquakes (instanced seismic shockwave sprites scaled by magnitude & zoom)
    if (layers.earthquakes && curData.earthquakes.length) {
      for (const q of curData.earthquakes) {
        const pt = projectVisible(q.lat, q.lon);
        if (!pt) continue;
        const mag = Math.max(0.5, Number.isFinite(q.mag) ? q.mag : 1);
        const magScale = Math.max(0.76, Math.min(1.55, 0.62 + mag * 0.165));
        const size = computeSpriteSize(pt, magScale);
        const half = size / 2;
        const sprite = mag >= 4.8 ? sprites.quakeMajorSprite : sprites.quakeSprite;

        ctx.globalAlpha = pt.edgeAlpha;
        ctx.drawImage(sprite, pt.x - half, pt.y - half, size, size);

        const r = Math.max(8, size * 0.4);
        if (selectedKey === `earthquake:${q.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'earthquake', data: q } });
      }
      ctx.globalAlpha = 1;
    }

    // 3. Disasters / Volcanoes
    if (layers.disasters && curData.disasters.length) {
      for (const d of curData.disasters) {
        const pt = projectVisible(d.lat, d.lon);
        if (!pt) continue;
        const size = computeSpriteSize(pt, 0.96);
        const half = size / 2;

        ctx.globalAlpha = pt.edgeAlpha;
        ctx.drawImage(sprites.disasterSprite, pt.x - half, pt.y - half, size, size);
        const r = Math.max(9, half * 0.9);
        if (selectedKey === `disaster:${d.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'disaster', data: d } });
      }
      ctx.globalAlpha = 1;
    }

    // 4. Maritime Chokepoints
    if (layers.chokepoints && curData.chokepoints.length) {
      for (const c of curData.chokepoints) {
        const pt = projectVisible(c.lat, c.lon);
        if (!pt) continue;
        const size = computeSpriteSize(pt, 0.96);
        const half = size / 2;

        ctx.globalAlpha = pt.edgeAlpha;
        ctx.drawImage(sprites.chokepointSprite, pt.x - half, pt.y - half, size, size);
        const r = Math.max(9, half * 0.9);
        if (selectedKey === `chokepoint:${c.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'chokepoint', data: c } });
      }
      ctx.globalAlpha = 1;
    }

    // 5. Space Launches
    if (layers.launches && curData.launches.length) {
      for (const l of curData.launches) {
        const pt = projectVisible(l.lat, l.lon);
        if (!pt) continue;
        const size = computeSpriteSize(pt, 1.08);
        const half = size / 2;

        ctx.globalAlpha = pt.edgeAlpha;
        ctx.drawImage(sprites.launchSprite, pt.x - half, pt.y - half, size, size);
        const r = Math.max(10, half * 0.88);
        if (selectedKey === `launch:${l.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'launch', data: l } });
      }
      ctx.globalAlpha = 1;
    }

    // 6. Global Multi-Source + YouTube Live 24/7 Webcams (ZERO artificial truncation)
    if (layers.webcams && curData.webcams.length) {
      for (const w of curData.webcams) {
        const pt = projectVisible(w.lat, w.lon);
        if (!pt) continue;
        const isYoutube = w.provider === 'youtube_live';
        const size = computeSpriteSize(pt, isYoutube ? 1.1 : 0.88);
        const half = size / 2;

        ctx.globalAlpha = pt.edgeAlpha;
        if (isYoutube) {
          // Pulsing red LIVE broadcast halo scaled smoothly with zoom & edge fade
          const ringR = half * 0.82 + pulseT * (half * 0.85);
          ctx.save();
          ctx.strokeStyle = `rgba(239, 68, 68, ${(1 - pulseT) * 0.8 * pt.edgeAlpha})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          ctx.drawImage(sprites.youtubeWebcamSprite, pt.x - half, pt.y - half, size, size);
        } else {
          ctx.drawImage(sprites.webcamSprite, pt.x - half, pt.y - half, size, size);
        }

        const r = Math.max(9, half * 0.92);
        if (selectedKey === `webcam:${w.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'webcam', data: w } });
      }
      ctx.globalAlpha = 1;
    }

    // 7. World Radio (450+ micro-jittered live stations)
    if (layers.radio_live && curData.radioStations.length) {
      for (const rad of curData.radioStations) {
        const pt = projectVisible(rad.lat, rad.lon);
        if (!pt) continue;
        const size = computeSpriteSize(pt, 0.84);
        const half = size / 2;

        ctx.globalAlpha = pt.edgeAlpha;
        ctx.drawImage(sprites.radioSprite, pt.x - half, pt.y - half, size, size);
        const r = Math.max(8, half);
        if (selectedKey === `radio_live:${rad.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'radio_live', data: rad } });
      }
      ctx.globalAlpha = 1;
    }

    // 8. World TV by Country (84+ country hubs synced with /nl-tv M3U feeds)
    if (layers.live_news && curData.countryTvHubs.length) {
      const showLabel = zoom >= 4.2;

      for (const hub of curData.countryTvHubs) {
        const pt = projectVisible(hub.lat, hub.lon);
        if (!pt) continue;
        const size = computeSpriteSize(pt, 1.05);
        const half = size / 2;

        ctx.save();
        ctx.globalAlpha = pt.edgeAlpha;
        ctx.drawImage(sprites.tvCountrySprite, pt.x - half, pt.y - half, size, size);

        // Crisp ISO-2 country code badge at top-right of TV icon
        const bx = pt.x + half * 0.62;
        const by = pt.y - half * 0.55;
        ctx.font =
          zoom >= 5
            ? '700 8px ui-monospace, SFMono-Regular, monospace'
            : '700 7px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const bw = zoom >= 5 ? 16 : 14;
        const bh = zoom >= 5 ? 11 : 9;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(bx - bw / 2, by - bh / 2, bw, bh);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.96)';
        ctx.fillText(hub.countryCode, bx, by + 0.5);
        if (showLabel) {
          ctx.font = '600 10px system-ui, -apple-system, sans-serif';
          ctx.textBaseline = 'top';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
          ctx.shadowBlur = 4;
          ctx.fillText(hub.countryNameAr, pt.x, pt.y + half + 1);
        }

        const r = Math.max(10, half * 0.95);
        if (selectedKey === `country_tv:${hub.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        ctx.restore();

        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'country_tv', data: hub } });
      }
    }

    // 9. Global Real-Time Aviation (Bespoke pseudo-3D jetliner & stealth fighter sprites)
    if (layers.flights && curData.flights.length) {
      const visibleFlights = selectZoomAdaptiveFlights(
        curData.flights,
        zoom,
        center.lat,
        center.lng,
      );

      for (let i = 0; i < visibleFlights.length; i += 1) {
        const f = visibleFlights[i];
        const pt = projectVisible(f.lat, f.lon);
        if (!pt) continue;

        const spriteSize = computeSpriteSize(pt, f.mil ? 1.16 : 1.02);
        const half = spriteSize / 2;
        const headingDeg = Number.isFinite(f.track) ? f.track : 0;
        const headingRad = (headingDeg - bearing) * DEG2RAD;
        const sprite = f.mil ? sprites.militaryJetSprite : sprites.commercialJetSprite;

        ctx.save();
        ctx.globalAlpha = pt.edgeAlpha;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(headingRad);
        ctx.drawImage(sprite, -half, -half, spriteSize, spriteSize);
        ctx.restore();

        const r = Math.max(9, half * 0.85);
        if (selectedKey === `flight:${f.hex}`) {
          ctx.save();
          ctx.globalAlpha = pt.edgeAlpha;
          drawSelectionReticle(ctx, pt.x, pt.y, r + 2);
          ctx.restore();
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'flight', data: f } });
      }
    }

    // 10. Satellites & ISS
    if (layers.satellites && curData.satellites.length) {
      for (const s of curData.satellites) {
        const pt = projectVisible(s.lat, s.lon);
        if (!pt) continue;
        const size = computeSpriteSize(pt, s.isIss ? 1.36 : 0.96);
        const half = size / 2;
        const sprite = s.isIss ? sprites.issSprite : sprites.satelliteSprite;

        ctx.save();
        ctx.globalAlpha = pt.edgeAlpha;
        ctx.drawImage(sprite, pt.x - half, pt.y - half, size, size);

        if (s.isIss) {
          ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = '#fde68a';
          ctx.shadowColor = 'rgba(0,0,0,0.85)';
          ctx.shadowBlur = 4;
          ctx.fillText('ISS', pt.x, pt.y + half + 1);
        }

        const r = Math.max(9, half * 0.9);
        if (selectedKey === `satellite:${s.noradId}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        ctx.restore();
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'satellite', data: s } });
      }
    }

    // 11. «موقعي» (My Location) Animated Tactical Beacon
    const loc = userLocationRef.current;
    if (loc) {
      const pt = projectVisible(loc.lat, loc.lon);
      if (pt) {
        ctx.save();
        ctx.globalAlpha = pt.edgeAlpha;
        // Expanding staggered cyan/gold radar pulse rings
        for (const phaseOffset of [0, 0.5]) {
          const p = (pulseT + phaseOffset) % 1;
          const ringR = 10 + p * 26;
          const alpha = (1 - p) * 0.78;
          ctx.strokeStyle =
            phaseOffset === 0
              ? `rgba(34, 211, 238, ${alpha})`
              : `rgba(250, 204, 21, ${alpha * 0.85})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Subtle vertical light pin beam rising from coordinates
        const beamGrad = ctx.createLinearGradient(pt.x, pt.y, pt.x, pt.y - 34);
        beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.85)');
        beamGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x, pt.y - 34);
        ctx.stroke();

        // Beacon core sprite
        const bSize = computeSpriteSize(pt, 1.2);
        ctx.drawImage(sprites.userBeaconSprite, pt.x - bSize / 2, pt.y - bSize / 2, bSize, bSize);

        // Floating glass pill label «موقعي»
        const labelText = 'موقعي';
        ctx.font = '700 11px system-ui, -apple-system, sans-serif';
        const textW = Math.max(46, ctx.measureText(labelText).width + 18);
        const pillX = pt.x - textW / 2;
        const pillY = pt.y - 44;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, textW, 20, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, pt.x, pillY + 10.5);
        ctx.restore();
      }
    }

    hitTargetsRef.current = hitTargets;
    cableHitTargetsRef.current = cableHitTargets;
    ctx.restore();
  }, []);

  // Initialize MapLibre GL 3D Globe once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    setMapLoaded(false);

    const storeState = useEarthStore.getState();
    const initialVp = storeState.viewport;
    const initialCam = storeState.cameraTarget;
    lastCameraSeqRef.current = initialCam.seq;
    const isMobileViewport =
      window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)').matches;
    const cappedPixelRatio = Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.5 : 2);
    let map: maplibregl.Map;
    try {
      maplibregl.setWorkerUrl(maplibreWorkerUrl);
      map = new maplibregl.Map({
        container: el,
        center: [initialVp?.lon ?? initialCam.lon, initialVp?.lat ?? initialCam.lat],
        zoom: initialVp?.zoom ?? initialCam.zoom,
        pitch: initialVp?.pitch ?? initialCam.pitch,
        bearing: initialVp?.bearing ?? initialCam.bearing ?? 0,
        pixelRatio: cappedPixelRatio,
        attributionControl: false,
        maxPitch: 75,
        dragPan: true,
        dragRotate: true,
        pitchWithRotate: true,
        touchZoomRotate: true,
        touchPitch: true,
        scrollZoom: true,
        doubleClickZoom: false,
        style: {
          version: 8,
          projection: { type: 'globe' },
          glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
          sky: {
            'sky-color': '#040814',
            'sky-horizon-blend': 0.35,
            'horizon-color': '#0b1e38',
            'horizon-fog-blend': 0.5,
            'fog-color': '#061224',
            'fog-ground-blend': 0.12,
            'atmosphere-blend': 0.72,
          },
          sources: {
            'esri-satellite': {
              type: 'raster',
              tiles: [
                'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
              ],
              tileSize: 256,
              maxzoom: 19,
            },
            'earth-terminator': { type: 'geojson', data: dataRef.current.solarTerminator },
          },
          layers: [
            {
              id: 'space-bg',
              type: 'background',
              paint: { 'background-color': '#04070f' },
            },
            {
              id: 'esri-satellite-layer',
              type: 'raster',
              source: 'esri-satellite',
              paint: { 'raster-opacity': 1 },
            },
            {
              id: 'earth-terminator-fill',
              type: 'fill',
              source: 'earth-terminator',
              filter: ['==', ['get', 'kind'], 'night_shadow'],
              layout: { visibility: 'none' },
              paint: {
                'fill-color': '#020612',
                'fill-opacity': 0.42,
              },
            },
            {
              id: 'earth-terminator-line',
              type: 'line',
              source: 'earth-terminator',
              filter: ['==', ['get', 'kind'], 'terminator_line'],
              layout: { visibility: 'none' },
              paint: {
                'line-color': 'rgba(251, 191, 36, 0.52)',
                'line-width': 1.4,
                'line-blur': 2,
              },
            },
          ],
        },
      });
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'تعذر تهيئة محرك WebGL للكرة الأرضية ثلاثية الأبعاد.',
      );
      return;
    }

    mapRef.current = map;

    const canvas = map.getCanvas();
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError('انقطع سياق الرسوميات WebGL مؤقتاً — جارٍ الاستعادة...');
    };
    const onContextRestored = () => {
      setWebglError(null);
      map.triggerRepaint();
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    let ofmOverlayTimer: number | null = null;
    let disposed = false;

    const mountOptionalOpenFreeMapOverlay = () => {
      if (disposed) return;
      try {
        if (!map.getSource('openfreemap-planet')) {
          map.addSource('openfreemap-planet', {
            type: 'vector',
            url: 'https://tiles.openfreemap.org/planet',
          });
        }
        const beforeLayerId = map.getLayer('earth-terminator-fill')
          ? 'earth-terminator-fill'
          : undefined;
        const addOptionalLayer = (spec: maplibregl.LayerSpecification) => {
          try {
            if (!map.getLayer(spec.id)) {
              map.addLayer(spec, beforeLayerId);
            }
          } catch (e) {
            console.warn('Earth optional overlay skip:', spec.id, e);
          }
        };

        addOptionalLayer({
          id: 'ofm-boundaries',
          type: 'line',
          source: 'openfreemap-planet',
          'source-layer': 'boundary',
          filter: ['<=', ['get', 'admin_level'], 2],
          paint: {
            'line-color': 'rgba(148, 197, 255, 0.34)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 6, 1.2],
          },
        });
        addOptionalLayer({
          id: 'ofm-roads',
          type: 'line',
          source: 'openfreemap-planet',
          'source-layer': 'transportation',
          minzoom: 7,
          filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
          paint: {
            'line-color': 'rgba(226, 232, 240, 0.28)',
            'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.6, 13, 2],
          },
        });
        addOptionalLayer({
          id: 'ofm-place-labels',
          type: 'symbol',
          source: 'openfreemap-planet',
          'source-layer': 'place',
          filter: ['in', ['get', 'class'], ['literal', ['country', 'city', 'state']]],
          layout: {
            'text-field': ['coalesce', ['get', 'name:ar'], ['get', 'name:en'], ['get', 'name']],
            'text-font': ['Noto Sans Regular'],
            'text-size': ['match', ['get', 'class'], 'country', 12, 'city', 10.5, 9.5],
            'text-max-width': 8,
          },
          paint: {
            'text-color': 'rgba(241, 245, 249, 0.9)',
            'text-halo-color': 'rgba(4, 7, 15, 0.85)',
            'text-halo-width': 1.2,
          },
        });
      } catch (e) {
        console.warn('Earth optional OpenFreeMap skip:', e);
      }
    };

    const markReady = () => {
      if (disposed) return;
      setMapLoaded(true);
      drawOverlay();
      if (ofmOverlayTimer === null) {
        ofmOverlayTimer = window.setTimeout(() => {
          ofmOverlayTimer = null;
          mountOptionalOpenFreeMapOverlay();
        }, 120);
      }
    };

    const pushViewportTelemetry = () => {
      const center = map.getCenter();
      const zoom = map.getZoom();
      setViewport({
        lat: Number(center.lat.toFixed(4)),
        lon: Number(center.lng.toFixed(4)),
        zoom: Number(zoom.toFixed(2)),
        altitudeKm: estimateAltitudeKmFromZoom(zoom),
        pitch: Number(map.getPitch().toFixed(1)),
        bearing: Number(map.getBearing().toFixed(1)),
      });
    };

    const onLoad = () => {
      markReady();
      pushViewportTelemetry();
    };
    map.on('style.load', markReady);
    map.on('load', onLoad);

    if (map.isStyleLoaded()) {
      markReady();
    }

    let rafOverlay = 0;
    let overlayDirty = false;
    const scheduleOverlayDraw = () => {
      overlayDirty = true;
      if (rafOverlay) return;
      rafOverlay = window.requestAnimationFrame(() => {
        rafOverlay = 0;
        if (!overlayDirty) return;
        overlayDirty = false;
        drawOverlay();
      });
    };

    let rafViewport = 0;
    const syncViewport = () => {
      scheduleOverlayDraw();
      if (rafViewport) return;
      rafViewport = window.requestAnimationFrame(() => {
        rafViewport = 0;
        pushViewportTelemetry();
      });
    };

    map.on('render', scheduleOverlayDraw);
    map.on('move', syncViewport);

    // Double-click: smooth zoom-in (+1.5) centered on clicked point
    const onDblClick = (e: maplibregl.MapMouseEvent) => {
      e.preventDefault();
      map.easeTo({
        center: e.lngLat,
        zoom: Math.min(18, map.getZoom() + 1.5),
        duration: 450,
        essential: true,
      });
    };
    map.on('dblclick', onDblClick);

    // Cancel Cockpit View / Orbit Lock immediately when user manually drags or rotates the globe
    const releaseLockOnUserDrag = (ev: { originalEvent?: Event }) => {
      if (ev && ev.originalEvent && useEarthStore.getState().cameraLock) {
        clearCameraLock();
      }
    };
    map.on('dragstart', releaseLockOnUserDrag);
    map.on('rotatestart', releaseLockOnUserDrag);

    const findHitTarget = (px: number, py: number): HitTarget | null => {
      let best: HitTarget | null = null;
      let bestDist = Infinity;

      for (const hit of hitTargetsRef.current) {
        const d = Math.hypot(hit.x - px, hit.y - py);
        if (d <= 18 && d < bestDist) {
          bestDist = d;
          best = hit;
        }
      }
      if (best) return best;

      for (const hit of cableHitTargetsRef.current) {
        const d = Math.hypot(hit.x - px, hit.y - py);
        if (d <= 16 && d < bestDist) {
          bestDist = d;
          best = hit;
        }
      }
      return best;
    };

    const onMouseMove = (e: maplibregl.MapMouseEvent) => {
      const hit = findHitTarget(e.point.x, e.point.y);
      map.getCanvas().style.cursor = hit ? 'pointer' : 'crosshair';
    };
    map.on('mousemove', onMouseMove);

    const onClick = (e: maplibregl.MapMouseEvent) => {
      const hit = findHitTarget(e.point.x, e.point.y);
      if (hit) {
        setSelectedEntity(hit.entity);
      }
    };
    map.on('click', onClick);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.resize();
            drawOverlay();
          })
        : null;
    resizeObserver?.observe(el);

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      if (ofmOverlayTimer !== null) {
        window.clearTimeout(ofmOverlayTimer);
        ofmOverlayTimer = null;
      }
      if (rafOverlay) {
        window.cancelAnimationFrame(rafOverlay);
        rafOverlay = 0;
      }
      overlayDirty = false;
      if (rafViewport) window.cancelAnimationFrame(rafViewport);
      map.off('style.load', markReady);
      map.off('load', onLoad);
      map.off('render', scheduleOverlayDraw);
      map.off('move', syncViewport);
      map.off('dblclick', onDblClick);
      map.off('dragstart', releaseLockOnUserDrag);
      map.off('rotatestart', releaseLockOnUserDrag);
      map.off('mousemove', onMouseMove);
      map.off('click', onClick);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      const ov = overlayCanvasRef.current;
      if (ov) {
        const ovCtx = ov.getContext('2d');
        ovCtx?.clearRect(0, 0, ov.width, ov.height);
        ov.width = 0;
        ov.height = 0;
      }
      hitTargetsRef.current = [];
      cableHitTargetsRef.current = [];
      setMapLoaded(false);
      try {
        const gl =
          (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ??
          (canvas.getContext('webgl') as WebGLRenderingContext | null);
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // ignore WebGL disposal errors during teardown
      }
      canvas.width = 0;
      canvas.height = 0;
      map.remove();
      mapRef.current = null;
    };
  }, [clearCameraLock, drawOverlay, setSelectedEntity, setViewport]);

  // Redraw overlay immediately when any data slice, layer toggle, selection, or userLocation changes
  useEffect(() => {
    if (!mapLoaded) return;
    drawOverlay();
  }, [mapLoaded, activeLayers, selectedEntity, userLocation, data, drawOverlay]);

  // Lightweight pulse animation loop ONLY while «موقعي» beacon or YouTube Live webcams are active (0% idle CPU otherwise)
  const isTimeFrozen = useIsTimeFrozen();
  const isHistoricalCompareOpen = useEarthStore((s) => s.isHistoricalCompareOpen);
  const hasYoutubeLiveCams =
    activeLayers.webcams && data.webcams.some((w) => w.provider === 'youtube_live');
  const shouldAnimatePulses =
    !isTimeFrozen &&
    !isHistoricalCompareOpen &&
    mapLoaded &&
    (Boolean(userLocation) || hasYoutubeLiveCams);

  useEffect(() => {
    if (!shouldAnimatePulses) return;
    let rafId = 0;
    let lastTick = 0;
    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const step = (ts: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (ts - lastTick >= 33) {
        lastTick = ts;
        drawOverlay();
      }
      rafId = window.requestAnimationFrame(step);
    };
    const startLoop = () => {
      if (rafId || document.hidden) return;
      lastTick = 0;
      rafId = window.requestAnimationFrame(step);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    startLoop();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopLoop();
    };
  }, [shouldAnimatePulses, drawOverlay]);

  // Sync camera flyTo targets
  useEffect(() => {
    const map = mapRef.current;
    if (!map || cameraTarget.seq === lastCameraSeqRef.current) return;
    lastCameraSeqRef.current = cameraTarget.seq;
    map.flyTo({
      center: [cameraTarget.lon, cameraTarget.lat],
      zoom: cameraTarget.zoom,
      pitch: cameraTarget.pitch,
      bearing: cameraTarget.bearing ?? 0,
      duration: 1450,
      essential: true,
    });
  }, [cameraTarget]);

  // Google Earth bottom-right control actions (Zoom +, Zoom -, Compass Reset, 2D/3D Toggle)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraAction || cameraAction.seq === lastActionSeqRef.current) return;
    lastActionSeqRef.current = cameraAction.seq;

    if (cameraAction.kind === 'zoomIn') {
      map.easeTo({ zoom: Math.min(18, map.getZoom() + 1.2), duration: 380, essential: true });
    } else if (cameraAction.kind === 'zoomOut') {
      map.easeTo({ zoom: Math.max(1, map.getZoom() - 1.2), duration: 380, essential: true });
    } else if (cameraAction.kind === 'resetNorth') {
      map.easeTo({ bearing: 0, duration: 480, essential: true });
    } else if (cameraAction.kind === 'toggleTilt') {
      const nextPitch = map.getPitch() > 15 ? 0 : 58;
      map.easeTo({ pitch: nextPitch, duration: 520, essential: true });
    }
  }, [cameraAction]);

  // Smooth Inside-Cockpit View (pitch 75° forward along flight track) & Orbit Lock (live SGP4)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraLock) return;

    if (cameraLock.mode === 'cockpit') {
      const flight = data.flights.find((f) => f.hex === cameraLock.hex);
      if (!flight) return;
      const cockpitZoom =
        flight.altBaro < 5000 ? 13.4 : flight.altBaro < 18000 ? 11.8 : 10.4;
      map.easeTo({
        center: [flight.lon, flight.lat],
        zoom: cockpitZoom,
        pitch: 75,
        bearing: Number.isFinite(flight.track) ? flight.track : 0,
        duration: 920,
        easing: (t) => t,
        essential: true,
      });
      return;
    }

    if (cameraLock.mode === 'orbit') {
      const sat = data.satellites.find((s) => s.noradId === cameraLock.noradId);
      if (!sat) return;
      const targetZoom = Math.max(3.8, Math.min(6.2, map.getZoom() || 4.3));
      map.easeTo({
        center: [sat.lon, sat.lat],
        zoom: targetZoom,
        pitch: 36,
        duration: 1850,
        easing: (t) => t,
        essential: true,
      });
    }
  }, [cameraLock, data.flights, data.satellites]);

  // Sync Solar Terminator + RainViewer weather radar raster in MapLibre underneath overlay canvas
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const termSrc = map.getSource('earth-terminator') as maplibregl.GeoJSONSource | undefined;
    if (termSrc && typeof termSrc.setData === 'function') {
      termSrc.setData(data.solarTerminator);
    }

    const setVis = (layerId: string, visible: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
      }
    };

    setVis('earth-terminator-fill', false);
    setVis('earth-terminator-line', false);

    // RainViewer raster source capped strictly at maxzoom: 7
    const radarUrl = data.weatherRadar?.tileUrlTemplate;
    const shouldShowRadar = Boolean(activeLayers.weather_radar && radarUrl);
    if (shouldShowRadar && radarUrl) {
      if (!map.getSource('earth-weather-radar')) {
        map.addSource('earth-weather-radar', {
          type: 'raster',
          tiles: [radarUrl],
          tileSize: 256,
          maxzoom: 7,
        });
        map.addLayer(
          {
            id: 'earth-weather-radar-layer',
            type: 'raster',
            source: 'earth-weather-radar',
            paint: { 'raster-opacity': 0.62 },
          },
          map.getLayer('earth-terminator-fill') ? 'earth-terminator-fill' : undefined,
        );
      } else {
        setVis('earth-weather-radar-layer', true);
      }
    } else if (map.getLayer('earth-weather-radar-layer')) {
      setVis('earth-weather-radar-layer', false);
    }

    map.triggerRepaint();
  }, [mapLoaded, activeLayers.solar_terminator, activeLayers.weather_radar, data.solarTerminator, data.weatherRadar]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#04070f]">
      <div
        className="relative h-full w-full transition-[filter] duration-200 will-change-[filter]"
        style={{ filter: getSensorFilterStyle(sensorMode) }}
      >
        <div ref={containerRef} className="h-full w-full" />
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        />
      </div>

      {/* Lightweight GPU sensor visual overlays (zero canvas overhead) */}
      {sensorMode === 'nvg' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(2, 24, 10, 0.72) 100%)',
          }}
        />
      )}

      {sensorMode === 'crt' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-35"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 1px, transparent 1px, transparent 3px)',
          }}
        />
      )}

      {sensorMode === 'flir' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(28, 8, 2, 0.55) 100%)',
          }}
        />
      )}

      {webglError && (
        <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[#04070f]/90 p-6 text-center">
          <div className="max-w-md rounded-xl border border-slate-700/80 bg-slate-900/90 p-5 text-slate-100">
            <p className="text-sm font-semibold">{webglError}</p>
            <p className="mt-2 text-xs text-slate-400">
              تأكد من تفعيل تسريع العتاد (WebGL) في المتصفح ثم أعد المحاولة.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
