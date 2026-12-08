/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Historical Satellite A/B Comparison Overlay (100% Free, Zero API Key via NASA GIBS WMTS).
 * - Strictly renders NASA GIBS VIIRS SNPP True Color Level 9 tiles (automatic MODIS Terra fallback pre-2015-11-24)
 * - No static Esri fallback masking historical tiles
 * - Smooth synchronized pan/zoom between Date A (Before) and Date B (After)
 * - Draggable vertical wipe slider (mouse, touch & keyboard) with forced dir="ltr" clipping
 */

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Calendar, Columns2, Loader2, MoveHorizontal, X } from 'lucide-react';
import { useEarthStore } from '../store/useEarthStore';

function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getOffsetDateString(daysOffset: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + daysOffset);
  return formatIsoDate(dt);
}

function getGibsLayerId(isoDate: string): string {
  return isoDate < '2015-11-24'
    ? 'MODIS_Terra_CorrectedReflectance_TrueColor'
    : 'VIIRS_SNPP_CorrectedReflectance_TrueColor';
}

function buildNasaGibsTileUrl(isoDate: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : getOffsetDateString(-3);
  const layer = getGibsLayerId(safeDate);
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer}/default/${safeDate}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
}

function buildCompareStyle(isoDate: string): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      'nasa-gibs': {
        type: 'raster',
        tiles: [buildNasaGibsTileUrl(isoDate)],
        tileSize: 256,
        maxzoom: 9,
      },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#030712' } },
      { id: 'gibs-layer', type: 'raster', source: 'nasa-gibs', paint: { 'raster-opacity': 1 } },
    ],
  };
}

const COMPARE_LOCATIONS = [
  { id: 'current', label: 'الموقع الحالي', lat: null as number | null, lon: null as number | null, zoom: 6.2 },
  { id: 'morocco', label: 'المغرب وجبل طارق', lat: 33.4, lon: -6.5, zoom: 6.2 },
  { id: 'nile', label: 'دلتا النيل', lat: 30.8, lon: 31.1, zoom: 7.2 },
  { id: 'amazon', label: 'غابات الأمازون', lat: -8.5, lon: -62.5, zoom: 6.4 },
  { id: 'aral', label: 'بحر آرال', lat: 45.0, lon: 59.5, zoom: 6.6 },
] as const;

export const EarthHistoricalCompareModal: React.FC = () => {
  const viewport = useEarthStore((s) => s.viewport);
  const setHistoricalCompareOpen = useEarthStore((s) => s.setHistoricalCompareOpen);

  // Use 3 days ago for Date B so NASA GIBS global mosaic is 100% complete across all longitudes
  const maxDate = getOffsetDateString(-2);
  const [dateA, setDateA] = useState('2019-07-15');
  const [dateB, setDateB] = useState(() => getOffsetDateString(-3));
  const [splitPct, setSplitPct] = useState(50);
  const [loadingA, setLoadingA] = useState(true);
  const [loadingB, setLoadingB] = useState(true);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const mapAContainerRef = useRef<HTMLDivElement | null>(null);
  const mapBContainerRef = useRef<HTMLDivElement | null>(null);
  const mapARef = useRef<maplibregl.Map | null>(null);
  const mapBRef = useRef<maplibregl.Map | null>(null);
  const syncingRef = useRef(false);
  const draggingRef = useRef(false);

  // Boot two lightweight synchronized 2D MapLibre instances (pure NASA GIBS WMTS)
  useEffect(() => {
    const elA = mapAContainerRef.current;
    const elB = mapBContainerRef.current;
    if (!elA || !elB) return;

    const initialZoom = Math.max(2.5, Math.min(8.5, viewport.zoom || 5.2));
    const initialCenter: [number, number] = [viewport.lon, viewport.lat];

    const mapA = new maplibregl.Map({
      container: elA,
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 1.5,
      maxZoom: 8.5,
      pitchWithRotate: false,
      dragRotate: false,
      attributionControl: false,
      style: buildCompareStyle(dateA),
    });

    const mapB = new maplibregl.Map({
      container: elB,
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 1.5,
      maxZoom: 8.5,
      pitchWithRotate: false,
      dragRotate: false,
      attributionControl: false,
      style: buildCompareStyle(dateB),
    });

    const syncFromTo = (src: maplibregl.Map, dst: maplibregl.Map) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      try {
        dst.jumpTo({
          center: src.getCenter(),
          zoom: src.getZoom(),
          bearing: src.getBearing(),
        });
      } finally {
        syncingRef.current = false;
      }
    };

    const onMoveA = () => syncFromTo(mapA, mapB);
    const onMoveB = () => syncFromTo(mapB, mapA);

    const onDataLoadingA = () => setLoadingA(true);
    const onIdleA = () => setLoadingA(false);
    const onDataLoadingB = () => setLoadingB(true);
    const onIdleB = () => setLoadingB(false);

    mapA.on('move', onMoveA);
    mapB.on('move', onMoveB);
    mapA.on('dataloading', onDataLoadingA);
    mapA.on('idle', onIdleA);
    mapA.on('error', onIdleA);
    mapB.on('dataloading', onDataLoadingB);
    mapB.on('idle', onIdleB);
    mapB.on('error', onIdleB);

    mapARef.current = mapA;
    mapBRef.current = mapB;

    return () => {
      mapA.off('move', onMoveA);
      mapB.off('move', onMoveB);
      mapA.off('dataloading', onDataLoadingA);
      mapA.off('idle', onIdleA);
      mapA.off('error', onIdleA);
      mapB.off('dataloading', onDataLoadingB);
      mapB.off('idle', onIdleB);
      mapB.off('error', onIdleB);
      mapA.remove();
      mapB.remove();
      mapARef.current = null;
      mapBRef.current = null;
    };
    // Intentionally initialize once on modal mount; date updates swap styles below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update NASA GIBS WMTS tiles smoothly when Date A changes
  useEffect(() => {
    const mapA = mapARef.current;
    if (!mapA) return;
    setLoadingA(true);
    mapA.setStyle(buildCompareStyle(dateA));
  }, [dateA]);

  // Update NASA GIBS WMTS tiles smoothly when Date B changes
  useEffect(() => {
    const mapB = mapBRef.current;
    if (!mapB) return;
    setLoadingB(true);
    mapB.setStyle(buildCompareStyle(dateB));
  }, [dateB]);

  const updateSplitFromClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(4, Math.min(96, raw)));
  };

  const handleJumpLocation = (lat: number | null, lon: number | null, zoom: number) => {
    const targetLon = lon ?? viewport.lon;
    const targetLat = lat ?? viewport.lat;
    const targetZoom = Math.min(8.5, zoom);
    mapBRef.current?.flyTo({ center: [targetLon, targetLat], zoom: targetZoom, duration: 900 });
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="مقارنة الأقمار الصناعية التاريخية A/B"
      className="pointer-events-auto fixed inset-0 z-50 flex flex-col bg-[#020612]/95 backdrop-blur-xl"
    >
      {/* Top Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/90 px-4 py-2.5 text-slate-100">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
            <Columns2 className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-xs font-semibold text-white sm:text-sm">
              مقارنة الأقمار التاريخية A / B
            </h2>
            <p className="font-mono text-[10px] text-slate-400">
              NASA GIBS · VIIRS SNPP &amp; MODIS Terra True Color (Level 9 · Free WMTS)
            </p>
          </div>
        </div>

        {/* Date A & Date B Pickers + Presets */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-amber-200">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span className="text-[11px] font-medium">قبل (A)</span>
            <input
              type="date"
              min="2000-02-24"
              max={maxDate}
              value={dateA}
              onChange={(e) => e.target.value && setDateA(e.target.value)}
              className="bg-transparent font-mono text-[11px] text-white outline-none [color-scheme:dark]"
            />
          </label>

          <label className="flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-cyan-200">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span className="text-[11px] font-medium">بعد (B)</span>
            <input
              type="date"
              min="2000-02-24"
              max={maxDate}
              value={dateB}
              onChange={(e) => e.target.value && setDateB(e.target.value)}
              className="bg-transparent font-mono text-[11px] text-white outline-none [color-scheme:dark]"
            />
          </label>

          {/* Smart Time Presets */}
          <div className="hidden items-center gap-1 lg:flex">
            <button
              type="button"
              onClick={() => {
                setDateA(getOffsetDateString(-368));
                setDateB(getOffsetDateString(-3));
              }}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              سنة
            </button>
            <button
              type="button"
              onClick={() => {
                setDateA(getOffsetDateString(-365 * 3));
                setDateB(getOffsetDateString(-3));
              }}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              3 سنوات
            </button>
            <button
              type="button"
              onClick={() => {
                setDateA(getOffsetDateString(-365 * 5));
                setDateB(getOffsetDateString(-3));
              }}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              5 سنوات
            </button>
            <button
              type="button"
              onClick={() => {
                setDateA('2024-01-15');
                setDateB('2024-07-15');
              }}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              شتاء ⇄ صيف
            </button>
          </div>

          <button
            type="button"
            onClick={() => setHistoricalCompareOpen(false)}
            aria-label="إغلاق مقارنة الأقمار"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 transition-colors hover:border-rose-400/40 hover:bg-rose-500/20 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Location Quick-Jump Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-slate-950/75 px-4 py-1.5 text-[11px] [scrollbar-width:none]">
        <span className="shrink-0 text-slate-400">مناطق سريعة:</span>
        {COMPARE_LOCATIONS.map((loc) => (
          <button
            key={loc.id}
            type="button"
            onClick={() => handleJumpLocation(loc.lat, loc.lon, loc.zoom)}
            className="shrink-0 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-slate-200 transition-colors hover:border-cyan-400/40 hover:bg-cyan-500/15 hover:text-white"
          >
            {loc.label}
          </button>
        ))}
        <span className="mr-auto hidden font-mono text-[10px] text-slate-400 md:inline">
          اسحب المقبض الأوسط للمقارنة أو حرّك الخريطة للتكبير (حتى Zoom 8.5)
        </span>
      </div>

      {/* Synchronized Split-Screen Map Stage (strict dir="ltr" so clipPath inset matches pointer geometry) */}
      <div
        ref={stageRef}
        dir="ltr"
        className="relative flex-1 overflow-hidden bg-[#030712]"
        onPointerMove={(e) => {
          if (draggingRef.current) {
            updateSplitFromClientX(e.clientX);
          }
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        {/* Underneath Full-Width Layer: Date B (Right / After) */}
        <div
          ref={mapBContainerRef}
          className="pointer-events-auto absolute inset-0 z-10 h-full w-full"
        />

        {/* Top Clipped Layer: Date A (Left / Before) */}
        <div
          ref={mapAContainerRef}
          className="pointer-events-auto absolute inset-0 z-20 h-full w-full"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        />

        {/* Independent Corner Date Badges + Per-Side Tile Loading Indicators */}
        <div
          dir="rtl"
          className="pointer-events-none absolute top-3 left-3 z-30 flex items-center gap-2 rounded-xl border border-amber-400/35 bg-slate-950/85 px-3 py-1 font-mono text-xs text-amber-200 shadow-lg backdrop-blur-md tabular-nums"
        >
          <span>قبل A: {dateA}</span>
          {loadingA && <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />}
        </div>

        <div
          dir="rtl"
          className="pointer-events-none absolute top-3 right-3 z-30 flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-slate-950/85 px-3 py-1 font-mono text-xs text-cyan-200 shadow-lg backdrop-blur-md tabular-nums"
        >
          <span>بعد B: {dateB}</span>
          {loadingB && <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />}
        </div>

        {/* Vertical Draggable Wipe Divider */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="مقبض المقارنة بين التاريخين"
          aria-valuemin={4}
          aria-valuemax={96}
          aria-valuenow={Math.round(splitPct)}
          onPointerDown={(e) => {
            draggingRef.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            updateSplitFromClientX(e.clientX);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(4, p - 3));
            if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(96, p + 3));
          }}
          style={{ left: `${splitPct}%` }}
          className="absolute inset-y-0 z-30 flex w-8 -translate-x-1/2 cursor-ew-resize items-center justify-center touch-none focus:outline-none"
        >
          <div className="h-full w-0.5 bg-white/85 shadow-[0_0_16px_rgba(34,211,238,0.85)]" />
          <div className="absolute flex h-10 w-10 items-center justify-center rounded-full border border-cyan-300/60 bg-slate-950/90 text-cyan-200 shadow-xl shadow-black/70 backdrop-blur-md">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>
      </div>
    </div>
  );
};
