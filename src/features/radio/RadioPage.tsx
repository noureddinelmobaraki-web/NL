/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Standalone `/radio` Page — World Live Radio & Lo-Fi Hub:
 * - Liquid Glass aesthetic matching `/books`, `/manga`, `/quran`
 * - Multi-mirror Radio Browser API (`de1`, `fr1`, `at1`) with strict HTTPS streams
 * - Global singleton audio engine + audioManager exclusivity + Dynamic Island (`NotchIsland`)
 * - Sleep Timer (`15m` / `30m` / `60m` / Off), Radio Roulette, LRCLIB quick lyrics lookup
 * - Supabase `useUserLibrary` (`category: 'radio'`) + HF Archive sync (`radio-favorites.json`)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Dices,
  Loader2,
  Pin,
  PinOff,
  Radio,
  Search,
  Star,
  Timer,
  X,
} from 'lucide-react';
import { useAuthSessionOptional } from '../../context/AuthContext';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
} from '../../context/profileDeepLinkBus';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { parseNlLocation, syncCleanUrl } from '../../utils/nlRouter';
import { useUserLibrary } from '../account/useUserLibrary';
import { LiquidGlassBooksBackdrop } from '../liquid-glass/shared/LiquidGlassBooksBackdrop';
import { trackVaultActivity } from '../universalVault/vaultActivityQueue';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl';
import { RadioLiveDeck } from './components/RadioLiveDeck';
import { useRadioPlayer } from './hooks/useRadioPlayer';
import {
  RADIO_CATEGORIES,
  RADIO_QUICK_COUNTRIES,
  fetchRadioStationByUuid,
  fetchRadioStationsByCategory,
  fetchRandomWorkingStation,
  getCountryFlagUrl,
  searchRadioStations,
} from './services/radioBrowserService';
import {
  loadLastPlayedStation,
  loadLocalFavoriteStations,
  loadRecentStations,
  subscribeRadioArchive,
  syncRadioFavoritesFromHfArchive,
  toggleLocalFavoriteStation,
} from './services/radioFavoritesAndArchiveService';
import type {
  RadioCategoryId,
  RadioStation,
  SleepTimerMinutes,
} from './types/radio.types';
import './radio.css';

export interface RadioPageProps {
  onClose?: () => void;
}

const SLEEP_OPTIONS: ReadonlyArray<{ value: SleepTimerMinutes; label: string }> = [
  { value: 0, label: 'مؤقت النوم: إيقاف' },
  { value: 15, label: 'نوم بعد 15 دقيقة' },
  { value: 30, label: 'نوم بعد 30 دقيقة' },
  { value: 60, label: 'نوم بعد 60 دقيقة' },
];

const RadioStationCard = React.memo<{
  station: RadioStation;
  isCurrent: boolean;
  isLivePlaying: boolean;
  isFavorited: boolean;
  isPinned: boolean;
  onPlay: (station: RadioStation) => void;
  onToggleFavorite: (station: RadioStation) => void;
  onTogglePin: (station: RadioStation) => void;
}>(({
  station,
  isCurrent,
  isLivePlaying,
  isFavorited,
  isPinned,
  onPlay,
  onToggleFavorite,
  onTogglePin,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [station.stationuuid, station.favicon]);

  const flagUrl = getCountryFlagUrl(station.countryCode);
  const showFavicon = Boolean(station.favicon) && !imgError;
  const subMeta = [
    station.country || station.countryCode || 'Global',
    `${station.codec} ${station.bitrate}kbps`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className={`nl-radio-card ${isCurrent ? 'nl-radio-card--active' : ''}`}
      role="group"
      aria-label={station.name}
    >
      <button
        type="button"
        onClick={() => onPlay(station)}
        className="flex items-start gap-3 text-right w-full cursor-pointer focus:outline-none"
      >
        <div className="relative w-12 h-12 rounded-xl bg-slate-800/90 border border-white/14 flex items-center justify-center overflow-hidden shrink-0">
          {showFavicon ? (
            <img
              src={station.favicon}
              alt={station.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Radio className="w-5 h-5 text-sky-300" aria-hidden="true" />
          )}
          {flagUrl && (
            <img
              src={flagUrl}
              alt={station.countryCode}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute bottom-0.5 left-0.5 w-4 h-3 rounded-[3px] object-cover border border-white/25"
            />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-sm font-bold text-white line-clamp-2 leading-snug">
            {station.name}
          </h3>
          <p className="text-[11px] text-slate-300/80 truncate tabular-nums">
            {subMeta}
          </p>
        </div>
      </button>

      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isCurrent ? (
            <span className="inline-flex items-center gap-2 text-[11px] font-bold text-sky-300">
              <span
                className={`nl-radio-bars ${isLivePlaying ? 'is-live' : ''}`}
                style={{ height: '12px' }}
                aria-hidden="true"
              >
                <span />
                <span />
                <span />
              </span>
              {isLivePlaying ? 'يبث الآن' : 'محطة نشطة'}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400 truncate max-w-[130px]">
              {station.tags.slice(0, 2).join(' · ') || 'بث مباشر'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isFavorited && (
            <button
              type="button"
              onClick={() => onTogglePin(station)}
              aria-label={isPinned ? 'إزالة التثبيت من البروفايل' : 'تثبيت في البروفايل'}
              title={isPinned ? 'مثبّت في البروفايل' : 'تثبيت في البروفايل'}
              className={`w-8 h-8 max-sm:w-11 max-sm:h-11 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                isPinned
                  ? 'bg-sky-400/20 border-sky-300/50 text-sky-200'
                  : 'bg-white/6 border-white/12 text-slate-300 hover:bg-white/14'
              }`}
            >
              {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleFavorite(station)}
            aria-label={isFavorited ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            className={`w-8 h-8 max-sm:w-11 max-sm:h-11 rounded-lg border flex items-center justify-center transition cursor-pointer ${
              isFavorited
                ? 'bg-amber-400/20 border-amber-300/50 text-amber-200'
                : 'bg-white/6 border-white/12 text-slate-300 hover:bg-white/14'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isFavorited ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>
    </div>
  );
});

export const RadioPage: React.FC<RadioPageProps> = ({ onClose }) => {
  const auth = useAuthSessionOptional();
  const user = auth?.user ?? null;

  const {
    getByCategory,
    has: hasLibraryItem,
    toggle: toggleLibraryItem,
    toggleFeaturedOnProfile,
  } = useUserLibrary();

  const {
    currentStation,
    queue,
    isPlaying,
    isBuffering,
    error,
    volume,
    isMuted,
    sleepTimerMinutes,
    sleepRemainingSec,
    playStation,
    togglePlay,
    stop,
    next,
    prev,
    setVolume,
    toggleMute,
    setSleepTimer,
    setQueue,
  } = useRadioPlayer();

  const favoriteLibraryItems = getByCategory('radio');

  const [activeCategory, setActiveCategory] = useState<RadioCategoryId>('morocco');
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [loadingStations, setLoadingStations] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const [rouletteLoading, setRouletteLoading] = useState(false);
  const [localFavorites, setLocalFavorites] = useState<RadioStation[]>(() =>
    loadLocalFavoriteStations(),
  );
  const [recentStations, setRecentStations] = useState<RadioStation[]>(() =>
    loadRecentStations(),
  );
  const [lyricsModalOpen, setLyricsModalOpen] = useState(false);

  const deepLinkHydratedRef = useRef(false);

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () => lyricsModalOpen,
  });

  // Subscribe to local radio archive changes (favorites + recent)
  useEffect(() => {
    return subscribeRadioArchive(() => {
      setLocalFavorites(loadLocalFavoriteStations());
      setRecentStations(loadRecentStations());
    });
  }, []);

  // Hydrate HF Archive favorites once per user session
  useEffect(() => {
    void syncRadioFavoritesFromHfArchive(user).then((merged) => {
      setLocalFavorites(merged);
    });
  }, [user]);

  // Debounce search query
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 340);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  // Merge local + Supabase library favorites so logged-in & guest views stay consistent
  const combinedFavorites = useMemo<RadioStation[]>(() => {
    const map = new Map<string, RadioStation>();
    for (const s of localFavorites) {
      map.set(s.stationuuid, s);
    }
    for (const item of favoriteLibraryItems) {
      if (map.has(item.item_id)) continue;
      const meta = (item.metadata || {}) as Record<string, unknown>;
      const urlResolved = String(meta.urlResolved || '').trim();
      if (!urlResolved.startsWith('https://')) continue;
      map.set(item.item_id, {
        stationuuid: item.item_id,
        name: item.title,
        urlResolved,
        favicon: item.cover_url || '',
        country: String(meta.country || ''),
        countryCode: String(meta.countryCode || ''),
        language: String(meta.language || ''),
        tags: Array.isArray(meta.tags) ? (meta.tags as string[]) : [],
        codec: String(meta.codec || 'MP3'),
        bitrate: Number(meta.bitrate) || 128,
        votes: Number(meta.votes) || 0,
        clickcount: 0,
        hls: Boolean(meta.hls),
      });
    }
    return Array.from(map.values());
  }, [localFavorites, favoriteLibraryItems]);

  const isSearchMode = Boolean(debouncedQuery || countryFilter);

  // Load stations for active remote category or live search
  useEffect(() => {
    if (!isSearchMode && activeCategory === 'favorites') return;
    let active = true;

    if (isSearchMode) {
      setLoadingStations(true);
      searchRadioStations(debouncedQuery, countryFilter, 44)
        .then((res) => {
          if (!active) return;
          setStations(res);
          setQueue(res, activeCategory);
        })
        .finally(() => {
          if (active) setLoadingStations(false);
        });

      if (debouncedQuery.length >= 2) {
        trackVaultActivity({
          domain: 'music_books',
          tool: 'radio',
          action: 'search_radio',
          title: debouncedQuery,
          itemId: debouncedQuery.slice(0, 40),
          user,
        });
      }
      return () => {
        active = false;
      };
    }

    setLoadingStations(true);
    fetchRadioStationsByCategory(activeCategory, 44)
      .then((res) => {
        if (!active) return;
        setStations(res);
        setQueue(res, activeCategory);
      })
      .finally(() => {
        if (active) setLoadingStations(false);
      });

    return () => {
      active = false;
    };
  }, [activeCategory, isSearchMode, debouncedQuery, countryFilter, setQueue, user]);

  // Sync stations and queue from favorites only when viewing the Favorites category
  useEffect(() => {
    if (isSearchMode || activeCategory !== 'favorites') return;
    setLoadingStations(false);
    setStations(combinedFavorites);
    setQueue(combinedFavorites, 'favorites');
  }, [activeCategory, isSearchMode, combinedFavorites, setQueue]);

  // Keep hero deck populated with last played or first station without forcing autoplay
  const heroStation = useMemo<RadioStation | null>(() => {
    return currentStation || loadLastPlayedStation() || stations[0] || combinedFavorites[0] || null;
  }, [currentStation, stations, combinedFavorites]);

  const handlePlayStation = useCallback(
    (station: RadioStation) => {
      const targetQueue = stations.some((s) => s.stationuuid === station.stationuuid)
        ? stations
        : queue.length > 0
          ? queue
          : [station];
      void playStation(station, { queue: targetQueue, user });
      syncCleanUrl({ page: 'radio', itemId: station.stationuuid });
      trackVaultActivity({
        domain: 'music_books',
        tool: 'radio',
        action: 'play_radio',
        title: station.name,
        itemId: station.stationuuid,
        user,
      });
    },
    [stations, queue, playStation, user],
  );

  // Deep-link hydration on mount + profile bus subscription
  const tuneStationByUuid = useCallback(
    async (uuid: string, meta?: Record<string, unknown>, title?: string, coverUrl?: string) => {
      const cleanId = uuid.trim();
      if (!cleanId) return;
      const fromMetaUrl = typeof meta?.urlResolved === 'string' ? meta.urlResolved : '';
      let found =
        stations.find((s) => s.stationuuid === cleanId) ||
        combinedFavorites.find((s) => s.stationuuid === cleanId) ||
        (await fetchRadioStationByUuid(cleanId));

      if (!found && fromMetaUrl.startsWith('https://')) {
        found = {
          stationuuid: cleanId,
          name: title || 'Live Radio Station',
          urlResolved: fromMetaUrl,
          favicon: coverUrl || '',
          country: String(meta?.country || ''),
          countryCode: String(meta?.countryCode || ''),
          language: String(meta?.language || ''),
          tags: Array.isArray(meta?.tags) ? (meta.tags as string[]) : [],
          codec: String(meta?.codec || 'MP3'),
          bitrate: Number(meta?.bitrate) || 128,
          votes: 0,
          clickcount: 0,
          hls: Boolean(meta?.hls),
        };
      }
      if (found) {
        void playStation(found, { queue: [found, ...stations], user });
        syncCleanUrl({ page: 'radio', itemId: found.stationuuid });
      }
    },
    [stations, combinedFavorites, playStation, user],
  );

  const radioRef = useRef({
    stations,
    currentStation,
    isPlaying,
    activeCategory,
    countryFilter,
    searchQuery,
    handlePlayStation,
    setActiveCategory,
    setCountryFilter,
    setSearchQuery,
    togglePlay,
    next,
    prev,
    setSleepTimer,
    sleepTimerMinutes,
  });
  radioRef.current = {
    stations,
    currentStation,
    isPlaying,
    activeCategory,
    countryFilter,
    searchQuery,
    handlePlayStation,
    setActiveCategory,
    setCountryFilter,
    setSearchQuery,
    togglePlay,
    next,
    prev,
    setSleepTimer,
    sleepTimerMinutes,
  };

  useEffect(() => {
    const readRadioState = () => ({
      activeCategory: radioRef.current.activeCategory,
      countryFilter: radioRef.current.countryFilter,
      searchQuery: radioRef.current.searchQuery,
      isPlaying: radioRef.current.isPlaying,
      sleepTimerMinutes: radioRef.current.sleepTimerMinutes,
      currentStation: radioRef.current.currentStation
        ? {
            id: radioRef.current.currentStation.stationuuid,
            name: radioRef.current.currentStation.name,
            country: radioRef.current.currentStation.country,
          }
        : null,
      stationsCount: radioRef.current.stations.length,
    });

    const unregHandler = registerPageCommandHandler('radio', async (command, params = {}) => {
      const cmd = (command || '').trim().toLowerCase();
      const r = radioRef.current;

      if (cmd === 'read_state') return { ok: true, message: 'Read Radio state.', data: readRadioState() };
      if (cmd === 'toggle_play') { r.togglePlay(); return { ok: true, message: 'Toggled radio playback.', data: readRadioState() }; }
      if (cmd === 'next') { r.next(); return { ok: true, message: 'Switched to next radio station.', data: readRadioState() }; }
      if (cmd === 'prev') { r.prev(); return { ok: true, message: 'Switched to previous radio station.', data: readRadioState() }; }
      if (cmd === 'set_category') {
        const cat = String(params.category || params.tab || params.query || '').trim().toLowerCase() as RadioCategoryId;
        if (RADIO_CATEGORIES.some((c) => c.id === cat) || cat === 'favorites') {
          r.setActiveCategory(cat);
          return { ok: true, message: `Switched radio category to ${cat}.`, data: { category: cat } };
        }
        return { ok: false, message: `Unknown radio category "${cat}".` };
      }
      if (cmd === 'search') {
        const q = String(params.query ?? params.text ?? '').trim();
        r.setSearchQuery(q);
        return { ok: true, message: q ? `Searching radio stations for "${q}".` : 'Cleared radio search.', data: { query: q } };
      }
      if (cmd === 'set_country') {
        const code = String(params.countryCode || params.country || params.query || '').trim().toUpperCase();
        r.setCountryFilter(code);
        return { ok: true, message: code ? `Filtered radio to ${code}.` : 'Cleared country filter.', data: { countryCode: code } };
      }
      if (cmd === 'play_station') {
        const q = String(params.query || params.name || params.id || '').trim().toLowerCase();
        const found = r.stations.find((s) => s.stationuuid === q || s.name.toLowerCase().includes(q));
        if (!found) return { ok: false, message: `No loaded station matching "${q}".` };
        r.handlePlayStation(found);
        return { ok: true, message: `Playing ${found.name}.`, data: { id: found.stationuuid, name: found.name } };
      }
      if (cmd === 'roulette') {
        const st = await fetchRandomWorkingStation();
        if (!st) return { ok: false, message: 'Could not find a random station right now.' };
        r.handlePlayStation(st);
        return { ok: true, message: `Tuned into random station ${st.name}.`, data: { id: st.stationuuid, name: st.name } };
      }
      if (cmd === 'set_sleep_timer') {
        const mins = Number(params.minutes ?? params.value ?? 0) as SleepTimerMinutes;
        if (mins === 0 || mins === 15 || mins === 30 || mins === 60) {
          r.setSleepTimer(mins);
          return { ok: true, message: mins === 0 ? 'Turned off sleep timer.' : `Set radio sleep timer to ${mins} minutes.` };
        }
        return { ok: false, message: 'Sleep timer must be 0, 15, 30, or 60 minutes.' };
      }
      return { ok: false, message: `Unsupported radio command "${cmd}".` };
    });

    const unregReader = registerPageStateReader('radio', readRadioState);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

  useEffect(() => {
    if (deepLinkHydratedRef.current) return;
    deepLinkHydratedRef.current = true;
    const pending = consumePendingDeepLink('radio');
    if (pending?.itemId) {
      void tuneStationByUuid(pending.itemId, pending.metadata, pending.title, pending.coverUrl);
      return;
    }
    const parsed = parseNlLocation();
    if (parsed.page === 'radio' && parsed.itemId) {
      void tuneStationByUuid(parsed.itemId);
    }
  }, [tuneStationByUuid]);

  useEffect(() => {
    return subscribeDeepLink((target) => {
      if (target.category !== 'radio') return;
      consumePendingDeepLink('radio');
      void tuneStationByUuid(target.itemId, target.metadata, target.title, target.coverUrl);
    });
  }, [tuneStationByUuid]);

  const localFavoriteIds = useMemo(
    () => new Set(localFavorites.map((s) => s.stationuuid)),
    [localFavorites],
  );

  const pinnedStationIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of favoriteLibraryItems) {
      if (item.is_featured_on_profile) {
        ids.add(item.item_id);
      }
    }
    return ids;
  }, [favoriteLibraryItems]);

  const isStationFavorited = useCallback(
    (stationUuid: string) =>
      hasLibraryItem('radio', stationUuid) || localFavoriteIds.has(stationUuid),
    [hasLibraryItem, localFavoriteIds],
  );

  const handleToggleFavorite = useCallback(
    (station: RadioStation) => {
      toggleLocalFavoriteStation(station, user);
      void toggleLibraryItem({
        category: 'radio',
        item_id: station.stationuuid,
        title: station.name,
        subtitle: [station.country, `${station.codec} ${station.bitrate}kbps`]
          .filter(Boolean)
          .join(' · '),
        cover_url: station.favicon || getCountryFlagUrl(station.countryCode),
        route_url: `/radio/${encodeURIComponent(station.stationuuid)}`,
        metadata: {
          urlResolved: station.urlResolved,
          country: station.country,
          countryCode: station.countryCode,
          language: station.language,
          codec: station.codec,
          bitrate: station.bitrate,
          tags: station.tags,
          hls: station.hls,
        },
      });
    },
    [toggleLibraryItem, user],
  );

  const handleTogglePinToProfile = useCallback(
    async (station: RadioStation) => {
      const existing = favoriteLibraryItems.find((i) => i.item_id === station.stationuuid);
      if (!existing) {
        await toggleLibraryItem({
          category: 'radio',
          item_id: station.stationuuid,
          title: station.name,
          subtitle: station.country || 'Live Radio',
          cover_url: station.favicon || getCountryFlagUrl(station.countryCode),
          route_url: `/radio/${encodeURIComponent(station.stationuuid)}`,
          metadata: {
            urlResolved: station.urlResolved,
            country: station.country,
            countryCode: station.countryCode,
            codec: station.codec,
            bitrate: station.bitrate,
            hls: station.hls,
          },
        });
      }
      const nextFeatured = !existing?.is_featured_on_profile;
      await toggleFeaturedOnProfile('radio', station.stationuuid, nextFeatured);
    },
    [favoriteLibraryItems, toggleLibraryItem, toggleFeaturedOnProfile],
  );

  const handleRadioRoulette = useCallback(async () => {
    setRouletteLoading(true);
    try {
      const picked = await fetchRandomWorkingStation(
        activeCategory,
        currentStation?.stationuuid,
      );
      if (picked) {
        handlePlayStation(picked);
      }
    } finally {
      setRouletteLoading(false);
    }
  }, [activeCategory, currentStation?.stationuuid, handlePlayStation]);

  const handleTogglePin = useCallback(
    (station: RadioStation) => {
      void handleTogglePinToProfile(station);
    },
    [handleTogglePinToProfile],
  );

  const heroFavorited = heroStation ? isStationFavorited(heroStation.stationuuid) : false;
  const heroPinned = heroStation ? pinnedStationIds.has(heroStation.stationuuid) : false;

  const pageNode = (
    <div
      className="fixed inset-0 z-[10050] w-full h-[100dvh] text-white overflow-hidden select-none bg-transparent"
      dir="rtl"
    >
      <LiquidGlassBooksBackdrop dimmerOpacity={0.58} />

      <div className="relative z-20 w-full h-full overflow-y-auto overflow-x-hidden overscroll-contain pb-28 max-sm:pb-[calc(env(safe-area-inset-bottom,0px)+5rem)]">
        {/* Top Glass Header */}
        <header className="nl-radio-header sticky top-0 z-30 px-4 sm:px-8 py-3 max-sm:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] bg-slate-950/70 border-b border-white/14">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق الراديو"
                className="w-10 h-10 max-sm:w-11 max-sm:h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/18 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center">
                  <Radio className="w-5 h-5 text-sky-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                      راديو العالم الحي
                    </h1>
                    {isPlaying && (
                      <span
                        className="w-2 h-2 rounded-full bg-emerald-400"
                        title="يعمل الآن"
                      />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300/75 hidden sm:block">
                    آلاف الإذاعات المباشرة عبر HTTPS مع استمرارية الصوت في الخلفية والجزيرة
                  </p>
                </div>
              </div>
            </div>

            {/* Search, Country Selector, Roulette & Sleep Timer */}
            <div className="flex flex-wrap items-center gap-2.5 flex-1 sm:flex-initial justify-end">
              <div className="relative flex-1 sm:w-64 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث عن محطة، نوع موسيقي..."
                  aria-label="البحث في محطات الراديو"
                  className="w-full h-10 max-sm:h-11 pr-9 pl-3 rounded-xl bg-white/8 border border-white/16 text-base sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                />
              </div>

              <select
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                aria-label="تصفية حسب الدولة"
                className="h-10 max-sm:h-11 px-3 rounded-xl bg-slate-900/80 border border-white/16 text-xs max-sm:text-base font-semibold text-white focus:outline-none focus:border-sky-400 cursor-pointer"
              >
                {RADIO_QUICK_COUNTRIES.map((c) => (
                  <option key={c.code || 'all'} value={c.code}>
                    {c.labelAr}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void handleRadioRoulette()}
                disabled={rouletteLoading}
                className="h-10 max-sm:h-11 px-3.5 rounded-xl bg-sky-400/20 hover:bg-sky-400/30 border border-sky-300/40 text-xs font-bold text-sky-100 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                {rouletteLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Dices className="w-4 h-4" />
                )}
                <span>محطة عشوائية</span>
              </button>

              <div className="relative inline-flex items-center">
                <Timer className="w-3.5 h-3.5 text-amber-300 absolute right-2.5 pointer-events-none" />
                <select
                  value={sleepTimerMinutes}
                  onChange={(e) =>
                    setSleepTimer(Number(e.target.value) as SleepTimerMinutes)
                  }
                  aria-label="مؤقت النوم"
                  className="h-10 max-sm:h-11 pr-8 pl-3 rounded-xl bg-slate-900/80 border border-white/16 text-xs max-sm:text-base font-semibold text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                >
                  {SLEEP_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 space-y-6">
          {/* Hero Live Deck */}
          <RadioLiveDeck
            station={heroStation}
            isPlaying={
              Boolean(heroStation) &&
              currentStation?.stationuuid === heroStation?.stationuuid &&
              isPlaying
            }
            isBuffering={
              Boolean(heroStation) &&
              currentStation?.stationuuid === heroStation?.stationuuid &&
              isBuffering
            }
            error={error}
            volume={volume}
            isMuted={isMuted}
            sleepRemainingSec={sleepRemainingSec}
            isFavorited={heroFavorited}
            isPinnedToProfile={heroPinned}
            canSwitchStation={queue.length > 1 || stations.length > 1}
            onTogglePlay={() => {
              if (!heroStation) return;
              if (currentStation?.stationuuid === heroStation.stationuuid) {
                void togglePlay();
              } else {
                handlePlayStation(heroStation);
              }
            }}
            onStop={stop}
            onNext={() => void next()}
            onPrev={() => void prev()}
            onVolumeChange={setVolume}
            onToggleMute={toggleMute}
            onToggleFavorite={handleToggleFavorite}
            onTogglePinToProfile={(st) => void handleTogglePinToProfile(st)}
            onLyricsModalOpenChange={setLyricsModalOpen}
          />

          {/* Scrollable Category Bar */}
          <nav aria-label="تصنيفات الراديو" className="nl-radio-cat-strip">
            {RADIO_CATEGORIES.map((cat) => {
              const selected = !isSearchMode && activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCountryFilter('');
                    setActiveCategory(cat.id);
                  }}
                  className={`shrink-0 h-9 max-sm:h-11 px-4 rounded-full border text-xs font-bold transition cursor-pointer ${
                    selected
                      ? 'bg-white text-slate-950 border-white shadow-[0_6px_18px_rgba(255,255,255,0.2)]'
                      : 'bg-slate-900/55 hover:bg-slate-800/75 text-slate-200 border-white/14'
                  }`}
                >
                  {cat.labelAr}
                  {cat.id === 'favorites' && combinedFavorites.length > 0
                    ? ` (${combinedFavorites.length})`
                    : ''}
                </button>
              );
            })}
          </nav>

          {/* Recently Tuned Quick Row */}
          {!isSearchMode && recentStations.length > 0 && activeCategory !== 'favorites' && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-200">استمعت إليها مؤخراً</h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  {recentStations.length} محطات
                </span>
              </div>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {recentStations.slice(0, 8).map((st) => {
                  const active = currentStation?.stationuuid === st.stationuuid;
                  return (
                    <button
                      key={`recent-${st.stationuuid}`}
                      type="button"
                      onClick={() => handlePlayStation(st)}
                      className={`shrink-0 px-3.5 py-2 max-sm:min-h-[44px] rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
                        active
                          ? 'bg-sky-400/20 border-sky-300/60 text-sky-100'
                          : 'bg-slate-900/50 hover:bg-slate-800/75 border-white/12 text-slate-200'
                      }`}
                    >
                      <Radio className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span className="max-w-[160px] truncate">{st.name}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Stations Grid */}
          <section className="nl-radio-grid-wrap space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-bold text-white">
                {isSearchMode
                  ? 'نتائج البحث المباشر'
                  : RADIO_CATEGORIES.find((c) => c.id === activeCategory)?.labelAr ||
                    'المحطات'}
              </h2>
              <span className="text-xs text-slate-300/75 tabular-nums">
                {loadingStations ? 'جاري التحديث...' : `${stations.length} محطة متاحة (HTTPS)`}
              </span>
            </div>

            {loadingStations ? (
              <div className="nl-radio-grid">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 rounded-2xl bg-slate-900/45 border border-white/10 animate-pulse"
                  />
                ))}
              </div>
            ) : stations.length === 0 ? (
              <div className="rounded-3xl bg-slate-900/50 border border-white/12 p-10 text-center space-y-2">
                <p className="text-sm font-bold text-white">
                  {activeCategory === 'favorites'
                    ? 'لا توجد محطات في المفضلة بعد.'
                    : 'لم نجد محطات بث HTTPS مطابقة لبحثك.'}
                </p>
                <p className="text-xs text-slate-300/75">
                  {activeCategory === 'favorites'
                    ? 'اضغط على أيقونة النجمة في أي محطة لحفظها ومزامنتها عبر حسابك وأرشيف HF.'
                    : 'جرّب تغيير كلمة البحث أو اختيار "كل الدول".'}
                </p>
              </div>
            ) : (
              <div className="nl-radio-grid">
                {stations.map((station) => {
                  const fav = isStationFavorited(station.stationuuid);
                  const pinned = pinnedStationIds.has(station.stationuuid);
                  const isCurrent = currentStation?.stationuuid === station.stationuuid;
                  return (
                    <RadioStationCard
                      key={station.stationuuid}
                      station={station}
                      isCurrent={isCurrent}
                      isLivePlaying={isCurrent && isPlaying && !isBuffering}
                      isFavorited={fav}
                      isPinned={pinned}
                      onPlay={handlePlayStation}
                      onToggleFavorite={handleToggleFavorite}
                      onTogglePin={handleTogglePin}
                    />
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(pageNode, document.body) : pageNode;
};

export default RadioPage;
