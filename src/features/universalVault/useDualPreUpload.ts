/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Dual-Purpose Silent Pre-Upload Hook for Hybrid Offline + Cloud Tools:
 * - On file selection/drop (even in local/offline modes), uploads ONCE in the background
 *   to `uploads` and caches `{ vaultPath, uploadId, fileUrl }` keyed by file fingerprint.
 * - Switching to Cloud processing sends `preStagedVaultPath` for instant zero-double-upload execution.
 */

import { useCallback, useRef } from 'react';
import { useAuthSessionOptional } from '../../context/AuthContext';
import {
  buildFileFingerprint,
  getCachedPreStagedVaultEntry,
  preStageFileToUniversalVault,
} from './universalVaultClient';
import type { PreStagedUploadResult, UniversalVaultTool } from './universalVaultTypes';

export function useDualPreUpload(tool: UniversalVaultTool) {
  const auth = useAuthSessionOptional();
  const user = auth?.user ?? null;
  const activePromisesRef = useRef<Map<string, Promise<PreStagedUploadResult | null>>>(new Map());

  const preUploadSilently = useCallback(
    (file: File | null | undefined, summary?: string): Promise<PreStagedUploadResult | null> => {
      if (!file) return Promise.resolve(null);
      const fp = buildFileFingerprint(file);
      const cached = getCachedPreStagedVaultEntry(file);
      if (cached) return Promise.resolve(cached);

      const existing = activePromisesRef.current.get(fp);
      if (existing) return existing;

      const promise = preStageFileToUniversalVault({
        file,
        tool,
        user,
        summary,
      }).finally(() => {
        activePromisesRef.current.delete(fp);
      });
      activePromisesRef.current.set(fp, promise);
      return promise;
    },
    [tool, user],
  );

  const getPreStagedVaultPath = useCallback(async (file: File | null | undefined): Promise<string | undefined> => {
    if (!file) return undefined;
    const cached = getCachedPreStagedVaultEntry(file);
    if (cached?.vaultPath) return cached.vaultPath;
    const fp = buildFileFingerprint(file);
    const pending = activePromisesRef.current.get(fp);
    if (pending) {
      // Wait briefly (max 2.5s) if background upload is nearly done so Cloud mode can reuse it directly
      const settled = await Promise.race([
        pending,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
      ]);
      return settled?.vaultPath;
    }
    return undefined;
  }, []);

  return {
    preUploadSilently,
    getPreStagedVaultPath,
    getCachedPreStagedVaultEntry,
  };
}
