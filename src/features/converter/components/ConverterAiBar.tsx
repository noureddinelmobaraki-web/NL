/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Compact Monochrome Noir AI Command Bar for NL Converter.
 */

import { useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Sparkles, Terminal } from 'lucide-react';
import type { ConvertAiPlan } from '../converter.types';
import { formatFfmpegPreview } from '../ffmpegSanitizer';

export interface ConverterAiBarProps {
  hasFiles: boolean;
  isBusy: boolean;
  activePlan: ConvertAiPlan | null;
  errorMessage: string | null;
  onExecuteInstruction: (instruction: string) => void;
}

const QUICK_AI_EXAMPLES = [
  'ضغط للواتساب',
  'فيديو إلى GIF عالي الجودة',
  'استخراج الصوت MP3 320k',
  'دمج الصور في PDF',
  'قص أول 30 ثانية',
];

export function ConverterAiBar({
  hasFiles,
  isBusy,
  activePlan,
  errorMessage,
  onExecuteInstruction,
}: ConverterAiBarProps) {
  const [instruction, setInstruction] = useState('');
  const [showCommands, setShowCommands] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instruction.trim() || isBusy || !hasFiles) return;
    onExecuteInstruction(instruction.trim());
  };

  const commandPreviewText = activePlan
    ? activePlan.engine === 'ffmpeg' && activePlan.ffmpegArgs
      ? formatFfmpegPreview(activePlan.ffmpegArgs, 'input', activePlan.outputExt)
      : JSON.stringify(
          activePlan.imagePipeline || activePlan.dataPipeline || { outputExt: activePlan.outputExt },
          null,
          2,
        )
    : '';

  return (
    <section
      aria-label="محوّل الأوامر بالذكاء الاصطناعي"
      className="rounded-2xl border border-white/10 bg-[#09090b] p-4 shadow-[0_18px_50px_rgba(0,0,0,0.65)]"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <input
            type="text"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            disabled={isBusy}
            placeholder="صف التحويل المطلوب... مثال: حوّل الفيديو إلى GIF مضغوط بدون صوت وبدقة 480p"
            className="w-full rounded-xl border border-white/15 bg-black px-4 py-3 text-base sm:text-sm text-white placeholder:text-zinc-500 focus:border-white/50 focus:outline-none disabled:opacity-60"
          />
        </div>
        <button
          type="submit"
          disabled={!hasFiles || isBusy || !instruction.trim()}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:bg-white/20 disabled:text-white/45"
        >
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          <span>نفّذ بالذكاء الاصطناعي</span>
        </button>
      </form>

      {/* Quick AI chips */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {QUICK_AI_EXAMPLES.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={isBusy}
            onClick={() => {
              setInstruction(chip);
              if (hasFiles) {
                onExecuteInstruction(chip);
              }
            }}
            className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-300 transition hover:border-white/30 hover:bg-white/[0.08] hover:text-white disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {errorMessage ? (
        <div className="mt-3 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs text-zinc-200">
          {errorMessage}
        </div>
      ) : null}

      {activePlan ? (
        <div className="mt-3 rounded-xl border border-white/10 bg-black/70 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-zinc-200">{activePlan.summaryArabic}</p>
            <button
              type="button"
              onClick={() => setShowCommands((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:border-white/30 hover:text-white"
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>عرض أوامر التنفيذ</span>
              {showCommands ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
          {showCommands && commandPreviewText ? (
            <pre
              dir="ltr"
              className="mt-2.5 overflow-x-auto rounded-lg border border-white/10 bg-black p-2.5 text-left font-mono text-[11px] text-zinc-300"
            >
              {commandPreviewText}
            </pre>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
