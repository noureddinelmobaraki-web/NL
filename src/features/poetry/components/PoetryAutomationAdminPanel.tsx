/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Pro Poetry Indexing, Archiving & Audio Automation Command Dashboard.
 * Strictly gated by `isAdmin(user?.email)` -> returns ZERO DOM for non-admins/guests.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Gauge,
  HardDrive,
  Layers,
  ListOrdered,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Save,
  Shield,
  SkipForward,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import type {
  PoetryAutomationLogItem,
  PoetryAutomationQueueItem,
  PoetryAutomationState,
  PoetryAutomationTelemetry,
} from '../../universalVault/universalVaultTypes';

type ActivityTab = 'completed' | 'queue';

interface AutomationApiPayload {
  ok?: boolean;
  state?: PoetryAutomationState;
  telemetry?: PoetryAutomationTelemetry;
  archivedCount?: number;
  totalTargetCount?: number;
  remainingCount?: number;
  progressPercent?: number;
  totalBytesArchived?: number;
  totalCharsArchived?: number;
  poemsPerMinute?: number;
  queuePreview?: PoetryAutomationQueueItem[];
  recentLogs?: PoetryAutomationLogItem[];
  serverNow?: number;
}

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

function formatBytesHuman(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatLogSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  return formatBytesHuman(bytes);
}

function formatArabicNumber(n?: number): string {
  if (!Number.isFinite(n)) return '0';
  return Math.max(0, Math.round(n || 0)).toLocaleString('ar-EG');
}

function formatPhaseAr(phase: PoetryAutomationState['phase']): string {
  switch (phase) {
    case 'running':
      return 'قيد الفهرسة والأرشفة';
    case 'cooldown':
      return 'مهلة التبريد النشطة';
    case 'waiting_daily_reset':
      return 'اكتملت الحصة اليومية — انتظار التجديد';
    case 'rate_limited_backoff':
      return 'تهدئة مؤقتة (Rate Limit)';
    case 'completed_catalog':
      return 'اكتمل فهرس القصائد بالكامل';
    default:
      return 'متوقف / جاهز للتشغيل';
  }
}

function deriveFallbackTelemetry(state: PoetryAutomationState | null): PoetryAutomationTelemetry {
  const logs = state?.recentLogs ?? [];
  const bytesSum = logs.reduce((acc, item) => acc + (item.sizeBytes ?? item.fileSizeBytes ?? 0), 0);
  const charsSum = logs.reduce((acc, item) => acc + (item.charCount ?? 0), 0);
  const archivedCount = state?.totalVerifiedArchived ?? 0;
  const totalTargetCount = Math.max(archivedCount, (state?.cursorIndex ?? 0) + 24, 60);
  const remainingCount = Math.max(0, totalTargetCount - archivedCount);
  const progressPercent = Number(
    Math.min(100, (archivedCount / Math.max(1, totalTargetCount)) * 100).toFixed(1),
  );
  return {
    archivedCount,
    totalTargetCount,
    remainingCount,
    progressPercent,
    totalBytesArchived: Math.max(state?.totalBytesArchived ?? 0, bytesSum),
    totalCharsArchived: Math.max(state?.totalCharsArchived ?? 0, charsSum),
    poemsPerMinute: 0,
    queuePreview: [],
    recentLogs: logs,
  };
}

export const PoetryAutomationAdminPanel: React.FC = () => {
  const auth = useAuthSessionOptional();
  const adminEmail = auth?.user?.email?.trim() || '';
  const canAdmin = isAdmin(adminEmail);

  const [expanded, setExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<ActivityTab>('completed');
  const [state, setState] = useState<PoetryAutomationState | null>(null);
  const [telemetry, setTelemetry] = useState<PoetryAutomationTelemetry | null>(null);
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

  const syncFromPayload = useCallback((payload: AutomationApiPayload) => {
    if (typeof payload.serverNow === 'number') {
      setServerOffsetMs(payload.serverNow - Date.now());
    }
    if (payload.state) {
      setState(payload.state);
      setDailyLimitInput(payload.state.dailyLimit);
      setCooldownInput(payload.state.cooldownSeconds);
      setResetHourInput(payload.state.resetUtcHour);
    }
    if (payload.telemetry) {
      setTelemetry(payload.telemetry);
    } else if (typeof payload.archivedCount === 'number') {
      setTelemetry({
        archivedCount: payload.archivedCount,
        totalTargetCount: payload.totalTargetCount ?? payload.archivedCount,
        remainingCount: payload.remainingCount ?? 0,
        progressPercent: payload.progressPercent ?? 0,
        totalBytesArchived: payload.totalBytesArchived ?? 0,
        totalCharsArchived: payload.totalCharsArchived ?? 0,
        poemsPerMinute: payload.poemsPerMinute ?? 0,
        queuePreview: Array.isArray(payload.queuePreview) ? payload.queuePreview : [],
        recentLogs: Array.isArray(payload.recentLogs)
          ? payload.recentLogs
          : payload.state?.recentLogs ?? [],
      });
    }
  }, []);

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
      const data = (await res.json()) as AutomationApiPayload;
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
        const data = (await res.json()) as AutomationApiPayload;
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
          body: JSON.stringify({ force, forceSingleStep: force }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as AutomationApiPayload;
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

  const metrics = useMemo(
    () => telemetry ?? deriveFallbackTelemetry(state),
    [telemetry, state],
  );

  const clampedPercent = Math.min(100, Math.max(0, metrics.progressPercent));

  if (!canAdmin) return null;

  return (
    <section
      dir="rtl"
      className="relative mx-auto mb-6 w-full max-w-6xl overflow-hidden rounded-3xl border border-amber-300/25 bg-[#0e0c14]/92 text-white shadow-[0_24px_80px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(251,191,36,0.14)] backdrop-blur-2xl"
      aria-label="مركز قيادة الأتمتة والفهرسة والأرشفة للشعر العربي"
    >
      {/* Ambient Obsidian-Gold Rim Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-amber-300/60 to-transparent"
      />

      {/* 1. Animated Golden Progress Header */}
      <div className="px-5 pt-5 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-300/35 bg-gradient-to-br from-amber-400/20 to-amber-600/10 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.16)]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-sm font-bold tracking-wide text-amber-100 sm:text-base">
                  مركز قيادة الفهرسة والأرشفة الشعرية في Hugging Face
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-amber-400/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 tabular-nums">
                  {clampedPercent.toFixed(1)}%
                </span>
                {state && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                      state.enabled
                        ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
                        : 'border-white/15 bg-white/[0.05] text-white/65'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        state.enabled ? 'animate-pulse bg-emerald-400' : 'bg-white/40'
                      }`}
                    />
                    {formatPhaseAr(state.phase)}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/65 tabular-nums">
                <span>
                  المؤرشف في HF:{' '}
                  <strong className="font-semibold text-amber-200">
                    {formatArabicNumber(metrics.archivedCount)}
                  </strong>
                </span>
                <span className="text-white/25">·</span>
                <span>
                  المتبقي:{' '}
                  <strong className="font-semibold text-white/90">
                    {formatArabicNumber(metrics.remainingCount)}
                  </strong>
                </span>
                <span className="text-white/25">·</span>
                <span>
                  الإجمالي:{' '}
                  <strong className="font-semibold text-white/90">
                    {formatArabicNumber(metrics.totalTargetCount)}
                  </strong>
                </span>
                {state && (
                  <>
                    <span className="text-white/25">·</span>
                    <span>
                      حصة اليوم: {formatArabicNumber(state.generatedTodayCount)}/
                      {formatArabicNumber(state.dailyLimit)}
                    </span>
                    <span className="text-white/25">·</span>
                    <span>المؤشر #{formatArabicNumber(state.cursorIndex)}</span>
                  </>
                )}
                {remainingMs > 0 && (
                  <>
                    <span className="text-white/25">·</span>
                    <span className="inline-flex items-center gap-1 font-mono text-amber-300">
                      <Clock className="h-3.5 w-3.5" />
                      {formatCountdown(remainingMs)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Primary Automation Control Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={savingConfig || !state}
              onClick={() => state && void updateConfig({ enabled: !state.enabled })}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                state?.enabled
                  ? 'border-emerald-400/40 bg-emerald-500/18 text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.16)] hover:bg-emerald-500/28'
                  : 'border-amber-300/45 bg-gradient-to-l from-amber-400/25 to-amber-500/15 text-amber-100 hover:from-amber-400/35 hover:to-amber-500/25'
              } disabled:opacity-50`}
            >
              {state?.enabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{state?.enabled ? 'إيقاف مؤقت' : 'تشغيل الأتمتة الكاملة'}</span>
            </button>

            <button
              type="button"
              disabled={stepping}
              onClick={() => void runSingleStep(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/30 bg-white/[0.05] px-3 py-2 text-xs font-medium text-amber-100 transition hover:border-amber-300/50 hover:bg-amber-400/12 disabled:opacity-50"
            >
              {stepping ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300" />
              ) : (
                <SkipForward className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span>تشغيل خطوة واحدة الآن</span>
            </button>

            <button
              type="button"
              onClick={() => setLiveLoop((v) => !v)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-medium transition ${
                liveLoop
                  ? 'border-sky-400/45 bg-sky-500/20 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.16)]'
                  : 'border-white/12 bg-white/[0.04] text-white/75 hover:bg-white/[0.09]'
              }`}
            >
              <Radio className={`h-3.5 w-3.5 ${liveLoop ? 'animate-pulse text-sky-300' : ''}`} />
              <span>{liveLoop ? 'التشغيل الحيّ مفعّل' : 'تشغيل حيّ'}</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchStatus()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs text-white/80 transition hover:border-amber-200/30 hover:bg-white/[0.09] hover:text-white disabled:opacity-50"
              title="تحديث الإحصائيات"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-amber-300' : ''}`} />
              <span className="hidden sm:inline">تحديث الإحصائيات</span>
            </button>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-2 text-xs text-white/75 transition hover:bg-white/[0.09] hover:text-white"
            >
              <span>{expanded ? 'طيّ' : 'التفاصيل'}</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Animated Golden Progress Bar */}
        <div className="mt-4">
          <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-amber-200/15 bg-black/50">
            <div
              className="relative h-full rounded-full bg-gradient-to-l from-amber-500 via-yellow-300 to-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.45)] transition-all duration-700 ease-out"
              style={{ width: `${Math.max(clampedPercent, metrics.archivedCount > 0 ? 2 : 0)}%` }}
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 animate-pulse bg-gradient-to-l from-white/0 via-white/30 to-white/0"
              />
            </div>
          </div>
        </div>

        {/* 2. 5-Card Live Telemetry Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {/* Card 1: Completion % */}
          <div className="rounded-2xl border border-amber-200/15 bg-white/[0.035] p-3.5 shadow-[inset_0_1px_0_rgba(251,191,36,0.08)] transition-colors duration-150 hover:border-amber-300/35 hover:bg-white/[0.055]">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>نسبة الإنجاز</span>
              <Gauge className="h-3.5 w-3.5 text-amber-300/85" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-amber-200 tabular-nums">
              {clampedPercent.toFixed(1)}%
            </div>
            <div className="mt-0.5 text-[10px] text-white/50">من إجمالي الفهرس المستهدف</div>
          </div>

          {/* Card 2: Archived / Remaining Poems */}
          <div className="rounded-2xl border border-amber-200/15 bg-white/[0.035] p-3.5 shadow-[inset_0_1px_0_rgba(251,191,36,0.08)] transition-colors duration-150 hover:border-amber-300/35 hover:bg-white/[0.055]">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>القصائد (مؤرشف / متبقي)</span>
              <BookOpen className="h-3.5 w-3.5 text-amber-300/85" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-white tabular-nums">
              <span className="text-emerald-300">{formatArabicNumber(metrics.archivedCount)}</span>
              <span className="mx-1 text-white/30">/</span>
              <span className="text-white/80">{formatArabicNumber(metrics.remainingCount)}</span>
            </div>
            <div className="mt-0.5 text-[10px] text-white/50 tabular-nums">
              الإجمالي: {formatArabicNumber(metrics.totalTargetCount)} قصيدة
            </div>
          </div>

          {/* Card 3: Total Archived Size */}
          <div className="rounded-2xl border border-amber-200/15 bg-white/[0.035] p-3.5 shadow-[inset_0_1px_0_rgba(251,191,36,0.08)] transition-colors duration-150 hover:border-amber-300/35 hover:bg-white/[0.055]">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>الحجم الإجمالي المؤرشف</span>
              <HardDrive className="h-3.5 w-3.5 text-amber-300/85" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-white tabular-nums" dir="ltr">
              <span className="inline-block w-full text-right text-amber-100">
                {formatBytesHuman(metrics.totalBytesArchived)}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-white/50">أرشيف Hugging Face الدائم</div>
          </div>

          {/* Card 4: Total Indexed Characters */}
          <div className="rounded-2xl border border-amber-200/15 bg-white/[0.035] p-3.5 shadow-[inset_0_1px_0_rgba(251,191,36,0.08)] transition-colors duration-150 hover:border-amber-300/35 hover:bg-white/[0.055]">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>إجمالي الأحرف المفهرسة</span>
              <FileText className="h-3.5 w-3.5 text-amber-300/85" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-white tabular-nums">
              {formatArabicNumber(metrics.totalCharsArchived)}
              <span className="mr-1 text-xs font-normal text-white/55">حرف</span>
            </div>
            <div className="mt-0.5 text-[10px] text-white/50">نصوص قصائد محققة</div>
          </div>

          {/* Card 5: Live Speed */}
          <div className="col-span-2 rounded-2xl border border-amber-200/15 bg-white/[0.035] p-3.5 shadow-[inset_0_1px_0_rgba(251,191,36,0.08)] transition-colors duration-150 hover:border-amber-300/35 hover:bg-white/[0.055] sm:col-span-1">
            <div className="flex items-center justify-between text-[11px] text-white/60">
              <span>سرعة الجلب والفهرسة</span>
              <Activity className="h-3.5 w-3.5 text-amber-300/85" />
            </div>
            <div className="mt-1.5 text-lg font-bold text-white tabular-nums">
              {metrics.poemsPerMinute > 0 ? metrics.poemsPerMinute.toFixed(1) : '0.0'}
              <span className="mr-1 text-xs font-normal text-white/55">قصيدة / د</span>
            </div>
            <div className="mt-0.5 text-[10px] text-white/50">
              {metrics.poemsPerMinute > 0 ? 'معدل حيّ من آخر العمليات' : 'في وضع السكون'}
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="mx-5 mb-4 rounded-xl border border-red-500/35 bg-red-500/12 px-3.5 py-2.5 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* 3. Expandable Inline Configuration & Dual-Tab Activity Console */}
      {expanded && (
        <div className="space-y-4 border-t border-amber-200/12 bg-black/20 px-5 py-4">
          {/* Inline Automation Settings Bar */}
          {state && (
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/8 bg-white/[0.025] p-3.5 sm:grid-cols-4">
              <label className="flex flex-col gap-1 text-[11px] text-white/65">
                <span>الحد اليومي (1–100)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={dailyLimitInput}
                  onChange={(e) => setDailyLimitInput(Number(e.target.value) || 20)}
                  className="rounded-xl border border-amber-200/15 bg-black/45 px-3 py-1.5 text-xs text-white tabular-nums focus:border-amber-300/50 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 text-[11px] text-white/65">
                <span>مهلة التبريد بالثواني (15–300)</span>
                <input
                  type="number"
                  min={15}
                  max={300}
                  value={cooldownInput}
                  onChange={(e) => setCooldownInput(Number(e.target.value) || 45)}
                  className="rounded-xl border border-amber-200/15 bg-black/45 px-3 py-1.5 text-xs text-white tabular-nums focus:border-amber-300/50 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 text-[11px] text-white/65">
                <span>ساعة التجديد اليومي (UTC 0–23)</span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={resetHourInput}
                  onChange={(e) => setResetHourInput(Number(e.target.value) || 0)}
                  className="rounded-xl border border-amber-200/15 bg-black/45 px-3 py-1.5 text-xs text-white tabular-nums focus:border-amber-300/50 focus:outline-none"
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
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/30 bg-amber-400/12 px-3 py-2 text-xs font-semibold text-amber-100 transition hover:border-amber-300/50 hover:bg-amber-400/20 disabled:opacity-50"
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
          )}

          {state?.lastError && (
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
              آخر ملاحظة: {state.lastError}
            </div>
          )}

          {/* Dual-Tab Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl border border-amber-200/15 bg-black/35 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('completed')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === 'completed'
                    ? 'bg-amber-400/20 text-amber-100 shadow-inner'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>السجل المكتمل (مؤرشف في HF)</span>
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums">
                  {formatArabicNumber(metrics.recentLogs.length)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === 'queue'
                    ? 'bg-amber-400/20 text-amber-100 shadow-inner'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <ListOrdered className="h-3.5 w-3.5" />
                <span>طابور الانتظار القادم ({formatArabicNumber(metrics.remainingCount)})</span>
              </button>
            </div>
          </div>

          {/* Tab 1: Completed / Recent Logs Table */}
          {activeTab === 'completed' ? (
            <div className="overflow-x-auto rounded-2xl border border-amber-200/15 bg-black/35">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-white/10 bg-white/[0.03] text-[11px] text-amber-100/70">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">القصيدة</th>
                    <th className="px-3.5 py-2.5 font-medium">الشاعر</th>
                    <th className="px-3.5 py-2.5 font-medium">الحالة</th>
                    <th className="px-3.5 py-2.5 font-medium">الأحرف</th>
                    <th className="px-3.5 py-2.5 font-medium">الحجم</th>
                    <th className="px-3.5 py-2.5 font-medium">الوقت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {metrics.recentLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3.5 py-7 text-center text-white/45">
                        لا توجد عمليات أرشفة مسجلة بعد — اضغط «تشغيل خطوة واحدة الآن» أو «تشغيل الأتمتة الكاملة».
                      </td>
                    </tr>
                  ) : (
                    metrics.recentLogs.slice(0, 20).map((log, idx) => {
                      const bytes = log.sizeBytes ?? log.fileSizeBytes;
                      const ts = log.timestamp ?? log.ts;
                      return (
                        <tr key={`${log.poemId}-${ts}-${idx}`} className="transition hover:bg-amber-400/[0.04]">
                          <td className="max-w-[220px] truncate px-3.5 py-2.5 font-medium text-white">
                            {log.title}
                          </td>
                          <td className="max-w-[150px] truncate px-3.5 py-2.5 text-white/70">
                            {log.poetName}
                          </td>
                          <td className="px-3.5 py-2.5">
                            {log.status === 'generated_verified' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-300">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                مؤرشف ومُتحقق في HF
                              </span>
                            ) : log.status === 'skipped_existing' ? (
                              <span className="text-white/55">مؤرشفة مسبقاً</span>
                            ) : log.status === 'rate_limited' ? (
                              <span className="text-amber-300">انتظار التبريد (Rate Limit)</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-red-300">
                                <AlertCircle className="h-3.5 w-3.5" />
                                فشل {log.detail ? `(${log.detail.slice(0, 42)})` : ''}
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-white/65 tabular-nums">
                            {log.charCount && log.charCount > 0
                              ? `${formatArabicNumber(log.charCount)} حرف`
                              : '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-white/65 tabular-nums">
                            {formatLogSize(bytes)}
                          </td>
                          <td className="px-3.5 py-2.5 text-white/50 tabular-nums">
                            {new Date(ts).toLocaleTimeString('ar-EG', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            /* Tab 2: Upcoming Queue Preview Table */
            <div className="overflow-x-auto rounded-2xl border border-amber-200/15 bg-black/35">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-white/10 bg-white/[0.03] text-[11px] text-amber-100/70">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium">#</th>
                    <th className="px-3.5 py-2.5 font-medium">القصيدة القادمة</th>
                    <th className="px-3.5 py-2.5 font-medium">الشاعر</th>
                    <th className="px-3.5 py-2.5 font-medium">العصر</th>
                    <th className="px-3.5 py-2.5 font-medium">الأحرف التقديرية</th>
                    <th className="px-3.5 py-2.5 font-medium">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {metrics.queuePreview.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3.5 py-7 text-center text-white/45">
                        لا توجد قصائد متبقية في طابور الانتظار المحلي حالياً.
                      </td>
                    </tr>
                  ) : (
                    metrics.queuePreview.map((item) => (
                      <tr
                        key={`${item.index}-${item.poemId ?? item.title}`}
                        className="transition hover:bg-amber-400/[0.04]"
                      >
                        <td className="px-3.5 py-2.5 font-mono text-amber-300/80 tabular-nums">
                          #{item.index}
                        </td>
                        <td className="max-w-[230px] truncate px-3.5 py-2.5 font-medium text-white">
                          {item.title}
                        </td>
                        <td className="max-w-[150px] truncate px-3.5 py-2.5 text-white/75">
                          {item.poetName}
                        </td>
                        <td className="px-3.5 py-2.5 text-white/55">
                          {item.eraName || 'التراث العربي'}
                        </td>
                        <td className="px-3.5 py-2.5 text-white/65 tabular-nums">
                          ~{formatArabicNumber(item.estimatedChars)} حرف
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/25 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200">
                            في طابور الأرشفة
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
