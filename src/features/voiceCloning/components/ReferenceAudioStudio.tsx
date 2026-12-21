import React from 'react';
import {
  Mic,
  Square,
  Upload,
  Trash2,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useReferenceAudioTranscribe } from '../hooks/useReferenceAudioTranscribe';

export interface ReferenceAudioStudioProps {
  referenceUrl: string | null;
  referenceBlob?: Blob | File | null;
  referenceName: string;
  durationSec: number;
  referenceTranscript: string;
  onChangeReferenceTranscript: (v: string) => void;
  isRecording: boolean;
  recordingElapsedSec: number;
  micError: string | null;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onUploadFile: (file: File) => void;
  onClearReference: () => void;
  onOpenSaveProfileModal: () => void;
}

export const ReferenceAudioStudio: React.FC<ReferenceAudioStudioProps> = ({
  referenceUrl,
  referenceBlob,
  referenceName,
  durationSec,
  referenceTranscript,
  onChangeReferenceTranscript,
  isRecording,
  recordingElapsedSec,
  micError,
  onStartRecording,
  onStopRecording,
  onUploadFile,
  onClearReference,
  onOpenSaveProfileModal,
}) => {
  const {
    isTranscribing,
    transcribeError,
    transcribeReferenceAudio,
  } = useReferenceAudioTranscribe(onChangeReferenceTranscript);

  const handleAutoTranscribe = async () => {
    if (referenceBlob) {
      await transcribeReferenceAudio(referenceBlob);
      return;
    }
    if (referenceUrl) {
      try {
        const res = await fetch(referenceUrl);
        const blob = await res.blob();
        await transcribeReferenceAudio(blob);
      } catch {
        // handled in hook
      }
    }
  };

  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 sm:p-5 border border-rose-500/25 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs sm:text-sm font-extrabold text-white">
            1. العينة الصوتية المرجعية للاستنساخ (3 إلى 15 ثانية)
          </h2>
          <p className="text-[11px] text-rose-200/75">
            ارفع تسجيلاً صافياً بصوتك أو سجّل مباشرة من الميكروفون لاستخراج البصمة الصوتية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-9 px-3.5 rounded-xl text-xs font-bold text-white cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-rose-400" />
            <span>رفع ملف صوتي (WAV / MP3 / M4A)</span>
            <input
              type="file"
              accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadFile(f);
                e.target.value = '';
              }}
            />
          </label>

          {!isRecording ? (
            <button
              type="button"
              onClick={onStartRecording}
              className="inline-flex items-center gap-1.5 h-11 sm:h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition-colors cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>تسجيل مباشر بالميكروفون</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopRecording}
              className="inline-flex items-center gap-1.5 h-11 sm:h-9 px-3.5 rounded-xl bg-red-600 text-white text-xs font-extrabold animate-pulse cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>إيقاف التسجيل ({recordingElapsedSec}ث)</span>
            </button>
          )}
        </div>
      </div>

      {(micError || transcribeError) && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/15 text-xs text-rose-100 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
          <span>{micError || transcribeError}</span>
        </div>
      )}

      {/* Loaded Reference Sample Preview */}
      {referenceUrl ? (
        <div className="p-3.5 rounded-2xl border border-rose-400/35 bg-rose-950/25 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{referenceName}</span>
              {durationSec > 0 && (
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-rose-500/25 text-rose-200">
                  ~{durationSec} ثانية
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenSaveProfileModal}
                className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer"
              >
                <UserPlus className="w-3 h-3" />
                <span>حفظ في شخصياتي</span>
              </button>

              <button
                type="button"
                onClick={onClearReference}
                className="inline-flex items-center gap-1 h-11 sm:h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 text-[11px] font-bold cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>إزالة</span>
              </button>
            </div>
          </div>

          <audio controls src={referenceUrl} className="w-full h-9" />
        </div>
      ) : (
        <div className="p-4 rounded-2xl border border-dashed border-white/15 bg-black/35 text-center text-xs text-white/60">
          لم يتم إرفاق عينة صوتية بعد — ارفع ملفاً صوتياً قصيراً (3–15 ثانية) أو اختر شخصية محفوظة من الأعلى.
        </div>
      )}

      {/* Reference Transcript Input + Auto-Transcribe Button */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-xs font-bold text-white/85">
            النص المنطوق داخل العينة المرجعية (اختياري — يرفع دقة مطابقة مخارج الحروف في Higgs و F5-TTS و Qwen3):
          </label>
          <button
            type="button"
            disabled={(!referenceUrl && !referenceBlob) || isTranscribing}
            onClick={() => void handleAutoTranscribe()}
            className="inline-flex items-center gap-1.5 h-11 sm:h-7 px-2.5 rounded-lg bg-rose-600/85 hover:bg-rose-500 disabled:opacity-40 disabled:pointer-events-none text-white text-[11px] font-extrabold transition-colors cursor-pointer"
          >
            {isTranscribing ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>جاري التفريغ...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3" />
                <span>تفريغ صوتي تلقائي</span>
              </>
            )}
          </button>
        </div>
        <input
          type="text"
          value={referenceTranscript}
          onChange={(e) => onChangeReferenceTranscript(e.target.value)}
          placeholder="اكتب الجملة القصيرة المنطوقة داخل العينة الصوتية المرجعية أو اضغط تفريغ صوتي تلقائي..."
          className="w-full h-11 sm:h-10 px-3.5 rounded-xl border border-white/12 bg-black/45 text-base sm:text-xs text-white placeholder:text-white/40 focus:border-rose-400 focus:outline-none"
        />
      </div>
    </div>
  );
};
