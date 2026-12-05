import React, { useState } from 'react';
import {
  Sparkles,
  Music,
  Mic2,
  Waves,
  Upload,
  Download,
  Loader2,
  ArrowDownToLine,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAudioAiLab, type AudioAiTaskId } from '../hooks/useAudioAiLab';

export interface AudioAiLabPanelProps {
  editorSourceFile: File | null;
  isAdminUser?: boolean;
  onImportResultIntoEditor: (file: File) => Promise<void>;
}

const LAB_CARDS: Array<{
  id: AudioAiTaskId;
  title: string;
  badge: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'bs_roformer_sep',
    title: 'عزل الغناء والموسيقى (BS-RoFormer)',
    badge: 'فصل المسارات · استوديو',
    desc: 'فصل الصوت البشري (Vocals) عن التوزيع الموسيقي (Instrumental) بدقة استوديو فائقة',
    icon: Mic2,
  },
  {
    id: 'audio_sr',
    title: 'رفع جودة الصوت إلى 48kHz (AudioSR)',
    badge: 'Super-Resolution · 48kHz',
    desc: 'استعادة الترددات العليا المفقودة وتحويل التسجيلات المضغوطة أو القديمة إلى جودة استوديو',
    icon: Waves,
  },
  {
    id: 'seed_vc',
    title: 'تحويل الصوت الغنائي والكلامي (Seed-VC)',
    badge: 'Zero-Shot · حفظ الأداء',
    desc: 'تحويل خامة أي أداء غنائي أو صوتي إلى خامة صوت مرجعي آخر مع الحفاظ التام على اللحن والإحساس',
    icon: Sparkles,
  },
  {
    id: 'ace_step_1_5',
    title: 'توليد مقطوعة موسيقية بالذكاء الاصطناعي',
    badge: 'ACE-Step 1.5 & DiffRhythm',
    desc: 'تأليف مقطوعات موسيقية وأغاني كاملة من الوصف النصي والكلمات مباشرة',
    icon: Music,
  },
];

export const AudioAiLabPanel: React.FC<AudioAiLabPanelProps> = ({
  editorSourceFile,
  isAdminUser = false,
  onImportResultIntoEditor,
}) => {
  const lab = useAudioAiLab();
  const [importingUrl, setImportingUrl] = useState<string | null>(null);

  const isRunning = lab.status === 'starting' || lab.status === 'polling';

  const handleLoadIntoWaveform = async (audioUrl: string, labelStem: string) => {
    setImportingUrl(audioUrl);
    try {
      const res = await fetch(audioUrl);
      const blob = await res.blob();
      const ext = blob.type.includes('mp3') ? 'mp3' : 'wav';
      const file = new File([blob], `nl-ai-${labelStem}-${Date.now()}.${ext}`, {
        type: blob.type || 'audio/wav',
      });
      await onImportResultIntoEditor(file);
    } catch {
      // ignore
    } finally {
      setImportingUrl(null);
    }
  };

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 space-y-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-lime-400/15 border border-lime-300/40 flex items-center justify-center text-lime-300">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-white">
              مختبر الصوت الذكي (AI Audio Lab)
            </h2>
            <p className="text-[11px] text-neutral-300">
              عزل الغناء والموسيقى، رفع الجودة إلى 48kHz، تحويل الخامة الصوتية، وتوليد الموسيقى مع إدراج مباشر في محرر الموجة
            </p>
          </div>
        </div>

        <a
          href="/ai-music"
          onClick={(e) => {
            if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              window.history.pushState({ nlRoute: '/ai-music' }, '', '/ai-music');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }
          }}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-100 text-xs font-extrabold transition-colors cursor-pointer"
        >
          <Music className="w-3.5 h-3.5 text-emerald-300" />
          <span>فتح استوديو التأليف والغناء الكامل (11 محرك)</span>
        </a>
      </div>

      {/* 4 AI Task Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {LAB_CARDS.map((card) => {
          const Icon = card.icon;
          const active = lab.activeTask === card.id;
          return (
            <button
              key={card.id}
              type="button"
              disabled={isRunning}
              onClick={() => {
                lab.setActiveTask(card.id);
              }}
              className={`text-right p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                active
                  ? 'border-lime-300 bg-lime-400/15 text-white shadow-[0_0_24px_rgba(163,230,53,0.18)]'
                  : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-neutral-200'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Icon className={`w-4 h-4 ${active ? 'text-lime-300' : 'text-cyan-300'}`} />
                  <span className="text-[10px] px-2 py-0.5 rounded-lg bg-white/10 text-lime-200 font-bold">
                    {card.badge}
                  </span>
                </div>
                <div className="text-xs font-extrabold text-white">{card.title}</div>
                <p className="text-[11px] text-neutral-300/85 leading-relaxed">{card.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Task-Specific Configuration */}
      <div className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-4">
        {/* Source file info for tasks 1, 2, 3 */}
        {lab.activeTask !== 'ace_step_1_5' && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-white/10 bg-white/[0.03]">
            <div className="text-xs space-y-0.5">
              <div className="font-bold text-white">الملف الصوتي المصدر:</div>
              <div className="text-neutral-300 text-[11px]">
                {lab.customSourceFile
                  ? `ملف مخصص: ${lab.customSourceFile.name}`
                  : editorSourceFile
                    ? `ملف المحرر الحالي: ${editorSourceFile.name}`
                    : 'لم يتم اختيار ملف بعد — استورد ملفاً في المحرر أو اختر ملفاً هنا'}
              </div>
            </div>
            <label className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-lime-300" />
              <span>اختيار ملف صوتي آخر</span>
              <input
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (f) lab.setCustomSourceFile(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        )}

        {/* Seed-VC Reference Voice & Pitch */}
        {lab.activeTask === 'seed_vc' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] flex items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-bold text-white">عينة الصوت المرجعي (الهدف):</div>
                <div className="text-[11px] text-neutral-300">
                  {lab.referenceVoiceFile
                    ? lab.referenceVoiceFile.name
                    : 'ارفع عينة قصيرة (5–20 ثانية) للصوت المراد التحويل إليه'}
                </div>
              </div>
              <label className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5 text-cyan-300" />
                <span>رفع عينة الصوت</span>
                <input
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (f) lab.setReferenceVoiceFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="p-3 rounded-xl border border-white/10 bg-white/[0.03] space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span>إزاحة الطبقة الصوتية (Pitch Shift):</span>
                <span className="text-lime-300" dir="ltr">
                  {lab.pitchShiftSemitones > 0
                    ? `+${lab.pitchShiftSemitones}`
                    : lab.pitchShiftSemitones}{' '}
                  Semitones
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={lab.pitchShiftSemitones}
                onChange={(e) => lab.setPitchShiftSemitones(Number(e.target.value))}
                className="w-full accent-lime-300 cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* AI Music Generator Controls */}
        {lab.activeTask === 'ace_step_1_5' && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-neutral-200">محرك التأليف الموسيقي:</span>
              <button
                type="button"
                onClick={() => lab.setMusicEngine('ace_step_1_5')}
                className={`h-8 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  lab.musicEngine === 'ace_step_1_5'
                    ? 'border-lime-300 bg-lime-400/20 text-lime-200'
                    : 'border-white/10 bg-white/[0.04] text-neutral-300'
                }`}
              >
                ACE-Step 1.5 (تأليف موسيقي وغنائي متكامل)
              </button>
              <button
                type="button"
                onClick={() => lab.setMusicEngine('diffrhythm')}
                className={`h-8 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  lab.musicEngine === 'diffrhythm'
                    ? 'border-lime-300 bg-lime-400/20 text-lime-200'
                    : 'border-white/10 bg-white/[0.04] text-neutral-300'
                }`}
              >
                DiffRhythm (إيقاع وتوزيع سريع)
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-neutral-200">
                  الوصف الموسيقي والآلات والطابع (Style / Prompt):
                </label>
                <textarea
                  rows={2}
                  value={lab.musicPrompt}
                  onChange={(e) => lab.setMusicPrompt(e.target.value)}
                  placeholder="مثال: عود شرقي أصيل مع وتريات سينمائية دافئة وإيقاع هادئ..."
                  className="w-full rounded-xl border border-white/15 bg-black/50 p-2.5 text-xs text-white focus:border-lime-300 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-neutral-200">
                  الكلمات (أو اترك `[instrumental]` لموسيقى صافية):
                </label>
                <textarea
                  rows={2}
                  value={lab.musicLyrics}
                  onChange={(e) => lab.setMusicLyrics(e.target.value)}
                  placeholder="[instrumental]"
                  className="w-full rounded-xl border border-white/15 bg-black/50 p-2.5 text-xs text-white focus:border-lime-300 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Run Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void lab.runTask(lab.activeTask, editorSourceFile)}
            className="inline-flex items-center justify-center gap-2 h-10 px-6 rounded-xl bg-lime-300 text-black font-extrabold text-xs sm:text-sm hover:bg-lime-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{lab.statusMessage || 'جاري المعالجة الصوتية...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>تشغيل المعالجة الذكية الآن</span>
              </>
            )}
          </button>

          {isAdminUser && lab.result?.diagnostics && (
            <span className="text-[11px] font-mono text-amber-300/90" dir="ltr">
              Engine: {lab.result.diagnostics.spaceId} ({lab.result.diagnostics.apiName || 'auto'})
            </span>
          )}
        </div>

        {lab.errorMessage && (
          <div className="p-3 rounded-xl border border-red-400/40 bg-red-500/15 text-red-100 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-300" />
            <span>{lab.errorMessage}</span>
          </div>
        )}

        {/* Output Audio Cards */}
        {lab.result && (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center gap-1.5 text-xs font-bold text-lime-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>النتيجة جاهزة للاستماع، التحميل، أو الإدراج المباشر في محرر الموجة:</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {lab.result.allAudioUrls.map((url, idx) => {
                const trackLabel =
                  lab.result?.taskId === 'bs_roformer_sep'
                    ? idx === 0
                      ? 'المسار الأول (الغناء / Vocals)'
                      : 'المسار الثاني (الموسيقى / Instrumental)'
                    : `المسار الناتج ${idx + 1}`;
                return (
                  <div
                    key={url + idx}
                    className="p-3.5 rounded-2xl border border-lime-300/30 bg-white/[0.04] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-white">{trackLabel}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={importingUrl === url}
                          onClick={() =>
                            void handleLoadIntoWaveform(url, `${lab.result?.taskId}_${idx + 1}`)
                          }
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-lime-300 text-black text-[11px] font-extrabold hover:bg-lime-200 cursor-pointer disabled:opacity-50"
                        >
                          {importingUrl === url ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ArrowDownToLine className="w-3 h-3" />
                          )}
                          <span>إدراج في محرر الموجة</span>
                        </button>

                        <a
                          href={url}
                          download={`nl-audio-ai-${idx + 1}.wav`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-white"
                        >
                          <Download className="w-3 h-3" />
                          <span>تحميل</span>
                        </a>
                      </div>
                    </div>
                    <audio controls src={url} className="w-full h-9" />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
