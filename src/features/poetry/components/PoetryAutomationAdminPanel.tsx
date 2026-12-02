/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Daily Quota-Aware Poetry TTS Automation Control Panel.
 * Strictly gated by `isAdmin(user?.email)` -> returns ZERO DOM for non-admins/guests.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Save,
  Shield,
  SkipForward,
  AlertCircle,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthOptional } from '../../../context/AuthContext';
import { WORKER_STUDIO_BASE } from '../../sub/audioChunker';
import type { PoetryAutomationState } from '../../universalVault/universalVaultTypes';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatLogSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatPhaseAr(phase: PoetryAutomationState['phase']): string {
  switch (phase) {
    case 'running':
      return 'قيد التوليد';
    case 'cooldown':
      return 'انتظار التبريد';
    case 'waiting_daily_reset':
      return 'اكتملت الحصة اليومية — انتظار التجديد';
    case 'rate_limited_backoff':
      return 'تهدئة مؤقتة (Rate Limit)';
    case 'completed_catalog':
      return 'اكتمل فهرس القصائد';
    default:
      return 'متوقف / جاهز';
  }
}

export const PoetryAutomationAdminPanel: React.FC = () => {
  const auth = useAuthOptional();
  const adminEmail = auth?.user?.email?.trim() || '';
  const canAdmin = isAdmin(adminEmail);

  const [expanded, setExpanded] = useState(false);
  const [state, setState] = useState<PoetryAutomationState | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);
  const [stepping, setStepping] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [liveLoop, setLiveLoop] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable config inputs
  const [dailyLimitInput, setDailyLimitInput] = useState(20);
  const [cooldownInput, setCooldownInput] = useState(45);
  const [resetHourInput, setResetHourInput] = useState(0);

  const stepInFlightRef = useRef(false);

  const syncFromPayload = useCallback(
    (payload: { state?: PoetryAutomationState; serverNow?: number }) => {
      if (typeof payload.serverNow === 'number') {
        setServerOffsetMs(payload.serverNow - Date.now());
      }
      if (payload.state) {
        setState(payload.state);
        setDailyLimitInput(payload.state.dailyLimit);
        setCooldownInput(payload.state.cooldownSeconds);
        setResetHourInput(payload.state.resetUtcHour);
      }
    },
    [],
  );

  const fetchStatus = useCallback(async () => {
    if (!canAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${WORKER_STUDIO_BASE}/poetry/admin/automation/status`, {
        method: 'GET',
        headers: { 'X-NL-Admin-Email': adminEmail },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        ok?: boolean;
        state?: PoetryAutomationState;
        serverNow?: number;
      };
      syncFromPayload(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر قراءة حالة الأتمتة');
    } finally {
      setLoading(false);
    }
  }, [canAdmin, adminEmail, syncFromPayload]);

  const updateConfig = useCallback(
    async (patch: {
      enabled?: boolean;
      dailyLimit?: number;
      cooldownSeconds?: number;
      resetUtcHour?: number;
    }) => {
      if (!canAdmin) return;
      setSavingConfig(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`${WORKER_STUDIO_BASE}/poetry/admin/automation/config`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-NL-Admin-Email': adminEmail,
          },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          ok?: boolean;
          state?: PoetryAutomationState;
          serverNow?: number;
        };
        syncFromPayload(data);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ الإعدادات');
      } finally {
        setSavingConfig(false);
      }
    },
    [canAdmin, adminEmail, syncFromPayload],
  );

  const runSingleStep = useCallback(
    async (force = false) => {
      if (!canAdmin || stepInFlightRef.current) return;
      stepInFlightRef.current = true;
      setStepping(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`${WORKER_STUDIO_BASE}/poetry/admin/automation/step`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-NL-Admin-Email': adminEmail,
          },
          body: JSON.stringify({ force }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          ok?: boolean;
          state?: PoetryAutomationState;
          serverNow?: number;
        };
        syncFromPayload(data);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر تنفيذ خطوة الأتمتة');
      } finally {
        stepInFlightRef.current = false;
        setStepping(false);
      }
    },
    [canAdmin, adminEmail, syncFromPayload],
  );

  useEffect(() => {
    if (canAdmin) {
      void fetchStatus();
    }
  }, [canAdmin, fetchStatus]);

  // 1-second live countdown ticker
  useEffect(() => {
    if (!canAdmin) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [canAdmin]);

  const syncedNow = nowTick + serverOffsetMs;
  const targetCountdownAt =
    state?.phase === 'waiting_daily_reset'
      ? state.nextDailyResetAt
      : state?.nextAllowedRunAt ?? null;
  const remainingMs = targetCountdownAt ? Math.max(0, targetCountdownAt - syncedNow) : 0;

  // Live loop while page is open: fires `/step` automatically when countdown reaches 0
  useEffect(() => {
    if (!canAdmin || !liveLoop || !state?.enabled) return;
    if (state.phase === 'completed_catalog') return;
    if (remainingMs > 0 || stepping) return;
    void runSingleStep(false);
  }, [canAdmin, liveLoop, state, remainingMs, stepping, runSingleStep]);

  if (!canAdmin) return null;

  return (
    <section
      dir="rtl"
      className="mx-auto mb-5 w-full max-w-6xl rounded-2xl border border-amber-400/25 bg-[#12101a]/90 text-white shadow-xl backdrop-blur-xl"
      aria-label="لوحة الأتمتة الصوتية اليومية للشعر"
    >
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/15 text-amber-300">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-amber-200">
                الأتمتة اليومية لإلقاء الشعر (للمسؤول فقط)
              </span>
              {state && (
                <span className="text-[11px] text-white/60 tabular-nums">
                  اليوم: {state.generatedTodayCount}/{state.dailyLimit} · متجاوزة:{' '}
                  {state.skippedTodayCount} · المؤرشف في HF: {state.totalVerifiedArchived} · المؤشر
                  #{state.cursorIndex}
                </span>
              )}
            </div>
            {state && (
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-white/50 tabular-nums">
                <span>الحالة: {formatPhaseAr(state.phase)}</span>
                {remainingMs > 0 && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-mono text-amber-300">
                      <Clock className="h-3 w-3" />
                      {formatCountdown(remainingMs)}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={savingConfig || !state}
            onClick={() => state && void updateConfig({ enabled: !state.enabled })}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              state?.enabled
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                : 'border-white/15 bg-white/8 text-white/80 hover:bg-white/15'
            }`}
          >
            {state?.enabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{state?.enabled ? 'إيقاف مؤقت' : 'تفعيل الأتمتة'}</span>
          </button>

          <button
            type="button"
            disabled={stepping}
            onClick={() => void runSingleStep(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50"
          >
            {stepping ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SkipForward className="h-3.5 w-3.5" />
            )}
            <span>تشغيل خطوة واحدة الآن</span>
          </button>

          <button
            type="button"
            onClick={() => setLiveLoop((v) => !v)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              liveLoop
                ? 'border-sky-400/40 bg-sky-500/20 text-sky-200'
                : 'border-white/12 bg-white/6 text-white/75 hover:bg-white/12'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>{liveLoop ? 'التشغيل الحيّ مفعّل' : 'تشغيل حيّ'}</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchStatus()}
            disabled={loading}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-white/75 transition hover:bg-white/12 hover:text-white"
            title="تحديث"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-white/12 bg-white/6 px-2.5 py-1.5 text-xs text-white/80 transition hover:bg-white/12"
          >
            <span>{expanded ? 'طيّ' : 'الإعدادات والسجل'}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mx-4 mb-3 rounded-lg border border-red-500/30 bg-red-500/12 px-3 py-2 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Expanded Configuration & Live Log Table */}
      {expanded && state && (
        <div className="space-y-4 border-t border-white/10 px-4 py-4">
          {/* Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="flex flex-col gap-1 text-xs text-white/70">
              <span>الحد اليومي (1–100)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={dailyLimitInput}
                onChange={(e) => setDailyLimitInput(Number(e.target.value) || 20)}
                className="rounded-lg border border-white/12 bg-black/40 px-3 py-1.5 text-xs text-white tabular-nums focus:border-amber-400/50 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-white/70">
              <span>مهلة التبريد بالثواني (15–300)</span>
              <input
                type="number"
                min={15}
                max={300}
                value={cooldownInput}
                onChange={(e) => setCooldownInput(Number(e.target.value) || 45)}
                className="rounded-lg border border-white/12 bg-black/40 px-3 py-1.5 text-xs text-white tabular-nums focus:border-amber-400/50 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-white/70">
              <span>ساعة التجديد اليومي (UTC 0–23)</span>
              <input
                type="number"
                min={0}
                max={23}
                value={resetHourInput}
                onChange={(e) => setResetHourInput(Number(e.target.value) || 0)}
                className="rounded-lg border border-white/12 bg-black/40 px-3 py-1.5 text-xs text-white tabular-nums focus:border-amber-400/50 focus:outline-none"
              />
            </label>

            <div className="flex items-end">
              <button
                type="button"
                disabled={savingConfig}
                onClick={() =>
                  void updateConfig({
                    dailyLimit: dailyLimitInput,
                    cooldownSeconds: cooldownInput,
                    resetUtcHour: resetHourInput,
                  })
                }
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/18 disabled:opacity-50"
              >
                {savingConfig ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>حفظ الإعدادات</span>
              </button>
            </div>
          </div>

          {state.lastError && (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              آخر ملاحظة: {state.lastError}
            </div>
          )}

          {/* Recent Logs Table */}
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/30">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-white/10 bg-white/[0.03] text-[11px] text-white/55">
                <tr>
                  <th className="px-3 py-2 font-medium">القصيدة</th>
                  <th className="px-3 py-2 font-medium">الشاعر</th>
                  <th className="px-3 py-2 font-medium">الحالة</th>
                  <th className="px-3 py-2 font-medium">الحجم</th>
                  <th className="px-3 py-2 font-medium">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {state.recentLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-white/45">
                      لا توجد عمليات مسجلة بعد.
                    </td>
                  </tr>
                ) : (
                  state.recentLogs.slice(0, 15).map((log, idx) => (
                    <tr key={`${log.poemId}-${log.ts}-${idx}`} className="hover:bg-white/[0.03]">
                      <td className="max-w-[200px] truncate px-3 py-2 font-medium text-white">
                        {log.title}
                      </td>
                      <td className="max-w-[140px] truncate px-3 py-2 text-white/65">
                        {log.poetName}
                      </td>
                      <td className="px-3 py-2">
                        {log.status === 'generated_verified' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            تم التوليد والتحقق في HF
                          </span>
                        ) : log.status === 'skipped_existing' ? (
                          <span className="text-white/55">موجودة مسبقاً</span>
                        ) : log.status === 'rate_limited' ? (
                          <span className="text-amber-300">انتظار التبريد (Rate Limit)</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-300">
                            <AlertCircle className="h-3.5 w-3.5" />
                            فشل {log.detail ? `(${log.detail.slice(0, 48)})` : ''}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-white/60 tabular-nums">
                        {formatLogSize(log.fileSizeBytes)}
                      </td>
                      <td className="px-3 py-2 text-white/50 tabular-nums">
                        {new Date(log.ts).toLocaleTimeString('ar-EG', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
