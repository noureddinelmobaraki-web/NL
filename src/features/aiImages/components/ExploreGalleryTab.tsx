/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Public Explore Gallery Tab (`Explore / المعرض`):
 * Displays published community artworks with creator name, published prompt,
 * 1-click Copy Prompt & «جرّب نفس البرومبت», interactive 1–5 Star rating,
 * and sort filters (`الأعلى تقييماً` / `الأحدث`).
 */

import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Compass,
  Copy,
  Loader2,
  RefreshCw,
  Star,
  User,
  Wand2,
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
  const [hoverRating, setHoverRating] = useState<Record<string, number>>({});
  const [userRatings, setUserRatings] = useState<Record<string, number>>(() =>
    loadLocalExploreRatings(),
  );

  const loadExplore = async (targetSort: ExploreSortMode) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchExploreGallery(targetSort);
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل المعرض العام.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExplore(sort);
  }, [sort, refreshSignal]);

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إرسال تقييمك.');
    } finally {
      setRatingBusyId(null);
    }
  };

  return (
    <div dir="rtl" className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#09090b] p-3.5">
        <div className="flex items-center gap-2.5">
          <Compass className="h-4 w-4 text-white" />
          <div>
            <h2 className="text-sm font-bold text-white">معرض المجتمع — Explore</h2>
            <p className="text-[11px] text-zinc-400">
              استكشف الأعمال المنشورة، انسخ البرومبت، جرّبه فوراً، وقيّم الأعمال بالنجوم.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSort('top')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              sort === 'top'
                ? 'bg-white text-black'
                : 'border border-white/10 bg-black text-zinc-300 hover:border-white/30 hover:text-white'
            }`}
          >
            <Star className="h-3.5 w-3.5" />
            <span>الأعلى تقييماً</span>
          </button>

          <button
            type="button"
            onClick={() => setSort('recent')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              sort === 'recent'
                ? 'bg-white text-black'
                : 'border border-white/10 bg-black text-zinc-300 hover:border-white/30 hover:text-white'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>الأحدث</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadExplore(sort)}
            className="rounded-xl border border-white/15 bg-black p-2 text-zinc-300 transition hover:border-white hover:text-white disabled:opacity-50"
            aria-label="تحديث المعرض"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-white/20 bg-[#09090b] px-4 py-3 text-xs text-zinc-200">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="flex min-h-[280px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#09090b] text-xs text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-white" />
          <span>جاري تحميل أعمال المعرض...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#09090b] p-8 text-center">
          <Compass className="mb-3 h-9 w-9 text-zinc-500" />
          <p className="text-sm font-bold text-white">المعرض العام بانتظار أول عمل منشور</p>
          <p className="mt-1.5 max-w-md text-xs text-zinc-400">
            أنشئ صورتك الأولى ثم فعّل خيار «نشر في المعرض» لتظهر هنا مع البرومبت والتقييمات.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const myRating = userRatings[item.id] || 0;
            const activeHover = hoverRating[item.id] || 0;
            const displayedStars = activeHover || myRating;
            const isRatingBusy = ratingBusyId === item.id;

            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#09090b] transition hover:border-white/25"
              >
                <button
                  type="button"
                  onClick={() => onOpenLightbox(item.imageUrl, item.prompt)}
                  className="group relative aspect-square w-full overflow-hidden bg-black"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.prompt}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                  {item.featured && (
                    <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-black shadow-lg">
                      <Award className="h-3 w-3" />
                      <span>عمل مميز</span>
                    </span>
                  )}
                </button>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
                        <User className="h-3 w-3 text-zinc-500" />
                        <span className="truncate">{item.authorName}</span>
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500">
                        {item.width}×{item.height}
                      </span>
                    </div>

                    <p className="line-clamp-3 rounded-xl border border-white/10 bg-black/80 p-2.5 text-xs leading-relaxed text-zinc-200">
                      {item.prompt}
                    </p>
                  </div>

                  <div className="space-y-3 border-t border-white/10 pt-3">
                    {/* Interactive 1–5 Star Rating */}
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-1"
                        onMouseLeave={() =>
                          setHoverRating((prev) => {
                            const next = { ...prev };
                            delete next[item.id];
                            return next;
                          })
                        }
                      >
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
                              aria-label={`تقييم ${starVal} نجوم`}
                              className="rounded p-0.5 text-zinc-400 transition hover:scale-110 hover:text-white disabled:opacity-50"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  filled ? 'fill-white text-white' : 'text-zinc-600'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                        {isRatingBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                        ) : (
                          <>
                            <span className="font-mono font-bold text-white">
                              {item.avgRating > 0 ? item.avgRating.toFixed(1) : '—'}
                            </span>
                            <span className="text-zinc-500">({item.starsCount})</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Prompt Actions */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onTryPrompt(item.prompt)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-black transition hover:bg-zinc-200"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        <span>جرّب نفس البرومبت</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(item.prompt).catch(() => {});
                          setCopiedId(item.id);
                          setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-white hover:text-white"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-3.5 w-3.5 text-white" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === item.id ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ExploreGalleryTab;
