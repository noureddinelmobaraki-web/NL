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
  readCompactScreenPreview,
  readVisibleWorkspaceSnapshot,
} from './domObserver';
import {
  AGENT_SWITCH_TAB_EVENT,
  type AgentExecutionResult,
  type AgentRuntimeContext,
  type ControlNlSiteArgs,
  type DispatchAgentEventDetail,
} from './types';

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
]);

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

  public async dispatch(rawArgs: ControlNlSiteArgs): Promise<AgentExecutionResult> {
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
      isForbiddenTarget(rawArgs.macro)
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
          };
        }

        this.ensureCallFloatsBeforeLeavingCallPage(entry.page);
        this.runtime.closeGlobalSearch();

        if (entry.page === 'liquidGlass') {
          const resolvedSub =
            (rawArgs.tab ? resolveTabForPage('liquidGlass', rawArgs.tab) : null) ||
            entry.liquidGlassMode ||
            'orbs';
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
          };
        }

        const cinemaTab =
          entry.page === 'cinema'
            ? ((rawArgs.tab ? resolveTabForPage('cinema', rawArgs.tab) : null) ||
                entry.cinemaTab ||
                'movies')
            : undefined;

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

        // If cinema search input is still collapsed (width 0), reveal it first
        if (hint === 'cinema-search') {
          const cinemaSearchInput = findVisibleElement<HTMLInputElement>(
            'input[data-nl-input="cinema-search"]',
          );
          if (!cinemaSearchInput || cinemaSearchInput.getBoundingClientRect().width < 12) {
            const toggleBtn = findVisibleElement<HTMLButtonElement>(
              '[data-nl-action="cinema.toggle-search"]',
            );
            toggleBtn?.click();
            await new Promise((r) => window.setTimeout(r, 80));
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
        const result = findAndClickElement({
          elementId: rawArgs.elementId,
          text: rawArgs.text ?? rawArgs.query ?? rawArgs.target,
          index: rawArgs.index,
        });

        if (result.blocked) {
          return {
            ok: false,
            action,
            message: result.reason || 'Requested element is protected by safety policy.',
            errorCode: 'FORBIDDEN_TARGET',
          };
        }

        if (!result.ok) {
          return {
            ok: false,
            action,
            message: result.reason || 'Matching element was not found on screen.',
            errorCode: 'ELEMENT_NOT_FOUND',
          };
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

      case 'run_macro': {
        const macroId = rawArgs.macro || rawArgs.target || '';
        return runAgentMacro(
          macroId,
          { query: rawArgs.query, target: rawArgs.target },
          (step) => this.dispatch(step),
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
