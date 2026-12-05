/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Community Moderation Tab:
 * Reviews, Custom User Lists, 30-Day Server Health Votes Reset, and Song Suggestions.
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  List as ListIcon,
  Loader2,
  MessageSquare,
  Music,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { supabase } from '../../../../config/supabase';
import type {
  ModerationFeed,
  SuggestionRow,
} from '../../../admin/useAdminDashboardState';

const EMPTY_FEED: ModerationFeed = {
  reviews: [],
  lists: [],
  server_votes: [],
};

export const AdminModerationTab: React.FC = () => {
  const [feed, setFeed] = useState<ModerationFeed>(EMPTY_FEED);
  const [suggestions, setSuggestions] = useState<SuggestionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [modRes, sugRes] = await Promise.all([
        supabase.rpc('admin_get_moderation_feed', { p_limit: 40 }),
        supabase.rpc('admin_list_song_suggestions'),
      ]);

      if (!modRes.error && modRes.data && typeof modRes.data === 'object') {
        const raw = modRes.data as Record<string, unknown>;
        const reviewsRaw = Array.isArray(raw.reviews) ? raw.reviews : [];
        const listsRaw = Array.isArray(raw.lists) ? raw.lists : [];
        const votesRaw = Array.isArray(raw.server_votes) ? raw.server_votes : [];
        setFeed({
          reviews: reviewsRaw.map((r: Record<string, unknown>) => ({
            id: String(r.id ?? ''),
            user_id: String(r.user_id ?? ''),
            display_name: typeof r.display_name === 'string' ? r.display_name : null,
            email: typeof r.email === 'string' ? r.email : null,
            hub: String(r.hub ?? 'movies'),
            item_id: String(r.item_id ?? ''),
            media_type: typeof r.media_type === 'string' ? r.media_type : null,
            rating: Number(r.rating ?? 0),
            body: typeof r.body === 'string' ? r.body : null,
            contains_spoiler: Boolean(r.contains_spoiler),
            created_at: String(r.created_at ?? new Date().toISOString()),
          })),
          lists: listsRaw.map((l: Record<string, unknown>) => ({
            id: String(l.id ?? ''),
            user_id: String(l.user_id ?? ''),
            display_name: typeof l.display_name === 'string' ? l.display_name : null,
            email: typeof l.email === 'string' ? l.email : null,
            title: String(l.title ?? 'قائمة بدون عنوان'),
            slug: String(l.slug ?? l.id ?? ''),
            is_ranked: Boolean(l.is_ranked),
            is_public: l.is_public !== false,
            items_count: Number(l.items_count ?? 0),
            created_at: String(l.created_at ?? new Date().toISOString()),
          })),
          server_votes: votesRaw.map((v: Record<string, unknown>) => {
            const up = Math.max(0, Number(v.upvotes ?? 0));
            const down = Math.max(0, Number(v.downvotes ?? 0));
            const total = Math.max(0, Number(v.total_votes ?? up + down));
            return {
              server_id: String(v.server_id ?? 'unknown'),
              hub: typeof v.hub === 'string' ? v.hub : null,
              upvotes: up,
              downvotes: down,
              total_votes: total,
              approval_pct: total > 0 ? Math.round((up / total) * 100) : 0,
            };
          }),
        });
      }

      if (!sugRes.error && Array.isArray(sugRes.data)) {
        setSuggestions(sugRes.data as SuggestionRow[]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات الرقابة.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const deleteReview = async (id: string) => {
    setBusyKey(`rev:${id}`);
    try {
      const { error: delErr } = await supabase.from('media_reviews').delete().eq('id', id);
      if (delErr) throw new Error(delErr.message);
      setFeed((prev) => ({
        ...prev,
        reviews: prev.reviews.filter((r) => r.id !== id),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف المراجعة.');
    } finally {
      setBusyKey(null);
    }
  };

  const deleteList = async (id: string) => {
    setBusyKey(`list:${id}`);
    try {
      const { error: delErr } = await supabase.from('user_lists').delete().eq('id', id);
      if (delErr) throw new Error(delErr.message);
      setFeed((prev) => ({
        ...prev,
        lists: prev.lists.filter((l) => l.id !== id),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف القائمة.');
    } finally {
      setBusyKey(null);
    }
  };

  const resetVotes = async (serverId: string, hub?: string | null) => {
    setBusyKey(`vote:${serverId}:${hub ?? ''}`);
    try {
      let query = supabase.from('server_votes').delete().eq('server_id', serverId);
      if (hub) query = query.eq('hub', hub);
      const { error: delErr } = await query;
      if (delErr) throw new Error(delErr.message);
      setFeed((prev) => ({
        ...prev,
        server_votes: prev.server_votes.filter(
          (v) => !(v.server_id === serverId && (hub ? v.hub === hub : true)),
        ),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تصفير تصويت الخادم.');
    } finally {
      setBusyKey(null);
    }
  };

  const deleteSuggestion = async (id: string) => {
    setBusyKey(`sug:${id}`);
    try {
      const { error: delErr } = await supabase.rpc('admin_delete_suggestion', { p_id: id });
      if (delErr) throw new Error(delErr.message);
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الاقتراح.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="nl-studio-glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-rose-300" />
          <div>
            <h2 className="text-base font-extrabold text-white m-0">
              الرقابة المجتمعية والمحتوى
            </h2>
            <p className="text-[11px] text-zinc-400 m-0">
              مراجعة وحذف التعليقات، قوائم المستخدمين، تصويت خوادم البث، واقتراحات الأغاني.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {error && (
        <p className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200 m-0">
          {error}
        </p>
      )}

      {loading && (
        <div className="nl-studio-glass-panel rounded-3xl py-12 flex items-center justify-center gap-2 text-xs text-zinc-300">
          <Loader2 className="h-5 w-5 animate-spin text-sky-300" />
          <span>جاري تحميل بيانات الرقابة...</span>
        </div>
      )}

      {!loading && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Reviews */}
          <section className="nl-studio-glass-panel rounded-3xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-white m-0 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-amber-300" />
              <span>أحدث المراجعات ({feed.reviews.length})</span>
            </h3>
            {feed.reviews.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center m-0">لا توجد مراجعات حديثة.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pl-1 [scrollbar-width:thin]">
                {feed.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="nl-studio-glass-surface rounded-2xl p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-white">
                          {rev.display_name || rev.email || rev.user_id.slice(0, 8)}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                          {rev.hub} #{rev.item_id}
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-bold text-amber-300">
                          <Star className="h-3 w-3 fill-amber-300" />
                          {rev.rating.toFixed(1)}
                        </span>
                      </div>
                      {rev.body && (
                        <p className="text-xs text-zinc-300 line-clamp-2 m-0">{rev.body}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `rev:${rev.id}`}
                      onClick={() => void deleteReview(rev.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Custom Lists */}
          <section className="nl-studio-glass-panel rounded-3xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-white m-0 flex items-center gap-2">
              <ListIcon className="h-4 w-4 text-emerald-300" />
              <span>قوائم المستخدمين ({feed.lists.length})</span>
            </h3>
            {feed.lists.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center m-0">لا توجد قوائم منشورة.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pl-1 [scrollbar-width:thin]">
                {feed.lists.map((list) => (
                  <div
                    key={list.id}
                    className="nl-studio-glass-surface rounded-2xl p-3 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-white truncate">{list.title}</div>
                      <p className="text-[11px] text-zinc-400 m-0">
                        {list.display_name || list.email || list.user_id.slice(0, 8)} ·{' '}
                        {list.items_count} عنصر
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `list:${list.id}`}
                      onClick={() => void deleteList(list.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Server Votes */}
          <section className="nl-studio-glass-panel rounded-3xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-white m-0 flex items-center gap-2">
              <Server className="h-4 w-4 text-sky-300" />
              <span>تصويت خوادم البث ({feed.server_votes.length})</span>
            </h3>
            {feed.server_votes.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center m-0">لا توجد تصويتات مسجلة.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pl-1 [scrollbar-width:thin]">
                {feed.server_votes.map((sv) => {
                  const k = `vote:${sv.server_id}:${sv.hub ?? ''}`;
                  return (
                    <div
                      key={k}
                      className="nl-studio-glass-surface rounded-2xl p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                        <span className="font-bold text-white">{sv.server_id}</span>
                        {sv.hub && (
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                            {sv.hub}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-mono">
                          <ThumbsUp className="h-3 w-3" /> {sv.upvotes}
                        </span>
                        <span className="inline-flex items-center gap-1 text-rose-300 font-mono">
                          <ThumbsDown className="h-3 w-3" /> {sv.downvotes}
                        </span>
                        <span className="text-[11px] text-zinc-400 font-mono">
                          {sv.approval_pct}%
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey === k}
                        onClick={() => void resetVotes(sv.server_id, sv.hub)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-100 hover:bg-amber-500/30 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>تصفير</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Song Suggestions */}
          <section className="nl-studio-glass-panel rounded-3xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold text-white m-0 flex items-center gap-2">
              <Music className="h-4 w-4 text-purple-300" />
              <span>اقتراحات الأغاني ({suggestions.length})</span>
            </h3>
            {suggestions.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center m-0">لا توجد اقتراحات حالياً.</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto pl-1 [scrollbar-width:thin]">
                {suggestions.map((s) => (
                  <div
                    key={s.id}
                    className="nl-studio-glass-surface rounded-2xl p-3 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[11px] text-zinc-400">
                        <span className="font-bold text-zinc-200">
                          {s.display_name || s.email || 'عضو'}
                        </span>
                        <span className="mx-1.5">·</span>
                        <span>{new Date(s.created_at).toLocaleDateString('ar-MA')}</span>
                      </div>
                      <p className="text-xs text-zinc-100 m-0 whitespace-pre-wrap">{s.text}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `sug:${s.id}`}
                      onClick={() => void deleteSuggestion(s.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
