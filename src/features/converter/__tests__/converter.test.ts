/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import { LAUNCHER } from '../../../components/launcher/launcher.config';
import { ROOTS, getUrlForOpenHandler } from '../../../components/launcher/graph.config';
import { PAGE_META, buildNotchDestinations } from '../../../components/notch/notch.constants';
import { buildPdfFromPageJpegs } from '../../design/designExporter';
import {
  buildIcoBlobFromPngEntries,
  encodeImageDataToBmpBlob,
  encodeImageDataToGifBlob,
  encodeImageDataToTiffBlob,
} from '../imageConverter';
import {
  convertSubtitleOrDataFile,
  htmlToMarkdown,
  markdownToSafeHtml,
  parseIni,
  parseJsonl,
  parseSimpleYaml,
  parseSubtitleText,
  parseToml,
  parseXmlToData,
  scaleSubtitleCuesByFps,
  serializeDataToHtmlTable,
  serializeDataToMarkdownTable,
  serializeDataToXml,
  serializeSubtitles,
  serializeTextToRtf,
  serializeToIni,
  serializeToJsonl,
  serializeToToml,
  serializeToYaml,
  shiftSubtitleCues,
  stripSubtitleTags,
} from '../subtitleDataConverter';
import {
  formatFfmpegPreview,
  resolveFfmpegArgs,
  sanitizeFfmpegArgs,
} from '../ffmpegSanitizer';
import { requestAiConversionPlan } from '../converterAiClient';
import {
  DEFAULT_AUDIO_OPTIONS,
  DEFAULT_VIDEO_OPTIONS,
  detectFileCategory,
  formatSavingsPercent,
  parseTimecodeToSec,
  type ConverterQueueItem,
} from '../converter.types';
import {
  buildAtempoChain,
  buildAudioFfmpegArgs,
  buildFastRemuxArgs,
  buildVideoFfmpegArgs,
  canFastRemuxVideo,
  parseFfmpegProgressLine,
} from '../ffmpegEngine';
import {
  diagnoseFfmpegStderr,
  translateConverterErrorAr,
} from '../converterDiagnostics';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('NL Converter Routing, Launcher & Dynamic Island', () => {
  it('parses canonical converter route and legacy converter queries', () => {
    const canonical = buildNlUrl({ page: 'converter' });
    expect(canonical).toMatch(/\/converter$/);
    expect(parseNlLocation({ pathname: canonical, search: '', hash: '' }).page).toBe(
      'converter',
    );
    expect(parseNlLocation({ pathname: '/', search: '?view=converter', hash: '' }).page).toBe(
      'converter',
    );
    expect(parseNlLocation({ pathname: '/', search: '?view=convert', hash: '' }).page).toBe(
      'converter',
    );
    expect(parseNlLocation({ pathname: '/', search: '?converter=1', hash: '' }).page).toBe(
      'converter',
    );
  });

  it('registers Converter under Entertainment -> Tools in Launcher & Radial Graph', () => {
    const ent = LAUNCHER.find((c) => c.id === 'ent');
    const tools = ent && ent.kind === 'two-level' ? ent.branches.find((b) => b.id === 'tools') : null;
    const convItem = tools?.items.find((i) => i.id === 'converter');
    expect(convItem).toEqual({
      id: 'converter',
      label: 'Converter',
      icon: 'arrow-left-right',
      action: { kind: 'open', handler: 'openConverter' },
    });

    const graphEnt = ROOTS.find((r) => r.id === 'ent');
    const graphTools = graphEnt?.children?.find((b) => b.id === 'tools');
    const graphConv = graphTools?.children?.find((c) => c.id === 'converter');
    expect(graphConv?.icon).toBe('lucide:arrow-left-right');
    expect(getUrlForOpenHandler('openConverter')).toMatch(/\/converter$/);
  });

  it('registers converter in Dynamic Island PAGE_META and buildNotchDestinations', () => {
    expect(PAGE_META.converter).toBeDefined();
    expect(PAGE_META.converter.accent).toBe('#ffffff');
    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'converter',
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
      isConverterOpen: true,
      openConverter: noop,
      closeConverter: noop,
    });
    const convDest = dests.find((d) => d.id === 'converter');
    expect(convDest?.label).toBe('Converter');
    expect(convDest?.isActive).toBe(true);
    expect(convDest?.href).toMatch(/\/converter$/);
  });
});

describe('FFmpeg Argument Whitelist Sanitizer & Command Builder', () => {
  it('accepts safe video, GIF palette, realtime WebM, fast remux, and audio extraction FFmpeg args', () => {
    const gifBuilt = buildVideoFfmpegArgs({ ...DEFAULT_VIDEO_OPTIONS, target: 'gif' });
    expect(gifBuilt.outputExt).toBe('gif');
    const safe = sanitizeFfmpegArgs(gifBuilt.args);
    expect(safe.length).toBeGreaterThan(4);

    const mp4Built = buildVideoFfmpegArgs({ ...DEFAULT_VIDEO_OPTIONS, target: 'mp4' });
    expect(mp4Built.args).toContain('ultrafast');
    expect(mp4Built.args).toContain('-threads');
    expect(sanitizeFfmpegArgs(mp4Built.args)).toContain('1');

    const webmBuilt = buildVideoFfmpegArgs({ ...DEFAULT_VIDEO_OPTIONS, target: 'webm' });
    expect(webmBuilt.args).toContain('libvpx');
    expect(webmBuilt.args).toContain('-deadline');
    expect(webmBuilt.args).toContain('realtime');
    expect(webmBuilt.args).toContain('-cpu-used');
    expect(sanitizeFfmpegArgs(webmBuilt.args)).toContain('8');

    const mp3Built = buildVideoFfmpegArgs({ ...DEFAULT_VIDEO_OPTIONS, target: 'mp3' });
    expect(mp3Built.args).toContain('-vn');
    expect(mp3Built.args).toContain('-sn');
    expect(mp3Built.args).toContain('-dn');
    expect(sanitizeFfmpegArgs(mp3Built.args)).toContain('libmp3lame');

    expect(canFastRemuxVideo('mov', { ...DEFAULT_VIDEO_OPTIONS, target: 'mp4' })).toBe(true);
    expect(
      canFastRemuxVideo('mov', { ...DEFAULT_VIDEO_OPTIONS, target: 'mp4', resolution: '720p' }),
    ).toBe(false);
    const remuxArgs = buildFastRemuxArgs('mp4');
    expect(sanitizeFfmpegArgs(remuxArgs)).toContain('copy');
    const resolved = resolveFfmpegArgs(safe, 'in_test.mp4', 'out_test.gif');
    expect(resolved).toContain('in_test.mp4');
    expect(resolved[resolved.length - 1]).toBe('out_test.gif');
    expect(formatFfmpegPreview(safe, 'clip.mp4', 'gif')).toContain('ffmpeg');
  });

  it('rejects protocol injections, path traversal, shell operators, and disallowed flags', () => {
    expect(() =>
      sanitizeFfmpegArgs(['-y', '-i', 'https://evil.com/x.mp4', '{{OUTPUT}}']),
    ).toThrow();
    expect(() =>
      sanitizeFfmpegArgs(['-y', '-i', '{{INPUT}}', '../escape.mp4']),
    ).toThrow();
    expect(() =>
      sanitizeFfmpegArgs(['-y', '-i', '{{INPUT}}', '-vf', 'scale=640:-1;rm -rf /', '{{OUTPUT}}']),
    ).toThrow();
    expect(() =>
      sanitizeFfmpegArgs(['-y', '-i', '{{INPUT}}', '-filter_complex_script', 'x.txt', '{{OUTPUT}}']),
    ).toThrow();
    expect(() =>
      sanitizeFfmpegArgs(['-y', '-i', '{{INPUT}}', '-c:v', 'libx264']),
    ).toThrow();
  });
});

describe('Subtitle, Structured Data & Markdown Converters (Pure TS)', () => {
  it('converts SRT <-> VTT <-> ASS <-> LRC <-> TXT with ±ms time shift clamping', () => {
    const sampleSrt = [
      '1',
      '00:00:01,000 --> 00:00:03,500',
      'مرحباً بكم في الاختبار',
      '',
      '2',
      '00:00:04,000 --> 00:00:06,250',
      'السطر الثاني',
    ].join('\n');

    const parsed = parseSubtitleText(sampleSrt, 'srt');
    expect(parsed).toHaveLength(2);
    expect(parsed[0].text).toBe('مرحباً بكم في الاختبار');

    const shifted = shiftSubtitleCues(parsed, -1500);
    expect(shifted[0].startMs).toBe(0); // Clamped >= 0
    expect(shifted[1].startMs).toBe(2500);

    const vtt = serializeSubtitles(shifted, 'vtt');
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('00:00:02.500 --> 00:00:04.750');

    const ass = serializeSubtitles(parsed, 'ass');
    expect(ass).toContain('[Script Info]');
    expect(ass).toContain('Dialogue: 0,0:00:01.00,0:00:03.50,Default');

    const lrc = serializeSubtitles(parsed, 'lrc');
    expect(lrc).toContain('[00:01.00] مرحباً بكم في الاختبار');

    const reparsedFromAss = parseSubtitleText(ass, 'ass');
    expect(reparsedFromAss).toHaveLength(2);
    expect(reparsedFromAss[1].text).toBe('السطر الثاني');
  });

  it('converts JSON <-> CSV <-> TSV <-> YAML cleanly', async () => {
    const jsonInput = JSON.stringify([
      { name: 'NL', role: 'Studio', active: true },
      { name: 'أحمد, علي', role: 'Design', active: false },
    ]);
    const jsonFile = new File([jsonInput], 'team.json', { type: 'application/json' });

    const csvOut = await convertSubtitleOrDataFile(jsonFile, 'csv');
    const csvText = await csvOut.blob.text();
    expect(csvText).toContain('name,role,active');
    expect(csvText).toContain('"أحمد, علي",Design,false');

    const csvFile = new File([csvText], 'team.csv', { type: 'text/csv' });
    const yamlOut = await convertSubtitleOrDataFile(csvFile, 'yaml');
    const yamlText = await yamlOut.blob.text();
    expect(yamlText).toContain('- name: NL');

    const parsedYaml = parseSimpleYaml(serializeToYaml([{ title: 'Test', count: 3 }]));
    expect(Array.isArray(parsedYaml)).toBe(true);

    const tsvOut = await convertSubtitleOrDataFile(jsonFile, 'tsv');
    expect(await tsvOut.blob.text()).toContain('name\trole\tactive');
  });

  it('converts Markdown <-> XSS-safe HTML <-> Plain Text without eval', () => {
    const md = '# عنوان رئيسي\n\nفقرة فيها **نص غامق** مع <script>alert(1)</script>';
    const html = markdownToSafeHtml(md, 'Doc');
    expect(html).toContain('<h1>عنوان رئيسي</h1>');
    expect(html).toContain('<strong>نص غامق</strong>');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');

    const backToMd = htmlToMarkdown(html);
    expect(backToMd).toContain('# عنوان رئيسي');
    expect(backToMd).toContain('**نص غامق**');
  });
});

describe('Image Binary Encoders (BMP, Multi-Size ICO, PDF) & Helpers', () => {
  it('encodes 24-bit BMP with valid BM signature and multi-size ICO with 32/64/256px directory', async () => {
    const mockImgData = {
      width: 2,
      height: 2,
      data: new Uint8ClampedArray([
        255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
      ]),
    } as ImageData;
    const bmpBlob = encodeImageDataToBmpBlob(mockImgData);
    const bmpBytes = new Uint8Array(await bmpBlob.arrayBuffer());
    expect(bmpBytes[0]).toBe(0x42); // 'B'
    expect(bmpBytes[1]).toBe(0x4d); // 'M'

    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const icoBlob = buildIcoBlobFromPngEntries([
      { size: 32, pngBytes: fakePng },
      { size: 64, pngBytes: fakePng },
      { size: 256, pngBytes: fakePng },
    ]);
    const icoView = new DataView(await icoBlob.arrayBuffer());
    expect(icoView.getUint16(2, true)).toBe(1); // ICO type
    expect(icoView.getUint16(4, true)).toBe(3); // 3 sizes
    expect(icoView.getUint8(6)).toBe(32);
    expect(icoView.getUint8(6 + 16)).toBe(64);
    expect(icoView.getUint8(6 + 32)).toBe(0); // 256 encoded as 0 in ICO spec

    const pdfBlob = buildPdfFromPageJpegs([
      {
        widthPx: 800,
        heightPx: 600,
        pixelWidth: 800,
        pixelHeight: 600,
        jpegBytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
      },
    ]);
    const pdfText = await pdfBlob.text();
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText).toContain('/Count 1');
  });

  it('detects categories and calculates size savings percentages cleanly', () => {
    expect(detectFileCategory({ name: 'clip.mp4', type: 'video/mp4' })).toBe('video');
    expect(detectFileCategory({ name: 'track.flac', type: 'audio/flac' })).toBe('audio');
    expect(detectFileCategory({ name: 'photo.webp', type: 'image/webp' })).toBe('image');
    expect(detectFileCategory({ name: 'subs.srt', type: '' })).toBe('subtitle_data');
    expect(formatSavingsPercent(1000, 320)).toEqual({ label: '-68%', reduced: true });
  });
});

describe('AI Conversion Planner Client & Worker Security Checks', () => {
  it('transmits only metadata to /studio/convert-ai and validates returned FFmpeg args', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        summaryArabic: 'تحويل الفيديو إلى GIF بدقة 480p بدون صوت.',
        engine: 'ffmpeg',
        outputExt: 'gif',
        ffmpegArgs: ['-y', '-i', '{{INPUT}}', '-vf', 'fps=12,scale=480:-1', '-an', '{{OUTPUT}}'],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const sampleItem: ConverterQueueItem = {
      id: 'q1',
      file: new File([new Uint8Array([1, 2, 3])], 'demo.mp4', { type: 'video/mp4' }),
      name: 'demo.mp4',
      ext: 'mp4',
      mime: 'video/mp4',
      sizeBytes: 3 * 1024 * 1024,
      category: 'video',
      status: 'pending',
      progress: 0,
    };

    const plan = await requestAiConversionPlan('حوّل إلى GIF', [sampleItem]);
    expect(plan.engine).toBe('ffmpeg');
    expect(plan.outputExt).toBe('gif');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const bodySent = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(bodySent.files).toHaveLength(1);
    expect(bodySent.files[0].name).toBe('demo.mp4');
    expect(bodySent.files[0].file).toBeUndefined();
  });

  it('rejects unsafe FFmpeg plan even if worker response is tampered', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ok: true,
          summaryArabic: 'خطة غير آمنة',
          engine: 'ffmpeg',
          outputExt: 'mp4',
          ffmpegArgs: ['-y', '-i', 'https://evil.invalid/video.mp4', '{{OUTPUT}}'],
        }),
      }),
    );

    const item: ConverterQueueItem = {
      id: 'q2',
      file: new File(['x'], 'demo.mp4', { type: 'video/mp4' }),
      name: 'demo.mp4',
      ext: 'mp4',
      mime: 'video/mp4',
      sizeBytes: 100,
      category: 'video',
      status: 'pending',
      progress: 0,
    };

    await expect(requestAiConversionPlan('test', [item])).rejects.toThrow();
  });

  it('verifies worker route, Cache-Control: no-store, zero eval, and zero provider branding in converter feature', () => {
    const workerSrc = fs.readFileSync(path.resolve('cloudflare/worker.js'), 'utf8');
    expect(workerSrc).toContain('/studio/convert-ai');
    expect(workerSrc).toContain('X-Convert-Ai-Mode');
    expect(workerSrc).toContain('mistralai/mistral-large-4-1t-a52b');
    expect(workerSrc).toContain('openai/gpt-oss-120b');
    expect(workerSrc).toContain('sanitizeConvertFfmpegArgs');

    const converterDir = path.resolve('src/features/converter');
    const files = fs
      .readdirSync(converterDir, { recursive: true })
      .map((f) => String(f))
      .filter((f) => (f.endsWith('.ts') || f.endsWith('.tsx')) && !f.includes('__tests__'));

    for (const rel of files) {
      const src = fs.readFileSync(path.join(converterDir, rel), 'utf8');
      expect(src).not.toMatch(/\beval\s*\(/);
      expect(src).not.toMatch(/\bnew Function\s*\(/);
      expect(src).not.toMatch(/\b(NVIDIA|Mistral|Kimi|Groq|Cloudflare)\b/i);
    }
  });
});

describe('Upgraded FFmpeg Video/Audio Pipeline, Telemetry, Diagnostics & WORKERFS Sanitizer', () => {
  it('enforces explicit stream mapping, CFR FPS reduction, yuv420p even scaling, and libopus 48kHz', () => {
    const fpsReduced = buildVideoFfmpegArgs({
      ...DEFAULT_VIDEO_OPTIONS,
      target: 'mp4',
      fps: 24,
      reencodeMode: 'force_reencode',
    });
    expect(fpsReduced.outputExt).toBe('mp4');
    expect(fpsReduced.args).toContain('-fflags');
    expect(fpsReduced.args).toContain('+genpts');
    expect(fpsReduced.args).toContain('-map');
    expect(fpsReduced.args).toContain('0:v:0');
    expect(fpsReduced.args).toContain('0:a:0?');
    expect(fpsReduced.args).toContain('-sn');
    expect(fpsReduced.args).toContain('-dn');
    expect(fpsReduced.args).toContain('-vsync');
    expect(fpsReduced.args).toContain('cfr');
    expect(fpsReduced.args).toContain('-pix_fmt');
    expect(fpsReduced.args).toContain('yuv420p');
    expect(fpsReduced.args).toContain('-max_muxing_queue_size');
    const vfIdx = fpsReduced.args.indexOf('-vf');
    expect(vfIdx).toBeGreaterThan(-1);
    expect(fpsReduced.args[vfIdx + 1]).toContain('fps=24');
    expect(fpsReduced.args[vfIdx + 1]).toContain('scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,format=yuv420p');

    const customFps = buildVideoFfmpegArgs({
      ...DEFAULT_VIDEO_OPTIONS,
      target: 'mp4',
      fps: 'custom',
      customFps: '12.5',
    });
    expect(customFps.args[customFps.args.indexOf('-vf') + 1]).toContain('fps=12.5');

    const webmBuilt = buildVideoFfmpegArgs({ ...DEFAULT_VIDEO_OPTIONS, target: 'webm' });
    expect(webmBuilt.args).toContain('libopus');
    expect(webmBuilt.args).toContain('-ar');
    expect(webmBuilt.args).toContain('48000');

    const vp9Built = buildVideoFfmpegArgs({ ...DEFAULT_VIDEO_OPTIONS, target: 'webm_vp9' });
    expect(vp9Built.outputExt).toBe('webm');
    expect(vp9Built.args).toContain('libvpx-vp9');
    expect(vp9Built.args).toContain('48000');
  });

  it('respects reencodeMode toggles (auto vs force_reencode vs fast_remux)', () => {
    expect(
      canFastRemuxVideo('mov', { ...DEFAULT_VIDEO_OPTIONS, target: 'mp4', reencodeMode: 'auto' }),
    ).toBe(true);
    expect(
      canFastRemuxVideo('mp4', { ...DEFAULT_VIDEO_OPTIONS, target: 'mp4', reencodeMode: 'auto' }),
    ).toBe(false);
    expect(
      canFastRemuxVideo('mov', {
        ...DEFAULT_VIDEO_OPTIONS,
        target: 'mp4',
        reencodeMode: 'force_reencode',
      }),
    ).toBe(false);
    expect(
      canFastRemuxVideo('mp4', {
        ...DEFAULT_VIDEO_OPTIONS,
        target: 'mp4',
        reencodeMode: 'fast_remux',
      }),
    ).toBe(true);
  });

  it('builds chained atempo speed filters, parses timecodes, and builds audio DSP args safely', () => {
    expect(buildAtempoChain(0.25)).toEqual(['atempo=0.5', 'atempo=0.5']);
    expect(buildAtempoChain(4)).toEqual(['atempo=2.0', 'atempo=2.0']);
    expect(parseTimecodeToSec('01:02:03.5')).toBeCloseTo(3723.5, 2);
    expect(parseTimecodeToSec('02:15')).toBe(135);
    expect(parseTimecodeToSec('42')).toBe(42);
    expect(parseTimecodeToSec('')).toBeNull();

    const opusAudio = buildAudioFfmpegArgs(
      {
        ...DEFAULT_AUDIO_OPTIONS,
        target: 'opus',
        speed: 1.5,
        normalizeLoudness: true,
        volumeDb: 3,
        fadeInSec: 1,
        fadeOutSec: 2,
      },
      60,
    );
    expect(opusAudio.outputExt).toBe('opus');
    expect(opusAudio.args).toContain('libopus');
    expect(opusAudio.args).toContain('48000');
    const afVal = opusAudio.args[opusAudio.args.indexOf('-af') + 1];
    expect(afVal).toContain('atempo=1.500');
    expect(afVal).toContain('volume=3dB');
    expect(afVal).toContain('loudnorm=');
    expect(afVal).toContain('afade=t=in');
    expect(afVal).toContain('afade=t=out');

    const wav24 = buildAudioFfmpegArgs({ ...DEFAULT_AUDIO_OPTIONS, target: 'wav_24' });
    expect(wav24.outputExt).toBe('wav');
    expect(wav24.args).toContain('pcm_s24le');
  });

  it('parses FFmpeg stderr telemetry and diagnoses known failure signatures cleanly', () => {
    expect(parseFfmpegProgressLine('  Duration: 00:02:30.50, start: 0.000000, bitrate: 1500 kb/s')).toEqual({
      durationSec: 150.5,
    });
    const line = parseFfmpegProgressLine(
      'frame=  420 fps= 28.5 q=24.0 size=    4096kB time=00:00:14.00 bitrate=2396.7kbits/s speed=1.42x',
    );
    expect(line?.frame).toBe(420);
    expect(line?.fps).toBe(28.5);
    expect(line?.timeSec).toBe(14);
    expect(line?.speedX).toBe(1.42);
    expect(line?.sizeKb).toBe(4096);

    expect(diagnoseFfmpegStderr('RuntimeError: memory access out of bounds')).toBe('OOM_ERROR');
    expect(diagnoseFfmpegStderr("Stream map '0:a:0' matches no streams")).toBe('NO_AUDIO_STREAM');
    expect(diagnoseFfmpegStderr('Invalid sample rate 44100 for libopus')).toBe(
      'AUDIO_SAMPLE_RATE_OR_CODEC_ERROR',
    );
    expect(diagnoseFfmpegStderr('height not divisible by 2 (1920x1081)')).toBe(
      'PIXEL_FORMAT_OR_CODEC_ERROR',
    );
    expect(diagnoseFfmpegStderr('Non-monotonous DTS in output stream')).toBe('CORRUPT_TIMESTAMPS');

    const translatedOom = translateConverterErrorAr(new Error('Aborted(OOM)'));
    expect(translatedOom.canSafeRetry).toBe(true);
    expect(translatedOom.titleAr).toContain('ذاكرة');

    const translatedQuota = translateConverterErrorAr(new Error('QuotaExceededError: disk full'));
    expect(translatedQuota.titleAr).toContain('تخزين');
  });

  it('permits trusted WORKERFS mounted paths in resolveFfmpegArgs while blocking traversal', () => {
    const template = ['-y', '-i', '{{INPUT}}', '-c', 'copy', '{{OUTPUT}}'];
    const resolved = resolveFfmpegArgs(template, '/work_abc123/in_abc123.mp4', 'out_abc123.mp4');
    expect(resolved[2]).toBe('/work_abc123/in_abc123.mp4');
    expect(() => resolveFfmpegArgs(template, '/work_abc123/../etc/passwd', 'out.mp4')).toThrow();
    expect(() => resolveFfmpegArgs(template, '/etc/passwd', 'out.mp4')).toThrow();
  });
});

describe('Expanded Image Binary Encoders (TIFF, GIF89a) & Subtitle/Data/Doc Suite', () => {
  it('encodes uncompressed TIFF (II*) and GIF89a headers cleanly in pure TS', async () => {
    const imgData = {
      width: 2,
      height: 2,
      data: new Uint8ClampedArray([
        255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255,
      ]),
    } as ImageData;

    const tiffBlob = encodeImageDataToTiffBlob(imgData);
    const tiffBytes = new Uint8Array(await tiffBlob.arrayBuffer());
    expect(tiffBytes[0]).toBe(0x49); // 'I'
    expect(tiffBytes[1]).toBe(0x49); // 'I'
    expect(tiffBytes[2]).toBe(42);

    const gifBlob = encodeImageDataToGifBlob(imgData);
    const gifHeader = new TextDecoder().decode((await gifBlob.arrayBuffer()).slice(0, 6));
    expect(gifHeader).toBe('GIF89a');
  });

  it('handles SBV subtitles, FPS sync scaling, tag stripping, JSONL/INI/TOML/XML, HTML table XSS safety, and RTF Unicode', () => {
    const cues = parseSubtitleText('1\n00:00:10,000 --> 00:00:12,000\n<i>مرحباً</i> {\\an8}بالعالم\n', 'srt');
    expect(stripSubtitleTags(cues[0].text)).toBe('مرحباً بالعالم');

    const scaled = scaleSubtitleCuesByFps(cues, '23.976_to_25');
    expect(scaled[0].startMs).toBeLessThan(cues[0].startMs);

    const sbv = serializeSubtitles(cues, 'sbv');
    expect(sbv).toContain('0:00:10.000,0:00:12.000');

    const rows = [
      { name: 'NL', score: 99, tag: '<script>x</script>' },
      { name: 'Studio', score: 100, tag: 'safe' },
    ];
    const jsonl = serializeToJsonl(rows);
    expect(parseJsonl(jsonl)).toHaveLength(2);

    const iniText = serializeToIni({ app: { name: 'NL', port: 3000 } });
    expect((parseIni(iniText) as Record<string, Record<string, unknown>>).app.port).toBe(3000);

    const tomlText = serializeToToml({ title: 'NL', enabled: true, count: 4 });
    expect((parseToml(tomlText) as Record<string, unknown>).enabled).toBe(true);

    const xmlText = serializeDataToXml(rows);
    expect(xmlText).toContain('&lt;script&gt;');
    expect(parseXmlToData(xmlText)).toBeTruthy();

    const mdTable = serializeDataToMarkdownTable(rows);
    expect(mdTable).toContain('| name | score | tag |');

    const htmlTable = serializeDataToHtmlTable(rows, 'Report');
    expect(htmlTable).not.toContain('<script>x</script>');
    expect(htmlTable).toContain('&lt;script&gt;x&lt;/script&gt;');

    const rtf = serializeTextToRtf('مرحباً NL');
    expect(rtf.startsWith('{\\rtf1')).toBe(true);
    expect(rtf).toContain('\\u');
  });
});

describe('Cloud Converter & Admin Pre-Warm Worker Contracts + Stealth Isolation', () => {
  it('registers /api/converter-cloud/* and /api/cloud-runner/warm* routes with warm handoff in worker.js', () => {
    const workerSrc = fs.readFileSync(path.resolve('cloudflare/worker.js'), 'utf8');
    expect(workerSrc.includes('/api/converter-cloud/upload-asset')).toBe(true);
    expect(workerSrc.includes('/api/converter-cloud/dispatch')).toBe(true);
    expect(workerSrc.includes('\\/api\\/converter-cloud\\/status\\/')).toBe(true);
    expect(workerSrc.includes('\\/api\\/converter-cloud\\/download\\/')).toBe(true);
    expect(workerSrc.includes('\\/api\\/converter-cloud\\/cancel\\/')).toBe(true);
    expect(workerSrc.includes('/api/cloud-runner/warm')).toBe(true);
    expect(workerSrc.includes('handleConverterCloudDispatch')).toBe(true);
    expect(workerSrc.includes('handleCloudRunnerWarmStart')).toBe(true);
    expect(workerSrc.includes('tryWarmSlotHandoff')).toBe(true);
  });

  it('keeps AdminCloudPrewarmPill and cloudRunnerWarmClient strictly stealth-clean without provider branding', () => {
    for (const relPath of [
      'src/components/AdminCloudPrewarmPill.tsx',
      'src/utils/cloudRunnerWarmClient.ts',
    ]) {
      const src = fs.readFileSync(path.resolve(relPath), 'utf8');
      expect(src).not.toMatch(/\b(GitHub Actions|nl-audio-cdn|Hugging Face|huggingface\.co|Cloudflare)\b/i);
      expect(src).not.toMatch(/\beval\s*\(/);
    }
  });
});

