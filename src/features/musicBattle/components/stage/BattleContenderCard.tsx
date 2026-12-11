import React, { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  Disc3,
  EyeOff,
  Pause,
  Play,
} from 'lucide-react';
import type { BattleSide } from '../../audio/DualBattleAudioDeck';
import type { ListenGateResult } from '../../engine/ratingEngine';
import type { AudioWarmStatus } from '../../preload/BattleAudioPrewarmer';
import type {
  BattleCompetitor,
  BattleDurationTierSec,
} from '../../types/battleTypes';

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

const ContenderArtworkStage: React.FC<{
  side: BattleSide;
  competitor: BattleCompetitor;
  blindMode: boolean;
  isPlaying: boolean;
  onTogglePlay: () => void;
}> = ({ side, competitor, blindMode, isPlaying, onTogglePlay }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [competitor.id, competitor.coverUrl]);

  const isSideA = side === 'A';
  const accentTextClass = isSideA ? 'text-amber-300' : 'text-cyan-300';
  const eqColorClass = isSideA ? 'bg-amber-400' : 'bg-cyan-400';

  return (
    <button
      type="button"
      onClick={onTogglePlay}
      aria-label={isPlaying ? `Pause contender ${side}` : `Play contender ${side}`}
      className="nl-mb-artwork-frame group block text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
    >
      {blindMode ? (
        <div className="nl-mb-blind-shield">
          <EyeOff className={`w-10 h-10 ${accentTextClass}`} aria-hidden="true" />
          <span className="text-sm font-semibold tracking-wide text-slate-100">
            Blind Contender {side}
          </span>
          <span className="text-xs text-slate-400">Revealed after voting</span>
        </div>
      ) : competitor.coverUrl && !imgFailed ? (
        <img
          src={competitor.coverUrl}
          alt={`${competitor.title} by ${competitor.artistName}`}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400">
          <Disc3 className={`w-14 h-14 ${accentTextClass}`} aria-hidden="true" />
          <span className="text-xs text-slate-400">Audio Preview</span>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex items-end justify-between p-3.5">
        <span
          className={`inline-flex items-center justify-center w-12 h-12 rounded-full border backdrop-blur-md transition-transform group-hover:scale-105 ${
            isPlaying
              ? isSideA
                ? 'bg-amber-400 text-slate-950 border-amber-200'
                : 'bg-cyan-400 text-slate-950 border-cyan-200'
              : 'bg-black/65 text-white border-white/25'
          }`}
        >
          {isPlaying ? (
            <Pause className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Play className="w-5 h-5 translate-x-0.5" aria-hidden="true" />
          )}
        </span>

        <div className={`nl-mb-eq ${isPlaying ? 'nl-mb-eq--playing' : ''}`} aria-hidden="true">
          <span className={`nl-mb-eq-bar ${eqColorClass}`} />
          <span className={`nl-mb-eq-bar ${eqColorClass}`} />
          <span className={`nl-mb-eq-bar ${eqColorClass}`} />
          <span className={`nl-mb-eq-bar ${eqColorClass}`} />
        </div>
      </div>
    </button>
  );
};

export const BattleContenderCard: React.FC<BattleContenderCardProps> = ({
  side,
  competitor,
  isActive,
  isPlaying,
  isBuffering,
  hasError,
  warmStatus,
  listenMs,
  progressPct,
  durationTierSec,
  gateStatus,
  blindMode,
  onTogglePlay,
  onVote,
}) => {
  const isSideA = side === 'A';
  const remainingSelfMs = isSideA ? gateStatus.remainingAMs : gateStatus.remainingBMs;
  const sideGateMet = remainingSelfMs === 0;
  const clampedScale = Math.max(0, Math.min(1, progressPct / 100));
  const accentTextClass = isSideA ? 'text-amber-300' : 'text-cyan-300';

  return (
    <article
      className={`nl-mb-card ${isSideA ? 'nl-mb-card--a' : 'nl-mb-card--b'} ${
        isActive ? 'nl-mb-card--active' : ''
      } gap-3.5`}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-mono font-bold text-xs shrink-0 ${
              isSideA
                ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                : 'bg-cyan-400/20 text-cyan-300 border border-cyan-400/40'
            }`}
          >
            {side}
          </span>
          <span className="font-mono tabular-nums text-slate-200 font-semibold whitespace-nowrap">
            {Math.round(competitor.eloRating)} ELO
          </span>
          {!blindMode && competitor.releaseYear ? (
            <>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap">
                {competitor.releaseYear}
              </span>
            </>
          ) : null}
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap">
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
            {warmStatus === 'ready' ? 'Ready' : warmStatus === 'error' ? 'Stream Retry' : 'Prewarming'}
          </span>
        </span>
      </div>

      <ContenderArtworkStage
        side={side}
        competitor={competitor}
        blindMode={blindMode}
        isPlaying={isPlaying}
        onTogglePlay={onTogglePlay}
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 font-medium text-slate-100 hover:text-white cursor-pointer whitespace-nowrap"
          >
            {isPlaying ? (
              <Pause className={`w-3.5 h-3.5 ${accentTextClass}`} aria-hidden="true" />
            ) : (
              <Play className={`w-3.5 h-3.5 ${accentTextClass}`} aria-hidden="true" />
            )}
            <span>
              {hasError
                ? 'Tap to Retry Audio'
                : isBuffering
                  ? 'Buffering...'
                  : isPlaying
                    ? `Playing Side ${side}`
                    : `Listen Side ${side}`}
            </span>
          </button>

          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-300 whitespace-nowrap">
            {sideGateMet ? <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" /> : null}
            <span>{formatSeconds(listenMs)}s / {durationTierSec}s</span>
          </span>
        </div>

        <div
          className="nl-mb-progress-track"
          role="progressbar"
          aria-label={`Side ${side} listen progress`}
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`nl-mb-progress-fill ${
              sideGateMet ? 'bg-emerald-400' : isSideA ? 'bg-amber-400' : 'bg-cyan-400'
            }`}
            style={{ transform: `scaleX(${clampedScale})` }}
          />
        </div>
      </div>

      <div className="min-h-[48px] space-y-0.5">
        <h2 className="text-base sm:text-lg font-semibold text-white leading-snug truncate">
          {blindMode ? 'Hidden Track' : competitor.title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 truncate">
          {blindMode ? 'Hidden Artist' : competitor.artistName}
        </p>
      </div>

      {competitor.recentForm.length > 0 ? (
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-white/10">
          <span>Recent Form</span>
          <div className="flex items-center gap-1.5 font-mono font-semibold">
            {competitor.recentForm.slice(-5).map((res, idx) => (
              <span
                key={`${competitor.id}-form-${idx}`}
                className={res === 'W' ? 'text-emerald-300' : res === 'L' ? 'text-rose-300' : 'text-slate-300'}
              >
                {res}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <button
        type="button"
        disabled={!gateStatus.valid}
        onClick={onVote}
        className={`nl-mb-vote-btn mt-auto w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
          gateStatus.valid
            ? isSideA
              ? 'nl-mb-vote-btn--unlocked-a cursor-pointer'
              : 'nl-mb-vote-btn--unlocked-b cursor-pointer'
            : 'bg-white/[0.05] text-slate-400 border border-white/10 cursor-not-allowed'
        }`}
      >
        <Crown className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{gateStatus.valid ? `Crown Winner ${side}` : buildGateLockMessage(gateStatus)}</span>
      </button>
    </article>
  );
};
