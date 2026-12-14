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
  AGENT_TASK_COMPLETED_EVENT,
  AgentActionDispatcher,
  closeGlobalSearch,
  getGlobalSearchState,
  openGlobalSearch,
  subscribeGlobalSearch,
  type AgentTaskCompletedDetail,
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
  getCallMeterSnapshot,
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
import {
  restoreAllDuckedSiteMedia,
  startCallAudioIsolationCoordinator,
} from './callAudioIsolation';
import { playCallSfx } from './sfxPlayer';
import { CallActionHud } from './CallActionHud';
import { CallAutoEndToast } from './CallAutoEndToast';

function deriveArabicStepLabel(args: ControlNlSiteArgs): string {
  const action = args?.action;
  const target = (args?.target || '').trim().toLowerCase();
  const cmd = (args?.command || '').trim().toLowerCase();

  if (action === 'page_command') {
    if (target === 'ai_images' || target === 'aiimages' || target === 'images') {
      if (cmd === 'fill_and_generate') {
        return 'فتح استوديو الصور وكتابة البرومت وتجهيز التوليد...';
      }
      return 'كتابة الوصف داخل استوديو الصور...';
    }
    if (target === 'quran') {
      if (cmd === 'open_surah') return 'فتح السورة في المصحف الشريف...';
      if (cmd === 'play_recitation') return 'تشغيل التلاوة القرآنية...';
      if (cmd === 'pause_recitation') return 'إيقاف التلاوة مؤقتاً...';
      if (cmd === 'stop_recitation') return 'إيقاف التلاوة...';
      if (cmd === 'select_reciter') return 'تغيير القارئ...';
      if (cmd === 'open_tafsir') return 'فتح كتاب التفسير...';
      return 'التحكم في صفحة القرآن الكريم...';
    }
    if (target === 'cinema' || target === 'movies' || target === 'series') {
      if (cmd === 'search_and_list') return 'البحث في مكتبة السينما...';
      if (cmd === 'open_movie') return 'فتح تفاصيل العمل السينمائي...';
      if (cmd === 'play_movie') return 'تشغيل العرض في السينما...';
      if (cmd === 'play_trailer') return 'تشغيل الإعلان الرسمي...';
      if (cmd === 'select_server') return 'تبديل سيرفر التشغيل...';
      if (cmd === 'close_detail') return 'إغلاق نافذة التفاصيل...';
      return 'تنفيذ أمر في السينما...';
    }
  }

  if (action === 'navigate') {
    if (target === 'ai_images' || target === 'aiimages') return 'فتح استوديو الصور...';
    if (target === 'quran') return 'فتح القرآن الكريم...';
    if (target === 'movies' || target === 'series' || target === 'cinema') return 'فتح السينما...';
    return 'الانتقال إلى الصفحة المطلوبة...';
  }
  if (action === 'cinema_play') {
    if (target === 'play_trailer') return 'تشغيل الإعلان الرسمي...';
    if (target === 'close_detail') return 'إغلاق نافذة التفاصيل...';
    if (target === 'open_movie') return 'فتح تفاصيل العمل...';
    return 'تشغيل العرض في السينما...';
  }
  if (action === 'open_search' || action === 'type_and_search') return 'جاري البحث...';
  if (action === 'fill_input') return 'جاري الكتابة في الحقل...';
  if (action === 'click_element' || action === 'click_control') return 'جاري تفعيل العنصر...';
  if (action === 'switch_tab') return 'التبديل بين التبويبات...';
  if (action === 'scroll') return 'تمرير الصفحة...';
  if (action === 'run_macro') return 'تنفيذ المهمة خطوة بخطوة...';
  if (action === 'inspect_screen') return 'قراءة محتوى الشاشة...';
  return 'جاري تنفيذ الأمر...';
}

function deriveArabicDoneLabel(args: ControlNlSiteArgs, ok: boolean): string {
  if (!ok) return 'تعذّر تنفيذ الخطوة المطلوبة';
  const action = args?.action;
  const target = (args?.target || '').trim().toLowerCase();
  const cmd = (args?.command || '').trim().toLowerCase();

  if (action === 'page_command') {
    if (target === 'ai_images' || target === 'aiimages' || target === 'images') {
      return cmd === 'fill_and_generate'
        ? 'تم إدخال البرومت وبدء التوليد'
        : 'تم تجهيز البرومت في الاستوديو';
    }
    if (target === 'quran') {
      if (cmd === 'open_surah') return 'تم فتح السورة في المصحف';
      if (cmd === 'play_recitation') return 'التلاوة تعمل الآن';
      if (cmd === 'pause_recitation') return 'تم إيقاف التلاوة مؤقتاً';
      if (cmd === 'stop_recitation') return 'تم إيقاف التلاوة';
      if (cmd === 'select_reciter') return 'تم تغيير القارئ';
      if (cmd === 'open_tafsir') return 'تم فتح التفسير';
    }
    if (target === 'cinema' || target === 'movies' || target === 'series') {
      if (cmd === 'search_and_list') return 'تم عرض نتائج البحث';
      if (cmd === 'open_movie') return 'تم فتح التفاصيل';
      if (cmd === 'play_movie') return 'تم بدء التشغيل';
      if (cmd === 'play_trailer') return 'تم تشغيل الإعلان';
      if (cmd === 'close_detail') return 'تم إغلاق النافذة';
    }
  }
  return 'تم التنفيذ بنجاح';
}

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

  // Global Smart Audio Isolation coordinator (ducks playing page <audio>/<video> while call is active)
  useEffect(() => {
    if (!isCallActive) {
      restoreAllDuckedSiteMedia();
      return undefined;
    }
    return startCallAudioIsolationCoordinator(() => {
      const s = useCallSessionStore.getState();
      const meter = getCallMeterSnapshot();
      return {
        isCallActive: isCallPhaseActive(s.phase),
        phase: s.phase,
        fullListenMode: s.fullListenMode,
        inputLevel: s.muted ? 0 : meter.inputLevel,
        smartAudioIsolation: s.settings.smartAudioIsolation !== false,
      };
    });
  }, [isCallActive]);

  // Listen for asynchronous background task completions (e.g. AI image finished generating)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onTaskCompleted = (ev: Event) => {
      const detail = (ev as CustomEvent<AgentTaskCompletedDetail>).detail;
      if (!detail) return;
      const store = useCallSessionStore.getState();
      const callRunning = isCallPhaseActive(store.phase);

      if (callRunning) {
        store.setActionHud({
          id: `task_${detail.page}_${Date.now()}`,
          label:
            detail.status === 'success'
              ? detail.page === 'ai_images'
                ? 'اكتمل التوليد — الصورة جاهزة الآن!'
                : 'اكتملت المهمة بنجاح'
              : detail.page === 'ai_images'
                ? 'تعذّر إكمال توليد الصورة'
                : 'تعذّر إكمال المهمة',
          status: detail.status === 'success' ? 'done' : 'error',
          page: detail.page,
          updatedAt: Date.now(),
        });
        if (detail.summary) {
          store.notifyLiveEvent(detail.summary);
        }
      }
    };
    window.addEventListener(AGENT_TASK_COMPLETED_EVENT, onTaskCompleted);
    return () => window.removeEventListener(AGENT_TASK_COMPLETED_EVENT, onTaskCompleted);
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
      if (cur.isVideoLabOpen) return 'videoLab';
      if (cur.isAudioLabOpen) return 'audioLab';
      if (cur.isDesignLabOpen) return 'designLab';
      if (cur.isMotionLabOpen) return 'motionLab';
      if (cur.isVectorLabOpen) return 'vectorLab';
      if (cur.isPdfLabOpen) return 'pdfLab';
      if (cur.isDeckLabOpen) return 'deckLab';
      if (cur.isSheetLabOpen) return 'sheetLab';
      if (cur.isWordLabOpen) return 'wordLab';
      if (cur.isCadLabOpen) return 'cadLab';
      if (cur.isThreeDLabOpen) return 'threeDLab';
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

    const handleSiteControl = async (rawArgs: Record<string, unknown>) => {
      const typedArgs = rawArgs as unknown as ControlNlSiteArgs;
      const store = useCallSessionStore.getState();
      const stepId = `hud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isSilentInspect = typedArgs.action === 'inspect_screen' || typedArgs.action === 'minimize_call';

      if (!isSilentInspect) {
        store.setActionHud({
          id: stepId,
          label: deriveArabicStepLabel(typedArgs),
          status: 'running',
          page: typedArgs.target,
          updatedAt: Date.now(),
        });
      }

      const result = await dispatcher.dispatch(typedArgs);

      if (!isSilentInspect) {
        const targetNorm = (typedArgs.target || '').trim().toLowerCase();
        const cmdNorm = (typedArgs.command || '').trim().toLowerCase();
        const isBackgroundImageGen =
          typedArgs.action === 'page_command' &&
          (targetNorm === 'ai_images' || targetNorm === 'aiimages' || targetNorm === 'images') &&
          cmdNorm === 'fill_and_generate' &&
          result.ok &&
          typedArgs.autoSubmit !== false;

        if (isBackgroundImageGen) {
          store.setActionHud({
            id: stepId,
            label: 'جاري توليد الصورة في الخلفية...',
            status: 'running',
            page: 'ai_images',
            updatedAt: Date.now(),
          });
        } else {
          store.setActionHud({
            id: stepId,
            label: deriveArabicDoneLabel(typedArgs, result.ok),
            status: result.ok ? 'done' : 'error',
            page: result.resolvedTarget || typedArgs.target,
            updatedAt: Date.now(),
          });
        }
      }

      return result;
    };

    registerCallSiteControlBridge(
      handleSiteControl,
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
      <CallActionHud />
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
