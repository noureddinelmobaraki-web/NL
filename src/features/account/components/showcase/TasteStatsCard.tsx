import { memo, useMemo } from 'react';
import { BarChart3, Star } from 'lucide-react';
import type { TasteStats } from '../../useLetterboxdProfile';

const HISTOGRAM_STEPS = ['0.5', '1.0', '1.5', '2.0', '2.5', '3.0', '3.5', '4.0', '4.5', '5.0'];

interface Props {
  stats: TasteStats;
  reviewCountFallback?: number;
  watchedCount?: number;
}

export const TasteStatsCard = memo(function TasteStatsCard({
  stats,
  reviewCountFallback = 0,
  watchedCount = 0,
}: Props) {
  const maxBar = useMemo(() => {
    let m = 0;
    for (const step of HISTOGRAM_STEPS) {
      const c = stats.histogram[step] ?? 0;
      if (c > m) m = c;
    }
    return m;
  }, [stats.histogram]);

  const totalRatings = useMemo(
    () => HISTOGRAM_STEPS.reduce((acc, s) => acc + (stats.histogram[s] ?? 0), 0),
    [stats.histogram],
  );

  const reviewCount = Math.max(stats.total_reviews, reviewCountFallback);

  if (
    stats.total_diary === 0 &&
    stats.total_lists === 0 &&
    reviewCount === 0 &&
    totalRatings === 0 &&
    watchedCount === 0
  ) {
    return null;
  }

  return (
    <section className="nl-glass-pane p-4 flex flex-col justify-between gap-3 h-full">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#85ced1]">
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Taste Stats</span>
        </div>
        {stats.avg_rating > 0 && (
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 tabular-nums">
            <Star className="w-3.5 h-3.5" fill="currentColor" />
            <span>{stats.avg_rating.toFixed(1)}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-white/[0.05] border border-white/10 py-2 px-1">
          <span className="block text-base font-extrabold text-white tabular-nums leading-tight">
            {stats.total_diary}
          </span>
          <span className="text-[10px] text-zinc-300/80">Diary</span>
        </div>
        <div className="rounded-xl bg-white/[0.05] border border-white/10 py-2 px-1">
          <span className="block text-base font-extrabold text-white tabular-nums leading-tight">
            {watchedCount > 0 ? watchedCount : stats.total_lists}
          </span>
          <span className="text-[10px] text-zinc-300/80">
            {watchedCount > 0 ? 'Watched' : 'Lists'}
          </span>
        </div>
        <div className="rounded-xl bg-white/[0.05] border border-white/10 py-2 px-1">
          <span className="block text-base font-extrabold text-white tabular-nums leading-tight">
            {reviewCount}
          </span>
          <span className="text-[10px] text-zinc-300/80">Reviews</span>
        </div>
      </div>

      {totalRatings > 0 && (
        <div className="space-y-1">
          <div className="flex items-end gap-1.5 h-16 pt-1">
            {HISTOGRAM_STEPS.map((step) => {
              const count = stats.histogram[step] ?? 0;
              const pct =
                maxBar > 0 ? Math.max(count > 0 ? 18 : 8, Math.round((count / maxBar) * 100)) : 8;
              return (
                <div
                  key={step}
                  className="flex-1 flex flex-col items-center justify-end gap-1 h-full group"
                  title={`${step} stars: ${count}`}
                >
                  <div
                    className={`w-full rounded-t-sm transition-opacity ${
                      count > 0
                        ? 'bg-gradient-to-t from-[#bb2649] via-[#d97757] to-[#85ced1] group-hover:opacity-90'
                        : 'bg-white/12'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="text-[9px] text-zinc-400 tabular-nums leading-none">
                    {step.endsWith('.0') ? step.slice(0, 1) : ''}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] text-zinc-400 tabular-nums">
            <span>{totalRatings} rated</span>
            <span>{stats.total_lists} lists</span>
          </div>
        </div>
      )}
    </section>
  );
});
