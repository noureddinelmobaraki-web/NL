import React from 'react';
import {
  ArrowRight,
  Clapperboard,
  Film,
  History,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { AdminArchiveDrawerButton } from '../../universalVault/components/AdminArchiveDrawerButton';
import type { AiVideoStudioTab } from '../types/aiVideo.types';

export interface AiVideoHeaderProps {
  activeTab: AiVideoStudioTab;
  onSelectTab: (tab: AiVideoStudioTab) => void;
  onOpenHistory: () => void;
  onClose: () => void;
}

export const AiVideoHeader: React.FC<AiVideoHeaderProps> = ({
  activeTab,
  onSelectTab,
  onOpenHistory,
  onClose,
}) => {
  return (
    <header className="nl-studio-glass-header sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand & Back */}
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
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500/30 to-rose-500/30 border border-indigo-400/40 flex items-center justify-center text-indigo-200 shrink-0">
              <Clapperboard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                AI Video — استوديو الفيديو السينمائي والتحريك الذكي
              </h1>
              <p className="text-[11px] text-white/65 hidden md:block truncate">
                16 محرك فيديو وتحريك شخصيات ومزامنة شفاه · صوت متزامن · تحكم بالإطار الأول والأخير
              </p>
            </div>
          </div>
        </div>

        {/* Center 3-Tab Switcher */}
        <div className="nl-studio-glass-surface inline-flex items-center gap-1 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => onSelectTab('generate')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'generate'
                ? 'nl-studio-glass-btn-primary text-white'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>توليد وتحريك الفيديو (11 محرك)</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('avatar')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'avatar'
                ? 'nl-studio-glass-btn-primary text-white'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>مزامنة الشفاه والشخصيات الناطقة (5)</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('gallery')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'gallery'
                ? 'nl-studio-glass-btn-primary text-white'
                : 'text-white/75 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>معرض الجلسة</span>
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 text-xs text-white/75 px-2">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span>رندرة سينمائية بصوت متزامن</span>
          </div>

          <button
            type="button"
            onClick={onOpenHistory}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>السجل</span>
          </button>

          <AdminArchiveDrawerButton toolScope={'aiVideo' as any} />
        </div>
      </div>
    </header>
  );
};
