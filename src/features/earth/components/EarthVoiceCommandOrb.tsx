/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * "اسأل الكوكب" — Voice & Text AI Command Orb centered on the bottom SensorModeBar.
 * - Browser SpeechRecognition (Arabic / English) + direct text command bar
 * - 1-click handoff to /call powered by gemini-4-live
 * - Executes flyTo, layer toggles, and sensor switching immediately on the active globe
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, PhoneCall, Send, Sparkles, X } from 'lucide-react';
import { useAppActions } from '../../../context/AppContext';
import { isCallPhaseActive, useCallSessionStore } from '../../call/callSessionStore';
import { sendEarthAiCommand } from '../services/earthApiService';
import { useEarthStore } from '../store/useEarthStore';
import type { EarthAiCommandPayload } from '../types/earth.types';

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript?: string }>>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const QUICK_PROMPTS = [
  'خذني إلى الدار البيضاء وشغّل الطيران والحساس الحراري',
  'أظهر الزلازل ورادار الطقس فوق طوكيو',
  'مضيق جبل طارق مع الوضع الليلي والكابلات',
  'Fly to New York and enable satellites',
] as const;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const EarthVoiceCommandOrb: React.FC = () => {
  const { openCall } = useAppActions();
  const viewport = useEarthStore((s) => s.viewport);
  const flyTo = useEarthStore((s) => s.flyTo);
  const setLayerActive = useEarthStore((s) => s.setLayerActive);
  const setSensorMode = useEarthStore((s) => s.setSensorMode);

  const [panelOpen, setPanelOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [voiceLang, setVoiceLang] = useState<'ar-MA' | 'en-US'>('ar-MA');
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [narration, setNarration] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const speechSupported = Boolean(getSpeechRecognitionCtor());

  const showToast = useCallback((text: string, isError = false) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (isError) {
      setErrorMsg(text);
      setNarration(null);
    } else {
      setErrorMsg(null);
      setNarration(text);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setNarration(null);
      setErrorMsg(null);
      toastTimerRef.current = null;
    }, 8500);
  }, []);

  const executeCommand = useCallback(
    (cmd: EarthAiCommandPayload) => {
      if (Array.isArray(cmd.enableLayers)) {
        for (const layerId of cmd.enableLayers) {
          setLayerActive(layerId, true);
        }
      }
      if (Array.isArray(cmd.disableLayers)) {
        for (const layerId of cmd.disableLayers) {
          setLayerActive(layerId, false);
        }
      }
      if (cmd.sensor) {
        setSensorMode(cmd.sensor);
      }
      if (
        typeof cmd.lat === 'number' &&
        typeof cmd.lon === 'number' &&
        Number.isFinite(cmd.lat) &&
        Number.isFinite(cmd.lon)
      ) {
        const z = typeof cmd.zoom === 'number' && Number.isFinite(cmd.zoom) ? cmd.zoom : 10.5;
        flyTo({
          lat: cmd.lat,
          lon: cmd.lon,
          zoom: z,
          pitch: z >= 10 ? 52 : 28,
          bearing: 0,
        });
      }
      showToast(cmd.narrationAr || 'تم تنفيذ الأمر بنجاح.');
    },
    [flyTo, setLayerActive, setSensorMode, showToast],
  );

  const submitCommand = useCallback(
    async (textToRun: string) => {
      const clean = textToRun.trim();
      if (!clean) return;
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setErrorMsg(null);
      try {
        const { command } = await sendEarthAiCommand(
          clean,
          { lat: viewport.lat, lon: viewport.lon, zoom: viewport.zoom },
          ctrl.signal,
        );
        executeCommand(command);
        setPrompt('');
        setPanelOpen(false);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'تعذّر تنفيذ الأمر الذكي حالياً، حاول مرة أخرى.';
        showToast(msg, true);
      } finally {
        setLoading(false);
      }
    },
    [executeCommand, showToast, viewport.lat, viewport.lon, viewport.zoom],
  );

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already stopped recognition
    }
    recognitionRef.current = null;
    setListening(false);
  }, []);

  const toggleVoiceCapture = useCallback(() => {
    if (listening) {
      stopListening();
      return;
    }
    if (isCallPhaseActive(useCallSessionStore.getState().phase)) {
      setPanelOpen(true);
      showToast('المكالمة الصوتية نشطة حالياً — يمكنك التحدث مباشرة أو كتابة الأمر.', true);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setPanelOpen(true);
      showToast('التعرف الصوتي غير مدعوم في هذا المتصفح — يمكنك كتابة أمرك مباشرة.', true);
      return;
    }
    setPanelOpen(true);
    setErrorMsg(null);
    const rec = new Ctor();
    rec.lang = voiceLang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalTranscript = '';
    rec.onresult = (event) => {
      let merged = '';
      for (let i = 0; i < event.results.length; i += 1) {
        merged += event.results[i]?.[0]?.transcript || '';
      }
      finalTranscript = merged.trim();
      if (finalTranscript) {
        setPrompt(finalTranscript);
      }
    };
    rec.onerror = (event) => {
      setListening(false);
      recognitionRef.current = null;
      if (event.error === 'not-allowed') {
        showToast('يرجى السماح بالوصول للميكروفون لاستخدام الأوامر الصوتية.', true);
      } else if (event.error && event.error !== 'aborted' && event.error !== 'no-speech') {
        showToast('تعذّر التقاط الصوت، يمكنك كتابة الأمر مباشرة.', true);
      }
    };
    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      if (finalTranscript) {
        void submitCommand(finalTranscript);
      }
    };

    try {
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
    }
  }, [listening, showToast, stopListening, submitCommand, voiceLang]);

  useEffect(() => {
    if (panelOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [panelOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  return (
    <div className="relative flex items-center">
      {/* Narration / Error Toast floating above SensorModeBar */}
      {(narration || errorMsg) && (
        <div
          dir="rtl"
          role="status"
          className={`pointer-events-auto fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-30 flex w-[min(92vw,34rem)] -translate-x-1/2 items-start justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs shadow-2xl shadow-black/70 backdrop-blur-sm ${
            errorMsg
              ? 'border-rose-400/35 bg-rose-950/80 text-rose-100'
              : 'border-cyan-400/30 bg-slate-950/75 text-slate-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <Sparkles
              className={`mt-0.5 h-4 w-4 shrink-0 ${errorMsg ? 'text-rose-300' : 'text-cyan-300'}`}
            />
            <p className="leading-relaxed">{errorMsg || narration}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setNarration(null);
              setErrorMsg(null);
            }}
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="إغلاق الإشعار"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Command Popover Panel */}
      {panelOpen && (
        <div
          dir="rtl"
          role="dialog"
          aria-label="اسأل الكوكب"
          className="pointer-events-auto fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-30 w-[min(94vw,34rem)] -translate-x-1/2 rounded-2xl border border-cyan-400/25 bg-slate-950/75 p-3 text-slate-100 shadow-2xl shadow-black/75 backdrop-blur-sm"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-300" />
              <span className="text-xs font-semibold text-white">اسأل الكوكب</span>
              <span className="font-mono text-[10px] text-cyan-300/80">AI EARTH COMMAND</span>
            </div>
            <div className="flex items-center gap-1.5">
              {/* Language Switcher for SpeechRecognition */}
              {speechSupported && (
                <button
                  type="button"
                  onClick={() => setVoiceLang((prev) => (prev === 'ar-MA' ? 'en-US' : 'ar-MA'))}
                  className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  title="تبديل لغة الميكروفون"
                >
                  {voiceLang === 'ar-MA' ? 'AR' : 'EN'}
                </button>
              )}
              {/* 1-click handoff to /call powered by gemini-4-live */}
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  setPanelOpen(false);
                  openCall();
                }}
                className="flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25"
                title="بدء مكالمة صوتية حية"
              >
                <PhoneCall className="h-3 w-3" />
                <span>مكالمة حية</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  setPanelOpen(false);
                }}
                className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="إغلاق لوحة الأوامر"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitCommand(prompt);
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleVoiceCapture}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all sm:h-9 sm:w-9 ${
                listening
                  ? 'animate-pulse border-rose-400/60 bg-rose-500/25 text-rose-200'
                  : 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
              }`}
              title={listening ? 'إيقاف الاستماع' : 'تحدث بالأمر الصوتي'}
              aria-label={listening ? 'إيقاف الاستماع' : 'تحدث بالأمر الصوتي'}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              ref={inputRef}
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                listening
                  ? 'جاري الاستماع... تحدّث الآن'
                  : 'مثال: خذني إلى الدار البيضاء وشغّل الطيران والحساس الحراري...'
              }
              className="h-11 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-base text-white placeholder-slate-400 outline-none focus:border-cyan-400/40 sm:h-9 sm:text-xs"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="flex h-11 items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/20 px-3 text-xs font-medium text-cyan-100 transition-colors hover:bg-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-45 sm:h-9"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>تنفيذ</span>
            </button>
          </form>

          {/* Quick Suggestion Actions */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => {
                  setPrompt(q);
                  void submitCommand(q);
                }}
                className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] text-slate-300 transition-colors hover:border-cyan-400/30 hover:bg-cyan-500/10 hover:text-cyan-100 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Centered Floating Microphone / Command Orb inside SensorModeBar */}
      <button
        type="button"
        onClick={() => {
          if (listening) {
            stopListening();
          } else {
            setPanelOpen((prev) => !prev);
          }
        }}
        className={`relative flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-medium transition-all sm:min-h-0 ${
          listening
            ? 'border-rose-400/60 bg-rose-500/25 text-rose-100 shadow-[0_0_20px_rgba(244,63,94,0.4)]'
            : panelOpen || loading
              ? 'border-cyan-400/50 bg-cyan-500/25 text-cyan-100 shadow-[0_0_18px_rgba(34,211,238,0.3)]'
              : 'border-cyan-400/30 bg-gradient-to-r from-cyan-500/20 via-sky-500/20 to-indigo-500/20 text-cyan-100 hover:border-cyan-300/50 hover:from-cyan-500/30 hover:to-indigo-500/30'
        }`}
        aria-expanded={panelOpen}
        aria-label="اسأل الكوكب بالأوامر الصوتية أو النصية"
        title="اسأل الكوكب (صوت / نص / مكالمة حية)"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-200" />
        ) : listening ? (
          <MicOff className="h-3.5 w-3.5 animate-pulse text-rose-200" />
        ) : (
          <Mic className="h-3.5 w-3.5 text-cyan-200" />
        )}
        <span dir="rtl">اسأل الكوكب</span>
      </button>
    </div>
  );
};
