/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Collapsible right-side Layer Control Drawer organized into 4 intelligence categories
 * with live entity counters, loading indicators, and sub-mode toggles.
 */

import React from 'react';
import {
  Activity,
  Anchor,
  Cable,
  Camera,
  CloudRain,
  Flame,
  Loader2,
  Orbit,
  Plane,
  Radio,
  Rocket,
  Sparkles,
  SunMoon,
  Tv,
  X,
} from 'lucide-react';
import { useEarthStore } from '../store/useEarthStore';
import type { EarthLayerId } from '../types/earth.types';

interface LayerItemDef {
  id: EarthLayerId;
  label: string;
  subtitle: string;
  accent: string;
  Icon: React.ComponentType<{ className?: string }>;
}

interface LayerCategoryDef {
  id: string;
  title: string;
  items: readonly LayerItemDef[];
}

const LAYER_CATEGORIES: readonly LayerCategoryDef[] = [
  {
    id: 'sky-space',
    title: 'السماء والفضاء',
    items: [
      {
        id: 'flights',
        label: 'حركة الطيران الحية',
        subtitle: 'OpenSky / ADS-B · طيران عالمي حي',
        accent: 'text-sky-300',
        Icon: Plane,
      },
      {
        id: 'satellites',
        label: 'الأقمار الصناعية و ISS',
        subtitle: 'CelesTrak OMM · SGP4 حي',
        accent: 'text-emerald-300',
        Icon: Orbit,
      },
      {
        id: 'launches',
        label: 'إطلاقات فضائية قادمة',
        subtitle: 'Launch Library v2.3',
        accent: 'text-violet-300',
        Icon: Rocket,
      },
      {
        id: 'space_weather',
        label: 'طقس الفضاء المغناطيسي',
        subtitle: 'NOAA SWPC · مؤشر Kp',
        accent: 'text-amber-300',
        Icon: Sparkles,
      },
    ],
  },
  {
    id: 'earth-sea',
    title: 'الأرض والبحر',
    items: [
      {
        id: 'earthquakes',
        label: 'الزلازل الحية (24 ساعة)',
        subtitle: 'USGS Seismic Feed',
        accent: 'text-orange-300',
        Icon: Activity,
      },
      {
        id: 'disasters',
        label: 'الكوارث والبراكين النشطة',
        subtitle: 'NASA EONET + USGS HANS',
        accent: 'text-rose-300',
        Icon: Flame,
      },
      {
        id: 'cables',
        label: 'كابلات الإنترنت البحرية',
        subtitle: 'TeleGeography Global Grid',
        accent: 'text-cyan-300',
        Icon: Cable,
      },
      {
        id: 'chokepoints',
        label: 'المضائق البحرية الاستراتيجية',
        subtitle: '10 ممرات ملاحية عالمية',
        accent: 'text-yellow-300',
        Icon: Anchor,
      },
    ],
  },
  {
    id: 'media-intel',
    title: 'البث والمراقبة',
    items: [
      {
        id: 'webcams',
        label: 'كاميرات المدن العامة',
        subtitle: 'Windy + TfL + Digitraffic + Caltrans + YouTube Live',
        accent: 'text-teal-300',
        Icon: Camera,
      },
      {
        id: 'live_news',
        label: 'تلفزيون العالم (84 دولة)',
        subtitle: 'قنوات /nl-tv المباشرة حسب الدولة',
        accent: 'text-red-300',
        Icon: Tv,
      },
      {
        id: 'radio_live',
        label: 'راديو العالم المباشر',
        subtitle: '450+ محطة عالمية · متصل بـ NL Radio',
        accent: 'text-fuchsia-300',
        Icon: Radio,
      },
    ],
  },
  {
    id: 'atmosphere',
    title: 'الغلاف الجوي',
    items: [
      {
        id: 'weather_radar',
        label: 'رادار الأمطار والسحب',
        subtitle: 'RainViewer Universal Blue',
        accent: 'text-blue-300',
        Icon: CloudRain,
      },
      {
        id: 'solar_terminator',
        label: 'خط الليل والنهار الشمسي',
        subtitle: 'حساب فلكي فوري',
        accent: 'text-indigo-300',
        Icon: SunMoon,
      },
    ],
  },
];

export const LayerControlDrawer: React.FC = () => {
  const isDrawerOpen = useEarthStore((s) => s.isDrawerOpen);
  const activeLayers = useEarthStore((s) => s.activeLayers);
  const layerCounts = useEarthStore((s) => s.layerCounts);
  const layerLoading = useEarthStore((s) => s.layerLoading);
  const flightsMode = useEarthStore((s) => s.flightsMode);
  const satelliteGroup = useEarthStore((s) => s.satelliteGroup);
  const spaceWeather = useEarthStore((s) => s.spaceWeather);

  const toggleLayer = useEarthStore((s) => s.toggleLayer);
  const setDrawerOpen = useEarthStore((s) => s.setDrawerOpen);
  const setFlightsMode = useEarthStore((s) => s.setFlightsMode);
  const setSatelliteGroup = useEarthStore((s) => s.setSatelliteGroup);

  if (!isDrawerOpen) return null;

  return (
    <aside
      dir="rtl"
      aria-label="طبقات الخريطة الحية"
      className="pointer-events-auto fixed right-3 top-[6.6rem] bottom-20 z-20 flex w-[19.5rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/45 text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_16px_40px_rgba(0,0,0,0.5)] backdrop-blur-sm"
    >
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-white/15 px-3.5 py-2.5">
        <div>
          <h2 className="text-xs font-semibold text-white">طبقات الرصد الحي</h2>
          <p className="text-[11px] text-slate-300/80">تُحمّل البيانات عند التفعيل فقط</p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="إغلاق لوحة الطبقات"
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-slate-300 transition-colors hover:bg-white/[0.14] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Categories Scroll List */}
      <div className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {LAYER_CATEGORIES.map((category) => (
          <section key={category.id} className="space-y-1.5">
            <h3 className="px-1 text-[11px] font-medium tracking-wide text-slate-300/80">
              {category.title}
            </h3>

            <div className="space-y-1">
              {category.items.map(({ id, label, subtitle, accent, Icon }) => {
                const isOn = activeLayers[id];
                const isLoading = Boolean(layerLoading[id]);
                const count = layerCounts[id] ?? 0;

                return (
                  <div
                    key={id}
                    className={`rounded-xl border transition-colors ${
                      isOn
                        ? 'border-cyan-400/40 bg-cyan-500/15'
                        : 'border-white/15 bg-white/[0.05] hover:bg-white/[0.11]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleLayer(id)}
                      aria-pressed={isOn}
                      className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-right"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Icon className={`h-4 w-4 shrink-0 ${isOn ? accent : 'text-slate-500'}`} />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-100">{label}</div>
                          <div className="truncate text-[10px] text-slate-400">{subtitle}</div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {isLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                        ) : id === 'space_weather' && isOn && spaceWeather ? (
                          <span className="font-mono text-[11px] tabular-nums text-amber-300">
                            Kp {spaceWeather.kpIndex}
                          </span>
                        ) : isOn && count > 0 ? (
                          <span className="font-mono text-[11px] tabular-nums text-slate-300">
                            {count}
                          </span>
                        ) : null}

                        <span
                          className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                            isOn ? 'bg-cyan-500' : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                              isOn ? '-translate-x-3.5' : '-translate-x-0.5'
                            }`}
                          />
                        </span>
                      </div>
                    </button>

                    {/* Sub-mode toggles */}
                    {id === 'flights' && isOn && (
                      <div className="flex items-center justify-between border-t border-white/10 px-2.5 py-1.5 text-[11px]">
                        <span className="text-slate-400">نطاق الطائرات</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setFlightsMode('all')}
                            className={`rounded-md px-2 py-0.5 transition-colors ${
                              flightsMode === 'all'
                                ? 'bg-sky-500/25 text-sky-200'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            الكل
                          </button>
                          <button
                            type="button"
                            onClick={() => setFlightsMode('mil')}
                            className={`rounded-md px-2 py-0.5 transition-colors ${
                              flightsMode === 'mil'
                                ? 'bg-amber-500/25 text-amber-200'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            عسكري
                          </button>
                        </div>
                      </div>
                    )}

                    {id === 'satellites' && isOn && (
                      <div className="flex items-center justify-between border-t border-white/10 px-2.5 py-1.5 text-[11px]">
                        <span className="text-slate-400">المجموعة المدارية</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSatelliteGroup('stations')}
                            className={`rounded-md px-2 py-0.5 transition-colors ${
                              satelliteGroup === 'stations'
                                ? 'bg-emerald-500/25 text-emerald-200'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            محطات
                          </button>
                          <button
                            type="button"
                            onClick={() => setSatelliteGroup('active')}
                            className={`rounded-md px-2 py-0.5 transition-colors ${
                              satelliteGroup === 'active'
                                ? 'bg-emerald-500/25 text-emerald-200'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            نشطة
                          </button>
                        </div>
                      </div>
                    )}

                    {id === 'space_weather' && isOn && spaceWeather && (
                      <div className="flex items-center justify-between border-t border-white/10 px-2.5 py-1.5 font-mono text-[10px] text-amber-200/90 tabular-nums">
                        <span>{spaceWeather.scale}</span>
                        <span>Kp {spaceWeather.kpIndex.toFixed(1)}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </aside>
  );
};
