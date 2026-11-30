/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Collapsible 260px Noir ChatGPT-style Conversation History Sidebar.
 * All history lives strictly in the user's browser (IndexedDB + localStorage).
 */

import { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Download,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { CloudSyncStatus } from '../chatCloudSync';
import { groupConversationsByDate } from '../chatStorage';
import type { ChatConversation } from '../chatTypes';

interface ChatSidebarProps {
  conversations: ChatConversation[];
  activeId: string | null;
  isOpenDesktop: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onExportConversation: (conv: ChatConversation) => void;
  onClearAllConversations: () => void;
  isCloudSignedIn?: boolean;
  cloudSyncStatus?: CloudSyncStatus;
}

export function ChatSidebar({
  conversations,
  activeId,
  isOpenDesktop,
  isOpenMobile,
  onCloseMobile,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onExportConversation,
  onClearAllConversations,
  isCloudSignedIn = false,
  cloudSyncStatus = 'local',
}: ChatSidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [conversations, searchQuery]);

  const groups = useMemo(() => groupConversationsByDate(filtered), [filtered]);

  const commitRename = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) onRenameConversation(id, trimmed);
    setEditingId(null);
    setEditingTitle('');
  };

  const sidebarBody = (
    <div className="flex h-full w-[260px] flex-col border-e border-white/10 bg-[#111113] text-zinc-100">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black transition-opacity hover:opacity-90"
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          <span>محادثة جديدة</span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-zinc-400 hover:border-white/25 hover:text-white md:hidden"
          aria-label="إغلاق القائمة"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pt-2.5 pb-1">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            type="search"
            dir="auto"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث في المحادثات..."
            className="w-full rounded-lg border border-white/10 bg-[#09090b] py-1.5 ps-8 pe-3 text-xs text-zinc-200 placeholder-zinc-500 outline-none focus:border-white/30"
          />
        </div>
      </div>

      {/* History List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-4">
        {groups.length === 0 ? (
          <p className="px-3 py-8 text-center text-xs text-zinc-500">
            {searchQuery.trim() ? 'لا توجد نتائج مطابقة.' : 'لا توجد محادثات محفوظة بعد.'}
          </p>
        ) : (
          groups.map((grp) => (
            <div key={grp.key} className="space-y-1">
              <div className="px-2.5 py-1 text-[11px] font-medium text-zinc-500">
                {grp.labelAr}
              </div>
              {grp.items.map((conv) => {
                const isActive = conv.id === activeId;
                const isEditing = conv.id === editingId;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                      isActive
                        ? 'bg-white/12 text-white font-medium'
                        : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1">
                        <input
                          type="text"
                          dir="auto"
                          autoFocus
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(conv.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="w-full rounded border border-white/25 bg-black px-2 py-0.5 text-xs text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(conv.id)}
                          className="rounded p-1 text-zinc-300 hover:text-white"
                          aria-label="حفظ العنوان"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          dir="auto"
                          onClick={() => {
                            onSelectConversation(conv.id);
                            onCloseMobile();
                          }}
                          className="flex-1 truncate text-start"
                          title={conv.title}
                        >
                          {conv.title}
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(conv.id);
                              setEditingTitle(conv.title);
                            }}
                            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                            aria-label="إعادة تسمية"
                            title="إعادة تسمية"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportConversation(conv)}
                            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                            aria-label="تصدير Markdown"
                            title="تصدير Markdown"
                          >
                            <Download className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteConversation(conv.id)}
                            className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                            aria-label="حذف المحادثة"
                            title="حذف المحادثة"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Footer Privacy & Clear All */}
      <div className="border-t border-white/10 p-3 space-y-2">
        {conversations.length > 0 && (
          confirmClearAll ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-black px-2.5 py-2 text-[11px]">
              <span className="text-zinc-300">حذف الكل؟</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllConversations();
                    setConfirmClearAll(false);
                  }}
                  className="rounded bg-white px-2 py-0.5 font-semibold text-black"
                >
                  تأكيد
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded border border-white/15 px-2 py-0.5 text-zinc-300 hover:text-white"
                >
                  إلغاء
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#09090b] py-1.5 text-[11px] text-zinc-400 transition-colors hover:border-white/25 hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مسح كل المحادثات</span>
            </button>
          )
        )}
        <div className="flex items-center gap-2 px-1 text-[11px] text-zinc-400">
          {isCloudSignedIn ? (
            cloudSyncStatus === 'syncing' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-white" aria-hidden="true" />
                <span className="leading-snug text-zinc-300">جاري المزامنة السحابية...</span>
              </>
            ) : cloudSyncStatus === 'offline' ? (
              <>
                <CloudOff className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                <span className="leading-snug text-zinc-500">محفوظ محلياً · بانتظار المزامنة</span>
              </>
            ) : (
              <>
                <Cloud className="h-3.5 w-3.5 shrink-0 text-white" aria-hidden="true" />
                <span className="leading-snug text-zinc-300">متزامن سحابياً</span>
              </>
            )
          ) : (
            <>
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
              <span className="leading-snug text-zinc-500">محفوظ محلياً في متصفحك 100%</span>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {isOpenDesktop && <aside className="hidden h-full shrink-0 md:block">{sidebarBody}</aside>}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex bg-black/75 backdrop-blur-sm md:hidden"
          onClick={onCloseMobile}
        >
          <aside className="h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
