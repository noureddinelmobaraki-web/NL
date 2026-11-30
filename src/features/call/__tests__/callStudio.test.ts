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
  it('builds official setup payload for fast mode without disallowed fields', () => {
    const { setup } = buildLiveSetupPayload({
      model: 'gemini-3.8-live',
      thinkingLevel: 'MEDIUM',
      googleSearch: true,
      voiceName: 'Zephyr',
    });
    expect(setup.model).toBe('models/gemini-3.8-live');
    expect(setup.tools).toEqual([{ googleSearch: {} }]);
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

  it('builds extended-thinking setup payload with thinkingLevel and resume handle', () => {
    const { setup } = buildLiveSetupPayload({
      model: 'gemini-3.8-live-extended-thinking',
      thinkingLevel: 'HIGH',
      googleSearch: false,
      voiceName: 'Aoede',
      resumeHandle: 'handle_abc_123',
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

  it('exposes all 10 voices and safe defaults (captions OFF, web search ON)', () => {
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
    expect(DEFAULT_CALL_SETTINGS.googleSearch).toBe(true);
    expect(DEFAULT_CALL_SETTINGS.showCaptions).toBe(false);
    expect(DEFAULT_CALL_SETTINGS.model).toBe('gemini-3.8-live');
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
  it('configures Worker ephemeral token (v1alpha), relayWsUrl, v1beta fallback & 2-stage client waterfall', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc).toContain('/studio/live/token');
    expect(workerSrc).toContain('/studio/live/ws');
    expect(workerSrc).toContain('v1alpha/auth_tokens');
    expect(workerSrc).toContain(
      'google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained',
    );
    expect(workerSrc).toContain('relayWsUrl');
    expect(workerSrc).toContain('["v1alpha", "v1beta"]');
    expect(workerSrc).toContain('WebSocketPair');

    const liveClientSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/call/geminiLiveClient.ts'),
      'utf8',
    );
    expect(liveClientSrc).toContain('DIRECT_SETUP_TIMEOUT_MS = 6000');
    expect(liveClientSrc).toContain("stage: 'direct'");
    expect(liveClientSrc).toContain("stage: 'relay'");
    expect(liveClientSrc).toContain('/studio/live/ws');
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
      .replace(/'gemini-3\.8-live(?:-extended-thinking)?'/g, "''")
      .replace(/GeminiLiveCallClient/g, 'LiveCallClient')
      .replace(/\.\/geminiLiveClient/g, './liveClient');

    expect(uiStringsOnly).not.toMatch(/\b(Google|Gemini|Live API|Cloudflare)\b/i);

    // Zero Unicode emoji characters in UI components
    const emojiRegex = /\p{Extended_Pictographic}/u;
    expect(emojiRegex.test(callPageSrc)).toBe(false);
    expect(emojiRegex.test(orbSrc)).toBe(false);
  });
});
