/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Portaled Confirmation, Progress & Per-User Ledger Modal for Multi-User Bulk Actions.
 */

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  SkipForward,
  StopCircle,
  X,
} from 'lucide-react';
import type { FullAdminUser } from '../../types/adminCommandCenter.types';
import {
  runBulkUserAction,
  type BulkActionKind,
  type BulkActionPayload,
  type BulkLedgerEntry,
} from './adminBulkActionsRunner';
import {
  AdminUsersBulkModalForms,
  INITIAL_BULK_DRAFT,
  type BulkFormDraft,
} from './AdminUsersBulkModalForms';

export interface AdminUsersBulkModalProps {
  kind: BulkActionKind | null;
  targetUsers: FullAdminUser[];
  currentAdminUserId: string | null;
  adminEmail: string;
  onClose: () => void;
  onRefresh: () => void | Promise<void>;
  onClearSucceededIds: (succeededIds: string[]) => void;
}

const ACTION_TITLES_AR: Record<BulkActionKind, string> = {
  ban: 'حظر جماعي للمستخدمين',
  unban: 'فك الحظر الجماعي',
  restrictions: 'تعديل القيود الجماعية',
  profilePatch: 'تعديل الرتبة والشارات والملاحظة جماعياً',
  clearThemeSong: 'إزالة أغنية البروفايل جماعياً',
  targetedAnnouncement: 'إرسال إعلان موجه للمحددين',
};

function buildPayload(kind: BulkActionKind, draft: BulkFormDraft): BulkActionPayload {
  switch (kind) {
    case 'ban':
      return { kind: 'ban', banReason: draft.banReason, bannedUntil: draft.bannedUntil };
    case 'unban':
      return { kind: 'unban' };
    case 'restrictions':
      return {
        kind: 'restrictions',
        mode: draft.restrictionMode,
        features: draft.restrictionFeatures,
      };
    case 'profilePatch':
      return {
        kind: 'profilePatch',
        roleMode: draft.roleMode,
        role: draft.role,
        badgeMode: draft.badgeMode,
        badges: draft.badges,
        noteMode: draft.noteMode,
        adminNote: draft.adminNote,
      };
    case 'clearThemeSong':
      return { kind: 'clearThemeSong' };
    case 'targetedAnnouncement':
      return {
        kind: 'targetedAnnouncement',
        titleAr: draft.titleAr,
        bodyAr: draft.bodyAr,
        severity: draft.severity,
        dismissible: draft.dismissible,
      };
  }
}

const BulkLedgerPanel: React.FC<{ ledger: BulkLedgerEntry[] }> = ({ ledger }) => {
  const okCount = ledger.filter((e) => e.status === 'success').length;
  const skippedCount = ledger.filter((e) => e.status === 'skipped').length;
  const failedCount = ledger.filter((e) => e.status === 'error').length;
  const doneCount = okCount + skippedCount + failedCount;
  const progressPct = ledger.length > 0 ? Math.round((doneCount / ledger.length) * 100) : 0;

  return (
    <div className="space-y-2.5 rounded-2xl border border-white/10 bg-black/35 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-200">
        <span>
          {doneCount}/{ledger.length} · نجح {okCount} · تخطي {skippedCount} · فشل {failedCount}
        </span>
        <span>{progressPct}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full bg-sky-400 transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <ul className="max-h-48 overflow-y-auto space-y-1.5 [scrollbar-width:thin] m-0 p-0 list-none">
        {ledger.map((entry) => (
          <li
            key={entry.userId}
            className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-1.5 text-[11px]"
          >
            <div className="min-w-0">
              <div className="truncate font-bold text-white">{entry.label}</div>
              {entry.message && (
                <div className="truncate text-[10px] text-zinc-400">{entry.message}</div>
              )}
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 font-bold">
              {entry.status === 'running' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
              )}
              {entry.status === 'success' && (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
              )}
              {entry.status === 'skipped' && (
                <SkipForward className="h-3.5 w-3.5 text-amber-300" />
              )}
              {entry.status === 'error' && (
                <AlertCircle className="h-3.5 w-3.5 text-rose-300" />
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const AdminUsersBulkModal: React.FC<AdminUsersBulkModalProps> = ({
  kind,
  targetUsers,
  currentAdminUserId,
  adminEmail,
  onClose,
  onRefresh,
  onClearSucceededIds,
}) => {
  const [draft, setDraft] = useState<BulkFormDraft>(INITIAL_BULK_DRAFT);
  const [ledger, setLedger] = useState<BulkLedgerEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setDraft(INITIAL_BULK_DRAFT);
    setLedger([]);
    setRunning(false);
    setFinished(false);
    setValidationError(null);
  }, [kind]);

  useEffect(() => {
    if (!kind) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !running) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [kind, onClose, running]);

  if (!kind) return null;

  const executeBatch = async (subset: FullAdminUser[]) => {
    if (kind === 'targetedAnnouncement' && !draft.titleAr.trim() && !draft.bodyAr.trim()) {
      setValidationError('يرجى إدخال عنوان أو نص للإعلان الموجه قبل التنفيذ.');
      return;
    }
    setValidationError(null);
    setRunning(true);
    setFinished(false);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const results = await runBulkUserAction({
        users: subset,
        payload: buildPayload(kind, draft),
        currentAdminUserId,
        adminEmail,
        signal: controller.signal,
        onUpdate: (entries) => setLedger(entries),
      });
      const succeededIds = results
        .filter((e) => e.status === 'success')
        .map((e) => e.userId);
      if (succeededIds.length > 0) {
        onClearSucceededIds(succeededIds);
      }
      await onRefresh();
    } finally {
      abortRef.current = null;
      setRunning(false);
      setFinished(true);
    }
  };

  const handleRetryFailed = () => {
    const failedIds = new Set(ledger.filter((e) => e.status === 'error').map((e) => e.userId));
    const failedUsers = targetUsers.filter((u) => failedIds.has(u.id));
    if (failedUsers.length > 0) void executeBatch(failedUsers);
  };

  const failedCount = ledger.filter((e) => e.status === 'error').length;

  const modalNode = (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={ACTION_TITLES_AR[kind]}
      onClick={() => {
        if (!running) onClose();
      }}
      className="fixed inset-0 z-[9200] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="nl-studio-glass-panel w-full max-w-2xl max-h-[calc(100vh-4rem)] max-h-[calc(100dvh-4rem)] flex flex-col rounded-3xl border border-white/15 overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-white m-0">{ACTION_TITLES_AR[kind]}</h3>
            <p className="text-[11px] text-zinc-400 m-0">المستهدفون: {targetUsers.length} مستخدم</p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            aria-label="إغلاق"
            className="nl-studio-glass-btn h-8 w-8 inline-flex items-center justify-center rounded-xl cursor-pointer disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 [scrollbar-width:thin]">
          <div className="flex flex-wrap gap-1.5">
            {targetUsers.slice(0, 8).map((u) => (
              <span
                key={u.id}
                className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-mono text-zinc-200"
              >
                {u.display_name || u.email}
              </span>
            ))}
            {targetUsers.length > 8 && (
              <span className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                +{targetUsers.length - 8} آخرون
              </span>
            )}
          </div>

          <AdminUsersBulkModalForms
            kind={kind}
            draft={draft}
            disabled={running}
            onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          />

          {validationError && (
            <p className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200 m-0">
              {validationError}
            </p>
          )}

          {ledger.length > 0 && <BulkLedgerPanel ledger={ledger} />}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {!running && !finished && (
              <button
                type="button"
                disabled={targetUsers.length === 0}
                onClick={() => void executeBatch(targetUsers)}
                className="nl-studio-glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>تأكيد التنفيذ ({targetUsers.length})</span>
              </button>
            )}

            {running && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/35 cursor-pointer"
              >
                <StopCircle className="h-3.5 w-3.5" />
                <span>إلغاء المتبقي</span>
              </button>
            )}

            {finished && failedCount > 0 && (
              <button
                type="button"
                onClick={handleRetryFailed}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-100 hover:bg-amber-500/35 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>إعادة محاولة الفاشلين فقط ({failedCount})</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="nl-studio-glass-btn rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-40"
          >
            {finished ? 'إغلاق' : 'إلغاء'}
          </button>
        </footer>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
};
