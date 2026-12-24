/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Reusable Per-User Hugging Face Universal Archive Content Panel.
 * Shared by both the standalone `UserArchiveDrawer` and the 360-Degree User Inspector.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RefreshCw, Search } from 'lucide-react';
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

export interface UserArchiveContentProps {
  userKey: string;
  adminEmail: string;
  onSetAsProfileAvatar?: (item: UniversalVaultRecord) => void | Promise<void>;
  onItemsCountChange?: (count: number) => void;
  headerActions?: React.ReactNode;
}

const ARCHIVE_CATEGORIES: readonly (UniversalVaultCategory | 'all')[] = [
  'all',
  'chat',
  'images',
  'tts',
  'profiles',
  'uploads',
  'tools',
  'calls',
];

type ArchiveStatusFilter = 'all' | 'active' | 'deleted';

const STATUS_OPTIONS: readonly { id: ArchiveStatusFilter; labelAr: string }[] = [
  { id: 'all', labelAr: 'الكل' },
  { id: 'active', labelAr: 'نشط' },
  { id: 'deleted', labelAr: 'محذوف من المستخدم' },
];

const ArchiveFilterControls: React.FC<{
  category: UniversalVaultCategory | 'all';
  statusFilter: ArchiveStatusFilter;
  searchQuery: string;
  loading: boolean;
  headerActions?: React.ReactNode;
  onCategoryChange: (cat: UniversalVaultCategory | 'all') => void;
  onStatusChange: (status: ArchiveStatusFilter) => void;
  onSearchChange: (q: string) => void;
  onRefresh: () => void;
}> = ({
  category,
  statusFilter,
  searchQuery,
  loading,
  headerActions,
  onCategoryChange,
  onStatusChange,
  onSearchChange,
  onRefresh,
}) => (
  <>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {ARCHIVE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onCategoryChange(cat)}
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

      <div className="flex items-center gap-1.5">
        {headerActions}
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1 rounded-xl border border-white/12 bg-black/35 p-1">
        {STATUS_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onStatusChange(opt.id)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
              statusFilter === opt.id ? 'bg-sky-500/30 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {opt.labelAr}
          </button>
        ))}
      </div>

      <div className="relative flex-1 min-w-[180px] max-w-xs">
        <Search className="h-3.5 w-3.5 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="بحث بالعنوان أو الملخص أو البرومبت..."
          aria-label="بحث في أرشيف المستخدم"
          className="h-9 w-full rounded-xl border border-white/15 bg-black/45 pr-8 pl-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
        />
      </div>
    </div>
  </>
);

export const UserArchiveContent: React.FC<UserArchiveContentProps> = ({
  userKey,
  adminEmail,
  onSetAsProfileAvatar,
  onItemsCountChange,
  headerActions,
}) => {
  const [items, setItems] = useState<UniversalVaultRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<UniversalVaultCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ArchiveStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChatItem, setActiveChatItem] = useState<UniversalVaultRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const loadUserItems = useCallback(async () => {
    if (!userKey || !adminEmail) return;
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUniversalArchive(adminEmail, { userKey, category, limit: 150 });
      if (seq !== requestSeqRef.current) return;
      setItems(res.items);
      onItemsCountChange?.(res.items.length);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'تعذر تحميل أرشيف المستخدم.');
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [adminEmail, category, onItemsCountChange, userKey]);

  useEffect(() => {
    setActiveChatItem(null);
    void loadUserItems();
  }, [loadUserItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'active' && item.deletedByUser) return false;
      if (statusFilter === 'deleted' && !item.deletedByUser) return false;
      if (!q) return true;
      const promptText =
        (typeof item.payload?.prompt === 'string' && item.payload.prompt) ||
        (typeof item.payload?.text === 'string' && item.payload.text) ||
        '';
      return (
        (item.title || '').toLowerCase().includes(q) ||
        (item.summary || '').toLowerCase().includes(q) ||
        promptText.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, statusFilter]);

  const handleRestore = async (item: UniversalVaultRecord) => {
    setBusyId(item.id);
    setError(null);
    try {
      const ok = await restoreAdminUniversalItem({
        adminEmail,
        userKey: item.userKey,
        category: item.category,
        id: item.id,
      });
      if (!ok) {
        setError('تعذر استعادة العنصر من الأرشيف.');
        return;
      }
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, deletedByUser: false, deletedAt: null } : row,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر استعادة العنصر من الأرشيف.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePurge = async (item: UniversalVaultRecord) => {
    setBusyId(item.id);
    setError(null);
    try {
      const ok = await purgeAdminUniversalItem({
        adminEmail,
        userKey: item.userKey,
        category: item.category,
        id: item.id,
        filePath: item.filePath,
        audioFilePath: item.audioFilePath,
      });
      if (!ok) {
        setError('تعذر الحذف النهائي للعنصر من الأرشيف.');
        return;
      }
      setItems((prev) => {
        const next = prev.filter((row) => row.id !== item.id);
        onItemsCountChange?.(next.length);
        return next;
      });
      if (activeChatItem?.id === item.id) setActiveChatItem(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الحذف النهائي للعنصر من الأرشيف.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAvatarTrigger = onSetAsProfileAvatar
    ? (item: UniversalVaultRecord) => {
        void onSetAsProfileAvatar(item);
      }
    : undefined;

  return (
    <div className="space-y-3.5">
      <ArchiveFilterControls
        category={category}
        statusFilter={statusFilter}
        searchQuery={searchQuery}
        loading={loading}
        headerActions={headerActions}
        onCategoryChange={setCategory}
        onStatusChange={setStatusFilter}
        onSearchChange={setSearchQuery}
        onRefresh={() => void loadUserItems()}
      />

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
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] py-12 text-center text-xs text-zinc-400">
          لا توجد عناصر مؤرشفة لهذا المستخدم ضمن التصنيف أو الفلتر المختار.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredItems.map((item) => (
            <MediaPromptGalleryCard
              key={item.id}
              item={item}
              adminEmail={adminEmail}
              busy={busyId === item.id}
              onRestore={(row) => void handleRestore(row)}
              onPurge={(row) => void handlePurge(row)}
              onInspectChat={(row) => setActiveChatItem(row)}
              onSetAsProfileAvatar={handleAvatarTrigger}
            />
          ))}
        </div>
      )}
    </div>
  );
};
