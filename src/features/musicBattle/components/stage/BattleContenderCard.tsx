import React, { useEffect, useState } from 'react';
import { Check, Crown, Disc3, EyeOff, Pause, Play } from 'lucide-react';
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

function buildGateLockMessage(gateStatus: ListenGateResult): string {
  const parts: string[] = [];
  if (gateStatus.remainingAMs > 0) parts.push(`A ${(gateStatus.remainingAMs / 1000).toFixed(1)}s`);
  if (gateStatus.remainingBMs > 0) parts.push(`B ${(gateStatus.remainingBMs / 1000).toFixed(1)}s`);
  return parts.length > 0 ? `Listen ${parts.join(' · ')} to unlock` : 'Listen to unlock';
}

const FighterHeadBar: React.FC<{
  side: BattleSide;
  competitor: BattleCompetitor;
  blindMode: boolean;
  warmStatus: AudioWarmStatus;
}> = ({ side, competitor, blindMode, warmStatus }) => (
  <div className="mb-fighter-head">
    <span className="mb-corner-tag">
      <span>
        {side}
        {competitor.seed ? ` · #${competitor.seed}` : ''}
      </span>
    </span>

    <div className="flex items-center gap-1.5 min-w-0">
      {!blindMode && competitor.lineCode ? (
        <span
          className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tracking-wider text-white shrink-0"
          style={{ backgroundColor: competitor.lineColor ?? '#475569' }}
        >
          {competitor.lineCode}
        </span>
      ) : null}

      <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-[10px] font-bold tracking-wider text-slate-200 shrink-0">
        {competitor.countryCode}
      </span>

      <span className="inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap">
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            warmStatus === 'ready'
              ? 'bg-emerald-400'
              : warmStatus === 'error'
                ? 'bg-rose-400'
                : 'bg-slate-500'
          }`}
          aria-hidden="true"
        />
        <span
          className={
            warmStatus === 'ready'
              ? 'text-emerald-300'
              : warmStatus === 'error'
                ? 'text-rose-300'
                : 'text-slate-400'
          }
        >
          {warmStatus === 'ready' ? 'Ready' : warmStatus === 'error' ? 'Retry' : 'Prewarming'}
        </span>
      </span>
    </div>
  </div>
);

const FighterPhotoFrame: React.FC<{
  side: BattleSide;
  competitor: BattleCompetitor;
  blindMode: boolean;
  isPlaying: boolean;
  isWinner: boolean;
  onTogglePlay: () => void;
}> = ({ side, competitor, blindMode, isPlaying, isWinner, onTogglePlay }) => {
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
      className="mb-photo-frame group block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
    >
      {blindMode ? (
        <div className="nl-mb-blind-shield">
          <EyeOff className={`w-9 h-9 ${accentTextClass}`} aria-hidden="true" />
          <span className="text-xs sm:text-sm font-semibold tracking-wide text-slate-100 text-center px-2">
            Blind Contender {side}
          </span>
          <span className="hidden sm:inline text-xs text-slate-400">Revealed after voting</span>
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

      <div className="mb-eq" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>

      {isWinner ? <span className="mb-stamp">WINNER</span> : null}
    </button>
  );
};

const FighterTelemetryStrip: React.FC<{
  competitor: BattleCompetitor;
  blindMode: boolean;
}> = ({ competitor, blindMode }) => {
  const winRatePct =
    competitor.matchesPlayed > 0
      ? Math.round((competitor.wins / competitor.matchesPlayed) * 100)
      : null;

  return (
    <div className="mb-telemetry-strip">
      <span className="mb-stat-chip">
        <span>Elo</span>
        <b>{Math.round(competitor.eloRating)}</b>
      </span>
      {!blindMode && competitor.releaseYear ? (
        <span className="mb-stat-chip">
          <span>Year</span>
          <b>{competitor.releaseYear}</b>
        </span>
      ) : null}
      {winRatePct !== null ? (
        <span className="mb-stat-chip">
          <span>Win</span>
          <b>{winRatePct}%</b>
        </span>
      ) : null}
      {competitor.recentForm.length > 0 ? (
        <span className="mb-stat-chip">
          <span>Form</span>
          {competitor.recentForm.slice(-5).map((res, idx) => (
            <b
              key={`${competitor.id}-form-${idx}`}
              className={
                res === 'W'
                  ? 'text-emerald-300'
                  : res === 'L'
                    ? 'text-rose-300'
                    : 'text-slate-300'
              }
            >
              {res}
            </b>
          ))}
        </span>
      ) : null}
    </div>
  );
};

export const BattleContenderCard: React.FC<BattleContenderCardProps> = ({
  side,
  competitor,
  isPlaying,
  isBuffering,
  hasError,
  warmStatus,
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
  const sideGateMet = remainingSelfMs === 0;
  const clampedScale = Math.max(0, Math.min(1, progressPct / 100));
  const resolvedState: FighterSpotlightState = spotlightState ?? (isPlaying ? 'playing' : 'idle');

  const signatureTracks = (competitor.signatureTracks ?? []).slice(0, 3);
  const defaultSigUrl = competitor.previewUrl ?? competitor.signatureTracks?.[0]?.previewUrl ?? '';
  const [selectedSigUrl, setSelectedSigUrl] = useState<string>(defaultSigUrl);

  useEffect(() => {
    setSelectedSigUrl(defaultSigUrl);
  }, [competitor.id, defaultSigUrl]);

  return (
    <article
      className="mb-fighter"
      data-side={isSideA ? 'a' : 'b'}
      data-state={resolvedState}
      data-paused={!isPlaying ? 'true' : 'false'}
    >
      <FighterHeadBar side={side} competitor={competitor} blindMode={blindMode} warmStatus={warmStatus} />

      <FighterPhotoFrame
        side={side}
        competitor={competitor}
        blindMode={blindMode}
        isPlaying={isPlaying}
        isWinner={resolvedState === 'winner'}
        onTogglePlay={onTogglePlay}
      />

      <h2 className="mb-fighter-name truncate">
        {blindMode ? 'Hidden Track' : competitor.title}
      </h2>

      <p className="mb-fighter-sub truncate">
        {blindMode ? 'Hidden Artist' : competitor.artistName}
      </p>

      <FighterTelemetryStrip competitor={competitor} blindMode={blindMode} />

      {!blindMode && competitor.competitorType === 'artist' && signatureTracks.length > 1 ? (
        <div className="mb-track-pills col-span-full" role="group" aria-label="Signature tracks">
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

      <div
        className="mb-energy"
        role="progressbar"
        aria-label={`Side ${side} listen progress`}
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i style={{ '--p': clampedScale } as React.CSSProperties} />
      </div>

      <div className="mb-fighter-actions">
        <button
          type="button"
          onClick={onTogglePlay}
          className="mb-btn-replay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="font-mono tabular-nums whitespace-nowrap">
            {hasError
              ? 'Retry'
              : isBuffering
                ? 'Loading'
                : `${formatSeconds(listenMs)}s / ${durationTierSec}s`}
          </span>
          {sideGateMet ? (
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : null}
        </button>

        <button
          type="button"
          disabled={!gateStatus.valid}
          onClick={onVote}
          className="mb-btn-pick focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
        >
          <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {gateStatus.valid ? `Crown Winner ${side}` : buildGateLockMessage(gateStatus)}
          </span>
        </button>
      </div>
    </article>
  );
};
