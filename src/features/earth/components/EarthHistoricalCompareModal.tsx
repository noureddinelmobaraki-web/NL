/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Phase 13 — Historical Satellite A/B Comparison Overlay:
 * - Default Mode: Esri World Imagery Wayback (2014–2026 · Street-level High-Res · Zero API Key)
 *   powered by Esri's live release catalog via `/earth/wayback-config`, guaranteeing distinct
 *   historical releases for Date A vs Date B (`releaseA !== releaseB`).
 * - Secondary Mode: NASA GIBS Daily True Color (VIIRS SNPP / MODIS Terra) proxied CORS-safe
 *   through `/earth/gibs-tile` (`maxzoom: 9`, date clamped <= today - 3 days).
 * - Synchronized pan/zoom between Date A (Before) & Date B (After) on a forced `dir="ltr"` stage.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { ArrowLeftRight, Calendar, Columns2, Layers, Loader2, MoveHorizontal, X } from 'lucide-react';

maplibregl.setWorkerUrl(maplibreWorkerUrl);
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import { fetchWaybackConfig, type EarthWaybackRelease } from '../services/earthApiService';
import { useEarthStore } from '../store/useEarthStore';

type CompareSourceMode = 'wayback' | 'gibs';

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

function clampGibsDate(isoDate: string): string {
  const maxAllowed = getOffsetDateString(-3);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return maxAllowed;
  if (isoDate > maxAllowed) return maxAllowed;
  if (isoDate < '2000-02-24') return '2000-02-24';
  return isoDate;
}

function getGibsLayerId(isoDate: string): string {
  return isoDate < '2015-11-24'
    ? 'MODIS_Terra_CorrectedReflectance_TrueColor'
    : 'VIIRS_SNPP_CorrectedReflectance_TrueColor';
}

function buildWaybackTileUrl(releaseNum: number): string {
  return `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${releaseNum}/{z}/{y}/{x}`;
}

function buildProxiedGibsTileUrl(isoDate: string): string {
  const safeDate = clampGibsDate(isoDate);
  const layer = getGibsLayerId(safeDate);
  return `${WORKER_STUDIO_BASE}/earth/gibs-tile?layer=${encodeURIComponent(layer)}&date=${encodeURIComponent(safeDate)}&z={z}&y={y}&x={x}`;
}

function buildCompareStyle(tileUrl: string, maxzoom: number): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      'compare-raster': {
        type: 'raster',
        tiles: [tileUrl],
        tileSize: 256,
        maxzoom,
      },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#030712' } },
      {
        id: 'compare-layer',
        type: 'raster',
        source: 'compare-raster',
        paint: { 'raster-opacity': 1 },
      },
    ],
  };
}

function findClosestReleaseIndex(releases: readonly EarthWaybackRelease[], targetDate: string): number {
  if (releases.length === 0) return -1;
  const targetMs = Date.parse(`${targetDate}T00:00:00Z`);
  if (!Number.isFinite(targetMs)) return releases.length - 1;
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < releases.length; i += 1) {
    const ms = Date.parse(`${releases[i].date}T00:00:00Z`);
    if (!Number.isFinite(ms)) continue;
    const diff = Math.abs(ms - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Resolves two GUARANTEED distinct Esri Wayback releases for Date A and Date B.
 */
function resolveDistinctWaybackPair(
  releases: readonly EarthWaybackRelease[],
  dateA: string,
  dateB: string,
): { releaseA: EarthWaybackRelease | null; releaseB: EarthWaybackRelease | null } {
  if (releases.length === 0) return { releaseA: null, releaseB: null };
  if (releases.length === 1) return { releaseA: releases[0], releaseB: releases[0] };

  let idxA = findClosestReleaseIndex(releases, dateA);
  let idxB = findClosestReleaseIndex(releases, dateB);
  if (idxA < 0) idxA = 0;
  if (idxB < 0) idxB = releases.length - 1;

  if (releases[idxA].releaseNum === releases[idxB].releaseNum) {
    if (idxA > 0) {
      idxA = idxA - 1;
    } else if (idxB < releases.length - 1) {
      idxB = idxB + 1;
    }
  }

  return { releaseA: releases[idxA], releaseB: releases[idxB] };
}

const COMPARE_LOCATIONS = [
  { id: 'current', label: 'الموقع الحالي', lat: null as number | null, lon: null as number | null, zoom: 12.2 },
  { id: 'casablanca', label: 'الدار البيضاء 2014→2026', lat: 33.5731, lon: -7.5898, zoom: 12.2 },
  { id: 'dubai', label: 'دبي وجزر النخيل', lat: 25.1124, lon: 55.139, zoom: 12.2 },
  { id: 'cairo', label: 'العاصمة الإدارية - مصر', lat: 30.0131, lon: 31.7378, zoom: 12.2 },
  { id: 'neom', label: 'نيوم - السعودية', lat: 28.08, lon: 35.12, zoom: 12.2 },
  { id: 'aral', label: 'بحر آرال', lat: 45.0, lon: 59.5, zoom: 12.2 },
] as const;

export const EarthHistoricalCompareModal: React.FC = () => {
  const viewport = useEarthStore((s) => s.viewport);
  const setHistoricalCompareOpen = useEarthStore((s) => s.setHistoricalCompareOpen);

  const maxGibsDate = getOffsetDateString(-4);
  const [sourceMode, setSourceMode] = useState<CompareSourceMode>('wayback');
  const [releases, setReleases] = useState<EarthWaybackRelease[]>([]);
  const [catalogReady, setCatalogReady] = useState(false);

  const [dateA, setDateA] = useState('2014-02-20');
  const [dateB, setDateB] = useState(() => getOffsetDateString(-4));
  const [splitPct, setSplitPct] = useState(50);
  const [loadingA, setLoadingA] = useState(true);
  const [loadingB, setLoadingB] = useState(true);
  const [activeLocationId, setActiveLocationId] = useState<string>('current');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const mapAContainerRef = useRef<HTMLDivElement | null>(null);
  const mapBContainerRef = useRef<HTMLDivElement | null>(null);
  const mapARef = useRef<maplibregl.Map | null>(null);
  const mapBRef = useRef<maplibregl.Map | null>(null);
  const syncingRef = useRef(false);
  const draggingRef = useRef(false);

  // Allow Escape key to dismiss compare modal smoothly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHistoricalCompareOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setHistoricalCompareOpen]);

  // Fetch live Esri Wayback release catalog once on modal mount (auto-fallback to GIBS if unreachable)
  useEffect(() => {
    const controller = new AbortController();
    fetchWaybackConfig(controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        if (list.length >= 2) {
          setReleases(list);
          // Default Date B to the latest real Esri Wayback release (2026)
          const latest = list[list.length - 1];
          if (latest?.date) setDateB(latest.date);
          // Default Date A to the earliest available 2014 Wayback release (#10 / 2014-02-20)
          const earliest2014 =
            list.find((r) => r.releaseNum === 10) ||
            list.find((r) => r.date.startsWith('2014-')) ||
            list[0];
          if (earliest2014?.date && earliest2014.releaseNum !== latest.releaseNum) {
            setDateA(earliest2014.date);
          } else if (list[0]?.date) {
            setDateA(list[0].date);
          }
        } else {
          setSourceMode('gibs');
          setDateA('2020-07-15');
          setDateB(getOffsetDateString(-4));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSourceMode('gibs');
          setDateA('2020-07-15');
          setDateB(getOffsetDateString(-4));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCatalogReady(true);
        }
      });

    return () => controller.abort();
  }, []);

  const waybackPair = useMemo(
    () => resolveDistinctWaybackPair(releases, dateA, dateB),
    [releases, dateA, dateB],
  );

  const activeConfig = useMemo(() => {
    if (sourceMode === 'wayback' && waybackPair.releaseA && waybackPair.releaseB) {
      return {
        tileA: buildWaybackTileUrl(waybackPair.releaseA.releaseNum),
        tileB: buildWaybackTileUrl(waybackPair.releaseB.releaseNum),
        labelA: waybackPair.releaseA.date,
        labelB: waybackPair.releaseB.date,
        maxzoom: 18,
        rasterMaxZoom: 18,
      };
    }
    const clampedA = clampGibsDate(dateA);
    const clampedB = clampGibsDate(dateB);
    return {
      tileA: buildProxiedGibsTileUrl(clampedA),
      tileB: buildProxiedGibsTileUrl(clampedB),
      labelA: clampedA,
      labelB: clampedB,
      maxzoom: 8.5,
      rasterMaxZoom: 8,
    };
  }, [sourceMode, waybackPair, dateA, dateB]);

  // Boot two synchronized 2D MapLibre instances once catalog check finishes (zero black screen)
  useEffect(() => {
    if (!catalogReady) return;
    const elA = mapAContainerRef.current;
    const elB = mapBContainerRef.current;
    if (!elA || !elB) return;

    const initialMaxZ = activeConfig.maxzoom;
    const initialZoom = Math.max(
      2.5,
      Math.min(
        sourceMode === 'gibs' ? 7.5 : initialMaxZ - 0.5,
        viewport.zoom > 3 ? viewport.zoom : sourceMode === 'wayback' ? 12.2 : 5.8,
      ),
    );
    const initialCenter: [number, number] = [viewport.lon, viewport.lat];

    const isMobileViewport =
      window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)').matches;
    const cappedPixelRatio = Math.min(window.devicePixelRatio || 1, isMobileViewport ? 1.5 : 2);

    const mapA = new maplibregl.Map({
      container: elA,
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 1.5,
      maxZoom: initialMaxZ,
      pixelRatio: cappedPixelRatio,
      pitchWithRotate: false,
      dragRotate: false,
      attributionControl: false,
      style: buildCompareStyle(activeConfig.tileA, activeConfig.rasterMaxZoom),
    });

    const mapB = new maplibregl.Map({
      container: elB,
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 1.5,
      maxZoom: initialMaxZ,
      pixelRatio: cappedPixelRatio,
      pitchWithRotate: false,
      dragRotate: false,
      attributionControl: false,
      style: buildCompareStyle(activeConfig.tileB, activeConfig.rasterMaxZoom),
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
    // Boot once when catalogReady turns true; subsequent tile/mode swaps update cleanly below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogReady]);

  // Swap styles smoothly when source mode or Date A / Date B changes
  useEffect(() => {
    const mapA = mapARef.current;
    const mapB = mapBRef.current;
    if (!mapA || !mapB) return;

    mapA.setMaxZoom(activeConfig.maxzoom);
    mapB.setMaxZoom(activeConfig.maxzoom);
    const clampTarget = sourceMode === 'gibs' ? 7.5 : activeConfig.maxzoom;
    if (mapA.getZoom() > clampTarget) {
      mapA.setZoom(clampTarget);
    }
    if (mapB.getZoom() > clampTarget) {
      mapB.setZoom(clampTarget);
    }

    setLoadingA(true);
    setLoadingB(true);
    mapA.setStyle(buildCompareStyle(activeConfig.tileA, activeConfig.rasterMaxZoom));
    mapB.setStyle(buildCompareStyle(activeConfig.tileB, activeConfig.rasterMaxZoom));
  }, [activeConfig.tileA, activeConfig.tileB, activeConfig.maxzoom, activeConfig.rasterMaxZoom, sourceMode]);

  const switchSourceMode = (nextMode: CompareSourceMode) => {
    if (nextMode === 'gibs') {
      const mapA = mapARef.current;
      const mapB = mapBRef.current;
      if (mapA) {
        mapA.setMaxZoom(8.5);
        if (mapA.getZoom() > 7.5) mapA.setZoom(Math.min(mapA.getZoom(), 7.5));
      }
      if (mapB) {
        mapB.setMaxZoom(8.5);
        if (mapB.getZoom() > 7.5) mapB.setZoom(Math.min(mapB.getZoom(), 7.5));
      }
      setDateA('2020-07-15');
      setDateB(getOffsetDateString(-4));
    } else if (releases.length >= 2) {
      const latest = releases[releases.length - 1];
      const earliest2014 =
        releases.find((r) => r.releaseNum === 10) ||
        releases.find((r) => r.date.startsWith('2014-')) ||
        releases[0];
      if (earliest2014?.date) setDateA(earliest2014.date);
      if (latest?.date) setDateB(latest.date);
    }
    setSourceMode(nextMode);
  };

  const updateSplitFromClientX = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(4, Math.min(96, raw)));
  };

  const handleJumpLocation = (id: string, lat: number | null, lon: number | null, zoom: number) => {
    setActiveLocationId(id);
    const targetLon = lon ?? viewport.lon;
    const targetLat = lat ?? viewport.lat;
    const targetZoom = Math.min(sourceMode === 'gibs' ? 7.5 : activeConfig.maxzoom - 0.5, zoom);
    mapBRef.current?.flyTo({ center: [targetLon, targetLat], zoom: targetZoom, duration: 900 });
  };

  const handleSwapDates = () => {
    setDateA(dateB);
    setDateB(dateA);
  };

  const minDate = sourceMode === 'wayback' ? (releases[0]?.date || '2014-02-20') : '2000-02-24';
  const maxDate =
    sourceMode === 'wayback'
      ? (releases[releases.length - 1]?.date || maxGibsDate)
      : maxGibsDate;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="مقارنة الأقمار الصناعية التاريخية A/B"
      className="pointer-events-auto fixed inset-0 z-50 flex h-[100dvh] flex-col bg-[#020612]/95 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[env(safe-area-inset-bottom,0px)] sm:pt-0 sm:pb-0"
    >
      {/* Top Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-slate-950/55 px-4 py-2.5 text-slate-100 backdrop-blur-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
            <Columns2 className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-xs font-semibold text-white sm:text-sm">
              مقارنة الأقمار التاريخية A / B
            </h2>
            <p className="font-mono text-[10px] text-slate-300/80">
              {sourceMode === 'wayback'
                ? `Esri World Imagery Wayback (2014–2026 · ${releases.length} إصدار · دقة حتى الشوارع)`
                : 'NASA GIBS · VIIRS SNPP & MODIS Terra Daily True Color (Level 8.5)'}
            </p>
          </div>
        </div>

        {/* Source Mode Toggle Pill */}
        <div
          className="flex items-center rounded-xl border border-white/15 bg-slate-950/55 p-0.5 text-[11px] backdrop-blur-sm"
          role="group"
          aria-label="مصدر صور الأقمار"
        >
          <button
            type="button"
            disabled={releases.length < 2}
            onClick={() => switchSourceMode('wayback')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors ${
              sourceMode === 'wayback'
                ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/40'
                : releases.length >= 2
                  ? 'text-slate-300 hover:text-white'
                  : 'cursor-not-allowed text-slate-600'
            }`}
          >
            <Layers className="h-3 w-3" />
            <span>أقمار عالية الدقة (Esri Wayback)</span>
          </button>
          <button
            type="button"
            onClick={() => switchSourceMode('gibs')}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition-colors ${
              sourceMode === 'gibs'
                ? 'bg-amber-500/25 text-amber-100 ring-1 ring-amber-400/40'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span>رصد يومي (NASA GIBS)</span>
          </button>
        </div>

        {/* Date A & Date B Pickers + Presets + Close */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/55 px-2.5 py-1 text-amber-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-sm">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="text-[11px] font-medium">قبل (A)</span>
            <input
              type="date"
              min={minDate}
              max={maxDate}
              value={dateA}
              onChange={(e) => e.target.value && setDateA(e.target.value)}
              className="bg-transparent font-mono text-base text-white outline-none [color-scheme:dark] sm:text-[11px]"
            />
          </label>

          <button
            type="button"
            onClick={handleSwapDates}
            aria-label="تبديل تاريخ A و B"
            title="تبديل التاريخين A ⇄ B"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-slate-950/55 text-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-sm transition-colors hover:border-cyan-400/45 hover:bg-white/[0.12] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 sm:h-7 sm:w-7"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>

          <label className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/55 px-2.5 py-1 text-cyan-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-sm">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
            <span className="text-[11px] font-medium">بعد (B)</span>
            <input
              type="date"
              min={minDate}
              max={maxDate}
              value={dateB}
              onChange={(e) => e.target.value && setDateB(e.target.value)}
              className="bg-transparent font-mono text-base text-white outline-none [color-scheme:dark] sm:text-[11px]"
            />
          </label>

          {/* Quick Time Span Presets */}
          <div className="hidden items-center gap-1 xl:flex">
            <button
              type="button"
              onClick={() => {
                setDateA(sourceMode === 'wayback' ? (releases[0]?.date || '2014-02-20') : '2014-07-15');
                setDateB(maxDate);
              }}
              className="rounded-lg border border-white/15 bg-slate-950/55 px-2 py-1 text-[11px] text-slate-200 backdrop-blur-sm hover:bg-white/[0.14]"
            >
              2014 ⇄ الآن
            </button>
            <button
              type="button"
              onClick={() => {
                setDateA(getOffsetDateString(-365 * 5));
                setDateB(maxDate);
              }}
              className="rounded-lg border border-white/15 bg-slate-950/55 px-2 py-1 text-[11px] text-slate-200 backdrop-blur-sm hover:bg-white/[0.14]"
            >
              5 سنوات
            </button>
            <button
              type="button"
              onClick={() => {
                setDateA(getOffsetDateString(-365 * 2));
                setDateB(maxDate);
              }}
              className="rounded-lg border border-white/15 bg-slate-950/55 px-2 py-1 text-[11px] text-slate-200 backdrop-blur-sm hover:bg-white/[0.14]"
            >
              سنتان
            </button>
          </div>

          <button
            type="button"
            onClick={() => setHistoricalCompareOpen(false)}
            aria-label="إغلاق مقارنة الأقمار"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/55 text-slate-200 backdrop-blur-sm transition-colors hover:border-rose-400/45 hover:bg-rose-500/20 hover:text-white sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Location Quick-Jump Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/15 bg-slate-950/55 px-4 py-1.5 text-[11px] backdrop-blur-sm [scrollbar-width:none]">
        <span className="shrink-0 text-slate-400">مناطق سريعة:</span>
        {COMPARE_LOCATIONS.map((loc) => {
          const isActive = activeLocationId === loc.id;
          return (
            <button
              key={loc.id}
              type="button"
              onClick={() => handleJumpLocation(loc.id, loc.lat, loc.lon, loc.zoom)}
              className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                isActive
                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/30'
                  : 'border-white/15 bg-slate-950/55 text-slate-100 hover:border-cyan-400/45 hover:bg-cyan-500/15'
              }`}
            >
              {loc.label}
            </button>
          );
        })}
        <span className="mr-auto hidden font-mono text-[10px] text-slate-400 lg:inline">
          اسحب المقبض الأوسط للمقارنة أو كبّر حتى مستوى الشوارع (Zoom {activeConfig.maxzoom})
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
        {!catalogReady && (
          <div
            dir="rtl"
            className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2.5 bg-[#030712]/90 text-xs text-slate-200"
          >
            <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
            <span>جارٍ تحميل فهرس الإصدارات التاريخية لصور الأقمار الصناعية...</span>
          </div>
        )}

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
          className="pointer-events-none absolute top-3 left-3 z-30 flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/55 px-3 py-1 font-mono text-xs text-amber-200 shadow-lg backdrop-blur-sm tabular-nums"
        >
          <span>قبل A: {activeConfig.labelA}</span>
          {sourceMode === 'wayback' && waybackPair.releaseA && (
            <span className="text-[10px] text-amber-300/75">#{waybackPair.releaseA.releaseNum}</span>
          )}
          {loadingA && <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />}
        </div>

        <div
          dir="rtl"
          className="pointer-events-none absolute top-3 right-3 z-30 flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/55 px-3 py-1 font-mono text-xs text-cyan-200 shadow-lg backdrop-blur-sm tabular-nums"
        >
          <span>بعد B: {activeConfig.labelB}</span>
          {sourceMode === 'wayback' && waybackPair.releaseB && (
            <span className="text-[10px] text-cyan-300/75">#{waybackPair.releaseB.releaseNum}</span>
          )}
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
          className="group absolute inset-y-0 z-30 flex w-8 -translate-x-1/2 cursor-ew-resize items-center justify-center touch-none focus:outline-none"
        >
          <div className="h-full w-0.5 bg-white/85 shadow-[0_0_14px_rgba(34,211,238,0.85)]" />
          <div className="absolute flex h-10 w-10 items-center justify-center rounded-full border border-cyan-300/60 bg-slate-950/75 text-cyan-200 shadow-xl shadow-black/70 backdrop-blur-sm transition-transform duration-150 group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-cyan-300">
            <MoveHorizontal className="h-4 w-4" />
          </div>
        </div>
      </div>
    </div>
  );
};
