/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Mushaf Reading State Hook:
 * - Paired two-page Madani spread `[rightPage, leftPage]` on desktop (>= 768px)
 * - Single vertical parchment page on mobile (< 768px)
 * - Tajweed mode toggle, font scale controls, 90+ language switcher, reciter list, & global search
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clampMushafPage,
  getSpreadForPage,
  getSurahByNumber,
  TOTAL_MUSHAF_PAGES,
} from '../constants/quranSurahMeta';
import {
  DEFAULT_RECITER_ID,
  fetchAllAvailableReciters,
  fetchAllQuranLanguages,
  fetchMushafPage,
  getDefaultReciters,
  searchQuranVerses,
} from '../services/quranApiClient';
import type {
  MushafPageData,
  QuranAyahItem,
  QuranLanguageEdition,
  QuranSearchHit,
  ReciterOption,
} from '../types/quran.types';

const PREFS_KEY = 'nl:quran:prefs:v1';
const MAX_PAGE_RAM_CACHE = 14;

function makePageCacheKey(pageNo: number, tajweed: boolean, translationKey?: string): string {
  return `${pageNo}:${tajweed ? 'tj' : 'plain'}:${translationKey || 'ar'}`;
}

function putPageInRamCache(
  cache: Map<string, MushafPageData>,
  key: string,
  data: MushafPageData,
  anchorPage: number,
) {
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, data);

  while (cache.size > MAX_PAGE_RAM_CACHE) {
    let farthestKey: string | null = null;
    let farthestDist = -1;
    for (const [k, cachedPage] of cache.entries()) {
      if (k === key) continue;
      const dist = Math.abs(cachedPage.pageNumber - anchorPage);
      if (dist > farthestDist) {
        farthestDist = dist;
        farthestKey = k;
      }
    }
    if (!farthestKey) break;
    cache.delete(farthestKey);
  }
}

interface SavedPrefs {
  tajweed: boolean;
  fontScale: number;
  reciterId: string;
  languageEdition: string;
}

function loadPrefs(): SavedPrefs {
  try {
    if (typeof localStorage === 'undefined') {
      return {
        tajweed: false,
        fontScale: 1,
        reciterId: DEFAULT_RECITER_ID,
        languageEdition: 'arabic-uthmani',
      };
    }
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return {
        tajweed: false,
        fontScale: 1,
        reciterId: DEFAULT_RECITER_ID,
        languageEdition: 'arabic-uthmani',
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
    return {
      tajweed: Boolean(parsed.tajweed),
      fontScale:
        typeof parsed.fontScale === 'number'
          ? Math.max(0.8, Math.min(1.45, parsed.fontScale))
          : 1,
      reciterId: parsed.reciterId || DEFAULT_RECITER_ID,
      languageEdition: parsed.languageEdition || 'arabic-uthmani',
    };
  } catch {
    return {
      tajweed: false,
      fontScale: 1,
      reciterId: DEFAULT_RECITER_ID,
      languageEdition: 'arabic-uthmani',
    };
  }
}

export function useQuranMushafState(initialPage = 1) {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [currentPage, setCurrentPage] = useState<number>(() => clampMushafPage(initialPage));
  const [tajweed, setTajweed] = useState<boolean>(initialPrefs.tajweed);
  const [fontScale, setFontScale] = useState<number>(initialPrefs.fontScale);
  const [selectedReciterId, setSelectedReciterId] = useState<string>(initialPrefs.reciterId);
  const [languageEdition, setLanguageEdition] = useState<string>(initialPrefs.languageEdition);

  const [rightPageData, setRightPageData] = useState<MushafPageData | null>(null);
  const [leftPageData, setLeftPageData] = useState<MushafPageData | null>(null);
  const [isLoadingPages, setIsLoadingPages] = useState<boolean>(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const pageRamCacheRef = useRef<Map<string, MushafPageData>>(new Map());

  const [reciters, setReciters] = useState<ReciterOption[]>(() => getDefaultReciters());
  const [languages, setLanguages] = useState<QuranLanguageEdition[]>([
    {
      editionKey: 'arabic-uthmani',
      languageCode: 'ar',
      languageName: 'العربية (الرسم العثماني)',
      authorName: 'مصحف المدينة المنورة',
      direction: 'rtl',
    },
  ]);

  const [selectedAyah, setSelectedAyah] = useState<QuranAyahItem | null>(null);
  const [highlightedAyahKey, setHighlightedAyahKey] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<QuranSearchHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const spread = useMemo(() => getSpreadForPage(currentPage), [currentPage]);

  // Persist user reading preferences
  useEffect(() => {
    try {
      if (typeof localStorage === 'undefined') return;
      const prefs: SavedPrefs = {
        tajweed,
        fontScale,
        reciterId: selectedReciterId,
        languageEdition,
      };
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore quota
    }
  }, [tajweed, fontScale, selectedReciterId, languageEdition]);

  // Load reciters & 90+ languages once
  useEffect(() => {
    const controller = new AbortController();
    void fetchAllAvailableReciters(controller.signal).then((list) => {
      if (!controller.signal.aborted && list.length > 0) setReciters(list);
    });
    void fetchAllQuranLanguages(controller.signal).then((list) => {
      if (!controller.signal.aborted && list.length > 0) setLanguages(list);
    });
    return () => controller.abort();
  }, []);

  // Load active dual-page spread with synchronous 0ms RAM cache lookup + sliding-window background prefetch
  useEffect(() => {
    const controller = new AbortController();
    const translationKey =
      languageEdition && languageEdition !== 'arabic-uthmani' ? languageEdition : undefined;

    const cache = pageRamCacheRef.current;
    const rightKey = makePageCacheKey(spread.rightPage, tajweed, translationKey);
    const hasLeft = spread.leftPage !== spread.rightPage;
    const leftKey = hasLeft
      ? makePageCacheKey(spread.leftPage, tajweed, translationKey)
      : null;

    const cachedRight = cache.get(rightKey) ?? null;
    const cachedLeft = leftKey ? (cache.get(leftKey) ?? null) : null;
    const fullyCached = Boolean(cachedRight) && (!hasLeft || Boolean(cachedLeft));

    setPageError(null);

    if (fullyCached) {
      // Instant 0ms synchronous turn with zero spinner flicker
      setRightPageData(cachedRight);
      setLeftPageData(hasLeft ? cachedLeft : null);
      setIsLoadingPages(false);
    } else {
      if (cachedRight) setRightPageData(cachedRight);
      if (hasLeft && cachedLeft) setLeftPageData(cachedLeft);
      setIsLoadingPages(true);
    }

    const prefetchSlidingWindow = (anchorPage: number) => {
      const offsets = [1, 2, 3, -1, -2];
      const targets = Array.from(
        new Set(
          offsets
            .map((offset) => clampMushafPage(anchorPage + offset))
            .filter(
              (pageNo) =>
                pageNo >= 1 &&
                pageNo <= TOTAL_MUSHAF_PAGES &&
                pageNo !== spread.rightPage &&
                pageNo !== spread.leftPage,
            ),
        ),
      );

      if (targets.length === 0) return;

      void Promise.allSettled(
        targets.map(async (pageNo) => {
          const targetKey = makePageCacheKey(pageNo, tajweed, translationKey);
          if (cache.has(targetKey) || controller.signal.aborted) return;
          const data = await fetchMushafPage(pageNo, {
            tajweed,
            translationEdition: translationKey,
            signal: controller.signal,
          });
          if (!controller.signal.aborted) {
            putPageInRamCache(cache, targetKey, data, anchorPage);
          }
        }),
      );
    };

    const loadSpread = async () => {
      try {
        if (!fullyCached) {
          const rightPromise = cachedRight
            ? Promise.resolve(cachedRight)
            : fetchMushafPage(spread.rightPage, {
                tajweed,
                translationEdition: translationKey,
                signal: controller.signal,
              });
          const leftPromise = hasLeft
            ? cachedLeft
              ? Promise.resolve(cachedLeft)
              : fetchMushafPage(spread.leftPage, {
                  tajweed,
                  translationEdition: translationKey,
                  signal: controller.signal,
                })
            : Promise.resolve(null);

          const [rightRes, leftRes] = await Promise.all([rightPromise, leftPromise]);
          if (controller.signal.aborted) return;

          putPageInRamCache(cache, rightKey, rightRes, currentPage);
          if (leftRes && leftKey) {
            putPageInRamCache(cache, leftKey, leftRes, currentPage);
          }

          setRightPageData(rightRes);
          setLeftPageData(leftRes);
          setIsLoadingPages(false);
        }

        prefetchSlidingWindow(currentPage);
      } catch {
        if (controller.signal.aborted) return;
        setIsLoadingPages(false);
        setPageError('تعذّر الاتصال بخدمة عرض صفحات المصحف. تأكد من الاتصال ثم أعد المحاولة.');
      }
    };

    void loadSpread();
    return () => controller.abort();
  }, [currentPage, spread.rightPage, spread.leftPage, tajweed, languageEdition]);

  // Global search debounced runner
  const searchAbortRef = useRef<AbortController | null>(null);
  const runSearch = useCallback(async (q: string) => {
    setSearchQuery(q);
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }
    const clean = q.trim();
    if (!clean) {
      setSearchHits([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearching(true);

    try {
      const results = await searchQuranVerses(clean, controller.signal);
      if (!controller.signal.aborted) {
        setSearchHits(results);
        setIsSearching(false);
      }
    } catch {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  }, []);

  const goToPage = useCallback((pageNo: number, highlightSurahAyah?: { surah: number; ayah: number }) => {
    const clamped = clampMushafPage(pageNo);
    setCurrentPage(clamped);
    if (highlightSurahAyah) {
      setHighlightedAyahKey(`${highlightSurahAyah.surah}:${highlightSurahAyah.ayah}`);
    } else {
      setHighlightedAyahKey(null);
    }
  }, []);

  const goToSurah = useCallback(
    (surahNumber: number) => {
      const meta = getSurahByNumber(surahNumber);
      goToPage(meta.startPage, { surah: meta.number, ayah: 1 });
    },
    [goToPage],
  );

  const nextSpread = useCallback(() => {
    setCurrentPage((prev) => {
      const { rightPage } = getSpreadForPage(prev);
      return clampMushafPage(rightPage + 2);
    });
  }, []);

  const prevSpread = useCallback(() => {
    setCurrentPage((prev) => {
      const { rightPage } = getSpreadForPage(prev);
      return clampMushafPage(rightPage - 2);
    });
  }, []);

  const nextMobilePage = useCallback(() => {
    setCurrentPage((prev) => clampMushafPage(prev + 1));
  }, []);

  const prevMobilePage = useCallback(() => {
    setCurrentPage((prev) => clampMushafPage(prev - 1));
  }, []);

  const increaseFont = useCallback(() => {
    setFontScale((s) => Math.min(1.45, Number((s + 0.08).toFixed(2))));
  }, []);

  const decreaseFont = useCallback(() => {
    setFontScale((s) => Math.max(0.8, Number((s - 0.08).toFixed(2))));
  }, []);

  // Active page data for mobile single-page view
  const activeSinglePageData = useMemo(() => {
    if (currentPage === spread.leftPage && leftPageData) return leftPageData;
    return rightPageData;
  }, [currentPage, spread.leftPage, leftPageData, rightPageData]);

  // Combined ordered ayah list for the visible spread
  const spreadAyahsQueue = useMemo(() => {
    const rightAyahs = rightPageData?.ayahs ?? [];
    const leftAyahs = leftPageData?.ayahs ?? [];
    return [...rightAyahs, ...leftAyahs];
  }, [rightPageData, leftPageData]);

  return {
    currentPage,
    spread,
    rightPageData,
    leftPageData,
    activeSinglePageData,
    spreadAyahsQueue,
    isLoadingPages,
    pageError,
    tajweed,
    setTajweed,
    fontScale,
    increaseFont,
    decreaseFont,
    reciters,
    selectedReciterId,
    setSelectedReciterId,
    languages,
    languageEdition,
    setLanguageEdition,
    selectedAyah,
    setSelectedAyah,
    highlightedAyahKey,
    setHighlightedAyahKey,
    searchQuery,
    searchHits,
    isSearching,
    runSearch,
    goToPage,
    goToSurah,
    nextSpread,
    prevSpread,
    nextMobilePage,
    prevMobilePage,
  };
}
