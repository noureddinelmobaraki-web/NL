export type StyleId =
  | 'webgl'
  | 'svg'
  | 'organic'
  | 'crystal'
  | 'ethereal'
  | 'old'
  | 'whip'
  | 'crayon'
  | 'kinescope'
  | 'chrome80'
  | 'holo3d'
  | 'botanical'
  | 'noir_rays'
  | 'void_shatter'
  | 'nebula_pts'
  | 'cli_lowpoly'
  | 'chalk_tunnel'
  | 'alien_crt';

export type LineMode = 'roll' | 'interrupt';

export type ResolutionPreset =
  | '720p'
  | '1080p'
  | '1440p'
  | '4k'
  | 'shorts_1080x1920'
  | 'square_1080x1080'
  | 'custom';

export type ExportFormat = 'mp4' | 'webm';
export type ExportQualityTier = 'high' | 'master' | 'balanced';

export interface WordTiming {
  word: string;
  /** Alias preserved for 1:1 parity with legacy timed JSON format */
  text?: string;
  start: number;
  end: number;
  confidence?: number;
  char_colors?: Array<string | null>;
}

export interface TimedLine {
  line_id: number;
  idx?: number;
  mode: LineMode;
  text: string;
  start: number;
  end: number;
  words: WordTiming[];
  isRtl?: boolean;
  char_colors?: Array<string | null>;
}

export interface ColorRule {
  id: string;
  scope: 'line' | 'word' | 'char' | 'phrase';
  lineId: number;
  wordIndex?: number;
  charStart?: number;
  charEnd?: number;
  phrase?: string;
  color: string;
  glowColor?: string;
}

export interface CoverConfig {
  sourceUrl: string | null;
  sourceType: 'none' | 'image' | 'video' | 'gif';
  overlayId: string; // 'none' or one of the 19 manifest overlays
  overlayBlend: string; // 'auto' | 'screen' | 'overlay' | 'soft-light' | 'lighten' | 'normal'
  overlayOpacity: number;
  frameId: string; // 'none' or luxury / animated physics frame id
  frameIntensity: number;
  frameColor: string;
  frameWidth: number;
  frameGlow: number;
  frameSpeed: number;
  frameDensity: number;
  frameWallReach: number;
  songTitleBelow: string;
  bgTextureMode: 'cover_blur' | 'solid' | 'custom_image';
  customBgImageUrl: string | null;
  bgBaseColor: string;
  bgBlurPx: number;
  bgTextureOpacity: number;
  coverShadowStrength: number;
  coverVideoSpeed: number;
  coverVideoBrightness: number;
  coverVideoContrast: number;
  coverVideoSaturation: number;
  // Intro & Split-Screen Shift state machine
  autoVocalEntry: boolean;
  tIntro: number;
  tCenterHold: number;
  tVocalEntry: number;
  shiftDurationMs: number;
  coverScale: number;
  coverAnchorX: number; // 0..100%
}

export type BeatMethod = 'bass' | 'kick' | 'mid' | 'treble' | 'full' | 'vocal';

export interface BeatFxConfig {
  enabled: boolean;
  method: BeatMethod;
  sensitivity: number;
  zoomMode: 'unit' | 'cover' | 'pulse' | 'kick' | 'ambient' | 'off';
  zoomStrength: number;
  colorPulse: number;
  glowStrength: number;
  glowColor: string;
  threshold: number;
  punch: number;
  smooth: number;
  rotationJitter: number;
  shakeStrength: number;
}

export interface FadeConfig {
  enabled: boolean;
  autoDurationFromLyrics: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  fadeInBlurPx: number;
  outroSignature: string;
}

export interface LiquidGlassConfig {
  enabled: boolean;
  refractionStrength: number;
  chromaticAberration: number;
  specularIntensity: number;
  edgeThickness: number;
  flowSpeed: number;
  bulge: number;
  noiseAmp: number;
  radius: number;
}

export interface Optical35mmConfig {
  enabled: boolean;
  halationStrength: number;
  grainIntensity: number;
  grainFps: number;
  grainBlendMode: 'overlay' | 'soft-light' | 'screen';
  bloomThreshold: number;
  vignetteStrength: number;
}

export interface TypographyConfig {
  fontFamily: string;
  arabicFontFamily: string;
  fontSizeScale: number;
  fontSizePx: number;
  fontWeight: number;
  letterSpacing: number;
  lineHeight: number;
  latinUppercase: boolean;
  textColor: string;
  activeWordColor: string;
  dimWordOpacity: number;
  interruptScale: number;
  interruptMarker: string;
  scrollDamping: number;
}

export interface ExportConfig {
  preset: ResolutionPreset;
  width: number;
  height: number;
  fps: 24 | 30 | 60;
  format: ExportFormat;
  quality: ExportQualityTier;
  bitrateMbps: number;
  audioBitrateKbps: number;
  trialMode: boolean;
  trialDurationSec: number; // 1..600
  cloudVideoCodec?: 'hevc' | 'h264';
}

export interface EditorialStudioConfig {
  styleId: StyleId;
  cover: CoverConfig;
  beatFx: BeatFxConfig;
  fade: FadeConfig;
  liquidGlass: LiquidGlassConfig;
  optical35mm: Optical35mmConfig;
  typography: TypographyConfig;
  exportConfig: ExportConfig;
  colorRules: ColorRule[];
}

export interface HardwareProfile {
  cpuCores: number;
  deviceMemoryGb: number | null;
  gpuVendor: string;
  gpuRenderer: string;
  hasWebGL2: boolean;
  hasWebGL1: boolean;
  maxTextureSize: number;
  hasWebCodecsVideo: boolean;
  hasWebCodecsAudio: boolean;
  supportsHardwareH264: boolean;
  supportedMp4Mime: string | null;
  supportedWebmMime: string | null;
  recommendedPipeline: 'webcodecs-mp4' | 'mediarecorder-mp4' | 'mediarecorder-webm';
  tier: 'high' | 'medium' | 'low';
  maxSafeResolution: { width: number; height: number };
  browserSummary: string;
}

export type RenderPhase =
  | 'idle'
  | 'preparing'
  | 'recording'
  | 'paused_waiting_playback'
  | 'finalizing'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface RenderStatus {
  phase: RenderPhase;
  progress: number; // 0..100
  currentTimeSec: number;
  totalDurationSec: number;
  renderedFrames: number;
  measuredFps: number;
  etaSec: number | null;
  activeCodec: string;
  activeFormat: ExportFormat;
  outputWidth: number;
  outputHeight: number;
  message: string;
  errorDetail?: string;
}

export interface StudioLogEntry {
  id: string;
  ts: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
}

export interface AudioEnergyFrame {
  bass: number;
  mid: number;
  high: number;
  rms: number;
  beatPulse: number;
}

export interface StyleRenderContext {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  timeSec: number;
  durationSec: number;
  config: EditorialStudioConfig;
  lines: TimedLine[];
  coverMedia: HTMLImageElement | HTMLVideoElement | null;
  customBgImage?: HTMLImageElement | null;
  overlayImage: HTMLImageElement | null;
  frameImage?: HTMLImageElement | null;
  hardwareProfile?: HardwareProfile | null;
  audioEnergy: AudioEnergyFrame;
  /** Per-instance mutable cache (replaces legacy global ED_STATE) */
  runtimeCache: Map<string, unknown>;
}

export interface StyleRendererPlugin {
  id: StyleId;
  name: string;
  arabicLabel: string;
  category: 'glass' | 'cinematic' | 'retro' | 'experimental';
  usesWebGL?: boolean;
  render: (params: StyleRenderContext) => { activePhaseLabel?: string; activeWord?: string } | void;
  dispose?: (runtimeCache: Map<string, unknown>) => void;
}

export interface StudioProfilePreset {
  id: string;
  name: string;
  updatedAt: string;
  config: EditorialStudioConfig;
}

export interface ResolutionOption {
  preset: ResolutionPreset;
  label: string;
  width: number;
  height: number;
}

export const RESOLUTION_PRESETS: ReadonlyArray<ResolutionOption> = [
  { preset: '720p', label: 'HD 720p (1280×720)', width: 1280, height: 720 },
  { preset: '1080p', label: 'Full HD 1080p (1920×1080)', width: 1920, height: 1080 },
  { preset: '1440p', label: '2K 1440p (2560×1440)', width: 2560, height: 1440 },
  { preset: '4k', label: '4K UHD (3840×2160)', width: 3840, height: 2160 },
  { preset: 'shorts_1080x1920', label: 'عمودي 9:16 (1080×1920)', width: 1080, height: 1920 },
  { preset: 'square_1080x1080', label: 'مربع 1:1 (1080×1080)', width: 1080, height: 1080 },
  { preset: 'custom', label: 'أبعاد مخصصة (Width × Height)', width: 1920, height: 1080 },
];
