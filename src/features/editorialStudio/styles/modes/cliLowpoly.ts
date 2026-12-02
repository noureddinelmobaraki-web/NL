import type {
  StyleRenderContext,
  StyleRendererPlugin,
  TimedLine,
  WordTiming,
} from '../../types/editorial.types';
import { hasArabicText } from '../../utils/colorStudio';
import { buildUniformWords } from '../../utils/subtitleParser';
import { sampleStyleAudioReactive } from '../../engine/beatFxEngine';
import {
  computeStyleIntroWindow,
  drawStyleFullBackground,
  edClamp,
  edCubicBezier,
  edLerp,
  edSmoothstep,
  edStyleHash01,
  getFullFrameBgSource,
  getOrCreateCanvas,
  splitWordsBalanced,
} from '../../engine/compositor2D';

function drawCliLowPolyPlatonicSolid(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rad: number,
  kind: number,
  t: number,
  seed: number,
  S: number
): void {
  const rx = t * 0.55 + seed * 1.3;
  const ry = t * 0.72 + seed * 2.1;
  const cxR = Math.cos(rx);
  const sxR = Math.sin(rx);
  const cyR = Math.cos(ry);
  const syR = Math.sin(ry);
  const rot = (x: number, y: number, z: number) => {
    const y1 = y * cxR - z * sxR;
    const z1 = y * sxR + z * cxR;
    const x2 = x * cyR + z1 * syR;
    const z2 = -x * syR + z1 * cyR;
    return { x: cx + x2 * rad, y: cy + y1 * rad, z: z2 };
  };

  let v3: number[][];
  let faces: number[][];
  if (kind === 0) {
    v3 = [
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, 1],
      [-1, 0, 0],
      [0, 0, -1],
      [0, 1, 0],
    ];
    faces = [
      [0, 1, 2],
      [0, 2, 3],
      [0, 3, 4],
      [0, 4, 1],
      [5, 2, 1],
      [5, 3, 2],
      [5, 4, 3],
      [5, 1, 4],
    ];
  } else {
    v3 = [
      [0, -1.05, 0],
      [0.95, 0.65, 0.65],
      [-0.95, 0.65, 0.65],
      [0, 0.65, -0.98],
    ];
    faces = [
      [0, 1, 2],
      [0, 2, 3],
      [0, 3, 1],
      [1, 3, 2],
    ];
  }

  const pv = v3.map((p) => rot(p[0], p[1], p[2]));
  const sorted = faces
    .map((f, fi) => ({
      f,
      fi,
      z: (pv[f[0]].z + pv[f[1]].z + pv[f[2]].z) / 3,
    }))
    .sort((a, b) => a.z - b.z);
  const cols = [
    'rgba(234,234,240,0.78)',
    'rgba(181,120,255,0.62)',
    'rgba(255,217,166,0.72)',
    'rgba(156,158,176,0.68)',
  ];
  ctx.save();
  for (const tr of sorted) {
    const a = pv[tr.f[0]];
    const b = pv[tr.f[1]];
    const c = pv[tr.f[2]];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fillStyle = cols[tr.fi % cols.length];
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 18, 36, 0.65)';
    ctx.lineWidth = Math.max(1.0, 1.4 * S);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCliLowPolyWorld(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  envIdx: number,
  beatPulse: number,
  energy: number,
  hasMedia: boolean,
  S: number
): void {
  ctx.save();
  ctx.globalAlpha = hasMedia ? 0.72 : 1.0;
  const sg = ctx.createLinearGradient(0, 0, 0, H);
  if (envIdx === 0) {
    sg.addColorStop(0.0, '#C4CC62');
    sg.addColorStop(0.46, '#EE7B84');
    sg.addColorStop(1.0, '#1D1A3D');
  } else if (envIdx === 1) {
    sg.addColorStop(0.0, '#08111A');
    sg.addColorStop(0.48, '#281C4D');
    sg.addColorStop(1.0, '#090A14');
  } else if (envIdx === 2) {
    sg.addColorStop(0.0, '#FFF5C4');
    sg.addColorStop(0.44, '#D8D6E8');
    sg.addColorStop(1.0, '#2E3048');
  } else {
    sg.addColorStop(0.0, '#2292DC');
    sg.addColorStop(0.5, '#E5E57C');
    sg.addColorStop(1.0, '#112E1E');
  }
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Rising Crescent Moon in Midnight Neon Canyon (Env 1)
  if (envIdx === 1) {
    const mx = W * 0.5;
    const my = H * (0.37 - Math.sin(t * 0.15) * 0.03);
    const mr = 54 * S;
    ctx.save();
    ctx.fillStyle = '#FFF2A6';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1D183B';
    ctx.beginPath();
    ctx.arc(mx + mr * 0.34, my - mr * 0.16, mr * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating Low-Poly Platonic Solids in Sky
  for (let p = 0; p < 4; p++) {
    const px = W * (0.14 + p * 0.24) + Math.sin(t * 0.4 + p * 1.7) * 24 * S;
    const py = H * (0.16 + (p % 2) * 0.08) + Math.cos(t * 0.5 + p) * 14 * S;
    drawCliLowPolyPlatonicSolid(ctx, px, py, (22 + (p % 2) * 9) * S, p % 2, t, p + 3, S);
  }

  // 3D Procedural Symmetrical Valley / Gorge Heightfield Mesh rushing toward camera
  const rows = 15;
  const cols = 17;
  const fov = 560 * S;
  const zSpeed = 2.6;
  const zFrac = (t * zSpeed) % 1.0;
  const zRowIdxBase = Math.floor(t * zSpeed);
  const vpX = W * 0.5;
  const vpY = H * 0.43;

  const grid: Array<Array<{ x: number; y: number; absU: number; nVal: number }>> = [];
  for (let r = 0; r < rows; r++) {
    const zNorm = (rows - 1 - r + (1.0 - zFrac)) / rows;
    const zWorld = zNorm * 1150 * S;
    const persp = fov / (fov + zWorld);
    const worldRowId = zRowIdxBase + r;
    const rowPts: Array<{ x: number; y: number; absU: number; nVal: number }> = [];
    for (let c = 0; c < cols; c++) {
      const u = (c / (cols - 1)) * 2.0 - 1.0;
      const absU = Math.abs(u);
      const cliffMask = Math.pow(edClamp((absU - 0.14) / 0.86, 0, 1), 1.45);
      const nVal = edStyleHash01(worldRowId * 73 + c * 31);
      const audioBoost = 1.0 + beatPulse * 0.48 + energy * 0.22;
      const gorgeMult = envIdx >= 2 ? 1.55 : 1.0;
      const elev = cliffMask * (190 + nVal * 210) * S * audioBoost * gorgeMult;
      const wx = u * W * 1.32;
      const wy = 235 * S - elev;
      rowPts.push({
        x: vpX + wx * persp,
        y: vpY + wy * persp,
        absU,
        nVal,
      });
    }
    grid.push(rowPts);
  }

  const isWireframeEnv = envIdx === 0 || envIdx === 1;
  ctx.save();
  ctx.lineJoin = 'round';
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const p00 = grid[r][c];
      const p10 = grid[r][c + 1];
      const p01 = grid[r + 1][c];
      const p11 = grid[r + 1][c + 1];
      const shadeU = (p00.nVal + p10.nVal) * 0.5;
      let fillA: string;
      let fillB: string;
      let strokeHex: string;
      if (envIdx === 0) {
        fillA = 'rgba(43, 42, 90, 0.86)';
        fillB = 'rgba(31, 29, 71, 0.90)';
        strokeHex = c < cols / 2 ? '#B578FF' : '#FFD9A6';
      } else if (envIdx === 1) {
        fillA = 'rgba(14, 16, 34, 0.90)';
        fillB = 'rgba(22, 18, 46, 0.92)';
        strokeHex = r % 2 === 0 ? '#FF52A8' : '#FFB66B';
      } else if (envIdx === 2) {
        fillA = shadeU > 0.5 ? '#A5A6C8' : '#73769C';
        fillB = shadeU > 0.5 ? '#585B7D' : '#3D405B';
        strokeHex = 'rgba(28, 30, 46, 0.55)';
      } else {
        fillA = shadeU > 0.5 ? '#72BC59' : '#2F824D';
        fillB = shadeU > 0.5 ? '#266B3F' : '#173E29';
        strokeHex = 'rgba(12, 32, 20, 0.55)';
      }

      ctx.beginPath();
      ctx.moveTo(p00.x, p00.y);
      ctx.lineTo(p10.x, p10.y);
      ctx.lineTo(p01.x, p01.y);
      ctx.closePath();
      ctx.fillStyle = fillA;
      ctx.fill();
      ctx.strokeStyle = strokeHex;
      ctx.lineWidth = Math.max(1.0, (isWireframeEnv ? 1.55 : 1.1) * S);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(p10.x, p10.y);
      ctx.lineTo(p11.x, p11.y);
      ctx.lineTo(p01.x, p01.y);
      ctx.closePath();
      ctx.fillStyle = fillB;
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCliLowPolyArticulatedHand(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scaleH: number,
  t: number,
  beatPulse: number,
  mosaicProgress: number,
  isFarHand: boolean,
  S: number
): void {
  ctx.save();
  const breatheY = Math.sin(t * 2.1 + (isFarHand ? 1.5 : 0)) * 8 * S;
  ctx.translate(cx, baseY + breatheY);
  if (isFarHand) {
    ctx.rotate(Math.PI);
  }

  const u = scaleH / 480.0;

  if (mosaicProgress < 0.98) {
    const blk = Math.max(10 * S, (38 - mosaicProgress * 26) * S);
    ctx.fillStyle = '#FFFFFF';
    for (let by = -440 * u; by < 0; by += blk) {
      const rowW = (1.0 - Math.abs(by + 220 * u) / (280 * u)) * 185 * u;
      for (let bx = -rowW; bx <= rowW; bx += blk) {
        if (edStyleHash01(Math.round(bx * 7 + by * 13)) < mosaicProgress * 1.15) {
          ctx.fillRect(bx, by, blk * 0.92, blk * 0.92);
        }
      }
    }
    if (mosaicProgress < 0.72) {
      ctx.restore();
      return;
    }
  }

  const inkW = Math.max(1.5, 2.4 * S);
  const drawFacet = (pts: number[][], fillHex: string) => {
    ctx.beginPath();
    pts.forEach((p, idx) =>
      idx === 0 ? ctx.moveTo(p[0] * u, p[1] * u) : ctx.lineTo(p[0] * u, p[1] * u)
    );
    ctx.closePath();
    ctx.fillStyle = fillHex;
    ctx.fill();
    ctx.strokeStyle = '#11121A';
    ctx.lineWidth = inkW;
    ctx.stroke();
  };

  // Forearm & Wrist Low-Poly Armor Plates
  drawFacet([[-62, 20], [0, -55], [-52, -135]], '#9C9EB0');
  drawFacet([[62, 20], [0, -55], [52, -135]], '#4B4E62');
  drawFacet([[-62, 20], [62, 20], [0, -55]], '#EAEAF0');
  drawFacet([[-52, -135], [0, -55], [0, -155]], '#EAEAF0');
  drawFacet([[52, -135], [0, -55], [0, -155]], '#9C9EB0');

  // Faceted Palm Core Plates
  drawFacet([[-52, -135], [0, -155], [-74, -248]], '#EAEAF0');
  drawFacet([[0, -155], [52, -135], [70, -242]], '#9C9EB0');
  drawFacet([[-74, -248], [0, -155], [0, -268]], '#EAEAF0');
  drawFacet([[0, -155], [70, -242], [0, -268]], '#4B4E62');

  const curl = Math.sin(t * 2.4) * 5 + beatPulse * 9;
  const fingers = [
    { bx: -74, by: -222, ang: -0.46, len: 118, w: 26 },
    { bx: -54, by: -258, ang: -0.14, len: 158 - curl, w: 24 },
    { bx: -16, by: -268, ang: -0.02, len: 178 - curl, w: 25 },
    { bx: 22, by: -264, ang: 0.09, len: 162 - curl, w: 24 },
    { bx: 56, by: -248, ang: 0.22, len: 128 - curl, w: 21 },
  ];

  for (let f = 0; f < fingers.length; f++) {
    const fg = fingers[f];
    ctx.save();
    ctx.translate(fg.bx * u, fg.by * u);
    ctx.rotate(fg.ang);
    const s1 = fg.len * 0.48;
    const s2 = fg.len * 0.84;
    const s3 = fg.len;
    const hw = fg.w * 0.5;
    drawFacet([[-hw, 0], [0, -s1], [hw, 0]], '#EAEAF0');
    drawFacet([[-hw, 0], [-hw * 0.82, -s1], [0, -s1]], '#9C9EB0');
    drawFacet([[hw, 0], [0, -s1], [hw * 0.82, -s1]], '#4B4E62');
    drawFacet([[-hw * 0.82, -s1], [0, -s2], [hw * 0.82, -s1]], '#EAEAF0');
    drawFacet([[hw * 0.82, -s1], [0, -s2], [hw * 0.65, -s2]], '#4B4E62');
    drawFacet([[-hw * 0.65, -s2], [0, -s3], [hw * 0.65, -s2]], '#EAEAF0');

    ctx.strokeStyle = '#E86AD8';
    ctx.lineWidth = Math.max(1.8, (2.8 + beatPulse * 1.8) * S);
    ctx.beginPath();
    ctx.moveTo(-hw * u, 0);
    ctx.lineTo(hw * u, 0);
    ctx.moveTo(-hw * 0.82 * u, -s1 * u);
    ctx.lineTo(hw * 0.82 * u, -s1 * u);
    ctx.moveTo(-hw * 0.65 * u, -s2 * u);
    ctx.lineTo(hw * 0.65 * u, -s2 * u);
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = '#E86AD8';
  ctx.lineWidth = Math.max(2.0, (3.2 + beatPulse * 2.2) * S);
  ctx.beginPath();
  ctx.moveTo(-52 * u, -135 * u);
  ctx.lineTo(0, -155 * u);
  ctx.lineTo(52 * u, -135 * u);
  ctx.moveTo(0, -55 * u);
  ctx.lineTo(0, -268 * u);
  ctx.stroke();

  ctx.restore();
}

function applyCliVSyncRollTransition(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  W: number,
  H: number,
  rollU: number,
  S: number,
  runtimeCache: Map<string, unknown>
): void {
  if (rollU <= 0.01 || rollU >= 0.99) return;
  const rCv = getOrCreateCanvas(runtimeCache, 'cli_lowpoly:rollCv', W, H);
  const rCtx = rCv.getContext('2d')!;
  rCtx.clearRect(0, 0, W, H);
  rCtx.drawImage(sourceCanvas, 0, 0);

  const shiftY = Math.round(edCubicBezier(0.4, 0, 0.2, 1, rollU) * H);
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(rCv, 0, shiftY - H);
  ctx.drawImage(rCv, 0, shiftY);

  const barY = shiftY;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.fillRect(0, barY - 18 * S, W, 36 * S);
  ctx.fillStyle = 'rgba(160, 168, 190, 0.55)';
  ctx.fillRect(0, barY - 42 * S, W, 84 * S);
}

export const cliLowpolyStylePlugin: StyleRendererPlugin = {
  id: 'cli_lowpoly',
  name: 'Dual CLI & Low-Poly 3D',
  arabicLabel: 'طرفية CLI ويد ثلاثية الأبعاد',
  category: 'experimental',
  usesWebGL: false,

  render(params: StyleRenderContext): { activePhaseLabel?: string; activeWord?: string } {
    const {
      ctx,
      canvas,
      width: W,
      height: H,
      timeSec: t,
      durationSec,
      config: cfg,
      lines: cues,
      runtimeCache,
    } = params;
    const S = H / 1080.0;
    const totalDur = Math.max(1.0, durationSec || 18.2);
    const songProg = edClamp(t / totalDur, 0, 1);
    const ar = sampleStyleAudioReactive(params);
    const beatPulse = ar.pulse;

    // 1. Optional Full-Bleed Cover Media Underlay + 4 Cycling 3D Low-Poly / Wireframe Worlds
    const hasMedia = Boolean(getFullFrameBgSource(params));
    if (hasMedia) {
      drawStyleFullBackground(ctx, params, 0, 0, W, H, 'cli_lowpoly');
    }

    const envFloat = songProg * 4.0;
    const envIdx = Math.min(3, Math.floor(envFloat));
    const envFrac = envFloat - Math.floor(envFloat);
    let vsyncRollU = 0.0;
    if (envIdx > 0 && envFrac < 0.06) vsyncRollU = envFrac / 0.06;

    drawCliLowPolyWorld(ctx, W, H, t, envIdx, beatPulse, ar.energy, hasMedia, S);

    let activeCue: TimedLine | null = null;
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start - 0.04 && t <= cues[i].end + 0.22) {
        activeCue = cues[i];
        break;
      }
    }

    const envNames = [
      'Sunset Wireframe Valley',
      'Midnight Neon Canyon',
      'Alabaster Low-Poly Gorge',
      'Emerald Low-Poly Chasm',
    ];
    let activePhase = envNames[envIdx];
    let activeWordHud = '—';

    const fOut = cfg.fade.enabled ? Math.max(1.4, Number(cfg.fade.fadeOutSec) || 3.0) : 0.0;
    const tOutroStart = fOut > 0.05 ? Math.max(0.0, totalDur - fOut) : totalDur + 10.0;
    const inOutro = fOut > 0.05 && t >= tOutroStart;
    const introWin = computeStyleIntroWindow(cfg, cues);

    // 2. Second Far Hand floating in along Z to interlock fingers in final act / outro
    if (songProg > 0.78 || inOutro) {
      const reachU = inOutro ? 1.0 : edSmoothstep(0.78, 0.96, songProg);
      const farSc = edLerp(120 * S, 410 * S, reachU);
      const farY = edLerp(H * 0.43, H * 0.34, reachU);
      drawCliLowPolyArticulatedHand(ctx, W * 0.505, farY, farSc, t, beatPulse, 1.0, true, S);
    }

    // 3. Foreground Hero 3D Low-Poly Articulated Hand with Opening Mosaic Build
    const mosaicU = edClamp((t - 0.15) / 1.85, 0, 1);
    drawCliLowPolyArticulatedHand(ctx, W * 0.5, H * 1.02, 470 * S, t, beatPulse, mosaicU, false, S);

    // 4. Opening Full-Black CRT Interstitial Screen
    if (introWin && t >= introWin.start && t <= introWin.end) {
      const uOut = edClamp((t - (introWin.end - 0.24)) / 0.24, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1.0 - uOut;
      ctx.fillStyle = 'rgba(5, 7, 12, 0.92)';
      ctx.fillRect(0, 0, W, H);
      drawCliLowPolyPlatonicSolid(ctx, W * 0.5, H * 0.38, 52 * S, 0, t * 1.4, 1, S);
      const isRtl = hasArabicText(introWin.title);
      const disp = isRtl ? introWin.title : introWin.title.toUpperCase();
      const charsShown = Math.max(
        1,
        Math.floor(
          edClamp((t - introWin.start) / Math.max(0.3, (introWin.end - introWin.start) * 0.7), 0, 1) *
            disp.length
        )
      );
      const cursor = Math.floor(t * 4.5) % 2 === 0 ? '|' : ' ';
      const fPx = Math.round(44 * S);
      ctx.font = isRtl
        ? `700 ${fPx}px "EdArabicCondBold", "Cairo", sans-serif`
        : `700 ${fPx}px "EdTechMono", "JetBrains Mono", monospace`;
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
      ctx.shadowBlur = 8 * S;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isRtl ? disp : `> ${disp.slice(0, charsShown)}${cursor}`, W * 0.5, H * 0.56, W * 0.8);
      ctx.restore();
      activePhase = 'Intro • CRT Boot + Mosaic Hand';
      activeWordHud = disp;
    }

    // 5. DUAL-PERSONA LYRICS ENGINE
    if (!inOutro && cues.length > 0) {
      const startedCues: Array<{ cue: TimedLine; idx: number }> = [];
      for (let i = 0; i < cues.length; i++) {
        if (t >= cues[i].start - 0.02) startedCues.push({ cue: cues[i], idx: i });
      }

      // LEFT COLUMN: RETRO CLI TERMINAL LOG
      const cliHistory = startedCues.slice(-5);
      if (cliHistory.length > 0) {
        ctx.save();
        const boxX = W * 0.04;
        const boxY = H * 0.46;
        const boxW = W * 0.36;
        const boxH = H * 0.32;
        ctx.beginPath();
        ctx.rect(boxX - 8 * S, boxY - 8 * S, boxW + 16 * S, boxH + 16 * S);
        ctx.clip();

        const cliPx = Math.max(14, Math.round(23 * S));
        const lineStep = Math.round(36 * S);
        ctx.textBaseline = 'top';
        ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
        ctx.shadowBlur = 7 * S;

        let yRow = boxY + boxH - cliHistory.length * lineStep;
        yRow = Math.max(boxY + 4 * S, yRow);

        for (let h = 0; h < cliHistory.length; h++) {
          const entry = cliHistory[h];
          const c = entry.cue;
          const isLatest = h === cliHistory.length - 1 && t <= c.end + 0.6;
          const isRtl = hasArabicText(c.text);
          const fullTxt = isRtl ? String(c.text || '').trim() : String(c.text || '').trim().toUpperCase();
          const cDur = Math.max(0.25, c.end - c.start);
          const uType = isLatest ? edClamp((t - c.start) / (cDur * 0.72), 0, 1) : 1.0;
          const nChars = isLatest ? Math.max(1, Math.floor(uType * fullTxt.length)) : fullTxt.length;
          const cursor = isLatest && Math.floor(t * 5.0) % 2 === 0 ? '|' : '';
          const shown = isRtl ? fullTxt : `> ${fullTxt.slice(0, nChars)}${cursor}`;

          const topFade = edClamp((yRow - boxY) / (lineStep * 1.4), 0.18, 1.0);
          const ageFade = isLatest ? 1.0 : Math.max(0.32, 0.85 - (cliHistory.length - 1 - h) * 0.16);
          ctx.globalAlpha = topFade * ageFade;
          ctx.fillStyle = '#FFFFFF';
          ctx.font = isRtl
            ? `700 ${cliPx}px "EdArabicCondBold", "Cairo", sans-serif`
            : `700 ${cliPx}px "EdTechMono", "JetBrains Mono", monospace`;
          ctx.direction = isRtl ? 'rtl' : 'ltr';
          ctx.textAlign = isRtl ? 'right' : 'left';
          ctx.fillText(shown, isRtl ? boxX + boxW : boxX, yRow, boxW);
          yRow += lineStep;
        }
        ctx.restore();
      }

      // RIGHT COLUMN: EXPRESSIVE HUMAN BRUSH HANDWRITING
      if (activeCue) {
        const rawWords: WordTiming[] =
          activeCue.words && activeCue.words.length
            ? activeCue.words
            : buildUniformWords(activeCue.text, activeCue.start, activeCue.end);
        const isRtl = hasArabicText(activeCue.text);
        let curWordIdx = 0;
        for (let i = 0; i < rawWords.length; i++) {
          if (t >= Number(rawWords[i].start ?? activeCue.start) - 0.02) curWordIdx = i;
        }
        activeWordHud = String(
          rawWords[curWordIdx]?.text || rawWords[curWordIdx]?.word || activeCue.text
        ).trim();

        const uBrushIn = edClamp((t - activeCue.start) / 0.3, 0, 1);
        const uBrushOut = edClamp((t - activeCue.end) / 0.24, 0, 1);
        const brushAlpha = edSmoothstep(0, 1, uBrushIn) * (1.0 - edSmoothstep(0, 1, uBrushOut));

        if (brushAlpha > 0.01) {
          const rightCx = W * 0.775;
          const rightCy = H * 0.56 - (1.0 - uBrushIn) * 14 * S;
          const brushPx = Math.max(20, Math.round(38 * S));
          const dispLine = isRtl
            ? String(activeCue.text || '').trim()
            : String(activeCue.text || '').trim().toUpperCase();
          const linesR =
            rawWords.length > 4
              ? splitWordsBalanced(rawWords, 2).map((lw) =>
                  lw
                    .map((w) => {
                      const wt = w.text || w.word;
                      return isRtl ? wt : String(wt).toUpperCase();
                    })
                    .join(' ')
                )
              : [dispLine];

          ctx.save();
          ctx.translate(rightCx, rightCy);
          ctx.transform(1, -0.04, isRtl ? 0.08 : -0.18, 1, 0, 0);
          ctx.font = isRtl
            ? `400 ${Math.round(brushPx * 1.05)}px "EdArefRuqaa", "Aref Ruqaa", serif`
            : `400 ${brushPx}px "EdRoadRage", "EdReenieBeanie", cursive`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FFFFFF';
          ctx.shadowColor = 'rgba(255, 210, 248, 0.52)';
          ctx.shadowBlur = 12 * S;

          for (let ec = 2; ec >= 0; ec--) {
            const ecAlpha = brushAlpha * (ec === 0 ? 1.0 : ec === 1 ? 0.42 : 0.2);
            ctx.globalAlpha = ecAlpha;
            for (let li = 0; li < linesR.length; li++) {
              const ly = (li - (linesR.length - 1) * 0.5) * brushPx * 1.15 + ec * 28 * S;
              ctx.fillText(linesR[li], 0, ly, W * 0.32);
            }
          }
          ctx.restore();
        }
      }
    }

    // 6. Outro Interlocking Hands + Dual CLI/Brush Signature
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const sigText = String(cfg.fade.outroSignature || 'Nordine GB').trim() || 'Nordine GB';
      const isRtl = hasArabicText(sigText);
      const fadeA = 1.0 - edSmoothstep(0.7, 0.96, uOut);
      ctx.save();
      ctx.globalAlpha = fadeA;
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(232, 106, 216, 0.65)';
      ctx.shadowBlur = 10 * S;
      ctx.font = `700 ${Math.round(25 * S)}px "EdTechMono", "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.fillText(`> ${sigText.toUpperCase()}|`, W * 0.06, H * 0.56, W * 0.32);
      ctx.font = isRtl
        ? `400 ${Math.round(42 * S)}px "EdArefRuqaa", "Aref Ruqaa", serif`
        : `400 ${Math.round(44 * S)}px "EdRoadRage", cursive`;
      ctx.textAlign = 'center';
      ctx.fillText(isRtl ? sigText : sigText.toUpperCase(), W * 0.77, H * 0.56, W * 0.3);
      ctx.restore();
      activePhase = `Outro • Interlocking Low-Poly Hands (${Math.round(uOut * 100)}%)`;
      activeWordHud = sigText;
    }

    // 7. Analog CRT V-Sync Roll Wipe on Environment Transitions
    if (vsyncRollU > 0.01) {
      applyCliVSyncRollTransition(ctx, canvas, W, H, vsyncRollU, S, runtimeCache);
      activePhase = 'CRT V-Sync Roll Transition';
    }

    if (cfg.fade.enabled && cfg.fade.fadeInSec > 0.05) {
      const effFi = introWin
        ? Math.min(0.38, cfg.fade.fadeInSec * 0.3)
        : Math.min(0.9, cfg.fade.fadeInSec);
      if (t < effFi) {
        ctx.fillStyle = `rgba(0,0,0,${(1.0 - edSmoothstep(0, effFi, t)).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
    if (inOutro) {
      const uOut = edClamp((t - tOutroStart) / Math.max(0.1, fOut), 0, 1);
      const blk = edSmoothstep(0.84, 1.0, uOut);
      if (blk > 0.003) {
        ctx.fillStyle = `rgba(0,0,0,${blk.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    const activePhaseLabel = `${activePhase} • Dual CLI vs Brush Low-Poly`;
    runtimeCache.set('last:activePhase', activePhaseLabel);
    runtimeCache.set('last:activeWord', activeWordHud);
    return { activePhaseLabel, activeWord: activeWordHud };
  },

  dispose(runtimeCache: Map<string, unknown>): void {
    for (const k of Array.from(runtimeCache.keys())) {
      if (k.startsWith('cli_lowpoly:')) runtimeCache.delete(k);
    }
  },
};
