/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * «عين الإله» (NL Earth) — Main Full-Viewport 3D Geospatial Intelligence Studio.
 * - Default Engine: MapLibre GL JS 60 FPS Globe (Desktop & Mobile)
 * - Optional Engine: Lazy CDN CesiumJS + Google Photorealistic 3D Tiles (Desktop only)
 * - Strictly mounts ONLY ONE engine at a time so GPU/RAM never double-allocate.
 */

import React, { useEffect } from 'react';
import { AlertTriangle, Orbit, RotateCcw, X } from 'lucide-react';
import { MapLibreGlobeEngine } from './engines/MapLibreGlobeEngine';
import { CesiumGlobeEngine } from './engines/CesiumGlobeEngine';
import { useEarthDataLayers } from './hooks/useEarthDataLayers';
import { EarthHudOverlay } from './components/EarthHudOverlay';
import { LayerControlDrawer } from './components/LayerControlDrawer';
import { SensorModeBar } from './components/SensorModeBar';
import { EntityTelemetryCard } from './components/EntityTelemetryCard';
import { EarthHistoricalCompareModal } from './components/EarthHistoricalCompareModal';
import { EarthCockpitHud } from './components/EarthCockpitHud';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl';
import {
  EARTH_ENTITY_KIND_TO_LAYER,
  findEarthEntity,
  listEarthEntitySummaries,
  summarizeEarthEntity,
  syncEarthDataBundle,
} from './earthEntityBridge';
import { useEarthStore } from './store/useEarthStore';
import type { EarthEngine, EarthLayerId, EarthSensorMode } from './types/earth.types';

const EARTH_BOOKMARKS: Record<string, { lat: number; lon: number; zoom: number; pitch: number; label: string }> = {
  morocco: { lat: 31.7917, lon: -7.0926, zoom: 5.5, pitch: 28, label: 'Morocco' },
  gibraltar: { lat: 35.98, lon: -5.55, zoom: 9.2, pitch: 48, label: 'Gibraltar Strait' },
  'nyc-3d': { lat: 40.7128, lon: -74.006, zoom: 13.5, pitch: 60, label: 'New York City' },
  'tokyo-3d': { lat: 35.6762, lon: 139.6503, zoom: 13, pitch: 58, label: 'Tokyo' },
  iss: { lat: 0, lon: 0, zoom: 3.2, pitch: 25, label: 'ISS' },
};

export interface EarthPageProps {
  onClose?: () => void;
}

interface EarthEngineErrorBoundaryProps {
  engine: EarthEngine;
  onSwitchToLightGlobe: () => void;
  children: React.ReactNode;
}

interface EarthEngineErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class EarthEngineErrorBoundary extends React.Component<
  EarthEngineErrorBoundaryProps,
  EarthEngineErrorBoundaryState
> {
  constructor(props: EarthEngineErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): EarthEngineErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'حدث تعطل مؤقت في محرك الخريطة.',
    };
  }

  componentDidCatch(error: unknown): void {
    console.warn('EarthEngineErrorBoundary caught render error:', error);
  }

  componentDidUpdate(prevProps: EarthEngineErrorBoundaryProps): void {
    if (prevProps.engine !== this.props.engine && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        dir="rtl"
        className="flex h-full w-full items-center justify-center bg-[#020612] p-6 text-center text-slate-100"
      >
        <div className="max-w-md rounded-2xl border border-amber-400/30 bg-slate-950/80 p-6 shadow-2xl shadow-black/75 backdrop-blur-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-white">
            توقف محرك العرض ثلاثي الأبعاد مؤقتاً
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            تعذر استكمال العرض على محرك{' '}
            {this.props.engine === 'cesium' ? 'CesiumJS 3D' : 'MapLibre Globe'}. يمكنك العودة فوراً
            إلى الكرة الأرضية الخفيفة (60 FPS) أو إعادة المحاولة.
          </p>
          {this.state.errorMessage && (
            <p className="mt-2 truncate rounded-lg bg-black/40 px-2.5 py-1 font-mono text-[10px] text-slate-400">
              {this.state.errorMessage}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                this.props.onSwitchToLightGlobe();
              }}
              className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-500"
            >
              التبديل إلى الكرة الخفيفة (MapLibre 60FPS)
            </button>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

const KEY_TO_SENSOR: Record<string, EarthSensorMode> = {
  '1': 'optical',
  '2': 'crt',
  '3': 'nvg',
  '4': 'flir',
};

export const EarthPage: React.FC<EarthPageProps> = ({ onClose }) => {
  const engine = useEarthStore((s) => s.engine);
  const cameraLock = useEarthStore((s) => s.cameraLock);
  const isHistoricalCompareOpen = useEarthStore((s) => s.isHistoricalCompareOpen);
  const setEngine = useEarthStore((s) => s.setEngine);
  const setSensorMode = useEarthStore((s) => s.setSensorMode);
  const setSelectedEntity = useEarthStore((s) => s.setSelectedEntity);
  const setDrawerOpen = useEarthStore((s) => s.setDrawerOpen);
  const clearCameraLock = useEarthStore((s) => s.clearCameraLock);
  const setHistoricalCompareOpen = useEarthStore((s) => s.setHistoricalCompareOpen);

  const data = useEarthDataLayers();

  // Sync live layer data bundle for agent entity discovery
  useEffect(() => {
    syncEarthDataBundle(data);
    return () => {
      syncEarthDataBundle(null);
    };
  }, [data]);

  // Register unified NL Earth agent control handler + state reader
  useEffect(() => {
    const readEarthState = (scope = 'all') => {
      const s = useEarthStore.getState();
      const base = {
        engine: s.engine,
        sensorMode: s.sensorMode,
        isDrawerOpen: s.isDrawerOpen,
        isHistoricalCompareOpen: s.isHistoricalCompareOpen,
        cameraLock: s.cameraLock,
      };
      if (scope === 'viewport') return { viewport: s.viewport };
      if (scope === 'layers') {
        return {
          activeLayers: s.activeLayers,
          layerCounts: s.layerCounts,
          flightsMode: s.flightsMode,
          satelliteGroup: s.satelliteGroup,
        };
      }
      if (scope === 'selected_entity') {
        return { selectedEntity: s.selectedEntity ? summarizeEarthEntity(s.selectedEntity) : null };
      }
      if (scope === 'space_weather') return { spaceWeather: s.spaceWeather, weatherRadar: s.weatherRadar };
      if (scope === 'historical') return { isHistoricalCompareOpen: s.isHistoricalCompareOpen };
      return {
        ...base,
        viewport: s.viewport,
        activeLayers: Object.entries(s.activeLayers)
          .filter(([, on]) => on)
          .map(([id]) => id),
        layerCounts: s.layerCounts,
        flightsMode: s.flightsMode,
        satelliteGroup: s.satelliteGroup,
        selectedEntity: s.selectedEntity ? summarizeEarthEntity(s.selectedEntity) : null,
        spaceWeather: s.spaceWeather,
      };
    };

    const unregHandler = registerPageCommandHandler('earth', (command, params = {}) => {
      const cmd = (command || '').trim().toLowerCase();
      const s = useEarthStore.getState();

      if (cmd === 'read_state') {
        const scope = typeof params.scope === 'string' ? params.scope : 'all';
        return { ok: true, message: 'Read NL Earth state.', data: readEarthState(scope) };
      }
      if (cmd === 'set_engine') {
        const eng = String(params.engine || params.query || '').toLowerCase();
        if (eng !== 'maplibre' && eng !== 'cesium') {
          return { ok: false, message: 'Invalid engine (expected maplibre or cesium).' };
        }
        if (eng === 'cesium' && typeof window !== 'undefined' && window.innerWidth < 768) {
          return { ok: false, message: 'Cesium 3D is disabled on viewports narrower than 768px.' };
        }
        s.setEngine(eng);
        return { ok: true, message: `Switched Earth engine to ${eng}.`, data: { engine: eng } };
      }
      if (cmd === 'set_sensor') {
        const mode = String(params.mode || params.sensor || params.query || '').toLowerCase();
        if (mode !== 'optical' && mode !== 'crt' && mode !== 'nvg' && mode !== 'flir') {
          return { ok: false, message: 'Invalid sensor mode (optical|crt|nvg|flir).' };
        }
        s.setSensorMode(mode);
        return { ok: true, message: `Switched sensor mode to ${mode}.`, data: { sensorMode: mode } };
      }
      if (cmd === 'fly_bookmark') {
        const id = String(params.id || params.query || '').trim().toLowerCase();
        if (id === 'iss') {
          s.setLayerActive('satellites', true);
          s.setSatelliteGroup('stations');
          const iss = findEarthEntity({ kind: 'satellite', isIss: true });
          if (iss && iss.kind === 'satellite') {
            s.setSelectedEntity(iss);
            s.setCameraLock({ mode: 'orbit', noradId: iss.data.noradId, label: iss.data.name });
            s.flyTo({ lat: iss.data.lat, lon: iss.data.lon, zoom: 3.5, pitch: 28, bearing: 0 });
            return { ok: true, message: 'Tracking the ISS in orbit.', data: summarizeEarthEntity(iss) as unknown as Record<string, unknown> };
          }
          return { ok: true, message: 'Enabled satellites layer to locate the ISS.' };
        }
        const bm = EARTH_BOOKMARKS[id];
        if (!bm) {
          return { ok: false, message: `Unknown bookmark "${id}".` };
        }
        s.flyTo({ lat: bm.lat, lon: bm.lon, zoom: bm.zoom, pitch: bm.pitch, bearing: 0 });
        return { ok: true, message: `Flying to ${bm.label}.`, data: bm };
      }
      if (cmd === 'fly_to') {
        const lat = Number(params.lat);
        const lon = Number(params.lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          const zoom = Number.isFinite(Number(params.zoom)) ? Number(params.zoom) : 9.5;
          const pitch = Number.isFinite(Number(params.pitch)) ? Number(params.pitch) : zoom >= 10 ? 50 : 26;
          const bearing = Number.isFinite(Number(params.bearing)) ? Number(params.bearing) : 0;
          s.flyTo({ lat, lon, zoom, pitch, bearing });
          return { ok: true, message: `Flying to (${lat.toFixed(2)}, ${lon.toFixed(2)}).`, data: { lat, lon, zoom } };
        }
        const q = String(params.query || '').trim().toLowerCase();
        const bm = EARTH_BOOKMARKS[q];
        if (bm) {
          s.flyTo({ lat: bm.lat, lon: bm.lon, zoom: bm.zoom, pitch: bm.pitch, bearing: 0 });
          return { ok: true, message: `Flying to ${bm.label}.`, data: bm };
        }
        return { ok: false, message: 'Provide valid lat/lon coordinates or a bookmark id.' };
      }
      if (cmd === 'camera_adjust') {
        if (typeof params.zoomDelta === 'number') {
          s.dispatchCameraAction(params.zoomDelta >= 0 ? 'zoomIn' : 'zoomOut');
          return { ok: true, message: params.zoomDelta >= 0 ? 'Zoomed in.' : 'Zoomed out.' };
        }
        if (typeof params.pitch === 'number' || typeof params.bearing === 'number' || typeof params.zoomLevel === 'number') {
          s.flyTo({
            lat: s.viewport.lat,
            lon: s.viewport.lon,
            zoom: Number.isFinite(Number(params.zoomLevel)) ? Number(params.zoomLevel) : s.viewport.zoom,
            pitch: Number.isFinite(Number(params.pitch)) ? Math.max(0, Math.min(85, Number(params.pitch))) : s.viewport.pitch ?? 20,
            bearing: Number.isFinite(Number(params.bearing)) ? Number(params.bearing) : s.viewport.bearing ?? 0,
          });
          return { ok: true, message: 'Adjusted camera angle.' };
        }
        if (params.resetNorth) {
          s.dispatchCameraAction('resetNorth');
          return { ok: true, message: 'Reset camera heading north.' };
        }
        s.dispatchCameraAction('toggleTilt');
        return { ok: true, message: 'Toggled camera tilt.' };
      }
      if (cmd === 'toggle_layers') {
        const enable = Array.isArray(params.enable) ? params.enable : [];
        const disable = Array.isArray(params.disable) ? params.disable : [];
        for (const id of enable) {
          if (typeof id === 'string') s.setLayerActive(id as EarthLayerId, true);
        }
        for (const id of disable) {
          if (typeof id === 'string') s.setLayerActive(id as EarthLayerId, false);
        }
        if (params.flightsMode === 'all' || params.flightsMode === 'mil') {
          s.setFlightsMode(params.flightsMode);
        }
        if (params.satelliteGroup === 'stations' || params.satelliteGroup === 'active') {
          s.setSatelliteGroup(params.satelliteGroup);
        }
        if (typeof params.drawerOpen === 'boolean') {
          s.setDrawerOpen(params.drawerOpen);
        }
        return { ok: true, message: 'Updated Earth layers.', data: readEarthState('layers') };
      }
      if (cmd === 'list_entities') {
        const results = listEarthEntitySummaries({
          kind: typeof params.kind === 'string' ? params.kind : undefined,
          query: typeof params.query === 'string' ? params.query : undefined,
          country: typeof params.country === 'string' ? params.country : undefined,
          mil: typeof params.mil === 'boolean' ? params.mil : undefined,
          isIss: typeof params.isIss === 'boolean' ? params.isIss : undefined,
          minMag: typeof params.minMag === 'number' ? params.minMag : undefined,
          limit: typeof params.limit === 'number' ? params.limit : 10,
        });
        return { ok: true, message: `Found ${results.length} Earth entities.`, data: { results } };
      }
      if (cmd === 'select_entity') {
        const kindStr = typeof params.kind === 'string' ? params.kind : undefined;
        if (params.enableLayer !== false && kindStr) {
          const mappedLayer = EARTH_ENTITY_KIND_TO_LAYER[kindStr as keyof typeof EARTH_ENTITY_KIND_TO_LAYER];
          if (mappedLayer) s.setLayerActive(mappedLayer, true);
        }
        const entity = findEarthEntity({
          kind: kindStr,
          id: typeof params.id === 'string' ? params.id : undefined,
          query: typeof params.query === 'string' ? params.query : undefined,
          country: typeof params.country === 'string' ? params.country : undefined,
          mil: typeof params.mil === 'boolean' ? params.mil : undefined,
          isIss: typeof params.isIss === 'boolean' ? params.isIss : undefined,
        });
        if (!entity) {
          return { ok: false, message: 'No matching Earth entity found in active layers.' };
        }
        s.setSelectedEntity(entity);
        const summary = summarizeEarthEntity(entity);
        if (params.flyTo !== false) {
          s.flyTo({ lat: summary.lat, lon: summary.lon, zoom: 7.5, pitch: 40, bearing: 0 });
        }
        if (params.cameraLock === 'cockpit' && entity.kind === 'flight') {
          s.setCameraLock({ mode: 'cockpit', hex: entity.data.hex, label: entity.data.flight || entity.data.hex });
        } else if (params.cameraLock === 'orbit' && entity.kind === 'satellite') {
          s.setCameraLock({ mode: 'orbit', noradId: entity.data.noradId, label: entity.data.name });
        }
        return { ok: true, message: `Selected ${summary.label}.`, data: summary as unknown as Record<string, unknown> };
      }
      if (cmd === 'entity_action') {
        const action = String(params.action || params.query || '').toLowerCase();
        if (action === 'close') {
          s.setSelectedEntity(null);
          return { ok: true, message: 'Closed entity card.' };
        }
        if (action === 'unlock') {
          s.clearCameraLock();
          return { ok: true, message: 'Released camera lock.' };
        }
        if (action === 'cockpit_lock' && s.selectedEntity?.kind === 'flight') {
          s.setCameraLock({ mode: 'cockpit', hex: s.selectedEntity.data.hex, label: s.selectedEntity.data.flight || s.selectedEntity.data.hex });
          return { ok: true, message: 'Locked cockpit camera.' };
        }
        if (action === 'orbit_lock' && s.selectedEntity?.kind === 'satellite') {
          s.setCameraLock({ mode: 'orbit', noradId: s.selectedEntity.data.noradId, label: s.selectedEntity.data.name });
          return { ok: true, message: 'Locked orbit camera.' };
        }
        if (action === 'focus' && s.selectedEntity) {
          const sum = summarizeEarthEntity(s.selectedEntity);
          s.flyTo({ lat: sum.lat, lon: sum.lon, zoom: 8.5, pitch: 42, bearing: 0 });
          return { ok: true, message: `Focused on ${sum.label}.` };
        }
        return { ok: false, message: `Entity action "${action}" not applicable.` };
      }
      if (cmd === 'historical_compare') {
        const open = typeof params.open === 'boolean' ? params.open : !s.isHistoricalCompareOpen;
        s.setHistoricalCompareOpen(open);
        return { ok: true, message: open ? 'Opened historical satellite comparison.' : 'Closed historical comparison.', data: { open } };
      }
      return { ok: false, message: `Unsupported earth command "${cmd}".` };
    });

    const unregReader = registerPageStateReader('earth', readEarthState);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

  // Keyboard shortcuts: 1-4 sensor modes, Escape closes modal / releases lock / closes card or drawer
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

      const mapped = KEY_TO_SENSOR[ev.key];
      if (mapped && !useEarthStore.getState().isHistoricalCompareOpen) {
        setSensorMode(mapped);
        return;
      }

      if (ev.key === 'Escape') {
        const state = useEarthStore.getState();
        if (state.isHistoricalCompareOpen) {
          setHistoricalCompareOpen(false);
        } else if (state.cameraLock) {
          clearCameraLock();
        } else if (state.selectedEntity) {
          setSelectedEntity(null);
        } else if (state.isDrawerOpen) {
          setDrawerOpen(false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearCameraLock, setDrawerOpen, setHistoricalCompareOpen, setSelectedEntity, setSensorMode]);

  return (
    <main
      aria-label="عين الإله — NL Earth"
      className="fixed inset-0 z-40 h-[100dvh] w-full overflow-hidden bg-[#020612] select-none"
    >
      {/* Active 3D Globe Engine — strictly exclusive mount inside crash-proof ErrorBoundary; unmount while A/B compare holds 2 WebGL contexts */}
      {!isHistoricalCompareOpen && (
        <EarthEngineErrorBoundary
          key={`boundary-${engine}`}
          engine={engine}
          onSwitchToLightGlobe={() => setEngine('maplibre')}
        >
          {engine === 'cesium' ? (
            <CesiumGlobeEngine key="cesium-engine" data={data} />
          ) : (
            <MapLibreGlobeEngine key="maplibre-engine" data={data} />
          )}
        </EarthEngineErrorBoundary>
      )}

      {/* Tactical Liquid Glass HUD */}
      <EarthHudOverlay data={data} onClose={onClose} />
      <LayerControlDrawer />
      <EntityTelemetryCard data={data} />
      <SensorModeBar />

      {/* Inside-Cockpit Avionics & Canopy HUD */}
      {cameraLock?.mode === 'cockpit' && <EarthCockpitHud data={data} />}

      {/* Active Satellite Orbit Lock Floating Control Banner */}
      {cameraLock?.mode === 'orbit' && (
        <div
          dir="rtl"
          className="pointer-events-auto fixed top-[max(14.75rem,calc(env(safe-area-inset-top,0px)+13.75rem))] left-1/2 z-30 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-emerald-400/35 bg-slate-950/65 px-3.5 py-2 text-xs text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_30px_rgba(0,0,0,0.5)] backdrop-blur-sm sm:top-[max(6.5rem,calc(env(safe-area-inset-top,0px)+5.5rem))]"
        >
          <Orbit className="h-4 w-4 text-emerald-300" />
          <span className="font-medium">
            تتبع المدار · <strong className="font-mono text-emerald-200">{cameraLock.label}</strong>
          </span>
          <button
            type="button"
            onClick={clearCameraLock}
            className="flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-100 transition-colors hover:bg-rose-500/30"
          >
            <X className="h-3 w-3" />
            <span>إلغاء التتبع</span>
          </button>
        </div>
      )}

      {/* Historical Satellite A/B Comparison Overlay (NASA GIBS WMTS) */}
      {isHistoricalCompareOpen && <EarthHistoricalCompareModal />}
    </main>
  );
};

export default EarthPage;
