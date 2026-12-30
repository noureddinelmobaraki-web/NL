/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pure WebGL 2 GLSL ES 3.00 shaders for the NL 3D Spatial Radial Wheel:
 * - Space / Admin Image & Video Backdrop (`BG_FS`)
 * - Photorealistic Borosilicate Optical Crystal Glass + PBR (`MAIN_FS`)
 * - Orbital Radar Floor + Projected Caustics + Wrapping Comets (`FLOOR_FS`)
 * - 3D Volumetric Fast-Spin Orbital Light-Trail Ribbon (`VORTEX_FS`)
 * - Hollow Borosilicate Glass Optical Conduits (`TUBE_FS`)
 */

export const FS_TRI_VS = `#version 300 es
precision highp float;
out vec2 vUV;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUV = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.9999, 1.0);
}`;

export const BG_FS = `#version 300 es
precision highp float;
in vec2 vUV;

uniform sampler2D uBgTex;
uniform float uBgEnabled;
uniform float uBgExposure;
uniform float uBgAspect;
uniform float uViewAspect;
uniform float uYaw;
uniform float uPitch;
uniform float uOverlayAlpha;

// Kerr Black-Hole Lensing & Lense-Thirring Frame-Dragging uniforms
uniform vec2 uWheelCenter;
uniform float uWheelRadius;
uniform float uWheelAngle;
uniform float uDragTwist;
uniform float uMassPulse;
uniform float uTime;

// Psychedelic Hallucination Mode uniforms (0.0 during normal browsing)
uniform float uHallucination;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uDropPulse;
uniform float uHueShift;
uniform float uIsFboPass;

out vec4 fragColor;

vec3 hueRotate3(vec3 col, float angle) {
  const vec3 k = vec3(0.57735027);
  float c = cos(angle);
  float s = sin(angle);
  return col * c + cross(k, col) * s + k * dot(k, col) * (1.0 - c);
}

vec2 mirrorUV(vec2 uv) {
  vec2 folded = abs(mod(uv - 1.0, 2.0) - 1.0);
  return clamp(folded, 0.0015, 0.9985);
}

vec2 toBgUV(vec2 screenUV) {
  vec2 cuv = screenUV - 0.5;
  if (uViewAspect > uBgAspect) {
    cuv.y *= uBgAspect / uViewAspect;
  } else {
    cuv.x *= uViewAspect / uBgAspect;
  }
  cuv *= 0.92;
  cuv += vec2(sin(uYaw * 0.35) * 0.035, clamp(uPitch * 0.03, -0.035, 0.035));
  return cuv + 0.5;
}

vec2 warpScreenUV(
  vec2 dir0,
  float r,
  float safeR,
  float safeAspect,
  float edgeFade,
  float rE,
  float lensStrength,
  float baseTwist,
  float chOffset
) {
  // Schwarzschild Einstein-ring radial deflection
  float softDeflect = ((rE * rE) * (lensStrength + chOffset)) / (r + 0.22);
  float beta = r - softDeflect * edgeFade;

  // Kerr Lense-Thirring rotational frame-dragging swirl
  float ang = baseTwist + chOffset * (0.28 * uDragTwist);
  float s = sin(ang);
  float c = cos(ang);
  vec2 rotDir = vec2(dir0.x * c - dir0.y * s, dir0.x * s + dir0.y * c);

  vec2 pWarped = rotDir * (beta * safeR);
  return uWheelCenter + pWarped * vec2(1.0 / safeAspect, 1.0);
}

void main() {
  vec2 uv = vUV;
  float safeAspect = max(uViewAspect, 0.001);
  float distC = length((uv - 0.5) * vec2(safeAspect, 1.0));

  if (uOverlayAlpha < 0.99) {
    vec3 overlayCol = mix(
      vec3(0.030, 0.042, 0.085),
      vec3(0.008, 0.012, 0.028),
      smoothstep(0.0, 1.0, distC)
    );
    fragColor = vec4(overlayCol * uOverlayAlpha, uOverlayAlpha);
    return;
  }

  vec3 studioFallback = mix(
    vec3(0.055, 0.075, 0.145),
    vec3(0.010, 0.014, 0.032),
    smoothstep(0.0, 0.95, distC)
  );
  if (uBgEnabled < 0.5) {
    if (uHallucination > 0.001) {
      float h = clamp(uHallucination, 0.0, 1.25);
      float angFb = atan(uv.y - 0.5, uv.x - 0.5);
      vec3 neb = 0.5 + 0.5 * cos(uHueShift + angFb * 2.0 + distC * 3.0 + vec3(0.0, 2.094, 4.189));
      float waveFb = exp(-pow((distC - (0.18 + (1.0 - uDropPulse) * 0.85)) / 0.09, 2.0)) * uDropPulse;
      vec3 colFb = mix(studioFallback, neb * (0.28 + 0.24 * uMid + 0.22 * uBass), min(0.85, h * 0.72));
      colFb += neb * waveFb * 0.52 * min(1.0, h);
      float veilAlphaFb = (uIsFboPass < 0.5)
        ? mix(1.0, 0.34, clamp(uHallucination, 0.0, 1.0))
        : 1.0;
      fragColor = vec4(colFb * veilAlphaFb, veilAlphaFb);
      return;
    }
    fragColor = vec4(studioFallback, 1.0);
    return;
  }

  // 1. Aspect-corrected circular coordinates centered on projected 3D wheel
  float safeR = max(uWheelRadius, 0.02);
  vec2 p = (uv - uWheelCenter) * vec2(safeAspect, 1.0);
  float lenP = length(p);
  float r = lenP / safeR;
  vec2 dir0 = (lenP > 1e-5) ? (p / lenP) : vec2(1.0, 0.0);

  // Smoothly return to identity near far viewport corners
  float edgeFade = 1.0 - smoothstep(2.6, 5.2, r);

  // 2. Schwarzschild Einstein-ring parameters (visible at rest, pulsing with spin)
  float pulse = clamp(uMassPulse, 0.0, 1.5);
  float rE = 0.80 + 0.16 * pulse;
  float lensStrength = 0.86 + 0.44 * pulse;

  // 3. Kerr Lense-Thirring rotational frame-dragging spiral
  float dragDecay = exp(-r * 0.52) / (r * r * 0.35 + 0.65);
  float baseTwist = (uDragTwist * 1.85 + sin(uWheelAngle) * 0.045) * dragDecay * edgeFade;

  // 4. Chromatic gravitational dispersion near the Einstein ring
  float ringBand = exp(-pow((r - 1.04) / 0.38, 2.0));
  float disp = (0.045 + 0.065 * pulse + 0.035 * min(abs(uDragTwist), 2.5)) * ringBand * edgeFade;

  // Hallucination prism modulation folds into the same 3 texture taps (0 loops, <= 3 taps total)
  if (uHallucination > 0.001) {
    float h = clamp(uHallucination, 0.0, 1.25);
    lensStrength += h * (0.26 * uBass + 0.40 * uDropPulse);
    baseTwist += h * (0.42 + 0.54 * uMid + 0.58 * uDropPulse) * sin(r * 2.15 - uTime * 0.85) * dragDecay * edgeFade;
    disp += h * (0.042 + 0.068 * uBass + 0.086 * uDropPulse) * edgeFade;
  }

  // 5. Mirror-safe UV sampling (strictly 3 texture() calls total, zero loops)
  vec2 uvR = mirrorUV(toBgUV(warpScreenUV(dir0, r, safeR, safeAspect, edgeFade, rE, lensStrength, baseTwist,  disp)));
  vec2 uvG = mirrorUV(toBgUV(warpScreenUV(dir0, r, safeR, safeAspect, edgeFade, rE, lensStrength, baseTwist,  0.0)));
  vec2 uvB = mirrorUV(toBgUV(warpScreenUV(dir0, r, safeR, safeAspect, edgeFade, rE, lensStrength, baseTwist, -disp)));

  vec3 texCol = vec3(
    texture(uBgTex, uvR).r,
    texture(uBgTex, uvG).g,
    texture(uBgTex, uvB).b
  ) * uBgExposure;

  // 6. Relativistic photon-ring shimmer + directional Doppler beaming
  float theta = atan(dir0.y, dir0.x);
  float photonRing = exp(-pow((r - 1.02) / 0.075, 2.0));
  float shimmer = 0.68 + 0.32 * sin(theta * 3.0 - uWheelAngle * 2.0 + uTime * 2.4);
  float spinSign = clamp(uDragTwist * 1.5, -1.0, 1.0);
  float doppler = 1.0 + 0.28 * spinSign * cos(theta - 0.8);
  vec3 photonTint = mix(vec3(0.45, 0.78, 1.0), vec3(1.0, 0.92, 0.72), smoothstep(0.0, 1.0, pulse));
  float photonEnergy = (0.14 + 0.26 * pulse) * photonRing * shimmer * doppler;

  float wellDim = mix(0.62, 1.0, smoothstep(0.12, 0.72, r));
  float vig = 1.0 - smoothstep(0.35, 1.15, distC) * 0.34;

  vec3 finalCol = (texCol * wellDim + photonTint * photonEnergy) * vig;

  float waveRing = 0.0;
  if (uHallucination > 0.001) {
    float h = clamp(uHallucination, 0.0, 1.25);
    vec3 shifted = clamp(hueRotate3(finalCol, uHueShift), 0.0, 1.5);
    finalCol = mix(finalCol, shifted * (1.04 + 0.16 * uBass), min(1.0, h * 0.92));

    float waveR = 0.68 + (1.0 - uDropPulse) * 2.25;
    waveRing = exp(-pow((r - waveR) / 0.17, 2.0)) * uDropPulse;
    vec3 prismHue = 0.55 + 0.45 * cos(uHueShift + theta * 2.0 + vec3(0.0, 2.094, 4.189));
    float auraBand = exp(-pow((r - 1.18) / 0.55, 2.0)) * (0.16 + 0.24 * uHigh + 0.18 * uMid);
    finalCol += prismHue * (waveRing * 0.50 + auraBand * 0.40) * min(1.0, h) * vig;
  }

  if (uHallucination <= 0.001 || uIsFboPass >= 0.5) {
    fragColor = vec4(finalCol, 1.0);
  } else {
    float veilAlpha = mix(1.0, 0.34, clamp(uHallucination, 0.0, 1.0));
    fragColor = vec4(finalCol * veilAlpha, veilAlpha);
  }
}`;

export const MAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
uniform mat4 uModel, uView, uVP;
out vec3 vWPos, vWNrm, vViewPos, vViewNrm, vLocalPos;
void main() {
  vLocalPos = aPos;
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWPos = wp.xyz;
  vWNrm = normalize(mat3(uModel) * aNrm);
  vec4 vpPos = uView * wp;
  vViewPos = vpPos.xyz;
  vViewNrm = normalize(mat3(uView) * vWNrm);
  gl_Position = uVP * wp;
}`;

export const MAIN_FS = `#version 300 es
precision highp float;
in vec3 vWPos, vWNrm, vViewPos, vViewNrm, vLocalPos;
uniform sampler2D uSceneTex;
uniform sampler2D uBgTex;
uniform mat4 uProj;
uniform vec2 uInvRes;
uniform vec3 uCam, uBaseColor, uTint, uSigma;
uniform float uRough, uMetal, uActive, uHover, uTime, uAlphaOverride, uBgEnabled, uBgExposure;
uniform float uWheelAngle, uSpinIntensity;
uniform float uHallucination, uBass, uMid, uHigh, uDropPulse, uHueShift, uWedgePhase;
uniform int uMatKind, uGlassPass;
out vec4 fragColor;

const float PI = 3.14159265;
const float IOR_GLASS = 1.52;
const float F0_GLASS = 0.04258;
const float COS_CRITICAL = 0.75311;

vec3 acesFilm(vec3 x) {
  x *= 0.92;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float softboxStrip(vec3 R, vec3 centerDir, vec3 upRef, vec2 halfSize, float edgeSoft) {
  vec3 cz = normalize(centerDir);
  vec3 cx = normalize(cross(upRef, cz));
  vec3 cy = cross(cz, cx);
  float d = dot(R, cz);
  if (d <= 0.05) return 0.0;
  vec2 p = vec2(dot(R, cx), dot(R, cy)) / d;
  vec2 q = abs(p) - halfSize;
  float box = max(q.x, q.y);
  return 1.0 - smoothstep(-edgeSoft, edgeSoft, box);
}

vec3 studioHDRI(vec3 R, float rough) {
  float soft = mix(0.035, 0.42, rough);
  float att = mix(1.0, 0.28, rough);
  float y = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 env = mix(vec3(0.015, 0.020, 0.042), vec3(0.065, 0.095, 0.165), pow(y, 1.4));
  if (uBgEnabled > 0.5) {
    vec2 eqUV = vec2(atan(R.z, R.x) / (2.0 * PI) + 0.5, acos(clamp(R.y, -1.0, 1.0)) / PI);
    vec3 bgLinear = pow(texture(uBgTex, eqUV).rgb, vec3(2.2)) * uBgExposure;
    env += bgLinear * mix(0.36, 0.14, rough);
  }
  float ring = smoothstep(0.68 - rough * 0.2, 0.91, abs(R.y)) * (1.0 - smoothstep(0.92, 0.99, abs(R.y)));
  env += vec3(0.96, 0.98, 1.0) * ring * 4.4 * att;
  float keyBox  = softboxStrip(R, vec3(0.46, 0.72, 0.52), vec3(0.0, 1.0, 0.0), vec2(0.44, 0.14), soft);
  float fillBox = softboxStrip(R, vec3(-0.62, 0.54, 0.56), vec3(0.0, 1.0, 0.0), vec2(0.38, 0.12), soft);
  float rimBox  = softboxStrip(R, vec3(-0.68, -0.25, -0.68), vec3(0.0, 1.0, 0.0), vec2(0.55, 0.16), soft);
  float lowBox  = softboxStrip(R, vec3(0.25, -0.78, 0.55), vec3(1.0, 0.0, 0.0), vec2(0.52, 0.14), soft * 1.4);
  env += vec3(1.00, 0.96, 0.90) * keyBox  * 7.2 * att;
  env += vec3(0.76, 0.91, 1.00) * fillBox * 4.8 * att;
  env += vec3(0.18, 0.88, 1.00) * rimBox  * 4.2 * att;
  env += vec3(1.00, 0.78, 0.42) * lowBox  * 1.8 * att;
  return env;
}

float filterRoughnessAA(vec3 N, float rough) {
  vec3 dNdx = dFdx(N);
  vec3 dNdy = dFdy(N);
  float variance = clamp(0.18 * (dot(dNdx, dNdx) + dot(dNdy, dNdy)), 0.0, 0.18);
  return sqrt(clamp(rough * rough + variance, 0.0008, 1.0));
}

float D_GGX_Exact(vec3 N, vec3 H, float a) {
  vec3 NxH = cross(N, H);
  float NoH = max(dot(N, H), 0.0);
  float a2 = a * a;
  float k = NoH * a;
  float d = dot(NxH, NxH) + k * k;
  return a2 / max(PI * d * d, 1e-6);
}

float V_SmithGGX(float NoV, float NoL, float a) {
  float a2 = a * a;
  float gv = NoL * sqrt(NoV * NoV * (1.0 - a2) + a2);
  float gl = NoV * sqrt(NoL * NoL * (1.0 - a2) + a2);
  return 0.5 / max(gv + gl, 1e-5);
}

float causticFilaments(vec2 p, float t) {
  float w1 = sin(p.x * 5.8 + t * 1.3 + sin(p.y * 4.3 - t * 0.9));
  float w2 = sin(p.y * 6.4 - t * 1.1 + cos(p.x * 5.1 + t * 0.8));
  float w3 = sin((p.x + p.y) * 4.7 + t * 1.5);
  float c = abs(w1 + w2 * 0.85 + w3 * 0.65) * 0.42;
  return pow(clamp(1.0 - c, 0.0, 1.0), 4.0);
}

void main() {
  vec3 N = normalize(vWNrm);
  vec3 Nv = normalize(vViewNrm);
  if (!gl_FrontFacing) { N = -N; Nv = -Nv; }
  vec3 V = normalize(uCam - vWPos);
  vec3 Vv = normalize(-vViewPos);
  float ndv = max(dot(N, V), 0.001);
  vec3 R = reflect(-V, N);

  vec3 L1 = normalize(vec3(3.6, 6.8, 5.2));
  vec3 L2 = normalize(vec3(-4.8, 3.2, 4.0));
  vec3 L3 = normalize(vec3(0.5, -4.5, 3.8));
  vec3 H1 = normalize(L1 + V), H2 = normalize(L2 + V), H3 = normalize(L3 + V);

  float curv = clamp((length(dFdx(N)) + length(dFdy(N))) * 2.2, 0.0, 1.0);
  float bevelMask = clamp(curv * 1.35 + pow(1.0 - ndv, 2.2) * 0.55, 0.0, 1.0);

  if (uMatKind == 4) {
    bool isKey = (length(uTint) > 0.05);
    vec3 sigma = isKey
      ? uSigma
      : mix(vec3(0.085, 0.022, 0.032), vec3(0.140, 0.680, 2.350), uActive);

    float localAng = atan(vLocalPos.x, vLocalPos.z);
    float spinWave1 = mix(0.32, 1.0, pow(0.5 + 0.5 * cos(localAng * 2.0 - uTime * 5.0), 2.2));
    float spinWave2 = mix(0.28, 1.0, pow(0.5 + 0.5 * cos(localAng * 2.0 + uTime * 6.5), 2.6));
    vec3 spinRimGlow = (vec3(0.15, 0.92, 1.0) * spinWave1 + vec3(1.0, 0.78, 0.24) * spinWave2)
                     * uSpinIntensity * (0.45 + bevelMask * 1.35);

    if (uGlassPass == 0) {
      float tirMask = smoothstep(COS_CRITICAL + 0.09, COS_CRITICAL - 0.05, ndv);
      float F_in = mix(F0_GLASS + (1.0 - F0_GLASS) * pow(1.0 - ndv, 5.0), 1.0, tirMask);
      vec3 envIn = studioHDRI(R, 0.05);
      vec3 innerTrans = exp(-sigma * (0.55 + bevelMask * 0.95));
      vec3 colIn = envIn * F_in * innerTrans * 0.55
                 + mix(vec3(0.55, 0.86, 1.0), isKey ? uTint * 1.3 : vec3(1.0, 0.80, 0.28), isKey ? 0.85 : uActive)
                 * (curv * 0.45 + tirMask * 0.25);
      colIn += spinRimGlow * 0.45;
      if (uHallucination > 0.001) {
        vec3 iridIn = 0.52 + 0.48 * cos(uHueShift + uWedgePhase + localAng * 2.0 + bevelMask * 3.0 + vec3(0.0, 2.094, 4.189));
        colIn += iridIn * clamp(uHallucination, 0.0, 1.25) * (0.28 + 0.42 * uMid + 0.45 * uDropPulse) * (curv * 0.5 + tirMask * 0.4);
      }
      float aIn = clamp(F_in * 0.36 + curv * 0.24 + tirMask * 0.22, 0.05, 0.52);
      if (uAlphaOverride > 0.0) aIn *= clamp(uAlphaOverride, 0.0, 1.0);
      vec3 mappedIn = pow(acesFilm(colIn), vec3(1.0 / 2.2));
      fragColor = vec4(mappedIn * aIn, aIn);
      return;
    }

    vec2 screenUV = gl_FragCoord.xy * uInvRes;
    float thickness = (isKey ? 0.22 : 0.30) * (1.0 + bevelMask * 1.15);
    vec3 T_view = refract(-Vv, Nv, 1.0 / IOR_GLASS);
    if (dot(T_view, T_view) < 0.001) T_view = reflect(-Vv, Nv);
    vec4 exitClip = uProj * vec4(vViewPos + T_view * thickness, 1.0);
    vec2 uvG = exitClip.xy / max(exitClip.w, 0.001) * 0.5 + 0.5;
    vec2 dispVec = uvG - screenUV;
    float dLen = length(dispVec);
    if (dLen > 0.085) dispVec *= (0.085 / dLen);
    uvG = clamp(screenUV + dispVec, 0.003, 0.997);

    float fres = F0_GLASS + (1.0 - F0_GLASS) * pow(1.0 - ndv, 5.0);
    float prismWeight = clamp(bevelMask * (0.45 + 0.75 * fres), 0.12, 1.0);
    vec2 chromaOff = dispVec * 0.16 * prismWeight;
    float maxSplit = 3.8 * max(uInvRes.x, uInvRes.y);
    if (uHallucination > 0.001) {
      float hDisp = clamp(uHallucination, 0.0, 1.25);
      chromaOff *= (1.0 + hDisp * (0.55 + 0.65 * uBass + 0.85 * uDropPulse));
      maxSplit *= (1.0 + hDisp * 0.95);
    }
    float cLen = length(chromaOff);
    if (cLen > maxSplit) chromaOff *= (maxSplit / cLen);

    vec2 uvR = clamp(uvG - chromaOff * 0.92, 0.003, 0.997);
    vec2 uvB = clamp(uvG + chromaOff * 1.08, 0.003, 0.997);

    float sR = pow(texture(uSceneTex, uvR).r, 2.2);
    float sG = pow(texture(uSceneTex, uvG).g, 2.2);
    float sB = pow(texture(uSceneTex, uvB).b, 2.2);
    vec3 refracted = vec3(sR, sG, sB);

    float cosT = max(abs(dot(-Vv, T_view)), 0.30);
    float pathLen = (isKey ? 0.58 : 0.42) * (1.0 + 1.45 * bevelMask) / cosT;
    vec3 transmittance = exp(-sigma * pathLen);
    vec3 bodyCol = refracted * transmittance;

    if (isKey) {
      bodyCol += uTint * (0.14 + 0.34 * bevelMask + 0.28 * uActive);
    } else if (uActive > 0.04) {
      float caust = causticFilaments(vWPos.xz * 1.15, uTime);
      bodyCol += vec3(1.0, 0.68, 0.12) * (0.12 + 0.48 * caust + 0.35 * bevelMask) * uActive;
    }

    float a = filterRoughnessAA(N, 0.032);
    vec3 envRefl = studioHDRI(R, a);

    float NoL1 = max(dot(N, L1), 0.0), NoL2 = max(dot(N, L2), 0.0), NoL3 = max(dot(N, L3), 0.0);
    float spec1 = D_GGX_Exact(N, H1, a) * V_SmithGGX(ndv, max(NoL1, 0.001), a) * NoL1;
    float spec2 = D_GGX_Exact(N, H2, a * 1.35) * V_SmithGGX(ndv, max(NoL2, 0.001), a * 1.35) * NoL2;
    float spec3 = D_GGX_Exact(N, H3, a * 1.6) * V_SmithGGX(ndv, max(NoL3, 0.001), a * 1.6) * NoL3;
    vec3 directSpec = vec3(1.0, 0.97, 0.92) * spec1 * 1.85
                    + vec3(0.62, 0.92, 1.0) * spec2 * 1.15
                    + vec3(1.0, 0.80, 0.42) * spec3 * 0.55;

    vec3 pipeTint = isKey ? (uTint * 1.45 + vec3(0.18))
                  : mix(vec3(0.68, 0.92, 1.0), vec3(1.0, 0.82, 0.28), uActive);
    vec3 lightPipe = pipeTint * pow(curv, 1.25) * (0.42 + uActive * 0.72 + uHover * 0.55);

    float reflMix = clamp(fres * 1.15 + bevelMask * 0.14, 0.04, 0.92);
    vec3 halluPrism = vec3(0.0);
    if (uHallucination > 0.001) {
      float hAmt = clamp(uHallucination, 0.0, 1.25);
      float phase = uHueShift + uWedgePhase + localAng * 1.5;
      vec3 acidCore = 0.50 + 0.50 * cos(phase + bevelMask * 3.8 + vec3(0.0, 2.094, 4.189));
      vec3 acidEdge = 0.55 + 0.45 * cos(phase * 1.35 + uTime * 1.2 + vec3(1.047, 3.141, 5.236));
      float caustH = causticFilaments(vWPos.xz * 1.45, uTime * (1.2 + 0.8 * uMid));
      bodyCol = mix(
        bodyCol,
        bodyCol * (0.42 + acidCore * 1.65) + acidCore * (0.14 + 0.38 * caustH * (0.4 + uBass)),
        min(0.88, hAmt * 0.82)
      );
      halluPrism = acidCore * (0.28 + 0.68 * uBass + 0.95 * uDropPulse) * fres
                 + acidEdge * bevelMask * (0.64 + 1.05 * uHigh + 0.58 * uMid) * hAmt;
    }
    vec3 finalLin = mix(bodyCol, envRefl, reflMix) + directSpec + lightPipe + spinRimGlow + halluPrism;

    if (uAlphaOverride > 0.0 && uAlphaOverride < 0.99) {
      finalLin = mix(refracted, finalLin, clamp(uAlphaOverride, 0.0, 1.0));
    }

    vec3 mapped = pow(acesFilm(finalLin), vec3(1.0 / 2.2));
    float wedgeA = mix(1.0, clamp(0.52 + fres * 0.38 + bevelMask * 0.16, 0.42, 0.96), clamp(uHallucination, 0.0, 1.0));
    fragColor = vec4(mapped * wedgeA, wedgeA);
    return;
  }

  if (uMatKind == 5) {
    float fres = pow(1.0 - ndv, 3.4);
    vec3 disp = 0.55 + 0.45 * cos(6.2831 * (fres * 1.25 + uTime * 0.14 + vec3(0.0, 0.33, 0.67)));
    vec3 col = disp * (0.65 + 0.55 * max(dot(N, L1), 0.0)) + studioHDRI(R, 0.04) * 0.85;
    fragColor = vec4(pow(acesFilm(col), vec3(1.0 / 2.2)), 1.0);
    return;
  }

  if (uMatKind >= 6) {
    vec3 eCol = (uMatKind == 6) ? vec3(0.00, 0.90, 1.00)
              : (uMatKind == 7) ? vec3(1.00, 0.78, 0.14)
              : (length(uTint) > 0.05 ? uTint : vec3(1.0, 0.82, 0.24));
    float pulse = 0.90 + 0.10 * sin(uTime * 3.2);
    if (uMatKind == 6 && uHallucination > 0.001) {
      float hP = clamp(uHallucination, 0.0, 1.25);
      vec3 plasmaShift = 0.55 + 0.45 * cos(uHueShift + atan(vLocalPos.x, vLocalPos.z) * 2.0 + vec3(0.0, 2.094, 4.189));
      eCol = mix(eCol, plasmaShift, min(0.85, hP * 0.75));
      pulse *= (1.0 + (uBass * 0.45 + uDropPulse * 0.75) * min(1.0, hP));
    }
    vec3 col = eCol * (1.85 + (1.0 - ndv) * 0.85 + uActive * 0.85 + uSpinIntensity * 0.95) * pulse;
    fragColor = vec4(pow(acesFilm(col), vec3(1.0 / 2.2)), 1.0);
    return;
  }

  vec3 albedo = uBaseColor;
  float rough = uRough, metal = uMetal;
  if (uMatKind == 1) { albedo = mix(albedo, vec3(0.18, 0.21, 0.27), 0.35); metal = max(metal, 0.86); rough = clamp(rough, 0.20, 0.34); }
  if (uMatKind == 2) { albedo = mix(albedo, vec3(0.86, 0.90, 0.96), 0.45); metal = max(metal, 0.95); rough = clamp(rough, 0.05, 0.14); }
  if (uMatKind == 3) { albedo = mix(albedo, vec3(0.96, 0.75, 0.24), 0.35); metal = max(metal, 0.90); rough = clamp(rough, 0.12, 0.24); }
  float a = filterRoughnessAA(N, rough);
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - ndv, 5.0);
  float d1 = max(dot(N, L1), 0.0), d2 = max(dot(N, L2), 0.0);
  float s1 = D_GGX_Exact(N, H1, a) * V_SmithGGX(ndv, max(d1, 0.001), a) * d1;
  float s2 = D_GGX_Exact(N, H2, a) * V_SmithGGX(ndv, max(d2, 0.001), a) * d2;
  vec3 diff = albedo * (1.0 - metal) * (0.24 + d1 * 0.95 + d2 * 0.45);
  vec3 spec = F * studioHDRI(R, a) * (0.72 - a * 0.32)
            + F * (vec3(1.0, 0.96, 0.88) * s1 * 1.65 + vec3(0.45, 0.88, 1.0) * s2 * 0.95);
  vec3 bounce = vec3(1.0, 0.72, 0.20) * max(-N.y, 0.0) * (0.14 + uActive * 0.30);
  vec3 spinSheen = vec3(0.15, 0.88, 1.0) * uSpinIntensity * pow(1.0 - ndv, 3.0) * 0.55;
  vec3 col = diff + spec + bounce + spinSheen;
  fragColor = vec4(pow(acesFilm(col), vec3(1.0 / 2.2)), 1.0);
}`;

export const FLOOR_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aXY;
uniform mat4 uVP;
out vec2 vXZ;
void main() { vXZ = aXY * 4.5; gl_Position = uVP * vec4(vXZ.x, -0.15, vXZ.y, 1.0); }`;

export const FLOOR_FS = `#version 300 es
precision highp float;
in vec2 vXZ;
uniform float uTime, uSpeed, uWheelAngle, uSpinIntensity;
uniform vec3 uActiveRgb;
out vec4 fragColor;

void main() {
  float r = length(vXZ);
  float ang = atan(vXZ.x, vXZ.y);
  vec3 col = vec3(0.0);

  float dr = max(fwidth(r), 0.006);
  float r1 = smoothstep(0.030 + dr, 0.0, abs(r - 2.92));
  float r2 = smoothstep(0.018 + dr, 0.0, abs(r - 3.18));
  float r3 = smoothstep(0.016 + dr, 0.0, abs(r - 1.01));
  float tickFade = 1.0 - smoothstep(0.05, 0.45, uSpinIntensity);
  float ticks = smoothstep(0.92, 0.99, cos((ang - uWheelAngle) * 42.0))
              * smoothstep(2.74, 2.77, r) * (1.0 - smoothstep(2.90, 2.93, r))
              * tickFade;
  col += vec3(0.08, 0.88, 1.0) * (r1 * 0.72 + r2 * 0.40 + r3 * 0.55 + ticks * 0.52);

  float frontArc = smoothstep(0.46, 0.02, abs(ang)) * smoothstep(0.055, 0.0, abs(r - 2.86));
  float sweepArc = smoothstep(0.045, 0.0, abs(r - 3.38)) * smoothstep(0.15, 0.75, sin(ang - 0.9));
  float caust = pow(0.5 + 0.5 * sin(vXZ.x * 6.5 + uTime * 1.4) * cos(vXZ.y * 6.2 - uTime * 1.1), 3.0);
  float topSlot = exp(-pow(vXZ.x * 1.15, 2.0)) * exp(-pow((vXZ.y + 1.85) * 1.15, 2.0));
  float frontBeam = exp(-pow(vXZ.x * 5.2, 2.0)) * smoothstep(0.8, 2.95, vXZ.y) * (1.0 - smoothstep(2.95, 4.1, vXZ.y));
  col += vec3(1.0, 0.78, 0.22) * (frontArc * 1.35 + sweepArc * 0.85 + topSlot * (0.95 + caust * 0.85) + frontBeam * 1.15);

  if (uSpinIntensity > 0.004) {
    float s = uSpinIntensity * uSpinIntensity * (3.0 - 2.0 * uSpinIntensity);
    float outerBand = exp(-pow((r - 2.96) * 6.5, 2.0));
    float haloBand  = exp(-pow((r - 3.24) * 4.6, 2.0));
    float hubBand   = exp(-pow((r - 1.06) * 8.0, 2.0));

    float sharp = mix(3.2, 1.15, s);
    float baseFloor = mix(0.26, 0.68, s);
    float c1 = mix(baseFloor, 1.35, pow(0.5 + 0.5 * cos(ang - uWheelAngle), sharp));
    float c2 = mix(baseFloor, 1.25, pow(0.5 + 0.5 * cos(ang - (uWheelAngle + 2.0943951)), sharp));
    float c3 = mix(baseFloor, 1.15, pow(0.5 + 0.5 * cos(ang - (uWheelAngle + 4.1887902)), sharp));
    float cInner = mix(baseFloor, 1.20, pow(0.5 + 0.5 * cos(ang * 2.0 + uWheelAngle * 2.0), sharp));

    col += vec3(0.05, 0.92, 1.00) * outerBand * (c1 * 1.35 + c3 * 0.85) * s;
    col += vec3(1.00, 0.78, 0.18) * outerBand * (c2 * 1.25) * s;
    col += vec3(0.95, 0.98, 1.00) * haloBand * (c1 + c2 + c3) * 0.36 * s;
    col += mix(vec3(0.05, 0.92, 1.0), uActiveRgb, 0.45) * hubBand * cInner * 1.15 * s;
  }

  col += mix(vec3(0.12, 0.38, 0.68), uActiveRgb, 0.38) * exp(-r * r * 0.16) * 0.18;
  float alpha = clamp(max(max(col.r, col.g), col.b), 0.0, 0.96) * (1.0 - smoothstep(3.85, 4.45, r));
  fragColor = vec4(col, alpha);
}`;

export const VORTEX_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUV;
uniform mat4 uModel, uVP;
out vec2 vUV;
void main() {
  vUV = aUV;
  gl_Position = uVP * uModel * vec4(aPos, 1.0);
}`;

export const VORTEX_FS = `#version 300 es
precision highp float;
in vec2 vUV;
uniform float uTime, uWheelAngle, uSpinIntensity, uSpinDir;
uniform vec3 uActiveRgb;
out vec4 fragColor;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float periodicLobe(float a, float phase, float sharpness) {
  float c = 0.5 + 0.5 * cos(a - phase);
  return mix(1.0, pow(max(c, 0.0), sharpness), 0.78);
}

void main() {
  if (uSpinIntensity <= 0.004) discard;
  float s = uSpinIntensity * uSpinIntensity * (3.0 - 2.0 * uSpinIntensity);
  float a = vUV.x;
  float v = vUV.y;

  float sv = sin(clamp(v, 0.0, 1.0) * PI);
  float profile = sv * sv;

  float dv = max(fwidth(v), 0.02);
  float coreW = max(5.2, 1.0 / (dv * 3.0));
  float coreLine = exp(-pow((v - 0.5) * min(coreW, 5.2), 2.0));

  float sharp = mix(3.4, 1.15, s);
  float flow = uWheelAngle;

  float w1 = periodicLobe(a, flow, sharp);
  float w2 = periodicLobe(a, flow + TAU * 0.3333333, sharp);
  float w3 = periodicLobe(a, flow + TAU * 0.6666667, sharp);

  float shimmerPhase = uTime * 3.6 * uSpinDir;
  float silkyRipple = 0.86 + 0.14 * cos(a * 2.0 - flow * 2.0 - shimmerPhase);

  float baseRing = mix(0.28, 0.72, s);
  float c1 = mix(baseRing, 1.35, w1) * silkyRipple;
  float c2 = mix(baseRing * 0.9, 1.22, w2) * silkyRipple;
  float c3 = mix(baseRing * 0.85, 1.08, w3) * silkyRipple;

  vec3 col = vec3(0.00, 0.90, 1.00) * c1
           + vec3(1.00, 0.78, 0.18) * c2 * 0.92
           + mix(vec3(0.67, 0.18, 1.00), uActiveRgb, 0.55) * c3 * 0.85
           + vec3(1.00, 0.98, 0.94) * (baseRing + (w1 + w2 + w3) * 0.33) * coreLine * 1.15;

  float gain = profile * s * 0.72;
  fragColor = vec4(col * gain, 1.0);
}`;

export const TUBE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in float aT;
uniform mat4 uModel, uVP;
out vec3 vWPos, vWNrm;
out float vT;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWPos = wp.xyz;
  vWNrm = normalize(mat3(uModel) * aNrm);
  vT = aT;
  gl_Position = uVP * wp;
}`;

export const TUBE_FS = `#version 300 es
precision highp float;
in vec3 vWPos, vWNrm;
in float vT;
uniform vec3 uCam, uColor;
uniform float uTime, uProgress, uHot, uDim;
out vec4 fragColor;

vec3 acesTube(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  if (vT > uProgress) discard;
  vec3 N = normalize(vWNrm);
  vec3 V = normalize(uCam - vWPos);
  float ndv = abs(dot(N, V));

  float collar = smoothstep(0.055, 0.020, vT) + smoothstep(0.945, 0.980, vT);
  if (collar > 0.5) {
    vec3 L1 = normalize(vec3(3.5, 6.5, 5.0));
    vec3 H1 = normalize(L1 + V);
    float spec = pow(max(dot(N, H1), 0.0), 48.0);
    vec3 metal = vec3(0.28, 0.32, 0.40) * (0.45 + 0.65 * max(dot(N, L1), 0.0))
               + vec3(0.95, 0.97, 1.0) * spec * 1.6
               + uColor * 0.55;
    vec3 cm = pow(acesTube(metal), vec3(1.0 / 2.2));
    fragColor = vec4(cm * uDim, uDim);
    return;
  }

  float glassRim = pow(1.0 - ndv, 2.4);
  float wallBand = exp(-pow((ndv - 0.30) * 5.5, 2.0));
  float innerCore = pow(ndv, 5.5);

  float p1 = exp(-pow(fract(vT - uTime * (0.44 + uHot * 0.45)) - 0.5, 2.0) * 44.0);
  float p2 = exp(-pow(fract(vT * 1.5 - uTime * (0.72 + uHot * 0.50) + 0.33) - 0.5, 2.0) * 60.0);
  float pulse = p1 + p2 * 0.55;

  vec3 L1 = normalize(vec3(3.4, 6.8, 5.2));
  vec3 L2 = normalize(vec3(-4.6, 3.0, 4.2));
  float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 190.0);
  float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 260.0);

  vec3 glassBody = vec3(0.03, 0.05, 0.09) + uColor * (0.28 + wallBand * 0.55 + glassRim * 0.95);
  vec3 plasmaCore = uColor * (1.85 + uHot * 0.95) * innerCore
                  + mix(uColor, vec3(1.0, 0.98, 0.92), 0.38) * pulse * (1.25 + uHot * 1.15) * (0.45 + 0.55 * innerCore);
  vec3 studioGlint = vec3(0.95, 0.98, 1.0) * (spec1 * 3.8 + spec2 * 2.6 + pow(1.0 - ndv, 5.2) * 0.72);
  float endFlare = (exp(-vT * 26.0) + exp(-(1.0 - vT) * 26.0)) * 0.95;

  vec3 colLin = glassBody + plasmaCore + studioGlint + uColor * endFlare;
  vec3 col = pow(acesTube(colLin), vec3(1.0 / 2.2));
  float alpha = clamp((0.36 + glassRim * 0.52 + innerCore * 0.46 + pulse * 0.32 + spec1 * 0.65) * (0.85 + uHot * 0.25) * uDim, 0.14, 0.96);
  fragColor = vec4(col * alpha, alpha);
}`;

export const HEAD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQuad;
uniform mat4 uVP;
uniform vec3 uCenterWorld;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec2 uSize;
uniform vec3 uPortalOrigin;
uniform vec3 uPortalNormal;
out vec2 vUV;
out float vPortalHeight;
void main() {
  vec3 worldPos = uCenterWorld
    + uCamRight * (aQuad.x * uSize.x)
    + uCamUp * (aQuad.y * uSize.y);
  vUV = vec2(aQuad.x + 0.5, 0.5 - aQuad.y);
  vPortalHeight = dot(worldPos - uPortalOrigin, uPortalNormal);
  gl_Position = uVP * vec4(worldPos, 1.0);
}`;

export const HEAD_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in float vPortalHeight;
uniform sampler2D uAtlasA;
uniform sampler2D uAtlasB;
uniform vec4 uRectA;
uniform vec4 uRectB;
uniform float uBlend;
uniform float uAlpha;
uniform float uClipY;
uniform float uTime;
uniform float uHallucination;
uniform float uBass;
uniform float uDropPulse;
uniform float uHueShift;
uniform float uEffectMixA;
uniform float uEffectMixB;
uniform float uBurst;
out vec4 fragColor;

vec4 sampleHeadCell(sampler2D atlas, vec4 rect, vec2 localUv, float split) {
  vec2 uvG = rect.xy + clamp(localUv, 0.002, 0.998) * rect.zw;
  vec2 uvR = rect.xy + clamp(vec2(localUv.x + split, localUv.y), 0.002, 0.998) * rect.zw;
  vec2 uvB = rect.xy + clamp(vec2(localUv.x - split, localUv.y), 0.002, 0.998) * rect.zw;
  vec4 gSample = texture(atlas, uvG);
  float rVal = texture(atlas, uvR).r;
  float bVal = texture(atlas, uvB).b;
  return vec4(rVal, gSample.g, bVal, gSample.a);
}

void main() {
  float portalClip = smoothstep(uClipY - 0.14, uClipY + 0.06, vPortalHeight);
  if (portalClip <= 0.002) discard;

  float bottomToTop = 1.0 - vUV.y;
  float neckFeather = smoothstep(0.0, 0.10, bottomToTop);

  float hAmt = clamp(uHallucination, 0.0, 1.25);
  float waveAmp = (0.0045 + uBass * 0.006 + uBurst * 0.010) * hAmt;
  vec2 warpedUv = vec2(
    clamp(vUV.x + sin(bottomToTop * 20.0 + uTime * 5.2) * waveAmp, 0.002, 0.998),
    clamp(vUV.y, 0.002, 0.998)
  );

  float split = (0.003 + uBass * 0.005 + uDropPulse * 0.010 + uBurst * 0.012) * min(1.0, hAmt);
  vec4 colA = sampleHeadCell(uAtlasA, uRectA, warpedUv, split);
  vec4 colB = sampleHeadCell(uAtlasB, uRectB, warpedUv, split);
  float blendF = clamp(uBlend, 0.0, 1.0);
  vec4 blended = mix(colA, colB, blendF);

  float maskMul = uAlpha * portalClip * neckFeather;
  float finalAlpha = blended.a * maskMul;
  if (finalAlpha < 0.14) discard;

  vec3 premulRgb = blended.rgb * maskMul;
  float scanShimmer = 0.95 + 0.05 * sin(bottomToTop * 160.0 - uTime * 9.0);
  premulRgb *= scanShimmer;

  vec3 hueTint = 0.62 + 0.48 * cos(uHueShift + vUV.x * 2.6 + bottomToTop * 2.2 + vec3(0.0, 2.094, 4.189));
  premulRgb = mix(
    premulRgb,
    premulRgb * hueTint * 1.22,
    (0.24 + uDropPulse * 0.18 + uBurst * 0.14) * min(1.0, hAmt)
  );

  float effMode = mix(uEffectMixA, uEffectMixB, blendF);
  float effectWeight = smoothstep(0.05, 0.85, effMode);
  float rainbowWeight = smoothstep(1.05, 1.85, effMode);

  float edgeSoft = smoothstep(0.14, 0.60, blended.a) * (1.0 - smoothstep(0.75, 0.98, blended.a));
  float radial = length(vUV - vec2(0.5, 0.46));
  float haloMask = (edgeSoft * 1.15 + smoothstep(0.24, 0.48, radial) * 0.18 * blended.a) * maskMul;

  vec3 lightRim = vec3(0.52, 0.92, 1.00);
  vec3 rainbowRim = 0.55 + 0.45 * cos(uHueShift + vUV.x * 3.8 + vUV.y * 2.4 + vec3(0.0, 2.094, 4.189));
  vec3 rimCol = mix(lightRim, rainbowRim, rainbowWeight);
  float rimGain = (0.14 + 0.30 * effectWeight + 0.22 * uBurst) * (0.55 + 0.55 * uBass + 0.85 * uDropPulse);
  premulRgb += rimCol * haloMask * rimGain;

  premulRgb *= (1.0 + uBass * 0.08 + uDropPulse * 0.18 + uBurst * 0.14);
  fragColor = vec4(premulRgb, finalAlpha);
}`;
