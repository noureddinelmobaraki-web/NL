/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoetDetailPanel
 * - Displays poet 5-tier resolved portrait, subtle historical honesty badge when an
 *   approximate AI/museum depiction is shown, Arabic biography, Wikipedia link,
 *   Admin portrait governance toolbar (owner only), and paginated poems list.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Feather,
  Loader2,
  Palette,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuth } from '../../../context/AuthContext';
import { useBackToClose } from '../../../hooks/useBackToClose';
import { usePoetPortrait } from '../hooks/usePoetPortrait';
import {
  buildPoetAiPortraitUrl,
  clearFailedAiPortrait,
  fetchPoetById,
  fetchPoetPoems,
  POETRY_API_BASE,
} from '../services/poetryApiClient';
import {
  deletePoetPortraitOverride,
  upsertPoetPortraitOverride,
} from '../services/poetPortraitOverridesService';
import type { PoemItem, PoetItem, WikiPoetInfo } from '../types/poetry.types';
import { PoetMedallion } from './PoetMedallion';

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

export function PoetDetailPanel({
  poetId,
  initialPoet = null,
  initialWiki = null,
  onBack,
  onSelectPoem,
  isPoemSaved,
  onToggleSavePoem,
}: PoetDetailPanelProps) {
  const { user } = useAuth();
  const isOwnerAdmin = isAdmin(user?.email);

  const [poet, setPoet] = useState<PoetItem | null>(initialPoet);
  const [poems, setPoems] = useState<PoemItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Admin portrait governance UI state
  const [overrideInput, setOverrideInput] = useState('');
  const [adminSaving, setAdminSaving] = useState(false);
  const [adminClearing, setAdminClearing] = useState(false);
  const [adminRegenerating, setAdminRegenerating] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  useBackToClose(true, onBack, { priority: 18, layerId: `poetry-poet-${poetId}` });

  useEffect(() => {
    setPoet(initialPoet);
    setPage(1);
    setAdminFeedback(null);
  }, [poetId, initialPoet]);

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

  const {
    wiki,
    portraitUrl,
    portraitSource,
    isGenerating,
    hasAdminOverride,
    adminOverrideUrl,
    applyForcedPortrait,
    clearForcedPortrait,
  } = usePoetPortrait({
    poetId,
    poetName: poet?.name,
    eraName: poet?.eraName,
    initialWiki,
    enabled: Boolean(poet?.name),
    dwellMs: 0,
  });

  useEffect(() => {
    setOverrideInput(adminOverrideUrl ?? '');
  }, [adminOverrideUrl, poetId]);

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
  const isApproximateDepiction =
    Boolean(portraitUrl) && (portraitSource === 'ai' || portraitSource === 'museum');

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerAdmin || adminSaving) return;
    setAdminSaving(true);
    setAdminFeedback(null);
    try {
      await upsertPoetPortraitOverride(
        poetId,
        displayName,
        overrideInput,
        user?.email ?? null,
      );
      clearForcedPortrait();
      setAdminFeedback({ kind: 'ok', text: 'تم حفظ صورة الشاعر بنجاح.' });
    } catch (err) {
      setAdminFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'تعذر حفظ رابط الصورة.',
      });
    } finally {
      setAdminSaving(false);
    }
  };

  const handleClearOverride = async () => {
    if (!isOwnerAdmin || adminClearing) return;
    setAdminClearing(true);
    setAdminFeedback(null);
    try {
      await deletePoetPortraitOverride(poetId);
      clearForcedPortrait();
      setOverrideInput('');
      setAdminFeedback({ kind: 'ok', text: 'تمت إزالة التخصيص والعودة للنظام التلقائي.' });
    } catch (err) {
      setAdminFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'تعذر إزالة التخصيص.',
      });
    } finally {
      setAdminClearing(false);
    }
  };

  const handleRegenerateAi = async () => {
    if (!isOwnerAdmin || adminRegenerating || !poet?.name) return;
    setAdminRegenerating(true);
    setAdminFeedback(null);
    try {
      clearFailedAiPortrait(`${POETRY_API_BASE}/poet-portrait`);
      const refreshUrl = buildPoetAiPortraitUrl({
        poetId,
        poetName: displayName,
        eraName: poet.eraName,
        enName: wiki?.enName,
        gender: wiki?.gender,
        refresh: true,
      });

      const res = await fetch(refreshUrl, { method: 'GET', cache: 'no-store' });
      const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
      if (!res.ok || !contentType.startsWith('image/')) {
        throw new Error('محرك توليد الصور غير مفعّل أو وصل للحد اليومي حالياً.');
      }
      await res.arrayBuffer();

      // Point <img> at the canonical non-refresh v2 endpoint + version param so it hits the freshly updated Edge/R2 cache without regenerating twice
      const freshDisplayUrl = `${buildPoetAiPortraitUrl({
        poetId,
        poetName: displayName,
        eraName: poet.eraName,
        enName: wiki?.enName,
        gender: wiki?.gender,
        refresh: false,
      })}&v=${Date.now()}`;

      if (hasAdminOverride) {
        await deletePoetPortraitOverride(poetId).catch(() => {});
        setOverrideInput('');
      }
      applyForcedPortrait(freshDisplayUrl, 'ai');
      setAdminFeedback({ kind: 'ok', text: 'تم توليد صورة جديدة وحفظها في الكاش.' });
    } catch (err) {
      setAdminFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'تعذر إعادة توليد الصورة بالذكاء الاصطناعي.',
      });
    } finally {
      setAdminRegenerating(false);
    }
  };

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
      <section className="rounded-2xl bg-gradient-to-b from-[#1a1522]/85 to-[#120f18]/85 border border-amber-200/15 p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row items-start gap-5">
          <div className="flex flex-col items-center gap-2 shrink-0">
            <PoetMedallion
              name={displayName}
              eraName={poet?.eraName}
              portraitUrl={portraitUrl}
              isGenerating={isGenerating || adminRegenerating}
              size="detail"
            />
            {isApproximateDepiction && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.04] border border-amber-200/15 text-[11px] text-amber-200/75 whitespace-nowrap">
                {portraitSource === 'ai' ? (
                  <Sparkles size={11} className="shrink-0 text-amber-300/80" aria-hidden="true" />
                ) : (
                  <Palette size={11} className="shrink-0 text-amber-300/80" aria-hidden="true" />
                )}
                <span>تصوير فني تقريبي</span>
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
        </div>

        {/* Admin-Only Portrait Governance Toolbar */}
        {isOwnerAdmin && (
          <div className="pt-4 border-t border-amber-200/[0.1] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-300/90">
                <Shield size={13} aria-hidden="true" />
                <span>إدارة صورة الشاعر (المدير)</span>
              </span>
              <button
                type="button"
                onClick={() => void handleRegenerateAi()}
                disabled={adminRegenerating || !poet?.name}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/12 hover:bg-amber-400/20 disabled:opacity-50 border border-amber-300/30 text-[11.5px] font-semibold text-amber-200 cursor-pointer transition whitespace-nowrap"
              >
                <RefreshCw
                  size={12}
                  className={adminRegenerating ? 'animate-spin' : ''}
                  aria-hidden="true"
                />
                <span>{adminRegenerating ? 'جارٍ التوليد...' : 'إعادة توليد بالذكاء الاصطناعي'}</span>
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveOverride(e)}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                type="url"
                dir="ltr"
                value={overrideInput}
                onChange={(e) => setOverrideInput(e.target.value)}
                placeholder="https://... رابط صورة مخصّصة للشاعر"
                aria-label="رابط صورة الشاعر المخصصة"
                className="flex-1 min-w-0 rounded-xl bg-black/30 focus:bg-black/45 border border-white/12 focus:border-amber-300/45 px-3 py-2 text-xs text-stone-100 placeholder:text-stone-500 outline-none transition"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={adminSaving || !overrideInput.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-stone-950 text-xs font-bold cursor-pointer transition whitespace-nowrap"
                >
                  {adminSaving ? (
                    <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Check size={13} aria-hidden="true" />
                  )}
                  <span>حفظ</span>
                </button>
                {hasAdminOverride && (
                  <button
                    type="button"
                    onClick={() => void handleClearOverride()}
                    disabled={adminClearing}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 border border-rose-400/30 text-rose-200 text-xs font-semibold cursor-pointer transition whitespace-nowrap"
                    title="إزالة الصورة المخصصة"
                  >
                    {adminClearing ? (
                      <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 size={13} aria-hidden="true" />
                    )}
                    <span>إزالة التخصيص</span>
                  </button>
                )}
              </div>
            </form>

            {adminFeedback && (
              <p
                className={`text-xs m-0 ${
                  adminFeedback.kind === 'ok' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {adminFeedback.text}
              </p>
            )}
          </div>
        )}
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
