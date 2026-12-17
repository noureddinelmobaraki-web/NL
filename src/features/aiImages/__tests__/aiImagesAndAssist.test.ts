import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  ADMIN_ZEROGPU_MODEL_IDS,
  AI_IMAGE_ASPECT_PRESETS,
  AI_IMAGE_EDIT_TIERS,
  AI_IMAGE_EXTENDED_MODELS,
  AI_IMAGE_MODELS,
  AI_IMAGE_PRIMARY_MODELS,
  AI_IMAGE_STYLE_CHIPS,
  AI_IMAGE_TIERS,
  normalizeUnifiedModelId,
  resolveUnifiedModelSpec,
  type ImageGenerationJob,
} from '../aiImagesTypes';
import {
  FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
  StudioImageError,
  analyzeImageToPrompt,
  formatStudioImageErrorForRole,
  generateStudio3dModel,
  generateStudioImage,
} from '../aiImagesClient';
import { summarizeJobQueueCounts } from '../components/ImageJobQueueTray';
import { parseGlbBinaryMesh } from '../components/GlbOrbitViewer';
import {
  MAX_GLOBAL_CONCURRENT_JOBS,
  PER_MODEL_COOLDOWN_MS,
  createModelQueueScheduler,
} from '../modelQueueScheduler';
import {
  createDefaultStudioImagesAdminConfig,
  resolveOrderedVisibleModels,
  sanitizeStudioImagesAdminConfig,
} from '../aiImagesAdminConfig';
import {
  runStudioOcrExtract,
  runStudioTextAssist,
} from '../../studioAssist/textAssistClient';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import {
  buildNotchDestinations,
  PAGE_META,
} from '../../../components/notch/notch.constants';
import {
  consumePendingBgReHandoff,
  consumePendingEditorialCoverHandoff,
  setPendingBgReHandoff,
  setPendingEditorialCoverHandoff,
} from '../../sub/subHandoffStore';

describe('AI Images Super-Studio (/NL/ai-images), Vision, 3D (.glb), OCR & Smart Text-Assist', () => {
  it('routes /NL/ai-images and legacy aliases (?view=ai-images, ?view=aiimages, ?view=images) cleanly', () => {
    const aiImagesUrl = buildNlUrl({ page: 'aiImages' });
    expect(aiImagesUrl).toMatch(/\/ai-images$/);

    expect(
      parseNlLocation({ pathname: aiImagesUrl, search: '', hash: '' }).page,
    ).toBe('aiImages');
    expect(
      parseNlLocation({ pathname: '/', search: '?view=ai-images', hash: '' }).page,
    ).toBe('aiImages');
    expect(
      parseNlLocation({ pathname: '/', search: '?view=aiimages', hash: '' }).page,
    ).toBe('aiImages');
    expect(
      parseNlLocation({ pathname: '/', search: '?view=images', hash: '' }).page,
    ).toBe('aiImages');
  });

  it('registers aiImages in Dynamic Island PAGE_META (#f5f5f5) and buildNotchDestinations', () => {
    expect(PAGE_META.aiImages).toBeDefined();
    expect(PAGE_META.aiImages.accent).toBe('#f5f5f5');

    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'aiImages',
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
      isSubOpen: false,
      openSub: noop,
      closeSub: noop,
      isTxtToAudioOpen: false,
      openTxtToAudio: noop,
      closeTxtToAudio: noop,
      isBgReOpen: false,
      openBgRe: noop,
      closeBgRe: noop,
      isAiImagesOpen: true,
      openAiImages: noop,
      closeAiImages: noop,
    });

    const aiDest = dests.find((d) => d.id === 'ai-images');
    expect(aiDest).toBeDefined();
    expect(aiDest?.label).toBe('AI Images');
    expect(aiDest?.href).toMatch(/\/ai-images$/);
    expect(aiDest?.isActive).toBe(true);
  });

  it('exposes 13 Golden Primary + 12 Extended Secondary unified models (25 total) with exact capability matrix, expanded edit tiers, legacy alias normalization, 5 aspect presets, and 7 style chips', () => {
    expect(AI_IMAGE_PRIMARY_MODELS).toHaveLength(13);
    expect(AI_IMAGE_EXTENDED_MODELS).toHaveLength(12);
    expect(AI_IMAGE_MODELS).toHaveLength(25);
    expect(AI_IMAGE_TIERS).toHaveLength(25);

    const uniqueIds = new Set(AI_IMAGE_MODELS.map((m) => m.id));
    expect(uniqueIds.size).toBe(25);

    expect(AI_IMAGE_PRIMARY_MODELS.map((m) => m.id)).toEqual([
      'flux_1_schnell',
      'flux_2_klein',
      'flux_2_dev',
      'flux_1_dev',
      'sd35_large',
      'leonardo_lucid',
      'leonardo_phoenix',
      'sdxl_horde',
      'flux_2_klein_9b',
      'flux_3_klein',
      'z_image_turbo',
      'qwen_image_2_1',
      'flux_kontext_edit',
    ]);
    for (const primary of AI_IMAGE_PRIMARY_MODELS) {
      expect(primary.tierGroup).toBe('primary');
    }

    expect(AI_IMAGE_EXTENDED_MODELS.map((m) => m.id)).toEqual([
      'flux_1_krea_dev',
      'minimax_h3_image',
      'ideogram_4_6_dev',
      'seedream_5_5',
      'recraft_v4_vector',
      'gpt_image_2_5',
      'grok_imagine',
      'ernie_image_turbo',
      'hidream_o1',
      'juggernaut_xl_horde',
      'prefect_pony_horde',
      'cogview_3_flash',
    ]);
    for (const ext of AI_IMAGE_EXTENDED_MODELS) {
      expect(ext.tierGroup).toBe('extended');
    }

    const byId = Object.fromEntries(AI_IMAGE_MODELS.map((m) => [m.id, m]));

    expect(byId.flux_1_schnell.supportsNegativePrompt).toBe(false);
    expect(byId.flux_1_schnell.maxReferenceImages).toBe(0);
    expect(byId.flux_1_schnell.supportsGuidance).toBe(false);
    expect(byId.flux_1_schnell.steps).toEqual({ min: 1, default: 4, max: 8 });
    expect(byId.flux_1_schnell.supportsTransparentBg).toBe(true);

    expect(byId.flux_2_klein.supportsNegativePrompt).toBe(false);
    expect(byId.flux_2_klein.maxReferenceImages).toBe(4);
    expect(byId.flux_2_klein.supportsGuidance).toBe(true);
    expect(byId.flux_2_klein.steps).toEqual({ min: 4, default: 8, max: 20 });

    expect(byId.flux_2_dev.supportsNegativePrompt).toBe(false);
    expect(byId.flux_2_dev.maxReferenceImages).toBe(4);
    expect(byId.flux_2_dev.supportsGuidance).toBe(true);
    expect(byId.flux_2_dev.steps).toEqual({ min: 10, default: 20, max: 40 });

    expect(byId.flux_1_dev.supportsNegativePrompt).toBe(false);
    expect(byId.flux_1_dev.maxReferenceImages).toBe(0);
    expect(byId.flux_1_dev.supportsGuidance).toBe(true);
    expect(byId.flux_1_dev.steps).toEqual({ min: 10, default: 20, max: 50 });

    expect(byId.sd35_large.supportsNegativePrompt).toBe(true);
    expect(byId.sd35_large.maxReferenceImages).toBe(0);
    expect(byId.sd35_large.supportsGuidance).toBe(true);
    expect(byId.sd35_large.steps).toEqual({ min: 12, default: 28, max: 50 });

    expect(byId.leonardo_lucid.supportsNegativePrompt).toBe(true);
    expect(byId.leonardo_lucid.maxReferenceImages).toBe(0);
    expect(byId.leonardo_lucid.supportsGuidance).toBe(true);
    expect(byId.leonardo_lucid.steps).toEqual({ min: 10, default: 20, max: 40 });

    expect(byId.leonardo_phoenix.supportsNegativePrompt).toBe(true);
    expect(byId.leonardo_phoenix.maxReferenceImages).toBe(0);
    expect(byId.leonardo_phoenix.supportsGuidance).toBe(true);
    expect(byId.leonardo_phoenix.steps).toEqual({ min: 10, default: 20, max: 40 });

    expect(byId.sdxl_horde.supportsNegativePrompt).toBe(true);
    expect(byId.sdxl_horde.maxReferenceImages).toBe(0);
    expect(byId.sdxl_horde.supportsGuidance).toBe(true);
    expect(byId.sdxl_horde.steps).toEqual({ min: 12, default: 20, max: 35 });

    expect(byId.flux_2_klein_9b.maxReferenceImages).toBe(4);
    expect(byId.flux_2_klein_9b.steps).toEqual({ min: 4, default: 4, max: 4 });
    expect(byId.flux_kontext_edit.maxReferenceImages).toBe(4);
    expect(byId.qwen_image_2_1.maxReferenceImages).toBeGreaterThan(0);

    for (const model of AI_IMAGE_MODELS) {
      expect(model.name.length).toBeGreaterThan(3);
      expect(model.labelAr.length).toBeGreaterThan(3);
      expect(model.providerBadge.length).toBeGreaterThan(2);
      expect(model.badgeAr.length).toBeGreaterThan(1);
      expect(model.descAr.length).toBeGreaterThan(5);
      expect(model.etaLabelAr.length).toBeGreaterThan(2);
      expect(model.steps.min).toBeGreaterThanOrEqual(1);
      expect(model.steps.default).toBeGreaterThanOrEqual(model.steps.min);
      expect(model.steps.default).toBeLessThanOrEqual(model.steps.max);
    }

    const editTierIds = AI_IMAGE_EDIT_TIERS.map((t) => t.id);
    expect(editTierIds).toContain('flux_2_klein_9b');
    expect(editTierIds).toContain('flux_2_dev');
    expect(editTierIds).toContain('flux_2_klein');
    expect(editTierIds).toContain('flux_kontext_edit');
    expect(editTierIds).toContain('qwen_image_2_1');
    expect(editTierIds).toContain('minimax_h3_image');
    expect(editTierIds).toContain('ideogram_4_6_dev');
    expect(ADMIN_ZEROGPU_MODEL_IDS).toEqual([
      'qwen_image_2_1',
      'minimax_h3_image',
      'flux_1_krea_dev',
      'ideogram_4_6_dev',
    ]);
    expect(resolveUnifiedModelSpec('qwen_image_2_1').name).toBe('Qwen-Image 2512');
    expect(resolveUnifiedModelSpec('flux_1_krea_dev').name).toBe('FLUX.1 Krea Dev');
    for (const editTier of AI_IMAGE_EDIT_TIERS) {
      expect(editTier.maxReferenceImages).toBeGreaterThanOrEqual(2);
    }

    expect(normalizeUnifiedModelId('flux_1_schnell_cf')).toBe('flux_1_schnell');
    expect(normalizeUnifiedModelId('pollinations_flux')).toBe('flux_1_schnell');
    expect(normalizeUnifiedModelId('ai_horde_flux')).toBe('sdxl_horde');
    expect(normalizeUnifiedModelId('edit_multi_ultra')).toBe('flux_2_dev');
    expect(normalizeUnifiedModelId('edit_fast')).toBe('flux_2_klein');
    expect(normalizeUnifiedModelId('nextgen_ultra')).toBe('flux_2_dev');
    expect(normalizeUnifiedModelId('instant')).toBe('flux_1_schnell');
    expect(normalizeUnifiedModelId('ming_image_02')).toBe('flux_1_krea_dev');
    expect(resolveUnifiedModelSpec('design_covers').id).toBe('leonardo_lucid');

    expect(AI_IMAGE_ASPECT_PRESETS).toHaveLength(5);
    for (const preset of AI_IMAGE_ASPECT_PRESETS) {
      expect(preset.width % 16).toBe(0);
      expect(preset.height % 16).toBe(0);
      expect(preset.width * preset.height).toBeLessThanOrEqual(1062400);
    }

    expect(AI_IMAGE_STYLE_CHIPS).toHaveLength(7);
    for (const chip of AI_IMAGE_STYLE_CHIPS) {
      expect(chip.labelAr.length).toBeGreaterThan(1);
      expect(chip.promptSuffix.length).toBeGreaterThan(3);
    }
  });

  it('passes in-memory handoff files cleanly between AI Images, BG RE, and Sub Editorial Cover', () => {
    const sampleFile = new File([new Uint8Array(128)], 'gen.png', {
      type: 'image/png',
    });

    setPendingBgReHandoff({ file: sampleFile });
    expect(consumePendingBgReHandoff()?.file).toBe(sampleFile);
    expect(consumePendingBgReHandoff()).toBeNull();

    setPendingEditorialCoverHandoff({ file: sampleFile });
    expect(consumePendingEditorialCoverHandoff()?.file).toBe(sampleFile);
    expect(consumePendingEditorialCoverHandoff()).toBeNull();
  });

  it('calls POST /studio/image, /studio/vision, async /studio/3d/start -> /studio/3d/poll (202 -> 200), /studio/ocr, and /studio/text-assist statelessly', async () => {
    const fakePngBytes = new Uint8Array(256);
    fakePngBytes[0] = 0x89;
    fakePngBytes[1] = 0x50;
    fakePngBytes[2] = 0x4e;
    fakePngBytes[3] = 0x47;

    const fakeSvgPayload =
      '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#000"/><circle cx="256" cy="256" r="120" fill="#fff"/></svg>';

    const fakeGlbBytes = new Uint8Array(256);
    // glTF magic 0x46546C67 ('glTF')
    fakeGlbBytes[0] = 0x67;
    fakeGlbBytes[1] = 0x6c;
    fakeGlbBytes[2] = 0x54;
    fakeGlbBytes[3] = 0x46;

    let pollCount = 0;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/studio/image')) {
        const bodyText = typeof init?.body === 'string' ? init.body : '';
        if (bodyText.includes('recraft_v4_vector')) {
          return new Response(fakeSvgPayload, {
            status: 200,
            headers: {
              'Content-Type': 'image/svg+xml',
              'Cache-Control': 'no-store',
              'X-Studio-Image-Tier': 'recraft_v4_vector',
              'X-Studio-Image-Model': 'Recraft V4.1 Vector SVG',
              'X-Studio-Image-Provider': 'Pollinations.ai',
              'X-Image-Seed': '888',
            },
          });
        }
        return new Response(fakePngBytes, {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'no-store',
            'X-Studio-Image-Tier': 'flux_1_schnell',
            'X-Studio-Image-Model': 'FLUX.1 Schnell',
            'X-Studio-Image-Provider': 'Cloudflare Workers AI',
            'X-Image-Seed': '424242',
          },
        });
      }
      if (url.endsWith('/studio/vision')) {
        return new Response(
          JSON.stringify({
            ok: true,
            englishPrompt: 'cinematic noir portrait, dramatic rim light, 85mm lens',
            arabicSummary: 'بورتريه سينمائي بأسلوب النوير وإضاءة جانبية درامية',
            negativePrompt: 'blurry, low quality, watermark',
            suggestedAspect: '16:9',
            styleTags: ['نوير', 'سينمائي', '85mm'],
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            },
          },
        );
      }
      if (url.endsWith('/studio/3d/start')) {
        return new Response(
          JSON.stringify({
            ok: true,
            jobToken: 'signed_job_token_123.sig',
            stage: 'generating_3d',
            seed: 777,
            previewImageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            },
          },
        );
      }
      if (url.includes('/studio/3d/poll?job=')) {
        pollCount += 1;
        if (pollCount === 1) {
          return new Response(JSON.stringify({ ok: true, status: 'pending' }), {
            status: 202,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            },
          });
        }
        return new Response(fakeGlbBytes, {
          status: 200,
          headers: {
            'Content-Type': 'model/gltf-binary',
            'Cache-Control': 'no-store',
            'X-Image-Seed': '777',
          },
        });
      }
      if (url.endsWith('/studio/ocr')) {
        return new Response(
          JSON.stringify({
            ok: true,
            mode: 'diacritized_ar',
            text: 'قِفَا نَبْكِ مِنْ ذِكْرَى حَبِيبٍ وَمَنْزِلِ',
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            },
          },
        );
      }
      if (url.endsWith('/studio/text-assist')) {
        return new Response(
          JSON.stringify({
            ok: true,
            action: 'invent_style',
            stylePrompt: 'إلقاء درامي عميق',
            taggedText: 'مَرْحَباً بِكُمْ [pause] فِي الاسْتُودْيُو',
            suggestedVoice: 'gulf_arabic_special',
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            },
          },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const imgRes = await generateStudioImage({
      prompt: 'بورتريه سينمائي نوير',
      tier: 'flux_1_schnell',
      width: 1024,
      height: 1024,
      steps: 4,
      guidance: 3.5,
      enhancePrompt: true,
    });
    expect(imgRes.usedTier).toBe('flux_1_schnell');
    expect(imgRes.usedModelName).toBe('FLUX.1 Schnell');
    expect(imgRes.usedProvider).toBe('Cloudflare Workers AI');
    expect(imgRes.seed).toBe(424242);
    expect(imgRes.blob.size).toBe(256);

    const svgRes = await generateStudioImage({
      prompt: 'minimalist geometric emblem logo',
      tier: 'recraft_v4_vector',
      width: 1024,
      height: 1024,
    });
    expect(svgRes.usedTier).toBe('recraft_v4_vector');
    expect(svgRes.blob.type).toBe('image/svg+xml');
    expect(svgRes.blob.size).toBeGreaterThan(64);

    const visionRes = await analyzeImageToPrompt({
      imageBase64: 'ZmFrZV9pbWFnZQ==',
      detailLevel: 'cinema_pro',
    });
    expect(visionRes.ok).toBe(true);
    expect(visionRes.suggestedAspect).toBe('16:9');
    expect(visionRes.englishPrompt).toContain('cinematic noir portrait');

    const observedStages: string[] = [];
    const model3dRes = await generateStudio3dModel({
      prompt: 'فانوس نحاسي تقليدي',
      ssCfgScale: 7.5,
      slCfgScale: 3.0,
      pollIntervalMs: 1,
      onStageChange: (stage) => {
        observedStages.push(stage);
      },
    });
    expect(pollCount).toBe(2);
    expect(observedStages).toEqual(['preparing_image', 'generating_3d', 'downloading']);
    expect(model3dRes.glbBlob.size).toBe(256);
    expect(model3dRes.seed).toBe(777);
    expect(model3dRes.previewImageDataUrl).toBe('data:image/png;base64,iVBORw0KGgo=');

    const parsedMesh = parseGlbBinaryMesh(fakeGlbBytes.buffer);
    expect(parsedMesh.vertexCount).toBeGreaterThan(0);
    expect(parsedMesh.triangleCount).toBeGreaterThan(0);

    const ocrRes = await runStudioOcrExtract({
      imageBase64: 'ZmFrZV9pbWFnZQ==',
      mode: 'diacritized_ar',
    });
    expect(ocrRes.ok).toBe(true);
    expect(ocrRes.text).toContain('قِفَا نَبْكِ');

    const assistRes = await runStudioTextAssist({
      action: 'invent_style',
      text: 'مرحبا بكم في الاستوديو',
    });
    expect(assistRes.ok).toBe(true);
    expect(assistRes.stylePrompt).toBe('إلقاء درامي عميق');
    expect(assistRes.suggestedVoice).toBe('gulf_arabic_special');
    expect(assistRes.taggedText).toContain('[pause]');

    fetchSpy.mockRestore();
  });

  it('parses X-Studio-Image-Provider headers and formats role-aware StudioImageError (friendly for regular users, technical breakdown for admin)', async () => {
    const fakePng = new Uint8Array(128);
    fakePng[0] = 0x89;
    fakePng[1] = 0x50;
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(fakePng, {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'X-Studio-Image-Tier': 'flux_1_schnell',
            'X-Studio-Image-Model': 'FLUX.1 Schnell',
            'X-Studio-Image-Provider': 'deAPI',
            'X-Studio-Image-Elapsed-Ms': '2480',
            'X-Image-Seed': '9911',
            'X-Enhanced-Prompt': encodeURIComponent(
              'cinematic noir Casablanca skyline at dusk',
            ),
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: 'all_providers_failed',
            modelId: 'flux_1_schnell',
            detail: 'Cloudflare Workers AI: HTTP 429 | deAPI: HTTP 503',
            attempts: [
              {
                provider: 'Cloudflare Workers AI',
                status: 429,
                reason: 'quota_exceeded',
                elapsedMs: 410,
              },
              {
                provider: 'deAPI',
                status: 503,
                reason: 'upstream_timeout',
                elapsedMs: 1200,
              },
            ],
          }),
          {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

    const res = await generateStudioImage({
      prompt: 'سماء الدار البيضاء',
      tier: 'flux_1_schnell',
      width: 1024,
      height: 1024,
      enhancePrompt: true,
    });
    expect(res.usedTier).toBe('flux_1_schnell');
    expect(res.usedModelName).toBe('FLUX.1 Schnell');
    expect(res.usedProvider).toBe('deAPI');
    expect(res.elapsedMs).toBe(2480);
    expect(res.enhancedPrompt).toBe('cinematic noir Casablanca skyline at dusk');

    let caught: unknown = null;
    try {
      await generateStudioImage({
        prompt: 'test failure detail',
        tier: 'flux_1_schnell',
        width: 1024,
        height: 1024,
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(StudioImageError);
    const studioErr = caught as StudioImageError;
    expect(studioErr.httpStatus).toBe(502);
    expect(studioErr.attempts).toHaveLength(2);

    const regularView = formatStudioImageErrorForRole(studioErr, false);
    expect(regularView.message).toBe(FRIENDLY_TRY_ANOTHER_MODEL_ERROR);
    expect(regularView.message).toContain('جرّب موديلاً آخر');
    expect(regularView.adminDetail).toBeUndefined();
    expect(regularView.attempts).toEqual([]);

    const adminView = formatStudioImageErrorForRole(studioErr, true);
    expect(adminView.message).toBe(FRIENDLY_TRY_ANOTHER_MODEL_ERROR);
    expect(adminView.adminDetail).toContain('HTTP 429');
    expect(adminView.adminDetail).toContain('HTTP 503');
    expect(adminView.attempts).toHaveLength(2);
    expect(adminView.attempts[0].provider).toBe('Cloudflare Workers AI');
    expect(adminView.attempts[1].provider).toBe('deAPI');

    fetchSpy.mockRestore();
  });

  it('tracks concurrent job queue states accurately across running, cutting_bg, done, error, and cancelled jobs', () => {
    const sampleJobs: ImageGenerationJob[] = [
      {
        id: 'j1',
        modelId: 'flux_1_schnell',
        modelName: 'FLUX.1 Schnell',
        prompt: 'A',
        aspectId: '1:1',
        width: 1024,
        height: 1024,
        transparentBg: false,
        status: 'running',
        startedAt: 1000,
        elapsedMs: 1200,
      },
      {
        id: 'j2',
        modelId: 'flux_2_dev',
        modelName: 'FLUX.2 Dev',
        prompt: 'B',
        aspectId: '16:9',
        width: 1280,
        height: 720,
        transparentBg: true,
        status: 'cutting_bg',
        startedAt: 1200,
        elapsedMs: 4100,
      },
      {
        id: 'j3',
        modelId: 'sd35_large',
        modelName: 'Stable Diffusion 3.5 Large',
        prompt: 'C',
        aspectId: '1:1',
        width: 1024,
        height: 1024,
        transparentBg: false,
        status: 'done',
        startedAt: 500,
        finishedAt: 3500,
        elapsedMs: 3000,
      },
      {
        id: 'j4',
        modelId: 'leonardo_lucid',
        modelName: 'Leonardo Lucid Origin',
        prompt: 'D',
        aspectId: '3:4',
        width: 768,
        height: 1024,
        transparentBg: false,
        status: 'error',
        startedAt: 400,
        finishedAt: 1900,
        elapsedMs: 1500,
        userError: FRIENDLY_TRY_ANOTHER_MODEL_ERROR,
      },
      {
        id: 'j5',
        modelId: 'sdxl_horde',
        modelName: 'SDXL Community',
        prompt: 'E',
        aspectId: '1:1',
        width: 1024,
        height: 1024,
        transparentBg: false,
        status: 'cancelled',
        startedAt: 300,
        finishedAt: 900,
        elapsedMs: 600,
      },
    ];

    expect(summarizeJobQueueCounts(sampleJobs)).toEqual({
      activeCount: 2,
      doneCount: 1,
      errorCount: 1,
      cancelledCount: 1,
    });
  });

  it('registers all 7 active multi-provider adapters (excluding Genspark), parallel wave racing, multi-key rotation, X-Studio-Image-Provider CORS, and /studio/images/* routes in Worker', () => {
    const workerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'cloudflare/worker.js'),
      'utf8',
    );
    expect(workerSrc).toContain('GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    expect(workerSrc).toContain('X-Studio-Image-Elapsed-Ms');
    expect(workerSrc).toContain('X-Studio-Image-Model');
    expect(workerSrc).toContain('X-Studio-Image-Provider');
    expect(workerSrc).toContain('X-Enhanced-Prompt');
    expect(workerSrc).toContain('parseSecretKeys');
    expect(workerSrc).toContain('raceProviderWave');
    expect(workerSrc).toContain('STUDIO_UNIFIED_IMAGE_MODELS');
    expect(workerSrc).toContain('LEGACY_TIER_ALIAS_MAP');
    expect(workerSrc).toContain('callWorkersAiImageModel');
    expect(workerSrc).toContain('callNvidiaImageEndpoint');
    expect(workerSrc).toContain('callPollinationsImage');
    expect(workerSrc).toContain('callDeapiImage');
    expect(workerSrc).toContain('callSiliconflowImage');
    expect(workerSrc).toContain('callWavespeedImage');
    expect(workerSrc).toContain('callAiHordeImage');
    expect(workerSrc).toContain('callZhipuImageProvider');
    expect(workerSrc).toContain('discoverGradioSpaceEndpoint');
    expect(workerSrc).toContain('uploadBlobToGradioSpace');
    expect(workerSrc).toContain('submitGradioCall');
    expect(workerSrc).toContain('pollGradioCallOnce');
    expect(workerSrc).toContain('buildGradioNamedObjectFromSchema');
    expect(workerSrc).toContain('@cf/black-forest-labs/flux-2-klein-9b');
    expect(workerSrc).toContain('https://qwen-qwen-image-2512.hf.space');
    expect(workerSrc).toContain('https://black-forest-labs-flux-1-krea-dev.hf.space');
    expect(workerSrc).toContain('https://minimaxai-minimax-h3-image.hf.space');
    expect(workerSrc).toContain('https://ideogram-ai-ideogram-4-6.hf.space');
    expect(workerSrc).toContain('/studio/zerogpu/start');
    expect(workerSrc).toContain('/studio/zerogpu/poll');
    expect(workerSrc).toContain('signAdminZeroGpuJobToken');
    expect(workerSrc).toContain('verifyAdminZeroGpuJobToken');
    expect(workerSrc).toContain('/studio/3d/start');
    expect(workerSrc).toContain('/studio/3d/poll');
    expect(workerSrc).not.toContain('ai.api.nvidia.com/v1/genai/microsoft/trellis');
    expect(workerSrc).toContain('all_providers_failed');
    expect(workerSrc.toLowerCase()).not.toContain('genspark');
    expect(workerSrc).not.toContain('flux.3-image-klein');
    expect(workerSrc).toContain('/studio/images/save');
    expect(workerSrc).toContain('/studio/images/mine');
    expect(workerSrc).toContain('/studio/images/item');
    expect(workerSrc).toContain('/studio/images/uploads');
    expect(workerSrc).toContain('/studio/images/explore');
    expect(workerSrc).toContain('/studio/images/star');
    expect(workerSrc).toContain('/studio/images/admin/all');
    expect(workerSrc).toContain('/studio/images/file');
    expect(workerSrc).toContain('/studio/images/config');
    expect(workerSrc).toContain('studio_images_admin_config_v1');
    expect(workerSrc).toContain('handleStudioImagesConfigGet');
    expect(workerSrc).toContain('handleStudioImagesConfigPut');
    expect(workerSrc).toContain('STUDIO_IMAGE_SAFE_FILE_PATH_RE');
    expect(workerSrc).toContain('enhanceImagePromptFastGroq');

    // December 2026 live Space repairs & free Pollinations / ZeroGPU upgrades
    expect(workerSrc).not.toMatch(/spaceId:\s*"prs-eth\/marigold-lcm"/i);
    expect(workerSrc).not.toMatch(/fallbackSpaceId:\s*"prs-eth\/marigold-lcm"/i);
    expect(workerSrc).not.toMatch(/depth_anything_3:[^\n]*prs-eth\/marigold-lcm/i);
    expect(workerSrc).toContain('"prs-eth/marigold-lcm"'); // listed in DEAD_404_HF_SPACES
    expect(workerSrc).toContain('black-forest-labs/flux-3-image-klein');
    expect(workerSrc).toContain('microsoft/mai-image-2.7');
    expect(workerSrc).toContain(
      'Yarl23/Qwen-2.1-Turbo-Qwen-Face-Swap-MOSS-Image-Edit-Outpaint-Qwen-Detail-Enhancer',
    );
    expect(workerSrc).toContain('kandinskylab/Kandinsky-ImageSR-2.0-Demo');
    expect(workerSrc).toContain('VAST-AI/TripoSG');
  });

  it('runs different models in parallel while strictly serializing same-model jobs with a 30s cooldown and clean cancellation', async () => {
    expect(MAX_GLOBAL_CONCURRENT_JOBS).toBe(4);
    expect(PER_MODEL_COOLDOWN_MS).toBe(30_000);

    vi.useFakeTimers();
    const scheduler = createModelQueueScheduler();

    try {
      vi.setSystemTime(new Date('2026-06-01T12:00:00.000Z'));

      const events: string[] = [];
      let resolveA1!: () => void;
      let resolveB1!: () => void;
      let rejectA2!: (err: Error) => void;
      let resolveA3!: () => void;
      let resolveC1!: () => void;
      const capturedSignals: AbortSignal[] = [];

      // Enqueue two DIFFERENT models -> both must start immediately in parallel
      scheduler.enqueue({
        id: 'job-a1',
        modelId: 'flux_1_schnell',
        onStart: () => events.push('start:a1'),
        run: () =>
          new Promise<void>((resolve) => {
            resolveA1 = resolve;
          }),
      });

      scheduler.enqueue({
        id: 'job-b1',
        modelId: 'flux_2_dev',
        onStart: () => events.push('start:b1'),
        run: (signal) => {
          capturedSignals.push(signal);
          return new Promise<void>((resolve) => {
            resolveB1 = resolve;
          });
        },
      });

      // Enqueue a SECOND job on the SAME model (flux_1_schnell) while job-a1 is running
      scheduler.enqueue({
        id: 'job-a2',
        modelId: 'flux_1_schnell',
        onStart: () => events.push('start:a2'),
        run: () =>
          new Promise<void>((_resolve, reject) => {
            rejectA2 = reject;
          }),
      });

      // Enqueue a THIRD job on flux_1_schnell to verify cooldown applies after error too
      scheduler.enqueue({
        id: 'job-a3',
        modelId: 'flux_1_schnell',
        onStart: () => events.push('start:a3'),
        run: () =>
          new Promise<void>((resolve) => {
            resolveA3 = resolve;
          }),
      });

      const flushMicrotasks = async () => {
        for (let i = 0; i < 8; i += 1) {
          await Promise.resolve();
        }
      };

      expect(events).toEqual(['start:a1', 'start:b1']);
      const snapRunning = scheduler.getSnapshot();
      expect(snapRunning.activeJobs.map((j) => j.id)).toEqual(['job-a1', 'job-b1']);
      expect(snapRunning.waitingJobs.map((j) => `${j.id}:${j.status}`)).toEqual([
        'job-a2:queued',
        'job-a3:queued',
      ]);

      await flushMicrotasks();

      // Finish job-a1 -> flux_1_schnell must enter 30s cooldown; job-a2 must NOT start yet
      resolveA1();
      await flushMicrotasks();

      const snapCooldown = scheduler.getSnapshot();
      expect(snapCooldown.activeJobs.map((j) => j.id)).toEqual(['job-b1']);
      expect(snapCooldown.cooldownRemainingByModel.flux_1_schnell).toBe(30);
      expect(snapCooldown.waitingJobs[0].id).toBe('job-a2');
      expect(snapCooldown.waitingJobs[0].status).toBe('cooldown');
      expect(snapCooldown.waitingJobs[0].cooldownRemainingSec).toBe(30);

      // A job on a DIFFERENT model (sd35_large) during flux_1_schnell's cooldown must start immediately
      scheduler.enqueue({
        id: 'job-c1',
        modelId: 'sd35_large',
        onStart: () => events.push('start:c1'),
        run: () =>
          new Promise<void>((resolve) => {
            resolveC1 = resolve;
          }),
      });
      await flushMicrotasks();
      expect(events).toEqual(['start:a1', 'start:b1', 'start:c1']);

      // Advance 29,999ms -> job-a2 must STILL be in cooldown
      await vi.advanceTimersByTimeAsync(29_999);
      expect(events).toEqual(['start:a1', 'start:b1', 'start:c1']);
      expect(scheduler.getCooldownRemainingSec('flux_1_schnell')).toBe(1);

      // Advance final 1ms (total 30,000ms) -> job-a2 must auto-dispatch
      await vi.advanceTimersByTimeAsync(1);
      await flushMicrotasks();
      expect(events).toEqual(['start:a1', 'start:b1', 'start:c1', 'start:a2']);
      expect(scheduler.getSnapshot().activeJobs.map((j) => j.id)).toContain('job-a2');

      // Fail job-a2 -> flux_1_schnell must STILL observe 30s cooldown before job-a3
      rejectA2(new Error('upstream failed'));
      await flushMicrotasks();
      expect(scheduler.getCooldownRemainingSec('flux_1_schnell')).toBe(30);
      expect(events).not.toContain('start:a3');

      // Enqueue a cancellable waiting job and verify cancelJob removes it cleanly
      let cancelledWaiting = false;
      scheduler.enqueue({
        id: 'job-a4-cancel',
        modelId: 'flux_1_schnell',
        onCancel: () => {
          cancelledWaiting = true;
        },
        run: async () => {},
      });
      expect(scheduler.cancelJob('job-a4-cancel')).toBe(true);
      expect(cancelledWaiting).toBe(true);
      expect(scheduler.getSnapshot().waitingJobs.some((j) => j.id === 'job-a4-cancel')).toBe(
        false,
      );

      // Cancel active job-b1 and verify its AbortSignal aborts
      expect(capturedSignals[0]?.aborted).toBe(false);
      expect(scheduler.cancelJob('job-b1')).toBe(true);
      expect(capturedSignals[0]?.aborted).toBe(true);
      resolveB1();

      // Advance 30,000ms -> job-a3 auto-dispatches
      await vi.advanceTimersByTimeAsync(PER_MODEL_COOLDOWN_MS);
      await flushMicrotasks();
      expect(events).toContain('start:a3');

      resolveA3();
      resolveC1();
      await flushMicrotasks();
    } finally {
      scheduler.dispose();
      vi.useRealTimers();
    }
  });

  it('resolves Admin custom display names, descriptions, ordering, and Trash Bin hidden models without altering canonical model IDs', () => {
    const baseConfig = createDefaultStudioImagesAdminConfig();
    const customConfig = sanitizeStudioImagesAdminConfig({
      ...baseConfig,
      allowPublicMultiModel: true,
      primaryOrder: ['flux_2_klein_9b', 'flux_2_dev', 'invalid_model_id'],
      extendedOrder: ['cogview_3_flash', 'recraft_v4_vector'],
      hiddenModelIds: ['sdxl_horde', 'prefect_pony_horde'],
      overrides: {
        flux_2_klein_9b: {
          customName: 'فلكس السريع المخصص',
          customDescAr: 'وصف عربي مخصص للعرض فقط دون تغيير المعرّف الخلفي.',
        },
        cogview_3_flash: {
          customName: 'كوج فيو السريع',
        },
      },
      updatedAt: 1730000000000,
    });

    expect(customConfig.allowPublicMultiModel).toBe(true);
    expect(customConfig.primaryOrder).toEqual(['flux_2_klein_9b', 'flux_2_dev']);

    const resolved = resolveOrderedVisibleModels(AI_IMAGE_MODELS, customConfig);

    // Custom order applied and unlisted models appended automatically
    expect(resolved.primaryModels[0].id).toBe('flux_2_klein_9b');
    expect(resolved.primaryModels[1].id).toBe('flux_2_dev');
    expect(resolved.extendedModels[0].id).toBe('cogview_3_flash');
    expect(resolved.extendedModels[1].id).toBe('recraft_v4_vector');

    // UI-only overrides applied while canonical id & original spec stay untouched
    expect(resolved.primaryModels[0].displayName).toBe('فلكس السريع المخصص');
    expect(resolved.primaryModels[0].displayDescAr).toBe(
      'وصف عربي مخصص للعرض فقط دون تغيير المعرّف الخلفي.',
    );
    expect(resolved.primaryModels[0].hasCustomOverride).toBe(true);
    expect(resolved.primaryModels[0].name).toBe('FLUX.2 Klein 9B');

    expect(resolved.extendedModels[0].displayName).toBe('كوج فيو السريع');
    expect(resolved.extendedModels[0].displayDescAr).toBe(resolved.extendedModels[0].descAr);

    // Hidden models excluded from visible rails and moved to hiddenModels (Trash Bin)
    expect(resolved.hiddenModels.map((m) => m.id)).toEqual([
      'sdxl_horde',
      'prefect_pony_horde',
    ]);
    expect(resolved.primaryModels.some((m) => m.id === 'sdxl_horde')).toBe(false);
    expect(resolved.extendedModels.some((m) => m.id === 'prefect_pony_horde')).toBe(false);
    expect(
      resolved.primaryModels.length +
        resolved.extendedModels.length +
        resolved.hiddenModels.length,
    ).toBe(AI_IMAGE_MODELS.length);
  });

  it('routes zeroGpuMode through async POST /studio/zerogpu/start -> POST /studio/zerogpu/poll with token rotation and error detail propagation', async () => {
    const fakePngBytes = new Uint8Array(128);
    fakePngBytes[0] = 0x89;
    fakePngBytes[1] = 0x50;
    fakePngBytes[2] = 0x4e;
    fakePngBytes[3] = 0x47;

    const seenPollTokens: string[] = [];
    let pollAttempt = 0;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/studio/zerogpu/start')) {
        return new Response(
          JSON.stringify({
            ok: true,
            status: 'pending',
            jobToken: 'zg_token_initial.sig1',
            modelId: 'ideogram_4_6_dev',
            modelName: 'Ideogram 4.6 Dev',
            spaceHost: 'ideogram-ai-ideogram-4-6.hf.space',
          }),
          {
            status: 202,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }
      if (url.endsWith('/studio/zerogpu/poll')) {
        const parsed = JSON.parse(String(init?.body || '{}')) as { jobToken?: string };
        seenPollTokens.push(parsed.jobToken || '');
        pollAttempt += 1;
        if (pollAttempt === 1) {
          return new Response(
            JSON.stringify({
              ok: true,
              status: 'pending',
              jobToken: 'zg_token_rotated.sig2',
            }),
            {
              status: 202,
              headers: { 'Content-Type': 'application/json' },
            },
          );
        }
        return new Response(fakePngBytes, {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'X-Studio-Image-Tier': 'ideogram_4_6_dev',
            'X-Studio-Image-Model': 'Ideogram 4.6 Dev',
            'X-Studio-Image-Provider': 'HF ZeroGPU (Ideogram 4.6 Dev)',
            'X-Image-Seed': '2512',
          },
        });
      }
      return new Response('unexpected route', { status: 404 });
    });

    try {
      const res = await generateStudioImage({
        prompt: 'editorial poster with bold crisp typography',
        tier: 'ideogram_4_6_dev',
        width: 1024,
        height: 1024,
        zeroGpuMode: true,
        zeroGpuPollIntervalMs: 1,
        zeroGpuMaxPollMs: 5000,
      });

      expect(res.usedTier).toBe('ideogram_4_6_dev');
      expect(res.usedModelName).toBe('Ideogram 4.6 Dev');
      expect(res.usedProvider).toContain('HF ZeroGPU');
      expect(res.seed).toBe(2512);
      expect(res.blob.size).toBe(128);
      expect(seenPollTokens).toEqual(['zg_token_initial.sig1', 'zg_token_rotated.sig2']);

      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: 'admin_zerogpu_failed',
            modelId: 'flux_1_krea_dev',
            detail: 'ZeroGPU daily quota exceeded across all configured HF tokens.',
          }),
          {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

      let caughtErr: unknown = null;
      try {
        await generateStudioImage({
          prompt: 'architectural glass pavilion at sunrise',
          tier: 'flux_1_krea_dev',
          width: 1024,
          height: 1024,
          zeroGpuMode: true,
          zeroGpuPollIntervalMs: 1,
          zeroGpuMaxPollMs: 5000,
        });
      } catch (err) {
        caughtErr = err;
      }

      expect(caughtErr).toBeInstanceOf(StudioImageError);
      const studioErr = caughtErr as StudioImageError;
      expect(studioErr.httpStatus).toBe(502);
      expect(studioErr.adminDetail).toContain('ZeroGPU daily quota exceeded');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('contains zero Unicode emojis across all AI Images UI components', () => {
    const uiFiles = [
      'src/features/aiImages/AiImagesPage.tsx',
      'src/features/aiImages/aiImagesTypes.ts',
      'src/features/aiImages/aiImagesClient.ts',
      'src/features/aiImages/aiImagesVaultClient.ts',
      'src/features/aiImages/components/GenerationProgressCard.tsx',
      'src/features/aiImages/components/ImageJobQueueTray.tsx',
      'src/features/aiImages/components/ModelTrashBinModal.tsx',
      'src/features/aiImages/components/StudioModelRailCard.tsx',
      'src/features/aiImages/components/MyVaultTab.tsx',
      'src/features/aiImages/components/ExploreGalleryTab.tsx',
      'src/features/aiImages/components/AdminModerationTab.tsx',
      'src/features/aiImages/components/UploadedVaultPickerModal.tsx',
    ];
    const emojiRegex = /\p{Extended_Pictographic}/u;

    for (const rel of uiFiles) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      expect(emojiRegex.test(src), `Emoji found in ${rel}`).toBe(false);
    }
  });
});
