import { describe, expect, it } from 'vitest';
import {
  STYLE_LAB_MODELS,
  STYLE_LAB_WINDOW_TABS,
  getStyleLabModelById,
  getStyleLabModelsByWindow,
} from '../constants/styleLabModels';
import {
  CREATIVE_LAB_CATEGORIES,
  CREATIVE_LAB_MODELS,
} from '../../aiImages/constants/creativeLabsModels';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import { resolveActiveSeoKey } from '../../../config/routeSeoMeta';
import { resolveCanonicalPageTarget } from '../../../features/agentControl/pageRegistry';
import { toolScopeToAdminSlug } from '../../../features/universalVault/adminWindows/adminArchiveBus';
import { SOLAR_ORBS } from '../../../components/launcher/solarCatalog';
import {
  PAGE_META,
  buildNotchDestinations,
} from '../../../components/notch/notch.constants';

const FORBIDDEN_INFRA_LEAK_RE =
  /\b(Hugging\s*Face|huggingface|ZeroGPU|hf\.space|Cloudflare|pollinations|wavespeed|zhipu|Gradio|GitHub\s*Actions)\b/i;

describe('AI Style, Face & Fashion Lab (/ai-style-lab) + Creative Labs Contract', () => {
  it('registers all 43 Style Lab models across 5 isolated windows and all 42 Creative Labs across 10 categories', () => {
    expect(STYLE_LAB_WINDOW_TABS).toHaveLength(5);
    expect(STYLE_LAB_MODELS).toHaveLength(43);

    const ids = STYLE_LAB_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(43);

    for (const model of STYLE_LAB_MODELS) {
      expect(getStyleLabModelById(model.id).id).toBe(model.id);
    }

    expect(getStyleLabModelsByWindow('face_swap')).toHaveLength(12);
    expect(getStyleLabModelsByWindow('fashion_tryon')).toHaveLength(8);
    expect(getStyleLabModelsByWindow('hair_age_makeup')).toHaveLength(8);
    expect(getStyleLabModelsByWindow('expressions')).toHaveLength(7);
    expect(getStyleLabModelsByWindow('character_sheets')).toHaveLength(8);

    const hair3d = getStyleLabModelById('hairdeck_3d_hair');
    expect(hair3d.outputs).toBe('model/gltf-binary');
    expect(getStyleLabModelById('hairdeck_3d').outputs).toBe('model/gltf-binary');

    expect(CREATIVE_LAB_CATEGORIES).toHaveLength(10);
    expect(CREATIVE_LAB_MODELS).toHaveLength(42);
    expect(new Set(CREATIVE_LAB_MODELS.map((m) => m.id)).size).toBe(42);
  });

  it('enforces Stealth Zero-Leakage across all Style Lab & Creative Labs user-facing strings', () => {
    for (const tab of STYLE_LAB_WINDOW_TABS) {
      expect(tab.labelAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(tab.subtitleAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
    for (const model of STYLE_LAB_MODELS) {
      expect(model.titleAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.shortDescAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.badgeAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
    for (const cat of CREATIVE_LAB_CATEGORIES) {
      expect(cat.labelAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(cat.descAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
    for (const lab of CREATIVE_LAB_MODELS) {
      expect(lab.name).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(lab.descAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(lab.badgeAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
  });

  it('wires /ai-style-lab, /style-lab, Solar orb, Dynamic Island tile, SEO meta, Agent Registry, and Admin Archive slug cleanly', () => {
    const url = buildNlUrl({ page: 'aiStyleLab' });
    expect(url).toMatch(/\/ai-style-lab$/);

    expect(
      parseNlLocation({ pathname: url, search: '', hash: '' }).page,
    ).toBe('aiStyleLab');
    expect(
      parseNlLocation({ pathname: '/style-lab', search: '', hash: '' }).page,
    ).toBe('aiStyleLab');
    expect(
      parseNlLocation({ pathname: '/', search: '?view=ai-style-lab', hash: '' }).page,
    ).toBe('aiStyleLab');

    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'aiStyleLab',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/ai-style-lab',
      }),
    ).toBe('ai-style-lab');

    const agentStyleLab = resolveCanonicalPageTarget('ai-style-lab');
    expect(agentStyleLab?.canonicalId).toBe('ai_style_lab');
    expect(agentStyleLab?.page).toBe('aiStyleLab');

    const agentImages = resolveCanonicalPageTarget('ai-images');
    expect(agentImages?.allowedTabs).toContain('creative_labs');

    expect(toolScopeToAdminSlug('aiStyleLab')).toBe('ai-style-lab');

    const solarOrb = SOLAR_ORBS.find((o) => o.id === 'ai-style-lab');
    expect(solarOrb).toBeDefined();
    expect(solarOrb?.primaryWedge).toBe('ai-tools');
    expect(solarOrb?.orbitRing).toBe(2);

    expect(PAGE_META.aiStyleLab).toBeDefined();
    expect(PAGE_META.aiStyleLab.accent).toBe('#f472b6');

    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'aiStyleLab',
      goHome: noop,
      goto: () => noop,
      isGamesOpen: false,
      openGames: noop,
      closeGames: noop,
      isMoviesOpen: false,
      openMovies: noop,
      closeMovies: noop,
      isTvOpen: false,
      openTv: noop,
      closeTv: noop,
      isRetroOpen: false,
      openRetro: noop,
      closeRetro: noop,
      isXpOpen: false,
      openXp: noop,
      closeXp: noop,
      isMusicOpen: false,
      openMusic: noop,
      closeMusic: noop,
      isAccountsOpen: false,
      openAccounts: noop,
      closeAccounts: noop,
      isLiquidGlassOpen: false,
      liquidGlassMode: 'orbs',
      openLiquidGlass: noop,
      closeLiquidGlass: noop,
      isAiStyleLabOpen: true,
      openAiStyleLab: noop,
      closeAiStyleLab: noop,
    });
    const styleDest = dests.find((d) => d.id === 'ai-style-lab');
    expect(styleDest).toBeDefined();
    expect(styleDest?.isActive).toBe(true);
    expect(styleDest?.href).toMatch(/\/ai-style-lab$/);
  });

  it('forwards admin headers to startStyleLabJob and pollStyleLabJob and normalizes adminDiagnostics.detail', async () => {
    const { startStyleLabJob, pollStyleLabJob } = await import('../services/aiStyleLabClient');
    const capturedCalls: Array<{ url: string; headers: Record<string, string> }> = [];
    const originalFetch = globalThis.fetch;

    localStorage.setItem('nl_admin_token', 'style-admin-tok');
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const rawHeaders = (init?.headers || {}) as Record<string, string>;
      capturedCalls.push({ url, headers: { ...rawHeaders } });

      if (url.includes('/studio/style-lab/start')) {
        return new Response(
          JSON.stringify({
            ok: true,
            jobToken: 'tok_style_1',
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
            spaceId: 'zhengchong/CatVTON-FLUX',
            apiName: '/predict',
            detail: 'Garment mask extraction failed',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const startRes = await startStyleLabJob({
        modelId: 'catvton_flux_tryon',
        window: 'fashion_tryon',
        garmentCategory: 'upper_body',
        prompt: 'editorial streetwear jacket',
        adminEmail: 'noureddinelmobaraki@gmail.com',
      });
      expect(startRes.jobToken).toBe('tok_style_1');

      const pollRes = await pollStyleLabJob(
        'tok_style_1',
        undefined,
        'noureddinelmobaraki@gmail.com',
      );
      expect(pollRes.status).toBe('failed');
      expect(pollRes.adminDiagnostics?.detail).toBe('Garment mask extraction failed');

      expect(capturedCalls).toHaveLength(2);
      expect(capturedCalls[0].headers['X-NL-Admin-Email']).toBe(
        'noureddinelmobaraki@gmail.com',
      );
      expect(capturedCalls[0].headers['X-NL-Admin-Token']).toBe('style-admin-tok');
      expect(capturedCalls[1].headers['X-NL-Admin-Email']).toBe(
        'noureddinelmobaraki@gmail.com',
      );
      expect(capturedCalls[1].headers['X-NL-Admin-Token']).toBe('style-admin-tok');
    } finally {
      globalThis.fetch = originalFetch;
      localStorage.removeItem('nl_admin_token');
    }
  });

  it('forwards pinnedRouteKey in Style Lab JSON requests while blocking adminTestRouteKey for non-admin callers', async () => {
    const { startStyleLabJob } = await import('../services/aiStyleLabClient');
    const originalFetch = globalThis.fetch;
    const payloads: Array<Record<string, unknown>> = [];

    localStorage.clear();
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof init?.body === 'string') {
        payloads.push(JSON.parse(init.body) as Record<string, unknown>);
      }
      return new Response(
        JSON.stringify({ ok: true, jobToken: 'tok_style_pin_1', status: 'processing' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      await startStyleLabJob({
        modelId: 'leffa_tryon',
        window: 'fashion_tryon',
        prompt: 'editorial silk jacket',
        pinnedRouteKey: 'r2',
        adminTestRouteKey: 'r4',
        adminTestSpaceId: 'evil/leak',
        adminEmail: 'guest@example.com',
      });

      expect(payloads).toHaveLength(1);
      expect(payloads[0].pinnedRouteKey).toBe('r2');
      expect(payloads[0].adminTestRouteKey).toBeUndefined();
      expect(payloads[0].adminTestSpaceId).toBeUndefined();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
