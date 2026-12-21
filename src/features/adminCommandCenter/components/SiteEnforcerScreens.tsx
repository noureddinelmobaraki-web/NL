/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Site-wide Liquid Glass enforcement overlays:
 * - MaintenanceScreen: shown when `maintenance_global` or a section is under maintenance (Admin bypasses automatically).
 * - BannedAccountScreen: shown when the authenticated user has `profiles.is_banned = true`.
 * - RestrictedStudioScreen: shown when `restricted_features.aiStudios = true` or a studio is globally disabled.
 */

import React from 'react';
import { ArrowRight, Ban, Clock, LogOut, ShieldAlert, Wrench } from 'lucide-react';
import { StudioGlassShell } from '../../studioTheme/StudioGlassShell';

export const MaintenanceScreen: React.FC<{
  messageAr: string;
  sectionLabelAr?: string;
  onGoHome?: () => void;
}> = ({ messageAr, sectionLabelAr, onGoHome }) => {
  return (
    <div className="fixed inset-0 z-[9400]">
      <StudioGlassShell studioTone="admin" layoutMode="scroll" dir="rtl">
        <div className="min-h-dvh flex items-center justify-center p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          <div className="nl-studio-glass-panel w-full max-w-lg rounded-3xl p-7 text-center space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/45 bg-amber-500/15 text-amber-200">
              <Wrench className="h-8 w-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-extrabold text-white m-0">
                {sectionLabelAr ? `قسم ${sectionLabelAr} قيد الصيانة` : 'المنصة قيد الصيانة المؤقتة'}
              </h1>
              <p className="text-sm text-zinc-200/90 leading-relaxed m-0">
                {messageAr || 'نقوم حالياً بتحديثات تقنية لتحسين الأداء، نعود إليكم قريباً.'}
              </p>
            </div>
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                className="nl-studio-glass-btn-primary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-extrabold cursor-pointer"
              >
                <ArrowRight className="h-4 w-4" />
                <span>العودة إلى الواجهة الرئيسية</span>
              </button>
            )}
          </div>
        </div>
      </StudioGlassShell>
    </div>
  );
};

export const BannedAccountScreen: React.FC<{
  banReason: string | null;
  bannedUntil: string | null;
  onSignOut: () => void;
}> = ({ banReason, bannedUntil, onSignOut }) => {
  const formattedUntil = bannedUntil
    ? new Date(bannedUntil).toLocaleString('ar-MA', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  return (
    <div className="fixed inset-0 z-[9500]">
      <StudioGlassShell studioTone="admin" layoutMode="scroll" dir="rtl">
        <div className="min-h-dvh flex items-center justify-center p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          <div className="nl-studio-glass-panel w-full max-w-lg rounded-3xl p-7 text-center space-y-5 border-rose-400/40">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/45 bg-rose-500/20 text-rose-200">
              <Ban className="h-8 w-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-extrabold text-white m-0">
                تم تقييد أو إيقاف هذا الحساب
              </h1>
              <p className="text-sm text-zinc-200/90 leading-relaxed m-0">
                لا يمكنك استخدام المنصة حالياً نظراً لتفعيل قرار إيقاف على حسابك من قِبل الإدارة.
              </p>
            </div>

            {banReason && (
              <div className="nl-studio-glass-surface rounded-2xl p-4 text-right space-y-1">
                <span className="text-[11px] font-bold text-rose-300 block">سبب الإيقاف</span>
                <p className="text-xs text-zinc-100 m-0 leading-relaxed">{banReason}</p>
              </div>
            )}

            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/35 px-3.5 py-2 text-xs text-zinc-200">
              <Clock className="h-4 w-4 text-amber-300" />
              <span>
                {formattedUntil ? `ينتهي الإيقاف بتاريخ: ${formattedUntil}` : 'إيقاف مفتوح المدة'}
              </span>
            </div>

            <div>
              <button
                type="button"
                onClick={onSignOut}
                className="nl-studio-glass-btn inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        </div>
      </StudioGlassShell>
    </div>
  );
};

export const RestrictedStudioScreen: React.FC<{
  titleAr: string;
  reasonAr: string;
  onGoHome: () => void;
}> = ({ titleAr, reasonAr, onGoHome }) => {
  return (
    <div className="fixed inset-0 z-[9300]">
      <StudioGlassShell studioTone="admin" layoutMode="scroll" dir="rtl">
        <div className="min-h-dvh flex items-center justify-center p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          <div className="nl-studio-glass-panel w-full max-w-md rounded-3xl p-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-200">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-extrabold text-white m-0">{titleAr}</h2>
            <p className="text-xs text-zinc-300 leading-relaxed m-0">{reasonAr}</p>
            <button
              type="button"
              onClick={onGoHome}
              className="nl-studio-glass-btn-primary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-extrabold cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" />
              <span>العودة للرئيسية</span>
            </button>
          </div>
        </div>
      </StudioGlassShell>
    </div>
  );
};
