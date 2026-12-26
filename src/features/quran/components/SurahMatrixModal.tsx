/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Detached 114-Surah Matrix Modal for instant 0ms navigation across the entire Quran.
 */

import React, { useMemo, useRef, useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { useDialogA11y } from '../../../hooks/useDialogA11y';
import {
  normalizeArabicForSearch,
  QURAN_SURAH_META,
  toArabicIndicDigits,
} from '../constants/quranSurahMeta';

export interface SurahMatrixModalProps {
  open: boolean;
  activeSurahNumber: number;
  onSelectSurah: (surahNumber: number) => void;
  onClose: () => void;
}

export const SurahMatrixModal: React.FC<SurahMatrixModalProps> = ({
  open,
  activeSurahNumber,
  onSelectSurah,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y({
    active: open,
    onClose,
    containerRef: dialogRef,
    priority: 40,
    layerId: 'quran-surah-matrix',
  });
  const [filterText, setFilterText] = useState('');
  const [revelationFilter, setRevelationFilter] = useState<'all' | 'Meccan' | 'Medinan'>('all');

  const filteredSurahs = useMemo(() => {
    const q = normalizeArabicForSearch(filterText);
    return QURAN_SURAH_META.filter((s) => {
      if (revelationFilter !== 'all' && s.revelationType !== revelationFilter) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeArabicForSearch(s.arabicName).includes(q) ||
        s.englishName.toLowerCase().includes(q) ||
        String(s.number) === q
      );
    });
  }, [filterText, revelationFilter]);

  return (
    <AnimatePresence>
      {open ? (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] backdrop-blur-md sm:p-6"
          onClick={onClose}
        >
          <m.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="surah-matrix-modal-title"
            tabIndex={-1}
            dir="rtl"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-amber-300/25 bg-[#120e0a]/95 text-amber-50 shadow-2xl sm:max-h-[88vh]"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/15 px-5 py-4">
              <div>
                <h2
                  id="surah-matrix-modal-title"
                  className="nl-quran-title-ruqaa text-2xl font-bold text-amber-200"
                >
                  فهرس سور القرآن الكريم (١١٤ سورة)
                </h2>
                <p className="mt-0.5 text-xs text-amber-100/65">
                  انتقال فوري إلى بداية كل سورة في المصحف الشريف
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--icon h-11 w-11 sm:h-auto sm:w-auto"
                aria-label="إغلاق الفهرس"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filter & Revelation Controls */}
            <div className="flex flex-wrap items-center gap-3 border-b border-amber-200/10 bg-black/30 px-5 py-3">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-300/65" />
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="ابحث باسم السورة أو رقمها..."
                  className="w-full rounded-xl border border-amber-200/20 bg-black/50 py-2 pl-3 pr-9 text-base text-amber-50 placeholder:text-amber-100/40 focus:border-amber-300/60 focus:outline-none sm:text-sm"
                />
              </div>

              <div className="flex items-center gap-1.5 rounded-full border border-amber-200/15 bg-black/40 p-1">
                {(
                  [
                    { id: 'all', label: 'الكل (١١٤)' },
                    { id: 'Meccan', label: 'مكية (٨٦)' },
                    { id: 'Medinan', label: 'مدنية (٢٨)' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRevelationFilter(tab.id)}
                    className={`nl-quran-gold-glass-btn nl-quran-gold-glass-btn--xs whitespace-nowrap ${
                      revelationFilter === tab.id ? 'is-active' : ''
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 114 Standalone Surah Matrix Grid */}
            <div className="nl-quran-scroll grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto p-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {filteredSurahs.map((surah) => {
                const isActive = surah.number === activeSurahNumber;
                return (
                  <button
                    key={surah.number}
                    type="button"
                    onClick={() => {
                      onSelectSurah(surah.number);
                      onClose();
                    }}
                    style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 84px' }}
                    className={`group flex flex-col justify-between rounded-2xl border p-3 text-right transition ${
                      isActive
                        ? 'border-amber-300 bg-amber-400/20 shadow-[0_0_20px_rgba(236,208,132,0.22)]'
                        : 'border-amber-200/15 bg-white/[0.03] hover:border-amber-300/45 hover:bg-amber-400/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-300/35 bg-amber-500/15 text-xs font-bold text-amber-200">
                        {toArabicIndicDigits(surah.number)}
                      </span>
                      <span className="whitespace-nowrap text-[10px] text-amber-200/60">
                        {surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {toArabicIndicDigits(surah.ayahCount)} آية
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <span className="nl-quran-naskh text-lg font-bold text-amber-50 group-hover:text-amber-200">
                        {surah.arabicName}
                      </span>
                      <span className="whitespace-nowrap text-[11px] text-amber-200/70">
                        ص {toArabicIndicDigits(surah.startPage)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </m.div>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
};
