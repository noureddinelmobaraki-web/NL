/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Manifest for all 20 Elohim real-time HD WebP sprite-sheet animations hosted on
 * Cloudflare R2 (`6x6` grid, `36` frames, `352x426` per cell = `2112x2556` sheet,
 * exact 1.0x real-time timing). Re-exports 4-layer cache helpers from `elohimAssetCache`.
 */

import { ELOHIM_HD_CDN_BASE } from '../../config/media';
import type { CallSfxId } from '../call/sfxCatalog';

export const ELOHIM_ANIM_IDS = [
  'laugh_natural',
  'nod_agree',
  'head_shake_no',
  'curious_lean',
  'sigh_shrug',
  'wink_playful',
  'surprised_huh',
  'shush_secret',
  'eyebrow_judge',
  'look_voice_btn',
  'waiting_think',
  'soft_welcome_smile',
  'hair_tuck_idle',
  'soft_yawn_idle',
  'crazy_cat_ears',
  'crazy_glass_knock',
  'crazy_disgust_wave',
  'crazy_dramatic_gasp',
  'crazy_tongue_blep',
  'crazy_glitch_stare',
  'stage_side_enter',
  'stage_side_loop',
  'stage_side_exit',
  'stage_up_enter',
  'stage_up_loop',
  'stage_up_exit',
] as const;

export type ElohimAnimId = (typeof ELOHIM_ANIM_IDS)[number];

export type ElohimAnimCategory = 'core' | 'ui' | 'idle' | 'crazy' | 'stage';

export type ElohimAnimPriority =
  | 'long_idle'
  | 'long_wait'
  | 'post_speech_model'
  | 'call_explicit'
  | 'sfx'
  | 'easter_egg'
  | 'stage';

export interface ElohimAnimSpec {
  readonly id: ElohimAnimId;
  readonly file: string;
  readonly category: ElohimAnimCategory;
  readonly frames: 36;
  readonly cols: 6;
  readonly rows: 6;
  readonly durationMs: number;
}

function makeSpec(
  id: ElohimAnimId,
  category: ElohimAnimCategory,
  durationMs: number,
): ElohimAnimSpec {
  return {
    id,
    file: `${ELOHIM_HD_CDN_BASE}/anim_${id}_sheet.webp`,
    category,
    frames: 36,
    cols: 6,
    rows: 6,
    durationMs,
  };
}

export const ELOHIM_ANIMATIONS: Readonly<Record<ElohimAnimId, ElohimAnimSpec>> = {
  laugh_natural: makeSpec('laugh_natural', 'core', 4000),
  nod_agree: makeSpec('nod_agree', 'core', 4750),
  head_shake_no: makeSpec('head_shake_no', 'core', 4042),
  curious_lean: makeSpec('curious_lean', 'core', 4208),
  sigh_shrug: makeSpec('sigh_shrug', 'core', 4333),
  wink_playful: makeSpec('wink_playful', 'core', 4292),
  surprised_huh: makeSpec('surprised_huh', 'core', 4292),
  shush_secret: makeSpec('shush_secret', 'core', 4542),
  eyebrow_judge: makeSpec('eyebrow_judge', 'core', 4917),
  look_voice_btn: makeSpec('look_voice_btn', 'ui', 4458),
  waiting_think: makeSpec('waiting_think', 'ui', 4792),
  soft_welcome_smile: makeSpec('soft_welcome_smile', 'ui', 3792),
  hair_tuck_idle: makeSpec('hair_tuck_idle', 'idle', 4042),
  soft_yawn_idle: makeSpec('soft_yawn_idle', 'idle', 4250),
  crazy_cat_ears: makeSpec('crazy_cat_ears', 'crazy', 4042),
  crazy_glass_knock: makeSpec('crazy_glass_knock', 'crazy', 4625),
  crazy_disgust_wave: makeSpec('crazy_disgust_wave', 'crazy', 4708),
  crazy_dramatic_gasp: makeSpec('crazy_dramatic_gasp', 'crazy', 4875),
  crazy_tongue_blep: makeSpec('crazy_tongue_blep', 'crazy', 4458),
  crazy_glitch_stare: makeSpec('crazy_glitch_stare', 'crazy', 4792),
  stage_side_enter: makeSpec('stage_side_enter', 'stage', 3010),
  stage_side_loop: makeSpec('stage_side_loop', 'stage', 5010),
  stage_side_exit: makeSpec('stage_side_exit', 'stage', 3010),
  stage_up_enter: makeSpec('stage_up_enter', 'stage', 3400),
  stage_up_loop: makeSpec('stage_up_loop', 'stage', 5200),
  stage_up_exit: makeSpec('stage_up_exit', 'stage', 3400),
};

export const SFX_TO_ANIM_MAP: Readonly<Record<CallSfxId, ElohimAnimId>> = {
  liar_catch: 'eyebrow_judge',
  unfair_shame: 'crazy_dramatic_gasp',
  anime_ahh: 'crazy_dramatic_gasp',
  applause: 'laugh_natural',
  got_it_ayeh: 'nod_agree',
  sarcastic_fart: 'crazy_disgust_wave',
  gender_gag: 'laugh_natural',
  heavy_task_start: 'waiting_think',
  virus_prank: 'crazy_glitch_stare',
  site_flex: 'curious_lean',
  huh_confused_1: 'surprised_huh',
  huh_confused_2: 'surprised_huh',
  refusal_limit: 'head_shake_no',
  pushy_user: 'eyebrow_judge',
  opening_greeting: 'wink_playful',
  hacking_request: 'shush_secret',
  cat_meow: 'crazy_cat_ears',
  social_engineering: 'shush_secret',
  cant_change_setting: 'head_shake_no',
  sad_disappointed: 'sigh_shrug',
  report_threat: 'crazy_glitch_stare',
  darija_complaint: 'sigh_shrug',
};

export function isElohimAnimId(value: unknown): value is ElohimAnimId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ELOHIM_ANIMATIONS, value);
}

export {
  ELOHIM_FETCH_TIMEOUT_MS,
  ELOHIM_HD_CACHE_NAME,
  ELOHIM_LRU_MAX_ENTRIES,
  ELOHIM_PREWARM_TIMEOUT_MS,
  loadElohimAnim,
  pinElohimAnim,
  preloadElohimAnim,
  scheduleElohimPrewarm,
  unpinElohimAnim,
  type ElohimResolvedSheet,
} from './elohimAssetCache';
