/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

/**
 * Backward-compatible launcher warming shim backed by predictivePrefetcher.
 * Preserves warmLauncherAction(action: NodeAction) for all 4 launcher callers.
 */

import type { NodeAction } from './graph.config';
import { prefetchOpenHandler } from '../../core/predictivePrefetcher';

export function warmLauncherAction(action: NodeAction): void {
  if (action.kind !== 'open') return;
  prefetchOpenHandler(action.handler, { trigger: 'immediate' });
}
