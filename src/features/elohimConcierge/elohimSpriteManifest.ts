/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Verified 22 secondary sprite layer coordinates matching `public/assets/elohim/elohim_sprites.json`
 * (`528x640` canvas) and mood tag resolver for `<nl_mood>...</nl_mood>`.
 */

import type { ElohimFaceOverride, ElohimPoseLayer } from './elohimTypes';

export interface SpriteLayerBox {
  left: string;
  top: string;
  width: string;
  height: string;
}

export interface SpriteLayerSpec extends SpriteLayerBox {
  id: string;
  file: string;
  group: 'mouth' | 'eyes' | 'face' | 'pose';
}

export const MOUTH_BOX: SpriteLayerBox = {
  left: '31.061%',
  top: '36.562%',
  width: '37.879%',
  height: '16.875%',
};

export const EYES_BOX: SpriteLayerBox = {
  left: '28.030%',
  top: '20.938%',
  width: '43.939%',
  height: '15.625%',
};

export const EYE_LEFT_BOX: SpriteLayerBox = {
  left: '31.061%',
  top: '22.031%',
  width: '17.424%',
  height: '12.031%',
};

export const EYE_RIGHT_BOX: SpriteLayerBox = {
  left: '50.568%',
  top: '22.031%',
  width: '17.424%',
  height: '12.031%',
};

export const FACE_BOX: SpriteLayerBox = {
  left: '28.030%',
  top: '20.938%',
  width: '43.939%',
  height: '33.594%',
};

export const POSE_BOX: SpriteLayerBox = {
  left: '0.000%',
  top: '0.000%',
  width: '100.000%',
  height: '100.000%',
};

export const ELOHIM_SPRITE_LAYERS: readonly SpriteLayerSpec[] = [
  { id: 'mouth_small', file: 'mouth_small.webp', group: 'mouth', ...MOUTH_BOX },
  { id: 'mouth_open', file: 'mouth_open.webp', group: 'mouth', ...MOUTH_BOX },
  { id: 'mouth_soft_smile', file: 'mouth_soft_smile.webp', group: 'mouth', ...MOUTH_BOX },
  { id: 'mouth_smile', file: 'mouth_smile.webp', group: 'mouth', ...MOUTH_BOX },
  { id: 'eyes_look_down', file: 'eyes_look_down.webp', group: 'eyes', ...EYES_BOX },
  { id: 'eyes_look_side', file: 'eyes_look_side.webp', group: 'eyes', ...EYES_BOX },
  { id: 'eyes_thinking', file: 'eyes_thinking.webp', group: 'eyes', ...EYES_BOX },
  { id: 'eyes_half_blink', file: 'eyes_half_blink.webp', group: 'eyes', ...EYES_BOX },
  { id: 'eyes_closed', file: 'eyes_closed.webp', group: 'eyes', ...EYES_BOX },
  { id: 'eye_screen_left_closed', file: 'eye_screen_left_closed-1.webp', group: 'eyes', ...EYE_LEFT_BOX },
  { id: 'eye_screen_right_closed', file: 'eye_screen_right_closed-1.webp', group: 'eyes', ...EYE_RIGHT_BOX },
  { id: 'happy_eyes_smile', file: 'happy_eyes_smile.webp', group: 'face', ...FACE_BOX },
  { id: 'surprised_oh', file: 'surprised_oh.webp', group: 'face', ...FACE_BOX },
  { id: 'face_angry', file: 'face_angry.webp', group: 'face', ...FACE_BOX },
  { id: 'face_sad', file: 'face_sad.webp', group: 'face', ...FACE_BOX },
  { id: 'face_skeptical', file: 'face_skeptical.webp', group: 'face', ...FACE_BOX },
  { id: 'face_smirk', file: 'face_smirk.webp', group: 'face', ...FACE_BOX },
  { id: 'face_wink', file: 'face_wink.webp', group: 'face', ...FACE_BOX },
  { id: 'face_tongue', file: 'face_tongue.webp', group: 'face', ...FACE_BOX },
  { id: 'face_nose_scrunch', file: 'face_nose_scrunch.webp', group: 'face', ...FACE_BOX },
  { id: 'face_cheek_left_poke', file: 'face_cheek_left_poke.webp', group: 'face', ...FACE_BOX },
  { id: 'face_cheek_right_poke', file: 'face_cheek_right_poke.webp', group: 'face', ...FACE_BOX },
  { id: 'face_mouth_tongue_v2', file: 'face_mouth_tongue_v2.webp', group: 'face', ...FACE_BOX },
  { id: 'pose_hand_head', file: 'pose_hand_head.webp', group: 'pose', ...POSE_BOX },
  { id: 'pose_head_tilt_left', file: 'pose_head_tilt_left.webp', group: 'pose', ...POSE_BOX },
  { id: 'pose_head_tilt_right', file: 'pose_head_tilt_right.webp', group: 'pose', ...POSE_BOX },
  { id: 'pose_head_turn_voice', file: 'pose_head_turn_voice.webp', group: 'pose', ...POSE_BOX },
  { id: 'pose_head_nod_down', file: 'pose_head_nod_down.webp', group: 'pose', ...POSE_BOX },
  { id: 'pose_stage_side', file: 'pose_stage_side.webp', group: 'pose', ...POSE_BOX },
  { id: 'pose_stage_up', file: 'pose_stage_up.webp', group: 'pose', ...POSE_BOX },
] as const;

export const ELOHIM_HAIR_ASSETS = {
  baseIdle: 'base_idle.webp',
  hairMask: 'hair_mask.webp',
} as const;

export interface ResolvedElohimMood {
  face: ElohimFaceOverride;
  pose: ElohimPoseLayer;
}

const MOOD_TABLE: Readonly<Record<string, ResolvedElohimMood>> = {
  smirk: { face: 'face_smirk', pose: 'none' },
  wink: { face: 'face_wink', pose: 'none' },
  angry: { face: 'face_angry', pose: 'none' },
  sad: { face: 'face_sad', pose: 'none' },
  skeptical: { face: 'face_skeptical', pose: 'none' },
  happy: { face: 'happy_eyes_smile', pose: 'none' },
  surprised: { face: 'surprised_oh', pose: 'none' },
  tongue: { face: 'face_tongue', pose: 'none' },
  hand_head: { face: 'none', pose: 'pose_hand_head' },
  tilt_left: { face: 'none', pose: 'pose_head_tilt_left' },
  tilt_right: { face: 'none', pose: 'pose_head_tilt_right' },
};

export function resolveElohimMood(raw: string): ResolvedElohimMood | null {
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return MOOD_TABLE[key] ?? null;
}
