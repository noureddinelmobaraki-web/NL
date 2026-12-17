/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { NL_CALL_VOICE_ADDON, NL_PERSONA_CORE } from '../../config/nlPersona';
import { VALID_SITE_SECTION_IDS, buildSiteMapSummary } from '../../config/nlSiteKnowledge';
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
          description: `Retrieve exact NL website routes, features, Elohim tastes, NL story/contact from the local index, OR run a live web search by setting section="web_search" with webQuery. Sections: ${buildSiteMapSummary()} | web_search: Live web lookup for current news, release dates, or external facts.`,
          behavior: 'NON_BLOCKING',
          parameters: {
            type: 'OBJECT',
            properties: {
              section: {
                type: 'STRING',
                enum: [...VALID_SITE_SECTION_IDS, 'web_search'],
                description:
                  'Exact section ID from the NL knowledge index, or "web_search" for live external web search.',
              },
              webQuery: {
                type: 'STRING',
                description: 'Concise search query required ONLY when section is "web_search".',
              },
            },
            required: ['section'],
          },
        },
        {
          name: 'control_nl_site',
          description:
            'Full hands-free NL workspace controller: navigate to full pages when explicitly requested, switch tabs, inspect visible elements (`inspect_screen`), click any visible card/button/tab (`click_element`), fill text inputs (`fill_input`), search, scroll, activate allowlisted controls (`click_control`), run direct Cinema commands (`cinema_play`), run structured deep page commands (`page_command` for target="cinema" [search_and_list, open_movie, play_movie, play_trailer, select_server, close_detail], target="ai_images" [fill_and_generate, set_prompt], target="quran" [open_surah, play_recitation, pause_recitation, stop_recitation, select_reciter, open_tafsir], and target="vocal_remover" [switch_tab, set_mode, start, cancel]), minimize call, or run a macro (`open_and_play_movie`, `search_movies`, `search_anime_and_scroll`, `prepare_ai_image_prompt`).',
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
                ],
                description: 'Site UI action to perform immediately without disconnecting the voice call.',
              },
              target: {
                type: 'STRING',
                description:
                  'Page ID (movies, series, anime, manga, cartoon, sharat, noir, commercials, tv, games, music, radio, earth, books, audiobooks, albums, videos, art, magazines, poetry, retro, xp, portrait, accounts, profile, ai_images, txt_to_audio, bg_re, sub, converter, vid_edit, audio_edit, design, chat, ai_video, voice_cloning, vocal_remover, ai_music, ai_style_lab, quran, home, welcome), page_command target ("cinema" | "ai_images" | "quran" | "vocal_remover"), input hint, allowlisted control ID, or cinema_play command.',
              },
              command: {
                type: 'STRING',
                description:
                  'Deep command name when action is "page_command": cinema (search_and_list, open_movie, play_movie, play_trailer, select_server, close_detail), ai_images (fill_and_generate, set_prompt), quran (open_surah, play_recitation, pause_recitation, stop_recitation, select_reciter, open_tafsir), vocal_remover (switch_tab, set_mode, start, cancel).',
              },
              payload: {
                type: 'STRING',
                description:
                  'Optional JSON-encoded parameter object for page_command (e.g. {"book":"ibn_kathir","autoPlay":true}).',
              },
              tab: {
                type: 'STRING',
                description:
                  'Sub-tab ID for multi-tab sections (e.g. movies/series, poets/poems/quotes/saved, create/edit/vision/model3d, single/multi, background/brush/export; ai_video: generate/upscale_vfi/matting_erase/relight_foley/avatar_dub_swap; ai_music: song_gen/hum_live/singing_vc/midi_analysis/sfx_clean_stems; ai_style_lab: face_swap/fashion_tryon/hair_age_makeup/expressions/character_sheets; quran: shelf/mushaf/tafsir_book; vocal_remover: separate/speech/master).',
              },
              query: {
                type: 'STRING',
                description: 'Movie/item title, enhanced English image prompt, or search query for open_search, type_and_search, fill_input, cinema_play, page_command, or run_macro.',
              },
              surah: {
                type: 'STRING',
                description: 'Surah number (1-114) or Arabic/English Surah name for quran page_command (e.g. "الكهف", "18", "Al-Kahf").',
              },
              ayah: {
                type: 'NUMBER',
                description: 'Optional 1-based Ayah number for quran page_command.',
              },
              reciter: {
                type: 'STRING',
                description: 'Reciter Arabic or English name for quran select_reciter command.',
              },
              aspectRatio: {
                type: 'STRING',
                description: 'Optional aspect ratio for ai_images page_command ("1:1", "16:9", "9:16", "4:3", "3:4").',
              },
              autoSubmit: {
                type: 'BOOLEAN',
                description: 'For ai_images fill_and_generate (default true) or quran open_surah autoPlay.',
              },
              serverNumber: {
                type: 'NUMBER',
                description: '1-based Cinema server number (defaults to Server 7 for play_movie when omitted).',
              },
              elementId: {
                type: 'STRING',
                description: 'Exact visible element ID returned by inspect_screen or screenPreview (e.g. "el_1", "el_4") for click_element or fill_input.',
              },
              text: {
                type: 'STRING',
                description: 'Visible Arabic or English button/card label to match for click_element, or prompt/text value for fill_input / page_command.',
              },
              index: {
                type: 'NUMBER',
                description: '1-based item/card index on screen (e.g. 1 for first movie/anime/song card) for click_element.',
              },
              direction: {
                type: 'STRING',
                enum: ['up', 'down', 'top', 'bottom'],
                description: 'Scroll direction for scroll action.',
              },
              amountPx: {
                type: 'NUMBER',
                description: 'Optional scroll distance in pixels (120..2000).',
              },
              submit: {
                type: 'BOOLEAN',
                description: 'Whether to submit/press Enter after typing.',
              },
              macro: {
                type: 'STRING',
                enum: [
                  'open_and_play_movie',
                  'search_movies',
                  'search_anime_and_scroll',
                  'prepare_ai_image_prompt',
                ],
                description: 'Named multi-step macro ID when action is run_macro.',
              },
            },
            required: ['action'],
          },
        },
        {
          name: 'present_nl_content',
          description:
            'Present a specific NL item directly on the live call stage without navigating away: a personal song (my_song), a music library track (music_song), Arabic poetry verses (poem), a museum painting (art), a random fast X video (x_video), or close the active media presentation (close). Use this whenever the user asks for a song, poem, painting, or random X video; ONLY use control_nl_site(navigate) if they explicitly ask to open a full page or browse the full library. NEVER use for movies/series.',
          behavior: 'NON_BLOCKING',
          parameters: {
            type: 'OBJECT',
            properties: {
              mediaType: {
                type: 'STRING',
                enum: ['my_song', 'music_song', 'poem', 'art', 'x_video', 'close'],
                description:
                  'Target media item to present directly on the live call stage, or "close" to close the presentation and return to the clean call view.',
              },
              query: {
                type: 'STRING',
                description:
                  'Optional song title, artist, poet name, or art topic; omit for a curated random pick.',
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
  streamType?: 'hls' | 'mp4';
  title?: string;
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

