/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Declarative Extensible Agent Macro & Skill Registry.
 */

import type {
  AgentExecutionResult,
  AgentMacroDefinition,
  ControlNlSiteArgs,
} from './types';
import { findVisibleElement, waitForCondition } from './inputEngine';

export interface AgentMacroVars {
  query?: string;
  target?: string;
  command?: string;
  params?: Record<string, unknown>;
  payload?: string;
  surah?: string | number;
  ayah?: number;
  reciter?: string;
  aspectRatio?: string;
  autoSubmit?: boolean;
}

function interpolateTemplate(
  raw: string | undefined,
  vars: AgentMacroVars,
): string | undefined {
  if (raw === undefined) return undefined;
  return raw
    .replace(/\{\{\s*query\s*\}\}/g, vars.query ?? '')
    .replace(/\{\{\s*target\s*\}\}/g, vars.target ?? '');
}

function interpolateParamsRecord(
  rawParams: Record<string, unknown> | undefined,
  vars: AgentMacroVars,
): Record<string, unknown> | undefined {
  if (!rawParams) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawParams)) {
    out[k] = typeof v === 'string' ? interpolateTemplate(v, vars) : v;
  }
  return out;
}

const macroRegistry = new Map<string, AgentMacroDefinition>();

export const BUILTIN_AGENT_MACROS: readonly AgentMacroDefinition[] = [
  {
    id: 'open_and_play_movie',
    description:
      'Open Cinema, search for a movie or series, open its detail modal, select Server 7, and start playback.',
    steps: [
      { action: 'navigate', target: 'movies', waitMs: 60 },
      {
        action: 'click_control',
        target: 'cinema.toggle-search',
        waitForSelector: '[data-nl-action="cinema.toggle-search"]',
      },
      {
        action: 'type_and_search',
        target: 'cinema-search',
        query: '{{query}}',
        submit: true,
        waitMs: 140,
        waitForSelector: 'input[data-nl-input="cinema-search"]',
      },
      {
        action: 'cinema_play',
        target: 'play_movie',
        query: '{{query}}',
        serverNumber: 7,
        waitMs: 420,
      },
    ],
  },
  {
    id: 'search_movies',
    description:
      'Open Cinema / Movies, close any open movie modal, reveal the search bar, and show search results without auto-playing.',
    steps: [
      { action: 'navigate', target: 'movies', waitMs: 60 },
      {
        action: 'click_control',
        target: 'cinema.toggle-search',
        waitForSelector: '[data-nl-action="cinema.toggle-search"]',
      },
      {
        action: 'type_and_search',
        target: 'cinema-search',
        query: '{{query}}',
        submit: true,
        waitMs: 140,
        waitForSelector: 'input[data-nl-input="cinema-search"]',
      },
    ],
  },
  {
    id: 'search_anime_and_scroll',
    description: 'Open Anime archive, filter by query, and scroll to results.',
    steps: [
      { action: 'navigate', target: 'anime', waitMs: 60 },
      {
        action: 'type_and_search',
        target: 'anime-search',
        query: '{{query}}',
        submit: true,
        waitForSelector: 'input[data-nl-input="anime-search"], input[placeholder*="أنمي"]',
      },
      { action: 'scroll', direction: 'down', amountPx: 360, waitMs: 80 },
    ],
  },
  {
    id: 'prepare_ai_image_prompt',
    description: 'Open AI Images Studio on create tab and prefill the prompt field.',
    steps: [
      { action: 'navigate', target: 'ai_images', waitMs: 60 },
      { action: 'switch_tab', target: 'ai_images', tab: 'create' },
      {
        action: 'type_and_search',
        target: 'ai-images-prompt',
        query: '{{query}}',
        submit: false,
        waitForSelector: 'textarea[data-nl-input="ai-images-prompt"], #ai-images-prompt-input',
      },
    ],
  },
];

for (const macro of BUILTIN_AGENT_MACROS) {
  macroRegistry.set(macro.id, macro);
}

export const NL_AGENT_MACROS: ReadonlyMap<string, AgentMacroDefinition> = macroRegistry;

export function registerAgentMacro(definition: AgentMacroDefinition): void {
  const key = definition.id.trim().toLowerCase();
  if (!key) return;
  macroRegistry.set(key, { ...definition, id: key });
}

export function listAgentMacros(): AgentMacroDefinition[] {
  return Array.from(macroRegistry.values());
}

export async function runAgentMacro(
  macroId: string,
  vars: AgentMacroVars,
  executeStep: (step: ControlNlSiteArgs) => Promise<AgentExecutionResult>,
): Promise<AgentExecutionResult> {
  const key = macroId.trim().toLowerCase();
  const def = macroRegistry.get(key);
  if (!def) {
    return {
      ok: false,
      action: 'run_macro',
      message: `Unknown macro: ${macroId}`,
      errorCode: 'MACRO_NOT_FOUND',
    };
  }

  const completedSteps: string[] = [];
  for (const rawStep of def.steps) {
    if (rawStep.waitMs && rawStep.waitMs > 0) {
      await new Promise((resolve) => window.setTimeout(resolve, rawStep.waitMs));
    }
    if (rawStep.waitForSelector && typeof document !== 'undefined') {
      await waitForCondition(
        () => findVisibleElement(rawStep.waitForSelector!) !== null,
        1200,
      );
    }

    const interpolatedStepParams = interpolateParamsRecord(rawStep.params, vars);
    const mergedParams =
      vars.params || interpolatedStepParams
        ? {
            ...(vars.params ?? {}),
            ...(interpolatedStepParams ?? {}),
          }
        : undefined;

    const resolvedSurah =
      rawStep.surah !== undefined
        ? typeof rawStep.surah === 'string'
          ? interpolateTemplate(rawStep.surah, vars)
          : rawStep.surah
        : vars.surah;

    const stepArgs: ControlNlSiteArgs = {
      action: rawStep.action,
      target: interpolateTemplate(rawStep.target, vars),
      tab: interpolateTemplate(rawStep.tab, vars),
      query: interpolateTemplate(rawStep.query, vars),
      serverNumber: rawStep.serverNumber,
      direction: rawStep.direction,
      amountPx: rawStep.amountPx,
      submit: rawStep.submit,
      elementId: rawStep.elementId,
      text: interpolateTemplate(rawStep.text, vars),
      index: rawStep.index,
      command: interpolateTemplate(rawStep.command ?? vars.command, vars),
      params: mergedParams,
      payload: interpolateTemplate(rawStep.payload ?? vars.payload, vars),
      surah: resolvedSurah,
      ayah: rawStep.ayah ?? vars.ayah,
      reciter: interpolateTemplate(rawStep.reciter ?? vars.reciter, vars),
      aspectRatio: interpolateTemplate(rawStep.aspectRatio ?? vars.aspectRatio, vars),
      autoSubmit: rawStep.autoSubmit ?? vars.autoSubmit,
    };

    const res = await executeStep(stepArgs);
    completedSteps.push(`${stepArgs.action}:${res.ok ? 'ok' : res.errorCode || 'err'}`);
    if (!res.ok) {
      return {
        ok: false,
        action: 'run_macro',
        resolvedTarget: def.id,
        message: `Macro "${def.id}" stopped at ${stepArgs.action}: ${res.message}`,
        errorCode: res.errorCode ?? 'EXECUTION_FAILED',
      };
    }
  }

  return {
    ok: true,
    action: 'run_macro',
    resolvedTarget: def.id,
    message: `Executed macro "${def.id}" (${completedSteps.length} steps).`,
  };
}
