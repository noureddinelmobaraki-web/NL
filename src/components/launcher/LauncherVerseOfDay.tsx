/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * LauncherVerseOfDay
 * - Crystal-clear luminous frosted glass Arabic verse capsule floating in the Launcher Home idle negative space.
 * - Desktop (>=768px): anchored at right-center empty space (`right: clamp(4vw, 7vw, 110px); top: 50%`), clear of Launcher pills.
 * - Mobile (<768px): centered cleanly above the bottom audio hint.
 * - Smoothly fades and scales out whenever any Launcher category/branch expands.
 * - Includes an instant O(1) anti-repetition shuffle button (0ms click switching) without triggering navigation.
 * - Clicking the capsule opens the Arabic Poetry Sanctuary directly.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { introAudioController } from '../../audio/introAudioController';
import {
  CURATED_CLASSICAL_VERSES,
  fetchCleanQuotesPool,
  fetchQuoteOfDay,
  markQuoteAsRecentlyShown,
  nextRandomQuoteFromBag,
  sanitizeArabicVerseText,
} from '../../features/poetry/services/poetryApiClient';
import type { PoetryQuote } from '../../features/poetry/types/poetry.types';
import './launcher-verse.css';

export interface LauncherVerseOfDayProps {
  visible: boolean;
}

const ARABIC_EDITORIAL_SERIF =
  "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

export function LauncherVerseOfDay({ visible }: LauncherVerseOfDayProps) {
  const { openPoetry, setTheme, setLoaded } = useAppContext();
  const [quote, setQuote] = useState<PoetryQuote | null>(null);
  const [fadeKey, setFadeKey] = useState(0);
  const [spinCount, setSpinCount] = useState(0);

  const poolRef = useRef<PoetryQuote[]>([...CURATED_CLASSICAL_VERSES]);
  const userShuffledRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    void fetchQuoteOfDay(controller.signal).then((daily) => {
      if (!mounted || userShuffledRef.current) return;
      setQuote(daily);
      markQuoteAsRecentlyShown(daily, poolRef.current.length);
    });

    void fetchCleanQuotesPool(controller.signal).then((pool) => {
      if (!mounted) return;
      if (pool.length > 0) {
        poolRef.current = pool;
      }
    });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  const handleNextVerse = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.preventDefault();
      if (!visible) return;
      userShuffledRef.current = true;
      const next = nextRandomQuoteFromBag(poolRef.current, quote);
      setQuote(next);
      setFadeKey((k) => k + 1);
      setSpinCount((c) => c + 1);
    },
    [visible, quote],
  );

  const handleOpen = useCallback(() => {
    if (!visible) return;
    introAudioController.fadeOut(450);
    openPoetry();
    setTheme('midnight');
    setLoaded(true);
  }, [visible, openPoetry, setTheme, setLoaded]);

  if (!quote) return null;

  const verseLines = sanitizeArabicVerseText(quote.text)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const formattedVerse =
    verseLines.length <= 2 ? verseLines.join('\n') : verseLines.slice(0, 2).join('\n');

  return (
    <div className="nl-verse-anchor" aria-hidden={!visible}>
      <div
        className={`nl-verse-motion ${
          visible ? 'nl-verse-motion--visible' : 'nl-verse-motion--hidden'
        }`}
      >
        <div className="nl-verse-shell">
          {/* Luminous ambient specular bloom points behind the clear glass */}
          <span aria-hidden="true" className="nl-verse-bloom nl-verse-bloom--1" />
          <span aria-hidden="true" className="nl-verse-bloom nl-verse-bloom--2" />

          {/* Top-Right Floating Crystal-Clear Quote Badge */}
          <span
            aria-hidden="true"
            className="nl-verse-quote-badge -top-4 -right-3.5 w-9 h-9 sm:w-10 sm:h-10 text-2xl sm:text-[26px] pt-2 leading-none"
            style={{ fontFamily: ARABIC_EDITORIAL_SERIF }}
          >
            “
          </span>

          {/* Bottom-Left Floating Crystal-Clear Quote Badge */}
          <span
            aria-hidden="true"
            className="nl-verse-quote-badge -bottom-4 -left-3.5 w-9 h-9 sm:w-10 sm:h-10 text-2xl sm:text-[26px] pt-2 leading-none"
            style={{ fontFamily: ARABIC_EDITORIAL_SERIF }}
          >
            ”
          </span>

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
            className="nl-verse-glass-card px-11 py-4 sm:px-12 sm:py-5 text-center cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/70"
          >
            {/* Compact Crystal-Glass Next Verse Button (isolated from navigation) */}
            <button
              type="button"
              data-compact-touch="true"
              data-no-min="true"
              tabIndex={visible ? 0 : -1}
              onClick={handleNextVerse}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                }
              }}
              aria-label="بيت شعر آخر"
              title="بيت شعر آخر"
              className="nl-verse-shuffle-btn"
            >
              <RefreshCw
                size={13}
                strokeWidth={2.2}
                aria-hidden="true"
                className="transition-transform duration-500 ease-out"
                style={{ transform: `rotate(${spinCount * 360}deg)` }}
              />
            </button>

            {/* Subtle top crystal rim highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/55 to-transparent"
            />

            <div key={fadeKey} className="nl-verse-content">
              <p
                className="nl-verse-text text-[1.05rem] sm:text-[1.16rem] lg:text-[1.35rem] font-semibold tracking-normal"
                style={{ fontFamily: ARABIC_EDITORIAL_SERIF }}
              >
                {formattedVerse}
              </p>

              <p
                className="nl-verse-poet mt-2 text-xs sm:text-sm tracking-wide"
                style={{ fontFamily: ARABIC_EDITORIAL_SERIF }}
              >
                — {quote.poetName}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
