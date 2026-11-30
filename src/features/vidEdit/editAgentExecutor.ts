/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Executes structured AiEditAgentOperation[] commands on the live Vid Edit project store,
 * including asynchronous side-effects (silence removal, auto-captions, voiceover, B-Roll).
 */

import {
  buildSilenceRemovalOperations,
  decodeMediaClipAudioAndAnalyzeSilence,
} from './audioSilenceRemover';
import { generateAutoCaptionsFromTimeline } from './autoCaptionsClient';
import {
  generateTimelineBrollImage,
  generateTimelineVoiceover,
  splitImageBlobTo25dParallax,
} from './brollAndCutoutHelpers';
import { applyVidEditOperations } from './vidProjectOps';
import type { AiEditAgentOperation } from './vidAiClient';
import {
  DEFAULT_CAPTION_STYLE,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  createVidId,
  type MediaAssetItem,
  type VidEditOperation,
  type VidProjectState,
} from './vidEdit.types';

function resolveTargetClipId(
  project: VidProjectState,
  preferredId: string | undefined,
  selectedClipId: string | null,
  category: 'media' | 'audio' | 'any',
): string | null {
  if (preferredId) {
    const exists =
      project.mediaClips.some((c) => c.id === preferredId) ||
      project.audioClips.some((c) => c.id === preferredId) ||
      project.overlayClips.some((c) => c.id === preferredId);
    if (exists) return preferredId;
  }
  if (selectedClipId) return selectedClipId;
  if (category === 'media') return project.mediaClips[0]?.id ?? null;
  if (category === 'audio') return project.mediaClips.find((c) => c.kind === 'video')?.id ?? project.audioClips[0]?.id ?? null;
  return project.mediaClips[0]?.id ?? project.audioClips[0]?.id ?? project.overlayClips[0]?.id ?? null;
}

export async function executeAiAgentOperations(options: {
  agentOps: AiEditAgentOperation[];
  project: VidProjectState;
  selectedClipId: string | null;
  playheadSec: number;
  onApplyOps: (ops: VidEditOperation[], recordHistory?: boolean) => void;
  onAddAssets: (assets: MediaAssetItem[]) => void;
  signal?: AbortSignal;
}): Promise<{ appliedCount: number; notes: string[] }> {
  const { agentOps, selectedClipId, playheadSec, onApplyOps, onAddAssets, signal } = options;
  let workingProject = options.project;
  const pendingStoreOps: VidEditOperation[] = [];
  const createdAssets: MediaAssetItem[] = [];
  const notes: string[] = [];

  const pushAndSimulate = (op: VidEditOperation) => {
    pendingStoreOps.push(op);
    workingProject = applyVidEditOperations(workingProject, [op]);
  };

  for (const item of agentOps) {
    if (signal?.aborted) break;

    switch (item.op) {
      case 'remove_silence': {
        const targetId = resolveTargetClipId(workingProject, item.clipId, selectedClipId, 'audio');
        const clip =
          workingProject.mediaClips.find((c) => c.id === targetId) ??
          workingProject.audioClips.find((c) => c.id === targetId);
        if (clip) {
          const analysis = await decodeMediaClipAudioAndAnalyzeSilence(clip, {
            thresholdDb: item.thresholdDb ?? -32,
            minSilenceDurationSec: item.minSilenceSec ?? 0.55,
          });
          if (analysis.removedDurationSec > 0.05) {
            const ops = buildSilenceRemovalOperations(clip.id, analysis);
            for (const o of ops) pushAndSimulate(o);
            notes.push(`تم قص ${analysis.silentSpans.length} فترة صمت`);
          }
        }
        break;
      }

      case 'trim_clip': {
        const targetId = resolveTargetClipId(workingProject, item.clipId, selectedClipId, 'any');
        if (targetId) {
          const patch: Record<string, number> = {};
          if (item.inSec !== undefined) patch.inSec = item.inSec;
          if (item.outSec !== undefined) patch.outSec = item.outSec;
          if (item.startSec !== undefined) patch.startSec = item.startSec;
          if (item.durationSec !== undefined) patch.durationSec = item.durationSec;
          pushAndSimulate({ type: 'updateClip', clipId: targetId, patch });
        }
        break;
      }

      case 'split_clip': {
        const targetId = resolveTargetClipId(workingProject, item.clipId, selectedClipId, 'any');
        if (targetId) {
          pushAndSimulate({
            type: 'splitClipAtTime',
            clipId: targetId,
            timelineSec: item.timelineSec ?? playheadSec,
          });
        }
        break;
      }

      case 'delete_clip': {
        const targetId = resolveTargetClipId(workingProject, item.clipId, selectedClipId, 'any');
        if (targetId) {
          pushAndSimulate({ type: 'deleteClip', clipId: targetId });
        }
        break;
      }

      case 'set_speed': {
        const targetId = resolveTargetClipId(workingProject, item.clipId, selectedClipId, 'any');
        const clip =
          workingProject.mediaClips.find((c) => c.id === targetId) ??
          workingProject.audioClips.find((c) => c.id === targetId);
        if (clip) {
          const nextDur = Math.max(
            0.15,
            Math.round(((clip.outSec - clip.inSec) / Math.max(0.25, item.speed)) * 1000) / 1000,
          );
          pushAndSimulate({
            type: 'updateClip',
            clipId: clip.id,
            patch: { speed: item.speed, durationSec: nextDur },
          });
        }
        break;
      }

      case 'apply_filter': {
        const targetId = resolveTargetClipId(workingProject, item.clipId, selectedClipId, 'media');
        if (targetId) {
          pushAndSimulate({ type: 'setClipFilter', clipId: targetId, filter: item.filter });
        }
        break;
      }

      case 'apply_animation': {
        const targetId = resolveTargetClipId(workingProject, item.clipId, selectedClipId, 'any');
        if (targetId) {
          pushAndSimulate({ type: 'setClipKeyframes', clipId: targetId, keyframes: item.keyframes });
        }
        break;
      }

      case 'apply_transition': {
        const targetId = resolveTargetClipId(workingProject, item.clipId, selectedClipId, 'any');
        if (targetId) {
          pushAndSimulate({
            type: 'setClipTransition',
            clipId: targetId,
            edge: item.edge,
            transition: item.transition,
          });
        }
        break;
      }

      case 'add_text_overlay': {
        const overlayTrack =
          workingProject.tracks.find((t) => t.kind === 'overlay') ?? workingProject.tracks[0];
        pushAndSimulate({
          type: 'addOverlayClip',
          clip: {
            id: createVidId('oclip'),
            trackId: overlayTrack.id,
            kind: item.kind ?? 'text',
            text: item.text,
            startSec: item.startSec ?? playheadSec,
            durationSec: item.durationSec ?? 3.5,
            transform: { ...DEFAULT_TRANSFORM },
            keyframes: [],
            transitionIn: { type: 'fade', durationSec: 0.3 },
            transitionOut: { ...DEFAULT_TRANSITION, type: 'fade', durationSec: 0.3 },
            style: item.style ? { ...item.style } : { ...DEFAULT_CAPTION_STYLE, positionY: 0 },
          },
        });
        break;
      }

      case 'trigger_auto_captions': {
        const capTrack =
          workingProject.tracks.find((t) => t.kind === 'caption') ?? workingProject.tracks[0];
        const caps = await generateAutoCaptionsFromTimeline({
          project: workingProject,
          targetTrackId: capTrack.id,
          language: item.language ?? 'auto',
          signal,
        });
        const styledCaps = item.style
          ? caps.map((c) => ({ ...c, style: { ...item.style! } }))
          : caps;
        pushAndSimulate({
          type: 'replaceCaptionClips',
          trackId: capTrack.id,
          clips: styledCaps,
        });
        notes.push(`تم توليد ${styledCaps.length} ترجمة متزامنة`);
        break;
      }

      case 'generate_voiceover': {
        if (!item.script.trim()) break;
        const audioTrack =
          workingProject.tracks.find((t) => t.kind === 'audio') ?? workingProject.tracks[0];
        const vo = await generateTimelineVoiceover({
          script: item.script,
          voice: item.voice || 'Charon',
          stylePrompt: item.stylePrompt,
          targetTrackId: audioTrack.id,
          startSec: item.startSec ?? playheadSec,
          signal,
        });
        createdAssets.push(vo.asset);
        pushAndSimulate({ type: 'addAudioClip', clip: vo.clip });
        break;
      }

      case 'generate_broll_image': {
        if (!item.prompt.trim()) break;
        const videoTrack =
          workingProject.tracks.find((t) => t.kind === 'video') ?? workingProject.tracks[0];
        const overlayTrack =
          workingProject.tracks.find((t) => t.kind === 'overlay') ?? workingProject.tracks[0];
        const startSec = item.startSec ?? playheadSec;
        const durationSec = item.durationSec ?? 4;

        const broll = await generateTimelineBrollImage({
          prompt: item.prompt,
          aspectRatio: workingProject.aspectRatio,
          targetTrackId: videoTrack.id,
          startSec,
          durationSec,
          signal,
        });

        if (item.useParallaxCutout) {
          try {
            const split = await splitImageBlobTo25dParallax({
              sourceBlob: broll.blob,
              baseName: broll.asset.name,
              videoTrackId: videoTrack.id,
              overlayTrackId: overlayTrack.id,
              startSec,
              durationSec,
            });
            URL.revokeObjectURL(broll.asset.sourceUrl);
            createdAssets.push(split.backgroundAsset, split.foregroundAsset);
            pushAndSimulate({ type: 'addMediaClip', clip: split.backgroundClip });
            pushAndSimulate({ type: 'addMediaClip', clip: split.foregroundClip });
            break;
          } catch {
            /* fallback to full image clip */
          }
        }
        createdAssets.push(broll.asset);
        pushAndSimulate({ type: 'addMediaClip', clip: broll.clip });
        break;
      }
    }
  }

  if (createdAssets.length > 0) {
    onAddAssets(createdAssets);
  }
  if (pendingStoreOps.length > 0) {
    onApplyOps(pendingStoreOps, true);
  }

  return { appliedCount: pendingStoreOps.length, notes };
}
