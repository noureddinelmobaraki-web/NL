/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Universal Archive Browser (Modal & Inline Dashboard Mode).
 * Strictly gated by `isAdmin(user?.email)` -> renders ZERO DOM for non-admins/guests.
 * Supports:
 * - Pre-filtered toolScope with 1-click "كل الأدوات" expansion toggle
 * - Active + Soft-Deleted items (`تم حذفه من قبل المستخدم` red badge)
 * - Registered users + Guests directory with linked guest keys
 * - Restore to User (`استعادة للمستخدم`)
 * - Confirmation-gated Permanent Hard-Delete from Hugging Face (`حذف نهائي من Hugging Face`)
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Archive,
  Download,
  FileAudio,
  FileText,
  Filter,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import {
  fetchAdminUniversalArchive,
  fetchAdminUniversalUsers,
  purgeAdminUniversalItem,
  restoreAdminUniversalItem,
} from '../universalVaultClient';
import {
  UNIVERSAL_CATEGORY_LABELS_AR,
  UNIVERSAL_TOOL_LABELS_AR,
  type UniversalVaultCategory,
  type UniversalVaultRecord,
  type UniversalVaultTool,
  type UniversalVaultUserProfile,
} from '../universalVaultTypes';
import { openAdminArchiveWindow } from '../adminWindows/adminArchiveBus';

export interface AdminArchiveModalProps {
  open?: boolean;
  onClose?: () => void;
  toolScope?: UniversalVaultTool;
  inline?: boolean;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(ts?: number | null): string {
  if (!ts) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '—';
  }
}

function isImageItem(item: UniversalVaultRecord): boolean {
  const mime = (item.mimeType || '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  if (item.category === 'images' && item.fileUrl) return true;
  return Boolean(item.filePath && /\.(png|jpe?g|webp|gif|avif)$/i.test(item.filePath));
}

function isAudioItem(item: UniversalVaultRecord): boolean {
  const mime = (item.mimeType || '').toLowerCase();
  if (mime.startsWith('audio/')) return true;
  if (item.category === 'tts' && item.fileUrl) return true;
  return Boolean(item.filePath && /\.(wav|mp3|ogg|m4a|webm)$/i.test(item.filePath));
}

export const AdminArchiveModal: React.FC<AdminArchiveModalProps> = ({
  open = true,
  onClose,
  toolScope,
  inline = false,
}) => {
  const auth = useAuthSessionOptional();
  const adminEmail = auth?.user?.email?.trim() || '';
  const canAccess = isAdmin(adminEmail);

  const [viewMode, setViewMode] = useState<'activity' | 'users'>('activity');
  const [groupBy, setGroupBy] = useState<'none' | 'user' | 'date'>('none');
  const [toolFilter, setToolFilter] = useState<UniversalVaultTool | 'all'>(toolScope ?? 'all');
  const [categoryFilter, setCategoryFilter] = useState<UniversalVaultCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'deleted'>('all');
  const [userTypeFilter, setUserTypeFilter] = useState<'all' | 'registered' | 'guest'>('all');
  const [selectedUserKey, setSelectedUserKey] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const [items, setItems] = useState<UniversalVaultRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [users, setUsers] = useState<UniversalVaultUserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedJsonId, setExpandedJsonId] = useState<string | null>(null);
  const [confirmPurgeItem, setConfirmPurgeItem] = useState<UniversalVaultRecord | null>(null);

  // Reset toolFilter whenever modal opens with a toolScope
  useEffect(() => {
    if (open || inline) {
      setToolFilter(toolScope ?? 'all');
    }
  }, [open, inline, toolScope]);

  const loadArchive = useCallback(async () => {
    if (!canAccess) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminUniversalArchive(adminEmail, {
        tool: toolFilter,
        category: categoryFilter,
        status: statusFilter,
        userType: userTypeFilter,
        userKey: selectedUserKey || undefined,
        q: searchQuery,
        limit: 180,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل الأرشيف');
    } finally {
      setLoading(false);
    }
  }, [canAccess, adminEmail, toolFilter, categoryFilter, statusFilter, userTypeFilter, selectedUserKey, searchQuery]);

  const loadUsers = useCallback(async () => {
    if (!canAccess) return;
    setUsersLoading(true);
    try {
      const list = await fetchAdminUniversalUsers(adminEmail);
      setUsers(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل دليل المستخدمين');
    } finally {
      setUsersLoading(false);
    }
  }, [canAccess, adminEmail]);

  useEffect(() => {
    if (!canAccess || (!inline && !open)) return;
    if (viewMode === 'activity') {
      void loadArchive();
    } else {
      void loadUsers();
    }
  }, [canAccess, inline, open, viewMode, loadArchive, loadUsers]);

  useEffect(() => {
    if (inline || !open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmPurgeItem) setConfirmPurgeItem(null);
        else onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inline, open, confirmPurgeItem, onClose]);

  const stats = useMemo(() => {
    const deletedCount = items.filter((i) => i.deletedByUser).length;
    const guestCount = items.filter((i) => i.isGuest).length;
    return {
      shown: items.length,
      total,
      deletedCount,
      guestCount,
    };
  }, [items, total]);

  const groupedSections = useMemo(() => {
    if (groupBy === 'none') {
      return [{ key: 'all', heading: '', items }];
    }
    const map = new Map<string, { key: string; heading: string; items: UniversalVaultRecord[] }>();
    for (const item of items) {
      if (groupBy === 'user') {
        const key = item.userKey;
        const heading = `${item.isGuest ? 'زائر بدون حساب' : item.authorName}${item.authorEmail ? ` (${item.authorEmail})` : ''}`;
        const existing = map.get(key) || { key, heading, items: [] };
        existing.items.push(item);
        map.set(key, existing);
      } else {
        const d = new Date(item.createdAt || Date.now());
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const existing = map.get(key) || { key, heading: key, items: [] };
        existing.items.push(item);
        map.set(key, existing);
      }
    }
    return Array.from(map.values());
  }, [items, groupBy]);

  const handleRestore = async (item: UniversalVaultRecord) => {
    setBusyId(`restore:${item.id}`);
    try {
      const ok = await restoreAdminUniversalItem({
        adminEmail,
        userKey: item.userKey,
        category: item.category,
        id: item.id,
      });
      if (ok) {
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id && row.userKey === item.userKey
              ? { ...row, deletedByUser: false, deletedAt: null }
              : row,
          ),
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPurge = async () => {
    if (!confirmPurgeItem) return;
    const target = confirmPurgeItem;
    setBusyId(`purge:${target.id}`);
    try {
      const ok = await purgeAdminUniversalItem({
        adminEmail,
        userKey: target.userKey,
        category: target.category,
        id: target.id,
        filePath: target.filePath,
        audioFilePath: target.audioFilePath,
      });
      if (ok) {
        setItems((prev) =>
          prev.filter((row) => !(row.id === target.id && row.userKey === target.userKey)),
        );
        setTotal((t) => Math.max(0, t - 1));
        setConfirmPurgeItem(null);
      } else {
        setErrorMsg('تعذر الحذف النهائي من Hugging Face');
      }
    } finally {
      setBusyId(null);
    }
  };

  if (!canAccess) return null;
  if (!inline && !open) return null;

  const content = (
    <div
      className={
        inline
          ? 'flex flex-col rounded-2xl border border-white/10 bg-[#0b0d14]/90 text-white'
          : 'flex h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-64px)] lg:h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#0b0d14]/96 text-white shadow-2xl backdrop-blur-2xl'
      }
      dir="rtl"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/12 text-amber-300">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white">الأرشيف الشامل للمسؤول</h2>
              <span className="text-xs text-white/50 tabular-nums">
                {stats.total} سجل · {stats.deletedCount} محذوف من المستخدم · {stats.guestCount} زائر
              </span>
            </div>
            <p className="text-xs text-white/50">
              عرض نشاط المستخدمين والزوار من Hugging Face مع الاستعادة أو الحذف النهائي الدائم
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Scope quick toggle when opened from a tool */}
          {toolScope && (
            <div className="inline-flex rounded-lg border border-white/12 bg-white/5 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setViewMode('activity');
                  setToolFilter(toolScope);
                }}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                  toolFilter === toolScope
                    ? 'bg-white/16 text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {UNIVERSAL_TOOL_LABELS_AR[toolScope]}
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('activity');
                  setToolFilter('all');
                }}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                  toolFilter === 'all'
                    ? 'bg-white/16 text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                كل الأدوات
              </button>
            </div>
          )}

          {/* View Mode Tabs */}
          <div className="inline-flex rounded-lg border border-white/12 bg-white/5 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('activity')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'activity'
                  ? 'bg-white/16 text-white'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              <span>النشاط</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('users')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                viewMode === 'users'
                  ? 'bg-white/16 text-white'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>المستخدمون والزوار</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => (viewMode === 'activity' ? void loadArchive() : void loadUsers())}
            disabled={loading || usersLoading}
            className="flex h-11 w-11 lg:h-8 lg:w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-white/75 transition hover:bg-white/12 hover:text-white disabled:opacity-50"
            title="تحديث"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading || usersLoading ? 'animate-spin' : ''}`}
            />
          </button>

          {!inline && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 lg:h-8 lg:w-8 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-white/75 transition hover:bg-white/12 hover:text-white"
              title="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filters Bar (Activity View) */}
      {viewMode === 'activity' && (
        <div className="flex flex-wrap items-center gap-2.5 border-b border-white/8 bg-white/[0.02] px-5 py-3">
          {/* Search */}
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالعنوان، النص، البريد، أو معرف المستخدم..."
              className="w-full rounded-lg border border-white/12 bg-black/35 py-1.5 pl-3 pr-9 text-xs text-white placeholder:text-white/40 focus:border-white/30 focus:outline-none"
            />
          </div>

          {/* Status segmented */}
          <div className="inline-flex rounded-lg border border-white/12 bg-black/30 p-0.5 text-xs">
            {(
              [
                ['all', 'الكل'],
                ['active', 'نشط'],
                ['deleted', 'محذوف من المستخدم'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 transition ${
                  statusFilter === val
                    ? val === 'deleted'
                      ? 'bg-red-500/25 text-red-200'
                      : 'bg-white/15 text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* User type segmented */}
          <div className="inline-flex rounded-lg border border-white/12 bg-black/30 p-0.5 text-xs">
            {(
              [
                ['all', 'الكل'],
                ['registered', 'مسجل'],
                ['guest', 'زائر'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setUserTypeFilter(val)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 transition ${
                  userTypeFilter === val
                    ? 'bg-white/15 text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Tool select */}
          <select
            value={toolFilter}
            onChange={(e) => setToolFilter(e.target.value as UniversalVaultTool | 'all')}
            className="rounded-lg border border-white/12 bg-[#121520] px-2.5 py-1.5 text-xs text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">كل الأدوات</option>
            {(Object.keys(UNIVERSAL_TOOL_LABELS_AR) as UniversalVaultTool[]).map((t) => (
              <option key={t} value={t}>
                {UNIVERSAL_TOOL_LABELS_AR[t]}
              </option>
            ))}
          </select>

          {/* Category select */}
          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as UniversalVaultCategory | 'all')
            }
            className="rounded-lg border border-white/12 bg-[#121520] px-2.5 py-1.5 text-xs text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">كل التصنيفات</option>
            {(Object.keys(UNIVERSAL_CATEGORY_LABELS_AR) as UniversalVaultCategory[]).map((c) => (
              <option key={c} value={c}>
                {UNIVERSAL_CATEGORY_LABELS_AR[c]}
              </option>
            ))}
          </select>

          {/* Grouping toggle */}
          <div className="inline-flex rounded-lg border border-white/12 bg-black/30 p-0.5 text-xs">
            {(
              [
                ['none', 'زمني'],
                ['user', 'حسب المستخدم'],
                ['date', 'حسب التاريخ'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setGroupBy(val)}
                className={`whitespace-nowrap rounded-md px-2 py-1 transition ${
                  groupBy === val ? 'bg-white/15 text-white' : 'text-white/55 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openAdminArchiveWindow('calls')}
            className="rounded-lg border border-amber-400/30 bg-amber-500/12 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/22"
          >
            أرشيف المكالمات
          </button>
          <button
            type="button"
            onClick={() => openAdminArchiveWindow('activity')}
            className="rounded-lg border border-sky-400/30 bg-sky-500/12 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/22"
          >
            نشاط الصفحات
          </button>

          {selectedUserKey && (
            <button
              type="button"
              onClick={() => setSelectedUserKey('')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-400/30 bg-amber-500/15 px-2.5 py-1.5 text-xs text-amber-200 hover:bg-amber-500/25"
            >
              <Filter className="h-3 w-3" />
              <span className="font-mono text-[11px]">{selectedUserKey}</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="mx-5 mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Main Content */}
      <div className={inline ? 'p-5' : 'flex-1 overflow-y-auto p-5'}>
        {viewMode === 'users' ? (
          usersLoading && users.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-white/60">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>جاري تحميل دليل المستخدمين والزوار...</span>
            </div>
          ) : users.length === 0 ? (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-14 text-center text-sm text-white/55">
              لا يوجد مستخدمون أو زوار مسجلون في الأرشيف حتى الآن.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {users.map((u) => {
                const totalItems = Object.values(u.counts || {}).reduce(
                  (acc, n) => acc + (Number(n) || 0),
                  0,
                );
                return (
                  <div
                    key={u.userKey}
                    className="flex flex-col justify-between rounded-xl border border-white/10 bg-white/[0.03] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {u.isGuest ? (
                            <UserX className="h-4 w-4 shrink-0 text-white/50" />
                          ) : (
                            <UserCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                          )}
                          <span className="truncate text-sm font-semibold text-white">
                            {u.displayName || (u.isGuest ? 'زائر' : 'مستخدم')}
                          </span>
                        </div>
                        <span
                          className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            u.isGuest
                              ? 'bg-white/10 text-white/70'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {u.isGuest ? 'زائر' : 'مسجل'}
                        </span>
                      </div>

                      {u.email && (
                        <p className="mt-1 truncate text-xs text-white/60" dir="ltr">
                          {u.email}
                        </p>
                      )}

                      <p className="mt-1 font-mono text-[11px] text-white/40" dir="ltr">
                        {u.userKey}
                      </p>

                      {u.claimedByUserKey && (
                        <p className="mt-2 rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-200">
                          تم ربطه بالحساب المسجل: <span className="font-mono">{u.claimedByUserKey}</span>
                        </p>
                      )}

                      {Array.isArray(u.linkedGuestKeys) && u.linkedGuestKeys.length > 0 && (
                        <p className="mt-2 rounded-lg border border-indigo-400/25 bg-indigo-500/10 px-2.5 py-1 text-[11px] text-indigo-200">
                          جلسات زائر مرتبطة: <span className="tabular-nums">{u.linkedGuestKeys.length}</span>
                        </p>
                      )}

                      <div className="mt-3 text-xs text-white/55 tabular-nums">
                        إجمالي العناصر: <strong className="text-white">{totalItems}</strong> · آخر ظهور:{' '}
                        {formatDateTime(u.lastSeenAt)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUserKey(u.userKey);
                        setViewMode('activity');
                      }}
                      className="mt-3 w-full rounded-lg border border-white/12 bg-white/8 py-1.5 text-xs font-medium text-white transition hover:bg-white/15"
                    >
                      عرض كل نشاط هذا الحساب
                    </button>
                  </div>
                );
              })}
            </div>
          )
        ) : loading && items.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-white/60">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>جاري تحميل الأرشيف الشامل من Hugging Face...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-14 text-center text-sm text-white/55">
            لا توجد سجلات مطابقة للفلاتر الحالية.
          </div>
        ) : (
          <div className="space-y-5">
            {groupedSections.map((group) => (
              <div key={group.key} className="space-y-3">
                {group.heading && (
                  <div className="flex items-center justify-between border-b border-white/10 pb-1.5 text-xs font-semibold text-amber-200/90">
                    <span>{group.heading}</span>
                    <span className="font-mono text-[11px] text-white/45 tabular-nums">
                      {group.items.length}
                    </span>
                  </div>
                )}
                {group.items.map((item) => {
                  const showImg = isImageItem(item) && Boolean(item.fileUrl);
                  const showAudio = !item.adminOnly && isAudioItem(item) && Boolean(item.fileUrl);
                  const rowKey = `${item.userKey}:${item.category}:${item.id}`;
                  const isExpanded = expandedJsonId === rowKey;
                  const isBusy = busyId === `restore:${item.id}` || busyId === `purge:${item.id}`;

                  return (
                    <article
                      key={rowKey}
                      className={`rounded-xl border p-4 transition ${
                        item.deletedByUser
                          ? 'border-red-500/30 bg-red-950/15'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start gap-4">
                    {/* Thumbnail / Icon */}
                    {showImg ? (
                      <a
                        href={item.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-white/12 bg-black/40"
                      >
                        <img
                          src={item.fileUrl}
                          alt={item.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </a>
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/6 text-white/70">
                        {showAudio ? (
                          <FileAudio className="h-5 w-5" />
                        ) : (
                          <FileText className="h-5 w-5" />
                        )}
                      </div>
                    )}

                    {/* Metadata */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-white">
                          {item.title || 'بدون عنوان'}
                        </h3>

                        {item.adminOnly && (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                            أدمن فقط
                          </span>
                        )}

                        {item.deletedByUser && (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-red-500/40 bg-red-500/20 px-2 py-0.5 text-[11px] font-semibold text-red-200">
                            تم حذفه من قبل المستخدم
                          </span>
                        )}

                        {item.claimedFromGuestKey && (
                          <span className="whitespace-nowrap rounded-md border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-200">
                            مُرقّى من زائر
                          </span>
                        )}
                      </div>

                      {item.summary && (
                        <p className="mt-1 text-xs leading-relaxed text-white/65">
                          {item.summary}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/50 tabular-nums">
                        <span className="font-medium text-white/80">
                          {item.authorName} ({item.isGuest ? 'زائر' : 'مسجل'})
                        </span>
                        {item.authorEmail && (
                          <>
                            <span>·</span>
                            <span dir="ltr">{item.authorEmail}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{UNIVERSAL_TOOL_LABELS_AR[item.tool] || item.tool}</span>
                        <span>·</span>
                        <span>{UNIVERSAL_CATEGORY_LABELS_AR[item.category] || item.category}</span>
                        <span>·</span>
                        <span>{formatDateTime(item.createdAt)}</span>
                        {item.fileSizeBytes ? (
                          <>
                            <span>·</span>
                            <span>{formatBytes(item.fileSizeBytes)}</span>
                          </>
                        ) : null}
                      </div>

                      {item.filePath && (
                        <p className="mt-1 truncate font-mono text-[10px] text-white/35" dir="ltr">
                          HF: {item.filePath}
                        </p>
                      )}

                      {showAudio && item.fileUrl && (
                        <div className="mt-2.5 max-w-md">
                          <audio
                            controls
                            preload="none"
                            src={item.fileUrl}
                            className="h-9 w-full rounded-lg"
                          />
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {item.adminOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            openAdminArchiveWindow(item.category === 'calls' ? 'calls' : 'activity')
                          }
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
                        >
                          <span>فتح العرض المخصص</span>
                        </button>
                      )}
                      {item.fileUrl && !item.adminOnly && (
                        <a
                          href={item.fileUrl}
                          download
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-white/90 transition hover:bg-white/15"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>تنزيل</span>
                        </a>
                      )}

                      {item.payload && Object.keys(item.payload).length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedJsonId(isExpanded ? null : rowKey)}
                          className="whitespace-nowrap rounded-lg border border-white/12 bg-white/6 px-2.5 py-1.5 text-xs text-white/80 transition hover:bg-white/12"
                        >
                          {isExpanded ? 'إخفاء التفاصيل' : 'التفاصيل'}
                        </button>
                      )}

                      {item.deletedByUser && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRestore(item)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>استعادة للمستخدم</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmPurgeItem(item)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-600/20 px-3 py-1.5 text-xs font-semibold text-red-200 transition hover:bg-red-600/35 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف نهائي من Hugging Face</span>
                      </button>
                    </div>
                  </div>

                  {isExpanded && item.payload && (
                    <pre
                      dir="ltr"
                      className="mt-3 max-h-56 overflow-auto rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-[11px] text-white/75"
                    >
                      {JSON.stringify(item.payload, null, 2)}
                    </pre>
                  )}
                </article>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Modal for Permanent Hard-Delete from Hugging Face */}
      {confirmPurgeItem && (
        <div
          className="fixed inset-0 z-[160] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          onClick={() => setConfirmPurgeItem(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-red-500/35 bg-[#120d12] p-5 text-white shadow-2xl"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-500/35 bg-red-500/15 text-red-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">
                  تأكيد الحذف النهائي من Hugging Face
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-white/70">
                  سيتم مسح الملف والسجل نهائياً من مستودع Hugging Face ومن جميع الفهارس ولا يمكن
                  استعادته بعد ذلك.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-white/10 bg-black/40 p-3 text-xs">
              <div className="font-medium text-white">{confirmPurgeItem.title}</div>
              {confirmPurgeItem.filePath && (
                <div className="mt-1 truncate font-mono text-[10px] text-white/45" dir="ltr">
                  {confirmPurgeItem.filePath}
                </div>
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPurgeItem(null)}
                className="rounded-lg border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/15"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busyId === `purge:${confirmPurgeItem.id}`}
                onClick={() => void handleConfirmPurge()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-500 disabled:opacity-60"
              >
                {busyId === `purge:${confirmPurgeItem.id}` ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>حذف نهائي الآن</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (inline) return content;
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex h-[100dvh] items-center justify-center overflow-hidden bg-black/78 p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))] backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="الأرشيف الشامل للمسؤول"
      onClick={onClose}
    >
      {content}
    </div>,
    document.body,
  );
};
