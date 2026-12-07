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
import { Navigation, Orbit, X } from 'lucide-react';
import { MapLibreGlobeEngine } from './engines/MapLibreGlobeEngine';
import { CesiumGlobeEngine } from './engines/CesiumGlobeEngine';
import { useEarthDataLayers } from './hooks/useEarthDataLayers';
import { EarthHudOverlay } from './components/EarthHudOverlay';
import { LayerControlDrawer } from './components/LayerControlDrawer';
import { SensorModeBar } from './components/SensorModeBar';
import { EntityTelemetryCard } from './components/EntityTelemetryCard';
import { EarthHistoricalCompareModal } from './components/EarthHistoricalCompareModal';
import { useEarthStore } from './store/useEarthStore';
import type { EarthSensorMode } from './types/earth.types';

export interface EarthPageProps {
  onClose?: () => void;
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
      {/* Active 3D Globe Engine — strictly exclusive mount */}
      {engine === 'cesium' ? (
        <CesiumGlobeEngine key="cesium-engine" data={data} />
      ) : (
        <MapLibreGlobeEngine key="maplibre-engine" data={data} />
      )}

      {/* Tactical Liquid Glass HUD */}
      <EarthHudOverlay data={data} onClose={onClose} />
      <LayerControlDrawer />
      <EntityTelemetryCard data={data} />
      <SensorModeBar />

      {/* Active Cockpit View / Orbit Lock Floating Control Banner */}
      {cameraLock && (
        <div
          dir="rtl"
          className="pointer-events-auto fixed top-[6.5rem] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-2xl border border-cyan-400/35 bg-slate-950/88 px-3.5 py-2 text-xs text-slate-100 shadow-2xl shadow-black/70 backdrop-blur-xl"
        >
          {cameraLock.mode === 'cockpit' ? (
            <Navigation className="h-4 w-4 text-cyan-300" />
          ) : (
            <Orbit className="h-4 w-4 text-emerald-300" />
          )}
          <span className="font-medium">
            {cameraLock.mode === 'cockpit' ? 'وضع قمرة القيادة' : 'تتبع المدار'} ·{' '}
            <strong className="font-mono text-cyan-200">{cameraLock.label}</strong>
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
