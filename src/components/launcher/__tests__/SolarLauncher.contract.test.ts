import fs from 'node:fs';
import { createElement } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SOLAR_ORBS, SOLAR_WEDGES, getOrbsForMobileTab } from '../solarCatalog';
import {
  computeDiscMetrics,
  projectDiscPoint,
  projectMobileOrbPositions,
  projectSafeOrbit,
} from '../solarGeometry';
import { initLauncherEngines, getWhiteOrbEngine, getVerseManuscriptEngine, getCapsuleAnimation } from '../engines/engineRegistry';
import { getAnimatedIconDef } from '../icons/iconRegistry';
import { VerseManuscriptCore } from '../VerseManuscriptCore';

const read = (filePath: string) => fs.readFileSync(filePath, 'utf8');

describe('NL Cosmic Liquid-Glass Solar Launcher contract', () => {
  it('registers all 8 central worlds and 47 deduplicated orbital destinations with zero duplicate IDs', () => {
    expect(SOLAR_WEDGES).toHaveLength(8);
    expect(SOLAR_ORBS).toHaveLength(47);

    const orbIds = SOLAR_ORBS.map((o) => o.id);
    expect(new Set(orbIds).size).toBe(47);

    const audiobooks = SOLAR_ORBS.find((o) => o.id === 'audiobooks');
    const radio = SOLAR_ORBS.find((o) => o.id === 'radio');
    const quran = SOLAR_ORBS.find((o) => o.id === 'quran');
    const manga = SOLAR_ORBS.find((o) => o.id === 'manga');
    const noir = SOLAR_ORBS.find((o) => o.id === 'noir');
    const commercials = SOLAR_ORBS.find((o) => o.id === 'commercials');
    const styleLab = SOLAR_ORBS.find((o) => o.id === 'ai-style-lab');
    const vocalRemover = SOLAR_ORBS.find((o) => o.id === 'vocal-remover');
    const room = SOLAR_ORBS.find((o) => o.id === 'room');

    expect(audiobooks?.tethers).toEqual(['listen', 'read']);
    expect(radio?.tethers).toEqual(['listen', 'nostalgia']);
    expect(radio?.primaryWedge).toBe('listen');
    expect(radio?.orbitRing).toBe(1);
    expect(radio?.baseAngleDeg).toBe(-5);
    expect(quran?.tethers).toEqual(['read']);
    expect(quran?.primaryWedge).toBe('read');
    expect(manga?.tethers).toEqual(['read', 'watch']);
    expect(manga?.primaryWedge).toBe('read');
    expect(manga?.orbitRing).toBe(1);
    expect(manga?.baseAngleDeg).toBe(110);
    expect(noir?.tethers).toEqual(['watch', 'nostalgia']);
    expect(commercials?.tethers).toEqual(['watch', 'nostalgia']);
    expect(styleLab?.primaryWedge).toBe('ai-tools');
    expect(styleLab?.orbitRing).toBe(2);
    expect(vocalRemover?.primaryWedge).toBe('ai-tools');
    expect(vocalRemover?.tethers).toEqual(['ai-tools', 'listen']);
    expect(vocalRemover?.orbitRing).toBe(2);
    expect(vocalRemover?.icon).toBe('sliders-horizontal');
    expect(vocalRemover?.baseAngleDeg).toBe(154);
    expect(room?.tethers).toEqual(['art', 'nostalgia']);
    expect(room?.primaryWedge).toBe('art');
    expect(room?.orbitRing).toBe(3);
  });

  it('enforces liquidOffset = 0 on the inner disc rim so VerseManuscriptCore aligns without any gap', () => {
    const disc = computeDiscMetrics(1440, 900, false);
    const p1 = projectDiscPoint(0.7, disc.rIn, disc.tiltX, disc.cx, disc.cy, 0, false);
    const p2 = projectDiscPoint(0.7, disc.rIn, disc.tiltX, disc.cx, disc.cy, 12.345, false);
    expect(p1.x).toBeCloseTo(p2.x, 6);
    expect(p1.y).toBeCloseTo(p2.y, 6);

    // Outer rim animates with organic liquid wave
    const o1 = projectDiscPoint(0.7, disc.rOut, disc.tiltX, disc.cx, disc.cy, 0, true);
    const o2 = projectDiscPoint(0.7, disc.rOut, disc.tiltX, disc.cx, disc.cy, 1.1, true);
    expect(Math.hypot(o1.x - o2.x, o1.y - o2.y)).toBeGreaterThan(0.01);
  });

  it('keeps all 26 orbital satellites strictly inside desktop viewport safe bounds', () => {
    const viewports: Array<[number, number]> = [
      [1920, 1080],
      [1440, 900],
      [1280, 800],
      [1024, 768],
    ];
    for (const [w, h] of viewports) {
      const disc = computeDiscMetrics(w, h, false);
      for (const orb of SOLAR_ORBS) {
        const pt = projectSafeOrbit(orb.orbitRing, (orb.baseAngleDeg * Math.PI) / 180, w, h, disc);
        expect(pt.x).toBeGreaterThanOrEqual(40);
        expect(pt.x).toBeLessThanOrEqual(w - 40);
        expect(pt.y).toBeGreaterThanOrEqual(40);
        expect(pt.y).toBeLessThanOrEqual(h - 40);
      }
    }
  });

  it('keeps mobile 360x640 satellite orbs outside the central disc and inside viewport safe bounds', () => {
    const w = 360;
    const h = 640;
    const disc = computeDiscMetrics(w, h, true);
    for (const count of [6, 18]) {
      const pts = projectMobileOrbPositions(count, w, h, disc, 0);
      expect(pts).toHaveLength(count);
      for (const pt of pts) {
        expect(pt.x).toBeGreaterThanOrEqual(34);
        expect(pt.x).toBeLessThanOrEqual(w - 34);
        expect(pt.y).toBeGreaterThanOrEqual(78);
        expect(pt.y).toBeLessThanOrEqual(h - 112);
        const normDist = Math.hypot(
          (pt.x - disc.cx) / disc.rOut,
          (pt.y - disc.cy) / (disc.rOut * disc.tiltX),
        );
        expect(normDist).toBeGreaterThan(1.08);
      }
    }
  });

  it('loads all 10 procedural engines and all 30 animated SVG icon assets cleanly', () => {
    initLauncherEngines();
    expect(getWhiteOrbEngine()).not.toBeNull();
    expect(getVerseManuscriptEngine()).not.toBeNull();

    for (const wedge of SOLAR_WEDGES) {
      expect(getCapsuleAnimation(wedge.id)).not.toBeNull();
    }

    const expectedIcons = [
      'arrow-left-right',
      'audio-lines',
      'book-open',
      'captions',
      'cassette-tape',
      'clapperboard',
      'contrast',
      'disc-3',
      'feather',
      'film',
      'flame',
      'gamepad-2',
      'headphones',
      'image',
      'joystick',
      'message-square-text',
      'monitor',
      'music',
      'newspaper',
      'palette',
      'pen-tool',
      'phone-call',
      'popcorn',
      'radio',
      'scissors',
      'smile',
      'sparkles',
      'tv-2',
      'tv',
      'wrench',
    ];
    expect(expectedIcons).toHaveLength(30);
    for (const name of expectedIcons) {
      const def = getAnimatedIconDef(name);
      expect(def).not.toBeNull();
      expect(def?.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    }
  });

  it('enforces zero <video> tags, zero HLS imports, and 3 permanent mobile dock tabs (no Tools)', () => {
    const launcherPage = read('src/components/launcher/LauncherPage.tsx');
    const desktop = read('src/components/launcher/DesktopSolarLauncher.tsx');
    const mobile = read('src/components/launcher/MobileSolarLauncher.tsx');
    const header = read('src/components/launcher/LauncherHeader.tsx');

    for (const src of [launcherPage, desktop, mobile]) {
      expect(src).not.toContain('<video');
      expect(src).not.toContain('hls.js');
    }

    expect(header).toContain('Home');
    expect(header).toContain('Accounts');
    expect(header).not.toContain('Me' + '!!');

    expect(mobile).toContain('Watch');
    expect(mobile).toContain('Listen');
    expect(mobile).toContain('Read & Art');
    expect(mobile).not.toContain("label: 'Tools'");

    // Mobile tab filtering works cleanly
    expect(getOrbsForMobileTab('all', null)).toHaveLength(47);
    expect(getOrbsForMobileTab('watch', null).length).toBeGreaterThan(0);
    expect(getOrbsForMobileTab('listen', null).length).toBeGreaterThan(0);
    expect(getOrbsForMobileTab('read-art', null).length).toBeGreaterThan(0);
    expect(getOrbsForMobileTab(null, null)).toHaveLength(0);
  });

  it('enforces global midnight-only theme lock and removes Visual Modes from the Notch switcher', () => {
    const switcher = read('src/components/notch/SwitcherPanel.tsx');
    const indexCss = read('src/index.css');
    const themeSwitcher = read('src/utils/themeSwitcher.ts');
    const userPrefs = read('src/utils/userPrefs.ts');

    expect(switcher).toContain('Go To');
    expect(switcher).not.toContain('Visual Modes');
    expect(switcher).not.toContain('data-mode-' + 'id');

    expect(indexCss).not.toContain('styles/themes/light.css');
    expect(indexCss).not.toContain('styles/themes/dark.css');
    expect(indexCss).not.toContain('styles/themes/bit.css');
    expect(indexCss).not.toContain('styles/themes/lite.css');
    expect(indexCss).toContain('styles/themes/midnight.css');

    expect(themeSwitcher).toContain("'midnight'");
    expect(userPrefs).toContain("theme: 'midnight'");
  });

  it('mounts VerseManuscriptCore cleanly without hanging and syncs hover callbacks', () => {
    initLauncherEngines();
    const disc = computeDiscMetrics(1440, 900, false);
    const onOpenPoetry = vi.fn();
    const onHoverChange = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

    try {
      const { container, unmount } = render(
        createElement(VerseManuscriptCore, {
          disc,
          isMobile: false,
          paused: true,
          onOpenPoetry,
          onHoverChange,
        }),
      );

      const coreEl = container.querySelector('.nl-solar-manuscript-core');
      expect(coreEl).not.toBeNull();

      const sealBtn = container.querySelector('#nl-solar-verse-shuffle');
      expect(sealBtn).not.toBeNull();

      const quillHost = container.querySelector('.nl-solar-quill-host');
      expect(quillHost?.childNodes.length).toBeGreaterThan(0);

      fireEvent.pointerEnter(coreEl!);
      expect(onHoverChange).toHaveBeenCalledWith(true);

      fireEvent.pointerLeave(coreEl!);
      expect(onHoverChange).toHaveBeenCalledWith(false);

      unmount();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('uses zero-latency Luminous Flash instead of WarpTransition, 5.6x warp zoom, or blocking mode="wait"', () => {
    const launcherPage = read('src/components/launcher/LauncherPage.tsx');
    const desktop = read('src/components/launcher/DesktopSolarLauncher.tsx');
    const mobile = read('src/components/launcher/MobileSolarLauncher.tsx');
    const cameraZoom = read('src/components/launcher/cameraZoom.ts');
    const appTsx = read('src/App.tsx');

    expect(launcherPage).toContain('triggerLuminousFlash');
    expect(launcherPage).not.toContain('WarpTransition');
    expect(launcherPage).not.toContain('data-warping');
    expect(launcherPage).not.toContain("createElement('div')");

    expect(desktop).not.toContain('warpOrigin');
    expect(desktop).not.toContain('warpTo');
    expect(desktop).toContain('cam.focusOn(');

    expect(mobile).not.toContain('warpOrigin');
    expect(mobile).not.toContain('warpTo');
    expect(mobile).toContain('cam.focusOn(');

    expect(cameraZoom).not.toContain('warpTo');
    expect(cameraZoom).toContain('focusOn(');

    expect(appTsx).toContain('LuminousFlashOverlay');
    expect(appTsx).not.toContain('mode="wait"');
  });
});
