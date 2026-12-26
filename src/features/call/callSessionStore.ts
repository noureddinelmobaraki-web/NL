/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Root-owned Zustand store & singleton controller for persistent real-time voice/video calls.
 * Survives overlay navigation, manages floating minimization, video track cleanup, and quota auto-end notices.
 */

import { create } from 'zustand';
import {
  type AudioMeterSnapshot,
  type CallOrbMediaPayload,
  type CallPhase,
  type CallSettings,
  type GroundingLink,
  type VideoSourceMode,
} from './callTypes';
import { loadSavedCallSettings, saveCallSettings } from './callSettingsStorage';
import type { GeminiLiveCallClient, LiveConnectionDiagnostic } from './geminiLiveClient';

interface CallRuntimeBundle {
  GeminiLiveCallClient: typeof import('./geminiLiveClient').GeminiLiveCallClient;
  appendCallArchiveTurn: typeof import('./callArchiveRecorder').appendCallArchiveTurn;
  attachCallAudioStreamsForArchive: typeof import('./callArchiveRecorder').attachCallAudioStreamsForArchive;
  beginCallArchiveSession: typeof import('./callArchiveRecorder').beginCallArchiveSession;
  finalizeCallArchiveSession: typeof import('./callArchiveRecorder').finalizeCallArchiveSession;
  resetCallSfxSession: typeof import('./sfxPlayer').resetCallSfxSession;
  stopActiveSfx: typeof import('./sfxPlayer').stopActiveSfx;
  restoreAllDuckedSiteMedia: typeof import('./callAudioIsolation').restoreAllDuckedSiteMedia;
  extractEnduringCallMemories: typeof import('./callMemoryClient').extractEnduringCallMemories;
  formatMemoryForSystemPrompt: typeof import('./callMemoryClient').formatMemoryForSystemPrompt;
  loadElohimMemoryFast: typeof import('./callMemoryClient').loadElohimMemoryFast;
  readCachedElohimMemory: typeof import('./callMemoryClient').readCachedElohimMemory;
}

let cachedCallRuntime: CallRuntimeBundle | null = null;
let callRuntimePromise: Promise<CallRuntimeBundle> | null = null;

async function loadCallRuntime(): Promise<CallRuntimeBundle> {
  if (cachedCallRuntime) return cachedCallRuntime;
  if (!callRuntimePromise) {
    callRuntimePromise = Promise.all([
      import('./geminiLiveClient'),
      import('./callArchiveRecorder'),
      import('./sfxPlayer'),
      import('./callAudioIsolation'),
      import('./callMemoryClient'),
    ])
      .then(([liveMod, archiveMod, sfxMod, isolationMod, memoryMod]) => {
        const bundle: CallRuntimeBundle = {
          GeminiLiveCallClient: liveMod.GeminiLiveCallClient,
          appendCallArchiveTurn: archiveMod.appendCallArchiveTurn,
          attachCallAudioStreamsForArchive: archiveMod.attachCallAudioStreamsForArchive,
          beginCallArchiveSession: archiveMod.beginCallArchiveSession,
          finalizeCallArchiveSession: archiveMod.finalizeCallArchiveSession,
          resetCallSfxSession: sfxMod.resetCallSfxSession,
          stopActiveSfx: sfxMod.stopActiveSfx,
          restoreAllDuckedSiteMedia: isolationMod.restoreAllDuckedSiteMedia,
          extractEnduringCallMemories: memoryMod.extractEnduringCallMemories,
          formatMemoryForSystemPrompt: memoryMod.formatMemoryForSystemPrompt,
          loadElohimMemoryFast: memoryMod.loadElohimMemoryFast,
          readCachedElohimMemory: memoryMod.readCachedElohimMemory,
        };
        cachedCallRuntime = bundle;
        return bundle;
      })
      .catch((err) => {
        callRuntimePromise = null;
        throw err;
      });
  }
  return callRuntimePromise;
}

export type CallViewMode = 'full' | 'floating';
export type CallEndReason = 'user' | 'silence' | 'media_playback';

export interface AutoEndNotice {
  reason: 'silence' | 'media_playback';
  message: string;
  at: number;
}

export interface StartCallOptions {
  startFloating?: boolean;
}

export interface CallActionHudStep {
  id: string;
  label: string;
  status: 'running' | 'done' | 'error';
  page?: string;
  updatedAt: number;
}

export interface CallSessionState {
  phase: CallPhase;
  viewMode: CallViewMode;
  muted: boolean;
  videoMode: VideoSourceMode;
  facingMode: 'user' | 'environment';
  settings: CallSettings;
  isAdminUser: boolean;
  errorText: string | null;
  diagnostic: LiveConnectionDiagnostic | null;
  userTranscript: string;
  assistantTranscript: string;
  groundingLinks: GroundingLink[];
  lastActivityAt: number;
  silenceWarningSecondsLeft: number | null;
  autoEndNotice: AutoEndNotice | null;
  activeMedia: CallOrbMediaPayload | null;
  fullListenMode: boolean;
  actionHud: CallActionHudStep | null;

  setAdminUser: (isAdmin: boolean) => void;
  setViewMode: (mode: CallViewMode) => void;
  setSilenceWarningSecondsLeft: (seconds: number | null) => void;
  dismissAutoEndNotice: () => void;
  setActiveMedia: (media: CallOrbMediaPayload | null) => void;
  clearActiveMedia: () => void;
  setFullListenMode: (enabled: boolean) => void;
  setActionHud: (step: CallActionHudStep | null) => void;
  clearActionHud: () => void;
  notifyLiveEvent: (text: string) => boolean;
  touchActivity: () => void;
  keepActive: () => void;
  startCall: (options?: StartCallOptions) => Promise<void>;
  endCall: (reason?: CallEndReason, options?: { preserveAudioMedia?: boolean }) => Promise<void>;
  toggleMute: () => void;
  startCameraStream: (mode: 'user' | 'environment') => Promise<boolean>;
  toggleVideo: () => Promise<void>;
  flipCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  stopVideoTracks: () => void;
  minimizeToFloating: () => void;
  restoreFullCall: () => void;
  flushOutputAudio: () => void;
  applySettingChange: (
    updater: (prev: CallSettings) => CallSettings,
    requiresReconnect: boolean,
  ) => void;
}

const EMPTY_METER: AudioMeterSnapshot = {
  inputLevel: 0,
  outputLevel: 0,
  bass: 0,
  mid: 0,
  treble: 0,
};

let activeClient: GeminiLiveCallClient | null = null;
let activeVideoStream: MediaStream | null = null;
let sessionEpoch = 0;
let videoRequestEpoch = 0;
let registeredSiteControlHandler:
  | ((args: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown> | unknown)
  | null = null;
let registeredPresentMediaHandler:
  | ((args: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown> | unknown)
  | null = null;
let registeredPlaySfxHandler:
  | ((args: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown> | unknown)
  | null = null;
let restoreNavigateHandler: (() => void) | null = null;
let actionHudAutoClearTimer: ReturnType<typeof setTimeout> | null = null;
let activeCallStartedAtMs = 0;
let activeUserTranscriptLines: string[] = [];

function clearActionHudTimer(): void {
  if (actionHudAutoClearTimer !== null) {
    clearTimeout(actionHudAutoClearTimer);
    actionHudAutoClearTimer = null;
  }
}

function isSafeExternalUrl(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isCallPhaseActive(phase: CallPhase): boolean {
  return phase !== 'idle' && phase !== 'error';
}

export function getActiveCallVideoStream(): MediaStream | null {
  return activeVideoStream;
}

export function getCallMeterSnapshot(): AudioMeterSnapshot {
  return activeClient?.getMeterSnapshot() ?? EMPTY_METER;
}

export function getCallOutputRms(): number {
  return activeClient?.getOutputRms() ?? 0;
}

export async function resumeActiveCallAudioContexts(): Promise<void> {
  await activeClient?.resumeAudioContexts();
}

export function registerCallSiteControlBridge(
  controlHandler:
    | ((args: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown> | unknown)
    | null,
  onRestoreToCallPage: (() => void) | null,
  presentMediaHandler?:
    | ((args: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown> | unknown)
    | null,
  playSfxHandler?:
    | ((args: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown> | unknown)
    | null,
): void {
  registeredSiteControlHandler = controlHandler;
  restoreNavigateHandler = onRestoreToCallPage;
  if (presentMediaHandler !== undefined) {
    registeredPresentMediaHandler = presentMediaHandler;
  } else if (controlHandler === null) {
    registeredPresentMediaHandler = null;
  }
  if (playSfxHandler !== undefined) {
    registeredPlaySfxHandler = playSfxHandler;
  } else if (controlHandler === null) {
    registeredPlaySfxHandler = null;
  }
}

function stopAndClearVideoStream(): void {
  videoRequestEpoch += 1;
  activeClient?.attachVideoStream(null);
  if (activeVideoStream) {
    for (const track of activeVideoStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore already-stopped tracks
      }
    }
    activeVideoStream = null;
  }
}

function createBoundClient(
  runtime: CallRuntimeBundle,
  cfg: CallSettings,
  isAdminUser: boolean,
  epoch: number,
  memoryContext: string,
): GeminiLiveCallClient {
  const effectiveCfg: CallSettings = {
    ...cfg,
    personaMode: isAdminUser ? cfg.personaMode !== false : true,
    customPersonaNotes:
      typeof cfg.customPersonaNotes === 'string' ? cfg.customPersonaNotes.slice(0, 2000) : '',
    smartAudioIsolation: cfg.smartAudioIsolation !== false,
  };
  let clientRef: GeminiLiveCallClient | null = null;
  clientRef = new runtime.GeminiLiveCallClient(
    effectiveCfg,
    {
      onPhaseChange: (nextPhase) => {
        if (epoch !== sessionEpoch) return;
        if (nextPhase === 'listening' && clientRef) {
          runtime.attachCallAudioStreamsForArchive(clientRef.getAudioStreamsForRecording());
        } else if (nextPhase === 'idle' || nextPhase === 'error') {
          runtime.restoreAllDuckedSiteMedia();
          void runtime.finalizeCallArchiveSession(nextPhase === 'error' ? 'error' : 'disconnect');
        }
        useCallSessionStore.setState((state) => ({
          phase: nextPhase,
          errorText: nextPhase !== 'error' ? null : state.errorText,
          diagnostic: nextPhase === 'listening' ? null : state.diagnostic,
          silenceWarningSecondsLeft:
            nextPhase === 'idle' || nextPhase === 'error' ? null : state.silenceWarningSecondsLeft,
        }));
      },
      onUserTranscript: (text) => {
        if (epoch !== sessionEpoch) return;
        useCallSessionStore.setState({ userTranscript: text });
      },
      onAssistantTranscript: (text) => {
        if (epoch !== sessionEpoch) return;
        useCallSessionStore.setState({ assistantTranscript: text });
      },
      onTurnCommitted: (role, text) => {
        if (epoch !== sessionEpoch) return;
        if (role === 'user' && text.trim()) {
          activeUserTranscriptLines.push(text.trim());
          if (activeUserTranscriptLines.length > 60) {
            activeUserTranscriptLines = activeUserTranscriptLines.slice(-60);
          }
        }
        runtime.appendCallArchiveTurn({ role, text });
      },
    onToolLogged: (toolName, args, resultSummary) => {
      if (epoch !== sessionEpoch) return;
      runtime.appendCallArchiveTurn({
        role: 'tool',
        toolName,
        toolArgs: args,
        toolResult: resultSummary,
      });
    },
    onGroundingLinks: (links) => {
      if (epoch !== sessionEpoch) return;
      useCallSessionStore.setState({
        groundingLinks: links.filter((l) => isSafeExternalUrl(l.uri)).slice(0, 4),
      });
    },
    onError: (msg) => {
      if (epoch !== sessionEpoch) return;
      useCallSessionStore.setState({ errorText: msg });
    },
    onDiagnostic: (diag) => {
      if (epoch !== sessionEpoch) return;
      useCallSessionStore.setState({ diagnostic: diag });
    },
    onActivity: () => {
      if (epoch !== sessionEpoch) return;
      useCallSessionStore.getState().touchActivity();
    },
    onSiteControlCall: async (args, signal) => {
      if (epoch !== sessionEpoch) {
        return { ok: false, message: 'Call session superseded.' };
      }
      if (!registeredSiteControlHandler) {
        return { ok: false, message: 'Site control bridge not ready.' };
      }
      return registeredSiteControlHandler(args, signal);
    },
    onPresentMediaCall: async (args, signal) => {
      if (epoch !== sessionEpoch) {
        return { ok: false, message: 'Call session superseded.' };
      }
      if (!registeredPresentMediaHandler) {
        return { ok: false, message: 'Media presenter bridge not ready.' };
      }
      return registeredPresentMediaHandler(args, signal);
    },
    onPlaySfxCall: async (args, signal) => {
      if (epoch !== sessionEpoch) {
        return { ok: false, skippedReason: 'session_superseded' };
      }
      if (!registeredPlaySfxHandler) {
        return { ok: false, skippedReason: 'sfx_bridge_not_ready' };
      }
      return registeredPlaySfxHandler(args, signal);
    },
    },
    memoryContext,
  );
  return clientRef;
}

export const useCallSessionStore = create<CallSessionState>((set, get) => ({
  phase: 'idle',
  viewMode: 'full',
  muted: false,
  videoMode: 'none',
  facingMode: 'user',
  settings: loadSavedCallSettings(),
  isAdminUser: false,
  errorText: null,
  diagnostic: null,
  userTranscript: '',
  assistantTranscript: '',
  groundingLinks: [],
  lastActivityAt: Date.now(),
  silenceWarningSecondsLeft: null,
  autoEndNotice: null,
  activeMedia: null,
  fullListenMode: false,
  actionHud: null,

  setAdminUser: (isAdmin) => set({ isAdminUser: isAdmin }),

  setViewMode: (viewMode) => {
    if (viewMode === 'floating') {
      stopAndClearVideoStream();
      const curMedia = get().activeMedia;
      // Keep audio tracks playing when floating; close video/poetry/art overlays
      const nextMedia = curMedia?.kind === 'audio' ? curMedia : null;
      set({ viewMode: 'floating', videoMode: 'none', activeMedia: nextMedia });
      return;
    }
    set({ viewMode: 'full' });
  },

  setSilenceWarningSecondsLeft: (seconds) => {
    const prev = get().silenceWarningSecondsLeft;
    if (prev !== seconds) {
      set({ silenceWarningSecondsLeft: seconds });
    }
  },

  dismissAutoEndNotice: () => set({ autoEndNotice: null }),

  setActiveMedia: (media) => {
    if (media?.kind === 'audio' || media?.kind === 'video') {
      cachedCallRuntime?.stopActiveSfx();
    }
    set({
      activeMedia: media,
      fullListenMode: media?.kind === 'audio' ? get().fullListenMode : false,
    });
  },

  clearActiveMedia: () => set({ activeMedia: null, fullListenMode: false }),

  setFullListenMode: (enabled) => {
    if (enabled) {
      cachedCallRuntime?.restoreAllDuckedSiteMedia();
    }
    set({ fullListenMode: enabled });
  },

  setActionHud: (step) => {
    clearActionHudTimer();
    set({ actionHud: step });
    if (step && (step.status === 'done' || step.status === 'error')) {
      const targetId = step.id;
      const targetUpdatedAt = step.updatedAt;
      actionHudAutoClearTimer = setTimeout(() => {
        actionHudAutoClearTimer = null;
        const cur = get().actionHud;
        if (cur && cur.id === targetId && cur.updatedAt === targetUpdatedAt) {
          set({ actionHud: null });
        }
      }, 4500);
    }
  },

  clearActionHud: () => {
    clearActionHudTimer();
    set({ actionHud: null });
  },

  notifyLiveEvent: (text) => {
    return activeClient?.sendSystemEvent(text) ?? false;
  },

  touchActivity: () => {
    const now = Date.now();
    const prevWarn = get().silenceWarningSecondsLeft;
    if (prevWarn !== null) {
      set({ lastActivityAt: now, silenceWarningSecondsLeft: null });
    } else {
      set({ lastActivityAt: now });
    }
  },

  keepActive: () => {
    set({ lastActivityAt: Date.now(), silenceWarningSecondsLeft: null });
    void resumeActiveCallAudioContexts();
  },

  stopVideoTracks: () => {
    stopAndClearVideoStream();
    set({ videoMode: 'none' });
  },

  startCall: async (options?: StartCallOptions) => {
    const myEpoch = ++sessionEpoch;
    cachedCallRuntime?.resetCallSfxSession();
    const shouldFloat = options?.startFloating === true;
    if (shouldFloat) {
      stopAndClearVideoStream();
    }

    set({
      phase: 'connecting',
      ...(shouldFloat ? { viewMode: 'floating' as const, videoMode: 'none' as const } : {}),
      errorText: null,
      diagnostic: null,
      userTranscript: '',
      assistantTranscript: '',
      groundingLinks: [],
      autoEndNotice: null,
      silenceWarningSecondsLeft: null,
      lastActivityAt: Date.now(),
    });

    const runtime = await loadCallRuntime();
    if (myEpoch !== sessionEpoch) {
      return;
    }
    runtime.resetCallSfxSession();

    if (activeClient) {
      const prev = activeClient;
      activeClient = null;
      await prev.stop();
      await runtime.finalizeCallArchiveSession('reconnect');
    }

    if (myEpoch !== sessionEpoch) {
      return;
    }

    const latest = get();
    activeCallStartedAtMs = Date.now();
    activeUserTranscriptLines = [];

    let memoryContext = '';
    try {
      memoryContext = runtime.formatMemoryForSystemPrompt(runtime.readCachedElohimMemory().entries);
    } catch {
      memoryContext = '';
    }
    void runtime.loadElohimMemoryFast().catch(() => {});

    runtime.beginCallArchiveSession({
      voice: latest.settings.voiceName,
      personaMode: latest.isAdminUser ? latest.settings.personaMode !== false : true,
      initialPage: shouldFloat ? 'floating' : 'call',
    });
    const client = createBoundClient(runtime, latest.settings, latest.isAdminUser, myEpoch, memoryContext);
    client.setMuted(latest.muted);
    activeClient = client;

    await client.start();

    if (myEpoch !== sessionEpoch) {
      if (activeClient === client) {
        activeClient = null;
      }
      await client.stop();
      return;
    }

    if (activeVideoStream && get().viewMode === 'full') {
      client.attachVideoStream(activeVideoStream);
    }
  },

  endCall: async (reason: CallEndReason = 'user', options?: { preserveAudioMedia?: boolean }) => {
    activeClient?.flushArchiveTurns();
    const callDurationMs = activeCallStartedAtMs > 0 ? Date.now() - activeCallStartedAtMs : 0;
    const capturedUserLines = [...activeUserTranscriptLines];
    const shouldDistillMemory =
      get().isAdminUser && callDurationMs >= 25_000 && capturedUserLines.length > 0;
    activeCallStartedAtMs = 0;
    activeUserTranscriptLines = [];

    ++sessionEpoch;
    cachedCallRuntime?.stopActiveSfx();
    cachedCallRuntime?.resetCallSfxSession();
    stopAndClearVideoStream();
    cachedCallRuntime?.restoreAllDuckedSiteMedia();

    const notice: AutoEndNotice | null =
      reason === 'silence'
        ? {
            reason: 'silence',
            message: 'أُغلقت المكالمة تلقائياً بعد دقيقتين من الصمت لحفظ الرصيد.',
            at: Date.now(),
          }
        : reason === 'media_playback'
          ? {
              reason: 'media_playback',
              message: 'أُغلقت المكالمة تلقائياً عند بدء تشغيل الوسائط لحفظ الرصيد.',
              at: Date.now(),
            }
          : null;

    const currentMedia = get().activeMedia;
    const preserveAudio = Boolean(options?.preserveAudioMedia && currentMedia?.kind === 'audio');
    const nextMedia = preserveAudio ? currentMedia : null;

    clearActionHudTimer();
    set({
      videoMode: 'none',
      userTranscript: '',
      assistantTranscript: '',
      groundingLinks: [],
      errorText: null,
      diagnostic: null,
      silenceWarningSecondsLeft: null,
      autoEndNotice: notice,
      phase: 'idle',
      viewMode: 'full',
      activeMedia: nextMedia,
      fullListenMode: preserveAudio,
      actionHud: null,
    });

    if (activeClient) {
      const toStop = activeClient;
      activeClient = null;
      await toStop.stop();
    }
    if (cachedCallRuntime) {
      void cachedCallRuntime.finalizeCallArchiveSession(reason);
      if (shouldDistillMemory) {
        void cachedCallRuntime.extractEnduringCallMemories(capturedUserLines);
      }
    }
  },

  toggleMute: () => {
    const nextMuted = !get().muted;
    activeClient?.setMuted(nextMuted);
    set({ muted: nextMuted });
  },

  startCameraStream: async (mode) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      set({ errorText: 'المتصفح لا يدعم تشغيل الكاميرا.' });
      return false;
    }
    stopAndClearVideoStream();
    const reqEpoch = ++videoRequestEpoch;
    set({ videoMode: 'none' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      if (reqEpoch !== videoRequestEpoch) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore already-stopped tracks
          }
        }
        return false;
      }
      activeVideoStream = stream;
      set({ facingMode: mode, videoMode: 'camera', errorText: null });
      activeClient?.attachVideoStream(stream);
      return true;
    } catch {
      if (reqEpoch === videoRequestEpoch) {
        set({ errorText: 'تعذّر الوصول إلى الكاميرا.' });
      }
      return false;
    }
  },

  toggleVideo: async () => {
    const state = get();
    if (state.videoMode === 'camera') {
      stopAndClearVideoStream();
      set({ videoMode: 'none' });
      return;
    }
    const ok = await state.startCameraStream(state.facingMode);
    if (ok && !isCallPhaseActive(get().phase)) {
      await get().startCall();
    }
  },

  flipCamera: async () => {
    const nextFacing = get().facingMode === 'user' ? 'environment' : 'user';
    await get().startCameraStream(nextFacing);
  },

  toggleScreenShare: async () => {
    const state = get();
    if (state.videoMode === 'screen') {
      stopAndClearVideoStream();
      set({ videoMode: 'none' });
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    stopAndClearVideoStream();
    const reqEpoch = ++videoRequestEpoch;
    set({ videoMode: 'none' });
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      if (reqEpoch !== videoRequestEpoch) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore already-stopped tracks
          }
        }
        return;
      }
      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => {
          get().stopVideoTracks();
        };
      }
      activeVideoStream = stream;
      set({ videoMode: 'screen', errorText: null });
      activeClient?.attachVideoStream(stream);
      if (!isCallPhaseActive(get().phase)) {
        await get().startCall();
      }
    } catch {
      // User dismissed screen-share picker
    }
  },

  minimizeToFloating: () => {
    stopAndClearVideoStream();
    const curMedia = get().activeMedia;
    // Keep audio tracks playing in background while floating; close video/poetry/art overlays
    const nextMedia = curMedia?.kind === 'audio' ? curMedia : null;
    set({
      viewMode: 'floating',
      videoMode: 'none',
      activeMedia: nextMedia,
    });
  },

  restoreFullCall: () => {
    set({ viewMode: 'full', autoEndNotice: null });
    void resumeActiveCallAudioContexts();
    restoreNavigateHandler?.();
  },

  flushOutputAudio: () => {
    activeClient?.flushOutputAudio();
  },

  applySettingChange: (updater, requiresReconnect) => {
    const prev = get().settings;
    const next = updater(prev);
    saveCallSettings(next);
    set({ settings: next });

    if (requiresReconnect && isCallPhaseActive(get().phase)) {
      void get().startCall();
    } else {
      activeClient?.updateSettings(next);
    }
  },
}));
