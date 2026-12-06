/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Catalog of the Hero Mushaf and 5 Classical Tafsir Books with gilded cover palettes
 * and spa5k/AlQuran.cloud API slugs.
 */

import type { TafsirBookId } from '../types/quran.types';

export const QURAN_CDN_PRIMARY = 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn';
export const QURAN_CDN_FALLBACK = 'https://raw.githubusercontent.com/noureddinelmobaraki-web/nl-audio-cdn/main';

export function getBookCoverUrls(fileName: string): { primary: string; fallback: string } {
  return {
    primary: `${QURAN_CDN_PRIMARY}/${fileName}`,
    fallback: `${QURAN_CDN_FALLBACK}/${fileName}`,
  };
}

export interface TafsirBookSpec {
  id: TafsirBookId;
  layoutId: string;
  titleAr: string;
  authorAr: string;
  shortLabelAr: string;
  spa5kSlug: string;
  alquranCloudSlug: string;
  coverImageFile: string;
  coverPrimary: string;
  coverSecondary: string;
  accentGold: string;
}

export const MUSHAF_HERO_LAYOUT_ID = 'nl-quran-book-mushaf';
export const MUSHAF_COVER_FILE = 'quran.webp';

export const MUSHAF_HERO_SPEC = {
  id: 'mushaf' as const,
  layoutId: MUSHAF_HERO_LAYOUT_ID,
  titleAr: 'المصحف الشريف',
  subtitleAr: 'مصحف المدينة المنورة — ٦٠٤ صفحات بالرسم العثماني',
  coverImageFile: MUSHAF_COVER_FILE,
  coverPrimary: '#0c3b29',
  coverSecondary: '#051f15',
  accentGold: '#ecd084',
};

export const TAFSIR_BOOKS_CATALOG: readonly TafsirBookSpec[] = [
  {
    id: 'ibn_kathir',
    layoutId: 'nl-quran-book-ibn-kathir',
    titleAr: 'تفسير ابن كثير',
    authorAr: 'الحافظ عماد الدين ابن كثير',
    shortLabelAr: 'ابن كثير',
    spa5kSlug: 'ar-tafsir-ibn-kathir',
    alquranCloudSlug: 'ar.muyassar',
    coverImageFile: 'bn_katir.webp',
    coverPrimary: '#4c1118',
    coverSecondary: '#27070c',
    accentGold: '#e5c16b',
  },
  {
    id: 'muyassar',
    layoutId: 'nl-quran-book-muyassar',
    titleAr: 'التفسير الميسر',
    authorAr: 'مجمع الملك فهد لطباعة المصحف',
    shortLabelAr: 'الميسر',
    spa5kSlug: 'ar-tafsir-muyassar',
    alquranCloudSlug: 'ar.muyassar',
    coverImageFile: 'almaysir.webp',
    coverPrimary: '#133a2c',
    coverSecondary: '#081d16',
    accentGold: '#e5c16b',
  },
  {
    id: 'sadi',
    layoutId: 'nl-quran-book-sadi',
    titleAr: 'تفسير السعدي',
    authorAr: 'الشيخ عبد الرحمن السعدي',
    shortLabelAr: 'السعدي',
    spa5kSlug: 'ar-tafseer-al-saddi',
    alquranCloudSlug: 'ar.muyassar',
    coverImageFile: 'asa3di.webp',
    coverPrimary: '#1b2c4a',
    coverSecondary: '#0c1629',
    accentGold: '#ebd083',
  },
  {
    id: 'jalalayn',
    layoutId: 'nl-quran-book-jalalayn',
    titleAr: 'تفسير الجلالين',
    authorAr: 'المحلي والسيوطي',
    shortLabelAr: 'الجلالين',
    spa5kSlug: 'ar-tafsir-al-jalalayn',
    alquranCloudSlug: 'ar.jalalayn',
    coverImageFile: 'jalalin.webp',
    coverPrimary: '#163b42',
    coverSecondary: '#0a1e23',
    accentGold: '#e2bd68',
  },
  {
    id: 'tabari',
    layoutId: 'nl-quran-book-tabari',
    titleAr: 'تفسير الطبري',
    authorAr: 'الإمام محمد بن جرير الطبري',
    shortLabelAr: 'الطبري',
    spa5kSlug: 'ar-tafsir-al-tabari',
    alquranCloudSlug: 'ar.muyassar',
    coverImageFile: 'tabari.webp',
    coverPrimary: '#3f2814',
    coverSecondary: '#1f1207',
    accentGold: '#f0cf7b',
  },
] as const;

export function getTafsirBookSpec(bookId: TafsirBookId): TafsirBookSpec {
  return TAFSIR_BOOKS_CATALOG.find((b) => b.id === bookId) ?? TAFSIR_BOOKS_CATALOG[0];
}
