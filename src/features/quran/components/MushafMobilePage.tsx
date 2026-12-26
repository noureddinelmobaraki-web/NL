/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Mobile (< 768px) vertical-scroll single parchment Mushaf page
 * with ergonomic touch controls and shared layoutId spring transition.
 */

import React, { useRef, useState } from 'react';
import { m } from 'framer-motion';
import {
  Bookmark,
  BookOpenText,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Grid2x2,
  Pin,
  Play,
  Repeat,
  Volume2,
} from 'lucide-react';
import { MUSHAF_HERO_LAYOUT_ID } from '../constants/quranBooksCatalog';
import {
  getHizbForPage,
  getJuzForPage,
  getSurahForPage,
  toArabicIndicDigits,
  TOTAL_MUSHAF_PAGES,
} from '../constants/quranSurahMeta';
import type { MushafPageData, QuranAyahItem } from '../types/quran.types';

export interface MushafMobilePageProps {
  pageData: MushafPageData | null;
  pageNumber: number;
  isLoading: boolean;
  error: string | null;
  fontScale: number;
  tajweed: boolean;
  selectedAyah: QuranAyahItem | null;
  highlightedAyahKey: string | null;
  activeRecitingAyahKey: string | null;
  pinnedPage: number;
  bookmarkedKeys: Set<string>;
  onSelectAyah: (ayah: QuranAyahItem) => void;
  onPlayAyah: (ayah: QuranAyahItem) => void;
  onOpenTafsirForAyah: (ayah: QuranAyahItem) => void;
  onRepeatAyah: (ayah: QuranAyahItem) => void;
  onPinAyah: (ayah: QuranAyahItem) => void;
  onToggleBookmark: (ayah: QuranAyahItem) => void;
  onOpenSurahMatrix: () => void;
  onNextPage: () => void;
  onPrevPage: () => void;
}

export const MushafMobilePage: React.FC<MushafMobilePageProps> = ({
  pageData,
  pageNumber,
  isLoading,
  error,
  fontScale,
  tajweed,
  selectedAyah,
  highlightedAyahKey,
  activeRecitingAyahKey,
  pinnedPage,
  bookmarkedKeys,
  onSelectAyah,
  onPlayAyah,
  onOpenTafsirForAyah,
  onRepeatAyah,
  onPinAyah,
  onToggleBookmark,
  onOpenSurahMatrix,
  onNextPage,
  onPrevPage,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const surah = getSurahForPage(pageNumber);
  const juz = getJuzForPage(pageNumber);
  const hizb = getHizbForPage(pageNumber);
  const selectedKey = selectedAyah ? `${selectedAyah.surahNumber}:${selectedAyah.ayahInSurah}` : null;
  const isSelectedBookmarked = selectedKey ? bookmarkedKeys.has(selectedKey) : false;

  const handleCopy = (ayah: QuranAyahItem) => {
    const text = `${ayah.textUthmani} ﴿${ayah.ayahInSurah}﴾ [سورة ${ayah.surahArabicName}]`;
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(`${ayah.surahNumber}:${ayah.ayahInSurah}`);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleParchmentTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) {
      swipeStartRef.current = null;
      return;
    }
    swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleParchmentTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current || e.changedTouches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (window.getSelection?.()?.toString()) return;

    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) <= 56 || Math.abs(dx) <= Math.abs(dy) * 1.5) return;

    // RTL Mushaf book direction: swipe right advances to next page, swipe left returns to previous page
    if (dx > 0) {
      if (pageNumber < TOTAL_MUSHAF_PAGES) onNextPage();
    } else {
      if (pageNumber > 1) onPrevPage();
    }
  };

  return (
    <m.div
      dir="rtl"
      layoutId={MUSHAF_HERO_LAYOUT_ID}
      transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
      className="relative z-10 mx-auto flex w-full max-w-2xl flex-col px-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+7rem)] pt-2 sm:pb-32"
    >
      {/* Mobile Quick Bar */}
      <div className="mb-2.5 flex min-h-[60px] items-center justify-between gap-2 rounded-2xl border border-amber-200/20 bg-black/50 px-3 py-2 text-amber-50 backdrop-blur-md">
        <button
          type="button"
          onClick={onOpenSurahMatrix}
          className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm whitespace-nowrap text-xs"
        >
          <Grid2x2 className="h-3.5 w-3.5 text-amber-300" />
          <span>السور</span>
        </button>

        <span className="nl-quran-naskh min-w-0 truncate text-center text-sm font-bold text-amber-200">
          سورة {surah.arabicName} · ص {toArabicIndicDigits(pageNumber)}
        </span>

        {pageData && pageData.ayahs.length > 0 ? (
          <button
            type="button"
            onClick={() => onPlayAyah(pageData.ayahs[0])}
            className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm nl-quran-gold-glass-btn--primary whitespace-nowrap text-xs"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>تلاوة</span>
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="inline-block min-h-[44px] w-[72px] shrink-0"
          />
        )}
      </div>

      {/* Selected Ayah Touch Quick-Action Strip */}
      {selectedAyah ? (
        <div className="mb-2.5 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-amber-300/35 bg-[#1b140b]/95 p-2 shadow-lg">
          <button
            type="button"
            onClick={() => onPlayAyah(selectedAyah)}
            className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--xs nl-quran-gold-glass-btn--primary text-xs"
          >
            <Play className="h-3 w-3" />
            <span>تلاوة ({toArabicIndicDigits(selectedAyah.ayahInSurah)})</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenTafsirForAyah(selectedAyah)}
            className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--xs text-xs"
          >
            <BookOpenText className="h-3 w-3 text-amber-300" />
            <span>التفسير</span>
          </button>
          <button
            type="button"
            onClick={() => onRepeatAyah(selectedAyah)}
            className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--xs text-xs"
          >
            <Repeat className="h-3 w-3 text-amber-300" />
            <span>٣×</span>
          </button>
          <button
            type="button"
            onClick={() => onPinAyah(selectedAyah)}
            className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--xs text-xs"
          >
            <Pin className="h-3 w-3 text-amber-300" />
            <span>تثبيت</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleBookmark(selectedAyah)}
            className={`nl-quran-gold-glass-btn nl-quran-gold-glass-btn--xs text-xs ${
              isSelectedBookmarked ? 'is-active' : ''
            }`}
          >
            <Bookmark className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => handleCopy(selectedAyah)}
            className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--xs text-xs"
          >
            {copiedKey === selectedKey ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3 text-amber-300" />}
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="mb-2.5 rounded-2xl border border-rose-400/40 bg-rose-950/80 p-3 text-center text-xs text-rose-100">
          {error}
        </div>
      ) : null}

      {/* Single Warm Parchment Mobile Page */}
      <div
        onTouchStart={handleParchmentTouchStart}
        onTouchEnd={handleParchmentTouchEnd}
        style={{ touchAction: 'pan-y' }}
        className="nl-mushaf-parchment nl-mushaf-parchment-grain relative overflow-x-hidden rounded-2xl border-4 border-[#2c1a0b] p-4 shadow-2xl"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 rounded-xl border border-[#c99e3c]/65"
        />

        <div className="relative z-10 mb-3 flex min-h-[28px] items-center justify-between border-b border-[#c99e3c]/35 pb-2 text-xs font-semibold text-[#3f311e]">
          <span>
            {juz.arabicLabel} · {hizb.arabicLabel}
          </span>
          {pinnedPage === pageNumber ? (
            <span className="rounded-full bg-[#0f4733] px-2 py-0.5 text-[10px] text-amber-100">
              علامة الوصول
            </span>
          ) : null}
          <span>ص {toArabicIndicDigits(pageNumber)}</span>
        </div>

        {isLoading && !pageData ? (
          <div className="flex min-h-[600px] flex-col items-center justify-start gap-4 pt-4 text-[#5b4830]">
            <div className="h-11 w-full rounded-xl border border-[#b58a2d]/30 bg-[#0f4733]/8" aria-hidden="true" />
            <div className="w-full space-y-3" aria-hidden="true">
              <div className="h-4 w-full rounded bg-[#c99e3c]/18" />
              <div className="h-4 w-11/12 rounded bg-[#c99e3c]/15" />
              <div className="h-4 w-full rounded bg-[#c99e3c]/18" />
              <div className="h-4 w-10/12 rounded bg-[#c99e3c]/15" />
            </div>
            <div className="mt-auto flex flex-col items-center justify-center gap-3 pb-24">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#c99e3c] border-t-transparent" />
              <span className="text-xs font-medium">جارٍ تحميل الصفحة...</span>
            </div>
          </div>
        ) : pageData ? (
          <div className="relative z-10 space-y-4">
            <div
              className={`nl-quran-uthmani text-justify text-[#1e1710] ${
                pageNumber <= 2 ? 'text-center' : ''
              }`}
              style={{ fontSize: `${(1.36 * fontScale).toFixed(3)}rem` }}
            >
              {pageData.ayahs.map((ayah) => {
                const key = `${ayah.surahNumber}:${ayah.ayahInSurah}`;
                const isSelected = selectedKey === key;
                const isReciting = activeRecitingAyahKey === key;
                const isHighlighted = highlightedAyahKey === key;
                const showBasmala =
                  ayah.isSurahStart && ayah.surahNumber !== 1 && ayah.surahNumber !== 9;

                return (
                  <React.Fragment key={key}>
                    {ayah.isSurahStart ? (
                      <div className="my-3 block text-center">
                        <div className="flex min-h-[44px] items-center justify-center rounded-xl border border-[#b58a2d]/70 bg-[#0f4733]/10 px-3 py-1.5">
                          <div className="nl-quran-title-ruqaa text-lg font-bold leading-snug text-[#0f4733]">
                            سورة {ayah.surahArabicName}
                          </div>
                        </div>
                        {showBasmala ? (
                          <div className="nl-quran-uthmani mt-2 flex min-h-[42px] items-center justify-center text-center text-lg text-[#2c2115]">
                            بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <span
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectAyah(ayah)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectAyah(ayah);
                        }
                      }}
                      className={`nl-quran-ayah ${
                        isReciting ? 'is-reciting' : isSelected || isHighlighted ? 'is-selected' : ''
                      }`}
                    >
                      {tajweed && ayah.tajweedSegments && ayah.tajweedSegments.length > 0
                        ? ayah.tajweedSegments.map((seg, i) =>
                            seg.rule === 'normal' ? (
                              <React.Fragment key={i}>{seg.text}</React.Fragment>
                            ) : (
                              <span key={i} className={`nl-tj-${seg.rule}`}>
                                {seg.text}
                              </span>
                            ),
                          )
                        : ayah.textUthmani}
                      {ayah.sajdah ? <span className="mx-1 text-[#0f4733]">۩</span> : null}
                      <span className="nl-ayah-end-mark" aria-hidden="true">
                        {'\u06DD'}
                        {toArabicIndicDigits(ayah.ayahInSurah)}
                      </span>
                    </span>
                  </React.Fragment>
                );
              })}
            </div>

            {pageData.translationEdition ? (
              <div className="space-y-1.5 border-t border-[#c99e3c]/35 pt-3 text-xs leading-relaxed text-[#3a2e1e]">
                {pageData.ayahs.map((ayah) =>
                  ayah.translationText ? (
                    <div key={`m-tr-${ayah.globalNumber}`} dir="auto" className="rounded-lg bg-[#e9d8b4]/45 p-2">
                      <span className="mx-1 font-bold text-[#0f4733]">
                        ({ayah.surahNumber}:{ayah.ayahInSurah})
                      </span>
                      {ayah.translationText}
                    </div>
                  ) : null,
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Touch Page Prev / Next Controls */}
        <div className="relative z-10 mt-4 flex items-center justify-between border-t border-[#c99e3c]/35 pt-3">
          <button
            type="button"
            onClick={onPrevPage}
            disabled={pageNumber <= 1}
            className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm text-xs"
          >
            <ChevronRight className="h-4 w-4" />
            <span>السابقة</span>
          </button>
          <span className="text-xs font-bold text-[#4e4030]">
            {toArabicIndicDigits(pageNumber)} / {toArabicIndicDigits(TOTAL_MUSHAF_PAGES)}
          </span>
          <button
            type="button"
            onClick={onNextPage}
            disabled={pageNumber >= TOTAL_MUSHAF_PAGES}
            className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm text-xs"
          >
            <span>التالية</span>
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      </div>
    </m.div>
  );
};
