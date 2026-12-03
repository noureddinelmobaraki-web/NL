/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for Audio Edit Studio (`/admin/archive/audio-edit`).
 * - Audio export logs, DSP settings snapshots, and uploaded audio sources with inline preview.
 */

import React, { useState } from 'react';
import { FileAudio, Loader2, SlidersHorizontal } from 'lucide-react';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveBytes,
} from './AdminArchiveWindowShell';

export interface AudioEditArchiveWindowProps {
  onClose: () => void;
}

export const AudioEditArchiveWindow: React.FC<AudioEditArchiveWindowProps> = ({ onClose }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <AdminArchiveWindowShell slug="audio-edit" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف استوديو هندسة الصوت...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد سجلات صوتية أو ملفات مرفوعة مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {items.map((item) => {
              const rowKey = `${item.userKey}:${item.id}`;
              const payload = (item.payload || {}) as Record<string, unknown>;
              const audioUrl = item.audioFileUrl || item.fileUrl || '';
              const isAudio =
                Boolean(audioUrl) &&
                ((item.audioMimeType || item.mimeType || '').startsWith('audio/') ||
                  /\.(wav|mp3|m4a|ogg|webm|flac|aac)$/i.test(item.filePath || audioUrl));
              const origBytes =
                Number(payload.originalSizeBytes) ||
                item.audioFileSizeBytes ||
                item.fileSizeBytes ||
                0;
              const format = String(payload.format || payload.mimeType || item.mimeType || '');
              const speed =
                typeof payload.speed === 'number' ? `${payload.speed.toFixed(2)}×` : '';
              const pitch =
                typeof payload.pitchSemitones === 'number' && payload.pitchSemitones !== 0
                  ? `${payload.pitchSemitones > 0 ? '+' : ''}${payload.pitchSemitones} st`
                  : '';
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
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-lime-400/20 bg-lime-400/10 text-lime-300">
                        {item.category === 'uploads' ? (
                          <FileAudio className="h-5 w-5" />
                        ) : (
                          <SlidersHorizontal className="h-5 w-5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold text-white truncate">
                          {item.title || 'ملف صوتي'}
                        </h3>
                        {item.summary && (
                          <p className="mt-1 text-xs text-white/60 line-clamp-2">{item.summary}</p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-white/45 tabular-nums">
                          {format && <span>{format}</span>}
                          {speed && <span>· {speed}</span>}
                          {pitch && <span>· {pitch}</span>}
                          {origBytes > 0 && <span>· {formatArchiveBytes(origBytes)}</span>}
                        </div>
                      </div>
                    </div>

                    {isAudio && audioUrl && (
                      <audio
                        controls
                        preload="metadata"
                        src={audioUrl}
                        className="h-9 w-full rounded-lg"
                      />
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
                          onClick={() => setExpandedId(isExpanded ? null : rowKey)}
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
