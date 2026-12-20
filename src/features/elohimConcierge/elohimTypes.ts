/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Domain types, Darija dialogue cues, rotating ghost prompts, and entry bypass rules
 * for the Elohim AI Concierge Sanctum (`/` entry page).
 */

import { isAutomatedEnv } from '../../utils/env';
import { parseNlLocation } from '../../utils/nlRouter';

export type ElohimStageState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type ElohimEyeLayer =
  | 'none'
  | 'eyes_look_down'
  | 'eyes_look_side'
  | 'eyes_thinking';

export type ElohimMouthLayer =
  | 'none'
  | 'mouth_small'
  | 'mouth_open'
  | 'mouth_soft_smile'
  | 'mouth_smile';

export type ElohimFaceOverride = 'none' | 'happy_eyes_smile' | 'surprised_oh';

export type ElohimSpotlightTarget = 'none' | 'input' | 'voice';

export interface ElohimCue {
  id: string;
  text: string;
  eyes: ElohimEyeLayer;
  spotlight: ElohimSpotlightTarget;
  endFace?: ElohimFaceOverride;
  holdMs?: number;
}

export interface ElohimChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export const ELOHIM_ALWAYS_SKIP_KEY = 'nl_elohim_always_skip';

export const ELOHIM_GHOST_EXAMPLES: readonly string[] = [
  'بغيت نتفرج ففيلم Interstellar...',
  'بغيت نستكشف كوكب الأرض بالثلاثي الأبعاد...',
  'بغيت نصاوب صورة سينمائية بالذكاء الاصطناعي...',
  'بغيت نقرا ولا نسمع القرآن الكريم أو كتاب...',
] as const;

export const ELOHIM_INTRO_CUES: readonly ElohimCue[] = [
  {
    id: 'welcome',
    text: 'مرحبا بيك فـ NL... أنا إلوهيم، رفيقك الذكي فهاد العالم.',
    eyes: 'none',
    spotlight: 'none',
    endFace: 'happy_eyes_smile',
    holdMs: 1450,
  },
  {
    id: 'spotlight_input',
    text: 'كتب ليا شنو بغيتي لتحت — فيلم، سورة، استوديو ولا أي سؤال، ونفتحو ليك فالحين.',
    eyes: 'eyes_look_down',
    spotlight: 'input',
    holdMs: 1650,
  },
  {
    id: 'spotlight_voice',
    text: 'ولا ضغط على Voice إلا بغيتي تهضر معايا بالصوت مباشرة.',
    eyes: 'eyes_look_side',
    spotlight: 'voice',
    holdMs: 1200,
  },
] as const;

export function readAlwaysSkipPreference(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ELOHIM_ALWAYS_SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

export function persistAlwaysSkipPreference(alwaysSkip: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (alwaysSkip) {
      window.localStorage.setItem(ELOHIM_ALWAYS_SKIP_KEY, '1');
    } else {
      window.localStorage.removeItem(ELOHIM_ALWAYS_SKIP_KEY);
    }
  } catch {
    // Ignore storage restrictions in private browsing modes
  }
}

export function shouldBypassElohimEntry(): boolean {
  if (typeof window === 'undefined') return true;
  if (isAutomatedEnv()) return true;
  if (readAlwaysSkipPreference()) return true;

  const params = new URLSearchParams(window.location.search);
  if (
    params.has('launcher') ||
    params.has('q') ||
    params.has('song') ||
    params.has('view')
  ) {
    return true;
  }

  const parsed = parseNlLocation(window.location);
  if (parsed.page !== 'home' || parsed.explicitHome || parsed.songSlug) {
    return true;
  }

  return false;
}
