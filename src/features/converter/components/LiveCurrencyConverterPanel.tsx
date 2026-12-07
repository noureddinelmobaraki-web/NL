/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * LiveCurrencyConverterPanel (`/converter` -> محوّل العملات الحي)
 * - Default: USD -> MAD
 * - 150+ currencies (Frankfurter v2 + open.er-api.com 6h cache)
 * - 1-click Swap, Quick Pair Presets, & Multi-Currency Table
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Coins, RefreshCw } from 'lucide-react';
import {
  fetchLiveCurrencyRates,
  formatCurrencyOptionLabel,
  getCurrencyShortNameAr,
  sortCurrencyCodes,
  type CurrencyRatesSnapshot,
} from '../services/currencyRatesService';

const QUICK_PAIR_PRESETS: Array<{ from: string; to: string; label: string }> = [
  { from: 'USD', to: 'MAD', label: 'USD ↔ MAD' },
  { from: 'EUR', to: 'MAD', label: 'EUR ↔ MAD' },
  { from: 'SAR', to: 'MAD', label: 'SAR ↔ MAD' },
  { from: 'GBP', to: 'MAD', label: 'GBP ↔ MAD' },
  { from: 'AED', to: 'MAD', label: 'AED ↔ MAD' },
];

const TABLE_COMPARE_CODES = ['MAD', 'USD', 'EUR', 'GBP', 'SAR', 'AED'] as const;

export function LiveCurrencyConverterPanel() {
  const [amountInput, setAmountInput] = useState<string>('100');
  const [fromCurrency, setFromCurrency] = useState<string>('USD');
  const [toCurrency, setToCurrency] = useState<string>('MAD');
  const [snapshot, setSnapshot] = useState<CurrencyRatesSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState<number>(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);
    fetchLiveCurrencyRates(fromCurrency, {
      forceRefresh: refreshNonce > 0,
      signal: controller.signal,
    })
      .then((snap) => {
        if (!controller.signal.aborted) {
          setSnapshot(snap);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErrorMsg('تعذر تحديث أسعار الصرف حالياً. يرجى المحاولة بعد قليل.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [fromCurrency, refreshNonce]);

  const numericAmount = useMemo(() => {
    const parsed = Number(amountInput.replace(/,/g, '.'));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [amountInput]);

  const currencyCodes = useMemo(() => {
    if (!snapshot) return ['MAD', 'USD', 'EUR', 'GBP', 'SAR', 'AED'];
    return sortCurrencyCodes(Object.keys(snapshot.rates));
  }, [snapshot]);

  const unitRate = useMemo(() => {
    if (!snapshot) return null;
    const rate = snapshot.rates[toCurrency];
    return typeof rate === 'number' && Number.isFinite(rate) ? rate : null;
  }, [snapshot, toCurrency]);

  const convertedAmount = useMemo(() => {
    if (unitRate === null) return null;
    return numericAmount * unitRate;
  }, [numericAmount, unitRate]);

  const handleSwap = useCallback(() => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  }, [fromCurrency, toCurrency]);

  const handleSelectPreset = useCallback((from: string, to: string) => {
    setFromCurrency((prevFrom) => {
      if (prevFrom === from && toCurrency === to) {
        setToCurrency(from);
        return to;
      }
      setToCurrency(to);
      return from;
    });
  }, [toCurrency]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-white/15 bg-[#09090b] p-5 sm:p-6 space-y-5">
        {/* Header & Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05]">
              <Coins className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">محوّل العملات الحي (+150 عملة)</h2>
              <p className="text-xs text-zinc-400">
                أسعار صرف محدثة لحظياً للدرهم المغربي والدولار واليورو والعملات العالمية
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/30 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث الأسعار</span>
          </button>
        </div>

        {/* Quick Pair Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-400">أزواج سريعة:</span>
          {QUICK_PAIR_PRESETS.map((preset) => {
            const active =
              (fromCurrency === preset.from && toCurrency === preset.to) ||
              (fromCurrency === preset.to && toCurrency === preset.from);
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleSelectPreset(preset.from, preset.to)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-white bg-white text-black'
                    : 'border-white/15 bg-white/[0.04] text-zinc-200 hover:border-white/30 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Main Conversion Inputs */}
        <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1.1fr_1.4fr_auto_1.4fr]">
          <div>
            <label htmlFor="nl-fx-amount" className="mb-1.5 block text-xs font-medium text-zinc-300">
              المبلغ
            </label>
            <input
              id="nl-fx-amount"
              type="number"
              min="0"
              step="any"
              dir="ltr"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black px-3.5 py-2.5 text-sm font-bold text-white tabular-nums outline-none transition focus:border-white/45"
              placeholder="100"
            />
          </div>

          <div>
            <label htmlFor="nl-fx-from" className="mb-1.5 block text-xs font-medium text-zinc-300">
              من عملة
            </label>
            <select
              id="nl-fx-from"
              value={fromCurrency}
              onChange={(e) => setFromCurrency(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black px-3 py-2.5 text-sm text-white outline-none transition focus:border-white/45"
            >
              {currencyCodes.map((code) => (
                <option key={code} value={code}>
                  {formatCurrencyOptionLabel(code)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="تبديل العملتين"
            title="تبديل العملتين"
            className="inline-flex h-[42px] w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] px-3 text-white transition hover:bg-white hover:text-black md:w-[46px]"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>

          <div>
            <label htmlFor="nl-fx-to" className="mb-1.5 block text-xs font-medium text-zinc-300">
              إلى عملة
            </label>
            <select
              id="nl-fx-to"
              value={toCurrency}
              onChange={(e) => setToCurrency(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black px-3 py-2.5 text-sm text-white outline-none transition focus:border-white/45"
            >
              {currencyCodes.map((code) => (
                <option key={code} value={code}>
                  {formatCurrencyOptionLabel(code)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg ? (
          <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {errorMsg}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-black/70 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <div className="text-xs text-zinc-400 tabular-nums">
                  {numericAmount.toLocaleString('en-US', { maximumFractionDigits: 4 })}{' '}
                  {getCurrencyShortNameAr(fromCurrency)} ({fromCurrency}) =
                </div>
                <div className="mt-1 text-2xl font-extrabold text-white tabular-nums sm:text-3xl">
                  {convertedAmount !== null
                    ? `${convertedAmount.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })} ${toCurrency}`
                    : loading
                      ? 'جاري الحساب...'
                      : '—'}
                </div>
                <div className="mt-1 text-xs text-emerald-300 tabular-nums">
                  {unitRate !== null
                    ? `1 ${fromCurrency} = ${unitRate.toFixed(4)} ${toCurrency}`
                    : ''}
                </div>
              </div>

              {snapshot && (
                <div className="text-left text-[11px] text-zinc-400 space-y-0.5">
                  <div>المصدر: {snapshot.source}</div>
                  <div className="tabular-nums">التحديث: {snapshot.date}</div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Quick Multi-Currency Table */}
      {snapshot && (
        <section className="rounded-2xl border border-white/15 bg-[#09090b] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              جدول التحويل السريع ({numericAmount.toLocaleString('en-US')} {fromCurrency})
            </h3>
            <span className="text-[11px] text-zinc-400 tabular-nums">
              {currencyCodes.length} عملة مدعومة
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {TABLE_COMPARE_CODES.map((code) => {
              const rate = snapshot.rates[code];
              const value = typeof rate === 'number' ? numericAmount * rate : null;
              const isSelectedTarget = code === toCurrency;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setToCurrency(code)}
                  className={`rounded-xl border p-3 text-right transition ${
                    isSelectedTarget
                      ? 'border-white/45 bg-white/[0.08]'
                      : 'border-white/10 bg-black/50 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-zinc-200">
                    <span>{code}</span>
                    {typeof rate === 'number' && (
                      <span className="text-[10px] font-normal text-zinc-400 tabular-nums">
                        ×{rate.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-sm font-extrabold text-white tabular-nums">
                    {value !== null
                      ? value.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : '—'}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-zinc-400">
                    {getCurrencyShortNameAr(code)}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
