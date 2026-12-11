/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Persistent Call Studio settings loader & v1 -> v2 migration helper.
 */

import {
  CALL_VOICE_OPTIONS,
  DEFAULT_CALL_SETTINGS,
  type CallModelId,
  type CallSettings,
  type CallVoiceName,
  type ThinkingLevelOption,
} from './callTypes';

export const CALL_SETTINGS_STORAGE_KEY = 'nl_call_studio_settings_v2';
const LEGACY_CALL_SETTINGS_STORAGE_KEY = 'nl_call_studio_settings_v1';

const VALID_VOICE_IDS = new Set<CallVoiceName>(CALL_VOICE_OPTIONS.map((v) => v.id));

const MAX_CUSTOM_PERSONA_NOTES_LENGTH = 2000;

function sanitizeCustomPersonaNotes(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, MAX_CUSTOM_PERSONA_NOTES_LENGTH);
}

export function saveCallSettings(settings: CallSettings): void {
  try {
    const sanitized: CallSettings = {
      ...settings,
      customPersonaNotes: sanitizeCustomPersonaNotes(settings.customPersonaNotes),
      smartAudioIsolation: settings.smartAudioIsolation !== false,
    };
    window.localStorage.setItem(CALL_SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadSavedCallSettings(): CallSettings {
  try {
    const rawV2 = window.localStorage.getItem(CALL_SETTINGS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<CallSettings>;
      const model: CallModelId =
        parsed.model === 'gemini-4-live' ||
        parsed.model === 'gemini-3.8-live' ||
        parsed.model === 'gemini-3.8-live-extended-thinking'
          ? parsed.model
          : DEFAULT_CALL_SETTINGS.model;
      const thinkingLevel: ThinkingLevelOption =
        parsed.thinkingLevel === 'MINIMAL' ||
        parsed.thinkingLevel === 'LOW' ||
        parsed.thinkingLevel === 'MEDIUM' ||
        parsed.thinkingLevel === 'HIGH'
          ? parsed.thinkingLevel
          : DEFAULT_CALL_SETTINGS.thinkingLevel;
      const voiceName: CallVoiceName =
        parsed.voiceName && VALID_VOICE_IDS.has(parsed.voiceName)
          ? parsed.voiceName
          : DEFAULT_CALL_SETTINGS.voiceName;
      return {
        model,
        thinkingLevel,
        extendedThinking:
          typeof parsed.extendedThinking === 'boolean'
            ? parsed.extendedThinking
            : model === 'gemini-3.8-live-extended-thinking',
        googleSearch:
          typeof parsed.googleSearch === 'boolean'
            ? parsed.googleSearch
            : DEFAULT_CALL_SETTINGS.googleSearch,
        voiceName,
        showCaptions:
          typeof parsed.showCaptions === 'boolean'
            ? parsed.showCaptions
            : DEFAULT_CALL_SETTINGS.showCaptions,
        personaMode:
          typeof parsed.personaMode === 'boolean'
            ? parsed.personaMode
            : DEFAULT_CALL_SETTINGS.personaMode,
        customPersonaNotes: sanitizeCustomPersonaNotes(parsed.customPersonaNotes),
        smartAudioIsolation:
          typeof parsed.smartAudioIsolation === 'boolean'
            ? parsed.smartAudioIsolation
            : DEFAULT_CALL_SETTINGS.smartAudioIsolation,
      };
    }

    const rawV1 = window.localStorage.getItem(LEGACY_CALL_SETTINGS_STORAGE_KEY);
    if (!rawV1) return DEFAULT_CALL_SETTINGS;
    const legacy = JSON.parse(rawV1) as Partial<CallSettings>;
    const migrated: CallSettings = {
      ...DEFAULT_CALL_SETTINGS,
      googleSearch: false,
      voiceName:
        legacy.voiceName && VALID_VOICE_IDS.has(legacy.voiceName)
          ? legacy.voiceName
          : DEFAULT_CALL_SETTINGS.voiceName,
      showCaptions:
        typeof legacy.showCaptions === 'boolean'
          ? legacy.showCaptions
          : DEFAULT_CALL_SETTINGS.showCaptions,
      customPersonaNotes: sanitizeCustomPersonaNotes(legacy.customPersonaNotes),
      smartAudioIsolation: true,
    };
    saveCallSettings(migrated);
    return migrated;
  } catch {
    return DEFAULT_CALL_SETTINGS;
  }
}
