/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { create } from 'zustand';
import type {
  EarthCameraAction,
  EarthCameraActionKind,
  EarthCameraLock,
  EarthCameraTarget,
  EarthConfig,
  EarthEngine,
  EarthEntity,
  EarthLayerId,
  EarthSensorMode,
  EarthUserLocation,
  EarthViewportTelemetry,
  SpaceWeatherInfo,
  WeatherRadarInfo,
} from '../types/earth.types';

export const DEFAULT_ACTIVE_LAYERS: Record<EarthLayerId, boolean> = {
  flights: false,
  satellites: false,
  launches: false,
  space_weather: false,
  earthquakes: true,
  disasters: false,
  cables: false,
  chokepoints: false,
  webcams: false,
  live_news: false,
  radio_live: false,
  weather_radar: false,
  solar_terminator: true,
};

export const INITIAL_LAYER_COUNTS: Record<EarthLayerId, number> = {
  flights: 0,
  satellites: 0,
  launches: 0,
  space_weather: 0,
  earthquakes: 0,
  disasters: 0,
  cables: 0,
  chokepoints: 0,
  webcams: 0,
  live_news: 0,
  radio_live: 0,
  weather_radar: 0,
  solar_terminator: 1,
};

interface EarthStoreState {
  engine: EarthEngine;
  sensorMode: EarthSensorMode;
  activeLayers: Record<EarthLayerId, boolean>;
  selectedEntity: EarthEntity | null;
  cameraTarget: EarthCameraTarget;
  viewport: EarthViewportTelemetry;
  layerCounts: Record<EarthLayerId, number>;
  layerLoading: Partial<Record<EarthLayerId, boolean>>;
  isDrawerOpen: boolean;
  flightsMode: 'all' | 'mil';
  satelliteGroup: 'stations' | 'active';
  config: EarthConfig | null;
  spaceWeather: SpaceWeatherInfo | null;
  weatherRadar: WeatherRadarInfo | null;
  cameraLock: EarthCameraLock | null;
  cameraAction: EarthCameraAction | null;
  isHistoricalCompareOpen: boolean;
  userLocation: EarthUserLocation | null;

  setEngine: (engine: EarthEngine) => void;
  setSensorMode: (mode: EarthSensorMode) => void;
  toggleLayer: (layer: EarthLayerId) => void;
  setLayerActive: (layer: EarthLayerId, active: boolean) => void;
  setSelectedEntity: (entity: EarthEntity | null) => void;
  flyTo: (target: Omit<EarthCameraTarget, 'seq'>) => void;
  dispatchCameraAction: (kind: EarthCameraActionKind) => void;
  setViewport: (viewport: EarthViewportTelemetry) => void;
  setLayerCount: (layer: EarthLayerId, count: number) => void;
  setLayerLoading: (layer: EarthLayerId, loading: boolean) => void;
  setDrawerOpen: (open: boolean) => void;
  toggleDrawer: () => void;
  setFlightsMode: (mode: 'all' | 'mil') => void;
  setSatelliteGroup: (group: 'stations' | 'active') => void;
  setConfig: (config: EarthConfig | null) => void;
  setSpaceWeather: (info: SpaceWeatherInfo | null) => void;
  setWeatherRadar: (info: WeatherRadarInfo | null) => void;
  setCameraLock: (lock: EarthCameraLock | null) => void;
  clearCameraLock: () => void;
  setHistoricalCompareOpen: (open: boolean) => void;
  setUserLocation: (loc: EarthUserLocation | null) => void;
  resetSession: () => void;
}

export const useEarthStore = create<EarthStoreState>((set) => ({
  engine: 'maplibre',
  sensorMode: 'optical',
  activeLayers: { ...DEFAULT_ACTIVE_LAYERS },
  selectedEntity: null,
  // Start focused over Morocco / Mediterranean / Atlantic globe perspective
  cameraTarget: {
    lat: 31.7917,
    lon: -7.0926,
    zoom: 2.35,
    pitch: 20,
    bearing: 0,
    seq: 1,
  },
  viewport: {
    lat: 31.7917,
    lon: -7.0926,
    zoom: 2.35,
    altitudeKm: 11200,
    pitch: 20,
    bearing: 0,
  },
  layerCounts: { ...INITIAL_LAYER_COUNTS },
  layerLoading: {},
  isDrawerOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : false,
  flightsMode: 'all',
  satelliteGroup: 'stations',
  config: null,
  spaceWeather: null,
  weatherRadar: null,
  cameraLock: null,
  cameraAction: null,
  isHistoricalCompareOpen: false,
  userLocation: null,

  setEngine: (engine) => set({ engine }),
  setSensorMode: (sensorMode) => set({ sensorMode }),
  toggleLayer: (layer) =>
    set((s) => ({
      activeLayers: { ...s.activeLayers, [layer]: !s.activeLayers[layer] },
    })),
  setLayerActive: (layer, active) =>
    set((s) =>
      s.activeLayers[layer] === active
        ? s
        : { activeLayers: { ...s.activeLayers, [layer]: active } },
    ),
  setSelectedEntity: (selectedEntity) => set({ selectedEntity }),
  flyTo: (target) =>
    set((s) => ({
      cameraLock: null,
      cameraTarget: {
        ...target,
        seq: s.cameraTarget.seq + 1,
      },
    })),
  dispatchCameraAction: (kind) =>
    set((s) => ({
      cameraLock: null,
      cameraAction: {
        kind,
        seq: (s.cameraAction?.seq ?? 0) + 1,
      },
    })),
  setViewport: (viewport) => set({ viewport }),
  setLayerCount: (layer, count) =>
    set((s) =>
      s.layerCounts[layer] === count
        ? s
        : { layerCounts: { ...s.layerCounts, [layer]: count } },
    ),
  setLayerLoading: (layer, loading) =>
    set((s) =>
      s.layerLoading[layer] === loading
        ? s
        : { layerLoading: { ...s.layerLoading, [layer]: loading } },
    ),
  setDrawerOpen: (isDrawerOpen) => set({ isDrawerOpen }),
  toggleDrawer: () => set((s) => ({ isDrawerOpen: !s.isDrawerOpen })),
  setFlightsMode: (flightsMode) => set({ flightsMode }),
  setSatelliteGroup: (satelliteGroup) => set({ satelliteGroup }),
  setConfig: (config) => set({ config }),
  setSpaceWeather: (spaceWeather) => set({ spaceWeather }),
  setWeatherRadar: (weatherRadar) => set({ weatherRadar }),
  setCameraLock: (cameraLock) => set({ cameraLock }),
  clearCameraLock: () => set((s) => (s.cameraLock === null ? s : { cameraLock: null })),
  setHistoricalCompareOpen: (isHistoricalCompareOpen) => set({ isHistoricalCompareOpen }),
  setUserLocation: (userLocation) => set({ userLocation }),
  resetSession: () =>
    set({
      selectedEntity: null,
      cameraLock: null,
      isHistoricalCompareOpen: false,
      sensorMode: 'optical',
      engine: 'maplibre',
    }),
}));
