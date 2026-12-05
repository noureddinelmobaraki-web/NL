/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Initial Library Shelf View:
 * Hero Mushaf book centered prominently above a shelf of 5 Classical Tafsir books,
 * each sharing a Framer Motion `layoutId` for seamless spring morphing.
 */

import React from 'react';
import { BookOpen, Compass } from 'lucide-react';
import {
  MUSHAF_HERO_SPEC,
  TAFSIR_BOOKS_CATALOG,
} from '../constants/quranBooksCatalog';
import { getSurahForPage } from '../constants/quranSurahMeta';
import type { TafsirBookId } from '../types/quran.types';
import { IslamicBookCover } from './IslamicBookCover';

export interface QuranLibraryShelfProps {
  lastVisitedPage: number;
  pinnedPage: number;
  completionPct: number;
  onOpenMushaf: (pageNo?: number) => void;
  onOpenMushafWithTafsir: (bookId: TafsirBookId) => void;
  onOpenProgress: () => void;
}

export const QuranLibraryShelf: React.FC<QuranLibraryShelfProps> = ({
  lastVisitedPage,
  pinnedPage,
  completionPct,
  onOpenMushaf,
  onOpenMushafWithTafsir,
  onOpenProgress,
}) => {
  const resumePage = pinnedPage > 1 ? pinnedPage : lastVisitedPage;
  const resumeSurah = getSurahForPage(resumePage);

  return (
    <div
      dir="rtl"
      className="relative z-10 flex min-h-screen w-full flex-col items-center justify-center px-4 pb-28 pt-20 sm:px-8 sm:pb-32"
    >
      {/* Ambient Hero Sanctuary Header */}
      <div className="mb-8 text-center">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-amber-200/25 bg-black/45 px-4 py-1 text-xs font-medium text-amber-200/90 backdrop-blur-md">
          <span aria-hidden="true" className="text-amber-300">
            ۞
          </span>
          <span>مصحف المدينة المنورة · ٦٠٤ صفحات · ٥ تفاسير معتمدة</span>
        </div>
        <h1 className="nl-quran-title-ruqaa text-4xl font-bold text-amber-50 drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)] sm:text-5xl">
          القرآن الكريم
        </h1>
      </div>

      {/* Centered Hero Mushaf Volume */}
      <div className="relative flex flex-col items-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-8 rounded-full bg-amber-400/10 blur-3xl"
        />
        <IslamicBookCover
          layoutId={MUSHAF_HERO_SPEC.layoutId}
          titleAr={MUSHAF_HERO_SPEC.titleAr}
          subtitleAr={MUSHAF_HERO_SPEC.subtitleAr}
          coverPrimary={MUSHAF_HERO_SPEC.coverPrimary}
          coverSecondary={MUSHAF_HERO_SPEC.coverSecondary}
          accentGold={MUSHAF_HERO_SPEC.accentGold}
          variant="hero"
          onClick={() => onOpenMushaf(resumePage)}
        />

        {/* Quick Open / Resume & Khatmah Action Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenMushaf(resumePage)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-amber-300/45 bg-gradient-to-b from-amber-500/90 to-amber-700/90 px-5 py-2.5 text-sm font-semibold text-stone-950 shadow-[0_8px_24px_rgba(201,158,60,0.35)] transition hover:brightness-110 active:scale-95"
          >
            <BookOpen className="h-4 w-4" />
            <span>
              {resumePage > 1
                ? `متابعة القراءة · سورة ${resumeSurah.arabicName} (ص ${resumePage})`
                : 'فتح المصحف الشريف'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenProgress}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-black/50 px-4 py-2.5 text-xs font-medium text-amber-100 backdrop-blur-md transition hover:border-amber-300/45 hover:bg-black/70"
          >
            <Compass className="h-4 w-4 text-amber-300" />
            <span>الختمة ({completionPct}%)</span>
          </button>
        </div>
      </div>

      {/* Ornate Wooden / Glass Shelf Divider */}
      <div className="my-8 flex w-full max-w-4xl items-center gap-4">
        <div className="h-px flex-1 bg-gradient-to-l from-amber-300/40 to-transparent" />
        <span className="whitespace-nowrap text-xs font-semibold tracking-wider text-amber-200/80">
          مكتبة التفاسير المعتمدة — اختر سفراً لقراءة كتاب التفسير كاملاً
        </span>
        <div className="h-px flex-1 bg-gradient-to-r from-amber-300/40 to-transparent" />
      </div>

      {/* Row of 5 Classical Tafsir Books */}
      <div className="flex w-full max-w-5xl flex-wrap items-end justify-center gap-5 sm:gap-7">
        {TAFSIR_BOOKS_CATALOG.map((book) => (
          <IslamicBookCover
            key={book.id}
            layoutId={book.layoutId}
            titleAr={book.titleAr}
            coverPrimary={book.coverPrimary}
            coverSecondary={book.coverSecondary}
            accentGold={book.accentGold}
            variant="tafsir"
            onClick={() => onOpenMushafWithTafsir(book.id)}
          />
        ))}
      </div>
    </div>
  );
};
