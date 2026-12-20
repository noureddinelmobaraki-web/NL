/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Manifest & lazy on-demand loader for all 20 Elohim real-time WebP sprite-sheet
 * animations (`6x6` grid, `36` frames, `240x290` per cell, 1.0x real-time timing).
 * Zero initial LCP impact: sheets load only when triggered and cache in memory.
 */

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
] as const;

export type ElohimAnimId = (typeof ELOHIM_ANIM_IDS)[number];

export type ElohimAnimCategory = 'core' | 'ui' | 'idle' | 'crazy';

export type ElohimAnimPriority = 'idle' | 'ui' | 'reaction' | 'easter_egg';

export interface ElohimAnimSpec {
  readonly id: ElohimAnimId;
  readonly file: string;
  readonly category: ElohimAnimCategory;
  readonly frames: 36;
  readonly cols: 6;
  readonly rows: 6;
  readonly durationMs: number;
}

const RAW_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
const ASSET_BASE = `${RAW_BASE.endsWith('/') ? RAW_BASE : `${RAW_BASE}/`}assets/elohim/`;

function makeSpec(
  id: ElohimAnimId,
  category: ElohimAnimCategory,
  durationMs: number,
): ElohimAnimSpec {
  return {
    id,
    file: `${ASSET_BASE}anim_${id}_sheet.webp`,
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

const sheetLoadCache = new Map<ElohimAnimId, Promise<boolean>>();

export function preloadElohimAnim(id: ElohimAnimId): Promise<boolean> {
  const cached = sheetLoadCache.get(id);
  if (cached) return cached;
  if (typeof Image === 'undefined') return Promise.resolve(false);

  const spec = ELOHIM_ANIMATIONS[id];
  const promise = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.decoding = 'async';

    const finish = (ok: boolean) => {
      img.onload = null;
      img.onerror = null;
      if (!ok) sheetLoadCache.delete(id);
      resolve(ok);
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        void img.decode().then(() => finish(true), () => finish(true));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = spec.file;
  });

  sheetLoadCache.set(id, promise);
  return promise;
}
