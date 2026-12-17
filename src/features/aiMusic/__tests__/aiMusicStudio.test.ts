import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AI_MUSIC_MODELS,
  AI_MUSIC_MODE_TABS,
  AI_MUSIC_SUB_WINDOW_TABS,
  getAiMusicModelById,
  getAiMusicModelsForSubWindow,
} from '../constants/aiMusicModels';
import {
  DEFAULT_SONG_LYRICS_AR,
  MUSICAL_KEYS,
  MUSIC_STRUCTURE_SECTION_TAGS,
  MUSIC_STYLE_PRESETS,
} from '../constants/musicStructureTags';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import { resolveActiveSeoKey } from '../../../config/routeSeoMeta';
import { resolveCanonicalPageTarget } from '../../../features/agentControl/pageRegistry';
import { toolScopeToAdminSlug } from '../../../features/universalVault/adminWindows/adminArchiveBus';
import { SOLAR_ORBS } from '../../../components/launcher/solarCatalog';

const FORBIDDEN_INFRA_LEAK_RE =
  /\b(Hugging\s*Face|huggingface|ZeroGPU|hf\.space|Cloudflare|pollinations|wavespeed|zhipu|Gradio|GitHub\s*Actions)\b/i;

describe('AI Music & Singing Studio Contract (/ai-music)', () => {
  it('registers all 38 verified music, humming, singing, MIDI/BPM & SFX engines across 5 sub-windows while keeping ranks 1–11 exact', () => {
    expect(AI_MUSIC_MODELS).toHaveLength(38);
    expect(AI_MUSIC_SUB_WINDOW_TABS).toHaveLength(5);
    expect(AI_MUSIC_MODE_TABS).toHaveLength(8);
    expect(AI_MUSIC_MODE_TABS[0].labelAr).toBe('الكل (38)');

    const ids = AI_MUSIC_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(38);
    expect(ids.slice(0, 11)).toEqual([
      'ace_step_1_5',
      'heartmula',
      'diffrhythm_2',
      'diffrhythm',
      'soulx_singer',
      'omnivoice_singing',
      'seed_vc',
      'stable_audio_open',
      'musicgen_stereo',
      'bs_roformer_sep',
      'audio_sr',
    ]);
    expect(ids).toContain('song_generation_levo');

    for (let idx = 0; idx < AI_MUSIC_MODELS.length; idx++) {
      const model = AI_MUSIC_MODELS[idx];
      expect(model.rank).toBe(idx + 1);
      expect(getAiMusicModelById(model.id).id).toBe(model.id);
    }

    expect(getAiMusicModelsForSubWindow('song_gen')).toHaveLength(12);
    expect(getAiMusicModelsForSubWindow('hum_live')).toHaveLength(5);
    expect(getAiMusicModelsForSubWindow('singing_vc')).toHaveLength(6);
    expect(getAiMusicModelsForSubWindow('midi_analysis')).toHaveLength(6);
    expect(getAiMusicModelsForSubWindow('sfx_clean_stems')).toHaveLength(9);
  });

  it('enforces Stealth Zero-Leakage across all user-facing AI Music model labels, descriptions, and presets', () => {
    for (const model of AI_MUSIC_MODELS) {
      expect(model.titleAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.titleEn).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.badgeAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.descriptionAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }

    for (const preset of MUSIC_STYLE_PRESETS) {
      expect(preset.labelAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(preset.stylePrompt).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
  });

  it('provides song structure section tags, musical keys, default lyrics, and style presets', () => {
    expect(MUSIC_STRUCTURE_SECTION_TAGS.map((t) => t.tag)).toEqual([
      '[Intro]',
      '[Verse]',
      '[Pre-Chorus]',
      '[Chorus]',
      '[Bridge]',
      '[Drop]',
      '[Instrumental]',
      '[Outro]',
    ]);
    expect(MUSICAL_KEYS.length).toBeGreaterThanOrEqual(8);
    expect(MUSIC_STYLE_PRESETS.length).toBeGreaterThanOrEqual(6);
    expect(DEFAULT_SONG_LYRICS_AR).toContain('[Chorus]');
  });

  it('routes /ai-music, /aimusic, query aliases, Solar Launcher orb, SEO meta, Agent Registry, and Admin Archive slug cleanly', () => {
    const aiMusicUrl = buildNlUrl({ page: 'aiMusic' });
    expect(aiMusicUrl).toMatch(/\/ai-music$/);

    expect(
      parseNlLocation({ pathname: aiMusicUrl, search: '', hash: '' }).page,
    ).toBe('aiMusic');
    expect(
      parseNlLocation({ pathname: '/aimusic', search: '', hash: '' }).page,
    ).toBe('aiMusic');
    expect(
      parseNlLocation({ pathname: '/', search: '?view=ai-music', hash: '' })
        .page,
    ).toBe('aiMusic');
    expect(
      parseNlLocation({ pathname: '/', search: '?view=aimusic', hash: '' })
        .page,
    ).toBe('aiMusic');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'aiMusic',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/ai-music',
      }),
    ).toBe('ai-music');

    const agentTarget = resolveCanonicalPageTarget('ai-music');
    expect(agentTarget?.canonicalId).toBe('ai_music');
    expect(agentTarget?.page).toBe('aiMusic');

    expect(toolScopeToAdminSlug('aiMusic')).toBe('ai-music');

    const solarOrb = SOLAR_ORBS.find((o) => o.id === 'ai-music');
    expect(solarOrb).toBeDefined();
    expect(solarOrb?.tethers).toEqual(['ai-tools', 'listen']);
    expect(solarOrb?.primaryWedge).toBe('ai-tools');
  });

  it('attaches X-NL-Admin-Email and X-NL-Admin-Token to both startAiMusicJob and pollAiMusicJob when admin is signed in, and surfaces adminDiagnostics.detail', async () => {
    const { startAiMusicJob, pollAiMusicJob } = await import('../services/aiMusicClient');
    const capturedCalls: Array<{ url: string; headers: Record<string, string> }> = [];
    const originalFetch = globalThis.fetch;

    localStorage.setItem('nl_admin_token', 'music-admin-tok');
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const rawHeaders = (init?.headers || {}) as Record<string, string>;
      capturedCalls.push({ url, headers: { ...rawHeaders } });

      if (url.includes('/studio/audio-ai/start')) {
        return new Response(
          JSON.stringify({
            ok: true,
            jobToken: 'tok_music_1',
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
            spaceId: 'ACE-Step/ACE-Step-v1.5',
            apiName: '/generate',
            detail: 'Audio encoder queue full',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const startRes = await startAiMusicJob({
        modelId: 'ace_step_1_5',
        lyrics: '[Chorus] يا ليل النجوم',
        stylePrompt: 'Arabic orchestral pop',
        adminEmail: 'noureddinelmobaraki@gmail.com',
      });
      expect(startRes.jobToken).toBe('tok_music_1');

      const pollRes = await pollAiMusicJob(
        'tok_music_1',
        undefined,
        'noureddinelmobaraki@gmail.com',
      );
      expect(pollRes.status).toBe('failed');
      expect(pollRes.diagnostics?.detail).toBe('Audio encoder queue full');

      expect(capturedCalls).toHaveLength(2);
      expect(capturedCalls[0].headers['X-NL-Admin-Email']).toBe(
        'noureddinelmobaraki@gmail.com',
      );
      expect(capturedCalls[0].headers['X-NL-Admin-Token']).toBe('music-admin-tok');
      expect(capturedCalls[1].headers['X-NL-Admin-Email']).toBe(
        'noureddinelmobaraki@gmail.com',
      );
      expect(capturedCalls[1].headers['X-NL-Admin-Token']).toBe('music-admin-tok');
    } finally {
      globalThis.fetch = originalFetch;
      localStorage.removeItem('nl_admin_token');
    }
  });

  it('forwards pinnedRouteKey for all users while strictly gating adminTestRouteKey behind signed-in admin', async () => {
    const { startAiMusicJob } = await import('../services/aiMusicClient');
    const originalFetch = globalThis.fetch;
    const bodies: FormData[] = [];

    localStorage.clear();
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body instanceof FormData) {
        bodies.push(init.body);
      }
      return new Response(
        JSON.stringify({ ok: true, jobToken: 'tok_pin_1', status: 'processing' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      await startAiMusicJob({
        modelId: 'minimax_music3_jam',
        stylePrompt: 'Arabic cinematic pop',
        pinnedRouteKey: 'r2',
        adminTestRouteKey: 'r3',
        adminTestSpaceId: 'evil/leak',
        adminEmail: 'guest@example.com',
      });

      expect(bodies).toHaveLength(1);
      expect(bodies[0].get('pinnedRouteKey')).toBe('r2');
      expect(bodies[0].get('adminTestRouteKey')).toBeNull();
      expect(bodies[0].get('adminTestSpaceId')).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('repairs all 8 dead Music & Audio Spaces and blocks dead IDs in cloudflare/worker.js', async () => {
    const workerSrc = await readFile(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');

    const expectedRoutes: Array<[string, string]> = [
      ['rvc_singing_cover', 'r3gm/rvc_zero'],
      ['yingmusic_svc', 'Plachta/Seed-VC'],
      ['basic_pitch_midi', 'mimbres/YourMT3'],
      ['allin1_bpm_chords', 'nvidia/music-flamingo'],
      ['audioldm2_sfx', 'OpenSound/EzAudio'],
      ['tangoflux_foley', 'hkchengrex/MMAudio'],
      ['deepfilternet_denoise', 'ResembleAI/resemble-enhance'],
      ['magenta_rt_2', 'facebook/MusicGen'],
    ];

    for (const [modelId, primarySpace] of expectedRoutes) {
      const escapedSpace = primarySpace.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      expect(workerSrc).toMatch(
        new RegExp(`id:\\s*"${modelId}"[^}]*spaceId:\\s*"${escapedSpace}"`),
      );
    }

    const deadSpaces = [
      'aslp-lab/yingmusic-svc',
      'declare-lab/tangoflux',
      'haoheliu/audioldm2',
      'multimodalart/magenta-rt-jam-dev',
      'spotify/basic-pitch',
      'taejunkim/allin1',
      'hshr/deepfilternet',
      'lj1995/rvc-v2-demo',
    ];
    for (const dead of deadSpaces) {
      expect(workerSrc).toContain(`"${dead}"`);
    }

    const part2Block = workerSrc.slice(
      workerSrc.indexOf('musicAudioPart2: ['),
      workerSrc.indexOf('styleLab: ['),
    );
    expect(part2Block).not.toMatch(/fallbackSpaceId:\s*"(?:taejunkim\/allin1|declare-lab\/TangoFlux|haoheliu\/audioldm2)"/);
  });
});

