import React, { useRef } from 'react';
import {
  FileText,
  Languages,
  Loader2,
  Music,
  Play,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  MUSIC_STRUCTURE_SECTION_TAGS,
  MUSIC_STYLE_PRESETS,
  type MusicStylePresetChip,
} from '../constants/musicStructureTags';
import { useAiMusicAssist } from '../hooks/useAiMusicAssist';
import type { AiMusicModelSpec, AiMusicSettings } from '../types/aiMusic.types';

export interface AiMusicLyricsAndStyleComposerProps {
  selectedModel: AiMusicModelSpec;
  settings: AiMusicSettings;
  onUpdateSettings: (patch: Partial<AiMusicSettings>) => void;
  onGenerateMusic: () => void;
  batchJobCount?: number;
}

const DIALECT_OPTIONS: readonly { value: AiMusicSettings['dialect']; labelAr: string }[] = [
  { value: 'ar_msa', labelAr: 'العربية الفصحى' },
  { value: 'ar_darija_ma', labelAr: 'الدارجة المغربية' },
  { value: 'ar_egypt', labelAr: 'المصرية' },
  { value: 'ar_gulf', labelAr: 'الخليجية' },
  { value: 'ar_levant', labelAr: 'الشامية' },
  { value: 'en', labelAr: 'English' },
  { value: 'fr', labelAr: 'Français' },
];

export const AiMusicLyricsAndStyleComposer: React.FC<
  AiMusicLyricsAndStyleComposerProps
> = ({ selectedModel, settings, onUpdateSettings, onGenerateMusic, batchJobCount = 0 }) => {
  const lyricsTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const assist = useAiMusicAssist(
    settings.lyrics,
    (nextLyrics) => onUpdateSettings({ lyrics: nextLyrics }),
    settings.stylePrompt,
    (nextStyle) => onUpdateSettings({ stylePrompt: nextStyle }),
  );

  const supportsLyrics = selectedModel.controls.includes('lyrics');
  const supportsStylePrompt = selectedModel.controls.includes('stylePrompt');

  const insertSectionTagAtCursor = (tag: string) => {
    const el = lyricsTextareaRef.current;
    const current = settings.lyrics;
    if (!el) {
      const separator = current.endsWith('\n') || !current ? '' : '\n\n';
      onUpdateSettings({ lyrics: `${current}${separator}${tag}\n` });
      return;
    }

    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const prefixNewline = before.length > 0 && !before.endsWith('\n') ? '\n\n' : '';
    const suffixNewline = after.startsWith('\n') ? '' : '\n';
    const insertion = `${prefixNewline}${tag}${suffixNewline}`;
    const nextText = `${before}${insertion}${after}`;
    onUpdateSettings({ lyrics: nextText });

    requestAnimationFrame(() => {
      el.focus();
      const nextPos = before.length + insertion.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const applyStylePreset = (preset: MusicStylePresetChip) => {
    onUpdateSettings({
      stylePrompt: preset.stylePrompt,
      bpm: preset.bpm,
      musicalKey: preset.musicalKey,
    });
  };

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 border border-emerald-500/25 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-white">
          <Music className="w-4 h-4 text-emerald-400" />
          <span>تأليف الأسلوب الموسيقي وكلمات الأغنية</span>
        </div>

        <div className="flex items-center gap-1.5">
          <Languages className="w-3.5 h-3.5 text-amber-300" />
          <span className="text-[11px] text-white/75 font-bold">لغة / لهجة الغناء:</span>
          <select
            value={settings.dialect}
            onChange={(e) =>
              onUpdateSettings({
                dialect: e.target.value as AiMusicSettings['dialect'],
              })
            }
            className="h-11 sm:h-7 px-2.5 rounded-lg bg-black/60 border border-emerald-400/35 text-base sm:text-[11px] font-bold text-white focus:outline-none focus:border-emerald-400 cursor-pointer"
          >
            {DIALECT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.labelAr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Style & Genre Prompt Section */}
      {supportsStylePrompt && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-extrabold text-emerald-100">
              1. وصف الأسلوب الموسيقي والآلات (Style, Instruments, Vocal Timbre):
            </label>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={assist.isBusy}
                onClick={() => void assist.generateStylePrompt()}
                className="inline-flex items-center gap-1.5 h-11 sm:h-7 px-2.5 rounded-lg bg-gradient-to-l from-amber-500/25 to-emerald-500/25 hover:from-amber-500/40 hover:to-emerald-500/35 border border-amber-400/45 text-[11px] font-extrabold text-amber-100 transition-colors cursor-pointer disabled:opacity-45"
              >
                {assist.activeOperation === 'generate_style_prompt' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3 text-amber-300" />
                )}
                <span>ابتكار توزيع وأسلوب ذكي</span>
              </button>

              {assist.canUndoStyle && (
                <button
                  type="button"
                  onClick={assist.undoLastStyleEdit}
                  className="inline-flex items-center gap-1 h-11 sm:h-7 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-bold text-white/80 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>تراجع</span>
                </button>
              )}
            </div>
          </div>

          {/* Preset Genre Chips */}
          <div className="flex flex-wrap gap-1.5">
            {MUSIC_STYLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyStylePreset(preset)}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/30 text-[11px] font-bold text-emerald-100 transition-colors cursor-pointer"
              >
                {preset.labelAr}
              </button>
            ))}
          </div>

          <textarea
            value={settings.stylePrompt}
            onChange={(e) => onUpdateSettings({ stylePrompt: e.target.value })}
            rows={2}
            placeholder="مثال: Authentic Arabic Tarab, acoustic oud, emotional strings, warm expressive vocals, 95 BPM, D Minor..."
            className="w-full rounded-xl bg-black/50 border border-white/15 focus:border-emerald-400 px-3.5 py-2.5 text-base sm:text-xs text-white placeholder:text-white/40 focus:outline-none leading-relaxed"
          />
        </div>
      )}

      {/* Structured Lyrics Composer Section */}
      {supportsLyrics && (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-extrabold text-emerald-100 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-400" />
              <span>2. كلمات الأغنية المهيكلة (Structured Song Lyrics):</span>
            </label>

            {/* AI Lyrics Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={assist.isBusy}
                onClick={() =>
                  void assist.generateSongLyrics({
                    dialect: settings.dialect,
                    genre: settings.stylePrompt,
                  })
                }
                className="inline-flex items-center gap-1.5 h-11 sm:h-7 px-2.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/45 border border-emerald-400/45 text-[11px] font-extrabold text-emerald-100 transition-colors cursor-pointer disabled:opacity-45"
              >
                {assist.activeOperation === 'generate_lyrics' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3 text-emerald-300" />
                )}
                <span>تأليف كلمات أغنية كاملة</span>
              </button>

              <button
                type="button"
                disabled={assist.isBusy}
                onClick={() => void assist.diacritizeLyrics()}
                className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-45"
              >
                {assist.activeOperation === 'diacritize_lyrics' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3 text-amber-300" />
                )}
                <span>تشكيل الكلمات</span>
              </button>

              <button
                type="button"
                disabled={assist.isBusy}
                onClick={() => void assist.adaptLyricsDialect(settings.dialect)}
                className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-45"
              >
                {assist.activeOperation === 'match_dialect' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Languages className="w-3 h-3 text-emerald-300" />
                )}
                <span>مطابقة اللهجة</span>
              </button>

              {assist.canUndoLyrics && (
                <button
                  type="button"
                  onClick={assist.undoLastLyricsEdit}
                  className="inline-flex items-center gap-1 h-11 sm:h-7 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-[10px] font-bold text-amber-100 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>تراجع</span>
                </button>
              )}
            </div>
          </div>

          {/* Section Structure Tag Chips ([Intro], [Verse], [Chorus]...) */}
          <div className="p-2 rounded-xl bg-black/40 border border-white/10 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold text-emerald-200/80 ml-1">
              إدراج مقاطع الأغنية عند المؤشر:
            </span>
            {MUSIC_STRUCTURE_SECTION_TAGS.map((item) => (
              <button
                key={item.tag}
                type="button"
                title={item.hintAr}
                onClick={() => insertSectionTagAtCursor(item.tag)}
                className="px-2 py-0.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/30 text-[11px] font-mono font-bold text-emerald-100 transition-colors cursor-pointer"
              >
                {item.labelAr}
              </button>
            ))}
          </div>

          <textarea
            ref={lyricsTextareaRef}
            value={settings.lyrics}
            onChange={(e) => onUpdateSettings({ lyrics: e.target.value })}
            rows={7}
            placeholder="اكتب كلمات الأغنية مع تقسيم المقاطع مثل [Intro] و [Verse] و [Chorus] أو اكتب [Instrumental] لمقطوعة موسيقية بدون غناء..."
            className="w-full rounded-2xl bg-black/55 border border-white/15 focus:border-emerald-400 p-3.5 text-base sm:text-sm text-white placeholder:text-white/40 focus:outline-none leading-relaxed"
          />
        </div>
      )}

      {assist.assistError && (
        <div className="text-[11px] text-amber-200 bg-amber-500/15 border border-amber-400/30 rounded-xl px-3 py-2">
          {assist.assistError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-[11px] text-white/60">
          المحرك النشط: <strong className="text-emerald-300">{selectedModel.titleAr}</strong>
        </span>

        <button
          type="button"
          onClick={onGenerateMusic}
          className="inline-flex items-center gap-2 h-11 px-6 rounded-2xl bg-gradient-to-l from-emerald-500 to-amber-500 hover:from-emerald-400 hover:to-amber-400 text-slate-950 text-xs sm:text-sm font-extrabold shadow-[0_10px_28px_rgba(16,185,129,0.38)] transition-all cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>
            {batchJobCount > 0
              ? `توليد متوازي (${batchJobCount} مهمة)`
              : selectedModel.mode === 'stems_mastering'
                ? selectedModel.id === 'bs_roformer_sep'
                  ? 'فصل الغناء عن الموسيقى الآن'
                  : 'ترميم وماسترينغ 48kHz الآن'
                : selectedModel.mode === 'singing_vc'
                  ? 'تحويل الصوت الغنائي وتوليد الأداء'
                  : 'تأليف وتوليد الأغنية الآن'}
          </span>
        </button>
      </div>
    </div>
  );
};
