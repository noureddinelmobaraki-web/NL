/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Optional Desktop 3D Google Earth Engine (CesiumJS loaded lazily from official CDN).
 * - Adds 0 KB to the main Vite bundle
 * - Enables requestRenderMode, maximumScreenSpaceError=16, resolutionScale<=1.5
 * - Loads Google Photorealistic 3D Tiles when CESIUM_ION_TOKEN is configured,
 *   gracefully falling back to Esri World Imagery + terrain otherwise
 * - Centers full Earth symmetrically at pitch=-90° when altitude > 200km
 * - Renders crisp Canvas-generated 3D billboards with disableDepthTestDistance=Infinity
 *   plus 3D submarine cable polylines
 * - Injects unified GLSL PostProcessStage for Optical / NVG / Ironbow FLIR / CRT
 * - Strictly calls viewer.destroy() on unmount / engine switch
 */

import { useEffect, useRef, useState } from 'react';
import { Loader2, AlertTriangle } from 'lucide-react';
import { useEarthStore } from '../store/useEarthStore';
import { getEarthSpriteDataUrl, type EarthSpriteKey } from '../utils/earthSprites';
import { selectZoomAdaptiveFlights } from '../layers/aviationLayer';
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
  // 55M / 2^2.35 ~= 10.8M m — frames the full Earth symmetrically in the viewport
  return Math.max(450, Math.round(55_000_000 / Math.pow(2, clamped)));
}

/**
 * Guarantees Earth is centered 100% symmetrically in the viewport (pitch = -90°)
 * whenever viewing from high altitude (> 200 km), and only tilts (-38° to -55°)
 * when flying into close-up 3D cities (<= 50 km).
 */
function computeCesiumPitchRadians(
  Cesium: CesiumGlobal,
  altitudeMeters: number,
  requestedPitchDeg: number,
): number {
  if (altitudeMeters > 200_000) {
    return Cesium.Math.toRadians(-90);
  }
  if (altitudeMeters <= 50_000) {
    const cityTilt = Math.min(55, Math.max(38, 90 - Math.max(0, requestedPitchDeg)));
    return Cesium.Math.toRadians(-cityTilt);
  }
  // Smooth blend between 50 km (-55°) and 200 km (-90°)
  const t = (altitudeMeters - 50_000) / 150_000;
  const blendedDeg = 55 + t * 35;
  return Cesium.Math.toRadians(-blendedDeg);
}

type CesiumLayerDsKey =
  | 'terminator'
  | 'spaceWeather'
  | 'cables'
  | 'flights'
  | 'satellites'
  | 'quakes'
  | 'disasters'
  | 'chokepoints'
  | 'launches'
  | 'webcams'
  | 'news'
  | 'radio'
  | 'userLocation';

const CESIUM_LAYER_DS_NAMES: ReadonlyArray<readonly [CesiumLayerDsKey, string]> = [
  ['terminator', 'dsTerminator'],
  ['spaceWeather', 'dsSpaceWeather'],
  ['cables', 'dsCables'],
  ['flights', 'dsFlights'],
  ['satellites', 'dsSatellites'],
  ['quakes', 'dsQuakes'],
  ['disasters', 'dsDisasters'],
  ['chokepoints', 'dsChokepoints'],
  ['launches', 'dsLaunches'],
  ['webcams', 'dsWebcams'],
  ['news', 'dsNews'],
  ['radio', 'dsRadio'],
  ['userLocation', 'dsUserLocation'],
];

function createEmptyLayerEntityMaps(): Record<CesiumLayerDsKey, Map<string, EarthEntity>> {
  return {
    terminator: new Map(),
    spaceWeather: new Map(),
    cables: new Map(),
    flights: new Map(),
    satellites: new Map(),
    quakes: new Map(),
    disasters: new Map(),
    chokepoints: new Map(),
    launches: new Map(),
    webcams: new Map(),
    news: new Map(),
    radio: new Map(),
    userLocation: new Map(),
  };
}

const AURORA_DEG2RAD = Math.PI / 180;
const AURORA_RAD2DEG = 180 / Math.PI;

function computeAuroraRingDegreesHeights(
  poleLatDeg: number,
  poleLonDeg: number,
  radiusDeg: number,
  heightMeters: number,
): number[] {
  const lat1 = poleLatDeg * AURORA_DEG2RAD;
  const lon1 = poleLonDeg * AURORA_DEG2RAD;
  const d = radiusDeg * AURORA_DEG2RAD;
  const sinD = Math.sin(d);
  const cosD = Math.cos(d);
  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);

  const flat: number[] = [];
  for (let az = 0; az <= 360; az += 5) {
    const brng = az * AURORA_DEG2RAD;
    const sinLat2 = sinLat1 * cosD + cosLat1 * sinD * Math.cos(brng);
    const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
    const lon2 =
      lon1 + Math.atan2(Math.sin(brng) * sinD * cosLat1, cosD - sinLat1 * sinLat2);
    let lonDeg = lon2 * AURORA_RAD2DEG;
    if (lonDeg > 180) lonDeg -= 360;
    if (lonDeg < -180) lonDeg += 360;
    flat.push(lonDeg, lat2 * AURORA_RAD2DEG, heightMeters);
  }
  return flat;
}

export function CesiumGlobeEngine({ data }: CesiumGlobeEngineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const viewerRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const postStageRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dataSourcesRef = useRef<Partial<Record<CesiumLayerDsKey, any>>>({});
  const entityMapsByLayerRef = useRef<Record<CesiumLayerDsKey, Map<string, EarthEntity>>>(
    createEmptyLayerEntityMaps(),
  );

  const [loading, setLoading] = useState(true);
  const [viewerReady, setViewerReady] = useState(false);
  const [isGoogle3dTileset, setIsGoogle3dTileset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tilesetBadge, setTilesetBadge] = useState<string>('جارٍ تحميل CesiumJS 3D...');

  const sensorMode = useEarthStore((s) => s.sensorMode);
  const activeLayers = useEarthStore((s) => s.activeLayers);
  const userLocation = useEarthStore((s) => s.userLocation);
  const flightZoomTier = useEarthStore((s) =>
    s.viewport.zoom < 4 ? 0 : s.viewport.zoom < 7 ? 1 : 2,
  );
  const cameraTarget = useEarthStore((s) => s.cameraTarget);
  const cameraAction = useEarthStore((s) => s.cameraAction);
  const cameraLock = useEarthStore((s) => s.cameraLock);
  const config = useEarthStore((s) => s.config);
  const setViewport = useEarthStore((s) => s.setViewport);
  const setSelectedEntity = useEarthStore((s) => s.setSelectedEntity);
  const clearCameraLock = useEarthStore((s) => s.clearCameraLock);
  const setEngine = useEarthStore((s) => s.setEngine);

  const lastSeqRef = useRef<number>(cameraTarget.seq);
  const lastActionSeqRef = useRef<number>(cameraAction?.seq ?? 0);

  // Lazy load CesiumJS from CDN and boot Viewer
  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let clickHandler: any = null;
    let removeCameraListener: (() => void) | null = null;
    let removeWebglListeners: (() => void) | null = null;

    async function boot() {
      setLoading(true);
      setViewerReady(false);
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

        const cesiumCanvas = viewer.scene?.canvas as HTMLCanvasElement | undefined;
        if (cesiumCanvas) {
          const onContextLost = (e: Event) => {
            e.preventDefault();
          };
          const onContextRestored = () => {
            if (!cancelled && !viewer.isDestroyed()) {
              viewer.scene.requestRender();
            }
          };
          cesiumCanvas.addEventListener('webglcontextlost', onContextLost, false);
          cesiumCanvas.addEventListener('webglcontextrestored', onContextRestored, false);
          removeWebglListeners = () => {
            cesiumCanvas.removeEventListener('webglcontextlost', onContextLost, false);
            cesiumCanvas.removeEventListener('webglcontextrestored', onContextRestored, false);
          };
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
              setIsGoogle3dTileset(true);
              setTilesetBadge('Google Photorealistic 3D');
            }
          } catch {
            loadedGoogle3d = false;
          }
        }

        if (!loadedGoogle3d) {
          setIsGoogle3dTileset(false);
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
          removeWebglListeners?.();
          removeWebglListeners = null;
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

        // Initial camera view — always look straight at Earth's center (-90°) at high altitude
        const initialCam = useEarthStore.getState().cameraTarget;
        const initialHeight = zoomToCesiumHeightMeters(initialCam.zoom);
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromDegrees(
            initialCam.lon,
            initialCam.lat,
            initialHeight,
          ),
          orientation: {
            heading: initialHeight > 200_000 ? 0 : Cesium.Math.toRadians(initialCam.bearing ?? 0),
            pitch: computeCesiumPitchRadians(Cesium, initialHeight, initialCam.pitch),
            roll: 0,
          },
        });

        // Google Earth mouse & touch navigation parity (left-drag pan/rotate, right/Ctrl-drag tilt, wheel/pinch zoom)
        const ctrl = viewer.scene.screenSpaceCameraController;
        ctrl.rotateEventTypes = [Cesium.CameraEventType.LEFT_DRAG];
        ctrl.zoomEventTypes = [Cesium.CameraEventType.WHEEL, Cesium.CameraEventType.PINCH];
        ctrl.tiltEventTypes = [
          Cesium.CameraEventType.RIGHT_DRAG,
          Cesium.CameraEventType.MIDDLE_DRAG,
          Cesium.CameraEventType.PINCH,
          {
            eventType: Cesium.CameraEventType.LEFT_DRAG,
            modifier: Cesium.KeyboardEventModifier.CTRL,
          },
          {
            eventType: Cesium.CameraEventType.LEFT_DRAG,
            modifier: Cesium.KeyboardEventModifier.SHIFT,
          },
        ];

        // Camera telemetry listener
        const onCameraChanged = () => {
          if (viewer.isDestroyed()) return;
          const carto = viewer.camera.positionCartographic;
          if (!carto) return;
          const lat = Cesium.Math.toDegrees(carto.latitude);
          const lon = Cesium.Math.toDegrees(carto.longitude);
          const altKm = Math.max(0.1, carto.height / 1000);
          const headingDeg = Cesium.Math.toDegrees(viewer.camera.heading);
          const pitchDeg = Math.max(
            0,
            Math.min(90, 90 + Cesium.Math.toDegrees(viewer.camera.pitch)),
          );
          setViewport({
            lat: Number(lat.toFixed(4)),
            lon: Number(lon.toFixed(4)),
            zoom: Number(Math.max(1, Math.min(18, Math.log2(55000 / Math.max(0.5, altKm)))).toFixed(2)),
            altitudeKm: Math.round(altKm),
            pitch: Number(pitchDeg.toFixed(1)),
            bearing: Number(headingDeg.toFixed(1)),
          });
        };
        viewer.camera.changed.addEventListener(onCameraChanged);
        removeCameraListener = () => {
          if (!viewer.isDestroyed()) {
            viewer.camera.changed.removeEventListener(onCameraChanged);
          }
        };

        // Dedicated per-layer CustomDataSources so 2s flights/satellites updates never rebuild cables or other layers
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const dsMap: Partial<Record<CesiumLayerDsKey, any>> = {};
        for (const [key, dsName] of CESIUM_LAYER_DS_NAMES) {
          const ds = new Cesium.CustomDataSource(dsName);
          await viewer.dataSources.add(ds);
          dsMap[key] = ds;
        }
        dataSourcesRef.current = dsMap;
        entityMapsByLayerRef.current = createEmptyLayerEntityMaps();

        // Entity click picking + release Cockpit/Orbit lock on manual drag
        clickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        clickHandler.setInputAction((movement: { position: unknown }) => {
          if (viewer.isDestroyed()) return;
          const picked = viewer.scene.pick(movement.position);
          const entityId = picked?.id?.id;
          if (typeof entityId === 'string') {
            const maps = entityMapsByLayerRef.current;
            for (const [layerKey] of CESIUM_LAYER_DS_NAMES) {
              const match = maps[layerKey].get(entityId);
              if (match) {
                setSelectedEntity(match);
                break;
              }
            }
          }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
        clickHandler.setInputAction((movement: { position: unknown }) => {
          if (viewer.isDestroyed()) return;
          const carto = viewer.camera.positionCartographic;
          if (!carto) return;
          const pickedPos = viewer.camera.pickEllipsoid(
            movement.position,
            viewer.scene.globe.ellipsoid,
          );
          if (pickedPos) {
            const targetCarto = Cesium.Cartographic.fromCartesian(pickedPos);
            const nextHeight = Math.max(450, carto.height / Math.pow(2, 1.5));
            viewer.camera.flyTo({
              destination: Cesium.Cartesian3.fromRadians(
                targetCarto.longitude,
                targetCarto.latitude,
                nextHeight,
              ),
              orientation: {
                heading: viewer.camera.heading,
                pitch: viewer.camera.pitch,
                roll: 0,
              },
              duration: 0.55,
            });
          } else {
            viewer.camera.zoomIn(carto.height * 0.55);
          }
          viewer.scene.requestRender();
        }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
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
        setViewerReady(true);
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
      setViewerReady(false);
      try {
        removeCameraListener?.();
      } catch {
        // ignore
      }
      try {
        removeWebglListeners?.();
      } catch {
        // ignore
      }
      try {
        clickHandler?.destroy?.();
      } catch {
        // ignore
      }
      dataSourcesRef.current = {};
      entityMapsByLayerRef.current = createEmptyLayerEntityMaps();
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
  }, [sensorMode, activeLayers.solar_terminator, viewerReady]);

  // Sync camera flyTo commands with proper high-altitude nadir centering
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    if (!v || v.isDestroyed() || !Cesium || !viewerReady || cameraTarget.seq === lastSeqRef.current) {
      return;
    }
    lastSeqRef.current = cameraTarget.seq;
    const targetHeight = zoomToCesiumHeightMeters(cameraTarget.zoom);
    v.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        cameraTarget.lon,
        cameraTarget.lat,
        targetHeight,
      ),
      orientation: {
        heading: targetHeight > 200_000 ? 0 : Cesium.Math.toRadians(cameraTarget.bearing ?? 0),
        pitch: computeCesiumPitchRadians(Cesium, targetHeight, cameraTarget.pitch),
        roll: 0,
      },
      duration: 1.5,
    });
  }, [cameraTarget, viewerReady]);

  // Google Earth bottom-right control actions (Zoom +, Zoom -, Compass Reset, 2D/3D Toggle)
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    if (
      !v ||
      v.isDestroyed() ||
      !Cesium ||
      !viewerReady ||
      !cameraAction ||
      cameraAction.seq === lastActionSeqRef.current
    ) {
      return;
    }
    lastActionSeqRef.current = cameraAction.seq;

    const getCenterGround = () => {
      const canvas = v.scene.canvas;
      const centerPx = new Cesium.Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2);
      const picked = v.camera.pickEllipsoid(centerPx, v.scene.globe.ellipsoid);
      if (picked) return picked;
      const carto = v.camera.positionCartographic;
      return carto ? Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, 0) : null;
    };

    if (cameraAction.kind === 'zoomIn') {
      const h = v.camera.positionCartographic?.height || 100_000;
      v.camera.zoomIn(h * 0.55);
      v.scene.requestRender();
    } else if (cameraAction.kind === 'zoomOut') {
      const h = v.camera.positionCartographic?.height || 100_000;
      v.camera.zoomOut(h * 0.9);
      v.scene.requestRender();
    } else if (cameraAction.kind === 'resetNorth') {
      const ground = getCenterGround();
      if (ground) {
        const range = Cesium.Cartesian3.distance(v.camera.positionWC, ground);
        v.camera.flyToBoundingSphere(new Cesium.BoundingSphere(ground, 0), {
          offset: new Cesium.HeadingPitchRange(0, v.camera.pitch, Math.max(450, range)),
          duration: 0.5,
        });
      }
      v.scene.requestRender();
    } else if (cameraAction.kind === 'toggleTilt') {
      const ground = getCenterGround();
      if (ground) {
        const range = Cesium.Cartesian3.distance(v.camera.positionWC, ground);
        const curMapPitch = 90 + Cesium.Math.toDegrees(v.camera.pitch);
        const nextCesiumPitch = Cesium.Math.toRadians(curMapPitch > 15 ? -90 : -32);
        v.camera.flyToBoundingSphere(new Cesium.BoundingSphere(ground, 0), {
          offset: new Cesium.HeadingPitchRange(
            v.camera.heading,
            nextCesiumPitch,
            Math.max(450, range),
          ),
          duration: 0.55,
        });
      }
      v.scene.requestRender();
    }
  }, [cameraAction, viewerReady]);

  // Smooth Cockpit View (-7° forward pitch) & Satellite Orbit Lock in CesiumJS 3D
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    if (!v || v.isDestroyed() || !Cesium || !viewerReady || !cameraLock) return;

    if (cameraLock.mode === 'cockpit') {
      const flight = data.flights.find((f) => f.hex === cameraLock.hex);
      if (!flight) return;
      const altMeters = Math.max(600, Math.round(flight.altBaro * 0.3048) + 80);
      v.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(flight.lon, flight.lat, altMeters),
        orientation: {
          heading: Cesium.Math.toRadians(Number.isFinite(flight.track) ? flight.track : 0),
          pitch: Cesium.Math.toRadians(-7),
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
          pitch: Cesium.Math.toRadians(-90),
          roll: 0,
        },
        duration: 1.7,
      });
      v.scene.requestRender();
    }
  }, [cameraLock, data.flights, data.satellites, viewerReady]);

  // Shared fault-isolated per-layer billboard sync helper using shared pseudo-3D earthSprites
  const syncBillboardDataSource = (
    layerKey: CesiumLayerDsKey,
    enabled: boolean,
    populate: (
      addBillboard: (
        id: string,
        lat: number,
        lon: number,
        altMeters: number,
        spriteKey: EarthSpriteKey,
        sizePx: number,
        entity: EarthEntity,
        headingDeg?: number,
        labelText?: string,
      ) => void,
    ) => void,
  ) => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    const ds = dataSourcesRef.current[layerKey];
    if (!v || v.isDestroyed() || !Cesium || !viewerReady || !ds) return;

    const nextMap = new Map<string, EarthEntity>();
    const seenIds = new Set<string>();
    const nearFarScale = new Cesium.NearFarScalar(1_500, 1.24, 20_000_000, 0.66);

    ds.entities.suspendEvents();
    try {
      ds.entities.removeAll();
      if (enabled) {
        populate((id, lat, lon, altMeters, spriteKey, sizePx, entity, headingDeg, labelText) => {
          if (!id || seenIds.has(id)) return;
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
          const safeAlt = Number.isFinite(altMeters) ? altMeters : 1000;
          seenIds.add(id);
          try {
            ds.entities.add({
              id,
              position: Cesium.Cartesian3.fromDegrees(lon, lat, safeAlt),
              billboard: {
                image: getEarthSpriteDataUrl(spriteKey),
                width: sizePx,
                height: sizePx,
                rotation:
                  typeof headingDeg === 'number' && Number.isFinite(headingDeg)
                    ? -Cesium.Math.toRadians(headingDeg)
                    : 0,
                verticalOrigin: Cesium.VerticalOrigin.CENTER,
                horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                scaleByDistance: nearFarScale,
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
              },
              ...(labelText
                ? {
                    label: {
                      text: labelText,
                      font: '600 11px system-ui, sans-serif',
                      fillColor: Cesium.Color.WHITE,
                      outlineColor: Cesium.Color.BLACK,
                      outlineWidth: 2,
                      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                      pixelOffset: new Cesium.Cartesian2(0, -(sizePx / 2 + 10)),
                      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 7_500_000),
                      disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    },
                  }
                : {}),
            });
            nextMap.set(id, entity);
          } catch {
            // Skip malformed/duplicate Cesium entity cleanly
          }
        });
      }
    } finally {
      ds.entities.resumeEvents();
    }

    entityMapsByLayerRef.current[layerKey] = nextMap;
    v.scene.requestRender();
  };

  // Layer 1: Submarine Cables (isolated CustomDataSource, capped cleanly at 350 geodesic segments)
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    const ds = dataSourcesRef.current.cables;
    if (!v || v.isDestroyed() || !Cesium || !viewerReady || !ds) return;

    const nextMap = new Map<string, EarthEntity>();
    const seenIds = new Set<string>();

    ds.entities.suspendEvents();
    try {
      ds.entities.removeAll();
      if (activeLayers.cables && data.cablesGeoJson?.features?.length) {
        const features = data.cablesGeoJson.features;
        const MAX_CABLE_SEGMENTS = 350;
        const featStep =
          features.length > MAX_CABLE_SEGMENTS
            ? Math.ceil(features.length / MAX_CABLE_SEGMENTS)
            : 1;
        let cableSegCount = 0;

        for (let i = 0; i < features.length && cableSegCount < MAX_CABLE_SEGMENTS; i += featStep) {
          const feat = features[i];
          const geom = feat?.geometry;
          if (!geom) continue;
          const props = (feat.properties || {}) as Record<string, unknown>;
          const cableName = String(props.name || 'كابل ألياف ضوئية بحري');
          const cableColor =
            typeof props.color === 'string' && props.color.trim() ? props.color.trim() : '#22d3ee';
          const parsedColor = (
            Cesium.Color.fromCssColorString(cableColor) ?? Cesium.Color.CYAN
          ).withAlpha(0.78);
          const lines: number[][][] =
            geom.type === 'LineString'
              ? [geom.coordinates]
              : geom.type === 'MultiLineString'
                ? geom.coordinates
                : [];

          for (let j = 0; j < lines.length && cableSegCount < MAX_CABLE_SEGMENTS; j++) {
            const line = lines[j];
            if (!Array.isArray(line) || line.length < 2) continue;
            const flatCoords: number[] = [];
            const step = line.length > 60 ? Math.ceil(line.length / 45) : 1;
            for (let k = 0; k < line.length; k += step) {
              const pt = line[k];
              if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
                flatCoords.push(pt[0], pt[1]);
              }
            }
            const lastPt = line[line.length - 1];
            if (
              Array.isArray(lastPt) &&
              Number.isFinite(lastPt[0]) &&
              Number.isFinite(lastPt[1])
            ) {
              flatCoords.push(lastPt[0], lastPt[1]);
            }
            if (flatCoords.length < 4) continue;

            const cid = `cab:${String(props.id || i)}:${j}:${cableSegCount}`;
            if (seenIds.has(cid)) continue;
            seenIds.add(cid);

            const midPt = line[Math.floor(line.length / 2)];
            try {
              ds.entities.add({
                id: cid,
                polyline: {
                  positions: Cesium.Cartesian3.fromDegreesArray(flatCoords),
                  width: 2.0,
                  material: parsedColor,
                  arcType: Cesium.ArcType.GEODESIC,
                },
              });
              nextMap.set(cid, {
                kind: 'cable',
                data: {
                  id: String(props.id || cableName),
                  name: cableName,
                  color: cableColor,
                  lat: Number((midPt?.[1] ?? 0).toFixed(4)),
                  lon: Number((midPt?.[0] ?? 0).toFixed(4)),
                },
              });
              cableSegCount++;
            } catch {
              // Skip invalid cable polyline cleanly
            }
          }
        }
      }
    } finally {
      ds.entities.resumeEvents();
    }

    entityMapsByLayerRef.current.cables = nextMap;
    v.scene.requestRender();
  }, [activeLayers.cables, data.cablesGeoJson, viewerReady]);

  // Layer 2: Earthquakes (isolated CustomDataSource)
  useEffect(() => {
    syncBillboardDataSource('quakes', activeLayers.earthquakes, (addBillboard) => {
      for (const q of data.earthquakes.slice(0, 260)) {
        const size = Math.max(20, Math.min(44, 14 + q.mag * 4.2));
        addBillboard(
          `eq:${q.id}`,
          q.lat,
          q.lon,
          2000,
          q.mag >= 4.8 ? 'quakeMajorSprite' : 'quakeSprite',
          size,
          { kind: 'earthquake', data: q },
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.earthquakes, data.earthquakes, viewerReady]);

  // Layer 3: Live Aviation (isolated CustomDataSource — zoom-adaptive pseudo-3D aircraft sprites)
  useEffect(() => {
    syncBillboardDataSource('flights', activeLayers.flights, (addBillboard) => {
      const vp = useEarthStore.getState().viewport;
      const adaptive = selectZoomAdaptiveFlights(data.flights, vp.zoom, vp.lat, vp.lon);
      const prioritized =
        adaptive.length > 900
          ? [...adaptive]
              .sort(
                (a, b) =>
                  Math.hypot(a.lat - vp.lat, a.lon - vp.lon) -
                  Math.hypot(b.lat - vp.lat, b.lon - vp.lon),
              )
              .slice(0, 900)
          : adaptive;
      for (const f of prioritized) {
        addBillboard(
          `fl:${f.hex}`,
          f.lat,
          f.lon,
          Math.max(500, f.altBaro * 0.3048),
          f.mil ? 'militaryJetSprite' : 'commercialJetSprite',
          f.mil ? 32 : 26,
          { kind: 'flight', data: f },
          f.track,
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.flights, data.flights, flightZoomTier, viewerReady]);

  // Layer 4: Satellites & ISS (isolated CustomDataSource)
  useEffect(() => {
    syncBillboardDataSource('satellites', activeLayers.satellites, (addBillboard) => {
      for (const s of data.satellites.slice(0, 180)) {
        addBillboard(
          `sat:${s.noradId}`,
          s.lat,
          s.lon,
          Math.max(150_000, s.altitudeKm * 1000),
          s.isIss ? 'issSprite' : 'satelliteSprite',
          s.isIss ? 40 : 26,
          { kind: 'satellite', data: s },
          undefined,
          s.isIss ? 'ISS' : undefined,
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.satellites, data.satellites, viewerReady]);

  // Layer 5: Disasters & Volcanoes (isolated CustomDataSource)
  useEffect(() => {
    syncBillboardDataSource('disasters', activeLayers.disasters, (addBillboard) => {
      for (const d of data.disasters.slice(0, 150)) {
        addBillboard(`dis:${d.id}`, d.lat, d.lon, 3000, 'disasterSprite', 26, {
          kind: 'disaster',
          data: d,
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.disasters, data.disasters, viewerReady]);

  // Layer 6: Strategic Chokepoints (isolated CustomDataSource)
  useEffect(() => {
    syncBillboardDataSource('chokepoints', activeLayers.chokepoints, (addBillboard) => {
      for (const c of data.chokepoints) {
        addBillboard(`chk:${c.id}`, c.lat, c.lon, 1500, 'chokepointSprite', 26, {
          kind: 'chokepoint',
          data: c,
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.chokepoints, data.chokepoints, viewerReady]);

  // Layer 7: Upcoming Space Launches (isolated CustomDataSource)
  useEffect(() => {
    syncBillboardDataSource('launches', activeLayers.launches, (addBillboard) => {
      for (const l of data.launches) {
        addBillboard(`ln:${l.id}`, l.lat, l.lon, 3000, 'launchSprite', 30, {
          kind: 'launch',
          data: l,
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.launches, data.launches, viewerReady]);

  // Layer 8: Global Multi-Source & YouTube Live 24/7 Webcams (ZERO truncation)
  useEffect(() => {
    syncBillboardDataSource('webcams', activeLayers.webcams, (addBillboard) => {
      for (const w of data.webcams) {
        const isYt = w.provider === 'youtube_live';
        addBillboard(
          `cam:${w.id}`,
          w.lat,
          w.lon,
          1200,
          isYt ? 'youtubeWebcamSprite' : 'webcamSprite',
          isYt ? 30 : 24,
          { kind: 'webcam', data: w },
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.webcams, data.webcams, viewerReady]);

  // Layer 9: World TV by Country (84+ country hubs synced with /nl-tv M3U feeds)
  useEffect(() => {
    syncBillboardDataSource('news', activeLayers.live_news, (addBillboard) => {
      for (const hub of data.countryTvHubs) {
        addBillboard(
          `tv:${hub.id}`,
          hub.lat,
          hub.lon,
          2500,
          'tvCountrySprite',
          28,
          { kind: 'country_tv', data: hub },
          undefined,
          `${hub.countryCode} · ${hub.countryNameAr}`,
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.live_news, data.countryTvHubs, viewerReady]);

  // Layer 10: World Radio Pins (450+ live global stations)
  useEffect(() => {
    syncBillboardDataSource('radio', activeLayers.radio_live, (addBillboard) => {
      for (const r of data.radioStations.slice(0, 450)) {
        addBillboard(`rad:${r.id}`, r.lat, r.lon, 1800, 'radioSprite', 23, {
          kind: 'radio_live',
          data: r,
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayers.radio_live, data.radioStations, viewerReady]);

  // Layer 11: «موقعي» (My Location) Beacon (isolated CustomDataSource)
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    const ds = dataSourcesRef.current.userLocation;
    if (!v || v.isDestroyed() || !Cesium || !viewerReady || !ds) return;

    ds.entities.suspendEvents();
    try {
      ds.entities.removeAll();
      if (userLocation && Number.isFinite(userLocation.lat) && Number.isFinite(userLocation.lon)) {
        ds.entities.add({
          id: 'user-location-beacon',
          position: Cesium.Cartesian3.fromDegrees(userLocation.lon, userLocation.lat, 800),
          billboard: {
            image: getEarthSpriteDataUrl('userBeaconSprite'),
            width: 38,
            height: 38,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
          label: {
            text: 'موقعي',
            font: '700 13px system-ui, sans-serif',
            fillColor: Cesium.Color.fromCssColorString('#fef08a'),
            outlineColor: Cesium.Color.fromCssColorString('#020617'),
            outlineWidth: 3,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            pixelOffset: new Cesium.Cartesian2(0, -30),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          },
        });
      }
    } finally {
      ds.entities.resumeEvents();
    }
    v.scene.requestRender();
  }, [userLocation, viewerReady]);

  // Layer 12: Solar Terminator Night Polygon when Google Photorealistic 3D Tiles hide default globe
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    const ds = dataSourcesRef.current.terminator;
    if (!v || v.isDestroyed() || !Cesium || !viewerReady || !ds) return;

    ds.entities.suspendEvents();
    try {
      ds.entities.removeAll();
      if (activeLayers.solar_terminator && (isGoogle3dTileset || !v.scene.globe.show)) {
        const nightFeat = data.solarTerminator?.features?.find(
          (f) => (f.properties as Record<string, unknown> | undefined)?.kind === 'night_shadow',
        );
        const lineFeat = data.solarTerminator?.features?.find(
          (f) => (f.properties as Record<string, unknown> | undefined)?.kind === 'terminator_line',
        );

        const polyCoords =
          nightFeat?.geometry?.type === 'Polygon' ? nightFeat.geometry.coordinates?.[0] : null;
        if (Array.isArray(polyCoords) && polyCoords.length >= 4) {
          const flat: number[] = [];
          for (const pt of polyCoords) {
            if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
              flat.push(pt[0], pt[1]);
            }
          }
          if (flat.length >= 6) {
            ds.entities.add({
              id: 'terminator-night-poly',
              polygon: {
                hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
                material: Cesium.Color.fromCssColorString('#020616').withAlpha(0.42),
                height: 1500,
              },
            });
          }
        }

        const lineCoords =
          lineFeat?.geometry?.type === 'LineString' ? lineFeat.geometry.coordinates : null;
        if (Array.isArray(lineCoords) && lineCoords.length >= 2) {
          const flatLine: number[] = [];
          for (const pt of lineCoords) {
            if (Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
              flatLine.push(pt[0], pt[1]);
            }
          }
          if (flatLine.length >= 4) {
            ds.entities.add({
              id: 'terminator-twilight-line',
              polyline: {
                positions: Cesium.Cartesian3.fromDegreesArray(flatLine),
                width: 2.2,
                material: Cesium.Color.fromCssColorString('#fbbf24').withAlpha(0.78),
                arcType: Cesium.ArcType.GEODESIC,
              },
            });
          }
        }
      }
    } finally {
      ds.entities.resumeEvents();
    }
    v.scene.requestRender();
  }, [activeLayers.solar_terminator, data.solarTerminator, isGoogle3dTileset, viewerReady]);

  // Layer 13: Live Geomagnetic Space Weather (North & South Aurora Ovals in dsSpaceWeather)
  useEffect(() => {
    const v = viewerRef.current;
    const Cesium = window.Cesium;
    const ds = dataSourcesRef.current.spaceWeather;
    if (!v || v.isDestroyed() || !Cesium || !viewerReady || !ds) return;

    ds.entities.suspendEvents();
    try {
      ds.entities.removeAll();
      if (activeLayers.space_weather) {
        const kp = data.spaceWeather?.kpIndex ?? 2;
        let radiusDeg = 18;
        let outerHex = '#22c55e';
        let outerAlpha = 0.55;
        let innerHex = '#6ee7b7';

        if (kp >= 6) {
          radiusDeg = 28;
          outerHex = '#ec4899';
          outerAlpha = 0.78;
          innerHex = '#f472b6';
        } else if (kp >= 4) {
          radiusDeg = 23;
          outerHex = '#f59e0b';
          outerAlpha = 0.65;
          innerHex = '#a3e635';
        }

        const poles: ReadonlyArray<{ id: string; lat: number; lon: number }> = [
          { id: 'north', lat: 80.65, lon: -72.68 },
          { id: 'south', lat: -80.65, lon: 107.32 },
        ];

        for (const pole of poles) {
          const outerDegs = computeAuroraRingDegreesHeights(pole.lat, pole.lon, radiusDeg, 110_000);
          const innerDegs = computeAuroraRingDegreesHeights(
            pole.lat,
            pole.lon,
            radiusDeg - 2.3,
            115_000,
          );

          ds.entities.add({
            id: `aurora-${pole.id}-outer`,
            polyline: {
              positions: Cesium.Cartesian3.fromDegreesArrayHeights(outerDegs),
              width: 7,
              material: new Cesium.PolylineGlowMaterialProperty({
                glowPower: 0.35,
                color: Cesium.Color.fromCssColorString(outerHex).withAlpha(outerAlpha),
              }),
              arcType: Cesium.ArcType.NONE,
            },
          });

          ds.entities.add({
            id: `aurora-${pole.id}-inner`,
            polyline: {
              positions: Cesium.Cartesian3.fromDegreesArrayHeights(innerDegs),
              width: 3,
              material: new Cesium.PolylineGlowMaterialProperty({
                glowPower: 0.25,
                color: Cesium.Color.fromCssColorString(innerHex).withAlpha(0.75),
              }),
              arcType: Cesium.ArcType.NONE,
            },
          });
        }
      }
    } finally {
      ds.entities.resumeEvents();
    }
    v.scene.requestRender();
  }, [activeLayers.space_weather, data.spaceWeather, viewerReady]);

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
