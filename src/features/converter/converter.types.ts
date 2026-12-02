/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Domain types, format matrix, category detection, and formatting helpers
 * for NL Converter Studio (`/NL/converter`).
 */

export type ConverterCategory = 'video' | 'audio' | 'image' | 'subtitle_data';

export type VideoTargetFormat =
  | 'mp4'
  | 'mp4_whatsapp'
  | 'webm'
  | 'mov'
  | 'mkv'
  | 'avi'
  | 'gif'
  | 'mp3'
  | 'wav'
  | 'm4a'
  | 'ogg'
  | 'opus'
  | 'flac'
  | 'frames_png'
  | 'frames_jpg';

export type AudioTargetFormat = 'mp3' | 'wav' | 'm4a' | 'ogg' | 'opus' | 'flac' | 'aiff';

export type ImageTargetFormat = 'png' | 'jpg' | 'webp' | 'avif' | 'bmp' | 'ico' | 'pdf';

export type SubtitleDataTargetFormat =
  | 'srt'
  | 'vtt'
  | 'ass'
  | 'lrc'
  | 'txt'
  | 'json'
  | 'csv'
  | 'tsv'
  | 'yaml'
  | 'md'
  | 'html';

export type AnyTargetFormat =
  | VideoTargetFormat
  | AudioTargetFormat
  | ImageTargetFormat
  | SubtitleDataTargetFormat;

export interface VideoConversionOptions {
  target: VideoTargetFormat;
  resolution: 'original' | '1080p' | '720p' | '480p';
  quality: 'high' | 'balanced' | 'compact';
  fps: 'original' | 60 | 30 | 24 | 15;
  trimStartSec: string;
  trimEndSec: string;
  muteAudio: boolean;
  rotateDeg: 0 | 90 | 180 | 270;
  frameMode: '1fps' | 'keyframes';
}

export interface AudioConversionOptions {
  target: AudioTargetFormat;
  bitrateKbps: 64 | 128 | 192 | 256 | 320;
  sampleRate: 16000 | 22050 | 44100 | 48000;
  channels: 'stereo' | 'mono';
  trimStartSec: string;
  trimEndSec: string;
  normalizeLoudness: boolean;
  speed: number;
}

export interface ImageConversionOptions {
  target: ImageTargetFormat;
  qualityPercent: number; // 10 - 100
  maxWidth: string;
  maxHeight: string;
  cropAspect: 'none' | '1:1' | '16:9' | '9:16';
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  grayscale: boolean;
  mergeImagesIntoSinglePdf: boolean;
}

export interface SubtitleDataConversionOptions {
  target: SubtitleDataTargetFormat;
  timeShiftMs: number;
  prettyPrint: boolean;
}

export type ConverterProgressStage =
  | 'loading_engine'
  | 'reading'
  | 'converting'
  | 'done';

export interface ConverterStageUpdate {
  stage: ConverterProgressStage;
  percent: number;
  detail?: string;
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
  status: 'pending' | 'processing' | 'done' | 'error';
  progress: number;
  stage?: ConverterProgressStage;
  stageDetail?: string;
  startedAtMs?: number;
  noticeMessage?: string;
  errorMessage?: string;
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
  cropAspect: 'none' | '1:1' | '16:9' | '9:16';
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  grayscale: boolean;
  mergePdf?: boolean;
}

export interface ConvertAiDataPipeline {
  targetFormat: SubtitleDataTargetFormat;
  timeShiftMs: number;
  prettyPrint: boolean;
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
  { id: 'mp4', label: 'MP4', hint: 'H.264 / AAC', group: 'فيديو' },
  { id: 'mp4_whatsapp', label: 'MP4 خفيف', hint: 'مضغوط للواتساب وتيليغرام', group: 'فيديو' },
  { id: 'webm', label: 'WebM', hint: 'VP8 Realtime / Opus', group: 'فيديو' },
  { id: 'mov', label: 'MOV', hint: 'QuickTime', group: 'فيديو' },
  { id: 'mkv', label: 'MKV', hint: 'Matroska', group: 'فيديو' },
  { id: 'avi', label: 'AVI', hint: 'Classic Video', group: 'فيديو' },
  { id: 'gif', label: 'GIF', hint: 'ألوان مضاعفة عالية الجودة', group: 'فيديو' },
  { id: 'mp3', label: 'MP3', hint: 'استخراج صوت', group: 'صوت من الفيديو' },
  { id: 'wav', label: 'WAV', hint: 'صوت خام PCM', group: 'صوت من الفيديو' },
  { id: 'm4a', label: 'M4A', hint: 'AAC Audio', group: 'صوت من الفيديو' },
  { id: 'ogg', label: 'OGG', hint: 'Vorbis', group: 'صوت من الفيديو' },
  { id: 'opus', label: 'OPUS', hint: 'Opus', group: 'صوت من الفيديو' },
  { id: 'flac', label: 'FLAC', hint: 'بدون فقدان', group: 'صوت من الفيديو' },
  { id: 'frames_png', label: 'PNG ZIP', hint: 'استخراج إطارات شفافة', group: 'إطارات' },
  { id: 'frames_jpg', label: 'JPG ZIP', hint: 'استخراج إطارات مضغوطة', group: 'إطارات' },
];

export const AUDIO_TARGET_OPTIONS: FormatOptionDescriptor<AudioTargetFormat>[] = [
  { id: 'mp3', label: 'MP3', hint: 'متوافق مع الجميع' },
  { id: 'wav', label: 'WAV', hint: 'PCM بدون ضغط' },
  { id: 'm4a', label: 'M4A', hint: 'AAC Audio' },
  { id: 'ogg', label: 'OGG', hint: 'Vorbis' },
  { id: 'opus', label: 'OPUS', hint: 'كفاءة عالية' },
  { id: 'flac', label: 'FLAC', hint: 'بدون فقدان' },
  { id: 'aiff', label: 'AIFF', hint: 'Apple PCM' },
];

export const IMAGE_TARGET_OPTIONS: FormatOptionDescriptor<ImageTargetFormat>[] = [
  { id: 'webp', label: 'WebP', hint: 'أصغر حجم للويب' },
  { id: 'png', label: 'PNG', hint: 'جودة كاملة وشفافية' },
  { id: 'jpg', label: 'JPG', hint: 'خفيف للتصوير' },
  { id: 'avif', label: 'AVIF', hint: 'ضغط فائق' },
  { id: 'bmp', label: 'BMP', hint: 'خريطة نقطية خام' },
  { id: 'ico', label: 'ICO', hint: 'أيقونة 32/64/256px' },
  { id: 'pdf', label: 'PDF', hint: 'مستند أو دمج الكل' },
];

export const SUBTITLE_FORMAT_IDS: SubtitleDataTargetFormat[] = ['srt', 'vtt', 'ass', 'lrc', 'txt'];
export const DATA_FORMAT_IDS: SubtitleDataTargetFormat[] = ['json', 'csv', 'tsv', 'yaml', 'md', 'html', 'txt'];

export const DEFAULT_VIDEO_OPTIONS: VideoConversionOptions = {
  target: 'mp4',
  resolution: 'original',
  quality: 'balanced',
  fps: 'original',
  trimStartSec: '',
  trimEndSec: '',
  muteAudio: false,
  rotateDeg: 0,
  frameMode: '1fps',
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
};

export const DEFAULT_IMAGE_OPTIONS: ImageConversionOptions = {
  target: 'webp',
  qualityPercent: 88,
  maxWidth: '',
  maxHeight: '',
  cropAspect: 'none',
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  grayscale: false,
  mergeImagesIntoSinglePdf: true,
};

export const DEFAULT_SUBTITLE_DATA_OPTIONS: SubtitleDataConversionOptions = {
  target: 'vtt',
  timeShiftMs: 0,
  prettyPrint: true,
};

const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'flv', 'mpeg', 'mpg', '3gp', 'ts']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'flac', 'aiff', 'aif', 'wma']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif', 'bmp', 'gif', 'ico', 'svg', 'tiff', 'tif']);
const SUBTITLE_EXTS = new Set(['srt', 'vtt', 'ass', 'ssa', 'lrc', 'sbv']);
const DATA_EXTS = new Set(['json', 'csv', 'tsv', 'yaml', 'yml', 'md', 'markdown', 'html', 'htm', 'txt', 'log']);

export function getFileExtension(filename: string): string {
  const clean = filename.trim().split('/').pop()?.split('\\').pop() || '';
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === clean.length - 1) return '';
  const ext = clean.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (ext === 'jpeg') return 'jpg';
  if (ext === 'yml') return 'yaml';
  if (ext === 'markdown') return 'md';
  if (ext === 'htm') return 'html';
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

  // GIF behaves as image unless user explicitly runs video/FFmpeg AI flow; canvas handles static or FFmpeg handles animated.
  if (VIDEO_EXTS.has(ext) || mime.startsWith('video/')) return 'video';
  if (AUDIO_EXTS.has(ext) || mime.startsWith('audio/')) return 'audio';
  if (SUBTITLE_EXTS.has(ext) || DATA_EXTS.has(ext) || mime.startsWith('text/') || mime === 'application/json') {
    return 'subtitle_data';
  }
  if (IMAGE_EXTS.has(ext) || mime.startsWith('image/')) return 'image';
  return 'subtitle_data';
}

export function isSubtitleExtension(ext: string): boolean {
  return SUBTITLE_EXTS.has(ext.toLowerCase());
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
  if (e === 'lrc') return 'srt';
  if (e === 'json') return 'csv';
  if (e === 'csv') return 'json';
  if (e === 'tsv') return 'csv';
  if (e === 'yaml' || e === 'yml') return 'json';
  if (e === 'md' || e === 'markdown') return 'html';
  if (e === 'html' || e === 'htm') return 'md';
  return 'json';
}
