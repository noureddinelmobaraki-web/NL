/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Default 60 FPS 3D Globe Engine powered by MapLibre GL JS (`projection: 'globe'`).
 * - Esri World Imagery satellite base + OpenFreeMap labels/boundaries overlay
 * - Pure-math Solar Terminator Day/Night polygon
 * - Crisp Canvas-registered tactical icons (planes, satellites, quakes, cables, media)
 * - Explicit `mapLoaded` React state + guaranteed GeoJSON/visibility flush
 * - GPU-accelerated CSS sensor filters (Optical / CRT / NVG / FLIR)
 * - Strictly removes WebGL context on unmount / engine switch
 */

import { useEffect, useMemo, useRef, useState } from 'react';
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

const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

const CLICKABLE_LAYERS = [
  'earth-flights-layer',
  'earth-flights-halo',
  'earth-satellites-layer',
  'earth-satellites-halo',
  'earth-earthquakes-layer',
  'earth-earthquakes-halo',
  'earth-disasters-layer',
  'earth-disasters-halo',
  'earth-launches-layer',
  'earth-launches-halo',
  'earth-chokepoints-layer',
  'earth-chokepoints-halo',
  'earth-webcams-layer',
  'earth-webcams-halo',
  'earth-live-news-layer',
  'earth-live-news-halo',
  'earth-radio-layer',
  'earth-radio-halo',
  'earth-cables-layer',
  'earth-cables-glow',
] as const;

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

function createCanvasIcon(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
): { width: number; height: number; data: Uint8Array } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  draw(ctx, size);
  const img = ctx.getImageData(0, 0, size, size);
  return {
    width: size,
    height: size,
    data: new Uint8Array(img.data.buffer),
  };
}

function drawBadgeBase(
  ctx: CanvasRenderingContext2D,
  c: number,
  r: number,
  fill: string,
  stroke: string,
) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

function drawAircraftSilhouette(
  ctx: CanvasRenderingContext2D,
  s: number,
  fill: string,
  stroke: string,
) {
  const c = s / 2;
  ctx.save();
  ctx.translate(c, c);
  ctx.shadowColor = fill;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  // Nose pointing UP (north = 0 deg)
  ctx.moveTo(0, -23);
  ctx.lineTo(4.2, -11);
  ctx.lineTo(23, 2);
  ctx.lineTo(23, 7);
  ctx.lineTo(4.5, 3);
  ctx.lineTo(3.5, 14);
  ctx.lineTo(11, 20);
  ctx.lineTo(11, 23.5);
  ctx.lineTo(0, 20);
  ctx.lineTo(-11, 23.5);
  ctx.lineTo(-11, 20);
  ctx.lineTo(-3.5, 14);
  ctx.lineTo(-4.5, 3);
  ctx.lineTo(-23, 7);
  ctx.lineTo(-23, 2);
  ctx.lineTo(-4.2, -11);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

function registerTacticalIcons(map: maplibregl.Map): void {
  const add = (
    name: string,
    draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  ) => {
    if (map.hasImage(name)) return;
    const icon = createCanvasIcon(64, draw);
    if (icon) {
      map.addImage(name, icon, { pixelRatio: 2 });
    }
  };

  // 1. Commercial Plane (cyan, rotated by heading)
  add('icon-plane', (ctx, s) => {
    drawAircraftSilhouette(ctx, s, '#38bdf8', '#082f49');
  });

  // 2. Military / Tactical Plane (amber/rose, rotated by heading)
  add('icon-plane-mil', (ctx, s) => {
    drawAircraftSilhouette(ctx, s, '#fbbf24', '#7f1d1d');
  });

  // 3. Orbital Satellite (emerald)
  add('icon-satellite', (ctx, s) => {
    const c = s / 2;
    drawBadgeBase(ctx, c, 24, 'rgba(6, 78, 59, 0.92)', '#34d399');
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#6ee7b7';
    ctx.fillRect(-19, -5.5, 11, 11);
    ctx.fillRect(8, -5.5, 11, 11);
    ctx.strokeStyle = '#ecfdf5';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-19, -5.5, 11, 11);
    ctx.strokeRect(8, -5.5, 11, 11);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-5, -6, 10, 12);
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, 13);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  });

  // 4. International Space Station (gold/emerald)
  add('icon-iss', (ctx, s) => {
    const c = s / 2;
    drawBadgeBase(ctx, c, 26, 'rgba(20, 40, 32, 0.95)', '#fbbf24');
    ctx.save();
    ctx.translate(c, c);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-21, 0);
    ctx.lineTo(21, 0);
    ctx.stroke();
    ctx.fillStyle = '#34d399';
    ctx.fillRect(-19, -12, 6, 24);
    ctx.fillRect(-11, -10, 5, 20);
    ctx.fillRect(6, -10, 5, 20);
    ctx.fillRect(13, -12, 6, 24);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // 5. Earthquake seismic pulse ring (crimson/amber)
  add('icon-quake', (ctx, s) => {
    const c = s / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, 26, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.92)';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(c, c, 17, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.42)';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#f97316';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(c, c, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  });

  // 6. Disaster / Volcano flame marker (orange)
  add('icon-disaster', (ctx, s) => {
    const c = s / 2;
    drawBadgeBase(ctx, c, 24, 'rgba(124, 45, 18, 0.94)', '#fb923c');
    ctx.save();
    ctx.translate(c, c);
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.bezierCurveTo(10, -5, 13, 4, 8, 12);
    ctx.bezierCurveTo(4, 16, -4, 16, -8, 12);
    ctx.bezierCurveTo(-13, 4, -9, -5, 0, -15);
    ctx.closePath();
    ctx.fillStyle = '#f97316';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.bezierCurveTo(5, 2, 6, 8, 0, 12);
    ctx.bezierCurveTo(-6, 8, -5, 2, 0, -4);
    ctx.closePath();
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.restore();
  });

  // 7. Public Webcam (sky-blue camera)
  add('icon-webcam', (ctx, s) => {
    const c = s / 2;
    drawBadgeBase(ctx, c, 23, 'rgba(8, 47, 73, 0.94)', '#38bdf8');
    ctx.save();
    ctx.translate(c, c);
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.roundRect(-13, -9, 19, 18, 4);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, -5);
    ctx.lineTo(15, -10);
    ctx.lineTo(15, 10);
    ctx.lineTo(6, 5);
    ctx.closePath();
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-4, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.restore();
  });

  // 8. Live News TV (red broadcast)
  add('icon-news', (ctx, s) => {
    const c = s / 2;
    drawBadgeBase(ctx, c, 24, 'rgba(153, 27, 27, 0.95)', '#f87171');
    ctx.save();
    ctx.translate(c, c);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, -13);
    ctx.lineTo(0, -7);
    ctx.lineTo(6, -13);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(-13, -7, 26, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(6, 2.5);
    ctx.lineTo(-4, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // 9. World Radio Tower (purple)
  add('icon-radio', (ctx, s) => {
    const c = s / 2;
    drawBadgeBase(ctx, c, 23, 'rgba(59, 7, 100, 0.94)', '#c084fc');
    ctx.save();
    ctx.translate(c, c);
    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -4, 7, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -4, 12.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(-8, 14);
    ctx.lineTo(8, 14);
    ctx.closePath();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  });

  // 10. Maritime Chokepoint (gold anchor)
  add('icon-chokepoint', (ctx, s) => {
    const c = s / 2;
    drawBadgeBase(ctx, c, 24, 'rgba(69, 26, 3, 0.95)', '#fbbf24');
    ctx.save();
    ctx.translate(c, c);
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -11, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(0, 13);
    ctx.moveTo(-8, -2);
    ctx.lineTo(8, -2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 3, 11, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();
  });

  // 11. Space Launch (white rocket)
  add('icon-launch', (ctx, s) => {
    const c = s / 2;
    drawBadgeBase(ctx, c, 24, 'rgba(30, 27, 75, 0.95)', '#f43f5e');
    ctx.save();
    ctx.translate(c, c);
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(8, -6, 6, 8);
    ctx.lineTo(-6, 8);
    ctx.quadraticCurveTo(-8, -6, 0, -16);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(-6, 2);
    ctx.lineTo(-12, 10);
    ctx.lineTo(-5, 9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, 2);
    ctx.lineTo(12, 10);
    ctx.lineTo(5, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-3.5, 9);
    ctx.lineTo(0, 17);
    ctx.lineTo(3.5, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -3, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

export function MapLibreGlobeEngine({ data }: MapLibreGlobeEngineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const layersReadyRef = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  const [mapLoaded, setMapLoaded] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const sensorMode = useEarthStore((s) => s.sensorMode);
  const activeLayers = useEarthStore((s) => s.activeLayers);
  const cameraTarget = useEarthStore((s) => s.cameraTarget);
  const cameraLock = useEarthStore((s) => s.cameraLock);
  const setViewport = useEarthStore((s) => s.setViewport);
  const setSelectedEntity = useEarthStore((s) => s.setSelectedEntity);
  const clearCameraLock = useEarthStore((s) => s.clearCameraLock);

  const lastCameraSeqRef = useRef<number>(cameraTarget.seq);

  // Build GeoJSON collections memoized per data slice
  const flightsGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.flights.map((f) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [f.lon, f.lat] },
        properties: {
          id: f.hex,
          callsign: f.flight || f.hex,
          heading: Number.isFinite(f.track) ? f.track : 0,
          track: Number.isFinite(f.track) ? f.track : 0,
          mil: f.mil ? 1 : 0,
        },
      })),
    }),
    [data.flights],
  );

  const satellitesGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.satellites.map((s) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
        properties: {
          id: String(s.noradId),
          name: s.name,
          isIss: s.isIss ? 1 : 0,
        },
      })),
    }),
    [data.satellites],
  );

  const earthquakesGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.earthquakes.map((q) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [q.lon, q.lat] },
        properties: {
          id: q.id,
          mag: Math.max(0.5, Number.isFinite(q.mag) ? q.mag : 1),
          place: q.place,
        },
      })),
    }),
    [data.earthquakes],
  );

  const disastersGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.disasters.map((d) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [d.lon, d.lat] },
        properties: {
          id: d.id,
          title: d.title,
          isVolcano: d.categoryId === 'volcanoes' ? 1 : 0,
        },
      })),
    }),
    [data.disasters],
  );

  const chokepointsGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.chokepoints.map((c) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
        properties: {
          id: c.id,
          name: c.name,
        },
      })),
    }),
    [data.chokepoints],
  );

  const launchesGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.launches.map((l) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [l.lon, l.lat] },
        properties: {
          id: l.id,
          name: l.name,
        },
      })),
    }),
    [data.launches],
  );

  const webcamsGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.webcams.map((w) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [w.lon, w.lat] },
        properties: {
          id: w.id,
          title: w.title,
        },
      })),
    }),
    [data.webcams],
  );

  const liveNewsGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.liveNews.map((n) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [n.lon, n.lat] },
        properties: {
          id: n.id,
          name: n.name,
        },
      })),
    }),
    [data.liveNews],
  );

  const radioGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: data.radioStations.map((r) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
        properties: {
          id: r.id,
          name: r.name,
        },
      })),
    }),
    [data.radioStations],
  );

  const geoSnapshotRef = useRef({
    solarTerminator: data.solarTerminator,
    cables: data.cablesGeoJson ?? EMPTY_FC,
    flights: flightsGeoJson,
    satellites: satellitesGeoJson,
    earthquakes: earthquakesGeoJson,
    disasters: disastersGeoJson,
    chokepoints: chokepointsGeoJson,
    launches: launchesGeoJson,
    webcams: webcamsGeoJson,
    liveNews: liveNewsGeoJson,
    radio: radioGeoJson,
  });
  geoSnapshotRef.current = {
    solarTerminator: data.solarTerminator,
    cables: data.cablesGeoJson ?? EMPTY_FC,
    flights: flightsGeoJson,
    satellites: satellitesGeoJson,
    earthquakes: earthquakesGeoJson,
    disasters: disastersGeoJson,
    chokepoints: chokepointsGeoJson,
    launches: launchesGeoJson,
    webcams: webcamsGeoJson,
    liveNews: liveNewsGeoJson,
    radio: radioGeoJson,
  };

  // Initialize MapLibre GL 3D Globe once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    layersReadyRef.current = false;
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

    const setupTacticalSourcesAndLayers = () => {
      if (disposed || layersReadyRef.current) return;
      layersReadyRef.current = true;

      try {
        registerTacticalIcons(map);
      } catch (e) {
        console.warn('Earth icon registration skip:', e);
      }

      const snap = geoSnapshotRef.current;
      const curLayers = useEarthStore.getState().activeLayers;
      const vis = (enabled: boolean): 'visible' | 'none' => (enabled ? 'visible' : 'none');

      const ensureGeoSource = (id: string, geo: GeoJSON.FeatureCollection) => {
        try {
          if (!map.getSource(id)) {
            map.addSource(id, { type: 'geojson', data: geo });
          } else {
            const src = map.getSource(id) as maplibregl.GeoJSONSource;
            if (typeof src.setData === 'function') src.setData(geo);
          }
        } catch (e) {
          console.warn('Earth layer skip:', id, e);
        }
      };

      ensureGeoSource('earth-cables', snap.cables);
      ensureGeoSource('earth-chokepoints', snap.chokepoints);
      ensureGeoSource('earth-earthquakes', snap.earthquakes);
      ensureGeoSource('earth-disasters', snap.disasters);
      ensureGeoSource('earth-launches', snap.launches);
      ensureGeoSource('earth-satellites', snap.satellites);
      ensureGeoSource('earth-flights', snap.flights);
      ensureGeoSource('earth-webcams', snap.webcams);
      ensureGeoSource('earth-live-news', snap.liveNews);
      ensureGeoSource('earth-radio', snap.radio);

      const ensureLayer = (spec: maplibregl.LayerSpecification) => {
        try {
          if (!map.getLayer(spec.id)) {
            map.addLayer(spec);
          }
        } catch (e) {
          console.warn('Earth layer skip:', spec.id, e);
        }
      };

      // 1. Submarine Cables (glowing cyan under-halo + bright crisp line)
      ensureLayer({
        id: 'earth-cables-glow',
        type: 'line',
        source: 'earth-cables',
        layout: { visibility: vis(curLayers.cables), 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#22d3ee'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 3.6, 6, 6.5],
          'line-blur': 3,
          'line-opacity': 0.34,
        },
      });
      ensureLayer({
        id: 'earth-cables-layer',
        type: 'line',
        source: 'earth-cables',
        layout: { visibility: vis(curLayers.cables), 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#22d3ee'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.4, 6, 2.8],
          'line-opacity': 0.85,
        },
      });

      // 2. Maritime Chokepoints
      ensureLayer({
        id: 'earth-chokepoints-halo',
        type: 'circle',
        source: 'earth-chokepoints',
        layout: { visibility: vis(curLayers.chokepoints) },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 9, 6, 14, 12, 18],
          'circle-color': 'rgba(251, 191, 36, 0.26)',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': 'rgba(251, 191, 36, 0.85)',
        },
      });
      ensureLayer({
        id: 'earth-chokepoints-layer',
        type: 'symbol',
        source: 'earth-chokepoints',
        layout: {
          visibility: vis(curLayers.chokepoints),
          'icon-image': 'icon-chokepoint',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.62, 5, 0.82, 12, 1.05],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // 3. Earthquakes (pulsing magnitude-scaled halo + seismic ring icon)
      ensureLayer({
        id: 'earth-earthquakes-halo',
        type: 'circle',
        source: 'earth-earthquakes',
        layout: { visibility: vis(curLayers.earthquakes) },
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['get', 'mag'],
            1,
            5.5,
            3.5,
            9,
            5.5,
            15,
            8,
            24,
          ],
          'circle-color': [
            'interpolate',
            ['linear'],
            ['get', 'mag'],
            1.5,
            'rgba(250, 204, 21, 0.45)',
            4,
            'rgba(249, 115, 22, 0.55)',
            6,
            'rgba(239, 68, 68, 0.68)',
          ],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#fef08a',
        },
      });
      ensureLayer({
        id: 'earth-earthquakes-layer',
        type: 'symbol',
        source: 'earth-earthquakes',
        layout: {
          visibility: vis(curLayers.earthquakes),
          'icon-image': 'icon-quake',
          'icon-size': [
            'interpolate',
            ['linear'],
            ['get', 'mag'],
            1,
            0.46,
            4,
            0.68,
            6,
            0.96,
            8,
            1.28,
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // 4. Disasters & Volcanoes
      ensureLayer({
        id: 'earth-disasters-halo',
        type: 'circle',
        source: 'earth-disasters',
        layout: { visibility: vis(curLayers.disasters) },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 7.5, 6, 11.5, 12, 15],
          'circle-color': [
            'case',
            ['==', ['get', 'isVolcano'], 1],
            'rgba(220, 38, 38, 0.38)',
            'rgba(249, 115, 22, 0.34)',
          ],
          'circle-stroke-width': 1.4,
          'circle-stroke-color': '#fdba74',
        },
      });
      ensureLayer({
        id: 'earth-disasters-layer',
        type: 'symbol',
        source: 'earth-disasters',
        layout: {
          visibility: vis(curLayers.disasters),
          'icon-image': 'icon-disaster',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.56, 5, 0.78, 12, 1.0],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // 5. Space Launches
      ensureLayer({
        id: 'earth-launches-halo',
        type: 'circle',
        source: 'earth-launches',
        layout: { visibility: vis(curLayers.launches) },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 9, 6, 13, 12, 17],
          'circle-color': 'rgba(244, 63, 94, 0.3)',
          'circle-stroke-width': 1.6,
          'circle-stroke-color': '#fda4af',
        },
      });
      ensureLayer({
        id: 'earth-launches-layer',
        type: 'symbol',
        source: 'earth-launches',
        layout: {
          visibility: vis(curLayers.launches),
          'icon-image': 'icon-launch',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.62, 5, 0.85, 12, 1.1],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // 6. Live Satellites & ISS
      ensureLayer({
        id: 'earth-satellites-halo',
        type: 'circle',
        source: 'earth-satellites',
        layout: { visibility: vis(curLayers.satellites) },
        paint: {
          'circle-radius': [
            'case',
            ['==', ['get', 'isIss'], 1],
            14,
            ['interpolate', ['linear'], ['zoom'], 1, 7, 6, 10, 12, 13],
          ],
          'circle-color': [
            'case',
            ['==', ['get', 'isIss'], 1],
            'rgba(251, 191, 36, 0.34)',
            'rgba(16, 185, 129, 0.28)',
          ],
          'circle-stroke-width': ['case', ['==', ['get', 'isIss'], 1], 2.2, 1.3],
          'circle-stroke-color': ['case', ['==', ['get', 'isIss'], 1], '#fde68a', '#34d399'],
        },
      });
      ensureLayer({
        id: 'earth-satellites-layer',
        type: 'symbol',
        source: 'earth-satellites',
        layout: {
          visibility: vis(curLayers.satellites),
          'icon-image': ['case', ['==', ['get', 'isIss'], 1], 'icon-iss', 'icon-satellite'],
          'icon-size': [
            'case',
            ['==', ['get', 'isIss'], 1],
            0.96,
            ['interpolate', ['linear'], ['zoom'], 1, 0.58, 5, 0.78, 12, 0.98],
          ],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // 7. Live Aviation Flights (circle halo + heading-rotated aircraft silhouette)
      ensureLayer({
        id: 'earth-flights-halo',
        type: 'circle',
        source: 'earth-flights',
        layout: { visibility: vis(curLayers.flights) },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 6.5, 6, 9.5, 12, 13],
          'circle-color': [
            'case',
            ['==', ['get', 'mil'], 1],
            'rgba(251, 191, 36, 0.34)',
            'rgba(56, 189, 248, 0.28)',
          ],
          'circle-stroke-width': 1.2,
          'circle-stroke-color': [
            'case',
            ['==', ['get', 'mil'], 1],
            '#fbbf24',
            '#7dd3fc',
          ],
        },
      });
      ensureLayer({
        id: 'earth-flights-layer',
        type: 'symbol',
        source: 'earth-flights',
        layout: {
          visibility: vis(curLayers.flights),
          'icon-image': ['case', ['==', ['get', 'mil'], 1], 'icon-plane-mil', 'icon-plane'],
          'icon-rotate': ['get', 'heading'],
          'icon-rotation-alignment': 'map',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.58, 5, 0.78, 12, 1.05],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // 8. Public Live Webcams
      ensureLayer({
        id: 'earth-webcams-halo',
        type: 'circle',
        source: 'earth-webcams',
        layout: { visibility: vis(curLayers.webcams) },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 7.5, 6, 11, 12, 15],
          'circle-color': 'rgba(56, 189, 248, 0.3)',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#7dd3fc',
        },
      });
      ensureLayer({
        id: 'earth-webcams-layer',
        type: 'symbol',
        source: 'earth-webcams',
        layout: {
          visibility: vis(curLayers.webcams),
          'icon-image': 'icon-webcam',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.58, 5, 0.78, 12, 1.0],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // 9. Live News TV Broadcasts
      ensureLayer({
        id: 'earth-live-news-halo',
        type: 'circle',
        source: 'earth-live-news',
        layout: { visibility: vis(curLayers.live_news) },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 8.5, 6, 12.5, 12, 16],
          'circle-color': 'rgba(239, 68, 68, 0.34)',
          'circle-stroke-width': 1.6,
          'circle-stroke-color': '#fca5a5',
        },
      });
      ensureLayer({
        id: 'earth-live-news-layer',
        type: 'symbol',
        source: 'earth-live-news',
        layout: {
          visibility: vis(curLayers.live_news),
          'icon-image': 'icon-news',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.62, 5, 0.84, 12, 1.05],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // 10. World Radio Stations
      ensureLayer({
        id: 'earth-radio-halo',
        type: 'circle',
        source: 'earth-radio',
        layout: { visibility: vis(curLayers.radio_live) },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 7, 6, 10.5, 12, 14],
          'circle-color': 'rgba(168, 85, 247, 0.3)',
          'circle-stroke-width': 1.4,
          'circle-stroke-color': '#d8b4fe',
        },
      });
      ensureLayer({
        id: 'earth-radio-layer',
        type: 'symbol',
        source: 'earth-radio',
        layout: {
          visibility: vis(curLayers.radio_live),
          'icon-image': 'icon-radio',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.56, 5, 0.76, 12, 0.98],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      setMapLoaded(true);
      map.triggerRepaint();

      // Mount optional OpenFreeMap boundaries/labels asynchronously AFTER tactical layers are already live
      if (ofmOverlayTimer === null) {
        ofmOverlayTimer = window.setTimeout(() => {
          ofmOverlayTimer = null;
          mountOptionalOpenFreeMapOverlay();
        }, 120);
      }
    };

    // Attach to both style.load (instant, never blocked by slow remote vector tiles) and load
    map.on('style.load', setupTacticalSourcesAndLayers);
    map.on('load', () => {
      setupTacticalSourcesAndLayers();
      setMapLoaded(true);
      const center = map.getCenter();
      const zoom = map.getZoom();
      setViewport({
        lat: Number(center.lat.toFixed(4)),
        lon: Number(center.lng.toFixed(4)),
        zoom: Number(zoom.toFixed(2)),
        altitudeKm: estimateAltitudeKmFromZoom(zoom),
      });
    });

    // Eliminate synchronous style.load race when inline raster+geojson style is already loaded
    if (map.isStyleLoaded()) {
      setupTacticalSourcesAndLayers();
    }

    let rafViewport = 0;
    const syncViewport = () => {
      if (rafViewport) return;
      rafViewport = window.requestAnimationFrame(() => {
        rafViewport = 0;
        const center = map.getCenter();
        const zoom = map.getZoom();
        setViewport({
          lat: Number(center.lat.toFixed(4)),
          lon: Number(center.lng.toFixed(4)),
          zoom: Number(zoom.toFixed(2)),
          altitudeKm: estimateAltitudeKmFromZoom(zoom),
        });
      });
    };

    map.on('move', syncViewport);

    // Cancel Cockpit View / Orbit Lock immediately when user manually drags or rotates the globe
    const releaseLockOnUserDrag = (ev: { originalEvent?: Event }) => {
      if (ev && ev.originalEvent && useEarthStore.getState().cameraLock) {
        clearCameraLock();
      }
    };
    map.on('dragstart', releaseLockOnUserDrag);
    map.on('rotatestart', releaseLockOnUserDrag);

    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      if (!layersReadyRef.current) return;
      const existingLayers = CLICKABLE_LAYERS.filter((id) => Boolean(map.getLayer(id)));
      if (!existingLayers.length) return;
      const hits = map.queryRenderedFeatures(e.point, { layers: existingLayers });
      map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : 'crosshair';
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      if (!layersReadyRef.current) return;
      const existingLayers = CLICKABLE_LAYERS.filter((id) => Boolean(map.getLayer(id)));
      if (!existingLayers.length) return;
      const bbox: [maplibregl.PointLike, maplibregl.PointLike] = [
        [e.point.x - 6, e.point.y - 6],
        [e.point.x + 6, e.point.y + 6],
      ];
      const hits = map.queryRenderedFeatures(bbox, { layers: existingLayers });
      if (!hits.length) return;
      const top = hits[0];
      const layerId = top.layer.id;
      const propId = String(top.properties?.id ?? '');
      const cur = dataRef.current;

      let entity: EarthEntity | null = null;
      if (layerId === 'earth-flights-layer' || layerId === 'earth-flights-halo') {
        const item = cur.flights.find((x) => x.hex === propId);
        if (item) entity = { kind: 'flight', data: item };
      } else if (layerId === 'earth-satellites-layer' || layerId === 'earth-satellites-halo') {
        const item = cur.satellites.find((x) => String(x.noradId) === propId);
        if (item) entity = { kind: 'satellite', data: item };
      } else if (layerId === 'earth-earthquakes-layer' || layerId === 'earth-earthquakes-halo') {
        const item = cur.earthquakes.find((x) => x.id === propId);
        if (item) entity = { kind: 'earthquake', data: item };
      } else if (layerId === 'earth-disasters-layer' || layerId === 'earth-disasters-halo') {
        const item = cur.disasters.find((x) => x.id === propId);
        if (item) entity = { kind: 'disaster', data: item };
      } else if (layerId === 'earth-launches-layer' || layerId === 'earth-launches-halo') {
        const item = cur.launches.find((x) => x.id === propId);
        if (item) entity = { kind: 'launch', data: item };
      } else if (layerId === 'earth-chokepoints-layer' || layerId === 'earth-chokepoints-halo') {
        const item = cur.chokepoints.find((x) => x.id === propId);
        if (item) entity = { kind: 'chokepoint', data: item };
      } else if (layerId === 'earth-webcams-layer' || layerId === 'earth-webcams-halo') {
        const item = cur.webcams.find((x) => x.id === propId);
        if (item) entity = { kind: 'webcam', data: item };
      } else if (layerId === 'earth-live-news-layer' || layerId === 'earth-live-news-halo') {
        const item = cur.liveNews.find((x) => x.id === propId);
        if (item) entity = { kind: 'live_news', data: item };
      } else if (layerId === 'earth-radio-layer' || layerId === 'earth-radio-halo') {
        const item = cur.radioStations.find((x) => x.id === propId);
        if (item) entity = { kind: 'radio_live', data: item };
      } else if (layerId === 'earth-cables-layer' || layerId === 'earth-cables-glow') {
        entity = {
          kind: 'cable',
          data: {
            id: String(top.properties?.id || top.properties?.name || 'cable'),
            name: String(top.properties?.name || 'كابل ألياف ضوئية بحري'),
            color: typeof top.properties?.color === 'string' ? top.properties.color : '#22d3ee',
            lat: Number(e.lngLat.lat.toFixed(4)),
            lon: Number(e.lngLat.lng.toFixed(4)),
          },
        };
      }

      if (entity) {
        setSelectedEntity(entity);
      }
    });

    return () => {
      disposed = true;
      if (ofmOverlayTimer !== null) {
        window.clearTimeout(ofmOverlayTimer);
        ofmOverlayTimer = null;
      }
      if (rafViewport) window.cancelAnimationFrame(rafViewport);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      layersReadyRef.current = false;
      setMapLoaded(false);
      map.remove();
      mapRef.current = null;
    };
  }, [clearCameraLock, setSelectedEntity, setViewport]);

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

  // Smooth Cockpit View (aircraft Dead Reckoning) & Satellite Orbit Lock (live SGP4)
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
        pitch: 72,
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

  // Unified reactive flush: sync ALL GeoJSON sources, visibility, and weather radar whenever mapLoaded OR any data/toggle updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    const setSrc = (id: string, geo: GeoJSON.FeatureCollection) => {
      const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (src && typeof src.setData === 'function') {
        src.setData(geo);
      }
    };

    const setVis = (layerId: string, visible: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
      }
    };

    setSrc('earth-terminator', data.solarTerminator);
    setSrc('earth-flights', flightsGeoJson);
    setSrc('earth-satellites', satellitesGeoJson);
    setSrc('earth-earthquakes', earthquakesGeoJson);
    setSrc('earth-disasters', disastersGeoJson);
    setSrc('earth-cables', data.cablesGeoJson ?? EMPTY_FC);
    setSrc('earth-chokepoints', chokepointsGeoJson);
    setSrc('earth-launches', launchesGeoJson);
    setSrc('earth-webcams', webcamsGeoJson);
    setSrc('earth-live-news', liveNewsGeoJson);
    setSrc('earth-radio', radioGeoJson);

    setVis('earth-terminator-fill', activeLayers.solar_terminator);
    setVis('earth-terminator-line', activeLayers.solar_terminator);

    setVis('earth-cables-glow', activeLayers.cables);
    setVis('earth-cables-layer', activeLayers.cables);

    setVis('earth-chokepoints-halo', activeLayers.chokepoints);
    setVis('earth-chokepoints-layer', activeLayers.chokepoints);

    setVis('earth-earthquakes-halo', activeLayers.earthquakes);
    setVis('earth-earthquakes-layer', activeLayers.earthquakes);

    setVis('earth-disasters-halo', activeLayers.disasters);
    setVis('earth-disasters-layer', activeLayers.disasters);

    setVis('earth-launches-halo', activeLayers.launches);
    setVis('earth-launches-layer', activeLayers.launches);

    setVis('earth-satellites-halo', activeLayers.satellites);
    setVis('earth-satellites-layer', activeLayers.satellites);

    setVis('earth-flights-halo', activeLayers.flights);
    setVis('earth-flights-layer', activeLayers.flights);

    setVis('earth-webcams-halo', activeLayers.webcams);
    setVis('earth-webcams-layer', activeLayers.webcams);

    setVis('earth-live-news-halo', activeLayers.live_news);
    setVis('earth-live-news-layer', activeLayers.live_news);

    setVis('earth-radio-halo', activeLayers.radio_live);
    setVis('earth-radio-layer', activeLayers.radio_live);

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
  }, [
    mapLoaded,
    activeLayers,
    data.solarTerminator,
    data.cablesGeoJson,
    data.weatherRadar,
    flightsGeoJson,
    satellitesGeoJson,
    earthquakesGeoJson,
    disastersGeoJson,
    chokepointsGeoJson,
    launchesGeoJson,
    webcamsGeoJson,
    liveNewsGeoJson,
    radioGeoJson,
  ]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#04070f]">
      <div
        ref={containerRef}
        className="h-full w-full transition-[filter] duration-200 will-change-[filter]"
        style={{ filter: getSensorFilterStyle(sensorMode) }}
      />

      {/* Lightweight GPU sensor visual overlays (zero canvas overhead) */}
      {sensorMode === 'nvg' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(2, 24, 10, 0.72) 100%)',
          }}
        />
      )}

      {sensorMode === 'crt' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 1px, transparent 1px, transparent 3px)',
          }}
        />
      )}

      {sensorMode === 'flir' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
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
