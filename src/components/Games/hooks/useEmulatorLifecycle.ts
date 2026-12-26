/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Emulator Lifecycle & Zero-Leak Audio/Memory Manager
 * Ensures no background audio or orphaned WebAssembly loops survive when switching
 * between games or closing the Games window.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { audioManager } from '../../../audio/audioManager';

export interface ActiveEmulatorController {
  mute?: (muted: boolean) => void;
  saveState?: () => Promise<Blob | null>;
  loadState?: (blob: Blob) => Promise<void>;
  focus?: () => void;
  destroy?: () => void;
}

export function useEmulatorLifecycle(selectedId: string | null) {
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(false);
  isMutedRef.current = isMuted;
  const activeControllerRef = useRef<ActiveEmulatorController | null>(null);
  const unregisterExternalRef = useRef<(() => void) | null>(null);

  const registerController = useCallback(
    (controller: ActiveEmulatorController | null) => {
      if (unregisterExternalRef.current) {
        unregisterExternalRef.current();
        unregisterExternalRef.current = null;
      }
      activeControllerRef.current = controller;
      if (controller) {
        unregisterExternalRef.current = audioManager.registerExternal('games', {
          pause: () => {
            try {
              controller.mute?.(true);
            } catch {
              // ignore
            }
          },
          isPlaying: () => !isMutedRef.current,
          resume: () => {
            if (isMutedRef.current) return;
            try {
              controller.mute?.(false);
            } catch {
              // ignore
            }
          },
        });
        if (isMutedRef.current) {
          try {
            controller.mute?.(true);
          } catch {
            // ignore
          }
        }
      }
    },
    [],
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      try {
        activeControllerRef.current?.mute?.(next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const focusActiveEmulator = useCallback(() => {
    try {
      activeControllerRef.current?.focus?.();
    } catch {
      // ignore
    }
  }, []);

  // Zero-leak cleanup when switching games or unmounting
  useEffect(() => {
    return () => {
      if (unregisterExternalRef.current) {
        unregisterExternalRef.current();
        unregisterExternalRef.current = null;
      }
      const controller = activeControllerRef.current;
      activeControllerRef.current = null;
      try {
        controller?.destroy?.();
      } catch {
        // ignore
      }
    };
  }, [selectedId]);

  return {
    isMuted,
    toggleMute,
    registerController,
    activeControllerRef,
    focusActiveEmulator,
  };
}
