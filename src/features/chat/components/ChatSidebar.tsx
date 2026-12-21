/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Tactical Editorial Neo-Brutalism Conversation History Sidebar (`#F2EFE9` Putty Paper).
 * All history lives strictly in the user's browser (IndexedDB + localStorage) with optional cloud sync.
 */

import { useMemo, useState } from 'react';
import {
  Check,
  CircleNotch,
  Cloud,
  CloudSlash,
  DownloadSimple,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  ShieldCheck,
  Trash,
  X,
} from '@phosphor-icons/react';
import type { CloudSyncStatus } from '../chatCloudSync';
import { groupConversationsByDate } from '../chatStorage';
import type { ChatConversation } from '../chatTypes';
import { DATE_GROUP_LABELS_EN } from './chatUiLabels';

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
    <div className="nl-nb-panel-sidebar flex h-full w-[min(88vw,320px)] md:w-[268px] flex-col">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#111111] px-3 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-3 md:pt-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="nl-nb-btn nl-nb-btn-yellow h-10 flex-1 px-3.5 text-xs"
        >
          <Plus weight="bold" className="h-4 w-4 text-[#111111]" aria-hidden="true" />
          <span className="nl-nb-display font-bold">New Chat</span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="nl-nb-btn-sm h-11 w-11 md:hidden"
          aria-label="Close sidebar"
        >
          <X weight="bold" className="h-4 w-4 text-[#111111]" />
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pt-3 pb-1.5">
        <div className="relative">
          <MagnifyingGlass
            weight="bold"
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#4A4A46]"
            aria-hidden="true"
          />
          <input
            type="search"
            data-nl-input="chat-search"
            dir="auto"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="nl-nb-input h-9 w-full pl-8 pr-3 text-xs font-medium"
          />
        </div>
      </div>

      {/* History List */}
      <div className="nl-nb-scroll flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
        {groups.length === 0 ? (
          <div className="rounded-lg border-2 border-dashed border-[#111111]/30 bg-white/60 px-3 py-6 text-center text-xs font-medium text-[#4A4A46]">
            {searchQuery.trim() ? 'No matching chats.' : 'No saved chats yet.'}
          </div>
        ) : (
          groups.map((grp) => (
            <div key={grp.key} className="space-y-1">
              <div className="nl-nb-mono px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#4A4A46]">
                {DATE_GROUP_LABELS_EN[grp.key]}
              </div>
              {grp.items.map((conv) => {
                const isActive = conv.id === activeId;
                const isEditing = conv.id === editingId;
                return (
                  <div
                    key={conv.id}
                    className={`nl-nb-sidebar-row group flex items-center gap-1 px-2.5 py-2 text-xs ${
                      isActive ? 'is-active font-bold' : 'font-medium'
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
                          className="nl-nb-input h-7 w-full px-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(conv.id)}
                          className="nl-nb-btn-sm is-active-yellow h-7 w-7 shrink-0"
                          aria-label="Save title"
                        >
                          <Check weight="bold" className="h-3.5 w-3.5" />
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
                          className="flex-1 cursor-pointer truncate text-left text-[#111111]"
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
                            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-transparent text-[#111111] hover:border-[#111111] hover:bg-[#FFE566]"
                            aria-label="Rename conversation"
                            title="Rename"
                          >
                            <PencilSimple weight="bold" className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportConversation(conv)}
                            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-transparent text-[#111111] hover:border-[#111111] hover:bg-[#D8C7FF]"
                            aria-label="Export Markdown"
                            title="Export Markdown"
                          >
                            <DownloadSimple weight="bold" className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteConversation(conv.id)}
                            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-transparent text-[#111111] hover:border-[#111111] hover:bg-[#FF6B6B]"
                            aria-label="Delete conversation"
                            title="Delete"
                          >
                            <Trash weight="bold" className="h-3 w-3" />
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
      <div className="space-y-2.5 border-t-2 border-[#111111] bg-[#FAF9F5] p-3">
        {conversations.length > 0 &&
          (confirmClearAll ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border-2 border-[#111111] bg-white px-2.5 py-2 text-[11px] shadow-[2px_2px_0_0_#111111]">
              <span className="font-bold text-[#111111]">Clear all?</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllConversations();
                    setConfirmClearAll(false);
                  }}
                  className="nl-nb-btn-sm is-active-coral px-2 py-0.5 text-[11px]"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="nl-nb-btn-sm px-2 py-0.5 text-[11px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="nl-nb-btn-sm h-9 w-full text-[11px]"
            >
              <Trash weight="duotone" className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
              <span>Clear All Chats</span>
            </button>
          ))}

        <div className="flex items-center gap-2 px-1 text-[11px] font-medium text-[#4A4A46]">
          {isCloudSignedIn ? (
            cloudSyncStatus === 'syncing' ? (
              <>
                <CircleNotch
                  weight="bold"
                  className="h-3.5 w-3.5 shrink-0 animate-spin text-[#111111]"
                  aria-hidden="true"
                />
                <span className="leading-snug text-[#111111]">Syncing vault...</span>
              </>
            ) : cloudSyncStatus === 'offline' ? (
              <>
                <CloudSlash
                  weight="duotone"
                  className="h-3.5 w-3.5 shrink-0 text-[#4A4A46]"
                  aria-hidden="true"
                />
                <span className="leading-snug">Saved locally · Sync queued</span>
              </>
            ) : (
              <>
                <Cloud
                  weight="duotone"
                  className="h-3.5 w-3.5 shrink-0 text-[#111111]"
                  aria-hidden="true"
                />
                <span className="leading-snug text-[#111111]">Cloud synced</span>
              </>
            )
          ) : (
            <>
              <ShieldCheck
                weight="duotone"
                className="h-3.5 w-3.5 shrink-0 text-[#111111]"
                aria-hidden="true"
              />
              <span className="leading-snug">Local browser storage</span>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {isOpenDesktop && (
        <aside className="relative z-20 hidden h-full shrink-0 md:block">{sidebarBody}</aside>
      )}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-50 flex bg-[#111111]/60 md:hidden"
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
