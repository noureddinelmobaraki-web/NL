/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import {
  canGoBack,
  subscribeNavHistory,
} from '../../core/navigationHistoryStack';
import { useCommandPaletteStore } from '../commandPalette/commandPaletteStore';
import { RelatedToolsPopover } from './RelatedToolsPopover';

export interface NotchBridgeBarProps {
  readonly isRtl?: boolean;
  readonly hiddenOrbs?: readonly string[];
}

export const NotchBridgeBar: React.FC<NotchBridgeBarProps> = ({
  isRtl: propIsRtl,
  hiddenOrbs,
}) => {
  const [hasBack, setHasBack] = useState<boolean>(() => canGoBack());
  const openPalette = useCommandPaletteStore((s) => s.openPalette);

  const isRtl =
    propIsRtl ??
    (typeof document !== 'undefined' &&
      document.documentElement.getAttribute('dir') !== 'ltr');

  useEffect(() => {
    setHasBack(canGoBack());
    return subscribeNavHistory(() => {
      setHasBack(canGoBack());
    });
  }, []);

  const handleBack = () => {
    if (typeof window !== 'undefined') {
      window.history.back();
    }
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="nl-bridge-bar-pill hidden sm:inline-flex items-center gap-0.5 rounded-full border border-white/12 bg-[#121216]/85 sm:backdrop-blur-md px-1 py-0.5 text-white shadow-lg"
    >
      {hasBack && (
        <button
          type="button"
          data-compact-touch="true"
          onClick={handleBack}
          aria-label={isRtl ? 'العودة للصفحة السابقة' : 'Back to previous page'}
          className="inline-flex items-center gap-1 min-h-[34px] px-2 rounded-full text-[11px] font-bold text-white/85 hover:bg-white/12 transition cursor-pointer"
        >
          {isRtl ? (
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{isRtl ? 'رجوع' : 'Back'}</span>
        </button>
      )}

      <button
        type="button"
        data-compact-touch="true"
        onClick={() => openPalette('')}
        aria-label={isRtl ? 'فتح البحث الشامل والأوامر' : 'Open global search and commands'}
        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-full text-[11px] font-bold text-white/90 hover:bg-white/12 transition cursor-pointer"
      >
        <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{isRtl ? 'بحث' : 'Search'}</span>
      </button>

      <RelatedToolsPopover isRtl={isRtl} hiddenOrbs={hiddenOrbs} />
    </div>
  );
};
