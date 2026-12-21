/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Compact, always-visible floating Live Action HUD pill for NL Live Voice Call.
 * Shows real-time site-control progress (`running` -> `done` / `error`) both on
 * `/NL/call` and while floating over any other page.
 */

import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { isCallPhaseActive, useCallSessionStore } from './callSessionStore';

export function CallActionHud() {
  const phase = useCallSessionStore((s) => s.phase);
  const actionHud = useCallSessionStore((s) => s.actionHud);
  const clearActionHud = useCallSessionStore((s) => s.clearActionHud);

  if (!isCallPhaseActive(phase) || !actionHud) {
    return null;
  }

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      data-nl-action-hud={actionHud.status}
      className="fixed top-[calc(env(safe-area-inset-top,0px)+64px)] sm:top-5 left-1/2 -translate-x-1/2 z-[9998] pointer-events-none px-4 max-w-[92vw]"
    >
      <div className="bg-neutral-950/82 sm:bg-neutral-950/80 sm:backdrop-blur-xl border border-amber-200/20 text-amber-50 rounded-full px-4 py-2 shadow-2xl flex items-center gap-2.5 text-xs font-medium">
        {actionHud.status === 'running' && (
          <span className="relative flex items-center justify-center shrink-0">
            <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin" aria-hidden="true" />
          </span>
        )}
        {actionHud.status === 'done' && (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
        )}
        {actionHud.status === 'error' && (
          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
        )}

        <span className="truncate max-w-[68vw] sm:max-w-[360px] leading-snug">
          {actionHud.label}
        </span>

        <button
          type="button"
          onClick={clearActionHud}
          aria-label="إغلاق إشعار الإجراء"
          className="pointer-events-auto -ml-1 w-5 h-5 rounded-full flex items-center justify-center text-amber-100/60 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default CallActionHud;
