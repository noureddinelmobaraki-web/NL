/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Per-User & Per-Studio Hugging Face Archive Explorer Tab.
 * Supports User Dropdown selector, Studio/Category filter pills, search,
 * full ChatTranscriptViewer, MediaPromptGalleryCard, 1-click "تعيين كصورة بروفايل",
 * soft-delete restore, and permanent HF hard-delete.
 */

import React, { useEffect, useState } from 'react';
import {
  Archive,
  FolderOpen,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  UNIVERSAL_CATEGORY_LABELS_AR,
  type UniversalVaultCategory,
  type UniversalVaultRecord,
} from '../../../universalVault/universalVaultTypes';
import { setAdminUserAvatar } from '../../services/adminCommandService';
import { useAdminHfUserArchive } from '../../hooks/useAdminHfUserArchive';
import { ChatTranscriptViewer } from '../archiveViewers/ChatTranscriptViewer';
import { MediaPromptGalleryCard } from '../archiveViewers/MediaPromptGalleryCard';
import { UserArchiveDrawer } from '../archiveViewers/UserArchiveDrawer';

const ARCHIVE_CATEGORIES: readonly (UniversalVaultCategory | 'all')[] = [
  'all',
  'chat',
  'images',
  'tts',
  'audio',
  'profiles',
  'uploads',
  'tools',
  'prompts',
  'calls',
  'activity',
];

export interface AdminHfArchiveTabProps {
  adminEmail: string;
  initialTargetUserKey?: string | null;
  onConsumeTargetUserKey?: () => void;
}

export const AdminHfArchiveTab: React.FC<AdminHfArchiveTabProps> = ({
  adminEmail,
  initialTargetUserKey,
  onConsumeTargetUserKey,
}) => {
  const archive = useAdminHfUserArchive(adminEmail, true);
  const [inspectedChat, setInspectedChat] = useState<UniversalVaultRecord | null>(null);
  const [drawerUser, setDrawerUser] = useState<{
    userKey: string;
    displayName: string;
    email: string;
  } | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  useEffect(() => {
    if (!initialTargetUserKey) return;
    archive.focusUserArchive(initialTargetUserKey);
    onConsumeTargetUserKey?.();
  }, [archive, initialTargetUserKey, onConsumeTargetUserKey]);

  const handleSetAsProfileAvatar = async (item: UniversalVaultRecord) => {
    const publicAvatarUrl =
      (typeof item.payload?.publicAvatarUrl === 'string' && item.payload.publicAvatarUrl) ||
      item.fileUrl;
    const rawTargetId =
      (typeof item.payload?.targetUserId === 'string' && item.payload.targetUserId.trim()) ||
      (typeof item.payload?.userId === 'string' && item.payload.userId.trim()) ||
      (item.userKey.startsWith('user:') ? item.userKey.slice(5).trim() : item.userKey.trim());
    if (!publicAvatarUrl || !rawTargetId || item.isGuest) return;
    try {
      await setAdminUserAvatar({
        targetUserId: rawTargetId,
        avatar_url: publicAvatarUrl,
        avatar_archive_path: item.filePath ?? null,
      });
      setActionToast(`تم تعيين الصورة كصورة بروفايل رسمية للمستخدم ${item.authorName || rawTargetId}.`);
      window.setTimeout(() => setActionToast(null), 3500);
    } catch (err) {
      setActionToast(err instanceof Error ? err.message : 'تعذر تعيين صورة البروفايل.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="nl-studio-glass-panel rounded-3xl p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Archive className="h-5 w-5 text-purple-300" />
            <div>
              <h2 className="text-base font-extrabold text-white m-0">
                أرشيف Hugging Face الشامل ({archive.total})
              </h2>
              <p className="text-[11px] text-zinc-400 m-0">
                استعراض المحادثات والصور والصوتيات والفيديوهات وصور البروفايل حسب المستخدم أو الاستوديو.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switch */}
            <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => archive.setFilterField('mode', 'byUser')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                  archive.filters.mode === 'byUser'
                    ? 'bg-sky-500/30 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>حسب المستخدم</span>
              </button>
              <button
                type="button"
                onClick={() => archive.setFilterField('mode', 'byStudio')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition ${
                  archive.filters.mode === 'byStudio'
                    ? 'bg-purple-500/30 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>معرض الاستوديوهات</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void archive.refresh()}
              disabled={archive.loading}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${archive.loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {/* User Dropdown + Search + Status */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <select
            value={archive.filters.selectedUserKey}
            onChange={(e) => archive.setFilterField('selectedUserKey', e.target.value)}
            aria-label="تصفية حسب المستخدم"
            className="h-9 rounded-xl border border-white/15 bg-black/55 px-3 text-xs text-white focus:border-sky-400 focus:outline-none"
          >
            <option value="all">جميع المستخدمين والزوار ({archive.users.length})</option>
            {archive.users.map((u) => (
              <option key={u.userKey} value={u.userKey}>
                {u.displayName || u.email || u.userKey}
                {u.isGuest ? ' (زائر)' : ''}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="h-4 w-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={archive.filters.searchQuery}
              onChange={(e) => archive.setFilterField('searchQuery', e.target.value)}
              placeholder="بحث في البرومبتات أو العناوين..."
              className="h-11 lg:h-9 w-full rounded-xl border border-white/15 bg-black/50 pr-9 pl-3 text-base lg:text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <select
            value={archive.filters.status}
            onChange={(e) =>
              archive.setFilterField(
                'status',
                e.target.value as 'all' | 'active' | 'deleted',
              )
            }
            aria-label="حالة الأرشفة"
            className="h-11 lg:h-9 rounded-xl border border-white/15 bg-black/55 px-3 text-base lg:text-xs text-white focus:border-sky-400 focus:outline-none"
          >
            <option value="all">كل الحالات (النشطة والمحذوفة)</option>
            <option value="active">النشطة فقط</option>
            <option value="deleted">المحذوفة عند المستخدمين فقط</option>
          </select>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {ARCHIVE_CATEGORIES.map((cat) => {
            const active = archive.filters.category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => archive.setFilterField('category', cat)}
                className={`rounded-xl border px-3 py-1 text-[11px] font-bold cursor-pointer transition ${
                  active
                    ? 'border-sky-400/55 bg-sky-500/25 text-white'
                    : 'border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                }`}
              >
                {cat === 'all' ? 'كل التصنيفات' : UNIVERSAL_CATEGORY_LABELS_AR[cat]}
              </button>
            );
          })}
        </div>
      </div>

      {actionToast && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-100">
          {actionToast}
        </div>
      )}

      {archive.error && (
        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
          {archive.error}
        </div>
      )}

      {/* Expanded Chat Viewer Panel */}
      {inspectedChat && (
        <div className="nl-studio-glass-panel rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-sky-200">
              عارض نص المحادثة المؤرشفة
            </span>
            <button
              type="button"
              onClick={() => setInspectedChat(null)}
              className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>إغلاق</span>
            </button>
          </div>
          <ChatTranscriptViewer record={inspectedChat} adminEmail={adminEmail} />
        </div>
      )}

      {/* Loading */}
      {archive.loading && archive.items.length === 0 && (
        <div className="nl-studio-glass-panel rounded-3xl py-16 flex items-center justify-center gap-2 text-xs text-zinc-300">
          <Loader2 className="h-5 w-5 animate-spin text-sky-300" />
          <span>جاري الاتصال بأرشيف Hugging Face...</span>
        </div>
      )}

      {/* Empty */}
      {!archive.loading && archive.items.length === 0 && (
        <div className="nl-studio-glass-panel rounded-3xl py-16 text-center text-xs text-zinc-400">
          لا توجد سجلات مؤرشفة مطابقة للفلاتر الحالية.
        </div>
      )}

      {/* Mode 1: Grouped By User */}
      {!archive.loading &&
        archive.filters.mode === 'byUser' &&
        archive.userGroups.length > 0 && (
          <div className="space-y-4">
            {archive.userGroups.map((group) => (
              <section
                key={group.userKey}
                className="nl-studio-glass-panel rounded-3xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-white m-0 truncate">
                        {group.displayName}
                      </h3>
                      {group.isGuest && (
                        <span className="rounded-md border border-zinc-400/30 bg-zinc-500/20 px-1.5 py-0.5 text-[10px] font-bold text-zinc-200">
                          زائر
                        </span>
                      )}
                      <span className="rounded-md border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                        {group.items.length} عنصر
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 m-0 font-mono truncate">
                      {group.email || group.userKey}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setDrawerUser({
                        userKey: group.userKey,
                        displayName: group.displayName,
                        email: group.email,
                      })
                    }
                    className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-sky-300" />
                    <span>فتح الملف الكامل</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {group.items.slice(0, 6).map((item) => (
                    <MediaPromptGalleryCard
                      key={item.id}
                      item={item}
                      adminEmail={adminEmail}
                      busy={archive.busyItemId === item.id}
                      onRestore={(row) => void archive.restoreItem(row)}
                      onPurge={(row) => void archive.purgeItem(row)}
                      onInspectChat={(row) => setInspectedChat(row)}
                      onSetAsProfileAvatar={(row) => void handleSetAsProfileAvatar(row)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

      {/* Mode 2: Flat Studio/Category Gallery */}
      {!archive.loading &&
        archive.filters.mode === 'byStudio' &&
        archive.items.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {archive.items.map((item) => (
              <MediaPromptGalleryCard
                key={item.id}
                item={item}
                adminEmail={adminEmail}
                busy={archive.busyItemId === item.id}
                onRestore={(row) => void archive.restoreItem(row)}
                onPurge={(row) => void archive.purgeItem(row)}
                onInspectChat={(row) => setInspectedChat(row)}
                onSetAsProfileAvatar={(row) => void handleSetAsProfileAvatar(row)}
              />
            ))}
          </div>
        )}

      <UserArchiveDrawer
        isOpen={Boolean(drawerUser)}
        userKey={drawerUser?.userKey ?? null}
        displayName={drawerUser?.displayName}
        email={drawerUser?.email}
        adminEmail={adminEmail}
        onClose={() => setDrawerUser(null)}
        onSetAsProfileAvatar={(row) => void handleSetAsProfileAvatar(row)}
      />
    </div>
  );
};
