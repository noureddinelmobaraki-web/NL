/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Call Transcripts & Dual-Track Audio Archive (`/admin/archive/calls`).
 * - Fetches transcript JSON & audio Blob strictly with `X-NL-Admin-Email` header.
 * - Master-Detail view with HTML5 audio player, blob download, in-call search,
 *   .txt / .json transcript export, visited pages badges, and hard purge (JSON + audio).
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Clock,
  Compass,
  Download,
  FileJson,
  FileText,
  Headphones,
  Loader2,
  Phone,
  Search,
  User,
  Wrench,
} from 'lucide-react';
import {
  fetchAdminVaultFileBlob,
  fetchAdminVaultJson,
} from '../universalVaultClient';
import type { UniversalVaultRecord } from '../universalVaultTypes';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveBytes,
  formatArchiveDateTime,
  type AdminArchiveRenderContext,
} from './AdminArchiveWindowShell';

export interface CallsArchiveWindowProps {
  onClose: () => void;
}

interface CallArchiveTurn {
  ts?: number;
  offsetMs?: number;
  role: 'user' | 'assistant' | 'tool';
  text?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: string;
}

interface CallArchivePageVisit {
  ts?: number;
  page?: string;
  title?: string;
}

interface CallArchiveDocument {
  callId?: string;
  startedAt?: number;
  endedAt?: number;
  durationSec?: number;
  endReason?: string;
  voice?: string;
  personaMode?: boolean;
  audioCaptured?: boolean;
  turns?: CallArchiveTurn[];
  pagesVisited?: CallArchivePageVisit[];
}

function formatCallDuration(sec?: number): string {
  if (!sec || sec <= 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatEndReasonLabel(reason?: string): { label: string; cls: string } {
  switch (reason) {
    case 'user':
    case 'user_hangup':
      return { label: 'إنهاء من المستخدم', cls: 'border-white/15 bg-white/8 text-white/80' };
    case 'silence':
    case 'idle_timeout':
      return { label: 'إغلاق صمت تلقائي', cls: 'border-amber-400/35 bg-amber-500/15 text-amber-200' };
    case 'media_playback':
      return { label: 'تشغيل وسائط', cls: 'border-sky-400/35 bg-sky-500/15 text-sky-200' };
    case 'error':
    case 'disconnect':
      return { label: 'انقطاع اتصال', cls: 'border-red-400/35 bg-red-500/15 text-red-200' };
    default:
      return { label: reason || 'مكتمل', cls: 'border-white/15 bg-white/8 text-white/70' };
  }
}

function triggerTextDownload(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

const CallsArchiveContent: React.FC<AdminArchiveRenderContext> = ({
  items,
  loading,
  adminEmail,
  busyId,
  onRestore,
  onRequestPurge,
}) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [transcriptQuery, setTranscriptQuery] = useState('');
  const [callDoc, setCallDoc] = useState<CallArchiveDocument | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const activeItem: UniversalVaultRecord | null = useMemo(() => {
    if (items.length === 0) return null;
    return items.find((i) => `${i.userKey}:${i.id}` === selectedKey) ?? items[0];
  }, [items, selectedKey]);

  // Reset per-call filter on selection change
  useEffect(() => {
    setTranscriptQuery('');
  }, [activeItem?.id, activeItem?.userKey]);

  // Authenticated fetch of call transcript JSON
  useEffect(() => {
    if (!activeItem || !adminEmail) {
      setCallDoc(null);
      return;
    }

    const payloadTurns = Array.isArray(activeItem.payload?.turns)
      ? (activeItem.payload?.turns as CallArchiveTurn[])
      : undefined;
    const initialDoc: CallArchiveDocument = {
      callId: activeItem.id,
      durationSec: Number(activeItem.payload?.durationSec) || 0,
      endReason: typeof activeItem.payload?.endReason === 'string' ? activeItem.payload.endReason : undefined,
      voice: typeof activeItem.payload?.voice === 'string' ? activeItem.payload.voice : undefined,
      turns: payloadTurns,
      pagesVisited: Array.isArray(activeItem.payload?.pagesVisited)
        ? (activeItem.payload.pagesVisited as CallArchivePageVisit[])
        : undefined,
    };

    const jsonUrl =
      activeItem.fileUrl && (activeItem.filePath?.endsWith('.json') || activeItem.mimeType?.includes('json'))
        ? activeItem.fileUrl
        : null;

    if (!jsonUrl) {
      setCallDoc(initialDoc);
      setDocLoading(false);
      return;
    }

    const ac = new AbortController();
    setDocLoading(true);
    setCallDoc(initialDoc);
    void fetchAdminVaultJson<CallArchiveDocument>(jsonUrl, adminEmail, ac.signal)
      .then((doc) => {
        if (!ac.signal.aborted && doc) {
          setCallDoc(doc);
        }
      })
      .catch(() => {
        /* keep payload fallback */
      })
      .finally(() => {
        if (!ac.signal.aborted) setDocLoading(false);
      });

    return () => ac.abort();
  }, [activeItem, adminEmail]);

  // Authenticated fetch of call audio Blob -> ObjectURL
  useEffect(() => {
    if (!activeItem || !adminEmail) {
      setAudioBlobUrl(null);
      setAudioError(null);
      return;
    }

    const audioUrl =
      activeItem.audioFileUrl ||
      (activeItem.fileUrl && (activeItem.mimeType || '').startsWith('audio/') ? activeItem.fileUrl : '');

    if (!audioUrl) {
      setAudioBlobUrl(null);
      setAudioLoading(false);
      setAudioError(null);
      return;
    }

    const ac = new AbortController();
    let createdUrl: string | null = null;
    setAudioLoading(true);
    setAudioError(null);
    setAudioBlobUrl(null);

    void fetchAdminVaultFileBlob(audioUrl, adminEmail, ac.signal)
      .then((blob) => {
        if (ac.signal.aborted) return;
        createdUrl = URL.createObjectURL(blob);
        setAudioBlobUrl(createdUrl);
      })
      .catch(() => {
        if (!ac.signal.aborted) {
          setAudioError('تعذر تحميل التسجيل الصوتي للمكالمة');
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setAudioLoading(false);
      });

    return () => {
      ac.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [activeItem, adminEmail]);

  const turns = useMemo(() => {
    const raw = Array.isArray(callDoc?.turns) ? callDoc.turns : [];
    const q = transcriptQuery.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((t) =>
      `${t.text || ''} ${t.toolName || ''} ${t.toolResult || ''}`.toLowerCase().includes(q),
    );
  }, [callDoc, transcriptQuery]);

  if (loading && items.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>جاري تحميل أرشيف المكالمات...</span>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
        لا توجد مكالمات صوتية مؤرشفة مطابقة للفلاتر الحالية.
      </div>
    );
  }

  const activeReason = formatEndReasonLabel(
    callDoc?.endReason || (activeItem?.payload?.endReason as string | undefined),
  );
  const activeDuration =
    callDoc?.durationSec ?? (Number(activeItem?.payload?.durationSec) || 0);
  const activeTurnsCount =
    Array.isArray(callDoc?.turns)
      ? callDoc.turns.length
      : Number(activeItem?.payload?.turnCount) || 0;

  return (
    <div className="grid h-full min-h-[480px] grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Master List */}
      <div className="lg:col-span-4 flex flex-col gap-2 overflow-y-auto max-h-[70dvh] pl-1">
        {items.map((item) => {
          const key = `${item.userKey}:${item.id}`;
          const isActive = activeItem && `${activeItem.userKey}:${activeItem.id}` === key;
          const dur = Number(item.payload?.durationSec) || 0;
          const count = Number(item.payload?.turnCount) || 0;
          const hasAudio = Boolean(item.audioFileUrl || item.audioFilePath);
          const reason = formatEndReasonLabel(item.payload?.endReason as string | undefined);

          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedKey(key)}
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
                  <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate">{item.title || 'مكالمة صوتية'}</span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-white/65 tabular-nums">
                  {formatCallDuration(dur)}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className={`rounded border px-1.5 py-0.5 ${reason.cls}`}>
                  {reason.label}
                </span>
                <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-white/70 tabular-nums">
                  {count} مقاطع
                </span>
                {hasAudio ? (
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 text-emerald-200">
                    <Headphones className="h-2.5 w-2.5" />
                    <span>صوت</span>
                  </span>
                ) : (
                  <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-white/45">
                    نص فقط
                  </span>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between text-[10px] text-white/45 tabular-nums">
                <span className="truncate">
                  {item.isGuest ? 'زائر بدون حساب' : item.authorName}
                  {item.authorEmail ? ` · ${item.authorEmail}` : ''}
                </span>
                <span>{formatArchiveDateTime(item.createdAt)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Detail Workspace */}
      <div className="lg:col-span-8 flex flex-col rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden max-h-[70dvh]">
        {activeItem ? (
          <>
            <div className="shrink-0 border-b border-white/10 px-4 py-3 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {activeItem.title || 'تفاصيل المكالمة'}
                    </h3>
                    <span className="rounded border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      أدمن فقط
                    </span>
                    <span className={`rounded border px-2 py-0.5 text-[10px] ${activeReason.cls}`}>
                      {activeReason.label}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-white/50 tabular-nums">
                    {activeItem.isGuest ? 'زائر بدون حساب' : activeItem.authorName}
                    {activeItem.authorEmail ? ` · ${activeItem.authorEmail}` : ''} · المدة{' '}
                    {formatCallDuration(activeDuration)} · {activeTurnsCount} مقاطع ·{' '}
                    {formatArchiveDateTime(activeItem.createdAt)}
                    {callDoc?.voice ? ` · الصوت: ${callDoc.voice}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const lines = (callDoc?.turns || []).map((t) => {
                        const who =
                          t.role === 'user'
                            ? 'المستخدم'
                            : t.role === 'tool'
                              ? `أداة (${t.toolName || 'tool'})`
                              : 'المساعد';
                        const ts = t.ts ? formatArchiveDateTime(t.ts) : '';
                        return `[${ts}] ${who}: ${t.text || t.toolResult || ''}`;
                      });
                      triggerTextDownload(
                        `${activeItem.id}.txt`,
                        lines.join('\n\n') || activeItem.summary || '',
                        'text/plain;charset=utf-8',
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/14"
                  >
                    <FileText className="h-3 w-3" />
                    <span>تصدير TXT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerTextDownload(
                        `${activeItem.id}.json`,
                        JSON.stringify(callDoc || activeItem.payload || {}, null, 2),
                        'application/json;charset=utf-8',
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/14"
                  >
                    <FileJson className="h-3 w-3" />
                    <span>تصدير JSON</span>
                  </button>
                </div>
              </div>

              {/* Audio Player Bar */}
              {(activeItem.audioFileUrl || audioLoading || audioError) && (
                <div className="rounded-xl border border-white/10 bg-black/45 p-2.5 flex flex-wrap items-center gap-3">
                  {audioLoading ? (
                    <div className="flex items-center gap-2 text-xs text-white/65">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>جاري فك تشفير وتحميل التسجيل الصوتي...</span>
                    </div>
                  ) : audioBlobUrl ? (
                    <>
                      <audio controls src={audioBlobUrl} className="h-9 flex-1 min-w-[220px]" />
                      <a
                        href={audioBlobUrl}
                        download={`${activeItem.id}.webm`}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <Download className="h-3 w-3" />
                        <span>تنزيل الصوت ({formatArchiveBytes(activeItem.audioFileSizeBytes)})</span>
                      </a>
                    </>
                  ) : audioError ? (
                    <span className="text-xs text-red-300">{audioError}</span>
                  ) : null}
                </div>
              )}

              {/* Search inside transcript & visited pages */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="text"
                    value={transcriptQuery}
                    onChange={(e) => setTranscriptQuery(e.target.value)}
                    placeholder="بحث داخل نص المكالمة أو الأوامر..."
                    className="w-full rounded-lg border border-white/12 bg-black/40 py-1 pl-3 pr-8 text-xs text-white placeholder:text-white/40 focus:border-white/30 focus:outline-none"
                  />
                </div>
                {Array.isArray(callDoc?.pagesVisited) && callDoc.pagesVisited.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-[10px] text-white/65">
                    <Compass className="h-3 w-3 text-sky-300" />
                    {callDoc.pagesVisited.slice(0, 5).map((p, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-sky-400/25 bg-sky-500/10 px-1.5 py-0.5 text-sky-200"
                      >
                        {p.title || p.page}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Transcript Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
              {docLoading && turns.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-white/55">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>جاري تحميل النص الكامل للمكالمة...</span>
                </div>
              ) : turns.length > 0 ? (
                turns.map((turn, idx) => {
                  if (turn.role === 'tool') {
                    return (
                      <div
                        key={idx}
                        className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200"
                      >
                        <Wrench className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-semibold">{turn.toolName || 'tool'}</span>
                        {turn.toolResult && <span className="text-sky-100/80">· {turn.toolResult}</span>}
                        {turn.ts && (
                          <span className="mr-auto font-mono text-[10px] text-sky-200/60 tabular-nums">
                            {formatArchiveDateTime(turn.ts)}
                          </span>
                        )}
                      </div>
                    );
                  }
                  const isUser = turn.role === 'user';
                  return (
                    <div
                      key={idx}
                      className={`rounded-xl border p-3 text-xs leading-relaxed ${
                        isUser
                          ? 'border-white/14 bg-white/[0.06] text-white'
                          : 'border-white/8 bg-black/45 text-white/85'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-white/60">
                        <span className="inline-flex items-center gap-1.5">
                          {isUser ? (
                            <User className="h-3.5 w-3.5 text-amber-300" />
                          ) : (
                            <Bot className="h-3.5 w-3.5 text-emerald-300" />
                          )}
                          <span>{isUser ? 'المستخدم' : 'المساعد الصوتي'}</span>
                        </span>
                        {turn.ts && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-white/45 tabular-nums">
                            <Clock className="h-2.5 w-2.5" />
                            <span>{formatArchiveDateTime(turn.ts)}</span>
                          </span>
                        )}
                      </div>
                      <div className="whitespace-pre-wrap break-words">{turn.text || '—'}</div>
                    </div>
                  );
                })
              ) : (
                <div className="py-10 text-center text-xs text-white/50">
                  {activeItem.summary || 'لا يوجد تفريغ نصي متاح لهذه المكالمة.'}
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

export const CallsArchiveWindow: React.FC<CallsArchiveWindowProps> = ({ onClose }) => (
  <AdminArchiveWindowShell slug="calls" categoryFilter="calls" onClose={onClose}>
    {(ctx) => <CallsArchiveContent {...ctx} />}
  </AdminArchiveWindowShell>
);
