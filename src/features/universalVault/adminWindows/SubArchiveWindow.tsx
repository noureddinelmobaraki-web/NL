/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for Sub Studio (`/admin/archive/sub`).
 * - Aligned subtitles / JSON inspector + downloadable SRT / ASS / JSON + audio refs.
 */

import React, { useState } from 'react';
import { Captions, Download, FileAudio, FileCode2, Loader2 } from 'lucide-react';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
} from './AdminArchiveWindowShell';

export interface SubArchiveWindowProps {
  onClose: () => void;
}

function downloadTextArtifact(filename: string, text: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export const SubArchiveWindow: React.FC<SubArchiveWindowProps> = ({ onClose }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <AdminArchiveWindowShell slug="sub" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف الترجمة والكلمات...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد ملفات ترجمة أو صوتيات مرجعية مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <div className="space-y-3">
            {items.map((item) => {
              const rowKey = `${item.userKey}:${item.id}`;
              const payload = (item.payload || {}) as Record<string, unknown>;
              const srtText = typeof payload.srt === 'string' ? payload.srt : '';
              const assText = typeof payload.ass === 'string' ? payload.ass : '';
              const isAudio =
                (item.mimeType || '').startsWith('audio/') ||
                Boolean(item.filePath && /\.(mp3|wav|m4a|ogg|flac|webm)$/i.test(item.filePath));
              const isExpanded = expandedId === rowKey;
              const safeStem = (item.title || item.id).replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60);

              return (
                <article
                  key={rowKey}
                  className={`rounded-xl border p-4 space-y-3 ${
                    item.deletedByUser
                      ? 'border-red-500/35 bg-red-950/15'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/6 text-white/75">
                        {isAudio ? <FileAudio className="h-4 w-4" /> : <Captions className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-white truncate">
                          {item.title || 'مشروع ترجمة'}
                        </h3>
                        {item.summary && (
                          <p className="mt-0.5 text-xs text-white/60">{item.summary}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {srtText && (
                        <button
                          type="button"
                          onClick={() => downloadTextArtifact(`${safeStem}.srt`, srtText)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-2.5 py-1 text-[11px] font-mono text-white/85 hover:bg-white/16"
                        >
                          <Download className="h-3 w-3" />
                          <span>SRT</span>
                        </button>
                      )}
                      {assText && (
                        <button
                          type="button"
                          onClick={() => downloadTextArtifact(`${safeStem}.ass`, assText)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-2.5 py-1 text-[11px] font-mono text-white/85 hover:bg-white/16"
                        >
                          <Download className="h-3 w-3" />
                          <span>ASS</span>
                        </button>
                      )}
                      {item.payload && Object.keys(item.payload).length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextArtifact(
                                `${safeStem}.json`,
                                JSON.stringify(item.payload, null, 2),
                                'application/json;charset=utf-8',
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/8 px-2.5 py-1 text-[11px] font-mono text-white/85 hover:bg-white/16"
                          >
                            <Download className="h-3 w-3" />
                            <span>JSON</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : rowKey)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/12"
                          >
                            <FileCode2 className="h-3 w-3" />
                            <span>{isExpanded ? 'إخفاء المعاينة' : 'فحص JSON / التوقيت'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isAudio && item.fileUrl && (
                    <audio controls preload="none" src={item.fileUrl} className="h-9 w-full max-w-md rounded-lg" />
                  )}

                  {isExpanded && item.payload && (
                    <pre
                      dir="ltr"
                      className="max-h-64 overflow-auto rounded-xl border border-white/10 bg-black/55 p-3 font-mono text-[11px] text-white/75"
                    >
                      {JSON.stringify(item.payload, null, 2)}
                    </pre>
                  )}

                  <AdminArchiveItemFooter
                    item={item}
                    busyId={busyId}
                    onRestore={onRestore}
                    onRequestPurge={onRequestPurge}
                    compact
                  />
                </article>
              );
            })}
          </div>
        );
      }}
    </AdminArchiveWindowShell>
  );
};
