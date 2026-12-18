/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Khatmah Progress, Juz & Hizb Coverage, Bookmarks, and Live Completion Calculator.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import {
  clampMushafPage,
  getHizbForPage,
  getJuzForPage,
  getSurahForPage,
  QURAN_HIZB_META,
  QURAN_JUZ_META,
  TOTAL_MUSHAF_PAGES,
} from '../constants/quranSurahMeta';
import {
  loadKhatmahState,
  saveKhatmahState,
  syncBookmarkToVault,
  syncKhatmahPinToVault,
} from '../services/quranProgressVault';
import type { KhatmahState, QuranAyahItem, QuranBookmark } from '../types/quran.types';

export function calculateKhatmahPercentage(pinnedPage: number): number {
  const clamped = clampMushafPage(pinnedPage);
  return Math.min(100, Math.max(0, Number(((clamped / TOTAL_MUSHAF_PAGES) * 100).toFixed(1))));
}

export function useQuranKhatmahProgress(activePage: number) {
  const auth = useAuthSessionOptional();
  const [state, setState] = useState<KhatmahState>(() => loadKhatmahState());

  // Track last visited page softly
  useEffect(() => {
    const clamped = clampMushafPage(activePage);
    setState((prev) => {
      if (prev.lastVisitedPage === clamped && prev.visitedPages.includes(clamped)) {
        return prev;
      }
      const nextVisited = prev.visitedPages.includes(clamped)
        ? prev.visitedPages
        : [...prev.visitedPages, clamped];
      const next: KhatmahState = {
        ...prev,
        lastVisitedPage: clamped,
        visitedPages: nextVisited,
      };
      saveKhatmahState(next);
      return next;
    });
  }, [activePage]);

  const completionPct = useMemo(
    () => calculateKhatmahPercentage(state.pinnedPage),
    [state.pinnedPage],
  );

  const visitedPct = useMemo(
    () => Math.min(100, Number(((state.visitedPages.length / TOTAL_MUSHAF_PAGES) * 100).toFixed(1))),
    [state.visitedPages.length],
  );

  const currentJuz = useMemo(() => getJuzForPage(state.pinnedPage), [state.pinnedPage]);
  const currentHizb = useMemo(() => getHizbForPage(state.pinnedPage), [state.pinnedPage]);

  const pinReadingSpot = useCallback(
    (pageNo: number, surahNumber?: number, ayahNumber = 1) => {
      const clamped = clampMushafPage(pageNo);
      const surah = surahNumber ?? getSurahForPage(clamped).number;
      const pct = calculateKhatmahPercentage(clamped);

      setState((prev) => {
        const nextVisited = prev.visitedPages.includes(clamped)
          ? prev.visitedPages
          : [...prev.visitedPages, clamped];
        const next: KhatmahState = {
          ...prev,
          pinnedPage: clamped,
          pinnedSurah: surah,
          pinnedAyah: Math.max(1, ayahNumber),
          pinnedAt: Date.now(),
          lastVisitedPage: clamped,
          visitedPages: nextVisited,
        };
        saveKhatmahState(next);
        return next;
      });

      syncKhatmahPinToVault({
        user: auth?.user,
        page: clamped,
        surahNumber: surah,
        ayahNumber: Math.max(1, ayahNumber),
        completionPct: pct,
      });
    },
    [auth?.user],
  );

  const toggleBookmark = useCallback(
    (ayah: QuranAyahItem) => {
      const id = `${ayah.surahNumber}:${ayah.ayahInSurah}`;
      let addedBookmark: QuranBookmark | null = null;

      setState((prev) => {
        const exists = prev.bookmarks.some((b) => b.id === id);
        if (exists) {
          const next = {
            ...prev,
            bookmarks: prev.bookmarks.filter((b) => b.id !== id),
          };
          saveKhatmahState(next);
          return next;
        }
        const bookmark: QuranBookmark = {
          id,
          surahNumber: ayah.surahNumber,
          ayahNumber: ayah.ayahInSurah,
          surahArabicName: ayah.surahArabicName,
          page: ayah.page,
          snippet: ayah.textUthmani.slice(0, 90),
          createdAt: Date.now(),
        };
        addedBookmark = bookmark;
        const next = {
          ...prev,
          bookmarks: [bookmark, ...prev.bookmarks].slice(0, 60),
        };
        saveKhatmahState(next);
        return next;
      });

      if (addedBookmark) {
        syncBookmarkToVault({ user: auth?.user, bookmark: addedBookmark });
      }
    },
    [auth?.user],
  );

  const removeBookmark = useCallback((id: string) => {
    setState((prev) => {
      const next = {
        ...prev,
        bookmarks: prev.bookmarks.filter((b) => b.id !== id),
      };
      saveKhatmahState(next);
      return next;
    });
  }, []);

  const juzStatuses = useMemo(
    () =>
      QURAN_JUZ_META.map((juz) => ({
        ...juz,
        completed: state.pinnedPage >= juz.endPage,
        active: state.pinnedPage >= juz.startPage && state.pinnedPage <= juz.endPage,
      })),
    [state.pinnedPage],
  );

  const hizbStatuses = useMemo(
    () =>
      QURAN_HIZB_META.map((hizb) => ({
        ...hizb,
        completed: state.pinnedPage >= hizb.endPage,
        active: state.pinnedPage >= hizb.startPage && state.pinnedPage <= hizb.endPage,
      })),
    [state.pinnedPage],
  );

  return {
    khatmahState: state,
    completionPct,
    visitedPct,
    currentJuz,
    currentHizb,
    juzStatuses,
    hizbStatuses,
    pinReadingSpot,
    toggleBookmark,
    removeBookmark,
  };
}
