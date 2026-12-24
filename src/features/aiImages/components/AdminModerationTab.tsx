/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin Moderation Panel (`إدارة`) — visible strictly to `noureddinelmobaraki@gmail.com`.
 * Shows ALL generated images across ALL users (registered + guests, `isPublic: true` and `false`),
 * with filter, search, inline prompt edit, publish/unpublish, feature pin, smart image retry, and delete.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Edit3,
  Globe,
  ImageOff,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Shield,
  Star,
  Trash2,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import type { VaultImageRecord } from '../aiImagesTypes';
import {
  deleteVaultImageItem,
  fetchAdminAllImages,
  updateVaultImageItem,
} from '../aiImagesVaultClient';

interface AdminModerationTabProps {
  adminEmail: string;
  onOpenLightbox: (url: string, prompt: string) => void;
  refreshSignal: number;
}

type AdminFilter = 'all' | 'public' | 'private' | 'guests';

function isGuestRecord(item: VaultImageRecord): boolean {
  return Boolean(item.isGuest || item.userKey?.startsWith('g_'));
}

function appendRetryParam(url: string, retryCount: number): string {
  if (!url || retryCount <= 0) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_r=${retryCount}`;
}

interface AdminImagePreviewProps {
  imageUrl: string;
  prompt: string;
  onOpen: (url: string, prompt: string) => void;
  children?: React.ReactNode;
}

const AdminImagePreview: React.FC<AdminImagePreviewProps> = ({
  imageUrl,
  prompt,
  onOpen,
  children,
}) => {
  const [retryCount, setRetryCount] = useState(0);
  const [retryingAuto, setRetryingAuto] = useState(false);
  const [failed, setFailed] = useState(false);
  const retryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setRetryCount(0);
    setRetryingAuto(false);
    setFailed(false);
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [imageUrl]);

  const effectiveUrl = useMemo(
    () => appendRetryParam(imageUrl, retryCount),
    [imageUrl, retryCount],
  );

  const handleImageError = () => {
    if (retryCount === 0 && !retryingAuto) {
      setRetryingAuto(true);
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        setRetryingAuto(false);
        setRetryCount(1);
      }, 2000);
      return;
    }
    setFailed(true);
  };

  const handleManualReload = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setFailed(false);
    setRetryingAuto(false);
    setRetryCount((c) => c + 1);
  };

  return (
    <div className="group relative aspect-square w-full overflow-hidden bg-slate-100">
      {!failed ? (
        <button
          type="button"
          onClick={() => onOpen(effectiveUrl, prompt)}
          className="block h-full w-full cursor-pointer"
        >
          <img
            key={`${imageUrl}_${retryCount}`}
            src={effectiveUrl}
            alt={prompt}
            loading="lazy"
            referrerPolicy="no-referrer"
            onLoad={() => {
              setFailed(false);
              setRetryingAuto(false);
            }}
            onError={handleImageError}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
          {retryingAuto && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85 text-xs font-medium text-slate-800 sm:backdrop-blur-sm">
              <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
              <span>Syncing image from cloud...</span>
            </div>
          )}
        </button>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-slate-100/90 p-4 text-center">
          <ImageOff className="h-7 w-7 text-slate-400" />
          <p className="text-[11px] font-medium text-slate-600">
            Preview temporarily unavailable
          </p>
          <button
            type="button"
            onClick={handleManualReload}
            className="nl-prism-btn inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold text-slate-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reload Image</span>
          </button>
        </div>
      )}
      {children}
    </div>
  );
};

export const AdminModerationTab: React.FC<AdminModerationTabProps> = ({
  adminEmail,
  onOpenLightbox,
  refreshSignal,
}) => {
  const [items, setItems] = useState<VaultImageRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AdminFilter>('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingPrompt, setEditingPrompt] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminAllImages(adminEmail);
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load global image ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminEmail, refreshSignal]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'public' && !item.isPublic) return false;
      if (filter === 'private' && item.isPublic) return false;
      if (filter === 'guests' && !isGuestRecord(item)) return false;
      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q) ||
        item.userKey.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  const publicCount = useMemo(() => items.filter((i) => i.isPublic).length, [items]);
  const privateCount = items.length - publicCount;
  const guestsCount = useMemo(() => items.filter((i) => isGuestRecord(i)).length, [items]);

  const handlePatch = async (
    item: VaultImageRecord,
    patch: { isPublic?: boolean; featured?: boolean; prompt?: string },
  ) => {
    setBusyId(item.id);
    setError(null);
    try {
      const updated = await updateVaultImageItem({
        id: item.id,
        adminEmail,
        ...patch,
      });
      setItems((prev) => prev.map((img) => (img.id === item.id ? updated : img)));
      if (patch.prompt !== undefined) {
        setEditingId(null);
        setEditingPrompt('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply update.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: VaultImageRecord) => {
    setBusyId(item.id);
    setError(null);
    try {
      await deleteVaultImageItem({ id: item.id, adminEmail });
      setItems((prev) => prev.filter((img) => img.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete image permanently.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div dir="ltr" className="space-y-5">
      {/* Header & Controls */}
      <div className="nl-prism-surface space-y-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="nl-prism-cta flex h-9 w-9 items-center justify-center rounded-xl">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Global Image Moderation</h2>
              <p className="text-[11px] text-slate-600 tabular-nums">
                {items.length} total · {publicCount} Explore · {privateCount} private · {guestsCount} guest
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAll()}
            className="nl-prism-btn inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${items.length})` },
                { id: 'public', label: `Explore (${publicCount})` },
                { id: 'private', label: `Private (${privateCount})` },
                { id: 'guests', label: `Guests (${guestsCount})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                data-active={filter === btn.id ? 'true' : undefined}
                onClick={() => setFilter(btn.id)}
                className="nl-prism-chip inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 text-xs font-bold tabular-nums"
              >
                {filter === btn.id && <span className="nl-prism-chip-dot" aria-hidden="true" />}
                <span>{btn.label}</span>
              </button>
            ))}
          </div>

          <div className="relative min-w-0 w-full sm:min-w-[240px] sm:w-auto flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search prompt, creator, or guest ID..."
              className="nl-prism-input w-full rounded-xl py-2 pl-9 pr-3 text-xs"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50/95 px-4 py-3 text-xs font-medium text-rose-900">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="nl-prism-surface flex min-h-[260px] items-center justify-center gap-2 rounded-2xl text-xs text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
          <span>Loading global image ledger...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="nl-prism-surface flex min-h-[240px] flex-col items-center justify-center rounded-2xl p-8 text-center">
          <Shield className="mb-3 h-8 w-8 text-sky-700/70" />
          <p className="text-xs font-bold text-slate-900">No images match the current filter</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isBusy = busyId === item.id;
            const isEditing = editingId === item.id;
            const itemIsGuest = isGuestRecord(item);

            return (
              <div
                key={item.id}
                className="nl-prism-surface nl-prism-interactive flex flex-col overflow-hidden rounded-2xl"
              >
                <AdminImagePreview
                  imageUrl={item.imageUrl}
                  prompt={item.prompt}
                  onOpen={onOpenLightbox}
                >
                  <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold shadow-sm sm:backdrop-blur-md ${
                        item.isPublic
                          ? 'border border-sky-600/30 bg-white/95 text-sky-900'
                          : 'border border-slate-900/15 bg-white/90 text-slate-800'
                      }`}
                    >
                      {item.isPublic ? (
                        <Globe className="h-3 w-3 text-sky-700" />
                      ) : (
                        <Lock className="h-3 w-3 text-slate-600" />
                      )}
                      <span>{item.isPublic ? 'Explore' : 'Private'}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold shadow-sm sm:backdrop-blur-md ${
                        itemIsGuest
                          ? 'border border-amber-500/45 bg-amber-50/95 text-amber-950'
                          : 'border border-slate-900/15 bg-white/90 text-slate-800'
                      }`}
                    >
                      {itemIsGuest ? (
                        <UserRound className="h-3 w-3" />
                      ) : (
                        <UserCheck className="h-3 w-3" />
                      )}
                      <span>{itemIsGuest ? 'Guest' : item.authorName}</span>
                    </span>
                    {item.featured && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-white/95 px-2 py-1 text-[10px] font-bold text-amber-900 shadow-sm">
                        <Award className="h-3 w-3 text-amber-600" />
                        <span>Featured</span>
                      </span>
                    )}
                  </div>
                </AdminImagePreview>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span className="truncate font-semibold text-slate-900">
                        {itemIsGuest ? 'Guest' : item.authorName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] tabular-nums">
                        <Star className="h-3 w-3 text-amber-500" />
                        {item.avgRating > 0 ? item.avgRating.toFixed(1) : '0.0'} ({item.starsCount})
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          value={editingPrompt}
                          onChange={(e) => setEditingPrompt(e.target.value)}
                          rows={3}
                          className="nl-prism-input w-full rounded-xl p-2 text-xs"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || !editingPrompt.trim()}
                            onClick={() => void handlePatch(item, { prompt: editingPrompt.trim() })}
                            className="nl-prism-cta inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold"
                          >
                            <Check className="h-3 w-3" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditingPrompt('');
                            }}
                            aria-label="Cancel prompt edit"
                            className="nl-prism-btn cursor-pointer rounded-lg p-1.5 text-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="line-clamp-3 text-xs leading-relaxed text-slate-800">
                        {item.prompt}
                      </p>
                    )}

                    <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                      <span>{item.userKey.slice(0, 16)}</span>
                      <span>
                        {item.width}x{item.height}
                      </span>
                    </div>
                  </div>

                  {/* Moderation Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-900/10 pt-2.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatch(item, { isPublic: !item.isPublic })}
                      className={`inline-flex min-h-[34px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                        item.isPublic
                          ? 'nl-prism-btn text-slate-900'
                          : 'nl-prism-cta'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : item.isPublic ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <Globe className="h-3 w-3" />
                      )}
                      <span>{item.isPublic ? 'Make Private' : 'Publish'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePatch(item, { featured: !item.featured })}
                      title={item.featured ? 'Remove featured' : 'Feature in Explore'}
                      aria-label={item.featured ? 'Remove featured' : 'Feature in Explore'}
                      className={`flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] cursor-pointer items-center justify-center rounded-lg px-2 py-1.5 text-[11px] font-bold transition ${
                        item.featured ? 'nl-prism-cta' : 'nl-prism-btn text-slate-700'
                      }`}
                    >
                      <Award className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setEditingId(item.id);
                        setEditingPrompt(item.prompt);
                      }}
                      title="Edit prompt"
                      aria-label="Edit prompt"
                      className="nl-prism-btn flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] cursor-pointer items-center justify-center rounded-lg p-1.5 text-slate-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(item)}
                      title="Delete permanently"
                      aria-label="Delete permanently"
                      className="nl-prism-btn flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] cursor-pointer items-center justify-center rounded-lg p-1.5 text-slate-600 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminModerationTab;
