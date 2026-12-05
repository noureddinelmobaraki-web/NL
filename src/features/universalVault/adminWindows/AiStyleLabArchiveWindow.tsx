/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for AI Style, Face & Fashion Lab (`/admin/archive/ai-style-lab`).
 */

import React, { useState } from 'react';
import { Box, Image as ImageIcon, Loader2, Sparkles } from 'lucide-react';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
} from './AdminArchiveWindowShell';

export interface AiStyleLabArchiveWindowProps {
  onClose: () => void;
}

export const AiStyleLabArchiveWindow: React.FC<AiStyleLabArchiveWindowProps> = ({
  onClose,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <AdminArchiveWindowShell slug="ai-style-lab" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف مختبر الهوية والأزياء والتجميل...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد مخرجات مسجلة في مختبر الهوية والأزياء مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const rowKey = `${item.userKey}:${item.id}`;
              const payload = (item.payload || {}) as Record<string, unknown>;
              const modelTitle = String(
                payload.modelTitleAr || payload.modelId || '',
              );
              const windowId = String(payload.window || '');
              const is3d =
                (item.mimeType || '').includes('gltf') ||
                (item.filePath || '').endsWith('.glb') ||
                (item.fileUrl || '').endsWith('.glb');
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
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-pink-500/35 bg-pink-950/35 text-pink-300">
                          <Sparkles className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-white truncate">
                            {item.title || 'نتيجة مختبر الهوية والأزياء'}
                          </h3>
                          {(modelTitle || windowId) && (
                            <p className="text-[11px] text-white/50">
                              {[modelTitle, windowId].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                      {is3d ? (
                        <Box className="h-4 w-4 shrink-0 text-amber-300" />
                      ) : (
                        <ImageIcon className="h-4 w-4 shrink-0 text-white/35" />
                      )}
                    </div>

                    {item.summary && (
                      <p className="text-xs text-white/70 line-clamp-2">{item.summary}</p>
                    )}

                    {item.fileUrl && !is3d ? (
                      <img
                        src={item.fileUrl}
                        alt={item.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-44 w-full rounded-lg border border-white/12 bg-black object-contain"
                      />
                    ) : item.fileUrl && is3d ? (
                      <a
                        href={item.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-100"
                      >
                        <Box className="h-3.5 w-3.5" />
                        تنزيل مجسم 3D (.glb)
                      </a>
                    ) : null}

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
