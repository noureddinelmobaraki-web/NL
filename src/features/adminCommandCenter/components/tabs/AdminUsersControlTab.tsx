/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Full Users Control Tab with searchable/filterable table, Multi-User Bulk
 * Selection (including Shift+Click range select & indeterminate Select All Filtered),
 * sticky Bulk Action Bar + Modal, and Unified 360-Degree User Inspector Drawer.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Ban,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  UserCog,
  Users,
} from 'lucide-react';
import { useAuthSessionOptional } from '../../../../context/AuthContext';
import { AvatarFrame } from '../../../account/components/AvatarFrame';
import { RoleBadgeChips } from '../../../account/roleBadge';
import type { FullAdminUser } from '../../types/adminCommandCenter.types';
import type { BulkActionKind } from '../users/adminBulkActionsRunner';
import { AdminUsersBulkBar } from '../users/AdminUsersBulkBar';
import { AdminUsersBulkModal } from '../users/AdminUsersBulkModal';
import { UserInspector360Drawer } from '../users/UserInspector360Drawer';

export interface AdminUsersControlTabProps {
  users: FullAdminUser[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void | Promise<void>;
  onOpenUserArchive: (userKey: string) => void;
}

type StatusFilter = 'all' | 'active' | 'banned' | 'restricted';

const STATUS_FILTERS: readonly { id: StatusFilter; labelAr: string }[] = [
  { id: 'all', labelAr: 'الكل' },
  { id: 'active', labelAr: 'نشط' },
  { id: 'banned', labelAr: 'محظور' },
  { id: 'restricted', labelAr: 'مقيّد' },
];

const AdminUserTableRow: React.FC<{
  user: FullAdminUser;
  index: number;
  checked: boolean;
  onToggle: (userId: string, rowIndex: number, shiftKey: boolean) => void;
  onOpenArchive: (userId: string) => void;
  onInspect: (userId: string) => void;
}> = ({ user: u, index, checked, onToggle, onOpenArchive, onInspect }) => {
  const activeRestrictions = Object.values(u.restricted_features || {}).filter(Boolean).length;

  return (
    <tr
      className={`border-b border-white/8 transition ${
        checked ? 'bg-sky-500/10' : 'hover:bg-white/[0.04]'
      }`}
    >
      <td className="w-10 py-3 px-3 text-center">
        <input
          type="checkbox"
          checked={checked}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const shiftKey = (e.nativeEvent as MouseEvent | undefined)?.shiftKey ?? false;
            onToggle(u.id, index, shiftKey);
          }}
          aria-label={`تحديد المستخدم ${u.display_name || u.email}`}
          className="h-4 w-4 accent-sky-400 cursor-pointer"
        />
      </td>

      <td className="py-3 px-4">
        <div className="flex items-center gap-3 min-w-[220px]">
          <AvatarFrame frame={u.frame} size={42}>
            {u.avatar_url ? (
              <img src={u.avatar_url} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs font-extrabold text-white">
                {(u.display_name || u.email || 'NL').slice(0, 2).toUpperCase()}
              </span>
            )}
          </AvatarFrame>
          <div className="min-w-0">
            <div className="font-extrabold text-white truncate">
              {u.display_name || 'بدون اسم'}
            </div>
            <div className="text-[11px] text-zinc-400 truncate font-mono">{u.email}</div>
            <RoleBadgeChips role={u.role} badge={u.badge} />
          </div>
        </div>
      </td>

      <td className="py-3 px-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {u.is_banned ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-100">
              <Ban className="h-3 w-3" />
              <span>محظور</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
              <CheckCircle2 className="h-3 w-3" />
              <span>نشط</span>
            </span>
          )}
          {activeRestrictions > 0 && (
            <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
              {activeRestrictions} قيد
            </span>
          )}
        </div>
      </td>

      <td className="py-3 px-3 text-center font-mono text-[11px] text-zinc-300 tabular-nums">
        <span>أغاني {u.song_favorites}</span>
        <span className="mx-1.5 text-zinc-600">·</span>
        <span>أفلام {u.movie_favorites}</span>
        <span className="mx-1.5 text-zinc-600">·</span>
        <span>قوائم {u.playlists}</span>
      </td>

      <td className="py-3 px-3 text-[11px] text-zinc-400 font-mono">
        <div>{new Date(u.created_at).toLocaleDateString('ar-MA')}</div>
        <div className="text-[10px] text-zinc-500">
          {u.last_sign_in_at
            ? `آخر دخول: ${new Date(u.last_sign_in_at).toLocaleDateString('ar-MA')}`
            : 'لم يسجّل دخول'}
        </div>
      </td>

      <td className="py-3 px-4">
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => onOpenArchive(u.id)}
            title="فتح أرشيف المستخدم في Hugging Face"
            className="inline-flex items-center gap-1 rounded-xl border border-purple-400/35 bg-purple-500/15 px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/30 cursor-pointer transition"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>أرشيف HF</span>
          </button>
          <button
            type="button"
            onClick={() => onInspect(u.id)}
            className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer"
          >
            <UserCog className="h-3.5 w-3.5 text-sky-300" />
            <span>تحكم</span>
          </button>
        </div>
      </td>
    </tr>
  );
};

export const AdminUsersControlTab: React.FC<AdminUsersControlTabProps> = ({
  users,
  loading,
  error,
  onRefresh,
  onOpenUserArchive,
}) => {
  const authSession = useAuthSessionOptional();
  const authUser = authSession?.user ?? null;
  const adminEmail = authUser?.email?.trim() || '';
  const currentAdminUserId = authUser?.id ?? null;

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [activeBulkAction, setActiveBulkAction] = useState<BulkActionKind | null>(null);

  const lastCheckedIndexRef = useRef<number | null>(null);
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const validIds = new Set(users.map((u) => u.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'banned' && !u.is_banned) return false;
      if (statusFilter === 'active' && u.is_banned) return false;
      if (
        statusFilter === 'restricted' &&
        !Object.values(u.restricted_features || {}).some(Boolean)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (u.display_name || '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.badge || '').toLowerCase().includes(q) ||
        (u.admin_note || '').toLowerCase().includes(q)
      );
    });
  }, [searchQuery, statusFilter, users]);

  const visibleSelectedCount = useMemo(
    () => filteredUsers.reduce((acc, u) => acc + (selectedIds.has(u.id) ? 1 : 0), 0),
    [filteredUsers, selectedIds],
  );
  const allVisibleSelected =
    filteredUsers.length > 0 && visibleSelectedCount === filteredUsers.length;
  const someVisibleSelected = visibleSelectedCount > 0 && !allVisibleSelected;
  const hiddenSelectedCount = Math.max(0, selectedIds.size - visibleSelectedCount);

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const inspectedUser = useMemo(
    () => users.find((u) => u.id === inspectedUserId) ?? null,
    [inspectedUserId, users],
  );
  const selectedUsersList = useMemo(
    () => users.filter((u) => selectedIds.has(u.id)),
    [selectedIds, users],
  );

  const handleToggleRow = useCallback(
    (userId: string, rowIndex: number, shiftKey: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        const shouldSelect = !prev.has(userId);
        if (shiftKey && lastCheckedIndexRef.current !== null) {
          const start = Math.min(lastCheckedIndexRef.current, rowIndex);
          const end = Math.max(lastCheckedIndexRef.current, rowIndex);
          for (let i = start; i <= end; i += 1) {
            const target = filteredUsers[i];
            if (!target) continue;
            if (shouldSelect) next.add(target.id);
            else next.delete(target.id);
          }
        } else if (shouldSelect) {
          next.add(userId);
        } else {
          next.delete(userId);
        }
        return next;
      });
      lastCheckedIndexRef.current = rowIndex;
    },
    [filteredUsers],
  );

  const handleToggleSelectAllVisible = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) filteredUsers.forEach((u) => next.delete(u.id));
      else filteredUsers.forEach((u) => next.add(u.id));
      return next;
    });
  }, [allVisibleSelected, filteredUsers]);

  const handleClearSucceededIds = useCallback((succeededIds: string[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      succeededIds.forEach((id) => next.delete(id));
      return next;
    });
  }, []);

  return (
    <div className="space-y-4">
      <div className="nl-studio-glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="h-5 w-5 text-sky-300" />
          <div>
            <h2 className="text-base font-extrabold text-white m-0">
              إدارة المستخدمين والصلاحيات ({filteredUsers.length})
            </h2>
            <p className="text-[11px] text-zinc-400 m-0">
              فاحص 360 درجة، تحديد متعدد، وإجراءات جماعية فورية مع حماية تلقائية للمشرف الرئيسي.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-4 w-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم، البريد، الشارة، الملاحظة..."
              aria-label="بحث في قائمة المستخدمين"
              className="h-11 lg:h-9 w-64 max-w-full rounded-xl border border-white/15 bg-black/45 pr-9 pl-3 text-base lg:text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-black/35 p-1">
            {STATUS_FILTERS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                  statusFilter === opt.id ? 'bg-sky-500/30 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.labelAr}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200 m-0">
          {error}
        </p>
      )}

      <div className="nl-studio-glass-panel rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.03] text-zinc-400">
                <th className="w-10 py-3 px-3 text-center">
                  <input
                    ref={selectAllCheckboxRef}
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleToggleSelectAllVisible}
                    aria-label="تحديد جميع المستخدمين الظاهرين"
                    className="h-4 w-4 accent-sky-400 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4 font-bold">المستخدم</th>
                <th className="py-3 px-3 font-bold">الحالة والقيود</th>
                <th className="py-3 px-3 font-bold text-center">النشاط</th>
                <th className="py-3 px-3 font-bold">الانضمام / آخر دخول</th>
                <th className="py-3 px-4 font-bold text-left">التحكم</th>
              </tr>
            </thead>
            <tbody>
              {loading && users.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-zinc-400">
                    <Loader2 className="h-5 w-5 animate-spin inline ml-2 text-sky-300" />
                    جاري تحميل قائمة الحسابات...
                  </td>
                </tr>
              )}
              {!loading && filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-zinc-400">
                    لا توجد حسابات مطابقة لمعايير البحث الحالية.
                  </td>
                </tr>
              )}
              {filteredUsers.map((u, idx) => (
                <AdminUserTableRow
                  key={u.id}
                  user={u}
                  index={idx}
                  checked={selectedIds.has(u.id)}
                  onToggle={handleToggleRow}
                  onOpenArchive={onOpenUserArchive}
                  onInspect={setInspectedUserId}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <AdminUsersBulkBar
        selectedCount={selectedIds.size}
        filteredCount={filteredUsers.length}
        hiddenSelectedCount={hiddenSelectedCount}
        onSelectAllFiltered={() => {
          setSelectedIds((prev) => {
            const next = new Set(prev);
            filteredUsers.forEach((u) => next.add(u.id));
            return next;
          });
        }}
        onClearSelection={() => setSelectedIds(new Set())}
        onTriggerAction={(kind) => setActiveBulkAction(kind)}
      />

      <UserInspector360Drawer
        user={inspectedUser}
        adminEmail={adminEmail}
        currentAdminUserId={currentAdminUserId}
        onClose={() => setInspectedUserId(null)}
        onRefresh={onRefresh}
        onOpenFullArchive={onOpenUserArchive}
      />

      <AdminUsersBulkModal
        kind={activeBulkAction}
        targetUsers={selectedUsersList}
        currentAdminUserId={currentAdminUserId}
        adminEmail={adminEmail}
        onClose={() => setActiveBulkAction(null)}
        onRefresh={onRefresh}
        onClearSucceededIds={handleClearSucceededIds}
      />
    </div>
  );
};
