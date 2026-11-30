/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Multi-Speaker Dialogue Editor for NL Text-to-Audio Studio (2-4 speakers, up to 24 turns).
 */

import { Plus, Trash2, Users } from 'lucide-react';
import {
  OFFICIAL_TTS_VOICES,
  TTS_ACOUSTIC_TAGS,
  type TtsDialogueTurn,
  type TtsSpeakerConfig,
} from '../ttsConstants';

export interface TtsMultiSpeakerEditorProps {
  speakers: TtsSpeakerConfig[];
  turns: TtsDialogueTurn[];
  onChangeSpeakers: (next: TtsSpeakerConfig[]) => void;
  onChangeTurns: (next: TtsDialogueTurn[]) => void;
}

export function TtsMultiSpeakerEditor({
  speakers,
  turns,
  onChangeSpeakers,
  onChangeTurns,
}: TtsMultiSpeakerEditorProps) {
  const handleAddSpeaker = () => {
    if (speakers.length >= 4) return;
    const idx = speakers.length + 1;
    const defaultVoices = ['Charon', 'Kore', 'Fenrir', 'Leda'];
    onChangeSpeakers([
      ...speakers,
      {
        id: `sp-${Date.now()}`,
        name: `المتحدث ${idx}`,
        voice: defaultVoices[speakers.length] || 'Zephyr',
      },
    ]);
  };

  const handleSpeakerNameChange = (id: string, nextName: string) => {
    const oldSpeaker = speakers.find((s) => s.id === id);
    const prevName = oldSpeaker?.name;
    onChangeSpeakers(speakers.map((s) => (s.id === id ? { ...s, name: nextName } : s)));
    if (prevName) {
      onChangeTurns(
        turns.map((t) => (t.speaker === prevName ? { ...t, speaker: nextName } : t)),
      );
    }
  };

  const handleSpeakerVoiceChange = (id: string, nextVoice: string) => {
    onChangeSpeakers(speakers.map((s) => (s.id === id ? { ...s, voice: nextVoice } : s)));
  };

  const handleRemoveSpeaker = (id: string) => {
    if (speakers.length <= 2) return;
    const target = speakers.find((s) => s.id === id);
    const remaining = speakers.filter((s) => s.id !== id);
    onChangeSpeakers(remaining);
    if (target && remaining[0]) {
      onChangeTurns(
        turns.map((t) =>
          t.speaker === target.name ? { ...t, speaker: remaining[0].name } : t,
        ),
      );
    }
  };

  const handleAddTurn = () => {
    if (turns.length >= 24) return;
    const lastTurn = turns[turns.length - 1];
    const nextSpeaker =
      speakers.find((s) => s.name !== lastTurn?.speaker)?.name ||
      speakers[0]?.name ||
      'المتحدث 1';
    onChangeTurns([
      ...turns,
      { id: `turn-${Date.now()}`, speaker: nextSpeaker, text: '' },
    ]);
  };

  const handleAppendTagToTurn = (turnId: string, tag: string) => {
    onChangeTurns(
      turns.map((t) =>
        t.id === turnId
          ? { ...t, text: t.text ? `${t.text.trimEnd()} ${tag} ` : `${tag} ` }
          : t,
      ),
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Speakers Config */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
            <Users className="w-4 h-4 text-violet-400 shrink-0" />
            <span>المتحدثون (2 إلى 4 أصوات)</span>
          </div>
          {speakers.length < 4 && (
            <button
              type="button"
              onClick={handleAddSpeaker}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-xs font-semibold text-violet-100 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة متحدث</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {speakers.map((sp) => (
            <div
              key={sp.id}
              className="rounded-xl border border-white/10 bg-slate-950/75 p-2.5 flex items-center gap-2"
            >
              <input
                type="text"
                value={sp.name}
                onChange={(e) => handleSpeakerNameChange(sp.id, e.target.value)}
                aria-label="اسم المتحدث"
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-slate-900 border border-white/10 text-xs text-white focus:outline-none focus:border-violet-400"
              />
              <select
                value={sp.voice}
                onChange={(e) => handleSpeakerVoiceChange(sp.id, e.target.value)}
                aria-label={`صوت ${sp.name}`}
                dir="ltr"
                className="h-8 px-2 rounded-lg bg-slate-900 border border-white/10 text-xs font-mono text-violet-200 focus:outline-none focus:border-violet-400 cursor-pointer"
              >
                {OFFICIAL_TTS_VOICES.map((v) => (
                  <option key={v.name} value={v.name} className="bg-slate-950">
                    {v.displayLabel || v.name}
                  </option>
                ))}
              </select>
              {speakers.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveSpeaker(sp.id)}
                  aria-label={`حذف ${sp.name}`}
                  className="h-8 w-8 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Turns List */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-100">
            نص الحوار ({turns.length} / 24 جملة)
          </span>
          <button
            type="button"
            disabled={turns.length >= 24}
            onClick={handleAddTurn}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة جملة</span>
          </button>
        </div>

        <div className="flex flex-col gap-2.5 max-h-[340px] overflow-y-auto pl-1">
          {turns.map((turn, idx) => (
            <div
              key={turn.id}
              className="rounded-xl border border-white/10 bg-slate-950/70 p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-500" dir="ltr">
                    #{idx + 1}
                  </span>
                  <select
                    value={turn.speaker}
                    onChange={(e) =>
                      onChangeTurns(
                        turns.map((t) =>
                          t.id === turn.id ? { ...t, speaker: e.target.value } : t,
                        ),
                      )
                    }
                    className="h-7 px-2 rounded-lg bg-slate-900 border border-white/10 text-xs font-semibold text-violet-200 focus:outline-none focus:border-violet-400 cursor-pointer"
                  >
                    {speakers.map((s) => (
                      <option key={s.id} value={s.name} className="bg-slate-950">
                        {s.name} ({s.voice})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  {TTS_ACOUSTIC_TAGS.slice(0, 3).map((tagObj) => (
                    <button
                      key={tagObj.tag}
                      type="button"
                      onClick={() => handleAppendTagToTurn(turn.id, tagObj.tag)}
                      dir="ltr"
                      className="h-6 px-1.5 rounded bg-white/[0.05] hover:bg-violet-500/20 border border-white/10 text-[10px] font-mono text-slate-300 cursor-pointer"
                      title={tagObj.label}
                    >
                      {tagObj.tag}
                    </button>
                  ))}
                  {turns.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onChangeTurns(turns.filter((t) => t.id !== turn.id))}
                      aria-label="حذف الجملة"
                      className="h-7 w-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <textarea
                rows={2}
                dir="auto"
                value={turn.text}
                onChange={(e) =>
                  onChangeTurns(
                    turns.map((t) => (t.id === turn.id ? { ...t, text: e.target.value } : t)),
                  )
                }
                placeholder="اكتب جملة هذا المتحدث..."
                className="w-full rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-400/60 resize-y"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
