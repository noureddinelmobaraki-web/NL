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
import { getEarthSprites } from '../utils/earthSprites';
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

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
    const cLatRad = center.lat * DEG2RAD;
    const cLonRad = center.lng * DEG2RAD;
    const sinCLat = Math.sin(cLatRad);
    const cosCLat = Math.cos(cLatRad);
    const applyBackFaceCull = zoom < 5.5;

    const getCosAngle = (lat: number, lon: number): number => {
      const latR = lat * DEG2RAD;
      const lonR = lon * DEG2RAD;
      return sinCLat * Math.sin(latR) + cosCLat * Math.cos(latR) * Math.cos(lonR - cLonRad);
    };

    const isFrontFacing = (lat: number, lon: number): boolean => {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
      if (!applyBackFaceCull) return true;
      return getCosAngle(lat, lon) >= -0.08;
    };

    const projectVisible = (lat: number, lon: number): { x: number; y: number } | null => {
      if (!isFrontFacing(lat, lon)) return null;
      const pt = map.project([lon, lat]);
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
      if (pt.x < -44 || pt.x > width + 44 || pt.y < -44 || pt.y > height + 44) return null;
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

    // 2. Earthquakes (instanced seismic ripple sprites scaled by magnitude)
    if (layers.earthquakes && curData.earthquakes.length) {
      for (const q of curData.earthquakes) {
        const pt = projectVisible(q.lat, q.lon);
        if (!pt) continue;
        const mag = Math.max(0.5, Number.isFinite(q.mag) ? q.mag : 1);
        const size = Math.max(16, Math.min(44, 11 + mag * 4.4));
        const half = size / 2;
        const sprite = mag >= 4.8 ? sprites.quakeMajorSprite : sprites.quakeSprite;
        ctx.drawImage(sprite, pt.x - half, pt.y - half, size, size);

        const r = Math.max(8, size * 0.4);
        if (selectedKey === `earthquake:${q.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'earthquake', data: q } });
      }
    }

    // 3. Disasters / Volcanoes
    if (layers.disasters && curData.disasters.length) {
      const size = 24;
      const half = size / 2;
      for (const d of curData.disasters) {
        const pt = projectVisible(d.lat, d.lon);
        if (!pt) continue;
        ctx.drawImage(sprites.disasterSprite, pt.x - half, pt.y - half, size, size);
        if (selectedKey === `disaster:${d.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, 10);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r: 11, entity: { kind: 'disaster', data: d } });
      }
    }

    // 4. Maritime Chokepoints
    if (layers.chokepoints && curData.chokepoints.length) {
      const size = 24;
      const half = size / 2;
      for (const c of curData.chokepoints) {
        const pt = projectVisible(c.lat, c.lon);
        if (!pt) continue;
        ctx.drawImage(sprites.chokepointSprite, pt.x - half, pt.y - half, size, size);
        if (selectedKey === `chokepoint:${c.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, 10);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r: 11, entity: { kind: 'chokepoint', data: c } });
      }
    }

    // 5. Space Launches
    if (layers.launches && curData.launches.length) {
      const size = 26;
      const half = size / 2;
      for (const l of curData.launches) {
        const pt = projectVisible(l.lat, l.lon);
        if (!pt) continue;
        ctx.drawImage(sprites.launchSprite, pt.x - half, pt.y - half, size, size);
        if (selectedKey === `launch:${l.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, 11);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r: 12, entity: { kind: 'launch', data: l } });
      }
    }

    // 6. Global Multi-Source + YouTube Live 24/7 Webcams (ZERO artificial truncation)
    if (layers.webcams && curData.webcams.length) {
      const stdSize = zoom >= 7 ? 24 : 19;
      const stdHalf = stdSize / 2;
      const ytSize = zoom >= 5 ? 28 : 24;
      const ytHalf = ytSize / 2;

      for (const w of curData.webcams) {
        const pt = projectVisible(w.lat, w.lon);
        if (!pt) continue;
        const isYoutube = w.provider === 'youtube_live';

        if (isYoutube) {
          // Pulsing red LIVE broadcast halo
          const ringR = 11 + pulseT * 11;
          ctx.save();
          ctx.strokeStyle = `rgba(239, 68, 68, ${(1 - pulseT) * 0.8})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          ctx.drawImage(sprites.youtubeWebcamSprite, pt.x - ytHalf, pt.y - ytHalf, ytSize, ytSize);
        } else {
          ctx.drawImage(sprites.webcamSprite, pt.x - stdHalf, pt.y - stdHalf, stdSize, stdSize);
        }

        const r = isYoutube ? 13 : 10;
        if (selectedKey === `webcam:${w.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'webcam', data: w } });
      }
    }

    // 7. World Radio (450+ micro-jittered live stations)
    if (layers.radio_live && curData.radioStations.length) {
      const size = zoom >= 6 ? 22 : zoom >= 4 ? 18 : 15;
      const half = size / 2;
      for (const rad of curData.radioStations) {
        const pt = projectVisible(rad.lat, rad.lon);
        if (!pt) continue;
        ctx.drawImage(sprites.radioSprite, pt.x - half, pt.y - half, size, size);
        const r = Math.max(8, half);
        if (selectedKey === `radio_live:${rad.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'radio_live', data: rad } });
      }
    }

    // 8. World TV by Country (84+ country hubs synced with /nl-tv M3U feeds)
    if (layers.live_news && curData.countryTvHubs.length) {
      const size = zoom >= 5 ? 27 : 22;
      const half = size / 2;
      const showLabel = zoom >= 4.2;

      if (showLabel) {
        ctx.font = '600 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
      }

      for (const hub of curData.countryTvHubs) {
        const pt = projectVisible(hub.lat, hub.lon);
        if (!pt) continue;
        ctx.drawImage(sprites.tvCountrySprite, pt.x - half, pt.y - half, size, size);

        // Crisp country flag badge at top-right of TV icon
        ctx.save();
        ctx.font = zoom >= 5 ? '12px sans-serif' : '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(hub.flag, pt.x + half * 0.65, pt.y - half * 0.55);
        if (showLabel) {
          ctx.font = '600 10px system-ui, -apple-system, sans-serif';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
          ctx.shadowBlur = 4;
          ctx.fillText(hub.countryNameAr, pt.x, pt.y + half + 1);
        }
        ctx.restore();

        const r = 13;
        if (selectedKey === `country_tv:${hub.id}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'country_tv', data: hub } });
      }
    }

    // 9. Global Real-Time Aviation (Pseudo-3D instanced aircraft sprites + spherical curvature foreshortening)
    if (layers.flights && curData.flights.length) {
      const visibleFlights = selectZoomAdaptiveFlights(
        curData.flights,
        zoom,
        center.lat,
        center.lng,
      );
      const baseZoomPx = zoom >= 9 ? 34 : zoom >= 6 ? 28 : zoom >= 4 ? 23 : 19;

      for (let i = 0; i < visibleFlights.length; i += 1) {
        const f = visibleFlights[i];
        const pt = projectVisible(f.lat, f.lon);
        if (!pt) continue;

        const cosAngle =
          zoom < 6 ? computeSphericalCosAngle(center.lat, center.lng, f.lat, f.lon) : 1;
        const horizonScale =
          zoom < 6 ? Math.max(0.45, Math.min(1, 0.45 + 0.55 * Math.max(0, cosAngle))) : 1;

        const spriteSize = baseZoomPx * (f.mil ? 1.14 : 1) * horizonScale;
        const half = spriteSize / 2;
        const headingDeg = Number.isFinite(f.track) ? f.track : 0;
        const headingRad = (headingDeg - bearing) * DEG2RAD;
        const sprite = f.mil ? sprites.militaryJetSprite : sprites.commercialJetSprite;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(headingRad);
        ctx.drawImage(sprite, -half, -half, spriteSize, spriteSize);
        ctx.restore();

        const r = Math.max(9, half * 0.85);
        if (selectedKey === `flight:${f.hex}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r + 2);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'flight', data: f } });
      }
    }

    // 10. Satellites & ISS
    if (layers.satellites && curData.satellites.length) {
      for (const s of curData.satellites) {
        const pt = projectVisible(s.lat, s.lon);
        if (!pt) continue;
        const size = s.isIss ? 36 : 22;
        const half = size / 2;
        const sprite = s.isIss ? sprites.issSprite : sprites.satelliteSprite;
        ctx.drawImage(sprite, pt.x - half, pt.y - half, size, size);

        if (s.isIss) {
          ctx.save();
          ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = '#fde68a';
          ctx.shadowColor = 'rgba(0,0,0,0.85)';
          ctx.shadowBlur = 4;
          ctx.fillText('ISS', pt.x, pt.y + half + 1);
          ctx.restore();
        }

        const r = s.isIss ? 15 : 10;
        if (selectedKey === `satellite:${s.noradId}`) {
          drawSelectionReticle(ctx, pt.x, pt.y, r);
        }
        hitTargets.push({ x: pt.x, y: pt.y, r, entity: { kind: 'satellite', data: s } });
      }
    }

    // 11. «موقعي» (My Location) Animated Tactical Beacon
    const loc = userLocationRef.current;
    if (loc) {
      const pt = projectVisible(loc.lat, loc.lon);
      if (pt) {
        ctx.save();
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
        const bSize = 34;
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

    const onLoad = () => {
      markReady();
      pushViewportTelemetry();
    };
    map.on('style.load', markReady);
    map.on('load', onLoad);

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
      if (rafViewport) window.cancelAnimationFrame(rafViewport);
      map.off('style.load', markReady);
      map.off('load', onLoad);
      map.off('render', drawOverlay);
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
      }
      hitTargetsRef.current = [];
      cableHitTargetsRef.current = [];
      setMapLoaded(false);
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
  const hasYoutubeLiveCams =
    activeLayers.webcams && data.webcams.some((w) => w.provider === 'youtube_live');
  const shouldAnimatePulses = mapLoaded && (Boolean(userLocation) || hasYoutubeLiveCams);

  useEffect(() => {
    if (!shouldAnimatePulses) return;
    let rafId = 0;
    let lastTick = 0;
    const step = (ts: number) => {
      if (ts - lastTick >= 33) {
        lastTick = ts;
        drawOverlay();
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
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
