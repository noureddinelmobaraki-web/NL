/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 50-step Undo/Redo project store hook + imperative applyEditOperations API +
 * lightweight localStorage settings draft cache (never persists media blobs).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeProjectDuration } from './motionMath';
import {
  createInitialVidProject,
  type AnyClip,
  type VidEditOperation,
  type VidProjectState,
} from './vidEdit.types';
import { applyVidEditOperations } from './vidProjectOps';

const MAX_UNDO_STEPS = 50;
const DRAFT_META_KEY = 'nl_videdit_settings_draft_v1';

interface ProjectMetaDraft {
  name: string;
  aspectRatio: VidProjectState['aspectRatio'];
  fps: VidProjectState['fps'];
  backgroundColor: string;
}

function loadProjectMetaDraft(): Partial<ProjectMetaDraft> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ProjectMetaDraft>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function saveProjectMetaDraft(draft: ProjectMetaDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DRAFT_META_KEY, JSON.stringify(draft));
  } catch {
    /* ignore quota errors */
  }
}

export interface HistoryEnvelope {
  past: VidProjectState[];
  present: VidProjectState;
  future: VidProjectState[];
}

export function createHistoryEnvelope(initial: VidProjectState): HistoryEnvelope {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function pushHistoryState(
  env: HistoryEnvelope,
  nextPresent: VidProjectState,
): HistoryEnvelope {
  if (nextPresent === env.present) return env;
  const nextPast =
    env.past.length >= MAX_UNDO_STEPS
      ? [...env.past.slice(env.past.length - MAX_UNDO_STEPS + 1), env.present]
      : [...env.past, env.present];
  return {
    past: nextPast,
    present: nextPresent,
    future: [],
  };
}

export function undoHistory(env: HistoryEnvelope): HistoryEnvelope {
  if (env.past.length === 0) return env;
  const previous = env.past[env.past.length - 1];
  return {
    past: env.past.slice(0, -1),
    present: previous,
    future: [env.present, ...env.future].slice(0, MAX_UNDO_STEPS),
  };
}

export function redoHistory(env: HistoryEnvelope): HistoryEnvelope {
  if (env.future.length === 0) return env;
  const next = env.future[0];
  return {
    past: [...env.past, env.present].slice(-MAX_UNDO_STEPS),
    present: next,
    future: env.future.slice(1),
  };
}

export function useVidProjectStore() {
  const [history, setHistory] = useState<HistoryEnvelope>(() => {
    const base = createInitialVidProject();
    const meta = loadProjectMetaDraft();
    if (meta) {
      return createHistoryEnvelope({
        ...base,
        name: typeof meta.name === 'string' && meta.name.trim() ? meta.name : base.name,
        aspectRatio:
          meta.aspectRatio === '9:16' || meta.aspectRatio === '16:9' || meta.aspectRatio === '1:1'
            ? meta.aspectRatio
            : base.aspectRatio,
        fps: meta.fps === 60 || meta.fps === 30 ? meta.fps : base.fps,
        backgroundColor:
          typeof meta.backgroundColor === 'string' ? meta.backgroundColor : base.backgroundColor,
      });
    }
    return createHistoryEnvelope(base);
  });

  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string>('track_video_main');
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [timelineZoomPxPerSec, setTimelineZoomPxPerSec] = useState<number>(64);

  const project = history.present;
  const projectRef = useRef(project);
  projectRef.current = project;

  useEffect(() => {
    saveProjectMetaDraft({
      name: project.name,
      aspectRatio: project.aspectRatio,
      fps: project.fps,
      backgroundColor: project.backgroundColor,
    });
  }, [project.name, project.aspectRatio, project.fps, project.backgroundColor]);

  const applyEditOperations = useCallback(
    (ops: VidEditOperation[], recordHistory = true) => {
      if (ops.length === 0) return;
      setHistory((prev) => {
        const nextPresent = applyVidEditOperations(prev.present, ops);
        if (nextPresent === prev.present) return prev;
        if (!recordHistory) {
          return { ...prev, present: nextPresent };
        }
        return pushHistoryState(prev, nextPresent);
      });
    },
    [],
  );

  const undo = useCallback(() => {
    setHistory((prev) => undoHistory(prev));
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => redoHistory(prev));
  }, []);

  const durationSec = useMemo(() => computeProjectDuration(project), [project]);

  const selectedClip: AnyClip | null = useMemo(() => {
    if (!selectedClipId) return null;
    return (
      project.mediaClips.find((c) => c.id === selectedClipId) ??
      project.overlayClips.find((c) => c.id === selectedClipId) ??
      project.audioClips.find((c) => c.id === selectedClipId) ??
      null
    );
  }, [project, selectedClipId]);

  const resetProject = useCallback(() => {
    setIsPlaying(false);
    setPlayheadSec(0);
    setSelectedClipId(null);
    setHistory(createHistoryEnvelope(createInitialVidProject()));
  }, []);

  return {
    project,
    projectRef,
    durationSec,
    selectedClipId,
    setSelectedClipId,
    selectedClip,
    selectedTrackId,
    setSelectedTrackId,
    playheadSec,
    setPlayheadSec,
    isPlaying,
    setIsPlaying,
    snapEnabled,
    setSnapEnabled,
    timelineZoomPxPerSec,
    setTimelineZoomPxPerSec,
    applyEditOperations,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoCount: history.past.length,
    redoCount: history.future.length,
    resetProject,
  };
}
