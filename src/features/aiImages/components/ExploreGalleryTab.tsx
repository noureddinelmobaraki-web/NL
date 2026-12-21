/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Public Explore Gallery Tab (`Explore`):
 * Gallery-first square artwork grid with clean compact footers (Creator + Star Rating,
 * 1-click Copy, and Expand Prompt Viewer Modal with Use in Studio action).
 * Zero Unicode emojis enforced across all labels and controls.
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Check,
  Clock,
  Compass,
  Copy,
  Loader2,
  Maximize2,
  RefreshCw,
  Star,
  User,
  Wand2,
  X,
} from 'lucide-react';
import type { ExploreSortMode, VaultImageRecord } from '../aiImagesTypes';
import {
  fetchExploreGallery,
  loadLocalExploreRatings,
  rateExploreImage,
} from '../aiImagesVaultClient';

interface ExploreGalleryTabProps {
  userId: string | null;
  onTryPrompt: (prompt: string) => void;
  onOpenLightbox: (url: string, prompt: string) => void;
  refreshSignal: number;
}

export const ExploreGalleryTab: React.FC<ExploreGalleryTabProps> = ({
  userId,
  onTryPrompt,
  onOpenLightbox,
  refreshSignal,
}) => {
  const [sort, setSort] = useState<ExploreSortMode>('top');
  const [items, setItems] = useState<VaultImageRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [ratingBusyId, setRatingBusyId] = useState<string | null>(null);
  const [activeRatingCardId, setActiveRatingCardId] = useState<string | null>(null);
  const [hoverRating, setHoverRating] = useState<Record<string, number>>({});
  const [userRatings, setUserRatings] = useState<Record<string, number>>(() =>
    loadLocalExploreRatings(),
  );
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);

  const loadExplore = async (targetSort: ExploreSortMode) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchExploreGallery(targetSort);
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Explore gallery.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExplore(sort);
  }, [sort, refreshSignal]);

  useEffect(() => {
    if (!expandedItemId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpandedItemId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedItemId]);

  const handleRate = async (item: VaultImageRecord, stars: number) => {
    setRatingBusyId(item.id);
    try {
      const res = await rateExploreImage({
        imageId: item.id,
        rating: stars,
        userId: userId || undefined,
      });
      setUserRatings((prev) => ({ ...prev, [item.id]: res.userRating }));
      setItems((prev) =>
        prev.map((img) =>
          img.id === item.id
            ? { ...img, starsCount: res.starsCount, avgRating: res.avgRating }
            : img,
        ),
      );
      setActiveRatingCardId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit rating.');
    } finally {
      setRatingBusyId(null);
    }
  };

  const handleCopyPrompt = async (item: VaultImageRecord) => {
    try {
      await navigator.clipboard.writeText(item.prompt);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === item.id ? null : current));
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const expandedItem = expandedItemId
    ? items.find((item) => item.id === expandedItemId) ?? null
    : null;

  return (
    <div dir="ltr" className="space-y-5">
      {/* Toolbar */}
      <div className="nl-prism-surface flex flex-wrap items-center justify-between gap-2 sm:gap-3 rounded-2xl p-2.5 sm:p-3.5">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
            <Compass className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900">Explore</h2>
            <p className="hidden sm:block text-[11px] text-slate-600">
              Community artworks with instant prompt copy and studio remixing.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-active={sort === 'top' ? 'true' : undefined}
            onClick={() => setSort('top')}
            className="nl-prism-chip inline-flex min-h-[44px] sm:min-h-[40px] cursor-pointer items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold whitespace-nowrap"
          >
            {sort === 'top' && <span className="nl-prism-chip-dot" aria-hidden="true" />}
            <Star className="h-3.5 w-3.5" />
            <span>Top Rated</span>
          </button>

          <button
            type="button"
            data-active={sort === 'recent' ? 'true' : undefined}
            onClick={() => setSort('recent')}
            className="nl-prism-chip inline-flex min-h-[44px] sm:min-h-[40px] cursor-pointer items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold whitespace-nowrap"
          >
            {sort === 'recent' && <span className="nl-prism-chip-dot" aria-hidden="true" />}
            <Clock className="h-3.5 w-3.5" />
            <span>Newest</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadExplore(sort)}
            className="nl-prism-btn inline-flex min-h-[44px] sm:min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-slate-800"
            aria-label="Refresh gallery"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50/95 px-4 py-3 text-xs font-medium text-rose-900">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="nl-prism-surface flex min-h-[280px] items-center justify-center gap-2 rounded-2xl text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          <span>Loading Explore gallery...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="nl-prism-surface flex min-h-[280px] flex-col items-center justify-center rounded-2xl border-dashed p-8 text-center">
          <Compass className="mb-3 h-9 w-9 text-sky-700/70" />
          <p className="text-sm font-bold text-slate-900">Explore is waiting for its first artwork</p>
          <p className="mt-1.5 max-w-md text-xs text-slate-600">
            Generate an image and enable Publish to Explore to share it with the community.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-start">
          {items.map((item) => {
            const myRating = userRatings[item.id] || 0;
            const activeHover = hoverRating[item.id] || 0;
            const displayedStars = activeHover || myRating;
            const isRatingBusy = ratingBusyId === item.id;
            const isRatingExpanded = activeRatingCardId === item.id;
            const isCopied = copiedId === item.id;
            const hasValidDims = Number(item.width) > 0 && Number(item.height) > 0;
            const rawAspect = hasValidDims ? item.width / item.height : 1;
            const clampedAspect = Math.min(1.78, Math.max(0.62, rawAspect));
            const useContainFit = !hasValidDims || rawAspect < 0.62 || rawAspect > 1.78;

            return (
              <article
                key={item.id}
                className="nl-prism-surface nl-prism-interactive min-w-0 flex flex-col overflow-hidden rounded-2xl transition hover:border-sky-500/40"
              >
                {/* Clean Artwork Stage (preserves real artwork aspect ratio) */}
                <button
                  type="button"
                  onClick={() => onOpenLightbox(item.imageUrl, item.prompt)}
                  aria-label={`View artwork by ${item.authorName}`}
                  style={{ aspectRatio: String(clampedAspect) }}
                  className="group relative w-full max-h-[70dvh] cursor-pointer overflow-hidden bg-slate-100"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.prompt}
                    loading="lazy"
                    className={`h-full w-full ${
                      useContainFit ? 'object-contain' : 'object-cover'
                    } transition duration-300 group-hover:scale-[1.02]`}
                  />
                  {item.featured && (
                    <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-white/95 px-2 py-0.5 text-[10px] font-bold text-amber-900 shadow-sm sm:backdrop-blur-md">
                      <Award className="h-3 w-3 text-amber-600" />
                      <span>Featured</span>
                    </span>
                  )}
                </button>

                {/* Compact Footer Bar (No inline prompt clutter) */}
                <div className="border-t border-slate-900/8 bg-white/80 sm:bg-white/60 px-2.5 py-2 sm:px-3 sm:py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                    {/* Left: Creator + Compact Rating Trigger */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                        <User className="h-3 w-3 shrink-0 text-sky-700" />
                        <span className="truncate">{item.authorName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveRatingCardId((prev) => (prev === item.id ? null : item.id))
                        }
                        aria-expanded={isRatingExpanded}
                        aria-label={`Rate artwork by ${item.authorName}`}
                        className="mt-0.5 inline-flex cursor-pointer items-center gap-1 rounded-md px-1 py-0.5 text-[11px] text-slate-700 transition hover:bg-slate-900/5 hover:text-slate-950"
                      >
                        {isRatingBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin text-sky-600" />
                        ) : (
                          <Star
                            className={`h-3 w-3 ${
                              myRating > 0 || item.avgRating > 0
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-400'
                            }`}
                          />
                        )}
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {item.avgRating > 0 ? item.avgRating.toFixed(1) : 'Rate'}
                        </span>
                        <span className="text-[10px] text-slate-500 tabular-nums">
                          ({item.starsCount})
                        </span>
                      </button>
                    </div>

                    {/* Right: 2 Crisp Crystal Buttons (Copy & Expand) */}
                    <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt(item)}
                        aria-label="Copy prompt"
                        title="Copy prompt"
                        className="nl-prism-btn inline-flex min-h-[44px] sm:min-h-[34px] cursor-pointer items-center gap-1 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-[10.5px] sm:text-[11px] font-semibold text-slate-800"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{isCopied ? 'Copied' : 'Copy'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedItemId(item.id)}
                        aria-label="Expand full prompt"
                        title="Expand prompt"
                        className="nl-prism-btn-sky inline-flex min-h-[44px] sm:min-h-[34px] cursor-pointer items-center gap-1 rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 text-[10.5px] sm:text-[11px] font-bold"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                        <span>Expand</span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Interactive 1–5 Star Rating Bar (toggled cleanly inside footer) */}
                  {isRatingExpanded && (
                    <div
                      className="mt-2 flex items-center justify-between gap-2 border-t border-slate-900/10 pt-2"
                      onMouseLeave={() =>
                        setHoverRating((prev) => {
                          const next = { ...prev };
                          delete next[item.id];
                          return next;
                        })
                      }
                    >
                      <span className="text-[10px] font-semibold text-slate-600">
                        {myRating > 0 ? `Your rating: ${myRating}/5` : 'Rate 1–5'}
                      </span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((starVal) => {
                          const filled = starVal <= displayedStars;
                          return (
                            <button
                              key={starVal}
                              type="button"
                              disabled={isRatingBusy}
                              onMouseEnter={() =>
                                setHoverRating((prev) => ({ ...prev, [item.id]: starVal }))
                              }
                              onClick={() => void handleRate(item, starVal)}
                              aria-label={`Rate ${starVal} out of 5 stars`}
                              className="cursor-pointer rounded p-1 text-slate-400 transition hover:scale-110 hover:text-amber-500 disabled:opacity-50"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  filled ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Crystal Light Prompt Viewer Modal */}
      {expandedItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-nl-skin="prism-crystal-light"
            role="dialog"
            aria-modal="true"
            aria-label="Prompt details"
            dir="ltr"
            className="fixed inset-0 z-[10500] flex items-center justify-center bg-slate-900/60 px-2.5 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] sm:p-4 sm:backdrop-blur-md"
            onClick={() => setExpandedItemId(null)}
          >
            <div
              className="nl-prism-surface flex max-h-full sm:max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl sm:rounded-3xl text-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 bg-white/55 px-5 py-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
                    <User className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-slate-900">
                      {expandedItem.authorName}
                    </h3>
                    <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {expandedItem.width}x{expandedItem.height}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedItemId(null)}
                  aria-label="Close prompt viewer"
                  className="nl-prism-btn flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-700 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="nl-prism-scroll flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
                {/* Preview Strip */}
                <button
                  type="button"
                  onClick={() => {
                    onOpenLightbox(expandedItem.imageUrl, expandedItem.prompt);
                    setExpandedItemId(null);
                  }}
                  className="nl-prism-frame group relative block w-full cursor-pointer overflow-hidden rounded-2xl"
                >
                  <img
                    src={expandedItem.imageUrl}
                    alt={expandedItem.prompt}
                    className="max-h-60 w-full object-contain transition duration-300 group-hover:scale-[1.01]"
                  />
                </button>

                {/* Full Prompt Text */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Prompt
                  </span>
                  <div className="nl-prism-well rounded-2xl p-3.5">
                    <p
                      dir="auto"
                      className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-900"
                    >
                      {expandedItem.prompt}
                    </p>
                  </div>
                </div>

                {/* Interactive 1–5 Star Rating */}
                <div className="nl-prism-well flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700">Community Rating</span>
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {expandedItem.avgRating > 0 ? expandedItem.avgRating.toFixed(1) : '--'}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      ({expandedItem.starsCount})
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-1"
                    onMouseLeave={() =>
                      setHoverRating((prev) => {
                        const next = { ...prev };
                        delete next[expandedItem.id];
                        return next;
                      })
                    }
                  >
                    {[1, 2, 3, 4, 5].map((starVal) => {
                      const activeStars =
                        hoverRating[expandedItem.id] || userRatings[expandedItem.id] || 0;
                      const filled = starVal <= activeStars;
                      return (
                        <button
                          key={starVal}
                          type="button"
                          disabled={ratingBusyId === expandedItem.id}
                          onMouseEnter={() =>
                            setHoverRating((prev) => ({
                              ...prev,
                              [expandedItem.id]: starVal,
                            }))
                          }
                          onClick={() => void handleRate(expandedItem, starVal)}
                          aria-label={`Rate ${starVal} out of 5 stars`}
                          className="cursor-pointer rounded p-1 text-slate-400 transition hover:scale-110 hover:text-amber-500 disabled:opacity-50"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              filled ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-900/10 bg-white/55 px-5 py-3.5">
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(expandedItem)}
                  className="nl-prism-btn inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-slate-900"
                >
                  {copiedId === expandedItem.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Prompt</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onTryPrompt(expandedItem.prompt);
                    setExpandedItemId(null);
                  }}
                  className="nl-prism-cta inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Use in Studio</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

export default ExploreGalleryTab;
