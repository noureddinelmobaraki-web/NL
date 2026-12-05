import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BaseStudioModelLike, StudioAdminModelConfig } from '../studioAdminTypes';

const supabaseMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  maybeSingle: vi.fn(),
  upsertSingle: vi.fn(),
  from: vi.fn(),
}));

vi.mock('../../../config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: supabaseMocks.getSession,
    },
    from: supabaseMocks.from,
  },
}));

import {
  createDefaultStudioModelConfig,
  fetchStudioModelConfig,
  resolveBaseModelsForWindow,
  sanitizeStudioModelConfig,
  saveStudioModelConfig,
} from '../studioModelConfigService';

const ADMIN_EMAIL = 'noureddinelmobaraki@gmail.com';

describe('Studio Global Admin Model Manager (Supabase nl_studio_model_configs)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    supabaseMocks.from.mockImplementation(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: supabaseMocks.maybeSingle,
        }),
      }),
      upsert: (payload: Record<string, unknown>) => ({
        select: () => ({
          single: () => supabaseMocks.upsertSingle(payload),
        }),
      }),
    }));
  });

  it('rejects save clearly when admin is unauthorized or Supabase session is missing (never fakes success)', async () => {
    const cfg = createDefaultStudioModelConfig('aiImages');

    await expect(
      saveStudioModelConfig('aiImages', cfg, 'guest@example.com'),
    ).rejects.toThrow('صلاحية التعديل');

    supabaseMocks.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    await expect(
      saveStudioModelConfig('aiImages', cfg, ADMIN_EMAIL),
    ).rejects.toThrow('انتهت جلسة تسجيل الدخول');
  });

  it('throws clear Arabic error when Supabase upsert fails instead of reporting false success', async () => {
    const cfg = createDefaultStudioModelConfig('aiVideo');

    supabaseMocks.getSession.mockResolvedValueOnce({
      data: { session: { user: { email: ADMIN_EMAIL } } },
      error: null,
    });

    supabaseMocks.upsertSingle.mockResolvedValueOnce({
      data: null,
      error: { message: 'new row violates row-level security policy' },
    });

    await expect(
      saveStudioModelConfig('aiVideo', cfg, ADMIN_EMAIL),
    ).rejects.toThrow('تعذر حفظ ترتيب الموديلات في Supabase');
  });

  it('persists ordering, Trash Bin hidden models, and UI-only overrides to Supabase, mirrors to Worker KV, and reads back with zero cache lag', async () => {
    const originalFetch = globalThis.fetch;
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, kvMirrored: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const cfg: StudioAdminModelConfig = {
        studioId: 'aiStyleLab',
        primaryOrder: ['facefusion_zero', 'inswapper_pro'],
        extendedOrder: [],
        windowOrders: {
          face_swap: ['facefusion_zero', 'inswapper_pro'],
        },
        hiddenModelIds: ['roop_unleashed'],
        overrides: {
          facefusion_zero: {
            customName: 'NL Portrait Ultra Custom',
            customDescAr: 'وصف مخصص للعرض فقط مع الحفاظ على المعرّف البرمجي.',
          },
        },
        allowPublicEdit: false,
      };

      supabaseMocks.getSession.mockResolvedValueOnce({
        data: { session: { user: { email: ADMIN_EMAIL } } },
        error: null,
      });

      supabaseMocks.upsertSingle.mockImplementationOnce(async (payload) => ({
        data: {
          ...payload,
          updated_at: '2026-12-05T10:00:00.000Z',
        },
        error: null,
      }));

      const saved = await saveStudioModelConfig('aiStyleLab', cfg, ADMIN_EMAIL);
      expect(saved.studioId).toBe('aiStyleLab');
      expect(saved.windowOrders.face_swap).toEqual(['facefusion_zero', 'inswapper_pro']);
      expect(saved.hiddenModelIds).toEqual(['roop_unleashed']);
      expect(saved.overrides.facefusion_zero?.customName).toBe('NL Portrait Ultra Custom');

      // Best-effort Worker KV mirror called with PUT & X-NL-Admin-Email
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [mirrorUrl, mirrorInit] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(mirrorUrl).toContain('/studio/models/config?studio=aiStyleLab');
      expect(mirrorInit.method).toBe('PUT');
      expect((mirrorInit.headers as Record<string, string>)['X-NL-Admin-Email']).toBe(ADMIN_EMAIL);

      // Next fetchStudioModelConfig reads directly from Supabase row
      supabaseMocks.maybeSingle.mockResolvedValueOnce({
        data: {
          studio_id: 'aiStyleLab',
          primary_order: ['facefusion_zero', 'inswapper_pro'],
          extended_order: [],
          window_orders: { face_swap: ['facefusion_zero', 'inswapper_pro'] },
          hidden_model_ids: ['roop_unleashed'],
          overrides: cfg.overrides,
          allow_public_edit: false,
          updated_at: '2026-12-05T10:00:00.000Z',
        },
        error: null,
      });

      const reloaded = await fetchStudioModelConfig('aiStyleLab');
      expect(reloaded.windowOrders.face_swap).toEqual(['facefusion_zero', 'inswapper_pro']);
      expect(reloaded.hiddenModelIds).toEqual(['roop_unleashed']);
      expect(reloaded.overrides.facefusion_zero?.customName).toBe('NL Portrait Ultra Custom');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('resolves per-window order, Trash Bin visibility, and UI-only display overrides while preserving canonical backend model.id', () => {
    const sampleModels: BaseStudioModelLike[] = [
      { id: 'inswapper_pro', name: 'NL FaceSwap HD', descAr: 'وصف 1', rank: 1 },
      { id: 'facefusion_zero', name: 'NL Portrait Fusion Pro', descAr: 'وصف 2', rank: 2 },
      { id: 'roop_unleashed', name: 'NL Instant Swap', descAr: 'وصف 3', rank: 3 },
    ];

    const cfg: StudioAdminModelConfig = {
      studioId: 'aiStyleLab',
      primaryOrder: [],
      extendedOrder: [],
      windowOrders: {
        face_swap: ['facefusion_zero', 'inswapper_pro'],
      },
      hiddenModelIds: ['roop_unleashed'],
      overrides: {
        facefusion_zero: {
          customName: 'تبديل الملامح الملكي',
          customDescAr: 'وصف مخصص من لوحة الإدارة.',
        },
      },
      allowPublicEdit: false,
    };

    const resolved = resolveBaseModelsForWindow(cfg, 'face_swap', sampleModels);
    expect(resolved.visibleModels).toHaveLength(2);
    expect(resolved.hiddenModels).toHaveLength(1);

    // Order applied, canonical ID untouched
    expect(resolved.visibleModels[0].id).toBe('facefusion_zero');
    expect(resolved.visibleModels[0].name).toBe('NL Portrait Fusion Pro');
    expect(resolved.visibleModels[0].displayName).toBe('تبديل الملامح الملكي');
    expect(resolved.visibleModels[0].displayDescAr).toBe('وصف مخصص من لوحة الإدارة.');
    expect(resolved.visibleModels[0].hasCustomOverride).toBe(true);
    expect(resolved.visibleModels[0].displayRank).toBe(1);

    expect(resolved.visibleModels[1].id).toBe('inswapper_pro');
    expect(resolved.visibleModels[1].displayRank).toBe(2);

    expect(resolved.hiddenModels[0].id).toBe('roop_unleashed');
  });

  it('sanitizes and persists valid opaque pinnedRouteKey values while stripping invalid route keys and raw spaceId fields', async () => {
    const sanitized = sanitizeStudioModelConfig('aiMusic', {
      studioId: 'aiMusic',
      overrides: {
        ace_step_1_5: {
          customName: 'ACE Custom',
          pinnedRouteKey: 'r2',
          pinnedAt: '2026-12-05T12:00:00.000Z',
          spaceId: 'should/never-persist',
        } as Record<string, unknown>,
        heartmula: {
          pinnedRouteKey: 'r0',
        },
        diffrhythm_2: {
          pinnedRouteKey: 'bad-key',
        },
      },
    });

    expect(sanitized.overrides.ace_step_1_5?.pinnedRouteKey).toBe('r2');
    expect(sanitized.overrides.ace_step_1_5?.pinnedAt).toBe('2026-12-05T12:00:00.000Z');
    expect((sanitized.overrides.ace_step_1_5 as Record<string, unknown>)?.spaceId).toBeUndefined();
    expect(sanitized.overrides.heartmula).toBeUndefined();
    expect(sanitized.overrides.diffrhythm_2).toBeUndefined();

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    try {
      supabaseMocks.getSession.mockResolvedValueOnce({
        data: { session: { user: { email: ADMIN_EMAIL } } },
        error: null,
      });

      supabaseMocks.upsertSingle.mockImplementationOnce(async (payload) => ({
        data: {
          ...payload,
          updated_at: '2026-12-05T12:00:00.000Z',
        },
        error: null,
      }));

      const saved = await saveStudioModelConfig('aiMusic', sanitized, ADMIN_EMAIL);
      expect(saved.overrides.ace_step_1_5?.pinnedRouteKey).toBe('r2');
      expect((saved.overrides.ace_step_1_5 as Record<string, unknown>)?.spaceId).toBeUndefined();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
