/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Compact Admin-Only Archive trigger button for Studio & Section headers.
 * Strictly returns `null` (ZERO DOM nodes) for regular users and guests.
 */

import React, { useState } from 'react';
import { Shield } from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthOptional } from '../../../context/AuthContext';
import type { UniversalVaultTool } from '../universalVaultTypes';
import { AdminArchiveModal } from './AdminArchiveModal';

export interface AdminArchiveDrawerButtonProps {
  toolScope?: UniversalVaultTool;
  label?: string;
  className?: string;
}

export const AdminArchiveDrawerButton: React.FC<AdminArchiveDrawerButtonProps> = ({
  toolScope,
  label = 'الأرشيف',
  className = '',
}) => {
  const auth = useAuthOptional();
  const [open, setOpen] = useState(false);

  if (!isAdmin(auth?.user?.email)) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-400/30 bg-amber-500/12 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:border-amber-400/50 hover:bg-amber-500/20 ${className}`}
        title="أرشيف المسؤول الشامل"
      >
        <Shield className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </button>

      {open && (
        <AdminArchiveModal
          open={open}
          onClose={() => setOpen(false)}
          toolScope={toolScope}
        />
      )}
    </>
  );
};
