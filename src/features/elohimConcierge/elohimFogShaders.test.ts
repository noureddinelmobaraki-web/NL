import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ELOHIM_FOG_DEFAULT,
  FOG_BACK_FS,
  FOG_FRONT_FS,
  FOG_STATE_MODIFIERS,
  getFogDeviceTier,
} from './elohimFogShaders';
import type { ElohimStageState } from './elohimTypes';

const EXPECTED_STATES: readonly ElohimStageState[] = ['idle', 'listening', 'thinking', 'speaking'];

describe('elohimFogShaders', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('defines valid finite positive defaults for Silent Hill fog', () => {
    for (const value of Object.values(ELOHIM_FOG_DEFAULT)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
  });

  it('covers every ElohimStageState in FOG_STATE_MODIFIERS', () => {
    for (const state of EXPECTED_STATES) {
      const mod = FOG_STATE_MODIFIERS[state];
      expect(mod).toBeDefined();
      for (const value of Object.values(mod)) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
  });

  it('uses sine-free hash12 and emerald backlight scattering in FOG_BACK_FS', () => {
    expect(FOG_BACK_FS).toContain('hash12');
    const hashFnMatch = FOG_BACK_FS.match(/float\s+hash12\s*\([^)]*\)\s*\{[^}]*\}/s);
    expect(hashFnMatch).not.toBeNull();
    expect(hashFnMatch?.[0]).not.toMatch(/\bsin\s*\(/);
    expect(FOG_BACK_FS).toContain('coreGlow');
    expect(FOG_BACK_FS).toContain('rayMask');
  });

  it('includes a faceClear clearance window in FOG_FRONT_FS', () => {
    expect(FOG_FRONT_FS).toContain('faceClear');
  });

  it('downgrades getFogDeviceTier() for reduced motion and low-core devices', () => {
    const matchMediaReduced = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('window', { matchMedia: matchMediaReduced });
    vi.stubGlobal('navigator', { hardwareConcurrency: 8 });
    expect(getFogDeviceTier()).toBe('reduced');

    const matchMediaNormal = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('window', { matchMedia: matchMediaNormal });
    vi.stubGlobal('navigator', { hardwareConcurrency: 2 });
    expect(getFogDeviceTier()).toBe('low');
  });
});
