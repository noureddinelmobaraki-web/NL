/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Client for NL Converter AI Command Bar (`POST /studio/convert-ai`).
 * Privacy Guarantee: sends ONLY local file metadata (name, extension, mime, size, dimensions)
 * and the user's instruction — ZERO file bytes are ever transmitted.
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import type { ConvertAiPlan, ConverterQueueItem } from './converter.types';
import { sanitizeFfmpegArgs } from './ffmpegSanitizer';

export interface ConvertAiFileMetadataPayload {
  name: string;
  ext: string;
  mime: string;
  sizeMb: number;
  category: ConverterQueueItem['category'];
  durationSec?: number;
  width?: number;
  height?: number;
}

export async function requestAiConversionPlan(
  instruction: string,
  queue: ConverterQueueItem[],
  signal?: AbortSignal,
): Promise<ConvertAiPlan> {
  const trimmed = instruction.trim();
  if (!trimmed) {
    throw new Error('اكتب وصف التحويل المطلوب أولاً.');
  }

  const files: ConvertAiFileMetadataPayload[] = queue.slice(0, 25).map((item) => ({
    name: item.name,
    ext: item.ext,
    mime: item.mime,
    sizeMb: Number((item.sizeBytes / (1024 * 1024)).toFixed(2)),
    category: item.category,
    durationSec: item.durationSec,
    width: item.width,
    height: item.height,
  }));

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/convert-ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ instruction: trimmed, files }),
    signal,
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { detail?: string; error?: string } | null;
    throw new Error(
      errBody?.detail || errBody?.error || `تعذر تحليل طلب التحويل (${res.status}).`,
    );
  }

  const plan = (await res.json()) as ConvertAiPlan;
  if (!plan || !plan.ok || !plan.engine || !plan.outputExt) {
    throw new Error('استجابة خطة التحويل غير مكتملة.');
  }

  if (plan.engine === 'ffmpeg') {
    plan.ffmpegArgs = sanitizeFfmpegArgs(plan.ffmpegArgs);
  }

  return plan;
}
