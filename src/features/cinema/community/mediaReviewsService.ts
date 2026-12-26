import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import type { CinemaHubId } from '../progress/progressStore';

export type CommunityHub = CinemaHubId;

export interface MediaReviewsStats {
  total_count: number;
  avg_rating: number;
  histogram: Record<string, number>;
}

export interface MediaReviewItem {
  id: string;
  user_id: string;
  rating: number;
  body: string | null;
  contains_spoiler: boolean;
  likes_count: number;
  created_at: string;
  updated_at: string;
  display_name: string;
  avatar_url: string | null;
  liked_by_me: boolean;
}

export interface MyMediaReview {
  id: string;
  rating: number;
  body: string | null;
  contains_spoiler: boolean;
  likes_count: number;
  created_at: string;
  updated_at: string;
}

export interface MediaReviewsBundle {
  stats: MediaReviewsStats;
  reviews: MediaReviewItem[];
  my_review: MyMediaReview | null;
}

export interface UpsertMediaReviewInput {
  userId: string;
  hub: CommunityHub;
  itemId: string | number;
  mediaType: 'movie' | 'tv';
  rating: number;
  body: string;
  containsSpoiler: boolean;
}

const TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const bundleCache = new Map<string, { data: MediaReviewsBundle; ts: number }>();
const inFlightBundles = new Map<string, Promise<MediaReviewsBundle>>();

const EMPTY_BUNDLE: MediaReviewsBundle = {
  stats: {
    total_count: 0,
    avg_rating: 0,
    histogram: {},
  },
  reviews: [],
  my_review: null,
};

function makePrefix(hub: CommunityHub, itemId: string | number, mediaType: 'movie' | 'tv'): string {
  return `${hub}::${String(itemId)}::${mediaType}`;
}

function makeCacheKey(
  hub: CommunityHub,
  itemId: string | number,
  mediaType: 'movie' | 'tv',
  limit: number,
  offset: number,
): string {
  return `${makePrefix(hub, itemId, mediaType)}::${limit}::${offset}`;
}

export function invalidateReviewsCache(
  hub: CommunityHub,
  itemId: string | number,
  mediaType: 'movie' | 'tv',
): void {
  const prefix = `${makePrefix(hub, itemId, mediaType)}::`;
  for (const key of bundleCache.keys()) {
    if (key.startsWith(prefix)) {
      bundleCache.delete(key);
    }
  }
}

function normalizeHistogram(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const num = Number(v);
    if (Number.isFinite(num) && num > 0) {
      result[Number(k).toFixed(1)] = num;
    }
  }
  return result;
}

function normalizeBundle(raw: unknown): MediaReviewsBundle {
  if (!raw || typeof raw !== 'object') {
    return {
      stats: { total_count: 0, avg_rating: 0, histogram: {} },
      reviews: [],
      my_review: null,
    };
  }

  const obj = raw as Record<string, unknown>;
  const rawStats = (obj.stats as Record<string, unknown> | undefined) ?? {};
  const totalCount = Number(rawStats.total_count ?? 0);
  const avgRating = Number(rawStats.avg_rating ?? 0);

  const rawReviews = Array.isArray(obj.reviews) ? obj.reviews : [];
  const reviews: MediaReviewItem[] = rawReviews
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      id: String(r.id ?? ''),
      user_id: String(r.user_id ?? ''),
      rating: Number(r.rating ?? 0),
      body: typeof r.body === 'string' ? r.body : null,
      contains_spoiler: Boolean(r.contains_spoiler),
      likes_count: Number(r.likes_count ?? 0),
      created_at: String(r.created_at ?? ''),
      updated_at: String(r.updated_at ?? r.created_at ?? ''),
      display_name:
        typeof r.display_name === 'string' && r.display_name.trim().length > 0
          ? r.display_name.trim()
          : 'NL Member',
      avatar_url: typeof r.avatar_url === 'string' && r.avatar_url.trim() ? r.avatar_url : null,
      liked_by_me: Boolean(r.liked_by_me),
    }));

  const rawMine = obj.my_review as Record<string, unknown> | null | undefined;
  const myReview: MyMediaReview | null =
    rawMine && typeof rawMine === 'object' && rawMine.id
      ? {
          id: String(rawMine.id),
          rating: Number(rawMine.rating ?? 0),
          body: typeof rawMine.body === 'string' ? rawMine.body : null,
          contains_spoiler: Boolean(rawMine.contains_spoiler),
          likes_count: Number(rawMine.likes_count ?? 0),
          created_at: String(rawMine.created_at ?? ''),
          updated_at: String(rawMine.updated_at ?? rawMine.created_at ?? ''),
        }
      : null;

  return {
    stats: {
      total_count: Number.isFinite(totalCount) ? totalCount : 0,
      avg_rating: Number.isFinite(avgRating) ? avgRating : 0,
      histogram: normalizeHistogram(rawStats.histogram),
    },
    reviews,
    my_review: myReview,
  };
}

const NETWORK_ERROR_MESSAGE =
  'Unable to reach the server right now. Check your connection or disable strict Shields for this site, then retry.';

function translateReviewError(err: unknown, fallback: string): Error {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : typeof err === 'string'
          ? err
          : '';
  const isNetworkBlock =
    err instanceof TypeError ||
    /failed to fetch|networkerror|load failed|network request failed|fetch failed|err_blocked/i.test(
      rawMessage,
    );
  if (isNetworkBlock) {
    return new Error(NETWORK_ERROR_MESSAGE);
  }
  return new Error(rawMessage.trim() || fallback);
}

export async function fetchReviewsBundle(
  hub: CommunityHub,
  itemId: string | number,
  mediaType: 'movie' | 'tv',
  limit = 10,
  offset = 0,
  options?: { force?: boolean },
): Promise<MediaReviewsBundle> {
  if (!isSupabaseConfigured || typeof supabase.rpc !== 'function') {
    return EMPTY_BUNDLE;
  }

  const key = makeCacheKey(hub, itemId, mediaType, limit, offset);
  const cached = bundleCache.get(key);
  if (!options?.force && cached && Date.now() - cached.ts < TTL_MS) {
    return cached.data;
  }

  const existing = inFlightBundles.get(key);
  if (!options?.force && existing) {
    return existing;
  }

  const task = (async (): Promise<MediaReviewsBundle> => {
    try {
      const { data, error } = await supabase.rpc('get_media_reviews_bundle', {
        p_hub: hub,
        p_item_id: String(itemId),
        p_media_type: mediaType,
        p_limit: limit,
        p_offset: offset,
      });

      if (error) {
        throw translateReviewError(error, 'Failed to load reviews');
      }

      const normalized = normalizeBundle(data);
      bundleCache.set(key, { data: normalized, ts: Date.now() });
      if (bundleCache.size > MAX_CACHE_ENTRIES) {
        const oldest = bundleCache.keys().next().value;
        if (oldest !== undefined) bundleCache.delete(oldest);
      }
      return normalized;
    } catch (err) {
      throw translateReviewError(err, 'Failed to load reviews');
    } finally {
      inFlightBundles.delete(key);
    }
  })();

  inFlightBundles.set(key, task);
  return task;
}

export async function upsertReview(
  input: UpsertMediaReviewInput,
): Promise<MediaReviewsBundle> {
  if (!isSupabaseConfigured) {
    throw new Error('Account features are currently disabled.');
  }

  const clampedRating = Math.min(5, Math.max(0.5, Math.round(input.rating * 2) / 2));
  const trimmedBody = input.body.trim().slice(0, 1000);

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const verifiedUserId = session?.user?.id;
    if (!verifiedUserId) {
      throw new Error('Authentication required to post a review.');
    }
    const { error } = await supabase.from('media_reviews').upsert(
      {
        user_id: verifiedUserId,
        hub: input.hub,
        item_id: String(input.itemId),
        media_type: input.mediaType,
        rating: clampedRating,
        body: trimmedBody,
        contains_spoiler: input.containsSpoiler,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,hub,item_id,media_type' },
    );

    if (error) {
      throw translateReviewError(error, 'Failed to save review');
    }

    invalidateReviewsCache(input.hub, input.itemId, input.mediaType);
    return await fetchReviewsBundle(input.hub, input.itemId, input.mediaType, 10, 0, {
      force: true,
    });
  } catch (err) {
    throw translateReviewError(err, 'Failed to save review');
  }
}

export async function deleteReview(
  reviewId: string,
  hub: CommunityHub,
  itemId: string | number,
  mediaType: 'movie' | 'tv',
): Promise<MediaReviewsBundle> {
  if (!isSupabaseConfigured) {
    throw new Error('Account features are currently disabled.');
  }

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const verifiedUserId = session?.user?.id;
    if (!verifiedUserId) {
      throw new Error('Authentication required to delete a review.');
    }
    const { error } = await supabase
      .from('media_reviews')
      .delete()
      .eq('id', reviewId)
      .eq('user_id', verifiedUserId);

    if (error) {
      throw translateReviewError(error, 'Failed to delete review');
    }

    invalidateReviewsCache(hub, itemId, mediaType);
    return await fetchReviewsBundle(hub, itemId, mediaType, 10, 0, { force: true });
  } catch (err) {
    throw translateReviewError(err, 'Failed to delete review');
  }
}

export async function toggleReviewLike(
  reviewId: string,
  userId: string,
  currentlyLiked: boolean,
  hub: CommunityHub,
  itemId: string | number,
  mediaType: 'movie' | 'tv',
): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Account features are currently disabled.');
  }

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const verifiedUserId = session?.user?.id ?? userId;
    if (!verifiedUserId) {
      throw new Error('Authentication required to like a review.');
    }
    if (currentlyLiked) {
      const { error } = await supabase
        .from('media_review_likes')
        .delete()
        .eq('review_id', reviewId)
        .eq('user_id', verifiedUserId);
      if (error) throw translateReviewError(error, 'Failed to unlike review');
    } else {
      const { error } = await supabase
        .from('media_review_likes')
        .insert({ review_id: reviewId, user_id: verifiedUserId });
      if (error) throw translateReviewError(error, 'Failed to like review');
    }

    invalidateReviewsCache(hub, itemId, mediaType);
  } catch (err) {
    throw translateReviewError(err, 'Failed to update review like');
  }
}
