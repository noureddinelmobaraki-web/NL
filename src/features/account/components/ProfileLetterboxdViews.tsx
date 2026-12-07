/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Letterboxd-grade Profile Sub-views:
 * - TasteStatsStrip (0.5–5.0 half-star histogram + totals)
 * - ProfileDiaryTab (chronological Month Year grouped diary with rewatch & spoilers)
 * - ProfileListsTab (4-poster collage cards, create list modal, shareable clean URLs, detail modal)
 * Strictly ZERO Unicode emojis — crisp lucide-react icons only.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  List as ListIcon,
  ListOrdered,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildProfileItemUrl,
  openProfileItem,
  type PendingDeepLinkTarget,
  type ProfileDeepLinkCategory,
} from '../../../context/profileDeepLinkBus';
import { buildNlUrl } from '../../../utils/nlRouter';
import {
  createUserList,
  deleteDiaryEntry,
  deleteUserList,
  fetchUserListItems,
  removeItemFromList,
  type DiaryEntry,
  type TasteStats,
  type UserList,
  type UserListItem,
} from '../useLetterboxdProfile';

const HISTOGRAM_STEPS = ['0.5', '1.0', '1.5', '2.0', '2.5', '3.0', '3.5', '4.0', '4.5', '5.0'];

function resolveCover(raw?: string): string | undefined {
  if (!raw) return undefined;
  if (raw.startsWith('/')) return `https://image.tmdb.org/t/p/w300${raw}`;
  return raw;
}

function formatMonthYear(dateStr: string): string {
  const parts = dateStr.split('-');
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return 'Recent';
  try {
    return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
      new Date(Date.UTC(y, m - 1, 1)),
    );
  } catch {
    return `${y}-${String(m).padStart(2, '0')}`;
  }
}

function getDayNumber(dateStr: string): string {
  const parts = dateStr.split('-');
  return parts[2] ? String(Number(parts[2]) || parts[2]) : '--';
}

function formatCategoryLabel(cat: ProfileDeepLinkCategory): string {
  switch (cat) {
    case 'movies': return 'Movie';
    case 'series': return 'Series';
    case 'anime': return 'Anime';
    case 'cartoon': return 'Cartoon';
    case 'noir': return 'Noir';
    case 'art': return 'Art';
    case 'books': return 'Book';
    case 'manga': return 'Manga';
    case 'audiobooks': return 'Audiobook';
    case 'magazines': return 'Magazine';
    case 'poetry': return 'Poetry';
    case 'albums': return 'Album';
    case 'sharat': return 'Shara';
    case 'songs': return 'Song';
    case 'games': return 'Game';
    case 'tv': return 'Live TV';
    case 'commercials': return 'Retro Ad';
    case 'radio': return 'Radio';
    default: return 'Media';
  }
}

// ─── Taste Stats Strip ────────────────────────────────────────────────────────

export const TasteStatsStrip: React.FC<{
  stats: TasteStats;
  reviewCountFallback?: number;
}> = ({ stats, reviewCountFallback = 0 }) => {
  const maxBar = useMemo(() => {
    let m = 0;
    for (const step of HISTOGRAM_STEPS) {
      const c = stats.histogram[step] ?? 0;
      if (c > m) m = c;
    }
    return m;
  }, [stats.histogram]);

  const totalRatings = useMemo(
    () => HISTOGRAM_STEPS.reduce((acc, s) => acc + (stats.histogram[s] ?? 0), 0),
    [stats.histogram],
  );

  const reviewCount = Math.max(stats.total_reviews, reviewCountFallback);
  if (stats.total_diary === 0 && stats.total_lists === 0 && reviewCount === 0 && totalRatings === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl bg-white/[0.04] border border-white/12 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-zinc-300">
          <BarChart3 size={13} className="text-amber-300" />
          <span>Taste Stats</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-zinc-300 tabular-nums">
          <span>
            <strong className="text-white">{stats.total_diary}</strong> Diary
          </span>
          <span className="text-white/25">·</span>
          <span>
            <strong className="text-white">{stats.total_lists}</strong> Lists
          </span>
          <span className="text-white/25">·</span>
          <span>
            <strong className="text-white">{reviewCount}</strong> Reviews
          </span>
          {stats.avg_rating > 0 && (
            <>
              <span className="text-white/25">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                <Star size={11} fill="currentColor" />
                {stats.avg_rating.toFixed(1)}
              </span>
            </>
          )}
        </div>
      </div>

      {totalRatings > 0 && (
        <div className="flex items-end gap-1.5 h-12 pt-1">
          {HISTOGRAM_STEPS.map((step) => {
            const count = stats.histogram[step] ?? 0;
            const pct = maxBar > 0 ? Math.max(count > 0 ? 18 : 6, Math.round((count / maxBar) * 100)) : 6;
            return (
              <div
                key={step}
                className="flex-1 flex flex-col items-center justify-end gap-1 h-full group"
                title={`${step} stars: ${count}`}
              >
                <div
                  className={`w-full rounded-t-sm transition-all ${
                    count > 0
                      ? 'bg-gradient-to-t from-amber-500/80 to-emerald-400/85 group-hover:brightness-110'
                      : 'bg-white/10'
                  }`}
                  style={{ height: `${pct}%` }}
                />
                <span className="text-[9px] text-zinc-500 tabular-nums leading-none">
                  {step.endsWith('.0') ? step.slice(0, 1) : ''}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ─── Diary Tab ────────────────────────────────────────────────────────────────

export const ProfileDiaryTab: React.FC<{
  userId: string;
  entries: DiaryEntry[];
  loading: boolean;
  canModerate: boolean;
  onCloseParent?: () => void;
}> = ({ userId, entries, loading, canModerate, onCloseParent }) => {
  const [revealedSpoilers, setRevealedSpoilers] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<string, DiaryEntry[]>();
    for (const entry of entries) {
      const label = formatMonthYear(entry.watched_date);
      const list = map.get(label) ?? [];
      list.push(entry);
      map.set(label, list);
    }
    return Array.from(map.entries());
  }, [entries]);

  const handleDelete = async (entryId: string) => {
    if (deletingId) return;
    setDeletingId(entryId);
    try {
      await deleteDiaryEntry(userId, entryId);
    } catch (err) {
      console.error('[ProfileDiaryTab] delete failed', err);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && entries.length === 0) {
    return (
      <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
        <Loader2 size={15} className="animate-spin" />
        <span>Loading diary...</span>
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-zinc-400 bg-white/[0.03] border border-white/10 rounded-2xl space-y-1.5">
        <Calendar size={20} className="mx-auto text-zinc-500" />
        <p className="m-0">No diary entries logged yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {grouped.map(([monthLabel, monthEntries]) => (
        <div key={monthLabel} className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300/90">
            <Calendar size={13} />
            <span>{monthLabel}</span>
            <span className="text-[10px] font-bold text-zinc-500 tabular-nums">
              ({monthEntries.length})
            </span>
          </div>

          <div className="space-y-2">
            {monthEntries.map((entry) => {
              const target: PendingDeepLinkTarget = {
                category: entry.category,
                itemId: entry.item_id,
                title: entry.title,
                coverUrl: resolveCover(entry.cover_url),
                metadata: entry.metadata,
              };
              const href = buildProfileItemUrl(target);
              const poster = resolveCover(entry.cover_url);
              const isBlurred = entry.is_spoiler && !revealedSpoilers[entry.id];

              return (
                <div
                  key={entry.id}
                  className="nl-art-ticket p-3.5 flex items-start gap-3"
                >
                  {/* Screening Ticket Day Stub */}
                  <div className="nl-ticket-stub w-14 shrink-0 flex flex-col items-center justify-center py-1 text-center">
                    <span className="text-base font-black text-white tabular-nums leading-none">
                      {getDayNumber(entry.watched_date)}
                    </span>
                    <span className="text-[9.5px] uppercase tracking-wider text-[#85ced1] mt-1 font-bold">
                      {monthLabel.slice(0, 3)}
                    </span>
                  </div>

                  {/* Cover */}
                  <a
                    href={href}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                      e.preventDefault();
                      onCloseParent?.();
                      openProfileItem(target);
                    }}
                    className="nl-art-cinema w-11 h-16 shrink-0 block"
                  >
                    {poster ? (
                      <img
                        src={poster}
                        alt={entry.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/40">
                        <Film size={15} />
                      </div>
                    )}
                  </a>

                  {/* Details */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <a
                          href={href}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            onCloseParent?.();
                            openProfileItem(target);
                          }}
                          className="text-xs sm:text-sm font-bold text-white hover:text-amber-300 inline-flex items-center gap-1.5 truncate max-w-full transition"
                        >
                          <span className="truncate">{entry.title}</span>
                          <ExternalLink size={11} className="shrink-0 opacity-60" />
                        </a>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="px-1.5 py-0.5 rounded-md bg-white/[0.07] border border-white/10 text-[10px] font-bold text-zinc-300">
                            {formatCategoryLabel(entry.category)}
                          </span>
                          {entry.rating != null && entry.rating > 0 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/30 text-amber-300 text-[10.5px] font-bold tabular-nums">
                              <Star size={10} fill="currentColor" />
                              {entry.rating.toFixed(1)}
                            </span>
                          )}
                          {entry.is_rewatch && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-400/15 border border-emerald-300/30 text-emerald-300 text-[10px] font-bold"
                              title="Rewatch / Revisit"
                            >
                              <RotateCcw size={10} />
                              <span>Revisit</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {canModerate && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(entry.id)}
                          disabled={deletingId === entry.id}
                          aria-label={`Delete diary entry ${entry.title}`}
                          title="Delete entry"
                          className="h-7 w-7 rounded-lg bg-white/[0.05] hover:bg-rose-600/85 border border-white/12 text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
                        >
                          {deletingId === entry.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Trash2 size={12} />
                          )}
                        </button>
                      )}
                    </div>

                    {entry.note &&
                      (isBlurred ? (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] border border-white/10 px-2.5 py-1.5">
                          <span className="text-[11px] text-amber-200/90 font-semibold inline-flex items-center gap-1.5">
                            <EyeOff size={11} />
                            <span>Spoiler hidden</span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedSpoilers((prev) => ({ ...prev, [entry.id]: true }))
                            }
                            className="text-[11px] font-bold text-white/85 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye size={11} />
                            <span>Reveal</span>
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line m-0">
                          {entry.note}
                        </p>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Custom Lists Tab & Modals ────────────────────────────────────────────────

export const ProfileListsTab: React.FC<{
  userId: string;
  lists: UserList[];
  loading: boolean;
  isOwner: boolean;
  canModerate: boolean;
  profileSlug?: string | null;
  initialListSlug?: string | null;
  onListSlugChange?: (slug: string | null) => void;
  onCloseParent?: () => void;
}> = ({
  userId,
  lists,
  loading,
  isOwner,
  canModerate,
  profileSlug,
  initialListSlug,
  onListSlugChange,
  onCloseParent,
}) => {
  const [selectedList, setSelectedList] = useState<UserList | null>(null);
  const [selectedItems, setSelectedItems] = useState<UserListItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newRanked, setNewRanked] = useState(false);
  const [newPublic, setNewPublic] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingListId, setDeletingListId] = useState<string | null>(null);

  const visibleLists = useMemo(
    () => (isOwner || canModerate ? lists : lists.filter((l) => l.is_public)),
    [lists, isOwner, canModerate],
  );

  // Open deep-linked list automatically when `/NL/accounts/:slug/lists/:listSlug` is visited
  useEffect(() => {
    if (!initialListSlug || visibleLists.length === 0) return;
    const match = visibleLists.find(
      (l) => l.slug.toLowerCase() === initialListSlug.toLowerCase() || l.id === initialListSlug,
    );
    if (match && selectedList?.id !== match.id) {
      setSelectedList(match);
    }
  }, [initialListSlug, visibleLists, selectedList?.id]);

  // Load items whenever a list modal is opened
  useEffect(() => {
    if (!selectedList) {
      setSelectedItems([]);
      return;
    }
    let cancelled = false;
    if (selectedList.items && selectedList.items.length > 0) {
      setSelectedItems(selectedList.items);
    }
    setItemsLoading(true);
    void fetchUserListItems(selectedList.id)
      .then((items) => {
        if (!cancelled) setSelectedItems(items);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setItemsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedList]);

  const openList = (list: UserList) => {
    setSelectedList(list);
    onListSlugChange?.(list.slug);
  };

  const closeList = () => {
    setSelectedList(null);
    onListSlugChange?.(null);
  };

  const buildShareUrl = (list: UserList) => {
    const slugOrId = profileSlug?.trim() || userId;
    const path = buildNlUrl({ page: 'accounts', itemId: slugOrId, listSlug: list.slug });
    return typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
  };

  const copyShareUrl = (e: React.MouseEvent, list: UserList) => {
    e.stopPropagation();
    const url = buildShareUrl(list);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url);
    }
    setCopiedId(list.id);
    setTimeout(() => setCopiedId((prev) => (prev === list.id ? null : prev)), 1800);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      await createUserList(userId, {
        title: newTitle.trim(),
        description: newDesc.trim() || undefined,
        isRanked: newRanked,
        isPublic: newPublic,
      });
      setNewTitle('');
      setNewDesc('');
      setNewRanked(false);
      setNewPublic(true);
      setCreateOpen(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create list');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteList = async (e: React.MouseEvent, listId: string) => {
    e.stopPropagation();
    if (deletingListId) return;
    setDeletingListId(listId);
    try {
      await deleteUserList(userId, listId);
      if (selectedList?.id === listId) closeList();
    } catch (err) {
      console.error('[ProfileListsTab] delete failed', err);
    } finally {
      setDeletingListId(null);
    }
  };

  const handleRemoveItem = async (item: UserListItem) => {
    if (!selectedList) return;
    setSelectedItems((prev) =>
      prev.filter((i) => !(i.category === item.category && i.item_id === item.item_id)),
    );
    try {
      await removeItemFromList(userId, selectedList.id, item.category, item.item_id);
    } catch (err) {
      console.error('[ProfileListsTab] remove item failed', err);
    }
  };

  if (loading && visibleLists.length === 0) {
    return (
      <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-400">
        <Loader2 size={15} className="animate-spin" />
        <span>Loading lists...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {isOwner && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-400">
            Curate ranked or unranked collections across movies, books, art, poetry, and games.
          </span>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 hover:brightness-105 transition cursor-pointer shadow-sm"
          >
            <Plus size={14} />
            <span>New List</span>
          </button>
        </div>
      )}

      {visibleLists.length === 0 ? (
        <div className="py-8 text-center text-xs text-zinc-400 bg-white/[0.03] border border-white/10 rounded-2xl space-y-1.5">
          <ListIcon size={20} className="mx-auto text-zinc-500" />
          <p className="m-0">No custom lists created yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {visibleLists.map((list) => {
            const posters = list.cover_posters.slice(0, 4);
            return (
              <div
                key={list.id}
                role="button"
                tabIndex={0}
                onClick={() => openList(list)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openList(list);
                  }
                }}
                className="nl-glass-pane group hover:border-white/35 p-3.5 transition cursor-pointer flex gap-3.5 items-stretch text-left"
              >
                {/* 4-poster collector folder mosaic */}
                <div className="w-24 h-24 rounded-xl overflow-hidden bg-black/55 border border-white/18 grid grid-cols-2 grid-rows-2 gap-[1px] shrink-0 shadow-md">
                  {[0, 1, 2, 3].map((slot) => {
                    const raw = posters[slot];
                    const src = resolveCover(raw);
                    return src ? (
                      <img
                        key={slot}
                        src={src}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        key={slot}
                        className="w-full h-full bg-white/[0.04] flex items-center justify-center text-white/20"
                      >
                        <Film size={11} />
                      </div>
                    );
                  })}
                </div>

                {/* Metadata */}
                <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <h4 className="text-sm font-bold text-white group-hover:text-amber-200 truncate m-0">
                        {list.title}
                      </h4>
                      {!list.is_public && (
                        <span title="Private list" className="text-zinc-400 shrink-0 mt-0.5">
                          <Lock size={12} />
                        </span>
                      )}
                    </div>
                    {list.description && (
                      <p className="text-[11px] text-zinc-400 line-clamp-2 m-0">
                        {list.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-white/85 tabular-nums">
                        {list.items_count} {list.items_count === 1 ? 'item' : 'items'}
                      </span>
                      {list.is_ranked && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200">
                          <ListOrdered size={10} />
                          Ranked
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => copyShareUrl(e, list)}
                        title="Copy share link"
                        aria-label="Copy list link"
                        className="h-7 w-7 rounded-lg bg-white/[0.06] hover:bg-white/15 border border-white/12 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition"
                      >
                        {copiedId === list.id ? (
                          <Check size={12} className="text-emerald-300" />
                        ) : (
                          <Copy size={12} />
                        )}
                      </button>
                      {canModerate && (
                        <button
                          type="button"
                          onClick={(e) => void handleDeleteList(e, list.id)}
                          disabled={deletingListId === list.id}
                          title="Delete list"
                          aria-label={`Delete ${list.title}`}
                          className="h-7 w-7 rounded-lg bg-white/[0.06] hover:bg-rose-600/85 border border-white/12 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer transition"
                        >
                          {deletingListId === list.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Trash2 size={12} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create New List Modal */}
      {createOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[10620] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
            onMouseDown={() => setCreateOpen(false)}
          >
            <form
              onSubmit={handleCreate}
              onMouseDown={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-zinc-950/95 border border-white/15 p-5 space-y-4 text-white shadow-2xl"
              dir="ltr"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold m-0 inline-flex items-center gap-2">
                  <ListIcon size={16} className="text-amber-300" />
                  <span>Create New List</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <label className="block space-y-1.5 text-xs text-zinc-300">
                <span>List Title</span>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  maxLength={90}
                  required
                  placeholder="e.g. Top 10 Sci-Fi Masterpieces"
                  className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-sm text-white outline-none focus:border-amber-300"
                />
              </label>

              <label className="block space-y-1.5 text-xs text-zinc-300">
                <span>Description (optional)</span>
                <textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  maxLength={400}
                  rows={3}
                  placeholder="What brings these titles together?"
                  className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-sm text-white outline-none focus:border-amber-300 resize-none"
                />
              </label>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newRanked}
                    onChange={(e) => setNewRanked(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>Ranked list (numbered 1, 2, 3...)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPublic}
                    onChange={(e) => setNewPublic(e.target.checked)}
                    className="accent-emerald-400"
                  />
                  <span>Publicly visible</span>
                </label>
              </div>

              {createError && <p className="text-xs text-rose-300 m-0">{createError}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/15 text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !newTitle.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                >
                  {creating && <Loader2 size={13} className="animate-spin" />}
                  <span>Create List</span>
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}

      {/* List Detail Modal */}
      {selectedList &&
        createPortal(
          <div
            className="fixed inset-0 z-[10620] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
            onMouseDown={closeList}
          >
            <div
              onMouseDown={(e) => e.stopPropagation()}
              dir="ltr"
              className="w-full max-w-2xl max-h-[86dvh] flex flex-col rounded-3xl bg-zinc-950/95 border border-white/15 text-white shadow-2xl overflow-hidden"
            >
              <header className="px-5 py-4 border-b border-white/10 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-extrabold m-0 truncate">
                      {selectedList.title}
                    </h3>
                    {selectedList.is_ranked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200 text-[10.5px] font-bold">
                        <ListOrdered size={11} /> Ranked
                      </span>
                    )}
                  </div>
                  {selectedList.description && (
                    <p className="text-xs text-zinc-400 m-0">{selectedList.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => copyShareUrl(e, selectedList)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold cursor-pointer"
                  >
                    {copiedId === selectedList.id ? (
                      <>
                        <Check size={13} className="text-emerald-300" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        <span>Share</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={closeList}
                    className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    aria-label="Close list"
                  >
                    <X size={16} />
                  </button>
                </div>
              </header>

              <div className="flex-1 overflow-y-auto p-5">
                {itemsLoading && selectedItems.length === 0 ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
                    <Loader2 size={16} className="animate-spin" />
                    <span>Loading items...</span>
                  </div>
                ) : selectedItems.length === 0 ? (
                  <div className="py-12 text-center text-xs text-zinc-400">
                    This list has no items yet. Use the &ldquo;+ Log / List&rdquo; button on any movie, book, poem, artwork, or game to add titles here.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                    {selectedItems.map((item, idx) => {
                      const target: PendingDeepLinkTarget = {
                        category: item.category,
                        itemId: item.item_id,
                        title: item.title,
                        coverUrl: resolveCover(item.cover_url),
                        metadata: item.metadata,
                      };
                      const href = buildProfileItemUrl(target);
                      const poster = resolveCover(item.cover_url);
                      return (
                        <div key={item.id} className="group flex flex-col gap-1.5">
                          <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-white/[0.05] border border-white/12 group-hover:border-white/35 transition">
                            <a
                              href={href}
                              onClick={(e) => {
                                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                                e.preventDefault();
                                closeList();
                                onCloseParent?.();
                                openProfileItem(target);
                              }}
                              className="block w-full h-full"
                            >
                              {poster ? (
                                <img
                                  src={poster}
                                  alt={item.title}
                                  loading="lazy"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-white/35">
                                  <Film size={20} />
                                </div>
                              )}
                            </a>
                            {selectedList.is_ranked && (
                              <span className="absolute top-1.5 left-1.5 h-6 min-w-[24px] px-1.5 rounded-md bg-black/80 border border-amber-300/45 text-amber-200 text-xs font-black tabular-nums flex items-center justify-center">
                                #{idx + 1}
                              </span>
                            )}
                            {canModerate && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveItem(item)}
                                title="Remove from list"
                                aria-label={`Remove ${item.title}`}
                                className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/80 hover:bg-rose-600 border border-white/20 text-white flex items-center justify-center cursor-pointer transition"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/75 border border-white/15 text-[9.5px] font-bold text-white/90">
                              {formatCategoryLabel(item.category)}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-white truncate m-0">
                            {item.title}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
