/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Type definitions for the Arabic Poetry & Poets Sanctuary (Public HF Corpus + Qafiyah v1 + Arabic Wikipedia).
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
  slug?: string;
  count?: number;
  poetsCount?: number;
}

export interface PoemVerseAnnotation {
  verseIndex: number;
  text: string;
}

export interface PoetItem {
  id: string;
  slug?: string;
  name: string;
  eraId?: string;
  eraName?: string;
  eraSlug?: string;
  poemsCount?: number;
  versesCount?: number;
  bio?: string;
  nickname?: string;
  datesHijri?: string;
  datesGregorian?: string;
  country?: string;
  gender?: 'm' | 'f' | string;
  wikiSlug?: string;
  wikidataQid?: string | null;
  portraitKey?: string | null;
}

export interface PoemItem {
  id: string;
  title: string;
  poetId?: string;
  poetName: string;
  eraId?: string;
  eraName?: string;
  eraSlug?: string;
  meterId?: string;
  meterName?: string;
  subMeter?: string;
  rhymeId?: string;
  rhymeName?: string;
  theme?: string;
  excerpt?: string;
  firstHemistich?: string;
  versesCount?: number;
  hasSharh?: boolean;
  hasIrab?: boolean;
  displayLayout?: PoemDisplayLayout;
}

export type PoemProviderName =
  | 'r2'
  | 'aldiwan'
  | 'qafiyah'
  | 'ashaar'
  | 'wikisource'
  | 'hf-public'
  | 'admin';

export type PoemCacheTier = 'r2' | 'edge' | 'hf' | 'live';

export interface PoemResolutionMeta {
  provider: PoemProviderName;
  enrichedFields: string[];
  cacheTier: PoemCacheTier;
}

export interface PoemFull extends PoemItem {
  body: string;
  verses?: [string, string][];
  displayLayout: PoemDisplayLayout;
  poetBio?: string;
  sharh?: PoemVerseAnnotation[];
  vocab?: PoemVerseAnnotation[];
  irab?: PoemVerseAnnotation[];
  qualityScore?: number;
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
  | 'medallion'
  | 'hf-public';

export interface PublicPortraitManifestEntry {
  p: string;
  kind: 'portrait' | 'illustration' | 'manuscript-cc0' | string;
  license?: string;
  attribution?: string;
}

export interface PublicPortraitsManifest {
  v: number;
  baseUrl: string;
  aliases: Record<string, string>;
  items: Record<string, PublicPortraitManifestEntry>;
}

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

export interface PoetrySearchSuggestion {
  kind: 'poet' | 'poem' | 'opening';
  id: string;
  title: string;
  subtitle?: string;
  eraName?: string;
  poetId?: string;
  poetName?: string;
  portraitKey?: string;
  score: number;
}

export interface NameInVerseHit {
  poemId: string;
  sadr: string;
  ajuz: string;
  poetName: string;
  eraName?: string;
  title?: string;
  verseIndex: number;
}
