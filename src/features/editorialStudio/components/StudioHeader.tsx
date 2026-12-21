import React, { useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Cpu,
  FolderOpen,
  Maximize2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  EditorialStudioConfig,
  HardwareProfile,
  StudioProfilePreset,
} from '../types/editorial.types';
import { AdminCloudPrewarmPill } from '../../../components/AdminCloudPrewarmPill';

export interface StudioHeaderProps {
  config: EditorialStudioConfig;
  hardwareProfile: HardwareProfile | null;
  liveFps: number;
  profiles: StudioProfilePreset[];
  isAdminUser?: boolean;
  onSaveProfile: (name: string) => void;
  onLoadProfile: (id: string) => void;
  onDeleteProfile: (id: string) => void;
  onResetConfig: () => void;
  onToggleFullscreen: () => void;
  onBackToAlignment?: () => void;
}

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  config,
  hardwareProfile,
  liveFps,
  profiles,
  isAdminUser = false,
  onSaveProfile,
  onLoadProfile,
  onDeleteProfile,
  onResetConfig,
  onToggleFullscreen,
  onBackToAlignment,
}) => {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');

  const handleSave = () => {
    const trimmed = newProfileName.trim();
    if (!trimmed) return;
    onSaveProfile(trimmed);
    setNewProfileName('');
  };

  const gpuShort = hardwareProfile?.gpuRenderer
    ? hardwareProfile.gpuRenderer
        .replace(/^ANGLE\s*\([^,]*,\s*/i, '')
        .replace(/\).*$/, '')
        .slice(0, 26)
    : 'GPU';

  const mp4Label =
    hardwareProfile?.recommendedPipeline === 'webcodecs-mp4'
      ? 'MP4 WebCodecs'
      : hardwareProfile?.recommendedPipeline === 'mediarecorder-mp4'
        ? 'MP4'
        : 'WebM';

  return (
    <header className="sticky top-0 z-30 border-b border-white/12 bg-black/95 backdrop-blur-xl pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] lg:pt-0">
      <div className="px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
        {/* Right side (RTL): Back + Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          {onBackToAlignment && (
            <button
              type="button"
              onClick={onBackToAlignment}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-white/15 bg-[#111113] hover:bg-white hover:text-black text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>العودة للمحاذاة</span>
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white tracking-tight truncate">
              استوديو الكلمات السينمائية
            </h1>
            <p className="hidden md:block text-[11px] text-neutral-400 truncate">
              18 نمطاً بصرياً • محرك WebGL &amp; 35mm • تصدير مباشر بدقة كاملة
            </p>
          </div>
        </div>

        {/* Center: Compact hardware & output metrics (plain typographic readout) */}
        <div className="hidden xl:flex items-center gap-4 text-[11px] text-neutral-400 tabular-nums">
          <div className="flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-neutral-300" />
            <span>
              {hardwareProfile
                ? `${hardwareProfile.cpuCores} أنوية · ${gpuShort} · ${hardwareProfile.hasWebGL2 ? 'WebGL2' : 'WebGL1'} · ${mp4Label}`
                : 'جاري قراءة العتاد...'}
            </span>
          </div>
          <span className="text-white/20">|</span>
          <div className="text-neutral-200 font-medium">
            {config.exportConfig.width}×{config.exportConfig.height} · {config.exportConfig.fps}fps
            {liveFps > 0 ? ` · معاينة ${liveFps}fps` : ''}
          </div>
        </div>

        {/* Left side (RTL): Admin Pre-Warm + Profiles + Reset + Fullscreen */}
        <div className="flex items-center gap-1.5 shrink-0 relative">
          {isAdminUser && <AdminCloudPrewarmPill isAdminUser={isAdminUser} compact />}
          <button
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-white/15 bg-[#111113] hover:bg-white/10 text-xs font-medium text-neutral-200 transition-colors cursor-pointer"
            title="إدارة البروفايلات المحفوظة"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">البروفايلات</span>
            {profiles.length > 0 && (
              <span className="text-[10px] text-neutral-400 tabular-nums">({profiles.length})</span>
            )}
          </button>

          <button
            type="button"
            onClick={onResetConfig}
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-white/15 bg-[#111113] hover:bg-white/10 text-neutral-300 hover:text-white transition-colors cursor-pointer"
            title="إعادة ضبط الإعدادات للافتراضي"
            aria-label="إعادة ضبط الإعدادات للافتراضي"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-white/15 bg-[#111113] hover:bg-white/10 text-neutral-300 hover:text-white transition-colors cursor-pointer"
            title="ملء الشاشة للمعاينة"
            aria-label="ملء الشاشة للمعاينة"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {/* Profiles Popover */}
          {profileMenuOpen && (
            <div className="absolute left-0 top-10 w-72 rounded-xl border border-white/15 bg-[#09090b] shadow-2xl p-3 z-50 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">البروفايلات المحفوظة</span>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen(false)}
                  className="text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                >
                  إغلاق
                </button>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newProfileName}
                  onChange={(e) => setNewProfileName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSave();
                  }}
                  placeholder="اسم البروفايل الجديد..."
                  className="flex-1 min-w-0 h-11 text-base lg:h-8 lg:text-xs px-2.5 rounded-lg border border-white/15 bg-black text-white placeholder:text-neutral-500 focus:outline-none focus:border-white/40"
                />
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!newProfileName.trim()}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white text-black text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>حفظ</span>
                </button>
              </div>

              <div className="max-h-52 overflow-y-auto divide-y divide-white/8">
                {profiles.length === 0 ? (
                  <p className="text-[11px] text-neutral-500 py-3 text-center">
                    لا توجد بروفايلات محفوظة بعد.
                  </p>
                ) : (
                  profiles.map((prof) => (
                    <div key={prof.id} className="flex items-center justify-between gap-2 py-2">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadProfile(prof.id);
                          setProfileMenuOpen(false);
                        }}
                        className="flex-1 min-w-0 text-right hover:text-white text-xs text-neutral-200 truncate cursor-pointer"
                      >
                        <div className="font-medium truncate">{prof.name}</div>
                        <div className="text-[10px] text-neutral-500 tabular-nums">
                          {prof.config.styleId} · {prof.config.exportConfig.width}×
                          {prof.config.exportConfig.height}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProfile(prof.id)}
                        className="p-1.5 rounded-md text-neutral-500 hover:text-red-400 hover:bg-white/5 cursor-pointer"
                        title="حذف البروفايل"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
