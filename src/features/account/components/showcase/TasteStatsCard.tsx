import { memo } from 'react';
import { BarChart3, Layers, Star } from 'lucide-react';
import type { TasteStats } from '../../useLetterboxdProfile';
import { SectionAquaBackdrop } from './SectionAquaBackdrop';

export interface TasteMediaBreakdownItem {
  id: string;
  label: string;
  count: number;
}

interface Props {
  stats: TasteStats;
  reviewCountFallback: number;
  watchedCount: number;
  totalSavedItems?: number;
  mediaBreakdown?: TasteMediaBreakdownItem[];
  backdropUrl?: string | null;
}

const BUCKETS = ['0.5', '1.0', '1.5', '2.0', '2.5', '3.0', '3.5', '4.0', '4.5', '5.0'];

export const TasteStatsCard = memo(function TasteStatsCard({
  stats,
  reviewCountFallback,
  watchedCount,
  totalSavedItems = 0,
  mediaBreakdown = [],
  backdropUrl = null,
}: Props) {
  const counts = BUCKETS.map((b) => stats.histogram[b] ?? 0);
  const maxVal = Math.max(1, ...counts);
  const totalRatings = counts.reduce((acc, v) => acc + v, 0);
  const totalReviews = Math.max(stats.total_reviews, reviewCountFallback);
  const totalWatched = Math.max(watchedCount, stats.total_diary);

  const topCategories = mediaBreakdown.filter((item) => item.count > 0).slice(0, 4);
  const maxCategoryCount = Math.max(1, ...topCategories.map((c) => c.count));
  const totalBreakdownCount = topCategories.reduce((acc, c) => acc + c.count, 0);
  const displayedTotalSaved = Math.max(totalSavedItems, totalBreakdownCount);

  return (
    <section className="nl-aqua-glass-pane p-4 flex flex-col justify-between gap-3.5 h-full">
      <SectionAquaBackdrop imageUrl={backdropUrl} />

      <div className="relative z-10 flex flex-col justify-between gap-3.5 h-full">
        {/* 1. Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#d4f6f7]">
            <BarChart3 className="w-3.5 h-3.5 text-[#85ced1]" />
            <span>Taste Stats</span>
          </div>
          {stats.avg_rating > 0 ? (
            <div className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
              <span>{stats.avg_rating.toFixed(2)}</span>
              <span className="text-[10px] font-semibold text-white/65">/ 5</span>
            </div>
          ) : displayedTotalSaved > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#85ced1]/40 bg-[#85ced1]/18 px-2 py-0.5 text-[10px] font-extrabold text-[#e2f9fa] tabular-nums">
              <Layers className="w-3 h-3 text-[#b8f0f2]" />
              <span>{displayedTotalSaved} items</span>
            </span>
          ) : null}
        </div>

        {/* 2. Taste DNA Breakdown */}
        {topCategories.length > 0 && (
          <div className="space-y-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#d4f6f7]/85">
              <span>Taste DNA</span>
              <span className="tabular-nums text-white/75">{displayedTotalSaved} saved</span>
            </div>
            <div className="space-y-1.5">
              {topCategories.map((item) => {
                const widthPct = Math.max(10, Math.round((item.count / maxCategoryCount) * 100));
                const sharePct =
                  displayedTotalSaved > 0
                    ? Math.round((item.count / displayedTotalSaved) * 100)
                    : 0;
                return (
                  <div key={item.id} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-semibold text-white/95">{item.label}</span>
                      <span className="shrink-0 font-bold text-[#d4f6f7] tabular-nums">
                        {item.count}
                        <span className="text-[9.5px] font-semibold text-white/55 ml-1">
                          ({sharePct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#85ced1] via-[#b8f0f2] to-[#e08ca3] transition-all duration-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. Structured Rating Spread Histogram (Zero Empty Void) */}
        <div className="space-y-1.5 rounded-xl border border-white/14 bg-white/[0.05] px-3 py-2.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/75">
            <span>Rating Spread</span>
            <span className="tabular-nums text-[#d4f6f7]/85">
              {totalRatings > 0 ? `${totalRatings} rated` : 'No ratings yet'}
            </span>
          </div>
          <div
            className="flex items-end gap-1 h-12 pt-1"
            role="img"
            aria-label={
              totalRatings > 0
                ? `Rating distribution across ${totalRatings} rated items`
                : 'Rating distribution histogram with no ratings yet'
            }
          >
            {BUCKETS.map((bucket, idx) => {
              const value = counts[idx];
              const pct = totalRatings > 0 ? Math.max(value > 0 ? 18 : 8, Math.round((value / maxVal) * 100)) : 12;
              return (
                <div
                  key={bucket}
                  title={`${bucket} stars: ${value}`}
                  className="flex-1 flex flex-col items-center justify-end h-full group"
                >
                  <div
                    className={`w-full rounded-t-[4px] transition-all ${
                      value > 0
                        ? 'bg-gradient-to-t from-[#85ced1] via-[#b8f0f2] to-[#f4a4b8] shadow-[0_0_10px_rgba(133,206,209,0.4)]'
                        : 'bg-white/15'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[9.5px] font-semibold text-white/65 tabular-nums">
            <span>0.5★</span>
            <span>2.5★</span>
            <span>5.0★</span>
          </div>
        </div>

        {/* 4. Bottom 3 KPI Tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white/[0.08] border border-white/18 px-2 py-2 text-center">
            <div className="text-base font-extrabold text-white tabular-nums leading-tight">
              {totalWatched}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/70 mt-0.5">
              Watched
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.08] border border-white/18 px-2 py-2 text-center">
            <div className="text-base font-extrabold text-white tabular-nums leading-tight">
              {totalReviews}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/70 mt-0.5">
              Reviews
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.08] border border-white/18 px-2 py-2 text-center">
            <div className="text-base font-extrabold text-white tabular-nums leading-tight">
              {stats.total_lists}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/70 mt-0.5">
              Lists
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
