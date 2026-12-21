import React from 'react';
import {
  ArrowRight,
  History,
  Layers,
  Scissors,
  Shirt,
  Smile,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { StudioAdminModelToolbar } from '../../studioAdmin/StudioAdminModelToolbar';
import type { StudioModelManagerHandle } from '../../studioAdmin/useStudioModelManager';
import { AdminArchiveDrawerButton } from '../../universalVault/components/AdminArchiveDrawerButton';
import { STYLE_LAB_WINDOW_TABS } from '../constants/styleLabModels';
import type { StyleLabWindowId } from '../types/aiStyleLab.types';

export interface StyleLabHeaderProps {
  activeWindow: StyleLabWindowId;
  onSelectWindow: (windowId: StyleLabWindowId) => void;
  onOpenHistory: () => void;
  onClose: () => void;
  adminManager: StudioModelManagerHandle;
  hiddenCount: number;
  hfPoolMonitor?: React.ReactNode;
}

const WINDOW_ICONS: Record<StyleLabWindowId, React.ComponentType<{ className?: string }>> = {
  face_swap: UserCheck,
  fashion_tryon: Shirt,
  hair_age_makeup: Scissors,
  expressions: Smile,
  character_sheets: Layers,
};

export const StyleLabHeader: React.FC<StyleLabHeaderProps> = ({
  activeWindow,
  onSelectWindow,
  onOpenHistory,
  onClose,
  adminManager,
  hiddenCount,
  hfPoolMonitor,
}) => {
  return (
    <header className="nl-studio-glass-header sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-3 sm:py-3 space-y-2.5">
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
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-pink-500/30 to-amber-500/30 border border-pink-400/40 flex items-center justify-center text-pink-200 shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                  AI Style, Face &amp; Fashion Lab — مختبر الهوية والأزياء والتجميل
                </h1>
                <p className="text-[11px] text-white/65 hidden md:block truncate">
                  5 نوافذ متخصصة · تبديل الوجوه، البروفا الافتراضية للملابس، الشعر والعمر والمكياج، التعابير وصحائف الشخصيات
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 min-w-0 max-w-full sm:shrink-0">
            {hfPoolMonitor}

            <StudioAdminModelToolbar
              manager={adminManager}
              hiddenCount={hiddenCount}
              activeWindowKey={activeWindow}
            />

            <button
              type="button"
              onClick={onOpenHistory}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>السجل</span>
            </button>

            <AdminArchiveDrawerButton toolScope="aiStyleLab" />
          </div>
        </div>

        {/* 5 Isolated Sub-Windows */}
        <div
          role="tablist"
          aria-label="نوافذ مختبر الهوية والأزياء والتجميل"
          className="nl-studio-glass-surface flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl"
        >
          {STYLE_LAB_WINDOW_TABS.map((tab) => {
            const Icon = WINDOW_ICONS[tab.id];
            const isSelected = activeWindow === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectWindow(tab.id)}
                className={`inline-flex flex-1 min-w-[140px] items-center justify-center gap-1.5 h-11 sm:h-9 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? 'nl-studio-glass-btn-primary text-zinc-950 shadow-md'
                    : 'text-white/75 hover:bg-white/[0.06] hover:text-white'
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
