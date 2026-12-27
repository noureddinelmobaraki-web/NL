/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * NameInVerseModal
 * - Interactive modal for "اسمك في بيت شعر" (Find your name in classical Arabic poetry).
 * - Uses safe React highlight segments (pure React JSX spans) and deep-links
 *   directly into PoemReaderModal at the exact matched verse.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Copy, Loader2, Search, Sparkles, X } from 'lucide-react';
import { useBackToClose } from '../../../hooks/useBackToClose';
import { buildArabicHighlightSegments } from '../services/arabicSearchNormalizer';
import {
  NAME_IN_VERSE_QUICK_SAMPLES,
  findNameInVerse,
  type NameInVerseResult,
} from '../services/nameInVerseService';

const ARABIC_SERIF = "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

export interface NameInVerseModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPoem: (hit: NameInVerseResult, searchedName: string) => void;
}

function HighlightedArabicText({ text, query }: { text: string; query: string }) {
  const segments = buildArabicHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.matched ? (
          <mark
            key={idx}
            className="rounded px-1 py-0.5 bg-amber-400/28 text-amber-100 ring-1 ring-amber-300/40"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </>
  );
}

export function NameInVerseModal({ open, onClose, onOpenPoem }: NameInVerseModalProps) {
  const [inputValue, setInputValue] = useState('');
  const [searchedName, setSearchedName] = useState('');
  const [results, setResults] = useState<NameInVerseResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useBackToClose(open, onClose, { priority: 24, layerId: 'poetry-name-in-verse' });

  useEffect(() => {
    if (!open) return undefined;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const runLookup = useCallback(async (raw: string) => {
    const clean = raw.trim();
    if (clean.length < 2) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setInputValue(clean);
    setSearchedName(clean);
    setLoading(true);
    setHasSearched(true);

    try {
      const hits = await findNameInVerse(clean, controller.signal);
      if (!controller.signal.aborted) {
        setResults(hits);
      }
    } catch {
      if (!controller.signal.aborted) {
        setResults([]);
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup(inputValue);
  };

  const handleCopyVerse = async (hit: NameInVerseResult, key: string) => {
    const formatted = `${hit.sadr}\n${hit.ajuz}\n— ${hit.poetName}${hit.title ? ` (${hit.title})` : ''}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!open) return null;

  return (
    <div
      dir="rtl"
      lang="ar"
      role="dialog"
      aria-modal="true"
      aria-label="اسمك في بيت شعر"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[9650] bg-black/75 backdrop-blur-md flex items-center justify-center pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] px-2.5 sm:p-6 overflow-hidden"
    >
      <div className="relative w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-3xl bg-gradient-to-b from-[#17131e]/98 via-[#110e17]/98 to-[#0b0910]/98 border border-amber-200/20 shadow-[0_32px_100px_rgba(0,0,0,0.75)] overflow-hidden">
        <div
          className="h-[1px] w-full bg-gradient-to-l from-transparent via-amber-300/50 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Header */}
        <header className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-white/[0.08] bg-black/25 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-9 w-9 rounded-xl bg-amber-400/15 border border-amber-300/35 flex items-center justify-center text-amber-300 shrink-0">
              <Sparkles size={17} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                className="text-lg sm:text-xl font-bold text-[#f8f4ec] leading-tight truncate"
                style={{ fontFamily: ARABIC_SERIF }}
              >
                اسمك في بيت شعر
              </h2>
              <p className="text-[11.5px] text-stone-400 truncate">
                اكتب أي اسم عربي ليظهر لك فوراً في أجمل أبيات التراث الشعري
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة اسمك في بيت شعر"
            className="h-10 w-10 sm:h-9 sm:w-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-stone-200 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>

        {/* Search Input + Quick Samples */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.07] bg-white/[0.015] space-y-3 shrink-0">
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search
                size={15}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="اكتب اسماً عربياً مثل: نور الدين، علي، سلمى، ليلى..."
                aria-label="اكتب الاسم للبحث عنه في أبيات الشعر"
                className="w-full min-h-[44px] rounded-xl bg-white/[0.05] focus:bg-white/[0.09] border border-white/12 focus:border-amber-300/50 pr-10 pl-3 py-2 text-base sm:text-sm text-[#f8f4ec] placeholder:text-stone-500 outline-none transition"
              />
            </div>
            <button
              type="submit"
              disabled={loading || inputValue.trim().length < 2}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 sm:px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-stone-950 text-xs sm:text-sm font-bold cursor-pointer transition whitespace-nowrap shrink-0"
            >
              {loading ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={15} aria-hidden="true" />
              )}
              <span>ابحث</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-stone-500 ml-1">جرّب سريعاً:</span>
            {NAME_IN_VERSE_QUICK_SAMPLES.map((sample) => {
              const active = searchedName === sample;
              return (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void runLookup(sample)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition border ${
                    active
                      ? 'bg-amber-400/20 border-amber-300/50 text-amber-100'
                      : 'bg-white/[0.04] hover:bg-amber-400/12 border-white/10 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                  }`}
                >
                  {sample}
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-3.5">
          {loading ? (
            <div className="space-y-3 py-4">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-5 space-y-3 animate-pulse"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="h-5 rounded bg-white/[0.06]" />
                    <div className="h-5 rounded bg-white/[0.05]" />
                  </div>
                  <div className="h-3.5 w-1/3 rounded bg-white/[0.05]" />
                </div>
              ))}
            </div>
          ) : !hasSearched ? (
            <div className="text-center py-10 space-y-2">
              <p
                className="text-lg text-amber-100/90"
                style={{ fontFamily: ARABIC_SERIF }}
              >
                اكتشف حضور اسمك في روائع الشعر العربي
              </p>
              <p className="text-xs text-stone-400 max-w-md mx-auto leading-relaxed">
                أدخل اسمك أو اختر اسماً من المقترحات أعلاه لعرض أبرز الأبيات المضبوطة بالشكل مع إمكانية نسخ البيت أو فتح القصيدة كاملة.
              </p>
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <p className="text-sm font-semibold text-stone-200">
                لم نجد بيتاً مطابقاً لاسم «{searchedName}» في الفهرس الحالي.
              </p>
              <p className="text-xs text-stone-400">
                جرّب كتابة الاسم بدون ألقاب أو بالصيغة العربية الشائعة.
              </p>
            </div>
          ) : (
            results.map((hit, idx) => {
              const cardKey = `${hit.poemId}:${hit.verseIndex}:${idx}`;
              const isCopied = copiedKey === cardKey;
              return (
                <article
                  key={cardKey}
                  className="rounded-2xl bg-white/[0.038] hover:bg-amber-400/[0.055] border border-amber-200/15 hover:border-amber-300/35 p-4 sm:p-5 space-y-3.5 transition"
                >
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 sm:gap-x-8 text-lg sm:text-[20px] text-[#faf5eb] leading-[2.05]"
                    style={{ fontFamily: ARABIC_SERIF }}
                  >
                    <p className="text-right">
                      <HighlightedArabicText text={hit.sadr} query={searchedName} />
                    </p>
                    <p className="text-left pr-6 sm:pr-0 text-[#f3ede0]">
                      <HighlightedArabicText text={hit.ajuz} query={searchedName} />
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-amber-200/10 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5 text-stone-400 min-w-0">
                      <span
                        className="text-amber-300/95 font-semibold"
                        style={{ fontFamily: ARABIC_SERIF }}
                      >
                        {hit.poetName}
                      </span>
                      {hit.eraName && (
                        <>
                          <span aria-hidden="true" className="text-stone-600">
                            ·
                          </span>
                          <span>{hit.eraName}</span>
                        </>
                      )}
                      {hit.title && (
                        <>
                          <span aria-hidden="true" className="text-stone-600">
                            ·
                          </span>
                          <span className="truncate max-w-[220px] text-stone-300/85">
                            {hit.title}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyVerse(hit, cardKey)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11.5px] font-semibold text-stone-200 cursor-pointer transition"
                      >
                        {isCopied ? (
                          <>
                            <Check size={13} className="text-amber-300" aria-hidden="true" />
                            <span className="text-amber-200">تم النسخ</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} aria-hidden="true" />
                            <span>نسخ البيت</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenPoem(hit, searchedName)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/18 hover:bg-amber-400/28 border border-amber-300/40 text-[11.5px] font-semibold text-amber-100 cursor-pointer transition"
                      >
                        <BookOpen size={13} aria-hidden="true" />
                        <span>فتح القصيدة كاملة</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
