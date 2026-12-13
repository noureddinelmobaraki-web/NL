import React, { useEffect, useState } from 'react';
import {
  Crown as PhosphorCrown,
  Disc,
  EyeSlash,
  LockKey,
  Pause as PhosphorPause,
  Play as PhosphorPlay,
} from '@phosphor-icons/react';
import { Check, Loader2 } from 'lucide-react';
import type { BattleSide } from '../../audio/DualBattleAudioDeck';
import { getBattleGenreById } from '../../data/battleGenres';
import type { ListenGateResult } from '../../engine/ratingEngine';
import type { AudioWarmStatus } from '../../preload/BattleAudioPrewarmer';
import type {
  BattleBackupSource,
  BattleCompetitor,
  BattleDurationTierSec,
} from '../../types/battleTypes';
import { HolographicContenderDisc } from '../chrome/Y2kChromeMotifs';
import { CountryFlagBadge } from '../common/CountryFlagBadge';

const BLIND_DISC_TEXTURE_URL =
  'https://images.pexels.com/photos/5473308/pexels-photo-5473308.jpeg?auto=compress&cs=tinysrgb&w=640';

export type FighterSpotlightState = 'playing' | 'waiting' | 'winner' | 'loser' | 'idle';

export interface BattleContenderCardProps {
  side: BattleSide;
  competitor: BattleCompetitor;
  isActive: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  hasError: boolean;
  warmStatus: AudioWarmStatus;
  listenMs: number;
  progressPct: number;
  durationTierSec: BattleDurationTierSec;
  gateStatus: ListenGateResult;
  blindMode: boolean;
  isRevealed?: boolean;
  voteUnlocked?: boolean;
  spotlightState?: FighterSpotlightState;
  onSelectSignatureTrack?: (previewUrl: string) => void;
  onSelectAuditionTrack?: (source: BattleBackupSource) => Promise<void> | void;
  onRevealCorner?: () => void;
  onTogglePlay: () => void;
  onVote: () => void;
}

function formatSeconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(1);
}

function getArtistMonogram(artistName: string): string {
  const cleaned = artistName.trim();
  if (!cleaned) return 'NL';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

function buildVoteCtaLabel(
  side: BattleSide,
  competitor: BattleCompetitor,
  blindMode: boolean,
  isRevealed: boolean,
  voteUnlocked: boolean,
  remainingSelfMs: number,
  remainingOtherMs: number,
): string {
  if (!isRevealed) {
    return 'Tap to Reveal Blue Corner';
  }
  if (voteUnlocked) {
    if (blindMode) {
      return `Vote ${side === 'A' ? 'Red' : 'Blue'} Corner`;
    }
    const targetName =
      competitor.competitorType === 'album' ? competitor.title : competitor.artistName;
    return `Vote ${targetName}`;
  }
  if (remainingSelfMs > 0) {
    return `Listen ${formatSeconds(remainingSelfMs)}s to Unlock`;
  }
  const otherCorner = side === 'A' ? 'Blue Corner' : 'Red Corner';
  return `Waiting for ${otherCorner} (${formatSeconds(remainingOtherMs)}s)`;
}

const ArtistPortraitBadgeOverlay: React.FC<{
  portraitUrl?: string;
  artistName: string;
}> = ({ portraitUrl, artistName }) => {
  const [portraitFailed, setPortraitFailed] = useState(false);

  useEffect(() => {
    setPortraitFailed(false);
  }, [portraitUrl]);

  return (
    <span
      className="mb-artist-portrait-badge"
      title={artistName}
      aria-hidden="true"
    >
      {portraitUrl && !portraitFailed ? (
        <img
          src={portraitUrl}
          alt=""
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setPortraitFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span className="mb-artist-portrait-monogram">
          {getArtistMonogram(artistName)}
        </span>
      )}
    </span>
  );
};

const ContenderArtworkStage: React.FC<{
  side: BattleSide;
  competitor: BattleCompetitor;
  blindMode: boolean;
  isRevealed: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  isWinner: boolean;
  listenMs: number;
  progressPct: number;
  clampedScale: number;
  onRevealCorner?: () => void;
  onTogglePlay: () => void;
}> = ({
  side,
  competitor,
  blindMode,
  isRevealed,
  isPlaying,
  isBuffering,
  isWinner,
  listenMs,
  progressPct,
  clampedScale,
  onRevealCorner,
  onTogglePlay,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [blindTexFailed, setBlindTexFailed] = useState(false);

  const isArtistMode = competitor.competitorType === 'artist';
  const isAlbumMode = competitor.competitorType === 'album';
  const primaryHeroUrl = isArtistMode
    ? competitor.artistPortraitUrl || competitor.coverUrl
    : competitor.coverUrl;

  useEffect(() => {
    setImgFailed(false);
  }, [competitor.id, primaryHeroUrl]);

  const isRed = side === 'A';
  const cornerLabel = isRed ? 'RED CORNER' : 'BLUE CORNER';
  const accentTextClass = isRed ? 'text-[#e879a0]' : 'text-[#7cd3e8]';
  const showPortraitOverlay = !blindMode && !isArtistMode;

  if (!isRevealed) {
    return (
      <div className="mb-art-disc-stage">
        <button
          type="button"
          onClick={onRevealCorner ?? onTogglePlay}
          aria-label="Reveal Blue Corner contender"
          className="mb-photo-frame group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#66c5e0]"
        >
          <div className="mb-mystery-corner">
            <span className="mb-mystery-q" aria-hidden="true">?</span>
            <span className="font-display text-sm sm:text-base font-bold italic tracking-[0.12em] uppercase text-[#e5f4fa] text-center">
              AND IN THE BLUE CORNER...
            </span>
          </div>

          <span className="mb-corner-overlay">
            <span>{cornerLabel}</span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="mb-art-disc-stage">
      <HolographicContenderDisc isPlaying={isPlaying} side={side} />

      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? `Pause ${cornerLabel}` : `Play ${cornerLabel}`}
        className="mb-photo-frame group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#66c5e0]"
      >
        {blindMode ? (
          <div className="nl-mb-blind-shield mb-lcd-surface overflow-hidden">
            {!blindTexFailed ? (
              <img
                src={BLIND_DISC_TEXTURE_URL}
                alt=""
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setBlindTexFailed(true)}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity"
              />
            ) : null}
            <EyeSlash size={36} weight="duotone" className={`relative z-10 ${accentTextClass}`} aria-hidden="true" />
            <span className="relative z-10 text-xs sm:text-sm font-semibold tracking-wide text-[#e5f4fa] text-center px-2">
              Blind Contender {side}
            </span>
            <span className="relative z-10 hidden sm:inline text-xs text-[#a5d2e3]">
              Revealed after voting
            </span>
          </div>
        ) : primaryHeroUrl && !imgFailed ? (
          <img
            src={primaryHeroUrl}
            alt={
              isArtistMode
                ? `${competitor.artistName} artist portrait`
                : `${competitor.title} by ${competitor.artistName}`
            }
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`mb-photo-img ${isArtistMode ? 'object-top' : ''}`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#a5d2e3]">
            {isArtistMode ? (
              <span className="w-16 h-16 rounded-2xl bg-[#27455e] border border-[#66c5e0]/60 flex items-center justify-center font-display text-2xl font-bold text-[#e5f4fa]">
                {getArtistMonogram(competitor.artistName)}
              </span>
            ) : (
              <Disc size={46} weight="duotone" className={accentTextClass} aria-hidden="true" />
            )}
            <span className="text-[11px] text-[#a5d2e3]">
              {isArtistMode ? competitor.artistName : 'Audio Preview'}
            </span>
          </div>
        )}

        {!blindMode && isAlbumMode ? (
          <span className="mb-album-jewel-sheen" aria-hidden="true" />
        ) : null}

        <span className="mb-corner-overlay">
          <span>
            {cornerLabel}
            {competitor.seed ? ` · #${competitor.seed}` : ''}
          </span>
        </span>

        {!blindMode ? (
          <span className="mb-country-overlay inline-flex items-center gap-1.5">
            <CountryFlagBadge code={competitor.countryCode} size="sm" />
            <span>{competitor.countryCode}</span>
          </span>
        ) : null}

        {showPortraitOverlay ? (
          <ArtistPortraitBadgeOverlay
            portraitUrl={competitor.artistPortraitUrl}
            artistName={competitor.artistName}
          />
        ) : null}

        <span
          className={`mb-play-fab ${isBuffering ? 'animate-pulse' : ''}`}
          aria-hidden="true"
        >
          {isPlaying ? (
            <PhosphorPause size={20} weight="fill" />
          ) : (
            <PhosphorPlay size={20} weight="fill" className="translate-x-[1px]" />
          )}
        </span>

        {isPlaying || listenMs > 0 ? (
          <div className="mb-eq" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
        ) : null}

        {isWinner ? <span className="mb-stamp">WINNER</span> : null}

        <div
          className="mb-art-progress"
          role="progressbar"
          aria-label={`${cornerLabel} listen progress`}
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ '--p': clampedScale } as React.CSSProperties} />
        </div>
      </button>
    </div>
  );
};

export const BattleContenderCard: React.FC<BattleContenderCardProps> = ({
  side,
  competitor,
  isPlaying,
  isBuffering,
  hasError,
  warmStatus: _warmStatus,
  listenMs,
  progressPct,
  durationTierSec,
  gateStatus,
  blindMode,
  isRevealed = true,
  voteUnlocked,
  spotlightState,
  onSelectSignatureTrack,
  onSelectAuditionTrack,
  onRevealCorner,
  onTogglePlay,
  onVote,
}) => {
  const isSideA = side === 'A';
  const remainingSelfMs = isSideA ? gateStatus.remainingAMs : gateStatus.remainingBMs;
  const remainingOtherMs = isSideA ? gateStatus.remainingBMs : gateStatus.remainingAMs;
  const sideGateMet = remainingSelfMs === 0;
  const canVote = isRevealed && Boolean(voteUnlocked ?? gateStatus.valid);
  const clampedScale = Math.max(0, Math.min(1, progressPct / 100));
  const resolvedState: FighterSpotlightState =
    spotlightState ?? (isPlaying ? 'playing' : 'idle');

  const isArtistMode = competitor.competitorType === 'artist';
  const isAlbumMode = competitor.competitorType === 'album';
  const auditionList: BattleBackupSource[] = (
    competitor.auditionTracks?.length
      ? competitor.auditionTracks
      : competitor.signatureTracks ?? []
  ).slice(0, 3);

  const [activeAuditionIdx, setActiveAuditionIdx] = useState<number>(0);
  const [hydratingIdx, setHydratingIdx] = useState<number | null>(null);

  useEffect(() => {
    setActiveAuditionIdx(0);
    setHydratingIdx(null);
  }, [competitor.id]);

  const handleSelectAudition = async (source: BattleBackupSource, idx: number): Promise<void> => {
    setActiveAuditionIdx(idx);
    if (onSelectAuditionTrack) {
      setHydratingIdx(idx);
      try {
        await onSelectAuditionTrack(source);
      } finally {
        setHydratingIdx((curr) => (curr === idx ? null : curr));
      }
      return;
    }
    if (source.previewUrl && onSelectSignatureTrack) {
      onSelectSignatureTrack(source.previewUrl);
    }
  };

  const genreLabel = getBattleGenreById(competitor.primaryGenre ?? 'all').labelEn;

  const headingTitle = !isRevealed
    ? 'MYSTERY CONTENDER'
    : blindMode
      ? isArtistMode
        ? 'Hidden Artist'
        : isAlbumMode
          ? 'Hidden Album'
          : 'Hidden Track'
      : isArtistMode
        ? competitor.artistName
        : competitor.title;

  const ctaLabel = buildVoteCtaLabel(
    side,
    competitor,
    blindMode,
    isRevealed,
    canVote,
    remainingSelfMs,
    remainingOtherMs,
  );

  const showAuditionSwitcher =
    isRevealed && !blindMode && (isArtistMode || isAlbumMode) && auditionList.length > 1;

  return (
    <article
      className="mb-fighter"
      data-side={isSideA ? 'a' : 'b'}
      data-state={resolvedState}
      data-paused={!isPlaying ? 'true' : 'false'}
      data-mode={competitor.competitorType}
    >
      <ContenderArtworkStage
        side={side}
        competitor={competitor}
        blindMode={blindMode}
        isRevealed={isRevealed}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        isWinner={resolvedState === 'winner'}
        listenMs={listenMs}
        progressPct={progressPct}
        clampedScale={clampedScale}
        onRevealCorner={onRevealCorner}
        onTogglePlay={onTogglePlay}
      />

      <div className="mb-card-info">
        <h2 className="mb-fighter-name truncate">{headingTitle}</h2>

        <p className="mb-fighter-sub flex items-center gap-1.5 min-w-0">
          {!isRevealed ? (
            <span className="truncate">Waiting for Red Corner preview...</span>
          ) : blindMode ? (
            <span className="truncate">Hidden Contender</span>
          ) : isArtistMode ? (
            <>
              <CountryFlagBadge code={competitor.countryCode} size="sm" />
              <span className="truncate">
                {competitor.countryCode} · {genreLabel}
                {competitor.debutYear ? ` · Since ${competitor.debutYear}` : ''}
              </span>
            </>
          ) : isAlbumMode ? (
            <>
              <CountryFlagBadge code={competitor.countryCode} size="sm" />
              <span className="truncate">
                {competitor.artistName}
                {competitor.releaseYear ? ` · ${competitor.releaseYear}` : ''}
                {competitor.albumTrackCount ? ` · ${competitor.albumTrackCount} Tracks` : ''}
              </span>
            </>
          ) : (
            <>
              <CountryFlagBadge code={competitor.countryCode} size="sm" />
              <span className="truncate">
                {competitor.artistName} · {competitor.countryCode}
              </span>
            </>
          )}
        </p>

        <div className="mb-meta-line">
          <span className="truncate">
            {!isRevealed
              ? 'Blue Corner'
              : `Elo ${Math.round(competitor.eloRating)}${
                  !blindMode && !isAlbumMode && competitor.releaseYear
                    ? ` · ${competitor.releaseYear}`
                    : ''
                }`}
          </span>

          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
            {!isRevealed ? (
              <span className="text-[#20627a] font-semibold">Tap card to reveal</span>
            ) : hasError ? (
              <span className="text-[#b8295b] font-semibold">Tap art to retry</span>
            ) : isBuffering ? (
              <span className="text-[#20627a] font-semibold">Loading...</span>
            ) : (
              <span>
                {formatSeconds(listenMs)}s / {durationTierSec}s
              </span>
            )}
            {isRevealed && sideGateMet ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" strokeWidth={2.2} aria-hidden="true" />
            ) : null}
          </span>
        </div>

        {/* Hardware 12-segment LED level bar */}
        <div className="mb-led-meter mt-2" aria-hidden="true">
          {Array.from({ length: 12 }, (_, idx) => {
            const litCount = Math.round(clampedScale * 12);
            const isLit = idx < litCount || (isPlaying && idx === litCount);
            return (
              <i
                key={`led-${idx}`}
                data-lit={isLit ? 'true' : 'false'}
                data-peak={isLit && idx >= 10 ? 'true' : 'false'}
              />
            );
          })}
        </div>
      </div>

      {showAuditionSwitcher ? (
        <div
          className="mb-track-pills mb-audition-pills"
          role="group"
          aria-label={isAlbumMode ? 'Album audition tracks' : 'Artist signature tracks'}
        >
          {auditionList.map((track, idx) => {
            const activePill = idx === activeAuditionIdx;
            const isHydrating = hydratingIdx === idx;
            const fallbackLabel = isAlbumMode
              ? idx === 0
                ? 'Lead'
                : `Track ${idx + 1}`
              : `Hit ${idx + 1}`;
            return (
              <button
                key={`${track.provider}-${track.externalId}-${idx}`}
                type="button"
                className="mb-track-pill inline-flex items-center justify-center gap-1"
                data-active={activePill ? 'true' : 'false'}
                aria-pressed={activePill}
                disabled={isHydrating}
                title={track.title ?? fallbackLabel}
                onClick={() => void handleSelectAudition(track, idx)}
              >
                {isHydrating ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                ) : null}
                <span className="truncate">{track.title ?? fallbackLabel}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <button
        type="button"
        disabled={!isRevealed ? false : !canVote}
        data-unlocked={canVote ? 'true' : 'false'}
        onClick={!isRevealed ? (onRevealCorner ?? onTogglePlay) : onVote}
        className="mb-btn-pick focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20627a]"
      >
        <span
          className="mb-btn-pick-fill"
          style={{ '--gate-p': isRevealed ? clampedScale : 0 } as React.CSSProperties}
          aria-hidden="true"
        />
        <span className="relative z-[1] inline-flex items-center justify-center gap-2 min-w-0">
          {canVote ? (
            <PhosphorCrown size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
          ) : (
            <LockKey size={15} weight="duotone" className="shrink-0 opacity-75" aria-hidden="true" />
          )}
          <span className="truncate">{ctaLabel}</span>
        </span>
      </button>
    </article>
  );
};
