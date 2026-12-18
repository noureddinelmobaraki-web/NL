import { memo, useEffect, useRef } from 'react';

const TWO_PI = Math.PI * 2;

interface StarSpec {
  u: number;
  v: number;
  radius: number;
  baseAlpha: number;
  depth: number;
  sIdx: number;
  rgb: readonly [number, number, number];
  isBright: boolean;
  isVariable: boolean;
  pulseFreq: number;
  pulsePhase: number;
  vx: number;
  vy: number;
}

interface MeteorState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  born: number;
  life: number;
}

const SPECTRAL: readonly { rgb: readonly [number, number, number]; w: number }[] = [
  { rgb: [165, 200, 255], w: 0.14 },
  { rgb: [220, 234, 255], w: 0.24 },
  { rgb: [252, 252, 255], w: 0.30 },
  { rgb: [255, 244, 220], w: 0.18 },
  { rgb: [255, 214, 168], w: 0.10 },
  { rgb: [255, 184, 142], w: 0.04 },
];

export interface DeepSpaceCanvasProps {
  dimmed?: boolean;
  paused?: boolean;
}

export const DeepSpaceCanvas = memo(function DeepSpaceCanvas({
  dimmed = false,
  paused = false,
}: DeepSpaceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const loopControlRef = useRef<{ pause: () => void; resume: () => void } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let W = window.innerWidth;
    let H = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.35);

    let seed = 48512026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Pre-bake 6 crisp 64×64 diamond star sprites with pinpoint core + hairline 4-point optical diffraction spikes
    const STAR_SPRITES = SPECTRAL.map(({ rgb: [r, g, b] }) => {
      const S = 64;
      const HALF = 32;
      const sc = document.createElement('canvas');
      sc.width = S;
      sc.height = S;
      const sctx = sc.getContext('2d');
      if (sctx) {
        const gr = sctx.createRadialGradient(HALF, HALF, 0, HALF, HALF, HALF * 0.65);
        gr.addColorStop(0.0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.12, 'rgba(255,255,255,0.95)');
        gr.addColorStop(0.28, `rgba(${r},${g},${b},0.55)`);
        gr.addColorStop(0.62, `rgba(${r},${g},${b},0.10)`);
        gr.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
        sctx.fillStyle = gr;
        sctx.fillRect(0, 0, S, S);

        const drawSpike = (ang: number) => {
          sctx.save();
          sctx.translate(HALF, HALF);
          sctx.rotate(ang);
          const sg = sctx.createLinearGradient(-HALF * 0.94, 0, HALF * 0.94, 0);
          sg.addColorStop(0.0, `rgba(${r},${g},${b},0)`);
          sg.addColorStop(0.36, `rgba(${r},${g},${b},0.22)`);
          sg.addColorStop(0.5, 'rgba(255,255,255,0.92)');
          sg.addColorStop(0.64, `rgba(${r},${g},${b},0.22)`);
          sg.addColorStop(1.0, `rgba(${r},${g},${b},0)`);
          sctx.fillStyle = sg;
          sctx.fillRect(-HALF * 0.94, -0.75, HALF * 1.88, 1.5);
          sctx.restore();
        };
        drawSpike(0);
        drawSpike(Math.PI / 2);

        sctx.fillStyle = '#ffffff';
        sctx.beginPath();
        sctx.arc(HALF, HALF, 2.0, 0, TWO_PI);
        sctx.fill();
      }
      return sc;
    });

    const pickSpectralIdx = () => {
      const r = rand();
      let acc = 0;
      for (let i = 0; i < SPECTRAL.length; i++) {
        acc += SPECTRAL[i].w;
        if (r <= acc) return i;
      }
      return 2;
    };

    const STAR_COUNT = 850;
    const STARS: StarSpec[] = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      const inMilkyWay = rand() < 0.34;
      let u: number;
      let v: number;
      if (inMilkyWay) {
        const t = rand();
        const spread = (rand() + rand() + rand() - 1.5) * 0.22;
        u = t;
        v = 0.78 - t * 0.56 + spread;
      } else {
        u = rand();
        v = rand();
      }
      const p = rand();
      const mag = Math.pow(p, 5.0);
      const sIdx = pickSpectralIdx();
      const isVariable = rand() < 0.24;
      const isDrifter = rand() < 0.12;
      const driftAngle = rand() * TWO_PI;
      const driftSpeed = isDrifter ? 2.5 + rand() * 6.0 : 0;

      STARS.push({
        u,
        v,
        radius: 0.45 + mag * 1.85,
        baseAlpha: 0.22 + Math.pow(p, 2.0) * 0.78,
        depth: 0.2 + rand() * 0.8,
        sIdx,
        rgb: SPECTRAL[sIdx].rgb,
        isBright: mag > 0.68,
        isVariable,
        pulseFreq: isVariable ? 0.45 + rand() * 1.35 : 0.25 + rand() * 0.7,
        pulsePhase: rand() * TWO_PI,
        vx: Math.cos(driftAngle) * driftSpeed,
        vy: Math.sin(driftAngle) * driftSpeed,
      });
    }

    let meteor: MeteorState | null = null;
    let nextMeteorAt = performance.now() + 2800;

    const milkyCanvas = document.createElement('canvas');
    const rebuildMilkyWay = () => {
      milkyCanvas.width = Math.max(1, Math.floor(W * 0.35));
      milkyCanvas.height = Math.max(1, Math.floor(H * 0.35));
      const mctx = milkyCanvas.getContext('2d');
      if (!mctx) return;
      const mw = milkyCanvas.width;
      const mh = milkyCanvas.height;
      mctx.fillStyle = '#000000';
      mctx.fillRect(0, 0, mw, mh);
      mctx.save();
      mctx.translate(mw * 0.5, mh * 0.5);
      mctx.rotate(-0.46);
      const band = mctx.createLinearGradient(0, -mh * 0.36, 0, mh * 0.36);
      band.addColorStop(0, 'rgba(0,0,0,0)');
      band.addColorStop(0.32, 'rgba(16, 26, 46, 0.12)');
      band.addColorStop(0.5, 'rgba(28, 42, 68, 0.17)');
      band.addColorStop(0.68, 'rgba(20, 30, 50, 0.10)');
      band.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = band;
      mctx.fillRect(-mw, -mh * 0.36, mw * 2, mh * 0.72);
      mctx.restore();
    };

    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.35);
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rebuildMilkyWay();
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const cam = { tx: 0, ty: 0, x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      cam.tx = (e.clientX / Math.max(W, 1) - 0.5) * -30;
      cam.ty = (e.clientY / Math.max(H, 1) - 0.5) * -20;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    let lastDraw = 0;

    const drawFrame = (now: number) => {
      if (document.hidden || pausedRef.current) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(drawFrame);
      if (now - lastDraw < 31) return; // 30fps starfield cadence
      lastDraw = now;

      const t = now * 0.001;
      cam.x += (cam.tx - cam.x) * 0.08;
      cam.y += (cam.ty - cam.y) * 0.08;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(milkyCanvas, 0, 0, W, H);

      const baseDriftX = t * 2.8;
      const baseDriftY = t * 0.6;

      for (let i = 0; i < STAR_COUNT; i++) {
        const s = STARS[i];
        const sx = (((s.u * W + (baseDriftX + s.vx * t) * s.depth + cam.x * s.depth) % W) + W) % W;
        const sy = (((s.v * H + (baseDriftY + s.vy * t) * s.depth + cam.y * s.depth) % H) + H) % H;

        let lumFactor: number;
        if (s.isVariable) {
          const wave = 0.5 + 0.5 * Math.sin(t * s.pulseFreq + s.pulsePhase);
          lumFactor = 0.22 + 0.78 * wave * wave;
        } else {
          lumFactor = 0.82 + 0.18 * Math.sin(t * s.pulseFreq + s.pulsePhase);
        }

        const alpha = Math.min(1, s.baseAlpha * lumFactor);

        if (s.isBright || (s.isVariable && lumFactor > 0.86 && s.radius > 1.0)) {
          const sz = s.radius * (12.5 + lumFactor * 5.0);
          ctx.globalAlpha = alpha;
          ctx.drawImage(STAR_SPRITES[s.sIdx], sx - sz * 0.5, sy - sz * 0.5, sz, sz);
          ctx.globalAlpha = 1;
        } else {
          const [r, g, b] = s.rgb;
          ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(2)})`;
          ctx.fillRect(sx, sy, s.radius, s.radius);
        }
      }

      if (!meteor && now >= nextMeteorAt) {
        const ang = 0.45 + Math.random() * 0.55;
        meteor = {
          x: W * (0.15 + Math.random() * 0.75),
          y: H * (0.05 + Math.random() * 0.35),
          vx: Math.cos(ang) * (420 + Math.random() * 240),
          vy: Math.sin(ang) * (420 + Math.random() * 240),
          len: 55 + Math.random() * 55,
          born: now,
          life: 620 + Math.random() * 320,
        };
      }
      if (meteor) {
        const age = now - meteor.born;
        const p = age / meteor.life;
        if (p >= 1) {
          meteor = null;
          nextMeteorAt = now + 4500 + Math.random() * 6500;
        } else {
          const dtM = age * 0.001;
          const mx = meteor.x + meteor.vx * dtM;
          const my = meteor.y + meteor.vy * dtM;
          const spd = Math.hypot(meteor.vx, meteor.vy) || 1;
          const tx = mx - (meteor.vx / spd) * meteor.len;
          const ty = my - (meteor.vy / spd) * meteor.len;
          const fade = Math.sin(p * Math.PI);
          ctx.strokeStyle = `rgba(215, 238, 255, ${(fade * 0.75).toFixed(2)})`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
      }
    };

    const resume = () => {
      if (!document.hidden && !pausedRef.current && !rafId) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };
    const pause = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    loopControlRef.current = { pause, resume };

    const onVis = () => {
      if (document.hidden) {
        pause();
      } else {
        resume();
      }
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        resize();
        lastDraw = 0;
        resume();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', onPageShow);
    resume();

    return () => {
      loopControlRef.current = null;
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pageshow', onPageShow);
      pause();
    };
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      loopControlRef.current?.pause();
    } else {
      loopControlRef.current?.resume();
    }
  }, [paused]);

  return (
    <canvas
      ref={canvasRef}
      className={`nl-space-canvas${dimmed ? ' is-dimmed' : ''}`}
      aria-hidden="true"
    />
  );
});
