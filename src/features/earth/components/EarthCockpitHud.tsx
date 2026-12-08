/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Immersive Inside-Cockpit Avionics & Canopy HUD overlay for «عين الإله» (NL Earth).
 * Rendered whenever `cameraLock?.mode === 'cockpit'` is active for a tracked aircraft.
 * - >85% crystal-clear center viewport with subtle metallic canopy struts at corners
 * - Top Heading Compass Tape (HDG)
 * - Left Airspeed Tape (GS kt) & Right Altitude Tape (ALT ft)
 * - Center Artificial Horizon Pitch Ladder reticle
 * - Bottom-center Flight Callsign / Type / Route pill + Exit Cockpit button
 */

import React from 'react';
import { LogOut, Plane } from 'lucide-react';
import { useEarthStore } from '../store/useEarthStore';
import type { EarthLayerDataBundle } from '../types/earth.types';

interface EarthCockpitHudProps {
  data: EarthLayerDataBundle;
}

function normalizeHeading(deg: number): number {
  const n = Math.round(deg) % 360;
  return n < 0 ? n + 360 : n;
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

  if (!cameraLock || cameraLock.mode !== 'cockpit') return null;

  const flight = data.flights.find((f) => f.hex === cameraLock.hex);
  const headingDeg = normalizeHeading(flight && Number.isFinite(flight.track) ? flight.track : 0);
  const groundSpeedKt = Math.max(0, Math.round(flight && Number.isFinite(flight.gs) ? flight.gs : 0));
  const altitudeFt = Math.max(0, Math.round(flight && Number.isFinite(flight.altBaro) ? flight.altBaro : 0));
  const callsign = flight?.flight || cameraLock.label || cameraLock.hex.toUpperCase();
  const aircraftType = flight?.desc || flight?.type || (flight?.mil ? 'طائرة تكتيكية' : 'طائرة مدنية');
  const routeOrReg = [
    flight?.registration,
    flight?.category ? `CAT ${flight.category}` : '',
    flight?.squawk ? `SQK ${flight.squawk}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  // Compute compass ticks centered around headingDeg (-20° to +20° in 5° steps)
  const headingTicks = [-20, -15, -10, -5, 0, 5, 10, 15, 20].map((offset) => {
    const val = normalizeHeading(headingDeg + offset);
    return { offset, val, major: val % 10 === 0 };
  });

  // Compute speed & altitude ticks around live values
  const speedBase = Math.round(groundSpeedKt / 20) * 20;
  const speedTicks = [40, 20, 0, -20, -40].map((d) => Math.max(0, speedBase + d));

  const altBase = Math.round(altitudeFt / 500) * 500;
  const altTicks = [1000, 500, 0, -500, -1000].map((d) => Math.max(0, altBase + d));

  return (
    <div
      dir="ltr"
      aria-label="لوحة قمرة القيادة"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
    >
      {/* Subtle Metallic Cockpit Windshield Frame Struts along corners (leaving >85% center crystal clear) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full opacity-85"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cockpit-strut-l" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#090d16" stopOpacity="0.92" />
            <stop offset="70%" stopColor="#1e293b" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#334155" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cockpit-strut-r" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#090d16" stopOpacity="0.92" />
            <stop offset="70%" stopColor="#1e293b" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#334155" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cockpit-top-arch" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#060911" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Top canopy arch shadow */}
        <path d="M 0 0 L 1440 0 L 1440 52 Q 720 18 0 52 Z" fill="url(#cockpit-top-arch)" />
        {/* Left diagonal windshield A-pillar */}
        <polygon points="0,0 130,0 28,900 0,900" fill="url(#cockpit-strut-l)" />
        <line x1="128" y1="0" x2="26" y2="900" stroke="rgba(148,163,184,0.2)" strokeWidth="1.5" />
        {/* Right diagonal windshield A-pillar */}
        <polygon points="1440,0 1310,0 1412,900 1440,900" fill="url(#cockpit-strut-r)" />
        <line x1="1312" y1="0" x2="1414" y2="900" stroke="rgba(148,163,184,0.2)" strokeWidth="1.5" />
      </svg>

      {/* Top Heading Compass Tape (HDG) */}
      <div className="absolute top-28 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 sm:top-24">
        <div className="rounded-md border border-emerald-400/45 bg-slate-950/75 px-3 py-0.5 font-mono text-xs font-bold tracking-wider text-emerald-300 tabular-nums shadow-lg backdrop-blur-xs">
          HDG {String(headingDeg).padStart(3, '0')}° · {formatCompassCardinal(headingDeg)}
        </div>
        <div className="relative flex h-7 w-64 items-end justify-between overflow-hidden rounded-lg border border-emerald-400/25 bg-slate-950/50 px-3 pb-1 backdrop-blur-xs sm:w-72">
          <div className="pointer-events-none absolute top-0 left-1/2 h-2 w-0.5 -translate-x-1/2 bg-cyan-300" />
          {headingTicks.map((tick) => (
            <div key={tick.offset} className="flex flex-col items-center">
              {tick.major ? (
                <span className="font-mono text-[9px] text-emerald-200/90 tabular-nums">
                  {String(tick.val).padStart(3, '0')}
                </span>
              ) : (
                <span className="h-1.5 w-px bg-emerald-400/45" />
              )}
              <span className={`mt-0.5 w-px bg-emerald-300/65 ${tick.major ? 'h-2' : 'h-1'}`} />
            </div>
          ))}
        </div>
      </div>

      {/* Left Airspeed Tape (GS) */}
      <div className="absolute top-1/2 left-4 hidden -translate-y-1/2 flex-col items-start gap-1.5 sm:left-8 sm:flex">
        <span className="font-mono text-[10px] tracking-widest text-emerald-300/80">AIRSPEED</span>
        <div className="flex items-center gap-1.5">
          <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-emerald-400/25 bg-slate-950/55 px-2 py-2.5 font-mono text-[10px] text-emerald-200/70 tabular-nums backdrop-blur-xs">
            {speedTicks.map((v, idx) => (
              <div key={`${v}-${idx}`} className="flex items-center gap-1.5">
                <span className="w-8 text-right">{v}</span>
                <span className="h-px w-2 bg-emerald-400/50" />
              </div>
            ))}
          </div>
          <div className="rounded-md border border-cyan-400/55 bg-slate-950/85 px-2.5 py-1 font-mono text-xs font-bold text-cyan-200 tabular-nums shadow-lg">
            GS {groundSpeedKt} kt
          </div>
        </div>
      </div>

      {/* Right Altitude Tape (ALT) */}
      <div className="absolute top-1/2 right-4 hidden -translate-y-1/2 flex-col items-end gap-1.5 sm:right-8 sm:flex">
        <span className="font-mono text-[10px] tracking-widest text-emerald-300/80">ALTITUDE</span>
        <div className="flex items-center gap-1.5">
          <div className="rounded-md border border-cyan-400/55 bg-slate-950/85 px-2.5 py-1 font-mono text-xs font-bold text-cyan-200 tabular-nums shadow-lg">
            ALT {altitudeFt.toLocaleString()} ft
          </div>
          <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-emerald-400/25 bg-slate-950/55 px-2 py-2.5 font-mono text-[10px] text-emerald-200/70 tabular-nums backdrop-blur-xs">
            {altTicks.map((v, idx) => (
              <div key={`${v}-${idx}`} className="flex items-center gap-1.5">
                <span className="h-px w-2 bg-emerald-400/50" />
                <span className="w-11 text-left">{v.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Center Artificial Horizon Pitch Ladder Reticle */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-80">
        <svg viewBox="0 0 240 160" className="h-36 w-52 sm:h-44 sm:w-64" aria-hidden="true">
          {/* +10 Pitch Ladder */}
          <line x1="65" y1="36" x2="96" y2="36" stroke="rgba(52,211,153,0.65)" strokeWidth="1.5" />
          <line x1="96" y1="36" x2="96" y2="42" stroke="rgba(52,211,153,0.65)" strokeWidth="1.5" />
          <line x1="144" y1="36" x2="175" y2="36" stroke="rgba(52,211,153,0.65)" strokeWidth="1.5" />
          <line x1="144" y1="36" x2="144" y2="42" stroke="rgba(52,211,153,0.65)" strokeWidth="1.5" />
          <text x="50" y="39" fill="rgba(110,231,183,0.75)" fontSize="8" fontFamily="monospace">
            +10
          </text>

          {/* 0 Horizon Line + Boresight */}
          <line x1="28" y1="80" x2="88" y2="80" stroke="rgba(34,211,238,0.8)" strokeWidth="1.6" />
          <line x1="152" y1="80" x2="212" y2="80" stroke="rgba(34,211,238,0.8)" strokeWidth="1.6" />
          <polyline
            points="102,80 112,80 120,88 128,80 138,80"
            fill="none"
            stroke="#67e8f9"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="120" cy="80" r="2" fill="#34d399" />

          {/* -10 Pitch Ladder (dashed) */}
          <line
            x1="65"
            y1="124"
            x2="96"
            y2="124"
            stroke="rgba(52,211,153,0.55)"
            strokeWidth="1.5"
            strokeDasharray="5 3"
          />
          <line
            x1="144"
            y1="124"
            x2="175"
            y2="124"
            stroke="rgba(52,211,153,0.55)"
            strokeWidth="1.5"
            strokeDasharray="5 3"
          />
          <text x="50" y="127" fill="rgba(110,231,183,0.75)" fontSize="8" fontFamily="monospace">
            -10
          </text>
        </svg>
      </div>

      {/* Bottom-Center Interactive Cockpit Flight Bar */}
      <div
        dir="rtl"
        className="pointer-events-auto fixed bottom-16 left-1/2 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-2xl border border-cyan-400/35 bg-slate-950/88 px-4 py-2 text-xs text-slate-100 shadow-2xl shadow-black/80 backdrop-blur-xl sm:bottom-20"
      >
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
            <Plane className="h-4 w-4" />
          </span>
          <div className="leading-tight">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-white tabular-nums">
              <span>{callsign}</span>
              <span className="text-slate-500">·</span>
              <span className="font-sans font-medium text-cyan-200">{aircraftType}</span>
            </div>
            <div className="font-mono text-[10px] text-slate-400 tabular-nums">
              {routeOrReg || `HDG ${headingDeg}°`} · GS {groundSpeedKt} kt · ALT{' '}
              {altitudeFt.toLocaleString()} ft
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={clearCameraLock}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 transition-colors hover:bg-rose-500/30"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>الخروج من قمرة القيادة</span>
        </button>
      </div>
    </div>
  );
};

export default EarthCockpitHud;
