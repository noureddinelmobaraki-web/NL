/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildMvsepParams,
  buildCleanvoiceConfig,
  buildAuphonicAlgorithms,
} from '../vocalRemoverClient';
import {
  buildVocalCacheKey,
  isolateVocalsWithCache,
  type VocalIsolationCacheRef,
} from '../../sub/vocalIsolationClient';
import { MOBILE_WHEEL_SLICES } from '../../mobileWheelHome/mobileWheelCatalog';
import { normalize } from '../../music/utils/search';

describe('MVSEP parameter builder', () => {
  it('maps output formats accurately (wav=1, mp3=0, flac=2)', () => {
    expect(buildMvsepParams('vocals_inst', 'wav').output_format).toBe('1');
    expect(buildMvsepParams('vocals_inst', 'mp3').output_format).toBe('0');
    expect(buildMvsepParams('vocals_inst', 'flac').output_format).toBe('2');
  });

  it('builds verified sep_type, add_opt1, and add_opt2 for all 8 modes', () => {
    expect(buildMvsepParams('vocals_inst', 'wav')).toEqual({
      sep_type: '40',
      add_opt1: '81',
      add_opt2: '2',
      output_format: '1',
    });

    expect(buildMvsepParams('vocals_inst', 'wav', { modelVariant: '171' })).toEqual({
      sep_type: '40',
      add_opt1: '171',
      add_opt2: '2',
      output_format: '1',
    });

    expect(
      buildMvsepParams('vocals_inst', 'wav', { modelVariant: '143', overlapQuality: 'hq' }),
    ).toEqual({
      sep_type: '40',
      add_opt1: '143',
      add_opt2: '8',
      output_format: '1',
    });

    expect(buildMvsepParams('vocals_inst_mel', 'flac', { overlapQuality: 'hq' })).toEqual({
      sep_type: '48',
      add_opt1: '4',
      add_opt2: '8',
      output_format: '2',
    });

    expect(buildMvsepParams('stems_4', 'wav')).toEqual({
      sep_type: '20',
      add_opt1: '0',
      output_format: '1',
    });

    expect(buildMvsepParams('stems_4', 'wav', { stems4Engine: 'htdemucs' })).toEqual({
      sep_type: '20',
      add_opt1: '1',
      output_format: '1',
    });

    expect(buildMvsepParams('stems_4', 'wav', { stems4Engine: 'sc_former' })).toEqual({
      sep_type: '150',
      output_format: '1',
    });

    expect(buildMvsepParams('stems_6', 'wav')).toEqual({
      sep_type: '63',
      output_format: '1',
    });

    expect(buildMvsepParams('stems_6', 'wav', { stems6Engine: 'htdemucs_6s' })).toEqual({
      sep_type: '20',
      add_opt1: '2',
      output_format: '1',
    });

    expect(buildMvsepParams('karaoke', 'wav')).toEqual({
      sep_type: '49',
      add_opt1: '8',
      add_opt2: '0',
      output_format: '1',
    });

    expect(buildMvsepParams('karaoke', 'wav', { extractVocalsFirst: true })).toEqual({
      sep_type: '49',
      add_opt1: '8',
      add_opt2: '1',
      output_format: '1',
    });

    // Dereverb defaults to extractVocalsFirst (add_opt2: '0'), and '1' when disabled
    expect(buildMvsepParams('dereverb', 'wav')).toEqual({
      sep_type: '22',
      add_opt1: '7',
      add_opt2: '0',
      output_format: '1',
    });

    expect(buildMvsepParams('dereverb', 'wav', { extractVocalsFirst: false })).toEqual({
      sep_type: '22',
      add_opt1: '7',
      add_opt2: '1',
      output_format: '1',
    });

    expect(buildMvsepParams('denoise', 'mp3')).toEqual({
      sep_type: '47',
      add_opt1: '0',
      output_format: '0',
    });

    expect(buildMvsepParams('apollo', 'wav')).toEqual({
      sep_type: '51',
      add_opt1: '3',
      output_format: '1',
    });
  });
});

describe('Cleanvoice v2 config builder', () => {
  it('enforces stutters key, explicit boolean remove_noise, and omits deprecated autoeq', () => {
    const cfgDefault = buildCleanvoiceConfig('wav');
    expect('stutters' in cfgDefault).toBe(true);
    expect('stuttering' in cfgDefault).toBe(false);
    expect('autoeq' in cfgDefault).toBe(false);
    expect(cfgDefault.remove_noise).toBe(true);
    expect(cfgDefault.export_format).toBe('wav');
    expect(cfgDefault.target_lufs).toBe(-16);

    const cfgCustom = buildCleanvoiceConfig('mp3', {
      remove_noise: false,
      stutters: false,
      target_lufs: -14,
      breath: false,
    });
    expect(cfgCustom.remove_noise).toBe(false);
    expect(cfgCustom.stutters).toBe(false);
    expect('stuttering' in cfgCustom).toBe(false);
    expect('autoeq' in cfgCustom).toBe(false);
    expect(cfgCustom.export_format).toBe('mp3');
    expect(cfgCustom.target_lufs).toBe(-14);
    expect(cfgCustom.breath).toBe(false);
  });
});

describe('Auphonic algorithms builder', () => {
  it('uses deverbamount (never dereverb) only when denoise is true with compatible denoisemethod', () => {
    for (const method of ['dynamic', 'speech_isolation', 'static'] as const) {
      const alg = buildAuphonicAlgorithms({
        denoise: true,
        denoisemethod: method,
        deverbamount: 65,
      });
      expect('dereverb' in alg).toBe(false);
      expect(alg.deverbamount).toBe(65);
    }

    const classicAlg = buildAuphonicAlgorithms({
      denoise: true,
      denoisemethod: 'classic',
      deverbamount: 80,
    });
    expect('dereverb' in classicAlg).toBe(false);
    expect('deverbamount' in classicAlg).toBe(false);

    const disabledDenoiseAlg = buildAuphonicAlgorithms({
      denoise: false,
      denoisemethod: 'dynamic',
      deverbamount: 80,
    });
    expect('dereverb' in disabledDenoiseAlg).toBe(false);
    expect('deverbamount' in disabledDenoiseAlg).toBe(false);
  });
});

describe('World Wheel placement & Arabic/English search discoverability', () => {
  it('places vocal-remover in AI Studio directly between voice-cloning and txt-to-audio (8 items)', () => {
    const aiSlice = MOBILE_WHEEL_SLICES.find((s) => s.id === 'ai');
    expect(aiSlice).toBeDefined();
    expect(aiSlice!.items).toHaveLength(8);

    const ids = aiSlice!.items.map((item) => item.id);
    const voiceIdx = ids.indexOf('voice-cloning');
    const vocalIdx = ids.indexOf('vocal-remover');
    const txtAudioIdx = ids.indexOf('txt-to-audio');

    expect(voiceIdx).toBeGreaterThanOrEqual(0);
    expect(vocalIdx).toBe(voiceIdx + 1);
    expect(txtAudioIdx).toBe(vocalIdx + 1);
  });

  it('matches Arabic and English vocal remover queries via normalized search', () => {
    const aiSlice = MOBILE_WHEEL_SLICES.find((s) => s.id === 'ai')!;
    const item = aiSlice.items.find((i) => i.id === 'vocal-remover')!;
    const haystack = normalize(
      [item.label, item.sub, ...(item.keywords ?? [])].join(' '),
    );

    const queries = [
      'فصل الصوت',
      'فصل اللحن',
      'ديموكس',
      'كاريوكي',
      'إزالة الضوضاء',
      'ماسترينغ',
      'Demucs',
      'RoFormer',
    ];

    for (const q of queries) {
      expect(haystack).toContain(normalize(q));
    }
  });
});

describe('/sub pre-transcription vocal isolation cache & abort handling', () => {
  it('caches isolated vocals per file key and re-runs only when file changes', async () => {
    const fileA = new File(['abc'], 'song.mp3', { type: 'audio/mpeg', lastModified: 1000 });
    const fileB = new File(['abcdef'], 'song2.mp3', { type: 'audio/mpeg', lastModified: 2000 });
    const cacheRef: VocalIsolationCacheRef = { current: null };

    const isolatedA = new File(['v1'], 'song_vocals_isolated.mp3', { type: 'audio/mpeg' });
    const isolatedB = new File(['v2'], 'song2_vocals_isolated.mp3', { type: 'audio/mpeg' });

    const isolateFn = vi
      .fn()
      .mockResolvedValueOnce(isolatedA)
      .mockResolvedValueOnce(isolatedB);

    const first = await isolateVocalsWithCache({ file: fileA, cacheRef, isolateFn });
    expect(first).toBe(isolatedA);
    expect(isolateFn).toHaveBeenCalledTimes(1);
    expect(cacheRef.current?.key).toBe(buildVocalCacheKey(fileA));

    // Same file reuses cache without calling isolateFn again
    const second = await isolateVocalsWithCache({ file: fileA, cacheRef, isolateFn });
    expect(second).toBe(isolatedA);
    expect(isolateFn).toHaveBeenCalledTimes(1);

    // Different file triggers a new isolation run
    const third = await isolateVocalsWithCache({ file: fileB, cacheRef, isolateFn });
    expect(third).toBe(isolatedB);
    expect(isolateFn).toHaveBeenCalledTimes(2);
  });

  it('rejects immediately with AbortError when signal is already aborted', async () => {
    const file = new File(['abc'], 'track.wav', { type: 'audio/wav', lastModified: 100 });
    const cacheRef: VocalIsolationCacheRef = { current: null };
    const controller = new AbortController();
    controller.abort();

    const isolateFn = vi.fn();
    await expect(
      isolateVocalsWithCache({
        file,
        cacheRef,
        signal: controller.signal,
        isolateFn,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(isolateFn).not.toHaveBeenCalled();
  });
});

describe('Zero Unicode emojis compliance across Vocal Remover studio files', () => {
  it('contains zero Unicode emojis in UI components, spirit card, and Win95 stylesheet', () => {
    const root = process.cwd();
    const filesToCheck = [
      'src/features/vocalRemover/VocalRemoverPage.tsx',
      'src/features/vocalRemover/components/Win95StemMixer.tsx',
      'src/features/vocalRemover/styles/vocalRemoverWin95.css',
      'src/features/mobileWheelHome/spiritCards/cards/ai/VocalRemoverCard.tsx',
    ];
    const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(root, rel), 'utf8');
      expect(emojiRe.test(content), `Unexpected Unicode emoji found in ${rel}`).toBe(false);
    }
  });
});
