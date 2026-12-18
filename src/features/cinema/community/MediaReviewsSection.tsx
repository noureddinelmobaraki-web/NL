import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Star,
  ThumbsUp,
  MessageSquare,
  EyeOff,
  Eye,
  Trash2,
  Pencil,
  Send,
  LogIn,
  ShieldCheck,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useAuthActionsOptional, useAuthSessionOptional } from '../../../context/AuthContext';
import { isAdmin } from '../../../config/admin';
import { HalfStarDisplay, HalfStarPicker } from './HalfStarRating';
import {
  deleteReview,
  fetchReviewsBundle,
  toggleReviewLike,
  upsertReview,
  type CommunityHub,
  type MediaReviewItem,
  type MediaReviewsBundle,
} from './mediaReviewsService';

const HISTOGRAM_BUCKETS = [
  '0.5',
  '1.0',
  '1.5',
  '2.0',
  '2.5',
  '3.0',
  '3.5',
  '4.0',
  '4.5',
  '5.0',
] as const;

const PAGE_SIZE = 10;
const MAX_BODY_CHARS = 1000;

function formatRelativeDate(iso: string, isAr: boolean): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return isAr ? 'الآن' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isAr ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isAr ? `منذ ${diffHr} س` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return isAr ? `منذ ${diffDay} ي` : `${diffDay}d ago`;
  try {
    return new Date(iso).toLocaleDateString(isAr ? 'ar' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export interface MediaReviewsSectionProps {
  hub: CommunityHub;
  itemId: string | number;
  mediaType: 'movie' | 'tv';
  currentLang: string;
}

export const MediaReviewsSection: React.FC<MediaReviewsSectionProps> = ({
  hub,
  itemId,
  mediaType,
  currentLang,
}) => {
  const authSession = useAuthSessionOptional();
  const authActions = useAuthActionsOptional();
  const user = authSession?.user ?? null;
  const admin = isAdmin(user?.email);
  const isAr = currentLang === 'ar';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activated, setActivated] = useState(false);
  const [bundle, setBundle] = useState<MediaReviewsBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Composer state
  const [rating, setRating] = useState<number>(0);
  const [body, setBody] = useState<string>('');
  const [containsSpoiler, setContainsSpoiler] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  // Local spoiler reveals & in-flight like guards
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(() => new Set());
  const likingSetRef = useRef<Set<string>>(new Set());

  const itemKey = `${hub}::${String(itemId)}::${mediaType}`;

  // Reset cleanly when switching to a different title
  useEffect(() => {
    setActivated(false);
    setBundle(null);
    setLoading(false);
    setLoadingMore(false);
    setErrorMsg(null);
    setRating(0);
    setBody('');
    setContainsSpoiler(false);
    setRevealedSpoilers(new Set());
  }, [itemKey]);

  // Strict lazy loading: only trigger fetch once the Reviews section approaches viewport
  useEffect(() => {
    if (activated) return undefined;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setActivated(true);
          observer.disconnect();
        }
      },
      { rootMargin: '180px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [activated, itemKey]);

  const applyBundle = useCallback((next: MediaReviewsBundle) => {
    setBundle(next);
    if (next.my_review) {
      setRating(next.my_review.rating);
      setBody(next.my_review.body ?? '');
      setContainsSpoiler(next.my_review.contains_spoiler);
    } else {
      setRating(0);
      setBody('');
      setContainsSpoiler(false);
    }
  }, []);

  const loadReviews = useCallback(
    async (force = false) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchReviewsBundle(hub, itemId, mediaType, PAGE_SIZE, 0, {
          force,
        });
        applyBundle(res);
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to load community reviews.',
        );
      } finally {
        setLoading(false);
      }
    },
    [hub, itemId, mediaType, applyBundle],
  );

  useEffect(() => {
    if (!activated) return undefined;
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    void fetchReviewsBundle(hub, itemId, mediaType, PAGE_SIZE, 0)
      .then((res) => {
        if (!cancelled) applyBundle(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load community reviews.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activated, hub, itemId, mediaType, user?.id, applyBundle]);

  const maxBucketCount = useMemo(() => {
    if (!bundle) return 1;
    let maxVal = 1;
    for (const bucket of HISTOGRAM_BUCKETS) {
      const count = bundle.stats.histogram[bucket] ?? 0;
      if (count > maxVal) maxVal = count;
    }
    return maxVal;
  }, [bundle]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      authActions?.openAuthModal();
      return;
    }
    if (rating < 0.5) {
      setErrorMsg(
        isAr ? 'اختر تقييماً بالنجوم أولاً.' : 'Please select a star rating first.',
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const updated = await upsertReview({
        userId: user.id,
        hub,
        itemId,
        mediaType,
        rating,
        body,
        containsSpoiler,
      });
      applyBundle(updated);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!user || deleting) return;
    setDeleting(true);
    setDeletingReviewId(reviewId);
    setErrorMsg(null);
    try {
      const updated = await deleteReview(reviewId, hub, itemId, mediaType);
      applyBundle(updated);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete review.');
    } finally {
      setDeleting(false);
      setDeletingReviewId(null);
    }
  };

  const handleToggleLike = async (review: MediaReviewItem) => {
    if (!user) {
      authActions?.openAuthModal();
      return;
    }
    if (likingSetRef.current.has(review.id)) return;
    likingSetRef.current.add(review.id);

    const prevLiked = review.liked_by_me;
    const delta = prevLiked ? -1 : 1;

    setBundle((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        reviews: prev.reviews.map((r) =>
          r.id === review.id
            ? {
                ...r,
                liked_by_me: !prevLiked,
                likes_count: Math.max(0, r.likes_count + delta),
              }
            : r,
        ),
      };
    });

    try {
      await toggleReviewLike(review.id, user.id, prevLiked, hub, itemId, mediaType);
    } catch {
      // Revert optimistic update on failure
      setBundle((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          reviews: prev.reviews.map((r) =>
            r.id === review.id
              ? {
                  ...r,
                  liked_by_me: prevLiked,
                  likes_count: Math.max(0, r.likes_count - delta),
                }
              : r,
          ),
        };
      });
    } finally {
      likingSetRef.current.delete(review.id);
    }
  };

  const handleLoadMore = async () => {
    if (!bundle || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = await fetchReviewsBundle(
        hub,
        itemId,
        mediaType,
        PAGE_SIZE,
        bundle.reviews.length,
      );
      setBundle((prev) => {
        if (!prev) return nextPage;
        const existingIds = new Set(prev.reviews.map((r) => r.id));
        const merged = [
          ...prev.reviews,
          ...nextPage.reviews.filter((r) => !existingIds.has(r.id)),
        ];
        return {
          ...prev,
          stats: nextPage.stats,
          reviews: merged,
        };
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const stats = bundle?.stats ?? { total_count: 0, avg_rating: 0, histogram: {} };
  const reviews = bundle?.reviews ?? [];
  const myReview = bundle?.my_review ?? null;
  const hasMore = reviews.length < stats.total_count;

  return (
    <section
      ref={containerRef}
      aria-label={isAr ? 'مراجعات وتقييمات المجتمع' : 'Community Reviews and Ratings'}
      className="flex flex-col gap-4 pt-4 border-t border-white/12"
    >
      {/* Header & Letterboxd-Inspired 10-Bar Rating Histogram */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white/[0.05] border border-white/15 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <MessageSquare size={14} className="text-rose-400 shrink-0" />
            <h4 className="text-[11px] font-extrabold text-white/75 uppercase tracking-widest">
              {isAr ? 'تقييمات ومراجعات المجتمع' : 'Community Ratings & Reviews'}
            </h4>
          </div>

          <div className="flex items-baseline gap-2.5">
            <div className="inline-flex items-center gap-1.5">
              <Star size={20} className="text-amber-400 fill-amber-400 shrink-0" />
              <span className="text-2xl sm:text-3xl font-black text-white tabular-nums tracking-tight">
                {stats.total_count > 0 ? stats.avg_rating.toFixed(1) : '—'}
              </span>
              <span className="text-xs font-bold text-white/45">/ 5.0</span>
            </div>
            <span className="text-xs font-semibold text-white/60 tabular-nums">
              {stats.total_count === 1
                ? isAr
                  ? 'تقييم واحد'
                  : '1 rating'
                : isAr
                  ? `${stats.total_count.toLocaleString()} تقييم`
                  : `${stats.total_count.toLocaleString()} ratings`}
            </span>
          </div>
        </div>

        {/* 10-Bar Half-Star Distribution Histogram (0.5 -> 5.0) */}
        <div className="flex flex-col gap-1.5 sm:items-end" dir="ltr">
          <div
            className="flex items-end gap-1 h-12 px-2 py-1 rounded-xl bg-black/25 border border-white/10"
            aria-label="Rating distribution histogram"
          >
            {HISTOGRAM_BUCKETS.map((bucket) => {
              const count = stats.histogram[bucket] ?? 0;
              const pct =
                stats.total_count > 0
                  ? Math.max(count > 0 ? 14 : 6, Math.round((count / maxBucketCount) * 100))
                  : 8;
              return (
                <div
                  key={bucket}
                  title={`${bucket} stars · ${count}`}
                  className="w-3 sm:w-3.5 h-full rounded-sm bg-white/10 flex items-end overflow-hidden"
                >
                  <div
                    className={`w-full rounded-t-sm transition-all duration-300 ${
                      count > 0 ? 'bg-amber-400/85' : 'bg-white/15'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between w-full px-1 text-[9.5px] font-bold text-white/45 tabular-nums">
            <span>0.5</span>
            <span>2.5</span>
            <span>5.0</span>
          </div>
        </div>
      </div>

      {/* Lazy Trigger Placeholder before Intersection */}
      {!activated ? (
        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3">
          <span className="text-xs text-white/65 font-medium">
            {isAr
              ? 'قم بالتمرير أو اضغط لتحميل مراجعات المجتمع.'
              : 'Scroll or tap to load community ratings and reviews.'}
          </span>
          <button
            type="button"
            onClick={() => setActivated(true)}
            className="lg-cinema-action-pill px-4 py-1.5 text-xs font-bold text-white cursor-pointer shrink-0"
          >
            {isAr ? 'عرض المراجعات' : 'Load Reviews'}
          </button>
        </div>
      ) : (
        <>
          {/* Review Composer (Authenticated) or Sign-In CTA (Guest) */}
          {user ? (
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="p-4 rounded-2xl bg-white/[0.05] border border-white/15 backdrop-blur-xl flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                  <span className="text-xs font-extrabold text-white/90">
                    {myReview
                      ? isAr
                        ? 'مراجعتك المنشورة'
                        : 'Your Review'
                      : isAr
                        ? 'أضف تقييمك ومراجعتك'
                        : 'Rate & Write a Review'}
                  </span>
                </div>
                <HalfStarPicker
                  value={rating}
                  onChange={(next) => {
                    setRating(next);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  disabled={submitting || deleting}
                />
              </div>

              <div className="relative">
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value.slice(0, MAX_BODY_CHARS))}
                  maxLength={MAX_BODY_CHARS}
                  rows={3}
                  disabled={submitting || deleting}
                  placeholder={
                    isAr
                      ? 'شارك رأيك حول العمل (اختياري)...'
                      : 'Share your thoughts about this title (optional)...'
                  }
                  className="w-full rounded-xl bg-black/35 border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-amber-400/60 resize-y min-h-[78px] leading-relaxed"
                />
                <span className="absolute bottom-2 end-3 text-[10px] font-bold text-white/45 tabular-nums pointer-events-none">
                  {body.length} / {MAX_BODY_CHARS}
                </span>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-500/12 border border-rose-400/30 text-rose-200"
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <AlertCircle size={15} className="text-rose-300 shrink-0 mt-0.5" />
                    <span className="text-xs font-semibold leading-snug">{errorMsg}</span>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void loadReviews(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-[11px] font-bold text-white transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                    <span>{isAr ? 'إعادة المحاولة' : 'Retry'}</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setContainsSpoiler((prev) => !prev)}
                  aria-pressed={containsSpoiler}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                    containsSpoiler
                      ? 'bg-amber-500/25 border-amber-400/55 text-amber-200'
                      : 'bg-white/5 border-white/15 text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {containsSpoiler ? <EyeOff size={13} /> : <Eye size={13} />}
                  <span>
                    {isAr ? 'يحتوي على حرق' : 'Contains Spoiler'}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  {myReview && (
                    <button
                      type="button"
                      disabled={deleting || submitting}
                      onClick={() => void handleDelete(myReview.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200 transition cursor-pointer disabled:opacity-50"
                    >
                      {deleting ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                      <span>{isAr ? 'حذف' : 'Delete'}</span>
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || deleting || rating < 0.5}
                    className="lg-cinema-primary-pill px-4 py-2 text-xs font-black text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : myReview ? (
                      <Pencil size={13} />
                    ) : (
                      <Send size={13} />
                    )}
                    <span>
                      {myReview
                        ? isAr
                          ? 'تحديث المراجعة'
                          : 'Update Review'
                        : isAr
                          ? 'نشر المراجعة'
                          : 'Post Review'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/12 backdrop-blur-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-white/8 border border-white/15 flex items-center justify-center text-amber-300 shrink-0">
                  <LogIn size={15} />
                </span>
                <div className="flex flex-col">
                  <span className="text-xs sm:text-sm font-extrabold text-white">
                    {isAr
                      ? 'سجل الدخول للتقييم وكتابة مراجعة'
                      : 'Sign in to rate and write a review'}
                  </span>
                  <span className="text-[11px] text-white/55">
                    {isAr
                      ? 'تقييمات نصف نجمة ومراجعات محفوظة في حسابك.'
                      : 'Half-star ratings and reviews synced with your account.'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => authActions?.openAuthModal()}
                className="lg-cinema-primary-pill px-4 py-2 text-xs font-black text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <LogIn size={13} />
                <span>{isAr ? 'تسجيل الدخول' : 'Sign In'}</span>
              </button>
            </div>
          )}

          {!user && errorMsg && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-500/12 border border-rose-400/30 text-rose-200"
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <AlertCircle size={15} className="text-rose-300 shrink-0 mt-0.5" />
                <span className="text-xs font-semibold leading-snug">{errorMsg}</span>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadReviews(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-[11px] font-bold text-white transition cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                <span>{isAr ? 'إعادة المحاولة' : 'Retry'}</span>
              </button>
            </div>
          )}

          {/* Public Reviews Feed */}
          {loading && !bundle ? (
            <div className="flex flex-col gap-2.5">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="h-24 rounded-2xl bg-white/[0.04] border border-white/10 animate-pulse"
                />
              ))}
            </div>
          ) : reviews.length === 0 ? (
            <div className="py-7 px-4 rounded-2xl bg-white/[0.03] border border-white/10 text-center flex flex-col items-center gap-1.5">
              <MessageSquare size={20} className="text-white/35" />
              <p className="text-xs font-semibold text-white/55">
                {isAr
                  ? 'لا توجد مراجعات بعد. كن أول من يشارك رأيه.'
                  : 'No reviews yet. Be the first to rate and share your thoughts.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {reviews.map((review) => {
                const isOwn = Boolean(user && review.user_id === user.id);
                const isSpoilerHidden =
                  review.contains_spoiler && !revealedSpoilers.has(review.id);
                const initial = (review.display_name || 'N').charAt(0).toUpperCase();

                return (
                  <article
                    key={review.id}
                    className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-white/10 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
                          {review.avatar_url ? (
                            <img
                              src={review.avatar_url}
                              alt={review.display_name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xs font-black text-white/85">
                              {initial}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-xs font-extrabold text-white truncate">
                            {review.display_name}
                          </span>
                          <span className="text-[10.5px] text-white/45 tabular-nums">
                            {formatRelativeDate(review.created_at, isAr)}
                          </span>
                        </div>
                      </div>

                      <HalfStarDisplay rating={review.rating} size={13} showNumeric />
                    </div>

                    {review.body && (
                      <div className="relative">
                        <p
                          className={`text-xs sm:text-sm text-white/85 leading-relaxed whitespace-pre-line break-words select-text transition ${
                            isSpoilerHidden ? 'blur-md select-none opacity-45' : ''
                          }`}
                        >
                          {review.body}
                        </p>

                        {isSpoilerHidden && (
                          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-slate-950/55 backdrop-blur-md border border-amber-400/25">
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedSpoilers((prev) => {
                                  const next = new Set(prev);
                                  next.add(review.id);
                                  return next;
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-bold text-amber-200 transition cursor-pointer"
                            >
                              <Eye size={13} />
                              <span>{isAr ? 'إظهار الحرق' : 'Reveal Spoiler'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1 border-t border-white/8">
                      <button
                        type="button"
                        data-compact-touch="true"
                        onClick={() => void handleToggleLike(review)}
                        aria-pressed={review.liked_by_me}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer tabular-nums ${
                          review.liked_by_me
                            ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                            : 'bg-white/5 border-white/10 text-white/65 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <ThumbsUp size={12} />
                        <span>{review.likes_count}</span>
                      </button>

                      {(isOwn || admin) && (
                        <button
                          type="button"
                          data-compact-touch="true"
                          disabled={deleting}
                          onClick={() => void handleDelete(review.id)}
                          aria-label={
                            !isOwn && admin
                              ? isAr
                                ? 'حذف المراجعة (إدارة)'
                                : 'Admin Delete review'
                              : isAr
                                ? 'حذف المراجعة'
                                : 'Delete review'
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer disabled:opacity-50 ${
                            !isOwn && admin
                              ? 'bg-rose-500/15 border border-rose-400/35 text-rose-200 hover:bg-rose-500/30'
                              : 'text-rose-300/80 hover:text-rose-200 hover:bg-rose-500/15'
                          }`}
                        >
                          {deletingReviewId === review.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Trash2 size={12} />
                          )}
                          <span>
                            {!isOwn && admin
                              ? isAr
                                ? 'حذف (إدارة)'
                                : 'Admin Delete'
                              : isAr
                                ? 'حذف'
                                : 'Delete'}
                          </span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}

              {hasMore && (
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                  className="lg-cinema-action-pill self-center px-5 py-2 text-xs font-extrabold text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loadingMore && <Loader2 size={13} className="animate-spin" />}
                  <span>{isAr ? 'تحميل المزيد من المراجعات' : 'Load More Reviews'}</span>
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};
