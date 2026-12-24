import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

describe('CI TypeScript & NotchBridgeBar Regression Contracts', () => {
  it('glassTier.ts omits Navigator.connection to avoid TS2430 conflict with global Navigator', () => {
    const src = readProjectFile('src/core/glassTier.ts');
    expect(src).toContain("interface NavigatorWithExtras extends Omit<Navigator, 'connection'>");
  });

  it('AdminRoomReportsTab.tsx widens fallback report rows to unknown[] | null', () => {
    const src = readProjectFile(
      'src/features/adminCommandCenter/components/tabs/AdminRoomReportsTab.tsx',
    );
    expect(src).toMatch(/let\s+data:\s*unknown\[\]\s*\|\s*null\s*=\s*initialRes\.data/);
  });

  it('roomService.ts widens both fallback query containers for older schema compatibility', () => {
    const src = readProjectFile('src/features/room/services/roomService.ts');
    expect(src).toMatch(/let\s+data:\s*unknown\[\]\s*\|\s*null\s*=\s*initialRes\.data/);
    expect(src).toMatch(/let\s+data:\s*unknown\s*=\s*initialRes\.data/);
  });

  it('NotchBridgeBar.tsx applies nl-bridge-bar-pill and gtaWheelSwitcher.css restores pointer-events', () => {
    const tsx = readProjectFile('src/features/bridgeBar/NotchBridgeBar.tsx');
    const css = readProjectFile('src/components/notch/gtaWheelSwitcher.css');

    expect(tsx).toContain('nl-bridge-bar-pill');
    expect(css).toMatch(/\.nl-wheel-dock-bar\s+\.nl-bridge-bar-pill\s*\{[^}]*pointer-events:\s*auto/s);
    expect(css).toMatch(
      /\.nl-wheel-dock-bar\.is-overlay-open\s+\.nl-bridge-bar-pill[\s\S]*pointer-events:\s*none/,
    );
  });
});
