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
  Bookmark,
  Check,
  Download,
  Film,
  Image as ImageIcon,
  LayoutTemplate,
  Loader2,
  Scissors,
  Search,
} from 'lucide-react';
import { useAppContext } from '../../../context/AppContext';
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
  const { openBgRe, openDesign } = useAppContext();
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
        flashFeedback('تم بدء تنزيل الملف بدقة عالية.');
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
    openDesign();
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
      flashFeedback('تعذّر تحميل الصورة تلقائياً؛ نزّلها ثم ارفعها في BG RE.');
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
      dateDisplay: `${item.width} × ${item.height}`,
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
      className="w-full rounded-2xl border border-white/15 bg-black/55 backdrop-blur-xl p-4 sm:p-5 text-white space-y-4"
      dir="rtl"
    >
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-white">
            مكتبة الصور والـ B-Roll عالية الدقة (Stock &amp; B-Roll)
          </h2>
          <p className="text-xs text-white/60">
            بحث موحّد بدقة HD/4K مع إرسال فوري إلى استوديو التصميم وإزالة الخلفية والمفضلة.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/70 p-1">
          <button
            type="button"
            onClick={() => setMediaMode('photo')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              mediaMode === 'photo'
                ? 'bg-white text-black'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>صور HD</span>
          </button>
          <button
            type="button"
            onClick={() => setMediaMode('video')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              mediaMode === 'video'
                ? 'bg-white text-black'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>فيديو B-Roll</span>
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setActiveQuery(searchInput.trim() || 'cinematic nature');
        }}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2"
      >
        <div className="relative sm:col-span-6">
          <Search className="w-4 h-4 text-white/45 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            dir="auto"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="ابحث بالإنجليزية أو العربية (مثل: ocean, architecture, neon, desert)..."
            className="w-full h-10 pr-9 pl-3 rounded-xl bg-black/75 border border-white/15 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/50"
          />
        </div>

        {mediaMode === 'photo' && (
          <select
            aria-label="تصفية حسب اللون"
            value={colorFilter}
            onChange={(e) => setColorFilter(e.target.value)}
            className="sm:col-span-2 h-10 rounded-xl bg-black/75 border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-white/50 cursor-pointer"
          >
            {STOCK_COLOR_OPTIONS.map((opt) => (
              <option key={opt.id || 'all'} value={opt.id} className="bg-black text-white">
                {opt.label}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="تصفية حسب الاتجاه"
          value={orientation}
          onChange={(e) => setOrientation(e.target.value as StockOrientation)}
          className={`${
            mediaMode === 'photo' ? 'sm:col-span-2' : 'sm:col-span-4'
          } h-10 rounded-xl bg-black/75 border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-white/50 cursor-pointer`}
        >
          {STOCK_ORIENTATION_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id} className="bg-black text-white">
              {opt.label}
            </option>
          ))}
        </select>

        <button
          type="submit"
          className="sm:col-span-2 h-10 rounded-xl bg-white text-black text-xs font-bold hover:bg-white/90 transition cursor-pointer"
        >
          بحث
        </button>
      </form>

      {/* Quick Curated Topics */}
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_TOPICS.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => {
              setSearchInput(topic);
              setActiveQuery(topic);
            }}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
              activeQuery.toLowerCase() === topic.toLowerCase()
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.04] text-white/75 border-white/10 hover:border-white/30 hover:text-white'
            }`}
          >
            {topic}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {feedback}
        </div>
      )}

      {usedFallback && !loading && (
        <div className="text-[11px] text-white/60">
          {mediaMode === 'photo'
            ? 'يتم حالياً عرض صور فنية بديلة عالية الدقة تلقائياً (يمكن تفعيل Unsplash/Pexels/Pixabay من لوحة المشرف).'
            : 'للبحث في مقاطع الفيديو HD/4K B-Roll يرجى إضافة مفتاح Pexels أو Pixabay في إعدادات Worker.'}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs text-white/70">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>جاري جلب الأصول عالية الدقة...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="py-12 text-center text-xs text-white/60">
          لا توجد نتائج مطابقة لهذا البحث حالياً. جرّب كلمة مفتاحية أخرى باللغة الإنجليزية.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {items.map((item) => {
              const isSaved = savedIds.has(item.id);
              return (
                <article
                  key={item.id}
                  className="group rounded-xl border border-white/12 bg-black/65 overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[16/10] bg-zinc-950 overflow-hidden">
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
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <h3 className="text-xs font-semibold text-white line-clamp-1" dir="auto">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-white/55 tabular-nums truncate">
                        {item.authorName} · {item.width}×{item.height} ·{' '}
                        {item.provider.toUpperCase()}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => void handleDownload(item)}
                        disabled={busyActionId === `dl:${item.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-white text-black px-2.5 py-1.5 text-[11px] font-bold hover:bg-white/90 transition cursor-pointer disabled:opacity-50"
                      >
                        {busyActionId === `dl:${item.id}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        <span>تنزيل</span>
                      </button>

                      {item.type !== 'video' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSendToDesign(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2 py-1.5 text-[11px] font-medium text-white hover:bg-white/15 transition cursor-pointer"
                            title="إرسال إلى /design"
                          >
                            <LayoutTemplate className="w-3 h-3" />
                            <span>Design</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSendToBgRe(item)}
                            disabled={busyActionId === `bg:${item.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2 py-1.5 text-[11px] font-medium text-white hover:bg-white/15 transition cursor-pointer disabled:opacity-50"
                            title="إزالة الخلفية في /bg-re"
                          >
                            {busyActionId === `bg:${item.id}` ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Scissors className="w-3 h-3" />
                            )}
                            <span>BG RE</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSaveFavorite(item)}
                        aria-label={isSaved ? 'محفوظ في المفضلة' : 'حفظ في المفضلة'}
                        className={`mr-auto inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition cursor-pointer ${
                          isSaved
                            ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                            : 'border-white/15 bg-white/[0.04] text-white/75 hover:text-white'
                        }`}
                      >
                        {isSaved ? <Check className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
                        <span>{isSaved ? 'محفوظ' : 'حفظ'}</span>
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
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-5 py-2 text-xs font-semibold text-white hover:bg-white/15 transition cursor-pointer disabled:opacity-50"
            >
              {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>تحميل المزيد</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
};
