/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { describe, expect, it } from 'vitest';
import {
  MUSHAF_COVER_FILE,
  MUSHAF_HERO_LAYOUT_ID,
  TAFSIR_BOOKS_CATALOG,
  getBookCoverUrls,
} from '../constants/quranBooksCatalog';
import {
  QURAN_HIZB_META,
  QURAN_JUZ_META,
  QURAN_SURAH_META,
  TOTAL_MUSHAF_PAGES,
  TOTAL_QURAN_AYAHS,
  clampMushafPage,
  getHizbForPage,
  getJuzForPage,
  getSpreadForPage,
  getSurahByNumber,
  getSurahForPage,
  toArabicIndicDigits,
} from '../constants/quranSurahMeta';
import { PlayTokenLock, trimSilenceEnd } from '../hooks/useQuranAudioEngine';
import { calculateKhatmahPercentage } from '../hooks/useQuranKhatmahProgress';
import { parseTajweedText } from '../services/quranApiClient';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';

describe('Quran Mushaf Feature Suite', () => {
  it('enforces zero-overlap playback via PlayTokenLock & AbortController', () => {
    const lock = new PlayTokenLock();

    const first = lock.acquire();
    expect(lock.isCurrent(first.token, first.signal)).toBe(true);
    expect(first.signal.aborted).toBe(false);

    // Rapid second acquisition immediately invalidates & aborts the first
    const second = lock.acquire();
    expect(second.token).toBeGreaterThan(first.token);
    expect(first.signal.aborted).toBe(true);
    expect(lock.isCurrent(first.token, first.signal)).toBe(false);
    expect(lock.isCurrent(second.token, second.signal)).toBe(true);

    // Rapid third acquisition invalidates the second
    const third = lock.acquire();
    expect(second.signal.aborted).toBe(true);
    expect(lock.isCurrent(second.token, second.signal)).toBe(false);
    expect(lock.isCurrent(third.token, third.signal)).toBe(true);

    // Global stop invalidates all active tokens
    lock.invalidateAll();
    expect(third.signal.aborted).toBe(true);
    expect(lock.isCurrent(third.token, third.signal)).toBe(false);
  });

  it('trims trailing silence from AudioBuffer while preserving 25ms natural breath tail', () => {
    const sampleRate = 1000;
    const samples = new Float32Array(1000); // 1.0s total
    for (let i = 0; i < 600; i += 1) {
      samples[i] = 0.25; // audible until 0.6s, trailing silence from 0.6s..1.0s
    }
    const mockBuffer = {
      length: samples.length,
      sampleRate,
      duration: 1.0,
      getChannelData: () => samples,
    } as unknown as AudioBuffer;

    const trimmed = trimSilenceEnd(mockBuffer);
    expect(trimmed).toBeCloseTo(0.625, 3);
    expect(trimmed).toBeLessThan(mockBuffer.duration);
  });

  it('computes 604-page Madani spread pairs and clamps page bounds accurately', () => {
    expect(TOTAL_MUSHAF_PAGES).toBe(604);
    expect(clampMushafPage(0)).toBe(1);
    expect(clampMushafPage(-12)).toBe(1);
    expect(clampMushafPage(999)).toBe(604);
    expect(clampMushafPage(Number.NaN)).toBe(1);

    expect(getSpreadForPage(1)).toEqual({ rightPage: 1, leftPage: 2 });
    expect(getSpreadForPage(2)).toEqual({ rightPage: 1, leftPage: 2 });
    expect(getSpreadForPage(293)).toEqual({ rightPage: 293, leftPage: 294 });
    expect(getSpreadForPage(603)).toEqual({ rightPage: 603, leftPage: 604 });
    expect(getSpreadForPage(604)).toEqual({ rightPage: 603, leftPage: 604 });
  });

  it('calculates Khatmah completion percentages cleanly across boundaries', () => {
    expect(calculateKhatmahPercentage(1)).toBeGreaterThan(0);
    expect(calculateKhatmahPercentage(1)).toBeLessThan(1);
    expect(calculateKhatmahPercentage(302)).toBe(50);
    expect(calculateKhatmahPercentage(604)).toBe(100);
    expect(calculateKhatmahPercentage(999)).toBe(100);
  });

  it('maintains complete 114-Surah, 30-Juz, and 60-Hizb Madani metadata', () => {
    expect(QURAN_SURAH_META).toHaveLength(114);
    const ayahSum = QURAN_SURAH_META.reduce((acc, s) => acc + s.ayahCount, 0);
    expect(ayahSum).toBe(TOTAL_QURAN_AYAHS);
    expect(TOTAL_QURAN_AYAHS).toBe(6236);

    expect(QURAN_JUZ_META).toHaveLength(30);
    expect(QURAN_HIZB_META).toHaveLength(60);

    const kahf = getSurahByNumber(18);
    expect(kahf.arabicName).toBe('الكهف');
    expect(kahf.startPage).toBe(293);
    expect(kahf.ayahCount).toBe(110);

    expect(getSurahForPage(1).number).toBe(1);
    expect(getSurahForPage(293).number).toBe(18);
    expect(getJuzForPage(1).number).toBe(1);
    expect(getJuzForPage(604).number).toBe(30);
    expect(getHizbForPage(1).number).toBe(1);
    expect(getHizbForPage(604).number).toBe(60);

    expect(toArabicIndicDigits(604)).toBe('٦٠٤');
    expect(toArabicIndicDigits(18)).toBe('١٨');
  });

  it('parses AlQuran.cloud Tajweed bracket syntax cleanly into styled segments', () => {
    const sample = '[h:1[ٱ]لْحَمْدُ لِلَّهِ [g[إِنّ]َ [q[قَدْ]] خَلَقْنَا';
    const parsed = parseTajweedText(sample);

    expect(parsed.plainText).not.toContain('[');
    expect(parsed.plainText).not.toContain(']');
    expect(parsed.plainText).toBe('ٱلْحَمْدُ لِلَّهِ إِنَّ قَدْ خَلَقْنَا');

    const rules = parsed.segments.map((s) => s.rule);
    expect(rules).toContain('hamza');
    expect(rules).toContain('ghunnah');
    expect(rules).toContain('qalqalah');
    expect(rules).toContain('normal');
  });

  it('defines Mushaf hero layoutId and all 5 Classical Tafsir books with real CDN covers', () => {
    expect(MUSHAF_HERO_LAYOUT_ID).toBe('nl-quran-book-mushaf');
    expect(MUSHAF_COVER_FILE).toBe('quran.webp');
    expect(TAFSIR_BOOKS_CATALOG).toHaveLength(5);
    const layoutIds = new Set([
      MUSHAF_HERO_LAYOUT_ID,
      ...TAFSIR_BOOKS_CATALOG.map((b) => b.layoutId),
    ]);
    expect(layoutIds.size).toBe(6);

    const expectedFiles = new Set([
      'bn_katir.webp',
      'almaysir.webp',
      'asa3di.webp',
      'jalalin.webp',
      'tabari.webp',
    ]);
    for (const book of TAFSIR_BOOKS_CATALOG) {
      expect(expectedFiles.has(book.coverImageFile)).toBe(true);
      const urls = getBookCoverUrls(book.coverImageFile);
      expect(urls.primary).toBe(
        `https://noureddinelmobaraki-web.github.io/nl-audio-cdn/${book.coverImageFile}`,
      );
      expect(urls.fallback).toBe(
        `https://raw.githubusercontent.com/noureddinelmobaraki-web/nl-audio-cdn/main/${book.coverImageFile}`,
      );
    }
  });

  it('resolves /quran routing bidirectionally in nlRouter', () => {
    const route = parseNlLocation({ pathname: '/quran/', search: '', hash: '' });
    expect(route.page).toBe('quran');
    expect(buildNlUrl(route)).toBe('/quran');
  });
});
