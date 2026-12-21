/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bottom floating Sensor Mode Bar (Optical / CRT / NVG / FLIR with shortcuts 1-4)
 * + live camera coordinate telemetry & UTC mission clock.
 */

import React, { useEffect, useState } from 'react';
import { useEarthStore } from '../store/useEarthStore';
import type { EarthSensorMode } from '../types/earth.types';
import { EarthVoiceCommandOrb } from './EarthVoiceCommandOrb';

const SENSOR_OPTIONS: ReadonlyArray<{
  id: EarthSensorMode;
  label: string;
  keyHint: string;
  activeClass: string;
}> = [
  {
    id: 'optical',
    label: 'Optical',
    keyHint: '1',
    activeClass:
      'border-cyan-400/50 bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
  },
  {
    id: 'crt',
    label: 'CRT',
    keyHint: '2',
    activeClass:
      'border-sky-400/50 bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
  },
  {
    id: 'nvg',
    label: 'NVG',
    keyHint: '3',
    activeClass:
      'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
  },
  {
    id: 'flir',
    label: 'FLIR',
    keyHint: '4',
    activeClass:
      'border-amber-400/50 bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]',
  },
];

function formatCoord(val: number, posHemisphere: string, negHemisphere: string): string {
  const hem = val >= 0 ? posHemisphere : negHemisphere;
  return `${Math.abs(val).toFixed(3)}°${hem}`;
}

export const SensorModeBar: React.FC = () => {
  const sensorMode = useEarthStore((s) => s.sensorMode);
  const viewport = useEarthStore((s) => s.viewport);
  const setSensorMode = useEarthStore((s) => s.setSensorMode);

  const [utcNow, setUtcNow] = useState(() => new Date().toISOString().slice(11, 19));

  useEffect(() => {
    const id = window.setInterval(() => {
      setUtcNow(new Date().toISOString().slice(11, 19));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <footer className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] z-20 flex justify-center px-3">
      <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/15 bg-slate-950/48 px-3 py-1.5 text-slate-100 shadow-[0_16px_48px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-sm">
        {/* Sensor Mode Selector */}
        <div
          className="flex items-center gap-1"
          role="radiogroup"
          aria-label="وضع المستشعر البصري"
        >
          {SENSOR_OPTIONS.map((opt) => {
            const active = sensorMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSensorMode(opt.id)}
                className={`flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition-all duration-150 sm:min-h-0 ${
                  active
                    ? opt.activeClass
                    : 'border-white/15 bg-white/[0.06] text-white/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] hover:bg-white/[0.13]'
                }`}
              >
                <span>{opt.label}</span>
                <span className="text-[10px] opacity-60">{opt.keyHint}</span>
              </button>
            );
          })}
        </div>

        {/* Centered "اسأل الكوكب" Voice & Text Command Orb */}
        <div className="h-4 w-px bg-white/15" aria-hidden="true" />
        <EarthVoiceCommandOrb />

        {/* Quiet Tabular Telemetry Readout */}
        <div className="hidden h-4 w-px bg-white/10 md:block" aria-hidden="true" />
        <div className="hidden items-center gap-2 font-mono text-[11px] tabular-nums text-slate-300 md:flex">
          <span>{formatCoord(viewport.lat, 'N', 'S')}</span>
          <span className="text-slate-600">·</span>
          <span>{formatCoord(viewport.lon, 'E', 'W')}</span>
          <span className="text-slate-600">·</span>
          <span>
            ALT{' '}
            {viewport.altitudeKm >= 1000
              ? `${(viewport.altitudeKm / 1000).toFixed(1)}k`
              : `${viewport.altitudeKm}`}{' '}
            km
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-cyan-300">{utcNow} UTC</span>
        </div>
      </div>
    </footer>
  );
};
