/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Top tactical Liquid Glass command bar for NL Earth («عين الإله»):
 * - Brand mark + quick global bookmarks (including live ISS tracking)
 * - Live Nominatim search with automatic AR/EN Wikipedia enrichment
 * - Engine switcher (MapLibre 60FPS default ⇄ Lazy CDN CesiumJS Google 3D on Desktop)
 * - Layer drawer toggle & close button
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Columns2,
  Compass,
  Crosshair,
  Layers,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { GodsEyeIcon } from './GodsEyeIcon';
import { enrichPlaceWithWikipedia, searchEarthPlaces } from '../services/earthApiService';
import { useEarthStore } from '../store/useEarthStore';
import type { EarthBookmark, EarthLayerDataBundle, EarthPlaceResult } from '../types/earth.types';

const QUICK_BOOKMARKS: readonly EarthBookmark[] = [
  {
    id: 'morocco',
    label: 'المغرب',
    iso2: 'MA',
    lat: 31.7917,
    lon: -7.0926,
    zoom: 5.2,
    pitch: 32,
  },
  {
    id: 'gibraltar',
    label: 'مضيق جبل طارق',
    lat: 35.9667,
    lon: -5.5833,
    zoom: 8.6,
    pitch: 45,
  },
  {
    id: 'nyc-3d',
    label: 'نيويورك 3D',
    lat: 40.7128,
    lon: -74.006,
    zoom: 13.8,
    pitch: 58,
    preferCesium: true,
  },
  {
    id: 'tokyo-3d',
    label: 'طوكيو 3D',
    lat: 35.6762,
    lon: 139.6503,
    zoom: 13.6,
    pitch: 58,
    preferCesium: true,
  },
  {
    id: 'iss',
    label: 'محطة الفضاء ISS',
    lat: 0,
    lon: 0,
    zoom: 4.1,
    pitch: 28,
    trackIss: true,
  },
];

interface EarthHudOverlayProps {
  data: EarthLayerDataBundle;
  onClose?: () => void;
}

export const EarthHudOverlay: React.FC<EarthHudOverlayProps> = ({ data, onClose }) => {
  const engine = useEarthStore((s) => s.engine);
  const isDrawerOpen = useEarthStore((s) => s.isDrawerOpen);
  const isHistoricalCompareOpen = useEarthStore((s) => s.isHistoricalCompareOpen);
  const activeLayers = useEarthStore((s) => s.activeLayers);
  const config = useEarthStore((s) => s.config);
  const viewport = useEarthStore((s) => s.viewport);
  const userLocation = useEarthStore((s) => s.userLocation);
  const setEngine = useEarthStore((s) => s.setEngine);
  const toggleDrawer = useEarthStore((s) => s.toggleDrawer);
  const setHistoricalCompareOpen = useEarthStore((s) => s.setHistoricalCompareOpen);
  const flyTo = useEarthStore((s) => s.flyTo);
  const dispatchCameraAction = useEarthStore((s) => s.dispatchCameraAction);
  const setLayerActive = useEarthStore((s) => s.setLayerActive);
  const setSelectedEntity = useEarthStore((s) => s.setSelectedEntity);
  const setUserLocation = useEarthStore((s) => s.setUserLocation);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<EarthPlaceResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [locating, setLocating] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [pendingIssJump, setPendingIssJump] = useState(false);
  const [activeBookmarkId, setActiveBookmarkId] = useState<string | null>(null);

  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => {
      const desktopNow = window.innerWidth >= 768;
      setIsDesktop(desktopNow);
      if (!desktopNow && useEarthStore.getState().engine === 'cesium') {
        useEarthStore.getState().setEngine('maplibre');
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Close search dropdown on outside click
  useEffect(() => {
    const onPointerDown = (ev: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(ev.target as Node)) {
        setShowDropdown(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Debounced Nominatim live place search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const list = await searchEarthPlaces(trimmed, controller.signal);
        setResults(list);
        setShowDropdown(true);
      } catch {
        setResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 360);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Complete queued ISS jump as soon as SGP4 catalog propagates ISS coordinates
  useEffect(() => {
    if (!pendingIssJump) return;
    const iss = data.satellites.find((s) => s.isIss || s.noradId === 25544);
    if (!iss) return;
    setPendingIssJump(false);
    flyTo({ lat: iss.lat, lon: iss.lon, zoom: 4.1, pitch: 28, bearing: 0 });
    setSelectedEntity({ kind: 'satellite', data: iss });
  }, [pendingIssJump, data.satellites, flyTo, setSelectedEntity]);

  const handleSelectPlace = (place: EarthPlaceResult) => {
    setShowDropdown(false);
    setQuery(place.name);
    flyTo({ lat: place.lat, lon: place.lon, zoom: 11.2, pitch: 48, bearing: 0 });
    setSelectedEntity({ kind: 'place', data: place });

    enrichPlaceWithWikipedia(place)
      .then((enriched) => {
        const current = useEarthStore.getState().selectedEntity;
        if (current?.kind === 'place' && current.data.id === place.id) {
          setSelectedEntity({ kind: 'place', data: enriched });
        }
      })
      .catch(() => {});
  };

  const handleBookmarkClick = (bm: EarthBookmark) => {
    setActiveBookmarkId(bm.id);
    if (bm.trackIss) {
      setLayerActive('satellites', true);
      const iss = data.satellites.find((s) => s.isIss || s.noradId === 25544);
      if (iss) {
        flyTo({ lat: iss.lat, lon: iss.lon, zoom: 4.1, pitch: 28, bearing: 0 });
        setSelectedEntity({ kind: 'satellite', data: iss });
      } else {
        setPendingIssJump(true);
      }
      return;
    }

    if (bm.id === 'gibraltar') {
      setLayerActive('chokepoints', true);
    }
    flyTo({ lat: bm.lat, lon: bm.lon, zoom: bm.zoom, pitch: bm.pitch, bearing: 0 });
  };

  const handleMyLocation = () => {
    const flyToCasablancaFallback = () => {
      setLocating(false);
      setUserLocation({ lat: 33.5731, lon: -7.5898, updatedAt: Date.now() });
      flyTo({ lat: 33.5731, lon: -7.5898, zoom: 12.5, pitch: 48, bearing: 0 });
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      flyToCasablancaFallback();
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        const accuracy =
          typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : undefined;
        setUserLocation({ lat, lon, accuracy, updatedAt: Date.now() });
        flyTo({
          lat,
          lon,
          zoom: 12.5,
          pitch: 48,
          bearing: 0,
        });
      },
      () => {
        flyToCasablancaFallback();
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60_000 },
    );
  };

  const activeLayerCount = Object.values(activeLayers).filter(Boolean).length;
  const currentBearing = viewport.bearing ?? 0;
  const isTilted3D = (viewport.pitch ?? 0) > 15;

  return (
    <>
      <header
        dir="rtl"
        className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col gap-2 px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] sm:px-4 sm:pt-3"
      >
      {/* Primary Tactical Bar */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-slate-950/48 px-3 py-2 text-slate-100 shadow-[0_16px_48px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm">
        {/* Brand + Search */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex shrink-0 items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/12 text-cyan-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <GodsEyeIcon className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <h1 className="whitespace-nowrap text-sm font-semibold tracking-tight text-white">
                عين الإله
              </h1>
              <p className="hidden whitespace-nowrap font-mono text-[10px] tracking-wider text-slate-300/80 sm:block">
                NL EARTH · {engine === 'cesium' ? '3D TILES' : 'GLOBE 60FPS'}
              </p>
            </div>
          </div>

          {/* Search Input */}
          <div ref={searchBoxRef} className="relative min-w-0 flex-1 max-w-md">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors focus-within:border-cyan-400/50 focus-within:bg-white/[0.11]">
              {isSearching ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-300" />
              ) : (
                <Search className="h-3.5 w-3.5 shrink-0 text-slate-300" />
              )}
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => {
                  if (results.length > 0) setShowDropdown(true);
                }}
                placeholder="ابحث عن مدينة، معلم أو إحداثيات..."
                aria-label="بحث عن مدينة أو مكان"
                className="min-h-[44px] w-full min-w-0 bg-transparent text-base text-white placeholder-slate-300/70 outline-none sm:min-h-0 sm:text-xs"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                    setShowDropdown(false);
                  }}
                  aria-label="مسح البحث"
                  className="text-slate-300 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {showDropdown && results.length > 0 && (
              <div className="absolute inset-x-0 top-full z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-white/15 bg-slate-950/85 p-1 shadow-[0_16px_48px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm">
                {results.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleSelectPlace(place)}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-right transition-colors hover:bg-white/[0.13]"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-white">{place.name}</div>
                      <div className="truncate text-[11px] text-slate-300/80">{place.displayName}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Engine Switcher + A/B Compare + Drawer + Close */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Engine Toggle */}
          <div
            className="flex items-center gap-0.5 rounded-xl border border-white/15 bg-white/[0.06] p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
            role="group"
            aria-label="اختيار محرك العرض"
          >
            <button
              type="button"
              onClick={() => setEngine('maplibre')}
              className={`flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-all duration-150 sm:min-h-0 ${
                engine === 'maplibre'
                  ? 'border border-cyan-400/45 bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                  : 'border border-transparent text-white/85 hover:bg-white/[0.13] hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5 shrink-0" />
              <span>MapLibre</span>
            </button>

            <button
              type="button"
              disabled={!isDesktop}
              onClick={() => isDesktop && setEngine('cesium')}
              title={
                !isDesktop
                  ? 'مدن 3D واقعية متاحة على الحاسوب فقط حفاظاً على سلاسة الهاتف'
                  : config?.hasCesiumIon
                    ? 'تحميل Google Photorealistic 3D Tiles عبر CesiumJS'
                    : 'تبديل إلى محرك CesiumJS ثلاثي الأبعاد'
              }
              className={`flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-all duration-150 sm:min-h-0 ${
                engine === 'cesium'
                  ? 'border border-emerald-400/45 bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                  : isDesktop
                    ? 'border border-transparent text-white/85 hover:bg-white/[0.13] hover:text-white'
                    : 'cursor-not-allowed border border-transparent text-slate-500'
              }`}
            >
              <Box className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">مدن 3D واقعية</span>
              <span className="sm:hidden">3D</span>
            </button>
          </div>

          {/* Historical Satellite A/B Comparison Toggle (Esri Wayback + NASA GIBS) */}
          <button
            type="button"
            onClick={() => setHistoricalCompareOpen(!isHistoricalCompareOpen)}
            aria-pressed={isHistoricalCompareOpen}
            title="مقارنة صور الأقمار الصناعية التاريخية A/B عبر Esri Wayback و NASA GIBS"
            className={`flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 sm:min-h-0 ${
              isHistoricalCompareOpen
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/30'
                : 'border-white/15 bg-white/[0.06] text-white/95 hover:border-amber-400/40 hover:bg-white/[0.13]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="hidden lg:inline">مقارنة الأقمار A/B</span>
            <span className="lg:hidden">A/B</span>
          </button>

          {/* Layer Drawer Toggle */}
          <button
            type="button"
            onClick={toggleDrawer}
            aria-expanded={isDrawerOpen}
            className={`flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 sm:min-h-0 ${
              isDrawerOpen
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/30'
                : 'border-white/15 bg-white/[0.06] text-white/95 hover:bg-white/[0.13]'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">الطبقات</span>
            <span className="rounded-full border border-cyan-400/35 bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200 tabular-nums">
              {activeLayerCount}
            </span>
          </button>

          {/* Close Earth Page */}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق عين الإله"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-all duration-150 hover:border-rose-400/45 hover:bg-rose-500/20 hover:text-rose-100 sm:h-8 sm:w-8"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Bookmarks Strip + Interactive Live Space Weather Kp Button */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-[1680px] items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
        {QUICK_BOOKMARKS.map((bm) => {
          const isActive = activeBookmarkId === bm.id;
          return (
            <button
              key={bm.id}
              type="button"
              onClick={() => handleBookmarkClick(bm)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1 text-[11px] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_8px_20px_rgba(0,0,0,0.35)] backdrop-blur-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                isActive
                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/30'
                  : 'border-white/15 bg-slate-950/48 text-white/95 hover:border-cyan-400/45 hover:bg-white/[0.13] hover:text-white'
              }`}
            >
              {bm.iso2 && (
                <img
                  src={`https://flagcdn.com/w40/${bm.iso2.toLowerCase()}.png`}
                  alt={bm.iso2}
                  width={16}
                  height={12}
                  loading="lazy"
                  className="h-3 w-4 shrink-0 rounded-[2px] object-cover ring-1 ring-white/20"
                />
              )}
              <span>{bm.label}</span>
            </button>
          );
        })}

        {activeLayers.space_weather && (() => {
          const kp = data.spaceWeather?.kpIndex ?? null;
          const kpDisplay = kp !== null ? kp.toFixed(1) : '—';
          const isStorm = kp !== null && kp >= 6;
          const isActive = kp !== null && kp >= 4 && kp < 6;
          const dotClass = isStorm
            ? 'bg-pink-400 shadow-[0_0_8px_rgba(236,72,153,0.9)]'
            : isActive
              ? 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.9)]'
              : 'bg-emerald-400 shadow-[0_0_8px_rgba(34,197,94,0.9)]';
          const textClass = isStorm
            ? 'border-pink-400/45 text-pink-100 ring-1 ring-pink-400/25 hover:bg-pink-500/20'
            : isActive
              ? 'border-amber-400/45 text-amber-100 ring-1 ring-amber-400/25 hover:bg-amber-500/20'
              : 'border-emerald-400/45 text-emerald-100 ring-1 ring-emerald-400/25 hover:bg-emerald-500/20';
          const stateLabel = isStorm ? 'عاصفة' : isActive ? 'نشط' : 'هادئ';
          return (
            <button
              type="button"
              onClick={() => {
                setActiveBookmarkId(null);
                flyTo({ lat: 69.65, lon: 18.95, zoom: 2.7, pitch: 22, bearing: 0 });
              }}
              title={`انقر للانتقال إلى حلقة الشفق القطبي الشمالي · مؤشر NOAA Kp: ${kpDisplay} (${data.spaceWeather?.scale || stateLabel})`}
              className={`mr-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border bg-slate-950/48 px-2.5 py-1 font-mono text-[11px] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${textClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${dotClass}`} />
              <span>Kp {kpDisplay}</span>
              <span className="font-sans text-[10px] opacity-85">· {stateLabel}</span>
            </button>
          );
        })()}
      </div>
      </header>

      {/* Bottom-Right Google Earth / Google Maps Navigation Control Stack */}
      <nav
        dir="rtl"
        aria-label="أدوات التحكم في الكرة الأرضية"
        className={`pointer-events-auto fixed bottom-[calc(8.5rem+env(safe-area-inset-bottom,0px))] sm:bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-[25] flex flex-col items-center gap-2 transition-[right] duration-200 ${
          isDrawerOpen ? 'right-3 max-sm:hidden sm:right-[20.75rem]' : 'right-3'
        }`}
      >
        {/* Zoom In / Zoom Out Glass Stack */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/48 text-white/95 shadow-[0_16px_48px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm">
          <button
            type="button"
            onClick={() => dispatchCameraAction('zoomIn')}
            aria-label="تكبير الخريطة"
            title="تكبير (+)"
            className="flex h-10 w-10 items-center justify-center border-b border-white/15 bg-white/[0.06] text-white/95 transition-colors hover:bg-white/[0.13] hover:text-cyan-300"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => dispatchCameraAction('zoomOut')}
            aria-label="تصغير الخريطة"
            title="تصغير (−)"
            className="flex h-10 w-10 items-center justify-center bg-white/[0.06] text-white/95 transition-colors hover:bg-white/[0.13] hover:text-cyan-300"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        {/* Live Rotating Compass + 2D/3D Tilt Toggle */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/48 text-white/95 shadow-[0_16px_48px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm">
          <button
            type="button"
            onClick={() => dispatchCameraAction('resetNorth')}
            aria-label="إعادة توجيه البوصلة نحو الشمال"
            title={`الشمال الحقيقي (${Math.round(currentBearing)}°)`}
            className="flex h-10 w-10 items-center justify-center border-b border-white/15 bg-white/[0.06] transition-colors hover:bg-white/[0.13]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 transition-transform duration-150"
              style={{ transform: `rotate(${-currentBearing}deg)` }}
              aria-hidden="true"
            >
              <polygon points="12,3 15.5,12 12,10.5 8.5,12" fill="#ef4444" />
              <polygon points="12,21 15.5,12 12,13.5 8.5,12" fill="#cbd5e1" />
              <circle cx="12" cy="12" r="1.4" fill="#0f172a" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => dispatchCameraAction('toggleTilt')}
            aria-label={isTilted3D ? 'التبديل إلى عرض مسطح 2D' : 'التبديل إلى منظور مائل 3D'}
            title={isTilted3D ? 'عرض مسطح 2D (0°)' : 'منظور مائل 3D (58°)'}
            className={`flex h-10 w-10 items-center justify-center font-mono text-[11px] font-bold transition-colors ${
              isTilted3D
                ? 'bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
                : 'bg-white/[0.06] text-white/95 hover:bg-white/[0.13] hover:text-white'
            }`}
          >
            {isTilted3D ? '3D' : '2D'}
          </button>
        </div>

        {/* My Location (GPS / Geolocation with Casablanca fallback + Animated Beacon) */}
        <button
          type="button"
          onClick={handleMyLocation}
          aria-label="موقعي الحالي"
          title="موقعي"
          className={`flex h-11 sm:h-10 items-center justify-center gap-1 rounded-2xl border px-2.5 text-[11px] font-medium shadow-[0_16px_48px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm transition-all duration-150 ${
            userLocation
              ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/30 hover:bg-cyan-500/30'
              : 'border-white/15 bg-slate-950/48 text-white/95 hover:border-cyan-400/45 hover:bg-white/[0.13] hover:text-cyan-100'
          }`}
        >
          {locating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
          ) : (
            <Crosshair className="h-3.5 w-3.5 text-cyan-300" />
          )}
          <span className="whitespace-nowrap">موقعي</span>
        </button>
      </nav>
    </>
  );
};
