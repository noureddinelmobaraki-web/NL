/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Live Interactive DOM Reader & Element Indexer for NL Hands-Free Agent Control.
 * Produces compact (<3,500 chars) workspace snapshots of the active screen/modal,
 * resolves elements by ID, fuzzy Arabic/Latin text, or 1-based index, and enforces
 * a strict safety blocklist against destructive/auth/password/self-bubble targets.
 */

import { isForbiddenTarget } from './pageRegistry';

export type AgentElementKind = 'button' | 'link' | 'tab' | 'card' | 'input' | 'control';

export interface AgentScreenElement {
  id: string;
  kind: AgentElementKind;
  label: string;
  inViewport: boolean;
  actionId?: string;
  active?: boolean;
}

export interface AgentScreenInput {
  id: string;
  label: string;
  placeholder?: string;
  inputHint?: string;
  valuePreview?: string;
}

export interface AgentScrollState {
  canScrollUp: boolean;
  canScrollDown: boolean;
  scrollTop: number;
}

export interface AgentWorkspaceSnapshot {
  pageTitle: string;
  headings: string[];
  inputs: AgentScreenInput[];
  items: AgentScreenElement[];
  scroll: AgentScrollState;
}

export interface CompactScreenPreview {
  pageTitle: string;
  headings: string[];
  items: AgentScreenElement[];
  scroll: AgentScrollState;
}

export interface ClickElementOptions {
  elementId?: string;
  text?: string;
  index?: number;
}

export interface ClickElementResult {
  ok: boolean;
  blocked?: boolean;
  element?: HTMLElement;
  matchedId?: string;
  matchedLabel?: string;
  likelyPlayback?: boolean;
  reason?: string;
}

const MAX_SNAPSHOT_CHARS = 3450;
const DEFAULT_MAX_ITEMS = 45;
const HARD_MAX_ITEMS = 50;
const MAX_HEADINGS = 8;
const MAX_INPUTS = 6;
const HIGHLIGHT_DURATION_MS = 550;

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="switch"]',
  '[role="slider"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="combobox"]',
  '[contenteditable="true"]',
  '[data-nl-action]',
  '[data-nl-card="movie"]',
  '[data-nl-card]',
  'input:not([type="password"]):not([type="hidden"]):not([type="file"])',
  'textarea',
  'select',
  'article',
  '[onclick]',
  '.cursor-pointer',
].join(',');

const SAFETY_BLOCKED_PHRASES = [
  'حذف الحساب',
  'مسح الحساب',
  'تسجيل الخروج',
  'خروج من الحساب',
  'كلمة المرور',
  'كلمة السر',
  'delete account',
  'remove account',
  'logout',
  'log out',
  'sign out',
  'signout',
  'password',
  'passwd',
  'admin',
  'ban',
  'purge',
  'delete user',
  'clear logs',
  'log off',
  'turn off computer',
  'otp',
  '2fa',
  'billing',
  'payment',
  'delete chat',
  'clear history',
  'مركز القيادة',
  'لوحة التحكم',
  'حظر',
  'حذف نهائي',
  'مسح السجل',
  'حذف المحادثة',
  'مسح المحادثات',
  'رمز التحقق',
  'بطاقة',
  'دفع',
] as const;

const PLAYBACK_CONTROL_IDS = new Set<string>([
  'cinema.play-primary',
  'anime.play-primary',
  'music.play-first',
  'poetry.play-recitation',
  'quran.play-recitation',
]);

const PLAYBACK_KEYWORDS = [
  'مشاهده',
  'شاهد',
  'تشغيل',
  'استماع',
  'استمع',
  'الحلقه',
  'حلقه',
  'play',
  'watch',
  'episode',
  'listen',
] as const;

/**
 * Normalizes Arabic & Latin strings for reliable fuzzy matching:
 * - Strips Arabic diacritics & tatweel
 * - Normalizes Alef variants (أ/إ/آ/ٱ -> ا), Teh Marbuta (ة -> ه), Alef Maksura (ى -> ي)
 * - Lowercases Latin and collapses whitespace
 */
export function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseSpaces(raw: string, maxLen = 84): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function isJsdomEnvironment(): boolean {
  if (typeof document === 'undefined' || !document.documentElement) return true;
  const docRect = document.documentElement.getBoundingClientRect();
  return docRect.width === 0 && docRect.height === 0;
}

function isAdminContextActive(): boolean {
  if (typeof window !== 'undefined' && window.location?.pathname?.startsWith('/admin')) {
    return true;
  }
  if (typeof document !== 'undefined' && document.querySelector('[data-nl-admin-root="true"]')) {
    return true;
  }
  return false;
}

function isIgnoredSubtree(el: Element): boolean {
  return Boolean(
    el.closest(
      '[data-floating-call-bubble="true"], [data-nl-agent-ignore="true"], [data-nl-admin-root="true"], script, style, noscript, template',
    ),
  );
}

function isElementVisibleForObserver(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (isIgnoredSubtree(el)) return false;
  if (el.hidden) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if (el.closest('[hidden], [aria-hidden="true"]')) return false;

  const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null;
  if (style) {
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const opacity = Number.parseFloat(style.opacity || '1');
    if (Number.isFinite(opacity) && opacity <= 0.01) return false;
  }

  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (type === 'password' || type === 'hidden') return false;
  }

  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return isJsdomEnvironment();
  }
  return rect.width > 1 && rect.height > 1;
}

function isInViewport(el: HTMLElement): boolean {
  if (isJsdomEnvironment()) return true;
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight || 800;
  const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
  return rect.bottom > 0 && rect.right > 0 && rect.top < vh && rect.left < vw;
}

export function extractElementLabel(el: HTMLElement): string {
  const nlTitle = el.getAttribute('data-nl-title');
  if (nlTitle && nlTitle.trim()) return collapseSpaces(nlTitle);

  const hint = el.getAttribute('data-agent-hint');
  if (hint && hint.trim()) return collapseSpaces(hint);

  const aria = el.getAttribute('aria-label');
  if (aria && aria.trim()) return collapseSpaces(aria);

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy && typeof document !== 'undefined') {
    const refText = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() || '')
      .filter(Boolean)
      .join(' ');
    if (refText) return collapseSpaces(refText);
  }

  const title = el.getAttribute('title');
  if (title && title.trim()) return collapseSpaces(title);

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.placeholder && el.placeholder.trim()) return collapseSpaces(el.placeholder);
    if (el.name && el.name.trim()) return collapseSpaces(el.name);
  }

  const rawText = (typeof el.innerText === 'string' && el.innerText.trim()
    ? el.innerText
    : el.textContent || ''
  ).trim();
  if (rawText) return collapseSpaces(rawText);

  const describedBy = el.getAttribute('aria-describedby');
  if (describedBy && typeof document !== 'undefined') {
    const descText = describedBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() || '')
      .filter(Boolean)
      .join(' ');
    if (descText) return collapseSpaces(descText);
  }

  const img = el.querySelector('img[alt]');
  const alt = img?.getAttribute('alt');
  if (alt && alt.trim()) return collapseSpaces(alt);

  const actionId = el.getAttribute('data-nl-action');
  if (actionId && actionId.trim()) return collapseSpaces(actionId);

  return '';
}

function isSensitiveInputElement(el: HTMLElement): boolean {
  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (type === 'password' || type === 'hidden' || type === 'file' || type === 'email' || type === 'tel') {
      return true;
    }
  }
  const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
  if (/(password|one-time-code|cc-|card|email|tel|otp)/.test(ac)) {
    return true;
  }
  return false;
}

export function isBlockedElementForAgent(el: HTMLElement, labelOverride?: string): boolean {
  if (isAdminContextActive()) return true;
  if (isIgnoredSubtree(el)) return true;

  if (el instanceof HTMLInputElement) {
    const type = (el.type || 'text').toLowerCase();
    if (type === 'password' || type === 'hidden' || type === 'file') return true;
  }

  if (el instanceof HTMLAnchorElement) {
    const href = (el.getAttribute('href') || '').trim();
    if (/^\s*(?:javascript|data|vbscript):/i.test(href)) return true;
  }

  const actionId = el.getAttribute('data-nl-action') || '';
  if (actionId && isForbiddenTarget(actionId)) return true;

  const combinedRaw = [
    labelOverride ?? extractElementLabel(el),
    el.getAttribute('aria-label') || '',
    el.getAttribute('title') || '',
    el.getAttribute('name') || '',
    el.getAttribute('autocomplete') || '',
    el.id || '',
    actionId,
    el instanceof HTMLAnchorElement ? el.getAttribute('href') || '' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const normalized = normalizeSearchText(combinedRaw);
  if (!normalized) return false;

  for (const phrase of SAFETY_BLOCKED_PHRASES) {
    if (normalized.includes(normalizeSearchText(phrase))) {
      return true;
    }
  }
  return false;
}

export function isLikelyPlaybackTrigger(
  el: HTMLElement | null,
  label?: string,
  controlId?: string,
): boolean {
  const trimmedControl = controlId?.trim() || '';
  if (trimmedControl === 'cinema.watch-trailer' || trimmedControl === 'cinema.back') {
    return false;
  }
  if (trimmedControl && PLAYBACK_CONTROL_IDS.has(trimmedControl)) return true;
  if (el) {
    const attrAction = (el.getAttribute('data-nl-action') || '').trim();
    if (attrAction === 'cinema.watch-trailer' || attrAction === 'cinema.back') {
      return false;
    }
    if (el.getAttribute('data-nl-card') === 'movie') {
      return false;
    }
    if (attrAction && PLAYBACK_CONTROL_IDS.has(attrAction)) return true;
    if (el.closest('[data-nl-player="true"]')) return true;
  }

  const normalized = normalizeSearchText(
    `${label || ''} ${el?.getAttribute('aria-label') || ''} ${el?.getAttribute('title') || ''}`,
  );
  if (!normalized) return false;
  if (normalized.includes('trailer') || normalized.includes('تريلر')) {
    return false;
  }

  return PLAYBACK_KEYWORDS.some((kw) => normalized.includes(kw));
}

function resolveActiveWorkspaceRoot(): HTMLElement {
  if (typeof document === 'undefined') {
    throw new Error('DOM unavailable');
  }

  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]',
    ),
  ).filter((d) => isElementVisibleForObserver(d));
  if (dialogs.length > 0) {
    return dialogs[dialogs.length - 1];
  }

  const scrollRoots = Array.from(
    document.querySelectorAll<HTMLElement>('[data-nl-scroll-root="true"], .lg-stage-scroll'),
  ).filter((r) => isElementVisibleForObserver(r));
  if (scrollRoots.length > 0) {
    return scrollRoots[scrollRoots.length - 1];
  }

  const mainEl = document.querySelector<HTMLElement>('main');
  if (mainEl && isElementVisibleForObserver(mainEl)) {
    return mainEl;
  }

  return document.body;
}

function classifyElementKind(el: HTMLElement): AgentElementKind {
  const tag = el.tagName.toLowerCase();
  const role = (el.getAttribute('role') || '').toLowerCase();

  if (tag === 'input' || tag === 'textarea' || tag === 'select') return 'input';
  if (role === 'tab') return 'tab';
  if (el.hasAttribute('data-nl-card') || tag === 'article') return 'card';
  if (el.hasAttribute('data-nl-action')) return 'control';
  if (tag === 'a') return 'link';
  if (tag === 'button' || role === 'button' || role === 'menuitem') return 'button';
  return 'card';
}

function readScrollState(root: HTMLElement): AgentScrollState {
  if (typeof window === 'undefined') {
    return { canScrollUp: false, canScrollDown: false, scrollTop: 0 };
  }

  const scrollable =
    root.scrollHeight > root.clientHeight + 24
      ? root
      : (document.scrollingElement as HTMLElement | null) || document.documentElement;

  const scrollTop = Math.round(scrollable?.scrollTop || window.scrollY || 0);
  const maxScroll = Math.max(
    0,
    (scrollable?.scrollHeight || 0) - (scrollable?.clientHeight || window.innerHeight || 0),
  );

  return {
    canScrollUp: scrollTop > 12,
    canScrollDown: maxScroll - scrollTop > 12,
    scrollTop,
  };
}

function clearPreviousAgentIndices(): void {
  if (typeof document === 'undefined') return;
  const prev = document.querySelectorAll('[data-nl-agent-idx]');
  prev.forEach((node) => node.removeAttribute('data-nl-agent-idx'));
}

function isDirectInput(el: HTMLElement): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  );
}

/**
 * Reads a compact (<3,500 chars) structured snapshot of the currently active screen/modal
 * and stamps ephemeral `data-nl-agent-idx="el_N"` attributes on visible interactive elements.
 */
export function readVisibleWorkspaceSnapshot(options?: {
  maxItems?: number;
}): AgentWorkspaceSnapshot {
  if (typeof document === 'undefined' || !document.body || isAdminContextActive()) {
    return {
      pageTitle: '',
      headings: [],
      inputs: [],
      items: [],
      scroll: { canScrollUp: false, canScrollDown: false, scrollTop: 0 },
    };
  }

  const maxItems = Math.max(1, Math.min(HARD_MAX_ITEMS, options?.maxItems ?? DEFAULT_MAX_ITEMS));
  const root = resolveActiveWorkspaceRoot();
  clearPreviousAgentIndices();

  // Collect headings (max 8)
  const headingNodes = Array.from(root.querySelectorAll<HTMLElement>('h1, h2, h3'));
  const headings: string[] = [];
  const seenHeadings = new Set<string>();
  for (const h of headingNodes) {
    if (headings.length >= MAX_HEADINGS) break;
    if (!isElementVisibleForObserver(h)) continue;
    const text = collapseSpaces(h.innerText || h.textContent || '', 70);
    if (!text) continue;
    const key = normalizeSearchText(text);
    if (!key || seenHeadings.has(key)) continue;
    seenHeadings.add(key);
    headings.push(text);
  }

  // Collect candidate interactive elements
  const rawCandidates = Array.from(root.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR));
  const eligible: Array<{
    el: HTMLElement;
    kind: AgentElementKind;
    label: string;
    inViewport: boolean;
    top: number;
    left: number;
    actionId?: string;
    active?: boolean;
  }> = [];

  for (const el of rawCandidates) {
    if (!isElementVisibleForObserver(el)) continue;
    if (el instanceof HTMLButtonElement && el.disabled) continue;
    if (el.getAttribute('aria-disabled') === 'true') continue;

    const label = extractElementLabel(el);
    if (!label && !isDirectInput(el)) continue;
    if (isBlockedElementForAgent(el, label)) continue;

    const rect = el.getBoundingClientRect();
    const kind = classifyElementKind(el);
    const actionId = el.getAttribute('data-nl-action') || undefined;
    const active =
      el.getAttribute('aria-selected') === 'true' ||
      el.getAttribute('aria-current') === 'page' ||
      el.getAttribute('aria-pressed') === 'true' ||
      undefined;

    eligible.push({
      el,
      kind,
      label: label || (isDirectInput(el) ? 'input' : ''),
      inViewport: isInViewport(el),
      top: rect.top,
      left: rect.left,
      actionId,
      active,
    });
  }

  // Deduplicate redundant nested wrappers with identical normalized labels
  const deduped = eligible.filter((entry, idx) => {
    const normLabel = normalizeSearchText(entry.label);
    if (!normLabel) return true;
    return !eligible.some((other, otherIdx) => {
      if (otherIdx === idx) return false;
      if (!entry.el.contains(other.el)) return false;
      return normalizeSearchText(other.label) === normLabel;
    });
  });

  // Sort: inViewport first, then visual top-to-bottom
  deduped.sort((a, b) => {
    if (a.inViewport !== b.inViewport) return a.inViewport ? -1 : 1;
    if (Math.abs(a.top - b.top) > 8) return a.top - b.top;
    return a.left - b.left;
  });

  const items: AgentScreenElement[] = [];
  const inputs: AgentScreenInput[] = [];
  let seq = 0;

  for (const entry of deduped) {
    if (items.length >= maxItems) break;
    seq += 1;
    const id = `el_${seq}`;
    entry.el.setAttribute('data-nl-agent-idx', id);

    const item: AgentScreenElement = {
      id,
      kind: entry.kind,
      label: entry.label,
      inViewport: entry.inViewport,
      ...(entry.actionId ? { actionId: entry.actionId } : {}),
      ...(entry.active ? { active: true } : {}),
    };
    items.push(item);

    if (isDirectInput(entry.el) && inputs.length < MAX_INPUTS) {
      const placeholder =
        entry.el instanceof HTMLInputElement || entry.el instanceof HTMLTextAreaElement
          ? entry.el.placeholder || undefined
          : undefined;
      const inputHint = entry.el.getAttribute('data-nl-input') || undefined;
      const val = isSensitiveInputElement(entry.el) ? '' : (entry.el.value || '').trim();
      inputs.push({
        id,
        label: entry.label,
        ...(placeholder ? { placeholder: collapseSpaces(placeholder, 60) } : {}),
        ...(inputHint ? { inputHint } : {}),
        ...(val ? { valuePreview: collapseSpaces(val, 40) } : {}),
      });
    }
  }

  const pageTitle = collapseSpaces(headings[0] || document.title || 'NL', 80);
  const snapshot: AgentWorkspaceSnapshot = {
    pageTitle,
    headings,
    inputs,
    items,
    scroll: readScrollState(root),
  };

  // Enforce strict < 3,500 chars serialized JSON ceiling
  while (snapshot.items.length > 5 && JSON.stringify(snapshot).length > MAX_SNAPSHOT_CHARS) {
    snapshot.items.pop();
  }

  return snapshot;
}

/**
 * Returns a compact preview (top 18 visible items + headings) for automatic post-action feedback.
 */
export function readCompactScreenPreview(maxItems = 18): CompactScreenPreview {
  const full = readVisibleWorkspaceSnapshot({ maxItems: Math.min(maxItems, 24) });
  return {
    pageTitle: full.pageTitle,
    headings: full.headings.slice(0, 5),
    items: full.items.slice(0, maxItems),
    scroll: full.scroll,
  };
}

/**
 * Smoothly scrolls element into view, briefly flashes a luminous sky-blue focus ring (550ms),
 * and clicks/focuses the element.
 */
export function highlightAndClickElement(el: HTMLElement): void {
  if (typeof el.scrollIntoView === 'function') {
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      /* jsdom or non-standard scrollIntoView */
    }
  }

  const prevOutline = el.style.outline;
  const prevOutlineOffset = el.style.outlineOffset;
  const prevBoxShadow = el.style.boxShadow;
  const prevTransition = el.style.transition;

  el.style.outline = '2px solid rgba(56,189,248,0.9)';
  el.style.outlineOffset = '2px';
  el.style.boxShadow = '0 0 22px rgba(56,189,248,0.45)';
  el.style.transition = 'all 0.25s';

  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      if (!el.isConnected) return;
      el.style.outline = prevOutline;
      el.style.outlineOffset = prevOutlineOffset;
      el.style.boxShadow = prevBoxShadow;
      el.style.transition = prevTransition;
    }, HIGHLIGHT_DURATION_MS);
  }

  el.click();
  if (isDirectInput(el)) {
    el.focus();
  }
}

function escapeAttrValue(val: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(val);
  }
  return val.replace(/["\\]/g, '\\$&');
}

/**
 * Finds and clicks a visible interactive element using 3 modes:
 * 1. Exact `elementId` (`data-nl-agent-idx="el_N"`)
 * 2. Fuzzy normalized Arabic/Latin `text` match
 * 3. 1-based card/item `index`
 */
export function findAndClickElement(opts: ClickElementOptions): ClickElementResult {
  if (typeof document === 'undefined' || !document.body) {
    return { ok: false, reason: 'DOM unavailable.' };
  }
  if (isAdminContextActive()) {
    return {
      ok: false,
      blocked: true,
      reason: 'Admin area is strictly protected from voice agent interaction.',
    };
  }

  // Mode 1: Exact elementId
  if (opts.elementId && opts.elementId.trim()) {
    const id = opts.elementId.trim();
    const target = document.querySelector<HTMLElement>(
      `[data-nl-agent-idx="${escapeAttrValue(id)}"]`,
    );
    if (!target || !isElementVisibleForObserver(target)) {
      return { ok: false, reason: `Element "${id}" is no longer visible on screen.` };
    }
    const label = extractElementLabel(target);
    if (isBlockedElementForAgent(target, label)) {
      return {
        ok: false,
        blocked: true,
        reason: 'Element is protected by the safety blocklist.',
      };
    }
    highlightAndClickElement(target);
    return {
      ok: true,
      element: target,
      matchedId: id,
      matchedLabel: label,
      likelyPlayback: isLikelyPlaybackTrigger(target, label),
    };
  }

  // Ensure fresh indexing for text & index modes
  const snapshot = readVisibleWorkspaceSnapshot();
  const root = resolveActiveWorkspaceRoot();

  // Mode 2: Fuzzy Arabic/Latin text match
  if (opts.text && opts.text.trim()) {
    const queryNorm = normalizeSearchText(opts.text);
    if (!queryNorm) {
      return { ok: false, reason: 'Empty text match query.' };
    }

    // Check if the query itself targets a blocked phrase
    for (const phrase of SAFETY_BLOCKED_PHRASES) {
      if (queryNorm.includes(normalizeSearchText(phrase))) {
        return {
          ok: false,
          blocked: true,
          reason: 'Requested control is protected by the safety blocklist.',
        };
      }
    }

    // Also inspect all visible elements in root to verify if the requested text belongs to a blocked element
    const allRootCandidates = Array.from(root.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR));
    let bestScore = -1;
    let bestEl: HTMLElement | null = null;
    let bestId: string | undefined;
    let bestLabel = '';

    for (const el of allRootCandidates) {
      if (!isElementVisibleForObserver(el)) continue;
      if (el instanceof HTMLButtonElement && el.disabled) continue;

      const label = extractElementLabel(el);
      const labelNorm = normalizeSearchText(label);
      if (!labelNorm) continue;

      let matchTier = 0;
      if (labelNorm === queryNorm) matchTier = 300;
      else if (labelNorm.startsWith(queryNorm)) matchTier = 200;
      else if (labelNorm.includes(queryNorm)) matchTier = 120;
      else if (queryNorm.includes(labelNorm) && labelNorm.length >= 3) matchTier = 80;

      if (matchTier === 0) continue;

      if (isBlockedElementForAgent(el, label)) {
        return {
          ok: false,
          blocked: true,
          reason: 'Matched element is protected by the safety blocklist.',
        };
      }

      const inVpBonus = isInViewport(el) ? 25 : 0;
      const specificityBonus = Math.max(0, 20 - Math.abs(labelNorm.length - queryNorm.length));
      const score = matchTier + inVpBonus + specificityBonus;

      if (score > bestScore) {
        bestScore = score;
        bestEl = el;
        bestId = el.getAttribute('data-nl-agent-idx') || undefined;
        bestLabel = label;
      }
    }

    if (!bestEl) {
      return { ok: false, reason: `No visible element matched "${opts.text}".` };
    }

    highlightAndClickElement(bestEl);
    return {
      ok: true,
      element: bestEl,
      matchedId: bestId,
      matchedLabel: bestLabel,
      likelyPlayback: isLikelyPlaybackTrigger(bestEl, bestLabel),
    };
  }

  // Mode 3: 1-based card/item index
  if (typeof opts.index === 'number' && Number.isFinite(opts.index) && opts.index >= 1) {
    const idx = Math.floor(opts.index) - 1;
    const cardItems = snapshot.items.filter(
      (it) => it.kind === 'card' || it.kind === 'link' || it.kind === 'button',
    );
    const preferredPool =
      snapshot.items.filter((it) => it.kind === 'card').length >= opts.index
        ? snapshot.items.filter((it) => it.kind === 'card')
        : cardItems.length > 0
          ? cardItems
          : snapshot.items;

    const chosen = preferredPool[idx];
    if (!chosen) {
      return { ok: false, reason: `Item index ${opts.index} is out of range.` };
    }

    const target = document.querySelector<HTMLElement>(
      `[data-nl-agent-idx="${escapeAttrValue(chosen.id)}"]`,
    );
    if (!target || !isElementVisibleForObserver(target)) {
      return { ok: false, reason: `Item #${opts.index} is not visible.` };
    }
    if (isBlockedElementForAgent(target, chosen.label)) {
      return {
        ok: false,
        blocked: true,
        reason: 'Selected item is protected by the safety blocklist.',
      };
    }

    highlightAndClickElement(target);
    return {
      ok: true,
      element: target,
      matchedId: chosen.id,
      matchedLabel: chosen.label,
      likelyPlayback: isLikelyPlaybackTrigger(target, chosen.label),
    };
  }

  return {
    ok: false,
    reason: 'Provide elementId, text, or a 1-based index to click an element.',
  };
}

/**
 * Resolves a safe visible text input/textarea by `elementId` or fuzzy `target` label/hint.
 * Strictly blocks password/hidden inputs and anything inside FloatingCallBubble.
 */
export function findInputElementForAgent(opts: {
  elementId?: string;
  target?: string;
}): {
  el: HTMLInputElement | HTMLTextAreaElement | null;
  blocked?: boolean;
  reason?: string;
} {
  if (typeof document === 'undefined' || !document.body) {
    return { el: null, reason: 'DOM unavailable.' };
  }

  if (opts.elementId && opts.elementId.trim()) {
    const node = document.querySelector<HTMLElement>(
      `[data-nl-agent-idx="${escapeAttrValue(opts.elementId.trim())}"]`,
    );
    if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) {
      if (isBlockedElementForAgent(node)) {
        return { el: null, blocked: true, reason: 'Input is protected by safety policy.' };
      }
      if (isElementVisibleForObserver(node)) {
        return { el: node };
      }
    }
  }

  const root = resolveActiveWorkspaceRoot();
  const candidates = Array.from(root.querySelectorAll<HTMLElement>('input, textarea'));

  if (opts.target && opts.target.trim()) {
    const rawTarget = opts.target.trim();
    const normTarget = normalizeSearchText(rawTarget);

    for (const phrase of SAFETY_BLOCKED_PHRASES) {
      if (normTarget.includes(normalizeSearchText(phrase))) {
        return { el: null, blocked: true, reason: 'Password/auth inputs are blocked.' };
      }
    }

    // 1. Exact data-nl-input match
    for (const node of candidates) {
      if (!(node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)) continue;
      if (node.getAttribute('data-nl-input') === rawTarget) {
        if (isBlockedElementForAgent(node)) {
          return { el: null, blocked: true, reason: 'Input is protected by safety policy.' };
        }
        if (isElementVisibleForObserver(node)) return { el: node };
      }
    }

    // 2. Fuzzy placeholder / aria-label / name match
    for (const node of candidates) {
      if (!(node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)) continue;
      const meta = normalizeSearchText(
        `${node.placeholder || ''} ${node.getAttribute('aria-label') || ''} ${node.name || ''} ${node.getAttribute('data-nl-input') || ''}`,
      );
      if (!meta) continue;
      if (meta === normTarget || meta.includes(normTarget)) {
        if (isBlockedElementForAgent(node)) {
          return { el: null, blocked: true, reason: 'Input is protected by safety policy.' };
        }
        if (isElementVisibleForObserver(node)) return { el: node };
      }
    }
  }

  // Fallback: first visible non-password text input or textarea in active root
  for (const node of candidates) {
    if (!(node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)) continue;
    if (node instanceof HTMLInputElement) {
      const type = (node.type || 'text').toLowerCase();
      if (type === 'password' || type === 'hidden' || type === 'checkbox' || type === 'radio' || type === 'file') {
        continue;
      }
    }
    if (isBlockedElementForAgent(node)) continue;
    if (isElementVisibleForObserver(node)) {
      return { el: node };
    }
  }

  return { el: null, reason: 'No visible editable input found on screen.' };
}
