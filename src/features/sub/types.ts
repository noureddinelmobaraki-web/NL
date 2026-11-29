/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

export type SubLanguage = 'auto' | 'ar' | 'en' | 'fr';
export type SubEngineTier = 'fast' | 'accurate' | 'alt';
export type SubStudioTab = 'align' | 'editorial';
export type SubProviderPreference = 'auto' | 'groq' | 'workers_ai';
export type SubActiveProvider = 'groq' | 'workers_ai';
export type SubInputMode = 'align' | 'transcribe';
export type WordScript = 'ar' | 'en' | 'other';
export type KaraokeTagStyle = 'kf' | 'k';
export type KaraokePosition = 'bottom' | 'middle' | 'top';

export interface WhisperWord {
  word: string;
  start: number;
  end: number;
  probability: number;
}

export interface WhisperSegment {
  text: string;
  start: number;
  end: number;
}

export interface WhisperStatusResponse {
  ok: boolean;
  groqConfigured: boolean;
  workersAiAvailable: boolean;
  maxChunkMb: number;
}

export interface WhisperTranscribeResponse {
  provider: SubActiveProvider;
  model: string;
  tier?: SubEngineTier;
  text: string;
  words: WhisperWord[];
  segments?: WhisperSegment[];
  duration?: number;
}

export interface AlignedWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
  matched: boolean;
  line_idx: number;
  word_idx: number;
}

export interface AlignedLine {
  line_idx: number;
  text: string;
  start: number;
  end: number;
  words: AlignedWord[];
}

export interface AlignmentStats {
  totalLines: number;
  totalWords: number;
  matchedWords: number;
  interpolatedWords: number;
  matchRatePct: number;
  audioDuration: number;
  provider: SubActiveProvider;
}

export interface AlignedResult {
  lines: AlignedLine[];
  stats: AlignmentStats;
}

export interface KaraokeExportSettings {
  fontName: string;
  fontSize: number;
  primaryColor: string;
  highlightColor: string;
  outlineColor: string;
  position: KaraokePosition;
  tagStyle: KaraokeTagStyle;
  offsetMs: number;
}

export type ExportCategory = 'youtube' | 'karaoke' | 'standard';

export interface SubtitleExportFile {
  id: string;
  filename: string;
  label: string;
  description: string;
  category: ExportCategory;
  mimeType: string;
  content: string;
  extension: string;
}

export interface SubDraftCache {
  lyrics: string;
  mode: SubInputMode;
  language: SubLanguage;
  tier?: SubEngineTier;
  bypassCompression?: boolean;
  settings: KaraokeExportSettings;
  stem: string;
  lastResult: AlignedResult | null;
  updatedAt: string;
}

export interface SubHistoryEntry {
  id: string;
  stem: string;
  createdAt: string;
  mode: SubInputMode;
  language: SubLanguage;
  stats: AlignmentStats;
  previewText: string;
  result: AlignedResult;
}

export const DEFAULT_KARAOKE_SETTINGS: KaraokeExportSettings = {
  fontName: 'Cairo',
  fontSize: 64,
  primaryColor: '#ffffff',
  highlightColor: '#38bdf8',
  outlineColor: '#090d16',
  position: 'bottom',
  tagStyle: 'kf',
  offsetMs: 0,
};
