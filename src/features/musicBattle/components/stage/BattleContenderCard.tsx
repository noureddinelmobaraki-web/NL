import React, { useEffect, useState } from 'react';
import { Check, Crown, Disc3, EyeOff, Lock, Pause, Play } from 'lucide-react';
import type { BattleSide } from '../../audio/DualBattleAudioDeck';
import type { ListenGateResult } from '../../engine/ratingEngine';
import type { AudioWarmStatus } from '../../preload/BattleAudioPrewarmer';
import type { BattleCompetitor, BattleDurationTierSec } from '../../types/battleTypes';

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
  spotlightState?: FighterSpotlightState;
  onSelectSignatureTrack?: (previewUrl: string) => void;
  onTogglePlay: () => void;
  onVote: () => void;
}

function formatSeconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(1);
}

function buildVoteCtaLabel(
  side: BattleSide,
  title: string,
  blindMode: boolean,
  gateStatus: ListenGateResult,
  remainingSelfMs: number,
  remainingOtherMs: number,
): string {
  if (gateStatus.valid) {
    return blindMode ? `Vote Side ${side}` : `Vote for ${title}`;
  }
  if (remainingSelfMs > 0) {
    return `Listen ${formatSeconds(remainingSelfMs)}s to Unlock Vote`;
  }
  const otherSide = side === 'A' ? 'B' : 'A';
  return `Listen ${formatSeconds(remainingOtherMs)}s on Side ${otherSide} to Vote`;
}

const ContenderArtworkStage: React.FC<{
  side: BattleSide;
  competitor: BattleCompetitor;
  blindMode: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  isWinner: boolean;
  listenMs: number;
  progressPct: number;
  clampedScale: number;
  onTogglePlay: () => void;
}> = ({
  side,
  competitor,
  blindMode,
  isPlaying,
  isBuffering,
  isWinner,
  listenMs,
  progressPct,
  clampedScale,
  onTogglePlay,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [competitor.id, competitor.coverUrl]);

  const accentTextClass = side === 'A' ? 'text-cyan-300' : 'text-rose-300';

  return (
    <button
      type="button"
      onClick={onTogglePlay}
      aria-label={isPlaying ? `Pause contender ${side}` : `Play contender ${side}`}
      className="mb-photo-frame group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
    >
      {blindMode ? (
        <div className="nl-mb-blind-shield">
          <EyeOff className={`w-9 h-9 ${accentTextClass}`} aria-hidden="true" />
          <span className="text-xs sm:text-sm font-semibold tracking-wide text-slate-100 text-center px-2">
            Blind Contender {side}
          </span>
          <span className="hidden sm:inline text-xs text-slate-400">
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
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400">
          <Disc3 className={`w-12 h-12 ${accentTextClass}`} aria-hidden="true" />
          <span className="text-[11px] text-slate-400">Audio Preview</span>
        </div>
      )}

      <span className="mb-corner-overlay">
        <span>
          {side}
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
          <Pause className="w-5 h-5" />
        ) : (
          <Play className="w-5 h-5 translate-x-[1px]" />
        )}
      </span>

      {isPlaying || listenMs > 0 ? (
        <div className="mb-eq" aria-hidden="true">
          <i />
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
        aria-label={`Side ${side} listen progress`}
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i style={{ '--p': clampedScale } as React.CSSProperties} />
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
  warmStatus: _warmStatus,
  listenMs,
  progressPct,
  durationTierSec,
  gateStatus,
  blindMode,
  spotlightState,
  onSelectSignatureTrack,
  onTogglePlay,
  onVote,
}) => {
  const isSideA = side === 'A';
  const remainingSelfMs = isSideA ? gateStatus.remainingAMs : gateStatus.remainingBMs;
  const remainingOtherMs = isSideA ? gateStatus.remainingBMs : gateStatus.remainingAMs;
  const sideGateMet = remainingSelfMs === 0;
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
    competitor.title,
    blindMode,
    gateStatus,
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
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        isWinner={resolvedState === 'winner'}
        listenMs={listenMs}
        progressPct={progressPct}
        clampedScale={clampedScale}
        onTogglePlay={onTogglePlay}
      />

      <div className="mb-card-info">
        <h2 className="mb-fighter-name truncate">
          {blindMode ? 'Hidden Track' : competitor.title}
        </h2>

        <p className="mb-fighter-sub truncate">
          {blindMode ? 'Hidden Artist' : `${competitor.artistName} · ${competitor.countryCode}`}
        </p>

        <div className="mb-meta-line">
          <span className="truncate">
            Elo {Math.round(competitor.eloRating)}
            {!blindMode && competitor.releaseYear ? ` · ${competitor.releaseYear}` : ''}
          </span>

          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
            {hasError ? (
              <span className="text-rose-300">Tap art to retry</span>
            ) : isBuffering ? (
              <span className="text-amber-300">Loading...</span>
            ) : (
              <span>
                {formatSeconds(listenMs)}s / {durationTierSec}s
              </span>
            )}
            {sideGateMet ? (
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            ) : null}
          </span>
        </div>
      </div>

      {!blindMode && competitor.competitorType === 'artist' && signatureTracks.length > 1 ? (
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
        disabled={!gateStatus.valid}
        data-unlocked={gateStatus.valid ? 'true' : 'false'}
        onClick={onVote}
        className="mb-btn-pick focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
      >
        <span
          className="mb-btn-pick-fill"
          style={{ '--gate-p': clampedScale } as React.CSSProperties}
          aria-hidden="true"
        />
        <span className="relative z-[1] inline-flex items-center justify-center gap-2 min-w-0">
          {gateStatus.valid ? (
            <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          )}
          <span className="truncate">{ctaLabel}</span>
        </span>
      </button>
    </article>
  );
};
