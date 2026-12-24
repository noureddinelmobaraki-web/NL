/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

/**
 * Backward-compatible @deprecated shim over src/core/intentHandoffBus.ts.
 * Preserves all 6 channels, exact TypeScript interfaces, synchronous consume
 * semantics, and exact File object identity for existing studios & tests.
 */

import { consumeHandoff, stageHandoff } from '../../core/intentHandoffBus';

export interface PendingSubHandoff {
  file: File;
  lyrics: string;
  stem: string;
}

export interface PendingBgReHandoff {
  file: File;
}

export interface PendingEditorialCoverHandoff {
  file: File;
}

export interface PendingDesignImageHandoff {
  src: string;
  name: string;
  width?: number;
  height?: number;
}

export interface PendingVoiceCloningHandoff {
  file: File;
  name?: string;
  label?: string;
  source?: string;
}

export interface PendingAudioLabHandoff {
  file: File;
  title?: string;
  label?: string;
  source?: string;
}

/** @deprecated Prefer stageHandoff('sub', payload) from src/core/intentHandoffBus.ts */
export function setPendingSubHandoff(payload: PendingSubHandoff): void {
  stageHandoff('sub', payload, { kind: 'audio', blob: payload.file, blobName: payload.file.name });
}

/** @deprecated Prefer consumeHandoff<PendingSubHandoff>('sub') from src/core/intentHandoffBus.ts */
export function consumePendingSubHandoff(): PendingSubHandoff | null {
  return consumeHandoff<PendingSubHandoff>('sub')?.payload ?? null;
}

/** @deprecated Prefer stageHandoff('bgRe', payload) from src/core/intentHandoffBus.ts */
export function setPendingBgReHandoff(payload: PendingBgReHandoff): void {
  stageHandoff('bgRe', payload, { kind: 'image', blob: payload.file, blobName: payload.file.name });
}

/** @deprecated Prefer consumeHandoff<PendingBgReHandoff>('bgRe') from src/core/intentHandoffBus.ts */
export function consumePendingBgReHandoff(): PendingBgReHandoff | null {
  return consumeHandoff<PendingBgReHandoff>('bgRe')?.payload ?? null;
}

/** @deprecated Prefer stageHandoff('editorialCover', payload) from src/core/intentHandoffBus.ts */
export function setPendingEditorialCoverHandoff(payload: PendingEditorialCoverHandoff): void {
  stageHandoff('editorialCover', payload, {
    kind: 'image',
    blob: payload.file,
    blobName: payload.file.name,
  });
}

/** @deprecated Prefer consumeHandoff<PendingEditorialCoverHandoff>('editorialCover') from src/core/intentHandoffBus.ts */
export function consumePendingEditorialCoverHandoff(): PendingEditorialCoverHandoff | null {
  return consumeHandoff<PendingEditorialCoverHandoff>('editorialCover')?.payload ?? null;
}

/** @deprecated Prefer stageHandoff('designImage', payload) from src/core/intentHandoffBus.ts */
export function setPendingDesignImageHandoff(payload: PendingDesignImageHandoff): void {
  stageHandoff('designImage', payload, { kind: 'image' });
}

/** @deprecated Prefer consumeHandoff<PendingDesignImageHandoff>('designImage') from src/core/intentHandoffBus.ts */
export function consumePendingDesignImageHandoff(): PendingDesignImageHandoff | null {
  return consumeHandoff<PendingDesignImageHandoff>('designImage')?.payload ?? null;
}

/** @deprecated Prefer stageHandoff('voiceCloning', payload) from src/core/intentHandoffBus.ts */
export function setPendingVoiceCloningHandoff(payload: PendingVoiceCloningHandoff): void {
  stageHandoff('voiceCloning', payload, {
    kind: 'audio',
    blob: payload.file,
    blobName: payload.file.name,
    sourcePage: payload.source,
  });
}

/** @deprecated Prefer consumeHandoff<PendingVoiceCloningHandoff>('voiceCloning') from src/core/intentHandoffBus.ts */
export function consumePendingVoiceCloningHandoff(): PendingVoiceCloningHandoff | null {
  return consumeHandoff<PendingVoiceCloningHandoff>('voiceCloning')?.payload ?? null;
}

/** @deprecated Prefer stageHandoff('audioLab', payload) from src/core/intentHandoffBus.ts */
export function setPendingAudioLabHandoff(payload: PendingAudioLabHandoff): void {
  stageHandoff('audioLab', payload, {
    kind: 'audio',
    blob: payload.file,
    blobName: payload.file.name,
    sourcePage: payload.source,
  });
}

/** @deprecated Prefer consumeHandoff<PendingAudioLabHandoff>('audioLab') from src/core/intentHandoffBus.ts */
export function consumePendingAudioLabHandoff(): PendingAudioLabHandoff | null {
  return consumeHandoff<PendingAudioLabHandoff>('audioLab')?.payload ?? null;
}
