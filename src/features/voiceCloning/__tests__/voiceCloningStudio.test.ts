import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  VOICE_CLONING_MODELS,
  getVoiceCloningModelById,
  getVoiceCloningModelsByTierGroup,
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
  /\b(Hugging\s*Face|huggingface|ZeroGPU|hf\.space|Cloudflare|pollinations|wavespeed|zhipu|Gradio|GitHub\s*Actions)\b/i;

describe('Voice Cloning Studio Registry & Saved Profiles Contract (Part 1 + Stage 0 + Part 2)', () => {
  it('registers all 31 verified voice cloning engines (11 Part 1 + 1 Stage 0 + 13 ZeroGPU Part 2 + 6 External API Part 2) with zero duplicate IDs', () => {
    expect(VOICE_CLONING_MODELS).toHaveLength(31);

    const ids = VOICE_CLONING_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(31);

    // Top 3 must be Arabic-native zero-shot cloning engines
    expect(VOICE_CLONING_MODELS[0].id).toBe('chatterbox_multilingual');
    expect(VOICE_CLONING_MODELS[0].arabicNative).toBe(true);
    expect(VOICE_CLONING_MODELS[1].id).toBe('higgs_audio_v3');
    expect(VOICE_CLONING_MODELS[1].arabicNative).toBe(true);
    expect(VOICE_CLONING_MODELS[2].id).toBe('index_tts_2_5');
    expect(VOICE_CLONING_MODELS[2].arabicNative).toBe(true);

    // Stage 0 chatterbox_turbo must be present without duplicating zyphra_zonos
    expect(ids.filter((id) => id === 'zyphra_zonos')).toHaveLength(1);
    expect(getVoiceCloningModelById('chatterbox_turbo').rank).toBe(12);

    // All Arabic & Darija models must be tagged arabicNative: true and in arabic_darija tierGroup
    const expectedArabicIds = [
      'chatterbox_multilingual',
      'higgs_audio_v3',
      'index_tts_2_5',
      'qwen3_tts',
      'fish_speech_1_5',
      'fish_drama_3',
      'fish_s2_pro',
      'scenema_audio',
      'lahgtna_omnivoice',
      'silma_tts_v1',
      'darija_xtts_2',
      'arabic_f5_tts_v2',
      'xtts_v2_multilingual',
      'api_fish_s3_pro_free',
      'api_inworld_tts_2',
      'api_camb_mars_8',
      'api_munsit_faseeh',
    ] as const;

    for (const arId of expectedArabicIds) {
      const spec = getVoiceCloningModelById(arId);
      expect(spec.id).toBe(arId);
      expect(spec.arabicNative).toBe(true);
      expect(spec.tierGroup).toBe('arabic_darija');
    }

    // Moroccan Darija specific tag check
    expect(getVoiceCloningModelById('darija_xtts_2').dialectFocus).toBe('moroccan_darija');

    // Tier group filters partition the 31 models cleanly
    const arabicTier = getVoiceCloningModelsByTierGroup('arabic_darija');
    const fastGlobalTier = getVoiceCloningModelsByTierGroup('fast_global');
    expect(arabicTier.length + fastGlobalTier.length).toBe(VOICE_CLONING_MODELS.length);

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

  it('saves, lists, exports, imports, and persists cached external providerVoiceIds on Voice Character Profiles cleanly', async () => {
    const now = Date.now();
    const dummyWavBlob = new Blob([new Uint8Array([82, 73, 70, 70])], {
      type: 'audio/wav',
    });
    const profileInput: SavedVoiceProfile = {
      id: `vp_test_${now}`,
      name: 'الراوي الوثائقي',
      avatarEmojiOrColor: '#e11d48',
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
      providerVoiceIds: {
        fish: 'fish_ref_12345',
        inworld: 'inworld_voice_987',
      },
      createdAt: now,
      updatedAt: now,
    };

    const saved = await saveVoiceProfileToDb(profileInput);
    expect(saved.id).toBe(profileInput.id);
    expect(saved.providerVoiceIds?.fish).toBe('fish_ref_12345');

    const allAfterSave = await listSavedVoiceProfiles();
    expect(allAfterSave.some((p: SavedVoiceProfile) => p.id === saved.id)).toBe(true);

    const exportedJson = await serializeVoiceProfileToJson(saved);
    const imported = await importVoiceProfileFromJson(exportedJson);
    expect(imported.name).toBe('الراوي الوثائقي');
    expect(imported.language).toBe('ar');
    expect(imported.durationSec).toBeCloseTo(6.4, 1);
    expect(imported.providerVoiceIds?.fish).toBe('fish_ref_12345');
    expect(imported.providerVoiceIds?.inworld).toBe('inworld_voice_987');

    await deleteVoiceProfileFromDb(saved.id);
    await deleteVoiceProfileFromDb(imported.id);
    const allAfterDelete = await listSavedVoiceProfiles();
    expect(
      allAfterDelete.some(
        (p: SavedVoiceProfile) => p.id === saved.id || p.id === imported.id,
      ),
    ).toBe(false);
  });

  it('provides model-aware vocal FX tags and dialect options for the AI Script Toolbar', async () => {
    const {
      VOICE_SCRIPT_DIALECT_OPTIONS,
      getModelSupportedFxTags,
      getModelSupportedTagValues,
    } = await import('../constants/voiceFxTags');

    expect(VOICE_SCRIPT_DIALECT_OPTIONS.map((d) => d.id)).toEqual([
      'ar_msa',
      'ar_darija_ma',
      'ar_egypt',
      'ar_gulf',
      'ar_levant',
      'en',
      'fr',
    ]);

    expect(getModelSupportedTagValues('fish_drama_3')).toContain('[laugh]');
    expect(getModelSupportedTagValues('fish_s2_pro')).toContain('<whisper>');
    expect(getModelSupportedTagValues('scenema_audio')).toContain(
      '<action>laughs softly</action>',
    );
    expect(getModelSupportedTagValues('chatterbox_turbo')).toContain('[cough]');
    expect(getModelSupportedTagValues('dia_1_6b')).toEqual(
      expect.arrayContaining(['[S1]', '[S2]', '(laughs)']),
    );
    expect(getModelSupportedTagValues('vibevoice_1_5b')).toContain('Speaker 1:');
    expect(getModelSupportedFxTags('higgs_audio_v3').length).toBeGreaterThan(0);
  });

  it('attaches X-NL-Admin-Email and X-NL-Admin-Token to both startVoiceCloneJob and pollVoiceCloneJob when admin is signed in, and surfaces adminDiagnostics.detail', async () => {
    const { startVoiceCloneJob, pollVoiceCloneJob } = await import(
      '../services/voiceCloningClient'
    );
    const capturedCalls: Array<{ url: string; headers: Record<string, string> }> = [];
    const originalFetch = globalThis.fetch;

    localStorage.setItem('nl_admin_token', 'voice-admin-tok');
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const rawHeaders = (init?.headers || {}) as Record<string, string>;
      capturedCalls.push({ url, headers: { ...rawHeaders } });

      if (url.includes('/studio/voice-clone/start')) {
        return new Response(
          JSON.stringify({
            ok: true,
            jobToken: 'tok_voice_1',
            status: 'processing',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({
          ok: false,
          status: 'failed',
          message: 'تعذر إتمام التوليد حالياً.',
          adminDiagnostics: {
            spaceId: 'ResembleAI/Chatterbox-Multilingual',
            apiName: '/generate',
            detail: 'Reference audio sample rate mismatch',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const dummyBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/wav' });
      const startRes = await startVoiceCloneJob({
        modelId: 'chatterbox_multilingual',
        text: 'مرحباً بكم في استوديو استنساخ الصوت',
        referenceAudioBlob: dummyBlob,
        adminEmail: 'noureddinelmobaraki@gmail.com',
      });
      expect(startRes.jobToken).toBe('tok_voice_1');

      const pollRes = await pollVoiceCloneJob(
        'tok_voice_1',
        undefined,
        'noureddinelmobaraki@gmail.com',
      );
      expect(pollRes.status).toBe('failed');
      expect(pollRes.diagnostics?.detail).toBe('Reference audio sample rate mismatch');

      expect(capturedCalls).toHaveLength(2);
      expect(capturedCalls[0].headers['X-NL-Admin-Email']).toBe(
        'noureddinelmobaraki@gmail.com',
      );
      expect(capturedCalls[0].headers['X-NL-Admin-Token']).toBe('voice-admin-tok');
      expect(capturedCalls[1].headers['X-NL-Admin-Email']).toBe(
        'noureddinelmobaraki@gmail.com',
      );
      expect(capturedCalls[1].headers['X-NL-Admin-Token']).toBe('voice-admin-tok');
    } finally {
      globalThis.fetch = originalFetch;
      localStorage.removeItem('nl_admin_token');
    }
  });

  it('sends forceRouteKey and X-NL-Admin-Temp-Key for Admin, parses routeKey/routeLabel/spaceId, and falls back gracefully in WAV normalizer', async () => {
    const { normalizeReferenceAudioToWav } = await import(
      '../utils/referenceAudioWavNormalizer'
    );
    const { startVoiceCloneJob, pollVoiceCloneJob } = await import(
      '../services/voiceCloningClient'
    );

    const smallBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/webm' });
    const normalizedFallback = await normalizeReferenceAudioToWav(smallBlob);
    expect(normalizedFallback).toBeInstanceOf(File);

    const captured: Array<{ url: string; headers: Record<string, string>; forceRouteKey?: string | null }> = [];
    const originalFetch = globalThis.fetch;
    localStorage.setItem('nl_admin_token', 'voice-admin-tok');

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const rawHeaders = (init?.headers || {}) as Record<string, string>;
      let forceRouteKey: string | null = null;
      if (init?.body instanceof FormData) {
        const val = init.body.get('forceRouteKey');
        forceRouteKey = typeof val === 'string' ? val : null;
      }
      captured.push({ url, headers: { ...rawHeaders }, forceRouteKey });

      if (url.includes('/studio/voice-clone/start')) {
        return new Response(
          JSON.stringify({
            ok: true,
            jobToken: 'tok_route_2',
            status: 'pending',
            routeKey: 'r2',
            routeLabel: 'المسار 2 · ResembleAI/chatterbox-turbo-demo',
            spaceId: 'ResembleAI/chatterbox-turbo-demo',
          }),
          { status: 202, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(
        JSON.stringify({
          ok: true,
          status: 'completed',
          audioUrl: 'https://worker.test/studio/zerogpu/proxy-media?url=test.wav',
          routeKey: 'r2',
          routeLabel: 'المسار 2 · ResembleAI/chatterbox-turbo-demo',
          spaceId: 'ResembleAI/chatterbox-turbo-demo',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const startRes = await startVoiceCloneJob({
        modelId: 'chatterbox_multilingual',
        text: 'اختبار التوجيه المتعدد',
        referenceAudioBlob: smallBlob,
        forceRouteKey: 'r2',
        adminEmail: 'noureddinelmobaraki@gmail.com',
        adminTempHfKey: 'hf_temp_admin_key_123',
      });
      expect(startRes.routeKey).toBe('r2');
      expect(startRes.routeLabel).toBe('المسار 2 · ResembleAI/chatterbox-turbo-demo');
      expect(startRes.spaceId).toBe('ResembleAI/chatterbox-turbo-demo');

      const pollRes = await pollVoiceCloneJob(
        'tok_route_2',
        undefined,
        'noureddinelmobaraki@gmail.com',
        undefined,
        'hf_temp_admin_key_123',
      );
      expect(pollRes.status).toBe('completed');
      expect(pollRes.routeKey).toBe('r2');
      expect(pollRes.routeLabel).toBe('المسار 2 · ResembleAI/chatterbox-turbo-demo');

      expect(captured).toHaveLength(2);
      expect(captured[0].forceRouteKey).toBe('r2');
      expect(captured[0].headers['X-NL-Admin-Temp-Key']).toBe('hf_temp_admin_key_123');
      expect(captured[1].headers['X-NL-Admin-Temp-Key']).toBe('hf_temp_admin_key_123');
    } finally {
      globalThis.fetch = originalFetch;
      localStorage.removeItem('nl_admin_token');
    }
  });

  it('wires repaired Voice Cloning Spaces, Dia2 backup, free-first Gemini TTS sample ordering, and Groq/MeloTTS failover in cloudflare/worker.js', async () => {
    const workerSrc = await readFile(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');

    expect(workerSrc).toContain(
      'const sampleModels = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];',
    );
    expect(workerSrc).toContain('"@cf/myshell-ai/melotts"');
    expect(workerSrc).toContain('"canopylabs/orpheus-v1-english"');
    expect(workerSrc).toContain('"canopylabs/orpheus-arabic-saudi"');
    expect(workerSrc).toContain('callFreeEmergencyTtsFailover(env, body.text)');

    expect(workerSrc).toMatch(
      /id:\s*"fish_speech_1_5"[^}]*spaceId:\s*"fishaudio\/Drama-3"[^}]*fallbackSpaceId:\s*"artificialguybr\/fish-s2-pro-zero"/,
    );
    expect(workerSrc).toMatch(
      /id:\s*"arabic_f5_tts_v2"[^}]*spaceId:\s*"ResembleAI\/Chatterbox-Multilingual-TTS"[^}]*fallbackSpaceId:\s*"Qwen\/Qwen3-TTS"/,
    );
    expect(workerSrc).toMatch(
      /id:\s*"dia_1_6b"[^}]*spaceId:\s*"nari-labs\/Dia-1\.6B"[^}]*fallbackSpaceId:\s*"nari-labs\/Dia2-2B"/,
    );
    expect(workerSrc).toContain('dia_1_6b: ["nari-labs/Dia2-2B"]');
    expect(workerSrc).toContain('"ibrahimsalah/arabic-f5-tts"');
    expect(workerSrc).toContain('"fishaudio/fish-speech-1"');
  });
});

