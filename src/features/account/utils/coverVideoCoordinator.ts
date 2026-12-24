/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Global Active Video Coordinator for profile cover grids (`/accounts`).
 * Enforces at most 2 concurrent mounted/playing `<video>` covers at once,
 * prioritizes cards closest to the viewport center (plus active desktop hover/focus),
 * and immediately pauses/unloads all grid videos when a modal/profile overlay opens.
 */

const MAX_ACTIVE_COVER_VIDEOS = 2;

interface CandidateEntry {
  id: string;
  element: Element;
  isIntersecting: boolean;
  hovered: boolean;
  active: boolean;
  onSlotChange: (active: boolean) => void;
}

const entriesById = new Map<string, CandidateEntry>();
const entriesByElement = new Map<Element, CandidateEntry>();
const pauseLocks = new Set<string>();

let observer: IntersectionObserver | null = null;
let modalClassObserver: MutationObserver | null = null;
let listenersAttached = false;
let rafScheduled = false;
let lockSeq = 0;

function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function isDocumentHiddenOrModalOpen(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.hidden) return true;
  if (document.documentElement.classList.contains('nl-modal-open')) return true;
  return false;
}

export function isCoverVideoGloballyPaused(): boolean {
  return pauseLocks.size > 0 || isDocumentHiddenOrModalOpen();
}

function notifyEntry(entry: CandidateEntry, nextActive: boolean): void {
  if (entry.active === nextActive) return;
  entry.active = nextActive;
  try {
    entry.onSlotChange(nextActive);
  } catch {
    // Keep coordinator resilient against individual component listener errors
  }
}

function recomputeSlotsNow(): void {
  rafScheduled = false;
  if (entriesById.size === 0) return;

  if (isCoverVideoGloballyPaused()) {
    for (const entry of entriesById.values()) {
      notifyEntry(entry, false);
    }
    return;
  }

  const reducedMotion = isReducedMotionPreferred();
  const viewportHeight =
    typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 800;
  const viewportCenterY = viewportHeight / 2;

  const eligible: Array<{ entry: CandidateEntry; distance: number }> = [];
  for (const entry of entriesById.values()) {
    if (reducedMotion && !entry.hovered) continue;
    if (!entry.isIntersecting && !entry.hovered) continue;

    let distance = Number.POSITIVE_INFINITY;
    try {
      const rect = entry.element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0 && !entry.hovered) {
        continue;
      }
      const centerY = rect.top + rect.height / 2;
      distance = Math.abs(centerY - viewportCenterY);
    } catch {
      distance = viewportHeight;
    }

    eligible.push({ entry, distance });
  }

  eligible.sort((a, b) => {
    if (a.entry.hovered !== b.entry.hovered) {
      return a.entry.hovered ? -1 : 1;
    }
    return a.distance - b.distance;
  });

  const allowedIds = new Set<string>();
  const limit = Math.min(MAX_ACTIVE_COVER_VIDEOS, eligible.length);
  for (let i = 0; i < limit; i += 1) {
    allowedIds.add(eligible[i].entry.id);
  }

  // First deactivate slots being evicted so browsers free decoders before mounting new ones
  for (const entry of entriesById.values()) {
    if (!allowedIds.has(entry.id)) {
      notifyEntry(entry, false);
    }
  }
  for (const entry of entriesById.values()) {
    if (allowedIds.has(entry.id)) {
      notifyEntry(entry, true);
    }
  }
}

function scheduleRecompute(): void {
  if (rafScheduled) return;
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    recomputeSlotsNow();
    return;
  }
  rafScheduled = true;
  window.requestAnimationFrame(recomputeSlotsNow);
}

function handleScrollOrResize(): void {
  scheduleRecompute();
}

function handleVisibilityChange(): void {
  recomputeSlotsNow();
}

function ensureObserverAndListeners(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  if (!observer && typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (records) => {
        let changed = false;
        for (let i = 0; i < records.length; i += 1) {
          const rec = records[i];
          const entry = entriesByElement.get(rec.target);
          if (!entry) continue;
          const nextIntersecting = rec.isIntersecting;
          if (entry.isIntersecting !== nextIntersecting) {
            entry.isIntersecting = nextIntersecting;
            changed = true;
          }
        }
        if (changed) {
          scheduleRecompute();
        }
      },
      {
        rootMargin: '120px 0px',
        threshold: [0, 0.15, 0.5],
      },
    );
  }

  if (!listenersAttached) {
    listenersAttached = true;
    window.addEventListener('scroll', handleScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (typeof MutationObserver !== 'undefined' && document.documentElement) {
      modalClassObserver = new MutationObserver(() => {
        recomputeSlotsNow();
      });
      modalClassObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }
  }
}

function teardownIfEmpty(): void {
  if (entriesById.size > 0) return;

  if (observer) {
    observer.disconnect();
    observer = null;
  }
  if (modalClassObserver) {
    modalClassObserver.disconnect();
    modalClassObserver = null;
  }
  if (listenersAttached && typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.removeEventListener('scroll', handleScrollOrResize, true);
    window.removeEventListener('resize', handleScrollOrResize);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    listenersAttached = false;
  }
}

/**
 * Registers a cover video card element with the global active video limiter.
 * Returns an unsubscribe function that releases the slot cleanly.
 */
export function registerCoverVideoCandidate(
  id: string,
  element: Element,
  onSlotChange: (active: boolean) => void,
): () => void {
  ensureObserverAndListeners();

  const existing = entriesById.get(id);
  if (existing) {
    if (observer) observer.unobserve(existing.element);
    entriesByElement.delete(existing.element);
    entriesById.delete(id);
  }

  const entry: CandidateEntry = {
    id,
    element,
    isIntersecting: typeof IntersectionObserver === 'undefined',
    hovered: false,
    active: false,
    onSlotChange,
  };

  entriesById.set(id, entry);
  entriesByElement.set(element, entry);
  observer?.observe(element);
  scheduleRecompute();

  return () => {
    const current = entriesById.get(id);
    if (!current || current !== entry) return;
    notifyEntry(current, false);
    observer?.unobserve(current.element);
    entriesByElement.delete(current.element);
    entriesById.delete(id);
    teardownIfEmpty();
    if (entriesById.size > 0) {
      scheduleRecompute();
    }
  };
}

/**
 * Promotes or demotes a directory card when hovered or focused on desktop.
 */
export function setCoverVideoHoverPriority(id: string, hovered: boolean): void {
  const entry = entriesById.get(id);
  if (!entry || entry.hovered === hovered) return;
  entry.hovered = hovered;
  scheduleRecompute();
}

/**
 * Acquires a global pause lock that immediately pauses and unloads all
 * background grid cover videos (e.g., while PublicProfilePanel or a modal is open).
 */
export function acquireCoverVideoPauseLock(reason = 'modal'): () => void {
  lockSeq += 1;
  const token = `${reason}:${lockSeq}`;
  pauseLocks.add(token);
  recomputeSlotsNow();

  return () => {
    if (!pauseLocks.delete(token)) return;
    if (entriesById.size > 0) {
      scheduleRecompute();
    }
  };
}
