/**
 * Typed ESM bridge for the 10 pre-placed procedural Canvas 2D launcher engines:
 * - white-orb.js (6-layer celestial White Orb engine)
 * - verse-manuscript.js (Ancient Arabic Manuscript parchment + calligraphic seal + quill)
 * - 8 capsule world engines (watch, listen, read, art, play, ai-tools, browser-tools, nostalgia)
 */

import './white-orb.js';
import './verse-manuscript.js';
import './capsules/watch.js';
import './capsules/listen.js';
import './capsules/read.js';
import './capsules/art.js';
import './capsules/play.js';
import './capsules/ai-tools.js';
import './capsules/browser-tools.js';
import './capsules/nostalgia.js';

export type CapsuleId =
  | 'watch'
  | 'listen'
  | 'read'
  | 'art'
  | 'play'
  | 'ai-tools'
  | 'browser-tools'
  | 'nostalgia';

export const CAPSULE_IDS: readonly CapsuleId[] = [
  'watch',
  'listen',
  'read',
  'art',
  'play',
  'ai-tools',
  'browser-tools',
  'nostalgia',
] as const;

export interface CapsuleDrawState {
  hover: number;
  pointerX: number;
  pointerY: number;
  active: boolean;
}

export interface CapsuleAnimationEngine {
  id: string;
  init: () => void;
  draw: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    state?: Partial<CapsuleDrawState>,
  ) => void;
}

export interface WhiteOrbEngine {
  id: string;
  init: () => void;
  stamp: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    intensity: number,
    pulse: number,
    isHovered: boolean | number,
    spinAngle: number,
    tiltAngle: number,
    squashY: number,
    grayBlend?: number,
    tintHex?: string | null,
    tintBlend?: number,
    timeSec?: number,
  ) => void;
  stampDiscHalo: (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rOut: number,
    alpha: number,
  ) => void;
}

export interface VerseManuscriptEngine {
  id: string;
  init: () => void;
  triggerPageRipple: () => void;
  draw: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: number,
    state?: Partial<CapsuleDrawState>,
  ) => void;
  getShuffleSealHtml: (buttonId?: string) => string;
  getPoetQuillHtml: () => string;
  getStylesCss: () => string;
}

declare global {
  interface Window {
    NL_WHITE_ORB?: WhiteOrbEngine;
    NL_VERSE_MANUSCRIPT?: VerseManuscriptEngine;
    NL_ANIMATIONS?: Partial<Record<CapsuleId, CapsuleAnimationEngine>>;
  }
}

let enginesBooted = false;

export function initLauncherEngines(): void {
  if (enginesBooted || typeof window === 'undefined') return;
  enginesBooted = true;
  window.NL_WHITE_ORB?.init();
  window.NL_VERSE_MANUSCRIPT?.init();
  const anims = window.NL_ANIMATIONS;
  if (anims) {
    for (const id of CAPSULE_IDS) {
      anims[id]?.init();
    }
  }
}

export function getWhiteOrbEngine(): WhiteOrbEngine | null {
  if (typeof window === 'undefined') return null;
  return window.NL_WHITE_ORB ?? null;
}

export function getVerseManuscriptEngine(): VerseManuscriptEngine | null {
  if (typeof window === 'undefined') return null;
  return window.NL_VERSE_MANUSCRIPT ?? null;
}

export function getCapsuleAnimation(id: CapsuleId): CapsuleAnimationEngine | null {
  if (typeof window === 'undefined') return null;
  return window.NL_ANIMATIONS?.[id] ?? null;
}
