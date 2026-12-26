/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Download,
  Inbox,
  Send,
  X,
} from 'lucide-react';
import type { CraftSuitePageId } from '../craftSuiteRegistry';
import type { HandoffReturnTo } from '../../../core/intentHandoffBus';
import { downloadBlobSafe } from '../../converter/utils/downloadBlobSafe';
import { useIsFinePointer } from '../../../hooks/useMediaQuery';

export interface CraftHandoffItem {
  readonly id: string;
  readonly targetAppId: CraftSuitePageId;
  readonly file?: File;
  readonly src?: string;
  readonly text?: string;
  readonly name: string;
  readonly mimeType?: string;
  readonly source?: string;
  readonly returnTo?: HandoffReturnTo;
}

export interface CraftHandoffTrayProps {
  readonly appId: CraftSuitePageId;
  readonly accentHex: string;
  readonly items: readonly CraftHandoffItem[];
  readonly isRtl?: boolean;
  readonly onDismissItem: (id: string) => void;
  readonly onClearAll: () => void;
  readonly onReturnToSource?: (returnTo: HandoffReturnTo) => void;
  readonly bridgeStatus?: 'unavailable' | 'connecting' | 'ready' | 'fallback';
  readonly itemDeliveryState?: Readonly<Record<string, 'pending' | 'sending' | 'sent' | 'fallback'>>;
  readonly onSendViaBridge?: (item: CraftHandoffItem) => void;
}

function isClipboardSupportedForItem(item: CraftHandoffItem): boolean {
  const mime = (item.mimeType || item.file?.type || '').toLowerCase();
  if (item.text) return true;
  if (mime.startsWith('image/') && !mime.includes('svg')) return true;
  if (mime.startsWith('text/') || mime === 'image/svg+xml') return true;
  return false;
}

export const CraftHandoffTray: React.FC<CraftHandoffTrayProps> = ({
  accentHex,
  items,
  isRtl = true,
  onDismissItem,
  onClearAll,
  onReturnToSource,
  bridgeStatus = 'unavailable',
  itemDeliveryState,
  onSendViaBridge,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const isFinePointer = useIsFinePointer();

  useEffect(() => {
    if (!statusMessage) return undefined;
    const id = window.setTimeout(() => setStatusMessage(null), 2600);
    return () => window.clearTimeout(id);
  }, [statusMessage]);

  if (items.length === 0) return null;

  const handleCopy = async (item: CraftHandoffItem) => {
    try {
      if (item.text) {
        await navigator.clipboard.writeText(item.text);
        setCopiedId(item.id);
        setStatusMessage(
          isRtl
            ? isFinePointer
              ? 'تم النسخ — اضغط Ctrl+V داخل المختبر'
              : 'تم النسخ إلى الحافظة'
            : isFinePointer
              ? 'Copied — press Ctrl+V in lab'
              : 'Copied to clipboard',
        );
        return;
      }
      let blob: Blob | null = item.file ?? null;
      if (!blob && item.src) {
        const res = await fetch(item.src);
        blob = await res.blob();
      }
      if (!blob) return;
      const mime = blob.type || item.mimeType || 'image/png';
      if (mime.startsWith('text/') || mime === 'image/svg+xml') {
        await navigator.clipboard.writeText(await blob.text());
      } else if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ [mime]: blob })]);
      } else {
        setStatusMessage(
          isRtl
            ? isFinePointer
              ? 'استخدم زر التنزيل ثم Ctrl+O داخل المختبر'
              : 'استخدم زر التنزيل لفتح الملف داخل المختبر'
            : isFinePointer
              ? 'Use Download then Ctrl+O in lab'
              : 'Use Download to open in lab',
        );
        return;
      }
      setCopiedId(item.id);
      setStatusMessage(
        isRtl
          ? isFinePointer
            ? 'تم النسخ — اضغط Ctrl+V داخل المختبر'
            : 'تم النسخ إلى الحافظة'
          : isFinePointer
            ? 'Copied — press Ctrl+V in lab'
            : 'Copied to clipboard',
      );
    } catch {
      setStatusMessage(
        isRtl
          ? isFinePointer
            ? 'تعذر النسخ — استخدم زر التنزيل ثم Ctrl+O'
            : 'تعذر النسخ — استخدم زر التنزيل'
          : isFinePointer
            ? 'Copy blocked — use Download then Ctrl+O'
            : 'Copy blocked — use Download',
      );
    }
  };

  const handleDownload = async (item: CraftHandoffItem) => {
    try {
      if (item.file) {
        downloadBlobSafe(item.file, item.name || item.file.name);
        return;
      }
      if (item.text) {
        const blob = new Blob([item.text], { type: item.mimeType || 'text/plain;charset=utf-8' });
        downloadBlobSafe(blob, item.name || 'handoff.txt');
        return;
      }
      if (item.src) {
        try {
          const res = await fetch(item.src);
          const blob = await res.blob();
          downloadBlobSafe(blob, item.name || 'handoff-asset');
        } catch {
          const a = document.createElement('a');
          a.href = item.src;
          a.download = item.name || 'handoff-asset';
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.click();
        }
      }
    } catch {
      setStatusMessage(isRtl ? 'تعذر تنزيل الملف' : 'Download failed');
    }
  };

  const anchorClass = `fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-3 ${
    isRtl ? 'right-3' : 'left-3'
  } z-40`;

  if (collapsed) {
    return (
      <div className={anchorClass}>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="inline-flex items-center gap-2 min-h-[44px] lg:min-h-[34px] px-3 rounded-full border border-white/15 bg-[#161616]/92 sm:backdrop-blur-md text-xs font-bold text-[#f5f1e8] shadow-2xl cursor-pointer"
        >
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accentHex }} />
          <Inbox className="w-3.5 h-3.5" />
          <span>{isRtl ? `ملفات واردة (${items.length})` : `Incoming (${items.length})`}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`${anchorClass} w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-white/15 bg-[#161616]/92 sm:backdrop-blur-md text-[#f5f1e8] shadow-2xl overflow-hidden`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accentHex }} />
          <span className="text-xs font-bold truncate">
            {isRtl ? `حوض النقل السريع (${items.length})` : `Handoff Tray (${items.length})`}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="px-2 py-1 rounded-lg text-[11px] text-white/70 hover:bg-white/10 cursor-pointer"
          >
            {isRtl ? 'تصغير' : 'Hide'}
          </button>
          <button
            type="button"
            onClick={onClearAll}
            aria-label={isRtl ? 'مسح الكل' : 'Clear all'}
            className="p-1.5 rounded-lg text-white/70 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="px-3 py-1.5 text-[11px] bg-white/5 border-b border-white/10 text-white/90">
          {statusMessage}
        </div>
      )}

      <div className="max-h-56 overflow-y-auto divide-y divide-white/10">
        {items.map((item) => {
          const canCopy = isClipboardSupportedForItem(item);
          const delivery = itemDeliveryState?.[item.id];
          const canDirectSend =
            bridgeStatus === 'ready' &&
            Boolean(onSendViaBridge) &&
            Boolean(item.file || item.text);
          const isCopied = copiedId === item.id;
          return (
            <div key={item.id} className="p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold truncate">{item.name}</span>
                <button
                  type="button"
                  onClick={() => onDismissItem(item.id)}
                  aria-label={isRtl ? 'إغلاق' : 'Dismiss'}
                  className="p-1 rounded text-white/60 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {canDirectSend && onSendViaBridge && (
                  <button
                    type="button"
                    onClick={() => onSendViaBridge(item)}
                    disabled={delivery === 'sending'}
                    className="inline-flex items-center gap-1.5 min-h-[36px] lg:min-h-[30px] px-2.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-[11px] font-bold text-emerald-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {delivery === 'sending'
                        ? isRtl ? 'جارٍ الإرسال...' : 'Sending...'
                        : delivery === 'sent'
                          ? isRtl ? 'تم الإرسال' : 'Sent'
                          : isRtl ? 'إرسال للمختبر' : 'Send to Lab'}
                    </span>
                  </button>
                )}
                {canCopy && (
                  <button
                    type="button"
                    onClick={() => void handleCopy(item)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] lg:min-h-[30px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold cursor-pointer"
                  >
                    {isCopied ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                    <span>
                      {isRtl
                        ? isFinePointer
                          ? 'نسخ (Ctrl+V)'
                          : 'نسخ'
                        : isFinePointer
                          ? 'Copy (Ctrl+V)'
                          : 'Copy'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDownload(item)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] lg:min-h-[30px] px-2.5 rounded-lg bg-white/15 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {isRtl
                      ? isFinePointer
                        ? 'تنزيل (Ctrl+O)'
                        : 'تنزيل'
                      : isFinePointer
                        ? 'Download (Ctrl+O)'
                        : 'Download'}
                  </span>
                </button>
                {item.returnTo && onReturnToSource && (
                  <button
                    type="button"
                    onClick={() => onReturnToSource(item.returnTo!)}
                    className="inline-flex items-center gap-1 min-h-[36px] lg:min-h-[30px] px-2 rounded-lg border border-white/15 text-[11px] text-white/85 hover:bg-white/10 cursor-pointer"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>{isRtl ? 'العودة للمصدر' : 'Return'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
