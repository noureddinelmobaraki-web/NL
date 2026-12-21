import React from 'react';
import {
  ArrowRight,
  AudioLines,
  FileMusic,
  History,
  Mic,
  Mic2,
  Music,
  Sliders,
  Sparkles,
  Waves,
} from 'lucide-react';
import { StudioAdminModelToolbar } from '../../studioAdmin/StudioAdminModelToolbar';
import type { StudioModelManagerHandle } from '../../studioAdmin/useStudioModelManager';
import { AdminArchiveDrawerButton } from '../../universalVault/components/AdminArchiveDrawerButton';
import { AI_MUSIC_SUB_WINDOW_TABS } from '../constants/aiMusicModels';
import type { AiMusicSubWindowId } from '../types/aiMusic.types';

export interface AiMusicHeaderProps {
  activeSubWindow: AiMusicSubWindowId;
  onSelectSubWindow: (tab: AiMusicSubWindowId) => void;
  completedSongsCount: number;
  onOpenVoiceCloning?: () => void;
  onOpenAudioEdit?: () => void;
  onOpenHistory: () => void;
  onClose: () => void;
  adminManager: StudioModelManagerHandle;
  hiddenCount: number;
  hfPoolMonitor?: React.ReactNode;
}

const SUB_WINDOW_ICONS: Record<
  AiMusicSubWindowId,
  React.ComponentType<{ className?: string }>
> = {
  song_gen: Music,
  hum_live: Mic,
  singing_vc: Mic2,
  midi_analysis: FileMusic,
  sfx_clean_stems: Waves,
};

export const AiMusicHeader: React.FC<AiMusicHeaderProps> = ({
  activeSubWindow,
  onSelectSubWindow,
  completedSongsCount,
  onOpenVoiceCloning,
  onOpenAudioEdit,
  onOpenHistory,
  onClose,
  adminManager,
  hiddenCount,
  hfPoolMonitor,
}) => {
  return (
    <header className="nl-studio-glass-header sticky top-0 z-30 border-b border-emerald-500/25 max-sm:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>الرئيسية</span>
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/40 to-amber-500/35 border border-emerald-400/50 flex items-center justify-center text-emerald-200 shrink-0 shadow-[0_0_22px_rgba(16,185,129,0.32)]">
                <AudioLines className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                  AI Music &amp; Singing — استوديو التأليف الموسيقي والغناء بالذكاء الاصطناعي
                </h1>
                <p className="text-[11px] text-emerald-200/80 hidden md:block truncate">
                  5 نوافذ متخصصة · 25 محرك تلحين وغناء ودندنة حية وتحليل MIDI وفصل المسارات 48kHz
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 max-sm:shrink max-sm:w-full max-sm:justify-start">
            <div className="hidden xl:flex items-center gap-1.5 text-xs text-emerald-100/85 px-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>أغانٍ منجزة: {completedSongsCount}</span>
            </div>

            {hfPoolMonitor}

            <StudioAdminModelToolbar
              manager={adminManager}
              hiddenCount={hiddenCount}
              activeWindowKey={activeSubWindow}
            />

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
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>السجل</span>
            </button>

            <AdminArchiveDrawerButton toolScope={'aiMusic' as any} />
          </div>
        </div>

        {/* 5 Isolated Sub-Windows */}
        <div
          role="tablist"
          aria-label="نوافذ استوديو الموسيقى والغناء"
          className="nl-studio-glass-surface flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl"
        >
          {AI_MUSIC_SUB_WINDOW_TABS.map((tab) => {
            const Icon = SUB_WINDOW_ICONS[tab.id];
            const isSelected = activeSubWindow === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectSubWindow(tab.id)}
                className={`inline-flex flex-1 min-w-[140px] items-center justify-center gap-1.5 h-11 sm:h-9 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-600/40 border border-emerald-400/50 text-white shadow-[0_0_16px_rgba(16,185,129,0.28)]'
                    : 'text-white/75 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.labelAr}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};

