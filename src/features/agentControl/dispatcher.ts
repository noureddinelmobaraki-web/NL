/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified NL Agent Control Dispatcher (`control_nl_site`).
 * Safe, non-blocking, allowlist-enforced site controller for voice & chat agents.
 */

import type { PageId } from '../../context/navigationController';
import {
  isAllowedClickControlId,
  isForbiddenTarget,
  resolveCanonicalPageTarget,
  resolveTabForPage,
} from './pageRegistry';
import {
  findVisibleElement,
  setReactControlledInputValue,
  waitAndFindInputTarget,
  waitForCondition,
} from './inputEngine';
import { performAgentScroll } from './scrollEngine';
import { runAgentMacro } from './macroRegistry';
import {
  findAndClickElement,
  findInputElementForAgent,
  highlightAndClickElement,
  isLikelyPlaybackTrigger,
  normalizeSearchText,
  readCompactScreenPreview,
  readVisibleWorkspaceSnapshot,
} from './domObserver';
import {
  AGENT_SWITCH_TAB_EVENT,
  CINEMA_AGENT_COMMAND_EVENT,
  type AgentExecutionResult,
  type AgentRuntimeContext,
  type CinemaAgentCommandDetail,
  type CinemaAgentCommandType,
  type ControlNlSiteArgs,
  type DispatchAgentEventDetail,
} from './types';
import {
  executePageCommand,
  getPageCapabilities,
  readPageState,
} from './pageCapabilityRegistry';

const VALID_ACTIONS = new Set<string>([
  'navigate',
  'switch_tab',
  'close_overlay',
  'open_search',
  'type_and_search',
  'scroll',
  'click_control',
  'minimize_call',
  'run_macro',
  'inspect_screen',
  'click_element',
  'fill_input',
  'cinema_play',
  'page_command',
  'get_page_capabilities',
  'read_state',
  'execute_command',
]);

const EARTH_IN_PAGE_MEDIA_KINDS = ['radio_live', 'country_tv', 'live_news', 'webcams'] as const;

const SPECIAL_COMMAND_TARGETS = new Set<string>(['global_audio', 'craft_suite', 'my_songs', 'drawings_feed']);

function isUnsafeNavigationLink(el: HTMLElement | undefined): boolean {
  if (!el || !(el instanceof HTMLAnchorElement)) return false;
  const rawHref = (el.getAttribute('href') || '').trim();
  if (!rawHref) return false;
  if (/^\s*(?:javascript|data|vbscript):/i.test(rawHref)) return true;
  if (/^https?:\/\//i.test(rawHref) && typeof window !== 'undefined' && window.location?.origin) {
    try {
      const targetUrl = new URL(rawHref, window.location.origin);
      if (targetUrl.origin !== window.location.origin) {
        return true;
      }
    } catch {
      return true;
    }
  }
  return false;
}

function attachCapabilitiesMeta(
  canonicalId: string,
  pageId: string,
): {
  currentPage?: PageId;
  pageCapabilities?: ReturnType<typeof getPageCapabilities> extends infer T ? Exclude<T, null> : never;
  inPageMediaKinds?: typeof EARTH_IN_PAGE_MEDIA_KINDS;
} {
  const caps = getPageCapabilities(canonicalId) ?? getPageCapabilities(pageId);
  const meta: {
    currentPage?: PageId;
    pageCapabilities?: NonNullable<ReturnType<typeof getPageCapabilities>>;
    inPageMediaKinds?: typeof EARTH_IN_PAGE_MEDIA_KINDS;
  } = {};
  if (pageId !== 'welcome' && pageId !== 'profile') {
    meta.currentPage = pageId as PageId;
  }
  if (caps) {
    meta.pageCapabilities = caps;
  }
  if (pageId === 'earth') {
    meta.inPageMediaKinds = EARTH_IN_PAGE_MEDIA_KINDS;
  }
  return meta;
}

function parseCommandParams(rawArgs: ControlNlSiteArgs): Record<string, unknown> {
  let parsedPayload: Record<string, unknown> = {};
  if (typeof rawArgs.payload === 'string' && rawArgs.payload.trim()) {
    try {
      const parsed = JSON.parse(rawArgs.payload);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsedPayload = parsed as Record<string, unknown>;
      }
    } catch {
      // Ignore malformed optional payload JSON; fallback to structured fields
    }
  }

  const params: Record<string, unknown> = {
    ...parsedPayload,
    ...(rawArgs.params && typeof rawArgs.params === 'object' ? rawArgs.params : {}),
  };
  if (typeof rawArgs.query === 'string' && rawArgs.query.trim()) {
    params.query = rawArgs.query.trim();
  }
  if (typeof rawArgs.text === 'string' && rawArgs.text.trim()) {
    params.text = rawArgs.text.trim();
  }
  if (typeof rawArgs.tab === 'string' && rawArgs.tab.trim()) {
    params.tab = rawArgs.tab.trim();
  }
  if (typeof rawArgs.serverNumber === 'number' && Number.isFinite(rawArgs.serverNumber)) {
    params.serverNumber = Math.max(1, Math.round(rawArgs.serverNumber));
  }
  if (typeof rawArgs.surah === 'string' && rawArgs.surah.trim()) {
    params.surah = rawArgs.surah.trim();
  } else if (typeof rawArgs.surah === 'number' && Number.isFinite(rawArgs.surah)) {
    params.surah = rawArgs.surah;
  }
  if (typeof rawArgs.ayah === 'number' && Number.isFinite(rawArgs.ayah)) {
    params.ayah = Math.max(1, Math.round(rawArgs.ayah));
  }
  if (typeof rawArgs.reciter === 'string' && rawArgs.reciter.trim()) {
    params.reciter = rawArgs.reciter.trim();
  }
  if (typeof rawArgs.aspectRatio === 'string' && rawArgs.aspectRatio.trim()) {
    params.aspectRatio = rawArgs.aspectRatio.trim();
  }
  if (typeof rawArgs.autoSubmit === 'boolean') {
    params.autoSubmit = rawArgs.autoSubmit;
  }
  return params;
}

const SCREEN_PREVIEW_SETTLE_MS = 180;

async function captureSettledScreenPreview() {
  if (typeof window !== 'undefined') {
    await new Promise((r) => window.setTimeout(r, SCREEN_PREVIEW_SETTLE_MS));
  }
  return readCompactScreenPreview(18);
}

function dispatchTabEvent(detail: DispatchAgentEventDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<DispatchAgentEventDetail>(AGENT_SWITCH_TAB_EVENT, { detail }));
}

function dispatchCinemaCommand(detail: CinemaAgentCommandDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<CinemaAgentCommandDetail>(CINEMA_AGENT_COMMAND_EVENT, { detail }),
  );
}

async function closeCinemaDetailIfOpen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const openModal = document.querySelector<HTMLElement>('.nl-detail-wrap, .nl-detail-card');
  if (!openModal) return false;
  const backBtn = findVisibleElement<HTMLButtonElement>('[data-nl-action="cinema.back"]');
  if (backBtn) {
    backBtn.click();
  } else {
    dispatchCinemaCommand({ command: 'close_detail' });
  }
  // Wait for Framer Motion's 0.28s modal exit animation so the user clearly sees it close
  await new Promise((r) => window.setTimeout(r, 320));
  return true;
}

function resolveCinemaCommand(rawTarget?: string): CinemaAgentCommandType {
  const norm = (rawTarget || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (norm === 'open_movie' || norm === 'open' || norm === 'select_movie') return 'open_movie';
  if (norm === 'play_trailer' || norm === 'trailer' || norm === 'watch_trailer') return 'play_trailer';
  if (norm === 'select_server' || norm === 'server' || norm === 'switch_server') return 'select_server';
  if (norm === 'close_detail' || norm === 'close' || norm === 'back') return 'close_detail';
  return 'play_movie';
}

function clickMatchingMovieCardInDom(query: string): string | null {
  if (typeof document === 'undefined' || !query.trim()) return null;
  const queryNorm = normalizeSearchText(query);
  if (!queryNorm) return null;
  const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-nl-card="movie"]'));
  let bestCard: HTMLElement | null = null;
  let bestTitle = '';
  let bestScore = -1;

  for (const card of cards) {
    const title = (card.getAttribute('data-nl-title') || card.textContent || '').trim();
    const titleNorm = normalizeSearchText(title);
    if (!titleNorm) continue;
    let score = 0;
    if (titleNorm === queryNorm) score = 300;
    else if (titleNorm.startsWith(queryNorm)) score = 200;
    else if (titleNorm.includes(queryNorm)) score = 120;
    else if (queryNorm.includes(titleNorm) && titleNorm.length >= 3) score = 80;
    if (score > bestScore) {
      bestScore = score;
      bestCard = card;
      bestTitle = title;
    }
  }

  if (bestCard) {
    highlightAndClickElement(bestCard);
    return bestTitle || query;
  }
  return null;
}

function escapeAttrValue(val: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(val);
  }
  return val.replace(/["\\]/g, '\\$&');
}

export class AgentActionDispatcher {
  private readonly runtime: AgentRuntimeContext;

  constructor(runtime: AgentRuntimeContext) {
    this.runtime = runtime;
  }

  private ensureCallFloatsBeforeLeavingCallPage(destinationPage: string): void {
    if (
      destinationPage !== 'call' &&
      this.runtime.getIsCallOpen() &&
      this.runtime.isCallSessionActive()
    ) {
      this.runtime.minimizeCallToFloating();
    }
  }

  public async dispatch(rawArgs: ControlNlSiteArgs, signal?: AbortSignal): Promise<AgentExecutionResult> {
    if (signal?.aborted) {
      return {
        ok: false,
        action: rawArgs?.action || 'navigate',
        message: 'Action aborted.',
        errorCode: 'ABORTED',
      };
    }

    const action = rawArgs?.action;
    if (!action || !VALID_ACTIONS.has(action)) {
      return {
        ok: false,
        action: (action as ControlNlSiteArgs['action']) || 'navigate',
        message: 'Unsupported action requested.',
        errorCode: 'INVALID_ACTION',
      };
    }

    if (
      isForbiddenTarget(rawArgs.target) ||
      isForbiddenTarget(rawArgs.tab) ||
      isForbiddenTarget(rawArgs.macro) ||
      isForbiddenTarget(rawArgs.command)
    ) {
      return {
        ok: false,
        action,
        message: 'Requested target is outside the allowed visitor controls.',
        errorCode: 'FORBIDDEN_TARGET',
      };
    }

    switch (action) {
      case 'minimize_call': {
        this.runtime.minimizeCallToFloating();
        if (this.runtime.getIsCallOpen()) {
          this.runtime.navigateTo('home');
        }
        return {
          ok: true,
          action,
          resolvedTarget: 'floating',
          message: 'Call minimized to floating mode.',
        };
      }

      case 'close_overlay': {
        if (this.runtime.getIsCallOpen() && this.runtime.isCallSessionActive()) {
          this.runtime.minimizeCallToFloating();
        }
        this.runtime.closeGlobalSearch();
        this.runtime.navigateTo('home');
        return {
          ok: true,
          action,
          resolvedTarget: 'home',
          message: 'Returned to Home launcher.',
        };
      }

      case 'navigate': {
        const entry = resolveCanonicalPageTarget(rawArgs.target);
        if (!entry) {
          return {
            ok: false,
            action,
            message: `Unknown navigation target: ${rawArgs.target || '(empty)'}`,
            errorCode: 'UNKNOWN_TARGET',
          };
        }

        if (entry.page === 'welcome') {
          this.ensureCallFloatsBeforeLeavingCallPage('welcome');
          this.runtime.closeGlobalSearch();
          this.runtime.returnToWelcome();
          const screenPreview = await captureSettledScreenPreview();
          return {
            ok: true,
            action,
            resolvedTarget: 'welcome',
            message: 'Navigated to Welcome screen.',
            screenPreview,
            ...attachCapabilitiesMeta('welcome', 'welcome'),
          };
        }

        if (entry.page === 'profile') {
          this.ensureCallFloatsBeforeLeavingCallPage('profile');
          this.runtime.closeGlobalSearch();
          this.runtime.openProfile();
          const screenPreview = await captureSettledScreenPreview();
          return {
            ok: true,
            action,
            resolvedTarget: 'profile',
            message: 'Opened user profile.',
            screenPreview,
            ...attachCapabilitiesMeta('profile', 'profile'),
          };
        }

        const candidateLiquidGlassMode =
          entry.page === 'liquidGlass'
            ? ((rawArgs.tab ? resolveTabForPage('liquidGlass', rawArgs.tab) : null) ||
                entry.liquidGlassMode ||
                'orbs')
            : undefined;

        if (
          this.runtime.isPageHiddenByAdmin?.(
            entry.page,
            candidateLiquidGlassMode ? { liquidGlassMode: candidateLiquidGlassMode } : undefined,
          )
        ) {
          return {
            ok: false,
            action,
            message: `Page "${entry.canonicalId}" is currently unavailable.`,
            errorCode: 'FORBIDDEN_TARGET',
          };
        }

        this.ensureCallFloatsBeforeLeavingCallPage(entry.page);
        this.runtime.closeGlobalSearch();

        if (entry.page === 'liquidGlass') {
          const resolvedSub = candidateLiquidGlassMode || 'orbs';
          this.runtime.openLiquidGlass(
            resolvedSub as 'orbs' | 'books' | 'audiobooks' | 'sun' | 'video',
          );
          dispatchTabEvent({ page: 'liquidGlass', tab: resolvedSub });
          const screenPreview = await captureSettledScreenPreview();
          return {
            ok: true,
            action,
            resolvedTarget: entry.canonicalId,
            resolvedTab: resolvedSub,
            message: `Opened Liquid Glass (${resolvedSub}).`,
            screenPreview,
            ...attachCapabilitiesMeta(entry.canonicalId, 'liquidGlass'),
          };
        }

        if (entry.page === 'art') {
          const resolvedSub =
            (rawArgs.tab ? resolveTabForPage('art', rawArgs.tab) : null) ||
            entry.artTab ||
            'photos';
          this.runtime.openArt(resolvedSub as 'photos' | 'drawings' | 'avatars');
          const screenPreview = await captureSettledScreenPreview();
          return {
            ok: true,
            action,
            resolvedTarget: 'art',
            resolvedTab: resolvedSub,
            message: `Opened Art Museum (${resolvedSub}).`,
            screenPreview,
            ...attachCapabilitiesMeta('art', 'art'),
          };
        }

        const cinemaTab =
          entry.page === 'cinema'
            ? ((rawArgs.tab ? resolveTabForPage('cinema', rawArgs.tab) : null) ||
                entry.cinemaTab ||
                'movies')
            : undefined;

        if (entry.page === 'cinema' && this.runtime.getCurrentPage() === 'cinema') {
          await closeCinemaDetailIfOpen();
        }

        this.runtime.navigateTo(entry.page, cinemaTab as 'movies' | 'series' | undefined);

        if (rawArgs.tab && entry.page !== 'cinema') {
          const resolvedTab = resolveTabForPage(entry.page, rawArgs.tab);
          if (resolvedTab) {
            window.setTimeout(() => dispatchTabEvent({ page: entry.page as PageId, tab: resolvedTab }), 60);
          }
        }

        const screenPreview = await captureSettledScreenPreview();
        return {
          ok: true,
          action,
          resolvedTarget: entry.canonicalId,
          resolvedTab: cinemaTab,
          message: `Navigated to ${entry.canonicalId}.`,
          screenPreview,
          ...attachCapabilitiesMeta(entry.canonicalId, entry.page),
        };
      }

      case 'switch_tab': {
        const entry = rawArgs.target ? resolveCanonicalPageTarget(rawArgs.target) : null;
        const targetPage =
          entry && entry.page !== 'welcome' && entry.page !== 'profile'
            ? entry.page
            : this.runtime.getCurrentPage();

        const rawTab = rawArgs.tab || rawArgs.target;
        const resolvedTab = resolveTabForPage(targetPage, rawTab);
        if (!resolvedTab) {
          return {
            ok: false,
            action,
            message: `Invalid tab "${rawTab || ''}" for ${targetPage}.`,
            errorCode: 'INVALID_TAB',
          };
        }

        if (targetPage === 'cinema') {
          this.ensureCallFloatsBeforeLeavingCallPage('cinema');
          this.runtime.navigateTo('cinema', resolvedTab as 'movies' | 'series');
          dispatchTabEvent({ page: 'cinema', tab: resolvedTab });
        } else if (targetPage === 'liquidGlass') {
          this.ensureCallFloatsBeforeLeavingCallPage('liquidGlass');
          this.runtime.openLiquidGlass(
            resolvedTab as 'orbs' | 'books' | 'audiobooks' | 'sun' | 'video',
          );
          dispatchTabEvent({ page: 'liquidGlass', tab: resolvedTab });
        } else if (targetPage === 'art') {
          this.ensureCallFloatsBeforeLeavingCallPage('art');
          this.runtime.setArtTab(resolvedTab as 'photos' | 'drawings' | 'avatars');
          dispatchTabEvent({ page: 'art', tab: resolvedTab });
        } else {
          if (this.runtime.getCurrentPage() !== targetPage) {
            this.ensureCallFloatsBeforeLeavingCallPage(targetPage);
            this.runtime.navigateTo(targetPage);
          }
          window.setTimeout(() => dispatchTabEvent({ page: targetPage, tab: resolvedTab }), 50);
          dispatchTabEvent({ page: targetPage, tab: resolvedTab });
        }

        const screenPreview = await captureSettledScreenPreview();
        return {
          ok: true,
          action,
          resolvedTarget: targetPage,
          resolvedTab,
          message: `Switched tab to ${resolvedTab} on ${targetPage}.`,
          screenPreview,
        };
      }

      case 'open_search': {
        if (this.runtime.getIsCallOpen() && this.runtime.isCallSessionActive()) {
          this.runtime.minimizeCallToFloating();
          this.runtime.navigateTo('home');
        }
        const queryText = typeof rawArgs.query === 'string' ? rawArgs.query : '';
        this.runtime.openGlobalSearch(queryText);
        if (queryText) {
          const input = await waitAndFindInputTarget('global-search', 1000);
          if (input) {
            setReactControlledInputValue(input, queryText, rawArgs.submit);
          }
        }
        return {
          ok: true,
          action,
          resolvedTarget: 'global-search',
          message: queryText
            ? `Opened global search for "${queryText}".`
            : 'Opened global site search.',
        };
      }

      case 'type_and_search': {
        const text = typeof rawArgs.query === 'string' ? rawArgs.query : '';
        const hint = rawArgs.target;

        // On Cinema, close any open detail modal first, then reveal the search bar visibly
        if (hint === 'cinema-search' || this.runtime.getCurrentPage() === 'cinema') {
          await closeCinemaDetailIfOpen();
          const cinemaSearchInput = findVisibleElement<HTMLInputElement>(
            'input[data-nl-input="cinema-search"]',
          );
          if (!cinemaSearchInput || cinemaSearchInput.getBoundingClientRect().width < 12) {
            const toggleBtn = findVisibleElement<HTMLButtonElement>(
              '[data-nl-action="cinema.toggle-search"]',
            );
            toggleBtn?.click();
            await new Promise((r) => window.setTimeout(r, 160));
          }
        }

        const inputEl = await waitAndFindInputTarget(hint, 1200);
        if (!inputEl) {
          return {
            ok: false,
            action,
            message: `No active input found for "${hint || 'default'}".`,
            errorCode: 'INPUT_NOT_FOUND',
          };
        }

        try {
          inputEl.focus();
          if (typeof inputEl.scrollIntoView === 'function') {
            inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          const prevBoxShadow = inputEl.style.boxShadow;
          inputEl.style.boxShadow = '0 0 0 2px rgba(56, 189, 248, 0.85), 0 0 18px rgba(56, 189, 248, 0.45)';
          if (typeof window !== 'undefined') {
            window.setTimeout(() => {
              inputEl.style.boxShadow = prevBoxShadow;
            }, 550);
          }
        } catch {
          /* ignore visual highlight errors in non-DOM environments */
        }

        setReactControlledInputValue(inputEl, text, rawArgs.submit !== false);
        const screenPreview = await captureSettledScreenPreview();
        return {
          ok: true,
          action,
          resolvedTarget: hint || inputEl.getAttribute('data-nl-input') || 'input',
          message: `Updated input with "${text}".`,
          screenPreview,
        };
      }

      case 'scroll': {
        const dir = rawArgs.direction ?? 'down';
        const res = performAgentScroll(dir, rawArgs.amountPx);
        const screenPreview = await captureSettledScreenPreview();
        return {
          ok: res.ok,
          action,
          resolvedTarget: res.targetKind,
          message: `Scrolled ${dir}.`,
          screenPreview,
        };
      }

      case 'click_control': {
        const controlId = rawArgs.target?.trim() || '';
        if (!isAllowedClickControlId(controlId)) {
          return {
            ok: false,
            action,
            message: `Control "${controlId}" is not in the interactive allowlist.`,
            errorCode: 'FORBIDDEN_TARGET',
          };
        }
        if (controlId === 'cinema.toggle-search') {
          await closeCinemaDetailIfOpen();
        }
        let el: HTMLElement | null = null;
        await waitForCondition(() => {
          el = findVisibleElement<HTMLElement>(
            `[data-nl-action="${escapeAttrValue(controlId)}"]`,
          );
          return el !== null;
        }, 900);

        if (!el) {
          return {
            ok: false,
            action,
            message: `Control "${controlId}" is not currently mounted on screen.`,
            errorCode: 'CONTROL_NOT_FOUND',
          };
        }

        // For cinema.toggle-search, avoid toggling closed if already open
        if (controlId === 'cinema.toggle-search') {
          const existingInput = findVisibleElement<HTMLInputElement>(
            'input[data-nl-input="cinema-search"]',
          );
          if (existingInput && existingInput.getBoundingClientRect().width > 24) {
            return {
              ok: true,
              action,
              resolvedTarget: controlId,
              message: 'Cinema search input is already open.',
            };
          }
        }

        if (isLikelyPlaybackTrigger(el, undefined, controlId)) {
          this.runtime.onAgentInitiatedPlayback?.();
        }

        highlightAndClickElement(el as HTMLElement);
        return {
          ok: true,
          action,
          resolvedTarget: controlId,
          message: `Activated control "${controlId}".`,
        };
      }

      case 'inspect_screen': {
        const snapshot = readVisibleWorkspaceSnapshot();
        return {
          ok: true,
          action,
          resolvedTarget: this.runtime.getCurrentPage(),
          message: `Observed ${snapshot.items.length} visible interactive items on "${snapshot.pageTitle}".`,
          snapshot,
        };
      }

      case 'click_element': {
        const textQuery = rawArgs.text ?? rawArgs.query ?? rawArgs.target;
        const result = findAndClickElement({
          elementId: rawArgs.elementId,
          text: textQuery,
          index: rawArgs.index,
        });

        if (result.blocked || isUnsafeNavigationLink(result.element)) {
          return {
            ok: false,
            action,
            message: result.reason || 'Requested element is protected by safety policy.',
            errorCode: 'FORBIDDEN_TARGET',
          };
        }

        if (!result.ok) {
          if (this.runtime.getCurrentPage() === 'cinema' && textQuery && textQuery.trim()) {
            dispatchCinemaCommand({ command: 'open_movie', query: textQuery.trim() });
            const screenPreview = await captureSettledScreenPreview();
            return {
              ok: true,
              action,
              resolvedTarget: textQuery.trim(),
              message: `Dispatched Cinema open_movie for "${textQuery.trim()}".`,
              screenPreview,
            };
          }
          return {
            ok: false,
            action,
            message: result.reason || 'Matching element was not found on screen.',
            errorCode: 'ELEMENT_NOT_FOUND',
          };
        }

        if (
          this.runtime.getCurrentPage() === 'cinema' &&
          result.element?.getAttribute('data-nl-card') === 'movie'
        ) {
          const cardTitle =
            result.element.getAttribute('data-nl-title') || result.matchedLabel || textQuery;
          if (cardTitle && cardTitle.trim()) {
            dispatchCinemaCommand({ command: 'open_movie', query: cardTitle.trim() });
          }
        }

        if (result.likelyPlayback) {
          this.runtime.onAgentInitiatedPlayback?.();
        }

        const screenPreview = await captureSettledScreenPreview();
        return {
          ok: true,
          action,
          resolvedTarget: result.matchedId || result.matchedLabel || 'element',
          message: result.matchedLabel
            ? `Clicked "${result.matchedLabel}".`
            : 'Clicked target element.',
          screenPreview,
        };
      }

      case 'cinema_play': {
        const command = resolveCinemaCommand(rawArgs.target);
        const query = (rawArgs.query ?? rawArgs.text ?? '').trim() || undefined;
        const serverNumber =
          typeof rawArgs.serverNumber === 'number' && Number.isFinite(rawArgs.serverNumber)
            ? Math.max(1, Math.round(rawArgs.serverNumber))
            : command === 'play_movie'
              ? 7
              : undefined;

        if (command !== 'close_detail' && this.runtime.getCurrentPage() !== 'cinema') {
          this.ensureCallFloatsBeforeLeavingCallPage('cinema');
          this.runtime.navigateTo('cinema', 'movies');
          if (typeof window !== 'undefined') {
            await new Promise((r) => window.setTimeout(r, 120));
          }
        }

        let clickedCardTitle: string | null = null;
        if ((command === 'open_movie' || command === 'play_movie' || command === 'play_trailer') && query) {
          clickedCardTitle = clickMatchingMovieCardInDom(query);
        }

        dispatchCinemaCommand({
          command,
          ...(query ? { query } : {}),
          ...(serverNumber !== undefined ? { serverNumber } : {}),
        });

        // Stay on call for trailers, detail modals, and navigation; only auto-end for full movie playback
        if (command === 'play_movie') {
          this.runtime.onAgentInitiatedPlayback?.();
        }

        const screenPreview = await captureSettledScreenPreview();
        return {
          ok: true,
          action,
          resolvedTarget: clickedCardTitle || query || command,
          message:
            command === 'play_movie'
              ? `Started Cinema playback${query ? ` for "${query}"` : ''} on Server #${serverNumber ?? 7}.`
              : command === 'play_trailer'
                ? `Opened Official Trailer${query ? ` for "${query}"` : ''}.`
                : command === 'select_server'
                  ? `Switched Cinema server to #${serverNumber ?? 7}.`
                  : command === 'close_detail'
                    ? 'Closed Cinema detail modal.'
                    : `Opened Cinema title${query ? ` "${query}"` : ''}.`,
          screenPreview,
        };
      }

      case 'fill_input': {
        const value =
          typeof rawArgs.text === 'string'
            ? rawArgs.text
            : typeof rawArgs.query === 'string'
              ? rawArgs.query
              : '';

        const found = findInputElementForAgent({
          elementId: rawArgs.elementId,
          target: rawArgs.target,
        });

        if (found.blocked) {
          return {
            ok: false,
            action,
            message: found.reason || 'Input is protected by safety policy.',
            errorCode: 'FORBIDDEN_TARGET',
          };
        }

        const inputEl = found.el ?? (await waitAndFindInputTarget(rawArgs.target, 500));
        if (!inputEl) {
          return {
            ok: false,
            action,
            message: found.reason || 'No visible editable input found on screen.',
            errorCode: 'INPUT_NOT_FOUND',
          };
        }

        if (
          inputEl instanceof HTMLInputElement &&
          (inputEl.type.toLowerCase() === 'password' || inputEl.type.toLowerCase() === 'hidden')
        ) {
          return {
            ok: false,
            action,
            message: 'Password and hidden inputs cannot be edited by the voice agent.',
            errorCode: 'FORBIDDEN_TARGET',
          };
        }

        setReactControlledInputValue(inputEl, value, rawArgs.submit === true);
        return {
          ok: true,
          action,
          resolvedTarget:
            rawArgs.elementId ||
            rawArgs.target ||
            inputEl.getAttribute('data-nl-input') ||
            inputEl.getAttribute('data-nl-agent-idx') ||
            'input',
          message: `Filled input with "${value}".`,
        };
      }

      case 'get_page_capabilities': {
        const rawTarget = (rawArgs.target || '').trim();
        const normalizedTarget = rawTarget.toLowerCase().replace(/[\s-]+/g, '_');
        const resolvedEntry = rawTarget ? resolveCanonicalPageTarget(rawTarget) : null;
        const lookupKey =
          SPECIAL_COMMAND_TARGETS.has(normalizedTarget)
            ? normalizedTarget
            : resolvedEntry?.canonicalId || resolvedEntry?.page || rawTarget || this.runtime.getCurrentPage();
        const manifest =
          getPageCapabilities(lookupKey) ??
          (resolvedEntry ? getPageCapabilities(resolvedEntry.page) : null);

        if (!manifest) {
          return {
            ok: false,
            action,
            resolvedTarget: lookupKey,
            message: `No capability manifest registered for "${lookupKey}".`,
            errorCode: 'CAPABILITY_NOT_FOUND',
          };
        }

        return {
          ok: true,
          action,
          resolvedTarget: manifest.page,
          currentPage: this.runtime.getCurrentPage(),
          pageCapabilities: manifest,
          message: `Loaded capabilities for "${manifest.page}".`,
          ...(manifest.page === 'earth' ? { inPageMediaKinds: EARTH_IN_PAGE_MEDIA_KINDS } : {}),
        };
      }

      case 'read_state': {
        const rawTarget = (rawArgs.target || '').trim();
        const normalizedTarget = rawTarget.toLowerCase().replace(/[\s-]+/g, '_');
        const resolvedEntry = rawTarget ? resolveCanonicalPageTarget(rawTarget) : null;
        const lookupKey =
          SPECIAL_COMMAND_TARGETS.has(normalizedTarget)
            ? normalizedTarget
            : resolvedEntry?.canonicalId || resolvedEntry?.page || rawTarget || this.runtime.getCurrentPage();
        const scope =
          (rawArgs.params && typeof rawArgs.params.scope === 'string'
            ? rawArgs.params.scope
            : undefined) ||
          (typeof rawArgs.query === 'string' && rawArgs.query.trim() ? rawArgs.query.trim() : undefined);

        const stateRes = await readPageState(lookupKey, scope);
        if (!stateRes.ok) {
          return {
            ok: false,
            action,
            resolvedTarget: lookupKey,
            message: stateRes.message,
            errorCode: stateRes.errorCode ?? 'CAPABILITY_NOT_FOUND',
          };
        }

        return {
          ok: true,
          action,
          resolvedTarget: lookupKey,
          currentPage: this.runtime.getCurrentPage(),
          state: stateRes.state,
          message: stateRes.message,
        };
      }

      case 'page_command':
      case 'execute_command': {
        const rawTarget = (rawArgs.target || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
        const command = (rawArgs.command || '').trim();
        if (!command) {
          return {
            ok: false,
            action,
            message: `Missing command name for ${action}.`,
            errorCode: 'INVALID_ACTION',
          };
        }

        const isSpecialTarget = SPECIAL_COMMAND_TARGETS.has(rawTarget);
        const entry = isSpecialTarget
          ? null
          : resolveCanonicalPageTarget(rawArgs.target || this.runtime.getCurrentPage());

        if (!isSpecialTarget && !entry) {
          return {
            ok: false,
            action,
            message: `Unsupported or forbidden command target "${rawArgs.target || ''}".`,
            errorCode: 'FORBIDDEN_TARGET',
          };
        }

        const params = parseCommandParams(rawArgs);
        let commandPageKey = isSpecialTarget ? rawTarget : entry!.canonicalId;
        if (entry?.page === 'cinema') commandPageKey = 'cinema';
        if (entry?.page === 'liquidGlass') commandPageKey = 'liquid_glass';

        if (entry && entry.page !== 'welcome' && entry.page !== 'profile') {
          const liquidMode =
            entry.page === 'liquidGlass'
              ? ((rawArgs.tab ? resolveTabForPage('liquidGlass', rawArgs.tab) : null) ||
                  entry.liquidGlassMode ||
                  'orbs')
              : undefined;

          if (
            this.runtime.isPageHiddenByAdmin?.(
              entry.page,
              liquidMode ? { liquidGlassMode: liquidMode } : undefined,
            )
          ) {
            return {
              ok: false,
              action,
              message: `Page "${entry.canonicalId}" is currently unavailable.`,
              errorCode: 'FORBIDDEN_TARGET',
            };
          }

          if (this.runtime.getCurrentPage() !== entry.page) {
            this.ensureCallFloatsBeforeLeavingCallPage(entry.page);
            this.runtime.closeGlobalSearch();
            if (entry.page === 'cinema') {
              const cinemaTab = rawTarget === 'series' ? 'series' : entry.cinemaTab || 'movies';
              this.runtime.navigateTo('cinema', cinemaTab);
            } else if (entry.page === 'liquidGlass') {
              this.runtime.openLiquidGlass(
                (liquidMode || 'orbs') as 'orbs' | 'books' | 'audiobooks' | 'sun' | 'video',
              );
            } else if (entry.page === 'art') {
              this.runtime.openArt(entry.artTab || 'photos');
            } else {
              this.runtime.navigateTo(entry.page);
            }
          }
        } else if (entry?.page === 'profile' && this.runtime.getCurrentPage() !== 'home') {
          this.ensureCallFloatsBeforeLeavingCallPage('profile');
          this.runtime.openProfile();
        } else if (entry?.page === 'welcome') {
          this.ensureCallFloatsBeforeLeavingCallPage('welcome');
          this.runtime.returnToWelcome();
        }

        const ack = await executePageCommand(commandPageKey, command, params, {
          signal,
          ...(this.runtime.pageCommandAckTimeoutMs
            ? { ackTimeoutMs: this.runtime.pageCommandAckTimeoutMs }
            : {}),
        });

        if (
          ack.ok &&
          ((commandPageKey === 'cinema' && (command === 'play_movie' || command === 'play')) ||
            (commandPageKey === 'global_audio' && command === 'toggle_play'))
        ) {
          this.runtime.onAgentInitiatedPlayback?.();
        }

        const screenPreview = await captureSettledScreenPreview();
        return {
          ok: ack.ok,
          action,
          resolvedTarget: commandPageKey,
          message: ack.message,
          ...(ack.data ? { data: ack.data } : {}),
          ...(ack.errorCode ? { errorCode: ack.errorCode } : {}),
          screenPreview,
        };
      }

      case 'run_macro': {
        const macroId = rawArgs.macro || rawArgs.target || '';
        return runAgentMacro(
          macroId,
          {
            query: rawArgs.query,
            target: rawArgs.target,
            command: rawArgs.command,
            params: rawArgs.params,
            payload: rawArgs.payload,
            surah: rawArgs.surah,
            ayah: rawArgs.ayah,
            reciter: rawArgs.reciter,
            aspectRatio: rawArgs.aspectRatio,
            autoSubmit: rawArgs.autoSubmit,
          },
          (step) => this.dispatch(step, signal),
        );
      }

      default:
        return {
          ok: false,
          action,
          message: 'Unsupported action.',
          errorCode: 'INVALID_ACTION',
        };
    }
  }
}
