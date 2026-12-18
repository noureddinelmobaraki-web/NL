/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pre-Transcription Vocal Isolation Client for `/sub` Studio.
 * - Routes through `/studio/vocal-remover/start` + `/studio/vocal-remover/poll`
 *   using MVSEP BS-RoFormer (`vocals_inst`, MP3 320 kbps for fast Whisper transfer)
 *   with automatic HF ZeroGPU fallback inside the Cloudflare Worker.
 * - Supports in-memory per-file caching and instant cancellation via AbortSignal.
 * - Never mutates or replaces the user's original song used for playback & export.
 */

import {
  fetchStemBlob,
  runVocalRemoverPipeline,
  type VocalRemoverPipelineResult,
} from '../vocalRemover/vocalRemoverClient';

export interface VocalIsolationCacheEntry {
  key: string;
  file: File;
}

export interface VocalIsolationCacheRef {
  current: VocalIsolationCacheEntry | null;
}

export function buildVocalCacheKey(file: {
  name: string;
  size: number;
  lastModified: number;
}): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export async function isolateVocalsForSub(params: {
  file: File;
  onProgress?: (percent: number, message: string) => void;
  signal?: AbortSignal;
  pipelineRunner?: typeof runVocalRemoverPipeline;
  stemFetcher?: typeof fetchStemBlob;
}): Promise<File> {
  const runner = params.pipelineRunner ?? runVocalRemoverPipeline;
  const fetcher = params.stemFetcher ?? fetchStemBlob;

  const result: VocalRemoverPipelineResult = await runner({
    file: params.file,
    engine: 'mvsep',
    mode: 'vocals_inst',
    outputFormat: 'mp3',
    options: {
      sep_type: '40',
      add_opt1: '81',
      add_opt2: '2',
      output_format: '0',
    },
    onProgress: (rawPct, msg) => {
      // Map 0..100 into 6..32% of Sub alignment progress
      const mapped = Math.max(6, Math.min(32, Math.round(6 + (rawPct / 100) * 26)));
      params.onProgress?.(mapped, msg || 'جارٍ عزل صوت المغني عن الموسيقى قبل التفريغ...');
    },
    signal: params.signal,
  });

  const vocalStem =
    result.stems.find((s) => /vocal|lead|voice/i.test(`${s.id} ${s.label}`)) ?? result.stems[0];

  if (!vocalStem) {
    throw new Error('لم يتم العثور على مسار الصوت المعزول من الخادم.');
  }

  params.onProgress?.(34, 'جارٍ تنزيل المسار الصوتي المعزول لتمريره إلى محرك التفريغ...');
  const blob = await fetcher(vocalStem.downloadUrl, params.signal);
  const baseName = (params.file.name || 'audio').replace(/\.[^.]+$/, '');
  const ext = (vocalStem.mimeType || blob.type || '').includes('wav') ? 'wav' : 'mp3';
  const mime = vocalStem.mimeType || blob.type || (ext === 'wav' ? 'audio/wav' : 'audio/mpeg');
  const isolatedFile = new File([blob], `${baseName}_vocals_isolated.${ext}`, {
    type: mime,
  });
  params.onProgress?.(35, 'اكتمل عزل صوت المغني — جارٍ بدء التفريغ الصوتي...');
  return isolatedFile;
}

/**
 * Isolates vocals with in-memory per-file caching so re-running alignment on the same
 * audio file reuses the already-isolated vocal stem without repeating cloud separation.
 */
export async function isolateVocalsWithCache(params: {
  file: File;
  cacheRef: VocalIsolationCacheRef;
  onProgress?: (percent: number, message: string) => void;
  signal?: AbortSignal;
  isolateFn?: typeof isolateVocalsForSub;
}): Promise<File> {
  if (params.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const key = buildVocalCacheKey(params.file);
  if (params.cacheRef.current && params.cacheRef.current.key === key) {
    params.onProgress?.(35, 'تم استخدام مسار الصوت المعزول المحفوظ مسبقاً...');
    return params.cacheRef.current.file;
  }

  const isolator = params.isolateFn ?? isolateVocalsForSub;
  const isolatedFile = await isolator({
    file: params.file,
    onProgress: params.onProgress,
    signal: params.signal,
  });

  if (params.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  params.cacheRef.current = { key, file: isolatedFile };
  return isolatedFile;
}
