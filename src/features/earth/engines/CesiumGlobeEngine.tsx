/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Optional Desktop 3D Google Earth Engine (CesiumJS loaded lazily from official CDN).
 * - Adds 0 KB to the main Vite bundle
 * - Enables requestRenderMode, maximumScreenSpaceError=16, resolutionScale<=1.5
 * - Loads Google Photorealistic 3D Tiles when CESIUM_ION_TOKEN is configured,
 *   gracefully falling back to Esri World Imagery + terrain otherwise
 * - Injects unified GLSL PostProcessStage for Optical / NVG / Ironbow FLIR / CRT
 * - Strictly calls viewer.destroy() on unmount / engine switch
 */

import { useEffect, useRef, useState } from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';
import { useEarthStore } from '../store/useEarthStore';
import type {
  EarthEntity,
  EarthLayerDataBundle,
  EarthSensorMode,
} from '../types/earth.types';

interface CesiumGlobeEngineProps {
  data: EarthLayerDataBundle;
}

const CESIUM_RELEASE_BASE = 'https://cesium.com/downloads/cesiumjs/releases/1.124/Build/Cesium/';
const CESIUM_JS_URL = `${CESIUM_RELEASE_BASE}Cesium.js`;
const CESIUM_CSS_URL = `${CESIUM_RELEASE_BASE}Widgets/widgets.css`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CesiumGlobal = any;

declare global {
  interface Window {
    Cesium?: CesiumGlobal;
    CESIUM_BASE_URL?: string;
  }
}

let cesiumLoadPromise: Promise<CesiumGlobal> | null = null;

function loadCesiumFromCdn(): Promise<CesiumGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window'));
  }
  if (window.Cesium) {
    return Promise.resolve(window.Cesium);
  }
  if (cesiumLoadPromise) return cesiumLoadPromise;

  cesiumLoadPromise = new Promise((resolve, reject) => {
    window.CESIUM_BASE_URL = CESIUM_RELEASE_BASE;

    if (!document.querySelector(`link[href="${CESIUM_CSS_URL}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CESIUM_CSS_URL;
      document.head.appendChild(link);
    }

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${CESIUM_JS_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.Cesium) resolve(window.Cesium);
        else reject(new Error('Cesium failed to initialize'));
      });
      existing.addEventListener('error', () => reject(new Error('Cesium CDN script error')));
      return;
    }

    const script = document.createElement('script');
    script.src = CESIUM_JS_URL;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => {
      if (window.Cesium) {
        resolve(window.Cesium);
      } else {
        cesiumLoadPromise = null;
        reject(new Error('Cesium global missing after load'));
      }
    };
    script.onerror = () => {
      cesiumLoadPromise = null;
      reject(new Error('تعذر تحميل محرك CesiumJS من الخادم الرسمي.'));
    };
    document.head.appendChild(script);
  });

  return cesiumLoadPromise;
}

const UNIFIED_SENSOR_GLSL = `
uniform sampler2D colorTexture;
uniform int u_mode;
in vec2 v_textureCoordinates;

vec3 ironbow(float x) {
  vec3 c0 = vec3(0.03, 0.02, 0.14);
  vec3 c1 = vec3(0.42, 0.04, 0.48);
  vec3 c2 = vec3(0.88, 0.28, 0.08);
  vec3 c3 = vec3(0.99, 0.85, 0.22);
  vec3 c4 = vec3(1.00, 1.00, 0.96);
  if (x < 0.25) return mix(c0, c1, x * 4.0);
  if (x < 0.50) return mix(c1, c2, (x - 0.25) * 4.0);
  if (x < 0.78) return mix(c2, c3, (x - 0.50) / 0.28);
  return mix(c3, c4, (x - 0.78) / 0.22);
}

void main() {
  vec4 color = texture(colorTexture, v_textureCoordinates);
  if (u_mode == 0) {
    out_FragColor = color;
    return;
  }
  float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
  vec2 centered = v_textureCoordinates - 0.5;
  float vig = smoothstep(0.85, 0.22, length(centered));

  if (u_mode == 1) {
    // CRT scanlines
    float scan = 0.86 + 0.14 * sin(v_textureCoordinates.y * 900.0);
    out_FragColor = vec4(color.rgb * scan * (0.85 + 0.15 * vig), color.a);
    return;
  }
  if (u_mode == 2) {
    // NVG green phosphor + vignette
    float boosted = clamp(pow(luma, 0.85) * 1.25, 0.0, 1.0);
    vec3 nvg = vec3(boosted * 0.16, boosted * 1.0, boosted * 0.28) * (0.55 + 0.45 * vig);
    out_FragColor = vec4(nvg, color.a);
    return;
  }
  // Ironbow FLIR
  float thermal = clamp((luma - 0.12) * 1.35, 0.0, 1.0);
  out_FragColor = vec4(ironbow(thermal) * (0.72 + 0.28 * vig), color.a);
}
`;

function sensorModeToInt(mode: EarthSensorMode): number {
  switch (mode) {
    case 'crt':
      return 1;
    case 'nvg':
      return 2;
    case 'flir':
      return 3;
    default:
      return 0;
  }
}

function zoomToCesiumHeightMeters(zoom: number): number {
  const clamped = Math.max(1, Math.min(18, zoom));
  return Math.max(450, Math.round(35_000_000 / Math.pow(2, clamped)));
}

export function CesiumGlobeEngine({ data }: CesiumGlobeEngineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const viewerRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const postStageRef = useRef<any>(null);
  const entityMapRef = useRef<Map<string, EarthEntity>>(new Map());

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tilesetBadge, setTilesetBadge] = useState<string>('جارٍ تحميل CesiumJS 3D...');

  const sensorMode = useEarthStore((s) => s.sensorMode);
  const activeLayers = useEarthStore((s) => s.activeLayers);
  const cameraTarget = useEarthStore((s) => s.cameraTarget);
  const cameraLock = useEarthStore((s) => s.cameraLock);
  const config = useEarthStore((s) => s.config);
  const setViewport = useEarthStore((s) => s.setViewport);
  const setSelectedEntity = useEarthStore((s) => s.setSelectedEntity);
  const clearCameraLock = useEarthStore((s) => s.clearCameraLock);
  const setEngine = useEarthStore((s) => s.setEngine);

  const lastSeqRef = useRef<number>(cameraTarget.seq);

  // Lazy load CesiumJS from CDN and boot Viewer
  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let clickHandler: any = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let removeCameraListener: (() => void) | null = null;

    async function boot() {
      setLoading(true);
      setError(null);
      try {
        const Cesium = await loadCesiumFromCdn();
        if (cancelled || !containerRef.current) return;

        const token = config?.cesiumIonToken?.trim() || '';
        if (token) {
          Cesium.Ion.defaultAccessToken = token;
        }

        const viewer = new Cesium.Viewer(containerRef.current, {
          animation: false,
          timeline: false,
          geocoder: false,
          homeButton: false,
          sceneModePicker: false,
          baseLayerPicker: false,
          navigationHelpButton: false,
          fullscreenButton: false,
          infoBox: false,
          selectionIndicator: false,
          requestRenderMode: true,
          maximumRenderTimeChange: Infinity,
          baseLayer: false,
        });

        viewer.resolutionScale = Math.min(window.devicePixelRatio || 1, 1.5);
        viewer.scene.globe.maximumScreenSpaceError = 16;
        viewer.scene.globe.enableLighting = useEarthStore.getState().activeLayers.solar_terminator;
        viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#04070f');

        // Remove default credit clutter container neatly while keeping scene clean
        if (viewer.cesiumWidget?.creditContainer) {
          (viewer.cesiumWidget.creditContainer as HTMLElement).style.display = 'none';
        }

        let loadedGoogle3d = false;
        if (token && typeof Cesium.createGooglePhotorealistic3DTileset === 'function') {
          try {
            const tileset = await Cesium.createGooglePhotorealistic3DTileset();
            if (!cancelled && !viewer.isDestroyed()) {
              tileset.maximumScreenSpaceError = 16;
              viewer.scene.primitives.add(tileset);
              viewer.scene.globe.show = false;
              loadedGoogle3d = true;
              setTilesetBadge('Google Photorealistic 3D');
            }
          } catch {
            loadedGoogle3d = false;
          }
        }

        if (!loadedGoogle3d && !cancelled && !viewer.isDestroyed()) {
          try {
            const esriProvider = await Cesium.ArcGisMapServerImageryProvider.fromUrl(
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer',
            );
            if (!cancelled && !viewer.isDestroyed()) {
              viewer.imageryLayers.addImageryProvider(esriProvider);
              setTilesetBadge('Cesium 3D · Esri Imagery');
            }
          } catch {
            setTilesetBadge('Cesium 3D');
          }
        }

        if (cancelled || viewer.isDestroyed()) {
          if (!viewer.isDestroyed()) viewer.destroy();
          return;
        }

        // Unified GLSL Sensor PostProcessStage
        const stage = new Cesium.PostProcessStage({
          fragmentShader: UNIFIED_SENSOR_GLSL,
          uniforms: {
            u_mode: () => sensorModeToInt(useEarthStore.getState().sensorMode),
          },
        });
        viewer.scene.postProcessStages.add(stage);
        postStageRef.current = stage;

        // Initial camera view
        const initialCam = useEarthStore.getState().cameraTarget;
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(
            initialCam.lon,
            initialCam.lat,
            zoomToCesiumHeightMeters(initialCam.zoom),
          ),
          orientation: {
            heading: Cesium.Math.toRadians(initialCam.bearing ?? 0),
            pitch: Cesium.Math.toRadians(-Math.max(25, 90 - initialCam.pitch)),
            roll: 0,
          },
        });

        // Camera telemetry listener
        const onCameraChanged = () => {
          if (viewer.isDestroyed()) return;
          const carto = viewer.camera.positionCartographic;
          if (!carto) return;
          const lat = Cesium.Math.toDegrees(carto.latitude);
          const lon = Cesium.Math.toDegrees(carto.longitude);
          const altKm = Math.max(0.1, carto.height / 1000);
          setViewport({
            lat: Number(lat.toFixed(4)),
            lon: Number(lon.toFixed(4)),
            zoom: Number(Math.max(1, Math.min(18, Math.log2(35000 / Math.max(0.5, altKm)))).toFixed(2)),
            altitudeKm: Math.round(altKm),
          });
        };
        viewer.camera.changed.addEventListener(onCameraChanged);
        removeCameraListener = () => {
          if (!viewer.isDestroyed()) {
            viewer.camera.changed.removeEventListener(onCameraChanged);
          }
        };

        // Entity click picking + release Cockpit/Orbit lock on manual drag
        clickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        clickHandler.setInputAction((movement: { position: unknown }) => {
          if (viewer.isDestroyed()) return;
          const picked = viewer.scene.pick(movement.position);
          const entityId = picked?.id?.id;
          if (typeof entityId === 'string') {
            const match = entityMapRef.current.get(entityId);
            if (match) {
              setSelectedEntity(match);
            }
          }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
        const releaseOnDrag = () => {
          if (useEarthStore.getState().cameraLock) {
            clearCameraLock();
          }
        };
        clickHandler.setInputAction(releaseOnDrag, Cesium.ScreenSpaceEventType.RIGHT_DOWN);
        clickHandler.setInputAction(releaseOnDrag, Cesium.ScreenSpaceEventType.MIDDLE_DOWN);
        clickHandler.setInputAction(releaseOnDrag, Cesium.ScreenSpaceEventType.PINCH_START);

        viewerRef.current = viewer;
        viewer.scene.requestRender();
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'تعذر تحميل محرك CesiumJS ثلاثي الأبعاد.',
          );
          setLoading(false);
        }
      }
    }

    void boot();

    return () => {
      cancelled = true;
      try {
        removeCameraListener?.();
      } catch {
        // ignore
      }
      try {
        clickHandler?.destroy?.();
      } catch {
        // ignore
      }
      postStageRef.current = null;
      const v = viewerRef.current;
      viewerRef.current = null;
      if (v && !v.isDestroyed()) {
        v.destroy();
      }
    };
  }, [clearCameraLock, config?.cesiumIonToken, setSelectedEntity, setViewport]);

  // Trigger render when sensor mode or terminator lighting changes
  useEffect(() => {
    const v = viewerRef.current;
    if (!v || v.isDestroyed()) return;
    if (v.scene?.globe) {
      v.scene.globe.enableLighting = activeLayers.solar_terminator;
    }
    v.scene.requestRender();
  }, [sensorMode, activeLayers.solar_terminator]);

  // Sync camera flyTo commands
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    if (!v || v.isDestroyed() || !Cesium || cameraTarget.seq === lastSeqRef.current) return;
    lastSeqRef.current = cameraTarget.seq;
    v.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        cameraTarget.lon,
        cameraTarget.lat,
        zoomToCesiumHeightMeters(cameraTarget.zoom),
      ),
      orientation: {
        heading: Cesium.Math.toRadians(cameraTarget.bearing ?? 0),
        pitch: Cesium.Math.toRadians(-Math.max(22, 90 - cameraTarget.pitch)),
        roll: 0,
      },
      duration: 1.5,
    });
  }, [cameraTarget]);

  // Smooth Cockpit View & Satellite Orbit Lock in CesiumJS 3D
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    if (!v || v.isDestroyed() || !Cesium || !cameraLock) return;

    if (cameraLock.mode === 'cockpit') {
      const flight = data.flights.find((f) => f.hex === cameraLock.hex);
      if (!flight) return;
      const altMeters = Math.max(900, Math.round(flight.altBaro * 0.3048) + 280);
      v.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(flight.lon, flight.lat, altMeters),
        orientation: {
          heading: Cesium.Math.toRadians(Number.isFinite(flight.track) ? flight.track : 0),
          pitch: Cesium.Math.toRadians(-18),
          roll: 0,
        },
        duration: 0.9,
      });
      v.scene.requestRender();
      return;
    }

    if (cameraLock.mode === 'orbit') {
      const sat = data.satellites.find((s) => s.noradId === cameraLock.noradId);
      if (!sat) return;
      const orbitCamMeters = Math.max(1_600_000, Math.round(sat.altitudeKm * 1000 * 3.2));
      v.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(sat.lon, sat.lat, orbitCamMeters),
        orientation: {
          heading: 0,
          pitch: Cesium.Math.toRadians(-72),
          roll: 0,
        },
        duration: 1.7,
      });
      v.scene.requestRender();
    }
  }, [cameraLock, data.flights, data.satellites]);

  // Sync active entities into CesiumJS cleanly (only active layers!)
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    if (!v || v.isDestroyed() || !Cesium) return;

    v.entities.removeAll();
    const map = new Map<string, EarthEntity>();

    const addPin = (
      id: string,
      lat: number,
      lon: number,
      altMeters: number,
      cssColor: string,
      pixelSize: number,
      entity: EarthEntity,
    ) => {
      map.set(id, entity);
      v.entities.add({
        id,
        position: Cesium.Cartesian3.fromDegrees(lon, lat, altMeters),
        point: {
          pixelSize,
          color: Cesium.Color.fromCssColorString(cssColor),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 1.5,
        },
      });
    };

    if (activeLayers.earthquakes) {
      for (const q of data.earthquakes.slice(0, 220)) {
        addPin(
          `eq:${q.id}`,
          q.lat,
          q.lon,
          2000,
          q.mag >= 5 ? '#ef4444' : '#f97316',
          Math.max(6, Math.min(18, q.mag * 2.4)),
          { kind: 'earthquake', data: q },
        );
      }
    }
    if (activeLayers.flights) {
      for (const f of data.flights.slice(0, 200)) {
        addPin(
          `fl:${f.hex}`,
          f.lat,
          f.lon,
          Math.max(500, f.altBaro * 0.3048),
          f.mil ? '#f43f5e' : '#06b6d4',
          f.mil ? 9 : 7,
          { kind: 'flight', data: f },
        );
      }
    }
    if (activeLayers.satellites) {
      for (const s of data.satellites.slice(0, 150)) {
        addPin(
          `sat:${s.noradId}`,
          s.lat,
          s.lon,
          Math.max(150_000, s.altitudeKm * 1000),
          s.isIss ? '#fbbf24' : '#a78bfa',
          s.isIss ? 12 : 7,
          { kind: 'satellite', data: s },
        );
      }
    }
    if (activeLayers.disasters) {
      for (const d of data.disasters.slice(0, 140)) {
        addPin(
          `dis:${d.id}`,
          d.lat,
          d.lon,
          3000,
          d.categoryId === 'volcanoes' ? '#dc2626' : '#fb923c',
          9,
          { kind: 'disaster', data: d },
        );
      }
    }
    if (activeLayers.chokepoints) {
      for (const c of data.chokepoints) {
        addPin(`chk:${c.id}`, c.lat, c.lon, 1500, '#38bdf8', 10, {
          kind: 'chokepoint',
          data: c,
        });
      }
    }
    if (activeLayers.launches) {
      for (const l of data.launches) {
        addPin(`ln:${l.id}`, l.lat, l.lon, 3000, '#f43f5e', 11, {
          kind: 'launch',
          data: l,
        });
      }
    }
    if (activeLayers.webcams) {
      for (const w of data.webcams) {
        addPin(`cam:${w.id}`, w.lat, w.lon, 1200, '#10b981', 9, {
          kind: 'webcam',
          data: w,
        });
      }
    }
    if (activeLayers.live_news) {
      for (const n of data.liveNews) {
        addPin(`news:${n.id}`, n.lat, n.lon, 2500, '#ef4444', 10, {
          kind: 'live_news',
          data: n,
        });
      }
    }
    if (activeLayers.radio_live) {
      for (const r of data.radioStations.slice(0, 160)) {
        addPin(`rad:${r.id}`, r.lat, r.lon, 1800, '#818cf8', 7, {
          kind: 'radio_live',
          data: r,
        });
      }
    }

    entityMapRef.current = map;
    v.scene.requestRender();
  }, [activeLayers, data]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#04070f]">
      <div ref={containerRef} className="h-full w-full" />

      {!loading && !error && (
        <div className="pointer-events-none absolute bottom-16 right-4 z-10 text-[11px] font-mono text-slate-300/80">
          {tilesetBadge}
        </div>
      )}

      {loading && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#04070f]/92 text-slate-100">
          <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
          <p className="text-sm font-medium">جارٍ تحميل محرك CesiumJS ومدن 3D الواقعية...</p>
          <p className="text-xs text-slate-400">يتم التحميل عند الطلب فقط للحفاظ على سرعة المنصة</p>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#04070f]/92 p-6 text-center">
          <div className="max-w-md rounded-xl border border-slate-700/80 bg-slate-900/95 p-5 text-slate-100">
            <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-amber-400" />
            <p className="text-sm font-semibold">{error}</p>
            <button
              type="button"
              onClick={() => setEngine('maplibre')}
              className="mt-4 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-500"
            >
              العودة إلى محرك MapLibre 60FPS
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
