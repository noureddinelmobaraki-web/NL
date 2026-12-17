import { describe, expect, it } from 'vitest';
import {
  AI_VIDEO_MODELS,
  getAiVideoModelById,
  getAiVideoModelsForMode,
  getAiVideoModelsForSubWindow,
} from '../constants/aiVideoModels';
import { VIDEO_RELIGHT_LOOKS } from '../components/AiVideoSettingsPanel';
import {
  consumeAiVideoHandoff,
  peekAiVideoHandoff,
  stageAiVideoHandoff,
} from '../services/aiVideoHandoffStore';

const FORBIDDEN_INFRA_LEAK_RE =
  /\b(Hugging\s*Face|huggingface|ZeroGPU|hf\.space|Cloudflare|pollinations|wavespeed|zhipu|Gradio|GitHub\s*Actions)\b/i;

describe('AI Video Studio Registry & Handoff Contract (Part 1 + Part 2 + Part 3)', () => {
  it('registers all 70 verified video, VSR/120fps, matting/erase, relight/foley & avatar/dub/swap models with unique IDs', () => {
    expect(AI_VIDEO_MODELS).toHaveLength(70);

    const ids = AI_VIDEO_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(70);
    expect(ids).toContain('wan_2_2_ti2v_5b');

    for (const model of AI_VIDEO_MODELS) {
      expect(getAiVideoModelById(model.id)?.id).toBe(model.id);
    }

    expect(getAiVideoModelsForSubWindow('generate').length).toBeGreaterThanOrEqual(30);
    expect(getAiVideoModelsForSubWindow('upscale_vfi')).toHaveLength(17);
    expect(getAiVideoModelsForSubWindow('matting_erase').length).toBeGreaterThanOrEqual(9);
    expect(getAiVideoModelsForSubWindow('relight_foley')).toHaveLength(4);
    expect(getAiVideoModelsForSubWindow('avatar_dub_swap')).toHaveLength(9);
    expect(VIDEO_RELIGHT_LOOKS).toHaveLength(12);
  });

  it('enforces Stealth Zero-Leakage in all user-facing model titles, badges, descriptions, and relight look presets', () => {
    for (const model of AI_VIDEO_MODELS) {
      expect(model.titleAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.titleEn).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.badgeAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.descriptionAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
    for (const look of VIDEO_RELIGHT_LOOKS) {
      expect(look.labelAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
  });

  it('filters models cleanly across all studio modes with LongCat-Video-Avatar 1.6 at top of lipsync', () => {
    expect(getAiVideoModelsForMode('t2v').length).toBeGreaterThanOrEqual(20);
    expect(getAiVideoModelsForMode('i2v').length).toBeGreaterThanOrEqual(24);
    expect(getAiVideoModelsForMode('first_last').length).toBeGreaterThanOrEqual(3);
    expect(getAiVideoModelsForMode('video_edit').length).toBeGreaterThanOrEqual(13);
    expect(getAiVideoModelsForMode('camera_control').map((m) => m.id)).toContain(
      'ltx_2_camera_dolly',
    );

    const lipsyncModels = getAiVideoModelsForMode('lipsync');
    expect(lipsyncModels).toHaveLength(9);
    expect(lipsyncModels[0].id).toBe('longcat_avatar_1_6');

    expect(getAiVideoModelsForMode('upscale')).toHaveLength(17);
  });

  it('stages, peeks, and consumes cross-studio media handoff payloads cleanly', () => {
    stageAiVideoHandoff({
      targetMode: 'i2v',
      sourceStudio: 'aiImages',
      imageUrl: 'https://example.com/frame.png',
      prompt: 'تحريك سينمائي بطيء',
    });

    const peeked = peekAiVideoHandoff();
    expect(peeked).not.toBeNull();
    expect(peeked?.targetMode).toBe('i2v');
    expect(peeked?.imageUrl).toBe('https://example.com/frame.png');

    const consumed = consumeAiVideoHandoff();
    expect(consumed?.prompt).toBe('تحريك سينمائي بطيء');
    expect(peekAiVideoHandoff()).toBeNull();
  });

  it('attaches X-NL-Admin-Email and X-NL-Admin-Token to both startAiVideoJob and pollAiVideoJob when admin is signed in, and preserves adminDiagnostics.detail', async () => {
    const { startAiVideoJob, pollAiVideoJob } = await import('../services/aiVideoClient');
    const capturedCalls: Array<{ url: string; headers: Record<string, string> }> = [];
    const originalFetch = globalThis.fetch;

    localStorage.setItem('nl_admin_token', 'secret-admin-token-123');
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const rawHeaders = (init?.headers || {}) as Record<string, string>;
      capturedCalls.push({ url, headers: { ...rawHeaders } });

      if (url.includes('/studio/video/start')) {
        return new Response(
          JSON.stringify({
            ok: true,
            jobToken: 'tok_video_1',
            status: 'processing',
            adminDiagnostics: {
              spaceId: 'Lightricks/LTX-2-Video',
              apiName: '/generate',
            },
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
            spaceId: 'Lightricks/LTX-2-Video',
            apiName: '/generate',
            detail: 'Upstream timeout after 45s',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      const startRes = await startAiVideoJob({
        modelId: 'ltx_2_3',
        mode: 't2v',
        prompt: 'Cinematic desert sunrise',
        adminEmail: 'noureddinelmobaraki@gmail.com',
      });
      expect(startRes.jobToken).toBe('tok_video_1');

      const pollRes = await pollAiVideoJob(
        'tok_video_1',
        undefined,
        'noureddinelmobaraki@gmail.com',
      );
      expect(pollRes.status).toBe('failed');
      expect(pollRes.diagnostics?.detail).toBe('Upstream timeout after 45s');

      expect(capturedCalls).toHaveLength(2);
      expect(capturedCalls[0].headers['X-NL-Admin-Email']).toBe(
        'noureddinelmobaraki@gmail.com',
      );
      expect(capturedCalls[0].headers['X-NL-Admin-Token']).toBe('secret-admin-token-123');
      expect(capturedCalls[1].headers['X-NL-Admin-Email']).toBe(
        'noureddinelmobaraki@gmail.com',
      );
      expect(capturedCalls[1].headers['X-NL-Admin-Token']).toBe('secret-admin-token-123');
    } finally {
      globalThis.fetch = originalFetch;
      localStorage.removeItem('nl_admin_token');
    }
  });

  it('removes dead video Spaces from active routes, wires acvlab/FantasyTalking backups, and prioritizes free Zhipu cogvideox-flash over paid Pollinations video', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const workerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'cloudflare/worker.js'),
      'utf8',
    );

    const activeRegistrySlice = workerSrc.slice(
      workerSrc.indexOf('const HF_ZEROGPU_PART3_EXPANSION = {'),
      workerSrc.indexOf('const DEAD_404_HF_SPACES = new Set(['),
    );
    expect(activeRegistrySlice).not.toContain('Wan-AI/Wan2.2-TI2V-5B');
    expect(activeRegistrySlice).not.toContain('PKU-YuanGroup/ConsisID');
    expect(activeRegistrySlice).not.toContain('fffiloni/OutofLipSync');
    expect(activeRegistrySlice).not.toContain('alexnasa/LTX-2-FaceSwap');
    expect(activeRegistrySlice).not.toContain('ltx-community/ltx-2.3-upscaler');

    const backupBlock = workerSrc.slice(
      workerSrc.indexOf('const MODEL_EXTRA_BACKUP_ROUTES = {'),
      workerSrc.indexOf('const DEAD_404_HF_SPACES = new Set(['),
    );
    expect(backupBlock).toContain('acvlab/FantasyTalking');
    expect(backupBlock).toContain('omni_avatar:');
    expect(backupBlock).toContain('echo_mimic:');
    expect(backupBlock).toContain('seedvr2_7b_video:');

    const deadBlock = workerSrc.slice(
      workerSrc.indexOf('const DEAD_404_HF_SPACES = new Set(['),
      workerSrc.indexOf('function buildOrderedModelRoutes('),
    );
    expect(deadBlock).toContain('"wan-ai/wan2.2-ti2v-5b"');
    expect(deadBlock).toContain('"lightricks/ltx-2-video"');
    expect(deadBlock).toContain('"alexnasa/ltx-2-faceswap"');
    expect(deadBlock).toContain('"fffiloni/outoflipsync"');
    expect(deadBlock).toContain('"pku-yuangroup/consisid"');
    expect(deadBlock).toContain('"ltx-community/ltx-2.3-upscaler"');

    const fastNonZeroGpuBlock = workerSrc.slice(
      workerSrc.indexOf('async function tryFastNonZeroGpuVideoStart('),
      workerSrc.indexOf('async function handleStudioVideoStart('),
    );
    expect(fastNonZeroGpuBlock).toContain('"api_zhipu_cogvideox_flash"');
    expect(fastNonZeroGpuBlock).not.toContain('"api_poll_seedance_2_5_flash"');
    expect(fastNonZeroGpuBlock).not.toContain('"api_poll_wan_3_0"');
  });
});
