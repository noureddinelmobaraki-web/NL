/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoetCard
 * - Lazily resolves the poet's 5-tier portrait ONLY when the card enters the viewport,
 *   using a 220ms dwell debounce before triggering on-demand AI generation so fast
 *   scrolling never wastes Workers AI quota.
 * - Enforces global URL deduplication so two poets never display the same image.
 */

import { memo, useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { usePoetPortrait } from '../hooks/usePoetPortrait';
import { sanitizeDisplayEraName } from '../services/arabicSearchNormalizer';
import type { PoetItem, WikiPoetInfo } from '../types/poetry.types';
import { PoetMedallion } from './PoetMedallion';

const ARABIC_SERIF = "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

let sharedPoetObserver: IntersectionObserver | null = null;
const poetVisibilityCallbacks = new Map<Element, () => void>();

function observePoetCardOnce(el: Element, onVisible: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    onVisible();
    return () => {};
  }
  if (!sharedPoetObserver) {
    sharedPoetObserver = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const cb = poetVisibilityCallbacks.get(entry.target);
          poetVisibilityCallbacks.delete(entry.target);
          obs.unobserve(entry.target);
          if (poetVisibilityCallbacks.size === 0) {
            obs.disconnect();
            sharedPoetObserver = null;
          }
          cb?.();
        }
      },
      { rootMargin: '180px' },
    );
  }
  poetVisibilityCallbacks.set(el, onVisible);
  sharedPoetObserver.observe(el);

  return () => {
    poetVisibilityCallbacks.delete(el);
    sharedPoetObserver?.unobserve(el);
    if (poetVisibilityCallbacks.size === 0 && sharedPoetObserver) {
      sharedPoetObserver.disconnect();
      sharedPoetObserver = null;
    }
  };
}

export interface PoetCardProps {
  poet: PoetItem;
  onSelect: (poet: PoetItem, wiki?: WikiPoetInfo | null) => void;
}

export const PoetCard = memo(function PoetCard({ poet, onSelect }: PoetCardProps) {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || inView) return undefined;
    return observePoetCardOnce(el, () => setInView(true));
  }, [inView]);

  const { wiki, portraitUrl, isGenerating } = usePoetPortrait({
    poetId: poet.id,
    poetName: poet.name,
    eraName: poet.eraName,
    wikiSlug: poet.wikiSlug,
    portraitKey: poet.portraitKey,
    enabled: inView,
    dwellMs: 220,
  });

  return (
    <button
      ref={cardRef}
      type="button"
      onClick={() => onSelect(poet, wiki)}
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 96px' }}
      className="wl-poet-card group relative overflow-hidden text-right w-full rounded-2xl bg-white/[0.038] hover:bg-amber-400/[0.075] border border-amber-200/14 hover:border-amber-300/42 shadow-[inset_0_1px_0_rgba(251,191,36,0.08),0_10px_28px_rgba(0,0,0,0.28)] hover:shadow-[inset_0_1px_0_rgba(251,191,36,0.18),0_16px_36px_rgba(0,0,0,0.44)] p-4 transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 cursor-pointer flex items-center gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/65"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-l from-transparent via-amber-300/0 to-transparent transition-opacity duration-200 group-hover:via-amber-300/55"
      />
      <div className="shrink-0 rounded-full p-[2px] ring-1 ring-amber-300/30 group-hover:ring-amber-300/70 bg-gradient-to-br from-amber-300/25 via-transparent to-amber-500/20 transition-[box-shadow] duration-200">
        <PoetMedallion
          name={poet.name}
          eraName={poet.eraName}
          portraitUrl={portraitUrl}
          isGenerating={isGenerating}
          size="card"
        />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <h3
          className="text-[18px] font-semibold tracking-[0.01em] text-[#faf5eb] group-hover:text-amber-200 transition-colors leading-snug truncate"
          style={{ fontFamily: ARABIC_SERIF }}
        >
          {poet.name}
        </h3>
        <div className="flex items-center gap-2 text-xs text-stone-300/75 truncate">
          {sanitizeDisplayEraName(poet.eraName) && (
            <span className="truncate text-amber-100/75 group-hover:text-amber-100/95 transition-colors">
              {sanitizeDisplayEraName(poet.eraName)}
            </span>
          )}
          {sanitizeDisplayEraName(poet.eraName) && poet.poemsCount !== undefined && (
            <span aria-hidden="true" className="text-amber-200/35">
              ·
            </span>
          )}
          {poet.poemsCount !== undefined && (
            <span className="tabular-nums shrink-0 text-stone-400 group-hover:text-stone-200 transition-colors">
              {poet.poemsCount.toLocaleString('en-US')} قصيدة
            </span>
          )}
        </div>
      </div>

      <ChevronLeft
        size={16}
        className="shrink-0 text-stone-500 group-hover:text-amber-300 transition-transform duration-200 group-hover:-translate-x-0.5"
        aria-hidden="true"
      />
    </button>
  );
});
