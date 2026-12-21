/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Liquid Glass Chat Transcript Viewer for archived AI Chat / Call JSON payloads.
 * Parses multiple JSON conversation shapes safely and renders strictly via React
 * text nodes (zero raw HTML injection) with copy & JSON export controls.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  Loader2,
  MessageSquare,
  Search,
  User,
} from 'lucide-react';
import { fetchAdminVaultJson } from '../../../universalVault/universalVaultClient';
import type { UniversalVaultRecord } from '../../../universalVault/universalVaultTypes';
import type { ParsedChatMessage } from '../../types/adminCommandCenter.types';

/**
 * Pure parser converting any archived chat JSON or record payload into normalized messages.
 */
export function parseArchivedChatMessages(
  rawData: unknown,
  fallbackRecord?: Pick<UniversalVaultRecord, 'title' | 'summary' | 'payload'>,
): ParsedChatMessage[] {
  const out: ParsedChatMessage[] = [];

  const pushMsg = (
    roleRaw: unknown,
    contentRaw: unknown,
    idx: number,
    extra?: { timestamp?: unknown; model?: unknown; id?: unknown },
  ) => {
    const content =
      typeof contentRaw === 'string'
        ? contentRaw.trim()
        : Array.isArray(contentRaw)
          ? contentRaw
              .map((part) => {
                if (typeof part === 'string') return part;
                if (part && typeof part === 'object' && 'text' in part) {
                  return String((part as Record<string, unknown>).text ?? '');
                }
                return '';
              })
              .filter(Boolean)
              .join('\n')
              .trim()
          : '';
    if (!content) return;

    const r = String(roleRaw ?? 'user').toLowerCase();
    const role: ParsedChatMessage['role'] =
      r === 'assistant' || r === 'model' || r === 'ai' || r === 'bot'
        ? 'assistant'
        : r === 'system'
          ? 'system'
          : 'user';

    out.push({
      id: typeof extra?.id === 'string' && extra.id ? extra.id : `msg-${idx}`,
      role,
      content,
      timestamp: typeof extra?.timestamp === 'string' ? extra.timestamp : undefined,
      model: typeof extra?.model === 'string' ? extra.model : undefined,
    });
  };

  const inspectSource = (src: unknown) => {
    if (!src) return;
    if (Array.isArray(src)) {
      src.forEach((entry, idx) => {
        if (entry && typeof entry === 'object') {
          const m = entry as Record<string, unknown>;
          pushMsg(m.role ?? m.sender ?? m.author, m.content ?? m.text ?? m.message, idx, {
            id: m.id,
            timestamp: m.timestamp ?? m.createdAt ?? m.at,
            model: m.model,
          });
        }
      });
      return;
    }

    if (typeof src === 'object') {
      const obj = src as Record<string, unknown>;
      const listCandidate =
        obj.messages ?? obj.turns ?? obj.transcript ?? obj.conversation ?? obj.history;
      if (Array.isArray(listCandidate)) {
        inspectSource(listCandidate);
        return;
      }
      if (typeof obj.prompt === 'string' || typeof obj.userMessage === 'string') {
        pushMsg('user', obj.prompt ?? obj.userMessage, 0, { model: obj.model });
      }
      if (typeof obj.reply === 'string' || typeof obj.response === 'string' || typeof obj.assistantMessage === 'string') {
        pushMsg('assistant', obj.reply ?? obj.response ?? obj.assistantMessage, 1, {
          model: obj.model,
        });
      }
    }
  };

  inspectSource(rawData);

  if (out.length === 0 && fallbackRecord?.payload) {
    inspectSource(fallbackRecord.payload);
  }

  if (out.length === 0 && fallbackRecord) {
    if (fallbackRecord.title) {
      pushMsg('user', fallbackRecord.title, 0);
    }
    if (fallbackRecord.summary && fallbackRecord.summary !== fallbackRecord.title) {
      pushMsg('assistant', fallbackRecord.summary, 1);
    }
  }

  return out;
}

export interface ChatTranscriptViewerProps {
  record: UniversalVaultRecord;
  adminEmail: string;
  initialData?: unknown;
}

export const ChatTranscriptViewer: React.FC<ChatTranscriptViewerProps> = ({
  record,
  adminEmail,
  initialData,
}) => {
  const [rawJson, setRawJson] = useState<unknown>(initialData ?? null);
  const [loading, setLoading] = useState<boolean>(
    Boolean(!initialData && record.fileUrl && (record.mimeType?.includes('json') || record.filePath?.endsWith('.json'))),
  );
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialData !== undefined) {
      setRawJson(initialData);
      setLoading(false);
      return;
    }
    const shouldFetch =
      Boolean(record.fileUrl) &&
      (record.category === 'chat' ||
        record.category === 'calls' ||
        record.mimeType?.includes('json') ||
        record.filePath?.endsWith('.json'));
    if (!shouldFetch || !record.fileUrl || !adminEmail) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    void fetchAdminVaultJson(record.fileUrl, adminEmail, controller.signal)
      .then((json) => {
        if (!controller.signal.aborted) {
          setRawJson(json);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'تعذر قراءة ملف المحادثة.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [adminEmail, initialData, record]);

  const messages = useMemo(
    () => parseArchivedChatMessages(rawJson, record),
    [rawJson, record],
  );

  const filteredMessages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => m.content.toLowerCase().includes(q));
  }, [messages, searchTerm]);

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      /* ignore clipboard error */
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob(
      [JSON.stringify(rawJson ?? { record, messages }, null, 2)],
      { type: 'application/json;charset=utf-8' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat-${record.id}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div dir="rtl" className="nl-studio-glass-surface rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="h-4 w-4 text-sky-300 shrink-0" />
          <div className="min-w-0">
            <h4 className="truncate text-xs font-extrabold text-white m-0">
              {record.title || 'محادثة مؤرشفة'}
            </h4>
            <p className="text-[10px] text-zinc-400 m-0">
              {messages.length} رسالة · {new Date(record.createdAt).toLocaleString('ar-MA')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث داخل المحادثة..."
              className="h-11 lg:h-8 rounded-xl border border-white/15 bg-black/45 pr-8 pl-2.5 text-base lg:text-[11px] text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
          <span>جاري تحميل نص المحادثة من أرشيف Hugging Face...</span>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200 m-0">
          {error}
        </p>
      )}

      {!loading && filteredMessages.length === 0 && (
        <p className="py-6 text-center text-xs text-zinc-400 m-0">
          لا توجد رسائل مطابقة للعرض في هذا السجل.
        </p>
      )}

      {!loading && filteredMessages.length > 0 && (
        <div className="max-h-[420px] overflow-y-auto space-y-2.5 pl-1 [scrollbar-width:thin]">
          {filteredMessages.map((msg) => {
            const isUser = msg.role === 'user';
            const isSystem = msg.role === 'system';
            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1 ${
                  isUser ? 'items-start' : isSystem ? 'items-center' : 'items-end'
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                    isUser
                      ? 'border-sky-400/35 bg-sky-500/15 text-sky-50'
                      : isSystem
                        ? 'border-white/15 bg-white/5 text-zinc-300 text-[11px]'
                        : 'border-purple-400/35 bg-purple-500/15 text-zinc-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-1 text-[10px] opacity-80">
                    <span className="inline-flex items-center gap-1 font-bold">
                      {isUser ? (
                        <User className="h-3 w-3 text-sky-300" />
                      ) : (
                        <Bot className="h-3 w-3 text-purple-300" />
                      )}
                      <span>
                        {isUser
                          ? record.authorName || 'المستخدم'
                          : isSystem
                            ? 'النظام'
                            : msg.model || 'الذكاء الاصطناعي'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(msg.id, msg.content)}
                      aria-label="نسخ الرسالة"
                      className="inline-flex items-center gap-1 text-[10px] text-zinc-300 hover:text-white cursor-pointer"
                    >
                      {copiedId === msg.id ? (
                        <Check className="h-3 w-3 text-emerald-300" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                  <p className="whitespace-pre-wrap break-words m-0">{msg.content}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
