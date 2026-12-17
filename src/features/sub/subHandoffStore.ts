/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * In-memory handoff channel from `Txt to Audio` Studio to `Sub` Studio.
 * Strictly transient in JS heap memory — never persisted to localStorage,
 * IndexedDB, or any server storage.
 */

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

let pendingHandoff: PendingSubHandoff | null = null;
let pendingBgReHandoff: PendingBgReHandoff | null = null;
let pendingEditorialCoverHandoff: PendingEditorialCoverHandoff | null = null;
let pendingDesignImageHandoff: PendingDesignImageHandoff | null = null;
let pendingVoiceCloningHandoff: PendingVoiceCloningHandoff | null = null;
let pendingAudioLabHandoff: PendingAudioLabHandoff | null = null;

export function setPendingSubHandoff(payload: PendingSubHandoff): void {
  pendingHandoff = payload;
}

export function consumePendingSubHandoff(): PendingSubHandoff | null {
  const current = pendingHandoff;
  pendingHandoff = null;
  return current;
}

export function setPendingBgReHandoff(payload: PendingBgReHandoff): void {
  pendingBgReHandoff = payload;
}

export function consumePendingBgReHandoff(): PendingBgReHandoff | null {
  const current = pendingBgReHandoff;
  pendingBgReHandoff = null;
  return current;
}

export function setPendingEditorialCoverHandoff(payload: PendingEditorialCoverHandoff): void {
  pendingEditorialCoverHandoff = payload;
}

export function consumePendingEditorialCoverHandoff(): PendingEditorialCoverHandoff | null {
  const current = pendingEditorialCoverHandoff;
  pendingEditorialCoverHandoff = null;
  return current;
}

export function setPendingDesignImageHandoff(payload: PendingDesignImageHandoff): void {
  pendingDesignImageHandoff = payload;
}

export function consumePendingDesignImageHandoff(): PendingDesignImageHandoff | null {
  const current = pendingDesignImageHandoff;
  pendingDesignImageHandoff = null;
  return current;
}

export function setPendingVoiceCloningHandoff(payload: PendingVoiceCloningHandoff): void {
  pendingVoiceCloningHandoff = payload;
}

export function consumePendingVoiceCloningHandoff(): PendingVoiceCloningHandoff | null {
  const current = pendingVoiceCloningHandoff;
  pendingVoiceCloningHandoff = null;
  return current;
}

export function setPendingAudioLabHandoff(payload: PendingAudioLabHandoff): void {
  pendingAudioLabHandoff = payload;
}

export function consumePendingAudioLabHandoff(): PendingAudioLabHandoff | null {
  const current = pendingAudioLabHandoff;
  pendingAudioLabHandoff = null;
  return current;
}
