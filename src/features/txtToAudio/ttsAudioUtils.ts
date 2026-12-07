/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure browser audio utilities for `Txt to Audio` Studio:
 * - Smart script chunking for long texts without splitting inline `<...>` acoustic tags
 * - Inline acoustic breath/pause insertion and clean tag stripping for Sub handoff
 * - Lossless RIFF/WAV PCM stitching across multi-chunk Gemini 3.8 TTS responses
 * - Fast in-browser WAV -> MP3 encoding via `@breezystack/lamejs`
 */

import { Mp3Encoder } from '@breezystack/lamejs';

const ACOUSTIC_TAG_RE = /<(?:short pause|breath|sigh|laugh|gasp|chuckle|cough)>/gi;
const MP3_FRAME_SAMPLES = 1152;

export interface ParsedWavPcm {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  pcmBytes: Uint8Array;
}

/**
 * Removes Gemini 3.8 inline acoustic tags (`<short pause>`, `<breath>`, etc.)
 * so lyrics handed off to `/NL/sub` contain clean alignable text only.
 */
export function stripInlineAcousticTags(text: string): string {
  if (!text) return '';
  return text
    .replace(ACOUSTIC_TAG_RE, ' ')
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && arr[idx - 1].length > 0))
    .join('\n')
    .trim();
}

/**
 * Automatically weaves subtle `<short pause>` and `<breath>` cues into multi-line scripts
 * without duplicating tags already inserted by the user.
 */
export function applyAutoInlineBreathTags(text: string): string {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length <= 1) return text.trim();

  return lines
    .map((line, idx) => {
      if (idx === 0) return line;
      if (/^<(?:short pause|breath|sigh|laugh|gasp|chuckle|cough)>/i.test(line)) {
        return line;
      }
      const tag = idx % 2 === 0 ? '<breath>' : '<short pause>';
      return `${tag} ${line}`;
    })
    .join('\n');
}

/**
 * Splits a long single-speaker script into API-safe chunks (`<= maxChars`),
 * preserving paragraph/line/sentence boundaries and never splitting inside `<...>` tags.
 */
export function chunkTtsScript(text: string, maxChars = 1900): string[] {
  const normalized = text.replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  let remaining = normalized;

  while (remaining.length > maxChars) {
    const windowStr = remaining.slice(0, maxChars);

    // Avoid cutting inside an inline `<...>` tag
    let safeMax = maxChars;
    const lastOpen = windowStr.lastIndexOf('<');
    const lastClose = windowStr.lastIndexOf('>');
    if (lastOpen > lastClose && lastOpen > maxChars * 0.4) {
      safeMax = lastOpen;
    }

    const candidate = remaining.slice(0, safeMax);
    let splitIdx = candidate.lastIndexOf('\n\n');
    if (splitIdx < safeMax * 0.45) {
      splitIdx = candidate.lastIndexOf('\n');
    }
    if (splitIdx < safeMax * 0.45) {
      const sentenceMatches = [...candidate.matchAll(/[.!?؟؛،]\s+/g)];
      const lastSent = sentenceMatches[sentenceMatches.length - 1];
      if (lastSent && typeof lastSent.index === 'number' && lastSent.index >= safeMax * 0.4) {
        splitIdx = lastSent.index + lastSent[0].length;
      }
    }
    if (splitIdx < safeMax * 0.35) {
      splitIdx = candidate.lastIndexOf(' ');
    }
    if (splitIdx <= 0) {
      splitIdx = safeMax;
    }

    const piece = remaining.slice(0, splitIdx).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

/**
 * Parses a standard RIFF/WAVE ArrayBuffer to extract format metadata and raw PCM bytes.
 */
export function parseWavPcm(buffer: ArrayBuffer): ParsedWavPcm {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 44) {
    throw new Error('ملف WAV قصير جداً أو غير صالح.');
  }

  const readTag = (offset: number) =>
    String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);

  if (readTag(0) !== 'RIFF' || readTag(8) !== 'WAVE') {
    throw new Error('تنسيق WAV غير مدعوم.');
  }

  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;
  let pcmStart = 44;
  let pcmLength = Math.max(0, bytes.length - 44);

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = readTag(offset);
    const chunkSize = view.getUint32(offset + 4, true);
    const dataOffset = offset + 8;

    if (chunkId === 'fmt ' && dataOffset + 16 <= bytes.length) {
      channels = view.getUint16(dataOffset + 2, true) || 1;
      sampleRate = view.getUint32(dataOffset + 4, true) || 24000;
      bitsPerSample = view.getUint16(dataOffset + 14, true) || 16;
    } else if (chunkId === 'data') {
      pcmStart = dataOffset;
      pcmLength = Math.min(chunkSize, Math.max(0, bytes.length - dataOffset));
      break;
    }

    offset = dataOffset + chunkSize + (chunkSize % 2);
  }

  return {
    sampleRate,
    channels,
    bitsPerSample,
    pcmBytes: bytes.subarray(pcmStart, pcmStart + pcmLength),
  };
}

/**
 * Builds a valid RIFF/WAVE header + concatenated PCM payload Blob.
 */
export function buildWavBlobFromPcm(
  pcmChunks: Uint8Array[],
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16,
): Blob {
  const dataLength = pcmChunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(44 + dataLength);
  const view = new DataView(out.buffer);
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;

  const writeAscii = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  let cursor = 44;
  for (const chunk of pcmChunks) {
    out.set(chunk, cursor);
    cursor += chunk.byteLength;
  }

  return new Blob([out], { type: 'audio/wav' });
}

/**
 * Losslessly stitches multiple WAV blobs (e.g., from multi-chunk TTS synthesis)
 * into a single continuous WAV blob with a brief 180ms natural breath gap between chunks.
 */
export async function stitchWavBlobs(wavBlobs: Blob[]): Promise<Blob> {
  if (wavBlobs.length === 0) {
    throw new Error('لا توجد مقاطع صوتية لدمجها.');
  }
  if (wavBlobs.length === 1) {
    return wavBlobs[0];
  }

  // If any piece is already MP3 (e.g. Speechify HD audio/mpeg), concatenate cleanly as MP3 stream
  const hasMp3Piece = wavBlobs.some((b) => (b.type || '').toLowerCase().includes('mpeg'));
  if (hasMp3Piece) {
    return new Blob(wavBlobs, { type: 'audio/mpeg' });
  }

  const parsedList: ParsedWavPcm[] = [];
  for (const blob of wavBlobs) {
    const ab = await blob.arrayBuffer();
    parsedList.push(parseWavPcm(ab));
  }

  const { sampleRate, channels, bitsPerSample } = parsedList[0];
  const bytesPerSample = Math.max(1, bitsPerSample / 8);
  const gapBytesLen = Math.round(sampleRate * 0.18) * channels * bytesPerSample;
  const silenceGap = new Uint8Array(gapBytesLen);

  const pieces: Uint8Array[] = [];
  parsedList.forEach((p, idx) => {
    pieces.push(p.pcmBytes);
    if (idx < parsedList.length - 1) {
      pieces.push(silenceGap);
    }
  });

  return buildWavBlobFromPcm(pieces, sampleRate, channels, bitsPerSample);
}

/**
 * Encodes a 16-bit PCM WAV Blob into an MP3 Blob entirely in-browser via `@breezystack/lamejs`.
 */
export async function encodeWavBlobToMp3Blob(wavBlob: Blob, kbps = 128): Promise<Blob> {
  if ((wavBlob.type || '').toLowerCase().includes('mpeg')) {
    return wavBlob;
  }
  const ab = await wavBlob.arrayBuffer();
  const headerBytes = new Uint8Array(ab.slice(0, 4));
  const isRiff =
    headerBytes.length >= 4 &&
    headerBytes[0] === 0x52 &&
    headerBytes[1] === 0x49 &&
    headerBytes[2] === 0x46 &&
    headerBytes[3] === 0x46;
  if (!isRiff) {
    return new Blob([ab], { type: 'audio/mpeg' });
  }
  const parsed = parseWavPcm(ab);

  if (parsed.bitsPerSample !== 16) {
    throw new Error('تحويل MP3 يدعم ملفات 16-bit PCM WAV فقط.');
  }

  const totalInt16 = Math.floor(parsed.pcmBytes.byteLength / 2);
  const view = new DataView(
    parsed.pcmBytes.buffer,
    parsed.pcmBytes.byteOffset,
    parsed.pcmBytes.byteLength,
  );

  const channels = Math.min(2, Math.max(1, parsed.channels));
  const encoder = new Mp3Encoder(channels, parsed.sampleRate, kbps);
  const mp3Parts: Uint8Array<ArrayBuffer>[] = [];

  if (channels === 1) {
    const mono = new Int16Array(totalInt16);
    for (let i = 0; i < totalInt16; i++) {
      mono[i] = view.getInt16(i * 2, true);
    }
    for (let offset = 0; offset < mono.length; offset += MP3_FRAME_SAMPLES) {
      const slice = mono.subarray(offset, Math.min(mono.length, offset + MP3_FRAME_SAMPLES));
      const enc = encoder.encodeBuffer(slice);
      if (enc.length > 0) mp3Parts.push(new Uint8Array(enc));
    }
  } else {
    const framesCount = Math.floor(totalInt16 / 2);
    const left = new Int16Array(framesCount);
    const right = new Int16Array(framesCount);
    for (let i = 0; i < framesCount; i++) {
      left[i] = view.getInt16(i * 4, true);
      right[i] = view.getInt16(i * 4 + 2, true);
    }
    for (let offset = 0; offset < framesCount; offset += MP3_FRAME_SAMPLES) {
      const end = Math.min(framesCount, offset + MP3_FRAME_SAMPLES);
      const enc = encoder.encodeBuffer(left.subarray(offset, end), right.subarray(offset, end));
      if (enc.length > 0) mp3Parts.push(new Uint8Array(enc));
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    mp3Parts.push(new Uint8Array(tail));
  }

  if (mp3Parts.length === 0) {
    throw new Error('تعذر توليد بيانات MP3.');
  }

  return new Blob(mp3Parts, { type: 'audio/mpeg' });
}
