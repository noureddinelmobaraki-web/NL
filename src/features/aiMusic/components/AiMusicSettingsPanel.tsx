import React, { useRef } from 'react';
import {
  AudioLines,
  Mic,
  Music2,
  Sliders,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { MUSICAL_KEYS } from '../constants/musicStructureTags';
import type { MusicAudioSlot } from '../hooks/useAiMusicMediaInputs';
import type {
  AceStepTaskType,
  AiMusicModelSpec,
  AiMusicSettings,
} from '../types/aiMusic.types';

export interface AiMusicSettingsPanelProps {
  selectedModel: AiMusicModelSpec;
  settings: AiMusicSettings;
  onUpdateSettings: (patch: Partial<AiMusicSettings>) => void;
  sourceAudio: MusicAudioSlot;
  referenceAudio: MusicAudioSlot;
  melodyAudio: MusicAudioSlot;
  onUploadSourceAudio: (file: File | Blob | null, label?: string) => void;
  onUploadReferenceAudio: (file: File | Blob | null, label?: string) => void;
  onUploadMelodyAudio: (file: File | Blob | null, label?: string) => void;
  isRecordingMic?: boolean;
  recordingElapsedSec?: number;
  onStartRecordingReferenceMic?: () => void;
  onStopRecordingReferenceMic?: () => void;
  isRecordingMelodyMic?: boolean;
  melodyRecordingElapsedSec?: number;
  onStartRecordingMelodyMic?: () => void;
  onStopRecordingMelodyMic?: () => void;
}

const ACE_STEP_TASK_TYPES: readonly {
  id: AceStepTaskType;
  labelAr: string;
  descAr: string;
}[] = [
  {
    id: 'text2music',
    labelAr: 'تأليف جديد (Text-to-Music)',
    descAr: 'توليد أغنية أصلية بالكامل من الكلمات ووصف الأسلوب',
  },
  {
    id: 'cover',
    labelAr: 'إعادة توزيع / كوفر (Audio Cover)',
    descAr: 'إعادة غناء أو توزيع العينة المرجعية بأسلوب جديد',
  },
  {
    id: 'repaint',
    labelAr: 'إعادة تلحين مقطع (Repaint)',
    descAr: 'تجديد جزء من اللحن مع الحفاظ على الهوية الموسيقية',
  },
];

export const AiMusicSettingsPanel: React.FC<AiMusicSettingsPanelProps> = ({
  selectedModel,
  settings,
  onUpdateSettings,
  sourceAudio,
  referenceAudio,
  melodyAudio,
  onUploadSourceAudio,
  onUploadReferenceAudio,
  onUploadMelodyAudio,
  isRecordingMic = false,
  recordingElapsedSec = 0,
  onStartRecordingReferenceMic,
  onStopRecordingReferenceMic,
  isRecordingMelodyMic = false,
  melodyRecordingElapsedSec = 0,
  onStartRecordingMelodyMic,
  onStopRecordingMelodyMic,
}) => {
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const referenceInputRef = useRef<HTMLInputElement | null>(null);
  const melodyInputRef = useRef<HTMLInputElement | null>(null);

  const hasSourceAudio = selectedModel.controls.includes('sourceAudio');
  const hasReferenceAudio = selectedModel.controls.includes('referenceAudio');
  const hasMelodyAudio = selectedModel.controls.includes('melodyAudio');
  const hasDuration = selectedModel.controls.includes('durationSec');
  const hasBpm = selectedModel.controls.includes('bpm');
  const hasMusicalKey = selectedModel.controls.includes('musicalKey');
  const hasTimeSignature = selectedModel.controls.includes('timeSignature');
  const hasTaskType = selectedModel.controls.includes('taskType');
  const hasPitchShift = selectedModel.controls.includes('pitchShift');
  const hasAutoF0 = selectedModel.controls.includes('autoF0');
  const hasGuidanceScale = selectedModel.controls.includes('guidanceScale');
  const hasSteps = selectedModel.controls.includes('steps');

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 border border-emerald-500/25 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-white">
          <Sliders className="w-4 h-4 text-amber-400" />
          <span>المدخلات الصوتية وإعدادات اللحن والإيقاع ({selectedModel.badgeAr})</span>
        </div>
        <span className="text-[11px] text-emerald-200/75">
          تتكيف تلقائياً مع المحرك المختار
        </span>
      </div>

      {/* Audio File Upload Slots (Source Song / Vocal Reference / Melody Reference) */}
      {(hasSourceAudio || hasReferenceAudio || hasMelodyAudio) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {hasSourceAudio && (
            <div className="p-3.5 rounded-2xl bg-black/45 border border-emerald-400/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
                  <AudioLines className="w-4 h-4 text-emerald-400" />
                  <span>
                    {selectedModel.id === 'bs_roformer_sep'
                      ? 'الأغنية المراد فصل مساراتها (الغناء / الموسيقى)'
                      : selectedModel.id === 'audio_sr'
                        ? 'الملف الصوتي المراد رفع نقائه إلى 48kHz'
                        : 'الأغنية / المسار الغنائي المصدر (Source Audio)'}
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-200 font-bold">
                  مطلوب
                </span>
              </div>

              <input
                ref={sourceInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadSourceAudio(f, f.name);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => sourceInputRef.current?.click()}
                  className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-300" />
                  <span>رفع ملف صوتي (WAV / MP3 / FLAC)</span>
                </button>

                {sourceAudio.file && (
                  <button
                    type="button"
                    onClick={() => onUploadSourceAudio(null)}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>مسح</span>
                  </button>
                )}
              </div>

              {sourceAudio.url && (
                <div className="space-y-1">
                  <div className="text-[11px] text-emerald-200 truncate">
                    {sourceAudio.name}
                  </div>
                  <audio
                    controls
                    src={sourceAudio.url}
                    className="w-full h-9"
                  />
                </div>
              )}
            </div>
          )}

          {hasReferenceAudio && (
            <div className="p-3.5 rounded-2xl bg-black/45 border border-amber-400/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                  <Mic className="w-4 h-4 text-amber-400" />
                  <span>
                    {selectedModel.mode === 'singing_vc'
                      ? 'عينة صوت المغني المرجعي (5–20 ثانية)'
                      : 'عينة مرجعية للأسلوب أو الخامة الغنائية (اختياري)'}
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-200 font-bold">
                  {selectedModel.mode === 'singing_vc' ? 'مطلوب للتحويل' : 'اختياري'}
                </span>
              </div>

              <input
                ref={referenceInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadReferenceAudio(f, f.name);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => referenceInputRef.current?.click()}
                  className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-amber-300" />
                  <span>رفع عينة صوتية</span>
                </button>

                {onStartRecordingReferenceMic && onStopRecordingReferenceMic && (
                  <button
                    type="button"
                    onClick={
                      isRecordingMic
                        ? onStopRecordingReferenceMic
                        : onStartRecordingReferenceMic
                    }
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                      isRecordingMic
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100'
                    }`}
                  >
                    {isRecordingMic ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>إيقاف التسجيل ({recordingElapsedSec}ث)</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        <span>تسجيل بالميكروفون</span>
                      </>
                    )}
                  </button>
                )}

                {referenceAudio.file && (
                  <button
                    type="button"
                    onClick={() => onUploadReferenceAudio(null)}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>مسح</span>
                  </button>
                )}
              </div>

              {referenceAudio.url && (
                <div className="space-y-1">
                  <div className="text-[11px] text-amber-200 truncate">
                    {referenceAudio.name}
                  </div>
                  <audio
                    controls
                    src={referenceAudio.url}
                    className="w-full h-9"
                  />
                </div>
              )}
            </div>
          )}

          {hasMelodyAudio && (
            <div className="p-3.5 rounded-2xl bg-black/45 border border-emerald-400/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-200">
                  <Music2 className="w-4 h-4 text-emerald-400" />
                  <span>لحن توجيهي أو دندنة صوتية (Melody Reference)</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-200 font-bold">
                  اختياري
                </span>
              </div>

              <input
                ref={melodyInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadMelodyAudio(f, f.name);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => melodyInputRef.current?.click()}
                  className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-300" />
                  <span>رفع لحن مرجعي</span>
                </button>

                {onStartRecordingMelodyMic && onStopRecordingMelodyMic && (
                  <button
                    type="button"
                    onClick={
                      isRecordingMelodyMic
                        ? onStopRecordingMelodyMic
                        : onStartRecordingMelodyMic
                    }
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                      isRecordingMelodyMic
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-100'
                    }`}
                  >
                    {isRecordingMelodyMic ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>إيقاف الدندنة ({melodyRecordingElapsedSec}/30ث)</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        <span>سجل دندنتك بالميكروفون (10–30ث)</span>
                      </>
                    )}
                  </button>
                )}

                {melodyAudio.file && (
                  <button
                    type="button"
                    onClick={() => onUploadMelodyAudio(null)}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>مسح</span>
                  </button>
                )}
              </div>

              {melodyAudio.url && (
                <div className="space-y-1">
                  <div className="text-[11px] text-emerald-200 truncate">
                    {melodyAudio.name}
                  </div>
                  <audio
                    controls
                    src={melodyAudio.url}
                    className="w-full h-9"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ACE-Step v1.5 Task Type Selector */}
      {hasTaskType && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-white/80">
            وضع التوليد في ACE-Step v1.5:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {ACE_STEP_TASK_TYPES.map((task) => {
              const active = settings.taskType === task.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onUpdateSettings({ taskType: task.id })}
                  className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-white/10 bg-black/40 text-white/75 hover:text-white'
                  }`}
                >
                  <div className="text-xs font-extrabold">{task.labelAr}</div>
                  <div className="text-[10px] text-white/60 mt-0.5">{task.descAr}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Musical Parameters Grid (Duration, BPM, Key, Time Signature, Pitch Shift, Guidance) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {hasDuration && (
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-white/85">مدة الأغنية / المقطوعة</span>
              <span className="text-emerald-300 font-mono">
                {settings.durationSec} ثانية
              </span>
            </div>
            <input
              type="range"
              min={selectedModel.minDurationSec}
              max={selectedModel.maxDurationSec}
              step={5}
              value={Math.min(
                selectedModel.maxDurationSec,
                Math.max(selectedModel.minDurationSec, settings.durationSec),
              )}
              onChange={(e) =>
                onUpdateSettings({ durationSec: Number(e.target.value) })
              }
              className="w-full accent-emerald-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-white/50">
              <span>{selectedModel.minDurationSec}ث</span>
              <span>{selectedModel.maxDurationSec}ث</span>
            </div>
          </div>
        )}

        {hasBpm && (
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-white/85">السرعة الإيقاعية (BPM)</span>
              <span className="text-amber-300 font-mono">{settings.bpm} BPM</span>
            </div>
            <input
              type="range"
              min={60}
              max={180}
              step={2}
              value={settings.bpm}
              onChange={(e) => onUpdateSettings({ bpm: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-white/50">
              <span>60 بطيء</span>
              <span>120 متوسط</span>
              <span>180 سريع</span>
            </div>
          </div>
        )}

        {hasMusicalKey && (
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
            <label className="block text-xs font-bold text-white/85">
              المقام / السلم الموسيقي (Key):
            </label>
            <select
              value={settings.musicalKey}
              onChange={(e) => onUpdateSettings({ musicalKey: e.target.value })}
              className="w-full h-11 sm:h-8 px-2.5 rounded-lg bg-black/65 border border-white/15 text-base sm:text-xs font-bold text-white focus:outline-none focus:border-emerald-400 cursor-pointer"
            >
              {MUSICAL_KEYS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
        )}

        {hasTimeSignature && (
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
            <label className="block text-xs font-bold text-white/85">
              الميزان الإيقاعي (Time Signature):
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['4/4', '3/4', '6/8'] as const).map((sig) => (
                <button
                  key={sig}
                  type="button"
                  onClick={() => onUpdateSettings({ timeSignature: sig })}
                  className={`h-8 rounded-lg text-xs font-mono font-bold border transition-colors cursor-pointer ${
                    settings.timeSignature === sig
                      ? 'bg-emerald-500/25 border-emerald-400 text-white'
                      : 'bg-black/50 border-white/10 text-white/70'
                  }`}
                >
                  {sig}
                </button>
              ))}
            </div>
          </div>
        )}

        {hasPitchShift && (
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-white/85">طبقة الصوت (Pitch Shift)</span>
              <span className="text-emerald-300 font-mono">
                {settings.pitchShift > 0
                  ? `+${settings.pitchShift}`
                  : settings.pitchShift}{' '}
                نصف نغمة
              </span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={settings.pitchShift}
              onChange={(e) =>
                onUpdateSettings({ pitchShift: Number(e.target.value) })
              }
              className="w-full accent-emerald-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-white/50">
              <span>-12 أعمق</span>
              <span>0 أصلي</span>
              <span>+12 أعلى</span>
            </div>
          </div>
        )}

        {hasAutoF0 && (
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">
                ضبط تلقائي للطبقة الغنائية (Auto-F0)
              </div>
              <div className="text-[10px] text-white/60">
                يُفعّل في الغناء للحفاظ على دقة النوتات
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoF0}
              onChange={(e) => onUpdateSettings({ autoF0: e.target.checked })}
              className="w-4 h-4 accent-emerald-400 cursor-pointer"
            />
          </div>
        )}

        {hasGuidanceScale && (
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-white/85">قوة الالتزام بالوصف (CFG)</span>
              <span className="text-emerald-300 font-mono">
                {settings.guidanceScale.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={15}
              step={0.5}
              value={settings.guidanceScale}
              onChange={(e) =>
                onUpdateSettings({ guidanceScale: Number(e.target.value) })
              }
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>
        )}

        {hasSteps && (
          <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-white/85">خطوات التنقية الصوتية (Steps)</span>
              <span className="text-amber-300 font-mono">{settings.steps}</span>
            </div>
            <input
              type="range"
              min={20}
              max={150}
              step={5}
              value={settings.steps}
              onChange={(e) =>
                onUpdateSettings({ steps: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>
        )}
      </div>
    </div>
  );
};
