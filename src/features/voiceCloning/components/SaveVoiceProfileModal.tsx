import React, { useState } from 'react';
import { UserPlus, X, Check } from 'lucide-react';
import { VOICE_PROFILE_AVATAR_COLORS } from '../constants/voicePromptPresets';
import type { SavedVoiceProfile } from '../types/voiceCloning.types';

export interface SaveVoiceProfileModalProps {
  open: boolean;
  hasReferenceAudio: boolean;
  defaultLanguage: string;
  defaultTranscript: string;
  onClose: () => void;
  onSave: (data: {
    name: string;
    avatarEmojiOrColor: string;
    category: SavedVoiceProfile['category'];
    language: string;
    referenceTranscript: string;
  }) => Promise<void>;
}

export const SaveVoiceProfileModal: React.FC<SaveVoiceProfileModalProps> = ({
  open,
  hasReferenceAudio,
  defaultLanguage,
  defaultTranscript,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState<string>('');
  const [color, setColor] = useState<string>(VOICE_PROFILE_AVATAR_COLORS[0]);
  const [category, setCategory] = useState<SavedVoiceProfile['category']>('narrator');
  const [language, setLanguage] = useState<string>(defaultLanguage || 'ar');
  const [transcript, setTranscript] = useState<string>(defaultTranscript || '');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasReferenceAudio) return;
    setIsSaving(true);
    try {
      await onSave({
        name: name.trim() || 'شخصية صوتية جديدة',
        avatarEmojiOrColor: color,
        category,
        language,
        referenceTranscript: transcript,
      });
      setName('');
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[9300] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl max-md:items-start max-md:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-md:pb-[max(1rem,env(safe-area-inset-bottom,0px))] max-md:overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="nl-studio-glass-panel w-full max-w-md rounded-3xl border border-rose-500/35 bg-zinc-950/95 p-5 sm:p-6 text-white space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-600/30 border border-rose-400/40 flex items-center justify-center text-rose-200">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold">
                حفظ شخصية صوتية في المتصفح
              </h3>
              <p className="text-[11px] text-white/60">
                تُحفظ البصمة الصوتية محلياً في IndexedDB لاستدعائها فوراً
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 sm:w-8 sm:h-8 rounded-lg bg-white/10 flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!hasReferenceAudio && (
          <div className="p-3 rounded-xl border border-amber-400/40 bg-amber-500/15 text-xs text-amber-100">
            يرجى رفع أو تسجيل عينة صوتية مرجعية أولاً قبل حفظ الشخصية الصوتية.
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-white/85">
            اسم الشخصية الصوتية:
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: صوتي الوثائقي، راوي الكتب، مقدم البودكاست..."
            className="w-full h-11 sm:h-10 px-3 rounded-xl border border-white/15 bg-black/50 text-base sm:text-xs text-white focus:border-rose-400 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-white/85">التصنيف:</label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as SavedVoiceProfile['category'])
              }
              className="w-full h-11 sm:h-10 px-3 rounded-xl border border-white/15 bg-zinc-900 text-base sm:text-xs text-white focus:border-rose-400 focus:outline-none"
            >
              <option value="narrator">راوي وثائقي / كتب</option>
              <option value="podcast">مذيع بودكاست</option>
              <option value="character">شخصية تمثيلية</option>
              <option value="custom">صوت مخصص</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-white/85">اللغة الأساسية:</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full h-11 sm:h-10 px-3 rounded-xl border border-white/15 bg-zinc-900 text-base sm:text-xs text-white focus:border-rose-400 focus:outline-none"
            >
              <option value="ar">العربية (AR)</option>
              <option value="en">English (EN)</option>
              <option value="fr">Français (FR)</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-white/85">
            لون أيقونة الشخصية:
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {VOICE_PROFILE_AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-11 h-11 sm:w-7 sm:h-7 rounded-full border-2 transition-transform cursor-pointer ${
                  color === c ? 'border-white scale-110' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-white/85">
            النص المنطوق داخل العينة المرجعية (اختياري لزيادة الدقة):
          </label>
          <textarea
            rows={2}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="اكتب ما يُقال في العينة الصوتية المرفوعة..."
            className="w-full rounded-xl border border-white/15 bg-black/50 p-2.5 text-base sm:text-xs text-white focus:border-rose-400 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="nl-studio-glass-btn h-11 sm:h-9 px-4 rounded-xl text-xs font-bold text-white cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={!hasReferenceAudio || isSaving}
            className="inline-flex items-center gap-1.5 h-11 sm:h-9 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-45"
          >
            <Check className="w-3.5 h-3.5" />
            <span>حفظ الشخصية الصوتية</span>
          </button>
        </div>
      </form>
    </div>
  );
};
