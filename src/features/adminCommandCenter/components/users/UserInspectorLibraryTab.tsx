/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Library & Activity Tab inside the 360-Degree User Inspector Drawer.
 * Displays song favorites (resolved via useMusicStore), TMDB movie/series items
 * with w92 posters, per-item admin deletion, and a lazy-loaded per-user audit/error
 * timeline from `nl_live_error_logs`.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Film, Loader2, Music2, RefreshCw, Trash2 } from 'lucide-react';
import type { AdminUserDetail } from '../../../admin/useAdminUser';
import { useMusicStore } from '../../../music/store/musicStore';
import { fetchLiveErrorLogs } from '../../services/adminCommandService';
import type { FullAdminUser, LiveErrorLog } from '../../types/adminCommandCenter.types';

const TMDB_POSTER_BASE = 'https://image.tmdb.org/t/p/w92';

export interface UserInspectorLibraryTabProps {
  user: FullAdminUser;
  detail: AdminUserDetail | null;
  detailLoading: boolean;
  detailError: string | null;
  onReloadDetail: () => void | Promise<void>;
  onDeleteSong: (songId: string) => Promise<void>;
  onDeleteMovie: (key: { tmdb_id: number; media_type: string; status: string }) => Promise<void>;
  onFeedback: (notice: string | null, error: string | null) => void;
}

const UserAuditTimelineSection: React.FC<{ user: FullAdminUser }> = ({ user }) => {
  const [timelineLogs, setTimelineLogs] = useState<LiveErrorLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLogsLoading(true);
    void fetchLiveErrorLogs(150)
      .then((rows) => {
        if (!active) return;
        const emailLower = user.email.toLowerCase();
        setTimelineLogs(
          rows.filter(
            (row) =>
              row.target_id === user.id ||
              (row.actor_email ? row.actor_email.toLowerCase() === emailLower : false),
          ),
        );
      })
      .catch(() => {
        if (active) setTimelineLogs([]);
      })
      .finally(() => {
        if (active) setLogsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.email, user.id]);

  return (
    <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-300" />
          <h4 className="text-xs font-extrabold text-white m-0">
            سجل النشاط والتدقيق المرتبط بالحساب ({timelineLogs.length})
          </h4>
        </div>
        {logsLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />}
      </div>

      {timelineLogs.length === 0 ? (
        <p className="text-[11px] text-zinc-400 m-0">
          لا توجد أحداث تدقيق أو أخطاء مسجلة مرتبطة بهذا المستخدم حالياً.
        </p>
      ) : (
        <ul className="space-y-1.5 max-h-56 overflow-y-auto [scrollbar-width:thin] m-0 p-0 list-none">
          {timelineLogs.map((log) => (
            <li
              key={log.id}
              className="rounded-xl border border-white/8 bg-black/30 px-3 py-2 text-[11px] space-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">
                  {log.source} · {log.action}
                </span>
                <span className="font-mono text-[10px] text-zinc-500">
                  {new Date(log.created_at).toLocaleString('ar-MA')}
                </span>
              </div>
              <p className="text-zinc-300 m-0 break-words">{log.message}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export const UserInspectorLibraryTab: React.FC<UserInspectorLibraryTabProps> = ({
  user,
  detail,
  detailLoading,
  detailError,
  onReloadDetail,
  onDeleteSong,
  onDeleteMovie,
  onFeedback,
}) => {
  const allTracks = useMusicStore((s) => s.tracks);
  const hydrateTracks = useMusicStore((s) => s.hydrateTracks);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    void hydrateTracks();
  }, [hydrateTracks]);

  const songNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const track of allTracks) {
      map.set(track.id, `${track.title} — ${track.artist}`);
    }
    return map;
  }, [allTracks]);

  const handleDeleteSong = async (songId: string) => {
    setBusyKey(`song:${songId}`);
    onFeedback(null, null);
    try {
      await onDeleteSong(songId);
      onFeedback('تمت إزالة الأغنية من مفضلة المستخدم.', null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر حذف الأغنية.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteMovie = async (item: {
    tmdb_id: number;
    media_type: string;
    status: string;
  }) => {
    const key = `movie:${item.tmdb_id}:${item.media_type}:${item.status}`;
    setBusyKey(key);
    onFeedback(null, null);
    try {
      await onDeleteMovie(item);
      onFeedback('تمت إزالة العمل من مكتبة المستخدم.', null);
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر حذف العنصر من المكتبة.');
    } finally {
      setBusyKey(null);
    }
  };

  const songs = detail?.song_favorites ?? [];
  const movies = detail?.movie_items ?? [];

  return (
    <div className="space-y-4">
      {detailError && (
        <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
          <span>{detailError}</span>
          <button
            type="button"
            onClick={() => void onReloadDetail()}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-300/35 px-2 py-1 text-[11px] font-bold hover:bg-rose-500/20 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Music2 className="h-4 w-4 text-sky-300" />
            <h4 className="text-xs font-extrabold text-white m-0">
              الأغاني المفضلة ({songs.length})
            </h4>
          </div>
          {detailLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />}
        </div>

        {songs.length === 0 ? (
          <p className="text-[11px] text-zinc-400 m-0">لا توجد أغاني مفضلة مسجلة لهذا المستخدم.</p>
        ) : (
          <ul className="space-y-1.5 max-h-56 overflow-y-auto [scrollbar-width:thin] m-0 p-0 list-none">
            {songs.map((song) => {
              const rowKey = `song:${song.song_id}`;
              const label = songNames.get(song.song_id) ?? song.song_id;
              return (
                <li
                  key={`${song.song_id}-${song.added_at}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/30 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">{label}</div>
                    <div className="text-[10px] text-zinc-500 font-mono">
                      {new Date(song.added_at).toLocaleDateString('ar-MA')}
                      {song.is_featured ? ' · مميزة' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === rowKey}
                    onClick={() => void handleDeleteSong(song.song_id)}
                    aria-label={`حذف الأغنية ${label}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer"
                  >
                    {busyKey === rowKey ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="nl-studio-glass-surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-purple-300" />
          <h4 className="text-xs font-extrabold text-white m-0">
            مكتبة الأفلام والمسلسلات ({movies.length})
          </h4>
        </div>

        {movies.length === 0 ? (
          <p className="text-[11px] text-zinc-400 m-0">لا توجد عناصر أفلام أو مسلسلات في مكتبة المستخدم.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto [scrollbar-width:thin]">
            {movies.map((m) => {
              const rowKey = `movie:${m.tmdb_id}:${m.media_type}:${m.status}`;
              const posterSrc = m.poster_path
                ? m.poster_path.startsWith('http')
                  ? m.poster_path
                  : `${TMDB_POSTER_BASE}${m.poster_path}`
                : null;
              return (
                <div
                  key={rowKey}
                  className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-black/30 p-2"
                >
                  <div className="h-12 w-9 shrink-0 overflow-hidden rounded-lg bg-white/5">
                    {posterSrc ? (
                      <img src={posterSrc} alt={m.title} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-zinc-500">
                        <Film className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white">{m.title}</div>
                    <div className="text-[10px] text-zinc-400 font-mono">
                      {m.media_type} · {m.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyKey === rowKey}
                    onClick={() => void handleDeleteMovie(m)}
                    aria-label={`حذف ${m.title}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer"
                  >
                    {busyKey === rowKey ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <UserAuditTimelineSection user={user} />
    </div>
  );
};
