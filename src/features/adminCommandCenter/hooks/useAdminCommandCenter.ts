/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Master state & lazy tab data orchestrator for the full-screen `/admin` Command Center.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAdmin } from '../../../config/admin';
import { isSupabaseConfigured, supabase } from '../../../config/supabase';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import {
  clearLiveErrorLogs,
  deleteAnnouncement,
  fetchAllAnnouncements,
  fetchLiveErrorLogs,
  fetchSiteControlSettings,
  listUsersFull,
  saveAnnouncement,
  saveSiteControlSettings,
  toggleAnnouncementActive,
} from '../services/adminCommandService';
import { computeAdminBadges } from '../utils/adminNavRegistry';
import { broadcastSiteControlSettings } from './useSiteControlRuntime';
import {
  DEFAULT_SITE_CONTROL_SETTINGS,
  type AdminBadgeCounts,
  type AdminSectionId,
  type FullAdminUser,
  type LiveErrorLog,
  type SiteAnnouncement,
  type SiteAnnouncementDraft,
  type SiteControlSettings,
} from '../types/adminCommandCenter.types';

export function useAdminCommandCenter() {
  const auth = useAuthSessionOptional();
  const userEmail = auth?.user?.email ?? null;
  const adminAuthorized = isAdmin(userEmail);

  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const [users, setUsers] = useState<FullAdminUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [usersLoaded, setUsersLoaded] = useState(false);

  const [announcements, setAnnouncements] = useState<SiteAnnouncement[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(false);
  const [announcementsError, setAnnouncementsError] = useState<string | null>(null);
  const [announcementsLoaded, setAnnouncementsLoaded] = useState(false);

  const [siteControl, setSiteControl] = useState<SiteControlSettings>(DEFAULT_SITE_CONTROL_SETTINGS);
  const [siteControlLoading, setSiteControlLoading] = useState(false);
  const [siteControlSaving, setSiteControlSaving] = useState(false);
  const [siteControlError, setSiteControlError] = useState<string | null>(null);
  const [siteControlLoaded, setSiteControlLoaded] = useState(false);

  const [logs, setLogs] = useState<LiveErrorLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [logsLoaded, setLogsLoaded] = useState(false);

  const [openRoomReportsCount, setOpenRoomReportsCount] = useState<number>(0);
  const [archiveTargetUserKey, setArchiveTargetUserKey] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!adminAuthorized) return;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const list = await listUsersFull();
      setUsers(list);
      setUsersLoaded(true);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'تعذر تحميل المستخدمين.');
    } finally {
      setUsersLoading(false);
    }
  }, [adminAuthorized]);

  const loadAnnouncements = useCallback(async () => {
    if (!adminAuthorized) return;
    setAnnouncementsLoading(true);
    setAnnouncementsError(null);
    try {
      const rows = await fetchAllAnnouncements();
      setAnnouncements(rows);
      setAnnouncementsLoaded(true);
    } catch (err) {
      setAnnouncementsError(err instanceof Error ? err.message : 'تعذر تحميل الإعلانات.');
    } finally {
      setAnnouncementsLoading(false);
    }
  }, [adminAuthorized]);

  const loadSiteControl = useCallback(async () => {
    if (!adminAuthorized) return;
    setSiteControlLoading(true);
    setSiteControlError(null);
    try {
      const remote = await fetchSiteControlSettings();
      setSiteControl(remote);
      broadcastSiteControlSettings(remote);
      setSiteControlLoaded(true);
    } catch (err) {
      setSiteControlError(err instanceof Error ? err.message : 'تعذر تحميل إعدادات الموقع.');
    } finally {
      setSiteControlLoading(false);
    }
  }, [adminAuthorized]);

  const loadLogs = useCallback(async () => {
    if (!adminAuthorized) return;
    setLogsLoading(true);
    setLogsError(null);
    try {
      const rows = await fetchLiveErrorLogs(140);
      setLogs(rows);
      setLogsLoaded(true);
    } catch (err) {
      setLogsError(err instanceof Error ? err.message : 'تعذر تحميل سجل الأخطاء والتدقيق.');
    } finally {
      setLogsLoading(false);
    }
  }, [adminAuthorized]);

  const refreshOpenRoomReportsCount = useCallback(async () => {
    if (!adminAuthorized || !isSupabaseConfigured) return;
    try {
      const { count } = await supabase
        .from('room_wall_reports')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'open');
      if (typeof count === 'number') setOpenRoomReportsCount(count);
    } catch {
      /* non-fatal badge poll */
    }
  }, [adminAuthorized]);

  useEffect(() => {
    if (!adminAuthorized) return;
    void refreshOpenRoomReportsCount();
  }, [adminAuthorized, refreshOpenRoomReportsCount]);

  useEffect(() => {
    if (!adminAuthorized) return;
    if ((activeSection === 'overview' || activeSection === 'users') && !usersLoaded) void loadUsers();
    if ((activeSection === 'overview' || activeSection === 'broadcast') && !announcementsLoaded) {
      void loadAnnouncements();
    }
    if (
      (activeSection === 'overview' ||
        activeSection === 'siteControl' ||
        activeSection === 'aiStudios') &&
      !siteControlLoaded
    ) {
      void loadSiteControl();
    }
    if ((activeSection === 'overview' || activeSection === 'logs') && !logsLoaded) void loadLogs();
  }, [
    activeSection,
    adminAuthorized,
    announcementsLoaded,
    loadAnnouncements,
    loadLogs,
    loadSiteControl,
    loadUsers,
    logsLoaded,
    siteControlLoaded,
    usersLoaded,
  ]);

  const refreshAll = useCallback(async () => {
    if (!adminAuthorized) return;
    await Promise.allSettled([
      loadUsers(),
      loadAnnouncements(),
      loadSiteControl(),
      loadLogs(),
      refreshOpenRoomReportsCount(),
    ]);
  }, [adminAuthorized, loadUsers, loadAnnouncements, loadSiteControl, loadLogs, refreshOpenRoomReportsCount]);

  const handleSaveSiteControl = useCallback(
    async (next: SiteControlSettings): Promise<boolean> => {
      if (!adminAuthorized) return false;
      setSiteControlSaving(true);
      setSiteControlError(null);
      try {
        const saved = await saveSiteControlSettings(next, userEmail);
        setSiteControl(saved);
        broadcastSiteControlSettings(saved);
        return true;
      } catch (err) {
        setSiteControlError(err instanceof Error ? err.message : 'فشل حفظ إعدادات الموقع.');
        return false;
      } finally {
        setSiteControlSaving(false);
      }
    },
    [adminAuthorized, userEmail],
  );

  const handleSaveAnnouncement = useCallback(
    async (draft: SiteAnnouncementDraft): Promise<boolean> => {
      if (!adminAuthorized) return false;
      setAnnouncementsError(null);
      try {
        const saved = await saveAnnouncement(draft);
        setAnnouncements((prev) =>
          prev.some((a) => a.id === saved.id)
            ? prev.map((a) => (a.id === saved.id ? saved : a))
            : [saved, ...prev],
        );
        return true;
      } catch (err) {
        setAnnouncementsError(err instanceof Error ? err.message : 'تعذر حفظ الإعلان.');
        return false;
      }
    },
    [adminAuthorized],
  );

  const handleToggleAnnouncement = useCallback(
    async (id: string, nextActive: boolean): Promise<void> => {
      if (!adminAuthorized) return;
      await toggleAnnouncementActive(id, nextActive);
      setAnnouncements((prev) => prev.map((a) => (a.id === id ? { ...a, is_active: nextActive } : a)));
    },
    [adminAuthorized],
  );

  const handleDeleteAnnouncement = useCallback(
    async (id: string): Promise<void> => {
      if (!adminAuthorized) return;
      await deleteAnnouncement(id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    },
    [adminAuthorized],
  );

  const handleClearLogs = useCallback(
    async (filterType?: LiveErrorLog['log_type'] | 'all'): Promise<void> => {
      if (!adminAuthorized) return;
      await clearLiveErrorLogs(filterType);
      setLogs((prev) =>
        filterType && filterType !== 'all' ? prev.filter((l) => l.log_type !== filterType) : [],
      );
    },
    [adminAuthorized],
  );

  const openUserInHfArchive = useCallback((userKey: string) => {
    setArchiveTargetUserKey(userKey);
    setActiveSection('archive');
  }, []);

  const badgeCounts: AdminBadgeCounts = useMemo(
    () =>
      computeAdminBadges({
        users,
        announcements,
        siteControl,
        logs,
        openRoomReports: openRoomReportsCount,
      }),
    [users, announcements, siteControl, logs, openRoomReportsCount],
  );

  return {
    adminAuthorized,
    adminEmail: userEmail,
    activeSection,
    setActiveSection,
    sidebarCollapsed,
    setSidebarCollapsed,
    commandPaletteOpen,
    setCommandPaletteOpen,
    badgeCounts,
    openRoomReportsCount,
    setOpenRoomReportsCount,
    refreshOpenRoomReportsCount,
    refreshAll,
    users,
    usersLoading,
    usersError,
    refreshUsers: loadUsers,
    announcements,
    announcementsLoading,
    announcementsError,
    refreshAnnouncements: loadAnnouncements,
    saveAnnouncement: handleSaveAnnouncement,
    toggleAnnouncement: handleToggleAnnouncement,
    deleteAnnouncement: handleDeleteAnnouncement,
    siteControl,
    siteControlLoading,
    siteControlSaving,
    siteControlError,
    refreshSiteControl: loadSiteControl,
    saveSiteControl: handleSaveSiteControl,
    logs,
    logsLoading,
    logsError,
    refreshLogs: loadLogs,
    clearLogs: handleClearLogs,
    archiveTargetUserKey,
    setArchiveTargetUserKey,
    openUserInHfArchive,
  };
}
