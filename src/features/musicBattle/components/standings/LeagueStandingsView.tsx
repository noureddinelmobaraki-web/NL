import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Disc3,
  Swords,
  TrendingUp,
} from 'lucide-react';
import { computeStandings } from '../../engine/championshipEngine';
import type {
  BattleChampionshipSession,
  BattleStandingRow,
} from '../../types/battleTypes';
import { CountryFlagBadge } from '../common/CountryFlagBadge';

export interface LeagueStandingsViewProps {
  session: BattleChampionshipSession | null;
  onReturnToArena: () => void;
}

type StandingsFilter = 'all' | 'promotion' | 'undefeated' | 'relegation';
type StandingsSort = 'points' | 'elo';

const FILTER_OPTIONS: readonly { id: StandingsFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'promotion', label: 'Promotion Zone' },
  { id: 'undefeated', label: 'Undefeated' },
  { id: 'relegation', label: 'Relegation Risk' },
];

const StandingsRowCover: React.FC<{
  coverUrl?: string;
  title: string;
  isPortrait?: boolean;
}> = ({ coverUrl, title, isPortrait = false }) => {
  const [failed, setFailed] = useState(false);

  if (!coverUrl || failed) {
    return (
      <span className="w-9 h-9 rounded-lg bg-white/[0.06] border border-white/10 inline-flex items-center justify-center text-slate-400 shrink-0">
        <Disc3 className="w-4 h-4" aria-hidden="true" />
      </span>
    );
  }

  return (
    <img
      src={coverUrl}
      alt={title}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-9 h-9 rounded-lg object-cover border border-white/10 shrink-0 ${
        isPortrait ? 'object-top' : ''
      }`}
    />
  );
};

const StandingsTableRow: React.FC<{ row: BattleStandingRow }> = ({ row }) => {
  const zoneClass =
    row.zone === 'promotion'
      ? 'bg-emerald-400'
      : row.zone === 'relegation'
        ? 'bg-rose-400'
        : 'bg-slate-600';
  const diffLabel = row.voteDiff > 0 ? `+${row.voteDiff}` : String(row.voteDiff);
  const isArtist = row.competitor.competitorType === 'artist';
  const thumbUrl = isArtist
    ? row.competitor.artistPortraitUrl || row.competitor.coverUrl
    : row.competitor.coverUrl;

  return (
    <tr className="hover:bg-white/[0.04] transition-colors">
      <td className="py-2.5 pl-4 pr-2 font-mono tabular-nums text-slate-200">
        <div className="inline-flex items-center gap-2">
          <span className={`w-1 h-5 rounded-full ${zoneClass}`} aria-hidden="true" />
          <span>{row.rank}</span>
        </div>
      </td>
      <td className="py-2.5 px-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <StandingsRowCover
            coverUrl={thumbUrl}
            title={row.competitor.title}
            isPortrait={isArtist}
          />
          <div className="min-w-0">
            <div className="font-semibold text-white truncate max-w-[220px]">
              {isArtist ? row.competitor.artistName : row.competitor.title}
            </div>
            <div className="text-xs text-slate-400 flex items-center gap-1.5 truncate max-w-[220px]">
              <span className="truncate">{row.competitor.artistName}</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <CountryFlagBadge code={row.competitor.countryCode} size="sm" />
              <span className="font-mono text-[11px] font-semibold text-[#20627a] shrink-0">
                {row.competitor.countryCode}
              </span>
            </div>
          </div>
        </div>
      </td>
      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-amber-200">
        {Math.round(row.competitor.eloRating)}
      </td>
      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
        {row.competitor.wins} - {row.competitor.losses}
      </td>
      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-white">
        {row.points}
      </td>
      <td
        className={`py-2.5 px-3 text-right font-mono tabular-nums ${
          row.voteDiff > 0
            ? 'text-emerald-300'
            : row.voteDiff < 0
              ? 'text-rose-300'
              : 'text-slate-400'
        }`}
      >
        {diffLabel}
      </td>
      <td className="py-2.5 pl-3 pr-4 text-right">
        <div className="inline-flex items-center justify-end gap-1 font-mono text-[11px] font-semibold">
          {row.competitor.recentForm.length === 0 ? (
            <span className="text-slate-500">-</span>
          ) : (
            row.competitor.recentForm.slice(-5).map((res, idx) => (
              <span
                key={`${row.competitor.id}-f-${idx}`}
                className={`w-5 h-5 inline-flex items-center justify-center rounded ${
                  res === 'W'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : res === 'L'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-white/10 text-slate-300'
                }`}
              >
                {res}
              </span>
            ))
          )}
        </div>
      </td>
    </tr>
  );
};

function applyStandingsFilterAndSort(
  rows: readonly BattleStandingRow[],
  filter: StandingsFilter,
  sortBy: StandingsSort,
): BattleStandingRow[] {
  const filtered = rows.filter((row) => {
    if (filter === 'promotion') return row.zone === 'promotion';
    if (filter === 'relegation') return row.zone === 'relegation';
    if (filter === 'undefeated') {
      return row.competitor.matchesPlayed > 0 && row.competitor.losses === 0;
    }
    return true;
  });

  if (sortBy === 'elo') {
    return [...filtered].sort((a, b) =>
      b.competitor.eloRating !== a.competitor.eloRating
        ? b.competitor.eloRating - a.competitor.eloRating
        : b.points - a.points,
    );
  }
  return filtered;
}

const OlympicPodium: React.FC<{ topThree: readonly BattleStandingRow[] }> = ({ topThree }) => {
  const olympicOrder: { row: BattleStandingRow; place: 1 | 2 | 3 }[] = [
    { row: topThree[1], place: 2 },
    { row: topThree[0], place: 1 },
    { row: topThree[2], place: 3 },
  ];

  return (
    <ol className="mb-podium" aria-label="Top 3 Podium">
      {olympicOrder.map(({ row, place }) => (
        <li
          key={row.competitor.id}
          data-place={place}
          className="flex flex-col items-center gap-2 min-w-0 text-center"
        >
          <div className="flex flex-col items-center gap-1.5 min-w-0 w-full px-1">
            <StandingsRowCover
              coverUrl={
                row.competitor.competitorType === 'artist'
                  ? row.competitor.artistPortraitUrl || row.competitor.coverUrl
                  : row.competitor.coverUrl
              }
              title={row.competitor.title}
              isPortrait={row.competitor.competitorType === 'artist'}
            />
            <div className="text-xs sm:text-sm font-bold text-white truncate max-w-full">
              {row.competitor.competitorType === 'artist'
                ? row.competitor.artistName
                : row.competitor.title}
            </div>
            <div className="text-[11px] text-slate-400 inline-flex items-center justify-center gap-1 max-w-full">
              <CountryFlagBadge code={row.competitor.countryCode} size="sm" />
              <span className="truncate">{row.competitor.artistName}</span>
            </div>
            <div className="font-mono tabular-nums text-xs font-bold text-[#20627a]">
              {Math.round(row.competitor.eloRating)} ELO
            </div>
          </div>
          <div className="mb-podium-step">{place}</div>
        </li>
      ))}
    </ol>
  );
};

export const LeagueStandingsView: React.FC<LeagueStandingsViewProps> = ({
  session,
  onReturnToArena,
}) => {
  const [filter, setFilter] = useState<StandingsFilter>('all');
  const [sortBy, setSortBy] = useState<StandingsSort>('points');

  const baseStandings = useMemo(
    () => (session ? computeStandings(session.roster) : []),
    [session],
  );
  const visibleRows = useMemo(
    () => applyStandingsFilterAndSort(baseStandings, filter, sortBy),
    [baseStandings, filter, sortBy],
  );

  if (!session) {
    return (
      <section className="max-w-xl mx-auto px-4 py-14">
        <div className="nl-mb-card items-center text-center gap-4 py-10">
          <BarChart3 className="w-8 h-8 text-cyan-400" aria-hidden="true" />
          <p className="text-sm text-slate-300">No active league roster available yet.</p>
          <button
            type="button"
            onClick={onReturnToArena}
            className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Return to Arena</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="League Standings" className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-cyan-400" aria-hidden="true" />
            <span>League Standings</span>
          </h2>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            {session.roster.length} Contenders · {session.history.length} Recorded Duels
          </p>
        </div>

        <button
          type="button"
          onClick={onReturnToArena}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs sm:text-sm font-medium text-white transition-colors cursor-pointer"
        >
          <Swords className="w-4 h-4 text-amber-400" aria-hidden="true" />
          <span>Return to Arena</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filter === item.id
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-400/45'
                  : 'bg-white/[0.05] text-slate-300 border border-white/10 hover:bg-white/[0.09]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/10">
          <button
            type="button"
            onClick={() => setSortBy('points')}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              sortBy === 'points' ? 'bg-white/16 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Points
          </button>
          <button
            type="button"
            onClick={() => setSortBy('elo')}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              sortBy === 'elo' ? 'bg-white/16 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Elo Rating</span>
          </button>
        </div>
      </div>

      {baseStandings.length >= 3 ? (
        <OlympicPodium topThree={baseStandings.slice(0, 3)} />
      ) : null}

      <div className="nl-mb-standings-wrap rounded-2xl overflow-hidden border border-white/12 bg-slate-950/60">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[660px]">
            <thead>
              <tr className="border-b border-white/10 text-[11px] font-mono text-slate-400">
                <th className="py-3 pl-4 pr-2 w-14">#</th>
                <th className="py-3 px-3">Contender</th>
                <th className="py-3 px-3 text-right">ELO</th>
                <th className="py-3 px-3 text-right">W - L</th>
                <th className="py-3 px-3 text-right">PTS</th>
                <th className="py-3 px-3 text-right">DIFF</th>
                <th className="py-3 pl-3 pr-4 text-right">FORM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs sm:text-sm">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No contenders match this filter yet.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => <StandingsTableRow key={row.competitor.id} row={row} />)
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};

export default LeagueStandingsView;
