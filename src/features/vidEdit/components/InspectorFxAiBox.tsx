/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Inline "ابتكر بالذكاء الاصطناعي" AI creator boxes for Filters, Animations, Transitions, and Caption Styles.
 * Strict Noir UI, zero Unicode emojis, zero provider/model brand names.
 */

import { useState } from 'react';
import { Loader2, Sparkles, Trash2 } from 'lucide-react';
import {
  loadSavedAiAnimations,
  loadSavedAiCaptionStyles,
  loadSavedAiFilters,
  removeSavedAiFilter,
  saveAiAnimationToLibrary,
  saveAiCaptionStyleToLibrary,
  saveAiFilterToLibrary,
  type SavedAiAnimation,
  type SavedAiCaptionStyle,
  type SavedAiFilter,
} from '../customFxLibrary';
import {
  createAiAnimation,
  createAiCaptionStyle,
  createAiFilter,
  createAiTransition,
} from '../vidAiClient';
import type {
  CaptionStyleSpec,
  FilterRecipe,
  MotionKeyframe,
  TransitionRecipe,
} from '../vidEdit.types';

export function FilterAiCreatorBox({
  activePresetId,
  onApplyFilter,
}: {
  activePresetId: string;
  onApplyFilter: (filter: FilterRecipe) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedAiFilter[]>(() => loadSavedAiFilters());

  const handleGenerate = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createAiFilter(prompt.trim());
      onApplyFilter(res.filter);
      const next = saveAiFilterToLibrary({
        name: res.name,
        summary: res.summary,
        filter: res.filter,
      });
      setSaved(next);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر ابتكار الفلتر.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg bg-[#111113] border border-white/15 p-3 space-y-2.5">
      <div className="flex items-center gap-1.5 font-semibold text-white">
        <Sparkles size={13} />
        <span>ابتكر فلتر بالوصف (AI)</span>
      </div>
      <div className="flex gap-1.5">
        <input
          type="text"
          dir="auto"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleGenerate();
          }}
          placeholder="مثال: طابع فيلم تسعيناتي داكن مع توهج وحبوب 35mm"
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-black border border-white/10 text-white text-[11px] focus:outline-none focus:border-white/35"
        />
        <button
          type="button"
          disabled={!prompt.trim() || busy}
          onClick={() => void handleGenerate()}
          className="px-3 py-1.5 rounded bg-white text-black font-semibold text-[11px] hover:bg-white/90 disabled:opacity-40 shrink-0 flex items-center gap-1"
        >
          {busy ? <Loader2 size={12} className="animate-spin" /> : <span>ابتكار</span>}
        </button>
      </div>
      {error && <p className="text-[10px] text-red-300">{error}</p>}

      {saved.length > 0 && (
        <div className="pt-2 border-t border-white/10 space-y-1.5">
          <div className="text-[10px] font-semibold text-white/60">فلاتري المبتكرة</div>
          <div className="grid grid-cols-2 gap-1.5">
            {saved.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded border text-[10px] ${
                  activePresetId === item.filter.presetId
                    ? 'bg-white text-black border-white font-semibold'
                    : 'bg-black text-white/80 border-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyFilter(item.filter)}
                  className="truncate text-right flex-1"
                  title={item.summary || item.name}
                >
                  {item.name}
                </button>
                <button
                  type="button"
                  onClick={() => setSaved(removeSavedAiFilter(item.id))}
                  className="opacity-50 hover:opacity-100 shrink-0"
                  title="حذف"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AnimationAiCreatorBox({
  targetKind,
  onApplyKeyframes,
}: {
  targetKind: 'media' | 'overlay' | 'cutout';
  onApplyKeyframes: (keyframes: MotionKeyframe[]) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedAiAnimation[]>(() => loadSavedAiAnimations());

  const handleGenerate = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createAiAnimation(prompt.trim(), targetKind);
      onApplyKeyframes(res.keyframes);
      setSaved(
        saveAiAnimationToLibrary({
          name: res.name,
          summary: res.summary,
          keyframes: res.keyframes,
        }),
      );
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر ابتكار الحركة.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg bg-black/50 border border-white/15 p-2.5 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
        <Sparkles size={12} />
        <span>ابتكر حركة بالوصف (AI)</span>
      </div>
      <div className="flex gap-1.5">
        <input
          type="text"
          dir="auto"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleGenerate();
          }}
          placeholder="مثال: دخول سريع من الأسفل مع ارتداد نابض"
          className="flex-1 min-w-0 px-2 py-1 rounded bg-black border border-white/10 text-white text-[11px] focus:outline-none focus:border-white/35"
        />
        <button
          type="button"
          disabled={!prompt.trim() || busy}
          onClick={() => void handleGenerate()}
          className="px-2.5 py-1 rounded bg-white text-black font-semibold text-[10px] hover:bg-white/90 disabled:opacity-40 shrink-0"
        >
          {busy ? <Loader2 size={11} className="animate-spin" /> : 'ابتكار'}
        </button>
      </div>
      {error && <p className="text-[10px] text-red-300">{error}</p>}
      {saved.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1">
          {saved.slice(0, 6).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onApplyKeyframes(item.keyframes)}
              className="px-2 py-1 rounded bg-[#111113] border border-white/10 text-[10px] text-white/80 hover:text-white hover:border-white/30"
              title={item.summary}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TransitionAiCreatorBox({
  onApplyTransition,
}: {
  onApplyTransition: (edge: 'in' | 'out', transition: TransitionRecipe) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [edge, setEdge] = useState<'in' | 'out'>('in');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createAiTransition(prompt.trim());
      onApplyTransition(edge, res.transition);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر ابتكار الانتقال.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg bg-black/50 border border-white/15 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
          <Sparkles size={12} />
          <span>ابتكر انتقال بالوصف (AI)</span>
        </span>
        <select
          value={edge}
          onChange={(e) => setEdge(e.target.value as 'in' | 'out')}
          className="px-1.5 py-0.5 rounded bg-black border border-white/10 text-[10px] text-white"
        >
          <option value="in">دخول</option>
          <option value="out">خروج</option>
        </select>
      </div>
      <div className="flex gap-1.5">
        <input
          type="text"
          dir="auto"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleGenerate();
          }}
          placeholder="مثال: سحب سريع مع انزياح ألوان RGB"
          className="flex-1 min-w-0 px-2 py-1 rounded bg-black border border-white/10 text-white text-[11px] focus:outline-none focus:border-white/35"
        />
        <button
          type="button"
          disabled={!prompt.trim() || busy}
          onClick={() => void handleGenerate()}
          className="px-2.5 py-1 rounded bg-white text-black font-semibold text-[10px] hover:bg-white/90 disabled:opacity-40 shrink-0"
        >
          {busy ? <Loader2 size={11} className="animate-spin" /> : 'تطبيق'}
        </button>
      </div>
      {error && <p className="text-[10px] text-red-300">{error}</p>}
    </div>
  );
}

export function CaptionStyleAiCreatorBox({
  onApplyStyle,
}: {
  onApplyStyle: (style: CaptionStyleSpec) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedAiCaptionStyle[]>(() => loadSavedAiCaptionStyles());

  const handleGenerate = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createAiCaptionStyle(prompt.trim());
      onApplyStyle(res.style);
      setSaved(saveAiCaptionStyleToLibrary({ name: res.name, style: res.style }));
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر ابتكار الستايل.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg bg-black/50 border border-white/15 p-2.5 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
        <Sparkles size={12} />
        <span>ابتكر ستايل ترجمة بالوصف (AI)</span>
      </div>
      <div className="flex gap-1.5">
        <input
          type="text"
          dir="auto"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleGenerate();
          }}
          placeholder="مثال: خط عربي عريض متوهج بلون أبيض وظل عميق"
          className="flex-1 min-w-0 px-2 py-1 rounded bg-black border border-white/10 text-white text-[11px] focus:outline-none focus:border-white/35"
        />
        <button
          type="button"
          disabled={!prompt.trim() || busy}
          onClick={() => void handleGenerate()}
          className="px-2.5 py-1 rounded bg-white text-black font-semibold text-[10px] hover:bg-white/90 disabled:opacity-40 shrink-0"
        >
          {busy ? <Loader2 size={11} className="animate-spin" /> : 'تطبيق'}
        </button>
      </div>
      {error && <p className="text-[10px] text-red-300">{error}</p>}
      {saved.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1">
          {saved.slice(0, 4).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onApplyStyle(item.style)}
              className="px-2 py-1 rounded bg-[#111113] border border-white/10 text-[10px] text-white/80 hover:text-white"
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
