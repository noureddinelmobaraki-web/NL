/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Smart Cloud Runner Pre-Warm Standby Pill.
 * Shared across `/converter` and `/sub`. Strictly hidden for non-admin users
 * and NEVER auto-triggered on page load — activates only on explicit Admin click.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Flame, Loader2, Square, Zap } from 'lucide-react';
import {
  type CloudWarmSession,
  clearWarmSession,
  fetchCloudRunnerWarmStatus,
  readStoredWarmSession,
  startCloudRunnerWarm,
  stopCloudRunnerWarm,
  subscribeWarmSession,
} from '../utils/cloudRunnerWarmClient';

interface AdminCloudPrewarmPillProps {
  isAdminUser: boolean;
  compact?: boolean;
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const AdminCloudPrewarmPill: React.FC<AdminCloudPrewarmPillProps> = ({
  isAdminUser,
  compact = false,
}) => {
  const [session, setSession] = useState<CloudWarmSession | null>(() =>
    isAdminUser ? readStoredWarmSession() : null,
  );
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [isStarting, setIsStarting] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync across tabs/routes (/sub <-> /converter)
  useEffect(() => {
    if (!isAdminUser) return;
    const sync = () => setSession(readStoredWarmSession());
    sync();
    return subscribeWarmSession(sync);
  }, [isAdminUser]);

  // Countdown tick
  useEffect(() => {
    if (!isAdminUser || !session) {
      setRemainingSec(0);
      return;
    }
    const updateTick = () => {
      const expMs = Date.parse(session.expiresAt);
      const rem = Number.isFinite(expMs) ? Math.max(0, Math.floor((expMs - Date.now()) / 1000)) : 0;
      setRemainingSec(rem);
      if (rem <= 0) {
        clearWarmSession();
        setSession(null);
      }
    };
    updateTick();
    const timer = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(timer);
  }, [isAdminUser, session]);

  // Poll backend status only when an explicit warm slot is active
  useEffect(() => {
    if (!isAdminUser || !session) return;
    if (session.state !== 'warming' && session.state !== 'ready' && session.state !== 'busy') {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetchCloudRunnerWarmStatus(session.warmId);
        if (cancelled) return;
        if (res.state === 'expired' || res.state === 'stopped' || res.state === 'failed') {
          setSession(null);
        } else {
          setSession({
            warmId: res.warmId,
            state: res.state,
            expiresAt: res.expiresAt || session.expiresAt,
            stage: res.stage,
          });
        }
      } catch {
        // Keep current optimistic state on transient poll hiccup
      }
    };

    const intervalMs = session.state === 'warming' ? 3500 : 12000;
    const timer = window.setInterval(poll, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isAdminUser, session?.warmId, session?.state]);

  const handleStartWarm = useCallback(async () => {
    if (isStarting) return;
    setErrorMsg(null);
    setIsStarting(true);
    try {
      const res = await startCloudRunnerWarm(600);
      setSession({
        warmId: res.warmId,
        state: res.state || 'warming',
        expiresAt: res.expiresAt || new Date(Date.now() + 600_000).toISOString(),
        stage: res.stage,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تفعيل وضع الاستعداد.');
    } finally {
      setIsStarting(false);
    }
  }, [isStarting]);

  const handleStopWarm = useCallback(async () => {
    if (!session || isStopping) return;
    setErrorMsg(null);
    setIsStopping(true);
    try {
      await stopCloudRunnerWarm(session.warmId);
      setSession(null);
    } catch {
      clearWarmSession();
      setSession(null);
    } finally {
      setIsStopping(false);
    }
  }, [session, isStopping]);

  if (!isAdminUser) {
    return null;
  }

  const isActive =
    session && (session.state === 'warming' || session.state === 'ready' || session.state === 'busy');

  return (
    <div className="inline-flex items-center gap-1.5" dir="rtl">
      {!isActive ? (
        <button
          type="button"
          onClick={handleStartWarm}
          disabled={isStarting}
          title="تجهيز السيرفر السحابي مسبقاً (للمشرف فقط — يبدأ فقط عند الضغط)"
          className={`inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] text-zinc-200 transition hover:border-white/30 hover:bg-white/[0.08] disabled:opacity-50 ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          } font-medium`}
        >
          {isStarting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
          ) : (
            <Flame className="h-3.5 w-3.5 text-amber-300" />
          )}
          <span>{isStarting ? 'جاري التجهيز...' : 'تجهيز السيرفر السحابي'}</span>
        </button>
      ) : (
        <div
          className={`inline-flex items-center gap-2 rounded-full border ${
            session.state === 'ready'
              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100'
              : session.state === 'busy'
                ? 'border-sky-400/35 bg-sky-500/10 text-sky-100'
                : 'border-amber-400/35 bg-amber-500/10 text-amber-100'
          } ${compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'} font-medium`}
        >
          {session.state === 'ready' ? (
            <Zap className="h-3.5 w-3.5 text-emerald-300" />
          ) : (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          <span>
            {session.state === 'ready'
              ? `السيرفر جاهز (${formatCountdown(remainingSec)})`
              : session.state === 'busy'
                ? 'قيد تنفيذ مهمة فورية'
                : `جاري التدفئة (${formatCountdown(remainingSec)})`}
          </span>
          <button
            type="button"
            onClick={handleStopWarm}
            disabled={isStopping}
            title="إيقاف وضع الاستعداد فوراً"
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2 py-0.5 text-[10px] text-white/80 transition hover:bg-red-500/20 hover:text-red-200 disabled:opacity-40"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
            <span>{isStopping ? '...' : 'إيقاف'}</span>
          </button>
        </div>
      )}
      {errorMsg && (
        <span className="max-w-[180px] truncate text-[10px] text-red-300" title={errorMsg}>
          {errorMsg}
        </span>
      )}
    </div>
  );
};
