/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Layers } from 'lucide-react';
import { useAppActions, useAppNavigation, type LiquidMode } from '../../context/AppContext';
import type { PageId } from '../../context/navigationController';
import {
  getRelatedTools,
  type RouteCapabilityNode,
} from '../../core/routeCapabilityGraph';
import { prefetchPage } from '../../core/predictivePrefetcher';
import { navigateWithTransition } from '../../core/transitionRouter';

export interface RelatedToolsPopoverProps {
  readonly isRtl?: boolean;
  readonly hiddenOrbs?: readonly string[];
}

type NavigableCapabilityNode = RouteCapabilityNode & {
  readonly page: Exclude<PageId, 'admin'>;
};

function isNavigableNode(node: RouteCapabilityNode): node is NavigableCapabilityNode {
  return !node.isVirtual && node.page !== 'virtual';
}

function mapNodeLiquidMode(
  mode: RouteCapabilityNode['liquidGlassMode'],
): LiquidMode | undefined {
  if (mode === 'books' || mode === 'audiobooks') return mode;
  if (mode === 'albums') return 'sun';
  if (mode === 'videos') return 'video';
  return undefined;
}

export const RelatedToolsPopover: React.FC<RelatedToolsPopoverProps> = ({
  isRtl = true,
  hiddenOrbs,
}) => {
  const { activePage, artTab } = useAppNavigation();
  const { navigateTo, openLiquidGlass, openArt, openMusicBattle } = useAppActions();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuItemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const tools = useMemo(
    () => getRelatedTools(activePage, hiddenOrbs).filter(isNavigableNode).slice(0, 6),
    [activePage, hiddenOrbs],
  );

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (
        (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') &&
        rootRef.current?.contains(document.activeElement)
      ) {
        const items = menuItemRefs.current
          .slice(0, tools.length)
          .filter((el): el is HTMLButtonElement => el !== null);
        if (items.length === 0) return;
        e.preventDefault();
        const activeIdx = items.indexOf(document.activeElement as HTMLButtonElement);
        let nextIdx = 0;
        if (e.key === 'ArrowDown') {
          nextIdx = activeIdx < 0 ? 0 : (activeIdx + 1) % items.length;
        } else if (e.key === 'ArrowUp') {
          nextIdx = activeIdx < 0 ? items.length - 1 : (activeIdx - 1 + items.length) % items.length;
        } else if (e.key === 'Home') {
          nextIdx = 0;
        } else {
          nextIdx = items.length - 1;
        }
        items[nextIdx]?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, tools.length]);

  if (tools.length === 0) return null;

  const handleOpenTool = (tool: NavigableCapabilityNode) => {
    setOpen(false);
    void navigateWithTransition(
      () => {
        if (tool.page === 'liquidGlass') {
          openLiquidGlass(mapNodeLiquidMode(tool.liquidGlassMode));
        } else if (tool.page === 'art') {
          openArt(artTab);
        } else if (tool.page === 'musicBattle') {
          openMusicBattle();
        } else {
          navigateTo(tool.page, tool.cinemaTab);
        }
      },
      { targetRoute: tool.route },
    );
  };

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        data-compact-touch="true"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={isRtl ? 'أدوات مرتبطة' : 'Related tools'}
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-full text-[11px] font-bold text-white/90 hover:bg-white/12 transition cursor-pointer [@media(pointer:coarse)]:before:content-[''] [@media(pointer:coarse)]:before:absolute [@media(pointer:coarse)]:before:left-1/2 [@media(pointer:coarse)]:before:top-1/2 [@media(pointer:coarse)]:before:-translate-x-1/2 [@media(pointer:coarse)]:before:-translate-y-1/2 [@media(pointer:coarse)]:before:w-full [@media(pointer:coarse)]:before:h-full [@media(pointer:coarse)]:before:min-w-[44px] [@media(pointer:coarse)]:before:min-h-[44px]"
      >
        <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">{isRtl ? 'مرتبطة' : 'Related'}</span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`absolute top-full mt-2 ${
            isRtl ? 'left-0' : 'right-0'
          } z-50 w-56 rounded-2xl border border-white/15 bg-[#121216]/95 sm:backdrop-blur-md p-1.5 shadow-2xl`}
        >
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
            {isRtl ? 'أدوات مرتبطة' : 'Related Tools'}
          </div>
          {tools.map((tool, index) => (
            <button
              key={tool.id}
              ref={(el) => {
                menuItemRefs.current[index] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onPointerEnter={() => prefetchPage(tool.page, { trigger: 'pointerenter' })}
              onTouchStart={() => prefetchPage(tool.page, { trigger: 'touchstart' })}
              onClick={() => handleOpenTool(tool)}
              className="w-full flex items-center justify-between gap-2 min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-white/90 hover:bg-white/10 transition text-start cursor-pointer"
            >
              <span className="truncate">{isRtl ? tool.titleAr : tool.titleEn}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-65" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
