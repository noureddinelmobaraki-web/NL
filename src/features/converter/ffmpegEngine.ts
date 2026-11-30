/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dynamic Zero-Bundle Single-Thread FFmpeg.wasm Runtime Engine.
 * Loaded strictly on-demand via CDN dynamic import + same-origin
 * Blob Worker wrapper so ZERO COOP/COEP headers or SharedArrayBuffer are required.
 */

import { buildZipBlob, type ZipEntryInput } from '../sub/zipBuilder';
import type {
  AudioConversionOptions,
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
  off?(event: 'progress', cb: (evt: { progress: number; time: number }) => void): void;
  writeFile(path: string, data: Uint8Array): Promise<boolean>;
  readFile(path: string): Promise<Uint8Array | string>;
  deleteFile(path: string): Promise<boolean>;
  listDir?(path: string): Promise<Array<{ name: string; isDir: boolean }>>;
  exec(args: string[]): Promise<number>;
}

let cachedFfmpeg: FfmpegInstance | null = null;
let loadPromise: Promise<FfmpegInstance> | null = null;
let executionQueue: Promise<unknown> = Promise.resolve();
let activeProgressListener: ((pct: number) => void) | null = null;

async function fetchAsBlobUrl(url: string, mimeType: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`تعذر تحميل محرك المعالجة (${res.status}).`);
  }
  const buf = await res.arrayBuffer();
  return URL.createObjectURL(new Blob([buf], { type: mimeType }));
}

function buildModuleWorkerShimBlobUrl(workerEntryUrl: string): string {
  const shimSource = `import "${workerEntryUrl}";\n`;
  return URL.createObjectURL(new Blob([shimSource], { type: 'text/javascript' }));
}

export async function getFfmpegRuntime(
  onStatus?: (message: string) => void,
): Promise<FfmpegInstance> {
  if (cachedFfmpeg) return cachedFfmpeg;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    onStatus?.('جاري تهيئة محرك الوسائط داخل المتصفح...');
    const mod = (await import(/* @vite-ignore */ FFMPEG_ESM_URL)) as {
      FFmpeg: new () => FfmpegInstance;
    };
    const ffmpeg = new mod.FFmpeg();
    ffmpeg.on('progress', ({ progress }) => {
      if (activeProgressListener && Number.isFinite(progress)) {
        const pct = Math.max(0, Math.min(99, Math.round(progress * 100)));
        activeProgressListener(pct);
      }
    });

    const [coreURL, wasmURL] = await Promise.all([
      fetchAsBlobUrl(`${FFMPEG_CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
      fetchAsBlobUrl(`${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
    ]);
    const classWorkerURL = buildModuleWorkerShimBlobUrl(FFMPEG_WORKER_URL);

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
  // Ensure even dimensions for YUV420p H.264/VP9 compatibility
  scaleFilters.push('pad=ceil(iw/2)*2:ceil(ih/2)*2');

  // Audio-only extractions
  if (['mp3', 'wav', 'm4a', 'ogg', 'opus', 'flac'].includes(target)) {
    const audioCodecArgs: Record<string, string[]> = {
      mp3: ['-vn', '-c:a', 'libmp3lame', '-b:a', options.quality === 'high' ? '320k' : '192k'],
      wav: ['-vn', '-c:a', 'pcm_s16le', '-ar', '44100'],
      m4a: ['-vn', '-c:a', 'aac', '-b:a', '192k'],
      ogg: ['-vn', '-c:a', 'libvorbis', '-q:a', '5'],
      opus: ['-vn', '-c:a', 'libopus', '-b:a', '128k'],
      flac: ['-vn', '-c:a', 'flac'],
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

  // WhatsApp / Telegram compact MP4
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
        'veryfast',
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

  if (target === 'webm') {
    const webmAudio = options.muteAudio ? ['-an'] : ['-c:a', 'libopus', '-b:a', '128k'];
    return {
      args: [
        ...preInputArgs,
        '-i',
        '{{INPUT}}',
        '-vf',
        scaleFilters.join(','),
        '-c:v',
        'libvpx-vp9',
        '-crf',
        options.quality === 'high' ? '26' : options.quality === 'compact' ? '38' : '32',
        '-b:v',
        '0',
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
        '-q:v',
        options.quality === 'high' ? '3' : options.quality === 'compact' ? '9' : '5',
        ...fpsArgs,
        ...(options.muteAudio ? ['-an'] : ['-c:a', 'libmp3lame', '-b:a', '160k']),
        '{{OUTPUT}}',
      ],
      outputExt: 'avi',
    };
  }

  // mp4 / mov / mkv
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
      'veryfast',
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
 * Executes a sanitized FFmpeg.wasm command on an in-memory File inside an isolated MEMFS task.
 */
export async function runFfmpegArgsOnFile(
  file: File,
  rawArgs: string[],
  outputExt: string,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; ext: string }> {
  return enqueueFfmpegTask(async () => {
    const ffmpeg = await getFfmpegRuntime();
    const jobId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const inExt = getFileExtension(file.name) || 'bin';
    const cleanOutExt = outputExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';

    const inputMemfs = `in_${jobId}.${inExt}`;
    const outputMemfs = `out_${jobId}.${cleanOutExt}`;
    const resolvedArgs = resolveFfmpegArgs(rawArgs, inputMemfs, outputMemfs);

    const bytes = new Uint8Array(await file.arrayBuffer());
    await ffmpeg.writeFile(inputMemfs, bytes);

    activeProgressListener = onProgress || null;
    try {
      const code = await ffmpeg.exec(resolvedArgs);
      if (code !== 0) {
        throw new Error(`تعذر إتمام التحويل عبر محرك الوسائط (رمز ${code}).`);
      }
      const data = await ffmpeg.readFile(outputMemfs);
      const outBytes =
        typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
      if (outBytes.byteLength === 0) {
        throw new Error('ملف المخرج فارغ بعد المعالجة.');
      }
      onProgress?.(100);
      return {
        blob: new Blob([outBytes], { type: mimeForExt(cleanOutExt) }),
        ext: cleanOutExt,
      };
    } finally {
      activeProgressListener = null;
      await ffmpeg.deleteFile(inputMemfs).catch(() => undefined);
      await ffmpeg.deleteFile(outputMemfs).catch(() => undefined);
    }
  });
}

/**
 * Extracts video frames (1fps or keyframes) into PNG or JPG and packages them into a ZIP Blob.
 */
export async function extractVideoFramesZip(
  file: File,
  options: VideoConversionOptions,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; ext: 'zip'; frameCount: number }> {
  return enqueueFfmpegTask(async () => {
    const ffmpeg = await getFfmpegRuntime();
    const jobId = `fr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const inExt = getFileExtension(file.name) || 'mp4';
    const imgExt = options.target === 'frames_jpg' ? 'jpg' : 'png';
    const inputMemfs = `in_${jobId}.${inExt}`;
    const framePrefix = `${jobId}_frame_`;

    await ffmpeg.writeFile(inputMemfs, new Uint8Array(await file.arrayBuffer()));
    activeProgressListener = onProgress || null;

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

      const code = await ffmpeg.exec(args);
      if (code !== 0) {
        throw new Error(`تعذر استخراج الإطارات (رمز ${code}).`);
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
      return {
        blob: buildZipBlob(entries),
        ext: 'zip',
        frameCount: entries.length,
      };
    } finally {
      activeProgressListener = null;
      await ffmpeg.deleteFile(inputMemfs).catch(() => undefined);
      for (const f of createdFiles) {
        await ffmpeg.deleteFile(f).catch(() => undefined);
      }
    }
  });
}
