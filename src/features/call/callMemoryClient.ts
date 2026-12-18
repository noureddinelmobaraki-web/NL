/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Growing Persistent Memory Client for Elohim (`/NL/call`).
 * - Backed by Hugging Face Dataset (`call-memory/elohim-memory.json`) via Worker `/call/memory`.
 * - Zero latency regression on call start: races a 1200ms fetch against `localStorage` cache.
 * - Supports Admin manual add/delete and non-blocking end-of-call enduring-fact distillation.
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';

export type ElohimMemoryCategory = 'preference' | 'fact' | 'project' | 'taste';

export interface ElohimMemoryEntry {
  id: string;
  category: ElohimMemoryCategory;
  text: string;
  createdAt: string;
}

export interface ElohimMemorySnapshot {
  version: number;
  updatedAt: string | null;
  entries: ElohimMemoryEntry[];
}

export const ELOHIM_MEMORY_CACHE_KEY = 'nl_elohim_memory_cache_v1';
export const ELOHIM_MEMORY_PROMPT_MAX_CHARS = 1600;
const ELOHIM_MEMORY_MAX_ENTRIES = 60;
const ELOHIM_MEMORY_ENTRY_MAX_CHARS = 180;
const FAST_LOAD_TIMEOUT_MS = 1200;

const VALID_CATEGORIES = new Set<ElohimMemoryCategory>([
  'preference',
  'fact',
  'project',
  'taste',
]);

function getWorkerHttpOrigin(): string {
  const envBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_AI_WORKER_URL === 'string'
      ? import.meta.env.VITE_AI_WORKER_URL.trim()
      : '';
  return (envBase || WORKER_STUDIO_BASE).replace(/\/+$/, '');
}

function sanitizeCategory(raw: unknown): ElohimMemoryCategory {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw as ElohimMemoryCategory)) {
    return raw as ElohimMemoryCategory;
  }
  return 'fact';
}

function sanitizeEntryText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ELOHIM_MEMORY_ENTRY_MAX_CHARS);
}

function sanitizeEntries(raw: unknown): ElohimMemoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ElohimMemoryEntry[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const text = sanitizeEntryText(rec.text);
    if (!text) continue;
    const id =
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id.trim().slice(0, 64)
        : `mem_${Date.now()}_${out.length}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    out.push({
      id,
      category: sanitizeCategory(rec.category),
      text,
      createdAt:
        typeof rec.createdAt === 'string' && rec.createdAt.trim()
          ? rec.createdAt.trim().slice(0, 40)
          : new Date().toISOString(),
    });
    if (out.length >= ELOHIM_MEMORY_MAX_ENTRIES) break;
  }
  return out;
}

export function readCachedElohimMemory(): ElohimMemorySnapshot {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { version: 1, updatedAt: null, entries: [] };
    }
    const raw = window.localStorage.getItem(ELOHIM_MEMORY_CACHE_KEY);
    if (!raw) return { version: 1, updatedAt: null, entries: [] };
    const parsed = JSON.parse(raw) as Partial<ElohimMemorySnapshot>;
    return {
      version: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
      entries: sanitizeEntries(parsed.entries),
    };
  } catch {
    return { version: 1, updatedAt: null, entries: [] };
  }
}

export function writeCachedElohimMemory(snapshot: ElohimMemorySnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      ELOHIM_MEMORY_CACHE_KEY,
      JSON.stringify({
        version: 1,
        updatedAt: snapshot.updatedAt,
        entries: sanitizeEntries(snapshot.entries).slice(-ELOHIM_MEMORY_MAX_ENTRIES),
      }),
    );
  } catch {
    /* ignore storage quota or private mode */
  }
}

export function formatMemoryForSystemPrompt(entries: ElohimMemoryEntry[]): string {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const lines: string[] = [];
  let totalLen = 0;

  // Favor the most recent entries first, then render chronologically
  const recentFirst = [...entries].slice(-ELOHIM_MEMORY_MAX_ENTRIES);
  for (let i = recentFirst.length - 1; i >= 0; i -= 1) {
    const entry = recentFirst[i];
    const clean = sanitizeEntryText(entry.text);
    if (!clean) continue;
    const line = `- [${sanitizeCategory(entry.category)}] ${clean}`;
    const nextLen = totalLen + line.length + (lines.length > 0 ? 1 : 0);
    if (nextLen > ELOHIM_MEMORY_PROMPT_MAX_CHARS) break;
    lines.unshift(line);
    totalLen = nextLen;
  }

  return lines.join('\n').slice(0, ELOHIM_MEMORY_PROMPT_MAX_CHARS);
}

async function fetchRemoteMemory(options?: {
  fresh?: boolean;
  timeoutMs?: number;
}): Promise<ElohimMemorySnapshot | null> {
  const origin = getWorkerHttpOrigin();
  const qs = options?.fresh ? '?fresh=1' : '';
  const timeoutMs = options?.timeoutMs ?? FAST_LOAD_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${origin}/call/memory${qs}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      entries?: unknown;
      updatedAt?: string | null;
    };
    if (!data || data.ok !== true) return null;
    const snapshot: ElohimMemorySnapshot = {
      version: 1,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
      entries: sanitizeEntries(data.entries),
    };
    writeCachedElohimMemory(snapshot);
    return snapshot;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * Loads Elohim's growing memory snapshot quickly for call startup:
 * reads `localStorage` immediately and races a 1200ms fetch to `GET /call/memory`.
 */
export async function loadElohimMemoryFast(): Promise<string> {
  const cached = readCachedElohimMemory();
  const remote = await fetchRemoteMemory({ fresh: false, timeoutMs: FAST_LOAD_TIMEOUT_MS });
  const chosen = remote ?? cached;
  return formatMemoryForSystemPrompt(chosen.entries);
}

/**
 * Loads full structured memory entries for the Admin UI drawer.
 */
export async function fetchElohimMemoryEntries(fresh = true): Promise<ElohimMemorySnapshot> {
  const cached = readCachedElohimMemory();
  const remote = await fetchRemoteMemory({ fresh, timeoutMs: 4000 });
  return remote ?? cached;
}

async function buildAdminWriteHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  try {
    const { supabase } = await import('../../config/supabase');
    const { data } = await supabase.auth.getSession();
    const accessToken = data?.session?.access_token;
    const email = data?.session?.user?.email;
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    if (email) {
      headers['X-NL-Admin-Email'] = email;
    }
  } catch {
    /* ignore auth session fetch errors */
  }
  return headers;
}

function normalizeForDedup(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export async function appendElohimMemory(entry: {
  category?: ElohimMemoryCategory;
  text: string;
}): Promise<{ ok: boolean; entries: ElohimMemoryEntry[]; error?: string }> {
  const cleanText = sanitizeEntryText(entry.text);
  const category = sanitizeCategory(entry.category);
  if (!cleanText) {
    return { ok: false, entries: readCachedElohimMemory().entries, error: 'empty_text' };
  }

  // Optimistic local cache update
  const cached = readCachedElohimMemory();
  const normNew = normalizeForDedup(cleanText);
  const existsLocally = cached.entries.some((e) => normalizeForDedup(e.text) === normNew);
  const optimisticEntry: ElohimMemoryEntry = {
    id: `mem_${Date.now()}`,
    category,
    text: cleanText,
    createdAt: new Date().toISOString(),
  };
  const optimisticEntries = existsLocally
    ? cached.entries
    : [...cached.entries, optimisticEntry].slice(-ELOHIM_MEMORY_MAX_ENTRIES);

  writeCachedElohimMemory({
    version: 1,
    updatedAt: optimisticEntry.createdAt,
    entries: optimisticEntries,
  });

  try {
    const headers = await buildAdminWriteHeaders();
    const res = await fetch(`${getWorkerHttpOrigin()}/call/memory`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'append',
        entry: { category, text: cleanText },
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      entries?: unknown;
      updatedAt?: string | null;
      error?: string;
    } | null;

    if (res.ok && data?.ok) {
      const serverEntries = sanitizeEntries(data.entries);
      writeCachedElohimMemory({
        version: 1,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
        entries: serverEntries,
      });
      return { ok: true, entries: serverEntries };
    }
    return {
      ok: false,
      entries: optimisticEntries,
      error: data?.error || `http_${res.status}`,
    };
  } catch {
    return { ok: false, entries: optimisticEntries, error: 'network_error' };
  }
}

export async function deleteElohimMemory(
  id: string,
): Promise<{ ok: boolean; entries: ElohimMemoryEntry[]; error?: string }> {
  const cleanId = typeof id === 'string' ? id.trim() : '';
  if (!cleanId) {
    return { ok: false, entries: readCachedElohimMemory().entries, error: 'missing_id' };
  }

  // Optimistic local removal
  const cached = readCachedElohimMemory();
  const optimisticEntries = cached.entries.filter((e) => e.id !== cleanId);
  writeCachedElohimMemory({
    version: 1,
    updatedAt: new Date().toISOString(),
    entries: optimisticEntries,
  });

  try {
    const headers = await buildAdminWriteHeaders();
    const res = await fetch(`${getWorkerHttpOrigin()}/call/memory`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'delete', id: cleanId }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      entries?: unknown;
      updatedAt?: string | null;
      error?: string;
    } | null;

    if (res.ok && data?.ok) {
      const serverEntries = sanitizeEntries(data.entries);
      writeCachedElohimMemory({
        version: 1,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
        entries: serverEntries,
      });
      return { ok: true, entries: serverEntries };
    }
    return {
      ok: false,
      entries: optimisticEntries,
      error: data?.error || `http_${res.status}`,
    };
  } catch {
    return { ok: false, entries: optimisticEntries, error: 'network_error' };
  }
}

const ENDURING_MEMORY_PATTERNS: Array<{
  regex: RegExp;
  category: ElohimMemoryCategory;
}> = [
  {
    regex: /(?:تذك[ّ]?ر\s*(?:بلي|أن|ان)?|عقل\s*(?:عليها|على|بلي)|سج[ّ]?ل\s*(?:عندك|هادشي|بلي)?|خل[ّ]?ي\s*فبالك)\s+(.{8,170})/i,
    category: 'fact',
  },
  {
    regex: /(?:remember\s+(?:that\s+)?|keep\s+in\s+mind\s+(?:that\s+)?|save\s+to\s+memory[:\s]+)(.{8,170})/i,
    category: 'fact',
  },
  {
    regex: /(?:أنا\s+كنبغي|كنبغي\s+دائما|كنفض[ّ]?ل|أحب\s+دائماً|my\s+favorite\s+.+?\s+is|i\s+(?:always\s+)?prefer)\s+(.{6,160})/i,
    category: 'preference',
  },
  {
    regex: /(?:مشروعي|المشروع\s+ديالي|كنخدم\s+على\s+مشروع|working\s+on\s+a\s+project)\s+(.{6,160})/i,
    category: 'project',
  },
];

/**
 * Lightweight, zero-LLM-latency heuristic extractor that scans user speech lines
 * from a completed call (>= 25s) and persists up to 2 explicit enduring memories.
 */
export async function extractEnduringCallMemories(
  transcriptLines: string[],
): Promise<ElohimMemoryEntry[]> {
  if (!Array.isArray(transcriptLines) || transcriptLines.length === 0) return [];

  const candidates: Array<{ category: ElohimMemoryCategory; text: string }> = [];
  const seen = new Set<string>();

  for (const rawLine of transcriptLines) {
    const line = sanitizeEntryText(rawLine);
    if (line.length < 10) continue;

    for (const rule of ENDURING_MEMORY_PATTERNS) {
      const match = line.match(rule.regex);
      if (!match) continue;
      const extracted = sanitizeEntryText(match[0]);
      if (extracted.length < 10) continue;
      const norm = normalizeForDedup(extracted);
      if (seen.has(norm)) continue;
      seen.add(norm);
      candidates.push({ category: rule.category, text: extracted });
      break;
    }

    if (candidates.length >= 2) break;
  }

  const persisted: ElohimMemoryEntry[] = [];
  for (const candidate of candidates) {
    const res = await appendElohimMemory(candidate);
    if (res.entries.length > 0) {
      const latest = res.entries[res.entries.length - 1];
      if (latest) persisted.push(latest);
    }
  }
  return persisted;
}
