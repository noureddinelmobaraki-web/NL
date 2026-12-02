/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Multi-stage live progress card with elapsed timer, realistic ETA badge,
 * smooth progress indicator, and working Cancel button.
 */

import React from 'react';
import { CheckCircle2, Clock, Loader2, Scissors, Sparkles, XCircle } from 'lucide-react';
import type { AiImageTierOption, GenerationProgressStage } from '../aiImagesTypes';

interface GenerationProgressCardProps {
  stage: GenerationProgressStage;
  elapsedMs: number;
  tier: AiImageTierOption;
  isSignedIn: boolean;
  transparentBg?: boolean;
  onCancel: () => void;
}

export const GenerationProgressCard: React.FC<GenerationProgressCardProps> = ({
  stage,
  elapsedMs,
  tier,
  isSignedIn,
  transparentBg = false,
  onCancel,
}) => {
  const stages: readonly {
    id: GenerationProgressStage;
    stepNum: number;
    labelAr: string;
  }[] = transparentBg
    ? [
        { id: 'enhancing', stepNum: 1, labelAr: 'تحسين وتوسيع الوصف' },
        { id: 'generating', stepNum: 2, labelAr: 'توليد الصورة عبر أسرع مزود' },
        { id: 'cutting_bg', stepNum: 3, labelAr: 'تفريغ الخلفية إلى PNG شفاف' },
      ]
    : [
        { id: 'enhancing', stepNum: 1, labelAr: 'تحسين وتوسيع الوصف' },
        { id: 'generating', stepNum: 2, labelAr: 'معالجة وتوليد الصورة' },
        { id: 'finalizing', stepNum: 3, labelAr: 'تجهيز العرض والحفظ في خزينتك' },
      ];

  const elapsedSec = elapsedMs / 1000;
  const activeIndex = Math.max(
    0,
    stages.findIndex((s) => s.id === stage),
  );

  const targetSec = Math.max(4, (tier.etaMinSec + tier.etaMaxSec) / 2);
  const rawPct =
    stage === 'enhancing'
      ? Math.min(22, 8 + elapsedSec * 9)
      : stage === 'cutting_bg'
        ? 88
        : stage === 'finalizing'
          ? 96
          : Math.min(86, 22 + (1 - Math.exp(-elapsedSec / targetSec)) * 64);
  const progressPct = Math.round(rawPct);

  return (
    <div
      dir="rtl"
      className="flex min-h-[380px] flex-col justify-between rounded-2xl border border-white/15 bg-[#09090b] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.95)]"
    >
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-black">
              {stage === 'cutting_bg' ? (
                <Scissors className="h-5 w-5 animate-pulse text-white" />
              ) : (
                <Loader2 className="h-5 w-5 animate-spin text-white" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {stage === 'cutting_bg'
                  ? 'جاري تفريغ الخلفية إلى PNG شفاف...'
                  : 'جاري تنفيذ المهمة البصرية...'}
              </h3>
              <p dir="ltr" className="text-right text-[11px] text-zinc-400">
                {tier.name}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black px-3 py-1.5 text-[11px] text-zinc-200">
            <Clock className="h-3.5 w-3.5 text-zinc-400" />
            <span className="font-mono tabular-nums">
              الوقت المنقضي: {elapsedSec.toFixed(1)} ث
            </span>
            <span className="text-zinc-600">·</span>
            <span className="text-zinc-300">الوقت المتوقع: {tier.etaLabelAr}</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-zinc-400">تقدم المعالجة</span>
            <span className="font-mono font-semibold text-white">{progressPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full border border-white/10 bg-black">
            <div
              className="h-full rounded-full bg-white transition-all duration-300 ease-out"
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
                    ? 'border-white/40 bg-white/[0.06] text-white'
                    : isCompleted
                      ? 'border-white/20 bg-black text-zinc-200'
                      : 'border-white/10 bg-black/60 text-zinc-500'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold">
                    0{item.stepNum}
                  </span>
                  {isCompleted ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-white" />
                  ) : isActive ? (
                    <Sparkles className="h-3.5 w-3.5 animate-pulse text-white" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-zinc-700" />
                  )}
                </div>
                <p className="text-xs font-semibold leading-snug">
                  {item.id === 'finalizing' && !isSignedIn
                    ? 'تجهيز العرض عالي الدقة'
                    : item.labelAr}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer with Cancel Button */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        <p className="text-[11px] text-zinc-400">
          يمكنك اختيار موديل آخر وإطلاق مهمة جديدة بالتوازي دون انتظار انتهاء هذه المهمة.
        </p>

        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-black px-4 py-2 text-xs font-bold text-white transition hover:border-white hover:bg-white hover:text-black"
        >
          <XCircle className="h-4 w-4" />
          <span>إلغاء المهمة</span>
        </button>
      </div>
    </div>
  );
};

export default GenerationProgressCard;
