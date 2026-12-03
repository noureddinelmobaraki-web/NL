/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Central State, 30-Step Undo/Redo History, Real-Time Web Audio Playback Engine,
 * Live Mic Recorder, and Resilient Cloud Audio DSP Hook for NL Audio Edit Studio.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applySpeedToPcmRegion,
  clonePcm,
  cutPcmRange,
  duplicatePcmRange,
  estimateFundamentalNote,
  getPcmDurationSec,
  insertSilenceInPcm,
  measurePcmLoudness,
  pitchShiftPcm,
  removeSilenceRegionsFromPcm,
  reversePcm,
  silencePcmRange,
  timeStretchPcm,
  trimPcmToRange,
  type PcmBufferData,
} from './audioDspStretch';
import {
  createDefaultAudioEditParams,
  createDefaultExportOptions,
  getTotalPitchSemitones,
  semitonesToRatio,
  type AudioCloudJobState,
  type AudioEditMode,
  type AudioEditParams,
  type AudioExportOptions,
  type AudioMarker,
  type AudioSelectionRange,
  type AudioSourceMeta,
  type FxRackSettings,
  type MasterComboPreset,
  type PitchTimbreSettings,
  type SpeedStretchSettings,
  type TrimFadeSettings,
  type VoiceCharacterPreset,
} from './audioEdit.types';
import { buildStudioAudioGraph, type BuiltAudioGraph } from './audioGraphBuilder';
import {
  decodeAnyMediaToPcm,
  pcmToAudioBuffer,
  renderEditedAudioOffline,
  type OfflineRenderResult,
} from './audioRenderEngine';
import {
  AudioCloudClientError,
  cancelAudioCloudJob,
  dispatchAudioCloudJob,
  fetchAudioCloudStatus,
  generateAudioCloudJobId,
  getAudioCloudArabicLabel,
  persistStoredAudioCloudJob,
  readStoredAudioCloudJob,
  sanitizeAudioCloudStage,
  uploadAudioCloudAsset,
} from './audioCloudClient';
import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';

const MAX_UNDO_HISTORY = 30;
const CLOUD_POLL_INTERVAL_MS = 5000;
const CLOUD_RETRY_BACKOFF_MS = [5000, 9000, 14000, 20000] as const;
const CLOUD_NOT_FOUND_GRACE_MS = 180_000;

export interface HistorySnapshot {
  pcm: PcmBufferData;
  params: AudioEditParams;
  selection: AudioSelectionRange | null;
  markers: AudioMarker[];
}

export interface LiveMeterSnapshot {
  leftPeak: number;
  rightPeak: number;
  lufs: number;
}

const INITIAL_CLOUD_JOB: AudioCloudJobState = {
  jobId: null,
  state: 'idle',
  progress: 0,
  stageLabel: '',
  liveStageDetail: null,
  elapsedSec: 0,
  isCancelling: false,
  isReconnecting: false,
  downloadUrl: null,
  streamUrl: null,
  filename: null,
  sizeMb: 0,
  error: null,
  adminDiagnostic: null,
  githubRunId: null,
};

function cloneParams(p: AudioEditParams): AudioEditParams {
  return {
    trim: { ...p.trim },
    speed: { ...p.speed },
    pitch: { ...p.pitch },
    fx: { ...p.fx, eqBands: [...p.fx.eqBands] },
    masterGainDb: p.masterGainDb,
  };
}

/**
 * Pure helper for 30-step Undo/Redo stack (also unit-tested directly).
 */
export function pushHistorySnapshot(
  stack: HistorySnapshot[],
  cursor: number,
  snapshot: HistorySnapshot,
  maxSteps = MAX_UNDO_HISTORY,
): { stack: HistorySnapshot[]; cursor: number } {
  const truncated = stack.slice(0, cursor + 1);
  truncated.push(snapshot);
  if (truncated.length > maxSteps) {
    truncated.shift();
  }
  return { stack: truncated, cursor: truncated.length - 1 };
}

export function useAudioEditStore(opts?: {
  user?: {
    id?: string | null;
    email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  } | null;
  isAdminUser?: boolean;
}) {
  const [pcm, setPcm] = useState<PcmBufferData | null>(null);
  const [sourceMeta, setSourceMeta] = useState<AudioSourceMeta | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [params, setParams] = useState<AudioEditParams>(() => createDefaultAudioEditParams());
  const [exportOptions, setExportOptions] = useState<AudioExportOptions>(() =>
    createDefaultExportOptions(),
  );
  const [selection, setSelection] = useState<AudioSelectionRange | null>(null);
  const [markers, setMarkers] = useState<AudioMarker[]>([]);
  const [activeMode, setActiveMode] = useState<AudioEditMode>('trim');
  const [bypassFx, setBypassFx] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [scrollOffsetSec, setScrollOffsetSec] = useState(0);
  const [showSpectrum, setShowSpectrum] = useState(false);

  const [isDecoding, setIsDecoding] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Local Export State
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState('');
  const [lastExport, setLastExport] = useState<(OfflineRenderResult & { objectUrl: string }) | null>(
    null,
  );
  const exportAbortRef = useRef<AbortController | null>(null);

  // Mic Recorder State
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micElapsedSec, setMicElapsedSec] = useState(0);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micTimerRef = useRef<number | null>(null);

  // 30-step Undo/Redo Stack
  const historyRef = useRef<HistorySnapshot[]>([]);
  const historyCursorRef = useRef(-1);
  const [historyMeta, setHistoryMeta] = useState({ cursor: -1, length: 0 });

  // Refs for 60fps Canvas Workspace & Live Web Audio Playback
  const playheadSecRef = useRef(0);
  const vuLevelsRef = useRef<LiveMeterSnapshot>({ leftPeak: 0, rightPeak: 0, lufs: -60 });
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const graphRef = useRef<BuiltAudioGraph | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const rafPlaybackRef = useRef<number | null>(null);
  const playbackAnchorCtxTimeRef = useRef(0);
  const playbackAnchorOffsetRef = useRef(0);
  const playbackBufferDurationRef = useRef(0);
  const playbackRateFactorRef = useRef(1);
  const isPlayingRef = useRef(false);
  const isLoopingRef = useRef(false);
  const selectionRef = useRef<AudioSelectionRange | null>(null);
  const paramsRef = useRef(params);
  const bypassFxRef = useRef(bypassFx);
  const pcmRef = useRef<PcmBufferData | null>(pcm);

  paramsRef.current = params;
  bypassFxRef.current = bypassFx;
  pcmRef.current = pcm;
  isLoopingRef.current = isLooping;
  selectionRef.current = selection;

  // Cloud Audio DSP state & resilient polling refs
  const [cloudJob, setCloudJob] = useState<AudioCloudJobState>(INITIAL_CLOUD_JOB);
  const cloudPollTimerRef = useRef<number | null>(null);
  const cloudElapsedTimerRef = useRef<number | null>(null);
  const cloudPollAbortRef = useRef<AbortController | null>(null);
  const cloudListenersCleanupRef = useRef<(() => void) | null>(null);
  const cloudEpochRef = useRef(0);
  const activeCloudJobIdRef = useRef<string | null>(null);

  const durationSec = useMemo(() => getPcmDurationSec(pcm), [pcm]);
  const effectiveDurationSec = useMemo(() => {
    if (durationSec <= 0) return 0;
    if (params.speed.applyToSelectionOnly && selection && selection.endSec > selection.startSec) {
      const selDur = selection.endSec - selection.startSec;
      return Math.max(0.05, durationSec - selDur + selDur / Math.max(0.25, params.speed.rate));
    }
    return Math.max(0.05, durationSec / Math.max(0.25, params.speed.rate));
  }, [durationSec, params.speed.rate, params.speed.applyToSelectionOnly, selection]);

  const loudnessStats = useMemo(() => (pcm ? measurePcmLoudness(pcm) : null), [pcm]);
  const detectedPitch = useMemo(() => (pcm ? estimateFundamentalNote(pcm) : null), [pcm]);

  const commitHistory = useCallback(
    (nextPcm: PcmBufferData, nextParams: AudioEditParams, nextSelection: AudioSelectionRange | null, nextMarkers: AudioMarker[]) => {
      const res = pushHistorySnapshot(historyRef.current, historyCursorRef.current, {
        pcm: clonePcm(nextPcm),
        params: cloneParams(nextParams),
        selection: nextSelection ? { ...nextSelection } : null,
        markers: nextMarkers.map((m) => ({ ...m })),
      });
      historyRef.current = res.stack;
      historyCursorRef.current = res.cursor;
      setHistoryMeta({ cursor: res.cursor, length: res.stack.length });
    },
    [],
  );

  const stopPlayback = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    if (rafPlaybackRef.current !== null) {
      cancelAnimationFrame(rafPlaybackRef.current);
      rafPlaybackRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.onended = null;
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    vuLevelsRef.current = { leftPeak: 0, rightPeak: 0, lufs: -60 };
  }, []);

  const ensureLiveAudioEngine = useCallback(() => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current && AudioCtx) {
      const ctx = new AudioCtx();
      const graph = buildStudioAudioGraph(ctx, paramsRef.current, bypassFxRef.current);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.78;
      graph.output.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      graphRef.current = graph;
      analyserRef.current = analyser;
    }
    if (audioCtxRef.current?.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => undefined);
    }
    return {
      ctx: audioCtxRef.current,
      graph: graphRef.current,
      analyser: analyserRef.current,
    };
  }, []);

  // Live zero-click FX parameter sync while playing
  useEffect(() => {
    if (graphRef.current) {
      graphRef.current.updateParams(params, bypassFx);
    }
    if (sourceNodeRef.current && !params.speed.preservePitch) {
      try {
        const pitchRatio = semitonesToRatio(getTotalPitchSemitones(params.pitch));
        const rate = Math.max(0.25, Math.min(4.0, params.speed.rate * pitchRatio));
        sourceNodeRef.current.playbackRate.setTargetAtTime(rate, audioCtxRef.current?.currentTime ?? 0, 0.02);
        playbackRateFactorRef.current = rate;
      } catch {
        // ignore
      }
    }
  }, [params, bypassFx]);

  const startPlayback = useCallback(
    (startFromSec?: number) => {
      const currentPcm = pcmRef.current;
      if (!currentPcm) return;
      stopPlayback();

      const { ctx, graph, analyser } = ensureLiveAudioEngine();
      if (!ctx || !graph) return;

      const curParams = paramsRef.current;
      const trackDur = getPcmDurationSec(currentPcm);
      if (trackDur <= 0.01) return;

      const sel = selectionRef.current;
      const hasSel = sel !== null && sel.endSec - sel.startSec > 0.05;
      let startSec = startFromSec ?? playheadSecRef.current;
      if (startSec >= trackDur - 0.02) {
        startSec = hasSel && isLoopingRef.current && sel ? sel.startSec : 0;
      }
      if (hasSel && isLoopingRef.current && sel && (startSec < sel.startSec || startSec >= sel.endSec)) {
        startSec = sel.startSec;
      }

      // Prepare live preview buffer: apply WSOLA/pitch offline for accurate preview when preservePitch or pitch shift is active
      let playPcm = currentPcm;
      let playbackRate = 1;
      const totalSemi = getTotalPitchSemitones(curParams.pitch);
      const hasPitch = Math.abs(totalSemi) > 0.01;
      const hasSpeed = Math.abs(curParams.speed.rate - 1) > 0.004;

      if (!bypassFxRef.current) {
        if (hasSpeed && curParams.speed.preservePitch) {
          // For snappy live preview on long files (>90s), fall back to varispeed preview if needed, else exact WSOLA
          if (trackDur <= 120) {
            playPcm = timeStretchPcm(playPcm, curParams.speed.rate, true);
          } else {
            playbackRate *= curParams.speed.rate;
          }
        } else if (hasSpeed && !curParams.speed.preservePitch) {
          playbackRate *= curParams.speed.rate;
        }
        if (hasPitch) {
          if (trackDur <= 120) {
            playPcm = pitchShiftPcm(playPcm, semitonesToRatio(totalSemi));
          } else {
            playbackRate *= semitonesToRatio(totalSemi);
          }
        }
      }

      const audioBuf = pcmToAudioBuffer(ctx, playPcm);
      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      src.playbackRate.value = Math.max(0.25, Math.min(4.0, playbackRate));

      const scaleToBuf = audioBuf.duration / Math.max(0.01, trackDur);
      const mappedStart = Math.max(0, Math.min(audioBuf.duration - 0.01, startSec * scaleToBuf));

      if (isLoopingRef.current) {
        src.loop = true;
        if (hasSel && sel) {
          src.loopStart = Math.max(0, Math.min(audioBuf.duration - 0.02, sel.startSec * scaleToBuf));
          src.loopEnd = Math.max(src.loopStart + 0.05, Math.min(audioBuf.duration, sel.endSec * scaleToBuf));
        } else {
          src.loopStart = 0;
          src.loopEnd = audioBuf.duration;
        }
      }

      src.connect(graph.input);
      graph.updateParams(curParams, bypassFxRef.current);

      playbackAnchorCtxTimeRef.current = ctx.currentTime;
      playbackAnchorOffsetRef.current = startSec;
      playbackBufferDurationRef.current = trackDur;
      playbackRateFactorRef.current = playbackRate / Math.max(0.05, scaleToBuf);
      sourceNodeRef.current = src;
      isPlayingRef.current = true;
      setIsPlaying(true);

      src.onended = () => {
        if (sourceNodeRef.current === src && !src.loop) {
          stopPlayback();
          playheadSecRef.current = 0;
          setPlayheadSec(0);
        }
      };

      src.start(0, mappedStart);

      const timeData = new Float32Array(analyser ? analyser.fftSize : 256);
      let lastUiSync = 0;

      const tick = (nowMs: number) => {
        if (!isPlayingRef.current || !audioCtxRef.current) return;
        const elapsedCtx = audioCtxRef.current.currentTime - playbackAnchorCtxTimeRef.current;
        let nextSec = playbackAnchorOffsetRef.current + elapsedCtx * playbackRateFactorRef.current;

        const curSel = selectionRef.current;
        if (isLoopingRef.current && curSel && curSel.endSec - curSel.startSec > 0.05) {
          const span = curSel.endSec - curSel.startSec;
          if (nextSec >= curSel.endSec) {
            nextSec = curSel.startSec + ((nextSec - curSel.startSec) % span);
          }
        } else if (isLoopingRef.current && nextSec >= trackDur) {
          nextSec = nextSec % trackDur;
        } else {
          nextSec = Math.min(trackDur, Math.max(0, nextSec));
        }

        playheadSecRef.current = nextSec;

        // Live stereo peak / LUFS meter from AnalyserNode
        if (analyser) {
          analyser.getFloatTimeDomainData(timeData);
          let peak = 0;
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i += 2) {
            const v = timeData[i];
            const a = Math.abs(v);
            if (a > peak) peak = a;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / Math.max(1, timeData.length / 2));
          const lufs = rms > 1e-5 ? Math.max(-60, 20 * Math.log10(rms) - 0.691) : -60;
          vuLevelsRef.current = {
            leftPeak: Math.min(1, peak),
            rightPeak: Math.min(1, peak * 0.96),
            lufs,
          };
        }

        if (nowMs - lastUiSync > 50) {
          lastUiSync = nowMs;
          setPlayheadSec(nextSec);
        }
        rafPlaybackRef.current = requestAnimationFrame(tick);
      };
      rafPlaybackRef.current = requestAnimationFrame(tick);
    },
    [ensureLiveAudioEngine, stopPlayback],
  );

  const togglePlayback = useCallback(() => {
    if (isPlayingRef.current) {
      stopPlayback();
    } else {
      startPlayback();
    }
  }, [startPlayback, stopPlayback]);

  const seekTo = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(durationSec, sec));
      playheadSecRef.current = clamped;
      setPlayheadSec(clamped);
      if (isPlayingRef.current) {
        startPlayback(clamped);
      }
    },
    [durationSec, startPlayback],
  );

  const importFile = useCallback(
    async (file: File) => {
      stopPlayback();
      setIsDecoding(true);
      setErrorMessage(null);
      setStatusMessage(
        file.type.startsWith('video/')
          ? 'جارٍ استخراج المسار الصوتي من الفيديو...'
          : 'جارٍ تحليل وفك ترميز الملف الصوتي...',
      );

      try {
        const { pcm: decodedPcm, meta } = await decodeAnyMediaToPcm(file);
        const freshParams = createDefaultAudioEditParams();
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'NL_Audio_Master';
        setPcm(decodedPcm);
        setSourceMeta(meta);
        setSourceFile(file);
        setParams(freshParams);
        setSelection(null);
        setMarkers([]);
        setZoom(1);
        setScrollOffsetSec(0);
        setBypassFx(false);
        playheadSecRef.current = 0;
        setPlayheadSec(0);
        setExportOptions((prev) => ({
          ...prev,
          filename: `${baseName}_NL_Master`,
          sampleRate: meta.originalSampleRate === 44100 ? 44100 : 48000,
          channels: meta.originalChannels === 1 ? 'mono' : 'stereo',
        }));

        historyRef.current = [];
        historyCursorRef.current = -1;
        commitHistory(decodedPcm, freshParams, null, []);
        setStatusMessage(
          meta.isVideoSource
            ? `تم استخراج الصوت من الفيديو بنجاح (${meta.originalDurationSec.toFixed(1)} ثانية).`
            : `تم تحميل الملف الصوتي بنجاح (${meta.originalDurationSec.toFixed(1)} ثانية).`,
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'تعذّر فتح الملف الصوتي.');
        setStatusMessage(null);
      } finally {
        setIsDecoding(false);
      }
    },
    [commitHistory, stopPlayback],
  );

  // Live Microphone Recording
  const stopMicRecording = useCallback(() => {
    if (micTimerRef.current !== null) {
      window.clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (micRecorderRef.current && micRecorderRef.current.state !== 'inactive') {
      micRecorderRef.current.stop();
    }
    if (micStreamRef.current) {
      for (const t of micStreamRef.current.getTracks()) t.stop();
      micStreamRef.current = null;
    }
    setIsRecordingMic(false);
  }, []);

  const startMicRecording = useCallback(async () => {
    if (isRecordingMic) {
      stopMicRecording();
      return;
    }
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mime || 'audio/webm' });
        const recordedFile = new File([blob], `Mic_Recording_${Date.now()}.webm`, {
          type: blob.type,
        });
        void importFile(recordedFile);
      };
      micRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecordingMic(true);
      setMicElapsedSec(0);
      const startedAt = Date.now();
      micTimerRef.current = window.setInterval(() => {
        setMicElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
      }, 500);
    } catch {
      setErrorMessage('تعذّر الوصول إلى الميكروفون. يرجى منح الإذن للمتصفح.');
    }
  }, [importFile, isRecordingMic, stopMicRecording]);

  // Parameter patchers
  const patchTrim = useCallback((patch: Partial<TrimFadeSettings>) => {
    setParams((prev) => ({ ...prev, trim: { ...prev.trim, ...patch } }));
  }, []);

  const patchSpeed = useCallback((patch: Partial<SpeedStretchSettings>) => {
    setParams((prev) => ({ ...prev, speed: { ...prev.speed, ...patch } }));
  }, []);

  const patchPitch = useCallback((patch: Partial<PitchTimbreSettings>) => {
    setParams((prev) => ({ ...prev, pitch: { ...prev.pitch, ...patch } }));
  }, []);

  const patchFx = useCallback((patch: Partial<FxRackSettings>) => {
    setParams((prev) => ({ ...prev, fx: { ...prev.fx, ...patch } }));
  }, []);

  const setMasterGainDb = useCallback((db: number) => {
    setParams((prev) => ({ ...prev, masterGainDb: Math.max(-24, Math.min(12, db)) }));
  }, []);

  const applyVoicePreset = useCallback((preset: VoiceCharacterPreset) => {
    setParams((prev) => {
      const next: AudioEditParams = {
        ...prev,
        pitch: {
          ...prev.pitch,
          ...preset.patch,
          activeVoicePresetId: preset.id,
        },
      };
      if (pcmRef.current) {
        commitHistory(pcmRef.current, next, selectionRef.current, markers);
      }
      return next;
    });
    setStatusMessage(`تم تطبيق طابع الصوت: ${preset.label}`);
  }, [commitHistory, markers]);

  const applyMasterComboPreset = useCallback((preset: MasterComboPreset) => {
    setParams((prev) => {
      const next: AudioEditParams = {
        ...prev,
        speed: preset.speed ? { ...prev.speed, ...preset.speed } : prev.speed,
        pitch: preset.pitch ? { ...prev.pitch, ...preset.pitch } : prev.pitch,
        fx: {
          ...createDefaultAudioEditParams().fx,
          ...preset.fx,
          activeComboPresetId: preset.id,
        },
      };
      if (pcmRef.current) {
        commitHistory(pcmRef.current, next, selectionRef.current, markers);
      }
      return next;
    });
    setStatusMessage(`تم تفعيل القالب الاحترافي: ${preset.label}`);
  }, [commitHistory, markers]);

  const resetAllEdits = useCallback(() => {
    stopPlayback();
    const fresh = createDefaultAudioEditParams();
    setParams(fresh);
    setBypassFx(false);
    if (historyRef.current.length > 0) {
      const first = historyRef.current[0];
      setPcm(clonePcm(first.pcm));
      setSelection(null);
      setMarkers([]);
      commitHistory(first.pcm, fresh, null, []);
    }
    setStatusMessage('تمت إعادة ضبط جميع التعديلات والتأثيرات إلى الأصل.');
  }, [commitHistory, stopPlayback]);

  // Undo / Redo (30-step stack)
  const undo = useCallback(() => {
    if (historyCursorRef.current <= 0) return;
    stopPlayback();
    historyCursorRef.current -= 1;
    const snap = historyRef.current[historyCursorRef.current];
    setPcm(clonePcm(snap.pcm));
    setParams(cloneParams(snap.params));
    setSelection(snap.selection ? { ...snap.selection } : null);
    setMarkers(snap.markers.map((m) => ({ ...m })));
    setHistoryMeta({ cursor: historyCursorRef.current, length: historyRef.current.length });
    setStatusMessage('تم التراجع خطوة واحدة.');
  }, [stopPlayback]);

  const redo = useCallback(() => {
    if (historyCursorRef.current >= historyRef.current.length - 1) return;
    stopPlayback();
    historyCursorRef.current += 1;
    const snap = historyRef.current[historyCursorRef.current];
    setPcm(clonePcm(snap.pcm));
    setParams(cloneParams(snap.params));
    setSelection(snap.selection ? { ...snap.selection } : null);
    setMarkers(snap.markers.map((m) => ({ ...m })));
    setHistoryMeta({ cursor: historyCursorRef.current, length: historyRef.current.length });
    setStatusMessage('تمت الإعادة خطوة واحدة.');
  }, [stopPlayback]);

  // Destructive PCM Edit Operations (all undoable!)
  const applyPcmEdit = useCallback(
    (nextPcm: PcmBufferData, message: string, nextSel: AudioSelectionRange | null = null) => {
      stopPlayback();
      setPcm(nextPcm);
      setSelection(nextSel);
      const nextDur = getPcmDurationSec(nextPcm);
      if (playheadSecRef.current > nextDur) {
        playheadSecRef.current = 0;
        setPlayheadSec(0);
      }
      commitHistory(nextPcm, paramsRef.current, nextSel, markers);
      setStatusMessage(message);
    },
    [commitHistory, markers, stopPlayback],
  );

  const trimToSelection = useCallback(() => {
    if (!pcm || !selection || selection.endSec - selection.startSec < 0.05) return;
    const next = trimPcmToRange(
      pcm,
      selection.startSec,
      selection.endSec,
      params.trim.snapToZeroCrossing,
    );
    applyPcmEdit(next, `تم قص المقطع إلى النطاق المحدد (${getPcmDurationSec(next).toFixed(2)}ث).`);
  }, [applyPcmEdit, params.trim.snapToZeroCrossing, pcm, selection]);

  const cutSelection = useCallback(() => {
    if (!pcm || !selection || selection.endSec - selection.startSec < 0.05) return;
    const next = cutPcmRange(
      pcm,
      selection.startSec,
      selection.endSec,
      params.trim.snapToZeroCrossing,
    );
    applyPcmEdit(next, 'تم حذف الجزء المحدد ودمج الطرفين بسلاسة دون طقطقة.');
  }, [applyPcmEdit, params.trim.snapToZeroCrossing, pcm, selection]);

  const silenceSelection = useCallback(() => {
    if (!pcm || !selection || selection.endSec - selection.startSec < 0.02) return;
    const next = silencePcmRange(pcm, selection.startSec, selection.endSec);
    applyPcmEdit(next, 'تم كتم الصوت في النطاق المحدد بنجاح.', selection);
  }, [applyPcmEdit, pcm, selection]);

  const duplicateSelection = useCallback(
    (repeatCount = 1) => {
      if (!pcm || !selection || selection.endSec - selection.startSec < 0.05) return;
      const next = duplicatePcmRange(pcm, selection.startSec, selection.endSec, repeatCount);
      applyPcmEdit(next, `تم تكرار النطاق المحدد (${repeatCount}×).`);
    },
    [applyPcmEdit, pcm, selection],
  );

  const insertSilenceAtPlayhead = useCallback(
    (sec = 1.0) => {
      if (!pcm) return;
      const next = insertSilenceInPcm(pcm, playheadSecRef.current, sec);
      applyPcmEdit(next, `تم إدراج ${sec.toFixed(1)} ثانية صمت عند موضع المؤشر.`);
    },
    [applyPcmEdit, pcm],
  );

  const autoRemoveSilence = useCallback(() => {
    if (!pcm) return;
    const res = removeSilenceRegionsFromPcm(
      pcm,
      params.trim.autoSilenceThresholdDb,
      params.trim.autoSilenceMinDurationSec,
    );
    if (res.removedRegions === 0) {
      setStatusMessage('لم يتم العثور على فراغات صمت تتجاوز الحد المختار.');
      return;
    }
    applyPcmEdit(
      res.pcm,
      `تمت إزالة ${res.removedRegions} فراغ صمت (${res.removedSec.toFixed(2)} ثانية) تلقائياً.`,
    );
  }, [applyPcmEdit, params.trim.autoSilenceMinDurationSec, params.trim.autoSilenceThresholdDb, pcm]);

  const reverseAudio = useCallback(() => {
    if (!pcm) return;
    const hasSel = selection !== null && selection.endSec - selection.startSec > 0.05;
    const next = reversePcm(pcm, hasSel ? selection : null);
    applyPcmEdit(
      next,
      hasSel ? 'تم عكس النطاق المحدد بنجاح.' : 'تم عكس المسار الصوتي بالكامل بنجاح.',
      hasSel ? selection : null,
    );
  }, [applyPcmEdit, pcm, selection]);

  const bakeSpeedToSelection = useCallback(() => {
    if (!pcm || !selection || selection.endSec - selection.startSec < 0.05) return;
    if (Math.abs(params.speed.rate - 1) < 0.005) return;
    const next = applySpeedToPcmRegion(
      pcm,
      selection,
      params.speed.rate,
      params.speed.preservePitch,
    );
    setParams((prev) => ({ ...prev, speed: { ...prev.speed, rate: 1 } }));
    applyPcmEdit(next, `تم تطبيق السرعة (${params.speed.rate.toFixed(2)}×) على النطاق المحدد.`);
  }, [applyPcmEdit, params.speed.preservePitch, params.speed.rate, pcm, selection]);

  const splitAtPlayhead = useCallback(() => {
    if (!pcm || durationSec <= 0.2) return;
    const t = Math.max(0.05, Math.min(durationSec - 0.05, playheadSecRef.current));
    const marker: AudioMarker = {
      id: `split_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      timeSec: t,
      label: `قطع ${t.toFixed(2)}ث`,
    };
    setMarkers((prev) => [...prev, marker].sort((a, b) => a.timeSec - b.timeSec));
    setSelection({ startSec: t, endSec: durationSec });
    setStatusMessage(`تم تقسيم المسار عند ${t.toFixed(2)}ث وتحديد الجزء الثاني للقص أو الحذف.`);
  }, [durationSec, pcm]);

  const addMarkerAtPlayhead = useCallback(() => {
    if (!pcm) return;
    const t = Math.max(0, Math.min(durationSec, playheadSecRef.current));
    const marker: AudioMarker = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      timeSec: t,
      label: `علامة ${markers.length + 1}`,
    };
    setMarkers((prev) => [...prev, marker].sort((a, b) => a.timeSec - b.timeSec));
    setStatusMessage(`تمت إضافة علامة عند ${t.toFixed(2)}ث.`);
  }, [durationSec, markers.length, pcm]);

  const removeMarker = useCallback((id: string) => {
    setMarkers((prev) => prev.filter((m) => m.id !== id));
  }, []);

  // Deterministic Local Offline Render & Export
  const startLocalExport = useCallback(async () => {
    if (!pcm || isExporting) return;
    stopPlayback();
    setIsExporting(true);
    setExportProgress(2);
    setExportStage('تهيئة محرك الرندرة الصوتي...');
    setErrorMessage(null);

    const ac = new AbortController();
    exportAbortRef.current = ac;

    try {
      const result = await renderEditedAudioOffline({
        sourcePcm: pcm,
        params,
        selection,
        exportOptions,
        onProgress: (pct, stage) => {
          setExportProgress(pct);
          setExportStage(stage);
        },
        signal: ac.signal,
      });

      const objectUrl = URL.createObjectURL(result.blob);
      setLastExport((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return { ...result, objectUrl };
      });
      setStatusMessage(`تم تصدير ${result.filename} بنجاح (${result.sizeMb.toFixed(2)} MB).`);

      // Record cleanly into Universal HF Vault
      void recordUniversalVaultItem({
        user: opts?.user,
        id: `ae_${Date.now().toString(36)}`,
        category: 'tools',
        tool: 'audioEdit',
        title: result.filename,
        summary: `${result.actualFormat.toUpperCase()} · ${result.durationSec.toFixed(1)}s · ${result.sizeMb.toFixed(2)} MB`,
        payload: {
          filename: result.filename,
          format: result.actualFormat,
          sizeMb: result.sizeMb,
          durationSec: result.durationSec,
          sampleRate: exportOptions.sampleRate,
          channels: exportOptions.channels,
          speedRate: params.speed.rate,
          pitchSemitones: getTotalPitchSemitones(params.pitch),
        },
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorMessage(err instanceof Error ? err.message : 'تعذّر إتمام التصدير المحلي.');
      } else {
        setStatusMessage('تم إلغاء التصدير المحلي.');
      }
    } finally {
      exportAbortRef.current = null;
      setIsExporting(false);
    }
  }, [exportOptions, isExporting, opts?.user, params, pcm, selection, stopPlayback]);

  const cancelLocalExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  // Cloud Audio DSP Polling & Resilience
  const stopCloudTimers = useCallback(() => {
    if (cloudPollTimerRef.current !== null) {
      window.clearTimeout(cloudPollTimerRef.current);
      cloudPollTimerRef.current = null;
    }
    if (cloudElapsedTimerRef.current !== null) {
      window.clearInterval(cloudElapsedTimerRef.current);
      cloudElapsedTimerRef.current = null;
    }
    if (cloudPollAbortRef.current) {
      cloudPollAbortRef.current.abort();
      cloudPollAbortRef.current = null;
    }
    if (cloudListenersCleanupRef.current) {
      cloudListenersCleanupRef.current();
      cloudListenersCleanupRef.current = null;
    }
  }, []);

  const beginAudioCloudPolling = useCallback(
    (meta: { jobId: string; startedAt: number; epoch: number; title?: string; restoredCompleted?: boolean }) => {
      stopCloudTimers();
      let consecutiveErrors = 0;
      let inFlight = false;

      const isHidden = () => typeof document !== 'undefined' && document.hidden === true;

      const scheduleNext = (delayMs: number) => {
        if (cloudEpochRef.current !== meta.epoch || isHidden()) return;
        if (cloudPollTimerRef.current !== null) {
          window.clearTimeout(cloudPollTimerRef.current);
          cloudPollTimerRef.current = null;
        }
        cloudPollTimerRef.current = window.setTimeout(() => {
          cloudPollTimerRef.current = null;
          void pollOnce();
        }, delayMs);
      };

      cloudElapsedTimerRef.current = window.setInterval(() => {
        if (cloudEpochRef.current !== meta.epoch) return;
        const sec = Math.max(0, Math.floor((Date.now() - meta.startedAt) / 1000));
        setCloudJob((prev) => (prev.jobId === meta.jobId ? { ...prev, elapsedSec: sec } : prev));
      }, 1000);

      const pollOnce = async () => {
        if (cloudEpochRef.current !== meta.epoch || isHidden() || inFlight) return;
        inFlight = true;
        const ac = new AbortController();
        cloudPollAbortRef.current = ac;

        try {
          const remote = await fetchAudioCloudStatus(meta.jobId, ac.signal);
          inFlight = false;
          if (cloudEpochRef.current !== meta.epoch) return;
          consecutiveErrors = 0;

          const safeStage = sanitizeAudioCloudStage(remote.stage);
          const safeRunId = opts?.isAdminUser ? (remote.githubRunId ?? null) : null;

          if (remote.state === 'completed') {
            stopCloudTimers();
            persistStoredAudioCloudJob({
              jobId: meta.jobId,
              startedAt: meta.startedAt,
              title: meta.title,
              completed: true,
            });
            activeCloudJobIdRef.current = null;
            setCloudJob((prev) => ({
              ...prev,
              state: 'completed',
              progress: 100,
              stageLabel: getAudioCloudArabicLabel('completed', 100),
              liveStageDetail: null,
              isCancelling: false,
              isReconnecting: false,
              downloadUrl: remote.downloadUrl,
              streamUrl: remote.streamUrl,
              filename: remote.filename,
              sizeMb: remote.sizeMb,
              githubRunId: safeRunId ?? prev.githubRunId,
              error: null,
              adminDiagnostic: null,
            }));
            if (!meta.restoredCompleted) {
              void recordUniversalVaultItem({
                user: opts?.user,
                id: meta.jobId,
                category: 'tools',
                tool: 'audioEdit',
                title: meta.title || remote.filename,
                summary: `معالجة سحابية · ${remote.filename}${remote.sizeMb ? ` · ${remote.sizeMb.toFixed(2)} MB` : ''}`,
                payload: {
                  cloudJobId: meta.jobId,
                  filename: remote.filename,
                  sizeMb: remote.sizeMb,
                  downloadUrl: remote.downloadUrl,
                },
              });
            }
            return;
          }

          if (remote.state === 'cancelled') {
            stopCloudTimers();
            persistStoredAudioCloudJob(null);
            activeCloudJobIdRef.current = null;
            setCloudJob((prev) => ({
              ...prev,
              state: 'cancelled',
              progress: 0,
              stageLabel: getAudioCloudArabicLabel('cancelled', 0),
              liveStageDetail: safeStage,
              isCancelling: false,
              isReconnecting: false,
              error: null,
            }));
            return;
          }

          if (remote.state === 'failed') {
            stopCloudTimers();
            persistStoredAudioCloudJob(null);
            activeCloudJobIdRef.current = null;
            setCloudJob((prev) => ({
              ...prev,
              state: 'failed',
              progress: remote.progress,
              stageLabel: getAudioCloudArabicLabel('failed', remote.progress),
              liveStageDetail: null,
              isCancelling: false,
              isReconnecting: false,
              error: 'تعذّر إتمام المعالجة الصوتية السحابية. يمكنك التصدير محلياً أو المحاولة مجدداً.',
              adminDiagnostic: opts?.isAdminUser ? remote.error || 'Remote audio job failed' : null,
            }));
            return;
          }

          const effectiveProgress = Math.max(20, remote.progress);
          setCloudJob((prev) => ({
            ...prev,
            state: remote.state,
            progress: effectiveProgress,
            stageLabel: getAudioCloudArabicLabel(remote.state, effectiveProgress),
            liveStageDetail: safeStage ?? prev.liveStageDetail,
            githubRunId: safeRunId ?? prev.githubRunId,
            isReconnecting: false,
          }));
          scheduleNext(CLOUD_POLL_INTERVAL_MS);
        } catch (err) {
          inFlight = false;
          if (ac.signal.aborted || cloudEpochRef.current !== meta.epoch) return;
          const isNotFound = err instanceof AudioCloudClientError && err.statusCode === 404;
          const pastGrace = Date.now() - meta.startedAt > CLOUD_NOT_FOUND_GRACE_MS;

          if (isNotFound && pastGrace) {
            stopCloudTimers();
            persistStoredAudioCloudJob(null);
            activeCloudJobIdRef.current = null;
            setCloudJob((prev) => ({
              ...prev,
              state: 'failed',
              isReconnecting: false,
              error: err.userMessage,
              adminDiagnostic: opts?.isAdminUser ? err.adminDiagnostic : null,
            }));
            return;
          }

          consecutiveErrors += 1;
          setCloudJob((prev) =>
            prev.jobId === meta.jobId &&
            (prev.state === 'queued' || prev.state === 'rendering' || prev.state === 'uploading')
              ? { ...prev, isReconnecting: true }
              : prev,
          );
          const idx = Math.min(consecutiveErrors - 1, CLOUD_RETRY_BACKOFF_MS.length - 1);
          scheduleNext(CLOUD_RETRY_BACKOFF_MS[idx]);
        }
      };

      const onWake = () => {
        if (cloudEpochRef.current !== meta.epoch) return;
        if (isHidden()) {
          if (cloudPollTimerRef.current !== null) {
            window.clearTimeout(cloudPollTimerRef.current);
            cloudPollTimerRef.current = null;
          }
          return;
        }
        consecutiveErrors = 0;
        if (cloudPollTimerRef.current !== null) {
          window.clearTimeout(cloudPollTimerRef.current);
          cloudPollTimerRef.current = null;
        }
        void pollOnce();
      };

      if (typeof document !== 'undefined' && typeof window !== 'undefined') {
        document.addEventListener('visibilitychange', onWake);
        window.addEventListener('focus', onWake);
        window.addEventListener('online', onWake);
        cloudListenersCleanupRef.current = () => {
          document.removeEventListener('visibilitychange', onWake);
          window.removeEventListener('focus', onWake);
          window.removeEventListener('online', onWake);
        };
      }

      if (meta.restoredCompleted) {
        void pollOnce();
      } else {
        scheduleNext(2200);
      }
    },
    [opts?.isAdminUser, opts?.user, stopCloudTimers],
  );

  // Restore active or completed (24h) cloud audio job on mount
  useEffect(() => {
    const stored = readStoredAudioCloudJob();
    if (!stored) return;
    const epoch = ++cloudEpochRef.current;
    activeCloudJobIdRef.current = stored.completed ? null : stored.jobId;
    setCloudJob({
      ...INITIAL_CLOUD_JOB,
      jobId: stored.jobId,
      state: stored.completed ? 'rendering' : 'queued',
      progress: stored.completed ? 99 : 20,
      stageLabel: stored.completed
        ? 'جارٍ استعادة الملف الجاهز...'
        : getAudioCloudArabicLabel('queued', 20),
      elapsedSec: Math.max(0, Math.floor((Date.now() - stored.startedAt) / 1000)),
    });
    beginAudioCloudPolling({
      jobId: stored.jobId,
      startedAt: stored.startedAt,
      epoch,
      title: stored.title,
      restoredCompleted: stored.completed,
    });
    return () => stopCloudTimers();
  }, [beginAudioCloudPolling, stopCloudTimers]);

  const startCloudAudioRender = useCallback(async () => {
    if (!sourceFile) {
      setErrorMessage('يرجى استيراد ملف صوتي أو فيديو أولاً قبل المعالجة السحابية.');
      return;
    }
    const epoch = ++cloudEpochRef.current;
    stopCloudTimers();

    const jobId = generateAudioCloudJobId();
    activeCloudJobIdRef.current = jobId;
    const startedAt = Date.now();
    const title = exportOptions.filename || sourceFile.name;

    setCloudJob({
      ...INITIAL_CLOUD_JOB,
      jobId,
      state: 'uploading',
      progress: 8,
      stageLabel: 'تجهيز ورفع الملف الصوتي',
      elapsedSec: 0,
    });

    cloudElapsedTimerRef.current = window.setInterval(() => {
      if (cloudEpochRef.current !== epoch) return;
      setCloudJob((prev) =>
        prev.jobId === jobId
          ? { ...prev, elapsedSec: Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) }
          : prev,
      );
    }, 1000);

    try {
      const audioUrl = await uploadAudioCloudAsset(jobId, sourceFile);
      if (cloudEpochRef.current !== epoch) return;

      setCloudJob((prev) =>
        prev.jobId === jobId ? { ...prev, progress: 18, stageLabel: 'إرسال أوامر المعالجة السحابية' } : prev,
      );

      await dispatchAudioCloudJob({
        jobId,
        payload: {
          jobId,
          audioUrl,
          params,
          selection,
          exportOptions,
        },
      });
      if (cloudEpochRef.current !== epoch) return;

      persistStoredAudioCloudJob({ jobId, startedAt, title });
      setCloudJob((prev) => ({
        ...prev,
        state: 'queued',
        progress: 22,
        stageLabel: 'معالجة سلسلة التأثيرات والماسترينغ السحابي',
      }));

      beginAudioCloudPolling({ jobId, startedAt, epoch, title });
    } catch (err) {
      if (cloudEpochRef.current !== epoch) return;
      stopCloudTimers();
      persistStoredAudioCloudJob(null);
      const userMsg =
        err instanceof AudioCloudClientError
          ? err.userMessage
          : 'تعذّر بدء المعالجة الصوتية السحابية.';
      const diag =
        err instanceof AudioCloudClientError
          ? err.adminDiagnostic
          : err instanceof Error
            ? err.message
            : String(err);
      setCloudJob((prev) => ({
        ...prev,
        state: 'failed',
        error: userMsg,
        adminDiagnostic: opts?.isAdminUser ? diag : null,
      }));
    }
  }, [beginAudioCloudPolling, exportOptions, opts?.isAdminUser, params, selection, sourceFile, stopCloudTimers]);

  const cancelCloudAudioRender = useCallback(async () => {
    const targetJobId = activeCloudJobIdRef.current;
    cloudEpochRef.current += 1;
    stopCloudTimers();
    setCloudJob((prev) => ({ ...prev, isCancelling: true }));

    if (targetJobId) {
      try {
        await cancelAudioCloudJob(targetJobId);
      } catch {
        // clean up locally even on transient network failure
      }
    }
    persistStoredAudioCloudJob(null);
    activeCloudJobIdRef.current = null;
    setCloudJob((prev) => ({
      ...prev,
      state: 'cancelled',
      progress: 0,
      stageLabel: getAudioCloudArabicLabel('cancelled', 0),
      isCancelling: false,
      isReconnecting: false,
      error: null,
    }));
  }, [stopCloudTimers]);

  const resetCloudAudioJob = useCallback(() => {
    cloudEpochRef.current += 1;
    activeCloudJobIdRef.current = null;
    stopCloudTimers();
    persistStoredAudioCloudJob(null);
    setCloudJob(INITIAL_CLOUD_JOB);
  }, [stopCloudTimers]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopPlayback();
      stopMicRecording();
      stopCloudTimers();
      if (graphRef.current) {
        graphRef.current.dispose();
        graphRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
    };
  }, [stopCloudTimers, stopMicRecording, stopPlayback]);

  return {
    pcm,
    sourceMeta,
    sourceFile,
    durationSec,
    effectiveDurationSec,
    loudnessStats,
    detectedPitch,
    params,
    exportOptions,
    setExportOptions,
    selection,
    setSelection,
    markers,
    activeMode,
    setActiveMode,
    bypassFx,
    setBypassFx,
    isLooping,
    setIsLooping,
    isPlaying,
    playheadSec,
    playheadSecRef,
    vuLevelsRef,
    analyserRef,
    zoom,
    setZoom,
    scrollOffsetSec,
    setScrollOffsetSec,
    showSpectrum,
    setShowSpectrum,
    isDecoding,
    statusMessage,
    setStatusMessage,
    errorMessage,
    setErrorMessage,
    canUndo: historyMeta.cursor > 0,
    canRedo: historyMeta.cursor >= 0 && historyMeta.cursor < historyMeta.length - 1,
    historyCount: historyMeta.length,
    undo,
    redo,
    importFile,
    startPlayback,
    stopPlayback,
    togglePlayback,
    seekTo,
    isRecordingMic,
    micElapsedSec,
    startMicRecording,
    stopMicRecording,
    patchTrim,
    patchSpeed,
    patchPitch,
    patchFx,
    setMasterGainDb,
    applyVoicePreset,
    applyMasterComboPreset,
    resetAllEdits,
    trimToSelection,
    cutSelection,
    silenceSelection,
    duplicateSelection,
    insertSilenceAtPlayhead,
    autoRemoveSilence,
    reverseAudio,
    bakeSpeedToSelection,
    splitAtPlayhead,
    addMarkerAtPlayhead,
    removeMarker,
    isExporting,
    exportProgress,
    exportStage,
    lastExport,
    startLocalExport,
    cancelLocalExport,
    cloudJob,
    isCloudBusy:
      cloudJob.state === 'uploading' ||
      cloudJob.state === 'queued' ||
      cloudJob.state === 'rendering',
    startCloudAudioRender,
    cancelCloudAudioRender,
    resetCloudAudioJob,
  };
}
