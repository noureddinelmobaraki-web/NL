import React, { useEffect, useState } from 'react';
import {
  Crown as PhosphorCrown,
  Disc,
  EyeSlash,
  LockKey,
  Pause as PhosphorPause,
  Play as PhosphorPlay,
} from '@phosphor-icons/react';
import { Check } from 'lucide-react';
import type { BattleSide } from '../../audio/DualBattleAudioDeck';
import type { ListenGateResult } from '../../engine/ratingEngine';
import type { AudioWarmStatus } from '../../preload/BattleAudioPrewarmer';
import type { BattleCompetitor, BattleDurationTierSec } from '../../types/battleTypes';
import { HolographicContenderDisc } from '../chrome/Y2kChromeMotifs';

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
  onRevealCorner?: () => void;
  onTogglePlay: () => void;
  onVote: () => void;
}

function formatSeconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(1);
}

function buildVoteCtaLabel(
  side: BattleSide,
  artistName: string,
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
    return blindMode
      ? `Vote ${side === 'A' ? 'Red' : 'Blue'} Corner`
      : `Vote ${artistName}`;
  }
  if (remainingSelfMs > 0) {
    return `Listen ${formatSeconds(remainingSelfMs)}s to Unlock`;
  }
  const otherCorner = side === 'A' ? 'Blue Corner' : 'Red Corner';
  return `Waiting for ${otherCorner} (${formatSeconds(remainingOtherMs)}s)`;
}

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

  useEffect(() => {
    setImgFailed(false);
  }, [competitor.id, competitor.coverUrl]);

  const isRed = side === 'A';
  const cornerLabel = isRed ? 'RED CORNER' : 'BLUE CORNER';
  const accentTextClass = isRed ? 'text-[#e879a0]' : 'text-[#7cd3e8]';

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
        ) : competitor.coverUrl && !imgFailed ? (
          <img
            src={competitor.coverUrl}
            alt={`${competitor.title} by ${competitor.artistName}`}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="mb-photo-img"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#a5d2e3]">
            <Disc size={46} weight="duotone" className={accentTextClass} aria-hidden="true" />
            <span className="text-[11px] text-[#a5d2e3]">Audio Preview</span>
          </div>
        )}

        <span className="mb-corner-overlay">
          <span>
            {cornerLabel}
            {competitor.seed ? ` · #${competitor.seed}` : ''}
          </span>
        </span>

        {!blindMode ? (
          <span className="mb-country-overlay">{competitor.countryCode}</span>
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

  const signatureTracks = (competitor.signatureTracks ?? []).slice(0, 3);
  const defaultSigUrl =
    competitor.previewUrl ?? competitor.signatureTracks?.[0]?.previewUrl ?? '';
  const [selectedSigUrl, setSelectedSigUrl] = useState<string>(defaultSigUrl);

  useEffect(() => {
    setSelectedSigUrl(defaultSigUrl);
  }, [competitor.id, defaultSigUrl]);

  const ctaLabel = buildVoteCtaLabel(
    side,
    competitor.artistName,
    blindMode,
    isRevealed,
    canVote,
    remainingSelfMs,
    remainingOtherMs,
  );

  return (
    <article
      className="mb-fighter"
      data-side={isSideA ? 'a' : 'b'}
      data-state={resolvedState}
      data-paused={!isPlaying ? 'true' : 'false'}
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
        <h2 className="mb-fighter-name truncate">
          {!isRevealed
            ? 'MYSTERY CONTENDER'
            : blindMode
              ? 'Hidden Track'
              : competitor.title}
        </h2>

        <p className="mb-fighter-sub truncate">
          {!isRevealed
            ? 'Waiting for Red Corner preview...'
            : blindMode
              ? 'Hidden Artist'
              : `${competitor.artistName} · ${competitor.countryCode}`}
        </p>

        <div className="mb-meta-line">
          <span className="truncate">
            {!isRevealed
              ? 'Blue Corner'
              : `Elo ${Math.round(competitor.eloRating)}${!blindMode && competitor.releaseYear ? ` · ${competitor.releaseYear}` : ''}`}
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

      {isRevealed && !blindMode && competitor.competitorType === 'artist' && signatureTracks.length > 1 ? (
        <div className="mb-track-pills" role="group" aria-label="Signature tracks">
          {signatureTracks.map((track, idx) => {
            const url = track.previewUrl ?? '';
            const activePill = Boolean(url && url === selectedSigUrl);
            return (
              <button
                key={`${track.provider}-${track.externalId}-${idx}`}
                type="button"
                className="mb-track-pill"
                data-active={activePill ? 'true' : 'false'}
                onClick={() => {
                  if (!url) return;
                  setSelectedSigUrl(url);
                  onSelectSignatureTrack?.(url);
                }}
              >
                {track.title ?? `Track ${idx + 1}`}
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
