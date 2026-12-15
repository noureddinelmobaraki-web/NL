/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Extensible Coded Visual Skin Preview Registry for the NL World Switcher Wheel
 * and Sub-World Branch Cards. Mirrors each redesigned page's visual language using
 * zero external images (inline SVG <pattern> + layered CSS artwork).
 */

export type WorldSkinPreviewId =
  | 'prism-crystal'      // /ai-images/ (Crystal Light Prism Glass)
  | 'neobrutal-tactical' // /chat/ (Tactical Editorial Neo-Brutalism)
  | 'neobrutal-gallery'  // /art/ (Gallery Zine / Museum Poster Neo-Brutalism)
  | 'minimal-retro'      // /magazines/ (Minimal-Retro Hybrid)
  | 'cassette-retro'     // /converter/ (Cassette Futurism Retro Hardware)
  | 'y2k-chrome'         // /music-battle/ (Y2K Chrome Signal Mesh)
  | 'bossa-nova'         // /anime/ (Bossa Nova Lounge Copacabana Editorial)
  | 'editorial-default'; // Clean tactile default for pages not yet redesigned

export interface WorldSkinPreviewMeta {
  id: WorldSkinPreviewId;
  /** SVG pattern ID used inside <svg className="mwh-wheel-svg"> */
  svgPatternId: string;
  /** Matching dry-brush / speck fill color so painterly edges blend seamlessly */
  dryInkFill: string;
  /** WCAG AA high-contrast accent color for the active wedge count badge */
  accentInk: string;
}

export const WORLD_SKIN_META: Record<WorldSkinPreviewId, WorldSkinPreviewMeta> = {
  'prism-crystal': {
    id: 'prism-crystal',
    svgPatternId: 'mwh-skin-pat-prism-crystal',
    dryInkFill: '#eef2ff',
    accentInk: '#4338ca',
  },
  'neobrutal-tactical': {
    id: 'neobrutal-tactical',
    svgPatternId: 'mwh-skin-pat-neobrutal-tactical',
    dryInkFill: '#faf9f5',
    accentInk: '#111111',
  },
  'neobrutal-gallery': {
    id: 'neobrutal-gallery',
    svgPatternId: 'mwh-skin-pat-neobrutal-gallery',
    dryInkFill: '#f5f1e6',
    accentInk: '#c93a1b',
  },
  'minimal-retro': {
    id: 'minimal-retro',
    svgPatternId: 'mwh-skin-pat-minimal-retro',
    dryInkFill: '#f4f1ea',
    accentInk: '#b9381c',
  },
  'cassette-retro': {
    id: 'cassette-retro',
    svgPatternId: 'mwh-skin-pat-cassette-retro',
    dryInkFill: '#e6e2d8',
    accentInk: '#b53508',
  },
  'y2k-chrome': {
    id: 'y2k-chrome',
    svgPatternId: 'mwh-skin-pat-y2k-chrome',
    dryInkFill: '#d6dfe9',
    accentInk: '#20627a',
  },
  'bossa-nova': {
    id: 'bossa-nova',
    svgPatternId: 'mwh-skin-pat-bossa-nova',
    dryInkFill: '#1B2838',
    accentInk: '#D4A574',
  },
  'editorial-default': {
    id: 'editorial-default',
    svgPatternId: 'mwh-skin-pat-editorial-default',
    dryInkFill: '#f6f4ef',
    accentInk: '#c41c17',
  },
};

/** Page-level skin map (add future redesigned pages here in 1 line) */
export const ITEM_SKIN_MAP: Readonly<Record<string, WorldSkinPreviewId>> = {
  'ai-images': 'prism-crystal',
  chat: 'neobrutal-tactical',
  'photos-museums': 'neobrutal-gallery',
  magazines: 'minimal-retro',
  converter: 'cassette-retro',
  'music-battle': 'y2k-chrome',
  anime: 'bossa-nova',
};

/** Slice-level representative skin map for the outer radial wheel wedges & world headers */
export const SLICE_SKIN_MAP: Readonly<Record<string, WorldSkinPreviewId>> = {
  watch: 'bossa-nova',
  listen: 'y2k-chrome',
  read: 'minimal-retro',
  labs: 'neobrutal-gallery',
  utilities: 'cassette-retro',
  ai: 'prism-crystal',
  worlds: 'neobrutal-tactical',
};

export function resolveItemSkin(itemId: string): WorldSkinPreviewId {
  return ITEM_SKIN_MAP[itemId] ?? 'editorial-default';
}

export function resolveSliceSkin(sliceId: string): WorldSkinPreviewId {
  return SLICE_SKIN_MAP[sliceId] ?? 'editorial-default';
}
