import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { ArtMuseumPiece, MuseumSourceId } from '../types/art.types';
import { fetchUnifiedArtGallery, getMuseumBadgeLabel } from '../services/artMuseumService';
import { useUserLibrary, type UserLibraryItem } from '../../account/useUserLibrary';
import { buildNlUrl } from '../../../utils/nlRouter';

export function reconstructArtPieceFromMetadata(
  itemId: string,
  title: string,
  coverUrl?: string,
  metadata?: Record<string, unknown>,
): ArtMuseumPiece {
  const meta = metadata ?? {};
  const source = (typeof meta.source === 'string' && meta.source
    ? meta.source
    : 'met') as MuseumSourceId;
  const thumbnailUrl =
    (typeof meta.thumbnailUrl === 'string' && meta.thumbnailUrl) ||
    coverUrl ||
    (typeof meta.imageUrl === 'string' && meta.imageUrl) ||
    '';
  const imageUrl =
    (typeof meta.imageUrl === 'string' && meta.imageUrl) ||
    thumbnailUrl ||
    coverUrl ||
    '';
  const highResUrl =
    (typeof meta.highResUrl === 'string' && meta.highResUrl) ||
    imageUrl ||
    thumbnailUrl;

  return {
    id: itemId,
    source,
    sourceLabel:
      (typeof meta.sourceLabel === 'string' && meta.sourceLabel) ||
      getMuseumBadgeLabel(source),
    title: (typeof meta.title === 'string' && meta.title) || title || 'Artwork',
    artist: (typeof meta.artist === 'string' && meta.artist) || 'Unknown Artist',
    dateDisplay: typeof meta.dateDisplay === 'string' ? meta.dateDisplay : '',
    mediumDisplay: typeof meta.mediumDisplay === 'string' ? meta.mediumDisplay : '',
    thumbnailUrl,
    imageUrl,
    highResUrl,
    dimensions: typeof meta.dimensions === 'string' ? meta.dimensions : undefined,
    externalUrl: typeof meta.externalUrl === 'string' ? meta.externalUrl : undefined,
  };
}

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
  const library = useUserLibrary();
  const savedLibraryItems = library.getByCategory('art');
  const savedIds = useMemo(
    () => new Set(savedLibraryItems.map((entry: UserLibraryItem) => entry.item_id)),
    [savedLibraryItems],
  );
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

  const toggleBookmark = useCallback(
    (item: ArtMuseumPiece) => {
      void library.toggle({
        category: 'art',
        item_id: item.id,
        title: item.title,
        subtitle: item.artist,
        cover_url: item.thumbnailUrl || item.imageUrl,
        route_url: buildNlUrl({ page: 'art', itemId: item.id }),
        metadata: {
          title: item.title,
          artist: item.artist,
          source: item.source,
          sourceLabel: item.sourceLabel,
          dateDisplay: item.dateDisplay,
          mediumDisplay: item.mediumDisplay,
          dimensions: item.dimensions,
          thumbnailUrl: item.thumbnailUrl || item.imageUrl,
          imageUrl: item.imageUrl,
          highResUrl: item.highResUrl || item.imageUrl,
          externalUrl: item.externalUrl,
        },
      });
    },
    [library],
  );

  const displayedArtworks = useMemo(() => {
    let list: ArtMuseumPiece[];

    if (showSavedOnly) {
      const byId = new Map<string, ArtMuseumPiece>();
      for (const item of rawItems) {
        if (savedIds.has(item.id)) byId.set(item.id, item);
      }
      for (const rec of savedLibraryItems) {
        if (!byId.has(rec.item_id)) {
          byId.set(
            rec.item_id,
            reconstructArtPieceFromMetadata(
              rec.item_id,
              rec.title,
              rec.cover_url,
              rec.metadata,
            ),
          );
        }
      }
      list = Array.from(byId.values());
    } else {
      list = [...rawItems];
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
  }, [rawItems, showSavedOnly, savedIds, savedLibraryItems, museumFilter, eraFilter, sortOrder]);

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
