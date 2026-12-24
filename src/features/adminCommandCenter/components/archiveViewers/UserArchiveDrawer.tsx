/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Thin Slide-Over Wrapper around `UserArchiveContent` preserving the exact
 * `UserArchiveDrawerProps` contract used by `AdminHfArchiveTab`.
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, X } from 'lucide-react';
import type { UniversalVaultRecord } from '../../../universalVault/universalVaultTypes';
import { UserArchiveContent } from './UserArchiveContent';

export interface UserArchiveDrawerProps {
  isOpen: boolean;
  userKey: string | null;
  displayName?: string;
  email?: string;
  adminEmail: string;
  onClose: () => void;
  onSetAsProfileAvatar?: (item: UniversalVaultRecord) => void;
}

export const UserArchiveDrawer: React.FC<UserArchiveDrawerProps> = ({
  isOpen,
  userKey,
  displayName,
  email,
  adminEmail,
  onClose,
  onSetAsProfileAvatar,
}) => {
  const [itemCount, setItemCount] = useState(0);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !userKey) return null;

  const drawerContent = (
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
                {email || userKey} · {itemCount} عنصر
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="nl-studio-glass-btn h-11 w-11 lg:h-8 lg:w-8 inline-flex items-center justify-center rounded-xl cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 [scrollbar-width:thin]">
          <UserArchiveContent
            userKey={userKey}
            adminEmail={adminEmail}
            onSetAsProfileAvatar={onSetAsProfileAvatar}
            onItemsCountChange={setItemCount}
          />
        </div>
      </aside>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(drawerContent, document.body);
  }
  return drawerContent;
};
