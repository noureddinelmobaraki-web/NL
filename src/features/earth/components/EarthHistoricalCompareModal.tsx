/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Historical Satellite A/B Comparison Overlay (100% Free, Zero API Key via NASA GIBS WMTS).
 * - Uses MODIS_Terra_CorrectedReflectance_TrueColor GoogleMapsCompatible_Level9 tiles
 * - Smooth synchronized pan/zoom between Date A (Before) and Date B (After)
 * - Draggable vertical wipe slider (mouse, touch & keyboard)
 * - Cleanly destroys both lightweight MapLibre instances on close
 */

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Calendar, Columns2, MoveHorizontal, X } from 'lucide-react';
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

function buildNasaGibsTileUrl(isoDate: string): string {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : getOffsetDateString(-2);
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${safeDate}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
}

function buildCompareStyle(isoDate: string): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      'esri-base': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 12,
      },
      'nasa-gibs': {
        type: 'raster',
        tiles: [buildNasaGibsTileUrl(isoDate)],
        tileSize: 256,
        maxzoom: 9,
      },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#030712' } },
      { id: 'esri-fallback', type: 'raster', source: 'esri-base', paint: { 'raster-opacity': 0.35 } },
      { id: 'gibs-layer', type: 'raster', source: 'nasa-gibs', paint: { 'raster-opacity': 1 } },
    ],
  };
}

const COMPARE_LOCATIONS = [
  { id: 'current', label: 'الموقع الحالي', lat: null as number | null, lon: null as number | null, zoom: 6.5 },
  { id: 'morocco', label: 'المغرب وجبل طارق', lat: 33.4, lon: -6.5, zoom: 6.2 },
  { id: 'nile', label: 'دلتا النيل', lat: 30.8, lon: 31.1, zoom: 7.2 },
  { id: 'amazon', label: 'غابات الأمازون', lat: -8.5, lon: -62.5, zoom: 6.4 },
  { id: 'aral', label: 'بحر آرال', lat: 45.0, lon: 59.5, zoom: 6.6 },
] as const;

export const EarthHistoricalCompareModal: React.FC = () => {
  const viewport = useEarthStore((s) => s.viewport);
  const setHistoricalCompareOpen = useEarthStore((s) => s.setHistoricalCompareOpen);

  // Use 2 days ago for Date B so NASA GIBS global MODIS Terra mosaic is always 100% complete
  const maxDate = getOffsetDateString(-1);
  const [dateA, setDateA] = useState(() => getOffsetDateString(-367));
  const [dateB, setDateB] = useState(() => getOffsetDateString(-2));
  const [splitPct, setSplitPct] = useState(50);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const mapAContainerRef = useRef<HTMLDivElement | null>(null);
  const mapBContainerRef = useRef<HTMLDivElement | null>(null);
  const mapARef = useRef<maplibregl.Map | null>(null);
  const mapBRef = useRef<maplibregl.Map | null>(null);
  const syncingRef = useRef(false);
  const draggingRef = useRef(false);

  // Boot two lightweight synchronized 2D MapLibre instances (zero vector overhead)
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
      maxZoom: 9.5,
      pitchWithRotate: false,
      dragRotate: false,
      attributionControl: false,
      style: buildCompareStyle(dateA),
    });

    const mapB = new maplibregl.Map({
      container: elB,
      center: initialCenter,
      zoom: initialZoom,
      maxZoom: 9.5,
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

    mapA.on('move', onMoveA);
    mapB.on('move', onMoveB);

    mapARef.current = mapA;
    mapBRef.current = mapB;

    return () => {
      mapA.off('move', onMoveA);
      mapB.off('move', onMoveB);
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
    mapA.setStyle(buildCompareStyle(dateA));
  }, [dateA]);

  // Update NASA GIBS WMTS tiles smoothly when Date B changes
  useEffect(() => {
    const mapB = mapBRef.current;
    if (!mapB) return;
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
    mapARef.current?.flyTo({ center: [targetLon, targetLat], zoom: targetZoom, duration: 900 });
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
              NASA GIBS · MODIS Terra True Color (Level 9 · Free WMTS)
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
                setDateA(getOffsetDateString(-367));
                setDateB(getOffsetDateString(-2));
              }}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              سنة
            </button>
            <button
              type="button"
              onClick={() => {
                setDateA(getOffsetDateString(-365 * 3));
                setDateB(getOffsetDateString(-2));
              }}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              3 سنوات
            </button>
            <button
              type="button"
              onClick={() => {
                setDateA(getOffsetDateString(-365 * 5));
                setDateB(getOffsetDateString(-2));
              }}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
            >
              5 سنوات
            </button>
            <button
              type="button"
              onClick={() => {
                setDateA('2025-01-15');
                setDateB('2025-07-15');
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
          اسحب المقبض الأوسط للمقارنة أو حرّك الخريطة للتكبير
        </span>
      </div>

      {/* Synchronized Split-Screen Map Stage */}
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
        {/* Base Layer: Date A (Left / Before) */}
        <div ref={mapAContainerRef} className="absolute inset-0 h-full w-full" />

        {/* Clipped Overlay Layer: Date B (Right / After) */}
        <div
          ref={mapBContainerRef}
          className="absolute inset-0 h-full w-full"
          style={{ clipPath: `inset(0 0 0 ${splitPct}%)` }}
        />

        {/* Corner Date Labels */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-xl border border-amber-400/35 bg-slate-950/80 px-3 py-1 font-mono text-xs text-amber-200 shadow-lg backdrop-blur-md">
          BEFORE · {dateA}
        </div>
        <div className="pointer-events-none absolute top-3 right-3 z-10 rounded-xl border border-cyan-400/35 bg-slate-950/80 px-3 py-1 font-mono text-xs text-cyan-200 shadow-lg backdrop-blur-md">
          AFTER · {dateB}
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
          className="absolute inset-y-0 z-20 flex w-8 -translate-x-1/2 cursor-ew-resize items-center justify-center touch-none focus:outline-none"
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
