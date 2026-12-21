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

type LayerAccentTone = 'cyan' | 'emerald' | 'amber';

interface LayerItemDef {
  id: EarthLayerId;
  label: string;
  subtitle: string;
  accent: string;
  tone: LayerAccentTone;
  Icon: React.ComponentType<{ className?: string }>;
}

interface LayerCategoryDef {
  id: string;
  title: string;
  dotClass: string;
  items: readonly LayerItemDef[];
}

const ACTIVE_TONE_STYLES: Record<
  LayerAccentTone,
  { card: string; pill: string; switchTrack: string }
> = {
  cyan: {
    card: 'border-cyan-400/45 bg-cyan-500/14 ring-1 ring-cyan-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pill: 'border-cyan-400/40 bg-cyan-500/20 text-cyan-100',
    switchTrack: 'bg-cyan-500',
  },
  emerald: {
    card: 'border-emerald-400/45 bg-emerald-500/14 ring-1 ring-emerald-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pill: 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100',
    switchTrack: 'bg-emerald-500',
  },
  amber: {
    card: 'border-amber-400/45 bg-amber-500/14 ring-1 ring-amber-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
    pill: 'border-amber-400/40 bg-amber-500/20 text-amber-100',
    switchTrack: 'bg-amber-500',
  },
};

const LAYER_CATEGORIES: readonly LayerCategoryDef[] = [
  {
    id: 'sky-space',
    title: 'السماء والفضاء',
    dotClass: 'bg-cyan-400',
    items: [
      {
        id: 'flights',
        label: 'حركة الطيران الحية',
        subtitle: 'OpenSky / ADS-B · طيران عالمي حي',
        accent: 'text-sky-300',
        tone: 'cyan',
        Icon: Plane,
      },
      {
        id: 'satellites',
        label: 'الأقمار الصناعية و ISS',
        subtitle: 'CelesTrak OMM · SGP4 حي',
        accent: 'text-emerald-300',
        tone: 'emerald',
        Icon: Orbit,
      },
      {
        id: 'launches',
        label: 'إطلاقات فضائية قادمة',
        subtitle: 'Launch Library v2.3 · RocketLaunch',
        accent: 'text-violet-300',
        tone: 'amber',
        Icon: Rocket,
      },
      {
        id: 'space_weather',
        label: 'طقس الفضاء المغناطيسي',
        subtitle: 'NOAA SWPC · مؤشر Kp',
        accent: 'text-amber-300',
        tone: 'amber',
        Icon: Sparkles,
      },
    ],
  },
  {
    id: 'earth-sea',
    title: 'الأرض والبحر',
    dotClass: 'bg-amber-400',
    items: [
      {
        id: 'earthquakes',
        label: 'الزلازل الحية (24 ساعة)',
        subtitle: 'USGS Seismic Feed',
        accent: 'text-orange-300',
        tone: 'amber',
        Icon: Activity,
      },
      {
        id: 'disasters',
        label: 'الكوارث والبراكين النشطة',
        subtitle: 'NASA EONET + USGS HANS',
        accent: 'text-rose-300',
        tone: 'amber',
        Icon: Flame,
      },
      {
        id: 'cables',
        label: 'كابلات الإنترنت البحرية',
        subtitle: 'TeleGeography Global Grid',
        accent: 'text-cyan-300',
        tone: 'cyan',
        Icon: Cable,
      },
      {
        id: 'chokepoints',
        label: 'المضائق البحرية الاستراتيجية',
        subtitle: '10 ممرات ملاحية عالمية',
        accent: 'text-yellow-300',
        tone: 'amber',
        Icon: Anchor,
      },
    ],
  },
  {
    id: 'media-intel',
    title: 'البث والمراقبة',
    dotClass: 'bg-emerald-400',
    items: [
      {
        id: 'webcams',
        label: 'كاميرات المدن العامة',
        subtitle: 'Windy + TfL + Digitraffic + Caltrans + YouTube Live',
        accent: 'text-teal-300',
        tone: 'cyan',
        Icon: Camera,
      },
      {
        id: 'live_news',
        label: 'تلفزيون العالم (84 دولة)',
        subtitle: 'قنوات /nl-tv المباشرة حسب الدولة',
        accent: 'text-red-300',
        tone: 'emerald',
        Icon: Tv,
      },
      {
        id: 'radio_live',
        label: 'راديو العالم المباشر',
        subtitle: '450+ محطة عالمية · متصل بـ NL Radio',
        accent: 'text-fuchsia-300',
        tone: 'emerald',
        Icon: Radio,
      },
    ],
  },
  {
    id: 'atmosphere',
    title: 'الغلاف الجوي',
    dotClass: 'bg-sky-400',
    items: [
      {
        id: 'weather_radar',
        label: 'رادار الأمطار والسحب',
        subtitle: 'RainViewer Universal Blue',
        accent: 'text-blue-300',
        tone: 'cyan',
        Icon: CloudRain,
      },
      {
        id: 'solar_terminator',
        label: 'خط الليل والنهار الشمسي',
        subtitle: 'حساب فلكي فوري',
        accent: 'text-indigo-300',
        tone: 'amber',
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
      className="pointer-events-auto fixed right-3 top-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-40 flex w-[19.5rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950/75 text-slate-100 shadow-[0_16px_48px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-md sm:top-[max(6.6rem,calc(env(safe-area-inset-top,0px)+5.5rem))] sm:z-20 sm:bg-slate-950/48 sm:backdrop-blur-sm"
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
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-white/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors hover:bg-white/[0.13] sm:h-7 sm:w-7"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Categories Scroll List */}
      <div className="flex-1 space-y-3.5 overflow-y-auto px-3 py-3">
        {LAYER_CATEGORIES.map((category, categoryIdx) => {
          const activeInCategory = category.items.filter((it) => activeLayers[it.id]).length;
          return (
            <section
              key={category.id}
              className={`space-y-2 ${categoryIdx > 0 ? 'border-t border-white/10 pt-3.5' : ''}`}
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${category.dotClass}`}
                    aria-hidden="true"
                  />
                  <h3 className="text-[11px] font-semibold tracking-wide text-slate-200/90">
                    {category.title}
                  </h3>
                </div>
                {activeInCategory > 0 && (
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-cyan-200 tabular-nums">
                    {activeInCategory}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                {category.items.map(({ id, label, subtitle, accent, tone, Icon }) => {
                  const isOn = activeLayers[id];
                  const isLoading = Boolean(layerLoading[id]);
                  const count = layerCounts[id] ?? 0;
                  const toneStyle = ACTIVE_TONE_STYLES[tone];

                  return (
                    <div
                      key={id}
                      className={`rounded-xl border transition-all duration-150 ${
                        isOn
                          ? toneStyle.card
                          : 'border-white/15 bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-white/[0.13]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleLayer(id)}
                        aria-pressed={isOn}
                        className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-right"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 transition-colors ${
                              isOn ? accent : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-white/95">
                              {label}
                            </div>
                            <div className="truncate text-[10px] text-slate-300/75">{subtitle}</div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {isLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                          ) : id === 'space_weather' && isOn && spaceWeather ? (
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${toneStyle.pill}`}
                            >
                              Kp {spaceWeather.kpIndex.toFixed(1)}
                            </span>
                          ) : isOn && count > 0 ? (
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${toneStyle.pill}`}
                            >
                              {count}
                            </span>
                          ) : null}

                          <span
                            className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                              isOn ? toneStyle.switchTrack : 'bg-white/15'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                isOn ? '-translate-x-3.5' : '-translate-x-0.5'
                              }`}
                            />
                          </span>
                        </div>
                      </button>

                      {/* Sub-mode toggles */}
                      {id === 'flights' && isOn && (
                        <div className="flex items-center justify-between border-t border-white/10 px-2.5 py-1.5 text-[11px]">
                          <span className="text-slate-300">نطاق الطائرات</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setFlightsMode('all')}
                              className={`rounded-lg border px-2 py-0.5 transition-colors ${
                                flightsMode === 'all'
                                  ? 'border-cyan-400/50 bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/30'
                                  : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/[0.13]'
                              }`}
                            >
                              الكل
                            </button>
                            <button
                              type="button"
                              onClick={() => setFlightsMode('mil')}
                              className={`rounded-lg border px-2 py-0.5 transition-colors ${
                                flightsMode === 'mil'
                                  ? 'border-amber-400/50 bg-amber-500/25 text-amber-100 ring-1 ring-amber-400/30'
                                  : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/[0.13]'
                              }`}
                            >
                              عسكري
                            </button>
                          </div>
                        </div>
                      )}

                      {id === 'satellites' && isOn && (
                        <div className="flex items-center justify-between border-t border-white/10 px-2.5 py-1.5 text-[11px]">
                          <span className="text-slate-300">المجموعة المدارية</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSatelliteGroup('stations')}
                              className={`rounded-lg border px-2 py-0.5 transition-colors ${
                                satelliteGroup === 'stations'
                                  ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/30'
                                  : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/[0.13]'
                              }`}
                            >
                              محطات
                            </button>
                            <button
                              type="button"
                              onClick={() => setSatelliteGroup('active')}
                              className={`rounded-lg border px-2 py-0.5 transition-colors ${
                                satelliteGroup === 'active'
                                  ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/30'
                                  : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/[0.13]'
                              }`}
                            >
                              نشطة
                            </button>
                          </div>
                        </div>
                      )}

                      {id === 'space_weather' && isOn && spaceWeather && (
                        <div className="flex items-center justify-between border-t border-white/10 px-2.5 py-1.5 font-mono text-[10px] text-amber-200/95 tabular-nums">
                          <span>{spaceWeather.scale}</span>
                          <span>Kp {spaceWeather.kpIndex.toFixed(1)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </aside>
  );
};
