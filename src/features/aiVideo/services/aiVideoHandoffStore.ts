/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

/**
 * Backward-compatible @deprecated shim over src/core/intentHandoffBus.ts.
 * Preserves all 16 PendingAiVideoHandoff fields and all 6 exported functions/aliases.
 */

import {
  clearExpiredHandoffs,
  consumeHandoff,
  peekHandoff,
  stageHandoff,
} from '../../../core/intentHandoffBus';

export type AiVideoHandoffTargetMode = 't2v' | 'i2v' | 'first_last' | 'lipsync' | 'upscale';

export interface PendingAiVideoHandoff {
  file?: File;
  imageUrl?: string;
  prompt?: string;
  targetMode: AiVideoHandoffTargetMode;
  sourceStudio?: string;
  sourceImageBlob?: Blob;
  sourceImageUrl?: string;
  sourceImageBase64?: string;
  endImageBlob?: Blob;
  endImageUrl?: string;
  endImageBase64?: string;
  drivingAudioBlob?: Blob;
  drivingAudioUrl?: string;
  drivingAudioBase64?: string;
  preferredModelId?: string;
  stem?: string;
}

/** @deprecated Prefer stageHandoff('aiVideo', payload) from src/core/intentHandoffBus.ts */
export function setPendingAiVideoHandoff(payload: PendingAiVideoHandoff | null): void {
  if (!payload) {
    consumeHandoff('aiVideo');
    clearExpiredHandoffs();
    return;
  }
  const primaryBlob = payload.file ?? payload.sourceImageBlob ?? payload.drivingAudioBlob;
  stageHandoff('aiVideo', payload, {
    kind: payload.targetMode === 'lipsync' ? 'audio' : 'image',
    blob: primaryBlob,
    blobName: payload.file?.name,
    sourcePage: payload.sourceStudio,
  });
}

/** @deprecated Prefer consumeHandoff<PendingAiVideoHandoff>('aiVideo') from src/core/intentHandoffBus.ts */
export function consumePendingAiVideoHandoff(): PendingAiVideoHandoff | null {
  return consumeHandoff<PendingAiVideoHandoff>('aiVideo')?.payload ?? null;
}

/** @deprecated Prefer peekHandoff<PendingAiVideoHandoff>('aiVideo') from src/core/intentHandoffBus.ts */
export function peekPendingAiVideoHandoff(): PendingAiVideoHandoff | null {
  return peekHandoff<PendingAiVideoHandoff>('aiVideo')?.payload ?? null;
}

export const stageAiVideoHandoff = setPendingAiVideoHandoff;
export const consumeAiVideoHandoff = consumePendingAiVideoHandoff;
export const peekAiVideoHandoff = peekPendingAiVideoHandoff;
