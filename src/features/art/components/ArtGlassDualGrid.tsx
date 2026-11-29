import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, RefreshCw, PlusCircle } from 'lucide-react';
import type { ArtMuseumPiece } from '../types/art.types';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { ArtGlassLargeCard } from './ArtGlassLargeCard';

const COLUMNS = 2;
const SKELETON_COUNT = 8;
const OVERSCAN_ABOVE = 3;
const OVERSCAN_BELOW = 5;
const PREFETCH_ROWS_AHEAD = 4;
const PREFETCH_COOLDOWN_MS = 300;

export interface ArtGlassDualGridProps {
  items: ArtMuseumPiece[];
  loading: boolean;
  loadingMore?: boolean;
  onSelect: (item: ArtMuseumPiece) => void;
  onResetFilters: () => void;
  onLoadMore?: () => void;
  savedIds?: Set<string>;
  onToggleSave?: (item: ArtMuseumPiece) => void;
}

interface RowWindow {
  startRow: number;
  endRow: number;
}

export const ArtGlassDualGrid: React.FC<ArtGlassDualGridProps> = ({
  items,
  loading,
  loadingMore = false,
  onSelect,
  onResetFilters,
  onLoadMore,
  savedIds,
  onToggleSave,
}) => {
  const isMobile = useMediaQuery('(max-width: 767px)');
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.min(window.innerWidth - 32, 960) : 800,
  );
  const [rowWindow, setRowWindow] = useState<RowWindow>({
    startRow: 0,
    endRow: 8,
  });

  const lastPrefetchAtRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);

  const rowCount = Math.ceil(items.length / COLUMNS);

  const { rowHeight, rowGap } = useMemo(() => {
    const gap = isMobile ? 10 : 20;
    const horizontalPadding = isMobile ? 6.4 : 8;
    const innerWidth = Math.max(240, gridWidth - horizontalPadding);
    const colWidth = Math.max(110, (innerWidth - gap) / COLUMNS);
    const aspectMultiplier = isMobile ? 5 / 4 : 3 / 4;
    const frameHeight = colWidth * aspectMultiplier;
    const captionHeight = isMobile ? 44 : 54;
    const borderPx = 2;
    const cardHeight = Math.round(frameHeight + captionHeight + borderPx);
    return {
      rowGap: gap,
      rowHeight: cardHeight + gap,
    };
  }, [gridWidth, isMobile]);

  // Observe grid wrapper width for exact, zero-drift row height calculation
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;

    const measure = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) {
        setGridWidth((prev) => (Math.abs(prev - nextWidth) > 1 ? nextWidth : prev));
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = entry.target instanceof HTMLElement ? entry.target.clientWidth : entry.contentRect.width;
      if (w > 0) {
        setGridWidth((prev) => (Math.abs(prev - w) > 1 ? w : prev));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, items.length === 0]);

  const computeWindow = useCallback(() => {
    if (rowCount === 0) {
      setRowWindow((prev) =>
        prev.startRow === 0 && prev.endRow === 0 ? prev : { startRow: 0, endRow: 0 },
      );
      return;
    }

    const gridEl = gridRef.current;
    if (!gridEl) return;

    const scrollContainer = gridEl.closest(
      '.lg-books-catalog-scroll',
    ) as HTMLElement | null;

    let relativeScrollTop = 0;
    let viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 900;

    if (scrollContainer) {
      const gridRect = gridEl.getBoundingClientRect();
      const scrollRect = scrollContainer.getBoundingClientRect();
      relativeScrollTop = Math.max(0, scrollRect.top - gridRect.top);
      viewportHeight = scrollContainer.clientHeight || viewportHeight;
    } else {
      const gridRect = gridEl.getBoundingClientRect();
      relativeScrollTop = Math.max(0, -gridRect.top);
    }

    const startRow = Math.max(
      0,
      Math.floor(relativeScrollTop / rowHeight) - OVERSCAN_ABOVE,
    );
    const endRow = Math.min(
      rowCount - 1,
      Math.ceil((relativeScrollTop + viewportHeight) / rowHeight) + OVERSCAN_BELOW,
    );

    setRowWindow((prev) =>
      prev.startRow === startRow && prev.endRow === endRow
        ? prev
        : { startRow, endRow },
    );
  }, [rowCount, rowHeight]);

  // Bind single rAF-throttled passive scroll listener to .lg-books-catalog-scroll
  useEffect(() => {
    const gridEl = gridRef.current;
    if (!gridEl) return;

    computeWindow();

    const scrollTarget: HTMLElement | Window =
      (gridEl.closest('.lg-books-catalog-scroll') as HTMLElement | null) ||
      window;

    const scheduleCompute = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        computeWindow();
      });
    };

    scrollTarget.addEventListener('scroll', scheduleCompute, { passive: true });
    window.addEventListener('resize', scheduleCompute, { passive: true });

    return () => {
      scrollTarget.removeEventListener('scroll', scheduleCompute);
      window.removeEventListener('resize', scheduleCompute);
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [computeWindow, loading, items.length === 0]);

  // Recompute visible row window immediately whenever total rows or rowHeight changes
  useEffect(() => {
    computeWindow();
  }, [computeWindow]);

  // Proactive lookahead prefetching (~4 rows before reaching bottom, with 300ms cooldown)
  useEffect(() => {
    if (
      !onLoadMore ||
      loading ||
      loadingMore ||
      rowCount === 0 ||
      rowWindow.endRow < rowCount - PREFETCH_ROWS_AHEAD
    ) {
      return undefined;
    }

    const now = Date.now();
    if (now - lastPrefetchAtRef.current < PREFETCH_COOLDOWN_MS) {
      const remaining = PREFETCH_COOLDOWN_MS - (now - lastPrefetchAtRef.current);
      const timer = window.setTimeout(() => {
        lastPrefetchAtRef.current = Date.now();
        onLoadMore();
      }, remaining);
      return () => window.clearTimeout(timer);
    }

    lastPrefetchAtRef.current = now;
    onLoadMore();
    return undefined;
  }, [rowWindow.endRow, rowCount, loading, loadingMore, onLoadMore]);

  if (loading) {
    return (
      <div className="art-dual-grid" dir="ltr">
        {Array.from({ length: SKELETON_COUNT }).map((_, idx) => (
          <div key={idx} className="art-skeleton-card" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="art-empty-state" dir="ltr">
        <Sparkles className="w-10 h-10 text-sky-300" />
        <h3 className="text-lg font-bold">No matching artworks found</h3>
        <p className="text-sm text-white/80 max-w-md">
          Try searching for another artist (such as Van Gogh, Monet, or Hokusai) or reset your museum filters.
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/20 hover:bg-white/30 border border-white/35 text-sm font-semibold text-white transition cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Reset Gallery Filters</span>
        </button>
      </div>
    );
  }

  const clampedStartRow = Math.min(rowWindow.startRow, Math.max(0, rowCount - 1));
  const clampedEndRow = Math.min(rowWindow.endRow, Math.max(0, rowCount - 1));
  const topSpacerHeight = clampedStartRow * rowHeight;
  const bottomSpacerHeight = Math.max(0, (rowCount - 1 - clampedEndRow) * rowHeight);

  const visibleRowIndices: number[] = [];
  for (let r = clampedStartRow; r <= clampedEndRow; r += 1) {
    visibleRowIndices.push(r);
  }

  return (
    <div className="flex flex-col pb-8" dir="ltr">
      <div ref={gridRef} className="art-virtual-grid">
        {topSpacerHeight > 0 && (
          <div
            style={{ height: topSpacerHeight }}
            aria-hidden="true"
          />
        )}

        {visibleRowIndices.map((rowIndex) => {
          const leftIdx = rowIndex * COLUMNS;
          const rightIdx = leftIdx + 1;
          const leftItem = items[leftIdx];
          const rightItem = items[rightIdx];

          return (
            <div
              key={`art-row-${rowIndex}`}
              className="art-virtual-row"
              style={{
                height: rowHeight,
                paddingBottom: rowGap,
              }}
            >
              {leftItem && (
                <ArtGlassLargeCard
                  key={leftItem.id}
                  item={leftItem}
                  onSelect={onSelect}
                  priority={leftIdx < 4}
                  isSaved={savedIds?.has(leftItem.id) ?? false}
                  onToggleSave={onToggleSave}
                />
              )}
              {rightItem && (
                <ArtGlassLargeCard
                  key={rightItem.id}
                  item={rightItem}
                  onSelect={onSelect}
                  priority={rightIdx < 4}
                  isSaved={savedIds?.has(rightItem.id) ?? false}
                  onToggleSave={onToggleSave}
                />
              )}
            </div>
          );
        })}

        {bottomSpacerHeight > 0 && (
          <div
            style={{ height: bottomSpacerHeight }}
            aria-hidden="true"
          />
        )}
      </div>

      {onLoadMore && (
        <div className="flex justify-center pt-2 pb-6">
          <button
            type="button"
            onClick={() => {
              lastPrefetchAtRef.current = Date.now();
              onLoadMore();
            }}
            disabled={loadingMore}
            className="inline-flex items-center gap-2.5 px-7 py-3 rounded-full bg-white/20 hover:bg-white/30 border border-white/40 text-sm font-bold text-white shadow-lg backdrop-blur-xl transition disabled:opacity-50 cursor-pointer"
          >
            {loadingMore ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-sky-200" />
                <span>Loading more world masterpieces...</span>
              </>
            ) : (
              <>
                <PlusCircle className="w-4 h-4 text-sky-200" />
                <span>Load More Artworks</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
