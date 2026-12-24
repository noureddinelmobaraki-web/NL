/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Profile Metadata Form (display_name, frame, bio, role, multi-badges, admin_note)
 * used inside `UserInspectorIdentityTab`.
 */

import React from 'react';
import { Loader2, Save } from 'lucide-react';
import {
  FRAME_IDS,
  FRAME_LABELS,
  type FrameId,
} from '../../../account/components/AvatarFrame';
import {
  BADGE_DEFS,
  BADGE_OPTIONS,
  ROLE_DEFS,
  ROLE_OPTIONS,
} from '../../../account/roleBadge';

export interface UserIdentityProfileFormProps {
  displayName: string;
  bio: string;
  frame: string;
  role: string;
  badgeList: string[];
  adminNote: string;
  saving: boolean;
  onDisplayNameChange: (val: string) => void;
  onBioChange: (val: string) => void;
  onFrameChange: (val: string) => void;
  onRoleChange: (val: string) => void;
  onToggleBadge: (key: string) => void;
  onAdminNoteChange: (val: string) => void;
  onSave: () => void;
}

export const UserIdentityProfileForm: React.FC<UserIdentityProfileFormProps> = ({
  displayName,
  bio,
  frame,
  role,
  badgeList,
  adminNote,
  saving,
  onDisplayNameChange,
  onBioChange,
  onFrameChange,
  onRoleChange,
  onToggleBadge,
  onAdminNoteChange,
  onSave,
}) => {
  return (
    <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-zinc-300">الاسم الظاهر</span>
          <input
            type="text"
            value={displayName}
            onChange={(e) => onDisplayNameChange(e.target.value)}
            maxLength={60}
            className="h-9 w-full rounded-xl border border-white/15 bg-black/45 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
          />
        </label>

        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-zinc-300">إطار الأفاتار</span>
          <select
            value={frame}
            onChange={(e) => onFrameChange(e.target.value)}
            className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
          >
            {FRAME_IDS.map((f: FrameId) => (
              <option key={f} value={f}>
                {FRAME_LABELS[f]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-zinc-300">النبذة التعريفية (Bio)</span>
        <textarea
          rows={2}
          value={bio}
          onChange={(e) => onBioChange(e.target.value)}
          maxLength={240}
          className="w-full rounded-xl border border-white/15 bg-black/45 p-3 text-xs text-white focus:border-sky-400 focus:outline-none"
        />
      </label>

      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-zinc-300">الرتبة (Role)</span>
        <select
          value={role}
          onChange={(e) => onRoleChange(e.target.value)}
          className="h-9 w-full rounded-xl border border-white/15 bg-black/60 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
        >
          <option value="">— بدون رتبة —</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {ROLE_DEFS[r].label} ({r})
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-1.5">
        <span className="text-[11px] font-bold text-zinc-300 block">
          الشارات (يمكن اختيار أكثر من شارة)
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl border border-white/10 bg-black/35 [scrollbar-width:thin]">
          {BADGE_OPTIONS.map((b) => {
            const checked = badgeList.includes(b);
            return (
              <label
                key={b}
                className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px] cursor-pointer transition ${
                  checked
                    ? 'border-sky-400/50 bg-sky-500/20 text-white font-bold'
                    : 'border-white/8 bg-white/[0.02] text-zinc-300 hover:bg-white/10'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleBadge(b)}
                  className="accent-sky-400"
                />
                <span className="truncate">{BADGE_DEFS[b].label}</span>
              </label>
            );
          })}
        </div>
      </div>

      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-zinc-300">
          رسالة إدارية تظهر في بروفايل المستخدم
        </span>
        <textarea
          rows={2}
          value={adminNote}
          onChange={(e) => onAdminNoteChange(e.target.value)}
          placeholder="اكتب ملاحظة أو تنبيه خاص يظهر للمستخدم..."
          className="w-full rounded-xl border border-white/15 bg-black/45 p-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
        />
      </label>

      <div className="pt-1">
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="nl-studio-glass-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          <span>حفظ بيانات الهوية</span>
        </button>
      </div>
    </section>
  );
};
