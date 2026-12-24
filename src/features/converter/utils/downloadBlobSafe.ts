/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

/**
 * Safari/iOS-safe Blob download helper.
 * Defers URL.revokeObjectURL by 1500ms so WebKit does not abort the download
 * before the file stream opens.
 */
export const DEFAULT_DOWNLOAD_REVOKE_DELAY_MS = 1500;

export function downloadBlobSafe(
  blob: Blob,
  filename: string,
  revokeDelayMs: number = DEFAULT_DOWNLOAD_REVOKE_DELAY_MS,
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }, Math.max(0, revokeDelayMs));
  }
}
