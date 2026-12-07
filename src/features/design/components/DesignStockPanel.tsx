/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * "صور وخلفيات حية (Stock)" panel inside NL Design Studio sidebar.
 * Queries `/api/stock/search?type=photo|vector` and inserts images/vectors onto canvas in 1 click.
 */

import { useCallback, useEffect, useState } from 'react';
import { Image as ImageIcon, Loader2, Search, Shapes } from 'lucide-react';
import {
  searchStockMedia,
  type StockMediaItem,
  type StockOrientation,
} from '../../../services/stockMediaClient';
import { fetchStockPhotography } from '../../art/services/photographyClient';
import {
  DEFAULT_IMAGE_FILTERS,
  createDesignId,
  type DesignImageElement,
  type DesignPage,
  type DesignProject,
} from '../design.types';
import { useDesignStore } from '../useDesignStore';

export interface DesignStockPanelProps {
  project: DesignProject;
  page: DesignPage;
}

const DESIGN_STOCK_PRESETS = ['minimal', 'abstract', 'texture', 'architecture', 'gradient', 'nature'];

export function DesignStockPanel({ project, page }: DesignStockPanelProps) {
  const { applyDesignOperations } = useDesignStore();
  const [stockType, setStockType] = useState<'photo' | 'vector'>('photo');
  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('minimal background');
  const [orientation, setOrientation] = useState<StockOrientation>('all');
  const [items, setItems] = useState<StockMediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [usedFallback, setUsedFallback] = useState(false);

  const loadStock = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        if (stockType === 'photo') {
          const res = await fetchStockPhotography({
            query: activeQuery,
            orientation,
            page: 1,
            signal,
          });
          if (signal?.aborted) return;
          setItems(res.items);
          setUsedFallback(res.usedFallback);
        } else {
          const res = await searchStockMedia({
            type: 'vector',
            q: activeQuery,
            orientation,
            page: 1,
            signal,
          });
          if (signal?.aborted) return;
          setItems(res.items);
          setUsedFallback(res.configuredProviders.length === 0);
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [activeQuery, orientation, stockType],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadStock(controller.signal);
    return () => controller.abort();
  }, [loadStock]);

  const insertStockToCanvas = (item: StockMediaItem) => {
    const maxDim = Math.round(Math.min(project.width, project.height) * 0.52);
    const ratio = item.width > 0 && item.height > 0 ? item.width / item.height : 1.5;
    const w = ratio >= 1 ? maxDim : Math.round(maxDim * ratio);
    const h = ratio >= 1 ? Math.round(maxDim / ratio) : maxDim;

    const el: DesignImageElement = {
      id: createDesignId('img'),
      name: (item.title || `Stock ${item.provider}`).slice(0, 36),
      kind: 'image',
      x: Math.round((project.width - w) / 2),
      y: Math.round((project.height - h) / 2),
      width: Math.max(96, w),
      height: Math.max(96, h),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      src: item.fullUrl,
      fit: stockType === 'vector' ? 'contain' : 'cover',
      filters: { ...DEFAULT_IMAGE_FILTERS },
    };
    applyDesignOperations([{ op: 'addElement', pageId: page.id, element: el }]);
  };

  const applyStockAsBackground = (item: StockMediaItem) => {
    applyDesignOperations([
      {
        op: 'setPageBackground',
        pageId: page.id,
        background: {
          type: 'image',
          imageUrl: item.fullUrl,
          opacity: 1,
          blur: 0,
        },
      },
    ]);
  };

  return (
    <div className="space-y-3" dir="rtl">
      <div className="space-y-1">
        <h3 className="text-xs font-bold text-white">صور وخلفيات حية (Stock)</h3>
        <p className="text-[11px] text-zinc-400">
          أدرج صوراً أو فيكتور HD مباشرةً على اللوحة أو كخلفية بنقرة واحدة.
        </p>
      </div>

      {/* Photo vs Vector toggle */}
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-black border border-white/10 p-1">
        <button
          type="button"
          onClick={() => setStockType('photo')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded text-[11px] font-semibold transition cursor-pointer ${
            stockType === 'photo' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>صور HD</span>
        </button>
        <button
          type="button"
          onClick={() => setStockType('vector')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded text-[11px] font-semibold transition cursor-pointer ${
            stockType === 'vector' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Shapes className="w-3.5 h-3.5" />
          <span>فيكتور</span>
        </button>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setActiveQuery(queryInput.trim() || 'minimal background');
        }}
        className="space-y-1.5"
      >
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            dir="auto"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="ابحث (texture, city, sunset, icon)..."
            className="w-full h-8 pr-8 pl-2.5 rounded-lg bg-black border border-white/15 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/45"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="تصفية اتجاه الصورة"
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as StockOrientation)}
            className="flex-1 h-7 rounded-md bg-black border border-white/15 px-2 text-[10px] text-zinc-200 focus:outline-none"
          >
            <option value="all">كل الأبعاد</option>
            <option value="landscape">أفقي</option>
            <option value="portrait">عمودي</option>
            <option value="square">مربع</option>
          </select>
          <button
            type="submit"
            className="h-7 px-3 rounded-md bg-white text-black text-[11px] font-bold hover:bg-white/90 cursor-pointer"
          >
            بحث
          </button>
        </div>
      </form>

      {/* Preset Chips */}
      <div className="flex flex-wrap gap-1">
        {DESIGN_STOCK_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setQueryInput(preset);
              setActiveQuery(preset);
            }}
            className="px-2 py-0.5 rounded bg-zinc-900 border border-white/10 text-[10px] text-zinc-300 hover:text-white hover:border-white/30 cursor-pointer"
          >
            {preset}
          </button>
        ))}
      </div>

      {usedFallback && !loading && (
        <p className="text-[10px] text-zinc-400 leading-relaxed">
          {stockType === 'photo'
            ? 'عرض صور بديلة عالية الدقة تلقائياً (فعّل مفاتيح Unsplash/Pexels/Pixabay لمكتبة أوسع).'
            : 'أضف مفتاح Pixabay في Cloudflare لتفعيل البحث المباشر في الفيكتور.'}
        </p>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-[11px] text-zinc-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>جاري البحث...</span>
        </div>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-[11px] text-zinc-500">
          لا توجد نتائج حالياً. جرّب كلمة مفتاحية أخرى.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {items.slice(0, 20).map((item) => (
            <div
              key={item.id}
              className="group rounded-lg border border-white/10 bg-black overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => insertStockToCanvas(item)}
                title="إدراج على اللوحة"
                className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950 cursor-pointer"
              >
                <img
                  src={item.thumbUrl}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
              </button>
              <div className="p-1.5 flex items-center justify-between gap-1 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => insertStockToCanvas(item)}
                  className="flex-1 rounded bg-white/10 hover:bg-white hover:text-black py-1 text-[10px] font-semibold text-white transition cursor-pointer"
                >
                  إدراج
                </button>
                <button
                  type="button"
                  onClick={() => applyStockAsBackground(item)}
                  className="flex-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-white/10 py-1 text-[10px] text-zinc-300 hover:text-white transition cursor-pointer"
                >
                  خلفية
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
