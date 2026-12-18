/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless Cloudflare Worker client for:
 * - `GET /studio/tts/voices` (24-Hour Edge-Cached Extended Voice Library Catalog)
 * - `GET /studio/tts/sample` (3-Tier Permanently Cached Voice Preview Samples)
 * - `POST /studio/tts` (Stateless Single-Speaker & Multi-Speaker Dialogue Synthesis)
 *
 * Never persists user text or main synthesized audio on any server.
 */

import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import {
  applyAutoInlineBreathTags,
  chunkTtsScript,
  stitchWavBlobs,
} from './ttsAudioUtils';
import {
  DEFAULT_FLUX_SETTINGS,
  EXTENDED_VOICE_ID_RE,
  OFFICIAL_TTS_VOICES,
  featuredVoiceToCatalogEntry,
  isDeepgramVoiceId,
  normalizeFluxSettings,
  type DeepgramFluxSettings,
  type ExtendedVoiceCatalogEntry,
  type TtsDialogueTurn,
  type TtsMode,
  type TtsModel,
  type TtsSpeakerConfig,
} from './ttsConstants';

export interface StudioTtsProgress {
  chunkIndex: number;
  totalChunks: number;
  message: string;
}

export interface StudioTtsSynthesisResult {
  wavBlob: Blob;
  model: string | null;
  chunksCount: number;
}

export interface FetchExtendedVoicesParams {
  languageCode?: string;
  gender?: string;
  pitch?: string;
  context?: string;
  provider?: string;
  search?: string;
  pageSize?: number;
  pageToken?: string;
  signal?: AbortSignal;
}

export interface FetchExtendedVoicesResponse {
  ok: boolean;
  voices: ExtendedVoiceCatalogEntry[];
  speechifyEnabled?: boolean;
  deepgramEnabled?: boolean;
  nextPageToken?: string;
}

// Session-scoped in-memory cache for voice preview sample blobs
const voiceSampleBlobCache = new Map<string, Blob>();

/**
 * Fetches the Extended Voice Library catalog from `GET /studio/tts/voices`.
 */
export async function fetchExtendedVoiceCatalog(
  params: FetchExtendedVoicesParams = {},
): Promise<FetchExtendedVoicesResponse> {
  const url = new URL(`${WORKER_STUDIO_BASE}/studio/tts/voices`);
  if (params.languageCode && params.languageCode !== 'all') {
    url.searchParams.set('language_code', params.languageCode);
  }
  if (params.gender && params.gender !== 'all') {
    url.searchParams.set('gender', params.gender);
  }
  if (params.pitch && params.pitch !== 'all') {
    url.searchParams.set('pitch', params.pitch);
  }
  if (params.context && params.context !== 'all') {
    url.searchParams.set('context', params.context);
  }
  if (params.provider && params.provider !== 'all') {
    url.searchParams.set('provider', params.provider);
  }
  if (params.search && params.search.trim()) {
    url.searchParams.set('search', params.search.trim());
  }
  url.searchParams.set('page_size', String(params.pageSize ?? 60));
  if (params.pageToken && params.pageToken.trim()) {
    url.searchParams.set('page_token', params.pageToken.trim());
  }

  const res = await fetch(url.toString(), {
    method: 'GET',
    signal: params.signal,
  });

  if (!res.ok) {
    throw new Error('تعذّر تحميل المكتبة الموسّعة للأصوات حالياً.');
  }

  const data = (await res.json()) as {
    ok?: boolean;
    voices?: ExtendedVoiceCatalogEntry[];
    speechifyEnabled?: boolean;
    deepgramEnabled?: boolean;
    nextPageToken?: string;
  };

  const voices = Array.isArray(data?.voices)
    ? data.voices
    : OFFICIAL_TTS_VOICES.map(featuredVoiceToCatalogEntry);

  return {
    ok: true,
    voices,
    speechifyEnabled: Boolean(
      data?.speechifyEnabled ||
        voices.some((v) => v.provider === 'speechify' || v.id.startsWith('speechify_')),
    ),
    deepgramEnabled: Boolean(
      data?.deepgramEnabled ||
        voices.some((v) => v.provider === 'deepgram' || isDeepgramVoiceId(v.id)),
    ),
    nextPageToken:
      typeof data?.nextPageToken === 'string' && data.nextPageToken.trim()
        ? data.nextPageToken.trim()
        : undefined,
  };
}

export async function fetchVoicePreviewSampleBlob(
  voiceName: string,
  signal?: AbortSignal,
  languageCode?: string,
): Promise<Blob> {
  const cleanVoice = voiceName.trim();
  const cached = voiceSampleBlobCache.get(cleanVoice);
  if (cached) return cached;

  const langQuery =
    languageCode && languageCode.trim()
      ? `&lang=${encodeURIComponent(languageCode.trim())}`
      : '';

  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/tts/sample?voice=${encodeURIComponent(cleanVoice)}${langQuery}`,
    {
      method: 'GET',
      signal,
    },
  );

  if (!res.ok) {
    throw new Error(`تعذّر تحميل نموذج معاينة الصوت (${cleanVoice})`);
  }

  const blob = await res.blob();
  if (!blob.size) {
    throw new Error('ملف معاينة الصوت فارغ.');
  }

  voiceSampleBlobCache.set(cleanVoice, blob);
  return blob;
}

async function postStudioTtsChunk(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ blob: Blob; model: string | null }> {
  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    let errText = 'الخدمة مشغولة حالياً، أعد المحاولة بعد قليل.';
    let debugDetail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { error?: string; detail?: string };
      if (errJson?.error || errJson?.detail) {
        debugDetail = `HTTP ${res.status} (${errJson.error || 'error'}): ${errJson.detail || ''}`.trim();
      }
      if (errJson?.error === 'text_too_long') {
        errText =
          'النص أطول من الحد المسموح للمقطع الواحد. تم تقليل الحجم تلقائياً أو قسّمه لمقاطع أصغر.';
      }
    } catch {
      // ignore non-JSON error
    }
    const err = new Error(errText) as Error & { debugDetail?: string };
    err.debugDetail = debugDetail;
    throw err;
  }

  const blob = await res.blob();
  if (!blob.size) {
    throw new Error('الخادم أعاد ملفاً صوتياً فارغاً. أعد المحاولة.');
  }

  return {
    blob,
    model: res.headers.get('X-TTS-Model'),
  };
}

export async function synthesizeStudioTts(params: {
  mode: TtsMode;
  model: TtsModel;
  voice: string;
  customVoiceId?: string;
  stylePrompt: string;
  script: string;
  autoInsertTags: boolean;
  speakers: TtsSpeakerConfig[];
  turns: TtsDialogueTurn[];
  fluxSettings?: DeepgramFluxSettings;
  onProgress?: (ev: StudioTtsProgress) => void;
  signal?: AbortSignal;
}): Promise<StudioTtsSynthesisResult> {
  const {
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
    onProgress,
    signal,
  } = params;

  const trimmedStyle = stylePrompt.trim().slice(0, 600);
  const resolvedFlux = normalizeFluxSettings(fluxSettings ?? DEFAULT_FLUX_SETTINGS);
  const fallbackGeminiModel: TtsModel =
    model === 'deepgram-flux-v2' ? 'gemini-3.8-flash-tts' : model;

  if (mode === 'multi') {
    const validTurns = turns
      .map((t) => ({
        speaker: t.speaker.trim(),
        text: t.text.trim(),
      }))
      .filter((t) => t.speaker && t.text);

    if (validTurns.length === 0) {
      throw new Error('يرجى إضافة جملة واحدة على الأقل في الحوار قبل التوليد.');
    }

    const activeSpeakerNames = new Set(validTurns.map((t) => t.speaker));
    const activeSpeakers = speakers
      .filter((s) => activeSpeakerNames.has(s.name.trim()))
      .map((s) => ({
        name: s.name.trim(),
        voice:
          s.voice.trim() && EXTENDED_VOICE_ID_RE.test(s.voice.trim())
            ? s.voice.trim()
            : 'Charon',
      }));

    if (activeSpeakers.length === 0) {
      throw new Error('يرجى تحديد متحدث واحد على الأقل بأصوات صالحة.');
    }

    const hasDeepgramSpeaker = activeSpeakers.some((s) => isDeepgramVoiceId(s.voice));
    if (hasDeepgramSpeaker) {
      const speakerVoiceMap = new Map<string, string>();
      for (const s of activeSpeakers) {
        speakerVoiceMap.set(s.name, s.voice);
      }

      const turnPieces: Blob[] = [];
      let lastModel: string | null = null;

      for (let i = 0; i < validTurns.length; i++) {
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const turn = validTurns[i];
        const turnVoice = speakerVoiceMap.get(turn.speaker) || activeSpeakers[0].voice;
        const turnIsDeepgram = isDeepgramVoiceId(turnVoice);

        onProgress?.({
          chunkIndex: i + 1,
          totalChunks: validTurns.length,
          message: `جاري توليد جملة ${i + 1} من ${validTurns.length}...`,
        });

        const turnPayload: Record<string, unknown> = turnIsDeepgram
          ? {
              mode: 'single',
              model: 'deepgram-flux-v2',
              voice: turnVoice,
              text: turn.text,
              speed: resolvedFlux.speed,
              expressivity: resolvedFlux.expressivity,
              normalizeVolume: resolvedFlux.normalizeVolume,
            }
          : {
              mode: 'single',
              model: fallbackGeminiModel,
              voice: turnVoice,
              style: trimmedStyle,
              text: turn.text,
            };

        const res = await postStudioTtsChunk(turnPayload, signal);
        turnPieces.push(res.blob);
        lastModel = res.model || lastModel;
      }

      const finalWav = turnPieces.length > 1 ? await stitchWavBlobs(turnPieces) : turnPieces[0];
      return {
        wavBlob: finalWav,
        model: lastModel,
        chunksCount: validTurns.length,
      };
    }

    onProgress?.({
      chunkIndex: 1,
      totalChunks: 1,
      message: 'جاري توليد الحوار الصوتي الفوري...',
    });

    const res = await postStudioTtsChunk(
      {
        mode: 'multi',
        model: fallbackGeminiModel,
        style: trimmedStyle,
        speakers: activeSpeakers,
        turns: validTurns,
      },
      signal,
    );

    return {
      wavBlob: res.blob,
      model: res.model,
      chunksCount: 1,
    };
  }

  // Single-speaker mode: determine effective voice before auto-tag insertion
  const trimmedCustom = customVoiceId ? customVoiceId.trim() : '';
  const effectiveVoice =
    trimmedCustom && EXTENDED_VOICE_ID_RE.test(trimmedCustom)
      ? trimmedCustom
      : voice.trim() && EXTENDED_VOICE_ID_RE.test(voice.trim())
        ? voice.trim()
        : 'Charon';

  const isDeepgramVoice = isDeepgramVoiceId(effectiveVoice);

  // Skip Gemini-specific <breath> / <short pause> auto-insertion for Deepgram Flux voices
  const preparedText =
    autoInsertTags && !isDeepgramVoice ? applyAutoInlineBreathTags(script) : script.trim();
  const chunks = chunkTtsScript(preparedText, 1850);
  if (chunks.length === 0) {
    throw new Error('يرجى كتابة أو لصق النص المراد تحويله إلى صوت.');
  }

  const NEURAL_PRESET_VOICES = new Set([
    'kokoro_tts',
    'qwen3_tts',
    'dia_1_6b',
    'vibevoice_1_5b',
  ]);

  const wavPieces: Blob[] = [];
  let lastModel: string | null = null;

  for (let i = 0; i < chunks.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    onProgress?.({
      chunkIndex: i + 1,
      totalChunks: chunks.length,
      message:
        chunks.length === 1
          ? 'جاري توليد التسجيل الصوتي الفوري...'
          : `جاري توليد المقطع ${i + 1} من ${chunks.length} ودمجه تلقائياً...`,
    });

    let chunkHandledByNeuralSpace = false;
    if (NEURAL_PRESET_VOICES.has(effectiveVoice)) {
      try {
        const startRes = await fetch(`${WORKER_STUDIO_BASE}/studio/voice-clone/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelId: effectiveVoice,
            text: chunks[i],
            instructPrompt: trimmedStyle,
            language: 'ar',
          }),
          signal,
        });
        const startData = await startRes.json().catch(() => null);
        if (startRes.ok && startData?.ok && startData?.jobToken) {
          const jobToken = String(startData.jobToken);
          const startedAt = Date.now();
          while (Date.now() - startedAt < 45_000) {
            if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
            await new Promise((r) => setTimeout(r, 2000));
            const pollRes = await fetch(
              `${WORKER_STUDIO_BASE}/studio/voice-clone/poll?jobToken=${encodeURIComponent(jobToken)}`,
              { signal },
            );
            const pollData = await pollRes.json().catch(() => null);
            if (pollData?.status === 'completed' && pollData?.audioUrl) {
              const audioRes = await fetch(String(pollData.audioUrl), { signal });
              if (audioRes.ok) {
                const audioBlob = await audioRes.blob();
                if (audioBlob.size > 100) {
                  wavPieces.push(audioBlob);
                  lastModel = effectiveVoice;
                  chunkHandledByNeuralSpace = true;
                }
              }
              break;
            }
            if (pollData?.status === 'failed') break;
          }
        }
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') throw e;
        // Fall through seamlessly to standard studio TTS
      }
    }

    if (!chunkHandledByNeuralSpace) {
      const payload: Record<string, unknown> = isDeepgramVoice
        ? {
            mode: 'single',
            model: 'deepgram-flux-v2',
            voice: effectiveVoice,
            text: chunks[i],
            speed: resolvedFlux.speed,
            expressivity: resolvedFlux.expressivity,
            normalizeVolume: resolvedFlux.normalizeVolume,
          }
        : {
            mode: 'single',
            model: fallbackGeminiModel,
            voice: NEURAL_PRESET_VOICES.has(effectiveVoice) ? 'Charon' : effectiveVoice,
            style: trimmedStyle,
            text: chunks[i],
          };

      const res = await postStudioTtsChunk(payload, signal);
      wavPieces.push(res.blob);
      lastModel = res.model || lastModel;
    }
  }

  const finalWav = wavPieces.length > 1 ? await stitchWavBlobs(wavPieces) : wavPieces[0];
  return {
    wavBlob: finalWav,
    model: lastModel,
    chunksCount: chunks.length,
  };
}
