import React, { useRef } from 'react';
import {
  Sparkles,
  Wand2,
  Globe,
  Drama,
  BookOpen,
  Loader2,
  RotateCcw,
  MessagesSquare,
  Languages,
} from 'lucide-react';
import {
  MOROCCAN_DARIJA_SAMPLE_SCRIPTS,
  VOICE_CLONE_SAMPLE_SCRIPTS,
  VOICE_CLONING_LANGUAGES,
} from '../constants/voicePromptPresets';
import {
  VOICE_SCRIPT_DIALECT_OPTIONS,
  getModelSupportedFxTags,
} from '../constants/voiceFxTags';
import { useVoiceScriptAssist } from '../hooks/useVoiceScriptAssist';
import type { VoiceCloningModelId } from '../types/voiceCloning.types';

export interface VoiceScriptComposerProps {
  script: string;
  onChangeScript: (v: string) => void;
  language: string;
  onChangeLanguage: (lang: string) => void;
  supportsDialogueTags: boolean;
  selectedModelId?: VoiceCloningModelId;
  actionLabelOverride?: string;
  actionDisabled?: boolean;
  onCloneAndSynthesize: () => void;
}

const TASHKEEL_HINT_MODELS = new Set<VoiceCloningModelId>([
  'arabic_f5_tts_v2',
  'silma_tts_v1',
]);

export const VoiceScriptComposer: React.FC<VoiceScriptComposerProps> = ({
  script,
  onChangeScript,
  language,
  onChangeLanguage,
  selectedModelId,
  actionLabelOverride,
  actionDisabled = false,
  onCloneAndSynthesize,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const assist = useVoiceScriptAssist(
    script,
    onChangeScript,
    selectedModelId,
    onChangeLanguage,
  );

  const insertTagAtCursor = (tag: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChangeScript(
        `${script}${script.endsWith(' ') || !script ? '' : ' '}${tag} `,
      );
      return;
    }
    const start = el.selectionStart ?? script.length;
    const end = el.selectionEnd ?? script.length;
    const before = script.slice(0, start);
    const after = script.slice(end);
    const padLeft = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    const padRight = after.length > 0 && !/^\s/.test(after) ? ' ' : ' ';
    const next = `${before}${padLeft}${tag}${padRight}${after}`;
    onChangeScript(next);
    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        const nextCursor =
          before.length + padLeft.length + tag.length + padRight.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const showTashkeelHint = Boolean(
    selectedModelId && TASHKEEL_HINT_MODELS.has(selectedModelId),
  );
  const isMoroccanDarijaModel = selectedModelId === 'darija_xtts_2';
  const modelFxTags = getModelSupportedFxTags(selectedModelId);

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 border border-rose-500/25 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="voice-cloning-script-input"
          className="text-xs sm:text-sm font-extrabold text-white"
        >
          2. النص المراد نطقه بالصوت المستنسخ:
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 h-11 sm:h-8 rounded-xl border border-rose-400/30 bg-black/50 text-xs text-white">
            <Globe className="w-3.5 h-3.5 text-rose-400" />
            <select
              aria-label="لغة النطق"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="bg-transparent text-base sm:text-xs font-bold focus:outline-none cursor-pointer"
            >
              {VOICE_CLONING_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-zinc-900 text-white">
                  {l.labelAr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* AI Script Toolbar (Dialect Selector + 5 One-Click Actions + Undo) */}
      <div className="p-3 rounded-xl border border-rose-400/25 bg-rose-950/20 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-rose-200">
            <Sparkles className="w-3.5 h-3.5 text-rose-400" />
            <span>مساعد النصوص والتشكيل واللهجات الذكي:</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1 px-2 h-11 sm:h-7 rounded-lg border border-rose-400/30 bg-black/55 text-[11px] text-white">
              <Languages className="w-3 h-3 text-rose-300" />
              <select
                aria-label="اللهجة أو اللغة المستهدفة"
                value={assist.selectedDialect}
                onChange={(e) =>
                  assist.handleSelectDialect(e.target.value as any)
                }
                className="bg-transparent text-base sm:text-[11px] font-bold focus:outline-none cursor-pointer"
              >
                {VOICE_SCRIPT_DIALECT_OPTIONS.map((d) => (
                  <option key={d.id} value={d.id} className="bg-zinc-900 text-white">
                    {d.labelAr}
                  </option>
                ))}
              </select>
            </div>

            {assist.canUndo && (
              <button
                type="button"
                onClick={assist.undoLastAiEdit}
                className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>تراجع</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Optional Topic Input for Model-Aware Sample Script & Dialogue Generation */}
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="voice-sample-topic-input"
            className="text-[11px] font-bold text-rose-200/90 shrink-0"
          >
            موضوع النص التجريبي (اختياري):
          </label>
          <input
            id="voice-sample-topic-input"
            type="text"
            value={assist.sampleTopic}
            onChange={(e) => assist.setSampleTopic(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !assist.isBusy) {
                e.preventDefault();
                void assist.runGenerateSample();
              }
            }}
            placeholder="قصة غموض قصيرة، إعلان حماسي، حوار درامي..."
            className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px] h-11 sm:h-8 rounded-lg border border-rose-400/30 bg-black/55 px-2.5 text-base sm:text-[11px] text-white placeholder:text-white/40 focus:border-rose-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={assist.isBusy}
            onClick={() => void assist.runDiacritizeAndFix()}
            className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 text-[11px] font-bold text-rose-100 cursor-pointer"
          >
            {assist.activeOp === 'diacritize' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <BookOpen className="w-3 h-3 text-rose-300" />
            )}
            <span>تشكيل وتصحيح</span>
          </button>

          <button
            type="button"
            disabled={assist.isBusy}
            onClick={() => void assist.runMatchDialect()}
            className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 text-[11px] font-bold text-rose-100 cursor-pointer"
          >
            {assist.activeOp === 'match_dialect' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Languages className="w-3 h-3 text-rose-300" />
            )}
            <span>مطابقة اللهجة</span>
          </button>

          <button
            type="button"
            disabled={assist.isBusy}
            onClick={() => void assist.runGenerateSample()}
            className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 text-[11px] font-bold text-rose-100 cursor-pointer"
          >
            {assist.activeOp === 'generate_sample' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3 text-rose-300" />
            )}
            <span>نص تجريبي</span>
          </button>

          <button
            type="button"
            disabled={assist.isBusy}
            onClick={() => void assist.runGenerateDialogue()}
            className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 text-[11px] font-bold text-rose-100 cursor-pointer"
          >
            {assist.activeOp === 'generate_dialogue' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <MessagesSquare className="w-3 h-3 text-rose-300" />
            )}
            <span>محادثة [S1]/[S2]</span>
          </button>

          <button
            type="button"
            disabled={assist.isBusy}
            onClick={() => void assist.runAddSmartFxTags()}
            className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 text-[11px] font-bold text-rose-100 cursor-pointer"
          >
            {assist.activeOp === 'add_fx_tags' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Drama className="w-3 h-3 text-rose-300" />
            )}
            <span>إضافة تأثيرات ذكية</span>
          </button>
        </div>

        {assist.assistError && (
          <div className="text-[11px] text-rose-300 font-semibold">
            {assist.assistError}
          </div>
        )}
      </div>

      {/* Quick Sample Scripts */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-white/60 ml-1">نصوص تجربة سريعة:</span>
        {VOICE_CLONE_SAMPLE_SCRIPTS.map((sample) => (
          <button
            key={sample.id}
            type="button"
            onClick={() => {
              onChangeScript(sample.text);
              onChangeLanguage(sample.language);
            }}
            className="text-[11px] px-2.5 py-1 rounded-lg border border-rose-400/25 bg-rose-500/10 hover:bg-rose-500/20 text-rose-100 font-semibold transition-colors cursor-pointer"
          >
            {sample.labelAr}
          </button>
        ))}
      </div>

      {/* Moroccan Darija Sample Chips when darija_xtts_2 is selected */}
      {isMoroccanDarijaModel && (
        <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl border border-amber-400/30 bg-amber-950/20">
          <span className="text-[11px] font-bold text-amber-200 ml-1">
            نصوص دارجة مغربية جاهزة:
          </span>
          {MOROCCAN_DARIJA_SAMPLE_SCRIPTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                onChangeScript(sample.text);
                onChangeLanguage(sample.language);
              }}
              className="text-[11px] px-2.5 py-1 rounded-lg border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 font-bold transition-colors cursor-pointer"
            >
              {sample.labelAr}
            </button>
          ))}
        </div>
      )}

      {/* Tashkeel Hint Badge for arabic_f5_tts_v2 & silma_tts_v1 */}
      {showTashkeelHint && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-emerald-400/30 bg-emerald-950/20 text-[11px] text-emerald-200 font-semibold">
          <BookOpen className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span>
            تلميح التشكيل: هذا المحرك يتفوق مع النصوص العربية المشكّلة (الحركات والتنوين) لإنتاج مخارج حروف فصيحة فائقة الدقة.
          </span>
        </div>
      )}

      {/* Model-Aware Manual FX Tags Bar (inserts at cursor selectionStart) */}
      <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl border border-indigo-400/30 bg-indigo-950/20">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-200 ml-1">
          <Drama className="w-3.5 h-3.5 text-indigo-300" />
          <span>رموز الانفعال والتأثيرات المدعومة لهذا المحرك:</span>
        </span>
        {modelFxTags.map((cue) => (
          <button
            key={cue.tag}
            type="button"
            title={cue.hintAr}
            onClick={() => insertTagAtCursor(cue.tag)}
            className="text-[11px] font-mono px-2.5 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            dir="ltr"
          >
            {cue.labelAr}
          </button>
        ))}
      </div>

      <textarea
        ref={textareaRef}
        id="voice-cloning-script-input"
        rows={4}
        value={script}
        onChange={(e) => onChangeScript(e.target.value)}
        placeholder="اكتب أو الصق النص العربي أو الإنجليزي المراد إلقاؤه بالبصمة الصوتية المستنسخة..."
        className="w-full rounded-2xl border border-white/15 bg-black/55 p-3.5 text-base sm:text-sm text-white placeholder:text-white/40 focus:border-rose-400 focus:outline-none leading-relaxed"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] text-white/55">
          {script.length} حرف · نصيحة: استخدام التشكيل الجزئي في العربية يمنح نطقاً أدق
        </span>

        <button
          type="button"
          disabled={actionDisabled}
          onClick={onCloneAndSynthesize}
          className="inline-flex items-center justify-center gap-2 h-11 px-7 rounded-2xl bg-gradient-to-l from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-extrabold shadow-[0_0_28px_rgba(225,29,72,0.4)] transition-all cursor-pointer"
        >
          <Wand2 className="w-4 h-4" />
          <span>{actionLabelOverride || 'استنساخ الصوت وتوليد الأداء الآن'}</span>
          <Sparkles className="w-3.5 h-3.5 text-rose-200" />
        </button>
      </div>
    </div>
  );
};
