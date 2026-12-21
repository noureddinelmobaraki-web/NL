/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Asset-ready loader for Elohim natural black hair (`hair_black-1.webp`).
 */

import { useEffect, useState } from 'react';
import { ELOHIM_HAIR_ASSETS } from './elohimSpriteManifest';

function decodeAsset(url: string): Promise<boolean> {
  if (typeof Image === 'undefined') return Promise.resolve(false);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  if (typeof img.decode === 'function') return img.decode().then(() => img.naturalWidth > 0).catch(() => false);
  return new Promise<boolean>((resolve) => {
    img.onload = () => resolve(img.naturalWidth > 0);
    img.onerror = () => resolve(false);
  });
}

export function useElohimHairRig(assetBase: string) {
  const [hairStackReady, setHairStackReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let rafId = 0;
    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      void Promise.all([
        decodeAsset(`${assetBase}${ELOHIM_HAIR_ASSETS.basePlate}`),
        decodeAsset(`${assetBase}${ELOHIM_HAIR_ASSETS.hairBlack}`),
      ]).then(([plateOk, hairOk]) => {
        if (!cancelled && plateOk && hairOk) {
          rafId = window.requestAnimationFrame(() => { if (!cancelled) setHairStackReady(true); });
        }
      });
    }, 300);
    return () => { cancelled = true; window.clearTimeout(timerId); window.cancelAnimationFrame(rafId); };
  }, [assetBase]);

  return {
    hairStackReady,
    basePlateSrc: `${assetBase}${ELOHIM_HAIR_ASSETS.basePlate}`,
    hairSrc: `${assetBase}${ELOHIM_HAIR_ASSETS.hairBlack}`,
  };
}
