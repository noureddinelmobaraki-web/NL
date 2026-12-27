/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoetDetailPanel
 * - Displays poet 5-tier resolved portrait, subtle historical honesty badge when an
 *   approximate AI/museum depiction is shown, Arabic biography, Wikipedia link,
 *   Admin portrait governance toolbar (owner only), and paginated poems list.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Feather,
  Loader2,
  MapPin,
  RefreshCw,
  Shield,
  Trash2,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthSession } from '../../../context/AuthContext';
import { useBackToClose } from '../../../hooks/useBackToClose';
import { usePoetPortrait } from '../hooks/usePoetPortrait';
import {
  PoetryApiError,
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
import { sanitizeDisplayEraName } from '../services/arabicSearchNormalizer';
import type { PoemItem, PoetItem, WikiPoetInfo } from '../types/poetry.types';
import { PoetMedallion } from './PoetMedallion';

const ARABIC_SERIF = "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

function toWesternDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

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
  const { user } = useAuthSession();
  const isOwnerAdmin = isAdmin(user?.email);

  const [poet, setPoet] = useState<PoetItem | null>(initialPoet);
  const [poems, setPoems] = useState<PoemItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bioExpanded, setBioExpanded] = useState(false);
  const poetNameRef = useRef<string | undefined>(initialPoet?.name);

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
    poetNameRef.current = poet?.name;
  }, [poet?.name]);

  useEffect(() => {
    setPoet(initialPoet);
    setPage(1);
    setBioExpanded(false);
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
    isGenerating,
    hasAdminOverride,
    adminOverrideUrl,
    applyForcedPortrait,
    clearForcedPortrait,
  } = usePoetPortrait({
    poetId,
    poetName: poet?.name,
    eraName: poet?.eraName,
    wikiSlug: poet?.wikiSlug,
    portraitKey: poet?.portraitKey,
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
          { page: targetPage, perPage: 20, poetName: poetNameRef.current },
          signal,
        );
        if (signal?.aborted) return;
        setPoems(res.items);
        setHasMore(res.hasMore);
        setLastPage(res.lastPage);
      } catch (err) {
        if (!signal?.aborted) {
          if (isOwnerAdmin) {
            setError(
              err instanceof PoetryApiError
                ? `HTTP ${err.status}${err.code ? ` (${err.code})` : ''}`
                : err instanceof Error && err.message
                  ? err.message
                  : 'تعذر تحميل قصائد الشاعر حالياً.',
            );
          } else {
            setError('تعذر تحميل قصائد الشاعر حالياً، يرجى المحاولة مرة أخرى.');
          }
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [poetId, isOwnerAdmin],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPoems(page, controller.signal);
    return () => controller.abort();
  }, [page, loadPoems]);

  const displayName = poet?.name || 'الشاعر';
  const bioText =
    poet?.bio && (!wiki?.extract || poet.bio.length >= wiki.extract.length)
      ? poet.bio
      : wiki?.extract || poet?.bio || null;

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
      </div>

      {/* Poet Biography Header — WILDLINE Parchment Glass Dossier with Seamless Inverted Portrait Cover */}
      <section className="relative overflow-hidden rounded-2xl bg-[#faf4e8]/85 border border-[#5a4a32]/20 p-5 sm:p-7 space-y-5 shadow-[0_14px_36px_rgba(74,58,40,0.10)] backdrop-blur-xl">
        {portraitUrl && (
          <div
            aria-hidden="true"
            className="wl-poet-cover pointer-events-none select-none absolute inset-0 z-0 overflow-hidden rounded-2xl"
            style={{ contain: 'paint' }}
          >
            <img
              src={portraitUrl}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-[center_22%] opacity-[0.42]"
              style={{
                transform: 'translate3d(0, 0, 0) scale(1.24)',
                filter: 'invert(0.88) sepia(0.55) hue-rotate(165deg) saturate(1.15) contrast(1.06) blur(14px)',
                maskImage:
                  'radial-gradient(ellipse 92% 96% at 80% 45%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.72) 52%, rgba(0,0,0,0.18) 100%)',
                WebkitMaskImage:
                  'radial-gradient(ellipse 92% 96% at 80% 45%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.72) 52%, rgba(0,0,0,0.18) 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(270deg, rgba(242, 232, 212, 0.22) 0%, rgba(242, 232, 212, 0.62) 48%, rgba(242, 232, 212, 0.88) 100%)',
              }}
            />
          </div>
        )}

        <div className="relative z-10 flex flex-col sm:flex-row items-start gap-5">
          <div className="flex flex-col items-center shrink-0">
            <PoetMedallion
              name={displayName}
              eraName={poet?.eraName}
              portraitUrl={portraitUrl}
              isGenerating={isGenerating || adminRegenerating}
              size="detail"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-3.5">
            <div className="space-y-2">
              <h2
                className="text-2xl sm:text-3xl font-bold text-[#f8f4ec] leading-snug tracking-tight"
                style={{ fontFamily: ARABIC_SERIF }}
              >
                {displayName}
              </h2>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {sanitizeDisplayEraName(poet?.eraName) && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-400/14 border border-amber-300/30 text-amber-200 font-semibold">
                    {sanitizeDisplayEraName(poet?.eraName)}
                  </span>
                )}
                {(poet?.datesHijri || poet?.datesGregorian) && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-stone-200 tabular-nums">
                    <Calendar size={12} className="text-amber-300/80 shrink-0" aria-hidden="true" />
                    <span>
                      {toWesternDigits([poet?.datesHijri, poet?.datesGregorian].filter(Boolean).join(' · '))}
                    </span>
                  </span>
                )}
                {poet?.country && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-stone-200">
                    <MapPin size={12} className="text-amber-300/80 shrink-0" aria-hidden="true" />
                    <span>{poet.country}</span>
                  </span>
                )}
              </div>

              {(poet?.poemsCount !== undefined || (poet?.versesCount !== undefined && poet.versesCount > 0)) && (
                <div className="flex flex-wrap items-center gap-4 pt-0.5 text-xs text-stone-300/90">
                  {poet?.poemsCount !== undefined && (
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <BookOpen size={13} className="text-amber-300/75 shrink-0" aria-hidden="true" />
                      <strong className="font-semibold text-[#f8f4ec]">
                        {poet.poemsCount.toLocaleString('en-US')}
                      </strong>
                      <span className="text-stone-400">قصيدة</span>
                    </span>
                  )}
                  {poet?.versesCount !== undefined && poet.versesCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Feather size={13} className="text-amber-300/75 shrink-0" aria-hidden="true" />
                      <strong className="font-semibold text-[#f8f4ec]">
                        {poet.versesCount.toLocaleString('en-US')}
                      </strong>
                      <span className="text-stone-400">بيت</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {bioText && (
              <div className="space-y-1.5 max-w-3xl border-r-2 border-amber-300/30 pr-3.5">
                <p
                  className={`text-sm text-stone-200/90 leading-[1.9] ${
                    !bioExpanded && bioText.length > 280 ? 'line-clamp-3' : ''
                  }`}
                >
                  {bioText}
                </p>
                {bioText.length > 280 && (
                  <button
                    type="button"
                    onClick={() => setBioExpanded((v) => !v)}
                    className="text-xs font-semibold text-amber-300/90 hover:text-amber-200 cursor-pointer transition"
                  >
                    {bioExpanded ? 'إخفاء جزء من النبذة' : 'قراءة النبذة كاملة'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Admin-Only Portrait Governance Toolbar */}
        {isOwnerAdmin && (
          <div className="relative z-10 pt-4 border-t border-amber-200/[0.1] space-y-2.5">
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
                className="flex-1 min-w-0 rounded-xl bg-black/30 focus:bg-black/45 border border-white/12 focus:border-amber-300/45 px-3 py-2 text-base sm:text-xs text-stone-100 placeholder:text-stone-500 outline-none transition"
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
            <span>القصائد</span>
          </h3>
          {lastPage > 1 && (
            <span className="text-xs text-stone-400 tabular-nums">
              صفحة {page} من {lastPage}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,350px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 rounded-2xl bg-white/[0.03] border border-white/[0.06] animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="py-4 flex flex-col items-center justify-center gap-2 text-center">
            <button
              type="button"
              onClick={() => void loadPoems(page)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-amber-300/25 bg-amber-500/10 text-amber-200/90 hover:bg-amber-500/20 transition cursor-pointer"
            >
              <RefreshCw size={13} aria-hidden="true" />
              <span>أعد المحاولة لاحقاً</span>
            </button>
            {isOwnerAdmin && (
              <p dir="ltr" className="text-[11px] text-stone-400 tabular-nums">
                Admin diagnostic: {error}
              </p>
            )}
          </div>
        ) : poems.length === 0 ? (
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-8 text-center text-sm text-stone-400">
            لا توجد قصائد متاحة لهذا الشاعر حالياً.
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,350px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
            {poems.map((poem) => {
              const saved = isPoemSaved(poem.id);
              const excerpt = poem.excerpt ? poem.excerpt.slice(0, 240) : '';
              return (
                <div
                  key={poem.id}
                  style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 180px' }}
                  className="group rounded-2xl wl-poem-card bg-[#faf4e8]/80 hover:bg-[#1c1724]/90 border border-amber-200/[0.1] hover:border-amber-300/35 p-4 transition-all duration-200 flex flex-col justify-between gap-3"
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
                      className={`h-11 w-11 sm:h-8 sm:w-8 rounded-lg border flex items-center justify-center cursor-pointer transition shrink-0 ${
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
              className="inline-flex items-center min-h-[44px] sm:min-h-0 gap-1.5 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-35 disabled:cursor-not-allowed border border-white/10 text-xs font-semibold text-stone-200 cursor-pointer transition"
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
              className="inline-flex items-center min-h-[44px] sm:min-h-0 gap-1.5 px-4 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-35 disabled:cursor-not-allowed border border-white/10 text-xs font-semibold text-stone-200 cursor-pointer transition"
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
