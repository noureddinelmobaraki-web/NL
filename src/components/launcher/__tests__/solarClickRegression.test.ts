import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getSolarActionHref } from '../solarRoutes';
import { initLiquidGlassPhysics } from '../../../utils/liquidGlassPhysics';

const ROOT = resolve(__dirname, '../../../..');

describe('Solar Launcher desktop orb click & non-teleport regression guards', () => {
  it('maps openMusic to canonical /music instead of /?music=1', () => {
    const href = getSolarActionHref({ kind: 'open', handler: 'openMusic' });
    expect(href.endsWith('/music')).toBe(true);
    expect(href).not.toContain('?music=1');
  });

  it('base.css does not override translate3d with transform: scale(0.97) !important on launcher orbs', () => {
    const css = readFileSync(resolve(ROOT, 'src/styles/base.css'), 'utf8');
    expect(css).not.toMatch(/transform:\s*scale\(0\.97\)\s*!important/);
    expect(css).toContain('@media (max-width: 1023px) and (hover: none) and (pointer: coarse)');
    expect(css).toContain(':not(.nl-solar-orb-btn)');
    expect(css).toContain(':not(.nl-solar-subslice-pin)');
    expect(css).toContain(':not(.nl-solar-wedge-btn)');
    expect(css).toContain(':not(.nl-solar-manuscript-core)');
    expect(css).toContain('scale: 0.97;');
  });

  it('aero-redesign.css excludes solar launcher positioned elements from liquid-pressed transform overrides', () => {
    const css = readFileSync(resolve(ROOT, 'src/styles/aero-redesign.css'), 'utf8');
    expect(css).toContain('a[href]:not(.nl-solar-orb-btn):not(.nl-solar-subslice-pin)[data-liquid-pressed="true"]');
    expect(css).toContain('a[href]:not(.nl-solar-orb-btn):not(.nl-solar-subslice-pin)[data-liquid-rebound="true"]');
    expect(css).toContain(
      'button:not(:disabled):not(.nl-solar-wedge-btn):not(.nl-solar-orb-btn)[data-liquid-pressed="true"]',
    );
    expect(css).toContain('[role="button"]:not(.nl-solar-manuscript-core)[data-liquid-pressed="true"]');
  });

  it('launcher.css applies press scale only to inner orb content', () => {
    const css = readFileSync(resolve(ROOT, 'src/styles/components/launcher.css'), 'utf8');
    expect(css).toContain('.nl-solar-orb-btn:active .nl-solar-orb-inner');
    expect(css).toContain('.nl-solar-subslice-pin:active');
  });

  it('initLiquidGlassPhysics never attaches data-liquid-pressed to solar launcher orb links', () => {
    const cleanup = initLiquidGlassPhysics();
    const orb = document.createElement('a');
    orb.href = '/games';
    orb.className = 'lum-orb-hit nl-solar-orb-btn';
    const inner = document.createElement('span');
    inner.className = 'nl-solar-orb-inner';
    orb.appendChild(inner);
    document.body.appendChild(orb);

    try {
      const ev = new Event('pointerdown', { bubbles: true }) as PointerEvent;
      inner.dispatchEvent(ev);
      expect(orb.hasAttribute('data-liquid-pressed')).toBe(false);
    } finally {
      orb.remove();
      cleanup();
    }
  });
});
