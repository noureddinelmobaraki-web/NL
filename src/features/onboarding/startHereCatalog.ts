/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import type { CinemaTab, PageId } from '../../context/navigationController';
import {
  getNodeForPage,
  type ResolveNodeOptions,
} from '../../core/routeCapabilityGraph';

export interface StartHerePath {
  readonly id: string;
  readonly page: PageId;
  readonly cinemaTab?: CinemaTab;
  readonly liquidGlassMode?: 'orbs' | 'video' | 'sun' | 'books' | 'audiobooks';
  readonly route: string;
  readonly orbId?: string;
  readonly titleAr: string;
  readonly titleEn: string;
  readonly descAr: string;
  readonly descEn: string;
}

function mapToGraphLiquidMode(
  mode: StartHerePath['liquidGlassMode'],
): ResolveNodeOptions['liquidGlassMode'] {
  if (mode === 'books' || mode === 'audiobooks') return mode;
  if (mode === 'sun') return 'albums';
  if (mode === 'video') return 'videos';
  return undefined;
}

export const START_HERE_PATHS: readonly StartHerePath[] = [
  {
    id: 'start_ai_images',
    page: 'aiImages',
    route: '/ai-images',
    orbId: 'ai-images',
    titleAr: 'إنشاء صورة بالذكاء الاصطناعي',
    titleEn: 'Generate an AI Image',
    descAr: 'ولّد صوراً احترافية وحوّلها مباشرة للتعديل',
    descEn: 'Create studio artwork and send to editors',
  },
  {
    id: 'start_bg_re',
    page: 'bgRe',
    route: '/bg-re',
    orbId: 'bg-re',
    titleAr: 'قص خلفية صورة فوراً',
    titleEn: 'Remove Image Background',
    descAr: 'عزل ذكي مجاني داخل المتصفح بدقة عالية',
    descEn: 'Instant in-browser cutout with zero upload wait',
  },
  {
    id: 'start_cinema',
    page: 'cinema',
    cinemaTab: 'movies',
    route: '/movies',
    orbId: 'movies',
    titleAr: 'مشاهدة فيلم أو مسلسل',
    titleEn: 'Watch Movies & Series',
    descAr: 'استكشف السينما والمسلسلات والأنمي بواجهة سريعة',
    descEn: 'Browse cinema, series, and anime catalogs',
  },
  {
    id: 'start_converter',
    page: 'converter',
    route: '/converter',
    orbId: 'converter',
    titleAr: 'تحويل ملفات أو ضغطها',
    titleEn: 'Convert & Compress Files',
    descAr: 'تحويل الصور والصوت والفيديو والـ PDF محلياً',
    descEn: 'Convert images, audio, video, and PDF locally',
  },
  {
    id: 'start_music',
    page: 'music',
    route: '/music',
    orbId: 'music',
    titleAr: 'الاستماع للموسيقى والراديو',
    titleEn: 'Listen to Music & Radio',
    descAr: 'شغّل مكتبة NL الصوتية أو الإذاعات المباشرة',
    descEn: 'Stream NL music library and live radio',
  },
];

export function getVisibleStartHerePaths(
  hiddenOrbs?: readonly string[],
): readonly StartHerePath[] {
  const hidden = new Set(hiddenOrbs ?? []);
  return START_HERE_PATHS.filter((item) => {
    if (item.page === 'admin') return false;
    if (item.orbId && hidden.has(item.orbId)) return false;
    const node = getNodeForPage(item.page, {
      cinemaTab: item.cinemaTab,
      liquidGlassMode: mapToGraphLiquidMode(item.liquidGlassMode),
    });
    if (node?.orbId && hidden.has(node.orbId)) return false;
    return true;
  });
}
