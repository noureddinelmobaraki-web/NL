import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Check,
  Clock,
  Copy,
  Download,
  Film,
  Play,
  RefreshCw,
  Search,
  Star,
  User,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  fetchExploreVideos,
  loadLocalVideoExploreRatings,
  rateExploreVideo,
} from '../services/aiVideoExploreClient';
import type {
  AiVideoExploreSortMode,
  VaultVideoRecord,
} from '../types/aiVideo.types';

export interface AiVideoExploreTabProps {
  userId?: string;
  refreshSignal?: number;
  onRemixPrompt?: (record: VaultVideoRecord) => void;
}

function supportsHoverPreview(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

interface VideoCardProps {
  item: VaultVideoRecord;
  userRating: number;
  isRatingBusy: boolean;
  copiedId: string | null;
  onOpenLightbox: (item: VaultVideoRecord) => void;
  onRate: (item: VaultVideoRecord, rating: number) => void;
  onCopyPrompt: (item: VaultVideoRecord) => void;
  onRemixPrompt?: (item: VaultVideoRecord) => void;
}

const ExploreVideoCard: React.FC<VideoCardProps> = ({
  item,
  userRating,
  isRatingBusy,
  copiedId,
  onOpenLightbox,
  onRate,
  onCopyPrompt,
  onRemixPrompt,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hoveredStar, setHoveredStar] = useState<number>(0);

  const handleMouseEnter = () => {
    if (!supportsHoverPreview()) return;
    const el = videoRef.current;
    if (!el) return;
    void el.play().catch(() => {
      // Ignore autoplay restriction errors on hover preview
    });
  };

  const handleMouseLeave = () => {
    const el = videoRef.current;
    if (!el) return;
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Ignore video reset errors before metadata loads
    }
  };

  const activeStarDisplay = hoveredStar || userRating;

  return (
    <article className="nl-studio-glass-surface rounded-2xl border border-white/12 bg-black/45 overflow-hidden flex flex-col transition-colors hover:border-indigo-400/35">
      {/* Video Preview Frame — preload="metadata" only, no simultaneous autoplay */}
      <button
        type="button"
        onClick={() => onOpenLightbox(item)}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        aria-label={`تشغيل الفيديو: ${item.prompt || item.modelTitleAr}`}
        className="group relative aspect-video w-full bg-black overflow-hidden cursor-pointer text-right block"
      >
        <video
          ref={videoRef}
          src={item.videoUrl}
          preload="metadata"
          playsInline
          muted
          loop
          className="w-full h-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

        {/* Center Play Indicator */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="w-11 h-11 rounded-full bg-black/55 border border-white/25 text-white flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
            <Play className="w-4 h-4 fill-current translate-x-[-1px]" />
          </span>
        </div>

        {/* Top Badges */}
        <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 flex items-center justify-between gap-2">
          {item.featured ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/25 border border-amber-300/45 text-[10px] font-extrabold text-amber-100">
              <Award className="w-3 h-3 text-amber-300" />
              <span>مميز</span>
            </span>
          ) : (
            <span />
          )}

          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/65 border border-white/15 text-[10px] font-bold text-indigo-100">
            <span>
              {item.durationSec}s · {item.aspectRatio}
            </span>
            {item.syncAudio && <Volume2 className="w-3 h-3 text-emerald-300" />}
          </span>
        </div>
      </button>

      {/* Card Footer */}
      <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white/90 truncate">
              <User className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
              <span className="truncate">{item.authorName || 'مبدع NL'}</span>
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-400/25 text-indigo-200 truncate max-w-[140px]">
              {item.modelTitleAr}
            </span>
          </div>

          <p className="text-[11px] text-white/70 line-clamp-2 leading-relaxed min-h-[2rem]">
            {item.prompt || 'مشهد فيديو سينمائي'}
          </p>
        </div>

        {/* Interactive 1-5 Star Rating Row */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          <div
            className="inline-flex items-center gap-0.5"
            role="group"
            aria-label="تقييم الفيديو بالنجوم"
            onMouseLeave={() => setHoveredStar(0)}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const filled = star <= activeStarDisplay;
              return (
                <button
                  key={star}
                  type="button"
                  disabled={isRatingBusy}
                  onMouseEnter={() => setHoveredStar(star)}
                  onClick={() => onRate(item, star)}
                  aria-label={`تقييم ${star} من 5`}
                  className="p-0.5 cursor-pointer disabled:opacity-50 transition-transform hover:scale-110"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      filled
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-white/35 hover:text-amber-200'
                    }`}
                  />
                </button>
              );
            })}
            <span className="text-[11px] font-bold text-amber-200 mr-1.5">
              {item.avgRating > 0 ? item.avgRating.toFixed(1) : '—'}
            </span>
            <span className="text-[10px] text-white/50">({item.starsCount})</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onCopyPrompt(item)}
              title="نسخ الوصف"
              aria-label="نسخ الوصف"
              className="nl-studio-glass-btn inline-flex items-center justify-center w-8 h-8 rounded-lg text-white/85 hover:text-white cursor-pointer"
            >
              {copiedId === item.id ? (
                <Check className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>

            {onRemixPrompt && (
              <button
                type="button"
                onClick={() => onRemixPrompt(item)}
                className="nl-studio-glass-btn-primary inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-bold text-white cursor-pointer"
              >
                <Wand2 className="w-3 h-3" />
                <span>استخدم</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

export const AiVideoExploreTab: React.FC<AiVideoExploreTabProps> = ({
  userId,
  refreshSignal = 0,
  onRemixPrompt,
}) => {
  const [sort, setSort] = useState<AiVideoExploreSortMode>('top');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [items, setItems] = useState<VaultVideoRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localRatings, setLocalRatings] = useState<Record<string, number>>(() =>
    loadLocalVideoExploreRatings(),
  );
  const [ratingBusyId, setRatingBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<VaultVideoRecord | null>(null);

  const loadItems = useCallback(async (sortMode: AiVideoExploreSortMode) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchExploreVideos(sortMode);
      setItems(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحميل المعرض العام حالياً.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems(sort);
  }, [loadItems, sort, refreshSignal]);

  useEffect(() => {
    if (!lightboxItem) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxItem]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.prompt.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q) ||
        item.modelTitleAr.toLowerCase().includes(q),
    );
  }, [items, searchQuery]);

  const handleCopyPrompt = useCallback((item: VaultVideoRecord) => {
    if (!item.prompt) return;
    void navigator.clipboard?.writeText(item.prompt).catch(() => {});
    setCopiedId(item.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === item.id ? null : prev));
    }, 1800);
  }, []);

  const handleRate = useCallback(
    async (item: VaultVideoRecord, rating: number) => {
      const prevRating = localRatings[item.id] || 0;
      const prevItems = items;

      setRatingBusyId(item.id);
      setLocalRatings((prev) => ({ ...prev, [item.id]: rating }));

      // Optimistic aggregate estimate
      setItems((prev) =>
        prev.map((row) => {
          if (row.id !== item.id) return row;
          const nextCount = prevRating > 0 ? row.starsCount : row.starsCount + 1;
          const prevSum = row.avgRating * row.starsCount;
          const nextSum =
            prevRating > 0 ? prevSum - prevRating + rating : prevSum + rating;
          const nextAvg =
            nextCount > 0 ? Math.round((nextSum / nextCount) * 100) / 100 : rating;
          return { ...row, starsCount: nextCount, avgRating: nextAvg };
        }),
      );

      try {
        const result = await rateExploreVideo({
          videoId: item.id,
          rating,
          userId,
        });
        setLocalRatings((prev) => ({ ...prev, [item.id]: result.userRating }));
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? {
                  ...row,
                  starsCount: result.starsCount,
                  avgRating: result.avgRating,
                }
              : row,
          ),
        );
      } catch {
        setItems(prevItems);
        setLocalRatings((prev) => {
          const restored = { ...prev };
          if (prevRating > 0) restored[item.id] = prevRating;
          else delete restored[item.id];
          return restored;
        });
      } finally {
        setRatingBusyId(null);
      }
    },
    [items, localRatings, userId],
  );

  const lightboxModal =
    lightboxItem && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="عرض الفيديو في المعرض العام"
            dir="rtl"
            onClick={() => setLightboxItem(null)}
            className="fixed inset-0 z-[9600] bg-black/85 backdrop-blur-md flex items-center justify-center px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(12px,env(safe-area-inset-bottom,0px))] sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="nl-studio-glass-panel w-full max-w-4xl max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-[#0b1020]/95 p-4 sm:p-5 space-y-4 text-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-white truncate">
                    <User className="w-4 h-4 text-indigo-300 shrink-0" />
                    <span className="truncate">{lightboxItem.authorName}</span>
                  </span>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-indigo-500/20 border border-indigo-400/35 text-indigo-100">
                    {lightboxItem.modelTitleAr}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-white/10 text-white/85">
                    {lightboxItem.durationSec}s · {lightboxItem.aspectRatio}
                  </span>
                  {lightboxItem.featured && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-300/35 text-amber-200">
                      <Award className="w-3 h-3" />
                      <span>مميز</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  aria-label="إغلاق نافذة الفيديو"
                  className="nl-studio-glass-btn inline-flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 rounded-xl text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                <video
                  key={lightboxItem.videoUrl}
                  src={lightboxItem.videoUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[50dvh] sm:max-h-[56dvh] object-contain"
                />
              </div>

              <div className="space-y-3">
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-1">
                  <div className="text-[11px] font-bold text-indigo-200">وصف المشهد</div>
                  <p className="text-xs sm:text-sm text-white/90 leading-relaxed whitespace-pre-wrap">
                    {lightboxItem.prompt || 'بدون وصف نصي'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyPrompt(lightboxItem)}
                      className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold text-white cursor-pointer"
                    >
                      {copiedId === lightboxItem.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedId === lightboxItem.id ? 'تم نسخ الوصف' : 'نسخ الوصف'}
                      </span>
                    </button>

                    <a
                      href={lightboxItem.videoUrl}
                      download={`nl-explore-video-${lightboxItem.id}.mp4`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>تحميل MP4</span>
                    </a>
                  </div>

                  {onRemixPrompt && (
                    <button
                      type="button"
                      onClick={() => {
                        onRemixPrompt(lightboxItem);
                        setLightboxItem(null);
                      }}
                      className="nl-studio-glass-btn-primary inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-extrabold text-white cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>استخدم في الاستوديو</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <section className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSort('top')}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              sort === 'top'
                ? 'nl-studio-glass-btn-primary text-white shadow-md'
                : 'nl-studio-glass-btn text-white/75 hover:text-white'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>الأعلى تقييماً</span>
          </button>

          <button
            type="button"
            onClick={() => setSort('recent')}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              sort === 'recent'
                ? 'nl-studio-glass-btn-primary text-white shadow-md'
                : 'nl-studio-glass-btn text-white/75 hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>الأحدث</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial sm:min-w-[280px]">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-white/50 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالوصف أو المبدع أو المحرك..."
              aria-label="البحث في المعرض العام للفيديوهات"
              className="w-full h-11 sm:h-9 pr-9 pl-3 rounded-xl bg-black/40 border border-white/12 text-base sm:text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-indigo-400/50"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadItems(sort)}
            disabled={loading}
            aria-label="تحديث المعرض العام"
            className="nl-studio-glass-btn inline-flex items-center justify-center w-9 h-9 rounded-xl text-white cursor-pointer shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Content States */}
      {errorMsg ? (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-6 text-center space-y-3">
          <p className="text-xs font-bold text-rose-100">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadItems(sort)}
            className="nl-studio-glass-btn h-8 px-4 rounded-xl text-xs font-bold text-white cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-white/10 bg-white/[0.04] overflow-hidden animate-pulse"
            >
              <div className="aspect-video bg-white/[0.06]" />
              <div className="p-3.5 space-y-2">
                <div className="h-3.5 w-2/3 rounded bg-white/10" />
                <div className="h-3 w-full rounded bg-white/[0.07]" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-black/35 p-10 text-center space-y-2.5">
          <Film className="w-8 h-8 text-indigo-300/75 mx-auto" />
          <div className="text-sm font-extrabold text-white">
            {searchQuery.trim()
              ? 'لا توجد نتائج مطابقة لبحثك في المعرض العام'
              : 'المعرض العام للفيديوهات لا يحتوي على أعمال منشورة بعد'}
          </div>
          <p className="text-xs text-white/60 max-w-md mx-auto">
            قم بتوليد مشهد سينمائي واضغط على «نشر في المعرض العام» لمشاركته مع المجتمع وإظهاره هنا.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
            <ExploreVideoCard
              key={item.id}
              item={item}
              userRating={localRatings[item.id] || 0}
              isRatingBusy={ratingBusyId === item.id}
              copiedId={copiedId}
              onOpenLightbox={setLightboxItem}
              onRate={(record, rating) => void handleRate(record, rating)}
              onCopyPrompt={handleCopyPrompt}
              onRemixPrompt={onRemixPrompt}
            />
          ))}
        </div>
      )}

      {lightboxModal}
    </section>
  );
};
