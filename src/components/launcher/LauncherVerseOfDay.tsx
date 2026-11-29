/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * LauncherVerseOfDay
 * - Ultra-minimalist, whisper-thin transparent glass veil on the Launcher Home idle screen.
 * - Renders ONLY the daily Arabic verse in guillemets and the poet's name beneath it.
 * - Smoothly fades and lifts out whenever any Launcher category/branch expands.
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

  const formattedVerse = quote.text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('  ·  ');

  const handleOpen = () => {
    if (!visible) return;
    introAudioController.fadeOut(450);
    openPoetry();
    setTheme('midnight');
    setLoaded(true);
  };

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-[14] bottom-[max(46px,calc(40px+env(safe-area-inset-bottom)))] max-w-[min(90vw,560px)] w-max transition-all duration-300 ease-out ${
        visible
          ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
          : 'opacity-0 -translate-y-2 scale-[0.98] pointer-events-none'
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
        className="bg-black/15 hover:bg-black/25 backdrop-blur-md border border-white/[0.08] hover:border-amber-200/25 rounded-2xl px-5 py-3 text-center cursor-pointer select-none transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
      >
        <p
          className="text-[14.5px] sm:text-[16px] text-white/90 font-normal tracking-normal [text-shadow:0_1px_10px_rgba(0,0,0,0.65)]"
          style={{
            fontFamily: ARABIC_EDITORIAL_SERIF,
            lineHeight: 1.85,
          }}
        >
          « {formattedVerse} »
        </p>
        <p
          className="mt-1 text-[11.5px] sm:text-[12.5px] text-white/60 [text-shadow:0_1px_8px_rgba(0,0,0,0.55)]"
          style={{ fontFamily: ARABIC_EDITORIAL_SERIF }}
        >
          — {quote.poetName}
        </p>
      </div>
    </div>
  );
}
