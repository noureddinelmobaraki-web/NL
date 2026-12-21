/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pro Clean Edge-to-Edge Fullscreen Manga & Webtoon Reader:
 * - Rendered via React Portal into document.body (`fixed inset-0 z-[10600] w-screen h-[100dvh]`)
 *   with body scroll lock so no parent layout, sticky header, or notch wrapper can clip pages.
 * - Defaults to `fit-height` full-page view in single-page modes (RTL/LTR) so 100% of every
 *   page fits cleanly top-to-bottom on desktop and mobile with zero cutoff or scrolling.
 * - Floating translucent Left/Right arrows, 3-zone canvas tap, keyboard shortcuts, mobile swipe,
 *   Webtoon IntersectionObserver tracking, auto-hiding zero-layout-shift glass HUD,
 *   per-page load/retry fallback, and smart rolling next-pages preloader.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  RotateCw,
  SlidersHorizontal,
  Wifi,
  X,
} from 'lucide-react';
import {
  fetchChapterPages,
  resolveSafeMangaImageFallback,
} from '../services/mangaCatalogService';
import {
  markChapterAsRead,
  saveMangaReadingProgress,
  toggleMangaPageBookmark,
  updateMangaReaderSettings,
  useMangaProgressStore,
  type MangaVaultUser,
} from '../services/mangaProgressAndArchiveService';
import type {
  MangaChapter,
  MangaReaderSettings,
  MangaWork,
} from '../types/manga.types';

export interface MangaFullscreenReaderProps {
  work: MangaWork;
  initialChapter: MangaChapter;
  chapters: MangaChapter[];
  initialPageIndex?: number;
  user?: MangaVaultUser | null;
  onClose: () => void;
}

type ReaderFitMode = 'fit-height' | 'fit-width';

export const MangaFullscreenReader: React.FC<MangaFullscreenReaderProps> = ({
  work,
  initialChapter,
  chapters,
  initialPageIndex = 0,
  user,
  onClose,
}) => {
  const { bookmarks, readerSettings } = useMangaProgressStore();

  const [activeChapter, setActiveChapter] = useState<MangaChapter>(initialChapter);
  const [pages, setPages] = useState<string[]>([]);
  const [loadingPages, setLoadingPages] = useState(true);
  const [pagesError, setPagesError] = useState('');
  const [pageIndex, setPageIndex] = useState(Math.max(0, initialPageIndex));
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Default single-page fitMode to 'fit-height' so 100% of every page is visible with zero cutoff
  const [fitMode, setFitMode] = useState<ReaderFitMode>('fit-height');
  const lastSinglePageDirRef = useRef<'rtl' | 'ltr'>(
    readerSettings.mode === 'ltr' ? 'ltr' : 'rtl',
  );

  // Per-page proxy fallback, load state, and manual retry state
  const [proxiedUrls, setProxiedUrls] = useState<Record<number, string>>({});
  const [loadedSrcs, setLoadedSrcs] = useState<Record<string, boolean>>({});
  const [failedPages, setFailedPages] = useState<Record<number, boolean>>({});
  const [retryCounts, setRetryCounts] = useState<Record<number, number>>({});
  const [chapterReloadNonce, setChapterReloadNonce] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const webtoonPanelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const preloadedSetRef = useRef<Set<string>>(new Set());
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Local GPU pinch-to-zoom state (never writes readerSettings.zoom per frame)
  const [pinchScale, setPinchScale] = useState(1);
  const [pinchPan, setPinchPan] = useState({ x: 0, y: 0 });
  const pinchScaleRef = useRef(1);
  const pinchPanRef = useRef({ x: 0, y: 0 });
  const suppressTapUntilRef = useRef(0);
  const pinchStateRef = useRef<{
    mode: 'pinch' | 'pan' | null;
    startDist: number;
    startScale: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  }>({
    mode: null,
    startDist: 0,
    startScale: 1,
    startMidX: 0,
    startMidY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const effectiveMode = readerSettings.mode;
  const zoom = readerSettings.zoom || 100;
  const brightness = readerSettings.brightness || 100;

  useEffect(() => {
    if (effectiveMode === 'rtl' || effectiveMode === 'ltr') {
      lastSinglePageDirRef.current = effectiveMode;
    }
  }, [effectiveMode]);

  // Lock body scroll while reader is mounted and restore cleanly on unmount
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Order same-language chapters cleanly for Prev/Next chapter stepping
  const siblingChapters = useMemo(() => {
    const sameLang = chapters.filter((c) => c.language === activeChapter.language);
    return sameLang.length > 0 ? sameLang : chapters;
  }, [chapters, activeChapter.language]);

  const currentChapterIdx = useMemo(
    () => siblingChapters.findIndex((c) => c.id === activeChapter.id),
    [siblingChapters, activeChapter.id],
  );
  const prevChapter = currentChapterIdx > 0 ? siblingChapters[currentChapterIdx - 1] : null;
  const nextChapter =
    currentChapterIdx >= 0 && currentChapterIdx < siblingChapters.length - 1
      ? siblingChapters[currentChapterIdx + 1]
      : null;

  // Fetch chapter pages whenever chapter, dataSaver, or manual retry changes
  useEffect(() => {
    const ctrl = new AbortController();
    setLoadingPages(true);
    setPagesError('');
    setProxiedUrls({});
    setFailedPages({});
    setRetryCounts({});
    preloadedSetRef.current.clear();
    webtoonPanelRefs.current = [];

    fetchChapterPages(activeChapter.id, readerSettings.dataSaver, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        if (!res || res.urls.length === 0) {
          setPages([]);
          setPagesError('تعذر تحميل صفحات هذا الفصل حالياً. جرّب فصلًا أو لغة أخرى.');
        } else {
          setPages(res.urls);
          setPageIndex((prev) => Math.min(Math.max(0, prev), res.urls.length - 1));
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setPages([]);
          setPagesError('حدث خطأ أثناء الاتصال بخادم الصور.');
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) {
          setLoadingPages(false);
        }
      });

    return () => ctrl.abort();
  }, [activeChapter.id, readerSettings.dataSaver, chapterReloadNonce]);

  // Smart Rolling Preloader: strictly preloads next 2 pages (or 3 if chosen) ahead of current page
  useEffect(() => {
    if (pages.length === 0) return;
    const ahead = readerSettings.preloadAhead || 2;
    for (let offset = 1; offset <= ahead; offset += 1) {
      const targetIdx = pageIndex + offset;
      if (targetIdx >= pages.length) break;
      const targetUrl = proxiedUrls[targetIdx] || pages[targetIdx];
      if (!targetUrl || preloadedSetRef.current.has(targetUrl)) continue;
      preloadedSetRef.current.add(targetUrl);

      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      img.onload = () => {
        setLoadedSrcs((prev) => (prev[targetUrl] ? prev : { ...prev, [targetUrl]: true }));
      };
      img.onerror = () => {
        const fallback = resolveSafeMangaImageFallback(targetUrl);
        if (fallback && fallback !== targetUrl && !preloadedSetRef.current.has(fallback)) {
          preloadedSetRef.current.add(fallback);
          setProxiedUrls((prev) => ({ ...prev, [targetIdx]: fallback }));
        }
      };
      img.src = targetUrl;
    }
  }, [pageIndex, pages, proxiedUrls, readerSettings.preloadAhead]);

  // Persist reading progress cleanly
  useEffect(() => {
    if (pages.length === 0) return;
    saveMangaReadingProgress(
      {
        mangaId: work.mangadexId,
        chapterId: activeChapter.id,
        chapterNumber: activeChapter.chapter,
        pageIndex,
        totalPages: pages.length,
        updatedAt: Date.now(),
        title: work.arabicTitle || work.title,
        coverUrl: work.coverUrl,
        language: activeChapter.language,
      },
      user,
    );
  }, [
    work.mangadexId,
    work.arabicTitle,
    work.title,
    work.coverUrl,
    activeChapter.id,
    activeChapter.chapter,
    activeChapter.language,
    pageIndex,
    pages.length,
    user,
  ]);

  const selectChapter = useCallback(
    (chap: MangaChapter, startAtPage = 0) => {
      markChapterAsRead(work.mangadexId, activeChapter.id);
      setActiveChapter(chap);
      setPageIndex(startAtPage);
      setSettingsOpen(false);
      if (viewportRef.current) {
        viewportRef.current.scrollTop = 0;
        viewportRef.current.scrollLeft = 0;
      }
    },
    [work.mangadexId, activeChapter.id],
  );

  const goNextPage = useCallback(() => {
    if (pages.length === 0) return;
    if (pageIndex < pages.length - 1) {
      const next = pageIndex + 1;
      setPageIndex(next);
      if (effectiveMode === 'webtoon') {
        webtoonPanelRefs.current[next]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (viewportRef.current) {
        viewportRef.current.scrollTop = 0;
        viewportRef.current.scrollLeft = 0;
      }
    } else if (nextChapter) {
      selectChapter(nextChapter, 0);
    }
  }, [pages.length, pageIndex, effectiveMode, nextChapter, selectChapter]);

  const goPrevPage = useCallback(() => {
    if (pages.length === 0) return;
    if (pageIndex > 0) {
      const prev = pageIndex - 1;
      setPageIndex(prev);
      if (effectiveMode === 'webtoon') {
        webtoonPanelRefs.current[prev]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (viewportRef.current) {
        viewportRef.current.scrollTop = 0;
        viewportRef.current.scrollLeft = 0;
      }
    } else if (prevChapter) {
      selectChapter(prevChapter, 0);
    }
  }, [pages.length, pageIndex, effectiveMode, prevChapter, selectChapter]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (rootRef.current || document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore unsupported fullscreen errors
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const updateSettings = useCallback((patch: Partial<MangaReaderSettings>) => {
    if (patch.fitMode === 'height') setFitMode('fit-height');
    else if (patch.fitMode === 'width' || patch.fitMode === 'original') setFitMode('fit-width');
    updateMangaReaderSettings(patch);
  }, []);

  const applyFitMode = useCallback((nextFit: ReaderFitMode, resetZoom = false) => {
    setFitMode(nextFit);
    const patch: Partial<MangaReaderSettings> = {
      fitMode: nextFit === 'fit-height' ? 'height' : 'width',
    };
    if (resetZoom) patch.zoom = 100;
    updateMangaReaderSettings(patch);
  }, []);

  // Keyboard shortcuts: Arrows (RTL/LTR), Space, F, Escape, +/- zoom
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (settingsOpen) {
          setSettingsOpen(false);
        } else {
          onClose();
        }
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        updateMangaReaderSettings({ zoom: Math.min(200, zoom + 10) });
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        updateMangaReaderSettings({ zoom: Math.max(75, zoom - 10) });
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        if (effectiveMode === 'webtoon' && viewportRef.current) {
          viewportRef.current.scrollBy({
            top: Math.round(viewportRef.current.clientHeight * 0.8),
            behavior: 'smooth',
          });
        } else {
          goNextPage();
        }
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (effectiveMode === 'rtl') {
          goNextPage();
        } else {
          goPrevPage();
        }
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (effectiveMode === 'rtl') {
          goPrevPage();
        } else {
          goNextPage();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveMode, goNextPage, goPrevPage, onClose, settingsOpen, toggleFullscreen, zoom]);

  // Webtoon IntersectionObserver updating pageIndex as user scrolls
  useEffect(() => {
    if (effectiveMode !== 'webtoon' || pages.length === 0) return;
    const rootEl = viewportRef.current;
    if (!rootEl || typeof IntersectionObserver === 'undefined') return;

    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idxAttr = (entry.target as HTMLElement).dataset.pageIdx;
          const idx = idxAttr !== undefined ? Number(idxAttr) : -1;
          if (idx >= 0) {
            if (entry.isIntersecting) {
              ratios.set(idx, entry.intersectionRatio);
            } else {
              ratios.delete(idx);
            }
          }
        }
        if (ratios.size === 0) return;
        let bestIdx = -1;
        let bestRatio = -1;
        ratios.forEach((ratio, idx) => {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0) {
          setPageIndex(bestIdx);
        }
      },
      {
        root: rootEl,
        rootMargin: '-12% 0px -38% 0px',
        threshold: [0.05, 0.25, 0.5, 0.75, 1],
      },
    );

    webtoonPanelRefs.current.forEach((panel) => {
      if (panel) observer.observe(panel);
    });

    return () => observer.disconnect();
  }, [effectiveMode, pages.length, activeChapter.id]);

  // Reset local pinch zoom when changing page, chapter, or mode
  useEffect(() => {
    pinchScaleRef.current = 1;
    pinchPanRef.current = { x: 0, y: 0 };
    pinchStateRef.current.mode = null;
    setPinchScale(1);
    setPinchPan({ x: 0, y: 0 });
  }, [pageIndex, activeChapter.id, effectiveMode]);

  // Native non-passive pinch-to-zoom & zoomed pan (prevents default ONLY on 2-finger pinch or zoomed pan)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const clampPan = (x: number, y: number, scale: number) => {
      const rect = el.getBoundingClientRect();
      const maxX = Math.max(0, ((scale - 1) * rect.width) / 2);
      const maxY = Math.max(0, ((scale - 1) * rect.height) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const [t0, t1] = [e.touches[0], e.touches[1]];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        pinchStateRef.current = {
          mode: 'pinch',
          startDist: Math.max(1, dist),
          startScale: pinchScaleRef.current,
          startMidX: (t0.clientX + t1.clientX) / 2,
          startMidY: (t0.clientY + t1.clientY) / 2,
          startPanX: pinchPanRef.current.x,
          startPanY: pinchPanRef.current.y,
        };
        touchStartRef.current = null;
      } else if (e.touches.length === 1 && pinchScaleRef.current > 1.02) {
        const t = e.touches[0];
        pinchStateRef.current = {
          mode: 'pan',
          startDist: 0,
          startScale: pinchScaleRef.current,
          startMidX: t.clientX,
          startMidY: t.clientY,
          startPanX: pinchPanRef.current.x,
          startPanY: pinchPanRef.current.y,
        };
        touchStartRef.current = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const st = pinchStateRef.current;
      if (e.touches.length === 2 && st.mode === 'pinch') {
        e.preventDefault();
        const [t0, t1] = [e.touches[0], e.touches[1]];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        const nextScale = Math.min(3, Math.max(1, st.startScale * (dist / st.startDist)));
        const nextPan = clampPan(
          st.startPanX + (midX - st.startMidX),
          st.startPanY + (midY - st.startMidY),
          nextScale,
        );
        pinchScaleRef.current = nextScale;
        pinchPanRef.current = nextPan;
        setPinchScale(nextScale);
        setPinchPan(nextPan);
      } else if (e.touches.length === 1 && st.mode === 'pan' && pinchScaleRef.current > 1.02) {
        e.preventDefault();
        const t = e.touches[0];
        const nextPan = clampPan(
          st.startPanX + (t.clientX - st.startMidX),
          st.startPanY + (t.clientY - st.startMidY),
          pinchScaleRef.current,
        );
        pinchPanRef.current = nextPan;
        setPinchPan(nextPan);
      }
    };

    const onTouchEndOrCancel = (e: TouchEvent) => {
      const st = pinchStateRef.current;
      if (!st.mode) return;
      if (e.touches.length === 0) {
        suppressTapUntilRef.current = Date.now() + 250;
        st.mode = null;
        if (pinchScaleRef.current < 1.04) {
          pinchScaleRef.current = 1;
          pinchPanRef.current = { x: 0, y: 0 };
          setPinchScale(1);
          setPinchPan({ x: 0, y: 0 });
        }
      } else if (e.touches.length === 1 && st.mode === 'pinch') {
        suppressTapUntilRef.current = Date.now() + 250;
        if (pinchScaleRef.current > 1.02) {
          const t = e.touches[0];
          pinchStateRef.current = {
            mode: 'pan',
            startDist: 0,
            startScale: pinchScaleRef.current,
            startMidX: t.clientX,
            startMidY: t.clientY,
            startPanX: pinchPanRef.current.x,
            startPanY: pinchPanRef.current.y,
          };
        } else {
          st.mode = null;
        }
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEndOrCancel, { passive: true });
    el.addEventListener('touchcancel', onTouchEndOrCancel, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEndOrCancel);
      el.removeEventListener('touchcancel', onTouchEndOrCancel);
    };
  }, []);

  // 3-zone tap / click on canvas (single-page modes) & HUD toggle (webtoon)
  const handleViewportTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() < suppressTapUntilRef.current) return;
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    if (pinchScaleRef.current > 1.02) {
      setHudVisible((v) => !v);
      return;
    }
    if (effectiveMode === 'webtoon') {
      setHudVisible((v) => !v);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (relX < 0.28) {
      if (effectiveMode === 'rtl') goNextPage();
      else goPrevPage();
    } else if (relX > 0.72) {
      if (effectiveMode === 'rtl') goPrevPage();
      else goNextPage();
    } else {
      setHudVisible((v) => !v);
    }
  };

  // Horizontal touch swipe (> 48px deltaX with |deltaX| > |deltaY| * 1.3)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      e.touches.length !== 1 ||
      effectiveMode === 'webtoon' ||
      zoom > 100 ||
      pinchScaleRef.current > 1.02
    ) {
      return;
    }
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      !touchStartRef.current ||
      e.changedTouches.length !== 1 ||
      effectiveMode === 'webtoon' ||
      pinchScaleRef.current > 1.02
    ) {
      touchStartRef.current = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) <= 48 || Math.abs(dx) <= Math.abs(dy) * 1.3) return;
    if (dx < 0) {
      if (effectiveMode === 'rtl') goPrevPage();
      else goNextPage();
    } else {
      if (effectiveMode === 'rtl') goNextPage();
      else goPrevPage();
    }
  };

  const getPageSrc = useCallback(
    (idx: number): string => {
      const base = proxiedUrls[idx] || pages[idx] || '';
      const retry = retryCounts[idx] || 0;
      if (!base || retry === 0) return base;
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}_nl_retry=${retry}`;
    },
    [proxiedUrls, pages, retryCounts],
  );

  const handleImgLoad = useCallback((src: string, idx: number) => {
    setLoadedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
    setFailedPages((prev) => {
      if (!prev[idx]) return prev;
      const next = { ...prev };
      delete next[idx];
      return next;
    });
  }, []);

  const handleImgError = useCallback(
    (idx: number, rawUrl: string) => {
      if (!proxiedUrls[idx]) {
        const fallback = resolveSafeMangaImageFallback(rawUrl);
        if (fallback && fallback !== rawUrl) {
          setProxiedUrls((prev) => ({ ...prev, [idx]: fallback }));
          return;
        }
      }
      setFailedPages((prev) => ({ ...prev, [idx]: true }));
    },
    [proxiedUrls],
  );

  const retrySinglePage = useCallback(
    (idx: number, rawUrl: string) => {
      setFailedPages((prev) => {
        const next = { ...prev };
        delete next[idx];
        return next;
      });
      if (!proxiedUrls[idx]) {
        const fallback = resolveSafeMangaImageFallback(rawUrl);
        if (fallback && fallback !== rawUrl) {
          setProxiedUrls((prev) => ({ ...prev, [idx]: fallback }));
        }
      }
      setRetryCounts((prev) => ({ ...prev, [idx]: (prev[idx] || 0) + 1 }));
    },
    [proxiedUrls],
  );

  const currentBookmarkId = `${work.mangadexId}::${activeChapter.id}::${pageIndex}`;
  const isPageBookmarked = bookmarks.some((b) => b.id === currentBookmarkId);

  const isSinglePage = effectiveMode !== 'webtoon';
  const isPureFitHeight = isSinglePage && fitMode === 'fit-height' && zoom === 100;
  const isScaledFitHeight = isSinglePage && fitMode === 'fit-height' && zoom < 100;
  const isScrollableSinglePage = isSinglePage && (zoom > 100 || fitMode === 'fit-width');

  const currentPageSrc = getPageSrc(pageIndex);
  const currentPageLoaded = Boolean(currentPageSrc && loadedSrcs[currentPageSrc]);
  const currentPageFailed = Boolean(failedPages[pageIndex]);

  const canStepPrev = pageIndex > 0 || Boolean(prevChapter);
  const canStepNext = pageIndex < pages.length - 1 || Boolean(nextChapter);

  // Physical Left/Right arrow action mapping respecting RTL vs LTR
  const leftArrowIsNext = effectiveMode === 'rtl';
  const leftArrowDisabled = leftArrowIsNext ? !canStepNext : !canStepPrev;
  const rightArrowDisabled = leftArrowIsNext ? !canStepPrev : !canStepNext;
  const leftArrowLabel = leftArrowIsNext ? 'الصفحة التالية' : 'الصفحة السابقة';
  const rightArrowLabel = leftArrowIsNext ? 'الصفحة السابقة' : 'الصفحة التالية';

  const isOnFinalPageWithNextChapter =
    isSinglePage && !loadingPages && !pagesError && pages.length > 0 && pageIndex === pages.length - 1 && Boolean(nextChapter);

  const readerTree = (
    <div
      ref={rootRef}
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`قارئ المانغا — ${work.arabicTitle || work.title}`}
      className="fixed inset-0 z-[10600] w-screen h-[100dvh] overflow-hidden bg-[#080a0f] text-white select-none"
    >
      {/* ==================== IMAGE STAGE (BRIGHTNESS ONLY HERE) ==================== */}
      <div
        ref={viewportRef}
        onClick={handleViewportTap}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{ filter: `brightness(${brightness}%)` }}
        className={
          effectiveMode === 'webtoon'
            ? 'w-full h-[100dvh] overflow-y-auto overflow-x-auto scroll-smooth'
            : isScrollableSinglePage
              ? 'w-full h-[100dvh] overflow-auto'
              : 'w-full h-[100dvh] flex items-center justify-center p-0 overflow-hidden'
        }
      >
        {loadingPages ? (
          <div className="w-full h-[100dvh] flex flex-col items-center justify-center gap-3 text-slate-300">
            <div className="w-10 h-10 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
            <p className="text-sm font-bold">جاري تجهيز صفحات الفصل {activeChapter.chapter}...</p>
          </div>
        ) : pagesError ? (
          <div className="w-full h-[100dvh] flex flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-sm text-rose-200 font-bold max-w-md">{pagesError}</p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setChapterReloadNonce((n) => n + 1);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black cursor-pointer transition"
              >
                <RotateCw size={14} />
                <span>إعادة المحاولة</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-bold cursor-pointer transition"
              >
                العودة لقائمة الفصول
              </button>
            </div>
          </div>
        ) : effectiveMode === 'webtoon' ? (
          <div
            className="mx-auto w-full flex flex-col items-center gap-0"
            style={{
              maxWidth: zoom > 100 ? 'none' : '48rem',
              transform:
                pinchScale > 1.001
                  ? `translate3d(${pinchPan.x}px, ${pinchPan.y}px, 0) scale(${pinchScale})`
                  : undefined,
              transformOrigin: 'center top',
              willChange: pinchScale > 1.001 ? 'transform' : undefined,
            }}
          >
            {pages.map((rawUrl, idx) => {
              const src = getPageSrc(idx);
              const failed = Boolean(failedPages[idx]);
              const loaded = Boolean(src && loadedSrcs[src]);
              return (
                <div
                  key={`${activeChapter.id}-${idx}`}
                  ref={(el) => {
                    webtoonPanelRefs.current[idx] = el;
                  }}
                  data-page-idx={idx}
                  className={`w-full flex items-center justify-center ${
                    !failed && !loaded ? 'min-h-[60dvh] bg-white/[0.02]' : ''
                  }`}
                >
                  {failed ? (
                    <div className="w-full min-h-[240px] flex flex-col items-center justify-center gap-3 bg-white/[0.03] border-y border-white/10 px-4 py-8 text-center">
                      <p className="text-xs font-bold text-slate-300">
                        تعذر تحميل الصفحة {idx + 1}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          retrySinglePage(idx, rawUrl);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-bold cursor-pointer"
                      >
                        <RotateCw size={13} />
                        <span>إعادة المحاولة</span>
                      </button>
                    </div>
                  ) : (
                    <img
                      src={src}
                      alt={`صفحة ${idx + 1} من ${pages.length}`}
                      loading={idx < 3 ? 'eager' : 'lazy'}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={() => handleImgLoad(src, idx)}
                      onError={() => handleImgError(idx, rawUrl)}
                      style={
                        zoom !== 100
                          ? { width: `${zoom}%`, maxWidth: 'none', height: 'auto' }
                          : undefined
                      }
                      className="block w-full h-auto mx-auto select-none"
                      draggable={false}
                    />
                  )}
                </div>
              );
            })}

            {nextChapter && (
              <div className="py-10">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectChapter(nextChapter, 0);
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white font-black text-sm cursor-pointer transition shadow-xl"
                >
                  <span>الفصل التالي ({nextChapter.chapter})</span>
                  <ChevronLeft size={16} />
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Single-Page Stage (RTL / LTR) */
          <div
            className={
              isScrollableSinglePage
                ? 'min-h-[100dvh] min-w-full w-max flex items-center justify-center p-0 mx-auto'
                : 'w-full h-[100dvh] flex items-center justify-center p-0 overflow-hidden relative'
            }
            style={{
              transform:
                pinchScale > 1.001
                  ? `translate3d(${pinchPan.x}px, ${pinchPan.y}px, 0) scale(${pinchScale})`
                  : undefined,
              transformOrigin: 'center center',
              willChange: pinchScale > 1.001 ? 'transform' : undefined,
            }}
          >
            {currentPageFailed ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-8 rounded-2xl bg-white/[0.04] border border-white/12 text-center">
                <p className="text-sm font-bold text-slate-200">
                  تعذر تحميل الصفحة {pageIndex + 1}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    retrySinglePage(pageIndex, pages[pageIndex]);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black cursor-pointer transition"
                >
                  <RotateCw size={14} />
                  <span>إعادة تحميل الصفحة</span>
                </button>
              </div>
            ) : (
              <>
                {!currentPageLoaded && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <div className="w-8 h-8 rounded-full border-2 border-white/25 border-t-white/90 animate-spin" />
                  </div>
                )}
                {currentPageSrc && (
                  <img
                    key={`${activeChapter.id}-p-${pageIndex}-${retryCounts[pageIndex] || 0}`}
                    src={currentPageSrc}
                    alt={`صفحة ${pageIndex + 1} من ${pages.length}`}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onLoad={() => handleImgLoad(currentPageSrc, pageIndex)}
                    onError={() => handleImgError(pageIndex, pages[pageIndex])}
                    style={
                      isPureFitHeight
                        ? undefined
                        : isScaledFitHeight
                          ? {
                              maxHeight: `${zoom}dvh`,
                              maxWidth: `${zoom}vw`,
                              width: 'auto',
                              height: 'auto',
                            }
                          : zoom > 100
                            ? {
                                width: `${zoom}%`,
                                maxWidth: 'none',
                                height: 'auto',
                              }
                            : undefined
                    }
                    className={
                      isPureFitHeight
                        ? `max-h-[100dvh] max-w-[100vw] w-auto h-auto object-contain block mx-auto transition-opacity duration-200 ${
                            currentPageLoaded ? 'opacity-100' : 'opacity-0'
                          }`
                        : isScaledFitHeight
                          ? `object-contain block mx-auto transition-opacity duration-200 ${
                              currentPageLoaded ? 'opacity-100' : 'opacity-0'
                            }`
                          : zoom > 100
                            ? `block mx-auto transition-opacity duration-200 ${
                                currentPageLoaded ? 'opacity-100' : 'opacity-0'
                              }`
                            : `w-full max-w-4xl h-auto block mx-auto transition-opacity duration-200 ${
                                currentPageLoaded ? 'opacity-100' : 'opacity-0'
                              }`
                    }
                    draggable={false}
                  />
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* ==================== FLOATING SIDE PREV / NEXT ARROWS (DESKTOP & TABLET) ==================== */}
      {isSinglePage && !loadingPages && !pagesError && pages.length > 0 && (
        <>
          <button
            type="button"
            disabled={leftArrowDisabled}
            onClick={(e) => {
              e.stopPropagation();
              if (leftArrowIsNext) goNextPage();
              else goPrevPage();
            }}
            aria-label={leftArrowLabel}
            title={leftArrowLabel}
            className={`hidden sm:flex items-center justify-center absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/50 backdrop-blur-md border border-white/15 hover:bg-black/75 text-white transition-all duration-200 cursor-pointer disabled:opacity-15 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              hudVisible ? 'opacity-100' : 'opacity-20 hover:opacity-100'
            }`}
          >
            <ChevronLeft size={20} />
          </button>

          <button
            type="button"
            disabled={rightArrowDisabled}
            onClick={(e) => {
              e.stopPropagation();
              if (leftArrowIsNext) goPrevPage();
              else goNextPage();
            }}
            aria-label={rightArrowLabel}
            title={rightArrowLabel}
            className={`hidden sm:flex items-center justify-center absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/50 backdrop-blur-md border border-white/15 hover:bg-black/75 text-white transition-all duration-200 cursor-pointer disabled:opacity-15 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              hudVisible ? 'opacity-100' : 'opacity-20 hover:opacity-100'
            }`}
          >
            <ChevronRight size={20} />
          </button>
        </>
      )}

      {/* ==================== END-OF-CHAPTER FLOATING NEXT CHAPTER PILL ==================== */}
      {isOnFinalPageWithNextChapter && nextChapter && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            selectChapter(nextChapter, 0);
          }}
          className={`absolute left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-black/70 hover:bg-black/85 backdrop-blur-md border border-white/20 text-white text-xs sm:text-sm font-black shadow-2xl cursor-pointer transition-all duration-200 whitespace-nowrap ${
            hudVisible ? 'bottom-20' : 'bottom-12'
          }`}
        >
          <span>الفصل التالي ({nextChapter.chapter})</span>
          <ChevronLeft size={15} />
        </button>
      )}

      {/* ==================== MINIMAL PAGE COUNTER WHEN HUD IS HIDDEN ==================== */}
      {!hudVisible && readerSettings.showPageNumbers && pages.length > 0 && (
        <div className="pointer-events-none absolute bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-black/55 backdrop-blur-sm text-[11px] font-bold tabular-nums text-white/80">
          {pageIndex + 1} / {pages.length}
        </div>
      )}

      {/* ==================== TOP AUTO-HIDING GLASS HUD ==================== */}
      <header
        onClick={(e) => e.stopPropagation()}
        className={`absolute top-0 inset-x-0 z-30 bg-gradient-to-b from-black/88 via-black/68 to-black/35 backdrop-blur-md border-b border-white/10 px-3 sm:px-5 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-2 sm:py-2 flex items-center justify-between gap-2 transition-all duration-200 ease-out ${
          hudVisible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 -translate-y-full pointer-events-none'
        }`}
      >
        {/* Close + Manga Title & Chapter */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القارئ"
            title="إغلاق (Esc)"
            className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/12 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-extrabold text-white truncate leading-tight">
              {work.arabicTitle || work.title}
            </h2>
            <p className="text-[11px] text-slate-300/90 truncate leading-tight mt-0.5">
              الفصل {activeChapter.chapter}
              {activeChapter.scanlationGroup ? ` · ${activeChapter.scanlationGroup}` : ''}
            </p>
          </div>
        </div>

        {/* Quick Chapter Dropdown */}
        <div className="shrink-0">
          <select
            aria-label="اختر الفصل"
            value={activeChapter.id}
            onChange={(e) => {
              const found = siblingChapters.find((c) => c.id === e.target.value);
              if (found) selectChapter(found, 0);
            }}
            className="h-11 sm:h-9 max-w-[130px] sm:max-w-[190px] px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-base sm:text-xs font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 cursor-pointer"
          >
            {siblingChapters.map((c) => (
              <option key={c.id} value={c.id} className="bg-[#0e131d] text-white">
                فصل {c.chapter} ({c.language.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        {/* Bookmark + Fullscreen + Settings */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              toggleMangaPageBookmark(
                {
                  mangaId: work.mangadexId,
                  chapterId: activeChapter.id,
                  chapterNumber: activeChapter.chapter,
                  pageIndex,
                  title: work.arabicTitle || work.title,
                  coverUrl: work.coverUrl,
                },
                user,
              )
            }
            aria-label="حفظ إشارة مرجعية للصفحة"
            title={isPageBookmarked ? 'إزالة الإشارة المرجعية' : 'حفظ إشارة مرجعية'}
            className={`w-10 h-10 rounded-full flex items-center justify-center border transition cursor-pointer ${
              isPageBookmarked
                ? 'bg-amber-400/25 border-amber-300/60 text-amber-200'
                : 'bg-white/10 hover:bg-white/20 border-white/12 text-white'
            }`}
          >
            <Bookmark size={16} className={isPageBookmarked ? 'fill-amber-300' : ''} />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'}
            title={isFullscreen ? 'الخروج من ملء الشاشة (F)' : 'ملء الشاشة (F)'}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/12 flex items-center justify-center transition cursor-pointer"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="إعدادات القراءة"
            aria-expanded={settingsOpen}
            title="إعدادات القراءة"
            className={`w-10 h-10 rounded-full flex items-center justify-center border transition cursor-pointer ${
              settingsOpen
                ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                : 'bg-white/10 hover:bg-white/20 border-white/12 text-white'
            }`}
          >
            <SlidersHorizontal size={16} />
          </button>
        </div>
      </header>

      {/* ==================== SETTINGS GLASS POPOVER ==================== */}
      {settingsOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-[max(7.25rem,calc(env(safe-area-inset-top,0px)+6.5rem))] sm:top-16 left-3 sm:left-5 z-40 w-[min(92vw,340px)] max-h-[calc(100dvh-9rem)] overflow-y-auto overscroll-contain rounded-2xl bg-[#0c1018]/95 backdrop-blur-2xl border border-white/15 p-4 shadow-2xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              <SlidersHorizontal size={15} className="text-sky-300" />
              <span>إعدادات القارئ</span>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              aria-label="إغلاق الإعدادات"
              className="w-11 h-11 sm:w-8 sm:h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition"
            >
              <X size={14} />
            </button>
          </div>

          {/* Reading Direction */}
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-slate-300 block">اتجاه القراءة</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'rtl', label: 'RTL يمين-يسار' },
                  { id: 'ltr', label: 'LTR يسار-يمين' },
                  { id: 'webtoon', label: 'Webtoon عمودي' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ mode: m.id })}
                  className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition whitespace-nowrap ${
                    effectiveMode === m.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-white/[0.06] hover:bg-white/12 text-slate-200 border-white/10'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Fit Mode */}
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-slate-300 block">ملائمة الصفحة</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => applyFitMode('fit-height', true)}
                className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition whitespace-nowrap ${
                  fitMode === 'fit-height'
                    ? 'bg-white/20 text-white border-white/40'
                    : 'bg-white/[0.06] hover:bg-white/12 text-slate-300 border-white/10'
                }`}
              >
                ملء الارتفاع
              </button>
              <button
                type="button"
                onClick={() => applyFitMode('fit-width')}
                className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition whitespace-nowrap ${
                  fitMode === 'fit-width'
                    ? 'bg-white/20 text-white border-white/40'
                    : 'bg-white/[0.06] hover:bg-white/12 text-slate-300 border-white/10'
                }`}
              >
                ملء العرض
              </button>
            </div>
          </div>

          {/* Zoom Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>التكبير</span>
              <div className="flex items-center gap-2">
                {zoom !== 100 && (
                  <button
                    type="button"
                    onClick={() => updateSettings({ zoom: 100 })}
                    className="text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
                  >
                    إعادة 100%
                  </button>
                )}
                <span className="tabular-nums text-white">{zoom}%</span>
              </div>
            </div>
            <input
              type="range"
              min={75}
              max={200}
              step={5}
              value={zoom}
              onChange={(e) => updateSettings({ zoom: Number(e.target.value) })}
              aria-label="نسبة التكبير"
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          {/* Brightness Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>السطوع</span>
              <span className="tabular-nums text-white">{brightness}%</span>
            </div>
            <input
              type="range"
              min={40}
              max={100}
              step={5}
              value={brightness}
              onChange={(e) => updateSettings({ brightness: Number(e.target.value) })}
              aria-label="مستوى السطوع"
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Data-Saver Toggle */}
          <div className="flex items-center justify-between pt-1 border-t border-white/10">
            <span className="text-xs font-bold text-slate-200 inline-flex items-center gap-1.5">
              <Wifi size={14} className="text-emerald-300" />
              <span>توفير البيانات (Data-Saver)</span>
            </span>
            <button
              type="button"
              onClick={() => updateSettings({ dataSaver: !readerSettings.dataSaver })}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer transition ${
                readerSettings.dataSaver
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-white/10 border-white/15 text-slate-300 hover:bg-white/15'
              }`}
            >
              {readerSettings.dataSaver ? 'مفعّل' : 'متوقف'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== BOTTOM AUTO-HIDING GLASS HUD ==================== */}
      <footer
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 inset-x-0 z-30 bg-gradient-to-t from-black/90 via-black/72 to-black/35 backdrop-blur-md border-t border-white/10 px-3 sm:px-5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] sm:py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3 transition-all duration-200 ease-out ${
          hudVisible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-full pointer-events-none'
        }`}
      >
        {/* Compact Prev / Next Chapter Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!prevChapter}
            onClick={() => prevChapter && selectChapter(prevChapter, 0)}
            aria-label="الفصل السابق"
            title="الفصل السابق"
            className="h-11 sm:h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none border border-white/10 inline-flex items-center gap-1 text-xs font-bold cursor-pointer transition whitespace-nowrap"
          >
            <ChevronRight size={15} />
            <span className="hidden md:inline">السابق</span>
          </button>
          <button
            type="button"
            disabled={!nextChapter}
            onClick={() => nextChapter && selectChapter(nextChapter, 0)}
            aria-label="الفصل التالي"
            title="الفصل التالي"
            className="h-11 sm:h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none border border-white/10 inline-flex items-center gap-1 text-xs font-bold cursor-pointer transition whitespace-nowrap"
          >
            <span className="hidden md:inline">التالي</span>
            <ChevronLeft size={15} />
          </button>
        </div>

        {/* Interactive Page Scrubber + Tabular Page Counter */}
        <div className="flex-1 flex items-center gap-2.5 min-w-[140px]">
          <span className="text-xs font-extrabold tabular-nums shrink-0 text-sky-200 min-w-[46px] text-center">
            {pages.length > 0 ? `${pageIndex + 1} / ${pages.length}` : '0 / 0'}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, pages.length - 1)}
            value={pageIndex}
            disabled={pages.length <= 1}
            onChange={(e) => {
              const target = Number(e.target.value);
              setPageIndex(target);
              if (effectiveMode === 'webtoon') {
                webtoonPanelRefs.current[target]?.scrollIntoView({
                  behavior: 'auto',
                  block: 'start',
                });
              } else if (viewportRef.current) {
                viewportRef.current.scrollTop = 0;
                viewportRef.current.scrollLeft = 0;
              }
            }}
            aria-label="شريط التنقل بين الصفحات"
            className="flex-1 accent-sky-400 cursor-pointer"
          />
        </div>

        {/* Quick 1-Click Mode Switcher */}
        <div
          className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.07] border border-white/10 shrink-0"
          role="group"
          aria-label="أوضاع العرض السريعة"
        >
          <button
            type="button"
            onClick={() => {
              updateSettings({
                mode: lastSinglePageDirRef.current,
                fitMode: 'height',
                zoom: 100,
              });
              setFitMode('fit-height');
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              isSinglePage && fitMode === 'fit-height'
                ? 'bg-sky-500 text-slate-950 shadow-sm'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            صفحة كاملة
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ mode: 'webtoon' })}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              effectiveMode === 'webtoon'
                ? 'bg-sky-500 text-slate-950 shadow-sm'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            عمودي
          </button>
          <button
            type="button"
            onClick={() => {
              updateSettings({
                mode: lastSinglePageDirRef.current,
                fitMode: 'width',
              });
              setFitMode('fit-width');
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              isSinglePage && fitMode === 'fit-width'
                ? 'bg-sky-500 text-slate-950 shadow-sm'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            ملء العرض
          </button>
        </div>
      </footer>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(readerTree, document.body);
};
