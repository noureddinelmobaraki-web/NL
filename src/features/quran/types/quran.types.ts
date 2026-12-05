/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * TypeScript domain interfaces for the dedicated Quran Mushaf & Classical Tafsir experience.
 */

export type TafsirBookId =
  | 'ibn_kathir'
  | 'muyassar'
  | 'sadi'
  | 'jalalayn'
  | 'tabari';

export type RevelationType = 'Meccan' | 'Medinan';

export interface SurahMeta {
  number: number;
  arabicName: string;
  englishName: string;
  revelationType: RevelationType;
  ayahCount: number;
  startPage: number;
  juzNumber: number;
}

export interface JuzMeta {
  number: number;
  arabicLabel: string;
  startPage: number;
  endPage: number;
}

export interface HizbMeta {
  number: number;
  juzNumber: number;
  arabicLabel: string;
  startPage: number;
  endPage: number;
}

export interface TajweedSegment {
  text: string;
  rule: 'normal' | 'hamza' | 'silent' | 'lam_shamsiyyah' | 'madd_2' | 'madd_4_5' | 'madd_6' | 'qalqalah' | 'ikhfa' | 'idgham' | 'iqlab' | 'ghunnah';
}

export interface QuranAyahItem {
  globalNumber: number;
  surahNumber: number;
  surahArabicName: string;
  surahEnglishName: string;
  surahRevelationType: RevelationType;
  ayahInSurah: number;
  textUthmani: string;
  textTajweedRaw?: string;
  tajweedSegments?: TajweedSegment[];
  translationText?: string;
  juz: number;
  hizbQuarter: number;
  page: number;
  sajdah: boolean;
  isSurahStart: boolean;
}

export interface MushafPageSurahHeader {
  surahNumber: number;
  arabicName: string;
  englishName: string;
  revelationType: RevelationType;
  ayahCount: number;
  showBasmala: boolean;
}

export interface MushafPageData {
  pageNumber: number;
  juzNumber: number;
  hizbQuarter: number;
  surahHeaders: MushafPageSurahHeader[];
  ayahs: QuranAyahItem[];
  translationEdition?: string;
}

export interface ReciterOption {
  id: string;
  nameAr: string;
  nameEn: string;
  style?: string;
  language: string;
  bitrate: number;
  everyAyahFolder?: string;
}

export interface QuranLanguageEdition {
  editionKey: string;
  languageCode: string;
  languageName: string;
  authorName: string;
  direction: 'rtl' | 'ltr';
}

export interface TafsirAyahResult {
  bookId: TafsirBookId;
  bookTitleAr: string;
  authorAr: string;
  surahNumber: number;
  ayahNumber: number;
  text: string;
  source: 'spa5k' | 'alquran-cloud';
}

export interface QuranSearchHit {
  surahNumber: number;
  ayahNumber: number;
  globalNumber?: number;
  surahArabicName: string;
  page: number;
  text: string;
  matchType: 'surah' | 'reference' | 'page' | 'ayah';
}

export interface SurahTafsirVerseItem {
  ayah: QuranAyahItem;
  tafsirText: string;
}

export type QuranRepeatMode =
  | 'none'
  | 'continuous_surah'
  | 'continuous_page_turn'
  | 'repeat_ayah_1'
  | 'repeat_ayah_3'
  | 'repeat_ayah_5'
  | 'repeat_ayah_inf'
  | 'repeat_range';

export interface QuranBookmark {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  surahArabicName: string;
  page: number;
  snippet: string;
  createdAt: number;
}

export interface KhatmahState {
  pinnedPage: number;
  pinnedSurah: number;
  pinnedAyah: number;
  pinnedAt: number;
  lastVisitedPage: number;
  visitedPages: number[];
  bookmarks: QuranBookmark[];
}

export type QuranActiveBookView = 'shelf' | 'mushaf' | 'tafsir_book';

