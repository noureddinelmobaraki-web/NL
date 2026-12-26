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
      className="nl-bridge-bar-pill inline-flex items-center gap-0.5 rounded-full max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:shadow-none sm:border sm:border-white/12 sm:bg-[#121216]/85 sm:backdrop-blur-md sm:px-1 sm:py-0.5 text-white sm:shadow-lg"
    >
      {hasBack && (
        <button
          type="button"
          data-compact-touch="true"
          onClick={handleBack}
          aria-label={isRtl ? 'العودة للصفحة السابقة' : 'Back to previous page'}
          className="relative hidden sm:inline-flex items-center gap-1 min-h-[34px] px-2 rounded-full text-[11px] font-bold text-white/85 hover:bg-white/12 transition cursor-pointer [@media(pointer:coarse)]:before:content-[''] [@media(pointer:coarse)]:before:absolute [@media(pointer:coarse)]:before:left-1/2 [@media(pointer:coarse)]:before:top-1/2 [@media(pointer:coarse)]:before:-translate-x-1/2 [@media(pointer:coarse)]:before:-translate-y-1/2 [@media(pointer:coarse)]:before:w-full [@media(pointer:coarse)]:before:h-full [@media(pointer:coarse)]:before:min-w-[44px] [@media(pointer:coarse)]:before:min-h-[44px]"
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
        data-nl-palette-trigger="true"
        onClick={() => openPalette('')}
        aria-label={isRtl ? 'فتح البحث الشامل والأوامر' : 'Open global search and commands'}
        className="relative inline-flex items-center justify-center gap-1 min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-0 px-0 sm:px-2.5 rounded-full text-[11px] font-bold text-white/90 sm:hover:bg-white/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 transition cursor-pointer [@media(pointer:coarse)]:before:content-[''] [@media(pointer:coarse)]:before:absolute [@media(pointer:coarse)]:before:left-1/2 [@media(pointer:coarse)]:before:top-1/2 [@media(pointer:coarse)]:before:-translate-x-1/2 [@media(pointer:coarse)]:before:-translate-y-1/2 [@media(pointer:coarse)]:before:w-full [@media(pointer:coarse)]:before:h-full [@media(pointer:coarse)]:before:min-w-[44px] [@media(pointer:coarse)]:before:min-h-[44px]"
      >
        <span className="inline-flex items-center justify-center max-sm:h-7 max-sm:w-7 max-sm:rounded-full max-sm:border max-sm:border-white/16 max-sm:bg-[#0b0d15]/88 max-sm:shadow-[0_8px_24px_rgba(0,0,0,0.44)]">
          <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </span>
        <span className="hidden sm:inline">{isRtl ? 'بحث' : 'Search'}</span>
      </button>

      <span className="hidden sm:inline-flex">
        <RelatedToolsPopover isRtl={isRtl} hiddenOrbs={hiddenOrbs} />
      </span>
    </div>
  );
};
