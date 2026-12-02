/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dynamic Zero-Bundle Single-Thread FFmpeg.wasm Runtime Engine.
 * Loaded strictly on-demand via CDN dynamic import + same-origin
 * Blob Worker wrapper so ZERO COOP/COEP headers or SharedArrayBuffer are required.
 *
 * Performance & Reliability Upgrades:
 * - Streaming ReadableStream WASM download progress (0..100% + MB downloaded)
 * - Dual progress tracking (built-in progress event + FFmpeg stderr Duration/time= parser)
 * - Fast container stream-copy remux (`-c copy`) with automatic transcode fallback
 * - Single-thread WASM tuning (`-preset ultrafast -threads 1`, VP8 `-deadline realtime -cpu-used 8`)
 * - Strict audio-extraction isolation (`-vn -sn -dn`) with automatic codec fallback
 * - Clean runtime termination (`terminateFfmpegRuntime()`) for instant user cancellation
 */

import { buildZipBlob, type ZipEntryInput } from '../sub/zipBuilder';
import type {
  AudioConversionOptions,
  ConverterStageUpdate,
  VideoConversionOptions,
  VideoTargetFormat,
} from './converter.types';
import { getFileExtension } from './converter.types';
import { resolveFfmpegArgs } from './ffmpegSanitizer';

const FFMPEG_ESM_URL =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js';
const FFMPEG_WORKER_URL =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/worker.js';
const FFMPEG_CORE_BASE =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';

interface FfmpegInstance {
  load(config: {
    coreURL: string;
    wasmURL: string;
    classWorkerURL?: string;
  }): Promise<boolean>;
  on(event: 'progress', cb: (evt: { progress: number; time: number }) => void): void;
  on(event: 'log', cb: (evt: { type?: string; message: string }) => void): void;
  off?(event: 'progress', cb: (evt: { progress: number; time: number }) => void): void;
  terminate?(): void;
  writeFile(path: string, data: Uint8Array): Promise<boolean>;
  readFile(path: string): Promise<Uint8Array | string>;
  deleteFile(path: string): Promise<boolean>;
  listDir?(path: string): Promise<Array<{ name: string; isDir: boolean }>>;
  exec(args: string[]): Promise<number>;
}

export interface FfmpegFallbackAttempt {
  args: string[];
  outputExt: string;
  noticeMessage?: string;
}

export interface FfmpegRunResult {
  blob: Blob;
  ext: string;
  noticeMessage?: string;
}

let cachedFfmpeg: FfmpegInstance | null = null;
let loadPromise: Promise<FfmpegInstance> | null = null;
let executionQueue: Promise<unknown> = Promise.resolve();
let runtimeBlobUrls: string[] = [];

let activeProgressListener: ((pct: number) => void) | null = null;
let activeStageListener: ((update: ConverterStageUpdate) => void) | null = null;
let activeDurationSec: number | null = null;
let activeMaxPct = 0;
let recentStderrLines: string[] = [];

const DURATION_RE = /Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/;
const TIME_RE = /time=\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/;

function parseHmsToSec(hh: string, mm: string, ss: string): number {
  const h = Number(hh);
  const m = Number(mm);
  const s = Number(ss);
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return 0;
  return h * 3600 + m * 60 + s;
}

function emitConvertingProgress(rawPct: number): void {
  if (!Number.isFinite(rawPct)) return;
  const clamped = Math.max(1, Math.min(99, Math.round(rawPct)));
  if (clamped < activeMaxPct) return;
  activeMaxPct = clamped;
  activeProgressListener?.(clamped);
  activeStageListener?.({ stage: 'converting', percent: clamped });
}

function formatRecentStderrHint(): string {
  const relevant = recentStderrLines
    .filter((line) => !/^frame=\s*\d+/i.test(line))
    .slice(-3)
    .join(' | ');
  if (!relevant) return '';
  return ` — ${relevant.slice(0, 220)}`;
}

async function fetchAsBlobUrl(
  url: string,
  mimeType: string,
  onDownloadProgress?: (pct: number, detail: string) => void,
): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`تعذر تحميل محرك المعالجة (${res.status}).`);
  }

  if (!onDownloadProgress || !res.body || typeof res.body.getReader !== 'function') {
    const buf = await res.arrayBuffer();
    const blobUrl = URL.createObjectURL(new Blob([buf], { type: mimeType }));
    runtimeBlobUrls.push(blobUrl);
    onDownloadProgress?.(100, `${(buf.byteLength / (1024 * 1024)).toFixed(1)} MB`);
    return blobUrl;
  }

  const contentLength = Number(res.headers.get('content-length') || '0');
  const reader = res.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(new Uint8Array(value));
      received += value.byteLength;
      const receivedMb = (received / (1024 * 1024)).toFixed(1);
      if (contentLength > 0) {
        const totalMb = (contentLength / (1024 * 1024)).toFixed(1);
        const pct = Math.max(1, Math.min(99, Math.round((received / contentLength) * 100)));
        onDownloadProgress(pct, `${receivedMb} / ${totalMb} MB`);
      } else {
        // Fallback estimate (~31 MB WASM core) when server omits Content-Length
        const estPct = Math.max(5, Math.min(95, Math.round((received / (31.5 * 1024 * 1024)) * 100)));
        onDownloadProgress(estPct, `${receivedMb} MB`);
      }
    }
  }

  const totalMb = (received / (1024 * 1024)).toFixed(1);
  onDownloadProgress(100, `${totalMb} MB`);
  const blobUrl = URL.createObjectURL(new Blob(chunks, { type: mimeType }));
  runtimeBlobUrls.push(blobUrl);
  return blobUrl;
}

function buildModuleWorkerShimBlobUrl(workerEntryUrl: string): string {
  const shimSource = `import "${workerEntryUrl}";\n`;
  const blobUrl = URL.createObjectURL(new Blob([shimSource], { type: 'text/javascript' }));
  runtimeBlobUrls.push(blobUrl);
  return blobUrl;
}

/**
 * Cleanly terminates the active FFmpeg.wasm worker and resets the queue so a stuck
 * or heavy browser conversion can be cancelled immediately by the user.
 */
export function terminateFfmpegRuntime(): void {
  try {
    cachedFfmpeg?.terminate?.();
  } catch {
    /* ignore worker termination errors */
  }
  cachedFfmpeg = null;
  loadPromise = null;
  activeProgressListener = null;
  activeStageListener = null;
  activeDurationSec = null;
  activeMaxPct = 0;
  recentStderrLines = [];
  executionQueue = Promise.resolve();

  for (const url of runtimeBlobUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }
  runtimeBlobUrls = [];
}

export async function getFfmpegRuntime(
  onStatus?: (message: string) => void,
  onStageProgress?: (update: ConverterStageUpdate) => void,
): Promise<FfmpegInstance> {
  if (cachedFfmpeg) return cachedFfmpeg;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    onStatus?.('جاري تحميل محرك الوسائط داخل المتصفح...');
    onStageProgress?.({ stage: 'loading_engine', percent: 2, detail: 'جاري الاتصال...' });

    const mod = (await import(/* @vite-ignore */ FFMPEG_ESM_URL)) as {
      FFmpeg: new () => FfmpegInstance;
    };
    const ffmpeg = new mod.FFmpeg();

    ffmpeg.on('progress', ({ progress }) => {
      if (Number.isFinite(progress) && progress > 0 && progress <= 1) {
        emitConvertingProgress(progress * 100);
      }
    });

    ffmpeg.on('log', ({ message }) => {
      const text = String(message || '').trim();
      if (!text) return;
      recentStderrLines.push(text);
      if (recentStderrLines.length > 8) {
        recentStderrLines.shift();
      }

      const durMatch = text.match(DURATION_RE);
      if (durMatch) {
        const parsed = parseHmsToSec(durMatch[1], durMatch[2], durMatch[3]);
        if (parsed > 0) {
          activeDurationSec = parsed;
        }
      }

      const timeMatch = text.match(TIME_RE);
      if (timeMatch && activeDurationSec && activeDurationSec > 0) {
        const curSec = parseHmsToSec(timeMatch[1], timeMatch[2], timeMatch[3]);
        if (curSec >= 0) {
          emitConvertingProgress((curSec / activeDurationSec) * 100);
        }
      }
    });

    const [coreURL, wasmURL] = await Promise.all([
      fetchAsBlobUrl(`${FFMPEG_CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
      fetchAsBlobUrl(
        `${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`,
        'application/wasm',
        (pct, detail) => {
          onStageProgress?.({
            stage: 'loading_engine',
            percent: pct,
            detail,
          });
        },
      ),
    ]);
    const classWorkerURL = buildModuleWorkerShimBlobUrl(FFMPEG_WORKER_URL);

    onStageProgress?.({
      stage: 'loading_engine',
      percent: 99,
      detail: 'جاري تشغيل النواة...',
    });

    await ffmpeg.load({ coreURL, wasmURL, classWorkerURL });
    cachedFfmpeg = ffmpeg;
    return ffmpeg;
  })().catch((err) => {
    loadPromise = null;
    throw err;
  });

  return loadPromise;
}

function enqueueFfmpegTask<T>(task: () => Promise<T>): Promise<T> {
  const next = executionQueue.then(task, task);
  executionQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function mimeForExt(ext: string): string {
  const map: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    avi: 'video/x-msvideo',
    gif: 'image/gif',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    opus: 'audio/opus',
    flac: 'audio/flac',
    aiff: 'audio/aiff',
    png: 'image/png',
    jpg: 'image/jpeg',
    webp: 'image/webp',
  };
  return map[ext.toLowerCase()] || 'application/octet-stream';
}

function parsePositiveSec(raw: string): number | null {
  const v = Number(raw.trim());
  return Number.isFinite(v) && v >= 0 && raw.trim() !== '' ? v : null;
}

/**
 * Checks whether a container conversion (mp4 <-> mov <-> mkv) can use instant
 * lossless stream-copy remux (`-c copy`) instead of slow software re-encoding.
 */
export function canFastRemuxVideo(
  inputExt: string,
  options: VideoConversionOptions,
): boolean {
  const src = inputExt.toLowerCase();
  const remuxContainers = ['mp4', 'mov', 'mkv'];
  return (
    remuxContainers.includes(src) &&
    remuxContainers.includes(options.target) &&
    options.resolution === 'original' &&
    options.fps === 'original' &&
    options.rotateDeg === 0 &&
    options.quality === 'balanced' &&
    !options.muteAudio &&
    options.trimStartSec.trim() === '' &&
    options.trimEndSec.trim() === ''
  );
}

export function buildFastRemuxArgs(target: 'mp4' | 'mov' | 'mkv'): string[] {
  const extraMp4Flags = target === 'mp4' || target === 'mov' ? ['-movflags', '+faststart'] : [];
  return ['-y', '-i', '{{INPUT}}', '-c', 'copy', ...extraMp4Flags, '{{OUTPUT}}'];
}

export function buildVideoFfmpegArgs(
  options: VideoConversionOptions,
): { args: string[]; outputExt: string } {
  const target: VideoTargetFormat = options.target;
  const trimStart = parsePositiveSec(options.trimStartSec);
  const trimEnd = parsePositiveSec(options.trimEndSec);

  const preInputArgs: string[] = ['-y'];
  if (trimStart !== null) {
    preInputArgs.push('-ss', String(trimStart));
  }
  if (trimEnd !== null && (trimStart === null || trimEnd > trimStart)) {
    const duration = trimStart !== null ? trimEnd - trimStart : trimEnd;
    preInputArgs.push('-t', String(Number(duration.toFixed(2))));
  }

  const crfByQuality =
    options.quality === 'high' ? '20' : options.quality === 'compact' ? '30' : '24';

  const scaleFilters: string[] = [];
  if (options.rotateDeg === 90) scaleFilters.push('transpose=1');
  else if (options.rotateDeg === 180) scaleFilters.push('transpose=1,transpose=1');
  else if (options.rotateDeg === 270) scaleFilters.push('transpose=2');

  if (options.resolution === '1080p') {
    scaleFilters.push("scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease");
  } else if (options.resolution === '720p') {
    scaleFilters.push("scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease");
  } else if (options.resolution === '480p') {
    scaleFilters.push("scale='min(854,iw)':'min(480,ih)':force_original_aspect_ratio=decrease");
  }
  // Ensure even dimensions for YUV420p H.264/VP8 compatibility
  scaleFilters.push('pad=ceil(iw/2)*2:ceil(ih/2)*2');

  // Audio-only extractions — strictly strip video, subtitle & data streams
  if (['mp3', 'wav', 'm4a', 'ogg', 'opus', 'flac'].includes(target)) {
    const audioCodecArgs: Record<string, string[]> = {
      mp3: ['-vn', '-sn', '-dn', '-c:a', 'libmp3lame', '-b:a', options.quality === 'high' ? '320k' : '192k'],
      wav: ['-vn', '-sn', '-dn', '-c:a', 'pcm_s16le', '-ar', '44100'],
      m4a: ['-vn', '-sn', '-dn', '-c:a', 'aac', '-b:a', '192k'],
      ogg: ['-vn', '-sn', '-dn', '-c:a', 'libvorbis', '-q:a', '5'],
      opus: ['-vn', '-sn', '-dn', '-c:a', 'libopus', '-b:a', '128k'],
      flac: ['-vn', '-sn', '-dn', '-c:a', 'flac'],
    };
    return {
      args: [...preInputArgs, '-i', '{{INPUT}}', ...audioCodecArgs[target], '{{OUTPUT}}'],
      outputExt: target,
    };
  }

  // GIF (Optimized 2-Pass Palette in single filter_complex pass)
  if (target === 'gif') {
    const fpsVal = options.fps === 'original' ? 12 : Math.min(24, Number(options.fps));
    const widthLimit =
      options.resolution === '1080p'
        ? 720
        : options.resolution === '720p'
          ? 640
          : options.resolution === '480p'
            ? 480
            : options.quality === 'compact'
              ? 360
              : 480;
    const rotChain =
      options.rotateDeg === 90
        ? 'transpose=1,'
        : options.rotateDeg === 180
          ? 'transpose=1,transpose=1,'
          : options.rotateDeg === 270
            ? 'transpose=2,'
            : '';
    const filterComplex = `[0:v] ${rotChain}fps=${fpsVal},scale=${widthLimit}:-1:flags=lanczos,split [a][b];[a] palettegen [p];[b][p] paletteuse`;
    return {
      args: [
        ...preInputArgs,
        '-i',
        '{{INPUT}}',
        '-filter_complex',
        filterComplex,
        '-loop',
        '0',
        '{{OUTPUT}}',
      ],
      outputExt: 'gif',
    };
  }

  // WhatsApp / Telegram compact MP4 (ultrafast single-thread WASM tuning)
  if (target === 'mp4_whatsapp') {
    const waFilters = [
      ...(options.rotateDeg === 90
        ? ['transpose=1']
        : options.rotateDeg === 180
          ? ['transpose=1,transpose=1']
          : options.rotateDeg === 270
            ? ['transpose=2']
            : []),
      "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease",
      'pad=ceil(iw/2)*2:ceil(ih/2)*2',
    ];
    return {
      args: [
        ...preInputArgs,
        '-i',
        '{{INPUT}}',
        '-vf',
        waFilters.join(','),
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-threads',
        '1',
        '-crf',
        '28',
        '-pix_fmt',
        'yuv420p',
        ...(options.fps !== 'original' ? ['-r', String(Math.min(30, Number(options.fps)))] : ['-r', '30']),
        ...(options.muteAudio ? ['-an'] : ['-c:a', 'aac', '-b:a', '96k', '-ac', '2']),
        '-movflags',
        '+faststart',
        '{{OUTPUT}}',
      ],
      outputExt: 'mp4',
    };
  }

  const fpsArgs = options.fps !== 'original' ? ['-r', String(options.fps)] : [];
  const audioArgs = options.muteAudio ? ['-an'] : ['-c:a', 'aac', '-b:a', '160k'];

  // WebM — use fast VP8 realtime profile instead of painfully slow single-thread VP9
  if (target === 'webm') {
    const webmBitrate =
      options.quality === 'high' ? '2200k' : options.quality === 'compact' ? '1000k' : '1500k';
    const webmAudio = options.muteAudio ? ['-an'] : ['-c:a', 'libopus', '-b:a', '128k'];
    return {
      args: [
        ...preInputArgs,
        '-i',
        '{{INPUT}}',
        '-vf',
        scaleFilters.join(','),
        '-c:v',
        'libvpx',
        '-deadline',
        'realtime',
        '-cpu-used',
        '8',
        '-b:v',
        webmBitrate,
        '-threads',
        '1',
        ...fpsArgs,
        ...webmAudio,
        '{{OUTPUT}}',
      ],
      outputExt: 'webm',
    };
  }

  if (target === 'avi') {
    return {
      args: [
        ...preInputArgs,
        '-i',
        '{{INPUT}}',
        '-vf',
        scaleFilters.join(','),
        '-c:v',
        'mpeg4',
        '-threads',
        '1',
        '-q:v',
        options.quality === 'high' ? '3' : options.quality === 'compact' ? '9' : '5',
        ...fpsArgs,
        ...(options.muteAudio ? ['-an'] : ['-c:a', 'libmp3lame', '-b:a', '160k']),
        '{{OUTPUT}}',
      ],
      outputExt: 'avi',
    };
  }

  // mp4 / mov / mkv (single-thread ultrafast libx264)
  const extraMp4Flags = target === 'mp4' || target === 'mov' ? ['-movflags', '+faststart'] : [];
  return {
    args: [
      ...preInputArgs,
      '-i',
      '{{INPUT}}',
      '-vf',
      scaleFilters.join(','),
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-threads',
      '1',
      '-crf',
      crfByQuality,
      '-pix_fmt',
      'yuv420p',
      ...fpsArgs,
      ...audioArgs,
      ...extraMp4Flags,
      '{{OUTPUT}}',
    ],
    outputExt: target,
  };
}

export function buildAudioFfmpegArgs(
  options: AudioConversionOptions,
): { args: string[]; outputExt: string } {
  const preInput: string[] = ['-y'];
  const trimStart = parsePositiveSec(options.trimStartSec);
  const trimEnd = parsePositiveSec(options.trimEndSec);
  if (trimStart !== null) {
    preInput.push('-ss', String(trimStart));
  }
  if (trimEnd !== null && (trimStart === null || trimEnd > trimStart)) {
    const dur = trimStart !== null ? trimEnd - trimStart : trimEnd;
    preInput.push('-t', String(Number(dur.toFixed(2))));
  }

  const afParts: string[] = [];
  if (Math.abs((options.speed || 1) - 1) > 0.02) {
    const s = Math.max(0.5, Math.min(2.0, Number(options.speed) || 1));
    afParts.push(`atempo=${s.toFixed(2)}`);
  }
  if (options.normalizeLoudness) {
    afParts.push('loudnorm=I=-14:TP=-1.5:LRA=11');
  }

  const afArgs = afParts.length > 0 ? ['-af', afParts.join(',')] : [];
  const commonAudio = [
    '-vn',
    '-sn',
    '-dn',
    '-ar',
    String(options.sampleRate),
    '-ac',
    options.channels === 'mono' ? '1' : '2',
  ];

  const bitrate = `${options.bitrateKbps}k`;
  const codecByTarget: Record<string, string[]> = {
    mp3: ['-c:a', 'libmp3lame', '-b:a', bitrate],
    wav: ['-c:a', 'pcm_s16le'],
    m4a: ['-c:a', 'aac', '-b:a', bitrate],
    ogg: ['-c:a', 'libvorbis', '-b:a', bitrate],
    opus: ['-c:a', 'libopus', '-b:a', bitrate],
    flac: ['-c:a', 'flac'],
    aiff: ['-c:a', 'pcm_s16be'],
  };

  return {
    args: [
      ...preInput,
      '-i',
      '{{INPUT}}',
      ...afArgs,
      ...commonAudio,
      ...(codecByTarget[options.target] || ['-c:a', 'aac']),
      '{{OUTPUT}}',
    ],
    outputExt: options.target,
  };
}

/**
 * Executes a sanitized FFmpeg.wasm command on an in-memory File inside an isolated MEMFS task,
 * with streaming engine progress, stderr log parsing, and optional automatic fallback attempts.
 */
export async function runFfmpegArgsOnFile(
  file: File,
  rawArgs: string[],
  outputExt: string,
  onProgress?: (pct: number) => void,
  onStageProgress?: (update: ConverterStageUpdate) => void,
  fallbackAttempts?: FfmpegFallbackAttempt[],
): Promise<FfmpegRunResult> {
  return enqueueFfmpegTask(async () => {
    const ffmpeg = await getFfmpegRuntime(undefined, onStageProgress);
    const jobId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const inExt = getFileExtension(file.name) || 'bin';
    const inputMemfs = `in_${jobId}.${inExt}`;

    onStageProgress?.({
      stage: 'reading',
      percent: 15,
      detail: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
    });
    const bytes = new Uint8Array(await file.arrayBuffer());
    await ffmpeg.writeFile(inputMemfs, bytes);
    onStageProgress?.({ stage: 'reading', percent: 100 });

    const attempts: Array<FfmpegFallbackAttempt> = [
      { args: rawArgs, outputExt },
      ...(fallbackAttempts || []),
    ];

    const createdOutputs: string[] = [];
    activeProgressListener = onProgress || null;
    activeStageListener = onStageProgress || null;

    try {
      let lastCode = -1;

      for (let i = 0; i < attempts.length; i++) {
        const attempt = attempts[i];
        const cleanOutExt = attempt.outputExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
        const outputMemfs = `out_${jobId}_${i}.${cleanOutExt}`;
        createdOutputs.push(outputMemfs);

        const resolvedArgs = resolveFfmpegArgs(attempt.args, inputMemfs, outputMemfs);

        recentStderrLines = [];
        activeDurationSec = null;
        activeMaxPct = 0;
        onStageProgress?.({
          stage: 'converting',
          percent: 2,
          detail: i > 0 ? 'تبديل تلقائي لمسار ترميز متوافق...' : undefined,
        });

        const code = await ffmpeg.exec(resolvedArgs);
        lastCode = code;

        if (code === 0) {
          const data = await ffmpeg.readFile(outputMemfs);
          const outBytes =
            typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
          if (outBytes.byteLength > 0) {
            onProgress?.(100);
            onStageProgress?.({ stage: 'done', percent: 100 });
            return {
              blob: new Blob([outBytes], { type: mimeForExt(cleanOutExt) }),
              ext: cleanOutExt,
              noticeMessage: attempt.noticeMessage,
            };
          }
        }
      }

      throw new Error(
        `تعذر إتمام التحويل عبر محرك الوسائط (رمز ${lastCode})${formatRecentStderrHint()}`,
      );
    } finally {
      activeProgressListener = null;
      activeStageListener = null;
      activeDurationSec = null;
      activeMaxPct = 0;
      await ffmpeg.deleteFile(inputMemfs).catch(() => undefined);
      for (const outPath of createdOutputs) {
        await ffmpeg.deleteFile(outPath).catch(() => undefined);
      }
    }
  });
}

/**
 * High-level video conversion helper with:
 * 1. Instant lossless `-c copy` remux for compatible container swaps (auto-falls back to transcode)
 * 2. Automatic audio codec fallback (`opus`/`ogg` -> `m4a`/`mp3`) if WASM codec exits non-zero
 * 3. Frame extraction ZIP support
 */
export async function convertVideoFile(
  file: File,
  options: VideoConversionOptions,
  onProgress?: (pct: number) => void,
  onStageProgress?: (update: ConverterStageUpdate) => void,
): Promise<FfmpegRunResult> {
  if (options.target === 'frames_png' || options.target === 'frames_jpg') {
    const res = await extractVideoFramesZip(file, options, onProgress, onStageProgress);
    return { blob: res.blob, ext: 'zip' };
  }

  const inExt = getFileExtension(file.name);
  const { args: primaryArgs, outputExt } = buildVideoFfmpegArgs(options);

  // Instant stream-copy remux for compatible container swaps, with seamless transcode fallback
  if (canFastRemuxVideo(inExt, options)) {
    const remuxTarget = options.target as 'mp4' | 'mov' | 'mkv';
    const remuxArgs = buildFastRemuxArgs(remuxTarget);
    const res = await runFfmpegArgsOnFile(
      file,
      remuxArgs,
      remuxTarget,
      onProgress,
      onStageProgress,
      [
        {
          args: primaryArgs,
          outputExt,
        },
      ],
    );
    return {
      ...res,
      noticeMessage:
        res.noticeMessage ||
        'تم تغيير الحاوية بنسخ مباشر فائق السرعة بدون إعادة ضغط.',
    };
  }

  // Audio-only extraction fallback when libopus/libvorbis fails in single-thread WASM
  const fallbacks: FfmpegFallbackAttempt[] = [];
  if (options.target === 'opus' || options.target === 'ogg') {
    const aacFallback = buildVideoFfmpegArgs({ ...options, target: 'm4a' });
    const mp3Fallback = buildVideoFfmpegArgs({ ...options, target: 'mp3' });
    fallbacks.push(
      {
        args: aacFallback.args,
        outputExt: 'm4a',
        noticeMessage: `تعذر ترميز ${options.target.toUpperCase()} لهذا الملف — تم الاستخراج تلقائياً بصيغة M4A (AAC).`,
      },
      {
        args: mp3Fallback.args,
        outputExt: 'mp3',
        noticeMessage: `تعذر ترميز ${options.target.toUpperCase()} لهذا الملف — تم الاستخراج تلقائياً بصيغة MP3.`,
      },
    );
  } else if (options.target === 'webm' && !options.muteAudio) {
    // If libopus audio inside WebM fails, retry with libvorbis
    const vorbisArgs = primaryArgs.map((tok) => (tok === 'libopus' ? 'libvorbis' : tok));
    fallbacks.push({
      args: vorbisArgs,
      outputExt: 'webm',
      noticeMessage: 'تم ترميز صوت WebM تلقائياً بترميز Vorbis المتوافق.',
    });
  }

  return runFfmpegArgsOnFile(
    file,
    primaryArgs,
    outputExt,
    onProgress,
    onStageProgress,
    fallbacks.length > 0 ? fallbacks : undefined,
  );
}

/**
 * Extracts video frames (1fps or keyframes) into PNG or JPG and packages them into a ZIP Blob.
 */
export async function extractVideoFramesZip(
  file: File,
  options: VideoConversionOptions,
  onProgress?: (pct: number) => void,
  onStageProgress?: (update: ConverterStageUpdate) => void,
): Promise<{ blob: Blob; ext: 'zip'; frameCount: number }> {
  return enqueueFfmpegTask(async () => {
    const ffmpeg = await getFfmpegRuntime(undefined, onStageProgress);
    const jobId = `fr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const inExt = getFileExtension(file.name) || 'mp4';
    const imgExt = options.target === 'frames_jpg' ? 'jpg' : 'png';
    const inputMemfs = `in_${jobId}.${inExt}`;
    const framePrefix = `${jobId}_frame_`;

    onStageProgress?.({
      stage: 'reading',
      percent: 15,
      detail: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
    });
    await ffmpeg.writeFile(inputMemfs, new Uint8Array(await file.arrayBuffer()));
    onStageProgress?.({ stage: 'reading', percent: 100 });

    activeProgressListener = onProgress || null;
    activeStageListener = onStageProgress || null;
    recentStderrLines = [];
    activeDurationSec = null;
    activeMaxPct = 0;

    const createdFiles: string[] = [];
    try {
      const vfParts: string[] = [];
      if (options.frameMode === 'keyframes') {
        vfParts.push("select='eq(pict_type,I)'");
      } else {
        vfParts.push('fps=1');
      }
      if (options.resolution === '720p') vfParts.push('scale=1280:-2');
      else if (options.resolution === '480p') vfParts.push('scale=854:-2');

      const args = [
        '-y',
        ...(parsePositiveSec(options.trimStartSec) !== null
          ? ['-ss', String(parsePositiveSec(options.trimStartSec))]
          : []),
        '-i',
        inputMemfs,
        '-vf',
        vfParts.join(','),
        ...(options.frameMode === 'keyframes' ? ['-vsync', 'vfr'] : []),
        ...(imgExt === 'jpg' ? ['-q:v', '2'] : []),
        `${framePrefix}%04d.${imgExt}`,
      ];

      onStageProgress?.({ stage: 'converting', percent: 5 });
      const code = await ffmpeg.exec(args);
      if (code !== 0) {
        throw new Error(`تعذر استخراج الإطارات (رمز ${code})${formatRecentStderrHint()}`);
      }

      const entries: ZipEntryInput[] = [];
      if (typeof ffmpeg.listDir === 'function') {
        const listing = await ffmpeg.listDir('/');
        const matched = listing
          .filter((item) => !item.isDir && item.name.startsWith(framePrefix))
          .sort((a, b) => a.name.localeCompare(b.name));
        for (let idx = 0; idx < matched.length; idx++) {
          const fname = matched[idx].name;
          createdFiles.push(fname);
          const raw = await ffmpeg.readFile(fname);
          const bytes =
            typeof raw === 'string' ? new TextEncoder().encode(raw) : new Uint8Array(raw);
          entries.push({
            filename: `frame_${String(idx + 1).padStart(4, '0')}.${imgExt}`,
            content: bytes,
          });
        }
      }

      if (entries.length === 0) {
        throw new Error('لم يتم العثور على إطارات قابلة للاستخراج.');
      }

      onProgress?.(100);
      onStageProgress?.({ stage: 'done', percent: 100 });
      return {
        blob: buildZipBlob(entries),
        ext: 'zip',
        frameCount: entries.length,
      };
    } finally {
      activeProgressListener = null;
      activeStageListener = null;
      activeDurationSec = null;
      activeMaxPct = 0;
      await ffmpeg.deleteFile(inputMemfs).catch(() => undefined);
      for (const f of createdFiles) {
        await ffmpeg.deleteFile(f).catch(() => undefined);
      }
    }
  });
}
