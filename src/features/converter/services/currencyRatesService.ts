/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Live Currency Exchange Service (`/converter`)
 * - 100% Free, Zero-Key APIs:
 *   Primary: Frankfurter v2 (api.frankfurter.dev/v2/rates?base={BASE})
 *   Fallback / Extended 160+ Currencies (incl. MAD, SAR, AED): open.er-api.com/v6/latest/{BASE}
 * - 6-hour localStorage cache (`nl_fx_cache_{BASE}`)
 */

export interface CurrencyRatesSnapshot {
  base: string;
  date: string;
  source: 'Frankfurter v2 (ECB)' | 'ExchangeRate Open API';
  cachedAt: number;
  rates: Record<string, number>;
}

const FX_CACHE_PREFIX = 'nl_fx_cache_';
const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export const PRIORITY_CURRENCIES = [
  'MAD',
  'USD',
  'EUR',
  'GBP',
  'SAR',
  'AED',
  'EGP',
  'QAR',
  'KWD',
  'CAD',
  'CHF',
  'JPY',
  'TRY',
] as const;

export const CURRENCY_NAMES_AR: Record<string, string> = {
  MAD: 'الدرهم المغربي',
  USD: 'الدولار الأمريكي',
  EUR: 'اليورو الأوروبي',
  GBP: 'الجنيه الإسترليني',
  SAR: 'الريال السعودي',
  AED: 'الدرهم الإماراتي',
  EGP: 'الجنيه المصري',
  QAR: 'الريال القطري',
  KWD: 'الدينار الكويتي',
  BHD: 'الدينار البحريني',
  OMR: 'الريال العماني',
  JOD: 'الدينار الأردني',
  TND: 'الدينار التونسي',
  DZD: 'الدينار الجزائري',
  CAD: 'الدولار الكندي',
  AUD: 'الدولار الأسترالي',
  CHF: 'الفرنك السويسري',
  JPY: 'الين الياباني',
  CNY: 'اليوان الصيني',
  TRY: 'الليرة التركية',
  INR: 'الروبية الهندية',
  BRL: 'الريال البرازيلي',
  KRW: 'الوون الكوري',
};

let arDisplayNames: Intl.DisplayNames | null = null;
function getCurrencyDisplayName(code: string): string {
  const upper = code.toUpperCase();
  if (CURRENCY_NAMES_AR[upper]) return CURRENCY_NAMES_AR[upper];
  try {
    if (!arDisplayNames && typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      arDisplayNames = new Intl.DisplayNames(['ar', 'en'], { type: 'currency' });
    }
    const resolved = arDisplayNames?.of(upper);
    if (resolved && resolved !== upper) return resolved;
  } catch {
    // Fallback cleanly to ISO code
  }
  return upper;
}

export function formatCurrencyOptionLabel(code: string): string {
  const upper = code.toUpperCase();
  const name = getCurrencyDisplayName(upper);
  return name === upper ? upper : `${upper} — ${name}`;
}

export function getCurrencyShortNameAr(code: string): string {
  return getCurrencyDisplayName(code);
}

function readCachedRates(base: string): CurrencyRatesSnapshot | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(`${FX_CACHE_PREFIX}${base}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CurrencyRatesSnapshot>;
    if (
      !parsed ||
      typeof parsed.cachedAt !== 'number' ||
      !parsed.rates ||
      typeof parsed.rates !== 'object'
    ) {
      return null;
    }
    if (Date.now() - parsed.cachedAt > FX_CACHE_TTL_MS) {
      return null;
    }
    return {
      base: String(parsed.base || base).toUpperCase(),
      date: String(parsed.date || ''),
      source:
        parsed.source === 'Frankfurter v2 (ECB)'
          ? 'Frankfurter v2 (ECB)'
          : 'ExchangeRate Open API',
      cachedAt: parsed.cachedAt,
      rates: parsed.rates,
    };
  } catch {
    return null;
  }
}

function writeCachedRates(snapshot: CurrencyRatesSnapshot): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`${FX_CACHE_PREFIX}${snapshot.base}`, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

async function fetchFromFrankfurterV2(
  base: string,
  signal?: AbortSignal,
): Promise<{ date: string; rates: Record<string, number> } | null> {
  const res = await fetch(
    `https://api.frankfurter.dev/v2/rates?base=${encodeURIComponent(base)}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    },
  );
  if (!res.ok) return null;
  const json: unknown = await res.json();

  const rates: Record<string, number> = { [base]: 1 };
  let date = '';

  if (Array.isArray(json)) {
    for (const entry of json) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const quote = String(rec.quote || '').trim().toUpperCase();
      const rate = Number(rec.rate);
      if (quote && Number.isFinite(rate) && rate > 0) {
        rates[quote] = rate;
      }
      if (!date && typeof rec.date === 'string') {
        date = rec.date;
      }
    }
  } else if (json && typeof json === 'object') {
    const rec = json as Record<string, unknown>;
    if (typeof rec.date === 'string') date = rec.date;
    if (rec.rates && typeof rec.rates === 'object') {
      for (const [k, v] of Object.entries(rec.rates as Record<string, unknown>)) {
        const rate = Number(v);
        if (k && Number.isFinite(rate) && rate > 0) {
          rates[k.toUpperCase()] = rate;
        }
      }
    }
  }

  return Object.keys(rates).length > 1 ? { date: date || new Date().toISOString().slice(0, 10), rates } : null;
}

async function fetchFromOpenErApi(
  base: string,
  signal?: AbortSignal,
): Promise<{ date: string; rates: Record<string, number> } | null> {
  const res = await fetch(
    `https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    },
  );
  if (!res.ok) return null;
  const json = (await res.json()) as {
    result?: string;
    time_last_update_utc?: string;
    rates?: Record<string, number>;
  };
  if (!json?.rates || typeof json.rates !== 'object') return null;
  const rates: Record<string, number> = { [base]: 1 };
  for (const [k, v] of Object.entries(json.rates)) {
    const n = Number(v);
    if (k && Number.isFinite(n) && n > 0) {
      rates[k.toUpperCase()] = n;
    }
  }
  let dateStr = new Date().toISOString().slice(0, 10);
  if (json.time_last_update_utc) {
    const parsedMs = Date.parse(json.time_last_update_utc);
    if (Number.isFinite(parsedMs)) {
      dateStr = new Date(parsedMs).toISOString().slice(0, 10);
    }
  }
  return Object.keys(rates).length > 1 ? { date: dateStr, rates } : null;
}

export async function fetchLiveCurrencyRates(
  rawBase = 'USD',
  options?: { forceRefresh?: boolean; signal?: AbortSignal },
): Promise<CurrencyRatesSnapshot> {
  const base = rawBase.trim().toUpperCase() || 'USD';
  if (!options?.forceRefresh) {
    const cached = readCachedRates(base);
    if (cached && cached.rates.MAD) {
      return cached;
    }
  }

  let frankfurterData: { date: string; rates: Record<string, number> } | null = null;
  try {
    frankfurterData = await fetchFromFrankfurterV2(base, options?.signal);
  } catch (err) {
    if (options?.signal?.aborted) throw err;
  }

  // If Frankfurter v2 succeeds AND already includes MAD/SAR/AED, return directly.
  if (
    frankfurterData &&
    frankfurterData.rates.MAD &&
    frankfurterData.rates.SAR &&
    frankfurterData.rates.AED
  ) {
    const snap: CurrencyRatesSnapshot = {
      base,
      date: frankfurterData.date,
      source: 'Frankfurter v2 (ECB)',
      cachedAt: Date.now(),
      rates: frankfurterData.rates,
    };
    writeCachedRates(snap);
    return snap;
  }

  // Query open.er-api.com for 160+ currencies (guaranteed MAD/SAR/AED + Frankfurter ECB precision merged when present)
  let openErData: { date: string; rates: Record<string, number> } | null = null;
  try {
    openErData = await fetchFromOpenErApi(base, options?.signal);
  } catch (err) {
    if (options?.signal?.aborted) throw err;
  }

  if (openErData) {
    const mergedRates = frankfurterData
      ? { ...openErData.rates, ...frankfurterData.rates, [base]: 1 }
      : openErData.rates;
    const snap: CurrencyRatesSnapshot = {
      base,
      date: frankfurterData?.date || openErData.date,
      source: frankfurterData ? 'Frankfurter v2 (ECB)' : 'ExchangeRate Open API',
      cachedAt: Date.now(),
      rates: mergedRates,
    };
    writeCachedRates(snap);
    return snap;
  }

  if (frankfurterData) {
    const snap: CurrencyRatesSnapshot = {
      base,
      date: frankfurterData.date,
      source: 'Frankfurter v2 (ECB)',
      cachedAt: Date.now(),
      rates: frankfurterData.rates,
    };
    writeCachedRates(snap);
    return snap;
  }

  throw new Error('fx_providers_unavailable');
}

export function sortCurrencyCodes(codes: string[]): string[] {
  const priorityOrder = new Map<string, number>(
    PRIORITY_CURRENCIES.map((c, idx) => [c, idx]),
  );
  return [...new Set(codes.map((c) => c.toUpperCase()))].sort((a, b) => {
    const pa = priorityOrder.get(a);
    const pb = priorityOrder.get(b);
    if (pa !== undefined && pb !== undefined) return pa - pb;
    if (pa !== undefined) return -1;
    if (pb !== undefined) return 1;
    return a.localeCompare(b);
  });
}
