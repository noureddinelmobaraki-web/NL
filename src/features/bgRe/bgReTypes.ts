/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * BG RE — Core Studio Types, Layer Configurations, Presets & State Contracts.
 */

export type BgReLang = 'ar' | 'en' | 'fr' | 'pt-BR';
export type BgReStudioTheme = 'noir' | 'alabaster';
export type BgReMode = 'single' | 'bulk';
export type BgEngineId = 'smart_local' | 'studio_local' | 'cloud_ultra' | 'bria_rmbg_2' | 'birefnet_dynamic';

export type StudioInspectorTab =
  | 'background'
  | 'text'
  | 'effects'
  | 'brush'
  | 'adjust'
  | 'export';

export type AspectPresetId = 'original' | '1:1' | '16:9' | '9:16' | 'id_photo';

export type StudioFontFamily =
  | 'Cairo'
  | 'Readex Pro'
  | 'Tajawal'
  | 'Inter'
  | 'Playfair Display';

export type BackgroundKind = 'transparent' | 'solid' | 'gradient' | 'image' | 'bokeh';

export interface BackgroundConfig {
  kind: BackgroundKind;
  solidColor: string;
  gradientId: string;
  customBgUrl: string | null;
  bokehBlur: number; // 1..40 px
}

export interface TextLayerItem {
  id: string;
  text: string;
  placement: 'behind' | 'front';
  fontFamily: StudioFontFamily;
  fontSize: number; // 18..220
  fontWeight: number; // 400 | 600 | 700 | 800
  color: string;
  strokeColor: string;
  strokeWidth: number; // 0..20
  shadowColor: string;
  shadowBlur: number; // 0..40
  shadowOffsetX: number;
  shadowOffsetY: number;
  rotation: number; // -180..180 deg
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  opacity: number; // 0.1..1
}

export interface CutoutEffectsConfig {
  stickerWidth: number; // 0..32 px
  stickerColor: string;
  shadowEnabled: boolean;
  shadowOffsetX: number; // -60..60
  shadowOffsetY: number; // -60..60
  shadowBlur: number; // 0..80
  shadowOpacity: number; // 0..1
  shadowColor: string;
}

export interface ColorAdjustConfig {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  warmth: number; // -100..100
}

export interface DualColorAdjustments {
  subject: ColorAdjustConfig;
  background: ColorAdjustConfig;
}

export interface MagicBrushState {
  active: boolean;
  mode: 'erase' | 'restore';
  size: number; // 4..160 px
}

export type ExportFormatMime = 'image/png' | 'image/webp' | 'image/jpeg';

export interface ExportConfig {
  format: ExportFormatMime;
  quality: number; // 0.1..1.0
}

export interface BgRemovalProgress {
  engine: BgEngineId;
  phase: 'loading_model' | 'downloading' | 'processing' | 'fallback';
  percent: number;
  loadedMB?: number;
  totalMB?: number;
  fallbackFrom?: BgEngineId;
}

export interface BgRemovalResult {
  cutoutBlob: Blob;
  maskImageData: ImageData;
  width: number;
  height: number;
  usedEngine: BgEngineId;
  didFallback: boolean;
  fallbackFrom?: BgEngineId;
}

export interface BulkQueueItem {
  id: string;
  file: File;
  name: string;
  originalUrl: string;
  status: 'queued' | 'processing' | 'done' | 'error';
  progress: number;
  cutoutBlob?: Blob;
  maskImageData?: ImageData;
  previewUrl?: string;
  composedBlob?: Blob;
  width?: number;
  height?: number;
  usedEngine?: BgEngineId;
  didFallback?: boolean;
  errorMsg?: string;
}

export interface SolidColorPreset {
  id: string;
  hex: string;
  labelKey: 'white' | 'studioGray' | 'noirBlack' | 'royalBlue' | 'emerald' | 'crimson';
}

export interface MeshGradientPreset {
  id: string;
  nameKey: 'aurora' | 'sunset' | 'cyberNoir' | 'champagne' | 'emeraldMist' | 'velvetRose';
  stops: [string, string, string];
  angleDeg: number;
}

export const SOLID_COLOR_PRESETS: SolidColorPreset[] = [
  { id: 'white', hex: '#FFFFFF', labelKey: 'white' },
  { id: 'studio-gray', hex: '#E5E7EB', labelKey: 'studioGray' },
  { id: 'noir-black', hex: '#000000', labelKey: 'noirBlack' },
  { id: 'royal-blue', hex: '#1E3A8A', labelKey: 'royalBlue' },
  { id: 'emerald', hex: '#065F46', labelKey: 'emerald' },
  { id: 'crimson', hex: '#991B1B', labelKey: 'crimson' },
];

export const MESH_GRADIENT_PRESETS: MeshGradientPreset[] = [
  {
    id: 'aurora',
    nameKey: 'aurora',
    stops: ['#0F172A', '#1E3A8A', '#0D9488'],
    angleDeg: 135,
  },
  {
    id: 'sunset',
    nameKey: 'sunset',
    stops: ['#7C2D12', '#EA580C', '#FACC15'],
    angleDeg: 125,
  },
  {
    id: 'cyber-noir',
    nameKey: 'cyberNoir',
    stops: ['#090D16', '#311042', '#0284C7'],
    angleDeg: 145,
  },
  {
    id: 'champagne',
    nameKey: 'champagne',
    stops: ['#FFFBEB', '#FDE68A', '#F59E0B'],
    angleDeg: 120,
  },
  {
    id: 'emerald-mist',
    nameKey: 'emeraldMist',
    stops: ['#022C22', '#059669', '#A7F3D0'],
    angleDeg: 140,
  },
  {
    id: 'velvet-rose',
    nameKey: 'velvetRose',
    stops: ['#4C0519', '#BE123C', '#FDA4AF'],
    angleDeg: 130,
  },
];

export const STUDIO_FONTS: StudioFontFamily[] = [
  'Cairo',
  'Readex Pro',
  'Tajawal',
  'Inter',
  'Playfair Display',
];

export const DEFAULT_COLOR_ADJUST: ColorAdjustConfig = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
};

export const DEFAULT_DUAL_ADJUSTMENTS: DualColorAdjustments = {
  subject: { ...DEFAULT_COLOR_ADJUST },
  background: { ...DEFAULT_COLOR_ADJUST },
};

export const DEFAULT_BACKGROUND_CONFIG: BackgroundConfig = {
  kind: 'transparent',
  solidColor: '#FFFFFF',
  gradientId: 'aurora',
  customBgUrl: null,
  bokehBlur: 14,
};

export const DEFAULT_CUTOUT_EFFECTS: CutoutEffectsConfig = {
  stickerWidth: 0,
  stickerColor: '#FFFFFF',
  shadowEnabled: false,
  shadowOffsetX: 0,
  shadowOffsetY: 14,
  shadowBlur: 24,
  shadowOpacity: 0.45,
  shadowColor: '#000000',
};

export const DEFAULT_EXPORT_CONFIG: ExportConfig = {
  format: 'image/png',
  quality: 0.92,
};
