import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_DEEPGRAM_FLUX_VOICE,
  DEFAULT_FLUX_SETTINGS,
  EXTENDED_VOICE_ID_RE,
  FLUX_EXPRESSIVITY_OPTIONS,
  FLUX_PAUSE_TAGS,
  OFFICIAL_TTS_VOICES,
  TTS_ACOUSTIC_TAGS,
  TTS_DRAFT_STORAGE_KEY,
  TTS_STYLE_PRESETS,
  TTS_TEST_SCRIPTS,
  getDeepgramVoiceLangCode,
  isDeepgramVoiceId,
  loadTtsDraft,
  normalizeFluxSettings,
} from '../ttsConstants';
import { fetchExtendedVoiceCatalog, synthesizeStudioTts } from '../ttsClient';

interface WorkerFluxHelpers {
  prepareDeepgramFluxText: (
    rawText: string,
    modelId?: string,
  ) => { text: string; hasPauseMarkers: boolean };
  sanitizeDeepgramFluxParams: (params?: {
    speed?: number;
    expressivity?: number;
    normalizeVolume?: boolean;
    hasPauseMarkers?: boolean;
  }) => { speed: number; expressivity: number; normalizeVolume: boolean };
}

let worker: WorkerFluxHelpers;

beforeAll(async () => {
  const workerFilePath = path.resolve(process.cwd(), 'cloudflare/worker.js');
  const rawSource = await readFile(workerFilePath, 'utf8');
  const runnableSource = rawSource.replace(
    /import\s*\{\s*connect\s*\}\s*from\s*["']cloudflare:sockets["'];?/,
    'const connect = () => { throw new Error("cloudflare:sockets stub"); };',
  );
  const dataUrl = `data:text/javascript;base64,${Buffer.from(runnableSource, 'utf8').toString('base64')}`;
  worker = (await import(/* @vite-ignore */ dataUrl)) as WorkerFluxHelpers;
});

function createMinimalWavBytes(pcmLength = 400): Uint8Array<ArrayBuffer> {
  const totalSize = 44 + pcmLength;
  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, totalSize - 8, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 24000, true); // sample rate
  view.setUint32(28, 24000 * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, pcmLength, true);
  return new Uint8Array(buf);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Deepgram Flux TTS — Constants, Draft Compatibility & Voice IDs', () => {
  it('preserves existing studio catalog counts without regressions', () => {
    expect(OFFICIAL_TTS_VOICES).toHaveLength(35);
    expect(TTS_STYLE_PRESETS).toHaveLength(7);
    expect(TTS_TEST_SCRIPTS).toHaveLength(5);
    expect(TTS_ACOUSTIC_TAGS).toHaveLength(7);
    expect(FLUX_EXPRESSIVITY_OPTIONS).toHaveLength(5);
    expect(FLUX_PAUSE_TAGS).toHaveLength(5);
  });

  it('recognizes Deepgram Flux voice IDs and extracts trailing language codes', () => {
    expect(DEFAULT_DEEPGRAM_FLUX_VOICE).toBe('deepgram_flux-hannah-en');
    expect(isDeepgramVoiceId('deepgram_flux-hannah-en')).toBe(true);
    expect(isDeepgramVoiceId('deepgram_flux-yasmine-fr')).toBe(true);
    expect(isDeepgramVoiceId('Charon')).toBe(false);
    expect(isDeepgramVoiceId('speechify_george')).toBe(false);

    expect(getDeepgramVoiceLangCode('deepgram_flux-hannah-en')).toBe('en');
    expect(getDeepgramVoiceLangCode('deepgram_flux-yasmine-fr')).toBe('fr');
    expect(getDeepgramVoiceLangCode('deepgram_flux-benjamin-de')).toBe('de');
    expect(getDeepgramVoiceLangCode('Charon')).toBeNull();

    expect(EXTENDED_VOICE_ID_RE.test('deepgram_flux-hannah-en')).toBe(true);
    expect(EXTENDED_VOICE_ID_RE.test('deepgram_flux-yasmine-fr')).toBe(true);
    expect(EXTENDED_VOICE_ID_RE.test('deepgram_flux-benjamin-de')).toBe(true);
  });

  it('quantizes and clamps DeepgramFluxSettings accurately', () => {
    expect(normalizeFluxSettings(undefined)).toEqual(DEFAULT_FLUX_SETTINGS);
    expect(
      normalizeFluxSettings({ speed: 1.13, expressivity: 5 as never, normalizeVolume: false }),
    ).toEqual({
      speed: 1.15,
      expressivity: 2,
      normalizeVolume: false,
    });
    expect(normalizeFluxSettings({ speed: 0.2, expressivity: -9 as never })).toEqual({
      speed: 0.5,
      expressivity: -2,
      normalizeVolume: true,
    });
  });

  it('loads legacy localStorage drafts without fluxSettings gracefully', () => {
    const store = new Map<string, string>();
    store.set(
      TTS_DRAFT_STORAGE_KEY,
      JSON.stringify({
        mode: 'single',
        model: 'gemini-3.8-flash-tts',
        voice: 'Charon',
        script: 'Legacy saved script',
      }),
    );

    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      },
    });

    try {
      const loaded = loadTtsDraft();
      expect(loaded?.model).toBe('gemini-3.8-flash-tts');
      expect(loaded?.voice).toBe('Charon');
      expect(loaded?.fluxSettings).toBeUndefined();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: prevWindow,
      });
    }
  });
});

describe('Deepgram Flux TTS — Cloudflare Worker Pure Helpers', () => {
  it('strips Gemini inline tags and normalizes English batch pause markers cleanly', () => {
    const raw =
      'Hello <breath> world <short pause> Next {pause:730ms} {pause:1.5s} Wait {pause:100ms} Long {pause:9s} <laugh> Done';
    const result = worker.prepareDeepgramFluxText(raw, 'flux-hannah-en');

    expect(result.hasPauseMarkers).toBe(true);
    expect(result.text).not.toContain('<breath>');
    expect(result.text).not.toContain('<laugh>');
    expect(result.text).toContain('{pause:600ms}');
    // Adjacent pauses ({pause:730ms} {pause:1.5s}) collapse to first snapped marker {pause:700ms}
    expect(result.text).toContain('Next {pause:700ms} Wait {pause:500ms} Long {pause:3000ms} Done');
  });

  it('caps English pause markers at 8 per request and converts 9th+ to ellipsis', () => {
    const parts: string[] = [];
    for (let i = 1; i <= 11; i += 1) {
      parts.push(`Word${i} {pause:500ms}`);
    }
    const result = worker.prepareDeepgramFluxText(parts.join(' '), 'flux-hannah-en');
    const matches = result.text.match(/\{pause:\d+ms\}/g) || [];
    expect(matches).toHaveLength(8);
    expect(result.text).toContain('...');
  });

  it('converts pause markers to ellipsis on non-English Flux voices', () => {
    const raw = 'Bonjour <short pause> tout le monde {pause:1200ms} merci <sigh>!';
    const result = worker.prepareDeepgramFluxText(raw, 'flux-yasmine-fr');

    expect(result.hasPauseMarkers).toBe(false);
    expect(result.text).not.toContain('{pause:');
    expect(result.text).not.toContain('<sigh>');
    expect(result.text).toContain('...');
  });

  it('quantizes speed to 0.05 steps, caps speed at 1.15 when pauses exist, and clamps expressivity', () => {
    expect(
      worker.sanitizeDeepgramFluxParams({
        speed: 1.37,
        expressivity: 1,
        normalizeVolume: true,
        hasPauseMarkers: false,
      }),
    ).toEqual({
      speed: 1.35,
      expressivity: 1,
      normalizeVolume: true,
    });

    expect(
      worker.sanitizeDeepgramFluxParams({
        speed: 1.4,
        expressivity: 4,
        normalizeVolume: false,
        hasPauseMarkers: true,
      }),
    ).toEqual({
      speed: 1.15,
      expressivity: 2,
      normalizeVolume: false,
    });
  });
});

describe('Deepgram Flux TTS — Frontend Client (ttsClient.ts)', () => {
  it('parses deepgramEnabled flag from GET /studio/tts/voices', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          deepgramEnabled: true,
          speechifyEnabled: false,
          voices: [
            {
              id: 'deepgram_flux-hannah-en',
              name: 'Hannah — Flux HD',
              languageCode: 'en-US',
              accent: 'English',
              gender: 'female',
              pitch: 'medium',
              description: 'Natural US voice',
              contexts: ['Conversational'],
              provider: 'deepgram',
              badge: 'Flux HD',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await fetchExtendedVoiceCatalog({ provider: 'deepgram' });
    expect(res.deepgramEnabled).toBe(true);
    expect(res.voices).toHaveLength(1);
    expect(res.voices[0].id).toBe('deepgram_flux-hannah-en');
  });

  it('forwards Flux controls and skips Gemini auto-breath tags in single-speaker mode', async () => {
    const capturedBodies: Array<Record<string, unknown>> = [];
    const wavBytes = createMinimalWavBytes(320);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      if (init?.body && typeof init.body === 'string') {
        capturedBodies.push(JSON.parse(init.body));
      }
      return new Response(wavBytes, {
        status: 200,
        headers: {
          'Content-Type': 'audio/wav',
          'X-TTS-Model': 'deepgram:flux-hannah-en',
        },
      });
    });

    const result = await synthesizeStudioTts({
      mode: 'single',
      model: 'deepgram-flux-v2',
      voice: 'deepgram_flux-hannah-en',
      stylePrompt: 'ignored for flux',
      script: 'First line of script.\nSecond line of script.',
      autoInsertTags: true,
      speakers: [],
      turns: [],
      fluxSettings: { speed: 1.1, expressivity: 1, normalizeVolume: false },
    });

    expect(result.model).toBe('deepgram:flux-hannah-en');
    expect(capturedBodies).toHaveLength(1);
    expect(capturedBodies[0]).toMatchObject({
      mode: 'single',
      model: 'deepgram-flux-v2',
      voice: 'deepgram_flux-hannah-en',
      speed: 1.1,
      expressivity: 1,
      normalizeVolume: false,
    });
    expect(String(capturedBodies[0].text)).not.toContain('<breath>');
    expect(String(capturedBodies[0].text)).not.toContain('<short pause>');
  });

  it('synthesizes multi-speaker dialogues containing Flux speakers sequentially and stitches WAVs', async () => {
    const capturedBodies: Array<Record<string, unknown>> = [];
    const wavBytes = createMinimalWavBytes(320);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      if (init?.body && typeof init.body === 'string') {
        capturedBodies.push(JSON.parse(init.body));
      }
      return new Response(wavBytes, {
        status: 200,
        headers: {
          'Content-Type': 'audio/wav',
          'X-TTS-Model': 'deepgram:flux-hannah-en',
        },
      });
    });

    const result = await synthesizeStudioTts({
      mode: 'multi',
      model: 'deepgram-flux-v2',
      voice: 'deepgram_flux-hannah-en',
      stylePrompt: 'Warm broadcast style',
      script: '',
      autoInsertTags: false,
      speakers: [
        { id: 'sp-1', name: 'Hannah', voice: 'deepgram_flux-hannah-en' },
        { id: 'sp-2', name: 'Charon', voice: 'Charon' },
      ],
      turns: [
        { id: 't-1', speaker: 'Hannah', text: 'Welcome to the show.' },
        { id: 't-2', speaker: 'Charon', text: 'Glad to be here today.' },
      ],
      fluxSettings: { speed: 1.05, expressivity: 2, normalizeVolume: true },
    });

    expect(result.chunksCount).toBe(2);
    expect(capturedBodies).toHaveLength(2);
    expect(capturedBodies[0]).toMatchObject({
      mode: 'single',
      model: 'deepgram-flux-v2',
      voice: 'deepgram_flux-hannah-en',
      speed: 1.05,
      expressivity: 2,
      normalizeVolume: true,
    });
    expect(capturedBodies[1]).toMatchObject({
      mode: 'single',
      model: 'gemini-3.8-flash-tts',
      voice: 'Charon',
      style: 'Warm broadcast style',
    });
    // Stitched WAV should be larger than a single 364-byte chunk
    expect(result.wavBlob.size).toBeGreaterThan(wavBytes.byteLength);
  });
});
