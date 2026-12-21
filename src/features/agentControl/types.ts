/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared types for the unified NL Agent Control Engine (`control_nl_site`).
 */

import type { PageId } from '../../context/navigationController';
import type { AgentWorkspaceSnapshot, CompactScreenPreview } from './domObserver';
import type { CompactPageManifest } from './pageCapabilityRegistry';

export type NlAgentActionType =
  | 'navigate'
  | 'switch_tab'
  | 'close_overlay'
  | 'open_search'
  | 'type_and_search'
  | 'scroll'
  | 'click_control'
  | 'minimize_call'
  | 'run_macro'
  | 'inspect_screen'
  | 'click_element'
  | 'fill_input'
  | 'cinema_play'
  | 'page_command'
  | 'get_page_capabilities'
  | 'read_state'
  | 'execute_command'
  | 'present_media';

export type AgentScrollDirection = 'up' | 'down' | 'top' | 'bottom';

export type CinemaAgentCommandType =
  | 'open_movie'
  | 'play_movie'
  | 'play_trailer'
  | 'select_server'
  | 'close_detail';

export interface CinemaAgentCommandDetail {
  command: CinemaAgentCommandType;
  query?: string;
  serverNumber?: number;
}

export const CINEMA_AGENT_COMMAND_EVENT = 'nl:cinema-agent-command';

export interface ControlNlSiteArgs {
  action: NlAgentActionType;
  target?: string;
  tab?: string;
  query?: string;
  serverNumber?: number;
  direction?: AgentScrollDirection;
  amountPx?: number;
  submit?: boolean;
  macro?: string;
  elementId?: string;
  text?: string;
  index?: number;
  command?: string;
  params?: Record<string, unknown>;
  payload?: string;
  surah?: string | number;
  ayah?: number;
  reciter?: string;
  aspectRatio?: string;
  autoSubmit?: boolean;
}

export interface AgentExecutionResult {
  ok: boolean;
  action: NlAgentActionType;
  resolvedTarget?: string;
  resolvedTab?: string;
  currentPage?: PageId;
  inPageMediaKinds?: readonly ('radio_live' | 'country_tv' | 'live_news' | 'webcams')[];
  message: string;
  data?: Record<string, unknown>;
  pageCapabilities?: CompactPageManifest;
  state?: Record<string, unknown>;
  snapshot?: AgentWorkspaceSnapshot;
  screenPreview?: CompactScreenPreview;
  errorCode?:
    | 'INVALID_ACTION'
    | 'FORBIDDEN_TARGET'
    | 'UNKNOWN_TARGET'
    | 'INVALID_TAB'
    | 'CONTROL_NOT_FOUND'
    | 'ELEMENT_NOT_FOUND'
    | 'INPUT_NOT_FOUND'
    | 'MACRO_NOT_FOUND'
    | 'TIMEOUT'
    | 'ABORTED'
    | 'CAPABILITY_NOT_FOUND'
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
  onAgentInitiatedPlayback?: () => void;
  isPageHiddenByAdmin?: (pageId: string, opts?: { liquidGlassMode?: string }) => boolean;
  pageCommandAckTimeoutMs?: number;
}

export interface AgentMacroStep {
  action: Exclude<NlAgentActionType, 'run_macro'>;
  target?: string;
  tab?: string;
  query?: string;
  serverNumber?: number;
  direction?: AgentScrollDirection;
  amountPx?: number;
  submit?: boolean;
  elementId?: string;
  text?: string;
  index?: number;
  command?: string;
  params?: Record<string, unknown>;
  payload?: string;
  surah?: string | number;
  ayah?: number;
  reciter?: string;
  aspectRatio?: string;
  autoSubmit?: boolean;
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
