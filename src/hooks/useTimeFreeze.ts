/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * React hook subscribing to the centralized GTA/Red Dead Time-Freeze controller.
 * Use in heavy RAF, WebGL, Three.js, MapLibre, and media loops so background CPU/GPU
 * usage drops to ~0% while the NL World Switcher is open.
 */

import { useSyncExternalStore } from 'react';
import {
  getTimeFreezeSnapshot,
  subscribeTimeFreeze,
  type TimeFreezeSnapshot,
} from '../utils/timeFreezeController';

const SERVER_SNAPSHOT: TimeFreezeSnapshot = Object.freeze({
  frozen: false,
  phase: 'idle',
});

function getServerSnapshot(): TimeFreezeSnapshot {
  return SERVER_SNAPSHOT;
}

export function useTimeFreeze(): TimeFreezeSnapshot {
  return useSyncExternalStore(
    subscribeTimeFreeze,
    getTimeFreezeSnapshot,
    getServerSnapshot,
  );
}

export function useIsTimeFrozen(): boolean {
  return useTimeFreeze().frozen;
}
