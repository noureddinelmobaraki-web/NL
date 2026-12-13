/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * LiveCurrencyConverterPanel (`/converter` -> Currency)
 * - Default: USD -> MAD
 * - 150+ currencies (Frankfurter v2 + open.er-api.com 6h cache)
 * - 1-click Swap, Quick Pair Presets, & Multi-Currency Table
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowsClockwise, ArrowsLeftRight } from '@phosphor-icons/react';
import {
  fetchLiveCurrencyRates,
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

let enDisplayNames: Intl.DisplayNames | null = null;
function getCurrencyNameEn(code: string): string {
  const upper = code.toUpperCase();
  try {
    if (!enDisplayNames && typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      enDisplayNames = new Intl.DisplayNames(['en'], { type: 'currency' });
    }
    const resolved = enDisplayNames?.of(upper);
    if (resolved && resolved !== upper) return resolved;
  } catch {
    // ignore
  }
  return upper;
}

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
          setErrorMsg('Unable to fetch exchange rates right now.');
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

  const handleSelectPreset = useCallback(
    (from: string, to: string) => {
      setFromCurrency((prevFrom) => {
        if (prevFrom === from && toCurrency === to) {
          setToCurrency(from);
          return to;
        }
        setToCurrency(to);
        return from;
      });
    },
    [toCurrency]
  );

  return (
    <div className="w-full space-y-5 bg-white">
      {/* Quick Pairs + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_PAIR_PRESETS.map((preset) => {
            const active =
              (fromCurrency === preset.from && toCurrency === preset.to) ||
              (fromCurrency === preset.to && toCurrency === preset.from);
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleSelectPreset(preset.from, preset.to)}
                className={`cf-keycap cf-keycap--sm ${active ? 'is-active' : ''}`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setRefreshNonce((n) => n + 1)}
          disabled={loading}
          className="cf-keycap cf-keycap--sm"
        >
          <ArrowsClockwise size={14} className={loading ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Main Inputs */}
      <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1.1fr_1.4fr_auto_1.4fr]">
        <div>
          <label htmlFor="nl-fx-amount" className="cf-mono-label mb-1 block">
            Amount
          </label>
          <input
            id="nl-fx-amount"
            type="number"
            min="0"
            step="any"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="cf-input tabular-nums font-semibold"
            placeholder="100"
          />
        </div>

        <div>
          <label htmlFor="nl-fx-from" className="cf-mono-label mb-1 block">
            From
          </label>
          <select
            id="nl-fx-from"
            value={fromCurrency}
            onChange={(e) => setFromCurrency(e.target.value)}
            className="cf-select"
          >
            {currencyCodes.map((code) => (
              <option key={code} value={code}>
                {code} — {getCurrencyNameEn(code)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleSwap}
          aria-label="Swap currencies"
          className="cf-keycap !w-full md:!w-11"
        >
          <ArrowsLeftRight size={15} weight="bold" />
        </button>

        <div>
          <label htmlFor="nl-fx-to" className="cf-mono-label mb-1 block">
            To
          </label>
          <select
            id="nl-fx-to"
            value={toCurrency}
            onChange={(e) => setToCurrency(e.target.value)}
            className="cf-select"
          >
            {currencyCodes.map((code) => (
              <option key={code} value={code}>
                {code} — {getCurrencyNameEn(code)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Conversion Result */}
      {errorMsg ? (
        <div className="cf-banner cf-banner--error">{errorMsg}</div>
      ) : (
        <div className="rounded-md border border-[#E5E7EB] bg-[#FAFAFA] p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <div className="font-mono text-xs text-[#6B7280] tabular-nums">
                {numericAmount.toLocaleString('en-US', { maximumFractionDigits: 4 })} {fromCurrency} =
              </div>
              <div className="mt-1 text-2xl font-bold text-[#111111] tabular-nums sm:text-3xl">
                {convertedAmount !== null
                  ? `${convertedAmount.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} ${toCurrency}`
                  : loading
                    ? 'Loading...'
                    : '—'}
              </div>
              {unitRate !== null && (
                <div className="mt-1 font-mono text-xs text-[#52525B] tabular-nums">
                  1 {fromCurrency} = {unitRate.toFixed(4)} {toCurrency}
                </div>
              )}
            </div>

            {snapshot && (
              <div className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                {snapshot.source} · {snapshot.date}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Attached-Tile Quick Multi-Currency Grid */}
      {snapshot && (
        <div className="nlc-tile-grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {TABLE_COMPARE_CODES.map((code) => {
            const rate = snapshot.rates[code];
            const value = typeof rate === 'number' ? numericAmount * rate : null;
            const isSelectedTarget = code === toCurrency;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setToCurrency(code)}
                className={`nlc-tile !gap-1.5 ${isSelectedTarget ? 'is-selected' : ''}`}
              >
                <div className="flex w-full items-center justify-between font-mono text-xs font-semibold">
                  <span>{code}</span>
                  {typeof rate === 'number' && (
                    <span className="nlc-tile-sub tabular-nums">×{rate.toFixed(2)}</span>
                  )}
                </div>
                <div className="text-sm font-bold tabular-nums">
                  {value !== null
                    ? value.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    : '—'}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
