/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Khatmah Progress Drawer:
 * - Live SVG completion ring %
 * - Pin button (`تثبيت مكان الوصول`)
 * - 30 Juzs & 60 Hizbs visual grid with 1-click navigation
 * - Saved Ayah Bookmarks list
 */

import React, { useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Bookmark, CheckCircle2, Pin, Trash2, X } from 'lucide-react';
import { useDialogA11y } from '../../../hooks/useDialogA11y';
import { getSurahByNumber, toArabicIndicDigits, TOTAL_MUSHAF_PAGES } from '../constants/quranSurahMeta';
import type { HizbMeta, JuzMeta, KhatmahState } from '../types/quran.types';

export interface QuranProgressDrawerProps {
  open: boolean;
  onClose: () => void;
  activePage: number;
  khatmahState: KhatmahState;
  completionPct: number;
  visitedPct: number;
  juzStatuses: Array<JuzMeta & { completed: boolean; active: boolean }>;
  hizbStatuses: Array<HizbMeta & { completed: boolean; active: boolean }>;
  onPinCurrentPage: () => void;
  onJumpToPage: (pageNo: number, surah?: number, ayah?: number) => void;
  onRemoveBookmark: (id: string) => void;
}

export const QuranProgressDrawer: React.FC<QuranProgressDrawerProps> = ({
  open,
  onClose,
  activePage,
  khatmahState,
  completionPct,
  visitedPct,
  juzStatuses,
  hizbStatuses,
  onPinCurrentPage,
  onJumpToPage,
  onRemoveBookmark,
}) => {
  const dialogRef = useRef<HTMLElement | null>(null);
  useDialogA11y({
    active: open,
    onClose,
    containerRef: dialogRef,
    priority: 40,
    layerId: 'quran-progress-drawer',
  });
  const [tab, setTab] = useState<'juz' | 'hizb' | 'bookmarks'>('juz');
  const pinnedSurah = getSurahByNumber(khatmahState.pinnedSurah);

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (completionPct / 100) * circumference;

  return (
    <AnimatePresence>
      {open ? (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-start bg-black/70 backdrop-blur-sm"
        >
          <m.aside
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quran-progress-drawer-title"
            tabIndex={-1}
            dir="rtl"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-amber-300/25 bg-[#120d08]/95 pb-[env(safe-area-inset-bottom,0px)] pt-[env(safe-area-inset-top,0px)] text-amber-50 shadow-2xl backdrop-blur-2xl sm:py-0"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-amber-200/15 px-5 py-4">
              <div>
                <h2
                  id="quran-progress-drawer-title"
                  className="nl-quran-title-ruqaa text-2xl font-bold text-amber-200"
                >
                  متابعة الختمة القرآنية
                </h2>
                <p className="text-xs text-amber-100/65">
                  سجل الأجزاء، الأحزاب، وعلامة الوصول المحفوظة
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--icon h-11 w-11 sm:h-9 sm:w-9"
                aria-label="إغلاق لوحة الختمة"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Completion Ring & Pin CTA */}
            <div className="border-b border-amber-200/15 bg-black/35 p-5">
              <div className="flex items-center gap-4">
                {/* Completion Ring */}
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg className="h-full w-full -rotate-90" viewBox="0 0 90 90">
                    <circle
                      cx="45"
                      cy="45"
                      r={radius}
                      fill="none"
                      stroke="rgba(236, 208, 132, 0.16)"
                      strokeWidth="7"
                    />
                    <circle
                      cx="45"
                      cy="45"
                      r={radius}
                      fill="none"
                      stroke="#ecd084"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-extrabold text-amber-200">{completionPct}%</span>
                    <span className="text-[10px] text-amber-100/65">منجز</span>
                  </div>
                </div>

                {/* Summary & Pin */}
                <div className="flex-1 space-y-2">
                  <div className="text-xs text-amber-100/80">
                    <div>
                      علامة الوصول:{' '}
                      <strong className="text-amber-300">
                        سورة {pinnedSurah.arabicName} · ص {toArabicIndicDigits(khatmahState.pinnedPage)}
                      </strong>
                    </div>
                    <div className="mt-0.5 text-[11px] text-amber-100/60">
                      الصفحات المتصفَّحة: {toArabicIndicDigits(khatmahState.visitedPages.length)} /{' '}
                      {toArabicIndicDigits(TOTAL_MUSHAF_PAGES)} ({visitedPct}%)
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onPinCurrentPage}
                      className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm nl-quran-gold-glass-btn--primary whitespace-nowrap text-xs"
                    >
                      <Pin className="h-3.5 w-3.5" />
                      <span>تثبيت مكان الوصول (ص {toArabicIndicDigits(activePage)})</span>
                    </button>

                    {khatmahState.pinnedPage !== activePage ? (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToPage(khatmahState.pinnedPage, khatmahState.pinnedSurah, khatmahState.pinnedAyah);
                          onClose();
                        }}
                        className="nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm whitespace-nowrap text-xs"
                      >
                        <span>الذهاب للعلامة</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1.5 border-b border-amber-200/15 px-4 py-2.5">
              {(
                [
                  { id: 'juz', label: 'الأجزاء (٣٠)' },
                  { id: 'hizb', label: 'الأحزاب (٦٠)' },
                  { id: 'bookmarks', label: `العلامات (${toArabicIndicDigits(khatmahState.bookmarks.length)})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`nl-quran-gold-glass-btn nl-quran-gold-glass-btn--sm flex-1 whitespace-nowrap text-xs ${
                    tab === item.id ? 'is-active' : ''
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Content List */}
            <div className="nl-quran-scroll flex-1 overflow-y-auto p-4">
              {tab === 'juz' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {juzStatuses.map((juz) => (
                    <button
                      key={juz.number}
                      type="button"
                      onClick={() => {
                        onJumpToPage(juz.startPage);
                        onClose();
                      }}
                      className={`flex flex-col justify-between rounded-2xl border p-3 text-right transition ${
                        juz.active
                          ? 'border-amber-300 bg-amber-400/20'
                          : juz.completed
                            ? 'border-emerald-400/40 bg-emerald-500/15'
                            : 'border-amber-200/15 bg-white/[0.04] hover:border-amber-300/45'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-amber-200">{juz.arabicLabel}</span>
                        {juz.completed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                        ) : null}
                      </div>
                      <div className="mt-1.5 text-[11px] text-amber-100/65">
                        صفحة {toArabicIndicDigits(juz.startPage)} – {toArabicIndicDigits(juz.endPage)}
                      </div>
                    </button>
                  ))}
                </div>
              ) : null}

              {tab === 'hizb' ? (
                <div className="grid grid-cols-3 gap-2">
                  {hizbStatuses.map((hizb) => (
                    <button
                      key={hizb.number}
                      type="button"
                      onClick={() => {
                        onJumpToPage(hizb.startPage);
                        onClose();
                      }}
                      className={`flex flex-col rounded-xl border p-2.5 text-right transition ${
                        hizb.active
                          ? 'border-amber-300 bg-amber-400/20'
                          : hizb.completed
                            ? 'border-emerald-400/35 bg-emerald-500/15'
                            : 'border-amber-200/15 bg-white/[0.04] hover:border-amber-300/45'
                      }`}
                    >
                      <span className="text-xs font-bold text-amber-200">{hizb.arabicLabel}</span>
                      <span className="mt-1 text-[10px] text-amber-100/65">
                        ص {toArabicIndicDigits(hizb.startPage)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              {tab === 'bookmarks' ? (
                khatmahState.bookmarks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-amber-100/60">
                    <Bookmark className="mb-2 h-6 w-6 text-amber-300/60" />
                    <span>لم تضف أي علامة مرجعية بعد. اضغط على أي آية لإضافتها.</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {khatmahState.bookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="flex items-start justify-between gap-2 rounded-2xl border border-amber-200/15 bg-white/[0.04] p-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToPage(bm.page, bm.surahNumber, bm.ayahNumber);
                            onClose();
                          }}
                          className="min-w-0 flex-1 text-right"
                        >
                          <div className="text-xs font-bold text-amber-300">
                            سورة {bm.surahArabicName} ({toArabicIndicDigits(bm.surahNumber)}:
                            {toArabicIndicDigits(bm.ayahNumber)}) · ص {toArabicIndicDigits(bm.page)}
                          </div>
                          <p className="nl-quran-naskh mt-1 line-clamp-2 text-sm text-amber-50/85">
                            {bm.snippet}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBookmark(bm.id)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-amber-200/50 hover:bg-white/10 hover:text-rose-300 sm:h-auto sm:w-auto sm:p-1.5"
                          aria-label="حذف العلامة"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )
              ) : null}
            </div>
          </m.aside>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
};
