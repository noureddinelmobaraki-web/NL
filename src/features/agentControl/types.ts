/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared types for the unified NL Agent Control Engine (`control_nl_site`).
 */

import type { PageId } from '../../context/navigationController';

export type NlAgentActionType =
  | 'navigate'
  | 'switch_tab'
  | 'close_overlay'
  | 'open_search'
  | 'type_and_search'
  | 'scroll'
  | 'click_control'
  | 'minimize_call'
  | 'run_macro';

export type AgentScrollDirection = 'up' | 'down' | 'top' | 'bottom';

export interface ControlNlSiteArgs {
  action: NlAgentActionType;
  target?: string;
  tab?: string;
  query?: string;
  direction?: AgentScrollDirection;
  amountPx?: number;
  submit?: boolean;
  macro?: string;
}

export interface AgentExecutionResult {
  ok: boolean;
  action: NlAgentActionType;
  resolvedTarget?: string;
  resolvedTab?: string;
  message: string;
  errorCode?:
    | 'INVALID_ACTION'
    | 'FORBIDDEN_TARGET'
    | 'UNKNOWN_TARGET'
    | 'INVALID_TAB'
    | 'CONTROL_NOT_FOUND'
    | 'INPUT_NOT_FOUND'
    | 'MACRO_NOT_FOUND'
    | 'EXECUTION_FAILED';
}

export interface AgentRuntimeContext {
  getCurrentPage: () => PageId;
  getIsCallOpen: () => boolean;
  isCallSessionActive: () => boolean;
  minimizeCallToFloating: () => void;
  navigateTo: (page: PageId, cinemaTab?: 'movies' | 'series') => void;
  openLiquidGlass: (mode?: 'orbs' | 'books' | 'audiobooks' | 'sun' | 'video') => void;
  openArt: (tab?: 'photos' | 'drawings' | 'avatars') => void;
  setArtTab: (tab: 'photos' | 'drawings' | 'avatars') => void;
  openProfile: () => void;
  returnToWelcome: () => void;
  openGlobalSearch: (query?: string) => void;
  closeGlobalSearch: () => void;
}

export interface AgentMacroStep {
  action: Exclude<NlAgentActionType, 'run_macro'>;
  target?: string;
  tab?: string;
  query?: string;
  direction?: AgentScrollDirection;
  amountPx?: number;
  submit?: boolean;
  waitForSelector?: string;
  waitMs?: number;
}

export interface AgentMacroDefinition {
  id: string;
  description: string;
  steps: readonly AgentMacroStep[];
}

export interface DispatchAgentEventDetail {
  page: PageId;
  tab: string;
}

export const AGENT_SWITCH_TAB_EVENT = 'nl:agent-switch-tab';
