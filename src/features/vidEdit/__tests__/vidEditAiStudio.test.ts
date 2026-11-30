import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  loadSavedAiFilters,
  removeSavedAiFilter,
  saveAiFilterToLibrary,
} from '../customFxLibrary';
import { executeAiAgentOperations } from '../editAgentExecutor';
import { computeTransitionEffect, interpolateKeyframes } from '../motionMath';
import { buildStoryVideoPipeline } from '../storyDirectorPipeline';
import {
  createAiFilter,
  normalizeCaptionStyle,
  normalizeFilterRecipe,
  normalizeKeyframes,
  normalizeTransition,
  runAiEditAgent,
  summarizeProjectForAgent,
} from '../vidAiClient';
import {
  DEFAULT_FILTER_RECIPE,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  createInitialVidProject,
  type VidEditOperation,
} from '../vidEdit.types';
import { applyVidEditOperations } from '../vidProjectOps';

describe('NL Vid Edit AI Director & Generative FX (Part 2)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    if (typeof window !== 'undefined') {
      window.localStorage.clear();
    }
  });

  it('resolves tNorm keyframes, skewX, custom spring params, and flashColor transitions deterministically', () => {
    const kf = interpolateKeyframes(
      [
        { tSec: 0, tNorm: 0, x: -0.2, skewX: 12, scale: 0.8, easing: 'linear' },
        { tSec: 0, tNorm: 1, x: 0.2, skewX: 0, scale: 1.2, easing: 'linear' },
      ],
      3,
      DEFAULT_TRANSFORM,
      6,
    );
    expect(kf.x).toBeCloseTo(0, 4);
    expect(kf.skewX).toBeCloseTo(6, 4);
    expect(kf.scale).toBeCloseTo(1, 4);

    const tr = computeTransitionEffect(
      { type: 'flash', durationSec: 0.6, flashColor: '#ff0044', rgbSplit: 0.5 },
      { type: 'none', durationSec: 0 },
      0.15,
      5,
    );
    expect(tr.flashAlpha).toBeGreaterThan(0.5);
    expect(tr.flashColor).toBe('#ff0044');
    expect(tr.rgbSplitBoost).toBeGreaterThan(0.2);
  });

  it('defensively normalizes and clamps untrusted JSON FX schemas with zero eval()', () => {
    const f = normalizeFilterRecipe({
      brightness: 99,
      contrast: -5,
      chromaticAberration: 2.5,
      splitToneShadowsHex: 'not-hex',
      splitToneHighlightsHex: '#AABBCC',
      splitToneStrength: 1.8,
    });
    expect(f.brightness).toBe(1.8);
    expect(f.contrast).toBe(0.4);
    expect(f.rgbSplit).toBe(1);
    expect(f.chromaticAberration).toBe(1);
    expect(f.splitToneShadowsHex).toBe('#000000');
    expect(f.splitToneHighlightsHex).toBe('#aabbcc');
    expect(f.splitToneStrength).toBe(1);

    const kfs = normalizeKeyframes([
      { tSec: 0, tNorm: -1, skewX: 120, scale: 0.001, easing: 'spring' },
      { tSec: 0, tNorm: 4, skewX: -90, scale: 25, easing: 'easeInOut' },
    ]);
    expect(kfs[0].tNorm).toBe(0);
    expect(kfs[0].skewX).toBe(45);
    expect(kfs[0].scale).toBe(0.1);
    expect(kfs[1].tNorm).toBe(1);
    expect(kfs[1].skewX).toBe(-45);
    expect(kfs[1].scale).toBe(4);

    const tr = normalizeTransition({ type: 'whip_pan', durationSec: 9, flashColor: '#112233' });
    expect(tr.durationSec).toBe(2);
    expect(tr.flashColor).toBe('#112233');

    const cs = normalizeCaptionStyle({ fontSize: 500, boxRadius: -10, bold: true });
    expect(cs.fontSize).toBe(110);
    expect(cs.boxRadius).toBe(0);
  });

  it('persists custom AI filters in browser localStorage', () => {
    const f = normalizeFilterRecipe({ contrast: 1.35, grain: 0.4, vignette: 0.5 });
    const list1 = saveAiFilterToLibrary({
      name: 'نوار تسعيناتي',
      summary: 'تباين عالٍ مع تحبب خفيف',
      filter: f,
    });
    expect(list1).toHaveLength(1);
    expect(loadSavedAiFilters()[0].name).toBe('نوار تسعيناتي');

    const list2 = removeSavedAiFilter(list1[0].id);
    expect(list2).toHaveLength(0);
  });

  it('calls /studio/vid-ai for create_filter & edit_agent and executes operations on timeline with undoability', async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body || '{}')) as { mode?: string };
      if (body.mode === 'create_filter') {
        return new Response(
          JSON.stringify({
            ok: true,
            name: 'فيلم ليلي',
            summary: 'إضاءة داكنة',
            filter: { contrast: 1.4, vignette: 0.6, grain: 0.3 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          replyArabic: 'تم تسريع المقطع وإضافة عنوان والفلتـر.',
          operations: [
            { op: 'set_speed', clipId: 'm1', speed: 1.5 },
            { op: 'apply_filter', clipId: 'm1', filter: { grayscale: 1, contrast: 1.45 } },
            { op: 'add_text_overlay', text: 'مشهد افتتاحي', durationSec: 3 },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await createAiFilter('طابع ليلي داكن');
    expect(created.name).toBe('فيلم ليلي');
    expect(created.filter.contrast).toBe(1.4);

    let project = applyVidEditOperations(createInitialVidProject(), [
      {
        type: 'addMediaClip',
        clip: {
          id: 'm1',
          trackId: 'track_video_main',
          kind: 'video',
          name: 'clip.mp4',
          sourceUrl: 'blob:clip',
          sourceDurationSec: 9,
          startSec: 0,
          durationSec: 9,
          inSec: 0,
          outSec: 9,
          speed: 1,
          volume: 1,
          muted: false,
          transform: { ...DEFAULT_TRANSFORM },
          filter: { ...DEFAULT_FILTER_RECIPE },
          keyframes: [],
          transitionIn: { ...DEFAULT_TRANSITION },
          transitionOut: { ...DEFAULT_TRANSITION },
        },
      },
    ]);

    const summary = summarizeProjectForAgent(project, 'm1', 2.5);
    expect(summary.mediaClips).toHaveLength(1);
    expect(summary.selectedClipId).toBe('m1');

    const agentRes = await runAiEditAgent('سرّع المقطع وأضف نوار وعنوان', project, 'm1', 2.5);
    expect(agentRes.operations).toHaveLength(3);

    const appliedBatches: VidEditOperation[][] = [];
    const exec = await executeAiAgentOperations({
      agentOps: agentRes.operations,
      project,
      selectedClipId: 'm1',
      playheadSec: 2.5,
      onApplyOps: (ops) => {
        appliedBatches.push(ops);
        project = applyVidEditOperations(project, ops);
      },
      onAddAssets: () => {},
    });

    expect(exec.appliedCount).toBe(3);
    expect(appliedBatches).toHaveLength(1);
    expect(project.mediaClips[0].speed).toBe(1.5);
    expect(project.mediaClips[0].durationSec).toBe(6);
    expect(project.mediaClips[0].filter.grayscale).toBe(1);
    expect(project.overlayClips).toHaveLength(1);
    expect(project.overlayClips[0].text).toBe('مشهد افتتاحي');
  });

  it('orchestrates 1-click Story-to-Video pipeline across /studio/vid-ai, TTS, Whisper & image generation', async () => {
    let urlSeq = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:story_${++urlSeq}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
      const target = String(url);
      if (target.includes('/studio/vid-ai')) {
        return new Response(
          JSON.stringify({
            ok: true,
            title: 'رحلة القمر',
            voiceStylePrompt: 'Warm cinematic narration',
            globalFilter: { contrast: 1.25, vignette: 0.4 },
            captionStyle: { fontFamily: 'Cairo', karaokeMode: true },
            scenes: [
              {
                index: 1,
                narrationText: 'في سكون الليل بدأت الرحلة.',
                imagePrompt: 'Moody monochrome mountain peak under moonlight',
                useParallaxCutout: false,
                cameraMotion: [
                  { tNorm: 0, scale: 1 },
                  { tNorm: 1, scale: 1.15 },
                ],
                transitionIn: { type: 'fade', durationSec: 0.4 },
                overlayHeadline: 'الفصل الأول',
              },
              {
                index: 2,
                narrationText: 'وظهر النور خلف الغيوم.',
                imagePrompt: 'Dramatic light rays piercing dark storm clouds',
                useParallaxCutout: false,
                cameraMotion: [
                  { tNorm: 0, scale: 1.1 },
                  { tNorm: 1, scale: 1 },
                ],
                transitionIn: { type: 'zoom', durationSec: 0.4 },
                overlayHeadline: '',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (target.includes('/studio/tts')) {
        return new Response(new Uint8Array([82, 73, 70, 70, 36, 0, 0, 0]), {
          status: 200,
          headers: { 'Content-Type': 'audio/wav' },
        });
      }
      if (target.includes('/studio/whisper')) {
        return new Response(
          JSON.stringify({
            words: [
              { word: 'كلمة', start: 0.1, end: 0.5 },
              { word: 'أولى', start: 0.6, end: 1.2 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (target.includes('/studio/image')) {
        return new Response(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        });
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const project = createInitialVidProject();
    const res = await buildStoryVideoPipeline({
      idea: 'قصة قصيرة عن رحلة القمر',
      language: 'ar',
      sceneCount: 3,
      visualMood: 'noir',
      aspectRatio: '9:16',
      voice: 'Charon',
      enableParallaxCutouts: false,
      project,
    });

    expect(res.title).toBe('رحلة القمر');
    expect(res.scenesCount).toBe(2);
    expect(res.assets.length).toBeGreaterThanOrEqual(4);

    const assembled = applyVidEditOperations(project, res.operations);
    expect(assembled.name).toBe('رحلة القمر');
    expect(assembled.mediaClips).toHaveLength(2);
    expect(assembled.audioClips).toHaveLength(2);
    expect(assembled.overlayClips.some((c) => c.kind === 'caption')).toBe(true);
    expect(assembled.overlayClips.some((c) => c.text === 'الفصل الأول')).toBe(true);
  });
});
