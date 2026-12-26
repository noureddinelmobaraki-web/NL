/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * QuranPrayerTimesDrawer — Luminous Golden Liquid Glass Drawer (`/quran`)
 * - Hijri + Gregorian date
 * - Next prayer live countdown (1s timer active ONLY while drawer is open)
 * - 5 daily prayers + Sunrise with next prayer highlighted in soft luminous gold
 * - Static SVG Qibla Compass rotated accurately toward Kaaba bearing
 * - City preset selector + custom city input + optional 1-click GPS geolocation
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Compass, LocateFixed, MapPin, RefreshCw, X } from 'lucide-react';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import { useDialogA11y } from '../../../hooks/useDialogA11y';
import {
  computeNextPrayer,
  fetchPrayerPrefsFromVault,
  fetchPrayerTimesAndQibla,
  formatCompassCardinalAr,
  inferMethodForCountry,
  loadPrayerPrefs,
  ORDERED_PRAYER_KEYS,
  PRAYER_CITY_PRESETS,
  PRAYER_LABELS_AR,
  savePrayerPrefs,
  syncPrayerPrefsToVault,
  type PrayerTimesBundle,
  type QuranPrayerPrefs,
} from '../services/prayerTimesService';

export interface QuranPrayerTimesDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const QuranPrayerTimesDrawer: React.FC<QuranPrayerTimesDrawerProps> = ({
  open,
  onClose,
}) => {
  const dialogRef = useRef<HTMLElement | null>(null);
  useDialogA11y({
    active: open,
    onClose,
    containerRef: dialogRef,
    priority: 40,
    layerId: 'quran-prayer-drawer',
  });
  const auth = useAuthSessionOptional();
  const authUser = auth?.user ?? null;

  const [prefs, setPrefs] = useState<QuranPrayerPrefs>(() => loadPrayerPrefs());
  const [bundle, setBundle] = useState<PrayerTimesBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [customCity, setCustomCity] = useState('');
  const [customCountry, setCustomCountry] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [locating, setLocating] = useState(false);
  const [nowTick, setNowTick] = useState(() => new Date());

  // Sync saved location preferences from HF Archive once signed in
  useEffect(() => {
    if (!open || !authUser?.id) return;
    const controller = new AbortController();
    fetchPrayerPrefsFromVault(authUser, controller.signal).then((remote) => {
      if (!remote || controller.signal.aborted) return;
      setPrefs((current) => {
        if (remote.updatedAt > current.updatedAt) {
          savePrayerPrefs(remote);
          return remote;
        }
        return current;
      });
    });
    return () => controller.abort();
  }, [open, authUser]);

  // Fetch prayer timings + Qibla bearing whenever drawer opens or prefs change
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    fetchPrayerTimesAndQibla(prefs, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setBundle(res);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErrorMsg('تعذر جلب مواقيت الصلاة لهذه المدينة. تأكد من اسم المدينة والمحاولة مرة أخرى.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [open, prefs]);

  // Lightweight 1-second timer runs ONLY while drawer is open
  useEffect(() => {
    if (!open) return;
    setNowTick(new Date());
    const id = window.setInterval(() => {
      setNowTick(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const nextPrayer = useMemo(() => {
    if (!bundle) return null;
    return computeNextPrayer(bundle.timings, nowTick);
  }, [bundle, nowTick]);

  const applyPrefs = useCallback(
    (next: QuranPrayerPrefs) => {
      const stamped: QuranPrayerPrefs = { ...next, updatedAt: Date.now() };
      setPrefs(stamped);
      savePrayerPrefs(stamped);
      void syncPrayerPrefsToVault(stamped, authUser);
    },
    [authUser],
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const found = PRAYER_CITY_PRESETS.find((p) => p.id === presetId);
      if (!found) return;
      setShowCustomForm(false);
      applyPrefs({
        mode: 'city',
        city: found.city,
        country: found.country,
        labelAr: found.labelAr,
        method: found.method,
        updatedAt: Date.now(),
      });
    },
    [applyPrefs],
  );

  const handleApplyCustomCity = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const city = customCity.trim();
      const country = customCountry.trim() || 'Morocco';
      if (!city) return;
      applyPrefs({
        mode: 'city',
        city,
        country,
        labelAr: `${city} · ${country}`,
        method: inferMethodForCountry(country),
        updatedAt: Date.now(),
      });
      setShowCustomForm(false);
    },
    [customCity, customCountry, applyPrefs],
  );

  const handleUseGeolocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('المتصفح لا يدعم تحديد الموقع الجغرافي.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        applyPrefs({
          mode: 'coords',
          city: prefs.city,
          country: prefs.country,
          labelAr: `موقعي الحالي (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
          method: prefs.method,
          latitude: lat,
          longitude: lng,
          updatedAt: Date.now(),
        });
      },
      () => {
        setLocating(false);
        setErrorMsg('تعذر الوصول للموقع الجغرافي. يمكنك اختيار المدينة من القائمة.');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }, [applyPrefs, prefs.city, prefs.country, prefs.method]);

  const activePresetId = useMemo(() => {
    if (prefs.mode === 'coords') return 'custom';
    const match = PRAYER_CITY_PRESETS.find(
      (p) =>
        p.city.toLowerCase() === prefs.city.toLowerCase() &&
        p.country.toLowerCase() === prefs.country.toLowerCase(),
    );
    return match ? match.id : 'custom';
  }, [prefs]);

  const qiblaAngle = bundle?.qiblaDegrees ?? 94.2;

  return (
    <AnimatePresence>
      {open ? (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-start bg-black/70 backdrop-blur-sm"
        >
          <m.aside
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quran-prayer-drawer-title"
            tabIndex={-1}
            dir="rtl"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-amber-300/25 bg-[#120d08]/95 pb-[env(safe-area-inset-bottom,0px)] pt-[env(safe-area-inset-top,0px)] text-amber-50 shadow-2xl backdrop-blur-2xl sm:py-0"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-amber-200/15 px-5 py-4">
              <div>
                <h2
                  id="quran-prayer-drawer-title"
                  className="nl-quran-title-ruqaa text-2xl font-bold text-amber-200"
                >
                  مواقيت الصلاة والقبلة
                </h2>
                <p className="text-xs text-amber-100/70">
                  {bundle?.hijriWeekdayAr ? `${bundle.hijriWeekdayAr} · ` : ''}
                  {bundle?.hijriDateAr || 'التقويم الهجري والمواقيت اليومية'}
                  {bundle?.gregorianDate ? ` · ${bundle.gregorianDate}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--icon h-11 w-11 sm:h-9 sm:w-9"
                aria-label="إغلاق لوحة مواقيت الصلاة"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Location Selector & GPS */}
              <div className="rounded-2xl border border-amber-300/20 bg-black/35 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                    <MapPin className="h-3.5 w-3.5 text-amber-300" />
                    <span>{prefs.labelAr}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleUseGeolocation}
                      disabled={locating}
                      className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm text-[11px]"
                      title="تحديد موقعي تلقائياً"
                    >
                      <LocateFixed className="h-3.5 w-3.5 text-amber-300" />
                      <span>{locating ? 'جاري التحديد...' : 'موقعي'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCustomForm((s) => !s)}
                      className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm text-[11px]"
                    >
                      <span>مدينة أخرى</span>
                    </button>
                  </div>
                </div>

                <select
                  value={activePresetId}
                  onChange={(e) => {
                    if (e.target.value === 'custom') {
                      setShowCustomForm(true);
                    } else {
                      handleSelectPreset(e.target.value);
                    }
                  }}
                  aria-label="اختيار المدينة"
                  className="w-full rounded-xl border border-amber-300/25 bg-[#1a130b]/90 px-3 py-2 text-base text-amber-50 outline-none focus:border-amber-300/60 sm:text-xs"
                >
                  {PRAYER_CITY_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.labelAr}
                    </option>
                  ))}
                  {activePresetId === 'custom' && (
                    <option value="custom">{prefs.labelAr}</option>
                  )}
                </select>

                {showCustomForm && (
                  <form onSubmit={handleApplyCustomCity} className="grid grid-cols-2 gap-2 pt-1">
                    <input
                      type="text"
                      value={customCity}
                      onChange={(e) => setCustomCity(e.target.value)}
                      placeholder="المدينة (مثال: Oujda)"
                      className="rounded-lg border border-amber-300/25 bg-black/45 px-2.5 py-1.5 text-base text-amber-50 placeholder:text-amber-100/40 outline-none sm:text-xs"
                    />
                    <input
                      type="text"
                      value={customCountry}
                      onChange={(e) => setCustomCountry(e.target.value)}
                      placeholder="الدولة (مثال: Morocco)"
                      className="rounded-lg border border-amber-300/25 bg-black/45 px-2.5 py-1.5 text-base text-amber-50 placeholder:text-amber-100/40 outline-none sm:text-xs"
                    />
                    <button
                      type="submit"
                      className="col-span-2 nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm justify-center text-xs"
                    >
                      حفظ المدينة وتحديث المواقيت
                    </button>
                  </form>
                )}
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-400/30 bg-rose-950/35 px-3 py-2 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Next Prayer Live Countdown */}
              {nextPrayer && (
                <div className="rounded-2xl border border-amber-300/35 bg-gradient-to-br from-amber-500/20 via-amber-900/20 to-black/50 p-4 text-center shadow-[0_0_24px_rgba(245,196,105,0.14)]">
                  <div className="text-[11px] font-semibold text-amber-200/80">
                    الصلاة القادمة · {nextPrayer.labelAr} ({nextPrayer.timeStr})
                  </div>
                  <div className="mt-1 font-mono text-3xl font-extrabold tracking-wider text-amber-200 tabular-nums">
                    {nextPrayer.formattedCountdown}
                  </div>
                </div>
              )}

              {/* Daily Prayers List */}
              <div className="rounded-2xl border border-amber-300/20 bg-black/35 p-3 space-y-1.5">
                <div className="flex items-center justify-between px-1 pb-1 text-xs text-amber-100/70">
                  <span>المواقيت اليومية</span>
                  {loading && <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-300" />}
                </div>

                {bundle ? (
                  ORDERED_PRAYER_KEYS.map((key) => {
                    const isNext = nextPrayer?.key === key;
                    return (
                      <div
                        key={key}
                        className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 transition ${
                          isNext
                            ? 'border border-amber-300/50 bg-gradient-to-r from-amber-400/20 to-amber-500/10 text-amber-100 shadow-[0_0_16px_rgba(245,196,105,0.16)]'
                            : 'border border-transparent bg-white/[0.03] text-amber-50/85'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-bold ${isNext ? 'text-amber-200' : ''}`}>
                            {PRAYER_LABELS_AR[key]}
                          </span>
                          {isNext && (
                            <span className="text-[11px] font-semibold text-amber-300">
                              · القادمة
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-sm font-bold tabular-nums">
                          {bundle.timings[key]}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-8 text-center text-xs text-amber-100/60">
                    جاري تحميل مواقيت الصلاة...
                  </div>
                )}
              </div>

              {/* Static SVG Qibla Compass */}
              <div className="rounded-2xl border border-amber-300/20 bg-black/35 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                    <Compass className="h-4 w-4 text-amber-300" />
                    <span>اتجاه القبلة المشرفة</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                    {qiblaAngle.toFixed(1)}° {formatCompassCardinalAr(qiblaAngle)}
                  </span>
                </div>

                <div className="flex items-center justify-center py-2">
                  <svg
                    viewBox="0 0 180 180"
                    className="h-40 w-40"
                    role="img"
                    aria-label={`بوصلة القبلة تشير إلى ${qiblaAngle.toFixed(1)} درجة`}
                  >
                    <defs>
                      <radialGradient id="nlQiblaFace" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="rgba(245, 196, 105, 0.14)" />
                        <stop offset="85%" stopColor="rgba(18, 13, 8, 0.72)" />
                        <stop offset="100%" stopColor="rgba(245, 196, 105, 0.35)" />
                      </radialGradient>
                    </defs>

                    <circle
                      cx="90"
                      cy="90"
                      r="78"
                      fill="url(#nlQiblaFace)"
                      stroke="rgba(245, 196, 105, 0.45)"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx="90"
                      cy="90"
                      r="62"
                      fill="none"
                      stroke="rgba(245, 196, 105, 0.18)"
                      strokeDasharray="3 4"
                      strokeWidth="1"
                    />

                    {/* Cardinal Markers */}
                    <text x="90" y="24" textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="700">
                      ش (N)
                    </text>
                    <text x="159" y="94" textAnchor="middle" fill="rgba(254,243,199,0.72)" fontSize="10">
                      شرق
                    </text>
                    <text x="90" y="164" textAnchor="middle" fill="rgba(254,243,199,0.72)" fontSize="10">
                      جنوب
                    </text>
                    <text x="21" y="94" textAnchor="middle" fill="rgba(254,243,199,0.72)" fontSize="10">
                      غرب
                    </text>

                    {/* Rotated Qibla Needle */}
                    <g transform={`rotate(${qiblaAngle} 90 90)`}>
                      <polygon
                        points="90,26 97,90 90,82 83,90"
                        fill="#f5c469"
                      />
                      <polygon
                        points="90,146 95,90 90,96 85,90"
                        fill="rgba(255,255,255,0.22)"
                      />
                      <circle cx="90" cy="90" r="6" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
                    </g>
                  </svg>
                </div>

                {bundle?.methodName && (
                  <p className="mt-1 text-center text-[11px] text-amber-100/55">
                    طريقة الحساب: {bundle.methodName}
                  </p>
                )}
              </div>
            </div>
          </m.aside>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
};
