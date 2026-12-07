/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Default 60 FPS 3D Globe Engine powered by MapLibre GL JS (`projection: 'globe'`).
 * - Esri World Imagery satellite base + OpenFreeMap labels/boundaries overlay
 * - Pure-math Solar Terminator Day/Night polygon
 * - Lightweight WebGL GeoJSON layers + RainViewer radar (maxzoom: 7)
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
  'earth-satellites-layer',
  'earth-earthquakes-layer',
  'earth-disasters-layer',
  'earth-launches-layer',
  'earth-chokepoints-layer',
  'earth-webcams-layer',
  'earth-live-news-layer',
  'earth-radio-layer',
  'earth-cables-layer',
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

export function MapLibreGlobeEngine({ data }: MapLibreGlobeEngineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isLoadedRef = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;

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
          track: f.track,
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
          mag: Math.max(0.5, q.mag),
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

  // Initialize MapLibre GL 3D Globe once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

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
            'openfreemap-planet': {
              type: 'vector',
              url: 'https://tiles.openfreemap.org/planet',
            },
            'earth-terminator': { type: 'geojson', data: dataRef.current.solarTerminator },
            'earth-cables': { type: 'geojson', data: EMPTY_FC },
            'earth-chokepoints': { type: 'geojson', data: EMPTY_FC },
            'earth-earthquakes': { type: 'geojson', data: EMPTY_FC },
            'earth-disasters': { type: 'geojson', data: EMPTY_FC },
            'earth-launches': { type: 'geojson', data: EMPTY_FC },
            'earth-satellites': { type: 'geojson', data: EMPTY_FC },
            'earth-flights': { type: 'geojson', data: EMPTY_FC },
            'earth-webcams': { type: 'geojson', data: EMPTY_FC },
            'earth-live-news': { type: 'geojson', data: EMPTY_FC },
            'earth-radio': { type: 'geojson', data: EMPTY_FC },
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
              id: 'ofm-boundaries',
              type: 'line',
              source: 'openfreemap-planet',
              'source-layer': 'boundary',
              filter: ['<=', ['get', 'admin_level'], 2],
              paint: {
                'line-color': 'rgba(148, 197, 255, 0.34)',
                'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.6, 6, 1.2],
              },
            },
            {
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
            },
            {
              id: 'ofm-place-labels',
              type: 'symbol',
              source: 'openfreemap-planet',
              'source-layer': 'place',
              filter: ['in', ['get', 'class'], ['literal', ['country', 'city', 'state']]],
              layout: {
                'text-field': ['coalesce', ['get', 'name:ar'], ['get', 'name:en'], ['get', 'name']],
                'text-font': ['Noto Sans Regular'],
                'text-size': [
                  'match',
                  ['get', 'class'],
                  'country',
                  12,
                  'city',
                  10.5,
                  9.5,
                ],
                'text-max-width': 8,
              },
              paint: {
                'text-color': 'rgba(241, 245, 249, 0.9)',
                'text-halo-color': 'rgba(4, 7, 15, 0.85)',
                'text-halo-width': 1.2,
              },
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
            {
              id: 'earth-cables-layer',
              type: 'line',
              source: 'earth-cables',
              layout: { visibility: 'none' },
              paint: {
                'line-color': ['coalesce', ['get', 'color'], '#22d3ee'],
                'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1, 6, 2.2],
                'line-opacity': 0.78,
              },
            },
            {
              id: 'earth-chokepoints-layer',
              type: 'circle',
              source: 'earth-chokepoints',
              layout: { visibility: 'none' },
              paint: {
                'circle-radius': 7,
                'circle-color': '#38bdf8',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#082f49',
                'circle-opacity': 0.92,
              },
            },
            {
              id: 'earth-earthquakes-layer',
              type: 'circle',
              source: 'earth-earthquakes',
              paint: {
                'circle-radius': [
                  'interpolate',
                  ['linear'],
                  ['get', 'mag'],
                  1,
                  3.5,
                  4,
                  7,
                  6,
                  13,
                  8,
                  20,
                ],
                'circle-color': [
                  'interpolate',
                  ['linear'],
                  ['get', 'mag'],
                  2,
                  '#facc15',
                  4.5,
                  '#f97316',
                  6,
                  '#ef4444',
                ],
                'circle-opacity': 0.82,
                'circle-stroke-width': 1.2,
                'circle-stroke-color': '#ffffff',
              },
            },
            {
              id: 'earth-disasters-layer',
              type: 'circle',
              source: 'earth-disasters',
              layout: { visibility: 'none' },
              paint: {
                'circle-radius': ['case', ['==', ['get', 'isVolcano'], 1], 7.5, 6],
                'circle-color': ['case', ['==', ['get', 'isVolcano'], 1], '#dc2626', '#fb923c'],
                'circle-stroke-width': 1.5,
                'circle-stroke-color': '#fff7ed',
              },
            },
            {
              id: 'earth-launches-layer',
              type: 'circle',
              source: 'earth-launches',
              layout: { visibility: 'none' },
              paint: {
                'circle-radius': 7.5,
                'circle-color': '#f43f5e',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffffff',
              },
            },
            {
              id: 'earth-satellites-layer',
              type: 'circle',
              source: 'earth-satellites',
              layout: { visibility: 'none' },
              paint: {
                'circle-radius': ['case', ['==', ['get', 'isIss'], 1], 8.5, 4],
                'circle-color': ['case', ['==', ['get', 'isIss'], 1], '#fbbf24', '#a78bfa'],
                'circle-stroke-width': ['case', ['==', ['get', 'isIss'], 1], 2.2, 1],
                'circle-stroke-color': '#ffffff',
              },
            },
            {
              id: 'earth-flights-layer',
              type: 'circle',
              source: 'earth-flights',
              layout: { visibility: 'none' },
              paint: {
                'circle-radius': ['case', ['==', ['get', 'mil'], 1], 6, 4.5],
                'circle-color': ['case', ['==', ['get', 'mil'], 1], '#f43f5e', '#06b6d4'],
                'circle-stroke-width': 1.2,
                'circle-stroke-color': '#042f2e',
              },
            },
            {
              id: 'earth-webcams-layer',
              type: 'circle',
              source: 'earth-webcams',
              layout: { visibility: 'none' },
              paint: {
                'circle-radius': 6,
                'circle-color': '#10b981',
                'circle-stroke-width': 1.5,
                'circle-stroke-color': '#ecfdf5',
              },
            },
            {
              id: 'earth-live-news-layer',
              type: 'circle',
              source: 'earth-live-news',
              layout: { visibility: 'none' },
              paint: {
                'circle-radius': 7,
                'circle-color': '#ef4444',
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffffff',
              },
            },
            {
              id: 'earth-radio-layer',
              type: 'circle',
              source: 'earth-radio',
              layout: { visibility: 'none' },
              paint: {
                'circle-radius': 5,
                'circle-color': '#818cf8',
                'circle-stroke-width': 1.2,
                'circle-stroke-color': '#eef2ff',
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

    map.on('load', () => {
      isLoadedRef.current = true;
      // Trigger initial viewport telemetry
      const center = map.getCenter();
      const zoom = map.getZoom();
      setViewport({
        lat: Number(center.lat.toFixed(4)),
        lon: Number(center.lng.toFixed(4)),
        zoom: Number(zoom.toFixed(2)),
        altitudeKm: estimateAltitudeKmFromZoom(zoom),
      });
    });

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
      if (!isLoadedRef.current) return;
      const existingLayers = CLICKABLE_LAYERS.filter((id) => Boolean(map.getLayer(id)));
      const hits = map.queryRenderedFeatures(e.point, { layers: existingLayers });
      map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : 'crosshair';
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      if (!isLoadedRef.current) return;
      const existingLayers = CLICKABLE_LAYERS.filter((id) => Boolean(map.getLayer(id)));
      const hits = map.queryRenderedFeatures(e.point, { layers: existingLayers });
      if (!hits.length) return;
      const top = hits[0];
      const layerId = top.layer.id;
      const propId = String(top.properties?.id ?? '');
      const cur = dataRef.current;

      let entity: EarthEntity | null = null;
      if (layerId === 'earth-flights-layer') {
        const item = cur.flights.find((x) => x.hex === propId);
        if (item) entity = { kind: 'flight', data: item };
      } else if (layerId === 'earth-satellites-layer') {
        const item = cur.satellites.find((x) => String(x.noradId) === propId);
        if (item) entity = { kind: 'satellite', data: item };
      } else if (layerId === 'earth-earthquakes-layer') {
        const item = cur.earthquakes.find((x) => x.id === propId);
        if (item) entity = { kind: 'earthquake', data: item };
      } else if (layerId === 'earth-disasters-layer') {
        const item = cur.disasters.find((x) => x.id === propId);
        if (item) entity = { kind: 'disaster', data: item };
      } else if (layerId === 'earth-launches-layer') {
        const item = cur.launches.find((x) => x.id === propId);
        if (item) entity = { kind: 'launch', data: item };
      } else if (layerId === 'earth-chokepoints-layer') {
        const item = cur.chokepoints.find((x) => x.id === propId);
        if (item) entity = { kind: 'chokepoint', data: item };
      } else if (layerId === 'earth-webcams-layer') {
        const item = cur.webcams.find((x) => x.id === propId);
        if (item) entity = { kind: 'webcam', data: item };
      } else if (layerId === 'earth-live-news-layer') {
        const item = cur.liveNews.find((x) => x.id === propId);
        if (item) entity = { kind: 'live_news', data: item };
      } else if (layerId === 'earth-radio-layer') {
        const item = cur.radioStations.find((x) => x.id === propId);
        if (item) entity = { kind: 'radio_live', data: item };
      } else if (layerId === 'earth-cables-layer') {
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
      if (rafViewport) window.cancelAnimationFrame(rafViewport);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      isLoadedRef.current = false;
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

  // Sync GeoJSON data sources smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const applySources = () => {
      const setSrc = (id: string, geo: GeoJSON.FeatureCollection) => {
        const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
        if (src && typeof src.setData === 'function') {
          src.setData(geo);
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
    };

    if (isLoadedRef.current) {
      applySources();
    } else {
      map.once('load', applySources);
    }
  }, [
    data.solarTerminator,
    data.cablesGeoJson,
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

  // Sync layer visibility + RainViewer weather radar raster layer (maxzoom: 7)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyVisibility = () => {
      const setVis = (layerId: string, visible: boolean) => {
        if (map.getLayer(layerId)) {
          map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
        }
      };
      setVis('earth-terminator-fill', activeLayers.solar_terminator);
      setVis('earth-terminator-line', activeLayers.solar_terminator);
      setVis('earth-flights-layer', activeLayers.flights);
      setVis('earth-satellites-layer', activeLayers.satellites);
      setVis('earth-earthquakes-layer', activeLayers.earthquakes);
      setVis('earth-disasters-layer', activeLayers.disasters);
      setVis('earth-cables-layer', activeLayers.cables);
      setVis('earth-chokepoints-layer', activeLayers.chokepoints);
      setVis('earth-launches-layer', activeLayers.launches);
      setVis('earth-webcams-layer', activeLayers.webcams);
      setVis('earth-live-news-layer', activeLayers.live_news);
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
            'earth-terminator-fill',
          );
        } else {
          setVis('earth-weather-radar-layer', true);
        }
      } else if (map.getLayer('earth-weather-radar-layer')) {
        setVis('earth-weather-radar-layer', false);
      }
    };

    if (isLoadedRef.current) {
      applyVisibility();
    } else {
      map.once('load', applyVisibility);
    }
  }, [activeLayers, data.weatherRadar]);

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
