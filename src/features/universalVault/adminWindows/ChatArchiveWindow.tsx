/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for AI Chat (`/admin/archive/chat`).
 * - Split view listing all conversations per user/guest + full message transcript reader.
 */

import React, { useMemo, useState } from 'react';
import { Bot, Loader2, MessageSquareText, User } from 'lucide-react';
import type { UniversalVaultRecord } from '../universalVaultTypes';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveDateTime,
} from './AdminArchiveWindowShell';

export interface ChatArchiveWindowProps {
  onClose: () => void;
}

interface ParsedChatMessage {
  role: string;
  content: string;
  ts?: number;
}

function extractChatMessages(item: UniversalVaultRecord): ParsedChatMessage[] {
  const payload = (item.payload || {}) as Record<string, unknown>;
  const rawMsgs = Array.isArray(payload.messages)
    ? payload.messages
    : Array.isArray(payload.history)
      ? payload.history
      : [];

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
    parsed.push({
      role,
      content,
      ts: typeof obj.createdAt === 'number' ? obj.createdAt : undefined,
    });
  }

  if (parsed.length === 0) {
    if (typeof payload.prompt === 'string' || typeof payload.userMessage === 'string') {
      parsed.push({
        role: 'user',
        content: String(payload.prompt || payload.userMessage),
      });
    }
    if (typeof payload.reply === 'string' || typeof payload.assistantMessage === 'string') {
      parsed.push({
        role: 'assistant',
        content: String(payload.reply || payload.assistantMessage),
      });
    }
  }

  return parsed;
}

export const ChatArchiveWindow: React.FC<ChatArchiveWindowProps> = ({ onClose }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <AdminArchiveWindowShell slug="chat" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        const activeItem = useMemo(() => {
          if (items.length === 0) return null;
          return items.find((i) => `${i.userKey}:${i.id}` === selectedId) ?? items[0];
        }, [items, selectedId]);

        const messages = useMemo(
          () => (activeItem ? extractChatMessages(activeItem) : []),
          [activeItem],
        );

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

        return (
          <div className="grid h-full min-h-[480px] grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Conversations List */}
            <div className="lg:col-span-4 flex flex-col gap-2 overflow-y-auto max-h-[70dvh] pl-1">
              {items.map((item) => {
                const key = `${item.userKey}:${item.id}`;
                const isActive = activeItem && `${activeItem.userKey}:${activeItem.id}` === key;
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
                      {item.deletedByUser && (
                        <span className="shrink-0 rounded bg-red-500/25 px-1.5 py-0.5 text-[10px] text-red-200">
                          محذوف
                        </span>
                      )}
                    </div>
                    {item.summary && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-white/55">{item.summary}</p>
                    )}
                    <div className="mt-2 flex items-center justify-between text-[10px] text-white/45 tabular-nums">
                      <span className="truncate">
                        {item.isGuest ? 'زائر بدون حساب' : item.authorName}
                      </span>
                      <span>{formatArchiveDateTime(item.createdAt)}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Full Transcript Reader */}
            <div className="lg:col-span-8 flex flex-col rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden max-h-[70dvh]">
              {activeItem ? (
                <>
                  <div className="shrink-0 border-b border-white/10 px-4 py-3">
                    <h3 className="text-sm font-semibold text-white">
                      {activeItem.title || 'نص المحادثة'}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-white/50 tabular-nums">
                      {activeItem.isGuest ? 'زائر بدون حساب' : activeItem.authorName}
                      {activeItem.authorEmail ? ` · ${activeItem.authorEmail}` : ''} ·{' '}
                      {formatArchiveDateTime(activeItem.createdAt)}
                    </p>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                    {messages.length > 0 ? (
                      messages.map((msg, idx) => {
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
                            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-white/60">
                              {isUser ? (
                                <User className="h-3.5 w-3.5 text-amber-300" />
                              ) : (
                                <Bot className="h-3.5 w-3.5 text-emerald-300" />
                              )}
                              <span>{isUser ? 'المستخدم' : 'المساعد'}</span>
                            </div>
                            <div className="whitespace-pre-wrap break-words">{msg.content}</div>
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
      }}
    </AdminArchiveWindowShell>
  );
};
