/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Route & event bus for the full-screen Admin Command Center (`/admin`).
 * Decouples admin entry points (e.g. ProfilePage) from the top-level portal host
 * and keeps URL history synchronized cleanly.
 */

import { getBasePath } from '../../utils/nlRouter';

export function buildAdminCommandCenterPath(): string {
  const base = getBasePath();
  const prefix = base ? `${base}/` : '/';
  return `${prefix}admin`;
}

export function isAdminCommandCenterPathname(pathname: string): boolean {
  const base = getBasePath();
  let rel = pathname || '/';
  if (base && rel.toLowerCase().startsWith(base.toLowerCase())) {
    rel = rel.slice(base.length) || '/';
  } else if (!base && rel.toLowerCase().startsWith('/nl/')) {
    rel = rel.slice(3) || '/';
  }
  const segs = rel.split('/').filter(Boolean);
  return segs[0]?.toLowerCase() === 'admin' && segs[1]?.toLowerCase() !== 'archive';
}

type AdminCommandCenterListener = (open: boolean) => void;

const listeners = new Set<AdminCommandCenterListener>();
let isOpen = false;
let previousUrlBeforeOpen: string | null = null;
let pushedHistoryState = false;

function emit(next: boolean): void {
  isOpen = next;
  listeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      /* ignore listener errors */
    }
  });
}

export function subscribeAdminCommandCenter(listener: AdminCommandCenterListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAdminCommandCenterOpen(): boolean {
  return isOpen;
}

export function syncAdminCommandCenterFromLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const matched = isAdminCommandCenterPathname(window.location.pathname);
  if (matched !== isOpen) {
    emit(matched);
  }
  return matched;
}

export function openAdminCommandCenter(): void {
  if (typeof window !== 'undefined') {
    const targetPath = buildAdminCommandCenterPath();
    const currentFull = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const alreadyOnAdmin = isAdminCommandCenterPathname(window.location.pathname);

    if (!alreadyOnAdmin) {
      previousUrlBeforeOpen = currentFull;
      try {
        window.history.pushState(
          {
            ...(window.history.state && typeof window.history.state === 'object'
              ? window.history.state
              : {}),
            __nlAdminCommandCenter: true,
          },
          '',
          targetPath,
        );
        pushedHistoryState = true;
      } catch {
        pushedHistoryState = false;
      }
    } else if (window.location.pathname !== targetPath) {
      try {
        window.history.replaceState(window.history.state, '', targetPath);
      } catch {
        /* ignore */
      }
    }
  }

  emit(true);
}

export function closeAdminCommandCenter(): void {
  const wasPushed = pushedHistoryState;
  const fallbackUrl = previousUrlBeforeOpen;
  pushedHistoryState = false;
  previousUrlBeforeOpen = null;
  emit(false);

  if (typeof window === 'undefined') return;
  if (!isAdminCommandCenterPathname(window.location.pathname)) return;

  if (wasPushed && window.history.length > 1) {
    try {
      window.history.back();
      return;
    } catch {
      /* fall through to replaceState */
    }
  }

  const base = getBasePath();
  const cleanFallback = fallbackUrl || (base ? `${base}/` : '/');
  try {
    window.history.replaceState(null, '', cleanFallback);
  } catch {
    /* ignore */
  }
}
