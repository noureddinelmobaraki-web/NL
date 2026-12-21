/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Clean, zero-leakage User History Drawer (`السجل`).
 * Regular users & guests only see their own active items and can download, re-open,
 * or delete (Soft-Delete ONLY) items without any backend/storage jargon.
 */

import React, { useEffect } from 'react';
import {
  Clock,
  Download,
  ExternalLink,
  FileAudio,
  FileImage,
  FileText,
  History,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useUniversalHistory } from '../useUniversalHistory';
import type {
  UniversalVaultCategory,
  UniversalVaultRecord,
  UniversalVaultTool,
} from '../universalVaultTypes';

export interface UserHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  category: UniversalVaultCategory | 'all';
  tool?: UniversalVaultTool;
  title?: string;
  emptyMessage?: string;
  onSelectItem?: (item: UniversalVaultRecord) => void;
}

function formatSizeAr(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimeAr(ts: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function isImageRecord(item: UniversalVaultRecord): boolean {
  const mime = (item.mimeType || '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  if (item.category === 'images' && item.fileUrl) return true;
  return Boolean(item.filePath && /\.(png|jpe?g|webp|gif|avif)$/i.test(item.filePath));
}

function isAudioRecord(item: UniversalVaultRecord): boolean {
  const mime = (item.mimeType || '').toLowerCase();
  if (mime.startsWith('audio/')) return true;
  if (item.category === 'tts' && item.fileUrl) return true;
  return Boolean(item.filePath && /\.(wav|mp3|ogg|m4a|webm)$/i.test(item.filePath));
}

export const UserHistoryDrawer: React.FC<UserHistoryDrawerProps> = ({
  open,
  onClose,
  category,
  tool,
  title = 'السجل',
  emptyMessage = 'لا توجد عناصر محفوظة في السجل بعد.',
  onSelectItem,
}) => {
  const { items, loading, refresh, deleteItem } = useUniversalHistory({
    category,
    tool,
    limit: 60,
    autoLoad: false,
  });

  useEffect(() => {
    if (open) {
      void refresh();
    }
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[130] flex justify-end bg-black/60 backdrop-blur-sm"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="flex h-[100dvh] lg:h-full w-full max-w-md flex-col max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[env(safe-area-inset-bottom,0px)] border-r border-white/12 bg-[#0d0f16]/95 text-white shadow-2xl backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/8 text-white/90">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">{title}</h2>
              <p className="text-xs text-white/55 tabular-nums">
                {loading ? 'جاري التحميل...' : `${items.length} عنصر`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              className="flex h-11 w-11 lg:h-8 lg:w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/75 transition hover:bg-white/12 hover:text-white disabled:opacity-50"
              title="تحديث"
              aria-label="تحديث السجل"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 lg:h-8 lg:w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/75 transition hover:bg-white/12 hover:text-white"
              title="إغلاق"
              aria-label="إغلاق السجل"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {loading && items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-white/60">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-xs">جاري تحميل السجل...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-6 py-14 text-center">
              <Clock className="h-7 w-7 text-white/35" />
              <p className="text-sm text-white/65">{emptyMessage}</p>
            </div>
          ) : (
            items.map((item) => {
              const showImg = isImageRecord(item) && Boolean(item.fileUrl);
              const showAudio = isAudioRecord(item) && Boolean(item.fileUrl);
              const sizeStr = formatSizeAr(item.fileSizeBytes);
              const timeStr = formatTimeAr(item.createdAt);

              return (
                <article
                  key={`${item.category}:${item.id}`}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 transition hover:border-white/18 hover:bg-white/[0.06]"
                >
                  <div className="flex items-start gap-3">
                    {showImg ? (
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/40">
                        <img
                          src={item.fileUrl}
                          alt={item.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/6 text-white/70">
                        {showAudio ? (
                          <FileAudio className="h-5 w-5" />
                        ) : item.category === 'images' ? (
                          <FileImage className="h-5 w-5" />
                        ) : (
                          <FileText className="h-5 w-5" />
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-medium text-white">
                        {item.title || 'عنصر محفوظ'}
                      </h3>
                      {item.summary && (
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-white/60">
                          {item.summary}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-white/45 tabular-nums">
                        {timeStr && <span>{timeStr}</span>}
                        {timeStr && sizeStr && <span>·</span>}
                        {sizeStr && <span>{sizeStr}</span>}
                      </div>
                    </div>
                  </div>

                  {showAudio && item.fileUrl && (
                    <div className="mt-3">
                      <audio
                        controls
                        preload="none"
                        src={item.fileUrl}
                        className="h-9 w-full rounded-lg opacity-90"
                      />
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-end gap-2 border-t border-white/8 pt-2.5">
                    {onSelectItem && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectItem(item);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-white/90 transition hover:bg-white/14"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>فتح</span>
                      </button>
                    )}

                    {item.fileUrl && (
                      <a
                        href={item.fileUrl}
                        download
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-white/90 transition hover:bg-white/14"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>تنزيل</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => void deleteItem(item)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
                      title="حذف"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
