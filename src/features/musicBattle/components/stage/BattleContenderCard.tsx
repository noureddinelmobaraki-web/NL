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
import { CountryFlagBadge } from '../common/CountryFlagBadge';

export type FighterSpotlightState = 'playing' | 'waiting' | 'winner' | 'loser' | 'idle';

export interface BattleContenderCardProps {
  side: BattleSide;
  competitor: BattleCompetitor;
  isActive: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  hasError: boolean;
  needsGestureRetry?: boolean;
  warmStatus: AudioWarmStatus;
  listenMs: number;
  progressPct: number;
  durationTierSec: BattleDurationTierSec;
  gateStatus: ListenGateResult;
  blindMode: boolean;
  isRevealed?: boolean;
  voteUnlocked?: boolean;
  fullPreviewEnabled?: boolean;
  spotlightState?: FighterSpotlightState;
  onSelectSignatureTrack?: (previewUrl: string) => void;
  onSelectAuditionTrack?: (source: BattleBackupSource) => Promise<void> | void;
  onRevealCorner?: () => void;
  onExtendTo30s?: () => void;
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
    return 'Reveal Contender B';
  }
  if (voteUnlocked) {
    if (blindMode) {
      return `Vote Contender ${side}`;
    }
    const targetName =
      competitor.competitorType === 'album' ? competitor.title : competitor.artistName;
    return `Vote ${targetName}`;
  }
  if (remainingSelfMs > 0) {
    return `Listen ${formatSeconds(remainingSelfMs)}s to Unlock`;
  }
  const otherSide = side === 'A' ? 'B' : 'A';
  return `Waiting for ${otherSide} (${formatSeconds(remainingOtherMs)}s)`;
}

const ContenderArtworkStage: React.FC<{
  side: BattleSide;
  competitor: BattleCompetitor;
  blindMode: boolean;
  isRevealed: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  needsGestureRetry: boolean;
  isWinner: boolean;
  progressPct: number;
  onRevealCorner?: () => void;
  onTogglePlay: () => void;
}> = ({
  side,
  competitor,
  blindMode,
  isRevealed,
  isPlaying,
  isBuffering,
  needsGestureRetry,
  isWinner,
  progressPct,
  onRevealCorner,
  onTogglePlay,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isArtistMode = competitor.competitorType === 'artist';
  const primaryHeroUrl = isArtistMode
    ? competitor.artistPortraitUrl || competitor.coverUrl
    : competitor.coverUrl;

  useEffect(() => {
    setImgFailed(false);
  }, [competitor.id, primaryHeroUrl]);

  const isSideA = side === 'A';
  const cornerLabel = isSideA ? 'A' : 'B';
  const accentColor = isSideA ? '#8B0000' : '#480048';
  const accentPillClass = isSideA
    ? 'bg-[#8B0000]/85 border-[#F5F5F5]/30'
    : 'bg-[#480048]/88 border-[#F5F5F5]/30';

  if (!isRevealed) {
    return (
      <button
        type="button"
        onClick={onRevealCorner ?? onTogglePlay}
        aria-label="Reveal Contender B"
        className="relative w-full aspect-square rounded-lg overflow-hidden bg-[#101013] border border-[#C0C0C0]/24 flex flex-col items-center justify-center gap-3 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C0C0C0]"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(72, 0, 72, 0.34), rgba(16, 16, 19, 0.96) 70%)',
          }}
        />
        <span className="relative z-10 gm-display-title text-6xl text-[#F5F5F5]/90" aria-hidden="true">
          ?
        </span>
        <span className="relative z-10 font-mono text-xs font-bold tracking-[0.22em] uppercase text-[#C0C0C0] group-hover:text-[#F5F5F5] transition-colors">
          REVEAL B
        </span>
        <span
          className={`absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md border text-[11px] font-mono font-bold text-[#F5F5F5] ${accentPillClass}`}
        >
          {cornerLabel}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onTogglePlay}
      aria-label={isPlaying ? `Pause Contender ${cornerLabel}` : `Play Contender ${cornerLabel}`}
      className="relative w-full aspect-square rounded-lg overflow-hidden bg-[#101013] border border-[#C0C0C0]/22 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C0C0C0]"
    >
      {blindMode ? (
        <div className="gm-blind-shield absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-4">
          <svg
            viewBox="0 0 120 120"
            className="w-24 h-24 text-[#C0C0C0]/25 absolute pointer-events-none"
            aria-hidden="true"
          >
            <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeWidth="1" />
            <circle cx="60" cy="60" r="36" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 4" />
            <polygon points="60,14 96,60 60,106 24,60" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
          <EyeSlash size={36} weight="duotone" className="relative z-10 text-[#F5F5F5]" aria-hidden="true" />
          <span className="relative z-10 text-sm font-semibold tracking-wide text-[#F5F5F5] text-center">
            Blind Contender {side}
          </span>
          <span className="relative z-10 text-xs font-mono text-[#C0C0C0]">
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
          className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
            isArtistMode ? 'object-top' : ''
          }`}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#C0C0C0] bg-[#141418]">
          {isArtistMode ? (
            <span className="w-16 h-16 rounded-lg bg-[#1A1A1A] border border-[#C0C0C0]/30 flex items-center justify-center font-mono text-xl font-bold text-[#F5F5F5]">
              {getArtistMonogram(competitor.artistName)}
            </span>
          ) : (
            <Disc size={44} weight="duotone" className="text-[#C0C0C0]" aria-hidden="true" />
          )}
          <span className="text-xs font-mono text-[#C0C0C0]">
            {isArtistMode ? competitor.artistName : 'Audio Preview'}
          </span>
        </div>
      )}

      {/* Subtle architectural dark bottom scrim */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#101013]/85 via-[#101013]/30 to-transparent"
        aria-hidden="true"
      />

      {/* Corner Seed Badge */}
      <span
        className={`absolute top-3 left-3 z-10 px-2.5 py-1 rounded-md border text-[11px] font-mono font-bold text-[#F5F5F5] ${accentPillClass}`}
      >
        {cornerLabel}
        {competitor.seed ? ` · #${competitor.seed}` : ''}
      </span>

      {/* Country Badge */}
      {!blindMode ? (
        <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#101013]/82 border border-[#C0C0C0]/24 text-[11px] font-mono font-semibold text-[#F5F5F5] backdrop-blur-sm">
          <CountryFlagBadge code={competitor.countryCode} size="sm" />
          <span>{competitor.countryCode}</span>
        </span>
      ) : null}

      {/* Center / Bottom-Right Play Control */}
      <span
        className={`absolute bottom-3.5 right-3.5 z-10 w-12 h-12 rounded-lg bg-[#101013]/90 border text-[#F5F5F5] inline-flex items-center justify-center shadow-lg transition-transform group-hover:scale-105 ${
          needsGestureRetry
            ? 'border-[#b31212] ring-2 ring-[#8B0000]/65 shadow-[0_0_20px_rgba(139,0,0,0.55)]'
            : 'border-[#C0C0C0]/42'
        } ${isBuffering ? 'animate-pulse' : ''}`}
        aria-hidden="true"
      >
        {isPlaying ? (
          <PhosphorPause size={20} weight="fill" />
        ) : (
          <PhosphorPlay size={20} weight="fill" className="translate-x-[1px]" />
        )}
      </span>

      {/* Minimal Architectural Frequency Bars */}
      {isPlaying ? (
        <div
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 inline-flex items-end gap-1 h-4 px-2 py-1 rounded bg-[#101013]/75 border border-[#C0C0C0]/20"
          aria-hidden="true"
        >
          {[0, 120, 240, 80, 180].map((delay, i) => (
            <span
              key={`freq-${i}`}
              className="gm-freq-bar h-full"
              style={{
                backgroundColor: isSideA ? '#d93838' : '#b86bb8',
                animationDelay: `${delay}ms`,
              }}
            />
          ))}
        </div>
      ) : null}

      {isWinner ? (
        <span className="absolute inset-0 z-20 flex items-center justify-center bg-[#101013]/60">
          <span className="px-4 py-1.5 rounded-lg bg-[#228B22] border border-[#F5F5F5]/45 font-mono text-sm font-bold tracking-[0.22em] text-[#F5F5F5]">
            WINNER
          </span>
        </span>
      ) : null}

      {/* Crisp bottom progress line */}
      <div
        className="absolute inset-x-0 bottom-0 h-1 bg-[#1A1A1A]/90 z-10"
        role="progressbar"
        aria-label={`Contender ${cornerLabel} listen progress`}
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full transition-[width] duration-150 ease-linear"
          style={{
            width: `${Math.max(0, Math.min(100, progressPct))}%`,
            backgroundColor: progressPct >= 100 ? '#228B22' : accentColor,
          }}
        />
      </div>
    </button>
  );
};

export const BattleContenderCard: React.FC<BattleContenderCardProps> = ({
  side,
  competitor,
  isPlaying,
  isBuffering,
  hasError,
  needsGestureRetry = false,
  warmStatus: _warmStatus,
  listenMs,
  progressPct,
  durationTierSec,
  gateStatus,
  blindMode,
  isRevealed = true,
  voteUnlocked,
  fullPreviewEnabled = false,
  spotlightState,
  onSelectSignatureTrack,
  onSelectAuditionTrack,
  onRevealCorner,
  onExtendTo30s,
  onTogglePlay,
  onVote,
}) => {
  const isSideA = side === 'A';
  const remainingSelfMs = isSideA ? gateStatus.remainingAMs : gateStatus.remainingBMs;
  const remainingOtherMs = isSideA ? gateStatus.remainingBMs : gateStatus.remainingAMs;
  const sideGateMet = remainingSelfMs === 0;
  const canVote = isRevealed && Boolean(voteUnlocked ?? gateStatus.valid);
  const extraSecondsTo30 = Math.max(0, 30 - durationTierSec);
  const clampedProgressPct = Math.max(0, Math.min(100, progressPct));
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
    const matchingIdx = auditionList.findIndex((t) => t.externalId === competitor.externalId);
    setActiveAuditionIdx(matchingIdx >= 0 ? matchingIdx : 0);
    setHydratingIdx(null);
  }, [competitor.id, competitor.externalId]);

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

  const isDimmed = resolvedState === 'waiting';

  return (
    <article
      className={`mb-fighter gm-monolith-card ${isSideA ? 'gm-monolith-card--a' : 'gm-monolith-card--b'} ${
        isDimmed ? 'gm-monolith-card--dimmed' : ''
      } p-4 sm:p-5 flex flex-col justify-between gap-4`}
      data-side={isSideA ? 'a' : 'b'}
      data-playing={isPlaying ? 'true' : 'false'}
      data-state={resolvedState}
      data-mode={competitor.competitorType}
    >
      <div className="space-y-3.5">
        <ContenderArtworkStage
          side={side}
          competitor={competitor}
          blindMode={blindMode}
          isRevealed={isRevealed}
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          needsGestureRetry={needsGestureRetry}
          isWinner={resolvedState === 'winner'}
          progressPct={progressPct}
          onRevealCorner={onRevealCorner}
          onTogglePlay={onTogglePlay}
        />

        <div className="space-y-1.5 text-left min-w-0">
          <h2
            title={headingTitle}
            className="text-lg sm:text-xl font-semibold text-[#F5F5F5] tracking-tight truncate"
          >
            {headingTitle}
          </h2>

          <p className="text-xs sm:text-sm text-[#C0C0C0] flex items-center gap-1.5 min-w-0">
            {!isRevealed ? (
              <span className="truncate">Waiting for Contender A...</span>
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

          <div className="flex items-center justify-between gap-2 pt-1 text-[11px] gm-mono-stat text-[#C0C0C0]">
            <span className="truncate">
              {!isRevealed
                ? 'Contender B'
                : `Elo ${Math.round(competitor.eloRating)}${
                    !blindMode && !isAlbumMode && competitor.releaseYear
                      ? ` · ${competitor.releaseYear}`
                      : ''
                  }`}
            </span>

            <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              {!isRevealed ? (
                <span className="text-[#C0C0C0] font-semibold">Tap card to reveal</span>
              ) : hasError ? (
                <span className="text-[#f87171] font-semibold">Tap art to retry</span>
              ) : needsGestureRetry ? (
                <span className="text-[#F5F5F5] font-semibold">Tap Play to start audio</span>
              ) : isBuffering ? (
                <span className="text-[#F5F5F5] font-semibold">Buffering...</span>
              ) : (
                <span className="text-[#F5F5F5]">
                  {formatSeconds(listenMs)}s / {durationTierSec}s
                </span>
              )}
              {isRevealed && sideGateMet ? (
                <Check className="w-3.5 h-3.5 text-[#4ade80] shrink-0" strokeWidth={2.4} aria-hidden="true" />
              ) : null}
            </span>
          </div>
        </div>

        {/* Audition Track Switcher for Artists / Albums */}
        {showAuditionSwitcher ? (
          <div
            className="grid grid-cols-3 gap-1.5"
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
                  className="gm-audition-pill px-2 py-1.5 text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer truncate"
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
      </div>

      {/* Progressive Expanding Split Vote Bar */}
      {!isRevealed ? (
        <button
          type="button"
          data-unlocked="false"
          onClick={onRevealCorner ?? onTogglePlay}
          className="mb-btn-pick gm-cta-crimson w-full min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-mono font-bold tracking-[0.12em] uppercase inline-flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C0C0C0]"
        >
          <LockKey size={15} weight="duotone" className="shrink-0 opacity-80" aria-hidden="true" />
          <span className="truncate">{ctaLabel}</span>
        </button>
      ) : (
        <div
          className="gm-vote-split-bar flex items-stretch w-full"
          data-unlocked={canVote ? 'true' : 'false'}
        >
          <button
            type="button"
            disabled={!canVote}
            data-unlocked={canVote ? 'true' : 'false'}
            onClick={onVote}
            className={`mb-btn-pick relative overflow-hidden flex-1 min-w-0 min-h-[46px] px-4 py-2.5 text-xs sm:text-sm font-mono font-bold tracking-[0.12em] uppercase inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C0C0C0] ${
              canVote ? 'gm-cta-forest cursor-pointer' : 'gm-cta-locked'
            }`}
          >
            {!canVote ? (
              <span
                className="gm-vote-progress-fill"
                style={{ width: `${clampedProgressPct}%` }}
                aria-hidden="true"
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center justify-center gap-2 min-w-0">
              {canVote ? (
                <PhosphorCrown size={16} weight="duotone" className="shrink-0" aria-hidden="true" />
              ) : (
                <LockKey size={15} weight="duotone" className="shrink-0 opacity-80" aria-hidden="true" />
              )}
              <span className="truncate">{ctaLabel}</span>
            </span>
          </button>

          {extraSecondsTo30 > 0 ? (
            <button
              type="button"
              onClick={onExtendTo30s}
              disabled={!canVote || !onExtendTo30s}
              tabIndex={canVote ? 0 : -1}
              aria-hidden={!canVote}
              aria-pressed={fullPreviewEnabled}
              data-expanded={canVote ? 'true' : 'false'}
              data-active={fullPreviewEnabled ? 'true' : 'false'}
              aria-label={
                fullPreviewEnabled
                  ? `30 second preview active for Contender ${side}`
                  : `Extend Contender ${side} audio preview by ${extraSecondsTo30} seconds to 30 seconds`
              }
              className={`gm-extend-30-wing ${
                isSideA ? 'order-first gm-extend-30-wing--left' : 'order-last gm-extend-30-wing--right'
              }`}
            >
              <span>{fullPreviewEnabled ? '30s' : `+${extraSecondsTo30}s`}</span>
            </button>
          ) : null}
        </div>
      )}
    </article>
  );
};
