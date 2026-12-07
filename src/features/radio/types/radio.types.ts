/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

export type RadioCategoryId =
  | 'morocco'
  | 'arabic'
  | 'lofi'
  | 'anime'
  | 'jazz'
  | 'quran'
  | 'retro80s'
  | 'news'
  | 'world'
  | 'favorites';

export interface RadioStation {
  stationuuid: string;
  name: string;
  urlResolved: string;
  homepage?: string;
  favicon: string;
  country: string;
  countryCode: string;
  language: string;
  tags: string[];
  codec: string;
  bitrate: number;
  votes: number;
  clickcount: number;
  hls: boolean;
}

export type SleepTimerMinutes = 0 | 15 | 30 | 60;

export interface RadioPlayerState {
  currentStation: RadioStation | null;
  queue: RadioStation[];
  activeCategory: RadioCategoryId;
  isPlaying: boolean;
  isBuffering: boolean;
  error: string | null;
  volume: number;
  isMuted: boolean;
  sleepTimerMinutes: SleepTimerMinutes;
  sleepEndsAt: number | null;
}

export interface RadioCategoryMeta {
  id: RadioCategoryId;
  labelAr: string;
  labelEn: string;
}

export interface RadioLyricsMatch {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  plainLyrics?: string;
  syncedLyrics?: string;
}
