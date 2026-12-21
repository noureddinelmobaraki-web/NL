import React from 'react';
import {
  ArrowRight,
  History,
  Mic2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { StudioAdminModelToolbar } from '../../studioAdmin/StudioAdminModelToolbar';
import type { StudioModelManagerHandle } from '../../studioAdmin/useStudioModelManager';
import { AdminArchiveDrawerButton } from '../../universalVault/components/AdminArchiveDrawerButton';

export interface VoiceCloningHeaderProps {
  savedProfilesCount: number;
  onOpenSaveProfileModal: () => void;
  onOpenHistory: () => void;
  onClose: () => void;
  adminManager: StudioModelManagerHandle;
  hiddenCount: number;
  activeWindowKey?: string;
  hfPoolMonitor?: React.ReactNode;
}

export const VoiceCloningHeader: React.FC<VoiceCloningHeaderProps> = ({
  savedProfilesCount,
  onOpenSaveProfileModal,
  onOpenHistory,
  onClose,
  adminManager,
  hiddenCount,
  activeWindowKey = 'all',
  hfPoolMonitor,
}) => {
  return (
    <header className="nl-studio-glass-header sticky top-0 z-30 border-b border-rose-500/25 max-md:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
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
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-600/40 to-rose-900/40 border border-rose-400/45 flex items-center justify-center text-rose-200 shrink-0 shadow-[0_0_20px_rgba(225,29,72,0.3)]">
              <Mic2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                Voice Cloning — استوديو استنساخ الصوت والشخصيات الصوتية
              </h1>
              <p className="text-[11px] text-rose-200/75 hidden md:block truncate">
                31 محرك استنساخ فوري (Zero-Shot) · العربية الأصيلة والدارجة · حفظ الشخصيات الصوتية في المتصفح
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 min-w-0 max-w-full sm:shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 text-xs text-rose-100/80 px-2">
            <ShieldCheck className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>استنساخ من 3 إلى 15 ثانية فقط</span>
          </div>

          {hfPoolMonitor}

          <StudioAdminModelToolbar
            manager={adminManager}
            hiddenCount={hiddenCount}
            activeWindowKey={activeWindowKey}
          />

          <button
            type="button"
            onClick={onOpenSaveProfileModal}
            className="inline-flex items-center gap-1.5 h-11 sm:h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition-colors cursor-pointer shadow-[0_0_20px_rgba(225,29,72,0.35)]"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>حفظ كشخصية صوتية ({savedProfilesCount})</span>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>السجل</span>
          </button>

          <AdminArchiveDrawerButton toolScope={'voiceCloning' as any} />
        </div>
      </div>
    </header>
  );
};

