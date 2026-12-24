/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified 360-Degree User Inspector Slide-Over Drawer (portaled to document.body).
 * Combines identity/media editing, live Supabase library & activity (`useAdminUser`),
 * embedded Hugging Face universal archive (`UserArchiveContent`), and security/ban controls.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink } from 'lucide-react';
import { isAdmin } from '../../../../config/admin';
import { useBackToClose } from '../../../../hooks/useBackToClose';
import { useAdminUser } from '../../../admin/useAdminUser';
import type { UniversalVaultRecord } from '../../../universalVault/universalVaultTypes';
import {
  clearAdminUserThemeSong,
  setAdminUserAvatar,
  setAdminUserRestrictions,
} from '../../services/adminCommandService';
import type { FullAdminUser } from '../../types/adminCommandCenter.types';
import { UserArchiveContent } from '../archiveViewers/UserArchiveContent';
import { UserInspectorHeader, type InspectorTabId } from './UserInspectorHeader';
import { UserInspectorOverviewTab } from './UserInspectorOverviewTab';
import { UserInspectorIdentityTab } from './UserInspectorIdentityTab';
import { UserInspectorLibraryTab } from './UserInspectorLibraryTab';
import { UserInspectorSecurityTab } from './UserInspectorSecurityTab';

export type { InspectorTabId };

export interface UserInspector360DrawerProps {
  user: FullAdminUser | null;
  adminEmail: string;
  currentAdminUserId: string | null;
  onClose: () => void;
  onRefresh: () => void | Promise<void>;
  onOpenFullArchive: (userKey: string) => void;
}

export const UserInspector360Drawer: React.FC<UserInspector360DrawerProps> = ({
  user,
  adminEmail,
  currentAdminUserId,
  onClose,
  onRefresh,
  onOpenFullArchive,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTabId>('overview');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [identityDirty, setIdentityDirty] = useState(false);
  const [securityDirty, setSecurityDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [quickBusy, setQuickBusy] = useState<'ban' | 'song' | null>(null);

  const detailState = useAdminUser(user?.id ?? null);
  const isDirty = identityDirty || securityDirty;
  const isProtectedAdmin = user
    ? (Boolean(currentAdminUserId) && user.id === currentAdminUserId) || isAdmin(user.email)
    : false;

  useEffect(() => {
    setActiveTab('overview');
    setNotice(null);
    setError(null);
    setIdentityDirty(false);
    setSecurityDirty(false);
    setConfirmDiscard(false);
  }, [user?.id]);

  const requestClose = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [isDirty, onClose]);

  useBackToClose(Boolean(user), requestClose, {
    priority: 25,
    layerId: 'nl-admin-user-inspector-360',
  });

  useEffect(() => {
    if (!user) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [requestClose, user]);

  const handleFeedback = useCallback((nextNotice: string | null, nextError: string | null) => {
    setNotice(nextNotice);
    setError(nextError);
  }, []);

  if (!user) return null;

  const handleQuickBanToggle = async () => {
    if (isProtectedAdmin) return;
    setQuickBusy('ban');
    handleFeedback(null, null);
    try {
      const nextBanned = !user.is_banned;
      await setAdminUserRestrictions({
        targetUserId: user.id,
        is_banned: nextBanned,
        ban_reason: nextBanned ? user.ban_reason || 'إجراء إداري سريع' : null,
        banned_until: nextBanned ? user.banned_until : null,
        restricted_features: user.restricted_features || {},
      });
      await onRefresh();
      handleFeedback(
        nextBanned ? 'تم حظر الحساب بنجاح.' : 'تم فك الحظر وتنظيف سبب الحظر بنجاح.',
        null,
      );
    } catch (err) {
      handleFeedback(null, err instanceof Error ? err.message : 'تعذر تحديث حالة الحظر.');
    } finally {
      setQuickBusy(null);
    }
  };

  const handleQuickClearSong = async () => {
    setQuickBusy('song');
    handleFeedback(null, null);
    try {
      await clearAdminUserThemeSong(user.id);
      await onRefresh();
      void detailState.reload();
      handleFeedback('تمت إزالة أغنية البروفايل بنجاح.', null);
    } catch (err) {
      handleFeedback(null, err instanceof Error ? err.message : 'تعذر إزالة أغنية البروفايل.');
    } finally {
      setQuickBusy(null);
    }
  };

  const handleSetArchiveAvatar = async (item: UniversalVaultRecord) => {
    const publicAvatarUrl =
      (typeof item.payload?.publicAvatarUrl === 'string' && item.payload.publicAvatarUrl) ||
      item.fileUrl;
    if (!publicAvatarUrl) return;
    handleFeedback(null, null);
    try {
      await setAdminUserAvatar({
        targetUserId: user.id,
        avatar_url: publicAvatarUrl,
        avatar_archive_path: item.filePath ?? null,
        clear_avatar: false,
      });
      await onRefresh();
      handleFeedback('تم تعيين الصورة المؤرشفة كصورة بروفايل للمستخدم.', null);
    } catch (err) {
      handleFeedback(null, err instanceof Error ? err.message : 'تعذر تعيين صورة البروفايل.');
    }
  };

  const drawerNode = (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`فاحص حساب المستخدم 360: ${user.display_name || user.email}`}
      onClick={requestClose}
      className="fixed inset-0 z-[9100] flex justify-end bg-black/75 backdrop-blur-md"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="nl-studio-glass-panel flex h-full w-full max-w-4xl flex-col border-r border-white/15 overflow-hidden"
      >
        <UserInspectorHeader
          user={user}
          detail={detailState.data}
          detailLoading={detailState.loading}
          activeTab={activeTab}
          isProtectedAdmin={isProtectedAdmin}
          quickBusy={quickBusy}
          onSelectTab={setActiveTab}
          onQuickBanToggle={() => void handleQuickBanToggle()}
          onQuickClearSong={() => void handleQuickClearSong()}
          onReload={() => {
            void onRefresh();
            void detailState.reload();
          }}
          onRequestClose={requestClose}
        />

        {confirmDiscard && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/40 bg-amber-500/15 px-5 py-2.5 text-xs text-amber-100">
            <span className="font-bold">توجد تعديلات غير محفوظة. هل تريد تجاهلها وإغلاق الفاحص؟</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  setIdentityDirty(false);
                  setSecurityDirty(false);
                  onClose();
                }}
                className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                تجاهل وإغلاق
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="rounded-lg bg-white/10 px-3 py-1 text-[11px] font-bold text-white hover:bg-white/20 cursor-pointer"
              >
                متابعة التعديل
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-4 [scrollbar-width:thin]">
          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200 m-0">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-100 m-0">
              {notice}
            </p>
          )}

          {activeTab === 'overview' && (
            <UserInspectorOverviewTab
              user={user}
              detail={detailState.data}
              detailLoading={detailState.loading}
            />
          )}

          {activeTab === 'identity' && (
            <UserInspectorIdentityTab
              user={user}
              adminEmail={adminEmail}
              onRefresh={onRefresh}
              onFeedback={handleFeedback}
              onDirtyChange={setIdentityDirty}
            />
          )}

          {activeTab === 'library' && (
            <UserInspectorLibraryTab
              user={user}
              detail={detailState.data}
              detailLoading={detailState.loading}
              detailError={detailState.error}
              onReloadDetail={detailState.reload}
              onDeleteSong={detailState.deleteSong}
              onDeleteMovie={detailState.deleteMovie}
              onFeedback={handleFeedback}
            />
          )}

          {activeTab === 'archive' && (
            <UserArchiveContent
              userKey={user.id}
              adminEmail={adminEmail}
              onSetAsProfileAvatar={handleSetArchiveAvatar}
              headerActions={
                <button
                  type="button"
                  onClick={() => {
                    const targetId = user.id;
                    onClose();
                    onOpenFullArchive(targetId);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-purple-400/40 bg-purple-500/20 px-2.5 py-1.5 text-[11px] font-bold text-purple-100 hover:bg-purple-500/35 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>فتح في الأرشيف الكامل</span>
                </button>
              }
            />
          )}

          {activeTab === 'security' && (
            <UserInspectorSecurityTab
              user={user}
              currentAdminUserId={currentAdminUserId}
              onRefresh={onRefresh}
              onUserDeleted={onClose}
              onFeedback={handleFeedback}
              onDirtyChange={setSecurityDirty}
            />
          )}
        </div>
      </aside>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(drawerNode, document.body);
  }
  return drawerNode;
};
