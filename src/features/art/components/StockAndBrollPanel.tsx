/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stock & B-Roll Panel inside `/art`:
 * - Searches Unsplash, Pexels, and Pixabay via Worker `/api/stock/search`
 * - Graceful automatic fallback to curated Picsum photography if keys are unset
 * - Quick actions: Download, Send to `/design`, Remove Background (`/bg-re`), Save to Profile Favorites
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  BookmarkSimple,
  Check,
  CircleNotch,
  DownloadSimple,
  FilmStrip,
  Image as ImageIcon,
  Layout,
  MagnifyingGlass,
  Scissors,
} from '@phosphor-icons/react';
import { useAppActions } from '../../../context/AppContext';
import {
  STOCK_COLOR_OPTIONS,
  STOCK_ORIENTATION_OPTIONS,
  searchStockMedia,
  type StockMediaItem,
  type StockOrientation,
} from '../../../services/stockMediaClient';
import { fetchStockPhotography } from '../services/photographyClient';
import {
  setPendingBgReHandoff,
  setPendingDesignImageHandoff,
} from '../../sub/subHandoffStore';
import type { ArtMuseumPiece } from '../types/art.types';

export interface StockAndBrollPanelProps {
  externalQuery?: string;
  savedIds: Set<string>;
  onToggleSave: (piece: ArtMuseumPiece) => void;
}

const QUICK_TOPICS = [
  'Morocco Architecture',
  'Neon Cyberpunk',
  'Ocean Waves',
  'Desert Sunset',
  'Minimalist Studio',
  'Coffee Aesthetic',
  'Space Nebula',
  'Forest Mist',
];

export const StockAndBrollPanel: React.FC<StockAndBrollPanelProps> = ({
  externalQuery = '',
  savedIds,
  onToggleSave,
}) => {
  const { openBgRe, openDesignLab } = useAppActions();
  const [mediaMode, setMediaMode] = useState<'photo' | 'video'>('photo');
  const [searchInput, setSearchInput] = useState(externalQuery || '');
  const [activeQuery, setActiveQuery] = useState(externalQuery || 'cinematic nature');
  const [colorFilter, setColorFilter] = useState('');
  const [orientation, setOrientation] = useState<StockOrientation>('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<StockMediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (externalQuery.trim()) {
      setSearchInput(externalQuery);
      setActiveQuery(externalQuery.trim());
    }
  }, [externalQuery]);

  const loadItems = useCallback(
    async (targetPage: number, append: boolean, signal?: AbortSignal) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        if (mediaMode === 'photo') {
          const res = await fetchStockPhotography({
            query: activeQuery,
            color: colorFilter,
            orientation,
            page: targetPage,
            signal,
          });
          if (signal?.aborted) return;
          setUsedFallback(res.usedFallback);
          setItems((prev) => (append ? [...prev, ...res.items] : res.items));
        } else {
          const res = await searchStockMedia({
            type: 'video',
            q: activeQuery,
            orientation,
            page: targetPage,
            signal,
          });
          if (signal?.aborted) return;
          setUsedFallback(res.configuredProviders.length === 0);
          setItems((prev) => (append ? [...prev, ...res.items] : res.items));
        }
        setPage(targetPage);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [activeQuery, colorFilter, mediaMode, orientation],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadItems(1, false, controller.signal);
    return () => controller.abort();
  }, [loadItems]);

  const flashFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const handleDownload = async (item: StockMediaItem) => {
    setBusyActionId(`dl:${item.id}`);
    try {
      const res = await fetch(item.fullUrl);
      if (res.ok) {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        const ext = item.type === 'video' ? 'mp4' : 'jpg';
        a.download = `NL-stock-${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
        flashFeedback('High-resolution file download started.');
        return;
      }
    } catch {
      // Fallback anchor link
    } finally {
      setBusyActionId(null);
    }
    const a = document.createElement('a');
    a.href = item.fullUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const handleSendToDesign = (item: StockMediaItem) => {
    setPendingDesignImageHandoff({
      src: item.fullUrl,
      name: item.title || `Stock ${item.provider}`,
      width: item.width,
      height: item.height,
    });
    openDesignLab();
  };

  const handleSendToBgRe = async (item: StockMediaItem) => {
    setBusyActionId(`bg:${item.id}`);
    try {
      const res = await fetch(item.fullUrl);
      if (!res.ok) throw new Error('fetch_failed');
      const blob = await res.blob();
      const file = new File(
        [blob],
        `nl_stock_${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`,
        { type: blob.type || 'image/jpeg' },
      );
      setPendingBgReHandoff({ file });
      openBgRe();
    } catch {
      flashFeedback('Could not load image automatically; download it first and upload in BG RE.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleSaveFavorite = (item: StockMediaItem) => {
    const piece: ArtMuseumPiece = {
      id: item.id,
      source: 'picsum',
      sourceLabel: `${item.provider.toUpperCase()} Stock`,
      title: item.title,
      artist: item.authorName,
      dateDisplay: `${item.width} x ${item.height}`,
      mediumDisplay: item.attributionText,
      thumbnailUrl: item.thumbUrl,
      imageUrl: item.thumbUrl,
      highResUrl: item.fullUrl,
      externalUrl: item.authorUrl || undefined,
    };
    onToggleSave(piece);
  };

  return (
    <section
      className="w-full rounded-[6px] border-[3px] border-[#111111] bg-[#FFFFFF] shadow-[5px_5px_0_0_#111111] p-4 sm:p-5 text-[#111111] space-y-4 mb-8"
      dir="ltr"
    >
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#111111] pb-3.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h2 className="art-nb-display text-lg sm:text-xl text-[#111111] m-0">
              Stock &amp; B-Roll
            </h2>
            <span className="art-nb-mono rounded-[4px] border-2 border-[#111111] bg-[#A3E635] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#111111]">
              HD / 4K
            </span>
          </div>
          <p className="text-xs text-[#44403C] m-0">
            Search photography and video clips with instant handoff to Design Studio, BG RE, and Saved.
          </p>
        </div>

        <div
          role="group"
          aria-label="Media type"
          className="inline-flex items-center gap-1.5 rounded-[6px] border-2 border-[#111111] bg-[#ECE6D6] p-1"
        >
          <button
            type="button"
            onClick={() => setMediaMode('photo')}
            aria-pressed={mediaMode === 'photo'}
            className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              mediaMode === 'photo'
                ? 'bg-[#2563EB] text-white border-2 border-[#111111] shadow-[2px_2px_0_0_#111111]'
                : 'border-2 border-transparent text-[#111111] hover:bg-white'
            }`}
          >
            <ImageIcon size={15} weight="duotone" aria-hidden="true" />
            <span>HD Photos</span>
          </button>
          <button
            type="button"
            onClick={() => setMediaMode('video')}
            aria-pressed={mediaMode === 'video'}
            className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              mediaMode === 'video'
                ? 'bg-[#2563EB] text-white border-2 border-[#111111] shadow-[2px_2px_0_0_#111111]'
                : 'border-2 border-transparent text-[#111111] hover:bg-white'
            }`}
          >
            <FilmStrip size={15} weight="duotone" aria-hidden="true" />
            <span>B-Roll Videos</span>
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setActiveQuery(searchInput.trim() || 'cinematic nature');
        }}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
      >
        <div className="relative sm:col-span-6">
          <MagnifyingGlass
            size={16}
            weight="bold"
            className="text-[#111111] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            dir="auto"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search stock media (ocean, architecture, neon, desert)..."
            className="w-full h-11 sm:h-10 pl-9 pr-3 rounded-[6px] bg-white border-2 border-[#111111] shadow-[2px_2px_0_0_#111111] text-base sm:text-xs font-semibold text-[#111111] placeholder:text-[#44403C] focus:outline-none"
          />
        </div>

        {mediaMode === 'photo' && (
          <select
            aria-label="Filter by color"
            value={colorFilter}
            onChange={(e) => setColorFilter(e.target.value)}
            className="sm:col-span-2 h-11 sm:h-10 rounded-[6px] bg-white border-2 border-[#111111] shadow-[2px_2px_0_0_#111111] px-2.5 text-base sm:text-xs font-bold text-[#111111] focus:outline-none cursor-pointer"
          >
            {STOCK_COLOR_OPTIONS.map((opt) => (
              <option key={opt.id || 'all'} value={opt.id} className="bg-white text-[#111111]">
                {opt.label}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by orientation"
          value={orientation}
          onChange={(e) => setOrientation(e.target.value as StockOrientation)}
          className={`${
            mediaMode === 'photo' ? 'sm:col-span-2' : 'sm:col-span-4'
          } h-11 sm:h-10 rounded-[6px] bg-white border-2 border-[#111111] shadow-[2px_2px_0_0_#111111] px-2.5 text-base sm:text-xs font-bold text-[#111111] focus:outline-none cursor-pointer`}
        >
          {STOCK_ORIENTATION_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id} className="bg-white text-[#111111]">
              {opt.label}
            </option>
          ))}
        </select>

        <button
          type="submit"
          className="art-nb-btn art-nb-btn-yellow sm:col-span-2 h-11 sm:h-10 text-xs"
        >
          Search
        </button>
      </form>

      {/* Quick Curated Topics */}
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_TOPICS.map((topic) => {
          const isActive = activeQuery.toLowerCase() === topic.toLowerCase();
          return (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setSearchInput(topic);
                setActiveQuery(topic);
              }}
              aria-pressed={isActive}
              className={`px-2.5 py-1.5 rounded-[5px] text-[11px] font-bold border-2 border-[#111111] transition cursor-pointer ${
                isActive
                  ? 'bg-[#FFD23F] text-[#111111] shadow-[2px_2px_0_0_#111111]'
                  : 'bg-[#F5F1E6] text-[#111111] hover:bg-white'
              }`}
            >
              {topic}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-[6px] border-2 border-[#111111] bg-[#A3E635] px-3 py-2 text-xs font-bold text-[#111111] shadow-[3px_3px_0_0_#111111]"
        >
          {feedback}
        </div>
      )}

      {usedFallback && !loading && (
        <div className="rounded-[6px] border-2 border-[#111111] bg-[#ECE6D6] px-3 py-2 text-xs font-medium text-[#111111]">
          {mediaMode === 'photo'
            ? 'Showing curated fallback photography (enable Unsplash, Pexels, or Pixabay keys in Admin to expand results).'
            : 'Add a Pexels or Pixabay API key in Worker settings to search HD/4K B-Roll video clips.'}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-[#111111]">
          <CircleNotch size={18} weight="bold" className="animate-spin" aria-hidden="true" />
          <span>Loading high-resolution assets...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 text-center text-xs font-semibold text-[#44403C]">
          No matching assets found. Try another keyword.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => {
              const isSaved = savedIds.has(item.id);
              return (
                <article
                  key={item.id}
                  className="group rounded-[6px] border-[3px] border-[#111111] bg-white p-2.5 shadow-[5px_5px_0_0_#111111] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0_0_#111111] transition-transform duration-100 flex flex-col gap-2.5"
                >
                  <div className="relative aspect-[16/10] rounded-[3px] border-2 border-[#111111] bg-[#ECE6D6] overflow-hidden">
                    {item.type === 'video' ? (
                      <video
                        src={item.videoPreviewUrl || item.fullUrl}
                        poster={item.thumbUrl}
                        muted
                        loop
                        playsInline
                        preload="none"
                        onMouseEnter={(e) => {
                          void e.currentTarget.play().catch(() => {});
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.pause();
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={item.thumbUrl}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    )}
                    <span className="art-nb-mono absolute top-2 left-2 rounded-[4px] border-[1.5px] border-[#111111] bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#111111] shadow-[2px_2px_0_0_#111111]">
                      {item.provider}
                    </span>
                  </div>

                  <div className="flex-1 flex flex-col justify-between gap-2.5 px-0.5">
                    <div className="space-y-1">
                      <h3 className="art-nb-display text-xs sm:text-sm text-[#111111] line-clamp-1 m-0" dir="auto">
                        {item.title}
                      </h3>
                      <p className="art-nb-mono text-[11px] text-[#44403C] truncate m-0">
                        {item.authorName} · {item.width}x{item.height}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t-2 border-[#111111]/15">
                      <button
                        type="button"
                        onClick={() => void handleDownload(item)}
                        disabled={busyActionId === `dl:${item.id}`}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-[5px] border-2 border-[#111111] bg-[#FFD23F] px-2.5 py-1 text-[11px] font-bold text-[#111111] shadow-[2px_2px_0_0_#111111] hover:bg-[#ffe066] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition cursor-pointer disabled:opacity-50"
                      >
                        {busyActionId === `dl:${item.id}` ? (
                          <CircleNotch size={13} weight="bold" className="animate-spin" aria-hidden="true" />
                        ) : (
                          <DownloadSimple size={13} weight="bold" aria-hidden="true" />
                        )}
                        <span>Download</span>
                      </button>

                      {item.type !== 'video' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSendToDesign(item)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-[5px] border-2 border-[#111111] bg-white px-2 py-1 text-[11px] font-bold text-[#111111] shadow-[2px_2px_0_0_#111111] hover:bg-[#ECE6D6] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition cursor-pointer"
                            title="Send to Design Studio"
                          >
                            <Layout size={13} weight="duotone" aria-hidden="true" />
                            <span>Design</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSendToBgRe(item)}
                            disabled={busyActionId === `bg:${item.id}`}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-[5px] border-2 border-[#111111] bg-white px-2 py-1 text-[11px] font-bold text-[#111111] shadow-[2px_2px_0_0_#111111] hover:bg-[#ECE6D6] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition cursor-pointer disabled:opacity-50"
                            title="Remove background in BG RE"
                          >
                            {busyActionId === `bg:${item.id}` ? (
                              <CircleNotch size={13} weight="bold" className="animate-spin" aria-hidden="true" />
                            ) : (
                              <Scissors size={13} weight="duotone" aria-hidden="true" />
                            )}
                            <span>BG RE</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSaveFavorite(item)}
                        aria-label={isSaved ? 'Remove from saved' : 'Save asset'}
                        aria-pressed={isSaved}
                        className={`ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-[5px] border-2 border-[#111111] px-2 py-1 text-[11px] font-bold text-[#111111] shadow-[2px_2px_0_0_#111111] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition cursor-pointer ${
                          isSaved
                            ? 'bg-[#A3E635]'
                            : 'bg-white hover:bg-[#F5F1E6]'
                        }`}
                      >
                        {isSaved ? (
                          <Check size={13} weight="bold" aria-hidden="true" />
                        ) : (
                          <BookmarkSimple size={13} weight="duotone" aria-hidden="true" />
                        )}
                        <span>{isSaved ? 'Saved' : 'Save'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadItems(page + 1, true)}
              className="art-nb-btn art-nb-btn-yellow px-6 py-2.5 text-xs"
            >
              {loadingMore && (
                <CircleNotch size={15} weight="bold" className="animate-spin" aria-hidden="true" />
              )}
              <span>Load More</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
};
