/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Gemini 3.8 Live Real-Time Bidirectional Voice & Video Client Engine.
 * - Mints short-lived ephemeral tokens via POST /studio/live/token
 * - Automatically falls back to the Worker WebSocket relay GET /studio/live/ws
 * - Captures 16 kHz mono Int16 LE PCM in 100 ms frames (1600 samples)
 * - Plays gapless 24 kHz PCM responses with instantaneous barge-in flushing
 * - Streams 1 fps JPEG frames for live camera / screen-share vision
 * - Captures sessionResumption handles for seamless >10 min session continuation
 */

import { getSiteSectionById } from '../../config/nlSiteKnowledge';
import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import {
  base64Int16LeToFloat32,
  buildLiveSetupPayload,
  float32ToInt16LeBytes,
  resampleMonoFloat32,
  uint8ToBase64,
  type AudioMeterSnapshot,
  type CallPhase,
  type CallSettings,
  type GroundingLink,
} from './callTypes';
import { stopActiveSfx } from './sfxPlayer';
import { isOrbAudioCurrentlyPlaying } from './callOrbAudioController';
import { isElohimAnimId } from '../elohimConcierge/elohimAnimations';
import { emitElohimReaction } from '../elohimConcierge/elohimReactionBus';
import { resolveElohimMood } from '../elohimConcierge/elohimSpriteManifest';

const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const CHUNK_SAMPLES_16K = 1600; // 100ms at 16 kHz
const VIDEO_FPS_INTERVAL_MS = 1000;
const MAX_VIDEO_DIM = 640;
const MEDIA_PLAYING_GATE_THRESHOLD = 0.022;
const MEDIA_AND_SPEAKING_GATE_THRESHOLD = 0.032;
const SPEAKING_ONLY_GATE_THRESHOLD = 0.018;
const MIC_GATE_HANGOVER_MS = 320;
const SILENT_PCM_16K_BASE64 = uint8ToBase64(new Uint8Array(CHUNK_SAMPLES_16K * 2));

export interface LiveConnectionDiagnostic {
  stage: 'token' | 'direct' | 'relay';
  code?: number;
  reason?: string;
}

export interface LiveClientCallbacks {
  onPhaseChange?: (phase: CallPhase) => void;
  onUserTranscript?: (text: string) => void;
  onAssistantTranscript?: (text: string) => void;
  onTurnCommitted?: (role: 'user' | 'assistant', text: string) => void;
  onToolLogged?: (toolName: string, args: Record<string, unknown>, resultSummary: string) => void;
  onGroundingLinks?: (links: GroundingLink[]) => void;
  onError?: (message: string) => void;
  onDiagnostic?: (diagnostic: LiveConnectionDiagnostic | null) => void;
  onSiteControlCall?: (
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<unknown> | unknown;
  onPresentMediaCall?: (
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<unknown> | unknown;
  onPlaySfxCall?: (
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<unknown> | unknown;
  onActivity?: (kind: 'user' | 'assistant' | 'tool') => void;
}

interface EphemeralTokenResponse {
  ok?: boolean;
  token?: string;
  wsUrl?: string;
  relayWsUrl?: string;
  error?: string;
}

interface LiveServerMessagePayload {
  setupComplete?: Record<string, unknown>;
  goAway?: { timeLeft?: string };
  sessionResumptionUpdate?: {
    newHandle?: string;
    resumable?: boolean;
  };
  toolCall?: {
    functionCalls?: Array<{
      id?: string;
      name?: string;
      args?: Record<string, unknown>;
    }>;
  };
  serverContent?: {
    interrupted?: boolean;
    turnComplete?: boolean;
    generationComplete?: boolean;
    interactionStatus?: 'IN_PROGRESS' | 'IDLE' | string;
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    modelTurn?: {
      parts?: Array<{
        inlineData?: { mimeType?: string; data?: string };
        text?: string;
      }>;
    };
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
  };
}

export const DIRECT_SETUP_TIMEOUT_MS = 4500;
export const RELAY_SETUP_TIMEOUT_MS = 14000;
export const ASYNC_TOOL_TIMEOUT_MS = 6000;

export const LIVE_QUOTA_ERROR_AR =
  'تم استنفاد حصة مكالمات Gemini Live الحالية لجميع المفاتيح. يرجى المحاولة لاحقاً أو ربط مشروع بمفاتيح مستقلة.';

export function isLiveQuotaDiagnostic(diagnostic?: LiveConnectionDiagnostic | null): boolean {
  if (!diagnostic) return false;
  if (
    diagnostic.code === 4011 ||
    diagnostic.code === 4029 ||
    diagnostic.code === 1011 ||
    diagnostic.code === 429
  ) {
    return true;
  }
  return /quota|exceeded|resource_exhausted|rate.?limit|429|exhausted/i.test(
    diagnostic.reason || '',
  );
}

export function isLiveQuotaOrAccessDiagnostic(
  diagnostic?: LiveConnectionDiagnostic | null,
): boolean {
  if (isLiveQuotaDiagnostic(diagnostic)) return true;
  if (!diagnostic) return false;
  if (
    diagnostic.code === 1008 ||
    diagnostic.code === 4008 ||
    diagnostic.code === 1007 ||
    diagnostic.code === 401 ||
    diagnostic.code === 403
  ) {
    return true;
  }
  return /denied|permission|unsupported|not.?found|model|invalid|billing|api.?key/i.test(
    diagnostic.reason || '',
  );
}

function shouldFallbackSearch(diagnostic?: LiveConnectionDiagnostic | null): boolean {
  return isLiveQuotaDiagnostic(diagnostic) || diagnostic?.reason === 'setup_timeout';
}

function shouldFallbackModel(diagnostic?: LiveConnectionDiagnostic | null): boolean {
  return isLiveQuotaOrAccessDiagnostic(diagnostic) || diagnostic?.reason === 'setup_timeout';
}

function shouldFallbackSiteTool(diagnostic?: LiveConnectionDiagnostic | null): boolean {
  if (!diagnostic) return false;
  return (
    diagnostic.code === 1007 ||
    diagnostic.code === 4007 ||
    /invalid.?argument|tool|function|behavior|non_blocking|unsupported/i.test(
      diagnostic.reason || '',
    )
  );
}

function getWorkerHttpOrigin(): string {
  const envBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_AI_WORKER_URL === 'string'
      ? import.meta.env.VITE_AI_WORKER_URL.trim()
      : '';
  return (envBase || WORKER_STUDIO_BASE).replace(/\/+$/, '');
}

function getWorkerRelayWsUrl(): string {
  const base = WORKER_STUDIO_BASE.replace(/\/+$/, '');
  return `${base.replace(/^http/i, 'ws')}/studio/live/ws`;
}

function isSafeWsUrl(url: unknown): url is string {
  return typeof url === 'string' && (url.startsWith('wss://') || url.startsWith('ws://'));
}

async function resolveLiveWebSocketEndpoints(model: CallSettings['model']): Promise<{
  directWsUrl: string | null;
  relayWsUrl: string;
  tokenDiagnostic?: LiveConnectionDiagnostic;
}> {
  const fallbackRelay = getWorkerRelayWsUrl();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/live/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model }),
      signal: controller.signal,
    });
    let data: EphemeralTokenResponse | null = null;
    try {
      data = (await res.json()) as EphemeralTokenResponse;
    } catch {
      data = null;
    }
    const relayWsUrl = isSafeWsUrl(data?.relayWsUrl) ? data.relayWsUrl : fallbackRelay;
    if (res.ok && data?.ok && isSafeWsUrl(data.wsUrl)) {
      return { directWsUrl: data.wsUrl, relayWsUrl };
    }
    return {
      directWsUrl: null,
      relayWsUrl,
      tokenDiagnostic: {
        stage: 'token',
        code: res.status,
        reason: data?.error || `http_${res.status}`,
      },
    };
  } catch (err) {
    return {
      directWsUrl: null,
      relayWsUrl: fallbackRelay,
      tokenDiagnostic: {
        stage: 'token',
        reason: err instanceof Error ? err.message.slice(0, 120) : 'token_fetch_failed',
      },
    };
  } finally {
    window.clearTimeout(timer);
  }
}

function readAnalyserStats(
  analyser: AnalyserNode | null,
  freqBuf: Uint8Array<ArrayBuffer> | null,
  timeBuf: Uint8Array<ArrayBuffer> | null,
): { rms: number; bass: number; mid: number; treble: number } {
  if (!analyser || !freqBuf || !timeBuf) {
    return { rms: 0, bass: 0, mid: 0, treble: 0 };
  }
  analyser.getByteTimeDomainData(timeBuf);
  let sumSq = 0;
  for (let i = 0; i < timeBuf.length; i += 1) {
    const centered = (timeBuf[i] - 128) / 128;
    sumSq += centered * centered;
  }
  const rms = Math.min(1, Math.sqrt(sumSq / timeBuf.length) * 2.4);

  analyser.getByteFrequencyData(freqBuf);
  const len = freqBuf.length;
  const bassEnd = Math.max(1, Math.floor(len * 0.16));
  const midEnd = Math.max(bassEnd + 1, Math.floor(len * 0.52));

  let bassSum = 0;
  for (let i = 0; i < bassEnd; i += 1) bassSum += freqBuf[i];
  let midSum = 0;
  for (let i = bassEnd; i < midEnd; i += 1) midSum += freqBuf[i];
  let trebleSum = 0;
  for (let i = midEnd; i < len; i += 1) trebleSum += freqBuf[i];

  return {
    rms,
    bass: Math.min(1, bassSum / (bassEnd * 255)),
    mid: Math.min(1, midSum / ((midEnd - bassEnd) * 255)),
    treble: Math.min(1, trebleSum / (Math.max(1, len - midEnd) * 255)),
  };
}

export class GeminiLiveCallClient {
  private callbacks: LiveClientCallbacks;
  private settings: CallSettings;
  private ws: WebSocket | null = null;
  private setupComplete = false;
  private intentionalClose = false;
  private resumeHandle: string | null = null;
  private isThinkingInProgress = false;
  private phase: CallPhase = 'idle';

  // Shared audio context (24 kHz playback, resampled to 16 kHz for mic capture)
  private audioCtx: AudioContext | null = null;

  // Microphone pipeline
  private micStream: MediaStream | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private inputWorkletNode: AudioWorkletNode | null = null;
  private inputProcessor: ScriptProcessorNode | null = null;
  private inputMuteGain: GainNode | null = null;
  private pending16kSamples: number[] = [];
  private muted = false;

  // Output playback pipeline (24 kHz PCM)
  private outputAnalyser: AnalyserNode | null = null;
  private outputRecordDest: MediaStreamAudioDestinationNode | null = null;
  private nextPlaybackTime = 0;
  private activeOutputSources = new Set<AudioBufferSourceNode>();

  // Meter buffers
  private inFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private inTimeBuf: Uint8Array<ArrayBuffer> | null = null;
  private outFreqBuf: Uint8Array<ArrayBuffer> | null = null;
  private outTimeBuf: Uint8Array<ArrayBuffer> | null = null;

  // Video pipeline (1 fps JPEG)
  private videoStream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private videoCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;
  private videoIntervalId: number | null = null;
  private videoEncodeInFlight = false;

  // Captions accumulator
  private userCaptionBuffer = '';
  private assistantCaptionBuffer = '';
  private archiveUserTurnBuffer = '';
  private archiveAssistantTurnBuffer = '';
  private lastActivityEmitAt = 0;
  private memoryContext = '';
  private micGateOpenUntilMs = 0;
  private activeSiteMediaElements = new Set<HTMLMediaElement>();
  private cachedSiteMediaPlaying = false;
  private mediaListenersAttached = false;
  private activeToolAbort: AbortController | null = null;
  private toolEpoch = 0;
  private goAwayTimer: number | null = null;
  private captionClearTimer: number | null = null;

  private readonly onDocumentMediaStateChange = (ev: Event): void => {
    const target = ev.target;
    if (!(target instanceof HTMLMediaElement)) return;
    if (ev.type === 'play') {
      if (
        target.getAttribute('data-nl-call-sfx') === 'true' ||
        target.getAttribute('data-nl-call-media') === 'true' ||
        target.getAttribute('data-nl-call-preview') === 'true' ||
        (target.muted && target.srcObject)
      ) {
        return;
      }
      if (!target.paused && !target.ended && !target.muted) {
        this.activeSiteMediaElements.add(target);
      }
    } else {
      this.activeSiteMediaElements.delete(target);
    }
    this.cachedSiteMediaPlaying = this.activeSiteMediaElements.size > 0;
  };

  private attachMediaStateListeners(): void {
    if (this.mediaListenersAttached || typeof document === 'undefined') return;
    this.activeSiteMediaElements.clear();
    const nodes = document.querySelectorAll<HTMLMediaElement>('audio, video');
    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i];
      if (
        el.getAttribute('data-nl-call-sfx') === 'true' ||
        el.getAttribute('data-nl-call-media') === 'true' ||
        el.getAttribute('data-nl-call-preview') === 'true' ||
        (el.muted && el.srcObject)
      ) {
        continue;
      }
      if (!el.paused && !el.ended && !el.muted) {
        this.activeSiteMediaElements.add(el);
      }
    }
    this.cachedSiteMediaPlaying = this.activeSiteMediaElements.size > 0;
    document.addEventListener('play', this.onDocumentMediaStateChange, true);
    document.addEventListener('pause', this.onDocumentMediaStateChange, true);
    document.addEventListener('ended', this.onDocumentMediaStateChange, true);
    this.mediaListenersAttached = true;
  }

  private detachMediaStateListeners(): void {
    if (!this.mediaListenersAttached || typeof document === 'undefined') return;
    document.removeEventListener('play', this.onDocumentMediaStateChange, true);
    document.removeEventListener('pause', this.onDocumentMediaStateChange, true);
    document.removeEventListener('ended', this.onDocumentMediaStateChange, true);
    this.activeSiteMediaElements.clear();
    this.cachedSiteMediaPlaying = false;
    this.mediaListenersAttached = false;
  }

  private cancelInFlightTools(): void {
    this.toolEpoch += 1;
    if (this.activeToolAbort) {
      try {
        this.activeToolAbort.abort();
      } catch {
        // Ignore double-abort
      }
      this.activeToolAbort = null;
    }
  }

  private raceToolWithTimeout<T>(
    factory: (signal: AbortSignal) => Promise<T> | T,
    timeoutMs: number,
    signal: AbortSignal,
  ): Promise<T> {
    if (signal.aborted) {
      return Promise.reject(new Error('TOOL_ABORTED'));
    }
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(new Error('TOOL_ABORTED'));
      };
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        reject(new Error('TOOL_TIMEOUT'));
      }, timeoutMs);
      signal.addEventListener('abort', onAbort, { once: true });

      Promise.resolve()
        .then(() => factory(signal))
        .then(
          (val) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            signal.removeEventListener('abort', onAbort);
            resolve(val);
          },
          (err) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            signal.removeEventListener('abort', onAbort);
            reject(err);
          },
        );
    });
  }

  constructor(settings: CallSettings, callbacks: LiveClientCallbacks = {}, memoryContext = '') {
    this.settings = { ...settings };
    this.callbacks = callbacks;
    this.memoryContext = typeof memoryContext === 'string' ? memoryContext : '';
  }

  public setMemoryContext(memoryContext: string): void {
    this.memoryContext = typeof memoryContext === 'string' ? memoryContext : '';
  }

  public getPhase(): CallPhase {
    return this.phase;
  }

  private get isModelCurrentlySpeaking(): boolean {
    return this.activeOutputSources.size > 0 || this.phase === 'speaking';
  }

  public sendSystemEvent(text: string): boolean {
    const cleanText = typeof text === 'string' ? text.trim() : '';
    if (
      !cleanText ||
      !this.ws ||
      this.ws.readyState !== WebSocket.OPEN ||
      !this.setupComplete ||
      this.intentionalClose
    ) {
      return false;
    }
    try {
      this.ws.send(
        JSON.stringify({
          clientContent: {
            turns: [
              {
                role: 'user',
                parts: [{ text: `[LIVE_SITE_EVENT] ${cleanText}` }],
              },
            ],
            turnComplete: true,
          },
        }),
      );
      return true;
    } catch {
      return false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (this.micStream) {
      for (const track of this.micStream.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }
  }

  public updateSettings(next: CallSettings): void {
    this.settings = { ...next };
  }

  public updateCallbacks(next: LiveClientCallbacks): void {
    this.callbacks = next;
  }

  public async resumeAudioContexts(): Promise<void> {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        /* ignore */
      }
    }
  }

  public getAudioStreamsForRecording(): {
    micStream: MediaStream | null;
    outputStream: MediaStream | null;
  } {
    return {
      micStream: this.micStream,
      outputStream: this.outputRecordDest?.stream ?? null,
    };
  }

  public flushArchiveTurns(): void {
    this.flushArchiveTurnBuffers(true, true);
  }

  private flushArchiveTurnBuffers(flushUser = true, flushAssistant = true): void {
    if (flushUser && this.archiveUserTurnBuffer.trim()) {
      const text = this.archiveUserTurnBuffer.trim();
      this.archiveUserTurnBuffer = '';
      this.callbacks.onTurnCommitted?.('user', text);
    }
    if (flushAssistant && this.archiveAssistantTurnBuffer.trim()) {
      const text = this.archiveAssistantTurnBuffer.trim();
      this.archiveAssistantTurnBuffer = '';
      this.callbacks.onTurnCommitted?.('assistant', text);
    }
  }

  private emitActivity(kind: 'user' | 'assistant' | 'tool'): void {
    if (kind === 'tool') {
      this.lastActivityEmitAt = Date.now();
      this.callbacks.onActivity?.(kind);
      return;
    }
    const now = Date.now();
    if (now - this.lastActivityEmitAt < 500) return;
    this.lastActivityEmitAt = now;
    this.callbacks.onActivity?.(kind);
  }

  public getMeterSnapshot(): AudioMeterSnapshot {
    const inStats = this.muted
      ? { rms: 0, bass: 0, mid: 0, treble: 0 }
      : readAnalyserStats(this.inputAnalyser, this.inFreqBuf, this.inTimeBuf);
    const outStats = readAnalyserStats(this.outputAnalyser, this.outFreqBuf, this.outTimeBuf);

    return {
      inputLevel: inStats.rms,
      outputLevel: outStats.rms,
      bass: Math.max(outStats.bass, inStats.bass * 0.7),
      mid: Math.max(outStats.mid, inStats.mid * 0.7),
      treble: Math.max(outStats.treble, inStats.treble * 0.7),
    };
  }

  public getOutputRms(): number {
    if (!this.outputAnalyser || !this.outTimeBuf) return 0;
    this.outputAnalyser.getByteTimeDomainData(this.outTimeBuf);
    let sumSq = 0;
    for (let i = 0; i < this.outTimeBuf.length; i += 1) {
      const centered = (this.outTimeBuf[i] - 128) / 128;
      sumSq += centered * centered;
    }
    return Math.min(1, Math.sqrt(sumSq / this.outTimeBuf.length) * 2.4);
  }

  private setPhase(next: CallPhase): void {
    if (this.phase === next) return;
    this.phase = next;
    this.callbacks.onPhaseChange?.(next);
  }

  public async start(): Promise<void> {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.intentionalClose = false;
    this.setupComplete = false;
    this.isThinkingInProgress = false;
    this.userCaptionBuffer = '';
    this.assistantCaptionBuffer = '';
    this.setPhase('connecting');

    try {
      await this.ensureAudioPipelines();
      if (this.intentionalClose) return;
      await this.openWebSocketWithFallback();
    } catch (err) {
      if (this.intentionalClose) return;
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'يرجى السماح بالوصول إلى الميكروفون لبدء المكالمة.'
          : err instanceof Error && err.message
            ? err.message
            : 'تعذّر بدء الاتصال المباشر. حاول مرة أخرى.';
      this.callbacks.onError?.(msg);
      this.setPhase('error');
      await this.stop({ preserveErrorPhase: true });
    }
  }

  private async ensureAudioPipelines(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('المتصفح لا يدعم التقاط الصوت المباشر.');
    }

    if (!this.micStream) {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (this.intentionalClose) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {}
        }
        return;
      }
      this.micStream = stream;
      for (const track of this.micStream.getAudioTracks()) {
        track.enabled = !this.muted;
      }
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('واجهة الصوت غير مدعومة في هذا المتصفح.');
    }

    if (!this.audioCtx) {
      try {
        this.audioCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE });
      } catch {
        this.audioCtx = new AudioCtx();
      }
    }
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }
    if (this.intentionalClose) {
      if (this.audioCtx) {
        try {
          await this.audioCtx.close();
        } catch {}
        this.audioCtx = null;
      }
      return;
    }

    if (!this.outputAnalyser) {
      this.outputAnalyser = this.audioCtx.createAnalyser();
      this.outputAnalyser.fftSize = 256;
      this.outputAnalyser.smoothingTimeConstant = 0.74;
      this.outFreqBuf = new Uint8Array(this.outputAnalyser.frequencyBinCount);
      this.outTimeBuf = new Uint8Array(this.outputAnalyser.fftSize);
      this.outputAnalyser.connect(this.audioCtx.destination);
      try {
        if (typeof this.audioCtx.createMediaStreamDestination === 'function') {
          this.outputRecordDest = this.audioCtx.createMediaStreamDestination();
          this.outputAnalyser.connect(this.outputRecordDest);
        }
      } catch {
        this.outputRecordDest = null;
      }
    }

    if (!this.inputSource && this.micStream) {
      this.attachMediaStateListeners();
      const ctx = this.audioCtx;
      this.inputSource = ctx.createMediaStreamSource(this.micStream);
      this.inputAnalyser = ctx.createAnalyser();
      this.inputAnalyser.fftSize = 256;
      this.inputAnalyser.smoothingTimeConstant = 0.78;
      this.inFreqBuf = new Uint8Array(this.inputAnalyser.frequencyBinCount);
      this.inTimeBuf = new Uint8Array(this.inputAnalyser.fftSize);

      this.inputMuteGain = ctx.createGain();
      this.inputMuteGain.gain.value = 0;
      this.inputSource.connect(this.inputAnalyser);

      let useWorklet = false;
      if (
        ctx.audioWorklet &&
        typeof ctx.audioWorklet.addModule === 'function' &&
        typeof AudioWorkletNode === 'function'
      ) {
        try {
          await ctx.audioWorklet.addModule('/pcm-capture-worklet.js');
          if (this.intentionalClose || !this.audioCtx || this.audioCtx !== ctx) {
            return;
          }
          const workletNode = new AudioWorkletNode(ctx, 'nl-pcm-capture-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            channelCount: 1,
          });
          workletNode.port.onmessage = (ev: MessageEvent<Float32Array>) => {
            if (ev.data instanceof Float32Array) {
              this.handleInputPcmChunk(ev.data);
            }
          };
          this.inputWorkletNode = workletNode;
          this.inputAnalyser.connect(workletNode);
          workletNode.connect(this.inputMuteGain);
          this.inputMuteGain.connect(ctx.destination);
          useWorklet = true;
        } catch {
          useWorklet = false;
        }
      }

      if (!useWorklet && !this.intentionalClose && this.audioCtx === ctx && this.inputAnalyser && this.inputMuteGain) {
        this.inputProcessor = ctx.createScriptProcessor(2048, 1, 1);
        this.inputAnalyser.connect(this.inputProcessor);
        this.inputProcessor.connect(this.inputMuteGain);
        this.inputMuteGain.connect(ctx.destination);
        this.inputProcessor.onaudioprocess = (ev) => {
          this.handleInputPcmChunk(ev.inputBuffer.getChannelData(0));
        };
      }
    }
  }

  private handleInputPcmChunk(raw: Float32Array): void {
    if (!this.setupComplete || this.muted || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }
    let energySum = 0;
    const step = Math.max(1, Math.floor(raw.length / 64));
    let samplesCount = 0;
    for (let i = 0; i < raw.length; i += step) {
      const v = raw[i];
      energySum += v * v;
      samplesCount += 1;
    }
    if (samplesCount > 0 && Math.sqrt(energySum / samplesCount) > 0.045) {
      this.emitActivity('user');
    }
    const sourceRate = this.audioCtx?.sampleRate || INPUT_SAMPLE_RATE;
    const samples16k =
      sourceRate === INPUT_SAMPLE_RATE
        ? raw
        : resampleMonoFloat32(raw, sourceRate, INPUT_SAMPLE_RATE);

    for (let i = 0; i < samples16k.length; i += 1) {
      this.pending16kSamples.push(samples16k[i]);
    }

    while (this.pending16kSamples.length >= CHUNK_SAMPLES_16K) {
      const chunk = new Float32Array(this.pending16kSamples.splice(0, CHUNK_SAMPLES_16K));
      let base64: string;

      const isolationEnabled = this.settings.smartAudioIsolation !== false;
      const mediaPlaying = isolationEnabled
        ? isOrbAudioCurrentlyPlaying() || this.cachedSiteMediaPlaying
        : false;
      const modelSpeaking = this.isModelCurrentlySpeaking;

      if (isolationEnabled && (mediaPlaying || modelSpeaking)) {
        let chunkSq = 0;
        for (let i = 0; i < chunk.length; i += 1) {
          const s = chunk[i];
          chunkSq += s * s;
        }
        const chunkRms = Math.sqrt(chunkSq / chunk.length);
        const threshold =
          mediaPlaying && modelSpeaking
            ? MEDIA_AND_SPEAKING_GATE_THRESHOLD
            : mediaPlaying
              ? MEDIA_PLAYING_GATE_THRESHOLD
              : SPEAKING_ONLY_GATE_THRESHOLD;
        const nowMs = Date.now();
        if (chunkRms >= threshold) {
          this.micGateOpenUntilMs = nowMs + MIC_GATE_HANGOVER_MS;
          const pcmBytes = float32ToInt16LeBytes(chunk);
          base64 = uint8ToBase64(pcmBytes);
        } else if (nowMs < this.micGateOpenUntilMs) {
          const pcmBytes = float32ToInt16LeBytes(chunk);
          base64 = uint8ToBase64(pcmBytes);
        } else {
          base64 = SILENT_PCM_16K_BASE64;
        }
      } else {
        const pcmBytes = float32ToInt16LeBytes(chunk);
        base64 = uint8ToBase64(pcmBytes);
      }

      try {
        this.ws.send(
          JSON.stringify({
            realtimeInput: {
              audio: {
                mimeType: 'audio/pcm;rate=16000',
                data: base64,
              },
            },
          }),
        );
      } catch {
        // Ignore transient send error; close handler manages recovery
      }
    }
  }

  private async openWebSocketWithFallback(): Promise<void> {
    this.callbacks.onDiagnostic?.(null);
    let attemptSettings: CallSettings = { ...this.settings };
    let enableSiteTool = attemptSettings.personaMode !== false;
    const endpoints = await resolveLiveWebSocketEndpoints(attemptSettings.model);
    let lastDiagnostic: LiveConnectionDiagnostic | undefined = endpoints.tokenDiagnostic;
    let relayTriedWithCurrent = false;

    const tryRelayWithCurrent = async (): Promise<boolean> => {
      if (this.intentionalClose) return true;
      relayTriedWithCurrent = true;
      const attempt = await this.connectSocket(
        endpoints.relayWsUrl,
        'relay',
        RELAY_SETUP_TIMEOUT_MS,
        attemptSettings,
        enableSiteTool,
      );
      if (attempt.diagnostic) {
        lastDiagnostic = attempt.diagnostic;
      }
      return attempt.ok || this.intentionalClose;
    };

    // Stage 1: Try direct Ephemeral Token WebSocket with a fast 4.5-second setupComplete timeout
    if (endpoints.directWsUrl && !this.intentionalClose) {
      const directAttempt = await this.connectSocket(
        endpoints.directWsUrl,
        'direct',
        DIRECT_SETUP_TIMEOUT_MS,
        attemptSettings,
        enableSiteTool,
      );
      if (directAttempt.ok || this.intentionalClose) {
        return;
      }
      if (directAttempt.diagnostic) {
        lastDiagnostic = directAttempt.diagnostic;
      }

      // Instant 1007 pre-setupComplete site-tool fallback retry (disable NON_BLOCKING tool if endpoint rejects it)
      if (!this.intentionalClose && enableSiteTool && shouldFallbackSiteTool(lastDiagnostic)) {
        enableSiteTool = false;
        const retryDirect = await this.connectSocket(
          endpoints.directWsUrl,
          'direct',
          DIRECT_SETUP_TIMEOUT_MS,
          attemptSettings,
          false,
        );
        if (retryDirect.ok || this.intentionalClose) {
          return;
        }
        if (retryDirect.diagnostic) {
          lastDiagnostic = retryDirect.diagnostic;
        }
      }

      // Instant pre-relay feature fallback: avoid rotating all keys with Free-Tier-incompatible googleSearch
      if (
        !this.intentionalClose &&
        attemptSettings.googleSearch &&
        shouldFallbackSearch(lastDiagnostic)
      ) {
        attemptSettings = { ...attemptSettings, googleSearch: false };
        relayTriedWithCurrent = false;
        if (await tryRelayWithCurrent()) {
          return;
        }
      }

      // Instant pre-relay model fallback: drop from gemini-4-live or extended-thinking to gemini-3.8-live without mutating saved settings
      if (
        !this.intentionalClose &&
        (attemptSettings.model === 'gemini-4-live' ||
          attemptSettings.model === 'gemini-3.8-live-extended-thinking') &&
        shouldFallbackModel(lastDiagnostic)
      ) {
        attemptSettings = {
          ...attemptSettings,
          model: 'gemini-3.8-live',
          extendedThinking: false,
        };
        relayTriedWithCurrent = false;
        if (await tryRelayWithCurrent()) {
          return;
        }
      }
    }

    // Stage 2: Retry via Worker WebSocket Relay (/studio/live/ws) across all healthy keys
    if (!this.intentionalClose && !relayTriedWithCurrent) {
      if (await tryRelayWithCurrent()) {
        return;
      }
    }

    // Stage 2b: 1007 pre-setupComplete fallback retry on relay with enableSiteTool: false
    if (!this.intentionalClose && enableSiteTool && shouldFallbackSiteTool(lastDiagnostic)) {
      enableSiteTool = false;
      if (await tryRelayWithCurrent()) {
        return;
      }
    }

    // Stage 3: Graceful model fallback (gemini-4-live / extended-thinking -> gemini-3.8-live) without mutating saved settings
    if (
      !this.intentionalClose &&
      (attemptSettings.model === 'gemini-4-live' ||
        attemptSettings.model === 'gemini-3.8-live-extended-thinking') &&
      (attemptSettings.model === 'gemini-4-live' || shouldFallbackModel(lastDiagnostic))
    ) {
      attemptSettings = {
        ...attemptSettings,
        model: 'gemini-3.8-live',
        extendedThinking: false,
      };
      if (await tryRelayWithCurrent()) {
        return;
      }
    }

    // Stage 4: Graceful Search Grounding fallback (retry once without googleSearch tool on quota/timeout)
    if (
      !this.intentionalClose &&
      attemptSettings.googleSearch &&
      shouldFallbackSearch(lastDiagnostic)
    ) {
      attemptSettings = { ...attemptSettings, googleSearch: false };
      if (await tryRelayWithCurrent()) {
        return;
      }
    }

    if (!this.intentionalClose) {
      const finalDiagnostic: LiveConnectionDiagnostic = lastDiagnostic ?? {
        stage: 'relay',
        reason: 'handshake_failed',
      };
      this.callbacks.onDiagnostic?.(finalDiagnostic);
      if (
        finalDiagnostic.code === 4011 ||
        finalDiagnostic.code === 4029 ||
        /quota|exceeded|resource_exhausted/i.test(finalDiagnostic.reason || '')
      ) {
        throw new Error(LIVE_QUOTA_ERROR_AR);
      }
      throw new Error('تعذّر الاتصال بخدمة المكالمات حالياً.');
    }
  }

  private connectSocket(
    wsUrl: string,
    stage: 'direct' | 'relay',
    setupTimeoutMs: number,
    attemptSettings: CallSettings,
    enableSiteTool = true,
  ): Promise<{ ok: boolean; diagnostic?: LiveConnectionDiagnostic }> {
    return new Promise((resolve) => {
      let settled = false;
      let errorGraceTimer: number | null = null;
      let setupTimeout: number | null = null;
      const finish = (ok: boolean, diagnostic?: LiveConnectionDiagnostic) => {
        if (settled) return;
        settled = true;
        if (setupTimeout !== null) {
          window.clearTimeout(setupTimeout);
          setupTimeout = null;
        }
        if (errorGraceTimer !== null) {
          window.clearTimeout(errorGraceTimer);
          errorGraceTimer = null;
        }
        resolve({ ok, diagnostic });
      };

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch (err) {
        finish(false, {
          stage,
          reason: err instanceof Error ? err.message.slice(0, 120) : 'ws_constructor_error',
        });
        return;
      }

      this.ws = ws;
      this.setupComplete = false;

      setupTimeout = window.setTimeout(() => {
        setupTimeout = null;
        if (!this.setupComplete) {
          try {
            ws.close(1000, 'setup_timeout');
          } catch {}
          finish(false, { stage, code: 1000, reason: 'setup_timeout' });
        }
      }, setupTimeoutMs);

      ws.onopen = () => {
        const payload = buildLiveSetupPayload({
          model: attemptSettings.model,
          thinkingLevel: attemptSettings.thinkingLevel,
          extendedThinking: attemptSettings.extendedThinking,
          googleSearch: attemptSettings.googleSearch,
          voiceName: attemptSettings.voiceName,
          resumeHandle: this.resumeHandle,
          personaMode: attemptSettings.personaMode,
          enableSiteTool,
          customPersonaNotes: attemptSettings.customPersonaNotes,
          memoryContext: this.memoryContext,
        });
        try {
          ws.send(JSON.stringify(payload));
        } catch {
          finish(false, { stage, reason: 'setup_send_failed' });
        }
      };

      ws.onmessage = async (event) => {
        let rawText = '';
        if (typeof event.data === 'string') {
          rawText = event.data;
        } else if (event.data instanceof Blob) {
          rawText = await event.data.text();
        } else if (event.data instanceof ArrayBuffer) {
          rawText = new TextDecoder().decode(event.data);
        }
        if (!rawText) return;

        let msg: LiveServerMessagePayload;
        try {
          msg = JSON.parse(rawText) as LiveServerMessagePayload;
        } catch {
          return;
        }

        if (msg.setupComplete && !this.setupComplete) {
          this.setupComplete = true;
          if (setupTimeout !== null) {
            window.clearTimeout(setupTimeout);
            setupTimeout = null;
          }
          this.setPhase('listening');
          finish(true);
        }

        if (msg.sessionResumptionUpdate?.newHandle) {
          this.resumeHandle = msg.sessionResumptionUpdate.newHandle;
        }

        if (msg.goAway && !this.intentionalClose && this.resumeHandle) {
          // Seamlessly cycle connection before 10-minute server boundary
          if (this.goAwayTimer !== null) {
            window.clearTimeout(this.goAwayTimer);
          }
          this.goAwayTimer = window.setTimeout(() => {
            this.goAwayTimer = null;
            if (!this.intentionalClose) {
              void this.reconnectWithResume();
            }
          }, 150);
        }

        // Local < 1 ms NON_BLOCKING site knowledge, site control, orb media & SFX tool resolution
        const fnCalls = msg.toolCall?.functionCalls;
        if (Array.isArray(fnCalls) && fnCalls.length > 0) {
          this.emitActivity('tool');
          const hasAsyncTool = fnCalls.some(
            (fc) =>
              fc?.name === 'control_nl_site' ||
              fc?.name === 'present_nl_content' ||
              fc?.name === 'play_sound_effect' ||
              (fc?.name === 'get_nl_site_info' && fc.args?.section === 'web_search'),
          );
          if (!hasAsyncTool) {
            const functionResponses: Array<{
              id?: string;
              name: string;
              response: { result: unknown; scheduling: 'WHEN_IDLE' | 'SILENT' };
            }> = [];
            for (const fc of fnCalls) {
              if (fc?.name === 'get_nl_site_info') {
                const sectionArg =
                  typeof fc.args?.section === 'string' ? fc.args.section : 'overview_and_tips';
                const data = getSiteSectionById(sectionArg);
                this.callbacks.onToolLogged?.(
                  'get_nl_site_info',
                  fc.args ?? { section: sectionArg },
                  `section=${sectionArg}`,
                );
                functionResponses.push({
                  id: fc.id,
                  name: fc.name,
                  response: {
                    result: data,
                    scheduling: 'WHEN_IDLE',
                  },
                });
              } else if (fc?.name === 'set_elohim_expression') {
                functionResponses.push(this.handleElohimExpressionCall(fc));
              }
            }
            if (functionResponses.length > 0 && ws.readyState === WebSocket.OPEN) {
              try {
                ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
              } catch {
                // Ignore transient send failure
              }
            }
          } else {
            void this.resolveAsyncToolCalls(ws, fnCalls);
          }
        }

        const content = msg.serverContent;
        if (!content) return;

        if (content.interrupted) {
          this.cancelInFlightTools();
          this.flushOutputAudio();
          stopActiveSfx();
          this.flushArchiveTurnBuffers(false, true);
          this.assistantCaptionBuffer = '';
          this.setPhase(this.isThinkingInProgress ? 'thinking' : 'listening');
          return;
        }

        if (content.interactionStatus === 'IN_PROGRESS') {
          this.isThinkingInProgress = true;
          if (this.activeOutputSources.size === 0) {
            this.setPhase('thinking');
          }
        } else if (content.interactionStatus === 'IDLE') {
          this.isThinkingInProgress = false;
          if (this.activeOutputSources.size === 0 && this.setupComplete) {
            this.setPhase('listening');
          }
        }

        if (content.inputTranscription?.text) {
          this.emitActivity('user');
          this.flushArchiveTurnBuffers(false, true);
          this.archiveUserTurnBuffer += content.inputTranscription.text;
          this.userCaptionBuffer += content.inputTranscription.text;
          this.callbacks.onUserTranscript?.(this.userCaptionBuffer.trim());
        }

        if (content.outputTranscription?.text) {
          this.emitActivity('assistant');
          this.flushArchiveTurnBuffers(true, false);
          this.archiveAssistantTurnBuffer += content.outputTranscription.text;
          this.assistantCaptionBuffer += content.outputTranscription.text;
          this.callbacks.onAssistantTranscript?.(this.assistantCaptionBuffer.trim());
        }

        const groundingChunks = content.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks) && groundingChunks.length > 0) {
          const links: GroundingLink[] = [];
          const seen = new Set<string>();
          for (const chunk of groundingChunks) {
            const uri = chunk?.web?.uri?.trim();
            if (!uri || seen.has(uri)) continue;
            seen.add(uri);
            links.push({
              title: chunk?.web?.title?.trim() || uri,
              uri,
            });
          }
          if (links.length > 0) {
            this.callbacks.onGroundingLinks?.(links);
          }
        }

        const parts = content.modelTurn?.parts;
        if (Array.isArray(parts)) {
          for (const part of parts) {
            const inline = part?.inlineData;
            if (inline?.data && (!inline.mimeType || inline.mimeType.startsWith('audio/pcm'))) {
              this.enqueueOutputPcm(inline.data);
            }
          }
        }

        if (content.turnComplete || content.generationComplete) {
          this.flushArchiveTurnBuffers(true, Boolean(content.turnComplete));
          // Reset turn transcript accumulators for the next conversational exchange
          if (this.userCaptionBuffer) {
            this.userCaptionBuffer = '';
          }
          if (content.turnComplete && this.assistantCaptionBuffer) {
            // Keep visible until next assistant response starts
            if (this.captionClearTimer !== null) {
              window.clearTimeout(this.captionClearTimer);
            }
            this.captionClearTimer = window.setTimeout(() => {
              this.captionClearTimer = null;
              if (this.activeOutputSources.size === 0) {
                this.assistantCaptionBuffer = '';
              }
            }, 3500);
          }
        }
      };

      ws.onerror = () => {
        if (!this.setupComplete && errorGraceTimer === null) {
          // Wait briefly so ws.onclose can supply the actual CloseEvent code & reason
          errorGraceTimer = window.setTimeout(() => {
            if (setupTimeout !== null) {
              window.clearTimeout(setupTimeout);
              setupTimeout = null;
            }
            finish(false, { stage, code: 1006, reason: 'socket_error' });
          }, 180);
        }
      };

      ws.onclose = (ev: CloseEvent) => {
        if (setupTimeout !== null) {
          window.clearTimeout(setupTimeout);
          setupTimeout = null;
        }
        if (!this.setupComplete) {
          finish(false, {
            stage,
            code: typeof ev?.code === 'number' ? ev.code : 1006,
            reason: (ev?.reason || '').trim().slice(0, 140) || 'closed_before_setup',
          });
          return;
        }
        if (!this.intentionalClose) {
          if (this.resumeHandle) {
            void this.reconnectWithResume();
          } else {
            this.callbacks.onDiagnostic?.({
              stage,
              code: typeof ev?.code === 'number' ? ev.code : undefined,
              reason: (ev?.reason || '').trim().slice(0, 140) || 'session_closed',
            });
            this.callbacks.onError?.('انتهت جلسة المكالمة.');
            this.setPhase('idle');
            void this.stop();
          }
        }
      };
    });
  }

  private async reconnectWithResume(): Promise<void> {
    if (this.intentionalClose) return;
    const prevWs = this.ws;
    this.ws = null;
    this.setupComplete = false;
    if (prevWs) {
      try {
        prevWs.onclose = null;
        prevWs.onerror = null;
        prevWs.close(1000, 'resume');
      } catch {}
    }
    try {
      await this.openWebSocketWithFallback();
    } catch {
      this.callbacks.onError?.('انقطع الاتصال، يرجى إعادة المحاولة.');
      this.setPhase('error');
      await this.stop({ preserveErrorPhase: true });
    }
  }

  private handleElohimExpressionCall(fc: {
    id?: string;
    name?: string;
    args?: Record<string, unknown>;
  }): {
    id?: string;
    name: string;
    response: { result: { ok: boolean; applied: string }; scheduling: 'SILENT' };
  } {
    const rawExpr = typeof fc.args?.expression === 'string' ? fc.args.expression.trim().toLowerCase() : '';
    const rawDuration = typeof fc.args?.durationMs === 'number' && Number.isFinite(fc.args.durationMs)
      ? Math.min(4500, Math.max(1200, Math.round(fc.args.durationMs)))
      : 2400;

    if (!rawExpr || rawExpr === 'neutral') {
      emitElohimReaction({ source: 'model', face: 'none', pose: 'none', durationMs: 0, priority: 1 });
    } else if (isElohimAnimId(rawExpr)) {
      emitElohimReaction({
        source: 'model',
        face: 'none',
        pose: 'none',
        animId: rawExpr,
        animPriority: 'call_explicit',
        durationMs: rawDuration,
        priority: 1,
      });
    } else {
      const resolved = resolveElohimMood(rawExpr);
      if (resolved) {
        emitElohimReaction({
          source: 'model',
          face: resolved.face,
          pose: resolved.pose,
          durationMs: rawDuration,
          priority: 1,
        });
      }
    }

    const applied = rawExpr || 'neutral';
    this.callbacks.onToolLogged?.('set_elohim_expression', fc.args ?? {}, `applied=${applied}`);
    return {
      id: fc.id,
      name: fc.name ?? 'set_elohim_expression',
      response: {
        result: { ok: true, applied },
        scheduling: 'SILENT',
      },
    };
  }

  private async resolveAsyncToolCalls(
    ws: WebSocket,
    fnCalls: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>,
  ): Promise<void> {
    this.cancelInFlightTools();
    const epoch = this.toolEpoch;
    const abortController = new AbortController();
    this.activeToolAbort = abortController;
    const { signal } = abortController;

    const responses = await Promise.all(
      fnCalls.map(async (fc) => {
        if (signal.aborted || epoch !== this.toolEpoch) return null;
        if (fc?.name === 'get_nl_site_info') {
          const sectionArg =
            typeof fc.args?.section === 'string' ? fc.args.section : 'overview_and_tips';
          if (sectionArg === 'web_search') {
            const webQuery =
              typeof fc.args?.webQuery === 'string' ? fc.args.webQuery.trim().slice(0, 200) : '';
            if (!webQuery) {
              const fallback = {
                ok: false,
                query: '',
                summary: 'Missing webQuery parameter for web_search.',
              };
              this.callbacks.onToolLogged?.(
                'get_nl_site_info',
                fc.args ?? { section: 'web_search' },
                'web_search:missing_query',
              );
              return {
                id: fc.id,
                name: fc.name,
                response: {
                  result: fallback,
                  scheduling: 'WHEN_IDLE' as const,
                },
              };
            }

            const workerHttpOrigin = getWorkerHttpOrigin();
            const controller = new AbortController();
            const onParentAbort = () => controller.abort();
            if (signal.aborted) {
              controller.abort();
            } else {
              signal.addEventListener('abort', onParentAbort, { once: true });
            }
            const timer = window.setTimeout(() => controller.abort(), 4500);
            try {
              const res = await fetch(
                `${workerHttpOrigin}/call/web-search?q=${encodeURIComponent(webQuery)}`,
                {
                  method: 'GET',
                  headers: { Accept: 'application/json' },
                  signal: controller.signal,
                },
              );
              let data: { ok?: boolean; summary?: string; results?: unknown[]; error?: string } | null = null;
              try {
                data = (await res.json()) as {
                  ok?: boolean;
                  summary?: string;
                  results?: unknown[];
                  error?: string;
                };
              } catch {
                data = null;
              }
              const summaryText =
                res.ok && data?.ok && typeof data.summary === 'string' && data.summary.trim()
                  ? data.summary.trim().slice(0, 1200)
                  : 'Live web search returned no results right now; answer candidly from your knowledge or let the caller know.';
              const resultPayload = {
                ok: Boolean(res.ok && data?.ok),
                section: 'web_search',
                query: webQuery,
                summary: summaryText,
              };
              this.callbacks.onToolLogged?.(
                'get_nl_site_info',
                fc.args ?? { section: 'web_search', webQuery },
                `web_search:${webQuery.slice(0, 60)}`,
              );
              return {
                id: fc.id,
                name: fc.name,
                response: {
                  result: resultPayload,
                  scheduling: 'WHEN_IDLE' as const,
                },
              };
            } catch {
              const offlinePayload = {
                ok: false,
                section: 'web_search',
                query: webQuery,
                summary:
                  'Live web search timed out or is currently offline; answer briefly from general knowledge or tell the caller candidly.',
              };
              this.callbacks.onToolLogged?.(
                'get_nl_site_info',
                fc.args ?? { section: 'web_search', webQuery },
                `web_search_error:${webQuery.slice(0, 60)}`,
              );
              return {
                id: fc.id,
                name: fc.name,
                response: {
                  result: offlinePayload,
                  scheduling: 'WHEN_IDLE' as const,
                },
              };
            } finally {
              window.clearTimeout(timer);
              signal.removeEventListener('abort', onParentAbort);
            }
          }

          const localData = getSiteSectionById(sectionArg);
          this.callbacks.onToolLogged?.(
            'get_nl_site_info',
            fc.args ?? { section: sectionArg },
            `section=${sectionArg}`,
          );
          return {
            id: fc.id,
            name: fc.name,
            response: {
              result: localData,
              scheduling: 'WHEN_IDLE' as const,
            },
          };
        }
        if (fc?.name === 'control_nl_site') {
          try {
            const result = this.callbacks.onSiteControlCall
              ? await this.raceToolWithTimeout(
                  (toolSignal) => this.callbacks.onSiteControlCall!(fc.args ?? {}, toolSignal),
                  ASYNC_TOOL_TIMEOUT_MS,
                  signal,
                )
              : { ok: false, message: 'Site control bridge unavailable.' };
            if (signal.aborted || epoch !== this.toolEpoch) return null;
            const summary =
              result && typeof result === 'object' && 'message' in result
                ? String((result as Record<string, unknown>).message || '')
                : JSON.stringify(result ?? '');
            this.callbacks.onToolLogged?.('control_nl_site', fc.args ?? {}, summary);
            return {
              id: fc.id,
              name: fc.name,
              response: {
                result,
                scheduling: 'WHEN_IDLE' as const,
              },
            };
          } catch (err) {
            if (signal.aborted || epoch !== this.toolEpoch) return null;
            const isTimeout = err instanceof Error && err.message === 'TOOL_TIMEOUT';
            return {
              id: fc.id,
              name: fc.name,
              response: {
                result: {
                  ok: false,
                  errorCode: isTimeout ? 'TIMEOUT' : 'EXECUTION_FAILED',
                  message: isTimeout
                    ? 'Site control action timed out.'
                    : err instanceof Error
                      ? err.message
                      : 'Control dispatch failed.',
                },
                scheduling: 'WHEN_IDLE' as const,
              },
            };
          }
        }
        if (fc?.name === 'present_nl_content') {
          try {
            const result = this.callbacks.onPresentMediaCall
              ? await this.raceToolWithTimeout(
                  (toolSignal) => this.callbacks.onPresentMediaCall!(fc.args ?? {}, toolSignal),
                  ASYNC_TOOL_TIMEOUT_MS,
                  signal,
                )
              : { ok: false, message: 'Media presenter bridge unavailable.' };
            if (signal.aborted || epoch !== this.toolEpoch) return null;
            const summary =
              result && typeof result === 'object' && 'presented' in result
                ? `presented=${String((result as Record<string, unknown>).presented)}`
                : JSON.stringify(result ?? '');
            this.callbacks.onToolLogged?.('present_nl_content', fc.args ?? {}, summary);
            return {
              id: fc.id,
              name: fc.name,
              response: {
                result,
                scheduling: 'WHEN_IDLE' as const,
              },
            };
          } catch (err) {
            if (signal.aborted || epoch !== this.toolEpoch) return null;
            const isTimeout = err instanceof Error && err.message === 'TOOL_TIMEOUT';
            return {
              id: fc.id,
              name: fc.name,
              response: {
                result: {
                  ok: false,
                  message: isTimeout
                    ? 'Media presentation timed out.'
                    : err instanceof Error
                      ? err.message
                      : 'Media presentation failed.',
                },
                scheduling: 'WHEN_IDLE' as const,
              },
            };
          }
        }
        if (fc?.name === 'play_sound_effect') {
          try {
            // Wait 120ms for any in-flight syllable to settle, then flush residual buffered audio for clean zero-overlap SFX
            if (this.activeOutputSources.size > 0 && typeof window !== 'undefined') {
              await new Promise((resolve) => window.setTimeout(resolve, 120));
            }
            if (this.intentionalClose || signal.aborted || epoch !== this.toolEpoch) return null;
            this.flushOutputAudio();

            const rawResult = this.callbacks.onPlaySfxCall
              ? await this.raceToolWithTimeout(
                  (toolSignal) => this.callbacks.onPlaySfxCall!(fc.args ?? {}, toolSignal),
                  ASYNC_TOOL_TIMEOUT_MS,
                  signal,
                )
              : { ok: false, skippedReason: 'sfx_bridge_unavailable' };
            if (this.intentionalClose || signal.aborted || epoch !== this.toolEpoch) return null;

            const rec =
              rawResult && typeof rawResult === 'object'
                ? (rawResult as Record<string, unknown>)
                : {};
            const ok = rec.ok === true;
            const resultPayload = ok
              ? {
                  ok: true,
                  played: rec.played ?? rec.id ?? fc.args?.id ?? null,
                  ...(typeof rec.durationSec === 'number' ? { durationSec: rec.durationSec } : {}),
                  ...(typeof rec.alreadyExpressed === 'string'
                    ? { alreadyExpressed: rec.alreadyExpressed }
                    : {}),
                  instruction:
                    'The sound effect has finished playing cleanly while you were silent. Continue speaking naturally now and NEVER repeat what the sound effect already said.',
                }
              : {
                  ok: false,
                  played: null,
                  skippedReason: rec.skippedReason ?? 'skipped',
                  instruction:
                    'The sound effect was skipped. Continue speaking naturally without mentioning any sound effect.',
                };

            this.callbacks.onToolLogged?.(
              'play_sound_effect',
              fc.args ?? {},
              JSON.stringify(resultPayload),
            );
            // Synchronous blocking toolResponse (NO scheduling: 'SILENT') so Gemini Live resumes cleanly right after SFX ends
            return {
              id: fc.id,
              name: fc.name,
              response: {
                result: resultPayload,
              },
            };
          } catch (err) {
            if (signal.aborted || epoch !== this.toolEpoch) return null;
            return {
              id: fc.id,
              name: fc.name,
              response: {
                result: {
                  ok: false,
                  played: null,
                  skippedReason: err instanceof Error ? err.message : 'sfx_failed',
                  instruction:
                    'The sound effect failed to play. Continue speaking naturally without mentioning it.',
                },
              },
            };
          }
        }
        if (fc?.name === 'set_elohim_expression') {
          return this.handleElohimExpressionCall(fc);
        }
        return null;
      }),
    );

    if (this.activeToolAbort === abortController) {
      this.activeToolAbort = null;
    }

    const functionResponses = responses.filter((r): r is NonNullable<typeof r> => r !== null);
    if (
      epoch === this.toolEpoch &&
      !signal.aborted &&
      functionResponses.length > 0 &&
      ws.readyState === WebSocket.OPEN &&
      !this.intentionalClose
    ) {
      try {
        ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
      } catch {
        // Ignore transient send failure
      }
    }
  }

  private enqueueOutputPcm(base64: string): void {
    this.emitActivity('assistant');
    if (!this.audioCtx || !this.outputAnalyser) return;
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    const samples = base64Int16LeToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = this.audioCtx.createBuffer(1, samples.length, OUTPUT_SAMPLE_RATE);
    buffer.getChannelData(0).set(samples);

    const source = this.audioCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputAnalyser);

    const now = this.audioCtx.currentTime;
    if (this.nextPlaybackTime < now) {
      this.nextPlaybackTime = now + 0.018;
    }
    const startAt = this.nextPlaybackTime;
    this.nextPlaybackTime = startAt + buffer.duration;

    this.activeOutputSources.add(source);
    this.setPhase('speaking');

    source.onended = () => {
      this.activeOutputSources.delete(source);
      try {
        source.disconnect();
      } catch {
        // Ignore already disconnected node
      }
      source.buffer = null;
      if (this.activeOutputSources.size === 0 && this.setupComplete && !this.intentionalClose) {
        this.setPhase(this.isThinkingInProgress ? 'thinking' : 'listening');
      }
    };

    try {
      source.start(startAt);
    } catch {
      this.activeOutputSources.delete(source);
      try {
        source.disconnect();
      } catch {
        // Ignore already disconnected node
      }
      source.buffer = null;
    }
  }

  public flushOutputAudio(): void {
    for (const source of this.activeOutputSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    this.activeOutputSources.clear();
    this.nextPlaybackTime = 0;
  }

  public attachVideoStream(stream: MediaStream | null): void {
    this.stopVideoCaptureLoop();
    this.videoStream = stream;

    if (!stream) return;

    const videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.autoplay = true;
    videoEl.srcObject = stream;
    void videoEl.play().catch(() => {});
    this.videoElement = videoEl;

    const canvas =
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(320, 240)
        : document.createElement('canvas');
    this.videoCanvas = canvas;

    this.videoIntervalId = window.setInterval(() => {
      void this.captureAndSendVideoFrame();
    }, VIDEO_FPS_INTERVAL_MS);
  }

  private async captureAndSendVideoFrame(): Promise<void> {
    if (
      this.videoEncodeInFlight ||
      !this.setupComplete ||
      !this.ws ||
      this.ws.readyState !== WebSocket.OPEN ||
      !this.videoElement ||
      !this.videoCanvas ||
      !this.videoStream
    ) {
      return;
    }
    const vw = this.videoElement.videoWidth;
    const vh = this.videoElement.videoHeight;
    if (!vw || !vh) return;

    const scale = Math.min(1, MAX_VIDEO_DIM / Math.max(vw, vh));
    const w = Math.max(160, Math.round(vw * scale));
    const h = Math.max(120, Math.round(vh * scale));
    if (this.videoCanvas.width !== w) this.videoCanvas.width = w;
    if (this.videoCanvas.height !== h) this.videoCanvas.height = h;

    const ctx = this.videoCanvas.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (!ctx) return;
    ctx.drawImage(this.videoElement, 0, 0, w, h);

    this.videoEncodeInFlight = true;
    try {
      const blob =
        typeof OffscreenCanvas !== 'undefined' && this.videoCanvas instanceof OffscreenCanvas
          ? await this.videoCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.65 })
          : await new Promise<Blob | null>((resolve) => {
              (this.videoCanvas as HTMLCanvasElement).toBlob(resolve, 'image/jpeg', 0.65);
            });
      if (
        !blob ||
        this.intentionalClose ||
        !this.setupComplete ||
        !this.ws ||
        this.ws.readyState !== WebSocket.OPEN
      ) {
        return;
      }
      const base64 = uint8ToBase64(new Uint8Array(await blob.arrayBuffer()));
      if (!base64) return;

      try {
        this.ws.send(
          JSON.stringify({
            realtimeInput: {
              video: {
                mimeType: 'image/jpeg',
                data: base64,
              },
            },
          }),
        );
      } catch {
        // Ignore transient send failure
      }
    } catch {
      // Ignore transient frame encode failure
    } finally {
      this.videoEncodeInFlight = false;
    }
  }

  private stopVideoCaptureLoop(): void {
    if (this.videoIntervalId !== null) {
      window.clearInterval(this.videoIntervalId);
      this.videoIntervalId = null;
    }
    if (this.videoElement) {
      try {
        this.videoElement.pause();
        this.videoElement.srcObject = null;
      } catch {}
      this.videoElement = null;
    }
    this.videoCanvas = null;
    this.videoStream = null;
    this.videoEncodeInFlight = false;
  }

  public async stop(options?: { preserveErrorPhase?: boolean }): Promise<void> {
    this.flushArchiveTurnBuffers(true, true);
    this.intentionalClose = true;
    this.setupComplete = false;
    this.isThinkingInProgress = false;
    this.pending16kSamples = [];
    this.resumeHandle = null;

    this.cancelInFlightTools();
    if (this.goAwayTimer !== null) {
      window.clearTimeout(this.goAwayTimer);
      this.goAwayTimer = null;
    }
    if (this.captionClearTimer !== null) {
      window.clearTimeout(this.captionClearTimer);
      this.captionClearTimer = null;
    }
    this.detachMediaStateListeners();
    this.stopVideoCaptureLoop();
    this.flushOutputAudio();
    stopActiveSfx();

    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close(1000, 'user_ended');
      } catch {}
      this.ws = null;
    }

    if (this.inputWorkletNode) {
      try {
        this.inputWorkletNode.port.onmessage = null;
        this.inputWorkletNode.disconnect();
      } catch {}
      this.inputWorkletNode = null;
    }
    if (this.inputProcessor) {
      try {
        this.inputProcessor.onaudioprocess = null;
        this.inputProcessor.disconnect();
      } catch {}
      this.inputProcessor = null;
    }
    if (this.inputMuteGain) {
      try {
        this.inputMuteGain.disconnect();
      } catch {}
      this.inputMuteGain = null;
    }
    if (this.inputAnalyser) {
      try {
        this.inputAnalyser.disconnect();
      } catch {}
      this.inputAnalyser = null;
    }
    if (this.inputSource) {
      try {
        this.inputSource.disconnect();
      } catch {}
      this.inputSource = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      this.micStream = null;
    }

    if (this.outputRecordDest) {
      try {
        this.outputRecordDest.disconnect();
      } catch {}
      this.outputRecordDest = null;
    }
    if (this.outputAnalyser) {
      try {
        this.outputAnalyser.disconnect();
      } catch {}
      this.outputAnalyser = null;
    }
    if (this.audioCtx) {
      try {
        await this.audioCtx.close();
      } catch {}
      this.audioCtx = null;
    }

    if (!options?.preserveErrorPhase) {
      this.setPhase('idle');
    }
  }
}
