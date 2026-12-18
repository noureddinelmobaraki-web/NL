/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 100% Browser-Local Chat History Persistence (IndexedDB + localStorage fallback).
 * Zero server storage: never uploads conversations, messages, or images to R2/KV/Supabase.
 */

import {
  normalizeChatModelId,
  type ChatConversation,
  type ChatModelId,
  type ChatThinkingMode,
  type UnifiedChatModelId,
} from './chatTypes';

const DB_NAME = 'nl_chat_studio_db';
const DB_VERSION = 1;
const STORE_CONVERSATIONS = 'conversations';
const LS_FALLBACK_KEY = 'nl_chat_conversations_v1';
const LS_ACTIVE_ID_KEY = 'nl_chat_active_id_v1';
const LS_DEFAULT_MODEL_KEY = 'nl_chat_default_model_v1';
const LS_THINKING_MODE_KEY = 'nl_chat_thinking_mode_v1';

export type ChatDateGroupKey = 'today' | 'yesterday' | 'week' | 'older';

export interface ChatConversationGroup {
  key: ChatDateGroupKey;
  labelAr: string;
  items: ChatConversation[];
}

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openChatDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IDB_UNAVAILABLE'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
        const store = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IDB_OPEN_FAILED'));
  });
}

function sanitizeConversation(raw: ChatConversation): ChatConversation {
  return {
    ...raw,
    modelId: normalizeChatModelId(raw.modelId),
    messages: raw.messages.map((m) => ({
      ...m,
      isStreaming: false,
    })),
  };
}

function readLocalStorageFallback(): ChatConversation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatConversation[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeConversation).sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function writeLocalStorageFallback(list: ChatConversation[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep lightweight mirror without oversized images if quota is tight
    const lightweight = list.slice(0, 30).map((conv) => ({
      ...conv,
      messages: conv.messages.map((msg) => ({
        ...msg,
        isStreaming: false,
        attachments: msg.attachments?.map((att) =>
          att.kind === 'image' ? { ...att, dataUrl: undefined } : att,
        ),
        generatedImages: undefined,
      })),
    }));
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore storage quota errors silently
  }
}

export interface ChatConversationSummary {
  id: string;
  title: string;
  modelId: UnifiedChatModelId;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
}

function clearLocalStorageFallback(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    /* ignore */
  }
}

export async function loadAllConversations(): Promise<ChatConversation[]> {
  if (!hasIndexedDb()) {
    return readLocalStorageFallback();
  }
  try {
    const db = await openChatDatabase();
    const list = await new Promise<ChatConversation[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
      const store = tx.objectStore(STORE_CONVERSATIONS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as ChatConversation[]) : [];
        resolve(rows.map(sanitizeConversation).sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => reject(req.error || new Error('IDB_READ_FAILED'));
    });
    if (list.length > 0) {
      db.close();
      clearLocalStorageFallback();
      return list;
    }

    const fallback = readLocalStorageFallback();
    if (fallback.length > 0) {
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
          const store = tx.objectStore(STORE_CONVERSATIONS);
          for (const conv of fallback) {
            store.put(conv);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('IDB_MIGRATE_FAILED'));
        });
        clearLocalStorageFallback();
      } catch {
        // Keep fallback intact if migration failed
      }
    }
    db.close();
    return fallback;
  } catch {
    return readLocalStorageFallback();
  }
}

export async function loadConversationSummaries(): Promise<ChatConversationSummary[]> {
  const all = await loadAllConversations();
  return all.map((c) => ({
    id: c.id,
    title: c.title,
    modelId: normalizeChatModelId(c.modelId),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    messageCount: c.messages.length,
  }));
}

export async function loadConversationById(id: string): Promise<ChatConversation | null> {
  if (!id) return null;
  if (!hasIndexedDb()) {
    return readLocalStorageFallback().find((c) => c.id === id) ?? null;
  }
  try {
    const db = await openChatDatabase();
    const row = await new Promise<ChatConversation | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
      const req = tx.objectStore(STORE_CONVERSATIONS).get(id);
      req.onsuccess = () => resolve((req.result as ChatConversation | undefined) ?? null);
      req.onerror = () => reject(req.error || new Error('IDB_GET_FAILED'));
    });
    db.close();
    if (row) return sanitizeConversation(row);
    return readLocalStorageFallback().find((c) => c.id === id) ?? null;
  } catch {
    return readLocalStorageFallback().find((c) => c.id === id) ?? null;
  }
}

export async function saveConversation(conversation: ChatConversation): Promise<void> {
  const clean = sanitizeConversation(conversation);
  if (hasIndexedDb()) {
    try {
      const db = await openChatDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
        const store = tx.objectStore(STORE_CONVERSATIONS);
        store.put(clean);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('IDB_WRITE_FAILED'));
      });
      db.close();
      clearLocalStorageFallback();
      return;
    } catch {
      // Fallback below handles persistence when IndexedDB is unavailable or fails
    }
  }
  const existing = readLocalStorageFallback().filter((c) => c.id !== clean.id);
  writeLocalStorageFallback([clean, ...existing]);
}

export async function deleteConversation(id: string): Promise<void> {
  if (hasIndexedDb()) {
    try {
      const db = await openChatDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
        tx.objectStore(STORE_CONVERSATIONS).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('IDB_DELETE_FAILED'));
      });
      db.close();
      if (typeof window !== 'undefined' && window.localStorage.getItem(LS_FALLBACK_KEY)) {
        const remaining = readLocalStorageFallback().filter((c) => c.id !== id);
        if (remaining.length === 0) clearLocalStorageFallback();
        else writeLocalStorageFallback(remaining);
      }
      return;
    } catch {
      /* Fallback below */
    }
  }
  const remaining = readLocalStorageFallback().filter((c) => c.id !== id);
  writeLocalStorageFallback(remaining);
}

export async function clearAllConversations(): Promise<void> {
  if (hasIndexedDb()) {
    try {
      const db = await openChatDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
        tx.objectStore(STORE_CONVERSATIONS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('IDB_CLEAR_FAILED'));
      });
      db.close();
    } catch {
      /* ignore */
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LS_FALLBACK_KEY);
      window.localStorage.removeItem(LS_ACTIVE_ID_KEY);
    } catch {
      /* ignore */
    }
  }
}

export function loadActiveConversationId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LS_ACTIVE_ID_KEY);
  } catch {
    return null;
  }
}

export function saveActiveConversationId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) window.localStorage.setItem(LS_ACTIVE_ID_KEY, id);
    else window.localStorage.removeItem(LS_ACTIVE_ID_KEY);
  } catch {
    /* ignore */
  }
}

export function loadDefaultChatModel(): UnifiedChatModelId {
  if (typeof window === 'undefined') return 'auto';
  try {
    const val = window.localStorage.getItem(LS_DEFAULT_MODEL_KEY);
    return normalizeChatModelId(val);
  } catch {
    return 'auto';
  }
}

export function saveDefaultChatModel(modelId: ChatModelId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_DEFAULT_MODEL_KEY, modelId);
  } catch {
    /* ignore */
  }
}

export function loadDefaultThinkingMode(): ChatThinkingMode {
  if (typeof window === 'undefined') return 'off';
  try {
    const val = window.localStorage.getItem(LS_THINKING_MODE_KEY);
    if (val === 'off' || val === 'light' || val === 'deep') return val;
    return 'off';
  } catch {
    return 'off';
  }
}

export function saveDefaultThinkingMode(mode: ChatThinkingMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_THINKING_MODE_KEY, mode);
  } catch {
    /* ignore */
  }
}

export function deriveConversationTitle(firstPrompt: string, fallback = 'محادثة جديدة'): string {
  const cleaned = firstPrompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}...` : cleaned;
}

export function groupConversationsByDate(
  conversations: ChatConversation[],
  nowMs = Date.now(),
): ChatConversationGroup[] {
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayCutoff = startOfToday.getTime();
  const yesterdayCutoff = todayCutoff - 24 * 60 * 60 * 1000;
  const weekCutoff = todayCutoff - 7 * 24 * 60 * 60 * 1000;

  const buckets: Record<ChatDateGroupKey, ChatConversation[]> = {
    today: [],
    yesterday: [],
    week: [],
    older: [],
  };

  for (const conv of conversations) {
    const ts = conv.updatedAt || conv.createdAt;
    if (ts >= todayCutoff) buckets.today.push(conv);
    else if (ts >= yesterdayCutoff) buckets.yesterday.push(conv);
    else if (ts >= weekCutoff) buckets.week.push(conv);
    else buckets.older.push(conv);
  }

  const labels: Record<ChatDateGroupKey, string> = {
    today: 'اليوم',
    yesterday: 'أمس',
    week: 'آخر 7 أيام',
    older: 'أقدم',
  };

  return (['today', 'yesterday', 'week', 'older'] as const)
    .filter((k) => buckets[k].length > 0)
    .map((k) => ({
      key: k,
      labelAr: labels[k],
      items: buckets[k],
    }));
}

export function exportConversationToMarkdown(conversation: ChatConversation): string {
  const lines: string[] = [
    `# ${conversation.title || 'NL Chat'}`,
    '',
    `- Model: ${conversation.modelId}`,
    `- Exported: ${new Date().toISOString()}`,
    '',
    '---',
    '',
  ];

  for (const msg of conversation.messages) {
    const heading = msg.role === 'user' ? '## المستخدم' : `## المساعد (${msg.modelUsed || conversation.modelId})`;
    lines.push(heading);
    lines.push('');
    if (msg.reasoning?.trim()) {
      lines.push('<details><summary>تفكير النموذج</summary>');
      lines.push('');
      lines.push(msg.reasoning.trim());
      lines.push('');
      lines.push('</details>');
      lines.push('');
    }
    if (msg.attachments?.length) {
      lines.push(
        `المرفقات: ${msg.attachments.map((a) => `${a.name} (${a.kind})`).join('، ')}`,
      );
      lines.push('');
    }
    if (msg.content.trim()) {
      lines.push(msg.content.trim());
      lines.push('');
    }
    if (msg.generatedImages?.length) {
      for (const img of msg.generatedImages) {
        lines.push(`> صورة مولّدة (${img.width}x${img.height} • Seed: ${img.seed}): ${img.prompt}`);
        lines.push('');
      }
    }
  }

  return lines.join('\n');
}
