/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { NL_CALL_VOICE_ADDON, NL_PERSONA_CORE } from '../../config/nlPersona';
import { VALID_SITE_SECTION_IDS, buildSiteMapSummary } from '../../config/nlSiteKnowledge';

export type CallModelId = 'gemini-3.8-live' | 'gemini-3.8-live-extended-thinking';

export type ThinkingLevelOption = 'LOW' | 'MEDIUM' | 'HIGH';

export type CallVoiceName =
  | 'Aoede'
  | 'Charon'
  | 'Kore'
  | 'Puck'
  | 'Fenrir'
  | 'Leda'
  | 'Orus'
  | 'Zephyr'
  | 'Sulafat'
  | 'Gacrux';

export const CALL_VOICE_OPTIONS: readonly { id: CallVoiceName; label: string }[] = [
  { id: 'Aoede', label: 'Aoede' },
  { id: 'Charon', label: 'Charon' },
  { id: 'Kore', label: 'Kore' },
  { id: 'Puck', label: 'Puck' },
  { id: 'Fenrir', label: 'Fenrir' },
  { id: 'Leda', label: 'Leda' },
  { id: 'Orus', label: 'Orus' },
  { id: 'Zephyr', label: 'Zephyr' },
  { id: 'Sulafat', label: 'Sulafat' },
  { id: 'Gacrux', label: 'Gacrux' },
] as const;

export type CallPhase =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error';

export type VideoSourceMode = 'none' | 'camera' | 'screen';

export interface GroundingLink {
  title: string;
  uri: string;
}

export interface CallSettings {
  model: CallModelId;
  thinkingLevel: ThinkingLevelOption;
  googleSearch: boolean;
  voiceName: CallVoiceName;
  showCaptions: boolean;
  personaMode?: boolean;
}

export const DEFAULT_CALL_SETTINGS: CallSettings = {
  model: 'gemini-3.8-live',
  thinkingLevel: 'MEDIUM',
  googleSearch: false,
  voiceName: 'Zephyr',
  showCaptions: false,
  personaMode: true,
};

export interface AudioMeterSnapshot {
  inputLevel: number;
  outputLevel: number;
  bass: number;
  mid: number;
  treble: number;
}

export interface LiveSessionConfig {
  model: CallModelId;
  thinkingLevel: ThinkingLevelOption;
  googleSearch: boolean;
  voiceName: CallVoiceName;
  resumeHandle?: string | null;
  personaMode?: boolean;
  enableSiteTool?: boolean;
}

export const CALL_SYSTEM_INSTRUCTION = `${NL_PERSONA_CORE}\n\n${NL_CALL_VOICE_ADDON}`;

export const NEUTRAL_CALL_SYSTEM_INSTRUCTION =
  'أنت مساعد صوتي ومرئي ذكي ومحايد. تحدّث بلغة المستخدم بإجابات واضحة ومركّزة ومباشرة تناسب المحادثة الفورية.';

/**
 * Builds the official Gemini 3.8 Live `setup` payload.
 * Strictly omits `enable_affective_dialog` and `proactive_audio` per 3.8 protocol rules.
 */
export function buildLiveSetupPayload(config: LiveSessionConfig): { setup: Record<string, unknown> } {
  const generationConfig: Record<string, unknown> = {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: config.voiceName,
        },
      },
    },
  };

  if (config.model === 'gemini-3.8-live-extended-thinking') {
    generationConfig.thinkingConfig = {
      thinkingLevel: config.thinkingLevel,
    };
  }

  const usePersona = config.personaMode !== false;
  const systemText = usePersona ? CALL_SYSTEM_INSTRUCTION : NEUTRAL_CALL_SYSTEM_INSTRUCTION;

  const setup: Record<string, unknown> = {
    model: `models/${config.model}`,
    generationConfig,
    systemInstruction: {
      parts: [{ text: systemText }],
    },
    sessionResumption: config.resumeHandle ? { handle: config.resumeHandle } : {},
    inputAudioTranscription: {},
    outputAudioTranscription: {},
  };

  const tools: Record<string, unknown>[] = [];
  if (usePersona && config.enableSiteTool !== false) {
    tools.push({
      functionDeclarations: [
        {
          name: 'get_nl_site_info',
          description: `Retrieve exact NL website routes, features, and tools from the local index. Sections: ${buildSiteMapSummary()}`,
          behavior: 'NON_BLOCKING',
          parameters: {
            type: 'OBJECT',
            properties: {
              section: {
                type: 'STRING',
                enum: [...VALID_SITE_SECTION_IDS],
                description: 'Exact section ID to fetch from the NL website knowledge index.',
              },
            },
            required: ['section'],
          },
        },
      ],
    });
  }
  if (config.googleSearch) {
    tools.push({ googleSearch: {} });
  }
  if (tools.length > 0) {
    setup.tools = tools;
  }

  return { setup };
}

/**
 * Linearly resamples mono Float32 audio from `sourceRate` to `targetRate` (e.g. 48kHz -> 16kHz).
 */
export function resampleMonoFloat32(
  input: Float32Array,
  sourceRate: number,
  targetRate: number,
): Float32Array {
  if (input.length === 0 || sourceRate <= 0 || targetRate <= 0 || sourceRate === targetRate) {
    return input;
  }
  const ratio = sourceRate / targetRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[Math.min(idx + 1, input.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/**
 * Converts mono Float32 [-1, 1] samples into 16-bit Signed Little-Endian PCM bytes.
 */
export function float32ToInt16LeBytes(samples: Float32Array): Uint8Array {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(i * 2, int16, true);
  }
  return new Uint8Array(buffer);
}

/**
 * Decodes 16-bit Signed Little-Endian PCM base64 into normalized Float32 samples [-1, 1].
 */
export function base64Int16LeToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLen = binary.length;
  const sampleCount = Math.floor(byteLen / 2);
  const bytes = new Uint8Array(sampleCount * 2);
  for (let i = 0; i < sampleCount * 2; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    const int16 = view.getInt16(i * 2, true);
    out[i] = int16 / 32768;
  }
  return out;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
