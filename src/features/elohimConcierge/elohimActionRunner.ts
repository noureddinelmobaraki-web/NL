/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Routes all 17 `control_nl_site` actions emitted by Elohim Concierge directly through
 * NL's unified `AgentActionDispatcher` with 1:1 `Call` parity (`pageCommandAckTimeoutMs: 9000`)
 * and sequential multi-action execution (e.g. Quran `select_reciter` -> `open_surah`).
 */

import type { PageId } from '../../context/navigationController';
import type { PresentNlContentArgs } from '../call/callMediaCatalog';
import { useElohimMediaStageStore } from './elohimMediaStageStore';
import { AgentActionDispatcher } from '../agentControl/dispatcher';
import { closeGlobalSearch, openGlobalSearch } from '../agentControl/globalSearchBus';
import type { AgentExecutionResult, ControlNlSiteArgs } from '../agentControl/types';

export interface ElohimActionHost {
  getCurrentPage: () => PageId;
  navigateTo: (page: PageId, cinemaTab?: 'movies' | 'series') => void;
  openLiquidGlass: (mode?: 'orbs' | 'books' | 'audiobooks' | 'sun' | 'video') => void;
  openArt: (tab?: 'photos' | 'drawings' | 'avatars') => void;
  setArtTab: (tab: 'photos' | 'drawings' | 'avatars') => void;
  openProfile: () => void;
  returnToWelcome: () => void;
  isPageHiddenByAdmin?: (pageId: string, opts?: { liquidGlassMode?: string }) => boolean;
  onDismissForNavigation: () => void;
}

export interface ElohimActionRunResult {
  ok: boolean;
  navigated: boolean;
  statusText: string;
  results: AgentExecutionResult[];
}

const NAVIGATION_ACTIONS = new Set<ControlNlSiteArgs['action']>([
  'navigate',
  'cinema_play',
  'open_search',
  'type_and_search',
  'page_command',
  'execute_command',
  'run_macro',
]);

export function getDarijaActionStatus(): string {
  return 'صبر...';
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function runElohimActions(
  actions: readonly ControlNlSiteArgs[],
  host: ElohimActionHost,
  signal?: AbortSignal,
): Promise<ElohimActionRunResult> {
  if (actions.length === 0) {
    return { ok: false, navigated: false, statusText: '', results: [] };
  }

  const shouldDismiss = actions.some((a) => NAVIGATION_ACTIONS.has(a.action));
  await waitAbortable(220, signal);

  let currentPage: PageId = host.getCurrentPage();
  let dismissed = false;
  const dismissOnce = () => {
    if (!dismissed && shouldDismiss) {
      dismissed = true;
      host.onDismissForNavigation();
    }
  };

  const dispatcher = new AgentActionDispatcher({
    getCurrentPage: () => currentPage,
    getIsCallOpen: () => false,
    isCallSessionActive: () => false,
    minimizeCallToFloating: () => {},
    navigateTo: (page, cinemaTab) => {
      currentPage = page;
      host.navigateTo(page, cinemaTab);
      dismissOnce();
    },
    openLiquidGlass: (mode) => {
      currentPage = 'liquidGlass';
      host.openLiquidGlass(mode);
      dismissOnce();
    },
    openArt: (tab) => {
      currentPage = 'art';
      host.openArt(tab);
      dismissOnce();
    },
    setArtTab: host.setArtTab,
    openProfile: () => {
      host.openProfile();
      dismissOnce();
    },
    returnToWelcome: () => {
      host.returnToWelcome();
      dismissOnce();
    },
    openGlobalSearch: (query) => {
      openGlobalSearch(query);
      dismissOnce();
    },
    closeGlobalSearch: () => closeGlobalSearch(),
    isPageHiddenByAdmin: host.isPageHiddenByAdmin,
    pageCommandAckTimeoutMs: 9000,
  });

  // Once navigation begins, dismissing the Elohim overlay unmounts its controller
  // and fires its unmount AbortController. Keep sequential page commands alive
  // after handoff so multi-step flows (e.g. Quran select_reciter -> open_surah,
  // Room navigate -> toggle_dock) complete cleanly.
  const dispatchSignal = shouldDismiss ? undefined : signal;
  const results: AgentExecutionResult[] = [];
  let anyOk = false;

  for (const action of actions) {
    if (dispatchSignal?.aborted) break;
    if (action.action === 'present_media') {
      const params = (action.params ?? {}) as PresentNlContentArgs;
      const { resolveCallMediaContent } = await import('../call/callMediaCatalog');
      const mediaRes = await resolveCallMediaContent(params);
      const stageStore = useElohimMediaStageStore.getState();
      if (mediaRes.mediaType === 'close') {
        stageStore.clearMedia();
        results.push({ ok: true, action: 'present_media', message: mediaRes.message || 'Closed media stage.' });
        anyOk = true;
      } else if (mediaRes.ok && mediaRes.payload) {
        stageStore.presentMedia(mediaRes.payload);
        results.push({ ok: true, action: 'present_media', message: mediaRes.title || 'Presented media.' });
        anyOk = true;
      } else {
        results.push({ ok: false, action: 'present_media', message: mediaRes.message || 'Media not found.' });
      }
      continue;
    }
    const res = await dispatcher.dispatch(action, dispatchSignal);
    results.push(res);
    if (res.ok) anyOk = true;
  }

  if (shouldDismiss && anyOk) dismissOnce();

  return {
    ok: anyOk,
    navigated: dismissed && anyOk,
    statusText: anyOk ? 'صبر...' : '',
    results,
  };
}
