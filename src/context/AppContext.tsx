import { createContext, useContext, useState, ReactNode, useCallback, useRef, useEffect, useReducer, useMemo } from 'react';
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

interface AppContextType {
  theme: Theme;
  setTheme: React.Dispatch<React.SetStateAction<Theme>>;
  audioIntent: AudioIntent;
  setAudioIntent: React.Dispatch<React.SetStateAction<AudioIntent>>;
  ambientColor: string | null;
  setAmbientColor: (color: string | null) => void;
  activeSong: ActiveSong | null;
  setActiveSong: (song: ActiveSong | null) => void;
  loaded: boolean;
  setLoaded: (loaded: boolean) => void;
  activePage: PageId;
  currentPage: string;
  setCurrentPage: (page: string) => void;
  openMainHome: () => void;
  returnToWelcome: () => void;
  navigateTo: (page: PageId, cinemaTab?: CinemaTab) => void;
  endTransition: () => void;
  isTransitioning: boolean;
  // ── الألعاب ──────────────────────────────────────────────────────
  isGamesOpen: boolean;
  openGames: () => void;
  closeGames: () => void;
  /** true حين تكون لعبة مختارة وقيد التشغيل (selectedId !== null) */
  isGameActive: boolean;
  setGameActive: (v: boolean) => void;
  registerGameBack: (fn: () => void) => void;
  callGameBack: () => void;
  // ── الأفلام ──────────────────────────────────────────────────────
  isMoviesOpen: boolean;
  openMovies: () => void;
  closeMovies: () => void;
  isMovieActive: boolean;
  setMovieActive: (v: boolean) => void;
  registerMovieBack: (fn: () => void) => void;
  callMovieBack: () => void;
  // ── المسلسلات ────────────────────────────────────────────────────
  isSeriesOpen: boolean;
  openSeries: () => void;
  closeSeries: () => void;
  isSeriesActive: boolean;
  setSeriesActive: (v: boolean) => void;
  registerSeriesBack: (fn: () => void) => void;
  callSeriesBack: () => void;
  // ── الأنمي Anime ─────────────────────────────────────────────────
  isAnimeOpen: boolean;
  openAnime: () => void;
  closeAnime: () => void;
  isAnimeActive: boolean;
  setAnimeActive: (v: boolean) => void;
  registerAnimeBack: (fn: () => void) => void;
  callAnimeBack: () => void;
  // ── الكرتون وسبيستون Cartoon ─────────────────────────────────────
  isCartoonOpen: boolean;
  openCartoon: () => void;
  closeCartoon: () => void;
  isCartoonActive: boolean;
  setCartoonActive: (v: boolean) => void;
  registerCartoonBack: (fn: () => void) => void;
  callCartoonBack: () => void;
  // ── شارات Sharat ────────────────────────────────────────────────
  isSharatOpen: boolean;
  openSharat: () => void;
  closeSharat: () => void;
  // ── السينما الكلاسيكية Classic Noir & B&W ───────────────────────
  isNoirOpen: boolean;
  openNoir: () => void;
  closeNoir: () => void;
  // ── إعلانات الزمن الجميل Vintage Ads & TV ───────────────────────
  isCommercialsOpen: boolean;
  openCommercials: () => void;
  closeCommercials: () => void;
  // ── التلفزيون NL TV ──────────────────────────────────────────────
  isTvOpen: boolean;
  openTv: () => void;
  closeTv: () => void;
  isTvActive: boolean;
  setTvActive: (v: boolean) => void;
  registerTvBack: (fn: () => void) => void;
  callTvBack: () => void;
  // ── ريترو ────────────────────────────────────────────────────────
  isRetroOpen: boolean;
  openRetro: () => void;
  closeRetro: () => void;
  // ── ويندوز XP ────────────────────────────────────────────────────
  isXpOpen: boolean;
  openXp: () => void;
  closeXp: () => void;
  // ── صفحة الموسيقى NL Music ────────────────────────────
  isMusicOpen: boolean;
  openMusic: () => void;
  closeMusic: () => void;
  // ── ساحة معارك الموسيقى Music Battle ──────────────────
  isMusicBattleOpen: boolean;
  musicBattleLeagueSlug?: string;
  openMusicBattle: (leagueSlug?: string) => void;
  closeMusicBattle: () => void;
  // ── راديو العالم الحي Radio ─────────────────────────────
  isRadioOpen: boolean;
  openRadio: () => void;
  closeRadio: () => void;
  // ── عين الإله NL Earth ─────────────────────────────────
  isEarthOpen: boolean;
  openEarth: () => void;
  closeEarth: () => void;
  // ── الغرفة Room (The Eternal Wall) ─────────────────────
  isRoomOpen: boolean;
  openRoom: () => void;
  closeRoom: () => void;
  // ── الحسابات Accounts ──────────────────────────────────
  isAccountsOpen: boolean;
  openAccounts: () => void;
  closeAccounts: () => void;
  // ── صفحة البورتريه Portrait ────────────────────────────
  isPortraitOpen: boolean;
  openPortrait: () => void;
  closePortrait: () => void;
  // ── صفحة الزجاج السائل Liquid Glass ────────────────────
  isLiquidGlassOpen: boolean;
  liquidGlassMode: 'orbs' | 'video' | 'sun' | 'books' | 'audiobooks';
  openLiquidGlass: (mode?: 'orbs' | 'video' | 'sun' | 'books' | 'audiobooks' | unknown) => void;
  closeLiquidGlass: () => void;
  // ── منظومة الفنون Art Hub ──────────────────────────────
  isArtOpen: boolean;
  artTab: 'photos' | 'drawings' | 'avatars';
  setArtTab: (tab: 'photos' | 'drawings' | 'avatars') => void;
  openArt: (tab?: 'photos' | 'drawings' | 'avatars') => void;
  closeArt: () => void;
  // ── المجلات Magazines ──────────────────────────────────
  isMagazinesOpen: boolean;
  openMagazines: () => void;
  closeMagazines: () => void;
  // ── المانجا والمانهوا Manga ──────────────────────────────
  isMangaOpen: boolean;
  openManga: () => void;
  closeManga: () => void;
  // ── الشعر والقصائد Poetry ──────────────────────────────
  isPoetryOpen: boolean;
  openPoetry: () => void;
  closePoetry: () => void;
  // ── القرآن الكريم Quran ─────────────────────────────────
  isQuranOpen: boolean;
  openQuran: () => void;
  closeQuran: () => void;
  // ── استوديو الترجمة والمحاذاة Sub ───────────────────────
  isSubOpen: boolean;
  openSub: () => void;
  closeSub: () => void;
  // ── استوديو تحويل النص إلى صوت Txt to Audio ──────────────
  isTxtToAudioOpen: boolean;
  openTxtToAudio: () => void;
  closeTxtToAudio: () => void;
  // ── استوديو إزالة الخلفية والقص الذكي BG RE ──────────────
  isBgReOpen: boolean;
  openBgRe: () => void;
  closeBgRe: () => void;
  // ── استوديو توليد وتعديل الصور بالذكاء الاصطناعي AI Images ─
  isAiImagesOpen: boolean;
  openAiImages: () => void;
  closeAiImages: () => void;
  // ── استوديو تحرير الصور الاحترافي PhotoLab ─────────────────
  isPhotoLabOpen: boolean;
  openPhotoLab: () => void;
  closePhotoLab: () => void;
  // ── استوديو المحادثة الذكية متعددة النماذج Chat ────────────
  isChatOpen: boolean;
  openChat: () => void;
  closeChat: () => void;
  // ── منظومة NL Craft Suite (11 استوديو WebAssembly كامل الشاشة) ─
  isVideoLabOpen: boolean;
  openVideoLab: () => void;
  closeVideoLab: () => void;
  isAudioLabOpen: boolean;
  openAudioLab: () => void;
  closeAudioLab: () => void;
  isDesignLabOpen: boolean;
  openDesignLab: () => void;
  closeDesignLab: () => void;
  isMotionLabOpen: boolean;
  openMotionLab: () => void;
  closeMotionLab: () => void;
  isVectorLabOpen: boolean;
  openVectorLab: () => void;
  closeVectorLab: () => void;
  isPdfLabOpen: boolean;
  openPdfLab: () => void;
  closePdfLab: () => void;
  isDeckLabOpen: boolean;
  openDeckLab: () => void;
  closeDeckLab: () => void;
  isSheetLabOpen: boolean;
  openSheetLab: () => void;
  closeSheetLab: () => void;
  isWordLabOpen: boolean;
  openWordLab: () => void;
  closeWordLab: () => void;
  isCadLabOpen: boolean;
  openCadLab: () => void;
  closeCadLab: () => void;
  isThreeDLabOpen: boolean;
  openThreeDLab: () => void;
  closeThreeDLab: () => void;
  // ── محوّل الملفات والوسائط الشامل Converter ──────────────
  isConverterOpen: boolean;
  openConverter: () => void;
  closeConverter: () => void;
  // ── المكالمة الصوتية والمرئية الفورية Call ───────────────
  isCallOpen: boolean;
  openCall: () => void;
  closeCall: () => void;
  // ── استوديو الفيديو السينمائي والتحريك الذكي AI Video ────
  isAiVideoOpen: boolean;
  openAiVideo: () => void;
  closeAiVideo: () => void;
  // ── استوديو استنساخ الصوت والشخصيات الصوتية Voice Cloning ─
  isVoiceCloningOpen: boolean;
  openVoiceCloning: () => void;
  closeVoiceCloning: () => void;
  // ── استوديو التأليف الموسيقي والغناء بالذكاء الاصطناعي AI Music ─
  isAiMusicOpen: boolean;
  openAiMusic: () => void;
  closeAiMusic: () => void;
  // ── مختبر الهوية والأزياء والتجميل AI Style Lab ─────────────
  isAiStyleLabOpen: boolean;
  openAiStyleLab: () => void;
  closeAiStyleLab: () => void;
  // ── مركز القيادة الإداري NL Command Center (للمسؤول فقط) ────
  isAdminPageOpen: boolean;
  openAdminCommandCenter: () => void;
  closeAdminCommandCenter: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const VALID_LIQUID_MODES = ['orbs', 'video', 'sun', 'books', 'audiobooks'] as const;
type LiquidMode = (typeof VALID_LIQUID_MODES)[number];

export function AppProvider({ children }: { children: ReactNode }) {
  const initialPrefs = loadPrefs();
  const initialRouteRef = useRef<ParsedNlRoute | null>(null);
  if (initialRouteRef.current === null) {
    initialRouteRef.current = parseNlLocation();
  }
  const initialRoute = initialRouteRef.current;

  const theme: Theme = 'midnight';
  const setTheme: React.Dispatch<React.SetStateAction<Theme>> = useCallback(() => {
    // Theme is permanently locked to the default 'midnight' Cosmic Dark Liquid-Glass mode.
  }, []);
  const [audioIntent, setAudioIntent] = useState<AudioIntent>(initialPrefs.audioIntent);
  const [ambientColor, setAmbientColor] = useState<string | null>(null);
  const [activeSong, setActiveSong] = useState<ActiveSong | null>(null);
  const isAutomatedCtx = isAutomatedEnv();
  const hasDirectBootSignal =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).has('q') ||
      new URLSearchParams(window.location.search).has('song') ||
      Boolean(document.getElementById('root')?.dataset.nlSongId));
  const forceLauncherParam =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('launcher') === '1';
  const [loaded, setLoadedRaw] = useState(
    !forceLauncherParam &&
      (isAutomatedCtx ||
        initialRoute.page !== 'home' ||
        Boolean(initialRoute.explicitHome) ||
        Boolean(initialRoute.profileOpen) ||
        Boolean(initialRoute.adminCommandCenter) ||
        Boolean(initialRoute.adminArchiveScope) ||
        hasDirectBootSignal),
  );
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

  const [artTab, setArtTabState] = useState<'photos' | 'drawings' | 'avatars'>(() => {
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
  const artTabRef = useRef<'photos' | 'drawings' | 'avatars'>(artTab);
  const musicBattleLeagueSlugRef = useRef<string | undefined>(musicBattleLeagueSlug);
  activePageRef.current = nav.activePage;
  cinemaTabRef.current = nav.cinemaTab;
  liquidGlassModeRef.current = liquidGlassMode;
  artTabRef.current = artTab;
  musicBattleLeagueSlugRef.current = musicBattleLeagueSlug;

  const isGamesOpen = nav.activePage === 'games';
  const isMoviesOpen = nav.activePage === 'cinema' && nav.cinemaTab === 'movies';
  const isSeriesOpen = nav.activePage === 'cinema' && nav.cinemaTab === 'series';
  const isAnimeOpen = nav.activePage === 'anime';
  const isCartoonOpen = nav.activePage === 'cartoon';
  const isSharatOpen = nav.activePage === 'sharat';
  const isNoirOpen = nav.activePage === 'noir';
  const isCommercialsOpen = nav.activePage === 'commercials';
  const isArtOpen = nav.activePage === 'art';
  const isMagazinesOpen = nav.activePage === 'magazines';
  const isMangaOpen = nav.activePage === 'manga';
  const isPoetryOpen = nav.activePage === 'poetry';
  const isQuranOpen = nav.activePage === 'quran';
  const isTvOpen = nav.activePage === 'tv';
  const isRetroOpen = nav.activePage === 'retro';
  const isXpOpen = nav.activePage === 'xp';
  const isMusicOpen = nav.activePage === 'music';
  const isMusicBattleOpen = nav.activePage === 'musicBattle';
  const isRadioOpen = nav.activePage === 'radio';
  const isEarthOpen = nav.activePage === 'earth';
  const isRoomOpen = nav.activePage === 'room';
  const isAccountsOpen = nav.activePage === 'accounts';
  const isPortraitOpen = nav.activePage === 'portrait';
  const isLiquidGlassOpen = nav.activePage === 'liquidGlass';
  const isSubOpen = nav.activePage === 'sub';
  const isTxtToAudioOpen = nav.activePage === 'txtToAudio';
  const isBgReOpen = nav.activePage === 'bgRe';
  const isAiImagesOpen = nav.activePage === 'aiImages';
  const isPhotoLabOpen = nav.activePage === 'photoLab';
  const isChatOpen = nav.activePage === 'chat';
  const isVideoLabOpen = nav.activePage === 'videoLab';
  const isAudioLabOpen = nav.activePage === 'audioLab';
  const isDesignLabOpen = nav.activePage === 'designLab';
  const isMotionLabOpen = nav.activePage === 'motionLab';
  const isVectorLabOpen = nav.activePage === 'vectorLab';
  const isPdfLabOpen = nav.activePage === 'pdfLab';
  const isDeckLabOpen = nav.activePage === 'deckLab';
  const isSheetLabOpen = nav.activePage === 'sheetLab';
  const isWordLabOpen = nav.activePage === 'wordLab';
  const isCadLabOpen = nav.activePage === 'cadLab';
  const isThreeDLabOpen = nav.activePage === 'threeDLab';
  const isConverterOpen = nav.activePage === 'converter';
  const isCallOpen = nav.activePage === 'call';
  const isAiVideoOpen = nav.activePage === 'aiVideo';
  const isVoiceCloningOpen = nav.activePage === 'voiceCloning';
  const isAiMusicOpen = nav.activePage === 'aiMusic';
  const isAiStyleLabOpen = nav.activePage === 'aiStyleLab';
  const isAdminPageOpen = nav.activePage === 'admin';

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

  const normalizeRouteUrl = (u: string) => {
    const [path, search] = u.split('?');
    const cleanPath = path.replace(/\/+$/, '') || '/';
    return search ? `${cleanPath}?${search}` : cleanPath;
  };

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

  const navigateWithRoute = useCallback(
    (
      page: PageId,
      cinemaTab?: CinemaTab,
      overrides?: {
        liquidGlassMode?: LiquidMode;
        artTab?: 'photos' | 'drawings' | 'avatars';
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
      dispatch({ type: 'NAVIGATE', page, cinemaTab });

      const nextRoute: Partial<ParsedNlRoute> = {
        page,
        explicitHome: page === 'home' ? nextExplicitHome : undefined,
        cinemaTab: page === 'cinema' ? cinemaTab ?? 'movies' : undefined,
        liquidGlassMode: page === 'liquidGlass' ? nextLiquidMode : undefined,
        artTab: page === 'art' ? overrides?.artTab ?? artTab : undefined,
        leagueSlug: page === 'musicBattle' ? nextLeagueSlug : undefined,
      };
      pushRouteUrl(nextRoute);
    },
    [artTab, pushRouteUrl, setLoaded],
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

  // Canonicalize legacy ?view= / ?id= / ?song= query URLs on initial mount without pushing a new entry
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    // Preserve site-search query URLs (`/?q=...`) and OAuth callback parameters
    if (
      params.has('q') ||
      params.has('code') ||
      params.has('error') ||
      window.location.hash.includes('access_token=')
    ) {
      return;
    }
    const parsed = initialRouteRef.current ?? parseNlLocation();
    const hasLegacyNlPrefix = /^\/nl(\/|$)/i.test(window.location.pathname);
    if (!parsed.isLegacyQuery && !hasLegacyNlPrefix) {
      return;
    }
    const canonicalUrl = buildNlUrl(parsed);
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    const normalizedCurrent = currentUrl.replace(/\/+$/, '');
    const normalizedCanonical = canonicalUrl.replace(/\/+$/, '');
    if (parsed.isLegacyQuery || (normalizedCurrent !== normalizedCanonical && currentUrl !== canonicalUrl)) {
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

  const setArtTab = useCallback(
    (tab: 'photos' | 'drawings' | 'avatars') => {
      if (
        nav.activePage === 'art' &&
        artTabRef.current !== tab &&
        !isBootHydratingRef.current &&
        !isPopStateNavRef.current
      ) {
        triggerLuminousFlash({ source: 'route' });
      }
      artTabRef.current = tab;
      setArtTabState(tab);
      if (nav.activePage === 'art') {
        pushRouteUrl({ page: 'art', artTab: tab });
      }
    },
    [nav.activePage, pushRouteUrl],
  );

  const openArt = useCallback(
    (tab: 'photos' | 'drawings' | 'avatars' = 'photos') => {
      setArtTabState(tab);
      navigateWithRoute('art', undefined, { artTab: tab });
    },
    [navigateWithRoute],
  );

  const closeArt = useCallback(() => {
    navigateWithRoute('home');
  }, [navigateWithRoute]);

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

  const openAiMusic = useCallback(() => navigateWithRoute('aiMusic'), [navigateWithRoute]);
  const closeAiMusic = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);

  const openAiStyleLab = useCallback(() => navigateWithRoute('aiStyleLab'), [navigateWithRoute]);
  const closeAiStyleLab = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);

  const openAdminCommandCenter = useCallback(() => navigateWithRoute('admin'), [navigateWithRoute]);
  const closeAdminCommandCenter = useCallback(() => navigateWithRoute('home'), [navigateWithRoute]);

  // Bridge decoupled triggers (e.g. ProfilePage inside AuthProvider) to first-class /admin route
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

  const contextValue = useMemo<AppContextType>(
    () => ({
      theme, setTheme,
      audioIntent, setAudioIntent,
      ambientColor, setAmbientColor,
      activeSong, setActiveSong,
      loaded, setLoaded,
      activePage: nav.activePage,
      currentPage, setCurrentPage,
      openMainHome,
      returnToWelcome,
      navigateTo, endTransition, isTransitioning: nav.transitioning,
      isGamesOpen, openGames, closeGames,
      isGameActive, setGameActive,
      registerGameBack, callGameBack,
      isMoviesOpen, openMovies, closeMovies,
      isMovieActive, setMovieActive,
      registerMovieBack, callMovieBack,
      isSeriesOpen, openSeries, closeSeries,
      isSeriesActive, setSeriesActive,
      registerSeriesBack, callSeriesBack,
      isAnimeOpen, openAnime, closeAnime,
      isAnimeActive, setAnimeActive,
      registerAnimeBack, callAnimeBack,
      isCartoonOpen, openCartoon, closeCartoon,
      isCartoonActive, setCartoonActive,
      registerCartoonBack, callCartoonBack,
      isSharatOpen, openSharat, closeSharat,
      isNoirOpen, openNoir, closeNoir,
      isCommercialsOpen, openCommercials, closeCommercials,
      isTvOpen, openTv, closeTv,
      isTvActive, setTvActive,
      registerTvBack, callTvBack,
      isRetroOpen, openRetro, closeRetro,
      isXpOpen, openXp, closeXp,
      isMusicOpen, openMusic, closeMusic,
      isMusicBattleOpen, musicBattleLeagueSlug, openMusicBattle, closeMusicBattle,
      isRadioOpen, openRadio, closeRadio,
      isEarthOpen, openEarth, closeEarth,
      isRoomOpen, openRoom, closeRoom,
      isAccountsOpen, openAccounts, closeAccounts,
      isPortraitOpen, openPortrait, closePortrait,
      isLiquidGlassOpen, liquidGlassMode, openLiquidGlass, closeLiquidGlass,
      isArtOpen, artTab, setArtTab, openArt, closeArt,
      isMagazinesOpen, openMagazines, closeMagazines,
      isMangaOpen, openManga, closeManga,
      isPoetryOpen, openPoetry, closePoetry,
      isQuranOpen, openQuran, closeQuran,
      isSubOpen, openSub, closeSub,
      isTxtToAudioOpen, openTxtToAudio, closeTxtToAudio,
      isBgReOpen, openBgRe, closeBgRe,
      isAiImagesOpen, openAiImages, closeAiImages,
      isPhotoLabOpen, openPhotoLab, closePhotoLab,
      isChatOpen, openChat, closeChat,
      isVideoLabOpen, openVideoLab, closeVideoLab,
      isAudioLabOpen, openAudioLab, closeAudioLab,
      isDesignLabOpen, openDesignLab, closeDesignLab,
      isMotionLabOpen, openMotionLab, closeMotionLab,
      isVectorLabOpen, openVectorLab, closeVectorLab,
      isPdfLabOpen, openPdfLab, closePdfLab,
      isDeckLabOpen, openDeckLab, closeDeckLab,
      isSheetLabOpen, openSheetLab, closeSheetLab,
      isWordLabOpen, openWordLab, closeWordLab,
      isCadLabOpen, openCadLab, closeCadLab,
      isThreeDLabOpen, openThreeDLab, closeThreeDLab,
      isConverterOpen, openConverter, closeConverter,
      isCallOpen, openCall, closeCall,
      isAiVideoOpen, openAiVideo, closeAiVideo,
      isVoiceCloningOpen, openVoiceCloning, closeVoiceCloning,
      isAiMusicOpen, openAiMusic, closeAiMusic,
      isAiStyleLabOpen, openAiStyleLab, closeAiStyleLab,
      isAdminPageOpen, openAdminCommandCenter, closeAdminCommandCenter,
    }),
    [
      theme, setTheme, audioIntent, ambientColor, activeSong, loaded, nav.activePage, currentPage,
      openMainHome, returnToWelcome, navigateTo, endTransition, nav.transitioning,
      isGamesOpen, openGames, closeGames, isGameActive, registerGameBack, callGameBack,
      isMoviesOpen, openMovies, closeMovies, isMovieActive, registerMovieBack, callMovieBack,
      isSeriesOpen, openSeries, closeSeries, isSeriesActive, registerSeriesBack, callSeriesBack,
      isAnimeOpen, openAnime, closeAnime, isAnimeActive, registerAnimeBack, callAnimeBack,
      isCartoonOpen, openCartoon, closeCartoon, isCartoonActive, registerCartoonBack, callCartoonBack,
      isSharatOpen, openSharat, closeSharat,
      isNoirOpen, openNoir, closeNoir,
      isCommercialsOpen, openCommercials, closeCommercials,
      isTvOpen, openTv, closeTv, isTvActive, registerTvBack, callTvBack,
      isRetroOpen, openRetro, closeRetro,
      isXpOpen, openXp, closeXp,
      isMusicOpen, openMusic, closeMusic,
      isMusicBattleOpen, musicBattleLeagueSlug, openMusicBattle, closeMusicBattle,
      isRadioOpen, openRadio, closeRadio,
      isEarthOpen, openEarth, closeEarth,
      isRoomOpen, openRoom, closeRoom,
      isAccountsOpen, openAccounts, closeAccounts,
      isPortraitOpen, openPortrait, closePortrait,
      isLiquidGlassOpen, liquidGlassMode, openLiquidGlass, closeLiquidGlass,
      isArtOpen, artTab, setArtTab, openArt, closeArt,
      isMagazinesOpen, openMagazines, closeMagazines,
      isMangaOpen, openManga, closeManga,
      isPoetryOpen, openPoetry, closePoetry,
      isQuranOpen, openQuran, closeQuran,
      isSubOpen, openSub, closeSub,
      isTxtToAudioOpen, openTxtToAudio, closeTxtToAudio,
      isBgReOpen, openBgRe, closeBgRe,
      isAiImagesOpen, openAiImages, closeAiImages,
      isPhotoLabOpen, openPhotoLab, closePhotoLab,
      isChatOpen, openChat, closeChat,
      isVideoLabOpen, openVideoLab, closeVideoLab,
      isAudioLabOpen, openAudioLab, closeAudioLab,
      isDesignLabOpen, openDesignLab, closeDesignLab,
      isMotionLabOpen, openMotionLab, closeMotionLab,
      isVectorLabOpen, openVectorLab, closeVectorLab,
      isPdfLabOpen, openPdfLab, closePdfLab,
      isDeckLabOpen, openDeckLab, closeDeckLab,
      isSheetLabOpen, openSheetLab, closeSheetLab,
      isWordLabOpen, openWordLab, closeWordLab,
      isCadLabOpen, openCadLab, closeCadLab,
      isThreeDLabOpen, openThreeDLab, closeThreeDLab,
      isConverterOpen, openConverter, closeConverter,
      isCallOpen, openCall, closeCall,
      isAiVideoOpen, openAiVideo, closeAiVideo,
      isVoiceCloningOpen, openVoiceCloning, closeVoiceCloning,
      isAiMusicOpen, openAiMusic, closeAiMusic,
      isAiStyleLabOpen, openAiStyleLab, closeAiStyleLab,
      isAdminPageOpen, openAdminCommandCenter, closeAdminCommandCenter,
    ],
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}
