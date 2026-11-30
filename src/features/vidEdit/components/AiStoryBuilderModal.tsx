/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 1-Click AI Story-to-Video Builder Modal (`AiStoryBuilderModal.tsx`).
 * Pure Noir B&W aesthetic, zero Unicode emojis, cancellable multi-stage orchestration.
 */

import { useEffect, useRef, useState } from 'react';
import { Check, Clock, Film, Loader2, Sparkles, X } from 'lucide-react';
import { OFFICIAL_TTS_VOICES } from '../../txtToAudio/ttsConstants';
import { buildStoryVideoPipeline } from '../storyDirectorPipeline';
import type {
  MediaAssetItem,
  VidAspectRatio,
  VidEditOperation,
  VidProjectState,
} from '../vidEdit.types';

export interface AiStoryBuilderModalProps {
  project: VidProjectState;
  onApplyOps: (ops: VidEditOperation[], recordHistory?: boolean) => void;
  onAddAssets: (assets: MediaAssetItem[]) => void;
  onClose: () => void;
}

export function AiStoryBuilderModal({
  project,
  onApplyOps,
  onAddAssets,
  onClose,
}: AiStoryBuilderModalProps) {
  const [idea, setIdea] = useState('');
  const [language, setLanguage] = useState<'ar' | 'en' | 'fr'>('ar');
  const [sceneCount, setSceneCount] = useState(4);
  const [aspectRatio, setAspectRatio] = useState<VidAspectRatio>(project.aspectRatio);
  const [visualMood, setVisualMood] = useState('نوار سينمائي درامي بإضاءة عالية التباين');
  const [voice, setVoice] = useState(OFFICIAL_TTS_VOICES[0]?.name || 'Charon');
  const [enableParallax, setEnableParallax] = useState(true);

  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [stageLabel, setStageLabel] = useState('');
  const [stageStep, setStageStep] = useState<1 | 2 | 3>(1);
  const [completedScenes, setCompletedScenes] = useState(0);
  const [totalScenesCount, setTotalScenesCount] = useState(sceneCount);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!busy) return;
    const startedAt = Date.now();
    setElapsedMs(0);
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [busy]);

  const handleBuild = async () => {
    if (!idea.trim() || busy) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy(true);
    setError(null);
    setPercent(4);
    setStageStep(1);
    setCompletedScenes(0);
    setTotalScenesCount(sceneCount);
    setStageLabel('كتابة السيناريو والمشاهد...');

    try {
      const result = await buildStoryVideoPipeline({
        idea: idea.trim(),
        language,
        sceneCount,
        visualMood: visualMood.trim() || 'cinematic noir',
        aspectRatio,
        voice,
        enableParallaxCutouts: enableParallax,
        project,
        onProgress: (p) => {
          setPercent(p.percent);
          setStageLabel(p.stageLabel);
          if (p.stageStep) setStageStep(p.stageStep);
          if (typeof p.completedScenes === 'number') setCompletedScenes(p.completedScenes);
          if (typeof p.totalScenes === 'number') setTotalScenesCount(p.totalScenes);
        },
        signal: ac.signal,
      });

      onAddAssets(result.assets);
      onApplyOps(result.operations, true);
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('تم إلغاء البناء.');
      } else {
        setError(err instanceof Error ? err.message : 'تعذّر بناء القصة الآن.');
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#09090b] border border-white/15 shadow-2xl overflow-hidden text-white">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Film size={16} />
            <span>بناء فيديو قصة كامل بالذكاء الاصطناعي</span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
          <div className="space-y-1.5">
            <label className="text-white/80 font-medium block">فكرة القصة أو القصيدة أو النص</label>
            <textarea
              rows={4}
              dir="auto"
              disabled={busy}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder="اكتب فكرة فيديو أو مقطعاً شعرياً أو قصة قصيرة وسيتكفل الاستوديو بتأليف المشاهد والصوت والصور والترجمة..."
              className="w-full px-3 py-2 rounded-lg bg-black border border-white/15 text-white text-xs resize-none focus:outline-none focus:border-white/40"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-white/65 text-[11px] block">اللغة</label>
              <select
                disabled={busy}
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'ar' | 'en' | 'fr')}
                className="w-full px-2.5 py-2 rounded-lg bg-black border border-white/15 text-white text-xs"
              >
                <option value="ar">العربية</option>
                <option value="en">English</option>
                <option value="fr">Français</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-white/65 text-[11px] block">المقاس</label>
              <select
                disabled={busy}
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as VidAspectRatio)}
                className="w-full px-2.5 py-2 rounded-lg bg-black border border-white/15 text-white text-xs"
              >
                <option value="9:16">9:16 عمودي (Reels)</option>
                <option value="16:9">16:9 أفقي (Cinema)</option>
                <option value="1:1">1:1 مربع</option>
              </select>
            </div>

            <div className="space-y-1 col-span-2 sm:col-span-1">
              <label className="text-white/65 text-[11px] block">عدد المشاهد ({sceneCount})</label>
              <input
                type="range"
                min={3}
                max={8}
                step={1}
                disabled={busy}
                value={sceneCount}
                onChange={(e) => setSceneCount(Number(e.target.value))}
                className="w-full accent-white mt-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-white/65 text-[11px] block">الطابع البصري</label>
              <input
                type="text"
                dir="auto"
                disabled={busy}
                value={visualMood}
                onChange={(e) => setVisualMood(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-black border border-white/15 text-white text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-white/65 text-[11px] block">صوت الراوي</label>
              <select
                disabled={busy}
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-black border border-white/15 text-white text-xs"
              >
                {OFFICIAL_TTS_VOICES.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.displayLabel || v.name} — {v.accent}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={busy}
              checked={enableParallax}
              onChange={(e) => setEnableParallax(e.target.checked)}
              className="accent-white"
            />
            <span>فصل العناصر تلقائياً لعمق 2.5D Parallax في المشاهد المناسبة</span>
          </label>

          {busy && (
            <div className="rounded-xl bg-[#111113] border border-white/15 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 text-[11px] text-white/85">
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  <Loader2 size={13} className="animate-spin shrink-0" />
                  <span className="truncate">{stageLabel}</span>
                </span>
                <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums text-white/75">
                  <span className="flex items-center gap-1">
                    <Clock size={11} />
                    <span>{(elapsedMs / 1000).toFixed(1)} ث</span>
                  </span>
                  <span className="text-white font-semibold">{percent}%</span>
                </div>
              </div>

              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-300"
                  style={{ width: `${percent}%` }}
                />
              </div>

              <ol className="space-y-1.5 text-[11px]">
                {[
                  {
                    step: 1 as const,
                    label: '1. كتابة السيناريو والمشاهد (1–3 ث)',
                  },
                  {
                    step: 2 as const,
                    label: `2. توليد الصور والصوت بالتوازي (مشهد ${completedScenes} من ${totalScenesCount})`,
                  },
                  {
                    step: 3 as const,
                    label: '3. ترتيب التايملاين وإضافة الكاريوكي',
                  },
                ].map((item) => {
                  const isDone = stageStep > item.step || (item.step === 3 && percent >= 100);
                  const isActive = stageStep === item.step && !isDone;
                  return (
                    <li
                      key={item.step}
                      className={`flex items-center gap-2 transition-colors ${
                        isDone
                          ? 'text-white/90'
                          : isActive
                            ? 'text-white font-medium'
                            : 'text-white/40'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isDone
                            ? 'bg-white text-black border-white'
                            : isActive
                              ? 'border-white text-white'
                              : 'border-white/20 text-white/30'
                        }`}
                      >
                        {isDone ? (
                          <Check size={10} />
                        ) : isActive ? (
                          <Loader2 size={10} className="animate-spin" />
                        ) : (
                          <span className="text-[9px] font-mono">{item.step}</span>
                        )}
                      </span>
                      <span>{item.label}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-950/40 border border-red-400/30 px-3 py-2 text-[11px] text-red-200">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 bg-[#0d0d10] flex items-center justify-end gap-2">
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="px-4 py-2 rounded-lg bg-[#111113] border border-white/25 text-xs text-white hover:border-white/50"
            >
              إلغاء
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#111113] border border-white/10 text-xs text-white/75 hover:text-white"
              >
                إغلاق
              </button>
              <button
                type="button"
                disabled={!idea.trim()}
                onClick={() => void handleBuild()}
                className="px-4 py-2 rounded-lg bg-white text-black font-semibold text-xs hover:bg-white/90 disabled:opacity-40 flex items-center gap-1.5"
              >
                <Sparkles size={14} />
                <span>توليد وتجميع الفيديو الآن</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
