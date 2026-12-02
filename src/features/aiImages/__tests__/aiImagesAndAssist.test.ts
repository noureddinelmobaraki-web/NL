import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  AI_IMAGE_ASPECT_PRESETS,
  AI_IMAGE_EDIT_TIERS,
  AI_IMAGE_STYLE_CHIPS,
  AI_IMAGE_TIERS,
} from '../aiImagesTypes';
import {
  analyzeImageToPrompt,
  generateStudio3dModel,
  generateStudioImage,
} from '../aiImagesClient';
import { parseGlbBinaryMesh } from '../components/GlbOrbitViewer';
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

  it('exposes 9 verified real Text-to-Image models, 3 Image-Edit models, 5 aspect presets (16px multiples <= 1,062,400px), and 7 style chips', () => {
    expect(AI_IMAGE_TIERS).toHaveLength(9);
    expect(AI_IMAGE_TIERS.map((t) => t.id)).toEqual([
      'flux_1_schnell_cf',
      'flux_2_klein_cf',
      'flux_2_dev_cf',
      'leonardo_lucid_cf',
      'leonardo_phoenix_cf',
      'flux_1_dev_nv',
      'sd35_large_nv',
      'pollinations_flux',
      'ai_horde_flux',
    ]);

    for (const tier of AI_IMAGE_TIERS) {
      expect(tier.labelAr.length).toBeGreaterThan(3);
      expect(tier.providerBadge.length).toBeGreaterThan(2);
      expect(tier.badgeAr.length).toBeGreaterThan(1);
      expect(tier.descAr.length).toBeGreaterThan(5);
    }

    expect(AI_IMAGE_EDIT_TIERS).toHaveLength(3);
    expect(AI_IMAGE_EDIT_TIERS.map((t) => t.id)).toEqual([
      'edit_multi_ultra',
      'edit_smart_balanced',
      'edit_fast',
    ]);

    for (const editTier of AI_IMAGE_EDIT_TIERS) {
      expect(editTier.labelAr.length).toBeGreaterThan(3);
      expect(editTier.providerBadge.length).toBeGreaterThan(2);
      expect(editTier.badgeAr.length).toBeGreaterThan(1);
    }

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

  it('calls POST /studio/image, /studio/vision, /studio/3d, /studio/ocr, and /studio/text-assist statelessly', async () => {
    const fakePngBytes = new Uint8Array(256);
    fakePngBytes[0] = 0x89;
    fakePngBytes[1] = 0x50;
    fakePngBytes[2] = 0x4e;
    fakePngBytes[3] = 0x47;

    const fakeGlbBytes = new Uint8Array(256);
    // glTF magic 0x46546C67 ('glTF')
    fakeGlbBytes[0] = 0x67;
    fakeGlbBytes[1] = 0x6c;
    fakeGlbBytes[2] = 0x54;
    fakeGlbBytes[3] = 0x46;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/studio/image')) {
        return new Response(fakePngBytes, {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'no-store',
            'X-Studio-Image-Tier': 'flux_1_schnell_cf',
            'X-Studio-Image-Model': 'FLUX.1 Schnell (Cloudflare Workers AI)',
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
      if (url.endsWith('/studio/3d')) {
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
      tier: 'flux_1_schnell_cf',
      width: 1024,
      height: 1024,
      steps: 4,
      guidance: 3.5,
      enhancePrompt: true,
    });
    expect(imgRes.usedTier).toBe('flux_1_schnell_cf');
    expect(imgRes.usedModelName).toBe('FLUX.1 Schnell (Cloudflare Workers AI)');
    expect(imgRes.seed).toBe(424242);
    expect(imgRes.blob.size).toBe(256);

    const visionRes = await analyzeImageToPrompt({
      imageBase64: 'ZmFrZV9pbWFnZQ==',
      detailLevel: 'cinema_pro',
    });
    expect(visionRes.ok).toBe(true);
    expect(visionRes.suggestedAspect).toBe('16:9');
    expect(visionRes.englishPrompt).toContain('cinematic noir portrait');

    const model3dRes = await generateStudio3dModel({
      prompt: 'فانوس نحاسي تقليدي',
      ssCfgScale: 7.5,
      slCfgScale: 3.0,
    });
    expect(model3dRes.glbBlob.size).toBe(256);
    expect(model3dRes.seed).toBe(777);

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

  it('uses fast step defaults, parses X-Studio-Image-Model/elapsed headers, and surfaces backend failure details', async () => {
    const schnell = AI_IMAGE_TIERS.find((t) => t.id === 'flux_1_schnell_cf');
    const fluxDev = AI_IMAGE_TIERS.find((t) => t.id === 'flux_2_dev_cf');
    expect(schnell?.defaultSteps).toBe(4);
    expect(fluxDev?.defaultSteps).toBe(20);
    for (const tier of [...AI_IMAGE_TIERS, ...AI_IMAGE_EDIT_TIERS]) {
      expect(tier.etaLabelAr.length).toBeGreaterThan(2);
    }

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
            'X-Studio-Image-Tier': 'pollinations_flux',
            'X-Studio-Image-Model': 'Pollinations FLUX (Free Open Engine)',
            'X-Studio-Image-Elapsed-Ms': '5420',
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
            error: 'تعذر توليد الصورة من جميع المحركات المتاحة حالياً',
            detail: 'pollinations_flux: HTTP 503',
            attempts: [{ model: 'Pollinations FLUX', status: 503 }],
          }),
          {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

    const res = await generateStudioImage({
      prompt: 'سماء الدار البيضاء',
      tier: 'flux_1_schnell_cf',
      width: 1024,
      height: 1024,
      enhancePrompt: true,
    });
    expect(res.usedTier).toBe('pollinations_flux');
    expect(res.usedModelName).toBe('Pollinations FLUX (Free Open Engine)');
    expect(res.elapsedMs).toBe(5420);
    expect(res.enhancedPrompt).toBe('cinematic noir Casablanca skyline at dusk');

    await expect(
      generateStudioImage({
        prompt: 'test failure detail',
        tier: 'pollinations_flux',
        width: 1024,
        height: 1024,
      }),
    ).rejects.toThrow(/HTTP 503/);

    fetchSpy.mockRestore();
  });

  it('registers all 9 /studio/images/* Worker routes, Pollinations & AI Horde fallbacks, X-Studio-Image-Model CORS, and safe file-path regex', () => {
    const workerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'cloudflare/worker.js'),
      'utf8',
    );
    expect(workerSrc).toContain('GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    expect(workerSrc).toContain('X-Studio-Image-Elapsed-Ms');
    expect(workerSrc).toContain('X-Studio-Image-Model');
    expect(workerSrc).toContain('X-Enhanced-Prompt');
    expect(workerSrc).toContain('callPollinationsImage');
    expect(workerSrc).toContain('callAiHordeImage');
    expect(workerSrc).toContain('pollinations_flux');
    expect(workerSrc).toContain('ai_horde_flux');
    expect(workerSrc).not.toContain('flux.3-image-klein');
    expect(workerSrc).toContain('/studio/images/save');
    expect(workerSrc).toContain('/studio/images/mine');
    expect(workerSrc).toContain('/studio/images/item');
    expect(workerSrc).toContain('/studio/images/uploads');
    expect(workerSrc).toContain('/studio/images/explore');
    expect(workerSrc).toContain('/studio/images/star');
    expect(workerSrc).toContain('/studio/images/admin/all');
    expect(workerSrc).toContain('/studio/images/file');
    expect(workerSrc).toContain('STUDIO_IMAGE_SAFE_FILE_PATH_RE');
    expect(workerSrc).toContain('enhanceImagePromptFastGroq');
  });

  it('contains zero Unicode emojis across all AI Images UI components', () => {
    const uiFiles = [
      'src/features/aiImages/AiImagesPage.tsx',
      'src/features/aiImages/aiImagesVaultClient.ts',
      'src/features/aiImages/components/GenerationProgressCard.tsx',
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
