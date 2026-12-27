/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoemReaderModal
 * - Editorial-grade Arabic poem reading modal (`dir="rtl"`).
 * - Renders `hemistichs` (صدر وعجز) in balanced two-column Arabic verse pairs on desktop
 *   and gracefully paired lines on mobile, while preserving exact breaks for `lines` and `stanzas`.
 * - Includes font-size stepping (`A-` / `A+`), Copy Poem, Supabase Bookmark toggle,
 *   and `useBackToClose` integration.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  Copy,
  Edit3,
  ListPlus,
  Loader2,
  RefreshCw,
  Save,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthSession } from '../../../context/AuthContext';
import { useBackToClose } from '../../../hooks/useBackToClose';
import { QuickLogSheet } from '../../cinema/community/QuickLogSheet';
import { PoemAudioPlayer } from './PoemAudioPlayer';
import {
  PoetryApiError,
  deleteAdminPoemFromCloudCache,
  fetchPoemFullText,
  parseHemistichPairs,
  parseStanzas,
  sanitizePoemVersesForDisplay,
  saveAdminPoemToCloudCache,
  type ResolvedPoemAudioPreset,
} from '../services/poetryApiClient';
import {
  buildArabicHighlightSegments,
  sanitizeDisplayEraName,
} from '../services/arabicSearchNormalizer';
import type { PoemDisplayLayout, PoemFull, PoemItem } from '../types/poetry.types';

const ARABIC_SERIF = "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";
const FONT_STEPS = [17, 19, 21, 24, 27] as const;

export interface PoemReaderModalProps {
  poemId: string;
  initialPoem?: PoemItem | null;
  isSaved: boolean;
  onToggleSave: (poem: PoemItem) => void;
  onOpenPoet?: (poetId: string, poetName: string) => void;
  highlightVerseIndex?: number | null;
  highlightTerm?: string | null;
  onClose: () => void;
}

export function PoemReaderModal({
  poemId,
  initialPoem = null,
  isSaved,
  onToggleSave,
  onOpenPoet,
  highlightVerseIndex = null,
  highlightTerm = null,
  onClose,
}: PoemReaderModalProps) {
  const { user } = useAuthSession();
  const canAdmin = isAdmin(user?.email);

  const [poem, setPoem] = useState<PoemFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fontIdx, setFontIdx] = useState<number>(2);
  const [copied, setCopied] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [showAllAnnotations, setShowAllAnnotations] = useState(false);
  const [expandedVerses, setExpandedVerses] = useState<Set<number>>(() => new Set());
  const highlightedVerseRef = useRef<HTMLDivElement | null>(null);

  // Admin R2 poem text editor state
  const [adminEditorOpen, setAdminEditorOpen] = useState(false);
  const [adminBodyDraft, setAdminBodyDraft] = useState('');
  const [adminLayoutDraft, setAdminLayoutDraft] = useState<PoemDisplayLayout>('hemistichs');
  const [adminBusy, setAdminBusy] = useState<'idle' | 'saving' | 'deleting'>('idle');
  const [adminNotice, setAdminNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  useBackToClose(true, onClose, { priority: 25, layerId: `poetry-poem-${poemId}` });

  const formatAdminDiagnostic = useCallback((err: unknown): string => {
    if (err instanceof PoetryApiError) {
      if (
        err.status === 429 ||
        err.status === 403 ||
        err.code === 'aldiwan_fulltext_quota_exceeded'
      ) {
        return `HTTP ${err.status} (${err.code || 'quota_exceeded'}): تم بلوغ الحد اليومي المؤقت لنصوص API الكاملة. أي قصيدة محفوظة في R2 تعمل دون استهلاك الحصة.`;
      }
      if (err.status === 503 || err.code === 'aldiwan_key_missing') {
        return `HTTP 503 (${err.code || 'key_missing'}): مفتاح المصدر غير مفعّل في الخادم حالياً.`;
      }
      return `HTTP ${err.status}${err.code ? ` (${err.code})` : ''}: تعذر جلب النص الكامل من الخادم.`;
    }
    return err instanceof Error && err.message
      ? `Network/Client error: ${err.message}`
      : 'تعذر تحميل نص القصيدة الكامل حالياً.';
  }, []);

  const loadFullPoem = useCallback(
    async (signal?: AbortSignal, options?: { bypassCache?: boolean }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchPoemFullText(
          poemId,
          signal,
          {
            title: initialPoem?.title,
            poetName: initialPoem?.poetName,
            eraName: initialPoem?.eraName,
            excerpt: initialPoem?.excerpt,
          },
          options,
        );
        if (signal?.aborted) return;
        setPoem({
          ...res,
          title: res.title || initialPoem?.title || 'قصيدة',
          poetName: res.poetName || initialPoem?.poetName || 'شاعر عربي',
          poetId: res.poetId || initialPoem?.poetId,
          eraName: res.eraName || initialPoem?.eraName,
          meterName: res.meterName || initialPoem?.meterName,
          rhymeName: res.rhymeName || initialPoem?.rhymeName,
        });
      } catch (err) {
        if (!signal?.aborted) {
          setError(
            canAdmin
              ? formatAdminDiagnostic(err)
              : 'تعذر تحميل المحتوى حالياً، يرجى المحاولة مرة أخرى.',
          );
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [poemId, initialPoem, canAdmin, formatAdminDiagnostic],
  );

  useEffect(() => {
    setAdminEditorOpen(false);
    setAdminNotice(null);
    const controller = new AbortController();
    void loadFullPoem(controller.signal);
    return () => controller.abort();
  }, [loadFullPoem]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const title = poem?.title || initialPoem?.title || 'قصيدة';
  const poetName = poem?.poetName || initialPoem?.poetName || '';
  const poetId = poem?.poetId || initialPoem?.poetId;
  const eraName = sanitizeDisplayEraName(poem?.eraName || initialPoem?.eraName);
  const meterName = poem?.meterName || initialPoem?.meterName;
  const rhymeName = poem?.rhymeName || initialPoem?.rhymeName;
  const subMeter = poem?.subMeter || initialPoem?.subMeter;
  const theme = poem?.theme || initialPoem?.theme;

  const annotationsByVerse = useMemo(() => {
    const map = new Map<number, { sharh?: string; vocab?: string; irab?: string }>();
    for (const item of poem?.sharh || []) {
      const cur = map.get(item.verseIndex) || {};
      cur.sharh = item.text;
      map.set(item.verseIndex, cur);
    }
    for (const item of poem?.vocab || []) {
      const cur = map.get(item.verseIndex) || {};
      cur.vocab = item.text;
      map.set(item.verseIndex, cur);
    }
    for (const item of poem?.irab || []) {
      const cur = map.get(item.verseIndex) || {};
      cur.irab = item.text;
      map.set(item.verseIndex, cur);
    }
    return map;
  }, [poem?.sharh, poem?.vocab, poem?.irab]);

  const hasAnnotations = annotationsByVerse.size > 0;

  useEffect(() => {
    setShowAllAnnotations(false);
    setExpandedVerses(new Set());
  }, [poemId]);

  useEffect(() => {
    if (loading || highlightVerseIndex === null || highlightVerseIndex === undefined) return;
    const timer = window.setTimeout(() => {
      highlightedVerseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loading, highlightVerseIndex, poemId]);

  const toggleVerseAnnotation = useCallback((idx: number) => {
    setExpandedVerses((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }, []);

  const renderVerseLine = useCallback(
    (line: string, isTargetVerse: boolean) => {
      if (!isTargetVerse || !highlightTerm) return line;
      const segments = buildArabicHighlightSegments(line, highlightTerm);
      return segments.map((seg, i) =>
        seg.matched ? (
          <mark
            key={i}
            className="rounded px-1 py-0.5 bg-amber-400/28 text-amber-100 ring-1 ring-amber-300/45"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      );
    },
    [highlightTerm],
  );
  const body = useMemo(
    () => sanitizePoemVersesForDisplay(poem?.body || '', title, poetName),
    [poem?.body, title, poetName],
  );
  const layout = poem?.displayLayout || 'hemistichs';
  const fontSizePx = FONT_STEPS[fontIdx] ?? 21;

  const hemistichPairs = useMemo(
    () => (layout === 'hemistichs' && body ? parseHemistichPairs(body) : []),
    [layout, body],
  );

  const stanzas = useMemo(
    () => (layout !== 'hemistichs' && body ? parseStanzas(body) : []),
    [layout, body],
  );

  const handleCopy = async () => {
    if (!body) return;
    const textToCopy = `${title}\n${poetName ? `— ${poetName}\n\n` : '\n'}${body}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSaveClick = () => {
    const excerpt =
      poem?.excerpt ||
      initialPoem?.excerpt ||
      body
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 2)
        .join(' · ')
        .slice(0, 220);

    onToggleSave({
      id: poemId,
      title,
      poetId,
      poetName: poetName || 'شاعر عربي',
      eraName,
      meterName,
      rhymeName,
      excerpt,
      displayLayout: layout,
    });
  };

  const handleToggleAdminEditor = () => {
    setAdminNotice(null);
    if (!adminEditorOpen) {
      setAdminBodyDraft(poem?.body || initialPoem?.excerpt || '');
      setAdminLayoutDraft(poem?.displayLayout || initialPoem?.displayLayout || 'hemistichs');
    }
    setAdminEditorOpen((v) => !v);
  };

  const handleAdminSavePoem = async () => {
    if (!canAdmin || !user?.email || adminBusy !== 'idle') return;
    const trimmedBody = adminBodyDraft.trim();
    if (!trimmedBody) {
      setAdminNotice({ kind: 'error', text: 'يرجى إدخال نص القصيدة قبل الحفظ في R2.' });
      return;
    }
    setAdminBusy('saving');
    setAdminNotice(null);
    try {
      const saved = await saveAdminPoemToCloudCache(
        poemId,
        {
          title,
          poetName: poetName || 'شاعر عربي',
          eraName,
          meterName,
          rhymeName,
          body: trimmedBody,
          displayLayout: adminLayoutDraft,
        },
        user.email,
      );
      setPoem({
        ...saved,
        title: saved.title || title,
        poetName: saved.poetName || poetName || 'شاعر عربي',
        poetId: saved.poetId || poetId,
        eraName: saved.eraName || eraName,
        meterName: saved.meterName || meterName,
        rhymeName: saved.rhymeName || rhymeName,
      });
      setError(null);
      setAdminNotice({
        kind: 'success',
        text: 'تم حفظ نص القصيدة في أرشيف R2 الدائم وتحديث القارئ بنجاح.',
      });
    } catch (err) {
      const msg =
        err instanceof PoetryApiError
          ? `تعذر حفظ النص في R2 (رمز الخطأ: ${err.status}).`
          : 'تعذر حفظ النص في R2 حالياً.';
      setAdminNotice({ kind: 'error', text: msg });
    } finally {
      setAdminBusy('idle');
    }
  };

  const handleAdminDeletePoemCache = async () => {
    if (!canAdmin || !user?.email || adminBusy !== 'idle') return;
    setAdminBusy('deleting');
    setAdminNotice(null);
    try {
      await deleteAdminPoemFromCloudCache(poemId, user.email);
      setAdminNotice({
        kind: 'success',
        text: 'تم حذف نسخة القصيدة من كاش R2 بنجاح.',
      });
    } catch (err) {
      const msg =
        err instanceof PoetryApiError
          ? `تعذر حذف نسخة R2 (رمز الخطأ: ${err.status}).`
          : 'تعذر حذف نسخة R2 حالياً.';
      setAdminNotice({ kind: 'error', text: msg });
    } finally {
      setAdminBusy('idle');
    }
  };

  const handleAudioPresetCached = useCallback((preset: ResolvedPoemAudioPreset) => {
    setPoem((prev) => {
      if (!prev) return prev;
      const current = prev.cachedAudioPresets ?? [];
      if (current.includes(preset)) return prev;
      return { ...prev, cachedAudioPresets: [...current, preset] };
    });
  }, []);

  const handleAudioPresetDeleted = useCallback((preset: ResolvedPoemAudioPreset) => {
    setPoem((prev) => {
      if (!prev) return prev;
      const current = prev.cachedAudioPresets ?? [];
      return { ...prev, cachedAudioPresets: current.filter((p) => p !== preset) };
    });
  }, []);

  const isSupportedPoemId =
    /^[a-zA-Z0-9_-]{1,64}$/.test(poemId.trim()) && !poemId.includes('..');
  const availableExcerpt = (initialPoem?.excerpt || '').trim();

  return (
    <div
      dir="rtl"
      lang="ar"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9700] bg-black/75 backdrop-blur-md flex items-center justify-center pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] px-2.5 sm:p-6 overflow-hidden"
    >
      <div className="relative w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-3xl bg-gradient-to-b from-[#17131e]/98 via-[#110e17]/98 to-[#0b0910]/98 border border-amber-200/20 shadow-[0_32px_100px_rgba(0,0,0,0.75)] overflow-hidden">
        {/* Subtle gold top hairline */}
        <div
          className="h-[1px] w-full bg-gradient-to-l from-transparent via-amber-300/45 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Reader Toolbar */}
        <header className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-white/[0.08] bg-black/25 shrink-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 overflow-x-auto no-scrollbar">
            {/* Font size steppers */}
            <div
              className="inline-flex items-center rounded-xl bg-white/[0.04] border border-white/10 p-0.5"
              role="group"
              aria-label="حجم الخط"
            >
              <button
                type="button"
                disabled={fontIdx <= 0}
                onClick={() => setFontIdx((i) => Math.max(0, i - 1))}
                aria-label="تصغير الخط"
                title="تصغير الخط"
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-stone-200 hover:bg-white/10 disabled:opacity-35 cursor-pointer transition whitespace-nowrap"
              >
                A-
              </button>
              <span className="px-1.5 text-[11px] text-stone-400 tabular-nums select-none">
                {fontSizePx}
              </span>
              <button
                type="button"
                disabled={fontIdx >= FONT_STEPS.length - 1}
                onClick={() => setFontIdx((i) => Math.min(FONT_STEPS.length - 1, i + 1))}
                aria-label="تكبير الخط"
                title="تكبير الخط"
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-stone-200 hover:bg-white/10 disabled:opacity-35 cursor-pointer transition whitespace-nowrap"
              >
                A+
              </button>
            </div>

            {/* Copy button */}
            <button
              type="button"
              disabled={!body}
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] disabled:opacity-40 border border-white/10 text-xs font-semibold text-stone-200 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check size={14} className="text-amber-300" aria-hidden="true" />
                  <span className="text-amber-200">تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
                  <span className="hidden sm:inline">نسخ القصيدة</span>
                </>
              )}
            </button>

            {/* Save / Favorite button */}
            <button
              type="button"
              onClick={handleSaveClick}
              aria-pressed={isSaved}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                isSaved
                  ? 'bg-amber-400/20 border-amber-300/45 text-amber-200'
                  : 'bg-white/[0.05] hover:bg-white/[0.11] border-white/10 text-stone-200'
              }`}
            >
              {isSaved ? (
                <>
                  <BookmarkCheck size={14} aria-hidden="true" />
                  <span className="hidden sm:inline">محفوظة</span>
                </>
              ) : (
                <>
                  <Bookmark size={14} aria-hidden="true" />
                  <span className="hidden sm:inline">حفظ</span>
                </>
              )}
            </button>

            {/* Quick Log / Custom List button */}
            <button
              type="button"
              onClick={() => setQuickLogOpen(true)}
              aria-label="إضافة إلى السجل أو قائمة مخصصة"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition whitespace-nowrap shrink-0 bg-amber-400/15 hover:bg-amber-400/25 border-amber-300/35 text-amber-200"
            >
              <ListPlus size={14} aria-hidden="true" />
              <span className="hidden sm:inline">+ قائمة</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القارئ"
            className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-stone-200 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Editorial Sheet */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-12 pt-7 sm:pt-10 pb-[max(2.5rem,env(safe-area-inset-bottom,0px))]">
          {/* Poem Header */}
          <div className="text-center max-w-2xl mx-auto space-y-2.5 pb-6 border-b border-amber-200/12">
            <h1
              className="text-2xl sm:text-3xl font-bold text-[#f8f4ec] leading-relaxed"
              style={{ fontFamily: ARABIC_SERIF, textWrap: 'balance' }}
            >
              {title}
            </h1>

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-stone-400">
              {poetName &&
                (poetId && onOpenPoet ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPoet(poetId, poetName);
                    }}
                    className="text-amber-300/95 hover:text-amber-200 font-medium cursor-pointer transition"
                    style={{ fontFamily: ARABIC_SERIF }}
                  >
                    {poetName}
                  </button>
                ) : (
                  <span
                    className="text-amber-300/95 font-medium"
                    style={{ fontFamily: ARABIC_SERIF }}
                  >
                    {poetName}
                  </span>
                ))}
              {eraName && (
                <>
                  <span aria-hidden="true" className="text-stone-600">
                    ·
                  </span>
                  <span>{eraName}</span>
                </>
              )}
              {meterName && (
                <>
                  <span aria-hidden="true" className="text-stone-600">
                    ·
                  </span>
                  <span>بحر {meterName}</span>
                </>
              )}
              {subMeter && (
                <>
                  <span aria-hidden="true" className="text-stone-600">
                    ·
                  </span>
                  <span>{subMeter}</span>
                </>
              )}
              {rhymeName && (
                <>
                  <span aria-hidden="true" className="text-stone-600">
                    ·
                  </span>
                  <span>قافية {rhymeName}</span>
                </>
              )}
              {theme && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/12 border border-amber-300/25 text-amber-200/95 text-[11px]">
                  {theme}
                </span>
              )}
            </div>

            {hasAnnotations && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllAnnotations((v) => !v)}
                  aria-pressed={showAllAnnotations}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                    showAllAnnotations
                      ? 'bg-amber-400/20 border-amber-300/45 text-amber-100'
                      : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-stone-300'
                  }`}
                >
                  <BookOpen size={13} aria-hidden="true" />
                  <span>{showAllAnnotations ? 'إخفاء الشرح والمفردات' : 'إظهار الشرح والمفردات'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Arabic Poetry Audio Recitation Studio Bar */}
          {isSupportedPoemId && (
            <PoemAudioPlayer
              poemId={poemId.trim()}
              title={title}
              poetName={poetName}
              eraName={eraName}
              excerpt={poem?.excerpt || initialPoem?.excerpt}
              disabled={loading || !body}
              cachedAudioPresets={poem?.cachedAudioPresets}
              onAudioPresetCached={handleAudioPresetCached}
              onAudioPresetDeleted={handleAudioPresetDeleted}
            />
          )}

          {/* Admin-Only R2 Poem Text Archive Control & Technical Diagnostics */}
          {canAdmin && isSupportedPoemId && (
            <div className="max-w-2xl mx-auto mt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={handleToggleAdminEditor}
                  aria-expanded={adminEditorOpen}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11.5px] font-semibold cursor-pointer transition ${
                    adminEditorOpen
                      ? 'bg-amber-400/20 border-amber-300/45 text-amber-100'
                      : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-stone-300'
                  }`}
                >
                  <Shield size={12} className="text-amber-300" aria-hidden="true" />
                  <Edit3 size={12} aria-hidden="true" />
                  <span>تعديل / حفظ نص القصيدة في R2 (Admin)</span>
                </button>

                {poem?._nl_meta && (
                  <span
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/10 text-[11px] text-stone-400 tabular-nums"
                  >
                    <span>
                      Source: {poem._nl_meta.provider} · Cache: {poem._nl_meta.cacheTier}
                    </span>
                    {poem._nl_meta.enrichedFields.length > 0 && (
                      <span className="text-amber-200/80">
                        · Enriched: {poem._nl_meta.enrichedFields.join(', ')}
                      </span>
                    )}
                  </span>
                )}
              </div>

              {error && (
                <div className="rounded-xl bg-amber-400/[0.07] border border-amber-300/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-right">
                  <div className="flex items-start gap-2 text-xs text-amber-100/95 min-w-0 flex-1">
                    <AlertCircle size={14} className="text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed">{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadFullPoem(undefined, { bypassCache: true })}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-[11px] font-semibold text-amber-200 cursor-pointer transition shrink-0"
                  >
                    <RefreshCw size={12} aria-hidden="true" />
                    <span>إعادة الجلب</span>
                  </button>
                </div>
              )}

              {adminEditorOpen && (
                <div className="mt-2.5 rounded-2xl bg-black/35 border border-amber-200/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`admin-poem-body-${poemId}`}
                      className="text-xs font-semibold text-amber-200"
                    >
                      النص الكامل للقصيدة (يُحفظ دائماً في R2)
                    </label>
                    <div className="inline-flex items-center gap-1.5">
                      <span className="text-[11px] text-stone-400">التنسيق:</span>
                      <select
                        value={adminLayoutDraft}
                        onChange={(e) =>
                          setAdminLayoutDraft(e.target.value as PoemDisplayLayout)
                        }
                        aria-label="تنسيق عرض القصيدة"
                        className="min-h-[44px] sm:min-h-0 rounded-lg bg-[#16121d] border border-white/15 px-2 py-1 text-base sm:text-[11.5px] text-stone-100 focus:border-amber-300/50 focus:outline-none"
                      >
                        <option value="hemistichs">أشطر متقابلة (hemistichs)</option>
                        <option value="lines">أسطر شعرية (lines)</option>
                        <option value="stanzas">مقاطع (stanzas)</option>
                      </select>
                    </div>
                  </div>

                  <textarea
                    id={`admin-poem-body-${poemId}`}
                    rows={8}
                    value={adminBodyDraft}
                    onChange={(e) => setAdminBodyDraft(e.target.value)}
                    placeholder="ألصق أبيات القصيدة هنا (كل شطر في سطر منفصل لتنسيق hemistichs)..."
                    className="w-full rounded-xl bg-[#110e17] border border-white/10 focus:border-amber-300/45 focus:outline-none px-3.5 py-2.5 text-base sm:text-sm text-[#f8f4ec] placeholder:text-stone-500 leading-relaxed resize-y"
                    style={{ fontFamily: ARABIC_SERIF }}
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={adminBusy !== 'idle'}
                      onClick={() => void handleAdminSavePoem()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 disabled:opacity-45 border border-amber-300/40 text-xs font-semibold text-amber-100 cursor-pointer transition"
                    >
                      {adminBusy === 'saving' ? (
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Save size={13} aria-hidden="true" />
                      )}
                      <span>حفظ في R2 وتحديث القارئ</span>
                    </button>

                    <button
                      type="button"
                      disabled={adminBusy !== 'idle'}
                      onClick={() => void handleAdminDeletePoemCache()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 border border-rose-400/35 text-xs font-semibold text-rose-200 cursor-pointer transition"
                    >
                      {adminBusy === 'deleting' ? (
                        <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 size={13} aria-hidden="true" />
                      )}
                      <span>حذف نص R2</span>
                    </button>
                  </div>

                  {adminNotice && (
                    <p
                      className={`text-xs font-medium ${
                        adminNotice.kind === 'success' ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {adminNotice.text}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Poem Body */}
          <div className="py-8 max-w-3xl mx-auto">
            {loading ? (
              <div className="space-y-4 py-6">
                {Array.from({ length: 7 }).map((_, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-10"
                  >
                    <div className="h-5 rounded bg-white/[0.05] animate-pulse" />
                    <div className="h-5 rounded bg-white/[0.04] animate-pulse" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="max-w-xl mx-auto text-center py-3 space-y-4">
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => void loadFullPoem(undefined, { bypassCache: true })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-amber-300/25 bg-amber-500/10 text-amber-200/90 hover:bg-amber-500/20 transition cursor-pointer"
                  >
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>أعد المحاولة لاحقاً</span>
                  </button>
                </div>

                {availableExcerpt && (
                  <p
                    className="text-[#f3ede0] leading-loose whitespace-pre-line text-center pt-1"
                    style={{ fontFamily: ARABIC_SERIF, fontSize: `${Math.max(18, fontSizePx - 1)}px` }}
                  >
                    {availableExcerpt}
                  </p>
                )}
              </div>
            ) : !body ? (
              <p className="text-center text-sm text-stone-400 py-10">
                نص هذه القصيدة غير متوفر حالياً.
              </p>
            ) : layout === 'hemistichs' ? (
              <div
                className="space-y-5 sm:space-y-4"
                style={{
                  fontFamily: ARABIC_SERIF,
                  fontSize: `${fontSizePx}px`,
                  lineHeight: 2.05,
                }}
              >
                {hemistichPairs.map((pair, idx) => {
                  const isHighlighted = highlightVerseIndex === idx;
                  const note = annotationsByVerse.get(idx);
                  const noteOpen = Boolean(note && (showAllAnnotations || expandedVerses.has(idx)));
                  return (
                    <div
                      key={idx}
                      ref={isHighlighted ? highlightedVerseRef : undefined}
                      className={`rounded-2xl transition ${
                        isHighlighted
                          ? 'bg-amber-400/[0.09] border border-amber-300/40 px-4 py-3 -mx-4'
                          : ''
                      }`}
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1 sm:gap-x-10 text-[#f8f4ec]">
                        <p className="text-right">{renderVerseLine(pair.right, isHighlighted)}</p>
                        {pair.left && (
                          <p className="text-left sm:text-left pr-6 sm:pr-0 text-[#f3ede0]">
                            {renderVerseLine(pair.left, isHighlighted)}
                          </p>
                        )}
                      </div>

                      {note && !showAllAnnotations && (
                        <div className="mt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => toggleVerseAnnotation(idx)}
                            className="text-[11px] font-sans text-amber-300/80 hover:text-amber-200 cursor-pointer transition"
                          >
                            {noteOpen ? 'إخفاء الشرح' : 'عرض الشرح'}
                          </button>
                        </div>
                      )}

                      {noteOpen && note && (
                        <div
                          className="mt-2 rounded-xl bg-black/35 border border-amber-200/15 px-3.5 py-2.5 text-xs font-sans text-stone-300 leading-relaxed space-y-1.5"
                          style={{ lineHeight: 1.75 }}
                        >
                          {note.sharh && (
                            <p>
                              <span className="text-amber-300 font-semibold ml-1.5">الشرح:</span>
                              {note.sharh}
                            </p>
                          )}
                          {note.vocab && (
                            <p>
                              <span className="text-amber-300 font-semibold ml-1.5">المفردات:</span>
                              {note.vocab}
                            </p>
                          )}
                          {note.irab && (
                            <p>
                              <span className="text-amber-300 font-semibold ml-1.5">الإعراب:</span>
                              {note.irab}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                className="space-y-6 max-w-2xl mx-auto text-[#f8f4ec]"
                style={{
                  fontFamily: ARABIC_SERIF,
                  fontSize: `${fontSizePx}px`,
                  lineHeight: 2.05,
                }}
              >
                {stanzas.map((stanza, sIdx) => (
                  <div key={sIdx} className="space-y-1.5 text-center sm:text-right">
                    {stanza.map((line, lIdx) => (
                      <p key={lIdx}>{line}</p>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <QuickLogSheet
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        item={{
          category: 'poetry',
          itemId: poemId,
          title,
          subtitle: poetName || undefined,
          metadata: {
            poetId,
            poetName,
            eraName,
            meterName,
          },
        }}
      />
    </div>
  );
}
