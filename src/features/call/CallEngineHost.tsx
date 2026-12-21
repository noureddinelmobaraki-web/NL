/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Root-level Call Engine Host (mirrors MusicEngineHost pattern).
 * Mounted once near app root so active calls persist seamlessly across page transitions.
 */

import { lazy, memo, Suspense, useEffect, useRef, useState } from 'react';
import { audioManager } from '../../audio/audioManager';
import { isAdmin } from '../../config/admin';
import { useAppActions, useAppNavigation, useAppUi } from '../../context/AppContext';
import type { PageId } from '../../context/navigationController';
import { useAuthActionsOptional, useAuthSessionOptional } from '../../context/AuthContext';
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
import { useSiteControlRuntime } from '../adminCommandCenter/hooks/useSiteControlRuntime';
import { isPageBlockedByHiddenOrbs } from '../adminCommandCenter/utils/hiddenOrbRouteMap';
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
import { useElohimMediaStageStore } from '../elohimConcierge/elohimMediaStageStore';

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
    if (
      target === 'vocal_remover' ||
      target === 'vocalremover' ||
      target === 'stem_lab' ||
      target === 'audio_enhance'
    ) {
      if (cmd === 'switch_tab') return 'التبديل بين أوضاع استوديو فصل الصوت...';
      if (cmd === 'set_mode') return 'ضبط محرك فصل وتنقية الصوت...';
      if (cmd === 'start') return 'بدء معالجة وفصل الصوت...';
      if (cmd === 'cancel') return 'إلغاء معالجة الصوت الحالية...';
      return 'التحكم في استوديو فصل وتنقية الصوت...';
    }
  }

  if (action === 'navigate') {
    if (target === 'ai_images' || target === 'aiimages') return 'فتح استوديو الصور...';
    if (target === 'quran') return 'فتح القرآن الكريم...';
    if (target === 'vocal_remover' || target === 'vocalremover') return 'فتح استوديو فصل الصوت...';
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
  if (action === 'execute_command') return 'تنفيذ أمر داخل الصفحة...';
  if (action === 'get_page_capabilities' || action === 'read_state') return 'قراءة حالة الصفحة...';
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
    if (
      target === 'vocal_remover' ||
      target === 'vocalremover' ||
      target === 'stem_lab' ||
      target === 'audio_enhance'
    ) {
      if (cmd === 'switch_tab') return 'تم التبديل بين تبويبات استوديو الصوت';
      if (cmd === 'set_mode') return 'تم ضبط محرك فصل وتنقية الصوت';
      if (cmd === 'start') return 'تم بدء معالجة الصوت';
      if (cmd === 'cancel') return 'تم إلغاء معالجة الصوت';
    }
  }
  return 'تم التنفيذ بنجاح';
}

const LazySearchOverlay = lazy(() => import('../search/SearchOverlay'));

export const CallEngineHost = memo(function CallEngineHost() {
  const nav = useAppNavigation();
  const actions = useAppActions();
  const {
    currentPage,
    isMovieActive,
    isSeriesActive,
    isAnimeActive,
    isCartoonActive,
    isTvActive,
  } = useAppUi();
  const auth = useAuthSessionOptional();
  const authActions = useAuthActionsOptional();
  const isAdminUser = isAdmin(auth?.user?.email);
  const { hiddenSolarOrbs } = useSiteControlRuntime();
  const hiddenSolarOrbsRef = useRef(hiddenSolarOrbs);
  hiddenSolarOrbsRef.current = hiddenSolarOrbs;

  const phase = useCallSessionStore((s) => s.phase);
  const viewMode = useCallSessionStore((s) => s.viewMode);
  const activeMedia = useCallSessionStore((s) => s.activeMedia);
  const setAdminUser = useCallSessionStore((s) => s.setAdminUser);
  const setViewMode = useCallSessionStore((s) => s.setViewMode);
  const minimizeToFloating = useCallSessionStore((s) => s.minimizeToFloating);
  const endCall = useCallSessionStore((s) => s.endCall);

  const [globalSearch, setGlobalSearch] = useState(() => getGlobalSearchState());

  const navRef = useRef(nav);
  navRef.current = nav;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const authActionsRef = useRef(authActions);
  authActionsRef.current = authActions;

  const isCallActive = isCallPhaseActive(phase);
  const prevCallOpenRef = useRef(nav.isCallOpen);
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
    prevCallOpenRef.current = nav.isCallOpen;

    if (nav.isCallOpen) {
      pendingCallRestoreRef.current = false;
      if (pendingCallRestoreTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(pendingCallRestoreTimerRef.current);
        pendingCallRestoreTimerRef.current = null;
      }
      if (!wasOpen) {
        setViewMode('full');
        void resumeActiveCallAudioContexts();
      }
    } else if (!nav.isCallOpen && isCallActive && viewMode !== 'floating' && !pendingCallRestoreRef.current) {
      minimizeToFloating();
    }
  }, [nav.isCallOpen, isCallActive, minimizeToFloating, setViewMode, viewMode]);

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
    isMovieActive ||
    isSeriesActive ||
    isAnimeActive ||
    isCartoonActive ||
    isTvActive;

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
    const deriveActivePage = (): PageId => navRef.current.activePage;

    const dispatcher = new AgentActionDispatcher({
      getCurrentPage: deriveActivePage,
      getIsCallOpen: () => navRef.current.isCallOpen,
      isCallSessionActive: () => isCallPhaseActive(useCallSessionStore.getState().phase),
      minimizeCallToFloating: () => useCallSessionStore.getState().minimizeToFloating(),
      navigateTo: (page, cinemaTab) => {
        appendCallArchivePageVisit(page, cinemaTab ? `${page}:${cinemaTab}` : page);
        actionsRef.current.navigateTo(page, cinemaTab);
      },
      openLiquidGlass: (mode) => {
        appendCallArchivePageVisit('liquidGlass', `liquidGlass:${mode}`);
        actionsRef.current.openLiquidGlass(mode);
      },
      openArt: (tab) => {
        appendCallArchivePageVisit('art', tab ? `art:${tab}` : 'art');
        actionsRef.current.openArt(tab);
      },
      setArtTab: (tab) => {
        appendCallArchivePageVisit('art', `art:${tab}`);
        actionsRef.current.setArtTab(tab);
      },
      openProfile: () => authActionsRef.current?.openProfile?.(),
      returnToWelcome: () => {
        appendCallArchivePageVisit('welcome', 'welcome');
        actionsRef.current.returnToWelcome();
      },
      openGlobalSearch: (query) => {
        appendCallArchivePageVisit('search', query ? `search:${query}` : 'search');
        openGlobalSearch(query);
      },
      closeGlobalSearch: () => closeGlobalSearch(),
      onAgentInitiatedPlayback: () => markAgentInitiatedPlayback(),
      isPageHiddenByAdmin: (pageId, opts) =>
        isPageBlockedByHiddenOrbs(pageId, hiddenSolarOrbsRef.current, opts),
    });

    const handlePresentMedia = async (rawArgs: Record<string, unknown>) => {
      const args = rawArgs as PresentNlContentArgs;
      const result = await resolveCallMediaContent(args);
      const store = useCallSessionStore.getState();

      const elohimStage = useElohimMediaStageStore.getState();

      if (result.mediaType === 'close') {
        if (elohimStage.isElohimHomeMounted) elohimStage.clearMedia();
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

      // If Elohim Sanctum on `/` is mounted, render media directly inside the Sanctum stage
      // instead of hijacking the route to `/call`.
      if (elohimStage.isElohimHomeMounted) {
        elohimStage.presentMedia(result.payload);
      } else if (!navRef.current.isCallOpen || store.viewMode !== 'full') {
        if (!navRef.current.isCallOpen) {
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
        actionsRef.current.navigateTo('call');
        store.setViewMode('full');
      }

      if (!elohimStage.isElohimHomeMounted) store.setActiveMedia(result.payload);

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

    const handleSiteControl = async (rawArgs: Record<string, unknown>, signal?: AbortSignal) => {
      const typedArgs = rawArgs as unknown as ControlNlSiteArgs;
      const store = useCallSessionStore.getState();
      const stepId = `hud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const isSilentInspect =
        typedArgs.action === 'inspect_screen' ||
        typedArgs.action === 'minimize_call' ||
        typedArgs.action === 'get_page_capabilities' ||
        typedArgs.action === 'read_state';

      if (!isSilentInspect) {
        store.setActionHud({
          id: stepId,
          label: deriveArabicStepLabel(typedArgs),
          status: 'running',
          page: typedArgs.target,
          updatedAt: Date.now(),
        });
      }

      const result = await dispatcher.dispatch(typedArgs, signal);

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
      () => actionsRef.current.openCall(),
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
    if (nav.activePage !== 'home') {
      appendCallArchivePageVisit(nav.activePage);
    } else if (currentPage) {
      appendCallArchivePageVisit(currentPage);
    }
  }, [isCallActive, nav.activePage, currentPage]);

  const homeQuerySearchOpen =
    typeof window !== 'undefined' &&
    !nav.isCallOpen &&
    currentPage === 'home' &&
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
});

export default CallEngineHost;
