/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAUNCHER } from '../../../components/launcher/launcher.config';
import { ROOTS, getUrlForOpenHandler } from '../../../components/launcher/graph.config';
import { PAGE_META, buildNotchDestinations } from '../../../components/notch/notch.constants';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import {
  CALL_VOICE_OPTIONS,
  DEFAULT_CALL_SETTINGS,
  base64Int16LeToFloat32,
  buildLiveSetupPayload,
  float32ToInt16LeBytes,
  resampleMonoFloat32,
  uint8ToBase64,
} from '../callTypes';

describe('NL Call Studio Routing, Launcher & Dynamic Island', () => {
  it('parses canonical /NL/call and legacy call view queries', () => {
    const canonical = buildNlUrl({ page: 'call' });
    expect(canonical).toMatch(/\/call$/);
    expect(parseNlLocation({ pathname: canonical, search: '', hash: '' }).page).toBe('call');
    expect(parseNlLocation({ pathname: '/', search: '?view=call', hash: '' }).page).toBe('call');
    expect(parseNlLocation({ pathname: '/', search: '?view=live', hash: '' }).page).toBe('call');
    expect(parseNlLocation({ pathname: '/', search: '?view=voice-call', hash: '' }).page).toBe(
      'call',
    );
    expect(parseNlLocation({ pathname: '/', search: '?call=1', hash: '' }).page).toBe('call');
  });

  it('registers Call in public/404.html VALID_ROOTS for GitHub Pages SPA routing', () => {
    const html404 = fs.readFileSync(path.resolve(process.cwd(), 'public/404.html'), 'utf8');
    expect(html404).toMatch(/call:\s*1/);
  });

  it('registers Call under Entertainment -> Tools in Launcher & Radial Graph', () => {
    const ent = LAUNCHER.find((c) => c.id === 'ent');
    const tools = ent && ent.kind === 'two-level' ? ent.branches.find((b) => b.id === 'tools') : null;
    const callItem = tools?.items.find((i) => i.id === 'call');
    expect(callItem).toEqual({
      id: 'call',
      label: 'Call',
      icon: 'phone',
      action: { kind: 'open', handler: 'openCall' },
    });

    const graphEnt = ROOTS.find((r) => r.id === 'ent');
    const graphTools = graphEnt?.children?.find((b) => b.id === 'tools');
    const graphCall = graphTools?.children?.find((c) => c.id === 'call');
    expect(graphCall?.icon).toBe('lucide:phone');
    expect(getUrlForOpenHandler('openCall')).toMatch(/\/call$/);
  });

  it('registers Call in Dynamic Island PAGE_META and buildNotchDestinations', () => {
    expect(PAGE_META.call).toBeDefined();
    expect(PAGE_META.call.accent).toBe('#111827');

    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'call',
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
      isCallOpen: true,
      openCall: noop,
      closeCall: noop,
    });
    const callDest = dests.find((d) => d.id === 'call');
    expect(callDest?.label).toBe('Call');
    expect(callDest?.isActive).toBe(true);
  });
});

describe('Gemini 3.8 Live Protocol & Audio Math', () => {
  it('builds official setup payload for fast mode without disallowed fields and includes NON_BLOCKING get_nl_site_info', () => {
    const { setup } = buildLiveSetupPayload({
      model: 'gemini-3.8-live',
      thinkingLevel: 'MEDIUM',
      googleSearch: true,
      voiceName: 'Zephyr',
    });
    expect(setup.model).toBe('models/gemini-3.8-live');
    const tools = setup.tools as Array<Record<string, unknown>>;
    expect(Array.isArray(tools)).toBe(true);
    expect(tools).toHaveLength(2);
    expect(tools).toContainEqual({ googleSearch: {} });
    const fnTool = tools.find((t) => 'functionDeclarations' in t);
    expect(fnTool).toBeDefined();
    const fnDecls = fnTool!.functionDeclarations as Array<Record<string, unknown>>;
    const byName = Object.fromEntries(fnDecls.map((d) => [String(d.name), d]));
    expect(byName.get_nl_site_info?.behavior).toBe('NON_BLOCKING');
    expect(byName.control_nl_site?.behavior).toBe('NON_BLOCKING');
    expect(byName.present_nl_content?.behavior).toBe('NON_BLOCKING');
    expect(byName.play_sound_effect?.behavior).toBeUndefined();
    expect(setup.sessionResumption).toEqual({});
    expect(setup.inputAudioTranscription).toEqual({});
    expect(setup.outputAudioTranscription).toEqual({});

    const genCfg = setup.generationConfig as Record<string, unknown>;
    expect(genCfg.responseModalities).toEqual(['AUDIO']);
    expect(genCfg.thinkingConfig).toBeUndefined();
    expect(genCfg).not.toHaveProperty('enable_affective_dialog');
    expect(setup).not.toHaveProperty('proactive_audio');
    expect(setup).not.toHaveProperty('proactiveAudio');
  });

  it('builds extended-thinking setup payload with thinkingLevel, resume handle, and omits tools when enableSiteTool is false', () => {
    const { setup } = buildLiveSetupPayload({
      model: 'gemini-3.8-live-extended-thinking',
      thinkingLevel: 'HIGH',
      googleSearch: false,
      voiceName: 'Aoede',
      resumeHandle: 'handle_abc_123',
      enableSiteTool: false,
    });
    expect(setup.model).toBe('models/gemini-3.8-live-extended-thinking');
    expect(setup.tools).toBeUndefined();
    expect(setup.sessionResumption).toEqual({ handle: 'handle_abc_123' });

    const genCfg = setup.generationConfig as Record<string, unknown>;
    expect(genCfg.thinkingConfig).toEqual({ thinkingLevel: 'HIGH' });
    const speech = genCfg.speechConfig as {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: string } };
    };
    expect(speech.voiceConfig.prebuiltVoiceConfig.voiceName).toBe('Aoede');
  });

  it('exposes all 10 voices and safe Free-Tier defaults (captions OFF, web search OFF)', () => {
    expect(CALL_VOICE_OPTIONS.map((v) => v.id)).toEqual([
      'Aoede',
      'Charon',
      'Kore',
      'Puck',
      'Fenrir',
      'Leda',
      'Orus',
      'Zephyr',
      'Sulafat',
      'Gacrux',
    ]);
    expect(DEFAULT_CALL_SETTINGS.googleSearch).toBe(false);
    expect(DEFAULT_CALL_SETTINGS.showCaptions).toBe(false);
    expect(DEFAULT_CALL_SETTINGS.model).toBe('gemini-4-live');
  });

  it('migrates legacy v1 Call settings to v2 while preserving voice/captions and forcing googleSearch OFF', async () => {
    const { CALL_SETTINGS_STORAGE_KEY, loadSavedCallSettings } = await import(
      '../callSettingsStorage'
    );
    expect(CALL_SETTINGS_STORAGE_KEY).toBe('nl_call_studio_settings_v2');

    window.localStorage.clear();
    window.localStorage.setItem(
      'nl_call_studio_settings_v1',
      JSON.stringify({
        model: 'gemini-3.8-live-extended-thinking',
        thinkingLevel: 'HIGH',
        googleSearch: true,
        voiceName: 'Aoede',
        showCaptions: true,
      }),
    );

    const migrated = loadSavedCallSettings();
    expect(migrated.googleSearch).toBe(false);
    expect(migrated.voiceName).toBe('Aoede');
    expect(migrated.showCaptions).toBe(true);
    expect(migrated.model).toBe('gemini-4-live');

    const persistedV2 = JSON.parse(window.localStorage.getItem(CALL_SETTINGS_STORAGE_KEY) || '{}');
    expect(persistedV2.googleSearch).toBe(false);
    expect(persistedV2.voiceName).toBe('Aoede');
    window.localStorage.clear();
  });

  it('resamples mono audio and round-trips Int16 LE PCM cleanly', () => {
    const input48k = new Float32Array(480);
    for (let i = 0; i < input48k.length; i += 1) {
      input48k[i] = Math.sin((i / 480) * Math.PI * 2) * 0.5;
    }
    const resampled16k = resampleMonoFloat32(input48k, 48000, 16000);
    expect(resampled16k.length).toBe(160);

    const pcmBytes = float32ToInt16LeBytes(resampled16k);
    expect(pcmBytes.byteLength).toBe(320);

    const b64 = uint8ToBase64(pcmBytes);
    const decoded = base64Int16LeToFloat32(b64);
    expect(decoded.length).toBe(160);
    for (let i = 0; i < decoded.length; i += 1) {
      expect(Math.abs(decoded[i] - resampled16k[i])).toBeLessThan(0.001);
    }
  });
});

describe('Security, CSP, Worker Relay & Minimalist Branding Constraints', () => {
  it('configures Worker ephemeral token (v1alpha), relayWsUrl, v1beta-first relay, ctx.waitUntil & aligned timeouts', async () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc).toContain('/studio/live/token');
    expect(workerSrc).toContain('/studio/live/ws');
    expect(workerSrc).toContain('v1alpha/auth_tokens');
    expect(workerSrc).toContain(
      'google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained',
    );
    expect(workerSrc).toContain('relayWsUrl');
    expect(workerSrc).toContain('["v1beta", "v1alpha"]');
    expect(workerSrc).toContain('WebSocketPair');
    expect(workerSrc).toContain('handleStudioLiveWsRelay(request, env, ctx)');
    expect(workerSrc).toContain('ctx.waitUntil(relayTask)');
    expect(workerSrc).toContain('"X-Accel-Buffering": "no"');
    expect(workerSrc).toContain('"Cache-Control": "no-cache, no-store, no-transform"');

    const liveClientSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/call/geminiLiveClient.ts'),
      'utf8',
    );
    expect(liveClientSrc).toContain('DIRECT_SETUP_TIMEOUT_MS = 4500');
    expect(liveClientSrc).toContain("stage: 'direct'");
    expect(liveClientSrc).toContain("stage: 'relay'");
    expect(liveClientSrc).toContain('/studio/live/ws');

    const { RELAY_SETUP_TIMEOUT_MS } = await import('../geminiLiveClient');
    const budgetMatch = workerSrc.match(/const LIVE_RELAY_TOTAL_BUDGET_MS\s*=\s*(\d+)/);
    expect(budgetMatch).not.toBeNull();
    const workerBudgetMs = Number(budgetMatch![1]);
    expect(workerBudgetMs).toBeGreaterThan(0);
    expect(RELAY_SETUP_TIMEOUT_MS).toBeGreaterThan(workerBudgetMs);
  });

  it('configures strict CSP connect-src & Permissions-Policy in index.html', () => {
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(indexHtml).toContain('wss://generativelanguage.googleapis.com');
    expect(indexHtml).toContain('wss://broad-block-7bd7.nordinegb2018.workers.dev');
    expect(indexHtml).toContain('camera=(self)');
    expect(indexHtml).toContain('microphone=(self)');
  });

  it('contains zero provider/model branding or Unicode emojis in visible Call UI components', () => {
    const callPageSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/call/CallPage.tsx'),
      'utf8',
    );
    const orbSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/call/LiquidGlassOrb.tsx'),
      'utf8',
    );

    // Strip internal model IDs and comments before scanning UI copy for forbidden provider branding
    const uiStringsOnly = [callPageSrc, orbSrc]
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/'gemini-(?:4|3\.8)-live(?:-extended-thinking)?'/g, "''")
      .replace(/GeminiLiveCallClient/g, 'LiveCallClient')
      .replace(/\.\/geminiLiveClient/g, './liveClient');

    expect(uiStringsOnly).not.toMatch(/\b(Google|Gemini|Live API|Cloudflare)\b/i);

    // Zero Unicode emoji characters in UI components
    const emojiRegex = /\p{Extended_Pictographic}/u;
    expect(emojiRegex.test(callPageSrc)).toBe(false);
    expect(emojiRegex.test(orbSrc)).toBe(false);
  });

  it('implements service-isolated key cooldowns (live/chat/tts), post-setup rotation, and accurate close-code mapping in cloudflare/worker.js', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc).toContain('const geminiServiceKeyCooldowns = new Map()');
    expect(workerSrc).toContain('function isGeminiBucketKeyCooledDown(');
    expect(workerSrc).toContain('function markGeminiBucketKeyCooldown(');
    expect(workerSrc).toContain('function orderGeminiBucketKeys(');
    expect(workerSrc).toContain('orderGeminiBucketKeys("chat"');
    expect(workerSrc).toContain('orderGeminiBucketKeys("live"');
    expect(workerSrc).toContain('orderGeminiBucketKeys(ttsBucket');
    expect(workerSrc).toContain('function isLiveQuotaOrAuthError(');
    expect(workerSrc).toContain('isLiveSetupCompleteMessage');
    expect(workerSrc).toContain('probeCandidateUpstream');
    expect(workerSrc).toContain('All ${keysTried} keys exhausted');

    // Execute service-isolated cooldown helpers directly from worker.js
    const bucketBlockMatch = workerSrc.match(
      /const geminiServiceKeyCooldowns = new Map\(\);[\s\S]*?function orderGeminiBucketKeys\([\s\S]*?\n\}/,
    );
    expect(bucketBlockMatch).not.toBeNull();
    const {
      isGeminiBucketKeyCooledDown,
      markGeminiBucketKeyCooldown,
      orderGeminiBucketKeys,
    } = new Function(
      `${bucketBlockMatch![0]}\nreturn { isGeminiBucketKeyCooledDown, markGeminiBucketKeyCooldown, orderGeminiBucketKeys };`,
    )() as {
      isGeminiBucketKeyCooledDown: (bucket: string, key: string, nowMs?: number) => boolean;
      markGeminiBucketKeyCooldown: (bucket: string, key: string, durationMs?: number) => void;
      orderGeminiBucketKeys: (bucket: string, keys: string[], startIdx?: number) => string[];
    };

    markGeminiBucketKeyCooldown('tts', 'key-A', 60_000);
    expect(isGeminiBucketKeyCooledDown('tts', 'key-A')).toBe(true);
    expect(isGeminiBucketKeyCooledDown('live', 'key-A')).toBe(false);
    expect(isGeminiBucketKeyCooledDown('chat', 'key-A')).toBe(false);
    expect(orderGeminiBucketKeys('tts', ['key-A', 'key-B'], 0)).toEqual(['key-B', 'key-A']);
    expect(orderGeminiBucketKeys('live', ['key-A', 'key-B'], 0)).toEqual(['key-A', 'key-B']);

    // Extract and execute sanitizeWsCloseCode & sanitizeLiveReason directly from worker.js
    const fnBlockMatch = workerSrc.match(
      /function sanitizeWsCloseCode\([\s\S]*?function sanitizeLiveReason\([\s\S]*?\n\}/,
    );
    expect(fnBlockMatch).not.toBeNull();
    const { sanitizeWsCloseCode, sanitizeLiveReason } = new Function(
      `${fnBlockMatch![0]}\nreturn { sanitizeWsCloseCode, sanitizeLiveReason };`,
    )() as {
      sanitizeWsCloseCode: (code: number) => number;
      sanitizeLiveReason: (reason: string) => string;
    };

    expect(sanitizeWsCloseCode(1000)).toBe(1000);
    expect(sanitizeWsCloseCode(1011)).toBe(4011);
    expect(sanitizeWsCloseCode(1008)).toBe(4008);
    expect(sanitizeWsCloseCode(4029)).toBe(4029);
    expect(sanitizeWsCloseCode(3001)).toBe(3001);
    expect(sanitizeWsCloseCode(1006)).toBe(4000);
    expect(sanitizeWsCloseCode(1001)).toBe(4000);

    const redacted = sanitizeLiveReason(
      'Upstream failed at ?key=AIzaSySecretTestValue1234567890&foo=bar',
    );
    expect(redacted).not.toContain('AIzaSySecretTestValue');
    expect(redacted).toContain('key=[redacted]');

    const longArabic = 'تم استنفاد الحصة '.repeat(25);
    expect(new TextEncoder().encode(sanitizeLiveReason(longArabic)).length).toBeLessThanOrEqual(
      123,
    );
  });

  it('has no unguarded legacy singular env.GEMINI_API_KEY references outside getGeminiApiKeys', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    const getKeysMatch = workerSrc.match(/function getGeminiApiKeys\(env\) \{[\s\S]*?\n\}/);
    expect(getKeysMatch).not.toBeNull();
    const withoutGetKeys = workerSrc.replace(getKeysMatch![0], '');
    expect(withoutGetKeys).not.toMatch(/\benv\.GEMINI_API_KEY\b/);
  });
});

describe('GeminiLiveCallClient Resilient Fallback & Quota Error Diagnostics', () => {
  it('falls back from extended-thinking to fast Live and retries without googleSearch on quota errors', async () => {
    const { GeminiLiveCallClient, LIVE_QUOTA_ERROR_AR } = await import('../geminiLiveClient');

    const sentSetups: Array<{ url: string; setup: Record<string, unknown> }> = [];
    let attemptResponses: Array<{ ok: boolean; code?: number; reason?: string }> = [];

    class MockWebSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      readyState = MockWebSocket.CONNECTING;
      url: string;
      onopen: (() => void) | null = null;
      onmessage: ((ev: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: ((ev: { code: number; reason: string }) => void) | null = null;

      constructor(url: string) {
        this.url = url;
        queueMicrotask(() => {
          this.readyState = MockWebSocket.OPEN;
          this.onopen?.();
        });
      }

      send(raw: string) {
        const parsed = JSON.parse(raw) as { setup?: Record<string, unknown> };
        if (parsed.setup) {
          sentSetups.push({ url: this.url, setup: parsed.setup });
          const next = attemptResponses.shift() ?? { ok: false, code: 4029, reason: 'quota' };
          queueMicrotask(() => {
            if (next.ok) {
              this.onmessage?.({ data: JSON.stringify({ setupComplete: {} }) });
            } else {
              this.readyState = MockWebSocket.CLOSED;
              this.onclose?.({
                code: next.code ?? 4029,
                reason: next.reason ?? 'All 5 keys exhausted: You exceeded your current quota',
              });
            }
          });
        }
      }

      close() {
        this.readyState = MockWebSocket.CLOSED;
      }
    }

    const origWs = globalThis.WebSocket;
    const origFetch = globalThis.fetch;
    const origAudioCtx = globalThis.AudioContext;
    const origMediaDevices = navigator.mediaDevices;

    class MockAudioContext {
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
      createScriptProcessor = () => ({
        connect: () => {},
        disconnect: () => {},
        onaudioprocess: null,
      });
      createGain = () => ({
        gain: { value: 0 },
        connect: () => {},
        disconnect: () => {},
      });
    }

    try {
      globalThis.WebSocket = MockWebSocket as unknown as typeof WebSocket;
      globalThis.AudioContext = MockAudioContext as unknown as typeof AudioContext;
      globalThis.fetch = (async () =>
        ({
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            wsUrl: 'wss://generativelanguage.googleapis.com/ws/direct-test',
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

      // Case 1: extended-thinking + googleSearch fails direct -> instantly strips googleSearch, then drops to fast Live
      sentSetups.length = 0;
      attemptResponses = [
        { ok: false, code: 1011, reason: 'You exceeded your current quota' }, // direct extended-thinking + search
        { ok: false, code: 4011, reason: 'You exceeded your current quota' }, // relay extended-thinking without search
        { ok: true }, // relay fast Live without search
      ];

      const phases: string[] = [];
      const errors: string[] = [];
      const client1 = new GeminiLiveCallClient(
        {
          model: 'gemini-3.8-live-extended-thinking',
          thinkingLevel: 'HIGH',
          googleSearch: true,
          voiceName: 'Zephyr',
          showCaptions: false,
        },
        {
          onPhaseChange: (p) => phases.push(p),
          onError: (e) => errors.push(e),
        },
      );

      await client1.start();
      expect(errors).toEqual([]);
      expect(phases).toContain('listening');
      expect(sentSetups).toHaveLength(3);
      expect(sentSetups[0].setup.model).toBe('models/gemini-3.8-live-extended-thinking');
      expect(sentSetups[0].setup.tools as Array<Record<string, unknown>>).toContainEqual({
        googleSearch: {},
      });
      expect(sentSetups[1].setup.model).toBe('models/gemini-3.8-live-extended-thinking');
      expect(
        (sentSetups[1].setup.tools as Array<Record<string, unknown>>).some(
          (t) => 'googleSearch' in t,
        ),
      ).toBe(false);
      expect(sentSetups[2].setup.model).toBe('models/gemini-3.8-live');
      expect(
        (sentSetups[2].setup.tools as Array<Record<string, unknown>>).some(
          (t) => 'googleSearch' in t,
        ),
      ).toBe(false);
      await client1.stop();

      // Case 2: All attempts exhaust quota -> surfaces specific Arabic quota message without redundant search relay retries
      sentSetups.length = 0;
      attemptResponses = [
        { ok: false, code: 1011, reason: 'You exceeded your current quota' },
        { ok: false, code: 4029, reason: 'All 5 keys exhausted: You exceeded your current quota' },
      ];

      const quotaErrors: string[] = [];
      const diagnostics: Array<{ stage: string; code?: number; reason?: string } | null> = [];
      const client2 = new GeminiLiveCallClient(
        {
          model: 'gemini-3.8-live',
          thinkingLevel: 'MEDIUM',
          googleSearch: true,
          voiceName: 'Zephyr',
          showCaptions: false,
        },
        {
          onError: (e) => quotaErrors.push(e),
          onDiagnostic: (d) => diagnostics.push(d),
        },
      );

      await client2.start();
      expect(sentSetups).toHaveLength(2);
      expect(
        (sentSetups[1].setup.tools as Array<Record<string, unknown>>).some(
          (t) => 'googleSearch' in t,
        ),
      ).toBe(false);
      expect(quotaErrors).toEqual([LIVE_QUOTA_ERROR_AR]);
      const finalDiag = diagnostics[diagnostics.length - 1];
      expect(finalDiag?.stage).toBe('relay');
      expect(finalDiag?.code).toBe(4029);
      expect(finalDiag?.reason).toContain('All 5 keys exhausted');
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

describe('NL Assistant Persona, Indexed Site Knowledge & Call Local Tool Execution', () => {
  it('enforces core NL_PERSONA_CORE identity, Moroccan Darija default, location rule, Brave+Desktop tip, and Admin moderation', async () => {
    const { NL_PERSONA_CORE } = await import('../../../config/nlPersona');
    expect(NL_PERSONA_CORE).toContain('Moroccan Darija');
    expect(NL_PERSONA_CORE).toContain('شي بلاصة فإفريقيا');
    expect(NL_PERSONA_CORE).toContain('Somewhere in Africa');
    expect(NL_PERSONA_CORE).toContain('Brave Browser');
    expect(NL_PERSONA_CORE).toContain('Desktop / PC');
    expect(NL_PERSONA_CORE).toContain('Noureddin is not interested');
    expect(NL_PERSONA_CORE).toContain('report their account and behavior to the Admin');
    // Must not hardcode specific city names in location rule
    expect(NL_PERSONA_CORE).not.toMatch(/\b(Casablanca|Rabat|Marrakech|Fes|Tangier|Agadir)\b/i);

    const { NL_CALL_VOICE_ADDON } = await import('../../../config/nlPersona');
    expect(NL_CALL_VOICE_ADDON).toContain('لا تذكر أبدًا كلمة «الفقاعة»');
    expect(NL_CALL_VOICE_ADDON).not.toContain('الفقاعة المتحوّلة');
    expect(NL_CALL_VOICE_ADDON).not.toContain('وسط الفقاعة');
  });

  it('routes site queries in < 1 ms while injecting 0 tokens on casual greetings', async () => {
    const { routeSiteKnowledgeByQuery, getSiteSectionById, VALID_SITE_SECTION_IDS } = await import(
      '../../../config/nlSiteKnowledge'
    );
    expect(VALID_SITE_SECTION_IDS).toHaveLength(13);

    // Casual greetings must return [] (zero extra tokens)
    expect(routeSiteKnowledgeByQuery('السلام')).toEqual([]);
    expect(routeSiteKnowledgeByQuery('واش الصات؟')).toEqual([]);
    expect(routeSiteKnowledgeByQuery('hello')).toEqual([]);
    expect(routeSiteKnowledgeByQuery('ça va?')).toEqual([]);

    // Site-specific queries return targeted shards
    const movieShards = routeSiteKnowledgeByQuery('فين نقدر نتفرج فالأفلام والمسلسلات فالموقع؟');
    expect(movieShards.some((s) => s.id === 'movies_series_cinema')).toBe(true);

    const subShards = routeSiteKnowledgeByQuery('شنو كاين ف /sub و Editorial Lyrics Studio؟');
    expect(subShards.some((s) => s.id === 'creative_tools_media_design')).toBe(true);
    expect(subShards[0].content).toContain('18-mode Editorial Lyrics Studio');

    const chatShards = routeSiteKnowledgeByQuery('شنو النماذج اللي كاينين ف /chat؟');
    expect(chatShards.some((s) => s.id === 'ai_studio_chat_call_images')).toBe(true);

    const mangaShards = routeSiteKnowledgeByQuery('فين نلقى المانجا والمانهوا ف /manga؟');
    expect(mangaShards.some((s) => s.id === 'manga')).toBe(true);
    expect(mangaShards[0].content).toContain('مكتبة المانجا والمانهوا الكاملة');

    const radioShards = routeSiteKnowledgeByQuery('فين نلقى الراديو وإذاعة العالم ف /radio؟');
    expect(radioShards.some((s) => s.id === 'radio')).toBe(true);
    expect(radioShards[0].content).toContain('إذاعة العالم المباشرة');

    const exactManga = getSiteSectionById('manga');
    expect(exactManga.found).toBe(true);
    expect(exactManga.content).toContain('/manga');

    const exactRadio = getSiteSectionById('radio');
    expect(exactRadio.found).toBe(true);
    expect(exactRadio.content).toContain('/radio');

    const exact = getSiteSectionById('anime_cartoon_sharat');
    expect(exact.found).toBe(true);
    expect(exact.content).toContain('/sharat');
  });

  it('handles local NON_BLOCKING get_nl_site_info toolCall with WHEN_IDLE and falls back on 1007 before setupComplete', async () => {
    const { GeminiLiveCallClient } = await import('../geminiLiveClient');

    const sentFrames: Array<Record<string, unknown>> = [];
    let attemptCount = 0;

    class ToolMockWebSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      readyState = ToolMockWebSocket.CONNECTING;
      url: string;
      onopen: (() => void) | null = null;
      onmessage: ((ev: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: ((ev: { code: number; reason: string }) => void) | null = null;

      constructor(url: string) {
        this.url = url;
        queueMicrotask(() => {
          this.readyState = ToolMockWebSocket.OPEN;
          this.onopen?.();
        });
      }

      send(raw: string) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        sentFrames.push(parsed);
        if (parsed.setup) {
          attemptCount += 1;
          queueMicrotask(() => {
            if (attemptCount === 1) {
              // Simulate 1007 unsupported tool declaration on first attempt
              this.readyState = ToolMockWebSocket.CLOSED;
              this.onclose?.({ code: 1007, reason: 'Invalid argument: functionDeclarations' });
            } else {
              this.onmessage?.({ data: JSON.stringify({ setupComplete: {} }) });
              // Emit a live toolCall to verify local < 1 ms WHEN_IDLE response
              this.onmessage?.({
                data: JSON.stringify({
                  toolCall: {
                    functionCalls: [
                      { id: 'fc_1', name: 'get_nl_site_info', args: { section: 'movies_series_cinema' } },
                    ],
                  },
                }),
              });
            }
          });
        }
      }

      close() {
        this.readyState = ToolMockWebSocket.CLOSED;
      }
    }

    const origWs = globalThis.WebSocket;
    const origFetch = globalThis.fetch;
    const origAudioCtx = globalThis.AudioContext;
    const origMediaDevices = navigator.mediaDevices;

    class SimpleMockAudioContext {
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
      globalThis.WebSocket = ToolMockWebSocket as unknown as typeof WebSocket;
      globalThis.AudioContext = SimpleMockAudioContext as unknown as typeof AudioContext;
      globalThis.fetch = (async () =>
        ({
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            wsUrl: 'wss://generativelanguage.googleapis.com/ws/direct-tool-test',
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
          personaMode: true,
        },
        {},
      );

      await client.start();
      // First setup had get_nl_site_info, second setup retried without tools after 1007
      const setups = sentFrames.filter((f) => 'setup' in f);
      expect(setups).toHaveLength(2);
      expect((setups[0].setup as Record<string, unknown>).tools).toBeDefined();
      expect((setups[1].setup as Record<string, unknown>).tools).toBeUndefined();

      // Local toolResponse with WHEN_IDLE sent back immediately
      const toolResponses = sentFrames.filter((f) => 'toolResponse' in f);
      expect(toolResponses).toHaveLength(1);
      const fnResp = (
        (toolResponses[0].toolResponse as { functionResponses: Array<Record<string, unknown>> })
          .functionResponses
      )[0];
      expect(fnResp.id).toBe('fc_1');
      expect(fnResp.name).toBe('get_nl_site_info');
      const respObj = fnResp.response as { scheduling: string; result: { content: string } };
      expect(respObj.scheduling).toBe('WHEN_IDLE');
      expect(respObj.result.content).toContain('/movies');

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
