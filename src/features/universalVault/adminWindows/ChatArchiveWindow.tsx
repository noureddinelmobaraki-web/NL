/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for AI Chat (`/admin/archive/chat`).
 * - Split view listing all conversations per user/guest.
 * - Lazily fetches full `<convId>.json` via `fetchAdminVaultJson` so every turn,
 *   model badge, attachments summary, and generated image preview renders accurately.
 * - Includes in-thread search and `.txt` / `.json` export.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  FileJson,
  FileText,
  Loader2,
  MessageSquareText,
  Paperclip,
  Search,
  User,
} from 'lucide-react';
import { fetchAdminVaultJson } from '../universalVaultClient';
import type { UniversalVaultRecord } from '../universalVaultTypes';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveDateTime,
  type AdminArchiveRenderContext,
} from './AdminArchiveWindowShell';

export interface ChatArchiveWindowProps {
  onClose: () => void;
}

interface ParsedChatMessage {
  role: string;
  content: string;
  ts?: number;
  modelUsed?: string;
  attachments?: Array<{ name?: string; kind?: string }>;
  generatedImages?: Array<{ dataUrl?: string; prompt?: string }>;
}

interface FullCloudChatDoc {
  id?: string;
  title?: string;
  modelId?: string;
  systemPrompt?: string;
  messages?: Array<Record<string, unknown>>;
}

function parseRawChatMessages(rawMsgs: unknown[]): ParsedChatMessage[] {
  const parsed: ParsedChatMessage[] = [];
  for (const m of rawMsgs) {
    if (!m || typeof m !== 'object') continue;
    const obj = m as Record<string, unknown>;
    const role = String(obj.role || 'user');
    const content =
      typeof obj.content === 'string'
        ? obj.content
        : typeof obj.text === 'string'
          ? obj.text
          : JSON.stringify(obj.content ?? '');
    const attachments = Array.isArray(obj.attachments)
      ? obj.attachments.map((a) => ({
          name: typeof (a as Record<string, unknown>)?.name === 'string' ? String((a as Record<string, unknown>).name) : undefined,
          kind: typeof (a as Record<string, unknown>)?.kind === 'string' ? String((a as Record<string, unknown>).kind) : undefined,
        }))
      : undefined;
    const generatedImages = Array.isArray(obj.generatedImages)
      ? obj.generatedImages.map((g) => ({
          dataUrl: typeof (g as Record<string, unknown>)?.dataUrl === 'string' ? String((g as Record<string, unknown>).dataUrl) : undefined,
          prompt: typeof (g as Record<string, unknown>)?.prompt === 'string' ? String((g as Record<string, unknown>).prompt) : undefined,
        }))
      : undefined;
    parsed.push({
      role,
      content,
      ts: typeof obj.createdAt === 'number' ? obj.createdAt : undefined,
      modelUsed: typeof obj.modelUsed === 'string' ? obj.modelUsed : undefined,
      attachments,
      generatedImages,
    });
  }
  return parsed;
}

function extractChatMessages(item: UniversalVaultRecord, fullDoc?: FullCloudChatDoc | null): ParsedChatMessage[] {
  if (fullDoc && Array.isArray(fullDoc.messages) && fullDoc.messages.length > 0) {
    return parseRawChatMessages(fullDoc.messages);
  }
  const payload = (item.payload || {}) as Record<string, unknown>;
  const rawMsgs = Array.isArray(payload.messages)
    ? payload.messages
    : Array.isArray(payload.history)
      ? payload.history
      : [];
  const parsed = parseRawChatMessages(rawMsgs);

  if (parsed.length === 0) {
    const uMsg = payload.prompt || payload.userMessage || payload.lastUserPrompt;
    const aMsg = payload.reply || payload.assistantMessage || payload.lastAssistantReply;
    if (typeof uMsg === 'string' && uMsg.trim()) {
      parsed.push({ role: 'user', content: uMsg });
    }
    if (typeof aMsg === 'string' && aMsg.trim()) {
      parsed.push({ role: 'assistant', content: aMsg });
    }
  }
  return parsed;
}

function downloadBlobFile(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

const ChatArchiveContent: React.FC<AdminArchiveRenderContext> = ({
  items,
  loading,
  adminEmail,
  busyId,
  onRestore,
  onRequestPurge,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [threadSearch, setThreadSearch] = useState('');
  const [fullDocsByKey, setFullDocsByKey] = useState<Record<string, FullCloudChatDoc>>({});
  const [loadingDocKey, setLoadingDocKey] = useState<string | null>(null);

  const activeItem = useMemo(() => {
    if (items.length === 0) return null;
    return items.find((i) => `${i.userKey}:${i.id}` === selectedId) ?? items[0];
  }, [items, selectedId]);

  const activeKey = activeItem ? `${activeItem.userKey}:${activeItem.id}` : '';
  const activeFullDoc = activeKey ? fullDocsByKey[activeKey] ?? null : null;

  useEffect(() => {
    setThreadSearch('');
  }, [activeKey]);

  // Lazy-fetch complete `<chatId>.json` when selecting a conversation
  useEffect(() => {
    if (!activeItem || !activeItem.fileUrl || !adminEmail || activeFullDoc) return;
    const ac = new AbortController();
    const key = `${activeItem.userKey}:${activeItem.id}`;
    setLoadingDocKey(key);

    void fetchAdminVaultJson<FullCloudChatDoc>(activeItem.fileUrl, adminEmail, ac.signal)
      .then((doc) => {
        if (!ac.signal.aborted && doc && typeof doc === 'object') {
          setFullDocsByKey((prev) => ({ ...prev, [key]: doc }));
        }
      })
      .catch(() => {
        /* fallback cleanly to summary/payload */
      })
      .finally(() => {
        if (!ac.signal.aborted) {
          setLoadingDocKey((curr) => (curr === key ? null : curr));
        }
      });

    return () => ac.abort();
  }, [activeItem, activeFullDoc, adminEmail]);

  const allMessages = useMemo(
    () => (activeItem ? extractChatMessages(activeItem, activeFullDoc) : []),
    [activeItem, activeFullDoc],
  );

  const visibleMessages = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return allMessages;
    return allMessages.filter((m) => m.content.toLowerCase().includes(q));
  }, [allMessages, threadSearch]);

  if (loading && items.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>جاري تحميل سجل المحادثات...</span>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
        لا توجد محادثات مطابقة للفلاتر الحالية.
      </div>
    );
  }

  const modelLabel =
    activeFullDoc?.modelId ||
    (typeof activeItem?.payload?.model === 'string' ? activeItem.payload.model : '');

  return (
    <div className="grid h-full min-h-[480px] grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Conversations List */}
      <div className="lg:col-span-4 flex flex-col gap-2 overflow-y-auto max-h-[70dvh] pl-1">
        {items.map((item) => {
          const key = `${item.userKey}:${item.id}`;
          const isActive = activeItem && activeKey === key;
          const msgCount = Number(item.payload?.messageCount) || 0;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedId(key)}
              className={`w-full rounded-xl border p-3 text-right transition ${
                isActive
                  ? 'border-amber-400/45 bg-amber-500/12 text-white'
                  : item.deletedByUser
                    ? 'border-red-500/25 bg-red-950/15 text-white/80 hover:border-red-500/45'
                    : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/[0.06]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 min-w-0 text-xs font-semibold">
                  <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-white/55" />
                  <span className="truncate">{item.title || 'محادثة بدون عنوان'}</span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {msgCount > 0 && (
                    <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-white/65 tabular-nums">
                      {msgCount}
                    </span>
                  )}
                  {item.deletedByUser && (
                    <span className="rounded bg-red-500/25 px-1.5 py-0.5 text-[10px] text-red-200">
                      محذوف
                    </span>
                  )}
                </div>
              </div>
              {item.summary && (
                <p className="mt-1 line-clamp-2 text-[11px] text-white/55">{item.summary}</p>
              )}
              <div className="mt-2 flex items-center justify-between text-[10px] text-white/45 tabular-nums">
                <span className="truncate">
                  {item.isGuest ? 'زائر بدون حساب' : item.authorName}
                </span>
                <span>{formatArchiveDateTime(item.updatedAt || item.createdAt)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Full Transcript Reader */}
      <div className="lg:col-span-8 flex flex-col rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden max-h-[70dvh]">
        {activeItem ? (
          <>
            <div className="shrink-0 border-b border-white/10 px-4 py-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {activeFullDoc?.title || activeItem.title || 'نص المحادثة'}
                    </h3>
                    {modelLabel && (
                      <span className="rounded border border-white/15 bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-white/75" dir="ltr">
                        {modelLabel}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-white/50 tabular-nums">
                    {activeItem.isGuest ? 'زائر بدون حساب' : activeItem.authorName}
                    {activeItem.authorEmail ? ` · ${activeItem.authorEmail}` : ''} ·{' '}
                    {allMessages.length} رسالة ·{' '}
                    {formatArchiveDateTime(activeItem.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const lines = allMessages.map(
                        (m) => `[${m.role === 'user' ? 'المستخدم' : 'المساعد'}]\n${m.content}`,
                      );
                      downloadBlobFile(
                        `${activeItem.id}.txt`,
                        lines.join('\n\n---\n\n') || activeItem.summary || '',
                        'text/plain;charset=utf-8',
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/14"
                  >
                    <FileText className="h-3 w-3" />
                    <span>TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadBlobFile(
                        `${activeItem.id}.json`,
                        JSON.stringify(activeFullDoc || activeItem.payload || {}, null, 2),
                        'application/json;charset=utf-8',
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/14"
                  >
                    <FileJson className="h-3 w-3" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="بحث داخل رسائل المحادثة..."
                  className="w-full rounded-lg border border-white/12 bg-black/40 py-1 pl-3 pr-8 text-xs text-white placeholder:text-white/40 focus:border-white/30 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              {loadingDocKey === activeKey && allMessages.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-white/55">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>جاري تحميل كامل المحادثة من الأرشيف...</span>
                </div>
              ) : visibleMessages.length > 0 ? (
                visibleMessages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={idx}
                      className={`rounded-xl border p-3 text-xs leading-relaxed ${
                        isUser
                          ? 'border-white/14 bg-white/[0.06] text-white'
                          : 'border-white/8 bg-black/45 text-white/85'
                      }`}
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-white/60">
                        <span className="inline-flex items-center gap-1.5">
                          {isUser ? (
                            <User className="h-3.5 w-3.5 text-amber-300" />
                          ) : (
                            <Bot className="h-3.5 w-3.5 text-emerald-300" />
                          )}
                          <span>{isUser ? 'المستخدم' : 'المساعد'}</span>
                          {msg.modelUsed && (
                            <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-white/55" dir="ltr">
                              {msg.modelUsed}
                            </span>
                          )}
                        </span>
                        {msg.ts && (
                          <span className="font-mono text-[10px] text-white/40 tabular-nums">
                            {formatArchiveDateTime(msg.ts)}
                          </span>
                        )}
                      </div>

                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {msg.attachments.map((att, aIdx) => (
                            <span
                              key={aIdx}
                              className="inline-flex items-center gap-1 rounded border border-white/12 bg-white/6 px-2 py-0.5 text-[10px] text-white/75"
                            >
                              <Paperclip className="h-2.5 w-2.5" />
                              <span>{att.name || att.kind || 'مرفق'}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="whitespace-pre-wrap break-words">{msg.content}</div>

                      {msg.generatedImages && msg.generatedImages.some((g) => Boolean(g.dataUrl)) && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {msg.generatedImages
                            .filter((g) => Boolean(g.dataUrl))
                            .map((img, gIdx) => (
                              <img
                                key={gIdx}
                                src={img.dataUrl}
                                alt={img.prompt || 'صورة مولدة'}
                                loading="lazy"
                                className="h-28 w-28 rounded-lg border border-white/12 object-cover"
                              />
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="space-y-2 text-xs text-white/75">
                  {activeItem.summary && (
                    <p className="whitespace-pre-wrap leading-relaxed">{activeItem.summary}</p>
                  )}
                  {activeItem.payload && (
                    <pre
                      dir="ltr"
                      className="overflow-auto rounded-lg border border-white/10 bg-black/50 p-3 font-mono text-[11px] text-white/70"
                    >
                      {JSON.stringify(activeItem.payload, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>

            <div className="shrink-0 bg-black/35 px-4 py-2.5">
              <AdminArchiveItemFooter
                item={activeItem}
                busyId={busyId}
                onRestore={onRestore}
                onRequestPurge={onRequestPurge}
                compact
              />
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};

export const ChatArchiveWindow: React.FC<ChatArchiveWindowProps> = ({ onClose }) => (
  <AdminArchiveWindowShell slug="chat" categoryFilter="chat" onClose={onClose}>
    {(ctx) => <ChatArchiveContent {...ctx} />}
  </AdminArchiveWindowShell>
);
