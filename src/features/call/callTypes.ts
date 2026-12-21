/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { NL_CALL_VOICE_ADDON, NL_PERSONA_CORE } from '../../config/nlPersona';
import { VALID_SITE_SECTION_IDS } from '../../config/nlSiteKnowledge';
import { ELOHIM_ANIM_IDS } from '../elohimConcierge/elohimAnimations';
import { CALL_SFX_IDS } from './sfxCatalog';

export type CallModelId = 'gemini-4-live' | 'gemini-3.8-live' | 'gemini-3.8-live-extended-thinking';

export type ThinkingLevelOption = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';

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
  extendedThinking?: boolean;
  googleSearch: boolean;
  voiceName: CallVoiceName;
  showCaptions: boolean;
  personaMode?: boolean;
  customPersonaNotes?: string;
  smartAudioIsolation?: boolean;
}

export const DEFAULT_CALL_SETTINGS: CallSettings = {
  model: 'gemini-4-live',
  thinkingLevel: 'MEDIUM',
  extendedThinking: false,
  googleSearch: false,
  voiceName: 'Zephyr',
  showCaptions: false,
  personaMode: true,
  customPersonaNotes: '',
  smartAudioIsolation: true,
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
  extendedThinking?: boolean;
  googleSearch: boolean;
  voiceName: CallVoiceName;
  resumeHandle?: string | null;
  personaMode?: boolean;
  enableSiteTool?: boolean;
  customPersonaNotes?: string;
  memoryContext?: string;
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

  const isExtendedThinking =
    config.model === 'gemini-3.8-live-extended-thinking' ||
    (config.model === 'gemini-4-live' && Boolean(config.extendedThinking));

  if (isExtendedThinking) {
    const safeLevel =
      config.thinkingLevel === 'LOW' ||
      config.thinkingLevel === 'MEDIUM' ||
      config.thinkingLevel === 'HIGH'
        ? config.thinkingLevel
        : 'MEDIUM';
    generationConfig.thinkingConfig = {
      thinkingLevel: safeLevel,
    };
  }

  const usePersona = config.personaMode !== false;
  const trimmedCustomNotes =
    usePersona && typeof config.customPersonaNotes === 'string'
      ? config.customPersonaNotes.trim().slice(0, 2000)
      : '';
  const trimmedMemoryContext =
    usePersona && typeof config.memoryContext === 'string'
      ? config.memoryContext.trim().slice(0, 1600)
      : '';
  let systemText = usePersona ? CALL_SYSTEM_INSTRUCTION : NEUTRAL_CALL_SYSTEM_INSTRUCTION;
  if (usePersona && trimmedCustomNotes) {
    systemText += `\n\n[CUSTOM KNOWLEDGE & PERSONA NOTES]\n${trimmedCustomNotes}`;
  }
  if (usePersona && trimmedMemoryContext) {
    systemText += `\n\n[ELOHIM LONG-TERM MEMORY — GROWS OVER TIME]\n${trimmedMemoryContext}`;
  }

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
          description:
            'Look up NL site info/routes/tastes from the local index, or set section="web_search" with webQuery for live web facts.',
          behavior: 'NON_BLOCKING',
          parameters: {
            type: 'OBJECT',
            properties: {
              section: {
                type: 'STRING',
                enum: [...VALID_SITE_SECTION_IDS, 'web_search'],
                description: 'Section ID or "web_search".',
              },
              webQuery: {
                type: 'STRING',
                description: 'Query required only for web_search.',
              },
            },
            required: ['section'],
          },
        },
        {
          name: 'control_nl_site',
          description:
            'Hands-free NL controller with Progressive Disclosure. `navigate` returns `pageCapabilities` for the destination. Use `get_page_capabilities` or `read_state` silently before `execute_command` (or `page_command`). Supports `inspect_screen`, `click_element`, `fill_input`, `cinema_play`, `type_and_search`, `scroll`, `switch_tab`, `click_control`, `minimize_call`, `run_macro`.',
          behavior: 'NON_BLOCKING',
          parameters: {
            type: 'OBJECT',
            properties: {
              action: {
                type: 'STRING',
                enum: [
                  'navigate',
                  'switch_tab',
                  'close_overlay',
                  'open_search',
                  'type_and_search',
                  'scroll',
                  'click_control',
                  'minimize_call',
                  'run_macro',
                  'inspect_screen',
                  'click_element',
                  'fill_input',
                  'cinema_play',
                  'page_command',
                  'get_page_capabilities',
                  'read_state',
                  'execute_command',
                ],
                description: 'Action to execute without ending the call.',
              },
              target: {
                type: 'STRING',
                description: 'Canonical page ID (e.g. earth, cinema, anime, music, radio, music_battle, room, photo_lab, quran, ai_images, global_audio, craft_suite), control ID, input hint, or cinema_play command.',
              },
              command: {
                type: 'STRING',
                description: 'Command name from pageCapabilities for execute_command / page_command.',
              },
              params: {
                type: 'OBJECT',
                description: 'Structured command parameter object.',
              },
              payload: {
                type: 'STRING',
                description: 'Optional JSON-encoded parameter object for page_command.',
              },
              tab: {
                type: 'STRING',
                description: 'Sub-tab or mode ID for multi-tab pages.',
              },
              query: {
                type: 'STRING',
                description: 'Search query, title, prompt, or read_state scope.',
              },
              surah: {
                type: 'STRING',
                description: 'Surah number or name for Quran commands.',
              },
              ayah: {
                type: 'NUMBER',
                description: '1-based Ayah number.',
              },
              reciter: {
                type: 'STRING',
                description: 'Reciter name.',
              },
              aspectRatio: {
                type: 'STRING',
                description: 'Aspect ratio (e.g. 1:1, 16:9, 9:16).',
              },
              autoSubmit: {
                type: 'BOOLEAN',
                description: 'Auto-submit or auto-play flag.',
              },
              serverNumber: {
                type: 'NUMBER',
                description: '1-based Cinema server number (defaults to 7 for play_movie).',
              },
              elementId: {
                type: 'STRING',
                description: 'Element ID from inspect_screen/screenPreview.',
              },
              text: {
                type: 'STRING',
                description: 'Visible label for click_element or value for fill_input.',
              },
              index: {
                type: 'NUMBER',
                description: '1-based item index for click_element.',
              },
              direction: {
                type: 'STRING',
                enum: ['up', 'down', 'top', 'bottom'],
                description: 'Scroll direction.',
              },
              amountPx: {
                type: 'NUMBER',
                description: 'Scroll distance (120..2000).',
              },
              submit: {
                type: 'BOOLEAN',
                description: 'Submit after typing.',
              },
              macro: {
                type: 'STRING',
                enum: [
                  'open_and_play_movie',
                  'search_movies',
                  'search_anime_and_scroll',
                  'prepare_ai_image_prompt',
                ],
                description: 'Named macro ID.',
              },
            },
            required: ['action'],
          },
        },
        {
          name: 'present_nl_content',
          description:
            'Present a specific NL item directly on the live call/Sanctum stage without navigating away: a personal song (my_song), a music library track with automatic iTunes fallback (music_song), a worldwide 30s iTunes preview (itunes_song), Arabic poetry verses (poem), a museum painting (art), a multi-source random video (x_video), an instant Server 7 movie (movie), a retro TV commercial (commercial), a live IPTV broadcast channel (tv), or close the active media presentation (close). ONLY use control_nl_site(navigate) if they explicitly ask to open a full page, browse/compare cinema catalogs, or watch a TV series.',
          behavior: 'NON_BLOCKING',
          parameters: {
            type: 'OBJECT',
            properties: {
              mediaType: {
                type: 'STRING',
                enum: [
                  'my_song',
                  'music_song',
                  'itunes_song',
                  'poem',
                  'art',
                  'x_video',
                  'movie',
                  'commercial',
                  'tv',
                  'close',
                ],
                description:
                  'Target media item to present directly on the live stage, or "close" to dismiss the presentation and return to the clean view.',
              },
              query: {
                type: 'STRING',
                description:
                  'Optional song title, artist, movie title, commercial keyword, TV country/channel, poet name, or art topic; omit for a curated random pick.',
              },
              fullListenAndEndCall: {
                type: 'BOOLEAN',
                description:
                  'Set true ONLY if the user explicitly asks to keep the song playing at full volume and end the live call.',
              },
            },
            required: ['mediaType'],
          },
        },
        {
          name: 'play_sound_effect',
          description:
            'Synchronous (blocking) expressive soundboard with 22 short Moroccan/meme reaction clips that bring your personality to life. Your voice pauses cleanly in silence while the clip plays, then returns what it already expressed so you continue naturally without repeating it. Trigger naturally whenever a moment in the conversation matches one of the 22 scenarios in your persona guide — AND whenever the caller explicitly asks you to play, demonstrate, or repeat a sound effect, ALWAYS call this tool immediately with explicitRequest: true.',
          parameters: {
            type: 'OBJECT',
            properties: {
              id: {
                type: 'STRING',
                enum: [...CALL_SFX_IDS],
                description: 'Exact contextual sound effect ID from the 22-effect catalog.',
              },
              explicitRequest: {
                type: 'BOOLEAN',
                description:
                  'Set true ONLY when the caller explicitly asks you to play, test, or repeat a sound effect (bypasses cooldown and consecutive-repeat guards).',
              },
            },
            required: ['id'],
          },
        },
        {
          name: 'set_elohim_expression',
          behavior: 'NON_BLOCKING',
          description:
            'Animate your visible facial expression or head pose naturally while speaking on the NL reception stage (use sparingly when emotionally fitting; neutral resets).',
          parameters: {
            type: 'OBJECT',
            properties: {
              expression: {
                type: 'STRING',
                enum: [
                  'smirk',
                  'wink',
                  'angry',
                  'sad',
                  'skeptical',
                  'happy',
                  'surprised',
                  'tongue',
                  'hand_head',
                  'tilt_left',
                  'tilt_right',
                  'neutral',
                  ...ELOHIM_ANIM_IDS,
                ],
                description:
                  'Facial expression, head pose, or continuous real-time animation ID to display; use neutral to reset.',
              },
              durationMs: {
                type: 'NUMBER',
                description: 'Optional hold duration in milliseconds (1200 to 4500, default 2400).',
              },
            },
            required: ['expression'],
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

export type CallOrbEntityMode = 'orb' | 'video' | 'audio' | 'poetry' | 'art';

export interface CallOrbVideoPayload {
  kind: 'video';
  url: string;
  streamType?: 'hls' | 'mp4' | 'iframe';
  title?: string;
  tmdbId?: number;
  imdbId?: string;
  year?: string;
  aspectRatio?: number; // Optional override; auto-detected from videoWidth / videoHeight
}

export interface CallOrbAudioPayload {
  kind: 'audio';
  url: string;
  title: string;
  artist?: string;
  autoplay?: boolean;
}

export interface CallOrbPoetryPayload {
  kind: 'poetry';
  verses: string;
  poet: string;
  title?: string;
}

export interface CallOrbArtPayload {
  kind: 'art';
  url: string;
  title: string;
  artist?: string;
  aspectRatio?: number; // Optional override; auto-detected from naturalWidth / naturalHeight
}

export type CallOrbMediaPayload =
  | CallOrbVideoPayload
  | CallOrbAudioPayload
  | CallOrbPoetryPayload
  | CallOrbArtPayload;

