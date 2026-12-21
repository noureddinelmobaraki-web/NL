import React from 'react';
import {
  ImagePlus,
  Video,
  Music,
  Wand2,
  X,
  Film,
  Sparkles,
  Scissors,
} from 'lucide-react';
import type {
  AiVideoGenerationMode,
  AiVideoModelSpec,
} from '../types/aiVideo.types';

export interface AiVideoPromptAndMediaBarProps {
  selectedModel: AiVideoModelSpec;
  selectedMode: AiVideoGenerationMode;
  onChangeMode: (mode: AiVideoGenerationMode) => void;
  prompt: string;
  onChangePrompt: (p: string) => void;
  negativePrompt: string;
  onChangeNegativePrompt: (p: string) => void;
  firstFramePreviewUrl: string | null;
  onUpdateFirstFrame: (file: File | null) => void;
  lastFramePreviewUrl: string | null;
  onUpdateLastFrame: (file: File | null) => void;
  drivingVideoPreviewUrl: string | null;
  onUpdateDrivingVideo: (file: File | null) => void;
  sourceVideoPreviewUrl: string | null;
  onUpdateSourceVideo: (file: File | null) => void;
  sourceAudioFile: File | null;
  onUpdateSourceAudio: (file: File | null) => void;
  onGenerate: () => void;
  batchJobCount?: number;
}

const MODE_LABELS_AR: Record<AiVideoGenerationMode, string> = {
  t2v: 'من نص إلى فيديو (Text-to-Video)',
  i2v: 'تحريك صورة إلى فيديو (Image-to-Video)',
  first_last: 'انتقال بين الإطار الأول والأخير',
  lipsync: 'أفاتار ناطق ومزامنة شفاه (Talking Avatar)',
  video_edit: 'تحرير فيديو ذكي (Video Editing)',
  camera_control: 'تحكم مسار الكاميرا (Camera Control)',
  upscale: 'تكبير دقة فيديو (Video Upscale)',
  video_upscale: 'تكبير دقة فيديو (Video Upscale)',
  upscale_vfi: 'ترقية الدقة + مضاعفة الفريمات',
  matting_erase: 'عزل الخلفية ومسح العناصر',
  relight_foley: 'إعادة إضاءة 3D ومؤثرات فولي',
  avatar_dub_swap: 'أفاتار ودبلجة وتبديل الوجه',
  driving_video_portrait: 'نقل تعابير الوجه من فيديو قيادة',
  video_lipsync: 'مزامنة شفاه فيديو مع صوت',
  character_animate: 'تحريك شخصية كاملة من فيديو مرجعي',
  audio_avatar: 'متحدث ناطق من صورة + صوت + وصف',
  audio_portrait: 'بورتريه ناطق من صورة + صوت',
};

const QUICK_PROMPTS_AR = [
  'لقطة سينمائية بطيئة لرائد فضاء يسير في واحة صحراوية مضيئة تحت سماء مليئة بالنجوم، إضاءة درامية 4K وصوت رياح هادئة',
  'موجة محيط فيروزية تتكسر على صخور بركانية عند الغروب بتفاصيل قطرات ماء فائقة الدقة وصوت أمواج واقعي',
  'كاميرا طائرة (Drone) تعبر فوق مدينة مستقبلية زجاجية وقت الشفق مع انعكاسات نيون وأصوات أفق سينمائية',
];

function getVideoEditTaskHintAr(modelId: string): string {
  switch (modelId) {
    case 'ltx_2_3_clean_plate':
      return 'وضع Clean Plate: ارفع مقطع .mp4 لإزالة العناصر المتحركة أو الأشخاص واستعادة الخلفية النظيفة تلقائياً.';
    case 'ltx_2_3_outpaint':
      return 'وضع Video Outpainting: ارفع مقطع .mp4 لتوسيع كادر الفيديو واستكمال الجوانب بالذكاء الاصطناعي مع صوت متزامن.';
    case 'live_edit_v2v':
      return 'وضع Streaming Text Edit: ارفع مقطع .mp4 واكتب التعديل المطلوب لتحويل أسلوب المشهد أو الإضاءة فوراً.';
    case 'wan_2_1_vace_fast':
      return 'وضع VACE Reference/Mask Editing: ارفع مقطع .mp4 لتحرير العناصر المرجعية والأقنعة داخل الفيديو بسرعة.';
    default:
      return 'وضع تحرير الفيديو (Video Edit): ارفع مقطع .mp4 المصدر واكتب التعليمات الإخراجية للتعديل المطلوب.';
  }
}

export const AiVideoPromptAndMediaBar: React.FC<AiVideoPromptAndMediaBarProps> = ({
  selectedModel,
  selectedMode,
  onChangeMode,
  prompt,
  onChangePrompt,
  negativePrompt,
  onChangeNegativePrompt,
  firstFramePreviewUrl,
  onUpdateFirstFrame,
  lastFramePreviewUrl,
  onUpdateLastFrame,
  drivingVideoPreviewUrl,
  onUpdateDrivingVideo,
  sourceVideoPreviewUrl,
  onUpdateSourceVideo,
  sourceAudioFile,
  onUpdateSourceAudio,
  onGenerate,
  batchJobCount = 0,
}) => {
  const showFirstFrame =
    selectedMode === 'i2v' ||
    selectedMode === 'first_last' ||
    Boolean(selectedModel.requiresFirstFrame);
  const showLastFrame =
    selectedMode === 'first_last' || Boolean(selectedModel.requiresLastFrame);
  const showDrivingVideo = Boolean(selectedModel.requiresDrivingVideo);
  const showSourceVideo =
    selectedMode === 'video_edit' ||
    selectedMode === 'video_upscale' ||
    selectedMode === 'upscale' ||
    selectedMode === 'upscale_vfi' ||
    selectedMode === 'matting_erase' ||
    selectedMode === 'relight_foley' ||
    Boolean(selectedModel.requiresSourceVideo);
  const showSourceAudio = Boolean(selectedModel.requiresSourceAudio);

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Mode Pills for Selected Model */}
      {selectedModel.supportedModes.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-white/75">وضع التوليد:</span>
          {selectedModel.supportedModes.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onChangeMode(m)}
              className={`h-8 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                selectedMode === m
                  ? 'border-indigo-400 bg-indigo-500/25 text-indigo-100'
                  : 'border-white/10 bg-white/[0.04] text-white/70 hover:text-white'
              }`}
            >
              {MODE_LABELS_AR[m]}
            </button>
          ))}
        </div>
      )}

      {/* Video Editing Mode Context Banner */}
      {selectedMode === 'video_edit' && (
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-rose-400/35 bg-rose-950/25 text-xs text-rose-100">
          <Scissors className="w-4 h-4 text-rose-300 shrink-0" />
          <span>{getVideoEditTaskHintAr(selectedModel.id)}</span>
        </div>
      )}

      {/* Media Upload Slots */}
      {(showFirstFrame ||
        showLastFrame ||
        showDrivingVideo ||
        showSourceVideo ||
        showSourceAudio) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {showFirstFrame && (
            <div className="p-3 rounded-2xl border border-white/12 bg-black/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {firstFramePreviewUrl ? (
                  <img
                    src={firstFramePreviewUrl}
                    alt="الإطار الأول"
                    className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-indigo-300 shrink-0">
                    <ImagePlus className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    {showLastFrame ? 'صورة إطار البداية (First Frame)' : 'الصورة المرجعية للتحريك'}
                  </div>
                  <div className="text-[11px] text-white/60 truncate">
                    {firstFramePreviewUrl ? 'تم إرفاق الصورة بنجاح' : 'ارفع صورة PNG / JPG / WebP'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {firstFramePreviewUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateFirstFrame(null)}
                    className="p-1.5 rounded-lg bg-white/10 text-white/75 hover:text-white cursor-pointer"
                    title="إزالة الصورة"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <label className="nl-studio-glass-btn h-8 px-3 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer">
                  <span>{firstFramePreviewUrl ? 'تغيير' : 'رفع صورة'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f) onUpdateFirstFrame(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {showLastFrame && (
            <div className="p-3 rounded-2xl border border-white/12 bg-black/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {lastFramePreviewUrl ? (
                  <img
                    src={lastFramePreviewUrl}
                    alt="الإطار الأخير"
                    className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-rose-300 shrink-0">
                    <ImagePlus className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">صورة إطار النهاية (Last Frame)</div>
                  <div className="text-[11px] text-white/60 truncate">
                    {lastFramePreviewUrl ? 'تم إرفاق إطار النهاية' : 'ارفع صورة المشهد الختامي'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {lastFramePreviewUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateLastFrame(null)}
                    className="p-1.5 rounded-lg bg-white/10 text-white/75 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <label className="nl-studio-glass-btn h-8 px-3 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer">
                  <span>{lastFramePreviewUrl ? 'تغيير' : 'رفع صورة'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f) onUpdateLastFrame(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {showDrivingVideo && (
            <div className="p-3 rounded-2xl border border-white/12 bg-black/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
                  <Video className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">فيديو القيادة الحركية (Driving Video)</div>
                  <div className="text-[11px] text-white/60 truncate">
                    {drivingVideoPreviewUrl ? 'تم إرفاق فيديو القيادة' : 'ارفع فيديو مرجعي لحركة الوجه أو الجسم'}
                  </div>
                </div>
              </div>

              <label className="nl-studio-glass-btn h-8 px-3 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <span>{drivingVideoPreviewUrl ? 'تغيير' : 'رفع فيديو'}</span>
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (f) onUpdateDrivingVideo(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}

          {showSourceVideo && (
            <div className="p-3 rounded-2xl border border-white/12 bg-black/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-300 shrink-0">
                  <Film className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">
                    {selectedMode === 'video_edit'
                      ? 'مقطع الفيديو للتحرير (.mp4 Source Clip)'
                      : 'الفيديو المصدر (Source Video)'}
                  </div>
                  <div className="text-[11px] text-white/60 truncate">
                    {sourceVideoPreviewUrl
                      ? 'تم إرفاق الفيديو المصدر بنجاح'
                      : 'ارفع مقطع .mp4 المراد تحريره أو معالجته'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {sourceVideoPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateSourceVideo(null)}
                    className="p-1.5 rounded-lg bg-white/10 text-white/75 hover:text-white cursor-pointer"
                    title="إزالة الفيديو"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <label className="nl-studio-glass-btn h-8 px-3 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                  <span>{sourceVideoPreviewUrl ? 'تغيير' : 'رفع فيديو'}</span>
                  <input
                    type="file"
                    accept="video/*,.mp4,.webm,.mov"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f) onUpdateSourceVideo(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {showSourceAudio && (
            <div className="p-3 rounded-2xl border border-white/12 bg-black/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
                  <Music className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">التسجيل الصوتي للمزامنة (Audio Track)</div>
                  <div className="text-[11px] text-white/60 truncate">
                    {sourceAudioFile ? sourceAudioFile.name : 'ارفع ملف WAV / MP3 لمزامنة الشفاه'}
                  </div>
                </div>
              </div>

              <label className="nl-studio-glass-btn h-8 px-3 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <span>{sourceAudioFile ? 'تغيير' : 'رفع صوت'}</span>
                <input
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (f) onUpdateSourceAudio(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Scene Prompt Box */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="ai-video-prompt-input"
            className="text-xs font-extrabold text-white"
          >
            الوصف الإخراجي للمشهد والحركة والصوت (Scene & Motion Prompt):
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_PROMPTS_AR.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onChangePrompt(sample)}
                className="text-[10px] px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-indigo-200 font-semibold cursor-pointer"
              >
                مشهد جاهز {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <textarea
          id="ai-video-prompt-input"
          rows={3}
          value={prompt}
          onChange={(e) => onChangePrompt(e.target.value)}
          placeholder="صف المشهد البصري، حركة الكاميرا، الإضاءة، والمؤثرات الصوتية المطلوبة..."
          className="w-full rounded-2xl border border-white/15 bg-black/55 p-3.5 text-base sm:text-sm text-white placeholder:text-white/40 focus:border-indigo-400 focus:outline-none leading-relaxed"
        />
      </div>

      {/* Negative Prompt + Primary Generate Button */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <input
          type="text"
          value={negativePrompt}
          onChange={(e) => onChangeNegativePrompt(e.target.value)}
          placeholder="استبعاد عناصر غير مرغوبة (اختياري): تشويش، اهتزاز، تشوه..."
          className="flex-1 h-11 px-3.5 rounded-xl border border-white/12 bg-black/40 text-base sm:text-xs text-white placeholder:text-white/40 focus:border-indigo-400 focus:outline-none"
        />

        <button
          type="button"
          onClick={onGenerate}
          className="nl-studio-glass-btn-primary h-11 px-6 rounded-2xl text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer shrink-0"
        >
          <Wand2 className="w-4 h-4" />
          <span>
            {batchJobCount > 0
              ? `توليد متوازي (${batchJobCount} مهمة)`
              : 'توليد المشهد السينمائي الآن'}
          </span>
          <Sparkles className="w-3.5 h-3.5 text-indigo-200" />
        </button>
      </div>
    </div>
  );
};
