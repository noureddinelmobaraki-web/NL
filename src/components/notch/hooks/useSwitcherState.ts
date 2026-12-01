import { useCallback, useState } from 'react';
import type { SwitcherBranch } from '../notch.types';

/**
 * Notch switcher open/close state.
 * Defaults directly to the 'dest' (Go To Destinations) grid when opened.
 */
export function useSwitcherState() {
  const [open, setOpen] = useState(false);
  const [branch, setBranch] = useState<SwitcherBranch | null>('dest');
  const toggle = useCallback(() => {
    setOpen((v) => {
      const next = !v;
      if (next) setBranch('dest');
      return next;
    });
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    setBranch('dest');
  }, []);
  const openPanel = useCallback(() => {
    setOpen(true);
    setBranch('dest');
  }, []);
  const selectBranch = useCallback((b: SwitcherBranch) => {
    setBranch((cur) => (cur === b ? null : b));
  }, []);
  return { open, branch, toggle, close, openPanel, selectBranch };
}
