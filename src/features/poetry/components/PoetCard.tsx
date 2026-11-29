/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoetCard
 * - Lazily fetches Arabic Wikipedia portrait + summary ONLY when the card enters the viewport.
 * - Falls back gracefully to a refined calligraphic Arabic initial emblem when Wikipedia has no image.
 */

import { memo, useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { fetchPoetWikiInfo } from '../services/poetryApiClient';
import type { PoetItem, WikiPoetInfo } from '../types/poetry.types';

const ARABIC_SERIF = "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

export interface PoetCardProps {
  poet: PoetItem;
  onSelect: (poet: PoetItem, wiki?: WikiPoetInfo | null) => void;
}

function getArabicInitial(name: string): string {
  const cleaned = name.replace(/^(أبو|ابو|ابن|أم|ام|ال)\s+/u, '').trim();
  const first = Array.from(cleaned || name)[0];
  return first || 'ش';
}

export const PoetCard = memo(function PoetCard({ poet, onSelect }: PoetCardProps) {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const [inView, setInView] = useState(false);
  const [wiki, setWiki] = useState<WikiPoetInfo | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || inView) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '180px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView]);

  useEffect(() => {
    if (!inView) return undefined;
    const controller = new AbortController();
    let active = true;
    void fetchPoetWikiInfo(poet.name, controller.signal).then((info) => {
      if (active) setWiki(info);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [inView, poet.name]);

  const showImg = Boolean(wiki?.thumbnail) && !imgFailed;
  const initial = getArabicInitial(poet.name);

  return (
    <button
      ref={cardRef}
      type="button"
      onClick={() => onSelect(poet, wiki)}
      className="group text-right w-full rounded-2xl bg-[#16131c]/70 hover:bg-[#1c1724]/90 border border-amber-200/[0.11] hover:border-amber-300/35 p-4 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer flex items-center gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
    >
      <div className="relative h-14 w-14 shrink-0 rounded-full overflow-hidden border border-amber-300/25 bg-gradient-to-br from-amber-500/20 via-[#1f1826] to-[#0f0d14] flex items-center justify-center shadow-inner">
        {showImg ? (
          <img
            src={wiki!.thumbnail!}
            alt={poet.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <span
            className="text-2xl text-amber-200/90 select-none leading-none"
            style={{ fontFamily: ARABIC_SERIF }}
            aria-hidden="true"
          >
            {initial}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <h3
          className="text-[17px] font-semibold text-[#f8f4ec] group-hover:text-amber-200 transition-colors truncate"
          style={{ fontFamily: ARABIC_SERIF }}
        >
          {poet.name}
        </h3>
        <div className="flex items-center gap-2 text-xs text-stone-400 truncate">
          {poet.eraName && <span className="truncate">{poet.eraName}</span>}
          {poet.eraName && poet.poemsCount !== undefined && (
            <span aria-hidden="true" className="text-stone-600">
              ·
            </span>
          )}
          {poet.poemsCount !== undefined && (
            <span className="tabular-nums shrink-0">
              {poet.poemsCount.toLocaleString('ar-EG')} قصيدة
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
