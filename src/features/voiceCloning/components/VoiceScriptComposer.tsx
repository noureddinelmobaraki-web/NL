import React from 'react';
import { Sparkles, Wand2, Globe } from 'lucide-react';
import {
  VOICE_CLONE_SAMPLE_SCRIPTS,
  VOICE_CLONING_LANGUAGES,
} from '../constants/voicePromptPresets';

export interface VoiceScriptComposerProps {
  script: string;
  onChangeScript: (v: string) => void;
  language: string;
  onChangeLanguage: (lang: string) => void;
  supportsDialogueTags: boolean;
  onCloneAndSynthesize: () => void;
}

export const VoiceScriptComposer: React.FC<VoiceScriptComposerProps> = ({
  script,
  onChangeScript,
  language,
  onChangeLanguage,
  supportsDialogueTags,
  onCloneAndSynthesize,
}) => {
  const handleInsertTag = (tag: string) => {
    onChangeScript(`${script}${script.endsWith(' ') || !script ? '' : ' '}${tag} `);
  };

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
          <div className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-xl border border-rose-400/30 bg-black/50 text-xs text-white">
            <Globe className="w-3.5 h-3.5 text-rose-400" />
            <select
              aria-label="لغة النطق"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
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

      {/* Dia-1.6B Speaker & Expression Tags */}
      {supportsDialogueTags && (
        <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl border border-rose-400/25 bg-rose-950/20">
          <span className="text-[11px] font-bold text-rose-200">وسوم الحوار والانفعال:</span>
          {['[S1]', '[S2]', '(laughs)', '(sighs)', '(gasps)', '(clears throat)'].map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => handleInsertTag(tag)}
              className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              dir="ltr"
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      <textarea
        id="voice-cloning-script-input"
        rows={4}
        value={script}
        onChange={(e) => onChangeScript(e.target.value)}
        placeholder="اكتب أو الصق النص العربي أو الإنجليزي المراد إلقاؤه بالبصمة الصوتية المستنسخة..."
        className="w-full rounded-2xl border border-white/15 bg-black/55 p-3.5 text-xs sm:text-sm text-white placeholder:text-white/40 focus:border-rose-400 focus:outline-none leading-relaxed"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] text-white/55">
          {script.length} حرف · نصيحة: استخدام التشكيل الجزئي في العربية يمنح نطقاً أدق
        </span>

        <button
          type="button"
          onClick={onCloneAndSynthesize}
          className="inline-flex items-center justify-center gap-2 h-11 px-7 rounded-2xl bg-gradient-to-l from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white text-xs sm:text-sm font-extrabold shadow-[0_0_28px_rgba(225,29,72,0.4)] transition-all cursor-pointer"
        >
          <Wand2 className="w-4 h-4" />
          <span>استنساخ الصوت وتوليد الأداء الآن</span>
          <Sparkles className="w-3.5 h-3.5 text-rose-200" />
        </button>
      </div>
    </div>
  );
};
