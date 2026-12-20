/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bounded O(|tag|) 3-mode streaming parser (`TEXT` | `THINK` | `ACTION`) for Elohim Concierge.
 * Separates visible Darija/Arabic text, drops `<think>...</think>`, tracks triple-backtick
 * code fences, parses `<nl_action>{...}</nl_action>` payloads into typed `ControlNlSiteArgs`,
 * and silently discards truncated control tags on flush.
 */

import type { ControlNlSiteArgs, NlAgentActionType } from '../agentControl/types';

type ParserMode = 'TEXT' | 'THINK' | 'ACTION';

export type StreamTagEvent =
  | { type: 'text'; text: string }
  | { type: 'action_start' }
  | { type: 'action_complete'; args: ControlNlSiteArgs };

const THINK_OPEN = '<think>';
const THINK_CLOSE = '</think>';
const ACTION_OPEN = '<nl_action>';
const ACTION_CLOSE = '</nl_action>';
const CODE_FENCE = '```';

const ALLOWED_ACTIONS: ReadonlySet<string> = new Set<NlAgentActionType>([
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

export function findPotentialIndex(text: string, target: string): number {
  const fullIdx = text.indexOf(target);
  if (fullIdx !== -1) return fullIdx;

  const maxSuffix = Math.min(text.length, target.length - 1);
  for (let len = maxSuffix; len >= 1; len--) {
    if (text.endsWith(target.slice(0, len))) {
      return text.length - len;
    }
  }
  return -1;
}

function stripOptionalFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function parseActionPayload(rawJson: string): ControlNlSiteArgs | null {
  const cleaned = stripOptionalFences(rawJson);
  if (!cleaned) return null;

  try {
    const parsed: unknown = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const candidate = parsed as Record<string, unknown>;
    if (typeof candidate.action !== 'string' || !ALLOWED_ACTIONS.has(candidate.action)) {
      return null;
    }
    return candidate as unknown as ControlNlSiteArgs;
  } catch {
    return null;
  }
}

export class ElohimStreamParser {
  private mode: ParserMode = 'TEXT';
  private inCodeFence = false;
  private buffer = '';
  private actionBuffer = '';

  public reset(): void {
    this.mode = 'TEXT';
    this.inCodeFence = false;
    this.buffer = '';
    this.actionBuffer = '';
  }

  public feed(chunk: string): StreamTagEvent[] {
    const events: StreamTagEvent[] = [];
    if (!chunk) return events;
    this.buffer += chunk;

    while (this.buffer.length > 0) {
      if (this.mode === 'THINK') {
        const idx = findPotentialIndex(this.buffer, THINK_CLOSE);
        if (idx === -1) {
          this.buffer = '';
          break;
        }
        if (this.buffer.startsWith(THINK_CLOSE, idx)) {
          this.buffer = this.buffer.slice(idx + THINK_CLOSE.length);
          this.mode = 'TEXT';
          continue;
        }
        this.buffer = this.buffer.slice(idx);
        break;
      }

      if (this.mode === 'ACTION') {
        const idx = findPotentialIndex(this.buffer, ACTION_CLOSE);
        if (idx === -1) {
          this.actionBuffer += this.buffer;
          this.buffer = '';
          break;
        }
        if (this.buffer.startsWith(ACTION_CLOSE, idx)) {
          this.actionBuffer += this.buffer.slice(0, idx);
          this.buffer = this.buffer.slice(idx + ACTION_CLOSE.length);
          const parsed = parseActionPayload(this.actionBuffer);
          this.actionBuffer = '';
          this.mode = 'TEXT';
          if (parsed) {
            events.push({ type: 'action_complete', args: parsed });
          }
          continue;
        }
        this.actionBuffer += this.buffer.slice(0, idx);
        this.buffer = this.buffer.slice(idx);
        break;
      }

      const fenceIdx = findPotentialIndex(this.buffer, CODE_FENCE);
      const thinkIdx = this.inCodeFence ? -1 : findPotentialIndex(this.buffer, THINK_OPEN);
      const actionIdx = this.inCodeFence ? -1 : findPotentialIndex(this.buffer, ACTION_OPEN);

      let earliest = -1;
      let kind: 'fence' | 'think' | 'action' | null = null;

      if (fenceIdx !== -1 && (earliest === -1 || fenceIdx < earliest)) {
        earliest = fenceIdx;
        kind = 'fence';
      }
      if (thinkIdx !== -1 && (earliest === -1 || thinkIdx < earliest)) {
        earliest = thinkIdx;
        kind = 'think';
      }
      if (actionIdx !== -1 && (earliest === -1 || actionIdx < earliest)) {
        earliest = actionIdx;
        kind = 'action';
      }

      if (earliest === -1 || kind === null) {
        events.push({ type: 'text', text: this.buffer });
        this.buffer = '';
        break;
      }

      if (earliest > 0) {
        events.push({ type: 'text', text: this.buffer.slice(0, earliest) });
        this.buffer = this.buffer.slice(earliest);
      }

      if (kind === 'fence') {
        if (this.buffer.startsWith(CODE_FENCE)) {
          this.inCodeFence = !this.inCodeFence;
          events.push({ type: 'text', text: CODE_FENCE });
          this.buffer = this.buffer.slice(CODE_FENCE.length);
          continue;
        }
        break;
      }

      if (kind === 'think') {
        if (this.buffer.startsWith(THINK_OPEN)) {
          this.buffer = this.buffer.slice(THINK_OPEN.length);
          this.mode = 'THINK';
          continue;
        }
        break;
      }

      if (this.buffer.startsWith(ACTION_OPEN)) {
        this.buffer = this.buffer.slice(ACTION_OPEN.length);
        this.actionBuffer = '';
        this.mode = 'ACTION';
        events.push({ type: 'action_start' });
        continue;
      }
      break;
    }

    return events;
  }

  public flush(): StreamTagEvent[] {
    const events: StreamTagEvent[] = [];
    if (this.mode === 'TEXT' && this.buffer.length > 0) {
      const trimmedStart = this.buffer.trimStart();
      const isTruncatedAction =
        !this.inCodeFence &&
        ((trimmedStart.length >= 4 && ACTION_OPEN.startsWith(trimmedStart)) ||
          trimmedStart.startsWith('<nl_action') ||
          THINK_OPEN.startsWith(trimmedStart) ||
          trimmedStart.startsWith('<think'));

      if (!isTruncatedAction) {
        events.push({ type: 'text', text: this.buffer });
      }
    }
    this.reset();
    return events;
  }
}
