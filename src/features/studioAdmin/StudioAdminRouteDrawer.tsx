/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Luxury-Glass Slide-Over Telemetry Command Drawer (`r1`, `r2`, `r3`...)
 * with 1-click "فحص كل المسارات" (Probe All), LatencyMeter, live single-route test,
 * instant quick-pin banner, and global Supabase route pinning.
 * Returns `null` immediately for non-admin users (Stealth Zero-Leakage).
 */

import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FlaskConical,
  Gauge,
  Loader2,
  Pin,
  PinOff,
  Play,
  Radar,
  RefreshCw,
  Route,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import { SAFE_ADMIN_SPACE_ID_RE } from './studioAdminRoutesService';
import type {
  AdminModelRouteDescriptor,
  AdminRouteProbeResult,
} from './studioAdminTypes';
import type { StudioModelManagerHandle } from './useStudioModelManager';

export interface StudioAdminRouteDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  manager: StudioModelManagerHandle;
  modelId: string | null;
  modelTitleAr?: string;
}

function renderTierBadge(tier: AdminModelRouteDescriptor['tier']) {
  if (tier === 'primary') {
    return (
      <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
        أساسي 2026
      </span>
    );
  }
  if (tier === 'backup') {
    return (
      <span className="rounded-md border border-indigo-400/35 bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-200">
        احتياطي
      </span>
    );
  }
  return (
    <span className="rounded-md border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
      قديم
    </span>
  );
}

const LatencyMeter: React.FC<{ latencyMs?: number }> = ({ latencyMs }) => {
  if (typeof latencyMs !== 'number' || !Number.isFinite(latencyMs)) return null;
  const clamped = Math.max(0, Math.round(latencyMs));
  const bars = clamped < 800 ? 3 : clamped < 2200 ? 2 : 1;
  const tone =
    bars === 3
      ? 'bg-emerald-400 text-emerald-200'
      : bars === 2
        ? 'bg-amber-400 text-amber-200'
        : 'bg-rose-400 text-rose-200';
  const textTone =
    bars === 3
      ? 'text-emerald-200'
      : bars === 2
        ? 'text-amber-200'
        : 'text-rose-200';

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/45 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
      <span className="inline-flex items-end gap-[2px] h-2.5" aria-hidden="true">
        {[1, 2, 3].map((level) => (
          <span
            key={level}
            className={`w-[3px] rounded-full transition-all ${
              level === 1 ? 'h-1.5' : level === 2 ? 'h-2' : 'h-2.5'
            } ${level <= bars ? tone.split(' ')[0] : 'bg-white/15'}`}
          />
        ))}
      </span>
      <span className={textTone}>{clamped}ms</span>
    </span>
  );
};

const ProbeTelemetryPill: React.FC<{ probe?: AdminRouteProbeResult }> = ({ probe }) => {
  if (!probe) return null;

  const endpointCount = probe.apiNames?.length ?? 0;

  if (probe.status === 'running') {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
          <span>شغّال</span>
          {endpointCount > 0 && (
            <span className="font-mono tabular-nums text-emerald-100/90">
              · {endpointCount} API
            </span>
          )}
        </span>
        <LatencyMeter latencyMs={probe.latencyMs} />
      </div>
    );
  }

  if (probe.status === 'sleeping') {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
          <Clock className="h-3 w-3 text-amber-300" />
          <span>
            نائم{typeof probe.httpStatus === 'number' && probe.httpStatus > 0 ? ` (${probe.httpStatus})` : ''}
          </span>
        </span>
        <LatencyMeter latencyMs={probe.latencyMs} />
      </div>
    );
  }

  if (probe.status === 'not_found') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-200">
        <XCircle className="h-3 w-3 text-rose-300" />
        <span>404 غير موجود</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-200">
      <AlertTriangle className="h-3 w-3 text-rose-300" />
      <span>{probe.detail || 'خطأ اتصال'}</span>
    </span>
  );
};

export const AdminActiveTestBanner: React.FC<{
  manager?: StudioModelManagerHandle;
  className?: string;
}> = ({ manager, className = '' }) => {
  const [isQuickPinning, setIsQuickPinning] = useState(false);

  if (!manager?.isAdmin || !manager.activeTestRoute) return null;

  const { modelId, routeKey, customSpaceId } = manager.activeTestRoute;
  const targetLabel = routeKey
    ? `المسار ${routeKey}`
    : customSpaceId
      ? customSpaceId
      : 'مسار مخصص';
  const canQuickPin = Boolean(routeKey && manager.getPinnedRouteKey(modelId) !== routeKey);

  const handleQuickPin = async () => {
    if (!routeKey) return;
    setIsQuickPinning(true);
    try {
      const ok = await manager.pinModelRoute(modelId, routeKey);
      if (ok) {
        manager.setActiveTestRoute(null);
      }
    } finally {
      setIsQuickPinning(false);
    }
  };

  return (
    <div
      dir="rtl"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-gradient-to-l from-amber-500/20 via-amber-500/10 to-black/60 px-3.5 py-2.5 text-[11px] font-semibold text-amber-100 backdrop-blur-xl shadow-[0_8px_24px_rgba(245,158,11,0.12)] ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-amber-300/35 bg-amber-400/20">
          <FlaskConical className="h-3.5 w-3.5 text-amber-200" />
        </span>
        <span className="truncate">
          وضع التجربة الحية نشط على{' '}
          <span className="font-mono font-extrabold text-white">{targetLabel}</span>{' '}
          <span className="text-amber-200/80">({modelId})</span> — خاص بالإدارة فقط
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {canQuickPin && (
          <button
            type="button"
            disabled={isQuickPinning || manager.isSaving}
            onClick={() => void handleQuickPin()}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/25 px-2.5 py-1 text-[10px] font-bold text-emerald-100 hover:bg-emerald-500/40 disabled:opacity-50 cursor-pointer transition"
          >
            {isQuickPinning ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Pin className="h-3 w-3 text-emerald-300" />
            )}
            <span>تثبيت للجميع</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => manager.setActiveTestRoute(null)}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-300/35 bg-black/50 px-2.5 py-1 text-[10px] font-bold text-amber-100 hover:bg-black/80 cursor-pointer transition"
        >
          <X className="h-3 w-3" />
          <span>إلغاء</span>
        </button>
      </div>
    </div>
  );
};

export const StudioAdminRouteDrawer: React.FC<StudioAdminRouteDrawerProps> = ({
  isOpen,
  onClose,
  manager,
  modelId,
  modelTitleAr,
}) => {
  const [customSpaceInput, setCustomSpaceInput] = useState<string>('');
  const [customInputError, setCustomInputError] = useState<string | null>(null);
  const [pinningRouteKey, setPinningRouteKey] = useState<string | null>(null);
  const [isProbingAll, setIsProbingAll] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!manager.isAdmin || !isOpen || !modelId) return null;

  const routes = manager.adminRoutesByModel[modelId] ?? [];
  const pinnedRouteKey = manager.getPinnedRouteKey(modelId);
  const cleanCustomSpace = customSpaceInput.trim();
  const customProbe = cleanCustomSpace
    ? manager.probeResultsBySpace[cleanCustomSpace]
    : undefined;

  const runningCount = routes.filter(
    (r) => manager.probeResultsBySpace[r.spaceId]?.status === 'running',
  ).length;

  const validateCustomSpace = (): string | null => {
    if (!SAFE_ADMIN_SPACE_ID_RE.test(cleanCustomSpace)) {
      setCustomInputError('يرجى إدخال معرف صحيح بصيغة owner/space-name');
      return null;
    }
    setCustomInputError(null);
    return cleanCustomSpace;
  };

  const handleProbeAll = async () => {
    if (routes.length === 0 || isProbingAll) return;
    setIsProbingAll(true);
    try {
      for (const route of routes) {
        await manager.probeRoute({
          modelId,
          routeKey: route.key,
          spaceId: route.spaceId,
        });
      }
    } finally {
      setIsProbingAll(false);
    }
  };

  const handleProbeCustom = async () => {
    const valid = validateCustomSpace();
    if (!valid) return;
    await manager.probeRoute({ spaceId: valid });
  };

  const handleLiveTestCustom = () => {
    const valid = validateCustomSpace();
    if (!valid) return;
    manager.setActiveTestRoute({ modelId, customSpaceId: valid });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[140] flex justify-end bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`مسارات المحرك - ${modelId}`}
      dir="rtl"
      onClick={onClose}
    >
      <aside
        className="relative flex h-[100dvh] lg:h-full w-full max-w-xl flex-col max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[env(safe-area-inset-bottom,0px)] border-r border-white/15 bg-zinc-950/95 text-white shadow-[-24px_0_90px_rgba(0,0,0,0.95)] backdrop-blur-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Specular Edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-l from-transparent via-indigo-400/60 to-transparent"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-indigo-400/35 bg-gradient-to-br from-indigo-500/25 to-sky-500/10 text-indigo-200 shadow-inner">
              <Route className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-extrabold text-white">
                  لوحة قياس ومسارات التشغيل
                </h2>
                <span className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-bold text-zinc-300">
                  إدارة
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-zinc-400">
                {modelTitleAr || modelId}{' '}
                <span className="font-mono text-[11px] text-zinc-500">({modelId})</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق لوحة المسارات"
            className="rounded-xl border border-white/12 bg-white/[0.04] p-2 text-zinc-300 hover:border-white/30 hover:bg-white/10 hover:text-white cursor-pointer transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Telemetry Command Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.02] px-5 py-3">
          <div className="flex items-center gap-2 text-[11px] text-zinc-300">
            <Gauge className="h-3.5 w-3.5 text-indigo-300" />
            <span className="font-mono tabular-nums font-bold text-white">
              {routes.length}
            </span>
            <span>مسار مسجّل</span>
            {runningCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] tabular-nums font-bold text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {runningCount} جاهز
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={routes.length === 0 || isProbingAll}
              onClick={() => void handleProbeAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-45 cursor-pointer transition"
            >
              {isProbingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
              ) : (
                <Radar className="h-3.5 w-3.5 text-sky-300" />
              )}
              <span>{isProbingAll ? 'جاري فحص المسارات...' : 'فحص كل المسارات'}</span>
            </button>

            <button
              type="button"
              disabled={manager.isLoadingAdminRoutes}
              onClick={() => void manager.refreshAdminRoutes()}
              title="تحديث قائمة المسارات من الخادم"
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/12 disabled:opacity-50 cursor-pointer transition"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${manager.isLoadingAdminRoutes ? 'animate-spin' : ''}`}
              />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 [scrollbar-width:thin]">
          <AdminActiveTestBanner manager={manager} />

          {/* Candidate Routes List */}
          <div className="space-y-2.5">
            {manager.isLoadingAdminRoutes && routes.length === 0 ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.02] py-10 text-xs text-zinc-300">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
                <span>جاري تحميل المسارات المرشحة من الخادم...</span>
              </div>
            ) : routes.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-8 text-center text-xs text-zinc-400">
                لا توجد مسارات مسجلة حالياً لهذا المحرك في الخادم، يمكنك فحص أو تجربة مساحة مخصصة بالأسفل.
              </div>
            ) : (
              routes.map((route) => {
                const probe = manager.probeResultsBySpace[route.spaceId];
                const isProbing =
                  manager.probingSpaceId === route.spaceId ||
                  manager.probingSpaceId === `${modelId}:${route.key}`;
                const isPinned = pinnedRouteKey === route.key;
                const isLiveTesting =
                  manager.activeTestRoute?.modelId === modelId &&
                  manager.activeTestRoute?.routeKey === route.key;

                return (
                  <div
                    key={`${route.key}_${route.spaceId}`}
                    className={`relative rounded-2xl border p-3.5 space-y-3 transition-all ${
                      isPinned
                        ? 'border-emerald-400/55 bg-gradient-to-l from-emerald-500/[0.12] to-white/[0.02] shadow-[0_0_24px_rgba(16,185,129,0.12)]'
                        : isLiveTesting
                          ? 'border-amber-400/55 bg-gradient-to-l from-amber-500/[0.12] to-white/[0.02]'
                          : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[11px] font-extrabold text-white">
                          {route.key}
                        </span>
                        {renderTierBadge(route.tier)}
                        {isPinned && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-100">
                            <Pin className="h-2.5 w-2.5" />
                            <span>مثبت للجميع</span>
                          </span>
                        )}
                      </div>

                      <ProbeTelemetryPill probe={probe} />
                    </div>

                    <div className="flex items-center gap-2 rounded-xl border border-white/8 bg-black/50 px-3 py-2">
                      <Terminal className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      <span
                        dir="ltr"
                        className="truncate font-mono text-xs font-semibold text-zinc-100"
                      >
                        {route.spaceId}
                      </span>
                      {route.label && (
                        <span className="shrink-0 text-[10px] text-zinc-400">
                          ({route.label})
                        </span>
                      )}
                    </div>

                    {probe?.apiNames && probe.apiNames.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1" dir="ltr">
                        {probe.apiNames.slice(0, 6).map((name) => (
                          <span
                            key={name}
                            className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
                          >
                            {name}
                          </span>
                        ))}
                        {probe.apiNames.length > 6 && (
                          <span className="font-mono text-[10px] text-zinc-500">
                            +{probe.apiNames.length - 6}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={isProbing || isProbingAll}
                        onClick={() =>
                          void manager.probeRoute({
                            modelId,
                            routeKey: route.key,
                            spaceId: route.spaceId,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer transition"
                      >
                        {isProbing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
                        ) : (
                          <Activity className="h-3.5 w-3.5 text-sky-300" />
                        )}
                        <span>فحص</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          manager.setActiveTestRoute({ modelId, routeKey: route.key });
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/25 cursor-pointer transition"
                      >
                        <Play className="h-3.5 w-3.5 text-amber-300" />
                        <span>تجربة حية</span>
                      </button>

                      {isPinned ? (
                        <button
                          type="button"
                          disabled={manager.isSaving || pinningRouteKey === route.key}
                          onClick={() => {
                            setPinningRouteKey(route.key);
                            void manager.unpinModelRoute(modelId).finally(() => {
                              setPinningRouteKey(null);
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/60 px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-white/10 disabled:opacity-50 cursor-pointer transition"
                        >
                          {pinningRouteKey === route.key ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <PinOff className="h-3.5 w-3.5" />
                          )}
                          <span>إلغاء التثبيت</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={manager.isSaving || pinningRouteKey === route.key}
                          onClick={() => {
                            setPinningRouteKey(route.key);
                            void manager.pinModelRoute(modelId, route.key).finally(() => {
                              setPinningRouteKey(null);
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/35 disabled:opacity-50 cursor-pointer transition"
                        >
                          {pinningRouteKey === route.key ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Pin className="h-3.5 w-3.5 text-emerald-300" />
                          )}
                          <span>تثبيت للمستخدمين</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Custom Space Probe & Live Test */}
          <div className="rounded-2xl border border-white/12 bg-black/55 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white">
                فحص وتجربة مساحة مخصصة
              </span>
              <span className="text-[10px] text-zinc-400">
                تجربة فورية لحساب الإدارة دون تعديل الكود
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                dir="ltr"
                value={customSpaceInput}
                onChange={(e) => {
                  setCustomSpaceInput(e.target.value);
                  if (customInputError) setCustomInputError(null);
                }}
                placeholder="owner/space-name"
                className="flex-1 h-11 lg:h-9 rounded-xl border border-white/15 bg-black/80 px-3 font-mono text-base lg:text-xs text-white placeholder:text-zinc-500 focus:border-indigo-400 focus:outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(
                    cleanCustomSpace && manager.probingSpaceId === cleanCustomSpace,
                  )}
                  onClick={() => void handleProbeCustom()}
                  className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-white/20 bg-white/[0.08] px-3.5 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer transition"
                >
                  {cleanCustomSpace && manager.probingSpaceId === cleanCustomSpace ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Activity className="h-3.5 w-3.5 text-sky-300" />
                  )}
                  <span>فحص</span>
                </button>
                <button
                  type="button"
                  onClick={handleLiveTestCustom}
                  className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-amber-400/45 bg-amber-500/20 px-3.5 text-xs font-bold text-amber-100 hover:bg-amber-500/30 cursor-pointer transition"
                >
                  <Play className="h-3.5 w-3.5 text-amber-300" />
                  <span>تجربة حية</span>
                </button>
              </div>
            </div>

            {customInputError && (
              <p className="text-[11px] font-semibold text-rose-300">{customInputError}</p>
            )}

            {customProbe && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px]">
                <span dir="ltr" className="truncate font-mono text-zinc-200">
                  {customProbe.spaceId}
                </span>
                <ProbeTelemetryPill probe={customProbe} />
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
