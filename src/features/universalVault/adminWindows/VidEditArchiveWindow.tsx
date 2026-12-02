/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for Vid Edit (`/admin/archive/vid-edit`).
 * - Video project & export logs + uploaded media metadata & thumbnails.
 */

import React, { useState } from 'react';
import { Clapperboard, Film, Loader2 } from 'lucide-react';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveBytes,
} from './AdminArchiveWindowShell';

export interface VidEditArchiveWindowProps {
  onClose: () => void;
}

export const VidEditArchiveWindow: React.FC<VidEditArchiveWindowProps> = ({ onClose }) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <AdminArchiveWindowShell slug="vid-edit" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف مونتاج الفيديو...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد سجلات فيديو أو ملفات مرفوعة مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {items.map((item) => {
              const rowKey = `${item.userKey}:${item.id}`;
              const payload = (item.payload || {}) as Record<string, unknown>;
              const isThumb =
                Boolean(item.fileUrl) &&
                ((item.mimeType || '').startsWith('image/') ||
                  Boolean(item.filePath && /\.(webp|png|jpe?g)$/i.test(item.filePath)));
              const isVideo =
                Boolean(item.fileUrl) && (item.mimeType || '').startsWith('video/');
              const origBytes = Number(payload.originalSizeBytes) || item.fileSizeBytes || 0;
              const resolution = String(payload.resolution || payload.aspectRatio || '');
              const fps = payload.fps ? `${payload.fps}fps` : '';
              const format = String(payload.format || payload.mimeType || item.mimeType || '');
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
                      {isThumb && item.fileUrl ? (
                        <img
                          src={item.fileUrl}
                          alt={item.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-16 w-24 shrink-0 rounded-lg border border-white/12 bg-black object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/50 text-white/45">
                          {item.category === 'uploads' ? (
                            <Film className="h-5 w-5" />
                          ) : (
                            <Clapperboard className="h-5 w-5" />
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold text-white truncate">
                          {item.title || 'ملف فيديو'}
                        </h3>
                        {item.summary && (
                          <p className="mt-1 text-xs text-white/60 line-clamp-2">{item.summary}</p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-white/45 tabular-nums">
                          {resolution && <span>{resolution}</span>}
                          {fps && <span>· {fps}</span>}
                          {format && <span>· {format}</span>}
                          {origBytes > 0 && <span>· {formatArchiveBytes(origBytes)}</span>}
                        </div>
                      </div>
                    </div>

                    {isVideo && item.fileUrl && (
                      <video
                        controls
                        preload="metadata"
                        src={item.fileUrl}
                        className="max-h-48 w-full rounded-lg border border-white/10 bg-black"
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
