import { useCallback, useSyncExternalStore } from 'react';
import {
  cancelLuminousFlash,
  getLuminousFlashSnapshot,
  subscribeLuminousFlash,
  triggerLuminousFlash,
  type LuminousFlashState,
  type TriggerLuminousFlashOptions,
} from './flashController';

const SERVER_SNAPSHOT: LuminousFlashState = Object.freeze({
  phase: 'idle',
  originX: 50,
  originY: 50,
  seq: 0,
  source: undefined,
});

function getServerSnapshot(): LuminousFlashState {
  return SERVER_SNAPSHOT;
}

export function useLuminousFlashState(): LuminousFlashState {
  return useSyncExternalStore(
    subscribeLuminousFlash,
    getLuminousFlashSnapshot,
    getServerSnapshot,
  );
}

export function useLuminousFlash() {
  const triggerFlash = useCallback((options?: TriggerLuminousFlashOptions) => {
    return triggerLuminousFlash(options);
  }, []);

  const cancelFlash = useCallback(() => {
    cancelLuminousFlash();
  }, []);

  /** Triggers the Luminous Flash and executes navigation synchronously at T = 0ms. */
  const flashNavigate = useCallback(
    (navigateFn: () => void, options?: TriggerLuminousFlashOptions) => {
      triggerLuminousFlash(options);
      navigateFn();
    },
    [],
  );

  return {
    triggerFlash,
    cancelFlash,
    flashNavigate,
  };
}
