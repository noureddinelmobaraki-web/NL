/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Slide-Over Per-User Hugging Face Archive Drawer allowing Admin to inspect all
 * chats, images, audio, videos, uploads, and profile avatars for one user.
 */

import React, { useEffect, useState } from 'react';
import { Archive, Loader2, RefreshCw, X } from 'lucide-react';
import {
  fetchAdminUniversalArchive,
  purgeAdminUniversalItem,
  restoreAdminUniversalItem,
} from '../../../universalVault/universalVaultClient';
import {
  UNIVERSAL_CATEGORY_LABELS_AR,
  type UniversalVaultCategory,
  type UniversalVaultRecord,
} from '../../../universalVault/universalVaultTypes';
import { ChatTranscriptViewer } from './ChatTranscriptViewer';
import { MediaPromptGalleryCard } from './MediaPromptGalleryCard';

export interface UserArchiveDrawerProps {
  isOpen: boolean;
  userKey: string | null;
  displayName?: string;
  email?: string;
  adminEmail: string;
  onClose: () => void;
  onSetAsProfileAvatar?: (item: UniversalVaultRecord) => void;
}

const DRAWER_CATEGORIES: readonly (UniversalVaultCategory | 'all')[] = [
  'all',
  'chat',
  'images',
  'tts',
  'profiles',
  'uploads',
  'tools',
  'calls',
];

export const UserArchiveDrawer: React.FC<UserArchiveDrawerProps> = ({
  isOpen,
  userKey,
  displayName,
  email,
  adminEmail,
  onClose,
  onSetAsProfileAvatar,
}) => {
  const [items, setItems] = useState<UniversalVaultRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<UniversalVaultCategory | 'all'>('all');
  const [activeChatItem, setActiveChatItem] = useState<UniversalVaultRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadUserItems = async () => {
    if (!userKey || !adminEmail) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUniversalArchive(adminEmail, {
        userKey,
        category,
        limit: 150,
      });
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل أرشيف المستخدم.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !userKey) return;
    void loadUserItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, userKey, category]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !userKey) return null;

  const handleRestore = async (item: UniversalVaultRecord) => {
    setBusyId(item.id);
    try {
      const ok = await restoreAdminUniversalItem({
        adminEmail,
        userKey: item.userKey,
        category: item.category,
        id: item.id,
      });
      if (ok) {
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, deletedByUser: false, deletedAt: null } : row,
          ),
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePurge = async (item: UniversalVaultRecord) => {
    setBusyId(item.id);
    try {
      const ok = await purgeAdminUniversalItem({
        adminEmail,
        userKey: item.userKey,
        category: item.category,
        id: item.id,
        filePath: item.filePath,
        audioFilePath: item.audioFilePath,
      });
      if (ok) {
        setItems((prev) => prev.filter((row) => row.id !== item.id));
        if (activeChatItem?.id === item.id) setActiveChatItem(null);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="أرشيف المستخدم في Hugging Face"
      onClick={onClose}
      className="fixed inset-0 z-[9100] flex justify-end bg-black/75 backdrop-blur-md"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="nl-studio-glass-panel flex h-full w-full max-w-3xl flex-col border-r border-white/15"
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-500/15 text-sky-200">
              <Archive className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold text-white m-0">
                أرشيف {displayName || userKey}
              </h2>
              <p className="truncate text-[11px] text-zinc-400 m-0">
                {email || userKey} · {items.length} عنصر
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadUserItems()}
              disabled={loading}
              className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="nl-studio-glass-btn h-11 w-11 lg:h-8 lg:w-8 inline-flex items-center justify-center rounded-xl cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-5 py-3">
          {DRAWER_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-xl border px-3 py-1 text-[11px] font-bold cursor-pointer transition ${
                category === cat
                  ? 'border-sky-400/55 bg-sky-500/25 text-white'
                  : 'border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
              }`}
            >
              {cat === 'all' ? 'الكل' : UNIVERSAL_CATEGORY_LABELS_AR[cat]}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 [scrollbar-width:thin]">
          {error && (
            <p className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200 m-0">
              {error}
            </p>
          )}

          {activeChatItem && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-sky-200">معاينة نص المحادثة</span>
                <button
                  type="button"
                  onClick={() => setActiveChatItem(null)}
                  className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  إغلاق المعاينة
                </button>
              </div>
              <ChatTranscriptViewer record={activeChatItem} adminEmail={adminEmail} />
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-300">
              <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
              <span>جاري تحميل سجلات الأرشيف...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] py-12 text-center text-xs text-zinc-400">
              لا توجد عناصر مؤرشفة لهذا المستخدم ضمن التصنيف المختار.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {items.map((item) => (
                <MediaPromptGalleryCard
                  key={item.id}
                  item={item}
                  adminEmail={adminEmail}
                  busy={busyId === item.id}
                  onRestore={(row) => void handleRestore(row)}
                  onPurge={(row) => void handlePurge(row)}
                  onInspectChat={(row) => setActiveChatItem(row)}
                  onSetAsProfileAvatar={onSetAsProfileAvatar}
                />
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
