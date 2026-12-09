import { useCallback, type RefObject } from 'react';
import { TORCH_BAY_HEIGHT, TORCH_TOP_OFFSET } from '../constants/roomConfig';
import { getTorchDocX } from '../utils/roomLayoutMath';

const LIGHT_SCALE = 0.25;
const SPRITE_SIZE = 256;

let cachedLightHoleSprite: HTMLCanvasElement | null = null;
let cachedLightBloomSprite: HTMLCanvasElement | null = null;

function getLightHoleSprite(): HTMLCanvasElement | null {
  if (cachedLightHoleSprite) return cachedLightHoleSprite;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = SPRITE_SIZE / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 1.00)');
  grad.addColorStop(0.18, 'rgba(0, 0, 0, 0.94)');
  grad.addColorStop(0.38, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.60, 'rgba(0, 0, 0, 0.50)');
  grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.20)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.00)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  cachedLightHoleSprite = canvas;
  return canvas;
}

function getLightBloomSprite(): HTMLCanvasElement | null {
  if (cachedLightBloomSprite) return cachedLightBloomSprite;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = SPRITE_SIZE / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 212, 132, 0.42)');
  grad.addColorStop(0.28, 'rgba(255, 178, 76, 0.24)');
  grad.addColorStop(0.64, 'rgba(232, 126, 38, 0.09)');
  grad.addColorStop(1.0, 'rgba(210, 92, 18, 0.00)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  cachedLightBloomSprite = canvas;
  return canvas;
}

export interface UseRoomLightingCanvasOptions {
  shadowCanvasRef: RefObject<HTMLCanvasElement | null>;
  bloomCanvasRef: RefObject<HTMLCanvasElement | null>;
  lightsOn: boolean;
  litTorchCount: number;
}

export function useRoomLightingCanvas({
  shadowCanvasRef,
  bloomCanvasRef,
  lightsOn,
  litTorchCount,
}: UseRoomLightingCanvasOptions): {
  paintLightingNow: () => void;
  resizeCanvases: () => void;
} {
  const resizeCanvases = useCallback(() => {
    if (typeof window === 'undefined') return;
    const targetW = Math.max(1, Math.round(window.innerWidth * LIGHT_SCALE));
    const targetH = Math.max(1, Math.round(window.innerHeight * LIGHT_SCALE));

    const shadow = shadowCanvasRef.current;
    if (shadow && (shadow.width !== targetW || shadow.height !== targetH)) {
      shadow.width = targetW;
      shadow.height = targetH;
    }

    const bloom = bloomCanvasRef.current;
    if (bloom && (bloom.width !== targetW || bloom.height !== targetH)) {
      bloom.width = targetW;
      bloom.height = targetH;
    }
  }, [shadowCanvasRef, bloomCanvasRef]);

  const paintLightingNow = useCallback(() => {
    if (typeof window === 'undefined') return;
    const shadow = shadowCanvasRef.current;
    const bloom = bloomCanvasRef.current;
    if (!shadow || !bloom) return;

    const shadowCtx = shadow.getContext('2d');
    const bloomCtx = bloom.getContext('2d');
    if (!shadowCtx || !bloomCtx) return;

    const sw = shadow.width;
    const sh = shadow.height;
    const bw = bloom.width;
    const bh = bloom.height;

    shadowCtx.globalCompositeOperation = 'source-over';
    shadowCtx.clearRect(0, 0, sw, sh);
    shadowCtx.fillStyle = 'rgba(8, 4, 1, 0.90)';
    shadowCtx.fillRect(0, 0, sw, sh);

    bloomCtx.globalCompositeOperation = 'source-over';
    bloomCtx.clearRect(0, 0, bw, bh);

    if (!lightsOn || litTorchCount <= 0) {
      return;
    }

    const holeSprite = getLightHoleSprite();
    const bloomSprite = getLightBloomSprite();
    if (!holeSprite || !bloomSprite) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const sy = window.scrollY;

    const holeRDoc = vw < 640 ? 450 : Math.min(760, Math.max(540, vw * 0.58));
    const bloomRDoc = holeRDoc * 0.88;
    const maxRDoc = Math.max(holeRDoc, bloomRDoc);

    const firstIdx = Math.max(
      0,
      Math.floor((sy - maxRDoc - TORCH_TOP_OFFSET) / TORCH_BAY_HEIGHT),
    );
    const lastIdx = Math.min(
      litTorchCount - 1,
      Math.ceil((sy + vh + maxRDoc - TORCH_TOP_OFFSET) / TORCH_BAY_HEIGHT),
    );

    if (lastIdx < firstIdx) return;

    const torchDocX = getTorchDocX(vw);
    const cxScaled = torchDocX * LIGHT_SCALE;
    const holeR = holeRDoc * LIGHT_SCALE;
    const bloomR = bloomRDoc * LIGHT_SCALE;
    const holeDiam = holeR * 2;
    const bloomDiam = bloomR * 2;

    shadowCtx.globalCompositeOperation = 'destination-out';
    bloomCtx.globalCompositeOperation = 'lighter';

    for (let idx = firstIdx; idx <= lastIdx; idx += 1) {
      const torchDocY = TORCH_TOP_OFFSET + idx * TORCH_BAY_HEIGHT + 16;
      const cyScaled = (torchDocY - sy) * LIGHT_SCALE;

      shadowCtx.drawImage(
        holeSprite,
        cxScaled - holeR,
        cyScaled - holeR,
        holeDiam,
        holeDiam,
      );

      bloomCtx.drawImage(
        bloomSprite,
        cxScaled - bloomR,
        cyScaled - bloomR,
        bloomDiam,
        bloomDiam,
      );
    }

    shadowCtx.globalCompositeOperation = 'source-over';
    bloomCtx.globalCompositeOperation = 'source-over';
  }, [shadowCanvasRef, bloomCanvasRef, lightsOn, litTorchCount]);

  return { paintLightingNow, resizeCanvases };
}
