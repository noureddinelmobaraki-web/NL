/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Isolated Full-Viewport Liquid Glass Shell for Per-Page Admin Archive Windows.
 * - ALWAYS mounts via `createPortal(..., document.body)` at `z-[99999]` (`100dvh`),
 *   completely immune to sticky studio header `backdrop-filter` containing blocks.
 * - Includes Quick Studio Switcher, direct shareable `/admin/archive/:scope` URL badge,
 *   Users & Guests Directory Sidebar, status/user-type filters, Restore, and Confirmation-gated
 *   Permanent Hard-Delete from Hugging Face.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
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
import type {
  UniversalVaultCategory,
  UniversalVaultRecord,
  UniversalVaultUserProfile,
} from '../universalVaultTypes';
import {
  ADMIN_ARCHIVE_SCOPES,
  buildAdminArchivePath,
  getAdminArchiveScopeMeta,
  switchAdminArchiveWindow,
  type AdminArchiveSlug,
} from './adminArchiveBus';

export interface AdminArchiveRenderContext {
  items: UniversalVaultRecord[];
  allLoadedItems: UniversalVaultRecord[];
  loading: boolean;
  adminEmail: string;
  selectedUserKey: string;
  busyId: string | null;
  onRestore: (item: UniversalVaultRecord) => Promise<void>;
  onRequestPurge: (item: UniversalVaultRecord) => void;
  onRefresh: () => Promise<void>;
}

export interface AdminArchiveWindowShellProps {
  slug: AdminArchiveSlug;
  onClose: () => void;
  categoryFilter?: UniversalVaultCategory | 'all';
  extraHeaderControls?: React.ReactNode;
  children: (ctx: AdminArchiveRenderContext) => React.ReactNode;
}

export function formatArchiveBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatArchiveDateTime(ts?: number | null): string {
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

export interface AdminArchiveItemMetaProps {
  item: UniversalVaultRecord;
  busyId: string | null;
  onRestore: (item: UniversalVaultRecord) => Promise<void>;
  onRequestPurge: (item: UniversalVaultRecord) => void;
  extraActions?: React.ReactNode;
  compact?: boolean;
}

export const AdminArchiveItemFooter: React.FC<AdminArchiveItemMetaProps> = ({
  item,
  busyId,
  onRestore,
  onRequestPurge,
  extraActions,
  compact = false,
}) => {
  const isBusy = busyId === `restore:${item.id}` || busyId === `purge:${item.id}`;

  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? 'pt-2' : 'pt-3'} border-t border-white/8`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/55 tabular-nums min-w-0">
        {item.isGuest ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/8 px-1.5 py-0.5 text-[10px] font-medium text-white/80 whitespace-nowrap">
            <UserX className="h-3 w-3 shrink-0" />
            <span>زائر بدون حساب</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-white/85 font-medium truncate max-w-[180px]">
            <UserCheck className="h-3 w-3 shrink-0 text-emerald-400" />
            <span className="truncate">{item.authorName}</span>
          </span>
        )}
        {item.authorEmail && (
          <>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[180px]" dir="ltr">
              {item.authorEmail}
            </span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>{formatArchiveDateTime(item.createdAt)}</span>
        {item.fileSizeBytes ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{formatArchiveBytes(item.fileSizeBytes)}</span>
          </>
        ) : null}
        {item.adminOnly && (
          <span className="inline-flex items-center rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
            أدمن فقط
          </span>
        )}
        {item.deletedByUser && (
          <span className="inline-flex items-center rounded-md border border-red-500/40 bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-200 whitespace-nowrap">
            تم حذفه من قبل المستخدم
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {extraActions}
        {item.fileUrl && !item.adminOnly && (
          <a
            href={item.fileUrl}
            download
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] font-medium text-white/85 transition hover:bg-white/14"
          >
            <Download className="h-3 w-3 shrink-0" />
            <span>تنزيل</span>
          </a>
        )}
        {item.deletedByUser && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onRestore(item)}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            <span>استعادة</span>
          </button>
        )}
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onRequestPurge(item)}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-red-500/40 bg-red-600/20 px-2.5 py-1 text-[11px] font-semibold text-red-200 transition hover:bg-red-600/35 disabled:opacity-50"
        >
          <Trash2 className="h-3 w-3 shrink-0" />
          <span>حذف نهائي من Hugging Face</span>
        </button>
      </div>
    </div>
  );
};

export const AdminArchiveWindowShell: React.FC<AdminArchiveWindowShellProps> = ({
  slug,
  onClose,
  categoryFilter = 'all',
  extraHeaderControls,
  children,
}) => {
  const auth = useAuthSessionOptional();
  const adminEmail = auth?.user?.email?.trim() || '';
  const canAccess = isAdmin(adminEmail);
  const meta = useMemo(() => getAdminArchiveScopeMeta(slug), [slug]);
  const sharePath = useMemo(() => buildAdminArchivePath(slug), [slug]);

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'deleted'>('all');
  const [userTypeFilter, setUserTypeFilter] = useState<'all' | 'registered' | 'guest'>('all');
  const [selectedUserKey, setSelectedUserKey] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarSearch, setSidebarSearch] = useState('');

  const [items, setItems] = useState<UniversalVaultRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [users, setUsers] = useState<UniversalVaultUserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmPurgeItem, setConfirmPurgeItem] = useState<UniversalVaultRecord | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Lock body scroll while isolated archive window is mounted
  useEffect(() => {
    if (!canAccess || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [canAccess]);

  // Escape key closes confirm modal first, then window
  useEffect(() => {
    if (!canAccess) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmPurgeItem) setConfirmPurgeItem(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canAccess, confirmPurgeItem, onClose]);

  const effectiveCategoryFilter = categoryFilter !== 'all' ? categoryFilter : meta.category ?? 'all';

  const loadArchive = useCallback(async () => {
    if (!canAccess) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminUniversalArchive(adminEmail, {
        tool: meta.tool,
        category: effectiveCategoryFilter,
        status: statusFilter,
        userType: userTypeFilter,
        userKey: selectedUserKey || undefined,
        q: searchQuery,
        limit: 220,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل الأرشيف من الخادم');
    } finally {
      setLoading(false);
    }
  }, [canAccess, adminEmail, meta.tool, effectiveCategoryFilter, statusFilter, userTypeFilter, selectedUserKey, searchQuery]);

  const loadUsers = useCallback(async () => {
    if (!canAccess) return;
    setUsersLoading(true);
    try {
      const list = await fetchAdminUniversalUsers(adminEmail);
      setUsers(list);
    } catch {
      /* non-fatal: sidebar still derives creators from loaded items */
    } finally {
      setUsersLoading(false);
    }
  }, [canAccess, adminEmail]);

  useEffect(() => {
    void loadArchive();
  }, [loadArchive]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  // Reset selected user filter when switching studio scope
  useEffect(() => {
    setSelectedUserKey('');
    setSearchQuery('');
  }, [slug]);

  const directoryEntries = useMemo(() => {
    const map = new Map<
      string,
      {
        userKey: string;
        displayName: string;
        email?: string;
        isGuest: boolean;
        scopeCount: number;
        totalCount: number;
        lastSeenAt: number;
      }
    >();

    for (const u of users) {
      const totalItems = Object.values(u.counts || {}).reduce(
        (acc, n) => acc + (Number(n) || 0),
        0,
      );
      map.set(u.userKey, {
        userKey: u.userKey,
        displayName: u.displayName || (u.isGuest ? 'زائر بدون حساب' : 'مستخدم NL'),
        email: u.email,
        isGuest: Boolean(u.isGuest),
        scopeCount: 0,
        totalCount: totalItems,
        lastSeenAt: u.lastSeenAt || 0,
      });
    }

    for (const it of items) {
      const existing = map.get(it.userKey);
      if (existing) {
        existing.scopeCount += 1;
        if (!existing.email && it.authorEmail) existing.email = it.authorEmail;
        if (it.createdAt > existing.lastSeenAt) existing.lastSeenAt = it.createdAt;
      } else {
        map.set(it.userKey, {
          userKey: it.userKey,
          displayName: it.authorName || (it.isGuest ? 'زائر بدون حساب' : 'مستخدم NL'),
          email: it.authorEmail,
          isGuest: Boolean(it.isGuest),
          scopeCount: 1,
          totalCount: 1,
          lastSeenAt: it.createdAt || 0,
        });
      }
    }

    const q = sidebarSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((entry) => {
        if (userTypeFilter === 'registered' && entry.isGuest) return false;
        if (userTypeFilter === 'guest' && !entry.isGuest) return false;
        if (!q) return true;
        return (
          entry.displayName.toLowerCase().includes(q) ||
          (entry.email || '').toLowerCase().includes(q) ||
          entry.userKey.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.scopeCount - a.scopeCount || b.lastSeenAt - a.lastSeenAt);
  }, [users, items, sidebarSearch, userTypeFilter]);

  const stats = useMemo(() => {
    const deletedCount = items.filter((i) => i.deletedByUser).length;
    const guestCount = items.filter((i) => i.isGuest).length;
    return { total, shown: items.length, deletedCount, guestCount };
  }, [items, total]);

  const handleRestore = useCallback(
    async (item: UniversalVaultRecord) => {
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
    },
    [adminEmail],
  );

  const handleConfirmPurge = useCallback(async () => {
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
  }, [adminEmail, confirmPurgeItem]);

  const handleCopyShareUrl = () => {
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${sharePath}` : sharePath;
    void navigator.clipboard?.writeText(fullUrl).then(() => {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    });
  };

  if (!canAccess || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-black/82 p-2 sm:p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label={meta.titleAr}
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[92dvh] w-[96vw] max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#090b11]/96 text-white shadow-[0_32px_96px_rgba(0,0,0,0.92)]"
      >
        {/* Top Bar */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.025] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/12 text-amber-300">
              <Shield className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm sm:text-base font-semibold text-white truncate">
                  {meta.titleAr}
                </h1>
                <button
                  type="button"
                  onClick={handleCopyShareUrl}
                  title="نسخ رابط الأرشيف المباشر"
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-black/45 px-2 py-0.5 font-mono text-[11px] text-white/70 transition hover:border-white/25 hover:text-white"
                  dir="ltr"
                >
                  <span>/admin/archive/{slug}</span>
                  {copiedUrl ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 opacity-60" />
                  )}
                </button>
              </div>
              <p className="mt-0.5 text-xs text-white/50 tabular-nums truncate">
                {stats.total} سجل · {stats.deletedCount} محذوف من المستخدم · {stats.guestCount} زائر
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Quick Studio Switcher */}
            <label className="inline-flex items-center gap-1.5 text-xs text-white/60">
              <span className="hidden md:inline whitespace-nowrap">تبديل الأرشيف:</span>
              <select
                value={slug}
                onChange={(e) => switchAdminArchiveWindow(e.target.value as AdminArchiveSlug)}
                aria-label="التبديل بين أرشيفات الاستوديوهات"
                className="rounded-lg border border-white/14 bg-[#121622] px-2.5 py-1.5 text-xs font-medium text-white focus:border-amber-400/50 focus:outline-none"
              >
                {ADMIN_ARCHIVE_SCOPES.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.shortLabelAr} (/admin/archive/{s.slug})
                  </option>
                ))}
                <option value="all">كل الأدوات (/admin/archive/all)</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-white/6 px-2.5 py-1.5 text-xs text-white/80 hover:bg-white/12"
            >
              <Users className="h-3.5 w-3.5" />
              <span>المستخدمون ({directoryEntries.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void loadArchive();
                void loadUsers();
              }}
              disabled={loading}
              title="تحديث الأرشيف"
              className="flex h-11 w-11 lg:h-8 lg:w-8 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-white/75 transition hover:bg-white/14 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              title="إغلاق نافذة الأرشيف"
              aria-label="إغلاق"
              className="flex h-11 w-11 lg:h-8 lg:w-8 items-center justify-center rounded-lg border border-white/14 bg-white/8 text-white/80 transition hover:bg-red-500/20 hover:border-red-400/40 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Filters & View-Specific Controls Bar */}
        <div className="shrink-0 flex flex-wrap items-center gap-2.5 border-b border-white/8 bg-white/[0.015] px-4 py-2.5 sm:px-5">
          <div className="relative min-w-[210px] flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث في العناوين، النصوص، البريد، أو معرف المستخدم..."
              className="w-full rounded-lg border border-white/12 bg-black/40 py-1.5 pl-3 pr-9 text-xs text-white placeholder:text-white/40 focus:border-white/30 focus:outline-none"
            />
          </div>

          {/* Status segmented */}
          <div className="inline-flex rounded-lg border border-white/12 bg-black/35 p-0.5 text-xs">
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
                className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                  statusFilter === val
                    ? val === 'deleted'
                      ? 'bg-red-500/25 text-red-200'
                      : 'bg-white/16 text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* User type segmented */}
          <div className="inline-flex rounded-lg border border-white/12 bg-black/35 p-0.5 text-xs">
            {(
              [
                ['all', 'الكل'],
                ['registered', 'مسجّلون'],
                ['guest', 'ضيوف'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setUserTypeFilter(val)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                  userTypeFilter === val
                    ? 'bg-white/16 text-white'
                    : 'text-white/55 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {extraHeaderControls}
        </div>

        {errorMsg && (
          <div className="shrink-0 mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-200">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-200/75 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main Split Workspace: Users & Guests Sidebar + Scrollable Tool-Tailored Content */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Users & Guests Directory Sidebar */}
          <aside
            className={`${
              mobileSidebarOpen ? 'flex absolute inset-y-[120px] right-0 z-30 shadow-2xl' : 'hidden'
            } lg:static lg:flex w-[268px] shrink-0 flex-col border-l border-white/10 bg-[#07090e]/95 overflow-hidden`}
          >
            <div className="shrink-0 border-b border-white/8 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-white/85 mb-2">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-amber-300" />
                  <span>المستخدمون والضيوف</span>
                </span>
                <span className="font-mono text-[11px] text-white/45 tabular-nums">
                  {directoryEntries.length}
                </span>
              </div>
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="تصفية الدليل..."
                className="w-full rounded-lg border border-white/10 bg-black/45 px-2.5 py-1.5 text-[11px] text-white placeholder:text-white/35 focus:border-white/25 focus:outline-none"
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedUserKey('');
                  setMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-right text-xs transition ${
                  selectedUserKey === ''
                    ? 'bg-white/14 text-white font-semibold'
                    : 'text-white/65 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span className="truncate">جميع المستخدمين والضيوف</span>
                <span className="font-mono text-[11px] text-white/50 tabular-nums">
                  {total}
                </span>
              </button>

              {usersLoading && directoryEntries.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-white/45">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>جاري تحميل الدليل...</span>
                </div>
              ) : (
                directoryEntries.map((u) => {
                  const active = selectedUserKey === u.userKey;
                  return (
                    <button
                      key={u.userKey}
                      type="button"
                      onClick={() => {
                        setSelectedUserKey(active ? '' : u.userKey);
                        setMobileSidebarOpen(false);
                      }}
                      className={`w-full rounded-lg border px-2.5 py-2 text-right transition ${
                        active
                          ? 'border-amber-400/40 bg-amber-500/14 text-white'
                          : 'border-transparent bg-transparent text-white/70 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0 text-xs font-medium">
                          {u.isGuest ? (
                            <UserX className="h-3.5 w-3.5 shrink-0 text-white/45" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          )}
                          <span className="truncate">
                            {u.isGuest ? 'زائر بدون حساب' : u.displayName}
                          </span>
                        </span>
                        <span className="font-mono text-[10px] text-white/50 tabular-nums shrink-0">
                          {u.scopeCount > 0 ? u.scopeCount : u.totalCount}
                        </span>
                      </div>
                      {u.email ? (
                        <p className="mt-0.5 truncate text-[10px] text-white/45" dir="ltr">
                          {u.email}
                        </p>
                      ) : (
                        <p className="mt-0.5 truncate font-mono text-[10px] text-white/35" dir="ltr">
                          {u.userKey}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Main Scrollable Content Canvas */}
          <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
            {children({
              items,
              allLoadedItems: items,
              loading,
              adminEmail,
              selectedUserKey,
              busyId,
              onRestore: handleRestore,
              onRequestPurge: setConfirmPurgeItem,
              onRefresh: loadArchive,
            })}
          </main>
        </div>

        {/* Permanent Hard-Delete Confirmation Modal */}
        {confirmPurgeItem && (
          <div
            className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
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
                    سيتم حذف هذا السجل وملفه المرتبط نهائياً من مستودع Hugging Face ومن جميع الفهارس ولا يمكن استعادته بعد ذلك.
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-white/10 bg-black/45 p-3 text-xs">
                <div className="font-medium text-white truncate">
                  {confirmPurgeItem.title || 'بدون عنوان'}
                </div>
                <div className="mt-1 text-[11px] text-white/55">
                  {confirmPurgeItem.isGuest ? 'زائر بدون حساب' : confirmPurgeItem.authorName}
                  {confirmPurgeItem.authorEmail ? ` · ${confirmPurgeItem.authorEmail}` : ''}
                </div>
                {confirmPurgeItem.filePath && (
                  <div className="mt-1 truncate font-mono text-[10px] text-white/40" dir="ltr">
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
    </div>,
    document.body,
  );
};

export function openExternalFile(url?: string): void {
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
}

export { ExternalLink };
