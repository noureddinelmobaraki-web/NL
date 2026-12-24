/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Room Wall Reports Tab for the `/admin` Command Center.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clapperboard,
  Flag,
  Headphones,
  Image as ImageIcon,
  Images,
  Loader2,
  Mic,
  Music,
  RefreshCw,
  StickyNote,
  Trash2,
  XCircle,
  Youtube,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../../../config/supabase';
import {
  adminDeleteRoomItem,
  mapRowToRoomItem,
} from '../../../room/services/roomService';
import type { RoomItem, RoomItemType } from '../../../room/types/roomTypes';

export type RoomReportStatus = 'open' | 'reviewed' | 'dismissed';
export type RoomReportFilter = 'open' | 'reviewed' | 'dismissed' | 'all';

export interface RoomWallReportRecord {
  id: string;
  itemId: string | null;
  reason: string;
  status: RoomReportStatus;
  reporterUserId: string | null;
  createdAt: string;
  item: RoomItem | null;
}

export interface AdminRoomReportsTabProps {
  onOpenCountChange?: (count: number) => void;
}

const REPORTS_PAGE_LIMIT = 150;

const ROOM_REPORTS_SELECT =
  'id, item_id, reason, status, reporter_user_id, created_at, item:room_wall_items(id, type, style, title, subtitle, badge, body, caption, artist, duration, aspect_ratio, is_hidden, media_urls, poster_url, poster_thumbhash, media_thumbhashes, youtube_id, youtube_meta, song_meta, signature, catalog_meta, hf_paths, author_user_id, created_at)';

const ROOM_REPORTS_FALLBACK_SELECT =
  'id, item_id, reason, status, reporter_user_id, created_at, item:room_wall_items(id, type, style, title, subtitle, badge, body, caption, artist, duration, aspect_ratio, is_hidden, media_urls, poster_url, youtube_id, youtube_meta, song_meta, signature, catalog_meta, hf_paths, author_user_id, created_at)';

const FILTER_PILLS: ReadonlyArray<{ id: RoomReportFilter; label: string }> = [
  { id: 'open', label: 'Open' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'dismissed', label: 'Dismissed' },
  { id: 'all', label: 'All' },
];

function getItemTypeMeta(type: RoomItemType): {
  label: string;
  Icon: React.ComponentType<{ className?: string; size?: number }>;
} {
  switch (type) {
    case 'note':
      return { label: 'Note', Icon: StickyNote };
    case 'photo':
      return { label: 'Photo', Icon: ImageIcon };
    case 'photos':
      return { label: 'Photos', Icon: Images };
    case 'card':
      return { label: 'Card', Icon: Award };
    case 'voice':
      return { label: 'Voice', Icon: Mic };
    case 'audio':
      return { label: 'Audio', Icon: Headphones };
    case 'song':
      return { label: 'Song', Icon: Music };
    case 'video':
      return { label: 'Video', Icon: Clapperboard };
    case 'youtube':
      return { label: 'YouTube', Icon: Youtube };
    case 'movie':
      return { label: 'Movie', Icon: Clapperboard };
    case 'series':
      return { label: 'Series', Icon: Clapperboard };
    case 'anime':
      return { label: 'Anime', Icon: Clapperboard };
    case 'manga':
      return { label: 'Manga', Icon: StickyNote };
    case 'art':
      return { label: 'Art', Icon: ImageIcon };
    default:
      return { label: 'Note', Icon: StickyNote };
  }
}

function normalizeReportStatus(raw: unknown): RoomReportStatus {
  if (raw === 'reviewed' || raw === 'dismissed') return raw;
  return 'open';
}

function parseReportRow(row: Record<string, unknown>): RoomWallReportRecord {
  const rawItem = row.item;
  const itemObj =
    rawItem && typeof rawItem === 'object' && !Array.isArray(rawItem)
      ? (rawItem as Record<string, unknown>)
      : Array.isArray(rawItem) && rawItem[0] && typeof rawItem[0] === 'object'
        ? (rawItem[0] as Record<string, unknown>)
        : null;

  return {
    id: String(row.id ?? ''),
    itemId: typeof row.item_id === 'string' ? row.item_id : null,
    reason: typeof row.reason === 'string' ? row.reason : '',
    status: normalizeReportStatus(row.status),
    reporterUserId:
      typeof row.reporter_user_id === 'string' ? row.reporter_user_id : null,
    createdAt:
      typeof row.created_at === 'string' && row.created_at
        ? row.created_at
        : new Date().toISOString(),
    item: itemObj && itemObj.id ? mapRowToRoomItem(itemObj) : null,
  };
}

function getPreviewThumbnail(item: RoomItem): string | null {
  if (item.type === 'photo' || item.type === 'photos' || item.type === 'card') {
    return item.mediaUrls[0] || item.posterUrl || null;
  }
  if (item.type === 'youtube') {
    const ytId = item.youtubeId || item.youtubeMeta?.videoId;
    return (
      item.youtubeMeta?.thumbnailUrl ||
      item.posterUrl ||
      (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null)
    );
  }
  if (item.type === 'video' || item.type === 'song') {
    return item.posterUrl || item.songMeta?.coverUrl || null;
  }
  return null;
}

export const AdminRoomReportsTab: React.FC<AdminRoomReportsTabProps> = ({
  onOpenCountChange,
}) => {
  const [reports, setReports] = useState<RoomWallReportRecord[]>([]);
  const [filter, setFilter] = useState<RoomReportFilter>('open');
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const nextOffsetRef = useRef<number>(0);

  const loadReports = useCallback(
    async (options?: { append?: boolean }) => {
      const append = Boolean(options?.append);
      if (!isSupabaseConfigured) {
        setReports([]);
        setHasMore(false);
        nextOffsetRef.current = 0;
        onOpenCountChange?.(0);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const offset = append ? nextOffsetRef.current : 0;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        nextOffsetRef.current = 0;
      }
      setError(null);

      try {
        const rangeEnd = offset + REPORTS_PAGE_LIMIT - 1;
        const initialRes = await supabase
          .from('room_wall_reports')
          .select(ROOM_REPORTS_SELECT)
          .order('created_at', { ascending: false })
          .range(offset, rangeEnd)
          .limit(REPORTS_PAGE_LIMIT);

        let data: unknown[] | null = initialRes.data;
        let fetchErr = initialRes.error;

        if (
          fetchErr &&
          (fetchErr.code === 'PGRST204' ||
            fetchErr.code === '42703' ||
            /poster_thumbhash|media_thumbhashes/i.test(fetchErr.message || ''))
        ) {
          const fallbackRes = await supabase
            .from('room_wall_reports')
            .select(ROOM_REPORTS_FALLBACK_SELECT)
            .order('created_at', { ascending: false })
            .range(offset, rangeEnd)
            .limit(REPORTS_PAGE_LIMIT);
          data = fallbackRes.data;
          fetchErr = fallbackRes.error;
        }

        if (controller.signal.aborted) return;

        if (fetchErr) {
          throw new Error(fetchErr.message || 'Failed to fetch room reports.');
        }

        const parsed = (Array.isArray(data) ? data : []).map((r) =>
          parseReportRow(r as Record<string, unknown>),
        );

        nextOffsetRef.current = offset + parsed.length;
        setHasMore(parsed.length === REPORTS_PAGE_LIMIT);

        if (append) {
          setReports((prev) => {
            const seen = new Set(prev.map((r) => r.id));
            const merged = [...prev, ...parsed.filter((r) => !seen.has(r.id))];
            const openCount = merged.filter((r) => r.status === 'open').length;
            onOpenCountChange?.(openCount);
            return merged;
          });
        } else {
          setReports(parsed);
          const openCount = parsed.filter((r) => r.status === 'open').length;
          onOpenCountChange?.(openCount);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : 'تعذر تحميل بلاغات الغرفة.',
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        if (!controller.signal.aborted) {
          if (append) {
            setLoadingMore(false);
          } else {
            setLoading(false);
          }
        }
      }
    },
    [onOpenCountChange],
  );

  useEffect(() => {
    void loadReports();
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [loadReports]);

  const syncOpenCount = useCallback(
    (nextList: RoomWallReportRecord[]) => {
      const count = nextList.filter((r) => r.status === 'open').length;
      onOpenCountChange?.(count);
    },
    [onOpenCountChange],
  );

  const handleUpdateStatus = async (
    reportId: string,
    nextStatus: RoomReportStatus,
  ) => {
    setBusyId(`status:${reportId}`);
    setError(null);
    try {
      const { error: upErr } = await supabase
        .from('room_wall_reports')
        .update({ status: nextStatus })
        .eq('id', reportId);

      if (upErr) throw new Error(upErr.message);

      setReports((prev) => {
        const next = prev.map((r) =>
          r.id === reportId ? { ...r, status: nextStatus } : r,
        );
        syncOpenCount(next);
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update report status.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteItemPermanently = async (report: RoomWallReportRecord) => {
    if (!report.item) return;
    setBusyId(`del:${report.id}`);
    setError(null);
    try {
      const deletedItemId = report.item.id;
      await adminDeleteRoomItem(report.item);
      await supabase
        .from('room_wall_reports')
        .update({ status: 'reviewed' })
        .eq('id', report.id);
      setReports((prev) => {
        const next = prev.map((r) => {
          if (r.id === report.id) {
            return { ...r, status: 'reviewed' as RoomReportStatus, item: null };
          }
          if (r.item?.id === deletedItemId) {
            return { ...r, item: null };
          }
          return r;
        });
        syncOpenCount(next);
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete reported item.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const filteredReports = useMemo(() => {
    if (filter === 'all') return reports;
    return reports.filter((r) => r.status === filter);
  }, [reports, filter]);

  const counts = useMemo(() => {
    return {
      open: reports.filter((r) => r.status === 'open').length,
      reviewed: reports.filter((r) => r.status === 'reviewed').length,
      dismissed: reports.filter((r) => r.status === 'dismissed').length,
      all: reports.length,
    };
  }, [reports]);

  return (
    <div className="space-y-4">
      {/* Header & Filter Bar */}
      <div className="nl-studio-glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Flag className="h-5 w-5 text-rose-300" />
          <div>
            <h2 className="text-base font-extrabold text-white m-0">
              بلاغات الغرفة (Room Reports)
            </h2>
            <p className="text-[11px] text-zinc-400 m-0">
              مراجعة بلاغات الزوار على عناصر جدار الغرفة وحذف المحتوى المخالف نهائياً مع وسائط Hugging Face.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-2xl bg-white/[0.04] p-1 border border-white/10">
            {FILTER_PILLS.map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-sky-500/25 text-white border border-sky-400/45'
                      : 'text-zinc-300 hover:text-white border border-transparent'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                    {counts[pill.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void loadReports()}
            disabled={loading}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200 m-0">
          {error}
        </p>
      )}

      {loading && (
        <div className="nl-studio-glass-panel rounded-3xl py-12 flex items-center justify-center gap-2 text-xs text-zinc-300">
          <Loader2 className="h-5 w-5 animate-spin text-sky-300" />
          <span>Loading Room reports...</span>
        </div>
      )}

      {!loading && filteredReports.length === 0 && (
        <div className="nl-studio-glass-panel rounded-3xl py-12 text-center text-xs text-zinc-400">
          No reports found for filter &ldquo;{filter}&rdquo;.
        </div>
      )}

      {!loading && filteredReports.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredReports.map((report) => {
            const item = report.item;
            const typeMeta = item ? getItemTypeMeta(item.type) : null;
            const thumbUrl = item ? getPreviewThumbnail(item) : null;
            const isVideoFile = item?.type === 'video' && item.mediaUrls[0];
            const isBusy =
              busyId === `status:${report.id}` || busyId === `del:${report.id}`;

            const statusBadgeClass =
              report.status === 'open'
                ? 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                : report.status === 'reviewed'
                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                  : 'border-zinc-400/30 bg-zinc-500/20 text-zinc-300';

            return (
              <article
                key={report.id}
                className="nl-studio-glass-panel rounded-3xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  {/* Top Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold uppercase ${statusBadgeClass}`}
                      >
                        <Flag className="h-3 w-3" />
                        <span>{report.status}</span>
                      </span>
                      <span className="text-[11px] font-mono text-zinc-400">
                        {new Date(report.createdAt).toLocaleString()}
                      </span>
                    </div>

                    {typeMeta && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-100">
                        <typeMeta.Icon size={13} />
                        <span>{typeMeta.label}</span>
                      </span>
                    )}
                  </div>

                  {/* Report Reason */}
                  <div className="rounded-2xl border border-rose-400/25 bg-rose-500/10 p-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
                      Report Reason
                    </div>
                    <p className="mt-1 text-xs font-semibold text-white m-0 whitespace-pre-wrap">
                      {report.reason || 'No reason provided'}
                    </p>
                  </div>

                  {/* Reported Item Preview */}
                  {item ? (
                    <div className="nl-studio-glass-surface rounded-2xl p-3 flex items-start gap-3">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={item.title || item.caption || 'Reported item'}
                          className="h-20 w-24 rounded-xl object-cover shrink-0 border border-white/10 bg-black/40"
                          loading="lazy"
                        />
                      ) : isVideoFile ? (
                        <video
                          src={item.mediaUrls[0]}
                          preload="none"
                          muted
                          playsInline
                          className="h-20 w-24 rounded-xl object-cover shrink-0 border border-white/10 bg-black/40"
                        />
                      ) : null}

                      <div className="min-w-0 flex-1 space-y-1">
                        {(item.title || item.songMeta?.title) && (
                          <div className="text-xs font-extrabold text-white truncate">
                            {item.title || item.songMeta?.title}
                          </div>
                        )}
                        {(item.body || item.caption || item.subtitle) && (
                          <p className="text-xs text-zinc-300 line-clamp-3 m-0 whitespace-pre-wrap">
                            {item.body || item.caption || item.subtitle}
                          </p>
                        )}
                        {item.signature && (
                          <div className="text-[11px] text-sky-300 font-semibold">
                            Signature: {item.signature}
                          </div>
                        )}
                        <div className="text-[10px] font-mono text-zinc-400">
                          ID: {item.id}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="nl-studio-glass-surface rounded-2xl p-3 text-xs text-zinc-400 italic">
                      Item already deleted
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    disabled={isBusy || report.status === 'reviewed'}
                    onClick={() => void handleUpdateStatus(report.id, 'reviewed')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-45 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Mark Reviewed</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy || report.status === 'dismissed'}
                    onClick={() => void handleUpdateStatus(report.id, 'dismissed')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-400/35 bg-zinc-500/15 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-zinc-500/30 disabled:opacity-45 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Dismiss</span>
                  </button>

                  {item && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteItemPermanently(report)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/35 disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete Item Permanently</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void loadReports({ append: true })}
            className="nl-studio-glass-btn inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{loadingMore ? 'Loading more...' : 'Load more reports'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
