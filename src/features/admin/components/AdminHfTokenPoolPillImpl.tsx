/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stealth Admin-Only Live Hugging Face ZeroGPU Token Pool Monitor (lazy implementation).
 * - Immediately returns `null` (ZERO DOM, ZERO network requests) for non-admins.
 * - Never displays or receives raw HF token strings or token prefixes.
 * - Renders its lightweight dark translucent glass inspector via React Portal.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';

export interface AdminHfPoolSlotTelemetry {
  index: number;
  envName: string;
  slotLabel: string;
  status: 'active' | 'queued' | 'cooldown';
  inFlight: number;
  requestsTotal: number;
  successCount: number;
  quotaHits: number;
  cooldownRemainingSec: number;
  lastUsedAt: number;
}

export interface AdminHfPoolStatusPayload {
  ok: boolean;
  totalTokens: number;
  healthyCount: number;
  cooldownCount: number;
  activeSlotLabel: string;
  activeSlotNumber: number;
  activeEnvName: string;
  nextQueuedSlotLabel: string | null;
  nextQueuedEnvName: string | null;
  anonymousFallbackActive: boolean;
  maxConcurrentPerToken?: number;
  checkedAt: number;
  resetClearedCount?: number;
  slots: AdminHfPoolSlotTelemetry[];
}

export interface AdminHfTokenPoolPillProps {
  className?: string;
}

function buildAdminRequestHeaders(adminEmail: string): Record<string, string> {
  const headers: Record<string, string> = {
    'X-NL-Admin-Email': adminEmail,
  };

  let token = '';
  try {
    const envToken = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env?.VITE_ADMIN_AUDIO_TOKEN;
    if (envToken && envToken.trim()) {
      token = envToken.trim();
    } else if (typeof window !== 'undefined') {
      token = (window.localStorage.getItem('nl_admin_token') || '').trim();
    }
  } catch {
    // ignore storage access errors
  }

  if (token) {
    headers['X-NL-Admin-Token'] = token;
  }

  return headers;
}

function formatCooldownRemainingAr(seconds: number): string {
  const safeSec = Math.max(0, Math.round(seconds));
  if (safeSec <= 0) return '0ث';
  if (safeSec < 60) return `${safeSec}ث`;
  const totalMinutes = Math.ceil(safeSec / 60);
  if (totalMinutes < 60) return `${totalMinutes}د`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}س ${mins}د` : `${hours}س`;
}

function formatLastUsedAr(timestampMs: number, nowMs: number): string {
  if (!timestampMs || timestampMs <= 0) return 'لم يُستخدم بعد';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 10) return 'الآن';
  if (diffSec < 60) return `منذ ${diffSec}ث`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin}د`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `منذ ${diffHours}س`;
  try {
    return new Date(timestampMs).toLocaleTimeString('ar-MA', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'سابقاً';
  }
}

export const AdminHfTokenPoolPillImpl: React.FC<AdminHfTokenPoolPillProps> = ({
  className = '',
}) => {
  const auth = useAuthSessionOptional();
  const rawEmail = auth?.user?.email ? auth.user.email.trim() : '';
  const isAuthorizedAdmin = Boolean(rawEmail && isAdmin(rawEmail));

  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<AdminHfPoolStatusPayload | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchPoolStatus = useCallback(
    async (silent = false) => {
      if (!isAuthorizedAdmin || !rawEmail) return;
      if (!silent) {
        setIsLoading(true);
      }
      try {
        const res = await fetch(`${WORKER_STUDIO_BASE}/studio/admin/hf-pool-status`, {
          method: 'GET',
          headers: buildAdminRequestHeaders(rawEmail),
        });
        const data = (await res.json().catch(() => null)) as AdminHfPoolStatusPayload | null;
        if (!mountedRef.current) return;
        if (!res.ok || !data?.ok) {
          setErrorMessage('تعذر تحديث حالة مجمع مفاتيح Hugging Face حالياً.');
          return;
        }
        setStatus(data);
        setNowTick(Date.now());
        setErrorMessage(null);
      } catch {
        if (!mountedRef.current) return;
        setErrorMessage('تعذر الاتصال بخادم مراقبة مفاتيح Hugging Face.');
      } finally {
        if (mountedRef.current && !silent) {
          setIsLoading(false);
        }
      }
    },
    [isAuthorizedAdmin, rawEmail],
  );

  const handleResetCooldowns = useCallback(async () => {
    if (!isAuthorizedAdmin || !rawEmail || isResetting) return;
    setIsResetting(true);
    setErrorMessage(null);
    setActionNotice(null);
    try {
      const res = await fetch(`${WORKER_STUDIO_BASE}/studio/admin/hf-pool-reset`, {
        method: 'POST',
        headers: buildAdminRequestHeaders(rawEmail),
      });
      const data = (await res.json().catch(() => null)) as AdminHfPoolStatusPayload | null;
      if (!mountedRef.current) return;
      if (!res.ok || !data?.ok) {
        setErrorMessage('تعذر إعادة تفعيل المفاتيح حالياً.');
        return;
      }
      setStatus(data);
      setNowTick(Date.now());
      setActionNotice('تمت إعادة تفعيل جميع المفاتيح وإرجاع الطابور إلى المفتاح الأول بنجاح.');
    } catch {
      if (!mountedRef.current) return;
      setErrorMessage('حدث خطأ في الشبكة أثناء إعادة تفعيل المفاتيح.');
    } finally {
      if (mountedRef.current) {
        setIsResetting(false);
      }
    }
  }, [isAuthorizedAdmin, rawEmail, isResetting]);

  // Background polling strictly for verified admin sessions
  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    void fetchPoolStatus(true);

    const intervalMs = isOpen ? 5000 : 15000;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void fetchPoolStatus(true);
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [isAuthorizedAdmin, isOpen, fetchPoolStatus]);

  // Smooth 1s local tick while modal is open so cooldown & relative times stay fresh
  useEffect(() => {
    if (!isAuthorizedAdmin || !isOpen) return;
    setNowTick(Date.now());
    const tickTimer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(tickTimer);
  }, [isAuthorizedAdmin, isOpen]);

  // Escape key close handler while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const kpiTotals = useMemo(() => {
    const slots = status?.slots ?? [];
    let totalSuccesses = 0;
    let totalQuotaHits = 0;
    let totalInFlight = 0;
    for (const slot of slots) {
      totalSuccesses += slot.successCount || 0;
      totalQuotaHits += slot.quotaHits || 0;
      totalInFlight += slot.inFlight || 0;
    }
    return { totalSuccesses, totalQuotaHits, totalInFlight };
  }, [status]);

  // 100% Stealth Gate: ZERO DOM nodes for regular users & guests
  if (!isAuthorizedAdmin) {
    return null;
  }

  const isFallback = Boolean(
    status && (status.anonymousFallbackActive || status.totalTokens === 0 || status.activeSlotNumber <= 0),
  );

  const pillLabel = !status
    ? 'HF Pool · ...'
    : isFallback
      ? `HF · Fallback (${status.healthyCount}/${status.totalTokens})`
      : `HF #${status.activeSlotNumber} · ${status.healthyCount}/${status.totalTokens}`;

  const dotColorClass = isFallback ? 'bg-amber-400' : 'bg-emerald-400';
  const dotPingClass = isFallback ? 'bg-amber-400/75' : 'bg-emerald-400/75';

  const modalContent =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-5 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label="مراقب مجمع مفاتيح Hugging Face"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsOpen(false);
              }
            }}
          >
            <div className="w-full max-w-4xl max-h-[88dvh] flex flex-col overflow-hidden bg-slate-950/70 backdrop-blur-sm border border-white/15 rounded-2xl text-white shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
              {/* Modal Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl border border-emerald-400/35 bg-emerald-500/15 flex items-center justify-center text-emerald-300 shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                        مراقب طابور مفاتيح Hugging Face (ZeroGPU)
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-slate-200 tabular-nums">
                        <ShieldCheck className="w-3 h-3 text-emerald-300" />
                        <span>حد التزامن: {status?.maxConcurrentPerToken ?? 2} / مفتاح</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300/80 mt-0.5">
                      توزيع تسلسلي مضاد للحظر مع تبديل صامت تلقائي أثناء التوليد · لا يتم عرض أي مفاتيح خام
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="إغلاق نافذة مراقبة المفاتيح"
                  className="inline-flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 rounded-xl border border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/15 hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {/* Active Slot Banner */}
                <div
                  className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                    isFallback
                      ? 'border-amber-400/35 bg-amber-500/12'
                      : 'border-emerald-400/30 bg-emerald-500/10'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dotPingClass}`}
                      />
                      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${dotColorClass}`} />
                    </span>
                    <div className="text-xs sm:text-sm font-bold text-white">
                      <span className="text-slate-300 font-medium">المفتاح النشط الآن: </span>
                      <span className={`font-mono ${isFallback ? 'text-amber-300' : 'text-emerald-300'}`}>
                        {status
                          ? isFallback
                            ? 'anonymous_fallback (وضع احتياطي)'
                            : `${status.activeEnvName} (#${status.activeSlotNumber})`
                          : 'جاري الفحص...'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-200">
                    <span className="text-slate-400">التالي في الطابور:</span>
                    <span className="font-mono font-semibold rounded-lg border border-white/15 bg-black/35 px-2.5 py-1 text-slate-100">
                      {status?.nextQueuedEnvName || 'لا يوجد (وضع احتياطي)'}
                    </span>
                  </div>
                </div>

                {/* Notices / Errors */}
                {errorMessage && (
                  <div className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" />
                    <span>{errorMessage}</span>
                  </div>
                )}
                {actionNotice && (
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
                    <span>{actionNotice}</span>
                  </div>
                )}

                {/* 4 KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-300/80">
                      <span>إجمالي المفاتيح</span>
                      <Layers className="w-3.5 h-3.5 text-sky-300" />
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold text-white tabular-nums">
                      {status?.totalTokens ?? 0}
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.07] px-3.5 py-3">
                    <div className="flex items-center justify-between text-[11px] text-emerald-200/85">
                      <span>جاهزة للعمل</span>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold text-emerald-300 tabular-nums">
                      {status?.healthyCount ?? 0}
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.07] px-3.5 py-3">
                    <div className="flex items-center justify-between text-[11px] text-amber-200/85">
                      <span>في فترة التبريد</span>
                      <Clock className="w-3.5 h-3.5 text-amber-300" />
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold text-amber-300 tabular-nums">
                      {status?.cooldownCount ?? 0}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-300/80">
                      <span>نجاحات / تبديلات الحصة</span>
                      <Activity className="w-3.5 h-3.5 text-violet-300" />
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold text-white tabular-nums">
                      <span className="text-emerald-300">{kpiTotals.totalSuccesses}</span>
                      <span className="text-slate-400 mx-1">/</span>
                      <span className="text-amber-300">{kpiTotals.totalQuotaHits}</span>
                    </div>
                  </div>
                </div>

                {/* Full Scrollable Queue Table */}
                <div className="rounded-xl border border-white/12 bg-black/30 overflow-hidden">
                  <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                    <table className="w-full text-right text-xs border-collapse">
                      <thead className="sticky top-0 z-10 bg-slate-950/90 backdrop-blur-sm border-b border-white/12 text-[11px] text-slate-300">
                        <tr>
                          <th className="py-2.5 px-3 font-bold whitespace-nowrap">الرقم</th>
                          <th className="py-2.5 px-3 font-bold whitespace-nowrap">اسم المتغير</th>
                          <th className="py-2.5 px-3 font-bold whitespace-nowrap">الحالة</th>
                          <th className="py-2.5 px-3 font-bold whitespace-nowrap text-center">الطلبات</th>
                          <th className="py-2.5 px-3 font-bold whitespace-nowrap text-center">النجاح</th>
                          <th className="py-2.5 px-3 font-bold whitespace-nowrap text-center">نفاد الحصة</th>
                          <th className="py-2.5 px-3 font-bold whitespace-nowrap">آخر استخدام</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.07] tabular-nums">
                        {!status ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-slate-300">
                              <span className="inline-flex items-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>جاري قراءة حالة مجمع المفاتيح...</span>
                              </span>
                            </td>
                          </tr>
                        ) : status.slots.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-amber-200/90">
                              لا توجد مفاتيح HF_TOKEN مضافة في بيئة Cloudflare Worker حالياً (يعمل بالوضع الاحتياطي).
                            </td>
                          </tr>
                        ) : (
                          status.slots.map((slot) => {
                            const elapsedSinceCheckSec = status.checkedAt
                              ? Math.max(0, Math.floor((nowTick - status.checkedAt) / 1000))
                              : 0;
                            const liveCooldownSec = Math.max(
                              0,
                              slot.cooldownRemainingSec - elapsedSinceCheckSec,
                            );

                            const rowHighlight =
                              slot.status === 'active'
                                ? 'bg-emerald-500/[0.08]'
                                : slot.status === 'cooldown'
                                  ? 'bg-amber-500/[0.04]'
                                  : 'hover:bg-white/[0.03]';

                            return (
                              <tr key={slot.slotLabel} className={`transition-colors ${rowHighlight}`}>
                                <td className="py-2.5 px-3 font-mono font-bold text-slate-200 whitespace-nowrap">
                                  #{slot.index}
                                </td>
                                <td className="py-2.5 px-3 font-mono font-semibold text-white whitespace-nowrap">
                                  {slot.envName}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {slot.status === 'active' && (
                                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                                        <span>نشط الآن</span>
                                      </span>
                                    )}
                                    {slot.status === 'queued' && (
                                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.07] px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                                        <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
                                        <span>في الطابور</span>
                                      </span>
                                    )}
                                    {slot.status === 'cooldown' && (
                                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                                        <Clock className="w-3 h-3 text-amber-300" />
                                        <span>تبريد · {formatCooldownRemainingAr(liveCooldownSec)}</span>
                                      </span>
                                    )}
                                    {slot.inFlight > 0 && (
                                      <span
                                        title="طلبات قيد التنفيذ الآن على هذا المفتاح"
                                        className="rounded-md border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200"
                                      >
                                        نشط {slot.inFlight}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-center font-semibold text-slate-200">
                                  {slot.requestsTotal}
                                </td>
                                <td className="py-2.5 px-3 text-center font-semibold text-emerald-300">
                                  {slot.successCount}
                                </td>
                                <td className="py-2.5 px-3 text-center font-semibold text-amber-300">
                                  {slot.quotaHits}
                                </td>
                                <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                                  {formatLastUsedAr(slot.lastUsedAt, nowTick)}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 border-t border-white/10 bg-black/25">
                <div className="text-[11px] text-slate-300/80 tabular-nums">
                  {status?.checkedAt
                    ? `آخر تحديث: ${formatLastUsedAr(status.checkedAt, nowTick)} · قيد التنفيذ حالياً: ${kpiTotals.totalInFlight}`
                    : 'جاري المزامنة مع Worker...'}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActionNotice(null);
                      void fetchPoolStatus(false);
                    }}
                    disabled={isLoading || isResetting}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-white/15 bg-white/[0.07] hover:bg-white/15 text-xs font-bold text-white transition disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                    <span>تحديث الآن</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleResetCooldowns()}
                    disabled={isResetting || isLoading}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 text-xs font-bold text-amber-100 transition disabled:opacity-50 cursor-pointer"
                  >
                    {isResetting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    <span>إعادة تفعيل الكل (Reset Cooldowns)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setActionNotice(null);
          setIsOpen(true);
          void fetchPoolStatus(false);
        }}
        title={
          status
            ? `مجمع مفاتيح ZeroGPU · النشط: ${status.activeEnvName} · جاهزة: ${status.healthyCount}/${status.totalTokens}`
            : 'مراقب مجمع مفاتيح Hugging Face (ZeroGPU)'
        }
        className={`inline-flex items-center gap-2 h-9 px-3 rounded-xl border border-white/15 bg-slate-950/60 backdrop-blur-sm hover:bg-slate-900/75 hover:border-white/30 text-xs font-bold text-white whitespace-nowrap shrink-0 transition tabular-nums cursor-pointer ${className}`}
      >
        <span className="relative flex h-2 w-2 shrink-0">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dotPingClass}`}
          />
          <span className={`relative inline-flex rounded-full h-2 w-2 ${dotColorClass}`} />
        </span>
        <span dir="ltr" className="font-mono text-[11px] tracking-tight">
          {pillLabel}
        </span>
      </button>

      {modalContent}
    </>
  );
};
