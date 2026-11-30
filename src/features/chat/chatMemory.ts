/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Persistent User Memory (`الذاكرة الذكية`) for NL Chat Studio:
 * - Stores concise personal facts, preferences, and styles scoped to the user
 * - Supports global enable/disable toggle, add/edit/delete, and 1-click save from messages
 * - Persists locally in localStorage and syncs automatically to Hugging Face Vault when signed in
 */

export type ChatMemoryCategory = 'preference' | 'profile' | 'project' | 'style' | 'general';

export interface ChatMemoryItem {
  id: string;
  text: string;
  category: ChatMemoryCategory;
  updatedAt: number;
}

export interface ChatMemoryState {
  enabled: boolean;
  items: ChatMemoryItem[];
  updatedAt: number;
}

export const MEMORY_CATEGORY_LABELS: readonly { id: ChatMemoryCategory; labelAr: string }[] = [
  { id: 'preference', labelAr: 'تفضيل' },
  { id: 'profile', labelAr: 'شخصي' },
  { id: 'project', labelAr: 'مشروع' },
  { id: 'style', labelAr: 'أسلوب' },
  { id: 'general', labelAr: 'عام' },
] as const;

const LS_MEMORY_KEY = 'nl_chat_memory_v1';
const MAX_MEMORY_ITEMS = 80;
const MAX_MEMORY_TEXT_LEN = 320;

const VALID_CATEGORIES = new Set<ChatMemoryCategory>([
  'preference',
  'profile',
  'project',
  'style',
  'general',
]);

export function createDefaultMemoryState(): ChatMemoryState {
  return {
    enabled: true,
    items: [],
    updatedAt: 0,
  };
}

export function loadMemoryState(): ChatMemoryState {
  if (typeof window === 'undefined') return createDefaultMemoryState();
  try {
    const raw = window.localStorage.getItem(LS_MEMORY_KEY);
    if (!raw) return createDefaultMemoryState();
    const parsed = JSON.parse(raw) as Partial<ChatMemoryState>;
    const items = Array.isArray(parsed.items)
      ? parsed.items
          .filter((item): item is ChatMemoryItem => Boolean(item && typeof item.id === 'string' && typeof item.text === 'string'))
          .map((item) => ({
            id: item.id,
            text: item.text.trim().slice(0, MAX_MEMORY_TEXT_LEN),
            category: VALID_CATEGORIES.has(item.category) ? item.category : 'general',
            updatedAt: Number(item.updatedAt) || Date.now(),
          }))
          .filter((item) => item.text.length > 0)
          .slice(0, MAX_MEMORY_ITEMS)
      : [];
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      items,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return createDefaultMemoryState();
  }
}

export function saveMemoryState(state: ChatMemoryState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LS_MEMORY_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function addMemoryItem(
  state: ChatMemoryState,
  rawText: string,
  category: ChatMemoryCategory = 'general',
): ChatMemoryState {
  const text = rawText.replace(/\s+/g, ' ').trim().slice(0, MAX_MEMORY_TEXT_LEN);
  if (!text) return state;

  // Deduplicate exact normalized text
  const lower = text.toLowerCase();
  const existing = state.items.find((m) => m.text.toLowerCase() === lower);
  const now = Date.now();
  if (existing) {
    const updated: ChatMemoryState = {
      ...state,
      updatedAt: now,
      items: state.items.map((m) =>
        m.id === existing.id ? { ...m, category, updatedAt: now } : m,
      ),
    };
    saveMemoryState(updated);
    return updated;
  }

  const nextItem: ChatMemoryItem = {
    id: `mem_${now}_${Math.random().toString(36).slice(2, 7)}`,
    text,
    category: VALID_CATEGORIES.has(category) ? category : 'general',
    updatedAt: now,
  };
  const next: ChatMemoryState = {
    ...state,
    updatedAt: now,
    items: [nextItem, ...state.items].slice(0, MAX_MEMORY_ITEMS),
  };
  saveMemoryState(next);
  return next;
}

export function updateMemoryItem(
  state: ChatMemoryState,
  id: string,
  patch: { text?: string; category?: ChatMemoryCategory },
): ChatMemoryState {
  const now = Date.now();
  const next: ChatMemoryState = {
    ...state,
    updatedAt: now,
    items: state.items
      .map((item) => {
        if (item.id !== id) return item;
        const nextText =
          patch.text !== undefined
            ? patch.text.replace(/\s+/g, ' ').trim().slice(0, MAX_MEMORY_TEXT_LEN)
            : item.text;
        return {
          ...item,
          text: nextText || item.text,
          category:
            patch.category && VALID_CATEGORIES.has(patch.category)
              ? patch.category
              : item.category,
          updatedAt: now,
        };
      }),
  };
  saveMemoryState(next);
  return next;
}

export function deleteMemoryItem(state: ChatMemoryState, id: string): ChatMemoryState {
  const now = Date.now();
  const next: ChatMemoryState = {
    ...state,
    updatedAt: now,
    items: state.items.filter((m) => m.id !== id),
  };
  saveMemoryState(next);
  return next;
}

export function setMemoryEnabled(state: ChatMemoryState, enabled: boolean): ChatMemoryState {
  const next: ChatMemoryState = {
    ...state,
    enabled,
    updatedAt: Date.now(),
  };
  saveMemoryState(next);
  return next;
}

export function extractConciseMemorySnippet(rawMessageText: string): string {
  const stripped = rawMessageText
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_`>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripped.length <= 220) return stripped;
  return `${stripped.slice(0, 217).trim()}...`;
}

export function formatMemoriesForSystemPrompt(state: ChatMemoryState): string {
  if (!state.enabled || state.items.length === 0) return '';
  const lines = state.items
    .slice(0, 30)
    .map((m) => `- (${m.category}) ${m.text}`);
  return `User Memory (remember these facts and preferences naturally without mentioning this list unless asked):\n${lines.join('\n')}`;
}

export function mergeRemoteMemoryState(
  local: ChatMemoryState,
  remote: ChatMemoryState | null,
): ChatMemoryState {
  if (!remote) return local;
  const byId = new Map<string, ChatMemoryItem>();
  for (const item of remote.items || []) {
    if (item?.id && item.text) byId.set(item.id, item);
  }
  for (const item of local.items || []) {
    if (!item?.id || !item.text) continue;
    const existing = byId.get(item.id);
    if (!existing || (item.updatedAt || 0) >= (existing.updatedAt || 0)) {
      byId.set(item.id, item);
    }
  }
  const enabled =
    (local.updatedAt || 0) >= (remote.updatedAt || 0) ? local.enabled : Boolean(remote.enabled);
  return {
    enabled,
    items: Array.from(byId.values())
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, MAX_MEMORY_ITEMS),
    updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0),
  };
}
