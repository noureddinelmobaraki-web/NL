/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Multi-stage live progress card with elapsed timer, realistic ETA badge,
 * smooth progress indicator, and working Cancel button.
 */

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Loader2, Scissors, Sparkles, XCircle } from 'lucide-react';
import type { AiImageTierOption, GenerationProgressStage } from '../aiImagesTypes';

interface GenerationProgressCardProps {
  stage: GenerationProgressStage;
  startedAt?: number;
  autoEnhancePrompt?: boolean;
  elapsedMs?: number;
  tier: AiImageTierOption;
  isSignedIn: boolean;
  transparentBg?: boolean;
  onCancel: () => void;
}

export const GenerationProgressCard: React.FC<GenerationProgressCardProps> = ({
  stage,
  startedAt,
  autoEnhancePrompt = false,
  elapsedMs,
  tier,
  isSignedIn,
  transparentBg = false,
  onCancel,
}) => {
  const [liveElapsedMs, setLiveElapsedMs] = useState<number>(() =>
    startedAt !== undefined ? Math.max(0, Date.now() - startedAt) : (elapsedMs ?? 0),
  );

  useEffect(() => {
    if (startedAt === undefined) return;
    setLiveElapsedMs(Math.max(0, Date.now() - startedAt));
    const intervalId = window.setInterval(() => {
      setLiveElapsedMs(Math.max(0, Date.now() - startedAt));
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [startedAt]);

  const effectiveElapsedMs = startedAt !== undefined ? liveElapsedMs : (elapsedMs ?? 0);
  const effectiveStage: GenerationProgressStage =
    stage === 'cutting_bg' || stage === 'finalizing'
      ? stage
      : autoEnhancePrompt && effectiveElapsedMs < 900
        ? 'enhancing'
        : stage;

  const stages: readonly {
    id: GenerationProgressStage;
    stepNum: number;
    label: string;
  }[] = transparentBg
    ? [
        { id: 'enhancing', stepNum: 1, label: 'Optimizing prompt' },
        { id: 'generating', stepNum: 2, label: 'Rendering image' },
        { id: 'cutting_bg', stepNum: 3, label: 'Transparent PNG cutout' },
      ]
    : [
        { id: 'enhancing', stepNum: 1, label: 'Optimizing prompt' },
        { id: 'generating', stepNum: 2, label: 'Rendering image' },
        { id: 'finalizing', stepNum: 3, label: 'Finalizing output' },
      ];

  const elapsedSec = effectiveElapsedMs / 1000;
  const activeIndex = Math.max(
    0,
    stages.findIndex((s) => s.id === effectiveStage),
  );

  const targetSec = Math.max(4, (tier.etaMinSec + tier.etaMaxSec) / 2);
  const rawPct =
    effectiveStage === 'enhancing'
      ? Math.min(22, 8 + elapsedSec * 9)
      : effectiveStage === 'cutting_bg'
        ? 88
        : effectiveStage === 'finalizing'
          ? 96
          : Math.min(86, 22 + (1 - Math.exp(-elapsedSec / targetSec)) * 64);
  const progressPct = Math.round(rawPct);

  return (
    <div
      dir="ltr"
      className="nl-prism-surface flex min-h-[380px] flex-col justify-between rounded-2xl p-6"
    >
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="nl-prism-well flex h-10 w-10 items-center justify-center rounded-xl">
              {stage === 'cutting_bg' ? (
                <Scissors className="h-5 w-5 animate-pulse text-violet-700" />
              ) : (
                <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {stage === 'cutting_bg'
                  ? 'Cutting background to transparent PNG...'
                  : 'Generating image...'}
              </h3>
              <p className="text-[11px] font-medium text-slate-600">
                {tier.name}
              </p>
            </div>
          </div>

          <div className="nl-prism-well inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] text-slate-800">
            <Clock className="h-3.5 w-3.5 text-sky-700" />
            <span className="font-mono font-semibold tabular-nums">
              {elapsedSec.toFixed(1)}s
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-600">
              ETA {tier.etaMinSec}–{tier.etaMaxSec}s
            </span>
          </div>
        </div>

        {/* Frosted Optical Preview Shimmer Strip */}
        <div
          className="nl-prism-skeleton h-16 w-full rounded-xl border border-slate-900/10"
          aria-hidden="true"
        />

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-600">Progress</span>
            <span className="font-mono font-bold text-slate-900">{progressPct}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full border border-slate-900/10 bg-slate-200/80">
            <div
              className="nl-prism-shimmer-bar h-full rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* 3-Stage Stepper */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {stages.map((item, idx) => {
            const isCompleted = idx < activeIndex;
            const isActive = idx === activeIndex;
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 transition ${
                  isActive
                    ? 'border-sky-500/60 bg-white text-slate-900 shadow-[0_8px_18px_-10px_rgba(2,132,199,0.3)]'
                    : isCompleted
                      ? 'border-emerald-500/45 bg-emerald-50/75 text-emerald-950'
                      : 'border-slate-900/10 bg-white/60 text-slate-500'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold">
                    0{item.stepNum}
                  </span>
                  {isCompleted ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : isActive ? (
                    <Sparkles className="h-3.5 w-3.5 animate-pulse text-sky-600" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                  )}
                </div>
                <p className="text-xs font-semibold leading-snug">
                  {item.id === 'finalizing' && !isSignedIn
                    ? 'Preparing preview'
                    : item.label}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer with Cancel Button */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/10 pt-4">
        <p className="text-[11px] text-slate-600">
          You can pick another model and queue additional jobs in parallel.
        </p>

        <button
          type="button"
          onClick={onCancel}
          className="nl-prism-btn inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-slate-900"
        >
          <XCircle className="h-4 w-4 text-rose-600" />
          <span>Cancel</span>
        </button>
      </div>
    </div>
  );
};

export default GenerationProgressCard;
