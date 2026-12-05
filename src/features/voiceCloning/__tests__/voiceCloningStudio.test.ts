import { describe, expect, it } from 'vitest';
import {
  VOICE_CLONING_MODELS,
  getVoiceCloningModelById,
} from '../constants/voiceCloningModels';
import {
  deleteVoiceProfileFromDb,
  importVoiceProfileFromJson,
  listSavedVoiceProfiles,
  saveVoiceProfileToDb,
  serializeVoiceProfileToJson,
} from '../services/voiceProfileStorage';
import type { SavedVoiceProfile } from '../types/voiceCloning.types';

const FORBIDDEN_INFRA_LEAK_RE =
  /\b(Hugging\s*Face|ZeroGPU|hf\.space|Cloudflare\s*Worker|Gradio|GitHub\s*Actions)\b/i;

describe('Voice Cloning Studio Registry & Saved Profiles Contract', () => {
  it('registers all 11 verified voice cloning & neural voice engines with Arabic-native engines ranked at the top', () => {
    expect(VOICE_CLONING_MODELS).toHaveLength(11);

    const ids = VOICE_CLONING_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(11);

    // Top 3 must be Arabic-native zero-shot cloning engines
    expect(VOICE_CLONING_MODELS[0].id).toBe('chatterbox_multilingual');
    expect(VOICE_CLONING_MODELS[0].arabicNative).toBe(true);
    expect(VOICE_CLONING_MODELS[1].id).toBe('higgs_audio_v3');
    expect(VOICE_CLONING_MODELS[1].arabicNative).toBe(true);
    expect(VOICE_CLONING_MODELS[2].id).toBe('index_tts_2_5');
    expect(VOICE_CLONING_MODELS[2].arabicNative).toBe(true);

    for (const model of VOICE_CLONING_MODELS) {
      expect(getVoiceCloningModelById(model.id)?.id).toBe(model.id);
    }
  });

  it('enforces Stealth Zero-Leakage in all user-facing voice model labels and descriptions', () => {
    for (const model of VOICE_CLONING_MODELS) {
      expect(model.titleAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.titleEn).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.badgeAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.descriptionAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
  });

  it('saves, lists, exports, imports, and deletes Voice Character Profiles cleanly', async () => {
    const now = Date.now();
    const dummyWavBlob = new Blob([new Uint8Array([82, 73, 70, 70])], {
      type: 'audio/wav',
    });
    const profileInput: SavedVoiceProfile = {
      id: `vp_test_${now}`,
      name: 'الراوي الوثائقي',
      avatarEmojiOrColor: '🎙️',
      category: 'narrator',
      language: 'ar',
      referenceTranscript: 'بسم الله الرحمن الرحيم، أهلاً بكم في هذا الوثائقي.',
      preferredModelId: 'chatterbox_multilingual',
      audioBlob: dummyWavBlob,
      audioMimeType: 'audio/wav',
      durationSec: 6.4,
      defaultSettings: {
        speed: 1,
        exaggeration: 0.55,
        cfgWeight: 0.5,
        temperature: 0.75,
        instructPrompt: '',
      },
      createdAt: now,
      updatedAt: now,
    };

    const saved = await saveVoiceProfileToDb(profileInput);
    expect(saved.id).toBe(profileInput.id);

    const allAfterSave = await listSavedVoiceProfiles();
    expect(allAfterSave.some((p: SavedVoiceProfile) => p.id === saved.id)).toBe(true);

    const exportedJson = await serializeVoiceProfileToJson(saved);
    const imported = await importVoiceProfileFromJson(exportedJson);
    expect(imported.name).toBe('الراوي الوثائقي');
    expect(imported.language).toBe('ar');
    expect(imported.durationSec).toBeCloseTo(6.4, 1);

    await deleteVoiceProfileFromDb(saved.id);
    await deleteVoiceProfileFromDb(imported.id);
    const allAfterDelete = await listSavedVoiceProfiles();
    expect(
      allAfterDelete.some(
        (p: SavedVoiceProfile) => p.id === saved.id || p.id === imported.id,
      ),
    ).toBe(false);
  });
});
