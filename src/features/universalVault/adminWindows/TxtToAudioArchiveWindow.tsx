/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for Text-to-Audio (`/admin/archive/txt-to-audio`).
 * - Inline audio player cards + full script text + voice metadata + WAV download.
 */

import React from 'react';
import { FileAudio, Loader2, Volume2 } from 'lucide-react';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
} from './AdminArchiveWindowShell';

export interface TxtToAudioArchiveWindowProps {
  onClose: () => void;
}

export const TxtToAudioArchiveWindow: React.FC<TxtToAudioArchiveWindowProps> = ({ onClose }) => {
  return (
    <AdminArchiveWindowShell slug="txt-to-audio" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف الصوتيات...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد ملفات صوتية مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            {items.map((item) => {
              const payload = (item.payload || {}) as Record<string, unknown>;
              const voiceName = String(payload.voice || payload.voiceName || payload.speaker || '');
              const langCode = String(payload.language || payload.lang || '');
              const speed = payload.speed != null ? String(payload.speed) : '';
              const scriptText = String(payload.text || payload.script || item.summary || '');

              return (
                <article
                  key={`${item.userKey}:${item.id}`}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                    item.deletedByUser
                      ? 'border-red-500/35 bg-red-950/15'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-white/80">
                          <Volume2 className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate">
                            {item.title || 'تسجيل صوتي'}
                          </h3>
                          {(voiceName || langCode || speed) && (
                            <p className="text-[11px] text-white/50 tabular-nums">
                              {[voiceName, langCode, speed ? `سرعة ${speed}x` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                      <FileAudio className="h-4 w-4 shrink-0 text-white/35" />
                    </div>

                    {scriptText && (
                      <p className="max-h-28 overflow-y-auto rounded-lg border border-white/8 bg-black/35 p-2.5 text-xs leading-relaxed text-white/80 whitespace-pre-wrap">
                        {scriptText}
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
                      <p className="text-[11px] text-white/40">لا يوجد ملف صوتي مرفق لهذا السجل.</p>
                    )}
                  </div>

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
