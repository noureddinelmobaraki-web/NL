/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dedicated Admin Archive Window for Background Remover (`/admin/archive/bg-re`).
 * - Cutout preview grid over transparency checkerboard + original uploads distinction.
 */

import React, { useState } from 'react';
import { Image as ImageIcon, Loader2, Maximize2, Scissors, X } from 'lucide-react';
import type { UniversalVaultRecord } from '../universalVaultTypes';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
  formatArchiveDateTime,
} from './AdminArchiveWindowShell';

export interface BgReArchiveWindowProps {
  onClose: () => void;
}

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundColor: '#161820',
  backgroundImage:
    'linear-gradient(45deg, #252936 25%, transparent 25%), linear-gradient(-45deg, #252936 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #252936 75%), linear-gradient(-45deg, transparent 75%, #252936 75%)',
  backgroundSize: '18px 18px',
  backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
};

export const BgReArchiveWindow: React.FC<BgReArchiveWindowProps> = ({ onClose }) => {
  const [kindFilter, setKindFilter] = useState<'all' | 'cutouts' | 'uploads'>('all');
  const [lightboxItem, setLightboxItem] = useState<UniversalVaultRecord | null>(null);

  const extraControls = (
    <div className="inline-flex rounded-lg border border-white/12 bg-black/35 p-0.5 text-xs">
      {(
        [
          ['all', 'الكل'],
          ['cutouts', 'نتائج القص'],
          ['uploads', 'الصور الأصلية'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => setKindFilter(id)}
          className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
            kindFilter === id ? 'bg-amber-500/20 text-amber-200' : 'text-white/55 hover:text-white'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <AdminArchiveWindowShell
      slug="bg-re"
      onClose={onClose}
      categoryFilter={kindFilter === 'uploads' ? 'uploads' : 'all'}
      extraHeaderControls={extraControls}
    >
      {({ items, loading, busyId, onRestore, onRequestPurge }) => {
        const filtered =
          kindFilter === 'cutouts'
            ? items.filter((i) => i.category !== 'uploads')
            : kindFilter === 'uploads'
              ? items.filter((i) => i.category === 'uploads')
              : items;

        if (loading && filtered.length === 0) {
          return (
            <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل أرشيف إزالة الخلفية...</span>
            </div>
          );
        }

        if (filtered.length === 0) {
          return (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
              لا توجد صور مقصوصة أو مرفوعة مطابقة للفلاتر الحالية.
            </div>
          );
        }

        return (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((item) => {
                const isUpload = item.category === 'uploads';
                return (
                  <article
                    key={`${item.userKey}:${item.id}`}
                    className={`flex flex-col overflow-hidden rounded-xl border ${
                      item.deletedByUser
                        ? 'border-red-500/35 bg-red-950/15'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div
                      className="relative aspect-[4/3] w-full overflow-hidden flex items-center justify-center"
                      style={isUpload ? undefined : CHECKERBOARD_STYLE}
                    >
                      {item.fileUrl ? (
                        <>
                          <img
                            src={item.fileUrl}
                            alt={item.title || 'BG RE Asset'}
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
                        <ImageIcon className="h-8 w-8 text-white/30" />
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-semibold text-white truncate">
                            {item.title || (isUpload ? 'صورة أصلية' : 'قص شفاف')}
                          </h3>
                          <span className="inline-flex items-center gap-1 text-[11px] text-white/55 whitespace-nowrap">
                            <Scissors className="h-3 w-3" />
                            <span>{isUpload ? 'أصل مرفوع' : 'نتيجة قص'}</span>
                          </span>
                        </div>
                        {item.summary && (
                          <p className="mt-1 text-[11px] text-white/55 truncate">{item.summary}</p>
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
                  <div
                    className="flex items-center justify-center p-4"
                    style={lightboxItem.category === 'uploads' ? undefined : CHECKERBOARD_STYLE}
                  >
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
