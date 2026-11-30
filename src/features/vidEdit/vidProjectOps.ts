/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure immutable reducer executing declarative VidEditOperation batches.
 * Used directly by UI actions, undo/redo history, silence removal, and future AI agents.
 */

import {
  createVidId,
  type AudioTrackClip,
  type MediaClip,
  type OverlayCaptionClip,
  type VidEditOperation,
  type VidProjectState,
} from './vidEdit.types';

function roundTime(t: number): number {
  return Math.max(0, Math.round(t * 1000) / 1000);
}

function splitMediaClip(
  clip: MediaClip,
  timelineSec: number,
  newId?: string,
): [MediaClip, MediaClip] | null {
  const localDur = timelineSec - clip.startSec;
  if (localDur <= 0.08 || clip.durationSec - localDur <= 0.08) return null;
  const speed = Math.max(0.25, clip.speed || 1);
  const splitSourceSec = roundTime(clip.inSec + localDur * speed);

  const left: MediaClip = {
    ...clip,
    durationSec: roundTime(localDur),
    outSec: splitSourceSec,
    keyframes: clip.keyframes.filter((k) => k.tSec <= localDur),
    transitionOut: { type: 'none', durationSec: 0.3 },
  };
  const right: MediaClip = {
    ...clip,
    id: newId || createVidId('mclip'),
    startSec: roundTime(timelineSec),
    durationSec: roundTime(clip.durationSec - localDur),
    inSec: splitSourceSec,
    keyframes: clip.keyframes
      .filter((k) => k.tSec >= localDur)
      .map((k) => ({ ...k, tSec: roundTime(k.tSec - localDur) })),
    transitionIn: { type: 'none', durationSec: 0.3 },
  };
  return [left, right];
}

function splitAudioClip(
  clip: AudioTrackClip,
  timelineSec: number,
  newId?: string,
): [AudioTrackClip, AudioTrackClip] | null {
  const localDur = timelineSec - clip.startSec;
  if (localDur <= 0.08 || clip.durationSec - localDur <= 0.08) return null;
  const speed = Math.max(0.25, clip.speed || 1);
  const splitSourceSec = roundTime(clip.inSec + localDur * speed);

  const left: AudioTrackClip = {
    ...clip,
    durationSec: roundTime(localDur),
    outSec: splitSourceSec,
    fadeOutSec: 0,
  };
  const right: AudioTrackClip = {
    ...clip,
    id: newId || createVidId('aclip'),
    startSec: roundTime(timelineSec),
    durationSec: roundTime(clip.durationSec - localDur),
    inSec: splitSourceSec,
    fadeInSec: 0,
  };
  return [left, right];
}

function splitOverlayClip(
  clip: OverlayCaptionClip,
  timelineSec: number,
  newId?: string,
): [OverlayCaptionClip, OverlayCaptionClip] | null {
  const localDur = timelineSec - clip.startSec;
  if (localDur <= 0.08 || clip.durationSec - localDur <= 0.08) return null;

  const left: OverlayCaptionClip = {
    ...clip,
    durationSec: roundTime(localDur),
    words: clip.words?.filter((w) => w.startSec < timelineSec),
  };
  const right: OverlayCaptionClip = {
    ...clip,
    id: newId || createVidId('oclip'),
    startSec: roundTime(timelineSec),
    durationSec: roundTime(clip.durationSec - localDur),
    words: clip.words?.filter((w) => w.endSec > timelineSec),
  };
  return [left, right];
}

function applyRippleKeepSegments(
  state: VidProjectState,
  clipId: string,
  keepSegments: Array<{ inSec: number; outSec: number }>,
  rippleFollowingClips = true,
): VidProjectState {
  if (keepSegments.length === 0) return state;

  const targetMedia = state.mediaClips.find((c) => c.id === clipId);
  const targetAudio = state.audioClips.find((c) => c.id === clipId);
  if (!targetMedia && !targetAudio) return state;

  const original = targetMedia ?? targetAudio!;
  const speed = Math.max(0.25, original.speed || 1);
  const origStart = original.startSec;
  const origEnd = origStart + original.durationSec;

  // Map kept source segments strictly inside original's [inSec, outSec]
  const validSegs = keepSegments
    .map((s) => ({
      inSec: Math.max(original.inSec, s.inSec),
      outSec: Math.min(original.outSec, s.outSec),
    }))
    .filter((s) => s.outSec - s.inSec >= 0.08)
    .sort((a, b) => a.inSec - b.inSec);

  if (validSegs.length === 0) return state;

  let cursor = origStart;
  if (targetMedia) {
    const newSegments: MediaClip[] = validSegs.map((seg, idx) => {
      const dur = roundTime((seg.outSec - seg.inSec) / speed);
      const piece: MediaClip = {
        ...targetMedia,
        id: idx === 0 ? targetMedia.id : createVidId('mclip'),
        startSec: roundTime(cursor),
        durationSec: dur,
        inSec: roundTime(seg.inSec),
        outSec: roundTime(seg.outSec),
      };
      cursor += dur;
      return piece;
    });
    const newEnd = roundTime(cursor);
    const deltaRemoved = origEnd - newEnd;

    return {
      ...state,
      mediaClips: state.mediaClips.flatMap((c) => {
        if (c.id === clipId) return newSegments;
        if (rippleFollowingClips && c.trackId === targetMedia.trackId && c.startSec >= origEnd - 0.01) {
          return [{ ...c, startSec: roundTime(Math.max(0, c.startSec - deltaRemoved)) }];
        }
        return [c];
      }),
    };
  }

  if (targetAudio) {
    const newSegments: AudioTrackClip[] = validSegs.map((seg, idx) => {
      const dur = roundTime((seg.outSec - seg.inSec) / speed);
      const piece: AudioTrackClip = {
        ...targetAudio,
        id: idx === 0 ? targetAudio.id : createVidId('aclip'),
        startSec: roundTime(cursor),
        durationSec: dur,
        inSec: roundTime(seg.inSec),
        outSec: roundTime(seg.outSec),
      };
      cursor += dur;
      return piece;
    });
    const newEnd = roundTime(cursor);
    const deltaRemoved = origEnd - newEnd;

    return {
      ...state,
      audioClips: state.audioClips.flatMap((c) => {
        if (c.id === clipId) return newSegments;
        if (rippleFollowingClips && c.trackId === targetAudio.trackId && c.startSec >= origEnd - 0.01) {
          return [{ ...c, startSec: roundTime(Math.max(0, c.startSec - deltaRemoved)) }];
        }
        return [c];
      }),
    };
  }

  return state;
}

function applySingleOperation(state: VidProjectState, op: VidEditOperation): VidProjectState {
  switch (op.type) {
    case 'loadProject':
      return op.project;

    case 'setProjectSettings':
      return { ...state, ...op.patch };

    case 'addTrack':
      if (state.tracks.some((t) => t.id === op.track.id)) return state;
      return {
        ...state,
        tracks: [...state.tracks, op.track].sort((a, b) => b.zOrder - a.zOrder),
      };

    case 'updateTrack':
      return {
        ...state,
        tracks: state.tracks.map((t) => (t.id === op.trackId ? { ...t, ...op.patch } : t)),
      };

    case 'removeTrack':
      return {
        ...state,
        tracks: state.tracks.filter((t) => t.id !== op.trackId),
        mediaClips: state.mediaClips.filter((c) => c.trackId !== op.trackId),
        audioClips: state.audioClips.filter((c) => c.trackId !== op.trackId),
        overlayClips: state.overlayClips.filter((c) => c.trackId !== op.trackId),
      };

    case 'addMediaClip':
      return { ...state, mediaClips: [...state.mediaClips, op.clip] };

    case 'addAudioClip':
      return { ...state, audioClips: [...state.audioClips, op.clip] };

    case 'addOverlayClip':
      return { ...state, overlayClips: [...state.overlayClips, op.clip] };

    case 'updateClip':
      return {
        ...state,
        mediaClips: state.mediaClips.map((c) =>
          c.id === op.clipId ? ({ ...c, ...op.patch } as MediaClip) : c,
        ),
        audioClips: state.audioClips.map((c) =>
          c.id === op.clipId ? ({ ...c, ...op.patch } as AudioTrackClip) : c,
        ),
        overlayClips: state.overlayClips.map((c) =>
          c.id === op.clipId ? ({ ...c, ...op.patch } as OverlayCaptionClip) : c,
        ),
      };

    case 'splitClipAtTime': {
      let changed = false;
      const mediaClips = state.mediaClips.flatMap((c) => {
        if (c.id !== op.clipId) return [c];
        const split = splitMediaClip(c, op.timelineSec, op.newId);
        if (!split) return [c];
        changed = true;
        return split;
      });
      if (changed) return { ...state, mediaClips };

      const audioClips = state.audioClips.flatMap((c) => {
        if (c.id !== op.clipId) return [c];
        const split = splitAudioClip(c, op.timelineSec, op.newId);
        if (!split) return [c];
        changed = true;
        return split;
      });
      if (changed) return { ...state, audioClips };

      const overlayClips = state.overlayClips.flatMap((c) => {
        if (c.id !== op.clipId) return [c];
        const split = splitOverlayClip(c, op.timelineSec, op.newId);
        if (!split) return [c];
        changed = true;
        return split;
      });
      return changed ? { ...state, overlayClips } : state;
    }

    case 'duplicateClip': {
      const m = state.mediaClips.find((c) => c.id === op.clipId);
      if (m) {
        return {
          ...state,
          mediaClips: [
            ...state.mediaClips,
            { ...m, id: op.newId || createVidId('mclip'), startSec: roundTime(m.startSec + m.durationSec) },
          ],
        };
      }
      const a = state.audioClips.find((c) => c.id === op.clipId);
      if (a) {
        return {
          ...state,
          audioClips: [
            ...state.audioClips,
            { ...a, id: op.newId || createVidId('aclip'), startSec: roundTime(a.startSec + a.durationSec) },
          ],
        };
      }
      const o = state.overlayClips.find((c) => c.id === op.clipId);
      if (o) {
        return {
          ...state,
          overlayClips: [
            ...state.overlayClips,
            { ...o, id: op.newId || createVidId('oclip'), startSec: roundTime(o.startSec + o.durationSec) },
          ],
        };
      }
      return state;
    }

    case 'deleteClip':
      return {
        ...state,
        mediaClips: state.mediaClips.filter((c) => c.id !== op.clipId),
        audioClips: state.audioClips.filter((c) => c.id !== op.clipId),
        overlayClips: state.overlayClips.filter((c) => c.id !== op.clipId),
        objectTracks: state.objectTracks.filter((t) => t.clipId !== op.clipId),
      };

    case 'rippleRemoveTimeSpans':
      return applyRippleKeepSegments(state, op.clipId, op.keepSegments, op.rippleFollowingClips);

    case 'setClipFilter':
      return {
        ...state,
        mediaClips: state.mediaClips.map((c) =>
          c.id === op.clipId ? { ...c, filter: { ...c.filter, ...op.filter } } : c,
        ),
      };

    case 'setClipKeyframes':
      return {
        ...state,
        mediaClips: state.mediaClips.map((c) =>
          c.id === op.clipId ? { ...c, keyframes: op.keyframes } : c,
        ),
        overlayClips: state.overlayClips.map((c) =>
          c.id === op.clipId ? { ...c, keyframes: op.keyframes } : c,
        ),
      };

    case 'setClipTransition':
      return {
        ...state,
        mediaClips: state.mediaClips.map((c) =>
          c.id === op.clipId
            ? op.edge === 'in'
              ? { ...c, transitionIn: op.transition }
              : { ...c, transitionOut: op.transition }
            : c,
        ),
        overlayClips: state.overlayClips.map((c) =>
          c.id === op.clipId
            ? op.edge === 'in'
              ? { ...c, transitionIn: op.transition }
              : { ...c, transitionOut: op.transition }
            : c,
        ),
      };

    case 'addObjectTrack':
      return {
        ...state,
        objectTracks: [
          ...state.objectTracks.filter((t) => t.id !== op.track.id),
          op.track,
        ],
      };

    case 'deleteObjectTrack':
      return {
        ...state,
        autoReframeTrackId:
          state.autoReframeTrackId === op.trackPathId ? null : state.autoReframeTrackId,
        objectTracks: state.objectTracks.filter((t) => t.id !== op.trackPathId),
        mediaClips: state.mediaClips.map((c) =>
          c.pinnedTrackId === op.trackPathId ? { ...c, pinnedTrackId: null } : c,
        ),
        overlayClips: state.overlayClips.map((c) =>
          c.pinnedTrackId === op.trackPathId ? { ...c, pinnedTrackId: null } : c,
        ),
      };

    case 'pinClipToObjectTrack':
      return {
        ...state,
        mediaClips: state.mediaClips.map((c) =>
          c.id === op.clipId ? { ...c, pinnedTrackId: op.trackPathId } : c,
        ),
        overlayClips: state.overlayClips.map((c) =>
          c.id === op.clipId ? { ...c, pinnedTrackId: op.trackPathId } : c,
        ),
      };

    case 'replaceCaptionClips':
      return {
        ...state,
        overlayClips: [
          ...state.overlayClips.filter((c) => !(c.trackId === op.trackId && c.kind === 'caption')),
          ...op.clips,
        ],
      };

    default:
      return state;
  }
}

export function applyVidEditOperations(
  state: VidProjectState,
  operations: VidEditOperation[],
): VidProjectState {
  let next = state;
  for (const op of operations) {
    next = applySingleOperation(next, op);
  }
  return next;
}
