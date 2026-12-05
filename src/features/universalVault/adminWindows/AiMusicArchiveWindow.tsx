/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for AI Music & Singing Studio (`/admin/archive/ai-music`).
 * - Displays generated full songs, vocal covers, separated stems, lyrics, style prompts, and musical metadata.
 */

import React, { useState } from 'react';
import { FileAudio, Loader2, Music } from 'lucide-react';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
} from './AdminArchiveWindowShell';

export interface AiMusicArchiveWindowProps {
  onClose: () => void;
}

export const AiMusicArchiveWindow: React.FC<AiMusicArchiveWindowProps> = ({
  onClose,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <AdminArchiveWindowShell slug="ai-music" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف استوديو التأليف الموسيقي والغناء...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد أغانٍ أو مسارات موسيقية مولّدة مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            {items.map((item) => {
              const rowKey = `${item.userKey}:${item.id}`;
              const payload = (item.payload || {}) as Record<string, unknown>;
              const modelTitle = String(
                payload.modelTitleAr || payload.modelId || '',
              );
              const bpm = payload.bpm ? `${payload.bpm} BPM` : '';
              const musicalKey = String(payload.musicalKey || '');
              const stylePrompt = String(payload.stylePrompt || '');
              const lyricsText = String(payload.lyrics || item.summary || '');
              const isExpanded = expandedId === rowKey;

              return (
                <article
                  key={rowKey}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                    item.deletedByUser
                      ? 'border-red-500/35 bg-red-950/15'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-950/35 text-emerald-300">
                          <Music className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate">
                            {item.title || 'أغنية ذكاء اصطناعي'}
                          </h3>
                          {(modelTitle || bpm || musicalKey) && (
                            <p className="text-[11px] text-white/50 tabular-nums">
                              {[modelTitle, bpm, musicalKey]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                      <FileAudio className="h-4 w-4 shrink-0 text-white/35" />
                    </div>

                    {stylePrompt && (
                      <p className="text-[11px] text-emerald-200/80 bg-emerald-950/25 border border-emerald-500/20 rounded-lg px-2.5 py-1.5">
                        {stylePrompt}
                      </p>
                    )}

                    {lyricsText && (
                      <p className="max-h-28 overflow-y-auto rounded-lg border border-white/8 bg-black/35 p-2.5 text-xs leading-relaxed text-white/80 whitespace-pre-wrap">
                        {lyricsText}
                      </p>
                    )}

                    {item.fileUrl ? (
                      <audio
                        controls
                        preload="none"
                        src={item.fileUrl}
                        className="h-9 w-full rounded-lg"
                      />
                    ) : (
                      <p className="text-[11px] text-white/40">
                        لا يوجد ملف صوتي مرفق لهذا السجل.
                      </p>
                    )}

                    {isExpanded && item.payload && (
                      <pre
                        dir="ltr"
                        className="max-h-48 overflow-auto rounded-lg border border-white/10 bg-black/55 p-2.5 font-mono text-[11px] text-white/75"
                      >
                        {JSON.stringify(item.payload, null, 2)}
                      </pre>
                    )}
                  </div>

                  <AdminArchiveItemFooter
                    item={item}
                    busyId={busyId}
                    onRestore={onRestore}
                    onRequestPurge={onRequestPurge}
                    compact
                    extraActions={
                      item.payload && Object.keys(item.payload).length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : rowKey)
                          }
                          className="rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/12 whitespace-nowrap"
                        >
                          {isExpanded ? 'إخفاء البيانات' : 'البيانات التقنية'}
                        </button>
                      ) : null
                    }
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
