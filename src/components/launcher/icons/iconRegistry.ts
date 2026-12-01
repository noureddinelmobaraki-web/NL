/**
 * Registry for ALL 30 complete animated SVG icon definitions.
 * Injects all scoped @keyframes CSS rules once into document.head.
 */

import './defs/arrow-left-right.js';
import './defs/audio-lines.js';
import './defs/book-open.js';
import './defs/captions.js';
import './defs/cassette-tape.js';
import './defs/clapperboard.js';
import './defs/contrast.js';
import './defs/disc-3.js';
import './defs/feather.js';
import './defs/film.js';
import './defs/flame.js';
import './defs/gamepad-2.js';
import './defs/headphones.js';
import './defs/image.js';
import './defs/joystick.js';
import './defs/message-square-text.js';
import './defs/monitor.js';
import './defs/music.js';
import './defs/newspaper.js';
import './defs/palette.js';
import './defs/pen-tool.js';
import './defs/phone-call.js';
import './defs/popcorn.js';
import './defs/radio.js';
import './defs/scissors.js';
import './defs/smile.js';
import './defs/sparkles.js';
import './defs/tv-2.js';
import './defs/tv.js';
import './defs/wrench.js';

export interface AnimatedIconDef {
  name: string;
  purpose: string;
  svg: string;
  css: string;
}

declare global {
  interface Window {
    NL_ICON_DEFS?: Record<string, AnimatedIconDef>;
  }
}

const STYLE_ELEMENT_ID = 'nl-launcher-animated-icons-css';

const BASE_ICON_CSS = `
.nl-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 0;
  flex-shrink: 0;
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), filter 220ms ease;
}
.nl-icon-svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}
.nl-icon[data-variant="orb"] {
  color: #000000;
}
.nl-icon[data-variant="orb"].is-hovered,
.lum-orb-hit:hover .nl-icon[data-variant="orb"],
.lum-orb-hit:focus-visible .nl-icon[data-variant="orb"],
.lum-orb-hit.is-linked-lit .nl-icon[data-variant="orb"],
.mob-lum-orb-hit:hover .nl-icon[data-variant="orb"],
.mob-lum-orb-hit.is-focused .nl-icon[data-variant="orb"] {
  color: #000000;
  transform: scale(1.1);
  filter: drop-shadow(0 0 3px rgba(0, 0, 0, 0.86)) drop-shadow(0 0 9px rgba(0, 0, 0, 0.48));
}
.nl-icon[data-variant="wedge"] {
  color: #ffffff;
  filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.72));
}
.orbit-wedge:hover .nl-icon[data-variant="wedge"],
.orbit-wedge.is-expanded .nl-icon[data-variant="wedge"] {
  transform: scale(1.12);
  filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.75)) drop-shadow(0 1px 4px rgba(0, 0, 0, 0.8));
}
.nl-icon[data-variant="hud"] {
  color: currentColor;
}
@media (prefers-reduced-motion: reduce) {
  .nl-icon-svg *,
  .nl-icon * {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
  }
}
`;

let stylesInjected = false;

export function ensureAnimatedIconStyles(): void {
  if (stylesInjected || typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ELEMENT_ID)) {
    stylesInjected = true;
    return;
  }
  const defs = window.NL_ICON_DEFS ?? {};
  const cssParts: string[] = [BASE_ICON_CSS];
  for (const key of Object.keys(defs)) {
    const def = defs[key];
    if (def?.css) {
      cssParts.push(def.css);
    }
  }
  const styleEl = document.createElement('style');
  styleEl.id = STYLE_ELEMENT_ID;
  styleEl.textContent = cssParts.join('\n');
  document.head.appendChild(styleEl);
  stylesInjected = true;
}

export function getAnimatedIconDef(name: string): AnimatedIconDef | null {
  if (typeof window === 'undefined') return null;
  return window.NL_ICON_DEFS?.[name] ?? null;
}

export function getRegisteredAnimatedIconNames(): string[] {
  if (typeof window === 'undefined' || !window.NL_ICON_DEFS) return [];
  return Object.keys(window.NL_ICON_DEFS);
}
