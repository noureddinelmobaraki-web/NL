/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Standalone Classical Tafsir Book Reader (`viewMode === 'tafsir_book'`):
 * - Opens directly when the user clicks any of the 5 Tafsir books on the Library Shelf
 *   (`تفسير ابن كثير`, `التفسير الميسر`, `تفسير السعدي`, `تفسير الجلالين`, `تفسير الطبري`)
 * - Displays the book's gilded title & author banner, 114-Surah selector, Ayah range/search filter,
 *   and renders the entire chosen Surah's verses + full classical Tafsir paragraphs on warm
 *   archival parchment paper
 * - Provides 1-click "استمع للآية" audio button on each verse, 1-click "استمع للسورة كاملة",
 *   and a bottom dock with 1-click "فتح المصحف الشريف" and instant switching across all 5 Tafsirs.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Grid2x2,
  Library,
  Pause,
  Play,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import {
  getTafsirBookSpec,
  TAFSIR_BOOKS_CATALOG,
} from '../constants/quranBooksCatalog';
import {
  getSurahByNumber,
  normalizeArabicForSearch,
  QURAN_SURAH_META,
  toArabicIndicDigits,
} from '../constants/quranSurahMeta';
import { fetchSurahWithTafsir } from '../services/quranApiClient';
import type {
  QuranAyahItem,
  SurahTafsirVerseItem,
  TafsirBookId,
} from '../types/quran.types';

export interface TafsirBookStandaloneViewProps {
  bookId: TafsirBookId;
  surahNumber: number;
  fontScale: number;
  activeRecitingAyahKey: string | null;
  isAudioPlaying: boolean;
  onSelectBook: (bookId: TafsirBookId) => void;
  onSelectSurah: (surahNo: number) => void;
  onOpenSurahMatrix: () => void;
  onPlayAyah: (ayah: QuranAyahItem, queue: QuranAyahItem[]) => void;
  onOpenMushafAtPage: (pageNo: number) => void;
  onReturnToShelf: () => void;
  onLoadedSurahAyahs?: (ayahs: QuranAyahItem[]) => void;
}

export const TafsirBookStandaloneView: React.FC<TafsirBookStandaloneViewProps> = ({
  bookId,
  surahNumber,
  fontScale,
  activeRecitingAyahKey,
  isAudioPlaying,
  onSelectBook,
  onSelectSurah,
  onOpenSurahMatrix,
  onPlayAyah,
  onOpenMushafAtPage,
  onReturnToShelf,
  onLoadedSurahAyahs,
}) => {
  const bookSpec = getTafsirBookSpec(bookId);
  const surahMeta = getSurahByNumber(surahNumber);

  const [items, setItems] = useState<SurahTafsirVerseItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [fromAyah, setFromAyah] = useState<number>(1);
  const [toAyah, setToAyah] = useState<number>(surahMeta.ayahCount);

  useEffect(() => {
    setFromAyah(1);
    setToAyah(surahMeta.ayahCount);
    setFilterQuery('');
  }, [surahMeta.number, surahMeta.ayahCount]);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    void fetchSurahWithTafsir(bookId, surahNumber, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setItems(list);
          setIsLoading(false);
          onLoadedSurahAyahs?.(list.map((entry) => entry.ayah));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setError('تعذّر تحميل صفحات هذا السفر من التفسير حالياً. يرجى المحاولة مرة أخرى.');
        }
      });

    return () => controller.abort();
  }, [bookId, surahNumber, onLoadedSurahAyahs]);

  const allSurahAyahs = useMemo(() => items.map((i) => i.ayah), [items]);

  const filteredItems = useMemo(() => {
    const normQ = normalizeArabicForSearch(filterQuery);
    const minA = Math.max(1, Math.min(fromAyah, toAyah));
    const maxA = Math.max(minA, toAyah);

    return items.filter(({ ayah, tafsirText }) => {
      if (ayah.ayahInSurah < minA || ayah.ayahInSurah > maxA) {
        return false;
      }
      if (!normQ) return true;
      if (String(ayah.ayahInSurah) === filterQuery.trim()) return true;
      const normVerse = normalizeArabicForSearch(ayah.textUthmani);
      const normTafsir = normalizeArabicForSearch(tafsirText);
      return normVerse.includes(normQ) || normTafsir.includes(normQ);
    });
  }, [items, filterQuery, fromAyah, toAyah]);

  return (
    <div
      dir="rtl"
      className="relative z-10 mx-auto flex w-full max-w-[1160px] flex-col items-center px-3 pb-32 pt-3 sm:px-6"
    >
      {/* Gilded Classical Tafsir Book Header & Surah / Filter Controls */}
      <motion.div
        layoutId={bookSpec.layoutId}
        transition={{ type: 'spring', stiffness: 260, damping: 28, mass: 0.9 }}
        className="w-full overflow-hidden rounded-3xl border-2 border-amber-300/40 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
        style={{
          background: `linear-gradient(135deg, ${bookSpec.coverPrimary}f2 0%, ${bookSpec.coverSecondary}fa 100%)`,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/20 px-5 py-4">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300/50 bg-black/35 shadow-inner"
              style={{ color: bookSpec.accentGold }}
            >
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200/80">
                <span>۞</span>
                <span>سِفر التفسير الكامل المستقل</span>
              </div>
              <h1 className="nl-quran-title-ruqaa text-2xl font-bold text-amber-50 sm:text-3xl">
                {bookSpec.titleAr}
              </h1>
              <p className="text-xs text-amber-200/80">{bookSpec.authorAr}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allSurahAyahs.length > 0 ? (
              <button
                type="button"
                onClick={() => onPlayAyah(allSurahAyahs[0], allSurahAyahs)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-stone-950 shadow-md transition hover:brightness-110"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>استمع لسورة {surahMeta.arabicName} كاملة</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onOpenMushafAtPage(surahMeta.startPage)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200/35 bg-black/40 px-4 py-2 text-xs font-semibold text-amber-100 transition hover:bg-black/60"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-300" />
              <span>فتح المصحف الشريف (ص {toArabicIndicDigits(surahMeta.startPage)})</span>
            </button>
          </div>
        </div>

        {/* Surah Selector + Ayah Range + In-Book Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-black/35 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSurahMatrix}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/40 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/30"
            >
              <Grid2x2 className="h-3.5 w-3.5 text-amber-300" />
              <span>فهرس السور</span>
            </button>

            <select
              value={surahNumber}
              onChange={(e) => onSelectSurah(Number(e.target.value))}
              aria-label="اختيار السورة في كتاب التفسير"
              className="rounded-xl border border-amber-200/25 bg-[#140e08] px-3 py-1.5 text-xs font-bold text-amber-100 focus:border-amber-300 focus:outline-none"
            >
              {QURAN_SURAH_META.map((s) => (
                <option key={s.number} value={s.number}>
                  {toArabicIndicDigits(s.number)}. سورة {s.arabicName} ({toArabicIndicDigits(s.ayahCount)} آية)
                </option>
              ))}
            </select>

            {/* Ayah Range Filter */}
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-200/20 bg-black/40 px-2.5 py-1 text-xs text-amber-100">
              <span className="text-[11px] text-amber-200/75">من آية</span>
              <input
                type="number"
                min={1}
                max={surahMeta.ayahCount}
                value={fromAyah}
                onChange={(e) =>
                  setFromAyah(
                    Math.max(1, Math.min(surahMeta.ayahCount, Number(e.target.value) || 1)),
                  )
                }
                className="w-12 rounded-lg border border-amber-200/20 bg-black/60 px-1.5 py-0.5 text-center text-xs font-bold text-amber-50"
              />
              <span className="text-[11px] text-amber-200/75">إلى</span>
              <input
                type="number"
                min={fromAyah}
                max={surahMeta.ayahCount}
                value={toAyah}
                onChange={(e) =>
                  setToAyah(
                    Math.max(
                      fromAyah,
                      Math.min(surahMeta.ayahCount, Number(e.target.value) || surahMeta.ayahCount),
                    ),
                  )
                }
                className="w-12 rounded-lg border border-amber-200/20 bg-black/60 px-1.5 py-0.5 text-center text-xs font-bold text-amber-50"
              />
            </div>
          </div>

          {/* Search inside Surah Verses & Tafsir Commentary */}
          <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-amber-300/70" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder={`ابحث في تفسير سورة ${surahMeta.arabicName}...`}
              className="w-full rounded-xl border border-amber-200/25 bg-black/55 py-1.5 pl-7 pr-8 text-xs text-amber-50 placeholder:text-amber-100/45 focus:border-amber-300 focus:outline-none"
            />
            {filterQuery ? (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-amber-200/70 hover:text-amber-100"
                aria-label="مسح التصفية"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </motion.div>

      {/* Warm Archival Parchment Tafsir Book Body */}
      <div className="nl-mushaf-parchment nl-mushaf-parchment-grain relative mt-4 w-full rounded-3xl border-[5px] border-[#2c1a0b] p-5 shadow-[0_28px_65px_rgba(0,0,0,0.85)] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-2xl border-2 border-[#c99e3c]/60"
        />

        {/* Ornamental Surah Banner inside the Tafsir Book */}
        <div className="relative z-10 mb-6 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#c99e3c]/45 pb-4">
          <div>
            <span className="text-xs font-bold text-[#0f4733]">
              ۞ {surahMeta.revelationType === 'Meccan' ? 'سورة مكية' : 'سورة مدنية'} · عدد آياتها{' '}
              {toArabicIndicDigits(surahMeta.ayahCount)}
            </span>
            <h2 className="nl-quran-title-ruqaa mt-0.5 text-2xl font-bold text-[#0f4733] sm:text-3xl">
              تفسير سورة {surahMeta.arabicName}
            </h2>
          </div>

          <div className="rounded-full border border-[#c99e3c]/60 bg-[#f4e4bc] px-4 py-1 text-xs font-bold text-[#4a371c]">
            عرض {toArabicIndicDigits(filteredItems.length)} من{' '}
            {toArabicIndicDigits(surahMeta.ayahCount)} آية
          </div>
        </div>

        {isLoading ? (
          <div className="relative z-10 flex min-h-[360px] flex-col items-center justify-center gap-3 text-[#5b4830]">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#c99e3c] border-t-transparent" />
            <span className="text-sm font-semibold">
              جارٍ فتح {bookSpec.titleAr} — سورة {surahMeta.arabicName}...
            </span>
          </div>
        ) : error ? (
          <div className="relative z-10 rounded-2xl border border-rose-500/40 bg-rose-950/15 p-6 text-center text-sm font-semibold text-rose-900">
            {error}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="relative z-10 py-14 text-center text-sm font-semibold text-[#5b4830]">
            لا توجد آيات مطابقة لبحثك في هذا النطاق.
          </div>
        ) : (
          <div className="relative z-10 space-y-6">
            {filteredItems.map(({ ayah, tafsirText }) => {
              const ayahKey = `${ayah.surahNumber}:${ayah.ayahInSurah}`;
              const isRecitingThis = isAudioPlaying && activeRecitingAyahKey === ayahKey;

              return (
                <article
                  key={ayahKey}
                  className={`rounded-2xl border p-4 transition sm:p-6 ${
                    isRecitingThis
                      ? 'border-[#b58a2d] bg-[#f7e7be] shadow-[0_0_24px_rgba(201,158,60,0.35)]'
                      : 'border-[#c99e3c]/45 bg-[#fbf3df]/85'
                  }`}
                >
                  {/* Verse Header Bar */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#c99e3c]/35 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 items-center rounded-full bg-[#0f4733] px-3 text-xs font-bold text-amber-100">
                        الآية {toArabicIndicDigits(ayah.ayahInSurah)}
                      </span>
                      <span className="text-xs font-semibold text-[#6c4f13]">
                        صفحة {toArabicIndicDigits(ayah.page)} · الجزء {toArabicIndicDigits(ayah.juz)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayAyah(ayah, allSurahAyahs)}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-bold transition ${
                          isRecitingThis
                            ? 'bg-[#0f4733] text-amber-100'
                            : 'border border-[#0f4733]/35 bg-[#0f4733]/10 text-[#0f4733] hover:bg-[#0f4733] hover:text-amber-50'
                        }`}
                      >
                        {isRecitingThis ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>{isRecitingThis ? 'يُتلى الآن' : 'استمع للآية'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenMushafAtPage(ayah.page)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#b58a2d]/50 bg-[#f2e0b6] px-3 py-1 text-xs font-semibold text-[#4a371c] transition hover:bg-[#e5cd96]"
                        title="فتح موضع الآية في المصحف الشريف"
                      >
                        <BookOpen className="h-3 w-3" />
                        <span>في المصحف</span>
                      </button>
                    </div>
                  </div>

                  {/* Quranic Uthmani Verse */}
                  <p
                    className="nl-quran-uthmani mb-4 rounded-xl bg-[#f3e4c2]/80 px-4 py-3 text-right leading-[2.25] text-[#1a130c]"
                    style={{ fontSize: `${(1.38 * fontScale).toFixed(3)}rem` }}
                  >
                    {ayah.textUthmani}{' '}
                    <span className="nl-ayah-end-mark" aria-hidden="true">
                      {'\u06DD'}
                      {toArabicIndicDigits(ayah.ayahInSurah)}
                    </span>
                  </p>

                  {/* Classical Tafsir Paragraph */}
                  <div className="pr-1">
                    <div className="mb-1 text-xs font-bold text-[#0f4733]">
                      {bookSpec.titleAr}:
                    </div>
                    <p
                      className="nl-quran-naskh whitespace-pre-line text-justify leading-[2.05] text-[#281f14]"
                      style={{ fontSize: `${(1.18 * fontScale).toFixed(3)}rem` }}
                    >
                      {tafsirText}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Floating Dock inside Standalone Tafsir Reader */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center px-3 pb-3">
        <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full border border-amber-300/30 bg-[#0f0b07]/90 px-3 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.8)] backdrop-blur-xl">
          <button
            type="button"
            onClick={onReturnToShelf}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-amber-100 transition hover:border-amber-300/45 hover:bg-white/15"
          >
            <Library className="h-3.5 w-3.5 text-amber-300" />
            <span>المكتبة</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenMushafAtPage(surahMeta.startPage)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-300/50 bg-gradient-to-b from-amber-400 to-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 shadow-sm transition hover:brightness-110"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>فتح المصحف الشريف</span>
          </button>

          <div aria-hidden="true" className="h-5 w-px shrink-0 bg-amber-200/20" />

          {TAFSIR_BOOKS_CATALOG.map((book) => {
            const isActive = book.id === bookId;
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => onSelectBook(book.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'border-amber-300 bg-amber-400/25 text-amber-200 shadow-[0_0_14px_rgba(236,208,132,0.3)]'
                    : 'border-amber-200/20 bg-white/[0.06] text-amber-100 hover:border-amber-300/50 hover:bg-amber-400/15'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full border border-amber-200/60"
                  style={{ backgroundColor: book.coverPrimary }}
                />
                <span>{book.shortLabelAr}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
