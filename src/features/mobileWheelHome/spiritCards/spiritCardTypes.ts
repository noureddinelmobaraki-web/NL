import type { ComponentType } from 'react';
import type { MobileWheelItem, MobileWheelSlice } from '../mobileWheelCatalog';

export type { MobileWheelItem, MobileWheelSlice };

export type SpiritSliceId =
  | 'watch'
  | 'listen'
  | 'read'
  | 'labs'
  | 'utilities'
  | 'ai'
  | 'worlds';

export const SPIRIT_SLICE_IDS: readonly SpiritSliceId[] = [
  'watch',
  'listen',
  'read',
  'labs',
  'utilities',
  'ai',
  'worlds',
] as const;

const SPIRIT_SLICE_ID_SET: ReadonlySet<string> = new Set(SPIRIT_SLICE_IDS);

export function isSpiritSliceId(value: string | null | undefined): value is SpiritSliceId {
  return typeof value === 'string' && SPIRIT_SLICE_ID_SET.has(value);
}

export interface SpiritCardArtworkProps {
  item: MobileWheelItem;
  hovered: boolean;
  accent: string;
}

export type SpiritCardRegistryMap = Record<string, ComponentType<SpiritCardArtworkProps>>;

export interface SpiritLaunchOrigin {
  clientX?: number;
  clientY?: number;
}

export interface SpiritConstellationSlot {
  x: number;
  y: number;
  rotate: number;
  staggerMs: number;
  floatDelayMs: number;
  floatDurationMs: number;
  column: 0 | 1;
  row: number;
  cardWidth: number;
  cardHeight: number;
}

export interface SpiritPaletteTokens {
  accent: string;
  secondary: string;
  auraRgba: string;
  ink: string;
  mask?: string;
}

/**
 * Slice-level fallback palettes calibrated to each world's identity.
 */
export const SPIRIT_SLICE_PALETTES: Readonly<Record<SpiritSliceId, SpiritPaletteTokens>> = {
  watch: {
    accent: '#D4A574',
    secondary: '#E11D48',
    auraRgba: 'rgba(212, 165, 116, 0.25)',
    ink: '#FFFBEB',
  },
  listen: {
    accent: '#38BDF8',
    secondary: '#F59E0B',
    auraRgba: 'rgba(56, 189, 248, 0.25)',
    ink: '#F0F9FF',
  },
  read: {
    accent: '#B9381C',
    secondary: '#F4F1EA',
    auraRgba: 'rgba(185, 56, 28, 0.25)',
    ink: '#FAF7F2',
  },
  labs: {
    accent: '#F97316',
    secondary: '#A855F7',
    auraRgba: 'rgba(249, 115, 22, 0.26)',
    ink: '#FFF7ED',
  },
  utilities: {
    accent: '#06B6D4',
    secondary: '#10B981',
    auraRgba: 'rgba(6, 182, 212, 0.25)',
    ink: '#ECFEFF',
  },
  ai: {
    accent: '#818CF8',
    secondary: '#38BDF8',
    auraRgba: 'rgba(129, 140, 248, 0.27)',
    ink: '#EEF2FF',
  },
  worlds: {
    accent: '#A855F7',
    secondary: '#06B6D4',
    auraRgba: 'rgba(168, 85, 247, 0.26)',
    ink: '#FAF5FF',
  },
};

/**
 * Calibrated 46-page accent, aura, and feathered organic mask tokens.
 * Keeps every destination visually unmistakable from initial paint.
 */
export const SPIRIT_ITEM_PALETTES: Readonly<Record<string, SpiritPaletteTokens>> = {
  // WORLD 01 — watch
  movies: {
    accent: '#F59E0B',
    secondary: '#E11D48',
    auraRgba: 'rgba(245, 158, 11, 0.24)',
    ink: '#FFFBEB',
    mask: 'radial-gradient(ellipse 84% 72% at 52% 50%, #000 44%, transparent 100%)',
  },
  anime: {
    accent: '#D4A574',
    secondary: '#F43F5E',
    auraRgba: 'rgba(212, 165, 116, 0.28)',
    ink: '#FAF4EC',
  },
  cartoon: {
    accent: '#38BDF8',
    secondary: '#FACC15',
    auraRgba: 'rgba(56, 189, 248, 0.26)',
    ink: '#F0F9FF',
    mask: 'radial-gradient(ellipse 80% 78% at 50% 50%, #000 48%, transparent 100%)',
  },
  sharat: {
    accent: '#FB923C',
    secondary: '#C084FC',
    auraRgba: 'rgba(251, 146, 60, 0.25)',
    ink: '#FFF7ED',
  },
  tv: {
    accent: '#EF4444',
    secondary: '#22D3EE',
    auraRgba: 'rgba(34, 211, 238, 0.22)',
    ink: '#F8FAFC',
  },
  noir: {
    accent: '#E2E8F0',
    secondary: '#94A3B8',
    auraRgba: 'rgba(226, 232, 240, 0.18)',
    ink: '#FFFFFF',
  },
  commercials: {
    accent: '#F59E0B',
    secondary: '#14B8A6',
    auraRgba: 'rgba(245, 158, 11, 0.24)',
    ink: '#FEFCE8',
  },

  // WORLD 02 — listen
  music: {
    accent: '#10B981',
    secondary: '#38BDF8',
    auraRgba: 'rgba(16, 185, 129, 0.24)',
    ink: '#ECFDF5',
  },
  'music-battle': {
    accent: '#38BDF8',
    secondary: '#F43F5E',
    auraRgba: 'rgba(32, 98, 122, 0.34)',
    ink: '#F0F9FF',
  },
  radio: {
    accent: '#F59E0B',
    secondary: '#34D399',
    auraRgba: 'rgba(245, 158, 11, 0.24)',
    ink: '#FFFBEB',
  },
  'og-albums': {
    accent: '#E879F9',
    secondary: '#FBBF24',
    auraRgba: 'rgba(232, 121, 249, 0.22)',
    ink: '#FDF4FF',
  },
  audiobooks: {
    accent: '#F59E0B',
    secondary: '#A78BFA',
    auraRgba: 'rgba(245, 158, 11, 0.22)',
    ink: '#FEF3C7',
  },
  quran: {
    accent: '#D4AF37',
    secondary: '#10B981',
    auraRgba: 'rgba(16, 185, 129, 0.24)',
    ink: '#FEFCE8',
  },
  'ai-music': {
    accent: '#818CF8',
    secondary: '#2DD4BF',
    auraRgba: 'rgba(129, 140, 248, 0.26)',
    ink: '#EEF2FF',
  },

  // WORLD 03 — read
  books: {
    accent: '#D97706',
    secondary: '#DC2626',
    auraRgba: 'rgba(217, 119, 6, 0.22)',
    ink: '#FFFBEB',
  },
  poetry: {
    accent: '#C084FC',
    secondary: '#FDE68A',
    auraRgba: 'rgba(192, 132, 252, 0.24)',
    ink: '#FAF5FF',
  },
  manga: {
    accent: '#F8FAFC',
    secondary: '#F43F5E',
    auraRgba: 'rgba(244, 63, 94, 0.22)',
    ink: '#FFFFFF',
  },
  magazines: {
    accent: '#B9381C',
    secondary: '#F4F1EA',
    auraRgba: 'rgba(185, 56, 28, 0.26)',
    ink: '#FAF7F2',
  },
  'photos-museums': {
    accent: '#C93A1B',
    secondary: '#EAB308',
    auraRgba: 'rgba(201, 58, 27, 0.25)',
    ink: '#FEFCE8',
  },

  // WORLD 04 — labs
  'photo-lab': {
    accent: '#38BDF8',
    secondary: '#F472B6',
    auraRgba: 'rgba(56, 189, 248, 0.26)',
    ink: '#F0F9FF',
  },
  'video-lab': {
    accent: '#F97316',
    secondary: '#FDBA74',
    auraRgba: 'rgba(249, 115, 22, 0.28)',
    ink: '#FFF7ED',
  },
  'audio-lab': {
    accent: '#84CC16',
    secondary: '#BEF264',
    auraRgba: 'rgba(132, 204, 22, 0.26)',
    ink: '#F7FEE7',
  },
  'design-lab': {
    accent: '#A855F7',
    secondary: '#E879F9',
    auraRgba: 'rgba(168, 85, 247, 0.26)',
    ink: '#FAF5FF',
  },
  'motion-lab': {
    accent: '#EC4899',
    secondary: '#F472B6',
    auraRgba: 'rgba(236, 72, 153, 0.26)',
    ink: '#FDF2F8',
  },
  'vector-lab': {
    accent: '#F59E0B',
    secondary: '#FDE047',
    auraRgba: 'rgba(245, 158, 11, 0.26)',
    ink: '#FFFBEB',
  },
  '3d-lab': {
    accent: '#6366F1',
    secondary: '#38BDF8',
    auraRgba: 'rgba(99, 102, 241, 0.28)',
    ink: '#EEF2FF',
  },

  // WORLD 05 — utilities
  'pdf-lab': {
    accent: '#EF4444',
    secondary: '#FCA5A5',
    auraRgba: 'rgba(239, 68, 68, 0.25)',
    ink: '#FEF2F2',
  },
  'deck-lab': {
    accent: '#F43F5E',
    secondary: '#FB7185',
    auraRgba: 'rgba(244, 63, 94, 0.25)',
    ink: '#FFF1F2',
  },
  'sheet-lab': {
    accent: '#10B981',
    secondary: '#6EE7B7',
    auraRgba: 'rgba(16, 185, 129, 0.25)',
    ink: '#ECFDF5',
  },
  'word-lab': {
    accent: '#3B82F6',
    secondary: '#93C5FD',
    auraRgba: 'rgba(59, 130, 246, 0.25)',
    ink: '#EFF6FF',
  },
  'cad-lab': {
    accent: '#06B6D4',
    secondary: '#67E8F9',
    auraRgba: 'rgba(6, 182, 212, 0.26)',
    ink: '#ECFEFF',
  },
  'bg-re': {
    accent: '#2DD4BF',
    secondary: '#F472B6',
    auraRgba: 'rgba(45, 212, 191, 0.25)',
    ink: '#F0FDFA',
  },
  converter: {
    accent: '#B53508',
    secondary: '#E6E2D8',
    auraRgba: 'rgba(181, 53, 8, 0.28)',
    ink: '#FAF8F4',
  },
  sub: {
    accent: '#FBBF24',
    secondary: '#38BDF8',
    auraRgba: 'rgba(251, 191, 36, 0.24)',
    ink: '#FEFCE8',
  },

  // WORLD 06 — ai
  'ai-images': {
    accent: '#4338CA',
    secondary: '#38BDF8',
    auraRgba: 'rgba(99, 102, 241, 0.28)',
    ink: '#F8FAFC',
  },
  'ai-video': {
    accent: '#A855F7',
    secondary: '#22D3EE',
    auraRgba: 'rgba(168, 85, 247, 0.26)',
    ink: '#FAF5FF',
  },
  'ai-style-lab': {
    accent: '#F472B6',
    secondary: '#38BDF8',
    auraRgba: 'rgba(244, 114, 182, 0.26)',
    ink: '#FFF1F2',
  },
  'voice-cloning': {
    accent: '#06B6D4',
    secondary: '#818CF8',
    auraRgba: 'rgba(6, 182, 212, 0.26)',
    ink: '#ECFEFF',
  },
  'vocal-remover': {
    accent: '#008080',
    secondary: '#1084D0',
    auraRgba: 'rgba(0, 128, 128, 0.30)',
    ink: '#ECFEFF',
  },
  'txt-to-audio': {
    accent: '#34D399',
    secondary: '#FBBF24',
    auraRgba: 'rgba(52, 211, 153, 0.24)',
    ink: '#ECFDF5',
  },
  chat: {
    accent: '#FAF9F5',
    secondary: '#F97316',
    auraRgba: 'rgba(249, 115, 22, 0.22)',
    ink: '#FFFFFF',
  },
  call: {
    accent: '#22C55E',
    secondary: '#38BDF8',
    auraRgba: 'rgba(34, 197, 94, 0.26)',
    ink: '#F0FDF4',
  },

  // WORLD 07 — worlds
  games: {
    accent: '#A855F7',
    secondary: '#22D3EE',
    auraRgba: 'rgba(168, 85, 247, 0.28)',
    ink: '#FAF5FF',
  },
  room: {
    accent: '#FB7185',
    secondary: '#FBBF24',
    auraRgba: 'rgba(251, 113, 133, 0.25)',
    ink: '#FFF1F2',
  },
  earth: {
    accent: '#0EA5E9',
    secondary: '#2DD4BF',
    auraRgba: 'rgba(14, 165, 233, 0.28)',
    ink: '#F0F9FF',
  },
  xp: {
    accent: '#2563EB',
    secondary: '#22C55E',
    auraRgba: 'rgba(37, 99, 235, 0.28)',
    ink: '#F0F9FF',
  },
  retro: {
    accent: '#4ADE80',
    secondary: '#F43F5E',
    auraRgba: 'rgba(74, 222, 128, 0.24)',
    ink: '#F0FDF4',
  },
};

export function resolveSpiritPalette(itemId: string, sliceId?: string): SpiritPaletteTokens {
  const itemPalette = SPIRIT_ITEM_PALETTES[itemId];
  if (itemPalette) return itemPalette;
  if (isSpiritSliceId(sliceId)) {
    return SPIRIT_SLICE_PALETTES[sliceId];
  }
  return SPIRIT_SLICE_PALETTES.watch;
}
