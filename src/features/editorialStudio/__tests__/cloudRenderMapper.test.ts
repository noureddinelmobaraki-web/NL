import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createDefaultStudioConfig } from '../hooks/useStudioConfig';
import type { StyleId, TimedLine } from '../types/editorial.types';
import {
  applyColorRulesToLines,
  buildPythonEditorialPayload,
} from '../utils/cloudRenderMapper';
import {
  buildCloudPreviewUrl,
  generateCloudJobId,
  getCloudStageArabicLabel,
  sanitizeCloudStageText,
} from '../utils/cloudRenderClient';

const ALL_18_STYLES: StyleId[] = [
  'webgl',
  'svg',
  'organic',
  'crystal',
  'ethereal',
  'old',
  'whip',
  'crayon',
  'kinescope',
  'chrome80',
  'holo3d',
  'botanical',
  'noir_rays',
  'void_shatter',
  'nebula_pts',
  'cli_lowpoly',
  'chalk_tunnel',
  'alien_crt',
];

function sampleLines(): TimedLine[] {
  return [
    {
      line_id: 0,
      idx: 0,
      mode: 'roll',
      text: 'سلام يا نور القمر',
      start: 0.5,
      end: 3.5,
      isRtl: true,
      words: [
        { word: 'سلام', text: 'سلام', start: 0.5, end: 1.1 },
        { word: 'يا', text: 'يا', start: 1.2, end: 1.5 },
        { word: 'نور', text: 'نور', start: 1.6, end: 2.3, char_colors: ['#FFD700', '#FFD700', '#FFD700'] },
        { word: 'القمر', text: 'القمر', start: 2.4, end: 3.4 },
      ],
    },
    {
      line_id: 1,
      idx: 1,
      mode: 'interrupt',
      text: 'Night lights shine',
      start: 4.0,
      end: 7.0,
      isRtl: false,
      words: [
        { word: 'Night', text: 'Night', start: 4.0, end: 4.9 },
        { word: 'lights', text: 'lights', start: 5.0, end: 5.9 },
        { word: 'shine', text: 'shine', start: 6.0, end: 6.9 },
      ],
    },
  ];
}

describe('Editorial Studio Cloud Render Mapper & Contract', () => {
  it('supports all 18 liquid/editorial styles cleanly', () => {
    expect(ALL_18_STYLES).toHaveLength(18);
    const lines = sampleLines();
    for (const styleId of ALL_18_STYLES) {
      const cfg = createDefaultStudioConfig();
      cfg.styleId = styleId;
      const payload = buildPythonEditorialPayload(
        cfg,
        lines,
        { audioUrl: 'https://huggingface.co/datasets/Nordinegb/nl-studio-assets/resolve/main/test/audio.mp3' },
        { jobId: `ed_test_${styleId}`, trialMode: false },
      );
      expect(payload.liquid_mode).toBe(styleId);
      expect(payload.editorial_config.mode).toBe(styleId);
    }
  });

  it('converts units and maps every Python editorial_config parameter literally', () => {
    const cfg = createDefaultStudioConfig();
    cfg.cover.sourceUrl = 'blob:http://localhost:3000/ephemeral-cover';
    cfg.cover.sourceType = 'image';
    cfg.cover.shiftDurationMs = 1250;
    cfg.cover.coverAnchorX = 76;
    cfg.cover.frameId = 'custom_png';
    cfg.typography.fontSizePx = 40;
    cfg.typography.fontSizeScale = 1.25;
    cfg.exportConfig.preset = '4k';
    cfg.exportConfig.fps = 60;
    cfg.optical35mm.enabled = true;
    cfg.optical35mm.halationStrength = 0.22;
    cfg.optical35mm.grainIntensity = 0.06;
    cfg.optical35mm.vignetteStrength = 0.19;

    const payload = buildPythonEditorialPayload(
      cfg,
      sampleLines(),
      {
        audioUrl: 'https://huggingface.co/datasets/Nordinegb/nl-studio-assets/resolve/main/a.mp3',
        coverUrl: 'https://huggingface.co/datasets/Nordinegb/nl-studio-assets/resolve/main/c.jpg',
        customBgUrl: 'https://huggingface.co/datasets/Nordinegb/nl-studio-assets/resolve/main/bg.jpg',
        customFrameUrl: 'https://huggingface.co/datasets/Nordinegb/nl-studio-assets/resolve/main/fr.png',
      },
      { jobId: 'ed_1234_abcd', trialMode: true, trialDurationSec: 30 },
    );

    expect(payload.job_id).toBe('ed_1234_abcd');
    expect(payload.quality).toBe('4k');
    expect(payload.fps).toBe(60);
    expect(payload.preview).toBe(true);
    expect(payload.preview_sec).toBe(30);
    expect(payload.audio).toContain('/a.mp3');

    const ec = payload.editorial_config;
    expect(ec.shiftDuration).toBeCloseTo(1.25, 5);
    expect(ec.coverFinalX).toBeCloseTo(0.76, 5);
    expect(ec.fontSize).toBe(50);
    expect(ec.coverPath).toContain('/c.jpg');
    expect(ec.bgCustomImage).toContain('/bg.jpg');
    expect(ec.coverFrameImage).toContain('/fr.png');
    expect(ec.bloomIntensity).toBeCloseTo(0.22, 5);
    expect(ec.grainOpacity).toBeCloseTo(0.06, 5);
    expect(ec.vignetteStrength).toBeCloseTo(0.19, 5);
    expect(payload.studio_config.cover.sourceUrl).toContain('/c.jpg');
  });

  it('strips blob URLs when no uploaded URL exists, gates 35mm when disabled, and omits coverFrameImage when absent', () => {
    const cfg = createDefaultStudioConfig();
    cfg.cover.sourceUrl = 'blob:http://localhost:3000/dead-blob';
    cfg.cover.customBgImageUrl = 'blob:http://localhost:3000/dead-bg';
    cfg.cover.coverAnchorX = 0.72;
    cfg.optical35mm.enabled = false;
    cfg.optical35mm.halationStrength = 0.35;
    cfg.optical35mm.grainIntensity = 0.1;
    cfg.optical35mm.vignetteStrength = 0.3;

    const payload = buildPythonEditorialPayload(cfg, sampleLines(), {}, {
      jobId: 'ed_no_blob',
      trialMode: false,
    });

    const ec = payload.editorial_config;
    expect(ec.coverPath).toBe('');
    expect(ec.bgCustomImage).toBe('');
    expect(ec.coverFinalX).toBeCloseTo(0.72, 5);
    expect(ec.bloomIntensity).toBe(0);
    expect(ec.grainOpacity).toBe(0);
    expect(ec.vignetteStrength).toBe(0);
    expect('coverFrameImage' in ec).toBe(false);
    expect(payload.studio_config.cover.sourceUrl).toBeNull();
  });

  it('bakes existing char_colors and ColorRules into editorial_cues, cues, and editorial_config.lines', () => {
    const original = sampleLines();
    const baked = applyColorRulesToLines(original, [
      { id: 'r1', scope: 'word', lineId: 0, wordIndex: 0, color: '#38bdf8' },
      { id: 'r2', scope: 'phrase', lineId: 1, phrase: 'lights', color: '#ef4444' },
      { id: 'r3', scope: 'char', lineId: 1, wordIndex: 2, charStart: 0, charEnd: 2, color: '#10b981' },
    ]);

    // Input must remain unmodified
    expect(original[0].words[0].char_colors).toBeUndefined();

    // Word rule baked
    expect(baked[0].words[0].char_colors).toEqual(['#38BDF8', '#38BDF8', '#38BDF8', '#38BDF8']);
    // Existing word char_colors preserved and derived onto line.char_colors
    expect(baked[0].words[2].char_colors).toEqual(['#FFD700', '#FFD700', '#FFD700']);
    expect(baked[0].char_colors?.some((c) => c === '#FFD700')).toBe(true);
    // Phrase & char rules baked
    expect(baked[1].words[1].char_colors).toEqual([
      '#EF4444',
      '#EF4444',
      '#EF4444',
      '#EF4444',
      '#EF4444',
      '#EF4444',
    ]);
    expect(baked[1].words[2].char_colors).toEqual(['#10B981', '#10B981', null, null, null]);
    expect(baked[1].char_colors?.some((c) => c === '#EF4444')).toBe(true);
  });

  it('generates safe job IDs, preview URLs, and clean Arabic stages', () => {
    const id = generateCloudJobId();
    expect(id).toMatch(/^[a-zA-Z0-9_-]{4,80}$/);
    expect(buildCloudPreviewUrl('/api/editorial-cloud/download/ed_abc')).toContain('?inline=1&preview=1');
    expect(buildCloudPreviewUrl('/api/editorial-cloud/download/ed_abc?v=2')).toContain(
      '&inline=1&preview=1',
    );
    expect(getCloudStageArabicLabel('queued', 10)).toBe('تجهيز الملفات');
    expect(getCloudStageArabicLabel('rendering', 55)).toBe('رندرة الإطارات المتوازية');
    expect(getCloudStageArabicLabel('rendering', 90)).toBe('دمج الصوت عالي الجودة');
    expect(getCloudStageArabicLabel('completed', 100)).toBe('الفيديو جاهز للتنزيل');
    expect(getCloudStageArabicLabel('cancelled', 0)).toBe('تم إلغاء المعالجة السحابية.');
    expect(sanitizeCloudStageText('رندرة الشريحة 2 من 4')).toBe('رندرة الشريحة 2 من 4');
    expect(sanitizeCloudStageText('Running on GitHub Actions runner')).toBeNull();
    expect(sanitizeCloudStageText('Uploading to https://huggingface.co/datasets/x')).toBeNull();
  });

  it('maintains strict Stealth Zero-Leakage across all user-facing cloud render modules', () => {
    const filesToCheck = [
      'src/features/editorialStudio/components/CloudRenderCard.tsx',
      'src/features/editorialStudio/components/RenderExportPanel.tsx',
      'src/features/editorialStudio/hooks/useRenderController.ts',
      'src/features/editorialStudio/utils/cloudRenderClient.ts',
    ];
    const forbidden = [
      'GitHub Actions',
      'nl-audio-cdn',
      'Hugging Face',
      'huggingface.co',
      'Cloudflare Worker',
    ];

    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      for (const term of forbidden) {
        expect(content.toLowerCase()).not.toContain(term.toLowerCase());
      }
    }
  });

  it('verifies Worker editorial-cloud endpoints contract in cloudflare/worker.js', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc.includes('/api/editorial-cloud/upload-asset')).toBe(true);
    expect(workerSrc.includes('/api/editorial-cloud/dispatch')).toBe(true);
    expect(workerSrc.includes('handleEditorialCloudStatus')).toBe(true);
    expect(workerSrc.includes('/api/editorial-cloud/download/')).toBe(true);
    expect(workerSrc.includes('handleEditorialCloudDownload')).toBe(true);
    expect(workerSrc.includes('\\/api\\/editorial-cloud\\/cancel\\/')).toBe(true);
    expect(workerSrc.includes('handleEditorialCloudCancel')).toBe(true);
    expect(workerSrc.includes('/actions/runs/${runId}/cancel')).toBe(true);
    expect(workerSrc.includes('/actions/runs/${runId}/force-cancel')).toBe(true);
    expect(workerSrc.includes('totalFrames')).toBe(true);
    expect(workerSrc.includes('currentFps')).toBe(true);
    expect(workerSrc.includes('githubRunId')).toBe(true);
    expect(workerSrc.includes('EDITORIAL_CLOUD_ALLOWED_HF_HOST_RE')).toBe(true);
    expect(workerSrc.includes('no-store, no-cache, must-revalidate')).toBe(true);
    expect(workerSrc.includes('/actions/workflows/${ghWorkflow}/dispatches')).toBe(true);
    expect(workerSrc.includes('previewSizeMb')).toBe(true);
    expect(workerSrc.includes('hasLightweightPreview')).toBe(true);
    expect(workerSrc.includes('reqUrl.searchParams.get("preview") === "1"')).toBe(true);
    expect(workerSrc.includes('statusDoc.preview_url')).toBe(true);
  });

  it('enforces background-tab resilience, 24h completion persistence, and lightweight preview UI labels', () => {
    const controllerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/editorialStudio/hooks/useRenderController.ts'),
      'utf8',
    );
    expect(controllerSrc.includes('consecutiveErrors >= 5')).toBe(false);
    expect(controllerSrc.includes('visibilitychange')).toBe(true);
    expect(controllerSrc.includes("addEventListener('focus'")).toBe(true);
    expect(controllerSrc.includes("addEventListener('online'")).toBe(true);
    expect(controllerSrc.includes('document.hidden')).toBe(true);
    expect(controllerSrc.includes('180_000')).toBe(true);
    expect(controllerSrc.includes('24 * 60 * 60 * 1000')).toBe(true);
    expect(controllerSrc.includes('completed: true')).toBe(true);
    expect(controllerSrc.includes('isReconnecting: true')).toBe(true);

    const cardSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/editorialStudio/components/CloudRenderCard.tsx'),
      'utf8',
    );
    expect(cardSrc.includes('preload="metadata"')).toBe(true);
    expect(cardSrc.includes('معاينة فورية خفيفة للبث')).toBe(true);
    expect(cardSrc.includes('تنزيل النسخة الأصلية (Master MP4')).toBe(true);
    expect(cardSrc.includes('جارٍ إعادة الاتصال تلقائياً...')).toBe(true);
  });

  it('defaults cloud video_codec to hevc, allows h264 override, and wires smart 1-12 auto-scaling', () => {
    const cfgDefault = createDefaultStudioConfig();
    expect(cfgDefault.exportConfig.cloudVideoCodec).toBe('hevc');
    const payloadDefault = buildPythonEditorialPayload(cfgDefault, sampleLines(), {}, {
      jobId: 'ed_hevc_def',
      trialMode: false,
    });
    expect(payloadDefault.video_codec).toBe('hevc');
    expect(payloadDefault.editorial_config.cloudVideoCodec).toBe('hevc');

    const cfgH264 = createDefaultStudioConfig();
    cfgH264.exportConfig.cloudVideoCodec = 'h264';
    const payloadH264 = buildPythonEditorialPayload(cfgH264, sampleLines(), {}, {
      jobId: 'ed_h264_ovr',
      trialMode: false,
    });
    expect(payloadH264.video_codec).toBe('h264');
    expect(payloadH264.editorial_config.cloudVideoCodec).toBe('h264');

    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc.includes('function computeEditorialAutoSlices')).toBe(true);
    expect(workerSrc.includes('estimateEditorialPayloadDurationSec')).toBe(true);
    expect(workerSrc.includes('video_codec: videoCodec')).toBe(true);

    const cardSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/editorialStudio/components/CloudRenderCard.tsx'),
      'utf8',
    );
    expect(cardSrc.includes('H.265 HEVC')).toBe(true);
    expect(cardSrc.includes('H.264')).toBe(true);
    expect(cardSrc.includes('cloudVideoCodec')).toBe(true);
  });
});

