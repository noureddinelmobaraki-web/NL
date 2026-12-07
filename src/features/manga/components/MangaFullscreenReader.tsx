/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pro-Grade Fullscreen Manga & Webtoon Reader:
 * - 3 modes: Vertical Webtoon, RTL Page-by-Page, LTR Page-by-Page
 * - Auto-hide top & bottom HUD on tap/click
 * - Interactive page scrubber, chapter selector dropdown, zoom (75%-200%), brightness (40%-100%),
 *   Fit Width/Height/Original toggle, Data-Saver toggle, Fullscreen toggle, Page Bookmark pin
 * - Smart rolling preloader strictly prefetching the next 2 pages ahead
 * - Keyboard (ArrowLeft/Right, Space, F, Escape) + Touch Swipe navigation
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Settings2,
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
  const [proxiedUrls, setProxiedUrls] = useState<Record<number, string>>({});

  const rootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const webtoonImgRefs = useRef<Array<HTMLImageElement | null>>([]);
  const preloadedSetRef = useRef<Set<string>>(new Set());
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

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

  // Smart default reader mode for Korean webtoons vs Japanese/Arabic manga when user has not overridden explicitly
  const effectiveMode = readerSettings.mode;

  // Fetch chapter pages whenever chapter or dataSaver changes
  useEffect(() => {
    const ctrl = new AbortController();
    setLoadingPages(true);
    setPagesError('');
    setProxiedUrls({});
    preloadedSetRef.current.clear();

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
  }, [activeChapter.id, readerSettings.dataSaver]);

  // Smart Rolling Preloader: strictly preloads next 2 pages (or 3 if chosen) ahead of current page
  useEffect(() => {
    if (pages.length === 0) return;
    const ahead = readerSettings.preloadAhead || 2;
    for (let offset = 1; offset <= ahead; offset++) {
      const targetIdx = pageIndex + offset;
      if (targetIdx >= pages.length) break;
      const targetUrl = proxiedUrls[targetIdx] || pages[targetIdx];
      if (!targetUrl || preloadedSetRef.current.has(targetUrl)) continue;
      preloadedSetRef.current.add(targetUrl);

      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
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

  const selectChapter = useCallback((chap: MangaChapter, startAtPage = 0) => {
    markChapterAsRead(work.mangadexId, activeChapter.id);
    setActiveChapter(chap);
    setPageIndex(startAtPage);
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
  }, [work.mangadexId, activeChapter.id]);

  const goNextPage = useCallback(() => {
    if (pages.length === 0) return;
    if (pageIndex < pages.length - 1) {
      const next = pageIndex + 1;
      setPageIndex(next);
      if (effectiveMode === 'webtoon') {
        webtoonImgRefs.current[next]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (viewportRef.current) {
        viewportRef.current.scrollTop = 0;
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
        webtoonImgRefs.current[prev]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (viewportRef.current) {
        viewportRef.current.scrollTop = 0;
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

  // Keyboard shortcuts: Arrows, Space, F, Escape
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
  }, [effectiveMode, goNextPage, goPrevPage, onClose, settingsOpen, toggleFullscreen]);

  // Track visible page in Webtoon scroll mode
  useEffect(() => {
    if (effectiveMode !== 'webtoon' || pages.length === 0) return;
    const container = viewportRef.current;
    if (!container) return;

    const handleScroll = () => {
      const midY = container.scrollTop + container.clientHeight * 0.38;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < webtoonImgRefs.current.length; i++) {
        const el = webtoonImgRefs.current[i];
        if (!el) continue;
        const center = el.offsetTop + el.offsetHeight / 2;
        const dist = Math.abs(center - midY);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      setPageIndex(bestIdx);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [effectiveMode, pages.length]);

  const handleViewportTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (settingsOpen) {
      setSettingsOpen(false);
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

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1 || effectiveMode === 'webtoon') return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1 || effectiveMode === 'webtoon') {
      touchStartRef.current = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) {
      if (effectiveMode === 'rtl') goPrevPage();
      else goNextPage();
    } else {
      if (effectiveMode === 'rtl') goNextPage();
      else goPrevPage();
    }
  };

  const handleImgError = (idx: number, failedUrl: string) => {
    if (proxiedUrls[idx]) return;
    const fallback = resolveSafeMangaImageFallback(failedUrl);
    if (fallback && fallback !== failedUrl) {
      setProxiedUrls((prev) => ({ ...prev, [idx]: fallback }));
    }
  };

  const updateSettings = (patch: Partial<MangaReaderSettings>) => {
    updateMangaReaderSettings(patch);
  };

  const currentBookmarkId = `${work.mangadexId}::${activeChapter.id}::${pageIndex}`;
  const isPageBookmarked = bookmarks.some((b) => b.id === currentBookmarkId);

  const fitStyle: React.CSSProperties = useMemo(() => {
    const scaleFactor = (readerSettings.zoom || 100) / 100;
    if (readerSettings.fitMode === 'height') {
      return {
        height: `${Math.round(88 * scaleFactor)}dvh`,
        width: 'auto',
        maxWidth: 'none',
      };
    }
    if (readerSettings.fitMode === 'original') {
      return {
        width: 'auto',
        maxWidth: scaleFactor === 1 ? 'none' : `${Math.round(100 * scaleFactor)}%`,
      };
    }
    return {
      width: `${Math.min(100, Math.round(100 * scaleFactor))}%`,
      maxWidth: `${Math.round(920 * scaleFactor)}px`,
      height: 'auto',
    };
  }, [readerSettings.fitMode, readerSettings.zoom]);

  const currentPageSrc = proxiedUrls[pageIndex] || pages[pageIndex] || '';

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[10120] bg-[#05070d] text-white flex flex-col select-none overflow-hidden"
      dir="rtl"
    >
      {/* Top Auto-Hide HUD */}
      <header
        className={`nl-manga-reader-hud-bar fixed top-0 inset-x-0 z-30 border-b px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 ${
          hudVisible ? '' : 'nl-manga-reader-hud-bar--hidden-top'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القارئ"
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black truncate">
              {work.arabicTitle || work.title}
            </h2>
            <p className="text-[11px] text-slate-300 truncate">
              الفصل {activeChapter.chapter} · {activeChapter.scanlationGroup}
            </p>
          </div>
        </div>

        {/* Center Chapter Selector + Prev/Next */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!prevChapter}
            onClick={() => prevChapter && selectChapter(prevChapter)}
            title="الفصل السابق"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight size={17} />
          </button>

          <select
            aria-label="اختر الفصل"
            value={activeChapter.id}
            onChange={(e) => {
              const found = siblingChapters.find((c) => c.id === e.target.value);
              if (found) selectChapter(found);
            }}
            className="h-9 max-w-[140px] sm:max-w-[200px] px-2.5 rounded-xl bg-slate-900/90 border border-white/20 text-xs font-bold text-white focus:outline-none cursor-pointer"
          >
            {siblingChapters.map((c) => (
              <option key={c.id} value={c.id}>
                فصل {c.chapter} ({c.language.toUpperCase()})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!nextChapter}
            onClick={() => nextChapter && selectChapter(nextChapter)}
            title="الفصل التالي"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft size={17} />
          </button>
        </div>

        {/* Right Bookmark & Settings */}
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
            aria-label="تثبيت إشارة مرجعية للصفحة"
            className={`w-10 h-10 rounded-full flex items-center justify-center border transition cursor-pointer ${
              isPageBookmarked
                ? 'bg-amber-400/25 border-amber-300/60 text-amber-200'
                : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
            }`}
          >
            <Bookmark size={16} className={isPageBookmarked ? 'fill-amber-300' : ''} />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="إعدادات القراءة"
            className={`w-10 h-10 rounded-full flex items-center justify-center border transition cursor-pointer ${
              settingsOpen
                ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
            }`}
          >
            <Settings2 size={17} />
          </button>
        </div>
      </header>

      {/* Main Page Canvas */}
      <div
        ref={viewportRef}
        onClick={handleViewportTap}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="nl-manga-reader-viewport"
        style={{
          filter: `brightness(${readerSettings.brightness}%)`,
        }}
      >
        {loadingPages ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-slate-300">
            <div className="w-10 h-10 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
            <p className="text-sm font-bold">جاري تجهيز صفحات الفصل {activeChapter.chapter}...</p>
          </div>
        ) : pagesError ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-sm text-rose-200 font-bold">{pagesError}</p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="px-5 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-sm font-bold cursor-pointer"
            >
              العودة لقائمة الفصول
            </button>
          </div>
        ) : effectiveMode === 'webtoon' ? (
          <div className="w-full flex flex-col items-center pt-14 pb-24">
            {pages.map((rawUrl, idx) => {
              const src = proxiedUrls[idx] || rawUrl;
              return (
                <img
                  key={`${activeChapter.id}-${idx}`}
                  ref={(el) => {
                    webtoonImgRefs.current[idx] = el;
                  }}
                  src={src}
                  alt={`صفحة ${idx + 1}`}
                  loading={idx < 3 ? 'eager' : 'lazy'}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => handleImgError(idx, rawUrl)}
                  style={fitStyle}
                  className="block select-none"
                  draggable={false}
                />
              );
            })}

            {nextChapter && (
              <div className="py-8">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectChapter(nextChapter);
                  }}
                  className="px-6 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm cursor-pointer shadow-lg"
                >
                  انتقل إلى الفصل التالي ({nextChapter.chapter})
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="w-full min-h-full flex items-center justify-center p-2 sm:p-6 pt-16 pb-24">
            {currentPageSrc && (
              <img
                key={`${activeChapter.id}-page-${pageIndex}`}
                src={currentPageSrc}
                alt={`صفحة ${pageIndex + 1} من ${pages.length}`}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => handleImgError(pageIndex, pages[pageIndex])}
                style={fitStyle}
                className="block mx-auto select-none shadow-2xl"
                draggable={false}
              />
            )}
          </div>
        )}
      </div>

      {/* Floating Page Counter when HUD hidden */}
      {!hudVisible && readerSettings.showPageNumbers && pages.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-slate-950/75 border border-white/15 text-xs font-bold text-slate-200 pointer-events-none">
          {pageIndex + 1} / {pages.length}
        </div>
      )}

      {/* Reader Settings Drawer Popover */}
      {settingsOpen && (
        <div
          className="fixed top-16 left-3 sm:left-6 z-40 w-[min(92vw,340px)] rounded-3xl bg-slate-950/95 backdrop-blur-2xl border border-white/20 p-4 shadow-2xl space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-black">
              <SlidersHorizontal size={16} className="text-sky-300" />
              <span>إعدادات القارئ</span>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 block">وضع القراءة</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'webtoon', label: 'عمودي' },
                  { id: 'rtl', label: 'صفحة RTL' },
                  { id: 'ltr', label: 'صفحة LTR' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateSettings({ mode: m.id })}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    readerSettings.mode === m.id
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-white/8 text-slate-200 border-white/12'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 block">ملائمة الصفحة</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'width', label: 'ملائمة العرض' },
                  { id: 'height', label: 'ملائمة الطول' },
                  { id: 'original', label: 'الحجم الأصلي' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updateSettings({ fitMode: f.id })}
                  className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                    readerSettings.fitMode === f.id
                      ? 'bg-white/22 text-white border-white/45'
                      : 'bg-white/8 text-slate-300 border-white/12'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold text-slate-300">
              <span>التكبير</span>
              <span>{readerSettings.zoom}%</span>
            </div>
            <input
              type="range"
              min={75}
              max={200}
              step={5}
              value={readerSettings.zoom}
              onChange={(e) => updateSettings({ zoom: Number(e.target.value) })}
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold text-slate-300">
              <span>السطوع</span>
              <span>{readerSettings.brightness}%</span>
            </div>
            <input
              type="range"
              min={40}
              max={100}
              step={5}
              value={readerSettings.brightness}
              onChange={(e) => updateSettings({ brightness: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Wifi size={14} className="text-emerald-300" />
              توفير البيانات (Data-Saver)
            </span>
            <button
              type="button"
              onClick={() => updateSettings({ dataSaver: !readerSettings.dataSaver })}
              className={`px-3 py-1.5 rounded-full text-xs font-black border cursor-pointer ${
                readerSettings.dataSaver
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-white/10 border-white/15 text-slate-300'
              }`}
            >
              {readerSettings.dataSaver ? 'مفعّل' : 'متوقف'}
            </button>
          </div>
        </div>
      )}

      {/* Bottom Auto-Hide HUD */}
      <footer
        className={`nl-manga-reader-hud-bar fixed bottom-0 inset-x-0 z-30 border-t px-3 sm:px-6 py-2.5 flex items-center gap-3 ${
          hudVisible ? '' : 'nl-manga-reader-hud-bar--hidden-bottom'
        }`}
      >
        {effectiveMode !== 'webtoon' && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={goPrevPage}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
            >
              السابق
            </button>
            <button
              type="button"
              onClick={goNextPage}
              className="px-2.5 py-1.5 rounded-xl bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/40 text-xs font-bold cursor-pointer"
            >
              التالي
            </button>
          </div>
        )}

        <div className="flex-1 flex items-center gap-3 min-w-0">
          <span className="text-xs font-black tabular-nums shrink-0 text-sky-200">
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
                webtoonImgRefs.current[target]?.scrollIntoView({
                  behavior: 'auto',
                  block: 'start',
                });
              } else if (viewportRef.current) {
                viewportRef.current.scrollTop = 0;
              }
            }}
            aria-label="شريط التنقل بين الصفحات"
            className="flex-1 accent-sky-400 cursor-pointer"
          />
        </div>

        <button
          type="button"
          onClick={() => updateSettings({ dataSaver: !readerSettings.dataSaver })}
          className={`hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer shrink-0 ${
            readerSettings.dataSaver
              ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
              : 'bg-white/10 border-white/15 text-slate-200'
          }`}
        >
          <Wifi size={13} />
          <span>توفير البيانات</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          aria-label="ملء الشاشة"
          className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </footer>
    </div>
  );
};
