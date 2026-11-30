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

const FORBIDDEN_BRAND_REGEX =
  /\b(NVIDIA|NIM|FLUX|Black\s*Forest\s*Labs|TRELLIS|Microsoft|Mistral|Kimi|Nemotron|MiniMax|Cloudflare|Workers\s*AI|Leonardo|Lucid|Phoenix|Groq|Qwen|GPT-OSS|Orpheus|Gemini|Google)\b/i;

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

  it('exposes 7 Text-to-Image tiers, 3 Image-Edit tiers, 5 aspect presets (16px multiples <= 1,062,400px), and 7 style chips with zero brand names', () => {
    expect(AI_IMAGE_TIERS).toHaveLength(7);
    expect(AI_IMAGE_TIERS.map((t) => t.id)).toEqual([
      'nextgen_ultra',
      'cinematic_pro',
      'photoreal_alt',
      'design_covers',
      'creative_art',
      'fast_nextgen',
      'instant',
    ]);

    for (const tier of AI_IMAGE_TIERS) {
      expect(tier.labelAr).not.toMatch(FORBIDDEN_BRAND_REGEX);
      expect(tier.badgeAr).not.toMatch(FORBIDDEN_BRAND_REGEX);
      expect(tier.descAr).not.toMatch(FORBIDDEN_BRAND_REGEX);
    }

    expect(AI_IMAGE_EDIT_TIERS).toHaveLength(3);
    expect(AI_IMAGE_EDIT_TIERS.map((t) => t.id)).toEqual([
      'edit_multi_ultra',
      'edit_smart_balanced',
      'edit_fast',
    ]);

    for (const editTier of AI_IMAGE_EDIT_TIERS) {
      expect(editTier.labelAr).not.toMatch(FORBIDDEN_BRAND_REGEX);
      expect(editTier.badgeAr).not.toMatch(FORBIDDEN_BRAND_REGEX);
      expect(editTier.descAr).not.toMatch(FORBIDDEN_BRAND_REGEX);
    }

    expect(AI_IMAGE_ASPECT_PRESETS).toHaveLength(5);
    for (const preset of AI_IMAGE_ASPECT_PRESETS) {
      expect(preset.width % 16).toBe(0);
      expect(preset.height % 16).toBe(0);
      expect(preset.width * preset.height).toBeLessThanOrEqual(1062400);
    }

    expect(AI_IMAGE_STYLE_CHIPS).toHaveLength(7);
    for (const chip of AI_IMAGE_STYLE_CHIPS) {
      expect(chip.labelAr).not.toMatch(FORBIDDEN_BRAND_REGEX);
      expect(chip.promptSuffix).not.toMatch(FORBIDDEN_BRAND_REGEX);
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
            'X-Studio-Image-Tier': 'nextgen_ultra',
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
      tier: 'nextgen_ultra',
      width: 1024,
      height: 1024,
      steps: 32,
      guidance: 3.5,
      enhancePrompt: true,
    });
    expect(imgRes.usedTier).toBe('nextgen_ultra');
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

  it('uses fast 20-step defaults with realistic ETA labels and parses elapsed/enhanced headers', async () => {
    const nextgen = AI_IMAGE_TIERS.find((t) => t.id === 'nextgen_ultra');
    const cinematic = AI_IMAGE_TIERS.find((t) => t.id === 'cinematic_pro');
    expect(nextgen?.defaultSteps).toBe(20);
    expect(cinematic?.defaultSteps).toBe(20);
    for (const tier of [...AI_IMAGE_TIERS, ...AI_IMAGE_EDIT_TIERS]) {
      expect(tier.etaLabelAr.length).toBeGreaterThan(2);
      expect(tier.etaLabelAr).not.toMatch(FORBIDDEN_BRAND_REGEX);
    }

    const fakePng = new Uint8Array(128);
    fakePng[0] = 0x89;
    fakePng[1] = 0x50;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(fakePng, {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'X-Studio-Image-Tier': 'nextgen_ultra',
          'X-Studio-Image-Elapsed-Ms': '5420',
          'X-Image-Seed': '9911',
          'X-Enhanced-Prompt': encodeURIComponent('cinematic noir Casablanca skyline at dusk'),
        },
      }),
    );

    const res = await generateStudioImage({
      prompt: 'سماء الدار البيضاء',
      tier: 'nextgen_ultra',
      width: 1024,
      height: 1024,
      enhancePrompt: true,
    });
    expect(res.elapsedMs).toBe(5420);
    expect(res.enhancedPrompt).toBe('cinematic noir Casablanca skyline at dusk');
    fetchSpy.mockRestore();
  });

  it('registers all 9 /studio/images/* Worker routes with PATCH CORS, strict Admin auth, and safe file-path regex', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc).toContain('GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    expect(workerSrc).toContain('X-Studio-Image-Elapsed-Ms');
    expect(workerSrc).toContain('X-Enhanced-Prompt');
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

  it('contains zero provider/model brand names and zero Unicode emojis across all AI Images UI components', () => {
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
    const brandWithHfRegex =
      /\b(NVIDIA|NIM|FLUX|Black\s*Forest\s*Labs|TRELLIS|Microsoft|Mistral|Kimi|Nemotron|MiniMax|Cloudflare|Workers\s*AI|Leonardo|Lucid|Phoenix|Groq|Qwen|GPT-OSS|Orpheus|Gemini|Google|Hugging\s*Face)\b/i;

    for (const rel of uiFiles) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      expect(emojiRegex.test(src), `Emoji found in ${rel}`).toBe(false);
      const withoutComments = src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(withoutComments, `Forbidden brand name found in ${rel}`).not.toMatch(brandWithHfRegex);
    }
  });
});
