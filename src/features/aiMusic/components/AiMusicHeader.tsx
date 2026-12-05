import React from 'react';
import {
  ArrowRight,
  History,
  Music,
  Mic2,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { AdminArchiveDrawerButton } from '../../universalVault/components/AdminArchiveDrawerButton';

export interface AiMusicHeaderProps {
  completedSongsCount: number;
  onOpenVoiceCloning?: () => void;
  onOpenAudioEdit?: () => void;
  onOpenHistory: () => void;
  onClose: () => void;
}

export const AiMusicHeader: React.FC<AiMusicHeaderProps> = ({
  completedSongsCount,
  onOpenVoiceCloning,
  onOpenAudioEdit,
  onOpenHistory,
  onClose,
}) => {
  return (
    <header className="nl-studio-glass-header sticky top-0 z-30 border-b border-emerald-500/25">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>الرئيسية</span>
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/40 to-amber-500/35 border border-emerald-400/50 flex items-center justify-center text-emerald-200 shrink-0 shadow-[0_0_22px_rgba(16,185,129,0.32)]">
              <Music className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                AI Music &amp; Singing — استوديو التأليف الموسيقي والغناء بالذكاء الاصطناعي
              </h1>
              <p className="text-[11px] text-emerald-200/80 hidden md:block truncate">
                11 محرك تلحين وغناء كامل · تحويل صوت المغني · فصل المسارات وماسترينغ 48kHz
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 text-xs text-emerald-100/85 px-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>أغانٍ منجزة: {completedSongsCount}</span>
          </div>

          {onOpenVoiceCloning && (
            <button
              type="button"
              onClick={onOpenVoiceCloning}
              className="nl-studio-glass-btn hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-emerald-100 whitespace-nowrap cursor-pointer"
            >
              <Mic2 className="w-3.5 h-3.5 text-emerald-300" />
              <span>استنساخ الصوت</span>
            </button>
          )}

          {onOpenAudioEdit && (
            <button
              type="button"
              onClick={onOpenAudioEdit}
              className="nl-studio-glass-btn hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-amber-100 whitespace-nowrap cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-300" />
              <span>محرر الصوت</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenHistory}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>السجل</span>
          </button>

          <AdminArchiveDrawerButton toolScope={'aiMusic' as any} />
        </div>
      </div>
    </header>
  );
};
