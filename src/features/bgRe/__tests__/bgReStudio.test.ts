import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import { ROOTS } from '../../../components/launcher/graph.config';
import { LAUNCHER } from '../../../components/launcher/launcher.config';
import { buildNotchDestinations, PAGE_META } from '../../../components/notch/notch.constants';
import {
  BG_RE_TRANSLATIONS,
  loadBgReLang,
  loadBgReTheme,
  saveBgReLang,
  saveBgReTheme,
} from '../bgReI18n';
import {
  GRADIO_CLIENT_CDN_URL,
  IMGLY_CDN_URL,
  TRANSFORMERS_CDN_URL,
  TRANSFORMERS_WASM_PATHS,
  removeImageBackground,
  resetAiBgEngineCache,
  setCustomEsmLoaderForTests,
} from '../aiBgEngine';
import {
  applyBrushStrokeToMask,
  applyColorAdjustmentsToPixels,
  computeContainPlacement,
  computeCoverPlacement,
  formatBytesReadable,
  getTargetCanvasDimensions,
} from '../canvasCompositor';
import { buildZipUint8Array } from '../../sub/zipBuilder';

describe('BG RE — Routing, Triple-Engine AI Failover, Multi-Layer Compositor & Strict CSP', () => {
  afterEach(() => {
    setCustomEsmLoaderForTests(null);
    resetAiBgEngineCache();
    localStorage.clear();
  });

  it('routes /NL/bg-re and legacy query params cleanly and registers in Launcher & Dynamic Island', () => {
    const bgReUrl = buildNlUrl({ page: 'bgRe' });
    expect(bgReUrl).toMatch(/\/bg-re$/);

    expect(parseNlLocation({ pathname: bgReUrl, search: '', hash: '' }).page).toBe('bgRe');
    expect(parseNlLocation({ pathname: '/', search: '?view=bg-re', hash: '' }).page).toBe('bgRe');
    expect(parseNlLocation({ pathname: '/', search: '?view=bgre', hash: '' }).page).toBe('bgRe');
    expect(parseNlLocation({ pathname: '/', search: '?view=bg-remover', hash: '' }).page).toBe(
      'bgRe',
    );
    expect(parseNlLocation({ pathname: '/', search: '?bg-re=1', hash: '' }).page).toBe('bgRe');

    // Launcher Tools branch
    const entGraph = ROOTS.find((r) => r.id === 'ent');
    const toolsGraph = entGraph?.children?.find((b) => b.id === 'tools');
    const bgReNode = toolsGraph?.children?.find((c) => c.id === 'bg-re');
    expect(bgReNode).toBeDefined();
    expect(bgReNode?.label).toBe('BG RE');
    expect(bgReNode?.icon).toBe('lucide:scissors');

    const entConfig = LAUNCHER.find((c) => c.id === 'ent');
    const toolsConfig =
      entConfig && entConfig.kind === 'two-level'
        ? entConfig.branches.find((b) => b.id === 'tools')
        : undefined;
    const bgReLeaf = toolsConfig?.items.find((i) => i.id === 'bg-re');
    expect(bgReLeaf).toEqual({
      id: 'bg-re',
      label: 'BG RE',
      icon: 'scissors',
      action: { kind: 'open', handler: 'openBgRe' },
    });

    // Dynamic Island (Notch)
    expect(PAGE_META.bgRe.accent).toBe('#e5e7eb');
    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'bgRe',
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
      isBgReOpen: true,
      openBgRe: noop,
      closeBgRe: noop,
    });
    const bgReDest = dests.find((d) => d.id === 'bg-re');
    expect(bgReDest).toBeDefined();
    expect(bgReDest?.label).toBe('BG RE');
    expect(bgReDest?.href).toMatch(/\/bg-re$/);
    expect(bgReDest?.isActive).toBe(true);
  });

  it('persists 4-language localization (ar, en, fr, pt-BR) and studio theme (noir, alabaster) with zero model/provider brand names', () => {
    expect(loadBgReLang()).toBe('ar');
    saveBgReLang('pt-BR');
    expect(loadBgReLang()).toBe('pt-BR');
    saveBgReLang('fr');
    expect(loadBgReLang()).toBe('fr');

    expect(loadBgReTheme()).toBe('noir');
    saveBgReTheme('alabaster');
    expect(loadBgReTheme()).toBe('alabaster');

    // Verify capability-based Arabic labels match specification
    expect(BG_RE_TRANSLATIONS.ar.engines.smart_local.name).toBe('المحرك الذكي المحلي');
    expect(BG_RE_TRANSLATIONS.ar.engines.studio_local.name).toBe('دقة الاستوديو المحلية');
    expect(BG_RE_TRANSLATIONS.ar.engines.cloud_ultra.name).toBe('السحابة الفائقة');
    expect(BG_RE_TRANSLATIONS.ar.bulk.downloadZipBtn).toBe('تحميل الكل مضغوطاً (ZIP)');

    // Ensure no provider/model brand names appear in any UI translation string
    const serialized = JSON.stringify(BG_RE_TRANSLATIONS);
    expect(serialized).not.toMatch(/RMBG-1\.4|IMG\.LY|Hugging\s*Face|not-lain|Transformers\.js/i);
  });

  it('contains zero new Function calls in bgRe source files and includes required CDN origins in index.html CSP', () => {
    const dir = path.resolve('src/features/bgRe');
    const files = [
      path.join(dir, 'aiBgEngine.ts'),
      path.join(dir, 'bgReI18n.ts'),
      path.join(dir, 'bgReTypes.ts'),
      path.join(dir, 'canvasCompositor.ts'),
      path.join(dir, 'BgRePage.tsx'),
      path.join(dir, 'components/BeforeAfterStage.tsx'),
      path.join(dir, 'components/BulkBatchStudio.tsx'),
    ];
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      expect(src).not.toContain('new Function');
    }

    const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
    expect(indexHtml).toContain("'wasm-unsafe-eval'");
    expect(indexHtml).toContain('https://staticimgly.com');
    expect(indexHtml).toContain('https://cdn.jsdelivr.net');
    expect(indexHtml).toContain('https://esm.sh');
    expect(indexHtml).toContain('https://huggingface.co');
  });

  it('runs Engine 1 (smart_local) with MB progress callbacks and automatic failover from Engine 2 & Engine 3', async () => {
    const progressEvents: Array<{ phase: string; loadedMB?: number; totalMB?: number }> = [];

    const mockTransformersModule = {
      env: { backends: { onnx: { wasm: {} } } },
      AutoModel: {
        from_pretrained: async (_modelId: string, opts: any) => {
          opts?.progress_callback?.({
            status: 'progress',
            loaded: 22 * 1024 * 1024,
            total: 44 * 1024 * 1024,
            progress: 50,
          });
          return async () => ({
            output: [
              {
                mul: () => ({
                  to: () => 'mock_tensor',
                }),
              },
            ],
          });
        },
      },
      AutoProcessor: {
        from_pretrained: async () => async () => ({ pixel_values: 'mock_pixels' }),
      },
      RawImage: {
        fromBlob: async () => ({ width: 4, height: 4 }),
        fromTensor: () => ({
          resize: async (w: number, h: number) => ({
            data: new Uint8Array(w * h).fill(200),
            channels: 1,
          }),
        }),
      },
    };

    // Mock decodeImageToRgba by overriding document.createElement('canvas') / Image in JSDOM or testing fallback flow
    const origDocument = globalThis.document;
    // Temporarily run in headless buffer mode so decodeImageToRgba returns deterministic 64x64 ImageData
    Object.defineProperty(globalThis, 'document', {
      value: undefined,
      configurable: true,
    });

    try {
      setCustomEsmLoaderForTests(async (url: string) => {
        if (url === TRANSFORMERS_CDN_URL) return mockTransformersModule;
        if (url === IMGLY_CDN_URL) throw new Error('SIMULATED_IMGLY_ERROR');
        if (url === GRADIO_CLIENT_CDN_URL) throw new Error('SIMULATED_CLOUD_TIMEOUT');
        throw new Error(`Unexpected URL: ${url}`);
      });

      const dummyBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' });

      // 1. Direct smart_local run
      const res1 = await removeImageBackground(dummyBlob, 'smart_local', (p) => {
        progressEvents.push({
          phase: p.phase,
          loadedMB: p.loadedMB,
          totalMB: p.totalMB,
        });
      });
      expect(res1.usedEngine).toBe('smart_local');
      expect(res1.didFallback).toBe(false);
      expect(progressEvents.some((e) => e.loadedMB === 22 && e.totalMB === 44)).toBe(true);

      // 2. Engine 2 (studio_local) error -> automatic transparent fallback to smart_local
      const res2 = await removeImageBackground(dummyBlob, 'studio_local');
      expect(res2.usedEngine).toBe('smart_local');
      expect(res2.didFallback).toBe(true);
      expect(res2.fallbackFrom).toBe('studio_local');

      // 3. Engine 3 (cloud_ultra) error/timeout -> automatic transparent fallback to smart_local
      const res3 = await removeImageBackground(dummyBlob, 'cloud_ultra', undefined, {
        cloudTimeoutMs: 50,
      });
      expect(res3.usedEngine).toBe('smart_local');
      expect(res3.didFallback).toBe(true);
      expect(res3.fallbackFrom).toBe('cloud_ultra');
    } finally {
      Object.defineProperty(globalThis, 'document', {
        value: origDocument,
        configurable: true,
      });
    }
  });

  it('computes 1-click aspect presets, Magic Brush mask erase/restore strokes, color grading, and Bulk ZIP packages', () => {
    expect(getTargetCanvasDimensions(800, 600, 'original')).toEqual({
      width: 800,
      height: 600,
    });
    expect(getTargetCanvasDimensions(800, 600, '1:1')).toEqual({
      width: 1080,
      height: 1080,
    });
    expect(getTargetCanvasDimensions(800, 600, '16:9')).toEqual({
      width: 1920,
      height: 1080,
    });
    expect(getTargetCanvasDimensions(800, 600, '9:16')).toEqual({
      width: 1080,
      height: 1920,
    });
    expect(getTargetCanvasDimensions(800, 600, 'id_photo')).toEqual({
      width: 1050,
      height: 1350,
    });

    const contain = computeContainPlacement(1000, 500, 1000, 1000);
    expect(contain).toEqual({ x: 0, y: 250, width: 1000, height: 500 });

    const cover = computeCoverPlacement(1000, 500, 1000, 1000);
    expect(cover).toEqual({ x: -500, y: 0, width: 2000, height: 1000 });

    // Magic Brush Erase & Restore on a 10x10 opaque mask
    const buf = new Uint8ClampedArray(10 * 10 * 4).fill(255);
    const initialMask = {
      data: buf,
      width: 10,
      height: 10,
      colorSpace: 'srgb',
    } as ImageData;

    const erased = applyBrushStrokeToMask(initialMask, 5, 5, 5, 5, 3, 'erase');
    const centerIdx = (5 * 10 + 5) * 4 + 3;
    expect(erased.data[centerIdx]).toBe(0);

    const restored = applyBrushStrokeToMask(erased, 5, 5, 5, 5, 3, 'restore');
    expect(restored.data[centerIdx]).toBe(255);

    // Color adjustments
    const pixel = new Uint8ClampedArray([100, 100, 100, 255]);
    applyColorAdjustmentsToPixels(pixel, {
      brightness: 25,
      contrast: 10,
      saturation: 0,
      warmth: 20,
    });
    expect(pixel[0]).toBeGreaterThan(100);
    expect(pixel[0]).toBeGreaterThan(pixel[2]); // Warmth boosts R over B

    expect(formatBytesReadable(1536)).toBe('1.5 KB');
    expect(formatBytesReadable(2 * 1024 * 1024)).toBe('2.00 MB');

    // Pure TS ZIP builder verification for Bulk mode
    const zipBytes = buildZipUint8Array([
      { filename: 'صورة-1-bg-re.png', content: new Uint8Array([137, 80, 78, 71]) },
      { filename: 'photo-2-bg-re.png', content: new Uint8Array([137, 80, 78, 71]) },
    ]);
    expect(zipBytes[0]).toBe(0x50); // 'P'
    expect(zipBytes[1]).toBe(0x4b); // 'K'
    expect(zipBytes.byteLength).toBeGreaterThan(100);
  });

  it('pins BgRe CDN libraries to @huggingface/transformers@3.8.1 and @imgly/background-removal@1.7.0 and verifies Whisper, OCR & Convert-AI worker priorities', () => {
    expect(TRANSFORMERS_CDN_URL).toBe(
      'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1',
    );
    expect(TRANSFORMERS_WASM_PATHS).toBe(
      'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/',
    );
    expect(IMGLY_CDN_URL).toBe('https://esm.sh/@imgly/background-removal@1.7.0');

    const bgWorkerSrc = fs.readFileSync(
      path.resolve('src/features/bgRe/bgInference.worker.ts'),
      'utf8',
    );
    expect(bgWorkerSrc).toContain(
      'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1',
    );
    expect(bgWorkerSrc).toContain(
      'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/',
    );

    const workerSrc = fs.readFileSync(path.resolve('cloudflare/worker.js'), 'utf8');

    // /studio/whisper prioritizes @cf/openai/whisper-large-v3-turbo before @cf/deepgram/nova-3
    const whisperStart = workerSrc.indexOf('async function handleStudioWhisperTranscribe(');
    const whisperEnd = workerSrc.indexOf('error: "whisper_unavailable"', whisperStart);
    const whisperBlock = workerSrc.slice(whisperStart, whisperEnd);
    const whisperTurboIdx = whisperBlock.indexOf('env.AI.run("@cf/openai/whisper-large-v3-turbo"');
    const deepgramNovaIdx = whisperBlock.indexOf('env.AI.run("@cf/deepgram/nova-3"');
    expect(whisperTurboIdx).toBeGreaterThan(-1);
    expect(deepgramNovaIdx).toBeGreaterThan(whisperTurboIdx);
    expect(whisperBlock).toContain('env?.DEEPGRAM_API_KEY');
    expect(whisperBlock).toContain('https://api.deepgram.com/v1/listen');

    // /studio/ocr tries nvidia/nemotron-3.5-super-vl-120b-a12b first with Gemini & OpenRouter/Kilo failover
    const ocrStart = workerSrc.indexOf('async function handleStudioOcrExtract(');
    const ocrEnd = workerSrc.indexOf('error: "ocr_extraction_failed"', ocrStart);
    const ocrBlock = workerSrc.slice(ocrStart, ocrEnd);
    const nemotronVlIdx = ocrBlock.indexOf('"nvidia/nemotron-3.5-super-vl-120b-a12b"');
    const glmFlashIdx = ocrBlock.indexOf('"z-ai/glm-5.3-flash"');
    expect(nemotronVlIdx).toBeGreaterThan(-1);
    expect(glmFlashIdx).toBeGreaterThan(nemotronVlIdx);
    expect(ocrBlock).toContain('gemini-4-hydrogen');
    expect(ocrBlock).toContain('nvidia/nemotron-3.5-super-vl:free');

    // /studio/convert-ai puts live fast free models first while preserving required strings
    const convertStart = workerSrc.indexOf('const CONVERT_AI_NVIDIA_MODELS = [');
    const convertEnd = workerSrc.indexOf('error: "convert_ai_unavailable"', convertStart);
    const convertBlock = workerSrc.slice(convertStart, convertEnd);
    const nemotronUltraIdx = convertBlock.indexOf('"nvidia/nemotron-3-ultra-550b-a55b"');
    const mistral4Idx = convertBlock.indexOf('"mistralai/mistral-large-4-1t-a52b"');
    expect(nemotronUltraIdx).toBeGreaterThan(-1);
    expect(mistral4Idx).toBeGreaterThan(nemotronUltraIdx);
    expect(convertBlock).toContain('"@cf/qwen/qwen3.8-27b"');
  });
});
