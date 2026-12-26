/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Command, Search, X } from 'lucide-react';
import { useAppActions, useAppNavigation } from '../../context/AppContext';
import { prefetchPage } from '../../core/predictivePrefetcher';
import { navigateWithTransition } from '../../core/transitionRouter';
import { useBackToClose } from '../../hooks/useBackToClose';
import { executePageCommand } from '../agentControl/pageCapabilityRegistry';
import { useCommandPaletteStore, type PaletteFilter } from './commandPaletteStore';
import {
  matchRoutes,
  queryCommandProviders,
  type CommandItem,
} from './commandProviders';

const FILTER_TABS: readonly { id: PaletteFilter; labelAr: string; labelEn: string }[] = [
  { id: 'all', labelAr: 'الكل', labelEn: 'All' },
  { id: 'routes', labelAr: 'الأدوات', labelEn: 'Tools' },
  { id: 'content', labelAr: 'المحتوى', labelEn: 'Content' },
  { id: 'recent', labelAr: 'الأخيرة', labelEn: 'Recent' },
  { id: 'actions', labelAr: 'أوامر', labelEn: 'Actions' },
];

const FOCUSABLE_SELECTOR =
  'input:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

function usePaletteDialogLifecycle(
  open: boolean,
  dialogRef: React.RefObject<HTMLDivElement | null>,
  inputRef: React.RefObject<HTMLInputElement | null>,
): void {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;

    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevHideNotch = document.body.dataset.hideNotch;
    const prevOverflow = document.body.style.overflow;

    document.body.dataset.hideNotch = 'true';
    document.body.style.overflow = 'hidden';

    const isFinePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches;

    const focusTimer = window.setTimeout(() => {
      if (isFinePointer) {
        inputRef.current?.focus();
      } else {
        dialogRef.current?.focus();
      }
    }, 10);

    const onTrapTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (e.shiftKey) {
        if (active === first || !dialogRef.current.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogRef.current.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onTrapTab, true);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onTrapTab, true);
      document.body.style.overflow = prevOverflow;
      if (prevHideNotch === undefined) {
        delete document.body.dataset.hideNotch;
      } else {
        document.body.dataset.hideNotch = prevHideNotch;
      }
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [open, dialogRef, inputRef]);
}

export const GlobalCommandPalette: React.FC = () => {
  const open = useCommandPaletteStore((s) => s.open);
  const query = useCommandPaletteStore((s) => s.query);
  const filter = useCommandPaletteStore((s) => s.filter);
  const activeIndex = useCommandPaletteStore((s) => s.activeIndex);
  const closePalette = useCommandPaletteStore((s) => s.closePalette);
  const setQuery = useCommandPaletteStore((s) => s.setQuery);
  const setFilter = useCommandPaletteStore((s) => s.setFilter);
  const setActiveIndex = useCommandPaletteStore((s) => s.setActiveIndex);

  const { activePage, liquidGlassMode, artTab } = useAppNavigation();
  const { navigateTo, openLiquidGlass, openArt, openMusicBattle } = useAppActions();

  const [items, setItems] = useState<CommandItem[]>([]);
  const [loading, setLoading] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);

  const isRtl =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('dir') !== 'ltr';

  const isFinePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: fine)').matches;

  useBackToClose(open, closePalette, { priority: 35, layerId: 'nl-command-palette' });
  usePaletteDialogLifecycle(open, dialogRef, inputRef);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, filter, setActiveIndex]);

  useEffect(() => {
    if (!open) return undefined;
    const instant = matchRoutes(query, isRtl, 10);
    setItems(instant);

    const ctrl = new AbortController();
    setLoading(true);
    void queryCommandProviders({
      query,
      activePage,
      liquidGlassMode,
      isRtl,
      signal: ctrl.signal,
    }).then((results) => {
      if (!ctrl.signal.aborted) {
        setItems(results);
        setLoading(false);
      }
    });

    return () => {
      ctrl.abort();
    };
  }, [open, query, activePage, liquidGlassMode, isRtl]);

  const visibleItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => item.category === filter);
  }, [items, filter]);

  useEffect(() => {
    if (visibleItems.length === 0 && activeIndex !== 0) {
      setActiveIndex(0);
    } else if (visibleItems.length > 0 && activeIndex >= visibleItems.length) {
      setActiveIndex(0);
    }
  }, [visibleItems.length, activeIndex, setActiveIndex]);

  const executeItem = useCallback(
    (item: CommandItem) => {
      closePalette();

      if (item.category === 'actions' && item.commandPage && item.commandName) {
        void executePageCommand(item.commandPage, item.commandName, {});
        return;
      }

      if (item.category === 'content' && item.targetPage === 'music' && item.itemId) {
        try {
          window.sessionStorage.setItem('nl:pending-song', item.itemId);
        } catch {
          // ignore private mode
        }
      }

      const targetPage = item.targetPage;
      if (!targetPage) return;

      void navigateWithTransition(
        () => {
          if (targetPage === 'liquidGlass') {
            openLiquidGlass(item.liquidGlassMode);
          } else if (targetPage === 'art') {
            openArt(artTab);
          } else if (targetPage === 'musicBattle') {
            openMusicBattle();
          } else {
            navigateTo(targetPage, item.cinemaTab);
          }
        },
        { targetRoute: item.targetRoute || targetPage },
      );
    },
    [artTab, closePalette, navigateTo, openArt, openLiquidGlass, openMusicBattle],
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closePalette();
        return;
      }
      if (e.isComposing || e.keyCode === 229) {
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const next = visibleItems.length > 0 ? (activeIndex + 1) % visibleItems.length : 0;
        setActiveIndex(next);
        listboxRef.current
          ?.querySelector<HTMLElement>(`[data-palette-idx="${next}"]`)
          ?.scrollIntoView({ block: 'nearest' });
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        const next =
          visibleItems.length > 0
            ? (activeIndex - 1 + visibleItems.length) % visibleItems.length
            : 0;
        setActiveIndex(next);
        listboxRef.current
          ?.querySelector<HTMLElement>(`[data-palette-idx="${next}"]`)
          ?.scrollIntoView({ block: 'nearest' });
        return;
      }
      if (e.key === 'Enter' && visibleItems[activeIndex]) {
        e.preventDefault();
        executeItem(visibleItems[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, closePalette, visibleItems, activeIndex, setActiveIndex, executeItem]);

  if (!open) return null;

  const placeholderText = isRtl
    ? isFinePointer
      ? 'ابحث عن أي أداة، صفحة، أغنية أو أمر… (Ctrl+K)'
      : 'ابحث عن أي أداة، صفحة، أغنية أو أمر…'
    : isFinePointer
      ? 'Search any tool, page, song or command… (Ctrl+K)'
      : 'Search any tool, page, song or command…';

  return (
    <div
      data-nl-command-palette="true"
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'لوحة الأوامر والبحث الشامل' : 'Global Command Palette'}
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={closePalette}
      style={{ zIndex: 'var(--nl-z-palette, 10800)' as unknown as React.CSSProperties['zIndex'] }}
      className="fixed inset-0 flex items-end sm:items-start [@media(max-height:500px)]:items-center justify-center bg-black/65 sm:backdrop-blur-md p-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] sm:px-4 [@media(min-height:501px)]:sm:pt-[10vh] overscroll-contain"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#121216]/95 text-[#f5f1e8] shadow-2xl overflow-hidden flex flex-col max-h-[85dvh] [@media(max-height:500px)]:max-h-[calc(100dvh-1rem)] overscroll-contain outline-none"
      >
        <div className="flex shrink-0 items-center gap-2.5 px-4 py-2.5 [@media(max-height:500px)]:py-1.5 border-b border-white/10 transition focus-within:ring-2 focus-within:ring-white/35 focus-within:ring-inset">
          <Search className="w-4 h-4 text-white/60 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholderText}
            aria-label={isRtl ? 'البحث في لوحة الأوامر' : 'Command palette search'}
            className="w-full min-w-0 bg-transparent text-base text-white placeholder:text-white/45 outline-none"
          />
          <button
            type="button"
            onClick={closePalette}
            aria-label={isRtl ? 'إغلاق لوحة الأوامر' : 'Close command palette'}
            className="inline-flex shrink-0 items-center justify-center min-h-[44px] min-w-[44px] [@media(pointer:fine)]:min-h-8 [@media(pointer:fine)]:min-w-8 p-1.5 rounded-lg text-white/70 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label={isRtl ? 'تصفية النتائج' : 'Filter results'}
          className="flex shrink-0 items-center gap-1.5 px-3 py-1.5 [@media(max-height:500px)]:py-1 border-b border-white/10 overflow-x-auto overscroll-x-contain"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center justify-center min-h-[44px] [@media(pointer:fine)]:min-h-7 px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-white/5 text-white/75 hover:bg-white/10'
                }`}
              >
                {isRtl ? tab.labelAr : tab.labelEn}
              </button>
            );
          })}
          <span role="status" aria-live="polite" className="ms-auto shrink-0 text-[11px] text-white/50">
            {loading ? (
              isRtl ? 'جاري البحث…' : 'Searching…'
            ) : (
              <span className="sr-only">
                {isRtl ? `${visibleItems.length} نتيجة` : `${visibleItems.length} results`}
              </span>
            )}
          </span>
        </div>

        <div
          ref={listboxRef}
          role="listbox"
          aria-label={isRtl ? 'نتائج البحث والأوامر' : 'Search and command results'}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-white/5 p-1.5"
        >
          {visibleItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-white/55">
              {isRtl ? 'لا توجد نتائج مطابقة.' : 'No matching results.'}
            </div>
          ) : (
            visibleItems.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  data-palette-idx={idx}
                  aria-selected={selected}
                  onMouseEnter={() => {
                    setActiveIndex(idx);
                    if (item.targetPage) {
                      prefetchPage(item.targetPage, { trigger: 'pointerenter' });
                    }
                  }}
                  onTouchStart={() => {
                    if (item.targetPage) {
                      prefetchPage(item.targetPage, { trigger: 'touchstart' });
                    }
                  }}
                  onClick={() => executeItem(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-start transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                    selected ? 'bg-white/12 text-white' : 'text-white/85 hover:bg-white/8'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{item.title}</div>
                    {item.subtitle && (
                      <div className="text-[11px] text-white/55 truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.badge && (
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-bold text-white/80">
                        {item.badge}
                      </span>
                    )}
                    <ArrowUpRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="hidden sm:flex [@media(max-height:500px)]:!hidden [@media(pointer:coarse)]:!hidden shrink-0 items-center justify-between px-4 py-2 border-t border-white/10 text-[11px] text-white/50">
          <span className="inline-flex items-center gap-1.5">
            <Command className="w-3 h-3" aria-hidden="true" />
            <span>
              {isRtl
                ? 'الأسهم للتنقل · Enter للفتح · Esc للإغلاق'
                : 'Arrows to navigate · Enter to open · Esc to close'}
            </span>
          </span>
          <span>Ctrl+K / /</span>
        </div>
      </div>
    </div>
  );
};
