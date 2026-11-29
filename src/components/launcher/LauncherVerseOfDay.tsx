/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * LauncherVerseOfDay
 * - Golden calligraphic Liquid Glass quote-capsule floating in the Launcher Home idle negative space.
 * - Desktop (>=768px): anchored at right-center empty space, clear of left Launcher pills and top-right auth controls.
 * - Mobile (<768px): centered cleanly above the bottom audio hint.
 * - Smoothly fades and scales out whenever any Launcher category/branch expands.
 * - Clicking opens the Arabic Poetry Sanctuary directly.
 */

import { useEffect, useState } from 'react';
import { useAppContext } from '../../context/AppContext';
import { introAudioController } from '../../audio/introAudioController';
import { fetchQuoteOfDay } from '../../features/poetry/services/poetryApiClient';
import type { PoetryQuote } from '../../features/poetry/types/poetry.types';

export interface LauncherVerseOfDayProps {
  visible: boolean;
}

const ARABIC_EDITORIAL_SERIF =
  "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

export function LauncherVerseOfDay({ visible }: LauncherVerseOfDayProps) {
  const { openPoetry, setTheme, setLoaded } = useAppContext();
  const [quote, setQuote] = useState<PoetryQuote | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    void fetchQuoteOfDay(controller.signal).then((res) => {
      if (mounted) setQuote(res);
    });
    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  if (!quote) return null;

  const verseLines = quote.text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const formattedVerse =
    verseLines.length <= 2 ? verseLines.join('\n') : verseLines.slice(0, 2).join('\n');

  const handleOpen = () => {
    if (!visible) return;
    introAudioController.fadeOut(450);
    openPoetry();
    setTheme('midnight');
    setLoaded(true);
  };

  return (
    <div
      className={`fixed z-[14] left-1/2 -translate-x-1/2 bottom-[max(46px,calc(40px+env(safe-area-inset-bottom)))] max-w-[min(90vw,560px)] w-max md:right-[6vw] lg:right-[9vw] md:top-1/2 md:-translate-y-1/2 md:bottom-auto md:left-auto md:translate-x-0 md:max-w-[520px] transition-all duration-300 ease-out ${
        visible
          ? 'opacity-100 scale-100 pointer-events-auto'
          : 'opacity-0 scale-95 pointer-events-none'
      }`}
      aria-hidden={!visible}
    >
      <div
        role="button"
        tabIndex={visible ? 0 : -1}
        dir="rtl"
        lang="ar"
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpen();
          }
        }}
        className="group relative bg-black/[0.28] hover:bg-black/[0.38] backdrop-blur-xl border border-amber-200/25 hover:border-amber-200/45 rounded-[26px] shadow-[0_18px_48px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] px-6 py-4 sm:px-8 sm:py-5 text-center cursor-pointer select-none transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
      >
        {/* Top-Right Floating Frosted-Glass Quote Bubble */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-4 -right-3.5 w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center bg-white/[0.12] backdrop-blur-xl border border-amber-200/35 shadow-[0_8px_22px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] text-[#f5d061] text-2xl sm:text-[26px] pt-2 leading-none transition-transform duration-200 group-hover:scale-105"
          style={{ fontFamily: ARABIC_EDITORIAL_SERIF }}
        >
          “
        </span>

        {/* Bottom-Left Floating Frosted-Glass Quote Bubble */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-4 -left-3.5 w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center bg-white/[0.12] backdrop-blur-xl border border-amber-200/35 shadow-[0_8px_22px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] text-[#f5d061] text-2xl sm:text-[26px] pt-2 leading-none transition-transform duration-200 group-hover:scale-105"
          style={{ fontFamily: ARABIC_EDITORIAL_SERIF }}
        >
          ”
        </span>

        {/* Subtle top specular glass sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-200/45 to-transparent"
        />

        <p
          className="text-[1.05rem] sm:text-[1.15rem] lg:text-[1.35rem] font-semibold text-[#f5d061] whitespace-pre-line tracking-normal [text-shadow:0_2px_14px_rgba(0,0,0,0.85),0_0_20px_rgba(245,208,97,0.28)]"
          style={{
            fontFamily: ARABIC_EDITORIAL_SERIF,
            lineHeight: 1.9,
          }}
        >
          {formattedVerse}
        </p>

        <p
          className="mt-2 text-xs sm:text-sm text-[#f5d061]/80 tracking-wide [text-shadow:0_1px_10px_rgba(0,0,0,0.75)]"
          style={{ fontFamily: ARABIC_EDITORIAL_SERIF }}
        >
          — {quote.poetName}
        </p>
      </div>
    </div>
  );
}
