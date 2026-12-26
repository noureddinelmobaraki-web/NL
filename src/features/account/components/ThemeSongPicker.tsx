import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../../../styles/components/mobile-modals.css';
import { createPortal } from 'react-dom';
import { useShallow } from 'zustand/react/shallow';
import { X, Search, Play, Pause, Check, Music2, Loader2 } from 'lucide-react';
import { supabase } from '../../../config/supabase';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import { invalidateProfile } from '../../accounts/profileCache';
import { useMusicStore } from '../../music/store/musicStore';
import { selectDisplayTracks } from '../../music/store/selectors';
import { getInitials } from '../../music/utils/cover';
import { loadAlbums } from '../../liquid-glass/services/albums';
import { SHARAT_VERIFIED_CATALOG } from '../../sharat/catalog/sharatVerifiedCatalog';
import { audioManager } from '../../../audio/audioManager';
import {
  attachUniversalAudioSource,
  normalizeThemeSongAssetUrl,
  type ThemeSongMeta,
  type ThemeSongSource,
} from '../themeSongTypes';
import { searchOpenMusicDiscovery } from '../../music/services/openMusicDiscoveryService';
import {
  buildSongIndex,
  normalizeMusicText,
  searchSongIndex,
} from '../utils/songFuzzySearch';
import '../../../styles/components/theme-song-picker.css';

type PickerSourceTab = 'all' | 'nl' | 'itunes' | 'open-music';

function getSourceBadge(source: ThemeSongSource): { label: string; cls: string } {
  if (source === 'itunes') {
    return { label: '30s Loop', cls: 'nl-tsp__badge nl-tsp__badge--itunes' };
  }
  if (source === 'open-music') {
    return { label: 'Open Music', cls: 'nl-tsp__badge nl-tsp__badge--open' };
  }
  return { label: 'NL', cls: 'nl-tsp__badge nl-tsp__badge--nl' };
}

interface ItunesSearchResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
}

async function searchItunesSongs(
  query: string,
  signal?: AbortSignal,
): Promise<PickerSongItem[]> {
  const term = query.trim() || 'arabic pop';
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    term,
  )}&media=music&entity=song&limit=16`;
  const res = await fetch(url, {
    signal: signal ?? AbortSignal.timeout(7000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: ItunesSearchResult[] };
  const list = Array.isArray(data?.results) ? data.results : [];
  return list
    .map((item): PickerSongItem | null => {
      const previewUrl = normalizeThemeSongAssetUrl(item.previewUrl);
      const title = typeof item.trackName === 'string' ? item.trackName.trim() : '';
      if (!previewUrl || !title) return null;
      const rawArt = item.artworkUrl100 || item.artworkUrl60 || '';
      const upgradedArt = rawArt
        ? rawArt.replace(/100x100bb/i, '300x300bb').replace(/60x60bb/i, '300x300bb')
        : '';
      return {
        id: `itunes-${item.trackId ?? encodeURIComponent(title)}`,
        source: 'itunes',
        title,
        artist: item.artistName?.trim() || '',
        url: previewUrl,
        coverUrl: normalizeThemeSongAssetUrl(upgradedArt),
      };
    })
    .filter((entry): entry is PickerSongItem => entry !== null);
}

interface PickerSongItem {
  id: string;
  source: ThemeSongSource;
  title: string;
  artist: string;
  url: string;
  coverUrl?: string;
}

interface RawMySong {
  id: number | string;
  title?: string;
  artist?: string;
  url?: string;
  coverUrl?: string;
}

const ROW_HEIGHT = 60;
const OVERSCAN = 8;

let cachedMySongs: PickerSongItem[] | null = null;
let cachedAlbumTracks: PickerSongItem[] | null = null;

async function fetchMySongsCatalog(): Promise<PickerSongItem[]> {
  if (cachedMySongs) return cachedMySongs;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  const res = await fetch(`${base}data/songs.json`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const raw = (await res.json()) as RawMySong[];
  cachedMySongs = (Array.isArray(raw) ? raw : [])
    .map((s) => {
      const resolvedUrl = s ? normalizeThemeSongAssetUrl(s.url) : undefined;
      if (!s || !resolvedUrl) return null;
      return {
        id: `mysong-${s.id}`,
        source: 'my-songs' as const,
        title: String(s.title ?? `Track ${s.id}`),
        artist: s.artist ? String(s.artist) : 'My Songs (NL)',
        url: resolvedUrl,
        coverUrl: normalizeThemeSongAssetUrl(s.coverUrl),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  return cachedMySongs;
}

async function fetchOgAlbumsCatalog(): Promise<PickerSongItem[]> {
  if (cachedAlbumTracks) return cachedAlbumTracks;
  const albums = await loadAlbums();
  const flattened: PickerSongItem[] = [];
  for (const album of albums) {
    for (const track of album.tracks) {
      const resolvedUrl = normalizeThemeSongAssetUrl(track.url);
      if (!resolvedUrl) continue;
      flattened.push({
        id: `album-${album.id}-${track.num}`,
        source: 'og-albums',
        title: track.title,
        artist: `${album.artist} · ${album.title}`,
        url: resolvedUrl,
        coverUrl: normalizeThemeSongAssetUrl(album.coverUrl) || album.coverUrl || undefined,
      });
    }
  }
  cachedAlbumTracks = flattened;
  return flattened;
}

const SHARAT_PICKER_ITEMS: PickerSongItem[] = SHARAT_VERIFIED_CATALOG.map((t) => {
  const playableUrl = normalizeThemeSongAssetUrl(
    t.archiveUrl || t.rawAudioOggUrl || t.rawWebmUrl || '',
  );
  if (!playableUrl) return null;
  return {
    id: t.id,
    source: 'sharat' as const,
    title: `${t.seriesAr} — ${t.titleAr}`,
    artist: t.artistAr || t.originalTitle,
    url: playableUrl,
    coverUrl:
      normalizeThemeSongAssetUrl(t.posterUrl || t.backdropFallbackUrl) || undefined,
  };
}).filter((item): item is NonNullable<typeof item> => item !== null);

function coverToneVariant(title: string): number {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 4;
}

export function ThemeSongPicker({
  open,
  onClose,
  onSaved,
  mode = 'profile',
  onSelectSong,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  mode?: 'profile' | 'select';
  onSelectSong?: (song: ThemeSongMeta) => void;
}) {
  const nlTracks = useMusicStore(useShallow(selectDisplayTracks));
  const rawTrackCount = useMusicStore((s) => s.tracks.length);
  const hydrateTracks = useMusicStore((s) => s.hydrateTracks);
  const user = useAuthSessionOptional()?.user ?? null;
  const [sourceTab, setSourceTab] = useState<PickerSourceTab>('all');
  const [q, setQ] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [mySongs, setMySongs] = useState<PickerSongItem[]>(cachedMySongs ?? []);
  const [albumTracks, setAlbumTracks] = useState<PickerSongItem[]>(cachedAlbumTracks ?? []);
  const [isLoadingCatalogs, setIsLoadingCatalogs] = useState(false);

  const [itunesResults, setItunesResults] = useState<PickerSongItem[]>([]);
  const [isLoadingItunes, setIsLoadingItunes] = useState(false);
  const [openMusicResults, setOpenMusicResults] = useState<PickerSongItem[]>([]);
  const [isLoadingOpenMusic, setIsLoadingOpenMusic] = useState(false);

  const itunesCacheRef = useRef<Map<string, PickerSongItem[]>>(new Map());
  const openMusicCacheRef = useRef<Map<string, PickerSongItem[]>>(new Map());

  // Track broken cover URLs so we never render broken <img> icons
  const [failedCovers, setFailedCovers] = useState<Set<string>>(() => new Set());
  const markCoverFailed = useCallback((url: string) => {
    setFailedCovers((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  // Virtualized scroll container state
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(420);

  // Universal audio preview (supports both standard audio and .m3u8 HLS)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewHlsCleanupRef = useRef<(() => void) | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const stopPreview = useCallback(() => {
    try {
      previewHlsCleanupRef.current?.();
    } catch {
      /* noop */
    }
    previewHlsCleanupRef.current = null;
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      } catch {
        /* noop */
      }
      previewAudioRef.current = null;
    }
    setPreviewId(null);
  }, []);

  const handleClose = useCallback(() => {
    stopPreview();
    setQ('');
    setSavingId(null);
    setSaveError(null);
    onClose();
  }, [onClose, stopPreview]);

  // Clean up audio preview only when modal closes or unmounts
  useEffect(() => {
    if (!open) {
      stopPreview();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopPreview();
    };
  }, [open, handleClose, stopPreview]);

  const rawTrackCountRef = useRef(rawTrackCount);
  rawTrackCountRef.current = rawTrackCount;

  // Load ALL 4 catalogs simultaneously in parallel when modal opens
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const needsHydrate = rawTrackCountRef.current === 0;
    const needsMySongs = !cachedMySongs;
    const needsAlbums = !cachedAlbumTracks;

    if (needsHydrate || needsMySongs || needsAlbums) {
      setIsLoadingCatalogs(true);
    }

    const tasks: Array<Promise<unknown>> = [
      needsHydrate ? hydrateTracks() : Promise.resolve(),
      fetchMySongsCatalog().then((items) => {
        if (!cancelled) setMySongs(items);
      }),
      fetchOgAlbumsCatalog().then((items) => {
        if (!cancelled) setAlbumTracks(items);
      }),
    ];

    void Promise.allSettled(tasks).finally(() => {
      if (!cancelled) setIsLoadingCatalogs(false);
    });

    return () => {
      cancelled = true;
    };
  }, [open, hydrateTracks]);

  // Measure virtualized scroll viewport height via ResizeObserver
  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (!el) return;

    const updateHeight = () => {
      const h = el.clientHeight;
      if (h > 0) setViewportHeight(h);
    };
    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, [open]);

  // Reset scroll position to top whenever query or active tab changes
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
    setScrollTop(0);
  }, [q, sourceTab]);

  // Live debounced search for iTunes (30s permanent preview) — runs in parallel for 'all' and 'itunes'
  useEffect(() => {
    if (!open || (sourceTab !== 'all' && sourceTab !== 'itunes')) return;
    const cacheKey = q.trim().toLowerCase() || '__default__';
    const cached = itunesCacheRef.current.get(cacheKey);
    if (cached) {
      setItunesResults(cached);
      setIsLoadingItunes(false);
      return;
    }

    const ctrl = new AbortController();
    setIsLoadingItunes(true);
    const timer = window.setTimeout(() => {
      searchItunesSongs(q, ctrl.signal)
        .then((items) => {
          if (!ctrl.signal.aborted) {
            itunesCacheRef.current.set(cacheKey, items);
            setItunesResults(items);
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) {
            setItunesResults([]);
          }
        })
        .finally(() => {
          if (!ctrl.signal.aborted) {
            setIsLoadingItunes(false);
          }
        });
    }, q.trim() ? 280 : 60);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, sourceTab, q]);

  // Live debounced search for Open Music (Openverse / Jamendo) — runs in parallel for 'all' and 'open-music'
  useEffect(() => {
    if (!open || (sourceTab !== 'all' && sourceTab !== 'open-music')) return;
    const cacheKey = q.trim().toLowerCase() || '__default__';
    const cached = openMusicCacheRef.current.get(cacheKey);
    if (cached) {
      setOpenMusicResults(cached);
      setIsLoadingOpenMusic(false);
      return;
    }

    let cancelled = false;
    setIsLoadingOpenMusic(true);
    const timer = window.setTimeout(() => {
      searchOpenMusicDiscovery(q.trim() || 'instrumental chill')
        .then((tracks) => {
          if (cancelled) return;
          const mapped: PickerSongItem[] = tracks
            .map((t): PickerSongItem | null => {
              const resolvedUrl = normalizeThemeSongAssetUrl(t.src);
              if (!resolvedUrl) return null;
              return {
                id: t.id,
                source: 'open-music',
                title: t.title,
                artist: t.artist || t.album || 'Open Music',
                url: resolvedUrl,
                coverUrl: normalizeThemeSongAssetUrl(t.coverUrl),
              };
            })
            .filter((item): item is PickerSongItem => item !== null);
          openMusicCacheRef.current.set(cacheKey, mapped);
          setOpenMusicResults(mapped);
        })
        .catch(() => {
          if (!cancelled) {
            setOpenMusicResults([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsLoadingOpenMusic(false);
          }
        });
    }, q.trim() ? 280 : 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, sourceTab, q]);

  const nlItems = useMemo<PickerSongItem[]>(
    () =>
      nlTracks
        .map((t) => {
          const resolvedUrl = normalizeThemeSongAssetUrl(t.src) ?? t.src;
          if (!resolvedUrl) return null;
          return {
            id: t.id,
            source: 'nl-music' as const,
            title: t.title,
            artist: t.artist ?? '',
            url: resolvedUrl,
            coverUrl: normalizeThemeSongAssetUrl(t.coverUrl) ?? t.coverUrl,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    [nlTracks],
  );

  // Merge all 4 catalogs into ONE deduplicated master list
  const allSongs = useMemo<PickerSongItem[]>(() => {
    const merged: PickerSongItem[] = [];
    const seenUrls = new Set<string>();
    const seenSignatures = new Set<string>();

    const append = (items: readonly PickerSongItem[]) => {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const urlKey = item.url.trim().toLowerCase();
        if (!urlKey || seenUrls.has(urlKey)) continue;

        const titleNorm = normalizeMusicText(item.title);
        const artistNorm = normalizeMusicText(item.artist);
        const sigKey = titleNorm && artistNorm ? `${titleNorm}::${artistNorm}` : '';
        if (sigKey && seenSignatures.has(sigKey)) continue;

        seenUrls.add(urlKey);
        if (sigKey) seenSignatures.add(sigKey);
        merged.push(item);
      }
    };

    append(nlItems);
    append(mySongs);
    append(albumTracks);
    append(SHARAT_PICKER_ITEMS);
    return merged;
  }, [nlItems, mySongs, albumTracks]);

  const songIndex = useMemo(() => buildSongIndex(allSongs), [allSongs]);
  const localFiltered = useMemo(() => searchSongIndex(songIndex, q), [songIndex, q]);

  // Unified combined list: NL Library first (zero-latency), seamlessly followed by deduplicated iTunes + Open Music
  const unifiedAllItems = useMemo<PickerSongItem[]>(() => {
    const merged: PickerSongItem[] = [];
    const seenUrls = new Set<string>();
    const seenSignatures = new Set<string>();

    const append = (items: readonly PickerSongItem[]) => {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const urlKey = item.url.trim().toLowerCase();
        if (!urlKey || seenUrls.has(urlKey)) continue;

        const titleNorm = normalizeMusicText(item.title);
        const artistNorm = normalizeMusicText(item.artist);
        const sigKey = titleNorm ? `${titleNorm}::${artistNorm}` : '';
        if (sigKey && seenSignatures.has(sigKey)) continue;

        seenUrls.add(urlKey);
        if (sigKey) seenSignatures.add(sigKey);
        merged.push(item);
      }
    };

    const hasQuery = q.trim().length > 0;
    append(hasQuery ? localFiltered : localFiltered.slice(0, 32));
    append(itunesResults);
    append(openMusicResults);
    if (!hasQuery && localFiltered.length > 32) {
      append(localFiltered.slice(32));
    }
    return merged;
  }, [localFiltered, itunesResults, openMusicResults, q]);

  const activeItems =
    sourceTab === 'all'
      ? unifiedAllItems
      : sourceTab === 'nl'
        ? localFiltered
        : sourceTab === 'itunes'
          ? itunesResults
          : openMusicResults;
  const isActiveTabLoading =
    sourceTab === 'all'
      ? isLoadingCatalogs || isLoadingItunes || isLoadingOpenMusic
      : sourceTab === 'nl'
        ? isLoadingCatalogs
        : sourceTab === 'itunes'
          ? isLoadingItunes
          : isLoadingOpenMusic;
  const isAppendingRemote =
    sourceTab === 'all' &&
    activeItems.length > 0 &&
    (isLoadingItunes || isLoadingOpenMusic);

  if (!open) return null;

  const close = handleClose;

  const togglePreview = async (item: PickerSongItem) => {
    if (previewId === item.id) {
      stopPreview();
      return;
    }
    stopPreview();
    audioManager.stopAllExcept(null);
    setPreviewId(item.id);
    const audio = new Audio();
    audio.volume = 0.75;
    audio.muted = audioManager.isMuted();
    previewAudioRef.current = audio;
    audio.addEventListener('ended', () => {
      if (previewAudioRef.current === audio) {
        setPreviewId(null);
      }
    });
    const resolvedUrl = normalizeThemeSongAssetUrl(item.url) ?? item.url;
    const cleanup = await attachUniversalAudioSource(audio, resolvedUrl);
    if (previewAudioRef.current !== audio) {
      cleanup();
      return;
    }
    previewHlsCleanupRef.current = cleanup;
    audio.play().catch((err) => {
      console.warn('[ThemeSongPicker] preview playback failed:', err);
      if (previewAudioRef.current === audio) {
        setPreviewId(null);
      }
    });
  };

  const choose = async (item: PickerSongItem) => {
    if (savingId) return;
    const meta: ThemeSongMeta = {
      source: item.source,
      id: item.id,
      title: item.title,
      artist: item.artist || undefined,
      url: item.url,
      coverUrl: item.coverUrl,
    };

    if (mode === 'select' && onSelectSong) {
      stopPreview();
      onSelectSong(meta);
      close();
      return;
    }

    if (!user) return;
    setSavingId(item.id);
    setSaveError(null);
    stopPreview();
    try {
      // Always persist the full normalized ThemeSongMeta + id/autoplay/start/end columns
      const { error: updErr } = await supabase
        .from('profiles')
        .update({
          theme_song_id: item.id,
          theme_song_meta: meta,
          theme_song_start: 0,
          theme_song_end: 0,
          theme_song_autoplay: true,
        })
        .eq('id', user.id);

      if (updErr) {
        const { error: rpcError } = await supabase.rpc('set_theme_song_universal', {
          p_song_id: item.id,
          p_meta: meta,
          p_start: 0,
          p_end: 0,
        });
        if (rpcError) throw updErr;
      }
      invalidateProfile(user.id);
      onSaved?.();
      close();
    } catch (err) {
      console.error('[ThemeSongPicker] save failed', err);
      setSaveError(err instanceof Error ? err.message : 'Could not save theme song.');
      setSavingId(null);
    }
  };

  const totalCount = activeItems.length;
  const totalHeight = totalCount * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIdx = Math.min(
    totalCount,
    Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN,
  );
  const visibleSlice = activeItems.slice(startIdx, endIdx);

  const searchPlaceholder =
    sourceTab === 'all'
      ? 'ابحث في مكتبة NL والمكتبة العالمية و Open Music باسم الأغنية أو الفنان...'
      : sourceTab === 'itunes'
        ? 'ابحث في المكتبة العالمية باسم الأغنية أو الفنان (معاينة 30ث)...'
        : sourceTab === 'open-music'
          ? 'ابحث في Open Music عن أغاني كاملة مجانية...'
          : 'ابحث في مكتبة NL باسم الأغنية أو الفنان...';

  return createPortal(
    <div className="nl-tsp-overlay" onMouseDown={close}>
      <div
        className="nl-tsp"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'select' ? 'اختيار أغنية' : 'أغنية البروفايل'}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="nl-tsp__head">
          <h3>
            <Music2 size={17} /> {mode === 'select' ? 'اختيار أغنية' : 'أغنية البروفايل'}
          </h3>
          <button
            type="button"
            className="nl-tsp__x"
            onClick={close}
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </header>

        <div className="nl-tsp__tabs" role="tablist" aria-label="مصادر الأغاني">
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'all'}
            className={`nl-tsp__tab${sourceTab === 'all' ? ' is-active' : ''}`}
            onClick={() => {
              stopPreview();
              setSourceTab('all');
            }}
          >
            الكل
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'nl'}
            className={`nl-tsp__tab${sourceTab === 'nl' ? ' is-active' : ''}`}
            onClick={() => {
              stopPreview();
              setSourceTab('nl');
            }}
          >
            مكتبة NL
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'itunes'}
            className={`nl-tsp__tab${sourceTab === 'itunes' ? ' is-active' : ''}`}
            onClick={() => {
              stopPreview();
              setSourceTab('itunes');
            }}
          >
            Global
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'open-music'}
            className={`nl-tsp__tab${sourceTab === 'open-music' ? ' is-active' : ''}`}
            onClick={() => {
              stopPreview();
              setSourceTab('open-music');
            }}
          >
            Open Music
          </button>
        </div>

        <div className="nl-tsp__search">
          <Search size={15} className="nl-tsp__search-icon" />
          <input
            ref={searchInputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
          {q.length > 0 && (
            <button
              type="button"
              className="nl-tsp__search-clear"
              onClick={() => {
                setQ('');
                searchInputRef.current?.focus();
              }}
              aria-label="مسح البحث"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {saveError && (
          <p className="text-xs text-rose-300 px-1 m-0">{saveError}</p>
        )}

        {isAppendingRemote && (
          <div className="nl-tsp__remote-status" role="status" aria-live="polite">
            <Loader2 size={12} className="animate-spin" />
            <span>جاري دمج نتائج المكتبة العالمية و Open Music...</span>
          </div>
        )}

        <div
          ref={listRef}
          className="nl-tsp__list"
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        >
          {isActiveTabLoading && totalCount === 0 ? (
            <div className="nl-tsp__empty flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin" />
              <span>جاري تحميل المقاطع...</span>
            </div>
          ) : totalCount === 0 ? (
            <p className="nl-tsp__empty">لا توجد نتائج مطابقة حالياً. جرّب كلمة بحث أخرى.</p>
          ) : (
            <div className="nl-tsp__vlist" style={{ height: totalHeight }}>
              {visibleSlice.map((t, offset) => {
                const rowIndex = startIdx + offset;
                const isPlaying = previewId === t.id;
                const isSaving = savingId === t.id;
                const showImg = Boolean(t.coverUrl && !failedCovers.has(t.coverUrl));
                const tone = coverToneVariant(t.title);
                const badge = getSourceBadge(t.source);

                return (
                  <div
                    key={`${t.source}:${t.id}`}
                    className="nl-tsp__row nl-tsp__row--virtual"
                    style={{ top: rowIndex * ROW_HEIGHT }}
                  >
                    <button
                      type="button"
                      className="nl-tsp__play"
                      onClick={() => void togglePreview(t)}
                      aria-label={isPlaying ? 'Stop preview' : 'Preview song'}
                    >
                      {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                    </button>
                    <span
                      className={
                        showImg
                          ? 'nl-tsp__cover'
                          : `nl-tsp__cover nl-tsp__cover--fallback nl-tsp__cover--tone-${tone}`
                      }
                    >
                      {showImg ? (
                        <img
                          src={t.coverUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          onError={() => {
                            if (t.coverUrl) markCoverFailed(t.coverUrl);
                          }}
                        />
                      ) : (
                        <span>{getInitials(t.title)}</span>
                      )}
                    </span>
                    <span className="nl-tsp__meta">
                      <span className="nl-tsp__title-row">
                        <span className="nl-tsp__title">{t.title}</span>
                      </span>
                      <span className="nl-tsp__sub-row">
                        <span className={badge.cls}>{badge.label}</span>
                        {t.artist && (
                          <span className="nl-tsp__artist">{t.artist}</span>
                        )}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="nl-tsp__choose"
                      onClick={() => void choose(t)}
                      disabled={Boolean(savingId)}
                      aria-label={mode === 'select' ? 'اختيار هذه الأغنية' : 'تعيين كأغنية البروفايل'}
                    >
                      {isSaving ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <>
                          <span>{mode === 'select' ? 'اختيار' : 'تعيين'}</span>
                          <Check size={14} />
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
