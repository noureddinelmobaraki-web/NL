/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 1-Click AI Story-to-Video Pipeline (`storyDirectorPipeline.ts`).
 * Orchestrates:
 *   1) POST /studio/vid-ai (mode: "story_director")
 *   2) Per-scene TTS voiceover (POST /studio/tts) + exact word timings (POST /studio/whisper)
 *   3) Per-scene cinematic image generation (POST /studio/image) + optional 2.5D BG RE parallax split
 *   4) Full timeline assembly into VidEditOperation[] with zero server persistence.
 */

import { WORKER_STUDIO_BASE } from '../sub/audioChunker';
import type { SubLanguage, WhisperSegment, WhisperWord } from '../sub/types';
import { wordsAndSegmentsToCaptionClips } from './autoCaptionsClient';
import {
  generateTimelineBrollImage,
  generateTimelineVoiceover,
  splitImageBlobTo25dParallax,
} from './brollAndCutoutHelpers';
import { runAiStoryDirector } from './vidAiClient';
import {
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  createVidId,
  type CaptionStyleSpec,
  type MediaAssetItem,
  type OverlayCaptionClip,
  type VidAspectRatio,
  type VidEditOperation,
  type VidProjectState,
} from './vidEdit.types';

export interface StoryBuilderProgress {
  percent: number;
  stageLabel: string;
  stageStep?: 1 | 2 | 3;
  completedScenes?: number;
  totalScenes?: number;
}

export interface StoryBuildOptions {
  idea: string;
  language: 'ar' | 'en' | 'fr';
  sceneCount: number;
  visualMood: string;
  aspectRatio: VidAspectRatio;
  voice: string;
  enableParallaxCutouts: boolean;
  project: VidProjectState;
  onProgress?: (p: StoryBuilderProgress) => void;
  signal?: AbortSignal;
}

export interface StoryBuildResult {
  title: string;
  assets: MediaAssetItem[];
  operations: VidEditOperation[];
  totalDurationSec: number;
  scenesCount: number;
}

function buildFallbackTimedWords(
  text: string,
  offsetSec: number,
  durationSec: number,
): WhisperWord[] {
  const tokens = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (tokens.length === 0) return [];
  const step = durationSec / tokens.length;
  return tokens.map((word, idx) => ({
    word,
    start: Math.round((offsetSec + idx * step) * 1000) / 1000,
    end: Math.round((offsetSec + (idx + 1) * step) * 1000) / 1000,
    probability: 0.95,
  }));
}

async function transcribeSceneVoiceoverWords(
  wavBlob: Blob,
  narrationText: string,
  language: SubLanguage,
  offsetSec: number,
  durationSec: number,
  signal?: AbortSignal,
): Promise<{ words: WhisperWord[]; segments: WhisperSegment[] }> {
  try {
    const form = new FormData();
    form.append('file', wavBlob, 'scene_voiceover.wav');
    form.append('language', language);
    form.append('provider', 'auto');
    form.append('tier', 'accurate');

    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/whisper`, {
      method: 'POST',
      body: form,
      signal,
    });
    if (res.ok) {
      const payload = (await res.json()) as {
        words?: WhisperWord[];
        segments?: WhisperSegment[];
      };
      const words: WhisperWord[] = Array.isArray(payload.words)
        ? payload.words.map((w) => ({
            word: w.word,
            start: offsetSec + (Number(w.start) || 0),
            end: offsetSec + (Number(w.end) || 0),
            probability: Number.isFinite(w.probability) ? w.probability : 0.95,
          }))
        : [];
      const segments = Array.isArray(payload.segments)
        ? payload.segments.map((s) => ({
            text: s.text,
            start: offsetSec + (Number(s.start) || 0),
            end: offsetSec + (Number(s.end) || 0),
          }))
        : [];
      if (words.length > 0 || segments.length > 0) {
        return { words, segments };
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
  }

  return {
    words: buildFallbackTimedWords(narrationText, offsetSec, durationSec),
    segments: [],
  };
}

function applyStyleToCaptions(
  clips: OverlayCaptionClip[],
  style: CaptionStyleSpec,
): OverlayCaptionClip[] {
  return clips.map((c) => ({
    ...c,
    transform: { ...c.transform, y: style.positionY },
    style: { ...style },
  }));
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }

  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

export async function buildStoryVideoPipeline(
  options: StoryBuildOptions,
): Promise<StoryBuildResult> {
  const {
    idea,
    language,
    sceneCount,
    visualMood,
    aspectRatio,
    voice,
    enableParallaxCutouts,
    project,
    onProgress,
    signal,
  } = options;

  onProgress?.({
    percent: 8,
    stageLabel: 'كتابة السيناريو والمشاهد...',
    stageStep: 1,
    completedScenes: 0,
    totalScenes: sceneCount,
  });

  const director = await runAiStoryDirector(
    { idea, language, sceneCount, visualMood, aspectRatio },
    signal,
  );

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const videoTrack = project.tracks.find((t) => t.kind === 'video') ?? project.tracks[0];
  const overlayTrack = project.tracks.find((t) => t.kind === 'overlay') ?? project.tracks[0];
  const audioTrack = project.tracks.find((t) => t.kind === 'audio') ?? project.tracks[0];
  const captionTrack = project.tracks.find((t) => t.kind === 'caption') ?? project.tracks[0];

  const totalScenes = director.scenes.length;
  let completedScenes = 0;

  onProgress?.({
    percent: 18,
    stageLabel: `توليد الصور والصوت بالتوازي (مشهد 0 من ${totalScenes})`,
    stageStep: 2,
    completedScenes: 0,
    totalScenes,
  });

  // Stage 2: Run scene Image Generation + Voiceover TTS in parallel (concurrency = 2 across scenes)
  const preparedScenes = await runWithConcurrency(director.scenes, 2, async (scene) => {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const voPromise = scene.narrationText.trim()
      ? generateTimelineVoiceover({
          script: scene.narrationText,
          voice,
          stylePrompt: director.voiceStylePrompt,
          targetTrackId: audioTrack.id,
          startSec: 0,
          signal,
        }).catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
          return null;
        })
      : Promise.resolve(null);

    const brollPromise = generateTimelineBrollImage({
      prompt: scene.imagePrompt,
      aspectRatio,
      targetTrackId: videoTrack.id,
      startSec: 0,
      durationSec: 4.2,
      tier: 'fast_nextgen',
      enhancePrompt: false,
      fallbackHeadline: scene.overlayHeadline || director.title,
      allowCinematicFallback: true,
      signal,
    });

    const [vo, broll] = await Promise.all([voPromise, brollPromise]);

    completedScenes++;
    const pct = 18 + Math.round((completedScenes / Math.max(1, totalScenes)) * 66);
    onProgress?.({
      percent: pct,
      stageLabel: `توليد الصور والصوت بالتوازي (مشهد ${completedScenes} من ${totalScenes})`,
      stageStep: 2,
      completedScenes,
      totalScenes,
    });

    return { scene, vo, broll };
  });

  // Stage 3: Deterministic sequential timeline assembly + karaoke captions
  onProgress?.({
    percent: 88,
    stageLabel: 'ترتيب التايملاين وإضافة الكاريوكي...',
    stageStep: 3,
    completedScenes: totalScenes,
    totalScenes,
  });

  const collectedAssets: MediaAssetItem[] = [];
  const operations: VidEditOperation[] = [
    {
      type: 'setProjectSettings',
      patch: { name: director.title, aspectRatio },
    },
  ];
  const allCaptionClips: OverlayCaptionClip[] = [];

  let cursorSec = 0;

  for (let i = 0; i < preparedScenes.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const { scene, vo, broll } = preparedScenes[i];
    const startRounded = Math.round(cursorSec * 1000) / 1000;

    let sceneDuration = 4.2;
    if (vo) {
      vo.clip.startSec = startRounded;
      collectedAssets.push(vo.asset);
      operations.push({ type: 'addAudioClip', clip: vo.clip });
      sceneDuration = Math.max(2.5, Math.round((vo.clip.durationSec + 0.25) * 1000) / 1000);

      const { words, segments } = await transcribeSceneVoiceoverWords(
        vo.wavBlob,
        scene.narrationText,
        language,
        startRounded,
        vo.clip.durationSec,
        signal,
      );
      const rawCaps = wordsAndSegmentsToCaptionClips(words, segments, captionTrack.id);
      allCaptionClips.push(...applyStyleToCaptions(rawCaps, director.captionStyle));
    } else if (scene.narrationText.trim()) {
      const words = buildFallbackTimedWords(scene.narrationText, startRounded, sceneDuration);
      const rawCaps = wordsAndSegmentsToCaptionClips(words, [], captionTrack.id);
      allCaptionClips.push(...applyStyleToCaptions(rawCaps, director.captionStyle));
    }

    broll.asset.durationSec = sceneDuration;
    broll.clip.startSec = startRounded;
    broll.clip.durationSec = sceneDuration;
    broll.clip.sourceDurationSec = sceneDuration;
    broll.clip.outSec = sceneDuration;

    let addedParallax = false;
    if (enableParallaxCutouts && scene.useParallaxCutout && !broll.usedFallback) {
      try {
        const split = await splitImageBlobTo25dParallax({
          sourceBlob: broll.blob,
          baseName: `مشهد ${i + 1}`,
          videoTrackId: videoTrack.id,
          overlayTrackId: overlayTrack.id,
          startSec: startRounded,
          durationSec: sceneDuration,
          filter: director.globalFilter,
          transitionIn: scene.transitionIn,
        });
        URL.revokeObjectURL(broll.asset.sourceUrl);
        split.foregroundClip.keyframes = scene.cameraMotion;
        collectedAssets.push(split.backgroundAsset, split.foregroundAsset);
        operations.push({ type: 'addMediaClip', clip: split.backgroundClip });
        operations.push({ type: 'addMediaClip', clip: split.foregroundClip });
        addedParallax = true;
      } catch {
        addedParallax = false;
      }
    }

    if (!addedParallax) {
      broll.clip.filter = { ...director.globalFilter };
      broll.clip.keyframes = scene.cameraMotion;
      broll.clip.transitionIn = scene.transitionIn;
      collectedAssets.push(broll.asset);
      operations.push({ type: 'addMediaClip', clip: broll.clip });
    }

    if (scene.overlayHeadline) {
      operations.push({
        type: 'addOverlayClip',
        clip: {
          id: createVidId('oclip'),
          trackId: overlayTrack.id,
          kind: 'text',
          text: scene.overlayHeadline,
          startSec: startRounded,
          durationSec: Math.min(2.6, sceneDuration),
          transform: { ...DEFAULT_TRANSFORM, y: -0.28 },
          keyframes: [],
          transitionIn: { type: 'fade', durationSec: 0.3 },
          transitionOut: { ...DEFAULT_TRANSITION, type: 'fade', durationSec: 0.3 },
          style: {
            ...director.captionStyle,
            positionY: -0.28,
            fontSize: Math.max(36, Math.round(director.captionStyle.fontSize * 0.88)),
            backgroundOpacity: 0.35,
            karaokeMode: false,
          },
        },
      });
    }

    cursorSec = Math.round((cursorSec + sceneDuration) * 1000) / 1000;
  }

  if (allCaptionClips.length > 0) {
    operations.push({
      type: 'replaceCaptionClips',
      trackId: captionTrack.id,
      clips: allCaptionClips,
    });
  }

  onProgress?.({
    percent: 100,
    stageLabel: 'تم تجميع القصة على التايملاين بنجاح!',
    stageStep: 3,
    completedScenes: totalScenes,
    totalScenes,
  });

  return {
    title: director.title,
    assets: collectedAssets,
    operations,
    totalDurationSec: cursorSec,
    scenesCount: totalScenes,
  };
}
