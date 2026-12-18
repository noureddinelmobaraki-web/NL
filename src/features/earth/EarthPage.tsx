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
import { useEarthStore } from './store/useEarthStore';
import type { EarthEngine, EarthSensorMode } from './types/earth.types';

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
      className="fixed inset-0 z-40 h-screen w-screen overflow-hidden bg-[#020612] select-none"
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
          className="pointer-events-auto fixed top-[6.5rem] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-emerald-400/35 bg-slate-950/65 px-3.5 py-2 text-xs text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_30px_rgba(0,0,0,0.5)] backdrop-blur-sm"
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
