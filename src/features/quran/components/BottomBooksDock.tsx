/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Connected Bottom Glass Dock:
 * - Holds the 5 Classical Tafsir books as compact Framer Motion layoutId pills when Mushaf is open
 * - Clicking any Tafsir pill smoothly expands that pill upward into a full Classical Tafsir Reading Sheet
 *   for the active/selected Ayah, with instant switching between all 5 Tafsirs & Next/Prev Ayah stepping.
 */

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, ChevronLeft, ChevronRight, Library, X } from 'lucide-react';
import {
  getTafsirBookSpec,
  TAFSIR_BOOKS_CATALOG,
} from '../constants/quranBooksCatalog';
import { getSurahByNumber, toArabicIndicDigits } from '../constants/quranSurahMeta';
import { fetchAyahTafsir } from '../services/quranApiClient';
import type {
  QuranAyahItem,
  TafsirAyahResult,
  TafsirBookId,
} from '../types/quran.types';

export interface BottomBooksDockProps {
  activeTafsirBook: TafsirBookId | null;
  selectedAyah: QuranAyahItem | null;
  fallbackAyah: QuranAyahItem | null;
  onSelectTafsirBook: (bookId: TafsirBookId | null) => void;
  onStepTafsirAyah: (delta: -1 | 1) => void;
  onReturnToShelf: () => void;
}

export const BottomBooksDock: React.FC<BottomBooksDockProps> = ({
  activeTafsirBook,
  selectedAyah,
  fallbackAyah,
  onSelectTafsirBook,
  onStepTafsirAyah,
  onReturnToShelf,
}) => {
  const targetAyah = selectedAyah ?? fallbackAyah;
  const [tafsirData, setTafsirData] = useState<TafsirAyahResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const surahNumber = targetAyah?.surahNumber ?? 1;
  const ayahNumber = targetAyah?.ayahInSurah ?? 1;
  const surahMeta = getSurahByNumber(surahNumber);

  useEffect(() => {
    if (!activeTafsirBook) return;
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    void fetchAyahTafsir(activeTafsirBook, surahNumber, ayahNumber, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setTafsirData(res);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setError('تعذّر جلب نص التفسير لهذه الآية حالياً.');
        }
      });

    return () => controller.abort();
  }, [activeTafsirBook, surahNumber, ayahNumber]);

  const activeSpec = activeTafsirBook ? getTafsirBookSpec(activeTafsirBook) : null;

  return (
    <div dir="rtl" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center px-3 pb-3">
      {/* Expanded Upward Tafsir Reading Sheet */}
      <AnimatePresence>
        {activeTafsirBook && activeSpec ? (
          <motion.div
            key={activeSpec.id}
            layoutId={activeSpec.layoutId}
            initial={{ opacity: 0, y: 36, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 28, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
            className="pointer-events-auto mb-2.5 flex max-h-[58vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-amber-300/35 bg-[#120d08]/95 text-amber-50 shadow-[0_-16px_50px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
          >
            {/* Sheet Top Header */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/15 px-5 py-3"
              style={{
                background: `linear-gradient(135deg, ${activeSpec.coverPrimary}cc 0%, ${activeSpec.coverSecondary}ee 100%)`,
              }}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/45 bg-black/35 text-amber-300">
                  <BookOpen className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="nl-quran-title-ruqaa text-lg font-bold text-amber-100">
                    {activeSpec.titleAr}
                  </h3>
                  <p className="text-[11px] text-amber-200/75">{activeSpec.authorAr}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStepTafsirAyah(-1)}
                  disabled={ayahNumber <= 1 && surahNumber <= 1}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-white/15 bg-black/35 px-2.5 py-1.5 text-xs text-amber-100 transition hover:bg-white/15 disabled:opacity-35"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span>الآية السابقة</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStepTafsirAyah(1)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-white/15 bg-black/35 px-2.5 py-1.5 text-xs text-amber-100 transition hover:bg-white/15"
                >
                  <span>الآية التالية</span>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTafsirBook(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/40 text-amber-100 transition hover:bg-white/20"
                  aria-label="إغلاق التفسير"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Ayah Context Banner */}
            <div className="border-b border-amber-200/10 bg-amber-950/25 px-5 py-3">
              <div className="mb-1 flex items-center justify-between text-xs text-amber-300/90">
                <span className="font-bold">
                  سورة {surahMeta.arabicName} — الآية {toArabicIndicDigits(ayahNumber)}
                </span>
                <span className="text-[11px] text-amber-200/65">
                  صفحة {toArabicIndicDigits(targetAyah?.page ?? surahMeta.startPage)}
                </span>
              </div>
              {targetAyah ? (
                <p className="nl-quran-uthmani text-lg leading-loose text-amber-50">
                  {targetAyah.textUthmani}{' '}
                  <span className="text-amber-300">
                    {'\u06DD'}
                    {toArabicIndicDigits(targetAyah.ayahInSurah)}
                  </span>
                </p>
              ) : null}
            </div>

            {/* Tafsir Commentary Body */}
            <div className="nl-quran-scroll flex-1 overflow-y-auto px-5 py-4">
              {isLoading ? (
                <div className="flex items-center justify-center gap-2.5 py-8 text-sm text-amber-200/80">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-amber-300 border-t-transparent" />
                  <span>جارٍ جلب {activeSpec.titleAr}...</span>
                </div>
              ) : error ? (
                <p className="py-4 text-center text-sm text-rose-200">{error}</p>
              ) : (
                <p className="nl-quran-naskh whitespace-pre-line text-xl leading-[2.05] text-amber-50/95">
                  {tafsirData?.text}
                </p>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Connected Bottom Dock Pills (Morph smoothly via layoutId!) */}
      <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full border border-amber-300/25 bg-[#0f0b07]/85 px-2.5 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.75)] backdrop-blur-xl">
        <button
          type="button"
          onClick={onReturnToShelf}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-amber-100 transition hover:border-amber-300/45 hover:bg-white/15"
          title="العودة إلى رف المصحف والتفاسير"
        >
          <Library className="h-3.5 w-3.5 text-amber-300" />
          <span>المكتبة</span>
        </button>

        <div aria-hidden="true" className="h-5 w-px shrink-0 bg-amber-200/20" />

        {TAFSIR_BOOKS_CATALOG.map((book) => {
          const isActive = activeTafsirBook === book.id;
          return (
            <motion.button
              key={book.id}
              type="button"
              layoutId={isActive ? undefined : book.layoutId}
              transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
              onClick={() => onSelectTafsirBook(isActive ? null : book.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                isActive
                  ? 'border-amber-300 bg-amber-400 text-stone-950 shadow-[0_0_16px_rgba(236,208,132,0.45)]'
                  : 'border-amber-200/20 bg-white/[0.06] text-amber-100 hover:border-amber-300/50 hover:bg-amber-400/15'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full border border-amber-200/60"
                style={{ backgroundColor: book.coverPrimary }}
              />
              <span>{book.shortLabelAr}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};
