/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Per-User Organized Cloud Sync on Hugging Face (`cloudflare/worker.js` `/studio/vault/chat`).
 * - Instant local-first UX: IndexedDB/localStorage always respond in 0ms; HF sync runs silently in background
 * - Strict per-user isolation via `X-NL-User-Id` (hashed server-side to safe alphanumeric `userKey`)
 * - Guests (signed out) remain 100% browser-local with zero network calls
 * - Hierarchy on HF dataset:
 *     user_vault/<userKey>/chats/index.json
 *     user_vault/<userKey>/chats/<chatId>.json
 *     user_vault/<userKey>/memory.json
 *     user_vault/<userKey>/skills.json
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import { getOrCreateGuestVaultId } from '../universalVault/universalVaultClient';
import type { ChatMemoryState } from './chatMemory';
import type { PersistedSkillsPayload } from './chatSkills';
import type { ChatConversation, ChatModelId } from './chatTypes';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'offline';

export interface CloudChatIndexEntry {
  id: string;
  title: string;
  model: ChatModelId;
  updatedAt: number;
  messageCount: number;
}

export interface CloudVaultBootstrapResult {
  index: CloudChatIndexEntry[] | null;
  memory: ChatMemoryState | null;
  skills: PersistedSkillsPayload | null;
  cloudAvailable: boolean;
}

interface VaultGetResponse<T> {
  ok?: boolean;
  found?: boolean;
  data?: T | null;
  cloudConfigured?: boolean;
}

const VAULT_ENDPOINT = `${WORKER_STUDIO_BASE}/studio/vault/chat`;
const MAX_INLINE_IMAGE_LEN_FOR_CLOUD = 280_000;

export function buildCloudChatIndex(conversations: ChatConversation[]): CloudChatIndexEntry[] {
  return conversations
    .filter((c) => c && c.id && (c.messages.length > 0 || (c.messageCount ?? 0) > 0))
    .slice(0, 120)
    .map((c) => ({
      id: c.id,
      title: c.title || 'محادثة جديدة',
      model: c.modelId || 'auto',
      updatedAt: c.updatedAt || c.createdAt || Date.now(),
      messageCount: c.cloudStub ? (c.messageCount ?? c.messages.length) : c.messages.length,
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Strips oversized base64 images before uploading to the HF JSON vault so commits remain fast and lean.
 */
export function sanitizeConversationForCloud(conv: ChatConversation): ChatConversation {
  return {
    id: conv.id,
    title: conv.title,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
    modelId: conv.modelId,
    systemPrompt: conv.systemPrompt || '',
    messageCount: conv.messages.length,
    messages: conv.messages.map((m) => ({
      ...m,
      isStreaming: false,
      attachments: m.attachments?.map((att) =>
        att.kind === 'image' && att.dataUrl && att.dataUrl.length > MAX_INLINE_IMAGE_LEN_FOR_CLOUD
          ? { ...att, dataUrl: undefined }
          : att,
      ),
      generatedImages: m.generatedImages?.map((img) =>
        img.dataUrl && img.dataUrl.length > MAX_INLINE_IMAGE_LEN_FOR_CLOUD
          ? { ...img, dataUrl: '' }
          : img,
      ),
    })),
  };
}

function resolveEffectiveChatUserId(userId?: string | null): string {
  const clean = typeof userId === 'string' ? userId.trim() : '';
  return clean || getOrCreateGuestVaultId();
}

function buildVaultHeaders(
  userId?: string | null,
  includeJson = false,
  authorName?: string,
  authorEmail?: string,
): Record<string, string> {
  const effectiveId = resolveEffectiveChatUserId(userId);
  const headers: Record<string, string> = {
    'X-NL-User-Id': effectiveId,
  };
  if (authorName) {
    headers['X-NL-Author-Name'] = encodeURIComponent(authorName);
  }
  if (authorEmail) {
    headers['X-NL-Author-Email'] = authorEmail;
  }
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

async function fetchVaultScope<T>(
  userId: string,
  scope: 'index' | 'chat' | 'memory' | 'skills',
  chatId?: string,
  signal?: AbortSignal,
): Promise<{ ok: boolean; data: T | null }> {
  try {
    const params = new URLSearchParams({ scope });
    if (chatId) params.set('chatId', chatId);
    const res = await fetch(`${VAULT_ENDPOINT}?${params.toString()}`, {
      method: 'GET',
      headers: buildVaultHeaders(userId),
      signal,
    });
    if (!res.ok) return { ok: false, data: null };
    const json = (await res.json()) as VaultGetResponse<T>;
    if (!json?.ok) return { ok: false, data: null };
    return { ok: true, data: json.found ? (json.data ?? null) : null };
  } catch {
    return { ok: false, data: null };
  }
}

export async function pullCloudVaultBootstrap(
  userId?: string | null,
  signal?: AbortSignal,
): Promise<CloudVaultBootstrapResult> {
  const effectiveId = resolveEffectiveChatUserId(userId);
  const [indexRes, memoryRes, skillsRes] = await Promise.all([
    fetchVaultScope<CloudChatIndexEntry[]>(effectiveId, 'index', undefined, signal),
    fetchVaultScope<ChatMemoryState>(effectiveId, 'memory', undefined, signal),
    fetchVaultScope<PersistedSkillsPayload>(effectiveId, 'skills', undefined, signal),
  ]);

  return {
    index: Array.isArray(indexRes.data) ? indexRes.data : null,
    memory: memoryRes.data && typeof memoryRes.data === 'object' ? memoryRes.data : null,
    skills: skillsRes.data && typeof skillsRes.data === 'object' ? skillsRes.data : null,
    cloudAvailable: indexRes.ok || memoryRes.ok || skillsRes.ok,
  };
}

export async function pullCloudChatThread(
  userId: string | null | undefined,
  chatId: string,
  signal?: AbortSignal,
): Promise<ChatConversation | null> {
  const effectiveId = resolveEffectiveChatUserId(userId);
  if (!chatId.trim()) return null;
  const res = await fetchVaultScope<ChatConversation>(effectiveId, 'chat', chatId, signal);
  if (!res.ok || !res.data || !Array.isArray(res.data.messages)) return null;
  return {
    ...res.data,
    cloudStub: false,
    messages: res.data.messages.map((m) => ({
      ...m,
      isStreaming: false,
      generatedImages: m.generatedImages?.filter((img) => Boolean(img.dataUrl)),
    })),
  };
}

export async function pushCloudVaultScope(params: {
  userId?: string | null;
  authorName?: string;
  authorEmail?: string;
  scope: 'index' | 'chat' | 'memory' | 'skills';
  chatId?: string;
  data: unknown;
  index?: CloudChatIndexEntry[];
}): Promise<boolean> {
  try {
    const res = await fetch(VAULT_ENDPOINT, {
      method: 'POST',
      headers: buildVaultHeaders(params.userId, true, params.authorName, params.authorEmail),
      body: JSON.stringify({
        scope: params.scope,
        ...(params.chatId ? { chatId: params.chatId } : {}),
        ...(params.authorName ? { authorName: params.authorName } : {}),
        ...(params.authorEmail ? { authorEmail: params.authorEmail } : {}),
        data: params.data,
        ...(params.index ? { index: params.index } : {}),
      }),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { ok?: boolean };
    return Boolean(json?.ok);
  } catch {
    return false;
  }
}

export async function deleteCloudVaultItem(params: {
  userId?: string | null;
  scope: 'chat' | 'memory' | 'skills';
  chatId?: string;
  index?: CloudChatIndexEntry[];
}): Promise<boolean> {
  try {
    const qs = new URLSearchParams({ scope: params.scope });
    if (params.chatId) qs.set('chatId', params.chatId);
    const res = await fetch(`${VAULT_ENDPOINT}?${qs.toString()}`, {
      method: 'DELETE',
      headers: buildVaultHeaders(params.userId, Boolean(params.index)),
      ...(params.index ? { body: JSON.stringify({ index: params.index }) } : {}),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { ok?: boolean };
    return Boolean(json?.ok);
  } catch {
    return false;
  }
}

/**
 * Merges remote lightweight index entries with local IndexedDB conversations.
 * Local conversations with newer `updatedAt` win; cloud-only conversations appear immediately as lazy-loadable stubs.
 */
export function mergeCloudIndexWithLocalConversations(
  local: ChatConversation[],
  remoteIndex: CloudChatIndexEntry[] | null,
): ChatConversation[] {
  if (!remoteIndex || remoteIndex.length === 0) return local;
  const byId = new Map<string, ChatConversation>();
  for (const conv of local) {
    byId.set(conv.id, conv);
  }
  for (const entry of remoteIndex) {
    if (!entry?.id) continue;
    const existing = byId.get(entry.id);
    if (!existing) {
      byId.set(entry.id, {
        id: entry.id,
        title: entry.title || 'محادثة محفوظة',
        createdAt: entry.updatedAt || Date.now(),
        updatedAt: entry.updatedAt || Date.now(),
        modelId: entry.model || 'auto',
        systemPrompt: '',
        messages: [],
        cloudStub: true,
        messageCount: entry.messageCount || 0,
      });
    } else if (entry.updatedAt > existing.updatedAt && existing.messages.length < entry.messageCount) {
      byId.set(entry.id, {
        ...existing,
        title: entry.title || existing.title,
        updatedAt: entry.updatedAt,
        cloudStub: true,
        messageCount: entry.messageCount,
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Debounced background sync coordinator so rapid keystrokes/edits batch cleanly into minimal HF commits.
 */
export class ChatCloudSyncController {
  private timers = new Map<string, number>();

  public schedule(key: string, delayMs: number, task: () => Promise<boolean>, onStatus?: (s: CloudSyncStatus) => void): void {
    const prev = this.timers.get(key);
    if (prev !== undefined) {
      window.clearTimeout(prev);
    }
    onStatus?.('syncing');
    const timerId = window.setTimeout(() => {
      this.timers.delete(key);
      void task().then((ok) => {
        if (this.timers.size === 0) {
          onStatus?.(ok ? 'synced' : 'offline');
        }
      });
    }, delayMs);
    this.timers.set(key, timerId);
  }

  public dispose(): void {
    for (const id of this.timers.values()) {
      window.clearTimeout(id);
    }
    this.timers.clear();
  }
}
