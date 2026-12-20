/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Domain types, Darija intro cues, quick prompts, rotating ghost examples,
 * and entry bypass rules for the Elohim AI Concierge Sanctum (`/` entry page).
 */

import { isAutomatedEnv } from '../../utils/env';
import { parseNlLocation } from '../../utils/nlRouter';

export type ElohimStageState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type ElohimEyeLayer =
  | 'none'
  | 'eyes_look_down'
  | 'eyes_look_side'
  | 'eyes_thinking'
  | 'eyes_half_blink'
  | 'eyes_closed'
  | 'eye_screen_left_closed'
  | 'eye_screen_right_closed';

export type ElohimMouthLayer =
  | 'none'
  | 'mouth_small'
  | 'mouth_open'
  | 'mouth_soft_smile'
  | 'mouth_smile';

export type ElohimFaceOverride =
  | 'none'
  | 'happy_eyes_smile'
  | 'surprised_oh'
  | 'face_angry'
  | 'face_sad'
  | 'face_skeptical'
  | 'face_smirk'
  | 'face_wink'
  | 'face_tongue'
  | 'face_nose_scrunch'
  | 'face_cheek_left_poke'
  | 'face_cheek_right_poke'
  | 'face_mouth_tongue_v2';

export type ElohimPoseLayer =
  | 'none'
  | 'pose_hand_head'
  | 'pose_head_tilt_left'
  | 'pose_head_tilt_right'
  | 'pose_head_turn_voice'
  | 'pose_head_nod_down';

export type ElohimHairMode = 'black' | 'white' | 'neon_gold' | 'crimson';
export type ElohimHairPopPhase = 'seated' | 'launching' | 'bald_hold' | 'dropping';
export type ElohimRecoilDir = 'none' | 'left' | 'right' | 'up' | 'down' | 'squint';

export type ElohimSpotlightTarget = 'none' | 'input' | 'voice';

export interface ElohimCue {
  id: string;
  text: string;
  eyes: ElohimEyeLayer;
  pose?: ElohimPoseLayer;
  spotlight: ElohimSpotlightTarget;
  endFace?: ElohimFaceOverride;
  holdMs?: number;
}

export interface ElohimChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export const ELOHIM_ALWAYS_SKIP_KEY = 'nl_elohim_always_skip';
export const ELOHIM_OFFLINE_MESSAGE = 'اي... مشات الكنكسيو';

export const ELOHIM_INTRO_CUES: readonly ElohimCue[] = [
  {
    id: 'greet',
    text: 'سلام الزين... مرحبا بيك. شنو بغيتي؟',
    eyes: 'none',
    pose: 'none',
    spotlight: 'none',
    endFace: 'face_smirk',
    holdMs: 1650,
  },
  {
    id: 'spotlight_input',
    text: 'شوف لتحت، عندك هنا هاد البلاصة كتب فيها اللي بغيتي... يا فيلم تفرجو، يا سيري، يا أنمي، يا مانغا، يا كتاب ولا قرآن تسمعو، ولا أدوات تعديل كاملة للفيديوهات والصور وتحويل PDF، غير طلب...',
    eyes: 'eyes_look_down',
    pose: 'pose_head_nod_down',
    spotlight: 'input',
    holdMs: 2200,
  },
  {
    id: 'spotlight_voice',
    text: 'وتقدر تعفط على Voice كيف كتبان ليك لتحت وتهضر بصوتك مباشرة، ويساريك فالسيت ويقولك شنو كاين.',
    eyes: 'eyes_look_side',
    pose: 'pose_head_turn_voice',
    spotlight: 'voice',
    holdMs: 1850,
  },
] as const;

export const ELOHIM_QUICK_PROMPTS: readonly string[] = [
  'بغيت نتفرج فشي فيلم',
  'خدم ليا شي أغنية',
  'بغيت نسمع القرآن',
  'بغيت نشوف أنمي',
  'حل music-battle',
  'حل room بغيت نعلّق شي حاجة',
] as const;

export const ELOHIM_GHOST_EXAMPLES: readonly string[] = [
  'بغيت نتفرج ففيلم Interstellar...',
  'خدم ليا شي أغنية زوينة دابا...',
  'سمّعني سورة الكهف بصوت العجمي...',
  'قلب ليا على أنمي Attack on Titan...',
  'حل ليا music-battle نلعبو جولة...',
  'حل room بغيت نعلّق شي حاجة...',
  'بغيت نقرا كتاب ولا كتاب صوتي...',
  'ورّيني كوكب الأرض بالثلاثي الأبعاد...',
  'صاوب ليا صورة ولا فيديو بالذكاء...',
  'حوّل ليا ملف ولا عدّل PDF...',
  'فتح مختبر الصور نعدّل تصويرة...',
  'بغيت نعدّل فيديو ولا مقطع صوتي...',
  'عزل الصوت ولا استنسخ نبرة صوتية...',
  'حيد الخلفية من تصويرة فالحين...',
  'فتح الألعاب ولا التلفزة المباشرة...',
  'خدم الراديو ولا كرتون وشارات زمان...',
  'ورّيني المعرض الفني والشعر والمجلات...',
  'دخلني لعالم الريترو ولا XP...',
  'فتح استوديو ثلاثي الأبعاد والفيكتور...',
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
