/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Non-intrusive auto-dismissing toast shown when the quota guard closes an idle/media-preempted call.
 */

import { memo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Phone, X } from 'lucide-react';
import { useAppNavigation } from '../../context/AppContext';
import { useCallSessionStore } from './callSessionLite';

const AUTO_DISMISS_MS = 8000;

export const CallAutoEndToast = memo(function CallAutoEndToast() {
  const { isCallOpen } = useAppNavigation();
  const autoEndNotice = useCallSessionStore((s) => s.autoEndNotice);
  const dismissAutoEndNotice = useCallSessionStore((s) => s.dismissAutoEndNotice);
  const startCall = useCallSessionStore((s) => s.startCall);

  useEffect(() => {
    if (!autoEndNotice) return;
    const timer = window.setTimeout(() => {
      dismissAutoEndNotice();
    }, AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [autoEndNotice, dismissAutoEndNotice]);

  if (!autoEndNotice || typeof document === 'undefined') return null;

  return createPortal(
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-[var(--nl-z-call-auto-end-toast,2147483625)] w-[min(92vw,420px)] pointer-events-auto"
    >
      <div className="rounded-2xl bg-neutral-950/92 text-white border border-white/15 sm:backdrop-blur-xl shadow-[0_18px_48px_rgba(0,0,0,0.45)] px-3.5 py-3 flex items-center justify-between gap-2.5">
        <p className="text-xs leading-snug text-neutral-100 flex-1">
          {autoEndNotice.message}
        </p>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              dismissAutoEndNotice();
              void startCall({ startFloating: !isCallOpen });
            }}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white text-neutral-950 hover:bg-neutral-200 text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
            <span>إعادة الاتصال</span>
          </button>

          <button
            type="button"
            onClick={dismissAutoEndNotice}
            aria-label="إغلاق الإشعار"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-neutral-200 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
});
