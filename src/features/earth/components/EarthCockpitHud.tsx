/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Phase 14 — Realistic Inside-Cockpit Canopy & Avionics HUD (`EarthCockpitHud.tsx`).
 * Rendered whenever `cameraLock?.mode === 'cockpit'` is active for a tracked aircraft:
 * - Sculpted metallic canopy frame (upper arch, angled left/right A-pillars, subtle bottom
 *   glareshield lip) in pure inline SVG with 0 GPU lag leaving >85% forward view clear.
 * - Dynamic glowing Avionics HUD with Emerald Tactical / Cyan toggle:
 *   - Top live heading compass tape (N / 030 / 060 / E ...)
 *   - Center artificial horizon pitch ladder (+10°, 0°, -10°) & Flight Path Vector (FPV) reticle
 *   - Left airspeed ladder (GS kt + Mach) & Right altitude ladder (ALT ft + FL)
 *   - Interactive translucent glass bottom cockpit bar + Exit Cockpit button.
 */

import React, { useState } from 'react';
import { LogOut, Plane } from 'lucide-react';
import { useEarthStore } from '../store/useEarthStore';
import type { EarthLayerDataBundle } from '../types/earth.types';

interface EarthCockpitHudProps {
  data: EarthLayerDataBundle;
}

type HudPalette = 'emerald' | 'cyan';

function normalizeHeading(deg: number): number {
  const n = Math.round(deg) % 360;
  return n < 0 ? n + 360 : n;
}

function formatCompassLabel(deg: number): string {
  const h = normalizeHeading(deg);
  if (h === 0) return 'N';
  if (h === 90) return 'E';
  if (h === 180) return 'S';
  if (h === 270) return 'W';
  return String(h).padStart(3, '0');
}

function formatCompassCardinal(deg: number): string {
  const h = normalizeHeading(deg);
  if (h >= 338 || h < 23) return 'N';
  if (h < 68) return 'NE';
  if (h < 113) return 'E';
  if (h < 158) return 'SE';
  if (h < 203) return 'S';
  if (h < 248) return 'SW';
  if (h < 293) return 'W';
  return 'NW';
}

export const EarthCockpitHud: React.FC<EarthCockpitHudProps> = ({ data }) => {
  const cameraLock = useEarthStore((s) => s.cameraLock);
  const clearCameraLock = useEarthStore((s) => s.clearCameraLock);
  const [palette, setPalette] = useState<HudPalette>('emerald');

  if (!cameraLock || cameraLock.mode !== 'cockpit') return null;

  const flight = data.flights.find((f) => f.hex === cameraLock.hex);
  const headingDeg = normalizeHeading(flight && Number.isFinite(flight.track) ? flight.track : 0);
  const groundSpeedKt = Math.max(
    0,
    Math.round(flight && Number.isFinite(flight.gs) ? flight.gs : 0),
  );
  const machEst = Math.min(2.4, Math.max(0, groundSpeedKt / 573));
  const altitudeFt = Math.max(
    0,
    Math.round(flight && Number.isFinite(flight.altBaro) ? flight.altBaro : 0),
  );
  const flightLevel = Math.round(altitudeFt / 100);
  const callsign = flight?.flight || cameraLock.label || cameraLock.hex.toUpperCase();
  const aircraftType =
    flight?.desc || flight?.type || (flight?.mil ? 'طائرة تكتيكية' : 'طائرة تجارية');
  const hexLabel = (flight?.hex || cameraLock.hex).toUpperCase();

  const isEmerald = palette === 'emerald';
  const strokeMain = isEmerald ? 'rgba(52, 211, 153, 0.85)' : 'rgba(56, 189, 248, 0.88)';
  const strokeSoft = isEmerald ? 'rgba(52, 211, 153, 0.5)' : 'rgba(56, 189, 248, 0.52)';
  const strokeGlow = isEmerald ? '#6ee7b7' : '#7dd3fc';
  const textHud = isEmerald ? 'text-emerald-300' : 'text-cyan-300';
  const borderHud = isEmerald ? 'border-emerald-400/45' : 'border-cyan-400/45';
  const bgHud = isEmerald ? 'bg-emerald-950/35' : 'bg-cyan-950/35';

  // Build smooth compass tape spanning -35° to +35° in 5° increments
  const compassTicks = [-35, -30, -25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30, 35].map(
    (offset) => {
      const val = normalizeHeading(headingDeg + offset);
      return { offset, val, major: val % 15 === 0 || val % 10 === 0 };
    },
  );

  const speedBase = Math.round(groundSpeedKt / 20) * 20;
  const speedTicks = [60, 40, 20, 0, -20, -40, -60].map((d) => Math.max(0, speedBase + d));

  const altBase = Math.round(altitudeFt / 500) * 500;
  const altTicks = [1500, 1000, 500, 0, -500, -1000, -1500].map((d) => Math.max(0, altBase + d));

  return (
    <div
      dir="ltr"
      aria-label="لوحة قمرة القيادة"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
    >
      {/* Sculpted Cockpit Canopy Frame (pure inline SVG, 0 GPU lag, >85% forward view clear) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="nl-canopy-top" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#050811" stopOpacity="0.95" />
            <stop offset="65%" stopColor="#0f172a" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#1e293b" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="nl-pillar-l" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#050811" stopOpacity="0.96" />
            <stop offset="55%" stopColor="#111827" stopOpacity="0.82" />
            <stop offset="82%" stopColor="#334155" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#475569" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="nl-pillar-r" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#050811" stopOpacity="0.96" />
            <stop offset="55%" stopColor="#111827" stopOpacity="0.82" />
            <stop offset="82%" stopColor="#334155" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#475569" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="nl-glareshield" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#03060d" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#0b1220" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#1e293b" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Upper anodized canopy arch */}
        <path d="M 0 0 L 1440 0 L 1440 64 Q 720 14 0 64 Z" fill="url(#nl-canopy-top)" />
        <path
          d="M 118 42 Q 720 4 1322 42"
          fill="none"
          stroke="rgba(148,163,184,0.28)"
          strokeWidth="1.5"
        />

        {/* Angled Left A-pillar */}
        <polygon points="0,0 138,0 44,900 0,900" fill="url(#nl-pillar-l)" />
        <line x1="132" y1="0" x2="38" y2="900" stroke="rgba(148,163,184,0.24)" strokeWidth="1.4" />

        {/* Angled Right A-pillar */}
        <polygon points="1440,0 1302,0 1396,900 1440,900" fill="url(#nl-pillar-r)" />
        <line
          x1="1308"
          y1="0"
          x2="1402"
          y2="900"
          stroke="rgba(148,163,184,0.24)"
          strokeWidth="1.4"
        />

        {/* Subtle Bottom Glareshield Lip */}
        <path
          d="M 0 900 L 1440 900 L 1440 830 Q 720 792 0 830 Z"
          fill="url(#nl-glareshield)"
        />
        <path
          d="M 48 828 Q 720 792 1392 828"
          fill="none"
          stroke="rgba(148,163,184,0.22)"
          strokeWidth="1.5"
        />
      </svg>

      {/* Top Live Heading Compass Tape (HDG) */}
      <div className="absolute top-[max(14.75rem,calc(env(safe-area-inset-top,0px)+13.75rem))] left-1/2 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-col items-center gap-1 sm:top-24">
        <div
          className={`rounded-md border ${borderHud} ${bgHud} px-3 py-0.5 font-mono text-xs font-bold tracking-wider ${textHud} tabular-nums shadow-lg backdrop-blur-sm`}
        >
          HDG {String(headingDeg).padStart(3, '0')}° · {formatCompassCardinal(headingDeg)}
        </div>
        <div
          className={`relative flex h-8 w-72 items-end justify-between overflow-hidden rounded-lg border ${borderHud} bg-slate-950/45 px-2.5 pb-1 backdrop-blur-sm sm:w-80`}
        >
          <div
            className="pointer-events-none absolute top-0 left-1/2 h-2.5 w-0.5 -translate-x-1/2"
            style={{ backgroundColor: strokeGlow }}
          />
          {compassTicks.map((tick) => (
            <div key={tick.offset} className="flex flex-col items-center">
              {tick.major ? (
                <span className={`font-mono text-[9px] font-semibold ${textHud} tabular-nums`}>
                  {formatCompassLabel(tick.val)}
                </span>
              ) : (
                <span
                  className="h-1.5 w-px"
                  style={{ backgroundColor: strokeSoft }}
                />
              )}
              <span
                className={`mt-0.5 w-px ${tick.major ? 'h-2' : 'h-1'}`}
                style={{ backgroundColor: strokeMain }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Left Airspeed Ladder (GS kt + Mach) */}
      <div className="absolute top-1/2 left-5 hidden -translate-y-1/2 flex-col items-start gap-1.5 sm:left-10 sm:flex">
        <span className={`font-mono text-[10px] font-semibold tracking-widest ${textHud}`}>
          AIRSPEED
        </span>
        <div className="flex items-center gap-2">
          <div
            className={`flex flex-col justify-between gap-2 rounded-lg border ${borderHud} bg-slate-950/40 px-2 py-2.5 font-mono text-[10px] ${textHud} tabular-nums backdrop-blur-sm`}
          >
            {speedTicks.map((v, idx) => (
              <div key={`${v}-${idx}`} className="flex items-center gap-1.5">
                <span className="w-8 text-right opacity-85">{v}</span>
                <span className="h-px w-2" style={{ backgroundColor: strokeSoft }} />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-1">
            <div
              className={`rounded-md border ${borderHud} ${bgHud} px-2.5 py-1 font-mono text-xs font-bold text-white tabular-nums shadow-lg backdrop-blur-sm`}
            >
              GS {groundSpeedKt} kt
            </div>
            <div className={`font-mono text-[10px] ${textHud} tabular-nums`}>
              M {machEst.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* Right Altitude Ladder (ALT ft + FL) */}
      <div className="absolute top-1/2 right-5 hidden -translate-y-1/2 flex-col items-end gap-1.5 sm:right-10 sm:flex">
        <span className={`font-mono text-[10px] font-semibold tracking-widest ${textHud}`}>
          ALTITUDE
        </span>
        <div className="flex items-center gap-2">
          <div className="flex flex-col items-end gap-1">
            <div
              className={`rounded-md border ${borderHud} ${bgHud} px-2.5 py-1 font-mono text-xs font-bold text-white tabular-nums shadow-lg backdrop-blur-sm`}
            >
              ALT {altitudeFt.toLocaleString()} ft
            </div>
            <div className={`font-mono text-[10px] ${textHud} tabular-nums`}>
              FL {String(flightLevel).padStart(3, '0')}
            </div>
          </div>
          <div
            className={`flex flex-col justify-between gap-2 rounded-lg border ${borderHud} bg-slate-950/40 px-2 py-2.5 font-mono text-[10px] ${textHud} tabular-nums backdrop-blur-sm`}
          >
            {altTicks.map((v, idx) => (
              <div key={`${v}-${idx}`} className="flex items-center gap-1.5">
                <span className="h-px w-2" style={{ backgroundColor: strokeSoft }} />
                <span className="w-11 text-left opacity-85">{v.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Center Artificial Horizon Pitch Ladder (+10°, 0°, -10°) & Flight Path Vector (FPV) Reticle */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-90">
        <svg viewBox="0 0 280 180" className="h-40 w-60 sm:h-48 sm:w-72" aria-hidden="true">
          {/* +10° Pitch Ladder */}
          <line x1="78" y1="36" x2="112" y2="36" stroke={strokeMain} strokeWidth="1.5" />
          <line x1="112" y1="36" x2="112" y2="43" stroke={strokeMain} strokeWidth="1.5" />
          <line x1="168" y1="36" x2="202" y2="36" stroke={strokeMain} strokeWidth="1.5" />
          <line x1="168" y1="36" x2="168" y2="43" stroke={strokeMain} strokeWidth="1.5" />
          <text x="58" y="39" fill={strokeGlow} fontSize="9" fontFamily="monospace">
            +10
          </text>
          <text x="208" y="39" fill={strokeGlow} fontSize="9" fontFamily="monospace">
            +10
          </text>

          {/* 0° Horizon Line + Flight Path Vector (FPV) Reticle */}
          <line x1="26" y1="90" x2="104" y2="90" stroke={strokeGlow} strokeWidth="1.7" />
          <line x1="176" y1="90" x2="254" y2="90" stroke={strokeGlow} strokeWidth="1.7" />

          {/* FPV winged circle */}
          <circle cx="140" cy="90" r="8" fill="none" stroke={strokeGlow} strokeWidth="1.8" />
          <line x1="120" y1="90" x2="132" y2="90" stroke={strokeGlow} strokeWidth="1.8" />
          <line x1="148" y1="90" x2="160" y2="90" stroke={strokeGlow} strokeWidth="1.8" />
          <line x1="140" y1="82" x2="140" y2="73" stroke={strokeGlow} strokeWidth="1.8" />
          <circle cx="140" cy="90" r="1.8" fill={strokeGlow} />

          {/* -10° Pitch Ladder (dashed) */}
          <line
            x1="78"
            y1="144"
            x2="112"
            y2="144"
            stroke={strokeSoft}
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <line x1="112" y1="137" x2="112" y2="144" stroke={strokeSoft} strokeWidth="1.5" />
          <line
            x1="168"
            y1="144"
            x2="202"
            y2="144"
            stroke={strokeSoft}
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <line x1="168" y1="137" x2="168" y2="144" stroke={strokeSoft} strokeWidth="1.5" />
          <text x="58" y="147" fill={strokeGlow} fontSize="9" fontFamily="monospace">
            -10
          </text>
          <text x="208" y="147" fill={strokeGlow} fontSize="9" fontFamily="monospace">
            -10
          </text>
        </svg>
      </div>

      {/* Bottom Interactive Cockpit Bar (lightweight glass) */}
      <div
        dir="rtl"
        className="pointer-events-auto fixed bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] left-1/2 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-white/15 bg-slate-950/55 px-4 py-2 text-xs text-slate-100 shadow-[0_14px_40px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm sm:bottom-[calc(5rem+env(safe-area-inset-bottom,0px))]"
      >
        <div className="flex items-center gap-2">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-xl border ${borderHud} ${bgHud} ${textHud}`}
          >
            <Plane className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-white tabular-nums">
              <span>{callsign}</span>
              <span className="text-slate-400">·</span>
              <span className="text-[11px] text-slate-300">ICAO {hexLabel}</span>
              <span className="text-slate-400">·</span>
              <span className={`font-sans font-medium ${textHud}`}>{aircraftType}</span>
            </div>
            <div className="font-mono text-[10px] text-slate-300/85 tabular-nums">
              HDG {String(headingDeg).padStart(3, '0')}° · GS {groundSpeedKt} kt (M{' '}
              {machEst.toFixed(2)}) · ALT {altitudeFt.toLocaleString()} ft (FL
              {String(flightLevel).padStart(3, '0')})
            </div>
          </div>
        </div>

        {/* HUD Color Toggle (أخضر / سماوي) */}
        <div className="flex items-center rounded-xl border border-white/15 bg-white/[0.06] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setPalette('emerald')}
            className={`rounded-lg px-2 py-1 font-medium transition-colors ${
              isEmerald
                ? 'bg-emerald-500/30 text-emerald-100 ring-1 ring-emerald-400/45'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            أخضر
          </button>
          <button
            type="button"
            onClick={() => setPalette('cyan')}
            className={`rounded-lg px-2 py-1 font-medium transition-colors ${
              !isEmerald
                ? 'bg-cyan-500/30 text-cyan-100 ring-1 ring-cyan-400/45'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            سماوي
          </button>
        </div>

        <button
          type="button"
          onClick={clearCameraLock}
          className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 transition-colors hover:bg-rose-500/35 sm:min-h-0"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>الخروج من قمرة القيادة</span>
        </button>
      </div>
    </div>
  );
};

export default EarthCockpitHud;
