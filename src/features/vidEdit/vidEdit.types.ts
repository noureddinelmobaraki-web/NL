/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Declarative, 100% serializable JSON project state types & presets for NL Vid Edit.
 * Designed so all filters, keyframes, transitions, and 2D object tracks run via
 * pure WebGL / Canvas 2D math with zero eval() and zero server persistence.
 */

export type VidAspectRatio = '9:16' | '16:9' | '1:1';
export type VidFps = 30 | 60;
export type EasingType = 'linear' | 'easeInOut' | 'spring' | 'bounce' | 'elastic';

export type TransitionType =
  | 'none'
  | 'fade'
  | 'zoom'
  | 'slide'
  | 'whip_pan'
  | 'flash'
  | 'glitch_rgb'
  | 'blur_dissolve';

export type CaptionFontFamily =
  | 'Cairo'
  | 'Readex Pro'
  | 'Tajawal'
  | 'Bebas Neue'
  | 'Inter';

export interface ColorWashSpec {
  color: string;
  opacity: number; // 0..1
}

export interface FilterRecipe {
  presetId: string;
  brightness: number; // 0..2 (1 = neutral)
  contrast: number; // 0..2 (1 = neutral)
  saturation: number; // 0..2 (1 = neutral)
  exposure: number; // -1..1 (0 = neutral)
  temperature: number; // -1..1 (cool..warm)
  tint: number; // -1..1 (green..magenta)
  sepia: number; // 0..1
  hueRotate: number; // -180..180 deg
  grayscale: number; // 0..1
  blur: number; // 0..24 px
  vignette: number; // 0..1
  grain: number; // 0..1
  bloom: number; // 0..1
  rgbSplit: number; // 0..1
  chromaticAberration?: number; // 0..1 alias synced with rgbSplit
  scanlines: number; // 0..1
  letterbox: number; // 0..0.25 (fraction top+bottom)
  splitToneShadowsHex?: string; // #RRGGBB
  splitToneHighlightsHex?: string; // #RRGGBB
  splitToneStrength?: number; // 0..1
  colorWash: ColorWashSpec;
}

export interface MotionKeyframe {
  tSec: number; // local time within clip (0..durationSec)
  tNorm?: number; // normalized time (0..1) resolved against clip duration
  x?: number; // normalized offset (-1..1, 0 = center)
  y?: number; // normalized offset (-1..1, 0 = center)
  scale?: number; // 0.1..4 (1 = default)
  rotation?: number; // degrees
  opacity?: number; // 0..1
  blur?: number; // px
  skewX?: number; // degrees (-45..45)
  easing?: EasingType;
  springStiffness?: number;
  springDamping?: number;
}

export interface TransitionRecipe {
  type: TransitionType;
  durationSec: number;
  direction?: 'left' | 'right' | 'up' | 'down';
  flashColor?: string;
  rgbSplit?: number;
  easing?: EasingType;
}

export interface ClipTransform {
  x: number; // normalized offset (-1..1, 0 = center)
  y: number; // normalized offset (-1..1, 0 = center)
  scale: number; // 0.1..4
  rotation: number; // degrees
  opacity: number; // 0..1
  parallaxDepth: number; // 0..1 (for 2.5D background/cutout depth motion)
}

export interface TimedWord {
  word: string;
  startSec: number; // timeline time
  endSec: number; // timeline time
}

export interface CaptionStyleSpec {
  fontFamily: CaptionFontFamily;
  fontSize: number; // px relative to 1080p height scale
  color: string;
  highlightColor: string;
  backgroundColor: string;
  backgroundOpacity: number; // 0..1
  outlineColor: string;
  outlineWidth: number; // px
  shadowColor?: string;
  boxRadius?: number; // px
  bold: boolean;
  align: 'center' | 'start' | 'end';
  positionY: number; // -0.45..0.45 normalized vertical offset from center
  karaokeMode: boolean;
  animationPreset: 'none' | 'pop' | 'slide_up' | 'glow';
}

export interface MediaClip {
  id: string;
  trackId: string;
  kind: 'video' | 'image' | 'cutout';
  name: string;
  sourceUrl: string;
  sourceDurationSec: number;
  startSec: number;
  durationSec: number;
  inSec: number;
  outSec: number;
  speed: number; // 0.25..3
  volume: number; // 0..1.5
  muted: boolean;
  intrinsicWidth?: number;
  intrinsicHeight?: number;
  transform: ClipTransform;
  filter: FilterRecipe;
  keyframes: MotionKeyframe[];
  transitionIn: TransitionRecipe;
  transitionOut: TransitionRecipe;
  pinnedTrackId?: string | null;
}

export interface AudioTrackClip {
  id: string;
  trackId: string;
  name: string;
  sourceUrl: string;
  sourceDurationSec: number;
  startSec: number;
  durationSec: number;
  inSec: number;
  outSec: number;
  speed: number; // 0.25..3
  volume: number; // 0..1.5
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
}

export interface OverlayCaptionClip {
  id: string;
  trackId: string;
  kind: 'text' | 'caption' | 'badge' | 'arrow';
  text: string;
  startSec: number;
  durationSec: number;
  transform: ClipTransform;
  keyframes: MotionKeyframe[];
  transitionIn: TransitionRecipe;
  transitionOut: TransitionRecipe;
  style: CaptionStyleSpec;
  words?: TimedWord[];
  pinnedTrackId?: string | null;
}

export interface ObjectTrackSample {
  tSec: number; // timeline timestamp in seconds
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  scale: number; // relative scale multiplier (default 1)
  confidence: number; // 0..1
}

export interface ObjectTrackPath {
  id: string;
  label: string;
  clipId: string;
  boxWidth: number; // normalized 0..1
  boxHeight: number; // normalized 0..1
  samples: ObjectTrackSample[];
}

export interface VidTrack {
  id: string;
  kind: 'video' | 'overlay' | 'audio' | 'caption';
  name: string;
  muted: boolean;
  solo: boolean;
  locked: boolean;
  hidden?: boolean;
  zOrder: number;
}

export interface MediaAssetItem {
  id: string;
  kind: 'video' | 'image' | 'cutout' | 'audio';
  name: string;
  sourceUrl: string;
  durationSec: number;
  sizeBytes: number;
  width?: number;
  height?: number;
}

export interface VidProjectState {
  version: 1;
  id: string;
  name: string;
  aspectRatio: VidAspectRatio;
  fps: VidFps;
  backgroundColor: string;
  autoReframeTrackId: string | null;
  tracks: VidTrack[];
  mediaClips: MediaClip[];
  audioClips: AudioTrackClip[];
  overlayClips: OverlayCaptionClip[];
  objectTracks: ObjectTrackPath[];
}

export type AnyClip = MediaClip | AudioTrackClip | OverlayCaptionClip;

export type VidEditOperation =
  | { type: 'addTrack'; track: VidTrack }
  | { type: 'updateTrack'; trackId: string; patch: Partial<VidTrack> }
  | { type: 'removeTrack'; trackId: string }
  | { type: 'addMediaClip'; clip: MediaClip }
  | { type: 'addAudioClip'; clip: AudioTrackClip }
  | { type: 'addOverlayClip'; clip: OverlayCaptionClip }
  | {
      type: 'updateClip';
      clipId: string;
      patch: Partial<MediaClip> | Partial<AudioTrackClip> | Partial<OverlayCaptionClip>;
    }
  | { type: 'splitClipAtTime'; clipId: string; timelineSec: number; newId?: string }
  | { type: 'duplicateClip'; clipId: string; newId?: string }
  | { type: 'deleteClip'; clipId: string }
  | {
      type: 'rippleRemoveTimeSpans';
      clipId: string;
      keepSegments: Array<{ inSec: number; outSec: number }>;
      rippleFollowingClips?: boolean;
    }
  | { type: 'setClipFilter'; clipId: string; filter: Partial<FilterRecipe> }
  | { type: 'setClipKeyframes'; clipId: string; keyframes: MotionKeyframe[] }
  | {
      type: 'setClipTransition';
      clipId: string;
      edge: 'in' | 'out';
      transition: TransitionRecipe;
    }
  | { type: 'addObjectTrack'; track: ObjectTrackPath }
  | { type: 'deleteObjectTrack'; trackPathId: string }
  | { type: 'pinClipToObjectTrack'; clipId: string; trackPathId: string | null }
  | {
      type: 'setProjectSettings';
      patch: Partial<Pick<VidProjectState, 'name' | 'aspectRatio' | 'fps' | 'backgroundColor' | 'autoReframeTrackId'>>;
    }
  | { type: 'replaceCaptionClips'; trackId: string; clips: OverlayCaptionClip[] }
  | { type: 'loadProject'; project: VidProjectState };

export const DEFAULT_TRANSFORM: ClipTransform = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  opacity: 1,
  parallaxDepth: 0,
};

export const DEFAULT_FILTER_RECIPE: FilterRecipe = {
  presetId: 'clean',
  brightness: 1,
  contrast: 1,
  saturation: 1,
  exposure: 0,
  temperature: 0,
  tint: 0,
  sepia: 0,
  hueRotate: 0,
  grayscale: 0,
  blur: 0,
  vignette: 0,
  grain: 0,
  bloom: 0,
  rgbSplit: 0,
  chromaticAberration: 0,
  scanlines: 0,
  letterbox: 0,
  splitToneShadowsHex: '#000000',
  splitToneHighlightsHex: '#ffffff',
  splitToneStrength: 0,
  colorWash: { color: '#ffffff', opacity: 0 },
};

export const DEFAULT_TRANSITION: TransitionRecipe = {
  type: 'none',
  durationSec: 0.45,
  direction: 'left',
};

export const DEFAULT_CAPTION_STYLE: CaptionStyleSpec = {
  fontFamily: 'Cairo',
  fontSize: 48,
  color: '#ffffff',
  highlightColor: '#ffffff',
  backgroundColor: '#000000',
  backgroundOpacity: 0.72,
  outlineColor: '#000000',
  outlineWidth: 4,
  bold: true,
  align: 'center',
  positionY: 0.32,
  karaokeMode: true,
  animationPreset: 'pop',
};

export const FILTER_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  recipe: Partial<FilterRecipe>;
}> = [
  { id: 'clean', label: 'طبيعي (Clean)', recipe: { ...DEFAULT_FILTER_RECIPE } },
  {
    id: 'cinema_noir',
    label: 'نوار سينمائي (Noir)',
    recipe: {
      presetId: 'cinema_noir',
      grayscale: 1,
      contrast: 1.32,
      brightness: 0.96,
      vignette: 0.55,
      grain: 0.25,
      letterbox: 0.1,
    },
  },
  {
    id: 'film_35mm',
    label: 'فيلم 35mm',
    recipe: {
      presetId: 'film_35mm',
      contrast: 1.12,
      saturation: 0.92,
      temperature: 0.18,
      vignette: 0.35,
      grain: 0.38,
      bloom: 0.18,
    },
  },
  {
    id: 'high_contrast_bw',
    label: 'أبيض وأسود حاد',
    recipe: {
      presetId: 'high_contrast_bw',
      grayscale: 1,
      contrast: 1.5,
      brightness: 1.05,
      vignette: 0.25,
    },
  },
  {
    id: 'warm_gold',
    label: 'دفء ذهبي',
    recipe: {
      presetId: 'warm_gold',
      temperature: 0.38,
      saturation: 1.18,
      bloom: 0.22,
      vignette: 0.2,
    },
  },
  {
    id: 'vhs_chrome',
    label: 'VHS ريترو',
    recipe: {
      presetId: 'vhs_chrome',
      contrast: 1.15,
      saturation: 1.1,
      rgbSplit: 0.42,
      scanlines: 0.55,
      grain: 0.3,
    },
  },
];

export const TRANSITION_PRESETS: ReadonlyArray<{ id: TransitionType; label: string }> = [
  { id: 'none', label: 'بدون انتقال' },
  { id: 'fade', label: 'تلاشي ناعم (Fade)' },
  { id: 'zoom', label: 'تكبير سينمائي (Zoom)' },
  { id: 'slide', label: 'انزلاق (Slide)' },
  { id: 'whip_pan', label: 'سحب سريع (Whip Pan)' },
  { id: 'flash', label: 'وميض أبيض (Flash)' },
  { id: 'glitch_rgb', label: 'انزياح RGB (Glitch)' },
  { id: 'blur_dissolve', label: 'ذوبان ضبابي (Blur)' },
];

export const KEYFRAME_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  build: (durationSec: number) => MotionKeyframe[];
}> = [
  {
    id: 'none',
    label: 'ثابت',
    build: () => [],
  },
  {
    id: 'ken_burns_in',
    label: 'تقريب بطيء (Ken Burns)',
    build: (dur) => [
      { tSec: 0, scale: 1, x: 0, y: 0, easing: 'easeInOut' },
      { tSec: Math.max(0.5, dur), scale: 1.16, x: 0, y: -0.02, easing: 'easeInOut' },
    ],
  },
  {
    id: 'spring_pop',
    label: 'دخول نابض (Spring Pop)',
    build: () => [
      { tSec: 0, scale: 0.72, opacity: 0, easing: 'spring' },
      { tSec: 0.55, scale: 1, opacity: 1, easing: 'spring' },
    ],
  },
  {
    id: 'bounce_drop',
    label: 'هبوط مرن (Bounce)',
    build: () => [
      { tSec: 0, y: -0.25, opacity: 0, easing: 'bounce' },
      { tSec: 0.7, y: 0, opacity: 1, easing: 'bounce' },
    ],
  },
  {
    id: 'elastic_tilt',
    label: 'التفاف مرن (Elastic)',
    build: () => [
      { tSec: 0, scale: 0.85, rotation: -6, opacity: 0, easing: 'elastic' },
      { tSec: 0.75, scale: 1, rotation: 0, opacity: 1, easing: 'elastic' },
    ],
  },
];

export function getCanvasDimensions(aspectRatio: VidAspectRatio): { width: number; height: number } {
  if (aspectRatio === '16:9') return { width: 1920, height: 1080 };
  if (aspectRatio === '1:1') return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

export function createVidId(prefix = 'vid'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-4)}`;
}

export function createInitialVidProject(): VidProjectState {
  return {
    version: 1,
    id: createVidId('proj'),
    name: 'مشروع جديد',
    aspectRatio: '9:16',
    fps: 30,
    backgroundColor: '#000000',
    autoReframeTrackId: null,
    tracks: [
      { id: 'track_caption', kind: 'caption', name: 'الترجمة التلقائية', muted: false, solo: false, locked: false, zOrder: 40 },
      { id: 'track_overlay', kind: 'overlay', name: 'نصوص وطبقات أمامية', muted: false, solo: false, locked: false, zOrder: 30 },
      { id: 'track_video_main', kind: 'video', name: 'الفيديو الرئيسي', muted: false, solo: false, locked: false, zOrder: 10 },
      { id: 'track_audio_main', kind: 'audio', name: 'الصوت والموسيقى', muted: false, solo: false, locked: false, zOrder: 5 },
    ],
    mediaClips: [],
    audioClips: [],
    overlayClips: [],
    objectTracks: [],
  };
}
