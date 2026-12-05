/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Top Mushaf Control Bar:
 * - Global Search (`سورة / نص آية / 2:255 / رقم صفحة`)
 * - Golden «تلاوة» Split Button + Frosted-Glass Recitation Mode Popover:
 *   - استماع متواصل للسورة كاملة (ربط فوري بلا توقف)
 *   - تكرار الآية الحالية (1× · 3× · 5× · ∞)
 *   - تكرار نطاق للحفظ (من آية / إلى آية)
 *   - سرعة التلاوة (0.75x · 1x · 1.25x · 1.5x)
 * - All Available Reciters Picker (searchable)
 * - 90+ Languages Switcher
 * - Tajweed Toggle, Font A-/A+, Khatmah Progress Drawer trigger, & Close Page
 */

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Compass,
  Globe,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { toArabicIndicDigits } from '../constants/quranSurahMeta';
import type {
  QuranActiveBookView,
  QuranLanguageEdition,
  QuranRepeatMode,
  QuranSearchHit,
  ReciterOption,
} from '../types/quran.types';

export interface QuranTopControlBarProps {
  viewMode: QuranActiveBookView;
  onBackToShelf: () => void;
  onExitPage: () => void;
  searchQuery: string;
  searchHits: QuranSearchHit[];
  isSearching: boolean;
  onSearchChange: (q: string) => void;
  onSelectSearchHit: (hit: QuranSearchHit) => void;
  reciters: ReciterOption[];
  selectedReciterId: string;
  onSelectReciter: (id: string) => void;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  repeatMode: QuranRepeatMode;
  onSelectRepeatMode: (mode: QuranRepeatMode) => void;
  rangeStartAyah: number | null;
  rangeEndAyah: number | null;
  onChangeRangeStartAyah: (ayahNo: number) => void;
  onChangeRangeEndAyah: (ayahNo: number) => void;
  onStartRangeRepeat: (startAyah: number, endAyah: number) => void;
  onStartContinuousSurah: () => void;
  playbackRate: number;
  onTogglePlayPause: () => void;
  onStopAudio: () => void;
  onCycleRepeatMode: () => void;
  onChangePlaybackRate: (rate: number) => void;
  languages: QuranLanguageEdition[];
  selectedLanguageEdition: string;
  onSelectLanguageEdition: (editionKey: string) => void;
  tajweed: boolean;
  onToggleTajweed: () => void;
  onIncreaseFont: () => void;
  onDecreaseFont: () => void;
  completionPct: number;
  onOpenProgressDrawer: () => void;
}

const REPEAT_MODE_LABELS: Record<QuranRepeatMode, string> = {
  continuous_surah: 'تلاوة متواصلة',
  continuous_page_turn: 'متواصل',
  repeat_ayah_1: 'تكرار ١×',
  repeat_ayah_3: 'تكرار ٣×',
  repeat_ayah_5: 'تكرار ٥×',
  repeat_ayah_inf: 'تكرار ∞',
  repeat_range: 'تكرار نطاق',
  none: 'الصفحة فقط',
};

export const QuranTopControlBar: React.FC<QuranTopControlBarProps> = ({
  viewMode,
  onBackToShelf,
  onExitPage,
  searchQuery,
  searchHits,
  isSearching,
  onSearchChange,
  onSelectSearchHit,
  reciters,
  selectedReciterId,
  onSelectReciter,
  isPlaying,
  isLoadingAudio,
  repeatMode,
  onSelectRepeatMode,
  rangeStartAyah,
  rangeEndAyah,
  onChangeRangeStartAyah,
  onChangeRangeEndAyah,
  onStartRangeRepeat,
  onStartContinuousSurah,
  playbackRate,
  onTogglePlayPause,
  onStopAudio,
  onCycleRepeatMode,
  onChangePlaybackRate,
  languages,
  selectedLanguageEdition,
  onSelectLanguageEdition,
  tajweed,
  onToggleTajweed,
  onIncreaseFont,
  onDecreaseFont,
  completionPct,
  onOpenProgressDrawer,
}) => {
  const [searchFocused, setSearchFocused] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<'recitation' | 'reciter' | 'lang' | null>(null);
  const [reciterFilter, setReciterFilter] = useState('');
  const [langFilter, setLangFilter] = useState('');

  const activeReciter = useMemo(
    () => reciters.find((r) => r.id === selectedReciterId) ?? reciters[0],
    [reciters, selectedReciterId],
  );

  const filteredReciters = useMemo(() => {
    const q = reciterFilter.trim().toLowerCase();
    if (!q) return reciters;
    return reciters.filter(
      (r) =>
        r.nameAr.toLowerCase().includes(q) ||
        r.nameEn.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q),
    );
  }, [reciters, reciterFilter]);

  const filteredLanguages = useMemo(() => {
    const q = langFilter.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (l) =>
        l.languageName.toLowerCase().includes(q) ||
        l.authorName.toLowerCase().includes(q) ||
        l.languageCode.toLowerCase().includes(q),
    );
  }, [languages, langFilter]);

  const speedOptions = [0.75, 1, 1.25, 1.5];
  const singleAyahRepeatOptions: Array<{ mode: QuranRepeatMode; label: string }> = [
    { mode: 'repeat_ayah_1', label: '1×' },
    { mode: 'repeat_ayah_3', label: '3×' },
    { mode: 'repeat_ayah_5', label: '5×' },
    { mode: 'repeat_ayah_inf', label: '∞' },
  ];

  const startVal = rangeStartAyah ?? 1;
  const endVal = rangeEndAyah ?? 7;

  return (
    <header dir="rtl" className="relative z-30 mx-auto w-full max-w-[1360px] px-3 pt-3 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/20 bg-[#110c07]/85 px-3 py-2 text-amber-50 shadow-xl backdrop-blur-xl">
        {/* Left Navigation Group */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitPage}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-amber-100 transition hover:bg-white/15"
            title="العودة إلى الرئيسية"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>خروج</span>
          </button>

          {viewMode !== 'shelf' ? (
            <button
              type="button"
              onClick={onBackToShelf}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/30 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
            >
              <span>المكتبة</span>
            </button>
          ) : null}
        </div>

        {/* Global Search Input (`2:255`, Surah name, Page, or Ayah text) */}
        <div className="relative min-w-[200px] max-w-sm flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-amber-300/70" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ابحث في القرآن (آية، سورة، 2:255، صفحة)..."
            className="w-full rounded-xl border border-amber-200/20 bg-black/50 py-1.5 pl-8 pr-9 text-xs text-amber-50 placeholder:text-amber-100/45 focus:border-amber-300/60 focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute left-2 top-1/2 -translate-y-1/2 text-amber-200/60 hover:text-amber-100"
              aria-label="مسح البحث"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}

          {/* Search Results Dropdown */}
          {searchFocused && (searchHits.length > 0 || isSearching) ? (
            <div className="nl-quran-scroll absolute inset-x-0 top-full z-50 mt-1.5 max-h-80 overflow-y-auto rounded-2xl border border-amber-300/30 bg-[#150f09]/95 p-1.5 shadow-2xl backdrop-blur-xl">
              {isSearching && searchHits.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-amber-200/70">
                  جارٍ البحث في آيات القرآن الكريم...
                </div>
              ) : (
                searchHits.map((hit, idx) => (
                  <button
                    key={`${hit.surahNumber}:${hit.ayahNumber}:${idx}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectSearchHit(hit);
                      setSearchFocused(false);
                    }}
                    className="flex w-full flex-col gap-0.5 rounded-xl px-3 py-2 text-right transition hover:bg-amber-400/15"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
                      <span>
                        سورة {hit.surahArabicName} ({toArabicIndicDigits(hit.surahNumber)}:
                        {toArabicIndicDigits(hit.ayahNumber)})
                      </span>
                      <span className="text-amber-200/70">ص {toArabicIndicDigits(hit.page)}</span>
                    </div>
                    <p className="nl-quran-naskh line-clamp-2 text-sm text-amber-50/90">
                      {hit.text}
                    </p>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>

        {/* Audio Recitation + Display Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Play / Pause / Stop + Recitation Mode Popover */}
          <div className="relative flex items-center gap-1 rounded-xl border border-amber-200/20 bg-black/45 p-1">
            {/* Split Golden Recitation Button + Mode Menu Trigger */}
            <div className="inline-flex items-center overflow-hidden rounded-lg bg-amber-400 text-stone-950 shadow-sm">
              <button
                type="button"
                onClick={onTogglePlayPause}
                className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap px-2.5 text-xs font-bold transition hover:brightness-105"
                title={isPlaying ? 'إيقاف مؤقت' : 'تشغيل التلاوة'}
              >
                {isLoadingAudio ? (
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-stone-950 border-t-transparent" />
                ) : isPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                <span>{isPlaying ? 'إيقاف' : 'تلاوة'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown((cur) => (cur === 'recitation' ? null : 'recitation'))
                }
                className="inline-flex h-7 items-center border-r border-stone-950/20 px-1.5 text-stone-950 transition hover:bg-black/10"
                title="خيارات التلاوة والتكرار والحفظ"
                aria-label="خيارات التلاوة والتكرار والحفظ"
                aria-expanded={openDropdown === 'recitation'}
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {isPlaying ? (
              <button
                type="button"
                onClick={onStopAudio}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-amber-100 hover:bg-white/20"
                title="إنهاء التلاوة"
                aria-label="إنهاء التلاوة"
              >
                <Square className="h-3 w-3" />
              </button>
            ) : null}

            {/* Repeat Mode Cycler / Popover Trigger */}
            <button
              type="button"
              onClick={onCycleRepeatMode}
              className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11px] font-medium text-amber-100 hover:bg-white/10"
              title="تبديل نمط التكرار"
            >
              <Repeat className="h-3 w-3 text-amber-300" />
              <span>{REPEAT_MODE_LABELS[repeatMode]}</span>
            </button>

            {/* Playback Speed */}
            <button
              type="button"
              onClick={() => {
                const idx = speedOptions.indexOf(playbackRate);
                const next = speedOptions[(idx + 1) % speedOptions.length];
                onChangePlaybackRate(next);
              }}
              className="h-7 whitespace-nowrap rounded-lg px-2 text-[11px] font-semibold text-amber-200 hover:bg-white/10"
              title="سرعة التلاوة"
            >
              {playbackRate}x
            </button>

            {/* Frosted-Glass Recitation Mode Popover */}
            {openDropdown === 'recitation' ? (
              <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border border-amber-300/35 bg-[#150f09]/95 p-3.5 text-right text-amber-50 shadow-[0_20px_50px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
                <div className="mb-2.5 flex items-center justify-between border-b border-amber-200/15 pb-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>إعدادات التلاوة والحفظ</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpenDropdown(null)}
                    className="rounded-lg p-1 text-amber-200/70 hover:bg-white/10 hover:text-amber-100"
                    aria-label="إغلاق القائمة"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* 1. Continuous Gapless Surah Recitation */}
                <div className="mb-3">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRepeatMode('continuous_surah');
                      onStartContinuousSurah();
                      setOpenDropdown(null);
                    }}
                    className={`flex w-full flex-col gap-0.5 rounded-xl border px-3 py-2 text-right transition ${
                      repeatMode === 'continuous_surah' || repeatMode === 'continuous_page_turn'
                        ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                        : 'border-amber-200/15 bg-black/40 text-amber-100/90 hover:border-amber-300/40 hover:bg-white/5'
                    }`}
                  >
                    <span className="text-xs font-bold text-amber-200">
                      استماع متواصل للسورة كاملة (ربط فوري بلا توقف)
                    </span>
                    <span className="text-[10px] text-amber-100/65">
                      تحميل مسبق مزدوج للآية التالية دون أي فاصل زمني بين الآيات
                    </span>
                  </button>
                </div>

                {/* 2. Single Ayah Repeat (1x, 3x, 5x, ∞) */}
                <div className="mb-3">
                  <div className="mb-1.5 text-[11px] font-semibold text-amber-200/90">
                    تكرار الآية الحالية
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {singleAyahRepeatOptions.map((opt) => {
                      const active = repeatMode === opt.mode;
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => {
                            onSelectRepeatMode(opt.mode);
                          }}
                          className={`rounded-xl border py-1.5 text-center text-xs font-bold transition ${
                            active
                              ? 'border-amber-300 bg-amber-400 text-stone-950'
                              : 'border-amber-200/20 bg-black/40 text-amber-100 hover:border-amber-300/50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Memorization Ayah Range Repeat (من آية / إلى آية) */}
                <div className="mb-3 rounded-xl border border-amber-200/15 bg-black/35 p-2.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-amber-200">
                      تكرار نطاق للحفظ
                    </span>
                    {repeatMode === 'repeat_range' ? (
                      <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        مفعّل
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex flex-1 flex-col gap-1 text-[10px] text-amber-100/75">
                      <span>من آية</span>
                      <input
                        type="number"
                        min={1}
                        max={286}
                        value={startVal}
                        onChange={(e) =>
                          onChangeRangeStartAyah(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-full rounded-lg border border-amber-200/25 bg-black/60 px-2 py-1 text-center text-xs font-bold text-amber-50 focus:border-amber-300 focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-1 flex-col gap-1 text-[10px] text-amber-100/75">
                      <span>إلى آية</span>
                      <input
                        type="number"
                        min={startVal}
                        max={286}
                        value={endVal}
                        onChange={(e) =>
                          onChangeRangeEndAyah(
                            Math.max(startVal, Number(e.target.value) || startVal),
                          )
                        }
                        className="w-full rounded-lg border border-amber-200/25 bg-black/60 px-2 py-1 text-center text-xs font-bold text-amber-50 focus:border-amber-300 focus:outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        onStartRangeRepeat(startVal, Math.max(startVal, endVal));
                        setOpenDropdown(null);
                      }}
                      className="mt-4 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-stone-950 transition hover:brightness-110"
                    >
                      بدء النطاق
                    </button>
                  </div>
                </div>

                {/* 4. Playback Speed (0.75x · 1x · 1.25x · 1.5x) */}
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold text-amber-200/90">
                    سرعة التلاوة
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {speedOptions.map((spd) => {
                      const active = playbackRate === spd;
                      return (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => onChangePlaybackRate(spd)}
                          className={`rounded-xl border py-1.5 text-center text-xs font-bold transition ${
                            active
                              ? 'border-amber-300 bg-amber-400 text-stone-950'
                              : 'border-amber-200/20 bg-black/40 text-amber-100 hover:border-amber-300/50'
                          }`}
                        >
                          {spd}x
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Reciter Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenDropdown((cur) => (cur === 'reciter' ? null : 'reciter'))}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-200/20 bg-black/45 px-3 py-1.5 text-xs text-amber-100 transition hover:border-amber-300/45"
            >
              <Mic className="h-3.5 w-3.5 text-amber-300" />
              <span className="max-w-[115px] truncate">{activeReciter?.nameAr ?? 'العفاسي'}</span>
            </button>

            {openDropdown === 'reciter' ? (
              <div className="absolute left-0 top-full z-50 mt-1.5 flex w-72 flex-col overflow-hidden rounded-2xl border border-amber-300/30 bg-[#150f09]/95 p-2 shadow-2xl backdrop-blur-xl">
                <input
                  type="text"
                  value={reciterFilter}
                  onChange={(e) => setReciterFilter(e.target.value)}
                  placeholder="ابحث عن قارئ..."
                  className="mb-2 rounded-xl border border-amber-200/20 bg-black/50 px-3 py-1.5 text-xs text-amber-50 focus:border-amber-300/60 focus:outline-none"
                />
                <div className="nl-quran-scroll max-h-64 space-y-0.5 overflow-y-auto">
                  {filteredReciters.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        onSelectReciter(r.id);
                        setOpenDropdown(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-right text-xs transition ${
                        r.id === selectedReciterId
                          ? 'bg-amber-400 font-bold text-stone-950'
                          : 'text-amber-100 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{r.nameAr}</span>
                      <span className="mr-2 shrink-0 text-[10px] opacity-70">{r.language}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* 90+ Languages Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenDropdown((cur) => (cur === 'lang' ? null : 'lang'))}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-200/20 bg-black/45 px-2.5 py-1.5 text-xs text-amber-100 transition hover:border-amber-300/45"
              title="لغة القرآن / الترجمة"
            >
              <Globe className="h-3.5 w-3.5 text-amber-300" />
              <span className="hidden sm:inline">اللغات ({languages.length})</span>
            </button>

            {openDropdown === 'lang' ? (
              <div className="absolute left-0 top-full z-50 mt-1.5 flex w-72 flex-col overflow-hidden rounded-2xl border border-amber-300/30 bg-[#150f09]/95 p-2 shadow-2xl backdrop-blur-xl">
                <input
                  type="text"
                  value={langFilter}
                  onChange={(e) => setLangFilter(e.target.value)}
                  placeholder="Search 90+ languages..."
                  className="mb-2 rounded-xl border border-amber-200/20 bg-black/50 px-3 py-1.5 text-xs text-amber-50 focus:border-amber-300/60 focus:outline-none"
                />
                <div className="nl-quran-scroll max-h-64 space-y-0.5 overflow-y-auto">
                  {filteredLanguages.map((lang) => (
                    <button
                      key={lang.editionKey}
                      type="button"
                      onClick={() => {
                        onSelectLanguageEdition(lang.editionKey);
                        setOpenDropdown(null);
                      }}
                      className={`flex w-full flex-col rounded-xl px-2.5 py-2 text-right text-xs transition ${
                        lang.editionKey === selectedLanguageEdition
                          ? 'bg-amber-400 font-bold text-stone-950'
                          : 'text-amber-100 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate font-semibold">{lang.languageName}</span>
                      <span className="truncate text-[10px] opacity-75">{lang.authorName}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Tajweed Toggle */}
          <button
            type="button"
            onClick={onToggleTajweed}
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              tajweed
                ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200'
                : 'border-amber-200/20 bg-black/45 text-amber-100 hover:border-amber-300/45'
            }`}
            title="تلوين أحكام التجويد"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>التجويد</span>
          </button>

          {/* Font Scale A- / A+ */}
          <div className="flex items-center overflow-hidden rounded-xl border border-amber-200/20 bg-black/45">
            <button
              type="button"
              onClick={onDecreaseFont}
              className="px-2 py-1.5 text-amber-100 hover:bg-white/10"
              aria-label="تصغير الخط"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-bold text-amber-200">ع</span>
            <button
              type="button"
              onClick={onIncreaseFont}
              className="px-2 py-1.5 text-amber-100 hover:bg-white/10"
              aria-label="تكبير الخط"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Khatmah Progress Drawer Button */}
          <button
            type="button"
            onClick={onOpenProgressDrawer}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/40 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/30"
          >
            <Compass className="h-3.5 w-3.5 text-amber-300" />
            <span>الختمة ({completionPct}%)</span>
          </button>
        </div>
      </div>
    </header>
  );
};
