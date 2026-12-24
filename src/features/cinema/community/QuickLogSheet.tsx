/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * QuickLogSheet — Responsive Letterboxd-grade Log to Diary & Add to Custom Lists sheet.
 * - Mobile (< 768px): Bottom Sheet (`z-[10950]`, `max-h-[82dvh]`, `rounded-t-3xl`, safe-area padding).
 * - Desktop (>= 768px): Centered Liquid Glass Modal (`z-[10650]`, `max-w-md`).
 * - Strictly ZERO Unicode emojis — crisp lucide-react icons only.
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Check,
  EyeOff,
  Film,
  List as ListIcon,
  Loader2,
  LogIn,
  Plus,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import { useAuthActions, useAuthSession } from '../../../context/AuthContext';
import type { ProfileDeepLinkCategory } from '../../../context/profileDeepLinkBus';
import {
  addItemToList,
  createUserList,
  fetchUserListItems,
  logToDiary,
  removeItemFromList,
  useLetterboxdProfile,
} from '../../account/useLetterboxdProfile';

export interface QuickLogItem {
  category: ProfileDeepLinkCategory;
  itemId: string;
  title: string;
  subtitle?: string;
  coverUrl?: string;
  metadata?: Record<string, unknown>;
}

export interface QuickLogSheetProps {
  open: boolean;
  onClose: () => void;
  item: QuickLogItem;
}

const STAR_VALUES = [1, 2, 3, 4, 5];

function resolvePoster(raw?: string): string | undefined {
  if (!raw) return undefined;
  if (raw.startsWith('/')) return `https://image.tmdb.org/t/p/w300${raw}`;
  return raw;
}

export const QuickLogSheet: React.FC<QuickLogSheetProps> = ({ open, onClose, item }) => {
  const { user } = useAuthSession();
  const { openAuthModal } = useAuthActions();
  const { data: extras } = useLetterboxdProfile(open ? user?.id : null);

  const [rating, setRating] = useState<number>(0);
  const [watchedDate, setWatchedDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [isRewatch, setIsRewatch] = useState(false);
  const [note, setNote] = useState('');
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [savingDiary, setSavingDiary] = useState(false);
  const [diarySaved, setDiarySaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Membership map across user's lists
  const [memberMap, setMemberMap] = useState<Record<string, boolean>>({});
  const [togglingListId, setTogglingListId] = useState<string | null>(null);

  // Inline create list
  const [creatingInline, setCreatingInline] = useState(false);
  const [inlineTitle, setInlineTitle] = useState('');
  const [inlineRanked, setInlineRanked] = useState(false);
  const [inlineBusy, setInlineBusy] = useState(false);

  // Reset per-item diary form state when opened
  useEffect(() => {
    if (!open) return;
    setDiarySaved(false);
    setErrorMsg(null);
    setWatchedDate(new Date().toISOString().slice(0, 10));
    setCreatingInline(false);
    setInlineTitle('');
  }, [open, item.category, item.itemId]);

  // Populate which lists already contain this item
  useEffect(() => {
    if (!open || !user || !extras?.lists.length) return;
    let cancelled = false;
    void Promise.all(
      extras.lists.map(async (list) => {
        if (list.items_count === 0) {
          return [list.id, false] as const;
        }
        const items =
          list.items !== undefined
            ? list.items
            : await fetchUserListItems(list.id).catch(() => []);
        const has = items.some(
          (it) => it.category === item.category && it.item_id === String(item.itemId),
        );
        return [list.id, has] as const;
      }),
    ).then((pairs) => {
      if (cancelled) return;
      const next: Record<string, boolean> = {};
      for (const [lid, has] of pairs) next[lid] = has;
      setMemberMap(next);
    });
    return () => {
      cancelled = true;
    };
  }, [open, user, extras?.lists, item.category, item.itemId]);

  // Escape to close
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const poster = resolvePoster(item.coverUrl);

  const handleStarClick = (starIndex: number, isHalf: boolean) => {
    const val = isHalf ? starIndex - 0.5 : starIndex;
    setRating((prev) => (prev === val ? 0 : val));
  };

  const handleSaveDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingDiary) return;
    setSavingDiary(true);
    setErrorMsg(null);
    try {
      await logToDiary(user.id, {
        category: item.category,
        itemId: item.itemId,
        title: item.title,
        subtitle: item.subtitle,
        coverUrl: poster,
        rating: rating > 0 ? rating : null,
        watchedDate,
        isRewatch,
        note: note.trim() || undefined,
        isSpoiler,
        metadata: item.metadata,
      });
      setDiarySaved(true);
      setNote('');
      setRating(0);
      setIsRewatch(false);
      setIsSpoiler(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log to diary.');
    } finally {
      setSavingDiary(false);
    }
  };

  const handleToggleList = async (listId: string) => {
    if (!user || togglingListId) return;
    const currentlyIn = Boolean(memberMap[listId]);
    setTogglingListId(listId);
    setMemberMap((prev) => ({ ...prev, [listId]: !currentlyIn }));
    setErrorMsg(null);
    try {
      if (currentlyIn) {
        await removeItemFromList(user.id, listId, item.category, item.itemId);
      } else {
        await addItemToList(user.id, listId, {
          category: item.category,
          itemId: item.itemId,
          title: item.title,
          subtitle: item.subtitle,
          coverUrl: poster,
          metadata: item.metadata,
        });
      }
    } catch (err) {
      setMemberMap((prev) => ({ ...prev, [listId]: currentlyIn }));
      setErrorMsg(err instanceof Error ? err.message : 'Could not update list.');
    } finally {
      setTogglingListId(null);
    }
  };

  const handleCreateInlineList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !inlineTitle.trim() || inlineBusy) return;
    setInlineBusy(true);
    setErrorMsg(null);
    try {
      const created = await createUserList(user.id, {
        title: inlineTitle.trim(),
        isRanked: inlineRanked,
        isPublic: true,
      });
      await addItemToList(user.id, created.id, {
        category: item.category,
        itemId: item.itemId,
        title: item.title,
        subtitle: item.subtitle,
        coverUrl: poster,
        metadata: item.metadata,
      });
      setMemberMap((prev) => ({ ...prev, [created.id]: true }));
      setInlineTitle('');
      setInlineRanked(false);
      setCreatingInline(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create list.');
    } finally {
      setInlineBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10950] md:z-[10650] flex items-end md:items-center justify-center bg-black/75 backdrop-blur-md md:p-4"
      onMouseDown={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Log or add ${item.title} to a list`}
    >
      <div
        dir="ltr"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full md:max-w-md max-h-[82dvh] md:max-h-[86dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-zinc-950/96 border-t md:border border-white/15 text-white shadow-2xl overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-0"
      >
        {/* Mobile grab handle */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Header */}
        <header className="px-5 py-3.5 border-b border-white/10 flex items-center gap-3">
          <div className="w-10 h-14 rounded-lg overflow-hidden bg-white/[0.06] border border-white/12 shrink-0 flex items-center justify-center">
            {poster ? (
              <img src={poster} alt="" className="w-full h-full object-cover" />
            ) : (
              <Film size={16} className="text-white/40" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-amber-300/90 m-0">
              Log to Diary &amp; Lists
            </p>
            <h3 className="text-sm font-extrabold text-white truncate m-0">{item.title}</h3>
            {item.subtitle && (
              <p className="text-[11px] text-zinc-400 truncate m-0">{item.subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] h-11 w-11 md:min-h-[32px] md:min-w-[32px] md:h-8 md:w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {!user ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-xs text-zinc-300 m-0">
                Sign in to log titles to your personal diary and organize custom ranked lists.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openAuthModal();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 cursor-pointer"
              >
                <LogIn size={14} />
                <span>Sign In</span>
              </button>
            </div>
          ) : (
            <>
              {errorMsg && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2 m-0">
                  {errorMsg}
                </p>
              )}

              {/* Section 1: Log to Diary */}
              <form onSubmit={handleSaveDiary} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-300 inline-flex items-center gap-1.5">
                    <Calendar size={13} className="text-amber-300" />
                    <span>Diary Entry</span>
                  </span>
                  {rating > 0 && (
                    <span className="text-xs font-bold text-amber-300 tabular-nums">
                      {rating.toFixed(1)} / 5.0
                    </span>
                  )}
                </div>

                {/* Half-star interactive picker */}
                <div className="flex items-center gap-1.5">
                  {STAR_VALUES.map((starIdx) => {
                    const full = rating >= starIdx;
                    const half = !full && rating >= starIdx - 0.5;
                    return (
                      <div key={starIdx} className="relative w-8 h-8 flex items-center justify-center">
                        <Star
                          size={24}
                          className={
                            full || half ? 'text-amber-400' : 'text-white/20'
                          }
                          fill={full ? 'currentColor' : 'none'}
                        />
                        {half && (
                          <span
                            className="pointer-events-none absolute inset-y-0 left-0 w-1/2 overflow-hidden flex items-center justify-start pl-[4px]"
                          >
                            <Star size={24} className="text-amber-400 shrink-0" fill="currentColor" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStarClick(starIdx, true)}
                          aria-label={`Rate ${starIdx - 0.5} stars`}
                          className="absolute inset-y-0 left-0 w-1/2 cursor-pointer bg-transparent border-0"
                        />
                        <button
                          type="button"
                          onClick={() => handleStarClick(starIdx, false)}
                          aria-label={`Rate ${starIdx} stars`}
                          className="absolute inset-y-0 right-0 w-1/2 cursor-pointer bg-transparent border-0"
                        />
                      </div>
                    );
                  })}
                  {rating > 0 && (
                    <button
                      type="button"
                      onClick={() => setRating(0)}
                      className="ml-2 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Date & Rewatch row */}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={watchedDate}
                    onChange={(e) => setWatchedDate(e.target.value)}
                    className="flex-1 min-w-[140px] rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-300"
                  />
                  <button
                    type="button"
                    onClick={() => setIsRewatch((v) => !v)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer transition ${
                      isRewatch
                        ? 'bg-emerald-400/20 border-emerald-300/60 text-emerald-200'
                        : 'bg-white/[0.05] border-white/12 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <RotateCcw size={13} />
                    <span>Revisit</span>
                  </button>
                </div>

                {/* Note + Spoiler */}
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                  rows={2}
                  placeholder="Add a short thought or memory (optional)..."
                  className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-300 resize-none"
                />

                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSpoiler}
                      onChange={(e) => setIsSpoiler(e.target.checked)}
                      className="accent-amber-400"
                    />
                    <EyeOff size={12} className="text-zinc-400" />
                    <span>Contains spoiler</span>
                  </label>

                  <button
                    type="submit"
                    disabled={savingDiary}
                    className="px-4 py-2 rounded-full text-xs font-extrabold bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 hover:brightness-105 disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {savingDiary ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : diarySaved ? (
                      <Check size={13} />
                    ) : (
                      <Calendar size={13} />
                    )}
                    <span>{diarySaved ? 'Saved to Diary' : 'Save to Diary'}</span>
                  </button>
                </div>
              </form>

              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-300 inline-flex items-center gap-1.5">
                    <ListIcon size={13} className="text-emerald-300" />
                    <span>Add to Custom Lists</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingInline((v) => !v)}
                    className="text-[11px] font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>New List</span>
                  </button>
                </div>

                {creatingInline && (
                  <form
                    onSubmit={handleCreateInlineList}
                    className="p-3 rounded-2xl bg-white/[0.05] border border-white/12 space-y-2.5"
                  >
                    <input
                      value={inlineTitle}
                      onChange={(e) => setInlineTitle(e.target.value)}
                      maxLength={90}
                      placeholder="New list title..."
                      className="w-full rounded-xl bg-black/35 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-amber-300"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={inlineRanked}
                          onChange={(e) => setInlineRanked(e.target.checked)}
                          className="accent-amber-400"
                        />
                        <span>Ranked list</span>
                      </label>
                      <button
                        type="submit"
                        disabled={inlineBusy || !inlineTitle.trim()}
                        className="px-3 py-1.5 rounded-full text-[11px] font-extrabold bg-white text-slate-950 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                      >
                        {inlineBusy && <Loader2 size={11} className="animate-spin" />}
                        <span>Create &amp; Add</span>
                      </button>
                    </div>
                  </form>
                )}

                {(extras?.lists ?? []).length === 0 ? (
                  <p className="text-xs text-zinc-400 m-0">
                    No custom lists yet. Create your first list above to start collecting titles.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {(extras?.lists ?? []).map((list) => {
                      const checked = Boolean(memberMap[list.id]);
                      const busy = togglingListId === list.id;
                      return (
                        <button
                          key={list.id}
                          type="button"
                          onClick={() => void handleToggleList(list.id)}
                          disabled={busy}
                          className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                            checked
                              ? 'bg-emerald-400/15 border-emerald-300/50 text-white'
                              : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-zinc-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate m-0">{list.title}</p>
                            <p className="text-[10px] text-zinc-400 tabular-nums m-0">
                              {list.items_count} {list.items_count === 1 ? 'item' : 'items'}
                              {list.is_ranked ? ' · Ranked' : ''}
                            </p>
                          </div>
                          <span
                            className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                                : 'border-white/25 bg-black/30 text-transparent'
                            }`}
                          >
                            {busy ? (
                              <Loader2 size={11} className="animate-spin text-white" />
                            ) : (
                              <Check size={12} />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
