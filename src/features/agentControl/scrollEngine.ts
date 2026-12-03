/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Smoothly scrolls the active overlay container or window under the floating call bubble.
 */

import type { AgentScrollDirection } from './types';

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 16 && rect.height > 16;
}

function parseZIndex(el: HTMLElement): number {
  let curr: HTMLElement | null = el;
  let best = 0;
  while (curr && curr !== document.documentElement) {
    const z = Number.parseInt(window.getComputedStyle(curr).zIndex || '0', 10);
    if (Number.isFinite(z) && z > best) {
      best = z;
    }
    curr = curr.parentElement;
  }
  return best;
}

export function findActiveScrollContainer(): HTMLElement | Window {
  if (typeof document === 'undefined') return window;

  const candidates: Array<{ el: HTMLElement; z: number; area: number }> = [];
  const preferredSelectors = [
    '.lg-stage-scroll',
    '[data-nl-scroll-root="true"]',
    '.fixed.inset-0',
    '[role="dialog"]',
    'main',
  ];

  const seen = new Set<HTMLElement>();
  const inspect = (el: HTMLElement) => {
    if (seen.has(el)) return;
    seen.add(el);
    if (!isElementVisible(el)) return;
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    const scrollableStyle =
      overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
    if (!scrollableStyle) return;
    if (el.scrollHeight <= el.clientHeight + 8) return;
    const rect = el.getBoundingClientRect();
    candidates.push({
      el,
      z: parseZIndex(el),
      area: rect.width * rect.height,
    });
  };

  for (const sel of preferredSelectors) {
    document.querySelectorAll<HTMLElement>(sel).forEach(inspect);
  }

  if (candidates.length === 0) {
    document.querySelectorAll<HTMLElement>('*').forEach(inspect);
  }

  if (candidates.length === 0) {
    return window;
  }

  candidates.sort((a, b) => {
    if (b.z !== a.z) return b.z - a.z;
    return b.area - a.area;
  });

  return candidates[0].el;
}

export function performAgentScroll(
  direction: AgentScrollDirection,
  rawAmountPx?: number,
): { ok: boolean; targetKind: 'container' | 'window'; scrollTopAfter: number } {
  const amount = Math.min(2000, Math.max(120, Math.round(rawAmountPx ?? 480)));
  const target = findActiveScrollContainer();
  const behavior: ScrollBehavior =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';

  if (target instanceof Window) {
    const docHeight = Math.max(
      document.documentElement.scrollHeight,
      document.body?.scrollHeight || 0,
    );
    if (direction === 'top') {
      window.scrollTo({ top: 0, behavior });
    } else if (direction === 'bottom') {
      window.scrollTo({ top: docHeight, behavior });
    } else {
      window.scrollBy({ top: direction === 'up' ? -amount : amount, behavior });
    }
    return {
      ok: true,
      targetKind: 'window',
      scrollTopAfter: window.scrollY || document.documentElement.scrollTop || 0,
    };
  }

  if (direction === 'top') {
    target.scrollTo({ top: 0, behavior });
  } else if (direction === 'bottom') {
    target.scrollTo({ top: target.scrollHeight, behavior });
  } else {
    target.scrollBy({ top: direction === 'up' ? -amount : amount, behavior });
  }

  return {
    ok: true,
    targetKind: 'container',
    scrollTopAfter: target.scrollTop,
  };
}
