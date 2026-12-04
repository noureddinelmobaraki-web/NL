/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

export const ORB_VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

export const ORB_FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform vec2 uResolution;
  uniform vec2 uBgSize;
  uniform float uHasBgTex;
  uniform sampler2D uBgTex;

  uniform float uTime;
  uniform float uInput;
  uniform float uOutput;
  uniform float uBass;
  uniform float uMid;
  uniform float uTreble;
  uniform float uListening;
  uniform float uThinking;
  uniform float uSpeaking;
  uniform float uConnecting;
  uniform float uReducedMotion;
  uniform float uMorph;       // 0 = NL mercury, 1 = active reactive mercury orb
  uniform float uBirth;       // 0..1 opening birth expansion

  uniform vec2 uEntityCenter; // (cx, cy) CSS px
  uniform vec2 uBoxHalf;      // (halfW, halfH) CSS px
  uniform float uCornerR;     // corner radius CSS px
  uniform float uFrameBlend;  // 0 = orb/note, 1 = expanded frame (video/poetry/art)
  uniform float uNoteBlend;   // 0 = sphere/frame, 1 = 3D liquid-glass musical note
  uniform float uMercuryVis;  // 1 = show inner NL/orb mercury, 0 = hidden

  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  float sdCapsule3D(vec3 p, vec3 a, vec3 b, float r) {
    vec3 pa = p - a;
    vec3 ba = b - a;
    float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
    return length(pa - ba * h) - r;
  }

  float sdSegment2D(vec2 p, vec2 a, vec2 b, float r) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
    return length(pa - ba * h) - r;
  }

  float sdRoundBox2D(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  // Vivid Self-Luminous Royal Glass Palette:
  // Smoothly cycles between Electric Purple -> Luminous Crimson -> Imperial Royal Red
  vec3 getRoyalGlassGlowColor(float t, vec3 n) {
    vec3 purple  = vec3(0.62, 0.10, 1.00);
    vec3 crimson = vec3(0.98, 0.06, 0.44);
    vec3 royalRd = vec3(1.00, 0.06, 0.14);

    float cyc = mod(t * 0.14 + n.x * 0.12 - n.y * 0.08, 3.0);
    if (cyc < 1.0) {
      return mix(purple, crimson, smoothstep(0.0, 1.0, cyc));
    } else if (cyc < 2.0) {
      return mix(crimson, royalRd, smoothstep(0.0, 1.0, cyc - 1.0));
    }
    return mix(royalRd, purple, smoothstep(0.0, 1.0, cyc - 2.0));
  }

  float surfaceWave(vec3 dir, float t) {
    float motion = mix(1.0, 0.22, uReducedMotion);
    float birthRipple = sin(uBirth * 3.14159265) * 0.030 * sin(dir.y * 5.0 - t * 8.0);
    float idle = sin(t * 1.3 + dir.y * 2.2) * 0.011 + cos(t * 0.9 - dir.x * 2.0) * 0.006;
    float listen = uListening * uInput * 0.068 * sin(dir.y * 6.5 - t * 4.8) * cos(dir.x * 5.0 + t * 3.2);
    float bassRipple = uBass * 0.062 * sin(dir.y * 3.4 + t * 4.6);
    float midRipple = uMid * 0.048 * sin(dir.x * 7.2 - t * 5.8) * cos(dir.z * 5.4 + t * 4.0);
    float trebleRipple = uTreble * 0.032 * sin((dir.x + dir.y) * 14.0 + t * 9.5);
    float thinkSwirl = (uThinking + uConnecting * 0.65) * 0.036 * sin(atan(dir.y, dir.x) * 3.0 + dir.z * 4.2 - t * 3.6);
    return (birthRipple + idle + listen + bassRipple + midRipple + trebleRipple + thinkSwirl) * motion;
  }

  // Sculpted 3D-Bevel Liquid-Glass Musical Note SDF in CSS px
  float sdMusicNotePx(vec2 localPx, float scalePx, float t) {
    float motion = mix(1.0, 0.22, uReducedMotion);
    float sway = (sin(t * 2.3) * 0.055 + (uBass - 0.35) * 0.09) * motion;
    float cs = cos(sway), sn = sin(sway);
    vec2 p = (mat2(cs, -sn, sn, cs) * localPx) / max(20.0, scalePx);

    // 1. Tilted elliptical note head pulsing with Bass
    float headPulse = 1.0 + (uBass * 0.18 + uOutput * 0.06) * motion;
    vec2 hp = p - vec2(-0.22, -0.44);
    float ca = cos(0.42), sa = sin(0.42);
    hp = mat2(ca, -sa, sa, ca) * hp;
    float dHead = (length(vec2(hp.x / (0.35 * headPulse), hp.y / (0.245 * headPulse))) - 1.0) * 0.25 * headPulse;

    // 2. Vertical stem rippling with Mid
    float stemWave = sin(p.y * 6.5 - t * 7.5) * uMid * 0.042 * motion;
    vec2 sp = vec2(p.x - stemWave, p.y);
    float dStem = sdSegment2D(sp, vec2(0.055, -0.34), vec2(0.055, 0.64), 0.072 + uBass * 0.012);

    // 3. Calligraphic musical flag fluttering with Treble
    float flutter = sin(t * 10.5 - p.y * 5.0) * (0.014 + uTreble * 0.052) * motion;
    vec2 f0 = vec2(0.055, 0.64);
    vec2 f1 = vec2(0.38 + flutter * 0.6, 0.44 + uMid * 0.03);
    vec2 f2 = vec2(0.46 + flutter, 0.14 - uBass * 0.04);
    vec2 f3 = vec2(0.28 + flutter * 1.2, -0.06 - uTreble * 0.03);

    float dFlag1 = sdSegment2D(p, f0, f1, 0.078 + uMid * 0.012);
    float dFlag2 = sdSegment2D(p, f1, f2, 0.064 + uTreble * 0.010);
    float dFlag3 = sdSegment2D(p, f2, f3, 0.042);
    float dFlag = smin(smin(dFlag1, dFlag2, 0.085), dFlag3, 0.085);

    float dNote = smin(dHead, dStem, 0.075);
    dNote = smin(dNote, dFlag, 0.065);

    float bodyRipple = sin(p.y * 12.0 - t * 6.5) * (0.004 + uMid * 0.014 + uTreble * 0.008) * motion;
    return (dNote + bodyRipple) * scalePx;
  }

  float evalEntitySdf(vec2 localPx, vec2 halfPx, float cornerPx, float noteScale, float dispPx, float t) {
    float dBox = sdRoundBox2D(localPx, halfPx, cornerPx) - dispPx;
    if (uNoteBlend <= 0.001) {
      return dBox;
    }
    float dNote = sdMusicNotePx(localPx, noteScale, t);
    float easeN = uNoteBlend * uNoteBlend * (3.0 - 2.0 * uNoteBlend);
    return mix(dBox, dNote, easeN);
  }

  vec2 screenToBgCoverUv(vec2 screenUv) {
    float vpAspect = uResolution.x / max(1.0, uResolution.y);
    float bgAspect = uBgSize.x / max(1.0, uBgSize.y);
    vec2 uv = screenUv;
    if (vpAspect > bgAspect) {
      float scale = bgAspect / vpAspect;
      uv.y = (uv.y - 0.5) * scale + 0.5;
    } else {
      float scale = vpAspect / bgAspect;
      uv.x = (uv.x - 0.5) * scale + 0.5;
    }
    return vec2(clamp(uv.x, 0.002, 0.998), clamp(1.0 - uv.y, 0.002, 0.998));
  }

  // True 2-wall background refraction (Back wall + Front wall)
  vec3 sampleDualWallBackground(vec2 screenUv, vec3 n, vec3 refrG, float ndv, float strengthScale) {
    if (uHasBgTex < 0.5) {
      return vec3(0.26, 0.24, 0.16);
    }
    vec2 baseUv = screenToBgCoverUv(screenUv);
    float lensStrength = (0.044 + 0.068 * (1.0 - ndv)) * strengthScale;
    vec2 refrShift = (refrG.xy * 0.65 - n.xy * 0.35) * lensStrength;
    vec2 centerUv = clamp(baseUv + refrShift, vec2(0.004), vec2(0.996));

    float blurR = (0.0065 + 0.012 * (1.0 - ndv)) * mix(1.0, 0.65, uFrameBlend);
    float chroma = 0.0048 * (1.0 - ndv * 0.6) * strengthScale;

    vec3 c0 = texture2D(uBgTex, centerUv).rgb;
    vec3 c1 = texture2D(uBgTex, clamp(centerUv + vec2(blurR, blurR * 0.55), vec2(0.004), vec2(0.996))).rgb;
    vec3 c2 = texture2D(uBgTex, clamp(centerUv + vec2(-blurR, blurR * 0.55), vec2(0.004), vec2(0.996))).rgb;
    vec3 c3 = texture2D(uBgTex, clamp(centerUv + vec2(blurR * 0.55, -blurR), vec2(0.004), vec2(0.996))).rgb;
    vec3 c4 = texture2D(uBgTex, clamp(centerUv + vec2(-blurR * 0.55, -blurR), vec2(0.004), vec2(0.996))).rgb;

    vec3 softBg = c0 * 0.36 + (c1 + c2 + c3 + c4) * 0.16;
    float rCh = texture2D(uBgTex, clamp(centerUv + vec2(chroma, 0.0), vec2(0.004), vec2(0.996))).r;
    float bCh = texture2D(uBgTex, clamp(centerUv - vec2(chroma, 0.0), vec2(0.004), vec2(0.996))).b;
    return vec3(mix(softBg.r, rCh, 0.48), softBg.g, mix(softBg.b, bCh, 0.48));
  }

  // Silky 3D Liquid Mercury: NL <-> Active 4-Metaball Voice-Reactive Orb
  float mapMercury(vec3 p, float t, float energy) {
    float m = clamp(uMorph, 0.0, 1.0);
    float easeM = m * m * m * (m * (m * 6.0 - 15.0) + 10.0);
    float settle = 1.0 - easeM;

    vec3 q = p;
    q.y -= sin(t * 1.45) * (0.012 * settle + 0.026 * easeM);
    q.x -= cos(t * 1.15) * (0.008 * settle + 0.018 * easeM);

    float yaw = sin(t * 0.72) * 0.15 * settle + t * 0.42 * easeM;
    float pitch = cos(t * 0.58) * 0.06 * settle + sin(t * 0.75) * 0.15 * easeM;
    float cy = cos(yaw), sy = sin(yaw);
    float cp = cos(pitch), sp = sin(pitch);
    q.xz = mat2(cy, -sy, sy, cy) * q.xz;
    q.yz = mat2(cp, -sp, sp, cp) * q.yz;

    float pull = easeM * easeM;
    float strokeR = mix(0.044, 0.090, pull) + sin(t * 2.1 + q.y * 5.0) * 0.0022 * settle;
    float cornerSmooth = mix(0.022, 0.175, pull);
    float bridgeSmooth = mix(0.024, 0.22, pull);

    vec3 nBL = mix(vec3(-0.275, -0.155,  0.000), vec3(-0.028, -0.024,  0.010), pull);
    vec3 nTL = mix(vec3(-0.275,  0.155,  0.000), vec3(-0.028,  0.028, -0.008), pull);
    vec3 nBR = mix(vec3(-0.058, -0.155,  0.004), vec3( 0.008, -0.026,  0.012), pull);
    vec3 nTR = mix(vec3(-0.058,  0.155,  0.000), vec3( 0.008,  0.028, -0.010), pull);

    vec3 lTL = mix(vec3( 0.078,  0.155,  0.000), vec3( 0.022,  0.030,  0.010), pull);
    vec3 lBL = mix(vec3( 0.078, -0.155, -0.003), vec3( 0.022, -0.026, -0.008), pull);
    vec3 lBR = mix(vec3( 0.275, -0.155,  0.002), vec3( 0.036, -0.022,  0.010), pull);

    float dN = sdCapsule3D(q, nBL, nTL, strokeR);
    dN = smin(dN, sdCapsule3D(q, nTL, nBR, strokeR * 0.96), cornerSmooth);
    dN = smin(dN, sdCapsule3D(q, nBR, nTR, strokeR), cornerSmooth);

    float dL = sdCapsule3D(q, lTL, lBL, strokeR);
    dL = smin(dL, sdCapsule3D(q, lBL, lBR, strokeR), cornerSmooth);

    float dNL = smin(dN, dL, bridgeSmooth);
    dNL += sin(q.x * 11.0 + t * 2.2) * cos(q.y * 10.0 - t * 1.9) * (0.0022 + 0.010 * pull);

    float voicePulse = uBass * 0.078 + energy * 0.038;
    float orbR = (0.165 + voicePulse) * (0.42 + 0.58 * easeM);
    float dOrb = length(q) - orbR;

    float swell = 0.048 + energy * 0.135 + uBass * 0.075;
    vec3 p1 = vec3(sin(t * 2.15) * swell, cos(t * 1.75) * swell * 0.92, sin(t * 1.35 + 1.0) * 0.065);
    vec3 p2 = vec3(cos(t * 2.45 + 2.1) * swell * 0.95, sin(t * 2.05 + 1.3) * swell, cos(t * 1.65) * 0.065);
    vec3 p3 = vec3(sin(t * 2.85 + 4.1) * swell * 0.90, -cos(t * 2.35 + 0.6) * swell * 0.85, sin(t * 1.95 + 2.2) * 0.065);
    vec3 p4 = vec3(-cos(t * 3.10 + 1.1) * swell * 0.78, sin(t * 2.60 + 2.9) * swell * 0.78, -cos(t * 2.20) * 0.065);

    float s1 = length(q - p1) - (0.082 + uBass * 0.052) * easeM;
    float s2 = length(q - p2) - (0.072 + uMid * 0.048) * easeM;
    float s3 = length(q - p3) - (0.062 + uTreble * 0.044) * easeM;
    float s4 = length(q - p4) - (0.054 + energy * 0.036) * easeM;

    dOrb = smin(dOrb, s1, 0.105);
    dOrb = smin(dOrb, s2, 0.100);
    dOrb = smin(dOrb, s3, 0.095);
    dOrb = smin(dOrb, s4, 0.090);

    float ripple =
      sin(q.x * 14.0 + t * 5.2) * cos(q.y * 13.0 - t * 4.4) * (0.006 + uMid * 0.026 + energy * 0.012) +
      sin((q.y + q.z) * 20.0 + t * 7.8) * (0.003 + uTreble * 0.018);
    dOrb += ripple * easeM;

    float mergeK = 0.05 + sin(easeM * 3.14159265) * 0.16;
    float blended = smin(mix(dNL, dOrb, easeM), mix(dOrb, dNL, settle), mergeK * sin(easeM * 3.14159265) + 0.001);
    return mix(mix(dNL, blended, smoothstep(0.0, 0.35, easeM)), dOrb, smoothstep(0.68, 1.0, easeM));
  }

  vec3 calcMercuryNormal(vec3 p, float t, float energy) {
    float e = 0.0035;
    vec2 h = vec2(e, -e);
    return normalize(
      h.xyy * mapMercury(p + h.xyy, t, energy) +
      h.yyx * mapMercury(p + h.yyx, t, energy) +
      h.yxy * mapMercury(p + h.yxy, t, energy) +
      h.xxx * mapMercury(p + h.xxx, t, energy)
    );
  }

  vec3 mercuryEnv(vec3 r, vec3 accentCol, float energy) {
    vec3 col = mix(vec3(0.06, 0.065, 0.09), vec3(0.34, 0.38, 0.44), smoothstep(-0.6, 0.72, r.y));
    float horizonBand = exp(-pow(r.y + 0.06, 2.0) * 18.0);
    col = mix(col, vec3(0.96, 0.97, 1.0), horizonBand * 0.70);
    float topLight = smoothstep(0.55, 0.94, dot(r, normalize(vec3(-0.46, 0.76, 0.46))));
    col += vec3(1.20, 1.22, 1.28) * topLight;
    float sideLight = smoothstep(0.62, 0.96, dot(r, normalize(vec3(0.70, -0.34, 0.62))));
    col += mix(vec3(0.88, 0.90, 0.98), accentCol, 0.42 + energy * 0.28) * sideLight * 0.80;
    float rimDark = exp(-pow(r.y - 0.30, 2.0) * 32.0);
    col *= (1.0 - rimDark * 0.52);
    return col;
  }

  vec3 smokedStudioEnv(vec3 r, vec3 royalGlow) {
    vec3 base = mix(vec3(0.08, 0.07, 0.11), vec3(0.24, 0.22, 0.28), smoothstep(-0.7, 0.85, r.y));
    float keySoftbox = smoothstep(0.62, 0.96, dot(r, normalize(vec3(-0.56, 0.72, 0.44))));
    float fillStrip = smoothstep(0.66, 0.95, dot(r, normalize(vec3(0.66, -0.38, 0.64))));
    float warmBounce = smoothstep(0.35, 0.95, dot(r, normalize(vec3(0.0, -0.92, 0.35)))) * 0.14;
    return base
      + vec3(0.98, 0.96, 1.0) * keySoftbox * 0.66
      + mix(vec3(0.72, 0.66, 0.88), royalGlow, 0.65) * fillStrip * 0.38
      + vec3(0.32, 0.28, 0.18) * warmBounce;
  }

  // Physically-Coupled Dynamic Floor Shadow Engine
  vec4 computePhysicalFloorShadow(vec2 pxPos, vec2 centerPx, vec2 halfPx, float t, float energy, vec3 royalGlow) {
    float minDim = min(uResolution.x, uResolution.y);
    float hoverBob = sin(t * 1.45) * (5.5 * (1.0 - uFrameBlend * 0.65)) * uBirth;
    float effectiveHalfY = mix(halfPx.y, halfPx.y * 0.86, uNoteBlend);
    float bottomY = centerPx.y + effectiveHalfY;
    float floorGap = mix(minDim * 0.135, minDim * 0.055, uFrameBlend);
    float floorY = bottomY + floorGap;

    vec2 rel = vec2(pxPos.x - centerPx.x, pxPos.y - floorY);
    float noteWidthMul = mix(1.0, 0.78 + uBass * 0.10, uNoteBlend);
    float projRx = max(14.0, halfPx.x * noteWidthMul * mix(0.96, 0.92, uFrameBlend) * (0.94 + hoverBob * 0.004));
    float projRy = max(10.0, mix(halfPx.x * 0.25, min(halfPx.y * 0.19, 44.0), uFrameBlend));

    vec2 normFloor = vec2(rel.x / projRx, rel.y / projRy);
    float floorD = length(normFloor);

    float liveWave = surfaceWave(normalize(vec3(clamp(normFloor.x, -1.0, 1.0), -0.82, 0.4)), t) * (1.0 - uFrameBlend * 0.6);
    float adjD = floorD / max(0.35, 1.0 + liveWave * 1.35);

    float penumbra = mix(0.42, 0.56, uFrameBlend) + energy * 0.06;
    float outerSoft = exp(-adjD * adjD * (1.45 / (0.85 + penumbra))) * 0.45;
    float midBody = smoothstep(1.26 + penumbra * 0.5, 0.10, adjD) * 0.40;
    float innerCore = exp(-adjD * adjD * 1.55) * mix(0.22, 0.16, uFrameBlend);

    float birthFade = smoothstep(0.0, 0.65, uBirth);
    float density = clamp((outerSoft + midBody + innerCore) * birthFade, 0.0, 0.78);

    float causticGlow = exp(-adjD * adjD * 4.8) * (0.12 + energy * 0.08 + uBass * 0.06) * birthFade * (1.0 - uFrameBlend * 0.45);
    vec3 shadowCol = vec3(0.040, 0.034, 0.022);
    vec3 causticCol = mix(vec3(0.62, 0.58, 0.46), royalGlow * 1.15, 0.68);

    vec3 finalCol = mix(shadowCol, causticCol, clamp(causticGlow * 1.25, 0.0, 0.42));
    float finalAlpha = max(0.0, density - causticGlow * 0.20);
    return vec4(finalCol, clamp(finalAlpha, 0.0, 0.78));
  }

  void main() {
    vec2 pxPos = vec2(vUv.x * uResolution.x, (1.0 - vUv.y) * uResolution.y);
    float t = uTime;
    float energy = clamp(
      uSpeaking * (0.35 + uOutput * 0.95) +
      uThinking * 0.68 +
      uConnecting * 0.45 +
      uListening * (0.28 + uInput * 0.92) +
      uNoteBlend * (uBass * 0.75 + uMid * 0.45),
      0.0,
      1.35
    );

    float hoverY = sin(t * 1.45) * (5.5 * (1.0 - uFrameBlend * 0.72)) * uBirth * mix(1.0, 0.2, uReducedMotion);
    float beatBounce = uNoteBlend * uBass * 7.5 * uBirth;
    vec2 centerPx = uEntityCenter + vec2(0.0, -hoverY - beatBounce);
    vec2 halfPx = max(vec2(1.5), uBoxHalf * uBirth);
    float cornerPx = clamp(uCornerR * uBirth, 1.0, min(halfPx.x, halfPx.y));
    float noteScale = max(24.0, min(halfPx.x, halfPx.y) * 1.32);

    vec3 royalBase = getRoyalGlassGlowColor(t, vec3(0.0, 0.0, 1.0));
    vec4 floorShadow = computePhysicalFloorShadow(pxPos, centerPx, halfPx, t, energy, royalBase);

    vec2 localPx = vec2(pxPos.x - centerPx.x, centerPx.y - pxPos.y);
    float minHalf = max(2.0, min(halfPx.x, halfPx.y));

    vec2 pDir = length(localPx) > 0.001 ? normalize(localPx) : vec2(0.0, 1.0);
    vec2 normBox = clamp(localPx / max(vec2(1.0), halfPx), -1.0, 1.0);
    float zApprox = sqrt(max(0.0, 1.0 - min(1.0, dot(normBox, normBox))));
    vec3 approxDir = normalize(vec3(normBox, zApprox + 0.05));

    float waveAmp = mix(minHalf * 0.56, minHalf * 0.12, uFrameBlend) * (1.0 - uNoteBlend * 0.7);
    float dispPx = surfaceWave(approxDir, t) * waveAmp * uBirth;

    float sdf = evalEntitySdf(localPx, halfPx, cornerPx, noteScale, dispPx, t);
    float aa = 1.65;
    float edgeMask = (1.0 - smoothstep(-aa, aa, sdf)) * smoothstep(0.0, 0.14, uBirth);

    if (edgeMask <= 0.001) {
      float haloDist = max(0.0, sdf) / max(36.0, minHalf * 0.48);
      float halo = exp(-haloDist * haloDist * 6.5) * (0.075 + energy * 0.11 + uNoteBlend * uBass * 0.10) * uBirth;
      vec3 haloCol = getRoyalGlassGlowColor(t, vec3(pDir * 0.6, 0.8));
      float totalAlpha = clamp(floorShadow.a + halo, 0.0, 1.0);
      vec3 outCol = totalAlpha > 0.0001
        ? (floorShadow.rgb * floorShadow.a + haloCol * halo * 1.15) / totalAlpha
        : vec3(0.0);
      gl_FragColor = vec4(outCol, totalAlpha);
      return;
    }

    vec2 sphereP = clamp(localPx / max(1.0, minHalf + dispPx), -0.995, 0.995);
    float spLen2 = min(0.996, dot(sphereP, sphereP));
    vec3 sphereN = normalize(vec3(sphereP, sqrt(max(0.002, 1.0 - spLen2))));

    float innerDepthPx = max(0.0, -sdf);
    float bevelWidth = mix(clamp(minHalf * 0.28, 18.0, 48.0), max(16.0, noteScale * 0.22), uNoteBlend);
    float bevelT = clamp(1.0 - innerDepthPx / bevelWidth, 0.0, 1.0);
    float bevelSlope = pow(bevelT, mix(1.75, 1.35, uNoteBlend));

    float gEps = 1.6;
    vec2 grad2d = vec2(
      evalEntitySdf(localPx + vec2(gEps, 0.0), halfPx, cornerPx, noteScale, dispPx, t) -
      evalEntitySdf(localPx - vec2(gEps, 0.0), halfPx, cornerPx, noteScale, dispPx, t),
      evalEntitySdf(localPx + vec2(0.0, gEps), halfPx, cornerPx, noteScale, dispPx, t) -
      evalEntitySdf(localPx - vec2(0.0, gEps), halfPx, cornerPx, noteScale, dispPx, t)
    );
    grad2d = length(grad2d) > 0.0001 ? normalize(grad2d) : pDir;
    vec3 sculptedN = normalize(vec3(grad2d * bevelSlope * 0.90 + normBox * 0.06, sqrt(max(0.08, 1.0 - bevelSlope * bevelSlope * 0.80))));

    float nonSphereMix = max(uFrameBlend, uNoteBlend);
    vec3 baseN = normalize(mix(sphereN, sculptedN, nonSphereMix));

    float eps = 0.025;
    float d0 = surfaceWave(baseN, t);
    float dx = surfaceWave(normalize(baseN + vec3(eps, 0.0, 0.0)), t) - d0;
    float dy = surfaceWave(normalize(baseN + vec3(0.0, eps, 0.0)), t) - d0;
    float bumpGain = 2.4 * mix(1.0, 0.48, uFrameBlend);
    vec3 n = normalize(baseN - vec3(dx, dy, 0.0) * (bumpGain / eps) * 0.028);

    vec3 v = normalize(vec3(-normBox * 0.28, 1.0));
    vec3 rd = -v;
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.8);
    float phaseShift = t * 0.95 + uThinking * t * 1.15;

    vec3 refrR = refract(rd, n, 1.0 / 1.43);
    vec3 refrG = refract(rd, n, 1.0 / 1.49);
    vec3 refrB = refract(rd, n, 1.0 / 1.56);

    vec3 royalGlow = getRoyalGlassGlowColor(t, n);
    vec3 royalShift = getRoyalGlassGlowColor(t + 1.85, -n);

    // 1. Two-wall refracted background (high crystal transparency in center)
    float refrStrength = mix(1.0, 0.76, uFrameBlend);
    vec3 bgTwoWall = sampleDualWallBackground(vUv, n, refrG, ndv, refrStrength);

    float wallDepth = smoothstep(0.06, 0.92, 1.0 - ndv);
    vec3 smokeTint = mix(vec3(0.08, 0.06, 0.10), royalGlow * 0.28, 0.45);
    float twoWallTrans = mix(0.86, 0.42, wallDepth);
    vec3 glassBody = mix(smokeTint, bgTwoWall * vec3(0.88, 0.87, 0.90), twoWallTrans);

    // 2. Internal self-luminous glass caustic veins
    float fold1 = sin(refrG.x * 6.2 + refrG.y * 4.6 + phaseShift * 1.15);
    float fold2 = cos(refrR.y * 6.6 - refrB.x * 5.0 - phaseShift * 0.90);
    float silk = 0.5 + 0.5 * sin((fold1 + fold2) * 1.9 + uBass * 3.0);
    float causticRibbon = pow(max(0.0, 1.0 - abs(fold1 - fold2) * 0.72), 2.4);

    vec3 internalLight = mix(royalGlow, royalShift, silk * 0.55);
    glassBody += internalLight * causticRibbon * (0.28 + energy * 0.26 + uNoteBlend * uBass * 0.25);
    glassBody = mix(glassBody, internalLight * 0.92, clamp(wallDepth * 0.34 + 0.05, 0.0, 0.46));

    // 3. Thin meniscus + intense edge-lit royal luminescence
    float innerRimShadow = smoothstep(0.04, 0.22, ndv) * (1.0 - smoothstep(0.22, 0.46, ndv));
    glassBody = mix(glassBody, vec3(0.05, 0.02, 0.06), innerRimShadow * 0.32);

    float edgePipe = pow(1.0 - ndv, 2.25);
    glassBody += mix(royalGlow, vec3(1.0, 0.58, 0.78), 0.22) * edgePipe * (0.58 + energy * 0.32 + uNoteBlend * uBass * 0.35);

    // 4. Floating 3D Liquid Mercury (NL <-> Active Orb) — ONE-WALL OPTICS
    float mercuryPresence = 0.0;
    if (uMercuryVis > 0.01) {
      vec3 mOrigin = sphereN * 0.61;
      vec3 mDir = normalize(mix(rd, refrG, 0.50));
      float mb = dot(mOrigin, mDir);
      float mc = dot(mOrigin, mOrigin) - 0.48 * 0.48;
      float mDisc = mb * mb - mc;

      if (mDisc > 0.0) {
        float mt = max(0.0, -mb - sqrt(mDisc));
        float mtMax = -mb + sqrt(mDisc);
        bool mHit = false;
        for (int i = 0; i < 22; i++) {
          vec3 mp = mOrigin + mDir * mt;
          float md = mapMercury(mp, t, energy);
          if (md < 0.0018) {
            mHit = true;
            break;
          }
          mt += md * 0.86;
          if (mt > mtMax) break;
        }

        if (mHit) {
          vec3 mp = mOrigin + mDir * mt;
          vec3 mn = calcMercuryNormal(mp, t, energy);
          vec3 mv = -mDir;
          float mNdv = clamp(dot(mn, mv), 0.0, 1.0);
          float mFresnel = pow(1.0 - mNdv, 2.3);

          vec3 mRefl = reflect(mDir, mn);
          vec3 mCol = mercuryEnv(mRefl, royalGlow, energy);
          mCol = mix(mCol, mix(vec3(0.95, 0.85, 1.0), royalGlow, 0.65), mFresnel * 0.42);

          vec3 mh1 = normalize(normalize(vec3(-0.48, 0.72, 0.50)) + mv);
          vec3 mh2 = normalize(normalize(vec3(0.62, -0.42, 0.66)) + mv);
          float mSpec = pow(max(dot(mn, mh1), 0.0), 160.0) * 1.22 + pow(max(dot(mn, mh2), 0.0), 48.0) * 0.36;
          mCol += vec3(1.0) * mSpec;

          vec3 oneWallMercury = mix(mCol, royalGlow * 0.35, 0.05 + wallDepth * 0.10);
          float mAlpha = smoothstep(0.0, 0.16, mNdv + 0.04) * (1.0 - fresnel * 0.22);
          mercuryPresence = clamp(mAlpha * 0.97 * uMercuryVis, 0.0, 0.98);
          glassBody = mix(glassBody, oneWallMercury, mercuryPresence);
        }
      }
    }

    // 5. Crisp studio specular & grazing royal rim reflections
    vec3 reflDir = reflect(rd, n);
    vec3 envRefl = smokedStudioEnv(reflDir, royalGlow);
    float envWeight = clamp(0.10 + fresnel * 0.62, 0.0, 0.76);
    vec3 col = mix(glassBody, envRefl, envWeight);

    vec3 hKey = normalize(normalize(vec3(-0.56, 0.72, 0.64)) + v);
    vec3 hRim = normalize(normalize(vec3(0.66, -0.44, 0.58)) + v);
    float specSharp = pow(max(dot(n, hKey), 0.0), 185.0) * 1.18;
    float specBroad = pow(max(dot(n, hKey), 0.0), 28.0) * 0.22;
    float specBack = pow(max(dot(n, hRim), 0.0), 50.0) * 0.34;

    col += vec3(1.0) * (specSharp + specBroad) + mix(vec3(1.0, 0.78, 0.90), royalGlow, 0.70) * specBack;
    col += royalGlow * pow(1.0 - ndv, 4.2) * (0.48 + energy * 0.30);

    float baseGlassAlpha = mix(0.56, 0.42, uFrameBlend);
    float orbAlpha = mix(baseGlassAlpha, 0.96, clamp(fresnel * 0.88 + specSharp * 0.92 + mercuryPresence * 0.72, 0.0, 1.0)) * edgeMask;

    float outAlpha = orbAlpha + floorShadow.a * (1.0 - orbAlpha);
    vec3 outRgb = outAlpha > 0.0001
      ? (clamp(col, 0.0, 1.0) * orbAlpha + floorShadow.rgb * floorShadow.a * (1.0 - orbAlpha)) / outAlpha
      : vec3(0.0);

    gl_FragColor = vec4(outRgb, clamp(outAlpha, 0.0, 1.0));
  }
`;
