/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bounded O(|tag|) 4-mode streaming parser (`TEXT` | `THINK` | `ACTION` | `MOOD`) for Elohim.
 * Separates visible Darija/Arabic text, drops `<think>...</think>`, tracks triple-backtick
 * code fences, parses `<nl_action>{...}</nl_action>` and `<nl_mood>...</nl_mood>` across
 * arbitrary chunk boundaries, and discards truncated tags on flush.
 */

import type { ControlNlSiteArgs, NlAgentActionType } from '../agentControl/types';

type ParserMode = 'TEXT' | 'THINK' | 'ACTION' | 'MOOD';

export type StreamTagEvent =
  | { type: 'text'; text: string }
  | { type: 'action_start' }
  | { type: 'action_complete'; args: ControlNlSiteArgs }
  | { type: 'mood'; mood: string };

const THINK_OPEN = '<think>';
const THINK_CLOSE = '</think>';
const ACTION_OPEN = '<nl_action>';
const ACTION_CLOSE = '</nl_action>';
const MOOD_OPEN = '<nl_mood>';
const MOOD_CLOSE = '</nl_mood>';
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
  'present_media',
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
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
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
  private tagBuffer = '';

  public reset(): void {
    this.mode = 'TEXT';
    this.inCodeFence = false;
    this.buffer = '';
    this.tagBuffer = '';
  }

  private consumeClosedBlock(closeTag: string, onComplete: (payload: string) => void): boolean {
    const idx = findPotentialIndex(this.buffer, closeTag);
    if (idx === -1) {
      this.tagBuffer += this.buffer;
      this.buffer = '';
      return false;
    }
    if (this.buffer.startsWith(closeTag, idx)) {
      this.tagBuffer += this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + closeTag.length);
      const payload = this.tagBuffer;
      this.tagBuffer = '';
      this.mode = 'TEXT';
      onComplete(payload);
      return true;
    }
    this.tagBuffer += this.buffer.slice(0, idx);
    this.buffer = this.buffer.slice(idx);
    return false;
  }

  public feed(chunk: string): StreamTagEvent[] {
    const events: StreamTagEvent[] = [];
    if (!chunk) return events;
    this.buffer += chunk;

    while (this.buffer.length > 0) {
      if (this.mode === 'THINK') {
        if (!this.consumeClosedBlock(THINK_CLOSE, () => {})) break;
        continue;
      }
      if (this.mode === 'ACTION') {
        const cont = this.consumeClosedBlock(ACTION_CLOSE, (raw) => {
          const parsed = parseActionPayload(raw);
          if (parsed) events.push({ type: 'action_complete', args: parsed });
        });
        if (!cont) break;
        continue;
      }
      if (this.mode === 'MOOD') {
        const cont = this.consumeClosedBlock(MOOD_CLOSE, (raw) => {
          const mood = raw.trim();
          if (mood) events.push({ type: 'mood', mood });
        });
        if (!cont) break;
        continue;
      }

      const candidates: Array<{ idx: number; kind: 'fence' | 'think' | 'action' | 'mood' }> = [
        { idx: findPotentialIndex(this.buffer, CODE_FENCE), kind: 'fence' },
      ];
      if (!this.inCodeFence) {
        candidates.push(
          { idx: findPotentialIndex(this.buffer, THINK_OPEN), kind: 'think' },
          { idx: findPotentialIndex(this.buffer, ACTION_OPEN), kind: 'action' },
          { idx: findPotentialIndex(this.buffer, MOOD_OPEN), kind: 'mood' },
        );
      }

      let best: { idx: number; kind: 'fence' | 'think' | 'action' | 'mood' } | null = null;
      for (const c of candidates) {
        if (c.idx !== -1 && (best === null || c.idx < best.idx)) best = c;
      }

      if (!best) {
        events.push({ type: 'text', text: this.buffer });
        this.buffer = '';
        break;
      }

      if (best.idx > 0) {
        events.push({ type: 'text', text: this.buffer.slice(0, best.idx) });
        this.buffer = this.buffer.slice(best.idx);
      }

      if (best.kind === 'fence' && this.buffer.startsWith(CODE_FENCE)) {
        this.inCodeFence = !this.inCodeFence;
        events.push({ type: 'text', text: CODE_FENCE });
        this.buffer = this.buffer.slice(CODE_FENCE.length);
        continue;
      }
      if (best.kind === 'think' && this.buffer.startsWith(THINK_OPEN)) {
        this.buffer = this.buffer.slice(THINK_OPEN.length);
        this.tagBuffer = '';
        this.mode = 'THINK';
        continue;
      }
      if (best.kind === 'action' && this.buffer.startsWith(ACTION_OPEN)) {
        this.buffer = this.buffer.slice(ACTION_OPEN.length);
        this.tagBuffer = '';
        this.mode = 'ACTION';
        events.push({ type: 'action_start' });
        continue;
      }
      if (best.kind === 'mood' && this.buffer.startsWith(MOOD_OPEN)) {
        this.buffer = this.buffer.slice(MOOD_OPEN.length);
        this.tagBuffer = '';
        this.mode = 'MOOD';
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
      const isTruncatedTag =
        !this.inCodeFence &&
        ((trimmedStart.length >= 4 &&
          (ACTION_OPEN.startsWith(trimmedStart) || MOOD_OPEN.startsWith(trimmedStart))) ||
          trimmedStart.startsWith('<nl_action') ||
          trimmedStart.startsWith('<nl_mood') ||
          THINK_OPEN.startsWith(trimmedStart) ||
          trimmedStart.startsWith('<think'));

      if (!isTruncatedTag) {
        events.push({ type: 'text', text: this.buffer });
      }
    }
    this.reset();
    return events;
  }
}
