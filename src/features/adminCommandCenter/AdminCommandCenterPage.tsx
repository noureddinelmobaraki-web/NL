/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Full-Screen `/admin` NL Command Center Orchestrator.
 * Strict Stealth Zero-Leakage: returns `null` and immediately invokes `onClose`
 * for any non-admin user or unauthenticated guest.
 */

import React, { useEffect } from 'react';
import { useBackToClose } from '../../hooks/useBackToClose';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { useAdminCommandCenter } from './hooks/useAdminCommandCenter';
import { AdminSidebarNav } from './components/AdminSidebarNav';
import { AdminCommandHeader } from './components/AdminCommandHeader';
import { AdminQuickJumpPalette } from './components/AdminQuickJumpPalette';
import { AdminOverviewTab } from './components/tabs/AdminOverviewTab';
import { AdminUsersControlTab } from './components/tabs/AdminUsersControlTab';
import { AdminHfArchiveTab } from './components/tabs/AdminHfArchiveTab';
import { AdminAiStudiosTab } from './components/tabs/AdminAiStudiosTab';
import { AdminPageBackgroundsTab } from './components/tabs/AdminPageBackgroundsTab';
import { AdminBroadcastTab } from './components/tabs/AdminBroadcastTab';
import { AdminSiteControlTab } from './components/tabs/AdminSiteControlTab';
import { AdminModerationTab } from './components/tabs/AdminModerationTab';
import { AdminRoomReportsTab } from './components/tabs/AdminRoomReportsTab';
import { AdminErrorAuditLogTab } from './components/tabs/AdminErrorAuditLogTab';

const AdminMusicBattleTab = React.lazy(() =>
  import('../musicBattle/admin/AdminMusicBattleTab').then((m) => ({
    default: m.AdminMusicBattleTab,
  })),
);

export interface AdminCommandCenterPageProps {
  onClose?: () => void;
}

export const AdminCommandCenterPage: React.FC<AdminCommandCenterPageProps> = ({
  onClose,
}) => {
  const cc = useAdminCommandCenter();

  useEffect(() => {
    if (!cc.adminAuthorized) {
      onClose?.();
    }
  }, [cc.adminAuthorized, onClose]);

  useBackToClose(cc.adminAuthorized && !cc.commandPaletteOpen, () => onClose?.(), {
    priority: 10,
    layerId: 'nl-admin-command-center',
  });

  useEffect(() => {
    if (!cc.adminAuthorized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        e.stopPropagation();
        cc.setCommandPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape' && !cc.commandPaletteOpen) {
        if (document.querySelector('[role="dialog"]')) return;
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [cc.adminAuthorized, cc.commandPaletteOpen, cc.setCommandPaletteOpen, onClose]);

  // Strict Stealth Zero-Leakage: render ZERO DOM for non-admins
  if (!cc.adminAuthorized || !cc.adminEmail) {
    return null;
  }

  const isRefreshing =
    cc.usersLoading || cc.announcementsLoading || cc.siteControlLoading || cc.logsLoading;

  return (
    <StudioGlassShell studioTone="admin" layoutMode="scroll" dir="rtl">
      <div
        data-nl-admin-root="true"
        data-nl-agent-ignore="true"
        className="mx-auto max-w-[1600px] p-3 sm:p-5 lg:p-6 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))] min-h-dvh"
      >
        <div className="flex flex-col lg:flex-row items-stretch lg:items-start gap-4 lg:gap-5">
          <AdminSidebarNav
            activeSection={cc.activeSection}
            onSelectSection={cc.setActiveSection}
            collapsed={cc.sidebarCollapsed}
            onToggleCollapse={() => cc.setSidebarCollapsed((v) => !v)}
            badgeCounts={cc.badgeCounts}
            onExit={() => onClose?.()}
          />

          <div className="min-w-0 flex-1 pb-12">
            <AdminCommandHeader
              activeSection={cc.activeSection}
              badgeCounts={cc.badgeCounts}
              refreshing={isRefreshing}
              onSelectSection={cc.setActiveSection}
              onOpenQuickJump={() => cc.setCommandPaletteOpen(true)}
              onRefreshAll={() => void cc.refreshAll()}
              onExit={() => onClose?.()}
            />

            <main className="min-w-0">
              {cc.activeSection === 'overview' && (
                <AdminOverviewTab
                  siteControl={cc.siteControl}
                  logs={cc.logs}
                  badgeCounts={cc.badgeCounts}
                  onNavigateSection={cc.setActiveSection}
                />
              )}

              {cc.activeSection === 'users' && (
                <AdminUsersControlTab
                  users={cc.users}
                  loading={cc.usersLoading}
                  error={cc.usersError}
                  onRefresh={() => cc.refreshUsers()}
                  onOpenUserArchive={cc.openUserInHfArchive}
                />
              )}

              {cc.activeSection === 'archive' && (
                <AdminHfArchiveTab
                  adminEmail={cc.adminEmail}
                  initialTargetUserKey={cc.archiveTargetUserKey}
                  onConsumeTargetUserKey={() => cc.setArchiveTargetUserKey(null)}
                />
              )}

              {cc.activeSection === 'aiStudios' && (
                <AdminAiStudiosTab
                  siteControl={cc.siteControl}
                  savingSiteControl={cc.siteControlSaving}
                  onSaveSiteControl={cc.saveSiteControl}
                />
              )}

              {cc.activeSection === 'pageBackgrounds' && (
                <AdminPageBackgroundsTab adminEmail={cc.adminEmail} />
              )}

              {cc.activeSection === 'broadcast' && (
                <AdminBroadcastTab
                  announcements={cc.announcements}
                  users={cc.users}
                  loading={cc.announcementsLoading}
                  error={cc.announcementsError}
                  onRefresh={() => void cc.refreshAnnouncements()}
                  onSave={cc.saveAnnouncement}
                  onToggleActive={cc.toggleAnnouncement}
                  onDelete={cc.deleteAnnouncement}
                />
              )}

              {cc.activeSection === 'siteControl' && (
                <AdminSiteControlTab
                  siteControl={cc.siteControl}
                  saving={cc.siteControlSaving}
                  error={cc.siteControlError}
                  onSave={cc.saveSiteControl}
                />
              )}

              {cc.activeSection === 'moderation' && <AdminModerationTab />}

              {cc.activeSection === 'roomReports' && (
                <AdminRoomReportsTab onOpenCountChange={cc.setOpenRoomReportsCount} />
              )}

              {cc.activeSection === 'musicBattle' && (
                <React.Suspense
                  fallback={
                    <div className="p-6 text-sm text-white/60">جاري تحميل لوحة البطولات...</div>
                  }
                >
                  <AdminMusicBattleTab />
                </React.Suspense>
              )}

              {cc.activeSection === 'logs' && (
                <AdminErrorAuditLogTab
                  logs={cc.logs}
                  loading={cc.logsLoading}
                  error={cc.logsError}
                  onRefresh={() => void cc.refreshLogs()}
                  onClear={cc.clearLogs}
                />
              )}
            </main>
          </div>
        </div>
      </div>

      <AdminQuickJumpPalette
        open={cc.commandPaletteOpen}
        adminAuthorized={cc.adminAuthorized}
        onClose={() => cc.setCommandPaletteOpen(false)}
        onSelectSection={cc.setActiveSection}
        onRefreshAll={() => void cc.refreshAll()}
        onToggleSidebar={() => cc.setSidebarCollapsed((v) => !v)}
        onExit={() => onClose?.()}
      />
    </StudioGlassShell>
  );
};

export default AdminCommandCenterPage;
