/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Typed stateless client for POST /studio/vid-ai (6 structured-JSON modes).
 * Zero eval() — validates & clamps every numeric field defensively on arrival.
 */

import { WORKER_STUDIO_BASE } from '../sub/audioChunker';
import { computeProjectDuration } from './motionMath';
import type { SubLanguage } from '../sub/types';
import {
  DEFAULT_CAPTION_STYLE,
  DEFAULT_FILTER_RECIPE,
  DEFAULT_TRANSITION,
  type CaptionStyleSpec,
  type FilterRecipe,
  type MotionKeyframe,
  type TransitionRecipe,
  type VidAspectRatio,
  type VidProjectState,
} from './vidEdit.types';

export type VidAiMode =
  | 'create_filter'
  | 'create_animation'
  | 'create_transition'
  | 'create_caption_style'
  | 'story_director'
  | 'edit_agent';

export interface AiStorySceneSpec {
  index: number;
  narrationText: string;
  imagePrompt: string;
  useParallaxCutout: boolean;
  cameraMotion: MotionKeyframe[];
  transitionIn: TransitionRecipe;
  overlayHeadline: string;
}

export interface AiStoryDirectorResult {
  title: string;
  globalFilter: FilterRecipe;
  captionStyle: CaptionStyleSpec;
  voiceStylePrompt: string;
  scenes: AiStorySceneSpec[];
}

export type AiEditAgentOperation =
  | { op: 'remove_silence'; clipId?: string; thresholdDb?: number; minSilenceSec?: number }
  | {
      op: 'trim_clip';
      clipId?: string;
      inSec?: number;
      outSec?: number;
      startSec?: number;
      durationSec?: number;
    }
  | { op: 'split_clip'; clipId?: string; timelineSec: number }
  | { op: 'delete_clip'; clipId?: string }
  | { op: 'set_speed'; clipId?: string; speed: number }
  | { op: 'apply_filter'; clipId?: string; filter: FilterRecipe }
  | { op: 'apply_animation'; clipId?: string; keyframes: MotionKeyframe[] }
  | { op: 'apply_transition'; clipId?: string; edge: 'in' | 'out'; transition: TransitionRecipe }
  | {
      op: 'add_text_overlay';
      text: string;
      kind?: 'text' | 'badge' | 'arrow';
      startSec?: number;
      durationSec?: number;
      style?: CaptionStyleSpec;
    }
  | { op: 'trigger_auto_captions'; language?: SubLanguage; style?: CaptionStyleSpec }
  | { op: 'generate_voiceover'; script: string; voice?: string; stylePrompt?: string; startSec?: number }
  | {
      op: 'generate_broll_image';
      prompt: string;
      startSec?: number;
      durationSec?: number;
      useParallaxCutout?: boolean;
    };

export interface AiEditAgentResult {
  replyArabic: string;
  operations: AiEditAgentOperation[];
}

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 1000) / 1000));
}

function sanitizeHex(val: unknown, fallback: string): string {
  const s = String(val || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  return fallback;
}

export function normalizeFilterRecipe(raw: Partial<FilterRecipe> | undefined): FilterRecipe {
  const r = raw ?? {};
  const rgb = clamp(r.chromaticAberration ?? r.rgbSplit, 0, 1, 0);
  const splitShadows = sanitizeHex(r.splitToneShadowsHex, '#000000');
  const splitHighlights = sanitizeHex(r.splitToneHighlightsHex, '#ffffff');
  const splitStrength = clamp(r.splitToneStrength, 0, 1, 0);
  return {
    ...DEFAULT_FILTER_RECIPE,
    presetId: String(r.presetId || `ai_${Date.now().toString(36)}`).slice(0, 64),
    brightness: clamp(r.brightness, 0.3, 1.8, 1),
    contrast: clamp(r.contrast, 0.4, 2.0, 1),
    saturation: clamp(r.saturation, 0, 2.0, 1),
    exposure: clamp(r.exposure, -1, 1, 0),
    temperature: clamp(r.temperature, -1, 1, 0),
    tint: clamp(r.tint, -1, 1, 0),
    sepia: clamp(r.sepia, 0, 1, 0),
    hueRotate: clamp(r.hueRotate, -180, 180, 0),
    grayscale: clamp(r.grayscale, 0, 1, 0),
    blur: clamp(r.blur, 0, 24, 0),
    vignette: clamp(r.vignette, 0, 1, 0),
    grain: clamp(r.grain, 0, 1, 0),
    bloom: clamp(r.bloom, 0, 1, 0),
    rgbSplit: rgb,
    chromaticAberration: rgb,
    scanlines: clamp(r.scanlines, 0, 1, 0),
    letterbox: clamp(r.letterbox, 0, 0.22, 0),
    splitToneShadowsHex: splitShadows,
    splitToneHighlightsHex: splitHighlights,
    splitToneStrength: splitStrength,
    colorWash: {
      color: sanitizeHex(r.colorWash?.color, splitHighlights),
      opacity: clamp(r.colorWash?.opacity, 0, 0.8, 0),
    },
  };
}

export function normalizeKeyframes(raw: MotionKeyframe[] | undefined): MotionKeyframe[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw.slice(0, 8).map((kf, idx) => {
    const tNorm = clamp(kf.tNorm ?? kf.tSec, 0, 1, raw.length > 1 ? idx / (raw.length - 1) : 0);
    return {
      tSec: kf.tSec ?? tNorm,
      tNorm,
      x: kf.x !== undefined ? clamp(kf.x, -1, 1, 0) : undefined,
      y: kf.y !== undefined ? clamp(kf.y, -1, 1, 0) : undefined,
      scale: kf.scale !== undefined ? clamp(kf.scale, 0.1, 4, 1) : undefined,
      rotation: kf.rotation !== undefined ? clamp(kf.rotation, -360, 360, 0) : undefined,
      opacity: kf.opacity !== undefined ? clamp(kf.opacity, 0, 1, 1) : undefined,
      blur: kf.blur !== undefined ? clamp(kf.blur, 0, 24, 0) : undefined,
      skewX: kf.skewX !== undefined ? clamp(kf.skewX, -45, 45, 0) : undefined,
      easing: kf.easing ?? 'easeInOut',
      springStiffness: kf.springStiffness,
      springDamping: kf.springDamping,
    };
  });
}

export function normalizeTransition(raw: Partial<TransitionRecipe> | undefined): TransitionRecipe {
  const r = raw ?? {};
  return {
    ...DEFAULT_TRANSITION,
    type: r.type ?? 'fade',
    durationSec: clamp(r.durationSec, 0.15, 2, 0.45),
    direction: r.direction ?? 'left',
    flashColor: sanitizeHex(r.flashColor, '#ffffff'),
    rgbSplit: r.rgbSplit !== undefined ? clamp(r.rgbSplit, 0, 1, 0) : undefined,
    easing: r.easing ?? 'easeInOut',
  };
}

export function normalizeCaptionStyle(raw: Partial<CaptionStyleSpec> | undefined): CaptionStyleSpec {
  const r = raw ?? {};
  return {
    ...DEFAULT_CAPTION_STYLE,
    fontFamily: r.fontFamily ?? 'Cairo',
    fontSize: clamp(r.fontSize, 22, 110, 50),
    color: sanitizeHex(r.color, '#ffffff'),
    highlightColor: sanitizeHex(r.highlightColor, '#ffffff'),
    backgroundColor: sanitizeHex(r.backgroundColor, '#000000'),
    backgroundOpacity: clamp(r.backgroundOpacity, 0, 1, 0.72),
    outlineColor: sanitizeHex(r.outlineColor, '#000000'),
    outlineWidth: clamp(r.outlineWidth, 0, 16, 4),
    shadowColor: sanitizeHex(r.shadowColor, '#000000'),
    boxRadius: clamp(r.boxRadius, 0, 48, 14),
    bold: typeof r.bold === 'boolean' ? r.bold : true,
    align: r.align ?? 'center',
    positionY: clamp(r.positionY, -0.45, 0.45, 0.32),
    karaokeMode: typeof r.karaokeMode === 'boolean' ? r.karaokeMode : true,
    animationPreset: r.animationPreset ?? 'pop',
  };
}

async function postVidAi<T>(payload: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/vid-ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let detail = `تعذّر تنفيذ الطلب الذكي (HTTP ${res.status})`;
    try {
      const errData = (await res.json()) as { detail?: string; error?: string };
      if (errData?.detail) detail = errData.detail;
    } catch {
      /* ignore parse failure */
    }
    throw new Error(detail);
  }

  return (await res.json()) as T;
}

export async function createAiFilter(
  description: string,
  signal?: AbortSignal,
): Promise<{ name: string; summary: string; filter: FilterRecipe }> {
  const data = await postVidAi<{
    name?: string;
    summary?: string;
    filter?: Partial<FilterRecipe>;
  }>({ mode: 'create_filter', description }, signal);
  return {
    name: String(data.name || 'فلتر مبتكر').trim(),
    summary: String(data.summary || '').trim(),
    filter: normalizeFilterRecipe(data.filter),
  };
}

export async function createAiAnimation(
  description: string,
  targetKind: 'media' | 'overlay' | 'cutout',
  signal?: AbortSignal,
): Promise<{ name: string; summary: string; keyframes: MotionKeyframe[] }> {
  const data = await postVidAi<{
    name?: string;
    summary?: string;
    keyframes?: MotionKeyframe[];
  }>({ mode: 'create_animation', description, targetKind }, signal);
  return {
    name: String(data.name || 'حركة مبتكرة').trim(),
    summary: String(data.summary || '').trim(),
    keyframes: normalizeKeyframes(data.keyframes),
  };
}

export async function createAiTransition(
  description: string,
  signal?: AbortSignal,
): Promise<{ name: string; transition: TransitionRecipe }> {
  const data = await postVidAi<{
    name?: string;
    transition?: Partial<TransitionRecipe>;
  }>({ mode: 'create_transition', description }, signal);
  return {
    name: String(data.name || 'انتقال مبتكر').trim(),
    transition: normalizeTransition(data.transition),
  };
}

export async function createAiCaptionStyle(
  description: string,
  signal?: AbortSignal,
): Promise<{ name: string; style: CaptionStyleSpec }> {
  const data = await postVidAi<{
    name?: string;
    style?: Partial<CaptionStyleSpec>;
  }>({ mode: 'create_caption_style', description }, signal);
  return {
    name: String(data.name || 'ستايل ترجمة').trim(),
    style: normalizeCaptionStyle(data.style),
  };
}

export async function runAiStoryDirector(
  params: {
    idea: string;
    language: 'ar' | 'en' | 'fr';
    sceneCount: number;
    visualMood: string;
    aspectRatio: VidAspectRatio;
    voiceStyleHint?: string;
  },
  signal?: AbortSignal,
): Promise<AiStoryDirectorResult> {
  const data = await postVidAi<Partial<AiStoryDirectorResult>>(
    { mode: 'story_director', ...params },
    signal,
  );
  const scenes = Array.isArray(data.scenes)
    ? data.scenes.map((sc, idx) => ({
        index: idx + 1,
        narrationText: String(sc.narrationText || '').trim(),
        imagePrompt: String(sc.imagePrompt || '').trim(),
        useParallaxCutout: Boolean(sc.useParallaxCutout),
        cameraMotion: normalizeKeyframes(sc.cameraMotion),
        transitionIn: normalizeTransition(sc.transitionIn),
        overlayHeadline: String(sc.overlayHeadline || '').trim(),
      }))
    : [];

  return {
    title: String(data.title || 'قصة مصوّرة').trim(),
    globalFilter: normalizeFilterRecipe(data.globalFilter),
    captionStyle: normalizeCaptionStyle(data.captionStyle),
    voiceStylePrompt: String(data.voiceStylePrompt || '').trim(),
    scenes,
  };
}

export function summarizeProjectForAgent(
  project: VidProjectState,
  selectedClipId: string | null,
  playheadSec: number,
) {
  return {
    name: project.name,
    aspectRatio: project.aspectRatio,
    fps: project.fps,
    totalDurationSec: computeProjectDuration(project),
    playheadSec: Math.round(playheadSec * 100) / 100,
    selectedClipId,
    mediaClips: project.mediaClips.map((c) => ({
      id: c.id,
      kind: c.kind,
      name: c.name,
      startSec: c.startSec,
      durationSec: c.durationSec,
      speed: c.speed,
      filterPreset: c.filter.presetId,
    })),
    audioClips: project.audioClips.map((c) => ({
      id: c.id,
      name: c.name,
      startSec: c.startSec,
      durationSec: c.durationSec,
      speed: c.speed,
    })),
    overlayClips: project.overlayClips.map((c) => ({
      id: c.id,
      kind: c.kind,
      text: c.text.slice(0, 60),
      startSec: c.startSec,
      durationSec: c.durationSec,
    })),
  };
}

export async function runAiEditAgent(
  command: string,
  project: VidProjectState,
  selectedClipId: string | null,
  playheadSec: number,
  signal?: AbortSignal,
): Promise<AiEditAgentResult> {
  const data = await postVidAi<Partial<AiEditAgentResult>>(
    {
      mode: 'edit_agent',
      command,
      projectSummary: summarizeProjectForAgent(project, selectedClipId, playheadSec),
    },
    signal,
  );
  return {
    replyArabic: String(data.replyArabic || 'تم تنفيذ التعديلات المطلوبة.').trim(),
    operations: Array.isArray(data.operations) ? data.operations : [],
  };
}
