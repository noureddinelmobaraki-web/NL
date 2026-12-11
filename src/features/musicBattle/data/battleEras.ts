import type { BattleYearFilter } from '../types/battleTypes';

export type BattleEraPresetId = 'all' | 'classic' | '1990s' | '2000s' | '2010s' | '2020s';

export interface BattleEraPreset {
  id: BattleEraPresetId;
  shortLabel: string;
  labelEn: string;
  labelAr: string;
  generationTag: string;
  yearFilter: BattleYearFilter | null;
  searchHint: string;
}

export const BATTLE_ERA_PRESETS: readonly BattleEraPreset[] = [
  {
    id: 'all',
    shortLabel: 'All Eras',
    labelEn: 'All Generations',
    labelAr: 'كل الأجيال',
    generationTag: 'All-Time',
    yearFilter: null,
    searchHint: '',
  },
  {
    id: 'classic',
    shortLabel: 'Classic',
    labelEn: 'Pre-90s Pioneers',
    labelAr: 'الرواد (قبل 1990)',
    generationTag: 'Classic Pioneers',
    yearFilter: { from: 1950, to: 1989 },
    searchHint: 'classic 80s',
  },
  {
    id: '1990s',
    shortLabel: '90s',
    labelEn: '90s Legends',
    labelAr: 'جيل التسعينات',
    generationTag: '90s Legends',
    yearFilter: { from: 1990, to: 1999 },
    searchHint: '90s',
  },
  {
    id: '2000s',
    shortLabel: '2000s',
    labelEn: '2000s Golden Era',
    labelAr: 'جيل الألفينات',
    generationTag: '2000s Golden Era',
    yearFilter: { from: 2000, to: 2009 },
    searchHint: '2000s',
  },
  {
    id: '2010s',
    shortLabel: '2010s',
    labelEn: '2010s Wave',
    labelAr: 'جيل 2010',
    generationTag: '2010s Wave',
    yearFilter: { from: 2010, to: 2019 },
    searchHint: '2010s',
  },
  {
    id: '2020s',
    shortLabel: '2020s',
    labelEn: '2020s New Gen',
    labelAr: 'الجيل الجديد 2020s',
    generationTag: '2020s New Gen',
    yearFilter: { from: 2020, to: 2026 },
    searchHint: '2020s',
  },
];

export function getBattleEraPresetById(id?: string | null): BattleEraPreset {
  return BATTLE_ERA_PRESETS.find((e) => e.id === id) ?? BATTLE_ERA_PRESETS[0];
}

export function classifyYearToEra(year?: number | null): BattleEraPreset | null {
  if (typeof year !== 'number' || !Number.isFinite(year) || year < 1900) return null;
  if (year <= 1989) return BATTLE_ERA_PRESETS[1];
  if (year <= 1999) return BATTLE_ERA_PRESETS[2];
  if (year <= 2009) return BATTLE_ERA_PRESETS[3];
  if (year <= 2019) return BATTLE_ERA_PRESETS[4];
  return BATTLE_ERA_PRESETS[5];
}
