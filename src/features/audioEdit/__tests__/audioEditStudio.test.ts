import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildAudioCloudStreamUrl,
  generateAudioCloudJobId,
  getAudioCloudArabicLabel,
  sanitizeAudioCloudStage,
  shouldSuggestCloudAudioDsp,
} from '../audioCloudClient';
import {
  applyFadeCurvesToPcm,
  cutPcmRange,
  detectSilenceRegions,
  duplicatePcmRange,
  findNearestZeroCrossing,
  getPcmDurationSec,
  insertSilenceInPcm,
  measurePcmLoudness,
  normalizePcm,
  pitchShiftPcm,
  removeSilenceRegionsFromPcm,
  reversePcm,
  silencePcmRange,
  timeStretchPcm,
  trimPcmToRange,
  type PcmBufferData,
} from '../audioDspStretch';
import {
  createDefaultAudioEditParams,
  MASTER_COMBO_PRESETS,
  semitonesToRatio,
  VOICE_CHARACTER_PRESETS,
} from '../audioEdit.types';
import { encodeWavBuffer } from '../audioRenderEngine';
import { pushHistorySnapshot, type HistorySnapshot } from '../useAudioEditStore';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import { SOLAR_ORBS } from '../../../components/launcher/solarCatalog';
import { ORB_JEWEL_COLORS } from '../../../components/launcher/orbColors';
import { PAGE_META } from '../../../components/notch/notch.constants';
import { ROUTE_SEO_META, resolveActiveSeoKey } from '../../../config/routeSeoMeta';
import { resolveCanonicalPageTarget } from '../../../features/agentControl/pageRegistry';
import { routeSiteKnowledgeByQuery } from '../../../config/nlSiteKnowledge';

function makeSinePcm(freqHz: number, durationSec: number, sampleRate = 16000, amp = 0.5): PcmBufferData {
  const length = Math.round(durationSec * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const s = amp * Math.sin((2 * Math.PI * freqHz * i) / sampleRate);
    left[i] = s;
    right[i] = s;
  }
  return { sampleRate, channels: [left, right] };
}

function listAllSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      results.push(...listAllSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('NL Audio Edit Studio — DSP Engine, Multi-Format Export & Site-Wide Integration', () => {
  it('routes /audio-edit, /NL/audio-edit, aliases, launcher orb, notch, SEO, knowledge & agent registry cleanly', () => {
    expect(parseNlLocation({ pathname: '/audio-edit', search: '', hash: '' }).page).toBe('audioEdit');
    expect(parseNlLocation({ pathname: '/NL/audio-edit', search: '', hash: '' }).page).toBe('audioEdit');
    expect(parseNlLocation({ pathname: '/', search: '?view=audio-edit', hash: '' }).page).toBe('audioEdit');
    expect(parseNlLocation({ pathname: '/audioedit', search: '', hash: '' }).page).toBe('audioEdit');
    expect(buildNlUrl({ page: 'audioEdit' })).toContain('audio-edit');

    const orb = SOLAR_ORBS.find((o) => o.id === 'audio-edit');
    expect(orb).toBeDefined();
    expect(orb?.orbitRing).toBe(3);
    expect(orb?.action).toEqual({ kind: 'open', handler: 'openAudioEdit' });
    expect(ORB_JEWEL_COLORS['audio-edit']).toBe('#c6ff00');

    expect(PAGE_META.audioEdit).toBeDefined();
    expect(PAGE_META.audioEdit.accent).toBe('#a3e635');
    const notchSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/notch/notch.constants.ts'),
      'utf8',
    );
    expect(notchSrc.includes('id: "audio-edit"')).toBe(true);

    expect(ROUTE_SEO_META['audio-edit']).toBeDefined();
    expect(
      resolveActiveSeoKey({
        activeOverlayId: 'audioEdit',
        isSeriesOpen: false,
        liquidGlassMode: 'orbs',
        pathname: '/audio-edit',
      }),
    ).toBe('audio-edit');

    expect(resolveCanonicalPageTarget('audio_edit')?.page).toBe('audioEdit');
    expect(resolveCanonicalPageTarget('تعديل_الصوت')?.page).toBe('audioEdit');

    const knowledgeHits = routeSiteKnowledgeByQuery('/audio-edit تعديل الصوت');
    expect(knowledgeHits.some((h) => h.id === 'creative_tools_media_design')).toBe(true);
  });

  it('performs WSOLA pitch-preserving time-stretch accurately at 0.5x and 2.0x', () => {
    const src = makeSinePcm(440, 1.0, 16000, 0.5);
    const slowed = timeStretchPcm(src, 0.5, true);
    const spedUp = timeStretchPcm(src, 2.0, true);

    expect(slowed.channels[0].length).toBeGreaterThanOrEqual(src.channels[0].length * 1.9);
    expect(slowed.channels[0].length).toBeLessThanOrEqual(src.channels[0].length * 2.1);

    expect(spedUp.channels[0].length).toBeGreaterThanOrEqual(src.channels[0].length * 0.45);
    expect(spedUp.channels[0].length).toBeLessThanOrEqual(src.channels[0].length * 0.55);

    // Pitch shift preserves original duration closely
    expect(semitonesToRatio(12)).toBeCloseTo(2.0, 5);
    expect(semitonesToRatio(-12)).toBeCloseTo(0.5, 5);
    const shifted = pitchShiftPcm(src, semitonesToRatio(5));
    expect(shifted.channels[0].length).toBe(src.channels[0].length);
  });

  it('snaps to zero crossings, detects & removes silence, and runs non-destructive PCM edits', () => {
    const wave = new Float32Array([-0.5, -0.2, 0.1, 0.6, 0.4, -0.3]);
    const zc = findNearestZeroCrossing(wave, 3, 5);
    expect(zc).toBe(2);

    // Construct tone (0.6s) + silence (0.8s) + tone (0.6s) = 2.0s
    const sr = 16000;
    const total = sr * 2;
    const ch = new Float32Array(total);
    for (let i = 0; i < sr * 0.6; i++) ch[i] = 0.6 * Math.sin((2 * Math.PI * 300 * i) / sr);
    for (let i = Math.round(sr * 1.4); i < total; i++) {
      ch[i] = 0.6 * Math.sin((2 * Math.PI * 300 * i) / sr);
    }
    const pcm: PcmBufferData = { sampleRate: sr, channels: [ch, new Float32Array(ch)] };

    const detected = detectSilenceRegions(pcm, -40, 0.4);
    expect(detected.length).toBe(1);
    expect(detected[0].startSec).toBeGreaterThan(0.5);
    expect(detected[0].endSec).toBeLessThan(1.5);

    const stripped = removeSilenceRegionsFromPcm(pcm, -40, 0.4, 0.04);
    expect(stripped.removedRegions).toBe(1);
    expect(getPcmDurationSec(stripped.pcm)).toBeLessThan(1.45);

    // Trim, cut, silence, reverse, duplicate, insert silence, fade
    const trimmed = trimPcmToRange(pcm, 0.1, 0.5, true);
    expect(getPcmDurationSec(trimmed)).toBeCloseTo(0.4, 1);

    const cut = cutPcmRange(pcm, 0.6, 1.4, true);
    expect(getPcmDurationSec(cut)).toBeLessThan(1.3);

    const silenced = silencePcmRange(pcm, 0.1, 0.4);
    expect(silenced.channels[0][Math.round(sr * 0.25)]).toBe(0);

    const dup = duplicatePcmRange(trimmed, 0.0, 0.2, 1);
    expect(getPcmDurationSec(dup)).toBeGreaterThan(getPcmDurationSec(trimmed) + 0.15);

    const inserted = insertSilenceInPcm(trimmed, 0.1, 0.5);
    expect(getPcmDurationSec(inserted)).toBeCloseTo(getPcmDurationSec(trimmed) + 0.5, 1);

    const rev = reversePcm(trimmed);
    expect(rev.channels[0][0]).toBeCloseTo(trimmed.channels[0][trimmed.channels[0].length - 1], 5);

    const faded = applyFadeCurvesToPcm(trimmed, 0.1, 0.1, 'scurve');
    expect(Math.abs(faded.channels[0][0])).toBeLessThan(0.001);
  });

  it('normalizes PCM to -1 dBFS peak and encodes valid 16-bit & 24-bit RIFF/WAVE headers', () => {
    const quiet = makeSinePcm(440, 0.25, 16000, 0.1);
    const norm = normalizePcm(quiet, 'peak', -1.0);
    const stats = measurePcmLoudness(norm);
    expect(stats.peakDb).toBeCloseTo(-1.0, 1);

    const wav16 = encodeWavBuffer(norm, 16);
    const view16 = new DataView(wav16);
    const riff16 = String.fromCharCode(
      view16.getUint8(0),
      view16.getUint8(1),
      view16.getUint8(2),
      view16.getUint8(3),
    );
    const wave16 = String.fromCharCode(
      view16.getUint8(8),
      view16.getUint8(9),
      view16.getUint8(10),
      view16.getUint8(11),
    );
    expect(riff16).toBe('RIFF');
    expect(wave16).toBe('WAVE');
    expect(view16.getUint16(34, true)).toBe(16);
    expect(wav16.byteLength).toBe(44 + norm.channels[0].length * 2 * 2);

    const wav24 = encodeWavBuffer(norm, 24);
    const view24 = new DataView(wav24);
    expect(view24.getUint16(34, true)).toBe(24);
    expect(wav24.byteLength).toBe(44 + norm.channels[0].length * 2 * 3);
  });

  it('caps Undo/Redo history cleanly at 30 steps and exposes all voice/master presets', () => {
    expect(VOICE_CHARACTER_PRESETS.length).toBeGreaterThanOrEqual(9);
    expect(MASTER_COMBO_PRESETS.length).toBeGreaterThanOrEqual(6);

    const basePcm = makeSinePcm(220, 0.1, 8000, 0.4);
    let stack: HistorySnapshot[] = [];
    let cursor = -1;
    for (let i = 0; i < 40; i++) {
      const params = createDefaultAudioEditParams();
      params.masterGainDb = i;
      const next = pushHistorySnapshot(stack, cursor, {
        pcm: basePcm,
        params,
        selection: null,
        markers: [],
      });
      stack = next.stack;
      cursor = next.cursor;
    }
    expect(stack.length).toBe(30);
    expect(cursor).toBe(29);
    expect(stack[0].params.masterGainDb).toBe(10);
    expect(stack[29].params.masterGainDb).toBe(39);
  });

  it('recommends Cloud Audio DSP for large/long/FLAC jobs and enforces Stealth Zero-Leakage', () => {
    expect(shouldSuggestCloudAudioDsp(null, 'flac').recommended).toBe(true);
    expect(
      shouldSuggestCloudAudioDsp(
        {
          name: 'podcast.mp3',
          sizeBytes: 35 * 1024 * 1024,
          mimeType: 'audio/mpeg',
          isVideoSource: false,
          originalSampleRate: 44100,
          originalChannels: 2,
          originalDurationSec: 400,
        },
        'mp3',
      ).recommended,
    ).toBe(true);
    expect(
      shouldSuggestCloudAudioDsp(
        {
          name: 'clip.wav',
          sizeBytes: 2 * 1024 * 1024,
          mimeType: 'audio/wav',
          isVideoSource: false,
          originalSampleRate: 44100,
          originalChannels: 2,
          originalDurationSec: 30,
        },
        'mp3',
      ).recommended,
    ).toBe(false);

    expect(generateAudioCloudJobId()).toMatch(/^au_[a-z0-9]+_[a-z0-9]+$/);
    expect(buildAudioCloudStreamUrl('/api/audio-cloud/download/au_123')).toContain('?inline=1');
    expect(getAudioCloudArabicLabel('cancelled', 0)).toContain('إلغاء');
    expect(sanitizeAudioCloudStage('معالجة الماسترينغ')).toBe('معالجة الماسترينغ');
    expect(sanitizeAudioCloudStage('GitHub Actions runner failed')).toBeNull();

    const audioEditDir = path.resolve(process.cwd(), 'src/features/audioEdit');
    const sourceFiles = listAllSourceFiles(audioEditDir);
    expect(sourceFiles.length).toBeGreaterThanOrEqual(10);

    const forbidden = [
      'GitHub Actions',
      'nl-audio-cdn',
      'Hugging Face',
      'huggingface.co',
      'Cloudflare Worker',
      'eval(',
      'new Function(',
    ];
    for (const filePath of sourceFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const term of forbidden) {
        expect(content.toLowerCase()).not.toContain(term.toLowerCase());
      }
    }
  });

  it('verifies /api/audio-cloud/* Worker endpoints and audioEdit Universal Vault registration', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc.includes('/api/audio-cloud/upload-asset')).toBe(true);
    expect(workerSrc.includes('/api/audio-cloud/dispatch')).toBe(true);
    expect(workerSrc.includes('handleAudioCloudStatus')).toBe(true);
    expect(workerSrc.includes('handleAudioCloudCancel')).toBe(true);
    expect(workerSrc.includes('handleAudioCloudDownload')).toBe(true);
    expect(workerSrc.includes('audio-cloud-render.yml')).toBe(true);
    expect(workerSrc.includes('"audioEdit"')).toBe(true);
  });
});
