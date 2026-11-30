/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Declarative multi-page graphic design & presentation schema for NL Design Studio.
 */

export type DesignPresetKind =
  | 'presentation'
  | 'cv'
  | 'poster'
  | 'instagram'
  | 'story'
  | 'youtube'
  | 'album'
  | 'sticker'
  | 'custom';

export interface DesignShadow {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

export interface DesignBackground {
  type: 'solid' | 'gradient' | 'image' | 'transparent';
  color?: string;
  gradient?: string;
  imageUrl?: string;
  aiImagePrompt?: string;
  blur?: number;
  opacity?: number;
}

export interface DesignBaseElement {
  id: string;
  name?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  locked: boolean;
  hidden: boolean;
}

export interface DesignTextElement extends DesignBaseElement {
  kind: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  underline: boolean;
  color: string;
  align: 'right' | 'center' | 'left';
  dir: 'rtl' | 'ltr' | 'auto';
  lineHeight: number;
  letterSpacing: number;
  strokeColor?: string;
  strokeWidth?: number;
  shadow?: DesignShadow;
  bgFill?: string;
  bgRadius?: number;
  bgPadding?: number;
}

export type DesignShapeType =
  | 'rect'
  | 'rounded_rect'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'star'
  | 'arrow'
  | 'line'
  | 'pill'
  | 'badge';

export interface DesignShapeElement extends DesignBaseElement {
  kind: 'shape';
  shapeType: DesignShapeType;
  fill: string;
  gradient?: string;
  strokeColor?: string;
  strokeWidth?: number;
  borderRadius?: number;
  shadow?: DesignShadow;
}

export interface DesignImageFilters {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  grayscale: number;
}

export interface DesignStickerStroke {
  enabled: boolean;
  width: number;
  color: string;
}

export interface DesignImageElement extends DesignBaseElement {
  kind: 'image';
  src: string;
  aiImagePrompt?: string;
  fit: 'cover' | 'contain';
  borderRadius?: number;
  flipX?: boolean;
  flipY?: boolean;
  filters?: DesignImageFilters;
  stickerStroke?: DesignStickerStroke;
  shadow?: DesignShadow;
}

export interface DesignIconElement extends DesignBaseElement {
  kind: 'icon';
  iconName: string;
  color: string;
  strokeWidth?: number;
  shadow?: DesignShadow;
}

export type DesignElement =
  | DesignTextElement
  | DesignShapeElement
  | DesignImageElement
  | DesignIconElement;

export interface DesignPage {
  id: string;
  name: string;
  background: DesignBackground;
  elements: DesignElement[];
}

export interface DesignProject {
  id: string;
  title: string;
  presetKind: DesignPresetKind;
  width: number;
  height: number;
  pages: DesignPage[];
  updatedAt: number;
}

export interface DesignUploadedAsset {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  createdAt: number;
}

export type CanvasAlignTarget =
  | 'left'
  | 'centerX'
  | 'right'
  | 'top'
  | 'centerY'
  | 'bottom';

export type LayerReorderAction = 'forward' | 'backward' | 'front' | 'back';

export interface DesignColorPalette {
  name: string;
  backgroundHex: string;
  surfaceHex: string;
  primaryTextHex: string;
  mutedTextHex: string;
  accentHex: string;
  headingFont?: string;
  bodyFont?: string;
}

/**
 * Imperative declarative operation stream consumed by `applyDesignOperations`.
 * Designed to support both interactive UI mutations and Part 2 AI Design Agent edits.
 */
export type DesignOperation =
  | {
      op: 'setProjectMeta';
      title?: string;
      presetKind?: DesignPresetKind;
      width?: number;
      height?: number;
    }
  | { op: 'replaceProject'; project: DesignProject; activePageId?: string }
  | { op: 'setActivePage'; pageId: string }
  | { op: 'addPage'; page?: Partial<DesignPage>; afterPageId?: string }
  | { op: 'duplicatePage'; pageId: string }
  | { op: 'deletePage'; pageId: string }
  | { op: 'renamePage'; pageId: string; name: string }
  | { op: 'reorderPages'; fromIndex: number; toIndex: number }
  | { op: 'setPageBackground'; pageId: string; background: DesignBackground }
  | { op: 'addElement'; pageId?: string; element: DesignElement; select?: boolean }
  | {
      op: 'updateElement';
      pageId?: string;
      elementId: string;
      patch: Partial<DesignElement>;
    }
  | { op: 'deleteElements'; pageId?: string; elementIds: string[] }
  | { op: 'duplicateElements'; pageId?: string; elementIds: string[] }
  | {
      op: 'reorderElement';
      pageId?: string;
      elementId: string;
      direction: LayerReorderAction | number;
    }
  | {
      op: 'alignElementsToCanvas';
      pageId?: string;
      elementIds: string[];
      align: CanvasAlignTarget;
    }
  | {
      op: 'applyPalette';
      pageId?: string;
      scope: 'page' | 'project';
      palette: DesignColorPalette;
    }
  | {
      op: 'autoAlignPage';
      pageId?: string;
      paddingPx?: number;
    };

export interface DesignPresetSpec {
  kind: DesignPresetKind;
  label: string;
  labelAr: string;
  width: number;
  height: number;
  ratioLabel: string;
  transparentDefault?: boolean;
}

export const DESIGN_PRESETS: DesignPresetSpec[] = [
  {
    kind: 'presentation',
    label: 'Presentation',
    labelAr: 'عرض تقديمي',
    width: 1920,
    height: 1080,
    ratioLabel: '16:9',
  },
  {
    kind: 'cv',
    label: 'CV / Resume',
    labelAr: 'سيرة ذاتية',
    width: 1240,
    height: 1754,
    ratioLabel: 'A4',
  },
  {
    kind: 'poster',
    label: 'Poster',
    labelAr: 'ملصق',
    width: 1240,
    height: 1754,
    ratioLabel: 'A4',
  },
  {
    kind: 'instagram',
    label: 'Instagram Post',
    labelAr: 'منشور إنستغرام',
    width: 1080,
    height: 1080,
    ratioLabel: '1:1',
  },
  {
    kind: 'story',
    label: 'Story / Reels',
    labelAr: 'ستوري / ريلز',
    width: 1080,
    height: 1920,
    ratioLabel: '9:16',
  },
  {
    kind: 'youtube',
    label: 'YouTube Thumbnail',
    labelAr: 'غلاف يوتيوب',
    width: 1280,
    height: 720,
    ratioLabel: '16:9',
  },
  {
    kind: 'album',
    label: 'Album Cover',
    labelAr: 'غلاف ألبوم',
    width: 1080,
    height: 1080,
    ratioLabel: '1:1',
  },
  {
    kind: 'sticker',
    label: 'Sticker',
    labelAr: 'ستيكر شفاف',
    width: 1024,
    height: 1024,
    ratioLabel: '1:1',
    transparentDefault: true,
  },
];

export const DEFAULT_IMAGE_FILTERS: DesignImageFilters = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  grayscale: 0,
};

export function createDesignId(prefix = 'el'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
