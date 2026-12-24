/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Sticky Multi-User Bulk Action Bar shown when one or more users are selected
 * in `AdminUsersControlTab`.
 */

import React from 'react';
import {
  Ban,
  CheckCircle2,
  CheckSquare,
  Megaphone,
  ShieldAlert,
  Tag,
  VolumeX,
  X,
} from 'lucide-react';
import type { BulkActionKind } from './adminBulkActionsRunner';

export interface AdminUsersBulkBarProps {
  selectedCount: number;
  filteredCount: number;
  hiddenSelectedCount: number;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
  onTriggerAction: (kind: BulkActionKind) => void;
}

const BULK_ACTIONS: readonly {
  kind: BulkActionKind;
  labelAr: string;
  icon: React.ComponentType<{ className?: string }>;
  toneClass: string;
}[] = [
  {
    kind: 'ban',
    labelAr: 'حظر',
    icon: Ban,
    toneClass: 'border-rose-400/45 bg-rose-500/20 text-rose-100 hover:bg-rose-500/35',
  },
  {
    kind: 'unban',
    labelAr: 'فك الحظر',
    icon: CheckCircle2,
    toneClass: 'border-emerald-400/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/35',
  },
  {
    kind: 'restrictions',
    labelAr: 'القيود',
    icon: ShieldAlert,
    toneClass: 'border-amber-400/45 bg-amber-500/20 text-amber-100 hover:bg-amber-500/35',
  },
  {
    kind: 'profilePatch',
    labelAr: 'الرتبة / الشارة / الملاحظة',
    icon: Tag,
    toneClass: 'border-sky-400/45 bg-sky-500/20 text-sky-100 hover:bg-sky-500/35',
  },
  {
    kind: 'clearThemeSong',
    labelAr: 'إزالة أغنية البروفايل',
    icon: VolumeX,
    toneClass: 'border-white/20 bg-white/10 text-zinc-100 hover:bg-white/20',
  },
  {
    kind: 'targetedAnnouncement',
    labelAr: 'إعلان موجه',
    icon: Megaphone,
    toneClass: 'border-purple-400/45 bg-purple-500/20 text-purple-100 hover:bg-purple-500/35',
  },
];

export const AdminUsersBulkBar: React.FC<AdminUsersBulkBarProps> = ({
  selectedCount,
  filteredCount,
  hiddenSelectedCount,
  onSelectAllFiltered,
  onClearSelection,
  onTriggerAction,
}) => {
  if (selectedCount === 0) return null;

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="شريط الإجراءات الجماعية للمستخدمين"
      data-nl-admin-bulk-bar="true"
      className="sticky bottom-3 z-40 nl-studio-glass-panel rounded-2xl border-sky-400/35 shadow-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3 py-1 text-xs font-extrabold text-white">
          <CheckSquare className="h-3.5 w-3.5 text-sky-300" />
          <span>تم تحديد {selectedCount} مستخدم</span>
        </span>

        {hiddenSelectedCount > 0 && (
          <span className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
            {hiddenSelectedCount} خارج الفلتر
          </span>
        )}

        <button
          type="button"
          onClick={onSelectAllFiltered}
          className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-zinc-200 hover:bg-white/15 cursor-pointer"
        >
          تحديد الكل ({filteredCount})
        </button>

        <button
          type="button"
          onClick={onClearSelection}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-zinc-300 hover:bg-white/15 cursor-pointer"
        >
          <X className="h-3 w-3" />
          <span>إلغاء التحديد</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {BULK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.kind}
              type="button"
              onClick={() => onTriggerAction(action.kind)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition ${action.toneClass}`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{action.labelAr}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
