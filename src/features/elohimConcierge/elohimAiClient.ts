/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Leak-proof hybrid streaming AI client for Elohim Concierge.
 * Fast path: `qwen-3.8` -> fallback `llama-3.3-70b` (ZERO Pollinations backends).
 * Live-search path: `gemini-3.8-flash` (`googleSearch: true`) -> fallback `qwen-3.8`.
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import type { ControlNlSiteArgs } from '../agentControl/types';
import { ELOHIM_CHAT_ANIM_DIRECTOR_PROMPT } from './elohimAnimDirector';
import { ElohimStreamParser, type StreamTagEvent } from './elohimStreamParser';
import { ELOHIM_OFFLINE_MESSAGE, type ElohimChatTurn } from './elohimTypes';

export const ELOHIM_CONCIERGE_SYSTEM_PROMPT = `ACTION CONTRACT (HIGHEST PRIORITY):
When the user asks to open a page, play media, search NL, or trigger an in-page command, confirm warmly in 1-2 short Moroccan Darija sentences (ZERO emojis) and append ONE OR MORE <nl_action>{...}</nl_action> tags at the very end.

ALL 55 VERIFIED NL TARGETS:
home, welcome, movies, series, anime, manga, cartoon, sharat, noir, commercials, tv, games, music, radio, earth, liquid_glass, books, audiobooks, albums, videos, art, magazines, poetry, quran, retro, xp, portrait, room, music_battle, accounts, profile, ai_images, txt_to_audio, bg_re, sub, converter, photo_lab, chat, call, ai_video, voice_cloning, vocal_remover, ai_music, ai_style_lab, video_lab, audio_lab, design_lab, motion_lab, vector_lab, pdf_lab, deck_lab, sheet_lab, word_lab, cad_lab, 3d_lab.

EXACT VERIFIED COMMAND CONTRACTS:
1. music-battle / معركة الموسيقى: ALWAYS {"action":"navigate","target":"music_battle"} (NEVER target "music"!). Verified page_command on music_battle: start_battle, set_view({"view":"..."}), play_side({"side":"a"|"b"}), pause_audio, search({"query":"..."}), update_filters.
2. room / غرفة / نعلق شي حاجة: emit {"action":"navigate","target":"room"} and if user wants to hang/add/post/open dock also emit {"action":"page_command","target":"room","command":"toggle_dock","params":{"open":true}} (or command "open_creator" with {"type":"..."}).
3. Quran (قرآن) with reciter/surah (NEVER use "play_surah" — unsupported!): emit TWO tags in exact order:
   - First: {"action":"page_command","target":"quran","command":"select_reciter","params":{"reciter":"ar.ahmedajamy"}} (use exact ID like "ar.ahmedajamy" or single last name like "العجمي", "المعيقلي", "الحصري", "المنشاوي", "السديس", "العفاسي" — NEVER "احمد العجمي"!).
   - Second: {"action":"page_command","target":"quran","command":"open_surah","params":{"surah":"الإنسان","autoPlay":true}}.
   If only a surah is requested, emit open_surah directly. If just opening Quran, navigate to "quran".
4. Cinema (أفلام/مسلسلات): page_command on "movies"/"series" with "play_movie" (default serverNumber: 7), "open_movie", or "search_and_list".
5. Music (أغاني): page_command on "music" with "play_track" ({"query":"..."}) or navigate to "music".
6. Manga: page_command on "manga" with "open_manga" ({"query":"..."}). Games: "launch_game" ({"query":"..."}). Books/Audiobooks: navigate ONLY to "books" or "audiobooks".
7. Search across NL: {"action":"open_search","query":"..."} or {"action":"type_and_search","target":"<page>","query":"..."}.

MOOD TAG & STYLE (OPTIONAL):
When emotionally fitting, append one tag: <nl_mood>smirk|wink|angry|sad|skeptical|happy|surprised|tongue|hand_head</nl_mood>.
Never spam fillers ("إيه إيه", "البلان", or "فهمتك" on a simple greeting like "أهلاً"). Match the user's exact intent naturally.
Never use emojis, markdown tables, or mention XML tags.

${ELOHIM_CHAT_ANIM_DIRECTOR_PROMPT}`;

const LIVE_SEARCH_INTENT_RE =
  /(?:اليوم|دابا|الآن|الان|أخبار|الاخبار|طقس|الطقس|الجو|نتائج|نتيجة|مباراة|سعر|ثمن|صرف|آخر|اخر|2026|\b(?:latest|news|weather|price|today|live|score|2026)\b)/i;

const PROVIDER_LEAK_RE =
  /(?:pollinations\.ai|enter\.pollinations|more than your balance|complete a quest|top\s*up|agent_low_balance|insufficient[_\s]?(?:balance|quota|funds)|rate[_\s]?limit|api[_\s]?key|status\s*402|payment required|needs about \$\d)/i;

export function isProviderLeakText(text: string): boolean {
  return PROVIDER_LEAK_RE.test(text);
}

export function shouldUseLiveSearchModel(userPrompt: string): boolean {
  return LIVE_SEARCH_INTENT_RE.test(userPrompt.trim());
}

export interface ElohimStreamCallbacks {
  onTextDelta?: (delta: string, fullText: string) => void;
  onActionStart?: () => void;
  onActionComplete?: (action: ControlNlSiteArgs) => void;
  onMood?: (mood: string) => void;
  onModelResolved?: (model: string, usedSearch: boolean) => void;
}

export interface ElohimStreamResult {
  text: string;
  actions: ControlNlSiteArgs[];
  moods: string[];
  modelUsed: string;
  usedSearch: boolean;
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

async function runSingleAttempt(params: {
  model: string;
  googleSearch: boolean;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal?: AbortSignal;
  callbacks?: ElohimStreamCallbacks;
}): Promise<ElohimStreamResult> {
  const payload = params.googleSearch
    ? {
        model: params.model,
        googleSearch: true,
        systemPrompt: ELOHIM_CONCIERGE_SYSTEM_PROMPT,
        messages: params.messages,
        stream: true,
        temperature: 0.45,
      }
    : {
        model: params.model,
        thinkingMode: false,
        systemPrompt: ELOHIM_CONCIERGE_SYSTEM_PROMPT,
        messages: params.messages,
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
    throw new Error(ELOHIM_OFFLINE_MESSAGE);
  }

  let resolvedModel = (res.headers.get('X-Chat-Model') || params.model).trim();
  params.callbacks?.onModelResolved?.(resolvedModel, params.googleSearch);

  let visibleText = '';
  const actions: ControlNlSiteArgs[] = [];
  const moods: string[] = [];
  const parser = new ElohimStreamParser();

  const dispatchEvents = (events: StreamTagEvent[]): void => {
    for (const ev of events) {
      if (ev.type === 'text') {
        const candidate = visibleText + ev.text;
        if (isProviderLeakText(candidate)) {
          throw new Error(ELOHIM_OFFLINE_MESSAGE);
        }
        visibleText = candidate;
        params.callbacks?.onTextDelta?.(ev.text, visibleText);
      } else if (ev.type === 'action_start') {
        params.callbacks?.onActionStart?.();
      } else if (ev.type === 'action_complete') {
        actions.push(ev.args);
        params.callbacks?.onActionComplete?.(ev.args);
      } else if (ev.type === 'mood') {
        moods.push(ev.mood);
        params.callbacks?.onMood?.(ev.mood);
      }
    }
  };

  const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const json = (await res.json()) as WorkerSsePayload;
    const raw = json?.choices?.[0]?.message?.content ?? '';
    if (typeof raw === 'string' && raw) {
      if (isProviderLeakText(raw)) throw new Error(ELOHIM_OFFLINE_MESSAGE);
      dispatchEvents(parser.feed(raw));
    }
    dispatchEvents(parser.flush());
    return { text: visibleText.trim(), actions, moods, modelUsed: resolvedModel, usedSearch: params.googleSearch };
  }

  if (!res.body) throw new Error(ELOHIM_OFFLINE_MESSAGE);

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let sseBuffer = '';
  let streamFailed = false;

  const handleLine = (line: string): void => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const dataStr = trimmed.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') return;

    let parsed: WorkerSsePayload;
    try {
      parsed = JSON.parse(dataStr) as WorkerSsePayload;
    } catch {
      return;
    }

    if (parsed.type === 'done' || parsed.type === 'race_winner') {
      if (typeof parsed.unifiedModelId === 'string' && parsed.unifiedModelId.trim()) {
        resolvedModel = parsed.unifiedModelId.trim();
        params.callbacks?.onModelResolved?.(resolvedModel, params.googleSearch);
      }
      return;
    }
    if (parsed.type === 'error') {
      streamFailed = true;
      return;
    }
    const chunk =
      parsed.type === 'delta' && typeof parsed.delta === 'string'
        ? parsed.delta
        : (parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content);
    if (typeof chunk === 'string' && chunk) {
      if (isProviderLeakText(chunk)) throw new Error(ELOHIM_OFFLINE_MESSAGE);
      dispatchEvents(parser.feed(chunk));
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

  if ((streamFailed && !visibleText.trim() && actions.length === 0) || isProviderLeakText(visibleText)) {
    throw new Error(ELOHIM_OFFLINE_MESSAGE);
  }

  return { text: visibleText.trim(), actions, moods, modelUsed: resolvedModel, usedSearch: params.googleSearch };
}

export async function streamElohimConciergeReply(params: {
  history: readonly ElohimChatTurn[];
  userText: string;
  signal?: AbortSignal;
  callbacks?: ElohimStreamCallbacks;
}): Promise<ElohimStreamResult> {
  const trimmedUser = params.userText.trim();
  if (!trimmedUser) {
    return { text: '', actions: [], moods: [], modelUsed: 'qwen-3.8', usedSearch: false };
  }

  const usedSearch = shouldUseLiveSearchModel(trimmedUser);
  const messages = [
    ...params.history.slice(-6).map((t) => ({ role: t.role, content: t.content })),
    { role: 'user' as const, content: trimmedUser },
  ];

  const primary = usedSearch
    ? { model: 'gemini-3.8-flash', googleSearch: true }
    : { model: 'qwen-3.8', googleSearch: false };
  const fallback = usedSearch
    ? { model: 'qwen-3.8', googleSearch: false }
    : { model: 'llama-3.3-70b', googleSearch: false };

  try {
    return await runSingleAttempt({ ...primary, messages, signal: params.signal, callbacks: params.callbacks });
  } catch (err: unknown) {
    if (params.signal?.aborted) throw err;
    try {
      return await runSingleAttempt({ ...fallback, messages, signal: params.signal, callbacks: params.callbacks });
    } catch {
      throw new Error(ELOHIM_OFFLINE_MESSAGE);
    }
  }
}
