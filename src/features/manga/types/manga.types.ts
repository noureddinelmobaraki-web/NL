/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

export interface MangaAnimeAdaptation {
  anilistId?: number;
  malId?: number;
  title: string;
  coverUrl?: string;
}

export interface MangaWork {
  id: string;
  mangadexId: string;
  source?: 'mangadex' | 'archive';
  archiveIdentifier?: string | null;
  anilistId?: number;
  malId?: number;
  title: string;
  altTitles: string[];
  arabicTitle?: string;
  coverUrl: string;
  bannerUrl?: string;
  description: string;
  author: string;
  status: 'ongoing' | 'completed' | 'hiatus' | 'cancelled' | string;
  year?: number;
  rating?: number;
  genres: string[];
  availableLanguages: string[];
  latestChapter?: string;
  originalLanguage?: string;
  animeAdaptation?: MangaAnimeAdaptation | null;
}

export interface MangaChapter {
  id: string;
  chapter: string;
  volume: string;
  title: string;
  language: string;
  pagesCount: number;
  scanlationGroup: string;
  publishAt: string;
}

export interface MangaReaderSettings {
  mode: 'webtoon' | 'rtl' | 'ltr';
  fitMode: 'width' | 'height' | 'original';
  brightness: number;
  zoom: number;
  preloadAhead: 2 | 3;
  showPageNumbers: boolean;
  dataSaver: boolean;
}

export interface MangaReadingProgress {
  mangaId: string;
  chapterId: string;
  chapterNumber: string;
  pageIndex: number;
  totalPages: number;
  updatedAt: number;
  title: string;
  coverUrl: string;
  language?: string;
}

export interface MangaPageBookmark {
  id: string;
  mangaId: string;
  chapterId: string;
  chapterNumber: string;
  pageIndex: number;
  title: string;
  coverUrl: string;
  createdAt: number;
}

export interface MangaShelf {
  id: string;
  titleAr: string;
  subtitleAr: string;
  items: MangaWork[];
}

export interface MangaSearchFilters {
  language?: 'all' | 'ar' | 'en' | 'fr';
  genre?: string;
  status?: string;
}

export interface MangaChapterPagesResult {
  chapterId: string;
  urls: string[];
  rawUrls: string[];
  dataSaverUrls: string[];
  isDataSaver: boolean;
}
