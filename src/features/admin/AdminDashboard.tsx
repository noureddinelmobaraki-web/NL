/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { X, Users, Heart, ListMusic, RefreshCw, Activity, LayoutGrid, ShieldAlert, Archive } from 'lucide-react';
import { useAuthSession } from '../../context/AuthContext';
import { isAdmin } from '../../config/admin';
import { UserDetailPanel } from './UserDetailPanel';
import { useAdminDashboardState } from './useAdminDashboardState';
import { AdminTabPanels, TabButton } from './AdminTabPanels';

export interface AdminDashboardProps {
  onClose: () => void;
}

export function AdminDashboard({ onClose }: AdminDashboardProps) {
  const { user } = useAuthSession();
  const {
    tab,
    setTab,
    selectedUserId,
    setSelectedUserId,
    topSongs,
    topMovies,
    users,
    activity,
    loading,
    error,
    refresh,
    suggestions,
    suggestionsLoading,
    deleteSuggestion,
    listeningOverview,
    listeningLoading,
    fetchListeningStats,
    moderationFeed,
    moderationLoading,
    moderationError,
    moderationBusyKey,
    fetchModerationFeed,
    adminDeleteModerationReview,
    adminDeleteModerationList,
    adminResetServerVotes,
    songNames,
    ov,
  } = useAdminDashboardState();

  if (!user || !isAdmin(user.email)) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin Dashboard"
      className="fixed inset-0 z-[10520] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
    >
      <div className={`relative w-full ${tab === 'archive' ? 'max-w-6xl' : 'max-w-4xl'} max-h-[92dvh] overflow-hidden flex flex-col rounded-2xl bg-zinc-900 border border-zinc-700 shadow-2xl transition-all`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800">
          <h2 className="text-lg font-bold text-white tracking-tight">Admin Dashboard</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refresh()}
              aria-label="Refresh data"
              className="flex items-center justify-center w-11 h-11 lg:w-8 lg:h-8 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 transition-colors cursor-pointer"
            >
              <RefreshCw size={14} strokeWidth={2} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin dashboard"
              className="flex items-center justify-center w-11 h-11 lg:w-8 lg:h-8 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 transition-colors cursor-pointer"
            >
              <X size={15} strokeWidth={2} />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1 px-4 py-2 border-b border-zinc-800 bg-zinc-900/60 overflow-x-auto">
          <TabButton active={tab === 'overview'} onClick={() => setTab('overview')} icon={<LayoutGrid size={14} />} label="Overview" />
          <TabButton active={tab === 'users'} onClick={() => setTab('users')} icon={<Users size={14} />} label={`Users${users.length ? ` (${users.length})` : ''}`} />
          <TabButton active={tab === 'activity'} onClick={() => setTab('activity')} icon={<Activity size={14} />} label="Activity" />
          <TabButton active={tab === 'top'} onClick={() => setTab('top')} icon={<Heart size={14} />} label="Top" />
          <TabButton active={tab === 'suggestions'} onClick={() => setTab('suggestions')} icon={<ListMusic size={14} />} label="Suggestions" />
          <TabButton active={tab === 'listening'} onClick={() => setTab('listening')} icon={<Activity size={14} />} label="Listening Stats" />
          <TabButton active={tab === 'moderation'} onClick={() => setTab('moderation')} icon={<ShieldAlert size={14} />} label="Community Moderation" />
          <TabButton active={tab === 'archive'} onClick={() => setTab('archive')} icon={<Archive size={14} />} label="الأرشيف الشامل" />
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {tab !== 'archive' && loading && <p className="text-zinc-500 text-sm text-center py-12">Loading...</p>}
          {tab !== 'archive' && error && <p className="text-red-400 text-sm text-center py-4">{error}</p>}
          {(tab === 'archive' || (!loading && !error)) && (
            <AdminTabPanels
              tab={tab}
              ov={ov}
              users={users}
              activity={activity}
              topSongs={topSongs}
              topMovies={topMovies}
              songNames={songNames}
              suggestions={suggestions}
              suggestionsLoading={suggestionsLoading}
              deleteSuggestion={deleteSuggestion}
              listeningOverview={listeningOverview}
              listeningLoading={listeningLoading}
              fetchListeningStats={fetchListeningStats}
              moderationFeed={moderationFeed}
              moderationLoading={moderationLoading}
              moderationError={moderationError}
              moderationBusyKey={moderationBusyKey}
              fetchModerationFeed={fetchModerationFeed}
              adminDeleteModerationReview={adminDeleteModerationReview}
              adminDeleteModerationList={adminDeleteModerationList}
              adminResetServerVotes={adminResetServerVotes}
              onSelectUser={setSelectedUserId}
            />
          )}
        </div>
      </div>
      {selectedUserId && (
        <UserDetailPanel
          userId={selectedUserId}
          onClose={() => setSelectedUserId(null)}
          onDeleted={() => setSelectedUserId(null)}
        />
      )}
    </div>
  );
}

export default AdminDashboard;