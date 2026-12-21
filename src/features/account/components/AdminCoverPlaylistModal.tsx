/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Profile Cover Playlist & Smart Rotation Modal.
 */

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Clock,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteAdminCoverFilesBatch,
  extractCoverArchivePath,
  saveProfileCoverPlaylist,
  uploadProfileCoversBatch,
  type BatchUploadProgress,
} from '../utils/avatarStorage';
import {
  clampCoverIntervalSec,
  createEmptyCoverPlaylist,
  normalizeCoverPlaylist,
  type CoverRotationMode,
  type ProfileCoverPlaylist,
  type ProfileCoverPlaylistItem,
} from '../utils/coverPlaylistTypes';

export interface AdminCoverPlaylistModalProps {
  open: boolean;
  targetUserId: string;
  targetLabel?: string | null;
  adminEmail: string;
  initialPlaylist: ProfileCoverPlaylist | null | undefined;
  initialCoverUrl?: string | null;
  onClose: () => void;
  onSaved: (savedPlaylist: ProfileCoverPlaylist | null, activeCoverUrl: string | null) => void;
}

type TimerUnit = 'sec' | 'min' | 'hr';

const QUICK_TIMERS: readonly { label: string; sec: number }[] = [
  { label: '10ث', sec: 10 },
  { label: '30ث', sec: 30 },
  { label: '1د', sec: 60 },
  { label: '5د', sec: 300 },
  { label: '1س', sec: 3600 },
  { label: '24س', sec: 86400 },
];

function decomposeTimer(sec: number): { value: number; unit: TimerUnit } {
  if (sec >= 3600 && sec % 3600 === 0) {
    return { value: sec / 3600, unit: 'hr' };
  }
  if (sec >= 60 && sec % 60 === 0) {
    return { value: sec / 60, unit: 'min' };
  }
  return { value: sec, unit: 'sec' };
}

function toSeconds(value: number, unit: TimerUnit): number {
  const mult = unit === 'hr' ? 3600 : unit === 'min' ? 60 : 1;
  return clampCoverIntervalSec(value * mult, 15);
}

function formatSavedBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const AdminCoverPlaylistModal: React.FC<AdminCoverPlaylistModalProps> = ({
  open,
  targetUserId,
  targetLabel,
  adminEmail,
  initialPlaylist,
  initialCoverUrl,
  onClose,
  onSaved,
}) => {
  const [draft, setDraft] = useState<ProfileCoverPlaylist>(() => {
    return normalizeCoverPlaylist(initialPlaylist) ?? createEmptyCoverPlaylist(initialCoverUrl);
  });
  const [timerValue, setTimerValue] = useState<number>(() => decomposeTimer(draft.defaultIntervalSec).value);
  const [timerUnit, setTimerUnit] = useState<TimerUnit>(() => decomposeTimer(draft.defaultIntervalSec).unit);

  const [batchProgress, setBatchProgress] = useState<BatchUploadProgress | null>(null);
  const [savedBytes, setSavedBytes] = useState<number>(0);
  const [failedUploads, setFailedUploads] = useState<{ file: File; reason: string }[]>([]);
  const [pendingDeletePaths, setPendingDeletePaths] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const multiInputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (!open) return;
    const base = normalizeCoverPlaylist(initialPlaylist) ?? createEmptyCoverPlaylist(initialCoverUrl);
    setDraft(base);
    const decomposed = decomposeTimer(base.defaultIntervalSec);
    setTimerValue(decomposed.value);
    setTimerUnit(decomposed.unit);
    setError(null);
    setStatusMessage(null);
    setBatchProgress(null);
    setSavedBytes(0);
    setFailedUploads([]);
    setPendingDeletePaths([]);
  }, [open, initialPlaylist, initialCoverUrl]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const isBusy = Boolean(batchProgress) || saving;

  const handleTimerChange = (nextVal: number, nextUnit: TimerUnit) => {
    const cleanVal = Number.isFinite(nextVal) ? Math.max(1, nextVal) : 1;
    setTimerValue(cleanVal);
    setTimerUnit(nextUnit);
    const sec = toSeconds(cleanVal, nextUnit);
    setDraft((prev) => ({ ...prev, defaultIntervalSec: sec }));
  };

  const applyQuickTimer = (sec: number) => {
    const decomposed = decomposeTimer(sec);
    setTimerValue(decomposed.value);
    setTimerUnit(decomposed.unit);
    setDraft((prev) => ({ ...prev, defaultIntervalSec: sec }));
  };

  const runBatchUpload = async (files: File[]) => {
    if (files.length === 0 || !adminEmail) return;
    setError(null);
    setStatusMessage(null);
    setFailedUploads([]);
    setBatchProgress({
      phase: 'compressing',
      batchIndex: 0,
      totalBatches: 1,
      uploadedCount: 0,
      totalCount: files.length,
      savedBytes: 0,
    });

    try {
      const result = await uploadProfileCoversBatch(targetUserId, files, adminEmail, (prog) => {
        setBatchProgress(prog);
      });

      if (result.totalSavedBytes > 0) {
        setSavedBytes((prev) => prev + result.totalSavedBytes);
      }

      if (result.uploadedItems.length > 0) {
        const now = Date.now();
        const uploaded: ProfileCoverPlaylistItem[] = result.uploadedItems.map((item, idx) => ({
          id: `cov_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          url: item.publicUrl,
          archivePath: item.archivePath,
          mediaType: item.mediaType,
          durationSec: null,
          label: item.originalName.replace(/\.[^.]+$/, '').slice(0, 40) || null,
          addedAt: now,
        }));

        setDraft((prev) => {
          const merged = [...prev.items, ...uploaded];
          return {
            ...prev,
            enabled: merged.length > 1 ? true : prev.enabled,
            epochMs: Date.now(),
            items: merged,
          };
        });
      }

      if (result.failedFiles.length > 0) {
        setFailedUploads(result.failedFiles);
        const firstReason = result.failedFiles[0]?.reason || 'خطأ غير متوقع';
        setError(
          `تعذر رفع ${result.failedFiles.length} ملف(ات): ${firstReason}`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفع دفعة الأغلفة.');
    } finally {
      setBatchProgress(null);
    }
  };

  const handleMultiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    await runBatchUpload(files);
  };

  const handleRetryFailed = async () => {
    if (isBusy || failedUploads.length === 0) return;
    const retryFiles = failedUploads.map((f) => f.file);
    await runBatchUpload(retryFiles);
  };

  const handleShuffleOrder = () => {
    setDraft((prev) => {
      if (prev.items.length <= 1) return prev;
      const copy = [...prev.items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return {
        ...prev,
        epochMs: Date.now(),
        items: copy,
      };
    });
  };

  const handleTogglePinItem = (itemId: string) => {
    setDraft((prev) => {
      const nextPinned = prev.pinnedItemId === itemId ? null : itemId;
      return {
        ...prev,
        pinnedItemId: nextPinned,
        mode: nextPinned ? 'pinned' : prev.mode === 'pinned' ? 'random' : prev.mode,
      };
    });
  };

  const handleItemDurationChange = (itemId: string, raw: string) => {
    const trimmed = raw.trim();
    const durationSec = trimmed === '' ? null : clampCoverIntervalSec(trimmed, draft.defaultIntervalSec);
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === itemId ? { ...item, durationSec } : item)),
    }));
  };

  const handleRemoveItem = (itemId: string) => {
    const removedItem = draft.items.find((i) => i.id === itemId);
    const removedPath = extractCoverArchivePath(removedItem);
    if (removedPath) {
      setPendingDeletePaths((prev) =>
        prev.includes(removedPath) ? prev : [...prev, removedPath],
      );
    }

    setDraft((prev) => {
      const nextItems = prev.items.filter((i) => i.id !== itemId);
      const nextPinned = prev.pinnedItemId === itemId ? null : prev.pinnedItemId;
      const nextMode: CoverRotationMode =
        nextPinned === null && prev.mode === 'pinned' ? 'random' : prev.mode;
      return {
        ...prev,
        items: nextItems,
        pinnedItemId: nextPinned,
        mode: nextMode,
        enabled: nextItems.length > 1 ? prev.enabled : false,
      };
    });
  };

  const handleClearAll = async () => {
    if (isBusy) return;
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const allPaths = Array.from(
        new Set(
          [
            ...draft.items.map((item) => extractCoverArchivePath(item)),
            extractCoverArchivePath(initialCoverUrl),
            ...pendingDeletePaths,
          ].filter((p): p is string => Boolean(p)),
        ),
      );

      const { activeCoverUrl } = await saveProfileCoverPlaylist(targetUserId, null);

      let deletedCount = 0;
      if (allPaths.length > 0 && adminEmail) {
        const delRes = await deleteAdminCoverFilesBatch(targetUserId, allPaths, adminEmail);
        deletedCount = delRes.deletedCount;
      }

      setPendingDeletePaths([]);
      setDraft(createEmptyCoverPlaylist(null));
      onSaved(null, activeCoverUrl);

      if (deletedCount > 0) {
        setStatusMessage('تم الحذف نهائياً من Hugging Face وتفريغ المساحة');
        closeTimerRef.current = window.setTimeout(() => onClose(), 900);
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف مجموعة الأغلفة.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (isBusy) return;
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const payload: ProfileCoverPlaylist | null =
        draft.items.length === 0
          ? null
          : {
              ...draft,
              epochMs: Date.now(),
              defaultIntervalSec: clampCoverIntervalSec(draft.defaultIntervalSec, 15),
            };
      const { activeCoverUrl } = await saveProfileCoverPlaylist(targetUserId, payload);

      const stillActivePaths = new Set(
        (payload?.items ?? [])
          .map((item) => extractCoverArchivePath(item))
          .filter((p): p is string => Boolean(p)),
      );
      const pathsToDelete = pendingDeletePaths.filter((p) => !stillActivePaths.has(p));

      let deletedCount = 0;
      if (pathsToDelete.length > 0 && adminEmail) {
        const delRes = await deleteAdminCoverFilesBatch(targetUserId, pathsToDelete, adminEmail);
        deletedCount = delRes.deletedCount;
      }

      setPendingDeletePaths([]);
      onSaved(payload, activeCoverUrl);

      if (deletedCount > 0) {
        setStatusMessage('تم الحذف نهائياً من Hugging Face وتفريغ المساحة');
        closeTimerRef.current = window.setTimeout(() => onClose(), 900);
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ مجموعة الأغلفة.');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10600] flex items-center justify-center bg-black/75 p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))] overflow-y-auto overscroll-contain backdrop-blur-md"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="إدارة أغلفة البروفايل"
      onMouseDown={(e) => {
        e.stopPropagation();
        if (!isBusy) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-3xl border border-[#85ced1]/35 bg-slate-950/92 text-white shadow-[0_24px_70px_rgba(0,0,0,0.75)] backdrop-blur-2xl overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-white/12 px-5 py-4 bg-white/[0.03]">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[#85ced1]/40 bg-[#85ced1]/15 text-[#85ced1]">
              <Layers size={17} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="m-0 truncate text-sm font-extrabold text-white">
                  إدارة أغلفة البروفايل (صور وفيديوهات بالتناوب)
                </h2>
                <span className="shrink-0 rounded-full border border-[#85ced1]/40 bg-[#85ced1]/18 px-2 py-0.5 text-[10px] font-extrabold text-[#d7f7f8] tabular-nums">
                  {draft.items.length}
                </span>
              </div>
              {targetLabel && (
                <p className="m-0 truncate text-[11px] text-zinc-400">{targetLabel}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-11 w-11 lg:h-8 lg:w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/80 hover:bg-white/18 hover:text-white transition cursor-pointer disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </header>

        <div className="p-5 space-y-4">
          {statusMessage && (
            <p className="m-0 flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200">
              <CheckCircle2 size={14} className="shrink-0" />
              <span>{statusMessage}</span>
            </p>
          )}
          {error && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
              <span>{error}</span>
              {failedUploads.length > 0 && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleRetryFailed()}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300/45 bg-rose-500/25 hover:bg-rose-500/40 px-2.5 py-1 text-[11px] font-bold text-white transition cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw size={12} />
                  <span>إعادة محاولة الملفات الفاشلة ({failedUploads.length})</span>
                </button>
              )}
            </div>
          )}

          {/* Top Control Strip */}
          <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Play / Pause Toggle */}
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, enabled: !prev.enabled }))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  draft.enabled
                    ? 'border-[#85ced1]/55 bg-[#85ced1]/20 text-[#e0f9fa]'
                    : 'border-white/18 bg-black/40 text-zinc-300'
                }`}
              >
                {draft.enabled ? <Play size={13} /> : <Pause size={13} />}
                <span>{draft.enabled ? 'التبديل التلقائي مُفعّل' : 'التبديل متوقف مؤقتاً'}</span>
              </button>

              {/* Mode Selector */}
              <div className="inline-flex items-center rounded-full border border-white/14 bg-black/45 p-0.5 text-[11px] font-bold">
                {(
                  [
                    { id: 'random', label: 'عشوائي' },
                    { id: 'sequential', label: 'متسلسل' },
                    { id: 'pinned', label: 'تجميد على عنصر' },
                  ] as const
                ).map((m) => {
                  const active = draft.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          mode: m.id,
                          pinnedItemId:
                            m.id === 'pinned'
                              ? prev.pinnedItemId ?? prev.items[0]?.id ?? null
                              : null,
                        }))
                      }
                      className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                        active
                          ? 'bg-[#85ced1] text-slate-950 font-extrabold'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Default Timer Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
              <div className="flex items-center gap-2">
                <Clock size={14} className="text-[#85ced1] shrink-0" />
                <span className="text-[11px] font-bold text-zinc-300">المؤقت الافتراضي:</span>
                <input
                  type="number"
                  min={1}
                  max={86400}
                  value={timerValue}
                  onChange={(e) => handleTimerChange(Number(e.target.value), timerUnit)}
                  aria-label="قيمة المؤقت الافتراضي"
                  className="h-11 lg:h-7 w-16 rounded-lg border border-white/20 bg-black/50 px-2 text-center text-base lg:text-xs font-bold text-white tabular-nums focus:border-[#85ced1] focus:outline-none"
                />
                <select
                  value={timerUnit}
                  onChange={(e) => handleTimerChange(timerValue, e.target.value as TimerUnit)}
                  aria-label="وحدة المؤقت"
                  className="h-11 lg:h-7 rounded-lg border border-white/20 bg-black/65 px-2 text-base lg:text-xs font-bold text-white focus:border-[#85ced1] focus:outline-none"
                >
                  <option value="sec">ثانية</option>
                  <option value="min">دقيقة</option>
                  <option value="hr">ساعة</option>
                </select>
              </div>

              {draft.items.length > 1 && (
                <button
                  type="button"
                  onClick={handleShuffleOrder}
                  className="inline-flex items-center gap-1 rounded-full border border-white/18 bg-white/8 hover:bg-white/16 px-2.5 py-1 text-[11px] font-bold text-white transition cursor-pointer"
                >
                  <Shuffle size={12} className="text-[#85ced1]" />
                  <span>تبديل الآن</span>
                </button>
              )}
            </div>

            {/* Quick Timer Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_TIMERS.map((q) => {
                const active = draft.defaultIntervalSec === q.sec;
                return (
                  <button
                    key={q.sec}
                    type="button"
                    onClick={() => applyQuickTimer(q.sec)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums transition cursor-pointer ${
                      active
                        ? 'border-[#85ced1]/65 bg-[#85ced1]/22 text-[#e0f9fa]'
                        : 'border-white/14 bg-white/[0.05] text-zinc-300 hover:bg-white/12'
                    }`}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-File Upload Action */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => multiInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-dashed border-[#85ced1]/50 bg-[#85ced1]/10 hover:bg-[#85ced1]/18 px-4 py-2.5 text-xs font-extrabold text-[#dcf8f9] transition cursor-pointer disabled:opacity-50"
            >
              {batchProgress ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>
                    {batchProgress.phase === 'compressing'
                      ? `جاري ضغط وتجهيز ${batchProgress.totalCount} ملف...`
                      : `جاري ضغط ورفع الدفعة ${batchProgress.batchIndex} من ${batchProgress.totalBatches} (تم رفع ${batchProgress.uploadedCount} من ${batchProgress.totalCount} ملف)...`}
                  </span>
                </>
              ) : (
                <>
                  <Plus size={15} />
                  <span>إضافة صور / GIF / فيديوهات متعددة (حتى 20 MB لكل ملف)</span>
                </>
              )}
            </button>
            {savedBytes > 0 && (
              <div className="flex items-center justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#85ced1]/40 bg-[#85ced1]/15 px-3 py-0.5 text-[11px] font-bold text-[#d7f7f8] tabular-nums">
                  <Sparkles size={11} className="text-[#85ced1]" />
                  <span>تم توفير {formatSavedBytes(savedBytes)} عبر ضغط WebP</span>
                </span>
              </div>
            )}
            <input
              ref={multiInputRef}
              type="file"
              multiple
              accept="image/webp,image/png,image/jpeg,image/avif,image/gif,video/mp4,video/webm,video/quicktime"
              hidden
              onChange={(e) => void handleMultiUpload(e)}
            />
          </div>

          {/* Playlist Items Grid */}
          {draft.items.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-black/40 py-8 px-4 text-center text-xs text-zinc-400">
              لا توجد أغلفة في القائمة بعد. ارفع صورة أو GIF أو فيديو للبدء.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1 [scrollbar-width:thin]">
              {draft.items.map((item) => {
                const isPinned = draft.pinnedItemId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-2.5 flex flex-col gap-2 transition ${
                      isPinned
                        ? 'border-[#85ced1]/80 bg-[#85ced1]/12 shadow-[0_0_18px_rgba(133,206,209,0.28)]'
                        : 'border-white/12 bg-white/[0.03]'
                    }`}
                  >
                    <div className="relative h-24 w-full overflow-hidden rounded-xl bg-black/60">
                      {item.mediaType === 'video' ? (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={item.url}
                          alt={item.label || ''}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/75 px-1.5 py-0.5 text-[9.5px] font-extrabold text-white">
                        {item.mediaType === 'video' ? (
                          <>
                            <Film size={10} className="text-[#85ced1]" />
                            <span>فيديو</span>
                          </>
                        ) : item.mediaType === 'gif' ? (
                          <>
                            <Sparkles size={10} className="text-amber-300" />
                            <span>متحركة</span>
                          </>
                        ) : (
                          <>
                            <ImageIcon size={10} className="text-sky-300" />
                            <span>صورة</span>
                          </>
                        )}
                      </span>
                      {isPinned && (
                        <span className="absolute bottom-1.5 left-1.5 rounded-md bg-[#85ced1] px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950">
                          مُثبّت
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={3}
                        max={86400}
                        value={item.durationSec ?? ''}
                        placeholder={`افتراضي (${draft.defaultIntervalSec}ث)`}
                        onChange={(e) => handleItemDurationChange(item.id, e.target.value)}
                        title="مدة العرض بالثواني (اختياري)"
                        aria-label="مدة العرض بالثواني"
                        className="h-7 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/45 px-2 text-[11px] text-white placeholder:text-zinc-500 tabular-nums focus:border-[#85ced1] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleTogglePinItem(item.id)}
                        title={isPinned ? 'إلغاء التجميد' : 'تثبيت وتجميد على هذا الغلاف'}
                        aria-label={isPinned ? 'إلغاء التجميد' : 'تثبيت وتجميد على هذا الغلاف'}
                        className={`h-7 w-7 shrink-0 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                          isPinned
                            ? 'border-[#85ced1] bg-[#85ced1] text-slate-950'
                            : 'border-white/18 bg-white/8 text-white/80 hover:bg-white/18'
                        }`}
                      >
                        {isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        title="حذف من القائمة"
                        aria-label="حذف من القائمة"
                        className="h-7 w-7 shrink-0 rounded-lg border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/35 flex items-center justify-center transition cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/12 px-5 py-3.5 bg-white/[0.03]">
          <button
            type="button"
            disabled={isBusy || (draft.items.length === 0 && !initialCoverUrl)}
            onClick={() => void handleClearAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30 transition cursor-pointer disabled:opacity-40"
          >
            <Trash2 size={13} />
            <span>حذف الكل</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="rounded-xl border border-white/18 bg-white/8 hover:bg-white/15 px-4 py-1.5 text-xs font-bold text-zinc-200 transition cursor-pointer disabled:opacity-40"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#85ced1] hover:bg-[#9ad8da] px-4 py-1.5 text-xs font-extrabold text-slate-950 transition cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 size={13} className="animate-spin" />}
              <span>حفظ وتطبيق</span>
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body,
  );
};
