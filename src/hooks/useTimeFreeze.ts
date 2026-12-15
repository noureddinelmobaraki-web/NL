/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * React hook subscribing to the centralized Time-Freeze controller so
 * heavy RAF loops, WebGL renderers, audio visualizers, and polling timers
 * immediately suspend while the World Switcher overlay is active.
 */

import { useSyncExternalStore } from 'react';
import {
  getTimeFreezeSnapshot,
  subscribeTimeFreeze,
  type TimeFreezePhase,
  type TimeFreezeSnapshot,
} from '../utils/timeFreezeController';

const SERVER_SNAPSHOT: TimeFreezeSnapshot = Object.freeze({
  frozen: false,
  phase: 'idle' as TimeFreezePhase,
});

function getServerSnapshot(): TimeFreezeSnapshot {
  return SERVER_SNAPSHOT;
}

export interface UseTimeFreezeResult {
  frozen: boolean;
  phase: TimeFreezePhase;
  isDeepFrozen: boolean;
}

export function useTimeFreeze(): UseTimeFreezeResult {
  const snapshot = useSyncExternalStore(
    subscribeTimeFreeze,
    getTimeFreezeSnapshot,
    getServerSnapshot,
  );
  return {
    frozen: snapshot.frozen,
    phase: snapshot.phase,
    isDeepFrozen: snapshot.phase === 'deep',
  };
}

export function useIsTimeFrozen(): boolean {
  const snapshot = useSyncExternalStore(
    subscribeTimeFreeze,
    getTimeFreezeSnapshot,
    getServerSnapshot,
  );
  return snapshot.frozen;
}
