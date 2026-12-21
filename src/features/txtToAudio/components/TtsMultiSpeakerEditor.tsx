/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Multi-Speaker Dialogue Editor for NL Text-to-Audio Studio (2-4 speakers, up to 24 turns).
 * - Pure Black & White Noir Studio Theme (`#000000` / `#09090b`, crisp white text/buttons)
 * - Supports all 30 featured studio voices + any Extended Voice Library ID assigned via VoiceLibraryPicker.
 */

import { Mic2, Plus, Trash2, Users } from 'lucide-react';
import {
  OFFICIAL_TTS_VOICES,
  TTS_ACOUSTIC_TAGS,
  type TtsDialogueTurn,
  type TtsSpeakerConfig,
} from '../ttsConstants';

export interface TtsMultiSpeakerEditorProps {
  speakers: TtsSpeakerConfig[];
  turns: TtsDialogueTurn[];
  activeTargetSpeakerId?: string;
  onChangeActiveTargetSpeakerId?: (speakerId: string) => void;
  onChangeSpeakers: (next: TtsSpeakerConfig[]) => void;
  onChangeTurns: (next: TtsDialogueTurn[]) => void;
}

export function TtsMultiSpeakerEditor({
  speakers,
  turns,
  activeTargetSpeakerId,
  onChangeActiveTargetSpeakerId,
  onChangeSpeakers,
  onChangeTurns,
}: TtsMultiSpeakerEditorProps) {
  const handleAddSpeaker = () => {
    if (speakers.length >= 4) return;
    const idx = speakers.length + 1;
    const defaultVoices = ['Charon', 'Kore', 'Fenrir', 'Leda'];
    const newId = `sp-${Date.now()}`;
    onChangeSpeakers([
      ...speakers,
      {
        id: newId,
        name: `المتحدث ${idx}`,
        voice: defaultVoices[speakers.length] || 'Zephyr',
      },
    ]);
    onChangeActiveTargetSpeakerId?.(newId);
  };

  const handleSpeakerNameChange = (id: string, nextName: string) => {
    const oldSpeaker = speakers.find((s) => s.id === id);
    const prevName = oldSpeaker?.name;
    onChangeSpeakers(
      speakers.map((s) => (s.id === id ? { ...s, name: nextName } : s)),
    );
    if (prevName) {
      onChangeTurns(
        turns.map((t) =>
          t.speaker === prevName ? { ...t, speaker: nextName } : t,
        ),
      );
    }
  };

  const handleSpeakerVoiceChange = (id: string, nextVoice: string) => {
    onChangeSpeakers(
      speakers.map((s) => (s.id === id ? { ...s, voice: nextVoice } : s)),
    );
  };

  const handleRemoveSpeaker = (id: string) => {
    if (speakers.length <= 2) return;
    const target = speakers.find((s) => s.id === id);
    const remaining = speakers.filter((s) => s.id !== id);
    onChangeSpeakers(remaining);
    if (activeTargetSpeakerId === id && remaining[0]) {
      onChangeActiveTargetSpeakerId?.(remaining[0].id);
    }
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
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Users className="w-4 h-4 text-white shrink-0" />
            <span>المتحدثون (2 إلى 4 أصوات — اضغط على المتحدث لتغيير صوته من المكتبة)</span>
          </div>
          {speakers.length < 4 && (
            <button
              type="button"
              onClick={handleAddSpeaker}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white text-black hover:bg-zinc-200 text-xs font-bold cursor-pointer shadow-[0_6px_18px_rgba(0,0,0,0.85)]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة متحدث</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {speakers.map((sp, idx) => {
            const isTarget =
              (activeTargetSpeakerId || speakers[0]?.id) === sp.id;
            const isCustomOrExtended = !OFFICIAL_TTS_VOICES.some(
              (v) => v.name === sp.voice,
            );
            return (
              <div
                key={sp.id}
                onClick={() => onChangeActiveTargetSpeakerId?.(sp.id)}
                className={`rounded-xl border p-2.5 flex items-center gap-2 transition cursor-pointer ${
                  isTarget
                    ? 'border-white bg-white/[0.06]'
                    : 'border-white/10 bg-black hover:border-white/30'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeActiveTargetSpeakerId?.(sp.id);
                  }}
                  title={`تحديد ${sp.name} لاختيار صوته من المكتبة`}
                  className={`h-8 px-2 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                    isTarget
                      ? 'bg-white text-black'
                      : 'border border-white/15 bg-[#09090b] text-zinc-300 hover:text-white'
                  }`}
                >
                  <Mic2 className="w-3 h-3" />
                  <span>#{idx + 1}</span>
                </button>

                <input
                  type="text"
                  value={sp.name}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    handleSpeakerNameChange(sp.id, e.target.value)
                  }
                  aria-label="اسم المتحدث"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-black border border-white/15 text-base lg:text-xs text-white focus:outline-none focus:border-white"
                />

                <select
                  value={sp.voice}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    handleSpeakerVoiceChange(sp.id, e.target.value)
                  }
                  aria-label={`صوت ${sp.name}`}
                  dir="ltr"
                  className="h-8 px-2 rounded-lg bg-black border border-white/15 text-base lg:text-xs font-mono text-white focus:outline-none focus:border-white cursor-pointer max-w-[135px]"
                >
                  {isCustomOrExtended && (
                    <option value={sp.voice} className="bg-black text-white">
                      {sp.voice}
                    </option>
                  )}
                  {OFFICIAL_TTS_VOICES.map((v) => (
                    <option
                      key={v.name}
                      value={v.name}
                      className="bg-black text-white"
                    >
                      {v.displayLabel || v.name}
                    </option>
                  ))}
                </select>

                {speakers.length > 2 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveSpeaker(sp.id);
                    }}
                    aria-label={`حذف ${sp.name}`}
                    className="h-8 w-8 rounded-lg border border-white/15 bg-black hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Turns List */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white">
            نص الحوار ({turns.length} / 24 جملة)
          </span>
          <button
            type="button"
            disabled={turns.length >= 24}
            onClick={handleAddTurn}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-white/20 bg-black hover:border-white hover:bg-white/10 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة جملة</span>
          </button>
        </div>

        <div className="flex flex-col gap-2.5 max-h-[340px] overflow-y-auto pl-1">
          {turns.map((turn, idx) => (
            <div
              key={turn.id}
              className="rounded-xl border border-white/10 bg-black p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-zinc-400" dir="ltr">
                    #{idx + 1}
                  </span>
                  <select
                    value={turn.speaker}
                    onChange={(e) =>
                      onChangeTurns(
                        turns.map((t) =>
                          t.id === turn.id
                            ? { ...t, speaker: e.target.value }
                            : t,
                        ),
                      )
                    }
                    className="h-7 px-2 rounded-lg bg-[#09090b] border border-white/15 text-base lg:text-xs font-semibold text-white focus:outline-none focus:border-white cursor-pointer"
                  >
                    {speakers.map((s) => (
                      <option
                        key={s.id}
                        value={s.name}
                        className="bg-black text-white"
                      >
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
                      className="h-6 px-1.5 rounded bg-white/[0.04] hover:bg-white hover:text-black border border-white/15 text-[10px] font-mono text-zinc-200 cursor-pointer transition"
                      title={tagObj.label}
                    >
                      {tagObj.tag}
                    </button>
                  ))}
                  {turns.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeTurns(turns.filter((t) => t.id !== turn.id))
                      }
                      aria-label="حذف الجملة"
                      className="h-7 w-7 rounded-lg border border-white/15 bg-black hover:bg-white/10 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer"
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
                    turns.map((t) =>
                      t.id === turn.id ? { ...t, text: e.target.value } : t,
                    ),
                  )
                }
                placeholder="اكتب جملة هذا المتحدث..."
                className="w-full rounded-lg bg-[#09090b] border border-white/15 px-3 py-2 text-base lg:text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white resize-y"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
