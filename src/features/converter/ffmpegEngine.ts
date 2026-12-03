/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bulletproof multi-mirror FFmpeg.wasm v0.12 engine with:
 * - Self-contained same-origin Blob module worker (no cross-origin relative import hangs)
 * - Primary + secondary CDN mirror auto-failover with 35s load timeout & health probe
 * - Zero-copy WORKERFS file mounting with automatic MEMFS fallback
 * - Real-time stderr telemetry & smoothed EMA ETA calculator
 * - Explicit stream mapping, CFR FPS conversion, 10-bit/HDR/odd-dimension safety
 * - Diagnostic stderr self-healing retry matrix & WASM trap auto-reboot
 */

import {
  AudioConversionOptions,
  AudioTargetFormat,
  ConverterEngineMode,
  ConverterStageUpdate,
  VideoConversionOptions,
  VideoTargetFormat,
  parseTimecodeToSec,
  stripFileExtension,
} from './converter.types';
import { diagnoseFfmpegStderr } from './converterDiagnostics';
import { resolveFfmpegArgs, sanitizeFfmpegArgs } from './ffmpegSanitizer';
import { buildZipBlob, ZipEntryInput } from '../sub/zipBuilder';

interface FfmpegInstance {
  loaded?: boolean;
  on: (event: string, cb: (data: any) => void) => void;
  off?: (event: string, cb: (data: any) => void) => void;
  load: (config?: Record<string, string>) => Promise<boolean>;
  exec: (args: string[], timeout?: number) => Promise<number>;
  writeFile: (path: string, data: Uint8Array | string) => Promise<boolean>;
  readFile: (path: string) => Promise<Uint8Array | string>;
  deleteFile: (path: string) => Promise<boolean>;
  createDir?: (path: string) => Promise<boolean>;
  deleteDir?: (path: string) => Promise<boolean>;
  mount?: (fsType: string, options: Record<string, unknown>, mountPoint: string) => Promise<boolean>;
  unmount?: (mountPoint: string) => Promise<boolean>;
  listDir?: (path: string) => Promise<Array<{ name: string; isDir: boolean }>>;
  terminate?: () => void;
}

interface CdnMirrorConfig {
  id: string;
  labelAr: string;
  ffmpegEsmBase: string;
  coreEsmBase: string;
}

const FFMPEG_CDN_MIRRORS: CdnMirrorConfig[] = [
  {
    id: 'mirror-primary',
    labelAr: 'المخدم الأساسي',
    ffmpegEsmBase: 'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm',
    coreEsmBase: 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm',
  },
  {
    id: 'mirror-secondary',
    labelAr: 'المخدم الاحتياطي',
    ffmpegEsmBase: 'https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/esm',
    coreEsmBase: 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm',
  },
];

const FFMPEG_LOAD_TIMEOUT_MS = 35_000;
const FFMPEG_PROBE_TIMEOUT_MS = 10_000;
const FFMPEG_FETCH_TIMEOUT_MS = 25_000;

let sharedFfmpeg: FfmpegInstance | null = null;
let loadPromise: Promise<FfmpegInstance> | null = null;
let activeBlobUrls: string[] = [];
let execLock: Promise<unknown> = Promise.resolve();
let activeRunAborted = false;

export interface ParsedFfmpegTelemetryLine {
  frame?: number;
  fps?: number;
  timeSec?: number;
  speedX?: number;
  sizeKb?: number;
  durationSec?: number;
}

/**
 * Parses a single FFmpeg stderr log line for frame, fps, time, speed, size, or Duration.
 */
export function parseFfmpegProgressLine(line: string): ParsedFfmpegTelemetryLine | null {
  if (!line || typeof line !== 'string') return null;
  const out: ParsedFfmpegTelemetryLine = {};
  let matched = false;

  const durMatch = /Duration:\s*(\d{1,3}):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(line);
  if (durMatch) {
    out.durationSec =
      Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
    matched = true;
  }

  const timeMatch = /time=\s*(\d{1,3}):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(line);
  if (timeMatch) {
    out.timeSec =
      Number(timeMatch[1]) * 3600 + Number(timeMatch[2]) * 60 + Number(timeMatch[3]);
    matched = true;
  }

  const frameMatch = /frame=\s*(\d+)/.exec(line);
  if (frameMatch) {
    out.frame = Number(frameMatch[1]);
    matched = true;
  }

  const fpsMatch = /fps=\s*(\d+(?:\.\d+)?)/.exec(line);
  if (fpsMatch) {
    const val = Number(fpsMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      out.fps = Math.round(val * 10) / 10;
      matched = true;
    }
  }

  const speedMatch = /speed=\s*(\d+(?:\.\d+)?)x/.exec(line);
  if (speedMatch) {
    const val = Number(speedMatch[1]);
    if (Number.isFinite(val) && val > 0) {
      out.speedX = Math.round(val * 100) / 100;
      matched = true;
    }
  }

  const sizeMatch = /size=\s*(\d+)\s*kB/i.exec(line);
  if (sizeMatch) {
    out.sizeKb = Number(sizeMatch[1]);
    matched = true;
  }

  return matched ? out : null;
}

function revokeTrackedBlobs(): void {
  for (const url of activeBlobUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
  activeBlobUrls = [];
}

function trackBlobUrl(blob: Blob): string {
  const url = URL.createObjectURL(blob);
  activeBlobUrls.push(url);
  return url;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), ms);
      }),
    ]);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

async function fetchWithTimeout(url: string, timeoutMs = FFMPEG_FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextBlobUrl(url: string, mime = 'text/javascript'): Promise<string> {
  const res = await fetchWithTimeout(url);
  const text = await res.text();
  return trackBlobUrl(new Blob([text], { type: mime }));
}

async function fetchBinaryBlobUrl(url: string, mime: string): Promise<string> {
  const res = await fetchWithTimeout(url);
  const buf = await res.arrayBuffer();
  return trackBlobUrl(new Blob([buf], { type: mime }));
}

/**
 * Builds a completely self-contained same-origin Blob module worker by fetching
 * `const.js`, `errors.js`, and `worker.js` from the active mirror and rewriting
 * relative `./const.js` and `./errors.js` specifiers to same-origin Blob URLs.
 * This fixes cross-origin module worker hangs across Chromium, Firefox, and Safari.
 */
async function buildSelfContainedWorkerBlobUrl(mirror: CdnMirrorConfig): Promise<string> {
  const [constText, errorsText, workerText] = await Promise.all([
    fetchWithTimeout(`${mirror.ffmpegEsmBase}/const.js`).then((r) => r.text()),
    fetchWithTimeout(`${mirror.ffmpegEsmBase}/errors.js`).then((r) => r.text()),
    fetchWithTimeout(`${mirror.ffmpegEsmBase}/worker.js`).then((r) => r.text()),
  ]);

  const constBlobUrl = trackBlobUrl(new Blob([constText], { type: 'text/javascript' }));
  const errorsBlobUrl = trackBlobUrl(new Blob([errorsText], { type: 'text/javascript' }));

  const rewrittenWorker = workerText
    .replace(/from\s+["']\.\/const\.js["']/g, `from "${constBlobUrl}"`)
    .replace(/from\s+["']\.\/errors\.js["']/g, `from "${errorsBlobUrl}"`)
    .replace(/import\s+["']\.\/const\.js["']/g, `import "${constBlobUrl}"`)
    .replace(/import\s+["']\.\/errors\.js["']/g, `import "${errorsBlobUrl}"`);

  return trackBlobUrl(new Blob([rewrittenWorker], { type: 'text/javascript' }));
}

async function importFfmpegClassFromMirror(mirror: CdnMirrorConfig): Promise<new () => FfmpegInstance> {
  const modUrl = `${mirror.ffmpegEsmBase}/index.js`;
  const mod = (await withTimeout(
    import(/* @vite-ignore */ modUrl),
    FFMPEG_FETCH_TIMEOUT_MS,
    'انتهت مهلة تحميل وحدة المحرك.',
  )) as { FFmpeg?: new () => FfmpegInstance };
  if (!mod || typeof mod.FFmpeg !== 'function') {
    throw new Error('تعذر تهيئة واجهة المحرك.');
  }
  return mod.FFmpeg;
}

export function resetFfmpegEngine(): void {
  if (sharedFfmpeg) {
    try {
      sharedFfmpeg.terminate?.();
    } catch {
      // ignore
    }
  }
  sharedFfmpeg = null;
  loadPromise = null;
  revokeTrackedBlobs();
}

export function abortActiveFfmpegRun(): void {
  activeRunAborted = true;
  resetFfmpegEngine();
}

export async function ensureFfmpegLoaded(
  onProgress?: (update: ConverterStageUpdate) => void,
): Promise<FfmpegInstance> {
  if (sharedFfmpeg?.loaded) {
    return sharedFfmpeg;
  }
  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = (async () => {
    const errors: string[] = [];

    for (let mIdx = 0; mIdx < FFMPEG_CDN_MIRRORS.length; mIdx++) {
      const mirror = FFMPEG_CDN_MIRRORS[mIdx];
      let instance: FfmpegInstance | null = null;
      revokeTrackedBlobs();

      try {
        onProgress?.({
          stage: 'loading_engine',
          percent: mIdx === 0 ? 4 : 6,
          detail:
            mIdx === 0
              ? 'جاري تجهيز محرك التحويل عالي الأداء...'
              : 'جاري التبديل تلقائياً إلى الخادم الاحتياطي لمحرك التحويل...',
        });

        const FFmpegCtor = await importFfmpegClassFromMirror(mirror);
        instance = new FFmpegCtor();

        onProgress?.({
          stage: 'loading_engine',
          percent: 8,
          detail: 'جاري تنزيل نواة المعالجة الآمنة (~31 MB، تُحفظ مؤقتاً)...',
        });

        const directWasmUrl = `${mirror.coreEsmBase}/ffmpeg-core.wasm`;
        const [classWorkerURL, coreURL, blobWasmUrl] = await Promise.all([
          buildSelfContainedWorkerBlobUrl(mirror),
          fetchTextBlobUrl(`${mirror.coreEsmBase}/ffmpeg-core.js`, 'text/javascript'),
          fetchBinaryBlobUrl(directWasmUrl, 'application/wasm').catch(() => null),
        ]);

        onProgress?.({
          stage: 'loading_engine',
          percent: 12,
          detail: 'جاري تهيئة بيئة المعالجة المعزولة...',
        });

        const wasmCandidates = blobWasmUrl ? [blobWasmUrl, directWasmUrl] : [directWasmUrl];
        let loadedOk = false;
        let lastLoadErr: unknown = null;

        for (let wIdx = 0; wIdx < wasmCandidates.length; wIdx++) {
          if (wIdx > 0) {
            try {
              instance?.terminate?.();
            } catch {
              // ignore
            }
            instance = new FFmpegCtor();
          }
          try {
            await withTimeout(
              instance.load({ coreURL, wasmURL: wasmCandidates[wIdx], classWorkerURL }),
              FFMPEG_LOAD_TIMEOUT_MS,
              `انتهت مهلة تشغيل محرك التحويل (${mirror.labelAr}).`,
            );
            loadedOk = true;
            break;
          } catch (loadErr) {
            lastLoadErr = loadErr;
          }
        }

        if (!loadedOk) {
          throw lastLoadErr instanceof Error
            ? lastLoadErr
            : new Error(String(lastLoadErr || 'فشل تحميل نواة المعالجة.'));
        }

        // Post-load health probe to confirm the worker thread is responsive
        const probeCode = await withTimeout(
          instance.exec(['-version']),
          FFMPEG_PROBE_TIMEOUT_MS,
          `لم يستجب محرك التحويل لفحص الجاهزية (${mirror.labelAr}).`,
        );
        if (probeCode !== 0) {
          throw new Error(`فشل فحص الجاهزية (رمز ${probeCode}).`);
        }

        sharedFfmpeg = instance;
        return instance;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${mirror.id}: ${msg}`);
        try {
          instance?.terminate?.();
        } catch {
          // ignore
        }
        revokeTrackedBlobs();
      }
    }

    loadPromise = null;
    sharedFfmpeg = null;
    throw new Error(`فشل تحميل محرك التحويل من جميع المصادر (${errors.join(' | ')})`);
  })();

  return loadPromise;
}

function withFfmpegLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = execLock.then(fn, fn);
  execLock = next.catch(() => undefined);
  return next;
}

function getSafeExt(name: string, fallback = 'bin'): string {
  const ext = name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || fallback;
  return ext || fallback;
}

/**
 * Mounts input file zero-copy via WORKERFS when supported, falling back cleanly
 * to MEMFS `writeFile`. Uses a metadata-only File wrapper so filenames with
 * spaces or Arabic characters never break FFmpeg or sanitizer validation.
 */
async function withMountedInputFile<T>(
  ffmpeg: FfmpegInstance,
  file: File,
  runId: string,
  onProgress: ((u: ConverterStageUpdate) => void) | undefined,
  fn: (inputPath: string, engineMode: ConverterEngineMode) => Promise<T>,
): Promise<T> {
  const safeExt = getSafeExt(file.name, 'bin');
  const safeFlatName = `in_${runId}.${safeExt}`;
  const mountDir = `/work_${runId}`;

  let usedWorkerFs = false;

  if (
    typeof ffmpeg.createDir === 'function' &&
    typeof ffmpeg.mount === 'function' &&
    typeof ffmpeg.unmount === 'function'
  ) {
    try {
      onProgress?.({
        stage: 'mounting',
        percent: 16,
        detail: 'جاري ربط الملف مباشرة بدون نسخه في الذاكرة (WORKERFS)...',
        telemetry: { engineMode: 'workerfs' },
      });
      await ffmpeg.createDir(mountDir);
      const wrappedFile =
        typeof File === 'function'
          ? new File([file], safeFlatName, {
              type: file.type || 'application/octet-stream',
              lastModified: file.lastModified || Date.now(),
            })
          : file;
      await ffmpeg.mount('WORKERFS', { files: [wrappedFile] }, mountDir);
      usedWorkerFs = true;
      const mountedPath = `${mountDir}/${wrappedFile.name}`;
      return await fn(mountedPath, 'workerfs');
    } catch {
      // Clean up partial mount and fall back seamlessly to MEMFS
      try {
        await ffmpeg.unmount?.(mountDir);
      } catch {
        // ignore
      }
      try {
        await ffmpeg.deleteDir?.(mountDir);
      } catch {
        // ignore
      }
      usedWorkerFs = false;
    } finally {
      if (usedWorkerFs) {
        try {
          await ffmpeg.unmount?.(mountDir);
        } catch {
          // ignore
        }
        try {
          await ffmpeg.deleteDir?.(mountDir);
        } catch {
          // ignore
        }
      }
    }
  }

  onProgress?.({
    stage: 'reading',
    percent: 16,
    detail: 'جاري تجهيز الملف داخل ذاكرة المعالج...',
    telemetry: { engineMode: 'memfs' },
  });
  const inputBytes = new Uint8Array(await file.arrayBuffer());
  await ffmpeg.writeFile(safeFlatName, inputBytes);
  try {
    return await fn(safeFlatName, 'memfs');
  } finally {
    try {
      await ffmpeg.deleteFile(safeFlatName);
    } catch {
      // ignore
    }
  }
}

export function buildAtempoChain(speed: number): string[] {
  const clamped = Math.max(0.25, Math.min(4, Number.isFinite(speed) ? speed : 1));
  if (Math.abs(clamped - 1) < 0.01) return [];
  const filters: string[] = [];
  let rem = clamped;
  while (rem >= 1.999) {
    filters.push('atempo=2.0');
    rem /= 2;
  }
  while (rem <= 0.501) {
    filters.push('atempo=0.5');
    rem /= 0.5;
  }
  if (Math.abs(rem - 1) >= 0.01) {
    filters.push(`atempo=${rem.toFixed(3)}`);
  }
  return filters;
}

export function getOutputExtForVideoTarget(target: VideoTargetFormat): string {
  if (target === 'mp4_whatsapp') return 'mp4';
  if (target === 'webm_vp9') return 'webm';
  if (target === 'webp_anim') return 'webp';
  if (target === 'frames_png' || target === 'frames_jpg' || target === 'frames_webp') return 'zip';
  return target;
}

export function getOutputExtForAudioTarget(target: AudioTargetFormat): string {
  if (target === 'wav_24') return 'wav';
  if (target === 'webm_audio') return 'webm';
  return target;
}

export function getMimeForExtension(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'mkv':
      return 'video/x-matroska';
    case 'avi':
      return 'video/x-msvideo';
    case 'flv':
      return 'video/x-flv';
    case 'mpeg':
      return 'video/mpeg';
    case '3gp':
      return 'video/3gpp';
    case 'ts':
      return 'video/mp2t';
    case 'ogv':
      return 'video/ogg';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'm4a':
    case 'm4r':
      return 'audio/mp4';
    case 'aac':
      return 'audio/aac';
    case 'ogg':
      return 'audio/ogg';
    case 'opus':
      return 'audio/opus';
    case 'flac':
      return 'audio/flac';
    case 'aiff':
      return 'audio/aiff';
    case 'ac3':
      return 'audio/ac3';
    case 'wma':
      return 'audio/x-ms-wma';
    case 'zip':
      return 'application/zip';
    default:
      return 'application/octet-stream';
  }
}

function getScaleFilterForVideo(options: VideoConversionOptions): string | null {
  if (options.resolution === '2160p') return "scale='min(3840,iw)':-2";
  if (options.resolution === '1440p') return "scale='min(2560,iw)':-2";
  if (options.resolution === '1080p') return "scale='min(1920,iw)':-2";
  if (options.resolution === '720p') return "scale='min(1280,iw)':-2";
  if (options.resolution === '480p') return "scale='min(854,iw)':-2";
  if (options.resolution === '360p') return "scale='min(640,iw)':-2";
  if (options.resolution === 'custom') {
    const w = Math.max(64, Math.min(7680, Math.round(Number(options.customWidth) || 0)));
    const h = Math.max(64, Math.min(4320, Math.round(Number(options.customHeight) || 0)));
    if (w >= 64 && h >= 64) {
      return `scale=${Math.floor(w / 2) * 2}:${Math.floor(h / 2) * 2}`;
    }
    if (w >= 64) return `scale=${Math.floor(w / 2) * 2}:-2`;
    if (h >= 64) return `scale=-2:${Math.floor(h / 2) * 2}`;
  }
  return null;
}

function resolveVideoTargetFps(options: VideoConversionOptions): number | null {
  if (options.fps === 'original') return null;
  if (options.fps === 'custom') {
    const parsed = Number(options.customFps);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 120) {
      return Math.round(parsed * 100) / 100;
    }
    return null;
  }
  return typeof options.fps === 'number' && options.fps > 0 ? options.fps : null;
}

function isVideoToAudioTarget(target: VideoTargetFormat): boolean {
  return ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'flac', 'aiff', 'm4r'].includes(target);
}

/**
 * Determines whether a zero-transcode stream copy (fast remux) is safe and desired.
 * - Never runs when `reencodeMode === 'force_reencode'` or when any video/audio edit is active.
 * - In `'auto'` mode, runs across compatible containers (`mov -> mp4`, `mkv -> mp4`, etc.)
 *   at default `'balanced'` quality, while `mp4 -> mp4` performs a real re-encode.
 * - In `'fast_remux'` mode, explicitly permits stream copy on compatible containers.
 */
export function canFastRemuxVideo(sourceExt: string, options: VideoConversionOptions): boolean {
  if (options.reencodeMode === 'force_reencode') return false;
  if (
    options.resolution !== 'original' ||
    options.fps !== 'original' ||
    options.rotateDeg !== 0 ||
    options.flipH ||
    options.flipV ||
    Math.abs((options.speed ?? 1) - 1) > 0.01 ||
    options.muteAudio ||
    options.stripMetadata ||
    options.trimStartSec.trim() !== '' ||
    options.trimEndSec.trim() !== '' ||
    (options.customBitrateKbps && options.customBitrateKbps.trim() !== '')
  ) {
    return false;
  }

  const src = sourceExt.toLowerCase();
  const target = options.target;
  const h264Containers = new Set(['mp4', 'mov', 'mkv', 'm4v', 'ts', 'mts', 'm2ts']);

  if (options.reencodeMode === 'fast_remux') {
    if (h264Containers.has(src) && (target === 'mp4' || target === 'mov' || target === 'mkv' || target === 'ts')) {
      return true;
    }
    if (src === 'webm' && (target === 'webm' || target === 'mkv')) {
      return true;
    }
    return false;
  }

  // Auto mode: fast remux only across DIFFERENT compatible containers at balanced quality
  if (options.quality !== 'balanced') return false;
  if (src === target) return false;
  if (h264Containers.has(src) && (target === 'mp4' || target === 'mov' || target === 'mkv')) {
    return true;
  }
  return false;
}

export function buildFastRemuxArgs(target: 'mp4' | 'mov' | 'mkv' | 'ts' | 'webm'): string[] {
  const args: string[] = [
    '-y',
    '-fflags',
    '+genpts',
    '-i',
    '{{INPUT}}',
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-sn',
    '-dn',
    '-c',
    'copy',
    '-max_muxing_queue_size',
    '1024',
  ];
  if (target === 'mp4' || target === 'mov') {
    args.push('-movflags', '+faststart');
  }
  if (target === 'ts') {
    args.push('-f', 'mpegts');
  }
  args.push('{{OUTPUT}}');
  return sanitizeFfmpegArgs(args);
}

function getH264Crf(quality: VideoConversionOptions['quality'], isWhatsapp = false): string {
  if (isWhatsapp) return '30';
  switch (quality) {
    case 'lossless_near':
      return '17';
    case 'high':
      return '20';
    case 'compact':
      return '29';
    case 'tiny':
      return '34';
    default:
      return '24';
  }
}

export function buildVideoFfmpegArgs(options: VideoConversionOptions): {
  args: string[];
  outputExt: string;
} {
  const outputExt = getOutputExtForVideoTarget(options.target);
  const args: string[] = ['-y', '-fflags', '+genpts'];

  const startSec = parseTimecodeToSec(options.trimStartSec);
  const endSec = parseTimecodeToSec(options.trimEndSec);
  if (startSec !== null && startSec > 0) {
    args.push('-ss', String(startSec));
  }
  args.push('-i', '{{INPUT}}');
  if (endSec !== null && (startSec === null || endSec > startSec)) {
    const dur = startSec !== null ? endSec - startSec : endSec;
    if (dur > 0.05) {
      args.push('-t', String(Number(dur.toFixed(3))));
    }
  }

  const audioBitrate = `${options.audioBitrateKbps || 128}k`;
  const speed = Math.max(0.25, Math.min(4, Number.isFinite(options.speed) ? options.speed : 1));
  const atempoFilters = buildAtempoChain(speed);

  // Video -> Audio extraction targets
  if (isVideoToAudioTarget(options.target)) {
    args.push('-vn', '-sn', '-dn');
    if (atempoFilters.length > 0) {
      args.push('-af', atempoFilters.join(','));
    }
    if (options.stripMetadata) {
      args.push('-map_metadata', '-1');
    }
    if (options.target === 'mp3') {
      args.push('-c:a', 'libmp3lame', '-b:a', audioBitrate);
    } else if (options.target === 'wav') {
      args.push('-c:a', 'pcm_s16le', '-ar', '44100');
    } else if (options.target === 'm4a') {
      args.push('-c:a', 'aac', '-b:a', audioBitrate);
    } else if (options.target === 'aac') {
      args.push('-c:a', 'aac', '-b:a', audioBitrate, '-f', 'adts');
    } else if (options.target === 'ogg') {
      args.push('-c:a', 'libvorbis', '-q:a', '5');
    } else if (options.target === 'opus') {
      args.push('-c:a', 'libopus', '-b:a', audioBitrate, '-ar', '48000', '-ac', '2');
    } else if (options.target === 'flac') {
      args.push('-c:a', 'flac');
    } else if (options.target === 'aiff') {
      args.push('-c:a', 'pcm_s16be', '-ar', '44100');
    } else if (options.target === 'm4r') {
      if (endSec === null) {
        args.push('-t', '30');
      }
      args.push('-c:a', 'aac', '-b:a', audioBitrate, '-f', 'ipod');
    }
    args.push('{{OUTPUT}}');
    return { args: sanitizeFfmpegArgs(args), outputExt };
  }

  // Animated GIF target (palettegen + paletteuse)
  if (options.target === 'gif') {
    const gifFps = resolveVideoTargetFps(options) ?? 12;
    const widthLimit =
      options.resolution === '480p' || options.resolution === '360p'
        ? 360
        : options.resolution === '720p'
          ? 540
          : options.resolution === '1080p'
            ? 640
            : 480;
    const pre: string[] = [];
    if (Math.abs(speed - 1) >= 0.01) {
      pre.push(`setpts=${(1 / speed).toFixed(4)}*PTS`);
    }
    if (options.rotateDeg === 90) pre.push('transpose=1');
    else if (options.rotateDeg === 180) pre.push('transpose=1,transpose=1');
    else if (options.rotateDeg === 270) pre.push('transpose=2');
    if (options.flipH) pre.push('hflip');
    if (options.flipV) pre.push('vflip');
    pre.push(`fps=${gifFps}`);
    pre.push(`scale='min(${widthLimit},iw)':-1:flags=lanczos`);
    args.push(
      '-map',
      '0:v:0',
      '-an',
      '-sn',
      '-dn',
      '-filter_complex',
      `[0:v] ${pre.join(',')},split [a][b];[a] palettegen [p];[b][p] paletteuse`,
      '-loop',
      '0',
      '{{OUTPUT}}',
    );
    return { args: sanitizeFfmpegArgs(args), outputExt };
  }

  // Animated WebP target
  if (options.target === 'webp_anim') {
    const webpFps = resolveVideoTargetFps(options) ?? 15;
    const vf: string[] = [];
    if (Math.abs(speed - 1) >= 0.01) {
      vf.push(`setpts=${(1 / speed).toFixed(4)}*PTS`);
    }
    if (options.rotateDeg === 90) vf.push('transpose=1');
    else if (options.rotateDeg === 180) vf.push('transpose=1,transpose=1');
    else if (options.rotateDeg === 270) vf.push('transpose=2');
    if (options.flipH) vf.push('hflip');
    if (options.flipV) vf.push('vflip');
    vf.push(`fps=${webpFps}`);
    const scaleExpr = getScaleFilterForVideo(options) || "scale='min(720,iw)':-2";
    vf.push(scaleExpr);
    vf.push('scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1');

    const q =
      options.quality === 'high' || options.quality === 'lossless_near'
        ? '80'
        : options.quality === 'compact' || options.quality === 'tiny'
          ? '55'
          : '70';
    args.push(
      '-map',
      '0:v:0',
      '-an',
      '-sn',
      '-dn',
      '-vf',
      vf.join(','),
      '-c:v',
      'libwebp',
      '-quality',
      q,
      '-loop',
      '0',
      '-vsync',
      'cfr',
      '{{OUTPUT}}',
    );
    return { args: sanitizeFfmpegArgs(args), outputExt };
  }

  // Standard Video Targets — explicit stream mapping prevents tmcd/subtitle/cover-art crashes
  args.push('-map', '0:v:0');
  if (options.muteAudio) {
    args.push('-an');
  } else {
    args.push('-map', '0:a:0?');
  }
  args.push('-sn', '-dn');

  const vf: string[] = [];
  if (Math.abs(speed - 1) >= 0.01) {
    vf.push(`setpts=${(1 / speed).toFixed(4)}*PTS`);
  }
  if (options.rotateDeg === 90) vf.push('transpose=1');
  else if (options.rotateDeg === 180) vf.push('transpose=1,transpose=1');
  else if (options.rotateDeg === 270) vf.push('transpose=2');
  if (options.flipH) vf.push('hflip');
  if (options.flipV) vf.push('vflip');

  const scaleExpr = getScaleFilterForVideo(options);
  if (scaleExpr) {
    vf.push(scaleExpr);
  } else if (options.target === 'mp4_whatsapp') {
    vf.push("scale='min(854,iw)':-2");
  } else if (options.target === '3gp') {
    vf.push('scale=352:288');
  }

  const targetFps = resolveVideoTargetFps(options);
  if (targetFps !== null) {
    vf.push(`fps=${targetFps}`);
  }

  // Always enforce even dimensions, square SAR, and 8-bit yuv420p (fixes 10-bit HDR & odd-dimension crashes)
  vf.push('scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,format=yuv420p');
  args.push('-vf', vf.join(','));

  if (targetFps !== null) {
    args.push('-vsync', 'cfr');
  }

  if (!options.muteAudio && atempoFilters.length > 0) {
    args.push('-af', atempoFilters.join(','));
  }

  const customVBitrate = Number(options.customBitrateKbps);
  const hasCustomBitrate = Number.isFinite(customVBitrate) && customVBitrate >= 100 && customVBitrate <= 50000;

  if (options.target === 'webm') {
    const bv = hasCustomBitrate
      ? `${Math.round(customVBitrate)}k`
      : options.quality === 'high' || options.quality === 'lossless_near'
        ? '2200k'
        : options.quality === 'compact' || options.quality === 'tiny'
          ? '750k'
          : '1400k';
    args.push(
      '-c:v',
      'libvpx',
      '-deadline',
      'realtime',
      '-cpu-used',
      '8',
      '-b:v',
      bv,
      '-pix_fmt',
      'yuv420p',
      '-threads',
      '1',
    );
    if (!options.muteAudio) {
      // CRITICAL: libopus strictly requires 48000 Hz!
      args.push('-c:a', 'libopus', '-b:a', audioBitrate, '-ar', '48000', '-ac', '2');
    }
  } else if (options.target === 'webm_vp9') {
    const crf =
      options.quality === 'lossless_near'
        ? '22'
        : options.quality === 'high'
          ? '26'
          : options.quality === 'compact'
            ? '36'
            : options.quality === 'tiny'
              ? '42'
              : '32';
    args.push(
      '-c:v',
      'libvpx-vp9',
      '-crf',
      crf,
      '-b:v',
      hasCustomBitrate ? `${Math.round(customVBitrate)}k` : '0',
      '-deadline',
      'realtime',
      '-cpu-used',
      '8',
      '-row-mt',
      '1',
      '-pix_fmt',
      'yuv420p',
      '-threads',
      '1',
    );
    if (!options.muteAudio) {
      args.push('-c:a', 'libopus', '-b:a', audioBitrate, '-ar', '48000', '-ac', '2');
    }
  } else if (options.target === 'avi') {
    args.push('-c:v', 'mpeg4', '-q:v', options.quality === 'high' ? '3' : '5', '-pix_fmt', 'yuv420p');
    if (!options.muteAudio) {
      args.push('-c:a', 'libmp3lame', '-b:a', audioBitrate);
    }
  } else if (options.target === 'flv') {
    args.push(
      '-c:v',
      'flv',
      '-b:v',
      hasCustomBitrate ? `${Math.round(customVBitrate)}k` : '1200k',
      '-pix_fmt',
      'yuv420p',
    );
    if (!options.muteAudio) {
      args.push('-c:a', 'libmp3lame', '-b:a', audioBitrate, '-ar', '44100');
    }
  } else if (options.target === 'mpeg') {
    args.push(
      '-c:v',
      'mpeg2video',
      '-q:v',
      options.quality === 'high' ? '3' : '6',
      '-pix_fmt',
      'yuv420p',
    );
    if (!options.muteAudio) {
      args.push('-c:a', 'mp2', '-b:a', '192k', '-ar', '44100');
    }
  } else if (options.target === '3gp') {
    args.push(
      '-c:v',
      'mpeg4',
      '-b:v',
      hasCustomBitrate ? `${Math.round(customVBitrate)}k` : '384k',
      '-pix_fmt',
      'yuv420p',
    );
    if (!options.muteAudio) {
      args.push('-c:a', 'aac', '-b:a', '64k', '-ar', '44100', '-ac', '1');
    }
  } else if (options.target === 'ogv') {
    args.push(
      '-c:v',
      'libtheora',
      '-q:v',
      options.quality === 'high' ? '7' : options.quality === 'compact' ? '4' : '5',
      '-pix_fmt',
      'yuv420p',
    );
    if (!options.muteAudio) {
      args.push('-c:a', 'libvorbis', '-q:a', '4');
    }
  } else {
    // mp4, mp4_whatsapp, mov, mkv, ts
    const isWa = options.target === 'mp4_whatsapp';
    const crf = getH264Crf(options.quality, isWa);
    args.push('-c:v', 'libx264', '-preset', 'ultrafast');
    if (hasCustomBitrate) {
      args.push('-b:v', `${Math.round(customVBitrate)}k`);
    } else {
      args.push('-crf', crf);
    }
    args.push('-pix_fmt', 'yuv420p', '-threads', '1');

    if (options.target === 'mp4' || isWa || options.target === 'mov') {
      args.push('-movflags', '+faststart');
    }
    if (options.target === 'ts') {
      args.push('-f', 'mpegts');
    }
    if (!options.muteAudio) {
      args.push('-c:a', 'aac', '-b:a', isWa ? '96k' : audioBitrate);
    }
  }

  if (options.stripMetadata) {
    args.push('-map_metadata', '-1');
  }
  args.push('-max_muxing_queue_size', '1024', '{{OUTPUT}}');
  return { args: sanitizeFfmpegArgs(args), outputExt };
}

export function buildAudioFfmpegArgs(
  options: AudioConversionOptions,
  knownDurationSec?: number,
): { args: string[]; outputExt: string } {
  const outputExt = getOutputExtForAudioTarget(options.target);
  const args: string[] = ['-y', '-fflags', '+genpts'];
  const startSec = parseTimecodeToSec(options.trimStartSec);
  const endSec = parseTimecodeToSec(options.trimEndSec);

  if (startSec !== null && startSec > 0) {
    args.push('-ss', String(startSec));
  }
  args.push('-i', '{{INPUT}}');
  if (endSec !== null && (startSec === null || endSec > startSec)) {
    const dur = startSec !== null ? endSec - startSec : endSec;
    if (dur > 0.05) {
      args.push('-t', String(Number(dur.toFixed(3))));
    }
  }
  args.push('-vn', '-sn', '-dn');

  const af: string[] = [];
  if (Math.abs(options.speed - 1) >= 0.01) {
    af.push(...buildAtempoChain(options.speed));
  }
  if (typeof options.volumeDb === 'number' && Math.abs(options.volumeDb) >= 0.5) {
    const clampedDb = Math.max(-12, Math.min(12, Math.round(options.volumeDb)));
    af.push(`volume=${clampedDb}dB`);
  }
  if (typeof options.fadeInSec === 'number' && options.fadeInSec > 0) {
    af.push(`afade=t=in:st=0:d=${Math.min(30, options.fadeInSec)}`);
  }
  if (typeof options.fadeOutSec === 'number' && options.fadeOutSec > 0) {
    const effDur =
      endSec !== null && startSec !== null && endSec > startSec
        ? endSec - startSec
        : endSec !== null
          ? endSec
          : knownDurationSec && knownDurationSec > 0
            ? knownDurationSec - (startSec ?? 0)
            : null;
    if (effDur && effDur > options.fadeOutSec) {
      const fadeSt = Math.max(0, effDur / Math.max(0.25, options.speed) - options.fadeOutSec);
      af.push(`afade=t=out:st=${fadeSt.toFixed(2)}:d=${Math.min(30, options.fadeOutSec)}`);
    }
  }
  if (options.normalizeLoudness) {
    af.push('loudnorm=I=-14:TP=-1.5:LRA=11');
  }
  if (af.length > 0) {
    args.push('-af', af.join(','));
  }

  const isOpusTarget = options.target === 'opus' || options.target === 'webm_audio';
  if (isOpusTarget) {
    args.push('-ar', '48000');
  } else if (options.sampleRate !== 'original') {
    args.push('-ar', String(options.sampleRate));
  }

  if (options.channels === 'mono') {
    args.push('-ac', '1');
  } else if (options.channels === 'stereo') {
    args.push('-ac', '2');
  } else if (isOpusTarget) {
    args.push('-ac', '2');
  }

  const bitrate = `${options.bitrateKbps}k`;
  switch (options.target) {
    case 'mp3':
      args.push('-c:a', 'libmp3lame', '-b:a', bitrate);
      break;
    case 'wav':
      args.push('-c:a', 'pcm_s16le');
      break;
    case 'wav_24':
      args.push('-c:a', 'pcm_s24le');
      break;
    case 'm4a':
      args.push('-c:a', 'aac', '-b:a', bitrate);
      break;
    case 'aac':
      args.push('-c:a', 'aac', '-b:a', bitrate, '-f', 'adts');
      break;
    case 'm4r':
      if (endSec === null) args.push('-t', '30');
      args.push('-c:a', 'aac', '-b:a', bitrate, '-f', 'ipod');
      break;
    case 'ogg':
      args.push('-c:a', 'libvorbis', '-b:a', bitrate);
      break;
    case 'opus':
    case 'webm_audio':
      args.push('-c:a', 'libopus', '-b:a', bitrate);
      break;
    case 'flac':
      args.push('-c:a', 'flac');
      break;
    case 'aiff':
      args.push('-c:a', 'pcm_s16be');
      break;
    case 'ac3':
      args.push('-c:a', 'ac3', '-b:a', bitrate);
      break;
    case 'wma':
      args.push('-c:a', 'wmav2', '-b:a', bitrate);
      break;
  }

  if (options.stripMetadata) {
    args.push('-map_metadata', '-1');
  }
  args.push('{{OUTPUT}}');
  return { args: sanitizeFfmpegArgs(args), outputExt };
}

interface InternalExecAttemptOptions {
  file: File;
  rawArgs: string[];
  outputExt: string;
  knownDurationSec?: number;
  expectedSpeed?: number;
  attemptIndex: number;
  totalAttempts: number;
  attemptLabelAr?: string;
  onProgress?: (update: ConverterStageUpdate) => void;
}

interface InternalExecResult {
  blob: Blob;
  filename: string;
  stderrTail: string;
  engineMode: ConverterEngineMode;
}

async function executeSingleFfmpegAttempt(opts: InternalExecAttemptOptions): Promise<InternalExecResult> {
  const {
    file,
    rawArgs,
    outputExt,
    knownDurationSec,
    expectedSpeed = 1,
    attemptIndex,
    totalAttempts,
    attemptLabelAr,
    onProgress,
  } = opts;

  const ffmpeg = await ensureFfmpegLoaded(onProgress);
  const runId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanOutExt = outputExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
  const outName = `out_${runId}.${cleanOutExt}`;

  const startedAtMs = Date.now();
  const stderrLines: string[] = [];
  let detectedDurationSec: number | null =
    knownDurationSec && knownDurationSec > 0 ? knownDurationSec / Math.max(0.25, expectedSpeed) : null;
  let emaEtaSec: number | null = null;
  let lastPercent = 18;
  let activeEngineMode: ConverterEngineMode = 'memfs';

  const emitTelemetry = (
    pct: number,
    processedSec: number | null,
    speedX: number | null,
    fps: number | null,
    frame: number | null,
    sizeKb: number | null,
  ) => {
    const elapsedSec = Math.max(0.1, (Date.now() - startedAtMs) / 1000);
    const clampedPct = Math.max(lastPercent, Math.min(96, Math.round(pct)));
    lastPercent = clampedPct;

    let rawEta: number | null = null;
    if (detectedDurationSec && detectedDurationSec > 0 && processedSec !== null && processedSec > 0.25) {
      const remainingMedia = Math.max(0, detectedDurationSec - processedSec);
      const effectiveRate = speedX && speedX > 0.02 ? speedX : processedSec / elapsedSec;
      if (effectiveRate > 0.02) {
        rawEta = remainingMedia / effectiveRate;
      }
    } else if (clampedPct > 22 && clampedPct < 96) {
      const frac = (clampedPct - 18) / 78;
      if (frac > 0.05) {
        rawEta = (elapsedSec / frac) * (1 - frac);
      }
    }

    if (rawEta !== null && Number.isFinite(rawEta)) {
      emaEtaSec = emaEtaSec === null ? rawEta : emaEtaSec * 0.65 + rawEta * 0.35;
    }

    onProgress?.({
      stage: 'converting',
      percent: clampedPct,
      detail:
        attemptLabelAr ||
        (totalAttempts > 1
          ? `المحاولة ${attemptIndex}/${totalAttempts} — جاري الترميز...`
          : 'جاري التحويل داخل المتصفح...'),
      telemetry: {
        percent: clampedPct,
        elapsedSec,
        etaSec: emaEtaSec !== null ? Math.max(1, Math.round(emaEtaSec)) : null,
        processedSec,
        totalDurationSec: detectedDurationSec,
        speedX,
        fps,
        frame,
        outputSizeEstimateBytes: sizeKb !== null ? sizeKb * 1024 : null,
        attemptIndex,
        totalAttempts,
        engineMode: activeEngineMode,
      },
    });
  };

  const handleLog = ({ message }: { message?: string }) => {
    if (!message) return;
    stderrLines.push(message);
    if (stderrLines.length > 80) stderrLines.shift();

    const parsed = parseFfmpegProgressLine(message);
    if (!parsed) return;

    if (parsed.durationSec && (!detectedDurationSec || detectedDurationSec <= 0)) {
      detectedDurationSec = parsed.durationSec / Math.max(0.25, expectedSpeed);
    }

    if (parsed.timeSec !== undefined) {
      const pct =
        detectedDurationSec && detectedDurationSec > 0
          ? 18 + Math.min(77, (parsed.timeSec / detectedDurationSec) * 77)
          : Math.min(90, lastPercent + 1);
      emitTelemetry(
        pct,
        parsed.timeSec,
        parsed.speedX ?? null,
        parsed.fps ?? null,
        parsed.frame ?? null,
        parsed.sizeKb ?? null,
      );
    }
  };

  const handleProgress = ({ progress, time }: { progress?: number; time?: number }) => {
    if (typeof progress === 'number' && Number.isFinite(progress) && progress > 0 && progress <= 1.05) {
      const pct = 18 + Math.min(77, Math.max(0, progress) * 77);
      const procSec =
        typeof time === 'number' && time > 0
          ? time / 1_000_000
          : detectedDurationSec
            ? progress * detectedDurationSec
            : null;
      emitTelemetry(pct, procSec, null, null, null, null);
    }
  };

  ffmpeg.on('log', handleLog);
  ffmpeg.on('progress', handleProgress);

  try {
    return await withMountedInputFile(ffmpeg, file, runId, onProgress, async (inputPath, mode) => {
      activeEngineMode = mode;
      const resolvedArgs = resolveFfmpegArgs(rawArgs, inputPath, outName);

      onProgress?.({
        stage: 'converting',
        percent: 18,
        detail: attemptLabelAr || 'جاري تشغيل محرك التحويل...',
        telemetry: {
          percent: 18,
          elapsedSec: (Date.now() - startedAtMs) / 1000,
          etaSec: null,
          processedSec: 0,
          totalDurationSec: detectedDurationSec,
          speedX: null,
          fps: null,
          attemptIndex,
          totalAttempts,
          engineMode: mode,
        },
      });

      let exitCode: number;
      try {
        exitCode = await ffmpeg.exec(resolvedArgs);
      } catch (wasmErr) {
        const rawMsg = wasmErr instanceof Error ? wasmErr.message : String(wasmErr);
        if (activeRunAborted) {
          throw new Error('تم إلغاء المعالجة بناءً على طلب المستخدم.');
        }
        // Auto-reboot WASM after trap/OOM so future jobs remain healthy
        if (/abort|memory|runtimeerror|out of bounds|unreachable/i.test(rawMsg)) {
          resetFfmpegEngine();
        }
        throw new Error(`${rawMsg}\n${stderrLines.slice(-10).join('\n')}`);
      }

      if (activeRunAborted) {
        throw new Error('تم إلغاء المعالجة بناءً على طلب المستخدم.');
      }

      const stderrTail = stderrLines.slice(-18).join('\n');
      if (exitCode !== 0) {
        throw new Error(`FFmpeg exit ${exitCode}: ${stderrTail || 'unknown error'}`);
      }

      onProgress?.({
        stage: 'packaging',
        percent: 96,
        detail: 'جاري تجهيز الملف الناتج للتنزيل...',
        telemetry: {
          percent: 96,
          elapsedSec: (Date.now() - startedAtMs) / 1000,
          etaSec: 1,
          processedSec: detectedDurationSec,
          totalDurationSec: detectedDurationSec,
          speedX: null,
          fps: null,
          attemptIndex,
          totalAttempts,
          engineMode: mode,
        },
      });

      const rawOut = await ffmpeg.readFile(outName);
      const outBytes =
        typeof rawOut === 'string'
          ? new TextEncoder().encode(rawOut)
          : new Uint8Array(rawOut.buffer, rawOut.byteOffset, rawOut.byteLength);

      if (outBytes.byteLength === 0) {
        throw new Error(`ملف الإخراج فارغ (0 bytes). ${stderrTail}`);
      }

      const copy = new Uint8Array(outBytes.byteLength);
      copy.set(outBytes);
      const blob = new Blob([copy], { type: getMimeForExtension(cleanOutExt) });
      const filename = `${stripFileExtension(file.name)}.${cleanOutExt}`;

      onProgress?.({
        stage: 'done',
        percent: 100,
        detail: 'اكتمل التحويل بنجاح',
        telemetry: {
          percent: 100,
          elapsedSec: (Date.now() - startedAtMs) / 1000,
          etaSec: 0,
          processedSec: detectedDurationSec,
          totalDurationSec: detectedDurationSec,
          speedX: null,
          fps: null,
          attemptIndex,
          totalAttempts,
          engineMode: mode,
        },
      });

      return { blob, filename, stderrTail, engineMode: mode };
    });
  } finally {
    ffmpeg.off?.('log', handleLog);
    ffmpeg.off?.('progress', handleProgress);
    try {
      await ffmpeg.deleteFile(outName);
    } catch {
      // ignore
    }
  }
}

export async function runFfmpegArgsOnFile(
  file: File,
  rawArgs: string[],
  outputExt: string,
  onProgress?: (update: ConverterStageUpdate) => void,
  knownDurationSec?: number,
): Promise<{ blob: Blob; filename: string; notice?: string }> {
  const safeArgs = sanitizeFfmpegArgs(rawArgs);
  activeRunAborted = false;

  return withFfmpegLock(async () => {
    try {
      const res = await executeSingleFfmpegAttempt({
        file,
        rawArgs: safeArgs,
        outputExt,
        knownDurationSec,
        attemptIndex: 1,
        totalAttempts: 1,
        onProgress,
      });
      return { blob: res.blob, filename: res.filename };
    } catch (err) {
      if (activeRunAborted) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      const diag = diagnoseFfmpegStderr(msg);

      // Self-healing retry for AI/custom commands when audio or pixel format triggers a known error
      if (diag === 'NO_AUDIO_STREAM' || diag === 'AUDIO_SAMPLE_RATE_OR_CODEC_ERROR') {
        const patched = [...safeArgs];
        const outIdx = patched.length - 1;
        if (diag === 'NO_AUDIO_STREAM') {
          patched.splice(outIdx, 0, '-an');
        } else {
          patched.splice(outIdx, 0, '-ar', '48000', '-ac', '2');
        }
        const retryRes = await executeSingleFfmpegAttempt({
          file,
          rawArgs: sanitizeFfmpegArgs(patched),
          outputExt,
          knownDurationSec,
          attemptIndex: 2,
          totalAttempts: 2,
          attemptLabelAr: 'إعادة المحاولة تلقائياً بتصحيح الصوت...',
          onProgress,
        });
        return {
          blob: retryRes.blob,
          filename: retryRes.filename,
          notice: 'تم إصلاح توافق المسار الصوتي تلقائياً وإكمال التحويل.',
        };
      }
      throw err;
    }
  });
}

/**
 * Full self-healing video converter with automatic fallback attempts for
 * remux incompatibility, missing audio streams, 10-bit/HDR/odd-dimensions,
 * corrupt VFR timestamps, and OOM memory pressure.
 */
export async function convertVideoFile(
  file: File,
  options: VideoConversionOptions,
  onProgress?: (update: ConverterStageUpdate) => void,
  knownDurationSec?: number,
): Promise<{ blob: Blob; filename: string; notice?: string }> {
  const srcExt = getSafeExt(file.name, 'mp4');
  const outExt = getOutputExtForVideoTarget(options.target);
  const startSec = parseTimecodeToSec(options.trimStartSec) ?? 0;
  const endSec = parseTimecodeToSec(options.trimEndSec);
  const effDur =
    endSec !== null && endSec > startSec
      ? endSec - startSec
      : knownDurationSec && knownDurationSec > 0
        ? Math.max(1, knownDurationSec - startSec)
        : undefined;

  activeRunAborted = false;

  return withFfmpegLock(async () => {
    // Fast Remux attempt first when safe/requested
    if (canFastRemuxVideo(srcExt, options)) {
      const remuxTarget = (
        options.target === 'mp4' ||
        options.target === 'mov' ||
        options.target === 'mkv' ||
        options.target === 'ts' ||
        options.target === 'webm'
          ? options.target
          : 'mp4'
      ) as 'mp4' | 'mov' | 'mkv' | 'ts' | 'webm';
      try {
        const remuxArgs = buildFastRemuxArgs(remuxTarget);
        const remuxRes = await executeSingleFfmpegAttempt({
          file,
          rawArgs: remuxArgs,
          outputExt: outExt,
          knownDurationSec: effDur,
          attemptIndex: 1,
          totalAttempts: 2,
          attemptLabelAr: 'نسخ مباشر فوري بدون إعادة ضغط (Fast Remux)...',
          onProgress,
        });
        return {
          blob: remuxRes.blob,
          filename: remuxRes.filename,
          notice: 'تم التحويل بالنسخ المباشر الفوري دون فقدان أي جودة.',
        };
      } catch (remuxErr) {
        if (activeRunAborted) throw remuxErr;
        // Seamless automatic fallback to full re-encode
      }
    }

    const primaryBuilt = buildVideoFfmpegArgs(options);
    try {
      const res = await executeSingleFfmpegAttempt({
        file,
        rawArgs: primaryBuilt.args,
        outputExt: primaryBuilt.outputExt,
        knownDurationSec: effDur,
        expectedSpeed: options.speed,
        attemptIndex: 1,
        totalAttempts: 2,
        onProgress,
      });
      return { blob: res.blob, filename: res.filename };
    } catch (primaryErr) {
      if (activeRunAborted) throw primaryErr;
      const errMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
      const diag = diagnoseFfmpegStderr(errMsg);

      // Build self-healing recovery options based on stderr diagnosis
      const recoveryOpts: VideoConversionOptions = {
        ...options,
        reencodeMode: 'force_reencode',
      };
      let recoveryNotice = 'تم تفعيل الوضع التوافقي التلقائي وإكمال التحويل بنجاح.';

      if (diag === 'NO_AUDIO_STREAM') {
        recoveryOpts.muteAudio = true;
        recoveryNotice = 'لم يُعثر على مسار صوتي، فتم تحويل الفيديو تلقائياً بدون صوت.';
      } else if (diag === 'OOM_ERROR') {
        resetFfmpegEngine();
        recoveryOpts.resolution = options.resolution === 'original' || options.resolution === '2160p' || options.resolution === '1440p' || options.resolution === '1080p' ? '720p' : '480p';
        recoveryOpts.quality = 'compact';
        recoveryNotice = 'تم تقليل الدقة تلقائياً لحماية ذاكرة المتصفح وإكمال التحويل.';
      } else if (diag === 'CORRUPT_TIMESTAMPS') {
        if (recoveryOpts.fps === 'original') recoveryOpts.fps = 30;
        recoveryNotice = 'تم إصلاح توقيتات الإطارات غير المنتظمة (CFR) وإكمال التحويل.';
      } else if (diag === 'AUDIO_SAMPLE_RATE_OR_CODEC_ERROR') {
        if (options.target === 'ogv' || options.target === 'flv' || options.target === '3gp') {
          recoveryOpts.target = 'mp4';
        }
        recoveryNotice = 'تم تكييف ترميز وتردد الصوت تلقائياً لإكمال التحويل.';
      } else if (diag === 'PIXEL_FORMAT_OR_CODEC_ERROR') {
        recoveryOpts.quality = 'balanced';
        recoveryNotice = 'تم تحويل عمق الألوان والأبعاد إلى 8-bit yuv420p المتوافق.';
      } else if (options.target === 'webm_vp9') {
        recoveryOpts.target = 'webm';
        recoveryNotice = 'تم التحويل عبر VP8 السريع لتوافق أفضل مع ذاكرة المتصفح.';
      } else {
        // Generic safe compatibility fallback: muteAudio stays as user set, enforce 30fps CFR + balanced
        if (recoveryOpts.fps === 'original') recoveryOpts.fps = 30;
      }

      const recoveryBuilt = buildVideoFfmpegArgs(recoveryOpts);
      const retryRes = await executeSingleFfmpegAttempt({
        file,
        rawArgs: recoveryBuilt.args,
        outputExt: recoveryBuilt.outputExt,
        knownDurationSec: effDur,
        expectedSpeed: recoveryOpts.speed,
        attemptIndex: 2,
        totalAttempts: 2,
        attemptLabelAr: 'المحاولة 2/2 — جاري تطبيق الإصلاح التلقائي الذكي...',
        onProgress,
      });

      return {
        blob: retryRes.blob,
        filename: retryRes.filename,
        notice: recoveryNotice,
      };
    }
  });
}

export async function convertAudioViaFfmpeg(
  file: File,
  options: AudioConversionOptions,
  onProgress?: (update: ConverterStageUpdate) => void,
  knownDurationSec?: number,
): Promise<{ blob: Blob; filename: string; notice?: string }> {
  const built = buildAudioFfmpegArgs(options, knownDurationSec);
  activeRunAborted = false;

  return withFfmpegLock(async () => {
    try {
      const res = await executeSingleFfmpegAttempt({
        file,
        rawArgs: built.args,
        outputExt: built.outputExt,
        knownDurationSec,
        expectedSpeed: options.speed,
        attemptIndex: 1,
        totalAttempts: 2,
        onProgress,
      });
      return { blob: res.blob, filename: res.filename };
    } catch (err) {
      if (activeRunAborted) throw err;
      // Fallback for WMA / AC3 / exotic sample-rate incompatibilities
      const fallbackOpts: AudioConversionOptions = {
        ...options,
        target: options.target === 'wma' || options.target === 'ac3' ? 'mp3' : options.target,
        sampleRate:
          options.target === 'opus' || options.target === 'webm_audio' ? 48000 : 44100,
        channels: 'stereo',
      };
      const fbBuilt = buildAudioFfmpegArgs(fallbackOpts, knownDurationSec);
      const retryRes = await executeSingleFfmpegAttempt({
        file,
        rawArgs: fbBuilt.args,
        outputExt: fbBuilt.outputExt,
        knownDurationSec,
        expectedSpeed: fallbackOpts.speed,
        attemptIndex: 2,
        totalAttempts: 2,
        attemptLabelAr: 'المحاولة 2/2 — ضبط تردد وترميز الصوت تلقائياً...',
        onProgress,
      });
      return {
        blob: retryRes.blob,
        filename: retryRes.filename,
        notice:
          fallbackOpts.target !== options.target
            ? `ترميز ${options.target.toUpperCase()} غير متوفر محلياً، تم التحويل إلى ${fallbackOpts.target.toUpperCase()} تلقائياً.`
            : 'تم ضبط تردد الصوت تلقائياً وإكمال التحويل بنجاح.',
      };
    }
  });
}

/**
 * Converts animated GIF / WebP or still image into MP4 / WebM / MOV via FFmpeg.wasm.
 */
export async function convertImageToVideoViaFfmpeg(
  file: File,
  target: 'mp4' | 'webm' | 'mov',
  onProgress?: (update: ConverterStageUpdate) => void,
): Promise<{ blob: Blob; filename: string; notice?: string }> {
  const ext = getSafeExt(file.name, 'gif');
  const isAnimated = ext === 'gif' || ext === 'webp';

  const args: string[] = ['-y'];
  if (!isAnimated) {
    args.push('-loop', '1');
  }
  args.push('-i', '{{INPUT}}');
  if (!isAnimated) {
    args.push('-t', '5');
  }
  args.push(
    '-an',
    '-sn',
    '-dn',
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,format=yuv420p',
  );
  if (target === 'webm') {
    args.push('-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '1500k', '-pix_fmt', 'yuv420p', '-threads', '1');
  } else {
    args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-threads', '1');
  }
  args.push('{{OUTPUT}}');

  return runFfmpegArgsOnFile(file, args, target, onProgress, isAnimated ? undefined : 5);
}

/**
 * Decodes exotic image formats (TIFF, TGA, PPM, PSD, HEIC) into a standard PNG Blob
 * so Canvas image processing can handle resizing/cropping/format conversion.
 */
export async function decodeExoticImageViaFfmpeg(
  file: File,
  onProgress?: (update: ConverterStageUpdate) => void,
): Promise<Blob> {
  const res = await runFfmpegArgsOnFile(
    file,
    ['-y', '-i', '{{INPUT}}', '-frames:v', '1', '{{OUTPUT}}'],
    'png',
    onProgress,
  );
  return res.blob;
}

/**
 * Extracts frames from a video and packages them into a single ZIP archive.
 */
export async function extractVideoFramesZip(
  file: File,
  format: 'png' | 'jpg' | 'webp',
  frameMode: '1fps' | 'custom' | 'keyframes',
  customFrameFps?: string,
  trimStartSec?: string,
  trimEndSec?: string,
  onProgress?: (update: ConverterStageUpdate) => void,
): Promise<{ blob: Blob; filename: string; frameCount: number; notice?: string }> {
  activeRunAborted = false;

  return withFfmpegLock(async () => {
    const ffmpeg = await ensureFfmpegLoaded(onProgress);
    const runId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const prefix = `frm_${runId}_`;
    const outPattern = `${prefix}%04d.${format}`;
    const maxFrames = 240;

    return withMountedInputFile(ffmpeg, file, runId, onProgress, async (inputPath, mode) => {
      const startSec = parseTimecodeToSec(trimStartSec);
      const endSec = parseTimecodeToSec(trimEndSec);
      const args: string[] = ['-y'];
      if (startSec !== null && startSec > 0) args.push('-ss', String(startSec));
      args.push('-i', inputPath);
      if (endSec !== null && (startSec === null || endSec > startSec)) {
        const dur = startSec !== null ? endSec - startSec : endSec;
        if (dur > 0.05) args.push('-t', String(Number(dur.toFixed(3))));
      }

      if (frameMode === 'keyframes') {
        args.push('-vf', "select='eq(pict_type,I)'", '-vsync', 'vfr');
      } else {
        const fpsVal =
          frameMode === 'custom'
            ? Math.max(0.1, Math.min(30, Number(customFrameFps) || 2))
            : 1;
        args.push('-vf', `fps=${fpsVal}`);
      }
      args.push('-frames:v', String(maxFrames));
      if (format === 'jpg') {
        args.push('-q:v', '3');
      } else if (format === 'webp') {
        args.push('-quality', '82');
      }
      args.push(outPattern);

      onProgress?.({
        stage: 'converting',
        percent: 32,
        detail: 'جاري استخراج إطارات الفيديو...',
        telemetry: { engineMode: mode, percent: 32, elapsedSec: 0, etaSec: null, processedSec: null, totalDurationSec: null, speedX: null, fps: null },
      });

      const exitCode = await ffmpeg.exec(args);
      if (exitCode !== 0) {
        throw new Error(`تعذر استخراج الإطارات من هذا الفيديو (رمز ${exitCode}).`);
      }

      onProgress?.({
        stage: 'packaging',
        percent: 78,
        detail: 'جاري تجميع الإطارات داخل ملف ZIP...',
      });

      const entries: ZipEntryInput[] = [];
      for (let i = 1; i <= maxFrames; i++) {
        const fname = `${prefix}${String(i).padStart(4, '0')}.${format}`;
        try {
          const data = await ffmpeg.readFile(fname);
          const bytes =
            typeof data === 'string'
              ? new TextEncoder().encode(data)
              : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
          if (bytes.byteLength > 0) {
            const copy = new Uint8Array(bytes.byteLength);
            copy.set(bytes);
            entries.push({
              filename: `frame_${String(i).padStart(4, '0')}.${format}`,
              content: copy,
            });
          }
          await ffmpeg.deleteFile(fname).catch(() => undefined);
        } catch {
          break;
        }
      }

      if (entries.length === 0) {
        throw new Error('لم يتم العثور على أي إطارات صالحة في الفيديو.');
      }

      const zipBlob = buildZipBlob(entries);
      onProgress?.({ stage: 'done', percent: 100, detail: `تم استخراج ${entries.length} إطاراً` });
      return {
        blob: zipBlob,
        filename: `${stripFileExtension(file.name)}_frames_${format}.zip`,
        frameCount: entries.length,
        notice:
          entries.length >= maxFrames
            ? `تم تطبيق الحد الآمن (${maxFrames} إطاراً) لحماية ذاكرة المتصفح.`
            : undefined,
      };
    });
  });
}
