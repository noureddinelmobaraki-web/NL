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

let pendingHandoff: PendingSubHandoff | null = null;

export function setPendingSubHandoff(payload: PendingSubHandoff): void {
  pendingHandoff = payload;
}

export function consumePendingSubHandoff(): PendingSubHandoff | null {
  const current = pendingHandoff;
  pendingHandoff = null;
  return current;
}
