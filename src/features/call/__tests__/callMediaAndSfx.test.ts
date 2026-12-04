/**
 * @vitest-environment jsdom
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NL_CALL_VOICE_ADDON } from '../../../config/nlPersona';
import {
  resolveCallMediaContent,
  resetCallMediaCatalogCaches,
} from '../callMediaCatalog';
import {
  ORB_DUCKED_VOLUME,
  ORB_FULL_LISTEN_VOLUME,
  ORB_IDLE_VOLUME,
  computeOrbDuckTargetVolume,
} from '../callOrbAudioController';
import { useCallSessionStore } from '../callSessionStore';
import { buildLiveSetupPayload } from '../callTypes';
import { GeminiLiveCallClient } from '../geminiLiveClient';
import { CALL_SFX_CATALOG, CALL_SFX_IDS } from '../sfxCatalog';
import {
  CALL_SFX_LIGHT_COOLDOWN_MS,
  CALL_SFX_STANDARD_COOLDOWN_MS,
  playCallSfx,
  resetCallSfxSession,
  stopActiveSfx,
} from '../sfxPlayer';

describe('22 Contextual Sound Effects: Relocation, Catalog & Anti-Spam Guards', () => {
  beforeEach(() => {
    resetCallSfxSession();
    useCallSessionStore.setState({
      phase: 'listening',
      viewMode: 'full',
      activeMedia: null,
      fullListenMode: false,
    });
  });

  it('places all 22 .opus files under public/sfx/ with zero duplicates remaining in public/ root', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    const sfxDir = path.resolve(publicDir, 'sfx');

    expect(fs.existsSync(sfxDir)).toBe(true);

    const rootOpus = fs
      .readdirSync(publicDir)
      .filter((name) => name.toLowerCase().endsWith('.opus'));
    expect(rootOpus).toEqual([]);

    const sfxOpus = fs
      .readdirSync(sfxDir)
      .filter((name) => name.toLowerCase().endsWith('.opus'));
    expect(sfxOpus).toHaveLength(22);

    expect(CALL_SFX_CATALOG).toHaveLength(22);
    expect(new Set(CALL_SFX_IDS).size).toBe(22);

    for (const entry of CALL_SFX_CATALOG) {
      expect(entry.file.startsWith('/sfx/')).toBe(true);
      const rel = entry.file.replace(/^\/+/, '');
      expect(fs.existsSync(path.resolve(publicDir, rel))).toBe(true);
      expect(entry.maxPlaySec).toBeGreaterThan(0);
      expect(entry.maxPlaySec).toBeLessThanOrEqual(entry.durationSec);
      expect(typeof entry.alreadyExpressed).toBe('string');
      expect(entry.alreadyExpressed.trim().length).toBeGreaterThan(10);
    }
  });

  it('enforces turn-1 greeting exemption, anti-repeat, 8s/22s cooldowns, and active media suppression', async () => {
    const t0 = 1_000_000;

    // Unknown ID rejected
    const bad = await playCallSfx('nonexistent_sfx', { now: t0, dryRun: true });
    expect(bad).toEqual({ ok: false, id: undefined, skippedReason: 'unknown_id' });

    // Turn 1 opening_greeting allowed immediately and returns alreadyExpressed + durationSec
    const greet = await playCallSfx('opening_greeting', { now: t0, dryRun: true });
    expect(greet).toMatchObject({
      ok: true,
      id: 'opening_greeting',
      durationSec: 3.0,
    });
    expect(greet.alreadyExpressed).toContain('Salam Alaykum');

    // Consecutive duplicate strictly blocked even well after cooldown
    const dup = await playCallSfx('opening_greeting', { now: t0 + 60_000, dryRun: true });
    expect(dup).toEqual({
      ok: false,
      id: 'opening_greeting',
      skippedReason: 'duplicate_consecutive',
    });

    // Light reaction blocked before 8s, allowed at >= 8s
    const tooSoonLight = await playCallSfx('anime_ahh', {
      now: t0 + CALL_SFX_LIGHT_COOLDOWN_MS - 100,
      dryRun: true,
    });
    expect(tooSoonLight).toEqual({
      ok: false,
      id: 'anime_ahh',
      skippedReason: 'cooldown_active',
    });

    const okLight = await playCallSfx('anime_ahh', {
      now: t0 + CALL_SFX_LIGHT_COOLDOWN_MS,
      dryRun: true,
    });
    expect(okLight).toMatchObject({ ok: true, id: 'anime_ahh', durationSec: 0.9 });
    expect(okLight.alreadyExpressed).toBeTruthy();

    // Standard SFX blocked before 22s, allowed at >= 22s
    const t1 = t0 + CALL_SFX_LIGHT_COOLDOWN_MS;
    const tooSoonStd = await playCallSfx('liar_catch', {
      now: t1 + CALL_SFX_STANDARD_COOLDOWN_MS - 500,
      dryRun: true,
    });
    expect(tooSoonStd).toEqual({
      ok: false,
      id: 'liar_catch',
      skippedReason: 'cooldown_active',
    });

    const okStd = await playCallSfx('liar_catch', {
      now: t1 + CALL_SFX_STANDARD_COOLDOWN_MS,
      dryRun: true,
    });
    expect(okStd).toMatchObject({ ok: true, id: 'liar_catch', durationSec: 6.1 });
    expect(okStd.alreadyExpressed).toBeTruthy();

    // Active audio or video media blocks SFX cleanly
    const t2 = t1 + CALL_SFX_STANDARD_COOLDOWN_MS + 30_000;
    useCallSessionStore.setState({
      activeMedia: {
        kind: 'audio',
        url: 'https://example.com/track.m4a',
        title: 'Track',
      },
    });
    const blockedByAudio = await playCallSfx('cat_meow', { now: t2, dryRun: true });
    expect(blockedByAudio).toEqual({
      ok: false,
      id: 'cat_meow',
      skippedReason: 'active_media_playing',
    });

    useCallSessionStore.setState({
      activeMedia: {
        kind: 'video',
        url: 'https://example.com/clip.mp4',
        streamType: 'mp4',
      },
    });
    const blockedByVideo = await playCallSfx('cat_meow', { now: t2, dryRun: true });
    expect(blockedByVideo).toEqual({
      ok: false,
      id: 'cat_meow',
      skippedReason: 'active_media_playing',
    });

    // Poetry / art overlays do NOT block SFX
    useCallSessionStore.setState({
      activeMedia: {
        kind: 'poetry',
        verses: 'بيت شعر',
        poet: 'المتنبي',
      },
    });
    const allowedOverPoetry = await playCallSfx('cat_meow', { now: t2, dryRun: true });
    expect(allowedOverPoetry).toMatchObject({ ok: true, id: 'cat_meow', durationSec: 1.9 });
    expect(allowedOverPoetry.alreadyExpressed).toBeTruthy();
  });

  it('awaits playback completion and resolves immediately if interrupted by stopActiveSfx()', async () => {
    const origAudioCtx = globalThis.AudioContext;
    const origAudio = globalThis.Audio;

    let audioInstance: {
      onended: (() => void) | null;
      onerror: (() => void) | null;
      volume: number;
      currentTime: number;
      preload: string;
      setAttribute: () => void;
      removeAttribute: () => void;
      pause: () => void;
      play: () => Promise<void>;
    } | null = null;

    class MockHtmlAudio {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      volume = 1;
      currentTime = 0;
      preload = 'auto';
      setAttribute() {}
      removeAttribute() {}
      pause() {}
      play() {
        return Promise.resolve();
      }
      constructor() {
        audioInstance = this;
      }
    }

    try {
      // Force HTMLAudio fallback path cleanly in jsdom
      (globalThis as unknown as { AudioContext?: unknown }).AudioContext = undefined;
      globalThis.Audio = MockHtmlAudio as unknown as typeof Audio;

      let resolved = false;
      const playPromise = playCallSfx('opening_greeting', { now: 2_000_000 }).then((r) => {
        resolved = true;
        return r;
      });

      await new Promise((r) => setTimeout(r, 15));
      expect(audioInstance).not.toBeNull();
      // Must NOT resolve before audio finishes or is interrupted
      expect(resolved).toBe(false);

      // Interrupt via stopActiveSfx() -> resolves immediately without hanging
      stopActiveSfx();
      const res = await playPromise;
      expect(resolved).toBe(true);
      expect(res.ok).toBe(true);
      expect(res.id).toBe('opening_greeting');
      expect(res.alreadyExpressed).toContain('Salam Alaykum');
    } finally {
      globalThis.AudioContext = origAudioCtx;
      globalThis.Audio = origAudio;
    }
  });

  it('resolves via safety timeout if HTMLAudio.play() stalls indefinitely so Live never hangs', async () => {
    const origAudioCtx = globalThis.AudioContext;
    const origAudio = globalThis.Audio;

    class HangingMockHtmlAudio {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      volume = 1;
      currentTime = 0;
      preload = 'auto';
      setAttribute() {}
      removeAttribute() {}
      pause() {}
      play() {
        return new Promise<void>(() => {
          // Intentionally never resolves (simulates stalled mobile autoplay/buffering)
        });
      }
    }

    vi.useFakeTimers();
    try {
      (globalThis as unknown as { AudioContext?: unknown }).AudioContext = undefined;
      globalThis.Audio = HangingMockHtmlAudio as unknown as typeof Audio;

      const playPromise = playCallSfx('anime_ahh', { now: 3_000_000 });
      // anime_ahh maxPlaySec is 0.9s + 1.5s safety buffer = 2.4s
      await vi.advanceTimersByTimeAsync(2_500);

      const res = await playPromise;
      expect(res.ok).toBe(false);
      expect(res.id).toBe('anime_ahh');
      expect(res.skippedReason).toBe('playback_failed');
    } finally {
      vi.useRealTimers();
      globalThis.AudioContext = origAudioCtx;
      globalThis.Audio = origAudio;
    }
  });
});

describe('Gemini Live Tool Declarations, Blocking Synchronous SFX & Pro Persona Sync', () => {
  it('declares control_nl_site and present_nl_content as NON_BLOCKING while play_sound_effect is synchronous (blocking)', () => {
    const { setup } = buildLiveSetupPayload({
      model: 'gemini-3.8-live',
      thinkingLevel: 'MEDIUM',
      googleSearch: false,
      voiceName: 'Zephyr',
    });

    const tools = setup.tools as Array<{ functionDeclarations?: Array<Record<string, unknown>> }>;
    expect(tools).toHaveLength(1);
    const decls = tools[0].functionDeclarations ?? [];
    const byName = Object.fromEntries(decls.map((d) => [String(d.name), d]));

    expect(byName.get_nl_site_info?.behavior).toBe('NON_BLOCKING');
    expect(byName.control_nl_site?.behavior).toBe('NON_BLOCKING');
    expect(byName.present_nl_content?.behavior).toBe('NON_BLOCKING');
    // play_sound_effect MUST be blocking (no NON_BLOCKING) for zero-overlap synchronous audio
    expect(byName.play_sound_effect?.behavior).toBeUndefined();

    const mediaParams = byName.present_nl_content?.parameters as {
      properties: { mediaType: { enum: string[] } };
      required: string[];
    };
    expect(mediaParams.properties.mediaType.enum).toEqual([
      'my_song',
      'music_song',
      'poem',
      'art',
      'x_video',
      'close',
    ]);
    expect(mediaParams.properties.mediaType.enum).not.toContain('movie');
    expect(mediaParams.required).toEqual(['mediaType']);

    const sfxParams = byName.play_sound_effect?.parameters as {
      properties: { id: { enum: string[] } };
      required: string[];
    };
    expect(sfxParams.properties.id.enum).toEqual([...CALL_SFX_IDS]);
    expect(sfxParams.required).toEqual(['id']);
  });

  it('documents Pro Presentation Rules (strict ban on bubble mentions), Cinema Server 7 workflow, and all 22 SFX IDs in NL_CALL_VOICE_ADDON', () => {
    expect(NL_CALL_VOICE_ADDON).toContain('present_nl_content');
    expect(NL_CALL_VOICE_ADDON).toContain('play_sound_effect');
    expect(NL_CALL_VOICE_ADDON).toContain('cinema');
    expect(NL_CALL_VOICE_ADDON).toContain('أسلوب التقديم الاحترافي');
    expect(NL_CALL_VOICE_ADDON).toContain('لا تذكر أبدًا كلمة «الفقاعة»');
    expect(NL_CALL_VOICE_ADDON).not.toContain('الفقاعة المتحوّلة');
    expect(NL_CALL_VOICE_ADDON).not.toContain('وسط الفقاعة');
    for (const id of CALL_SFX_IDS) {
      expect(NL_CALL_VOICE_ADDON).toContain(id);
    }
  });

  it('dispatches play_sound_effect as a blocking toolResponse (no SILENT scheduling) and present_nl_content with WHEN_IDLE', async () => {
    const sentFrames: Array<Record<string, unknown>> = [];

    class MockLiveWs {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      readyState = MockLiveWs.CONNECTING;
      onopen: (() => void) | null = null;
      onmessage: ((ev: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: ((ev: { code: number; reason: string }) => void) | null = null;

      constructor() {
        queueMicrotask(() => {
          this.readyState = MockLiveWs.OPEN;
          this.onopen?.();
        });
      }

      send(raw: string) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        sentFrames.push(parsed);
        if (parsed.setup) {
          queueMicrotask(() => {
            this.onmessage?.({ data: JSON.stringify({ setupComplete: {} }) });
            this.onmessage?.({
              data: JSON.stringify({
                toolCall: {
                  functionCalls: [
                    { id: 'fc_sfx', name: 'play_sound_effect', args: { id: 'anime_ahh' } },
                    { id: 'fc_media', name: 'present_nl_content', args: { mediaType: 'poem' } },
                  ],
                },
              }),
            });
          });
        }
      }

      close() {
        this.readyState = MockLiveWs.CLOSED;
      }
    }

    const origWs = globalThis.WebSocket;
    const origFetch = globalThis.fetch;
    const origAudioCtx = globalThis.AudioContext;
    const origMediaDevices = navigator.mediaDevices;

    class SimpleAudioCtx {
      sampleRate = 16000;
      state = 'running';
      currentTime = 0;
      destination = {};
      resume = async () => {};
      close = async () => {};
      createMediaStreamSource = () => ({ connect: () => {}, disconnect: () => {} });
      createAnalyser = () => ({
        fftSize: 256,
        frequencyBinCount: 128,
        smoothingTimeConstant: 0.75,
        connect: () => {},
        disconnect: () => {},
        getByteTimeDomainData: () => {},
        getByteFrequencyData: () => {},
      });
      createScriptProcessor = () => ({ connect: () => {}, disconnect: () => {}, onaudioprocess: null });
      createGain = () => ({ gain: { value: 0 }, connect: () => {}, disconnect: () => {} });
    }

    try {
      globalThis.WebSocket = MockLiveWs as unknown as typeof WebSocket;
      globalThis.AudioContext = SimpleAudioCtx as unknown as typeof AudioContext;
      globalThis.fetch = (async () =>
        ({
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            wsUrl: 'wss://generativelanguage.googleapis.com/ws/sfx-media-test',
            relayWsUrl: 'wss://worker.example/studio/live/ws',
          }),
        }) as Response) as typeof fetch;

      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: async () => ({
            getAudioTracks: () => [{ enabled: true, stop: () => {} }],
            getTracks: () => [{ enabled: true, stop: () => {} }],
          }),
        },
      });

      const client = new GeminiLiveCallClient(
        {
          model: 'gemini-3.8-live',
          thinkingLevel: 'MEDIUM',
          googleSearch: false,
          voiceName: 'Zephyr',
          showCaptions: false,
        },
        {
          onPlaySfxCall: async (args) => ({
            ok: true,
            id: args.id,
            played: args.id,
            durationSec: 0.9,
            alreadyExpressed: 'Already voiced the "Ahhh!" realization.',
          }),
          onPresentMediaCall: async () => ({
            ok: true,
            presented: 'poem',
            verses: 'عَلى قَدرِ أَهلِ العَزمِ',
          }),
        },
      );

      await client.start();
      await new Promise((r) => setTimeout(r, 25));

      const toolRespFrame = sentFrames.find((f) => 'toolResponse' in f);
      expect(toolRespFrame).toBeDefined();
      const responses = (
        toolRespFrame!.toolResponse as {
          functionResponses: Array<{
            id: string;
            name: string;
            response: { scheduling?: string; result: Record<string, unknown> };
          }>;
        }
      ).functionResponses;

      const sfxResp = responses.find((r) => r.id === 'fc_sfx');
      const mediaResp = responses.find((r) => r.id === 'fc_media');

      expect(sfxResp?.response.scheduling).toBeUndefined();
      expect(sfxResp?.response.result.ok).toBe(true);
      expect(sfxResp?.response.result.played).toBe('anime_ahh');
      expect(sfxResp?.response.result.alreadyExpressed).toContain('Ahhh!');
      expect(String(sfxResp?.response.result.instruction || '')).toContain('NEVER repeat');
      expect(mediaResp?.response.scheduling).toBe('WHEN_IDLE');
      expect(mediaResp?.response.result.presented).toBe('poem');

      await client.stop();
    } finally {
      globalThis.WebSocket = origWs;
      globalThis.fetch = origFetch;
      globalThis.AudioContext = origAudioCtx;
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
    }
  });
});

describe('5-Library Live Media Catalog Resolver, Ducking & Floating/Full-Listen Rules', () => {
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    resetCallMediaCatalogCaches();
    useCallSessionStore.setState({
      phase: 'listening',
      viewMode: 'full',
      activeMedia: null,
      fullListenMode: false,
    });
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    vi.restoreAllMocks();
  });

  it('resolves all 5 NL fast media libraries into valid CallOrbMediaPayload objects', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('data/songs.json')) {
        return {
          ok: true,
          json: async () => [
            {
              id: 1,
              title: '100 ans',
              url: 'https://pub-5c31533ba4144f3cae2fd56daa14c951.r2.dev/songs/song_01/index.m3u8',
            },
            {
              id: 4,
              title: 'Dekhla',
              url: 'https://pub-5c31533ba4144f3cae2fd56daa14c951.r2.dev/songs/song_04/index.m3u8',
            },
          ],
        } as Response;
      }
      if (url.endsWith('data/nl-music-fv.json')) {
        return {
          ok: true,
          json: async () => [
            {
              id: 29,
              title: 'Smooth Operator',
              artist: 'Sade',
              url: 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/xp/media/nl-fv-songs/song_029.m4a',
            },
            {
              id: 31,
              title: 'ميل على بلدي',
              artist: 'Shalby Younis',
              url: 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/xp/media/nl-fv-songs/song_031.m4a',
            },
          ],
        } as Response;
      }
      if (url.endsWith('data/videos.json')) {
        return {
          ok: true,
          json: async () => [
            {
              id: 'v1',
              src: 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/drawings/1.mp4',
              hls: '',
            },
          ],
        } as Response;
      }
      if (url.includes('/poetry/clean-verses-pool')) {
        return {
          ok: true,
          json: async () => ({
            items: [
              {
                text: 'عَلى قَدرِ أَهلِ العَزمِ تَأتي العَزائِمُ\nوَتَأتي عَلى قَدرِ الكِرامِ المَكارِمُ',
                poetName: 'أبو الطيب المتنبي',
              },
            ],
          }),
        } as Response;
      }
      if (url.includes('/poetry/museum-pool')) {
        return {
          ok: true,
          json: async () => ({
            items: ['https://openaccess-cdn.clevelandart.org/1944.492/1944.492_web.jpg'],
          }),
        } as Response;
      }
      return { ok: false, json: async () => ({}) } as Response;
    }) as typeof fetch;

    // 1. Personal R2 Song (fuzzy match)
    const mySong = await resolveCallMediaContent({ mediaType: 'my_song', query: 'dekhla' });
    expect(mySong.ok).toBe(true);
    expect(mySong.payload).toEqual({
      kind: 'audio',
      url: 'https://pub-5c31533ba4144f3cae2fd56daa14c951.r2.dev/songs/song_04/index.m3u8',
      title: 'Dekhla',
      artist: 'Nordine GB',
      autoplay: true,
    });

    // 2. NL Music Track (fuzzy Arabic match)
    const musicTrack = await resolveCallMediaContent({ mediaType: 'music_song', query: 'ميل على بلدي' });
    expect(musicTrack.ok).toBe(true);
    expect(musicTrack.payload).toEqual({
      kind: 'audio',
      url: 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/xp/media/nl-fv-songs/song_031.m4a',
      title: 'ميل على بلدي',
      artist: 'Shalby Younis',
      autoplay: true,
    });

    // 3. Fast X / Drawing Video
    const xVideo = await resolveCallMediaContent({ mediaType: 'x_video', index: 0 });
    expect(xVideo.ok).toBe(true);
    expect(xVideo.payload?.kind).toBe('video');
    if (xVideo.payload?.kind === 'video') {
      expect(xVideo.payload.streamType).toBe('hls');
      expect(xVideo.payload.url).toMatch(/\.m3u8$/);
    }

    // 4. Arabic Poetry Verses with recitationText
    const poem = await resolveCallMediaContent({ mediaType: 'poem', query: 'المتنبي' });
    expect(poem.ok).toBe(true);
    expect(poem.payload?.kind).toBe('poetry');
    expect(poem.recitationText).toContain('العَزائِمُ');
    if (poem.payload?.kind === 'poetry') {
      expect(poem.payload.poet).toContain('المتنبي');
    }

    // 5. Museum Painting Artwork
    const art = await resolveCallMediaContent({ mediaType: 'art' });
    expect(art.ok).toBe(true);
    expect(art.payload?.kind).toBe('art');
    expect(art.description).toBeTruthy();
    if (art.payload?.kind === 'art') {
      expect(art.payload.url).toBe('https://openaccess-cdn.clevelandart.org/1944.492/1944.492_web.jpg');
    }

    // 6. Close command
    const closed = await resolveCallMediaContent({ mediaType: 'close' });
    expect(closed.ok).toBe(true);
    expect(closed.payload).toBeNull();
  });

  it('computes calibrated audio ducking volumes (0.15 speaking/mic, 0.55 listening/idle, 1.0 Full Listen)', () => {
    expect(
      computeOrbDuckTargetVolume({ phase: 'speaking', fullListenMode: false, inputLevel: 0 }),
    ).toBe(ORB_DUCKED_VOLUME);
    expect(
      computeOrbDuckTargetVolume({ phase: 'listening', fullListenMode: false, inputLevel: 0.2 }),
    ).toBe(ORB_DUCKED_VOLUME);
    expect(
      computeOrbDuckTargetVolume({ phase: 'listening', fullListenMode: false, inputLevel: 0.01 }),
    ).toBe(ORB_IDLE_VOLUME);
    expect(
      computeOrbDuckTargetVolume({ phase: 'speaking', fullListenMode: true, inputLevel: 0.5 }),
    ).toBe(ORB_FULL_LISTEN_VOLUME);
  });

  it('keeps audio playing on minimize/Full-Listen while closing video overlays on minimize and endCall', async () => {
    const audioPayload = {
      kind: 'audio' as const,
      url: 'https://example.com/song.m3u8',
      title: 'Dekhla',
      artist: 'Nordine GB',
    };
    const videoPayload = {
      kind: 'video' as const,
      url: 'https://example.com/1/index.m3u8',
      streamType: 'hls' as const,
    };

    // Minimize preserves audio
    useCallSessionStore.getState().setActiveMedia(audioPayload);
    useCallSessionStore.getState().minimizeToFloating();
    expect(useCallSessionStore.getState().activeMedia).toEqual(audioPayload);

    // Minimize closes video overlay
    useCallSessionStore.getState().setActiveMedia(videoPayload);
    useCallSessionStore.getState().minimizeToFloating();
    expect(useCallSessionStore.getState().activeMedia).toBeNull();

    // Full Listen endCall preserves audio at fullListenMode: true
    useCallSessionStore.getState().setActiveMedia(audioPayload);
    await useCallSessionStore.getState().endCall('user', { preserveAudioMedia: true });
    expect(useCallSessionStore.getState().activeMedia).toEqual(audioPayload);
    expect(useCallSessionStore.getState().fullListenMode).toBe(true);

    // Full Listen endCall does NOT preserve video
    useCallSessionStore.getState().setActiveMedia(videoPayload);
    await useCallSessionStore.getState().endCall('user', { preserveAudioMedia: true });
    expect(useCallSessionStore.getState().activeMedia).toBeNull();
    expect(useCallSessionStore.getState().fullListenMode).toBe(false);
  });
});
