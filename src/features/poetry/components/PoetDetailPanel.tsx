/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoetDetailPanel
 * - Displays poet Wikipedia portrait, Arabic biography, external Wikipedia link,
 *   and paginated list of poems with 240-char excerpts and cloud bookmarking.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Feather,
  RefreshCw,
} from 'lucide-react';
import { useBackToClose } from '../../../hooks/useBackToClose';
import {
  fetchPoetById,
  fetchPoetPoems,
  fetchPoetWikiInfo,
} from '../services/poetryApiClient';
import type { PoemItem, PoetItem, WikiPoetInfo } from '../types/poetry.types';

const ARABIC_SERIF = "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

export interface PoetDetailPanelProps {
  poetId: string;
  initialPoet?: PoetItem | null;
  initialWiki?: WikiPoetInfo | null;
  onBack: () => void;
  onSelectPoem: (poem: PoemItem) => void;
  isPoemSaved: (poemId: string) => boolean;
  onToggleSavePoem: (poem: PoemItem) => void;
}

function getInitial(name: string): string {
  const cleaned = name.replace(/^(أبو|ابو|ابن|أم|ام|ال)\s+/u, '').trim();
  return Array.from(cleaned || name)[0] || 'ش';
}

export function PoetDetailPanel({
  poetId,
  initialPoet = null,
  initialWiki = null,
  onBack,
  onSelectPoem,
  isPoemSaved,
  onToggleSavePoem,
}: PoetDetailPanelProps) {
  const [poet, setPoet] = useState<PoetItem | null>(initialPoet);
  const [wiki, setWiki] = useState<WikiPoetInfo | null>(initialWiki);
  const [imgFailed, setImgFailed] = useState(false);
  const [poems, setPoems] = useState<PoemItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useBackToClose(true, onBack, { priority: 18, layerId: `poetry-poet-${poetId}` });

  useEffect(() => {
    setPoet(initialPoet);
    setWiki(initialWiki);
    setImgFailed(false);
    setPage(1);
  }, [poetId, initialPoet, initialWiki]);

  // Ensure full poet details are loaded (especially on direct deep-link)
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void fetchPoetById(poetId, controller.signal)
      .then((res) => {
        if (active && res) {
          setPoet((prev) => ({
            ...prev,
            ...res,
            eraName: res.eraName ?? prev?.eraName,
          }));
        }
      })
      .catch(() => {
        // Keep initialPoet if available
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [poetId]);

  // Fetch Wikipedia portrait + Arabic extract once poet name is known
  useEffect(() => {
    const name = poet?.name;
    if (!name || (wiki && (wiki.extract || wiki.thumbnail))) return undefined;
    const controller = new AbortController();
    let active = true;
    void fetchPoetWikiInfo(name, controller.signal).then((info) => {
      if (active) setWiki(info);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [poet?.name, wiki]);

  const loadPoems = useCallback(
    async (targetPage: number, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchPoetPoems(
          poetId,
          { page: targetPage, perPage: 20, poetName: poet?.name },
          signal,
        );
        if (signal?.aborted) return;
        setPoems(res.items);
        setHasMore(res.hasMore);
        setLastPage(res.lastPage);
      } catch {
        if (!signal?.aborted) {
          setError('تعذر تحميل قصائد الشاعر في الوقت الحالي.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [poetId, poet?.name],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPoems(page, controller.signal);
    return () => controller.abort();
  }, [page, loadPoems]);

  const displayName = poet?.name || 'الشاعر';
  const bioText = wiki?.extract || poet?.bio || null;
  const showPortrait = Boolean(wiki?.thumbnail) && !imgFailed;

  return (
    <div className="space-y-6">
      {/* Return action */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-amber-200/15 text-xs font-semibold text-stone-200 cursor-pointer transition whitespace-nowrap shrink-0"
        >
          <ChevronRight size={15} aria-hidden="true" />
          <span>العودة إلى الشعراء</span>
        </button>

        {wiki?.pageUrl && (
          <a
            href={wiki.pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300/90 hover:text-amber-200 transition whitespace-nowrap shrink-0"
          >
            <span>المقالة في ويكيبيديا</span>
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
      </div>

      {/* Poet Biography Header */}
      <section className="rounded-2xl bg-gradient-to-b from-[#1a1522]/85 to-[#120f18]/85 border border-amber-200/15 p-5 sm:p-7 flex flex-col sm:flex-row items-start gap-5">
        <div className="h-24 w-24 sm:h-28 sm:w-28 shrink-0 rounded-2xl overflow-hidden border border-amber-300/25 bg-gradient-to-br from-amber-500/20 via-[#1f1826] to-[#0f0d14] flex items-center justify-center shadow-lg">
          {showPortrait ? (
            <img
              src={wiki!.thumbnail!}
              alt={displayName}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover object-top"
            />
          ) : (
            <span
              className="text-4xl text-amber-200/90 select-none"
              style={{ fontFamily: ARABIC_SERIF }}
              aria-hidden="true"
            >
              {getInitial(displayName)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="space-y-1">
            <h2
              className="text-2xl sm:text-3xl font-bold text-[#f8f4ec] leading-snug"
              style={{ fontFamily: ARABIC_SERIF }}
            >
              {displayName}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400">
              {poet?.eraName && <span>{poet.eraName}</span>}
              {poet?.eraName && poet?.poemsCount !== undefined && (
                <span aria-hidden="true" className="text-stone-600">
                  ·
                </span>
              )}
              {poet?.poemsCount !== undefined && (
                <span className="tabular-nums">
                  {poet.poemsCount.toLocaleString('ar-EG')} قصيدة في الديوان
                </span>
              )}
            </div>
          </div>

          {bioText && (
            <p className="text-sm text-stone-300/90 leading-[1.9] max-w-3xl">
              {bioText}
            </p>
          )}
        </div>
      </section>

      {/* Poems List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
          <h3 className="text-sm font-semibold text-amber-200/95 inline-flex items-center gap-2">
            <Feather size={14} aria-hidden="true" />
            <span>قصائد الديوان</span>
          </h3>
          {lastPage > 1 && (
            <span className="text-xs text-stone-400 tabular-nums">
              صفحة {page} من {lastPage}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 rounded-2xl bg-white/[0.03] border border-white/[0.06] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-8 text-center space-y-3">
            <p className="text-sm text-stone-300">{error}</p>
            <button
              type="button"
              onClick={() => void loadPoems(page)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/30 text-xs font-semibold text-amber-200 cursor-pointer transition"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        ) : poems.length === 0 ? (
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-8 text-center text-sm text-stone-400">
            لا توجد قصائد متاحة لهذا الشاعر حالياً.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {poems.map((poem) => {
              const saved = isPoemSaved(poem.id);
              const excerpt = poem.excerpt ? poem.excerpt.slice(0, 240) : '';
              return (
                <div
                  key={poem.id}
                  className="group rounded-2xl bg-[#15121b]/75 hover:bg-[#1c1724]/90 border border-amber-200/[0.1] hover:border-amber-300/35 p-4 transition-all duration-200 flex flex-col justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onSelectPoem({ ...poem, poetName: poem.poetName || displayName })}
                    className="text-right w-full space-y-2 cursor-pointer focus-visible:outline-none"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h4
                        className="text-[17px] font-semibold text-[#f8f4ec] group-hover:text-amber-200 transition-colors leading-snug"
                        style={{ fontFamily: ARABIC_SERIF }}
                      >
                        {poem.title}
                      </h4>
                    </div>
                    {excerpt && (
                      <p
                        className="text-[13.5px] text-stone-300/80 line-clamp-2 leading-[1.85]"
                        style={{ fontFamily: ARABIC_SERIF }}
                      >
                        « {excerpt} »
                      </p>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs text-stone-400">
                    <div className="flex items-center gap-2 min-w-0 truncate">
                      {poem.meterName && <span className="truncate">{poem.meterName}</span>}
                      {poem.meterName && poem.rhymeName && (
                        <span aria-hidden="true" className="text-stone-600">
                          ·
                        </span>
                      )}
                      {poem.rhymeName && <span className="truncate">قافية {poem.rhymeName}</span>}
                      {!poem.meterName && !poem.rhymeName && (
                        <span>{poet?.eraName || 'قصيدة عربية'}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSavePoem({
                          ...poem,
                          poetId: poem.poetId || poetId,
                          poetName: poem.poetName || displayName,
                          eraName: poem.eraName || poet?.eraName,
                        });
                      }}
                      aria-label={saved ? 'إزالة من محفوظاتي' : 'حفظ القصيدة'}
                      title={saved ? 'محفوظة في مكتبتك' : 'حفظ القصيدة'}
                      className={`h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer transition shrink-0 ${
                        saved
                          ? 'bg-amber-400/20 border-amber-300/45 text-amber-300'
                          : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-stone-400 hover:text-amber-200'
                      }`}
                    >
                      {saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {(page > 1 || hasMore) && !loading && (
          <div className="flex items-center justify-center gap-3 pt-3">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-35 disabled:cursor-not-allowed border border-white/10 text-xs font-semibold text-stone-200 cursor-pointer transition"
            >
              <ChevronRight size={14} aria-hidden="true" />
              <span>السابق</span>
            </button>
            <span className="text-xs text-stone-400 tabular-nums px-2">
              {page} / {Math.max(page, lastPage)}
            </span>
            <button
              type="button"
              disabled={!hasMore}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-35 disabled:cursor-not-allowed border border-white/10 text-xs font-semibold text-stone-200 cursor-pointer transition"
            >
              <span>التالي</span>
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
