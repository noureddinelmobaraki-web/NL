import { useEffect, useState } from 'react';

/**
 * Computes a smooth horizontal offset (px) for the collapsed Dynamic Island
 * so it slides along the top rail (center -> far-right -> far-left -> mid-right -> mid-left)
 * whenever an interactive element sits directly underneath it.
 */
export function useNotchCollisionAvoidance(
  isCollapsed: boolean,
  pageKey: string,
  pillWidth = 52,
  pillHeight = 40,
): number {
  const [offsetX, setOffsetX] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !isCollapsed) {
      setOffsetX(0);
      return;
    }

    let timer = 0;
    const computeOffset = () => {
      const vw = window.innerWidth;
      const centerX = vw / 2;
      const topY = 10;
      const bottomY = topY + pillHeight + 4;

      const interactive = Array.from(
        document.querySelectorAll<HTMLElement>(
          'button, a, input, select, [role="button"], [role="tab"]',
        ),
      );
      const obstacles: DOMRect[] = [];
      for (const el of interactive) {
        if (el.closest('.di-anchor')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 6 || r.height < 6) continue;
        if (r.bottom < topY || r.top > bottomY) continue;
        obstacles.push(r);
      }

      const margin = 14;
      const maxRight = Math.max(0, vw / 2 - pillWidth / 2 - margin);
      const maxLeft = -maxRight;
      const candidates = [
        0,
        maxLeft,
        maxRight,
        Math.round(maxLeft * 0.55),
        Math.round(maxRight * 0.55),
      ];

      const overlaps = (dx: number) => {
        const left = centerX + dx - pillWidth / 2 - 4;
        const right = centerX + dx + pillWidth / 2 + 4;
        return obstacles.some((o) => left < o.right && right > o.left);
      };

      const clearCandidate = candidates.find((dx) => !overlaps(dx));
      setOffsetX(clearCandidate ?? maxLeft);
    };

    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(computeOffset, 180);
    };

    schedule();
    window.addEventListener('resize', schedule, { passive: true });
    const obs = new MutationObserver(schedule);
    obs.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', schedule);
      obs.disconnect();
    };
  }, [isCollapsed, pageKey, pillWidth, pillHeight]);

  return offsetX;
}
