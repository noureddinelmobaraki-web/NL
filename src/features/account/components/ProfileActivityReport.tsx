/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { Clock } from 'lucide-react';

interface ProfileActivityReportProps {
  listeningReport: any;
}

interface RecentPlayEntry {
  title?: string;
  media_type?: string;
  type?: string;
  kind?: string;
  category?: string;
}

function resolveActivityBadge(entry: RecentPlayEntry): string {
  const raw = String(
    entry.media_type ?? entry.type ?? entry.kind ?? entry.category ?? '',
  )
    .trim()
    .toLowerCase();
  if (raw === 'tv' || raw === 'series') return 'Series';
  if (raw === 'anime') return 'Anime';
  if (raw === 'cartoon') return 'Cartoon';
  if (raw === 'movie' || raw === 'film' || raw === 'cinema' || raw === 'noir') return 'Movie';
  if (
    raw === 'book' ||
    raw === 'books' ||
    raw === 'audiobook' ||
    raw === 'audiobooks' ||
    raw === 'magazine' ||
    raw === 'magazines'
  ) {
    return 'Book';
  }
  if (raw === 'art' || raw === 'painting') return 'Art';
  if (
    raw === 'song' ||
    raw === 'music' ||
    raw === 'track' ||
    raw === 'album' ||
    raw === 'albums' ||
    raw === 'sharat'
  ) {
    return 'Song';
  }
  if (raw === 'game' || raw === 'games') return 'Game';
  return 'Activity';
}

export function ProfileActivityReport({ listeningReport }: ProfileActivityReportProps) {
  if (!listeningReport) return null;

  return (
    <section className="nl-glass-pane p-4 space-y-3">
      <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white/95 m-0">
        <Clock size={14} className="text-[#85ced1]" />
        <span>Activity Stats</span>
      </h3>
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white/[0.05] border border-white/10 rounded-xl p-2.5 text-center">
          <span className="block text-sm font-extrabold text-sky-300 tabular-nums">
            {listeningReport.song_plays ?? listeningReport.songs_played ?? listeningReport.songs_count ?? 0}
          </span>
          <span className="text-[10px] text-zinc-300/80">Songs listened</span>
        </div>
        <div className="bg-white/[0.05] border border-white/10 rounded-xl p-2.5 text-center">
          <span className="block text-sm font-extrabold text-rose-300 tabular-nums">
            {listeningReport.movie_plays ?? listeningReport.movies_played ?? listeningReport.movies_count ?? 0}
          </span>
          <span className="text-[10px] text-zinc-300/80">Movies watched</span>
        </div>
        <div className="bg-white/[0.05] border border-white/10 rounded-xl p-2.5 text-center">
          <span className="block text-sm font-extrabold text-purple-300 tabular-nums">
            {listeningReport.series_plays ?? listeningReport.series_played ?? listeningReport.series_count ?? 0}
          </span>
          <span className="text-[10px] text-zinc-300/80">Series watched</span>
        </div>
      </div>

      {Array.isArray(listeningReport.recent_plays) && listeningReport.recent_plays.length > 0 && (
        <div className="space-y-2 pt-1">
          <h4 className="text-[11px] font-bold text-zinc-300 m-0">Recent Activity</h4>
          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
            {listeningReport.recent_plays.map((p: RecentPlayEntry, idx: number) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/[0.05] border border-white/10 text-[11px]"
              >
                <span className="text-zinc-100 font-medium truncate">{p.title}</span>
                <span className="text-[10px] text-zinc-300/80 shrink-0">
                  {resolveActivityBadge(p)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
