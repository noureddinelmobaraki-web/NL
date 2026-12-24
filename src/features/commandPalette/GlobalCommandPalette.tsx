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
  const inputRef = useRef<HTMLInputElement>(null);

  const isRtl =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('dir') !== 'ltr';

  useBackToClose(open, closePalette, { priority: 35, layerId: 'nl-command-palette' });

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined;
    const prev = document.body.dataset.hideNotch;
    document.body.dataset.hideNotch = 'true';
    return () => {
      if (prev === undefined) {
        delete document.body.dataset.hideNotch;
      } else {
        document.body.dataset.hideNotch = prev;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const id = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(id);
  }, [open]);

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
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex(visibleItems.length > 0 ? (activeIndex + 1) % visibleItems.length : 0);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex(
          visibleItems.length > 0
            ? (activeIndex - 1 + visibleItems.length) % visibleItems.length
            : 0,
        );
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

  return (
    <div
      data-nl-command-palette="true"
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'لوحة الأوامر والبحث الشامل' : 'Global Command Palette'}
      dir={isRtl ? 'rtl' : 'ltr'}
      onClick={closePalette}
      style={{ zIndex: 'var(--nl-z-palette, 10800)' as unknown as React.CSSProperties['zIndex'] }}
      className="fixed inset-0 flex items-end sm:items-start justify-center bg-black/65 sm:backdrop-blur-md p-2 sm:pt-[10vh] sm:px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#121216]/95 text-[#f5f1e8] shadow-2xl overflow-hidden flex flex-col max-h-[82dvh]"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-white/60 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isRtl
                ? 'ابحث عن أي أداة، صفحة، أغنية أو أمر... (Ctrl+K)'
                : 'Search any tool, page, song or command... (Ctrl+K)'
            }
            aria-label={isRtl ? 'البحث في لوحة الأوامر' : 'Command palette search'}
            className="w-full bg-transparent text-sm text-white placeholder:text-white/45 outline-none"
          />
          <button
            type="button"
            onClick={closePalette}
            aria-label={isRtl ? 'إغلاق لوحة الأوامر' : 'Close command palette'}
            className="p-1.5 rounded-lg text-white/70 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/10 overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-white/5 text-white/75 hover:bg-white/10'
                }`}
              >
                {isRtl ? tab.labelAr : tab.labelEn}
              </button>
            );
          })}
          {loading && (
            <span className="ms-auto text-[11px] text-white/50">
              {isRtl ? 'جاري البحث...' : 'Searching...'}
            </span>
          )}
        </div>

        <div role="listbox" className="overflow-y-auto divide-y divide-white/5 p-1.5">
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
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-start transition cursor-pointer ${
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

        <div className="hidden sm:flex items-center justify-between px-4 py-2 border-t border-white/10 text-[11px] text-white/50">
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
