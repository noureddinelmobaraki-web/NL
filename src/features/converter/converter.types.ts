/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Domain types, exhaustive format matrix, category detection, timecode parsing,
 * and formatting helpers for NL Universal Converter Studio (`/converter`).
 */

export type ConverterCategory = 'video' | 'audio' | 'image' | 'subtitle_data';

export type ConverterProcessingMode = 'local' | 'cloud';

export type VideoReencodeMode = 'auto' | 'force_reencode' | 'fast_remux';

export type VideoTargetFormat =
  | 'mp4'
  | 'mp4_whatsapp'
  | 'webm'
  | 'webm_vp9'
  | 'mov'
  | 'mkv'
  | 'avi'
  | 'flv'
  | 'mpeg'
  | '3gp'
  | 'ts'
  | 'ogv'
  | 'gif'
  | 'webp_anim'
  | 'mp3'
  | 'wav'
  | 'm4a'
  | 'aac'
  | 'ogg'
  | 'opus'
  | 'flac'
  | 'aiff'
  | 'm4r'
  | 'frames_png'
  | 'frames_jpg'
  | 'frames_webp';

export type AudioTargetFormat =
  | 'mp3'
  | 'wav'
  | 'wav_24'
  | 'm4a'
  | 'aac'
  | 'ogg'
  | 'opus'
  | 'flac'
  | 'aiff'
  | 'webm_audio'
  | 'm4r'
  | 'ac3'
  | 'wma';

export type ImageTargetFormat =
  | 'png'
  | 'jpg'
  | 'webp'
  | 'avif'
  | 'bmp'
  | 'ico'
  | 'gif'
  | 'tiff'
  | 'svg'
  | 'pdf'
  | 'mp4'
  | 'webm'
  | 'mov';

export type SubtitleDataTargetFormat =
  | 'srt'
  | 'vtt'
  | 'ass'
  | 'lrc'
  | 'sbv'
  | 'txt'
  | 'json'
  | 'csv'
  | 'tsv'
  | 'yaml'
  | 'xml'
  | 'toml'
  | 'ini'
  | 'jsonl'
  | 'md'
  | 'html'
  | 'rtf'
  | 'pdf';

export type AnyTargetFormat =
  | VideoTargetFormat
  | AudioTargetFormat
  | ImageTargetFormat
  | SubtitleDataTargetFormat;

export type VideoResolutionPreset =
  | 'original'
  | '2160p'
  | '1440p'
  | '1080p'
  | '720p'
  | '480p'
  | '360p'
  | 'custom';

export type VideoQualityPreset = 'lossless_near' | 'high' | 'balanced' | 'compact' | 'tiny';

export type VideoFpsPreset = 'original' | 60 | 50 | 30 | 25 | 24 | 15 | 12 | 10 | 'custom';

export interface VideoConversionOptions {
  target: VideoTargetFormat;
  reencodeMode: VideoReencodeMode;
  resolution: VideoResolutionPreset;
  customWidth?: string;
  customHeight?: string;
  quality: VideoQualityPreset;
  customBitrateKbps?: string;
  fps: VideoFpsPreset;
  customFps?: string;
  speed: number;
  trimStartSec: string;
  trimEndSec: string;
  muteAudio: boolean;
  audioBitrateKbps?: 64 | 96 | 128 | 192 | 256 | 320;
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  stripMetadata: boolean;
  frameMode: '1fps' | 'custom' | 'keyframes';
  customFrameFps?: string;
}

export interface AudioConversionOptions {
  target: AudioTargetFormat;
  bitrateKbps: 64 | 96 | 128 | 192 | 256 | 320;
  sampleRate: 'original' | 8000 | 16000 | 22050 | 44100 | 48000 | 96000;
  channels: 'original' | 'stereo' | 'mono';
  trimStartSec: string;
  trimEndSec: string;
  normalizeLoudness: boolean;
  speed: number;
  volumeDb: number;
  fadeInSec: number;
  fadeOutSec: number;
  stripMetadata: boolean;
}

export type ImageResizeMode = 'fit' | 'cover' | 'exact';
export type ImageCropAspect = 'none' | '1:1' | '16:9' | '9:16' | '4:3' | '4:5';
export type ImageIcoSize = 16 | 32 | 48 | 64 | 128 | 256;

export interface ImageConversionOptions {
  target: ImageTargetFormat;
  qualityPercent: number; // 10 - 100
  maxWidth: string;
  maxHeight: string;
  resizeMode: ImageResizeMode;
  cropAspect: ImageCropAspect;
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  grayscale: boolean;
  mergeImagesIntoSinglePdf: boolean;
  icoSize: ImageIcoSize;
  backgroundColor: string;
}

export type SubtitleFpsConvert =
  | 'none'
  | '23.976_to_25'
  | '25_to_23.976'
  | '23.976_to_24'
  | '24_to_23.976';

export interface SubtitleDataConversionOptions {
  target: SubtitleDataTargetFormat;
  timeShiftMs: number;
  prettyPrint: boolean;
  fpsConvert: SubtitleFpsConvert;
  stripTags: boolean;
  includeBom: boolean;
}

export type ConverterProgressStage =
  | 'checking'
  | 'loading_engine'
  | 'mounting'
  | 'reading'
  | 'converting'
  | 'packaging'
  | 'uploading'
  | 'cloud_queued'
  | 'cloud_processing'
  | 'downloading'
  | 'done';

export type ConverterEngineMode =
  | 'workerfs'
  | 'memfs'
  | 'webaudio'
  | 'canvas'
  | 'text'
  | 'cloud'
  | 'remux';

export interface ConverterTelemetry {
  percent: number;
  elapsedSec: number;
  etaSec: number | null;
  processedSec: number | null;
  totalDurationSec: number | null;
  speedX: number | null;
  fps: number | null;
  frame?: number | null;
  totalFrames?: number | null;
  outputSizeEstimateBytes?: number | null;
  attemptIndex?: number;
  totalAttempts?: number;
  engineMode?: ConverterEngineMode;
}

export interface ConverterStageUpdate {
  stage: ConverterProgressStage;
  percent: number;
  detail?: string;
  telemetry?: Partial<ConverterTelemetry>;
}

export interface ConverterQueueItem {
  id: string;
  file: File;
  name: string;
  ext: string;
  mime: string;
  sizeBytes: number;
  category: ConverterCategory;
  width?: number;
  height?: number;
  durationSec?: number;
  status: 'pending' | 'processing' | 'done' | 'error' | 'cancelled';
  progress: number;
  stage?: ConverterProgressStage;
  stageDetail?: string;
  startedAtMs?: number;
  telemetry?: ConverterTelemetry;
  processingMode?: ConverterProcessingMode;
  cloudJobId?: string;
  noticeMessage?: string;
  errorMessage?: string;
  errorHint?: string;
  rawErrorDetail?: string;
  canSafeRetry?: boolean;
  outputBlob?: Blob;
  outputFilename?: string;
  outputSizeBytes?: number;
  outputExt?: string;
}

export interface ConvertAiImagePipeline {
  format: ImageTargetFormat;
  quality: number;
  maxWidth: number | null;
  maxHeight: number | null;
  resizeMode?: ImageResizeMode;
  cropAspect: ImageCropAspect;
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  grayscale: boolean;
  mergePdf?: boolean;
  icoSize?: ImageIcoSize;
  backgroundColor?: string;
}

export interface ConvertAiDataPipeline {
  targetFormat: SubtitleDataTargetFormat;
  timeShiftMs: number;
  prettyPrint: boolean;
  fpsConvert?: SubtitleFpsConvert;
  stripTags?: boolean;
  includeBom?: boolean;
}

export interface ConvertAiPlan {
  ok: true;
  summaryArabic: string;
  engine: 'ffmpeg' | 'image_canvas' | 'subtitle_data';
  outputExt: string;
  ffmpegArgs?: string[];
  imagePipeline?: ConvertAiImagePipeline;
  dataPipeline?: ConvertAiDataPipeline;
}

export interface FormatOptionDescriptor<T extends string = string> {
  id: T;
  label: string;
  hint?: string;
  group?: string;
}

export const VIDEO_TARGET_OPTIONS: FormatOptionDescriptor<VideoTargetFormat>[] = [
  { id: 'mp4', label: 'MP4', hint: 'H.264 / AAC — متوافق عالمياً', group: 'فيديو' },
  { id: 'mp4_whatsapp', label: 'MP4 واتساب', hint: 'مضغوط للواتساب وتيليغرام', group: 'فيديو' },
  { id: 'webm', label: 'WebM VP8', hint: 'سريع للويب / Opus 48kHz', group: 'فيديو' },
  { id: 'webm_vp9', label: 'WebM VP9', hint: 'ضغط عالٍ للويب (أبطأ)', group: 'فيديو' },
  { id: 'mov', label: 'MOV', hint: 'QuickTime / Apple', group: 'فيديو' },
  { id: 'mkv', label: 'MKV', hint: 'Matroska Container', group: 'فيديو' },
  { id: 'avi', label: 'AVI', hint: 'كلاسيكي MPEG-4', group: 'فيديو' },
  { id: 'flv', label: 'FLV', hint: 'Flash Video', group: 'فيديو' },
  { id: 'mpeg', label: 'MPEG', hint: 'MPEG-2 Video', group: 'فيديو' },
  { id: '3gp', label: '3GP', hint: 'مضغوط للهواتف القديمة', group: 'فيديو' },
  { id: 'ts', label: 'TS', hint: 'MPEG Transport Stream', group: 'فيديو' },
  { id: 'ogv', label: 'OGV', hint: 'Ogg Theora / Vorbis', group: 'فيديو' },
  { id: 'gif', label: 'GIF متحرك', hint: 'لوحة ألوان عالية الجودة', group: 'صور متحركة' },
  { id: 'webp_anim', label: 'WebP متحرك', hint: 'حجم أصغر من GIF بكثير', group: 'صور متحركة' },
  { id: 'mp3', label: 'MP3', hint: 'استخراج صوت MP3', group: 'صوت من الفيديو' },
  { id: 'wav', label: 'WAV', hint: 'صوت خام PCM 16-bit', group: 'صوت من الفيديو' },
  { id: 'm4a', label: 'M4A', hint: 'AAC Audio', group: 'صوت من الفيديو' },
  { id: 'aac', label: 'AAC', hint: 'ADTS Raw AAC', group: 'صوت من الفيديو' },
  { id: 'ogg', label: 'OGG', hint: 'Vorbis', group: 'صوت من الفيديو' },
  { id: 'opus', label: 'OPUS', hint: 'Opus 48kHz', group: 'صوت من الفيديو' },
  { id: 'flac', label: 'FLAC', hint: 'صوت بدون فقدان', group: 'صوت من الفيديو' },
  { id: 'aiff', label: 'AIFF', hint: 'Apple Uncompressed', group: 'صوت من الفيديو' },
  { id: 'm4r', label: 'M4R نغمة', hint: 'نغمة آيفون (حتى 30 ث)', group: 'صوت من الفيديو' },
  { id: 'frames_png', label: 'PNG ZIP', hint: 'استخراج إطارات شفافة', group: 'إطارات' },
  { id: 'frames_jpg', label: 'JPG ZIP', hint: 'استخراج إطارات مضغوطة', group: 'إطارات' },
  { id: 'frames_webp', label: 'WebP ZIP', hint: 'استخراج إطارات خفيفة', group: 'إطارات' },
];

export const AUDIO_TARGET_OPTIONS: FormatOptionDescriptor<AudioTargetFormat>[] = [
  { id: 'mp3', label: 'MP3', hint: 'متوافق مع جميع الأجهزة', group: 'شائع' },
  { id: 'wav', label: 'WAV 16-bit', hint: 'PCM بدون ضغط', group: 'بدون فقدان' },
  { id: 'wav_24', label: 'WAV 24-bit', hint: 'جودة استوديو فائقة', group: 'بدون فقدان' },
  { id: 'm4a', label: 'M4A', hint: 'AAC جودة عالية وحجم صغير', group: 'شائع' },
  { id: 'aac', label: 'AAC', hint: 'صوت AAC خام', group: 'شائع' },
  { id: 'ogg', label: 'OGG', hint: 'Vorbis مفتوح المصدر', group: 'ويب' },
  { id: 'opus', label: 'OPUS', hint: 'أعلى كفاءة ضغط (48kHz)', group: 'ويب' },
  { id: 'webm_audio', label: 'WebM صوت', hint: 'حاوية WebM بصوت Opus', group: 'ويب' },
  { id: 'flac', label: 'FLAC', hint: 'أرشفة بدون فقدان', group: 'بدون فقدان' },
  { id: 'aiff', label: 'AIFF', hint: 'Apple PCM خام', group: 'بدون فقدان' },
  { id: 'm4r', label: 'M4R نغمة', hint: 'نغمة آيفون (حتى 30 ث)', group: 'أخرى' },
  { id: 'ac3', label: 'AC3', hint: 'Dolby Digital Audio', group: 'أخرى' },
  { id: 'wma', label: 'WMA', hint: 'Windows Media Audio', group: 'أخرى' },
];

export const IMAGE_TARGET_OPTIONS: FormatOptionDescriptor<ImageTargetFormat>[] = [
  { id: 'webp', label: 'WebP', hint: 'أصغر حجم للويب مع شفافية', group: 'صور' },
  { id: 'png', label: 'PNG', hint: 'جودة كاملة وشفافية', group: 'صور' },
  { id: 'jpg', label: 'JPG', hint: 'خفيف للصور الفوتوغرافية', group: 'صور' },
  { id: 'avif', label: 'AVIF', hint: 'ضغط الجيل الجديد', group: 'صور' },
  { id: 'gif', label: 'GIF', hint: 'صورة مضغوطة 256 لون', group: 'صور' },
  { id: 'bmp', label: 'BMP', hint: 'خريطة نقطية خام', group: 'صور' },
  { id: 'tiff', label: 'TIFF', hint: 'جودة طباعة بدون ضغط', group: 'صور' },
  { id: 'ico', label: 'ICO', hint: 'أيقونة 16 إلى 256px', group: 'أيقونات ومستندات' },
  { id: 'svg', label: 'SVG', hint: 'حاوية رسومية قابلة للتكبير', group: 'أيقونات ومستندات' },
  { id: 'pdf', label: 'PDF', hint: 'مستند أو دمج الكل في PDF', group: 'أيقونات ومستندات' },
  { id: 'mp4', label: 'MP4 فيديو', hint: 'تحويل GIF/WebP/صورة لفيديو', group: 'فيديو من صورة' },
  { id: 'webm', label: 'WebM فيديو', hint: 'تحويل GIF/WebP/صورة لـ WebM', group: 'فيديو من صورة' },
  { id: 'mov', label: 'MOV فيديو', hint: 'تحويل GIF/WebP لـ QuickTime', group: 'فيديو من صورة' },
];

export const SUBTITLE_FORMAT_IDS: SubtitleDataTargetFormat[] = [
  'srt',
  'vtt',
  'ass',
  'lrc',
  'sbv',
  'txt',
];
export const DATA_FORMAT_IDS: SubtitleDataTargetFormat[] = [
  'json',
  'csv',
  'tsv',
  'yaml',
  'xml',
  'toml',
  'ini',
  'jsonl',
  'md',
  'html',
  'rtf',
  'pdf',
  'txt',
];

export const DEFAULT_VIDEO_OPTIONS: VideoConversionOptions = {
  target: 'mp4',
  reencodeMode: 'auto',
  resolution: 'original',
  customWidth: '',
  customHeight: '',
  quality: 'balanced',
  customBitrateKbps: '',
  fps: 'original',
  customFps: '',
  speed: 1,
  trimStartSec: '',
  trimEndSec: '',
  muteAudio: false,
  audioBitrateKbps: 128,
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  stripMetadata: false,
  frameMode: '1fps',
  customFrameFps: '2',
};

export const DEFAULT_AUDIO_OPTIONS: AudioConversionOptions = {
  target: 'mp3',
  bitrateKbps: 192,
  sampleRate: 44100,
  channels: 'stereo',
  trimStartSec: '',
  trimEndSec: '',
  normalizeLoudness: false,
  speed: 1,
  volumeDb: 0,
  fadeInSec: 0,
  fadeOutSec: 0,
  stripMetadata: false,
};

export const DEFAULT_IMAGE_OPTIONS: ImageConversionOptions = {
  target: 'webp',
  qualityPercent: 88,
  maxWidth: '',
  maxHeight: '',
  resizeMode: 'fit',
  cropAspect: 'none',
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  grayscale: false,
  mergeImagesIntoSinglePdf: true,
  icoSize: 256,
  backgroundColor: '#ffffff',
};

export const DEFAULT_SUBTITLE_DATA_OPTIONS: SubtitleDataConversionOptions = {
  target: 'vtt',
  timeShiftMs: 0,
  prettyPrint: true,
  fpsConvert: 'none',
  stripTags: false,
  includeBom: false,
};

const VIDEO_EXTS = new Set([
  'mp4',
  'webm',
  'mov',
  'mkv',
  'avi',
  'm4v',
  'flv',
  'mpeg',
  'mpg',
  '3gp',
  'ts',
  'mts',
  'm2ts',
  'ogv',
  'wmv',
  'vob',
]);
const AUDIO_EXTS = new Set([
  'mp3',
  'wav',
  'm4a',
  'aac',
  'ogg',
  'oga',
  'opus',
  'flac',
  'aiff',
  'aif',
  'wma',
  'm4r',
  'ac3',
  'amr',
  'weba',
]);
const IMAGE_EXTS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'avif',
  'bmp',
  'gif',
  'ico',
  'svg',
  'tiff',
  'tif',
  'tga',
  'ppm',
  'psd',
  'heic',
  'heif',
  'jfif',
]);
const EXOTIC_IMAGE_EXTS = new Set(['tiff', 'tif', 'tga', 'ppm', 'psd', 'heic', 'heif']);
const ANIMATED_IMAGE_EXTS = new Set(['gif', 'webp']);
const SUBTITLE_EXTS = new Set(['srt', 'vtt', 'ass', 'ssa', 'lrc', 'sbv']);
const OFFICE_DOC_EXTS = new Set(['docx', 'doc', 'pptx', 'ppt', 'xlsx', 'xls', 'odt', 'ods', 'odp', 'rtf']);
const DATA_EXTS = new Set([
  'json',
  'jsonl',
  'ndjson',
  'csv',
  'tsv',
  'yaml',
  'yml',
  'xml',
  'toml',
  'ini',
  'cfg',
  'conf',
  'md',
  'markdown',
  'html',
  'htm',
  'txt',
  'log',
  'rtf',
  'docx',
  'doc',
  'pptx',
  'xlsx',
  'odt',
]);

export function getFileExtension(filename: string): string {
  const clean = filename.trim().split('/').pop()?.split('\\').pop() || '';
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === clean.length - 1) return '';
  const ext = clean.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (ext === 'jpeg' || ext === 'jfif') return 'jpg';
  if (ext === 'yml') return 'yaml';
  if (ext === 'markdown') return 'md';
  if (ext === 'htm') return 'html';
  if (ext === 'tif') return 'tiff';
  if (ext === 'ndjson') return 'jsonl';
  return ext;
}

export function stripFileExtension(filename: string): string {
  const base = filename.trim().split('/').pop()?.split('\\').pop() || 'file';
  const dotIdx = base.lastIndexOf('.');
  return dotIdx > 0 ? base.slice(0, dotIdx) : base;
}

export function detectFileCategory(file: Pick<File, 'name' | 'type'>): ConverterCategory {
  const ext = getFileExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  if (VIDEO_EXTS.has(ext) || mime.startsWith('video/')) return 'video';
  if (AUDIO_EXTS.has(ext) || mime.startsWith('audio/')) return 'audio';
  if (
    SUBTITLE_EXTS.has(ext) ||
    DATA_EXTS.has(ext) ||
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml'
  ) {
    return 'subtitle_data';
  }
  if (IMAGE_EXTS.has(ext) || mime.startsWith('image/')) return 'image';
  return 'subtitle_data';
}

export function isSubtitleExtension(ext: string): boolean {
  return SUBTITLE_EXTS.has(ext.toLowerCase());
}

export function isOfficeExtension(ext: string): boolean {
  return OFFICE_DOC_EXTS.has(ext.toLowerCase());
}

export function isExoticImageExtension(ext: string): boolean {
  return EXOTIC_IMAGE_EXTS.has(ext.toLowerCase());
}

export function isAnimatedImageExtension(ext: string): boolean {
  return ANIMATED_IMAGE_EXTS.has(ext.toLowerCase());
}

/**
 * Parses seconds or timecode string (`90`, `1:30`, `01:02:03.5`) into non-negative seconds.
 */
export function parseTimecodeToSec(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  const s = String(raw).trim();
  if (!s) return null;
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const val = Number(s);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }
  const parts = s.split(':').map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (nums.length === 2) {
    return nums[0] * 60 + nums[1];
  }
  return nums[0] * 3600 + nums[1] * 60 + nums[2];
}

export function formatDurationClock(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return '--:--';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function getCategoryLabelAr(cat: ConverterCategory): string {
  switch (cat) {
    case 'video':
      return 'فيديو';
    case 'audio':
      return 'صوت';
    case 'image':
      return 'صورة';
    case 'subtitle_data':
      return 'ترجمة وبيانات';
  }
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 1 : 2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatSavingsPercent(originalBytes: number, outputBytes: number): {
  label: string;
  reduced: boolean;
} {
  if (!originalBytes || !outputBytes) {
    return { label: '0%', reduced: false };
  }
  const diffPct = ((originalBytes - outputBytes) / originalBytes) * 100;
  if (Math.abs(diffPct) < 0.5) {
    return { label: '0%', reduced: false };
  }
  if (diffPct > 0) {
    return { label: `-${Math.round(diffPct)}%`, reduced: true };
  }
  return { label: `+${Math.round(Math.abs(diffPct))}%`, reduced: false };
}

export function suggestDefaultSubtitleDataTarget(ext: string): SubtitleDataTargetFormat {
  const e = ext.toLowerCase();
  if (e === 'srt') return 'vtt';
  if (e === 'vtt') return 'srt';
  if (e === 'ass' || e === 'ssa') return 'srt';
  if (e === 'lrc' || e === 'sbv') return 'srt';
  if (e === 'json') return 'csv';
  if (e === 'jsonl') return 'json';
  if (e === 'csv') return 'json';
  if (e === 'tsv') return 'csv';
  if (e === 'yaml' || e === 'yml') return 'json';
  if (e === 'xml') return 'json';
  if (e === 'toml' || e === 'ini') return 'json';
  if (e === 'md' || e === 'markdown') return 'html';
  if (e === 'html' || e === 'htm') return 'md';
  if (isOfficeExtension(e)) return 'pdf';
  return 'json';
}
