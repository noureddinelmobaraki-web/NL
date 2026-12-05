/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Open Real-Book Two-Page Madani Mushaf Spread (>= 768px):
 * - Always renders warm archival parchment (#fdf8ec -> #ecdcba) with ZERO dark-mode toggle
 * - Ornamental double golden-emerald SVG frame + central spine gutter shadow
 * - RTL facing spreads: Right = odd page (1, 3, ...), Left = even page (2, 4, ...)
 * - Supports Tajweed colored spans, Golden active-recitation ayah glow, & Ayah quick-action pill
 */

import React, { useState } from 'react';
import { motion } from 'framer-motion';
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
  getSurahByNumber,
  getSurahForPage,
  toArabicIndicDigits,
  TOTAL_MUSHAF_PAGES,
} from '../constants/quranSurahMeta';
import type { MushafPageData, QuranAyahItem } from '../types/quran.types';

export interface MushafDualPageBookProps {
  rightPage: MushafPageData | null;
  leftPage: MushafPageData | null;
  rightPageNumber: number;
  leftPageNumber: number;
  isLoading: boolean;
  error: string | null;
  fontScale: number;
  tajweed: boolean;
  selectedAyah: QuranAyahItem | null;
  highlightedAyahKey: string | null;
  activeRecitingAyahKey: string | null;
  isAudioPlaying: boolean;
  pinnedPage: number;
  bookmarkedKeys: Set<string>;
  onSelectAyah: (ayah: QuranAyahItem) => void;
  onPlayAyah: (ayah: QuranAyahItem) => void;
  onOpenTafsirForAyah: (ayah: QuranAyahItem) => void;
  onRepeatAyah: (ayah: QuranAyahItem) => void;
  onPinAyah: (ayah: QuranAyahItem) => void;
  onToggleBookmark: (ayah: QuranAyahItem) => void;
  onOpenSurahMatrix: () => void;
  onNextSpread: () => void;
  onPrevSpread: () => void;
}

const AyahContent: React.FC<{
  ayah: QuranAyahItem;
  tajweed: boolean;
  isSelected: boolean;
  isReciting: boolean;
  isHighlighted: boolean;
  onClick: () => void;
}> = ({ ayah, tajweed, isSelected, isReciting, isHighlighted, onClick }) => {
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      className={`nl-quran-ayah ${
        isReciting
          ? 'is-reciting'
          : isSelected || isHighlighted
            ? 'is-selected'
            : ''
      }`}
      aria-label={`سورة ${ayah.surahArabicName} آية ${ayah.ayahInSurah}`}
    >
      {tajweed && ayah.tajweedSegments && ayah.tajweedSegments.length > 0 ? (
        ayah.tajweedSegments.map((seg, idx) =>
          seg.rule === 'normal' ? (
            <React.Fragment key={idx}>{seg.text}</React.Fragment>
          ) : (
            <span key={idx} className={`nl-tj-${seg.rule}`}>
              {seg.text}
            </span>
          ),
        )
      ) : (
        ayah.textUthmani
      )}
      {ayah.sajdah ? (
        <span className="mx-1 text-[#0f4733]" title="موضع سجدة تلاوة">
          ۩
        </span>
      ) : null}
      <span className="nl-ayah-end-mark" aria-hidden="true">
        {'\u06DD'}
        {toArabicIndicDigits(ayah.ayahInSurah)}
      </span>
    </span>
  );
};

const ParchmentSingleLeaf: React.FC<{
  pageData: MushafPageData | null;
  pageNumber: number;
  side: 'right' | 'left';
  isLoading: boolean;
  fontScale: number;
  tajweed: boolean;
  selectedAyah: QuranAyahItem | null;
  highlightedAyahKey: string | null;
  activeRecitingAyahKey: string | null;
  pinnedPage: number;
  onSelectAyah: (ayah: QuranAyahItem) => void;
  onPlayPageFirst: (ayahs: QuranAyahItem[]) => void;
}> = ({
  pageData,
  pageNumber,
  side,
  isLoading,
  fontScale,
  tajweed,
  selectedAyah,
  highlightedAyahKey,
  activeRecitingAyahKey,
  pinnedPage,
  onSelectAyah,
  onPlayPageFirst,
}) => {
  const fallbackSurah = getSurahForPage(pageNumber);
  const juz = getJuzForPage(pageNumber);
  const hizb = getHizbForPage(pageNumber);
  const isPinnedHere = pinnedPage === pageNumber;
  const hasTranslation = Boolean(pageData?.translationEdition && pageData.ayahs.some((a) => a.translationText));

  return (
    <div
      className={`nl-mushaf-parchment nl-mushaf-parchment-grain relative flex min-h-[600px] flex-1 flex-col justify-between overflow-hidden p-4 sm:p-6 ${
        side === 'right'
          ? 'nl-mushaf-spine-right rounded-r-2xl border-l border-[#d8be85]'
          : 'nl-mushaf-spine-left rounded-l-2xl'
      }`}
    >
      {/* Double Golden-Emerald Ornamental SVG Border Frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2.5 rounded-xl border-2 border-[#c99e3c]/65"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3.5 rounded-lg border border-[#0f4733]/40"
      />

      {/* Top Running Header */}
      <div className="relative z-10 mb-3 flex items-center justify-between border-b border-[#c99e3c]/35 px-3 pb-2 text-xs font-semibold text-[#3f311e]">
        <span className="whitespace-nowrap">
          {juz.arabicLabel} · {hizb.arabicLabel}
        </span>

        <div className="flex items-center gap-2">
          {isPinnedHere ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0f4733] px-2 py-0.5 text-[10px] text-amber-100">
              <Pin className="h-2.5 w-2.5" />
              <span>علامة الوصول</span>
            </span>
          ) : null}
          {pageData && pageData.ayahs.length > 0 ? (
            <button
              type="button"
              onClick={() => onPlayPageFirst(pageData.ayahs)}
              className="inline-flex items-center gap-1 rounded-full border border-[#0f4733]/25 bg-[#0f4733]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#0f4733] transition hover:bg-[#0f4733] hover:text-amber-50"
              title="تشغيل تلاوة هذه الصفحة"
            >
              <Volume2 className="h-3 w-3" />
              <span>تلاوة</span>
            </button>
          ) : null}
        </div>

        <span className="nl-quran-naskh whitespace-nowrap text-sm font-bold text-[#0f4733]">
          سورة {pageData?.ayahs[0]?.surahArabicName ?? fallbackSurah.arabicName}
        </span>
      </div>

      {/* Main Quranic Body */}
      <div className="nl-quran-scroll relative z-10 flex-1 overflow-y-auto px-3 py-1 sm:px-5">
        {isLoading && !pageData ? (
          <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-3 text-[#5b4830]">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#c99e3c] border-t-transparent" />
            <span className="text-sm font-medium">جارٍ تحميل الصفحة {toArabicIndicDigits(pageNumber)}...</span>
          </div>
        ) : pageData ? (
          <div className="space-y-4">
            <div
              className={`nl-quran-uthmani text-justify text-[#1e1710] ${
                pageNumber <= 2 ? 'text-center' : ''
              }`}
              style={{
                fontSize: `${(1.42 * fontScale).toFixed(3)}rem`,
              }}
            >
              {pageData.ayahs.map((ayah) => {
                const key = `${ayah.surahNumber}:${ayah.ayahInSurah}`;
                const isSelected =
                  selectedAyah?.surahNumber === ayah.surahNumber &&
                  selectedAyah?.ayahInSurah === ayah.ayahInSurah;
                const isReciting = activeRecitingAyahKey === key;
                const isHighlighted = highlightedAyahKey === key;
                const showBasmala =
                  ayah.isSurahStart && ayah.surahNumber !== 1 && ayah.surahNumber !== 9;

                return (
                  <React.Fragment key={key}>
                    {ayah.isSurahStart ? (
                      <div className="my-3 block text-center">
                        {/* Ornamental Surah Header Cartouche */}
                        <div className="mx-auto flex max-w-md items-center justify-between rounded-xl border-2 border-[#b58a2d]/70 bg-gradient-to-r from-[#0f4733]/12 via-[#f4e4bc] to-[#0f4733]/12 px-4 py-2 shadow-sm">
                          <span className="text-xs font-semibold text-[#0f4733]">
                            ۞ {ayah.surahRevelationType === 'Meccan' ? 'مكية' : 'مدنية'}
                          </span>
                          <span className="nl-quran-title-ruqaa text-xl font-bold text-[#0f4733]">
                            سورة {ayah.surahArabicName}
                          </span>
                          <span className="text-xs font-semibold text-[#6c4f13]">
                            آياتها{' '}
                            {toArabicIndicDigits(
                              getSurahByNumber(ayah.surahNumber)?.ayahCount ?? ayah.ayahInSurah,
                            )}
                          </span>
                        </div>
                        {showBasmala ? (
                          <div
                            className="nl-quran-uthmani mt-2 text-center font-medium text-[#2c2115]"
                            style={{ fontSize: `${(1.32 * fontScale).toFixed(3)}rem` }}
                          >
                            بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <AyahContent
                      ayah={ayah}
                      tajweed={tajweed}
                      isSelected={isSelected}
                      isReciting={isReciting}
                      isHighlighted={isHighlighted}
                      onClick={() => onSelectAyah(ayah)}
                    />
                  </React.Fragment>
                );
              })}
            </div>

            {/* Parallel Translation Block when a non-Arabic language is chosen */}
            {hasTranslation ? (
              <div className="mt-4 space-y-2 border-t border-[#c99e3c]/40 pt-3">
                <div className="text-xs font-bold text-[#0f4733]">الترجمة الموازية</div>
                <div className="space-y-1.5 text-sm leading-relaxed text-[#3a2e1e]">
                  {pageData.ayahs.map((ayah) =>
                    ayah.translationText ? (
                      <div
                        key={`tr-${ayah.surahNumber}:${ayah.ayahInSurah}`}
                        dir="auto"
                        className="rounded-lg bg-[#e9d8b4]/45 px-2.5 py-1.5"
                      >
                        <span className="mx-1 font-bold text-[#0f4733]">
                          ({ayah.surahNumber}:{ayah.ayahInSurah})
                        </span>
                        <span>{ayah.translationText}</span>
                      </div>
                    ) : null,
                  )}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Bottom Page Number Ornament */}
      <div className="relative z-10 mt-3 flex items-center justify-center border-t border-[#c99e3c]/35 pt-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#c99e3c]/50 bg-[#f6e8c8] px-4 py-0.5 text-xs font-bold text-[#3f311e] shadow-inner">
          <span>۞</span>
          <span>{toArabicIndicDigits(pageNumber)}</span>
          <span>۞</span>
        </div>
      </div>
    </div>
  );
};

export const MushafDualPageBook: React.FC<MushafDualPageBookProps> = ({
  rightPage,
  leftPage,
  rightPageNumber,
  leftPageNumber,
  isLoading,
  error,
  fontScale,
  tajweed,
  selectedAyah,
  highlightedAyahKey,
  activeRecitingAyahKey,
  isAudioPlaying,
  pinnedPage,
  bookmarkedKeys,
  onSelectAyah,
  onPlayAyah,
  onOpenTafsirForAyah,
  onRepeatAyah,
  onPinAyah,
  onToggleBookmark,
  onOpenSurahMatrix,
  onNextSpread,
  onPrevSpread,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const selectedKey = selectedAyah
    ? `${selectedAyah.surahNumber}:${selectedAyah.ayahInSurah}`
    : null;
  const isSelectedBookmarked = selectedKey ? bookmarkedKeys.has(selectedKey) : false;

  const handleCopyAyah = (ayah: QuranAyahItem) => {
    const text = `${ayah.textUthmani} ﴿${ayah.ayahInSurah}﴾ [سورة ${ayah.surahArabicName}]`;
    void navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedKey(`${ayah.surahNumber}:${ayah.ayahInSurah}`);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <motion.div
      dir="rtl"
      layoutId={MUSHAF_HERO_LAYOUT_ID}
      transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
      className="relative z-10 mx-auto flex w-full max-w-[1320px] flex-col items-center px-3 pb-28 pt-2 sm:px-6 sm:pb-32"
    >
      {/* Top Mushaf Book Ribbon: Surah Index Trigger + Quick Status */}
      <div className="mb-3 flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200/20 bg-black/45 px-4 py-2 text-amber-50 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSurahMatrix}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-amber-300/45 bg-amber-500/20 px-3.5 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-400/30"
          >
            <Grid2x2 className="h-3.5 w-3.5 text-amber-300" />
            <span>فهرس السور (١١٤)</span>
          </button>
          <span className="hidden text-xs text-amber-100/75 sm:inline">
            الصفحتان {toArabicIndicDigits(rightPageNumber)} – {toArabicIndicDigits(leftPageNumber)} من {toArabicIndicDigits(TOTAL_MUSHAF_PAGES)}
          </span>
        </div>

        {/* Ayah Quick-Action Pill when an Ayah is selected */}
        {selectedAyah ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-amber-300/35 bg-[#1b140b]/90 px-3 py-1 shadow-lg">
            <span className="ml-1 whitespace-nowrap text-xs font-bold text-amber-300">
              {selectedAyah.surahArabicName} ({toArabicIndicDigits(selectedAyah.ayahInSurah)})
            </span>
            <button
              type="button"
              onClick={() => onPlayAyah(selectedAyah)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-stone-950 transition hover:brightness-110"
            >
              <Play className="h-3 w-3" />
              <span>{isAudioPlaying && activeRecitingAyahKey === selectedKey ? 'يعرض الآن' : 'تلاوة'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTafsirForAyah(selectedAyah)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-amber-100 transition hover:bg-white/20"
            >
              <BookOpenText className="h-3 w-3 text-amber-300" />
              <span>التفسير</span>
            </button>
            <button
              type="button"
              onClick={() => onRepeatAyah(selectedAyah)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-amber-100 transition hover:bg-white/20"
            >
              <Repeat className="h-3 w-3 text-amber-300" />
              <span>تكرار ٣×</span>
            </button>
            <button
              type="button"
              onClick={() => onPinAyah(selectedAyah)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-amber-100 transition hover:bg-white/20"
            >
              <Pin className="h-3 w-3 text-emerald-300" />
              <span>تثبيت</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleBookmark(selectedAyah)}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] transition ${
                isSelectedBookmarked
                  ? 'bg-emerald-500/30 text-emerald-200'
                  : 'bg-white/10 text-amber-100 hover:bg-white/20'
              }`}
            >
              <Bookmark className="h-3 w-3" />
              <span>{isSelectedBookmarked ? 'محفوظة' : 'علامة'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyAyah(selectedAyah)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-amber-100 transition hover:bg-white/20"
            >
              {copiedKey === selectedKey ? (
                <Check className="h-3 w-3 text-emerald-300" />
              ) : (
                <Copy className="h-3 w-3 text-amber-300" />
              )}
              <span>{copiedKey === selectedKey ? 'تم النسخ' : 'نسخ'}</span>
            </button>
          </div>
        ) : (
          <span className="text-xs text-amber-100/65">
            اضغط على أي آية لعرض التفسير، التلاوة، التكرار، أو التثبيت
          </span>
        )}
      </div>

      {error ? (
        <div className="mb-3 w-full rounded-2xl border border-rose-400/40 bg-rose-950/75 px-4 py-3 text-center text-sm text-rose-100">
          {error}
        </div>
      ) : null}

      {/* Open Leather-Bound Dual-Page Book Spread */}
      <div className="relative flex w-full items-stretch gap-0 rounded-[22px] border-[6px] border-[#2c1a0b] bg-[#2c1a0b] p-1.5 shadow-[0_32px_70px_rgba(0,0,0,0.82),0_0_0_1px_rgba(236,208,132,0.28)]">
        {/* Previous Spread Button (Right Side in RTL Book) */}
        <button
          type="button"
          onClick={onPrevSpread}
          disabled={rightPageNumber <= 1}
          aria-label="الصفحة السابقة"
          className="absolute -right-4 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-amber-300/45 bg-[#19120a]/95 text-amber-200 shadow-xl transition hover:scale-105 hover:bg-amber-500 hover:text-stone-950 disabled:pointer-events-none disabled:opacity-30"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        {/* Right Page (Odd Page in Madani RTL Mushaf) */}
        <ParchmentSingleLeaf
          pageData={rightPage}
          pageNumber={rightPageNumber}
          side="right"
          isLoading={isLoading}
          fontScale={fontScale}
          tajweed={tajweed}
          selectedAyah={selectedAyah}
          highlightedAyahKey={highlightedAyahKey}
          activeRecitingAyahKey={activeRecitingAyahKey}
          pinnedPage={pinnedPage}
          onSelectAyah={onSelectAyah}
          onPlayPageFirst={(ayahs) => ayahs[0] && onPlayAyah(ayahs[0])}
        />

        {/* Center Leather Spine Seam */}
        <div
          aria-hidden="true"
          className="w-1.5 shrink-0 bg-gradient-to-b from-[#3d2611] via-[#1c1006] to-[#3d2611]"
        />

        {/* Left Page (Even Facing Page in Madani RTL Mushaf) */}
        <ParchmentSingleLeaf
          pageData={leftPage}
          pageNumber={leftPageNumber}
          side="left"
          isLoading={isLoading}
          fontScale={fontScale}
          tajweed={tajweed}
          selectedAyah={selectedAyah}
          highlightedAyahKey={highlightedAyahKey}
          activeRecitingAyahKey={activeRecitingAyahKey}
          pinnedPage={pinnedPage}
          onSelectAyah={onSelectAyah}
          onPlayPageFirst={(ayahs) => ayahs[0] && onPlayAyah(ayahs[0])}
        />

        {/* Next Spread Button (Left Side in RTL Book) */}
        <button
          type="button"
          onClick={onNextSpread}
          disabled={leftPageNumber >= TOTAL_MUSHAF_PAGES}
          aria-label="الصفحة التالية"
          className="absolute -left-4 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-amber-300/45 bg-[#19120a]/95 text-amber-200 shadow-xl transition hover:scale-105 hover:bg-amber-500 hover:text-stone-950 disabled:pointer-events-none disabled:opacity-30"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      </div>
    </motion.div>
  );
};
