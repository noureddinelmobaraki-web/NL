/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Searchable & filterable 30-voice picker for `Txt to Audio` Studio,
 * with instant Play/Stop voice sample preview and optional custom Voice ID (`voice_...`) override.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Mic2, Play, Search, Square } from 'lucide-react';
import { OFFICIAL_TTS_VOICES, type TtsVoiceTone } from '../ttsConstants';
import { fetchVoicePreviewSampleBlob } from '../ttsClient';

export interface TtsVoicePickerProps {
  selectedVoice: string;
  customVoiceId: string;
  onSelectVoice: (voiceName: string) => void;
  onChangeCustomVoiceId: (val: string) => void;
}

const TONE_FILTERS: ReadonlyArray<{ id: TtsVoiceTone; label: string }> = [
  { id: 'all', label: `الكل (${OFFICIAL_TTS_VOICES.length})` },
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
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const [loadingVoice, setLoadingVoice] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewObjectUrlRef = useRef<string | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);

  const stopPreview = useCallback(() => {
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.removeAttribute('src');
      previewAudioRef.current.load();
    }
    if (previewObjectUrlRef.current) {
      URL.revokeObjectURL(previewObjectUrlRef.current);
      previewObjectUrlRef.current = null;
    }
    setPreviewingVoice(null);
    setLoadingVoice(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPreview();
    };
  }, [stopPreview]);

  const handleTogglePreview = useCallback(
    async (e: React.MouseEvent, voiceName: string) => {
      e.stopPropagation();

      if (previewingVoice === voiceName || loadingVoice === voiceName) {
        stopPreview();
        return;
      }

      stopPreview();
      const controller = new AbortController();
      previewAbortRef.current = controller;
      setLoadingVoice(voiceName);

      try {
        const blob = await fetchVoicePreviewSampleBlob(voiceName, controller.signal);
        if (controller.signal.aborted) return;

        const url = URL.createObjectURL(blob);
        previewObjectUrlRef.current = url;
        const audio = new Audio(url);
        previewAudioRef.current = audio;

        audio.onended = () => {
          setPreviewingVoice((curr) => (curr === voiceName ? null : curr));
        };
        audio.onerror = () => {
          setPreviewingVoice((curr) => (curr === voiceName ? null : curr));
        };

        setLoadingVoice(null);
        setPreviewingVoice(voiceName);
        await audio.play();
      } catch {
        if (!controller.signal.aborted) {
          setLoadingVoice(null);
          setPreviewingVoice(null);
        }
      }
    },
    [loadingVoice, previewingVoice, stopPreview],
  );

  const filteredVoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OFFICIAL_TTS_VOICES.filter((v) => {
      if (tone !== 'all' && v.tone !== tone) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        (v.displayLabel && v.displayLabel.toLowerCase().includes(q)) ||
        v.character.toLowerCase().includes(q) ||
        v.arNote.toLowerCase().includes(q)
      );
    });
  }, [query, tone]);

  const customValid =
    customVoiceId.trim().length > 0 &&
    /^voice_[a-zA-Z0-9_-]{3,80}$/.test(customVoiceId.trim());

  const activeVoiceLabel = useMemo(() => {
    if (customValid) return customVoiceId.trim();
    const found = OFFICIAL_TTS_VOICES.find((v) => v.name === selectedVoice);
    return found?.displayLabel || selectedVoice;
  }, [customValid, customVoiceId, selectedVoice]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
          <Mic2 className="w-4 h-4 text-violet-400 shrink-0" />
          <span>مكتبة الأصوات ({OFFICIAL_TTS_VOICES.length} صوتاً)</span>
        </div>
        <span className="text-xs font-mono text-violet-300" dir="auto">
          {activeVoiceLabel}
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
            placeholder="ابحث باسم الصوت أو الطابع (مثل خليجي، Charon، دافئ، وثائقي)..."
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
      <div className="max-h-[224px] overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pl-1">
        {filteredVoices.map((v) => {
          const isActive = !customValid && selectedVoice === v.name;
          const isSampleLoading = loadingVoice === v.name;
          const isSamplePlaying = previewingVoice === v.name;
          const label = v.displayLabel || v.name;

          return (
            <div
              key={v.name}
              onClick={() => {
                onSelectVoice(v.name);
                if (customVoiceId) onChangeCustomVoiceId('');
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectVoice(v.name);
                  if (customVoiceId) onChangeCustomVoiceId('');
                }
              }}
              className={`rounded-xl border px-2.5 py-2 text-right transition-colors cursor-pointer flex flex-col gap-1 ${
                isActive
                  ? 'border-violet-400/70 bg-violet-500/20 text-white'
                  : 'border-white/10 bg-slate-950/65 hover:border-violet-400/35 text-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={(e) => void handleTogglePreview(e, v.name)}
                  aria-label={
                    isSamplePlaying
                      ? `إيقاف معاينة ${label}`
                      : `استماع لنموذج صوت ${label}`
                  }
                  title={
                    isSamplePlaying
                      ? `إيقاف معاينة ${label}`
                      : `استماع لنموذج صوت ${label}`
                  }
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    isSamplePlaying
                      ? 'border-violet-300 bg-violet-400 text-slate-950'
                      : 'border-white/15 bg-white/[0.06] hover:bg-violet-500/25 hover:border-violet-400/50 text-violet-200'
                  }`}
                >
                  {isSampleLoading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : isSamplePlaying ? (
                    <Square className="w-2.5 h-2.5 fill-current" />
                  ) : (
                    <Play className="w-3 h-3" />
                  )}
                </button>
                <span className="text-xs font-bold font-mono truncate" dir="auto">
                  {label}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 leading-snug line-clamp-1">
                {v.arNote}
              </span>
            </div>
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
