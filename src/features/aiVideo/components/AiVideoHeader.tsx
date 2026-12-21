import React from 'react';
import {
  ArrowRight,
  Clapperboard,
  Compass,
  Film,
  History,
  Scissors,
  Shield,
  Sparkles,
  Sun,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { StudioAdminModelToolbar } from '../../studioAdmin/StudioAdminModelToolbar';
import type { StudioModelManagerHandle } from '../../studioAdmin/useStudioModelManager';
import { AdminArchiveDrawerButton } from '../../universalVault/components/AdminArchiveDrawerButton';
import type { AiVideoStudioTab } from '../types/aiVideo.types';

export interface AiVideoHeaderProps {
  activeTab: AiVideoStudioTab;
  activeWindowKey: string;
  onSelectTab: (tab: AiVideoStudioTab) => void;
  onOpenHistory: () => void;
  onClose: () => void;
  adminManager: StudioModelManagerHandle;
  hiddenCount: number;
  galleryCount: number;
  isAdminUser?: boolean;
  hfPoolMonitor?: React.ReactNode;
}

const SUB_WINDOW_TABS: readonly {
  id: AiVideoStudioTab;
  labelAr: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'generate', labelAr: 'توليد المشاهد والتحريك', icon: Film },
  { id: 'upscale_vfi', labelAr: 'ترقية الدقة والفريمات', icon: Wand2 },
  { id: 'matting_erase', labelAr: 'العزل وإزالة العناصر', icon: Scissors },
  { id: 'relight_foley', labelAr: 'الإضاءة والمؤثرات الصوتية', icon: Sun },
  { id: 'avatar_dub_swap', labelAr: 'الأفاتار والدبلجة وتبديل الوجه', icon: UserCheck },
  { id: 'gallery', labelAr: 'معرض الجلسة', icon: Sparkles },
  { id: 'explore', labelAr: 'الاستكشاف', icon: Compass },
];

const ADMIN_MODERATION_TAB: {
  id: AiVideoStudioTab;
  labelAr: string;
  icon: React.ComponentType<{ className?: string }>;
} = {
  id: 'admin',
  labelAr: 'إدارة المعرض',
  icon: Shield,
};

export const AiVideoHeader: React.FC<AiVideoHeaderProps> = ({
  activeTab,
  activeWindowKey,
  onSelectTab,
  onOpenHistory,
  onClose,
  adminManager,
  hiddenCount,
  galleryCount,
  isAdminUser = false,
  hfPoolMonitor,
}) => {
  const visibleTabs = isAdminUser
    ? [...SUB_WINDOW_TABS, ADMIN_MODERATION_TAB]
    : SUB_WINDOW_TABS;
  return (
    <header className="nl-studio-glass-header sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-3 sm:py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand & Back */}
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
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500/30 to-rose-500/30 border border-indigo-400/40 flex items-center justify-center text-indigo-200 shrink-0">
                <Clapperboard className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                  AI Video — استوديو الفيديو السينمائي والمعالجة المتقدمة
                </h1>
                <p className="text-[11px] text-white/65 hidden md:block truncate">
                  5 نوافذ متخصصة · توليد 4K، ترقية 120fps، عزل الخلفية، إعادة الإضاءة والفولي، والأفاتار والدبلجة
                </p>
              </div>
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            {hfPoolMonitor}

            <StudioAdminModelToolbar
              manager={adminManager}
              hiddenCount={hiddenCount}
              activeWindowKey={activeWindowKey}
            />

            <button
              type="button"
              onClick={onOpenHistory}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-11 sm:h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>السجل</span>
            </button>

            <AdminArchiveDrawerButton toolScope={'aiVideo' as any} />
          </div>
        </div>

        {/* 5 Isolated Sub-Windows + Session Gallery + Public Explore + Admin Moderation */}
        <div
          role="tablist"
          aria-label="نوافذ استوديو الفيديو الذكي"
          className="nl-studio-glass-surface flex flex-nowrap overflow-x-auto no-scrollbar md:flex-wrap items-center gap-1.5 p-1.5 rounded-2xl"
        >
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isSelected =
              activeTab === tab.id ||
              (tab.id === 'avatar_dub_swap' && activeTab === 'avatar');
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex shrink-0 min-w-max md:flex-1 md:min-w-[130px] items-center justify-center gap-1.5 h-11 sm:h-9 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  isSelected
                    ? 'nl-studio-glass-btn-primary text-white shadow-md'
                    : 'text-white/75 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {tab.labelAr}
                  {tab.id === 'gallery' && galleryCount > 0 ? ` (${galleryCount})` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
