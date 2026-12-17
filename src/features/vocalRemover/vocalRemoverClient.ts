/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Vocal Remover API Client & Schema Parameter Builders
 * - Builds strictly validated parameter maps for MVSEP, Cleanvoice v2, and Auphonic.
 * - Communicates exclusively through the NL Cloudflare Worker endpoints:
 *   POST /studio/vocal-remover/start
 *   GET  /studio/vocal-remover/poll?jobToken=...
 *   GET  /studio/vocal-remover/file?u=...&s=...
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';

export type VocalRemoverTab = 'separate' | 'speech' | 'master';
export type VocalRemoverEngine = 'mvsep' | 'cleanvoice' | 'auphonic' | 'local';
export type VocalRemoverOutputFormat = 'wav' | 'mp3' | 'flac';

export type MvsepModeId =
  | 'vocals_inst'
  | 'vocals_inst_mel'
  | 'stems_4'
  | 'stems_6'
  | 'karaoke'
  | 'dereverb'
  | 'denoise'
  | 'apollo';

export type VocalRemoverModeId =
  | MvsepModeId
  | 'cleanvoice_podcast'
  | 'auphonic_speech'
  | 'auphonic_master'
  | 'local_browser_denoise';

export interface MvsepAdvancedOptions {
  /** Override MVSEP add_opt1 variant (e.g., '171' 124-band, '81' 2025.07, '143' HyperACE v2) */
  modelVariant?: string;
  /** 'standard' (50% overlap -> '2') or 'hq' (87.5% overlap -> '8') */
  overlapQuality?: 'standard' | 'hq';
  /** For karaoke / dereverb: extract vocals first before processing */
  extractVocalsFirst?: boolean;
  /** For stems_4: 'htdemucs_ft' | 'htdemucs' | 'sc_former' */
  stems4Engine?: 'htdemucs_ft' | 'htdemucs' | 'sc_former';
  /** For stems_6: 'bs_roformer_6s' | 'htdemucs_6s' */
  stems6Engine?: 'bs_roformer_6s' | 'htdemucs_6s';
}

export interface CleanvoiceAdvancedOptions {
  remove_noise: boolean;
  studio_sound: boolean;
  fillers: boolean;
  stutters: boolean;
  long_silences: boolean;
  mouth_sounds: boolean;
  breath: 'natural' | boolean;
  muted: boolean;
  keep_music: boolean;
  normalize: boolean;
  target_lufs: -16 | -14;
}

export interface AuphonicAdvancedOptions {
  denoise: boolean;
  denoisemethod: 'dynamic' | 'speech_isolation' | 'classic' | 'static';
  denoiseamount: number;
  /** Applied ONLY when denoise === true and denoisemethod is dynamic | speech_isolation | static */
  deverbamount: number;
  filtering: boolean;
  filtermethod: 'autoeq' | 'hipfilter' | 'bwe' | 'studiovoice';
  leveler: boolean;
  normloudness: boolean;
  loudnesstarget: -14 | -16 | -23;
}

export interface VocalRemoverStem {
  id: string;
  label: string;
  labelAr: string;
  downloadUrl: string;
  mimeType: string;
}

export interface VocalRemoverStartResponse {
  ok: boolean;
  jobToken?: string;
  provider?: string;
  fallbackUsed?: boolean;
  message?: string;
  error?: string;
}

export interface VocalRemoverPollResponse {
  ok: boolean;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  message?: string;
  provider?: string;
  stems?: VocalRemoverStem[];
  error?: string;
}

export interface VocalRemoverPipelineResult {
  provider: string;
  stems: VocalRemoverStem[];
}

export const DEFAULT_CLEANVOICE_OPTIONS: CleanvoiceAdvancedOptions = {
  remove_noise: true,
  studio_sound: true,
  fillers: true,
  stutters: true,
  long_silences: false,
  mouth_sounds: true,
  breath: 'natural',
  muted: true,
  keep_music: false,
  normalize: true,
  target_lufs: -16,
};

export const DEFAULT_AUPHONIC_SPEECH_OPTIONS: AuphonicAdvancedOptions = {
  denoise: true,
  denoisemethod: 'speech_isolation',
  denoiseamount: 0,
  deverbamount: 50,
  filtering: true,
  filtermethod: 'studiovoice',
  leveler: true,
  normloudness: true,
  loudnesstarget: -16,
};

export const DEFAULT_AUPHONIC_MASTER_OPTIONS: AuphonicAdvancedOptions = {
  denoise: false,
  denoisemethod: 'dynamic',
  denoiseamount: 0,
  deverbamount: 0,
  filtering: true,
  filtermethod: 'autoeq',
  leveler: true,
  normloudness: true,
  loudnesstarget: -14,
};

/**
 * Pure MVSEP parameter builder matching verified MVSEP sep_type + add_opt1/add_opt2 table.
 * output_format: '1' = WAV 16-bit (default), '0' = MP3 320kbps, '2' = FLAC 16-bit lossless.
 */
export function buildMvsepParams(
  mode: MvsepModeId,
  outputFormat: VocalRemoverOutputFormat = 'wav',
  options: MvsepAdvancedOptions = {},
): {
  sep_type: string;
  add_opt1?: string;
  add_opt2?: string;
  output_format: '0' | '1' | '2';
} {
  const formatCode: '0' | '1' | '2' =
    outputFormat === 'mp3' ? '0' : outputFormat === 'flac' ? '2' : '1';
  const overlapOpt = options.overlapQuality === 'hq' ? '8' : '2';

  switch (mode) {
    case 'vocals_inst':
      return {
        sep_type: '40',
        add_opt1: options.modelVariant || '171',
        add_opt2: overlapOpt,
        output_format: formatCode,
      };
    case 'vocals_inst_mel':
      return {
        sep_type: '48',
        add_opt1: options.modelVariant || '4',
        add_opt2: overlapOpt,
        output_format: formatCode,
      };
    case 'stems_4':
      if (options.stems4Engine === 'sc_former') {
        return { sep_type: '150', output_format: formatCode };
      }
      return {
        sep_type: '20',
        add_opt1: options.stems4Engine === 'htdemucs' ? '1' : '0',
        output_format: formatCode,
      };
    case 'stems_6':
      if (options.stems6Engine === 'htdemucs_6s') {
        return { sep_type: '20', add_opt1: '2', output_format: formatCode };
      }
      return { sep_type: '63', output_format: formatCode };
    case 'karaoke':
      return {
        sep_type: '49',
        add_opt1: options.modelVariant || '8',
        add_opt2: options.extractVocalsFirst ? '1' : '0',
        output_format: formatCode,
      };
    case 'dereverb':
      return {
        sep_type: '22',
        add_opt1: options.modelVariant || '7',
        // MVSEP sep_type 22: add_opt2 '0' = extract vocals first (recommended for full mixes), '1' = use as is
        add_opt2: options.extractVocalsFirst === false ? '1' : '0',
        output_format: formatCode,
      };
    case 'denoise':
      return {
        sep_type: '47',
        add_opt1: options.modelVariant || '0',
        output_format: formatCode,
      };
    case 'apollo':
      return {
        sep_type: '51',
        add_opt1: options.modelVariant || '3',
        output_format: formatCode,
      };
  }
}

/**
 * Pure Cleanvoice v2 config builder.
 * CRITICAL SCHEMA RULES:
 * - Key for stuttering removal MUST be `stutters` (NEVER `stuttering`).
 * - `remove_noise` MUST ALWAYS be explicitly sent as boolean `true` or `false`.
 * - Deprecated `autoeq` MUST be omitted.
 */
export function buildCleanvoiceConfig(
  outputFormat: VocalRemoverOutputFormat = 'wav',
  options: Partial<CleanvoiceAdvancedOptions> = {},
): Record<string, unknown> {
  const merged: CleanvoiceAdvancedOptions = {
    ...DEFAULT_CLEANVOICE_OPTIONS,
    ...options,
  };
  return {
    remove_noise: Boolean(merged.remove_noise),
    studio_sound: Boolean(merged.studio_sound),
    fillers: Boolean(merged.fillers),
    stutters: Boolean(merged.stutters),
    long_silences: Boolean(merged.long_silences),
    mouth_sounds: Boolean(merged.mouth_sounds),
    breath: merged.breath === 'natural' ? 'natural' : Boolean(merged.breath),
    muted: Boolean(merged.muted),
    keep_music: Boolean(merged.keep_music),
    normalize: Boolean(merged.normalize),
    target_lufs: merged.target_lufs === -14 ? -14 : -16,
    export_format: outputFormat === 'mp3' ? 'mp3' : 'wav',
  };
}

const AUPHONIC_DEVERB_METHODS = new Set(['dynamic', 'speech_isolation', 'static']);

/**
 * Pure Auphonic algorithms builder.
 * CRITICAL SCHEMA RULE:
 * - Key MUST be `deverbamount` (NEVER `dereverb`).
 * - `deverbamount` is only included when `denoise === true` AND `denoisemethod` is
 *   `'dynamic'`, `'speech_isolation'`, or `'static'`.
 */
export function buildAuphonicAlgorithms(
  options: Partial<AuphonicAdvancedOptions> = {},
): Record<string, unknown> {
  const merged: AuphonicAdvancedOptions = {
    ...DEFAULT_AUPHONIC_SPEECH_OPTIONS,
    ...options,
  };
  const payload: Record<string, unknown> = {
    denoise: Boolean(merged.denoise),
    denoisemethod: merged.denoisemethod,
    denoiseamount: Number.isFinite(merged.denoiseamount) ? merged.denoiseamount : 0,
    filtering: Boolean(merged.filtering),
    filtermethod: merged.filtermethod,
    leveler: Boolean(merged.leveler),
    normloudness: Boolean(merged.normloudness),
    loudnesstarget: merged.loudnesstarget,
  };

  if (merged.denoise && AUPHONIC_DEVERB_METHODS.has(merged.denoisemethod)) {
    payload.deverbamount = Math.max(0, Math.min(100, Math.round(merged.deverbamount || 0)));
  }

  return payload;
}

export async function startVocalRemoverJob(params: {
  file: File;
  engine: Exclude<VocalRemoverEngine, 'local'>;
  mode: string;
  outputFormat: VocalRemoverOutputFormat;
  options?: Record<string, unknown>;
  signal?: AbortSignal;
}): Promise<VocalRemoverStartResponse> {
  const form = new FormData();
  form.append('file', params.file, params.file.name || 'audio.wav');
  form.append('engine', params.engine);
  form.append('mode', params.mode);
  form.append('outputFormat', params.outputFormat);
  if (params.options) {
    form.append('optionsJson', JSON.stringify(params.options));
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vocal-remover/start`, {
    method: 'POST',
    body: form,
    signal: params.signal,
  });

  const data = (await res.json().catch(() => ({}))) as VocalRemoverStartResponse;
  if (!res.ok || !data.ok || !data.jobToken) {
    throw new Error(
      data.error || data.message || 'تعذر بدء المعالجة الصوتية على الخادم. حاول مرة أخرى.',
    );
  }
  return data;
}

export async function pollVocalRemoverJob(
  jobToken: string,
  signal?: AbortSignal,
): Promise<VocalRemoverPollResponse> {
  const url = `${WORKER_STUDIO_BASE}/studio/vocal-remover/poll?jobToken=${encodeURIComponent(jobToken)}`;
  const res = await fetch(url, {
    method: 'GET',
    signal,
  });
  const data = (await res.json().catch(() => ({}))) as VocalRemoverPollResponse;
  if (!res.ok) {
    throw new Error(data.error || data.message || 'تعذر التحقق من حالة المعالجة الصوتية.');
  }
  return data;
}

export function resolveStemDownloadUrl(downloadUrl: string): string {
  if (/^https?:\/\//i.test(downloadUrl)) return downloadUrl;
  const cleanPath = downloadUrl.startsWith('/') ? downloadUrl : `/${downloadUrl}`;
  return `${WORKER_STUDIO_BASE}${cleanPath}`;
}

export async function fetchStemBlob(
  downloadUrl: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const resolved = resolveStemDownloadUrl(downloadUrl);
  const res = await fetch(resolved, { method: 'GET', signal });
  if (!res.ok) {
    throw new Error('تعذر تحميل المسار الصوتي الناتج.');
  }
  return res.blob();
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * End-to-end start + adaptive poll pipeline for cloud vocal separation & enhancement.
 */
export async function runVocalRemoverPipeline(params: {
  file: File;
  engine: Exclude<VocalRemoverEngine, 'local'>;
  mode: string;
  outputFormat: VocalRemoverOutputFormat;
  options?: Record<string, unknown>;
  onProgress?: (progress: number, statusMessage: string) => void;
  signal?: AbortSignal;
}): Promise<VocalRemoverPipelineResult> {
  params.onProgress?.(6, 'جارٍ رفع الملف الصوتي وتجهيز المحرك...');
  const started = await startVocalRemoverJob({
    file: params.file,
    engine: params.engine,
    mode: params.mode,
    outputFormat: params.outputFormat,
    options: params.options,
    signal: params.signal,
  });

  const jobToken = started.jobToken!;
  const maxPolls = 180; // up to ~12 minutes
  let lastProgress = 12;
  params.onProgress?.(lastProgress, started.message || 'تم إدراج الملف في طابور المعالجة...');

  for (let attempt = 0; attempt < maxPolls; attempt += 1) {
    const delayMs = attempt < 4 ? 2200 : attempt < 15 ? 3200 : 4500;
    await sleepWithAbort(delayMs, params.signal);

    const polled = await pollVocalRemoverJob(jobToken, params.signal);
    const nextProgress = Math.max(
      lastProgress,
      Math.min(98, typeof polled.progress === 'number' ? polled.progress : lastProgress + 2),
    );
    lastProgress = nextProgress;

    if (polled.status === 'completed' && Array.isArray(polled.stems) && polled.stems.length > 0) {
      params.onProgress?.(100, 'اكتملت المعالجة بنجاح.');
      return {
        provider: polled.provider || started.provider || params.engine,
        stems: polled.stems.map((stem) => ({
          ...stem,
          downloadUrl: resolveStemDownloadUrl(stem.downloadUrl),
        })),
      };
    }

    if (polled.status === 'failed') {
      throw new Error(polled.error || polled.message || 'فشلت المعالجة الصوتية على الخادم.');
    }

    params.onProgress?.(
      nextProgress,
      polled.message ||
        (polled.status === 'queued'
          ? 'الملف في قائمة الانتظار...'
          : 'جارٍ معالجة وفصل الطبقات الصوتية...'),
    );
  }

  throw new Error('انتهت مهلة المعالجة الصوتية. حاول استخدام ملف أقصر أو محرك آخر.');
}
