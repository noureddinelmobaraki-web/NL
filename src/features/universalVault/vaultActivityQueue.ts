/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Batched Site-Wide Activity Archiving Queue (`adminOnly: true`, category `'activity'`).
 * - Groups all events per user + UTC/local day + tab session into ONE daily session record
 *   (`act_<YYYYMMDD>_<sessionId>`) so HF commits stay minimal and zero-rate-limit.
 * - Flushes automatically every 25s, at >= 10 queued events, on `visibilitychange === 'hidden'`,
 *   and on `pagehide` using `keepalive: true` (JSON < 48 KB).
 * - Deduplicates identical actions within 2 seconds.
 */

import type { UniversalVaultTool } from './universalVaultTypes';

export type VaultActivityDomain =
  | 'cinema'
  | 'music_books'
  | 'poetry_art'
  | 'games'
  | 'nav_search'
  | 'studios';

export interface VaultActivityEvent {
  ts: number;
  domain: VaultActivityDomain;
  tool: UniversalVaultTool;
  action: string;
  title: string;
  itemId?: string;
  meta?: Record<string, string | number | boolean | null>;
}

export interface TrackVaultActivityInput {
  domain: VaultActivityDomain;
  tool: UniversalVaultTool;
  action: string;
  title: string;
  itemId?: string;
  meta?: Record<string, string | number | boolean | null>;
  user?: {
    id?: string | null;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null;
}

const SESSION_ID_STORAGE_KEY = 'nl_vault_activity_session_id_v1';
const FLUSH_INTERVAL_MS = 25_000;
const BATCH_FLUSH_THRESHOLD = 10;
const DEDUP_WINDOW_MS = 2_000;
const MAX_BATCH_BYTES = 44_000;

let activeUserOverride: {
  id?: string | null;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
} | null = null;

let queue: VaultActivityEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let lastDedupMap = new Map<string, number>();
let listenersAttached = false;
let inFlightFlushCount = 0;
type RecordVaultItemFn = typeof import('./universalVaultClient').recordUniversalVaultItem;
let cachedRecordFn: RecordVaultItemFn | null = null;
let preloadPromise: Promise<RecordVaultItemFn> | null = null;

function ensureVaultRecordFn(): Promise<RecordVaultItemFn> {
  if (cachedRecordFn) return Promise.resolve(cachedRecordFn);
  if (!preloadPromise) {
    preloadPromise = import('./universalVaultClient').then((mod) => {
      cachedRecordFn = mod.recordUniversalVaultItem;
      return mod.recordUniversalVaultItem;
    });
  }
  return preloadPromise;
}

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9]{6,20}$/.test(existing)) {
      return existing;
    }
    const created = Math.random().toString(36).slice(2, 12);
    sessionStorage.setItem(SESSION_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return 'sess01';
  }
}

function getDateKey(ts = Date.now()): string {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

export function setVaultActivityUser(
  user: {
    id?: string | null;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null,
): void {
  activeUserOverride = user ?? null;
}

export function getVaultActivityUser(): typeof activeUserOverride {
  return activeUserOverride;
}

function clearScheduledFlush(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

function scheduleFlush(): void {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushVaultActivityQueue({ keepalive: false });
  }, FLUSH_INTERVAL_MS);
}

function attachGlobalLifecycleListeners(): void {
  if (listenersAttached || typeof window === 'undefined' || typeof document === 'undefined') return;
  listenersAttached = true;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && queue.length > 0) {
      void flushVaultActivityQueue({ keepalive: true });
    }
  });

  window.addEventListener('pagehide', () => {
    if (queue.length > 0) {
      void flushVaultActivityQueue({ keepalive: true });
    }
  });
}

function buildCompactBatchChunks(events: VaultActivityEvent[]): VaultActivityEvent[][] {
  const chunks: VaultActivityEvent[][] = [];
  let current: VaultActivityEvent[] = [];
  let approxBytes = 128;

  for (const ev of events) {
    const evLen = JSON.stringify(ev).length + 2;
    if (current.length > 0 && approxBytes + evLen > MAX_BATCH_BYTES) {
      chunks.push(current);
      current = [ev];
      approxBytes = 128 + evLen;
    } else {
      current.push(ev);
      approxBytes += evLen;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

export async function flushVaultActivityQueue(
  options: { keepalive?: boolean } = {},
): Promise<number> {
  clearScheduledFlush();
  if (queue.length === 0) return 0;
  if (inFlightFlushCount > 0 && !options.keepalive) return 0;

  const batch = queue.splice(0, queue.length);
  const chunks = buildCompactBatchChunks(batch);
  const dateKey = getDateKey(batch[0]?.ts || Date.now());
  const sessionId = getOrCreateSessionId();
  const recordId = `act_${dateKey}_${sessionId}`;
  const formattedDate = `${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}`;

  const dispatchChunk = (
    recordUniversalVaultItem: RecordVaultItemFn,
    chunk: VaultActivityEvent[],
  ) => {
    const domains = Array.from(new Set(chunk.map((e) => e.domain)));
    const latest = chunk[chunk.length - 1];
    const primaryTool = latest?.tool || 'navigation';

    return recordUniversalVaultItem({
      user: activeUserOverride,
      id: recordId,
      category: 'activity',
      tool: primaryTool,
      adminOnly: true,
      title: `سجل النشاط اليومي · ${formattedDate}`,
      summary: `${chunk.length} حدث · آخر نشاط: ${latest?.title || latest?.action || ''}`.slice(0, 400),
      keepalive: Boolean(options.keepalive),
      fileName: `${recordId}.json`,
      mimeType: 'application/json',
      fileJson: {
        recordId,
        dateKey: formattedDate,
        sessionId,
        domains,
        events: chunk,
        updatedAt: Date.now(),
      },
      payload: {
        recordId,
        dateKey: formattedDate,
        sessionId,
        eventCount: chunk.length,
        domains,
        lastEvent: latest,
      },
    });
  };

  inFlightFlushCount += 1;
  let flushedCount = 0;

  try {
    const recordUniversalVaultItem = cachedRecordFn ?? (await ensureVaultRecordFn());
    if (options.keepalive) {
      // Fire all chunks synchronously before the pagehide/visibilitychange turn ends
      const results = await Promise.all(
        chunks.map((chunk) =>
          dispatchChunk(recordUniversalVaultItem, chunk).then((res) => (res ? chunk.length : 0)),
        ),
      );
      for (const count of results) flushedCount += count;
    } else {
      for (const chunk of chunks) {
        const res = await dispatchChunk(recordUniversalVaultItem, chunk);
        if (res) {
          flushedCount += chunk.length;
        }
      }
    }
  } catch {
    // Silent zero-leakage guard: never disrupt user UI
  } finally {
    inFlightFlushCount = Math.max(0, inFlightFlushCount - 1);
    if (!options.keepalive && queue.length > 0 && inFlightFlushCount === 0) {
      scheduleFlush();
    }
  }

  return flushedCount;
}

export function trackVaultActivity(input: TrackVaultActivityInput): void {
  if (input.user !== undefined) {
    activeUserOverride = input.user ?? null;
  }

  const now = Date.now();
  const cleanTitle = (input.title || '').trim().slice(0, 140);
  const cleanAction = (input.action || '').trim().slice(0, 64);
  if (!cleanTitle && !cleanAction) return;

  const cleanItemId = input.itemId ? String(input.itemId).trim().slice(0, 80) : undefined;
  const dedupKey = `${input.domain}:${input.tool}:${cleanAction}:${cleanItemId || ''}:${cleanTitle}`;
  const prevTs = lastDedupMap.get(dedupKey);
  if (prevTs && now - prevTs < DEDUP_WINDOW_MS) {
    return;
  }
  lastDedupMap.set(dedupKey, now);
  if (lastDedupMap.size > 120) {
    // Keep dedup cache bounded
    const cutoff = now - DEDUP_WINDOW_MS * 2;
    for (const [k, ts] of lastDedupMap.entries()) {
      if (ts < cutoff) lastDedupMap.delete(k);
    }
  }

  attachGlobalLifecycleListeners();
  void ensureVaultRecordFn().catch(() => {});

  const ev: VaultActivityEvent = {
    ts: now,
    domain: input.domain,
    tool: input.tool,
    action: cleanAction,
    title: cleanTitle,
    ...(cleanItemId ? { itemId: cleanItemId } : {}),
    ...(input.meta ? { meta: input.meta } : {}),
  };

  queue.push(ev);
  if (queue.length >= BATCH_FLUSH_THRESHOLD) {
    void flushVaultActivityQueue({ keepalive: false });
  } else {
    scheduleFlush();
  }
}

export function getQueuedActivityCountForTests(): number {
  return queue.length;
}

export function resetVaultActivityQueueForTests(): void {
  clearScheduledFlush();
  queue = [];
  lastDedupMap = new Map();
  activeUserOverride = null;
  inFlightFlushCount = 0;
}
