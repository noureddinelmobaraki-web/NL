/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * CallPage — Pure White Minimalist Real-Time Voice & Video Call Studio (`/NL/call`).
 * - Pure stark white (#FFFFFF) sanctuary with central audio-reactive 3D Liquid-Glass Orb
 * - Tiny floating frosted bottom dock: Video, Mute, Start/End Call, Settings
 * - Compact settings popover: Fast / Deep Thinking (+ Low/Med/High), Live Web Search,
 *   10 voices, Live Captions (OFF by default), and Screen Share
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Captions,
  ExternalLink,
  Globe,
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneOff,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Video,
  VideoOff,
  X,
  Zap,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { isAdmin } from '../../config/admin';
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { LiquidGlassOrb } from './LiquidGlassOrb';
import {
  CALL_VOICE_OPTIONS,
  DEFAULT_CALL_SETTINGS,
  type AudioMeterSnapshot,
  type CallModelId,
  type CallPhase,
  type CallSettings,
  type CallVoiceName,
  type GroundingLink,
  type ThinkingLevelOption,
  type VideoSourceMode,
} from './callTypes';
import { GeminiLiveCallClient, type LiveConnectionDiagnostic } from './geminiLiveClient';

export interface CallPageProps {
  onClose: () => void;
}

export const CALL_SETTINGS_STORAGE_KEY = 'nl_call_studio_settings_v2';
const LEGACY_CALL_SETTINGS_STORAGE_KEY = 'nl_call_studio_settings_v1';

const VALID_VOICE_IDS = new Set<CallVoiceName>(CALL_VOICE_OPTIONS.map((v) => v.id));

const THINKING_LEVELS: readonly { id: ThinkingLevelOption; label: string }[] = [
  { id: 'LOW', label: 'منخفض' },
  { id: 'MEDIUM', label: 'متوسط' },
  { id: 'HIGH', label: 'عالٍ' },
] as const;

const EMPTY_METER: AudioMeterSnapshot = {
  inputLevel: 0,
  outputLevel: 0,
  bass: 0,
  mid: 0,
  treble: 0,
};

export function loadSavedCallSettings(): CallSettings {
  try {
    const rawV2 = window.localStorage.getItem(CALL_SETTINGS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<CallSettings>;
      const model: CallModelId =
        parsed.model === 'gemini-3.8-live-extended-thinking'
          ? 'gemini-3.8-live-extended-thinking'
          : 'gemini-3.8-live';
      const thinkingLevel: ThinkingLevelOption =
        parsed.thinkingLevel === 'LOW' ||
        parsed.thinkingLevel === 'MEDIUM' ||
        parsed.thinkingLevel === 'HIGH'
          ? parsed.thinkingLevel
          : DEFAULT_CALL_SETTINGS.thinkingLevel;
      const voiceName: CallVoiceName =
        parsed.voiceName && VALID_VOICE_IDS.has(parsed.voiceName)
          ? parsed.voiceName
          : DEFAULT_CALL_SETTINGS.voiceName;
      return {
        model,
        thinkingLevel,
        googleSearch:
          typeof parsed.googleSearch === 'boolean'
            ? parsed.googleSearch
            : DEFAULT_CALL_SETTINGS.googleSearch,
        voiceName,
        showCaptions:
          typeof parsed.showCaptions === 'boolean'
            ? parsed.showCaptions
            : DEFAULT_CALL_SETTINGS.showCaptions,
        personaMode:
          typeof parsed.personaMode === 'boolean'
            ? parsed.personaMode
            : DEFAULT_CALL_SETTINGS.personaMode,
      };
    }

    const rawV1 = window.localStorage.getItem(LEGACY_CALL_SETTINGS_STORAGE_KEY);
    if (!rawV1) return DEFAULT_CALL_SETTINGS;
    const legacy = JSON.parse(rawV1) as Partial<CallSettings>;
    const migrated: CallSettings = {
      ...DEFAULT_CALL_SETTINGS,
      googleSearch: false,
      voiceName:
        legacy.voiceName && VALID_VOICE_IDS.has(legacy.voiceName)
          ? legacy.voiceName
          : DEFAULT_CALL_SETTINGS.voiceName,
      showCaptions:
        typeof legacy.showCaptions === 'boolean'
          ? legacy.showCaptions
          : DEFAULT_CALL_SETTINGS.showCaptions,
    };
    saveCallSettings(migrated);
    return migrated;
  } catch {
    return DEFAULT_CALL_SETTINGS;
  }
}

function saveCallSettings(settings: CallSettings): void {
  try {
    window.localStorage.setItem(CALL_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private browsing errors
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

export function CallPage({ onClose }: CallPageProps) {
  const auth = useAuthOptional();
  const isAdminUser = isAdmin(auth?.user?.email);

  const [settings, setSettings] = useState<CallSettings>(() => loadSavedCallSettings());
  const [phase, setPhase] = useState<CallPhase>('idle');
  const [muted, setMuted] = useState(false);
  const [videoMode, setVideoMode] = useState<VideoSourceMode>('none');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [diagnostic, setDiagnostic] = useState<LiveConnectionDiagnostic | null>(null);
  const [userTranscript, setUserTranscript] = useState('');
  const [assistantTranscript, setAssistantTranscript] = useState('');
  const [groundingLinks, setGroundingLinks] = useState<GroundingLink[]>([]);

  const clientRef = useRef<GeminiLiveCallClient | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const canScreenShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  useOverlayPageFrame({
    onClose: () => {
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      onClose();
    },
    isInnerLayerOpen: () => settingsOpen,
  });

  const stopVideoTracks = useCallback(() => {
    clientRef.current?.attachVideoStream(null);
    if (videoStreamRef.current) {
      for (const track of videoStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      videoStreamRef.current = null;
    }
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
    setVideoMode('none');
  }, []);

  const createClient = useCallback(
    (cfg: CallSettings): GeminiLiveCallClient => {
      const effectiveCfg: CallSettings = {
        ...cfg,
        personaMode: isAdminUser ? cfg.personaMode !== false : true,
      };
      const client = new GeminiLiveCallClient(effectiveCfg, {
        onPhaseChange: (nextPhase) => {
          setPhase(nextPhase);
          if (nextPhase !== 'error') {
            setErrorText(null);
            if (nextPhase === 'listening') {
              setDiagnostic(null);
            }
          }
        },
        onUserTranscript: (text) => {
          setUserTranscript(text);
        },
        onAssistantTranscript: (text) => {
          setAssistantTranscript(text);
        },
        onGroundingLinks: (links) => {
          setGroundingLinks(links.filter((l) => isSafeExternalUrl(l.uri)).slice(0, 4));
        },
        onError: (msg) => {
          setErrorText(msg);
        },
        onDiagnostic: (diag) => {
          setDiagnostic(diag);
        },
      });
      return client;
    },
    [isAdminUser],
  );

  useEffect(() => {
    syncCleanUrl({ page: 'call' }, 'replace');
    introAudioController.fadeOut(400);
    audioManager.stop('bg');
    audioManager.suppressBg('call_mode');

    return () => {
      stopVideoTracks();
      if (clientRef.current) {
        void clientRef.current.stop();
        clientRef.current = null;
      }
      audioManager.releaseBg('call_mode');
    };
  }, [stopVideoTracks]);

  // Attach active MediaStream to self-view <video> whenever videoMode changes
  useEffect(() => {
    const el = previewVideoRef.current;
    const stream = videoStreamRef.current;
    if (el && stream && videoMode !== 'none') {
      el.srcObject = stream;
      void el.play().catch(() => {});
    }
  }, [videoMode, facingMode]);

  // Close settings popover on outside click
  useEffect(() => {
    if (!settingsOpen) return undefined;
    const handlePointerDown = (ev: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(ev.target as Node)) {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [settingsOpen]);

  const getMeterSnapshot = useCallback((): AudioMeterSnapshot => {
    return clientRef.current?.getMeterSnapshot() ?? EMPTY_METER;
  }, []);

  const startCall = useCallback(async () => {
    setErrorText(null);
    setDiagnostic(null);
    setUserTranscript('');
    setAssistantTranscript('');
    setGroundingLinks([]);

    if (clientRef.current) {
      await clientRef.current.stop();
    }
    const client = createClient(settingsRef.current);
    client.setMuted(muted);
    clientRef.current = client;
    await client.start();
    if (videoStreamRef.current) {
      client.attachVideoStream(videoStreamRef.current);
    }
  }, [createClient, muted]);

  const endCall = useCallback(async () => {
    stopVideoTracks();
    setUserTranscript('');
    setAssistantTranscript('');
    setGroundingLinks([]);
    setErrorText(null);
    setDiagnostic(null);
    if (clientRef.current) {
      await clientRef.current.stop();
      clientRef.current = null;
    }
    setPhase('idle');
  }, [stopVideoTracks]);

  const startCameraStream = useCallback(
    async (mode: 'user' | 'environment'): Promise<boolean> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorText('المتصفح لا يدعم تشغيل الكاميرا.');
        return false;
      }
      stopVideoTracks();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        videoStreamRef.current = stream;
        setFacingMode(mode);
        setVideoMode('camera');
        clientRef.current?.attachVideoStream(stream);
        return true;
      } catch {
        setErrorText('تعذّر الوصول إلى الكاميرا.');
        return false;
      }
    },
    [stopVideoTracks],
  );

  const handleToggleVideo = useCallback(async () => {
    if (videoMode === 'camera') {
      stopVideoTracks();
      return;
    }
    const ok = await startCameraStream(facingMode);
    if (ok && (phase === 'idle' || phase === 'error')) {
      await startCall();
    }
  }, [facingMode, phase, startCall, startCameraStream, stopVideoTracks, videoMode]);

  const handleFlipCamera = useCallback(async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    await startCameraStream(nextFacing);
  }, [facingMode, startCameraStream]);

  const handleToggleScreenShare = useCallback(async () => {
    if (videoMode === 'screen') {
      stopVideoTracks();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    stopVideoTracks();
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => {
          stopVideoTracks();
        };
      }
      videoStreamRef.current = stream;
      setVideoMode('screen');
      setSettingsOpen(false);
      clientRef.current?.attachVideoStream(stream);
      if (phase === 'idle' || phase === 'error') {
        await startCall();
      }
    } catch {
      // User dismissed screen-share picker
    }
  }, [phase, startCall, stopVideoTracks, videoMode]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      clientRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleMainCallButton = useCallback(() => {
    if (phase === 'idle' || phase === 'error') {
      void startCall();
    } else {
      void endCall();
    }
  }, [endCall, phase, startCall]);

  const handleOrbActivate = useCallback(() => {
    if (phase === 'idle' || phase === 'error') {
      void startCall();
    } else if (phase === 'speaking') {
      clientRef.current?.flushOutputAudio();
    }
  }, [phase, startCall]);

  const applySettingChange = useCallback(
    (updater: (prev: CallSettings) => CallSettings, requiresReconnect: boolean) => {
      const next = updater(settingsRef.current);
      settingsRef.current = next;
      setSettings(next);
      saveCallSettings(next);

      if (requiresReconnect && phase !== 'idle' && phase !== 'error') {
        void startCall();
      } else {
        clientRef.current?.updateSettings(next);
      }
    },
    [phase, startCall],
  );

  const isCallActive = phase !== 'idle' && phase !== 'error';

  const statusWhisper =
    phase === 'error'
      ? errorText || 'تعذّر الاتصال، اضغط للمحاولة'
      : phase === 'connecting'
        ? 'جاري الاتصال...'
        : phase === 'thinking'
          ? 'يبحث ويفكر...'
          : phase === 'speaking'
            ? 'يتحدث...'
            : phase === 'listening'
              ? muted
                ? 'الميكروفون مكتوم'
                : 'يستمع...'
              : 'اضغط للبدء';

  const activeCaptionText = assistantTranscript || userTranscript;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 w-full h-dvh bg-white text-neutral-900 overflow-hidden select-none flex flex-col items-center justify-center"
    >
      {/* Discreet top-right Back button */}
      <button
        type="button"
        onClick={() => {
          void endCall().finally(onClose);
        }}
        aria-label="العودة"
        className="fixed top-5 right-5 z-20 w-11 h-11 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100/80 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300"
      >
        <ArrowRight className="w-5 h-5" aria-hidden="true" />
      </button>

      {/* Center Stage: Pure White + Single Audio-Reactive 3D Liquid-Glass Orb */}
      <main className="relative z-10 flex flex-col items-center justify-center -mt-6 px-6">
        <LiquidGlassOrb
          phase={phase}
          getMeterSnapshot={getMeterSnapshot}
          onActivate={handleOrbActivate}
          ariaLabel={isCallActive ? 'مقاطعة أو متابعة المحادثة' : 'بدء المكالمة'}
        />

        <p
          aria-live="polite"
          className={`mt-2 max-w-sm text-xs tracking-wide transition-colors duration-300 text-center ${
            phase === 'error' ? 'text-red-600' : 'text-neutral-400'
          }`}
        >
          {statusWhisper}
        </p>

        {phase === 'error' && isAdminUser && diagnostic && (
          <p
            dir="ltr"
            className="mt-1 max-w-md break-words font-mono text-[10px] leading-relaxed text-neutral-400 text-center select-text"
          >
            {`[${diagnostic.stage}] code=${diagnostic.code ?? 'n/a'}${diagnostic.reason ? ` · ${diagnostic.reason}` : ''}`}
          </p>
        )}

        {/* Optional Live Captions & Search Links (hidden by default) */}
        {settings.showCaptions && (activeCaptionText || groundingLinks.length > 0) && (
          <div className="mt-5 max-w-md w-full text-center space-y-2 px-4">
            {activeCaptionText && (
              <p className="text-sm leading-relaxed text-neutral-600 line-clamp-3">
                {activeCaptionText}
              </p>
            )}
            {groundingLinks.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-neutral-400">
                {groundingLinks.map((link, idx) => (
                  <span key={link.uri} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <a
                      href={link.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-neutral-800 underline underline-offset-4 decoration-neutral-300"
                    >
                      <span className="max-w-[160px] truncate">{link.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                    </a>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Subtle Floating 120x160 Self-View Camera / Screen Preview */}
      {videoMode !== 'none' && (
        <div className="fixed bottom-24 right-5 z-20 w-[120px] h-[160px] rounded-2xl overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.12)] border border-neutral-200/80 bg-neutral-100">
          <video
            ref={previewVideoRef}
            muted
            playsInline
            autoPlay
            className={`w-full h-full object-cover ${
              videoMode === 'camera' && facingMode === 'user' ? '-scale-x-100' : ''
            }`}
          />
          {videoMode === 'camera' && (
            <button
              type="button"
              onClick={() => void handleFlipCamera()}
              aria-label="تبديل الكاميرا"
              className="absolute top-2 left-2 w-8 h-8 rounded-full bg-white/85 backdrop-blur-md text-neutral-800 flex items-center justify-center shadow-sm hover:bg-white transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={stopVideoTracks}
            aria-label="إغلاق المعاينة المرئية"
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/85 backdrop-blur-md text-neutral-800 flex items-center justify-center shadow-sm hover:bg-white transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tiny Floating Frosted Bottom Dock & Compact Settings Popover */}
      <div
        ref={dockRef}
        className="fixed bottom-7 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center"
      >
        {settingsOpen && (
          <div
            role="dialog"
            aria-label="إعدادات المكالمة"
            className="mb-3 w-[304px] sm:w-[328px] bg-white/95 backdrop-blur-xl border border-neutral-200/90 shadow-[0_18px_48px_rgba(0,0,0,0.10)] rounded-3xl p-4 space-y-4 text-right"
          >
            {/* Mode Selector */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-neutral-400 block">نمط الاستجابة</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-neutral-100 rounded-2xl">
                <button
                  type="button"
                  onClick={() =>
                    applySettingChange(
                      (prev) => ({ ...prev, model: 'gemini-3.8-live' }),
                      true,
                    )
                  }
                  className={`h-9 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                    settings.model === 'gemini-3.8-live'
                      ? 'bg-white text-neutral-900 shadow-sm'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>مكالمة سريعة</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applySettingChange(
                      (prev) => ({ ...prev, model: 'gemini-3.8-live-extended-thinking' }),
                      true,
                    )
                  }
                  className={`h-9 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                    settings.model === 'gemini-3.8-live-extended-thinking'
                      ? 'bg-white text-neutral-900 shadow-sm'
                      : 'text-neutral-500 hover:text-neutral-800'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>تفكير عميق</span>
                </button>
              </div>
            </div>

            {/* Thinking Depth (only when Deep Thinking active) */}
            {settings.model === 'gemini-3.8-live-extended-thinking' && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-neutral-400 block">عمق التفكير</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 rounded-xl">
                  {THINKING_LEVELS.map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() =>
                        applySettingChange(
                          (prev) => ({ ...prev, thinkingLevel: lvl.id }),
                          true,
                        )
                      }
                      className={`h-8 rounded-lg text-[11px] font-medium transition-all ${
                        settings.thinkingLevel === lvl.id
                          ? 'bg-white text-neutral-900 shadow-sm'
                          : 'text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Toggles: Live Web Search & Live Captions */}
            <div className="space-y-2 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={settings.googleSearch}
                onClick={() =>
                  applySettingChange(
                    (prev) => ({ ...prev, googleSearch: !prev.googleSearch }),
                    true,
                  )
                }
                className="w-full flex items-center justify-between py-1.5 text-xs text-neutral-800"
              >
                <span className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-neutral-500" aria-hidden="true" />
                  <span>بحث الويب المباشر</span>
                </span>
                <span
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    settings.googleSearch ? 'bg-neutral-900 justify-start' : 'bg-neutral-200 justify-end'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={settings.showCaptions}
                onClick={() =>
                  applySettingChange(
                    (prev) => ({ ...prev, showCaptions: !prev.showCaptions }),
                    false,
                  )
                }
                className="w-full flex items-center justify-between py-1.5 text-xs text-neutral-800"
              >
                <span className="flex items-center gap-2">
                  <Captions className="w-4 h-4 text-neutral-500" aria-hidden="true" />
                  <span>إظهار النص الحي</span>
                </span>
                <span
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    settings.showCaptions ? 'bg-neutral-900 justify-start' : 'bg-neutral-200 justify-end'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                </span>
              </button>

              {isAdminUser && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.personaMode !== false}
                  onClick={() =>
                    applySettingChange(
                      (prev) => ({ ...prev, personaMode: prev.personaMode === false }),
                      true,
                    )
                  }
                  className="w-full flex items-center justify-between py-1.5 text-xs text-neutral-800"
                >
                  <span className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-neutral-500" aria-hidden="true" />
                    <span>شخصية مساعد NL</span>
                  </span>
                  <span
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                      settings.personaMode !== false
                        ? 'bg-neutral-900 justify-start'
                        : 'bg-neutral-200 justify-end'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                  </span>
                </button>
              )}

              {canScreenShare && (
                <button
                  type="button"
                  onClick={() => void handleToggleScreenShare()}
                  className={`w-full flex items-center justify-between py-1.5 text-xs transition-colors ${
                    videoMode === 'screen' ? 'text-neutral-950 font-medium' : 'text-neutral-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <MonitorUp className="w-4 h-4 text-neutral-500" aria-hidden="true" />
                    <span>{videoMode === 'screen' ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}</span>
                  </span>
                  <span className="text-[11px] text-neutral-400">
                    {videoMode === 'screen' ? 'نشط' : 'تشغيل'}
                  </span>
                </button>
              )}
            </div>

            {/* Voice Selector (10 Voices) */}
            <div className="space-y-1.5 pt-1 border-t border-neutral-100">
              <span className="text-[11px] font-medium text-neutral-400 block">الصوت</span>
              <div className="grid grid-cols-5 gap-1">
                {CALL_VOICE_OPTIONS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() =>
                      applySettingChange(
                        (prev) => ({ ...prev, voiceName: v.id }),
                        true,
                      )
                    }
                    className={`h-8 rounded-lg text-[11px] font-medium transition-all ${
                      settings.voiceName === v.id
                        ? 'bg-neutral-900 text-white'
                        : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/80'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tiny Floating Dock */}
        <div
          dir="ltr"
          className="bg-white/85 backdrop-blur-xl border border-neutral-200/80 shadow-[0_10px_35px_rgba(0,0,0,0.08)] rounded-full px-3 py-2 flex items-center gap-2.5"
        >
          {/* Video Call Toggle */}
          <button
            type="button"
            onClick={() => void handleToggleVideo()}
            aria-label={videoMode === 'camera' ? 'إيقاف الفيديو' : 'تشغيل مكالمة فيديو'}
            aria-pressed={videoMode === 'camera'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 ${
              videoMode === 'camera'
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100/90 text-neutral-700 hover:bg-neutral-200/80'
            }`}
          >
            {videoMode === 'camera' ? (
              <Video className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <VideoOff className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          {/* Mic Mute Toggle */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
            aria-pressed={muted}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 ${
              muted
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100/90 text-neutral-700 hover:bg-neutral-200/80'
            }`}
          >
            {muted ? (
              <MicOff className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Mic className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          {/* Main Start / End Call Button */}
          <button
            type="button"
            onClick={handleMainCallButton}
            aria-label={isCallActive ? 'إنهاء المكالمة' : 'بدء المكالمة'}
            className={`w-12 h-12 rounded-full flex items-center justify-center text-white shadow-sm transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 ${
              isCallActive
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : 'bg-[#111111] hover:bg-neutral-800'
            }`}
          >
            {isCallActive ? (
              <PhoneOff className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Phone className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          {/* Settings Popover Trigger */}
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-label="إعدادات المكالمة"
            aria-expanded={settingsOpen}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-300 ${
              settingsOpen
                ? 'bg-neutral-900 text-white'
                : 'bg-neutral-100/90 text-neutral-700 hover:bg-neutral-200/80'
            }`}
          >
            <SlidersHorizontal className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default CallPage;
