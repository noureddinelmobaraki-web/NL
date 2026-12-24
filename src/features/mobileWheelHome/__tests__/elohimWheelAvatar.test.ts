import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { NetworkPolicy } from '../../../utils/networkPolicy';
import {
  WHEEL_AVATAR_CLIP_IDS,
  evaluateWheelAvatarEligibility,
  pickNextWheelAvatarId,
  type WheelAvatarSelectionState,
} from '../elohimWheelAvatarEngine';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

function makeNetworkPolicy(overrides: Partial<NetworkPolicy> = {}): NetworkPolicy {
  return {
    online: true,
    saveData: false,
    effectiveType: '4g',
    downlink: 10,
    rtt: 50,
    quality: 'fast',
    tier: 'high',
    isSlow: false,
    canPrefetch: true,
    maxPrefetchConcurrency: 4,
    canAutoplayVideo: true,
    canRunMobileSuperCache: true,
    ...overrides,
  };
}

describe('Elohim Wheel Avatar & Overlay Navigation Regressions', () => {
  it('picks 32 consecutive non-repeating clips strictly from WHEEL_AVATAR_CLIP_IDS', () => {
    let seed = 1337;
    const rng = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    let state: WheelAvatarSelectionState = { lastId: null, remainingIds: [] };
    const picked: string[] = [];

    for (let i = 0; i < 32; i += 1) {
      const res = pickNextWheelAvatarId(WHEEL_AVATAR_CLIP_IDS, state, rng);
      expect(res.selected).not.toBeNull();
      expect(WHEEL_AVATAR_CLIP_IDS).toContain(res.selected);
      if (i > 0) {
        expect(res.selected).not.toBe(picked[i - 1]);
      }
      picked.push(res.selected as string);
      state = res.nextState;
    }
  });

  it('gates animation strictly on visibility, network, glass tier, and reduced motion', () => {
    const fastNet = makeNetworkPolicy();

    expect(
      evaluateWheelAvatarEligibility({
        isVisible: true,
        network: fastNet,
        glassTier: 'frost',
        reducedMotion: false,
      }),
    ).toBe(true);
    expect(
      evaluateWheelAvatarEligibility({
        isVisible: true,
        network: fastNet,
        glassTier: 'liquid',
        reducedMotion: false,
      }),
    ).toBe(true);

    expect(
      evaluateWheelAvatarEligibility({
        isVisible: false,
        network: fastNet,
        glassTier: 'liquid',
        reducedMotion: false,
      }),
    ).toBe(false);
    expect(
      evaluateWheelAvatarEligibility({
        isVisible: true,
        network: fastNet,
        glassTier: 'lite',
        reducedMotion: false,
      }),
    ).toBe(false);
    expect(
      evaluateWheelAvatarEligibility({
        isVisible: true,
        network: fastNet,
        glassTier: 'liquid',
        reducedMotion: true,
      }),
    ).toBe(false);
    expect(
      evaluateWheelAvatarEligibility({
        isVisible: true,
        network: makeNetworkPolicy({ saveData: true }),
        glassTier: 'liquid',
        reducedMotion: false,
      }),
    ).toBe(false);
    expect(
      evaluateWheelAvatarEligibility({
        isVisible: true,
        network: makeNetworkPolicy({ isSlow: true }),
        glassTier: 'liquid',
        reducedMotion: false,
      }),
    ).toBe(false);
    expect(
      evaluateWheelAvatarEligibility({
        isVisible: true,
        network: makeNetworkPolicy({ online: false }),
        glassTier: 'liquid',
        reducedMotion: false,
      }),
    ).toBe(false);
  });

  it('App.tsx guards openSanctumNonce with handledSanctumNonceRef and invokes returnToWelcome', () => {
    const src = readProjectFile('src/App.tsx');
    expect(src).toContain('handledSanctumNonceRef');
    expect(src).toMatch(/if\s*\(\s*openSanctumNonce\s*<=\s*handledSanctumNonceRef\.current\s*\)\s*return;/);
    expect(src).toMatch(/if\s*\(\s*activePage\s*!==\s*'home'\s*\|\|\s*loaded\s*\)\s*\{\s*returnToWelcome\(\);/);
  });

  it('CSS and button markup enforce valid backdrop-filter, close-up frame, touch hook, and zero emojis', () => {
    const css = readProjectFile('src/features/mobileWheelHome/mobileWheelHome.css');
    const tsx = readProjectFile('src/features/mobileWheelHome/ElohimWheelAvatarButton.tsx');
    const engine = readProjectFile('src/features/mobileWheelHome/elohimWheelAvatarEngine.ts');

    expect(css).toContain('backdrop-filter: var(--nl-glass-blur-sm, none);');
    expect(css).not.toContain('blur(var(--nl-glass-blur-sm');
    expect(css).toContain('.mwh-elohim-glass-avatar-frame');
    expect(tsx).toContain('data-compact-touch="true"');
    expect(tsx).toContain('mwh-elohim-glass-avatar-frame');

    const pictographic = /\p{Extended_Pictographic}/u;
    expect(pictographic.test(css)).toBe(false);
    expect(pictographic.test(tsx)).toBe(false);
    expect(pictographic.test(engine)).toBe(false);
  });
});
