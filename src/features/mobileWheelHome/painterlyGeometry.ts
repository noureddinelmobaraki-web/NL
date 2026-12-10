/**
 * Deterministic seeded dry-brush SVG vector geometry helpers for MobileWheelHome.
 * Uses pure math (smooth quadratic Bezier curves + tapered bristle wisps) with zero SVG filters.
 */

export interface InkSpeck {
  x: number;
  y: number;
  r: number;
}

export interface PaintedWedgeData {
  bodyD: string;
  wisps: string[];
  specks: InkSpeck[];
}

export interface CrimsonBrushSwipeData {
  mainD: string;
  tails: string[];
}

export interface PaintedHubPaths {
  ringD: string;
  dryArc1: string;
  dryArc2: string;
}

export interface PaintedCardFrame {
  cssClip: string;
  rimPoints: string;
  tails: string[];
}

const DEG_TO_RAD = Math.PI / 180;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function seededRand(seed: number): () => number {
  let state = Math.floor(Math.abs(seed)) % 2147483647;
  if (state <= 0) state = 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function polar(r: number, deg: number): [number, number] {
  const rad = deg * DEG_TO_RAD;
  return [round2(r * Math.cos(rad)), round2(r * Math.sin(rad))];
}

export function smoothClosedPath(pts: ReadonlyArray<[number, number]>): string {
  const n = pts.length;
  if (n < 3) return '';

  const firstMidX = round2((pts[n - 1][0] + pts[0][0]) * 0.5);
  const firstMidY = round2((pts[n - 1][1] + pts[0][1]) * 0.5);

  const parts: string[] = [`M ${firstMidX} ${firstMidY}`];

  for (let i = 0; i < n; i += 1) {
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const midX = round2((curr[0] + next[0]) * 0.5);
    const midY = round2((curr[1] + next[1]) * 0.5);
    parts.push(`Q ${round2(curr[0])} ${round2(curr[1])} ${midX} ${midY}`);
  }

  parts.push('Z');
  return parts.join(' ');
}

export function bristleWispPath(
  rBase: number,
  degStart: number,
  degLen: number,
  baseWidth: number,
  rDrift: number,
): string {
  const steps = 4;
  const upper: Array<[number, number]> = [];
  const lower: Array<[number, number]> = [];

  for (let i = 0; i < steps; i += 1) {
    const t = i / steps;
    const deg = degStart + degLen * t;
    const rCenter = rBase + rDrift * t;
    const halfW = baseWidth * 0.5 * Math.pow(1 - t, 1.3);
    upper.push(polar(rCenter + halfW, deg));
    lower.push(polar(rCenter - halfW, deg));
  }

  const tip = polar(rBase + rDrift, degStart + degLen);
  const pts: Array<[number, number]> = [...upper, tip, ...lower.reverse()];
  return smoothClosedPath(pts);
}

export function buildPaintedWedgeData(
  seed: number,
  startDeg: number,
  endDeg: number,
  rIn: number,
  rOut: number,
): PaintedWedgeData {
  const rand = seededRand(seed);
  const spanDeg = endDeg - startDeg;
  const rSpan = rOut - rIn;

  const pts: Array<[number, number]> = [];

  // 10 outer arc steps with gentle sine swell + seeded wobble
  const outerSteps = 10;
  for (let i = 0; i <= outerSteps; i += 1) {
    const t = i / outerSteps;
    const deg = startDeg + spanDeg * t;
    const swell = Math.sin(t * Math.PI) * 2.2;
    const wobble = (rand() - 0.5) * 3.4;
    pts.push(polar(rOut + swell + wobble, deg));
  }

  // Midpoint on trailing radial edge
  const midRRight = rIn + rSpan * (0.48 + (rand() - 0.5) * 0.08);
  const midDegRight = endDeg + (rand() - 0.5) * 1.1;
  pts.push(polar(midRRight, midDegRight));

  // 6 inner arc steps returning from endDeg to startDeg
  const innerSteps = 6;
  for (let j = 0; j <= innerSteps; j += 1) {
    const t = j / innerSteps;
    const deg = endDeg - spanDeg * t;
    const swell = Math.sin(t * Math.PI) * 1.1;
    const wobble = (rand() - 0.5) * 2.2;
    pts.push(polar(rIn - swell + wobble, deg));
  }

  // Midpoint on leading radial edge
  const midRLeft = rIn + rSpan * (0.52 + (rand() - 0.5) * 0.08);
  const midDegLeft = startDeg + (rand() - 0.5) * 1.1;
  pts.push(polar(midRLeft, midDegLeft));

  const bodyD = smoothClosedPath(pts);

  // Bristle-split wisps: 3 trailing past startDeg, 3 past endDeg, 1 outer dry-brush ridge
  const wisps: string[] = [];
  const trackFractions = [0.24, 0.54, 0.82];

  for (let i = 0; i < 3; i += 1) {
    const rPos = rIn + rSpan * (trackFractions[i] + (rand() - 0.5) * 0.09);
    const len = -(2.4 + rand() * 4.4);
    const width = 2.0 + rand() * 2.4;
    const drift = (rand() - 0.5) * 2.6;
    wisps.push(bristleWispPath(rPos, startDeg + 0.6, len, width, drift));
  }

  for (let i = 0; i < 3; i += 1) {
    const rPos = rIn + rSpan * (trackFractions[i] + (rand() - 0.5) * 0.09);
    const len = 2.4 + rand() * 4.4;
    const width = 2.0 + rand() * 2.4;
    const drift = (rand() - 0.5) * 2.6;
    wisps.push(bristleWispPath(rPos, endDeg - 0.6, len, width, drift));
  }

  // 1 subtle outer dry-brush ridge streak
  const ridgeStart = startDeg + spanDeg * (0.14 + rand() * 0.16);
  const ridgeLen = spanDeg * (0.48 + rand() * 0.22);
  wisps.push(bristleWispPath(rOut + 2.2 + rand() * 1.4, ridgeStart, ridgeLen, 2.2, (rand() - 0.5) * 2.2));

  // 2 micro ink specks near the lifted brush ends
  const [sx1, sy1] = polar(rIn + rSpan * (0.28 + rand() * 0.52), startDeg - (3.2 + rand() * 3.8));
  const [sx2, sy2] = polar(rIn + rSpan * (0.28 + rand() * 0.52), endDeg + (3.2 + rand() * 3.8));
  const specks: InkSpeck[] = [
    { x: sx1, y: sy1, r: round2(0.95 + rand() * 0.85) },
    { x: sx2, y: sy2, r: round2(0.95 + rand() * 0.85) },
  ];

  return { bodyD, wisps, specks };
}

export function buildCrimsonBrushSwipe(
  seed: number,
  startDeg: number,
  endDeg: number,
  rBase: number,
): CrimsonBrushSwipeData {
  const rand = seededRand(seed);
  const spanDeg = endDeg - startDeg;
  const steps = 14;
  const maxHalfThickness = 6.2;

  const outerPts: Array<[number, number]> = [];
  const innerPts: Array<[number, number]> = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const deg = startDeg + spanDeg * t;
    const envelope = Math.pow(Math.sin(t * Math.PI), 0.65);
    const halfThick = Math.max(0.55, maxHalfThickness * envelope + (rand() - 0.5) * 1.15 * envelope);
    const centerDrift = (rand() - 0.5) * 1.35;
    outerPts.push(polar(rBase + centerDrift + halfThick, deg));
    innerPts.push(polar(rBase + centerDrift - halfThick, deg));
  }

  const mainD = smoothClosedPath([...outerPts, ...innerPts.reverse()]);

  const tails: string[] = [
    bristleWispPath(rBase + 2.1, startDeg + 1.2, -(4.2 + rand() * 4.5), 2.5, 1.3 + rand() * 1.1),
    bristleWispPath(rBase - 2.2, startDeg + 1.5, -(3.4 + rand() * 3.8), 2.0, -(1.1 + rand() * 1.0)),
    bristleWispPath(rBase + 2.0, endDeg - 1.2, 4.2 + rand() * 4.5, 2.5, 1.2 + rand() * 1.1),
    bristleWispPath(rBase - 2.1, endDeg - 1.5, 3.4 + rand() * 3.8, 2.0, -(1.2 + rand() * 1.0)),
  ];

  return { mainD, tails };
}

export function buildPaintedHubPaths(rHub = 52): PaintedHubPaths {
  const rand = seededRand(9041);
  const count = 24;
  const pts: Array<[number, number]> = [];

  for (let i = 0; i < count; i += 1) {
    const deg = (i / count) * 360;
    const harmonic = Math.sin(deg * 3 * DEG_TO_RAD) * 0.9 + Math.cos(deg * 5 * DEG_TO_RAD) * 0.65;
    const wobble = (rand() - 0.5) * 2.6;
    pts.push(polar(rHub + harmonic + wobble, deg));
  }

  const ringD = smoothClosedPath(pts);
  const dryArc1 = bristleWispPath(rHub + 2.6, -58, 92, 2.8, 1.2);
  const dryArc2 = bristleWispPath(rHub + 2.2, 124, 84, 2.4, -1.1);

  return { ringD, dryArc1, dryArc2 };
}

function buildCornerTailPath(
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  baseHalfWidth: number,
): string {
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  const p0x = round2(x0 + nx * baseHalfWidth);
  const p0y = round2(y0 + ny * baseHalfWidth);
  const p1x = round2(x0 - nx * baseHalfWidth);
  const p1y = round2(y0 - ny * baseHalfWidth);

  const midX = round2(x0 + dx * 0.55);
  const midY = round2(y0 + dy * 0.55);
  const midUpperX = round2(midX + nx * baseHalfWidth * 0.35);
  const midUpperY = round2(midY + ny * baseHalfWidth * 0.35);
  const midLowerX = round2(midX - nx * baseHalfWidth * 0.35);
  const midLowerY = round2(midY - ny * baseHalfWidth * 0.35);

  const tipX = round2(x0 + dx);
  const tipY = round2(y0 + dy);

  return `M ${p0x} ${p0y} Q ${midUpperX} ${midUpperY} ${tipX} ${tipY} Q ${midLowerX} ${midLowerY} ${p1x} ${p1y} Z`;
}

export function buildPaintedCardFrame(seed: number): PaintedCardFrame {
  const rand = seededRand(seed);
  const jitter = (amount: number) => (rand() - 0.5) * amount;

  const pts: Array<[number, number]> = [
    [round2(2.2 + jitter(1.6)), round2(2.1 + jitter(1.6))],
    [round2(34 + jitter(4.0)), round2(1.0 + jitter(1.2))],
    [round2(68 + jitter(4.0)), round2(1.2 + jitter(1.2))],
    [round2(97.8 + jitter(1.6)), round2(2.2 + jitter(1.6))],
    [round2(98.9 + jitter(1.2)), round2(50 + jitter(6.0))],
    [round2(97.6 + jitter(1.6)), round2(97.8 + jitter(1.6))],
    [round2(66 + jitter(4.0)), round2(98.9 + jitter(1.2))],
    [round2(32 + jitter(4.0)), round2(98.7 + jitter(1.2))],
    [round2(2.3 + jitter(1.6)), round2(97.6 + jitter(1.6))],
    [round2(1.1 + jitter(1.2)), round2(50 + jitter(6.0))],
  ];

  const cssClip = `polygon(${pts.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
  const rimPoints = pts.map(([x, y]) => `${x},${y}`).join(' ');

  const tr = pts[3];
  const bl = pts[8];

  const tails: string[] = [
    // 2 top-right brush-lift corner tails
    buildCornerTailPath(tr[0] - 1.2, tr[1] + 0.6, 4.2 + rand() * 2.2, -(1.2 + rand() * 1.4), 1.15),
    buildCornerTailPath(tr[0] - 0.4, tr[1] + 2.4, 3.0 + rand() * 1.8, 1.4 + rand() * 1.2, 0.85),
    // 2 bottom-left brush-lift corner tails
    buildCornerTailPath(bl[0] + 1.2, bl[1] - 0.6, -(4.2 + rand() * 2.2), 1.2 + rand() * 1.4, 1.15),
    buildCornerTailPath(bl[0] + 0.4, bl[1] - 2.4, -(3.0 + rand() * 1.8), -(1.4 + rand() * 1.2), 0.85),
  ];

  return { cssClip, rimPoints, tails };
}
