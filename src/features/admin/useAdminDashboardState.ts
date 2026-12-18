/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../config/supabase';
import { useAdminStats } from './useAdminStats';
import { useMusicStore } from '../music/store/musicStore';

export type AdminTab =
  | 'overview'
  | 'users'
  | 'activity'
  | 'top'
  | 'suggestions'
  | 'listening'
  | 'moderation'
  | 'archive';

export interface SuggestionRow {
  id: string;
  text: string;
  status: string;
  email: string | null;
  display_name: string | null;
  created_at: string;
}

export interface ModerationReviewRow {
  id: string;
  user_id: string;
  display_name: string | null;
  email: string | null;
  hub: string;
  item_id: string;
  media_type: string | null;
  rating: number;
  body: string | null;
  contains_spoiler: boolean;
  created_at: string;
}

export interface ModerationListRow {
  id: string;
  user_id: string;
  display_name: string | null;
  email: string | null;
  title: string;
  slug: string;
  is_ranked: boolean;
  is_public: boolean;
  items_count: number;
  created_at: string;
}

export interface ModerationServerVoteRow {
  server_id: string;
  hub: string | null;
  upvotes: number;
  downvotes: number;
  total_votes: number;
  approval_pct: number;
}

export interface ModerationFeed {
  reviews: ModerationReviewRow[];
  lists: ModerationListRow[];
  server_votes: ModerationServerVoteRow[];
}

const EMPTY_MODERATION_FEED: ModerationFeed = {
  reviews: [],
  lists: [],
  server_votes: [],
};

export function useAdminDashboardState() {
  const { stats, topSongs = [], topMovies = [], users = [], activity = [], loading, error, refresh } = useAdminStats();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [suggestions, setSuggestions] = useState<SuggestionRow[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  const [listeningOverview, setListeningOverview] = useState<any[]>([]);
  const [listeningLoading, setListeningLoading] = useState(false);

  const [moderationFeed, setModerationFeed] = useState<ModerationFeed>(EMPTY_MODERATION_FEED);
  const [moderationLoading, setModerationLoading] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [moderationBusyKey, setModerationBusyKey] = useState<string | null>(null);

  const fetchListeningStats = async () => {
    setListeningLoading(true);
    const { data, error } = await supabase.rpc('admin_listening_overview');
    if (error) {
      console.error('admin_listening_overview failed:', error.message);
    } else if (data) {
      setListeningOverview(data as any[]);
    }
    setListeningLoading(false);
  };

  const fetchSuggestions = async () => {
    setSuggestionsLoading(true);
    const { data, error } = await supabase.rpc('admin_list_song_suggestions');
    if (error) console.error('admin_list_song_suggestions failed:', error.message);
    if (!error && data) setSuggestions(data as SuggestionRow[]);
    setSuggestionsLoading(false);
  };

  const fetchModerationFeed = async () => {
    setModerationLoading(true);
    setModerationError(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc('admin_get_moderation_feed', {
        p_limit: 30,
      });
      if (!rpcErr && data && typeof data === 'object') {
        const raw = data as Record<string, unknown>;
        const reviewsRaw = Array.isArray(raw.reviews) ? raw.reviews : [];
        const listsRaw = Array.isArray(raw.lists) ? raw.lists : [];
        const votesRaw = Array.isArray(raw.server_votes) ? raw.server_votes : [];
        setModerationFeed({
          reviews: reviewsRaw.map((r: any) => ({
            id: String(r.id ?? ''),
            user_id: String(r.user_id ?? ''),
            display_name: r.display_name ?? null,
            email: r.email ?? null,
            hub: String(r.hub ?? 'movies'),
            item_id: String(r.item_id ?? ''),
            media_type: r.media_type ?? null,
            rating: Number(r.rating ?? 0),
            body: r.body ?? null,
            contains_spoiler: Boolean(r.contains_spoiler),
            created_at: String(r.created_at ?? new Date().toISOString()),
          })),
          lists: listsRaw.map((l: any) => ({
            id: String(l.id ?? ''),
            user_id: String(l.user_id ?? ''),
            display_name: l.display_name ?? null,
            email: l.email ?? null,
            title: String(l.title ?? 'Untitled List'),
            slug: String(l.slug ?? l.id ?? ''),
            is_ranked: Boolean(l.is_ranked),
            is_public: l.is_public !== false,
            items_count: Number(l.items_count ?? 0),
            created_at: String(l.created_at ?? new Date().toISOString()),
          })),
          server_votes: votesRaw.map((v: any) => {
            const up = Math.max(0, Number(v.upvotes ?? 0));
            const down = Math.max(0, Number(v.downvotes ?? 0));
            const total = Math.max(0, Number(v.total_votes ?? up + down));
            const pct = total > 0 ? Math.round((up / total) * 100) : 0;
            return {
              server_id: String(v.server_id ?? 'unknown'),
              hub: v.hub ?? null,
              upvotes: up,
              downvotes: down,
              total_votes: total,
              approval_pct: Number.isFinite(Number(v.approval_pct))
                ? Math.round(Number(v.approval_pct))
                : pct,
            };
          }),
        });
        return;
      }

      // Safe fallback when RPC is not yet deployed on an environment
      const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const [revRes, listRes, voteRes] = await Promise.all([
        supabase
          .from('media_reviews')
          .select('id,user_id,hub,item_id,media_type,rating,body,contains_spoiler,created_at')
          .order('created_at', { ascending: false })
          .limit(30),
        supabase
          .from('user_lists')
          .select('id,user_id,title,slug,is_ranked,is_public,created_at')
          .order('created_at', { ascending: false })
          .limit(30),
        supabase
          .from('server_votes')
          .select('server_id,hub,vote,created_at')
          .gte('created_at', sinceIso)
          .limit(500),
      ]);

      const voteBuckets = new Map<string, { server_id: string; hub: string | null; up: number; down: number }>();
      for (const row of (voteRes.data ?? []) as any[]) {
        const sid = String(row.server_id ?? 'unknown');
        const h = row.hub ? String(row.hub) : null;
        const key = `${sid}::${h ?? ''}`;
        const cur = voteBuckets.get(key) ?? { server_id: sid, hub: h, up: 0, down: 0 };
        if (Number(row.vote) >= 1) cur.up += 1;
        else cur.down += 1;
        voteBuckets.set(key, cur);
      }

      setModerationFeed({
        reviews: ((revRes.data ?? []) as any[]).map((r) => ({
          id: String(r.id),
          user_id: String(r.user_id),
          display_name: null,
          email: null,
          hub: String(r.hub ?? 'movies'),
          item_id: String(r.item_id ?? ''),
          media_type: r.media_type ?? null,
          rating: Number(r.rating ?? 0),
          body: r.body ?? null,
          contains_spoiler: Boolean(r.contains_spoiler),
          created_at: String(r.created_at ?? new Date().toISOString()),
        })),
        lists: ((listRes.data ?? []) as any[]).map((l) => ({
          id: String(l.id),
          user_id: String(l.user_id),
          display_name: null,
          email: null,
          title: String(l.title ?? 'Untitled List'),
          slug: String(l.slug ?? l.id),
          is_ranked: Boolean(l.is_ranked),
          is_public: l.is_public !== false,
          items_count: 0,
          created_at: String(l.created_at ?? new Date().toISOString()),
        })),
        server_votes: Array.from(voteBuckets.values())
          .map((v) => {
            const total = v.up + v.down;
            return {
              server_id: v.server_id,
              hub: v.hub,
              upvotes: v.up,
              downvotes: v.down,
              total_votes: total,
              approval_pct: total > 0 ? Math.round((v.up / total) * 100) : 0,
            };
          })
          .sort((a, b) => b.total_votes - a.total_votes),
      });
      if (rpcErr) setModerationError(null);
    } catch (err) {
      setModerationError(err instanceof Error ? err.message : 'Failed to load moderation feed.');
    } finally {
      setModerationLoading(false);
    }
  };

  const adminDeleteModerationReview = async (reviewId: string) => {
    setModerationBusyKey(`rev:${reviewId}`);
    setModerationError(null);
    try {
      const { error: delErr } = await supabase.from('media_reviews').delete().eq('id', reviewId);
      if (delErr) throw new Error(delErr.message);
      setModerationFeed((prev) => ({
        ...prev,
        reviews: prev.reviews.filter((r) => r.id !== reviewId),
      }));
    } catch (err) {
      setModerationError(err instanceof Error ? err.message : 'Failed to delete review.');
    } finally {
      setModerationBusyKey(null);
    }
  };

  const adminDeleteModerationList = async (listId: string) => {
    setModerationBusyKey(`list:${listId}`);
    setModerationError(null);
    try {
      const { error: delErr } = await supabase.from('user_lists').delete().eq('id', listId);
      if (delErr) throw new Error(delErr.message);
      setModerationFeed((prev) => ({
        ...prev,
        lists: prev.lists.filter((l) => l.id !== listId),
      }));
    } catch (err) {
      setModerationError(err instanceof Error ? err.message : 'Failed to delete list.');
    } finally {
      setModerationBusyKey(null);
    }
  };

  const adminResetServerVotes = async (serverId: string, hub?: string | null) => {
    setModerationBusyKey(`vote:${serverId}:${hub ?? ''}`);
    setModerationError(null);
    try {
      let query = supabase.from('server_votes').delete().eq('server_id', serverId);
      if (hub) query = query.eq('hub', hub);
      const { error: delErr } = await query;
      if (delErr) throw new Error(delErr.message);
      setModerationFeed((prev) => ({
        ...prev,
        server_votes: prev.server_votes.filter(
          (v) => !(v.server_id === serverId && (hub ? v.hub === hub : true)),
        ),
      }));
    } catch (err) {
      setModerationError(err instanceof Error ? err.message : 'Failed to reset server votes.');
    } finally {
      setModerationBusyKey(null);
    }
  };

  const deleteSuggestion = async (id: string) => {
    if (!window.confirm('Delete this suggestion?')) return;
    const { error } = await supabase.rpc('admin_delete_suggestion', { p_id: id });
    if (error) {
      console.error('admin_delete_suggestion failed:', error.message);
      return;
    }
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
  };

  useEffect(() => {
    if (tab === 'suggestions') {
      void fetchSuggestions();
    }
    if (tab === 'listening') {
      void fetchListeningStats();
    }
    if (tab === 'moderation') {
      void fetchModerationFeed();
    }
  }, [tab]);

  const allTracks = useMusicStore((s) => s.tracks);
  const hydrateTracks = useMusicStore((s) => s.hydrateTracks);

  useEffect(() => {
    void hydrateTracks();
  }, [hydrateTracks]);

  const songNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of allTracks) m.set(t.id, `${t.title} — ${t.artist}`);
    return m;
  }, [allTracks]);

  const ov = {
    total_users: stats?.total_users ?? users.length,
    total_song_favorites: stats?.total_song_favorites ?? users.reduce((s, u) => s + (u.song_favorites ?? 0), 0),
    total_movie_favorites: stats?.total_movie_favorites ?? users.reduce((s, u) => s + (u.movie_favorites ?? 0), 0),
    total_watched: stats?.total_watched ?? users.reduce((s, u) => s + (u.watched ?? 0), 0),
    total_watchlist: stats?.total_watchlist ?? users.reduce((s, u) => s + (u.watchlist ?? 0), 0),
    total_playlists: stats?.total_playlists ?? users.reduce((s, u) => s + (u.playlists ?? 0), 0),
  };

  return {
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
  };
}
