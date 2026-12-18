import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { LyricLine } from '../../types';
import { findActiveIndex } from './activeIndex';

interface EngineArgs {
  lines: LyricLine[];
  getCurrentTime: () => number;
  containerRef: RefObject<HTMLDivElement | null>;
  lineElsRef: RefObject<Array<HTMLElement | null>>;
  enabled: boolean;
  isPlaying?: boolean;
  seekVersion?: number;
}

/**
 * ONE requestAnimationFrame loop drives everything imperatively:
 *  - toggles the .is-active class only when the active line changes,
 *  - centres the active line inside the box (never scrolls the page),
 *  - writes the --wp CSS var on cached active line word spans (karaoke wipe).
 * No React state is touched per frame. Runs rAF only while playing and visible,
 * with single-frame sync on seeked and visibility resume.
 */
export function useLyricEngine({
  lines,
  getCurrentTime,
  containerRef,
  lineElsRef,
  enabled,
  isPlaying = true,
  seekVersion = 0,
}: EngineArgs): void {
  useEffect(() => {
    if (!enabled || lines.length === 0) return;

    let raf = 0;
    let activeIdx = -1;
    let scrolledIdx = -1;
    let activeSpans: NodeListOf<HTMLElement> | null = null;

    const centre = (el: HTMLElement) => {
      const c = containerRef.current;
      if (!c) return;
      const cr = c.getBoundingClientRect();
      const ar = el.getBoundingClientRect();
      const delta = (ar.top - cr.top) - (c.clientHeight / 2 - el.clientHeight / 2);
      c.scrollTo({ top: Math.max(0, c.scrollTop + delta), behavior: 'smooth' });
    };

    const syncOnce = () => {
      const t = getCurrentTime();
      const idx = findActiveIndex(lines, t);

      if (idx !== activeIdx) {
        const prev = lineElsRef.current[activeIdx];
        if (prev) prev.classList.remove('is-active');
        const cur = lineElsRef.current[idx];
        if (cur) cur.classList.add('is-active');
        activeIdx = idx;
        activeSpans = cur ? cur.querySelectorAll<HTMLElement>('.nl-lw') : null;
      } else if (!activeSpans && idx >= 0) {
        const cur = lineElsRef.current[idx];
        if (cur) activeSpans = cur.querySelectorAll<HTMLElement>('.nl-lw');
      }

      if (idx !== scrolledIdx) {
        const cur = lineElsRef.current[idx];
        if (cur) centre(cur);
        scrolledIdx = idx;
      }

      const line = lines[idx];
      if (activeSpans && line && line.words && line.words.length > 1) {
        for (let w = 0; w < line.words.length; w++) {
          const word = line.words[w];
          const end = word.endTime ?? word.time + 1;
          const pct = end > word.time
            ? Math.min(100, Math.max(0, ((t - word.time) / (end - word.time)) * 100))
            : (t >= word.time ? 100 : 0);
          const span = activeSpans[w];
          if (span) {
            const rounded = String(Math.round(pct));
            if (span.dataset.p !== rounded) {
              span.dataset.p = rounded;
              span.style.setProperty('--wp', rounded + '%');
            }
          }
        }
      }
    };

    const stopLoop = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const frame = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        raf = 0;
        return;
      }
      syncOnce();
      if (isPlaying) {
        raf = requestAnimationFrame(frame);
      } else {
        raf = 0;
      }
    };

    const startLoop = () => {
      if (raf || !isPlaying) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      raf = requestAnimationFrame(frame);
    };

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        stopLoop();
      } else {
        syncOnce();
        startLoop();
      }
    };

    const onSeeked = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      syncOnce();
    };

    // Always run one initial sync (also handles paused seekVersion updates)
    if (typeof document === 'undefined' || !document.hidden) {
      syncOnce();
    }
    startLoop();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
      document.addEventListener('seeked', onSeeked, true);
    }

    return () => {
      stopLoop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        document.removeEventListener('seeked', onSeeked, true);
      }
    };
  }, [lines, getCurrentTime, enabled, isPlaying, seekVersion, containerRef, lineElsRef]);
}
