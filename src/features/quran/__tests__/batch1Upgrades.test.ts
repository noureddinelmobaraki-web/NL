import { afterEach, describe, expect, it, vi } from 'vitest';
import { routeSiteKnowledgeByQuery } from '../../../config/nlSiteKnowledge';
import {
  formatGiveawayExpiryAr,
  sanitizeHttpUrl,
} from '../../../components/Games/services/gamesRadarService';
import {
  computeNextPrayer,
  formatCompassCardinalAr,
} from '../services/prayerTimesService';
import { fetchLiveCurrencyRates } from '../../converter/services/currencyRatesService';

describe('Batch 1 Zero-Key Upgrades', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
  });

  it('sanitizes outbound game radar URLs and formats giveaway countdowns', () => {
    expect(sanitizeHttpUrl('https://www.cheapshark.com/redirect?dealID=abc')).toBe(
      'https://www.cheapshark.com/redirect?dealID=abc',
    );
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeHttpUrl('data:text/html,<script>')).toBe('');
    expect(formatGiveawayExpiryAr('N/A')).toBe('متاح لفترة محدودة');
  });

  it('computes next prayer countdown including after-Isha rollover and Qibla cardinal label', () => {
    const timings = {
      Fajr: '05:00',
      Sunrise: '06:30',
      Dhuhr: '13:15',
      Asr: '16:45',
      Maghrib: '19:30',
      Isha: '20:50',
    };

    const midday = new Date(2026, 4, 10, 12, 15, 0);
    const nextMid = computeNextPrayer(timings, midday);
    expect(nextMid.key).toBe('Dhuhr');
    expect(nextMid.formattedCountdown).toBe('01:00:00');

    const lateNight = new Date(2026, 4, 10, 23, 0, 0);
    const nextNight = computeNextPrayer(timings, lateNight);
    expect(nextNight.key).toBe('Fajr');
    expect(nextNight.formattedCountdown).toBe('06:00:00');

    expect(formatCompassCardinalAr(94.2)).toBe('شرق');
    expect(formatCompassCardinalAr(135)).toBe('جنوب شرق');
  });

  it('fetches Frankfurter v2 array rates and enriches MAD via open.er-api fallback when omitted', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.frankfurter.dev')) {
        return new Response(
          JSON.stringify([
            { date: '2026-12-06', base: 'USD', quote: 'EUR', rate: 0.92 },
            { date: '2026-12-06', base: 'USD', quote: 'GBP', rate: 0.79 },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          result: 'success',
          time_last_update_utc: 'Sun, 06 Dec 2026 00:00:01 +0000',
          rates: { MAD: 9.85, SAR: 3.75, AED: 3.67, EUR: 0.91 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const snap = await fetchLiveCurrencyRates('USD', { forceRefresh: true });
    expect(snap.base).toBe('USD');
    expect(snap.rates.EUR).toBe(0.92);
    expect(snap.rates.MAD).toBe(9.85);
    expect(snap.rates.SAR).toBe(3.75);
    expect(snap.source).toBe('Frankfurter v2 (ECB)');
  });

  it('routes /call AI site knowledge for games radar, quran prayer/qibla, and currency converter queries', () => {
    const gamesHits = routeSiteKnowledgeByQuery('فين كاين رادار مجانيات الألعاب والتخفيضات؟');
    expect(gamesHits.some((h) => h.id === 'nl_tv_and_games')).toBe(true);

    const quranHits = routeSiteKnowledgeByQuery('أين أجد مواقيت الصلاة واتجاه القبلة في المصحف؟');
    expect(quranHits.some((h) => h.id === 'culture_poetry_art_accounts')).toBe(true);

    const fxHits = routeSiteKnowledgeByQuery('كيف أحول العملات من الدولار إلى الدرهم المغربي؟');
    expect(fxHits.some((h) => h.id === 'creative_tools_media_design')).toBe(true);
  });
});
