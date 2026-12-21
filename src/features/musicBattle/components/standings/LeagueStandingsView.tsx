import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Crown,
  Disc3,
  Globe,
  Swords,
  TrendingUp,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../../../../config/supabase';
import { computeStandings } from '../../engine/championshipEngine';
import {
  fetchLiveCompetitorStandings,
  type MusicBattleCompetitorRatingRow,
} from '../../services/battleCloudSync';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
  BattleStandingRow,
} from '../../types/battleTypes';
import { CountryFlagBadge } from '../common/CountryFlagBadge';

export interface LeagueStandingsViewProps {
  session: BattleChampionshipSession | null;
  onReturnToArena: () => void;
}

type StandingsFilter = 'all' | 'promotion' | 'undefeated' | 'relegation';
type StandingsSort = 'points' | 'elo';
type StandingsSourceMode = 'live' | 'session';

const FILTER_OPTIONS: readonly { id: StandingsFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'promotion', label: 'Promotion Zone' },
  { id: 'undefeated', label: 'Undefeated' },
  { id: 'relegation', label: 'Relegation Risk' },
];

function mapRatingRowToCompetitor(row: MusicBattleCompetitorRatingRow): BattleCompetitor {
  const isArtist = row.competitor_type === 'artist';
  return {
    id: row.competitor_id,
    provider: 'itunes',
    externalId: row.competitor_id,
    backupSources: [],
    competitorType: row.competitor_type,
    title: row.title,
    artistName: row.artist_name,
    countryCode: row.country_code || 'ALL',
    primaryGenre: row.primary_genre || 'all',
    previewUrl: '',
    coverUrl: row.cover_url || undefined,
    artistPortraitUrl: isArtist ? row.cover_url || undefined : undefined,
    eloRating: Number(row.elo_rating) || 1500,
    rd: 150,
    matchesPlayed: row.matches_played,
    wins: row.wins,
    draws: 0,
    losses: row.losses,
    votesFor: row.wins,
    votesAgainst: row.losses,
    division: 1,
    recentForm: [],
    isActive: true,
    isPinned: false,
  };
}

function buildLiveStandingsRows(
  liveRows: readonly MusicBattleCompetitorRatingRow[],
  sessionRoster?: readonly BattleCompetitor[],
): BattleStandingRow[] {
  const byId = new Map<string, BattleCompetitor>();
  for (const row of liveRows) {
    byId.set(row.competitor_id, mapRatingRowToCompetitor(row));
  }
  if (sessionRoster) {
    for (const comp of sessionRoster) {
      const existing = byId.get(comp.id);
      if (existing) {
        byId.set(comp.id, {
          ...existing,
          coverUrl: existing.coverUrl || comp.coverUrl,
          artistPortraitUrl: existing.artistPortraitUrl || comp.artistPortraitUrl,
          recentForm: comp.recentForm,
        });
      }
    }
  }
  return computeStandings(Array.from(byId.values()));
}

const StandingsRowCover: React.FC<{
  coverUrl?: string;
  title: string;
  isPortrait?: boolean;
}> = ({ coverUrl, title, isPortrait = false }) => {
  const [failed, setFailed] = useState(false);

  if (!coverUrl || failed) {
    return (
      <span className="w-9 h-9 rounded-lg bg-[#101013] border border-[#C0C0C0]/22 inline-flex items-center justify-center text-[#C0C0C0] shrink-0">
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
      className={`w-9 h-9 rounded-lg object-cover border border-[#C0C0C0]/24 shrink-0 ${
        isPortrait ? 'object-top' : ''
      }`}
    />
  );
};

const StandingsTableRow: React.FC<{ row: BattleStandingRow }> = ({ row }) => {
  const zoneClass =
    row.zone === 'promotion'
      ? 'bg-[#228B22]'
      : row.zone === 'relegation'
        ? 'bg-[#8B0000]'
        : 'bg-[#C0C0C0]/30';
  const diffLabel = row.voteDiff > 0 ? `+${row.voteDiff}` : String(row.voteDiff);
  const isArtist = row.competitor.competitorType === 'artist';
  const thumbUrl = isArtist
    ? row.competitor.artistPortraitUrl || row.competitor.coverUrl
    : row.competitor.coverUrl;
  const primaryTitle = isArtist ? row.competitor.artistName : row.competitor.title;

  return (
    <tr className="hover:bg-[#F5F5F5]/[0.04] transition-colors">
      <td className="py-2.5 pl-4 pr-2 gm-mono-stat text-[#F5F5F5]">
        <div className="inline-flex items-center gap-2">
          <span className={`w-1 h-5 rounded-sm ${zoneClass}`} aria-hidden="true" />
          <span className="font-semibold">{row.rank}</span>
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
            <div
              title={primaryTitle}
              className="font-semibold text-[#F5F5F5] truncate max-w-[120px] sm:max-w-[220px]"
            >
              {primaryTitle}
            </div>
            <div className="text-xs text-[#C0C0C0] flex items-center gap-1.5 min-w-0 max-w-[120px] sm:max-w-[220px]">
              <span className="truncate">{row.competitor.artistName}</span>
              <span className="text-[#C0C0C0]/40" aria-hidden="true">
                ·
              </span>
              <CountryFlagBadge code={row.competitor.countryCode} size="sm" />
              <span className="gm-mono-stat text-[11px] font-semibold text-[#C0C0C0] shrink-0">
                {row.competitor.countryCode}
              </span>
            </div>
          </div>
        </div>
      </td>
      <td className="py-2.5 px-3 text-right gm-mono-stat font-semibold text-[#F5F5F5]">
        {Math.round(row.competitor.eloRating)}
      </td>
      <td className="py-2.5 px-3 text-right gm-mono-stat text-[#C0C0C0]">
        {row.competitor.wins} - {row.competitor.losses}
      </td>
      <td className="py-2.5 px-3 text-right gm-mono-stat font-bold text-[#F5F5F5]">
        {row.points}
      </td>
      <td
        className={`hidden sm:table-cell py-2.5 px-3 text-right gm-mono-stat font-semibold ${
          row.voteDiff > 0
            ? 'text-[#4ade80]'
            : row.voteDiff < 0
              ? 'text-[#f87171]'
              : 'text-[#C0C0C0]/70'
        }`}
      >
        {diffLabel}
      </td>
      <td className="hidden sm:table-cell py-2.5 pl-3 pr-4 text-right">
        <div className="inline-flex items-center justify-end gap-1 gm-mono-stat text-[11px] font-bold">
          {row.competitor.recentForm.length === 0 ? (
            <span className="text-[#C0C0C0]/50">-</span>
          ) : (
            row.competitor.recentForm.slice(-5).map((res, idx) => (
              <span
                key={`${row.competitor.id}-f-${idx}`}
                className={`w-5 h-5 inline-flex items-center justify-center rounded border ${
                  res === 'W'
                    ? 'bg-[#228B22]/28 border-[#228B22]/65 text-[#F5F5F5]'
                    : res === 'L'
                      ? 'bg-[#8B0000]/35 border-[#8B0000]/70 text-[#F5F5F5]'
                      : 'bg-[#1A1A1A] border-[#C0C0C0]/24 text-[#C0C0C0]'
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
    <ol
      className="grid grid-cols-3 items-end gap-2.5 sm:gap-4 max-w-2xl mx-auto pt-1"
      aria-label="Top 3 Podium"
    >
      {olympicOrder.map(({ row, place }) => {
        const isFirst = place === 1;
        const isThird = place === 3;
        const stepHeight = isFirst ? 'h-16 sm:h-20' : place === 2 ? 'h-12 sm:h-14' : 'h-10 sm:h-12';
        const stepTone = isFirst
          ? 'bg-gradient-to-b from-[#D4AF37]/45 to-[#141418] border-[#D4AF37]/55'
          : isThird
            ? 'bg-gradient-to-b from-[#480048]/55 to-[#141418] border-[#C0C0C0]/24'
            : 'bg-gradient-to-b from-[#2a2a32]/80 to-[#141418] border-[#C0C0C0]/34';
        const primaryName =
          row.competitor.competitorType === 'artist'
            ? row.competitor.artistName
            : row.competitor.title;

        return (
          <li
            key={row.competitor.id}
            data-place={place}
            className="flex flex-col items-center gap-2 min-w-0 text-center"
          >
            <div className="gm-glass-panel w-full p-2.5 sm:p-3 flex flex-col items-center gap-1.5 min-w-0">
              {isFirst ? (
                <Crown className="w-4 h-4 text-[#F3DF9C]" aria-hidden="true" />
              ) : null}
              <StandingsRowCover
                coverUrl={
                  row.competitor.competitorType === 'artist'
                    ? row.competitor.artistPortraitUrl || row.competitor.coverUrl
                    : row.competitor.coverUrl
                }
                title={row.competitor.title}
                isPortrait={row.competitor.competitorType === 'artist'}
              />
              <div
                title={primaryName}
                className="text-xs sm:text-sm font-semibold text-[#F5F5F5] truncate max-w-full"
              >
                {primaryName}
              </div>
              <div className="text-[11px] text-[#C0C0C0] inline-flex items-center justify-center gap-1 max-w-full min-w-0">
                <CountryFlagBadge code={row.competitor.countryCode} size="sm" />
                <span className="truncate">{row.competitor.artistName}</span>
              </div>
              <div className="gm-mono-stat text-[11px] font-bold text-[#F3DF9C]">
                {Math.round(row.competitor.eloRating)} ELO
              </div>
            </div>
            <div
              className={`w-full ${stepHeight} rounded-lg border flex items-center justify-center gm-display-title text-2xl sm:text-3xl text-[#F5F5F5] ${stepTone}`}
            >
              {place}
            </div>
          </li>
        );
      })}
    </ol>
  );
};

export const LeagueStandingsView: React.FC<LeagueStandingsViewProps> = ({
  session,
  onReturnToArena,
}) => {
  const [filter, setFilter] = useState<StandingsFilter>('all');
  const [sortBy, setSortBy] = useState<StandingsSort>('elo');
  const [sourceMode, setSourceMode] = useState<StandingsSourceMode>('live');
  const [liveRatings, setLiveRatings] = useState<MusicBattleCompetitorRatingRow[]>([]);

  const refreshLiveRatings = useCallback(async (): Promise<void> => {
    if (!isSupabaseConfigured) return;
    const rows = await fetchLiveCompetitorStandings(
      session?.config.scope ?? 'all',
      session?.config.countryCode ?? 'ALL',
      session?.config.genreId ?? 'all',
      50,
    );
    setLiveRatings(rows);
  }, [session?.config.scope, session?.config.countryCode, session?.config.genreId]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    void refreshLiveRatings();

    const channel = supabase
      .channel('mb-live-competitor-ratings')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'music_battle_competitor_ratings' },
        () => {
          if (active) {
            void refreshLiveRatings();
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [refreshLiveRatings]);

  const sessionStandings = useMemo(
    () => (session ? computeStandings(session.roster) : []),
    [session],
  );

  const liveStandings = useMemo(
    () => buildLiveStandingsRows(liveRatings, session?.roster),
    [liveRatings, session?.roster],
  );

  const showingLive = isSupabaseConfigured && liveStandings.length > 0 && sourceMode === 'live';
  const baseStandings = showingLive ? liveStandings : sessionStandings;

  const visibleRows = useMemo(
    () => applyStandingsFilterAndSort(baseStandings, filter, sortBy),
    [baseStandings, filter, sortBy],
  );

  if (!session && liveStandings.length === 0) {
    return (
      <section className="max-w-xl mx-auto px-4 pt-12 pb-14">
        <div className="gm-glass-panel flex flex-col items-center text-center gap-4 py-10 px-6">
          <BarChart3 className="w-8 h-8 text-[#C0C0C0]" aria-hidden="true" />
          <p className="text-sm text-[#C0C0C0]">No active league roster available yet.</p>
          <button
            type="button"
            onClick={onReturnToArena}
            className="gm-cta-crimson inline-flex items-center gap-2 min-h-[44px] md:min-h-[42px] px-5 py-2 font-mono font-bold uppercase tracking-wider text-xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Return to Arena</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="League Standings"
      className="max-w-6xl mx-auto w-full px-1 sm:px-2 pt-1 pb-6 space-y-5"
    >
      <div className="gm-glass-panel px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg sm:text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#F3DF9C]" aria-hidden="true" />
            <span>League Standings</span>
            {showingLive ? (
              <span className="inline-flex items-center gap-1.5 ml-1 text-[10px] font-mono uppercase tracking-wider text-[#F3DF9C]">
                <span className="gm-live-dot" aria-hidden="true" />
                <span>Live</span>
              </span>
            ) : null}
          </h2>
          <p className="text-xs text-[#C0C0C0] gm-mono-stat">
            {showingLive
              ? `${liveStandings.length} Ranked Contenders · Global Supabase Ratings`
              : `${session?.roster.length ?? 0} Contenders · ${session?.history.length ?? 0} Recorded Duels`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSupabaseConfigured && liveStandings.length > 0 && session ? (
            <div className="gm-glass-panel inline-flex items-center gap-1 p-1" role="group" aria-label="Standings source">
              <button
                type="button"
                aria-pressed={sourceMode === 'live'}
                data-active={sourceMode === 'live' ? 'true' : 'false'}
                onClick={() => setSourceMode('live')}
                className="nl-mb-chrome-chip inline-flex items-center gap-1 min-h-[44px] md:min-h-[34px] px-3 py-1 text-xs font-mono font-semibold cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Global</span>
              </button>
              <button
                type="button"
                aria-pressed={sourceMode === 'session'}
                data-active={sourceMode === 'session' ? 'true' : 'false'}
                onClick={() => setSourceMode('session')}
                className="nl-mb-chrome-chip min-h-[44px] md:min-h-[34px] px-3 py-1 text-xs font-mono font-semibold cursor-pointer whitespace-nowrap"
              >
                Session
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={onReturnToArena}
            className="gm-cta-crimson inline-flex items-center gap-2 min-h-[44px] md:min-h-[40px] px-4 py-2 text-xs sm:text-sm font-mono font-bold uppercase tracking-wider cursor-pointer"
          >
            <Swords className="w-4 h-4" aria-hidden="true" />
            <span>Return to Arena</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Standings zone filters"
        >
          {FILTER_OPTIONS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                data-active={active ? 'true' : 'false'}
                onClick={() => setFilter(item.id)}
                className="nl-mb-chrome-chip min-h-[44px] md:min-h-[40px] px-3.5 py-1.5 text-xs font-mono font-semibold cursor-pointer whitespace-nowrap"
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div
          className="gm-glass-panel inline-flex items-center gap-1 p-1"
          role="group"
          aria-label="Sort standings"
        >
          <button
            type="button"
            aria-pressed={sortBy === 'points'}
            data-active={sortBy === 'points' ? 'true' : 'false'}
            onClick={() => setSortBy('points')}
            className="nl-mb-chrome-chip min-h-[44px] md:min-h-[34px] px-3 py-1 text-xs font-mono font-semibold cursor-pointer whitespace-nowrap"
          >
            Points
          </button>
          <button
            type="button"
            aria-pressed={sortBy === 'elo'}
            data-active={sortBy === 'elo' ? 'true' : 'false'}
            onClick={() => setSortBy('elo')}
            className="nl-mb-chrome-chip inline-flex items-center gap-1 min-h-[44px] md:min-h-[34px] px-3 py-1 text-xs font-mono font-semibold cursor-pointer whitespace-nowrap"
          >
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Elo Rating</span>
          </button>
        </div>
      </div>

      {baseStandings.length >= 3 ? (
        <OlympicPodium topThree={baseStandings.slice(0, 3)} />
      ) : null}

      <div className="gm-glass-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse sm:min-w-[660px]">
            <thead>
              <tr className="border-b border-[#C0C0C0]/18 bg-[#101013]/75 text-[11px] font-mono uppercase tracking-[0.14em] text-[#C0C0C0]">
                <th className="py-3 pl-4 pr-2 w-14">#</th>
                <th className="py-3 px-3">Contender</th>
                <th className="py-3 px-3 text-right">ELO</th>
                <th className="py-3 px-3 text-right">W - L</th>
                <th className="py-3 px-3 text-right">PTS</th>
                <th className="hidden sm:table-cell py-3 px-3 text-right">DIFF</th>
                <th className="hidden sm:table-cell py-3 pl-3 pr-4 text-right">FORM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C0C0C0]/12 text-xs sm:text-sm">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#C0C0C0]">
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
