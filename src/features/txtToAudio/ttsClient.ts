/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless Cloudflare Worker client for `/studio/tts` and cached `/studio/tts/sample`.
 * Supports single-speaker (with automatic multi-chunk synthesis + lossless WAV stitching)
 * and multi-speaker dialogue synthesis. Never persists user text or main audio on any server.
 */

import { WORKER_STUDIO_BASE } from '../sub/audioChunker';
import {
  applyAutoInlineBreathTags,
  chunkTtsScript,
  stitchWavBlobs,
} from './ttsAudioUtils';
import type {
  TtsDialogueTurn,
  TtsMode,
  TtsModel,
  TtsSpeakerConfig,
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

// Session-scoped in-memory cache for the 30 prebuilt voice preview samples
const voiceSampleBlobCache = new Map<string, Blob>();

export async function fetchVoicePreviewSampleBlob(
  voiceName: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const cleanVoice = voiceName.trim();
  const cached = voiceSampleBlobCache.get(cleanVoice);
  if (cached) return cached;

  const res = await fetch(
    `${WORKER_STUDIO_BASE}/studio/tts/sample?voice=${encodeURIComponent(cleanVoice)}`,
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
    let errText = `تعذّر توليد الصوت حالياً (HTTP ${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: string; detail?: string };
      if (errJson?.error === 'text_too_long') {
        errText = 'النص أطول من الحد المسموح للمقطع الواحد. تم تقليل الحجم تلقائياً أو قسّمه لمقاطع أصغر.';
      } else if (errJson?.error === 'tts_all_models_failed' || errJson?.error === 'tts_key_missing') {
        errText = 'خدمة التوليد الصوتي مشغولة مؤقتاً. أعد المحاولة بعد قليل.';
      } else if (errJson?.detail) {
        errText = errJson.detail;
      }
    } catch {
      // ignore non-JSON error
    }
    throw new Error(errText);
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
    onProgress,
    signal,
  } = params;

  const trimmedStyle = stylePrompt.trim().slice(0, 600);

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
      .map((s) => ({ name: s.name.trim(), voice: s.voice.trim() || 'Charon' }));

    if (activeSpeakers.length === 0) {
      throw new Error('يرجى تحديد متحدث واحد على الأقل بأصوات صالحة.');
    }

    onProgress?.({
      chunkIndex: 1,
      totalChunks: 1,
      message: 'جاري توليد الحوار الصوتي الفوري...',
    });

    const res = await postStudioTtsChunk(
      {
        mode: 'multi',
        model,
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

  // Single-speaker mode with optional auto-tags and automatic multi-chunking
  const preparedText = autoInsertTags ? applyAutoInlineBreathTags(script) : script.trim();
  const chunks = chunkTtsScript(preparedText, 1850);
  if (chunks.length === 0) {
    throw new Error('يرجى كتابة أو لصق النص المراد تحويله إلى صوت.');
  }

  const effectiveVoice =
    customVoiceId && /^voice_[a-zA-Z0-9_-]{3,80}$/.test(customVoiceId.trim())
      ? customVoiceId.trim()
      : voice.trim() || 'Charon';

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

    const res = await postStudioTtsChunk(
      {
        mode: 'single',
        model,
        voice: effectiveVoice,
        style: trimmedStyle,
        text: chunks[i],
      },
      signal,
    );
    wavPieces.push(res.blob);
    lastModel = res.model || lastModel;
  }

  const finalWav = wavPieces.length > 1 ? await stitchWavBlobs(wavPieces) : wavPieces[0];
  return {
    wavBlob: finalWav,
    model: lastModel,
    chunksCount: chunks.length,
  };
}
