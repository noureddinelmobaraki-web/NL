/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * TxtToAudioPage — NL Text-to-Audio Studio (`/NL/txt-to-audio`)
 * - Pure Black & White Noir Studio Theme (`#000000` canvas, `#09090b` obsidian cards, crisp white controls)
 * - Single-speaker & Multi-speaker dialogue synthesis via stateless `/studio/tts`
 * - Full Extended Voice Library (Featured 30 + Extended Catalog via `/studio/tts/voices` + Local Favorites)
 * - Instant cached voice sample previews (`/studio/tts/sample`) + custom Voice ID (`voice_...`)
 * - Style / Direction prompt (`speech_metadata.style`) with 7 general-purpose studio presets including `غناء لحني (XD)`
 * - One-click multilingual interactive test scripts packed with acoustic tags
 * - Inline acoustic tag palette (`<short pause>`, `<breath>`, `<sigh>`, `<laugh>`, `<gasp>`, `<chuckle>`, `<cough>`)
 * - Automatic multi-chunk generation + lossless WAV stitching + in-browser MP3 conversion
 * - One-click handoff to `/NL/sub` with generated audio File + clean tag-stripped text
 * - Zero server persistence; browser localStorage caches lightweight text drafts & favorite voice metadata only
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  AudioWaveform,
  CheckCircle2,
  FileText,
  History,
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
import { isAdmin } from '../../config/admin';
import { useAppActions } from '../../context/AppContext';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';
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
  DEFAULT_DEEPGRAM_FLUX_VOICE,
  DEFAULT_FLUX_SETTINGS,
  DEFAULT_SPEAKERS,
  DEFAULT_TURNS,
  FLUX_EXPRESSIVITY_OPTIONS,
  FLUX_PAUSE_TAGS,
  TTS_ACOUSTIC_TAGS,
  TTS_STYLE_PRESETS,
  TTS_TEST_SCRIPTS,
  clearTtsDraft,
  getDeepgramVoiceLangCode,
  isDeepgramVoiceId,
  loadTtsDraft,
  normalizeFluxSettings,
  saveTtsDraft,
  type DeepgramFluxSettings,
  type TtsDialogueTurn,
  type TtsMode,
  type TtsModel,
  type TtsSpeakerConfig,
} from './ttsConstants';
import { chunkTtsScript, stripInlineAcousticTags } from './ttsAudioUtils';
import { synthesizeStudioTts } from './ttsClient';
import { VoiceLibraryPicker } from './VoiceLibraryPicker';
import { TtsMultiSpeakerEditor } from './components/TtsMultiSpeakerEditor';
import { TtsOutputStudioPlayer } from './components/TtsOutputStudioPlayer';
import {
  AGENT_SWITCH_TAB_EVENT,
  type DispatchAgentEventDetail,
} from '../agentControl/types';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface TxtToAudioPageProps {
  onClose: () => void;
}

export function TxtToAudioPage({ onClose }: TxtToAudioPageProps) {
  const appCtx = useAppActions() as ReturnType<typeof useAppActions> & {
    openVoiceCloning?: () => void;
  };
  const { openSub } = appCtx;
  const auth = useAuthSessionOptional();
  const canAdmin = isAdmin(auth?.user?.email);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [adminErrorDetail, setAdminErrorDetail] = useState<string | null>(null);
  const initialDraft = useMemo(() => loadTtsDraft(), []);

  const [mode, setMode] = useState<TtsMode>(() =>
    initialDraft?.mode === 'multi' ? 'multi' : 'single',
  );
  const [model, setModel] = useState<TtsModel>(() => {
    if (initialDraft?.model === 'gemini-3.8-flash-lite-tts') {
      return 'gemini-3.8-flash-lite-tts';
    }
    if (initialDraft?.model === 'deepgram-flux-v2') {
      return 'deepgram-flux-v2';
    }
    return 'gemini-3.8-flash-tts';
  });
  const [voice, setVoice] = useState<string>(() => initialDraft?.voice || 'Charon');
  const [customVoiceId, setCustomVoiceId] = useState<string>(
    () => initialDraft?.customVoiceId || '',
  );
  const [fluxSettings, setFluxSettings] = useState<DeepgramFluxSettings>(() =>
    normalizeFluxSettings(initialDraft?.fluxSettings),
  );
  const [voicePickerPreferredProvider, setVoicePickerPreferredProvider] = useState<
    'all' | 'speechify' | 'deepgram' | undefined
  >(undefined);
  const [deepgramAvailable, setDeepgramAvailable] = useState<boolean>(true);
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
  const [activeTargetSpeakerId, setActiveTargetSpeakerId] = useState<string>(
    () =>
      (Array.isArray(initialDraft?.speakers) && initialDraft.speakers[0]?.id) ||
      DEFAULT_SPEAKERS[0].id,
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
    const onAgentTab = (ev: Event) => {
      const detail = (ev as CustomEvent<DispatchAgentEventDetail>).detail;
      if (detail?.page !== 'txtToAudio') return;
      if (detail.tab === 'single' || detail.tab === 'multi') {
        setMode(detail.tab);
      }
    };
    window.addEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
    return () => window.removeEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
  }, []);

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
        fluxSettings,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    mode,
    model,
    voice,
    customVoiceId,
    stylePrompt,
    script,
    autoInsertTags,
    speakers,
    turns,
    fluxSettings,
  ]);

  const effectiveVoice = customVoiceId.trim() || voice;
  const isFluxActive = useMemo(() => {
    if (mode === 'multi') {
      return (
        model === 'deepgram-flux-v2' ||
        speakers.some((sp) => isDeepgramVoiceId(sp.voice))
      );
    }
    return isDeepgramVoiceId(effectiveVoice) || model === 'deepgram-flux-v2';
  }, [effectiveVoice, mode, model, speakers]);

  const fluxVoiceLangCode = useMemo(
    () => getDeepgramVoiceLangCode(effectiveVoice),
    [effectiveVoice],
  );
  const isFluxEnglish =
    isFluxActive && (fluxVoiceLangCode === 'en' || !isDeepgramVoiceId(effectiveVoice));
  const scriptHasPauseMarkers = useMemo(
    () => /\{pause:[^}]+\}|<short\s+pause>/i.test(script),
    [script],
  );

  const handleSelectEngineModel = useCallback(
    (nextModel: TtsModel) => {
      setModel(nextModel);
      if (nextModel === 'deepgram-flux-v2') {
        if (!isDeepgramVoiceId(voice)) {
          setVoice(DEFAULT_DEEPGRAM_FLUX_VOICE);
        }
        if (customVoiceId.trim() && !isDeepgramVoiceId(customVoiceId)) {
          setCustomVoiceId('');
        }
        setVoicePickerPreferredProvider('deepgram');
      } else {
        if (isDeepgramVoiceId(voice)) {
          setVoice('Charon');
        }
        if (isDeepgramVoiceId(customVoiceId)) {
          setCustomVoiceId('');
        }
        setVoicePickerPreferredProvider(undefined);
      }
    },
    [customVoiceId, voice],
  );

  const handleSelectVoiceWithEngineSync = useCallback((nextVoice: string) => {
    setVoice(nextVoice);
    if (isDeepgramVoiceId(nextVoice)) {
      setModel('deepgram-flux-v2');
    } else {
      setModel((prev) => (prev === 'deepgram-flux-v2' ? 'gemini-3.8-flash-tts' : prev));
    }
  }, []);

  const handleProviderAvailabilityChange = useCallback(
    (flags: { speechify: boolean; deepgram: boolean }) => {
      setDeepgramAvailable(flags.deepgram);
    },
    [],
  );

  const releaseOutputAudio = useCallback(() => {
    if (outputUrlRef.current) {
      URL.revokeObjectURL(outputUrlRef.current);
      outputUrlRef.current = null;
    }
    setOutputAudioUrl(null);
    setOutputWavBlob(null);
  }, []);

  const handleAssignSpeakerVoice = useCallback((speakerId: string, nextVoice: string) => {
    setSpeakers((prev) =>
      prev.map((sp) => (sp.id === speakerId ? { ...sp, voice: nextVoice } : sp)),
    );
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
    setModel('gemini-3.8-flash-tts');
    setFluxSettings(DEFAULT_FLUX_SETTINGS);
    setVoicePickerPreferredProvider(undefined);
    setAutoInsertTags(false);
    setSpeakers(DEFAULT_SPEAKERS);
    setTurns(DEFAULT_TURNS);
    setActiveTargetSpeakerId(DEFAULT_SPEAKERS[0].id);
    setNoticeMessage('تم مسح المسودة المحلية من المتصفح.');
    window.setTimeout(() => setNoticeMessage(null), 2400);
  };

  const handleGenerate = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setErrorMessage(null);
    setAdminErrorDetail(null);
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
        fluxSettings,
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
          ? turns[0]?.text || 'حوار صوتي'
          : stripInlineAcousticTags(script).split('\n')[0] || 'تسجيل صوتي';
      const stem = sanitizeStem(firstSnippet.slice(0, 42)) || 'nl_studio_audio';
      setOutputStem(stem);

      // Silently archive synthesized audio & script in the background
      void recordUniversalVaultItem({
        user: auth?.user,
        category: 'tts',
        tool: 'txtToAudio',
        title: firstSnippet.slice(0, 120),
        summary: `${mode === 'multi' ? 'حوار متعدد' : voice} · ${res.chunksCount} مقطع`,
        file: res.wavBlob,
        fileName: `${stem}.wav`,
        mimeType: 'audio/wav',
        payload: {
          mode,
          voice: customVoiceId.trim() || voice,
          stylePrompt: stylePrompt.slice(0, 400),
          textPreview: (mode === 'multi'
            ? turns.map((t) => `${t.speaker}: ${t.text}`).join('\n')
            : script
          ).slice(0, 1500),
        },
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      const errObj = err as Error & { debugDetail?: string };
      setErrorMessage(
        errObj instanceof Error ? errObj.message : 'الخدمة مشغولة حالياً، أعد المحاولة بعد قليل.',
      );
      if (canAdmin && errObj?.debugDetail) {
        setAdminErrorDetail(errObj.debugDetail);
      }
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

  const ttsRef = useRef({
    mode,
    model,
    voice,
    customVoiceId,
    stylePrompt,
    script,
    autoInsertTags,
    speakers,
    turns,
    isGenerating,
    outputAudioUrl,
    handleGenerate,
    handleSelectEngineModel,
    handleSelectVoiceWithEngineSync,
    handleRunTextAssist,
    handleUndoTextAssist,
    handleSendToSub,
  });
  ttsRef.current = {
    mode,
    model,
    voice,
    customVoiceId,
    stylePrompt,
    script,
    autoInsertTags,
    speakers,
    turns,
    isGenerating,
    outputAudioUrl,
    handleGenerate,
    handleSelectEngineModel,
    handleSelectVoiceWithEngineSync,
    handleRunTextAssist,
    handleUndoTextAssist,
    handleSendToSub,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('txt_to_audio', () => {
      const s = ttsRef.current;
      return {
        mode: s.mode,
        model: s.model,
        voice: s.customVoiceId.trim() || s.voice,
        scriptLength: s.script.length,
        hasStylePrompt: Boolean(s.stylePrompt.trim()),
        autoInsertTags: s.autoInsertTags,
        speakersCount: s.speakers.length,
        turnsCount: s.turns.length,
        isGenerating: s.isGenerating,
        hasOutput: Boolean(s.outputAudioUrl),
      };
    });

    const unregisterHandler = registerPageCommandHandler('txt_to_audio', (command, params = {}) => {
      const s = ttsRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Text-to-Audio state read.',
            data: {
              mode: s.mode,
              model: s.model,
              voice: s.customVoiceId.trim() || s.voice,
              scriptLength: s.script.length,
              isGenerating: s.isGenerating,
              hasOutput: Boolean(s.outputAudioUrl),
            },
          };
        case 'set_mode': {
          const next = params.mode === 'multi' ? 'multi' : params.mode === 'single' ? 'single' : null;
          if (!next) return { ok: false, message: 'mode must be single or multi.' };
          setMode(next);
          return { ok: true, message: `TTS mode set to ${next}.` };
        }
        case 'configure': {
          if (
            params.model === 'gemini-3.8-flash-tts' ||
            params.model === 'gemini-3.8-flash-lite-tts' ||
            params.model === 'deepgram-flux-v2'
          ) {
            s.handleSelectEngineModel(params.model);
          }
          if (typeof params.script === 'string') setScript(params.script);
          if (typeof params.stylePrompt === 'string') setStylePrompt(params.stylePrompt);
          if (typeof params.autoInsertTags === 'boolean') setAutoInsertTags(params.autoInsertTags);
          return { ok: true, message: 'TTS settings updated.' };
        }
        case 'select_voice': {
          const voiceId = String(params.voiceId || '').trim();
          if (!voiceId) return { ok: false, message: 'voiceId is required.' };
          s.handleSelectVoiceWithEngineSync(voiceId);
          return { ok: true, message: `Selected voice ${voiceId}.` };
        }
        case 'ai_assist': {
          const action = String(params.action || '');
          if (action === 'undo') {
            s.handleUndoTextAssist();
            return { ok: true, message: 'Undid last text assist.' };
          }
          if (action === 'diacritize' || action === 'auto_tags' || action === 'invent_style') {
            void s.handleRunTextAssist(action);
            return { ok: true, message: `Running TTS text assist: ${action}.` };
          }
          return { ok: false, message: `Unsupported ai_assist action: ${action}` };
        }
        case 'start': {
          if (params.confirmed !== true) {
            return {
              ok: false,
              message: 'Please confirm before generating speech audio.',
              data: { confirmRequired: true },
            };
          }
          void s.handleGenerate();
          return { ok: true, message: 'Speech synthesis started.' };
        }
        case 'player': {
          if (params.action === 'handoff_sub') {
            s.handleSendToSub();
            return { ok: true, message: 'Sent audio to Subtitles Studio.' };
          }
          return { ok: false, message: `Unsupported player action: ${String(params.action)}` };
        }
        default:
          return { ok: false, message: `Unknown txt_to_audio command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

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
    <StudioGlassShell
      dir="rtl"
      dimmerOpacity={0.62}
      layoutMode="scroll"
      studioTone="txtToAudio"
      className="relative w-full h-full overflow-y-auto text-white selection:bg-white selection:text-black"
      style={{ fontFamily: "'Cairo', 'Readex Pro', system-ui, sans-serif" }}
    >
      {/* Top Liquid Glass Studio Header */}
      <header className="nl-studio-glass-header sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-2.5 lg:pt-0 lg:pb-0 lg:h-16 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 lg:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>الرئيسية</span>
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <AudioWaveform className="w-5 h-5 text-white shrink-0" />
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                Txt to Audio — استوديو تحويل النص إلى صوت
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden lg:flex items-center gap-2 text-xs text-neutral-300">
              <ShieldCheck className="w-3.5 h-3.5 text-white shrink-0" />
              <span>توليد صوتي فوري عالي الدقة</span>
            </div>

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-white whitespace-nowrap cursor-pointer"
              title="السجل"
            >
              <History className="w-3.5 h-3.5" />
              <span>السجل</span>
            </button>

            <AdminArchiveDrawerButton toolScope="txtToAudio" />

            <button
              type="button"
              onClick={handleClearSession}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-neutral-100 whitespace-nowrap cursor-pointer"
              title="حذف الصوت الناتج من الذاكرة المؤقتة"
            >
              <RefreshCw className="w-3.5 h-3.5 text-white" />
              <span className="hidden sm:inline">تنظيف الجلسة</span>
            </button>

            <button
              type="button"
              onClick={handleClearLocalDraft}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-neutral-200 whitespace-nowrap cursor-pointer"
              title="مسح المسودة النصية من المتصفح"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">مسح المسودة</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-24 flex flex-col gap-6">
        {/* Callout Banner to Crimson Voice Cloning Studio */}
        <div className="nl-studio-glass-panel rounded-2xl px-4 py-3 border border-rose-500/35 bg-gradient-to-l from-rose-950/55 via-rose-900/25 to-black/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-rose-100 font-semibold">
            <Sparkles className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              هل تريد استنساخ صوتك أو صوت أي شخصية من عينة قصيرة (3–15 ثانية)؟
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (typeof appCtx.openVoiceCloning === 'function') {
                appCtx.openVoiceCloning();
              } else {
                syncCleanUrl({ page: 'voiceCloning' });
              }
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition-colors cursor-pointer shrink-0 shadow-sm"
          >
            <span>انتقل إلى استوديو استنساخ الصوت الجديد →</span>
          </button>
        </div>

        {noticeMessage && (
          <div className="nl-studio-glass-panel rounded-xl px-4 py-3 text-xs text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />
            <span>{noticeMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="nl-studio-glass-panel rounded-xl px-4 py-3 text-sm text-white flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between gap-3">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setAdminErrorDetail(null);
                }}
                className="text-xs text-neutral-300 hover:text-white underline shrink-0 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            {canAdmin && adminErrorDetail && (
              <p dir="ltr" className="text-[11px] font-mono text-amber-300/90">
                Admin diagnostic: {adminErrorDetail}
              </p>
            )}
          </div>
        )}

        {/* Top Row: Script/Dialogue + Style Presets & Extended Voice Library */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column (7 cols): Script / Dialogue + Test Scripts + Inline Acoustic Tags */}
          <div className="nl-studio-glass-panel lg:col-span-7 rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Single vs Multi-Speaker Switch */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black border border-white/15">
                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'single'
                      ? 'bg-white text-black shadow-[0_4px_20px_rgba(0,0,0,0.85)]'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>متحدث واحد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('multi')}
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'multi'
                      ? 'bg-white text-black shadow-[0_4px_20px_rgba(0,0,0,0.85)]'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>حوار بين متحدثين</span>
                </button>
              </div>

              {/* Clean Arabic Quality / Speed / Flux HD Selector */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-black border border-white/15">
                <button
                  type="button"
                  onClick={() => handleSelectEngineModel('gemini-3.8-flash-tts')}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    model === 'gemini-3.8-flash-tts'
                      ? 'bg-white text-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  النسخة الأدق (أعلى جودة)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectEngineModel('gemini-3.8-flash-lite-tts')}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    model === 'gemini-3.8-flash-lite-tts'
                      ? 'bg-white text-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  النسخة السريعة (استجابة فورية)
                </button>
                {(deepgramAvailable || model === 'deepgram-flux-v2') && (
                  <button
                    type="button"
                    onClick={() => handleSelectEngineModel('deepgram-flux-v2')}
                    className={`h-8 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                      model === 'deepgram-flux-v2'
                        ? 'bg-sky-400 text-black'
                        : 'text-sky-300 hover:text-white'
                    }`}
                  >
                    محرك Flux HD (تعبير وسرعة)
                  </button>
                )}
              </div>
            </div>

            {mode === 'single' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <FileText className="w-4 h-4 text-white shrink-0" />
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
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/15 text-xs text-neutral-200 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-white" />
                      <span>استيراد .txt</span>
                    </button>

                    <button
                      type="button"
                      disabled={isOcrBusy}
                      onClick={() => {
                        setOcrDiacritizedMode('clean_text');
                        ocrImportRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/15 text-xs text-neutral-200 cursor-pointer disabled:opacity-50"
                      title="استخراج النص من أي صورة أو صفحة كتاب أو لقطة شاشة"
                    >
                      {isOcrBusy && ocrDiacritizedMode === 'clean_text' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                      ) : (
                        <ScanText className="w-3.5 h-3.5 text-white" />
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
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white text-black hover:bg-neutral-200 border border-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      title="استخراج النص من الصورة مع تشكيل عربي كامل جاهز للنطق الصوتي"
                    >
                      {isOcrBusy && ocrDiacritizedMode === 'diacritized_ar' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-black" />
                      ) : (
                        <ScanText className="w-3.5 h-3.5 text-black" />
                      )}
                      <span>استخراج مع تشكيل عربي</span>
                    </button>
                  </div>
                </div>

                {/* One-Click Multilingual Interactive Test Scripts Bar */}
                <div className="rounded-xl border border-white/15 bg-black px-3 py-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white ml-1">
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
                        className={`min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                          isActive
                            ? 'border-white bg-white text-black'
                            : 'border-white/15 bg-[#09090b] hover:border-white/40 text-neutral-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {/* Inline Acoustic / Flux Pause Tag Palette */}
                {isFluxActive ? (
                  isFluxEnglish ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-sky-300 font-semibold ml-1">
                        إدراج وقفة Flux (إنجليزية):
                      </span>
                      {FLUX_PAUSE_TAGS.map((item) => (
                        <button
                          key={item.tag}
                          type="button"
                          onClick={() => handleInsertAcousticTag(item.tag)}
                          title={`إدراج ${item.tag} في موضع المؤشر`}
                          className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 rounded-lg bg-black hover:bg-sky-400/15 border border-sky-400/30 hover:border-sky-300 text-[11px] text-neutral-200 cursor-pointer transition-colors"
                        >
                          <span className="font-mono text-sky-300" dir="ltr">
                            {item.tag}
                          </span>
                          <span className="text-neutral-400 hidden sm:inline">· {item.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-white/10 bg-black/70 px-3 py-2 text-[11px] text-neutral-300">
                      للفواصل الصامتة في اللغات غير الإنجليزية على محرك Flux HD استخدم علامات الترقيم مثل (...) أو (—) لإيقاع طبيعي وسلس.
                    </div>
                  )
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-neutral-400 ml-1">إدراج وسم صوتي:</span>
                    {TTS_ACOUSTIC_TAGS.map((item) => (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => handleInsertAcousticTag(item.tag)}
                        title={`إدراج ${item.tag} في موضع المؤشر`}
                        className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 rounded-lg bg-black hover:bg-white/[0.1] border border-white/15 hover:border-white/40 text-[11px] text-neutral-200 cursor-pointer transition-colors"
                      >
                        <span className="font-mono text-white" dir="ltr">
                          {item.tag}
                        </span>
                        <span className="text-neutral-400 hidden sm:inline">· {item.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Smart Arabic Diacritizer, Auto Acoustic-Tag Distributor & Creative Style Inventor Toolbar */}
                <div className="rounded-xl border border-white/15 bg-black px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white ml-1">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>أدوات النص الذكية:</span>
                    </span>

                    <button
                      type="button"
                      disabled={Boolean(assistBusyAction) || !script.trim()}
                      onClick={() => void handleRunTextAssist('diacritize')}
                      className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 rounded-lg border border-white/15 bg-[#09090b] hover:border-white/50 hover:bg-white/[0.08] disabled:opacity-40 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                    >
                      {assistBusyAction === 'diacritize' ? (
                        <Loader2 className="w-3 h-3 animate-spin text-white" />
                      ) : (
                        <Wand2 className="w-3 h-3 text-white" />
                      )}
                      <span>تشكيل النص العربي</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(assistBusyAction) || !script.trim()}
                      onClick={() => void handleRunTextAssist('auto_tags')}
                      className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 rounded-lg border border-white/15 bg-[#09090b] hover:border-white/50 hover:bg-white/[0.08] disabled:opacity-40 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                    >
                      {assistBusyAction === 'auto_tags' ? (
                        <Loader2 className="w-3 h-3 animate-spin text-white" />
                      ) : (
                        <AudioWaveform className="w-3 h-3 text-white" />
                      )}
                      <span>توزيع التأثيرات تلقائياً</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(assistBusyAction) || !script.trim()}
                      onClick={() => void handleRunTextAssist('invent_style')}
                      className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 rounded-lg border border-white bg-white text-black hover:bg-neutral-200 disabled:opacity-40 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      {assistBusyAction === 'invent_style' ? (
                        <Loader2 className="w-3 h-3 animate-spin text-black" />
                      ) : (
                        <Sparkles className="w-3 h-3 text-black" />
                      )}
                      <span>ابتكار أسلوب وتأثيرات جديدة</span>
                    </button>
                  </div>

                  {undoSnapshot && (
                    <button
                      type="button"
                      onClick={handleUndoTextAssist}
                      className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 rounded-lg border border-white/20 bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-semibold text-white transition-colors cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>تراجع</span>
                    </button>
                  )}
                </div>

                <textarea
                  ref={scriptTextareaRef}
                  data-nl-input="tts-script"
                  rows={9}
                  dir="auto"
                  value={script}
                  onChange={(e) => {
                    setScript(e.target.value);
                    setActiveTestScriptId(null);
                  }}
                  placeholder="اكتب أو الصق النص العربي أو الإنجليزي هنا... النصوص الطويلة تُقسَّم وتُدمَج تلقائياً في ملف WAV واحد سلس."
                  className="w-full min-h-[210px] rounded-xl border border-white/15 bg-black p-4 text-base lg:text-sm leading-relaxed text-white placeholder:text-neutral-500 focus:outline-none focus:border-white/60 resize-y"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
                  {isFluxActive ? (
                    <span className="text-[11px] text-neutral-400">
                      يعتمد محرك Flux HD على علامات التوقف الأصلية والترقيم بدلاً من وسوم التنفس.
                    </span>
                  ) : (
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoInsertTags}
                        onChange={(e) => setAutoInsertTags(e.target.checked)}
                        className="accent-white w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>إدراج وقفات وأنفاس تلقائية خفيفة بين الأسطر (&lt;short pause&gt; / &lt;breath&gt;)</span>
                    </label>
                  )}
                  <span className="font-mono tabular-nums" dir="ltr">
                    {charCount} chars{estimatedChunks > 1 ? ` · ${estimatedChunks} chunks` : ''}
                  </span>
                </div>
              </>
            ) : (
              <TtsMultiSpeakerEditor
                speakers={speakers}
                turns={turns}
                activeTargetSpeakerId={activeTargetSpeakerId}
                onChangeActiveTargetSpeakerId={setActiveTargetSpeakerId}
                onChangeSpeakers={setSpeakers}
                onChangeTurns={setTurns}
              />
            )}
          </div>

          {/* Right Column (5 cols): Contextual Flux HD Controls or Style Presets + Full Extended Voice Library Picker */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            {isFluxActive && (
              <div className="rounded-2xl border border-sky-400/25 bg-[#09090b] shadow-[0_24px_80px_rgba(0,0,0,0.95)] p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <SlidersHorizontal className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>إعدادات محرك Flux HD</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFluxSettings(DEFAULT_FLUX_SETTINGS)}
                    className="min-h-[44px] sm:min-h-0 sm:h-8 px-2.5 rounded-lg border border-white/15 bg-black hover:border-white/40 text-[11px] font-semibold text-neutral-300 hover:text-white transition-colors cursor-pointer"
                  >
                    إعادة ضبط
                  </button>
                </div>

                {/* Speed Control (0.50x - 1.50x, 0.05 increments) */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="flux-speed-range"
                      className="text-xs font-semibold text-neutral-200"
                    >
                      سرعة الإلقاء
                    </label>
                    <span
                      dir="ltr"
                      className="px-2 py-0.5 rounded-md border border-sky-400/30 bg-black font-mono text-[11px] font-bold text-sky-300 tabular-nums"
                    >
                      {fluxSettings.speed.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    id="flux-speed-range"
                    type="range"
                    min={0.5}
                    max={1.5}
                    step={0.05}
                    value={fluxSettings.speed}
                    onChange={(e) => {
                      const nextSpeed = Number(
                        (Math.round(Number(e.target.value) * 20) / 20).toFixed(2),
                      );
                      setFluxSettings((prev) => ({ ...prev, speed: nextSpeed }));
                    }}
                    className="w-full min-h-[44px] py-2.5 accent-white cursor-pointer"
                  />
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0.75, 1.0, 1.15, 1.35].map((presetSpeed) => {
                      const active = Math.abs(fluxSettings.speed - presetSpeed) < 0.001;
                      return (
                        <button
                          key={presetSpeed}
                          type="button"
                          onClick={() =>
                            setFluxSettings((prev) => ({ ...prev, speed: presetSpeed }))
                          }
                          dir="ltr"
                          className={`min-h-[44px] sm:min-h-0 sm:h-8 rounded-lg border font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-white/15 bg-black text-neutral-300 hover:border-white/40'
                          }`}
                        >
                          {presetSpeed.toFixed(2)}x
                        </button>
                      );
                    })}
                  </div>
                  {fluxSettings.speed > 1.15 && scriptHasPauseMarkers && (
                    <div className="rounded-lg border border-amber-400/30 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200">
                      عند وجود علامات توقف يتم ضبط السرعة تلقائياً بحد أقصى 1.15x لضمان استقرار التوليد.
                    </div>
                  )}
                </div>

                {/* Expressivity Control (-2 to +2) */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-neutral-200">
                    درجة التعبير الصوتي
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                    {FLUX_EXPRESSIVITY_OPTIONS.map((opt) => {
                      const active = fluxSettings.expressivity === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            setFluxSettings((prev) => ({ ...prev, expressivity: opt.value }))
                          }
                          title={opt.hint}
                          className={`h-9 px-1 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer leading-tight ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-white/15 bg-black text-neutral-300 hover:border-white/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    {
                      FLUX_EXPRESSIVITY_OPTIONS.find(
                        (o) => o.value === fluxSettings.expressivity,
                      )?.hint
                    }
                  </p>
                </div>

                {/* Normalize Volume Toggle */}
                <label className="flex items-start justify-between gap-3 rounded-xl border border-white/15 bg-black px-3 py-2.5 cursor-pointer select-none">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-bold text-white">
                      توحيد مستوى الصوت تلقائياً
                    </span>
                    <span className="text-[11px] text-neutral-400">
                      يحافظ على ثبات شدة الصوت عبر المقاطع الطويلة والبودكاست.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={fluxSettings.normalizeVolume}
                    onChange={(e) =>
                      setFluxSettings((prev) => ({
                        ...prev,
                        normalizeVolume: e.target.checked,
                      }))
                    }
                    className="accent-white w-4 h-4 mt-0.5 shrink-0 cursor-pointer"
                  />
                </label>

                {/* Noir Best-Practices Info Banner */}
                <div className="rounded-xl border border-white/15 bg-black/80 px-3 py-2.5 text-[11px] leading-relaxed text-neutral-300">
                  أفضل الممارسات: تدعم الأصوات الإنجليزية علامات التوقف الأصلية حتى 8 وقفات لكل مقطع (من 500ms إلى 3000ms)، بينما تعتمد اللغات الأخرى على علامات الترقيم (...) لإيقاع طبيعي.
                </div>
              </div>
            )}

            {/* Style / Direction Prompt & 7 Pro Presets (Shown for Gemini/Speechify or Mixed Multi-Speaker) */}
            {(!isFluxActive || mode === 'multi') && (
              <div className="rounded-2xl border border-white/15 bg-[#09090b] shadow-[0_24px_80px_rgba(0,0,0,0.95)] p-5 flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <SlidersHorizontal className="w-4 h-4 text-white shrink-0" />
                    <span>التوجيه الصوتي والأنماط الجاهزة</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-neutral-400" dir="ltr">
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
                        className={`h-8 px-3 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                          isActive
                            ? 'border-white bg-white text-black'
                            : 'border-white/15 bg-black hover:border-white/40 text-neutral-300'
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
                  className="w-full rounded-xl border border-white/15 bg-black p-3 text-base lg:text-xs leading-relaxed text-white placeholder:text-neutral-500 focus:outline-none focus:border-white/60 resize-y"
                />
              </div>
            )}

            {/* Full Extended Voice Library Picker (Supports both Single & Multi-Speaker assignment) */}
            <div className="rounded-2xl border border-white/15 bg-[#09090b] shadow-[0_24px_80px_rgba(0,0,0,0.95)] p-5">
              <VoiceLibraryPicker
                selectedVoice={voice}
                customVoiceId={customVoiceId}
                onSelectVoice={handleSelectVoiceWithEngineSync}
                onChangeCustomVoiceId={setCustomVoiceId}
                mode={mode}
                speakers={speakers}
                activeTargetSpeakerId={activeTargetSpeakerId}
                onChangeActiveTargetSpeakerId={setActiveTargetSpeakerId}
                onAssignSpeakerVoice={handleAssignSpeakerVoice}
                preferredProvider={voicePickerPreferredProvider}
                onAvailabilityChange={handleProviderAvailabilityChange}
              />
            </div>
          </div>
        </div>

        {/* Primary Generate CTA Bar */}
        <div className="nl-studio-glass-panel rounded-2xl p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-bold text-white">
              توليد التسجيل الصوتي الفوري بجودة استوديو
            </span>
            <span className="text-xs text-neutral-300">
              {progressMsg ||
                'ينتج صوت WAV نقي 24kHz مع إمكانية التحويل الفوري إلى MP3 والإرسال المباشر إلى Sub للمحاذاة.'}
            </span>
          </div>

          <button
            type="button"
            data-nl-action="tts.generate"
            disabled={
              isGenerating ||
              (mode === 'single' ? !script.trim() : turns.every((t) => !t.text.trim()))
            }
            onClick={() => void handleGenerate()}
            className="nl-studio-glass-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl disabled:opacity-40 font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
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

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        category="tts"
        tool="txtToAudio"
        title="سجل الصوتيات"
      />
    </StudioGlassShell>
  );
}

export default TxtToAudioPage;
