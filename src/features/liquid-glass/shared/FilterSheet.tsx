/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import { useIsPhone } from '../../../hooks/useMediaQuery';
import { useDialogA11y } from '../../../hooks/useDialogA11y';

export interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  ariaLabel?: string;
  children: React.ReactNode;
}

export function FilterSheet({ open, onClose, ariaLabel = 'Filters', children }: FilterSheetProps) {
  const isPhone = useIsPhone();
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useDialogA11y({
    active: open && isPhone,
    onClose,
    containerRef: sheetRef,
    priority: 40,
    layerId: 'lg-filter-sheet',
  });

  if (!open) return null;

  if (!isPhone) {
    return (
      <div className="lg-branch-popover" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    );
  }

  return createPortal(
    <div className="lg-sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="lg-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lg-sheet__handle" />
        {children}
      </div>
    </div>,
    document.body,
  );
}

export interface SheetItemProps {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  href?: string;
}

export function SheetItem({ icon: Icon, label, onClick, href }: SheetItemProps) {
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="lg-sheet-item"
        onClick={onClick}
      >
        <Icon size={18} />
        <span>{label}</span>
      </a>
    );
  }

  return (
    <button type="button" className="lg-sheet-item" onClick={onClick}>
      <Icon size={18} />
      <span>{label}</span>
    </button>
  );
}
