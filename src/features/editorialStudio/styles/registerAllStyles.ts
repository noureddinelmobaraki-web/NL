import { registerStyle } from './styleRegistry';
import { webglStylePlugin } from './modes/webgl';
import { svgStylePlugin } from './modes/svg';
import { organicStylePlugin } from './modes/organic';
import { crystalStylePlugin } from './modes/crystal';
import { etherealStylePlugin } from './modes/ethereal';
import { oldStylePlugin } from './modes/old';
import { whipStylePlugin } from './modes/whip';
import { crayonStylePlugin } from './modes/crayon';
import { kinescopeStylePlugin } from './modes/kinescope';
import { chrome80StylePlugin } from './modes/chrome80';
import { holo3dStylePlugin } from './modes/holo3d';
import { botanicalStylePlugin } from './modes/botanical';
import { noirRaysStylePlugin } from './modes/noirRays';
import { voidShatterStylePlugin } from './modes/voidShatter';
import { nebulaPtsStylePlugin } from './modes/nebulaPts';
import { cliLowpolyStylePlugin } from './modes/cliLowpoly';
import { chalkTunnelStylePlugin } from './modes/chalkTunnel';
import { alienCrtStylePlugin } from './modes/alienCrt';

let registered = false;

export const ALL_STYLE_PLUGINS = [
  webglStylePlugin,
  svgStylePlugin,
  organicStylePlugin,
  crystalStylePlugin,
  etherealStylePlugin,
  oldStylePlugin,
  whipStylePlugin,
  crayonStylePlugin,
  kinescopeStylePlugin,
  chrome80StylePlugin,
  holo3dStylePlugin,
  botanicalStylePlugin,
  noirRaysStylePlugin,
  voidShatterStylePlugin,
  nebulaPtsStylePlugin,
  cliLowpolyStylePlugin,
  chalkTunnelStylePlugin,
  alienCrtStylePlugin,
] as const;

export function ensureAllStylesRegistered(): void {
  if (registered) return;
  for (const plugin of ALL_STYLE_PLUGINS) {
    registerStyle(plugin);
  }
  registered = true;
}
