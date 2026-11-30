import { describe, expect, it } from 'vitest';
import { ROOTS, getUrlForOpenHandler } from '../../../components/launcher/graph.config';
import { LAUNCHER } from '../../../components/launcher/launcher.config';
import { PAGE_META, buildNotchDestinations } from '../../../components/notch/notch.constants';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import {
  analyzeSilenceSpans,
  buildSilenceRemovalOperations,
} from '../audioSilenceRemover';
import { wordsAndSegmentsToCaptionClips } from '../autoCaptionsClient';
import {
  detectExportHardwareProfile,
  selectSupportedVideoMimeType,
} from '../browserVideoExporter';
import { buildCanvasCssFilter } from '../compositorEngine';
import {
  computeParallaxOffset,
  computeProjectDuration,
  computeTransitionEffect,
  evaluateEasing,
  interpolateKeyframes,
  interpolateTrackPoint,
} from '../motionMath';
import {
  extractGrayscaleLuminance,
  findBestNccMatch,
  smoothTrackSamples,
} from '../objectTracker2d';
import {
  createHistoryEnvelope,
  pushHistoryState,
  redoHistory,
  undoHistory,
} from '../useVidProjectStore';
import {
  DEFAULT_FILTER_RECIPE,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  createInitialVidProject,
} from '../vidEdit.types';
import { applyVidEditOperations } from '../vidProjectOps';

describe('NL Vid Edit Studio (Part 1)', () => {
  it('routes /NL/vid-edit and legacy query params cleanly', () => {
    const canonical = buildNlUrl({ page: 'vidEdit' });
    expect(canonical).toMatch(/\/vid-edit$/);

    expect(parseNlLocation({ pathname: canonical, search: '', hash: '' }).page).toBe('vidEdit');
    expect(parseNlLocation({ pathname: '/', search: '?view=vid-edit', hash: '' }).page).toBe('vidEdit');
    expect(parseNlLocation({ pathname: '/', search: '?view=videdit', hash: '' }).page).toBe('vidEdit');
    expect(parseNlLocation({ pathname: '/', search: '?view=video-editor', hash: '' }).page).toBe('vidEdit');
    expect(parseNlLocation({ pathname: '/', search: '?vid-edit=1', hash: '' }).page).toBe('vidEdit');
  });

  it('registers Vid Edit in Launcher Tools and Dynamic Island', () => {
    expect(getUrlForOpenHandler('openVidEdit')).toMatch(/\/vid-edit$/);

    const entGraph = ROOTS.find((r) => r.id === 'ent');
    const toolsGraph = entGraph?.children?.find((b) => b.id === 'tools');
    expect(toolsGraph?.children?.map((c) => c.id)).toContain('vid-edit');

    const entConfig = LAUNCHER.find((c) => c.id === 'ent');
    const toolsConfig =
      entConfig && entConfig.kind === 'two-level'
        ? entConfig.branches.find((b) => b.id === 'tools')
        : undefined;
    expect(toolsConfig?.items.map((i) => i.id)).toContain('vid-edit');

    expect(PAGE_META.vidEdit.accent).toBe('#ffffff');
    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'vidEdit',
      goHome: noop,
      goto: () => noop,
      isGamesOpen: false,
      openGames: noop,
      closeGames: noop,
      isMoviesOpen: false,
      openMovies: noop,
      closeMovies: noop,
      isTvOpen: false,
      openTv: noop,
      closeTv: noop,
      isRetroOpen: false,
      openRetro: noop,
      closeRetro: noop,
      isXpOpen: false,
      openXp: noop,
      closeXp: noop,
      isMusicOpen: false,
      openMusic: noop,
      closeMusic: noop,
      isAccountsOpen: false,
      openAccounts: noop,
      closeAccounts: noop,
      isLiquidGlassOpen: false,
      liquidGlassMode: 'orbs',
      openLiquidGlass: noop,
      closeLiquidGlass: noop,
      isVidEditOpen: true,
      openVidEdit: noop,
      closeVidEdit: noop,
    });
    const vidDest = dests.find((d) => d.id === 'vid-edit');
    expect(vidDest?.href).toMatch(/\/vid-edit$/);
    expect(vidDest?.isActive).toBe(true);
  });

  it('executes imperative VidEditOperations cleanly and maintains 50-step undo/redo', () => {
    let env = createHistoryEnvelope(createInitialVidProject());
    const p1 = applyVidEditOperations(env.present, [
      {
        type: 'addMediaClip',
        clip: {
          id: 'clip_1',
          trackId: 'track_video_main',
          kind: 'video',
          name: 'intro.mp4',
          sourceUrl: 'blob:demo',
          sourceDurationSec: 10,
          startSec: 0,
          durationSec: 10,
          inSec: 0,
          outSec: 10,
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
      { type: 'splitClipAtTime', clipId: 'clip_1', timelineSec: 4, newId: 'clip_2' },
    ]);
    expect(p1.mediaClips).toHaveLength(2);
    expect(p1.mediaClips[0].durationSec).toBe(4);
    expect(p1.mediaClips[1].startSec).toBe(4);
    expect(p1.mediaClips[1].durationSec).toBe(6);

    env = pushHistoryState(env, p1);
    const p2 = applyVidEditOperations(env.present, [
      { type: 'duplicateClip', clipId: 'clip_2', newId: 'clip_3' },
      { type: 'setClipFilter', clipId: 'clip_1', filter: { grayscale: 1, contrast: 1.4 } },
    ]);
    expect(p2.mediaClips).toHaveLength(3);
    expect(p2.mediaClips[0].filter.grayscale).toBe(1);
    expect(computeProjectDuration(p2)).toBe(16);

    env = pushHistoryState(env, p2);
    const undone = undoHistory(env);
    expect(undone.present.mediaClips).toHaveLength(2);
    const redone = redoHistory(undone);
    expect(redone.present.mediaClips).toHaveLength(3);

    // Cap at 50 undo steps
    let capped = createHistoryEnvelope(createInitialVidProject());
    for (let i = 0; i < 65; i++) {
      const next = applyVidEditOperations(capped.present, [
        { type: 'setProjectSettings', patch: { name: `Step ${i}` } },
      ]);
      capped = pushHistoryState(capped, next);
    }
    expect(capped.past.length).toBe(50);
  });

  it('interpolates keyframes, easings, 2D object tracks, transitions, and 2.5D parallax deterministically', () => {
    expect(evaluateEasing(0, 'spring')).toBe(0);
    expect(evaluateEasing(1, 'spring')).toBe(1);
    expect(evaluateEasing(1, 'bounce')).toBeCloseTo(1, 5);
    expect(evaluateEasing(0.5, 'easeInOut')).toBeCloseTo(0.5, 5);

    const kf = interpolateKeyframes(
      [
        { tSec: 0, x: 0, scale: 1, opacity: 0, easing: 'linear' },
        { tSec: 2, x: 0.4, scale: 1.5, opacity: 1, easing: 'linear' },
      ],
      1,
      DEFAULT_TRANSFORM,
    );
    expect(kf.x).toBeCloseTo(0.2, 4);
    expect(kf.scale).toBeCloseTo(1.25, 4);
    expect(kf.opacity).toBeCloseTo(0.5, 4);

    const pt = interpolateTrackPoint(
      {
        id: 't1',
        label: 'Ball',
        clipId: 'c1',
        boxWidth: 0.2,
        boxHeight: 0.2,
        samples: [
          { tSec: 0, x: 0.2, y: 0.4, scale: 1, confidence: 0.9 },
          { tSec: 2, x: 0.6, y: 0.8, scale: 1.2, confidence: 0.95 },
        ],
      },
      1,
    );
    expect(pt?.x).toBeCloseTo(0.4, 4);
    expect(pt?.y).toBeCloseTo(0.6, 4);

    const tr = computeTransitionEffect(
      { type: 'glitch_rgb', durationSec: 0.5 },
      { type: 'none', durationSec: 0 },
      0.1,
      4,
    );
    expect(tr.rgbSplitBoost).toBeGreaterThan(0.3);

    const px = computeParallaxOffset(2, 4, 0.8);
    expect(px.scaleBoost).toBeGreaterThan(1);
  });

  it('detects silent spans accurately on mono PCM samples and produces ripple removal ops', () => {
    const sampleRate = 16000;
    const totalSec = 5;
    const samples = new Float32Array(sampleRate * totalSec);

    // 0..1.5s speech tone, 1.5..3.0s silence, 3.0..5.0s speech tone
    for (let i = 0; i < sampleRate * 1.5; i++) {
      samples[i] = Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 0.35;
    }
    for (let i = sampleRate * 3.0; i < sampleRate * 5.0; i++) {
      samples[i] = Math.sin((2 * Math.PI * 220 * i) / sampleRate) * 0.35;
    }

    const analysis = analyzeSilenceSpans(samples, sampleRate, {
      thresholdDb: -32,
      minSilenceDurationSec: 0.5,
    });

    expect(analysis.silentSpans).toHaveLength(1);
    expect(analysis.silentSpans[0].startSec).toBeGreaterThan(1.4);
    expect(analysis.silentSpans[0].endSec).toBeLessThan(3.1);
    expect(analysis.keepSegments).toHaveLength(2);
    expect(analysis.removedDurationSec).toBeGreaterThan(1.1);

    const ops = buildSilenceRemovalOperations('clip_voice', analysis);
    expect(ops).toHaveLength(1);
    expect(ops[0].type).toBe('rippleRemoveTimeSpans');
  });

  it('tracks translating bright target across synthetic frames using NCC + EMA smoothing', () => {
    const w = 64;
    const h = 64;

    const makeFrame = (boxX: number, boxY: number, textured: boolean) => {
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const lx = x - boxX;
          const ly = y - boxY;
          const inside = lx >= 0 && lx < 12 && ly >= 0 && ly < 12;
          const val = inside
            ? textured
              ? 180 + ((lx * 7 + ly * 11) % 60)
              : 235
            : 20 + ((x + y) % 10);
          rgba[i] = val;
          rgba[i + 1] = val;
          rgba[i + 2] = val;
          rgba[i + 3] = 255;
        }
      }
      return extractGrayscaleLuminance(rgba, w, h);
    };

    const frame0 = makeFrame(16, 20, true);
    const frame1 = makeFrame(26, 28, true);

    const match = findBestNccMatch(
      frame0,
      frame1,
      w,
      h,
      { x: 16, y: 20, w: 12, h: 12 },
      18,
    );

    expect(match.x).toBe(26);
    expect(match.y).toBe(28);
    expect(match.confidence).toBeGreaterThan(0.95);

    const solid0 = makeFrame(12, 14, false);
    const solid1 = makeFrame(20, 22, false);
    const solidMatch = findBestNccMatch(solid0, solid1, w, h, { x: 12, y: 14, w: 12, h: 12 }, 16);
    expect(solidMatch.x).toBe(20);
    expect(solidMatch.y).toBe(22);

    const smoothed = smoothTrackSamples(
      [
        { tSec: 0, x: 0.2, y: 0.2, scale: 1, confidence: 1 },
        { tSec: 0.1, x: 0.4, y: 0.4, scale: 1, confidence: 0.9 },
      ],
      0.5,
    );
    expect(smoothed[1].x).toBeCloseTo(0.3, 4);
  });

  it('converts timed whisper words into grouped karaoke caption clips and selects valid export MIME', () => {
    const captions = wordsAndSegmentsToCaptionClips(
      [
        { word: 'مرحباً', start: 0.1, end: 0.4, probability: 0.9 },
        { word: 'بكم', start: 0.45, end: 0.8, probability: 0.9 },
        { word: 'في', start: 0.85, end: 1.0, probability: 0.9 },
        { word: 'الاستوديو', start: 1.05, end: 1.6, probability: 0.9 },
        { word: 'الاحترافي', start: 2.5, end: 3.1, probability: 0.9 },
      ],
      undefined,
      'track_caption',
    );
    expect(captions).toHaveLength(2);
    expect(captions[0].words).toHaveLength(4);
    expect(captions[1].text).toBe('الاحترافي');

    const mp4Choice = selectSupportedVideoMimeType((m) => m.startsWith('video/mp4'));
    expect(mp4Choice.extension).toBe('mp4');

    const webmChoice = selectSupportedVideoMimeType((m) => m === 'video/webm;codecs=vp9,opus');
    expect(webmChoice.extension).toBe('webm');
    expect(webmChoice.mimeType).toBe('video/webm;codecs=vp9,opus');

    const profile = detectExportHardwareProfile();
    expect(profile.cpuCores).toBeGreaterThan(0);

    const css = buildCanvasCssFilter({ ...DEFAULT_FILTER_RECIPE, grayscale: 1, blur: 4 });
    expect(css).toContain('grayscale(1.000)');
    expect(css).toContain('blur(4.00px)');
  });
});
