/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Searchable & filterable 30-voice picker for Gemini 3.8 TTS Studio,
 * with optional custom Voice ID (`voice_...`) override.
 */

import { useMemo, useState } from 'react';
import { Mic2, Search } from 'lucide-react';
import { OFFICIAL_TTS_VOICES, type TtsVoiceTone } from '../ttsConstants';

export interface TtsVoicePickerProps {
  selectedVoice: string;
  customVoiceId: string;
  onSelectVoice: (voiceName: string) => void;
  onChangeCustomVoiceId: (val: string) => void;
}

const TONE_FILTERS: ReadonlyArray<{ id: TtsVoiceTone; label: string }> = [
  { id: 'all', label: 'الكل (30)' },
  { id: 'deep', label: 'عميق' },
  { id: 'warm', label: 'دافئ' },
  { id: 'calm', label: 'هادئ' },
  { id: 'bright', label: 'مشرق' },
  { id: 'dramatic', label: 'درامي' },
];

export function TtsVoicePicker({
  selectedVoice,
  customVoiceId,
  onSelectVoice,
  onChangeCustomVoiceId,
}: TtsVoicePickerProps) {
  const [query, setQuery] = useState('');
  const [tone, setTone] = useState<TtsVoiceTone>('all');

  const filteredVoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OFFICIAL_TTS_VOICES.filter((v) => {
      if (tone !== 'all' && v.tone !== tone) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.character.toLowerCase().includes(q) ||
        v.arNote.toLowerCase().includes(q)
      );
    });
  }, [query, tone]);

  const customValid =
    customVoiceId.trim().length > 0 &&
    /^voice_[a-zA-Z0-9_-]{3,80}$/.test(customVoiceId.trim());

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
          <Mic2 className="w-4 h-4 text-violet-400 shrink-0" />
          <span>اختيار الصوت (30 صوتاً رسمياً من Gemini 3.8)</span>
        </div>
        <span className="text-xs font-mono text-violet-300" dir="ltr">
          {customValid ? customVoiceId.trim() : selectedVoice}
        </span>
      </div>

      {/* Search + Tone Filters */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث باسم الصوت أو الطابع (مثل Charon, دافئ, وثائقي)..."
            className="w-full h-9 pr-9 pl-3 rounded-xl bg-slate-950/80 border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-400/60"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {TONE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTone(f.id)}
              className={`h-9 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                tone === f.id
                  ? 'bg-violet-500/25 border border-violet-400/50 text-violet-100'
                  : 'bg-slate-950/70 border border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Voice Grid */}
      <div className="max-h-[210px] overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pl-1">
        {filteredVoices.map((v) => {
          const isActive = !customValid && selectedVoice === v.name;
          return (
            <button
              key={v.name}
              type="button"
              onClick={() => {
                onSelectVoice(v.name);
                if (customVoiceId) onChangeCustomVoiceId('');
              }}
              className={`rounded-xl border px-3 py-2 text-right transition-colors cursor-pointer flex flex-col gap-0.5 ${
                isActive
                  ? 'border-violet-400/70 bg-violet-500/20 text-white'
                  : 'border-white/10 bg-slate-950/65 hover:border-violet-400/35 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold font-mono" dir="ltr">
                  {v.name}
                </span>
                <span className="text-[10px] text-slate-400 truncate" dir="ltr">
                  {v.character.split('·')[0].trim()}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 leading-snug line-clamp-1">
                {v.arNote}
              </span>
            </button>
          );
        })}
      </div>

      {/* Optional Custom Voice ID */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-white/[0.08]">
        <label
          htmlFor="tts-custom-voice-id"
          className="text-[11px] text-slate-400 shrink-0"
        >
          معرّف صوت مخصص (اختياري):
        </label>
        <input
          id="tts-custom-voice-id"
          type="text"
          dir="ltr"
          value={customVoiceId}
          onChange={(e) => onChangeCustomVoiceId(e.target.value)}
          placeholder="voice_..."
          className="flex-1 h-8 px-2.5 rounded-lg bg-slate-950/80 border border-white/10 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-violet-400/60"
        />
      </div>
    </div>
  );
}
