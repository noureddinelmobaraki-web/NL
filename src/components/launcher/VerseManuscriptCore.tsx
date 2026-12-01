/**
 * VerseManuscriptCore
 * - Sized strictly to exact 3D-projected inner ellipse bounds (pTop, pBot, pLft, pRgt)
 *   so zero double-circle or gap ever appears against the inner rim of the 8-wedge ring.
 * - Renders the pre-placed `verse-manuscript.js` aged parchment canvas (DPR <= 1.35, paused on hidden).
 * - Displays the antique calligraphic shuffle seal (`بيت اليوم ✦ تبديل`), triggers
 *   `triggerPageRipple()` on verse shuffle, renders poetry in dark walnut-sepia ink (#1e1107),
 *   and mounts the miniature quill + inkwell beside the poet's name.
 * - Clicking the verse core opens Poetry (`openPoetry()`).
 */

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  CURATED_CLASSICAL_VERSES,
  fetchCleanQuotesPool,
  fetchQuoteOfDay,
  markQuoteAsRecentlyShown,
  nextRandomQuoteFromBag,
  sanitizeArabicVerseText,
} from '../../features/poetry/services/poetryApiClient';
import type { PoetryQuote } from '../../features/poetry/types/poetry.types';
import { getVerseManuscriptEngine } from './engines/engineRegistry';
import type { DiscMetrics } from './solarGeometry';

export interface VerseManuscriptCoreProps {
  disc: DiscMetrics;
  isMobile: boolean;
  paused?: boolean;
  onOpenPoetry: (originX: number, originY: number) => void;
  onHoverChange?: (hovered: boolean) => void;
}

const MANUSCRIPT_STYLE_ID = 'nl-verse-manuscript-css';

function ensureManuscriptCss(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(MANUSCRIPT_STYLE_ID)) return;
  const engine = getVerseManuscriptEngine();
  if (!engine) return;
  const styleEl = document.createElement('style');
  styleEl.id = MANUSCRIPT_STYLE_ID;
  styleEl.textContent = engine.getStylesCss();
  document.head.appendChild(styleEl);
}

function mountTrustedHtmlFragment(host: HTMLElement, html: string): void {
  host.replaceChildren();
  if (typeof DOMParser === 'undefined') return;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const node of Array.from(doc.body.childNodes)) {
    host.appendChild(document.importNode(node, true));
  }
}

export const VerseManuscriptCore = memo(function VerseManuscriptCore({
  disc,
  isMobile,
  paused = false,
  onOpenPoetry,
  onHoverChange,
}: VerseManuscriptCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sealHostRef = useRef<HTMLDivElement>(null);
  const quillHostRef = useRef<HTMLSpanElement>(null);
  const pointerStateRef = useRef({ hover: 0, targetHover: 0, pointerX: 0.5, pointerY: 0.5 });

  const [quote, setQuote] = useState<PoetryQuote>(() => CURATED_CLASSICAL_VERSES[0]);
  const [isTurning, setIsTurning] = useState(false);
  const poolRef = useRef<PoetryQuote[]>([...CURATED_CLASSICAL_VERSES]);
  const userShuffledRef = useRef(false);
  const turnTimerRef = useRef<number>(0);

  // Inject verse-manuscript.js scoped CSS once
  useEffect(() => {
    ensureManuscriptCss();
  }, []);

  // Load daily verse + clean classical poetry pool
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    void fetchQuoteOfDay(controller.signal).then((daily) => {
      if (!mounted || userShuffledRef.current || !daily) return;
      setQuote(daily);
      markQuoteAsRecentlyShown(daily, poolRef.current.length);
    });

    void fetchCleanQuotesPool(controller.signal).then((pool) => {
      if (!mounted) return;
      if (pool.length > 0) {
        poolRef.current = pool;
      }
    });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  const handleShuffle = useCallback(() => {
    userShuffledRef.current = true;
    const engine = getVerseManuscriptEngine();
    engine?.triggerPageRipple();
    setIsTurning(true);
    window.clearTimeout(turnTimerRef.current);
    turnTimerRef.current = window.setTimeout(() => {
      setQuote((prev) => nextRandomQuoteFromBag(poolRef.current, prev));
      setIsTurning(false);
    }, 150);
  }, []);

  useEffect(() => () => window.clearTimeout(turnTimerRef.current), []);

  // Mount antique calligraphic shuffle seal from verse-manuscript.js
  useLayoutEffect(() => {
    const sealHost = sealHostRef.current;
    const engine = getVerseManuscriptEngine();
    if (!sealHost || !engine) return;

    mountTrustedHtmlFragment(sealHost, engine.getShuffleSealHtml('nl-solar-verse-shuffle'));
    const btn = sealHost.querySelector<HTMLButtonElement>('#nl-solar-verse-shuffle');
    const onBtnClick = (ev: MouseEvent) => {
      ev.stopPropagation();
      ev.preventDefault();
      handleShuffle();
    };
    const onBtnKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.stopPropagation();
      }
    };
    btn?.addEventListener('click', onBtnClick);
    btn?.addEventListener('keydown', onBtnKeyDown);

    return () => {
      btn?.removeEventListener('click', onBtnClick);
      btn?.removeEventListener('keydown', onBtnKeyDown);
      sealHost.replaceChildren();
    };
  }, [handleShuffle]);

  // Mount miniature poet quill + inkwell SVG from verse-manuscript.js
  useLayoutEffect(() => {
    const quillHost = quillHostRef.current;
    const engine = getVerseManuscriptEngine();
    if (!quillHost || !engine) return;
    mountTrustedHtmlFragment(quillHost, engine.getPoetQuillHtml());
    return () => {
      quillHost.replaceChildren();
    };
  }, []);

  // Run living aged parchment Canvas 2D loop (DPR <= 1.35, paused when hidden)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || paused) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const engine = getVerseManuscriptEngine();
    if (!engine) return;
    engine.init();

    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    const cssW = Math.max(120, Math.round(disc.innerWidth));
    const cssH = Math.max(100, Math.round(disc.innerHeight));
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    let rafId = 0;
    let lastDrawMs = 0;
    const startMs = performance.now();

    const tick = (nowMs: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      // Smooth 30fps ambient parchment breathing, 60fps when hovered/rippling
      const ps = pointerStateRef.current;
      ps.hover += (ps.targetHover - ps.hover) * 0.12;
      const minInterval = ps.hover > 0.05 ? 16 : 32;
      if (nowMs - lastDrawMs >= minInterval) {
        lastDrawMs = nowMs;
        const t = (nowMs - startMs) * 0.001;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        engine.draw(ctx, cssW, cssH, t, {
          hover: ps.hover,
          pointerX: ps.pointerX,
          pointerY: ps.pointerY,
          active: ps.hover > 0.2,
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      if (!document.hidden && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(tick);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [disc.innerWidth, disc.innerHeight, paused]);

  const handleCoreClick = useCallback(
    (ev: React.MouseEvent<HTMLDivElement>) => {
      if ((ev.target as HTMLElement | null)?.closest('[data-nl-verse-shuffle="true"]')) {
        return;
      }
      onOpenPoetry(disc.cx, disc.cy);
    },
    [disc.cx, disc.cy, onOpenPoetry],
  );

  const handlePointerEnter = useCallback(() => {
    pointerStateRef.current.targetHover = 1;
    onHoverChange?.(true);
  }, [onHoverChange]);

  const handlePointerMove = useCallback((ev: React.PointerEvent<HTMLDivElement>) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerStateRef.current.pointerX = (ev.clientX - rect.left) / rect.width;
    pointerStateRef.current.pointerY = (ev.clientY - rect.top) / rect.height;
    pointerStateRef.current.targetHover = 1;
  }, []);

  const handlePointerLeave = useCallback(() => {
    pointerStateRef.current.targetHover = 0;
    onHoverChange?.(false);
  }, [onHoverChange]);

  useEffect(() => {
    return () => {
      onHoverChange?.(false);
    };
  }, [onHoverChange]);

  const rawLines = sanitizeArabicVerseText(quote.text)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const displayLines = rawLines.length <= 2 ? rawLines : rawLines.slice(0, 2);

  // Exact 3D-projected ellipse bounds (pLft, pTop, innerWidth, innerHeight)
  const coreStyle: React.CSSProperties = {
    left: `${disc.pLft.x}px`,
    top: `${disc.pTop.y}px`,
    width: `${disc.innerWidth}px`,
    height: `${disc.innerHeight}px`,
  };

  return (
    <div
      className={`nl-solar-manuscript-core${isMobile ? ' is-mobile' : ''}`}
      style={coreStyle}
      role="button"
      tabIndex={0}
      aria-label="بيت اليوم — فتح صفحة الشعر"
      onClick={handleCoreClick}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onOpenPoetry(disc.cx, disc.cy);
        }
      }}
    >
      <canvas ref={canvasRef} className="nl-solar-manuscript-canvas" aria-hidden="true" />
      <div className="nl-vm-content nl-solar-vm-content">
        <div ref={sealHostRef} className="nl-solar-seal-host" />
        <blockquote className={`nl-vm-verse-block${isTurning ? ' is-turning' : ''}`} dir="rtl" lang="ar">
          {displayLines.map((line, idx) => (
            <p key={idx} className="nl-vm-verse-line nl-solar-verse-line">
              {line}
            </p>
          ))}
        </blockquote>
        <div className="nl-vm-poet-row nl-solar-poet-row" dir="rtl" lang="ar">
          <span ref={quillHostRef} className="nl-solar-quill-host" aria-hidden="true" />
          <span className="nl-vm-poet-name nl-solar-poet-name">{quote.poetName}</span>
        </div>
      </div>
    </div>
  );
});
