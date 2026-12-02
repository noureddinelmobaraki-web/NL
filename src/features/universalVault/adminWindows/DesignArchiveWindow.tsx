/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for Design Studio (`/admin/archive/design`).
 * - Design snapshots gallery + uploaded assets + full lightbox preview.
 */

import React, { useState } from 'react';
import { Loader2, Maximize2, Palette, X } from 'lucide-react';
import type { UniversalVaultRecord } from '../universalVaultTypes';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveDateTime,
} from './AdminArchiveWindowShell';

export interface DesignArchiveWindowProps {
  onClose: () => void;
}

export const DesignArchiveWindow: React.FC<DesignArchiveWindowProps> = ({ onClose }) => {
  const [lightboxItem, setLightboxItem] = useState<UniversalVaultRecord | null>(null);

  return (
    <AdminArchiveWindowShell slug="design" onClose={onClose}>
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        if (loading && items.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف التصاميم...</span>
            </div>
          );
        }

        if (items.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد تصاميم أو أصول مرفوعة مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => {
                const isImage =
                  Boolean(item.fileUrl) &&
                  ((item.mimeType || '').startsWith('image/') ||
                    Boolean(item.filePath && /\.(png|jpe?g|webp|svg|avif)$/i.test(item.filePath)));

                return (
                  <article
                    key={`${item.userKey}:${item.id}`}
                    className={`flex flex-col overflow-hidden rounded-xl border ${
                      item.deletedByUser
                        ? 'border-red-500/35 bg-red-950/15'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full bg-black/55 overflow-hidden flex items-center justify-center">
                      {isImage && item.fileUrl ? (
                        <>
                          <img
                            src={item.fileUrl}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain"
                          />
                          <button
                            type="button"
                            onClick={() => setLightboxItem(item)}
                            className="absolute left-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-black/70 text-white hover:bg-black"
                            title="عرض بالحجم الكامل"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <Palette className="h-8 w-8 text-white/30" />
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
                      <div>
                        <h3 className="text-xs font-semibold text-white truncate">
                          {item.title || 'تصميم'}
                        </h3>
                        {item.summary && (
                          <p className="mt-1 text-[11px] text-white/55 line-clamp-2">{item.summary}</p>
                        )}
                      </div>

                      <AdminArchiveItemFooter
                        item={item}
                        busyId={busyId}
                        onRestore={onRestore}
                        onRequestPurge={onRequestPurge}
                        compact
                      />
                    </div>
                  </article>
                );
              })}
            </div>

            {lightboxItem?.fileUrl && (
              <div
                className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
                onClick={() => setLightboxItem(null)}
              >
                <div
                  className="relative flex max-h-[92dvh] max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b0d14]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-xs">
                    <span className="truncate text-white/85">
                      {lightboxItem.title} · {formatArchiveDateTime(lightboxItem.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLightboxItem(null)}
                      className="rounded-lg border border-white/12 bg-white/8 p-1.5 text-white/80 hover:bg-white/15"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-center bg-black p-4">
                    <img
                      src={lightboxItem.fileUrl}
                      alt={lightboxItem.title}
                      referrerPolicy="no-referrer"
                      className="max-h-[75dvh] w-auto object-contain"
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        );
      }}
    </AdminArchiveWindowShell>
  );
};
