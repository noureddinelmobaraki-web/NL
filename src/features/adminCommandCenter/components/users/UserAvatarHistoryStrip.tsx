/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Archived Profile Avatars Strip (Hugging Face) rendered inside
 * the Identity & Media tab of the 360-Degree User Inspector.
 */

import React from 'react';
import { History, Loader2, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import type { AvatarHistoryEntry } from '../../../account/utils/avatarStorage';

export interface UserAvatarHistoryStripProps {
  history: AvatarHistoryEntry[];
  loading: boolean;
  error: string | null;
  avatarUrl: string | null;
  avatarArchivePath: string | null;
  actionPath: string | null;
  uploadingAvatar: boolean;
  onRefresh: () => void;
  onRestore: (entry: AvatarHistoryEntry) => void;
  onPermanentDelete: (entry: AvatarHistoryEntry) => void;
}

export const UserAvatarHistoryStrip: React.FC<UserAvatarHistoryStripProps> = ({
  history,
  loading,
  error,
  avatarUrl,
  avatarArchivePath,
  actionPath,
  uploadingAvatar,
  onRefresh,
  onRestore,
  onPermanentDelete,
}) => {
  return (
    <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-200">
          <History className="h-3.5 w-3.5 text-purple-300" />
          <span>أرشيف صور البروفايل القديمة (للأدمن فقط)</span>
          {history.length > 0 && (
            <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
              {history.length}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-bold text-zinc-300 hover:bg-white/10 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {error && <p className="text-[11px] text-rose-300 m-0">{error}</p>}

      {loading && history.length === 0 ? (
        <div className="flex items-center gap-2 py-2 text-[11px] text-zinc-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
          <span>جاري تحميل سجل صور البروفايل من Hugging Face...</span>
        </div>
      ) : history.length === 0 ? (
        <p className="text-[11px] text-zinc-500 m-0">
          لا توجد صور مؤرشفة لهذا المستخدم في Hugging Face بعد.
        </p>
      ) : (
        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
          {history.map((entry) => {
            const isActive =
              avatarArchivePath === entry.path ||
              avatarUrl === entry.publicUrl ||
              (!avatarArchivePath && !avatarUrl && entry.status === 'active');
            const isBusy = actionPath === entry.path;

            return (
              <div
                key={entry.path}
                className={`w-32 shrink-0 rounded-xl border p-2 flex flex-col gap-1.5 transition ${
                  isActive
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="relative h-20 w-full overflow-hidden rounded-lg bg-black/50">
                  <img
                    src={entry.publicUrl}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <span
                    className={`absolute top-1 right-1 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold ${
                      isActive
                        ? 'bg-emerald-500/85 text-white'
                        : 'bg-black/75 text-zinc-200 border border-white/15'
                    }`}
                  >
                    {isActive ? 'نشط' : 'أرشيف'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[9px] text-zinc-400 font-mono">
                  <span>{new Date(entry.uploadedAt).toLocaleDateString('ar-MA')}</span>
                  <span>{entry.uploadedBy === 'admin' ? 'أدمن' : 'مستخدم'}</span>
                </div>

                <div className="flex flex-col gap-1 mt-auto">
                  {!isActive && (
                    <button
                      type="button"
                      disabled={isBusy || uploadingAvatar}
                      onClick={() => onRestore(entry)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-100 hover:bg-sky-500/35 disabled:opacity-50 cursor-pointer transition"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3 w-3" />
                      )}
                      <span>تعيين كحالية</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy || uploadingAvatar}
                    onClick={() => onPermanentDelete(entry)}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer transition"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                    <span>حذف نهائي من HF</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
