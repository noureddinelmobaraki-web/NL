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
]);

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
          return {
            ok: true,
            action,
            resolvedTarget: 'welcome',
            message: 'Navigated to Welcome screen.',
          };
        }

        if (entry.page === 'profile') {
          this.ensureCallFloatsBeforeLeavingCallPage('profile');
          this.runtime.closeGlobalSearch();
          this.runtime.openProfile();
          return {
            ok: true,
            action,
            resolvedTarget: 'profile',
            message: 'Opened user profile.',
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
          return {
            ok: true,
            action,
            resolvedTarget: entry.canonicalId,
            resolvedTab: resolvedSub,
            message: `Opened Liquid Glass (${resolvedSub}).`,
          };
        }

        if (entry.page === 'art') {
          const resolvedSub =
            (rawArgs.tab ? resolveTabForPage('art', rawArgs.tab) : null) ||
            entry.artTab ||
            'photos';
          this.runtime.openArt(resolvedSub as 'photos' | 'drawings' | 'avatars');
          return {
            ok: true,
            action,
            resolvedTarget: 'art',
            resolvedTab: resolvedSub,
            message: `Opened Art Museum (${resolvedSub}).`,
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

        return {
          ok: true,
          action,
          resolvedTarget: entry.canonicalId,
          resolvedTab: cinemaTab,
          message: `Navigated to ${entry.canonicalId}.`,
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

        return {
          ok: true,
          action,
          resolvedTarget: targetPage,
          resolvedTab,
          message: `Switched tab to ${resolvedTab} on ${targetPage}.`,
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
        return {
          ok: true,
          action,
          resolvedTarget: hint || inputEl.getAttribute('data-nl-input') || 'input',
          message: `Updated input with "${text}".`,
        };
      }

      case 'scroll': {
        const dir = rawArgs.direction ?? 'down';
        const res = performAgentScroll(dir, rawArgs.amountPx);
        return {
          ok: res.ok,
          action,
          resolvedTarget: res.targetKind,
          message: `Scrolled ${dir}.`,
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

        (el as HTMLElement).click();
        return {
          ok: true,
          action,
          resolvedTarget: controlId,
          message: `Activated control "${controlId}".`,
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
