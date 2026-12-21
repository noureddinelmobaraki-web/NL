import React from 'react';
import {
  User,
  UserPlus,
  Download,
  Upload,
  Trash2,
  Check,
  Sparkles,
} from 'lucide-react';
import type { SavedVoiceProfile } from '../types/voiceCloning.types';

export interface VoiceProfilesShelfProps {
  profiles: SavedVoiceProfile[];
  activeProfileId: string | null;
  onSelectProfile: (profile: SavedVoiceProfile) => void;
  onDeleteProfile: (id: string) => void;
  onExportProfile: (profile: SavedVoiceProfile) => void;
  onImportProfileFile: (file: File) => void;
  onOpenSaveModal: () => void;
}

const CATEGORY_BADGES: Record<SavedVoiceProfile['category'], string> = {
  narrator: 'راوي',
  podcast: 'بودكاست',
  character: 'شخصية',
  custom: 'مخصص',
};

export const VoiceProfilesShelf: React.FC<VoiceProfilesShelfProps> = ({
  profiles,
  activeProfileId,
  onSelectProfile,
  onDeleteProfile,
  onExportProfile,
  onImportProfileFile,
  onOpenSaveModal,
}) => {
  return (
    <div className="nl-studio-glass-panel rounded-2xl p-4 border border-rose-500/25 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-white">
          <Sparkles className="w-4 h-4 text-rose-400" />
          <span>مكتبة شخصياتي الصوتية المحفوظة ({profiles.length})</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-8 px-3 rounded-xl text-xs font-bold text-rose-100 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-rose-400" />
            <span>استيراد شخصية (.nlvoice.json)</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportProfileFile(f);
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            onClick={onOpenSaveModal}
            className="inline-flex items-center gap-1.5 h-11 sm:h-8 px-3 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-extrabold transition-colors cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>حفظ العينة الحالية كشخصية</span>
          </button>
        </div>
      </div>

      {profiles.length === 0 ? (
        <div className="p-4 rounded-xl border border-dashed border-rose-500/30 bg-rose-950/15 text-center text-xs text-rose-100/75">
          لم تقم بحفظ أي شخصية صوتية بعد. ارفع أو سجّل عينة صوتية بالأسفل ثم اضغط «حفظ العينة الحالية كشخصية» لاستدعائها بضغطة واحدة في أي وقت.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {profiles.map((p) => {
            const isSelected = p.id === activeProfileId;
            return (
              <div
                key={p.id}
                onClick={() => onSelectProfile(p)}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                  isSelected
                    ? 'border-rose-400 bg-rose-500/20 text-white shadow-[0_0_24px_rgba(225,29,72,0.25)]'
                    : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-white/85'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-extrabold text-xs shrink-0"
                    style={{ backgroundColor: p.avatarEmojiOrColor || '#e11d48' }}
                  >
                    {isSelected ? <Check className="w-4 h-4" /> : <User className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold truncate">{p.name}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-rose-200/80">
                      <span>{CATEGORY_BADGES[p.category]}</span>
                      <span>·</span>
                      <span>{p.language.toUpperCase()}</span>
                      <span>·</span>
                      <span>{p.durationSec}s</span>
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => onExportProfile(p)}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1.5 rounded-lg bg-white/10 text-white/75 hover:text-white cursor-pointer"
                    title="تصدير ملف الشخصية (.nlvoice.json)"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProfile(p.id)}
                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1.5 rounded-lg bg-rose-500/20 text-rose-200 hover:bg-rose-500/40 cursor-pointer"
                    title="حذف الشخصية"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
