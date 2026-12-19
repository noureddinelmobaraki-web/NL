/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * React-compatible controlled input & textarea setter with bounded readiness polling
 * so voice/chat tool commands can type into lazy-loaded overlays safely.
 */

import { isBlockedElementForAgent } from './domObserver';

export function setReactControlledInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
  submit?: boolean,
): void {
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (type === 'password' || type === 'hidden' || type === 'file') {
      return;
    }
  }
  if (el.closest('[data-nl-agent-ignore="true"], [data-nl-admin-root="true"]')) {
    return;
  }
  if (isBlockedElementForAgent(el)) {
    return;
  }

  el.focus();

  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(el, value);
  } else {
    el.value = value;
  }

  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));

  if (submit) {
    el.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
      }),
    );
    el.dispatchEvent(
      new KeyboardEvent('keyup', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
      }),
    );
    const form = el.closest('form');
    if (form && typeof form.requestSubmit === 'function') {
      try {
        form.requestSubmit();
      } catch {
        /* ignore if unsubmittable */
      }
    }
  }
}

export function isElementRendered(el: HTMLElement | null): boolean {
  if (!el || !el.isConnected) return false;
  let cur: HTMLElement | null = el;
  while (cur && cur.nodeType === 1) {
    const style = window.getComputedStyle(cur);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
    cur = cur.parentElement;
  }
  if (el.getClientRects().length > 0) return true;
  // JSDOM / headless environments without layout geometry report 0 root width
  return document.documentElement.getBoundingClientRect().width === 0;
}

export function findVisibleElement<T extends HTMLElement = HTMLElement>(selector: string): T | null {
  if (typeof document === 'undefined') return null;
  const matches = Array.from(document.querySelectorAll<T>(selector));
  for (const el of matches) {
    if (isElementRendered(el)) return el;
  }
  return null;
}

function isUsableTextTarget(el: HTMLElement): el is HTMLInputElement | HTMLTextAreaElement {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    return false;
  }
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (type === 'password' || type === 'hidden' || type === 'file') {
      return false;
    }
  }
  if (el.disabled || el.readOnly) return false;
  if (el.closest('[data-nl-agent-ignore="true"], [data-nl-admin-root="true"]')) return false;
  if (isBlockedElementForAgent(el)) return false;
  return isElementRendered(el);
}

const TARGET_INPUT_SELECTORS: Record<string, readonly string[]> = {
  'global-search': ['input[data-nl-input="global-search"]'],
  'cinema-search': ['input[data-nl-input="cinema-search"]'],
  'anime-search': [
    'input[data-nl-input="anime-search"]',
    'input[placeholder*="أنمي"]',
  ],
  'ai-images-prompt': [
    'textarea[data-nl-input="ai-images-prompt"]',
    '#ai-images-prompt-input',
  ],
  'tts-script': ['textarea[data-nl-input="tts-script"]'],
  'chat-prompt': ['textarea[data-nl-input="chat-prompt"]'],
  'chat-search': ['input[data-nl-input="chat-search"]'],
};

export function findPreferredInputTarget(targetHint?: string): HTMLInputElement | HTMLTextAreaElement | null {
  if (typeof document === 'undefined') return null;

  if (targetHint) {
    const normalizedHint = targetHint.trim().toLowerCase();
    const mappedSelectors = TARGET_INPUT_SELECTORS[normalizedHint];
    if (mappedSelectors) {
      for (const sel of mappedSelectors) {
        const candidates = Array.from(document.querySelectorAll<HTMLElement>(sel));
        for (const el of candidates) {
          if (isUsableTextTarget(el)) return el;
        }
      }
    }
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(normalizedHint)
        : normalizedHint.replace(/["\\]/g, '\\$&');
    const directCandidates = Array.from(
      document.querySelectorAll<HTMLElement>(`[data-nl-input="${escaped}"]`),
    );
    for (const el of directCandidates) {
      if (isUsableTextTarget(el)) return el;
    }
  }

  // Fallback to top visible search/prompt field inside active overlay
  const genericSelectors = [
    'input[data-nl-input]',
    'textarea[data-nl-input]',
    'input[type="search"]',
    'input[placeholder*="بحث"]',
    'input[placeholder*="Search"]',
    'textarea',
  ];
  for (const sel of genericSelectors) {
    const list = Array.from(document.querySelectorAll<HTMLElement>(sel));
    for (const el of list) {
      const rect = el.getBoundingClientRect();
      if (isUsableTextTarget(el) && rect.width > 20 && rect.height > 12) {
        return el;
      }
    }
  }
  return null;
}

export async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 1100,
): Promise<boolean> {
  if (predicate()) return true;
  if (typeof window === 'undefined') return false;

  const start = Date.now();
  return new Promise<boolean>((resolve) => {
    const tick = () => {
      if (predicate()) {
        resolve(true);
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        resolve(false);
        return;
      }
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(tick);
      } else {
        window.setTimeout(tick, 32);
      }
    };
    tick();
  });
}

export async function waitAndFindInputTarget(
  targetHint?: string,
  timeoutMs = 1100,
): Promise<HTMLInputElement | HTMLTextAreaElement | null> {
  let found: HTMLInputElement | HTMLTextAreaElement | null = null;
  await waitForCondition(() => {
    found = findPreferredInputTarget(targetHint);
    return found !== null;
  }, timeoutMs);
  return found;
}
