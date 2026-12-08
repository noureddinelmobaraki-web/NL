/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Type definitions for the Arabic Poetry & Poets Sanctuary (AlDiwan + Arabic Wikipedia).
 */

export type PoemDisplayLayout = 'hemistichs' | 'lines' | 'stanzas';

export interface PoetryQuote {
  id?: string;
  text: string;
  poetName: string;
  poetId?: string;
  poemId?: string;
  poemTitle?: string;
}

export interface TaxonomyItem {
  id: string;
  name: string;
  count?: number;
}

export interface PoetItem {
  id: string;
  name: string;
  eraId?: string;
  eraName?: string;
  poemsCount?: number;
  bio?: string;
  country?: string;
  wikiSlug?: string;
}

export interface PoemItem {
  id: string;
  title: string;
  poetId?: string;
  poetName: string;
  eraId?: string;
  eraName?: string;
  meterId?: string;
  meterName?: string;
  rhymeId?: string;
  rhymeName?: string;
  excerpt?: string;
  versesCount?: number;
  displayLayout?: PoemDisplayLayout;
}

export type PoemProviderName =
  | 'r2'
  | 'aldiwan'
  | 'qafiyah'
  | 'ashaar'
  | 'wikisource'
  | 'admin';

export type PoemCacheTier = 'r2' | 'edge' | 'hf' | 'live';

export interface PoemResolutionMeta {
  provider: PoemProviderName;
  enrichedFields: string[];
  cacheTier: PoemCacheTier;
}

export interface PoemFull extends PoemItem {
  body: string;
  displayLayout: PoemDisplayLayout;
  poetBio?: string;
  cachedAudioPresets?: string[];
  archiveSource?: string;
  _nl_meta?: PoemResolutionMeta;
}

export type PoetPortraitSource =
  | 'admin'
  | 'wiki'
  | 'wikidata'
  | 'commons'
  | 'ai'
  | 'museum'
  | 'medallion';

export interface WikiPoetInfo {
  thumbnail: string | null;
  aiPortraitUrl?: string | null;
  aiPortraitCached?: boolean;
  portraitSource?: PoetPortraitSource;
  isPortrait?: boolean;
  extract: string | null;
  pageUrl: string | null;
  enName?: string | null;
  gender?: 'm' | 'f' | null;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  perPage: number;
  total: number;
  lastPage: number;
  hasMore: boolean;
}

export interface PoetrySearchResult {
  poets: PoetItem[];
  poems: PoemItem[];
  hasMore: boolean;
}
