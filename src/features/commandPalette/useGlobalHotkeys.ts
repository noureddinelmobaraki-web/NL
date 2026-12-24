/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect } from 'react';
import { canGoBack } from '../../core/navigationHistoryStack';
import {
  ensureGlobalSearchPaletteBridge,
  useCommandPaletteStore,
} from './commandPaletteStore';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if ((target as HTMLElement).isContentEditable) {
    return true;
  }
  return Boolean(
    target.closest('[contenteditable="true"], [role="textbox"], [data-nl-hotkeys="ignore"]'),
  );
}

export function useGlobalHotkeys(options?: {
  readonly enabled?: boolean;
  readonly onNavigateBack?: () => void;
}): void {
  const enabled = options?.enabled ?? true;
  const onNavigateBack = options?.onNavigateBack;

  useEffect(() => {
    ensureGlobalSearchPaletteBridge();
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      const keyLower = e.key.toLowerCase();

      // Never interfere with Shift+M (owned by NotchIsland)
      if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && keyLower === 'm') {
        return;
      }

      // Cmd+K / Ctrl+K -> Toggle Global Command Palette
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && keyLower === 'k') {
        const isPaletteInput =
          e.target instanceof Element &&
          Boolean(e.target.closest('[data-nl-command-palette="true"]'));
        if (!isPaletteInput && isEditableTarget(e.target)) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        useCommandPaletteStore.getState().togglePalette();
        return;
      }

      if (e.defaultPrevented || isEditableTarget(e.target)) {
        return;
      }

      // "/" -> Open Global Command Palette
      if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && e.key === '/') {
        if (document.documentElement.hasAttribute('data-nl-time-freeze')) return;
        e.preventDefault();
        useCommandPaletteStore.getState().openPalette('');
        return;
      }

      // Alt+Left -> Navigate back one step
      if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.key === 'ArrowLeft') {
        if (onNavigateBack) {
          e.preventDefault();
          onNavigateBack();
        } else if (canGoBack() && typeof window !== 'undefined') {
          e.preventDefault();
          window.history.back();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.documentElement.setAttribute('data-nl-hotkeys-ready', 'true');
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.removeAttribute('data-nl-hotkeys-ready');
    };
  }, [enabled, onNavigateBack]);
}
