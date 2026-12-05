/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Cross-Studio Handoff Store for AI Video Studio (`/ai-video`).
 * Allows `/ai-images`, `/voice-cloning`, and `/txt-to-audio` to hand off
 * start frames, portraits, or driving audio directly into `/ai-video`.
 */

export type AiVideoHandoffTargetMode = 't2v' | 'i2v' | 'first_last' | 'lipsync' | 'upscale';

export interface PendingAiVideoHandoff {
  file?: File;
  imageUrl?: string;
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
  prompt?: string;
  targetMode: AiVideoHandoffTargetMode;
  preferredModelId?: string;
  stem?: string;
}

let pendingAiVideoHandoff: PendingAiVideoHandoff | null = null;

export function setPendingAiVideoHandoff(payload: PendingAiVideoHandoff | null): void {
  pendingAiVideoHandoff = payload;
}

export function consumePendingAiVideoHandoff(): PendingAiVideoHandoff | null {
  const current = pendingAiVideoHandoff;
  pendingAiVideoHandoff = null;
  return current;
}

export function peekPendingAiVideoHandoff(): PendingAiVideoHandoff | null {
  return pendingAiVideoHandoff;
}

export const stageAiVideoHandoff = setPendingAiVideoHandoff;
export const consumeAiVideoHandoff = consumePendingAiVideoHandoff;
export const peekAiVideoHandoff = peekPendingAiVideoHandoff;
