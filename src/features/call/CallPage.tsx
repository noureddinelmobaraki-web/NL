/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * CallPage — Pure White Minimalist Real-Time Voice & Video Call Studio (`/NL/call`).
 * Bound to the root `useCallSessionStore` so active calls persist across navigation
 * in a floating bubble when minimized or when leaving `/call`.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Captions,
  ExternalLink,
  Globe,
  Mic,
  MicOff,
  Minimize2,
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
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { LiquidGlassOrb } from './LiquidGlassOrb';
import { getCallBgUrls } from './orb/callBackgroundResolver';
import {
  CALL_SETTINGS_STORAGE_KEY,
  loadSavedCallSettings,
} from './callSettingsStorage';
import {
  getActiveCallVideoStream,
  getCallMeterSnapshot,
  isCallPhaseActive,
  useCallSessionStore,
} from './callSessionStore';
import {
  CALL_VOICE_OPTIONS,
  type AudioMeterSnapshot,
  type ThinkingLevelOption,
} from './callTypes';

export { CALL_SETTINGS_STORAGE_KEY, loadSavedCallSettings };

export interface CallPageProps {
  onClose: () => void;
}

const THINKING_LEVELS: readonly { id: ThinkingLevelOption; label: string }[] = [
  { id: 'LOW', label: 'منخفض' },
  { id: 'MEDIUM', label: 'متوسط' },
  { id: 'HIGH', label: 'عالٍ' },
] as const;

export function CallPage({ onClose }: CallPageProps) {
  const phase = useCallSessionStore((s) => s.phase);
  const muted = useCallSessionStore((s) => s.muted);
  const videoMode = useCallSessionStore((s) => s.videoMode);
  const facingMode = useCallSessionStore((s) => s.facingMode);
  const settings = useCallSessionStore((s) => s.settings);
  const isAdminUser = useCallSessionStore((s) => s.isAdminUser);
  const errorText = useCallSessionStore((s) => s.errorText);
  const diagnostic = useCallSessionStore((s) => s.diagnostic);
  const userTranscript = useCallSessionStore((s) => s.userTranscript);
  const assistantTranscript = useCallSessionStore((s) => s.assistantTranscript);
  const groundingLinks = useCallSessionStore((s) => s.groundingLinks);
  const silenceWarningSecondsLeft = useCallSessionStore((s) => s.silenceWarningSecondsLeft);
  const activeMedia = useCallSessionStore((s) => s.activeMedia);

  const startCall = useCallSessionStore((s) => s.startCall);
  const endCall = useCallSessionStore((s) => s.endCall);
  const toggleMute = useCallSessionStore((s) => s.toggleMute);
  const toggleVideo = useCallSessionStore((s) => s.toggleVideo);
  const flipCamera = useCallSessionStore((s) => s.flipCamera);
  const toggleScreenShare = useCallSessionStore((s) => s.toggleScreenShare);
  const stopVideoTracks = useCallSessionStore((s) => s.stopVideoTracks);
  const minimizeToFloating = useCallSessionStore((s) => s.minimizeToFloating);
  const flushOutputAudio = useCallSessionStore((s) => s.flushOutputAudio);
  const applySettingChange = useCallSessionStore((s) => s.applySettingChange);
  const keepActive = useCallSessionStore((s) => s.keepActive);
  const clearActiveMedia = useCallSessionStore((s) => s.clearActiveMedia);

  const bgUrls = getCallBgUrls();

  const [settingsOpen, setSettingsOpen] = useState(false);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);

  const isCallActive = isCallPhaseActive(phase);

  const canScreenShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  const handleCloseOrMinimize = useCallback(() => {
    if (isCallActive) {
      minimizeToFloating();
    }
    onClose();
  }, [isCallActive, minimizeToFloating, onClose]);

  useOverlayPageFrame({
    onClose: () => {
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      handleCloseOrMinimize();
    },
    isInnerLayerOpen: () => settingsOpen,
  });

  useEffect(() => {
    syncCleanUrl({ page: 'call' }, 'replace');
    introAudioController.fadeOut(400);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('call_page_open');
    } catch {
      /* ignore */
    }

    const previewEl = previewVideoRef.current;
    return () => {
      if (previewEl) {
        previewEl.srcObject = null;
      }
      try {
        audioManager.releaseBg('call_page_open');
      } catch {
        /* ignore */
      }
    };
  }, []);

  // Attach active MediaStream to self-view <video> whenever videoMode changes
  useEffect(() => {
    const el = previewVideoRef.current;
    const stream = getActiveCallVideoStream();
    if (el && stream && videoMode !== 'none') {
      el.srcObject = stream;
      void el.play().catch(() => {});
    } else if (el && videoMode === 'none') {
      el.srcObject = null;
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
    return getCallMeterSnapshot();
  }, []);

  const handleMainCallButton = useCallback(() => {
    if (!isCallActive) {
      void startCall();
    } else {
      void endCall('user');
    }
  }, [endCall, isCallActive, startCall]);

  const handleOrbActivate = useCallback(() => {
    if (!isCallActive) {
      void startCall();
    } else if (phase === 'speaking') {
      flushOutputAudio();
    }
  }, [flushOutputAudio, isCallActive, phase, startCall]);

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
      className="fixed inset-0 isolate w-full h-dvh bg-[#2c281b] text-[#f4f1e8] overflow-hidden select-none flex flex-col items-center justify-center"
      style={{
        backgroundImage: `url("${bgUrls.webp}"), url("${bgUrls.jpg}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      <picture
        aria-hidden="true"
        className="absolute inset-0 w-full h-full z-0 pointer-events-none select-none"
        style={{ transform: 'translate3d(0, 0, 0)' }}
      >
        <source srcSet={bgUrls.avif} type="image/avif" />
        <source srcSet={bgUrls.webp} type="image/webp" />
        <img
          src={bgUrls.jpg}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="w-full h-full object-cover object-center"
        />
      </picture>

      {/* Top-right Back + Optional Minimize-to-Floating controls */}
      <div className="fixed top-5 right-5 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={handleCloseOrMinimize}
          aria-label="العودة"
          className="w-11 h-11 rounded-full flex items-center justify-center bg-neutral-950/60 backdrop-blur-xl border border-amber-100/15 text-amber-50/85 hover:text-white hover:bg-neutral-900/75 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/40 cursor-pointer"
        >
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>

        {isCallActive && (
          <button
            type="button"
            data-nl-action="call.minimize"
            onClick={handleCloseOrMinimize}
            aria-label="تصغير المكالمة إلى فقاعة عائمة"
            title="تصغير إلى فقاعة عائمة"
            className="h-11 px-3 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold text-amber-50 bg-neutral-950/60 backdrop-blur-xl border border-amber-100/15 hover:bg-neutral-900/75 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/40 cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">تصغير</span>
          </button>
        )}
      </div>

      {/* Center Stage: Unified Morphing Liquid-Glass Entity */}
      <main className="relative z-10 w-full h-full pointer-events-none">
        <LiquidGlassOrb
          phase={phase}
          getMeterSnapshot={getMeterSnapshot}
          onActivate={handleOrbActivate}
          ariaLabel={isCallActive ? 'مقاطعة أو متابعة المحادثة' : 'بدء المكالمة'}
          activeMedia={activeMedia}
          onCloseMedia={clearActiveMedia}
          onEndCallForFullListen={() => {
            if (isCallActive) void endCall('user', { preserveAudioMedia: true });
          }}
        />
      </main>

      {/* Live Status Whisper, Silence Warning, Admin Diagnostics & Captions */}
      <div className="fixed bottom-[104px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 px-6 max-w-md w-full pointer-events-none">
        {activeMedia === null && (
          <p
            aria-live="polite"
            className={`max-w-sm text-xs tracking-wide transition-colors duration-300 text-center drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)] ${
              phase === 'error' ? 'text-red-300' : 'text-amber-50/80'
            }`}
          >
            {statusWhisper}
          </p>
        )}

        {isCallActive && silenceWarningSecondsLeft !== null && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-amber-100/20 bg-neutral-950/70 backdrop-blur-xl px-3.5 py-1.5 text-[11px] text-amber-50 shadow-lg">
            <span>{`صمت مطوّل — ستُغلق المكالمة خلال ${silenceWarningSecondsLeft} ث`}</span>
            <button
              type="button"
              onClick={keepActive}
              className="rounded-full bg-amber-50 text-neutral-950 px-2.5 py-0.5 text-[10.5px] font-bold hover:bg-white transition-colors cursor-pointer"
            >
              إبقاء المكالمة
            </button>
          </div>
        )}

        {phase === 'error' && isAdminUser && diagnostic && (
          <p
            dir="ltr"
            className="pointer-events-auto max-w-md break-words font-mono text-[10px] leading-relaxed text-amber-100/70 bg-neutral-950/60 backdrop-blur-md border border-amber-100/10 rounded-lg px-2.5 py-1 text-center select-text"
          >
            {`[${diagnostic.stage}] code=${diagnostic.code ?? 'n/a'}${diagnostic.reason ? ` · ${diagnostic.reason}` : ''}`}
          </p>
        )}

        {/* Optional Live Captions & Search Links (hidden by default) */}
        {settings.showCaptions && (activeCaptionText || groundingLinks.length > 0) && (
          <div className="pointer-events-auto max-w-md w-full text-center space-y-2 px-4 py-2.5 rounded-2xl bg-neutral-950/60 backdrop-blur-xl border border-amber-100/15 shadow-lg">
            {activeCaptionText && (
              <p className="text-sm leading-relaxed text-amber-50/95 line-clamp-3">
                {activeCaptionText}
              </p>
            )}
            {groundingLinks.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-amber-100/70">
                {groundingLinks.map((link, idx) => (
                  <span key={link.uri} className="inline-flex items-center gap-1.5">
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <a
                      href={link.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-white underline underline-offset-4 decoration-amber-100/35"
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
      </div>

      {/* Subtle Floating 120x160 Self-View Camera / Screen Preview */}
      {videoMode !== 'none' && (
        <div className="fixed bottom-24 right-5 z-20 w-[120px] h-[160px] rounded-2xl overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.42)] border border-amber-100/20 bg-neutral-950/75 backdrop-blur-md">
          <video
            ref={previewVideoRef}
            data-nl-call-media="true"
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
              onClick={() => void flipCamera()}
              aria-label="تبديل الكاميرا"
              className="absolute top-2 left-2 w-8 h-8 rounded-full bg-neutral-950/65 backdrop-blur-md border border-amber-100/20 text-amber-50 flex items-center justify-center shadow-sm hover:bg-neutral-900/90 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={stopVideoTracks}
            aria-label="إغلاق المعاينة المرئية"
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-neutral-950/65 backdrop-blur-md border border-amber-100/20 text-amber-50 flex items-center justify-center shadow-sm hover:bg-neutral-900/90 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tiny Floating Frosted Dark-Glass Bottom Dock & Compact Settings Popover */}
      <div
        ref={dockRef}
        className="fixed bottom-7 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center"
      >
        {settingsOpen && (
          <div
            role="dialog"
            aria-label="إعدادات المكالمة"
            className="mb-3 w-[304px] sm:w-[328px] bg-neutral-950/80 backdrop-blur-2xl border border-amber-100/15 shadow-[0_18px_48px_rgba(0,0,0,0.45)] rounded-3xl p-4 space-y-4 text-right text-amber-50"
          >
            {/* Mode Selector */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-amber-100/60 block">نمط الاستجابة</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/10 rounded-2xl">
                <button
                  type="button"
                  onClick={() =>
                    applySettingChange(
                      (prev) => ({ ...prev, model: 'gemini-4-live', extendedThinking: false }),
                      true,
                    )
                  }
                  className={`h-9 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    !settings.extendedThinking &&
                    settings.model !== 'gemini-3.8-live-extended-thinking'
                      ? 'bg-amber-50 text-neutral-950 shadow-sm'
                      : 'text-amber-50/70 hover:text-white'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>مكالمة سريعة</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applySettingChange(
                      (prev) => ({
                        ...prev,
                        model: 'gemini-4-live',
                        extendedThinking: true,
                        thinkingLevel:
                          prev.thinkingLevel === 'MINIMAL' ? 'MEDIUM' : prev.thinkingLevel,
                      }),
                      true,
                    )
                  }
                  className={`h-9 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    settings.extendedThinking ||
                    settings.model === 'gemini-3.8-live-extended-thinking'
                      ? 'bg-amber-50 text-neutral-950 shadow-sm'
                      : 'text-amber-50/70 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>تفكير عميق</span>
                </button>
              </div>
            </div>

            {/* Thinking Depth (only when Deep Thinking active) */}
            {(settings.extendedThinking ||
              settings.model === 'gemini-3.8-live-extended-thinking') && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-amber-100/60 block">عمق التفكير</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-white/10 rounded-xl">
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
                      className={`h-8 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                        settings.thinkingLevel === lvl.id
                          ? 'bg-amber-50 text-neutral-950 shadow-sm'
                          : 'text-amber-50/70 hover:text-white'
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
                className="w-full flex items-center justify-between py-1.5 text-xs text-amber-50 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-amber-100/70" aria-hidden="true" />
                  <span>بحث الويب المباشر</span>
                </span>
                <span
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    settings.googleSearch ? 'bg-amber-100 justify-start' : 'bg-white/20 justify-end'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full shadow-sm block ${
                      settings.googleSearch ? 'bg-neutral-950' : 'bg-amber-50'
                    }`}
                  />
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
                className="w-full flex items-center justify-between py-1.5 text-xs text-amber-50 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Captions className="w-4 h-4 text-amber-100/70" aria-hidden="true" />
                  <span>إظهار النص الحي</span>
                </span>
                <span
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    settings.showCaptions ? 'bg-amber-100 justify-start' : 'bg-white/20 justify-end'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full shadow-sm block ${
                      settings.showCaptions ? 'bg-neutral-950' : 'bg-amber-50'
                    }`}
                  />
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
                  className="w-full flex items-center justify-between py-1.5 text-xs text-amber-50 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-amber-100/70" aria-hidden="true" />
                    <span>شخصية مساعد NL</span>
                  </span>
                  <span
                    className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                      settings.personaMode !== false
                        ? 'bg-amber-100 justify-start'
                        : 'bg-white/20 justify-end'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full shadow-sm block ${
                        settings.personaMode !== false ? 'bg-neutral-950' : 'bg-amber-50'
                      }`}
                    />
                  </span>
                </button>
              )}

              {canScreenShare && (
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    void toggleScreenShare();
                  }}
                  className={`w-full flex items-center justify-between py-1.5 text-xs transition-colors cursor-pointer ${
                    videoMode === 'screen' ? 'text-white font-medium' : 'text-amber-50/85 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <MonitorUp className="w-4 h-4 text-amber-100/70" aria-hidden="true" />
                    <span>{videoMode === 'screen' ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}</span>
                  </span>
                  <span className="text-[11px] text-amber-100/60">
                    {videoMode === 'screen' ? 'نشط' : 'تشغيل'}
                  </span>
                </button>
              )}
            </div>

            {/* Voice Selector (10 Voices) */}
            <div className="space-y-1.5 pt-2 border-t border-amber-100/10">
              <span className="text-[11px] font-medium text-amber-100/60 block">الصوت</span>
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
                    className={`h-8 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                      settings.voiceName === v.id
                        ? 'bg-amber-50 text-neutral-950'
                        : 'bg-white/10 text-amber-50/80 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tiny Floating Dark-Glass Dock */}
        <div
          dir="ltr"
          className="bg-neutral-950/60 backdrop-blur-xl border border-amber-100/15 shadow-[0_10px_35px_rgba(0,0,0,0.35)] rounded-full px-3 py-2 flex items-center gap-2.5"
        >
          {/* Video Call Toggle */}
          <button
            type="button"
            data-nl-action="call.toggle-camera"
            onClick={() => void toggleVideo()}
            aria-label={videoMode === 'camera' ? 'إيقاف الفيديو' : 'تشغيل مكالمة فيديو'}
            aria-pressed={videoMode === 'camera'}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/40 cursor-pointer ${
              videoMode === 'camera'
                ? 'bg-amber-50 text-neutral-950'
                : 'bg-white/10 text-amber-50 hover:bg-white/20'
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
            onClick={toggleMute}
            aria-label={muted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
            aria-pressed={muted}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/40 cursor-pointer ${
              muted
                ? 'bg-amber-50 text-neutral-950'
                : 'bg-white/10 text-amber-50 hover:bg-white/20'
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
            data-nl-action={isCallActive ? 'call.end' : undefined}
            onClick={handleMainCallButton}
            aria-label={isCallActive ? 'إنهاء المكالمة' : 'بدء المكالمة'}
            className={`w-12 h-12 rounded-full flex items-center justify-center text-white shadow-md transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/50 cursor-pointer ${
              isCallActive
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : 'bg-white/15 border border-amber-100/25 hover:bg-white/25'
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
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/40 cursor-pointer ${
              settingsOpen
                ? 'bg-amber-50 text-neutral-950'
                : 'bg-white/10 text-amber-50 hover:bg-white/20'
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
