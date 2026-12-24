import {
  createContext,
  useContext,
  useState,
  type ReactNode,
  useCallback,
  useRef,
  useEffect,
  useReducer,
  useMemo,
} from 'react';
import type { Theme, AudioIntent } from '../utils/userPrefs';
import { loadPrefs } from '../utils/userPrefs';
import { ActiveSong } from '../types';
import { isAutomatedEnv } from '../utils/env';
import { audioManager } from '../audio/audioManager';
import { navReducer, initialNavState, type PageId, type CinemaTab } from './navigationController';
import { historyLayerManager } from './historyLayerManager';
import { buildNlUrl, parseNlLocation, type ParsedNlRoute } from '../utils/nlRouter';
import { registerAppNavActions } from './profileDeepLinkBus';
import { triggerLuminousFlash } from '../transitions/luminousFlash';
import { trackVaultActivity } from '../features/universalVault/vaultActivityQueue';
import { subscribeAdminCommandCenter } from '../features/admin/adminCommandCenterBus';
import { recordNavEntry, updateCurrentScrollY } from '../core/navigationHistoryStack';

const VALID_LIQUID_MODES = ['orbs', 'video', 'sun', 'books', 'audiobooks'] as const;
export type LiquidMode = (typeof VALID_LIQUID_MODES)[number];
export type ArtTab = 'photos' | 'drawings' | 'avatars';

export interface AppThemeLangContextType {
  theme: Theme;
  setTheme: React.Dispatch<React.SetStateAction<Theme>>;
}

export interface AppNavigationContextType {
  loaded: boolean;
  activePage: PageId;
  isTransitioning: boolean;
  isGamesOpen: boolean;
  isMoviesOpen: boolean;
  isSeriesOpen: boolean;
  isAnimeOpen: boolean;
  isCartoonOpen: boolean;
  isSharatOpen: boolean;
  isNoirOpen: boolean;
  isCommercialsOpen: boolean;
  isTvOpen: boolean;
  isRetroOpen: boolean;
  isXpOpen: boolean;
  isMusicOpen: boolean;
  isMusicBattleOpen: boolean;
  musicBattleLeagueSlug?: string;
  isRadioOpen: boolean;
  isEarthOpen: boolean;
  isRoomOpen: boolean;
  isAccountsOpen: boolean;
  isPortraitOpen: boolean;
  isLiquidGlassOpen: boolean;
  liquidGlassMode: LiquidMode;
  isArtOpen: boolean;
  artTab: ArtTab;
  isMagazinesOpen: boolean;
  isMangaOpen: boolean;
  isPoetryOpen: boolean;
  isQuranOpen: boolean;
  isSubOpen: boolean;
  isTxtToAudioOpen: boolean;
  isBgReOpen: boolean;
  isAiImagesOpen: boolean;
  isPhotoLabOpen: boolean;
  isChatOpen: boolean;
  isVideoLabOpen: boolean;
  isAudioLabOpen: boolean;
  isDesignLabOpen: boolean;
  isMotionLabOpen: boolean;
  isVectorLabOpen: boolean;
  isPdfLabOpen: boolean;
  isDeckLabOpen: boolean;
  isSheetLabOpen: boolean;
  isWordLabOpen: boolean;
  isCadLabOpen: boolean;
  isThreeDLabOpen: boolean;
  isConverterOpen: boolean;
  isCallOpen: boolean;
  isAiVideoOpen: boolean;
  isVoiceCloningOpen: boolean;
  isVocalRemoverOpen: boolean;
  isAiMusicOpen: boolean;
  isAiStyleLabOpen: boolean;
  isAdminPageOpen: boolean;
}

export interface AppUiContextType {
  audioIntent: AudioIntent;
  ambientColor: string | null;
  activeSong: ActiveSong | null;
  currentPage: string;
  /** true when a game is selected and actively running (selectedId !== null) */
  isGameActive: boolean;
  isMovieActive: boolean;
  isSeriesActive: boolean;
  isAnimeActive: boolean;
  isCartoonActive: boolean;
  isTvActive: boolean;
}

export interface AppActionsContextType {
  setTheme: React.Dispatch<React.SetStateAction<Theme>>;
  setAudioIntent: React.Dispatch<React.SetStateAction<AudioIntent>>;
  setAmbientColor: (color: string | null) => void;
  setActiveSong: (song: ActiveSong | null) => void;
  setLoaded: (loaded: boolean) => void;
  setCurrentPage: (page: string) => void;
  openMainHome: () => void;
  returnToWelcome: () => void;
  navigateTo: (page: PageId, cinemaTab?: CinemaTab) => void;
  endTransition: () => void;
  openGames: () => void;
  closeGames: () => void;
  setGameActive: (v: boolean) => void;
  registerGameBack: (fn: () => void) => void;
  callGameBack: () => void;
  openMovies: () => void;
  closeMovies: () => void;
  setMovieActive: (v: boolean) => void;
  registerMovieBack: (fn: () => void) => void;
  callMovieBack: () => void;
  openSeries: () => void;
  closeSeries: () => void;
  setSeriesActive: (v: boolean) => void;
  registerSeriesBack: (fn: () => void) => void;
  callSeriesBack: () => void;
  openAnime: () => void;
  closeAnime: () => void;
  setAnimeActive: (v: boolean) => void;
  registerAnimeBack: (fn: () => void) => void;
  callAnimeBack: () => void;
  openCartoon: () => void;
  closeCartoon: () => void;
  setCartoonActive: (v: boolean) => void;
  registerCartoonBack: (fn: () => void) => void;
  callCartoonBack: () => void;
  openSharat: () => void;
  closeSharat: () => void;
  openNoir: () => void;
  closeNoir: () => void;
  openCommercials: () => void;
  closeCommercials: () => void;
  openTv: () => void;
  closeTv: () => void;
  setTvActive: (v: boolean) => void;
  registerTvBack: (fn: () => void) => void;
  callTvBack: () => void;
  openRetro: () => void;
  closeRetro: () => void;
  openXp: () => void;
  closeXp: () => void;
  openMusic: () => void;
  closeMusic: () => void;
  openMusicBattle: (leagueSlug?: string) => void;
  closeMusicBattle: () => void;
  openRadio: () => void;
  closeRadio: () => void;
  openEarth: () => void;
  closeEarth: () => void;
  openRoom: () => void;
  closeRoom: () => void;
  openAccounts: () => void;
  closeAccounts: () => void;
  openPortrait: () => void;
  closePortrait: () => void;
  openLiquidGlass: (mode?: LiquidMode | unknown) => void;
  closeLiquidGlass: () => void;
  setArtTab: (tab: ArtTab) => void;
  openArt: (tab?: ArtTab) => void;
  closeArt: () => void;
  openMagazines: () => void;
  closeMagazines: () => void;
  openManga: () => void;
  closeManga: () => void;
  openPoetry: () => void;
  closePoetry: () => void;
  openQuran: () => void;
  closeQuran: () => void;
  openSub: () => void;
  closeSub: () => void;
  openTxtToAudio: () => void;
  closeTxtToAudio: () => void;
  openBgRe: () => void;
  closeBgRe: () => void;
  openAiImages: () => void;
  closeAiImages: () => void;
  openPhotoLab: () => void;
  closePhotoLab: () => void;
  openChat: () => void;
  closeChat: () => void;
  openVideoLab: () => void;
  closeVideoLab: () => void;
  openAudioLab: () => void;
  closeAudioLab: () => void;
  openDesignLab: () => void;
  closeDesignLab: () => void;
  openMotionLab: () => void;
  closeMotionLab: () => void;
  openVectorLab: () => void;
  closeVectorLab: () => void;
  openPdfLab: () => void;
  closePdfLab: () => void;
  openDeckLab: () => void;
  closeDeckLab: () => void;
  openSheetLab: () => void;
  closeSheetLab: () => void;
  openWordLab: () => void;
  closeWordLab: () => void;
  openCadLab: () => void;
  closeCadLab: () => void;
  openThreeDLab: () => void;
  closeThreeDLab: () => void;
  openConverter: () => void;
  closeConverter: () => void;
  openCall: () => void;
  closeCall: () => void;
  openAiVideo: () => void;
  closeAiVideo: () => void;
  openVoiceCloning: () => void;
  closeVoiceCloning: () => void;
  openVocalRemover: () => void;
  closeVocalRemover: () => void;
  openAiMusic: () => void;
  closeAiMusic: () => void;
  openAiStyleLab: () => void;
  closeAiStyleLab: () => void;
  openAdminCommandCenter: () => void;
  closeAdminCommandCenter: () => void;
}

export type AppContextType = AppThemeLangContextType &
  AppNavigationContextType &
  AppUiContextType &
  AppActionsContextType;

const AppThemeLangContext = createContext<AppThemeLangContextType | undefined>(undefined);
const AppNavigationContext = createContext<AppNavigationContextType | undefined>(undefined);
const AppUiContext = createContext<AppUiContextType | undefined>(undefined);
const AppActionsContext = createContext<AppActionsContextType | undefined>(undefined);
const AppContext = createContext<AppContextType | undefined>(undefined);

const normalizeRouteUrl = (u: string) => {
  const [path, search] = u.split('?');
  const cleanPath = path.replace(/\/+$/, '') || '/';
  return search ? `${cleanPath}?${search}` : cleanPath;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const initialPrefsRef = useRef<ReturnType<typeof loadPrefs> | null>(null);
  if (initialPrefsRef.current === null) {
    initialPrefsRef.current = loadPrefs();
  }
  const initialRouteRef = useRef<ParsedNlRoute | null>(null);
  if (initialRouteRef.current === null) {
    initialRouteRef.current = parseNlLocation();
  }
  const initialRoute = initialRouteRef.current;

  const theme: Theme = 'midnight';
  const setTheme: React.Dispatch<React.SetStateAction<Theme>> = useCallback(() => {
    // Theme is permanently locked to the default 'midnight' Cosmic Dark Liquid-Glass mode.
  }, []);

  const [audioIntent, setAudioIntent] = useState<AudioIntent>(initialPrefsRef.current.audioIntent);
  const [ambientColor, setAmbientColor] = useState<string | null>(null);
  const [activeSong, setActiveSong] = useState<ActiveSong | null>(null);
  const isAutomatedCtx = isAutomatedEnv();

  const [loaded, setLoadedRaw] = useState(() => {
    const hasDirectBootSignal =
      typeof window !== 'undefined' &&
      (new URLSearchParams(window.location.search).has('q') ||
        new URLSearchParams(window.location.search).has('song') ||
        Boolean(document.getElementById('root')?.dataset.nlSongId));
    const forceLauncherParam =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('launcher') === '1';
    return (
      !forceLauncherParam &&
      (isAutomatedCtx ||
        initialRoute.page !== 'home' ||
        Boolean(initialRoute.explicitHome) ||
        Boolean(initialRoute.profileOpen) ||
        Boolean(initialRoute.adminCommandCenter) ||
        Boolean(initialRoute.adminArchiveScope) ||
        hasDirectBootSignal)
    );
  });

  const loadedRef = useRef(loaded);
  const setLoaded = useCallback((next: boolean) => {
    loadedRef.current = next;
    setLoadedRaw(next);
  }, []);

  const isBootHydratingRef = useRef(true);
  useEffect(() => {
    const id = window.setTimeout(() => {
      isBootHydratingRef.current = false;
    }, 50);
    return () => window.clearTimeout(id);
  }, []);

  const [currentPage, setCurrentPage] = useState('home');
  const isPopStateNavRef = useRef(false);

  const [nav, dispatch] = useReducer(
    navReducer,
    initialRoute.page !== 'home'
      ? {
          activePage: initialRoute.page,
          cinemaTab: initialRoute.cinemaTab ?? 'movies',
          transitioning: false,
        }
      : initialNavState,
  );

  const [liquidGlassMode, setLiquidGlassMode] = useState<LiquidMode>(() => {
    if (initialRoute.page === 'liquidGlass' && initialRoute.liquidGlassMode) {
      return initialRoute.liquidGlassMode;
    }
    if (typeof window === 'undefined') return 'orbs';
    try {
      const stored = window.sessionStorage.getItem('nl_lg_initial_mode');
      if (stored && (VALID_LIQUID_MODES as readonly string[]).includes(stored)) {
        return stored as LiquidMode;
      }
    } catch {
      /* ignore */
    }
    return 'orbs';
  });

  const [artTab, setArtTabState] = useState<ArtTab>(() => {
    if (initialRoute.page === 'art' && initialRoute.artTab) {
      return initialRoute.artTab;
    }
    return 'photos';
  });

  const [musicBattleLeagueSlug, setMusicBattleLeagueSlug] = useState<string | undefined>(() => {
    if (initialRoute.page === 'musicBattle' && initialRoute.leagueSlug) {
      return initialRoute.leagueSlug;
    }
    return undefined;
  });

  const activePageRef = useRef<PageId>(nav.activePage);
  const cinemaTabRef = useRef<CinemaTab>(nav.cinemaTab);
  const liquidGlassModeRef = useRef<LiquidMode>(liquidGlassMode);
  const artTabRef = useRef<ArtTab>(artTab);
  const musicBattleLeagueSlugRef = useRef<string | undefined>(musicBattleLeagueSlug);
  activePageRef.current = nav.activePage;
  cinemaTabRef.current = nav.cinemaTab;
  liquidGlassModeRef.current = liquidGlassMode;
  artTabRef.current = artTab;
  musicBattleLeagueSlugRef.current = musicBattleLeagueSlug;

  const [isGameActive, setGameActive] = useState(false);
  const gameBackRef = useRef<(() => void) | null>(null);

  const [isMovieActive, setMovieActive] = useState(false);
  const movieBackRef = useRef<(() => void) | null>(null);

  const [isSeriesActive, setSeriesActive] = useState(false);
  const seriesBackRef = useRef<(() => void) | null>(null);

  const [isAnimeActive, setAnimeActive] = useState(false);
  const animeBackRef = useRef<(() => void) | null>(null);

  const [isCartoonActive, setCartoonActive] = useState(false);
  const cartoonBackRef = useRef<(() => void) | null>(null);

  const [isTvActive, setTvActive] = useState(false);
  const tvBackRef = useRef<(() => void) | null>(null);

  const registerGameBack = useCallback((fn: () => void) => {
    gameBackRef.current = fn;
  }, []);
  const callGameBack = useCallback(() => {
    gameBackRef.current?.();
  }, []);

  const registerMovieBack = useCallback((fn: () => void) => {
    movieBackRef.current = fn;
  }, []);
  const callMovieBack = useCallback(() => {
    movieBackRef.current?.();
  }, []);

  const registerSeriesBack = useCallback((fn: () => void) => {
    seriesBackRef.current = fn;
  }, []);
  const callSeriesBack = useCallback(() => {
    seriesBackRef.current?.();
  }, []);

  const registerAnimeBack = useCallback((fn: () => void) => {
    animeBackRef.current = fn;
  }, []);
  const callAnimeBack = useCallback(() => {
    animeBackRef.current?.();
  }, []);

  const registerCartoonBack = useCallback((fn: () => void) => {
    cartoonBackRef.current = fn;
  }, []);
  const callCartoonBack = useCallback(() => {
    cartoonBackRef.current?.();
  }, []);

  const registerTvBack = useCallback((fn: () => void) => {
    tvBackRef.current = fn;
  }, []);
  const callTvBack = useCallback(() => {
    tvBackRef.current?.();
  }, []);

  const prevPageRef = useRef<PageId>(initialRoute.page);

  const pushRouteUrl = useCallback((route: Partial<ParsedNlRoute>) => {
    if (typeof window === 'undefined' || isPopStateNavRef.current) return;
    const targetUrl = buildNlUrl(route);
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (normalizeRouteUrl(currentUrl) === normalizeRouteUrl(targetUrl)) return;
    try {
      window.history.pushState({ nlRoute: targetUrl }, '', targetUrl);
    } catch {
      // Ignore restricted history API contexts
    }
  }, []);

  // FIX: Reads artTabRef.current instead of artTab state so navigateWithRoute is 100% static ([]).
  const navigateWithRoute = useCallback(
    (
      page: PageId,
      cinemaTab?: CinemaTab,
      overrides?: {
        liquidGlassMode?: LiquidMode;
        artTab?: ArtTab;
        leagueSlug?: string;
        explicitHome?: boolean;
      },
    ) => {
      const prevPage = activePageRef.current;
      const prevCinemaTab = cinemaTabRef.current;
      const prevLiquidMode = liquidGlassModeRef.current;
      const prevArtTab = artTabRef.current;
      const nextCinemaTab = cinemaTab ?? prevCinemaTab;
      const nextLiquidMode = overrides?.liquidGlassMode ?? prevLiquidMode;
      const nextArtTab = overrides?.artTab ?? prevArtTab;
      const nextLeagueSlug =
        page === 'musicBattle'
          ? overrides && 'leagueSlug' in overrides
            ? overrides.leagueSlug
            : musicBattleLeagueSlugRef.current
          : undefined;
      const nextExplicitHome =
        page === 'home'
          ? overrides && 'explicitHome' in overrides
            ? overrides.explicitHome
            : loadedRef.current
          : undefined;

      const isPageChanged = page !== prevPage;
      const isCinemaTabChanged =
        page === 'cinema' && prevPage === 'cinema' && nextCinemaTab !== prevCinemaTab;
      const isLiquidModeChanged =
        page === 'liquidGlass' && prevPage === 'liquidGlass' && nextLiquidMode !== prevLiquidMode;
      const isArtTabChanged =
        page === 'art' && prevPage === 'art' && nextArtTab !== prevArtTab;
      const isEnteringFromWelcome =
        !loadedRef.current && (page !== 'home' || Boolean(nextExplicitHome));

      if (
        !isBootHydratingRef.current &&
        !isPopStateNavRef.current &&
        (isPageChanged ||
          isCinemaTabChanged ||
          isLiquidModeChanged ||
          isArtTabChanged ||
          isEnteringFromWelcome)
      ) {
        triggerLuminousFlash({ source: 'route' });
        trackVaultActivity({
          domain: 'nav_search',
          tool: 'navigation',
          action: 'navigate_page',
          title:
            page === 'cinema'
              ? `cinema:${nextCinemaTab}`
              : page === 'liquidGlass'
                ? `liquidGlass:${nextLiquidMode}`
                : page === 'art'
                  ? `art:${nextArtTab}`
                  : page,
          itemId: page,
        });
      }

      if (!isPopStateNavRef.current) {
        historyLayerManager.clearAllLayersForRouteChange();
      }
      if (page !== 'home' || nextExplicitHome) {
        setLoaded(true);
      }
      activePageRef.current = page;
      cinemaTabRef.current = nextCinemaTab;
      if (overrides?.liquidGlassMode) {
        liquidGlassModeRef.current = overrides.liquidGlassMode;
      }
      if (overrides?.artTab) {
        artTabRef.current = overrides.artTab;
      }
      if (page === 'musicBattle') {
        musicBattleLeagueSlugRef.current = nextLeagueSlug;
      } else {
        musicBattleLeagueSlugRef.current = undefined;
      }
      const nextRoute: Partial<ParsedNlRoute> = {
        page,
        explicitHome: page === 'home' ? nextExplicitHome : undefined,
        cinemaTab: page === 'cinema' ? cinemaTab ?? 'movies' : undefined,
        liquidGlassMode: page === 'liquidGlass' ? nextLiquidMode : undefined,
        artTab: page === 'art' ? nextArtTab : undefined,
        leagueSlug: page === 'musicBattle' ? nextLeagueSlug : undefined,
      };

      if (
        !isPopStateNavRef.current &&
        (isPageChanged ||
          isCinemaTabChanged ||
          isLiquidModeChanged ||
          isArtTabChanged ||
          isEnteringFromWelcome)
      ) {
        updateCurrentScrollY();
        recordNavEntry({
          page,
          url: buildNlUrl(nextRoute),
          cinemaTab: page === 'cinema' ? nextCinemaTab : undefined,
        });
      }

      dispatch({ type: 'NAVIGATE', page, cinemaTab });
      pushRouteUrl(nextRoute);
    },
    [pushRouteUrl, setLoaded],
  );

  const openMainHome = useCallback(() => {
    setLoaded(true);
    navigateWithRoute('home', undefined, { explicitHome: true });
  }, [navigateWithRoute, setLoaded]);

  const navigateTo = useCallback(
    (page: PageId, cinemaTab?: CinemaTab) => {
      navigateWithRoute(page, cinemaTab);
    },
    [navigateWithRoute],
  );

  useEffect(() => {
    const page = nav.activePage;
    const prev = prevPageRef.current;
    if (page === prev) return;

    if (prev === 'games') {
      gameBackRef.current = null;
      setGameActive(false);
      try { audioManager.releaseBg('games_mode'); } catch {}
    }
    if (prev === 'cinema') {
      movieBackRef.current = null;
      setMovieActive(false);
      seriesBackRef.current = null;
      setSeriesActive(false);
      try { audioManager.releaseBg('movies_mode'); audioManager.releaseBg('series_mode'); } catch {}
    }
    if (prev === 'anime') {
      animeBackRef.current = null;
      setAnimeActive(false);
      try { audioManager.releaseBg('anime_mode'); } catch {}
    }
    if (prev === 'cartoon') {
      cartoonBackRef.current = null;
      setCartoonActive(false);
      try { audioManager.releaseBg('cartoon_mode'); } catch {}
    }
    if (prev === 'sharat') { try { audioManager.releaseBg('sharat_mode'); } catch {} }
    if (prev === 'noir') { try { audioManager.releaseBg('noir_mode'); } catch {} }
    if (prev === 'commercials') { try { audioManager.releaseBg('commercials_mode'); } catch {} }
    if (prev === 'tv') {
      tvBackRef.current = null;
      setTvActive(false);
      try { audioManager.releaseBg('tv_mode'); audioManager.stop('tv'); } catch {}
    }
    if (prev === 'retro') { try { audioManager.releaseBg('retro_mode'); audioManager.stop('retro'); } catch {} }
    if (prev === 'xp') { try { audioManager.releaseBg('xp_mode'); audioManager.stop('xp'); } catch {} }
    if (prev === 'music') { try { audioManager.releaseBg('music_mode'); } catch {} }
    if (prev === 'musicBattle') { try { audioManager.releaseBg('musicBattle_mode'); } catch {} }
    if (prev === 'radio') { try { audioManager.releaseBg('radio_mode'); } catch {} }
    if (prev === 'room') { try { audioManager.releaseBg('room_mode'); } catch {} }
    if (prev === 'portrait') { try { audioManager.releaseBg('portrait_mode'); audioManager.stop('portrait'); } catch {} }
    if (prev === 'liquidGlass') { try { audioManager.releaseBg('liquidGlass_mode'); audioManager.stop('liquidGlass'); } catch {} }
    if (prev === 'magazines') { try { audioManager.releaseBg('magazines_mode'); } catch {} }
    if (prev === 'manga') { try { audioManager.releaseBg('manga_mode'); } catch {} }
    if (prev === 'poetry') { try { audioManager.releaseBg('poetry_mode'); } catch {} }
    if (prev === 'quran') { try { audioManager.releaseBg('quran_mode'); audioManager.releaseBg('quran_reading'); audioManager.stop('quran'); } catch {} }
    if (prev === 'sub') { try { audioManager.releaseBg('sub_mode'); } catch {} }
    if (prev === 'txtToAudio') { try { audioManager.releaseBg('txtToAudio_mode'); audioManager.releaseBg('txt_to_audio_mode'); } catch {} }
    if (prev === 'bgRe') { try { audioManager.releaseBg('bgRe_mode'); audioManager.releaseBg('bg_re_mode'); } catch {} }
    if (prev === 'aiImages') { try { audioManager.releaseBg('aiImages_mode'); audioManager.releaseBg('ai_images_mode'); } catch {} }
    if (prev === 'photoLab') { try { audioManager.releaseBg('photoLab_mode'); audioManager.releaseBg('photo_lab_mode'); } catch {} }
    if (prev === 'chat') { try { audioManager.releaseBg('chat_mode'); } catch {} }
    if (
      prev === 'videoLab' ||
      prev === 'audioLab' ||
      prev === 'designLab' ||
      prev === 'motionLab' ||
      prev === 'vectorLab' ||
      prev === 'pdfLab' ||
      prev === 'deckLab' ||
      prev === 'sheetLab' ||
      prev === 'wordLab' ||
      prev === 'cadLab' ||
      prev === 'threeDLab'
    ) {
      try { audioManager.releaseBg(`${prev}_mode`); } catch {}
    }
    if (prev === 'converter') { try { audioManager.releaseBg('converter_mode'); } catch {} }
    if (prev === 'call') { try { audioManager.releaseBg('call_mode'); audioManager.releaseBg('call_page_open'); } catch {} }
    if (prev === 'aiVideo') { try { audioManager.releaseBg('aiVideo_mode'); } catch {} }
    if (prev === 'voiceCloning') { try { audioManager.releaseBg('voiceCloning_mode'); } catch {} }
    if (prev === 'vocalRemover') { try { audioManager.releaseBg('vocalRemover_mode'); } catch {} }
    if (prev === 'aiMusic') { try { audioManager.releaseBg('aiMusic_mode'); } catch {} }
    if (prev === 'aiStyleLab') { try { audioManager.releaseBg('aiStyleLab_mode'); } catch {} }
    if (prev === 'admin') { try { audioManager.releaseBg('admin_mode'); } catch {} }

    if (page !== 'home' && page !== 'accounts') {
      try { audioManager.stop('bg'); } catch {}
      const reason =
        page === 'cinema'
          ? nav.cinemaTab === 'series'
            ? 'series_mode'
            : 'movies_mode'
          : `${page}_mode`;
      try { audioManager.suppressBg(reason); } catch {}
    }

    prevPageRef.current = page;
  }, [nav.activePage, nav.cinemaTab]);

  const endTransition = useCallback(() => dispatch({ type: 'TRANSITION_END' }), []);

  // Prompt 1 Section 5.4: Only canonicalize legacy ?view=/?id=/?song= URLs or legacy /NL/ prefix;
  // never strip harmless query params such as ?lng=en.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (
      params.has('q') ||
      params.has('code') ||
      params.has('error') ||
      window.location.hash.includes('access_token=')
    ) {
      return;
    }
    const parsed = initialRouteRef.current ?? parseNlLocation();
    const hasLegacyNlPrefix = /^\/NL(\/|$)/i.test(window.location.pathname);
    if (!parsed.isLegacyQuery && !hasLegacyNlPrefix) {
      return;
    }
    const canonicalUrl = buildNlUrl(parsed);
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (normalizeRouteUrl(currentUrl) !== normalizeRouteUrl(canonicalUrl)) {
      try {
        window.history.replaceState(
          {
            ...(typeof window.history.state === 'object' && window.history.state !== null
              ? window.history.state
              : {}),
            nlRoute: canonicalUrl,
          },
          '',
          canonicalUrl,
        );
      } catch {
        /* ignore */
      }
    }
  }, []);

  // Register route-level popstate fallback with historyLayerManager (fires ONLY when modal stack is empty)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    return historyLayerManager.setRoutePopHandler(() => {
      const parsed = parseNlLocation(window.location);
      const prevPage = activePageRef.current;
      const prevCinemaTab = cinemaTabRef.current;
      const prevLiquidMode = liquidGlassModeRef.current;
      const prevArtTab = artTabRef.current;
      const nextCinemaTab = parsed.cinemaTab ?? prevCinemaTab;
      const nextLiquidMode =
        parsed.liquidGlassMode ?? (parsed.page === 'liquidGlass' ? 'orbs' : prevLiquidMode);
      const nextArtTab =
        parsed.artTab ?? (parsed.page === 'art' ? 'photos' : prevArtTab);
      const didRouteChange =
        parsed.page !== prevPage ||
        (parsed.page === 'cinema' && nextCinemaTab !== prevCinemaTab) ||
        (parsed.page === 'liquidGlass' && nextLiquidMode !== prevLiquidMode) ||
        (parsed.page === 'art' && nextArtTab !== prevArtTab);

      if (didRouteChange && loadedRef.current && !isBootHydratingRef.current) {
        triggerLuminousFlash({
          originX: window.innerWidth * 0.5,
          originY: window.innerHeight * 0.5,
          source: 'popstate',
        });
      }

      isPopStateNavRef.current = true;
      endTransition();
      if (parsed.page === 'liquidGlass' && parsed.liquidGlassMode) {
        liquidGlassModeRef.current = parsed.liquidGlassMode;
        setLiquidGlassMode(parsed.liquidGlassMode);
        try {
          if (parsed.liquidGlassMode !== 'orbs') {
            window.sessionStorage.setItem('nl_lg_initial_mode', parsed.liquidGlassMode);
          } else {
            window.sessionStorage.removeItem('nl_lg_initial_mode');
          }
        } catch {
          /* ignore */
        }
      }
      if (parsed.page === 'art' && parsed.artTab) {
        artTabRef.current = parsed.artTab;
        setArtTabState(parsed.artTab);
      }
      if (parsed.page === 'musicBattle') {
        musicBattleLeagueSlugRef.current = parsed.leagueSlug;
        setMusicBattleLeagueSlug(parsed.leagueSlug);
      } else {
        musicBattleLeagueSlugRef.current = undefined;
        setMusicBattleLeagueSlug(undefined);
      }
      if (parsed.page !== 'home' || parsed.explicitHome) {
        setLoaded(true);
      } else if (!isAutomatedCtx) {
        setLoaded(false);
      }
      activePageRef.current = parsed.page;
      cinemaTabRef.current = nextCinemaTab;
      dispatch({ type: 'NAVIGATE', page: parsed.page, cinemaTab: parsed.cinemaTab });
      window.setTimeout(() => {
        isPopStateNavRef.current = false;
      }, 0);
    });
  }, [endTransition, isAutomatedCtx, setLoaded]);

  useEffect(() => {
    if (!nav.transitioning) return undefined;
    const t = setTimeout(() => dispatch({ type: 'TRANSITION_END' }), 50);
    return () => clearTimeout(t);
  }, [nav.transitioning]);

  const openGames = useCallback(() => navigateWithRoute('games'), [navigateWithRoute]);
  const closeGames = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openMovies = useCallback(() => navigateWithRoute('cinema', 'movies'), [navigateWithRoute]);
  const closeMovies = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openSeries = useCallback(() => navigateWithRoute('cinema', 'series'), [navigateWithRoute]);
  const closeSeries = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openAnime = useCallback(() => navigateWithRoute('anime'), [navigateWithRoute]);
  const closeAnime = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openCartoon = useCallback(() => navigateWithRoute('cartoon'), [navigateWithRoute]);
  const closeCartoon = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openSharat = useCallback(() => navigateWithRoute('sharat'), [navigateWithRoute]);
  const closeSharat = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openNoir = useCallback(() => navigateWithRoute('noir'), [navigateWithRoute]);
  const closeNoir = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openCommercials = useCallback(() => navigateWithRoute('commercials'), [navigateWithRoute]);
  const closeCommercials = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openTv = useCallback(() => navigateWithRoute('tv'), [navigateWithRoute]);
  const closeTv = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openRetro = useCallback(() => navigateWithRoute('retro'), [navigateWithRoute]);
  const closeRetro = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openXp = useCallback(() => navigateWithRoute('xp'), [navigateWithRoute]);
  const closeXp = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openMusic = useCallback(() => navigateWithRoute('music'), [navigateWithRoute]);
  const closeMusic = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openMusicBattle = useCallback(
    (leagueSlug?: string) => {
      musicBattleLeagueSlugRef.current = leagueSlug;
      setMusicBattleLeagueSlug(leagueSlug);
      navigateWithRoute('musicBattle', undefined, { leagueSlug });
    },
    [navigateWithRoute],
  );
  const closeMusicBattle = useCallback(() => {
    musicBattleLeagueSlugRef.current = undefined;
    setMusicBattleLeagueSlug(undefined);
    navigateWithRoute('home');
  }, [navigateWithRoute]);
  const openAccounts = useCallback(() => navigateWithRoute('accounts'), [navigateWithRoute]);
  const closeAccounts = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openPortrait = useCallback(() => navigateWithRoute('portrait'), [navigateWithRoute]);
  const closePortrait = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);

  const openLiquidGlass = useCallback(
    (mode?: LiquidMode | unknown) => {
      const resolvedMode: LiquidMode =
        typeof mode === 'string' && (VALID_LIQUID_MODES as readonly string[]).includes(mode)
          ? (mode as LiquidMode)
          : 'orbs';
      try {
        if (typeof window !== 'undefined') {
          if (resolvedMode === 'orbs') window.sessionStorage.removeItem('nl_lg_initial_mode');
          else window.sessionStorage.setItem('nl_lg_initial_mode', resolvedMode);
        }
      } catch {
        /* ignore */
      }
      setLiquidGlassMode(resolvedMode);
      navigateWithRoute('liquidGlass', undefined, { liquidGlassMode: resolvedMode });
    },
    [navigateWithRoute],
  );

  const closeLiquidGlass = useCallback(() => {
    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('nl_lg_initial_mode');
      }
    } catch {
      /* ignore */
    }
    liquidGlassModeRef.current = 'orbs';
    setLiquidGlassMode('orbs');
    navigateWithRoute('home');
  }, [navigateWithRoute]);

  // FIX: Reads activePageRef.current so setArtTab is 100% referentially static.
  const setArtTab = useCallback(
    (tab: ArtTab) => {
      if (
        activePageRef.current === 'art' &&
        artTabRef.current !== tab &&
        !isBootHydratingRef.current &&
        !isPopStateNavRef.current
      ) {
        triggerLuminousFlash({ source: 'route' });
      }
      artTabRef.current = tab;
      setArtTabState(tab);
      if (activePageRef.current === 'art') {
        pushRouteUrl({ page: 'art', artTab: tab });
      }
    },
    [pushRouteUrl],
  );

  const openArt = useCallback(
    (tab: ArtTab = 'photos') => {
      setArtTabState(tab);
      navigateWithRoute('art', undefined, { artTab: tab });
    },
    [navigateWithRoute],
  );

  const closeArt = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openMagazines = useCallback(() => navigateWithRoute('magazines'), [navigateWithRoute]);
  const closeMagazines = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openManga = useCallback(() => navigateWithRoute('manga'), [navigateWithRoute]);
  const closeManga = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openRadio = useCallback(() => navigateWithRoute('radio'), [navigateWithRoute]);
  const closeRadio = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openEarth = useCallback(() => navigateWithRoute('earth'), [navigateWithRoute]);
  const closeEarth = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openRoom = useCallback(() => navigateWithRoute('room'), [navigateWithRoute]);
  const closeRoom = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openPoetry = useCallback(() => navigateWithRoute('poetry'), [navigateWithRoute]);
  const closePoetry = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openQuran = useCallback(() => navigateWithRoute('quran'), [navigateWithRoute]);
  const closeQuran = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openSub = useCallback(() => navigateWithRoute('sub'), [navigateWithRoute]);
  const closeSub = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openTxtToAudio = useCallback(() => navigateWithRoute('txtToAudio'), [navigateWithRoute]);
  const closeTxtToAudio = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openBgRe = useCallback(() => navigateWithRoute('bgRe'), [navigateWithRoute]);
  const closeBgRe = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openAiImages = useCallback(() => navigateWithRoute('aiImages'), [navigateWithRoute]);
  const closeAiImages = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openPhotoLab = useCallback(() => navigateWithRoute('photoLab'), [navigateWithRoute]);
  const closePhotoLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openChat = useCallback(() => navigateWithRoute('chat'), [navigateWithRoute]);
  const closeChat = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openVideoLab = useCallback(() => navigateWithRoute('videoLab'), [navigateWithRoute]);
  const closeVideoLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openAudioLab = useCallback(() => navigateWithRoute('audioLab'), [navigateWithRoute]);
  const closeAudioLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openDesignLab = useCallback(() => navigateWithRoute('designLab'), [navigateWithRoute]);
  const closeDesignLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openMotionLab = useCallback(() => navigateWithRoute('motionLab'), [navigateWithRoute]);
  const closeMotionLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openVectorLab = useCallback(() => navigateWithRoute('vectorLab'), [navigateWithRoute]);
  const closeVectorLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openPdfLab = useCallback(() => navigateWithRoute('pdfLab'), [navigateWithRoute]);
  const closePdfLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openDeckLab = useCallback(() => navigateWithRoute('deckLab'), [navigateWithRoute]);
  const closeDeckLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openSheetLab = useCallback(() => navigateWithRoute('sheetLab'), [navigateWithRoute]);
  const closeSheetLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openWordLab = useCallback(() => navigateWithRoute('wordLab'), [navigateWithRoute]);
  const closeWordLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openCadLab = useCallback(() => navigateWithRoute('cadLab'), [navigateWithRoute]);
  const closeCadLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openThreeDLab = useCallback(() => navigateWithRoute('threeDLab'), [navigateWithRoute]);
  const closeThreeDLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openConverter = useCallback(() => navigateWithRoute('converter'), [navigateWithRoute]);
  const closeConverter = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openCall = useCallback(() => navigateWithRoute('call'), [navigateWithRoute]);
  const closeCall = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openAiVideo = useCallback(() => navigateWithRoute('aiVideo'), [navigateWithRoute]);
  const closeAiVideo = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openVoiceCloning = useCallback(() => navigateWithRoute('voiceCloning'), [navigateWithRoute]);
  const closeVoiceCloning = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openVocalRemover = useCallback(() => navigateWithRoute('vocalRemover'), [navigateWithRoute]);
  const closeVocalRemover = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openAiMusic = useCallback(() => navigateWithRoute('aiMusic'), [navigateWithRoute]);
  const closeAiMusic = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openAiStyleLab = useCallback(() => navigateWithRoute('aiStyleLab'), [navigateWithRoute]);
  const closeAiStyleLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);
  const openAdminCommandCenter = useCallback(() => navigateWithRoute('admin'), [navigateWithRoute]);
  const closeAdminCommandCenter = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);

  useEffect(() => {
    return subscribeAdminCommandCenter((open) => {
      if (open) {
        navigateWithRoute('admin');
      } else if (activePageRef.current === 'admin') {
        navigateWithRoute('home');
      }
    });
  }, [navigateWithRoute]);

  useEffect(() => {
    registerAppNavActions({
      openArt,
      openLiquidGlass,
      openMagazines,
      openManga,
      openPoetry,
      openMovies,
      openSeries,
      openAnime,
      openCartoon,
      openSharat,
      openMusic,
      openGames,
      openTv,
      openNoir,
      openCommercials,
      openRadio,
      openMusicBattle,
    });
    return () => registerAppNavActions(null);
  }, [
    openArt,
    openLiquidGlass,
    openMagazines,
    openManga,
    openPoetry,
    openMovies,
    openSeries,
    openAnime,
    openCartoon,
    openSharat,
    openMusic,
    openGames,
    openTv,
    openNoir,
    openCommercials,
    openRadio,
    openMusicBattle,
  ]);

  const returnToWelcome = useCallback(() => {
    if (loadedRef.current && !isBootHydratingRef.current) {
      triggerLuminousFlash({ source: 'returnToWelcome' });
    }
    historyLayerManager.clearAllLayersForRouteChange();
    gameBackRef.current = null;
    setGameActive(false);
    movieBackRef.current = null;
    setMovieActive(false);
    seriesBackRef.current = null;
    setSeriesActive(false);
    animeBackRef.current = null;
    setAnimeActive(false);
    cartoonBackRef.current = null;
    setCartoonActive(false);
    tvBackRef.current = null;
    setTvActive(false);
    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('nl_lg_initial_mode');
      }
    } catch {
      /* ignore */
    }
    liquidGlassModeRef.current = 'orbs';
    setLiquidGlassMode('orbs');
    musicBattleLeagueSlugRef.current = undefined;
    setMusicBattleLeagueSlug(undefined);
    activePageRef.current = 'home';
    cinemaTabRef.current = 'movies';
    dispatch({ type: 'RESET' });
    prevPageRef.current = 'home';
    try {
      [
        'bg', 'song', 'lens', 'mebit', 'video', 'intro', 'games', 'movies',
        'series', 'tv', 'retro', 'xp', 'portrait', 'liquidGlass', 'quran', 'musicBattle',
      ].forEach((s) => audioManager.stop(s as any));
    } catch {}
    setLoaded(false);

    if (typeof window !== 'undefined') {
      const homeUrl = buildNlUrl({ page: 'home' });
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      try {
        if (normalizeRouteUrl(currentUrl) !== normalizeRouteUrl(homeUrl)) {
          window.history.pushState({ nlRoute: homeUrl }, '', homeUrl);
        } else {
          window.history.replaceState({ nlRoute: homeUrl }, '', homeUrl);
        }
      } catch {
        /* ignore */
      }
    }
  }, [setLoaded]);

  // ── 1. Theme / Language Slice (100% static) ────────────────────────────────
  const themeLangValue = useMemo<AppThemeLangContextType>(
    () => ({ theme, setTheme }),
    [theme, setTheme],
  );

  // ── 2. Actions Slice (100% referentially static for entire session) ────────
  const actionsValue = useMemo<AppActionsContextType>(
    () => ({
      setTheme,
      setAudioIntent,
      setAmbientColor,
      setActiveSong,
      setLoaded,
      setCurrentPage,
      openMainHome,
      returnToWelcome,
      navigateTo,
      endTransition,
      openGames, closeGames, setGameActive, registerGameBack, callGameBack,
      openMovies, closeMovies, setMovieActive, registerMovieBack, callMovieBack,
      openSeries, closeSeries, setSeriesActive, registerSeriesBack, callSeriesBack,
      openAnime, closeAnime, setAnimeActive, registerAnimeBack, callAnimeBack,
      openCartoon, closeCartoon, setCartoonActive, registerCartoonBack, callCartoonBack,
      openSharat, closeSharat,
      openNoir, closeNoir,
      openCommercials, closeCommercials,
      openTv, closeTv, setTvActive, registerTvBack, callTvBack,
      openRetro, closeRetro,
      openXp, closeXp,
      openMusic, closeMusic,
      openMusicBattle, closeMusicBattle,
      openRadio, closeRadio,
      openEarth, closeEarth,
      openRoom, closeRoom,
      openAccounts, closeAccounts,
      openPortrait, closePortrait,
      openLiquidGlass, closeLiquidGlass,
      setArtTab, openArt, closeArt,
      openMagazines, closeMagazines,
      openManga, closeManga,
      openPoetry, closePoetry,
      openQuran, closeQuran,
      openSub, closeSub,
      openTxtToAudio, closeTxtToAudio,
      openBgRe, closeBgRe,
      openAiImages, closeAiImages,
      openPhotoLab, closePhotoLab,
      openChat, closeChat,
      openVideoLab, closeVideoLab,
      openAudioLab, closeAudioLab,
      openDesignLab, closeDesignLab,
      openMotionLab, closeMotionLab,
      openVectorLab, closeVectorLab,
      openPdfLab, closePdfLab,
      openDeckLab, closeDeckLab,
      openSheetLab, closeSheetLab,
      openWordLab, closeWordLab,
      openCadLab, closeCadLab,
      openThreeDLab, closeThreeDLab,
      openConverter, closeConverter,
      openCall, closeCall,
      openAiVideo, closeAiVideo,
      openVoiceCloning, closeVoiceCloning,
      openVocalRemover, closeVocalRemover,
      openAiMusic, closeAiMusic,
      openAiStyleLab, closeAiStyleLab,
      openAdminCommandCenter, closeAdminCommandCenter,
    }),
    // Every callback above is backed by stable dispatch/setState/refs
    [
      setTheme, setLoaded, openMainHome, returnToWelcome, navigateTo, endTransition,
      openGames, closeGames, registerGameBack, callGameBack,
      openMovies, closeMovies, registerMovieBack, callMovieBack,
      openSeries, closeSeries, registerSeriesBack, callSeriesBack,
      openAnime, closeAnime, registerAnimeBack, callAnimeBack,
      openCartoon, closeCartoon, registerCartoonBack, callCartoonBack,
      openSharat, closeSharat, openNoir, closeNoir, openCommercials, closeCommercials,
      openTv, closeTv, registerTvBack, callTvBack,
      openRetro, closeRetro, openXp, closeXp, openMusic, closeMusic,
      openMusicBattle, closeMusicBattle, openRadio, closeRadio,
      openEarth, closeEarth, openRoom, closeRoom, openAccounts, closeAccounts,
      openPortrait, closePortrait, openLiquidGlass, closeLiquidGlass,
      setArtTab, openArt, closeArt, openMagazines, closeMagazines,
      openManga, closeManga, openPoetry, closePoetry, openQuran, closeQuran,
      openSub, closeSub, openTxtToAudio, closeTxtToAudio, openBgRe, closeBgRe,
      openAiImages, closeAiImages, openPhotoLab, closePhotoLab, openChat, closeChat,
      openVideoLab, closeVideoLab, openAudioLab, closeAudioLab,
      openDesignLab, closeDesignLab, openMotionLab, closeMotionLab,
      openVectorLab, closeVectorLab, openPdfLab, closePdfLab,
      openDeckLab, closeDeckLab, openSheetLab, closeSheetLab,
      openWordLab, closeWordLab, openCadLab, closeCadLab, openThreeDLab, closeThreeDLab,
      openConverter, closeConverter, openCall, closeCall,
      openAiVideo, closeAiVideo, openVoiceCloning, closeVoiceCloning,
      openVocalRemover, closeVocalRemover,
      openAiMusic, closeAiMusic, openAiStyleLab, closeAiStyleLab,
      openAdminCommandCenter, closeAdminCommandCenter,
    ],
  );

  // ── 3. Navigation Slice (mutates ONLY on route / loaded / tab change) ──────
  const navigationValue = useMemo<AppNavigationContextType>(() => {
    const p = nav.activePage;
    return {
      loaded,
      activePage: p,
      isTransitioning: nav.transitioning,
      isGamesOpen: p === 'games',
      isMoviesOpen: p === 'cinema' && nav.cinemaTab === 'movies',
      isSeriesOpen: p === 'cinema' && nav.cinemaTab === 'series',
      isAnimeOpen: p === 'anime',
      isCartoonOpen: p === 'cartoon',
      isSharatOpen: p === 'sharat',
      isNoirOpen: p === 'noir',
      isCommercialsOpen: p === 'commercials',
      isTvOpen: p === 'tv',
      isRetroOpen: p === 'retro',
      isXpOpen: p === 'xp',
      isMusicOpen: p === 'music',
      isMusicBattleOpen: p === 'musicBattle',
      musicBattleLeagueSlug,
      isRadioOpen: p === 'radio',
      isEarthOpen: p === 'earth',
      isRoomOpen: p === 'room',
      isAccountsOpen: p === 'accounts',
      isPortraitOpen: p === 'portrait',
      isLiquidGlassOpen: p === 'liquidGlass',
      liquidGlassMode,
      isArtOpen: p === 'art',
      artTab,
      isMagazinesOpen: p === 'magazines',
      isMangaOpen: p === 'manga',
      isPoetryOpen: p === 'poetry',
      isQuranOpen: p === 'quran',
      isSubOpen: p === 'sub',
      isTxtToAudioOpen: p === 'txtToAudio',
      isBgReOpen: p === 'bgRe',
      isAiImagesOpen: p === 'aiImages',
      isPhotoLabOpen: p === 'photoLab',
      isChatOpen: p === 'chat',
      isVideoLabOpen: p === 'videoLab',
      isAudioLabOpen: p === 'audioLab',
      isDesignLabOpen: p === 'designLab',
      isMotionLabOpen: p === 'motionLab',
      isVectorLabOpen: p === 'vectorLab',
      isPdfLabOpen: p === 'pdfLab',
      isDeckLabOpen: p === 'deckLab',
      isSheetLabOpen: p === 'sheetLab',
      isWordLabOpen: p === 'wordLab',
      isCadLabOpen: p === 'cadLab',
      isThreeDLabOpen: p === 'threeDLab',
      isConverterOpen: p === 'converter',
      isCallOpen: p === 'call',
      isAiVideoOpen: p === 'aiVideo',
      isVoiceCloningOpen: p === 'voiceCloning',
      isVocalRemoverOpen: p === 'vocalRemover',
      isAiMusicOpen: p === 'aiMusic',
      isAiStyleLabOpen: p === 'aiStyleLab',
      isAdminPageOpen: p === 'admin',
    };
  }, [loaded, nav.activePage, nav.cinemaTab, nav.transitioning, liquidGlassMode, artTab, musicBattleLeagueSlug]);

  // ── 4. Volatile UI / Media / Scroll Slice ──────────────────────────────────
  const uiValue = useMemo<AppUiContextType>(
    () => ({
      audioIntent,
      ambientColor,
      activeSong,
      currentPage,
      isGameActive,
      isMovieActive,
      isSeriesActive,
      isAnimeActive,
      isCartoonActive,
      isTvActive,
    }),
    [
      audioIntent,
      ambientColor,
      activeSong,
      currentPage,
      isGameActive,
      isMovieActive,
      isSeriesActive,
      isAnimeActive,
      isCartoonActive,
      isTvActive,
    ],
  );

  // ── 5. 100% Backward-Compatible Legacy Facade ──────────────────────────────
  const legacyContextValue = useMemo<AppContextType>(
    () => ({
      ...themeLangValue,
      ...navigationValue,
      ...uiValue,
      ...actionsValue,
    }),
    [themeLangValue, navigationValue, uiValue, actionsValue],
  );

  return (
    <AppActionsContext.Provider value={actionsValue}>
      <AppThemeLangContext.Provider value={themeLangValue}>
        <AppNavigationContext.Provider value={navigationValue}>
          <AppUiContext.Provider value={uiValue}>
            <AppContext.Provider value={legacyContextValue}>
              {children}
            </AppContext.Provider>
          </AppUiContext.Provider>
        </AppNavigationContext.Provider>
      </AppThemeLangContext.Provider>
    </AppActionsContext.Provider>
  );
}

// ── Narrow Selector Hooks (Zero Unrelated Re-renders) ────────────────────────

export function useAppActions(): AppActionsContextType {
  const ctx = useContext(AppActionsContext);
  if (ctx === undefined) {
    throw new Error('useAppActions must be used within an AppProvider');
  }
  return ctx;
}

export function useAppNavigation(): AppNavigationContextType {
  const ctx = useContext(AppNavigationContext);
  if (ctx === undefined) {
    throw new Error('useAppNavigation must be used within an AppProvider');
  }
  return ctx;
}

export function useAppThemeLang(): AppThemeLangContextType {
  const ctx = useContext(AppThemeLangContext);
  if (ctx === undefined) {
    throw new Error('useAppThemeLang must be used within an AppProvider');
  }
  return ctx;
}

export function useAppUi(): AppUiContextType {
  const ctx = useContext(AppUiContext);
  if (ctx === undefined) {
    throw new Error('useAppUi must be used within an AppProvider');
  }
  return ctx;
}

// ── Backward-Compatible Facade Hooks (Zero Breaking Changes) ─────────────────

export function useAppContext(): AppContextType {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}

export const useApp = useAppContext;
