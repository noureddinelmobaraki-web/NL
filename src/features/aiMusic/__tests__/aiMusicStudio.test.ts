import { describe, expect, it } from 'vitest';
import {
  AI_MUSIC_MODELS,
  AI_MUSIC_MODE_TABS,
  getAiMusicModelById,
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
  it('registers all 11 verified music, singing, and stem engines in strict ranked order with zero duplicate IDs', () => {
    expect(AI_MUSIC_MODELS).toHaveLength(11);
    expect(AI_MUSIC_MODE_TABS).toHaveLength(5);

    const ids = AI_MUSIC_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(11);
    expect(ids).toEqual([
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

    for (let idx = 0; idx < AI_MUSIC_MODELS.length; idx++) {
      const model = AI_MUSIC_MODELS[idx];
      expect(model.rank).toBe(idx + 1);
      expect(getAiMusicModelById(model.id).id).toBe(model.id);
    }

    const fullSongs = AI_MUSIC_MODELS.filter((m) => m.mode === 'song_gen');
    const singingVc = AI_MUSIC_MODELS.filter((m) => m.mode === 'singing_vc');
    const instrumentals = AI_MUSIC_MODELS.filter((m) => m.mode === 'instrumental');
    const stems = AI_MUSIC_MODELS.filter((m) => m.mode === 'stems_mastering');

    expect(fullSongs.map((m) => m.id)).toEqual([
      'ace_step_1_5',
      'heartmula',
      'diffrhythm_2',
      'diffrhythm',
    ]);
    expect(singingVc.map((m) => m.id)).toEqual([
      'soulx_singer',
      'omnivoice_singing',
      'seed_vc',
    ]);
    expect(instrumentals.map((m) => m.id)).toEqual([
      'stable_audio_open',
      'musicgen_stereo',
    ]);
    expect(stems.map((m) => m.id)).toEqual(['bs_roformer_sep', 'audio_sr']);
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
});

