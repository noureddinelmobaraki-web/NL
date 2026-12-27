import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronRight,
  Crown,
  Disc3,
  Download,
  ExternalLink,
  GitBranch,
  Pin,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { BattleArtistProfile } from '../../services/battleApiClient';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
} from '../../types/battleTypes';
import {
  downloadChampionPosterPng,
  type ChampionExportPayload,
} from './championCardCanvasExporter';
import {
  ChromeChampionSparkles,
  HardwareRivetCorners,
} from '../chrome/Y2kChromeMotifs';
import { CountryFlagBadge } from '../common/CountryFlagBadge';
import { usePageSkinBackground } from '../../../shared/pageBackgroundsClient';

const CHAMPION_METAL_SHEEN_URL =
  'https://images.unsplash.com/photo-1786870376519-7987d1c29755?fm=webp&q=75&w=960&auto=format&fit=crop';

export type ChampionArtistProfileMeta = BattleArtistProfile;

export interface ChampionArtistShowcaseCardProps {
  session: BattleChampionshipSession;
  champion: BattleCompetitor;
  genreLabel: string;
  onRestart: () => void;
  onViewPath: () => void;
  onPinToRoom?: (
    champion: BattleCompetitor,
    session: BattleChampionshipSession,
  ) => void;
  onSaveToProfile?: (
    champion: BattleCompetitor,
    session: BattleChampionshipSession,
  ) => void;
  isSavedToProfile?: boolean;
  artistProfile?: BattleArtistProfile | null;
}

interface DefeatedRivalStep {
  matchId: string;
  roundLabel: string;
  rivalName: string;
  isUpset: boolean;
}

const ArtistProfileEnrichmentSection: React.FC<{
  artistProfile?: BattleArtistProfile | null;
}> = ({ artistProfile }) => {
  if (!artistProfile) return null;

  const countryPart = artistProfile.country?.trim() || null;
  const areaPart = artistProfile.originArea?.trim() || null;
  const originLabel =
    countryPart && areaPart && countryPart.toLowerCase() !== areaPart.toLowerCase()
      ? `${countryPart} · ${areaPart}`
      : countryPart || areaPart;
  const generationLabel = artistProfile.generationLabel || null;
  const formedLabel =
    typeof artistProfile.formedYear === 'number'
      ? `Since ${artistProfile.formedYear}`
      : artistProfile.activeYears || null;
  const styleMoodChips = [artistProfile.style, artistProfile.mood].filter(
    (part): part is string => Boolean(part && part.trim()),
  );
  const tags = Array.isArray(artistProfile.tags) ? artistProfile.tags.slice(0, 3) : [];
  const hasPills = Boolean(
    originLabel || generationLabel || formedLabel || styleMoodChips.length > 0 || tags.length > 0,
  );
  const hasBio = Boolean(artistProfile.bio);
  const hasWiki = Boolean(artistProfile.wikipediaUrl);

  if (!hasPills && !hasBio && !hasWiki) return null;

  return (
    <div className="space-y-2.5 pt-1">
      {hasPills ? (
        <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 text-[11px] font-mono">
          {originLabel ? (
            <span className="px-2 py-0.5 rounded-md bg-white/[0.07] border border-white/15 text-amber-200">
              {originLabel}
            </span>
          ) : null}
          {generationLabel ? (
            <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-200">
              {generationLabel}
            </span>
          ) : null}
          {formedLabel ? (
            <span className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/15 text-slate-200">
              {formedLabel}
            </span>
          ) : null}
          {styleMoodChips.map((chip) => (
            <span
              key={chip}
              className="px-2 py-0.5 rounded-md bg-emerald-400/10 border border-emerald-400/30 text-emerald-200"
            >
              {chip}
            </span>
          ))}
          {tags.map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-md bg-cyan-400/10 border border-cyan-400/25 text-cyan-200"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {hasBio || hasWiki ? (
        <div className="space-y-1">
          {artistProfile.bio ? (
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-3">
              {artistProfile.bio}
            </p>
          ) : null}
          {artistProfile.wikipediaUrl ? (
            <div className="flex justify-center md:justify-start">
              <a
                href={artistProfile.wikipediaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 max-md:min-h-[44px] text-[11px] font-mono text-cyan-300 hover:text-cyan-200 transition-colors"
              >
                <span>Wikipedia</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

const PathToCrownStrip: React.FC<{ steps: readonly DefeatedRivalStep[] }> = ({ steps }) => {
  if (steps.length === 0) return null;
  return (
    <div className="space-y-2 pt-2 border-t border-white/10">
      <div className="text-[11px] font-mono tracking-wider text-cyan-300 flex items-center gap-1.5">
        <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
        <span>PATH TO THE CROWN</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {steps.map((step, index) => (
          <React.Fragment key={step.matchId}>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-slate-200">
              <span className="text-[10px] font-mono text-slate-400">{step.roundLabel}</span>
              <span className="font-medium max-w-[140px] truncate">{step.rivalName}</span>
            </span>
            {index < steps.length - 1 ? (
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
            ) : null}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

const ChampionActionBar: React.FC<{
  exportState: 'idle' | 'working' | 'done';
  onDownload: () => void;
  onViewPath: () => void;
  onRestart: () => void;
  onPinToRoom?: () => void;
  onSaveToProfile?: () => void;
  isSavedToProfile?: boolean;
}> = ({
  exportState,
  onDownload,
  onViewPath,
  onRestart,
  onPinToRoom,
  onSaveToProfile,
  isSavedToProfile = false,
}) => (
  <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-2 border-t border-white/10">
    <button
      type="button"
      onClick={onDownload}
      disabled={exportState === 'working'}
      className="nl-mb-vote-btn nl-mb-vote-btn--unlocked-a inline-flex items-center justify-center gap-2 max-md:min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap"
    >
      {exportState === 'done' ? (
        <Check className="w-4 h-4" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4" aria-hidden="true" />
      )}
      <span>
        {exportState === 'working'
          ? 'Rendering PNG...'
          : exportState === 'done'
            ? 'Poster Saved'
            : 'Download Poster (PNG)'}
      </span>
    </button>

    <button
      type="button"
      onClick={onViewPath}
      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-sm font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
    >
      <GitBranch className="w-4 h-4 text-cyan-300" strokeWidth={1.75} aria-hidden="true" />
      <span>View Full Bracket</span>
    </button>

    <button
      type="button"
      onClick={onRestart}
      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-sm font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
    >
      <RotateCcw className="w-4 h-4 text-cyan-300" strokeWidth={1.75} aria-hidden="true" />
      <span>New Tournament</span>
    </button>

    {onPinToRoom ? (
      <button
        type="button"
        onClick={onPinToRoom}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#f5ebd2] hover:bg-[#efe0bb] border border-[#c9a14a] text-sm font-semibold text-[#573e0c] transition-colors cursor-pointer whitespace-nowrap"
      >
        <Pin className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        <span>Pin Gold Card to Room</span>
      </button>
    ) : null}

    {onSaveToProfile ? (
      <button
        type="button"
        onClick={onSaveToProfile}
        data-active={isSavedToProfile ? 'true' : 'false'}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-sm font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
      >
        {isSavedToProfile ? (
          <Check className="w-4 h-4 text-amber-300" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Bookmark className="w-4 h-4 text-cyan-300" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{isSavedToProfile ? 'Saved in Profile' : 'Save to Profile'}</span>
      </button>
    ) : null}
  </div>
);

export const ChampionArtistShowcaseCard: React.FC<ChampionArtistShowcaseCardProps> = ({
  session,
  champion,
  genreLabel,
  onRestart,
  onViewPath,
  onPinToRoom,
  onSaveToProfile,
  isSavedToProfile = false,
  artistProfile,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [portraitBadgeFailed, setPortraitBadgeFailed] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [sheenFailed, setSheenFailed] = useState(false);
  const [exportState, setExportState] = useState<'idle' | 'working' | 'done'>('idle');

  const { background: musicBattlePageBg } = usePageSkinBackground('music-battle');
  const adminSiteBackgroundUrl =
    musicBattlePageBg?.mediaType === 'image' && musicBattlePageBg.url
      ? musicBattlePageBg.url
      : null;

  const defeatedSteps = useMemo<DefeatedRivalStep[]>(
    () =>
      session.history
        .filter((record) => record.winnerId === champion.id)
        .map((record) => ({
          matchId: record.matchId,
          roundLabel: record.roundLabel,
          rivalName:
            record.competitorAId === champion.id
              ? record.competitorBName
              : record.competitorAName,
          isUpset: record.isUpset,
        })),
    [session.history, champion.id],
  );

  const upsetCount = useMemo(
    () => session.history.filter((m) => m.isUpset).length,
    [session.history],
  );

  const isArtistMode = champion.competitorType === 'artist';
  const isAlbumMode = champion.competitorType === 'album';
  const championModeBadge = isArtistMode
    ? 'ARTIST CHAMPION'
    : isAlbumMode
      ? 'ALBUM CHAMPION'
      : 'TRACK CHAMPION';

  const activeCoverUrl = isArtistMode
    ? (!imgFailed && (champion.artistPortraitUrl || champion.coverUrl)) ||
      artistProfile?.thumbUrl ||
      undefined
    : (!imgFailed && champion.coverUrl) || artistProfile?.thumbUrl || undefined;
  const activeBackdropUrl =
    !backdropFailed && artistProfile?.backdropUrl ? artistProfile.backdropUrl : null;

  const handleDownloadPoster = async (): Promise<void> => {
    if (exportState === 'working') return;
    setExportState('working');
    const payload: ChampionExportPayload = {
      champion,
      leagueTitle: session.config.leagueTitleEn,
      countryCode: session.config.countryCode,
      genreLabel,
      format: session.config.format,
      durationTierSec: session.config.durationTierSec,
      bracketSize: session.config.bracketSize,
      totalMatches: session.history.length,
      upsetCount,
      defeatedRivals: defeatedSteps.map((step) => step.rivalName),
      defeatedRivalSteps: defeatedSteps.map((step) => ({
        roundLabel: step.roundLabel,
        rivalName: step.rivalName,
        isUpset: step.isUpset,
      })),
      siteBackgroundUrl: adminSiteBackgroundUrl,
      siteBackgroundVeilOpacity: musicBattlePageBg?.veilOpacity,
      artistBackdropUrl: activeBackdropUrl,
      cardSheenUrl: CHAMPION_METAL_SHEEN_URL,
    };
    const ok = await downloadChampionPosterPng(payload);
    setExportState(ok ? 'done' : 'idle');
    if (ok) setTimeout(() => setExportState('idle'), 2400);
  };

  return (
    <section
      aria-label="Championship Collector Showcase"
      className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8"
    >
      <div className="nl-mb-champion-card nl-mb-champion-collector relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <HardwareRivetCorners />
        <ChromeChampionSparkles />

        {!sheenFailed ? (
          <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
            <img
              src={CHAMPION_METAL_SHEEN_URL}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setSheenFailed(true)}
              className="w-full h-full object-cover opacity-15"
            />
          </div>
        ) : null}

        {activeBackdropUrl ? (
          <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
            <img
              src={activeBackdropUrl}
              alt=""
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="w-full h-full object-cover opacity-12 scale-105"
            />
          </div>
        ) : null}

        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#21394e] border border-[#c9a14a] text-[#f5e3b0] font-bold tracking-wider">
              <Crown className="w-4 h-4 text-[#e8c670]" strokeWidth={1.75} aria-hidden="true" />
              <span>{championModeBadge}</span>
            </span>

            <div className="flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-slate-950/60 border border-white/15 backdrop-blur-sm text-slate-200 tabular-nums font-semibold">
              <span className="inline-flex items-center gap-1.5 text-cyan-300">
                <CountryFlagBadge code={session.config.countryCode} size="sm" />
                <span>{session.config.countryCode.toUpperCase()}</span>
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span>{genreLabel}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-cyan-300">{session.config.durationTierSec}s</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)] gap-6 items-center">
            <div className="relative w-56 h-56 md:w-60 md:h-60 mx-auto rounded-2xl overflow-hidden border-2 border-[#c9a14a] bg-[#1a3044] shadow-[0_14px_34px_rgba(33,57,78,0.26)] shrink-0">
              {activeCoverUrl && !imgFailed ? (
                <img
                  src={activeCoverUrl}
                  alt={`${champion.title} by ${champion.artistName}`}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className={`w-full h-full object-cover ${isArtistMode ? 'object-top' : ''}`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#e8c670]">
                  <Disc3 className="w-12 h-12" strokeWidth={1.75} aria-hidden="true" />
                  <span className="text-xs font-mono text-[#e5f4fa]">CHAMPION</span>
                </div>
              )}

              {isAlbumMode ? <span className="mb-album-jewel-sheen" aria-hidden="true" /> : null}

              {!isArtistMode && champion.artistPortraitUrl && !portraitBadgeFailed ? (
                <span className="mb-artist-portrait-badge" aria-hidden="true">
                  <img
                    src={champion.artistPortraitUrl}
                    alt=""
                    loading="eager"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setPortraitBadgeFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                </span>
              ) : null}
            </div>

            <div className="space-y-4 text-center md:text-left min-w-0">
              <div className="space-y-1">
                <h2 className="mb-chromatic-title text-3xl sm:text-4xl leading-tight text-balance">
                  {isAlbumMode ? champion.title : champion.artistName}
                </h2>
                <p className="text-base sm:text-lg text-cyan-200 font-semibold inline-flex items-center justify-center md:justify-start gap-2 max-w-full">
                  <CountryFlagBadge code={champion.countryCode} size="sm" />
                  <span className="truncate">
                    {isArtistMode
                      ? `${champion.countryCode}${champion.debutYear ? ` · Since ${champion.debutYear}` : ''}`
                      : isAlbumMode
                        ? `${champion.artistName}${champion.albumTrackCount ? ` · ${champion.albumTrackCount} Tracks` : ''}`
                        : champion.title}
                  </span>
                </p>
              </div>

              <ArtistProfileEnrichmentSection artistProfile={artistProfile} />

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div className="mb-champion-stat-tile mb-lcd-surface rounded-xl p-3 text-center bg-slate-950/65 border border-cyan-300/20 backdrop-blur-md">
                  <div className="text-[11px] text-[#9dd4e6]">Final ELO</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#f5e3b0]">
                    {Math.round(champion.eloRating)}
                  </div>
                </div>
                <div className="mb-champion-stat-tile mb-lcd-surface rounded-xl p-3 text-center bg-slate-950/65 border border-cyan-300/20 backdrop-blur-md">
                  <div className="text-[11px] text-[#9dd4e6]">Record</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white">
                    {champion.wins}-{champion.losses}
                  </div>
                </div>
                <div className="mb-champion-stat-tile mb-lcd-surface rounded-xl p-3 text-center bg-slate-950/65 border border-cyan-300/20 backdrop-blur-md">
                  <div className="text-[11px] text-[#9dd4e6]">Upsets</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#7cd3e8]">
                    {upsetCount}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <PathToCrownStrip steps={defeatedSteps} />

          <ChampionActionBar
            exportState={exportState}
            onDownload={() => void handleDownloadPoster()}
            onViewPath={onViewPath}
            onRestart={onRestart}
            onPinToRoom={onPinToRoom ? () => onPinToRoom(champion, session) : undefined}
            onSaveToProfile={onSaveToProfile ? () => onSaveToProfile(champion, session) : undefined}
            isSavedToProfile={isSavedToProfile}
          />
        </div>
      </div>
    </section>
  );
};

export default ChampionArtistShowcaseCard;
