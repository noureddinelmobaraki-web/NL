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
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEarthStore } from '../store/useEarthStore';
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

  const lastCameraSeqRef = useRef<number>(cameraTarget.seq);
  const lastActionSeqRef = useRef<number>(cameraAction?.seq ?? 0);

  // Synced 60 FPS Canvas Overlay renderer with 3D globe back-face culling
  const drawOverlay = useCallback(() => {
    const map = mapRef.current;
    const canvas = overlayCanvasRef.current;
    if (!map || !canvas) return;

    const mapCanvas = map.getCanvas();
    const width = mapCanvas.clientWidth || canvas.clientWidth;
    const height = mapCanvas.clientHeight || canvas.clientHeight;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const center = map.getCenter();
    const zoom = map.getZoom();
    const bearing = map.getBearing();
    const cLatRad = center.lat * DEG2RAD;
    const cLonRad = center.lng * DEG2RAD;
    const sinCLat = Math.sin(cLatRad);
    const cosCLat = Math.cos(cLatRad);
    const applyBackFaceCull = zoom < 5.5;

    const isFrontFacing = (lat: number, lon: number): boolean => {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
      if (!applyBackFaceCull) return true;
      const latR = lat * DEG2RAD;
      const lonR = lon * DEG2RAD;
      const cosAngle =
        sinCLat * Math.sin(latR) + cosCLat * Math.cos(latR) * Math.cos(lonR - cLonRad);
      return cosAngle >= -0.08;
    };

    const projectVisible = (lat: number, lon: number): { x: number; y: number } | null => {
      if (!isFrontFacing(lat, lon)) return null;
      const pt = map.project([lon, lat]);
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
      if (pt.x < -40 || pt.x > width + 40 || pt.y < -40 || pt.y > height + 40) return null;
      return { x: pt.x, y: pt.y };
    };

    const layers = activeLayersRef.current;
    const curData = dataRef.current;
    const selectedKey = getSelectedEntityKey(selectedEntityRef.current);
    const hitTargets: HitTarget[] = [];
    const cableHitTargets: HitTarget[] = [];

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

            // Register sparse hitboxes along visible cable segments inside viewport
            if (
              k % 6 === 0 &&
              pt.x >= 0 &&
              pt.x <= width &&
              pt.y >= 0 &&
              pt.y <= height
            ) {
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

          // Subtle glow pass + crisp primary stroke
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

    // 2. Earthquakes (concentric amber/crimson seismic pulse rings scaled by magnitude)
    if (layers.earthquakes && curData.earthquakes.length) {
      for (const q of curData.earthquakes) {
        const pt = projectVisible(q.lat, q.lon);
        if (!pt) continue;
        const mag = Math.max(0.5, Number.isFinite(q.mag) ? q.mag : 1);
        const r = Math.max(5.5, Math.min(22, 4 + mag * 1.8));
        const isMajor = mag >= 4.8;
        const ringColor = isMajor ? '#ef4444' : '#f59e0b';
        const outerFill = isMajor ? 'rgba(239, 68, 68, 0.22)' : 'rgba(245, 158, 11, 0.2)';

        ctx.save();
        // Outer seismic ring
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fillStyle = outerFill;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = ringColor;
        ctx.stroke();

        // Middle ring
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 0.62, 0, Math.PI * 2);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = isMajor ? '#fca5a5' : '#fde047';
        ctx.stroke();

        // Core epicenter dot
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(2.6, r * 0.28), 0, Math.PI * 2);
        ctx.fillStyle = isMajor ? '#ef4444' : '#f97316';
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();

        if (selectedKey === `earthquake:${q.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'earthquake', data: q } });
      }
    }

    // 3. Disasters / Volcanoes (orange/red triangle warning beacon)
    if (layers.disasters && curData.disasters.length) {
      for (const d of curData.disasters) {
        const pt = projectVisible(d.lat, d.lon);
        if (!pt) continue;
        const isVolcano = d.categoryId === 'volcanoes';
        const fill = isVolcano ? '#ef4444' : '#f97316';
        const stroke = '#fef08a';
        const r = 10;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fillStyle = isVolcano ? 'rgba(220, 38, 38, 0.25)' : 'rgba(249, 115, 22, 0.24)';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(8.5, 6.5);
        ctx.lineTo(-8.5, 6.5);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = stroke;
        ctx.stroke();

        // Inner exclamation dot
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-0.9, -4, 1.8, 5);
        ctx.beginPath();
        ctx.arc(0, 3.5, 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (selectedKey === `disaster:${d.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'disaster', data: d } });
      }
    }

    // 4. Maritime Chokepoints (golden anchor / diamond badge)
    if (layers.chokepoints && curData.chokepoints.length) {
      for (const c of curData.chokepoints) {
        const pt = projectVisible(c.lat, c.lon);
        if (!pt) continue;
        const r = 10;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.fillStyle = 'rgba(69, 26, 3, 0.92)';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#fbbf24';
        ctx.stroke();

        // Inner anchor cross/ring
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -3, 2, 0, Math.PI * 2);
        ctx.moveTo(0, -1);
        ctx.lineTo(0, 5.5);
        ctx.moveTo(-3.8, 1);
        ctx.lineTo(3.8, 1);
        ctx.stroke();
        ctx.restore();

        if (selectedKey === `chokepoint:${c.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'chokepoint', data: c } });
      }
    }

    // 5. Space Launches (rose rocket badge)
    if (layers.launches && curData.launches.length) {
      for (const l of curData.launches) {
        const pt = projectVisible(l.lat, l.lon);
        if (!pt) continue;
        const r = 10;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(49, 16, 47, 0.92)';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#f43f5e';
        ctx.stroke();

        // Rocket nose + plume
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(3.8, 2.5);
        ctx.lineTo(0, 1);
        ctx.lineTo(-3.8, 2.5);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(-2, 3);
        ctx.lineTo(0, 7);
        ctx.lineTo(2, 3);
        ctx.closePath();
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        ctx.restore();

        if (selectedKey === `launch:${l.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'launch', data: l } });
      }
    }

    // 6. Webcams (sky-blue camera dot)
    if (layers.webcams && curData.webcams.length) {
      for (const w of curData.webcams) {
        const pt = projectVisible(w.lat, w.lon);
        if (!pt) continue;
        const r = 8.5;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(8, 47, 73, 0.92)';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();

        // Camera body + lens
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(-4.5, -3, 6.2, 6);
        ctx.beginPath();
        ctx.moveTo(2, -1.8);
        ctx.lineTo(5, -3.5);
        ctx.lineTo(5, 3.5);
        ctx.lineTo(2, 1.8);
        ctx.closePath();
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.restore();

        if (selectedKey === `webcam:${w.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'webcam', data: w } });
      }
    }

    // 7. World Radio (violet radio wave badge)
    if (layers.radio_live && curData.radioStations.length) {
      for (const rad of curData.radioStations) {
        const pt = projectVisible(rad.lat, rad.lon);
        if (!pt) continue;
        const r = 8;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(59, 7, 100, 0.9)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#c084fc';
        ctx.stroke();

        ctx.strokeStyle = '#f3e8ff';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 1, 4.5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 1.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (selectedKey === `radio_live:${rad.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'radio_live', data: rad } });
      }
    }

    // 8. Live News 24/7 (crimson live TV badge with LIVE)
    if (layers.live_news && curData.liveNews.length) {
      ctx.font = '700 8px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const n of curData.liveNews) {
        const pt = projectVisible(n.lat, n.lon);
        if (!pt) continue;
        const r = 11;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.beginPath();
        ctx.roundRect(-14, -7.5, 28, 15, 4);
        ctx.fillStyle = 'rgba(185, 28, 28, 0.95)';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#fca5a5';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.fillText('LIVE', 0, 0.5);
        ctx.restore();

        if (selectedKey === `live_news:${n.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r + 2);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r: r + 2, entity: { kind: 'live_news', data: n } });
      }
    }

    // 9. Flights (rotated aircraft silhouettes: cyan commercial, gold military)
    if (layers.flights && curData.flights.length) {
      for (const f of curData.flights) {
        const pt = projectVisible(f.lat, f.lon);
        if (!pt) continue;
        const headingDeg = Number.isFinite(f.track) ? f.track : 0;
        const headingRad = (headingDeg - bearing) * DEG2RAD;
        const fill = f.mil ? '#fbbf24' : '#38bdf8';
        const stroke = f.mil ? '#78350f' : '#082f49';
        const scale = zoom > 7 ? 0.95 : zoom > 4 ? 0.8 : 0.68;
        const r = 10 * scale;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(headingRad);
        ctx.scale(scale, scale);

        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(2, -5);
        ctx.lineTo(10.5, 1);
        ctx.lineTo(10.5, 3.3);
        ctx.lineTo(2, 1.4);
        ctx.lineTo(1.6, 6.5);
        ctx.lineTo(5, 9.2);
        ctx.lineTo(5, 10.8);
        ctx.lineTo(0, 9.2);
        ctx.lineTo(-5, 10.8);
        ctx.lineTo(-5, 9.2);
        ctx.lineTo(-1.6, 6.5);
        ctx.lineTo(-2, 1.4);
        ctx.lineTo(-10.5, 3.3);
        ctx.lineTo(-10.5, 1);
        ctx.lineTo(-2, -5);
        ctx.closePath();

        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = stroke;
        ctx.stroke();
        ctx.restore();

        if (selectedKey === `flight:${f.hex}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r + 2);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r: Math.max(9, r), entity: { kind: 'flight', data: f } });
      }
    }

    // 10. Satellites & ISS (emerald satellite icon + gold larger ISS badge with subtle label ISS)
    if (layers.satellites && curData.satellites.length) {
      for (const s of curData.satellites) {
        const pt = projectVisible(s.lat, s.lon);
        if (!pt) continue;
        const r = s.isIss ? 13 : 8.5;

        ctx.save();
        ctx.translate(pt.x, pt.y);

        if (s.isIss) {
          // Gold ISS Badge + Solar Truss + ISS Label
          ctx.beginPath();
          ctx.arc(0, 0, 15, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#fbbf24';
          ctx.stroke();

          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(-7.5, 0);
          ctx.lineTo(7.5, 0);
          ctx.stroke();

          ctx.fillStyle = '#34d399';
          ctx.fillRect(-6.5, -4.5, 2.5, 9);
          ctx.fillRect(4, -4.5, 2.5, 9);

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = '#fde68a';
          ctx.fillText('ISS', 0, 14);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(6, 78, 59, 0.92)';
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = '#34d399';
          ctx.stroke();

          ctx.rotate(-Math.PI / 4);
          ctx.fillStyle = '#6ee7b7';
          ctx.fillRect(-6, -2, 3.5, 4);
          ctx.fillRect(2.5, -2, 3.5, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-1.5, -2.5, 3, 5);
        }

        ctx.restore();

        if (selectedKey === `satellite:${s.noradId}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'satellite', data: s } });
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

    const initialCam = useEarthStore.getState().cameraTarget;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: el,
        center: [initialCam.lon, initialCam.lat],
        zoom: initialCam.zoom,
        pitch: initialCam.pitch,
        bearing: initialCam.bearing ?? 0,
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

    map.on('style.load', markReady);
    map.on('load', () => {
      markReady();
      pushViewportTelemetry();
    });

    if (map.isStyleLoaded()) {
      markReady();
    }

    let rafViewport = 0;
    const syncViewport = () => {
      drawOverlay();
      if (rafViewport) return;
      rafViewport = window.requestAnimationFrame(() => {
        rafViewport = 0;
        pushViewportTelemetry();
      });
    };

    map.on('render', drawOverlay);
    map.on('move', syncViewport);

    // Double-click: smooth zoom-in (+1.5) centered on clicked point
    map.on('dblclick', (e: maplibregl.MapMouseEvent) => {
      e.preventDefault();
      map.easeTo({
        center: e.lngLat,
        zoom: Math.min(18, map.getZoom() + 1.5),
        duration: 450,
        essential: true,
      });
    });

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

    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      const hit = findHitTarget(e.point.x, e.point.y);
      map.getCanvas().style.cursor = hit ? 'pointer' : 'crosshair';
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      const hit = findHitTarget(e.point.x, e.point.y);
      if (hit) {
        setSelectedEntity(hit.entity);
      }
    });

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
      if (rafViewport) window.cancelAnimationFrame(rafViewport);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      hitTargetsRef.current = [];
      cableHitTargetsRef.current = [];
      setMapLoaded(false);
      map.remove();
      mapRef.current = null;
    };
  }, [clearCameraLock, drawOverlay, setSelectedEntity, setViewport]);

  // Redraw overlay immediately when any data slice, layer toggle, or selection changes
  useEffect(() => {
    if (!mapLoaded) return;
    drawOverlay();
  }, [mapLoaded, activeLayers, selectedEntity, data, drawOverlay]);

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

  // Smooth Inside-Cockpit View (pitch 74° forward along flight track) & Orbit Lock (live SGP4)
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
        pitch: 74,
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

    setVis('earth-terminator-fill', activeLayers.solar_terminator);
    setVis('earth-terminator-line', activeLayers.solar_terminator);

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
