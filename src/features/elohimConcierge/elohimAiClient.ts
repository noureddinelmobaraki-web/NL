/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Hybrid streaming AI client for the Elohim Concierge Sanctum.
 * Fast path: `gpt-oss-120b` (`thinkingMode: false`).
 * Live-info path: auto-routes recency/news/weather/price queries to `gemini-3.8-flash` (`googleSearch: true`).
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import type { ControlNlSiteArgs } from '../agentControl/types';
import { ElohimStreamParser, type StreamTagEvent } from './elohimStreamParser';
import type { ElohimChatTurn } from './elohimTypes';

export const ELOHIM_CONCIERGE_SYSTEM_PROMPT = `ACTION CONTRACT (APPEND AT END ONLY WHEN OPENING/PLAYING/EXPLORING NL):
<nl_action>{"action":"navigate"|"page_command",...}</nl_action>
Verified targets: cinema, music, earth, quran, books, ai_images, ai_video, anime, cartoon, manga, games, call, radio, chat, photo_lab, retro, xp, art, poetry, tv, room.
Verified page_command examples:
- cinema: {"action":"page_command","target":"cinema","command":"play_movie","params":{"query":"<title>","serverNumber":7}} or command "open_movie" / "search_and_list"
- music: {"action":"page_command","target":"music","command":"play_track","params":{"query":"<song>"}}
- manga: {"action":"page_command","target":"manga","command":"open_manga","params":{"query":"<title>"}}
- games: {"action":"page_command","target":"games","command":"launch_game","params":{"query":"<title>"}}
- quran: {"action":"page_command","target":"quran","command":"play_surah","params":{"surah":"<name>"}}
- books: navigate ONLY -> {"action":"navigate","target":"books"}

STYLE:
- Reply in 1 to 2 short, warm Moroccan Darija sentences (ZERO emojis, no markdown tables, never mention XML tags).
- When the user asks to open, watch, listen, generate, or explore something on NL, confirm warmly then append ONE <nl_action> tag.`;

const LIVE_SEARCH_INTENT_RE =
  /(?:اليوم|دابا|الآن|الان|أخبار|الاخبار|طقس|الطقس|الجو|نتائج|نتيجة|مباراة|سعر|ثمن|صرف|آخر|اخر|2026|\b(?:latest|news|weather|price|today|live|score|2026)\b)/i;

export interface ElohimStreamCallbacks {
  onTextDelta?: (delta: string, fullText: string) => void;
  onActionStart?: () => void;
  onActionComplete?: (action: ControlNlSiteArgs) => void;
  onModelResolved?: (model: string, usedSearch: boolean) => void;
}

export interface ElohimStreamResult {
  text: string;
  actions: ControlNlSiteArgs[];
  modelUsed: string;
  usedSearch: boolean;
}

export function shouldUseLiveSearchModel(userPrompt: string): boolean {
  return LIVE_SEARCH_INTENT_RE.test(userPrompt.trim());
}

interface WorkerSsePayload {
  type?: string;
  delta?: string;
  unifiedModelId?: string;
  message?: string;
  choices?: Array<{
    delta?: { content?: string | null };
    message?: { content?: string | null };
  }>;
}

export async function streamElohimConciergeReply(params: {
  history: readonly ElohimChatTurn[];
  userText: string;
  signal?: AbortSignal;
  callbacks?: ElohimStreamCallbacks;
}): Promise<ElohimStreamResult> {
  const trimmedUser = params.userText.trim();
  if (!trimmedUser) {
    return { text: '', actions: [], modelUsed: 'gpt-oss-120b', usedSearch: false };
  }

  const usedSearch = shouldUseLiveSearchModel(trimmedUser);
  const selectedModel = usedSearch ? 'gemini-3.8-flash' : 'gpt-oss-120b';
  const messages = [
    ...params.history.slice(-6).map((t) => ({ role: t.role, content: t.content })),
    { role: 'user' as const, content: trimmedUser },
  ];

  const payload = usedSearch
    ? {
        model: selectedModel,
        googleSearch: true,
        systemPrompt: ELOHIM_CONCIERGE_SYSTEM_PROMPT,
        messages,
        stream: true,
        temperature: 0.45,
      }
    : {
        model: selectedModel,
        thinkingMode: false,
        systemPrompt: ELOHIM_CONCIERGE_SYSTEM_PROMPT,
        messages,
        stream: true,
        temperature: 0.6,
      };

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: params.signal,
  });

  if (!res.ok) {
    throw new Error('تعذّر الاتصال بإلوهيم دابا، جرب مرة أخرى.');
  }

  let resolvedModel = (res.headers.get('X-Chat-Model') || selectedModel).trim();
  params.callbacks?.onModelResolved?.(resolvedModel, usedSearch);

  let visibleText = '';
  const actions: ControlNlSiteArgs[] = [];
  const parser = new ElohimStreamParser();

  const dispatchEvents = (events: StreamTagEvent[]): void => {
    for (const ev of events) {
      if (ev.type === 'text') {
        visibleText += ev.text;
        params.callbacks?.onTextDelta?.(ev.text, visibleText);
      } else if (ev.type === 'action_start') {
        params.callbacks?.onActionStart?.();
      } else if (ev.type === 'action_complete') {
        actions.push(ev.args);
        params.callbacks?.onActionComplete?.(ev.args);
      }
    }
  };

  const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const json = (await res.json()) as WorkerSsePayload;
    const raw = json?.choices?.[0]?.message?.content ?? '';
    if (typeof raw === 'string' && raw) dispatchEvents(parser.feed(raw));
    dispatchEvents(parser.flush());
    return { text: visibleText.trim(), actions, modelUsed: resolvedModel, usedSearch };
  }

  if (!res.body) {
    throw new Error('تعذّر قراءة رد إلوهيم، جرب مرة أخرى.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let sseBuffer = '';
  let streamError: string | null = null;

  const handleLine = (line: string): void => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const dataStr = trimmed.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') return;

    try {
      const parsed = JSON.parse(dataStr) as WorkerSsePayload;
      if (parsed.type === 'done' || parsed.type === 'race_winner') {
        if (typeof parsed.unifiedModelId === 'string' && parsed.unifiedModelId.trim()) {
          resolvedModel = parsed.unifiedModelId.trim();
          params.callbacks?.onModelResolved?.(resolvedModel, usedSearch);
        }
        return;
      }
      if (parsed.type === 'error') {
        streamError = parsed.message || 'تعذّر الاتصال بإلوهيم دابا.';
        return;
      }
      if (parsed.type === 'delta' && typeof parsed.delta === 'string' && parsed.delta) {
        dispatchEvents(parser.feed(parsed.delta));
        return;
      }
      const chunk =
        parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content;
      if (typeof chunk === 'string' && chunk) {
        dispatchEvents(parser.feed(chunk));
      }
    } catch {
      // Ignore malformed partial SSE frames
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const lines = sseBuffer.split(/\r?\n/);
      sseBuffer = lines.pop() ?? '';
      for (const line of lines) handleLine(line);
    }
    if (sseBuffer.trim()) handleLine(sseBuffer);
  } finally {
    reader.releaseLock();
  }

  dispatchEvents(parser.flush());

  if (streamError && !visibleText.trim() && actions.length === 0) {
    throw new Error(streamError);
  }

  return { text: visibleText.trim(), actions, modelUsed: resolvedModel, usedSearch };
}
