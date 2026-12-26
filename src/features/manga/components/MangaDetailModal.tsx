/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Film,
  Languages,
  Pin,
  Search,
  Star,
  X,
} from 'lucide-react';
import {
  fetchMangaChapters,
  isMangaDexUuid,
  resolveAnimeAdaptationForManga,
  resolveMangaDexIdForWork,
  resolveSafeMangaImageFallback,
} from '../services/mangaCatalogService';
import type {
  MangaAnimeAdaptation,
  MangaChapter,
  MangaReadingProgress,
  MangaWork,
} from '../types/manga.types';
import { MangaCoverArtwork } from './MangaCoverArtwork';
import { PinToRoomButton } from '../../room/components/PinToRoomButton';
import { buildNlUrl } from '../../../utils/nlRouter';
import { useDialogA11y } from '../../../hooks/useDialogA11y';

export interface MangaDetailModalProps {
  work: MangaWork | null;
  progress: MangaReadingProgress | null;
  readChapterIds: string[];
  isFavorited: boolean;
  isPinnedToProfile: boolean;
  onClose: () => void;
  onToggleFavorite: (work: MangaWork) => void;
  onTogglePinToProfile: (work: MangaWork) => void;
  onStartReading: (
    work: MangaWork,
    chapter: MangaChapter,
    allChapters: MangaChapter[],
    initialPageIndex?: number,
  ) => void;
  onOpenAnimeAdaptation: (adaptation: MangaAnimeAdaptation) => void;
}

const LANG_FILTER_OPTIONS: ReadonlyArray<{ id: 'all' | 'ar' | 'en' | 'fr' | 'ja'; label: string }> = [
  { id: 'all', label: 'كل اللغات' },
  { id: 'ar', label: 'العربية' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
  { id: 'ja', label: '日本語' },
];

const STATUS_LABELS_AR: Record<string, string> = {
  ongoing: 'مستمرة',
  completed: 'مكتملة',
  hiatus: 'متوقفة مؤقتاً',
  cancelled: 'ملغاة',
};

const LANG_LABEL: Record<string, string> = {
  ar: 'عربي',
  en: 'EN',
  fr: 'FR',
  ja: 'JP',
};

export const MangaDetailModal: React.FC<MangaDetailModalProps> = ({
  work,
  progress,
  readChapterIds,
  isFavorited,
  isPinnedToProfile,
  onClose,
  onToggleFavorite,
  onTogglePinToProfile,
  onStartReading,
  onOpenAnimeAdaptation,
}) => {
  const [resolvedWork, setResolvedWork] = useState<MangaWork | null>(work);
  const [chapters, setChapters] = useState<MangaChapter[]>([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [langFilter, setLangFilter] = useState<'all' | 'ar' | 'en' | 'fr' | 'ja'>('all');
  const [chapterQuery, setChapterQuery] = useState('');
  const [animeAdaptation, setAnimeAdaptation] = useState<MangaAnimeAdaptation | null>(
    work?.animeAdaptation ?? null,
  );
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y({
    active: Boolean(work),
    onClose,
    containerRef: dialogRef,
    priority: 20,
    layerId: 'manga-detail-modal',
  });

  useEffect(() => {
    setResolvedWork(work);
    if (!work) return;
    setChapterQuery('');
    setLangFilter('all');
    setChapters([]);
    setAnimeAdaptation(work.animeAdaptation ?? null);

    const ctrl = new AbortController();
    setLoadingChapters(true);

    (async () => {
      try {
        let targetMangaDexId = work.mangadexId;
        let effectiveWork = work;

        if (!isMangaDexUuid(targetMangaDexId)) {
          const matchedId = await resolveMangaDexIdForWork(work, ctrl.signal);
          if (ctrl.signal.aborted) return;
          if (matchedId) {
            targetMangaDexId = matchedId;
            effectiveWork = { ...work, mangadexId: matchedId };
            setResolvedWork(effectiveWork);
          } else {
            setChapters([]);
            return;
          }
        }

        const list = await fetchMangaChapters(targetMangaDexId, 'all', ctrl.signal);
        if (!ctrl.signal.aborted) {
          setChapters(list);
        }
      } finally {
        if (!ctrl.signal.aborted) {
          setLoadingChapters(false);
        }
      }
    })();

    if (work.animeAdaptation === undefined) {
      resolveAnimeAdaptationForManga(work, ctrl.signal).then((found) => {
        if (!ctrl.signal.aborted && found) {
          setAnimeAdaptation(found);
        }
      });
    }

    return () => ctrl.abort();
  }, [work]);

  const readSet = useMemo(() => new Set(readChapterIds), [readChapterIds]);

  const availableLangSet = useMemo(() => {
    const s = new Set<string>();
    for (const ch of chapters) s.add(ch.language);
    return s;
  }, [chapters]);

  const filteredChapters = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase();
    return chapters.filter((ch) => {
      if (langFilter !== 'all' && ch.language !== langFilter) return false;
      if (!q) return true;
      return (
        ch.chapter.toLowerCase().includes(q) ||
        ch.title.toLowerCase().includes(q) ||
        ch.scanlationGroup.toLowerCase().includes(q)
      );
    });
  }, [chapters, langFilter, chapterQuery]);

  const primaryActionTarget = useMemo(() => {
    if (progress) {
      const savedChap = chapters.find((c) => c.id === progress.chapterId);
      if (savedChap) {
        return { chapter: savedChap, pageIndex: progress.pageIndex };
      }
    }
    const arFirst = chapters.find((c) => c.language === 'ar');
    if (arFirst) return { chapter: arFirst, pageIndex: 0 };
    return chapters[0] ? { chapter: chapters[0], pageIndex: 0 } : null;
  }, [chapters, progress]);

  if (!work) return null;

  const displayTitle = work.arabicTitle || work.title;
  const secondaryTitle = work.arabicTitle && work.arabicTitle !== work.title ? work.title : '';
  const statusAr = STATUS_LABELS_AR[work.status] || work.status;
  const metaSummary = [
    work.author,
    statusAr,
    work.year ? String(work.year) : '',
    work.rating ? `★ ${work.rating}` : '',
    work.genres.slice(0, 3).join(' · '),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[10090] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="relative w-full max-w-4xl max-h-[90dvh] rounded-3xl bg-slate-950/88 border border-white/20 shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close Bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/12 bg-white/[0.03]">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black truncate">{displayTitle}</h2>
            {secondaryTitle && (
              <p className="text-xs text-slate-400 truncate" dir="ltr">
                {secondaryTitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق التفاصيل"
            className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-6 space-y-6">
          {/* Header Block */}
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="w-36 sm:w-44 shrink-0 mx-auto sm:mx-0 aspect-[2/3] rounded-2xl overflow-hidden border border-white/20 shadow-xl">
              <MangaCoverArtwork
                src={work.coverUrl}
                alt={displayTitle}
                title={displayTitle}
                priority
              />
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm text-sky-200/90 font-semibold leading-relaxed">
                  {metaSummary}
                </p>
                <p className="text-sm text-slate-200/90 leading-relaxed line-clamp-5">
                  {work.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!primaryActionTarget}
                  onClick={() => {
                    if (!primaryActionTarget) return;
                    onStartReading(
                      resolvedWork || work,
                      primaryActionTarget.chapter,
                      chapters,
                      primaryActionTarget.pageIndex,
                    );
                  }}
                  className="px-5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-slate-950 font-black text-sm flex items-center gap-2 transition cursor-pointer shadow-lg shadow-sky-500/25"
                >
                  <BookOpen size={17} />
                  <span>
                    {progress && primaryActionTarget
                      ? `متابعة القراءة (فصل ${progress.chapterNumber})`
                      : 'ابدأ القراءة الآن'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(work)}
                  className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                    isFavorited
                      ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                      : 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
                  }`}
                >
                  <Star size={15} className={isFavorited ? 'fill-amber-300 text-amber-300' : ''} />
                  <span>{isFavorited ? 'في المفضلة' : 'إضافة للمفضلة'}</span>
                </button>

                <PinToRoomButton
                  variant="manga"
                  meta={{
                    kind: 'manga',
                    sourceId: work.mangadexId || work.id,
                    title: displayTitle,
                    originalTitle: secondaryTitle || undefined,
                    posterUrl: resolveSafeMangaImageFallback(work.coverUrl) || work.coverUrl,
                    rating: work.rating || undefined,
                    year: work.year ? String(work.year) : undefined,
                    overview: work.description || undefined,
                    genres: work.genres?.length ? work.genres : undefined,
                    artist: work.author || undefined,
                    routeUrl: buildNlUrl({ page: 'manga', itemId: work.mangadexId || work.id }),
                  }}
                />

                <button
                  type="button"
                  onClick={() => onTogglePinToProfile(work)}
                  className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                    isPinnedToProfile
                      ? 'bg-emerald-400/20 border-emerald-300/60 text-emerald-200'
                      : 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
                  }`}
                >
                  <Pin size={15} />
                  <span>{isPinnedToProfile ? 'مثبتة بالبروفايل' : 'تثبيت في البروفايل'}</span>
                </button>

                {animeAdaptation?.anilistId && (
                  <button
                    type="button"
                    onClick={() => onOpenAnimeAdaptation(animeAdaptation)}
                    className="px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-300/40 text-indigo-100 transition cursor-pointer"
                  >
                    <Film size={15} />
                    <span>شاهد الأنمي المقابل</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Chapters List Section */}
          <div className="border-t border-white/12 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Languages size={17} className="text-sky-300" />
                <h3 className="text-base font-black">
                  الفصول ({filteredChapters.length})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {LANG_FILTER_OPTIONS.filter(
                  (opt) => opt.id === 'all' || availableLangSet.has(opt.id),
                ).map((opt) => {
                  const active = langFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLangFilter(opt.id)}
                      className={`px-3 py-1.5 min-h-[44px] sm:min-h-0 rounded-full text-xs font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-white/22 border-white/45 text-white'
                          : 'bg-white/6 border-white/12 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Searchable chapter filter */}
            <div className="relative">
              <Search
                size={15}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                placeholder="ابحث برقم الفصل أو عنوانه أو اسم الفريق..."
                className="w-full pr-10 pl-4 py-2.5 rounded-2xl bg-white/8 border border-white/15 text-base sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400/60"
              />
            </div>

            {loadingChapters ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-14 rounded-2xl bg-white/8 border border-white/10"
                  />
                ))}
              </div>
            ) : filteredChapters.length === 0 ? (
              <div className="py-10 text-center rounded-2xl bg-white/[0.04] border border-white/10 text-sm text-slate-300">
                لا توجد فصول مطابقة لهذه اللغة حالياً. جرّب اختيار لغة أخرى.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                {filteredChapters.map((ch) => {
                  const isRead = readSet.has(ch.id);
                  const isCurrent = progress?.chapterId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() =>
                        onStartReading(
                          resolvedWork || work,
                          ch,
                          chapters,
                          isCurrent ? progress?.pageIndex : 0,
                        )
                      }
                      className={`w-full text-right px-4 py-3 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                        isCurrent
                          ? 'bg-sky-500/20 border-sky-400/55 text-white'
                          : isRead
                            ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                            : 'bg-white/[0.08] border-white/18 text-white hover:bg-white/15'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm font-bold">
                          <span>الفصل {ch.chapter}</span>
                          <span className="text-[11px] font-semibold text-sky-300/90">
                            {LANG_LABEL[ch.language] || ch.language.toUpperCase()}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] font-bold text-amber-300">
                              · قيد القراءة
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          {ch.title ? `${ch.title} · ` : ''}
                          {ch.scanlationGroup} · {ch.pagesCount} صفحة
                        </p>
                      </div>

                      <span className="shrink-0 flex items-center gap-1 text-xs font-bold">
                        {isRead ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <Check size={14} />
                            مقروء
                          </span>
                        ) : (
                          <span className="text-sky-200">جديد</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
