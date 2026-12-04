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
import { GeminiLiveCallClient, type LiveConnectionDiagnostic } from './geminiLiveClient';
import {
  appendCallArchiveTurn,
  attachCallAudioStreamsForArchive,
  beginCallArchiveSession,
  finalizeCallArchiveSession,
} from './callArchiveRecorder';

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

  setAdminUser: (isAdmin: boolean) => void;
  setViewMode: (mode: CallViewMode) => void;
  setSilenceWarningSecondsLeft: (seconds: number | null) => void;
  dismissAutoEndNotice: () => void;
  setActiveMedia: (media: CallOrbMediaPayload | null) => void;
  clearActiveMedia: () => void;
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
let registeredSiteControlHandler:
  | ((args: Record<string, unknown>) => Promise<unknown> | unknown)
  | null = null;
let restoreNavigateHandler: (() => void) | null = null;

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

export async function resumeActiveCallAudioContexts(): Promise<void> {
  await activeClient?.resumeAudioContexts();
}

export function registerCallSiteControlBridge(
  controlHandler: ((args: Record<string, unknown>) => Promise<unknown> | unknown) | null,
  onRestoreToCallPage: (() => void) | null,
): void {
  registeredSiteControlHandler = controlHandler;
  restoreNavigateHandler = onRestoreToCallPage;
}

function stopAndClearVideoStream(): void {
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
  cfg: CallSettings,
  isAdminUser: boolean,
  epoch: number,
): GeminiLiveCallClient {
  const effectiveCfg: CallSettings = {
    ...cfg,
    personaMode: isAdminUser ? cfg.personaMode !== false : true,
  };
  let clientRef: GeminiLiveCallClient | null = null;
  clientRef = new GeminiLiveCallClient(effectiveCfg, {
    onPhaseChange: (nextPhase) => {
      if (epoch !== sessionEpoch) return;
      if (nextPhase === 'listening' && clientRef) {
        attachCallAudioStreamsForArchive(clientRef.getAudioStreamsForRecording());
      } else if (nextPhase === 'idle' || nextPhase === 'error') {
        void finalizeCallArchiveSession(nextPhase === 'error' ? 'error' : 'disconnect');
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
      appendCallArchiveTurn({ role, text });
    },
    onToolLogged: (toolName, args, resultSummary) => {
      if (epoch !== sessionEpoch) return;
      appendCallArchiveTurn({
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
    onSiteControlCall: async (args) => {
      if (epoch !== sessionEpoch) {
        return { ok: false, message: 'Call session superseded.' };
      }
      if (!registeredSiteControlHandler) {
        return { ok: false, message: 'Site control bridge not ready.' };
      }
      return registeredSiteControlHandler(args);
    },
  });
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

  setAdminUser: (isAdmin) => set({ isAdminUser: isAdmin }),

  setViewMode: (viewMode) => {
    if (viewMode === 'floating') {
      stopAndClearVideoStream();
      set({ viewMode: 'floating', videoMode: 'none' });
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

  setActiveMedia: (media) => set({ activeMedia: media }),

  clearActiveMedia: () => set({ activeMedia: null }),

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

    if (activeClient) {
      const prev = activeClient;
      activeClient = null;
      await prev.stop();
      await finalizeCallArchiveSession('reconnect');
    }

    if (myEpoch !== sessionEpoch) {
      return;
    }

    const latest = get();
    beginCallArchiveSession({
      voice: latest.settings.voiceName,
      personaMode: latest.isAdminUser ? latest.settings.personaMode !== false : true,
      initialPage: shouldFloat ? 'floating' : 'call',
    });
    const client = createBoundClient(latest.settings, latest.isAdminUser, myEpoch);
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
    ++sessionEpoch;
    stopAndClearVideoStream();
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
    const nextMedia =
      options?.preserveAudioMedia && currentMedia?.kind === 'audio' ? currentMedia : null;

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
    });

    if (activeClient) {
      const toStop = activeClient;
      activeClient = null;
      await toStop.stop();
    }
    void finalizeCallArchiveSession(reason);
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
      activeVideoStream = stream;
      set({ facingMode: mode, videoMode: 'camera', errorText: null });
      activeClient?.attachVideoStream(stream);
      return true;
    } catch {
      set({ errorText: 'تعذّر الوصول إلى الكاميرا.' });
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
    set({ videoMode: 'none' });
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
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
    set({
      viewMode: 'floating',
      videoMode: 'none',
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
