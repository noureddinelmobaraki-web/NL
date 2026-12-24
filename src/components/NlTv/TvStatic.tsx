/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useEffect, useRef } from "react";
import { getGlassTier } from "../../core/glassTier";

interface TvStaticProps {
  active: boolean; // True when channel is playing (highly dimmed noise), False when no channel is playing (prominent noise)
}

export function TvStatic({ active }: TvStaticProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const W = 160;
    const H = 90;
    canvas.width = W;
    canvas.height = H;

    const imgMeta = ctx.createImageData(W, H);
    const data = imgMeta.data;
    const len = data.length;

    const renderStaticFrame = () => {
      for (let i = 0; i < len; i += 4) {
        const val = (Math.random() * 255) | 0;
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
        data[i + 3] = 255;
      }
      ctx.putImageData(imgMeta, 0, 0);
    };

    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tier = getGlassTier();
    const shouldAnimate = !active && !reduceMotion && tier !== "lite";
    const frameIntervalMs = tier === "frost" ? 1000 / 12 : 1000 / 24;

    renderStaticFrame();
    if (!shouldAnimate) {
      return undefined;
    }

    let rafId = 0;
    let lastTime = 0;

    const draw = (timestamp: number) => {
      if (typeof document !== "undefined" && document.hidden) {
        rafId = 0;
        return;
      }
      if (timestamp - lastTime > frameIntervalMs) {
        renderStaticFrame();
        lastTime = timestamp;
      }
      rafId = requestAnimationFrame(draw);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTime = 0;
        rafId = requestAnimationFrame(draw);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    if (!document.hidden) {
      rafId = requestAnimationFrame(draw);
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [active]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 w-full h-full transform scale-100 origin-center"
      style={{
        imageRendering: "pixelated",
        opacity: active ? 0.08 : 0.45,
        zIndex: 0,
        transition: "opacity 0.8s ease-in-out"
      }}
    />
  );
}
