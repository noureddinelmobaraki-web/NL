import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { ArtMuseumPiece } from '../types/art.types';
import { fetchUnifiedArtGallery } from '../services/artMuseumService';

const MAX_PREWARM_CACHE = 250;
const PREWARM_CONCURRENCY = 4;
const PREWARM_BATCH_SIZE = 8;

const prewarmedUrls = new Set<string>();
const prewarmQueue: string[] = [];
let activePrewarmCount = 0;

function evictOldestPrewarmEntries(): void {
  while (prewarmedUrls.size > MAX_PREWARM_CACHE) {
    const oldest = prewarmedUrls.values().next().value;
    if (oldest === undefined) break;
    prewarmedUrls.delete(oldest);
  }
}

function pumpPrewarmQueue(): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;

  while (activePrewarmCount < PREWARM_CONCURRENCY && prewarmQueue.length > 0) {
    const url = prewarmQueue.shift();
    if (!url) continue;

    activePrewarmCount += 1;
    const img = new Image();
    img.decoding = 'async';
    const done = () => {
      img.onload = null;
      img.onerror = null;
      activePrewarmCount = Math.max(0, activePrewarmCount - 1);
      pumpPrewarmQueue();
    };
    img.onload = done;
    img.onerror = done;
    img.src = url;
  }
}

/**
 * Schedules lightweight idle pre-warming of upcoming grid thumbnails into the browser's
 * HTTP cache using a bounded 250-URL registry and max 4 concurrent Image requests.
 */
export function prewarmThumbnails(urls: string[]): void {
  if (typeof window === 'undefined' || urls.length === 0) return;

  let added = 0;
  for (const raw of urls) {
    const url = (raw || '').trim();
    if (!url || prewarmedUrls.has(url)) continue;
    prewarmedUrls.add(url);
    prewarmQueue.push(url);
    added += 1;
    if (added >= PREWARM_BATCH_SIZE) break;
  }

  if (added === 0) return;
  evictOldestPrewarmEntries();

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(() => pumpPrewarmQueue(), { timeout: 600 });
  } else {
    window.setTimeout(() => pumpPrewarmQueue(), 120);
  }
}

function prewarmItems(items: ArtMuseumPiece[]): void {
  const urls = items
    .slice(0, PREWARM_BATCH_SIZE)
    .map((item) => item.thumbnailUrl || item.imageUrl)
    .filter(Boolean);
  prewarmThumbnails(urls);
}

export function useArtMuseumCatalog(initialGenre = 'all') {
  const [genre, setGenre] = useState<string>(initialGenre);
  const [query, setQuery] = useState<string>('');
  const [museumFilter, setMuseumFilter] = useState<string>('all');
  const [eraFilter, setEraFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<string>('featured');
  const [rawItems, setRawItems] = useState<ArtMuseumPiece[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [selectedArtwork, setSelectedArtwork] = useState<ArtMuseumPiece | null>(
    null,
  );
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [showSavedOnly, setShowSavedOnly] = useState<boolean>(false);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const isFetchingMoreRef = useRef<boolean>(false);
  const pageRef = useRef<number>(1);
  const requestVersionRef = useRef<number>(0);

  const loadCatalog = useCallback(async (g: string, q: string) => {
    const reqVersion = ++requestVersionRef.current;
    isFetchingMoreRef.current = false;
    setLoadingMore(false);
    setLoading(true);
    pageRef.current = 1;
    seenIdsRef.current.clear();

    try {
      const initialItems = await fetchUnifiedArtGallery(g, q, 1);
      if (reqVersion !== requestVersionRef.current) return;

      const freshInitial: ArtMuseumPiece[] = [];
      for (const item of initialItems) {
        if (!seenIdsRef.current.has(item.id)) {
          seenIdsRef.current.add(item.id);
          freshInitial.push(item);
        }
      }
      setRawItems(freshInitial);
      prewarmItems(freshInitial.slice(4));
    } catch {
      if (reqVersion !== requestVersionRef.current) return;
      setRawItems([]);
    } finally {
      if (reqVersion === requestVersionRef.current) {
        setLoading(false);
      }
    }

    // Immediately prefetch page 2 in the background so upcoming artworks are ready before scroll
    try {
      const page2Items = await fetchUnifiedArtGallery(g, q, 2);
      if (reqVersion !== requestVersionRef.current) return;

      const uniqueMore: ArtMuseumPiece[] = [];
      for (const item of page2Items) {
        if (!seenIdsRef.current.has(item.id)) {
          seenIdsRef.current.add(item.id);
          uniqueMore.push(item);
        }
      }
      if (uniqueMore.length > 0) {
        setRawItems((prev) => [...prev, ...uniqueMore]);
        pageRef.current = 2;
        prewarmItems(uniqueMore);
      }
    } catch {
      // ignore background prefetch errors
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (isFetchingMoreRef.current) return;
    const reqVersion = requestVersionRef.current;
    isFetchingMoreRef.current = true;
    setLoadingMore(true);

    let targetPage = pageRef.current + 1;
    try {
      const more = await fetchUnifiedArtGallery(genre, query, targetPage);
      if (reqVersion !== requestVersionRef.current) return;

      const uniqueBatch: ArtMuseumPiece[] = [];
      for (const item of more) {
        if (!seenIdsRef.current.has(item.id)) {
          seenIdsRef.current.add(item.id);
          uniqueBatch.push(item);
        }
      }

      // Chain next page automatically if deduplication yielded fewer than 8 new items
      if (uniqueBatch.length < 8) {
        targetPage += 1;
        const extra = await fetchUnifiedArtGallery(genre, query, targetPage);
        if (reqVersion !== requestVersionRef.current) return;

        for (const item of extra) {
          if (!seenIdsRef.current.has(item.id)) {
            seenIdsRef.current.add(item.id);
            uniqueBatch.push(item);
          }
        }
      }

      pageRef.current = targetPage;

      if (uniqueBatch.length > 0) {
        setRawItems((prev) => [...prev, ...uniqueBatch]);
        prewarmItems(uniqueBatch);
      }
    } finally {
      if (reqVersion === requestVersionRef.current) {
        isFetchingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [genre, query]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        void loadCatalog(genre, query);
      },
      query ? 260 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [genre, query, loadCatalog]);

  const toggleBookmark = useCallback((item: ArtMuseumPiece) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }, []);

  const displayedArtworks = useMemo(() => {
    let list = [...rawItems];

    if (showSavedOnly) {
      list = list.filter((item) => savedIds.has(item.id));
    }

    if (museumFilter !== 'all') {
      list = list.filter((item) => item.source === museumFilter);
    }

    if (eraFilter !== 'all') {
      list = list.filter((item) => {
        const d = (item.dateDisplay || '').toLowerCase();
        if (eraFilter === 'contemporary') {
          return (
            d.includes('202') ||
            d.includes('201') ||
            d.includes('200') ||
            d.includes('contemporary') ||
            d.includes('معاصر')
          );
        }
        if (eraFilter === 'modern') {
          return d.includes('18') || d.includes('19') || d.includes('20');
        }
        if (eraFilter === 'classic') {
          return (
            d.includes('14') ||
            d.includes('15') ||
            d.includes('16') ||
            d.includes('17')
          );
        }
        return true;
      });
    }

    if (sortOrder === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortOrder === 'artist') {
      list.sort((a, b) => a.artist.localeCompare(b.artist));
    }

    return list;
  }, [rawItems, showSavedOnly, savedIds, museumFilter, eraFilter, sortOrder]);

  return {
    genre,
    setGenre,
    query,
    setQuery,
    museumFilter,
    setMuseumFilter,
    eraFilter,
    setEraFilter,
    sortOrder,
    setSortOrder,
    artworks: displayedArtworks,
    loading,
    loadingMore,
    loadMore,
    selectedArtwork,
    setSelectedArtwork,
    savedIds,
    showSavedOnly,
    setShowSavedOnly,
    toggleBookmark,
    refresh: () => void loadCatalog(genre, query),
  };
}
