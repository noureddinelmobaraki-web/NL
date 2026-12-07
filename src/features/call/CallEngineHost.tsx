/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Root-level Call Engine Host (mirrors MusicEngineHost pattern).
 * Mounted once near app root so active calls persist seamlessly across page transitions.
 */

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { audioManager } from '../../audio/audioManager';
import { isAdmin } from '../../config/admin';
import { useAppContext } from '../../context/AppContext';
import type { PageId } from '../../context/navigationController';
import { useAuthOptional } from '../../context/AuthContext';
import {
  AgentActionDispatcher,
  closeGlobalSearch,
  getGlobalSearchState,
  openGlobalSearch,
  subscribeGlobalSearch,
  type ControlNlSiteArgs,
} from '../agentControl';
import { setVaultActivityUser } from '../universalVault/vaultActivityQueue';
import {
  appendCallArchivePageVisit,
  setCallRecorderUser,
} from './callArchiveRecorder';
import {
  markAgentInitiatedPlayback,
  scheduleGracefulMediaPlaybackEnd,
  startCallQuotaGuard,
} from './callQuotaGuard';
import {
  isCallPhaseActive,
  registerCallSiteControlBridge,
  resumeActiveCallAudioContexts,
  useCallSessionStore,
} from './callSessionStore';
import {
  resolveCallMediaContent,
  type PresentNlContentArgs,
} from './callMediaCatalog';
import { syncOrbAudioWithPayload } from './callOrbAudioController';
import { playCallSfx } from './sfxPlayer';
import { CallAutoEndToast } from './CallAutoEndToast';

const LazySearchOverlay = lazy(() => import('../search/SearchOverlay'));

export function CallEngineHost() {
  const app = useAppContext();
  const auth = useAuthOptional();
  const isAdminUser = isAdmin(auth?.user?.email);

  const phase = useCallSessionStore((s) => s.phase);
  const viewMode = useCallSessionStore((s) => s.viewMode);
  const activeMedia = useCallSessionStore((s) => s.activeMedia);
  const setAdminUser = useCallSessionStore((s) => s.setAdminUser);
  const setViewMode = useCallSessionStore((s) => s.setViewMode);
  const minimizeToFloating = useCallSessionStore((s) => s.minimizeToFloating);
  const endCall = useCallSessionStore((s) => s.endCall);

  const [globalSearch, setGlobalSearch] = useState(() => getGlobalSearchState());

  const appRef = useRef(app);
  appRef.current = app;
  const authRef = useRef(auth);
  authRef.current = auth;

  const isCallActive = isCallPhaseActive(phase);
  const prevCallOpenRef = useRef(app.isCallOpen);
  const pendingCallRestoreRef = useRef(false);
  const pendingCallRestoreTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setAdminUser(isAdminUser);
    setVaultActivityUser(auth?.user ?? null);
    setCallRecorderUser(auth?.user ?? null);
  }, [auth?.user, isAdminUser, setAdminUser]);

  // Global search overlay subscription (enables open_search from any page)
  useEffect(() => {
    return subscribeGlobalSearch(setGlobalSearch);
  }, []);

  // Own background ambient audio suppression while call session is active anywhere in the site
  useEffect(() => {
    if (isCallActive) {
      try {
        audioManager.stop('bg');
        audioManager.suppressBg('call_session_active');
      } catch {
        /* ignore */
      }
      return () => {
        try {
          audioManager.releaseBg('call_session_active');
        } catch {
          /* ignore */
        }
      };
    }
    return undefined;
  }, [isCallActive]);

  // Auto-float whenever an active call exists outside /call; restore full view when entering /call
  useEffect(() => {
    const wasOpen = prevCallOpenRef.current;
    prevCallOpenRef.current = app.isCallOpen;

    if (app.isCallOpen) {
      pendingCallRestoreRef.current = false;
      if (pendingCallRestoreTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(pendingCallRestoreTimerRef.current);
        pendingCallRestoreTimerRef.current = null;
      }
      if (!wasOpen) {
        setViewMode('full');
        void resumeActiveCallAudioContexts();
      }
    } else if (!app.isCallOpen && isCallActive && viewMode !== 'floating' && !pendingCallRestoreRef.current) {
      minimizeToFloating();
    }
  }, [app.isCallOpen, isCallActive, minimizeToFloating, setViewMode, viewMode]);

  useEffect(() => {
    return () => {
      if (pendingCallRestoreTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(pendingCallRestoreTimerRef.current);
        pendingCallRestoreTimerRef.current = null;
      }
    };
  }, []);

  // Keep orb audio tracks playing seamlessly across full /call and floating bubble states
  useEffect(() => {
    syncOrbAudioWithPayload(activeMedia?.kind === 'audio' ? activeMedia : null);
  }, [activeMedia]);

  // Start quota guard (silence + media playback) once at root
  useEffect(() => {
    return startCallQuotaGuard();
  }, []);

  // Terminate floating call when external iframe media players become active
  const anyIframeMediaActive =
    app.isMovieActive ||
    app.isSeriesActive ||
    app.isAnimeActive ||
    app.isCartoonActive ||
    app.isTvActive;

  useEffect(() => {
    if (anyIframeMediaActive && viewMode === 'floating' && isCallActive) {
      return scheduleGracefulMediaPlaybackEnd(() => {
        const store = useCallSessionStore.getState();
        if (store.viewMode === 'floating' && isCallPhaseActive(store.phase)) {
          void endCall('media_playback');
        }
      });
    }
    return undefined;
  }, [anyIframeMediaActive, endCall, isCallActive, viewMode]);

  // Register unified NON_BLOCKING control_nl_site dispatcher + bubble restore handler
  useEffect(() => {
    const deriveActivePage = (): PageId => {
      const cur = appRef.current;
      if (cur.isGamesOpen) return 'games';
      if (cur.isMoviesOpen || cur.isSeriesOpen) return 'cinema';
      if (cur.isAnimeOpen) return 'anime';
      if (cur.isMangaOpen) return 'manga';
      if (cur.isCartoonOpen) return 'cartoon';
      if (cur.isSharatOpen) return 'sharat';
      if (cur.isNoirOpen) return 'noir';
      if (cur.isCommercialsOpen) return 'commercials';
      if (cur.isTvOpen) return 'tv';
      if (cur.isRetroOpen) return 'retro';
      if (cur.isXpOpen) return 'xp';
      if (cur.isMusicOpen) return 'music';
      if (cur.isRadioOpen) return 'radio';
      if (cur.isEarthOpen) return 'earth';
      if (cur.isAccountsOpen) return 'accounts';
      if (cur.isPortraitOpen) return 'portrait';
      if (cur.isLiquidGlassOpen) return 'liquidGlass';
      if (cur.isArtOpen) return 'art';
      if (cur.isMagazinesOpen) return 'magazines';
      if (cur.isPoetryOpen) return 'poetry';
      if (cur.isQuranOpen) return 'quran';
      if (cur.isSubOpen) return 'sub';
      if (cur.isTxtToAudioOpen) return 'txtToAudio';
      if (cur.isBgReOpen) return 'bgRe';
      if (cur.isAiImagesOpen) return 'aiImages';
      if (cur.isChatOpen) return 'chat';
      if (cur.isVidEditOpen) return 'vidEdit';
      if (cur.isAudioEditOpen) return 'audioEdit';
      if (cur.isDesignOpen) return 'design';
      if (cur.isConverterOpen) return 'converter';
      if (cur.isAiVideoOpen) return 'aiVideo';
      if (cur.isVoiceCloningOpen) return 'voiceCloning';
      if (cur.isAiMusicOpen) return 'aiMusic';
      if (cur.isAiStyleLabOpen) return 'aiStyleLab';
      if (cur.isCallOpen) return 'call';
      return 'home';
    };

    const dispatcher = new AgentActionDispatcher({
      getCurrentPage: deriveActivePage,
      getIsCallOpen: () => appRef.current.isCallOpen,
      isCallSessionActive: () => isCallPhaseActive(useCallSessionStore.getState().phase),
      minimizeCallToFloating: () => useCallSessionStore.getState().minimizeToFloating(),
      navigateTo: (page, cinemaTab) => {
        appendCallArchivePageVisit(page, cinemaTab ? `${page}:${cinemaTab}` : page);
        appRef.current.navigateTo(page, cinemaTab);
      },
      openLiquidGlass: (mode) => {
        appendCallArchivePageVisit('liquidGlass', `liquidGlass:${mode}`);
        appRef.current.openLiquidGlass(mode);
      },
      openArt: (tab) => {
        appendCallArchivePageVisit('art', tab ? `art:${tab}` : 'art');
        appRef.current.openArt(tab);
      },
      setArtTab: (tab) => {
        appendCallArchivePageVisit('art', `art:${tab}`);
        appRef.current.setArtTab(tab);
      },
      openProfile: () => authRef.current?.openProfile?.(),
      returnToWelcome: () => {
        appendCallArchivePageVisit('welcome', 'welcome');
        appRef.current.returnToWelcome();
      },
      openGlobalSearch: (query) => {
        appendCallArchivePageVisit('search', query ? `search:${query}` : 'search');
        openGlobalSearch(query);
      },
      closeGlobalSearch: () => closeGlobalSearch(),
      onAgentInitiatedPlayback: () => markAgentInitiatedPlayback(),
    });

    const handlePresentMedia = async (rawArgs: Record<string, unknown>) => {
      const args = rawArgs as PresentNlContentArgs;
      const result = await resolveCallMediaContent(args);
      const store = useCallSessionStore.getState();

      if (result.mediaType === 'close') {
        store.clearActiveMedia();
        return {
          ok: true,
          presented: 'close',
          message: result.message,
        };
      }

      if (!result.ok || !result.payload) {
        return {
          ok: false,
          presented: result.mediaType,
          message: result.message || 'تعذّر عرض المحتوى المطلوب.',
        };
      }

      // If the call is currently minimized/floating or on another page, restore /call to full view
      // BEFORE setting activeMedia so the presented song, poem, painting, or video is immediately visible.
      if (!appRef.current.isCallOpen || store.viewMode !== 'full') {
        if (!appRef.current.isCallOpen) {
          pendingCallRestoreRef.current = true;
          if (typeof window !== 'undefined') {
            if (pendingCallRestoreTimerRef.current !== null) {
              window.clearTimeout(pendingCallRestoreTimerRef.current);
            }
            pendingCallRestoreTimerRef.current = window.setTimeout(() => {
              pendingCallRestoreRef.current = false;
              pendingCallRestoreTimerRef.current = null;
            }, 1200);
          }
        }
        appRef.current.navigateTo('call');
        store.setViewMode('full');
      }

      store.setActiveMedia(result.payload);

      let fullListenEndedCall = false;
      if (result.fullListenAndEndCall && result.payload.kind === 'audio') {
        fullListenEndedCall = true;
        void store.endCall('user', { preserveAudioMedia: true });
      }

      return {
        ok: true,
        presented: result.mediaType,
        ...(result.title ? { title: result.title } : {}),
        ...(result.artist ? { artist: result.artist } : {}),
        ...(result.poet ? { poet: result.poet } : {}),
        ...(result.verses ? { verses: result.verses } : {}),
        ...(result.recitationText ? { recitationText: result.recitationText } : {}),
        ...(result.description ? { description: result.description } : {}),
        ...(fullListenEndedCall ? { fullListenEndedCall: true } : {}),
      };
    };

    const handlePlaySfx = async (rawArgs: Record<string, unknown>) => {
      const res = await playCallSfx(rawArgs.id, {
        explicitRequest: rawArgs.explicitRequest === true,
      });
      return {
        ok: res.ok,
        ...(res.id ? { played: res.id, id: res.id } : {}),
        ...(typeof res.durationSec === 'number' ? { durationSec: res.durationSec } : {}),
        ...(res.alreadyExpressed ? { alreadyExpressed: res.alreadyExpressed } : {}),
        ...(res.skippedReason ? { skippedReason: res.skippedReason } : {}),
      };
    };

    registerCallSiteControlBridge(
      (args) => dispatcher.dispatch(args as unknown as ControlNlSiteArgs),
      () => appRef.current.openCall(),
      handlePresentMedia,
      handlePlaySfx,
    );

    return () => {
      registerCallSiteControlBridge(null, null, null, null);
    };
  }, []);

  // Track user page navigation while a call session is running
  useEffect(() => {
    if (!isCallActive) return;
    if (app.isMoviesOpen || app.isSeriesOpen) appendCallArchivePageVisit('cinema');
    else if (app.isAnimeOpen) appendCallArchivePageVisit('anime');
    else if (app.isMangaOpen) appendCallArchivePageVisit('manga');
    else if (app.isCartoonOpen) appendCallArchivePageVisit('cartoon');
    else if (app.isSharatOpen) appendCallArchivePageVisit('sharat');
    else if (app.isNoirOpen) appendCallArchivePageVisit('noir');
    else if (app.isCommercialsOpen) appendCallArchivePageVisit('commercials');
    else if (app.isTvOpen) appendCallArchivePageVisit('tv');
    else if (app.isGamesOpen) appendCallArchivePageVisit('games');
    else if (app.isMusicOpen) appendCallArchivePageVisit('music');
    else if (app.isRadioOpen) appendCallArchivePageVisit('radio');
    else if (app.isEarthOpen) appendCallArchivePageVisit('earth');
    else if (app.isPoetryOpen) appendCallArchivePageVisit('poetry');
    else if (app.isQuranOpen) appendCallArchivePageVisit('quran');
    else if (app.isArtOpen) appendCallArchivePageVisit('art');
    else if (app.isMagazinesOpen) appendCallArchivePageVisit('magazines');
    else if (app.isLiquidGlassOpen) appendCallArchivePageVisit('liquidGlass');
    else if (app.isRetroOpen) appendCallArchivePageVisit('retro');
    else if (app.isXpOpen) appendCallArchivePageVisit('xp');
    else if (app.isCallOpen) appendCallArchivePageVisit('call');
    else if (app.currentPage) appendCallArchivePageVisit(app.currentPage);
  }, [
    isCallActive,
    app.currentPage,
    app.isMoviesOpen,
    app.isSeriesOpen,
    app.isAnimeOpen,
    app.isMangaOpen,
    app.isCartoonOpen,
    app.isSharatOpen,
    app.isNoirOpen,
    app.isCommercialsOpen,
    app.isTvOpen,
    app.isGamesOpen,
    app.isMusicOpen,
    app.isRadioOpen,
    app.isEarthOpen,
    app.isPoetryOpen,
    app.isQuranOpen,
    app.isArtOpen,
    app.isMagazinesOpen,
    app.isLiquidGlassOpen,
    app.isRetroOpen,
    app.isXpOpen,
    app.isCallOpen,
  ]);

  const homeQuerySearchOpen =
    typeof window !== 'undefined' &&
    !app.isCallOpen &&
    app.currentPage === 'home' &&
    new URLSearchParams(window.location.search).has('q');

  return (
    <>
      <CallAutoEndToast />
      {globalSearch.open && !homeQuerySearchOpen && (
        <Suspense fallback={null}>
          <LazySearchOverlay
            initialQuery={globalSearch.query}
            onClose={() => closeGlobalSearch()}
          />
        </Suspense>
      )}
    </>
  );
}

export default CallEngineHost;
