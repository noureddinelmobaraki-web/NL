/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 1-Click Auto-Captions Engine for NL Vid Edit.
 * Mixes unmuted timeline audio locally in browser memory to 16kHz Mono MP3/WAV,
 * sends statelessly to POST /studio/whisper, and builds synchronized karaoke Caption clips.
 */

import type { SubLanguage, WhisperSegment, WhisperWord } from '../sub/types';
import {
  MP3_BITRATE_KBPS,
  WORKER_STUDIO_BASE,
  encodeMonoMp3Blob,
  encodeMonoPcmWavBlob,
  planSilenceSnappedChunks,
  stitchChunkWords,
} from '../sub/audioChunker';
import {
  DEFAULT_CAPTION_STYLE,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  createVidId,
  type OverlayCaptionClip,
  type TimedWord,
  type VidProjectState,
} from './vidEdit.types';
import { computeProjectDuration } from './motionMath';

const SAMPLE_RATE_16K = 16000;
const MAX_CHUNK_SEC = 450; // ~4.2 MB at 128 kbps mono MP3

export function wordsAndSegmentsToCaptionClips(
  words: WhisperWord[],
  segments: WhisperSegment[] | undefined,
  trackId: string,
): OverlayCaptionClip[] {
  const clips: OverlayCaptionClip[] = [];

  if (words && words.length > 0) {
    const cleanWords: TimedWord[] = words
      .map((w) => ({
        word: (w.word || '').trim(),
        startSec: Math.max(0, Number(w.start) || 0),
        endSec: Math.max(0, Number(w.end) || Number(w.start) + 0.15),
      }))
      .filter((w) => w.word.length > 0);

    // Group words cleanly into 3..5 word readable captions or split on pauses > 0.55s
    let bucket: TimedWord[] = [];
    const flushBucket = () => {
      if (bucket.length === 0) return;
      const startSec = bucket[0].startSec;
      const endSec = Math.max(startSec + 0.35, bucket[bucket.length - 1].endSec);
      clips.push({
        id: createVidId('cap'),
        trackId,
        kind: 'caption',
        text: bucket.map((w) => w.word).join(' '),
        startSec: Math.round(startSec * 1000) / 1000,
        durationSec: Math.round((endSec - startSec) * 1000) / 1000,
        transform: { ...DEFAULT_TRANSFORM, y: DEFAULT_CAPTION_STYLE.positionY },
        keyframes: [],
        transitionIn: { ...DEFAULT_TRANSITION },
        transitionOut: { ...DEFAULT_TRANSITION },
        style: { ...DEFAULT_CAPTION_STYLE },
        words: bucket,
      });
      bucket = [];
    };

    for (let i = 0; i < cleanWords.length; i++) {
      const cur = cleanWords[i];
      const prev = bucket[bucket.length - 1];
      const gap = prev ? cur.startSec - prev.endSec : 0;
      const prevEndsSentence = prev ? /[.!؟?!,،]$/.test(prev.word) : false;

      if (bucket.length >= 5 || (bucket.length >= 2 && (gap > 0.55 || prevEndsSentence))) {
        flushBucket();
      }
      bucket.push(cur);
    }
    flushBucket();
    return clips;
  }

  if (segments && segments.length > 0) {
    for (const seg of segments) {
      const text = (seg.text || '').trim();
      if (!text) continue;
      const startSec = Math.max(0, Number(seg.start) || 0);
      const endSec = Math.max(startSec + 0.4, Number(seg.end) || startSec + 1.5);
      clips.push({
        id: createVidId('cap'),
        trackId,
        kind: 'caption',
        text,
        startSec: Math.round(startSec * 1000) / 1000,
        durationSec: Math.round((endSec - startSec) * 1000) / 1000,
        transform: { ...DEFAULT_TRANSFORM, y: DEFAULT_CAPTION_STYLE.positionY },
        keyframes: [],
        transitionIn: { ...DEFAULT_TRANSITION },
        transitionOut: { ...DEFAULT_TRANSITION },
        style: { ...DEFAULT_CAPTION_STYLE },
        words: [{ word: text, startSec, endSec }],
      });
    }
  }

  return clips;
}

export async function extractTimelineMonoAudio16k(
  project: VidProjectState,
): Promise<{ samples: Float32Array; duration: number }> {
  const duration = computeProjectDuration(project);
  const hasSolo = project.tracks.some((t) => t.solo);

  const audibleMedia = project.mediaClips.filter((c) => {
    if (c.kind !== 'video' || c.muted || c.volume <= 0) return false;
    const t = project.tracks.find((tr) => tr.id === c.trackId);
    return !t?.muted && (!hasSolo || Boolean(t?.solo));
  });

  const audibleAudio = project.audioClips.filter((c) => {
    if (c.muted || c.volume <= 0) return false;
    const t = project.tracks.find((tr) => tr.id === c.trackId);
    return !t?.muted && (!hasSolo || Boolean(t?.solo));
  });

  const allSources = [...audibleMedia, ...audibleAudio];
  if (allSources.length === 0) {
    throw new Error('لا توجد مقاطع صوتية أو فيديو مفعّلة في المسار لتوليد الترجمة.');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  if (!AudioCtx || !OfflineCtx) {
    throw new Error('المتصفح لا يدعم Web Audio API لاستخراج الصوت.');
  }

  const decodeCtx = new AudioCtx();
  const decodedCache = new Map<string, AudioBuffer>();

  try {
    for (const clip of allSources) {
      if (decodedCache.has(clip.sourceUrl)) continue;
      try {
        const resp = await fetch(clip.sourceUrl);
        if (!resp.ok) continue;
        const buf = await resp.arrayBuffer();
        const audioBuf = await decodeCtx.decodeAudioData(buf);
        decodedCache.set(clip.sourceUrl, audioBuf);
      } catch {
        /* clip may have no audio stream */
      }
    }
  } finally {
    await decodeCtx.close().catch(() => {});
  }

  if (decodedCache.size === 0) {
    throw new Error('المقاطع الحالية لا تحتوي على قناة صوتية قابلة للتحليل.');
  }

  const totalSamples = Math.max(SAMPLE_RATE_16K, Math.ceil(duration * SAMPLE_RATE_16K));
  const offline = new OfflineCtx(1, totalSamples, SAMPLE_RATE_16K);

  for (const clip of allSources) {
    const buffer = decodedCache.get(clip.sourceUrl);
    if (!buffer) continue;
    const src = offline.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = Math.max(0.25, clip.speed || 1);

    const gain = offline.createGain();
    gain.gain.value = Math.max(0, Math.min(1.5, clip.volume));

    src.connect(gain);
    gain.connect(offline.destination);

    const sourceDuration = Math.max(0.05, clip.outSec - clip.inSec);
    src.start(clip.startSec, clip.inSec, sourceDuration);
  }

  const rendered = await offline.startRendering();
  return {
    samples: new Float32Array(rendered.getChannelData(0)),
    duration,
  };
}

export async function generateAutoCaptionsFromTimeline(options: {
  project: VidProjectState;
  targetTrackId: string;
  language?: SubLanguage;
  onProgress?: (pct: number, message: string) => void;
  signal?: AbortSignal;
}): Promise<OverlayCaptionClip[]> {
  const { project, targetTrackId, language = 'auto', onProgress, signal } = options;

  onProgress?.(12, 'استخراج ودمج المسار الصوتي محلياً...');
  const { samples } = await extractTimelineAudioForAutoCaptions(project);

  const plans = planSilenceSnappedChunks(samples, SAMPLE_RATE_16K, MAX_CHUNK_SEC);
  let stitchedWords: WhisperWord[] = [];
  let fallbackSegments: WhisperSegment[] = [];

  for (let i = 0; i < plans.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const plan = plans[i];
    onProgress?.(
      25 + Math.round(((i + 0.5) / plans.length) * 60),
      `تحليل الكلام واستخراج التوقيت (${i + 1}/${plans.length})...`,
    );

    const slice = samples.subarray(plan.startSample, plan.endSample);
    let blob: Blob;
    let filename = `videdit_cap_${i}.mp3`;
    try {
      blob = encodeMonoMp3Blob(slice, SAMPLE_RATE_16K, MP3_BITRATE_KBPS);
    } catch {
      blob = encodeMonoPcmWavBlob(slice, SAMPLE_RATE_16K);
      filename = `videdit_cap_${i}.wav`;
    }

    const form = new FormData();
    form.append('file', blob, filename);
    form.append('language', language);
    form.append('provider', 'auto');
    form.append('tier', 'accurate');

    const res = await fetch(`${WORKER_STUDIO_BASE}/studio/whisper`, {
      method: 'POST',
      body: form,
      signal,
    });

    if (!res.ok) {
      throw new Error(`تعذّر توليد الترجمة التلقائية (HTTP ${res.status})`);
    }

    const payload = (await res.json()) as {
      words?: WhisperWord[];
      segments?: WhisperSegment[];
    };

    stitchedWords = stitchChunkWords(stitchedWords, payload.words || [], plan.startSec);
    if (Array.isArray(payload.segments)) {
      fallbackSegments = fallbackSegments.concat(
        payload.segments.map((s) => ({
          text: s.text,
          start: plan.startSec + (Number(s.start) || 0),
          end: plan.startSec + (Number(s.end) || 0),
        })),
      );
    }
  }

  onProgress?.(95, 'توليد طبقة الكلمات المتزامنة...');
  const clips = wordsAndSegmentsToCaptionClips(stitchedWords, fallbackSegments, targetTrackId);
  onProgress?.(100, `تم إنشاء ${clips.length} مقطع ترجمة متزامنة`);
  return clips;
}

async function extractTimelineAudioForAutoCaptions(
  project: VidProjectState,
): Promise<{ samples: Float32Array; duration: number }> {
  return extractTimelineMonoAudio16k(project);
}
