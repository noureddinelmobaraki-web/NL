/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * TxtToAudioPage — NL Text-to-Audio Studio (`/NL/txt-to-audio`)
 * - Single-speaker & Multi-speaker dialogue synthesis via stateless `/studio/tts`
 * - All 30 studio voices with instant cached voice sample previews + custom Voice ID (`voice_...`)
 * - Style / Direction prompt (`speech_metadata.style`) with 7 general-purpose studio presets including `غناء لحني (XD)`
 * - One-click multilingual interactive test scripts packed with acoustic tags
 * - Inline acoustic tag palette (`<short pause>`, `<breath>`, `<sigh>`, `<laugh>`, `<gasp>`, `<chuckle>`, `<cough>`)
 * - Automatic multi-chunk generation + lossless WAV stitching + in-browser MP3 conversion
 * - One-click handoff to `/NL/sub` with generated audio File + clean tag-stripped text
 * - Zero server persistence; browser localStorage caches lightweight text drafts only (never audio blobs)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioWaveform,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ScanText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  User,
  Users,
  Wand2,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { useAppContext } from '../../context/AppContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import {
  compressImageFileForOcr,
  runStudioOcrExtract,
  runStudioTextAssist,
  type StudioOcrMode,
  type TextAssistAction,
} from '../studioAssist/textAssistClient';
import { sanitizeStem } from '../sub/subtitleExporters';
import { setPendingSubHandoff } from '../sub/subHandoffStore';
import {
  DEFAULT_SPEAKERS,
  DEFAULT_TURNS,
  TTS_ACOUSTIC_TAGS,
  TTS_STYLE_PRESETS,
  TTS_TEST_SCRIPTS,
  clearTtsDraft,
  loadTtsDraft,
  saveTtsDraft,
  type TtsDialogueTurn,
  type TtsMode,
  type TtsModel,
  type TtsSpeakerConfig,
} from './ttsConstants';
import { chunkTtsScript, stripInlineAcousticTags } from './ttsAudioUtils';
import { synthesizeStudioTts } from './ttsClient';
import { TtsVoicePicker } from './components/TtsVoicePicker';
import { TtsMultiSpeakerEditor } from './components/TtsMultiSpeakerEditor';
import { TtsOutputStudioPlayer } from './components/TtsOutputStudioPlayer';

export interface TxtToAudioPageProps {
  onClose: () => void;
}

export function TxtToAudioPage({ onClose }: TxtToAudioPageProps) {
  const { openSub } = useAppContext();
  const initialDraft = useMemo(() => loadTtsDraft(), []);

  const [mode, setMode] = useState<TtsMode>(() =>
    initialDraft?.mode === 'multi' ? 'multi' : 'single',
  );
  const [model, setModel] = useState<TtsModel>(() =>
    initialDraft?.model === 'gemini-3.8-flash-lite-tts'
      ? 'gemini-3.8-flash-lite-tts'
      : 'gemini-3.8-flash-tts',
  );
  const [voice, setVoice] = useState<string>(() => initialDraft?.voice || 'Charon');
  const [customVoiceId, setCustomVoiceId] = useState<string>(
    () => initialDraft?.customVoiceId || '',
  );
  const [stylePrompt, setStylePrompt] = useState<string>(
    () => initialDraft?.stylePrompt ?? TTS_STYLE_PRESETS[0].stylePrompt,
  );
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [activeTestScriptId, setActiveTestScriptId] = useState<string | null>(null);
  const [script, setScript] = useState<string>(() => initialDraft?.script || '');
  const [autoInsertTags, setAutoInsertTags] = useState<boolean>(
    () => Boolean(initialDraft?.autoInsertTags),
  );
  const [speakers, setSpeakers] = useState<TtsSpeakerConfig[]>(() =>
    Array.isArray(initialDraft?.speakers) && initialDraft.speakers.length >= 2
      ? initialDraft.speakers
      : DEFAULT_SPEAKERS,
  );
  const [turns, setTurns] = useState<TtsDialogueTurn[]>(() =>
    Array.isArray(initialDraft?.turns) && initialDraft.turns.length > 0
      ? initialDraft.turns
      : DEFAULT_TURNS,
  );

  // Transient in-memory synthesis output (NEVER persisted)
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [outputWavBlob, setOutputWavBlob] = useState<Blob | null>(null);
  const [outputAudioUrl, setOutputAudioUrl] = useState<string | null>(null);
  const [outputChunksCount, setOutputChunksCount] = useState<number>(1);
  const [outputStem, setOutputStem] = useState<string>('nl_studio_audio');
  const [assistBusyAction, setAssistBusyAction] = useState<TextAssistAction | null>(null);
  const [isOcrBusy, setIsOcrBusy] = useState(false);
  const [ocrDiacritizedMode, setOcrDiacritizedMode] = useState<StudioOcrMode>('clean_text');
  const [undoSnapshot, setUndoSnapshot] = useState<{
    script: string;
    stylePrompt: string;
    voice: string;
  } | null>(null);

  const scriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const txtImportRef = useRef<HTMLInputElement | null>(null);
  const ocrImportRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const outputUrlRef = useRef<string | null>(null);

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Txt to Audio — استوديو تحويل النص إلى صوت | NL';
    syncCleanUrl({ page: 'txtToAudio' }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Quiet studio mode
  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('txt_to_audio_mode');
    } catch {
      /* ignore */
    }
    return () => {
      try {
        audioManager.releaseBg('txt_to_audio_mode');
      } catch {
        /* ignore */
      }
    };
  }, []);

  // Revoke audio ObjectURL and abort pending requests on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (outputUrlRef.current) {
        URL.revokeObjectURL(outputUrlRef.current);
        outputUrlRef.current = null;
      }
    };
  }, []);

  // Save lightweight text-only draft to localStorage (never audio)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveTtsDraft({
        mode,
        model,
        voice,
        customVoiceId,
        stylePrompt,
        script,
        autoInsertTags,
        speakers,
        turns,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [mode, model, voice, customVoiceId, stylePrompt, script, autoInsertTags, speakers, turns]);

  const releaseOutputAudio = useCallback(() => {
    if (outputUrlRef.current) {
      URL.revokeObjectURL(outputUrlRef.current);
      outputUrlRef.current = null;
    }
    setOutputAudioUrl(null);
    setOutputWavBlob(null);
  }, []);

  const handleApplyPreset = (presetId: string) => {
    const preset = TTS_STYLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setStylePrompt(preset.stylePrompt);
    setVoice(preset.recommendedVoice);
    setCustomVoiceId('');
    if (typeof preset.autoTagsRecommended === 'boolean') {
      setAutoInsertTags(preset.autoTagsRecommended);
    }
  };

  const handleApplyTestScript = (testId: string) => {
    const item = TTS_TEST_SCRIPTS.find((s) => s.id === testId);
    if (!item) return;
    setActiveTestScriptId(item.id);
    setScript(item.script);
  };

  const handleInsertAcousticTag = (tag: string) => {
    const el = scriptTextareaRef.current;
    if (!el) {
      setScript((prev) => (prev ? `${prev.trimEnd()} ${tag} ` : `${tag} `));
      return;
    }
    const start = el.selectionStart ?? script.length;
    const end = el.selectionEnd ?? script.length;
    const before = script.slice(0, start);
    const after = script.slice(end);
    const padLeft = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    const padRight = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
    const next = `${before}${padLeft}${tag}${padRight}${after}`;
    setScript(next);
    setActiveTestScriptId(null);
    const nextCaret = start + padLeft.length + tag.length + padRight.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const handleRunTextAssist = async (
    action: 'diacritize' | 'auto_tags' | 'invent_style',
  ) => {
    const cleanScript = script.trim();
    if (!cleanScript) {
      setErrorMessage('يرجى كتابة أو لصق النص أولاً قبل استخدام أدوات النص الذكية.');
      return;
    }
    if (assistBusyAction) return;

    setErrorMessage(null);
    setNoticeMessage(null);
    setAssistBusyAction(action);

    const prevSnapshot = {
      script,
      stylePrompt,
      voice,
    };

    try {
      const res = await runStudioTextAssist({
        action,
        text: cleanScript,
      });

      setUndoSnapshot(prevSnapshot);
      setActiveTestScriptId(null);

      if (action === 'invent_style') {
        if (res.taggedText) {
          setScript(res.taggedText);
        } else if (res.text) {
          setScript(res.text);
        }
        if (res.stylePrompt) {
          setStylePrompt(res.stylePrompt);
          setActivePresetId(null);
        }
        if (res.suggestedVoice) {
          setVoice(res.suggestedVoice);
          setCustomVoiceId('');
        }
        setNoticeMessage(
          'تم ابتكار أسلوب إلقاء مخصص وتوزيع التأثيرات الصوتية واختيار الصوت الأنسب.',
        );
      } else if (action === 'diacritize') {
        setScript(res.text);
        setNoticeMessage('تم تشكيل النص العربي بالكامل لضمان نطق دقيق وسليم.');
      } else {
        setScript(res.text);
        setNoticeMessage('تم توزيع التأثيرات والوقفات التعبيرية تلقائياً داخل النص.');
      }

      window.setTimeout(() => setNoticeMessage(null), 3200);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'تعذّر تشغيل أداة النص الذكية حالياً، يرجى المحاولة مرة أخرى.',
      );
    } finally {
      setAssistBusyAction(null);
    }
  };

  const handleUndoTextAssist = () => {
    if (!undoSnapshot) return;
    setScript(undoSnapshot.script);
    setStylePrompt(undoSnapshot.stylePrompt);
    setVoice(undoSnapshot.voice);
    setUndoSnapshot(null);
    setNoticeMessage('تم التراجع واستعادة النص السابق.');
    window.setTimeout(() => setNoticeMessage(null), 2400);
  };

  const handleImportTxt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      setScript(content);
      setActiveTestScriptId(null);
      setMode('single');
      setOutputStem(sanitizeStem(file.name));
      setNoticeMessage(`تم استيراد النص من ${file.name}`);
      window.setTimeout(() => setNoticeMessage(null), 2600);
    } catch {
      setErrorMessage('تعذّر قراءة الملف النصي.');
    }
  };

  const handleImportOcrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isOcrBusy) return;

    setErrorMessage(null);
    setNoticeMessage(null);
    setIsOcrBusy(true);

    const prevSnapshot = {
      script,
      stylePrompt,
      voice,
    };

    try {
      const compressed = await compressImageFileForOcr(file, 1600);
      const res = await runStudioOcrExtract({
        imageBase64: compressed.base64,
        mimeType: compressed.mimeType,
        mode: ocrDiacritizedMode,
      });

      setUndoSnapshot(prevSnapshot);
      setScript(res.text);
      setActiveTestScriptId(null);
      setMode('single');
      setOutputStem(sanitizeStem(file.name));
      setNoticeMessage(
        ocrDiacritizedMode === 'diacritized_ar'
          ? 'تم استخراج النص من الصورة مع التشكيل العربي بنجاح.'
          : 'تم استخراج النص من الصورة وإدراجه بنجاح.',
      );
      window.setTimeout(() => setNoticeMessage(null), 3200);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'تعذّر استخراج النص من الصورة حالياً، يرجى المحاولة مرة أخرى.',
      );
    } finally {
      setIsOcrBusy(false);
    }
  };

  const handleClearSession = () => {
    abortRef.current?.abort();
    releaseOutputAudio();
    setIsGenerating(false);
    setProgressMsg('');
    setErrorMessage(null);
    setNoticeMessage('تم تحرير الصوت المؤقت من الذاكرة.');
    window.setTimeout(() => setNoticeMessage(null), 2400);
  };

  const handleClearLocalDraft = () => {
    clearTtsDraft();
    releaseOutputAudio();
    setScript('');
    setActiveTestScriptId(null);
    setStylePrompt(TTS_STYLE_PRESETS[0].stylePrompt);
    setActivePresetId(null);
    setVoice('Charon');
    setCustomVoiceId('');
    setAutoInsertTags(false);
    setSpeakers(DEFAULT_SPEAKERS);
    setTurns(DEFAULT_TURNS);
    setNoticeMessage('تم مسح المسودة المحلية من المتصفح.');
    window.setTimeout(() => setNoticeMessage(null), 2400);
  };

  const handleGenerate = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setErrorMessage(null);
    setProgressMsg('جاري تجهيز وتوليد التسجيل الصوتي...');

    try {
      const res = await synthesizeStudioTts({
        mode,
        model,
        voice,
        customVoiceId,
        stylePrompt,
        script,
        autoInsertTags,
        speakers,
        turns,
        signal: controller.signal,
        onProgress: (ev) => setProgressMsg(ev.message),
      });
      if (controller.signal.aborted) return;

      releaseOutputAudio();
      const url = URL.createObjectURL(res.wavBlob);
      outputUrlRef.current = url;
      setOutputWavBlob(res.wavBlob);
      setOutputAudioUrl(url);
      setOutputChunksCount(res.chunksCount);

      const firstSnippet =
        mode === 'multi'
          ? turns[0]?.text || 'dialogue'
          : stripInlineAcousticTags(script).split('\n')[0] || 'nl_audio';
      setOutputStem(sanitizeStem(firstSnippet.slice(0, 42)) || 'nl_studio_audio');
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMessage(
        err instanceof Error ? err.message : 'تعذّر توليد الصوت حالياً. أعد المحاولة.',
      );
    } finally {
      setIsGenerating(false);
      setProgressMsg('');
    }
  };

  const handleSendToSub = () => {
    if (!outputWavBlob) return;
    const rawLyrics =
      mode === 'multi'
        ? turns.map((t) => t.text).filter(Boolean).join('\n')
        : script;
    const cleanLyrics = stripInlineAcousticTags(rawLyrics);
    const audioFile = new File([outputWavBlob], `${outputStem}.wav`, {
      type: 'audio/wav',
    });
    setPendingSubHandoff({
      file: audioFile,
      lyrics: cleanLyrics,
      stem: outputStem,
    });
    openSub();
  };

  const estimatedChunks = useMemo(() => {
    if (mode === 'multi') return 1;
    return Math.max(1, chunkTtsScript(script, 1850).length);
  }, [mode, script]);

  const charCount = useMemo(() => {
    if (mode === 'multi') {
      return turns.reduce((sum, t) => sum + t.text.length, 0);
    }
    return script.length;
  }, [mode, script, turns]);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[8500] overflow-y-auto bg-[#070b14] text-slate-100 selection:bg-violet-500/30 selection:text-white"
      style={{ fontFamily: "'Cairo', 'Readex Pro', system-ui, sans-serif" }}
    >
      {/* Subtle atmospheric dark liquid-glass backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 right-1/4 w-[520px] h-[520px] rounded-full bg-violet-500/[0.08] blur-[130px]" />
        <div className="absolute bottom-0 left-1/5 w-[460px] h-[460px] rounded-full bg-sky-500/[0.07] blur-[130px]" />
      </div>

      {/* Top Studio Header */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#070b14]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>الرئيسية</span>
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <AudioWaveform className="w-5 h-5 text-violet-400 shrink-0" />
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                Txt to Audio — استوديو تحويل النص إلى صوت
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>توليد فوري بدون تخزين على السيرفر</span>
            </div>

            <button
              type="button"
              onClick={handleClearSession}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
              title="حذف الصوت الناتج من الذاكرة المؤقتة"
            >
              <RefreshCw className="w-3.5 h-3.5 text-violet-400" />
              <span className="hidden sm:inline">تنظيف الجلسة</span>
            </button>

            <button
              type="button"
              onClick={handleClearLocalDraft}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-rose-400/20 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-200 transition-colors whitespace-nowrap cursor-pointer"
              title="مسح المسودة النصية من المتصفح"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">مسح المسودة</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 flex flex-col gap-6">
        {noticeMessage && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/30 bg-rose-500/15 px-4 py-3 text-sm text-rose-100 flex items-center justify-between gap-3"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs text-rose-200 hover:text-white underline shrink-0 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}

        {/* Top Row: Mode + Quality/Speed Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column (7 cols): Script / Dialogue + Test Scripts + Inline Acoustic Tags */}
          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Single vs Multi-Speaker Switch */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950/80 border border-white/10">
                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'single'
                      ? 'bg-violet-500/25 text-violet-100 border border-violet-400/45'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>متحدث واحد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('multi')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'multi'
                      ? 'bg-violet-500/25 text-violet-100 border border-violet-400/45'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>حوار بين متحدثين</span>
                </button>
              </div>

              {/* Clean Arabic Quality / Speed Selector */}
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-950/80 border border-white/10">
                <button
                  type="button"
                  onClick={() => setModel('gemini-3.8-flash-tts')}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    model === 'gemini-3.8-flash-tts'
                      ? 'bg-violet-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  النسخة الأدق (أعلى جودة)
                </button>
                <button
                  type="button"
                  onClick={() => setModel('gemini-3.8-flash-lite-tts')}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    model === 'gemini-3.8-flash-lite-tts'
                      ? 'bg-violet-400 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  النسخة السريعة (استجابة فورية)
                </button>
              </div>
            </div>

            {mode === 'single' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
                    <FileText className="w-4 h-4 text-violet-400 shrink-0" />
                    <span>النص (عربي / إنجليزي / متعدد اللغات)</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={txtImportRef}
                      type="file"
                      accept=".txt,text/plain"
                      onChange={handleImportTxt}
                      className="hidden"
                    />
                    <input
                      ref={ocrImportRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImportOcrImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => txtImportRef.current?.click()}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-slate-200 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-violet-400" />
                      <span>استيراد .txt</span>
                    </button>

                    <button
                      type="button"
                      disabled={isOcrBusy}
                      onClick={() => {
                        setOcrDiacritizedMode('clean_text');
                        ocrImportRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-slate-200 cursor-pointer disabled:opacity-50"
                      title="استخراج النص من أي صورة أو صفحة كتاب أو لقطة شاشة"
                    >
                      {isOcrBusy && ocrDiacritizedMode === 'clean_text' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
                      ) : (
                        <ScanText className="w-3.5 h-3.5 text-violet-400" />
                      )}
                      <span>استخراج نص من صورة</span>
                    </button>

                    <button
                      type="button"
                      disabled={isOcrBusy}
                      onClick={() => {
                        setOcrDiacritizedMode('diacritized_ar');
                        ocrImportRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/30 text-xs font-semibold text-violet-100 cursor-pointer disabled:opacity-50"
                      title="استخراج النص من الصورة مع تشكيل عربي كامل جاهز للنطق الصوتي"
                    >
                      {isOcrBusy && ocrDiacritizedMode === 'diacritized_ar' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-300" />
                      ) : (
                        <ScanText className="w-3.5 h-3.5 text-violet-300" />
                      )}
                      <span>استخراج مع تشكيل عربي</span>
                    </button>
                  </div>
                </div>

                {/* One-Click Multilingual Interactive Test Scripts Bar */}
                <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-300 ml-1">
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                    <span>نصوص تجريبية جاهزة بالتأثيرات:</span>
                  </span>
                  {TTS_TEST_SCRIPTS.map((item) => {
                    const isActive = activeTestScriptId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleApplyTestScript(item.id)}
                        className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? 'border-violet-400/70 bg-violet-500/25 text-white'
                            : 'border-white/10 bg-slate-900/90 hover:border-violet-400/40 text-slate-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {/* Inline Acoustic Tag Palette */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 ml-1">إدراج وسم صوتي:</span>
                  {TTS_ACOUSTIC_TAGS.map((item) => (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() => handleInsertAcousticTag(item.tag)}
                      title={`إدراج ${item.tag} في موضع المؤشر`}
                      className="inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-slate-950/80 hover:bg-violet-500/20 border border-white/10 hover:border-violet-400/40 text-[11px] text-slate-200 cursor-pointer transition-colors"
                    >
                      <span className="font-mono text-violet-300" dir="ltr">
                        {item.tag}
                      </span>
                      <span className="text-slate-400 hidden sm:inline">· {item.label}</span>
                    </button>
                  ))}
                </div>

                {/* Smart Arabic Diacritizer, Auto Acoustic-Tag Distributor & Creative Style Inventor Toolbar */}
                <div className="rounded-xl border border-violet-400/25 bg-slate-950/75 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-violet-300 ml-1">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>أدوات النص الذكية:</span>
                    </span>

                    <button
                      type="button"
                      disabled={Boolean(assistBusyAction) || !script.trim()}
                      onClick={() => void handleRunTextAssist('diacritize')}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-white/10 bg-slate-900 hover:border-violet-400/50 hover:bg-violet-500/20 disabled:opacity-40 text-[11px] font-semibold text-slate-100 transition-colors cursor-pointer"
                    >
                      {assistBusyAction === 'diacritize' ? (
                        <Loader2 className="w-3 h-3 animate-spin text-violet-300" />
                      ) : (
                        <Wand2 className="w-3 h-3 text-violet-300" />
                      )}
                      <span>تشكيل النص العربي</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(assistBusyAction) || !script.trim()}
                      onClick={() => void handleRunTextAssist('auto_tags')}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-white/10 bg-slate-900 hover:border-violet-400/50 hover:bg-violet-500/20 disabled:opacity-40 text-[11px] font-semibold text-slate-100 transition-colors cursor-pointer"
                    >
                      {assistBusyAction === 'auto_tags' ? (
                        <Loader2 className="w-3 h-3 animate-spin text-violet-300" />
                      ) : (
                        <AudioWaveform className="w-3 h-3 text-violet-300" />
                      )}
                      <span>توزيع التأثيرات تلقائياً</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(assistBusyAction) || !script.trim()}
                      onClick={() => void handleRunTextAssist('invent_style')}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-violet-400/35 bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-40 text-[11px] font-semibold text-violet-100 transition-colors cursor-pointer"
                    >
                      {assistBusyAction === 'invent_style' ? (
                        <Loader2 className="w-3 h-3 animate-spin text-violet-200" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-violet-200" />
                      )}
                      <span>ابتكار أسلوب وتأثيرات جديدة</span>
                    </button>
                  </div>

                  {undoSnapshot && (
                    <button
                      type="button"
                      onClick={handleUndoTextAssist}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>تراجع</span>
                    </button>
                  )}
                </div>

                <textarea
                  ref={scriptTextareaRef}
                  rows={9}
                  dir="auto"
                  value={script}
                  onChange={(e) => {
                    setScript(e.target.value);
                    setActiveTestScriptId(null);
                  }}
                  placeholder="اكتب أو الصق النص العربي أو الإنجليزي هنا... النصوص الطويلة تُقسَّم وتُدمَج تلقائياً في ملف WAV واحد سلس."
                  className="w-full min-h-[210px] rounded-xl border border-white/10 bg-slate-950/75 p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-400/70 resize-y"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoInsertTags}
                      onChange={(e) => setAutoInsertTags(e.target.checked)}
                      className="accent-violet-400 w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>إدراج وقفات وأنفاس تلقائية خفيفة بين الأسطر (&lt;short pause&gt; / &lt;breath&gt;)</span>
                  </label>
                  <span className="font-mono tabular-nums" dir="ltr">
                    {charCount} chars{estimatedChunks > 1 ? ` · ${estimatedChunks} chunks` : ''}
                  </span>
                </div>
              </>
            ) : (
              <TtsMultiSpeakerEditor
                speakers={speakers}
                turns={turns}
                onChangeSpeakers={setSpeakers}
                onChangeTurns={setTurns}
              />
            )}
          </div>

          {/* Right Column (5 cols): Style Presets + Voice Picker */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {/* Style / Direction Prompt & 7 Pro Presets */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
                  <SlidersHorizontal className="w-4 h-4 text-violet-400 shrink-0" />
                  <span>التوجيه الصوتي والأنماط الجاهزة</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-400" dir="ltr">
                  {stylePrompt.length}/600
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TTS_STYLE_PRESETS.map((preset) => {
                  const isActive = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset.id)}
                      title={preset.description}
                      className={`h-8 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'border-violet-400/70 bg-violet-500/25 text-white'
                          : 'border-white/10 bg-slate-950/75 hover:border-violet-400/40 text-slate-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <textarea
                rows={4}
                maxLength={600}
                dir="auto"
                value={stylePrompt}
                onChange={(e) => {
                  setStylePrompt(e.target.value);
                  setActivePresetId(null);
                }}
                placeholder="اكتب وصف الأداء أو النبرة المطلوبة (يُطبَّق كموجه أسلوب صوتي ولن يُقرأ بصوت عالٍ)..."
                className="w-full rounded-xl border border-white/10 bg-slate-950/75 p-3 text-xs leading-relaxed text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-violet-400/60 resize-y"
              />
            </div>

            {/* 30 Studio Voices Picker (Single Speaker Mode) */}
            {mode === 'single' && (
              <div className="rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl p-5">
                <TtsVoicePicker
                  selectedVoice={voice}
                  customVoiceId={customVoiceId}
                  onSelectVoice={setVoice}
                  onChangeCustomVoiceId={setCustomVoiceId}
                />
              </div>
            )}
          </div>
        </div>

        {/* Primary Generate CTA Bar */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/70 backdrop-blur-xl p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-bold text-white">
              توليد التسجيل الصوتي الفوري بجودة استوديو
            </span>
            <span className="text-xs text-slate-400">
              {progressMsg ||
                'ينتج صوت WAV نقي 24kHz مع إمكانية التحويل الفوري إلى MP3 والإرسال المباشر إلى Sub للمحاذاة.'}
            </span>
          </div>

          <button
            type="button"
            disabled={isGenerating || (mode === 'single' ? !script.trim() : turns.every((t) => !t.text.trim()))}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-violet-400 hover:bg-violet-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري توليد الصوت...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>توليد الصوت</span>
              </>
            )}
          </button>
        </div>

        {/* Output Studio Player & One-Click Sub Handoff */}
        {outputWavBlob && outputAudioUrl && (
          <TtsOutputStudioPlayer
            wavBlob={outputWavBlob}
            audioUrl={outputAudioUrl}
            chunksCount={outputChunksCount}
            stem={outputStem}
            onSendToSub={handleSendToSub}
          />
        )}
      </main>
    </div>
  );
}

export default TxtToAudioPage;
