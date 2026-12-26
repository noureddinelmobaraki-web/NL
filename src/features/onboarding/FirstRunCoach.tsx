/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useMemo, useState } from 'react';
import { z } from 'zod';
import { ArrowUpRight, Compass, Search, Sparkles, X } from 'lucide-react';
import { useAppActions, useAppNavigation } from '../../context/AppContext';
import { navigateWithTransition } from '../../core/transitionRouter';
import { isAutomatedEnv } from '../../utils/env';
import { readStore, writeStore } from '../../utils/storage';
import { getVisibleStartHerePaths, type StartHerePath } from './startHereCatalog';
import { useIsFinePointer, useIsPhone } from '../../hooks/useMediaQuery';

export const FIRST_RUN_STORAGE_KEY = 'nl_first_run_coach_v1';

const coachStateSchema = z.object({
  v: z.number(),
  dismissed: z.boolean(),
});

interface CoachStep {
  readonly id: string;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly bodyAr: string;
  readonly bodyEn: string;
}

function getCoachSteps(isFinePointer: boolean, isPhone: boolean): CoachStep[] {
  const steps: CoachStep[] = [
    {
      id: 'wheel',
      titleAr: '1. تنقّل بعجلة العوالم',
      titleEn: '1. Spin the World Wheel',
      bodyAr: isFinePointer
        ? 'اضغط على أي شريحة أو اسحب العجلة لاكتشاف 47 أداة وعالماً، أو اضغط Shift+M من أي صفحة.'
        : 'اضغط على أي شريحة أو اسحب العجلة لاكتشاف 47 أداة وعالماً، أو المس حبة NL من أي صفحة.',
      bodyEn: isFinePointer
        ? 'Tap or drag any slice to explore 47 tools and worlds, or press Shift+M anywhere.'
        : 'Tap or drag any slice to explore 47 tools and worlds, or tap the NL pill from any page.',
    },
    {
      id: 'palette',
      titleAr: isFinePointer ? '2. ابحث فوراً بـ Ctrl+K' : '2. ابحث فوراً',
      titleEn: isFinePointer ? '2. Jump Anywhere with Ctrl+K' : '2. Jump Anywhere with Search',
      bodyAr: isFinePointer
        ? 'افتح لوحة الأوامر السريعة بالضغط على Ctrl+K أو / للوصول لأي أداة أو أغنية بالعربية والإنجليزية.'
        : 'المس أيقونة البحث بجانب حبة NL للوصول السريع لأي أداة أو صفحة أو أغنية بالعربية والإنجليزية.',
      bodyEn: isFinePointer
        ? 'Press Ctrl+K or / to search any tool, page, or song in Arabic or English.'
        : 'Tap the Search button next to the NL pill to find any tool, page, or song in Arabic or English.',
    },
  ];

  if (!isPhone) {
    steps.push({
      id: 'bridge',
      titleAr: '3. شريط الجسر العلوي',
      titleEn: '3. Contextual Bridge Bar',
      bodyAr: 'استخدم أزرار الرجوع والبحث والأدوات المرتبطة بجانب حبة NL للتنقل السلس دون فقدان عملك.',
      bodyEn: 'Use Back, Search, and Related Tools next to the NL pill to move without losing flow.',
    });
  }

  return steps;
}

export const FirstRunCoach: React.FC = () => {
  const automated = isAutomatedEnv();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (automated) return true;
    const saved = readStore(FIRST_RUN_STORAGE_KEY, coachStateSchema, {
      v: 1,
      dismissed: false,
    });
    return saved.dismissed;
  });
  const [stepIdx, setStepIdx] = useState(0);

  const { artTab } = useAppNavigation();
  const { navigateTo, openLiquidGlass, openArt, openMusicBattle } = useAppActions();

  const isRtl =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('dir') !== 'ltr';

  const quickPaths = useMemo(() => getVisibleStartHerePaths().slice(0, 3), []);
  const isFinePointer = useIsFinePointer();
  const isPhone = useIsPhone();
  const coachSteps = useMemo(
    () => getCoachSteps(isFinePointer, isPhone),
    [isFinePointer, isPhone],
  );

  if (automated || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    writeStore(FIRST_RUN_STORAGE_KEY, { v: 1, dismissed: true });
  };

  const handleLaunchPath = (item: StartHerePath) => {
    handleDismiss();
    void navigateWithTransition(
      () => {
        if (item.page === 'liquidGlass') {
          openLiquidGlass(item.liquidGlassMode);
        } else if (item.page === 'art') {
          openArt(artTab);
        } else if (item.page === 'musicBattle') {
          openMusicBattle();
        } else {
          navigateTo(item.page, item.cinemaTab);
        }
      },
      { targetRoute: item.route },
    );
  };

  const activeIdx = Math.min(stepIdx, coachSteps.length - 1);
  const step = coachSteps[activeIdx];
  const isLast = activeIdx >= coachSteps.length - 1;

  return (
    <aside
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={isRtl ? 'دليل البدء السريع' : 'Quick Start Guide'}
      style={{ zIndex: 'var(--nl-z-coach, 10850)' as unknown as React.CSSProperties['zIndex'] }}
      className={`fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] ${
        isRtl ? 'right-3 sm:right-5' : 'left-3 sm:left-5'
      } w-[min(22.5rem,calc(100vw-1.5rem))] rounded-2xl border border-white/15 bg-[#121216]/95 sm:backdrop-blur-md text-[#f5f1e8] shadow-2xl p-3.5`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeIdx === 0 ? (
            <Compass className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : activeIdx === 1 ? (
            <Search className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          )}
          <h3 className="text-xs font-extrabold truncate">
            {isRtl ? step.titleAr : step.titleEn}
          </h3>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={isRtl ? 'إغلاق الدليل' : 'Dismiss guide'}
          className="p-1 rounded-lg text-white/65 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="mt-1.5 text-[11px] leading-relaxed text-white/75">
        {isRtl ? step.bodyAr : step.bodyEn}
      </p>

      {isLast && quickPaths.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {quickPaths.map((path) => (
            <button
              key={path.id}
              type="button"
              onClick={() => handleLaunchPath(path)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer"
            >
              <span>{isRtl ? path.titleAr : path.titleEn}</span>
              <ArrowUpRight className="w-3 h-3 opacity-70" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {coachSteps.map((s, idx) => (
            <span
              key={s.id}
              className={`h-1.5 rounded-full transition-all ${
                idx === activeIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/25'
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-2.5 py-1 rounded-lg text-[11px] text-white/65 hover:text-white cursor-pointer"
          >
            {isRtl ? 'تخطي' : 'Skip'}
          </button>
          <button
            type="button"
            onClick={() => (isLast ? handleDismiss() : setStepIdx(activeIdx + 1))}
            className="px-3 py-1 rounded-lg bg-white text-black text-[11px] font-bold hover:bg-white/90 cursor-pointer"
          >
            {isLast ? (isRtl ? 'ابدأ الآن' : 'Got it') : isRtl ? 'التالي' : 'Next'}
          </button>
        </div>
      </div>
    </aside>
  );
};
